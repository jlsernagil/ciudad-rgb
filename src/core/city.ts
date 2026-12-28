// La ciudad: horas del día, vecinos, turistas, transporte y economía.
// Los edificios son módulos cerrados: solo se usa el perfil medido de su diseño.
import type { Citizen, Item, Library, Need, Needs, RGB, Transport } from './types.ts';
import { CITIZENS, KINDS, ROADS, TRANSPORT } from '../data/catalog.ts';
import { ports, size, world } from './geom.ts';
import { Net, newAgent, type Agent, type Field, type Hooks, type Move } from './traffic.ts';
import { LOSS, NEEDS } from './home.ts';
import { designCost, fits, isBed, slotsOf } from './design.ts';

export const N = 80, ZONE = 20, NZ = N / ZONE, HOUR = 10, DAY = 24 * HOUR;
export const RULES = { decay: [.42, .42, .06] as RGB, share: .6, upkeep: .1, energy: 10, bedtime: 21, dawn: 6.5, importFood: { n: 20, cost: 60 }, startGold: 3000 };

export interface Resident extends Agent {
  ty: Citizen; v: RGB; home: number; goal: number; last: number; seat: number; k: number; T: number; ex: number; out: Door | null;
  ride: { to: number; mode: Transport['mode'] } | null; walk: boolean; nights: number; stay: number; hotel: number; spent: number;
  /** Necesidades y enfermedad: salen de casa con lo que su vivienda les da. */
  n: Needs; ill: boolean;
  t0: number; travel: number; awake: number; asleep: boolean; vigil: boolean; bed: number; wake: number; lost: number;
}
interface Car extends Agent { mode: 'bus' | 'taxi'; pax: Resident[]; stop: number; dwell: number; goal: number; old: number }
interface Door { cell: number; p: [number, number] }
export interface Unit { it: Item; w: number; h: number; role: string; cap: number; t: number; eff: RGB; pay: number; price: number; slots: [number, number][]; seats: (Resident | null)[]; load: number; token: Resident | null; in: Door[]; out: Door[]; tr: Transport | null; visits: number; money: number; ok: boolean }
interface Link { from: number; to: number; w: number; id: number; a: number; b: number; mode: Transport['mode'] }
export interface Report { day: number; income: number; costs: number; slept: number; residents: number; tourists: number; happy: number; rep: number; travel: number }
export interface CityState {
  t: number; gold: number; rep: number; food: number; saber: number; defensa: number; tax: number; seq: number;
  zones: number[]; items: Item[]; path: number[]; log: Report[]; lost: { muerte: number; exilio: number }; folk: { ty: Citizen; v: RGB; home: number; nights: number; stay: number; spent: number }[];
}

export class City implements Hooks {
  s: CityState; lib: Library; net!: Net; units = new Map<number, Unit>(); folk: Resident[] = []; cars: Car[] = []; msg = '';
  private fields = new Map<string, { t: number; f: Field; links: Link[] }>(); private pid = 1; private flow = { in: 0, out: 0, t: 0, happy: 0, spent: 0 };
  private guests = 0; private nextGuest = 0; private nextMove = 2; private metroT = 0; private dt = 0; private flags = { report: -1, vigil: -1, guests: -1 };
  private transit: Omit<Link, 'id'>[] = [];
  constructor(s: CityState, lib: Library) { this.s = s; this.lib = lib; this.rebuild(); for (const f of s.folk) this.addResident(f.ty, f); if (this.hour > 7) this.flags.guests = this.day; if (this.hour > RULES.dawn) this.flags.report = this.day; }
  /** Resumen del día en curso, para informes y pruebas. */
  today() { return { ...this.flow }; }
  get day() { return Math.floor(this.s.t / DAY); }
  get hour() { return this.s.t % DAY / HOUR; }
  get night() { return this.hour >= RULES.bedtime || this.hour < RULES.dawn; }
  get allAsleep() { return this.night && this.folk.every(p => p.asleep); }
  dims = (i: Item) => TRANSPORT[i.t] || KINDS[i.t];
  zoneOf = (x: number, y: number) => Math.floor(y / ZONE) * NZ + Math.floor(x / ZONE);
  owns(x: number, y: number) { return x >= 0 && y >= 0 && x < N && y < N && !!this.s.zones[this.zoneOf(x, y)]; }
  zoneCost() { return Math.round(400 * 1.6 ** (this.s.zones.filter(Boolean).length - 1) / 50) * 50; }
  priceOf(t: string, bp?: string) { return TRANSPORT[t] ? TRANSPORT[t].cost : designCost(this.lib[bp || t], this.lib); }
  canPlace(it: Item) { const d = this.dims(it), [w, h] = size(it, d); return this.owns(it.x, it.y) && this.owns(it.x + w - 1, it.y) && this.owns(it.x, it.y + h - 1) && this.owns(it.x + w - 1, it.y + h - 1) && fits(it, d, N, N, this.s.items, this.s.path, this.lib, this.dims); }

  /** Vuelve a leer mapa y perfiles tras una edición. Quien pierda el suelo o el edificio vuelve a casa. */
  rebuild() {
    const old = this.units; this.units = new Map(); this.fields.clear();
    if (!this.net) this.net = new Net(N, N, Uint8Array.from(this.s.path), ROADS.city, this); else this.net.path.set(this.s.path);
    for (const it of this.s.items) {
      const tr = TRANSPORT[it.t] || null, d = this.dims(it), bp = it.bp ? this.lib[it.bp] : null, pr = bp?.prof, o = old.get(it.id);
      const ps = ports(it, d).map(p => ({ t: p.t, cell: this.net.cell(p.x, p.y), p: p.e })).filter(p => this.net.open(p.cell, tr && tr.mode !== 'metro' ? 1 : 0)), cap = tr ? tr.seats : pr?.cap || 0;
      const slots = (tr ? Array.from({ length: cap }, (_, i) => [d.w * (.2 + .6 * (i % 4) / 3), d.h * (.25 + .5 * (Math.floor(i / 4) + .5) / Math.ceil(cap / 4))]) : slotsOf(bp!, this.lib)) as [number, number][];
      const u: Unit = { it, w: d.w, h: d.h, role: tr ? 'transporte' : KINDS[it.t].role, cap, t: pr?.t || 0, eff: pr?.eff || [0, 0, 0], pay: pr?.pay || 0, price: tr ? tr.price : pr?.price || 0, slots, seats: Array(cap).fill(null), load: 0, token: null, in: ps.filter(p => p.t === 'in'), out: ps.filter(p => p.t === 'out'), tr, visits: o?.visits || 0, money: o?.money || 0, ok: false };
      u.ok = !!u.in.length && !!u.out.length && (!!tr || !!pr); this.units.set(it.id, u);
    }
    for (const c of [...this.cars]) if (!this.net.open(c.c, 1) || (c.st === 'lane' && !this.net.open(this.net.neighbor(c.c, c.d), 1))) this.dropCar(c);
    for (const p of [...this.folk]) {
      const u = this.units.get(p.goal), o = old.get(p.goal), grounded = p.st === 'lane' ? this.net.open(p.c, 0) && this.net.open(this.net.neighbor(p.c, p.d), 0) : p.st === 'node' ? this.net.open(p.c, 0) : true;
      const same = u && o && u.it.x === o.it.x && u.it.y === o.it.y && u.it.r === o.it.r && u.cap === o.cap && u.ok;
      if (p.home && !this.units.has(p.home)) p.home = 0;
      if (p.st === 'ride') continue;
      if (!grounded || (p.goal > 0 && !same && p.st !== 'lane')) { this.sendHome(p); continue; }
      if (p.goal > 0 && !same) { p.goal = 0; p.seat = -1; } else if (u && p.goal > 0) { u.load++; if (p.seat >= 0) u.seats[p.seat] = p; if (p.st === 'in' && p.ex >= 0) u.token = p; }
      if (p.st === 'in' && p.ride) { this.sendHome(p); }
    }
    this.makeTransit();
  }
  private makeTransit() {
    this.transit = []; const st = (m: string) => [...this.units.values()].filter(u => u.tr?.mode === m && u.ok);
    const bus = st('bus'); for (const b of bus) { const f = this.net.field([b.in[0].cell], 1); for (const a of bus) if (a !== b && f.dist[a.out[0].cell] < 1e9) this.transit.push({ from: a.in[0].cell, to: b.out[0].cell, w: 4 + f.dist[a.out[0].cell] * 1.2, a: a.it.id, b: b.it.id, mode: 'bus' }); }
    const met = st('metro'); for (const a of met) for (const b of met) if (a !== b) this.transit.push({ from: a.in[0].cell, to: b.out[0].cell, w: 5 + Math.hypot(a.it.x - b.it.x, a.it.y - b.it.y) / 10, a: a.it.id, b: b.it.id, mode: 'metro' });
  }
  private field(goal: number, kind: 'walk' | 'any' | 'car') {
    const key = kind + goal, c = this.fields.get(key); if (c && this.s.t - c.t < 4) return c;
    const g = this.units.get(goal)?.in.map(d => d.cell) || []; let links: Link[] = [];
    if (kind === 'any') {
      links = this.transit.map((l, id) => ({ ...l, id }));
      const cf = this.field(goal, 'car').f; for (const u of this.units.values()) if (u.tr?.mode === 'taxi' && u.ok && u.it.id !== goal && cf.dist[u.out[0].cell] < 1e9) for (const to of g) if (this.net.open(to, 1)) links.push({ from: u.in[0].cell, to, w: 6 + cf.dist[u.out[0].cell], id: links.length, a: u.it.id, b: goal, mode: 'taxi' });
    }
    const f = { t: this.s.t, f: this.net.field(g, kind === 'car' ? 1 : 0, links), links }; this.fields.set(key, f); return f;
  }
  // ---------- Población ----------
  beds(role = 'dormir') { let n = 0; for (const u of this.units.values()) if (u.role === role && u.ok) n += u.cap; return n; }
  residents() { return this.folk.filter(p => p.ty !== 'estrella'); }
  tourists() { return this.folk.filter(p => p.ty === 'estrella'); }
  private vacancy(role: string) { for (const u of this.units.values()) if (u.role === role && u.ok) { const used = this.folk.filter(p => (role === 'hotel' ? p.hotel : p.home) === u.it.id).length; if (used < u.cap) return u.it.id; } return 0; }
  private gates() { return [...this.units.values()].filter(u => u.role === 'puerta' && u.ok); }
  private person(ty: Citizen, v: RGB): Resident { return { ...newAgent(this.pid++), ty, v, home: 0, goal: 0, last: 0, seat: -1, k: 0, T: 0, ex: -1, out: null, ride: null, walk: false, nights: 0, stay: 0, hotel: 0, spent: 0, n: { comida: 60, sueno: 80, bano: 70, higiene: 65, ocio: 50 }, ill: false, t0: 0, travel: 0, awake: 0, asleep: false, vigil: false, bed: RULES.bedtime - .3 + Math.random() * .7, wake: RULES.dawn + .3 + Math.random() * 1.4, lost: 0 }; }
  private addResident(ty: Citizen, f?: CityState['folk'][0]) { const p = this.person(ty, f ? [...f.v] : [75, 65, 45]); if (f) { p.home = f.home; p.nights = f.nights; p.stay = f.stay; p.spent = f.spent; } this.folk.push(p); this.sendHome(p); return p; }
  /** Coloca a alguien en su casa (o en la puerta de la ciudad) sin pasar por la calle. */
  private sendHome(p: Resident) {
    this.net.remove(p); this.release(p); p.ride = null; p.ex = -1; const u = this.units.get(p.home) || this.gates()[0]; p.st = 'off'; p.lost = 2 + Math.random() * 3; p.goal = 0; p.asleep = false;
    if (!u?.ok) return; const i = u.seats.indexOf(null); if (i < 0) return; u.seats[i] = p; u.load++; p.seat = i; p.goal = u.it.id; p.st = 'in'; p.T = p.k = p.lost; p.a = u.in[0].p; p.lost = 0;
  }
  private release(p: Resident) { const u = this.units.get(p.goal); if (u && p.goal > 0) { u.load = Math.max(0, u.load - 1); const i = u.seats.indexOf(p); if (i >= 0) u.seats[i] = null; if (u.token === p) u.token = null; } for (const s of this.units.values()) if (s.tr) { const i = s.seats.indexOf(p); if (i >= 0) { s.seats[i] = null; s.load = Math.max(0, s.load - 1); if (s.token === p) s.token = null; } } p.goal = 0; p.seat = -1; }
  private remove(p: Resident) { this.net.remove(p); this.release(p); const i = this.folk.indexOf(p); if (i >= 0) this.folk.splice(i, 1); }
  private pay(n: number) { this.s.gold += n; if (n > 0) this.flow.in += n; else this.flow.out -= n; }

  // ---------- Decisiones ----------
  private choose(p: Resident, cell: number) {
    const h = this.hour, C = CITIZENS[p.ty], tour = p.ty === 'estrella'; let best: Unit | null = null, bs = -.4;
    const leaving = tour && (p.nights >= p.stay && h > 18.5 || p.lost > 0);
    const sleep = h >= p.bed || h < RULES.dawn;
    for (const u of this.units.values()) {
      if (!u.ok || u.tr) continue; const isHome = u.role === 'dormir' || u.role === 'hotel';
      if (leaving || (sleep && tour && !p.hotel)) { if (u.role !== 'puerta') continue; }
      else if (sleep) { if (u.it.id !== (tour ? p.hotel : p.home)) continue; }
      else if (isHome || u.role === 'puerta' || (u.role === 'trabajo' && tour) || (u.role === 'militar' && p.ty !== 'triangulo') || (u.role === 'estudio' && p.ty !== 'cuadrado')) continue;
      else if (u.it.id === p.last && !u.pay && u.role !== 'estudio') continue;
      if (u.load >= u.cap && u.it.id !== p.home) continue;
      if (u.role === 'comida' && this.s.food < 1) continue;
      const w = this.field(u.it.id, 'walk').f.dist[cell], dist = Math.min(w, this.field(u.it.id, 'any').f.dist[cell]); if (!(dist < 1e9)) continue;
      if (sleep || leaving) { const s = 100 - dist; if (s > bs) { bs = s; best = u; } continue; }
      if (u.price && p.v[2] < u.price * .8) continue; if (h + (dist + u.t) / HOUR > 22) continue;
      const e: RGB = [u.eff[0], u.eff[1], u.eff[2] + u.pay * (1 - this.s.tax)]; let s = -(dist + u.t * .4) * .012 + Math.random() * .15;
      for (let k = 0; k < 3; k++) { const a = Math.max(0, p.v[k]), b = Math.max(0, Math.min(100, a + e[k])); s += C.w[k] * Math.log((b + 6) / (a + 6)); }
      if (p.v[0] + e[0] < 8) s -= 3; const b = C.bonus[u.role]; if (b && h >= b[0] && h < b[1]) s += b[2];
      if (u.role === 'comida') s += (60 - p.n.comida) / 45; if (u.role === 'ocio') s += (55 - p.n.ocio) / 80; if (u.role === 'salud') s += p.ill ? 2.5 : -.4;
      if (s > bs) { bs = s; best = u; }
    }
    p.goal = 0; p.wait = 0; if (best) { p.goal = best.it.id; best.load++; p.walk = false; p.t0 = this.s.t; }
  }
  decide(a: Agent, cell: number): Move {
    if (a.ly) return this.drive(a as Car, cell);
    const p = a as Resident; if (p.goal && p.goal > 0 && !this.units.get(p.goal)?.ok) this.release(p);
    if (!p.goal) this.choose(p, cell);
    if (!p.goal) { const o = [0, 1, 2, 3].filter(d => this.net.open(this.net.neighbor(cell, d), 0)); return o.length ? { d: o[Math.floor(Math.random() * o.length)] } : null; }
    const u = this.units.get(p.goal)!, door = u.in.find(d => d.cell === cell);
    if (door) { if (p.seat < 0) { const i = u.seats.indexOf(null); if (i < 0) { if (p.wait > 8) { p.last = p.goal; this.release(p); } return null; } u.seats[i] = p; p.seat = i; } return { enter: door.p }; }
    const F = this.field(p.goal, p.walk ? 'walk' : 'any'); let n = F.f.next[cell];
    if (n >= 10) {
      const l = F.links[n - 10], s = l && this.units.get(l.a), i = s ? s.seats.indexOf(null) : -1;
      if (!s || i < 0 || p.v[2] < s.price || cell !== s.in[0].cell) { p.walk = true; n = this.field(p.goal, 'walk').f.next[cell]; }
      else { p.ride = { to: l.b, mode: l.mode }; s.seats[i] = p; s.load++; return { enter: s.in[0].p }; }
    }
    if (n < 0) { p.walk = true; this.release(p); return null; } return { d: n };
  }
  arrived(a: Agent) {
    const p = a as Resident; p.st = 'in'; p.a = p.b; p.ex = -1;
    if (p.ride) { const s = [...this.units.values()].find(u => u.tr && u.seats.includes(p))!; p.T = p.k = Infinity; p.v[2] -= s.price; this.pay(s.price); s.visits++; s.money += s.price; return; }
    this.start(p);
  }
  private start(p: Resident) {
    const u = this.units.get(p.goal)!; p.asleep = false;
    if (u.role === 'dormir' || u.role === 'hotel') { p.asleep = true; const h = this.hour, w = p.wake - h + (h > 12 ? 24 : 0); p.T = p.k = Math.max(5, w * HOUR); }
    else { p.T = p.k = u.t * (.9 + Math.random() * .2) / (u.it.bp && (KINDS[u.it.t].energy || 0) > 0 ? this.power().q : 1); if (u.role === 'comida') this.s.food--; }
  }
  left() { /* en la ciudad nadie abandona la red: se sale por una estación */ }
  stuck(a: Agent) {
    if (a.ly) { if (a.wait > 25) this.dropCar(a as Car); return; } const p = a as Resident;
    if (a.wait > 40) { p.v[1] -= 10; this.sendHome(p); } else if (this.net.uturn(p)) p.walk = Math.random() < .5;
  }
  private finish(p: Resident, u: Unit) {
    const K = KINDS[u.it.t], boost = 1 + Math.min(.5, this.s.saber / 1000); let m = u.price * RULES.share + u.pay * this.s.tax * boost; if (u.price) p.spent += u.price;
    this.pay(m); u.visits++; u.money += m; if (K.makes) { this.s.food += K.makes.food || 0; this.s.saber += K.makes.saber || 0; this.s.defensa += K.makes.defensa || 0; }
    if (u.role === 'dormir' || u.role === 'hotel') { p.asleep = false; p.nights++; p.bed = RULES.bedtime - .3 + Math.random() * .7; if (u.role === 'hotel') { this.pay(35); u.money += 35; p.v[2] = Math.max(0, p.v[2] - 35); p.spent += 35; p.hotel = 0; } }
    if (u.role === 'comida') p.n.comida = Math.min(100, p.n.comida + 65); if (u.role === 'ocio') p.n.ocio = Math.min(100, p.n.ocio + 55); if (u.role === 'salud') p.ill = false;
    if (u.role === 'dormir') { const f = this.lib[u.it.bp!].prof?.needs; if (f) for (const k of NEEDS) p.n[k as Need] = Math.min(100, f[k] + 15); if (Math.random() < .4) p.ill = false; }
    if (u.role === 'hotel') Object.assign(p.n, { sueno: 95, higiene: 85, bano: 90 });
    p.last = p.goal; if (u.role === 'puerta' && p.ty === 'estrella' && p.awake > 10) this.farewell(p);
  }
  /** Un turista se va: cuanto más sano, más feliz y con menos dinero, mejor. */
  private farewell(p: Resident) {
    const sat = p.v[0] * .3 + p.v[1] * .4 + (100 - p.v[2]) * .3; this.s.rep = Math.max(0, Math.min(100, this.s.rep + (sat - 62) * .04)); this.flow.t++; this.flow.happy += sat; this.flow.spent += p.spent; this.remove(p);
  }
  power() { let c = RULES.energy, u = 0; for (const x of this.units.values()) if (x.ok && !x.tr) { const e = KINDS[x.it.t].energy || 0; const inner = KINDS[x.it.t].level === 'complejo' ? this.lib[x.it.bp!].items.reduce((a, i) => a + Math.max(0, KINDS[i.t]?.energy || 0), 0) * .5 : 0; if (e < 0) c -= e; else u += e + inner; } return { c, u: Math.round(u), q: u > c ? Math.max(.3, c / u) : 1 }; }
  upkeep() { let c = 0; for (const u of this.units.values()) c += (u.tr ? u.tr.cost : designCost(this.lib[u.it.bp!], this.lib)) * RULES.upkeep; return c; }

  // ---------- Vehículos ----------
  private stops() { return [...this.units.values()].filter(u => u.tr?.mode === 'bus' && u.ok); }
  private drive(c: Car, cell: number): Move {
    const u = this.units.get(c.goal); if (!u) { this.dropCar(c); return null; }
    if (u.in.some(d => d.cell === cell)) {
      if (c.mode === 'taxi') { const p = c.pax[0]; this.net.remove(c); this.cars.splice(this.cars.indexOf(c), 1); if (p) { p.ride = null; const i = u.seats.indexOf(null); if (p.goal !== c.goal || i < 0) this.sendHome(p); else { u.seats[i] = p; p.seat = i; p.st = 'in'; p.a = u.in[0].p; this.start(p); } } return null; }
      if (c.dwell === 0) {
        for (const p of c.pax.filter(p => p.ride?.to === c.goal)) { const i = u.seats.indexOf(null); if (i < 0) break; c.pax.splice(c.pax.indexOf(p), 1); u.seats[i] = p; u.load++; p.ride = null; p.st = 'in'; p.k = 0; p.T = 1; p.ex = -1; p.a = u.out[0].p; }
        for (let i = 0; i < u.seats.length && c.pax.length < 8; i++) { const p = u.seats[i]; if (p?.ride && p.st === 'in') { u.seats[i] = null; u.load--; p.st = 'ride'; c.pax.push(p); } }
      }
      c.dwell += this.dt; if (c.dwell < 1.2) return null;
      const s = this.stops(), i = s.findIndex(x => x.it.id === c.goal); c.goal = s[(i + 1) % s.length].it.id; c.dwell = 0;
    }
    const n = this.field(c.goal, 'car').f.next[cell]; if (n < 0) { this.dropCar(c); return null; } return { d: n };
  }
  private dropCar(c: Car) { this.net.remove(c); const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); for (const p of c.pax) this.sendHome(p); }
  private traffic() {
    const s = this.stops(), buses = this.cars.filter(c => c.mode === 'bus'), want = s.length > 1 ? Math.ceil(s.length / 2) : 0;
    if (buses.length > want && !buses[0].pax.length) this.dropCar(buses[0]);
    const spawn = (u: Unit, mode: Car['mode'], goal: number, pax: Resident[]) => { const c: Car = { ...newAgent(this.pid++, 1), mode, pax, stop: 0, dwell: 0, goal, old: 0 }; if (!this.net.inject(c, u.out[0].cell, this.net.center(u.out[0].cell))) return false; this.cars.push(c); return true; };
    if (buses.length < want) { const u = s[buses.length * 2 % s.length], i = s.indexOf(u); spawn(u, 'bus', s[(i + 1) % s.length].it.id, []); }
    for (const u of this.units.values()) if (u.tr?.mode === 'taxi' && u.ok) { const p = u.seats.find(p => p?.ride && p.st === 'in'); if (p && Math.random() < .05 && spawn(u, 'taxi', p.ride!.to, [p])) { u.seats[u.seats.indexOf(p)] = null; u.load--; p.st = 'ride'; } }
    if (this.s.t > this.metroT) { this.metroT = this.s.t + 9; for (const u of this.units.values()) if (u.tr?.mode === 'metro') for (const p of [...u.seats]) if (p?.ride && p.st === 'in') { const to = this.units.get(p.ride.to), i = to ? to.seats.indexOf(null) : -1; if (!to || i < 0) continue; u.seats[u.seats.indexOf(p)] = null; u.load--; to.seats[i] = p; to.load++; p.ride = null; p.ex = -1; p.T = p.k = 1 + Math.hypot(u.it.x - to.it.x, u.it.y - to.it.y) / 10; p.a = to.out[0].p; } }
  }
  // ---------- Paso del tiempo ----------
  private calendar() {
    const h = this.hour, d = this.day, gs = this.gates();
    if (h >= 8 && this.flags.guests < d) { this.flags.guests = d; this.guests = Math.round(gs.reduce((a, u) => a + (KINDS[u.it.t].gate || 0), 0) * (.15 + .85 * this.s.rep / 100) * (.85 + Math.random() * .3)); }
    if (this.guests && h > 8 && h < 13 && this.s.t > this.nextGuest) { this.nextGuest = this.s.t + 1.6; this.guests--; this.arrive('estrella'); }
    if (h > 7 && h < 20 && this.s.t > this.nextMove) { this.nextMove = this.s.t + 4; const home = this.vacancy('dormir'), r = this.residents(); if (home && gs.length && (r.length < 8 || r.reduce((a, p) => a + p.v[1], 0) / r.length > 35)) { const has = (x: string) => [...this.units.values()].some(u => u.role === x && u.ok), frac = (t: Citizen) => r.filter(p => p.ty === t).length / Math.max(1, r.length); const ty: Citizen = has('estudio') && frac('cuadrado') < .2 ? 'cuadrado' : has('militar') && frac('triangulo') < .12 ? 'triangulo' : 'circulo'; const p = this.arrive(ty); if (p) p.home = home; } }
    if (h >= 19 && h < 21) for (const p of this.tourists()) if (!p.hotel && p.nights < p.stay && p.v[2] >= 20) p.hotel = this.vacancy('hotel');
    if (h >= 2 && h < 3 && this.flags.vigil < d) { this.flags.vigil = d; for (const p of this.residents()) if (!p.asleep) { p.v[0] -= 25; p.v[1] -= 20; p.vigil = true; } else p.vigil = false; }
    if (h >= RULES.dawn && this.flags.report < d) {
      this.flags.report = d; const c = this.upkeep(); this.pay(-c); const r = this.residents(), F = this.flow, aw = this.folk.reduce((a, p) => a + p.awake, 0);
      this.s.log.push({ day: d, income: Math.round(F.in), costs: Math.round(F.out), slept: r.filter(p => !p.vigil).length, residents: r.length, tourists: F.t, happy: F.t ? Math.round(F.happy / F.t) : 0, rep: Math.round(this.s.rep), travel: aw ? Math.round(this.folk.reduce((a, p) => a + p.travel, 0) / aw * 100) : 0 });
      if (this.s.log.length > 30) this.s.log.shift(); this.flow = { in: 0, out: 0, t: 0, happy: 0, spent: 0 }; for (const p of this.folk) p.travel = p.awake = 0;
    }
  }
  private arrive(ty: Citizen) {
    const g = this.gates(), W = g.reduce((a, u) => a + (KINDS[u.it.t].gate || 1), 0); let r = Math.random() * W; const u = g.find(u => (r -= KINDS[u.it.t].gate || 1) <= 0) || g[0]; if (!u) return null; const i = u.seats.indexOf(null); if (i < 0) return null;
    const p = this.person(ty, ty === 'estrella' ? [60 + Math.random() * 15, 45 + Math.random() * 15, 100] : [70, 60, 40]); if (ty === 'estrella') p.stay = Math.random() < .5 ? 1 : 2; p.goal = u.it.id; p.seat = i; u.seats[i] = p; u.load++; p.st = 'in'; p.T = p.k = 2 + Math.random() * 2; p.a = u.in[0].p; this.folk.push(p); return p;
  }
  step(dt: number) {
    this.dt = dt; this.s.t += dt; this.calendar(); this.traffic(); this.net.step(dt);
    for (const p of [...this.folk]) {
      if (p.st === 'off') { p.lost -= dt; if (p.lost <= 0) { if (this.gates().length || this.units.has(p.home)) this.sendHome(p); else { this.remove(p); continue; } } }
      if (!p.asleep) { p.awake += dt; if (p.st !== 'in' || p.ride) p.travel += dt; const m = p.ty === 'estrella' ? .6 : 1; for (let k = 0; k < 3; k++) p.v[k] -= RULES.decay[k] * dt * (k === 2 && p.ty === 'estrella' ? 0 : m); }
      if (!p.asleep) { for (const k of NEEDS) if (k !== 'bano') p.n[k] = Math.max(0, p.n[k] - LOSS[k] / HOUR * dt); if (!p.ill && Math.random() < dt * (p.n.higiene < 25 ? .0012 : .0001)) p.ill = true; }
      if (p.ill) p.v[0] -= .12 * dt; if (p.n.comida < 8) p.v[0] -= .1 * dt;
      if (p.st === 'in') this.inside(p, dt);
      if (!this.folk.includes(p)) continue;
      for (let k = 0; k < 3; k++) p.v[k] = Math.max(0, Math.min(100, p.v[k]));
      if (p.v[0] <= 0) { this.s.lost.muerte++; this.remove(p); } else if (p.v[1] <= 0) { this.s.lost.exilio++; if (p.ty === 'estrella') this.s.rep = Math.max(0, this.s.rep - 2); this.remove(p); }
    }
  }
  private inside(p: Resident, dt: number) {
    const st = p.ride || p.goal <= 0 || !this.units.get(p.goal)?.seats.includes(p) ? [...this.units.values()].find(u => u.seats.includes(p)) : this.units.get(p.goal); if (!st) { this.sendHome(p); return; }
    const i = st.seats.indexOf(p), seat = world(st.it, st, ...(st.slots[i % Math.max(1, st.slots.length)] || [st.w / 2, st.h / 2])), at = !st.tr;
    if (p.k > 0) {
      const q = Math.min(dt, p.k); if (at && p.T > 0 && p.T < Infinity && (st.role !== 'puerta' || p.awake > 10)) { const real = p.lost === 0 && (p.asleep || (st.role !== 'dormir' && st.role !== 'hotel')); if (real) for (let k = 0; k < 3; k++) p.v[k] += (st.eff[k] + (k === 2 ? st.pay * (1 - this.s.tax) : 0)) * q / p.T; }
      p.k -= dt; const f = Math.min(1, p.T === Infinity ? 1 : (p.T - p.k) / .35); p.x = p.a[0] + (seat[0] - p.a[0]) * f; p.y = p.a[1] + (seat[1] - p.a[1]) * f; if (p.k > 0) return;
      if (at && (p.asleep || (st.role !== 'dormir' && st.role !== 'hotel' && !(st.role === 'puerta' && p.awake <= 10)))) { this.finish(p, st); if (!this.folk.includes(p)) return; }
    }
    if (p.ex < 0) { if (st.token || !st.out.length) return; st.token = p; p.ex = .35; p.out = st.out[Math.floor(Math.random() * st.out.length)]; }
    p.ex = Math.max(0, p.ex - dt); const f = 1 - p.ex / .35; p.x = seat[0] + (p.out!.p[0] - seat[0]) * f; p.y = seat[1] + (p.out!.p[1] - seat[1]) * f;
    if (p.ex > 0) return;
    // Sale a la calle. Si el siguiente destino ya estaba fijado (venía en transporte), lo conserva.
    const g = p.goal, s = p.seat; if (at) { p.goal = 0; p.seat = -1; }
    if (this.net.inject(p, p.out!.cell, p.out!.p)) { const j = st.seats.indexOf(p); if (st.token === p) st.token = null; if (j >= 0) { st.seats[j] = null; st.load = Math.max(0, st.load - 1); } if (!at && p.seat === s) p.walk = true; p.ex = -1; }
    else if (at) { if (p.goal) this.release2(p, st); p.ride = null; p.goal = g; p.seat = s; }
  }
  /** Deshace una elección hecha en la puerta cuando la calle está ocupada. */
  private release2(p: Resident, keep: Unit) { const u = this.units.get(p.goal); if (u) { u.load = Math.max(0, u.load - 1); if (u !== keep) { const i = u.seats.indexOf(p); if (i >= 0) u.seats[i] = null; } } for (const s of this.units.values()) if (s.tr && s !== keep) { const i = s.seats.indexOf(p); if (i >= 0) { s.seats[i] = null; s.load = Math.max(0, s.load - 1); } } }

  avg(): RGB { const n = this.folk.length || 1; return [0, 1, 2].map(k => this.folk.reduce((a, p) => a + p.v[k], 0) / n) as RGB; }
  pack(): CityState { return { ...this.s, path: [...this.s.path], items: this.s.items.map(i => ({ ...i })), folk: this.folk.map(p => ({ ty: p.ty, v: p.v.map(Math.round) as RGB, home: p.home, nights: p.nights, stay: p.stay, spent: Math.round(p.spent) })) }; }
}

/** Pueblo inicial: una rejilla correcta, con sitio para crecer y mucho que mejorar. */
export function newCity(): CityState {
  const path = new Array<number>(N * N).fill(0), items: Item[] = [], o = ZONE; let seq = 1;
  const line = (x0: number, y0: number, x1: number, y1: number, t: number) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) path[(o + y) * N + o + x] = Math.max(t, path[(o + y) * N + o + x]); };
  for (const x of [1, 6, 11, 16]) line(x, 1, x, 17, x === 1 || x === 16 ? 2 : 1); for (const y of [1, 5, 9, 13, 17]) line(1, y, 16, y, y === 1 || y === 17 || y === 9 ? 2 : 1);
  const put = (t: string, x: number, y: number) => { items.push({ id: seq++, t, bp: t, x: o + x, y: o + y, r: 0 }); };
  put('estacion', 2, 2); put('restaurante', 7, 2); put('taller', 12, 2); put('casa', 2, 6); put('parque', 7, 6); put('huerta', 12, 6); put('casa', 2, 10); put('casa', 2, 14); put('consultorio', 7, 10); line(9, 11, 10, 11, 1);
  const zones = new Array<number>(NZ * NZ).fill(0); zones[NZ + 1] = 1;
  return { t: 7 * HOUR, gold: RULES.startGold, rep: 30, food: 40, saber: 0, defensa: 0, tax: .3, seq, zones, items, path, log: [], lost: { muerte: 0, exilio: 0 }, folk: [] };
}
export { isBed };
