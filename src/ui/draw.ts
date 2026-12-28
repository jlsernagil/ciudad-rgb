// Dibujo en canvas. No conoce reglas del juego: recibe piezas, caminos y gente.
import type { Blueprint, Citizen, Item, Kind, Library, RGB, Room } from '../core/types.ts';
import { ELEMENTS, K, KINDS, ROOMS, TRANSPORT, elementOf } from '../data/catalog.ts';
import { doors, unitOf } from '../core/design.ts';
import { ports } from '../core/geom.ts';
import { roomMap, tiles } from '../core/plan.ts';
import type { Agent } from '../core/traffic.ts';
export type C2 = CanvasRenderingContext2D;
const LINE = '#8d959c', SOFT = '#b4babf', INK = '#25292d';

export function place(c: C2, it: Item, w: number, h: number) {
  c.translate(it.x, it.y); if (it.r === 1) { c.translate(h, 0); c.rotate(Math.PI / 2); } else if (it.r === 2) { c.translate(w, h); c.rotate(Math.PI); } else if (it.r === 3) { c.translate(0, w); c.rotate(-Math.PI / 2); }
}
/** Iconos de los elementos, dibujados mirando hacia abajo (su frente). */
function furniture(c: C2, f: string, w: number, h: number) {
  const m = w / 2; c.beginPath(); const R = (x: number, y: number, a: number, b: number, r = .06) => c.roundRect(x, y, a, b, r), O = (x: number, y: number, r: number) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); }, L = (a: number, b: number, x: number, y: number) => { c.moveTo(a, b); c.lineTo(x, y); };
  if (f === 'bed') { R(.16, .14, .68, h - .3, .12); R(.27, .24, .46, .3, .08); L(.16, .75, .84, .75); }
  else if (f === 'double') { R(.16, .14, w - .32, h - .3, .12); R(.3, .24, .56, .3, .08); R(w - .86, .24, .56, .3, .08); L(.16, .75, w - .16, .75); }
  else if (f === 'toilet') { R(.28, .12, .44, .2, .04); c.moveTo(.74, .56); c.ellipse(.5, .56, .24, .27, 0, 0, 7); }
  else if (f === 'shower') { const v = h / 2; R(.14, .14, w - .28, h - .28, .1); O(m, v, .1); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; O(m + Math.cos(a) * .25 * w, v + Math.sin(a) * .25 * h, .025); } }
  else if (f === 'sink') { R(.14, .12, w - .28, .54, .1); for (let k = 0; k < w; k++) { c.moveTo(k + .68, .42); c.ellipse(k + .5, .42, .18, .13, 0, 0, 7); L(k + .5, .12, k + .5, .3); } }
  else if (f === 'bath') { R(.12, .14, w - .24, .7, .1); R(.24, .24, w - .48, .5, .24); O(w - .42, .49, .05); }
  else if (f === 'fridge') { R(.18, .12, .64, .7, .08); L(.18, .38, .82, .38); L(.7, .2, .7, .3); L(.7, .46, .7, .62); }
  else if (f === 'wardrobe') { R(.12, .12, w - .24, .6, .05); for (let k = 0; k < w; k++) { if (k) L(k, .12, k, .72); L(k + .5, .12, k + .5, .72); O(k + .42, .44, .025); O(k + .58, .44, .025); } }
  else if (f === 'slab') { R(.1, .1, w - .2, .8, .12); R(.22, .22, w - .44, .56, .06); }
  else if (f === 'shelf') { R(.14, .12, w - .28, .5, .04); for (let x = .32; x < w - .2; x += .18) L(x, .18, x, .56); }
  else if (f === 'stove') { R(.14, .12, .72, .6, .06); for (const [x, y] of [[.33, .3], [.67, .3], [.33, .54], [.67, .54]]) O(x, y, .1); }
  else if (f === 'table') { R(.18, .12, .64, .34, .08); O(.5, .66, .17); }
  else if (f === 'sofa') { R(.12, .14, w - .24, .7, .14); for (let k = 0; k < w; k++) R(k + (k ? .06 : .24), .34, (w === 1 ? .52 : k && k < w - 1 ? .88 : .7), .46, .08); }
  else if (f === 'tv') { R(.12, .2, w - .24, .44, .04); L(m - .14, .78, m + .14, .78); L(m, .64, m, .78); }
  else if (f === 'desk') { R(.14, .12, .72, .28, .05); R(.32, .52, .36, .32, .08); }
  else if (f === 'bench') { R(.12, .1, .76, .26, .03); L(.3, .23, .7, .23); O(.5, .64, .18); }
  else if (f === 'chair') { R(.24, .24, .52, .54, .14); L(.24, .38, .76, .38); }
  else if (f === 'plant') { for (const y of [.25, .5, .75]) { L(.16, y, .84, y); for (const x of [.3, .5, .7]) O(x, y - .06, .05); } }
  else { O(.5, .42, .3); O(.5, .42, .1); L(.26, .84, .74, .84); }
  c.stroke();
}
function arrow(c: C2, x: number, y: number, dx: number, dy: number, out: boolean, z = 1) {
  const s = out ? 1 : -1, ux = dx * s, uy = dy * s; c.beginPath(); c.moveTo(x + ux * .17 * z, y + uy * .17 * z); c.lineTo(x - (ux * .1 + uy * .18) * z, y + (-uy * .1 + ux * .18) * z); c.lineTo(x - (ux * .1 - uy * .18) * z, y - (uy * .1 + ux * .18) * z); c.closePath();
  c.fillStyle = out ? '#6d757c' : '#fff'; c.strokeStyle = '#6d757c'; c.fill(); c.stroke();
}
/** Un elemento: una ficha de una o varias baldosas, con su línea de acceso. */
function element(c: C2, it: Item, lw: number, bad: boolean) {
  const d = elementOf(it); c.save(); place(c, it, d.w, d.h); c.lineCap = 'round'; c.lineWidth = lw; c.fillStyle = bad ? '#f6c9c6' : '#ffffffd9'; c.strokeStyle = '#7b848b'; c.beginPath(); c.roundRect(.05, .05, d.w - .1, d.h - .1, .14); c.fill(); c.stroke(); furniture(c, d.furn, d.w, d.h);
  if (!d.open && (d.t || d.role === 'espera')) { c.fillStyle = '#7b848b'; for (let i = 0; i < d.w; i++) { c.beginPath(); c.moveTo(i + .4, d.h - .02); c.lineTo(i + .6, d.h - .02); c.lineTo(i + .5, d.h - .13); c.fill(); } } c.restore();
}
/** El plano: baldosas, líneas de paso, paredes y puertas. */
export function plan(c: C2, bp: Blueprint, lw: number, mini = false, hide = 0) {
  const m = roomMap({ ...bp, rooms: bp.rooms.filter(a => a.id !== hide) }), W = bp.W, H = bp.H, D = new Set(bp.doors), at = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H ? 0 : m[y * W + x];
  for (const a of bp.rooms) if (a.id !== hide) { c.fillStyle = ROOMS[a.t].tint; for (const [x, y] of tiles(a)) c.fillRect(x - .01, y - .01, 1.02, 1.02); }
  if (!mini) { c.lineWidth = lw * .8; c.strokeStyle = '#ffffffb0'; c.beginPath(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y)) { if (at(x + 1, y) === at(x, y)) { c.moveTo(x + 1, y); c.lineTo(x + 1, y + 1); } if (at(x, y + 1) === at(x, y)) { c.moveTo(x, y + 1); c.lineTo(x + 1, y + 1); } } c.stroke(); }
  const pass = (x: number, y: number, d: number) => { const u = x + (d ? 0 : 1), v = y + (d ? 1 : 0); return at(x, y) && at(u, v) && (at(x, y) === at(u, v) || D.has((y * W + x) * 2 + d)); };
  if (!mini) { c.lineCap = 'round'; c.lineWidth = Math.max(.05, lw * 1.3); c.strokeStyle = '#99a2a9'; c.setLineDash([.001, .2]); c.beginPath(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bp.path[y * W + x]) for (const d of [0, 1]) { const u = x + (d ? 0 : 1), v = y + d; if (pass(x, y, d) && bp.path[v * W + u]) { c.moveTo(x + .5, y + .5); c.lineTo(u + .5, v + .5); } }
    for (const it of bp.items) for (const p of ports(it, elementOf(it))) if (p.t === 'in' && at(p.x, p.y) === at(it.x, it.y) && elementOf(it).role !== 'adorno' && p.x >= 0 && p.y >= 0 && p.x < W && p.y < H && bp.path[p.y * W + p.x]) { c.moveTo(p.x + .5, p.y + .5); c.lineTo(p.e[0], p.e[1]); } c.stroke(); c.setLineDash([]); }
  c.lineCap = 'square'; c.strokeStyle = '#4c555c'; c.lineWidth = mini ? .16 : .11; c.beginPath(); const doors: [number, number, number][] = [];
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) for (const d of [0, 1]) { const u = x + (d ? 0 : 1), v = y + d, a = at(x, y), b = at(u, v); if (a === b) continue; if (a && b && D.has((y * W + x) * 2 + d)) { doors.push([u, v, d]); continue; } c.moveTo(u, v); if (d) c.lineTo(u + 1, v); else c.lineTo(u, v + 1); } c.stroke();
  if (!mini) { c.lineWidth = .11; c.beginPath(); for (const [x, y, d] of doors) if (d) { c.moveTo(x, y); c.lineTo(x + .1, y); c.moveTo(x + .9, y); c.lineTo(x + 1, y); } else { c.moveTo(x, y); c.lineTo(x, y + .1); c.moveTo(x, y + .9); c.lineTo(x, y + 1); } c.stroke(); }
}
/** Sala suelta, mientras se coloca o se ajusta. */
export function room(c: C2, a: Room, lw: number, ok: boolean) {
  const t = tiles(a), S = new Set(t.map(p => p.join())); c.fillStyle = ok ? ROOMS[a.t].tint : '#f6c9c6'; for (const [x, y] of t) c.fillRect(x, y, 1, 1); c.lineWidth = lw; c.strokeStyle = '#ffffffc0'; c.beginPath(); for (const [x, y] of t) c.rect(x, y, 1, 1); c.stroke();
  c.lineWidth = lw * 2.4; c.strokeStyle = ok ? INK : '#d83a34'; c.beginPath(); for (const [x, y] of t) { if (!S.has([x - 1, y].join())) { c.moveTo(x, y); c.lineTo(x, y + 1); } if (!S.has([x + 1, y].join())) { c.moveTo(x + 1, y); c.lineTo(x + 1, y + 1); } if (!S.has([x, y - 1].join())) { c.moveTo(x, y); c.lineTo(x + 1, y); } if (!S.has([x, y + 1].join())) { c.moveTo(x, y + 1); c.lineTo(x + 1, y + 1); } } c.stroke();
}
// Miniaturas de edificios: se dibujan una vez y se reutilizan hasta que cambia su diseño
const minis = new Map<string, HTMLCanvasElement>(); export const forget = () => minis.clear();
function mini(bp: Library[string], lib: Library) {
  let m = minis.get(bp.id); if (m) return m; m = document.createElement('canvas'); const z = 18, c = m.getContext('2d')!; m.width = bp.W * z; m.height = bp.H * z; c.scale(z, z);
  c.fillStyle = bp.rooms.length ? '#f1f2f3' : KINDS[bp.kind].tint; c.beginPath(); c.roundRect(.25, .25, bp.W - .5, bp.H - .5, .9); c.fill(); c.lineWidth = .28; c.strokeStyle = LINE; c.stroke();
  if (KINDS[bp.kind].level === 'edificio') plan(c, bp, .07, true); else paths(c, bp.path, bp.W, bp.H, 'mini'); for (const it of bp.items) piece(c, it, lib, .07); minis.set(bp.id, m); return m;
}
export function piece(c: C2, it: Item, lib: Library, lw: number, bad = false) {
  if (elementOf(it)) return element(c, it, lw, bad); const T = TRANSPORT[it.t];
  if (T) {
    c.save(); place(c, it, T.w, T.h); c.lineWidth = lw * 1.4; c.fillStyle = bad ? '#f6c9c6' : '#fff'; c.strokeStyle = INK; c.beginPath(); c.roundRect(.08, .08, T.w - .16, T.h - .16, T.mode === 'taxi' ? .42 : .15); c.fill(); c.stroke();
    c.fillStyle = INK; c.font = `600 ${T.w > 1 ? 1 : .55}px Jost,sans-serif`; c.textAlign = 'center'; c.fillText(T.mode === 'bus' ? 'B' : T.mode === 'taxi' ? 'T' : 'M', T.w / 2, T.h / 2 + (T.w > 1 ? .36 : .2)); c.restore(); return;
  }
  const k = KINDS[it.t]; c.save(); place(c, it, k.w, k.h); c.drawImage(mini(lib[it.bp!], lib), 0, 0, k.w, k.h);
  if (bad) { c.globalAlpha = .5; c.fillStyle = '#e8502a'; c.fillRect(.1, .1, k.w - .2, k.h - .2); c.globalAlpha = 1; }
  c.lineWidth = lw; for (const [q, r, dx, dy, t] of k.ports) if (!k.home || t === 'in') arrow(c, q + .5 + dx * .42, r + .5 + dy * .42, dx, dy, t === 'out', 1.1); c.restore();
}
export function doorsOf(c: C2, k: Kind, W: number, lw: number) { c.lineWidth = lw; for (const t of (k.home ? ['in'] : ['in', 'out']) as ('in' | 'out')[]) for (const d of doors(k, W, t)) { const x = d.cell % W + .5, y = Math.floor(d.cell / W) + .5; arrow(c, d.p[0] + (d.p[0] - x) * .7, d.p[1] + (d.p[1] - y) * .7, (d.p[0] - x) * 2, (d.p[1] - y) * 2, t === 'out', 2); } }

export function paths(c: C2, path: ArrayLike<number>, W: number, H: number, mode: 'mini' | 'inside' | 'city', box = [0, 0, W - 1, H - 1], door: [number, number, number, number][] = []) {
  const seg: [number, number, number, number][][] = [[], [], []], dots: [number, number, number][] = [];
  for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) { const t = path[y * W + x]; if (!t) continue; dots.push([x + .5, y + .5, t]); if (x + 1 < W && path[y * W + x + 1]) seg[Math.min(t, path[y * W + x + 1])].push([x + .5, y + .5, x + 1.5, y + .5]); if (y + 1 < H && path[(y + 1) * W + x]) seg[Math.min(t, path[(y + 1) * W + x])].push([x + .5, y + .5, x + .5, y + 1.5]); }
  const S = (l: typeof door, w: number, s: string, dash: number[] = []) => { c.lineWidth = w; c.strokeStyle = s; c.setLineDash(dash); c.beginPath(); for (const [a, b, d, e] of l) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke(); c.setLineDash([]); };
  const D = (t: number, r: number, s: string) => { c.fillStyle = s; for (const d of dots) if (d[2] === t) { c.beginPath(); c.arc(d[0], d[1], r, 0, 7); c.fill(); } };
  c.lineCap = 'round'; const all = [...seg[1], ...seg[2], ...door];
  if (mode === 'mini') { S(all, .55, '#ffffffc0'); return; }
  if (mode === 'inside') { S(all, .84, '#dfe3e5'); D(1, .42, '#dfe3e5'); D(2, .42, '#dfe3e5'); S(all, .74, '#f7f8f8'); D(1, .37, '#f7f8f8'); S(seg[2], .74, '#dfe8f8'); D(2, .37, '#dfe8f8'); S(seg[2], .06, '#8fa5d8', [.12, .16]); return; }
  S(all, .74, SOFT); D(1, .37, SOFT); S(seg[2], .98, SOFT); D(2, .49, SOFT); S([...seg[1], ...door], .64, '#fbfbfb'); D(1, .32, '#fbfbfb'); S(seg[2], .88, '#fbfbfb'); D(2, .44, '#fbfbfb'); S(seg[2], .42, '#e4e7ea'); D(2, .21, '#e4e7ea');
}
export function figure(c: C2, ty: Citizen, x: number, y: number, r: number) {
  c.beginPath(); if (ty === 'circulo') c.arc(x, y, r, 0, 7); else if (ty === 'cuadrado') c.rect(x - r * .88, y - r * .88, r * 1.76, r * 1.76);
  else if (ty === 'triangulo') { c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.05, y + r * .75); c.lineTo(x - r * 1.05, y + r * .75); }
  else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .55 : r * 1.25; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath();
}
export const color = (v: RGB, lens: number) => `rgb(${v.map((n, k) => lens < 0 || lens === k ? Math.round(n * 2.55) : 0)})`;
export function vehicle(c: C2, a: Agent & { mode: string; pax: unknown[] }) {
  const an = a.st === 'lane' ? a.d * Math.PI / 2 : Math.atan2(a.b[1] - a.a[1], a.b[0] - a.a[0]), l = a.mode === 'bus' ? .42 : .28; c.save(); c.translate(a.x, a.y); c.rotate(an); c.fillStyle = INK; c.beginPath(); c.roundRect(-l / 2, -.09, l, .18, .05); c.fill();
  if (a.mode === 'bus') { c.fillStyle = '#fff'; c.fillRect(-l / 2 + .04, -.03, (l - .08) * a.pax.length / 8, .06); } c.restore();
}
export function icon(cv: HTMLCanvasElement, t: string, lib: Library, bp?: string) {
  const c = cv.getContext('2d')!, d = ELEMENTS[t] || TRANSPORT[t] || KINDS[t]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); const e = !!ELEMENTS[t], m = e ? d.w : Math.max(3, d.w), s = Math.min(cv.width * .94 / m, cv.height * .94 / Math.max(d.h, e ? 1.15 : 2)); c.setTransform(s, 0, 0, s, cv.width / 2 - d.w * s / 2, cv.height / 2 - d.h * s / 2); piece(c, { id: 0, t, bp: bp || t, x: 0, y: 0, r: 0 }, lib, 2.4 / s);
}
export { K, unitOf };
