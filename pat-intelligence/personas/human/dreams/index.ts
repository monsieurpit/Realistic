/* The dreaming system. A night of sleep (dreams/sleep.ts) produces dreams composed from his own mind (dreams/compose.ts);
   at waking, each dream's elements reach waking memory with a strength set by the sleep and memory mechanisms, then fade,
   come back with cues, get rehearsed, or get mistaken for reality (dreams/recall.ts).

   Two records, never mixed:
     the dream itself    life.db › dreams: what it was made of (every fragment's source memory), its plan, its telling.
                         Research only: his waking cognition has no access to it
     his recollection    what he can bring to mind now (Dreamer.access), the memory of dreaming he keeps (a memory of
                         kind "dream", provenance "dream", made from a "dreamt" experience), and what he believes
                         happened (beliefs: sometimes a dream taken for real, corrected by reflection or evidence)
   life.db › dream_recall keeps snapshots of his recall (at waking, after an hour, 12 hours, 3 days, and when a cue brings
   something back), so the original can be compared with what he remembers over time.

   Dreams never become world facts, experiences of perception, other people's knowledge or commitments; a belief that a
   dream event was real is HIS belief, recorded as such, with the truth (provenance: dream) kept beside it. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';
import type { Memory } from '../types.ts';
import type { LifeDb } from '../life/db.ts';
import { stages, stageAt } from './sleep.ts';
import { compose, plainTelling, type DreamPlan, type Theme } from './compose.ts';
import { believesReal, encode, recall, sourceLost, strengths, RECALL_PARAMS, type Element, type Level, type Trace } from './recall.ts';

export interface Belief {
  id: string; dream: string; element: string; text: string;
  /** waking: right after waking, he takes it for real; misattributed: days later, a fragment without its source */
  kind: 'waking' | 'misattributed';
  confidence: number; since: string;
  history: Array<{ at: string; confidence: number; why: string }>;
  corrected?: { at: string; by: 'reflection' | 'evidence'; why: string };
}
export interface DreamingState { v: 1; traces: Trace[]; beliefs: Belief[]; memories: Record<string, string>;
  /** themes sensitized by recent bad dreams (they fade night after night) */
  themes?: Partial<Record<Theme, number>>; themesNight?: string }
/** a night's sleep stages, the one way they're computed (the dreamer and any protocol use this): sleep onset comes after
 *  lying there a while (longer when anxious), then the cycles */
export function nightStages(onset: number, wake: number, anxiety: number, body?: { asleepAt: number; sOnset: number }): { key: string; latency: number; stages: ReturnType<typeof stages> } {
  const key = 'night:' + local(new Date(onset)).date + ':' + new Date(onset).toISOString().slice(11, 16);
  if (body) return { key, latency: Math.max(0, body.asleepAt - onset), stages: stages(body.asleepAt, wake, key, body.sOnset) }; // (Phase 2: when he really fell asleep, and his pressure then)
  const latency = Math.round((8 + dice(key + ':latency') * 15 + anxiety * 20) * 60000);
  return { key, latency, stages: stages(onset + latency, wake, key) };
}
export interface Awakening { at: number; backAt: number; dream: string; intensity: number }
export interface Context { people: string[]; places: string[]; phone: boolean; awake: boolean }
const OFFSETS: Array<[string, number]> = [['10m', 600e3], ['60m', 3600e3], ['12h', 12 * 3600e3], ['3d', 3 * 864e5]];
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class Dreamer {
  s: DreamingState; private db: LifeDb;
  /** (research) his mood right now, recorded with each recall snapshot (the dream's emotional carryover) */
  mood: (() => Record<string, number>) | null = null;
  constructor(db: LifeDb, s: DreamingState | null) { this.db = db; this.s = s && s.v === 1 ? s : { v: 1, traces: [], beliefs: [], memories: {} }; }

  /** a night: every dream it held (the original records), and what reached waking memory. Returns the traces, oldest first */
  night(o: { onset: Date; wake: Date; memories: Memory[]; concerns: Array<{ text: string; valence: number; memory?: string }>; mood: { anxiety: number; sadness: number; happiness: number; excitement: number; loneliness: number }; rush: boolean; body?: { asleepAt: number; sOnset: number } }): { traces: Trace[]; awakenings: Awakening[] } {
    const night = local(o.onset).date; const key = 'night:' + night + ':' + o.onset.toISOString().slice(11, 16);
    // (themes from bad dreams fade a little each night: they can recur, but less and less)
    if (this.s.themesNight !== night) { const t = this.s.themes || {}; for (const k of Object.keys(t) as Theme[]) { t[k] = Math.round((t[k] || 0) * 0.75 * 100) / 100; if ((t[k] || 0) < 0.03) delete t[k]; } this.s.themes = t; this.s.themesNight = night; }
    const st = nightStages(o.onset.getTime(), o.wake.getTime(), o.mood.anxiety, o.body).stages; const wakeStage = stageAt(st, o.wake.getTime() - 1)?.kind || 'N2';
    // the night in order: each dream unfolds; one that escalates into a nightmare wakes him (he lies awake a while, then
    // sleeps again: the next dreams come after that). Each stretch of sleep is encoded at its own waking.
    const plans: Array<{ id: string; plan: DreamPlan; end: number }> = []; const awakenings: Awakening[] = []; let awakeUntil = 0;
    for (const s of st) {
      if (s.start < awakeUntil) continue;
      // (dreaming isn't only REM: N1 hypnagogic images, N2 thought-like dreams, rarely N3; probabilities from the NREM-report literature)
      const p0 = s.kind === 'REM' ? 1 : s.kind === 'N1' ? 0.55 : s.kind === 'N2' ? 0.4 + Math.min(0.2, s.cycle * 0.04) : 0.12;
      if (dice(key + ':mentation:' + s.kind + ':' + s.cycle + ':' + Math.round(s.start / 60000)) >= p0) continue;
      const at = new Date((s.start + s.end) / 2);
      const p = compose({ memories: o.memories.filter((m) => Date.parse(m.recordedAt) < s.start), now: at, key: key + ':' + s.kind + ':' + s.cycle + ':' + Math.round(s.start / 60000), stage: s.kind, cycle: s.cycle, concerns: o.concerns, mood: o.mood, themes: this.s.themes });
      if (!p) continue;
      const id = 'dream-' + night + '-' + s.cycle + '-' + s.kind + '-' + new Date(s.start).toISOString().slice(11, 16).replace(':', ''); plans.push({ id, plan: p, end: s.end });
      if (p.theme && (p.nightmare || p.distressing)) { const t = this.s.themes || (this.s.themes = {}); t[p.theme] = Math.round(Math.min(1.2, (t[p.theme] || 0) + (p.nightmare ? 0.25 : 0.08)) * 100) / 100; } // (sensitized: it may come back)
      if (p.nightmare && o.wake.getTime() - s.end > 20 * 60000) { const lie = (15 + p.emotion.intensity * 30 + dice(id + ':awake') * 15) * 60000; awakenings.push({ at: s.end, backAt: s.end + lie, dream: id, intensity: p.emotion.intensity }); awakeUntil = s.end + lie; }
    }
    const traces: Trace[] = [];
    const segEnds = [...awakenings.map((a) => a.at), o.wake.getTime()];
    plans.forEach((d) => {
      const wokeAt = segEnds.find((t) => t >= d.end) ?? o.wake.getTime(); const inSeg = plans.filter((x) => x.end <= wokeAt && x.end > (segEnds.filter((t) => t < wokeAt).pop() ?? 0));
      const last = inSeg[inSeg.length - 1] === d; const byNightmare = awakenings.some((a) => a.dream === d.id);
      const stage = byNightmare ? 'REM' : last && wokeAt === o.wake.getTime() ? wakeStage : 'N2';
      const wokeByIt = byNightmare || (last && d.plan.nightmare && stage === 'REM' && wokeAt - d.end < 5 * 60000);
      const tr = encode({ dream: d.id, night, plan: d.plan, dreamEnd: d.end, wokeAt, wakeStage: stage, laterDreams: inSeg.length - 1 - inSeg.indexOf(d), wokeByIt, rush: wokeAt === o.wake.getTime() && o.rush, key: d.id });
      this.db.dream({ id: d.id, night, at: new Date(d.end).toISOString(), stage: d.plan.stage, cycle: d.plan.cycle, plan: { ...d.plan, elements: tr.elements, wokeHim: wokeByIt, wokeAt: new Date(wokeAt).toISOString() }, recalled: false, clarity: 0, text: plainTelling(d.plan), memory: null, experience: null });
      traces.push(tr);
    });
    this.s.traces = [...this.s.traces, ...traces].filter((t) => o.wake.getTime() - t.wokeAt < 14 * 864e5); // (two weeks of traces: enough for the 3-day snapshots and later cues)
    for (const tr of traces) { this.snapshot(tr, tr.wokeAt, 'waking'); this.wakingBelief(tr); }
    return { traces, awakenings };
  }

  /** a rehearsal: thinking it over in bed, telling someone, a cue bringing it back */
  rehearse(dream: string, at: number, elements: string[] | 'all', gain: number, why: string, asDream = true): void { const tr = this.s.traces.find((t) => t.dream === dream); if (tr) tr.rehearsals.push({ at, gain, elements, why, asDream }); }

  /** what he can bring to mind of a dream right now (never more than that) */
  access(tr: Trace, at: number): { level: Level; items: Element[]; emotion: Element | null; text: string } {
    const r = recall(tr, at); return { level: r.level, items: r.items, emotion: r.emotion, text: recollection(r.level, r.items, r.emotion) };
  }
  /** the dreams of the most recent night he can still say anything about */
  recent(at: number): Array<{ trace: Trace; level: Level; text: string; items: Element[] }> {
    const out: Array<{ trace: Trace; level: Level; text: string; items: Element[] }> = [];
    for (const tr of this.s.traces.filter((t) => at - t.wokeAt < 3 * 864e5 && at >= t.wokeAt)) { const a = this.access(tr, at); if (a.level !== 'none') out.push({ trace: tr, level: a.level, text: a.text, items: a.items }); }
    return out.slice(-3);
  }
  active(): Belief[] { return this.s.beliefs.filter((b) => !b.corrected); }
  /** what kind of dream it was (the record knows; he only knows as much as he recalls) */
  kindOf(dream: string): 'nightmare' | 'distressing' | 'dream' { const d = this.db.dreams({ limit: 300 }).find((x) => x.id === dream); const p = (d ? d.plan : {}) as { nightmare?: boolean; distressing?: boolean }; return p.nightmare ? 'nightmare' : p.distressing ? 'distressing' : 'dream'; }

  /** right after waking: a vivid, plausible claim, recalled without its strangeness, can be taken for real */
  private wakingBelief(tr: Trace): void {
    const c = tr.elements.find((e) => e.kind === 'claim'); if (!c) return;
    const v = believesReal(tr, tr.wokeAt, false); if (!v) return;
    const at = new Date(tr.wokeAt).toISOString();
    this.s.beliefs.push({ id: 'belief-' + tr.dream, dream: tr.dream, element: c.id, text: c.text, kind: 'waking', confidence: v, since: at, history: [{ at, confidence: v, why: 'woke up with it, still half asleep' }] });
  }

  /** a moment of his day: snapshots, beliefs tested against reflection and evidence, cues bringing fragments back. Returns what he noticed in himself */
  tick(at: number, ctx: Context): Array<{ kind: 'corrected' | 'cued' | 'misattributed'; text: string; dream: string; element?: string }> {
    const out: Array<{ kind: 'corrected' | 'cued' | 'misattributed'; text: string; dream: string; element?: string }> = [];
    for (const tr of this.s.traces) {
      if (at < tr.wokeAt) continue;
      for (const [label, off] of OFFSETS) if (!tr.snaps.includes(label) && at >= tr.wokeAt + off) { this.snapshot(tr, at, label); }
      if (!ctx.awake || at - tr.wokeAt > 7 * 864e5) continue;
      // beliefs: reflection (as sleep inertia fades) or evidence (his phone, the person, the place) corrects them
      for (const b of this.s.beliefs.filter((x) => x.dream === tr.dream && !x.corrected)) {
        const el = tr.elements.find((e) => e.id === b.element)!;
        const evidence = (el.check === 'phone' && ctx.phone) || (el.check === 'person' && (el.people || []).some((p) => ctx.people.includes(p))) || (el.check === 'self' && ctx.phone && at - tr.wokeAt > 20 * 60000) || (el.check === 'place' && (el.places || []).some((p) => ctx.places.includes(p)));
        const v = b.kind === 'waking' ? believesReal(tr, at, evidence) : evidence ? 0 : Math.max(0, r2(b.confidence - 0.05));
        if (v === 0) { this.rehearse(tr.dream, at, [b.element], 0.5, 'realized it was a dream', true); b.corrected = { at: new Date(at).toISOString(), by: evidence ? 'evidence' : 'reflection', why: evidence ? 'checked: it never happened' : 'thought about it: it was a dream' }; b.history.push({ at: b.corrected.at, confidence: 0, why: b.corrected.why }); out.push({ kind: 'corrected', text: (b.kind === 'waking' ? 'Wait, that was a dream: ' : 'Realized it was probably from a dream: ') + b.text + (evidence ? ' (checked: it never happened)' : ''), dream: tr.dream, element: b.element }); }
        else if (Math.abs(v - b.confidence) >= 0.1) { b.confidence = v; b.history.push({ at: new Date(at).toISOString(), confidence: v, why: 'less sure' }); }
      }
      // cues: someone or somewhere from the dream brings a piece of it back (even one he'd lost: savings)
      const s = strengths(tr, at).el;
      for (const e of tr.elements) {
        const match = (e.people || []).some((p) => ctx.people.includes(p)) || (e.places || []).some((p) => ctx.places.includes(p)); if (!match || s[e.id] < 0.08 || s[e.id] > RECALL_PARAMS.theta || (tr.cued && tr.cued[e.id])) continue;
        if (dice(tr.dream + ':cue:' + e.id + ':' + Math.floor(at / 3600e3)) < 0.25 * Math.min(1, s[e.id] / RECALL_PARAMS.theta + 0.3)) {
          tr.cued = { ...(tr.cued || {}), [e.id]: at };
          this.rehearse(tr.dream, at, [e.id], 0.3, 'cued by ' + [...ctx.people, ...ctx.places].join(', '), false);
          out.push({ kind: 'cued', text: 'Something brought back a piece of a dream: ' + e.text, dream: tr.dream, element: e.id }); this.snapshot(tr, at, 'cued');
        }
      }
      // days later: a fragment that outlived its source comes back as maybe-real
      const lost = sourceLost(tr, at);
      if (lost && !this.s.beliefs.some((b) => b.dream === tr.dream && b.element === lost.id && b.kind === 'misattributed') && ((lost.people || []).some((p) => ctx.people.includes(p)) || dice(tr.dream + ':lost:' + Math.floor(at / 864e5)) < 0.15)) {
        const c = r2(Math.min(0.55, strengths(tr, at).el[lost.id] * 1.3)); const iso = new Date(at).toISOString();
        this.s.beliefs.push({ id: 'belief-' + tr.dream + '-' + lost.id + '-later', dream: tr.dream, element: lost.id, text: lost.text, kind: 'misattributed', confidence: c, since: iso, history: [{ at: iso, confidence: c, why: 'a memory he can\'t place' }] });
        out.push({ kind: 'misattributed', text: 'Has a feeling this really happened, but can\'t place where: ' + lost.text, dream: tr.dream, element: lost.id });
      }
    }
    return out;
  }

  snapshot(tr: Trace, at: number, offset: string): void {
    const r = recall(tr, at); if (offset !== 'cued' && offset !== 'waking') tr.snaps.push(offset); else if (offset === 'waking' && !tr.snaps.includes('waking')) tr.snaps.push('waking');
    this.db.dreamRecall({ dream: tr.dream, at: new Date(at).toISOString(), offset, level: r.level, items: r.items.map((e) => e.id), strengths: r.strengths, beliefs: { beliefs: this.s.beliefs.filter((b) => b.dream === tr.dream).map((b) => ({ element: b.element, kind: b.kind, confidence: b.corrected ? 0 : b.confidence })), mood: this.mood ? this.mood() : null } });
  }
}

/** his recollection in words (canonical English, first person): only what he can reach, and the struggle with the rest */
export function recollection(level: Level, items: Element[], emotion: Element | null): string {
  const t = (k: string): string[] => items.filter((e) => e.kind === k).map((e) => e.text.replace(/\bhe's\b/g, 'I was').replace(/\bhe is\b/g, 'I was').replace(/\bhis\b/g, 'my').replace(/\bhe\b/g, 'I').replace(/\bhim\b/g, 'me').replace(/\bI can't\b/g, 'I couldn\'t'));
  const who = t('person'), where = t('setting'), what = [...t('claim'), ...t('plot')], odd = [...t('transform'), ...t('image')], said = t('line');
  const feel = emotion ? emotion.text : '';
  if (level === 'full') return 'I dreamt ' + [where.length ? 'I was at ' + where[0] : '', who.length ? 'with ' + who.join(' and ') : '', what.join(', and '), odd.join('; '), said.join('; ')].filter(Boolean).join(', ') + (feel ? ' (it felt ' + feel + ')' : '');
  if (level === 'partial') return 'I dreamt something with ' + (who.join(' and ') || 'someone') + (where.length ? ' at ' + where[0] : '') + (what.length ? ': ' + what[0] : '') + '. The rest is gone';
  if (level === 'fragmented') return 'Bits of a dream: ' + [...who, ...where, ...what, ...odd, ...said].slice(0, 4).join(' … ') + '. No idea how it fit together' + (feel ? ', but it felt ' + feel : '');
  if (level === 'emotional') return 'I had a dream I can\'t remember at all, it just felt ' + feel;
  if (level === 'awareness') return 'I know I dreamt something, but it\'s gone';
  return '';
}
