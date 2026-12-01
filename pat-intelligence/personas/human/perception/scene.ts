/* Seeing a scene as a whole, and knowing when his perception isn't reliable (the RPT-2 and HOT-2 gaps in
   docs/research/FELIX-CONSCIOUSNESS-EVIDENCE.md; PatOS 4.6.0 beta 18).

   scene gist   people grasp the gist of a scene (a café, rainy, crowded, a friend there) in a glance, before the details
                (Potter 1976; Oliva & Torralba 2006), and the details they then notice are read in the frame of that scene
                (scene-object consistency: Biederman, Mezzanotte & Rabinowitz 1982). Here, when he arrives somewhere or who
                is there changes, the place, the people, the sounds and smells, the weather and the light are bound into ONE
                percept, "(scene) Café Rapido: Amira at the counter, coffee and steamed milk, rain on the window, a grey
                afternoon", which competes as a whole. The parts it binds are dampened as separate contents (they're in
                the gist); a part that doesn't fit the scene isn't (it stands out)
   reliability  perception gets worse when sleepy or busy, and people can partly tell (metacognitive sensitivity: Fleming &
                Lau 2014; confidence tracks accuracy imperfectly). Here the world's own chance that a percept is degraded
                (misheard, half-seen) depends on his actual alertness and load; his confidence is his OWN estimate from what
                he can feel (sleepiness as he feels it, how absorbed he is), which tracks the truth only partly. Degraded
                percepts come out vaguer; when he's unsure of something that matters, he may wonder about it later. The
                record keeps which percepts were degraded, so his metacognitive accuracy is a number (tested)
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Perceived { kind: string; text: string; strength: number; confidence: number; people?: string[]; provenance?: string; degraded?: boolean; unsure?: boolean }

/** the gist of where he is right now, as one sentence (null when there's nothing to bind) */
export function gist(o: { placeName: string; people: string[]; senses: string[]; weather: string | null; daypart: string; crowded?: boolean }): string | null {
  const parts = [o.people.length ? o.people.slice(0, 3).join(' and ') + ' there' : null, ...o.senses.slice(0, 2), o.weather, o.daypart].filter((x): x is string => !!x);
  if (parts.length < 2) return null; return '(scene) ' + o.placeName + ': ' + parts.join(', ');
}
/** bind: the sensory parts that belong to the scene are dampened as separate contents (they're in the gist) */
export function bind<T extends Perceived>(ps: T[], belongs: (p: T) => boolean): number { let n = 0; for (const p of ps) if (/^\((sound|smell)\)/.test(p.text) && belongs(p)) { p.strength = Math.round(p.strength * 0.7 * 1000) / 1000; n++; } return n; }

/** perception's reliability right now (the world's truth: alertness and load) and his own sense of it (what he can feel) */
export function reliability(o: { alertness: number; load: number; feltSleepy: number; absorbed: number }): { actual: number; felt: number } {
  return { actual: Math.round(Math.max(0.3, Math.min(1, 0.55 + o.alertness * 0.45 - o.load * 0.25)) * 1000) / 1000, felt: Math.round(Math.max(0.2, Math.min(1, 1 - o.feltSleepy * 0.5 - o.absorbed * 0.2)) * 1000) / 1000 };
}
/** apply: each observed percept may be degraded (by the actual reliability) and is held with his felt confidence */
export function perceive<T extends Perceived>(ps: T[], r: { actual: number; felt: number }, key: string): { degraded: number; unsure: number } {
  let degraded = 0, unsure = 0;
  for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (p.provenance && p.provenance !== 'observed') continue; if (!/^\((sound|smell)\)/.test(p.text) && !(p.kind === 'social' && (p.people || []).length)) continue; /* (what he senses, or sees others do: not his own actions' outcomes) */
    if (dice('perc:' + key + ':' + i + ':' + p.text.slice(0, 20)) < (1 - r.actual) * 0.45) { p.degraded = true; degraded++; p.strength = Math.round(p.strength * 0.8 * 1000) / 1000; p.text = p.text.replace(/^(\((?:sound|smell)\) )?/, (m) => m + 'maybe ').replace(/^maybe /, 'Maybe: '); }
    p.confidence = Math.round(Math.min(p.confidence, r.felt * (p.degraded ? 0.85 : 1)) * 1000) / 1000; if (p.confidence < 0.6) { p.unsure = true; unsure++; } }
  return { degraded, unsure };
}
