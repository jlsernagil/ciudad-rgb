// Simulación. Una persona por baldosa, siempre hacia delante por la línea: una cola detrás de otra.
// Solo se decide en las intersecciones, y se decide por necesidad.
// Un estado es una baldosa y el sentido con el que se llega a ella: baldosa * 4 + sentido. Así caben la ida y la vuelta.
import { ELEMENTS, TOKENS, mainNeed, span, stay, below, top, type Element } from '../data/elements.ts';
import { KINDS, type Kind } from '../data/citizens.ts';
import { KEYS, NEEDS, rgb, type Levels, type Need } from '../data/needs.ts';
import { DIR, LEAVE, arrivals, branches, facts, grid, size, spec, joined, lanes, near, placed, turn, step, ways, type Cell, type Item, type Library, type Plan, type Profile } from './plan.ts';

export type Shape = 'circulo' | 'cuadrado' | 'triangulo' | 'estrella';
export interface Person {
  id: number; name: string; sh: Shape; kind: Kind;
  /** A cuántas personas representa. En un barrio, una; en un planeta, miles. */
  w: number;
  /** Turistas: momento en que se van. */
  until: number;
  /** Tiempo pendiente de contar, y exposición a enfermos. */
  lag: number; ex: number;
  /** Quien vive en una zona ya medida: los niveles medios de su gente. */
  base: Levels | null; n: Levels; carry: string;
  /** Gravedad de su enfermedad, de 0 (sano) a 100. Mientras dura, le quita salud. */
  ill: number;
  /** libre: decide · anda: entre dos baldosas · usa: parado en un elemento · dentro: en un sistema · fuera: fuera del plano */
  st: 'libre' | 'anda' | 'usa' | 'dentro' | 'fuera'; c: number; to: number;
  /** Estado actual y siguiente. */
  s: number; ts: number; q: number; k: number; T: number;
  /** Elemento o sistema que está usando, y lo que obtiene de él. */
  at: Node | null; gain: Partial<Levels>; last: number; lastT: number; goal: string; goalId: number; wait: number; fresh: boolean;
  back: number; day: number; log: [number, string][]; wake: number; home: number; t0: number; use: number; queue: number; walk: number; offT: number;
  used: { k: Need; g: number; t: number }[]; mark: number;
  /** Necesidad que le mueve ahora, y regla del jugador que está siguiendo. */
  why: Need | ''; order: string;
  /** Mientras espera, no lo piensa todo otra vez en cada paso. */
  think: number; pick: number;
  /** Pasa de largo por el elemento de su baldosa, o por el de la siguiente. */
  skip: boolean; skipTo: boolean;
}
/** Un elemento o un sistema dentro del plano, con su vida y sus estadísticas. */
export interface Node { it: Item; name: string; el?: Element; plan?: Plan; cells: number[]; inC: number; outC: number;
  /** Estados de sus baldosas, de entrada y de salida. */
  st: number[]; inS: number; outS: number;
  /** Estados del carril de vuelta que lo atraviesa sin usarlo, si lo hay. */
  ret: number[];
  /** Personas que viven en él, y cuántas de ellas están dentro si es una zona. Las plazas son para los de fuera. */
  pop: number; local: number; cap: number; n: number; busy: number; uses: number; queue: number; bonus: number; aura: Partial<Levels>; ok: boolean; req?: string; give?: string; slots: [number, number][] }
/** Figuras que se simulan como mucho en un nivel. Es lo que hace que el coste no dependa de la población. */
export const AGENTS = 150;
export const HOUR = 60, DAY = 1440, LATE = 8.5, READY = 7.7, EXIT = -1;
const NAMES = ['Ana', 'Luis', 'Marta', 'Hugo', 'Inés', 'Teo', 'Olga', 'Raúl', 'Vera', 'Iván', 'Noa', 'Pau', 'Eva', 'Leo', 'Sara', 'Nico'];
/** Separación de quien va por un carril: algo más que la línea, para que nadie se toque al cruzarse. */
const SIDE = .1;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Sim {
  t: number; people: Person[] = []; nodes: Node[] = []; occ: (Person | null)[]; at: (Node | null)[]; adj: number[][]; radj: number[][]; lane: boolean[]; private knot: boolean[]; private busy: (Person | null)[]; private X: number; private start0: number; private loops = new Map<number, Set<number>>(); missing: string[] = []; runs = false;
  /** Baldosas donde el recorrido se corta: se llega, pero no se puede seguir. */
  cuts: number[] = []; mode: 'visitas' | 'vivienda' | 'barrio';
  /** Población total, y puertas y camas para gente de fuera. */
  pop = 0; gates: Node[] = []; lodging = 0;
  outCells = 0; beds = 0; seq = 1; heat: Float32Array; rounds = 0; msg = '';
  private dist = new Map<number, Float32Array>(); private ways = new Map<number, Float32Array>(); private g: (Cell | null)[]; private curing = false; private asks: string[] = []; private offered: Need[] = [];
  private S = { n: 0, t: 0, use: 0, queue: 0, walk: 0, from: 0, load: 0, gave: 0, unmet: 0, asked: 0, served: new Map<Need, { g: number; t: number; n: number }>(), lv: Object.fromEntries(KEYS.map(k => [k, 0])) as Levels, k: 0, out: 0, late: 0, cure: 0, sick: 0, tour: 0, free: 0, pass: 0, passN: 0, cap: 0 };
  readonly tile: number; readonly per: number; private warm: number; private inT = 0; start: number; plan: Plan; lib: Library;
  constructor(plan: Plan, lib: Library, residents = 0) {
    this.plan = plan; this.lib = lib; const N = plan.W * plan.H; this.g = grid(plan, lib); this.X = N * 4; this.start0 = plan.in * 4 + (plan.inD || 0); this.occ = Array(N * 4).fill(null); this.busy = Array(N).fill(null); this.at = Array(N).fill(null); this.heat = new Float32Array(N); this.adj = Array.from({ length: N * 4 + 1 }, () => []); this.radj = Array.from({ length: N * 4 + 1 }, () => []); this.tile = plan.type === 'barrio' ? .8 : .4;
    for (const it of plan.items) this.node(it);
    for (const n of this.nodes) { for (let i = 1; i < n.st.length; i++) this.join(n.st[i - 1], n.st[i]); if (n.plan && n.inS !== n.outS) this.join(n.inS, n.outS); }
    // Vuelta por una línea doble: atraviesa el elemento, o sale por donde se entró si no hay más línea
    for (const n of this.nodes) if (n.el) { const D = n.inS % 4, R = (D + 2) % 4, a = plan.out[n.inC] & 1 << R, b = arrivals(plan, n.outC).includes(R) && n.outC !== n.inC || n.outC === n.inC && !!(plan.out[step(plan, n.outC, D)] & 1 << R) && step(plan, n.outC, D) >= 0; if (!a && !b) continue; n.ret = n.cells.map(c => c * 4 + R).reverse(); for (let i = 1; i < n.ret.length; i++) this.join(n.ret[i - 1], n.ret[i]); if (a) this.join(n.inC * 4 + R, step(plan, n.inC, R) * 4 + R); }
    for (let c = 0; c < N; c++) { const n = this.at[c]; for (const d of n ? c === n.outC ? [n.outS % 4] : [] : arrivals(plan, c)) {
      const l = ways(plan, c, d); if (n?.el && n.ret.length && (!l.length || l.every(w => w === (d + 2) % 4))) { if (plan.out[n.inC] & 1 << (n.inS + 2) % 4) this.join(c * 4 + d, n.ret[1] ?? step(plan, c, (d + 2) % 4) * 4 + (d + 2) % 4); continue; }
      for (const w of l) this.join(c * 4 + d, w === LEAVE ? this.X : step(plan, c, w) * 4 + w); } }
    this.lane = this.at.map((n, c) => n?.el ? n.ret.length > 0 : n ? !!n.plan && n.inC === n.outC && n.inS !== n.outS : lanes(plan, c));
    this.knot = this.lane.map((l, c) => l && !this.at[c] && [0, 1, 2, 3].filter(d => arrivals(plan, c).includes((d + 2) % 4) || branches(plan, c).includes(d)).length > 2);
    this.beds = this.nodes.filter(n => n.ok).reduce((a, n) => a + (n.el ? (n.el.eff.vitalidad || 0) >= 75 ? n.cap : 0 : n.pop), 0);
    this.mode = plan.type === 'barrio' ? 'barrio' : plan.type === 'vivienda' ? 'vivienda' : 'visitas'; this.start = this.t = this.mode === 'visitas' ? 9 * HOUR : this.mode === 'vivienda' ? 17 * HOUR : 6.4 * HOUR;
    this.check(); this.per = 8; this.warm = 8; const count = this.mode === 'visitas' ? 0 : residents || plan.people || Math.max(1, this.beds);
    // Aunque el recorrido esté incompleto, entra gente: así se ve hasta dónde llega
    this.runs = !this.missing.length || this.mode !== 'barrio' && this.adj[this.start0].some(s => s !== this.X); if (!this.runs) return;
    this.pop = this.mode === 'barrio' ? this.nodes.reduce((a, n) => a + n.pop, 0) : count;
    if (this.mode === 'barrio') {
      // Cada vivienda o zona aporta figuras en proporción a su población; cada figura pesa lo que representa
      this.gates = this.nodes.filter(n => n.plan!.type !== 'vivienda' && n.plan!.prof!.gate && facts(plan, lib).level < 7); this.lodging = this.nodes.reduce((a, n) => a + this.rooms(n), 0);
      const share = Math.min(1, AGENTS / Math.max(1, this.pop)); let i = 0; for (const h of this.nodes) if (h.pop) { const a = Math.max(1, Math.round(h.pop * share)); for (let j = 0; j < a; j++) { const p = this.person(i++); p.w = h.pop / a; p.home = h.it.id; if (h.plan!.type === 'barrio') p.base = h.plan!.prof!.levels || null; for (const k of KEYS) p.n[k] = h.plan!.prof!.levels?.[k] ?? p.n[k]; if (h.plan!.type === 'vivienda') p.n.vitalidad = 95; this.people.push(p); this.enter(p, h, rnd(5, 90)); p.gain = {}; } } return;
    }
    for (let i = 0; i < count; i++) { const p = this.person(i); this.people.push(p); p.back = this.t + 1 + i * rnd(8, 22); }
  }
  private join(a: number, b: number) { this.adj[a].push(b); this.radj[b].push(a); }
  /** Plaza que ocupa un estado: una por baldosa, o una por sentido si es de ida y vuelta. */
  slot(s: number) { const c = s >> 2; return this.lane[c] ? s : c * 4; }
  private free(s: number) { return s === this.X || !this.occ[this.slot(s)]; }
  private span(a: number, b: number) { const W = this.plan.W; return Math.abs(a % W - b % W) + Math.abs(Math.floor(a / W) - Math.floor(b / W)); }
  private node(it: Item) {
    const cells: number[] = []; let inC = -1, outC = -1; for (let c = 0; c < this.g.length; c++) { const q = this.g[c]; if (q?.it !== it) continue; if (q.kind !== 'solid') cells.push(c); if (q.kind === 'in' || q.kind === 'both') inC = c; if (q.kind === 'out' || q.kind === 'both') outC = c; }
    cells.sort((a, b) => this.span(a, inC) - this.span(b, inC));
    const s = this.g.find(q => q?.it === it)?.s; if (!s || s.solid) return; const el = s.el, pf = s.plan?.prof, aura: Partial<Levels> = {};
    if (el) for (const o of near(this.plan, it, this.lib, o => !!o.t && !!ELEMENTS[o.t].aura, 2)) for (const [k, v] of Object.entries(ELEMENTS[o.t!].aura!)) aura[k as Need] = Math.min(35, (aura[k as Need] || 0) + v!);
    const di = (s.inD + it.r) % 4, st = (el ? cells : [inC]).map(c => c * 4 + di), n: Node = { it, name: s.name, el, plan: s.plan, cells: el ? cells : [inC], inC, outC, st, inS: inC * 4 + di, outS: outC * 4 + (s.outD + it.r) % 4, cap: el ? cells.length : pf?.room ?? pf?.cap ?? 0, n: 0, busy: 0, uses: 0, queue: 0, bonus: 1, ret: [], local: 0, pop: s.plan && (s.plan.type === 'vivienda' || s.plan.type === 'barrio') ? pf?.pop || 0 : 0, aura, ok: el ? placed(this.plan, it, this.lib) : !!pf, req: el ? el.req : pf?.req, give: el ? el.give : pf?.give, slots: [] };
    if (s.plan?.type === 'barrio') { // Quien está en una zona se ve repartido por sus edificios
      const q = s.plan; for (let j = 0; j < 3; j++) q.items.forEach((o, i) => { const [w, h] = size(o, spec(o, this.lib)), a = (i * 7 + j * 3) % 5 / 6 + .16, b = (i * 3 + j * 5) % 4 / 5 + .2; let x = .16 + (o.x + w * a) * (s.w - .32) / q.W; if (it.f) x = s.w - x; const y = .16 + (o.y + h * b) * (s.h - .32) / q.H, [u, v] = it.r === 0 ? [x, y] : it.r === 1 ? [s.h - y, x] : it.r === 2 ? [s.w - x, s.h - y] : [y, s.w - x]; n.slots.push([it.x + u, it.y + v]); });
    } else if (s.plan) for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) for (const [a, b] of [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]]) { const [u, v] = turn(it, s, [x, y]); n.slots.push([u + .5 + a, v + .5 + b]); }
    for (const c of n.cells) this.at[c] = n; if (outC >= 0) this.at[outC] = n; this.nodes.push(n);
  }
  /** Comprueba que hay una línea completa y qué se puede conseguir en ella. */
  private check() {
    const reach = (from: number, adj: number[][]): Set<number> => { const s = new Set([from]), q = [from]; for (const c of q) for (const o of adj[c]) if (!s.has(o)) { s.add(o); q.push(o); } return s; }, P = this.plan; let live: (n: Node) => boolean;
    if (this.mode === 'barrio') { const homes = this.nodes.filter(n => n.pop); if (!this.nodes.length) this.missing.push('un edificio'); live = n => n.ok && this.radj[n.inS].length > 0 && this.adj[n.outS].length > 0; const sealed = this.nodes.filter(n => !live(n)); if (sealed.length) this.missing.push(`una línea que entre y salga de ${sealed[0].name.toLowerCase()}`); for (const h of homes) { const a = reach(h.outS, this.adj); if (!this.missing.length && !a.has(h.inS)) this.missing.push(`un camino de vuelta a ${h.name.toLowerCase()}`); } }
    else { const a = reach(this.start0, this.adj); const z = reach(this.X, this.radj); if (!a.has(this.X)) this.missing.push(joined(P) ? 'una línea que salga de la puerta y vuelva' : 'una línea de la entrada a la salida'); live = n => n.ok && n.st.some(c => a.has(c) && z.has(c)); const beds = this.nodes.filter(n => (n.el?.eff.vitalidad || n.plan?.prof?.offers.vitalidad?.g || 0) >= 75); if (this.mode === 'vivienda' && !beds.some(live)) this.missing.push(beds.length ? 'que el recorrido entre en la cama y salga de ella' : 'una cama'); if (this.mode === 'visitas' && !this.nodes.some(live)) this.missing.push('un elemento en la línea'); }
    for (const n of this.nodes) n.ok = live(n);
    // Cabos sueltos: a donde se llega sin poder seguir, y de donde sale una línea a la que no se llega
    if (this.missing.length) for (let c = 0; c < this.at.length; c++) { if (this.at[c]) continue; const i = arrivals(P, c); if (i.some(d => !this.adj[c * 4 + d].length) && (P.out[c] || i.some(d => step(P, c, (d + 2) % 4) >= 0 && P.out[step(P, c, (d + 2) % 4)] & 1 << d)) || !i.length && P.out[c]) this.cuts.push(c); }
    const gives = new Set(this.nodes.filter(n => n.ok && n.give).map(n => n.give!)), used = new Set(this.nodes.filter(n => n.ok && n.req).map(n => n.req!));
    this.curing = this.nodes.some(n => n.ok && this.cures(n) > 0); this.asks = [...used].filter(t => !gives.has(t)); this.ends = [...gives].filter(t => !used.has(t));
    for (const k of KEYS) if (this.nodes.some(n => n.ok && (n.el ? (n.el.eff[k] || 0) >= 8 : (n.plan!.prof!.offers[k]?.g || 0) >= 8) || k === 'salud' && this.mode !== 'visitas') || k === 'salud' && this.nodes.some(n => n.ok && this.cures(n)) && !this.offered.includes(k)) this.offered.push(k);
  }
  private cures(n: Node) { return n.el ? n.el.cure || 0 : n.plan!.prof?.cure || 0; }
  /** Lo que se entrega aquí y se usa fuera, y lo que hay que traer puesto. */
  ends: string[] = [];
  get needsFromOutside() { return this.asks; }
  get offers() { return this.offered; }
  get hour() { return this.t % DAY / HOUR; }
  /** Sábado y domingo no se trabaja. El primer día es lunes. */
  get rest() { return this.mode !== 'visitas' && this.day % 7 >= 5; }
  get day() { return Math.floor(this.t / DAY); }
  /** ¿Está de paso por un elemento que no usa? */
  /** ¿Va por un carril de ida y vuelta? */
  narrow(p: Person) { return p.st !== 'usa' && p.st !== 'dentro' && this.lane[p.st === 'anda' && p.q > .5 ? p.to : p.c]; }
  passing(p: Person) { return p.st === 'anda' ? p.q > .5 ? p.skipTo : p.skip : p.st === 'libre' && p.skip; }
  private person(i: number): Person {
    const n = Object.fromEntries(KEYS.map(k => [k, rnd(45, 70)])) as Levels, sh: Shape = i % 5 === 3 ? 'cuadrado' : i % 7 === 5 ? 'triangulo' : 'circulo';
    return { id: this.seq++, name: NAMES[i % NAMES.length], sh, kind: this.mode === 'visitas' ? 'visitante' : 'residente', w: 1, until: 0, lag: 0, ex: 0, base: null, n, carry: '', ill: 0, st: 'fuera', c: -1, to: -1, s: -1, ts: -1, q: 0, k: 0, T: 0, at: null, gain: {}, last: 0, lastT: -1e9, goal: '', goalId: 0, wait: 0, fresh: true, back: 0, day: -1, log: [], wake: (this.plan.wake ?? 6.5) + rnd(-.1, .2), home: 0, t0: this.t, use: 0, queue: 0, walk: 0, offT: 0, used: [], mark: 0, why: '', order: '', think: 0, pick: -1, skip: false, skipTo: false };
  }
  // ---------- Valor de cada cosa para cada persona ----------
  private weight(k: Need, p: Person) {
    if (this.mode === 'visitas') return 1; const h = this.hour, night = h >= 21.8 || h < 5.5;
    if (k === 'vitalidad') return night ? 5 : p.n.vitalidad < (h >= 20.5 ? 20 : 6) ? 2 : 0; if (night) return k === 'higiene' ? .8 : .12;
    if (k === 'comida') return h < 9.5 || h >= 13 && h < 15.5 || h >= 19 && h < 22 ? 1.8 : .5; if (k === 'higiene') return p.n.higiene < 35 || h < 9 ? 1.8 : 1.2; if (k === 'dinero' && (this.rest || !KINDS[p.kind].works)) return 0; if (k === 'dinero' && this.mode === 'barrio') return h >= 7 && h < 15 ? 3.2 : h < 18 && h > 7 ? 1.2 : .1; if (k === 'ocio' || k === 'compania' || k === 'cultura') return h >= 16 ? 1.3 : this.mode === 'barrio' ? .25 : .5; return 1;
  }
  /** Puntos útiles que daría usar un elemento o sistema ahora mismo, sin contar lo que lleva en la mano. */
  private worth(n: Node, p: Person) {
    // A los sitios que curan solo van los enfermos
    const cure = this.cures(n), ill = Math.min(cure, p.ill) * 1.2; if (n.el?.cure && !p.ill) return 0;
    let v = ill; if (n.el) { for (const k of KEYS) { const e = (n.el.eff[k] || 0) + (n.aura[k] && (n.el.eff[k] || n.el.t >= 15) ? n.aura[k]! : 0); if (!e) continue; const gap = 100 - p.n[k], room = Math.max(0, top(n.el, k) - p.n[k]); v += e > 0 ? (p.n[k] > Math.min(86, below(n.el, k)) ? 0 : Math.min(e, room) * this.weight(k, p) * (.4 + gap / 100)) : e * .35 * (p.n[k] < 20 ? 1.5 : .6); } if ((n.el.eff.vitalidad || 0) >= 75 && this.mode !== 'visitas' && !this.weight('vitalidad', p)) return 0; return v - n.el.t * (this.mode === 'visitas' ? 0 : .04); }
    const pf = n.plan!.prof!, mine = n.it.id === p.home, C = KINDS[p.kind], night = this.hour >= 20 || this.hour < 5.5; if (n.plan!.type === 'vivienda' && !mine) return 0;
    if (C.gate) { if (this.t >= p.until) return pf.gate && this.gates.includes(n) ? 500 : 0; if (night && pf.offers.vitalidad) return n.n < n.cap ? 250 : 0; if (p.at === null && n.it.id === p.last && this.t - p.lastT < 60) return 0; }
    // De su propia zona, cada uno tiene lo que allí se consigue de media
    const o: Profile['offers'] = mine && n.plan!.type === 'barrio' ? Object.fromEntries(KEYS.filter(k => pf.levels![k] > p.n[k]).map(k => [k, { g: pf.levels![k] - p.n[k], t: 12 }])) : pf.offers; let all = ill; for (const k of KEYS) if (o[k] && !(k === 'salud' && cure && !p.ill) && !(k === 'vitalidad' && !mine)) { const room = 100 - p.n[k]; if (room >= 14) all += Math.min(o[k]!.g, room) * this.weight(k, p) * (.4 + room / 100); } if (mine) return night ? all + 150 : n.plan!.type === 'vivienda' ? all * .35 : all; return all;
  }
  /** Como `field`, pero atravesar un elemento que no se va a usar cuesta: se prefiere el camino despejado. */
  private way(n: Node | null) {
    const id = n ? n.it.id : EXIT; let d = this.ways.get(id); if (d) return d; d = new Float32Array(this.X + 1).fill(Infinity); const q = n ? [...n.st] : [this.X]; for (const c of q) d[c] = 0;
    for (let i = 0; i < q.length; i++) for (const o of this.radj[q[i]]) { const m = this.at[o >> 2], thru = m?.plan && m.inS === o ? 6 : m?.el && o % 4 === m.inS % 4 ? 5 : 1; if (d[q[i]] + thru < d[o] - 1e-6) { d[o] = d[q[i]] + thru; q.push(o); } } this.ways.set(id, d); return d;
  }
  /** ¿Se puede volver a `to` tomando esa rama? Si no, lleva a la calle. */
  private returns(from: number, to: number) { let s = this.loops.get(from); if (!s) { s = new Set([from]); for (const c of s) for (const o of this.adj[c]) s.add(o); this.loops.set(from, s); } return s.has(to); }
  /** Elementos que habría que atravesar por una rama hasta la siguiente decisión. */
  private crossed(c: number) { let n = 0; const seen = new Set<number>(); while (c >= 0 && !seen.has(c)) { seen.add(c); if (this.at[c >> 2]) n++; if (this.adj[c].length !== 1) break; c = this.adj[c][0]; } return n; }
  private field(n: Node | null) {
    const id = n ? n.it.id : EXIT; let d = this.dist.get(id); if (d) return d; d = new Float32Array(this.X + 1).fill(Infinity); const q = n ? [...n.st] : [this.X]; for (const c of q) d[c] = 0;
    for (let i = 0; i < q.length; i++) for (const o of this.radj[q[i]]) { const m = this.at[o >> 2], thru = m?.plan && m.inS === o ? 6 : 1; if (d[q[i]] + thru < d[o] - 1e-6) { d[o] = d[q[i]] + thru; q.push(o); } } this.dist.set(id, d); return d;
  }
  private leaving(p: Person) { const h = this.hour; return !this.rest && this.mode === 'vivienda' && p.day < this.day && h >= 7.6 && h < 13; }
  /** Una zona llena no hace cola en la puerta: simplemente deja de elegirse. */
  private full(n: Node, p: Person) { return n.plan?.type === 'barrio' && n.it.id !== p.home && n.n + p.w * .5 > n.cap && !(KINDS[p.kind].gate && this.t >= p.until); }
  /** Valor total de cada pieza, contando que un plato vale por lo que se podrá comer después. */
  private score(p: Person, from: number) {
    const v = new Map<Node, number>(), can = (n: Node) => n.ok && (n.it.id !== p.last || this.t - p.lastT > 40 || (n.el?.eff.ocio || 0) > 0), direct = (n: Node) => can(n) ? this.worth(n, p) : 0;
    const chain = (tok: string, depth: number): number => { let b = this.ends.includes(tok) ? 45 : 0; if (depth > 3) return b; for (const m of this.nodes) if (m.ok && m.req === tok) b = Math.max(b, this.worth(m, p) + (m.give ? chain(m.give, depth + 1) * .95 : 0)); return b; };
    for (const n of this.nodes) { if (!can(n) || !(this.field(n)[from] < 1e9)) continue; if (n.req && n.req !== p.carry) continue; if (this.full(n, p)) continue; let w = direct(n); if (n.give && (!p.carry || n.req === p.carry)) w += chain(n.give, 0) * .95; if (w > 0) v.set(n, w); } return v;
  }
  /** En una intersección: elige lo que más falta le hace, descontando distancia y cola, y toma esa rama. */
  private decide(p: Person): number {
    const o = this.adj[p.s]; if (o.length < 2) return o[0] ?? -1; const R = this.plan.rules?.[p.c]; if (R && !this.at[p.c]) { p.order = ''; const to = this.rule(p, R, o); if (to >= 0) { p.goal = ''; p.goalId = 0; p.why = ''; return to; } } p.order = ''; let best = o[0], bs = -Infinity, goal: Node | null = null;
    const near = (d: Float32Array) => o.reduce((a, c) => d[c] < d[a] ? c : a, o[0]);
    if (this.leaving(p) && this.hour >= READY) { const d = this.field(null); if (d[near(d)] < 1e9) { p.goal = 'la salida'; p.goalId = EXIT; return near(d); } }
    for (const [n, v] of this.score(p, p.s)) { const d = this.field(n), c = near(this.way(n)); if (!(d[c] < 1e9)) continue; const s = v - d[c] * .5 - (n.plan ? Math.max(0, n.n - n.cap + 1) * 4 : n.st.filter(q => { const w = this.occ[this.slot(q)]; return w && w !== p; }).length / n.cells.length * 14) - (this.free(c) ? 0 : 3); if (s > bs) { bs = s; best = c; goal = n; } }
    if (this.mode === 'visitas' && bs < 8 || this.leaving(p) && bs < 12) { const d = this.field(null); if (d[near(d)] < 1e9) { p.goal = 'la salida'; p.goalId = EXIT; return near(d); } }
    if (!goal) { p.goal = ''; p.goalId = 0; const inner = this.mode === 'vivienda' ? o.filter(c => this.returns(c, p.s)) : o; p.why = '';
      // Sin nada que necesitar, toma la rama más despejada en vez de meterse entre elementos
      const l = inner.length ? inner : o, x = l.map(c => this.crossed(c)), m = Math.min(...x), free = l.filter((_, i) => x[i] === m); return free[Math.floor(Math.random() * free.length)]; }
    p.goal = goal.name.toLowerCase(); p.goalId = goal.it.id; p.why = this.motive(p, goal); if (p.wait > 12 && !this.free(best)) { const alt = o.find(c => c !== this.X && this.free(c)); if (alt !== undefined) return alt; } return best;
  }
  /** La necesidad por la que va a un sitio. Lo que se lleva en la mano hereda el motivo de lo que vendrá después. */
  private motive(p: Person, n: Node, depth = 0): Need | '' {
    if (p.ill && this.cures(n)) return 'salud'; let b: Need | '' = '', bv = 0; const o = n.plan?.prof?.offers; for (const k of KEYS) { const e = n.el ? n.el.eff[k] || 0 : o?.[k]?.g || 0, v = e > 0 ? Math.min(e, 100 - p.n[k]) * this.weight(k, p) : 0; if (v > bv) { bv = v; b = k; } }
    if (!b && n.give && depth < 4) for (const m of this.nodes) if (m.ok && m.req === n.give) return this.motive(p, m, depth + 1); return b;
  }
  /** Árbol de decisión definido por el jugador: la primera condición que se cumple manda; si ninguna, la rama «el resto». */
  private rule(p: Person, R: Record<number, string>, o: number[]) {
    let rest = -1; for (let d = 0; d < 4; d++) { const c = o.find(s => s === this.X ? d === (this.plan.outD || 0) : s % 4 === d), k = R[d]; if (!k || c === undefined) continue; const [t, v] = k.split(':'), h = this.hour;
      if (t === 'resto') rest = c; else if (t === 'falta' ? p.n[v as Need] < 50 : t === 'enfermo' ? p.ill > 0 : t === 'lleva' ? p.carry === v : t === 'libre' ? this.free(c) : t === 'hora' ? v === 'manana' ? h >= 5 && h < 12 : v === 'tarde' ? h >= 12 && h < 21 : h >= 21 || h < 5 : t === 'salir' && this.leaving(p)) { p.order = k; return c; } }
    if (rest >= 0) p.order = 'resto'; return rest;
  }
  // ---------- Movimiento ----------
  /** ¿Se parará en este elemento al llegar a él? */
  private wants(p: Person, n: Node, c: number) {
    if (!n.ok || !n.el || c % 4 !== n.inS % 4) return false; const e = n.el; if (e.req && e.req !== p.carry) return false; if (e.must) return true;
    if (p.goalId === EXIT && this.hour >= READY && this.mode === 'vivienda') return false; if (this.leaving(p) && this.hour >= READY && (e.t > 5 || e.give)) return false;
    // Una regla «le falta…» es una orden: se usa lo que cubra esa necesidad, aunque por su cuenta esperase
    const [t, k] = p.order.split(':') as [string, Need]; if (t === 'enfermo' && e.cure && p.ill) return true; if (t === 'falta' && !(e.cure && !p.ill) && (e.eff[k] || 0) >= 8 && 100 - p.n[k] >= 30 && (n.it.id !== p.last || this.t - p.lastT > 40)) return true;
    return (this.score(p, c).get(n) || 0) >= (p.goalId === n.it.id ? 4 : 16);
  }
  private use(p: Person, n: Node) {
    if (!this.wants(p, n, p.s)) return false; const e = n.el!, go = () => { p.skip = false; p.st = 'usa'; p.at = n; p.gain = {}; const how = stay(e); let T = e.t * rnd(.9, 1.1), part = 1; if (how === 'despertador' && this.mode !== 'visitas') { const h = this.hour; if (h >= 20.5 || h < p.wake - 1) T = (p.wake - h + (h > 12 ? 24 : 0)) * HOUR; else { T = 90; part = .3; } }
      // Lo que se hace hasta quedar satisfecho dura según lo que falte
      else if (how === 'meta') { const k = mainNeed(e)!; part = Math.max(.35, Math.min(1, (100 - p.n[k]) / (e.eff[k]! + (n.aura[k] || 0)))); T *= part; } p.T = p.k = Math.max(.2, T); for (const k of KEYS) { const v = (e.eff[k] || 0) + (n.aura[k] && (e.eff[k] || e.t >= 15) ? n.aura[k]! : 0); if (v) p.gain[k] = v > 0 && top(e, k) < 100 ? Math.min(v * part, Math.max(0, top(e, k) - p.n[k])) : v * part; } p.last = n.it.id; p.lastT = this.t; p.mark = this.t; this.note(p, `${n.name}, ${span(p.T)}`); n.uses++; return true; };
    if (e.must) return go();
    // En un elemento de varias plazas se avanza hasta la última libre
    if (n.cells.length > 1) { const nx = this.adj[p.s].find(c => c !== this.X && this.at[c >> 2] === n && this.free(c)); if (nx !== undefined) return false; }
    return go();
  }
  /** En casa, ya satisfecho y sin nada más que hacer, se queda descansando mientras nadie espere el sitio. */
  private lingers(p: Person, n: Node) {
    const h = this.hour; if (this.mode !== 'vivienda' || h < 17 || h >= 21.7 || !this.restful(n)) return false; if (this.people.some(q => q !== p && q.st === 'libre' && q.wait > 0 && this.adj[q.s].some(c => n.cells.includes(c >> 2)))) return false;
    for (const [m, v] of this.score(p, p.s)) if (m !== n && !this.restful(m) && v > 22) return false; return true;
  }
  private restful(n: Node) { const k = n.el && mainNeed(n.el); return k === 'ocio' || k === 'calma' || k === 'cultura' || k === 'compania'; }
  private enter(p: Person, n: Node, k?: number) {
    p.st = 'dentro'; p.at = n; p.gain = {}; this.count(p, n, 1); p.last = n.it.id; p.lastT = this.t; p.mark = this.t; if (p.s >= 0 && this.occ[this.slot(p.s)] === p) this.occ[this.slot(p.s)] = null; const pf = n.plan!.prof!; let T = k ?? pf.pass;
    if (k === undefined) {
      const home = n.plan!.type === 'vivienda', mine = n.it.id === p.home; let any = false;
      if (mine && (this.hour >= 19 || this.hour < 5)) { const h = this.hour; T = Math.max(60, (p.wake + rnd(.4, 1.4) - h + (h > 12 ? 24 : 0)) * HOUR); for (const q of KEYS) if (pf.levels && !(q === 'dinero' && this.mode === 'barrio')) p.gain[q] = Math.max(0, pf.levels[q] + 12 - p.n[q]); p.gain.vitalidad = 100; any = true; }
      else if (KINDS[p.kind].lodges && pf.offers.vitalidad && (this.hour >= 20 || this.hour < 5)) { const h = this.hour; T = Math.max(60, (p.wake + rnd(.5, 2.5) - h + (h > 12 ? 24 : 0)) * HOUR); p.gain = { vitalidad: 100, higiene: 70, salud: 5 }; any = true; }
      // En su zona hace vida normal: se acerca a los niveles que allí se consiguen
      else if (mine && n.plan!.type === 'barrio') { T = rnd(45, 90); any = true; }
      else if (!home || mine) { if (!pf.req || pf.req === p.carry) { if (pf.cure && p.ill) { any = true; T += pf.offers.salud?.t || 15; } for (const q of KEYS) { const o = pf.offers[q]; if (q === 'salud' && pf.cure && !p.ill) continue; if (o && 100 - p.n[q] >= 14 && q !== 'vitalidad' && this.weight(q, p) > .3) { p.gain[q] = o.g * (n.plan!.type === 'barrio' ? Math.min(1, n.cap / Math.max(1, n.n)) : 1); T += o.t; any = true; } } if (pf.give && !p.carry && this.score(p, p.s).get(n)) { any = true; T += 4; } } }
      if (any) { n.uses++; if (pf.cure && p.ill) this.treat(p, pf.cure); this.note(p, n.name); if (pf.req && pf.req === p.carry) p.carry = ''; if (pf.give) p.carry = pf.give; } T *= rnd(.9, 1.1);
      // Un grupo mayor que el sitio pasa por turnos
      if (!mine && p.gain.vitalidad !== 100) T *= Math.max(1, p.w / Math.max(1, n.cap));
    } p.T = p.k = Math.max(.4, T);
  }
  private count(p: Person, n: Node, s: number) { if (p.base && n.it.id === p.home) n.local += s * p.w; else n.n += s * p.w; }
  private treat(p: Person, c: number) { this.S.cure += Math.min(c, p.ill); p.ill = Math.max(0, p.ill - c); if (p.ill < 8) { p.ill = 0; this.note(p, 'Se cura'); } }
  /** La salud sigue despacio a la comida, la vitalidad y la higiene. La enfermedad aparece más si se descuidan, y la merma hasta que pasa o se cura. */
  private body(p: Person, h: number, own = false) {
    if (!own) { const m = (p.n.comida + p.n.vitalidad + p.n.higiene) / 3; p.n.salud = Math.max(0, Math.min(100, p.n.salud + ((m - p.n.salud) * .04 - p.ill * .035) * h)); } else if (p.ill) p.n.salud = Math.max(0, p.n.salud - p.ill * .035 * h);
    if (p.ill) { p.ill -= h; if (p.ill <= 0) { p.ill = 0; this.note(p, 'Se recupera'); } } else if (p.ex && Math.random() < h * p.ex * .03 * (1.5 - p.n.higiene / 100)) { p.ill = rnd(40, 80); this.note(p, 'Se contagia'); } else if (Math.random() < h * (.0003 + (p.n.higiene < 25 ? .003 : 0) + (p.n.comida < 20 ? .003 : 0) + (p.n.vitalidad < 10 ? .002 : 0) + (p.n.salud < 35 ? .003 : 0))) { p.ill = rnd(45, 90); this.note(p, 'Se pone enfermo'); }
  }
  private note(p: Person, s: string) { p.log.push([this.t, s]); if (p.log.length > 24) p.log.shift(); }
  private leave(p: Person) {
    this.occ[this.slot(p.s)] = null; p.st = 'fuera'; const h = this.hour, S = this.S;
    if (this.mode === 'visitas') { S.n++; if (S.n === this.warm) { S.from = this.t; S.load = 0; for (const n of this.nodes) { n.busy = n.uses = n.queue = 0; } this.heat.fill(0); } if (S.n > this.warm) { S.t += this.t - p.t0; S.use += p.use; S.queue += p.queue; S.walk += p.walk; if (this.ends.length && p.carry && this.ends.includes(p.carry)) S.gave++; for (const u of p.used) { const q = S.served.get(u.k) || { g: 0, t: 0, n: 0 }; q.g += u.g; q.t += u.t; q.n++; S.served.set(u.k, q); } if (!p.used.length && !(p.carry && this.ends.includes(p.carry))) { S.pass += this.t - p.t0; S.passN++; if (p.day === 1) S.unmet++; } if (p.day === 1) S.asked++; } this.people.splice(this.people.indexOf(p), 1); this.rounds = Math.max(0, Math.floor((S.n - this.warm) / this.per)); return; }
    const work = p.day < this.day && h >= 6 && h < 13; if (work) { p.day = this.day; if (this.counting) { S.out++; if (h > LATE) S.late++; } this.note(p, h > LATE ? 'Sale tarde' : 'Sale a trabajar'); p.offT = (17 + rnd(0, .8)) * HOUR - h * HOUR; } else { this.note(p, 'Sale a dar una vuelta'); p.offT = 25; } p.back = this.t + p.offT; p.t0 = this.t;
  }
  private get counting() { return this.t > this.start + DAY; }
  private arrive(p: Person) {
    p.st = 'libre'; p.c = p.to; p.s = p.ts; p.skip = p.skipTo; p.wait = 0; p.fresh = true; const n = this.at[p.c]; if (n?.plan && p.s === n.inS) this.enter(p, n);
  }
  private go(p: Person, ts: number) { const to = ts >> 2, n = this.at[to]; p.skipTo = !!n?.el && !(p.st === 'libre' && this.at[p.c] === n && !p.skip && ts % 4 === n.inS % 4) && !this.wants(p, n, ts); this.occ[this.slot(ts)] = p; if (this.knot[p.c]) this.busy[p.c] = p; p.to = to; p.ts = ts; p.q = 0; p.st = 'anda'; }
  /** ¿Puede avanzar? En un cruce de doble sentido, las trayectorias se cortan: cruzan de uno en uno. */
  private open(p: Person, ts: number) { const n = this.at[ts >> 2]; return this.free(ts) && !(n?.plan && n.plan.type !== 'barrio' && ts === n.inS && n.it.id !== p.home && n.n >= n.cap) && !(this.knot[p.c] && this.busy[p.c]); }
  /** Cuántos enfermos tiene cada uno alrededor: en su casa o en el mismo edificio. */
  private contact() {
    const by = new Map<Node | null, [number, number]>(); for (const p of this.people) { if (p.st === 'fuera' || this.mode === 'barrio' && p.st !== 'dentro') continue; const k = this.mode === 'barrio' ? p.at : null, q = by.get(k) || [0, 0]; q[0] += p.w; if (p.ill) q[1] += p.w; by.set(k, q); }
    for (const p of this.people) { const q = p.st === 'fuera' ? undefined : by.get(this.mode === 'barrio' ? p.at : null); p.ex = q && q[0] > p.w ? q[1] / q[0] : 0; }
  }
  private nextContact = 0;
  step(dt: number) {
    if (!this.runs) return; this.t += dt; const S = this.S, on = this.mode !== 'visitas' && this.counting; if (this.mode !== 'visitas') this.rounds = Math.max(0, Math.floor((this.t - this.start) / DAY) - 1);
    if (this.mode !== 'visitas' && this.t >= this.nextContact) { this.nextContact = this.t + 30; this.contact(); }
    this.spawn(dt); const want = new Map<Person, number>();
    for (const n of this.nodes) if (n.plan) n.busy += Math.min(n.n, n.cap) * dt;
    for (const p of [...this.people]) {
      // Quien está quieto un buen rato se actualiza cada minuto, no en cada paso
      const still = p.st === 'fuera' || (p.st === 'usa' || p.st === 'dentro') && p.k > 1.5, d = p.lag + dt; if (still && d < 1) { p.lag = d; continue; } p.lag = 0; const local = p.kind !== 'turista', w = p.w;
      const asleep = p.st === 'usa' && p.k > 0 && (p.at!.el!.eff.vitalidad || 0) >= 75 || p.st === 'dentro' && p.gain.vitalidad === 100;
      if (p.st !== 'fuera') { // Su vida diaria ya está contada en la ficha de su zona: parte de esa media y vuelve a ella. Lo de fuera solo suma.
        // Así los niveles no se deforman al meter zonas dentro de zonas
        const own = p.base; if (own) for (const k of KEYS) p.n[k] += (own[k] - p.n[k]) * Math.min(1, d * .003); else if (this.mode !== 'visitas') for (const k of KEYS) p.n[k] = Math.max(0, p.n[k] - NEEDS[k].loss / HOUR * d * (asleep ? .3 : 1)); if (on && !asleep) { if (p.st === 'usa' || p.st === 'dentro') S.use += d * w; else if (p.wait > 0) S.queue += d * w; else S.walk += d * w; } }
      if (this.mode !== 'visitas') this.body(p, d / HOUR, !!p.base);
      if (on && local) { S.k += d * w; for (const k of KEYS) S.lv[k] += p.n[k] * d * w; if (p.st === 'usa' && this.restful(p.at!)) S.free += d * w; }
      if (p.st === 'usa' || p.st === 'dentro') {
        const q = Math.min(d, p.k); if (!(p.at!.plan?.type === 'barrio' && p.at!.it.id === p.home)) for (const k in p.gain) { const key = k as Need; p.n[key] = Math.max(0, Math.min(100, p.n[key] + p.gain[key]! * q / p.T)); } p.k -= d; p.use += q; if (p.at!.el) { p.at!.busy += q; this.heat[p.c] += d * .3; }
        if (p.k > 0) continue; const n = p.at!;
        if (n.plan && KINDS[p.kind].gate && this.t >= p.until && this.gates.includes(n)) { this.count(p, n, -1); this.people.splice(this.people.indexOf(p), 1); continue; }
        if (n.plan?.type === 'barrio' && n.it.id === p.home && !this.outing(p, n)) { this.count(p, n, -1); this.enter(p, n); continue; }
        if (n.plan) { if (!this.free(n.outS)) { p.k = 0; continue; } const o = n.plan.prof!.offers; for (const k in p.gain) if (p.gain[k as Need]! >= 8 || k === 'salud' && n.plan.prof!.cure) p.used.push({ k: k as Need, g: p.gain[k as Need]!, t: o[k as Need]?.t || 0 }); this.occ[this.slot(n.outS)] = p; this.count(p, n, -1); p.c = n.outC; p.s = n.outS; p.st = 'libre'; p.fresh = false; p.wait = 0; p.at = null; }
        else if (this.lingers(p, n)) { p.k = 10; p.T = 10; p.gain = {}; continue; }
        else { const e = n.el!; { const l = (Object.keys(p.gain) as Need[]).filter(k => p.gain[k]! >= 8); for (const k of l) p.used.push({ k, g: p.gain[k]!, t: (this.t - p.mark) / l.length }); if (e.cure && p.ill) { this.treat(p, e.cure); if (!l.length) p.used.push({ k: 'salud', g: e.eff.salud || 1, t: this.t - p.mark }); } } if (e.req && e.req === p.carry && !(e.give === e.req)) p.carry = ''; if (e.give) p.carry = e.give; if (p.goalId === n.it.id) { p.goalId = 0; p.goal = ''; p.why = ''; } p.st = 'libre'; p.at = null; p.fresh = false; p.wait = 0; if ((e.eff.vitalidad || 0) >= 75 && this.mode !== 'visitas' && this.hour < 12) { p.log = [[this.t, 'Se levanta']]; p.carry = ''; } }
        continue;
      }
      if (p.st === 'anda') { p.q += dt / this.tile; p.walk += dt; this.heat[p.to] += dt; if (p.q > .55 || p.q >= 1) { const o = this.slot(p.s); if (this.occ[o] === p) this.occ[o] = null; if (this.busy[p.c] === p) this.busy[p.c] = null; } if (p.q < 1) continue; this.arrive(p); if ((p.st as string) !== 'libre') continue; }
      if (p.st !== 'libre') continue; const n = this.at[p.c]; this.heat[p.c] += dt;
      if (p.fresh) { p.fresh = false; if (n?.el && this.use(p, n)) continue; }
      const to = p.wait > 0 && this.t < p.think ? p.pick : this.decide(p); if (to !== p.pick || this.t >= p.think) { p.pick = to; p.think = this.t + .5; } if (to < 0) { p.wait += dt; p.goal = ''; continue; } if (to === this.X) { this.leave(p); continue; } if (this.open(p, to)) this.go(p, to); else { want.set(p, to); p.wait += dt; p.queue += dt; const m = this.at[to >> 2]; if (m) m.queue += dt; }
    }
    // Anillos llenos: si todos esperan al siguiente, avanzan a la vez
    for (const [p] of want) { const ring: Person[] = []; let q: Person | null = p; while (q && want.has(q) && !ring.includes(q)) { ring.push(q); q = this.occ[this.slot(want.get(q)!)]; } if (ring.length > 2 && q === p && ring.every(r => !(this.at[want.get(r)! >> 2]?.plan))) { const mv = ring.map(r => [r, want.get(r)!] as const); for (const [r, to] of mv) { this.go(r, to); want.delete(r); } break; } }
    if (this.mode === 'visitas') S.load += this.people.length * dt; S.cap = Math.max(S.cap, this.people.length);
  }
  private rooms(n: Node) { const f = n.plan!.prof!; return n.plan!.type === 'servicio' ? f.offers.vitalidad ? f.cap : 0 : f.lodge || 0; }
  /** ¿Le compensa salir de su zona? Solo si fuera hay algo bastante mejor. */
  private outing(p: Person, home: Node) {
    if (this.hour >= 20 || this.hour < 6) return false; const v = this.score(p, home.outS), base = v.get(home) || 0; for (const [n, x] of v) if (n !== home && x - this.field(n)[home.outS] * .5 > base * .5 + 25) return true; return false;
  }
  /** Llega un turista por una estación, si hay sitio para él. */
  private tourist() {
    const h = this.hour; if (!this.gates.length || h < 8 || h > 19 || (this.inT -= .1) > 0) return; this.inT = rnd(4, 14); const now = this.people.filter(p => p.kind === 'turista'), beds = this.lodging, most = beds ? Math.min(beds * .6, AGENTS / 4) : 6 * this.gates.length; if (now.length >= most) return;
    const g = this.gates[Math.floor(Math.random() * this.gates.length)]; if (!this.free(g.outS)) return; const p = this.person(this.seq), [a, b] = KINDS.turista.nights; p.kind = 'turista'; p.sh = 'estrella'; p.w = beds ? Math.max(1, beds * .6 / most) : Math.max(1, this.pop / 400); for (const k of KEYS) p.n[k] = rnd(40, 70); p.n.vitalidad = 90; p.n.ocio = rnd(10, 30); p.n.dinero = 100;
    p.until = beds ? (this.day + Math.floor(rnd(a, b + 1))) * DAY + rnd(9, 15) * HOUR : this.day * DAY + 20 * HOUR; p.t0 = this.t; p.st = 'libre'; p.fresh = false; p.c = g.outC; p.s = g.outS; this.occ[this.slot(g.outS)] = p; this.people.push(p); this.note(p, 'Llega a la ciudad'); if (this.counting) this.S.tour += p.w;
  }
  private spawn(dt: number) {
    if (this.mode === 'barrio') return this.tourist();
    const S = this.S, c = this.plan.in, o = this.slot(this.start0); if (this.mode === 'visitas') {
      this.inT -= dt; if (this.inT > 0 || this.occ[o]) return; this.inT = .3; const p = this.person(this.seq), idle = Math.random() < .12; p.day = idle ? 0 : 1; p.sh = Math.random() < .2 ? 'estrella' : p.sh; for (const k of KEYS) p.n[k] = rnd(70, 95); if (!idle) { const ks = this.offered.filter(() => Math.random() < .6); for (const k of ks.length ? ks : this.offered.slice(0, 1)) p.n[k] = rnd(8, 35); p.carry = this.asks.length ? this.asks[Math.floor(Math.random() * this.asks.length)] : ''; if (this.curing && p.n.salud < 40) { p.ill = rnd(55, 90); S.sick++; } } p.t0 = this.t; p.c = c; p.s = this.start0; p.st = 'libre'; this.occ[o] = p; this.people.push(p); return;
    }
    if (this.mode !== 'vivienda') return;
    for (const p of this.people) if (p.st === 'fuera' && this.t >= p.back && !this.occ[o]) {
      const away = (this.t - p.t0) / HOUR; if (away > 3) { p.n.comida = Math.max(30, p.n.comida - away * 3); for (const k of ['vitalidad', 'higiene', 'ocio', 'calma'] as Need[]) p.n[k] = Math.max(0, p.n[k] - away * NEEDS[k].loss); p.n.dinero = Math.min(100, p.n.dinero + 45); for (const k of ['compania', 'cultura'] as Need[]) p.n[k] = Math.max(55, p.n[k]); this.note(p, 'Vuelve a casa'); } else if (!p.log.length) this.note(p, 'Llega a casa');
      p.st = 'libre'; p.c = c; p.s = this.start0; p.fresh = true; p.skip = false; p.order = ''; p.wait = 0; p.goalId = 0; this.occ[o] = p;
    }
  }
  /** Posición para dibujar. */
  pos(p: Person, ahead = 0): [number, number] {
    const W = this.plan.W, at = (s: number, skip: boolean): [number, number] => { const c = s >> 2, n = this.at[c]; if (this.lane[c] && !n?.el) { const [a, b] = DIR[s % 4], k = this.knot[c] ? SIDE : 0; return [c % W + .5 - b * SIDE - a * k, Math.floor(c / W) + .5 + a * SIDE - b * k]; } const [u, v] = skip && n?.el ? DIR[(n.it.r + (s % 4 === n.inS % 4 ? 1 : 3)) % 4] : [0, 0]; return [c % W + .5 + u * .36, Math.floor(c / W) + .5 + v * .36]; }; if (p.st === 'anda') { const a = at(p.s, p.skip), b = at(p.ts, p.skipTo), q = Math.min(1, p.q + ahead / this.tile), h = p.ts % 2 === 0; if (p.skip || p.skipTo) return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q];
      // Anda sobre la línea, en ángulo recto: dobla en la esquina o cambia de carril en el centro de la baldosa
      const early = p.s % 2 !== p.ts % 2 || !this.lane[p.to], m: [number, number] = h === early ? [a[0], b[1]] : [b[0], a[1]], l = Math.abs(m[0] - a[0]) + Math.abs(m[1] - a[1]), n = Math.abs(b[0] - m[0]) + Math.abs(b[1] - m[1]), z = q * (l + n);
      const [f, t, w] = z < l ? [a, m, z / l] : [m, b, n ? (z - l) / n : 1]; return [f[0] + (t[0] - f[0]) * w, f[1] + (t[1] - f[1]) * w]; }
    if (p.st === 'dentro') { const s = p.at!.slots, i = this.people.filter(q => q.at === p.at && q.st === 'dentro' && q.id < p.id).length; return s[i % s.length]; } return at(p.s, p.skip);
  }
  doing(p: Person) { if (p.st === 'usa') return (p.at!.el!.eff.vitalidad || 0) >= 75 ? 'duerme' : p.at!.name.toLowerCase(); if (p.st === 'dentro') return p.at!.name.toLowerCase(); if (p.st === 'fuera') return 'fuera'; return p.st === 'libre' && !this.adj[p.s].length ? 'no puede seguir' : p.wait > 1 ? 'espera' : ''; }
  /** Parte hecha de lo que está haciendo, de 0 a 1. */
  done(p: Person) { return p.st === 'usa' && p.T > 0 ? Math.max(0, Math.min(1, 1 - (p.k - p.lag) / p.T)) : 0; }
  /** ¿Duermen o están fuera todos? Entonces el reloj puede correr. */
  get quiet() { return this.mode !== 'visitas' && !this.missing.length && this.people.length > 0 && this.people.every(p => p.st === 'fuera' || p.st === 'usa' && p.k > 3 && (p.at!.el!.eff.vitalidad || 0) >= 75 || p.st === 'dentro' && p.k > 3 && p.gain.vitalidad === 100); }
  usage(n: Node) { const T = Math.max(1, this.t - (this.mode === 'visitas' ? this.S.from || this.start : this.start)); return { use: Math.min(100, Math.round(n.busy / T / Math.max(1, n.cap) * 100)), queue: n.uses ? Math.round(n.queue / n.uses * 10) / 10 : 0, mean: n.uses ? n.busy / n.uses : 0, perHour: Math.round(n.uses / T * 600) / 10 }; }
  profile(): Profile | null {
    const S = this.S, r = (v: number) => Math.round(v * 10) / 10; if (this.missing.length) return null; const sum = S.use + S.queue + S.walk || 1, split = [S.use, S.walk, S.queue].map(v => Math.round(v / sum * 100)) as Profile['split'];
    if (this.mode === 'visitas') {
      const n = S.n - this.warm; if (n < 1) return null; const T = this.t - S.from, offers: Profile['offers'] = {}; for (const [k, q] of S.served) if (q.n >= Math.max(1, n * .02)) offers[k] = { g: r(q.g / q.n), t: r(q.t / q.n) };
      return { ...facts(this.plan, this.lib), ...this.neck(), pass: r(S.passN ? S.pass / S.passN : (this.field(null)[this.start0] - 1) * this.tile), cap: Math.max(1, Math.round(S.load / T)), perHour: r(n / T * 60), offers, ...(S.sick && S.cure / S.sick >= 5 ? { cure: Math.round(S.cure / S.sick) } : {}), req: this.asks[0], give: S.gave / n > .2 ? this.ends[0] : undefined, split, stay: r(S.t / n), rounds: this.rounds, unmet: S.asked ? Math.round(S.unmet / S.asked * 100) : 0 };
    }
    const own = facts(this.plan, this.lib); if (this.mode === 'barrio') return this.zone(own, split);
    if (!S.k) return null; const levels = Object.fromEntries(KEYS.map(k => [k, Math.round(S.lv[k] / S.k)])) as Levels, offers: Profile['offers'] = {}; for (const k of this.offered) offers[k] = { g: Math.max(10, levels[k]), t: k === 'vitalidad' ? 0 : 12 };
    return { ...own, ...this.neck(), pop: Math.max(1, this.beds), pass: r((this.field(null)[this.start0] - 1) * this.tile), cap: Math.max(1, this.beds), perHour: 0, offers, split, stay: 0, rounds: this.rounds, levels, late: S.out ? Math.round(S.late / S.out * 100) : 0, free: r(S.free / HOUR / (S.k / DAY)) };
  }
  /** Sin nadie que viva ni llegue, no hay nada que esperar: la ficha sale de sus piezas. */
  get idle() { return this.mode === 'barrio' && !this.missing.length && !this.people.length && !this.gates.length; }
  private neck() { let b: Node | null = null, u = 60; for (const n of this.nodes) { if (!n.ok || n.pop) continue; const x = this.usage(n).use; if (x > u) { u = x; b = n; } } return b ? { neck: `${b.name}, ${u} %` } : {}; }
  /** Ficha de una zona: cómo viven los de dentro y qué encuentra quien viene de fuera. */
  private zone(own: ReturnType<typeof facts>, split: Profile['split']): Profile | null {
    // Hacia fuera solo cuenta lo que sobra: lo que ya usan sus vecinos en las horas activas no se ofrece dos veces
    const S = this.S, r = (v: number) => Math.round(v * 10) / 10; if (!S.k && this.pop) return null; const offers: Profile['offers'] = {}; let room = 0, cure = 0;
    for (const n of this.nodes) { const f = n.plan!.prof!; if (n.plan!.type === 'vivienda') continue; const spare = Math.max(0, 1 - n.busy / Math.max(1, this.t - this.start) / Math.max(1, n.cap) * 2.4), left = n.cap * spare; if (spare < .05) continue; room += left; cure = Math.max(cure, f.cure || 0); for (const k of KEYS) { const o = f.offers[k]; if (o && o.g >= 8 && o.g > (offers[k]?.g || 0)) offers[k] = { g: o.g, t: r(o.t + 10) }; } }
    const days = Math.max(1, (this.t - this.start) / DAY - 1); room = Math.round(room); return { ...own, ...this.neck(), room, pass: 6, cap: Math.max(1, Math.round(own.pop + room)), perHour: 0, offers, ...(cure ? { cure } : {}), split: S.k ? split : [100, 0, 0], stay: 0, rounds: this.idle ? DAYS : this.rounds, ...(S.k ? { levels: Object.fromEntries(KEYS.map(k => [k, Math.round(S.lv[k] / S.k)])) as Levels } : {}), ...(this.lodging ? { lodge: Math.round(this.lodging * .4) } : {}), ...(this.gates.length ? { tour: Math.round(S.tour / days) } : {}) };
  }
  /** Color de una persona o de todas. */
  static color(n: Levels) { return rgb(n); }
  mean(): Levels { const l = this.people.filter(p => p.st !== 'fuera' || this.mode !== 'visitas'); return Object.fromEntries(KEYS.map(k => [k, l.length ? l.reduce((a, p) => a + p.n[k], 0) / l.length : 0])) as Levels; }
}
export const ROUNDS = 10, DAYS = 3, tokenName = (t: string) => TOKENS[t] || t;
export const target = (p: Plan) => p.type === 'vivienda' || p.type === 'barrio' ? DAYS : ROUNDS;
/** Mide un plano de golpe: su perfil lo convierte en una pieza cerrada. */
export function measure(p: Plan, lib: Library, residents = 0): Sim { const s = new Sim(p, lib, residents), end = target(p), max = p.type === 'vivienda' || p.type === 'barrio' ? 5 * DAY : 4 * DAY; const t0 = s.t; while (!s.missing.length && !s.idle && s.rounds < end && s.t - t0 < max) s.step(.1); p.prof = s.profile(); p.why = s.missing.join(', '); p.stale = false; return s; }
/** Vuelve a medir una pieza y lo que la contiene. Las zonas solo se marcan: se miden al abrirlas, para no recalcular el planeta por cambiar una silla. */
export function refresh(id: string, lib: Library) { measure(lib[id], lib); outdate(id, lib); }
export function outdate(id: string, lib: Library) { for (const q of Object.values(lib)) if (q.id !== id && q.items.some(i => i.sys === id)) { if (q.type === 'barrio') { if (!q.stale) { q.stale = true; outdate(q.id, lib); } } else refresh(q.id, lib); } }
/** Pone al día, de abajo arriba, las piezas que usa un plano. */
export function renew(p: Plan, lib: Library) { for (const i of p.items) { const q = i.sys && lib[i.sys]; if (q && (q.stale || !q.prof) && q.items.length) { renew(q, lib); measure(q, lib); } } }
