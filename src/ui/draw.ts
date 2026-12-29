// Dibujo en canvas. Recibe planos y gente; no conoce las reglas.
import { NEEDS, type Need } from '../data/needs.ts';
import { ELEMENTS, type Element } from '../data/elements.ts';
import { arrivals, branches, DIR, fork, grid, into, type Item, joined, LANE, type Library, type Plan, spec, step, turn, two } from '../core/plan.ts';
import type { Shape } from '../core/sim.ts';
export type C2 = CanvasRenderingContext2D;
const INK = '#25292d', EDGE = '#c4cbd0', ICON = '#a0a9af', ROUTE = '#bcc4ca', ARROW = '#a3acb3', TINT = ['#fdebe9', '#e9f6ea', '#e9effd'], GREY = '#f2f4f5', SOLID = '#f7f4ec';
/** Color del elemento: el de lo que más aporta. */
export function tint(e: Element) { const s = [0, 0, 0]; for (const [k, v] of Object.entries({ ...e.aura, ...e.eff })) if (v! > 0) s[NEEDS[k as Need].c] += v!; const m = Math.max(...s); return m ? TINT[s.indexOf(m)] : e.solid ? SOLID : e.give ? '#fcf5df' : GREY; }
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
  else if (f === 'plane') { const m = h / 2; c.beginPath(); c.moveTo(w * .94, m); c.quadraticCurveTo(w * .86, m - .2, w * .7, m - .2); c.lineTo(w * .56, m - .2); c.lineTo(w * .36, h * .1); c.lineTo(w * .28, h * .1); c.lineTo(w * .38, m - .2); c.lineTo(w * .16, m - .2); c.lineTo(w * .1, h * .3); c.lineTo(w * .05, h * .3); c.lineTo(w * .08, m); c.lineTo(w * .05, h * .7); c.lineTo(w * .1, h * .7); c.lineTo(w * .16, m + .2); c.lineTo(w * .38, m + .2); c.lineTo(w * .28, h * .9); c.lineTo(w * .36, h * .9); c.lineTo(w * .56, m + .2); c.lineTo(w * .7, m + .2); c.quadraticCurveTo(w * .86, m + .2, w * .94, m); c.closePath(); c.stroke(); }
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
/** Puerta de una pieza: hueca al entrar, llena al salir. */
export function port(c: C2, x: number, y: number, d: number, out: boolean, z: number, lw: number, col = '') { const [u, v] = DIR[d]; c.beginPath(); c.moveTo(x + u * z, y + v * z); c.lineTo(x - u * z * .7 - v * z * .9, y - v * z * .7 + u * z * .9); c.lineTo(x - u * z * .7 + v * z * .9, y - v * z * .7 - u * z * .9); c.closePath(); c.fillStyle = col || (out ? ARROW : '#fff'); c.strokeStyle = col || ARROW; c.lineWidth = lw; c.fill(); c.stroke(); }
/** Dónde van las dos flechas de una pieza, y entre qué baldosa y sentido está cada conexión. */
export function ports(it: Item, lib: Library) {
  const s = spec(it, lib); if (!s.in || !s.out) return []; const i = (s.inD + it.r) % 4, o = (s.outD + it.r) % 4, one = s.in.join() === s.out.join() && (i + 2) % 4 === o, k = one ? LANE : 0, z = one ? .075 : .09;
  return ([[s.in, i, -1, false], [s.out, o, 1, true]] as const).map(([t, d, e, out]) => { const [x, y] = turn(it, s, t as [number, number]), [u, v] = DIR[d]; return { x: x + .5 + u * .42 * e - v * k, y: y + .5 + v * .42 * e + u * k, d, out, z, cx: x, cy: y }; });
}
export function piece(c: C2, it: Item, lib: Library, lw: number, o: { bad?: boolean; lift?: boolean } = {}) {
  const s = spec(it, lib); c.save(); place(c, it, s.w, s.h); if (it.f) { c.translate(s.w, 0); c.scale(-1, 1); } c.lineCap = 'round'; c.lineJoin = 'round'; if (o.lift) { c.shadowColor = '#25292d33'; c.shadowBlur = 12; c.shadowOffsetY = 3; }
  c.fillStyle = o.bad ? '#f9d5d2' : s.el ? tint(s.el) : '#fff'; c.beginPath(); c.roundRect(.07, .07, s.w - .14, s.h - .14, .18); c.fill(); c.shadowColor = 'transparent'; c.lineWidth = lw; c.strokeStyle = s.el ? EDGE : '#8b949b'; c.stroke();
  if (s.el) { c.lineWidth = lw; c.strokeStyle = ICON; c.save(); c.translate(s.w * .09, s.h * .09); c.scale(.82, .82); furniture(c, s.el.icon, s.w, s.h); c.restore(); }
  else { c.save(); c.clip(); c.globalAlpha = .75; c.drawImage(mini(s.plan!, lib), .16, .16, s.w - .32, s.h - .32); c.restore(); }
  c.restore();
  for (const q of ports(it, lib)) port(c, q.x, q.y, q.d, q.out, q.z, lw);
}
/** Rutas: líneas finas en ángulo recto; doble donde se va y se vuelve, cada sentido por su derecha. */
export function lines(c: C2, p: Plan, lib: Library, lw: number, small = false) {
  const g = grid(p, lib), heads: [number, number, number][] = [], forks: [number, number][] = [], door = p.type !== 'barrio', J = door && joined(p);
  c.lineCap = 'round'; c.lineJoin = 'miter'; c.lineWidth = small ? .1 : Math.max(.03, lw * 1.15); c.strokeStyle = ROUTE; c.beginPath();
  for (let q = 0; q < p.out.length; q++) {
    if (g[q]) continue; const x = q % p.W + .5, y = Math.floor(q / p.W) + .5, outs = branches(p, q).filter(o => p.out[q] & 1 << o || into(p, q)), ins = arrivals(p, q).filter(i => p.out[q] || q === p.exit && door || into(p, q)); if (!outs.length && !ins.length) continue;
    const pair = (s: number) => two(p, q, s) || J && q === p.in && s === (p.outD || 0) ? LANE : 0, sides = new Set([...outs, ...ins.map(i => (i + 2) % 4)]), one = outs.length === 1;
    for (const i of ins) for (const o of outs) {
      const back = o === (i + 2) % 4; if (back && !one) continue; const [a, b] = DIR[i], [u, v] = DIR[o], k = pair((i + 2) % 4), m = pair(o), X = x - a * .5 - b * k, Y = y - b * .5 + a * k, Z = x + u * .5 - v * m, T = y + v * .5 + u * m; c.moveTo(X, Y);
      // Siempre en ángulo recto: recto, esquina o cambio de carril en el centro de la baldosa
      if (back || i === o) { if (back || k !== m) { const e = back ? .5 + LANE : .5; c.lineTo(X + a * e, Y + b * e); c.lineTo(a ? X + a * e : Z, a ? T : Y + b * e); } } else c.lineTo(a ? Z : X, a ? Y : T);
      c.lineTo(Z, T); if (i === o && sides.size === 2 && k === m && (Math.floor(x) + Math.floor(y)) % 2 === 0) heads.push([(X + Z) / 2, (Y + T) / 2, o]);
    }
    if (!ins.length) for (const o of outs) { c.moveTo(x, y); c.lineTo(x + DIR[o][0] * .5, y + DIR[o][1] * .5); } if (!outs.length) for (const i of ins) { c.moveTo(x - DIR[i][0] * .5, y - DIR[i][1] * .5); c.lineTo(x, y); }
    if (sides.size > 2) for (const o of outs) { const m = pair(o), [u, v] = DIR[o]; heads.push([x + u * .42 - v * m, y + v * .42 + u * m, o]); } if (fork(p, q)) forks.push([x, y]);
  } c.stroke(); if (small) return;
  c.strokeStyle = ARROW; c.lineWidth = Math.max(.02, lw * .9); c.beginPath(); const z = .042; for (const [x, y, d] of heads) { const [u, v] = DIR[d]; c.moveTo(x - u * z - v * z, y - v * z + u * z); c.lineTo(x + u * z * .5, y + v * z * .5); c.lineTo(x - u * z + v * z, y - v * z - u * z); } c.stroke();
  for (const [x, y] of forks) { c.beginPath(); c.arc(x, y, LANE, 0, 7); c.fillStyle = '#fff'; c.strokeStyle = '#7d878f'; c.lineWidth = lw * 1.2; c.fill(); c.stroke(); }
}
/** Centro de las puertas del plano, por fuera del borde. */
export function doors(p: Plan): { x: number; y: number; d: number; out: boolean }[] {
  const at = (q: number, d: number, s: number, k: number) => { const [u, v] = DIR[d]; return { x: q % p.W + .5 + u * s * .74 - v * k, y: Math.floor(q / p.W) + .5 + v * s * .74 + u * k, d }; }, k = joined(p) ? LANE + .03 : 0; return [{ ...at(p.in, p.inD || 0, -1, k), out: false }, { ...at(p.exit, p.outD || 0, 1, k), out: true }];
}
export function plan(c: C2, p: Plan, lib: Library, lw: number, small = false, skip = 0) {
  if (small) { c.fillStyle = '#fff'; c.fillRect(0, 0, p.W, p.H); } lines(c, p, lib, lw, small); for (const it of p.items) if (it.id !== skip) piece(c, it, lib, lw);
  if (!small) for (const q of doors(p)) port(c, q.x, q.y, q.d, q.out, joined(p) ? .1 : .14, lw);
}
export function figure(c: C2, ty: Shape, x: number, y: number, r: number) {
  c.beginPath(); if (ty === 'circulo') c.arc(x, y, r, 0, 7); else if (ty === 'cuadrado') c.rect(x - r * .88, y - r * .88, r * 1.76, r * 1.76);
  else if (ty === 'triangulo') { c.moveTo(x, y - r * 1.15); c.lineTo(x + r * 1.05, y + r * .75); c.lineTo(x - r * 1.05, y + r * .75); }
  else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .55 : r * 1.25; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath();
}
export const color = (v: [number, number, number], lens: number) => `rgb(${v.map((n, k) => lens < 0 || lens === k ? Math.round(Math.min(100, n) * 2.55) : 0)})`;
export function icon(cv: HTMLCanvasElement, it: Item, lib: Library) { const c = cv.getContext('2d')!, s = spec(it, lib), z = Math.min(cv.width * .92 / Math.max(1.4, s.w), cv.height * .92 / Math.max(1.05, s.h)); c.setTransform(z, 0, 0, z, cv.width / 2 - s.w * z / 2, cv.height / 2 - s.h * z / 2); piece(c, { ...it, x: 0, y: 0, r: 0 }, lib, 2.4 / z); }
export { ELEMENTS };
