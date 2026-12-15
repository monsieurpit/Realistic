/* Pat Intelligence's settings on this Mac: ~/Documents/Projects/PatIntelligence.nosync/config.json (see install.sh), with the
   defaults below. Read again by the relay loop, so a change is picked up without a restart. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { relayKey } from './secrets.ts';
import { parseAdapterEnv } from './inference/adapters.ts';

// (the owner keeps it in Documents › Projects; ".nosync" keeps iCloud from uploading the 10 GB of models or removing them)
export const HOME: string = process.env.PAT_HOME
  || [path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync'), path.join(os.homedir(), 'PatIntelligence')].find((d) => fs.existsSync(d))
  || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');

export interface Config {
  relay: string; key: string; port: number; chatPort: number; embedPort: number;
  idleSeconds: number; keepLoaded?: boolean; ctx: number; threads: number; maxPer10Min: number;
  llama: string; model: string; embedModel: string;
  modelName?: string; lora?: string; llamaArgs?: string[]; seed?: number;
  /** per-subject LoRA adapters, turned on only for their subject's messages (inference/adapters.ts): { pitcode: file } */
  adapters?: Record<string, unknown>; adapterForce?: string;
  linuxModels?: boolean; linuxModelsGB?: number;
  /** (4.5) where the human persona keeps its life: memories, emotions, relationships. Default: <HOME>/persona */
  personaDir?: string;
  /** (4.5) the human persona's private thinking pass before each reply: 'deep' (default) or 'fast' (skipped for short chat) */
  cognition?: 'deep' | 'fast';
  /** (4.5) an optional Tavily key for web search (keyless otherwise) */
  tavilyKey?: string;
}

const DEFAULTS: Config = {
  relay: '', key: '', port: 11435, chatPort: 11436, embedPort: 11437, idleSeconds: 60, ctx: 10240, threads: 4, maxPer10Min: 60,
  llama: path.join(HOME, 'llama', 'llama-server'), model: path.join(HOME, 'models', 'pat-intelligence-v1.gguf'), embedModel: path.join(HOME, 'models', 'bge-m3-q8_0.gguf')
};

/* config.json may also name the model ("model", "modelName") and a LoRA adapter laid over it ("lora": a GGUF adapter file,
   see docs/PAT-INTELLIGENCE.md › Fine-tuning). Rollback: remove "lora" (and "modelName"), and pat-intelligence-v1 is back.
   For the benchmark (pat-intelligence/eval/bench.ts), a second copy can run beside the real one: PAT_MODEL, PAT_LORA,
   PAT_MODEL_NAME, PAT_PORT (its test API; the two llama-servers use the next two ports) and PAT_NO_RELAY=1. */
let KEY: string | null = null;
export function config(): Config {
  let c: Partial<Config> = {}; try { c = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')); } catch { /* no file yet: the defaults */ }
  const o: Config = Object.assign({}, DEFAULTS, c); const e = process.env;
  if (e.PAT_MODEL) o.model = e.PAT_MODEL;
  if (e.PAT_LORA !== undefined) o.lora = e.PAT_LORA;
  if (e.PAT_MODEL_NAME) o.modelName = e.PAT_MODEL_NAME;
  if (e.PAT_ADAPTERS !== undefined) o.adapters = parseAdapterEnv(e.PAT_ADAPTERS); // (the benchmark's copy: PAT_ADAPTERS="" means none)
  if (e.PAT_ADAPTER_FORCE) o.adapterForce = e.PAT_ADAPTER_FORCE;
  if (e.PAT_PORT) { o.port = +e.PAT_PORT; o.chatPort = o.port + 1; o.embedPort = o.port + 2; }
  if (e.PAT_NO_RELAY) { o.relay = ''; o.maxPer10Min = 100000; }
  // (Phase 0, security) the relay key comes from the macOS Keychain; a key still in config.json is moved there once
  if (o.relay) { if (KEY === null) KEY = relayKey(path.join(HOME, 'config.json'), c.key, log); o.key = KEY; }
  if (e.PAT_LLAMA_ARGS) o.llamaArgs = e.PAT_LLAMA_ARGS.split(' ').filter(Boolean); // (a model's own options, e.g. --reasoning-budget 0)
  if (e.PAT_IDLE) o.idleSeconds = +e.PAT_IDLE;
  if (e.PAT_SEED) o.seed = +e.PAT_SEED; // (the same seed gives the same answers: for comparing models)
  if (e.PAT_PERSONA_DIR) o.personaDir = e.PAT_PERSONA_DIR;
  if (e.PAT_COGNITION === 'fast' || e.PAT_COGNITION === 'deep') o.cognition = e.PAT_COGNITION;
  return o;
}

export const log = (...a: unknown[]): void => console.log(new Date().toISOString().slice(11, 19), ...a);
export const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
