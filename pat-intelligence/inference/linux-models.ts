/* (4.4) The AI of the Linux in PatOS Terminal (ollama, llama-cli), run here instead of in the browser.
   Only models from this catalog, by name; each runs in its own llama-server, started when asked and stopped when idle, one at a
   time (and never beside Pat's own model: an idle Pat model is unloaded first). A model this Mac doesn't have yet is downloaded
   in the background from its fixed Hugging Face address (models/linux/, at most linuxModelsGB in all, 12 GB by default); until
   it's here, the answer says "preparing" and PatOS runs it on the device instead. config.json "linuxModels": false turns it off. */
import fs from 'node:fs';
import path from 'node:path';
import { HOME, log } from '../config.ts';
import { Model } from './model.ts';
import type { Runtime } from './runtime.ts';
import type { Emit, Job } from '../personas/types.ts';

const HFR = (repo: string, file: string): string => 'https://huggingface.co/' + repo + '/resolve/main/' + file;
const LLM_CATALOG: Record<string, string> = {
  'smollm2:135m': HFR('bartowski/SmolLM2-135M-Instruct-GGUF', 'SmolLM2-135M-Instruct-Q8_0.gguf'), 'smollm2:360m': HFR('HuggingFaceTB/SmolLM2-360M-Instruct-GGUF', 'smollm2-360m-instruct-q8_0.gguf'),
  'smollm2:1.7b': HFR('HuggingFaceTB/SmolLM2-1.7B-Instruct-GGUF', 'smollm2-1.7b-instruct-q4_k_m.gguf'), 'qwen2.5:0.5b': HFR('Qwen/Qwen2.5-0.5B-Instruct-GGUF', 'qwen2.5-0.5b-instruct-q4_k_m.gguf'),
  'qwen2.5:1.5b': HFR('Qwen/Qwen2.5-1.5B-Instruct-GGUF', 'qwen2.5-1.5b-instruct-q4_k_m.gguf'), 'qwen2.5-coder:0.5b': HFR('Qwen/Qwen2.5-Coder-0.5B-Instruct-GGUF', 'qwen2.5-coder-0.5b-instruct-q4_k_m.gguf'),
  'qwen3:0.6b': HFR('unsloth/Qwen3-0.6B-GGUF', 'Qwen3-0.6B-Q4_K_M.gguf'), 'qwen3:1.7b': HFR('unsloth/Qwen3-1.7B-GGUF', 'Qwen3-1.7B-Q4_K_M.gguf'),
  'llama3.2:1b': HFR('bartowski/Llama-3.2-1B-Instruct-GGUF', 'Llama-3.2-1B-Instruct-Q4_K_M.gguf'), 'llama3.2:3b': HFR('bartowski/Llama-3.2-3B-Instruct-GGUF', 'Llama-3.2-3B-Instruct-Q4_K_M.gguf'),
  'gemma3:1b': HFR('ggml-org/gemma-3-1b-it-GGUF', 'gemma-3-1b-it-Q4_K_M.gguf'),
  // too big for a school Chromebook: these run only here
  'gemma3:4b': HFR('ggml-org/gemma-3-4b-it-GGUF', 'gemma-3-4b-it-Q4_K_M.gguf'), 'qwen2.5:7b': HFR('bartowski/Qwen2.5-7B-Instruct-GGUF', 'Qwen2.5-7B-Instruct-Q4_K_M.gguf'),
  'llama3.1:8b': HFR('bartowski/Meta-Llama-3.1-8B-Instruct-GGUF', 'Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf')
};
const LLM_DIR = path.join(HOME, 'models', 'linux');
let llmModel: Model | null = null; const fetching = new Map<string, Promise<void>>();
const llmFile = (name: string): string => path.join(LLM_DIR, LLM_CATALOG[name].split('/').pop()!);
function dirGB(): number { try { return fs.readdirSync(LLM_DIR).reduce((n, f) => n + fs.statSync(path.join(LLM_DIR, f)).size, 0) / 1e9; } catch { return 0; } }
function fetchModel(name: string, maxGB: number): void { // in the background; the answer doesn't wait for it
  if (fetching.has(name)) return; const url = LLM_CATALOG[name], file = llmFile(name), part = file + '.part';
  const p = (async () => {
    fs.mkdirSync(LLM_DIR, { recursive: true });
    const r = await fetch(url, { redirect: 'follow' }); if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
    const size = +(r.headers.get('content-length') || 0); if (size && dirGB() + size / 1e9 > maxGB) throw new Error('not enough room (linuxModelsGB)');
    log('downloading', name, size ? (size / 1e9).toFixed(1) + ' GB' : '');
    const out = fs.createWriteStream(part); const reader = r.body.getReader();
    for (;;) { const { value, done } = await reader.read(); if (done) break; if (!out.write(Buffer.from(value))) await new Promise<void>((ok) => out.once('drain', () => ok())); }
    await new Promise<void>((ok, bad) => out.end((e?: Error | null) => (e ? bad(e) : ok()))); fs.renameSync(part, file); log(name, 'ready');
  })().catch((e: Error) => { log('could not download', name + ':', e.message); try { fs.rmSync(part, { force: true }); } catch { /* nothing to remove */ } }).finally(() => { fetching.delete(name); });
  fetching.set(name, p);
}

export async function llmAnswer(rt: Runtime, job: Job, emit: Emit): Promise<void> {
  const c = job.ctx || {}, name = String(c.model || ''); const C = rt.cfg();
  if (C.linuxModels === false || !LLM_CATALOG[name]) return emit({ type: 'error', error: 'unavailable' });
  if (!fs.existsSync(llmFile(name))) { fetchModel(name, C.linuxModelsGB || 12); return emit({ type: 'error', error: 'preparing' }); }
  if (!llmModel || llmModel.name !== name) {
    if (llmModel) llmModel.stop();
    llmModel = new Model(name, ['-m', llmFile(name), '-c', '4096', '-np', '1', '-fa', 'on', '--jinja', '-ngl', '99', '-t', String(C.threads), '--no-webui'], C.port + 4, rt.cfg);
  }
  if (rt.chat.loaded && !rt.chat.busy) rt.chat.stop(); // (Pat's model and this one are never loaded together)
  const m = llmModel; await m.ensure(); m.hold();
  try {
    const o = (c.options || {}) as { temperature?: number; max_tokens?: number };
    const messages = (c.system ? [{ role: 'system', content: String(c.system) }] : []).concat((job.messages || []).filter((x) => x.role === 'user' || x.role === 'assistant').map((x) => ({ role: x.role, content: x.content })));
    const r = await fetch(m.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(110000),
      body: JSON.stringify({ messages, stream: true, temperature: o.temperature, max_tokens: o.max_tokens }) });
    if (!r.ok || !r.body) throw new Error('HTTP ' + r.status);
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', tokens = 0;
    for (;;) {
      const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue;
        try { const t = ((JSON.parse(d).choices || [])[0] || {}).delta; if (t && t.content) { tokens++; emit({ type: 'delta', text: t.content }); } } catch { /* a line that isn't JSON */ }
      }
    }
    emit({ type: 'done', tokens, model: name, where: 'mac' });
  } finally { m.release(); }
}

/** stops the Linux model if one is loaded (before Pat's own model loads, and when the service stops) */
export function stopLinuxModel(): void { if (llmModel) llmModel.stop(); }
