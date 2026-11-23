// Text inside pictures (2026-10-25, plan item 6): screenshots of chats, tables, memes with captions, scoreboards, menus. The
// vision model (2B) sees the picture but misreads words; macOS's own text recognition (Apple Vision, image-service/ocr.swift,
// compiled once to ~/.nexus-ocr/ocr) reads them in ~0.3 s with no model, no API and no memory of its own. Pure addition: the
// vision description stays, the exact words are put next to it.

import { spawn } from 'child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { join } from 'path';

const BIN = process.env.NEXUS_OCR_BIN || join(homedir(), '.nexus-ocr', 'ocr');
export const ocrAvailable = () => existsSync(BIN);

/** The text in a base64 image ("" when none / the tool isn't there). */
export async function readImageText(base64: string, mime = 'image/png', timeoutMs = 12_000): Promise<string> {
  if (!ocrAvailable() || !base64) return '';
  const dir = mkdtempSync(join(tmpdir(), 'nexus-ocr-'));
  try {
    const ext = /jpe?g/.test(mime) ? 'jpg' : /webp/.test(mime) ? 'webp' : /gif/.test(mime) ? 'gif' : 'png';
    const file = join(dir, `i.${ext}`);
    writeFileSync(file, Buffer.from(base64, 'base64'));
    const out = await new Promise<string>((resolve) => {
      const p = spawn(BIN, [file], { stdio: ['ignore', 'pipe', 'ignore'] });
      let buf = '';
      p.stdout.on('data', (d) => (buf += d));
      const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } resolve(''); }, timeoutMs);
      p.on('exit', () => { clearTimeout(timer); resolve(buf); });
      p.on('error', () => { clearTimeout(timer); resolve(''); });
    });
    try { return String(JSON.parse(out).text || ''); } catch { return ''; }
  } finally {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ }
  }
}

/** Is it worth showing? A few real words, not UI noise or a single stray letter. */
export function usefulText(raw: string): string {
  const lines = (raw || '').split('\n').map((l) => l.trim()).filter((l) => l.length >= 2 && /\p{L}{2,}/u.test(l));
  const text = lines.join('\n');
  const words = (text.match(/\p{L}{2,}/gu) || []).length;
  return words >= 3 ? text.slice(0, 1200) : '';
}

/** The note for the model: the exact words in the picture, so it can quote and react instead of guessing. */
export function ocrNote(text: string): string {
  const t = usefulText(text);
  return t ? `\nTEXT WRITTEN IN THE PICTURE (read exactly by text recognition — trust this over your own reading of the words; quote it if it helps):\n${t}` : '';
}
