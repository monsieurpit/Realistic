/* His stream of thought (PatOS 4.6.0 beta 11; docs/FELIX-STREAM.md). Every 15 minutes he's awake, three minutes of what
   goes through his head, sampled from his actual state, the way experience-sampling studies sample people's thoughts.
   This file decides WHAT comes up, from what's really there; his model only puts it into inner speech (life/engine.ts).

   What the research says, and how it's used here:
     how often   people's minds wander from what they're doing about half the time (46.9% of samples: Killingsworth &
                 Gilbert 2010); less on demanding tasks, more on easy or boring ones, and more when sleepy or bored
                 (Smallwood & Schooler 2006, 2015; executive-resource account). So the chance that a thought is off-task
                 starts near 0.47 and moves with how demanding the activity is, boredom, sleepiness and absorption
     where to    mind-wandering goes to current concerns: unfinished goals, what's coming, worries, people (Klinger's
                 current-concerns theory; Klinger 2013). It leans to the future (prospective bias: Baird, Smallwood &
                 Schooler 2011), toward the past when mood is low (Smallwood & O'Connor 2011); anxiety makes worries
                 sticky, coming back again and again (perseverative cognition: Brosschot et al. 2006)
     episodes    a wandering episode tends to continue for a few thoughts, each tied to the last by association (a person,
                 a topic, a time): spontaneous thought as a chain (Christoff et al. 2016)
     catching    sometimes he notices he's drifted and comes back (meta-awareness: Schooler et al. 2011): likelier when the
                 task matters and his self-control is good
     on task     thoughts about what he's doing come from the activity's real contents (the lab he's studying, the bug
                 he's on, the repair, the game, what he passes on the way)
   The numbers are this model's, set to the direction and rough size of those findings. Deterministic (the world's
   dice). Model behaviour, not a claim that anything is felt. */
import { dice } from '../cognition/core/dice.ts';

export type Source = 'activity' | 'task' | 'concern' | 'worry' | 'person' | 'plan' | 'memory' | 'body' | 'perception' | 'meta';
export interface Seed { text: string; source: Source; orientation: 'past' | 'present' | 'future'; valence: number; people?: string[]; salience: number; key: string; /** (beta 28) what thinking it pulls him toward doing (an activity id) */ act?: string }
export interface Thought { at: string; onTask: boolean; seed: Seed; caught?: boolean }
const clamp = (n: number, a = 0, b = 1): number => (n < a ? a : n > b ? b : n);
const STOP = new Set(['about', 'after', 'again', 'there', 'their', 'these', 'thing', 'things', 'still', 'would', 'could', 'should', 'being', 'where', 'which', 'while', 'what\'s', 'doesn\'t', 'never', 'really', 'today', 'tomorrow', 'with', 'from', 'that', 'this', 'what', 'when', 'into', 'just', 'some', 'they', 'them', 'have', 'been', 'were', 'wondering', 'thinking', 'remembering', 'picturing']);
/** (beta 28) the content words of a thought, for association by topic */
export function words(t: string): Set<string> { return new Set(t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !STOP.has(w))); }
const overlap = (a: Set<string>, t: string): number => { let n = 0; for (const w of words(t)) if (a.has(w)) n++; return n; };

/** how demanding / absorbing an activity is (0–1): demanding tasks leave less room to wander; absorbing ones hold attention */
export const DEMAND: Record<string, number> = { classes: 0.6, study: 0.75, project: 0.8, code: 0.7, shift: 0.65, rocket_league: 0.7, board_games: 0.6, read: 0.55, movie: 0.5, netflix: 0.35, youtube: 0.25, scroll: 0.2, eat_home: 0.15, breakfast: 0.15, family_supper: 0.4, park_walk: 0.15, walk_biscuit: 0.15, dog_park: 0.15, shower: 0.1, laundry: 0.15, shovel: 0.2, travel: 0.2, get_ready: 0.2, hang_noemie: 0.35, cuddle_noe: 0.1, playlist_her: 0.35, plan_surprise: 0.45, note_her: 0.5, journal: 0.45, thrift: 0.25, games_hunt: 0.25, old_port: 0.15, angrignon_walk: 0.12, album: 0.15 };
export const ABSORB: Record<string, number> = { date: 0.7, cuddle_noe: 0.75, hang_noemie: 0.55, album: 0.35, park_walk: 0.2, /* (beta 23: on a date he's absorbed in her) */ rocket_league: 0.6, movie: 0.5, board_games: 0.5, code: 0.4, netflix: 0.3, youtube: 0.2, read: 0.3 };

/** three minutes of thoughts (about every 25–40 s), from what's on task and what's on his mind */
export function sample(key: string, start: Date, o: { activity: string; onTask: Seed[]; concerns: Seed[]; boredom: number; sleepy: number; anxiety: number; sadness: number; control: number; /** (beta 12, §62) the network state from his modulators */ mode?: 'focused' | 'wandering' | 'vigilant'; /** (beta 16, §73.1) practised tasks take less attention: the procedure's demand factor */ demandScale?: number; /** (beta 22) how long the window lasts, in seconds (180; 60 on a date) */ window?: number; /** (beta 17) the attention schema's extra chance of catching a drift */ catchBoost?: number; /** (beta 15, §29/§36) thoughts left unfinished earlier (before an interruption, before sleep): they can come back */ carried?: Seed[] }): Thought[] {
  const demand = (DEMAND[o.activity] ?? 0.3) * (o.demandScale ?? 1), absorb = ABSORB[o.activity] ?? 0;
  const pOff = clamp(0.47 + (0.4 - demand) * 0.6 + o.boredom * 0.25 + o.sleepy * 0.15 - absorb * 0.3 + (o.mode === 'wandering' ? 0.08 : o.mode === 'vigilant' ? 0.05 : 0), 0.08, 0.88); // (beta 12: the default-mode state wanders more; a vigilant one is pulled off task by whatever stands out)
  const out: Thought[] = []; let t = 0; let i = 0; let prev: Thought | null = null; const used = new Map<string, number>();
  const pick = (pool: Seed[], weight: (s: Seed) => number, k: string): Seed | null => {
    const w = pool.map((s) => Math.max(0, weight(s)) * (1 / (1 + (used.get(s.key) || 0)))); const tot = w.reduce((a, b) => a + b, 0); if (!tot) return null;
    let r = dice(k) * tot; for (let j = 0; j < pool.length; j++) { r -= w[j]; if (r <= 0) return pool[j]; } return pool[pool.length - 1];
  };
  while (t < (o.window ?? 180) && i < 8) {
    const d = (x: string): number => dice('stream:' + key + ':' + i + ':' + x);
    // (a wandering episode continues for a while; otherwise each thought is a fresh draw)
    let off = prev && !prev.onTask && !prev.caught ? d('cont') < 0.6 : d('off') < pOff;
    if (prev && !prev.onTask && !prev.caught && demand >= 0.5 && d('catch') < 0.08 + o.control * 0.25 + (o.catchBoost || 0)) { out.push({ at: new Date(start.getTime() + t * 1000).toISOString(), onTask: true, caught: true, seed: { text: 'catches himself drifting, back to ' + (o.onTask[0]?.text || 'what he was doing'), source: 'meta', orientation: 'present', valence: 0, salience: 0.3, key: 'meta' } }); off = false; t += 15 + d('gap') * 15; i++; prev = out[out.length - 1]; continue; }
    let seed: Seed | null = null;
    // (beta 15, §29) sometimes nothing: the mind goes blank, more when sleepy or bored (mind-blanking is reported in a minority of
    // experience samples, roughly 5–15%: Ward & Wegner 2013; Andrillon et al. 2021)
    if (off && d('blank') < 0.04 + o.sleepy * 0.12 + o.boredom * 0.06) seed = { text: 'nothing, really: his mind goes blank', source: 'meta', orientation: 'present', valence: 0, salience: 0.1, key: 'blank' };
    const concerns = o.carried && o.carried.length ? [...o.concerns, ...o.carried.filter((c) => !o.concerns.some((x) => x.key === c.key))] : o.concerns;
    if (!seed && off && concerns.length) {
      seed = pick(concerns, (s) => s.salience * (s.key.startsWith('carried:') ? 1.6 : 1) /* (an unfinished thought pulls) */
        * (s.source === 'worry' ? 1 + o.anxiety * 2 : 1) * (s.source === 'worry' && prev && prev.seed.key === s.key ? 1 + o.anxiety * 3 : 1)   // (anxiety: worries are sticky)
        * (s.orientation === 'future' ? (o.sadness > 0.4 ? 0.8 : 1.15) : s.orientation === 'past' ? (o.sadness > 0.4 ? 1.6 : 1.0) : 1)        // (prospective bias; past when low)
        * (prev && !prev.onTask && (s.people || []).some((p) => (prev!.seed.people || []).includes(p)) ? 2 : 1) // (association: a person leads to more of that person)
        * (prev && s.key !== prev.seed.key ? 1 + Math.min(1, overlap(words(prev.seed.text), s.text) * 0.5) : 1), 'stream-pick:' + key + ':' + i); // (beta 28: and a topic to more of that topic: a shared word, a place, a thing)
    }
    if (!seed) { off = false; seed = pick(o.onTask, (s) => s.salience, 'stream-task:' + key + ':' + i) || { text: 'what he\'s doing', source: 'activity', orientation: 'present', valence: 0, salience: 0.2, key: 'activity' }; }
    used.set(seed.key, (used.get(seed.key) || 0) + 1);
    const th: Thought = { at: new Date(start.getTime() + t * 1000).toISOString(), onTask: !off, seed }; out.push(th); prev = th;
    t += 22 + d('gap') * 20; i++;
  }
  return out;
}
