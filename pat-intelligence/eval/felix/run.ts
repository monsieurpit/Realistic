/* Félix's language evaluation runner (Félix plan 2.1–2.2).

     node pat-intelligence/eval/felix/run.ts [--set dev|heldout|all] [--variant full|nonotes|base] [--only cat,cat] [--limit N]

   It never touches the real Félix: a second copy of the service starts on its own ports (11445–11447) with no PatOS
   server connection, LIFE frozen, and FELIX_HOME's newest snapshot copied to a temporary folder. Before each case Félix
   is reset to that copy (POST /v1/eval/reset, which only exists with PAT_EVAL=1), so cases never influence each other.
   Fixed seed (PAT_SEED=7) and fixed time, so runs can be compared.

   Variants (the baseline, 2.2):
     full     the whole pipeline; each reply's stages are recorded: raw (the model through Nexus), cleaned (after his
              text rules), rewrite (the one rewrite, when it happened) and final. Checks run on raw, cleaned and final,
              which separates what post-processing contributes.
     nonotes  the whole pipeline without his notes (what his state, memories, situation and rules add)
     base     the bare model: his identity prompt and the conversation, nothing else
   The model: by default this copy uses the model the real service runs (attached), because two copies don't fit in the
   M4's GPU memory (llama.cpp answers "Compute error"); nothing of Félix's state is shared, only the model server, whose
   prompt cache the real service then rebuilds. Real replies are slower while it runs: run it when it's quiet. --separate
   loads a second copy instead (only when the real model is unloaded).
   Reports: FELIX_HOME/eval/reports/<time>-<variant>-<set>.json (every reply) and .md (summary). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { DEV } from './dev.ts';
import { check, type Case } from './checks.ts';
import { listSnapshots } from '../../personas/human/storage/backup.ts';

const arg = (k: string, d = ''): string => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const PAT_HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const FELIX_HOME = process.env.FELIX_HOME || path.join(PAT_HOME, 'felix');
const PORT = 11445, NOW = '2026-11-25T23:00:00.000Z'; // (a Wednesday, 6 pm in Montréal)
const separate = process.argv.includes('--separate'); // (load a second model copy: only when the real service's model isn't loaded)
const variant = arg('variant', 'full'), set = arg('set', 'all'), only = arg('only') ? arg('only').split(',') : null, limit = +arg('limit', '0');

function heldout(): Case[] {
  const f = path.join(FELIX_HOME, 'eval', 'heldout.json'); const raw = fs.readFileSync(f, 'utf8');
  const want = fs.readFileSync(path.join(import.meta.dirname, 'heldout.sha256'), 'utf8').split(/\s+/)[0];
  const got = crypto.createHash('sha256').update(raw).digest('hex'); if (got !== want) throw new Error('the held-out set changed (checksum ' + got.slice(0, 12) + ' ≠ ' + want.slice(0, 12) + ')');
  return (JSON.parse(raw) as { cases: Case[] }).cases;
}
let cases: Array<Case & { set: string }> = [...(set !== 'heldout' ? DEV.map((c) => ({ ...c, set: 'dev' })) : []), ...(set !== 'dev' ? heldout().map((c) => ({ ...c, set: 'heldout' })) : [])];
if (only) cases = cases.filter((c) => only.includes(c.cat)); if (limit) cases = cases.slice(0, limit);

// a pristine copy of Félix: the newest snapshot of FELIX_HOME
const snap = listSnapshots(FELIX_HOME)[0]; if (!snap) throw new Error('no snapshot in FELIX_HOME (node pat-intelligence/scripts/felix-home.ts backup)');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-eval-')); const pristine = path.join(tmp, 'pristine'), work = path.join(tmp, 'work');
fs.cpSync(path.join(FELIX_HOME, 'backups', snap.id), pristine, { recursive: true }); fs.rmSync(path.join(pristine, 'snapshot.json'), { force: true }); fs.cpSync(pristine, work, { recursive: true });
const outDir = path.join(FELIX_HOME, 'eval', 'reports'); fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15); const base = path.join(outDir, stamp + '-' + variant + '-' + set);

const env: NodeJS.ProcessEnv = { ...process.env, PAT_HOME, PAT_PORT: String(PORT), PAT_NO_RELAY: '1', PAT_NO_LIFE: '1', PAT_EVAL: '1', PAT_EVAL_PRISTINE: pristine, PAT_PERSONA_DIR: work, PAT_SEED: '7', PAT_SLOT_DIR: path.join(tmp, 'slots'), PAT_ATTACH_MODELS: separate ? '' : '1', PAT_FELIX_VARIANT: variant === 'full' ? '' : variant };
const node = process.execPath; const log = fs.openSync(base + '.server.log', 'a');
const srv = spawn(node, [path.join(import.meta.dirname, '..', '..', 'server.ts')], { env, stdio: ['ignore', log, log] });
const stop = (): void => { try { srv.kill('SIGTERM'); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGINT', () => { stop(); process.exit(130); });

const up = async (): Promise<void> => { for (let i = 0; i < 120; i++) { try { const r = await fetch('http://127.0.0.1:' + PORT + '/status'); if (r.ok) return; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 1000)); } throw new Error('the evaluation copy did not start (see ' + base + '.server.log)'); };
async function ask(c: Case): Promise<{ text: string; stages: Record<string, unknown> | null; ms: number }> {
  await fetch('http://127.0.0.1:' + PORT + '/v1/eval/reset', { method: 'POST' });
  const messages: Array<{ role: string; content: string }> = []; for (const [u, f] of c.history || []) messages.push({ role: 'user', content: u }, { role: 'assistant', content: f }); messages.push({ role: 'user', content: c.say });
  const t0 = Date.now();
  const r = await fetch('http://127.0.0.1:' + PORT + '/v1/pat', { method: 'POST', body: JSON.stringify({ messages, ctx: { persona: 'human', who: 'eval-' + c.id, conversation: 'eval-' + c.id, lang: c.lang, user: c.name || 'Sam', now: c.now || NOW } }), signal: AbortSignal.timeout(180000) });
  let text = '', stages: Record<string, unknown> | null = null;
  for (const line of (await r.text()).split('\n')) { if (!line.startsWith('data:')) continue; const ev = JSON.parse(line.slice(5)); if (ev.type === 'replace') text = ev.text; else if (ev.type === 'delta') text += ev.text; else if (ev.type === 'eval') stages = ev.data; }
  return { text, stages, ms: Date.now() - t0 };
}

// (attached: the real service's model must be loaded, and stay loaded while this runs: a "warm" request every 4 minutes
// keeps its 15-minute idle timer from unloading it, since requests from this copy don't count as its own activity)
const warm = async (): Promise<void> => { try { await (await fetch('http://127.0.0.1:11435/v1/pat', { method: 'POST', body: JSON.stringify({ warm: true, ctx: { persona: 'human' } }), signal: AbortSignal.timeout(120000) })).text(); } catch { /* the real service isn't running: the copy will say so */ } };
if (!separate) { await warm(); setInterval(() => { void warm(); }, 4 * 60000).unref(); }
await up();
const rows: Array<Record<string, unknown>> = [];
for (const [i, c] of cases.entries()) {
  let res: Awaited<ReturnType<typeof ask>>; try { res = await ask(c); } catch (e) { res = { text: '', stages: null, ms: -1 }; console.log('  ' + c.id + ': ' + (e as Error).message); }
  const st = (res.stages || {}) as { raw?: string; cleaned?: string; rewrite?: string | null; issues?: string[] };
  const final = check(c, res.text), raw = st.raw !== undefined ? check(c, st.raw) : null, cleaned = st.cleaned !== undefined ? check(c, st.cleaned) : null;
  rows.push({ id: c.id, set: c.set, lang: c.lang, cat: c.cat, say: c.say, reply: res.text, ms: res.ms, stages: res.stages, fails: { final, raw, cleaned } });
  process.stdout.write('\r' + (i + 1) + '/' + cases.length + ' ' + c.id.padEnd(18) + (final.length ? '✗ ' + final.map((f) => f.check).join(',') : '✓') + '          ');
}
stop();

// summary
const pct = (n: number, d: number): string => (d ? Math.round((n / d) * 100) + '%' : '—');
const pass = (r: Record<string, unknown>, stage: 'final' | 'raw' | 'cleaned'): boolean | null => { const f = (r.fails as Record<string, unknown[] | null>)[stage]; return f === null ? null : f.length === 0; };
const group = (key: string): Map<string, Array<Record<string, unknown>>> => { const m = new Map<string, Array<Record<string, unknown>>>(); for (const r of rows) { const k = String(r[key]); m.set(k, [...(m.get(k) || []), r]); } return m; };
const line = (label: string, rs: Array<Record<string, unknown>>): string => { const f = rs.filter((r) => pass(r, 'final')).length, raw = rs.filter((r) => pass(r, 'raw') !== null); return '| ' + label + ' | ' + rs.length + ' | ' + pct(f, rs.length) + ' | ' + (raw.length ? pct(raw.filter((r) => pass(r, 'raw')).length, raw.length) : '—') + ' | ' + (raw.length ? pct(rs.filter((r) => pass(r, 'cleaned')).length, raw.length) : '—') + ' |'; };
const failCount = new Map<string, number>(); for (const r of rows) for (const f of (r.fails as { final: Array<{ check: string }> }).final) failCount.set(f.check, (failCount.get(f.check) || 0) + 1);
const ms = rows.map((r) => Number(r.ms)).filter((x) => x > 0).sort((a, b) => a - b); const q = (p: number): number => ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] || 0;
const rewrites = rows.filter((r) => r.stages && (r.stages as { rewrite?: unknown }).rewrite !== null && (r.stages as { rewrite?: unknown }).rewrite !== undefined).length;
const md = ['# Félix language evaluation — ' + variant + ' · ' + set, '', 'Ran ' + new Date().toISOString() + ' on snapshot `' + snap.id + '` (seed 7, time ' + NOW + '). ' + rows.length + ' cases.', '',
  '| Group | Cases | Pass (final) | Pass (raw model) | Pass (after text rules) |', '|---|---|---|---|---|', line('**all**', rows),
  ...[...group('set')].map(([k, v]) => line('set: ' + k, v)), ...[...group('lang')].map(([k, v]) => line('lang: ' + k, v)), ...[...group('cat')].map(([k, v]) => line(k, v)), '',
  'Failures by check (final): ' + [...failCount].sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ' ' + n).join(', ') + '.', '',
  'Latency: median ' + q(0.5) + ' ms, p90 ' + q(0.9) + ' ms. Rewrites: ' + rewrites + ' of ' + rows.length + '.', ''];
fs.writeFileSync(base + '.json', JSON.stringify({ meta: { variant, set, snapshot: snap.id, seed: 7, now: NOW, ranAt: new Date().toISOString() }, rows }, null, 1));
fs.writeFileSync(base + '.md', md.join('\n'));
fs.rmSync(tmp, { recursive: true, force: true });
console.log('\n' + md.slice(4, 6 + 2).join('\n') + '\nReport: ' + base + '.md');
process.exit(0);
