import { Turns } from './turns.ts';
import path from 'node:path';
import fs from 'node:fs';
/* The two models every persona shares: the chat model (pat-intelligence-v1, made from Ministral 3 8B) and bge-m3 (embeddings,
   for knowledge and memory search). One process each, started on demand (inference/model.ts). Both personas use the same
   loaded model one answer at a time, so a second persona never costs a second copy of the 5 GB weights. */
import { slotFor } from './slots.ts';
import { Model, MAX_IDLE_SECONDS } from './model.ts';
import { log, HOME, type Config } from '../config.ts';
import { adapterSpecs, loraArgs, loraDefaults, type AdapterSpec } from './adapters.ts';

export interface Runtime {
  cfg: () => Config;
  chat: Model;
  embed: Model;
  /** a bge-m3 vector (1,024 numbers) for a text; loads bge-m3 for a moment if needed */
  embedText(text: string): Promise<number[]>;
  /** the prompt the keep-hot heartbeat runs (the persona's last one), so it stays in llama.cpp's cache */
  keepHot(messages: Array<{ role: string; content: string }>): void;
  /** unload everything (Ctrl-C, or the service stopping) */
  stop(): void;
  /** (Félix plan 6.6) the World Persona and Félix take turns on the chat model (inference/turns.ts) */
  turns: Turns;
  /** (§27) the per-subject adapters loaded at scale 0, in llama.cpp's order, and whether an always-on "lora" comes first */
  adapters: AdapterSpec[]; legacyLora: boolean;
}

export function createRuntime(cfg: () => Config): Runtime {
  const C = cfg();
  const common = ['-ngl', '99', '-t', String(C.threads), '--no-webui'];
  // (4.4: one slot of 10,240 tokens, and --cache-ram 256 to keep the other language's instructions in RAM — its 8 GB default
  // had pushed the Mac into swap.) 4.5: four slots instead (below), so the instructions of each language / persona stay in a
  // slot of their own, and --cache-ram is off.
  // --spec-type ngram-simple: text the model is about to repeat (a file it rewrites, a block it edits, code it quotes) is
  // guessed from the conversation and checked in one go: code rewrites 17.8 → 40.5 tokens/s on the M4, normal answers
  // unchanged, no extra memory (a 3B draft model was slower here: the M4's memory bandwidth is the limit).
  // (4.5) SIX slots sharing one pool of 20,480 tokens (-kvu, unified KV cache): llama.cpp sends each request to the slot whose
  // cached prompt is the closest, so the human persona's quick yes/no checks (Nexus's greeting / tone / router reads) each keep
  // their own slot and no longer push his chat prompt out of the cache — on this M4, prompts are read at ~200 tokens/s
  // whatever the batch or KV settings (measured), so a re-read cost seconds per message. One request can still use up to the
  // whole pool (PatCode's long prompts). About +0.7 GB of KV cache (q8) over 4.4. Each family of prompt is pinned to its own
  // slot (inference/slots.ts); llama.cpp's RAM prompt cache (--cache-ram) is off: with it, a pinned slot lost its cache as soon
  // as another slot ran (measured: 0 tokens reused instead of 1,495).
  // (the language evaluation's copy uses its own slot folder: it never reads or writes the real service's prepared prompts)
  const slotDir = process.env.PAT_SLOT_DIR || path.join(HOME, 'cache', 'slots'); fs.mkdirSync(slotDir, { recursive: true }); // (4.5: prepared prompts kept on disk between loads)
  // (§27) per-subject adapters, each loaded at scale 0 and turned on per request (inference/adapters.ts); with them, a 7th slot
  // keeps adapter requests' prompts apart (a slot whose adapters change loses its cache). Without them: the same arguments as before
  const adapters = adapterSpecs(C.adapters, (m) => log(m)); if (adapters.length) log('adapters (off until their subject): ' + adapters.map((a) => a.name).join(', '));
  const chat = new Model(C.modelName || 'pat-intelligence-v1', ['-m', C.model, '-c', String(C.ctx * 2), '-np', adapters.length ? '8' : '7', '-kvu', '--slot-save-path', slotDir, '-fa', 'on', '--cache-type-k', 'q8_0', '--cache-type-v', 'q8_0', '--jinja', '--cache-ram', '0', '--spec-type', 'ngram-simple'].concat(loraArgs(C.lora, adapters), C.llamaArgs || [], common), C.chatPort, cfg);
  chat.loraDefaults = loraDefaults(adapters, !!C.lora); // (§27: off unless a request names its subject)
  chat.keepSlots = [0, 1, 2, 4, 5, 6]; chat.slotDir = slotDir; // (Félix's chat, his quick reads, his other jobs, Pat, PatCode: inference/slots.ts)
  const embed = new Model('bge-m3', ['-m', C.embedModel, '--embedding', '--pooling', 'cls', '-c', '1024', '-ub', '1024', '-np', '1'].concat(common), C.embedPort, cfg);
  // (language evaluation, PAT_ATTACH_MODELS=1: use the model servers the real service runs, instead of loading a second copy
  // that doesn't fit beside it in the M4's GPU memory; nothing is saved to or restored from their prompt caches)
  if (process.env.PAT_ATTACH_MODELS === '1') { chat.external = true; embed.external = true; chat.keepSlots = []; chat.port = +(process.env.PAT_ATTACH_CHAT_PORT || 11436); embed.port = +(process.env.PAT_ATTACH_EMBED_PORT || 11437); }
  async function embedText(text: string): Promise<number[]> {
    await embed.ensure(); embed.hold();
    try {
      const r = await fetch(embed.url('/v1/embeddings'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: String(text).slice(0, 2000) }), signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error('embedding ' + r.status);
      const j = await r.json() as { data: Array<{ embedding: number[] }> }; return j.data[0].embedding;
    } finally { embed.release(); }
  }
  /* keep it HOT, not just loaded (Nexus AI's keepHot.ts): macOS evicts a loaded model's weights from memory when other apps
     need it, and the next answer then re-reads gigabytes from disk (seconds). Every 2 minutes, for at most 15 minutes after
     the last message, a real one-token generation through the last prompt used reads every weight and keeps that prompt
     in llama.cpp's cache. After 15 minutes it stops, and the model is unloaded (Model.idle). */
  let hotPrompt: Array<{ role: string; content: string }> | null = null; let beating = false;
  const beat = setInterval(async () => {
    if (beating || !chat.loaded || chat.busy || !hotPrompt || Date.now() - chat.lastUse > MAX_IDLE_SECONDS * 1000) return;
    beating = true;
    try { await fetch(chat.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000), body: JSON.stringify({ messages: hotPrompt, max_tokens: 1, cache_prompt: true, id_slot: slotFor(String((hotPrompt[0] && hotPrompt[0].role === 'system' && hotPrompt[0].content) || '')) }) }); } catch { /* a missed beat */ } finally { beating = false; }
  }, 2 * 60000); beat.unref();
  return { turns: new Turns(), adapters, legacyLora: !!C.lora, cfg, chat, embed, embedText, keepHot: (m) => { hotPrompt = m; }, stop: () => { clearInterval(beat); chat.stop(); embed.stop(); log('models stopped'); } };
}
