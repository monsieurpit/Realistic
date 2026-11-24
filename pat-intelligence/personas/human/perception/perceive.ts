/* What Félix could perceive (Félix plan 4.2): the world exists whether he notices it or not, and only what he could
   perceive from where he is, at that moment, in that state, can become an experience. Deterministic, no model.

   could(observer, stimulus) — possible at all:
     asleep            only something loud, close (hearing)
     everywhere        the weather, the dark, the season: awake, he knows (outside clearly, inside through a window)
     same place        yes (sight)
     nearby            outdoors and in sight: 150 m by day, 40 m in the dark (150 m if it's lit: a sign, a
                       storefront); something loud: 300 m (hearing)
     on the metro      only the stations; nothing outside
     no location       never (a price nobody posts, a decision in an office): only by being told
   notices(…) — and does he: the chance is clarity × salience × his attention (his activity, how anxious or tired he
   is), with the world's dice (the same moment gives the same answer). */
import { dice } from '../cognition/core/dice.ts';
import { distanceKm } from '../world/routes.ts';

export interface Observer {
  at: Date; place: string; coord: [number, number] | null;
  asleep: boolean; indoors: boolean; dark: boolean;
  /** on the way: walking or on the metro (null: at a place) */
  moving: 'walk' | 'metro' | null;
  /** 0–1: how much of his attention is on his surroundings */
  attention: number;
}
export interface Stimulus {
  /** what it's about (a world entity) and what happened ("world:<seq>" for a world change) */
  entity: string; ref: string | null;
  /** where it is (null: nowhere he could see: a price no one posts, a decision) */
  place: string | null; coord: [number, number] | null;
  everywhere?: boolean; loud?: boolean; station?: boolean;
  /** lit (a gas station's price sign, a storefront at night): seen in the dark like by day */
  lit?: boolean;
  /** (passing on a route) where he was when he passed it: his position for this stimulus */
  passAt?: [number, number];
  /** 0–1: how much it stands out (a closed shop that's always open: high; a few cents on a sign: low) */
  salience: number;
  text: string;
}
export interface Perceivable { ok: boolean; channel: 'sight' | 'hearing'; clarity: number; why: string }

export function could(o: Observer, s: Stimulus): Perceivable {
  const no = (why: string): Perceivable => ({ ok: false, channel: 'sight', clarity: 0, why });
  if (o.asleep) {
    if (s.loud && s.coord && o.coord && distanceKm(o.coord, s.coord) <= 0.1) return { ok: true, channel: 'hearing', clarity: 0.3, why: 'loud enough to wake him' };
    return no('asleep');
  }
  if (s.everywhere) return { ok: true, channel: 'sight', clarity: o.indoors ? 0.6 : 1, why: o.indoors ? 'through a window' : 'outside' };
  if (!s.place && !s.coord) return no('nothing anyone could see: only by being told');
  if (o.moving === 'metro') return s.station && s.place === o.place ? { ok: true, channel: 'sight', clarity: 0.5, why: 'the station, from the train' } : no('on the metro');
  if (s.place && s.place === o.place) return { ok: true, channel: 'sight', clarity: o.dark && !o.indoors ? 0.7 : 1, why: 'he\'s there' };
  const from = s.passAt || o.coord;
  if (!s.coord || !from) return no('not there');
  const d = distanceKm(from, s.coord);
  const dim = o.dark && !s.lit;
  if (!o.indoors && d <= (dim ? 0.04 : 0.15)) return { ok: true, channel: 'sight', clarity: Math.max(0.3, 1 - d / 0.2) * (dim ? 0.6 : 1), why: Math.round(d * 1000) + ' m away, in sight' + (o.dark && s.lit ? ' (lit)' : '') };
  if (s.loud && d <= 0.3) return { ok: true, channel: 'hearing', clarity: 0.5, why: 'he could hear it' };
  return no(o.indoors ? 'inside, ' + Math.round(d * 1000) + ' m away' : Math.round(d * 1000) + ' m away');
}

/** does he notice it (seeded: the same moment, the same answer) */
export function notices(o: Observer, s: Stimulus, p: Perceivable, who = ''): boolean {
  if (!p.ok) return false;
  if (s.everywhere && s.salience >= 0.8) return true; // (snow on the ground, night falling: nobody misses it)
  return dice('notice:' + who + (s.ref || s.entity) + ':' + o.at.toISOString().slice(0, 16)) < p.clarity * s.salience * (0.35 + 0.65 * o.attention);
}

/** how much of his attention is on his surroundings, from what he's doing and how he feels */
export function attentionFor(activity: string, moving: 'walk' | 'metro' | null, e: { anxiety?: number; fatigue?: number; sadness?: number }): number {
  const base = moving === 'walk' ? 0.75 : moving === 'metro' ? 0.3 : ({ classes: 0.35, shift: 0.5, study: 0.3, project: 0.3, code: 0.2, rocket_league: 0.15, youtube: 0.2, netflix: 0.3, scroll: 0.15, text_friends: 0.25, sleep: 0 } as Record<string, number>)[activity] ?? 0.55;
  const inward = Math.min(0.5, (e.anxiety || 0) * 0.4 + (e.fatigue || 0) * 0.3 + (e.sadness || 0) * 0.3); // (lost in his head)
  return Math.max(0, Math.min(1, base * (1 - inward)));
}
