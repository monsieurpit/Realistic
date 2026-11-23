/* PitCode's own checker (4.2 beta 2): sources/PitCode, put there by install.sh. Used by the assistant persona to check, repair
   and run the PitCode it writes before the person sees it. */
import { SLOT } from '../../inference/slots.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { HOME } from '../../config.ts';
import * as brain from './brain.ts';
import type { Model } from '../../inference/model.ts';

const errText = (e: unknown): string => { const x = e as { stdout?: unknown; stderr?: unknown }; return String(x.stdout || '') + String(x.stderr || ''); };

export const pitcode = {
  cli: [path.join(HOME, 'sources', 'PitCode', 'release', 'pitcode-cli.js')].find((f) => fs.existsSync(f)),
  available(): boolean { return !!this.cli; },
  firstError(blocks: string[]): string | null {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pat-pit-'));
    try {
      for (const code of blocks) {
        const f = path.join(dir, 'answer.pit'); fs.writeFileSync(f, code);
        try { execFileSync(process.execPath, [this.cli!, 'check', f], { timeout: 8000, stdio: 'pipe' }); }
        catch (e) { const msg = errText(e); const line = msg.split('\n').find((l) => /error/i.test(l)); if (line) return line.replace(f, 'line').replace(/^.*?answer\.pit:/, 'line ').trim(); }
      }
      return null;
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  },
  // PitCode repairs what it is sure about (pitcode fix --all), and one thing it can't: a function declared with pit
  fixAll(code: string): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pat-pit-'));
    try { const f = path.join(dir, 'answer.pit'); fs.writeFileSync(f, code); try { execFileSync(process.execPath, [this.cli!, 'fix', '--all', f], { timeout: 8000, stdio: 'pipe' }); } catch { /* fix reports what it can't fix: the file is read anyway */ }
      return brain.jsToPit(brain.undoRedeclare(fs.readFileSync(f, 'utf8').replace(/([=+\-*\/(,]\s*|\bsay\s+|\bback\s+)pit\s+(?=[A-Za-z_])/g, '$1')).replace(/^(\s*)pit\s+([A-Za-z_]\w*)\s*\(([^)\n]*)\)\s*=>/gm, '$1$2($3) =>').replace(/^(\\s*)(?:let|const|var|list|array|int|integer|string|str|num|number|dict|map|set|float|double|bool|boolean|auto)\\s+([A-Za-z_]\\w*)\\s*=(?!=)/gm, '$1pit $2 =')); } // (and let/const/list x = is pit x =; and JavaScript's operators)
    catch { return code; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  },
  // what a program prints (not one that reads input, files or the network: those aren't run)
  run(code: string): string | null {
    if (/\bask\s*\(|\bwait\b|fetch|file|read|write|args|serve|socket/i.test(code)) return null;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pat-pit-'));
    try { const f = path.join(dir, 'answer.pit'); fs.writeFileSync(f, code); return execFileSync(process.execPath, [this.cli!, f], { timeout: 3000, stdio: 'pipe', encoding: 'utf8' }).trim(); }
    catch { return null; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
};

/* does what a program printed do what was asked? (a short yes/no from the model, at temperature 0) */
export async function judge(chat: Model, request: string, printed: string): Promise<boolean> {
  try {
    const r = await fetch(chat.url('/v1/chat/completions'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20000), body: JSON.stringify({ temperature: 0, max_tokens: 3, cache_prompt: true, id_slot: SLOT.assistant, messages: [{ role: 'system', content: 'You check programs. Answer only YES or NO.' }, { role: 'user', content: 'Request: ' + String(request).slice(0, 400) + '\nThe program printed exactly:\n' + printed.slice(0, 400) + '\nIs that the output the request asks for? YES or NO.' }] }) });
    const j = await r.json() as { choices?: Array<{ message?: { content?: string } }> };
    return !/^\s*no/i.test(((j.choices || [])[0] || {}).message ? String(j.choices![0].message!.content) : 'yes');
  } catch { return true; } // (no answer: the code stays as it was)
}
