// Plano: una rejilla con elementos y líneas de un solo sentido.
// Un sistema es un plano ya medido que se coloca dentro de otro como si fuera un elemento.
import { ELEMENTS, isTable, type Element } from '../data/elements.ts';
import type { Levels, Need } from '../data/needs.ts';

export type PlanType = 'estancia' | 'vivienda' | 'servicio' | 'barrio';
export interface Item { id: number; t?: string; sys?: string; x: number; y: number; r: number; n?: number }
/** Lo que un sistema ofrece desde fuera, una vez medido. */
export interface Profile {
  /** Minutos de atravesarlo sin usar nada, aforo y personas por hora. */
  pass: number; cap: number; perHour: number;
  /** Por necesidad: puntos que cubre y minutos que cuesta, colas incluidas. */
  offers: Partial<Record<Need, { g: number; t: number }>>;
  req?: string; give?: string;
  /** Porcentaje del tiempo en uso, andando y en cola. */
  split: [number, number, number]; stay: number; rounds: number;
  /** Viviendas y barrios: nivel medio de cada necesidad, retrasos y horas libres. */
  levels?: Levels; late?: number; free?: number; unmet?: number;
}
export interface Plan { id: string; name: string; type: PlanType; W: number; H: number; items: Item[]; out: number[]; in: number; exit: number; prof: Profile | null; why: string; stale: boolean; seq: number; people?: number }
export type Library = Record<string, Plan>;

export const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
/** Baldosas de edificio que caben en una de barrio. */
export const SCALE = 4;
export interface Spec { w: number; h: number; name: string; el?: Element; plan?: Plan; use: [number, number][]; in?: [number, number]; out?: [number, number]; solid: boolean }
const inner = (p: Plan) => p.type === 'estancia' ? 1 : SCALE;
export function spec(it: Item, lib: Library): Spec {
  if (it.sys) {
    const p = lib[it.sys], k = inner(p), w = Math.ceil(p.W / k), h = Math.ceil(p.H / k), at = (c: number): [number, number] => [Math.floor(c % p.W / k), Math.floor(Math.floor(c / p.W) / k)];
    return { w, h, name: p.name, plan: p, use: [], in: at(p.in), out: at(p.exit), solid: false };
  }
  const el = ELEMENTS[it.t!], w = el.w * (el.stretch ? it.n || 1 : 1); return { w, h: el.h, name: el.name, el, use: el.solid ? [] : Array.from({ length: w }, (_, i) => [i, el.h - 1]), solid: el.solid };
}
export const turn = (it: Item, s: Spec, [x, y]: [number, number]): [number, number] => { const p = it.r === 0 ? [x, y] : it.r === 1 ? [s.h - 1 - y, x] : it.r === 2 ? [s.w - 1 - x, s.h - 1 - y] : [y, s.w - 1 - x]; return [it.x + p[0], it.y + p[1]]; };
export const size = (it: Item, s: Spec): [number, number] => it.r % 2 ? [s.h, s.w] : [s.w, s.h];
export interface Cell { it: Item; s: Spec; kind: 'use' | 'solid' | 'in' | 'out' | 'both' }
/** Qué hay en cada baldosa. */
export function grid(p: Plan, lib: Library, skip = 0): (Cell | null)[] {
  const g = new Array<Cell | null>(p.W * p.H).fill(null);
  for (const it of p.items) {
    if (it.id === skip) continue; const s = spec(it, lib), [w, h] = size(it, s); for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) if (x >= 0 && y >= 0 && x < p.W && y < p.H) g[y * p.W + x] = { it, s, kind: 'solid' };
    const put = (c: [number, number], kind: Cell['kind']) => { const [x, y] = turn(it, s, c); if (x >= 0 && y >= 0 && x < p.W && y < p.H) g[y * p.W + x] = { it, s, kind }; };
    for (const u of s.use) put(u, 'use'); if (s.in && s.out) { if (s.in.join() === s.out.join()) put(s.in, 'both'); else { put(s.in, 'in'); put(s.out, 'out'); } }
  } return g;
}
export function fits(p: Plan, it: Item, lib: Library) {
  const s = spec(it, lib), [w, h] = size(it, s), g = grid(p, lib, it.id); if (it.x < 0 || it.y < 0 || it.x + w > p.W || it.y + h > p.H) return false;
  const me = grid({ ...p, items: [it] }, lib);
  for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) { const c = y * p.W + x; if (g[c]) return false; if (me[c]!.kind === 'solid' && (p.out[c] || c === p.in || c === p.exit || into(p, c))) return false; } return true;
}
export const into = (p: Plan, c: number) => [0, 1, 2, 3].some(d => { const o = step(p, c, (d + 2) % 4); return o >= 0 && !!(p.out[o] & 1 << d); });
export function step(p: Pick<Plan, 'W' | 'H'>, c: number, d: number) { const x = c % p.W + DIR[d][0], y = Math.floor(c / p.W) + DIR[d][1]; return x < 0 || y < 0 || x >= p.W || y >= p.H ? -1 : y * p.W + x; }
/** Une dos baldosas vecinas en un sentido. Si iba al revés, le da la vuelta. */
export function link(p: Plan, a: number, d: number, g: (Cell | null)[]) {
  const b = step(p, a, d); if (b < 0) return false; const A = g[a]?.kind, B = g[b]?.kind; if (A === 'solid' || B === 'solid' || A === 'in' || B === 'out' || (g[a]?.s.plan && g[a]!.it === g[b]?.it)) return false; p.out[a] |= 1 << d; p.out[b] &= ~(1 << (d + 2) % 4); return true;
}
export function erase(p: Plan, c: number) { p.out[c] = 0; for (let d = 0; d < 4; d++) { const o = step(p, c, (d + 2) % 4); if (o >= 0) p.out[o] &= ~(1 << d); } }
/** Tras quitar o mover piezas, elimina las líneas que han quedado sobre partes que no se pisan. */
export function clean(p: Plan, lib: Library) {
  const g = grid(p, lib); for (let c = 0; c < g.length; c++) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d) { const b = step(p, c, d), A = g[c]?.kind, B = b < 0 ? 'solid' : g[b]?.kind; if (A === 'solid' || B === 'solid' || A === 'in' || B === 'out' || (g[c]?.s.plan && g[c]!.it === g[b]?.it)) p.out[c] &= ~(1 << d); }
}
export const near = (p: Plan, it: Item, lib: Library, ok: (o: Item) => boolean, dist: number) => { const s = spec(it, lib), [w, h] = size(it, s); return p.items.filter(o => { if (o === it || !ok(o)) return false; const [a, b] = size(o, spec(o, lib)), dx = Math.max(o.x - it.x - w + 1, it.x - o.x - a + 1, 0), dy = Math.max(o.y - it.y - h + 1, it.y - o.y - b + 1, 0); return dx + dy <= dist; }); };
/** ¿Tiene la mesa que necesita? */
export const placed = (p: Plan, it: Item, lib: Library) => !it.t || !ELEMENTS[it.t].near || near(p, it, lib, o => !!o.t && isTable(o.t), 1).length > 0;
export function cost(p: Plan, lib: Library): number { return p.items.reduce((a, i) => a + priceOf(i, lib), 0); }
export const priceOf = (i: Item, lib: Library): number => i.sys ? cost(lib[i.sys], lib) : ELEMENTS[i.t!].cost * (ELEMENTS[i.t!].stretch ? i.n || 1 : 1);
/** Baldosas ocupadas por elementos o líneas. */
export function area(p: Plan, lib: Library) { const g = grid(p, lib); let n = 0; for (let c = 0; c < g.length; c++) if (g[c] || p.out[c] || into(p, c)) n++; return n; }
export function empty(id: string, name: string, type: PlanType, W: number, H: number): Plan { const y = Math.floor(H / 2); return { id, name, type, W, H, items: [], out: new Array<number>(W * H).fill(0), in: y * W, exit: y * W + W - 1, prof: null, why: '', stale: true, seq: 1 }; }

/**
 * Une lo que hay en un rectángulo en un sistema nuevo. Tiene que entrar una sola línea y salir una sola línea.
 * Devuelve el plano del sistema y el plano original con el sistema en su sitio, o un motivo si no se puede.
 */
export function group(p: Plan, lib: Library, [x0, y0, x1, y1]: [number, number, number, number], id: string, name: string): { sys: Plan; next: Plan } | string {
  const inside = (c: number) => { const x = c % p.W, y = Math.floor(c / p.W); return x >= x0 && x <= x1 && y >= y0 && y <= y1; }, W = x1 - x0 + 1, H = y1 - y0 + 1, map = (c: number) => (Math.floor(c / p.W) - y0) * W + c % p.W - x0;
  const mine: Item[] = []; for (const it of p.items) { const [w, h] = size(it, spec(it, lib)), a = it.x >= x0 && it.y >= y0 && it.x + w - 1 <= x1 && it.y + h - 1 <= y1, b = it.x <= x1 && it.y <= y1 && it.x + w - 1 >= x0 && it.y + h - 1 >= y0; if (a) mine.push(it); else if (b) return `El recuadro corta ${spec(it, lib).name.toLowerCase()}`; }
  if (mine.length < 2) return 'Incluye al menos dos elementos'; if (inside(p.in) || inside(p.exit)) return 'Deja fuera la entrada y la salida del plano';
  const ins = new Set<number>(), outs = new Set<number>(); for (let c = 0; c < p.out.length; c++) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d) { const b = step(p, c, d); if (inside(c) && !inside(b)) outs.add(c); if (!inside(c) && inside(b)) ins.add(b); }
  if (ins.size !== 1) return ins.size ? 'Entra más de una línea' : 'No entra ninguna línea'; if (outs.size !== 1) return outs.size ? 'Sale más de una línea' : 'No sale ninguna línea';
  const a = [...ins][0], z = [...outs][0], sys: Plan = { ...empty(id, name, 'estancia', W, H), in: map(a), exit: map(z), items: mine.map(i => ({ ...i, x: i.x - x0, y: i.y - y0 })), seq: p.seq };
  for (let c = 0; c < p.out.length; c++) if (inside(c)) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d && inside(step(p, c, d))) sys.out[map(c)] |= 1 << d;
  const next: Plan = { ...p, items: p.items.filter(i => !mine.includes(i)), out: [...p.out], seq: p.seq + 1 };
  for (let c = 0; c < next.out.length; c++) if (inside(c)) { let m = 0; if (c === z) for (let d = 0; d < 4; d++) if (p.out[c] & 1 << d && !inside(step(p, c, d))) m |= 1 << d; next.out[c] = m; }
  next.items.push({ id: p.seq, sys: id, x: x0, y: y0, r: 0 }); return { sys, next };
}
