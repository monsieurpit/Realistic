/* Part IX, prepared, not run (PatOS 4.6.0 beta 21; docs/research/PART-IX-PREREGISTRATION.md).

   The harness for the experiments on the indicator properties (docs/research/FELIX-CONSCIOUSNESS-EVIDENCE.md): the same
   lives, several seeds, under each configuration, measured ONLY from his records (workspace traces, percepts, deeds, the
   stream, his body), never from anything his model writes.

     configurations   full · baseline random · baseline scripted (roadmap §90) · core off · feedforward (no recurrence) ·
                      local (no broadcast) · without the attention schema · without percept expectations · without the
                      forward model · without the scene gist · without hearing and smell
     measures         behaviour's variety (entropy), off-task rate and caught drifts, metacognitive sensitivity (degraded
                      percepts when unsure vs sure), surprise reaching awareness, time spent starving, workspace (cycles,
                      faded near-threshold contents, winners by provenance), negative feelings (welfare)

   It refuses to run unless PAT_PART_IX=1: Patrick decides when Part IX starts, after the predictions are written down
   (preregistration). Running it is CPU-heavy (each life-day at full fidelity ~1–2 min): the default plan is in the
   preregistration document. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Life } from '../../life/engine.ts'; import { FeelingsStore } from '../../emotion/state.ts'; import { MemoryStore } from '../../memory/store.ts';
import { setDiceSalt } from './dice.ts';
import type { CoreMode } from './types.ts';

export interface IXConfig { name: string; coreMode?: CoreMode; baseline?: 'random' | 'scripted'; ablate?: string[] }
export const IX_CONFIGS: IXConfig[] = [
  { name: 'full' }, { name: 'baseline: random', baseline: 'random' }, { name: 'baseline: scripted', baseline: 'scripted' }, { name: 'core off', coreMode: 'off' }, { name: 'feedforward', coreMode: 'feedforward' }, { name: 'local (no broadcast)', coreMode: 'local' },
  { name: '− attention schema', ablate: ['attn'] }, { name: '− percept expectations', ablate: ['expect'] }, { name: '− forward model', ablate: ['fwd'] }, { name: '− scene gist', ablate: ['scene'] }, { name: '− hearing and smell', ablate: ['senses'] }
];

/** one life under one configuration: its measures, from the records only */
export async function ixLife(cfg: IXConfig, days: number, seed: string, start = '2026-12-01T05:00:00Z'): Promise<Record<string, number>> {
  if (process.env.PAT_PART_IX !== '1') throw new Error('Part IX is not started: set PAT_PART_IX=1 only after the preregistration is written (docs/research/PART-IX-PREREGISTRATION.md)');
  setDiceSalt(seed); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ix-')); const feelings = new FeelingsStore(dir);
  const life = new Life(dir, { feelings, store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules', coreMode: cfg.coreMode, baseline: cfg.baseline, ablate: cfg.ablate } as never);
  try {
    life.state.lastSceneAt = start; life.state.updatedAt = start; let t = Date.parse(start); const end = t + days * 864e5; let neg = 0, n = 0, starving = 0;
    while (t < end) { t += 3 * 3600e3; await life.run(new Date(t), false); const e = feelings.state.emotions as unknown as Record<string, number>; neg += ['anxiety', 'sadness', 'loneliness', 'irritation', 'guilt', 'frustration'].reduce((a, k) => a + (e[k] || 0), 0); n++; if (life.state.needs.hunger < 0.15) starving++; }
    const evs = life.db.events(start, new Date(end).toISOString(), 500000); const acts = evs.filter((e) => e.kind === 'activity').map((e) => e.activity || ''); const cnt: Record<string, number> = {}; for (const a of acts) cnt[a] = (cnt[a] || 0) + 1;
    const H = -Object.values(cnt).reduce((a, c) => { const p = c / acts.length; return a + p * Math.log2(p); }, 0);
    const st = evs.filter((e) => e.kind === 'stream'); const cyc = life.db.cycles<{ flags?: string[]; iterations: Array<{ winner: { text: string; provenance: string } | null }> }>(50000);
    const wins = cyc.flatMap((c) => c.iterations.map((i) => i.winner)).filter((w): w is { text: string; provenance: string } => !!w); const P = life.state.perc || { n: 0, degraded: 0, unsure: 0, both: 0 };
    return { days, activities: acts.length, entropy: Math.round(H * 1000) / 1000, offTask: st.length ? Math.round(st.filter((e) => !(e.data as { onTask?: boolean })?.onTask).length / st.length * 1000) / 1000 : 0, caught: st.filter((e) => (e.data as { caught?: boolean })?.caught).length,
      metaSensitivity: P.unsure && P.n - P.unsure ? Math.round((P.both / P.unsure - (P.degraded - P.both) / (P.n - P.unsure)) * 1000) / 1000 : 0, cycles: cyc.length, faded: cyc.filter((c) => (c.flags || []).includes('faded')).length, winsObserved: wins.filter((w) => w.provenance === 'observed').length, winsRecalled: wins.filter((w) => w.provenance === 'recalled').length,
      senseWins: wins.filter((w) => /^\((sound|smell)\)/.test(w.text)).length, sceneWins: wins.filter((w) => /^\(scene\)/.test(w.text)).length, starvingShare: Math.round(starving / Math.max(1, n) * 1000) / 1000, negMean: Math.round(neg / Math.max(1, n) * 1000) / 1000 };
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); setDiceSalt(''); }
}
/** the whole design: each configuration × seeds; returns rows (the analysis is in the preregistration) */
export async function runPartIX(o: { days: number; seeds: string[]; configs?: IXConfig[]; onRow?: (r: Record<string, unknown>) => void }): Promise<Array<Record<string, unknown>>> {
  const rows: Array<Record<string, unknown>> = []; for (const cfg of o.configs || IX_CONFIGS) for (const seed of o.seeds) { const m = await ixLife(cfg, o.days, seed); const r = { config: cfg.name, seed, ...m }; rows.push(r); if (o.onRow) o.onRow(r); } return rows;
}
