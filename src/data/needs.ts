// Los tres colores siguen siendo salud, felicidad y dinero. Cada uno es la media de sus necesidades.
export const NEEDS = {
  comida: { n: 'Comida', c: 0, loss: 6 }, sed: { n: 'Sed', c: 0, loss: 8 }, sueno: { n: 'Sueño', c: 0, loss: 5.5 }, bano: { n: 'Baño', c: 0, loss: 11 }, higiene: { n: 'Higiene', c: 0, loss: 4.5 }, forma: { n: 'Forma', c: 0, loss: 2 }, cura: { n: 'Curación', c: 0, loss: 1 },
  ocio: { n: 'Ocio', c: 1, loss: 5 }, compania: { n: 'Compañía', c: 1, loss: 3 }, calma: { n: 'Calma', c: 1, loss: 3 }, cultura: { n: 'Cultura', c: 1, loss: 1.5 },
  ahorro: { n: 'Ahorro', c: 2, loss: 3 }, formacion: { n: 'Formación', c: 2, loss: 1 }, imagen: { n: 'Imagen', c: 2, loss: 4 }
} as const;
export type Need = keyof typeof NEEDS;
export const KEYS = Object.keys(NEEDS) as Need[];
export type Levels = Record<Need, number>;
export const COLORS = ['Salud', 'Felicidad', 'Dinero'];
export const rgb = (n: Levels): [number, number, number] => [0, 1, 2].map(c => { const k = KEYS.filter(q => NEEDS[q].c === c); return k.reduce((a, q) => a + n[q], 0) / k.length; }) as [number, number, number];
