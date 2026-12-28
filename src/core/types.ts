/** Efecto sobre una persona: [salud, felicidad, dinero] = [rojo, verde, azul]. */
export type RGB = [number, number, number];
export type Citizen = 'circulo' | 'cuadrado' | 'triangulo' | 'estrella';
export type Level = 'ciudad' | 'complejo' | 'interior';
/** Puerta: columna, fila, dirección hacia fuera (dx, dy) y sentido. */
export type Port = [c: number, r: number, dx: number, dy: number, t: 'in' | 'out'];

interface Shape { id: string; name: string; desc: string; w: number; h: number; ports: Port[]; tint: string; cost: number }

/** Sala: la pieza más pequeña. Se coloca dentro de un edificio. */
export interface Room extends Shape {
  role: string; t: number; eff: RGB; seats: [number, number][]; furn: string;
  /** Fila (en celdas) del pasillo interno de la sala. */
  spine: number;
  /** Valor producido por uso; se reparte entre salario e impuesto. */
  pay?: number;
}
/** Paso del recorrido: qué papel se visita, cuántas veces y con qué probabilidad. */
export interface Step { role: string; n?: number; p?: number }

/** Edificio o complejo: se diseña por dentro y se usa cerrado en el nivel superior. */
export interface Kind extends Shape {
  level: 'edificio' | 'complejo';
  role: string;
  steps: Step[];
  /** Qué se puede colocar dentro: ids de salas (edificio) o de edificios (complejo). */
  parts: string[];
  /** Diseño inicial: columnas de piezas, de la entrada a la salida. */
  base: string[][];
  energy?: number; food?: number; makes?: Partial<Record<'food' | 'saber' | 'defensa', number>>;
  /** Turistas por día que puede traer. */
  gate?: number;
  /** Solo se coloca dentro de complejos. */
  inner?: boolean;
}
export interface Transport extends Shape { mode: 'bus' | 'metro' | 'taxi'; seats: number; price: number }

export interface Item { id: number; t: string; bp?: string; x: number; y: number; r: number }
/** Comportamiento medido de un diseño: lo único que el nivel superior necesita saber. */
export interface Profile {
  t: number; cap: number; perMin: number; eff: RGB; pay: number; price: number;
  /** Porcentaje del tiempo dedicado a servicio, a caminar y a hacer cola. */
  split: RGB; abandon: number; rounds: number;
}
export interface Blueprint {
  id: string; kind: string; name: string; W: number; H: number;
  items: Item[]; path: number[]; prof: Profile | null; missing: string[]; stale: boolean; seq: number;
}
export type Library = Record<string, Blueprint>;
