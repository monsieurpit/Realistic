/* The processors that receive what wins Félix's workspace (cognitive core, research: PHASE-1-ARCHITECTURE-REVIEW.md §4).
   Each one wraps a subsystem that already existed (the emotion engine, his memory and recall, his mind's motivation and
   self-control, LIFE's decisions) and answers a broadcast content with a Reaction, or null when the content means nothing
   to it. They are deterministic and cheap (no model call): a whole cycle takes milliseconds.

   A processor sees only (1) the content broadcast to it and (2) the state as it was when the iteration began. It never
   calls another processor: anything one produces (a recalled memory, a new reading) has to win the workspace itself before
   the others can use it. That is what makes "global availability" a testable property here and not a label. */
import { valenceOf } from '../../emotion/engine.ts';
import { recall } from '../../memory/retrieval.ts';
import { TEMPERAMENT } from '../../identity/profile.ts';
/** how much a neutral thing reads as slightly good (the positivity offset; lower in depression, in the literature) */
export const POSITIVITY_OFFSET = 0.05;
import type { EmotionalState, Memory } from '../../types.ts';
import type { Mind } from '../../life/mind.ts';
import type { SelfModel, BeliefId } from '../self.ts';
import { Ego } from '../ego.ts';
import type { Content, CoreState, Reaction, Topic } from './types.ts';

export interface Ctx {
  now: Date;
  emotions: EmotionalState;
  mind: Mind;
  memories: () => Memory[];
  core: CoreState;
  /** memory ids already brought back in this cycle (a memory comes back once per cycle) */
  surfaced: Set<string>;
  /** what he's doing (an obligation: class, his shift) */
  activity: string;
  next: (prefix: string) => string;
  /** his self-model (cognition/self.ts), when there is one */
  self?: SelfModel | null;
  /** (10.4) his track record reading people: share right (null: too few checked) */
  accuracy?: number | null;
}
export interface Processor { name: string; react(c: Content, x: Ctx): Reaction | null }

const clamp = (n: number, lo = -1, hi = 1): number => (n < lo ? lo : n > hi ? hi : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;
const TOPIC_WORDS: Partial<Record<Topic, string>> = { noemie: 'Noémie', school: 'school homework class', training: 'workout training', family: 'family mom dad Chloé', work: 'work shift shop', friends: 'Jay Amira friends', body: 'tired' };

/* ---------- attention: what wins captures attention for that topic (it then wins more easily: persistence) ---------- */
export const attention: Processor = {
  name: 'attention',
  react(c) {
    const emotional = Math.abs(c.valence || 0) > 0.4 ? 0.08 : 0;
    const bias: Partial<Record<Topic, number>> = { [c.topic]: r2(0.12 * c.strength + emotional) };
    return { by: 'attention', bias, note: 'attention to ' + c.topic + ' +' + bias[c.topic] };
  }
};

/* ---------- interpretation: what an ambiguous thing means to him, revised when a memory comes back ---------- */
export const interpretation: Processor = {
  name: 'interpretation',
  react(c, x) {
    const cur = valenceOf(x.emotions.emotions); const anx = x.emotions.emotions.anxiety;
    if (c.ambiguous) {
      // (a small positivity offset — Cacioppo et al.: people read neutral things as slightly positive; anxiety above his resting level pulls the other way)
      const v = r2(clamp(POSITIVITY_OFFSET + (c.valence || 0) * 0.4 + cur * 0.5 - (anx - TEMPERAMENT.baseline.anxiety) * 0.6));
      const text = describe(c.text, v);
      return { by: 'interpretation', interpretation: { ref: c.id, valence: v, confidence: 0.35, text }, candidates: [reading(x, c, v, 0.35, text)], note: 'first reading of "' + c.text.slice(0, 40) + '": ' + v };
    }
    // (Phase 6) what he's told explains something he was reading: the reading settles on what's now known
    if (c.kind === 'social' && c.provenance === 'reported' && c.ref && x.core.readings[c.ref]) {
      const r = x.core.readings[c.ref]; const v = r2(clamp((c.valence || 0) * 0.8 + r.valence * 0.2));
      return { by: 'interpretation', interpretation: { ref: c.ref, valence: v, confidence: 0.9, text: describe(r.about, v) }, candidates: [reading(x, { ...c, id: c.ref, text: r.about }, v, 0.9, describe(r.about, v))], note: 'now he knows why: the reading goes ' + r.valence + ' → ' + v };
    }
    if (c.kind === 'memory') {
      // a memory on the same topic as something he's still reading: the reading moves toward what the memory suggests
      const open = Object.entries(x.core.readings).find(([, r]) => r.topic === c.topic && x.now.getTime() - Date.parse(r.at) < 6 * 3600e3);
      if (!open) return null;
      const [ref, r] = open;
      const v = r2(clamp(r.valence * 0.55 + (c.valence || 0) * c.confidence * 0.45 + cur * 0.1));
      if (Math.abs(v - r.valence) < 0.06) return null;
      const conf = r2(Math.min(0.9, r.confidence + 0.15)); const text = describe(r.about, v);
      return { by: 'interpretation', interpretation: { ref, valence: v, confidence: conf, text }, candidates: [reading(x, { ...c, id: ref, text: r.about }, v, conf, text)], note: 'the memory "' + c.text.slice(0, 40) + '" moved the reading ' + r.valence + ' → ' + v };
    }
    return null;
  }
};
function describe(about: string, v: number): string { return (v <= -0.25 ? 'takes it badly: ' : v >= 0.25 ? 'takes it well: ' : 'isn\'t sure what to make of it: ') + about; }
function reading(x: Ctx, about: Content, v: number, conf: number, text: string): Content {
  return { id: x.next('i'), at: x.now.toISOString(), kind: 'interpretation', topic: about.topic, text, provenance: 'inferred', confidence: conf, strength: r2(0.4 + Math.abs(v) * 0.45), valence: v, ref: about.id, people: about.people };
}

/* ---------- emotion (secondary appraisal): primary feelings land at perception; here, what readings and memories add ---------- */
export const emotion: Processor = {
  name: 'emotion',
  react(c) {
    if (c.kind === 'interpretation') {
      const v = c.valence || 0; if (Math.abs(v) < 0.1) return { by: 'emotion', emotion: { uncertainty: 0.05 }, note: 'unsure how to take it' };
      const d = v < 0 ? { anxiety: r2(-v * 0.14), sadness: r2(-v * 0.06), hope: r2(v * 0.06) } : { hope: r2(v * 0.12), happiness: r2(v * 0.07), anxiety: r2(-v * 0.06) };
      return { by: 'emotion', emotion: d, note: (v < 0 ? 'the reading hurts' : 'the reading lifts him') + ' (' + v + ')' };
    }
    if (c.kind === 'memory' && c.feel) {
      const d: Record<string, number> = {}; for (const [k, n] of Object.entries(c.feel)) d[k] = r2((n || 0) * 0.25 * c.confidence);
      return Object.values(d).some((n) => Math.abs(n) >= 0.01) ? { by: 'emotion', emotion: d, note: 'remembering brings back how it felt' } : null;
    }
    if (c.kind === 'worry' && c.strength > 0.5) return { by: 'emotion', emotion: { anxiety: 0.04 }, note: 'the worry tightens' };
    // (Félix plan 10.3) an imagined better alternative: regret (and a little resolve)
    if (c.provenance === 'hypothetical' && (c.valence || 0) < 0) return { by: 'emotion', emotion: { disappointment: r2(0.05 * c.strength), guilt: r2(0.03 * c.strength) }, note: 'wishes he had done the other thing' };
    // (a dream that comes back to mind: its feeling comes back with it, weaker each time — the nightmare that won't let go)
    if (c.provenance === 'dream' && Math.abs(c.valence || 0) >= 0.3) { const v = c.valence || 0; return { by: 'emotion', emotion: v < 0 ? { anxiety: r2(-v * 0.1 * c.strength), fear: r2(-v * 0.06 * c.strength) } : { happiness: r2(v * 0.06 * c.strength) }, note: v < 0 ? 'the dream is still with him' : 'the dream left him in a good mood' }; }
    // (Phase 4) a prediction error: disappointment or annoyance when worse than expected, a pleasant surprise when better
    if (c.kind === 'expectation') return (c.valence || 0) < 0 ? { by: 'emotion', emotion: { disappointment: r2(0.08 * c.strength), frustration: r2(0.05 * c.strength), surprise: 0.04 }, note: 'worse than he expected' } : { by: 'emotion', emotion: { surprise: 0.06, happiness: r2(0.06 * c.strength) }, note: 'better than he expected' };
    return null;
  }
};

/* ---------- memory: what this brings back (mood-congruent), once per cycle per memory ---------- */
export const memory: Processor = {
  name: 'memory',
  react(c, x) {
    if (c.kind === 'memory' || (c.kind === 'thought' && !c.ref && c.provenance !== 'dream') || c.kind === 'activity') return null; // (a dream that stays with him does bring memories back: the people and places in it) // (a thought about something specific — rumination — does bring memories back)
    // (about someone: memories with that person — a shared word like "left" isn't a reason to remember a scar)
    const recent = x.core.recalled || (x.core.recalled = {}); for (const [k, v] of Object.entries(recent)) if (x.now.getTime() - Date.parse(v) > 12 * 3600e3) delete recent[k]; // (beta 5: habituation — what just came back doesn't come back again for a while)
    const mems = x.memories().filter((m) => m.scope === 'self' && m.status === 'active' && m.kind !== 'dream' && !x.surfaced.has(m.id) && m.id !== c.ref && !recent[m.id] && !(m.recordedAt && x.now.getTime() - Date.parse(m.recordedAt) < 2 * 3600e3 && x.now.getTime() >= Date.parse(m.recordedAt))); /* (beta 32: what happened in the last two hours isn't remembered, it's still now: no "remembering" holding her hand while he's holding it) */
    const about = (m: Memory): boolean => !(c.people || []).length || (c.people || []).some((p) => m.people.includes(p));
    if (!mems.length) return null;
    const cur = valenceOf(x.emotions.emotions);
    const got = recall(mems, c.text + ' ' + (TOPIC_WORDS[c.topic] || ''), { now: x.now, moodValence: cur, k: 12 })
      .filter((r) => about(r.m)).map((r) => ({ r, s: r.score + 0.3 * r.m.valence * cur })).sort((a, b) => b.s - a.s)[0]; // (scored among all his memories, then: the ones about them)
    if (!got || got.r.score < 0.42 || !got.r.why.some((w) => w === 'words' || w === 'meaning' || w === 'people')) return null; // (relevant for what it's about, not just important)
    const m = got.r.m; x.surfaced.add(m.id); recent[m.id] = x.now.toISOString();
    const cand: Content = { id: x.next('m'), at: x.now.toISOString(), kind: 'memory', topic: c.topic, text: m.summary, provenance: 'recalled', confidence: r2(m.vividness * m.confidence), strength: r2(Math.min(0.85, got.r.score * 0.9)), valence: m.valence, feel: m.feelings, ref: m.id, people: m.people };
    return { by: 'memory', candidates: [cand], note: 'brought back: ' + m.summary.slice(0, 60) };
  }
};

/* ---------- motivation and self-control (his mind: mind.ts) ---------- */
export const motivation: Processor = {
  name: 'motivation',
  react(c, x) {
    // (worn out: willpower for now — restored by sleep — not how much he cares about things)
    if (c.kind === 'body' && (c.valence || 0) < 0) return { by: 'motivation', control: -0.04, note: 'worn out: less willpower for effortful things right now' };
    if (c.kind === 'task') return x.mind.s.control > 0.4 ? { by: 'motivation', motivation: { school: r2(0.05 * c.strength) }, note: 'a deadline: a bit more drive for school' } : { by: 'motivation', control: -0.02, note: 'a deadline, and no willpower left' };
    if (c.kind === 'interpretation' && c.topic === 'noemie') return { by: 'motivation', motivation: { social: (c.valence || 0) > 0 ? 0.05 : -0.03 }, note: 'Noémie: ' + ((c.valence || 0) > 0 ? 'wants to see people' : 'wants to hide a bit') };
    if (c.kind === 'worry' && c.topic === 'school') return { by: 'motivation', motivation: { school: 0.03 }, note: 'worried about school' };
    if (c.provenance === 'dream' && (c.valence || 0) <= -0.4) return { by: 'motivation', motivation: { social: r2(0.05 * c.strength) }, note: 'shaken: wants to be around people' };
    return null;
  }
};

/* ---------- planning: what this means for what he'll do next (biases LIFE's options for a couple of hours) ---------- */
export const planning: Processor = {
  name: 'planning',
  react(c) {
    const plan: Record<string, number> = {};
    if (c.bears) for (const [a, v] of Object.entries(c.bears)) plan[a] = r2(v * c.strength);
    if (c.kind === 'body' && (c.valence || 0) < 0) Object.assign(plan, { nap: 0.5, youtube: 0.2, sleep: 0.3, study: -0.25, workout: -0.35 });
    if (c.kind === 'task') plan.study = r2((plan.study || 0) + 0.4 * c.strength);
    if (c.kind === 'worry' && c.topic === 'school') plan.study = r2((plan.study || 0) + 0.2 * c.strength);
    if (c.provenance === 'dream' && (c.valence || 0) <= -0.4) Object.assign(plan, { text_friends: r2(0.3 * c.strength), family_supper: r2(0.2 * c.strength), hang_jay: r2(0.2 * c.strength), youtube: r2(0.15 * c.strength) }); // (after a nightmare: company, or something to take his mind off it)
    if (c.kind === 'interpretation' && c.topic === 'noemie') { const v = c.valence || 0; if (v < -0.2) Object.assign(plan, { text_friends: 0.3, scroll: 0.2 }); else if (v > 0.2) plan.text_friends = 0.2; }
    return Object.keys(plan).length ? { by: 'planning', plan, note: 'reconsiders: ' + Object.entries(plan).map(([a, v]) => a + (v > 0 ? ' +' : ' ') + v).join(', ') } : null;
  }
};

/* ---------- monitor (metacognition, Phase 3): watching his own processing, and acting on it ---------- */
/** (research) the monitor's version: 2 adds loop detection, decide-to-delay and overconfidence checks (Félix plan 10.4) */
export const MONITOR = { version: 2 };
export const monitor: Processor = {
  name: 'monitor',
  react(c, x) {
    if (MONITOR.version >= 2) {
      // going in circles: the same topic keeps winning with nothing new (thoughts, worries, readings, memories, not news):
      // he notices, lets it go for now, and leaves it for later (decide to delay)
      const recent = (x.core.winners || []).filter((w) => x.now.getTime() - Date.parse(w.at) < 6 * 3600e3).slice(-8);
      const same = recent.filter((w) => w.topic === c.topic && ['thought', 'worry', 'interpretation', 'memory'].includes(w.kind) && w.provenance !== 'observed').length;
      if (same >= 4 && ['thought', 'worry', 'interpretation', 'memory'].includes(c.kind) && !['school', 'work', 'body'].includes(c.topic)) {
        const what = c.topic === 'noemie' ? 'Noémie' : c.topic;
        return { by: 'monitor', flag: 'loop', bias: { [c.topic]: -0.2 }, delay: { topic: c.topic, hours: 12, why: 'going in circles' }, plan: c.topic === 'noemie' ? { text_friends: -0.2 } : undefined, thought: { key: 'meta:loop:' + c.topic, text: 'going in circles about ' + what + ': leave it for now, deal with it tomorrow', textFr: 'tourne en rond avec ' + what + ' : laisse faire pour l\'instant, demain', salience: 0.4 }, note: 'noticed he keeps coming back to ' + what + ' with nothing new: leaves it for later' };
      }
      // overconfident: a confident reading of someone, when his readings of people have often been wrong
      if (c.kind === 'interpretation' && c.ref && c.confidence >= 0.6 && x.accuracy != null && x.accuracy < 0.5) return { by: 'monitor', flag: 'overconfident', readingConfidence: { ref: c.ref, by: -0.2 }, note: 'he\'s been wrong about people often enough: holds this reading more loosely' };
    }
    if (c.kind === 'interpretation' && c.ref) {
      const r = x.core.readings[c.ref]; const h = r ? r.history : [];
      // he changed his mind: he trusts his reading less (and knows he isn't sure)
      if (h.length >= 1 && Math.sign(h[h.length - 1]) !== Math.sign(c.valence || 0) && Math.abs(c.valence || 0) >= 0.1) {
        const about = (r ? r.about : c.text).slice(0, 80);
        return { by: 'monitor', flag: 'changed-mind', readingConfidence: { ref: c.ref, by: -0.15 }, thought: { key: 'meta:' + c.ref, text: 'not sure what to think about it: ' + about, textFr: 'sait pas trop quoi penser de ça : ' + about, salience: 0.45 }, note: 'noticed he changed his mind about it: trusts the reading less' };
      }
      if (c.confidence < 0.4 && Math.abs(c.valence || 0) > 0.3) return { by: 'monitor', flag: 'uncertain-reading', note: 'a strong reading on little evidence' };
    }
    // his mind wanders in class or at work: with self-control left he pulls it back (the topic loses attention), without it
    // he keeps drifting (and it costs him a little more)
    if (['classes', 'shift'].includes(x.activity) && !['school', 'work', 'body'].includes(c.topic) && c.strength > 0.4) {
      return x.mind.s.control > 0.5
        ? { by: 'monitor', flag: 'distracted', bias: { [c.topic]: -0.1 }, note: 'caught his mind drifting to ' + c.topic + ', pulled it back to ' + (x.activity === 'classes' ? 'class' : 'work') }
        : { by: 'monitor', flag: 'distracted', control: -0.02, note: 'his mind is on ' + c.topic + ' and he lets it drift' };
    }
    return null;
  }
};

/* ---------- self (Phase 3): a gap between what he believes about himself and his record, noticed ---------- */
const RESOLVE: Record<BeliefId, { domain?: 'training' | 'school' | 'social'; plan: Record<string, number> }> = {
  training: { domain: 'training', plan: { workout: 0.5 } }, school: { domain: 'school', plan: { study: 0.45 } }, phone: { plan: { scroll: -0.4, youtube: -0.2 } }, sleep: { plan: { sleep: 0.35, scroll: -0.3 } }, noemie: { domain: 'social', plan: { text_friends: 0.2 } }
};
export const selfProcessor: Processor = {
  name: 'self',
  react(c, x) {
    if (c.kind === 'self' && c.belief && c.belief.startsWith('ego:')) { const r = Ego.reaction(c.belief, c.valence || 0); return { by: 'self', insight: c.belief, emotion: r.emotion, plan: r.plan, note: r.note }; } // (track G: his ego's contents)
    if (c.kind !== 'self' || !c.belief || !x.self) return null;
    const id = c.belief as BeliefId; const over = (c.valence || 0) < 0; const r = RESOLVE[id];
    return { by: 'self', insight: id, emotion: over ? { guilt: 0.06, disappointment: 0.05, motivation: 0.04 } : { pride: 0.07, confidence: 0.04 }, motivation: r.domain ? { [r.domain]: over ? 0.08 : 0.03 } : undefined, plan: over ? r.plan : undefined, note: (over ? 'facing it: ' : 'giving himself credit: ') + c.text };
  }
};

/** every processor, in a fixed order (they all see the same state: order changes nothing within an iteration) */
export const PROCESSORS: Processor[] = [attention, interpretation, emotion, memory, motivation, planning, monitor, selfProcessor];
/** in the "local" ablation, a content only reaches the processor that would handle it first (no global broadcast) */
export const HOME: Partial<Record<Content['kind'], string>> = { body: 'motivation', task: 'planning', event: 'interpretation', social: 'interpretation', worry: 'emotion', memory: 'emotion', interpretation: 'emotion', thought: 'attention', activity: 'attention', self: 'self' };
