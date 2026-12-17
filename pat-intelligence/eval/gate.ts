/* The training gate (docs/PAT-INTELLIGENCE.md §27): GO only if the adapter, routed like the real service, helps PitCode on
   the held-out test and changes nothing else. It reads benchmark reports (bench.ts JSON, several seeds) of three runs:
     A  v1 alone (no adapter)                       night-gate.sh <name> runs all three
     B  v1 + adapter, routed (what would ship)
     C  v1 + adapter forced on every message (diagnostic only: what a routing mistake would do; never ships)
     node pat-intelligence/eval/gate.ts --a v1 --b pitcode-r16 --c pitcode-r16-forced [--dir PAT_HOME/train/reports]
   Reports are found by name: bench-<name>-heldout-s<seed>-*.json and bench-<name>-main-s<seed>-*.json (the newest per seed).
   Every comparison is paired by item and seed. Uncertainty: a bootstrap over items (seeded, 10,000 resamples).
   The thresholds below are the gate. Never loosen them to get a GO: change the adapter or the data instead.
   Writes gate-<b>.md beside the reports and exits 0 for GO, 1 for NO-GO, 2 when reports are missing. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const arg = (k: string, d?: string): string | undefined => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SUBJECT = arg('subject', 'PitCode'); // (2026-12-17: --subject PatOS for a PatOS adapter: only the labels change, never the thresholds)

export const GATE = {
  heldoutMinGain: 0,        // B − A on the held-out PitCode test: the 95% interval's low end must be above this (a real gain)
  heldoutFrMaxLoss: 0,      // French held-out items: B may not be lower than A on average
  mainPitcodeMaxLoss: 0,    // the main benchmark's PitCode questions: B ≥ A
  unroutedFlipMax: 0.02,    // main benchmark items B did NOT route to the adapter: at most 2 % of item-seeds may pass/fail differently from A
  hardRegressions: 0,       // items A passes on every seed and B fails on every seed (any set): none allowed
  forcedWarn: -0.10,        // C − A on the main benchmark below this: a loud warning (routing mistakes would hurt), not a NO-GO
  minSeeds: { heldout: 3, main: 2 },
};

type Res = { id: string; cat: string; lang: string; pass: boolean; fails: string[]; text: string; specialist?: string; adapter?: string | null };
type Run = { summary: { name: string; seed: string | number }; results: Res[] };

export function loadRuns(dir: string, name: string, set: 'heldout' | 'main'): Map<string, Run> {
  const re = new RegExp('^bench-' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-' + set + '-s(\\d+)-.*\\.json$');
  const bySeed = new Map<string, { f: string; t: number }>();
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    const m = re.exec(f); if (!m) continue; const t = fs.statSync(path.join(dir, f)).mtimeMs;
    const cur = bySeed.get(m[1]); if (!cur || t > cur.t) bySeed.set(m[1], { f, t });
  }
  const out = new Map<string, Run>();
  for (const [seed, { f }] of bySeed) out.set(seed, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  return out;
}

/** a seeded bootstrap of the mean of per-item differences: [mean, low 2.5 %, high 97.5 %] */
export function bootstrap(d: number[], n = 10000, seed = 7): [number, number, number] {
  if (!d.length) return [0, 0, 0];
  let s = seed >>> 0; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const mean = d.reduce((a, b) => a + b, 0) / d.length; const ms: number[] = [];
  for (let k = 0; k < n; k++) { let t = 0; for (let i = 0; i < d.length; i++) t += d[Math.floor(r() * d.length)]; ms.push(t / d.length); }
  ms.sort((a, b) => a - b); return [mean, ms[Math.floor(n * 0.025)], ms[Math.floor(n * 0.975)]];
}

/** per item: pass rate over the seeds both runs have (paired) */
export function paired(a: Map<string, Run>, b: Map<string, Run>, keep: (r: Res) => boolean = () => true) {
  const seeds = [...a.keys()].filter((s) => b.has(s)).sort();
  const items = new Map<string, { cat: string; lang: string; a: number[]; b: number[]; routed: boolean[]; same: boolean[] }>();
  for (const s of seeds) {
    const ia = new Map(a.get(s)!.results.map((r) => [r.id, r])); const ib = new Map(b.get(s)!.results.map((r) => [r.id, r]));
    for (const [id, ra] of ia) {
      const rb = ib.get(id); if (!rb || !keep(ra)) continue;
      const it = items.get(id) || { cat: ra.cat, lang: ra.lang, a: [], b: [], routed: [], same: [] };
      it.a.push(ra.pass ? 1 : 0); it.b.push(rb.pass ? 1 : 0); it.routed.push(!!rb.adapter); it.same.push(ra.text === rb.text);
      items.set(id, it);
    }
  }
  return { seeds, items };
}
const avg = (x: number[]) => x.length ? x.reduce((p, q) => p + q, 0) / x.length : 0;
const pct = (x: number) => (x >= 0 ? '+' : '') + (x * 100).toFixed(1);

export function gate(dir: string, A: string, B: string, C?: string) {
  const lines: string[] = []; const fails: string[] = []; const warns: string[] = []; let missing = false;
  const sets = ['heldout', 'main'] as const; const runs: Record<string, Record<string, Map<string, Run>>> = {};
  for (const n of [A, B, C].filter(Boolean) as string[]) { runs[n] = {}; for (const s of sets) runs[n][s] = loadRuns(dir, n, s); }
  for (const s of sets) for (const n of [A, B]) if (runs[n][s].size < GATE.minSeeds[s]) { missing = true; lines.push('- missing: ' + n + ' ' + s + ' has ' + runs[n][s].size + ' seed(s), the gate needs ' + GATE.minSeeds[s]); }
  const commits = new Set<string>(); for (const n of [A, B]) for (const s of sets) for (const r of runs[n][s].values()) commits.add(String((r.summary as { commit?: string }).commit || 'unknown'));
  if (commits.size > 1) fails.push('A and B ran different code (' + [...commits].join(', ') + '): rerun both on the same commit, or the comparison means nothing');
  if (missing) return { go: false, missing, md: '# Gate: ' + B + '\n\nNot enough reports.\n\n' + lines.join('\n') + '\n' };

  // 1. held-out PitCode: a real gain (interval above 0), French included
  const h = paired(runs[A].heldout, runs[B].heldout); const hd = [...h.items.values()].map((i) => avg(i.b) - avg(i.a));
  const [hm, hl, hh] = bootstrap(hd);
  const ha = avg([...h.items.values()].map((i) => avg(i.a))), hb = avg([...h.items.values()].map((i) => avg(i.b)));
  lines.push('## 1. Held-out ' + SUBJECT + ' (' + h.items.size + ' items × ' + h.seeds.length + ' seeds)', '', '| | A v1 | B routed | B − A (95 % interval) |', '|---|---|---|---|',
    '| all | ' + (ha * 100).toFixed(1) + ' % | ' + (hb * 100).toFixed(1) + ' % | ' + pct(hm) + ' (' + pct(hl) + ' to ' + pct(hh) + ') |');
  const byCat = new Map<string, number[][]>(); for (const i of h.items.values()) { const k = i.cat + ' / ' + i.lang; const v = byCat.get(k) || [[], []]; v[0].push(avg(i.a)); v[1].push(avg(i.b)); byCat.set(k, v); }
  for (const [k, [a, b]] of [...byCat].sort()) lines.push('| ' + k + ' (' + a.length + ') | ' + (avg(a) * 100).toFixed(0) + ' % | ' + (avg(b) * 100).toFixed(0) + ' % | ' + pct(avg(b) - avg(a)) + ' |');
  const notRouted = [...h.items.entries()].filter(([, i]) => i.routed.some((x) => !x)).map(([id]) => id);
  if (notRouted.length) warns.push(notRouted.length + ' held-out item(s) were not routed to the adapter on some seed (' + notRouted.slice(0, 6).join(', ') + '): the router or the prompt missed them');
  if (!(hl > GATE.heldoutMinGain)) fails.push('held-out ' + SUBJECT + ': no significant gain (B − A ' + pct(hm) + ', interval low end ' + pct(hl) + ' must be above ' + pct(GATE.heldoutMinGain) + ')');
  const fr = [...h.items.values()].filter((i) => i.lang === 'fr'); const frd = avg(fr.map((i) => avg(i.b) - avg(i.a)));
  if (fr.length && frd < -GATE.heldoutFrMaxLoss) fails.push('held-out ' + SUBJECT + ' in French got worse (' + pct(frd) + ' over ' + fr.length + ' items)');

  // 2. the main benchmark: routed items (PitCode) may only improve; everything else must stay what it was
  const m = paired(runs[A].main, runs[B].main); const all = [...m.items.entries()];
  const pit = all.filter(([, i]) => i.routed.some(Boolean)); const rest = all.filter(([, i]) => !i.routed.some(Boolean));
  const pitd = avg(pit.map(([, i]) => avg(i.b) - avg(i.a)));
  let flips = 0, pairs = 0, same = 0; for (const [, i] of rest) for (let k = 0; k < i.a.length; k++) { pairs++; if (i.a[k] !== i.b[k]) flips++; if (i.same[k]) same++; }
  lines.push('', '## 2. Main benchmark (' + all.length + ' items × ' + m.seeds.length + ' seeds)', '',
    '- routed to the adapter: ' + pit.length + ' item(s) (' + pit.map(([id]) => id).join(', ') + '): B − A ' + pct(pitd),
    '- not routed: ' + rest.length + ' items: ' + flips + '/' + pairs + ' item-seeds pass/fail differently from A (' + (pairs ? (flips / pairs * 100).toFixed(1) : '0') + ' %), ' + same + '/' + pairs + ' answers word-for-word the same');
  const cats = new Map<string, number[][]>(); for (const [, i] of all) { const v = cats.get(i.cat) || [[], []]; v[0].push(avg(i.a)); v[1].push(avg(i.b)); cats.set(i.cat, v); }
  lines.push('', '| category | A v1 | B routed | B − A |', '|---|---|---|---|'); for (const [k, [a, b]] of [...cats].sort()) lines.push('| ' + k + ' (' + a.length + ') | ' + (avg(a) * 100).toFixed(0) + ' % | ' + (avg(b) * 100).toFixed(0) + ' % | ' + pct(avg(b) - avg(a)) + ' |');
  if (pit.length && pitd < -GATE.mainPitcodeMaxLoss) fails.push('main benchmark: routed questions got worse (' + pct(pitd) + ')');
  if (pairs && flips / pairs > GATE.unroutedFlipMax) fails.push('isolation: ' + flips + '/' + pairs + ' unrouted item-seeds changed result (max ' + GATE.unroutedFlipMax * 100 + ' %): the adapter leaks into answers it should not touch, or the runs are not comparable');
  if (pairs && same < pairs) warns.push('unrouted answers not word-for-word identical in ' + (pairs - same) + '/' + pairs + ' cases (check_isolation.py proves scale 0 is exact; differences here mean sampling/batching noise, look at them)');
  const hard: string[] = []; for (const [id, i] of [...h.items, ...m.items]) if (i.a.every((x) => x === 1) && i.b.every((x) => x === 0)) hard.push(id);
  lines.push('', '- hard regressions (A passes every seed, B fails every seed): ' + (hard.length ? hard.join(', ') : 'none'));
  if (hard.length > GATE.hardRegressions) fails.push('hard regressions: ' + hard.join(', '));

  // 3. forced on everything (diagnostic): how much a routing mistake would cost
  if (C) {
    lines.push('', '## 3. Diagnostic: adapter forced on every message (C)', '');
    if (runs[C].main.size) {
      const c = paired(runs[A].main, runs[C].main); const cc = new Map<string, number[][]>();
      for (const i of c.items.values()) { const v = cc.get(i.cat) || [[], []]; v[0].push(avg(i.a)); v[1].push(avg(i.b)); cc.set(i.cat, v); }
      const cd = bootstrap([...c.items.values()].map((i) => avg(i.b) - avg(i.a)));
      lines.push('C − A on the main benchmark: ' + pct(cd[0]) + ' (' + pct(cd[1]) + ' to ' + pct(cd[2]) + ')', '', '| category | A v1 | C forced | C − A |', '|---|---|---|---|');
      for (const [k, [a, b]] of [...cc].sort()) lines.push('| ' + k + ' (' + a.length + ') | ' + (avg(a) * 100).toFixed(0) + ' % | ' + (avg(b) * 100).toFixed(0) + ' % | ' + pct(avg(b) - avg(a)) + ' |');
      if (cd[0] < GATE.forcedWarn) warns.push('forced on everything, the adapter costs ' + pct(cd[0]) + ' on the main benchmark: it is not general-safe, so routing must stay exact');
    } else lines.push('(no forced run yet)');
  }
  const go = !fails.length;
  const md = '# Gate: ' + B + ' vs ' + A + ' · ' + (go ? 'GO' : 'NO-GO') + '\n\n' + (fails.length ? '**Fails:**\n' + fails.map((f) => '- ' + f).join('\n') + '\n\n' : '') + (warns.length ? '**Warnings:**\n' + warns.map((w) => '- ' + w).join('\n') + '\n\n' : '') +
    lines.join('\n') + '\n\nThe sealed final set is run once, by hand, only for a candidate that passed this gate.\n';
  return { go, missing: false, md, fails, warns };
}

if (import.meta.main) {
  const dir = path.resolve(arg('dir', path.join(HOME, 'train', 'reports'))!);
  const A = arg('a', 'v1')!, B = arg('b'), C = arg('c');
  if (!B) { console.error('usage: gate.ts --a v1 --b <routed run name> [--c <forced run name>]'); process.exit(2); }
  const r = gate(dir, A, B, C); const out = path.join(dir, 'gate-' + B + '.md'); fs.writeFileSync(out, r.md);
  console.log(r.md + '\nReport: ' + out); process.exit(r.missing ? 2 : r.go ? 0 : 1);
}
