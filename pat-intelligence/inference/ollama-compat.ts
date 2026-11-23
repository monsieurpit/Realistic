/* An Ollama-compatible API on this Mac (127.0.0.1 only), backed by Pat Intelligence's own llama-servers (4.5).
   The human persona runs Nexus AI's conversation engine (personas/human/nexus), which was built to talk to Ollama
   (localLlmClient.ts: /api/chat, /api/generate, /api/embed, /api/tags, /api/ps). Instead of rewriting that client, this
   answers those calls with the model already loaded for Pat: pat-intelligence-v1 (Ministral 3 8B) for chat, bge-m3 for
   embeddings. One process, one copy of the weights, the same one-answer-at-a-time rule.
     POST /api/chat       { model, messages, stream?, options: { temperature, num_predict, top_p, top_k, stop, repeat_penalty, seed }, format? }
     POST /api/generate   { prompt: '' } → loads the model (Ollama's warm-up); { prompt } → one completion
     POST /api/embed      { input: string | string[] } → { embeddings }     (and the older /api/embeddings { prompt } → { embedding })
     GET  /api/tags, /api/ps   what's available and what's loaded */
import http from 'node:http';
import type { Runtime } from './runtime.ts';
import { log } from '../config.ts';
import { slotFor } from './slots.ts';

interface OllamaOptions { temperature?: number; num_predict?: number; top_p?: number; top_k?: number; stop?: string[]; repeat_penalty?: number; seed?: number }
interface OllamaChat { model?: string; messages?: Array<{ role: string; content: string }>; prompt?: string; system?: string; stream?: boolean; options?: OllamaOptions; format?: string | object; input?: string | string[] }

const readBody = (req: http.IncomingMessage): Promise<string> => new Promise((ok, bad) => { let s = ''; req.on('data', (d: Buffer) => { s += d; if (s.length > 2e6) req.destroy(); }); req.on('end', () => ok(s)); req.on('error', bad); });
const json = (res: http.ServerResponse, code: number, v: unknown): void => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)); };

function llamaBody(j: OllamaChat, stream: boolean): Record<string, unknown> {
  const o = j.options || {};
  const messages = j.messages || [...(j.system ? [{ role: 'system', content: j.system }] : []), { role: 'user', content: String(j.prompt || '') }];
  const b: Record<string, unknown> = { messages, stream, cache_prompt: true, temperature: o.temperature ?? 0.7, max_tokens: o.num_predict ?? 400, top_p: o.top_p ?? 0.95 };
  if (o.top_k != null) b.top_k = o.top_k; if (o.stop && o.stop.length) b.stop = o.stop.slice(0, 4);
  if (o.repeat_penalty != null) b.repeat_penalty = o.repeat_penalty; if (o.seed != null) b.seed = o.seed;
  b.id_slot = slotFor(String((messages[0] && messages[0].role === 'system' && messages[0].content) || '')); // (inference/slots.ts)
  if (j.format === 'json') b.response_format = { type: 'json_object' };
  else if (j.format && typeof j.format === 'object') b.response_format = { type: 'json_object', schema: j.format };
  return b;
}
const ns = (ms: number): number => Math.round(ms * 1e6);
function finalFields(model: string, t0: number, timings: Record<string, number> | null, finish: string): Record<string, unknown> {
  const t = timings || {};
  if (process.env.PAT_DEBUG) log('ollama-compat: read ' + (t.prompt_n || 0) + ' (' + Math.round(t.prompt_ms || 0) + ' ms, reused ' + (t.cache_n || 0) + '), wrote ' + (t.predicted_n || 0) + ' (' + Math.round(t.predicted_ms || 0) + ' ms), total ' + (Date.now() - t0) + ' ms');
  return { model, created_at: new Date().toISOString(), done: true, done_reason: finish === 'length' ? 'length' : 'stop', total_duration: ns(Date.now() - t0), load_duration: 0, prompt_eval_count: t.prompt_n || 0, prompt_eval_duration: ns(t.prompt_ms || 0), eval_count: t.predicted_n || 0, eval_duration: ns(t.predicted_ms || 0) };
}

export function startOllamaCompat(rt: Runtime, port: number): http.Server {
  const server = http.createServer(async (req, res) => {
    const ip = req.socket.remoteAddress || ''; if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip)) { res.writeHead(403); return res.end(); }
    const name = rt.chat.name;
    try {
      if (req.method === 'GET' && req.url === '/api/tags') return json(res, 200, { models: [{ name, model: name }, { name: 'bge-m3', model: 'bge-m3' }] });
      if (req.method === 'GET' && req.url === '/api/ps') return json(res, 200, { models: rt.chat.loaded ? [{ name, model: name, size: 5.2e9, size_vram: 5.2e9 }] : [] });
      if (req.method !== 'POST') { res.writeHead(404); return res.end(); }
      const j = JSON.parse((await readBody(req)) || '{}') as OllamaChat;
      if (req.url === '/api/embed' || req.url === '/api/embeddings') {
        const inputs = Array.isArray(j.input) ? j.input : [String(j.input ?? j.prompt ?? '')];
        const embeddings: number[][] = []; for (const t of inputs) embeddings.push(await rt.embedText(t));
        return json(res, 200, req.url === '/api/embed' ? { model: 'bge-m3', embeddings } : { embedding: embeddings[0] });
      }
      if (req.url === '/api/generate' && !String(j.prompt || '').trim()) { await rt.chat.ensure(); return json(res, 200, { model: name, done: true, done_reason: 'load', response: '' }); } // (Ollama's "load it")
      if (req.url !== '/api/chat' && req.url !== '/api/generate') { res.writeHead(404); return res.end(); }
      const t0 = Date.now(); const stream = j.stream === true;
      if (process.env.PAT_DEBUG) { const m0 = (j.messages && j.messages[0] && j.messages[0].content) || j.system || j.prompt || ''; log('ollama-compat: call [slot ' + slotFor(String((j.messages && j.messages[0] && j.messages[0].role === 'system' && j.messages[0].content) || j.system || '')) + '] ' + String(m0).slice(0, 70).replace(/\n/g, ' ')); }
      await rt.chat.ensure(); rt.chat.hold();
      try {
        const r = await fetch(rt.chat.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(llamaBody(j, stream)), signal: AbortSignal.timeout(180000) });
        if (!r.ok || !r.body) return json(res, 502, { error: 'model ' + r.status + ' ' + (await r.text()).slice(0, 200) });
        const asChat = req.url === '/api/chat';
        if (!stream) {
          const d = await r.json() as { choices?: Array<{ message?: { content?: string }; finish_reason?: string }>; timings?: Record<string, number> };
          const c = (d.choices || [])[0] || {}; const text = String((c.message && c.message.content) || '');
          return json(res, 200, { ...(asChat ? { message: { role: 'assistant', content: text } } : { response: text }), ...finalFields(name, t0, d.timings || null, String(c.finish_reason || '')) });
        }
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
        const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', finish = '', timings: Record<string, number> | null = null;
        for (;;) {
          const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!line.startsWith('data:')) continue; const dd = line.slice(5).trim(); if (dd === '[DONE]') continue;
            let k: { choices?: Array<{ delta?: { content?: string }; finish_reason?: string }>; timings?: Record<string, number> }; try { k = JSON.parse(dd); } catch { continue; }
            if (k.timings) timings = k.timings; const ch = (k.choices || [])[0]; if (ch && ch.finish_reason) finish = ch.finish_reason;
            const piece = ch && ch.delta && ch.delta.content;
            if (piece) res.write(JSON.stringify(asChat ? { model: name, created_at: new Date().toISOString(), message: { role: 'assistant', content: piece }, done: false } : { model: name, response: piece, done: false }) + '\n');
          }
        }
        res.end(JSON.stringify({ ...(asChat ? { message: { role: 'assistant', content: '' } } : { response: '' }), ...finalFields(name, t0, timings, finish) }) + '\n');
      } finally { rt.chat.release(); }
    } catch (e) { log('ollama-compat:', (e as Error).message); if (!res.headersSent) json(res, 500, { error: String((e as Error).message) }); else res.end(); }
  });
  server.listen(port, '127.0.0.1');
  return server;
}
