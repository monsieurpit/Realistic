/* The bridge to Nexus AI's conversation engine (Pat Intelligence 4.5).
   The human persona keeps Nexus's machinery (its v2 pipeline: router, specialists, meaning hints, quality gates, repeat
   guards, emotional moments, search, sports, prices, maths, knowledge) with Félix's identity and rules in it (see the
   files in ai-engine/ marked "Félix"). Nexus was written for Bun with extensionless imports and a few Bun-only modules,
   so it isn't loaded by Node's type stripping directly: it's bundled once by esbuild (a dev tool PatOS already has) into
   <HOME>/cache/nexus-engine.mjs, outside the repository, and rebuilt automatically when any of its files change.
     - bun:sqlite         → shims/bun-sqlite.ts (Node's own node:sqlite)
     - Ollama             → inference/ollama-compat.ts (the same loaded Ministral model, through an Ollama-style API)
     - its data folders   → <persona dir>/nexus/ (its repeat guard, style memory, diary, prices…), never ~/.nexus-*
   Only the engine's text is Nexus's; everything about WHO answers is Félix's. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { HOME, log } from '../../../config.ts';

export interface NexusSettings { discordUserId?: string; userName?: string; lang?: 'en' | 'fr'; revealed?: boolean; routerVersion?: string; [k: string]: unknown }
export interface NexusDeps {
  threadText: string; factsNote: string; recentLines: string[]; oneShot?: boolean;
  findFacts: (q: string) => Promise<{ text: string; topScore: number; titles: string[] }>;
  shouldSearchWeb: (q: string, topScore: number) => string | false;
  webQuery: (q: string, reason: string) => string;
  budgetNote: (t: string) => string;
  pcFacts: (t: string, wantsBuild: boolean) => string;
}
export interface NexusEngine {
  runV2(prompt: string, settings: NexusSettings, deps: NexusDeps, steps: Array<Record<string, unknown>>, fromMorse?: boolean, force?: { mode: string; reason: string }): Promise<{ content: string; route: { mode: string; reason: string }; sources: string[] } | null>;
  langOf(text: string): string;
  rememberReply(reply: string, authorId?: string): void;
  forgetReplies?(authorId: string): void;
  recentRepliesFor(authorId?: string, extra?: string[]): string[];
  threadFactsNote(messages: string[]): string;
  shouldTriggerLiveWebSearch(q: string, settings: Record<string, unknown>, confidence: number): string | false;
  buildWebSearchQuery(q: string, reason: string): string;
  pcFacts(text: string, wantsBuild: boolean): string;
  budgetNote(text: string): string;
  WARM_SYSTEMS?: string[];
  warmRouter?: () => Promise<void>;
}

const SRC = import.meta.dirname;
const HUMAN = path.join(SRC, '..');
function newest(dir: string): number { let m = 0; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') m = Math.max(m, newest(p)); } else if (e.name.endsWith('.ts')) m = Math.max(m, fs.statSync(p).mtimeMs); } return m; }

let engine: Promise<NexusEngine> | null = null;
export function loadNexus(ollamaUrl: string, modelName: string, dataDir: string): Promise<NexusEngine> {
  if (engine) return engine;
  engine = (async () => {
    const t0 = Date.now();
    const out = path.join(HOME, 'cache', 'nexus-engine.mjs');
    const stamp = crypto.createHash('sha1').update(String(Math.max(newest(SRC), newest(path.join(HUMAN, 'identity')), newest(path.join(HUMAN, 'tools'))))).digest('hex').slice(0, 12);
    let have = ''; try { have = fs.readFileSync(out, 'utf8').slice(0, 200).match(/nexus-stamp:([0-9a-f]+)/)?.[1] || ''; } catch { /* no bundle yet */ }
    if (have !== stamp) {
      // esbuild: PatOS's own (its devDependencies), or the copy install.sh puts in <HOME>/npm when the PatOS folder has none
      const tryReq = (from: string): unknown => { try { return createRequire(from)('esbuild'); } catch { return null; } };
      const esbuild = (tryReq(path.join(SRC, '..', '..', '..', '..', 'package.json')) || tryReq(path.join(HOME, 'npm', 'package.json'))) as { buildSync: (o: Record<string, unknown>) => unknown } | null;
      if (!esbuild) throw new Error('esbuild is missing: run pat-intelligence/install.sh again');
      fs.mkdirSync(path.dirname(out), { recursive: true });
      esbuild.buildSync({
        entryPoints: [path.join(SRC, 'entry.ts')], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'error',
        alias: { 'bun:sqlite': path.join(SRC, 'shims', 'bun-sqlite.ts') }, external: ['nspell', 'dictionary-pl'],
        banner: { js: `// nexus-stamp:${stamp} (built by pat-intelligence/personas/human/nexus/bridge.ts — do not edit)\nimport { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);` }
      });
      log('Nexus engine bundled in ' + (Date.now() - t0) + ' ms');
    }
    // its environment, before any of its modules run: our model, our folders, and none of Nexus's own background jobs
    const d = (n: string): string => path.join(dataDir, n);
    Object.assign(process.env, {
      OLLAMA_BASE_URL: ollamaUrl, OLLAMA_MODEL: modelName, OLLAMA_MODEL_FALLBACK: modelName, OLLAMA_EMBED_MODEL: 'bge-m3', OLLAMA_NUM_CTX: '10240', OLLAMA_MAX_CONCURRENT: '1',
      NEXUS_MEMORY_DIR: d('memory'), NEXUS_ROUTER_DIR: d('router'), NEXUS_LEARNING_DIR: d('learning'), NEXUS_ARCHIVE_DIR: d('archive'), NEXUS_REPLYLOG_DIR: d('replylog'),
      NEXUS_PRICES_DIR: d('prices'), NEXUS_SEARCH_DIR: d('search'), NEXUS_OBSERVATORY_DIR: d('observatory'), NEXUS_IMAGEGEN_DIR: d('images'),
      NEXUS_DIARY_FILE: d('diary.json'), NEXUS_FEELINGS_FILE: d('feelings.json'), NEXUS_LORE_FILE: d('lore.json'), NEXUS_MATCH_MEMORY_FILE: d('matches.json'),
      NEXUS_OPINIONS_FILE: d('opinions.json'), NEXUS_PERSONALITY_FILE: d('personality.json'), NEXUS_STANCES_FILE: d('stances.json'), NEXUS_SERVER_MOMENTS_FILE: d('moments.json'),
      NEXUS_ROAST_MOVES_FILE: d('roast-moves.json'), NEXUS_ROAST_SCORE_FILE: d('roast-score.json'),
      NEXUS_KEEP_HOT: 'off', NEXUS_PRICE_TRACKER: 'off', NEXUS_LEARNING: 'off', NEXUS_OBSERVATORY: 'off', NEXUS_JUDGE: process.env.NEXUS_JUDGE || 'off', NEXUS_PERSONAL_MEMORY: 'off'
    });
    fs.mkdirSync(dataDir, { recursive: true });
    // (node:sqlite prints an "experimental" warning once: not useful in the service log)
    const emit = process.emitWarning; process.emitWarning = ((w: string | Error, ...a: unknown[]) => { if (/SQLite is an experimental/.test(String(w))) return; return (emit as (...x: unknown[]) => void).call(process, w, ...a); }) as typeof process.emitWarning;
    const mod = await import(pathToFileURL(out).href + '?' + stamp) as NexusEngine;
    log('Nexus engine ready (' + (Date.now() - t0) + ' ms)');
    return mod;
  })().catch((e: Error) => { engine = null; throw e; });
  return engine;
}
