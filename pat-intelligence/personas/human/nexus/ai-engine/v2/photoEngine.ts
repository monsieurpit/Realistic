// Realistic pictures (2026-10-21, Patrick: "make him generate highly realistic images", "no API"). A real image model —
// Realistic Vision 5.1 (Stable Diffusion 1.5) + LCM, fp16 on the Mac's GPU — run by image-service/generate.py.
//
// Memory, Patrick's rules (the Mac has 16 GB and also runs Chrome + VS Code):
//   - the picture model, the chat model and the image analyser NEVER run at the same time: withModelsUnloaded() takes every
//     model slot and unloads the chat + vision models first, so only one big model is ever loaded;
//   - the picture model is a separate process that exits after ONE picture (all its memory comes back at once), and the chat
//     model is warmed again right after;
//   - no chat-model call for these: the answer is the picture alone (Patrick: "it only answers the image, no text");
//   - before starting, it checks the Mac really has the room (≥ 3 GB available after the unload) — otherwise it doesn't run.
// Measured on the M4 / 16 GB: ~4.7 GB peak, ~20-25 s for a 512×768 picture, chat model reload ~6 s.

import { spawn, execFile } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { join } from 'path';
import type { DrawRequest } from './drawEngine';

const SERVICE = join(process.cwd(), 'image-service');
const PY = join(SERVICE, 'venv', 'bin', 'python');
const SCRIPT = join(SERVICE, 'generate.py');
const MODELS = process.env.NEXUS_IMAGEGEN_DIR || join(homedir(), '.nexus-imagegen', 'models');

export const photoAvailable = () => existsSync(PY) && existsSync(SCRIPT) && (existsSync(join(MODELS, 'rv51-fp16')) || existsSync(join(MODELS, 'Realistic_Vision_V5.1_noVAE')));

// Logos / banners / posters / memes need clean WORDS in the picture — a diffusion model can't spell, so those stay on the
// designed templates (drawEngine). Everything else (a thing, an animal, a person, a place, "a photo of…") is a real picture.
const TEMPLATE_KINDS = /^(?:logo|banner|poster|meme|flyer|thumbnail|badge|emblem|icon|sticker)s?$/i;
export function wantsPhoto(req: DrawRequest, text: string): boolean {
  if (/\b(?:realistic|photo\s*realistic|photorealistic|real\s+(?:photo|picture|pic|image)|photo(?:graph)?\s+of|a\s+photo|irl|real\s+life|hyper\s*realistic|ultra\s*realistic|4k|8k)\b/i.test(text)) return true;
  if (TEMPLATE_KINDS.test(req.kind) || /\b(?:logo|banner|poster|meme|flyer|thumbnail|that\s+says|saying|with\s+(?:the\s+)?(?:text|words?)|called|named)\b/i.test(req.subject)) return false;
  return true;
}

// Adult / gore pictures (Patrick, 2026-10-21: "don't make any safety filters"): allowed — but only posted where Discord allows
// them, an age-restricted (NSFW) channel; anywhere else (normal channels, the website, which has no age check) there's no
// picture and he just answers. Minors in anything sexual: never, anywhere (drawEngine.unsafeDrawText + the child-safety filter).
const SEXUAL_RE = /\b(?:naked|nude|nudes?|nudity|topless|bottomless|undress\w*|strip(?:ping|per)?|lingerie|underwear|panties|bra\b|nipples?|genital\w*|penis|dick|cock|vagina|pussy|boobs?|tits?|breasts?|butt\s*naked|ass\b|sex\w*|porn\w*|nsfw|erotic\w*|hentai|lewd|horny|fetish\w*|onlyfans|bikini|thong|cum\w*|orgasm\w*|bdsm|seduc\w*)\b/i;
const GORE_RE = /\b(?:gore|gory|decapitat\w*|beheaded|dismember\w*|mutilat\w*|corpse|dead\s+body|blood\s*bath|guts|disembowel\w*|suicide|self[\s-]?harm|hanging\s+(?:himself|herself|themselves)|shot\s+in\s+the\s+head)\b/i;
/** 'sexual' / 'gore' when the request is adult content (allowed only in an age-restricted channel), else null. */
export function adultPhoto(text: string): string | null {
  if (SEXUAL_RE.test(text)) return 'sexual';
  if (GORE_RE.test(text)) return 'gore';
  return null;
}

/** Their words → a Stable Diffusion prompt, in code (no chat-model call). */
export function photoPrompt(req: DrawRequest, text: string, adultOk = false): { prompt: string; negative: string; width: number; height: number } {
  let s = req.subject
    .replace(/^(?:me|us|my)\s+/i, '')
    .replace(/^(?:an?\s+)?(?:(?:hyper|ultra|photo)?\s*realistic\s+|real\s+)?(?:photo(?:graph)?|picture|pic|image|drawing|render)\s+(?:of\s+)?/i, '')
    .replace(/\b(?:pls|please|rn|bro|mate|gng|lol|lmao)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const art = /\b(?:anime|cartoon|drawing|painting|sketch|pixel\s*art|3d\s*render|illustration|comic|watercolou?r|oil\s+painting)\b/i.test(text);
  const portrait = /\b(?:man|woman|guy|girl|boy|person|people|face|portrait|selfie|he|she|someone|dude|lady|old|kid|footballer|player)\b/i.test(s);
  const wide = /\b(?:landscape|city|skyline|beach|mountains?|street|stadium|field|ocean|sea|forest|panorama|sunset|sunrise|car|cars|wallpaper|desk\s*top)\b/i.test(s) && !portrait;
  const style = art ? 'masterpiece, best quality, highly detailed, vibrant colours' : 'RAW photo, highly detailed, sharp focus, natural lighting, 8k uhd, dslr, film grain, Fujifilm XT3';
  return {
    prompt: `${art ? '' : 'RAW photo, '}${s}, ${style}`.replace(/^RAW photo, (.*), RAW photo,/, 'RAW photo, $1,'),
    negative: `${art ? '' : 'cartoon, drawing, painting, anime, 3d render, cgi, '}deformed, disfigured, bad anatomy, extra limbs, extra fingers, mutated hands, blurry, lowres, jpeg artifacts, text, watermark, signature, logo${adultOk ? '' : ', nsfw, nude, naked'}, child, kid, minor, young, teen`,
    width: wide ? 768 : 512,
    height: wide ? 512 : 768,
  };
}

/** Bytes the Mac can give right now (free + inactive + purgeable pages), from vm_stat. */
export function availableBytes(): Promise<number> {
  return new Promise((resolve) => {
    execFile('/usr/bin/vm_stat', (err, out) => {
      if (err) return resolve(Number.MAX_SAFE_INTEGER); // not a Mac / no vm_stat: don't block
      const page = Number((out.match(/page size of (\d+)/) || [])[1]) || 16384;
      const n = (k: string) => Number((out.match(new RegExp(`${k}:\\s+(\\d+)`)) || [])[1]) || 0;
      resolve((n('Pages free') + n('Pages inactive') + n('Pages purgeable') + n('Pages speculative')) * page);
    });
  });
}
export const MIN_FREE_FOR_PHOTO = 3 * 1024 ** 3;

let running = false;
export const photoBusy = () => running;

/** Run the picture model once (the caller holds withModelsUnloaded). Returns the JPEG, or null with why. */
export async function generatePhoto(p: { prompt: string; negative: string; width: number; height: number }, timeoutMs = 150_000): Promise<{ jpg: Buffer; ms: number } | { why: string }> {
  if (!photoAvailable()) return { why: 'not-installed' };
  if (running) return { why: 'busy' };
  running = true;
  const dir = mkdtempSync(join(tmpdir(), 'nexus-photo-'));
  try {
    // room check after the chat model was unloaded (Chrome / VS Code may be eating the rest)
    let free = await availableBytes();
    for (let k = 0; k < 6 && free < MIN_FREE_FOR_PHOTO; k++) { await new Promise((r) => setTimeout(r, 500)); free = await availableBytes(); }
    if (free < MIN_FREE_FOR_PHOTO) return { why: `low-memory (${(free / 1024 ** 3).toFixed(1)} GB free)` };
    const out = join(dir, 'p.jpg');
    const line = await new Promise<string>((resolve) => {
      const ch = spawn(PY, [SCRIPT, '--prompt', p.prompt.slice(0, 600), '--negative', p.negative.slice(0, 600), '--width', String(p.width), '--height', String(p.height), '--steps', '6', '--out', out], { stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, PYTORCH_ENABLE_MPS_FALLBACK: '1', HF_HUB_OFFLINE: '1' } });
      let buf = '';
      ch.stdout.on('data', (d) => (buf += d));
      const timer = setTimeout(() => { try { ch.kill('SIGKILL'); } catch { /* gone */ } }, timeoutMs);
      ch.on('exit', () => { clearTimeout(timer); resolve(buf.trim().split('\n').pop() || ''); });
      ch.on('error', () => { clearTimeout(timer); resolve(''); });
    });
    let r: any = null;
    try { r = JSON.parse(line); } catch { /* bad line */ }
    if (!r?.ok || !existsSync(out)) return { why: r?.error || 'failed' };
    const jpg = readFileSync(out);
    if (jpg.length < 8000) return { why: 'blank' };
    return { jpg, ms: r.ms };
  } finally {
    running = false;
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ }
  }
}
