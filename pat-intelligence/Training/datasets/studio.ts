/* PatCode (studio) examples from the nightly runs (PAT_HOME/train/patcode/dataset): Pat's own tool-by-tool work on tasks
   that ended clean (good.jsonl), and its verified fixes (fixes.jsonl, only the ones that left no error).
   Kept as a dataset of its own: these are the nightly test's own tasks (eval/patcode-tasks.ts), so training on them
   inflates the nightly score. Use it only with a held-out PitCode test, never to judge progress on the nightly one.
   Each assistant step is one example (only that step is learned). A step whose edit added errors, or that wasn't saved,
   is left out: the model learns the good moves, never the slips it later repaired. Tool call ids become Mistral's
   9 letters and digits. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as brain from '../../personas/assistant/brain.ts';
import { ctxFor } from '../build-dataset.ts';
import { HOME, type Ex } from './common.ts';

const DS = path.join(HOME, 'train', 'patcode', 'dataset');
const EDITS = /^(write_file|edit_file|replace_lines|delete_file)$/;
const id9 = (s: string) => { const h = crypto.createHash('sha256').update(s).digest(); let o = ''; for (let i = 0; o.length < 9; i++) o += 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[h[i] % 62]; return o; };

function project(rec: any) {
  const files = Object.entries(rec.startFiles || {}).map(([name, c]) => ({ name, size: String(c).length }));
  const entry = files.find((f) => /^main\.pit/.test(f.name))?.name || files[0]?.name || 'main.pitx';
  return { name: 'Test app', language: 'pitcode', entry, files, permissions: [] };
}
function remap(msgs: any[], salt: string) {
  return msgs.map((m) => {
    const o: any = { role: m.role, content: m.content ?? '' };
    if (m.tool_calls) o.tool_calls = m.tool_calls.map((c: any) => ({ id: id9(salt + c.id), type: 'function', function: { name: c.function.name, arguments: typeof c.function.arguments === 'string' ? c.function.arguments : JSON.stringify(c.function.arguments) } }));
    if (m.tool_call_id) o.tool_call_id = id9(salt + m.tool_call_id);
    return o;
  });
}
function studioEx(kind: string, family: string, lang: 'en' | 'fr', history: any[], target: any, proj: any, source: string): Ex {
  const ctx = Object.assign(ctxFor(lang), { mode: 'studio', project: proj });
  const b = brain.build(history, ctx, {});
  const q = history.filter((m) => m.role === 'user').pop().content;
  return { kind, lang, q, messages: b.messages.concat([target]), tools: brain.STUDIO_TOOLS, family, source };
}

export function build(): { examples: Ex[]; stats: Record<string, number> } {
  const out: Ex[] = []; const stats: Record<string, number> = {}; const bump = (k: string) => { stats[k] = (stats[k] || 0) + 1; };
  const read = (f: string) => fs.existsSync(path.join(DS, f)) ? fs.readFileSync(path.join(DS, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  for (const rec of read('good.jsonl')) {
    const msgs = remap(rec.messages, rec.id); const proj = project(rec); const task = String(rec.id).split('@')[0];
    msgs.forEach((m, i) => {
      if (m.role !== 'assistant' || i === 0) return;
      const next = msgs[i + 1];
      if (m.tool_calls && next && next.role === 'tool' && m.tool_calls.some((c: any) => EDITS.test(c.function.name))) {
        const r = String(next.content || '');
        if (/not saved|"saved":\s*false/i.test(r) || /"severity":"error"/.test(r)) { bump('step left out: its edit had errors'); return; }
      }
      out.push(studioEx('studio-step', 'task:' + task, rec.lang === 'fr' ? 'fr' : 'en', msgs.slice(0, i), m, proj, 'nightly good.jsonl'));
      bump('step');
    });
  }
  for (const f of read('fixes.jsonl')) {
    if (f.errors_after !== 0) { bump('fix left out: errors remained'); continue; }
    const fr = f.lang === 'fr'; const ck = 'chk' + id9(f.id + f.file).slice(3); const task = String(f.id).split('@')[0];
    const history = [
      { role: 'user', content: fr ? 'Mon app affiche une erreur. Corrige-la sans changer ce qu’elle fait.' : 'My app shows an error. Fix it without changing what it does.' },
      { role: 'assistant', content: '', tool_calls: [{ id: id9(ck), type: 'function', function: { name: 'check_code', arguments: JSON.stringify({ name: f.file }) } }] },
      { role: 'tool', tool_call_id: id9(ck), content: JSON.stringify({ name: f.file, problems: f.problems }) },
    ];
    const target = { role: 'assistant', content: '', tool_calls: [{ id: id9(ck + 'fix'), type: 'function', function: { name: f.call.name, arguments: JSON.stringify(f.call.arguments) } }] };
    out.push(studioEx('studio-fix', 'task:' + task, fr ? 'fr' : 'en', history, target, { name: 'Test app', language: 'pitcode', entry: /\.pitx$/.test(f.file) ? f.file : 'main.pitx', files: [{ name: f.file, size: 0 }], permissions: [] }, 'nightly fixes.jsonl'));
    bump('fix');
  }
  return { examples: out, stats };
}
