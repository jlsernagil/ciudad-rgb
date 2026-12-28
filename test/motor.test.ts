import test from 'node:test';
import assert from 'node:assert/strict';
import { TASKS } from '../src/data/campaign.ts';
import { ELEMENTS, KINDS, ROOMS, elementOf } from '../src/data/catalog.ts';
import { Interior, designCost } from '../src/core/design.ts';
import { Home } from '../src/core/home.ts';
import { autoDoor, derive, elementFits, emptyPlan, handPlan, roomFits, tiles } from '../src/core/plan.ts';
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
  for (const b of Object.values(base)) { assert.deepEqual(b.missing, [], b.id); assert.ok(b.prof!.rounds >= (KINDS[b.kind].home ? 3 : 10), b.id); assert.ok(b.prof!.abandon <= (KINDS[b.kind].home ? 12 : 5), `${b.id}: ${b.prof!.abandon} %`); assert.ok(b.prof!.cap > 0); }
});
test('en un interior nadie se solapa', () => {
  for (const id of ['clinica', 'restaurante', 'atracciones']) { const s = new Interior(base[id], base, base[id].prof!.cap); let bad = 0; for (let i = 0; i < 4000; i++) { s.step(.05); if (i % 5 === 0) bad += touching(s.people, .21); } assert.equal(bad, 0, id); }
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
// Una solución por encargo de vivienda: demuestra que sus objetivos son compatibles
const P1: Rooms = [['pasillo', 0, 5, 7, 1], ['dormitorio', 0, 2, 2, 3], ['bano', 2, 3, 3, 2]], I1: Items = [['cama', 1, 2, 0], ['inodoro', 2, 3, 0]], D1: Doors = [[0, 4, 1], [3, 4, 1]];
type Rooms = Parameters<typeof handPlan>[3]; type Items = Parameters<typeof handPlan>[4]; type Doors = Parameters<typeof handPlan>[5];
const I2: Items = [...I1, ['lavabo', 3, 3, 0], ['ducha', 4, 3, 0]], P3: Rooms = [...P1, ['cocina', 0, 6, 4, 2]], I3: Items = [...I2, ['nevera', 0, 7, 2], ['fogon', 1, 7, 2], ['silla', 2, 7, 2], ['mesa', 3, 7, 2]], D3: Doors = [...D1, [1, 5, 1]];
const P4: Rooms = [...P3, ['salon', 4, 6, 3, 2]], I4: Items = [...I3, ['sofa', 4, 7, 2], ['tv', 6, 7, 2]], D4: Doors = [...D3, [5, 5, 1]];
const PC: Rooms = [['pasillo', 0, 5, 10, 1], ['dormitorio', 0, 2, 3, 3], ['bano', 3, 3, 4, 2], ['cocina', 7, 3, 3, 2], ['salon', 0, 6, 8, 2]], IC: Items = [['camadoble', 0, 2, 0], ['armario', 2, 2, 0], ['inodoro', 3, 3, 0], ['lavabo', 4, 3, 0, 1], ['ducha', 6, 3, 0], ['nevera', 7, 3, 0], ['despensa', 8, 3, 0], ['fogon', 9, 3, 0], ['silla', 7, 7, 2], ['mesa', 6, 7, 2], ['silla', 5, 7, 2], ['sofa', 0, 7, 2], ['tv', 2, 7, 2]], DC: Doors = [[2, 4, 1], [4, 4, 1], [8, 4, 1], [1, 5, 1], [7, 5, 1]];
const SOLVED: Record<string, [Rooms, Items, Doors]> = { techo: [[['pasillo', 0, 5, 4, 1], P1[1], ['bano', 2, 3, 2, 2]], I1, D1], aseo: [P1, I2, D1], cocina: [P3, I3, D3], libre: [P4, I4, D4], justo: [P4, [...I4, ['armario', 0, 2, 0]], D4], pareja: [PC, IC, DC], familia: [[['pasillo', 0, 5, 12, 1], ...PC.slice(1), ['dormitorio', 10, 2, 2, 3]], [...IC, ['cama', 11, 2, 0]], [...DC, [10, 4, 1]]] };
test('todos los encargos se pueden cumplir', () => {
  for (const t of TASKS) { let why = '', ok = false; for (let i = 0; i < 8 && !ok; i++) { const l = lib(), q = SOLVED[t.id], b = q ? handPlan(t.kind, 'x', 'x', ...q) : l[t.kind]; for (const e of b.items) assert.ok(elementFits(b, e), `${t.id}: ${e.t}`); l[b.id] = b; evaluate(b, l, t.dwellers); const c = { bp: b, prof: b.prof, cost: designCost(b, l), tiles: b.rooms.reduce((a, r) => a + tiles(r).length, 0) }, bad = t.goals.filter(g => !g.ok(c)).map(g => g.text); ok = !bad.length; why = `${bad.join('; ')} (coste ${c.cost}, ${c.tiles} baldosas, ${JSON.stringify(b.prof)}, ${b.missing})`; } assert.ok(ok, `${t.id}: ${why}`); }
});
test('en casa se sigue la rutina y nadie pasea', () => {
  const l = lib(), h = new Home(l.estudio, l, 1); while (h.t < 170 + 235) { h.step(.05); for (const p of h.people) assert.ok(p.goal !== 0 || p.st !== 'lane' || p.wait >= 0); }
  const day = h.folk[0].log.map(e => e[1]).join('|'); assert.match(day, /Se levanta.*Desayuna.*dientes.*viste.*Sale/);
});
test('la mesa necesita sillas y la ducha grande admite a dos', () => {
  const l = lib(); l.estudio.items = l.estudio.items.filter(i => i.t !== 'mesa'); assert.ok(evaluate(l.estudio, l, 1).profile()!.needs!.comida < 40);
  assert.equal(elementOf({ t: 'ducha' }).seats.length, 1); assert.equal(elementOf({ t: 'ducha', n: 1 }).seats.length, 2); assert.equal(elementOf({ t: 'armario', n: 4 }).w, 5); assert.equal(elementOf({ t: 'banera' }).seats.length, 1);
});
test('un diseño sin una sala obligatoria no se puede usar', () => {
  const l = lib(); l.clinica.items = l.clinica.items.filter(i => i.t !== 'consulta'); evaluate(l.clinica, l); assert.equal(l.clinica.prof, null); assert.deepEqual(l.clinica.missing, ['consulta']);
});
test('de noche los vecinos duermen en casa y nadie se solapa en la calle', () => {
  const c = new City(newCity(), lib()); let bad = 0; run(c, 3, () => { bad += touching(c.folk, .19); });
  assert.equal(c.residents().length, c.beds()); for (const r of c.s.log.slice(1)) assert.equal(r.slept, r.residents); assert.equal(bad, 0);
});
test('sin hotel los turistas se van al anochecer; con hotel se quedan', () => {
  const a = new City(newCity(), lib()); run(a, 1.98); assert.equal(a.tourists().length, 0); assert.ok(a.today().t > 0 || a.s.log.some(r => r.tourists > 0));
  const s = newCity(); s.items = s.items.filter(i => i.t !== 'consultorio'); for (let y = 10; y < 13; y++) s.path[(ZONE + y) * N + ZONE + 11] = 0; put(s, 'hotel', 7, 10); for (let x = 12; x < 16; x++) s.path[(ZONE + 11) * N + ZONE + x] = 1;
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
