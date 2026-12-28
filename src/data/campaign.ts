// Encargos: acompañan al jugador desde una habitación para una persona hasta la ciudad.
import type { Blueprint, Profile } from '../core/types.ts';

export interface Ctx { bp: Blueprint; prof: Profile | null; cost: number; tiles: number }
export interface Goal { text: string; ok(c: Ctx): boolean }
export interface Task { id: string; title: string; story: string; hint: string; kind: string; design: string; name: string; dwellers?: number; rooms: string[]; elements: string[]; goals: Goal[]; reward: number }
const has = (c: Ctx, ...t: string[]) => t.every(e => c.bp.items.some(i => i.t === e));
const put = (text: string, ...t: string[]): Goal => ({ text, ok: c => has(c, ...t) });
const need = (k: 'comida' | 'sueno' | 'bano' | 'higiene' | 'ocio', n: string, v: number): Goal => ({ text: `${n}: ${v} o más de media`, ok: c => (c.prof?.needs?.[k] || 0) >= v });
const cost = (v: number): Goal => ({ text: `Coste máximo: ${v}`, ok: c => c.cost <= v });
const area = (v: number): Goal => ({ text: `Como mucho ${v} baldosas`, ok: c => c.tiles > 0 && c.tiles <= v });
const punctual = (v: number): Goal => ({ text: v ? `Retrasos por la mañana: ${v} % como mucho` : 'Nadie sale tarde a trabajar', ok: c => c.prof?.late !== undefined && c.prof.late <= v });
const free = (v: number): Goal => ({ text: `${String(v).replace('.', ',')} horas libres al día por persona`, ok: c => (c.prof?.free || 0) >= v });
const flow = (v: number): Goal => ({ text: `Atiende a ${v} personas por minuto`, ok: c => (c.prof?.perMin || 0) >= v });
const eff = (v: number): Goal => ({ text: `Eficiencia del ${v} % o más`, ok: c => (c.prof?.split[0] || 0) >= v });

const SMALL = ['pasillo', 'dormitorio', 'bano'], HOME = [...SMALL, 'cocina', 'salon'];
const E1 = ['cama', 'inodoro'], E2 = [...E1, 'lavabo', 'ducha'], E3 = [...E2, 'nevera', 'fogon', 'mesa', 'silla'], E4 = [...E3, 'sofa', 'tv'], E5 = [...E4, 'armario', 'despensa', 'banera', 'libros'], E6 = [...E5, 'camadoble'];
const mine = { kind: 'estudio', design: 'mi-estudio', name: 'Mi estudio', dwellers: 1 }, ours = { kind: 'casa', design: 'mi-casa', name: 'Mi casa', dwellers: 2, rooms: HOME, elements: E6 };
export const TASKS: Task[] = [
  { ...mine, id: 'techo', title: 'Un techo para Ana', reward: 200, rooms: SMALL, elements: E1,
    story: 'Ana sale de trabajar y solo quiere llegar, ir al baño y acostarse.', hint: 'Pon un pasillo en la entrada, un dormitorio y un baño. Dentro, la cama y el inodoro.',
    goals: [put('Una cama y un inodoro', 'cama', 'inodoro'), need('sueno', 'Sueño', 38), area(16)] },
  { ...mine, id: 'aseo', title: 'Salir como nueva', reward: 200, rooms: SMALL, elements: E2,
    story: 'Al llegar, una ducha. Antes de dormir y después de levantarse, los dientes.', hint: 'El lavabo ocupa 1 baldosa. La ducha puede ser de 1 o de 4.',
    goals: [put('Lavabo y ducha', 'lavabo', 'ducha'), need('higiene', 'Higiene', 70), punctual(0)] },
  { ...mine, id: 'cocina', title: 'Cena y desayuno', reward: 300, rooms: [...SMALL, 'cocina'], elements: E3,
    story: 'Cenar es una cadena: nevera, cocina y mesa. El desayuno va directo de la nevera a la mesa, y el reloj corre.', hint: 'La mesa necesita al menos una silla pegada. Se admite una por lado.',
    goals: [put('Nevera, cocina, mesa y silla', 'nevera', 'fogon', 'mesa', 'silla'), need('comida', 'Comida', 60), punctual(0)] },
  { ...mine, id: 'libre', title: 'Tiempo para la tele', reward: 300, rooms: HOME, elements: E4,
    story: 'Todo lo que Ana no pierda en pasillos lo gana en el sofá.', hint: 'Con televisión en la misma sala, el sofá descansa el doble.',
    goals: [put('Sofá y televisión', 'sofa', 'tv'), free(2.5), need('ocio', 'Ocio', 50), punctual(0)] },
  { ...mine, id: 'justo', title: 'Lo mismo en menos', reward: 400, rooms: HOME, elements: E5,
    story: 'Ana quiere vestirse en casa y pagar menos alquiler. Toca apretar.', hint: 'Las salas en L y T aprovechan los rincones. Una cocina con mesa puede ahorrarte sala.',
    goals: [put('Un armario', 'armario'), area(36), cost(265), free(2.5), punctual(0)] },
  { ...ours, id: 'pareja', title: 'Dos en casa', reward: 400,
    story: 'Luis se muda con Ana. A las siete de la mañana, los dos quieren el mismo baño.', hint: 'Duplica solo lo que haga cola. El lavabo puede medir hasta 3 baldosas.',
    goals: [put('Una cama doble', 'camadoble'), punctual(20), free(2.2), cost(370)] },
  { ...ours, id: 'familia', title: 'Uno más', reward: 400,
    story: 'La familia solo crece si duermen juntos y hay una cama libre en otra habitación.', hint: 'Añade un segundo dormitorio con una cama individual, y sitio en la mesa.',
    goals: [put('Una cama libre', 'cama'), { text: 'Nace un hijo', ok: c => (c.prof?.births || 0) > 0 }, need('comida', 'Comida', 50), punctual(40)] },
  { id: 'consulta', title: 'El primer consultorio', kind: 'consultorio', design: 'mi-consultorio', name: 'Mi consultorio', reward: 500, rooms: ['pasillo', 'recepcion', 'consulta', 'espera'], elements: ['recepcion', 'consulta', 'espera'],
    story: 'Los vecinos enferman. Aquí la gente entra por la izquierda, sigue un recorrido y sale por la derecha.', hint: 'El pasillo debe llegar de una puerta a la otra.',
    goals: [flow(8), eff(50), cost(90)] },
  { id: 'comer', title: 'Comer fuera', kind: 'restaurante', design: 'mi-restaurante', name: 'Mi restaurante', reward: 600, rooms: ['pasillo', 'barra', 'mesas', 'aseo', 'espera'], elements: ['barra', 'mesas', 'aseo', 'espera'],
    story: 'Muchas personas a la vez. Un mal cruce puede costar más que una mesa de menos.', hint: 'Mira el calor para encontrar el atasco. Dos puertas por sala separan a quien entra de quien sale.',
    goals: [flow(30), eff(45), cost(210)] },
  { id: 'clinica', title: 'Triaje, consulta y cama', kind: 'clinica', design: 'mi-clinica', name: 'Mi clínica', reward: 800, rooms: ['pasillo', 'triaje', 'consulta', 'camas', 'aseo', 'espera'], elements: ['triaje', 'consulta', 'camas', 'aseo', 'espera'],
    story: 'Tres salas con ritmos distintos: la más lenta manda. Una de cada tres personas necesita hospitalización.', hint: 'La consulta es más lenta que el triaje: necesitas más.',
    goals: [flow(25), eff(50), cost(370)] }
];
