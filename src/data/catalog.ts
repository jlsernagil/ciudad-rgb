// Catálogo del juego. Aquí no hay lógica: añadir contenido es añadir datos.
import type { Citizen, Kind, Port, Room, Transport } from '../core/types.ts';

/** Celdas interiores por cada celda que el edificio ocupa fuera. */
export const K = 4;
const LR = (w: number, s: number): Port[] => [[0, s, -1, 0, 'in'], [w - 1, s, 1, 0, 'out']];
const top = (...xs: number[]): [number, number][] => xs.map(x => [x, .6]);
const both = (...xs: number[]): [number, number][] => xs.flatMap(x => [[x, .6], [x, 2.4]] as [number, number][]);
const RED = '#fbdcd8', GREEN = '#d8f0da', BLUE = '#dae4fb', YEL = '#fbf0c8', GREY = '#e9ebed', VIO = '#e6e0f3';

const room = (id: string, name: string, desc: string, w: number, h: number, seats: [number, number][], role: string, t: number, eff: Room['eff'], tint: string, cost: number, furn: string, pay = 0): Room =>
  ({ id, name, desc, w, h, seats, role, t, eff, tint, cost, furn, pay, spine: h - (h > 2 ? 2 : 1), ports: LR(w, h - (h > 2 ? 2 : 1)) });

export const ROOMS: Record<string, Room> = Object.fromEntries([
  room('recepcion', 'Recepción', 'Registra a quien entra.', 2, 2, top(.6, 1.4), 'recepcion', 1.5, [0, 0, 0], GREY, 20, 'desk'),
  room('espera', 'Sala de espera', 'Saca las colas del pasillo.', 3, 2, top(.45, 1.15, 1.85, 2.55), 'espera', 0, [0, 0, 0], GREY, 15, 'chair'),
  room('aseo', 'Aseo', 'Un alivio rápido.', 2, 2, top(.6, 1.4), 'aseo', 2.5, [3, 5, 0], YEL, 15, 'chair'),
  room('triaje', 'Triaje', 'Primera valoración.', 2, 2, top(.6, 1.4), 'triaje', 3, [6, 0, -3], RED, 30, 'desk'),
  room('consulta', 'Consulta', 'Diagnóstico y tratamiento.', 3, 2, top(.7, 2.3), 'consulta', 6, [34, 2, -10], RED, 50, 'desk'),
  room('camas', 'Hospitalización', 'Recuperación larga.', 3, 3, both(.7, 2.3), 'camas', 13, [42, 4, -12], RED, 60, 'bed'),
  room('barra', 'Barra', 'Se pide y se paga.', 3, 2, top(.7, 2.3), 'barra', 2, [0, 0, -12], BLUE, 25, 'desk'),
  room('mesas', 'Mesas', 'Se come sentado.', 3, 3, both(.6, 1.5, 2.4), 'mesas', 7, [42, 9, 0], RED, 35, 'table'),
  room('fichar', 'Control', 'Entrada al turno.', 2, 2, top(.6, 1.4), 'fichar', 1, [0, 0, 0], GREY, 10, 'desk'),
  room('puestos', 'Puestos', 'Trabajo de taller.', 3, 3, both(.6, 1.5, 2.4), 'puestos', 12, [-9, -8, 0], BLUE, 45, 'bench', 58),
  room('mesasof', 'Despachos', 'Trabajo de oficina.', 3, 3, both(.7, 2.3), 'mesasof', 12, [-5, -11, 0], BLUE, 60, 'desk', 78),
  room('bancales', 'Bancales', 'Cultivo.', 3, 3, both(.7, 2.3), 'bancales', 11, [-6, 0, 0], GREEN, 30, 'plant', 42),
  room('turbina', 'Turbina', 'Genera energía.', 3, 3, both(.7, 2.3), 'turbina', 12, [-8, -7, 0], GREY, 60, 'bench', 60),
  room('almacen', 'Almacén', 'Entrega del trabajo.', 2, 2, top(.6, 1.4), 'almacen', 2, [-1, 0, 0], GREY, 20, 'chair'),
  room('pupitres', 'Aula', 'Una clase.', 3, 3, both(.6, 1.5, 2.4), 'pupitres', 11, [-3, -3, 0], VIO, 40, 'desk'),
  room('jardin', 'Jardín', 'Bancos y sombra.', 3, 3, both(.7, 2.3), 'jardin', 5, [3, 15, 0], GREEN, 20, 'tree'),
  room('dormitorio', 'Dormitorio', 'Dos camas.', 2, 3, both(1), 'dormitorio', 9, [30, 12, 0], YEL, 25, 'bed'),
  room('taquilla', 'Taquilla', 'Venta de entradas.', 2, 2, top(.6, 1.4), 'taquilla', 1.5, [0, 0, -12], BLUE, 15, 'desk'),
  room('butacas', 'Sala de cine', 'Una sesión.', 4, 3, both(.5, 1.5, 2.5, 3.5), 'butacas', 11, [0, 44, 0], GREEN, 70, 'chair'),
  room('cabinas', 'Cabinas', 'La atracción en sí.', 4, 3, both(.5, 1.5, 2.5, 3.5), 'cabinas', 6, [0, 24, 0], GREEN, 80, 'table'),
  room('pista', 'Pista', 'Instrucción física.', 4, 3, both(.6, 2, 3.4), 'pista', 10, [4, -6, 0], RED, 50, 'bench', 40),
  room('mostrador', 'Mostradores', 'Facturación de equipaje.', 3, 2, top(.45, 1.5, 2.55), 'mostrador', 3, [0, -1, 0], GREY, 25, 'desk'),
  room('arcos', 'Arcos de control', 'Control de seguridad.', 3, 2, top(.7, 2.3), 'arcos', 2.5, [0, -3, 0], GREY, 30, 'bench'),
  room('anden', 'Andén', 'Subida y bajada.', 4, 3, both(.5, 1.5, 2.5, 3.5), 'anden', 4, [0, 0, 0], GREY, 40, 'chair')
].map(r => [r.id, r]));

type KD = Partial<Kind> & Pick<Kind, 'id' | 'name' | 'desc' | 'w' | 'h' | 'role' | 'steps' | 'base' | 'tint' | 'cost'>;
const uniq = (a: string[]) => [...new Set(a)];
const kind = (d: KD): Kind => ({ level: 'edificio', ports: LR(d.w, 1), parts: uniq([...d.base.flat(), 'espera', 'aseo']), ...d });
const cplx = (d: KD & { extra?: string[] }): Kind => ({
  level: 'complejo', parts: uniq([...d.base.flat(), 'parque', 'restaurante', ...(d.extra || [])]),
  ports: [...LR(d.w, 1), [0, d.h - 2, -1, 0, 'in'], [d.w - 1, d.h - 2, 1, 0, 'out']], ...d
});

export const KINDS: Record<string, Kind> = Object.fromEntries([
  kind({ id: 'casa', name: 'Casa', desc: 'Aquí duermen los vecinos: tantos como camas.', w: 3, h: 3, role: 'dormir', tint: YEL, cost: 30, steps: [{ role: 'aseo', p: .7 }, { role: 'dormitorio' }], base: [['aseo'], ['dormitorio', 'dormitorio']] }),
  kind({ id: 'hotel', name: 'Hotel', desc: 'Donde duermen los turistas. Sin cama, se van al anochecer.', w: 5, h: 3, role: 'hotel', tint: YEL, cost: 90, energy: 1, steps: [{ role: 'recepcion' }, { role: 'dormitorio' }], base: [['recepcion'], ['dormitorio', 'dormitorio', 'dormitorio'], ['dormitorio', 'dormitorio', 'dormitorio']] }),
  kind({ id: 'restaurante', name: 'Restaurante', desc: 'Recupera salud. Gasta un víver por visita.', w: 4, h: 3, role: 'comida', tint: RED, cost: 40, energy: 1, food: 1, steps: [{ role: 'barra' }, { role: 'mesas' }, { role: 'aseo', p: .3 }], base: [['barra'], ['mesas', 'mesas'], ['aseo']] }),
  kind({ id: 'taller', name: 'Taller', desc: 'Trabajo para cualquiera.', w: 4, h: 3, role: 'trabajo', tint: BLUE, cost: 40, energy: 2, steps: [{ role: 'fichar' }, { role: 'puestos' }, { role: 'almacen' }], base: [['fichar'], ['puestos', 'puestos'], ['almacen']] }),
  kind({ id: 'oficina', name: 'Oficina', desc: 'Paga mejor y cansa la cabeza.', w: 4, h: 3, role: 'trabajo', tint: BLUE, cost: 80, energy: 2, steps: [{ role: 'recepcion' }, { role: 'mesasof' }, { role: 'aseo', p: .3 }], base: [['recepcion'], ['mesasof', 'mesasof', 'mesasof'], ['aseo']] }),
  kind({ id: 'huerta', name: 'Huerta', desc: 'Da trabajo y 1 víver por visita', w: 4, h: 3, role: 'trabajo', tint: GREEN, cost: 30, makes: { food: 1 }, steps: [{ role: 'fichar' }, { role: 'bancales' }, { role: 'almacen' }], base: [['fichar'], ['bancales', 'bancales'], ['almacen']] }),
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
