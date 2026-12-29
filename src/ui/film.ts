// Lo que se ve dentro de una pieza desde fuera: una grabación de su propia simulación, un fotograma por minuto.
// Se graba una vez por diseño, a ratos libres, y vale para todas sus copias.
import type { Library } from '../core/plan.ts';
import { DAY, Sim } from '../core/sim.ts';
export interface Film { frames: Float32Array[]; n: number; daily: boolean; done: boolean }
const films = new Map<string, Film>(); let jobs: { sim: Sim; f: Film; from: number; to: number; last: number }[] = [];
export function reset() { films.clear(); jobs = []; }
export function film(id: string, lib: Library): Film | null {
  const had = films.get(id); if (had) return had.done ? had : null; const p = lib[id], sim = new Sim(p, lib), daily = sim.mode !== 'visitas', n = sim.mode === 'barrio' ? 90 : 30, f: Film = { frames: [], n, daily, done: false }; films.set(id, f); if (sim.missing.length || sim.idle) return null;
  const from = daily ? DAY : sim.t + 60; jobs.push({ sim, f, from, to: from + (daily ? DAY : 240), last: -1 }); return null;
}
/** Avanza las grabaciones pendientes durante unos milisegundos. */
export function work(ms: number) {
  const end = performance.now() + ms; while (jobs.length && performance.now() < end) { const j = jobs[0]; for (let i = 0; i < 20; i++) { j.sim.step(.1); const m = Math.floor(j.sim.t); if (m < j.from || m === j.last) continue; j.last = m; if (m >= j.to) { j.f.done = true; jobs.shift(); break; }
    const a = new Float32Array(j.f.n * 2).fill(NaN); for (const q of j.sim.people) { const k = q.id % j.f.n; if (q.st === 'fuera') continue; const [x, y] = j.sim.pos(q); a[k * 2] = x; a[k * 2 + 1] = y; } j.f.frames.push(a); } }
}
/** Puntos en un instante, entre dos fotogramas. */
export function at(f: Film, t: number, each: (x: number, y: number) => void, most = Infinity) {
  const L = f.frames.length; if (!L) return; const m = f.daily ? t % DAY : t % L, i = Math.floor(m) % L, a = f.frames[i], b = f.frames[(i + 1) % L], q = m % 1; let n = 0;
  for (let k = 0; k < f.n && n < most; k++) { const x = a[k * 2], y = a[k * 2 + 1]; if (x !== x) continue; const u = b[k * 2], v = b[k * 2 + 1]; n++; if (u !== u || Math.abs(u - x) + Math.abs(v - y) > 5) each(x, y); else each(x + (u - x) * q, y + (v - y) * q); }
}
