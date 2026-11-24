/* Experiments on the dreaming system (no model; the mechanisms of dreams/recall.ts, and a month of his life).

   R  recall as a process: does what he recalls depend on how he wakes (stage, time since the dream, a rushed
      morning), fade with time (events first, the feeling and the sense of having dreamed last), come back with rehearsal
      and cues; do all six levels (full … none) emerge without being chosen; is the original always kept beside it?
   Q  dream–reality confusion: is a vivid, plausible dream event believed at waking, and for how long; is a strange one
      not; does evidence correct it sooner than reflection; can a fragment come back days later without its source
      ("I think that happened?"), and be corrected; does the record keep the truth throughout? */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from '../life/engine.ts';
import type { DreamPlan } from './compose.ts';
import { believesReal, encode, recall, sourceLost, strengths, type Level, type Trace } from './recall.ts';
import type { Result } from '../cognition/core/experiments.ts';
import type { Memory } from '../types.ts';

const M = 60000;
/** a dream as research builds it: the same structure compose() produces */
export function plan(o: { bizarre: boolean; good: boolean; key: string }): DreamPlan {
  return {
    stage: 'REM', cycle: 5, at: '2026-11-25T11:00:00.000Z',
    fragments: [{ memory: 'm-home', role: 'setting', text: 'At home', weight: 1, people: [], places: ['home'] }, { memory: 'm-noemie', role: 'person', text: 'Texted Noémie', weight: 1, people: ['noemie'], places: [] }, { memory: 'concern:show', role: 'concern', text: 'Noémie\'s show is in two days', weight: 1, people: [], places: [] }],
    plot: o.good ? 'everyone is there and it\'s easy' : 'he\'s late and can\'t get there',
    transformations: o.bizarre ? [{ kind: 'impossible', text: 'the metro ran up the side of a building' }, { kind: 'object-changes', text: 'his phone turned into Grand-papa Réal\'s green fishing hat' }] : [],
    emotion: { valence: o.good ? 0.7 : -0.6, dominant: o.good ? 'happiness' : 'anxiety', intensity: 0.75 }, bizarreness: o.bizarre ? 0.85 : 0.2, nightmare: false
  };
}
const wake = (key: string, o: { stage: 'REM' | 'N1' | 'N2' | 'N3'; dt: number; rush?: boolean; bizarre?: boolean; good?: boolean; later?: number }): Trace =>
  encode({ dream: key, night: '2026-11-25', plan: plan({ bizarre: !!o.bizarre, good: o.good ?? true, key }), dreamEnd: Date.parse('2026-11-25T11:30:00Z') - o.dt * M, wokeAt: Date.parse('2026-11-25T11:30:00Z'), wakeStage: o.stage, laterDreams: o.later || 0, wokeByIt: false, rush: !!o.rush, key });

export async function experimentR(): Promise<Result> {
  // 1. how he wakes: 200 awakenings per condition (different dreams: different dice)
  const conds: Array<[string, Parameters<typeof wake>[1]]> = [['REM, right after', { stage: 'REM', dt: 0 }], ['N2, 10 min after', { stage: 'N2', dt: 10 }], ['N3, 30 min after', { stage: 'N3', dt: 30 }], ['REM, rushed morning', { stage: 'REM', dt: 0, rush: true }], ['an earlier dream (2 later ones)', { stage: 'REM', dt: 90, later: 2 }]];
  const byWake: Record<string, Record<Level, number>> = {};
  for (const [name, c] of conds) { const n: Record<Level, number> = { full: 0, partial: 0, fragmented: 0, emotional: 0, awareness: 0, none: 0 }; for (let i = 0; i < 200; i++) { const tr = wake(name + i, c); n[recall(tr, tr.wokeAt).level]++; } byWake[name] = n; }
  const content = (n: Record<Level, number>): number => n.full + n.partial + n.fragmented;
  // 2. forgetting curves (mean strength of events, the feeling, the sense of having dreamed), and rehearsal
  const curve = (rehearse: boolean): Array<{ min: number; events: number; feeling: number; dreamt: number; level: Record<Level, number> }> => [0, 5, 15, 60, 720, 4320].map((min) => {
    let ev = 0, fe = 0, me = 0; const lv: Record<Level, number> = { full: 0, partial: 0, fragmented: 0, emotional: 0, awareness: 0, none: 0 };
    for (let i = 0; i < 100; i++) { const tr = wake('c' + i, { stage: 'REM', dt: 0 }); if (rehearse) tr.rehearsals.push({ at: tr.wokeAt + 3 * M, gain: 0.35, elements: 'all', why: 'told someone', asDream: true }); const s = strengths(tr, tr.wokeAt + min * M); const evs = tr.elements.filter((e) => e.kind !== 'emotion'); ev += evs.reduce((a, e) => a + s.el[e.id], 0) / evs.length; fe += s.el.emotion; me += s.meta; lv[recall(tr, tr.wokeAt + min * M).level]++; }
    return { min, events: Math.round(ev) / 100, feeling: Math.round(fe) / 100, dreamt: Math.round(me) / 100, level: lv };
  });
  const plain = curve(false), told = curve(true);
  // 3. a cue brings back a piece he'd lost (savings)
  let lostThenBack = 0, lost = 0; for (let i = 0; i < 100; i++) { const tr = wake('q' + i, { stage: 'REM', dt: 0 }); const t2 = tr.wokeAt + 120 * M; if (!recall(tr, t2).items.some((e) => e.id === 'person0')) { lost++; tr.rehearsals.push({ at: t2, gain: 0.3, elements: ['person0'], why: 'saw Noémie' }); if (recall(tr, t2 + M).items.some((e) => e.id === 'person0')) lostThenBack++; } }
  // 4. a month of his own life: what each morning left, and the original kept beside it
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-r-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null });
  const month: Record<Level, number> = { full: 0, partial: 0, fragmented: 0, emotional: 0, awareness: 0, none: 0 }; let dreams = 0, kept = 0, mornings = 0;
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = Date.parse('2026-12-23T05:00:00Z'); while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const ds = life.db.dreams({ limit: 1000 }); dreams = ds.length; const order: Level[] = ['full', 'partial', 'fragmented', 'emotional', 'awareness', 'none']; const best: Record<string, Level> = {};
    for (const d of ds) { if (d.plan && (d.plan as { fragments?: unknown[] }).fragments) kept++; const w = life.db.dreamRecalls(d.id).find((x) => x.offset === 'waking'); const l = (w ? w.level : 'none') as Level; if (!best[d.night] || order.indexOf(l) < order.indexOf(best[d.night])) best[d.night] = l; }
    for (const l of Object.values(best)) { month[l]++; mornings++; }
  } finally { life.close(); }
  const r = byWake['REM, right after'], n2 = byWake['N2, 10 min after'], n3 = byWake['N3, 30 min after'], rush = byWake['REM, rushed morning'], early = byWake['an earlier dream (2 later ones)'];
  const at = (c: typeof plain, min: number): typeof plain[number] => c.find((x) => x.min === min)!;
  const allLevels = (Object.keys(month) as Level[]).filter((k) => month[k] > 0).length;
  const supports = content(r) > content(n2) && content(n2) > content(n3) && content(rush) < content(r) && content(early) < content(r)
    && at(plain, 60).events < at(plain, 0).events * 0.5 && at(plain, 60).feeling / at(plain, 0).feeling > at(plain, 60).events / at(plain, 0).events && at(plain, 60).dreamt / at(plain, 0).dreamt > at(plain, 60).events / at(plain, 0).events
    && at(told, 4320).events > at(plain, 4320).events && lost > 0 && lostThenBack > 0 && allLevels >= 5 && kept === dreams;
  return {
    id: 'R', question: 'Does dream recall behave like a memory process (how he wakes, fading, rehearsal, cues), with the recall levels emerging from it, and the original dream kept beside what he remembers?',
    setup: '200 awakenings per waking condition; forgetting curves over 3 days for 100 dreams, told to someone 3 minutes after waking or not; a cue two hours later for a person he\'d lost; then a month of his life by the rules (every morning\'s recall, every dream\'s record).',
    data: { byWake, forgetting: { plain, told }, cue: { lost, cameBack: lostThenBack }, month: { mornings, levels: month, dreams, originalsKept: kept } },
    supports,
    reading: 'Some content recalled after waking out of REM ' + content(r) + '/200, from N2 ten minutes after ' + content(n2) + ', from deep sleep ' + content(n3) + ', on a rushed morning ' + content(rush) + ', for a dream with two after it ' + content(early) + '. An hour after waking the events kept ' + Math.round(at(plain, 60).events / at(plain, 0).events * 100) + '% of their strength, the feeling ' + Math.round(at(plain, 60).feeling / at(plain, 0).feeling * 100) + '%, the sense of having dreamed ' + Math.round(at(plain, 60).dreamt / at(plain, 0).dreamt * 100) + '%; three days later, a dream he told someone kept ' + at(told, 4320).events + ' vs ' + at(plain, 4320).events + '. A cue brought back a person he\'d lost in ' + lostThenBack + '/' + lost + ' dreams. Over a month (' + mornings + ' mornings): ' + Object.entries(month).map(([k, v]) => k + ' ' + v).join(', ') + '; ' + kept + '/' + dreams + ' original dreams kept for research.',
    limits: ['The parameters (decay rates, stage weights, the threshold) are set from the dream-recall literature\'s qualitative findings and calibrated so the levels occur; they are not fitted to data.', 'Sleep stages are a model of a typical night, not measured; there is no actual sleeping brain here.', 'What it shows: recall follows mechanisms and is measurable against the original. Not that anything is experienced.']
  };
}

export async function experimentQ(): Promise<Result> {
  // a vivid, plausible dream event (Noémie likes him back), woken from REM: does he believe it, and for how long?
  const runs = 100; const believedAt0: number[] = []; const correctedReflection: number[] = []; const correctedEvidence: number[] = []; let strangeBelieved = 0;
  for (let i = 0; i < runs; i++) {
    const tr = wake('belief' + i, { stage: 'REM', dt: 0, good: true }); const c = believesReal(tr, tr.wokeAt, false); believedAt0.push(c);
    if (c > 0) { let t = 0; while (t < 180 && believesReal(tr, tr.wokeAt + t * M, false) > 0) t++; correctedReflection.push(t); let e = 0; while (e < 180 && believesReal(tr, tr.wokeAt + e * M, e >= 5) > 0) e++; correctedEvidence.push(e); }
    const odd = wake('odd' + i, { stage: 'REM', dt: 0, good: true, bizarre: true }); if (believesReal(odd, odd.wokeAt, false) > 0 && recall(odd, odd.wokeAt).items.some((x) => x.kind === 'transform' || x.kind === 'image')) strangeBelieved++;
  }
  const believed = believedAt0.filter((x) => x > 0).length; const med = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  // days later: rehearsed once on the first day (thought about it), then a single cue brings the event back without its source
  let misattributed = 0, triedLater = 0;
  for (let i = 0; i < runs; i++) {
    const tr = wake('later' + i, { stage: 'REM', dt: 0, good: true }); if (!tr.elements.some((e) => e.kind === 'claim')) continue; triedLater++;
    tr.rehearsals.push({ at: tr.wokeAt + 2 * M, gain: 0.3, elements: ['claim'], why: 'went over it in bed', asDream: true });
    const day2 = tr.wokeAt + 30 * 3600e3; tr.rehearsals.push({ at: day2, gain: 0.35, elements: ['claim'], why: 'saw Noémie' });
    if (sourceLost(tr, day2 + 10 * M)) misattributed++;
  }
  // the record: in a life copy, every recalled dream is a memory of kind dream with provenance dream; beliefs are his, apart
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-q-')); const store = new MemoryStore(dir); const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  let dreamMems = 0, wrong = 0, beliefs = 0, beliefsCorrected = 0;
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = Date.parse('2026-12-23T05:00:00Z'); while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    for (const m of store.view(null)) if (m.tags.includes('dream-recall')) { dreamMems++; if (m.kind !== 'dream' || m.provenance !== 'dream') wrong++; }
    for (const m of store.view(null)) if (!m.tags.includes('dream-recall') && m.kind !== 'dream' && m.provenance !== 'dream' && life.dreamer.s.traces.some((tr) => tr.elements.some((e) => e.kind === 'claim' && m.summary.includes(e.text)) && !/dream/i.test(m.summary))) wrong++;
    beliefs = life.dreamer.s.beliefs.length; beliefsCorrected = life.dreamer.s.beliefs.filter((b) => b.corrected).length;
  } finally { life.close(); }
  const supports = believed > 0 && believed < runs && med(correctedEvidence) < med(correctedReflection) && med(correctedReflection) >= 8 && med(correctedReflection) <= 40 && strangeBelieved * 3 <= believed && misattributed > 0 && misattributed < triedLater && wrong === 0;
  return {
    id: 'Q', question: 'Can a dream be taken for reality for a while after waking, and corrected by reflection or evidence; can a fragment come back later without its source; and does the record keep the truth throughout?',
    setup: runs + ' awakenings out of REM from a vivid, plausible good dream (Noémie likes him back); the same with strange parts in it; correction with no evidence vs his phone at 5 minutes; then, days later, the event cued back once after one rehearsal; and a month of his life checked for any dream recorded as anything but a dream.',
    data: { believedAtWaking: believed, confidence: { median: med(believedAt0.filter((x) => x > 0)) }, correctedAfterMin: { byReflection: med(correctedReflection), byEvidence: med(correctedEvidence) }, strangeBelieved, laterMisattributed: misattributed, laterTried: triedLater, month: { dreamMemories: dreamMems, recordedWrong: wrong, beliefs, beliefsCorrected } },
    supports,
    reading: 'He woke up believing it in ' + believed + '/' + runs + ' (median confidence ' + med(believedAt0.filter((x) => x > 0)) + '); with nothing to check, he realized it was a dream after a median ' + med(correctedReflection) + ' minutes; checking his phone at 5 minutes ended it at ' + med(correctedEvidence) + '. When he remembered strange parts, he believed it ' + strangeBelieved + ' times. Days later, the event came back without its source in ' + misattributed + '/' + triedLater + ' dreams. In a month of his life: ' + dreamMems + ' remembered dreams, all recorded as dreams (' + wrong + ' wrong), ' + beliefs + ' times he took one for real, ' + beliefsCorrected + ' corrected.',
    limits: ['Reality monitoring is a rule (vividness × plausibility, weakened by sleep inertia, strengthened by strangeness and reflection), modelled on the literature (Johnson\'s source monitoring), not derived from a brain.', 'The evidence checks are coarse (his phone, the person, the place).', 'His belief is a record and a note in his conversations; whether he "really" believes anything is exactly the open question.']
  };
}

/* N  nightmares from the same architecture: are they more likely after a hard day but never the default (ordinary
      dreams still happen after hard days), possible but rare after calm ones; do they wake him abruptly and stay with
      him (recall, the feeling carried into the morning and fading over hours, not reset); do their themes recur
      sometimes but not always? 300 nights per condition, same mechanisms, nothing scripted. */
export async function experimentN(): Promise<Result> {
  const { LifeDb } = await import('../life/db.ts'); const { Dreamer } = await import('./index.ts');
  const mem = (id: string, summary: string, valence: number, feelings: Record<string, number>, people: string[] = [], places: string[] = [], hoursAgo = 8): Memory => ({ id, kind: 'daily', summary, lang: 'en', when: { start: new Date(Date.parse('2026-11-25T03:00:00Z') - hoursAgo * 3600e3).toISOString(), precision: 'time' }, recordedAt: new Date(Date.parse('2026-11-25T03:00:00Z') - hoursAgo * 3600e3).toISOString(), source: 'life', provenance: 'observed', people, places, tags: [], importance: 0.4, feelings, valence, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
  const calmDay = [mem('c1', 'Played Rocket League with Jay', 0.4, { happiness: 0.1, amusement: 0.1 }, ['jay'], ['home']), mem('c2', 'Got a poutine at Chez Gaby', 0.3, { happiness: 0.08 }, [], ['gaby']), mem('c3', 'Went to class at Dawson', 0, {}, [], ['dawson']), mem('c4', 'Walked Biscuit', 0.2, { affection: 0.05 }, ['biscuit'], ['park'])];
  const hardDay = [...calmDay.slice(2), mem('h1', 'Failed the networks lab, I thought I was cooked and I was', -0.7, { anxiety: 0.25, embarrassment: 0.15, sadness: 0.1 }, [], ['dawson']), mem('h2', 'Noémie left me on read all day', -0.5, { anxiety: 0.2, sadness: 0.15 }, ['noemie'], ['home']), mem('h3', 'Karim yelled at me about a laptop I broke', -0.6, { anxiety: 0.2, guilt: 0.2, fear: 0.1 }, ['karim'], ['shop']), mem('h4', 'Biscuit struggled with the stairs, he\'s getting old', -0.4, { sadness: 0.2 }, ['biscuit'], ['home'])];
  const calmMood = { anxiety: 0.15, sadness: 0.05, happiness: 0.45, excitement: 0.2, loneliness: 0.1 }, hardMood = { anxiety: 0.7, sadness: 0.4, happiness: 0.1, excitement: 0.05, loneliness: 0.3 };
  const hardConcerns = [{ text: 'the networks lab redo is due Friday', valence: -0.5, memory: 'concern:lab' }, { text: 'Noémie on read', valence: -0.4, memory: 'concern:noemie' }];
  const run = (day: Memory[], mood: typeof calmMood, concerns: typeof hardConcerns, tag: string, nights: number): { nights: number; withNightmare: number; withDistressing: number; ordinaryOnly: number; /** (mornings whose remembered dream was an ordinary one) */ awakenings: number; recallAtNightmareWake: Record<string, number>; carry: { atWake: number; after2h: number; after6h: number }; themes: Array<string | null> } => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-n-')); const db = new LifeDb(dir); const D = new Dreamer(db, null);
    let wn = 0, wd = 0, ord = 0, aw = 0; const rec: Record<string, number> = {}; const carry = { atWake: 0, after2h: 0, after6h: 0 }; let nCarry = 0; const themes: Array<string | null> = [];
    try {
      for (let i = 0; i < nights; i++) {
        const onset = new Date(Date.parse('2026-11-25T04:00:00Z') + i * 864e5 + (i % 5) * 600000), wake = new Date(onset.getTime() + 7.6 * 3600e3);
        const shifted = day.map((m) => ({ ...m, id: m.id + '-' + i, when: { ...m.when, start: new Date(Date.parse(m.when.start) + i * 864e5).toISOString() }, recordedAt: new Date(Date.parse(m.recordedAt) + i * 864e5).toISOString() }));
        const { traces, awakenings } = D.night({ onset, wake, memories: shifted, concerns, mood, rush: false });
        const plans = db.dreams({ night: traces[0]?.night, limit: 50 }).map((d) => d.plan as unknown as DreamPlan);
        const nm = plans.some((p) => p.nightmare), ds = plans.some((p) => p.distressing); if (nm) wn++; if (ds) wd++;
        // (what he remembers in the morning: the last dream he can recall something of)
        const morning = traces.filter((tr) => tr.wokeAt === wake.getTime() && recall(tr, tr.wokeAt).level !== 'none').pop(); if (morning) { const p = db.dreams({ night: traces[0].night, limit: 50 }).find((d) => d.id === morning.dream)?.plan as unknown as DreamPlan | undefined; if (p && !p.nightmare && !p.distressing) ord++; }
        themes.push(plans.filter((p) => p.nightmare).map((p) => p.theme || null)[0] ?? null);
        aw += awakenings.length;
        for (const a of awakenings) { const tr = traces.find((t) => t.dream === a.dream)!; const l = recall(tr, tr.wokeAt).level; rec[l] = (rec[l] || 0) + 1; const e = tr.elements.find((x) => x.kind === 'emotion')!; const s = (t: number): number => strengths(tr, t).el[e.id]; carry.atWake += s(tr.wokeAt); carry.after2h += s(tr.wokeAt + 2 * 3600e3); carry.after6h += s(tr.wokeAt + 6 * 3600e3); nCarry++; }
      }
    } finally { db.close(); }
    const k = (x: number): number => (nCarry ? Math.round((x / nCarry) * 100) / 100 : 0);
    return { nights, withNightmare: wn, withDistressing: wd, ordinaryOnly: ord, awakenings: aw, recallAtNightmareWake: rec, carry: { atWake: k(carry.atWake), after2h: k(carry.after2h), after6h: k(carry.after6h) }, themes };
  };
  const calm = run(calmDay, calmMood, [], 'calm', 300), hard = run(hardDay, hardMood, hardConcerns, 'hard', 300);
  // recurrence: after a nightmare with a theme, does the same theme come back the next nights (more than its base rate), but not always?
  const t = hard.themes; let after = 0, repeat = 0; const base: Record<string, number> = {}; for (const x of t) if (x) base[x] = (base[x] || 0) + 1;
  for (let i = 0; i < t.length - 3; i++) if (t[i]) { after++; if (t.slice(i + 1, i + 4).includes(t[i])) repeat++; }
  const content = (r: Record<string, number>): number => (r.full || 0) + (r.partial || 0) + (r.fragmented || 0);
  const supports = hard.withNightmare > calm.withNightmare && hard.withNightmare < hard.nights * 0.5 && hard.ordinaryOnly > hard.nights * 0.2 && hard.awakenings > 0 && content(hard.recallAtNightmareWake) >= hard.awakenings * 0.6 && hard.carry.after2h > 0 && hard.carry.after2h < hard.carry.atWake && hard.carry.after6h < hard.carry.after2h && after > 0 && repeat > 0 && repeat < after;
  return {
    id: 'N', question: 'Do nightmares emerge from the same dream architecture: more likely after a hard day but not the default, waking him abruptly, carried into his morning and fading, with themes that sometimes recur?',
    setup: '300 nights after a calm day (good memories, calm mood) and 300 after a hard day (a failed lab, Noémie on read, Karim yelling, Biscuit getting old; anxious and sad going to sleep, two concerns). The same dreaming system both times; themes carried from night to night.',
    data: { calm, hard: { ...hard, themes: undefined }, recurrence: { nightmaresFollowed: after, sameThemeWithin3Nights: repeat, themeCounts: base } },
    supports,
    reading: 'Nights with a nightmare: ' + calm.withNightmare + '/300 after calm days, ' + hard.withNightmare + '/300 after hard days; after a hard day, the dream he remembered in the morning was an ordinary one on ' + hard.ordinaryOnly + ' mornings (distressing ones without waking him on ' + hard.withDistressing + '). ' + hard.awakenings + ' abrupt awakenings from a nightmare; what he recalled then: ' + Object.entries(hard.recallAtNightmareWake).map(([k, v]) => k + ' ' + v).join(', ') + '. The fear\'s strength at waking ' + hard.carry.atWake + ', two hours later ' + hard.carry.after2h + ', six hours later ' + hard.carry.after6h + '. After a nightmare, its theme came back within three nights ' + repeat + '/' + after + ' times.',
    limits: ['Threat, regulation and escalation are rules modelled on the literature (threat simulation, Revonsuo; REM emotional regulation, Walker; the continuity hypothesis), with set parameters, not fitted.', 'Recurring themes come from a sensitization that fades by 20% a night; real recurrent nightmares (PTSD) are a different, clinical phenomenon and are not modelled.', 'What it shows: one mechanism produces ordinary, bizarre, distressing dreams and nightmares, measurably. Not that he is frightened in any felt sense: that is the open question.']
  };
}
