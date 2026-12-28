import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS } from '../src/data/campaign.ts';
import { ELEMENTS, MERGED, TOKENS, tune } from '../src/data/elements.ts';
import { BASE, draw } from '../src/data/base.ts';
import { area, clean, cost, fits, grid, group, link, snap, upgrade, type Library, type Plan } from '../src/core/plan.ts';
import { DAY, Sim, measure, refresh, target } from '../src/core/sim.ts';
import { SOLUTIONS } from './solutions.ts';

const base: Library = {}; for (const f of BASE) { const p = f(base); base[p.id] = p; measure(p, base); }
const lib = () => structuredClone(base), run = (s: Sim, min: number, each?: () => void) => { for (let i = 0; i < min * 10; i++) { s.step(.1); each?.(); } };
const line = (items: Parameters<typeof draw>[5], lines: string[], l: Library, W = 10, type: Plan['type'] = 'servicio') => draw('p', 'p', type, W, 7, items, lines, l);

test('el catálogo tiene cientos de elementos coherentes', () => {
  const l = Object.values(ELEMENTS); assert.ok(l.length > 300, String(l.length)); for (const e of l) { assert.ok(e.w > 0 && e.h > 0 && e.t >= 0 && e.cost > 0, e.id); for (const t of [e.req, e.give]) if (t) assert.ok(TOKENS[t], `${e.id}: ${t}`); }
  const gives = new Set(l.map(e => e.give)); for (const e of l) if (e.req) assert.ok(gives.has(e.req), `nadie entrega ${e.req}`);
});
test('los sistemas de serie funcionan', () => { for (const p of Object.values(base)) { assert.equal(p.why, '', p.id); assert.ok(p.prof!.rounds >= target(p), p.id); assert.ok(p.prof!.cap > 0, p.id); } });
test('nunca hay dos personas en la misma baldosa ni en dirección contraria', () => {
  for (const id of ['cafeteria', 'comedor', 'casa', 'barrio']) { const p = base[id], s = new Sim(p, base); run(s, 1500, () => { const seen = new Set<number>(); for (const q of s.people) { if (q.st === 'fuera' || q.st === 'dentro') continue; const c = q.st === 'anda' ? q.to : q.c; assert.ok(!seen.has(c), `${id}: dos en ${c}`); seen.add(c); if (q.st === 'anda') assert.ok(s.adj[q.c].includes(q.to), 'solo hacia delante'); } }); }
});
test('una línea es de un solo sentido', () => {
  const l = lib(), p = line([], ['0,3 9r'], l), g = grid(p, l); link(p, 33, 2, g); assert.equal(p.out[33] & 1 << 2, 1 << 2); assert.equal(p.out[32] & 1, 0, 'el tramo contrario desaparece');
});
test('los muebles no se pisan y los elementos no se solapan', () => {
  const l = lib(), p = line([['mesa', 4, 2]], ['0,3 9r'], l); assert.ok(!fits(p, { id: 9, t: 'mesa', x: 0, y: 3, r: 0 }, l), 'no en la entrada'); assert.ok(!fits(p, { id: 9, t: 'silla', x: 4, y: 2, r: 0 }, l)); assert.ok(fits(p, { id: 9, t: 'silla', x: 4, y: 3, r: 0 }, l)); p.items.push({ id: 10, t: 'cama-individual', x: 6, y: 3, r: 0 }); clean(p, l); assert.equal(p.out[35], 0, 'la línea se corta ante un mueble');
});
test('a una pieza se entra por su entrada y se sale por su salida', () => {
  const l = lib(), p = line([], ['0,3 9r'], l); p.items.push({ id: 1, t: 'inodoro', x: 4, y: 3, r: 0 }); clean(p, l); assert.equal(p.out[33], 1); assert.equal(p.out[34], 1); p.items[0].r = 1; clean(p, l); assert.equal(p.out[33], 0, 'girada, la línea ya no entra'); assert.equal(p.out[34], 0);
  const g = grid(p, l); assert.ok(!link(p, 44, 3, g), 'no se entra por la salida'); assert.ok(link(p, 24, 1, g)); assert.ok(link(p, 34, 1, g));
});
test('dos piezas alineadas se conectan solas', () => { const l = lib(), p = line([], ['0,3 r'], l); p.out.fill(0); const a = { id: 1, t: 'nevera', x: 4, y: 3, r: 0 }, b = { id: 2, t: 'microondas', x: 5, y: 3, r: 0 }; p.items.push(a); snap(p, a, l); p.items.push(b); snap(p, b, l); assert.equal(p.out[34], 1); });
test('el árbol de decisión manda sobre la necesidad', () => {
  const l = lib(), p = line([['inodoro', 5, 2], ['fuente-de-agua', 5, 4]], ['0,3 9r', '3,3 u5rd', '3,3 d5ru'], l), via = (rules?: Plan['rules']) => { p.rules = rules; const s = new Sim(p, l); let up = 0, down = 0; run(s, 300, () => { for (const q of s.people) if (q.st === 'anda' && q.c === 33 && q.q < .3) { if (q.to === 23) up++; if (q.to === 43) down++; } }); return [up, down]; };
  const free = via(); assert.ok(free[0] > 0 && free[1] > 0); const all = via({ 33: { 1: 'hora:noche', 3: 'resto' } }); assert.ok(all[0] > 0 && all[1] === 0, `${all}`); const thirst = via({ 33: { 1: 'falta:sed', 0: 'resto' } }); assert.ok(thirst[1] > 0 && thirst[0] === 0, `${thirst}`);
});
test('una sola plaza en la línea detiene a todos; en paralelo fluye', () => {
  const l = lib(), a = line([['banco-de-jardin', 3, 2]], ['0,3 9r'], l); a.items[0] = { id: 1, t: 'sillon', x: 4, y: 3, r: 0 }; const b = line([['sillon', 4, 2], ['sillon', 5, 2], ['sillon', 6, 2]], ['0,3 9r', '4,3 2u4r2d', '5,3 2u', '6,3 2u'], l); measure(a, l); measure(b, l); assert.ok(b.prof!.perHour > a.prof!.perHour * 1.8, `${a.prof!.perHour} frente a ${b.prof!.perHour}`);
});
test('para comer hace falta la cadena entera y una mesa', () => {
  const l = lib(), all: Parameters<typeof draw>[5] = [['nevera', 2, 3], ['microondas', 3, 3], ['mesa', 5, 2], ['silla', 5, 3]], eats = (x: typeof all) => { const p = line(x, ['0,3 9r'], l); measure(p, l); return !!p.prof?.offers.comida; };
  assert.ok(eats(all)); assert.ok(!eats(all.filter(i => i[0] !== 'mesa')), 'sin mesa no'); assert.ok(line(all, ['0,3 9r'], l)); const p = line(all.slice(2), ['0,3 9r'], l); measure(p, l); assert.equal(p.prof!.req, 'plato', 'sin cocina, hay que traer el plato'); const q = line(all.slice(0, 2), ['0,3 9r'], l); measure(q, l); assert.equal(q.prof!.give, 'plato', 'una cocina sola entrega platos');
});
test('en la intersección se decide por necesidad', () => {
  const l = lib(), p = line([['inodoro', 4, 2], ['fuente-de-agua', 4, 4]], ['0,3 9r', '3,3 u3rd', '3,3 d3ru'], l), s = new Sim(p, l); let ok = 0, bad = 0; run(s, 600, () => { for (const q of s.people) if (q.st === 'usa' && q.k > q.T - .15) { const k = q.at!.el!.id === 'inodoro' ? 'bano' : 'sed'; if (q.n[k] < 75) ok++; else bad++; } }); assert.ok(ok > 50 && bad < ok * .06, `${ok} / ${bad}`);
});
test('unir conserva lo que hace el grupo y lo convierte en una pieza', () => {
  const l = lib(), p = line([['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['lavabo', 4, 3], ['sillon', 7, 3]], ['0,3 9r'], l), g = group(p, l, [2, 2, 4, 3], 's', 'Aseo'); assert.ok(typeof g !== 'string'); if (typeof g === 'string') return; l.s = g.sys; measure(g.sys, l); assert.ok(g.sys.prof!.offers.bano && g.sys.prof!.offers.higiene); assert.equal(g.next.items.length, 2); measure(p, l); measure(g.next, l); assert.ok(g.next.prof!.offers.bano, 'el conjunto sigue cubriendo el baño'); assert.ok(Math.abs(g.next.prof!.perHour - p.prof!.perHour) < p.prof!.perHour * .5, `${p.prof!.perHour} frente a ${g.next.prof!.perHour}`);
  assert.equal(typeof group(p, l, [0, 3, 3, 3], 'x', 'x'), 'string', 'no puede incluir la entrada');
});
test('mejorar un sistema mejora lo que lo contiene', () => {
  const l = lib(); l.p = line([['bano', 3, 2]], ['0,3 3r', '7,3 2r'], l); measure(l.p, l); const a = l.p.prof!.perHour, w = l.bano.items.find(i => i.t === 'ducha')!; l.bano.items = l.bano.items.filter(i => i !== w); refresh('bano', l); assert.ok(l.p.prof!.perHour > a, `${a} -> ${l.p.prof!.perHour}`);
});
test('en casa se cena, se duerme y se sale a trabajar', () => { const s = new Sim(base.estudio, base, 1); run(s, DAY * .7); const d = s.people[0].log.map(e => e[1]).join('|'); assert.match(d, /Se levanta/); assert.match(d, /Sale/); });
test('cada elemento retiene a la persona el tiempo que necesita', () => {
  const s = new Sim(base.estudio, base, 1), T: Record<string, number[]> = {}; let was: string | null = null, t0 = 0; run(s, DAY * 2, () => { const p = s.people[0], now = p.st === 'usa' ? p.at!.el!.id : null; if (now !== was) { if (was) (T[was] ||= []).push(s.t - t0); was = now; t0 = s.t; } });
  const avg = (k: string) => T[k].reduce((a, b) => a + b, 0) / T[k].length; assert.ok(avg('inodoro') > 4 && avg('inodoro') < 6.5, `inodoro ${avg('inodoro')}`); for (const m of T['cama-individual']) assert.ok(m > 6.5 * 60 && m < 10.5 * 60, `cama ${m}`); assert.ok(avg('sillon') > 30, `sillón ${avg('sillon')}`);
  const wake = s.people[0].log[0]; assert.equal(wake[1], 'Se levanta'); const h = wake[0] % DAY / 60; assert.ok(h > 6.2 && h < 6.9, `se levanta a las ${h}`);
});
test('el despertador cambia la hora de levantarse', () => { const l = lib(), p = structuredClone(l.estudio); p.wake = 5.5; const s = new Sim(p, l, 1); run(s, DAY * .7); const h = s.people[0].log[0][0] % DAY / 60; assert.ok(h < 5.9, String(h)); });
test('quien no tiene sueño no se acuesta ni toma la rama de la cama', () => {
  const l = lib(), q = line([['cama-individual', 5, 0]], ['0,3 9r', '3,3 2u5r2d'], l, 10, 'vivienda'), s = new Sim(q, l, 1); assert.deepEqual(s.missing, []); let bed = 0, naps = 0;
  run(s, DAY * 4, () => { const a = s.people[0]; if (a.c >= 0 && a.st !== 'fuera' && s.at[a.c]?.el && s.hour > 7 && s.hour < 20.4) { if (a.st === 'usa') naps++; else bed++; } }); assert.equal(bed, 0, 'no pasa por la cama'); assert.equal(naps, 0);
});
test('una regla «le falta sueño» le manda a la cama también de día', () => {
  const l = lib(), q = line([['cama-individual', 5, 0]], ['0,3 9r', '3,3 2u5r2d'], l, 10, 'vivienda'); q.rules = { 33: { 3: 'falta:sueno', 0: 'resto' } }; const s = new Sim(q, l, 1); s.people[0].n.sueno = 30; let T = 0; run(s, 120, () => { const a = s.people[0]; if (a.st === 'usa') T = a.T; }); assert.equal(T, 90, 'una siesta');
});
test('más tiempo de ducha da más higiene, cada vez menos por minuto', () => {
  const d = ELEMENTS.ducha, g = [4, 8, 15].map(m => tune(d, m).eff.higiene!); assert.ok(g[0] < g[1] && g[1] < g[2] && g[2] <= 100, String(g)); assert.ok(g[1] / 8 > g[2] / 15 && g[0] / 4 > g[1] / 8); assert.equal(tune(ELEMENTS['banco-de-trabajo'], 60).eff.ahorro, 19, 'el sueldo va por minuto');
  const l = lib(), a = line([['ducha', 4, 3, 0, 0, 3]], ['0,3 9r'], l), b = line([['ducha', 4, 3, 0, 0, 15]], ['0,3 9r'], l); measure(a, l); measure(b, l); assert.ok(a.prof!.perHour > b.prof!.perHour * 2); assert.ok(b.prof!.offers.higiene!.g > a.prof!.offers.higiene!.g + 20);
});
test('los planos antiguos cambian los elementos retirados', () => { const l = lib(), p = line([['ducha', 4, 3]], ['0,3 9r'], l); p.items[0].t = 'ducha-rapida'; assert.equal(upgrade(p), 1); assert.equal(p.items[0].t, 'ducha'); assert.equal(p.items[0].m, 4); for (const [k, [to]] of Object.entries(MERGED)) assert.ok(!ELEMENTS[k] && ELEMENTS[to]); });
test('en un barrio cada uno duerme en su casa', () => { const s = new Sim(base.barrio, base); run(s, 21 * 60); for (const p of s.people) assert.ok(p.st === 'dentro' && p.at!.it.id === p.home, `${p.name}: ${p.st}`); });
test('todos los encargos se pueden cumplir', () => {
  for (const t of TASKS) { let why = '', ok = false; for (let i = 0; i < 6 && !ok; i++) { const l = lib(), p = structuredClone(SOLUTIONS[t.id](l)); if (t.elements.length) for (const it of p.items) if (it.t) assert.ok(t.elements.includes(it.t), `${t.id}: ${it.t} no está permitido`); measure(p, l, t.people); const c = { plan: p, prof: p.prof, cost: cost(p, l), area: area(p, l) }, bad = t.goals.filter(g => !g.ok(c)).map(g => g.text); ok = !bad.length; why = `${bad.join('; ')} ${p.why}`; } assert.ok(ok, `${t.id}: ${why}`); }
});
