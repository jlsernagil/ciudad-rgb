import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS } from '../src/data/campaign.ts';
import { ELEMENTS, HOLD, MERGED, TOKENS, tune } from '../src/data/elements.ts';
import { BASE, draw } from '../src/data/base.ts';
import { area, arrivals, clean, cost, fits, follow, grid, homeward, tie, group, joined, link, snap, spec, step, turn, two, upgrade, ways, type Library, type Plan } from '../src/core/plan.ts';
import { AGENTS, DAY, Sim, measure, refresh, renew, target } from '../src/core/sim.ts';
import { SOLUTIONS } from './solutions.ts';

const base: Library = {}; for (const f of BASE) { const p = f(base); base[p.id] = p; measure(p, base); }
const lib = () => structuredClone(base), run = (s: Sim, min: number, each?: () => void) => { for (let i = 0; i < min * 10; i++) { s.step(.1); each?.(); } };
const line = (items: Parameters<typeof draw>[5], lines: string[], l: Library, W = 10, type: Plan['type'] = 'servicio') => draw('p', 'p', type, W, 7, items, lines, l);

test('el catálogo tiene cientos de elementos coherentes', () => {
  const l = Object.values(ELEMENTS); assert.ok(l.length > 300, String(l.length)); for (const e of l) { assert.ok(e.w > 0 && e.h > 0 && e.t >= 0 && e.cost > 0, e.id); for (const t of [e.req, e.give]) if (t) assert.ok(TOKENS[t], `${e.id}: ${t}`); }
  const gives = new Set(l.map(e => e.give)); for (const e of l) if (e.req) assert.ok(gives.has(e.req), `nadie entrega ${e.req}`);
});
test('los sistemas de serie funcionan', () => { for (const p of Object.values(base)) { assert.equal(p.why, '', p.id); assert.ok(p.prof!.rounds >= target(p), p.id); assert.ok(p.prof!.cap > 0, p.id); } });
const alone = (s: Sim, id: string) => { const seen = new Set<number>(); for (const q of s.people) { if (q.st === 'fuera' || q.st === 'dentro') continue; const c = s.slot(q.st === 'anda' ? q.ts : q.s); assert.ok(!seen.has(c), `${id}: dos en ${c >> 2}`); seen.add(c); if (q.st === 'anda') assert.ok(s.adj[q.s].includes(q.ts), 'solo hacia delante'); } };
test('nunca hay dos personas en la misma plaza ni en dirección contraria', () => { for (const id of ['cafeteria', 'comedor', 'casa', 'barrio']) { const s = new Sim(base[id], base); run(s, 1500, () => alone(s, id)); } });
test('dibujar en sentido contrario hace la línea doble', () => {
  const l = lib(), p = line([], ['0,3 9r'], l), g = grid(p, l); assert.ok(!two(p, 32, 0)); link(p, 33, 2, g); assert.ok(two(p, 32, 0) && two(p, 33, 2) && p.out[32] & 1);
});
test('una intersección admite cualquier combinación de entradas y salidas', () => {
  const l = lib(), p = line([], [], l), g = grid(p, l), C = 34, side = (d: number) => step(p, C, d);
  for (let i = 1; i < 16; i++) for (let o = 1; o < 16; o++) { p.out.fill(0); for (let d = 0; d < 4; d++) { if (i & 1 << d) assert.ok(link(p, side(d), (d + 2) % 4, g)); if (o & 1 << d) assert.ok(link(p, C, d, g)); } const a = arrivals(p, C); assert.equal(a.length, [0, 1, 2, 3].filter(d => i & 1 << d).length); assert.equal(p.out[C], o); for (const d of a) { const w = ways(p, C, d); assert.ok(w.length, `${i}/${o}`); if (o & ~(1 << (d + 2) % 4)) assert.ok(!w.includes((d + 2) % 4), 'no se da la vuelta si puede seguir'); } }
});
test('por una línea doble se cruzan sin estorbarse y en el cruce nadie se queda atascado', () => {
  const l = lib(), p = draw('p', 'p', 'servicio', 9, 9, [['fuente-de-agua', 4, 0], ['inodoro', 4, 8], ['columpio', 8, 4, 1]], ['0,4 7r', '7,4 7l', '4,4 3u', '4,1 3d', '4,4 3d', '4,7 3u', '4,1 l', '3,1 u2r', '5,0 dl', '4,7 l', '3,7 d2r', '5,8 ul', '7,4 u', '7,3 r', '8,3 2d', '8,5 lu'], l, [0, 4]), s = new Sim(p, l); assert.deepEqual(s.missing, []); let meet = 0;
  run(s, 1500, () => { alone(s, 'cruce'); const at = new Set(s.people.filter(q => q.st !== 'fuera').map(q => q.s)); for (const c of at) if (at.has((c >> 2) * 4 + (c % 4 + 2) % 4)) meet++; }); assert.ok(meet > 50, `se cruzan: ${meet}`); const a = s.rounds; run(s, 600, () => {}); assert.ok(s.rounds > a + 5, `sigue fluyendo: ${a} -> ${s.rounds}`); for (const n of s.nodes) assert.ok(n.uses > 20, `${n.name}: ${n.uses}`);
});
test('se entra y se sale por la misma puerta, esté en el lado que esté', () => {
  const l = lib(), a = draw('p', 'p', 'vivienda', 9, 7, [['inodoro', 2, 1], ['cama-individual', 5, 0]], ['0,3 r2u7r4d7l2u', '1,3 l'], l, [0, 3]); measure(a, l); assert.ok(joined(a) && a.prof, a.why); const b = structuredClone(a); b.out[27] = 0; b.out[28] &= ~4; b.in = b.exit = 49; b.inD = 3; b.outD = 1; const g = grid(b, l); b.out[49] |= 0; b.out[40] |= 0; b.in = b.exit = 58; link(b, 58, 3, g); link(b, 49, 1, g); measure(b, l); assert.ok(b.prof, `por abajo: ${b.why}`); assert.ok(!fits(a, { id: 9, t: 'mesa', x: 0, y: 3, r: 0 }, l));
});
test('un edificio de una sola puerta se conecta con línea doble al ponerlo junto a la calle', () => {
  const l = lib(), p = line([], ['0,3 9r'], l, 12, 'barrio'), it = { id: 7, sys: 'estudio', x: 4, y: 4, r: 1 }; const s = spec(it, l), [x, y] = turn(it, s, s.in!); it.x += 6 - x; it.y += 4 - y; assert.ok(fits(p, it, l)); p.items.push(it); snap(p, it, l); assert.ok(two(p, 3 * 12 + 6, 1), 'ida y vuelta');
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
  const free = via(); assert.ok(free[0] > 0 && free[1] > 0); const all = via({ 33: { 1: 'hora:noche', 3: 'resto' } }); assert.ok(all[0] > 0 && all[1] === 0, `${all}`); const thirst = via({ 33: { 1: 'falta:comida', 0: 'resto' } }); assert.ok(thirst[1] > 0 && thirst[0] === 0, `${thirst}`);
});
test('una sola plaza en la línea detiene a todos; en paralelo fluye', () => {
  const l = lib(), a = line([['banco-de-jardin', 3, 2]], ['0,3 9r'], l); a.items[0] = { id: 1, t: 'sillon', x: 4, y: 3, r: 0 }; const b = line([['sillon', 4, 2], ['sillon', 5, 2], ['sillon', 6, 2]], ['0,3 9r', '4,3 2u4r2d', '5,3 2u', '6,3 2u'], l); measure(a, l); measure(b, l); assert.ok(b.prof!.perHour > a.prof!.perHour * 1.8, `${a.prof!.perHour} frente a ${b.prof!.perHour}`);
});
test('para comer hace falta la cadena entera y una mesa', () => {
  const l = lib(), all: Parameters<typeof draw>[5] = [['nevera', 2, 3], ['microondas', 3, 3], ['mesa', 5, 2], ['silla', 5, 3]], eats = (x: typeof all) => { const p = line(x, ['0,3 9r'], l); measure(p, l); return !!p.prof?.offers.comida; };
  assert.ok(eats(all)); assert.ok(!eats(all.filter(i => i[0] !== 'mesa')), 'sin mesa no'); assert.ok(line(all, ['0,3 9r'], l)); const p = line(all.slice(2), ['0,3 9r'], l); measure(p, l); assert.equal(p.prof!.req, 'plato', 'sin cocina, hay que traer el plato'); const q = line(all.slice(0, 2), ['0,3 9r'], l); measure(q, l); assert.equal(q.prof!.give, 'plato', 'una cocina sola entrega platos');
});
test('en la intersección se decide por necesidad', () => {
  const l = lib(), p = line([['inodoro', 4, 2], ['fuente-de-agua', 4, 4]], ['0,3 9r', '3,3 u3rd', '3,3 d3ru'], l), s = new Sim(p, l); let ok = 0, bad = 0; run(s, 600, () => { for (const q of s.people) if (q.st === 'usa' && q.k > q.T - .15) { const l = q.at!.el!.id === 'inodoro' ? ['bano', 'higiene'] as const : ['comida'] as const; if (l.some(k => q.n[k] < 75)) ok++; else bad++; } }); assert.ok(ok > 50 && bad < ok * .06, `${ok} / ${bad}`);
});
test('unir conserva lo que hace el grupo y lo convierte en una pieza', () => {
  const l = lib(), p = line([['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['lavabo', 4, 3], ['sillon', 7, 3]], ['0,3 9r'], l), g = group(p, l, [2, 2, 4, 3], 's', 'Aseo'); assert.ok(typeof g !== 'string'); if (typeof g === 'string') return; l.s = g.sys; measure(g.sys, l); assert.ok(g.sys.prof!.offers.higiene && g.sys.prof!.offers.higiene); assert.equal(g.next.items.length, 2); measure(p, l); measure(g.next, l); assert.ok(g.next.prof!.offers.higiene, 'el conjunto sigue cubriendo el baño'); assert.ok(Math.abs(g.next.prof!.perHour - p.prof!.perHour) < p.prof!.perHour * .5, `${p.prof!.perHour} frente a ${g.next.prof!.perHour}`);
  assert.equal(typeof group(p, l, [0, 3, 3, 3], 'x', 'x'), 'string', 'no puede incluir la entrada');
});
test('cambiar un sistema cambia lo que lo contiene', () => {
  const l = lib(); l.p = line([['bano', 3, 2]], ['0,3 3r', '7,3 2r'], l); measure(l.p, l); const a = l.p.prof!.perHour, w = l.bano.items.find(i => i.t === 'ducha')!; w.m = 20; refresh('bano', l); assert.ok(l.p.prof!.perHour < a * .8, `con duchas de 20 min: ${a} -> ${l.p.prof!.perHour}`);
});
test('el inodoro y el lavabo ayudan, pero para estar limpio hace falta la ducha', () => {
  const l = lib(), go = (t: string) => { const s = new Sim(line([[t, 4, 3]], ['0,3 9r'], l), l); let m = 0; run(s, 300, () => { for (const p of s.people) if (p.st === 'usa') m = Math.max(m, p.n.higiene); }); return m; }; assert.ok(go('lavabo') <= 86); assert.ok(go('ducha') > go('lavabo')); assert.ok(go('ducha') > 80);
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
  const l = lib(), q = line([['cama-individual', 5, 0]], ['0,3 9r', '3,3 2u5r2d'], l, 10, 'vivienda'); q.rules = { 33: { 3: 'falta:vitalidad', 0: 'resto' } }; const s = new Sim(q, l, 1); s.people[0].n.vitalidad = 30; let T = 0; run(s, 120, () => { const a = s.people[0]; if (a.st === 'usa') T = a.T; }); assert.equal(T, 90, 'una siesta');
});
test('más tiempo de ducha da más higiene, cada vez menos por minuto', () => {
  const d = ELEMENTS.ducha, g = [4, 8, 15].map(m => tune(d, m).eff.higiene!); assert.ok(g[0] < g[1] && g[1] < g[2] && g[2] <= 100, String(g)); assert.ok(g[1] / 8 > g[2] / 15 && g[0] / 4 > g[1] / 8); assert.equal(tune(ELEMENTS['banco-de-trabajo'], 60).eff.dinero, 19, 'el sueldo va por minuto');
  const l = lib(), a = line([['ducha', 4, 3, 0, 0, 3]], ['0,3 9r'], l), b = line([['ducha', 4, 3, 0, 0, 15]], ['0,3 9r'], l); measure(a, l); measure(b, l); assert.ok(a.prof!.perHour > b.prof!.perHour * 2); assert.ok(b.prof!.offers.higiene!.g > a.prof!.offers.higiene!.g + 20);
});
test('los planos antiguos cambian los elementos retirados', () => { const l = lib(), p = line([['ducha', 4, 3]], ['0,3 9r'], l); p.items[0].t = 'ducha-rapida'; assert.equal(upgrade(p), 1); assert.equal(p.items[0].t, 'ducha'); assert.equal(p.items[0].m, 4); for (const [k, [to]] of Object.entries(MERGED)) assert.ok(!ELEMENTS[k] && ELEMENTS[to]); });
test('la enfermedad merma la salud y la consulta la cura', () => {
  const s = new Sim(base.estudio, base, 1), t = new Sim(base.estudio, base, 1); s.people[0].ill = 90; for (const x of [s, t]) x.people[0].n.salud = 70; run(s, DAY); run(t, DAY); assert.ok(s.people[0].n.salud < t.people[0].n.salud - 15, `${s.people[0].n.salud} / ${t.people[0].n.salud}`); assert.ok(s.people[0].ill < 70, 'va pasando sola');
  const c = base.consultorio.prof!; assert.ok(c.cure! > 40, `cura ${c.cure}`); const l = lib(), v = new Sim(line([['consulta-general', 4, 3]], ['0,3 9r'], l), l); let well = 0; run(v, 400, () => { for (const p of v.people) if (p.st === 'usa' && !p.ill) well++; }); assert.equal(well, 0, 'los sanos no van al médico');
});
test('el gimnasio sube la salud', () => { assert.ok(ELEMENTS['cinta-de-correr'].eff.salud! >= 30); assert.equal(ELEMENTS['cinta-de-correr'].cure, undefined); });
test('con el recorrido incompleto también entra gente, y se marca dónde se corta', () => {
  const l = lib(), p = draw('p', 'p', 'vivienda', 9, 7, [['inodoro', 2, 3]], ['0,3 5r'], l, [0, 3]), s = new Sim(p, l, 1); assert.ok(s.missing.length && s.runs); run(s, 60); const a = s.people[0]; assert.equal(a.c, 32); assert.equal(s.doing(a), 'no puede seguir'); assert.deepEqual(s.cuts, [32]); measure(p, l); assert.equal(p.prof, null);
});
test('las reglas guardadas pasan a las necesidades nuevas', () => { const l = lib(), p = line([], ['0,3 9r', '3,3 u5rd'], l); p.rules = { 33: { 3: 'falta:sueno', 0: 'lleva:plato' } }; upgrade(p); assert.deepEqual(p.rules, { 33: { 3: 'falta:vitalidad', 0: 'lleva:plato' } }); });
test('invertir una pieza intercambia la entrada y la salida sin mover su cuerpo', () => {
  const l = lib(), p = line([], [], l); const at = (i: Plan['items'][number]) => { p.items = [i]; const g = grid(p, l); return g.map((q, c) => q ? `${c}${q.kind}` : '').filter(Boolean); };
  for (const r of [0, 1, 2, 3]) { const a = at({ id: 1, t: 'sofa', x: 3, y: 3, r }), b = at({ id: 1, t: 'sofa', x: 3, y: 3, r, f: true }); assert.deepEqual(a.map(q => q.replace(/in|out/, m => m === 'in' ? 'out' : 'in')), b); }
  p.out.fill(0); p.items = [{ id: 1, t: 'cama-individual', x: 4, y: 2, r: 0, f: true }]; const g = grid(p, l); assert.ok(!link(p, 33, 0, g), 'por la izquierda ya no se entra'); assert.ok(link(p, 35, 2, g) && link(p, 34, 2, g));
  const m = draw('p', 'p', 'servicio', 10, 7, [], [], l, [0, 3]); m.items = [{ id: 1, t: 'ducha', x: 4, y: 4, r: 0, f: true }]; const k = grid(m, l); for (const [c, d] of [[30, 0], [31, 0], [32, 0], [33, 0], [34, 0], [35, 1], [45, 2], [44, 2], [43, 2], [42, 2], [41, 3], [31, 2]]) assert.ok(link(m, c, d, k)); measure(m, l); assert.ok(m.prof?.offers.higiene, m.why);
});
test('un edificio invertido se conecta por el otro lado', () => { const l = lib(), p = line([], ['5,0 6d'], l, 12, 'barrio'), it = { id: 7, sys: 'estudio', x: 2, y: 2, r: 0, f: true }, s = spec(it, l), [x, y] = turn(it, s, s.in!); assert.equal(x, 4); p.items.push(it); snap(p, it, l); assert.ok(two(p, y * 12 + 5, 2)); });
test('la gente anda siempre en ángulo recto', () => { for (const id of ['casa', 'barrio']) { const s = new Sim(base[id], base), was = new Map<number, [number, number]>(); let bad = 0; run(s, 600, () => { for (const q of s.people) { const a = s.pos(q), b = was.get(q.id); if (b && q.st === 'anda' && !q.skip && !q.skipTo && q.q > .3) { const u = Math.abs(a[0] - b[0]), v = Math.abs(a[1] - b[1]); if (u > .02 && v > .02 && u + v < .3) bad++; } was.set(q.id, a); } }); assert.ok(bad < 60, `${id}: ${bad}`); } });
test('un anillo que vuelve a la línea de la puerta permite salir', () => {
  const l = lib(), p = draw('p', 'p', 'vivienda', 9, 7, [['inodoro', 3, 1], ['cama-individual', 6, 0]], ['0,3 r2u7r4d7l2u'], l, [0, 3]); assert.ok(new Sim(p, l, 1).missing.length, 'sin regreso'); assert.ok(homeward(p, l)); assert.ok(two(p, 27, 0)); measure(p, l); assert.ok(p.prof, p.why); assert.ok(!homeward(p, l), 'no se repite');
});
test('una línea doble atraviesa los elementos: a la ida se usan y a la vuelta se pasa', () => {
  for (const f of [false, true]) { const l = lib(), p = draw('p', 'p', 'vivienda', 9, 7, [['inodoro', 2, 3], ['nevera', 3, 3], ['microondas', 4, 3], ['mesa', 5, 2], ['silla', 5, 3], ['cama-individual', 7, 2]], ['0,3 7r'], l, [0, 3]), g = grid(p, l); if (f) { p.items = p.items.map(i => i.t === 'cama-individual' ? { ...i, t: 'sofa-cama', x: 6, y: 3 } : i); p.items.push({ id: 99, t: 'cama-individual', x: 8, y: 2, r: 0 }); }
    const h = grid(p, l); for (let c = 27; c < 35; c++) link(p, c, 0, h); for (let c = 35; c > 27; c--) if (h[c]?.it !== h[c - 1]?.it || !h[c]) assert.ok(link(p, c, 2, h), `vuelta desde ${c}`); clean(p, l); const s = new Sim(p, l, 1); assert.deepEqual(s.missing, []); let back = 0; run(s, DAY * 3, () => { alone(s, 'doble'); for (const q of s.people) if (q.c >= 0 && q.st !== 'fuera' && q.s % 4 === 2 && s.at[q.c]?.el) { back++; assert.notEqual(q.st, 'usa', 'a la vuelta no se usa'); } }); assert.ok(back > 0); measure(p, l); assert.ok(p.prof!.levels!.vitalidad > 40 && p.prof!.levels!.comida > 40, JSON.stringify(p.prof!.levels)); }
});
test('lo que se deja sobre una línea se orienta en su sentido', () => {
  const l = lib(), p = line([], ['8,3 7l'], l), it = { id: 5, t: 'inodoro', x: 4, y: 3, r: 0 }, n = follow(p, it, l); p.items.push(n); clean(p, l); assert.ok(p.out[35] & 4 && p.out[34] & 4, 'la línea sigue entera'); const b: Plan['items'][number] = follow(line([], ['8,3 7l'], l), { id: 6, t: 'cama-individual', x: 4, y: 2, r: 0 }, l); assert.ok(b.f && b.r === 0, 'la cama se invierte sin mover el cuerpo'); const q = { id: 7, t: 'inodoro', x: 4, y: 6, r: 1 }; assert.equal(follow(p, q, l), q);
});
test('los cabos sueltos junto a las flechas se unen', () => { const l = lib(), p = line([], ['0,3 3r', '5,3 4r'], l); p.items.push({ id: 5, t: 'inodoro', x: 4, y: 3, r: 0 }); clean(p, l); p.out[34] = 0; tie(p, l); assert.ok(p.out[33] & 1 && p.out[34] & 1); });
test('los precios: 1 la línea, 3 la doble y 10 o más todo lo demás', () => {
  const l = lib(), p = line([], ['0,3 9r'], l); assert.equal(cost(p, l), 10); const g = grid(p, l); for (let c = 39; c > 30; c--) link(p, c, 2, g); assert.equal(cost(p, l), 30); for (const e of Object.values(ELEMENTS)) assert.ok(e.cost >= 10, e.id);
});
test('un planeta cuesta de simular lo mismo que una ciudad, y los niveles no se deforman', () => {
  const p = base.planeta.prof!, c = base.region.prof!; assert.ok(p.pop > 1e6, String(p.pop)); assert.equal(p.level, 7); assert.ok(p.units > 1e7); assert.equal(p.price, cost(base.planeta, base)); for (const id of ['ciudad', 'region', 'pais', 'continente', 'planeta']) assert.ok(new Sim(base[id], base).people.length < AGENTS * 1.3, id); for (const k of ['comida', 'vitalidad', 'higiene'] as const) assert.ok(Math.abs(p.levels![k] - c.levels![k]) < 12, `${k}: ${c.levels![k]} -> ${p.levels![k]}`);
});
test('los turistas llegan, duermen en un hotel y se van', () => {
  const s = new Sim(base.centro, base), all = new Set<number>(); let slept = 0; run(s, DAY * 4, () => { for (const p of s.people) { all.add(p.id); if (p.st === 'dentro' && p.gain.vitalidad === 100) { slept++; assert.ok(p.at!.plan!.prof!.offers.vitalidad); } } }); assert.ok(all.size > 10 && s.people.length < all.size, `${s.people.length} de ${all.size}`); assert.ok(slept > 0);
});
test('los enfermos contagian en casa', () => { let n = 0; for (let i = 0; i < 12; i++) { const s = new Sim(base.casa, base, 3); run(s, 60); s.people[0].ill = 90; run(s, DAY * 1.5); n += s.people.slice(1).filter(p => p.ill || p.log.some(e => /contagia/.test(e[1]))).length; } assert.ok(n > 1, String(n)); });
test('el fin de semana no se trabaja', () => { const s = new Sim(base.estudio, base, 1); run(s, DAY * 5.2); assert.ok(s.rest); let out = false; run(s, DAY * .5, () => { if (s.people[0].log.some(e => e[1] === 'Sale a trabajar' && e[0] > DAY * 5)) out = true; }); assert.ok(!out); });
test('cambiar una pieza deja pendientes las zonas de encima y se miden al abrirlas', () => { const l = lib(); refresh('casa', l); assert.ok(l.residencial.stale && l.ciudad.stale && l.planeta.stale); renew(l.ciudad, l); assert.ok(!l.residencial.stale && l.planeta.stale); });
test('un sistema cerrado se comporta como el original: ritmo, tiempo, lo que mejora y lo que empeora', () => {
  for (const id of ['bano', 'cocina']) { const l = lib(), o = l[id], y = 1 + Math.floor(o.in / o.W), W = o.W + 6, p = draw('caja', 'caja', 'estancia', W, o.H + 2, [], [], l, [0, y, W - 1, y]); p.items.push({ id: 1, sys: id, x: 3, y: 1, r: 0 }); const g = grid(p, l); for (let x = 0; x < W - 1; x++) if (x < 3 || x >= 2 + o.W) assert.ok(link(p, y * W + x, 0, g)); measure(p, l); const a = o.prof!, b = p.prof!;
    assert.ok(Math.abs(b.perHour / a.perHour - 1) < .3, `${id}: ${a.perHour} y ${b.perHour} por hora`); assert.ok(b.stay > a.stay * .8 && b.stay < a.stay * 1.3 + 6, `${id}: ${a.stay} y ${b.stay} min`); for (const k of Object.keys(a.minus!) as (keyof typeof ELEMENTS.ducha.eff)[]) if (a.minus![k]! < -2 && k !== 'comida') assert.ok(Math.abs(b.minus![k]! - a.minus![k]!) <= 2, `${id}: gasta ${k}`); }
});
test('el trabajo da dinero pero cansa, y la casa cuesta dinero', () => {
  const t = base.taller.prof!; assert.ok(t.plus!.dinero! > 20 && t.minus!.vitalidad! < 0 && t.minus!.salud! < 0 && t.minus!.ocio! < 0 && t.minus!.calma! < 0); const c = base.casa.prof!; assert.ok(c.minus!.dinero! < 0 && c.plus!.vitalidad! > 50 && c.plus!.comida! > 0 && c.rent! > 0);
});
test('hay que ir al baño: con inodoro no hay accidentes y sin él, sí', () => {
  assert.ok((base.estudio.prof!.oops || 0) < .2); const l = lib(), p = structuredClone(l.estudio); p.items = p.items.filter(i => i.t !== 'inodoro'); clean(p, l); const q = draw('q', 'q', 'vivienda', 9, 7, [['cama-individual', 4, 2]], ['0,3 6rd5lu', '1,3 l'], l, [0, 3]); measure(q, l); assert.ok(q.prof!.oops! > .3, String(q.prof!.oops));
});
test('los lotes suben hasta llenarse, arrancan juntos y quien coge el avión se va', () => {
  const l = lib(), p = line([['autobus', 4, 3]], ['0,3 4r', '5,3 4r'], l), s = new Sim(p, l), n = s.nodes[0]; assert.deepEqual(s.missing, []); let go = 0, max = 0, was = 0; run(s, 300, () => { max = Math.max(max, n.n); if (n.go && !was) { go++; assert.ok(n.n === 16 || s.t - n.first >= HOLD - .2, `arranca con ${n.n}`); } was = n.go; }); assert.ok(go > 4 && max <= 16); assert.ok(s.rounds > 3);
});
test('la gente puede llegar por lotes', () => {
  const l = lib(), p = line([['inodoro', 4, 3]], ['0,3 9r'], l); p.lot = [10, 90]; const s = new Sim(p, l); run(s, 88); assert.ok(s.batch && s.batch[0] === 10 && s.batch[1] > 5, JSON.stringify(s.batch)); assert.equal(s.people.length, 0); measure(p, l); assert.ok(p.prof!.perHour > 10.5, `la capacidad no depende del lote: ${p.prof!.perHour}`);
});
test('en un barrio cada uno duerme en su casa', () => { const s = new Sim(base.barrio, base); run(s, 21 * 60); for (const p of s.people) assert.ok(p.st === 'dentro' && p.at!.it.id === p.home, `${p.name}: ${p.st}`); });
test('todos los encargos se pueden cumplir', () => {
  for (const t of TASKS) { let why = '', ok = false; for (let i = 0; i < 6 && !ok; i++) { const l = lib(), p = structuredClone(SOLUTIONS[t.id](l)); if (t.elements.length) for (const it of p.items) if (it.t) assert.ok(t.elements.includes(it.t), `${t.id}: ${it.t} no está permitido`); measure(p, l, t.people); const c = { plan: p, prof: p.prof, cost: cost(p, l), area: area(p, l) }, bad = t.goals.filter(g => !g.ok(c)).map(g => g.text); ok = !bad.length; why = `${bad.join('; ')} ${p.why}`; } assert.ok(ok, `${t.id}: ${why}`); }
});
