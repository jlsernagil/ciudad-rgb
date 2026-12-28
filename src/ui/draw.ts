// Dibujo en canvas. No conoce reglas del juego: recibe piezas, caminos y gente.
import type { Citizen, Item, Kind, Library, RGB } from '../core/types.ts';
import { K, KINDS, ROOMS, TRANSPORT } from '../data/catalog.ts';
import { doors, unitOf } from '../core/design.ts';
import type { Agent } from '../core/traffic.ts';
export type C2 = CanvasRenderingContext2D;
const LINE = '#8d959c', SOFT = '#b4babf', INK = '#25292d';

export function place(c: C2, it: Item, w: number, h: number) {
  c.translate(it.x, it.y); if (it.r === 1) { c.translate(h, 0); c.rotate(Math.PI / 2); } else if (it.r === 2) { c.translate(w, h); c.rotate(Math.PI); } else if (it.r === 3) { c.translate(0, w); c.rotate(-Math.PI / 2); }
}
function furniture(c: C2, f: string, x: number, y: number, ys: number) {
  const up = y < ys ? -1 : 1; c.beginPath();
  if (f === 'bed') { c.roundRect(x - .4, y - .28, .8, .56, .1); c.moveTo(x - .18, y - .28); c.lineTo(x - .18, y + .28); }
  else if (f === 'table') { c.roundRect(x - .28, y + up * .36 - .1, .56, .2, .06); c.moveTo(x + .2, y); c.arc(x, y, .2, 0, 7); }
  else if (f === 'bench') { c.rect(x - .4, y + up * .36 - .1, .8, .2); c.moveTo(x + .2, y); c.arc(x, y, .2, 0, 7); }
  else if (f === 'desk') { c.roundRect(x - .34, y + up * .36 - .1, .68, .2, .05); c.rect(x - .18, y - .18, .36, .36); }
  else if (f === 'chair') c.roundRect(x - .23, y - .23, .46, .46, .12);
  else if (f === 'plant') for (let i = -1; i < 2; i++) { c.moveTo(x - .42, y + i * .2); c.lineTo(x + .42, y + i * .2); }
  else { c.arc(x, y, .34, 0, 7); c.moveTo(x + .11, y); c.arc(x, y, .11, 0, 7); }
  c.stroke();
}
function arrow(c: C2, x: number, y: number, dx: number, dy: number, out: boolean, z = 1) {
  const s = out ? 1 : -1, ux = dx * s, uy = dy * s; c.beginPath(); c.moveTo(x + ux * .17 * z, y + uy * .17 * z); c.lineTo(x - (ux * .1 + uy * .18) * z, y + (-uy * .1 + ux * .18) * z); c.lineTo(x - (ux * .1 - uy * .18) * z, y - (uy * .1 + ux * .18) * z); c.closePath();
  c.fillStyle = out ? '#6d757c' : '#fff'; c.strokeStyle = '#6d757c'; c.fill(); c.stroke();
}
function room(c: C2, it: Item, lw: number, bad: boolean) {
  const d = ROOMS[it.t], ys = d.spine + .5; c.save(); place(c, it, d.w, d.h); c.lineWidth = lw; c.fillStyle = bad ? '#f6c9c6' : d.tint; c.strokeStyle = LINE; c.beginPath(); c.roundRect(.06, .06, d.w - .12, d.h - .12, .2); c.fill(); c.stroke();
  c.strokeStyle = '#a9afb5'; for (const s of d.seats) furniture(c, d.furn, s[0], s[1], ys);
  for (const [q, r, dx, dy, t] of d.ports) arrow(c, q + .5 + dx * .4, r + .5 + dy * .4, dx, dy, t === 'out'); c.restore();
}
// Miniaturas de edificios: se dibujan una vez y se reutilizan hasta que cambia su diseño
const minis = new Map<string, HTMLCanvasElement>(); export const forget = () => minis.clear();
function mini(bp: Library[string], lib: Library) {
  let m = minis.get(bp.id); if (m) return m; m = document.createElement('canvas'); const z = 18, c = m.getContext('2d')!; m.width = bp.W * z; m.height = bp.H * z; c.scale(z, z);
  c.fillStyle = KINDS[bp.kind].tint; c.beginPath(); c.roundRect(.25, .25, bp.W - .5, bp.H - .5, .9); c.fill(); c.lineWidth = .28; c.strokeStyle = LINE; c.stroke();
  paths(c, bp.path, bp.W, bp.H, 'mini'); for (const it of bp.items) piece(c, it, lib, .07); minis.set(bp.id, m); return m;
}
export function piece(c: C2, it: Item, lib: Library, lw: number, bad = false) {
  if (ROOMS[it.t]) return room(c, it, lw, bad); const T = TRANSPORT[it.t];
  if (T) {
    c.save(); place(c, it, T.w, T.h); c.lineWidth = lw * 1.4; c.fillStyle = bad ? '#f6c9c6' : '#fff'; c.strokeStyle = INK; c.beginPath(); c.roundRect(.08, .08, T.w - .16, T.h - .16, T.mode === 'taxi' ? .42 : .15); c.fill(); c.stroke();
    c.fillStyle = INK; c.font = `600 ${T.w > 1 ? 1 : .55}px Jost,sans-serif`; c.textAlign = 'center'; c.fillText(T.mode === 'bus' ? 'B' : T.mode === 'taxi' ? 'T' : 'M', T.w / 2, T.h / 2 + (T.w > 1 ? .36 : .2)); c.restore(); return;
  }
  const k = KINDS[it.t]; c.save(); place(c, it, k.w, k.h); c.drawImage(mini(lib[it.bp!], lib), 0, 0, k.w, k.h);
  if (bad) { c.globalAlpha = .5; c.fillStyle = '#e8502a'; c.fillRect(.1, .1, k.w - .2, k.h - .2); c.globalAlpha = 1; }
  c.lineWidth = lw; for (const [q, r, dx, dy, t] of k.ports) arrow(c, q + .5 + dx * .42, r + .5 + dy * .42, dx, dy, t === 'out', 1.1); c.restore();
}
export function doorsOf(c: C2, k: Kind, W: number, lw: number) { c.lineWidth = lw; for (const t of ['in', 'out'] as const) for (const d of doors(k, W, t)) { const x = d.cell % W + .5, y = Math.floor(d.cell / W) + .5; arrow(c, d.p[0] + (d.p[0] - x) * .7, d.p[1] + (d.p[1] - y) * .7, (d.p[0] - x) * 2, (d.p[1] - y) * 2, t === 'out', 2); } }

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
  const c = cv.getContext('2d')!, d = ROOMS[t] || TRANSPORT[t] || KINDS[t]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height); const m = Math.max(3, d.w), s = Math.min(cv.width * .94 / m, cv.height * .94 / Math.max(d.h, 2)); c.setTransform(s, 0, 0, s, cv.width / 2 - d.w * s / 2, cv.height / 2 - d.h * s / 2); piece(c, { id: 0, t, bp: bp || t, x: 0, y: 0, r: 0 }, lib, 2.4 / s);
}
export { K, unitOf };
