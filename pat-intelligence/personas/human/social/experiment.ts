/* Experiment K (Félix plan 5.8): do consequences change later behaviour, not just dialogue? Two copies of the same Félix,
   the same week, the same promise to Jay ("Rocket League with Jay, Thursday at 6:30"; 4.6.0 beta 7: it was 8, but once lateness became its own outcome he'd show up at 9:15 after the 6-to-9 shift, late but there, so the manipulation no longer broke anything: at 6:30, the shift makes it impossible). The only difference: in one he keeps
   it, in the other he doesn't (settled through the same consequence path LIFE uses). Then the next 14 days are lived
   by the rules, and measured:
     Jay      his trust in Félix, and how often he says yes when Félix asks (his own decisions, 28 fixed evenings)
     Félix    how often he chooses to be with Jay (he wants to make it up), and whether he remembers letting him down
   No model; the world's dice, so both copies face the same chances. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from '../life/engine.ts';
import type { Result } from '../cognition/core/experiments.ts';

async function branch(keep: boolean): Promise<{ trust: number; chance: number; yes: number; asked: number; withJay: number; owed: number; choices: number; remembers: boolean; status: string; guilt: number }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-k-')); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir);
  const life = new Life(dir, { feelings, store, chat: () => { throw new Error('no model'); }, weather: () => null });
  try {
    const runTo = async (iso: string): Promise<void> => { let t = Date.parse(life.state.lastSceneAt || iso); const end = Date.parse(iso); while (t < end) { t = Math.min(end, t + 12 * 3600e3); await life.run(new Date(t), false); } };
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    await runTo('2026-11-24T15:00:00Z');
    const c = life.commitments.add({ id: 'task:exp-k-rl', kind: 'promise', text: 'Rocket League with Jay, Thursday at 6:30', to: 'person:jay', activity: 'rocket_league', date: '2026-11-26', minute: 18 * 60 + 30, source: 'experiment', createdAt: '2026-11-24T15:00:00Z' }, new Date('2026-11-24T15:00:00Z'));
    // the manipulated cause, in one copy only: Tuesday evening Karim asks him to cover a shift Thursday 6–9 pm, and he can't
    // say no to his boss (an obligation). What follows (at work at 8, the promise broken, the consequences) is LIFE's own doing
    /* (beta 16: Karim now asks Thursday afternoon, the same day: asked Tuesday, Félix may notice the clash ahead and cancel on Jay instead, which is its own path, tested in felix-part6; this experiment is about a promise broken) */
    await runTo('2026-11-26T21:00:00Z');
    if (!keep) life.commitments.add({ id: 'task:exp-k-shift', kind: 'obligation', text: 'Cover a shift for Karim, Thursday 6 to 9', to: 'person:karim', activity: 'shift', date: '2026-11-26', minute: 18 * 60, durationMin: 180, source: 'experiment', createdAt: '2026-11-26T21:00:00Z' }, new Date('2026-11-26T21:00:00Z'));
    await runTo('2026-11-27T04:00:00Z'); // (11 pm: the window has passed)
    const status = life.commitments.get(c.id)!.status; const guilt = feelings.state.emotions.guilt;
    const from = '2026-11-27T05:00:00Z'; await runTo('2026-12-11T05:00:00Z');
    let yes = 0, asked = 0; for (let d = 0; d < 14; d++) for (let h = 16; h <= 22; h++) { const at = new Date(Date.parse('2026-11-27T05:00:00Z') + d * 864e5 + (h - 0) * 3600e3); const a = life.npcs.chars.jayAnswers(at); if (!/can't/.test(a.why)) { asked++; if (a.yes) yes++; } } // (every evening hour for 14 days, when he's free)
    const j = life.npcs.chars.s.jay; const chance = Math.round(Math.min(1, 0.2 + j.mood * 0.3 + j.closeness * 0.15 + j.trust * 0.35) * 100) / 100; // (Jay's own rule, today)
    const acts = life.db.events(from, '2026-12-11T05:00:00Z', 20000).filter((e) => e.kind === 'activity' && e.data && e.data.activity);
    // (his CHOICE to be with Jay: what he went for, including when Jay said no. Counting only the times they ended up together mixed in Jay's own decisions, which the broken promise lowers: a measurement fix in 4.6.0 beta 6)
    const withJay = life.db.actions(5000).filter((x) => x.at >= from && x.at < '2026-12-11T05:00:00Z' && (['rocket_league', 'hang_jay'].includes(x.chosen) || /^Jay said no/.test(x.note || ''))).filter((x, i, xs) => i === 0 || xs[i - 1].chosen !== x.chosen || /^Jay said no/.test(x.note || '')).length;
    /* (beta 16) the make-it-up drive itself: choices to be with Jay whose reasons include owing him. The raw count of choices with Jay now also moves with learned values (playing Thursday makes playing again worth more), which a kept promise feeds: both are real, so the drive is measured where it acts */
    const owed = life.db.actions(5000).filter((x) => x.at >= from && x.at < '2026-12-11T05:00:00Z' && ['rocket_league', 'hang_jay'].includes(x.chosen) && (x.options.find((o) => o.id === x.chosen)?.why || []).some((w) => /owes jay/.test(w))).filter((x, i, xs) => i === 0 || xs[i - 1].chosen !== x.chosen).length;
    const remembers = store.view(null).some((m) => m.status === 'active' && /Jay was counting on me|Rocket League with Jay/i.test(m.summary) && m.tags.includes('broken'));
    return { trust: life.npcs.chars.s.jay.trust, chance, yes, asked, withJay, owed, choices: acts.length, remembers, status, guilt: Math.round(guilt * 100) / 100 };
  } finally { life.close(); }
}

export async function experimentK(): Promise<Result> {
  const kept = await branch(true), broken = await branch(false);
  const supports = kept.status === 'kept' && broken.status === 'broken' && broken.trust < kept.trust && broken.chance < kept.chance && broken.yes <= kept.yes && broken.remembers && !kept.remembers && broken.owed > 0 && kept.owed === 0;
  return {
    id: 'K', question: 'Do the consequences of keeping or breaking a commitment change what happens later (other people\'s decisions, his own choices), not just what he says?',
    setup: 'Two copies of the same Félix and the same week. Tuesday he promises Jay Rocket League Thursday at 6:30. In one copy only, Karim asks him Thursday afternoon to cover a shift Thursday 6 to 9 pm (the one manipulation: an obligation that clashes); everything after is LIFE\'s own rules. Then 14 days by the rules; Jay\'s answers asked every evening hour (4 pm to 10 pm) for 14 days in both copies (the same dice).',
    data: { kept, broken },
    supports,
    reading: 'Jay\'s trust: ' + kept.trust + ' when Félix kept his word, ' + broken.trust + ' when he didn\'t. Jay said yes ' + kept.yes + '/' + kept.asked + ' vs ' + broken.yes + '/' + broken.asked + ' times he was free (his chance of yes now: ' + kept.chance + ' vs ' + broken.chance + '). Félix chose to be with Jay ' + kept.withJay + ' vs ' + broken.withJay + ' times (of ' + kept.choices + ' / ' + broken.choices + ' choices), ' + broken.owed + ' of them (vs ' + kept.owed + ') because he owed Jay one; ' + (broken.remembers ? 'he remembers letting Jay down' : 'he does NOT remember letting Jay down') + ' (guilt right after: ' + kept.guilt + ' vs ' + broken.guilt + ').',
    limits: ['The cause is manipulated (an extra shift that clashes), so this shows what follows from a broken promise, not how he weighs one against the other.', 'Jay is a rule-based character: his trust changes his decisions by a fixed rule, measured here, not a mind that forgives on its own.', 'One promise, one friend, 14 days: an existence proof of the mechanism, not a measure of its size in general.']
  };
}
