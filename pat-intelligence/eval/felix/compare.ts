/* The baseline (Félix plan 2.2): the newest report of each variant (full, nonotes, base) side by side.
     node pat-intelligence/eval/felix/compare.ts [--set all]
   Writes FELIX_HOME/eval/reports/<time>-baseline.md and prints it.
   Held-out discipline: the held-out set appears only as numbers. Example replies and failure details come from the dev
   set only, so nothing about the held-out cases can steer the changes made in batch 3. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEV } from './dev.ts';
import { check, type Case } from './checks.ts';

type Fail = { check: string; why: string };
type Row = { id: string; set: string; lang: string; cat: string; say: string; reply: string; ms: number; stages: { raw?: string; cleaned?: string; rewrite?: string | null; issues?: string[] } | null; fails: { final: Fail[]; raw: Fail[] | null; cleaned: Fail[] | null } };
const arg = (k: string, d = ''): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PAT_HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const DIR = path.join(process.env.FELIX_HOME || path.join(PAT_HOME, 'felix'), 'eval', 'reports');
const set = arg('set', 'all');
// (every saved reply is checked again with TODAY's checks, so all variants are judged the same way after a recalibration)
const CASES = new Map<string, Case>([...DEV, ...((): Case[] => { try { return (JSON.parse(fs.readFileSync(path.join(path.dirname(DIR), 'heldout.json'), 'utf8')) as { cases: Case[] }).cases; } catch { return []; } })()].map((c) => [c.id, c]));
const rescore = (r: Row): Row => { const c = CASES.get(r.id); if (!c) return r; return { ...r, fails: { final: check(c, r.reply), raw: r.stages && r.stages.raw !== undefined ? check(c, r.stages.raw) : null, cleaned: r.stages && r.stages.cleaned !== undefined ? check(c, r.stages.cleaned) : null } }; };

const newest = (variant: string): { file: string; rows: Row[]; meta: Record<string, unknown> } | null => {
  const f = fs.readdirSync(DIR).filter((x) => x.endsWith('-' + variant + '-' + set + '.json')).sort().pop();
  if (!f) return null; const j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as { meta: Record<string, unknown>; rows: Row[] }; return { file: f, rows: j.rows.map(rescore), meta: j.meta };
};
const V = ['base', 'nonotes', 'full'] as const; const R = Object.fromEntries(V.map((v) => [v, newest(v)])) as Record<string, ReturnType<typeof newest>>;
const have = V.filter((v) => R[v]); if (!have.length) { console.error('no reports in ' + DIR); process.exit(1); }

const pct = (n: number, d: number): string => (d ? Math.round((n / d) * 100) + '%' : '—');
const ok = (r: Row): boolean => r.fails.final.length === 0;
const rate = (rows: Row[], f: (r: Row) => boolean): string => { const s = rows.filter(f); return pct(s.filter(ok).length, s.length); };
const med = (xs: number[]): number => { const s = xs.filter((x) => x > 0).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const p90 = (xs: number[]): number => { const s = xs.filter((x) => x > 0).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.9))] : 0; };

const out: string[] = ['# Félix language baseline', '', 'Reports: ' + have.map((v) => '`' + R[v]!.file + '`').join(', ') + '. Snapshot `' + String(R[have[0]]!.meta.snapshot) + '`, seed 7.', ''];
const groups: Array<[string, (r: Row) => boolean]> = [['all', () => true], ['dev', (r) => r.set === 'dev'], ['held-out', (r) => r.set === 'heldout'], ['English', (r) => r.lang === 'en'], ['French', (r) => r.lang === 'fr']];
out.push('## Pass rate by variant (final reply)', '', '| Group | ' + have.join(' | ') + ' |', '|---|' + have.map(() => '---|').join(''));
for (const [g, f] of groups) out.push('| ' + g + ' | ' + have.map((v) => rate(R[v]!.rows, f)).join(' | ') + ' |');
const cats = [...new Set(R[have[0]]!.rows.map((r) => r.cat))];
out.push('', '## By category (final)', '', '| Category | ' + have.join(' | ') + ' |', '|---|' + have.map(() => '---|').join(''));
for (const c of cats) out.push('| ' + c + ' | ' + have.map((v) => rate(R[v]!.rows, (r) => r.cat === c)).join(' | ') + ' |');
if (R.full) {
  const rows = R.full.rows; const st = (s: 'raw' | 'cleaned'): string => pct(rows.filter((r) => r.fails[s] && r.fails[s]!.length === 0).length, rows.filter((r) => r.fails[s]).length);
  const rw = rows.filter((r) => r.stages && r.stages.rewrite !== null && r.stages.rewrite !== undefined);
  out.push('', '## Where the full pipeline gains (stages)', '', '| Stage | Pass |', '|---|---|', '| raw (model through Nexus) | ' + st('raw') + ' |', '| after text rules | ' + st('cleaned') + ' |', '| final (after the one rewrite) | ' + rate(rows, () => true) + ' |', '', 'Rewrites: ' + rw.length + ' of ' + rows.length + ' replies.');
  const fixedByRules = rows.filter((r) => r.fails.raw && r.fails.raw.length && r.fails.cleaned && !r.fails.cleaned.length).length;
  const brokenByRules = rows.filter((r) => r.fails.raw && !r.fails.raw.length && r.fails.cleaned && r.fails.cleaned.length).length;
  out.push('Text rules fixed ' + fixedByRules + ' replies and broke ' + brokenByRules + ' (by the checks).');
}
out.push('', '## Failure types (final)', '', '| Check | ' + have.join(' | ') + ' |', '|---|' + have.map(() => '---|').join(''));
const checks = [...new Set(have.flatMap((v) => R[v]!.rows.flatMap((r) => r.fails.final.map((f) => f.check))))];
for (const k of checks) out.push('| ' + k + ' | ' + have.map((v) => String(R[v]!.rows.filter((r) => r.fails.final.some((f) => f.check === k)).length)).join(' | ') + ' |');
out.push('', '## Latency', '', '| Variant | Median | p90 |', '|---|---|---|', ...have.map((v) => '| ' + v + ' | ' + (med(R[v]!.rows.map((r) => r.ms)) / 1000).toFixed(1) + ' s | ' + (p90(R[v]!.rows.map((r) => r.ms)) / 1000).toFixed(1) + ' s |'));
if (R.full) {
  out.push('', '## Dev-set failures of the full pipeline (examples, for batch 3)', '');
  for (const r of R.full.rows.filter((x) => x.set === 'dev' && !ok(x)).slice(0, 40)) out.push('- `' + r.id + '` (' + r.fails.final.map((f) => f.check + ': ' + f.why).join('; ') + ')  \n  them: “' + r.say + '” → him: “' + r.reply.replace(/\n/g, ' ') + '”');
}
const md = out.join('\n') + '\n';
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15); fs.writeFileSync(path.join(DIR, stamp + '-baseline.md'), md);
console.log(md);
