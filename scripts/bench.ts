// Estadísticas de cada sistema de serie. Útil para equilibrar el catálogo.
import { cost, type Library } from '../src/core/plan.ts';
import { measure } from '../src/core/sim.ts';
import { BASE } from '../src/data/base.ts';
const lib: Library = {}; for (const f of BASE) { const p = f(lib); lib[p.id] = p; measure(p, lib); }
console.table(Object.fromEntries(Object.values(lib).map(p => [p.id, { coste: cost(p, lib), aforo: p.prof?.cap, porHora: p.prof?.perHour, sinNada: p.prof?.unmet, retrasos: p.prof?.late, libres: p.prof?.free, reparto: p.prof?.split.join(' / ') }])));
