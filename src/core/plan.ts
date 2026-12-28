// El plano de un edificio: salas hechas de baldosas, puertas y elementos.
// De aquí salen las líneas por las que se puede andar y las paredes.
import type { Blueprint, Item, Kind, Room } from './types.ts';
import { ELEMENTS, K, KINDS, ROOMS, elementOf } from '../data/catalog.ts';
import { DIR, ports, size } from './geom.ts';

/** Baldosas de una sala. s: 0 rectángulo, 1 forma de L, 2 forma de T. */
export function tiles(a: Room): [number, number][] {
  const o: [number, number][] = [], c = Math.ceil(a.w / 2), m = Math.floor(a.h / 2), e = Math.floor(a.w / 3);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    if (a.s === 1 && x >= c && y < m) continue; if (a.s === 2 && y >= Math.ceil(a.h / 2) && (x < e || x >= a.w - e)) continue;
    const [u, v] = a.r === 0 ? [x, y] : a.r === 1 ? [a.h - 1 - y, x] : a.r === 2 ? [a.w - 1 - x, a.h - 1 - y] : [y, a.w - 1 - x]; o.push([a.x + u, a.y + v]);
  } return o;
}
export const box = (a: Room): [number, number] => a.r % 2 ? [a.h, a.w] : [a.w, a.h];
/** Qué sala ocupa cada baldosa (0 = ninguna). */
export function roomMap(bp: Pick<Blueprint, 'W' | 'H' | 'rooms'>) { const m = new Int32Array(bp.W * bp.H); for (const a of bp.rooms) for (const [x, y] of tiles(a)) if (x >= 0 && y >= 0 && x < bp.W && y < bp.H) m[y * bp.W + x] = a.id; return m; }
/** Una puerta se guarda como celda * 2 + (0 = hacia la derecha, 1 = hacia abajo). */
export const doorKey = (c: number, d: number, W: number) => d < 2 ? c * 2 + d : d === 2 ? (c - 1) * 2 : (c - W) * 2 + 1;
/** Pasos cerrados por una pared, como celda * 4 + dirección. */
export function walls(bp: Blueprint) {
  const m = roomMap(bp), out = new Set<number>(), D = new Set(bp.doors);
  for (let c = 0; c < m.length; c++) if (m[c]) for (let d = 0; d < 4; d++) { const x = c % bp.W + DIR[d][0], y = Math.floor(c / bp.W) + DIR[d][1]; if (x < 0 || y < 0 || x >= bp.W || y >= bp.H) continue; if (m[y * bp.W + x] !== m[c] && !D.has(doorKey(c, d, bp.W))) out.add(c * 4 + d); }
  return out;
}
/** Suelo libre: baldosas de sala sin elementos. Se recalcula tras cada cambio. */
export function derive(bp: Blueprint) {
  const m = roomMap(bp); bp.path = Array.from(m, v => v ? 1 : 0);
  for (const it of bp.items) { const [w, h] = size(it, elementOf(it)); for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) bp.path[y * bp.W + x] = 0; }
  bp.doors = bp.doors.filter(k => { const c = k >> 1, o = k % 2 ? c + bp.W : c + 1; return m[c] && m[o] && m[c] !== m[o]; });
}
export function roomFits(bp: Blueprint, a: Room) { const m = roomMap({ ...bp, rooms: bp.rooms.filter(o => o.id !== a.id) }); return tiles(a).every(([x, y]) => x >= 0 && y >= 0 && x < bp.W && y < bp.H && !m[y * bp.W + x]); }
export const roomAt = (bp: Blueprint, x: number, y: number) => bp.rooms.find(a => tiles(a).some(t => t[0] === x && t[1] === y));
export const itemsIn = (bp: Blueprint, a: Room) => { const t = new Set(tiles(a).map(([x, y]) => y * bp.W + x)); return bp.items.filter(i => t.has(i.y * bp.W + i.x)); };
/** Un elemento cabe si todas sus baldosas son de una misma sala que lo admite y están libres. */
export function elementFits(bp: Blueprint, it: Item) {
  const [w, h] = size(it, elementOf(it)), m = roomMap(bp); if (it.x < 0 || it.y < 0 || it.x + w > bp.W || it.y + h > bp.H) return false;
  const id = m[it.y * bp.W + it.x], a = bp.rooms.find(o => o.id === id); if (!a || !ROOMS[a.t].allows.includes(it.t)) return false;
  for (let y = it.y; y < it.y + h; y++) for (let x = it.x; x < it.x + w; x++) if (m[y * bp.W + x] !== id) return false;
  return bp.items.every(o => { if (o.id === it.id) return true; const [a, b] = size(o, elementOf(o)); return o.x >= it.x + w || it.x >= o.x + a || o.y >= it.y + h || it.y >= o.y + b; });
}
/** Al colocar una sala se abre una puerta: con un pasillo si lo hay al lado, o con la primera vecina. */
export function autoDoor(bp: Blueprint, a: Room) {
  derive(bp); const m = roomMap(bp), by = new Map<number, number[]>();
  for (const [x, y] of tiles(a)) for (let d = 0; d < 4; d++) { const u = x + DIR[d][0], v = y + DIR[d][1]; if (u < 0 || v < 0 || u >= bp.W || v >= bp.H) continue; const c = y * bp.W + x, o = v * bp.W + u; if (!m[o] || m[o] === a.id || !bp.path[c] || !bp.path[o]) continue; const l = by.get(m[o]); if (l) l.push(doorKey(c, d, bp.W)); else by.set(m[o], [doorKey(c, d, bp.W)]); }
  const near = [...by].map(([id, l]) => ({ r: bp.rooms.find(o => o.id === id)!, l })), hall = near.filter(n => n.r.t === 'pasillo'), use = a.t === 'pasillo' ? near : hall.length ? hall.slice(0, 1) : near.slice(0, 1);
  for (const n of use) if (!n.l.some(k => bp.doors.includes(k))) bp.doors.push(n.l[Math.floor(n.l.length / 2)]);
}
/** Mejor sitio para un elemento: contra una pared y con su frente en suelo libre. */
export function elementSpot(bp: Blueprint, it: Item, near: [number, number], room = 0): Item | null {
  const m = roomMap(bp); let best: Item | null = null, bs = -Infinity;
  for (let r = 0; r < 4; r++) for (let y = 0; y < bp.H; y++) for (let x = 0; x < bp.W; x++) {
    const n = { ...it, x, y, r }; if (!m[y * bp.W + x] || !elementFits(bp, n)) continue; const id = m[y * bp.W + x]; let s = -Math.hypot(x - near[0], y - near[1]) * .3 + (id === room ? 50 : 0) - (bp.rooms.find(a => a.id === id)!.t === 'pasillo' ? 45 : 0);
    const ps = ports(n, elementOf(it)).filter(p => p.t === 'in'), good = ps.filter(p => p.x >= 0 && p.y >= 0 && p.x < bp.W && p.y < bp.H && m[p.y * bp.W + p.x] === id && bp.path[p.y * bp.W + p.x]).length; const E = elementOf(it), table = it.t === 'mesa'; if (E.role !== 'adorno') s += good ? 14 : -60; if (E.role !== 'adorno' && !E.open) s -= (ps.length - good) * 20; if (table) s += good * 6; if (it.t === 'silla') s += seated(bp, n) ? 60 : 0;
    const [w, h] = size(n, elementOf(it)); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) for (const [a, b] of DIR) { const c = i + a, e = j + b; if (c < 0 || e < 0 || c >= bp.W || e >= bp.H || m[e * bp.W + c] !== id) s += table ? -3 : 1.5; else if (!bp.path[e * bp.W + c]) s += .5; if (bp.doors.includes(doorKey(j * bp.W + i, DIR.findIndex(q => q[0] === a && q[1] === b), bp.W))) s -= 30; }
    if (s > bs) { bs = s; best = n; }
  } return best;
}
/** Una silla sirve para comer si toca una mesa de su misma sala. */
export function seated(bp: Blueprint, c: Item) {
  const m = roomMap(bp), id = m[c.y * bp.W + c.x]; return bp.items.some(t => { if (t.t !== 'mesa' || m[t.y * bp.W + t.x] !== id) return false; const [w, h] = size(t, elementOf(t)), dx = Math.max(t.x - c.x, 0, c.x - t.x - w + 1), dy = Math.max(t.y - c.y, 0, c.y - t.y - h + 1); return dx + dy === 1; });
}
/** Hueco para una sala: pegada a lo ya construido y, si es la primera, a la entrada. */
export function roomSpot(bp: Blueprint, a: Room): Room | null {
  const m = roomMap(bp); let best: Room | null = null, bs = -Infinity; const e = [0, KINDS[bp.kind].ports[0][1] * K + 1];
  for (const r of a.w === a.h ? [0] : [0, 1]) for (let y = 0; y < bp.H; y++) for (let x = 0; x < bp.W; x++) {
    const n = { ...a, x, y, r }; if (!roomFits(bp, n)) continue; let s = -Math.hypot(x - e[0], y - e[1]) * .1 - (a.t === 'pasillo' ? r * 6 : 0); const t = tiles(n);
    if (!m[e[1] * bp.W] && t.some(q => q[0] === e[0] && q[1] === e[1])) s += 40;
    for (const [i, j] of t) for (const [c, d] of DIR) { const u = i + c, v = j + d; if (u < 0 || v < 0 || u >= bp.W || v >= bp.H) { s += .2; continue; } const o = m[v * bp.W + u]; if (o && bp.path[v * bp.W + u]) s += bp.rooms.find(q => q.id === o)!.t === 'pasillo' ? 3 : 1; }
    if (s > bs) { bs = s; best = n; }
  } return best;
}
const blank = (k: Kind, id: string, name: string): Blueprint => ({ id, kind: k.id, name, W: k.w * K, H: k.h * K, items: [], path: new Array<number>(k.w * K * k.h * K).fill(0), rooms: [], doors: [], prof: null, missing: [], stale: true, seq: 1 });
export const emptyPlan = (kind: string, id: string, name: string) => blank(KINDS[kind], id, name);

/** Plano inicial de un edificio de servicios: un pasillo de puerta a puerta y salas a los dos lados. */
export function autoPlan(kind: string, id: string, name: string): Blueprint {
  const k = KINDS[kind], bp = blank(k, id, name), y0 = K + 1, add = (r: Omit<Room, 'id' | 's' | 'r'>) => { const a: Room = { id: bp.seq++, s: 0, r: 0, ...r }; bp.rooms.push(a); return a; }; add({ t: 'pasillo', x: 0, y: y0, w: bp.W, h: 1 }); let up = 0, dn = 0;
  for (const [t, n] of k.rooms) {
    const type = ROOMS[t], e = type.allows[0], E = ELEMENTS[e], h = E.h + 1, top = up <= dn && up + n <= bp.W || dn + n > bp.W, x = top ? up : dn; if (x + n > bp.W) continue; if (top) up += n; else dn += n;
    add({ t, x, y: top ? y0 - h : y0 + 1, w: n, h });
    for (let i = 0; i < n; i++) bp.items.push({ id: bp.seq++, t: e, x: x + i, y: top ? y0 - h : y0 + 2, r: top ? 0 : 2 });
    const row = top ? y0 - 1 : y0; for (const i of n > 3 ? [Math.floor(n / 4), n - 1 - Math.floor(n / 4)] : [0, n - 1]) { const d = (row * bp.W + x + i) * 2 + 1; if (!bp.doors.includes(d)) bp.doors.push(d); }
  } derive(bp); return bp;
}
/** Plano de vivienda a partir de una descripción: salas [tipo, x, y, w, h], elementos [tipo, x, y, giro] y puertas [x, y, dirección]. */
export function handPlan(kind: string, id: string, name: string, rooms: [string, number, number, number, number][], items: [string, number, number, number, number?][], doors: [number, number, 0 | 1][]): Blueprint {
  const bp = blank(KINDS[kind], id, name); for (const [t, x, y, w, h] of rooms) bp.rooms.push({ id: bp.seq++, t, x, y, w, h, s: 0, r: 0 }); for (const [t, x, y, r, n] of items) bp.items.push({ id: bp.seq++, t, x, y, r, ...(n ? { n } : {}) }); bp.doors = doors.map(([x, y, d]) => (y * bp.W + x) * 2 + d); derive(bp); return bp;
}
