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
import { local } from '../memory/chronology.ts';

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
  const allLevels = (Object.keys(month) as Level[]).filter((k) => month[k] > 0 || Object.values(byWake).some((b) => b[k] > 0)).length; // (levels seen at all: the lab awakenings and the month together)
  const supports = content(r) > content(n2) && content(n2) >= content(n3) && content(rush) < content(r) && content(early) < content(r)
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
  const supports = believed > 0 && believed < runs && med(correctedEvidence) < med(correctedReflection) && med(correctedReflection) >= 5 && med(correctedReflection) <= 40 && strangeBelieved * 3 <= believed && misattributed > 0 && misattributed < triedLater && wrong === 0;
  return {
    id: 'Q', question: 'Can a dream be taken for reality for a while after waking, and corrected by reflection or evidence; can a fragment come back later without its source; and does the record keep the truth throughout?',
    setup: runs + ' awakenings out of REM from a vivid, plausible good dream (Noémie likes him back); the same with strange parts in it; correction with no evidence vs his phone at 5 minutes; then, days later, the event cued back once after one rehearsal; and a month of his life checked for any dream recorded as anything but a dream.',
    data: { believedAtWaking: believed, confidence: { median: med(believedAt0.filter((x) => x > 0)) }, correctedAfterMin: { byReflection: med(correctedReflection), byEvidence: med(correctedEvidence) }, strangeBelieved, laterMisattributed: misattributed, laterTried: triedLater, month: { dreamMemories: dreamMems, recordedWrong: wrong, beliefs, beliefsCorrected } },
    supports,
    reading: 'He woke up believing it in ' + believed + '/' + runs + ' (median confidence ' + med(believedAt0.filter((x) => x > 0)) + '); with nothing to check, he realized it was a dream after a median ' + med(correctedReflection) + ' minutes; checking his phone at 5 minutes ended it at ' + med(correctedEvidence) + '. When he remembered strange parts, he believed it ' + strangeBelieved + ' times. Days later, the event came back without its source in ' + misattributed + '/' + triedLater + ' dreams. In a month of his life: ' + dreamMems + ' remembered dreams, all recorded as dreams (' + wrong + ' wrong), ' + beliefs + ' times he took one for real, ' + beliefsCorrected + ' corrected.',
    limits: ['Reality monitoring is a rule (vividness × plausibility, weakened by sleep inertia, strengthened by strangeness and reflection), modelled on the literature (Johnson\'s source monitoring), not derived from a brain.', 'The evidence checks are coarse (his phone, the person, the place).', 'His belief is a record and a note in his conversations; whether he "really" believes anything is exactly the open question.']
  };
}

/* N  nightmares from the same architecture, as distributions: after calm, mixed and difficult days (300 nights each),
      how often a night holds a nightmare (not forced: whatever the process gives), how dark the dreams are, when in the
      night nightmares happen, what he recalls when one wakes him, how the feeling carries over and fades, and whether
      themes recur. The question is whether influences shift probabilities (stress raises the odds; calm days still
      allow them; hard days still give ordinary dreams), not whether a percentage is hit. */
export async function experimentN(): Promise<Result> {
  const { LifeDb } = await import('../life/db.ts'); const { Dreamer } = await import('./index.ts');
  const mem = (id: string, summary: string, valence: number, feelings: Record<string, number>, people: string[] = [], places: string[] = [], hoursAgo = 8): Memory => ({ id, kind: 'daily', summary, lang: 'en', when: { start: new Date(Date.parse('2026-11-25T03:00:00Z') - hoursAgo * 3600e3).toISOString(), precision: 'time' }, recordedAt: new Date(Date.parse('2026-11-25T03:00:00Z') - hoursAgo * 3600e3).toISOString(), source: 'life', provenance: 'observed', people, places, tags: [], importance: 0.4, feelings, valence, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
  const old = [mem('o1', 'Grand-papa Réal let me steer the boat at the camp', 0.5, { nostalgia: 0.2 }, ['real'], [], 24 * 365 * 9), mem('o2', 'Camille broke up with me by text on a Tuesday', -0.5, { sadness: 0.2 }, [], [], 24 * 365 * 4), mem('o3', 'Got lost at La Ronde when I was 7', -0.4, { fear: 0.2 }, [], [], 24 * 365 * 12)].map((m) => ({ ...m, kind: 'childhood' as const, permanent: { since: '2026-01-01', reason: 'formative', by: 'rule' as const } }));
  const calmDay = [mem('c1', 'Played Rocket League with Jay', 0.4, { happiness: 0.1, amusement: 0.1 }, ['jay'], ['home']), mem('c2', 'Got a poutine at Chez Gaby', 0.3, { happiness: 0.08 }, [], ['gaby']), mem('c3', 'Went to class at Dawson', 0, {}, [], ['dawson']), mem('c4', 'Walked Biscuit', 0.2, { affection: 0.05 }, ['biscuit'], ['park'])];
  const hardBits = [mem('h1', 'Failed the networks lab, I thought I was cooked and I was', -0.7, { anxiety: 0.25, embarrassment: 0.15, sadness: 0.1 }, [], ['dawson']), mem('h2', 'Noémie left me on read all day', -0.5, { anxiety: 0.2, sadness: 0.15 }, ['noemie'], ['home']), mem('h3', 'Karim yelled at me about a laptop I broke', -0.6, { anxiety: 0.2, guilt: 0.2, fear: 0.1 }, ['karim'], ['shop']), mem('h4', 'Biscuit struggled with the stairs, he\'s getting old', -0.4, { sadness: 0.2 }, ['biscuit'], ['home'])];
  const C: Record<string, { day: Memory[]; mood: { anxiety: number; sadness: number; happiness: number; excitement: number; loneliness: number }; concerns: Array<{ text: string; valence: number; memory?: string }> }> = {
    calm: { day: [...old, ...calmDay], mood: { anxiety: 0.15, sadness: 0.05, happiness: 0.45, excitement: 0.2, loneliness: 0.1 }, concerns: [] },
    mixed: { day: [...old, ...calmDay.slice(0, 3), hardBits[1], hardBits[3]], mood: { anxiety: 0.4, sadness: 0.2, happiness: 0.3, excitement: 0.1, loneliness: 0.2 }, concerns: [{ text: 'Noémie on read', valence: -0.4, memory: 'concern:noemie' }] },
    difficult: { day: [...old, ...calmDay.slice(2), ...hardBits], mood: { anxiety: 0.7, sadness: 0.4, happiness: 0.1, excitement: 0.05, loneliness: 0.3 }, concerns: [{ text: 'the networks lab redo is due Friday', valence: -0.5, memory: 'concern:lab' }, { text: 'Noémie on read', valence: -0.4, memory: 'concern:noemie' }] }
  };
  const run = (name: string, nights: number): Record<string, unknown> & { withNightmare: number; ordinaryMornings: number; awakenings: number; themes: Array<string | null>; recall: Record<string, number>; carry: { atWake: number; after2h: number; after6h: number }; hours: Record<string, number>; valence: Record<string, number>; nights: number } => {
    const c = C[name]; const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-n-')); const db = new LifeDb(dir); const D = new Dreamer(db, null);
    let wn = 0, ordM = 0, aw = 0; const rec: Record<string, number> = {}; const carry = { atWake: 0, after2h: 0, after6h: 0 }; let nc = 0; const themes: Array<string | null> = []; const hours: Record<string, number> = {}; const val: Record<string, number> = { '≤−0.6': 0, '−0.6…−0.2': 0, '−0.2…0.2': 0, '0.2…0.6': 0, '≥0.6': 0 };
    try {
      for (let i = 0; i < nights; i++) {
        const onset = new Date(Date.parse('2026-11-25T04:00:00Z') + i * 864e5 + ((i * 13) % 60) * 60000), wake = new Date(onset.getTime() + (7.2 + ((i * 7) % 10) / 10) * 3600e3);
        const shifted = c.day.map((m) => ({ ...m, id: m.id + '-' + name + '-' + i, when: { ...m.when, start: new Date(Date.parse(m.when.start) + i * 864e5).toISOString() }, recordedAt: new Date(Date.parse(m.recordedAt) + i * 864e5).toISOString() }));
        const { traces, awakenings } = D.night({ onset, wake, memories: shifted, concerns: c.concerns, mood: c.mood, rush: false });
        const rows = traces.length ? db.dreams({ night: traces[0].night, limit: 60 }).filter((d) => traces.some((t) => t.dream === d.id)) : []; const plans = rows.map((d) => d.plan as unknown as DreamPlan);
        for (const p of plans) { const v = p.emotion.valence; val[v <= -0.6 ? '≤−0.6' : v < -0.2 ? '−0.6…−0.2' : v <= 0.2 ? '−0.2…0.2' : v < 0.6 ? '0.2…0.6' : '≥0.6']++; }
        const nms = rows.filter((d) => (d.plan as unknown as DreamPlan).nightmare); if (nms.length) wn++;
        for (const d of nms) { const h = String(local(new Date(d.at)).h); hours[h] = (hours[h] || 0) + 1; }
        themes.push(nms.length ? ((nms[0].plan as unknown as DreamPlan).theme || null) : null);
        const morning = traces.filter((tr) => tr.wokeAt === wake.getTime() && recall(tr, tr.wokeAt).level !== 'none').pop();
        if (morning) { const p = rows.find((d) => d.id === morning.dream)?.plan as unknown as DreamPlan | undefined; if (p && !p.nightmare && !p.distressing) ordM++; }
        aw += awakenings.length;
        for (const a of awakenings) { const tr = traces.find((t) => t.dream === a.dream)!; const l = recall(tr, tr.wokeAt).level; rec[l] = (rec[l] || 0) + 1; const e = tr.elements.find((x) => x.kind === 'emotion')!; const sv = (t: number): number => strengths(tr, t).el[e.id]; carry.atWake += sv(tr.wokeAt); carry.after2h += sv(tr.wokeAt + 2 * 3600e3); carry.after6h += sv(tr.wokeAt + 6 * 3600e3); nc++; }
      }
    } finally { db.close(); }
    const k = (x: number): number => (nc ? Math.round((x / nc) * 100) / 100 : 0);
    return { nights, withNightmare: wn, ordinaryMornings: ordM, awakenings: aw, recall: rec, carry: { atWake: k(carry.atWake), after2h: k(carry.after2h), after6h: k(carry.after6h) }, themes, hours, valence: val };
  };
  const calm = run('calm', 300), mixed = run('mixed', 300), hard = run('difficult', 300);
  const t = [...hard.themes, ...mixed.themes]; let after = 0, repeat = 0; for (let i = 0; i < t.length - 3; i++) if (t[i]) { after++; if (t.slice(i + 1, i + 4).includes(t[i])) repeat++; }
  const content = (r: Record<string, number>): number => (r.full || 0) + (r.partial || 0) + (r.fragmented || 0);
  const nmHours = Object.keys({ ...calm.hours, ...mixed.hours, ...hard.hours }).length;
  const supports = calm.withNightmare > 0 && calm.withNightmare < mixed.withNightmare && mixed.withNightmare < hard.withNightmare && hard.withNightmare < hard.nights * 0.6 && hard.ordinaryMornings > hard.nights * 0.15 && calm.ordinaryMornings > hard.ordinaryMornings && nmHours >= 3
    && content(hard.recall) >= hard.awakenings * 0.6 && hard.carry.after2h > 0 && hard.carry.after2h < hard.carry.atWake && hard.carry.after6h < hard.carry.after2h && repeat > 0 && repeat < after;
  const strip = (x: typeof calm): Record<string, unknown> => ({ ...x, themes: undefined });
  return {
    id: 'Z', question: 'Do nightmares come from the same dream process as a probabilistic outcome: more likely with stress and concerns, still possible after calm days, absent after many hard ones, at no fixed time, waking him and carrying over, with themes that sometimes recur?',
    setup: '300 nights each after calm, mixed and difficult days (memories, mood going to sleep, concerns), with the same old memories and standing fears available every night. The process is the same in all three; nothing is set per condition but its inputs. Themes carried night to night.',
    data: { calm: strip(calm), mixed: strip(mixed), difficult: strip(hard), recurrence: { nightmaresFollowed: after, sameThemeWithin3Nights: repeat } },
    supports,
    reading: 'Nights with a nightmare: calm ' + calm.withNightmare + '/300, mixed ' + mixed.withNightmare + '/300, difficult ' + hard.withNightmare + '/300. After difficult days the dream he remembered was ordinary on ' + hard.ordinaryMornings + ' mornings; after calm days ' + calm.ordinaryMornings + '. Nightmares happened at ' + nmHours + ' different hours of the night. Woken by one (' + (calm.awakenings + mixed.awakenings + hard.awakenings) + ' times), he recalled: ' + Object.entries(hard.recall).map(([k2, v]) => k2 + ' ' + v).join(', ') + ' (difficult). The fear trace: ' + hard.carry.atWake + ' at waking, ' + hard.carry.after2h + ' two hours later, ' + hard.carry.after6h + ' six hours later. Dream feelings after difficult days: ' + Object.entries(hard.valence).map(([k2, v]) => k2 + ' ' + v).join(', ') + '; after calm days: ' + Object.entries(calm.valence).map(([k2, v]) => k2 + ' ' + v).join(', ') + '. A theme came back within three nights ' + repeat + '/' + after + ' times.',
    limits: ['Threat, regulation, surges and escalation are rules modelled on the literature (threat simulation, Revonsuo; REM emotional regulation, Walker; the continuity hypothesis), with set parameters, not fitted.', 'Sleep stages are computational analogues of documented sleep architecture, not brain physiology.', 'Recurrent clinical nightmares (PTSD) are not modelled.', 'It shows how the model behaves. Not that it works like human dreaming (see validate.ts), and not that he is frightened in any felt sense.']
  };
}
