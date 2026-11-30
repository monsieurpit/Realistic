/* Dream recall as a memory process (not a category picked each morning). Each dream is broken into elements — a setting,
   people, a plot, a claim (something that "happened"), strange transformations, an image, a line someone said, its
   feeling — and each element has a memory trace whose strength follows the sleep and memory mechanisms below. What he
   can recall at any moment is whatever is above the retrieval threshold; the recall LEVELS (full … none) are read off
   those strengths, they're never chosen.

   Encoding at waking (what makes it into waking memory at all):
     waking stage      out of REM: the dream is still "in" working memory (1.0); N1 0.85, N2 0.7, N3 0.35; woken BY a
                       nightmare 1.15 (Goodenough; Schredl's recall review)
     time asleep since dreams earlier in the night are mostly gone by morning: the events exp(−minutes/12), the feeling
                       exp(−minutes/35), the sense of having dreamt exp(−minutes/90); each later dream interferes (×0.7)
     salience          emotional, bizarre and personally important elements stick better (a crush, a concern)
     morning rush      getting straight up into a school morning wipes some of it (×0.85: interference)
   Forgetting after waking: power-law decay s(t) = s0·(1 + t/8 min)^−β: details go first (the strange twists, a line
   someone said, β 0.75), then the links that make it a story (0.6: it falls apart into fragments), the core people,
   place and events (0.5), the source ("it was a dream", 0.4), the fact that he dreamed (0.4), slowest the feeling
   (0.35: the mood stays when the events are gone). The gist outlives the details (fuzzy-trace theory).
   Rehearsal (thinking about it, telling someone) and cue reactivation (something in his day matching an element) lift a
   trace and slow its later decay (it becomes a consolidated memory: β × 0.4). A trace below threshold can come back with a
   strong enough cue ("savings").

   Reality monitoring (dream–reality confusion): right after waking, sleep inertia leaves him poor at telling dreamed
   from real (exp(−t/20 min)). How alert he is when he comes out of sleep varies each morning (×0.55–1.15). A vivid, plausible claim he recalls without the strangeness around it can be believed
   for a while ("the trophy is on the living room table"); as inertia fades, reflection (the source trace, the bizarre
   parts he still remembers) or evidence (his phone, the place, the person) corrects it. Days later, if the content of a
   rehearsed dream outlives its source, a fragment can come back as "I think that happened?" with low confidence.
   The system never loses the truth: every element keeps its provenance (dream) and its origin (the memory it came from). */
import { dice } from '../cognition/core/dice.ts';
import { PLACE_WORDS, type DreamPlan } from './compose.ts';

export type ElementKind = 'setting' | 'person' | 'plot' | 'claim' | 'transform' | 'image' | 'line' | 'emotion';
export interface Element { id: string; kind: ElementKind; text: string; salience: number; origin?: string; people?: string[]; places?: string[]; plausible?: number; check?: 'phone' | 'place' | 'person' | 'self' | null }
export type Level = 'full' | 'partial' | 'fragmented' | 'emotional' | 'awareness' | 'none';
/** asDream: he goes over it knowing it's a dream (in bed, telling someone): the source is kept too; a cue brings back content only */
export interface Rehearsal { at: number; gain: number; elements: string[] | 'all'; why: string; asDream?: boolean }
export interface Trace {
  dream: string; night: string; wokeAt: number;
  elements: Element[];
  /** initial strengths at waking (element id → s0), and of the links, the fact he dreamed, the source */
  s0: Record<string, number>; binding0: number; meta0: number; source0: number;
  rehearsals: Rehearsal[];
  /** snapshots taken (0, 60 min, 12 h, 3 days) */
  snaps: string[];
  /** elements already brought back by a cue (once each: the first time is the surprise) */
  cued?: Record<string, number>;
}

/** (research) the parameters, in one place: experiments may vary them (sensitivity analysis), the system never does */
export const RECALL_PARAMS = { theta: 0.3, recaller: 0.55 }; // (E2, beta 16: recalibrated to B3 from 0.6 when the event clock gave him whole nights; docs/FELIX-DREAMS.md §12. 4.6.0 beta 6: 0.52 tried for B3, it broke Experiment Q and left B3 at 0.17, so kept at 0.55: §14)
export const THETA = RECALL_PARAMS.theta;
/** his trait: how much of a dream reaches waking memory (people differ a lot; Félix is an average recaller, not a dream journaller) */

const BETA = { item: 0.5, detail: 0.75, emotion: 0.35, binding: 0.6, meta: 0.4, source: 0.4 }; // (the gist outlives the details: fuzzy-trace theory, Brainerd & Reyna)
const TAU = 8; // (minutes)
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

const LINES = ['"you\'re late, it already started"', '"did you bring it?"', '"you knew this would happen"', '"it\'s not here anymore"', '"wait for me at the metro"', '"you can\'t come in like that"'];
const NAME: Record<string, string> = { jay: 'Jay', noemie: 'Noémie', amira: 'Amira', mom: 'his mom', dad: 'his dad', chloe: 'Chloé', karim: 'Karim', kevin: 'Kevin', biscuit: 'Biscuit', lise: 'Grand-maman Lise', real: 'Grand-papa Réal', nana: 'Nana' };
/** something that "happened" in the dream, from what's on his mind (wishes when it's good, fears when it's bad) */
function claimFor(people: string[], concern: string, valence: number, d: (k: string) => number): Element | null {
  const good = valence > 0.2, bad = valence < -0.2; if (!good && !bad) return null;
  const has = (p: string): boolean => people.includes(p) || new RegExp(p === 'noemie' ? 'no[ée]mie' : p, 'i').test(concern);
  const C: Array<[boolean, string, number, Element['check'], string[]]> = [
    [has('noemie') && good, 'Noémie told him she likes him too', 0.75, 'phone', ['noemie']],
    [has('noemie') && bad, 'Noémie told him she\'s seeing someone', 0.75, 'phone', ['noemie']],
    [has('jay') && good, 'he and Jay finally hit Champion 2', 0.8, 'self', ['jay']],
    [has('jay') && bad, 'Jay was angry at him for real', 0.7, 'person', ['jay']],
    [/lab|exam|project|assignment|due|networks|databases/i.test(concern) && good, 'he got 100 on the networks exam', 0.7, 'self', []],
    [/lab|exam|project|assignment|due|networks|databases/i.test(concern) && bad, 'he failed the networks lab', 0.75, 'self', []],
    [has('karim') && bad, 'Karim fired him', 0.6, 'phone', ['karim']],
    [good, 'Barça won the Champions League and he was on the field with the trophy', 0.45, 'self', []],
    [bad && d('real') < 0.3, 'Grand-papa Réal was alive again, at the camp', 0.35, 'person', ['real']]
  ];
  const ok = C.filter((c) => c[0]); if (!ok.length) return null;
  const c = ok[Math.floor(d('claim') * ok.length)];
  return { id: 'claim', kind: 'claim', text: c[1], salience: 0.6 + Math.abs(valence) * 0.3, plausible: c[2], check: c[3], people: c[4] };
}

/** the elements of a dream (with where each came from) */
export function elementsOf(p: DreamPlan, key: string): Element[] {
  const d = (k: string): number => dice(key + ':el:' + k); const out: Element[] = [];
  const setting = p.fragments.find((f) => f.role === 'setting');
  if (setting) out.push({ id: 'setting', kind: 'setting', text: PLACE_WORDS[setting.places[0]] || 'a place he knew', salience: 0.55, origin: setting.memory, places: setting.places });
  const people = [...new Set(p.fragments.flatMap((f) => f.people).filter((x) => NAME[x]))];
  people.slice(0, 3).forEach((x, i) => out.push({ id: 'person' + i, kind: 'person', text: NAME[x], salience: 0.6 + (x === 'noemie' || x === 'real' ? 0.25 : 0), origin: p.fragments.find((f) => f.people.includes(x))?.memory, people: [x] }));
  const concern = p.fragments.find((f) => f.role === 'concern');
  out.push({ id: 'plot', kind: 'plot', text: p.plot, salience: 0.5 + (concern ? 0.2 : 0), origin: concern?.memory });
  const claim = claimFor(people, concern ? concern.text : '', p.emotion.valence, d); if (claim) out.push({ ...claim, origin: concern?.memory || claim.origin });
  p.transformations.forEach((t, i) => out.push({ id: 'transform' + i, kind: t.kind === 'object-changes' ? 'image' : 'transform', text: t.text, salience: 0.3 + p.bizarreness * 0.35, plausible: 0 }));
  if (people.length && d('line') < 0.6) out.push({ id: 'line', kind: 'line', text: NAME[people[0]] + ' said ' + LINES[Math.floor(d('which') * LINES.length)], salience: 0.38, people: [people[0]] }); // (details are the first to go)
  out.push({ id: 'emotion', kind: 'emotion', text: p.emotion.valence > 0.3 && p.bizarreness > 0.5 ? 'funny and strange' : p.nightmare ? 'terrifying' : p.emotion.dominant === 'anxiety' ? 'stressful' : p.emotion.dominant === 'sadness' ? 'sad' : p.emotion.valence > 0.3 ? 'really good' : p.bizarreness > 0.6 ? 'so weird' : 'strange', salience: 0.6 + p.emotion.intensity * 0.4 });
  return out;
}

/** how strongly each part reached waking memory */
export function encode(o: { dream: string; night: string; plan: DreamPlan; dreamEnd: number; wokeAt: number; wakeStage: 'REM' | 'N1' | 'N2' | 'N3'; laterDreams: number; wokeByIt: boolean; rush: boolean; key: string }): Trace {
  const els = elementsOf(o.plan, o.key);
  const W = o.wokeByIt ? 1.15 : ({ REM: 1, N1: 0.85, N2: 0.7, N3: 0.35 } as const)[o.wakeStage];
  const dt = Math.max(0, (o.wokeAt - o.dreamEnd) / 60000);
  // (during the rest of the night, the events go fastest, the feeling slower, the sense of having dreamt slowest)
  const arousal = 0.55 + dice(o.key + ':arousal') * 0.6; // (how he comes out of sleep: an alarm, a slow surfacing, groggy or alert)
  const base = W * Math.pow(0.7, o.laterDreams) * (o.rush ? 0.85 : 1) * RECALL_PARAMS.recaller * arousal;
  const keepItem = base * Math.exp(-dt / 12), keepEmotion = base * Math.exp(-dt / 35), keepMeta = base * Math.exp(-dt / 90);
  const s0: Record<string, number> = {}; for (const e of els) s0[e.id] = r3(Math.min(1, e.salience * (e.kind === 'emotion' ? keepEmotion : keepItem) * (0.6 + dice(o.key + ':enc:' + e.id) * 0.7))); // (which parts stick varies a lot from one element to the next)
  const items = els.filter((e) => e.kind !== 'emotion').map((e) => s0[e.id]);
  const mean = items.length ? items.reduce((a, b) => a + b, 0) / items.length : 0; const max = Math.max(0, ...Object.values(s0));
  const vivid = Math.max(0, ...els.map((e) => e.salience)); // (how vivid it was while it lasted)
  const coreS = els.filter((e) => ['setting', 'person', 'plot', 'claim'].includes(e.kind)).map((e) => s0[e.id]); const core = coreS.length ? coreS.reduce((x, y) => x + y, 0) / coreS.length : mean; // (the story is held by its core: who, where, what happened)
  return { dream: o.dream, night: o.night, wokeAt: o.wokeAt, elements: els, s0, binding0: r3(Math.min(1, 1.15 * core * (1 - 0.25 * o.plan.bizarreness) * (0.8 + dice(o.key + ':bind') * 0.4))), meta0: r3(Math.min(1, 0.85 * vivid * keepMeta + (W >= 1 ? 0.15 : 0))), source0: r3(Math.min(1, 0.9 * max + 0.1)), rehearsals: [], snaps: [] };
}

/** a trace's strength at a moment: power-law decay, lifted (and slowed) by each rehearsal before it */
function decayed(s0: number, beta: number, t0: number, rs: Rehearsal[], at: number, match: (r: Rehearsal) => boolean): number {
  let s = s0, from = t0, b = beta;
  for (const r of rs.filter((x) => x.at > t0 && x.at <= at && match(x)).sort((a, b2) => a.at - b2.at)) { s = s * Math.pow(1 + (r.at - from) / 60000 / TAU, -b); s = s + r.gain * (1 - s); from = r.at; b = beta * 0.4; }
  return s * Math.pow(1 + Math.max(0, at - from) / 60000 / TAU, -b);
}
export function strengths(tr: Trace, at: number): { el: Record<string, number>; binding: number; meta: number; source: number } {
  const el: Record<string, number> = {};
  for (const e of tr.elements) el[e.id] = r3(decayed(tr.s0[e.id], e.kind === 'emotion' ? BETA.emotion : e.kind === 'transform' || e.kind === 'image' || e.kind === 'line' ? BETA.detail : BETA.item, tr.wokeAt, tr.rehearsals, at, (r) => r.elements === 'all' || r.elements.includes(e.id)));
  const all = (r: Rehearsal): boolean => r.elements === 'all' || r.elements.length > 1;
  return { el, binding: r3(decayed(tr.binding0, BETA.binding, tr.wokeAt, tr.rehearsals, at, all)), meta: r3(decayed(tr.meta0, BETA.meta, tr.wokeAt, tr.rehearsals, at, () => true)), source: r3(decayed(tr.source0, BETA.source, tr.wokeAt, tr.rehearsals, at, (r) => !!r.asDream)) };
}
/** what he can bring to mind right now (near the threshold it flickers: tip of the tongue) */
export function recall(tr: Trace, at: number): { level: Level; items: Element[]; emotion: Element | null; strengths: ReturnType<typeof strengths> } {
  const s = strengths(tr, at); const noise = (k: string): number => (dice(tr.dream + ':r:' + k + ':' + Math.floor(at / 600000)) - 0.5) * 0.08;
  const up = (k: string, v: number): boolean => v + noise(k) > RECALL_PARAMS.theta;
  const items = tr.elements.filter((e) => e.kind !== 'emotion' && up(e.id, s.el[e.id]));
  const emo = tr.elements.find((e) => e.kind === 'emotion') || null; const emotion = emo && up('emotion', s.el[emo.id]) ? emo : null;
  const n = tr.elements.filter((e) => e.kind !== 'emotion').length; const bound = up('binding', s.binding);
  const level: Level = bound && items.length >= Math.max(3, Math.ceil(n * 0.85)) ? 'full' : bound && items.length >= 2 ? 'partial' : items.length ? 'fragmented' : emotion ? 'emotional' : up('meta', s.meta) ? 'awareness' : 'none';
  return { level, items, emotion, strengths: s };
}

/** reality monitoring for a recalled claim: does he believe it really happened, and how sure (0: no) */
export function believesReal(tr: Trace, at: number, evidenceAgainst: boolean): number {
  const c = tr.elements.find((e) => e.kind === 'claim'); if (!c || evidenceAgainst) return 0;
  const r = recall(tr, at); if (!r.items.some((e) => e.id === c.id)) return 0;
  const tMin = Math.max(0, (at - tr.wokeAt) / 60000); const inertia = Math.exp(-tMin / 25); // (sleep inertia: 15–30 min)
  const strange = r.items.filter((e) => e.kind === 'transform' || e.kind === 'image').length > 0 ? 0.8 : 0; // (remembering the strange parts tells him it was a dream)
  const reflection = r.strengths.source * Math.pow(1 - inertia, 2) * 0.9;
  const v = r.strengths.el[c.id] * (c.plausible ?? 0.5) * (1 - Math.min(0.95, strange + reflection)) * (0.6 + 0.4 * inertia);
  return v > 0.12 ? Math.round(Math.min(0.95, v * 2.5) * 100) / 100 : 0;
}
/** days later: content without its source — a fragment that may come back as "I think that happened?" */
export function sourceLost(tr: Trace, at: number): Element | null {
  const s = strengths(tr, at); const c = tr.elements.find((e) => e.kind === 'claim' || e.kind === 'line');
  if (!c || at - tr.wokeAt < 864e5) return null;
  return s.el[c.id] > RECALL_PARAMS.theta * 0.8 && s.source < RECALL_PARAMS.theta ? c : null;
}
