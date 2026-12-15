/* Builds the per-subject training datasets (one LoRA adapter each, docs/PAT-INTELLIGENCE.md §27):
     node pat-intelligence/Training/build-datasets.ts [pitcode] [patos] [swe] [general] [studio]   (no names: all of them)
   Each one goes to PAT_HOME/train/datasets/<subject>-<date>-<hash8>/: train / valid / test .jsonl (mlx_lm's chat format),
   their .meta.jsonl, and manifest.json (counts, families, sha256, what was removed and why, the PatOS and PitCode commits).
   Nothing here trains, downloads or changes Pat: it reads PatOS's and PitCode's sources and writes those folders.
   The `studio` dataset is the nightly PatCode runs: the nightly test's own tasks (see datasets/studio.ts). */
import fs from 'node:fs';
import path from 'node:path';
import { finalize, OUTROOT } from './datasets/common.ts';

const SUBJECTS: Record<string, { load: () => Promise<any>; notes: Record<string, unknown>; maxTokens?: number }> = {
  pitcode: { load: () => import('./datasets/pitcode.ts'), notes: { adapter: 'pitcode', judge: 'PitCode checker, tests and runs (release/pitcode-cli.js)' } },
  patos: { load: () => import('./datasets/patos.ts'), notes: { adapter: 'patos', rule: 'answers come from the FACTS in the prompt; Félix, roadmaps and internals left out' }, maxTokens: 2816 },
  swe: { load: () => import('./datasets/swe.ts'), notes: { adapter: 'swe', source: 'PatOS js/** and pat-intelligence/** (no Félix, tests or evals)' } },
  general: { load: () => import('./datasets/general.ts'), notes: { adapter: 'general', caution: 'a general adapter made v2 robotic (§27): ship only if it beats v1 on every bench category' } },
  studio: { load: () => import('./datasets/studio.ts'), notes: { adapter: 'pitcode (optional extra)', contaminates: 'eval/patcode-nightly.ts: these are its own tasks; judge with a held-out PitCode test instead' }, maxTokens: 8192 },
};

const want = process.argv.slice(2).filter((a) => SUBJECTS[a]); const names = want.length ? want : Object.keys(SUBJECTS);
const summary: Record<string, unknown> = {};
for (const name of names) {
  const t = Date.now(); const mod = await SUBJECTS[name].load(); const r = mod.build();
  const m = finalize(name, r.examples, { ...SUBJECTS[name].notes, stats: r.stats, report: r.report }, SUBJECTS[name].maxTokens);
  summary[name] = { id: m.id, total: m.total, train: m.split.train.examples, valid: m.split.valid.examples, test: m.split.test.examples, removed: m.removed, seconds: Math.round((Date.now() - t) / 1000) };
  console.log(name + ': ' + m.total + ' examples → ' + path.join(OUTROOT, m.id));
}
const latest = path.join(OUTROOT, 'latest.json'); const before = fs.existsSync(latest) ? JSON.parse(fs.readFileSync(latest, 'utf8')) : {};
fs.writeFileSync(latest, JSON.stringify({ ...before, built: new Date().toISOString(), ...summary }, null, 1));
console.log(JSON.stringify(summary, null, 1));
