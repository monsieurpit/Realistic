/* Félix's global workspace (cognitive core, research: docs/research/PHASE-1-ARCHITECTURE-REVIEW.md §4).

   A CYCLE happens when something reaches him: what LIFE did and what happened in it, his body, his mind's events.
     1. perception: each percept is noticed or not. What's loud enough, given where his attention already is and how
        busy he is, gets in. The rest is "missed": the world knows it, he doesn't (recorded in the trace, never in him).
     2. competition: what he noticed, what he noticed earlier and never processed, and the top of his working memory
        compete. Score = strength × (1 + attention bias for its topic) + emotional weight. One content wins per iteration:
        the workspace's capacity is one.
     3. broadcast: the winner reaches every processor (processors.ts), all reading the same state. Their reactions change
        his state (feelings, attention, motivation, self-control, plans, readings) and may produce new contents (a memory
        it brought back, a new reading), which compete in the next iteration.
     4. recurrence, bounded: at most MAX_ITER iterations. It stops early when nothing is loud enough ("quiet") or
        nothing moved ("settled"). What's still waiting stays pending, fading, for the next cycle.
   Every cycle is traced (life.db, cycles): winners, competitors, reactions, how much the state moved, which processors used
   which content (availability), what was missed, the state before and after. No model call: milliseconds.

   Modes, for experiments: "recurrent" (the default), "feedforward" (every content is processed in one pass by every
   processor, and nothing they produce is processed: no feedback), "local" (no global broadcast: each content goes only to
   the processor that would handle it first), "off" (no core: LIFE runs as before beta 9). PAT_FELIX_CORE sets it. */
import { impulse, salient, valenceOf } from '../../emotion/engine.ts';
import { newId } from '../../memory/store.ts';
import type { FeelingsStore } from '../../emotion/state.ts';
import type { MemoryStore } from '../../memory/store.ts';
import type { Mind, Domain } from '../../life/mind.ts';
import type { SelfModel } from '../self.ts';
import type { Ego } from '../ego.ts';
import type { EmotionDelta } from '../../types.ts';
import { PROCESSORS, HOME, type Ctx, type Processor } from './processors.ts';
import { dice } from './dice.ts';
import type { Content, CoreMode, CoreState, CycleTrace, IterationTrace, Reaction, Snapshot, Topic } from './types.ts';

export const MAX_ITER = 4;
const THRESHOLD = 0.22, NOTICE = 0.12, SETTLED = 0.005;
/* (beta 16, §64) ignition. Reaching the workspace is not a smooth function of strength: in the global neuronal workspace
   account, a content either "ignites" (recurrent self-amplification takes it to a sustained, globally available state)
   or fades, with near-threshold contents sometimes making it and sometimes not (Dehaene & Changeux 2011; Sergent &
   Dehaene 2004 for the all-or-none, bimodal pattern of seen/unseen near threshold). Here: a small recurrent unit,
   driven by the content's score relative to the threshold, with self-excitation and noise, run to settle. Far above
   the threshold it always ignites; far below, never; within about ±10% it's a coin that leans with strength. The final
   activations are bimodal even when the inputs are spread evenly (tested). Deterministic noise. */
export function ignite(score: number, key: string): { a: number; ignited: boolean } {
  const x = score / THRESHOLD; let a = 0; const sig = (z: number): number => 1 / (1 + Math.exp(-z));
  for (let t = 0; t < 30; t++) a += 0.25 * (-a + 0.324 * x + 0.7 * sig(12 * (a - 0.55)) + (dice('ign:' + key + ':' + t) - 0.5) * 0.35);
  return { a: Math.round(a * 1000) / 1000, ignited: a > 0.6 };
}
/* (beta 16, §65) a limited span: only so many new things get noticed at once (about four: Cowan 2001; fewer when he's
   sleepy or very stressed: modulators' span). Past it, the faintest are missed: "too much at once". */
export const SPAN = 4;
const clamp = (n: number, lo = 0, hi = 1): number => (n < lo ? lo : n > hi ? hi : n);
const r2 = (n: number): number => Math.round(n * 100) / 100;

export function newCore(): CoreState { return { v: 1, bias: {}, pending: [], plan: {}, readings: {}, lastCycleAt: null, cycles: 0, seq: 0 }; }

export interface CoreDeps { /** (10.4) how often his readings of people turned out right (null: too few checked) */ accuracy?: () => number | null; feelings: FeelingsStore; store: MemoryStore; mind: () => Mind; self?: () => SelfModel | null; /** (track G) his ego and self-concept */ ego?: () => Ego | null; trace?: (t: CycleTrace) => void; mode?: CoreMode; /** (experiments, ablation) processors switched off */ disabled?: string[] }

export class Core {
  s: CoreState;
  private deps: CoreDeps;
  constructor(s: CoreState | null, deps: CoreDeps) { this.s = s && s.v === 1 ? { ...newCore(), ...s } : newCore(); this.deps = deps; }
  get mode(): CoreMode { return this.deps.mode || (process.env.PAT_FELIX_CORE as CoreMode) || 'recurrent'; }
  set mode(m: CoreMode) { this.deps.mode = m; }

  /** a new content (perception builds them: life/engine.ts) */
  percept(c: Omit<Content, 'id' | 'at'> & { at?: Date }): Content {
    const { at, ...rest } = c;
    return { ...rest, id: 'p' + (++this.s.seq).toString(36), at: (at || new Date()).toISOString(), strength: r2(clamp(rest.strength)), confidence: r2(clamp(rest.confidence)) };
  }

  /** time passes: attention relaxes, what was waiting fades, plans expire, old readings are let go */
  passTime(hours: number, now: Date): void {
    if (hours <= 0) return;
    for (const k of Object.keys(this.s.bias) as Topic[]) { const v = (this.s.bias[k] || 0) * Math.pow(0.85, hours); if (v < 0.02) delete this.s.bias[k]; else this.s.bias[k] = r2(v); }
    this.s.pending = this.s.pending.map((c) => ({ ...c, strength: r2(c.strength * Math.pow(0.75, hours)) })).filter((c) => c.strength >= 0.12);
    for (const [k, p] of Object.entries(this.s.plan)) if (Date.parse(p.until) <= now.getTime()) delete this.s.plan[k];
    for (const [k, r] of Object.entries(this.s.readings)) if (now.getTime() - Date.parse(r.at) > 3 * 864e5) delete this.s.readings[k];
  }
  /** what his recent processing adds to an activity's score in LIFE (planning's reactions, until they expire) */
  planBias(activity: string, now: Date): number { const p = this.s.plan[activity]; return p && Date.parse(p.until) > now.getTime() ? p.v : 0; }

  /** one cycle over what reached him (returns its trace; null when the core is off or there was nothing to process) */
  cycle(now: Date, percepts: Content[], o: { scene?: string; activity?: string; mod?: { lapse: number; notice: number; capacity: number } } = {}): CycleTrace | null {
    const mode = this.mode; if (mode === 'off') return null;
    const t0 = performance.now(); const before = this.snapshot();
    const mind = this.deps.mind();
    // 1. perception (busy in class or at work: less gets through; attention already on a topic lets it in)
    const load = (['classes', 'shift'].includes(o.activity || '') ? 0.08 : 0) + (o.mod ? o.mod.notice : 0); // (Phase 2: sleepy, more gets past him: life/modulators.ts)
    const noticed: Content[] = []; const missed: CycleTrace['missed'] = [];
    for (const p of percepts) { const g = p.strength * (1 + (this.s.bias[p.topic] || 0)) - load; if (g >= NOTICE) noticed.push(p); else missed.push({ text: p.text, topic: p.topic, why: o.mod && o.mod.notice > 0.02 && g + o.mod.notice >= NOTICE ? 'too tired to notice' : load ? 'busy (' + o.activity + ')' : 'too faint' }); }
    if (o.mod) { /* (applies to the lived Félix, whose state sets it; the bare-core experiments keep their published setup) */ const span = (o.mod as { span?: number }).span ?? SPAN; if (noticed.length > span) { const g = (p: Content): number => p.strength * (1 + (this.s.bias[p.topic] || 0)); noticed.sort((x, y) => g(y) - g(x)); for (const p of noticed.splice(span)) missed.push({ text: p.text, topic: p.topic, why: 'too much at once' }); } } /* (§65: a limited span) */
    let cands: Content[] = [...this.s.pending, ...noticed]; this.s.pending = [];
    if (!cands.length) return null; // (idle: nothing new, nothing waiting — no cycle, no log)
    // (the top of working memory competes too: what he was already thinking about can come back to the front)
    const top = mind.top(); if (top && top.salience >= 0.3) cands.push({ id: 'w:' + top.key, at: top.at, kind: 'thought', topic: topicOf(top.text), text: top.text, textFr: top.textFr, provenance: 'recalled', confidence: 1, strength: r2(top.salience * 0.6) });
    const surfaced = new Set<string>(); const availability: Record<string, string[]> = {}; const flags: string[] = []; const its: IterationTrace[] = [];
    const ctx = (): Ctx => ({ now, emotions: this.deps.feelings.state, mind, memories: () => this.deps.store.view(null), core: this.s, surfaced, activity: o.activity || '', accuracy: this.deps.accuracy ? this.deps.accuracy() : null, self: this.deps.self ? this.deps.self() : null, next: (pre) => pre + (++this.s.seq).toString(36) });
    let stop: CycleTrace['stop'] = 'limit';

    if (mode === 'feedforward' || mode === 'local') {
      // one pass, no feedback: every content goes out at once (to everyone, or only to its home processor), on the same
      // starting state; what the processors produce is never processed
      const x = ctx(); const reactions: Array<{ by: string; note: string }> = []; let delta = 0;
      const all: Reaction[] = [];
      for (const c of cands) for (const p of this.targets(c, mode)) { const r = p.react(c, x); if (r) { all.push(r); reactions.push({ by: r.by, note: r.note }); (availability[c.id] || (availability[c.id] = [])).push(r.by); } }
      for (const r of all) delta += this.apply(r, now, mind, flags, null);
      its.push({ i: 0, winner: null, competitors: cands.map((c) => ({ id: c.id, kind: c.kind, score: this.score(c) })), reactions, delta: r2(delta) });
      for (const c of cands) if (c.kind !== 'thought' && c.textFr) mind.think('c:' + c.topic, c.text, c.textFr, c.strength, now);
      stop = 'settled';
    } else {
      const iters = o.mod ? Math.min(MAX_ITER, o.mod.capacity) : MAX_ITER; // (Phase 2: foggy, fewer rounds of processing)
      for (let i = 0; i < iters; i++) {
        const scored = cands.map((c) => ({ c, s: this.score(c) })).sort((a, b) => b.s - a.s);
        if (!scored.length) { stop = 'quiet'; break; }
        const ig = ignite(scored[0].s, now.toISOString() + ':' + (o.scene || '') + ':' + i + ':' + scored[0].c.id); if (!ig.ignited) { stop = 'quiet'; if (scored[0].s >= THRESHOLD * 0.85) flags.push('faded'); break; } /* (§64: near the threshold, sometimes it fades instead of igniting) */
        // (Phase 2: a lapse: what should win just isn't processed this time; it stays waiting. Deterministic dice)
        if (o.mod && o.mod.lapse > 0 && dice('lapse:' + now.toISOString() + ':' + (o.scene || '') + ':' + i) < o.mod.lapse) { flags.push('lapse'); its.push({ i, winner: null, competitors: scored.slice(0, 4).map((x2) => ({ id: x2.c.id, kind: x2.c.kind, score: r2(x2.s) })), reactions: [{ by: 'lapse', note: 'a lapse: nothing processed' }], delta: 0 }); continue; }
        const win = scored[0].c; cands = cands.filter((c) => c !== win);
        // broadcast: every processor, the same state
        const x = ctx(); const rs: Reaction[] = [];
        for (const p of this.active()) { const r = p.react(win, x); if (r) { rs.push(r); (availability[win.id] || (availability[win.id] = [])).push(r.by); } }
        let delta = 0; const fresh: Content[] = [];
        for (const r of rs) delta += this.apply(r, now, mind, flags, fresh);
        cands.push(...fresh);
        // (what won is now in his working memory: the same store LIFE and Talk read)
        this.s.winners = [...(this.s.winners || []), { at: now.toISOString(), topic: win.topic, kind: win.kind, provenance: win.provenance }].slice(-20);
        if (win.kind !== 'thought' && win.textFr) mind.think('c:' + win.topic, win.text, win.textFr, Math.max(0.3, win.strength), now);
        its.push({ i, winner: { id: win.id, kind: win.kind, topic: win.topic, provenance: win.provenance, text: win.text.slice(0, 140), score: r2(scored[0].s) }, competitors: scored.slice(1, 5).map((x2) => ({ id: x2.c.id, kind: x2.c.kind, score: r2(x2.s) })), reactions: rs.map((r) => ({ by: r.by, note: r.note })), delta: r2(delta) });
        if (delta < SETTLED && !fresh.length) { stop = 'settled'; break; }
      }
    }
    // what's left, if it's loud enough, waits for the next cycle
    this.s.pending = cands.filter((c) => c.kind !== 'thought' && c.strength >= 0.2).sort((a, b) => b.strength - a.strength).slice(0, 6);
    this.encode(now, mind);
    this.s.lastCycleAt = now.toISOString(); this.s.cycles++;
    const trace: CycleTrace = { at: now.toISOString(), scene: o.scene || '', mode, durationMs: r2(performance.now() - t0), percepts: percepts.length, missed, iterations: its, availability, flags, stop, before, after: this.snapshot() };
    if (this.deps.trace) this.deps.trace(trace);
    return trace;
  }

  private active(): Processor[] { const off = this.deps.disabled || []; return off.length ? PROCESSORS.filter((p) => !off.includes(p.name)) : PROCESSORS; }
  private targets(c: Content, mode: CoreMode): Processor[] { if (mode !== 'local') return this.active(); const h = HOME[c.kind]; return this.active().filter((p) => p.name === h); }
  private score(c: Content): number { return c.strength * (1 + (this.s.bias[c.topic] || 0)) + Math.abs(c.valence || 0) * 0.15 + (c.kind === 'thought' ? 0 : 0.02); }

  /** a reaction changes his state; returns how much it moved */
  private apply(r: Reaction, now: Date, mind: Mind, flags: string[], fresh: Content[] | null): number {
    let d = 0;
    if (r.emotion && Object.keys(r.emotion).length) {
      const before = this.deps.feelings.state.emotions;
      const after = impulse(this.deps.feelings.state, r.emotion as EmotionDelta, { why: r.note, now, weight: 0.7 });
      for (const k of Object.keys(r.emotion) as Array<keyof typeof before>) d += Math.abs(after.emotions[k] - before[k]);
      this.deps.feelings.save(after);
    }
    if (r.bias) for (const [t, v] of Object.entries(r.bias) as Array<[Topic, number]>) { const o = this.s.bias[t] || 0; this.s.bias[t] = r2(clamp(o + v, 0, 1)); d += Math.abs(this.s.bias[t]! - o); }
    if (r.motivation) for (const [k, v] of Object.entries(r.motivation) as Array<[Domain, number]>) { const o = mind.s.motivation[k]; mind.s.motivation[k] = r2(clamp(o + v)); d += Math.abs(mind.s.motivation[k] - o); }
    if (r.control) { const o = mind.s.control; mind.s.control = r2(clamp(o + r.control)); d += Math.abs(mind.s.control - o); }
    if (r.plan) for (const [a, v] of Object.entries(r.plan)) { const p = this.s.plan[a]; const o = p && Date.parse(p.until) > now.getTime() ? p.v : 0; this.s.plan[a] = { v: r2(clamp(o + v, -1, 1)), until: new Date(now.getTime() + 2 * 3600e3).toISOString() }; d += Math.abs(this.s.plan[a].v - o); }
    if (r.interpretation) {
      const it = r.interpretation; const old = this.s.readings[it.ref];
      const about = old ? old.about : it.text.replace(/^[^:]+:\s*/, '');
      const cand = r.candidates ? r.candidates.find((c) => c.kind === 'interpretation') : undefined;
      this.s.readings[it.ref] = { valence: it.valence, confidence: it.confidence, text: it.text, about, topic: old ? old.topic : (cand ? cand.topic : 'day'), at: now.toISOString(), history: [...(old ? old.history : []), it.valence].slice(-8), encoded: old ? old.encoded && Math.abs(old.valence - it.valence) < 0.2 : false };
      d += Math.abs(it.valence - (old ? old.valence : 0));
    }
    if (r.flag && !flags.includes(r.flag)) flags.push(r.flag);
    if (r.delay) { this.s.delayed = { ...(this.s.delayed || {}), [r.delay.topic]: new Date(now.getTime() + r.delay.hours * 3600e3).toISOString() }; d += 0.02; }
    if (r.readingConfidence) { const rd = this.s.readings[r.readingConfidence.ref]; if (rd) { const o = rd.confidence; rd.confidence = r2(clamp(o + r.readingConfidence.by, 0.1, 0.95)); d += Math.abs(rd.confidence - o); } }
    if (r.thought) { mind.think(r.thought.key, r.thought.text, r.thought.textFr, r.thought.salience, now); d += 0.01; }
    if (r.insight && r.insight.startsWith('ego:')) { const eg = this.deps.ego ? this.deps.ego() : null; const got = eg && eg.insight(r.insight, now); if (got) { d += Math.abs(got.before - got.after); if (!flags.includes('insight:' + r.insight)) flags.push('insight:' + r.insight); } }
    else if (r.insight && this.deps.self) { const sm = this.deps.self(); const got = sm && sm.insight(r.insight as never, now); if (got) { d += Math.abs(got.before - got.after); if (!flags.includes('insight:' + r.insight)) flags.push('insight:' + r.insight); } }
    if (fresh && r.candidates) fresh.push(...r.candidates);
    return d;
  }

  /** a reading he settled on, about something that mattered, becomes a memory — marked as his inference, not as a fact */
  private encode(now: Date, _mind: Mind): void {
    for (const [ref, r] of Object.entries(this.s.readings)) {
      if (r.encoded || r.confidence < 0.5 || Math.abs(r.valence) < 0.35) continue;
      r.encoded = true;
      this.deps.store.add({ id: newId('i'), kind: 'emotional', summary: (r.valence < 0 ? 'I took it badly when ' : 'I took it well when ') + r.about.charAt(0).toLowerCase() + r.about.slice(1), detail: 'How I read it at the time (my reading, not a fact).', lang: 'en', when: { start: now.toISOString(), precision: 'time' }, recordedAt: now.toISOString(), source: 'life', provenance: 'inferred', people: [], places: [], tags: ['reading', r.topic, 'ref:' + ref], importance: 0.3, feelings: {}, valence: r.valence, vividness: 0.6, links: [], status: 'active', scope: 'self', confidence: r.confidence, recalls: 0 });
    }
  }

  snapshot(): Snapshot {
    const st = this.deps.feelings.state; const mind = this.deps.mind();
    return { valence: r2(valenceOf(st.emotions)), top: salient(st, 3).map((x) => x.e), wm: mind.s.wm.map((w) => w.key), bias: { ...this.s.bias }, control: mind.s.control, readings: Object.fromEntries(Object.entries(this.s.readings).map(([k, r]) => [k, r.valence])) };
  }
}

/** what a piece of text is about */
export function topicOf(text: string, people: string[] = []): Topic {
  const t = text.toLowerCase();
  if (people.includes('noemie') || /no[ée]mie/.test(t)) return 'noemie';
  if (/\b(lab|homework|devoir|class|cours|study|studied|étud|finals?|exam|project|projet|dawson|assignment|databases?)\b/.test(t)) return 'school';
  if (/\b(work ?out|workout|training|entraîn|gym|push-ups|squats)\b/.test(t)) return 'training';
  if (/\b(shift|the shop|customer|client|karim)\b/.test(t)) return 'work';
  if (/\b(phone|scroll|reels|cell)\b/.test(t)) return 'phone';
  if (/\b(mom|dad|chloé|chloe|maman|papa|family|famille|biscuit|grand)/.test(t) || people.some((p) => ['mom', 'dad', 'chloe'].includes(p))) return 'family';
  if (/\b(jay|amira|kevin|friends?|chums?)\b/.test(t) || people.length) return 'friends';
  if (/\b(tired|exhausted|starving|hungry|empty|brûlé|faim)\b/.test(t)) return 'body';
  if (/\$|\b(money|broke|paid|pay)\b/.test(t)) return 'money';
  return 'day';
}
