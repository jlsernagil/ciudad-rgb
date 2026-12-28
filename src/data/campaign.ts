// Encargos: cada uno abre pocos elementos y añade una restricción.
import type { Plan, PlanType, Profile } from '../core/plan.ts';
import type { Need } from './needs.ts';
import { ELEMENTS } from './elements.ts';

export interface Ctx { plan: Plan; prof: Profile | null; cost: number; area: number }
export interface Goal { text: string; ok(c: Ctx): boolean }
export interface Task { id: string; title: string; story: string; hint: string; type: PlanType; W: number; H: number; design: string; name: string; people?: number; elements: string[]; systems?: string[]; group?: boolean; goals: Goal[] }
const put = (text: string, ...t: string[]): Goal => ({ text, ok: c => t.every(e => c.plan.items.some(i => i.t === e)) });
const level = (k: Need, n: string, v: number): Goal => ({ text: `${n}: ${v} o más de media`, ok: c => (c.prof?.levels?.[k] || 0) >= v });
const cost = (v: number): Goal => ({ text: `Coste máximo: ${v}`, ok: c => c.cost > 0 && c.cost <= v });
const area = (v: number): Goal => ({ text: `Como mucho ${v} baldosas ocupadas`, ok: c => c.area > 0 && c.area <= v });
const late = (v: number): Goal => ({ text: v ? `Retrasos: ${v} % como mucho` : 'Nadie sale tarde', ok: c => c.prof?.late !== undefined && c.prof.late <= v });
const free = (v: number): Goal => ({ text: `${String(v).replace('.', ',')} horas libres al día`, ok: c => (c.prof?.free || 0) >= v });
const flow = (v: number): Goal => ({ text: `Atiende a ${v} personas por hora`, ok: c => (c.prof?.perHour || 0) >= v });
const unmet = (v: number): Goal => ({ text: `Se van sin nada menos del ${v} %`, ok: c => !!c.prof && (c.prof.unmet ?? 100) < v });
const people = (v: number): Goal => ({ text: `Viven ${v} personas o más`, ok: c => (c.prof?.cap || 0) >= v });

const E1 = ['inodoro', 'cama-individual'], E2 = [...E1, 'lavabo', 'ducha'], E3 = [...E2, 'nevera', 'vitroceramica', 'microondas', 'mesa', 'silla'], E4 = [...E3, 'sillon', 'television', 'armario'], E5 = [...E4, 'sofa', 'libreria', 'butaca-de-lectura', 'planta', 'cafetera', 'fuente-de-agua', 'taburete', 'barra-de-desayuno'];
const cats = (...c: string[]) => Object.values(ELEMENTS).filter(e => c.includes(e.cat)).map(e => e.id);
const mine = { type: 'vivienda' as const, W: 10, H: 7, design: 'mi-estudio', name: 'Mi estudio', people: 1 };
export const TASKS: Task[] = [
  { ...mine, id: 'linea', title: 'La primera línea', elements: E1, story: 'Ana entra y sale por la misma puerta. No elige el camino: sigue tu línea y para en lo que necesita.', hint: 'Cada elemento tiene una entrada y una salida. Coloca el inodoro y la cama, y dibuja una línea que salga de la puerta, pase por los dos y vuelva a ella.', goals: [put('Un inodoro y una cama', ...E1), level('vitalidad', 'Vitalidad', 40), late(0)] },
  { ...mine, id: 'orden', title: 'El orden importa', elements: E2, story: 'Cada elemento es una parada en la cola. Lo que pongas antes se hace antes.', hint: 'Toca la ducha para elegir cuánto dura. Dos elementos seguidos, con la salida de uno frente a la entrada del otro, se conectan solos.', goals: [put('Un lavabo y una ducha', 'lavabo', 'ducha'), level('higiene', 'Higiene', 60), late(0)] },
  { ...mine, id: 'cena', title: 'De la nevera a la mesa', elements: E3, story: 'Hay cosas que se llevan en la mano: ingredientes de la nevera a la cocina, y el plato de la cocina a la silla.', hint: 'Nevera, cocina y silla, en ese orden. La silla tiene que tocar una mesa. La mesa no se pisa.', goals: [put('Nevera, mesa y silla', 'nevera', 'mesa', 'silla'), level('comida', 'Comida', 60), late(35)] },
  { ...mine, id: 'anillo', title: 'Una vuelta más', elements: E4, story: 'Un anillo permite repetir. Donde la vuelta se cruza con el camino a la puerta, Ana decide si sale o da otra vuelta.', hint: 'Un círculo pequeño marca cada decisión. Ana elige por necesidad, o tócalo para escribir tú la regla.', goals: [put('Sillón y televisión', 'sillon', 'television'), free(1.5), level('ocio', 'Ocio', 55), late(35)] },
  { ...mine, id: 'justo', title: 'Lo mismo en menos', elements: E5, story: 'Menos espacio y menos dinero, con la misma vida.', hint: 'Cada baldosa de línea que quites es tiempo que gana Ana.', goals: [area(22), cost(185), level('comida', 'Comida', 60), level('higiene', 'Higiene', 55), free(1.5)] },
  { ...mine, id: 'sistema', title: 'Tu primer sistema', elements: E5, group: true, story: 'Varios elementos seguidos pueden cerrarse en uno solo, con sus propias estadísticas. Así se construye en grande.', hint: 'Elige Unir y arrastra un recuadro sobre dos o más elementos. Debe entrar una línea y salir otra.', goals: [{ text: 'Un sistema dentro del estudio', ok: c => c.plan.items.some(i => i.sys) }, level('comida', 'Comida', 50), level('vitalidad', 'Vitalidad', 40)] },
  { id: 'tres', title: 'Tres en casa', type: 'vivienda', W: 14, H: 9, design: 'mi-casa', name: 'Mi casa', people: 3, group: true, elements: [...E5, 'litera', 'cama-nido', 'ducha-grande', 'despensa'], systems: ['bano', 'cocina'], story: 'Una cola para tres a las siete de la mañana. Alguien va a llegar tarde.', hint: 'Pon en paralelo solo lo que haga cola: cada copia, con su propio desvío.', goals: [people(3), late(35), level('comida', 'Comida', 55), free(1.2)] },
  { id: 'cafe', title: 'Hora punta', type: 'servicio', W: 10, H: 5, design: 'mi-cafeteria', name: 'Mi cafetería', group: true, elements: cats('Bar', 'Cocina', 'Restaurante'), story: 'La gente no para de entrar. Un solo taburete en la línea detiene a todos los de detrás.', hint: 'La barra entrega el café. Los asientos, en desvíos a los lados.', goals: [flow(22), unmet(25), cost(130)] },
  { id: 'consulta', title: 'Pida turno', type: 'servicio', W: 10, H: 5, design: 'mi-consultorio', name: 'Mi consultorio', group: true, elements: cats('Consulta', 'Hospital'), story: 'Turno, consulta y farmacia: tres ritmos distintos en una sola cola. El más lento manda.', hint: 'Divide los minutos de cada elemento entre las copias que pongas. El número más alto es tu atasco.', goals: [flow(12), unmet(15), cost(200)] },
  { id: 'barrio', title: 'Un barrio en marcha', type: 'barrio', W: 18, H: 11, design: 'mi-barrio', name: 'Mi barrio', elements: [], story: 'Tus edificios ya son piezas cerradas. Une viviendas, trabajo y comida con calles de un solo sentido.', hint: 'Dibuja un anillo y cuelga de él cada edificio. A los que tienen una sola puerta se llega con una línea doble, de ida y vuelta.', goals: [people(4), level('dinero', 'Dinero', 50), level('comida', 'Comida', 45)] }
];
