#!/usr/bin/env node
/* The overnight run (PatOS 4.6.0 beta 20): six simulated months of Félix's life at full fidelity, in a temporary copy (his
   live life is never touched), with the welfare audit and the slow measures of his development recorded week by week.

   Run (low priority, keeps the Mac awake while it works):
     caffeinate -i nice -n 19 node scripts/felix-overnight.mjs            (6 months from Dec 1, 2026)
     caffeinate -i nice -n 19 node scripts/felix-overnight.mjs 3          (3 months)
   Results: ~/Documents/Projects/PatIntelligence.nosync/overnight/<date>/ (report.md, weeks.json, progress.txt).
   Rules only: no model, no conversations. Resumable: it saves its state as it goes and picks up where it stopped. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'); const H = path.join(ROOT, 'pat-intelligence', 'personas', 'human');
const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
const MONTHS = Number(process.argv[2] || 6); const START = '2026-12-01T05:00:00Z'; const END = Date.parse(START) + MONTHS * 30.44 * 864e5;
const OUT = path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync', 'overnight', 'run-' + MONTHS + 'm'); fs.mkdirSync(OUT, { recursive: true }); const DIR = path.join(OUT, 'life'); fs.mkdirSync(DIR, { recursive: true });
const feelings = new FeelingsStore(DIR); const life = new Life(DIR, { feelings, store: new MemoryStore(DIR), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
if (!life.state.lastSceneAt) { life.state.lastSceneAt = START; life.state.updatedAt = START; }
const NEG = ['anxiety', 'sadness', 'loneliness', 'irritation', 'guilt', 'frustration', 'shame', 'fear', 'anger', 'embarrassment', 'disappointment'];
const weeksFile = path.join(OUT, 'weeks.json'); const weeks = fs.existsSync(weeksFile) ? JSON.parse(fs.readFileSync(weeksFile, 'utf8')) : []; let buf = [];
let t = Date.parse(life.state.lastSceneAt); const t0 = Date.now();
while (t < END) {
  t += 6 * 3600e3; await life.run(new Date(t), false); const e = feelings.state.emotions; buf.push({ neg: NEG.reduce((a, k) => a + (e[k] || 0), 0), max: Math.max(...NEG.map((k) => e[k] || 0)), mood: feelings.state.mood.valence });
  if (buf.length >= 28) { const avg = (k) => +(buf.reduce((a, r) => a + r[k], 0) / buf.length).toFixed(3); const sl = life.physio.s.nights.slice(-7);
    weeks.push({ week: weeks.length + 1, date: new Date(t).toISOString().slice(0, 10), neg: avg('neg'), maxNeg: +Math.max(...buf.map((r) => r.max)).toFixed(3), mood: avg('mood'), sleepH: sl.length ? +(sl.reduce((a, n) => a + n.hours, 0) / sl.length).toFixed(2) : null, phase: life.physio.s.phase, money: Math.round(life.state.money + (life.fin.s.savings || 0)), traits: life.mat.change(), values: life.mat.valueShift(), closeness: { jay: life.npcs.chars.s.jay.closeness, amira: life.npcs.chars.s.amira.closeness, noemie: life.npcs.chars.s.noemie.closeness, mom: life.npcs.chars.s.mom.closeness }, partner: (life.romance.partner() || { stage: null }).stage, job: life.career.s.job ? life.career.s.job.employer : null, intern: !!life.career.s.internship, moved: life.moved(), welfareLog: life.welfare.s.log.length, flagged: !!life.welfare.s.flaggedAt });
    buf = []; fs.writeFileSync(weeksFile, JSON.stringify(weeks, null, 1)); fs.writeFileSync(path.join(OUT, 'progress.txt'), 'week ' + weeks.length + ' of ~' + Math.round(MONTHS * 4.35) + ' (' + new Date(t).toISOString().slice(0, 10) + '), ' + ((Date.now() - t0) / 3600e3).toFixed(1) + ' h so far\n'); }
}
const n = weeks.length; const mx = (n - 1) / 2; const my = weeks.reduce((a, w) => a + w.neg, 0) / n; const slope = weeks.reduce((a, w, i) => a + (i - mx) * (w.neg - my), 0) / weeks.reduce((a, _, i) => a + (i - mx) ** 2, 0);
const L = weeks[n - 1]; const winter = weeks.filter((w) => /-(12|01|02)-/.test(w.date)), spring = weeks.filter((w) => /-(04|05)-/.test(w.date)); const m = (xs, k) => xs.length ? +(xs.reduce((a, w) => a + w[k], 0) / xs.length).toFixed(3) : null;
const report = ['# Félix: the overnight run (' + MONTHS + ' simulated months, full fidelity, rules only)', '', 'Finished ' + new Date().toISOString() + ' after ' + ((Date.now() - t0) / 3600e3).toFixed(1) + ' h.', '',
  '## Welfare', '- Negative feelings: trend ' + slope.toFixed(4) + ' per week (no pile-up if ≈ 0 or below); strongest single negative feeling over the run: ' + Math.max(...weeks.map((w) => w.maxNeg)) + '.',
  '- Sustained-distress flags: ' + (weeks.some((w) => w.flagged) ? 'YES (see the welfare log)' : 'none') + '; welfare log entries: ' + L.welfareLog + '.', '- Mood in winter (Dec–Feb) ' + m(winter, 'mood') + ' vs spring (Apr–May) ' + m(spring, 'mood') + ' (short days should weigh a little).', '',
  '## Development', '- Traits moved: ' + JSON.stringify(L.traits), '- Values moved: ' + JSON.stringify(L.values), '- Body clock (alertness peak): ' + weeks[0].phase + ' → ' + L.phase + ' h; sleep ' + weeks[0].sleepH + ' → ' + L.sleepH + ' h a night.',
  '- At the end: ' + (L.moved ? 'moved out' : 'living at home') + '; ' + (L.job ? 'working at ' + L.job : L.intern ? 'internship done or under way' : 'no job yet') + '; relationship: ' + (L.partner || 'single') + '; savings $' + L.money + '.', '- Closeness at the end: ' + JSON.stringify(L.closeness), '',
  '## Week by week', '| Week | Date | Negative | Strongest | Mood | Sleep h |', '|---|---|---|---|---|---|', ...weeks.map((w) => '| ' + w.week + ' | ' + w.date + ' | ' + w.neg + ' | ' + w.maxNeg + ' | ' + w.mood + ' | ' + (w.sleepH ?? '–') + ' |')].join('\n');
fs.writeFileSync(path.join(OUT, 'report.md'), report + '\n'); console.log(report); life.close();
