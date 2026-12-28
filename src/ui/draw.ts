// Dibujo en canvas. Recibe planos y gente; no conoce las reglas.
import { NEEDS, type Need } from '../data/needs.ts';
import { ELEMENTS, type Element } from '../data/elements.ts';
import { DIR, grid, size, spec, step, turn, type Item, type Library, type Plan } from '../core/plan.ts';
import type { Shape } from '../core/sim.ts';
export type C2 = CanvasRenderingContext2D;
const INK = '#25292d', LINE = '#e1e6e9', TINT = ['#fbdedb', '#dbf1dd', '#dde6fb'], GREY = '#eceef0', SOLID = '#f6f1e4';
/** Color del elemento: el de lo que más aporta. */
export function tint(e: Element) { const s = [0, 0, 0]; for (const [k, v] of Object.entries({ ...e.aura, ...e.eff })) if (v! > 0) s[NEEDS[k as Need].c] += v!; const m = Math.max(...s); return m ? TINT[s.indexOf(m)] : e.solid ? SOLID : e.give ? '#fbf0d2' : GREY; }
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
  else if (f === 'bunk') { R(.16, .14, w - .32, h - .3, .1); L(.16, h / 2, w - .16, h / 2); R(.27, .22, .46, .2, .06); L(.26, h - .16, .26, h - .04); L(.74, h - .16, .74, h - .04); }
  else if (f === 'mirror') { c.moveTo(m + .24, .4); c.ellipse(m, .4, .24, .3, 0, 0, 7); L(m, .7, m, .86); L(m - .18, .86, m + .18, .86); }
  else if (f === 'lamp') { L(m, .4, m, .86); L(m - .14, .86, m + .14, .86); c.moveTo(m - .26, .42); c.lineTo(m - .14, .14); c.lineTo(m + .14, .14); c.lineTo(m + .26, .42); c.closePath(); }
  else if (f === 'post') { R(m - .13, .16, .26, .66, .1); L(m - .24, .84, m + .24, .84); O(m, .32, .05); }
  else if (f === 'urinal') { R(.3, .14, .4, .56, .16); O(.5, .5, .06); }
  else if (f === 'oven' || f === 'washer') { R(.16, .12, w - .32, .72, .07); L(.16, .3, w - .16, .3); if (f === 'oven') R(.28, .4, w - .56, .32, .04); else for (let k = 0; k < w; k++) O(k + .5, .57, .18); }
  else if (f === 'machine') { R(.18, .12, w - .36, .72, .06); R(.28, .22, w - .56, .26, .03); O(w - .32, .66, .05); L(.3, .66, .52, .66); }
  else if (f === 'counter') { R(.1, .3, w - .2, .4, .05); L(.1, .42, w - .1, .42); }
  else if (f === 'round') { O(m, h / 2, Math.min(w, h) * .36); O(m, h / 2, Math.min(w, h) * .2); }
  else if (f === 'stool') { O(m, .48, .24); O(m, .48, .12); }
  else if (f === 'arcade') { R(.22, .1, w - .44, .76, .06); R(.3, .18, w - .6, .28, .03); O(.38, .62, .05); O(.6, .62, .05); }
  else if (f === 'fire') { R(.12, .14, w - .24, .7, .06); c.moveTo(m, .28); c.quadraticCurveTo(m + .24, .52, m, .74); c.quadraticCurveTo(m - .24, .52, m, .28); }
  else if (f === 'piano') { R(.1, .18, w - .2, .6, .06); L(.1, .54, w - .1, .54); for (let x = .26; x < w - .14; x += .16) L(x, .54, x, .78); }
  else if (f === 'tank') { R(.14, .24, .72, .54, .05); c.moveTo(.32, .5); c.quadraticCurveTo(.5, .34, .62, .5); c.quadraticCurveTo(.5, .66, .32, .5); L(.62, .5, .72, .4); L(.62, .5, .72, .6); }
  else if (f === 'board') { R(.12, .14, w - .24, .52, .03); L(w * .3, .66, w * .24, .88); L(w * .7, .66, w * .76, .88); }
  else if (f === 'rack') { L(.16, .16, .16, h - .14); L(w - .16, .16, w - .16, h - .14); for (let y = .28; y < h - .1; y += .22) L(.16, y, w - .16, y); }
  else if (f === 'pool' || f === 'grass') { R(.1, .1, w - .2, h - .2, f === 'pool' ? .3 : .06); for (let y = .36; y < h - .2; y += .34) for (let x = .3; x < w - .35; x += .5) if (f === 'pool') { c.moveTo(x, y); c.quadraticCurveTo(x + .1, y - .12, x + .2, y); c.quadraticCurveTo(x + .3, y + .12, x + .4, y); } else { L(x, y, x + .06, y - .14); L(x + .12, y, x + .16, y - .14); } }
  else if (f === 'swing') { L(.14, .84, .3, .14); L(.3, .14, .7, .14); L(.7, .14, .86, .84); L(.42, .14, .42, .6); L(.58, .14, .58, .6); L(.36, .6, .64, .6); }
  else if (f === 'slide') { L(.24, .16, .24, h - .2); L(.42, .16, .42, .8); c.moveTo(.42, .16); c.quadraticCurveTo(.5, h - .3, .84, h - .2); }
  else if (f === 'tread') { R(.24, .12, w - .48, h - .26, .08); L(.24, .34, w - .24, .34); for (let y = .56; y < h - .2; y += .2) L(.34, y, w - .34, y); }
  else if (f === 'bike') { O(.28, .62, .18); O(w - .28, .62, .18); L(.28, .62, m, .34); L(m, .34, w - .28, .62); L(m, .34, m, .2); L(m - .1, .2, m + .1, .2); }
  else if (f === 'mat') { R(.16, .14, w - .32, h - .3, .06); R(.24, .22, w - .48, h - .46, .04); }
  else if (f === 'court') { R(.1, .1, w - .2, h - .2, .03); L(m, .1, m, h - .1); O(m, h / 2, .24); }
  else if (f === 'dentist') { R(.34, .14, .32, .5, .1); L(.24, .5, .24, .66); L(.76, .5, .76, .66); L(.5, .64, .5, .82); L(.32, .84, .68, .84); }
  else if (f === 'scanner') { O(m, h / 2, Math.min(w, h) * .38); O(m, h / 2, Math.min(w, h) * .2); R(m - .14, h / 2, .28, h / 2 - .1, .04); }
  else if (f === 'truck') { R(.1, .22, w * .6, .42, .04); R(.12 + w * .6, .34, w * .4 - .24, .3, .05); O(w * .28, .72, .09); O(w * .78, .72, .09); }
  else if (f === 'gate') { L(.18, .14, .18, h - .12); L(w - .18, .14, w - .18, h - .12); L(.18, .14, w - .18, .14); L(.18, .3, w - .18, .3); }
  else if (f === 'wheel') { const y = h / 2, R0 = Math.min(w, h) * .4; O(m, y, R0); O(m, y, .1); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; L(m, y, m + Math.cos(a) * R0, y + Math.sin(a) * R0); } }
  else if (f === 'coaster') { c.moveTo(.1, h - .3); c.bezierCurveTo(w * .25, -h * .3, w * .35, h * 1.3, w * .55, h * .4); c.bezierCurveTo(w * .7, 0, w * .8, h * .9, w - .1, h * .5); for (let x = .4; x < w; x += .5) L(x, h - .16, x, h * .6); }
  else if (f === 'platform') { L(.08, .3, w - .08, .3); L(.08, .42, w - .08, .42); for (let x = .2; x < w; x += .2) L(x, .22, x, .5); }
  else { O(m, h > 1 ? h / 2 : .42, .3 * Math.min(w, h)); O(m, h > 1 ? h / 2 : .42, .1); L(m - .24, h - .16, m + .24, h - .16); }
  c.stroke();
}

export function place(c: C2, it: Item, w: number, h: number) { c.translate(it.x, it.y); if (it.r === 1) { c.translate(h, 0); c.rotate(Math.PI / 2); } else if (it.r === 2) { c.translate(w, h); c.rotate(Math.PI); } else if (it.r === 3) { c.translate(0, w); c.rotate(-Math.PI / 2); } }
const minis = new Map<string, HTMLCanvasElement>(); export const forget = () => minis.clear();
function mini(p: Plan, lib: Library) { let m = minis.get(p.id); if (m) return m; m = document.createElement('canvas'); const z = 26, c = m.getContext('2d')!; m.width = p.W * z; m.height = p.H * z; minis.set(p.id, m); c.scale(z, z); plan(c, p, lib, .05, true); return m; }
export function piece(c: C2, it: Item, lib: Library, lw: number, o: { bad?: boolean; icon?: boolean } = {}) {
  const s = spec(it, lib); c.save(); place(c, it, s.w, s.h); c.lineCap = 'round'; c.lineJoin = 'round';
  if (s.el) { if (!o.icon) { c.fillStyle = o.bad ? '#f6c9c6' : tint(s.el); c.beginPath(); c.roundRect(.04, .04, s.w - .08, s.h - .08, .16); c.fill(); c.lineWidth = lw; c.strokeStyle = s.solid ? '#a59a7c' : '#8b949b'; c.stroke(); } c.lineWidth = lw * 1.1; c.strokeStyle = '#5a636a'; furniture(c, s.el.icon, s.w, s.h); }
  else { c.fillStyle = o.bad ? '#f6c9c6' : '#fff'; c.beginPath(); c.roundRect(.04, .04, s.w - .08, s.h - .08, .22); c.fill(); c.save(); c.clip(); c.globalAlpha = .62; c.drawImage(mini(s.plan!, lib), .06, .06, s.w - .12, s.h - .12); c.restore(); c.globalAlpha = 1; c.lineWidth = lw * 2.4; c.strokeStyle = INK; c.stroke(); }
  c.restore();
}
/** Flecha de sentido en el borde entre dos baldosas. */
function chevron(c: C2, x: number, y: number, d: number, z: number) { const [u, v] = DIR[d]; c.moveTo(x - u * z - v * z, y - v * z - u * z); c.lineTo(x + u * z * .6, y + v * z * .6); c.lineTo(x - u * z + v * z, y - v * z + u * z); }
export function lines(c: C2, p: Plan, lib: Library, lw: number, mini = false) {
  const g = grid(p, lib), at = (q: number): [number, number] => [q % p.W + .5, Math.floor(q / p.W) + .5], seg: [number, number, number][] = [];
  for (let q = 0; q < p.out.length; q++) for (let d = 0; d < 4; d++) if (p.out[q] & 1 << d) { const b = step(p, q, d); if (b >= 0) seg.push([q, b, d]); }
  c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = .56; c.strokeStyle = mini ? '#d3dadf' : LINE; c.beginPath(); for (const [a, b] of seg) { const A = at(a), B = at(b); c.moveTo(...A); c.lineTo(...B); } c.stroke(); if (mini) return;
  const T = (list: typeof seg) => { c.beginPath(); for (const [a, , d] of list) { const A = at(a); chevron(c, A[0] + DIR[d][0] * .5, A[1] + DIR[d][1] * .5, d, .1); } c.stroke(); }; c.lineWidth = Math.max(.045, lw * 1.5); c.strokeStyle = '#7d878f'; T(seg);
  for (let q = 0; q < p.out.length; q++) { const n = [0, 1, 2, 3].filter(d => p.out[q] & 1 << d).length; if (n > 1 && !g[q]?.s.plan) { const [x, y] = at(q); c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = lw * 1.8; c.beginPath(); c.rect(-.15, -.15, .3, .3); c.fill(); c.stroke(); c.restore(); } }
}
export function gates(c: C2, p: Plan, lib: Library, lw: number) {
  const tri = (x: number, y: number, d: number, fill: string) => { c.beginPath(); chevron(c, x, y, d, .2); c.closePath(); c.fillStyle = fill; c.strokeStyle = '#4c555c'; c.lineWidth = lw * 1.4; c.fill(); c.stroke(); };
  if (p.type !== 'barrio') { const y = (q: number) => Math.floor(q / p.W) + .5; tri(p.in % p.W - .3, y(p.in), 0, '#fff'); tri(p.exit % p.W + 1.35, y(p.exit), 0, '#4c555c'); }
  for (const it of p.items) if (it.sys) { const s = spec(it, lib), D = (l: number) => (l + it.r) % 4, a = turn(it, s, s.in!), b = turn(it, s, s.out!); tri(a[0] + .5 - DIR[D(0)][0] * .4, a[1] + .5 - DIR[D(0)][1] * .4, D(0), '#fff'); tri(b[0] + .5 + DIR[D(0)][0] * .4, b[1] + .5 + DIR[D(0)][1] * .4, D(0), '#4c555c'); }
}
export function plan(c: C2, p: Plan, lib: Library, lw: number, small = false, skip = 0) {
  if (small) { c.fillStyle = '#fbfbfb'; c.fillRect(0, 0, p.W, p.H); }
  // Primero la base de cada pieza, luego la línea y encima el dibujo: así se ve que se pasa por ella
  for (const it of p.items) if (it.id !== skip && it.t) piece(c, it, lib, lw); lines(c, p, lib, lw, small); for (const it of p.items) if (it.id !== skip) piece(c, it, lib, lw, { icon: !!it.t }); if (!small) gates(c, p, lib, lw);
}
export function figure(c: C2, ty: Shape, x: number, y: number, r: number) {
  c.beginPath(); if (ty === 'circulo') c.arc(x, y, r, 0, 7); else if (ty === 'cuadrado') c.rect(x - r * .88, y - r * .88, r * 1.76, r * 1.76);
  else if (ty === 'triangulo') { c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.05, y + r * .75); c.lineTo(x - r * 1.05, y + r * .75); }
  else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .55 : r * 1.25; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath();
}
export const color = (v: [number, number, number], lens: number) => `rgb(${v.map((n, k) => lens < 0 || lens === k ? Math.round(Math.min(100, n) * 2.55) : 0)})`;
export function icon(cv: HTMLCanvasElement, it: Item, lib: Library) { const c = cv.getContext('2d')!, s = spec(it, lib), z = Math.min(cv.width * .92 / Math.max(1.4, s.w), cv.height * .92 / Math.max(1.05, s.h)); c.setTransform(z, 0, 0, z, cv.width / 2 - s.w * z / 2, cv.height / 2 - s.h * z / 2); piece(c, { ...it, x: 0, y: 0, r: 0 }, lib, 2.4 / z); }
export { ELEMENTS };
