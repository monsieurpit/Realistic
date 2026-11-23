/* Runs the experiments on Félix's cognitive core (personas/human/cognition/core/experiments.ts) on fresh copies of his
   starting self, and writes the results with the code version they ran on:
     docs/research/results/latest.json   (every number)
     docs/research/results/latest.md     (readable summary)
   Never touches his real state.   node pat-intelligence/scripts/felix-experiments.ts */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { runAll } from '../personas/human/cognition/core/experiments.ts';
import { experimentH, experimentI, experimentG, experimentB } from '../personas/human/cognition/core/evaluation.ts';

const OUT = path.join(import.meta.dirname, '..', '..', 'docs', 'research', 'results');
let commit = 'unknown'; try { commit = execSync('git rev-parse --short HEAD', { cwd: import.meta.dirname }).toString().trim(); } catch { /* not a checkout */ }
const t0 = Date.now(); const results = [...(await runAll()), await experimentB(), await experimentG(), await experimentH(), await experimentI()];
const meta = { ranAt: new Date().toISOString(), commit, node: process.version, ms: Date.now() - t0, coreMode: 'per experiment' };
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify({ meta, results }, null, 2) + '\n');
const md = ['# Félix: experiment results', '', 'Ran ' + meta.ranAt + ' on commit `' + commit + '` (' + meta.node + ', ' + meta.ms + ' ms). Reproducible: fresh seed self, fixed times, no model. Numbers in `latest.json`.', '',
  ...results.flatMap((r) => ['## ' + r.id + '. ' + r.question, '', '**Setup:** ' + r.setup, '', '**Result:** ' + (r.supports ? 'supported. ' : 'not supported. ') + r.reading, '', '**What this does not show:**', ...r.limits.map((l) => '- ' + l), ''])];
fs.writeFileSync(path.join(OUT, 'latest.md'), md.join('\n'));
// (every run is kept: results over time, per commit)
fs.appendFileSync(path.join(OUT, 'history.jsonl'), JSON.stringify({ ...meta, results: Object.fromEntries(results.map((r) => [r.id, r.supports])) }) + '\n');
for (const r of results) console.log(r.id + ' ' + (r.supports ? 'supported' : 'NOT supported') + ': ' + r.reading);
