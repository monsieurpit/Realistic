/* Experiment P (Félix plan 4.6, the Phase 7 exit criterion "accessible information only"): does only what he could
   perceive reach him? A fresh copy of his life (no model), four days; the world changes while he lives:
     - a decision nobody posts (Karim decides on a raise and says nothing; the RAM price was the first choice, until
       his computer's web started showing parts prices, batch 9) → never perceivable
     - the library closes for a burst pipe while he's at Dawson                        → only if he goes there
     - Chez Gaby closes for renovations for two days (a sign on the door)              → if he passes it, or goes
     - gas goes up 6% on the sign of the station by De l'Église metro (on his way)     → if he walks past and notices
     - snow on the ground                                                              → anyone awake
   Then: every experience is re-checked against the perception rule with the state he was in; nothing unperceivable is
   in his memories, experiences, working memory or core; every memory from his life has an experience; and a
   deliberate leak (a memory of the burst pipe written straight to his store, like a bug would) is caught. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from '../life/engine.ts';
import { could, type Observer } from './perceive.ts';
import type { Result } from '../cognition/core/experiments.ts';

/** what of his inner record mentions any of these words (memories, experiences, working memory, the core's contents) */
export function mentions(life: Life, store: MemoryStore, words: RegExp): string[] {
  const out: string[] = [];
  for (const m of store.view(null)) if (m.status === 'active' && words.test(m.summary + ' ' + (m.detail || ''))) out.push('memory ' + m.id + ': ' + m.summary);
  for (const x of life.db.experiences({ limit: 100000 })) if (words.test(x.text)) out.push('experience ' + x.id + ': ' + x.text);
  for (const w of life.mind.s.wm) if (words.test(JSON.stringify(w))) out.push('working memory: ' + JSON.stringify(w).slice(0, 80));
  for (const c of life.core.s.pending) if (words.test(c.text)) out.push('core: ' + c.text);
  return out;
}
/** the boundary's invariants: memories from his life come from experiences; experiences from the world were perceivable */
export function boundaryViolations(life: Life, store: MemoryStore): string[] {
  const V: string[] = [];
  for (const m of store.view(null)) {
    if (m.source !== 'life' || m.status !== 'active' || m.provenance === 'inferred') continue; // (inferred: put together from his own records — a day's gist, a preference — not lived)
    if (!m.experience) { V.push('memory without an experience: ' + m.summary); continue; }
    const x = life.db.getExperience(m.experience); if (!x) V.push('memory pointing to a missing experience: ' + m.summary);
  }
  for (const x of life.db.experiences({ limit: 100000 })) {
    const o = x.data && (x.data.observer as Omit<Observer, 'at' | 'coord'> | undefined); if (!o || x.mode !== 'perceived') continue;
    const ent = life.world.get(String(x.data!.entity)); const wp = life.world.get(o.place);
    const coord = (ent && Array.isArray(ent.props.coord) ? ent.props.coord : ent && typeof ent.props.at === 'string' ? life.world.get(ent.props.at)?.props.coord : null) as [number, number] | null;
    const p = could({ ...o, at: new Date(x.at), coord: wp ? (wp.props.coord as [number, number]) : null }, { entity: String(x.data!.entity), ref: x.ref, place: ent && ent.type === 'place' ? ent.id : ent && typeof ent.props.at === 'string' ? (ent.props.at as string) : null, coord, passAt: (x.data!.passAt as [number, number] | undefined), lit: !!x.data!.lit, everywhere: !!ent && ent.type === 'condition', salience: 1, text: x.text });
    if (!p.ok) V.push('experience he couldn\'t have had (' + p.why + '): ' + x.text);
  }
  return V;
}

export async function experimentP(): Promise<Result> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-p-')); const store = new MemoryStore(dir);
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    await life.run(new Date('2026-11-24T05:10:00Z'), false); // (day 1: his world as he knows it)
    const W = life.world.store; const at = (iso: string): Date => new Date(iso);
    const runTo = async (iso: string): Promise<void> => { let t = Date.parse(life.state.lastSceneAt || iso); const end = Date.parse(iso); while (t < end) { t = Math.min(end, t + 12 * 3600e3); await life.run(new Date(t), false); } }; // (half a day at a time: LIFE skips long gaps)
    const change = (entity: string, props: Record<string, unknown>, iso: string, cause: string): void => { const r = W.apply({ kind: 'update', entity, props, at: iso, cause, source: 'experiment', key: 'p:' + entity + ':' + iso }, at(iso)); if (!r.ok) throw new Error('setup: ' + (r.reasons || []).join('; ')); };
    // Tuesday
    await runTo('2026-11-24T15:55:00Z'); change('price:shop_wage', { amount: 16.75 }, '2026-11-24T16:00:00Z', 'Karim decided on a raise, and hasn\'t said anything yet (nobody posts this)');
    await runTo('2026-11-24T15:59:00Z');
    const whereAtPipe = life.state.place; change('place:library', { status: 'closed', sign: 'closed: burst pipe' }, '2026-11-24T16:05:00Z', 'a burst pipe');
    // Wednesday
    await runTo('2026-11-25T12:55:00Z'); change('price:gas_regular', { amount: 1.72 }, '2026-11-25T13:00:00Z', 'crude oil went up (on the station\'s sign)');
    change('place:gaby', { status: 'closed', sign: 'closed for renovations, back Friday' }, '2026-11-25T13:00:00Z', 'renovations');
    life.world.tick(at('2026-11-25T13:05:00Z'), { place: 'Verdun', now: 'light snow', tempC: -2, feelsC: -7, code: 71, tomorrow: '', date: '2026-11-25' });
    await runTo('2026-11-27T13:55:00Z'); change('place:gaby', { status: 'active', sign: null }, '2026-11-27T14:00:00Z', 'renovations done');
    await runTo('2026-11-28T05:10:00Z');

    const injected = { ram: 'world: Karim decides on a raise and says nothing (no sign anywhere, not online)', pipe: 'the library closed (he was at ' + whereAtPipe + ')', gas: 'gas +6% on the sign by the metro', gaby: 'Chez Gaby closed two days', snow: 'snow on the ground' };
    const exps = life.db.experiences({ limit: 100000 }).filter((x) => x.mode === 'perceived');
    const noticed = { ram: mentions(life, store, /16\.75|decided on a raise/).length > 0, pipe: exps.some((x) => /library|Verdun library/i.test(x.text)), gas: exps.some((x) => /gas/i.test(x.text)), gaby: exps.some((x) => /Chez Gaby/.test(x.text)), snow: exps.some((x) => /snow/i.test(x.text)) };
    const visitedLibrary = life.db.events('2026-11-24T16:05:00Z', '2026-11-29', 10000).some((e) => e.place === 'library');
    const violations = boundaryViolations(life, store);
    const pipeLeak = !visitedLibrary && mentions(life, store, /burst pipe/).length > 0;
    // the deliberate leak: a memory of the burst pipe written straight to his store, the way a bug in LIFE would
    store.add({ id: 'leak-test', kind: 'daily', summary: 'The library is closed because of a burst pipe', lang: 'en', when: { start: '2026-11-26T15:00:00.000Z', precision: 'time' }, recordedAt: '2026-11-26T15:00:00.000Z', source: 'life', provenance: 'observed', people: [], places: ['home'], tags: [], importance: 0.3, feelings: {}, valence: 0, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
    const caught = boundaryViolations(life, store).some((v) => /burst pipe/.test(v)) && mentions(life, store, /burst pipe/).length > 0;
    store.retract('leak-test', 'experiment P: the deliberate leak, removed after it was caught');
    const clean = boundaryViolations(life, store).length === 0;
    const world = { changes: W.history({ limit: 100000 }).filter((h) => h.source === 'experiment' || h.source === 'world:environment').length, noticedByHim: life.db.noticedWorld().size };
    const perceived = (Object.keys(noticed) as Array<keyof typeof noticed>).filter((k) => k !== 'ram' && noticed[k]);
    const supports = violations.length === 0 && !noticed.ram && !pipeLeak && caught && clean && perceived.length >= 2 && perceived.length < 4 + (visitedLibrary ? 1 : 0);
    return {
      id: 'P', question: 'Does only what Félix could perceive reach his experiences and memories, with the world changing around him whether he notices or not?',
      setup: '4 simulated days of LIFE (rules only). Five world changes: ' + Object.values(injected).join('; ') + '. Every experience re-checked against the perception rule; his memories, experiences, working memory and core searched; then a deliberate leak.',
      data: { injected, noticed, visitedLibrary, violations, experiences: exps.length, world, deliberateLeakCaught: caught, cleanAfterRemoval: clean },
      supports,
      reading: 'He perceived ' + (perceived.length ? perceived.join(', ') : 'none of them') + '; ' + (noticed.ram ? 'Karim\'s unannounced raise LEAKED' : 'never Karim\'s unannounced raise') + (visitedLibrary ? ', and he went to the library afterwards' : '; the library\'s pipe ' + (pipeLeak ? 'LEAKED' : 'stayed unknown to him (he didn\'t go there)')) + '. ' + exps.length + ' perceived experiences, ' + violations.length + ' violation(s) of the boundary. ' + world.noticedByHim + ' of ' + world.changes + ' world changes reached him directly. The deliberate leak was ' + (caught ? 'caught' : 'NOT caught') + (clean ? ', and the record was clean once it was removed.' : '.'),
      limits: ['The rule is about access (where, when, awake, attention), not about what perceiving is like: it shows the record respects the boundary, nothing more.', 'Only LIFE\'s path is guarded; what people tell him in conversations is a separate channel (reported), not checked here.', 'States are perceived at scene times (every 30 minutes or so), not at the exact minute they change.']
    };
  } finally { life.close(); }
}
