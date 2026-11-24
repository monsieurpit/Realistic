/* The emotional engine: how Félix's feelings move. Pure functions over an EmotionalState (no files, no model), so every rule
   here is testable and the same state always gives the same result.

   Three speeds, like a person:
     emotions   fast (minutes to hours): 30 of them at once, each 0–1, each with its own half-life back to his temperament
     mood       slow (hours to a day): a running average of how good (valence) and how charged (arousal) he's felt
     scars      very slow (days to weeks): big events shift his baseline for a while (a revelation, a loss, a huge win)

   Each message (and each remembered memory, and each world event like a Barça result) is an IMPULSE: a set of changes. An
   impulse is scaled by his temperament (reactivity), by his mood (when he's down, good news lands softer and bad news
   harder: mood congruence), and saturates near 1. Then the feelings act on each other (frustration feeds irritation,
   affection eases loneliness, relief melts anxiety…), keep a bit of momentum (a feeling that's rising keeps rising for a
   moment), and relax toward his baseline with time. Nothing disappears after one reply; nothing stays forever. */
import { EMOTIONS, type Emotion, type EmotionDelta, type EmotionVector, type EmotionalState, type Mood, type Cause } from '../types.ts';
import { TEMPERAMENT } from '../identity/profile.ts';

export const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const round = (n: number): number => Math.round(n * 1000) / 1000;

/** minutes for each feeling to get halfway back to baseline (at moderate intensity; a strong feeling lasts longer) */
export const HALF_LIFE_MIN: Record<Emotion, number> = {
  surprise: 6, shock: 90, amusement: 12, confusion: 15, irritation: 40, anger: 90, frustration: 60, excitement: 70,
  embarrassment: 45, fear: 60, anxiety: 180, curiosity: 40, boredom: 25, relief: 60, happiness: 150, sadness: 360,
  disappointment: 300, loneliness: 480, affection: 1440, jealousy: 240, nostalgia: 120, motivation: 200, confidence: 600,
  pride: 240, guilt: 600, shame: 420, gratitude: 300, hope: 600, disbelief: 120, uncertainty: 720, fatigue: 240
};

/** how one feeling pushes others, per unit of its excess over baseline, per step (small: they add up over messages) */
const INFLUENCE: Partial<Record<Emotion, EmotionDelta>> = {
  frustration: { irritation: 0.12, happiness: -0.06, motivation: -0.04, confidence: -0.03 },
  irritation: { anger: 0.05, amusement: -0.05, affection: -0.02 },
  anger: { irritation: 0.08, happiness: -0.08, fear: -0.03 },
  sadness: { motivation: -0.08, happiness: -0.1, nostalgia: 0.05, loneliness: 0.05, excitement: -0.06, hope: -0.04 },
  anxiety: { confidence: -0.07, fear: 0.04, fatigue: 0.03, happiness: -0.04 },
  fear: { anxiety: 0.08, confidence: -0.05 },
  embarrassment: { confidence: -0.08, anxiety: 0.03 },
  excitement: { happiness: 0.06, motivation: 0.06, boredom: -0.12, curiosity: 0.04, fatigue: -0.03 },
  happiness: { sadness: -0.05, hope: 0.03, irritation: -0.03, loneliness: -0.03 },
  amusement: { happiness: 0.05, irritation: -0.04, boredom: -0.06 },
  affection: { loneliness: -0.08, happiness: 0.03, irritation: -0.03 },
  loneliness: { sadness: 0.05, boredom: 0.03 },
  curiosity: { boredom: -0.1, motivation: 0.03 },
  boredom: { motivation: -0.04, irritation: 0.02 },
  relief: { anxiety: -0.14, fear: -0.1, happiness: 0.05 },
  confusion: { frustration: 0.04, confidence: -0.03 },
  pride: { confidence: 0.07, happiness: 0.03 },
  hope: { anxiety: -0.04, motivation: 0.04 },
  guilt: { happiness: -0.04, anxiety: 0.03 },
  // (the ego system: shame is about the whole self, guilt about one thing done; shame pulls toward hiding, not repair)
  shame: { confidence: -0.1, sadness: 0.04, motivation: -0.04, loneliness: 0.03, embarrassment: 0.03 },
  jealousy: { irritation: 0.05, sadness: 0.03, confidence: -0.03 },
  disappointment: { sadness: 0.06, motivation: -0.05, hope: -0.04 },
  shock: { confusion: 0.08, disbelief: 0.06, fear: 0.04, uncertainty: 0.06 },
  disbelief: { confusion: 0.04, uncertainty: 0.04 },
  uncertainty: { anxiety: 0.05, confidence: -0.05 },
  fatigue: { irritation: 0.03, motivation: -0.04, excitement: -0.03, confidence: -0.02 },
  gratitude: { affection: 0.04, happiness: 0.03 }
};

/** how pleasant each feeling is (for valence and mood congruence); 0 = neither */
export const VALENCE: Partial<Record<Emotion, number>> = {
  happiness: 1, excitement: 0.8, amusement: 0.8, affection: 0.7, relief: 0.6, pride: 0.7, gratitude: 0.7, hope: 0.6, curiosity: 0.3,
  confidence: 0.4, motivation: 0.3, nostalgia: 0.1,
  sadness: -1, anger: -0.8, irritation: -0.5, frustration: -0.6, fear: -0.8, anxiety: -0.7, embarrassment: -0.5, boredom: -0.3,
  loneliness: -0.7, jealousy: -0.6, disappointment: -0.7, guilt: -0.6, shame: -0.8, shock: -0.6, disbelief: -0.3, uncertainty: -0.4, confusion: -0.2, fatigue: -0.2, surprise: 0
};
const AROUSAL: Partial<Record<Emotion, number>> = {
  excitement: 1, anger: 0.9, fear: 0.9, shock: 1, surprise: 0.8, amusement: 0.6, irritation: 0.6, frustration: 0.6, anxiety: 0.7,
  embarrassment: 0.6, jealousy: 0.6, curiosity: 0.4, happiness: 0.4, disbelief: 0.6, confusion: 0.3, pride: 0.4, motivation: 0.5, hope: 0.3,
  sadness: -0.4, boredom: -0.5, fatigue: -0.8, loneliness: -0.3, nostalgia: -0.2, relief: -0.2, affection: 0, gratitude: 0, guilt: 0.1, shame: -0.1,
  disappointment: -0.2, uncertainty: 0.2, confidence: 0.2
};

export function baselineVector(): EmotionVector { return { ...TEMPERAMENT.baseline }; }

export function newState(now = new Date()): EmotionalState {
  return { v: 1, at: now.toISOString(), emotions: baselineVector(), momentum: {}, mood: { valence: 0, arousal: 0.3 }, scars: [], causes: [], recent: [], lastTalk: null, turns: 0 };
}

export function valenceOf(e: EmotionVector): number {
  let s = 0, w = 0; for (const k of EMOTIONS) { const v = VALENCE[k] || 0; if (!v) continue; const x = e[k] - TEMPERAMENT.baseline[k]; s += v * x; w += Math.abs(v) * Math.max(0.05, e[k]); }
  return Math.max(-1, Math.min(1, w ? (s / w) * 1.6 : 0));
}
export function arousalOf(e: EmotionVector): number {
  let s = 0.3; for (const k of EMOTIONS) s += (AROUSAL[k] || 0) * (e[k] - TEMPERAMENT.baseline[k]) * 0.6; return clamp01(s);
}

/** his baseline right now: temperament, shifted by the scars still fading, and by the hour (tired late at night) */
export function baselineNow(state: EmotionalState, now: Date, hour: number): EmotionVector {
  const b = baselineVector();
  for (const sc of state.scars) {
    const days = (now.getTime() - Date.parse(sc.at)) / 864e5; const f = Math.pow(0.5, Math.max(0, days) / sc.halfLifeDays);
    for (const [k, v] of Object.entries(sc.emotions) as Array<[Emotion, number]>) b[k] = clamp01(b[k] + v * f);
  }
  b.fatigue = clamp01(b.fatigue + circadianFatigue(hour) - 0.25);
  return b;
}
/** tiredness from the clock (his clock, Montréal): rested late morning, a dip mid-afternoon, wrecked after 1 am */
export function circadianFatigue(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 1) return 0.55; if (h < 6) return 0.75; if (h < 8) return 0.55; if (h < 11) return 0.25; if (h < 14) return 0.15; if (h < 17) return 0.3; if (h < 21) return 0.25; if (h < 23) return 0.35; return 0.45;
}

/** time passes: every feeling relaxes toward the baseline at its own speed (a strong feeling relaxes slower) */
export function relax(state: EmotionalState, now: Date, hour: number): EmotionalState {
  const minutes = Math.max(0, (now.getTime() - Date.parse(state.at)) / 60000);
  const base = baselineNow(state, now, hour);
  const e = { ...state.emotions }; const mom: EmotionDelta = {};
  const resil = 0.7 + TEMPERAMENT.resilience * 0.6;
  for (const k of EMOTIONS) {
    const gap = e[k] - base[k]; const strong = 1 + Math.max(0, Math.abs(gap) - 0.3) * 1.5; // (above 0.3 over baseline: it lingers)
    const f = Math.pow(0.5, (minutes * resil) / (HALF_LIFE_MIN[k] * strong));
    e[k] = clamp01(base[k] + gap * f);
    const m = state.momentum[k] || 0; if (Math.abs(m * f) > 0.002) mom[k] = round(m * Math.pow(0.5, minutes / 10));
  }
  // the mood follows the feelings slowly (half-life about 4 hours)
  const mf = Math.pow(0.5, minutes / 240);
  const mood: Mood = { valence: state.mood.valence * mf + valenceOf(e) * (1 - mf), arousal: state.mood.arousal * mf + arousalOf(e) * (1 - mf) };
  const scars = state.scars.filter((sc) => (now.getTime() - Date.parse(sc.at)) / 864e5 < sc.halfLifeDays * 6);
  return { ...state, at: now.toISOString(), emotions: e, momentum: mom, mood, scars };
}

export interface ImpulseOptions { /** 0–1: how much to trust this source (an LLM reading is weighted less than a clear rule) */ weight?: number; why?: string; memory?: string; now?: Date; lasting?: boolean }

/** one thing that happened: its feelings land on him (scaled by temperament and mood, saturating), then spread a little */
export function impulse(state: EmotionalState, delta: EmotionDelta, opt: ImpulseOptions = {}): EmotionalState {
  const w = opt.weight ?? 1; const now = opt.now || new Date();
  const e = { ...state.emotions }; const mom = { ...state.momentum }; const applied: EmotionDelta = {};
  const moodV = state.mood.valence;
  for (const [k, raw] of Object.entries(delta) as Array<[Emotion, number]>) {
    if (!EMOTIONS.includes(k) || !Number.isFinite(raw) || !raw) continue;
    let d = raw * w * (TEMPERAMENT.reactivity[k] ?? 1);
    const pleasant = (VALENCE[k] || 0) > 0, unpleasant = (VALENCE[k] || 0) < 0;
    // mood congruence: a low mood dampens good feelings and amplifies bad ones (and the other way round), up to ±35 %
    if (d > 0 && pleasant) d *= 1 + Math.max(-0.35, Math.min(0.35, moodV * 0.5));
    if (d > 0 && unpleasant) d *= 1 - Math.max(-0.35, Math.min(0.35, moodV * 0.5));
    // momentum: the same direction as what's already moving is a bit stronger
    const m = mom[k] || 0; if (m && Math.sign(m) === Math.sign(d)) d *= 1 + Math.min(0.3, Math.abs(m));
    const before = e[k];
    e[k] = Math.min(0.97, clamp01(d > 0 ? before + d * Math.pow(1 - before, 1.6) : before + d * before * 1.1));
    const moved = e[k] - before; applied[k] = round(moved);
    mom[k] = round(Math.max(-0.5, Math.min(0.5, (m * 0.5) + moved)));
  }
  let next: EmotionalState = { ...state, emotions: e, momentum: mom };
  // (beta 16) feelings feed each other at the pace of time, not of how many impulses arrive: a fast conversation fires
  // dozens of small impulses a minute (appraisal, memories coming back, his core's reactions), and spreading on each one
  // compounded until everything saturated (anxiety, irritation, anger ~0.9). Full strength at most once per 10 minutes.
  const since = state.spreadAt ? (now.getTime() - Date.parse(state.spreadAt)) / 60000 : 10;
  const f = Math.max(0, Math.min(1, since / SPREAD_MIN));
  if (f > 0.02) next = { ...interact(next, f), spreadAt: now.toISOString() };
  if (opt.why && Object.keys(applied).length) {
    const weight = Object.values(applied).reduce((s, v) => s + Math.abs(v || 0), 0);
    if (weight > 0.04) {
      const cause: Cause = { id: 'c' + now.getTime().toString(36) + Math.random().toString(36).slice(2, 6), at: now.toISOString(), text: opt.why.slice(0, 200), emotions: applied, weight: round(weight), memory: opt.memory };
      next.causes = [...next.causes.filter((c) => !c.resolved), cause].slice(-24);
    }
  }
  return next;
}

/** the feelings act on each other (one step) */
/** minutes for feelings to spread fully to each other once */
export const SPREAD_MIN = 10;
export function interact(state: EmotionalState, f = 1): EmotionalState {
  const e = { ...state.emotions }; const base = TEMPERAMENT.baseline; const add: EmotionDelta = {};
  for (const [src, targets] of Object.entries(INFLUENCE) as Array<[Emotion, EmotionDelta]>) {
    const excess = state.emotions[src] - base[src]; if (excess <= 0.05) continue;
    for (const [t, c] of Object.entries(targets) as Array<[Emotion, number]>) add[t] = (add[t] || 0) + excess * c * f;
  }
  // (damped near the top, so feelings that feed each other — anxiety and fear — settle instead of pinning at 1)
  for (const [k, v] of Object.entries(add) as Array<[Emotion, number]>) e[k] = Math.min(0.97, clamp01(e[k] + (v > 0 ? v * Math.pow(1 - e[k], 1.5) : v)));
  return { ...state, emotions: e };
}

/** a big event that changes his baseline for days (a revelation, a loss): fades by half every halfLifeDays */
export function scar(state: EmotionalState, emotions: EmotionDelta, halfLifeDays: number, why: string, now = new Date()): EmotionalState {
  return { ...state, scars: [...state.scars, { at: now.toISOString(), emotions, halfLifeDays, why: why.slice(0, 160) }].slice(-12) };
}

/** a cause that's over (they apologized, the problem got fixed): its feelings ease off faster, and relief comes in */
export function resolve(state: EmotionalState, match: (c: Cause) => boolean, now = new Date()): EmotionalState {
  let s = state; let eased = 0;
  const causes = s.causes.map((c) => {
    if (c.resolved || !match(c)) return c;
    const back: EmotionDelta = {};
    for (const [k, v] of Object.entries(c.emotions) as Array<[Emotion, number]>) if ((VALENCE[k] || 0) < 0 && v > 0) { back[k] = -v * 0.6; eased += v; }
    s = impulse(s, back, { now }); return { ...c, resolved: true };
  });
  s = { ...s, causes };
  if (eased > 0.05) s = impulse(s, { relief: Math.min(0.5, eased * 0.6) }, { now });
  return s;
}

/** the strongest feelings above his baseline (what he's actually feeling), strongest first */
export function salient(state: EmotionalState, n = 5, min = 0.06): Array<{ e: Emotion; v: number; above: number }> {
  return EMOTIONS.map((e) => ({ e, v: state.emotions[e], above: state.emotions[e] - TEMPERAMENT.baseline[e] }))
    .filter((x) => x.above > min || (x.v > 0.55 && x.e !== 'curiosity' && x.e !== 'confidence'))
    .sort((a, b) => b.above - a.above).slice(0, n);
}

/** waking up (beta 9). Most of yesterday's feelings don't survive the night: he wakes close to neutral, low in arousal
 *  (sleep inertia), and the day colours him as it happens. Grounded in, and limited by, the research:
 *  - negative affect tends to carry over a night more than positive affect does (experience-sampling studies), so bad
 *    feelings keep half their excess over his resting state and good ones a fifth;
 *  - whether sleep takes the edge off emotional memories is mixed in the literature (Walker & van der Helm's "sleep to
 *    forget, sleep to remember" vs. studies where emotional response is kept): only part of it goes, and his memories
 *    themselves are untouched;
 *  - sleeping less than his own usual means a worse, less motivated morning; more than usual, a slightly better one
 *    (what counts is relative to his average, not a fixed number of hours).
 *  Affection toward people isn't a mood: most of it stays. */
export function wake(state: EmotionalState, now: Date, hour: number, slept: number, usual: number): EmotionalState {
  const base = baselineNow(state, now, hour); const e = { ...state.emotions };
  for (const k of EMOTIONS) {
    if (k === 'fatigue') continue;
    const gap = e[k] - base[k]; const v = VALENCE[k] || 0;
    const keep = k === 'affection' ? 0.7 : gap < 0 ? 0.3 : v < 0 ? 0.5 : v > 0 ? 0.2 : 0.35;
    e[k] = clamp01(base[k] + gap * keep);
  }
  const debt = usual - slept;
  const d: EmotionDelta = debt > 0.75 ? { irritation: 0.04 * debt, fatigue: 0.07 * debt, motivation: -0.03 * debt } : debt < -0.5 ? { happiness: 0.03, motivation: 0.03 } : {};
  e.fatigue = clamp01(Math.max(e.fatigue, base.fatigue) + 0.1); // (sleep inertia: groggy for a while)
  let next: EmotionalState = { ...state, at: now.toISOString(), emotions: e, momentum: {}, mood: { valence: state.mood.valence < 0 ? state.mood.valence * 0.5 : state.mood.valence * 0.2, arousal: 0.15 } };
  if (Object.keys(d).length) next = impulse(next, d, { now, why: debt > 0 ? 'didn\'t sleep enough' : 'slept well' });
  return next;
}

/** a fresh copy (sessions fork the global state and throw the copy away when the conversation is deleted) */
export function cloneState(s: EmotionalState): EmotionalState { return JSON.parse(JSON.stringify(s)) as EmotionalState; }
