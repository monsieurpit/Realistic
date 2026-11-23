/* Plain chat completions on the loaded model (llama-server's OpenAI-style API), for the human persona's passes: its private
   thinking (JSON), its reply (streamed), and its reflection afterwards (JSON). The assistant persona keeps its own
   tool-calling generate() (personas/assistant/answer.ts). Prompts are built so every pass of one message shares the same
   beginning (his identity, then the conversation), which llama.cpp reuses from its cache instead of reading it again. */
import { SLOT } from './slots.ts';
import type { Model } from './model.ts';
import { log } from '../config.ts';

export interface ChatMsg { role: 'system' | 'user' | 'assistant'; content: string }
export interface CompleteOptions { signal?: AbortSignal; temperature?: number; topP?: number; maxTokens?: number; stop?: string[]; seed?: number; timeoutMs?: number; json?: boolean; presencePenalty?: number; repeatPenalty?: number; slot?: number }
export interface Completion { text: string; finish: string; stats: { prompt_n?: number; prompt_ms?: number; predicted_n?: number; predicted_per_second?: number; cache_n?: number } | null }

function body(messages: ChatMsg[], o: CompleteOptions, stream: boolean): string {
  const b: Record<string, unknown> = { messages, temperature: o.temperature ?? 0.7, top_p: o.topP ?? 0.95, max_tokens: o.maxTokens ?? 200, stream, cache_prompt: true };
  b.id_slot = o.slot != null ? o.slot : SLOT.assistant; // (inference/slots.ts: Pat's own slot unless the human persona says)
  if (o.stop) b.stop = o.stop; if (o.seed != null) b.seed = o.seed;
  if (o.presencePenalty != null) b.presence_penalty = o.presencePenalty; if (o.repeatPenalty != null) b.repeat_penalty = o.repeatPenalty;
  if (o.json) b.response_format = { type: 'json_object' };
  return JSON.stringify(b);
}

export async function complete(model: Model, messages: ChatMsg[], o: CompleteOptions = {}): Promise<Completion> {
  const r = await fetch(model.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body(messages, o, false), signal: o.signal ? AbortSignal.any([o.signal, AbortSignal.timeout(o.timeoutMs ?? 60000)]) : AbortSignal.timeout(o.timeoutMs ?? 60000) });
  if (!r.ok) throw new Error('model ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const j = await r.json() as { choices?: Array<{ message?: { content?: string }; finish_reason?: string }>; timings?: Completion['stats'] };
  const c = (j.choices || [])[0] || {}; if (j.timings) log('read ' + j.timings.prompt_n + ' (reused ' + (j.timings.cache_n || 0) + '), wrote ' + j.timings.predicted_n + ' (' + Math.round(j.timings.predicted_per_second || 0) + '/s)');
  return { text: String((c.message && c.message.content) || ''), finish: String(c.finish_reason || ''), stats: j.timings || null };
}

/** streams: onText(piece) for each piece; return false from it to stop the model early */
export async function stream(model: Model, messages: ChatMsg[], o: CompleteOptions, onText: (piece: string, all: string) => boolean | void): Promise<Completion> {
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), o.timeoutMs ?? 90000);
  const r = await fetch(model.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body(messages, o, true), signal: ac.signal });
  if (!r.ok || !r.body) { clearTimeout(timer); throw new Error('model ' + r.status + ' ' + (await r.text()).slice(0, 200)); }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', text = '', finish = '', stats: Completion['stats'] = null, stopped = false;
  try {
    for (;;) {
      const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue; const d = line.slice(5).trim(); if (d === '[DONE]') continue;
        let j: { choices?: Array<{ delta?: { content?: string }; finish_reason?: string }>; timings?: Completion['stats'] }; try { j = JSON.parse(d); } catch { continue; }
        if (j.timings) stats = j.timings; const ch = (j.choices || [])[0]; if (ch && ch.finish_reason) finish = ch.finish_reason;
        const piece = ch && ch.delta && ch.delta.content; if (piece) { text += piece; if (onText(piece, text) === false) { stopped = true; ac.abort(); break; } }
      }
      if (stopped) break;
    }
  } catch (e) { if (!stopped) throw e; } finally { clearTimeout(timer); }
  if (stats) log('read ' + stats.prompt_n + ' (reused ' + (stats.cache_n || 0) + '), wrote ' + stats.predicted_n + ' (' + Math.round(stats.predicted_per_second || 0) + '/s)');
  return { text, finish: stopped ? 'stopped' : finish, stats };
}

/** the first JSON object in a model's answer (small models wrap it in prose or a code fence sometimes) */
export function parseJson<T>(text: string): T | null {
  const s = String(text || '').replace(/```(?:json)?/gi, ''); const a = s.indexOf('{'); if (a < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let i = a; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === '{') depth++; else if (c === '}') { depth--; if (!depth) { try { return JSON.parse(s.slice(a, i + 1)) as T; } catch { return null; } } }
  }
  return null;
}
