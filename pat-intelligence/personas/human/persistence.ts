/* Where the human persona's life is kept on this Mac, and how it's written so it's never half-written.
   <HOME>/persona/ (HOME = ~/Documents/Projects/PatIntelligence.nosync; another place with "personaDir" in config.json):
     memories.jsonl       his autobiographical memory: one memory per line (his starting life, then everything he lives)
     emotions.json        how he feels right now, his mood, the causes, the scars of big events
     relationships.json   the people he talks with on PatOS (by a keyed id, never their account), how things are with them
     journal.md           a readable diary: every new memory, in plain words, newest last (for the owner to read)
     sessions/<id>.json   a privileged conversation's private copy (PatOS system account): thrown away when it's deleted
   Every write goes to a temporary file first and is then renamed over the old one, so a crash never leaves a broken file. */
import fs from 'node:fs';
import path from 'node:path';

export function ensureDir(dir: string): void { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); }

export function writeAtomic(file: string, data: string): void {
  ensureDir(path.dirname(file));
  const tmp = file + '.' + process.pid + '.' + Date.now().toString(36) + '.tmp';
  fs.writeFileSync(tmp, data, { mode: 0o600 }); fs.renameSync(tmp, file);
}
export function readJson<T>(file: string, fallback: T): T {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) as T; } catch { return fallback; }
}
export function writeJson(file: string, value: unknown): void { writeAtomic(file, JSON.stringify(value, null, 1) + '\n'); }

export function readJsonl<T>(file: string): T[] {
  let s = ''; try { s = fs.readFileSync(file, 'utf8'); } catch { return []; }
  const out: T[] = []; for (const line of s.split('\n')) { if (!line.trim()) continue; try { out.push(JSON.parse(line) as T); } catch { /* a damaged line is skipped, the rest is kept */ } }
  return out;
}
export function writeJsonl(file: string, rows: unknown[]): void { writeAtomic(file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')); }
export function appendText(file: string, text: string): void { ensureDir(path.dirname(file)); fs.appendFileSync(file, text, { mode: 0o600 }); }
export function removeFile(file: string): boolean { try { fs.rmSync(file, { force: true }); return true; } catch { return false; } }

/** a conversation id or person id safe to use in a file name */
export const safeId = (s: string): string => String(s || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
