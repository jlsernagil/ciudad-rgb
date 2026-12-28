// Tráfico común a los tres niveles. Regla básica: nadie se solapa ni adelanta.
// Cada tramo entre dos celdas tiene un carril por sentido, que es una cola ordenada.
// Un cruce solo admite a la vez movimientos que no se cortan.
import { DIR, opp } from './geom.ts';
import type { Road } from '../data/catalog.ts';

/** Quien espera lo hace en la frontera entre dos celdas: así nunca toca a quien cruza por dentro de ellas.
 *  Resultado: una persona por celda y sentido, como una cola de fichas. */
const OUT = .47, STOP = .5;
export const LEN = 1 - OUT - STOP, GAP = .3;
const CAR_GAP = .5;
export interface Agent {
  id: number; st: 'lane' | 'node' | 'in' | 'ride' | 'off';
  /** 0 = a pie, 1 = vehículo. */
  ly: number;
  c: number; d: number; q: number;
  /** Cruce: punto inicial, final, dirección de salida (-1 = entra en una pieza, -2 = abandona el espacio). */
  a: [number, number]; b: [number, number]; nd: number; from: number;
  x: number; y: number; wait: number;
  /** Dirección que quiere tomar y no puede (-1 = ninguna). */
  want: number;
}
export type Move = { d: number } | { enter: [number, number] } | { leave: [number, number] } | null;
export interface Hooks {
  /** Qué hace el agente al llegar a una celda. null = esperar en la cola. */
  decide(a: Agent, cell: number): Move;
  arrived(a: Agent, cell: number): void;
  left(a: Agent): void;
  /** Lleva demasiado tiempo parado. */
  stuck(a: Agent): void;
}

export class Net {
  lanes = new Map<number, Agent[]>(); nodes = new Map<number, Agent[]>(); heat: Float32Array;
  private turn = 0;
  W: number; H: number; path: Uint8Array; roads: Road[]; hooks: Hooks;
  constructor(W: number, H: number, path: Uint8Array, roads: Road[], hooks: Hooks) {
    this.W = W; this.H = H; this.path = path; this.roads = roads; this.hooks = hooks; this.heat = new Float32Array(W * H);
  }
  cell = (x: number, y: number) => x >= 0 && y >= 0 && x < this.W && y < this.H ? y * this.W + x : -1;
  center = (c: number): [number, number] => [c % this.W + .5, Math.floor(c / this.W) + .5];
  /** Paredes: pasos cerrados como celda * 4 + dirección. */
  walls: Set<number> | null = null;
  neighbor(c: number, d: number) { if (this.walls?.has(c * 4 + d)) return -1; return this.cell(c % this.W + DIR[d][0], Math.floor(c / this.W) + DIR[d][1]); }
  open(c: number, ly: number) { return c >= 0 && this.path[c] > 0 && (ly === 0 || this.roads[this.path[c]].car > 0); }
  speed(c: number, ly: number) { const r = this.roads[this.path[c]]; return r ? (ly ? r.car : r.v) || 1 : 1; }
  private key = (c: number, d: number, ly: number) => (c * 4 + d) * 2 + ly;
  lane(c: number, d: number, ly: number) { return this.lanes.get(this.key(c, d, ly)); }
  /** Desplazamiento del carril: se circula por la derecha; en las calles, la acera va por fuera. */
  private off(c: number, ly: number) { const street = this.roads[this.path[c]]?.car > 0; return ly ? .13 : street ? .31 : .2; }
  private point(c: number, d: number, ly: number, f: number, ref = c): [number, number] {
    const [x, y] = this.center(c), [dx, dy] = DIR[d], o = this.off(ref, ly); return [x + dx * f - dy * o, y + dy * f + dx * o];
  }
  private room(c: number, d: number, ly: number) { const l = this.lane(c, d, ly), t = l && l[l.length - 1]; return !t || t.q >= (ly ? CAR_GAP : GAP) - 1e-6; }
  /** ¿Se cortan dos movimientos dentro de un cruce? */
  private clash(a: Agent, from: number, nd: number, ly: number) {
    const s1 = a.nd >= 0 && a.from === a.nd, s2 = nd >= 0 && from === nd;
    return !(s1 && s2 && (a.ly === ly ? a.nd === opp(nd) : a.nd % 2 === nd % 2));
  }
  private free(c: number, from: number, nd: number, ly: number) { const n = this.nodes.get(c); return !n || n.every(a => !this.clash(a, from, nd, ly)); }
  private enterNode(a: Agent, c: number, m: NonNullable<Move>, start: [number, number], from: number) {
    const nd = 'd' in m ? m.d : 'enter' in m ? -1 : -2;
    if (nd >= 0 && (!this.open(this.neighbor(c, nd), a.ly) || !this.room(c, nd, a.ly))) return false;
    if (!this.free(c, from, nd, a.ly)) return false;
    a.a = start; a.b = 'd' in m ? this.point(c, m.d, a.ly, OUT) : 'enter' in m ? m.enter : m.leave;
    a.st = 'node'; a.c = c; a.nd = nd; a.from = from; a.q = 0; a.wait = 0; [a.x, a.y] = start;
    let n = this.nodes.get(c); if (!n) this.nodes.set(c, n = []); n.push(a); return true;
  }
  /** Saca un agente a la red desde un punto (una puerta) si la celda está libre. */
  inject(a: Agent, c: number, start: [number, number]) {
    if (!this.open(c, a.ly) || this.nodes.get(c)?.length) return false;
    const m = this.hooks.decide(a, c); return !!m && this.enterNode(a, c, m, start, -1);
  }
  remove(a: Agent) {
    if (a.st === 'lane') { const l = this.lane(a.c, a.d, a.ly); if (l) { const i = l.indexOf(a); if (i >= 0) l.splice(i, 1); } }
    if (a.st === 'node') { const n = this.nodes.get(a.c); if (n) { const i = n.indexOf(a); if (i >= 0) n.splice(i, 1); } }
    a.st = 'off';
  }
  /** Media vuelta, solo si hay hueco en el carril contrario. */
  uturn(a: Agent) {
    if (a.st !== 'lane') return false; const t = this.neighbor(a.c, a.d), l = this.lane(a.c, a.d, a.ly)!;
    if (l[0] !== a || t < 0 || !this.enterNode(a, t, { d: opp(a.d) }, [a.x, a.y], a.d)) return false; l.shift(); return true;
  }
  /** Bloqueo circular: si cada uno espera el hueco del siguiente y el último el del primero, avanzan todos a la vez. */
  private rotate(a: Agent) {
    const ring: { a: Agent; node: number }[] = []; let cur = a;
    for (let i = 0; i < 60; i++) {
      if (cur.st !== 'lane' || cur.want < 0 || cur.q < LEN - 1e-6 || ring.some(r => r.a === cur)) return false;
      const node = this.neighbor(cur.c, cur.d); if (!this.free(node, cur.d, cur.want, cur.ly)) return false; ring.push({ a: cur, node });
      const l = this.lane(node, cur.want, cur.ly); if (!l?.length) return false; if (l[0] === a) break; cur = l[0]; if (i === 59) return false;
    }
    // Dentro del mismo cruce tampoco pueden cortarse entre ellos
    for (let i = 0; i < ring.length; i++) for (let j = 0; j < i; j++) if (ring[i].node === ring[j].node && this.clash({ ...ring[i].a, nd: ring[i].a.want, from: ring[i].a.d }, ring[j].a.d, ring[j].a.want, ring[j].a.ly)) return false;
    for (const r of ring) this.lane(r.a.c, r.a.d, r.a.ly)!.shift();
    for (const r of ring) this.enterNode(r.a, r.node, { d: r.a.want }, [r.a.x, r.a.y], r.a.d);
    return true;
  }
  step(dt: number) {
    for (const [c, n] of this.nodes) for (const a of [...n]) {
      if (a.st !== 'node') continue;
      a.q += this.speed(c, a.ly) * dt / Math.max(.2, Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]));
      const f = Math.min(1, a.q); a.x = a.a[0] + (a.b[0] - a.a[0]) * f; a.y = a.a[1] + (a.b[1] - a.a[1]) * f; this.heat[c] += dt;
      if (f < 1) continue;
      if (a.nd >= 0) {
        if (!this.room(c, a.nd, a.ly)) { a.wait += dt; if (a.wait > 12) this.hooks.stuck(a); continue; }
        n.splice(n.indexOf(a), 1); const k = this.key(c, a.nd, a.ly); let l = this.lanes.get(k); if (!l) this.lanes.set(k, l = []);
        a.st = 'lane'; a.d = a.nd; a.q = 0; a.wait = 0; l.push(a);
      } else { n.splice(n.indexOf(a), 1); a.st = 'off'; if (a.nd === -1) this.hooks.arrived(a, c); else this.hooks.left(a); }
    }
    // Se rota el orden para que ningún carril tenga siempre preferencia
    const ls = [...this.lanes.values()], s = this.turn++ % Math.max(1, ls.length);
    for (let i = 0; i < ls.length; i++) {
      const l = ls[(i + s) % ls.length]; let ahead: Agent | null = null;
      for (const a of [...l]) {
        if (a.st !== 'lane') continue;
        const t = this.neighbor(a.c, a.d), lim = ahead ? ahead.q - (a.ly ? CAR_GAP : GAP) : LEN, q0 = a.q;
        a.q = Math.max(a.q, Math.min(lim, a.q + this.speed(a.c, a.ly) * dt)); this.heat[a.c] += dt;
        [a.x, a.y] = this.point(a.c, a.d, a.ly, OUT + a.q);
        if (!ahead && a.q >= LEN - 1e-6) {
          const m = this.hooks.decide(a, t);
          if (a.st !== 'lane') continue;
          if (m && this.enterNode(a, t, m, [a.x, a.y], a.d)) { l.splice(l.indexOf(a), 1); ahead = null; continue; }
          a.want = m && 'd' in m ? m.d : -1;
        }
        if (a.q - q0 < 1e-6) { a.wait += dt; if (!ahead && a.wait > 1.5 && a.want >= 0 && this.rotate(a)) continue; if (!ahead && a.wait > 12) { this.hooks.stuck(a); if (a.st !== 'lane') continue; } } else a.wait = 0;
        ahead = a;
      }
    }
  }
  /** Distancia en segundos a un conjunto de celdas, contando las colas actuales, y dirección a seguir. */
  field(goals: number[], ly = 0, links: { from: number; to: number; w: number; id: number }[] = []): Field {
    const dist = new Float32Array(this.W * this.H).fill(Infinity), next = new Int32Array(this.W * this.H).fill(-1), q: number[] = [];
    const back = new Map<number, typeof links>(); for (const l of links) { const b = back.get(l.to); if (b) b.push(l); else back.set(l.to, [l]); }
    for (const g of goals) if (this.open(g, ly)) { dist[g] = 0; q.push(g); }
    for (let h = 0; h < q.length; h++) {
      const j = q[h], dj = dist[j];
      for (let d = 0; d < 4; d++) {
        const i = this.neighbor(j, d); if (!this.open(i, ly)) continue;
        const od = opp(d), load = this.lane(i, od, ly)?.length || 0;
        const e = dj + .5 / this.speed(i, ly) + .5 / this.speed(j, ly) + (load > 1 ? load * .5 : 0);
        if (e < dist[i] - 1e-4) { dist[i] = e; next[i] = od; q.push(i); }
      }
      const b = back.get(j); if (b) for (const l of b) { const e = dj + l.w; if (e < dist[l.from] - 1e-4) { dist[l.from] = e; next[l.from] = 10 + l.id; q.push(l.from); } }
    }
    return { dist, next };
  }
}
export interface Field { dist: Float32Array; next: Int32Array }
export const newAgent = (id: number, ly = 0): Agent => ({ id, st: 'off', ly, c: 0, d: 0, q: 0, a: [0, 0], b: [0, 0], nd: 0, from: 0, x: 0, y: 0, wait: 0, want: -1 });
