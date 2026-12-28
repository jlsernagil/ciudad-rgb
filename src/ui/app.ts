// Interfaz: un editor de líneas y elementos, igual para una estancia, un edificio o un barrio.
import { CATEGORIES, ELEMENTS, TOKENS } from '../data/elements.ts';
import { COLORS, KEYS, NEEDS, rgb, type Levels, type Need } from '../data/needs.ts';
import { TASKS, type Ctx } from '../data/campaign.ts';
import { area, clean, cost, empty, erase, fits, grid, group, into, link, orient, placed, priceOf, size, snap as attach, spec, turn, DIR, type Item, type Library, type Plan, type PlanType, type Profile } from '../core/plan.ts';
import { Sim, measure, refresh, target, type Node, type Person } from '../core/sim.ts';
import * as D from './draw.ts';

declare const BASE_LIB: Library;
const $ = (i: string) => document.getElementById(i)!, cv = $('cv') as HTMLCanvasElement, cx = cv.getContext('2d')!, HUE = ['var(--r)', 'var(--g)', 'var(--b)'];
const fmt = (n: number) => Math.round(n).toLocaleString('es-ES'), dec = (n: number) => String(n).replace('.', ','), esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), clock = (t: number) => { const m = Math.floor(t % 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
let lib: Library, stack: string[] = [], sim: Sim, camp = { step: 0, on: true, done: false }, fold = false;
type Sel = { fork: number } | { item: number } | { person: number } | { color: number } | { menu: 1 } | { help: 1 } | { join: { sys: Plan; next: Plan } } | null;
let sel: Sel = null, tool = 'mano', tab = 'Trazar', cat = CATEGORIES[0], find = '', ghost: (Item & { move?: boolean }) | null = null, lens = -1, heat = false, speed = 1, box: [number, number, number, number] | null = null;
/** Con ratón, lo que se coloca sigue al cursor; con el dedo, se confirma en la tarjeta. */
let mouse = matchMedia('(hover: hover)').matches, hov: [number, number] | null = null, shift = false;
const cam = { x: 0, y: 0, s: 30 }; let vw = 1, vh = 1, dpr = 1;
const plan = () => lib[stack[stack.length - 1]], task = () => camp.on && stack.length === 1 && TASKS[camp.step]?.design === stack[0] ? TASKS[camp.step] : null;

// ---------- Cambios ----------
let undoS: { items: Item[]; out: number[]; seq: number; rules: Plan['rules'] }[] = [];
const snap = () => { const p = plan(); undoS.push({ items: p.items.map(i => ({ ...i })), out: [...p.out], seq: p.seq, rules: structuredClone(p.rules) }); if (undoS.length > 60) undoS.shift(); };
function touched() { const p = plan(); clean(p, lib); p.stale = true; D.forget(); restart(); save(); }
function restart() { const p = plan(); sim = new Sim(p, lib, task()?.people || (p.stale ? 0 : p.type === 'vivienda' ? p.prof?.cap || 0 : 0)); }
function undo() { const u = undoS.pop(); if (!u) return; Object.assign(plan(), u); sel = null; ghost = null; touched(); card(true); }
function settle(p: Plan) { if (!p.stale) return; measure(p, lib, task()?.people); for (const q of Object.values(lib)) if (q.items.some(i => i.sys === p.id)) refresh(q.id, lib); D.forget(); }
function enter() { undoS = []; sel = null; ghost = null; box = null; tool = 'mano'; tab = 'Trazar'; restart(); home(); tabs(); card(true); hud(); save(); }
function open(id: string) { stack.push(id); enter(); }
function back() { if (stack.length < 2) { sel = sel ? null : { menu: 1 }; card(); return; } settle(plan()); stack.pop(); enter(); }
function goto(id: string) { settle(plan()); stack = [id]; enter(); }
function goTask() { const t = TASKS[Math.min(camp.step, TASKS.length - 1)]; if (!lib[t.design]) lib[t.design] = empty(t.design, t.name, t.type, t.W, t.H); lib[t.design].stale = true; camp.on = true; fold = false; stack = [t.design]; enter(); }
function nextTask() { settle(plan()); if (camp.step + 1 < TASKS.length) { camp.step++; goTask(); } else { camp.done = true; camp.on = false; sel = { menu: 1 }; card(); save(); } }

// ---------- Paleta ----------
const allowed = () => { const t = task(); return t ? t.elements : Object.keys(ELEMENTS); };
/** Un plano no puede contenerse a sí mismo, ni directamente ni a través de otro. */
const holds = (p: Plan, id: string): boolean => p.id === id || p.items.some(i => i.sys && holds(lib[i.sys], id));
const systems = () => { const p = plan(), t = task(); return Object.values(lib).filter(q => !holds(q, p.id) && (p.type === 'barrio' ? q.type === 'vivienda' || q.type === 'servicio' : q.type === 'estancia') && (!t || p.type === 'barrio' || !BASE_LIB[q.id] || t.systems?.includes(q.id)) && (q.items.length > 0)); };
function tabs() {
  const p = plan(), list = ['Trazar', ...(p.type !== 'barrio' ? ['Elementos'] : []), ...(systems().length || p.type === 'barrio' ? [p.type === 'barrio' ? 'Edificios' : 'Sistemas'] : [])]; if (!list.includes(tab)) tab = 'Trazar'; const all = allowed().length > 40;
  $('tabs').innerHTML = list.map(n => `<button class="${n === tab ? 'on' : ''}">${n}</button>`).join('') + (tab === 'Elementos' && all ? `<select id="cat" aria-label="Estancia">${CATEGORIES.filter(c => allowed().some(e => ELEMENTS[e].cat === c)).map(c => `<option ${c === cat ? 'selected' : ''}>${c}</option>`).join('')}</select><input id="find" type="search" placeholder="Buscar" aria-label="Buscar elemento" value="${esc(find)}">` : '');
  for (const b of $('tabs').querySelectorAll('button')) b.onclick = () => { tab = b.textContent!; tabs(); }; const c = $('cat') as HTMLSelectElement, f = $('find') as HTMLInputElement; if (c) { cat = c.value; c.onchange = () => { cat = c.value; find = ''; tabs(); }; f.oninput = () => { find = f.value; palette(); }; } palette();
}
const flat = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function palette() {
  const p = plan(), t = task(); let l: [string, string, string][];
  if (tab === 'Trazar') l = [['mano', 'Mirar', 'y mover'], ['linea', 'Línea', 'arrastra'], ['borrar', 'Borrar', 'lo que toques'], ...(p.type !== 'barrio' && (!t || t.group) ? [['unir', 'Unir', 'en un sistema'] as [string, string, string]] : [])];
  else if (tab === 'Elementos') { const a = allowed(), q = flat(find.trim()); l = a.map(e => ELEMENTS[e]).filter(e => q ? flat(e.name + ' ' + e.cat).includes(q) : a.length <= 40 || e.cat === cat).map(e => ['e:' + e.id, e.name, `${e.cost}${e.t ? ` · ${dec(e.t)} min` : ''}`]); }
  else l = systems().map(q => ['s:' + q.id, q.name, q.prof ? `${fmt(cost(q, lib))} · ${q.prof.cap} pl.` : 'sin medir']);
  $('pal').innerHTML = l.map(([k, n, c], i) => `<button id="p${i}" class="${k === tool ? 'on' : ''}" aria-pressed="${k === tool}"><canvas width="180" height="120"></canvas>${esc(n)}<small>${c}</small></button>`).join('') || '<p>Nada con ese nombre.</p>';
  l.forEach(([k], i) => { const b = $('p' + i), c = b.firstChild as HTMLCanvasElement; b.onclick = () => pick(tool === k ? 'mano' : k); if (k[1] === ':') D.icon(c, item(k), lib); else glyph(c.getContext('2d')!, k); });
}
const item = (k: string): Item => k[0] === 'e' ? { id: -1, t: k.slice(2), x: 0, y: 0, r: 0 } : { id: -1, sys: k.slice(2), x: 0, y: 0, r: 0 };
function glyph(c: CanvasRenderingContext2D, k: string) {
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#7d878f'; c.lineWidth = 6; const L = (...p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  if (k === 'mano') { (['circulo', 'cuadrado', 'triangulo', 'estrella'] as const).forEach((t, i) => { D.figure(c, t, 27 + i * 42, 60, 15); c.fillStyle = ['#ff5a50', '#4bd06e', '#5a86ff', '#ffe34d'][i]; c.fill(); c.lineWidth = 4; c.strokeStyle = '#4a5259'; c.stroke(); }); }
  else if (k === 'linea') { c.lineWidth = 4; L(24, 84, 90, 84, 90, 36, 156, 36); L(50, 76, 59, 84, 50, 92); L(82, 66, 90, 57, 98, 66); L(124, 28, 133, 36, 124, 44); }
  else if (k === 'borrar') { c.lineWidth = 9; L(64, 36, 116, 84); L(116, 36, 64, 84); }
  else { c.setLineDash([12, 10]); c.strokeRect(28, 20, 124, 80); c.setLineDash([]); for (const x of [58, 102]) { c.beginPath(); c.roundRect(x - 16, 44, 34, 34, 7); c.stroke(); } }
}
function pick(k: string) {
  tool = k; ghost = null; sel = null; box = null; if (k[1] === ':') { ghost = spot(item(k)); ghost.n = item(k).n; } else if (k !== 'mano') toast(k === 'linea' ? 'Arrastra en el sentido de la marcha' : k === 'borrar' ? 'Toca o arrastra sobre lo que quieras quitar' : 'Arrastra un recuadro sobre los elementos'); palette(); card();
}
/** Sitio propuesto: sobre la línea si la hay y, si no, cerca de la entrada. Una silla busca su mesa. */
function spot(it: Item): Item {
  const p = plan(), s = spec(it, lib), g = grid(p, lib, it.id), last = p.items[p.items.length - 1]; let best = it, bs = -Infinity;
  for (const r of s.solid ? [0] : [0, 2, 1, 3]) for (let y = 0; y < p.H; y++) for (let x = 0; x < p.W; x++) {
    const n = { ...it, x, y, r }; if (!fits(p, n, lib)) continue; let v = -Math.hypot(x - (last?.x ?? 1), y - (last?.y ?? Math.floor(p.H / 2))) * .8 - r * .3; for (const u of s.use) { const [a, b] = turn(n, s, u), c = b * p.W + a; if (p.out[c] || into(p, c)) v += 12 / s.use.length; if (c === p.in || c === p.exit) v -= 25; const o = [0, 1, 2, 3].filter(d => p.out[c] & 1 << d).length; if (o > 1) v -= 9; }
    // La fila de la entrada se reserva para la línea: ahí van las plazas de uso, no los muebles
    const y0 = Math.floor(p.in / p.W), [bw, bh] = size(n, s); if (p.type !== 'barrio') { if (s.use.some(u => turn(n, s, u)[1] === y0)) v += 5; const flat = s.use.map(u => turn(n, s, u).join()); for (let i = x; i < x + bw; i++) if (y0 >= y && y0 < y + bh && !flat.includes([i, y0].join()) && s.el) v -= 20; }
    if (s.solid && g[y * p.W + x]) v -= 5; if (s.el?.near && placed({ ...p, items: [...p.items, n] }, n, lib)) v += 40; if (v > bs) { bs = v; best = n; }
  } return bs > -Infinity ? best : { ...it, x: Math.floor(p.W / 2), y: Math.floor(p.H / 2) };
}

// ---------- Tarjetas ----------
let tt = 0; function toast(s: string) { $('toast').textContent = s; $('toast').hidden = false; clearTimeout(tt); tt = window.setTimeout(() => $('toast').hidden = true, 2600); }
const effects = (e: Partial<Levels>) => (Object.entries(e) as [Need, number][]).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${NEEDS[k].n.toLowerCase()}`).join(', ');
function describe(id: string) { const e = ELEMENTS[id], l: string[] = []; if (e.req) l.push(`Hay que llevar ${TOKENS[e.req]}`); if (e.near) l.push('Tiene que tocar una mesa'); const f = effects(e.eff); if (f) l.push(f); if (e.give) l.push(`Entrega ${TOKENS[e.give]}`); if (e.aura) l.push(`Mejora lo que haya a dos baldosas: ${effects(e.aura)}`); if (e.solid) l.push('No se pisa'); if (e.must) l.push('Paso obligado: todos paran'); return l.map(s => s[0].toUpperCase() + s.slice(1)).join('. ') + '.'; }
const bars = (n: Partial<Levels>, keys: Need[]) => `<div class="bars">${keys.map(k => `<div class="bar" style="--c:${HUE[NEEDS[k].c]}"><span>${NEEDS[k].n}</span><i><i style="width:${n[k] || 0}%"></i></i><span>${Math.round(n[k] || 0)}</span></div>`).join('')}</div>`;
const kp = (l: [string, string][]) => `<div class="kp">${l.map(([v, n]) => `<div><b>${v}</b>${n}</div>`).join('')}</div>`;
const split = (s: Profile['split']) => `<div class="split" role="img" aria-label="En uso ${s[0]} %, andando ${s[1]} %, en cola ${s[2]} %">${['En uso', 'Andando', 'En cola'].map((n, i) => `<span style="width:${s[i]}%">${s[i] > 24 ? n + ' ' : ''}${s[i] > 7 ? s[i] + ' %' : ''}</span>`).join('')}</div>`;
function stats(p: Plan) {
  const f = p.prof; if (!f) return `<p>Sin medir. ${p.why ? `Falta ${p.why}.` : ''}</p>`; const o = Object.entries(f.offers) as [Need, { g: number; t: number }][];
  return split(f.split) + (f.levels ? kp([[String(f.cap), f.cap === 1 ? 'persona' : 'personas'], [`${dec(f.free || 0)} h`, 'libres al día'], [`${f.late || 0} %`, 'retrasos'], [fmt(cost(p, lib)), 'coste']]) + bars(f.levels, o.map(q => q[0])) : kp([[`${dec(f.stay)}`, 'minutos'], [String(f.cap), 'aforo'], [dec(f.perHour), 'por hora'], [`${f.unmet || 0} %`, 'se va sin nada']]) + `<p>${o.length ? 'Cubre ' + o.map(([k, q]) => `<b>${NEEDS[k].n.toLowerCase()} +${Math.round(q.g)}</b>`).join(', ') + '. ' : ''}${f.req ? `Hay que traer ${TOKENS[f.req]}. ` : ''}${f.give ? `Entrega ${TOKENS[f.give]}. ` : ''}Coste ${fmt(cost(p, lib))}.</p>`);
}
const ctx = (p: Plan): Ctx => ({ plan: p, prof: p.stale ? null : p.prof, cost: cost(p, lib), area: area(p, lib) });
/** Condiciones disponibles en una intersección. */
const RULES: [string, [string, string][]][] = [['', [['', 'Por necesidad'], ['resto', 'El resto'], ['salir', 'Es hora de salir'], ['libre', 'Hay hueco']]], ['Le falta', KEYS.map(k => ['falta:' + k, NEEDS[k].n])], ['Lleva', Object.entries(TOKENS).map(([k, v]) => ['lleva:' + k, v[0].toUpperCase() + v.slice(1)])], ['Es por la', [['hora:manana', 'Mañana'], ['hora:tarde', 'Tarde'], ['hora:noche', 'Noche']]]];
const rules = (v: string) => RULES.map(([g, l]) => { const o = l.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join(''); return g ? `<optgroup label="${g}">${o}</optgroup>` : o; }).join(''), ruleName = (v: string) => RULES.flatMap(q => q[1]).find(q => q[0] === v)?.[1].toLowerCase() || '';
let key = ''; const on = (i: string, f: () => void) => { const e = $(i); if (e) e.onclick = f; }, TYPES: Record<PlanType, string> = { estancia: 'Estancia', vivienda: 'Vivienda', servicio: 'Servicio', barrio: 'Barrio' };
function card(force = false) {
  const p = plan(), t = task(); let k = '', h = '';
  if (ghost) { const s = spec(ghost, lib); k = `g${ghost.t}${ghost.sys}${ghost.move}`; h = `<h2>${ghost.move ? 'Mover: ' : ''}${esc(s.name)}</h2>${s.el ? `<p>${describe(ghost.t!)}${s.el.t ? ` ${dec(s.el.t)} min por uso.` : ''}</p>` : stats(s.plan!)}<div class="row">${s.el?.stretch ? '<div class="step"><button id="sm" aria-label="Más corto">−</button><span id="sz"></span><button id="sp" aria-label="Más largo">+</button></div>' : ''}${mouse ? '' : '<button id="cx">Cancelar</button><button id="rt">Girar</button><button id="ok" class="main"></button>'}</div>${mouse ? '<p>Clic para dejarlo. Botón derecho o Esc para soltarlo.</p>' : ''}`; }
  else if (sel && 'fork' in sel) { k = 'f' + sel.fork; h = `<h2>Decisión</h2><p>Qué lleva a cada salida. Se comprueban en este orden y manda la primera que se cumpla. Si ninguna se cumple, cada persona va a lo que más falta le hace.</p>${[0, 1, 2, 3].filter(d => p.out[(sel as { fork: number }).fork] & 1 << d).map(d => `<label for="f${d}">${['Derecha', 'Abajo', 'Izquierda', 'Arriba'][d]}<select id="f${d}">${rules(p.rules?.[(sel as { fork: number }).fork]?.[d] || '')}</select></label>`).join('')}<div class="row"><button id="fa">Por necesidad</button><button id="cx" class="main">Hecho</button></div>`; }
  else if (sel && 'join' in sel) { k = 'join'; const s = sel.join.sys; h = `<h2>Unir en un sistema</h2>${stats(s)}<input id="nm" type="text" maxlength="26" aria-label="Nombre del sistema" value="${esc(s.name)}" style="width:100%"><div class="row"><button id="cx">Cancelar</button><button id="jn" class="main">Unir</button></div>`; }
  else if (sel && 'item' in sel) { const id = sel.item, it = p.items.find(i => i.id === id); if (it) { const s = spec(it, lib); k = `i${id}`; h = `<h2>${esc(s.name)}</h2>${s.el ? `<p>${describe(it.t!)}</p>` : ''}<div id="inf"></div>${s.plan ? stats(s.plan) : ''}<div class="row">${s.plan ? '<button id="in" class="main">Abrir</button><button id="dp">Duplicar</button>' : ''}<button id="mv">Mover</button><button id="rm">Quitar</button></div>`; } }
  else if (sel && 'person' in sel) { k = 'p' + sel.person; h = '<h2 id="ph"></h2><p id="pl"></p><div id="pb"></div>'; }
  else if (sel && 'color' in sel) { k = 'c' + sel.color; h = `<h2>${COLORS[sel.color]}</h2><p>Es la media de estas necesidades. El color de cada persona suma las tres.</p><div id="cb"></div><div class="row"><button id="cx" class="main">Cerrar</button></div>`; }
  else if (sel && 'menu' in sel) { k = 'menu'; const mine = Object.values(lib).filter(q => !BASE_LIB[q.id] && q.items.length), row = (q: Plan) => `<button data-o="${q.id}"><span>${esc(q.name)}<br><small>${TYPES[q.type]}, ${q.W} × ${q.H}</small></span><small>${q.prof ? q.prof.levels ? `${q.prof.cap} pers.` : `${dec(q.prof.perHour)}/h` : 'sin terminar'}</small></button>`;
    h = `<h2>Planos</h2><div class="row"><button id="tk" class="main">${camp.done ? 'Encargos cumplidos' : `Encargo ${camp.step + 1}`}</button><button id="hp">Cómo se juega</button></div>${mine.length ? `<p style="margin-top:10px">Míos</p><div class="lib">${mine.map(row).join('')}</div>` : ''}<p style="margin-top:10px">Empezar uno nuevo</p><div class="row" style="margin-top:0"><button data-n="estancia,8,6">Estancia</button><button data-n="vivienda,14,10">Vivienda</button><button data-n="servicio,14,9">Servicio</button><button data-n="barrio,24,16">Barrio</button></div><p style="margin-top:10px">De ejemplo</p><div class="lib">${Object.values(lib).filter(q => BASE_LIB[q.id]).map(row).join('')}</div><div class="row"><button id="nw">Partida nueva</button><button id="cx">Cerrar</button></div>`; }
  else if (sel && 'help' in sel) { k = 'help'; h = `<h2>Todo es una cola</h2><p>Coloca elementos y une la salida de cada uno con la entrada del siguiente. La gente la recorre sin adelantar y se para en lo que necesita.</p><p>Solo decide en las intersecciones, marcadas con un círculo. Elige lo que más falta le hace, salvo que tú escribas la regla: tócala y monta tu árbol de decisión.</p><p>Cuando un grupo de elementos funcione, únelos en un sistema: se mide y pasa a ser una sola pieza. Con sistemas haces edificios, y con edificios, barrios.</p><div class="row"><button id="cx" class="main">Entendido</button></div>`; }
  else if (t) { const c = ctx(p), done = t.goals.map(g => g.ok(c)), all = done.every(Boolean) && !p.stale, shut = fold && !all && p.stale; k = `t${t.id}${p.stale}${done}${sim.missing}${shut}${p.items.length > 0}`; const ev = sim.missing.length ? '' : '<button id="ev" class="main">Medir ya</button>';
    h = shut ? `<div class="fold"><h2>${camp.step + 1}. ${t.title}</h2><button id="fo">Ver</button>${ev}</div>` : `<div class="fold"><h2>${camp.step + 1}. ${t.title}</h2>${p.items.length && p.stale ? '<button id="fo">Plegar</button>' : ''}</div><p>${all ? 'Encargo cumplido. El plano queda guardado.' : p.items.length ? t.hint : t.story + ' ' + t.hint}</p><ul>${t.goals.map((g, i) => `<li class="${done[i] ? 'ok' : ''}">${g.text}</li>`).join('')}</ul>${all ? `<div class="row"><button id="nx" class="main">${camp.step + 1 < TASKS.length ? 'Siguiente encargo' : 'Terminar'}</button></div>` : sim.missing.length ? `<p>Para probarlo falta <b>${sim.missing.join(', ')}</b>.</p>` : p.stale ? `<div class="row">${ev}</div>` : ''}`; }
  else { k = `b${p.id}${p.stale}${sim.missing}${fold}`; h = fold ? `<div class="fold"><h2>${esc(p.name)}</h2><button id="fo">Ver datos</button></div>` : `<div class="fold"><h2>${esc(p.name)}</h2><button id="fo">Plegar</button></div>${p.stale ? sim.missing.length ? `<p>Para probarlo falta <b>${sim.missing.join(', ')}</b>.</p>` : `<p>Se mide solo mientras lo miras, o ahora mismo.</p><div class="row"><button id="ev" class="main">Medir ya</button></div>` : stats(p)}<div class="row"><input id="nm" type="text" maxlength="26" aria-label="Nombre del plano" value="${esc(p.name)}"><button id="dl">${BASE_LIB[p.id] ? 'Restaurar' : 'Borrar plano'}</button></div>`; }
  if (k !== key || force) {
    key = k; $('card').innerHTML = h; $('card').hidden = !h; const it = () => p.items.find(i => i.id === (sel as { item: number }).item)!;
    on('cx', () => { if (ghost) pick('mano'); else { sel = null; box = null; card(); } }); on('rt', () => { rotate(1); }); on('ok', build); on('fo', () => { fold = !fold; card(); });
    const len = (d: number) => { if (ghost) { ghost.n = Math.max(1, Math.min(5, (ghost.n || 1) + d)); if (!fits(p, ghost, lib)) { const q = spot(ghost); if (fits(p, q, lib)) Object.assign(ghost, q); } live(); } }; on('sm', () => len(-1)); on('sp', () => len(1));
    if (sel && 'fork' in sel) { const c = sel.fork; for (let d = 0; d < 4; d++) { const q = $('f' + d) as HTMLSelectElement; if (q) q.onchange = () => { snap(); const R = p.rules ||= {}; (R[c] ||= {})[d] = q.value; if (!q.value) delete R[c][d]; if (!Object.keys(R[c]).length) delete R[c]; touched(); }; } on('fa', () => { snap(); if (p.rules) delete p.rules[c]; touched(); card(true); }); }
    on('in', () => open(it().sys!)); on('mv', () => { mouse = mouse && matchMedia('(hover: hover)').matches; ghost = { ...it(), move: true }; sel = null; card(); }); on('rm', () => { snap(); drop(it()); sel = null; touched(); card(true); });
    on('dp', () => { const i = it(), o = lib[i.sys!]; let n = 2; while (lib[`${o.id}-${n}`]) n++; const id = `${o.id}-${n}`; lib[id] = { ...structuredClone(o), id, name: `${o.name} ${n}`.slice(0, 26) }; snap(); i.sys = id; touched(); open(id); });
    on('jn', () => { const j = (sel as { join: { sys: Plan; next: Plan } }).join; j.sys.name = ($('nm') as HTMLInputElement).value.trim() || j.sys.name; lib[j.sys.id] = j.sys; snap(); Object.assign(p, { items: j.next.items, out: j.next.out, seq: j.next.seq }); sel = { item: j.next.items[j.next.items.length - 1].id }; box = null; tool = 'mano'; touched(); tabs(); card(true); toast('Ahora es una sola pieza'); });
    on('ev', () => { settle(p); restart(); undoS = []; fold = false; card(true); hud(); save(); }); on('nx', nextTask); on('tk', () => { if (camp.done) toast('Ya has cumplido todos'); else { settle(p); goTask(); } }); on('hp', () => { sel = { help: 1 }; card(); });
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-o]')) b.onclick = () => { camp.on = false; fold = false; goto(b.dataset.o!); }; for (const b of $('card').querySelectorAll<HTMLElement>('[data-n]')) b.onclick = () => { const [ty, w, q] = b.dataset.n!.split(','); let n = 1; while (lib[`${ty}-${n}`]) n++; const id = `${ty}-${n}`; lib[id] = empty(id, `${TYPES[ty as PlanType]} ${n}`, ty as PlanType, +w, +q); camp.on = false; fold = false; goto(id); };
    let sure = 0; on('nw', () => { if (!sure++) { $('nw').textContent = '¿Seguro? Se borra'; return; } fresh(); goTask(); }); let del = 0; on('dl', () => { if (!del++) { $('dl').textContent = '¿Seguro?'; return; } if (BASE_LIB[p.id]) { lib[p.id] = structuredClone(BASE_LIB[p.id]); D.forget(); enter(); return; } if (Object.values(lib).some(q => q !== p && q.items.some(i => i.sys === p.id))) return toast('Otro plano lo está usando'); const id = p.id; stack = stack.length > 1 ? stack.slice(0, -1) : ['estudio']; delete lib[id]; sel = { menu: 1 }; enter(); sel = { menu: 1 }; card(); });
    const nm = $('nm') as HTMLInputElement; if (nm && !(sel && 'join' in sel)) nm.onchange = () => { p.name = nm.value.trim() || p.name; save(); }; reveal();
  } live();
}
function live() {
  const p = plan(); if (ghost && $('ok')) { const ok = fits(p, ghost, lib), b = $('ok') as HTMLButtonElement; b.disabled = !ok; b.textContent = ok ? ghost.move ? 'Dejar aquí' : `Colocar: ${fmt(priceOf(ghost, lib))}` : 'No cabe'; if ($('sz')) $('sz').textContent = `Largo ${ghost.n || 1}`; }
  if (sel && 'item' in sel && $('inf')) { const id = sel.item, n = sim.nodes.find(q => q.it.id === id), it = p.items.find(i => i.id === id)!; if (n) { const u = sim.usage(n); $('inf').innerHTML = !placed(p, it, lib) ? '<p>Acércalo a una mesa.</p>' : !n.ok ? '<p>La línea no pasa por aquí, o no llega a la salida.</p>' : kp([[`${u.use} %`, 'ocupado'], [dec(u.perHour), 'por hora'], [dec(u.queue), 'min de cola'], [n.el ? dec(n.el.t) : `${n.n}/${n.cap}`, n.el ? 'min por uso' : 'dentro']]); } }
  if (sel && 'person' in sel) { const id = sel.person, q = sim.people.find(x => x.id === id); if (!q) { sel = null; return card(); } const v = rgb(q.n), rel = sim.offers; $('ph').textContent = `${q.name}: ${sim.doing(q) || (q.goal ? 'va a ' + q.goal : 'sigue la línea')}`; $('pl').innerHTML = (q.carry ? `Lleva ${TOKENS[q.carry]}. ` : '') + q.log.slice(-8).map(e => `<b>${clock(e[0])}</b> ${esc(e[1])}`).join(' · '); $('pb').innerHTML = `<p>Salud ${Math.round(v[0])}, felicidad ${Math.round(v[1])}, dinero ${Math.round(v[2])}</p>` + bars(q.n, rel); }
  if (sel && 'color' in sel && $('cb')) $('cb').innerHTML = bars(sim.mean(), KEYS.filter(k => NEEDS[k].c === (sel as { color: number }).color));
}
/** Quita una pieza y las líneas que nacían en ella. */
function drop(i: Item) { const p = plan(), g = grid(p, lib); for (let c = 0; c < g.length; c++) if (g[c]?.it === i) erase(p, c); p.items.splice(p.items.indexOf(i), 1); }
/** Borra lo que haya en una baldosa: la pieza o, si no hay, la línea. */
function zap(c: number) { const p = plan(), g = grid(p, lib)[c]; if (g) { drop(g.it); return true; } if (p.out[c] || into(p, c)) { erase(p, c); return true; } return false; }
/** Gira lo que se lleva en la mano, lo seleccionado o lo que haya bajo el cursor. */
function rotate(d: number) {
  const p = plan(); if (ghost) { const [a, b] = size(ghost, spec(ghost, lib)); ghost.r = (ghost.r + d + 4) % 4; const [u, v] = size(ghost, spec(ghost, lib)); ghost.x += Math.round((a - u) / 2); ghost.y += Math.round((b - v) / 2); live(); return true; }
  const id = sel && 'item' in sel ? sel.item : hov ? grid(p, lib)[hov[1] * p.W + hov[0]]?.it.id : 0, it = p.items.find(i => i.id === id); if (!it) return false; for (let k = 1; k < 4; k++) { const n = { ...it, r: (it.r + d * k + 8) % 4 }; if (!fits(p, n, lib)) continue; snap(); it.r = n.r; clean(p, lib); attach(p, it, lib); touched(); card(true); return true; } toast('No cabe girado'); return true;
}
function build() {
  const p = plan(); if (!ghost || !fits(p, ghost, lib)) return false; snap(); const g = ghost; let it: Item; if (g.move) { it = p.items.find(i => i.id === g.id)!; Object.assign(it, { x: g.x, y: g.y, r: g.r, n: g.n }); } else { it = { id: p.seq++, x: g.x, y: g.y, r: g.r }; if (g.t) it.t = g.t; else it.sys = g.sys; if (g.n && g.n > 1) it.n = g.n; p.items.push(it); }
  clean(p, lib); attach(p, it, lib); fold = true; if (mouse && !g.move) ghost = { ...g, id: -1 }; else { ghost = null; tool = 'mano'; } touched(); palette(); card(true); hud(); return true;
}

// ---------- Cabecera ----------
$('rgb').innerHTML = COLORS.map((n, k) => `<button id="c${k}" style="--c:${HUE[k]}">${n}<i><i style="height:6px"></i></i></button>`).join('');
[0, 1, 2].forEach(k => $('c' + k).onclick = () => { lens = lens === k ? -1 : k; [0, 1, 2].forEach(j => $('c' + j).classList.toggle('on', lens === j)); ghost = null; sel = lens < 0 ? null : { color: k }; card(); });
const SPEEDS = [0, 1, 4, 12, 40]; $('speed').innerHTML = SPEEDS.map(v => `<button data-v="${v}" aria-label="${v ? `Velocidad ${v}` : 'Pausa'}">${v ? v + '×' : 'II'}</button>`).join('');
function setSpeed(v: number) { speed = v; for (const b of $('speed').children as unknown as HTMLElement[]) { b.classList.toggle('on', +b.dataset.v! === v); b.setAttribute('aria-pressed', String(+b.dataset.v! === v)); } }
$('speed').onclick = e => { const b = (e.target as HTMLElement).closest('button'); if (b) setSpeed(+b.dataset.v!); };
{ const P = (h: number) => { const a = h / 24 * Math.PI * 2 - Math.PI / 2; return `${22 + Math.cos(a) * 19} ${22 + Math.sin(a) * 19}`; }; $('night').setAttribute('d', `M22 22 L${P(22)} A19 19 0 0 1 ${P(6.5)} Z`); }
function hud() {
  const p = plan(), live = !p.stale ? p.prof : sim.rounds > 0 ? sim.profile() : null, R = target(p), res = p.type === 'vivienda' || p.type === 'barrio';
  const st: [string, string, boolean?][] = [[fmt(cost(p, lib)), 'Coste'], [String(area(p, lib)), 'Baldosas'], ...(res ? [[String(sim.people.length), 'Personas'], [live ? dec(live.free || 0) + ' h' : '–', 'Libres'], [live ? live.late + ' %' : '–', 'Retrasos', (live?.late || 0) > 35]] : [[live ? String(live.cap) : '–', 'Aforo'], [live ? dec(live.perHour) : '–', 'Por hora'], [live ? live.unmet + ' %' : '–', 'Sin nada', (live?.unmet || 0) > 25]]) as [string, string, boolean?][]];
  $('stats').innerHTML = st.map(([v, n, b]) => `<p><b class="${b ? 'bad' : ''}">${v}</b><br><small>${n}</small></p>`).join(''); rgb(sim.mean()).forEach((v, k) => ($('c' + k).lastChild!.firstChild as HTMLElement).style.width = v + '%');
  $('hour').textContent = clock(sim.t); $('hand').setAttribute('transform', `rotate(${sim.t % 1440 / 4} 22 22)`); $('when').textContent = sim.missing.length ? 'Incompleto' : !p.stale ? 'Medido' : res ? `Día ${Math.min(R, sim.rounds + 1)} de ${R}` : `Ronda ${Math.min(R, sim.rounds)} de ${R}`;
  if (p.stale && !sim.missing.length && sim.rounds >= R) { p.prof = sim.profile(); p.why = ''; p.stale = false; for (const q of Object.values(lib)) if (q.items.some(i => i.sys === p.id)) refresh(q.id, lib); D.forget(); toast('Medido'); card(true); save(); }
  $('back').textContent = stack.length > 1 ? 'Volver' : 'Planos'; $('back').hidden = stack.length < 2; ($('undo') as HTMLButtonElement).disabled = !undoS.length; live2();
}
const live2 = () => live();
$('back').onclick = back; $('undo').onclick = () => { undo(); hud(); }; $('heat').onclick = () => { heat = !heat; $('heat').classList.toggle('on', heat); $('heat').setAttribute('aria-pressed', String(heat)); }; $('menu').onclick = () => { const o = sel && 'menu' in sel; ghost = null; tool = 'mano'; sel = o ? null : { menu: 1 }; palette(); card(); };

// ---------- Dibujo ----------
function draw() {
  const p = plan(), s = cam.s * dpr, lw = 1.2 / cam.s; cx.setTransform(1, 0, 0, 1, 0, 0); cx.fillStyle = '#eceeef'; cx.fillRect(0, 0, cv.width, cv.height); cx.setTransform(s, 0, 0, s, cv.width / 2 - cam.x * s, cv.height / 2 - cam.y * s);
  const night = sim.mode !== 'visitas' && (sim.hour >= 22 || sim.hour < 6.3); cx.fillStyle = night ? '#f3f5f9' : '#fff'; cx.strokeStyle = '#dce1e4'; cx.lineWidth = lw; cx.beginPath(); cx.roundRect(-.12, -.12, p.W + .24, p.H + .24, .3); cx.fill(); cx.stroke();
  if (ghost || act?.k === 'linea' || tool === 'linea' || tool === 'unir') { cx.fillStyle = '#d3d9dd'; const q = 1.5 / cam.s; for (let y = 0; y <= p.H; y++) for (let x = 0; x <= p.W; x++) cx.fillRect(x - q / 2, y - q / 2, q, q); }
  D.plan(cx, p, lib, lw, false, ghost?.move ? ghost.id : 0);
  if (heat) { let m = .01; for (const v of sim.heat) if (v > m) m = v; for (let c = 0; c < sim.heat.length; c++) { const v = sim.heat[c] / m; if (v > .03) { cx.fillStyle = `rgba(240,130,60,${Math.min(.5, v * .55)})`; cx.fillRect(c % p.W + .06, Math.floor(c / p.W) + .06, .88, .88); } } }
  const text = (t: string, x: number, y: number, px: number, col = '#25292d') => { cx.textAlign = 'center'; cx.lineJoin = 'round'; cx.font = `500 ${px / cam.s}px Jost,sans-serif`; cx.lineWidth = 3.5 / cam.s; cx.strokeStyle = '#ffffffe8'; cx.strokeText(t, x, y); cx.fillStyle = col; cx.fillText(t, x, y); };
  for (const n of sim.nodes) { if (ghost?.move && ghost.id === n.it.id) continue; const sp = spec(n.it, lib), [w, h] = size(n.it, sp); if (!n.ok) { cx.fillStyle = '#e0701f'; cx.beginPath(); cx.arc(n.it.x + w - .14, n.it.y + .14, .08, 0, 7); cx.fill(); } if (n.plan) { text(n.name, n.it.x + w / 2, n.it.y + h + 12 / cam.s, 13); if (n.n) text(`${n.n}/${n.cap}`, n.it.x + w / 2, n.it.y - 4 / cam.s, 13); } if (heat && n.ok) text(sim.usage(n).use + ' %', n.it.x + w / 2, n.it.y + h / 2 + 5 / cam.s, 14); }
  if (sel && 'item' in sel) { const id = sel.item, it = p.items.find(i => i.id === id); if (it) { const [w, h] = size(it, spec(it, lib)); cx.lineWidth = 1.8 / cam.s; cx.strokeStyle = '#25292d'; cx.beginPath(); cx.roundRect(it.x + .03, it.y + .03, w - .06, h - .06, .2); cx.stroke(); } }
  if (sel && 'fork' in sel) { cx.lineWidth = 2 / cam.s; cx.strokeStyle = '#25292d'; cx.beginPath(); cx.arc(sel.fork % p.W + .5, Math.floor(sel.fork / p.W) + .5, .24, 0, 7); cx.stroke(); }
  for (const [c, R] of Object.entries(p.rules || {})) for (const [d, v] of Object.entries(R)) { const [u, z] = DIR[+d]; text(ruleName(v), +c % p.W + .5 + u * .62, Math.floor(+c / p.W) + .5 + z * .62 + (z ? 4 / cam.s : -5 / cam.s), 12, '#5f676f'); }
  if (mouse && hov && !ghost && !act) { const g = grid(p, lib)[hov[1] * p.W + hov[0]]; if (g) { const [w, h] = size(g.it, g.s); text(g.s.name, g.it.x + w / 2, g.it.y + h + 13 / cam.s, 13); } }
  const few = sim.people.filter(x => x.st !== 'fuera').length <= 6;
  for (const o of sim.people) { if (o.st === 'fuera') continue; const [x, y] = sim.pos(o), r = o.st === 'dentro' ? .11 : Math.max(.2, 3 / cam.s); D.figure(cx, o.sh, x, y, r); cx.fillStyle = D.color(rgb(o.n), lens); cx.fill(); cx.lineWidth = Math.max(.03, 1.2 / cam.s); cx.strokeStyle = '#6d767d'; cx.stroke(); if (o.carry && o.st !== 'dentro') { cx.fillStyle = '#e8a11c'; cx.beginPath(); cx.arc(x + r * .85, y - r * .85, r * .42, 0, 7); cx.fill(); cx.stroke(); } if (sel && 'person' in sel && sel.person === o.id) { cx.beginPath(); cx.arc(x, y, r * 1.7, 0, 7); cx.lineWidth = 2.5 / cam.s; cx.stroke(); } }
  if (few) for (const o of sim.people) if (o.st !== 'fuera' && o.st !== 'dentro') { const [x, y] = sim.pos(o), t = sim.doing(o); if (t && t !== 'espera') text(t, x, y - .28 - 3 / cam.s, 13); }
  if (ghost) D.piece(cx, ghost, lib, lw * 1.2, { bad: !fits(p, ghost, lib), lift: true });
  if (box) { cx.lineWidth = 2.5 / cam.s; cx.strokeStyle = '#25292d'; cx.fillStyle = '#25292d14'; cx.setLineDash([.25, .16]); const x = Math.min(box[0], box[2]), y = Math.min(box[1], box[3]), w = Math.abs(box[0] - box[2]) + 1, h = Math.abs(box[1] - box[3]) + 1; cx.fillRect(x, y, w, h); cx.strokeRect(x, y, w, h); cx.setLineDash([]); }
}

// ---------- Punteros ----------
type Pt = [number, number]; const P = new Map<number, Pt>(); let act: { k: string; s: Pt; l: Pt; mv: number; c: Pt; o: Pt; n: number } | null = null;
const at = (e: MouseEvent): Pt => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, wld = (q: Pt): Pt => [cam.x + (q[0] - vw / 2) / cam.s, cam.y + (q[1] - vh / 2) / cam.s], tileOf = (w: Pt): Pt => [Math.floor(w[0]), Math.floor(w[1])], inside = (c: Pt) => c[0] >= 0 && c[1] >= 0 && c[0] < plan().W && c[1] < plan().H;
const clampCam = () => { const p = plan(); cam.s = Math.max(8, Math.min(110, cam.s)); cam.x = Math.max(-4, Math.min(p.W + 20, cam.x)); cam.y = Math.max(0, Math.min(p.H + 6, cam.y)); }, zoom = (f: number, q: Pt) => { const a = wld(q); cam.s *= f; clampCam(); const b = wld(q); cam.x += a[0] - b[0]; cam.y += a[1] - b[1]; clampCam(); };
let g0: ReturnType<typeof grid> = [];
function stroke(to: Pt) { if (!act) return; const p = plan(), c = act.c; for (let i = 0; i < 80 && (c[0] !== to[0] || c[1] !== to[1]); i++) { const dx = to[0] - c[0], dy = to[1] - c[1], n: Pt = Math.abs(dx) >= Math.abs(dy) ? [c[0] + Math.sign(dx), c[1]] : [c[0], c[1] + Math.sign(dy)]; if (inside(n) && inside(c)) { const a = c[1] * p.W + c[0], b = n[1] * p.W + n[0]; if (act.k === 'borrar') { if (zap(b)) act.n++; } else if (g0[a] && g0[a]!.it === g0[b]?.it) { /* dentro de la misma pieza la línea ya existe */ } else { const d = DIR.findIndex(q => q[0] === n[0] - c[0] && q[1] === n[1] - c[1]); if (link(p, a, d, g0)) act.n++; else { const q = g0[b]?.kind === 'solid' ? g0[b] : g0[a]; if (q && !act.o[0]) { act.o[0] = 1; if (!act.n) toast(`En ${q.s.name.toLowerCase()} se entra por la flecha blanca y se sale por la gris`); } return; } } } else if (act.k === 'linea' && inside(c)) return; c[0] = n[0]; c[1] = n[1]; } }
cv.onpointerdown = e => {
  cv.setPointerCapture(e.pointerId); const q = at(e); mouse = e.pointerType === 'mouse'; P.set(e.pointerId, q); if (P.size === 2) { if (act && (act.k === 'linea' || act.k === 'borrar')) finishStroke(act.n < 3); box = null; act = { k: 'pinch', s: q, l: q, mv: 0, c: [0, 0], o: [0, 0], n: 0 }; return; } if (P.size > 2) return;
  const p = plan(), w = wld(q), c = tileOf(w), here = inside(c) ? grid(p, lib)[c[1] * p.W + c[0]] : null; act = { k: 'pan', s: q, l: q, mv: 0, c, o: [0, 0], n: 0 };
  if (e.button === 2 && ghost) { act = null; pick('mano'); return; }
  if (e.button === 2 || e.shiftKey || tool === 'borrar' && e.button === 0) { sel = null; snap(); act.k = 'borrar'; if (inside(c) && zap(c[1] * p.W + c[0])) act.n = 1; card(); return; }
  if (e.button !== 0) return;
  if (ghost) { if (mouse) { act = null; if (!build()) toast('Ahí no cabe'); return; } const [a, b] = size(ghost, spec(ghost, lib)); if (w[0] > ghost.x - .4 && w[1] > ghost.y - .4 && w[0] < ghost.x + a + .4 && w[1] < ghost.y + b + .4) { act.k = 'ghost'; act.o = [w[0] - ghost.x, w[1] - ghost.y]; } return; }
  if (tool === 'unir' && inside(c)) { act.k = 'unir'; box = [...c, ...c] as typeof box; sel = null; card(); return; }
  // Desde la salida de una pieza, desde la entrada del plano o, con ratón, desde cualquier baldosa libre, se traza
  const d = here ? (here.s.outD + here.it.r) % 4 : 0, edge = here && (here.kind === 'out' || here.kind === 'both') && (w[0] - c[0] - .5) * DIR[d][0] + (w[1] - c[1] - .5) * DIR[d][1] > .22;
  if (tool === 'linea' || edge || !here && inside(c) && (mouse || c[1] * p.W + c[0] === p.in && p.type !== 'barrio')) { snap(); g0 = grid(p, lib); act.k = 'linea'; act.c = [Math.max(0, Math.min(p.W - 1, c[0])), c[1]]; }
  else if (here) { act.k = 'pieza'; act.n = here.it.id; act.o = [w[0] - here.it.x, w[1] - here.it.y]; }
};
cv.onpointermove = e => {
  if (e.pointerType === 'mouse') { const w = wld(at(e)), c = tileOf(w); hov = inside(c) ? c : null; mouse = true; if (ghost && !act) { const [a, b] = size(ghost, spec(ghost, lib)); ghost.x = Math.round(w[0] - a / 2); ghost.y = Math.round(w[1] - b / 2); } }
  if (!P.has(e.pointerId) || !act) return; const q = at(e); if (act.k === 'pinch' && P.size >= 2) { const o = [...P.values()].slice(0, 2); P.set(e.pointerId, q); const n = [...P.values()].slice(0, 2), L = (r: Pt[]) => Math.hypot(r[0][0] - r[1][0], r[0][1] - r[1][1]) || 1, M = (r: Pt[]): Pt => [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], a = M(o), b = M(n); cam.x -= (b[0] - a[0]) / cam.s; cam.y -= (b[1] - a[1]) / cam.s; zoom(L(n) / L(o), b); return; }
  P.set(e.pointerId, q); if (act.k === 'pinch') return; act.mv = Math.max(act.mv, Math.hypot(q[0] - act.s[0], q[1] - act.s[1])); const w = wld(q), c = tileOf(w);
  if (act.k === 'linea' || act.k === 'borrar') stroke([Math.max(0, Math.min(plan().W - 1, c[0])), Math.max(0, Math.min(plan().H - 1, c[1]))]); else if (act.k === 'pieza') { if (act.mv > 6) { const it = plan().items.find(i => i.id === act!.n)!; ghost = { ...it, move: true }; sel = null; act.k = 'mover'; card(); } } else if ((act.k === 'ghost' || act.k === 'mover') && ghost) { ghost.x = Math.round(w[0] - act.o[0]); ghost.y = Math.round(w[1] - act.o[1]); live(); } else if (act.k === 'unir' && box) { box[2] = Math.max(0, Math.min(plan().W - 1, c[0])); box[3] = Math.max(0, Math.min(plan().H - 1, c[1])); } else if (act.mv > 7) { cam.x -= (q[0] - act.l[0]) / cam.s; cam.y -= (q[1] - act.l[1]) / cam.s; clampCam(); } act.l = q;
};
function finishStroke(cancel = false) { if (!act) return; if (!act.n || cancel) { const u = undoS.pop(); if (u && act.n) { Object.assign(plan(), u); touched(); } return; } fold = true; touched(); card(true); hud(); }
function finishBox() { const p = plan(), b = box!; const r: [number, number, number, number] = [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])]; let n = 1; while (lib[`sistema-${n}`]) n++; const g = group(p, lib, r, `sistema-${n}`, `Sistema ${n}`); if (typeof g === 'string') { box = null; toast(g); return; } measure(g.sys, { ...lib, [g.sys.id]: g.sys }); if (!g.sys.prof) { box = null; toast(`No funciona solo: falta ${g.sys.why}`); return; } sel = { join: g }; card(); }
const up = (e: PointerEvent) => { if (!P.delete(e.pointerId) || !act) return; if (act.k === 'pinch') { if (!P.size) act = null; return; } if (act.k === 'linea' || act.k === 'borrar') { const still = act.k === 'linea' && !act.n && act.mv <= 7, w = wld(act.l); finishStroke(e.type === 'pointercancel'); if (still) tap(w); } else if (act.k === 'mover') { const was = ghost; act = null; if (!build()) { ghost = null; toast('Ahí no cabe'); card(); } else if (was) { sel = null; card(); } } else if (act.k === 'unir') finishBox(); else if ((act.k === 'pan' || act.k === 'pieza') && act.mv <= 7 && e.type === 'pointerup') tap(wld(act.l)); act = null; };
cv.onpointerup = up; cv.onpointercancel = up; cv.onpointerleave = () => { hov = null; }; cv.oncontextmenu = e => e.preventDefault(); let spin = 0; cv.addEventListener('wheel', e => { e.preventDefault(); const over = hov && grid(plan(), lib)[hov[1] * plan().W + hov[0]]; if (!e.ctrlKey && (ghost || over)) { spin += e.deltaY; if (Math.abs(spin) >= 40) { if (!ghost && over) sel = { item: over.it.id }; rotate(Math.sign(spin)); spin = 0; } return; } zoom(Math.exp(-e.deltaY * .0015), at(e)); }, { passive: false });
function tap(w: Pt) {
  const p = plan(), c = tileOf(w); if (ghost) { const [a, b] = size(ghost, spec(ghost, lib)); ghost.x = Math.round(w[0] - a / 2); ghost.y = Math.round(w[1] - b / 2); return live(); }
  let d = Math.max(.34, 14 / cam.s), who: Person | null = null; for (const o of sim.people) if (o.st !== 'fuera') { const [x, y] = sim.pos(o), l = Math.hypot(x - w[0], y - w[1]); if (l < d) { d = l; who = o; } }
  const g = inside(c) ? grid(p, lib)[c[1] * p.W + c[0]] : null; sel = who && !(sel && 'person' in sel && sel.person === who.id && g) ? { person: who.id } : g ? { item: g.it.id } : inside(c) && p.out[c[1] * p.W + c[0]] & p.out[c[1] * p.W + c[0]] - 1 ? { fork: c[1] * p.W + c[0] } : null; if (tool === 'unir') box = null; card();
}
addEventListener('keydown', e => { const T = e.target as HTMLElement; if (/INPUT|SELECT/.test(T.tagName)) return; const k = e.key.toLowerCase(), b = T.tagName === 'BUTTON'; if (k === 'q') rotate(-1); else if (k === 'e' || k === 'r') rotate(1); else if (k === 'delete' || k === 'backspace') { const id = sel && 'item' in sel ? sel.item : 0, it = plan().items.find(i => i.id === id); if (it) { snap(); drop(it); sel = null; touched(); card(true); } } else if (k === 'l') pick('linea'); else if (k === 'escape') { if (ghost || sel || tool !== 'mano') pick('mano'); else back(); } else if (k === 'enter' && !b && ghost) build(); else if (k === ' ' && !b) { e.preventDefault(); setSpeed(speed ? 0 : 1); } else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); } });

// ---------- Arranque ----------
const KEY = 'ciudad-rgb-6'; interface Save { v: 6 | 7; lib: Library; camp: typeof camp }
const pack = (): Save => ({ v: 7, lib: Object.fromEntries(Object.entries(lib).filter(([k, v]) => !BASE_LIB[k] || JSON.stringify(v) !== JSON.stringify(BASE_LIB[k]))), camp }); function save() { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { /* sin almacenamiento */ } }
function fresh() { lib = structuredClone(BASE_LIB); camp = { step: 0, on: true, done: false }; stack = []; D.forget(); }
function home() { const p = plan(), side = vw >= 900 ? 350 : 0, w = vw - side; cam.s = Math.max(9, Math.min(64, w / (p.W + 1.8), (vh - (side ? 110 : 170)) / (p.H + .6))); cam.x = p.W / 2 + side / 2 / cam.s; cam.y = (vh / 2 - 64) / cam.s; }
/** Si la tarjeta tapa lo que se coloca, desplaza el plano. */
function reveal() { if (act || mouse || vw >= 900) return; home(); if (!ghost) return; const [, h] = size(ghost, spec(ghost, lib)), floor = vh - $('card').offsetHeight - 26, bottom = (ghost.y + h - cam.y) * cam.s + vh / 2; if (bottom > floor) cam.y += (bottom - floor) / cam.s; }
let sized = false; const ro = new ResizeObserver(() => { dpr = Math.min(2.5, devicePixelRatio || 1); vw = cv.clientWidth || 1; vh = cv.clientHeight || 1; cv.width = vw * dpr; cv.height = vh * dpr; if (!sized) { sized = true; home(); } });
let last = 0, hudT = 0, acc = 0; function frame(t: number) { const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; acc = Math.min(6, acc + dt * speed * 4); while (acc >= .1) { acc -= .1; sim.step(.1); } draw(); if (t - hudT > 250) { hudT = t; hud(); } requestAnimationFrame(frame); }
function start(d?: Save) { let ok = false; try { const s: Save = d?.v ? d : JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.v === 6 || s?.v === 7) { lib = { ...structuredClone(BASE_LIB), ...s.lib }; if (s.v === 6) for (const [k, q] of Object.entries(s.lib)) { if (BASE_LIB[k]) lib[k] = structuredClone(BASE_LIB[k]); else { orient(q, lib); clean(q, lib); q.stale = true; } } camp = s.camp; ok = true; } } catch { /* partida ilegible */ } if (!ok) fresh(); if (camp.on && !camp.done) goTask(); else { stack = [Object.values(lib).find(q => !BASE_LIB[q.id] && q.items.length)?.id || 'estudio']; enter(); } ro.observe(cv); setSpeed(1); requestAnimationFrame(frame); }
const hot = (window as any).claude?.hot; if (hot?.snapshot) hot.snapshot(pack); if (hot?.ready) hot.ready(start); else start(hot?.data);
Object.assign(window, { ciudad: { get lib() { return lib; }, get sim() { return sim; }, get camp() { return camp; }, cam, goTask } });
