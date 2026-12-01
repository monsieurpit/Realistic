#!/usr/bin/env node
/* Part IX: run the preregistered experiments (docs/research/PART-IX-PREREGISTRATION.md). Refuses unless PAT_PART_IX=1.
   Default plan: 11 configurations × 5 seeds × 21 days (about 1,155 life-days: several nights at low priority).
     caffeinate -i nice -n 19 env PAT_PART_IX=1 node scripts/felix-part-ix.mjs [days] [seeds]
   Writes rows as they finish (resumable) to ~/Documents/Projects/PatIntelligence.nosync/part-ix/rows.jsonl */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const { runPartIX, IX_CONFIGS } = await import(path.join(ROOT, 'pat-intelligence', 'personas', 'human', 'cognition', 'core', 'part-ix.ts'));
const days = Number(process.argv[2] || 21), nSeeds = Number(process.argv[3] || 5); const OUT = path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync', 'part-ix'); fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, 'rows.jsonl'); const done = new Set(fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return r.config + '|' + r.seed + '|' + r.days; }) : []);
const seeds = Array.from({ length: nSeeds }, (_, i) => 'ix' + (i + 1));
for (const cfg of IX_CONFIGS) for (const seed of seeds) { if (done.has(cfg.name + '|' + seed + '|' + days)) continue; const rows = await runPartIX({ days, seeds: [seed], configs: [cfg] }); fs.appendFileSync(file, JSON.stringify({ ...rows[0], finished: new Date().toISOString() }) + '\n'); console.log(cfg.name, seed, 'done'); }
console.log('All rows in ' + file);
