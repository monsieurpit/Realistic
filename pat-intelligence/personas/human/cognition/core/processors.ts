/* The processors that receive what wins Félix's workspace (cognitive core, research: PHASE-1-ARCHITECTURE-REVIEW.md §4).
   Each one wraps a subsystem that already existed (the emotion engine, his memory and recall, his mind's motivation and
   self-control, LIFE's decisions) and answers a broadcast content with a Reaction, or null when the content means nothing
   to it. They are deterministic and cheap (no model call): a whole cycle takes milliseconds.

   A processor sees only (1) the content broadcast to it and (2) the state as it was when the iteration began. It never
   calls another processor: anything one produces (a recalled memory, a new reading) has to win the workspace itself before
   the others can use it. That is what makes "global availability" a testable property here and not a label. */
import { valenceOf } from '../../emotion/engine.ts';
import { recall } from '../../memory/retrieval.ts';
import type { EmotionalState, Memory } from '../../types.ts';
import type { Mind } from '../../life/mind.ts';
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
      const v = r2(clamp((c.valence || 0) * 0.4 + cur * 0.5 - (anx - 0.3) * 0.4));
      const text = describe(c.text, v);
      return { by: 'interpretation', interpretation: { ref: c.id, valence: v, confidence: 0.35, text }, candidates: [reading(x, c, v, 0.35, text)], note: 'first reading of "' + c.text.slice(0, 40) + '": ' + v };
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
    return null;
  }
};

/* ---------- memory: what this brings back (mood-congruent), once per cycle per memory ---------- */
export const memory: Processor = {
  name: 'memory',
  react(c, x) {
    if (c.kind === 'memory' || c.kind === 'thought' || c.kind === 'activity') return null;
    // (about someone: memories with that person — a shared word like "left" isn't a reason to remember a scar)
    const mems = x.memories().filter((m) => m.scope === 'self' && m.status === 'active' && m.kind !== 'dream' && !x.surfaced.has(m.id) && m.id !== c.ref);
    const about = (m: Memory): boolean => !(c.people || []).length || (c.people || []).some((p) => m.people.includes(p));
    if (!mems.length) return null;
    const cur = valenceOf(x.emotions.emotions);
    const got = recall(mems, c.text + ' ' + (TOPIC_WORDS[c.topic] || ''), { now: x.now, moodValence: cur, k: 12 })
      .filter((r) => about(r.m)).map((r) => ({ r, s: r.score + 0.3 * r.m.valence * cur })).sort((a, b) => b.s - a.s)[0]; // (scored among all his memories, then: the ones about them)
    if (!got || got.r.score < 0.42 || !got.r.why.some((w) => w === 'words' || w === 'meaning' || w === 'people')) return null; // (relevant for what it's about, not just important)
    const m = got.r.m; x.surfaced.add(m.id);
    const cand: Content = { id: x.next('m'), at: x.now.toISOString(), kind: 'memory', topic: c.topic, text: m.summary, provenance: 'recalled', confidence: r2(m.vividness * m.confidence), strength: r2(Math.min(0.85, got.r.score * 0.9)), valence: m.valence, feel: m.feelings, ref: m.id, people: m.people };
    return { by: 'memory', candidates: [cand], note: 'brought back: ' + m.summary.slice(0, 60) };
  }
};

/* ---------- motivation and self-control (his mind: mind.ts) ---------- */
export const motivation: Processor = {
  name: 'motivation',
  react(c, x) {
    if (c.kind === 'body' && (c.valence || 0) < 0) return { by: 'motivation', motivation: { school: -0.06, training: -0.08, projects: -0.04 }, control: -0.05, note: 'worn out: less drive for effortful things' };
    if (c.kind === 'task') return x.mind.s.control > 0.4 ? { by: 'motivation', motivation: { school: r2(0.05 * c.strength) }, note: 'a deadline: a bit more drive for school' } : { by: 'motivation', control: -0.02, note: 'a deadline, and no willpower left' };
    if (c.kind === 'interpretation' && c.topic === 'noemie') return { by: 'motivation', motivation: { social: (c.valence || 0) > 0 ? 0.05 : -0.03 }, note: 'Noémie: ' + ((c.valence || 0) > 0 ? 'wants to see people' : 'wants to hide a bit') };
    if (c.kind === 'worry' && c.topic === 'school') return { by: 'motivation', motivation: { school: 0.03 }, note: 'worried about school' };
    return null;
  }
};

/* ---------- planning: what this means for what he'll do next (biases LIFE's options for a couple of hours) ---------- */
export const planning: Processor = {
  name: 'planning',
  react(c) {
    const plan: Record<string, number> = {};
    if (c.bears) for (const [a, v] of Object.entries(c.bears)) plan[a] = r2(v * c.strength);
    if (c.kind === 'body' && (c.valence || 0) < 0) Object.assign(plan, { nap: 0.5, youtube: 0.2, sleep: 0.3, study: -0.4, workout: -0.6 });
    if (c.kind === 'task') plan.study = r2((plan.study || 0) + 0.4 * c.strength);
    if (c.kind === 'worry' && c.topic === 'school') plan.study = r2((plan.study || 0) + 0.2 * c.strength);
    if (c.kind === 'interpretation' && c.topic === 'noemie') { const v = c.valence || 0; if (v < -0.2) Object.assign(plan, { text_friends: 0.3, scroll: 0.2 }); else if (v > 0.2) plan.text_friends = 0.2; }
    return Object.keys(plan).length ? { by: 'planning', plan, note: 'reconsiders: ' + Object.entries(plan).map(([a, v]) => a + (v > 0 ? ' +' : ' ') + v).join(', ') } : null;
  }
};

/* ---------- monitor (first-pass metacognition; Phase 3 deepens it): watching his own processing ---------- */
export const monitor: Processor = {
  name: 'monitor',
  react(c, x) {
    if (c.kind === 'interpretation' && c.ref) {
      const r = x.core.readings[c.ref]; const h = r ? r.history : [];
      if (h.length >= 1 && Math.sign(h[h.length - 1]) !== Math.sign(c.valence || 0) && Math.abs(c.valence || 0) >= 0.1) return { by: 'monitor', flag: 'changed-mind', note: 'noticed he changed his mind about it' };
      if (c.confidence < 0.4 && Math.abs(c.valence || 0) > 0.3) return { by: 'monitor', flag: 'uncertain-reading', note: 'a strong reading on little evidence' };
    }
    if (['classes', 'shift'].includes(x.activity) && !['school', 'work', 'body'].includes(c.topic) && c.strength > 0.4) return { by: 'monitor', flag: 'distracted', note: 'his mind is on ' + c.topic + ', not on ' + (x.activity === 'classes' ? 'class' : 'work') };
    return null;
  }
};

/** every processor, in a fixed order (they all see the same state: order changes nothing within an iteration) */
export const PROCESSORS: Processor[] = [attention, interpretation, emotion, memory, motivation, planning, monitor];
/** in the "local" ablation, a content only reaches the processor that would handle it first (no global broadcast) */
export const HOME: Partial<Record<Content['kind'], string>> = { body: 'motivation', task: 'planning', event: 'interpretation', social: 'interpretation', worry: 'emotion', memory: 'emotion', interpretation: 'emotion', thought: 'attention', activity: 'attention' };
