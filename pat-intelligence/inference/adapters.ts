/* Per-subject LoRA adapters (docs/PAT-INTELLIGENCE.md §27): each adapter is trained on one subject only, loaded once beside
   pat-intelligence-v1 at scale 0, and turned on per request, only for the messages of its subject. Every other request
   (Félix, the World Persona, Léo, warm-ups, any message outside a subject) names no adapter and runs plain v1: llama.cpp skips
   an adapter at scale 0 entirely, so those answers are the same as without adapters.
   config.json: "adapters": { "pitcode": "/path/pitcode.gguf" }   (or { "pitcode": { "file": "...", "scale": 1 } })
   For the benchmark's own copy: PAT_ADAPTERS="pitcode=/path.gguf,swe=/path.gguf"; PAT_ADAPTER_FORCE=pitcode puts one adapter
   on every assistant message (the worst case: how much it changes everything else).
   Rollback: remove "adapters" from config.json, and the server starts exactly as before. */
import fs from 'node:fs';

/** studio: also used in PatCode (multi-turn tool calls). Off unless config.json says so ("studio": true) or PAT_ADAPTER_STUDIO=1:
    the PitCode adapter is trained on single answers of the code specialist only, so PatCode is outside what it learned until the
    studio benchmark shows it helps there */
export interface AdapterSpec { name: string; file: string; scale: number; studio: boolean }
/** the subjects, in the order their adapters are loaded (llama.cpp numbers adapters in that order) */
export const SUBJECTS = ['pitcode', 'swe', 'patos', 'general'] as const;

/** the adapters to load: known subjects only, files that exist, paths llama.cpp's --lora-scaled can read (no ':' or ',') */
export function adapterSpecs(conf: unknown, warn: (m: string) => void = () => {}): AdapterSpec[] {
  if (!conf || typeof conf !== 'object') return [];
  const out: AdapterSpec[] = [];
  for (const name of SUBJECTS) {
    const v = (conf as Record<string, unknown>)[name]; if (v == null || v === '') continue;
    const file = typeof v === 'string' ? v : String((v as { file?: string }).file || '');
    const raw = typeof v === 'object' ? Number((v as { scale?: number }).scale ?? 1) : 1;
    const scale = Number.isFinite(raw) && raw > 0 && raw <= 2 ? raw : 1;
    const studio = (typeof v === 'object' && (v as { studio?: boolean }).studio === true) || process.env.PAT_ADAPTER_STUDIO === '1';
    if (/[:,]/.test(file)) { warn('adapter ' + name + ' left out: its path has a ":" or ","'); continue; }
    if (!fs.existsSync(file)) { warn('adapter ' + name + ' left out: no file at ' + file); continue; }
    out.push({ name, file, scale, studio });
  }
  for (const k of Object.keys(conf as object)) if (!(SUBJECTS as readonly string[]).includes(k)) warn('adapter "' + k + '" ignored: not a known subject (' + SUBJECTS.join(', ') + ')');
  return out;
}
/** "pitcode=/a.gguf,swe=/b.gguf" (PAT_ADAPTERS) → { pitcode: "/a.gguf", swe: "/b.gguf" } */
export function parseAdapterEnv(s: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const part of String(s || '').split(',')) { const i = part.indexOf('='); if (i > 0) o[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
  return o;
}

/** llama-server arguments: the always-on legacy "lora" first (scale 1), then each subject adapter at scale 0 */
export function loraArgs(legacy: string | undefined, specs: AdapterSpec[]): string[] {
  if (!specs.length) return legacy ? ['--lora', legacy] : []; // (exactly the arguments the server had before adapters)
  const a: string[] = ['--lora-init-without-apply'];
  if (legacy) a.push('--lora-scaled', legacy + ':1');
  for (const s of specs) a.push('--lora-scaled', s.file + ':0');
  return a;
}

/** which subject a message belongs to, or null (plain v1). Only subjects that have an adapter loaded can be chosen.
    pitcode: exactly the prompt it was trained on, the code specialist with the PitCode cheat sheet (brain.build sets m.pitcode);
    PatCode only for adapters loaded with studio (studioOk). */
export function subjectFor(m: { studio?: boolean; specialist?: string; query?: string; pitcode?: boolean; aboutPatOS?: boolean; facts?: Array<{ kind?: string; score?: number }> }, ctx: { project?: { language?: string } } | undefined, loaded: string[], force?: string, studioOk: string[] = []): string | null {
  const has = (n: string) => loaded.includes(n);
  if (force) return has(force) ? force : null;
  let want: string | null = null;
  if (m.studio) { want = ctx && ctx.project && ctx.project.language === 'web' ? 'swe' : 'pitcode'; if (!studioOk.includes(want)) return null; } // (PatCode: PitCode, unless the project is HTML + JavaScript)
  else if (m.specialist === 'code') want = m.pitcode ? 'pitcode' : 'swe';
  // patos (2026-12-17): only a message about PatOS (its words, or a PatOS document that matches it closely), never a weather or
  // maths question that happened to find a PatOS page at 0.5 (the first PatOS gate: a Québec weather question went to the adapter)
  else if (m.specialist !== 'maths' && (m.aboutPatOS || (m.facts || []).some((f) => f.kind === 'patos' && (f.score ?? 0) >= 0.7))) want = 'patos';
  if (want && has(want)) return want;
  return has('general') && !m.studio && m.specialist !== 'code' ? 'general' : null;
}

/** the request's "lora" list (llama-server: adapters not listed run at scale 0), or null for plain v1 */
/** (§27) what every request gets unless it names its subject: each subject adapter at scale 0 (an always-on "lora" stays
 *  at 1). Measured on llama.cpp build 12426: --lora-init-without-apply still leaves the adapters at scale 1, and a request
 *  without a "lora" field uses those scales, so without this the adapter would be ON for every message (Félix included).
 *  The server sets these as its defaults when it loads (model.ts) and checks they took. */
export function loraDefaults(specs: AdapterSpec[], legacy: boolean): Array<{ id: number; scale: number }> {
  if (!specs.length) return [];
  const base = legacy ? 1 : 0; const l = specs.map((_, i) => ({ id: base + i, scale: 0 }));
  if (legacy) l.unshift({ id: 0, scale: 1 });
  return l;
}
export function loraRequest(subject: string | null, specs: AdapterSpec[], legacy: boolean): Array<{ id: number; scale: number }> | null {
  if (!subject) return null;
  const i = specs.findIndex((s) => s.name === subject); if (i < 0) return null;
  const base = legacy ? 1 : 0; const l = [{ id: base + i, scale: specs[i].scale }];
  if (legacy) l.unshift({ id: 0, scale: 1 });
  return l;
}
