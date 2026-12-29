// Una solución para cada encargo. Demuestran que los objetivos son compatibles.
import type { Library, Plan } from '../src/core/plan.ts';
import { group } from '../src/core/plan.ts';
import { measure } from '../src/core/sim.ts';
import { draw } from '../src/data/base.ts';
const S = (items: Parameters<typeof draw>[5], lines: string[]) => (l: Library) => draw('x', 'x', 'vivienda', 10, 7, items, lines, l, [0, 3]);
const ring: Parameters<typeof draw>[5] = [['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['nevera', 4, 3], ['microondas', 5, 3], ['mesa', 6, 2], ['silla', 6, 3], ['sillon', 6, 4], ['television', 6, 5], ['lavabo', 4, 4], ['cama-individual', 3, 4, 2]], ringLine = ['0,3 7rd6lu', '1,3 l'];
export const SOLUTIONS: Record<string, (l: Library) => Plan> = {
  linea: S([['inodoro', 2, 3], ['cama-individual', 4, 2]], ['0,3 6rd5lu', '1,3 l']),
  orden: S([['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['cama-individual', 5, 2], ['lavabo', 7, 3]], ['0,3 8rd7lu', '1,3 l']),
  cena: S([['inodoro', 2, 3], ['ducha', 3, 3, 0, 0, 4], ['nevera', 4, 3], ['microondas', 5, 3], ['mesa', 6, 2], ['silla', 6, 3], ['cama-individual', 8, 2], ['lavabo', 5, 4]], ['0,3 9rd8lu', '1,3 l']),
  anillo: S(ring, ringLine), justo: S(ring, ringLine),
  sistema: l => { const p = draw('x', 'x', 'vivienda', 10, 7, ring, ringLine, l, [0, 3]), g = group(p, l, [2, 3, 3, 3], 'aseo-x', 'Aseo'); if (typeof g === 'string') throw new Error(g); l['aseo-x'] = g.sys; measure(g.sys, l); return g.next; },
  tres: l => l.casa, cafe: l => l.cafeteria, consulta: l => l.consultorio, barrio: l => l.barrio, turistas: l => l.centro, ciudad: l => l.ciudad, aeropuerto: l => l.aeropuerto
};
