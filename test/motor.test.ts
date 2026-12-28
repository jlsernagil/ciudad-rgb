import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS } from '../src/data/campaign.ts';
import { ELEMENTS, KINDS, ROOMS } from '../src/data/catalog.ts';
import { Interior, designCost } from '../src/core/design.ts';
import { Home, welfare } from '../src/core/home.ts';
import { autoDoor, derive, elementFits, emptyPlan, roomFits, tiles } from '../src/core/plan.ts';
import { baseLibrary, evaluate, refresh } from '../src/core/measure.ts';
import { City, DAY, N, ZONE, newCity } from '../src/core/city.ts';
import type { Agent } from '../src/core/traffic.ts';

const base = baseLibrary(), lib = () => structuredClone(base);
/** Pares de agentes en la red más cerca que `min`. */
function touching(a: Agent[], min: number) { const l = a.filter(p => p.st === 'lane' || p.st === 'node'); let n = 0; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) < min) n++; return n; }
const put = (s: ReturnType<typeof newCity>, t: string, x: number, y: number) => s.items.push({ id: s.seq++, t, bp: KINDS[t] ? t : undefined, x: ZONE + x, y: ZONE + y, r: 0 });
const run = (c: City, days: number, each?: () => void) => { for (let i = 0; i < days * DAY / .05; i++) { c.step(.05); if (each && i % 40 === 0) each(); } };

test('el catálogo es coherente', () => {
  for (const k of Object.values(KINDS)) for (const p of k.parts) assert.ok(ROOMS[p] || KINDS[p], `${k.id} usa ${p}`);
  for (const r of Object.values(ROOMS)) for (const e of r.allows) assert.ok(ELEMENTS[e], `${r.id} admite ${e}`);
});
test('todos los diseños base funcionan sin colapsar', () => {
  for (const b of Object.values(base)) { assert.deepEqual(b.missing, [], b.id); assert.ok(b.prof!.rounds >= (KINDS[b.kind].home ? 3 : 10), b.id); assert.ok(b.prof!.abandon <= 5, `${b.id}: ${b.prof!.abandon} %`); assert.ok(b.prof!.cap > 0); }
});
test('en un interior nadie se solapa', () => {
  for (const id of ['clinica', 'restaurante', 'atracciones']) { const s = new Interior(base[id], base, base[id].prof!.cap); let bad = 0; for (let i = 0; i < 4000; i++) { s.step(.05); if (i % 5 === 0) bad += touching(s.people, .23); } assert.equal(bad, 0, id); }
});
test('un diseño peor rinde menos, y arrastra al complejo que lo contiene', () => {
  const l = lib(), a = l.urgencias.prof!.t, h = l.hospital.prof!.t; l.urgencias.items = l.urgencias.items.filter((i, n, all) => i.t !== 'consulta' || all.findIndex(o => o.t === 'consulta') === n); refresh('urgencias', l);
  assert.ok(l.urgencias.prof!.perMin < base.urgencias.prof!.perMin * .6, 'con una sola consulta atiende a menos'); assert.ok(l.hospital.prof!.perMin < base.hospital.prof!.perMin * .8); assert.ok(a > 0 && h > 0);
});
test('las salas tienen forma y tamaño, y no se pisan', () => {
  const b = emptyPlan('estudio', 'x', 'x'), r = { id: 1, t: 'dormitorio', x: 0, y: 0, w: 4, h: 4, s: 0 as 0 | 1 | 2, r: 0 }; assert.equal(tiles(r).length, 16); assert.equal(tiles({ ...r, s: 1 }).length, 12); assert.equal(tiles({ ...r, s: 2 }).length, 12);
  b.rooms.push(r); assert.ok(!roomFits(b, { ...r, id: 2, x: 3 })); assert.ok(roomFits(b, { ...r, id: 2, x: 4 })); assert.ok(!roomFits(b, { ...r, id: 2, x: 6 }));
  const bath = { ...r, id: 2, x: 4, t: 'bano' }; b.rooms.push(bath); autoDoor(b, bath); assert.equal(b.doors.length, 1); derive(b);
  assert.ok(elementFits(b, { id: 9, t: 'cama', x: 0, y: 0, r: 0 })); assert.ok(!elementFits(b, { id: 9, t: 'cama', x: 4, y: 0, r: 0 }), 'la cama no va en el baño');
});
test('sin puerta no se pasa de una sala a otra', () => { const l = lib(); l.casa.doors = []; const h = new Home(l.casa, l); assert.equal(h.beds(), 0); });
test('cada necesidad depende de su elemento', () => {
  const l = lib(), n = evaluate(l.estudio, l, 1).profile()!.needs!; const sin = (t: string) => { const q = lib(); q.estudio.items = q.estudio.items.filter(i => i.t !== t); return evaluate(q.estudio, q, 1).profile()!.needs!; };
  assert.ok(sin('ducha').higiene < n.higiene - 30); assert.ok(sin('fogon').comida < n.comida - 30); assert.ok(sin('sofa').ocio < n.ocio - 30); assert.ok(sin('inodoro').bano < n.bano - 30);
});
test('la familia crece solo con cama doble y una cama libre', () => {
  let born = 0; for (let i = 0; i < 5; i++) born += evaluate(lib().casa, base, 2).profile()!.births!; assert.ok(born > 0);
  const q = lib(); q.casa.items = q.casa.items.filter(i => i.t !== 'cama'); assert.equal(evaluate(q.casa, q, 2).profile()!.births, 0);
});
test('todos los encargos se pueden cumplir', () => {
  for (const t of TASKS) { let best = '', ok = false; for (let i = 0; i < 6 && !ok; i++) { const l = lib(), b = l[t.kind]; if (t.id === 'pareja') { const spare = b.rooms.filter(r => r.t === 'dormitorio')[1]; b.items = b.items.filter((q, n, all) => q.t !== 'cama' && (q.t !== 'sofa' || all.findIndex(o => o.t === 'sofa') === n)); b.rooms = b.rooms.filter(r => r !== spare); } evaluate(b, l, t.dwellers); const c = { bp: b, prof: b.prof, cost: designCost(b, l), welfare: b.prof ? welfare(b.prof) : 0 }, bad = t.goals.filter(g => !g.ok(c)).map(g => g.text); ok = !bad.length; best = `${bad.join('; ')} (coste ${c.cost}, bienestar ${c.welfare}, ${JSON.stringify(b.prof)})`; } assert.ok(ok, `${t.id}: ${best}`); }
});
test('un diseño sin una sala obligatoria no se puede usar', () => {
  const l = lib(); l.clinica.items = l.clinica.items.filter(i => i.t !== 'consulta'); evaluate(l.clinica, l); assert.equal(l.clinica.prof, null); assert.deepEqual(l.clinica.missing, ['consulta']);
});
test('de noche los vecinos duermen en casa y nadie se solapa en la calle', () => {
  const c = new City(newCity(), lib()); let bad = 0; run(c, 3, () => { bad += touching(c.folk, .19); });
  assert.equal(c.residents().length, c.beds()); for (const r of c.s.log.slice(1)) assert.equal(r.slept, r.residents); assert.equal(bad, 0);
});
test('sin hotel los turistas se van al anochecer; con hotel se quedan', () => {
  const a = new City(newCity(), lib()); run(a, 1.8); assert.equal(a.tourists().length, 0); assert.ok(a.today().t > 0 || a.s.log.some(r => r.tourists > 0));
  const s = newCity(); for (let y = 10; y < 13; y++) s.path[(ZONE + y) * N + ZONE + 11] = 0; put(s, 'hotel', 7, 10); for (let x = 12; x < 16; x++) s.path[(ZONE + 11) * N + ZONE + x] = 1;
  const b = new City(s, lib()); run(b, 1.8); assert.ok(b.tourists().some(p => p.asleep));
});
test('guardar y cargar conserva la ciudad', () => {
  const c = new City(newCity(), lib()); run(c, .5); const d = new City(JSON.parse(JSON.stringify(c.pack())), lib()); assert.equal(d.folk.length, c.folk.length); run(d, 1); assert.ok(d.residents().length > 0);
});
test('autobuses y taxis transportan gente en trayectos largos', () => {
  const s = newCity(); s.zones[N / ZONE + 2] = 1; for (let x = 16; x <= 38; x++) for (const y of [9, 1]) s.path[(ZONE + y) * N + ZONE + x] = 2; for (let y = 1; y <= 9; y++) for (const x of [33, 38]) s.path[(ZONE + y) * N + ZONE + x] = 2;
  s.items = s.items.filter(i => i.t === 'casa' || i.t === 'estacion'); put(s, 'taller', 34, 2); put(s, 'restaurante', 34, 5); put(s, 'bus', 4, 0); put(s, 'bus', 32, 0); put(s, 'taxi', 5, 0);
  const c = new City(s, lib()); run(c, 2); const v = [...c.units.values()].filter(u => u.tr).reduce((a, u) => a + u.visits, 0); assert.ok(v > 0, `${v} viajes`);
});
