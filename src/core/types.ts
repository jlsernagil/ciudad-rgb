/** Efecto sobre una persona: [salud, felicidad, dinero] = [rojo, verde, azul]. */
export type RGB = [number, number, number];
export type Citizen = 'circulo' | 'cuadrado' | 'triangulo' | 'estrella';
export type Level = 'ciudad' | 'complejo' | 'interior';
/** Puerta: columna, fila, dirección hacia fuera (dx, dy) y sentido. */
export type Port = [c: number, r: number, dx: number, dy: number, t: 'in' | 'out'];

interface Shape { id: string; name: string; desc: string; w: number; h: number; ports: Port[]; tint: string; cost: number }

/** Necesidades de una persona, de 0 (urgente) a 100 (cubierta). */
export type Need = 'comida' | 'sueno' | 'bano' | 'higiene' | 'ocio';
export type Needs = Record<Need, number>;

/** Elemento: la pieza más pequeña. Ocupa baldosas de una sala y resuelve algo concreto. */
export interface Element extends Shape {
  role: string; t: number; eff: RGB; seats: [number, number][]; furn: string;
  /** Valor producido por uso; se reparte entre salario e impuesto. */
  pay?: number;
  need?: Partial<Needs>;
  /** Tamaños posibles [ancho, alto]. El primero es el normal. */
  sizes?: [number, number][];
  /** Una sola plaza, mida lo que mida. */
  single?: boolean;
  /** Se puede usar por cualquier lado, no solo por el frente. */
  open?: boolean;
}
/** Tipo de sala: qué elementos admite. */
export interface RoomType { id: string; name: string; desc: string; tint: string; allows: string[]; w: number; h: number }
/** Sala colocada: un grupo de baldosas con forma de rectángulo, L o T. w y h son antes de girar. */
export interface Room { id: number; t: string; x: number; y: number; w: number; h: number; s: 0 | 1 | 2; r: number }
/** Paso del recorrido: qué papel se visita, cuántas veces y con qué probabilidad. */
export interface Step { role: string; n?: number; p?: number }

/** Edificio o complejo: se diseña por dentro y se usa cerrado en el nivel superior. */
export interface Kind extends Shape {
  level: 'edificio' | 'complejo';
  role: string;
  steps: Step[];
  /** Qué se puede colocar dentro: tipos de sala (edificio) o edificios (complejo). */
  parts: string[];
  /** Diseño inicial. Complejo: columnas de edificios. Edificio: [tipo de sala, cuántos elementos]. */
  base: string[][]; rooms: [string, number][];
  /** Vivienda: se mide viviendo en ella, no con visitas. */
  home?: boolean;
  energy?: number; food?: number; makes?: Partial<Record<'food' | 'saber' | 'defensa', number>>;
  /** Turistas por día que puede traer. */
  gate?: number;
  /** Solo se coloca dentro de complejos. */
  inner?: boolean;
}
export interface Transport extends Shape { mode: 'bus' | 'metro' | 'taxi'; seats: number; price: number }

export interface Item { id: number; t: string; bp?: string; x: number; y: number; r: number;
  /** Tamaño elegido, como posición en `sizes`. */
  n?: number }
/** Comportamiento medido de un diseño: lo único que el nivel superior necesita saber. */
export interface Profile {
  t: number; cap: number; perMin: number; eff: RGB; pay: number; price: number;
  /** Porcentaje del tiempo dedicado a servicio, a caminar y a hacer cola. */
  split: RGB; abandon: number; rounds: number;
  /** Solo viviendas: nivel medio de cada necesidad y nacimientos. */
  needs?: Needs; births?: number; ill?: number;
  /** Solo viviendas: porcentaje de salidas con retraso y horas libres por persona y día. */
  late?: number; free?: number;
}
export interface Blueprint {
  id: string; kind: string; name: string; W: number; H: number;
  items: Item[]; path: number[]; rooms: Room[]; doors: number[]; prof: Profile | null; missing: string[]; stale: boolean; seq: number;
}
export type Library = Record<string, Blueprint>;
