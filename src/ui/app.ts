// Interfaz: un único editor para las tres escalas. Cambia el espacio, no las herramientas.
import type { Blueprint, Item, Library, Profile, RGB, Room } from '../core/types.ts';
import { TASKS, type Ctx } from '../data/campaign.ts';
import { CITIZENS, ELEMENTS, KINDS, ROADS, ROOMS, TILE, TRANSPORT, elementOf } from '../data/catalog.ts';
import { City, DAY, N, NZ, RULES, ZONE, newCity, type CityState, type Resident } from '../core/city.ts';
import { type Interior, designCost, fits, unitOf } from '../core/design.ts';
import { Home, NEEDS, NEED_NAME, STATE, welfare, type Dweller } from '../core/home.ts';
import { DAYS, close, evaluate, goalRounds, refresh, simulate } from '../core/measure.ts';
import { autoDoor, box, derive, doorKey, elementFits, elementSpot, emptyPlan, itemsIn, roomAt, roomFits, roomSpot, seated, tiles } from '../core/plan.ts';
import { size } from '../core/geom.ts';
import * as D from './draw.ts';

declare const BASE: Library;
const $ = (i: string) => document.getElementById(i)!, STAT = ['Salud', 'Felicidad', 'Dinero'], COL = ['var(--r)', 'var(--g)', 'var(--b)'];
const cv = $('cv') as HTMLCanvasElement, cx = cv.getContext('2d')!, fmt = (n: number) => Math.round(n).toLocaleString('es-ES');
let lib: Library, city: City, stack: string[] = [], sim: Interior | null = null;
let tool = 'mano', tab = '', ghost: (Item & { move?: boolean }) | null = null, lens = -1, heat = false, speed = 1, chosen: Record<string, string> = {};
/** Sala que se está colocando o ajustando. Con id existente, conserva sus elementos: ox, oy es de dónde salieron. */
let gr: (Room & { ox: number; oy: number }) | null = null;
/** Progreso de los encargos: cuál toca y si se está jugando ahora. */
let camp = { step: 0, on: true, done: false };
type Sel = { room: number } | { lib: 1 } | { item: number } | { person: number } | { zone: number } | { menu: 1 } | { help: 1 } | null; let sel: Sel = null;
const cam = { x: 0, y: 0, s: 24 }, cams: Record<string, typeof cam> = {}; let vw = 1, vh = 1, dpr = 1;

// ---------- Espacio actual ----------
const bp = (): Blueprint | null => stack.length ? lib[stack[stack.length - 1]] : null;
const W = () => bp()?.W || N, H = () => bp()?.H || N, items = () => bp()?.items || city.s.items, path = () => bp()?.path || city.s.path, roads = () => bp() ? ROADS.inside : ROADS.city;
const level = () => bp() ? KINDS[bp()!.kind].level === 'complejo' ? 'complejo' : 'interior' : 'ciudad';
const inPlan = () => !!bp() && KINDS[bp()!.kind].level === 'edificio', task = () => camp.on && stack.length === 1 && TASKS[camp.step]?.design === stack[0] ? TASKS[camp.step] : null, dwellers = () => task()?.dwellers || 0;
const dims = (it: Pick<Item, 't' | 'bp' | 'n'>) => elementOf(it) || TRANSPORT[it.t] || KINDS[it.t];
/** Cuántas copias de un diseño hay construidas: cambiarlo cuesta lo mismo en cada una. */
const copies = (id: string): number => city.s.items.filter(i => i.bp === id).length + Object.values(lib).reduce((a, b) => { const n = b.items.filter(i => i.bp === id).length; return n ? a + n * copies(b.id) : a; }, 0);
const mult = () => bp() ? copies(bp()!.id) : 1;
const unitCost = (t: string, b?: string, n?: number) => ELEMENTS[t] ? elementOf({ t, n }).cost : TRANSPORT[t] ? TRANSPORT[t].cost : designCost(lib[b || t], lib);
const canPlace = (it: Item) => inPlan() ? elementFits(bp()!, it) : bp() ? fits(it, dims(it), W(), H(), items(), path(), lib) : city.canPlace(it);
const isOwned = (x: number, y: number) => bp() ? x >= 0 && y >= 0 && x < W() && y < H() : city.owns(x, y);

// ---------- Cambios: dinero, deshacer, simulación ----------
let undoS: { items: Item[]; path: number[]; rooms?: Room[]; doors?: number[]; gold: number }[] = [];
function change(cost: number, f: () => void) {
  const c = cost > 0 ? cost * mult() : cost * mult() * .5; if (c > 0 && city.s.gold < c) { toast('No hay suficiente en el tesoro'); return false; }
  undoS.push({ items: items().map(i => ({ ...i })), path: [...path()], rooms: bp()?.rooms.map(a => ({ ...a })), doors: bp() ? [...bp()!.doors] : undefined, gold: c }); if (undoS.length > 40) undoS.shift(); city.s.gold -= c; f(); touched(); return true;
}
function touched() { const b = bp(); if (b) { b.stale = true; if (inPlan()) derive(b); D.forget(); sim = simulate(b, lib, dwellers()); } else city.rebuild(); save(); }
function undo() { const u = undoS.pop(); if (!u) return; const b = bp(), t: { items: Item[]; path: number[] } = b || city.s; t.items = u.items; t.path = u.path; if (b && u.rooms) { b.rooms = u.rooms; b.doors = u.doors!; } city.s.gold += u.gold; sel = null; gr = null; ghost = null; touched(); card(); }
function open(id: string) { cams[stack.join()] = { ...cam }; stack.push(id); enter(); }
function back() { const b = bp(); if (!b) return; settle(b); stack.pop(); if (!stack.length) camp.on = false; enter(cams[stack.join()]); if (!stack.length) city.rebuild(); save(); }
/** Al salir de un diseño cambiado se completan las rondas y se actualiza todo lo que lo usa. */
function settle(b: Blueprint) { if (!b.stale) return; refresh(b.id, lib); D.forget(); toast(b.prof ? `${KINDS[b.kind].name}: ${b.prof.needs ? `medida en ${DAYS} días` : 'medido en 10 rondas'}` : `Sin terminar: falta ${b.missing.join(', ')}`); }
function enter(c?: typeof cam) { undoS = []; sel = null; ghost = null; gr = null; tool = 'mano'; const b = bp(); if (b && inPlan()) derive(b); sim = b ? simulate(b, lib, dwellers() || (b.stale ? 0 : b.prof?.cap)) : null; tab = b ? groups()[0][0] : tab; if (c) Object.assign(cam, c); else home(); tabs(); card(); hud(); }

// ---------- Paleta ----------
const GROUPS: [string, string[]][] = [['Vivir', ['estudio', 'casa', 'casagrande', 'hotel']], ['Trabajar', ['taller', 'huerta', 'oficina', 'central']], ['Servicios', ['restaurante', 'consultorio', 'clinica', 'escuela', 'cuartel']], ['Ocio', ['parque', 'cine']], ['Transporte', ['bus', 'taxi', 'metro', 'estacion']], ['Complejos', ['atracciones', 'hospital', 'campus', 'aeropuerto']]];
const roomTypes = () => task()?.rooms || KINDS[bp()!.kind].parts;
/** Elementos disponibles: los de la sala elegida o, sin sala, todos los que admite el edificio. */
const elementTypes = () => { const ok = task()?.elements, a = sel && 'room' in sel ? bp()!.rooms.find(q => q.id === (sel as { room: number }).room) : null; return [...new Set((a ? ROOMS[a.t].allows : roomTypes().flatMap(t => ROOMS[t].allows)))].filter(e => !ok || ok.includes(e)); };
const groups = (): [string, string[]][] => inPlan() ? [['Salas', ['mano', 'puerta', ...roomTypes()]], ['Elementos', elementTypes()]] : bp() ? [['Edificios', KINDS[bp()!.kind].parts]] : GROUPS;
function tabs() { const g = (inPlan() ? groups() : [['Caminos', []], ...groups()]) as [string, string[]][]; if (!g.some(x => x[0] === tab)) tab = g[0][0]; $('tabs').innerHTML = g.map(([n], i) => `<button data-i="${i}" class="${n === tab ? 'on' : ''}">${n}</button>`).join(''); palette(); }
$('tabs').onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; tab = b.textContent!; if (tab === 'Salas' && sel && 'room' in sel) { sel = null; card(); } tabs(); };
function palette() {
  const R = roads(), list: [string, string, string][] = tab === 'Caminos' ? [['mano', 'Mirar', 'y mover'], ['r1', R[1].name, R[1].cost + ' por celda'], ['r2', R[2].name, R[2].cost + ' por celda'], ['x', 'Borrar', 'devuelve ½']] : (groups().find(g => g[0] === tab)?.[1] || []).map(t => t === 'mano' ? [t, 'Mirar', 'y mover'] : t === 'puerta' ? [t, 'Puerta', 'abrir o cerrar'] : ROOMS[t] && tab === 'Salas' ? ['s-' + t, ROOMS[t].name, 'sala'] : [t, dims({ t }).name, fmt(unitCost(t, chosen[t]))]);
  $('pal').innerHTML = list.map(([k, n, c]) => `<button id="t-${k}" class="${k === tool ? 'on' : ''}" aria-pressed="${k === tool}"><canvas width="180" height="126"></canvas>${n}<small>${c}</small></button>`).join('');
  for (const [k] of list) { const b = $('t-' + k); b.onclick = () => setTool(tool === k ? 'mano' : k); const c = b.firstChild as HTMLCanvasElement; if (k.startsWith('s-')) roomIcon(c, k.slice(2)); else if (dims({ t: k })) D.icon(c, k, lib, chosen[k]); else glyph(c.getContext('2d')!, k); }
}
function roomIcon(cv: HTMLCanvasElement, t: string) { const c = cv.getContext('2d')!, T = ROOMS[t], s = Math.min(34, 160 / T.w); c.setTransform(s, 0, 0, s, 90 - T.w * s / 2, 63 - T.h * s / 2); D.room(c, { id: 0, t, x: 0, y: 0, w: T.w, h: T.h, s: 0, r: 0 }, .045, true); }
function glyph(c: CanvasRenderingContext2D, k: string) {
  if (k === 'puerta') { c.lineWidth = 12; c.strokeStyle = '#4c555c'; c.beginPath(); c.moveTo(20, 63); c.lineTo(62, 63); c.moveTo(118, 63); c.lineTo(160, 63); c.stroke(); c.lineWidth = 6; c.strokeStyle = '#99a2a9'; c.lineCap = 'round'; c.setLineDash([.1, 13]); c.beginPath(); c.moveTo(90, 18); c.lineTo(90, 110); c.stroke(); c.setLineDash([]); return; }
  if (k === 'mano') { (Object.keys(CITIZENS) as (keyof typeof CITIZENS)[]).forEach((t, i) => { D.figure(c, t, 27 + i * 42, 63, 15); c.fillStyle = ['#ff5a50', '#4bd06e', '#5a86ff', '#ffe34d'][i]; c.fill(); c.lineWidth = 4; c.strokeStyle = '#4a5259'; c.stroke(); }); return; }
  c.scale(45, 45); if (k === 'x') { c.lineWidth = .2; c.strokeStyle = '#8d959c'; c.lineCap = 'round'; c.beginPath(); c.moveTo(1.4, .8); c.lineTo(2.6, 2); c.moveTo(2.6, .8); c.lineTo(1.4, 2); c.stroke(); return; }
  c.translate(0, -.1); D.paths(c, [1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0].map(v => v * +k[1]), 4, 3, bp() ? 'inside' : 'city');
}
function setTool(k: string) {
  if (k.startsWith('s-')) {
    const T = ROOMS[k.slice(2)], b = bp()!; tool = k; ghost = null; sel = null; const a: Room = { id: -1, t: T.id, x: 0, y: 0, w: T.w, h: T.h, s: 0, r: 0 }; let n: Room | null = null;
    for (; !n && a.w > 0; a.w--) { n = roomSpot(b, a); if (!n && a.h > 1) n = roomSpot(b, { ...a, h: a.h - 1 }); } gr = { ...(n || { ...a, w: T.w }), ox: 0, oy: 0 }; gr.ox = gr.x; gr.oy = gr.y; palette(); card(); return;
  }
  const near = sel && 'room' in sel ? sel.room : 0; tool = k; ghost = null; gr = null; sel = null; const d = dims({ t: k });
  if (d) { const it = { id: -1, t: k, bp: KINDS[k] ? chosen[k] || k : undefined, x: 0, y: 0, r: 0 }; ghost = inPlan() ? elementSpot(bp()!, it, [cam.x, cam.y], near) || { ...it, x: Math.round(cam.x), y: Math.round(cam.y) } : spot(it, d); if (!inPlan()) look(ghost); }
  else if (k !== 'mano') toast(k === 'puerta' ? 'Toca una pared entre dos salas' : k === 'x' ? 'Arrastra sobre caminos para borrarlos' : 'Arrastra para trazar. Dos dedos para mover');
  palette(); card();
}
function look(it: Item) { const [w, h] = size(it, dims(it)); cam.y = it.y + h / 2 + vh * .2 / cam.s; if (vw < 700) cam.x = it.x + w / 2; clampCam(); }
/** Busca un hueco cercano que ya tenga camino en sus puertas. */
function spot(it: Item, d: { w: number; h: number; ports: Item extends never ? never : any }): Item {
  let best: Item | null = null, bs = Infinity; const p = path(), w = W(), x0 = Math.round(cam.x), y0 = Math.round(cam.y), R = 26;
  for (let y = Math.max(0, y0 - R); y < y0 + R; y++) for (let x = Math.max(0, x0 - R); x < x0 + R; x++) { const m = { ...it, x, y }; if (!canPlace(m)) continue; let s = Math.hypot(x + d.w / 2 - x0, y + d.h / 2 - y0); for (const [c, r, dx, dy] of d.ports) { const a = x + c + dx, b = y + r + dy; if (a >= 0 && b >= 0 && a < w && p[b * w + a]) s -= 12; } if (s < bs) { bs = s; best = m; } }
  return best || { ...it, x: x0, y: y0 };
}

// ---------- Tarjetas ----------
let tt = 0; function toast(s: string) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(tt); tt = window.setTimeout(() => $('toast').hidden = true, 2800); }
const sg = (n: number, w: string) => Math.round(n) ? `${n > 0 ? '+' : '−'}${Math.abs(Math.round(n))} ${w}` : '';
const effText = (e: RGB, pay = 0) => [sg(e[0], 'salud'), sg(e[1], 'felicidad'), sg(e[2] + pay * (1 - city.s.tax), 'dinero')].filter(Boolean).join(', ') || 'sin efecto';
const split = (s: RGB) => `<div class="split" role="img" aria-label="Servicio ${s[0]} %, camino ${s[1]} %, cola ${s[2]} %">${['Servicio', 'Camino', 'Cola'].map((n, i) => `<span style="width:${s[i]}%">${s[i] > 17 ? n + ' ' : ''}${s[i] > 7 ? s[i] + ' %' : ''}</span>`).join('')}</div>`;
const needsHtml = (n: NonNullable<Profile['needs']>) => NEEDS.map(k => `<div class="bar" style="--c:${n[k] < 40 ? '#e0701f' : 'var(--ink)'}"><span>${NEED_NAME[k]}</span><i><i style="height:8px;width:${n[k]}%"></i></i><span>${n[k]}</span></div>`).join('');
const profHtml = (b: Blueprint) => { const p = b.prof; return !p ? `<p>No funciona todavía. Falta: ${b.missing.join(', ') || 'medirlo'}.</p>` : p.needs ? `<div class="kp"><div><b>${p.cap}</b>${p.cap === 1 ? 'plaza' : 'plazas'}</div><div><b>${welfare(p)}</b>bienestar</div><div><b>${String(p.free ?? 0).replace('.', ',')} h</b>libres al día</div></div><p>Retrasos por la mañana: ${p.late ?? 0} %. Del tiempo ocupado, ${p.split[1]} % andando y ${p.split[2]} % en cola.</p>${needsHtml(p.needs)}` : `${split(p.split)}<div class="kp"><div><b>${p.t} s</b>estancia</div><div><b>${p.cap}</b>aforo</div><div><b>${p.perMin}</b>por minuto</div></div><p>Por visita: ${effText(p.eff, p.pay)}.</p>`; };
const designs = (k: string) => Object.values(lib).filter(b => b.kind === k);
const picker = (k: string, cur: string) => `<select id="ds" aria-label="Diseño">${designs(k).map(b => `<option value="${b.id}" ${b.id === cur ? 'selected' : ''}>${b.name}${b.prof ? b.prof.needs ? `: bienestar ${welfare(b.prof)}` : `: ${b.prof.perMin}/min` : ''}</option>`).join('')}</select>`;
let fold = false;
let cardKey = ''; const bind = (i: string, f: () => void) => { const e = $(i); if (e) e.onclick = f; };
function card(force = false) {
  let k = '', h = ''; const b = bp();
  if (gr) {
    const T = ROOMS[gr.t]; k = `r${gr.id}${gr.t}`; const st = (id: string, n: string) => `<div class="step"><button id="${id}m" aria-label="Menos ${n}">−</button><span id="${id}"></span><button id="${id}p" aria-label="Más ${n}">+</button></div>`;
    h = `<h2>${gr.id < 0 ? '' : 'Ajustar: '}${T.name}</h2><p>${T.desc} Arrastra para mover; las esquinas cambian el tamaño.</p><div class="row">${st('gw', 'ancho')}${st('gh', 'alto')}</div><div class="row"><button id="gs"></button><button id="gt">Girar</button><button id="cx">Cancelar</button><button id="gk" class="main"></button></div>`;
  } else if (ghost) {
    const d = dims(ghost), g = ghost; k = `g${g.t}${g.bp}${g.move}`; const B = g.bp ? lib[g.bp] : null, r = elementOf(g);
    h = `<h2>${g.move ? 'Mover: ' : ''}${d.name}</h2><p>${d.desc}${r && r.t && !KINDS[b!.kind].home ? ` ${r.t} s, ${effText(r.eff, r.pay)}.` : ''}</p>${B && !g.move ? profHtml(B) : ''}<div class="row">${r?.sizes && r.sizes.length > 1 ? '<div class="step"><button id="sm" aria-label="Tamaño anterior">−</button><span id="sz"></span><button id="sp" aria-label="Tamaño siguiente">+</button></div>' : ''}${B && !g.move && designs(g.t).length > 1 ? picker(g.t, g.bp!) : ''}<button id="cx">Cancelar</button><button id="rt">Girar</button><button id="ok" class="main">Colocar</button></div>`;
  } else if (sel && 'item' in sel) {
    const it = items().find(i => i.id === (sel as { item: number }).item); if (it) {
      const B = it.bp ? lib[it.bp] : null, d = dims(it); k = `i${it.id}${it.bp}${B?.stale}`;
      h = `<h2>${d.name}${B ? ' · ' + B.name : ''}</h2><p id="inf"></p>${B ? profHtml(B) : ''}<div class="row">${B ? `<button id="in" class="main">Entrar a diseñar</button>${picker(it.t, it.bp!)}<button id="dup">Duplicar diseño</button>` : ''}<button id="mv">Mover</button><button id="rm">Quitar</button></div>`;
    }
  } else if (sel && 'person' in sel) { k = 'p' + sel.person; h = `<h2 id="ph"></h2><p id="inf"></p>${STAT.map((n, i) => `<div class="bar" style="--c:${COL[i]}"><span>${n}</span><i><i id="b${i}" style="height:8px"></i></i><span id="n${i}"></span></div>`).join('')}`; }
  else if (sel && 'room' in sel) { const a = b?.rooms.find(q => q.id === (sel as { room: number }).room); if (a && b) { const l = itemsIn(b, a); k = `s${a.id}${b.stale}${l.length}${a.w}${a.h}${a.s}`; h = `<h2>${ROOMS[a.t].name}</h2><p>${tiles(a).length} baldosas${l.length ? `, con ${l.map(i => elementOf(i).name.toLowerCase()).join(', ')}` : ', vacía'}.${ROOMS[a.t].allows.length ? ' Elige abajo qué poner dentro.' : ''}</p><div class="row"><button id="ra">Ajustar</button><button id="rr">Quitar</button><button id="cx" class="main">Hecho</button></div>`; } }
  else if (sel && 'lib' in sel) { k = 'lib'; const mine = Object.values(lib).filter(q => q.id !== q.kind); h = `<h2>Mis diseños</h2>${mine.length ? `<div class="lib">${mine.map(q => `<button data-d="${q.id}"><span>${q.name}<br><small>${KINDS[q.kind].name}, coste ${fmt(designCost(q, lib))}</small></span><small>${q.prof ? q.prof.needs ? 'bienestar ' + welfare(q.prof) : q.prof.perMin + '/min' : 'sin terminar'}</small></button>`).join('')}</div>` : '<p>Aquí se guardarán los diseños de tus encargos.</p>'}<p>Empezar uno en blanco:</p><div class="row"><select id="nk" aria-label="Tipo de edificio">${Object.values(KINDS).filter(q => q.level === 'edificio').map(q => `<option value="${q.id}">${q.name} (${q.w * 4} × ${q.h * 4})</option>`).join('')}</select><button id="nd">Crear</button><button id="cx" class="main">Cerrar</button></div>`; }
  else if (sel && 'zone' in sel) { k = 'z' + sel.zone; h = `<h2>Ampliar el término municipal</h2><p>Una zona de ${ZONE} × ${ZONE} celdas por ${fmt(city.zoneCost())}. Cada zona cuesta más que la anterior.</p><div class="row"><button id="cx">Cancelar</button><button id="bz" class="main">Comprar</button></div>`; }
  else if (sel && 'menu' in sel) {
    const l = city.s.log[city.s.log.length - 1]; k = 'menu' + (l?.day || 0);
    h = `<h2>Estado</h2>${l ? `<p>Día ${l.day}: ingresos ${fmt(l.income)}, gastos ${fmt(l.costs)}. Durmieron en casa ${l.slept} de ${l.residents}. Se fueron ${l.tourists} turistas${l.tourists ? ` con una satisfacción de ${l.happy}` : ''}. La gente pasó en la calle el ${l.travel} % del día.</p>` : '<p>El primer informe llega al amanecer.</p>'}<p id="inf"></p><label for="tax">Impuesto sobre el trabajo: <b id="taxv"></b></label><input id="tax" type="range" min="0" max="70" step="5" value="${Math.round(city.s.tax * 100)}"><div class="row"><button id="im">Importar ${RULES.importFood.n} víveres: ${RULES.importFood.cost}</button><button id="lb">Mis diseños</button><button id="hp">Cómo se juega</button><button id="cp">Encargos</button><button id="nw">Partida nueva</button><button id="cx" class="main">Cerrar</button></div>`;
  } else if (sel && 'help' in sel) { k = 'help'; h = `<h2>De una habitación a una ciudad</h2><p>Coloca salas como piezas de baldosas y pon elementos dentro. Los puntos marcan por dónde se puede andar.</p><p>Cada diseño se mide y se guarda. Después lo usas en la ciudad como un módulo cerrado, y lo combinas en complejos.</p><div class="row"><button id="cx" class="main">Empezar</button></div>`; }
  else if (b && task()) { const t = task()!, c = ctx(b), done = t.goals.map(g => g.ok(c)), all = done.every(Boolean) && !b.stale; const shut = fold && !all && b.stale; k = `t${t.id}${b.stale}${done}${sim?.missing}${shut}`; h = shut ? `<div class="fold"><h2>${camp.step + 1}. ${t.title}</h2><button id="fo">Ver encargo</button>${sim?.missing.length ? '' : '<button id="ev" class="main">Medir ya</button>'}</div>` : `<div class="fold"><h2>${camp.step + 1}. ${t.title}</h2>${b.rooms.length && b.stale ? '<button id="fo">Plegar</button>' : ''}</div><p>${all ? 'Encargo cumplido. El diseño queda guardado y ya puedes construirlo en la ciudad.' : b.rooms.length ? t.hint : t.story + ' ' + t.hint}</p><ul>${t.goals.map((g, i) => `<li class="${done[i] ? 'ok' : ''}">${g.text}</li>`).join('')}</ul>${all ? `<div class="row"><button id="nx" class="main">${camp.step + 1 < TASKS.length ? 'Siguiente encargo' : 'Abrir la ciudad'}</button></div>` : sim?.missing.length ? `<p>Para probarlo falta: ${sim.missing.join(', ')}.</p>` : b.stale ? '<div class="row"><button id="ev" class="main">Medir ya</button></div>' : ''}`; }
  else if (b) { k = `b${b.id}${b.stale}${b.missing}${sim?.missing}`; const S = KINDS[b.kind].steps.map(s => `${ROOMSROLE(s.role)}${s.n ? ' ×' + s.n : ''}${s.p ? ` (${Math.round(s.p * 100)} %)` : ''}`).join(' → '); h = `<p style="margin:0"><b style="color:var(--ink)">${KINDS[b.kind].name} · ${b.name}.</b> ${S ? `Recorrido: ${S}.` : 'Se mide con tantas personas como plazas para dormir. Toca a alguien para ver su día.'}${sim?.missing.length ? ` <b style="color:var(--r)">Falta: ${sim.missing.join(', ')}.</b>` : ''}</p>${b.stale && !sim?.missing.length ? '<div class="row"><button id="ev" class="main">Medir ya</button></div>' : ''}${b.id !== b.kind ? `<div class="row"><input type="text" id="nm" aria-label="Nombre del diseño" maxlength="28"></div>` : ''}`; }
  if (k !== cardKey || force) {
    cardKey = k; $('card').innerHTML = h; $('card').hidden = !h;
    const resize = (k: number) => { if (!ghost) return; const n = ELEMENTS[ghost.t].sizes!.length; ghost.n = ((ghost.n || 0) + k + n) % n; if (!canPlace(ghost)) { const near = roomAt(bp()!, ghost.x, ghost.y)?.id || 0, q = elementSpot(bp()!, ghost, [ghost.x, ghost.y], near); if (q) Object.assign(ghost, q); } live(); }; bind('sm', () => resize(-1)); bind('sp', () => resize(1));
    const step = (i: string, f: () => void) => bind(i, () => { if (gr) { f(); nudge(); live(); reveal(); } });
    step('gwm', () => { if (gr!.r % 2) gr!.h = Math.max(1, gr!.h - 1); else gr!.w = Math.max(1, gr!.w - 1); }); step('gwp', () => { if (gr!.r % 2) gr!.h++; else gr!.w++; }); step('ghm', () => { if (gr!.r % 2) gr!.w = Math.max(1, gr!.w - 1); else gr!.h = Math.max(1, gr!.h - 1); }); step('ghp', () => { if (gr!.r % 2) gr!.w++; else gr!.h++; });
    step('gs', () => { gr!.s = (gr!.s + 1) % 3 as 0 | 1 | 2; if (gr!.s && (gr!.w < 3 || gr!.h < 2)) { gr!.w = Math.max(3, gr!.w); gr!.h = Math.max(2, gr!.h); } }); step('gt', () => { gr!.r = (gr!.r + 1) % 4; }); bind('gk', buildRoom);
    bind('ra', () => { const a = b!.rooms.find(q => q.id === (sel as { room: number }).room)!; gr = { ...a, ox: a.x, oy: a.y }; sel = null; card(); }); bind('rr', () => { const id = (sel as { room: number }).room, a = b!.rooms.find(q => q.id === id)!, l = itemsIn(b!, a); if (change(-(tiles(a).length * TILE + l.reduce((q, i) => q + elementOf(i).cost, 0)), () => { b!.items = b!.items.filter(i => !l.includes(i)); b!.rooms = b!.rooms.filter(q => q.id !== id); })) { sel = null; tabs(); card(); } });
    bind('fo', () => { fold = !fold; card(); }); bind('lb', () => { sel = { lib: 1 }; card(); }); bind('cp', goTask); bind('nx', nextTask); bind('nd', () => { const kd = ($('nk') as HTMLSelectElement).value; let n = 1; while (lib[`${kd}-${n}`]) n++; const id = `${kd}-${n}`; lib[id] = emptyPlan(kd, id, `${KINDS[kd].name} ${n}`); while (stack.length) back(); open(id); });
    for (const e of $('card').querySelectorAll<HTMLElement>('[data-d]')) e.onclick = () => { while (stack.length) back(); camp.on = false; open(e.dataset.d!); };
    const nm = $('nm') as HTMLInputElement; if (nm) { nm.value = b!.name; nm.onchange = () => { b!.name = nm.value.trim() || b!.name; save(); hud(); }; }
    bind('cx', () => { if (gr) { gr = null; tool = 'mano'; palette(); card(); } else if (ghost) setTool('mano'); else { const was = sel && 'room' in sel; sel = null; if (was) { tab = 'Salas'; tabs(); } card(); } }); bind('rt', () => { if (ghost) { ghost.r = (ghost.r + 1) % 4; live(); } }); bind('ok', build); bind('in', () => { const it = items().find(i => i.id === (sel as { item: number }).item); if (it?.bp) open(it.bp); });
    bind('mv', () => { const it = items().find(i => i.id === (sel as { item: number }).item)!; sel = null; ghost = { ...it, move: true }; look(ghost); card(); }); bind('rm', () => { const id = (sel as { item: number }).item, it = items().find(i => i.id === id)!; if (change(-unitCost(it.t, it.bp, it.n), () => { const l = items(); l.splice(l.findIndex(i => i.id === id), 1); })) { sel = null; card(); } });
    bind('dup', () => { const it = items().find(i => i.id === (sel as { item: number }).item)!, o = lib[it.bp!]; let n = 2; while (lib[`${o.kind}-${n}`]) n++; const id = `${o.kind}-${n}`; lib[id] = { ...structuredClone(o), id, name: 'Diseño ' + n }; it.bp = id; touched(); open(id); });
    bind('bz', () => { const c = city.zoneCost(), z = (sel as { zone: number }).zone; if (city.s.gold < c) return toast('No hay suficiente en el tesoro'); city.s.gold -= c; city.s.zones[z] = 1; sel = null; undoS = []; card(); save(); });
    bind('im', () => { const f = RULES.importFood; if (city.s.gold < f.cost) return toast('No hay suficiente en el tesoro'); city.s.gold -= f.cost; city.s.food += f.n; hud(); }); bind('hp', () => { sel = { help: 1 }; card(); }); bind('ev', () => { measureNow(b!); undoS = []; card(true); hud(); });
    let sure = false; bind('nw', () => { if (!sure) { sure = true; $('nw').textContent = '¿Seguro? Se borra'; return; } fresh(); stack = []; goTask(); save(); });
    const t = $('tax') as HTMLInputElement; if (t) t.oninput = () => { city.s.tax = +t.value / 100; live(); }; const ds = $('ds') as HTMLSelectElement;
    if (ds) ds.onchange = () => { if (ghost) { ghost.bp = chosen[ghost.t] = ds.value; card(); return; } const it = items().find(i => i.id === (sel as { item: number }).item)!, c = unitCost(it.t, ds.value) - unitCost(it.t, it.bp); if (!change(c, () => { it.bp = ds.value; })) ds.value = it.bp!; card(true); };
  reveal(); } live();
}
const ctx = (b: Blueprint): Ctx => ({ bp: b, prof: b.stale ? null : b.prof, cost: designCost(b, lib), tiles: b.rooms.reduce((a, q) => a + tiles(q).length, 0) });
function measureNow(b: Blueprint) { evaluate(b, lib, dwellers()); for (const q of Object.values(lib)) if (q.items.some(i => i.bp === b.id)) refresh(q.id, lib); D.forget(); sim = simulate(b, lib, dwellers() || b.prof?.cap); }
/** Abre el encargo que toca, sobre su diseño guardado o sobre un solar vacío. */
function goTask() { const t = TASKS[Math.min(camp.step, TASKS.length - 1)]; if (camp.done) { sel = null; toast('Ya has cumplido todos los encargos'); card(); return; } if (stack.length) { cams[stack.join()] = { ...cam }; stack = []; } if (!lib[t.design]) lib[t.design] = emptyPlan(t.kind, t.design, t.name); lib[t.design].stale = true; camp.on = true; fold = false; stack = [t.design]; enter(); save(); }
function nextTask() { const t = TASKS[camp.step]; city.s.gold += t.reward; chosen[t.kind] = t.design; toast(`+${t.reward} para tu ciudad`); if (camp.step + 1 < TASKS.length) { camp.step++; goTask(); } else { camp.done = true; back(); } save(); }
/** Sala en edición tal como quedaría: con sus elementos desplazados. */
function trial(): { b: Blueprint; ok: boolean; why: string } {
  const b = bp()!, g = gr!, old = b.rooms.find(q => q.id === g.id), mine = old ? itemsIn(b, old) : [], dx = g.x - g.ox, dy = g.y - g.oy, { ox: _x, oy: _y, ...a } = g;
  const n: Blueprint = { ...b, doors: [...b.doors], rooms: old ? b.rooms.map(q => q.id === a.id ? a : q) : [...b.rooms, a], items: b.items.map(i => mine.includes(i) ? { ...i, x: i.x + dx, y: i.y + dy } : { ...i }) };
  if (!roomFits(b, a)) return { b: n, ok: false, why: 'No cabe' }; derive(n); return n.items.every(i => elementFits(n, i)) ? { b: n, ok: true, why: '' } : { b: n, ok: false, why: 'Sobran elementos' };
}
/** Si la nueva forma no cabe donde está, la desliza al hueco más cercano. */
function nudge() {
  if (!gr || trial().ok) return; const { x, y } = gr, c: [number, number, number][] = []; for (let v = 0; v < H(); v++) for (let u = 0; u < W(); u++) c.push([Math.hypot(u - x, v - y), u, v]); c.sort((p, q) => p[0] - q[0]);
  for (const [, u, v] of c) { gr.x = u; gr.y = v; if (trial().ok) return; } gr.x = x; gr.y = y;
}
function buildRoom() {
  const t = trial(); if (!t.ok) return; const b = bp()!, old = b.rooms.find(q => q.id === gr!.id), g = gr!, c = tiles(g).length * TILE - (old ? tiles(old).length * TILE : 0);
  if (!change(c, () => { b.rooms = t.b.rooms; b.items = t.b.items; let a = b.rooms.find(q => q.id === g.id)!; if (!old) { a.id = b.seq++; } if (old && (g.x !== g.ox || g.y !== g.oy)) b.doors = b.doors.filter(k => { const m = tiles(old).map(([x, y]) => y * b.W + x); return !m.includes(k >> 1) && !m.includes(k % 2 ? (k >> 1) + b.W : (k >> 1) + 1); }); autoDoor(b, a); g.id = a.id; })) return;
  gr = null; fold = true; tool = 'mano'; sel = { room: g.id }; const more = g.t !== 'pasillo' && elementTypes().length > 0; tab = more ? 'Elementos' : 'Salas'; if (!more) sel = null; tabs(); card(); hud();
}
/** Abre o cierra la puerta en la pared más cercana al toque. */
function toggleDoor(w: [number, number]) {
  const b = bp()!, x = Math.floor(w[0]), y = Math.floor(w[1]), fx = w[0] - x, fy = w[1] - y, l: [number, number][] = [[1 - fx, 0], [1 - fy, 1], [fx, 2], [fy, 3]]; l.sort((p, q) => p[0] - q[0]);
  for (const [dist, d] of l) { if (dist > .5) break; const u = x + [1, 0, -1, 0][d], v = y + [0, 1, 0, -1][d], p = roomAt(b, x, y), q = roomAt(b, u, v); if (!p || !q || p.id === q.id) continue; const k = doorKey(y * b.W + x, d, b.W); change(0, () => { const i = b.doors.indexOf(k); if (i >= 0) b.doors.splice(i, 1); else b.doors.push(k); }); card(); return; }
  toast('Toca justo en la pared que separa dos salas');
}
const ROOMSROLE = (r: string) => (Object.values(ELEMENTS).find(x => x.role === r) || Object.values(KINDS).find(x => x.role === r && x.level === 'edificio'))?.name.toLowerCase() || r;
function live() {
  if (gr && $('gk')) { const t = trial(), [w, h] = box(gr), old = bp()!.rooms.find(q => q.id === gr!.id), c = (tiles(gr).length - (old ? tiles(old).length : 0)) * TILE * mult(), e = $('gk') as HTMLButtonElement; $('gw').textContent = `Ancho ${w}`; $('gh').textContent = `Alto ${h}`; $('gs').textContent = ['Recta', 'En L', 'En T'][gr.s]; e.disabled = !t.ok || (c > 0 && city.s.gold < c); e.textContent = t.ok ? old ? 'Dejar así' : `Colocar: ${tiles(gr).length * TILE * (mult() || 1)}` : t.why; }
  if (ghost && $('sz')) { const e = elementOf(ghost); $('sz').textContent = `${e.w} × ${e.h}`; }
  if (ghost && $('ok')) { const c = ghost.move ? 0 : unitCost(ghost.t, ghost.bp, ghost.n) * mult(), ok = canPlace(ghost), b = $('ok') as HTMLButtonElement; b.disabled = !ok || city.s.gold < c; b.textContent = !ok ? 'No cabe' : city.s.gold < c ? `Falta dinero (${fmt(c)})` : ghost.move ? 'Dejar aquí' : `Colocar: ${fmt(mult() ? c : unitCost(ghost.t, ghost.bp, ghost.n))}`; }
  if (sel && 'menu' in sel && $('taxv')) { $('taxv').textContent = Math.round(city.s.tax * 100) + ' %'; const c = (t: string) => city.folk.filter(p => p.ty === t).length; $('inf').textContent = `${c('circulo')} trabajadores (círculos), ${c('cuadrado')} estudiantes (cuadrados), ${c('triangulo')} militares (triángulos) y ${c('estrella')} turistas (estrellas). Saber ${city.s.saber}, defensa ${city.s.defensa}. Murieron ${city.s.lost.muerte}, se marcharon ${city.s.lost.exilio}.`; }
  if (sel && 'person' in sel) { const id = sel.person, p = (sim ? sim.people : city.folk).find(p => p.id === id) as Resident | undefined; if (!p) { sel = null; return card(); } const g = p.goal > 0 ? items().find(i => i.id === p.goal) : null, n = g ? dims(g).name.toLowerCase() : 'la salida'; $('ph').textContent = sim instanceof Home ? (p as unknown as Dweller).name : sim ? 'Visitante' : CITIZENS[p.ty].name; if (sim instanceof Home) { const d = p as unknown as Dweller; $('inf').innerHTML = d.log.map(e => `<span style="white-space:nowrap"><b style="font-weight:500;color:var(--ink)">${clock5(e[0])}</b> ${e[1]}</span>`).join(' · ') + '<br>'; } else $('inf').textContent = p.asleep ? 'Duerme.' : p.st === 'ride' ? `En transporte hacia ${n}.` : p.st === 'in' ? `Está en ${n}.` : p.wait > .5 ? `En cola, camino de ${n}.` : g || sim ? `Va a ${n}.` : 'Pasea sin rumbo.'; { const q = p as unknown as Dweller; if (q.n) { const low = NEEDS.filter(k => q.n[k] < 30).map(k => STATE[k]); if (q.ill) low.unshift('enfermedad'); if (sim instanceof Home) $('inf').append(low.length ? `Tiene: ${low.join(', ')}.` : 'Está bien.'); else $('inf').textContent += low.length ? ` Tiene: ${low.join(', ')}.` : ' Está bien.'; } } p.v.forEach((v, i) => { $('b' + i).style.width = v + '%'; $('n' + i).textContent = String(Math.round(v)); }); }
  if (sel && 'item' in sel && $('inf')) { const id = sel.item, it = items().find(i => i.id === id); if (!it) return; if (sim) { const r = elementOf(it), q = sim.rt.get(id); $('inf').textContent = `${r ? r.desc + ' ' : ''}${r && it.t === 'silla' && !seated(bp()!, it) ? 'Acércala a una mesa.' : r && r.role !== 'adorno' && !q?.in.length ? 'Su acceso está tapado: gíralo o muévelo.' : it.t === 'espera' || sim instanceof Home ? '' : `Se usa el ${Math.round(sim.usage(id) * 100)} % del tiempo.`}${r && r.t && !(sim instanceof Home) ? ` ${effText(r.eff, r.pay)}.` : ''}`; } else { const u = city.units.get(id); if (u) $('inf').textContent = !u.in.length || !u.out.length ? `Sin conexión: une la ${!u.in.length ? 'entrada (flecha blanca)' : 'salida (flecha gris)'}${u.tr && u.tr.mode !== 'metro' ? ' a una calle' : ''}.` : `${dims(it).desc} Ahora ${u.seats.filter(Boolean).length} de ${u.cap}. ${fmt(u.visits)} visitas, ${fmt(u.money)} para el Estado.${it.bp && copies(it.bp) > 1 ? ` ${copies(it.bp)} edificios usan este diseño.` : ''}`; } }
}
/** Desplaza el plano para que lo que se está colocando no quede bajo la tarjeta. */
function reveal() {
  if (!inPlan()) return; if (!gr && !ghost) { home(); return; } const y = gr ? gr.y : ghost!.y, h = gr ? box(gr)[1] : size(ghost!, dims(ghost!))[1], floor = vh - $('card').offsetHeight - 40, bottom = (y + h - cam.y) * cam.s + vh / 2; if (bottom > floor) { cam.y += (bottom - floor) / cam.s; const top = (y - cam.y) * cam.s + vh / 2; if (top < 76) cam.y -= (76 - top) / cam.s; }
}
function build() {
  if (!ghost || !canPlace(ghost)) return; const g = ghost, tgt: { seq: number } = bp() || city.s;
  if (g.move) { const was = items().find(i => i.id === g.id)!; if (change(ELEMENTS[g.t] ? unitCost(g.t, g.bp, g.n) - unitCost(was.t, was.bp, was.n) : 0, () => { const it = items().find(i => i.id === g.id)!; it.x = g.x; it.y = g.y; it.r = g.r; it.n = g.n; })) { ghost = null; sel = { item: g.id }; card(); } return; }
  const it: Item = { id: tgt.seq++, t: g.t, x: g.x, y: g.y, r: g.r }; if (g.bp) it.bp = g.bp; if (g.n) it.n = g.n; if (change(unitCost(g.t, g.bp, g.n), () => items().push(it))) { if (inPlan()) { const a = roomAt(bp()!, it.x, it.y); ghost = null; tool = 'mano'; sel = a ? { room: a.id } : null; tabs(); } else { setTool('mano'); sel = { item: it.id }; } card(); hud(); }
}

// ---------- Cabecera ----------
$('lens').innerHTML = STAT.map((n, k) => `<button id="lens${k}" style="--c:${COL[k]}" aria-pressed="false">${n}<i><i style="height:6px"></i></i></button>`).join('');
[0, 1, 2].forEach(k => $('lens' + k).onclick = () => { lens = lens === k ? -1 : k; [0, 1, 2].forEach(j => { $('lens' + j).classList.toggle('on', lens === j); $('lens' + j).setAttribute('aria-pressed', String(lens === j)); }); });
const clock5 = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`;
const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 6) * 10).padStart(2, '0')}`;
function hud() {
  const s = city.s, b = bp(), e = city.power(), st: [string, string, boolean?][] = b
    ? (() => { const p = (sim && sim.rounds > 0 ? sim.profile() : null) || b.prof; return [[fmt(s.gold), 'Tesoro'], [p ? p.split[0] + ' %' : '–', 'Eficiencia'], [p ? p.t + ' s' : '–', 'Estancia'], [String(sim?.wip || 0), 'Aforo'], [p ? String(p.perMin) : '–', 'Por min']] as [string, string][]; })()
    : [[fmt(s.gold), 'Tesoro', s.gold < 0], [`${city.residents().length}/${city.beds()}`, 'Vecinos'], [String(city.tourists().length), 'Turistas'], [fmt(s.food), 'Víveres', s.food < 10], [`${e.u}/${e.c}`, 'Energía', e.u > e.c], [String(Math.round(s.rep)), 'Reput.']];
  const hm = sim instanceof Home ? sim : null; $('lens').hidden = !!hm; $('needs').hidden = !hm;
  if (hm && b) { const p = (hm.rounds > 0 ? hm.profile() : null) || (b.stale ? null : b.prof), n = hm.now(); st.length = 0; st.push([fmt(designCost(b, lib)), 'Coste'], [String(b.rooms.reduce((a, q) => a + tiles(q).length, 0)), 'Baldosas'], [`${hm.folk.length}/${hm.beds()}`, 'Personas'], [p?.needs ? String(p.free).replace('.', ',') + ' h' : '–', 'Libres'], [p?.needs ? p.late + ' %' : '–', 'Retrasos', (p?.late || 0) > 30]); $('needs').innerHTML = NEEDS.map(k => `<div class="${n[k] < 30 ? 'low' : ''}">${NEED_NAME[k]}<i><i style="height:8px;width:${n[k]}%"></i></i></div>`).join(''); if (hm.news) { toast(hm.news); hm.news = ''; } }
  $('stats').innerHTML = st.map(([v, n, bad]) => `<p><b class="${bad ? 'bad' : ''}">${v}</b><br><small>${n}</small></p>`).join('');
  const a = sim ? [0, 1, 2].map(k => sim!.people.reduce((q, p) => q + p.v[k], 0) / (sim!.people.length || 1)) : city.avg(); a.forEach((v, k) => ($('lens' + k).lastChild!.firstChild as HTMLElement).style.width = v + '%');
  const bar = $('clock').firstChild as HTMLElement, tx = $('clock').lastChild as HTMLElement;
  if (b && sim) { const R = goalRounds(b), r = Math.min(R, sim.rounds), fin = sim.rounds >= R; bar.style.width = (hm ? hm.hour / 24 : r / R) * 100 + '%'; tx.textContent = `${b.name === 'Diseño base' ? KINDS[b.kind].name : b.name} · ${sim.missing.length ? 'incompleto' : hm ? `${clock(hm.hour)} · ${!b.stale ? 'medido' : `día ${r + 1} de ${R}`}` : fin ? `medido, ${sim.rounds} rondas` : `ronda ${r} de ${R}`}`; if (b.stale && fin) { close(b, sim); for (const q of Object.values(lib)) if (q.items.some(i => i.bp === b.id)) refresh(q.id, lib); D.forget(); toast(b.prof!.needs ? `Medido: bienestar ${welfare(b.prof!)}` : `Medido: ${b.prof!.perMin} por minuto, ${b.prof!.split[0]} % de eficiencia`); card(true); save(); } }
  else { const h = city.hour; bar.style.width = h / 24 * 100 + '%'; tx.textContent = `Día ${city.day + 1} · ${clock(h)} · ${city.night ? 'Dormir' : h < 17 ? 'Trabajo y clase' : 'Tarde libre'}`; }
  $('back').textContent = stack.length === 1 && camp.on ? 'Ciudad' : b ? 'Volver' : 'Encargo'; $('back').hidden = !b && camp.done; ($('undo') as HTMLButtonElement).disabled = !undoS.length; live();
}
const setSpeed = (n: number) => { speed = n; $('speed').textContent = n ? `Ritmo ${n}×` : 'En pausa'; $('speed').classList.toggle('main', !n); };
$('speed').onclick = () => setSpeed(speed === 0 ? 1 : speed === 1 ? 4 : speed === 4 ? 12 : 0); $('back').onclick = () => { if (bp()) back(); else goTask(); }; $('undo').onclick = () => { undo(); hud(); };
$('heat').onclick = () => { heat = !heat; $('heat').classList.toggle('on', heat); $('heat').setAttribute('aria-pressed', String(heat)); }; $('menu').onclick = () => { const o = sel && 'menu' in sel; setTool('mano'); sel = o ? null : { menu: 1 }; card(); };

// ---------- Dibujo ----------
function draw() {
  const s = cam.s * dpr, b = bp(), w = W(), h = H(), lw = 1.2 / cam.s; cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#eceeef'; cx.fillRect(0, 0, cv.width, cv.height); cx.setTransform(s, 0, 0, s, cv.width / 2 - cam.x * s, cv.height / 2 - cam.y * s);
  const hx = vw / cam.s / 2, hy = vh / cam.s / 2, x0 = Math.max(0, Math.floor(cam.x - hx)), y0 = Math.max(0, Math.floor(cam.y - hy)), x1 = Math.min(w - 1, Math.ceil(cam.x + hx)), y1 = Math.min(h - 1, Math.ceil(cam.y + hy));
  if (b) { cx.fillStyle = '#fdfdfd'; cx.strokeStyle = '#8d959c'; cx.lineWidth = lw * 2; cx.beginPath(); cx.roundRect(-.15, -.15, w + .3, h + .3, .4); cx.fill(); cx.stroke(); }
  else city.s.zones.forEach((z, i) => { const x = i % NZ * ZONE, y = Math.floor(i / NZ) * ZONE; if (z) { cx.fillStyle = city.night ? '#f1f3f6' : '#fdfdfd'; cx.fillRect(x, y, ZONE, ZONE); } else if (buyable(i)) { cx.strokeStyle = '#c3c8cc'; cx.lineWidth = lw; cx.setLineDash([.4, .4]); cx.strokeRect(x + .5, y + .5, ZONE - 1, ZONE - 1); cx.setLineDash([]); cx.fillStyle = '#636b73'; cx.textAlign = 'center'; cx.font = '500 1.2px Jost,sans-serif'; cx.fillText('Ampliar', x + ZONE / 2, y + ZONE / 2 - .2); cx.fillText(fmt(city.zoneCost()), x + ZONE / 2, y + ZONE / 2 + 1.2); } });
  if (cam.s > 12) { cx.fillStyle = '#dde1e4'; const q = 1.5 / cam.s; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isOwned(x, y)) cx.fillRect(x - q / 2, y - q / 2, q, q); }
  const door: [number, number, number, number][] = []; const net = sim ? sim.net : city.net;
  if (sim) for (const r of sim.rt.values()) for (const d of [...r.in, ...r.out]) { const c = net.center(d.cell); door.push([c[0], c[1], d.p[0], d.p[1]]); } else for (const u of city.units.values()) for (const d of [...u.in, ...u.out]) { const c = net.center(d.cell); door.push([c[0], c[1], d.p[0], d.p[1]]); }
  if (inPlan()) D.plan(cx, b!, lw, false, gr?.id || 0); else D.paths(cx, path(), w, h, b ? 'inside' : 'city', [x0, y0, x1, y1], door);
  if (heat) { let m = 1; for (const v of net.heat) if (v > m) m = v; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const v = net.heat[y * w + x] / m; if (v > .03) { cx.fillStyle = `rgba(232,96,30,${Math.min(.8, v)})`; cx.fillRect(x + .04, y + .04, .92, .92); } } }
  if (b) D.doorsOf(cx, KINDS[b.kind], w, lw);
  const lifted = gr && b ? itemsIn(b, b.rooms.find(q => q.id === gr!.id) || gr) : [];
  if (sel && 'room' in sel && b) { const a = b.rooms.find(q => q.id === (sel as { room: number }).room); if (a) { cx.lineWidth = 3 / cam.s; cx.strokeStyle = '#25292d'; cx.setLineDash([.25, .15]); const [q, z] = box(a); cx.strokeRect(a.x, a.y, q, z); cx.setLineDash([]); } }
  for (const it of items()) {
    if (lifted.includes(it)) continue; if (ghost?.move && ghost.id === it.id) continue; const d = dims(it), [a, c] = size(it, d); if (it.x > x1 + 1 || it.y > y1 + 1 || it.x + a < x0 || it.y + c < y0) continue; D.piece(cx, it, lib, lw);
    if (sel && 'item' in sel && sel.item === it.id) { cx.lineWidth = 2.5 / cam.s; cx.strokeStyle = '#25292d'; cx.beginPath(); cx.roundRect(it.x, it.y, a, c, .3); cx.stroke(); }
    if (heat && sim && it.t !== 'espera' && !(sim instanceof Home)) { cx.fillStyle = '#25292d'; cx.textAlign = 'center'; cx.font = `600 ${inPlan() ? .42 : Math.min(.8, 15 / cam.s)}px Jost,sans-serif`; cx.lineWidth = inPlan() ? .14 : .25; cx.strokeStyle = '#fff'; const t = Math.round(sim.usage(it.id) * 100) + (inPlan() ? '' : ' %'); cx.strokeText(t, it.x + a / 2, it.y + c / 2 + .2); cx.fillText(t, it.x + a / 2, it.y + c / 2 + .2); }
    const bad = elementOf(it)?.role === 'adorno' ? false : sim ? !sim.rt.get(it.id)?.in.length || !sim.rt.get(it.id)?.out.length || !unitReady(it) || (it.t === 'silla' && !seated(b!, it)) || (inPlan() && !sim.missing.length && !sim.usable(sim.rt.get(it.id)!)) : !city.units.get(it.id)?.ok; if (bad) { cx.fillStyle = '#d83a34'; cx.beginPath(); cx.arc(it.x + a - .3, it.y + .3, inPlan() ? .24 : .38, 0, 7); cx.fill(); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.font = `600 ${inPlan() ? .4 : .6}px Jost,sans-serif`; cx.fillText('!', it.x + a - .3, it.y + (inPlan() ? .44 : .51)); }
  }
  const people: (Resident | Interior['people'][0])[] = sim ? sim.people : city.folk, big = b && KINDS[b.kind].level === 'edificio';
  for (const p of people) {
    if (p.st === 'ride' || p.st === 'off' || p.x < x0 - 1 || p.x > x1 + 2 || p.y < y0 - 1 || p.y > y1 + 2) continue; const inB = p.st === 'in' && !big, r = Math.max(inB ? .09 : b ? .118 : .1, (inB ? 1.9 : 2.3) / cam.s), ty = 'ty' in p ? p.ty : 'circulo';
    D.figure(cx, ty, p.x, p.y, r); cx.fillStyle = D.color(p.v, lens); cx.fill(); cx.lineWidth = Math.max(.02, 1 / cam.s); cx.strokeStyle = '#3f464c'; cx.stroke(); if (sel && 'person' in sel && sel.person === p.id) { cx.beginPath(); cx.arc(p.x, p.y, r * 2.2, 0, 7); cx.lineWidth = 2 / cam.s; cx.stroke(); }
  }
  if (!sim) for (const c of city.cars) if (c.st !== 'off') D.vehicle(cx, c);
  if (sim instanceof Home) for (const p of sim.people as Dweller[]) { const l = p.ill ? 'enfermo' : '', t = l || (sim as Home).doing(p) || (sim.people.length < 5 ? p.name : ''); if (!t) continue; cx.textAlign = 'center'; cx.font = `500 ${14 / cam.s}px Jost,sans-serif`; cx.lineJoin = 'round'; cx.lineWidth = 4 / cam.s; cx.strokeStyle = '#fff'; const y = p.y - .25 - 3 / cam.s; cx.strokeText(t, p.x, y); cx.fillStyle = l ? '#b3470c' : '#25292d'; cx.fillText(t, p.x, y); }
  if (inPlan() && cam.s >= 14) { cx.textAlign = 'left'; cx.lineJoin = 'round'; cx.font = `500 ${Math.min(.5, 13 / cam.s)}px Jost,sans-serif`; for (const a of b!.rooms) if (a.id !== gr?.id && a.t !== 'pasillo') { const t = tiles(a), y = Math.max(...t.map(q => q[1])), x = Math.min(...t.filter(q => q[1] === y).map(q => q[0])); cx.lineWidth = .16; cx.strokeStyle = '#fffffff0'; cx.strokeText(ROOMS[a.t].name, x + .1, y + .94); cx.fillStyle = '#4c545b'; cx.fillText(ROOMS[a.t].name, x + .1, y + .94); } }
  if (gr) { const t = trial(); D.room(cx, gr, lw, t.ok); for (const i of lifted) D.piece(cx, { ...i, x: i.x + gr.x - gr.ox, y: i.y + gr.y - gr.oy }, lib, lw); const [q, z] = box(gr); for (const u of [0, q]) for (const v of [0, z]) { cx.fillStyle = '#25292d'; cx.beginPath(); cx.arc(gr.x + u, gr.y + v, 9 / cam.s, 0, 7); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(gr.x + u, gr.y + v, 4 / cam.s, 0, 7); cx.fill(); } }
  if (!inPlan() && cam.s >= (b ? 17 : 20)) { cx.textAlign = 'left'; cx.font = `500 ${Math.min(.55, 13 / cam.s)}px Jost,sans-serif`; cx.lineJoin = 'round'; for (const it of items()) { const d = dims(it); if (TRANSPORT[it.t]) continue; const [, c] = size(it, d); cx.lineWidth = .2; cx.strokeStyle = '#fffffff0'; cx.strokeText(d.name, it.x + .2, it.y + c - .06); cx.fillStyle = '#4c545b'; cx.fillText(d.name, it.x + .2, it.y + c - .06); } cx.lineJoin = 'miter'; }
  if (ghost) { const ok = canPlace(ghost), [a, c] = size(ghost, dims(ghost)); cx.globalAlpha = .9; D.piece(cx, ghost, lib, lw * 1.5, !ok); cx.globalAlpha = 1; cx.lineWidth = 2.5 / cam.s; cx.strokeStyle = ok ? '#25292d' : '#d83a34'; cx.setLineDash([.3, .2]); cx.beginPath(); cx.roundRect(ghost.x - .1, ghost.y - .1, a + .2, c + .2, .35); cx.stroke(); cx.setLineDash([]); }
}
const unitReady = (it: Item) => unitOf(it, lib).ready;
const buyable = (i: number) => !city.s.zones[i] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const x = i % NZ + a, y = Math.floor(i / NZ) + b; return x >= 0 && y >= 0 && x < NZ && y < NZ && city.s.zones[y * NZ + x]; });

// ---------- Punteros: un dedo dibuja o mueve; dos dedos desplazan y amplían ----------
type Pt = [number, number]; const P = new Map<number, Pt>(); let act: { k: string; s?: Pt; l: Pt; mv: number; c?: Pt; o?: Pt; cells?: Map<number, number> } | null = null;
const at = (e: MouseEvent): Pt => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, wld = (p: Pt): Pt => [cam.x + (p[0] - vw / 2) / cam.s, cam.y + (p[1] - vh / 2) / cam.s];
const clampCam = () => { cam.s = Math.max(5, Math.min(90, cam.s)); cam.x = Math.max(0, Math.min(W(), cam.x)); cam.y = Math.max(0, Math.min(H() + 4, cam.y)); };
const zoom = (f: number, p: Pt) => { const a = wld(p); cam.s *= f; clampCam(); const b = wld(p); cam.x += a[0] - b[0]; cam.y += a[1] - b[1]; clampCam(); };
const covered = (x: number, y: number) => items().find(i => { const [a, b] = size(i, dims(i)); return x >= i.x && y >= i.y && x < i.x + a && y < i.y + b; });
/** El trazo se ve al momento, pero se cobra y se simula al levantar el dedo. */
function paint(x: number, y: number) { if (!act?.cells || !isOwned(x, y)) return; const i = y * W() + x, t = tool === 'x' ? 0 : +tool[1], p = path(); if (p[i] === t || (t && covered(x, y))) return; if (!act.cells.has(i)) act.cells.set(i, p[i]); p[i] = t; }
function endStroke(cancel = false) { const c = act?.cells; if (!c?.size) return; const p = path(), R = roads(), now = [...c.keys()].map(i => [i, p[i]]); let cost = 0; for (const [i, old] of c) { cost += p[i] ? R[p[i]].cost - R[old].cost * .5 : -R[old].cost * .5; p[i] = old; } if (cancel) return; change(cost > 0 ? cost : cost * 2, () => { for (const [i, t] of now) p[i] = t; }); card(); hud(); }
cv.onpointerdown = e => {
  cv.setPointerCapture(e.pointerId); const p = at(e); P.set(e.pointerId, p); if (P.size === 2) { endStroke((act?.cells?.size || 0) < 4); act = { k: 'pinch', l: p, mv: 0 }; return; } if (P.size > 2) return; const w = wld(p); act = { k: 'pan', s: p, l: p, mv: 0 };
  if (e.button === 0 && !ghost && /^(r\d|x)$/.test(tool)) { act.k = 'line'; act.cells = new Map(); act.c = w.map(Math.floor) as Pt; paint(...act.c); }
  else if (gr) { const [a, b] = box(gr), reach = Math.min(28, Math.max(15, Math.min(a, b) * cam.s * .45)); let near = reach, c: Pt | null = null; for (const u of [0, 1]) for (const v of [0, 1]) { const d = Math.hypot(w[0] - gr.x - a * u, w[1] - gr.y - b * v) * cam.s, out = u ? w[0] > gr.x + a : w[0] < gr.x, d2 = out ? d * .6 : d; if (d2 < near) { near = d2; c = [u, v]; } } if (c) { act.k = 'grow'; act.c = c; act.o = [gr.x + (c[0] ? 0 : a), gr.y + (c[1] ? 0 : b)]; } else if (w[0] > gr.x && w[1] > gr.y && w[0] < gr.x + a && w[1] < gr.y + b) { act.k = 'room'; act.o = [w[0] - gr.x, w[1] - gr.y]; } }
  else if (ghost) { const [a, b] = size(ghost, dims(ghost)); if (w[0] > ghost.x - .5 && w[1] > ghost.y - .5 && w[0] < ghost.x + a + .5 && w[1] < ghost.y + b + .5) { act.k = 'ghost'; act.o = [w[0] - ghost.x, w[1] - ghost.y]; } }
};
cv.onpointermove = e => {
  if (!P.has(e.pointerId) || !act) return; const p = at(e);
  if (act.k === 'pinch' && P.size >= 2) { const o = [...P.values()].slice(0, 2); P.set(e.pointerId, p); const n = [...P.values()].slice(0, 2), L = (q: Pt[]) => Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) || 1, M = (q: Pt[]): Pt => [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], a = M(o), b = M(n); cam.x -= (b[0] - a[0]) / cam.s; cam.y -= (b[1] - a[1]) / cam.s; zoom(L(n) / L(o), b); return; }
  P.set(e.pointerId, p); if (act.k === 'pinch') return; act.mv = Math.max(act.mv, Math.hypot(p[0] - act.s![0], p[1] - act.s![1])); const w = wld(p);
  if (act.k === 'line') { const x = Math.floor(w[0]), y = Math.floor(w[1]), c = act.c!; while (c[0] !== x || c[1] !== y) { const dx = x - c[0], dy = y - c[1]; if (Math.abs(dx) >= Math.abs(dy)) c[0] += Math.sign(dx); else c[1] += Math.sign(dy); paint(...c); } }
  else if (act.k === 'grow' && gr) { // la esquina opuesta queda fija
    const [u, v] = act.c!, [fx, fy] = act.o!, px = Math.max(0, Math.min(W(), Math.round(w[0]))), py = Math.max(0, Math.min(H(), Math.round(w[1]))), a = Math.max(1, u ? px - fx : fx - px), c = Math.max(1, v ? py - fy : fy - py), x = u ? fx : fx - a, y = v ? fy : fy - c; gr.ox += x - gr.x; gr.oy += y - gr.y; gr.x = x; gr.y = y; if (gr.r % 2) { gr.h = a; gr.w = c; } else { gr.w = a; gr.h = c; } live(); }
  else if (act.k === 'room' && gr) { gr.x = Math.round(w[0] - act.o![0]); gr.y = Math.round(w[1] - act.o![1]); live(); }
  else if (act.k === 'ghost' && ghost) { ghost.x = Math.round(w[0] - act.o![0]); ghost.y = Math.round(w[1] - act.o![1]); live(); } else if (act.mv > 7) { cam.x -= (p[0] - act.l[0]) / cam.s; cam.y -= (p[1] - act.l[1]) / cam.s; clampCam(); } act.l = p;
};
const up = (e: PointerEvent) => { if (!P.delete(e.pointerId) || !act) return; if (act.k === 'pinch') { if (!P.size) act = null; return; } if (act.k === 'line') endStroke(); else if (act.k === 'pan' && act.mv <= 7 && e.type === 'pointerup') tap(wld(act.l)); act = null; };
cv.onpointerup = up; cv.onpointercancel = up; cv.oncontextmenu = e => e.preventDefault(); cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0015), at(e)); }, { passive: false });
function tap(w: Pt) {
  const x = Math.floor(w[0]), y = Math.floor(w[1]); if (gr) { const [a, b] = box(gr); gr.x = Math.round(w[0] - a / 2); gr.y = Math.round(w[1] - b / 2); return live(); } if (tool === 'puerta') return toggleDoor(w); if (ghost) { const [a, b] = size(ghost, dims(ghost)); ghost.x = Math.round(w[0] - a / 2); ghost.y = Math.round(w[1] - b / 2); return live(); }
  const it = covered(x, y); let d = Math.max(.4, 14 / cam.s), q = 0; if (!it) for (const p of sim ? sim.people : city.folk) { const l = Math.hypot(p.x - w[0], p.y - w[1]); if (l < d) { d = l; q = p.id; } }
  const z = city.zoneOf(x, y); const rm = inPlan() && !it ? roomAt(bp()!, x, y) : null; const was = sel && 'room' in sel; sel = q ? { person: q } : it ? { item: it.id } : rm ? { room: rm.id } : !bp() && x >= 0 && y >= 0 && x < N && y < N && buyable(z) ? { zone: z } : null; if (rm || was) { if (rm && elementTypes().length) tab = 'Elementos'; tabs(); } card();
}
addEventListener('keydown', e => { if (/INPUT|SELECT/.test((e.target as HTMLElement).tagName)) return; const k = e.key.toLowerCase(), bt = (e.target as HTMLElement).tagName === 'BUTTON'; if (k === 'r' && ghost) { ghost.r = (ghost.r + 1) % 4; live(); } else if (k === 'escape') { if (ghost || gr || sel || tool !== 'mano') setTool('mano'); else back(); } else if (k === 'enter' && !bt) { if (gr) buildRoom(); else build(); } else if (k === ' ' && !bt) { e.preventDefault(); setSpeed(speed ? 0 : 1); } else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); } });

// ---------- Arranque y guardado ----------
const KEY = 'ciudad-rgb-5', OLD = 'ciudad-rgb-4'; interface Save { v: 4 | 5; city: CityState; lib: Library; camp: typeof camp; chosen: typeof chosen }
const pack = (): Save => ({ v: 5, city: city.pack(), lib, camp, chosen }); function save() { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { /* sin almacenamiento */ } }
function fresh() { lib = structuredClone(BASE); city = new City(newCity(), lib); chosen = {}; camp = { step: 0, on: true, done: false }; D.forget(); sel = null; }
/** Partidas de la 0.4: las viviendas de serie se renuevan, la mesa ya no incluye asiento y hay más encargos. */
function upgrade(s: Save) {
  for (const b of Object.values(s.lib)) if (KINDS[b.kind]?.home) { if (b.id === b.kind) { delete s.lib[b.id]; continue; } b.stale = true; }
  for (const b of Object.values(s.lib)) if (KINDS[b.kind]?.home) for (const i of [...b.items]) if (i.t === 'mesa') { const c = elementSpot(b, { id: b.seq, t: 'silla', x: 0, y: 0, r: 0 }, [i.x, i.y]); if (c && seated(b, c)) { b.seq++; b.items.push(c); derive(b); } }
  s.camp = { ...s.camp, step: [0, 2, 3, 5, 6, 7, 8, 9][s.camp.step] ?? s.camp.step };
}
function load(s: Save | null) { if (!s || (s.v !== 4 && s.v !== 5)) return false; if (s.v === 4) upgrade(s); lib = { ...structuredClone(BASE), ...s.lib }; for (const b of Object.values(lib)) if (b.stale) evaluate(b, lib); city = new City(s.city, lib); camp = s.camp; chosen = s.chosen || {}; return true; }
function home() { if (bp()) { cam.x = W() / 2; cam.y = H() / 2; cam.s = Math.max(8, Math.min(60, vw / (W() + 2.5), (vh - (inPlan() ? 180 : 130)) / (H() + 1))); cam.y = H() / 2 + (vh / 2 - 62) / cam.s - H() / 2; } else { cam.x = cam.y = ZONE * 1.5 - .5; cam.s = Math.max(17, Math.min(46, Math.min(vw, vh) / ZONE)); } }
let sized = false; const ro = new ResizeObserver(() => { dpr = Math.min(2.5, devicePixelRatio || 1); vw = cv.clientWidth || 1; vh = cv.clientHeight || 1; cv.width = vw * dpr; cv.height = vh * dpr; if (!sized) { sized = true; home(); if (camp.on) card(true); } });
let last = 0, hudT = 0, saveT = 0, acc = 0;
function frame(t: number) {
  const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; const quiet = sim instanceof Home ? sim.quiet && !sim.missing.length : !sim && city.allAsleep; acc = Math.min(1.5, acc + dt * speed * (quiet ? sim ? 5 : 8 : 1));
  while (acc >= .05) { acc -= .05; if (sim) sim.step(.05); else city.step(.05); } draw(); if (t - hudT > 250) { hudT = t; hud(); } if (t - saveT > 10000) { saveT = t; save(); } requestAnimationFrame(frame);
}
function start(d?: Save) { let ok = false; try { ok = load(d?.v ? d : JSON.parse(localStorage.getItem(KEY) || localStorage.getItem(OLD) || 'null')); } catch { /* partida ilegible */ } if (!ok) fresh(); ro.observe(cv); if (camp.on && !camp.done) goTask(); else enter(); setSpeed(1); requestAnimationFrame(frame); }
const hot = (window as any).claude?.hot; if (hot?.snapshot) hot.snapshot(pack); if (hot?.ready) hot.ready(start); else start(hot?.data);
Object.assign(window, { ciudad: { get city() { return city; }, get lib() { return lib; }, get sim() { return sim; }, get camp() { return camp; }, get gr() { return gr; }, cam, DAY } });
