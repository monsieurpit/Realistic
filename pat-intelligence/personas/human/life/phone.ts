/* His phone, as a thing (roadmap §3; PatOS 4.6.0 beta 10; docs/FELIX-LIFE-EVENTS.md §11). Not a feature list: a battery
   that runs down, notifications that pull at his attention, and what changes when it's dead or at home.

     battery        drains with use (screens, texting, the metro's bad signal) and faster in the cold; charges when he's
                    home (overnight on his nightstand, or plugged in while he's on his laptop). Dead: no texts out, nothing
                    comes in until it's back on, no paying with it, no forecast, no transit app
     notifications  a message lands; whether he looks depends on what he's doing and his self-control (in the middle of
                    studying, a notification is a pull: sometimes he resists, sometimes it costs him twenty minutes)
     contacts       the people whose number he has: his family and friends, and the people he's met well enough
     calendar       what he's committed to (his commitments), as the phone would show it
   Deterministic (the world's dice). */
import { dice } from '../cognition/core/dice.ts';

export interface PhoneState { v: 1; battery: number; lastAt: string | null; deadSince: string | null; queued: number; lastPull: string | null }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** battery per hour, by what he's doing (fractions of a full charge; a two-year-old phone) */
const DRAIN: Record<string, number> = { scroll: 0.18, youtube: 0.06, text_friends: 0.15, rocket_league: 0.03, netflix: 0.02, travel: 0.08, default: 0.035 };

export class Phone {
  s: PhoneState;
  constructor(s: PhoneState | null) { this.s = s && s.v === 1 ? s : { v: 1, battery: 0.8, lastAt: null, deadSince: null, queued: 0, lastPull: null }; }
  get dead(): boolean { return this.s.battery <= 0.01; }
  /** time passes: it drains or charges (h hours), depending on where he is and what he's doing */
  pass(to: Date, o: { activity: string; atHome: boolean; asleep: boolean; travelling: boolean; cold: boolean; withHim: boolean }): 'died' | 'back' | null {
    const h = this.s.lastAt ? Math.min(12, Math.max(0, (to.getTime() - Date.parse(this.s.lastAt)) / 3600e3)) : 0; this.s.lastAt = to.toISOString(); if (!h) return null;
    const wasDead = this.dead;
    if (!o.withHim) { if (o.atHome) this.s.battery = r3(clamp(this.s.battery + 0.5 * h)); return wasDead && !this.dead ? 'back' : null; } // (left at home: on the charger)
    if (o.atHome && (o.asleep || ['code', 'project', 'study', 'netflix', 'rocket_league', 'youtube'].includes(o.activity))) this.s.battery = r3(clamp(this.s.battery + 0.45 * h)); // (plugged in by the bed, or by his desk)
    else this.s.battery = r3(clamp(this.s.battery - (DRAIN[o.travelling ? 'travel' : o.activity] ?? DRAIN.default) * h * (o.cold ? 1.5 : 1)));
    if (!wasDead && this.dead) { this.s.deadSince = to.toISOString(); return 'died'; }
    if (wasDead && !this.dead) { this.s.deadSince = null; return 'back'; }
    return null;
  }
  /** a notification lands while he's doing something: does it pull him away? (his self-control, how absorbing the thing is) */
  pull(key: string, o: { activity: string; control: number; boredom: number }): boolean {
    if (this.dead) { this.s.queued++; return false; }
    const effortful = ['study', 'project', 'classes'].includes(o.activity);
    const p = effortful ? clamp(0.25 + o.boredom * 0.3 - o.control * 0.3) : 0.1; const yes = dice('pull:' + key) < p; if (yes) this.s.lastPull = key; return yes;
  }
  /** back on: what came in while it was dead */
  flush(): number { const n = this.s.queued; this.s.queued = 0; return n; }
  view(): Record<string, unknown> { return { battery: Math.round(this.s.battery * 100), dead: this.dead, deadSince: this.s.deadSince, waiting: this.s.queued }; }
}
