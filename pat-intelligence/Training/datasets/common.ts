/* Shared pieces of the per-subject datasets (build-datasets.ts): one example in the exact form PatOS sends it, PitCode's own
   checker and runner as the judge of every piece of code, the safety checks, and a versioned, split, de-duplicated dataset.
   Datasets go in PAT_HOME/train/datasets/<subject>-<date>-<hash8>/ and are never committed. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { example, check } from '../build-dataset.ts';

export const ROOT = path.join(import.meta.dirname, '..', '..', '..');
export const HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
export const PIT = path.join(HOME, 'sources', 'PitCode'), PITCLI = path.join(PIT, 'release', 'pitcode-cli.js');
export const OUTROOT = path.join(HOME, 'train', 'datasets');

export interface Ex { kind: string; lang: string; q: string; messages: any[]; tools?: any[]; family?: string; domain?: string; source?: string }

/* an example as PatOS sends it (brain.build), with the family it belongs to: every variant of one task shares a family,
   and a family is never split across train / valid / test (so the test measures what was learned, not what was seen) */
export function ex(kind: string, family: string, lang: string, history: any[], target: any, extra?: any, source?: string): Ex {
  const e: Ex = example(kind, lang, history, target, extra);
  e.family = family; e.source = source || kind; return e;
}
export const user = (content: string) => ({ role: 'user', content });
export const say = (content: string) => ({ role: 'assistant', content });
export const fence = (code: string, lang = 'pit') => '```' + lang + '\n' + code.trimEnd() + '\n```';

/* ---------- a seeded random per generator (the same sources always give the same dataset) ---------- */
export function rng(seed: number) {
  let s = seed | 0;
  const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { r, pick: <T>(a: T[]): T => a[Math.floor(r() * a.length)], int: (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), shuffle: <T>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; } };
}

/* ---------- PitCode as the judge ---------- */
function inDir<T>(files: Record<string, string>, fn: (dir: string) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patds-'));
  try { for (const [n, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true }); fs.writeFileSync(path.join(dir, n), c); } return fn(dir); }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const node = (args: string[], cwd: string, input?: string) => execFileSync(process.execPath, [PITCLI, ...args], { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], timeout: 15000, input: input ?? '', env: Object.assign({}, process.env, { NO_COLOR: '1', FORCE_COLOR: '0' }) });
/** pitcode check: null when clean (warnings allowed), else the first error line(s) exactly as PitCode writes them */
export function pitCheck(files: Record<string, string>): string | null {
  return inDir(files, (dir) => {
    try { node(['check', ...Object.keys(files)], dir); return null; }
    catch (e: any) { const out = String(e.stdout || '') + String(e.stderr || ''); const errs = out.split('\n').filter((l) => /error|Error/.test(l)).map((l) => l.trim()); return (errs.slice(0, 3).join('\n') || out.trim().slice(0, 300)) || 'error'; }
  });
}
/** run a program; its output, or null if it failed or timed out */
export function pitRun(code: string, input?: string[], name = 'main.pit'): string | null {
  return inDir({ [name]: code }, (dir) => { try { return node([name], dir, (input || []).join('\n') + (input ? '\n' : '')).replace(/\r/g, '').trimEnd(); } catch { return null; } });
}
/** pit test on a folder of files: true only if every test passes */
export function pitTest(files: Record<string, string>): boolean {
  return inDir(files, (dir) => { try { const o = node(['test'], dir); return !/\bfail/i.test(o) || /\b0 fail/i.test(o); } catch { return false; } });
}

/** every PitCode block an answer teaches must be real PitCode: no checker mistake and no warning (a block named "x.pit:" keeps
    its name, so a multi-file app is checked as one). Null when clean or when the answer has no PitCode block; else why. */
export function answerCodeProblem(text: string): string | null {
  const re = /(?:^|\n)(?:([\w./-]+\.(?:pit|pitx|pitoss)):?\s*\n)?```(pit|pitx|pitoss|pitcode)\n([\s\S]*?)\n```/g;
  const files: Record<string, string> = {}; let k = 0; let m;
  while ((m = re.exec(String(text || '')))) files[m[1] || ('block' + (k++) + '.' + (m[2] === 'pitcode' ? 'pit' : m[2]))] = m[3];
  if (!Object.keys(files).length) return null;
  return inDir(files, (dir) => {
    let out = ''; try { out = node(['check', ...Object.keys(files)], dir); } catch (e: any) { return 'code in the answer fails the PitCode checker'; }
    return /[1-9]\d* warnings?/.test(out) ? 'code in the answer has PitCode warnings' : null;
  });
}

/* ---------- versioned output ---------- */
const sha = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');
const git = (dir: string) => { try { return execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return null; } };
const normCode = (s: string) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

/** token lengths with the base model's own tokenizer (lengths.py), or null if the training venv / base isn't there */
const TRAIN = path.join(HOME, 'train');
function tokenLengths(list: Ex[]): number[] | null {
  const py = path.join(TRAIN, 'venv', 'bin', 'python'), base = path.join(TRAIN, 'base', 'Ministral-3-8B-Instruct-2512-4bit');
  if (!fs.existsSync(py) || !fs.existsSync(base)) return null;
  const tmp = path.join(os.tmpdir(), 'patds-len-' + process.pid + '.jsonl');
  fs.writeFileSync(tmp, list.map((e) => JSON.stringify(e.tools && e.tools.length ? { messages: e.messages, tools: e.tools } : { messages: e.messages })).join('\n') + '\n');
  try { return execFileSync(py, ['-I', path.join(import.meta.dirname, 'lengths.py'), base, tmp], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n').map(Number); }
  finally { fs.rmSync(tmp, { force: true }); }
}

export function finalize(domain: string, all: Ex[], notes: Record<string, any> = {}, maxTokens = 2304) {
  const removed: Record<string, number> = {}; const bump = (k: string) => { removed[k] = (removed[k] || 0) + 1; };
  const kept: Ex[] = []; const seen = new Set<string>(); const seenAnswer = new Map<string, number>();
  for (const e of all) {
    const why = check(e); if (why) { bump(why); continue; }
    { const lastMsg = e.messages[e.messages.length - 1]; const bad = typeof lastMsg.content === 'string' ? answerCodeProblem(lastMsg.content) : null; if (bad) { bump(bad); continue; } }
    const last = e.messages[e.messages.length - 1]; const ans = JSON.stringify(last.tool_calls || last.content);
    const k = normCode(e.q) + '\u0000' + normCode(ans); if (seen.has(k)) { bump('duplicate'); continue; } seen.add(k);
    // near-duplicates: the same long answer taught more than 3 times (paraphrased questions are fine, a wall of copies isn't)
    if (ans.length > 200) { const n = (seenAnswer.get(normCode(ans)) || 0) + 1; seenAnswer.set(normCode(ans), n); if (n > 3) { bump('same answer more than 3 times'); continue; } }
    e.domain = domain; kept.push(e);
  }
  // examples longer than the training length are left out (mlx_lm would cut them, answer included)
  const lens = tokenLengths(kept); let tokenStats: any = 'not measured (no train/venv or base model)';
  if (lens && lens.length === kept.length) {
    const fit = kept.filter((_, i) => lens[i] <= maxTokens); const n = kept.length - fit.length; if (n) removed['longer than ' + maxTokens + ' tokens'] = n;
    const s = lens.filter((l) => l <= maxTokens).sort((a, b) => a - b); tokenStats = { maxTokens, median: s[s.length >> 1], max: s[s.length - 1], total: s.reduce((a, b) => a + b, 0) };
    kept.length = 0; kept.push(...fit);
  }
  // split by family: 86 % train, 7 % valid, 7 % test
  const bucket = (f: string) => parseInt(sha(domain + ':' + f).slice(0, 8), 16) % 100;
  const split: Record<string, Ex[]> = { train: [], valid: [], test: [] };
  for (const e of kept) { const b = bucket(e.family || e.kind + ':' + e.q); (b < 86 ? split.train : b < 93 ? split.valid : split.test).push(e); }
  const lines = (l: Ex[]) => l.map((e) => JSON.stringify(e.tools && e.tools.length ? { messages: e.messages, tools: e.tools } : { messages: e.messages })).join('\n') + '\n';
  const body = Object.fromEntries(Object.entries(split).map(([k, v]) => [k, lines(v)]));
  const id = domain + '-' + new Date().toISOString().slice(0, 10) + '-' + sha(body.train + body.valid + body.test).slice(0, 8);
  const dir = path.join(OUTROOT, id); fs.mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(body)) fs.writeFileSync(path.join(dir, k + '.jsonl'), v);
  // the metadata of every example (kind, family, source, language), line by line beside the data mlx_lm reads
  for (const [k, v] of Object.entries(split)) fs.writeFileSync(path.join(dir, k + '.meta.jsonl'), v.map((e) => JSON.stringify({ kind: e.kind, family: e.family, source: e.source, lang: e.lang })).join('\n') + '\n');
  const kinds: Record<string, Record<string, number>> = {}; kept.forEach((e) => { const k = e.kind.replace(/-(call|answer)$/, ''); kinds[k] = kinds[k] || {}; kinds[k][e.lang] = (kinds[k][e.lang] || 0) + 1; });
  const manifest = {
    id, domain, built: new Date().toISOString(), total: kept.length,
    split: Object.fromEntries(Object.entries(split).map(([k, v]) => [k, { examples: v.length, families: new Set(v.map((e) => e.family)).size, sha256: sha(body[k]) }])),
    kinds, removed, tokens: tokenStats, sources: { patos: git(ROOT), pitcode: git(PIT) }, generator: 'pat-intelligence/Training/build-datasets.ts', conversationsUsed: 0, ...notes
  };
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 1));
  return manifest;
}
