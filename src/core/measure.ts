// Medir un diseño: se ejecuta de golpe y su perfil lo convierte en un módulo cerrado.
import type { Blueprint, Library } from './types.ts';
import { KINDS } from '../data/catalog.ts';
import { Interior, autoComplex } from './design.ts';
import { Home } from './home.ts';
import { autoPlan, derive, handPlan } from './plan.ts';

export const ROUNDS = 10, DAYS = 3;
export const goalRounds = (bp: Blueprint) => KINDS[bp.kind].home ? DAYS : ROUNDS;
export function simulate(bp: Blueprint, lib: Library, n = 0): Interior { return KINDS[bp.kind].home ? new Home(bp, lib, n) : new Interior(bp, lib, n); }
export function evaluate(bp: Blueprint, lib: Library, dwellers = 0): Interior {
  if (KINDS[bp.kind].level === 'edificio') derive(bp);
  if (KINDS[bp.kind].home) { const h = new Home(bp, lib, dwellers); while (!h.missing.length && h.rounds < DAYS) h.step(.1); close(bp, h); return h; }
  // Si el diseño se colapsa con su aforo teórico, se busca el aforo que sí soporta
  let s = new Interior(bp, lib);
  for (let i = 0; ; i++) {
    while (!s.missing.length && s.rounds < ROUNDS && s.t < 900 && (s.t < 200 || s.failed < s.wip * .3)) s.step(.05);
    if (s.missing.length || i > 7 || s.wip < 2 || (s.rounds >= ROUNDS && s.failed <= Math.max(1, s.done * .03))) break; s = new Interior(bp, lib, Math.floor(s.wip * .75));
  }
  close(bp, s); return s;
}
export function close(bp: Blueprint, s: Interior) { bp.prof = s.profile(); bp.missing = s.missing; bp.stale = false; }
/** Vuelve a medir un diseño y todos los que lo contienen. */
export function refresh(id: string, lib: Library) { evaluate(lib[id], lib); for (const b of Object.values(lib)) if (b.items.some(i => i.bp === id)) refresh(b.id, lib); }

const HOMES: Blueprint[] = [
  handPlan('estudio', 'estudio', 'Estudio básico', [['pasillo', 0, 5, 8, 1], ['dormitorio', 0, 2, 2, 3], ['bano', 2, 3, 3, 2], ['cocina', 5, 3, 3, 2], ['salon', 0, 6, 8, 2]],
    [['cama', 0, 2, 0], ['armario', 1, 2, 0], ['inodoro', 2, 3, 0], ['lavabo', 3, 3, 0], ['ducha', 4, 3, 0], ['nevera', 5, 3, 0], ['fogon', 6, 3, 0], ['mesa', 6, 7, 0], ['silla', 5, 7, 0], ['silla', 7, 7, 0], ['sofa', 0, 7, 2], ['tv', 2, 7, 2]], [[1, 4, 1], [3, 4, 1], [6, 4, 1], [1, 5, 1], [6, 5, 1]]),
  handPlan('casa', 'casa', 'Casa básica', [['pasillo', 0, 5, 12, 1], ['dormitorio', 0, 2, 3, 3], ['dormitorio', 3, 2, 3, 3], ['bano', 6, 3, 3, 2], ['cocina', 9, 3, 3, 2], ['salon', 0, 6, 12, 2]],
    [['camadoble', 0, 2, 0], ['armario', 2, 2, 0], ['cama', 3, 2, 0], ['armario', 4, 2, 0], ['cama', 5, 2, 0], ['inodoro', 6, 3, 0], ['lavabo', 7, 3, 0], ['ducha', 8, 3, 0], ['nevera', 9, 3, 0], ['despensa', 10, 3, 0], ['fogon', 11, 3, 0], ['silla', 11, 7, 0], ['mesa', 10, 7, 0], ['silla', 9, 7, 0], ['silla', 8, 7, 0], ['mesa', 7, 7, 0], ['silla', 6, 7, 0], ['sofa', 0, 7, 2, 2], ['tv', 4, 7, 2]], [[2, 4, 1], [4, 4, 1], [7, 4, 1], [10, 4, 1], [2, 5, 1], [6, 5, 1], [10, 5, 1]]),
  handPlan('casagrande', 'casagrande', 'Casa grande básica', [['pasillo', 0, 5, 16, 1], ['dormitorio', 0, 2, 3, 3], ['dormitorio', 3, 2, 4, 3], ['dormitorio', 7, 2, 4, 3], ['bano', 11, 3, 5, 2], ['cocina', 0, 6, 5, 2], ['salon', 5, 6, 11, 4], ['bano', 0, 8, 5, 2]],
    [['camadoble', 0, 2, 0], ['armario', 2, 2, 0], ['cama', 3, 2, 0], ['cama', 4, 2, 0], ['armario', 5, 2, 0], ['cama', 6, 2, 0], ['cama', 7, 2, 0], ['cama', 8, 2, 0], ['armario', 9, 2, 0], ['cama', 10, 2, 0], ['inodoro', 11, 3, 0], ['inodoro', 12, 3, 0], ['lavabo', 13, 3, 0, 1], ['ducha', 15, 3, 0],
      ['nevera', 0, 7, 2], ['nevera', 1, 7, 2], ['despensa', 2, 7, 2], ['fogon', 3, 7, 2], ['fogon', 4, 7, 2], ['mesa', 7, 8, 0], ['silla', 6, 8, 0], ['silla', 8, 8, 0], ['silla', 7, 7, 0], ['silla', 7, 9, 0], ['mesa', 11, 8, 0], ['silla', 10, 8, 0], ['silla', 12, 8, 0], ['silla', 11, 7, 0], ['silla', 11, 9, 0], ['sofa', 13, 9, 2, 1], ['tv', 15, 7, 0],
      ['inodoro', 0, 9, 2], ['lavabo', 1, 9, 2, 1], ['ducha', 3, 9, 2]], [[2, 4, 1], [5, 4, 1], [9, 4, 1], [12, 4, 1], [14, 4, 1], [1, 5, 1], [4, 5, 1], [6, 5, 1], [9, 5, 1], [14, 5, 1], [4, 8, 0]])
];
export function baseLibrary(): Library {
  const lib: Library = {}; for (const h of HOMES) { lib[h.id] = h; evaluate(h, lib); }
  for (const k of Object.values(KINDS)) if (!k.home) { lib[k.id] = k.level === 'complejo' ? autoComplex(k.id, k.id, 'Diseño base', lib) : autoPlan(k.id, k.id, 'Diseño base'); evaluate(lib[k.id], lib); } return lib;
}
