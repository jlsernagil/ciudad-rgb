// Tipos de ciudadano. Añadir uno es añadir una fila; el motor solo mira estas características.
export type Kind = 'residente' | 'visitante' | 'turista';
export interface Citizen {
  name: string;
  /** Vive en una pieza del plano: duerme en ella y vuelve cada noche. */
  home: boolean;
  /** Trabaja: el dinero le importa. */
  works: boolean;
  /** Duerme en cualquier sitio que ofrezca cama, como un hotel. */
  lodges: boolean;
  /** Aparece y desaparece por las estaciones. */
  gate: boolean;
  /** Noches que se queda, de mínimo a máximo. */
  nights: [number, number];
}
export const KINDS: Record<Kind, Citizen> = {
  residente: { name: 'Residente', home: true, works: true, lodges: false, gate: false, nights: [0, 0] },
  visitante: { name: 'Visitante', home: false, works: false, lodges: false, gate: false, nights: [0, 0] },
  turista: { name: 'Turista', home: false, works: false, lodges: true, gate: true, nights: [1, 3] }
};
/** Elementos por los que llega y se va gente de fuera. */
export const GATES = ['anden', 'tren', 'autobus', 'metro', 'avion', 'puerta-de-embarque', 'parada-de-bus', 'boca-de-metro'];
