/* Going somewhere (roadmap §23; PatOS 4.6.0 beta 11; docs/FELIX-ADULTHOOD.md §4). Trips aren't on a schedule: chances
   come up (someone proposes one, the family goes somewhere), and he decides, from money, his schedule and whether he
   wants to. At most two trips a calendar year; plenty of years have one or none.

     chances      from his life (identity/profile.ts): the family camp on Lac Kénogami every summer, where his dad goes
                  fishing (and grand-maman Lise in Jonquière); a winter weekend at the Québec City Carnival in Jay's
                  Mazda with Jay and Maude; Amira wanting to see an exhibit in Ottawa; friends camping at Oka; a weekend
                  away with a girlfriend once they've been together a while; a bus to New York after he graduates.
                  Each one comes up only some years (each one's own dice for that year)
     deciding     two trips already this year: no. School, the internship or work on those days: no (a family summer
                  week, maybe, if he can take the days). Can't afford it without wrecking his month: no. Otherwise
                  whether he wants to: how close he is to who's going, how much it'd be new, how he feels
     going        transport and lodging, booked and paid when he says yes; on the day he leaves (or cancels if he's
                  sick); while away, what the trip has to do there; coming home, a memory of it
   Costs are estimates for 2026–27 in CAD. Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Trip { id: string; what: string; where: string; with: string[]; start: string; end: string; transport: string; lodging: string; cost: number; doThere: string[]; status: 'proposed' | 'declined' | 'planned' | 'away' | 'done' | 'cancelled'; why?: string; proposedAt: string; by: string; best?: string }
export interface TravelState { v: 1; trips: Trip[]; seen: Record<string, string> }
interface Chance { id: string; what: string; where: string; with: string[]; by: string; transport: string; lodging: string; cost: number; days: number; doThere: string[]; /** this year's: proposed on, leaving on (or null if it doesn't come up this year) */ when: (year: number) => { propose: string; start: string } | null; family?: boolean; needs?: 'partner' | 'graduated' }
const sig = (x: number): number => 1 / (1 + Math.exp(-x));
const iso = (d: Date): string => d.toISOString().slice(0, 10);
const nthWd = (year: number, month: number, wd: number, n: number): string => { const d = new Date(Date.UTC(year, month - 1, 1, 12)); while (d.getUTCDay() !== wd) d.setUTCDate(d.getUTCDate() + 1); d.setUTCDate(d.getUTCDate() + (n - 1) * 7); return iso(d); };
const back = (date: string, days: number): string => iso(new Date(Date.parse(date + 'T12:00:00Z') - days * 864e5));

export const CHANCES: Chance[] = [
  { id: 'carnaval', what: 'a weekend at the Québec City Carnival', where: 'Québec City', with: ['jay', 'maude'], by: 'jay', transport: 'Jay\'s Mazda (about 3 h)', lodging: 'an Airbnb in Saint-Roch, split three ways', cost: 170, days: 2, doThere: ['the night parade on Charest', 'the ice palace and Bonhomme', 'sliding at the Terrasse Dufferin', 'caribou (too sweet) and a queue de castor', 'walking the Old City in the cold', 'poutine at 1 a.m. at Chez Ashton'],
    when: (y) => (dice('trip:carnaval:' + y) < 0.55 ? { propose: back(nthWd(y, 2, 6, 1), 18), start: nthWd(y, 2, 6, 1) } : null) },
  { id: 'kenogami', what: 'the week at the family camp on Lac Kénogami', where: 'Lac Kénogami', with: ['dad', 'mom', 'chloe'], by: 'dad', transport: 'his dad\'s F-150 (about 5 h)', lodging: 'the family camp', cost: 60, days: 6, family: true, doThere: ['fishing at dawn with his dad', 'a swim off the dock (freezing)', 'a fire, and his dad\'s stories about grand-papa', 'supper at grand-maman Lise\'s in Jonquière', 'no signal at the camp: actually reading', 'the stars, more than in Montréal'],
    when: (y) => (dice('trip:kenogami:' + y) < 0.85 ? { propose: (y) + '-06-10', start: nthWd(y, 7, 6, 2) } : null) },
  { id: 'jonquiere_xmas', what: 'a few days at grand-maman Lise\'s in Jonquière after Christmas', where: 'Jonquière', with: ['dad', 'mom', 'chloe'], by: 'dad', transport: 'his dad\'s F-150 (about 5 h, snow)', lodging: 'grand-maman\'s basement', cost: 20, days: 3, family: true, doThere: ['tourtière and too much sucre à la crème', 'cards with grand-maman (she cheats)', 'snowmobile with his uncle', 'the Rivière-aux-Sables, frozen'],
    when: (y) => (dice('trip:xmas:' + y) < 0.35 ? { propose: y + '-12-01', start: y + '-12-26' } : null) },
  { id: 'ottawa', what: 'a weekend in Ottawa with Amira (an exhibit at the National Gallery)', where: 'Ottawa', with: ['amira'], by: 'amira', transport: 'the Orléans Express bus (about 2 h 30)', lodging: 'a hostel in the ByWard Market', cost: 150, days: 2, doThere: ['the National Gallery (Amira took forever in the photo room)', 'the ByWard Market, a BeaverTail', 'walking along the canal', 'Parliament Hill at night'],
    when: (y) => (dice('trip:ottawa:' + y) < 0.3 ? { propose: back(nthWd(y, 10, 6, 2), 21), start: nthWd(y, 10, 6, 2) } : null) },
  { id: 'oka', what: 'camping at Oka with Jay and friends', where: 'Parc national d\'Oka', with: ['jay', 'maude', 'amira'], by: 'jay', transport: 'Jay\'s Mazda (about 1 h)', lodging: 'two tents at a campsite', cost: 90, days: 2, doThere: ['the beach at Oka', 'a fire and terrible guitar', 'the Calvaire trail', 'mosquitoes, so many mosquitoes'],
    when: (y) => (dice('trip:oka:' + y) < 0.4 ? { propose: back(nthWd(y, 8, 6, 2), 14), start: nthWd(y, 8, 6, 2) } : null) },
  { id: 'getaway', what: 'a weekend away together', where: 'Mont-Tremblant', with: ['partner'], by: 'partner', transport: 'the bus to Tremblant (about 2 h)', lodging: 'a small chalet rental, split', cost: 260, days: 2, needs: 'partner', doThere: ['the village and the gondola', 'a hike up to the lookout', 'a long supper', 'a hot tub in the cold'],
    when: (y) => (dice('trip:getaway:' + y) < 0.5 ? { propose: back(nthWd(y, 10, 6, 3), 20), start: nthWd(y, 10, 6, 3) } : null) },
  { id: 'nyc', what: 'New York by bus with Jay, after graduating', where: 'New York', with: ['jay'], by: 'jay', transport: 'the overnight bus (about 8 h)', lodging: 'a cheap hotel in Queens, split', cost: 650, days: 4, needs: 'graduated', doThere: ['Times Square at midnight (overrated, still cool)', 'a slice at 2 a.m.', 'Central Park', 'the subway, which makes the STM look calm', 'the Brooklyn Bridge at sunset'],
    when: (y) => (dice('trip:nyc:' + y) < 0.25 ? { propose: y + '-05-20', start: y + '-06-12' } : null) }
];

export class Travel {
  s: TravelState;
  constructor(s: TravelState | null) { this.s = s && s.v === 1 ? s : { v: 1, trips: [], seen: {} }; }
  /** the trip he's on right now (from its departure morning to its last evening) */
  ongoing(at: Date, date: string, hour: number): Trip | null { return this.s.trips.find((t) => (t.status === 'planned' || t.status === 'away') && ((date > t.start && date < t.end) || (date === t.start && hour >= 9) || (date === t.end && hour < 18) || (date > t.start && date === t.end && hour < 18))) || null; }
  /** trips this calendar year that count (planned, under way or done) */
  count(year: number): number { return this.s.trips.filter((t) => t.start.slice(0, 4) === String(year) && ['planned', 'away', 'done'].includes(t.status)).length; }
  /** today: what comes up (a chance proposed today) */
  proposals(date: string, o: { partner: string | null; graduated: boolean }): Trip[] {
    const out: Trip[] = []; const y = Number(date.slice(0, 4));
    for (const c of CHANCES) { if (c.needs === 'partner' && !o.partner) continue; if (c.needs === 'graduated' && !o.graduated) continue;
      const w = c.when(y); if (!w || w.propose !== date || this.s.seen[c.id + ':' + y]) continue; this.s.seen[c.id + ':' + y] = date;
      const withIds = c.with.map((x) => (x === 'partner' ? o.partner! : x)); const end = iso(new Date(Date.parse(w.start + 'T12:00:00Z') + (c.days - 1) * 864e5));
      out.push({ id: c.id + '-' + y, what: c.what, where: c.where, with: withIds, start: w.start, end, transport: c.transport, lodging: c.lodging, cost: c.cost, doThere: c.doThere, status: 'proposed', proposedAt: date, by: c.by === 'partner' ? o.partner! : c.by }); }
    return out;
  }
  /** his decision: the yearly cap, his schedule, his money, then whether he wants to */
  decide(t: Trip, o: { busyDays: string[]; canAfford: boolean; pressure: number; closeness: number; anxiety: number; boredom: number; family: boolean; canTakeDays: boolean }): { yes: boolean; why: string } {
    const y = Number(t.start.slice(0, 4)); let r: { yes: boolean; why: string };
    if (this.count(y) >= 2) r = { yes: false, why: 'he already has two trips this year' };
    else if (o.busyDays.length && !(o.family && o.canTakeDays)) r = { yes: false, why: 'he has ' + (o.busyDays.length > 1 ? 'work or school those days' : 'something he can\'t miss on ' + o.busyDays[0]) };
    else if (!o.canAfford || o.pressure > 0.7) r = { yes: false, why: 'he can\'t afford it right now ($' + t.cost + ')' };
    else { const want = sig((o.closeness - 0.5) * 3 + (o.family ? 0.6 : 1.0) - o.anxiety * 0.8 + o.boredom * 0.5 - o.pressure * 1.2 + (t.cost > 300 ? -0.5 : 0)); r = dice('trip-yes:' + t.id) < want ? { yes: true, why: 'he wants to go' } : { yes: false, why: 'he doesn\'t really feel like it' }; }
    t.status = r.yes ? 'planned' : 'declined'; t.why = r.why; this.s.trips = [...this.s.trips, t].slice(-30); return r;
  }
  /** what they do next while there (the trip's list, in order, then free time) */
  next(t: Trip, n: number): string | null { return n < t.doThere.length ? t.doThere[n] : null; }
  view(): Record<string, unknown> { return { trips: this.s.trips.slice(-8).reverse().map((t) => ({ what: t.what, where: t.where, with: t.with, start: t.start, end: t.end, status: t.status, why: t.why || null, cost: t.cost, best: t.best || null })) }; }
}
