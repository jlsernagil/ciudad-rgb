import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, ROOMS } from '../src/data/catalog.ts';
import { Interior, autoDesign, baseLibrary, evaluate, refresh } from '../src/core/design.ts';
import { City, DAY, N, ZONE, newCity } from '../src/core/city.ts';
import type { Agent } from '../src/core/traffic.ts';

const base = baseLibrary(), lib = () => structuredClone(base);
/** Pares de agentes en la red más cerca que `min`. */
function touching(a: Agent[], min: number) { const l = a.filter(p => p.st === 'lane' || p.st === 'node'); let n = 0; for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(l[i].x - l[j].x, l[i].y - l[j].y) < min) n++; return n; }
const put = (s: ReturnType<typeof newCity>, t: string, x: number, y: number) => s.items.push({ id: s.seq++, t, bp: KINDS[t] ? t : undefined, x: ZONE + x, y: ZONE + y, r: 0 });
const run = (c: City, days: number, each?: () => void) => { for (let i = 0; i < days * DAY / .05; i++) { c.step(.05); if (each && i % 40 === 0) each(); } };

test('el catálogo es coherente', () => {
  for (const k of Object.values(KINDS)) for (const p of k.parts) assert.ok(ROOMS[p] || KINDS[p], `${k.id} usa ${p}`);
});
test('todos los diseños base funcionan sin colapsar', () => {
  for (const b of Object.values(base)) { assert.deepEqual(b.missing, [], b.id); assert.ok(b.prof!.rounds >= 10, b.id); assert.ok(b.prof!.abandon <= 5, `${b.id}: ${b.prof!.abandon} %`); assert.ok(b.prof!.cap > 0); }
});
test('en un interior nadie se solapa', () => {
  for (const id of ['clinica', 'restaurante', 'atracciones']) { const s = new Interior(base[id], base, base[id].prof!.cap); let bad = 0; for (let i = 0; i < 4000; i++) { s.step(.05); if (i % 5 === 0) bad += touching(s.people, .23); } assert.equal(bad, 0, id); }
});
test('un camino mejor da un módulo mejor', () => {
  const l = lib(), a = l.clinica.prof!; l.clinica.path = l.clinica.path.map(v => v ? 2 : 0); refresh('clinica', l); const b = l.clinica.prof!;
  assert.ok(b.t < a.t && b.split[1] < a.split[1], `${a.t} -> ${b.t}`);
});
test('mejorar una pieza mejora el complejo que la contiene', () => {
  const l = lib(), t = l.hospital.prof!.t; for (const id of ['urgencias', 'planta']) l[id].path = l[id].path.map(v => v ? 2 : 0); refresh('urgencias', l); refresh('planta', l); assert.ok(l.hospital.prof!.t < t);
});
test('un diseño sin una sala obligatoria no se puede usar', () => {
  const l = lib(); l.clinica.items = l.clinica.items.filter(i => i.t !== 'consulta'); evaluate(l.clinica, l); assert.equal(l.clinica.prof, null); assert.deepEqual(l.clinica.missing, ['consulta']);
});
test('la distribución automática es válida para cualquier tipo', () => { for (const k of Object.keys(KINDS)) assert.ok(autoDesign(k, 'x', 'x', base).items.length > 0); });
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
