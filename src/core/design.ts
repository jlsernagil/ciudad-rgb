// Diseños: el interior de un edificio o complejo, y cómo se convierte en un módulo cerrado.
import type { Blueprint, Item, Kind, Library, Port, Profile, RGB, Step } from './types.ts';
import { ELEMENTS, K, KINDS, ROADS, TILE, elementOf } from '../data/catalog.ts';
import { roomMap, tiles, walls } from './plan.ts';
import { ports, size, world } from './geom.ts';
import { Net, newAgent, type Agent, type Field, type Hooks, type Move } from './traffic.ts';

/** Vista uniforme de una pieza: da igual si es una sala o un edificio cerrado. */
export interface Unit {
  w: number; h: number; ports: Port[]; tint: string; name: string; role: string;
  slots: [number, number][]; cap: number; t: number; eff: RGB; pay: number; price: number; ready: boolean;
}
export const isBed = (k: Kind) => k.role === 'dormir' || k.role === 'hotel';
const rests = (t: string) => ELEMENTS[t]?.role === 'cama';

/** Posiciones donde se dibuja la gente dentro de un diseño, en celdas del nivel superior. */
export function slotsOf(bp: Blueprint, lib: Library): [number, number][] {
  const k = KINDS[bp.kind], out: [number, number][] = [];
  for (const it of bp.items) {
    if (it.t === 'espera' || (isBed(k) && !rests(it.t))) continue;
    const u = unitOf(it, lib); for (const [x, y] of u.slots) { const p = world(it, u, x, y); out.push([p[0] / K, p[1] / K]); }
  }
  return out;
}
export function unitOf(it: Pick<Item, 't' | 'bp' | 'n'>, lib: Library): Unit {
  const r = elementOf(it);
  if (r) return { ...r, slots: r.seats, cap: r.seats.length, pay: r.pay || 0, price: Math.max(0, -r.eff[2]), ready: true };
  const k = KINDS[it.t], bp = lib[it.bp!], p = bp?.prof;
  return { w: k.w, h: k.h, ports: k.ports, tint: k.tint, name: k.name, role: k.role, slots: bp ? slotsOf(bp, lib) : [], cap: p?.cap || 0, t: p?.t || 0, eff: p?.eff || [0, 0, 0], pay: p?.pay || 0, price: p?.price || 0, ready: !!p };
}
export function designCost(bp: Blueprint, lib: Library): number {
  let c = KINDS[bp.kind].cost; for (const v of bp.path) c += v ? ROADS.inside[v].cost : 0;
  if (KINDS[bp.kind].level === 'edificio') { c = KINDS[bp.kind].cost; for (const a of bp.rooms) c += tiles(a).length * TILE; }
  for (const it of bp.items) c += elementOf(it) ? elementOf(it).cost : designCost(lib[it.bp!], lib);
  return c;
}
export function doors(k: Kind, W: number, t: 'in' | 'out') {
  return k.ports.filter(p => p[4] === t).map(([c, r, dx, dy]) => {
    const x = dx < 0 ? 0 : dx > 0 ? k.w * K - 1 : c * K + 1, y = dy < 0 ? 0 : dy > 0 ? k.h * K - 1 : r * K + 1;
    return { cell: y * W + x, p: [x + .5 + dx * .5, y + .5 + dy * .5] as [number, number] };
  });
}
/** Distribución inicial: columnas de piezas entre pasillos verticales, con un anillo alrededor. Es correcta, no óptima. */
export function autoComplex(kindId: string, id: string, name: string, lib: Library): Blueprint {
  const k = KINDS[kindId], W = k.w * K, H = k.h * K, path = new Array<number>(W * H).fill(0), items: Item[] = []; let seq = 1, x = 0;
  const v = (cx: number) => { for (let y = 0; y < H; y++) path[y * W + cx] = 1; };
  for (let i = 0; i < W; i++) path[i] = path[(H - 1) * W + i] = 1;
  v(0); v(W - 1);
  for (const col of k.base) {
    const us = col.map(t => ({ t, u: unitOf({ t, bp: t }, lib) })), cw = Math.max(...us.map(o => o.u.w)); let y = 1;
    const last = Math.min(W - 1, x + 1 + cw); v(last);
    for (const { t, u } of us) {
      if (y + u.h > H - 1) break;
      const it: Item = { id: seq++, t, x: x + 1, y, r: 0 }; it.bp = t; items.push(it);
      for (const p of ports(it, u)) if (p.t === 'out') for (let i = p.x; i < last; i++) path[p.y * W + i] = 1;
      y += u.h;
    }
    x = last;
  }
  return { id, kind: kindId, name, W, H, items, path, rooms: [], doors: [], prof: null, missing: [], stale: true, seq };
}

export interface Person extends Agent {
  todo: string[]; goal: number; seat: number; k: number; T: number; ex: number; out: { cell: number; p: [number, number] } | null;
  t0: number; svc: number; queue: number; eff: RGB; pay: number; price: number; v: RGB; hold: boolean; pre: number; bad: boolean; sh: number;
}
export interface Runtime { it: Item; u: Unit; load: number; seats: (Person | null)[]; token: Person | null; used: number; in: { cell: number; p: [number, number] }[]; out: { cell: number; p: [number, number] }[] }
export const EXIT = -1, TAU = .35;

/** Simula un diseño con gente entrando sin parar y mide su comportamiento. */
export class Interior implements Hooks {
  net: Net; people: Person[] = []; rt = new Map<number, Runtime>(); t = 0; done = 0; failed = 0; warm: number; seq = 1; wip = 1; missing: string[] = [];
  protected fields = new Map<number, { t: number; f: Field }>();
  protected acc = { t: 0, svc: 0, q: 0, eff: [0, 0, 0] as RGB, pay: 0, price: 0, n: 0, from: 0 };
  protected dIn; private dOut; protected gapT = 0;
  readonly perRound: number; kind: Kind; bp: Blueprint; lib: Library;
  constructor(bp: Blueprint, lib: Library, wip = 0) {
    this.bp = bp; this.lib = lib; this.kind = KINDS[bp.kind];
    this.net = new Net(bp.W, bp.H, Uint8Array.from(bp.path), ROADS.inside, this);
    if (this.kind.level === 'edificio') this.net.walls = walls(bp);
    this.dIn = doors(this.kind, bp.W, 'in').filter(d => this.net.open(d.cell, 0)); this.dOut = doors(this.kind, bp.W, 'out').filter(d => this.net.open(d.cell, 0));
    const rm = this.kind.level === 'edificio' ? roomMap(bp) : null;
    for (const it of bp.items) {
      // El acceso tiene que dar a suelo de la misma sala, no al otro lado de una pared
      const u = unitOf(it, lib), ps = ports(it, u).filter(p => !rm || rm[p.y * bp.W + p.x] === rm[it.y * bp.W + it.x]).map(p => ({ t: p.t, cell: this.net.cell(p.x, p.y), p: p.e })).filter(p => this.net.open(p.cell, 0));
      this.rt.set(it.id, { it, u, load: 0, seats: Array(u.cap).fill(null), token: null, used: 0, in: ps.filter(p => p.t === 'in'), out: ps.filter(p => p.t === 'out') });
    }
    this.check(); this.wip = Math.min(this.target(), wip || Infinity); this.perRound = Math.max(4, Math.round(this.wip / 2)); this.warm = this.wip;
  }
  /** Una pieza sirve si se puede llegar desde la entrada y volver a la salida. */
  usable(r: Runtime) {
    if (!r.u.ready || !r.in.length || !r.out.length) return false;
    const f = this.field(r.it.id), e = this.field(EXIT); return this.dIn.some(d => f.dist[d.cell] < 1e9) && r.out.some(o => e.dist[o.cell] < 1e9);
  }
  protected check() {
    if (!this.dIn.length) this.missing.push('suelo en la entrada'); if (!this.dOut.length) this.missing.push('suelo en la salida');
    for (const s of this.kind.steps) if (s.p === undefined && ![...this.rt.values()].some(r => r.u.role === s.role && this.usable(r))) this.missing.push(roleName(s.role));
  }
  /** Cuánta gente cabe dentro sin que el cuello de botella se sature (ley de Little). */
  protected target() {
    if (this.missing.length) return 0; const all = [...this.rt.values()].filter(r => this.usable(r));
    if (isBed(this.kind)) return all.filter(r => rests(r.it.t)).reduce((a, r) => a + r.u.cap, 0);
    let rate = Infinity, tot = 4;
    for (const s of this.kind.steps) { const rs = all.filter(r => r.u.role === s.role); if (!rs.length) continue; const m = (s.n || 1) * (s.p ?? 1), T = rs.reduce((a, r) => a + r.u.t, 0) / rs.length; tot += T * m; rate = Math.min(rate, rs.reduce((a, r) => a + r.u.cap / r.u.t, 0) / m); }
    return Math.max(1, Math.min(Math.floor(slotsOf(this.bp, this.lib).length * (this.kind.steps.some(s => (s.n || 1) > 1) ? this.kind.level === 'complejo' ? .68 : .85 : 1)),  Math.ceil(rate * tot)));
  }
  protected field(id: number) {
    const c = this.fields.get(id); if (c && this.t - c.t < 2) return c.f;
    const f = this.net.field(id === EXIT ? this.dOut.map(d => d.cell) : this.rt.get(id)!.in.map(p => p.cell)); this.fields.set(id, { t: this.t, f }); return f;
  }
  protected plan(steps: Step[]) { return steps.flatMap(s => Math.random() < (s.p ?? 1) ? Array(s.n || 1).fill(s.role) as string[] : []); }
  protected best(p: Person, cell: number, role: string, free: boolean) {
    let b = 0, bs = Infinity; for (const r of this.rt.values()) {
      if (r.u.role !== role || !this.usable(r) || !this.admits(p, r) || (free && r.load >= r.u.cap)) continue;
      const d = this.field(r.it.id).dist[cell]; if (d > 1e9) continue;
      const s = d + Math.max(0, r.load + 1 - r.u.cap) * (r.u.t || 1) / r.u.cap + Math.random() * .3; if (s < bs) { bs = s; b = r.it.id; }
    } return b;
  }
  // Puntos que una vivienda cambia: qué hacer después, a quién admite cada pieza, cuánto dura y qué pasa si falta algo
  protected refill(_p: Person, _cell: number) { /* las visitas traen su recorrido hecho */ }
  protected idle(_p: Person) { return EXIT; }
  protected admits(_p: Person, _r: Runtime) { return true; }
  protected lasts(_p: Person, r: Runtime) { return r.u.t * (.9 + Math.random() * .2); }
  protected served(_p: Person, _r: Runtime) { /* nada */ }
  protected lacks(p: Person) { p.todo.shift(); p.eff[1] -= 6; }
  protected aim(p: Person, cell: number) {
    this.refill(p, cell);
    while (p.todo.length) {
      let id = this.best(p, cell, p.todo[0], true); if (id) { p.todo.shift(); return this.go(p, id); }
      id = this.best(p, cell, 'espera', true); if (id) { p.hold = true; return this.go(p, id); }
      id = this.best(p, cell, p.todo[0], false); if (id) { p.todo.shift(); return this.go(p, id); }
      this.lacks(p);
    } p.goal = this.idle(p);
  }
  protected go(p: Person, id: number) { p.goal = id; this.rt.get(id)!.load++; }
  decide(a: Agent, cell: number): Move {
    const p = a as Person; if (!p.goal) this.aim(p, cell);
    if (!p.goal) { const o = [0, 1, 2, 3].filter(d => this.net.open(this.net.neighbor(cell, d), 0)); return o.length ? { d: o[Math.floor(Math.random() * o.length)] } : null; }
    if (p.goal === EXIT) { const d = this.dOut.find(d => d.cell === cell); if (d) return { leave: d.p }; }
    else { const r = this.rt.get(p.goal)!, d = r.in.find(d => d.cell === cell); if (d) { if (p.seat < 0) { const s = r.seats.indexOf(null); if (s < 0) return null; r.seats[s] = p; p.seat = s; } return { enter: d.p }; } }
    const d = this.field(p.goal).next[cell]; if (d < 0) { this.fail(p); return null; } return { d };
  }
  arrived(a: Agent) { const p = a as Person, r = this.rt.get(p.goal)!; p.st = 'in'; p.T = p.k = p.hold ? Infinity : this.lasts(p, r); p.ex = -1; p.a = p.b; }
  left(a: Agent) { this.finish(a as Person, true); }
  stuck(a: Agent) {
    const p = a as Person, door = p.goal > 0 && this.rt.get(p.goal)!.in.some(d => d.cell === this.net.neighbor(p.c, p.d));
    if (p.wait > (door ? 60 : 30)) this.fail(p); else if (!door) this.net.uturn(p);
  }
  protected fail(p: Person) { this.net.remove(p); if (p.goal > 0) { const r = this.rt.get(p.goal)!; r.load--; if (p.seat >= 0) r.seats[p.seat] = null; } p.bad = true; p.eff[1] -= 15; this.finish(p, false); }
  protected finish(p: Person, ok: boolean) {
    p.st = 'off'; const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1); this.done++; if (!ok) this.failed++;
    if (this.done === this.warm) { this.acc.from = this.t; for (const r of this.rt.values()) r.used = 0; this.net.heat.fill(0); this.failed = 0; }
    if (this.done <= this.warm) return; const A = this.acc; A.n++; A.t += this.t - p.t0; A.svc += p.svc; A.q += p.queue; A.pay += p.pay; A.price += p.price; for (let i = 0; i < 3; i++) A.eff[i] += p.eff[i] - (i === 1 ? p.queue * .25 : 0);
  }
  get rounds() { return Math.max(0, Math.floor((this.done - this.warm) / this.perRound)); }
  protected spawn(dt: number) {
    this.gapT -= dt;
    if (!this.missing.length && this.people.length < this.wip && this.gapT <= 0) {
      const d = this.dIn[Math.floor(Math.random() * this.dIn.length)], p: Person = { ...newAgent(this.seq++), todo: this.plan(this.kind.steps), goal: 0, seat: -1, k: 0, T: 0, ex: -1, out: null, t0: this.t, svc: 0, queue: 0, eff: [0, 0, 0], pay: 0, price: 0, v: [45 + Math.random() * 20, 40 + Math.random() * 20, 60 + Math.random() * 20], hold: false, pre: 0, bad: false, sh: 0 };
      if (this.net.inject(p, d.cell, d.p)) { this.people.push(p); this.gapT = .4; }
    }
  }
  step(dt: number) {
    this.t += dt; this.spawn(dt); this.net.step(dt);
    for (const p of [...this.people]) {
      if (p.st === 'lane') { if (p.wait > 0) p.queue += dt; continue; }
      if (p.st !== 'in') continue;
      const r = this.rt.get(p.goal)!, seat = world(r.it, r.u, ...r.u.slots[p.seat % r.u.slots.length]);
      if (p.hold) { p.queue += dt * .4; if (p.k === Infinity) { const id = this.best(p, r.out[0]?.cell ?? 0, p.todo[0], true); if (id) { p.todo.shift(); this.rt.get(id)!.load++; p.pre = id; p.k = 0; } } }
      else if (p.k > 0) { const q = Math.min(dt, p.k), f = q / p.T; p.svc += q; r.used += q; p.pay += r.u.pay * f; p.price += r.u.price * f; for (let i = 0; i < 3; i++) { p.eff[i] += r.u.eff[i] * f; p.v[i] = Math.max(0, Math.min(100, p.v[i] + (r.u.eff[i] + (i === 2 ? r.u.pay * .7 : 0)) * f)); } p.k -= dt; if (p.k <= 0) this.served(p, r); }
      if (p.k > 0) { const s = p.T === Infinity ? 1 : Math.min(1, (p.T - p.k) / TAU); glide(p, p.a, seat, s); if (p.T === Infinity) { p.x = seat[0]; p.y = seat[1]; } continue; }
      if (p.ex < 0) { if (r.token || !r.out.length) continue; r.token = p; p.ex = TAU; p.out = r.out[Math.floor(Math.random() * r.out.length)]; }
      p.ex = Math.max(0, p.ex - dt); glide(p, seat, p.out!.p, 1 - p.ex / TAU);
      if (p.ex === 0) {
        const old = p.goal, s = p.seat; p.goal = p.pre; p.seat = -1; const h = p.hold; p.hold = false;
        if (this.net.inject(p, p.out!.cell, p.out!.p)) { r.token = null; r.seats[s] = null; r.load--; p.pre = 0; }
        else if ((p.st as string) === 'off') { r.token = null; r.seats[s] = null; r.load--; }
        else { if (p.goal > 0 && p.goal !== p.pre) { this.rt.get(p.goal)!.load--; if (p.seat >= 0) this.rt.get(p.goal)!.seats[p.seat] = null; if (this.rt.get(p.goal)!.u.role === 'espera') { /* sigue pendiente */ } else p.todo.unshift(this.rt.get(p.goal)!.u.role); } p.goal = old; p.seat = s; p.hold = h; }
      }
    }
  }
  profile(): Profile | null {
    const A = this.acc; if (!A.n || this.missing.length) return null; const n = A.n, t = A.t / n, tot = A.t || 1, r1 = (v: number) => Math.round(v * 10) / 10;
    const elapsed = Math.max(1, this.t - A.from);
    return { t: r1(t), cap: this.wip, perMin: r1((n - this.failed) / elapsed * 60), eff: A.eff.map(v => r1(v / n)) as RGB, pay: r1(A.pay / n), price: r1(A.price / n), split: [A.svc / tot, Math.max(0, 1 - (A.svc + A.q) / tot), Math.min(1, A.q / tot)].map(v => Math.round(v * 100)) as RGB, abandon: Math.round(this.failed / n * 100), rounds: this.rounds };
  }
  /** Ocupación media de cada pieza, de 0 a 1. */
  usage(id: number) { const r = this.rt.get(id)!; return r.u.cap && this.done > this.warm ? Math.min(1, r.used / (r.u.cap * Math.max(1, this.t - this.acc.from))) : 0; }
}
function glide(p: Agent, a: [number, number], b: [number, number], f: number) { p.x = a[0] + (b[0] - a[0]) * f; p.y = a[1] + (b[1] - a[1]) * f; }
export const roleName = (r: string) => Object.values(ELEMENTS).find(x => x.role === r)?.name.toLowerCase() || Object.values(KINDS).find(x => x.role === r)?.name.toLowerCase() || r;

/** ¿Cabe la pieza sin pisar nada? */
export function fits(it: Item, u: { w: number; h: number }, W: number, H: number, items: Item[], path: ArrayLike<number>, lib: Library, dims: (i: Item) => { w: number; h: number } = i => unitOf(i, lib)) {
  const [w, h] = size(it, u); if (it.x < 0 || it.y < 0 || it.x + w > W || it.y + h > H) return false;
  for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) if (path[y * W + x]) return false;
  return items.every(o => { if (o.id === it.id) return true; const [a, b] = size(o, dims(o)); return o.x >= it.x + w || it.x >= o.x + a || o.y >= it.y + h || it.y >= o.y + b; });
}
