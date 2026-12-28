// Tres colores. Salud y felicidad son la media de sus cuatro necesidades; el dinero es solo dinero.
// La salud no se gasta sola: sigue poco a poco a la comida, la vitalidad y la higiene. El deporte la sube y la enfermedad la merma.
export const NEEDS = {
  comida: { n: 'Comida', c: 0, loss: 6 }, vitalidad: { n: 'Vitalidad', c: 0, loss: 5.5 }, higiene: { n: 'Higiene', c: 0, loss: 6 }, salud: { n: 'Salud', c: 0, loss: 0 },
  ocio: { n: 'Ocio', c: 1, loss: 5 }, compania: { n: 'Compañía', c: 1, loss: 3 }, calma: { n: 'Calma', c: 1, loss: 3 }, cultura: { n: 'Cultura', c: 1, loss: 1.5 },
  dinero: { n: 'Dinero', c: 2, loss: 3 }
} as const;
export type Need = keyof typeof NEEDS;
export const KEYS = Object.keys(NEEDS) as Need[];
export type Levels = Record<Need, number>;
export const COLORS = ['Salud', 'Felicidad', 'Dinero'];
/** Necesidades retiradas y la que las sustituye, para las reglas guardadas. */
export const RENAMED: Record<string, Need> = { sueno: 'vitalidad', sed: 'comida', bano: 'higiene', imagen: 'higiene', forma: 'salud', cura: 'salud', formacion: 'cultura', ahorro: 'dinero' };
export const rgb = (n: Levels): [number, number, number] => [0, 1, 2].map(c => { const k = KEYS.filter(q => NEEDS[q].c === c); return k.reduce((a, q) => a + n[q], 0) / k.length; }) as [number, number, number];
