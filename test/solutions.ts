// Una solución para cada encargo. Demuestran que los objetivos son compatibles.
import type { Library, Plan } from '../src/core/plan.ts';
import { group } from '../src/core/plan.ts';
import { measure } from '../src/core/sim.ts';
import { draw } from '../src/data/base.ts';
const S = (items: Parameters<typeof draw>[5], lines: string[]) => (l: Library) => draw('x', 'x', 'vivienda', 10, 7, items, lines, l);
const ring: Parameters<typeof draw>[5] = [['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['nevera', 4, 3], ['microondas', 5, 3], ['mesa', 6, 2], ['silla', 6, 3], ['sillon', 6, 4], ['television', 6, 5], ['lavabo', 4, 4], ['cama-individual', 3, 4, 2]], ringLine = ['0,3 7rd6lu', '7,3 2r'];
export const SOLUTIONS: Record<string, (l: Library) => Plan> = {
  linea: S([['inodoro', 2, 3], ['cama-individual', 4, 2]], ['0,3 9r']),
  orden: S([['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['cama-individual', 5, 2], ['lavabo', 7, 3]], ['0,3 9r']),
  cena: S([['inodoro', 1, 3], ['ducha', 2, 3, 0, 0, 4], ['nevera', 3, 3], ['microondas', 4, 3], ['mesa', 5, 2], ['silla', 5, 3], ['cama-individual', 7, 2], ['lavabo', 8, 3]], ['0,3 9r']),
  anillo: S(ring, ringLine), justo: S(ring, ringLine),
  sistema: l => { const p = draw('x', 'x', 'vivienda', 10, 7, ring, ringLine, l), g = group(p, l, [2, 3, 3, 3], 'aseo-x', 'Aseo'); if (typeof g === 'string') throw new Error(g); l['aseo-x'] = g.sys; measure(g.sys, l); return g.next; },
  tres: l => l.casa, cafe: l => l.cafeteria, consulta: l => l.consultorio, barrio: l => l.barrio
};
