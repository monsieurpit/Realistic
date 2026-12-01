/* Biscuit (roadmap §42.1; PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §7). The family's beagle, 12, adopted from the SPCA in
   2014: lazy, food-obsessed, howls at the snowplow, sleeps on Félix's bed, arthritis coming in his back legs. An animal with
   his own needs and behaviour, not a word in a text.

     needs        hunger (fed at 7:00 and 18:00, mostly by Félix's mom; he begs at supper no matter what), the need to go
                  out (rises over hours: a dog this age needs out every 6–8 hours), energy (a beagle sleeps 12–14 h a
                  day, more as he ages: the norms are approximate), and his mood
     who walks    whoever's home and free; Félix when nobody else does it, or because he wants to. When Biscuit needs
                  out and Félix is home, that's a reason in Félix's choices ("Biscuit needs to go out"), from the dog's
                  state, not from a schedule
     age          arthritis shortens walks in the cold; a yearly vet check in spring; now and then something an old dog
                  gets (an ear infection, a sore hip, a bad stomach after the garbage) with a vet visit and a cost.
                  Beagles commonly live 12–15 years (breed surveys, approximate); a serious decline is possible and rare
                  in any given month, and happens on the dice, never as a plot device
     behaviour    greets Félix at the door (happiness, every time), howls at the snowplow, steals food when nobody looks,
                  sleeps on Félix's bed (when Félix lives there); after Félix moves out, Biscuit stays with the family and
                  is something Félix visits
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface BiscuitState { v: 1; hunger: number; out: number; energy: number; mood: number; health: number; lastFed: string | null; lastOut: string | null; lastAt: string | null; vet: Array<{ at: string; why: string; cost: number }>; condition: { what: string; since: string; until: string } | null; declining: boolean; died?: string; log: Array<{ at: string; what: string }> }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export const BORN = '2014-03-01';

export class Biscuit {
  s: BiscuitState;
  constructor(s: BiscuitState | null) { this.s = s && s.v === 1 ? s : { v: 1, hunger: 0.3, out: 0.2, energy: 0.6, mood: 0.7, health: 0.8, lastFed: null, lastOut: null, lastAt: null, vet: [], condition: null, declining: false, log: [] }; }
  alive(): boolean { return !this.s.died; }
  age(at: Date): number { return Math.floor((at.getTime() - Date.parse(BORN)) / (365.25 * 864e5)); }
  private note(at: Date, what: string): void { this.s.log = [...this.s.log, { at: at.toISOString(), what }].slice(-30); }
  /** time passes: needs rise; the family feeds him at 7 and 18 and walks him when they're home and free (not Félix: that's his choice) */
  pass(at: Date, hour: number, o: { familyHome: boolean; familyFree: boolean; asleepAtNight: boolean }): string[] {
    const h = this.s.lastAt ? Math.min(12, Math.max(0, (at.getTime() - Date.parse(this.s.lastAt)) / 3600e3)) : 0; this.s.lastAt = at.toISOString(); const out: string[] = []; if (!h || !this.alive()) return out;
    this.s.hunger = r3(clamp(this.s.hunger + 0.06 * h)); this.s.out = r3(clamp(this.s.out + (o.asleepAtNight ? 0.05 : 0.13) * h)); this.s.energy = r3(clamp(this.s.energy + (o.asleepAtNight ? 0.1 : -0.03) * h));
    if (o.familyHome && ((hour >= 7 && hour < 8) || (hour >= 18 && hour < 19)) && this.s.hunger > 0.3) { this.s.hunger = 0.05; this.s.lastFed = at.toISOString(); }
    if (o.familyHome && o.familyFree && this.s.out > 0.75 && dice('fam-walk:' + at.toISOString().slice(0, 13)) < 0.6) { this.s.out = 0.1; this.s.lastOut = at.toISOString(); out.push('His dad took Biscuit out'); }
    this.s.mood = r3(clamp(0.75 - this.s.out * 0.3 - this.s.hunger * 0.2 - (this.s.condition ? 0.2 : 0) - (1 - this.s.health) * 0.3)); return out;
  }
  /** Félix walked him (minutes): out reset, a little exercise for both; shorter for old legs in the cold */
  walked(at: Date, coldC: number | null): { short: boolean } { this.s.out = 0.05; this.s.lastOut = at.toISOString(); this.s.mood = r3(clamp(this.s.mood + 0.15)); return { short: (coldC !== null && coldC < -10) || this.s.health < 0.5 }; }
  /** how much he needs out (0–1): a reason in Félix's choices when it's high */
  needsOut(): number { return this.alive() ? this.s.out : 0; }
  /** once a day: age, the spring vet check, the ailments an old dog gets, a rare decline */
  day(at: Date, date: string): Array<{ kind: 'vet' | 'sick' | 'better' | 'decline' | 'died'; text: string; cost?: number }> {
    const out: Array<{ kind: 'vet' | 'sick' | 'better' | 'decline' | 'died'; text: string; cost?: number }> = []; if (!this.alive()) return out; const age = this.age(at); const d = (k: string): number => dice('biscuit:' + k + ':' + date);
    this.s.health = r3(clamp(this.s.health - 0.0002 * Math.max(0, age - 10)));
    if (this.s.condition && date > this.s.condition.until) { out.push({ kind: 'better', text: 'Biscuit\'s ' + this.s.condition.what + ' cleared up' }); this.note(at, 'better'); this.s.condition = null; }
    if (date.slice(5) === '04-15') { out.push({ kind: 'vet', text: 'Biscuit\'s yearly vet check: "' + (this.s.health > 0.7 ? 'in good shape for his age' : 'his hips are getting worse') + '"', cost: 140 }); this.s.vet.push({ at: at.toISOString(), why: 'yearly check', cost: 140 }); }
    if (!this.s.condition && d('sick') < 0.003 + age * 0.0003) { const k = [['ear infection', 7, 180], ['sore hip', 10, 120], ['upset stomach (the garbage again)', 3, 90]][Math.floor(d('kind') * 3)] as [string, number, number]; this.s.condition = { what: k[0], since: date, until: new Date(at.getTime() + k[1] * 864e5).toISOString().slice(0, 10) }; this.s.vet.push({ at: at.toISOString(), why: k[0], cost: k[2] }); out.push({ kind: 'sick', text: 'Biscuit has an ' .replace('an ', /^[aeiou]/.test(k[0]) ? 'an ' : 'a ') + k[0] + ': the vet', cost: k[2] }); this.note(at, k[0]); }
    if (!this.s.declining && age >= 12 && d('decline') < 0.0004 * (age - 11)) { this.s.declining = true; this.s.health = r3(Math.min(this.s.health, 0.35)); out.push({ kind: 'decline', text: 'Biscuit isn\'t doing well: the vet says it\'s his age; he sleeps almost all day now' }); this.note(at, 'decline'); }
    else if (this.s.declining && d('died') < 0.01) { this.s.died = date; out.push({ kind: 'died', text: 'Biscuit died this morning, in his bed, with the family there' }); this.note(at, 'died'); }
    return out;
  }
  view(at: Date): Record<string, unknown> { return { alive: this.alive(), age: this.age(at), hunger: this.s.hunger, needsOut: this.s.out, energy: this.s.energy, mood: this.s.mood, health: this.s.health, condition: this.s.condition, declining: this.s.declining, vet: this.s.vet.slice(-4), log: this.s.log.slice(-8).reverse() }; }
}
