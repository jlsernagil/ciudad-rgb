// Vivienda: en vez de visitas, gente que vive dentro varios días.
// Cada necesidad la resuelve un elemento distinto; comer es una cadena: despensa, cocina y mesa.
import type { Blueprint, Library, Need, Needs, Profile, RGB } from './types.ts';
import { ELEMENTS } from '../data/catalog.ts';
import { EXIT, Interior, type Person, type Runtime } from './design.ts';
import { itemsIn } from './plan.ts';
import { newAgent } from './traffic.ts';

export const NEEDS: Need[] = ['comida', 'sueno', 'bano', 'higiene', 'ocio'];
export const NEED_NAME: Record<Need, string> = { comida: 'Comida', sueno: 'Sueño', bano: 'Baño', higiene: 'Higiene', ocio: 'Ocio' };
/** Estado visible cuando una necesidad baja de 30. */
export const STATE: Record<Need, string> = { comida: 'hambre', sueno: 'cansancio', bano: 'baño', higiene: 'suciedad', ocio: 'aburrimiento' };
/** Pérdida por hora despierto. */
export const LOSS: Needs = { comida: 7, sueno: 6, bano: 11, higiene: 5, ocio: 6 };
const HOUR = 10, DAY = 240, STOCK = 6;

export interface Dweller extends Person { name: string; n: Needs; child: number; ill: boolean; asleep: boolean; outside: boolean; back: number; gone: number; skip: Partial<Record<string, number>>; wake: number }
const NAMES = ['Ana', 'Luis', 'Marta', 'Hugo', 'Inés', 'Teo', 'Olga', 'Raúl', 'Vera', 'Iván', 'Noa', 'Pau'];

export class Home extends Interior {
  folk: Dweller[] = []; stock = 0; births = 0; days = 0; dwellers: number;
  private sum = { n: { comida: 0, sueno: 0, bano: 0, higiene: 0, ocio: 0 } as Needs, k: 0, ill: 0, walk: 0, queue: 0, use: 0, meals: 0, hungry: 0 };
  private restocked = -1; private night = -1;
  /** dwellers: cuántos adultos viven al empezar. Por defecto, tantos como plazas para dormir. */
  constructor(bp: Blueprint, lib: Library, dwellers = 0) {
    super(bp, lib); this.t = 17 * HOUR; this.missing = this.missing.filter(m => m === 'suelo en la entrada'); if (!this.beds()) this.missing.push('una cama'); this.dwellers = dwellers || Math.max(1, this.beds()); this.wip = this.dwellers;
    for (let i = 0; i < this.dwellers; i++) this.join(0, i);
  }
  beds() { let n = 0; for (const r of this.rt.values()) if (r.u.role === 'cama' && this.usable(r)) n += r.u.cap; return n; }
  get hour() { return this.t % DAY / HOUR; }
  get day() { return Math.floor(this.t / DAY); }
  get quiet() { return this.folk.every(p => p.outside || p.asleep); }
  /** Jornadas completas medidas; la primera noche es de adaptación. */
  override get rounds() { return Math.max(0, Math.floor((this.t - 17 * HOUR) / DAY) - 1); }
  private join(child: number, i: number) {
    const p: Dweller = { ...newAgent(this.seq++), todo: [], goal: 0, seat: -1, k: 0, T: 0, ex: -1, out: null, t0: this.t, svc: 0, queue: 0, eff: [0, 0, 0], pay: 0, price: 0, v: [70, 60, 50], hold: false, pre: 0, bad: false, sh: child ? 1 : 0, name: NAMES[i % NAMES.length], n: { comida: 45, sueno: 55, bano: 35, higiene: 45, ocio: 40 }, child, ill: false, asleep: false, outside: true, back: this.t + 1 + i * 2, gone: -1, skip: {}, wake: 6.6 + Math.random() * .9 };
    this.folk.push(p); return p;
  }
  // ---------- Qué hacer ahora ----------
  protected override refill(p0: Person) {
    const p = p0 as Dweller; if (p.todo.length) return; const h = this.hour, n = p.n, can = (r: string) => !(p.skip[r]! > this.t), add = (...r: string[]) => { if (r.every(can)) { p.todo = r; return true; } return false; };
    p.eff[2] = 0; const late = h >= 21.5 || h < 5.5;
    if (n.bano < 25 && add('inodoro')) return;
    if ((late || n.sueno < 15) && !(h > 7 && h < 12)) { if (n.bano < 60 && add('inodoro')) return; if (add('cama')) return; }
    if (h > 7.8 && h < 10 && p.gone < this.day) { p.gone = this.day; p.eff[2] = 1; return; }
    if (n.comida < 62 && add('despensa', 'fogon', 'mesa')) return; if (n.bano < 50 && add('inodoro')) return; if (n.higiene < 55 && add('ducha')) return; if (n.ocio < 85 && add('sofa')) return;
  }
  /** eff[2] = 1 marca que sale de casa. Sin nada que hacer, pasea por el suelo libre. */
  protected override idle(p: Person) { return p.eff[2] === 1 ? EXIT : 0; }
  protected override admits(p0: Person, r: Runtime) { const p = p0 as Dweller; if (r.u.role === 'despensa') return this.stock >= 1; if (r.it.t === 'camadoble') return !p.child; if (r.it.t === 'cama' && !p.child) return ![...this.rt.values()].some(o => o.it.t === 'camadoble' && o.load < o.u.cap); return true; }
  protected override lacks(p0: Person) { const p = p0 as Dweller; p.skip[p.todo[0]] = this.t + 12; if (p.todo[0] === 'despensa' || p.todo[0] === 'fogon' || p.todo[0] === 'mesa') this.sum.hungry++; p.todo = []; this.refill(p); }
  protected override lasts(p0: Person, r: Runtime) { const p = p0 as Dweller; if (r.u.role !== 'cama') return r.u.t; p.asleep = true; const h = this.hour; return Math.max(8, (p.wake - h + (h > 12 ? 24 : 0)) * HOUR); }
  protected override served(p0: Person, r: Runtime) {
    const p = p0 as Dweller, need = ELEMENTS[r.it.t].need; p.asleep = false; if (r.u.role === 'despensa') this.stock--; if (r.u.role === 'mesa') this.sum.meals++;
    const tv = r.it.t === 'sofa' && this.bp.rooms.some(a => { const l = itemsIn(this.bp, a); return l.some(i => i.id === r.it.id) && l.some(i => i.t === 'tv'); });
    if (need) for (const k of NEEDS) if (need[k]) p.n[k] = Math.min(100, p.n[k] + need[k]! * (tv ? 2 : 1)); if (r.u.role === 'cama' && Math.random() < .5) p.ill = false;
  }
  override stuck(a: Person) { const door = a.goal > 0 && this.rt.get(a.goal)!.in.some(d => d.cell === this.net.neighbor(a.c, a.d)); if (a.wait > 25) this.fail(a); else if (!door || a.wait > 15) this.net.uturn(a); }
  protected override fail(p0: Person) { const p = p0 as Dweller; this.net.remove(p); if (p.goal > 0) { const r = this.rt.get(p.goal)!; r.load = Math.max(0, r.load - 1); if (p.seat >= 0) r.seats[p.seat] = null; } p.goal = 0; p.seat = -1; p.todo = []; this.exit(p, 3); this.failed++; }
  override left(p: Person) { const h = this.hour; this.exit(p as Dweller, ((p as Dweller).child ? 15.5 : 17) * HOUR - h * HOUR + Math.random() * 12); }
  private exit(p: Dweller, wait: number) { const i = this.people.indexOf(p); if (i >= 0) this.people.splice(i, 1); p.st = 'off'; p.outside = true; p.asleep = false; p.goal = 0; p.seat = -1; p.ex = -1; p.back = this.t + Math.max(2, wait); p.t0 = this.t; }
  // ---------- Entradas, relojes y familia ----------
  protected override spawn(dt: number) {
    const h = this.hour, d = this.day; if (h >= 6 && this.restocked < d) { this.restocked = d; this.stock = [...this.rt.values()].filter(r => r.it.t === 'despensa').length * STOCK; } if (this.restocked < 0) { this.restocked = 0; this.stock = [...this.rt.values()].filter(r => r.it.t === 'despensa').length * STOCK; }
    if (this.missing.length) return;
    if (h >= 3 && h < 4 && this.night < d) { this.night = d; this.grow(); }
    for (const p of this.folk) {
      if (p.outside) {
        if (this.t < p.back) continue; const away = (this.t - p.t0) / HOUR;
        if (away > 3) { p.n.comida = Math.max(35, p.n.comida - away * 2); p.n.sueno = Math.max(0, p.n.sueno - away * LOSS.sueno); p.n.bano = 35; p.n.higiene = Math.max(0, p.n.higiene - away * LOSS.higiene); p.n.ocio = Math.max(0, p.n.ocio - away * 5); }
        p.outside = false; p.back = this.t + .6; if (this.net.inject(p, this.dIn[0].cell, this.dIn[0].p)) this.people.push(p); else { p.outside = true; p.t0 = this.t; } continue;
      }
      for (const k of NEEDS) p.n[k] = Math.max(0, p.n[k] - LOSS[k] / HOUR * dt * (p.asleep ? .3 : 1)); if (p.asleep) p.n.sueno = Math.min(100, p.n.sueno + dt * 1.35);
      if (!p.ill && Math.random() < dt * (p.n.higiene < 20 ? .002 : 0) + dt * (p.n.comida < 10 ? .002 : 0)) p.ill = true;
      const low = Math.min(p.n.comida, p.n.sueno, p.n.higiene), mean = NEEDS.reduce((a, k) => a + p.n[k], 0) / 5; p.v[0] = Math.max(0, Math.min(100, p.v[0] + dt * (p.ill ? -.4 : low < 10 ? -.2 : .12))); p.v[1] += (mean - p.v[1]) * dt * .02;
      if (this.rounds > 0 || this.t > 17 * HOUR + DAY) { const S = this.sum; S.k += dt; if (p.ill) S.ill += dt; for (const k of NEEDS) S.n[k] += p.n[k] * dt; if (!p.asleep) { if (p.st === 'in') S.use += dt; else if (p.wait > 0) S.queue += dt; else if (p.goal !== 0) S.walk += dt; } }
    }
  }
  private grow() {
    for (const p of this.folk) if (p.child) p.child++; const free = this.beds() - this.folk.length; if (free < 1) return;
    const pair = [...this.rt.values()].some(r => r.it.t === 'camadoble' && r.seats.filter(q => q && (q as Dweller).asleep && !(q as Dweller).child).length === 2); if (!pair || Math.random() > .7) return;
    const p = this.join(1, this.folk.length); p.back = this.t + 40; p.t0 = this.t; this.births++; this.news = `Ha nacido ${p.name}`;
  }
  news = '';
  /** Media de cada necesidad ahora mismo, para los indicadores. */
  now(): Needs { const o = {} as Needs, l = this.folk.length || 1; for (const k of NEEDS) o[k] = this.folk.reduce((a, p) => a + p.n[k], 0) / l; return o; }
  override profile(): Profile | null {
    const S = this.sum; if (!S.k || this.missing.length) return null; const n = {} as Needs; for (const k of NEEDS) n[k] = Math.round(S.n[k] / S.k); const tot = S.use + S.queue + S.walk || 1, well = NEEDS.reduce((a, k) => a + n[k], 0) / 5;
    const eff: RGB = [Math.round((n.comida + n.sueno + n.higiene) / 3 * .4), Math.round(well * .3), S.meals ? -6 : 0];
    return { t: Math.round(tot / this.folk.length), cap: Math.max(1, this.beds()), perMin: 0, eff, pay: 0, price: 0, split: [S.use / tot, S.walk / tot, S.queue / tot].map(v => Math.round(v * 100)) as RGB, abandon: this.failed, rounds: this.rounds, needs: n, births: this.births, ill: Math.round(S.ill / S.k * 100) };
  }
}
export const welfare = (p: Profile) => p.needs ? Math.round(NEEDS.reduce((a, k) => a + p.needs![k], 0) / 5) : 0;
