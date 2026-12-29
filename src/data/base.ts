// Sistemas de serie, dibujados con texto. También sirven de ejemplo.
import { clean, empty, link, grid, orient, step, type Item, type Library, type Plan, type PlanType } from '../core/plan.ts';
/** Construye un plano: elementos [id, x, y, giro, largo, minutos] y recorridos como "x,y dddrru…" con d, u, l, r.
 * Puertas: [x, y] si se entra y se sale por el mismo sitio del lado izquierdo; sin nada, de izquierda a derecha. */
export function draw(id: string, name: string, type: PlanType, W: number, H: number, items: [string, number, number, number?, number?, number?][], lines: string[], lib: Library, doors?: number[]): Plan {
  const p = empty(id, name, type, W, H); if (doors) { p.in = doors[1] * W + doors[0]; if (doors.length > 2) { p.exit = doors[3] * W + doors[2]; p.outD = 0; } else p.exit = p.in; } else { p.exit = p.in + W - 1; p.outD = 0; }
  for (const [t, x, y, r = 0, n, m] of items) { const it: Item = { id: p.seq++, x, y, r }; if (lib[t]) it.sys = t; else it.t = t; if (n) it.n = n; if (m) it.m = m; p.items.push(it); }
  // Primero las líneas; después cada pieza se orienta en el sentido de la suya
  const run = (f: (c: number, d: number) => void) => { for (const l of lines) { const [at, path] = l.split(' '), [x, y] = at.split(',').map(Number); let c = y * W + x; for (const m of path.matchAll(/(\d*)([rdlu])/g)) for (let i = 0; i < +(m[1] || 1); i++) { const d = 'rdlu'.indexOf(m[2]); f(c, d); c = step(p, c, d); } } };
  run((c, d) => { p.out[c] |= 1 << d; }); orient(p, lib); p.out.fill(0); const g = grid(p, lib);
  run((c, d) => { const n = g[c], q = g[step(p, c, d)]; if (n && q && n.it === q.it) return; if (!link(p, c, d, g)) throw new Error(`${id}: línea cortada en ${c % W},${Math.floor(c / W)} hacia ${'rdlu'[d]}`); }); clean(p, lib); return p;
}
type Items = Parameters<typeof draw>[5];
/** Elementos iguales en paralelo, cada uno con su desvío: es la forma más simple de evitar una cola única. */
const comb = (t: string, xs: number[], y: number, r = 0): Items => xs.map(x => [t, x, y, r]);
/** Manzanas: calles dobles en vertical y una arriba que las une. Cada pieza cuelga de la calle de su izquierda; si es de paso, sale a la siguiente. */
export function blocks(id: string, name: string, rows: string[][], ys: number[], gap: number, lib: Library): Plan {
  const p = empty(id, name, 'barrio', 24, 16); rows.forEach((r, j) => r.forEach((sys, i) => p.items.push({ id: p.seq++, sys, x: gap * i + 1, y: ys[j], r: 0 })));
  const g = grid(p, lib), both = (x: number, y: number, d: number) => { const c = y * p.W + x; if (link(p, c, d, g)) link(p, step(p, c, d), (d + 2) % 4, g); }; let last = 0;
  for (const it of p.items) { const q = lib[it.sys!], y = it.y + Math.floor(Math.floor(q.in / q.W) / 4), w = Math.ceil(q.W / 4), x = it.x - 1; last = Math.max(last, x); for (let k = 0; k < y; k++) both(x, k, 1); link(p, y * p.W + x, 0, g); if (q.exit === q.in) link(p, y * p.W + it.x, 2, g); else { const z = it.x + w - 1; for (let k = z; k < x + gap; k++) link(p, y * p.W + k, 0, g); last = Math.max(last, x + gap); for (let k = 0; k < y; k++) both(x + gap, k, 1); } }
  for (let x = 0; x < last; x++) both(x, 0, 0); return p;
}
/** Los sistemas de serie se crean en orden, porque unos usan a otros. */
export const BASE: ((lib: Library) => Plan)[] = [
  l => draw('bano', 'Baño sencillo', 'estancia', 5, 3, [['inodoro', 1, 1], ['ducha', 2, 1, 0, 0, 4], ['lavabo', 3, 1]], ['0,1 4r'], l),
  l => draw('cocina', 'Cocina con mesa', 'estancia', 6, 3, [['nevera', 1, 1], ['microondas', 2, 1], ['mesa', 4, 0], ['silla', 4, 1]], ['0,1 5r'], l),
  l => draw('estudio', 'Estudio', 'vivienda', 9, 7, [['inodoro', 2, 1], ['ducha', 3, 1], ['nevera', 5, 1], ['vitroceramica', 6, 1], ['mesa', 7, 0], ['silla', 7, 1], ['sillon', 6, 5], ['television', 5, 6], ['lavabo', 4, 5], ['armario', 3, 5], ['cama-individual', 2, 5, 2]], ['0,3 r2u7r2d2d7l2u', '1,3 l'], l, [0, 3]),
  l => draw('casa', 'Casa para tres', 'vivienda', 13, 9, [...comb('inodoro', [2, 3], 1), ['lavabo', 4, 1], ...comb('ducha', [5, 6], 1), ['nevera', 8, 2], ['vitroceramica', 9, 2], ['mesa', 10, 1, 0, 2], ['silla', 10, 2], ['silla', 11, 2], ['sofa', 10, 6], ['television', 10, 5], ['armario', 8, 6], ...comb('cama-individual', [2, 4, 6], 7, 1)],
    ['0,4 r2u11r4d11l2u', '1,4 l', '2,2 2u5r2d', '3,2 2u', '4,2 2u', '5,2 2u', '6,2 2u', '6,6 2d5l2u', '4,6 2d', '2,6 2d'], l, [0, 4]),
  l => draw('cafeteria', 'Cafetería', 'servicio', 10, 5, [['barra-de-cafe', 1, 2, 0, 2], ...comb('taburete-de-barra', [4, 5, 6, 7], 1), ...comb('mesa-de-cafe', [4, 5, 6, 7], 3)], ['0,2 9r', '4,2 2u5r2d', '5,2 2u', '6,2 2u', '7,2 2u', '4,2 2d5r2u', '5,2 2d', '6,2 2d', '7,2 2d'], l),
  l => draw('comedor', 'Comedor de menú', 'servicio', 12, 7, [['barra-de-pedidos', 1, 3, 0, 2], ...[4, 6, 8].flatMap(x => [['mesa-de-restaurante', x + 1, 2], ['silla-de-restaurante', x, 2], ['mesa-de-restaurante', x + 1, 4], ['silla-de-restaurante', x, 4]] as Items), ['silla-de-restaurante', 10, 2], ['silla-de-restaurante', 10, 4]], ['0,3 11r', ...[4, 6, 8, 10].flatMap(x => [`${x},3 2u`, `${x},3 2d`]), '4,1 7r2d', '4,5 7r2u'], l),
  l => draw('taller', 'Taller', 'servicio', 12, 5, [['torno-de-fichar', 1, 2], ...comb('banco-de-trabajo', [3, 4, 5, 6, 7, 8, 9], 1), ...comb('banco-de-trabajo', [3, 4, 5, 6, 7, 8, 9], 3)], ['0,2 11r', ...[3, 4, 5, 6, 7, 8, 9].flatMap(x => [`${x},2 2u`, `${x},2 2d`]), '3,0 8r2d', '3,4 8r2u'], l),
  l => draw('parque', 'Parque', 'servicio', 12, 7, [['fuente-de-agua', 1, 3], ['fuente', 8, 1], ['banco-de-jardin', 3, 1, 3], ['banco-de-jardin', 5, 1, 3], ['banco-de-jardin', 7, 1, 3], ...comb('mesa-de-juegos', [3, 5, 7, 9], 4), ['arbol', 4, 4], ['arbol', 8, 4]], ['0,3 11r', ...[3, 5, 7].map(x => `${x},3 3u`), '3,0 7r3d', ...[3, 5, 7, 9].map(x => `${x},3 2d`), '3,5 8r2u'], l),
  l => draw('consultorio', 'Consultorio', 'servicio', 10, 5, [['mostrador-de-citas', 1, 2], ...comb('consulta-general', [3, 4], 1), ...comb('consulta-general', [3, 4], 3), ['farmacia', 7, 2]], ['0,2 9r', '3,2 2u3r2d', '4,2 2u', '3,2 2d3r2u', '4,2 2d'], l),
  l => draw('cine', 'Cine de barrio', 'servicio', 12, 5, [['taquilla', 1, 2], ...comb('butaca-de-cine', [3, 4, 5, 6, 7, 8, 9], 1), ...comb('butaca-de-cine', [3, 4, 5, 6, 7, 8, 9], 3)], ['0,2 11r', ...[3, 4, 5, 6, 7, 8, 9].flatMap(x => [`${x},2 2u`, `${x},2 2d`]), '3,0 8r2d', '3,4 8r2u'], l),
  l => draw('hotel', 'Hotel', 'servicio', 10, 5, [['recepcion-de-hotel', 1, 2], ...comb('habitacion-sencilla', [3, 5, 7], 3, 1), ...comb('habitacion-sencilla', [2, 4, 6], 1, 3)], ['0,2 9r', '3,2 2u5r2d', '5,2 2u', '7,2 2u', '3,2 2d6r2u', '5,2 2d', '7,2 2d'], l),
  l => draw('estacion', 'Estación', 'servicio', 10, 5, [['maquina-de-billetes', 1, 2], ['tren', 4, 1], ['maquina-de-vending', 4, 3], ['puesto-de-helados', 6, 3]], ['0,2 9r', '3,2 u5rd', '3,2 d5ru'], l),
  l => draw('feria', 'Parque de atracciones', 'servicio', 12, 7, [['taquilla', 1, 3], ['tiovivo', 3, 0], ['caida-libre', 6, 1], ['casa-del-terror', 8, 0], ['montana-rusa', 3, 4], ['puesto-de-helados', 7, 5], ['fotomaton', 8, 5]], ['0,3 11r', '2,3 2u8r2d', '2,3 2d8r2u'], l),
  l => draw('barrio', 'Barrio de cuatro', 'barrio', 18, 11, [['casa', 2, 2], ['estudio', 8, 2], ['taller', 13, 2], ['comedor', 13, 7, 2], ['parque', 8, 7, 2], ['cafeteria', 3, 7, 2]],
    ['0,1 17r8d17l8u', '1,1 2dr', '2,3 l2u', '7,1 dr', '8,2 lu', '12,1 dr', '15,2 ru', '16,9 ul', '13,8 ld', '11,9 ul', '8,8 ld', '6,9 ul', '3,8 ld'], l, [0, 5]),
  l => draw('aeropuerto', 'Aeropuerto', 'servicio', 19, 7, [['maquina-de-billetes', 1, 2], ['maquina-de-billetes', 1, 4], ...[1, 3, 5].map(y => ['facturacion', 4, y] as [string, number, number]), ['arco-de-seguridad', 7, 2], ['arco-de-seguridad', 7, 4], ['bano-publico', 9, 1], ['puerta-de-embarque', 11, 3], ['avion', 13, 1]],
    ['0,3 u2rd', '0,3 d2ru', '2,3 r', '3,3 2u2r2d', '3,3 2r', '3,3 2d2r2u', '5,3 r', '6,3 u2rd', '6,3 d2ru', '8,3 10r', '8,3 2u2r2d'], l),
  // De aquí en adelante, zonas dentro de zonas. Todas miden 24 × 16, así que cualquiera cabe en la siguiente
  l => blocks('residencial', 'Barrio residencial', [['casa', 'casa', 'casa', 'casa'], ['casa', 'casa', 'casa', 'casa'], ['casa', 'casa', 'casa', 'casa'], ['cafeteria', 'parque', 'consultorio']], [1, 5, 9, 13], 6, l),
  l => blocks('poligono', 'Polígono industrial', [['taller', 'taller', 'taller'], ['taller', 'taller', 'taller'], ['taller', 'comedor', 'taller'], ['taller', 'taller', 'taller'], ['taller', 'cafeteria', 'taller']], [1, 4, 7, 10, 13], 6, l),
  l => blocks('centro', 'Centro', [['estacion', 'hotel', 'hotel'], ['comedor', 'cafeteria', 'comedor'], ['cine', 'feria', 'cine'], ['parque', 'consultorio', 'parque'], ['comedor', 'hotel', 'cafeteria']], [1, 4, 7, 10, 13], 6, l),
  l => blocks('ciudad', 'Ciudad', [['residencial', 'centro', 'residencial'], ['residencial', 'poligono', 'residencial'], ['residencial', 'centro', 'poligono']], [1, 6, 11], 8, l),
  l => blocks('region', 'Región', Array(3).fill(Array(3).fill('ciudad')), [1, 6, 11], 8, l),
  l => blocks('pais', 'País', Array(3).fill(Array(3).fill('region')), [1, 6, 11], 8, l),
  l => blocks('continente', 'Continente', Array(3).fill(Array(3).fill('pais')), [1, 6, 11], 8, l),
  l => blocks('planeta', 'Planeta', Array(3).fill(Array(3).fill('continente')), [1, 6, 11], 8, l)
];
