/* The home and his things (roadmap §13, §15, §16, §17; PatOS 4.6.0 beta 9; docs/FELIX-LIFE-EVENTS.md §10). The physical
   side of a day that a person handles without thinking until it goes wrong. Each piece has a state that changes on its
   own and something that brings it back, and LIFE reads them in what he chooses (life/engine.ts):

     the stairs   the duplex's outdoor staircase (his family's and Madame Thibodeau's) collects the snow that falls; until
                  someone shovels, it's a slip risk and she can't get out. Shovelling is his job in this house
     the fridge   food at home goes down with every meal (the family's too); his mom shops on Wednesdays and Saturdays; empty, "eat
                  something at home" isn't much of an option and he eats out (money) or does the groceries himself
     clothes      a clean outfit a day; under two left, it's laundry (the washer, then the dryer, in the basement)
     his room     gets messier day by day (faster when he's stressed); his mom notices past a point
     a shower     daily, more or less; after a workout, sooner
     his things   keys, wallet, phone, OPUS card, laptop charger, backpack; in winter the coat, a tuque, mitts. Leaving
                  home he can forget one (sleepy, rushing: likelier), he can leave one somewhere (it waits there, or the
                  staff keep it), and get it back when he returns; a lost tuque gets replaced at the Dollarama
   Deterministic (the world's dice). Nothing here decides: it says what's true, and what he'd feel or need from it. */
import { dice } from '../cognition/core/dice.ts';

export interface Item { id: string; name: string; nameFr: string; carry: boolean; forget: number; lose: number; winter?: boolean; price?: number }
export const ITEMS: Item[] = [
  { id: 'keys', name: 'his keys', nameFr: 'ses clés', carry: true, forget: 0.008, lose: 0.002 },
  { id: 'wallet', name: 'his wallet', nameFr: 'son portefeuille', carry: true, forget: 0.006, lose: 0.002 },
  { id: 'phone', name: 'his phone', nameFr: 'son cell', carry: true, forget: 0.003, lose: 0.004 },
  { id: 'opus', name: 'his OPUS card', nameFr: 'sa carte OPUS', carry: true, forget: 0.01, lose: 0.003 },
  { id: 'charger', name: 'his laptop charger', nameFr: 'son chargeur de laptop', carry: true, forget: 0.02, lose: 0.006 },
  { id: 'backpack', name: 'his backpack', nameFr: 'son sac à dos', carry: true, forget: 0.002, lose: 0.002 },
  { id: 'tuque', name: 'his tuque', nameFr: 'sa tuque', carry: true, forget: 0.03, lose: 0.012, winter: true, price: 12 },
  { id: 'mitts', name: 'his mitts', nameFr: 'ses mitaines', carry: true, forget: 0.03, lose: 0.015, winter: true, price: 10 }
];
export interface HouseState { v: 1; /** (beta 12) after moving day: 'alone' or 'shared' (with Jay); absent while he lives with his family */ lives?: 'alone' | 'shared'; /** (beta 12) a fan in his room */ fan?: boolean; stairsCm: number; lastSnowCm: number; fridge: number; clothes: number; mess: number; lastShower: string | null; lastDay: string | null; items: Record<string, string>; lostAt: Record<string, string> }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class Household {
  s: HouseState;
  constructor(s: HouseState | null) {
    this.s = s && s.v === 1 ? s : { v: 1, stairsCm: 0, lastSnowCm: 0, fridge: 0.7, clothes: 6, mess: 0.35, lastShower: null, lastDay: null, items: {}, lostAt: {} };
    for (const it of ITEMS) if (!this.s.items[it.id]) this.s.items[it.id] = 'with-him-or-home';
  }
  /** once a day: the family eats, a clean outfit is worn, the room drifts; Saturday's groceries */
  day(date: string, o: { stressed: number; momShopsToday: boolean }): string[] {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: string[] = [];
    this.s.fridge = r2(clamp(this.s.fridge - (this.s.lives === 'alone' ? 0.03 : this.s.lives === 'shared' ? 0.06 : 0.12))); /* (the family eats from it; on his own, it's only what he eats: ate() below) */ if (o.momShopsToday) { this.s.fridge = r2(clamp(this.s.fridge + 0.65)); out.push('His mom did the groceries'); } // (Wednesdays and Saturdays: about what the family eats in a week)
    this.s.clothes = Math.max(0, this.s.clothes - 1); this.s.mess = r2(clamp(this.s.mess + 0.05 + o.stressed * 0.05));
    return out;
  }
  /** snow that fell (the world's depth going up) lands on the stairs */
  snow(groundCm: number): number { const fresh = Math.max(0, groundCm - this.s.lastSnowCm); this.s.lastSnowCm = groundCm; if (fresh >= 0.5) this.s.stairsCm = Math.round((this.s.stairsCm + fresh) * 10) / 10; return fresh; }
  /** (beta 12) moving day: his own fridge (empty), boxes everywhere, the stairs are his own balcony's */
  moveOut(shared: boolean): void { this.s.lives = shared ? 'shared' : 'alone'; this.s.fridge = 0.05; this.s.mess = 0.7; this.s.stairsCm = 0; }
  ate(): void { this.s.fridge = r2(clamp(this.s.fridge - 0.02)); }
  /** what each household activity does when he does it */
  did(activity: string, at: Date): string | null {
    if (activity === 'shovel') { const cm = this.s.stairsCm; this.s.stairsCm = 0; return cm ? (this.s.lives ? 'Shoveled his balcony and the stairs (' + Math.round(cm) + ' cm)' : 'Shoveled the stairs (' + Math.round(cm) + ' cm), his and Madame Thibodeau\'s') : null; }
    if (activity === 'laundry') { this.s.clothes = 10; return this.s.lives ? 'Did his laundry at the laundromat' : 'Did his laundry'; }
    if (activity === 'clean_room') { this.s.mess = 0.1; return 'Cleaned his room'; }
    if (activity === 'groceries') { this.s.fridge = r2(clamp(this.s.fridge + 0.5)); return 'Did the groceries at the IGA'; }
    if (activity === 'cook') { this.s.fridge = r2(clamp(this.s.fridge - 0.08)); return null; }
    if (activity === 'shower' || activity === 'get_ready') { this.s.lastShower = at.toISOString(); return null; }
    return null;
  }
  showerDue(at: Date, workedOut: boolean, sweaty = false): boolean { const h = this.s.lastShower ? (at.getTime() - Date.parse(this.s.lastShower)) / 3600e3 : 30; return h >= (workedOut ? 2 : sweaty ? 12 : 26); } // (beta 12: a hot day, a second shower)

  /** leaving home: what he takes (what's at home comes along unless he forgets it: tired or rushing, likelier) */
  leave(key: string, o: { sleepy: number; rushing: boolean; cold: boolean }): Item[] {
    const forgot: Item[] = [];
    for (const it of ITEMS) {
      if (this.s.items[it.id].startsWith('lost:') || this.s.items[it.id] === 'gone' || it.id === 'charger' || it.id === 'opus') continue; /* (the charger and the OPUS card: life/hassles.ts already covers them) */ if (it.winter && !o.cold) continue; // (beta 12: this check sat inside the comment until now, so mitts could be forgotten in July)
      const p = it.forget * (1 + o.sleepy * 3) * (o.rushing ? 2.5 : 1);
      if (dice('forget:' + key + ':' + it.id) < p) { this.s.items[it.id] = 'home'; forgot.push(it); } else this.s.items[it.id] = 'with-him-or-home';
    }
    return forgot;
  }
  /** back home: whatever he forgot is there again */
  home(): void { for (const it of ITEMS) if (this.s.items[it.id] === 'home') this.s.items[it.id] = 'with-him-or-home'; }
  /** leaving a place: he can leave something behind (tired, absorbed: likelier) */
  leavePlace(key: string, place: string, o: { sleepy: number; cold: boolean }): Item | null {
    for (const it of ITEMS) { if (this.s.items[it.id] !== 'with-him-or-home' || (it.winter && !o.cold)) continue; if (dice('lose:' + key + ':' + it.id) < it.lose * (1 + o.sleepy * 2)) { this.s.items[it.id] = 'lost:' + place; this.s.lostAt[it.id] = key; return it; } }
    return null;
  }
  /** back at a place where he left something: it's still there (most of the time) */
  findAt(place: string, key: string): Item[] {
    const out: Item[] = []; for (const it of ITEMS) if (this.s.items[it.id] === 'lost:' + place) { if (dice('found:' + key + ':' + it.id) < 0.8) { this.s.items[it.id] = 'with-him-or-home'; out.push(it); } else { this.s.items[it.id] = 'gone'; } }
    return out;
  }
  has(id: string): boolean { return this.s.items[id] === 'with-him-or-home'; }
  missing(): Item[] { return ITEMS.filter((it) => this.s.items[it.id] === 'gone' || this.s.items[it.id].startsWith('lost:')); }
  replace(id: string): void { this.s.items[id] = 'with-him-or-home'; }
  view(): Record<string, unknown> { return { stairsCm: this.s.stairsCm, fridge: this.s.fridge, cleanOutfits: this.s.clothes, roomMess: this.s.mess, lastShower: this.s.lastShower, items: Object.fromEntries(ITEMS.map((it) => [it.id, this.s.items[it.id]])) }; }
}
