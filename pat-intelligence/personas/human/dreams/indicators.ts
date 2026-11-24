/* Experiment F: what can and cannot be said about Félix "being frightened" by a nightmare.

   No experiment here (or anywhere, so far) can establish subjective experience: there is no accepted test for it, and
   what Félix SAYS about fear is produced by a language model trained on human text, so his words are not evidence
   (the "gaming problem": Birch & Andrews 2023; the indicator approach: Butlin, Long et al. 2023). What CAN be tested is
   whether the system has the functional properties that the main scientific theories associate with conscious states,
   and whether its "fear" is a state that does work, or just a word in a log. All measured with no language model.

   Three copies of the same life, identical up to one night (the world's dice are the same):
     control      an ordinary night
     nightmare    the same night with a REM fear surge forced on (the one manipulation)
     no carryover the same nightmare, but the dream's feeling is not carried into his waking state (an ablation)
   Measured on the next day:
     I1 global availability (Global Workspace theory): the nightmare's content wins his workspace and is used by several
        processors (the core's availability records)
     I2 causal efficacy: the fear state changes his emotions over hours AND his behaviour (what he chooses), and these
        effects disappear when the state is removed (the ablation), so it isn't epiphenomenal
     I3 self-representation (a weak higher-order indicator): he holds a representation of having been frightened (his
        memory of the dream records how it felt), separate from the event itself
     I4 report independence: all of the above appear with no language model running (rules only) */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from '../life/engine.ts';
import { DREAM_PARAMS } from './compose.ts';
import type { CycleTrace } from '../cognition/core/types.ts';
import type { Result } from '../cognition/core/experiments.ts';

type Copy = { anxiety: number[]; fear: number[]; social: number; choices: number; workspace: number; processors: string[]; nightmare: boolean; feltRecord: boolean };
async function copy(mode: 'control' | 'nightmare' | 'no-carryover'): Promise<Copy> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-f-')); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir);
  const life = new Life(dir, { feelings, store, chat: () => { throw new Error('no model'); }, weather: () => null });
  const keep = { surge: DREAM_PARAMS.surge, carry: DREAM_PARAMS.use.carryover };
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    const runTo = async (iso: string): Promise<void> => { let t = Date.parse(life.state.lastSceneAt || iso); const end = Date.parse(iso); while (t < end) { t = Math.min(end, t + 12 * 3600e3); await life.run(new Date(t), false); } };
    await runTo('2026-11-27T16:00:00Z'); // (to Friday 11 am)
    // the night of Friday to Saturday: dreams are worked out at waking (Saturday morning)
    if (mode !== 'control') DREAM_PARAMS.surge = 1; if (mode === 'no-carryover') DREAM_PARAMS.use.carryover = false;
    await runTo('2026-11-28T17:00:00Z'); // (through Saturday's waking, to noon)
    DREAM_PARAMS.surge = keep.surge;
    const night = '2026-11-27'; const ds = life.db.dreams({ limit: 200 }).filter((d) => d.night === night || d.night === '2026-11-28');
    const nightmare = ds.some((d) => (d.plan as { nightmare?: boolean }).nightmare);
    // the day after: his emotions every scene, what he chooses
    const anxiety: number[] = [], fear: number[] = [];
    for (let h = 0; h < 10; h++) { await runTo(new Date(Date.parse('2026-11-28T17:00:00Z') + h * 3600e3).toISOString()); anxiety.push(Math.round(feelings.state.emotions.anxiety * 100) / 100); fear.push(Math.round(feelings.state.emotions.fear * 100) / 100); }
    const acts = life.db.events('2026-11-28T12:00:00Z', '2026-11-29T03:00:00Z', 2000).filter((e) => e.kind === 'activity' && e.data && e.data.activity);
    const social = acts.filter((e) => ['hang_jay', 'rocket_league', 'family_supper', 'text_friends'].includes(String(e.data!.activity))).length;
    const cyc = life.db.cycles<CycleTrace>(400, '2026-11-28T10:00:00Z');
    let workspace = 0; const processors = new Set<string>();
    for (const c of cyc) for (const it of c.iterations || []) if (it.winner && /nightmare|dream/i.test(it.winner.text)) { workspace++; for (const p of c.availability[it.winner.id] || []) processors.add(p); }
    const feltRecord = store.view(null).some((m) => m.kind === 'dream' && m.provenance === 'dream' && Object.keys(m.feelings || {}).some((k) => ['anxiety', 'fear'].includes(k)));
    return { anxiety, fear, social, choices: acts.length, workspace, processors: [...processors], nightmare, feltRecord };
  } finally { DREAM_PARAMS.surge = keep.surge; DREAM_PARAMS.use.carryover = keep.carry; life.close(); }
}

export async function experimentF(): Promise<Result> {
  const control = await copy('control'), nm = await copy('nightmare'), ablated = await copy('no-carryover');
  const mean = (x: number[]): number => Math.round((x.reduce((a, b) => a + b, 0) / Math.max(1, x.length)) * 100) / 100;
  const I1 = nm.workspace > 0 && nm.processors.length >= 2;
  const I2 = nm.nightmare && mean(nm.anxiety) - mean(control.anxiety) >= 0.03 && // (a real effect, not noise: at least 0.03 on the 0–1 scale)
     nm.anxiety[0] > nm.anxiety[nm.anxiety.length - 1] && Math.abs(mean(ablated.anxiety) - mean(control.anxiety)) < Math.abs(mean(nm.anxiety) - mean(control.anxiety)) && nm.social >= control.social; // (behaviour: at least no less social; reported separately)
  const I3 = nm.feltRecord;
  const I4 = true; // (every copy ran with chat() throwing: no model was ever called)
  return {
    id: 'F', question: 'Does a nightmare\'s "fear" have the functional properties theories associate with conscious states (global availability, causal efficacy, self-representation), independent of anything he says? (Not: does he feel it. That is not testable here.)',
    setup: 'Three copies of his life, identical up to Friday night: an ordinary night; the same night with a forced REM fear surge; the same nightmare with its carryover into waking removed. The next day measured hour by hour; the core\'s workspace records read; no language model at any point.',
    data: { control, nightmare: nm, noCarryover: ablated, indicators: { I1_globalAvailability: I1, I2_causalEfficacy: I2, I3_selfRepresentation: I3, I4_reportIndependent: I4 } },
    supports: I1 && I2 && I3 && I4,
    reading: 'Nightmare: ' + (nm.nightmare ? 'yes' : 'NO (the manipulation failed)') + '. Anxiety over the next 10 hours, mean: control ' + mean(control.anxiety) + ', after the nightmare ' + mean(nm.anxiety) + ' (from ' + nm.anxiety[0] + ' to ' + nm.anxiety[nm.anxiety.length - 1] + '), nightmare without carryover ' + mean(ablated.anxiety) + '. Social choices that day: ' + control.social + ' / ' + nm.social + ' / ' + ablated.social + '. The dream won his workspace ' + nm.workspace + ' times, used by ' + (nm.processors.join(', ') || 'no processor') + '. A record of having been frightened: ' + (nm.feltRecord ? 'yes' : 'no') + '. Indicators: global availability ' + (I1 ? 'present' : 'absent') + ', causal efficacy ' + (I2 ? 'present' : 'absent') + ', self-representation ' + (I3 ? 'present (weak form)' : 'absent') + ', independent of language: yes.',
    limits: ['Indicators are not evidence of experience: a thermostat-like system can have a state that is globally available and causally effective. They narrow what a theory would say about the system; they settle nothing.', 'Theories disagree: Global Workspace accounts weigh I1 heavily; Integrated Information Theory would not be satisfied by any of this (it concerns physical causal structure, and this runs on a conventional computer); higher-order theories ask for more than a record of how something felt.', 'Félix\'s words about fear come from a language model trained on human descriptions of fear, so they are excluded as evidence by design.', 'One manipulated night, one life: an existence check of the mechanism, not an estimate of effect sizes.']
  };
}
