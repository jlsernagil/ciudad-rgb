import type { Item, Port } from './types.ts';
export const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
export const opp = (d: number) => (d + 2) % 4;
interface Box { w: number; h: number; ports: Port[] }
type Placed = Pick<Item, 'x' | 'y' | 'r'>;
/** Coordenada local de una pieza (sin girar) a coordenada del espacio que la contiene. */
export function world(it: Placed, d: { w: number; h: number }, x: number, y: number): [number, number] {
  const p = it.r === 0 ? [x, y] : it.r === 1 ? [d.h - y, x] : it.r === 2 ? [d.w - x, d.h - y] : [y, d.w - x];
  return [it.x + p[0], it.y + p[1]];
}
export const size = (it: Placed, d: { w: number; h: number }): [number, number] => it.r % 2 ? [d.h, d.w] : [d.w, d.h];
/** Puertas en coordenadas del espacio: punto en el borde y celda exterior a la que dan. */
export const ports = (it: Placed, d: Box) => d.ports.map(([c, r, dx, dy, t]) => {
  const e = world(it, d, c + .5 + dx * .5, r + .5 + dy * .5), o = world(it, d, c + .5 + dx, r + .5 + dy);
  return { t, e, x: Math.floor(o[0]), y: Math.floor(o[1]) };
});
