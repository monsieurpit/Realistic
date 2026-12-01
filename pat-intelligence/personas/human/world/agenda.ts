/* The world's own agenda (roadmap §77; PatOS 4.6.0 beta 12; docs/FELIX-OTHERS.md §4). The World Persona proposes small
   things hour by hour (world/persona.ts, world/events.ts); this gives the world objectives that run for months, with
   their own constraints, that Félix can touch but not control:

     roadwork      the city's construction season (mid-April to mid-November; never in winter, never two stretches at once,
                   nothing over the holidays): a few stretches a season on Wellington, de l'Église and Verdun Avenue, each
                   two to four weeks, with a sign on the sidewalk. Objective: the season's stretches get done
     Wellington    the summer pedestrian street (a real Verdun tradition): from mid-June to Labour Day, cars out, patios out
     a struggling  Pixel Échange, the used-games store, has a health that drifts with the economy and rises a little with
     shop          its sales. Félix is one customer among many: his visits add to it, but they can't decide it. Below a
                   point the owner puts up a closing-sale sign; if it keeps falling, the store closes for good
   Every action goes through the world's validator like any event (world/events.ts › applyEvent). Deterministic (the
   world's dice). The numbers are this model's; the season and the pedestrian street follow how Verdun actually works. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';
import { applyEvent } from './events.ts';
import type { World } from './index.ts';

export interface AgendaState { v: 1; season: { year: number; planned: number; done: number; current: { place: string; until: string; street: string } | null }; promenade: string | null; shop: { health: number; visits: number; sign: string | null; closed: string | null; replaced?: string }; log: Array<{ at: string; what: string }>; lastDay: string | null }
const STRETCHES: Array<[string, string]> = [['place:bakery', 'Wellington'], ['place:pharmacy', 'Wellington'], ['place:pharmaprix', 'de l\'Église'], ['place:pizza', 'Verdun Avenue'], ['place:cafe', 'Wellington'], ['place:td', 'de l\'Église']];
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

export class Agenda {
  s: AgendaState;
  constructor(s: AgendaState | null) { this.s = s && s.v === 1 ? s : { v: 1, season: { year: 0, planned: 0, done: 0, current: null }, promenade: null, shop: { health: 0.5, visits: 0, sign: null, closed: null }, log: [], lastDay: null }; }
  /** Félix bought or browsed at the shop (one customer among many) */
  visit(placeId: string): void { if (placeId === 'games' || placeId === 'place:games') { this.s.shop.visits++; this.s.shop.health = r3(Math.min(1, this.s.shop.health + 0.002)); /* (three visits a week offset about half the slow decline: he helps, he doesn't decide) */ } }
  private note(at: Date, what: string): void { this.s.log = [...this.s.log, { at: at.toISOString(), what }].slice(-30); }
  /** once a day: the city's season, the summer street, the shop */
  day(at: Date, world: World): string[] {
    const L = local(at); if (this.s.lastDay === L.date) return []; this.s.lastDay = L.date; const out: string[] = []; const md = L.date.slice(5); const y = Number(L.date.slice(0, 4)); const d = (k: string): number => dice('agenda:' + k + ':' + L.date);
    const S = this.s.season; if (S.year !== y) { S.year = y; S.planned = 2 + Math.floor(dice('agenda:plan:' + y) * 3); S.done = 0; S.current = null; }
    const inSeason = md >= '04-15' && md <= '11-15';
    if (S.current && L.date > S.current.until) { S.done++; out.push('The roadwork on ' + S.current.street + ' is done'); S.current = null; }
    if (inSeason && !S.current && S.done < S.planned && d('start') < 0.04) { const [place, street] = STRETCHES[Math.floor(d('where') * STRETCHES.length)]; const weeks = 2 + Math.floor(d('weeks') * 3); const end = new Date(at.getTime() + weeks * 7 * 864e5);
      const r = applyEvent(world, { kind: 'construction', what: 'The city is redoing the sidewalk on ' + street, place, startsAt: at.toISOString(), endsAt: end.toISOString(), cause: 'the city\'s construction season (' + (S.done + 1) + ' of ' + S.planned + ' stretches this year)', sign: 'Trottoir fermé — passez de l\'autre côté', visibility: 'public' }, at, 'world:agenda');
      if (r.ok) { S.current = { place, until: local(end).date, street }; out.push('Roadwork started on ' + street + ' (' + weeks + ' weeks)'); } }
    if (md >= '06-15' && md <= '09-07' && (!this.s.promenade || L.date > this.s.promenade)) { /* (a sign lasts at most 30 days in the world's contract: renewed until Labour Day) */ const end = new Date(Date.parse(y + '-09-07T23:00:00Z')); const r = applyEvent(world, { kind: 'sign', what: 'Wellington is a pedestrian street for the summer: patios out, no cars', place: 'place:gaby', startsAt: at.toISOString(), endsAt: end.getTime() - at.getTime() <= 30 * 864e5 ? end.toISOString() : new Date(at.getTime() + 30 * 864e5).toISOString(), cause: 'Verdun\'s summer pedestrian street', sign: 'Promenade Wellington', visibility: 'public' }, at, 'world:agenda'); if (r.ok) { const first = !this.s.promenade || this.s.promenade.slice(0, 4) !== String(y); this.s.promenade = local(new Date(Math.min(end.getTime(), at.getTime() + 30 * 864e5))).date; if (first) out.push('Wellington went pedestrian for the summer'); } }
    const sh = this.s.shop; if (!sh.closed) { sh.health = r3(Math.max(0, Math.min(1, sh.health - 0.0015 + (d('sales') - 0.5) * 0.02 + ([11, 12].includes(L.m) ? 0.006 : 0)))); // (slow decline, good and bad weeks, the holidays help)
      if (sh.health < 0.15 && !sh.sign) { sh.sign = L.date; const r = applyEvent(world, { kind: 'sign', what: 'Pixel Échange has a closing-sale sign in the window', place: 'place:games', startsAt: at.toISOString(), endsAt: new Date(at.getTime() + 28 * 864e5).toISOString(), cause: 'sales have been down for months', sign: 'Liquidation — tout doit partir', visibility: 'public' }, at, 'world:agenda'); void r; out.push('Pixel Échange put up a closing-sale sign'); }
      else if (sh.sign && sh.health >= 0.25) { sh.sign = null; out.push('Pixel Échange took the closing-sale sign down: things picked up'); }
      else if (sh.sign && (Date.parse(L.date) - Date.parse(sh.sign)) / 864e5 > 28 && sh.health < 0.15) { sh.closed = L.date; world.store.apply({ kind: 'remove', entity: 'place:games', at: at.toISOString(), cause: 'Pixel Échange closed for good: sales never came back', source: 'world:agenda', key: 'games-closed' } as never, at); out.push('Pixel Échange closed for good'); } }
    if (sh.closed && !sh.replaced && (Date.parse(L.date) - Date.parse(sh.closed)) / 864e5 > 60 && d('open') < 0.05) { sh.replaced = L.date; // (beta 15, §51: an empty storefront doesn't stay empty: a new business, with its own hours)
      world.store.apply({ kind: 'create', entity: 'place:bubble_tea', type: 'place', name: 'Thé Bulle Verdun (bubble tea)', props: { basis: 'fictional', kind: 'cafe', area: 'area:verdun', street: 'street:wellington', coord: [45.4637, -73.5644], hours: { '0': [[12 * 60, 21 * 60]], '1': [[12 * 60, 21 * 60]], '2': [[12 * 60, 21 * 60]], '3': [[12 * 60, 21 * 60]], '4': [[12 * 60, 22 * 60]], '5': [[12 * 60, 22 * 60]], '6': [[11 * 60, 22 * 60]] }, about: 'opened where Pixel Échange used to be', services: ['drinks'] }, at: at.toISOString(), cause: 'a new business in the old Pixel Échange storefront', source: 'world:agenda', key: 'bubble-tea' } as never, at); world.invalidateRoutes(); out.push('A bubble tea place opened where Pixel Échange used to be'); }
    /* (beta 19) a neighbourhood that changes: Verdun has been gentrifying for a decade (new condos on and off Wellington, rents
       rising faster than the city's). A condo project is announced in a spring, built over about 14 months (its site renewed
       each month in the world's contract, which caps an event at 30 days), and then it's there: new neighbours, and rent
       pressure on the old buildings around it (life/career.ts reads condoPressure) */
    const C = (this.s as unknown as { condo?: { announced: string; done?: string; renewed?: string } }); if (!C.condo && md >= '04-01' && md <= '06-30' && d('condo') < 0.01) { C.condo = { announced: L.date };
      world.store.apply({ kind: 'create', entity: 'place:condo_site', type: 'place', name: 'the construction site of the new condos on Wellington', props: { basis: 'fictional', kind: 'site', area: 'area:verdun', street: 'street:wellington', coord: [45.4626, -73.5672], hours: {} }, at: at.toISOString(), cause: 'a developer bought the old garage lot', source: 'world:agenda', key: 'condo-site' } as never, at); world.invalidateRoutes(); out.push('A condo project was announced on Wellington, where the old garage was'); }
    if (C.condo && !C.condo.done) { const months = (Date.parse(L.date) - Date.parse(C.condo.announced)) / 864e5 / 30;
      if (months >= 14) { C.condo.done = L.date; world.store.apply({ kind: 'remove', entity: 'place:condo_site', at: at.toISOString(), cause: 'the building is finished', source: 'world:agenda', key: 'condo-site-done' } as never, at); world.store.apply({ kind: 'create', entity: 'place:condos', type: 'place', name: 'Le Wellington (new condos)', props: { basis: 'fictional', kind: 'residential', area: 'area:verdun', street: 'street:wellington', coord: [45.4626, -73.5672], hours: {} }, at: at.toISOString(), cause: 'the new condo building opened', source: 'world:agenda', key: 'condos' } as never, at); world.invalidateRoutes(); out.push('The new condo building on Wellington is finished: moving trucks, new faces'); }
      else if (!C.condo.renewed || (Date.parse(L.date) - Date.parse(C.condo.renewed)) / 864e5 >= 28) { C.condo.renewed = L.date; applyEvent(world, { kind: 'construction', what: 'Cranes and fences: the condo building going up on Wellington', place: 'place:condo_site', startsAt: at.toISOString(), endsAt: new Date(at.getTime() + 29 * 864e5).toISOString(), cause: 'the condo project (month ' + (Math.floor(months) + 1) + ' of about 14)', sign: 'Projet Le Wellington — condos à partir de 389 900 $', visibility: 'public' }, at, 'world:agenda'); } }
    for (const o of out) this.note(at, o); return out;
  }
  /** (beta 19) gentrification pressure on rents nearby: 0 none, up to ~0.01 extra on a renewal once the condos are underway */
  condoPressure(): number { const c = (this.s as unknown as { condo?: { announced: string; done?: string } }).condo; return c ? (c.done ? 0.01 : 0.005) : 0; }
  view(): Record<string, unknown> { return { roadwork: this.s.season, promenade: this.s.promenade, shop: this.s.shop, log: this.s.log.slice(-8).reverse() }; }
}
