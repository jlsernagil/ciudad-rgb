// Mide todos los diseños base. Útil para equilibrar el catálogo.
import { designCost } from '../src/core/design.ts';
import { baseLibrary } from '../src/core/measure.ts';
const l = baseLibrary(); console.table(Object.fromEntries(Object.values(l).map(b => [b.id, { coste: designCost(b, l), estancia: b.prof?.t, aforo: b.prof?.cap, porMinuto: b.prof?.perMin, servicio: b.prof?.split[0], camino: b.prof?.split[1], cola: b.prof?.split[2], efecto: b.prof?.eff.join(' / ') }])));
