// Plano: una rejilla con elementos y líneas de un solo sentido.
// Un sistema es un plano ya medido que se coloca dentro de otro como si fuera un elemento.
import { GATES } from '../data/citizens.ts';
import { ELEMENTS, MERGED, isTable, tune, type Element } from '../data/elements.ts';
import { RENAMED, type Levels, type Need } from '../data/needs.ts';

export type PlanType = 'estancia' | 'vivienda' | 'servicio' | 'barrio';
export interface Item { id: number; t?: string; sys?: string; x: number; y: number; r: number; n?: number;
  /** Reflejado: la entrada y la salida cambian de lado y el cuerpo se queda donde está. */
  f?: boolean;
  /** Minutos de uso elegidos; si falta, los normales del elemento. */
  m?: number }
export interface Visit { g: Partial<Levels>; t: number; n: number }
export interface Offer { g: number; t: number; x?: Partial<Levels> }
/** Lo que un sistema ofrece desde fuera, una vez medido. */
export interface Profile {
  /** Minutos de atravesarlo sin usar nada, personas a la vez y personas por hora como mucho. */
  pass: number; cap: number; perHour: number;
  /** Por necesidad: puntos que cubre, minutos que lleva sin colas y lo que gasta a cambio. */
  offers: Partial<Record<Need, Offer>>;
  /** Visitas completas y reales, de la más frecuente a la menos: lo que se obtiene, lo que se gasta (en negativo) y cuánto duran. Al usarlo como pieza se repite una de ellas. */
  visits?: Visit[];
  /** Balance. En un servicio, por visita; donde vive gente, por persona y día. */
  plus?: Partial<Levels>; minus?: Partial<Levels>;
  /** Viviendas: dinero que cuesta vivir en ella cada día, según lo que costó hacerla. */
  rent?: number;
  req?: string; give?: string;
  /** Puntos de enfermedad que quita de media a un enfermo. */
  cure?: number;
  // --- Lo que hace falta para usarlo como pieza a cualquier escala, sin mirar dentro ---
  /** Personas que viven dentro, a cualquier profundidad. */
  pop: number;
  /** 0 estancia, 1 edificio, 2 barrio, 3 ciudad… */
  level: number;
  /** Elementos básicos que contiene en total, y lo que costó. */
  units: number; price: number;
  /** Zonas: plazas de sus servicios para gente de fuera. */
  room?: number;
  /** Llega gente de fuera por él. */
  gate?: boolean;
  /** Camas para gente de fuera. */
  lodge?: number;
  /** Turistas al día. */
  tour?: number;
  /** La pieza que más frena al resto, y su ocupación. */
  neck?: string;
  /** Porcentaje del tiempo en uso, andando y en cola. */
  split: [number, number, number]; stay: number; rounds: number;
  /** Viviendas y barrios: nivel medio de cada necesidad, retrasos y horas libres. */
  levels?: Levels; late?: number; free?: number;
  /** Veces al día que alguien no llega al baño. */
  oops?: number; unmet?: number;
}
export interface Plan { id: string; name: string; type: PlanType; W: number; H: number; items: Item[]; out: number[]; in: number; exit: number; prof: Profile | null; why: string; stale: boolean; seq: number; people?: number;
  /** Sentido de la marcha al entrar y al salir, si no es hacia la derecha. */
  inD?: number; outD?: number;
  /** Llegada por lotes: cuántos y cada cuántos minutos. Sin ella, llegan sin parar. */
  lot?: [number, number];
  /** Hora a la que suena el despertador. */
  wake?: number;
  /** Árbol de decisión: por baldosa con varias salidas, qué condición lleva a cada una. Sin reglas, se decide por necesidad. */
  rules?: Record<number, Record<number, string>> }
export type Library = Record<string, Plan>;

export const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
/** Nombre de cada escala. La lista puede crecer: el motor solo usa el número. */
export const SCALES = ['Estancia', 'Edificio', 'Barrio', 'Ciudad', 'Región', 'País', 'Continente', 'Planeta', 'Sistema solar', 'Galaxia'];
/** Baldosas de una pieza que caben en una del nivel de encima. */
export const SCALE = 4;
export interface Spec { w: number; h: number; name: string; el?: Element; plan?: Plan; use: [number, number][]; in?: [number, number]; out?: [number, number]; inD: number; outD: number; solid: boolean }
const inner = (p: Plan) => p.type === 'estancia' ? 1 : SCALE;
export function spec(it: Item, lib: Library): Spec {
  const s = plain(it, lib); if (!it.f) return s; const x = (q?: [number, number]): [number, number] | undefined => q && [s.w - 1 - q[0], q[1]], d = (q: number) => (6 - q) % 4;
  return { ...s, in: x(s.in), out: x(s.out), use: s.use.map(q => x(q)!), inD: d(s.inD), outD: d(s.outD) };
}
function plain(it: Item, lib: Library): Spec {
  if (it.sys) {
    const p = lib[it.sys], k = inner(p), w = Math.ceil(p.W / k), h = Math.ceil(p.H / k), at = (c: number): [number, number] => [Math.floor(c % p.W / k), Math.floor(Math.floor(c / p.W) / k)];
    return { w, h, name: p.name, plan: p, use: [], in: at(p.in), out: at(p.exit), inD: p.inD || 0, outD: p.outD || 0, solid: false };
  }
  const el = tune(ELEMENTS[it.t!], it.m), w = el.w * (el.stretch ? it.n || 1 : 1); return { w, h: el.h, name: el.name, el, inD: 0, outD: 0, ...(el.solid ? {} : { in: [0, el.h - 1] as [number, number], out: [w - 1, el.h - 1] as [number, number] }), use: el.solid ? [] : Array.from({ length: w }, (_, i) => [i, el.h - 1]), solid: el.solid };
}
export const turn = (it: Item, s: Spec, [x, y]: [number, number]): [number, number] => { const p = it.r === 0 ? [x, y] : it.r === 1 ? [s.h - 1 - y, x] : it.r === 2 ? [s.w - 1 - x, s.h - 1 - y] : [y, s.w - 1 - x]; return [it.x + p[0], it.y + p[1]]; };
export const size = (it: Item, s: Spec): [number, number] => it.r % 2 ? [s.h, s.w] : [s.w, s.h];
export interface Cell { it: Item; s: Spec; kind: 'solid' | 'mid' | 'in' | 'out' | 'both' }
/** Qué hay en cada baldosa. */
export function grid(p: Plan, lib: Library, skip = 0): (Cell | null)[] {
  const g = new Array<Cell | null>(p.W * p.H).fill(null);
  for (const it of p.items) {
    if (it.id === skip) continue; const s = spec(it, lib), [w, h] = size(it, s); for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) if (x >= 0 && y >= 0 && x < p.W && y < p.H) g[y * p.W + x] = { it, s, kind: 'solid' };
    const put = (c: [number, number], kind: Cell['kind']) => { const [x, y] = turn(it, s, c); if (x >= 0 && y >= 0 && x < p.W && y < p.H) g[y * p.W + x] = { it, s, kind }; };
    for (const u of s.use) put(u, 'mid'); if (s.in && s.out) { if (s.in.join() === s.out.join()) put(s.in, 'both'); else { put(s.in, 'in'); put(s.out, 'out'); } }
  } return g;
}
export function fits(p: Plan, it: Item, lib: Library) {
  const s = spec(it, lib), [w, h] = size(it, s), g = grid(p, lib, it.id); if (it.x < 0 || it.y < 0 || it.x + w > p.W || it.y + h > p.H) return false;
  const me = grid({ ...p, items: [it] }, lib), D = (n: number) => (n + it.r) % 4;
  for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) { const c = y * p.W + x; if (g[c]) return false; if (p.type !== 'barrio' && (c === p.in || c === p.exit) && (me[c]!.kind === 'solid' || joined(p) || c === p.in && D(s.inD) !== (p.inD || 0) || c === p.exit && D(s.outD) !== (p.outD || 0))) return false; } return true;
}
export const into = (p: Plan, c: number) => [0, 1, 2, 3].some(d => { const o = step(p, c, (d + 2) % 4); return o >= 0 && !!(p.out[o] & 1 << d); });
export function step(p: Pick<Plan, 'W' | 'H'>, c: number, d: number) { const x = c % p.W + DIR[d][0], y = Math.floor(c / p.W) + DIR[d][1]; return x < 0 || y < 0 || x >= p.W || y >= p.H ? -1 : y * p.W + x; }
/** ¿Puede ir la línea de `a` hacia `d`? A una pieza se entra por su entrada y se sale por su salida, en el sentido de su flecha. */
export function can(p: Plan, a: number, d: number, g: (Cell | null)[]): boolean {
  if (goes(p, a, d, g)) return true; const b = step(p, a, d), e = (d + 2) % 4;
  // La vuelta de una línea doble puede pasar por un elemento, sin usarlo, si la ida ya está puesta
  return b >= 0 && !!(p.out[b] & 1 << e) && !g[a]?.s.plan && !g[b]?.s.plan && goes(p, b, e, g);
}
function goes(p: Plan, a: number, d: number, g: (Cell | null)[]) {
  const b = step(p, a, d); if (b < 0) return false; const A = g[a], B = g[b]; if (A && (A.kind !== 'out' && A.kind !== 'both' || (A.s.outD + A.it.r) % 4 !== d)) return false; return !(B && (B.kind !== 'in' && B.kind !== 'both' || (B.s.inD + B.it.r) % 4 !== d));
}
/** Une dos baldosas vecinas en un sentido. Si ya iba al revés, queda de doble sentido. */
export function link(p: Plan, a: number, d: number, g: (Cell | null)[]) { if (!can(p, a, d, g)) return false; p.out[a] |= 1 << d; return true; }
/** ¿Se entra y se sale por el mismo sitio? */
export const joined = (p: Plan) => p.in === p.exit && ((p.inD || 0) + 2) % 4 === (p.outD || 0);
const single = (s: Spec) => !!s.in && !!s.out && s.in.join() === s.out.join() && (s.inD + 2) % 4 === s.outD;
/** ¿Es de ida y vuelta el tramo que va de `c` hacia `d`? */
export const two = (p: Plan, c: number, d: number) => { const b = step(p, c, d); return b >= 0 && !!(p.out[c] & 1 << d) && !!(p.out[b] & 1 << (d + 2) % 4); };
/** ¿Pasa por la baldosa algún tramo de doble sentido? Entonces hay un carril por sentido. */
export const lanes = (p: Plan, c: number) => [0, 1, 2, 3].some(d => two(p, c, d)) || p.type !== 'barrio' && c === p.in && joined(p);
/** Separación de cada carril respecto al centro. */
export const LANE = .08, LEAVE = 4;
/** Sentidos en los que se puede llegar a una baldosa. */
export const arrivals = (p: Plan, c: number) => [0, 1, 2, 3].filter(d => { const o = step(p, c, (d + 2) % 4); return o >= 0 && !!(p.out[o] & 1 << d) || p.type !== 'barrio' && c === p.in && d === (p.inD || 0); });
/** Por dónde puede seguir quien llega a `c` en sentido `d`. `LEAVE` es salir del plano. Solo se da la vuelta si no hay otra. */
export function ways(p: Plan, c: number, d: number): number[] {
  const back = (d + 2) % 4, all = [0, 1, 2, 3].filter(q => p.out[c] & 1 << q), out = p.type !== 'barrio' && c === p.exit, l = all.filter(q => q !== back); if (out && (p.outD || 0) !== back) l.push(LEAVE); if (l.length) return l; return out && (p.outD || 0) === back ? [LEAVE] : all;
}
/** ¿Hay que elegir en esta baldosa, al menos viniendo de algún lado? */
export const fork = (p: Plan, c: number) => arrivals(p, c).some(d => ways(p, c, d).length > 1);
/** Salidas de una intersección, como sentidos 0 a 3; la puerta cuenta con el suyo. */
export const branches = (p: Plan, c: number) => [0, 1, 2, 3].filter(d => p.out[c] & 1 << d || p.type !== 'barrio' && c === p.exit && d === (p.outD || 0));
/** Conecta una pieza recién colocada con lo que tenga justo delante y detrás. */
export function snap(p: Plan, it: Item, lib: Library) {
  const g = grid(p, lib), s = spec(it, lib); if (!s.in || !s.out) return; const cell = (t: [number, number]) => { const [x, y] = turn(it, s, t); return y * p.W + x; }, a = cell(s.in), z = cell(s.out), di = (s.inD + it.r) % 4, dz = (s.outD + it.r) % 4, prev = step(p, a, (di + 2) % 4), next = step(p, z, dz);
  if (single(s)) { if (prev >= 0 && (p.out[prev] || into(p, prev) || g[prev])) { link(p, prev, di, g); link(p, z, dz, g); } return; }
  if (prev >= 0 && (g[prev] || prev === p.in && p.type !== 'barrio' || into(p, prev)) && (g[prev] ? !p.out[prev] : !p.out[prev] || p.out[prev] === 1 << di)) link(p, prev, di, g); if (next >= 0 && !p.out[z] && (g[next] || next === p.exit && p.type !== 'barrio' || p.out[next])) link(p, z, dz, g);
}
/** Gira las piezas de una baldosa para que miren en el sentido de su línea. */
export function orient(p: Plan, lib: Library) { for (const it of p.items) { const s = spec(it, lib); if (!s.el || s.solid || s.h > 1) continue; const c = it.y * p.W + it.x, m = p.out[s.w > 1 ? c + 1 : c] | p.out[c]; if (s.w > 1) { if (it.r % 2 === 0) it.r = m & 4 ? 2 : 0; } else for (let d = 0; d < 4; d++) if (m & 1 << d) { it.r = d; break; } } }
/** Cambia los elementos retirados del catálogo por su equivalente. */
export function upgrade(p: Plan) { let n = 0; for (const r of Object.values(p.rules || {})) for (const d of Object.keys(r)) { const [t, k] = r[+d].split(':'); if (t === 'falta' && RENAMED[k]) { r[+d] = `falta:${RENAMED[k]}`; n++; } } for (const it of p.items) { const q = it.t && MERGED[it.t]; if (!q) continue; it.t = q[0]; if (q[1]) it.m = q[1]; n++; } if (n) p.stale = true; return n; }
/** Con una sola puerta, un anillo que vuelve a la línea de entrada también vuelve a la puerta: ese tramo pasa a ser doble. */
export function homeward(p: Plan, lib: Library) {
  if (p.type === 'barrio' || !joined(p) || arrivals(p, p.in).length > 1) return false; const g = grid(p, lib), path: [number, number][] = []; let c = p.in, d = p.inD || 0;
  for (let i = 0; i < p.out.length; i++) {
    if (g[c]) return false; if (i && arrivals(p, c).some(q => q !== d)) { for (const [a, e] of path) link(p, step(p, a, e), (e + 2) % 4, g); return true; }
    const w = ways(p, c, d).filter(q => q !== LEAVE && q !== (d + 2) % 4); if (w.length !== 1) return false; path.push([c, w[0]]); c = step(p, c, w[0]); d = w[0];
  } return false;
}
/** Une los cabos sueltos que quedan justo delante de una entrada o detrás de una salida. */
export function tie(p: Plan, lib: Library) {
  const g = grid(p, lib); for (const it of p.items) { const s = spec(it, lib); if (!s.in || !s.out || single(s)) continue; const at = (t: [number, number]) => { const [x, y] = turn(it, s, t); return y * p.W + x; }, a = at(s.in), z = at(s.out), di = (s.inD + it.r) % 4, dz = (s.outD + it.r) % 4, prev = step(p, a, (di + 2) % 4), next = step(p, z, dz);
    if (prev >= 0 && !g[prev] && !p.out[prev] && into(p, prev)) link(p, prev, di, g); if (next >= 0 && !g[next] && !p.out[z] && p.out[next] && !into(p, next)) link(p, z, dz, g); }
}
/** Orientación con la que una pieza encaja en la línea sobre la que se deja. Si no hay línea o ya encaja, la misma. */
export function follow<T extends Item>(p: Plan, it: T, lib: Library): T {
  const score = (n: Item) => { if (!fits(p, n, lib)) return -1; const q: Plan = { ...p, items: [...p.items.filter(i => i.id !== n.id), n], out: [...p.out], rules: undefined }, s = spec(n, lib); if (!s.in || !s.out) return 0; const g = grid(q, lib), at = (t: [number, number]) => { const [x, y] = turn(n, s, t); return y * p.W + x; }, a = at(s.in), z = at(s.out), di = (s.inD + n.r) % 4, dz = (s.outD + n.r) % 4, prev = step(p, a, (di + 2) % 4); return (prev >= 0 && p.out[prev] & 1 << di && can(q, prev, di, g) ? 1 : 0) + (p.out[z] & 1 << dz && can(q, z, dz, g) ? 1 : 0); };
  const s = spec(it, lib); if (!s.el) return it; let best = it, bs = score(it); for (const n of [{ ...it, f: !it.f }, ...(s.w === 1 && s.h === 1 ? [1, 2, 3].map(k => ({ ...it, r: (it.r + k) % 4 })) : [])]) { const v = score(n); if (v > bs) { bs = v; best = n; } } return best;
}
export function erase(p: Plan, c: number) { p.out[c] = 0; for (let d = 0; d < 4; d++) { const o = step(p, c, (d + 2) % 4); if (o >= 0) p.out[o] &= ~(1 << d); } }
/** Tras quitar o mover piezas, elimina las líneas que han quedado sobre partes que no se pisan. */
export function clean(p: Plan, lib: Library) {
  const g = grid(p, lib); for (let i = 0; i < 2; i++) for (let c = 0; c < g.length; c++) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d && !can(p, c, d, g)) p.out[c] &= ~(1 << d);
  if (p.rules) for (const k of Object.keys(p.rules)) { const r = p.rules[+k]; for (const d of Object.keys(r)) if (!branches(p, +k).includes(+d)) delete r[+d]; if (!Object.keys(r).length || !fork(p, +k)) delete p.rules[+k]; }
}
export const near = (p: Plan, it: Item, lib: Library, ok: (o: Item) => boolean, dist: number) => { const s = spec(it, lib), [w, h] = size(it, s); return p.items.filter(o => { if (o === it || !ok(o)) return false; const [a, b] = size(o, spec(o, lib)), dx = Math.max(o.x - it.x - w + 1, it.x - o.x - a + 1, 0), dy = Math.max(o.y - it.y - h + 1, it.y - o.y - b + 1, 0); return dx + dy <= dist; }); };
/** ¿Tiene la mesa que necesita? */
export const placed = (p: Plan, it: Item, lib: Library) => !it.t || !ELEMENTS[it.t].near || near(p, it, lib, o => !!o.t && isTable(o.t), 1).length > 0;
/** Una baldosa de línea cuesta 1; si es doble, 3. */
export function roads(p: Plan, lib: Library) { const g = grid(p, lib); let n = 0; for (let c = 0; c < g.length; c++) if (!g[c] && (p.out[c] || into(p, c))) n += [0, 1, 2, 3].some(d => two(p, c, d)) ? 3 : 1; return n; }
export function cost(p: Plan, lib: Library): number { return roads(p, lib) + p.items.reduce((a, i) => a + priceOf(i, lib), 0); }
/** Lo que se sabe de un plano por sus piezas, sin simular. Solo mira un nivel hacia abajo: el resto ya está en las fichas. */
export function facts(p: Plan, lib: Library) {
  let pop = 0, level = p.type === 'estancia' ? 0 : p.type === 'barrio' ? 2 : 1, units = 0, gate = false;
  for (const i of p.items) { if (i.t) { units++; gate ||= GATES.includes(i.t); continue; } const f = lib[i.sys!].prof; if (!f) continue; pop += f.pop; units += f.units; gate ||= !!f.gate; if (p.type === 'barrio') level = Math.max(level, f.level + 1); }
  return { pop, level, units, price: cost(p, lib), ...(gate ? { gate } : {}) };
}
export const priceOf = (i: Item, lib: Library): number => i.sys ? !lib[i.sys].stale && lib[i.sys].prof?.price || cost(lib[i.sys], lib) : ELEMENTS[i.t!].cost * (ELEMENTS[i.t!].stretch ? i.n || 1 : 1);
/** Baldosas ocupadas por elementos o líneas. */
export function area(p: Plan, lib: Library) { const g = grid(p, lib); let n = 0; for (let c = 0; c < g.length; c++) if (g[c] || p.out[c] || into(p, c)) n++; return n; }
export function empty(id: string, name: string, type: PlanType, W: number, H: number): Plan { const y = Math.floor(H / 2); return { id, name, type, W, H, items: [], out: new Array<number>(W * H).fill(0), in: y * W, exit: y * W, inD: 0, outD: 2, prof: null, why: '', stale: true, seq: 1 }; }

/**
 * Une lo que hay en un rectángulo en un sistema nuevo. Tiene que entrar una sola línea y salir una sola línea.
 * Devuelve el plano del sistema y el plano original con el sistema en su sitio, o un motivo si no se puede.
 */
export function group(p: Plan, lib: Library, [x0, y0, x1, y1]: [number, number, number, number], id: string, name: string): { sys: Plan; next: Plan } | string {
  const inside = (c: number) => { const x = c % p.W, y = Math.floor(c / p.W); return x >= x0 && x <= x1 && y >= y0 && y <= y1; }, W = x1 - x0 + 1, H = y1 - y0 + 1, map = (c: number) => (Math.floor(c / p.W) - y0) * W + c % p.W - x0;
  const mine: Item[] = []; for (const it of p.items) { const [w, h] = size(it, spec(it, lib)), a = it.x >= x0 && it.y >= y0 && it.x + w - 1 <= x1 && it.y + h - 1 <= y1, b = it.x <= x1 && it.y <= y1 && it.x + w - 1 >= x0 && it.y + h - 1 >= y0; if (a) mine.push(it); else if (b) return `El recuadro corta ${spec(it, lib).name.toLowerCase()}`; }
  if (mine.length < 2) return 'Incluye al menos dos elementos'; if (inside(p.in) || inside(p.exit)) return 'Deja fuera la entrada y la salida del plano';
  let inD = 0, outD = 0; const ins = new Set<number>(), outs = new Set<number>(); for (let c = 0; c < p.out.length; c++) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d) { const b = step(p, c, d); if (inside(c) && !inside(b)) { outs.add(c * 4 + d); outD = d; } if (!inside(c) && inside(b)) { ins.add(b * 4 + d); inD = d; } }
  if (ins.size !== 1) return ins.size ? 'Entra más de una línea' : 'No entra ninguna línea'; if (outs.size !== 1) return outs.size ? 'Sale más de una línea' : 'No sale ninguna línea';
  const a = [...ins][0] >> 2, z = [...outs][0] >> 2, sys: Plan = { ...empty(id, name, 'estancia', W, H), in: map(a), exit: map(z), inD, outD, items: mine.map(i => ({ ...i, x: i.x - x0, y: i.y - y0 })), seq: p.seq };
  for (let c = 0; c < p.out.length; c++) if (inside(c)) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d && inside(step(p, c, d))) sys.out[map(c)] |= 1 << d;
  const next: Plan = { ...p, items: p.items.filter(i => !mine.includes(i)), out: [...p.out], seq: p.seq + 1 };
  for (let c = 0; c < next.out.length; c++) if (inside(c)) { let m = 0; if (c === z) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d && !inside(step(p, c, d))) m |= 1 << d; next.out[c] = m; }
  next.items.push({ id: p.seq, sys: id, x: x0, y: y0, r: 0 }); return { sys, next };
}
