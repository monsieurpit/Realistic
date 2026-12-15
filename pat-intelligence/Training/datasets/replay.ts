/* Replay (self-distillation): v1 answers the same prompts the datasets use, and those answers become a "keep sounding like
   v1" dataset mixed into an adapter's training (about 20 %, docs/PAT-INTELLIGENCE.md §27), so an adapter learns its
   subject without drifting away from how Pat already talks.
     node pat-intelligence/Training/datasets/replay.ts [general] [patos] [--limit 400] [--force]
   Night only: it runs the live model for hours (loud fans), so it refuses between 7:00 and 22:00 unless --force, and
   never while the TRAINING marker is there. Needs PatOS's llama-server (config chatPort) to be up with v1.
   Only v1's own answers are kept, and each one goes through the same checks as every other example. */
import fs from 'node:fs';
import path from 'node:path';
import { config, HOME as PATHOME } from '../../config.ts';
import { finalize, OUTROOT, type Ex } from './common.ts';

const args = process.argv.slice(2);
const subjects = args.filter((a) => /^(general|patos|pitcode|swe)$/.test(a)); if (!subjects.length) subjects.push('general', 'patos');
const limit = Number(args[args.indexOf('--limit') + 1]) || 400;
const hour = new Date().getHours();
if (!args.includes('--force') && hour >= 7 && hour < 22) { console.error('Replay runs the model for hours: night only (22:00 to 7:00), or pass --force.'); process.exit(2); }
if (fs.existsSync(path.join(PATHOME, 'TRAINING'))) { console.error('A training run is going (TRAINING marker): not now.'); process.exit(2); }

const url = 'http://127.0.0.1:' + config().chatPort + '/v1/chat/completions';
async function answer(messages: any[], tools?: any[]): Promise<any | null> {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, tools: tools && tools.length ? tools : undefined, temperature: 0.2, max_tokens: 700 }), signal: AbortSignal.timeout(180000) });
    if (!r.ok) return null; const j: any = await r.json(); const m = j.choices?.[0]?.message; if (!m) return null;
    const out: any = { role: 'assistant', content: m.content || '' };
    if (m.tool_calls?.length) out.tool_calls = m.tool_calls.map((c: any, i: number) => ({ id: (c.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 9).padEnd(9, String(i)), type: 'function', function: { name: c.function.name, arguments: c.function.arguments } }));
    return out.content || out.tool_calls ? out : null;
  } catch { return null; }
}

try { await fetch(url.replace('/v1/chat/completions', '/health'), { signal: AbortSignal.timeout(5000) }); }
catch { console.error('The model server isn\'t up on ' + url + ': start PatOS Data / Pat Intelligence first.'); process.exit(1); }

const dirs = fs.readdirSync(OUTROOT).filter((d) => subjects.some((s) => d.startsWith(s + '-'))).sort();
const out: Ex[] = [];
for (const s of subjects) {
  const d = dirs.filter((x) => x.startsWith(s + '-')).pop(); if (!d) continue;
  const rows = fs.readFileSync(path.join(OUTROOT, d, 'train.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const meta = fs.readFileSync(path.join(OUTROOT, d, 'train.meta.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  let n = 0;
  for (let i = 0; i < rows.length && n < limit; i++) {
    const prompt = rows[i].messages.slice(0, -1); const a = await answer(prompt, rows[i].tools); if (!a) continue;
    const q = String(prompt.filter((m: any) => m.role === 'user').pop()?.content || '').split('[their message]\n').pop();
    out.push({ kind: 'replay-' + meta[i].kind, lang: meta[i].lang, q, messages: prompt.concat([a]), tools: rows[i].tools, family: meta[i].family, source: 'v1 replay of ' + d });
    n++; if (n % 25 === 0) console.log(s + ': ' + n);
  }
}
const m = finalize('replay', out, { model: 'v1 (pat-intelligence-v1.gguf)', subjects, note: 'v1’s own answers to the datasets’ prompts' });
console.log('replay: ' + m.total + ' examples → ' + path.join(OUTROOT, m.id));
