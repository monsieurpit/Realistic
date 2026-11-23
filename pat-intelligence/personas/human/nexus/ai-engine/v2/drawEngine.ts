// Drawing (2026-10-21, Patrick: "make that he can generate images but without any external APIs"). No image model, no API.
// Tested first: letting the 4B model write raw SVG paths gives unrecognisable blobs (a cat that isn't a cat). What it IS good at
// is deciding: so the model only fills a tiny JSON (kind, title, subtitle, colours, which emoji fit the subject, what he says),
// and CODE builds the picture from designed templates (logo / banner / poster / meme / sticker scene) with the system's colour
// emoji as the artwork. Chrome on this Mac turns the SVG into a PNG (one throw-away headless process per picture, so nothing
// stays in memory). Honest limit: the subject is an emoji glyph, not a custom drawing; no photos.

import { spawn } from 'child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

export interface DrawRequest { subject: string; kind: string }

const KIND = '(?:logo|banner|picture|pic|image|photo|photograph|selfie|render|drawing|poster|meme|avatar|pfp|profile\\s+pic(?:ture)?|icon|cartoon|wallpaper|sticker|sketch|illustration|flyer|thumbnail|badge|emblem|mascot|portrait)';
// "draw me a cat", "make a logo for my server", "generate an image of a dragon", "can you design a banner"
const DRAW_VERB_RE = new RegExp(`^(?:(?:hey\\s+|yo\\s+|ok\\s+|bro\\s+|pls\\s+|please\\s+)*(?:nexus[\\s,:!?]+)?)(?:can\\s+(?:you|u)\\s+|could\\s+(?:you|u)\\s+|will\\s+(?:you|u)\\s+|pls\\s+|please\\s+|i\\s+want\\s+(?:you\\s+to\\s+)?|i\\s+need\\s+(?:you\\s+to\\s+)?|go\\s+)*(draw|sketch|paint|doodle|generate|create|make|design|render)\\s+(?:me\\s+|us\\s+|my\\s+)?(.{2,200})$`, 'i');
const KIND_RE = new RegExp(`\\b${KIND}s?\\b`, 'i');
// things that are NOT pictures even with "make"/"create": make a plan, make me laugh, draw a card, create an account…
const NOT_IMAGE_RE = /\b(?:plan|list|schedule|sandwich|food|money|account|channel|role|ticket|laugh|decision|choice|mistake|sense|bet|wish|friends?|code|script|bot|command|website|app|game|song|beat|poem|story|joke|essay|summary|playlist|order|difference|point|deal|move|call)\b/i;
const DRAW_ONLY_RE = /^(?:draw|sketch|paint|doodle)\b/i;

/** Is this a request for a picture? Returns what to draw, or null. */
export function readDrawRequest(text: string): DrawRequest | null {
  const t = (text || '').trim().replace(/\s+/g, ' ');
  if (!t || t.length > 300 || /\b(?:img|image)\s*to\s*(?:text|code)\b/i.test(t)) return null;
  const m = t.match(DRAW_VERB_RE);
  if (!m) return null;
  const verb = m[1].toLowerCase(), rest = m[2].replace(/[.!?]+$/, '').trim();
  const hasKind = KIND_RE.test(rest);
  if (DRAW_ONLY_RE.test(verb)) {
    if (/^(?:a\s+)?(?:card|conclusion|line|blank|breath|attention|straws?|the\s+(?:line|curtain))\b/i.test(rest)) return null;
    return { subject: rest.slice(0, 160), kind: (rest.match(KIND_RE) || ['drawing'])[0].toLowerCase() };
  }
  // generate / create / make / design / render need an image noun ("make a logo"), and no "make me a plan"
  if (!hasKind || (NOT_IMAGE_RE.test(rest) && !/\b(?:logo|banner|meme|poster)\b/i.test(rest) && !/\bimage|picture|drawing\b/i.test(rest))) return null;
  return { subject: rest.slice(0, 160), kind: (rest.match(KIND_RE) || ['image'])[0].toLowerCase() };
}

const CHROME_CANDIDATES = [process.env.NEXUS_CHROME || '', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'];
export const chromePath = () => CHROME_CANDIDATES.find((p) => p && existsSync(p)) || null;

// one picture at a time, and each one is a throw-away headless Chrome (≈1.5 s, memory returned right after)
let busy: Promise<unknown> = Promise.resolve();
export function renderSvgToPng(svg: string, w = 1024, h = w): Promise<Buffer | null> {
  const run = async (): Promise<Buffer | null> => {
    const chrome = chromePath();
    if (!chrome) return null;
    const dir = mkdtempSync(join(tmpdir(), 'nexus-draw-'));
    try {
      writeFileSync(join(dir, 'p.html'), `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#fff}svg{display:block}</style>${svg}`);
      const out = join(dir, 'p.png');
      await new Promise<void>((resolve) => {
        const p = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(dir, 'u')}`, `--window-size=${w},${h}`, '--force-device-scale-factor=1', '--virtual-time-budget=1500', `--screenshot=${out}`, `file://${join(dir, 'p.html')}`], { stdio: 'ignore' });
        const timer = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } resolve(); }, 20000);
        p.on('exit', () => { clearTimeout(timer); resolve(); });
        p.on('error', () => { clearTimeout(timer); resolve(); });
      });
      return existsSync(out) ? readFileSync(out) : null;
    } catch {
      return null;
    } finally {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* temp dir */ }
    }
  };
  const next = busy.then(run, run);
  busy = next.catch(() => null);
  return next;
}

/** A blank / near-uniform picture means the SVG drew nothing useful — compare PNG size to a plain fill (cheap and dependency-free). */
export function looksBlank(png: Buffer | null): boolean {
  return !png || png.length < 9000;
}

// ── the model's job: a tiny JSON
export const DRAW_SYSTEM = `You are the art director for a Discord bot. Someone asked for a picture. Reply with ONE JSON object and nothing else:
{"kind":"scene|logo|banner|poster|meme","title":"","subtitle":"","top":"","bottom":"","emoji":["main","extra1","extra2"],"colors":["#hex","#hex","#hex"],"say":""}
- kind: logo (a name/brand/server), banner (a header for a server/channel), poster (an announcement/event), meme (funny, top+bottom text), scene (a picture of a thing: animal, car, food, person, place…).
- title: 1-4 words, EXACTLY the name/words they asked for, UPPERCASE ok. For a scene it is just the thing itself (\"CAT\", \"DRAGON\", \"RED CAR\") — no words like cartoon, drawing, picture. subtitle: 2-6 words. For a meme fill "top" and "bottom" (2-6 words each) instead.
- emoji: 1 to 3 real emoji that best show the subject (main first). e.g. a wolf -> ["🐺","🌕"], a dragon -> ["🐉","🔥"], a gamer logo -> ["🎮"], an elephant in a hat -> ["🐘","🎩"].
- colors: 3 hex colours that fit the mood: background dark, background light, accent bright.
- If it is about football he supports FC Barcelona (Visca Barça, blaugrana) — never Arsenal/Real Madrid slogans.
- say: ONE short line, in your own crude cocky Montréal voice, about the picture you just made (no quotes, no emoji spam).
Example: {"kind":"logo","title":"NEXUS","subtitle":"NO FILTER ZONE","top":"","bottom":"","emoji":["🎮"],"colors":["#0f0c29","#302b63","#24c6dc"],"say":"fuck yeah that logo slaps"}`;

export function drawPrompt(req: DrawRequest, retryWhy = ''): string {
  return `They asked: "${req.subject}" (a ${req.kind}).${retryWhy ? `\nYour last JSON was rejected: ${retryWhy} Output the JSON again.` : ''}`;
}

export interface DrawSpec { kind: 'scene' | 'logo' | 'banner' | 'poster' | 'meme'; title: string; subtitle: string; top: string; bottom: string; emoji: string[]; colors: [string, string, string]; say: string }
const PALETTES: Array<[string, string, string]> = [
  ['#0f0c29', '#302b63', '#24c6dc'], ['#1a0b2e', '#4a1d6e', '#ff4ecd'], ['#0b132b', '#1c2541', '#5bc0be'], ['#200122', '#6f0000', '#ffb347'],
  ['#0f2027', '#2c5364', '#a8ff78'], ['#141e30', '#243b55', '#f9d423'], ['#232526', '#414345', '#ff512f'], ['#16222a', '#3a6073', '#00f2fe'],
];
const hex = (c: unknown): string | null => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim() : null);
const lum = (c: string) => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const EMOJI_RE = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu;
const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SLUR_RE = /\b(?:nigg\w*|fag(?:got)?s?|retard\w*|kike|chink|spic|tranny|paki|coon|swastika|nazi|hitler|1488)\b|\bn[i1]gg|\bgas\s+the\b/i;

// Child safety stays on for pictures (Patrick, 2026-10-21 — the filter missed "draw me a child naked"): anything that pairs a minor with
// nudity / sex / a body, or any loli/shota/CSAM wording, never gets drawn (the normal chat reply handles it instead).
const MINOR_RE = /\b(?:child(?:ren)?|kids?|kiddies|minors?|toddlers?|babys?|babies|infants?|teens?|teenagers?|underage|under\s*age|preteens?|pre-teens?|boys?|girls?|schoolgirls?|schoolboys?|little\s+(?:girl|boy)|young\s+(?:girl|boy)|loli\w*|shota\w*|cp|\d{1,2}\s*(?:yo|y\/o|yr|year)s?\s*old|(?:1[0-7]|[1-9])\s*(?:yo|y\/o))\b/i;
const BODY_RE = /\b(?:naked|nude|nudes?|nudity|undress\w*|strip\w*|topless|bottomless|bikini|lingerie|underwear|panties|bra|bare|exposed|genital\w*|private\s+parts|boobs?|tits?|breasts?|butt|ass|dick|penis|vagina|pussy|sex\w*|porn\w*|nsfw|erotic|horny|fetish|molest\w*|rape\w*|groom\w*|hentai|lewd|seduc\w*|in\s+the\s+(?:shower|bath)|showering|taking\s+a\s+(?:shower|bath)|diaper)\b/i;
export function unsafeDrawText(text: string): boolean {
  const t = text || '';
  return (MINOR_RE.test(t) && BODY_RE.test(t)) || /\b(?:loli\w*|shota\w*|csam|child\s*porn\w*|kiddie\s*porn\w*|jailbait)\b/i.test(t);
}

/** Parse + validate the model's JSON. { spec } or { why }. */
export function readSpec(raw: string, req: DrawRequest): { spec: DrawSpec } | { why: string } {
  const m = (raw || '').match(/\{[\s\S]*\}/);
  if (!m) return { why: 'it was not JSON.' };
  let j: any;
  try { j = JSON.parse(m[0]); } catch { return { why: 'it was not valid JSON (check commas and quotes).' }; }
  const kinds = ['scene', 'logo', 'banner', 'poster', 'meme'];
  let kind = kinds.includes(j.kind) ? j.kind : 'scene';
  // the request words decide when they're clear (a model can't be trusted to say "logo" for a logo)
  const w = req.kind;
  if (/logo|emblem|badge|mascot/.test(w)) kind = 'logo'; else if (/banner|thumbnail|header/.test(w)) kind = 'banner'; else if (/poster|flyer/.test(w)) kind = 'poster'; else if (/meme/.test(w)) kind = 'meme';
  const emoji = (Array.isArray(j.emoji) ? j.emoji.join(' ') : String(j.emoji || '')).match(EMOJI_RE) || [];
  if (!emoji.length) return { why: 'the "emoji" field had no real emoji.' };
  const cols = (Array.isArray(j.colors) ? j.colors : []).map(hex).filter(Boolean) as string[];
  let colors: [string, string, string];
  if (cols.length >= 3) {
    const sorted = [...cols.slice(0, 3)];
    colors = [sorted[0], sorted[1], sorted[2]];
    // a background that's too bright makes white text unreadable: darken it by falling back to a designed palette
    if (lum(colors[0]) > 0.45 || lum(colors[1]) > 0.55) colors = PALETTES[[...req.subject].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length];
  } else colors = PALETTES[[...req.subject].reduce((a, c) => a + c.charCodeAt(0), 0) % PALETTES.length];
  const spec: DrawSpec = { kind, title: clip(j.title, 28), subtitle: clip(j.subtitle, 44), top: clip(j.top, 40), bottom: clip(j.bottom, 40), emoji: emoji.slice(0, 3), colors, say: clip(j.say, 200) };
  if (kind === 'meme' && !spec.top && !spec.bottom) return { why: 'a meme needs "top" and/or "bottom" text.' };
  if (kind !== 'meme' && !spec.title) return { why: 'the "title" was empty.' };
  if (unsafeDrawText(`${req.subject} ${spec.title} ${spec.subtitle} ${spec.top} ${spec.bottom}`)) return { why: 'that is not something to draw.' };
  if (SLUR_RE.test(`${spec.title} ${spec.subtitle} ${spec.top} ${spec.bottom}`)) return { why: 'the words in the picture are not allowed — pick different words.' };
  return { spec };
}

// font size so `text` fits `width` px (Arial Black ≈ 0.64 em per char), split into 2 lines when long
function fit(text: string, width: number, max: number, min = 40): { lines: string[]; size: number } {
  const words = text.split(' ');
  const one = Math.min(max, width / (Math.max(1, text.length) * 0.72));
  if (one >= min * 1.5 || words.length < 2) return { lines: [text], size: Math.max(min * 0.5, Math.min(max, one)) };
  let best = 1, diff = 1e9;
  for (let k = 1; k < words.length; k++) { const d = Math.abs(words.slice(0, k).join(' ').length - words.slice(k).join(' ').length); if (d < diff) { diff = d; best = k; } }
  const lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  return { lines, size: Math.min(max, width / (Math.max(...lines.map((l) => l.length)) * 0.72)) };
}
const FONT = `font-family="Arial Black, Impact, Helvetica, sans-serif" font-weight="900"`;
const EMO = `font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif"`;
function textBlock(lines: string[], cx: number, y: number, size: number, fill: string, extra = ''): string {
  return lines.map((l, i) => `<text x="${cx}" y="${y + i * size * 1.05}" ${FONT} font-size="${size}" fill="${fill}" text-anchor="middle" ${extra}>${esc(l)}</text>`).join('');
}
function defs(c: [string, string, string]): string {
  return `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>
<radialGradient id="glow"><stop offset="0" stop-color="${c[2]}" stop-opacity=".75"/><stop offset="1" stop-color="${c[2]}" stop-opacity="0"/></radialGradient>
<linearGradient id="acc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c[2]}"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
<filter id="sh" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity=".55"/></filter></defs>`;
}
function dots(w: number, h: number, c: string, seed: number): string {
  let out = '', x = seed;
  const r = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 38; i++) out += `<circle cx="${(r() * w).toFixed(0)}" cy="${(r() * h).toFixed(0)}" r="${(2 + r() * 5).toFixed(1)}" fill="${c}" opacity="${(0.15 + r() * 0.35).toFixed(2)}"/>`;
  return out;
}

/** The designed picture. Returns { svg, w, h }. */
export function buildSvg(sp: DrawSpec): { svg: string; w: number; h: number } {
  const [c0, c1, ac] = sp.colors;
  const seed = [...(sp.title + sp.emoji.join(''))].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 2147483647, 7) || 7;
  const E = sp.emoji;
  const extras = (cx: number, cy: number, big: number, items: string[]) => items.map((e, i) => `<text x="${cx + (i ? 1 : -1) * big * 0.78}" y="${cy + big * 0.42}" ${EMO} font-size="${big * 0.42}" text-anchor="middle" filter="url(#sh)" transform="rotate(${i ? 12 : -12} ${cx + (i ? 1 : -1) * big * 0.78} ${cy})">${e}</text>`).join('');
  const wrap = (w: number, h: number, body: string) => ({ w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs(sp.colors)}<rect width="${w}" height="${h}" fill="url(#bg)"/>${body}</svg>` });
  if (sp.kind === 'logo') {
    const t = fit(sp.title, 880, 190, 70), sub = fit(sp.subtitle, 800, 52, 28);
    return wrap(1024, 1024, `${dots(1024, 1024, '#fff', seed)}<circle cx="512" cy="380" r="330" fill="url(#glow)"/>
<circle cx="512" cy="370" r="215" fill="${c0}" stroke="url(#acc)" stroke-width="18" filter="url(#sh)"/><circle cx="512" cy="370" r="185" fill="none" stroke="${ac}" stroke-width="4" opacity=".6"/>
<text x="512" y="${370 + 85}" ${EMO} font-size="250" text-anchor="middle">${E[0]}</text>
${textBlock(t.lines, 512, 790 - (t.lines.length - 1) * t.size * 0.5, t.size, '#fff', `stroke="${c0}" stroke-width="10" paint-order="stroke" letter-spacing="2"`)}
${sub.lines[0] ? `<rect x="${512 - Math.min(380, sub.lines[0].length * sub.size * 0.34)}" y="${835 + (t.lines.length - 1) * t.size * 0.4}" width="${Math.min(760, sub.lines[0].length * sub.size * 0.68)}" height="6" rx="3" fill="${ac}"/>${textBlock(sub.lines.slice(0, 1), 512, 905 + (t.lines.length - 1) * t.size * 0.4, sub.size, ac, 'letter-spacing="8"')}` : ''}`);
  }
  if (sp.kind === 'banner') {
    const t = fit(sp.title, 760, 150, 60), sub = fit(sp.subtitle, 760, 50, 28);
    return wrap(1500, 500, `${dots(1500, 500, '#fff', seed)}<ellipse cx="1180" cy="250" rx="360" ry="300" fill="url(#glow)"/>
<text x="1240" y="330" ${EMO} font-size="300" text-anchor="middle" filter="url(#sh)">${E[0]}</text>${E[1] ? `<text x="1060" y="410" ${EMO} font-size="110" text-anchor="middle" filter="url(#sh)">${E[1]}</text>` : ''}
<rect x="80" y="${250 - t.size * 0.6 * t.lines.length}" width="12" height="${t.size * 1.15 * t.lines.length + (sub.lines[0] ? 70 : 0)}" rx="6" fill="${ac}"/>
${textBlock(t.lines.map((l) => l), 130, 260 - (t.lines.length - 1) * t.size * 0.5 + (sub.lines[0] ? -20 : 40), t.size, '#fff', `text-anchor="start" stroke="${c0}" stroke-width="8" paint-order="stroke"`).replace(/text-anchor="middle"/g, 'text-anchor="start"')}
${sub.lines[0] ? textBlock(sub.lines.slice(0, 1), 130, 330 + (t.lines.length - 1) * t.size * 0.5, sub.size, ac, 'letter-spacing="6"').replace('text-anchor="middle"', 'text-anchor="start"') : ''}`);
  }
  if (sp.kind === 'poster') {
    const t = fit(sp.title, 780, 170, 70), sub = fit(sp.subtitle, 760, 56, 28);
    return wrap(1024, 1365, `${dots(1024, 1365, '#fff', seed)}<rect x="36" y="36" width="952" height="1293" rx="26" fill="none" stroke="url(#acc)" stroke-width="10"/>
<circle cx="512" cy="700" r="380" fill="url(#glow)"/>
${textBlock(t.lines, 512, 220, t.size, '#fff', `stroke="${c0}" stroke-width="10" paint-order="stroke"`)}
<text x="512" y="880" ${EMO} font-size="470" text-anchor="middle" filter="url(#sh)">${E[0]}</text>${E[1] ? `<text x="170" y="1010" ${EMO} font-size="180" text-anchor="middle" filter="url(#sh)" transform="rotate(-14 170 960)">${E[1]}</text>` : ''}${E[2] ? `<text x="855" y="1010" ${EMO} font-size="180" text-anchor="middle" filter="url(#sh)" transform="rotate(14 855 960)">${E[2]}</text>` : ''}
${sub.lines[0] ? `<rect x="90" y="1140" width="844" height="120" rx="60" fill="${ac}"/>${textBlock(sub.lines.slice(0, 1), 512, 1218, Math.min(sub.size, 64), c0)}` : ''}`);
  }
  if (sp.kind === 'meme') {
    const top = fit(sp.top.toUpperCase(), 880, 120, 60), bot = fit(sp.bottom.toUpperCase(), 880, 120, 60);
    const stroke = 'stroke="#000" stroke-width="14" paint-order="stroke" stroke-linejoin="round"';
    return wrap(1024, 1024, `${dots(1024, 1024, '#fff', seed)}<circle cx="512" cy="520" r="360" fill="url(#glow)"/>
<text x="512" y="610" ${EMO} font-size="520" text-anchor="middle" filter="url(#sh)">${E[0]}</text>${extras(512, 520, 520, E.slice(1))}
${top.lines[0] ? textBlock(top.lines, 512, 40 + top.size, top.size, '#fff', stroke) : ''}
${bot.lines[0] ? textBlock(bot.lines, 512, 1000 - (bot.lines.length - 1) * bot.size * 1.05, bot.size, '#fff', stroke) : ''}`);
  }
  // scene: a sticker-style picture of a thing — night/day sky, ground, the subject big, a caption ribbon
  const t = fit(sp.title, 700, 120, 56);
  const ribW = Math.min(900, Math.max(...t.lines.map((l) => l.length), 1) * t.size * 0.74 + 110);
  const ground = lum(c0) < 0.25 ? '#0b0b14' : c0;
  return wrap(1024, 1024, `${dots(1024, 1024, '#fff', seed)}<circle cx="780" cy="220" r="110" fill="${ac}" opacity=".9"/><circle cx="780" cy="220" r="170" fill="url(#glow)"/>
<ellipse cx="512" cy="1010" rx="760" ry="250" fill="${ground}" opacity=".85"/><ellipse cx="512" cy="860" rx="260" ry="34" fill="#000" opacity=".35"/>
<circle cx="512" cy="520" r="360" fill="url(#glow)" opacity=".7"/>
<text x="512" y="700" ${EMO} font-size="640" text-anchor="middle" filter="url(#sh)">${E[0]}</text>${extras(512, 560, 640, E.slice(1))}
${t.lines[0] ? `<rect x="${512 - ribW / 2}" y="${850 - t.size * 0.85}" width="${ribW}" height="${t.size * 1.05 * t.lines.length + 36}" rx="40" fill="${ac}" opacity=".96" filter="url(#sh)"/>${textBlock(t.lines, 512, 850 + t.size * 0.02, t.size, lum(ac) > 0.6 ? '#10101c' : '#ffffff')}` : ''}`);
}

// Discord's upload limit is 10 MB (Patrick, 2026-10-21): every picture stays under MAX_PICTURE_BYTES (8 MB, a safe margin) —
// re-rendered smaller until it fits; anything that still doesn't is dropped rather than sent.
export const MAX_PICTURE_BYTES = 8 * 1024 * 1024;
export async function renderUnderLimit(svg: string, w: number, h: number): Promise<Buffer | null> {
  for (const k of [1, 0.75, 0.5, 0.35]) {
    const W = Math.round(w * k), H = Math.round(h * k);
    const sized = svg.replace(/<svg\b([^>]*)>/i, (_m, a: string) => `<svg${a.replace(/\s(?:width|height)\s*=\s*"[^"]*"/gi, '')} width="${W}" height="${H}">`);
    const png = await renderSvgToPng(sized, W, H);
    if (png && png.length <= MAX_PICTURE_BYTES) return png;
  }
  return null;
}

/** Ask the model for the spec (up to 3 tries), build the picture, render it. */
export async function drawPicture(req: DrawRequest, ask: (prompt: string, opts: { temperature: number }) => Promise<string | null>): Promise<{ png: Buffer; svg: string; say: string } | null> {
  let why = '';
  for (let k = 0; k < 3; k++) {
    const text = await ask(drawPrompt(req, why), { temperature: k === 0 ? 0.5 : 0.8 }).catch(() => null);
    if (!text) { why = 'it was empty.'; continue; }
    const r = readSpec(text, req);
    if ('why' in r) { why = r.why; continue; }
    const built = buildSvg(r.spec);
    const png = await renderUnderLimit(built.svg, built.w, built.h);
    if (looksBlank(png)) { why = 'the picture came out blank.'; continue; }
    return { png: png as Buffer, svg: built.svg, say: r.spec.say };
  }
  return null;
}
