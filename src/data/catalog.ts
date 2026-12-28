// Catálogo del juego. Aquí no hay lógica: añadir contenido es añadir datos.
import type { Citizen, Element, Kind, Port, RoomType, Transport } from '../core/types.ts';

/** Celdas interiores por cada celda que el edificio ocupa fuera. */
export const K = 4;
const LR = (w: number, s: number): Port[] => [[0, s, -1, 0, 'in'], [w - 1, s, 1, 0, 'out']];
const RED = '#fbdcd8', GREEN = '#d8f0da', BLUE = '#dae4fb', YEL = '#fbf0c8', GREY = '#e9ebed', VIO = '#e6e0f3', AQUA = '#d5eef2';

/** Elemento de w × h baldosas. Se usa desde el frente (abajo): ahí llega la línea de paso. */
const el = (id: string, name: string, desc: string, role: string, t: number, eff: Element['eff'], tint: string, cost: number, furn: string, o: Partial<Element> = {}): Element => {
  const w = o.w || 1, h = o.h || 1, seats = o.seats || Array.from({ length: w }, (_, i) => [i + .5, h / 2] as [number, number]);
  return { id, name, desc, role, t, eff, tint, cost, furn, w, h, seats, ports: Array.from({ length: w }, (_, i) => [[i, h - 1, 0, 1, 'in'], [i, h - 1, 0, 1, 'out']] as Port[]).flat(), pay: o.pay || 0, need: o.need };
};
export const ELEMENTS: Record<string, Element> = Object.fromEntries([
  // Vivienda
  el('cama', 'Cama', 'Para dormir una persona.', 'cama', 9, [30, 12, 0], YEL, 25, 'bed', { h: 2, need: { sueno: 100 } }),
  el('camadoble', 'Cama doble', 'Duermen dos. Si queda otra cama libre, la familia puede crecer.', 'cama', 9, [30, 14, 0], YEL, 45, 'double', { w: 2, h: 2, need: { sueno: 100 } }),
  el('inodoro', 'Inodoro', 'Cubre las ganas de ir al baño.', 'inodoro', 1.5, [0, 1, 0], AQUA, 15, 'toilet', { need: { bano: 100 } }),
  el('ducha', 'Ducha', 'Higiene completa.', 'ducha', 2.5, [2, 3, 0], AQUA, 25, 'shower', { need: { higiene: 100 } }),
  el('lavabo', 'Lavabo', 'Un poco de higiene, muy rápido.', 'ducha', 1, [1, 0, 0], AQUA, 10, 'sink', { need: { higiene: 35 } }),
  el('despensa', 'Despensa', 'Guarda ingredientes para 6 comidas. Se llena cada mañana.', 'despensa', .8, [0, 0, 0], RED, 20, 'shelf'),
  el('fogon', 'Cocina', 'Convierte ingredientes en comida.', 'fogon', 3, [0, 0, 0], RED, 30, 'stove'),
  el('mesa', 'Mesa', 'Un sitio para comer.', 'mesa', 4, [0, 3, 0], RED, 15, 'table', { need: { comida: 75 } }),
  el('sofa', 'Sofá', 'Descanso para dos. Con televisión en la sala, el doble de ocio.', 'sofa', 7, [0, 6, 0], GREEN, 30, 'sofa', { w: 2, need: { ocio: 40 } }),
  el('tv', 'Televisión', 'No se usa sola: mejora los sofás de su sala.', 'adorno', 0, [0, 0, 0], GREEN, 25, 'tv'),
  el('libros', 'Librería', 'Un rato de lectura.', 'sofa', 5, [0, 4, 0], GREEN, 15, 'shelf', { need: { ocio: 30 } }),
  // Servicios
  el('recepcion', 'Mostrador', 'Registra a quien entra.', 'recepcion', 1.5, [0, 0, 0], GREY, 10, 'desk'),
  el('espera', 'Silla de espera', 'Saca las colas del pasillo.', 'espera', 0, [0, 0, 0], GREY, 4, 'chair'),
  el('aseo', 'Aseo', 'Un alivio rápido.', 'aseo', 2.5, [3, 5, 0], AQUA, 8, 'toilet'),
  el('triaje', 'Puesto de triaje', 'Primera valoración.', 'triaje', 3, [6, 0, -3], RED, 15, 'desk'),
  el('consulta', 'Consulta', 'Diagnóstico y tratamiento.', 'consulta', 6, [34, 2, -10], RED, 25, 'desk'),
  el('camas', 'Cama de hospital', 'Recuperación larga.', 'camas', 13, [42, 4, -12], RED, 18, 'bed', { h: 2 }),
  el('barra', 'Barra', 'Se pide y se paga.', 'barra', 2, [0, 0, -12], BLUE, 12, 'desk'),
  el('mesas', 'Mesa de comedor', 'Se come sentado.', 'mesas', 7, [42, 9, 0], RED, 6, 'table'),
  el('fichar', 'Control', 'Entrada al turno.', 'fichar', 1, [0, 0, 0], GREY, 5, 'desk'),
  el('puestos', 'Banco de trabajo', 'Trabajo de taller.', 'puestos', 12, [-9, -8, 0], BLUE, 8, 'bench', { pay: 58 }),
  el('mesasof', 'Escritorio', 'Trabajo de oficina.', 'mesasof', 12, [-5, -11, 0], BLUE, 15, 'desk', { pay: 78 }),
  el('bancales', 'Bancal', 'Cultivo.', 'bancales', 11, [-6, 0, 0], GREEN, 8, 'plant', { pay: 42 }),
  el('turbina', 'Turbina', 'Genera energía.', 'turbina', 12, [-8, -7, 0], GREY, 15, 'bench', { pay: 60 }),
  el('almacen', 'Estantería', 'Entrega del trabajo.', 'almacen', 2, [-1, 0, 0], GREY, 10, 'shelf'),
  el('pupitres', 'Pupitre', 'Una clase.', 'pupitres', 11, [-3, -3, 0], VIO, 7, 'desk'),
  el('jardin', 'Banco con árbol', 'Un rato a la sombra.', 'jardin', 5, [3, 15, 0], GREEN, 5, 'tree'),
  el('taquilla', 'Taquilla', 'Venta de entradas.', 'taquilla', 1.5, [0, 0, -12], BLUE, 8, 'desk'),
  el('butacas', 'Butaca', 'Una sesión.', 'butacas', 11, [0, 44, 0], GREEN, 9, 'chair'),
  el('cabinas', 'Cabina', 'La atracción en sí.', 'cabinas', 6, [0, 24, 0], GREEN, 10, 'table'),
  el('pista', 'Puesto de instrucción', 'Ejercicio físico.', 'pista', 10, [4, -6, 0], RED, 8, 'bench', { pay: 40 }),
  el('mostrador', 'Facturación', 'Entrega de equipaje.', 'mostrador', 3, [0, -1, 0], GREY, 8, 'desk'),
  el('arcos', 'Arco de control', 'Control de seguridad.', 'arcos', 2.5, [0, -3, 0], GREY, 15, 'bench'),
  el('anden', 'Puerta de embarque', 'Subida y bajada.', 'anden', 4, [0, 0, 0], GREY, 5, 'chair')
].map(r => [r.id, r]));

const rt = (id: string, name: string, desc: string, tint: string, allows: string[], w = 3, h = 3): RoomType => ({ id, name, desc, tint, allows, w, h });
/** Una sala por cada elemento de servicio, y las de vivienda, que combinan varios. */
export const ROOMS: Record<string, RoomType> = Object.fromEntries([
  rt('pasillo', 'Pasillo', 'Solo suelo. Une las demás salas.', '#f4f5f6', [], 4, 1),
  rt('dormitorio', 'Dormitorio', 'Para camas y lectura.', YEL, ['cama', 'camadoble', 'libros'], 2, 3),
  rt('bano', 'Baño', 'Inodoro, ducha y lavabo.', AQUA, ['inodoro', 'ducha', 'lavabo'], 2, 2),
  rt('cocina', 'Cocina', 'Despensa para guardar, cocina para preparar y mesa si cabe.', RED, ['despensa', 'fogon', 'mesa'], 3, 2),
  rt('salon', 'Salón', 'Para comer y ver la televisión.', GREEN, ['mesa', 'sofa', 'tv', 'libros'], 3, 3),
  ...([['recepcion', 'Recepción'], ['espera', 'Sala de espera'], ['aseo', 'Aseos'], ['triaje', 'Triaje'], ['consulta', 'Consultas'], ['camas', 'Hospitalización'], ['barra', 'Barra'], ['mesas', 'Comedor'], ['fichar', 'Control'], ['puestos', 'Taller'], ['mesasof', 'Despachos'], ['bancales', 'Bancales'], ['turbina', 'Turbinas'], ['almacen', 'Almacén'], ['pupitres', 'Aula'], ['jardin', 'Jardín'], ['taquilla', 'Taquillas'], ['butacas', 'Sala de cine'], ['cabinas', 'Atracción'], ['pista', 'Pista'], ['mostrador', 'Mostradores'], ['arcos', 'Controles'], ['anden', 'Andenes']] as [string, string][]).map(([id, n]) => rt(id, n, ELEMENTS[id].desc, ELEMENTS[id].tint, id === 'espera' ? ['espera'] : [id, 'espera'], 3, ELEMENTS[id].h + 1))
].map(r => [r.id, r]));
/** Coste de cada baldosa de sala. */
export const TILE = 1;

type KD = Partial<Kind> & Pick<Kind, 'id' | 'name' | 'desc' | 'w' | 'h' | 'role' | 'steps' | 'base' | 'tint' | 'cost'>;
const uniq = (a: string[]) => [...new Set(a)];
/** Cuántos elementos tenía cada bloque del diseño inicial. */
const N: Record<string, number> = { mesas: 6, puestos: 6, mesasof: 4, bancales: 4, turbina: 4, pupitres: 6, jardin: 4, butacas: 8, cabinas: 8, pista: 6, anden: 8, camas: 4, mostrador: 3, cama: 6 };
const kind = (d: KD): Kind => { const rooms = d.rooms || d.base.flat().map(r => [r, N[r] || 2] as [string, number]); return { level: 'edificio', ports: LR(d.w, 1), parts: uniq(['pasillo', ...rooms.map(r => r[0]), 'espera', 'aseo']), ...d, base: [], rooms }; };
/** Vivienda: una sola puerta y las cinco salas de una casa. */
const home = (id: string, name: string, desc: string, w: number, h: number): Kind => ({ id, name, desc, w, h, level: 'edificio', role: 'dormir', home: true, tint: YEL, cost: 20, steps: [], base: [], rooms: [], parts: ['pasillo', 'dormitorio', 'bano', 'cocina', 'salon'], ports: [[0, 1, -1, 0, 'in'], [0, 1, -1, 0, 'out']] });
const cplx = (d: KD & { extra?: string[] }): Kind => ({
  level: 'complejo', parts: uniq([...d.base.flat(), 'parque', 'restaurante', ...(d.extra || [])]),
  ports: [...LR(d.w, 1), [0, d.h - 2, -1, 0, 'in'], [d.w - 1, d.h - 2, 1, 0, 'out']], ...d, rooms: []
});

export const KINDS: Record<string, Kind> = Object.fromEntries([
  home('estudio', 'Estudio', 'Vivienda mínima.', 2, 2),
  home('casa', 'Casa', 'Vivienda para una pareja o una familia pequeña.', 3, 2),
  home('casagrande', 'Casa grande', 'Vivienda para una familia numerosa.', 4, 3),
  kind({ id: 'consultorio', name: 'Consultorio', desc: 'Atiende a los enfermos de uno en uno.', w: 2, h: 2, role: 'salud', tint: RED, cost: 20, energy: 1, steps: [{ role: 'recepcion' }, { role: 'consulta' }], base: [], rooms: [['recepcion', 1], ['consulta', 1]] }),
  kind({ id: 'hotel', name: 'Hotel', desc: 'Donde duermen los turistas. Sin cama, se van al anochecer.', w: 5, h: 3, role: 'hotel', tint: YEL, cost: 90, energy: 1, steps: [{ role: 'recepcion' }, { role: 'cama' }], base: [], rooms: [['recepcion', 2], ['dormitorio', 6], ['dormitorio', 6]] }),
  kind({ id: 'restaurante', name: 'Restaurante', desc: 'Recupera salud. Gasta un víver por visita.', w: 4, h: 3, role: 'comida', tint: RED, cost: 40, energy: 1, food: 1, steps: [{ role: 'barra' }, { role: 'mesas' }, { role: 'aseo', p: .3 }], base: [['barra'], ['mesas', 'mesas'], ['aseo']] }),
  kind({ id: 'taller', name: 'Taller', desc: 'Trabajo para cualquiera.', w: 4, h: 3, role: 'trabajo', tint: BLUE, cost: 40, energy: 2, steps: [{ role: 'fichar' }, { role: 'puestos' }, { role: 'almacen' }], base: [['fichar'], ['puestos', 'puestos'], ['almacen']] }),
  kind({ id: 'oficina', name: 'Oficina', desc: 'Paga mejor y cansa la cabeza.', w: 4, h: 3, role: 'trabajo', tint: BLUE, cost: 80, energy: 2, steps: [{ role: 'recepcion' }, { role: 'mesasof' }, { role: 'aseo', p: .3 }], base: [['recepcion'], ['mesasof', 'mesasof', 'mesasof'], ['aseo']] }),
  kind({ id: 'huerta', name: 'Huerta', desc: 'Da trabajo y 3 víveres cada dos visitas', w: 4, h: 3, role: 'trabajo', tint: GREEN, cost: 30, makes: { food: 1.5 }, steps: [{ role: 'fichar' }, { role: 'bancales' }, { role: 'almacen' }], base: [['fichar'], ['bancales', 'bancales'], ['almacen']] }),
  kind({ id: 'central', name: 'Central', desc: 'Suma 10 de energía y da trabajo.', w: 4, h: 3, role: 'trabajo', tint: GREY, cost: 70, energy: -10, steps: [{ role: 'fichar' }, { role: 'turbina' }], base: [['fichar'], ['turbina', 'turbina']] }),
  kind({ id: 'escuela', name: 'Escuela', desc: 'Los cuadrados estudian. El saber mejora toda la producción.', w: 4, h: 3, role: 'estudio', tint: VIO, cost: 60, energy: 1, makes: { saber: 1 }, steps: [{ role: 'recepcion' }, { role: 'pupitres' }, { role: 'jardin', p: .4 }], base: [['recepcion'], ['pupitres', 'pupitres'], ['jardin']] }),
  kind({ id: 'clinica', name: 'Clínica', desc: 'Triaje, consulta y, a veces, hospitalización.', w: 4, h: 3, role: 'salud', tint: RED, cost: 70, energy: 2, steps: [{ role: 'triaje' }, { role: 'consulta' }, { role: 'camas', p: .35 }], base: [['triaje'], ['consulta', 'consulta', 'consulta'], ['camas']] }),
  kind({ id: 'parque', name: 'Parque', desc: 'Paseo gratis entre jardines.', w: 4, h: 3, role: 'ocio', tint: GREEN, cost: 20, steps: [{ role: 'jardin', n: 2 }], base: [['jardin', 'jardin'], ['jardin', 'jardin']] }),
  kind({ id: 'cine', name: 'Cine', desc: 'Mucha felicidad de una sentada.', w: 4, h: 3, role: 'ocio', tint: GREEN, cost: 60, energy: 2, steps: [{ role: 'taquilla' }, { role: 'butacas' }], base: [['taquilla'], ['butacas', 'butacas']] }),
  kind({ id: 'atraccion', name: 'Atracción', desc: 'Una noria, un tiovivo o una montaña rusa.', w: 4, h: 3, role: 'atraccion', tint: GREEN, cost: 60, energy: 2, inner: true, steps: [{ role: 'taquilla' }, { role: 'cabinas' }], base: [['taquilla'], ['cabinas', 'cabinas']] }),
  kind({ id: 'cuartel', name: 'Cuartel', desc: 'Entrena triángulos y suma defensa.', w: 4, h: 3, role: 'militar', tint: RED, cost: 80, energy: 1, makes: { defensa: 1 }, steps: [{ role: 'fichar' }, { role: 'pista' }, { role: 'aseo', p: .8 }], base: [['fichar'], ['pista', 'pista'], ['aseo']] }),
  kind({ id: 'estacion', name: 'Estación de tren', desc: 'Puerta de la ciudad: vecinos nuevos y hasta 8 turistas al día.', w: 4, h: 3, role: 'puerta', tint: GREY, cost: 120, gate: 8, steps: [{ role: 'taquilla' }, { role: 'anden' }], base: [['taquilla'], ['anden', 'anden']] }),
  kind({ id: 'urgencias', name: 'Urgencias', desc: 'Triaje y consulta rápidos.', w: 4, h: 3, role: 'urgencias', tint: RED, cost: 60, energy: 2, inner: true, steps: [{ role: 'triaje' }, { role: 'consulta' }], base: [['triaje', 'triaje'], ['consulta', 'consulta', 'consulta']] }),
  kind({ id: 'planta', name: 'Planta', desc: 'Hospitalización.', w: 4, h: 3, role: 'planta', tint: RED, cost: 60, energy: 1, inner: true, steps: [{ role: 'recepcion' }, { role: 'camas' }], base: [['recepcion'], ['camas', 'camas'], ['camas', 'camas']] }),
  kind({ id: 'facturacion', name: 'Facturación', desc: 'Primera parada del aeropuerto.', w: 4, h: 3, role: 'facturacion', tint: GREY, cost: 50, inner: true, energy: 1, steps: [{ role: 'mostrador' }], base: [['mostrador', 'mostrador'], ['mostrador', 'mostrador']] }),
  kind({ id: 'seguridad', name: 'Seguridad', desc: 'El embudo de todo aeropuerto.', w: 4, h: 3, role: 'seguridad', tint: GREY, cost: 50, inner: true, energy: 1, steps: [{ role: 'arcos' }], base: [['arcos', 'arcos', 'arcos'], ['arcos', 'arcos', 'arcos']] }),
  kind({ id: 'embarque', name: 'Embarque', desc: 'Puertas de salida.', w: 4, h: 3, role: 'embarque', tint: GREY, cost: 60, inner: true, energy: 1, steps: [{ role: 'anden' }], base: [['anden', 'anden'], ['anden', 'anden']] }),
  cplx({ id: 'atracciones', name: 'Parque de atracciones', desc: 'Tres atracciones por visita y algo de comer.', w: 7, h: 5, role: 'ocio', tint: GREEN, cost: 120, steps: [{ role: 'atraccion', n: 3 }, { role: 'comida', p: .6 }], base: [['atraccion', 'atraccion', 'atraccion'], ['atraccion', 'atraccion', 'atraccion'], ['restaurante', 'restaurante']] }),
  cplx({ id: 'hospital', name: 'Hospital', desc: 'Urgencias y planta trabajando juntas.', w: 6, h: 5, role: 'salud', tint: RED, cost: 120, steps: [{ role: 'urgencias' }, { role: 'planta', p: .4 }], base: [['urgencias', 'urgencias'], ['planta', 'planta']] }),
  cplx({ id: 'campus', name: 'Campus', desc: 'Clases, comida y jardines.', w: 6, h: 5, role: 'estudio', tint: VIO, cost: 120, makes: { saber: 3 }, steps: [{ role: 'estudio' }, { role: 'comida', p: .5 }, { role: 'ocio', p: .5 }], base: [['escuela', 'escuela', 'escuela'], ['restaurante', 'parque']] }),
  cplx({ id: 'aeropuerto', name: 'Aeropuerto', desc: 'Hasta 24 turistas al día.', w: 7, h: 5, role: 'puerta', tint: GREY, cost: 200, gate: 24, steps: [{ role: 'facturacion' }, { role: 'seguridad' }, { role: 'embarque' }], base: [['facturacion', 'facturacion'], ['seguridad', 'seguridad'], ['embarque', 'embarque']] })
].map(k => [k.id, k]));

const stop = (id: string, name: string, desc: string, w: number, h: number, mode: Transport['mode'], seats: number, price: number, cost: number): Transport =>
  ({ id, name, desc, w, h, mode, seats, price, cost, tint: '#fff', ports: [[0, h - 1, 0, 1, 'in'], [w - 1, h - 1, 0, 1, 'out']] });
export const TRANSPORT: Record<string, Transport> = {
  bus: stop('bus', 'Parada de bus', 'Junto a una calle. Con dos o más circulan autobuses.', 1, 1, 'bus', 8, 2, 40),
  taxi: stop('taxi', 'Parada de taxi', 'Junto a una calle. Lleva a la puerta, pero es caro.', 1, 1, 'taxi', 4, 9, 40),
  metro: stop('metro', 'Metro', 'Une todas sus estaciones por debajo, sin atascos.', 2, 2, 'metro', 16, 3, 180)
};

export interface Road { name: string; v: number; car: number; cost: number }
/** Tipos de camino por nivel. v: a pie; car: vehículos (0 = no pasan). */
export const ROADS: Record<'inside' | 'city', Road[]> = {
  inside: [{ name: '', v: 0, car: 0, cost: 0 }, { name: 'Pasillo', v: 3.2, car: 0, cost: 1 }, { name: 'Cinta rápida', v: 5.5, car: 0, cost: 5 }],
  city: [{ name: '', v: 0, car: 0, cost: 0 }, { name: 'Sendero', v: 2, car: 0, cost: 1 }, { name: 'Calle', v: 2.2, car: 6, cost: 4 }]
};

/** Tipos de ciudadano. bonus: qué busca y a qué horas; w: cuánto valora salud, felicidad y dinero. */
export const CITIZENS: Record<Citizen, { name: string; desc: string; bonus: Record<string, [from: number, to: number, value: number]>; w: [number, number, number]; share: number }> = {
  circulo: { name: 'Trabajador', desc: 'Trabaja de día y descansa por la tarde.', bonus: { trabajo: [7, 17, .9], ocio: [16, 21, .35] }, w: [1, 1, 1], share: .7 },
  cuadrado: { name: 'Estudiante', desc: 'Va a clase por la mañana.', bonus: { estudio: [7.5, 15, 1.1], ocio: [15, 21, .4], trabajo: [15, 19, .2] }, w: [1, 1, .6], share: .2 },
  triangulo: { name: 'Militar', desc: 'Se entrena en el cuartel.', bonus: { militar: [7, 16, 1], ocio: [16, 21, .3] }, w: [1, 1, .8], share: .1 },
  estrella: { name: 'Turista', desc: 'Viene a gastar. Si se va feliz, mejora la reputación.', bonus: { ocio: [8, 21, .6], comida: [8, 21, .2] }, w: [1, 1.3, -.15], share: 0 }
};
