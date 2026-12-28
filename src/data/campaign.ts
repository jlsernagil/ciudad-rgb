// Encargos: acompañan al jugador desde una habitación para una persona hasta la ciudad.
import type { Blueprint, Profile } from '../core/types.ts';

export interface Ctx { bp: Blueprint; prof: Profile | null; cost: number; welfare: number }
export interface Goal { text: string; ok(c: Ctx): boolean }
export interface Task { id: string; title: string; story: string; hint: string; kind: string; design: string; name: string; dwellers?: number; rooms: string[]; elements: string[]; goals: Goal[]; reward: number }
const has = (c: Ctx, ...t: string[]) => t.every(e => c.bp.items.some(i => i.t === e));
const put = (text: string, ...t: string[]): Goal => ({ text, ok: c => has(c, ...t) });
const need = (k: 'comida' | 'sueno' | 'bano' | 'higiene' | 'ocio', n: string, v: number): Goal => ({ text: `${n}: ${v} o más de media`, ok: c => (c.prof?.needs?.[k] || 0) >= v });
const cost = (v: number): Goal => ({ text: `Coste máximo: ${v}`, ok: c => c.cost <= v });
const well = (v: number): Goal => ({ text: `Bienestar de ${v} o más`, ok: c => c.welfare >= v });
const flow = (v: number): Goal => ({ text: `Atiende a ${v} personas por minuto`, ok: c => (c.prof?.perMin || 0) >= v });
const eff = (v: number): Goal => ({ text: `Eficiencia del ${v} % o más`, ok: c => (c.prof?.split[0] || 0) >= v });

const SMALL = ['pasillo', 'dormitorio', 'bano'], HOME = [...SMALL, 'cocina', 'salon'];
export const TASKS: Task[] = [
  { id: 'techo', title: 'Un techo para Ana', kind: 'estudio', design: 'mi-estudio', name: 'Mi estudio', dwellers: 1, reward: 200, rooms: SMALL, elements: ['cama', 'inodoro'],
    story: 'Ana necesita dormir e ir al baño. Son dos necesidades distintas y cada una pide su elemento.', hint: 'Empieza con un pasillo en la entrada. Añade un dormitorio y un baño, y dentro la cama y el inodoro.',
    goals: [put('Una cama y un inodoro', 'cama', 'inodoro'), need('sueno', 'Sueño', 55), need('bano', 'Baño', 50)] },
  { id: 'cocina', title: 'Cocinar en casa', kind: 'estudio', design: 'mi-estudio', name: 'Mi estudio', dwellers: 1, reward: 200, rooms: [...SMALL, 'cocina'], elements: ['cama', 'inodoro', 'despensa', 'fogon', 'mesa'],
    story: 'Ana tiene hambre. Comer es una cadena: coge ingredientes en la despensa, los prepara en la cocina y se sienta a la mesa.', hint: 'Cuanto más juntos estén los tres elementos, menos paseos.',
    goals: [put('Despensa, cocina y mesa', 'despensa', 'fogon', 'mesa'), need('comida', 'Comida', 60)] },
  { id: 'bien', title: 'Sentirse bien', kind: 'estudio', design: 'mi-estudio', name: 'Mi estudio', dwellers: 1, reward: 300, rooms: HOME, elements: ['cama', 'inodoro', 'ducha', 'lavabo', 'despensa', 'fogon', 'mesa', 'sofa', 'tv', 'libros'],
    story: 'Sin ducha, Ana puede enfermar. Sin ocio, se aburre.', hint: 'Un sofá rinde el doble si hay una televisión en su misma sala.',
    goals: [need('higiene', 'Higiene', 60), need('ocio', 'Ocio', 60), well(68), cost(260)] },
  { id: 'pareja', title: 'Dos en casa', kind: 'casa', design: 'mi-casa', name: 'Mi casa', dwellers: 2, reward: 400, rooms: HOME, elements: ['cama', 'camadoble', 'inodoro', 'ducha', 'lavabo', 'despensa', 'fogon', 'mesa', 'sofa', 'tv', 'libros'],
    story: 'Luis se muda con Ana a una casa nueva. Por la mañana los dos quieren el baño a la vez.', hint: 'Repite lo que haga cola, no todo. Una despensa da para 6 comidas al día.',
    goals: [put('Una cama doble', 'camadoble'), well(65), { text: 'Cola máxima: 5 % del tiempo', ok: c => !!c.prof && c.prof.split[2] <= 5 }, cost(340)] },
  { id: 'familia', title: 'Uno más', kind: 'casa', design: 'mi-casa', name: 'Mi casa', dwellers: 2, reward: 400, rooms: HOME, elements: ['cama', 'camadoble', 'inodoro', 'ducha', 'lavabo', 'despensa', 'fogon', 'mesa', 'sofa', 'tv', 'libros'],
    story: 'La familia solo crece si duermen juntos y hay una cama libre en otra habitación.', hint: 'Añade un segundo dormitorio con una cama individual.',
    goals: [put('Una cama libre', 'cama'), { text: 'Nace un hijo', ok: c => (c.prof?.births || 0) > 0 }, well(58)] },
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
