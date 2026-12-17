/* Pat Intelligence's knowledge of PatOS and PitCode (PatOS 4.2): Pat should know every part of the system he lives in, and
   the language PatOS apps are written in. Run from the PatOS folder (on the Mac that runs Pat Intelligence):
     node pat-intelligence/scripts/build-patos-knowledge.ts [path to a PitCode checkout]
   Sources:
     PatOS   README.md, every docs/*.md, the Settings catalog (js/settings-catalog.js: every page, its words and each setting),
             every version's notes (updates.json), and the apps' names and descriptions (js/appmeta.js)
     PitCode README, docs/ (guide, specification, dictionary of every word, cookbook, style, errors, JavaScript to PitCode,
             .pitoss, glossary, reference, tutorials in English and French) and the small example programs
   Each document is cut at its headings into entries of at most ~1,500 characters, embedded with bge-m3 (the same model as
   Nexus's corpus, run here for a moment with llama-server), and written to pat-intelligence/data/patos.json.gz and
   patos.vec (the same format as knowledge.json.gz / knowledge.vec). Re-run it when PatOS's documents change.
   (TypeScript since 4.5, like the rest of Pat Intelligence.) */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { hasSwear } from '../personas/assistant/brain.ts';

interface Entry { id: string; t: string; c: string; x: string }
interface AppMeta { id: string; name: string; category?: string; about?: string; keywords?: string }
// the PatOS files read here are browser scripts run with a stand-in PatOS: what they put on it is checked where it's used
type Stand = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = path.join(import.meta.dirname, '..', '..'), OUT = path.join(import.meta.dirname, '..', 'data');
const PIT = process.argv[2] ? path.resolve(process.argv[2]) : null;
const HOME = process.env.PAT_HOME || [path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync'), path.join(os.homedir(), 'PatIntelligence')].find((d) => fs.existsSync(d)) || path.join(os.homedir(), 'PatIntelligence');
const LLAMA = path.join(HOME, 'llama', 'llama-server'), EMBED = path.join(HOME, 'models', 'bge-m3-q8_0.gguf');
const MAX = 1500;

/* ---------- markdown → entries, cut at headings ---------- */
const slug = (s: string): string => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
function fromMarkdown(text: string, prefix: string, idBase: string, category: string): Entry[] {
  const out: Entry[] = []; const path_: string[] = []; let buf: string[] = [];
  const flush = () => {
    const body = buf.join('\n').replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n').trim(); buf = [];
    if (body.replace(/[#|\-\s`*]/g, '').length < 40) return;
    const title = [prefix].concat(path_.filter(Boolean)).join(' › ');
    // a long section: cut at paragraphs, each part keeping the section's title
    const parts: string[] = []; let cur = '';
    for (const para of body.split(/\n\n+/)) { if ((cur + '\n\n' + para).length > MAX && cur) { parts.push(cur); cur = para; } else cur = cur ? cur + '\n\n' + para : para; }
    if (cur) parts.push(cur);
    parts.forEach((p, i) => out.push({ id: idBase + '-' + slug(path_.filter(Boolean).join(' ') || 'intro') + (parts.length > 1 ? '-' + (i + 1) : ''), t: title + (parts.length > 1 ? ' (' + (i + 1) + '/' + parts.length + ')' : ''), c: category, x: p.slice(0, MAX + 400) }));
  };
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^```/.test(line)) fence = !fence;
    const m = !fence && /^(#{1,4})\s+(.+?)\s*#*$/.exec(line);
    if (m) { flush(); const lvl = m[1].length; path_.length = lvl - 1; path_[lvl - 1] = m[2].replace(/[`*]/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'); continue; }
    buf.push(line);
  }
  flush();
  // ids are unique
  const seen = new Map<string, number>(); out.forEach((e) => { const n = (seen.get(e.id) || 0) + 1; seen.set(e.id, n); if (n > 1) e.id += '-' + n; });
  return out;
}

/* ---------- PatOS ---------- */
const entries: Entry[] = [];
const md = (file: string, prefix: string, id: string, cat: string): void => { if (fs.existsSync(file)) entries.push(...fromMarkdown(fs.readFileSync(file, 'utf8'), prefix, id, cat)); };
md(path.join(ROOT, 'README.md'), 'PatOS', 'patos-readme', 'PatOS');
// (2026-12-17) never Félix's own documents (docs/FELIX-*.md, his mind, life and data): Pat must not know them, and they were a
// third of the PatOS entries, so they crowded the search and leaked into training prompts
for (const f of fs.readdirSync(path.join(ROOT, 'docs')).filter((f) => f.endsWith('.md') && !/^FELIX-/i.test(f)).sort()) md(path.join(ROOT, 'docs', f), 'PatOS ' + f.replace(/\.md$/, '').replace(/-/g, ' '), 'patos-doc-' + slug(f.replace(/\.md$/, '')), 'PatOS');
// the Settings catalog: run the file with a stand-in PatOS to read its lists
{
  const P: Stand = {}; new Function('window', 'PatOS', fs.readFileSync(path.join(ROOT, 'js', 'settings-catalog.js'), 'utf8'))({ PatOS: P }, P);
  const pages = new Map<string, string>(P.settingsPages.map(([k, l]: [string, string]) => [k, l]));
  P.settingsCategories.forEach(([k, label, , list]: [string, string, unknown, string[]]) => entries.push({ id: 'patos-settings-cat-' + k, t: 'PatOS Settings › ' + label, c: 'PatOS', x: 'Settings has a "' + label + '" category in its sidebar. It contains: ' + list.map((p: string) => pages.get(p) || p).join(', ') + '. Open Settings from the PatOS menu, the Dock, Launchpad, or with Alt+, (and on a phone, the Settings app).' }));
  pages.forEach((label, k) => { const cat = P.settingsCategories.find((c: [string, string, unknown, string[]]) => c[3].includes(k)); const words: string = (P.settingsKeywords || {})[k] || ''; const items: string[] = (P.settingsCatalog || []).filter((s: { pane: string }) => s.pane === k).map((s: { label: string }) => s.label);
    entries.push({ id: 'patos-settings-page-' + k, t: 'PatOS Settings › ' + (cat ? cat[1] + ' › ' : '') + label, c: 'PatOS', x: 'In PatOS, Settings' + (cat ? ' › ' + cat[1] : '') + ' › ' + label + ' is where you find: ' + words.split(' ').filter((w) => /^[a-z]/.test(w)).slice(0, 40).join(', ') + '.' + (items.length ? ' Settings on this page: ' + items.join(', ') + '.' : '') }); });
}
// every version's notes
{
  const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'updates.json'), 'utf8')) as Stand[];
  all.forEach((r) => { const t = r.title ? (r.title.en || r.title) : ''; const notes = (r.notes && (r.notes.en || r.notes)) || []; if (!notes.length) return;
    const name = 'PatOS ' + r.version + (r.beta ? ' beta ' + r.beta : ''); const text = (t ? t + '. ' : '') + 'Released ' + (r.date || '') + '. What changed: ' + notes.join(' • ');
    for (let i = 0, n = 1; i < text.length; i += MAX, n++) entries.push({ id: 'patos-release-' + slug(r.version) + (r.beta ? '-b' + r.beta : '') + (i ? '-' + n : ''), t: 'What’s new in ' + name, c: 'PatOS', x: text.slice(i, i + MAX) }); });
}
// the apps (names, words, descriptions), from js/appmeta.js
{
  const reg: AppMeta[] = []; const P: Stand = { lazyApps: (l: AppMeta[]) => reg.push(...l), lazyExports: () => {}, registerApp: (a: AppMeta) => reg.push(a), iconDefs: {} };
  try { new Function('window', 'PatOS', fs.readFileSync(path.join(ROOT, 'js', 'appmeta.js'), 'utf8'))({ PatOS: P }, P); } catch { /* no app list */ }
  const apps = reg.filter((a) => a && a.id && a.name);
  // one entry per app: its name, what it is, its words, and its line in the README's app tables ("| **Screen Recorder** | ... |")
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'); const rows = new Map<string, string>();
  readme.replace(/^\|\s*\*\*([^*|]+)\*\*[^|]*\|\s*([^|\n]+)\|/gm, (m: string, name: string, what: string) => { rows.set(name.trim().toLowerCase(), what.trim()); return m; });
  const seen = new Set<string>();
  for (const a of apps) { if (seen.has(a.id) || /^x-/.test(a.id)) continue; seen.add(a.id);
    const what = rows.get(String(a.name).toLowerCase());
    entries.push({ id: 'patos-app-' + slug(a.id), t: 'PatOS app: ' + a.name, c: 'PatOS', x: a.name + ' is an app in PatOS' + (a.category ? ' (' + a.category + ')' : '') + '. ' + (a.about ? a.about + ' ' : '') + (what ? 'What it does: ' + what + '. ' : '') + (a.keywords ? 'Words for it: ' + a.keywords + '. ' : '') + 'Open it from the Dock, Launchpad (Alt+L), Spotlight (Ctrl+Space) or by asking Pat ("open ' + a.name.toLowerCase() + '").' }); }
  // the apps of the README tables that load at start (not in js/appmeta.js)
  rows.forEach((what, name) => { if (apps.some((a) => String(a.name).toLowerCase() === name)) return; const nm = name.replace(/\b\w/g, (c) => c.toUpperCase());
    entries.push({ id: 'patos-app-' + slug(name), t: 'PatOS app: ' + nm, c: 'PatOS', x: nm + ' is an app in PatOS. What it does: ' + what + '.' }); });
  for (let i = 0; i < apps.length; i += 12) entries.push({ id: 'patos-apps-' + (i / 12 + 1), t: 'PatOS apps (' + (i + 1) + '-' + Math.min(apps.length, i + 12) + ' of ' + apps.length + ')', c: 'PatOS', x: apps.slice(i, i + 12).map((a) => a.name + (a.about ? ': ' + a.about : '') + (a.keywords ? ' (' + String(a.keywords).split(' ').slice(0, 10).join(', ') + ')' : '')).join('\n') });
}
// what each part of PatOS does, from the description at the top of every file (each app and each system module)
for (const dir of ['js', 'js/apps']) for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js') && !/^(i18n|release-notes|version|appmeta|knowledge-data|kernel-sources|legal-docs)\.js$/.test(f)).sort()) {
  const src = fs.readFileSync(path.join(ROOT, dir, f), 'utf8'); const m = /^\s*\/\*([\s\S]*?)\*\//.exec(src); if (!m) continue;
  const text = m[1].split('\n').map((l) => l.replace(/^\s*\*?\s?/, '')).join(' ').replace(/\s+/g, ' ').trim(); if (text.length < 60) continue;
  const name = dir === 'js/apps' ? 'the ' + f.replace(/\.js$/, '') + ' app (' + dir + '/' + f + ')' : 'PatOS ' + f.replace(/\.js$/, '') + ' (' + dir + '/' + f + ')';
  for (let i = 0, n = 1; i < text.length; i += MAX, n++) entries.push({ id: 'patos-code-' + slug(dir + '-' + f) + (i ? '-' + n : ''), t: 'How ' + name + ' works', c: 'PatOS', x: text.slice(i, i + MAX) });
}
const patosCount = entries.length;

/* ---------- PitCode ---------- */
if (PIT) {
  const docs = ['README.md', 'llms.txt', 'docs/GUIDE.md', 'docs/spec.md', 'docs/words.md', 'docs/cookbook.md', 'docs/style.md', 'docs/errors.md', 'docs/javascript.md', 'docs/glossary.md', 'docs/pitoss.md', 'docs/reference.md', 'docs/tutorial.md', 'docs/tutoriel-fr.md', 'docs/renames.md', 'docs/ARCHITECTURE.md'];
  for (const d of docs) md(path.join(PIT, d), 'PitCode ' + d.replace(/^docs\//, '').replace(/\.(md|txt)$/, ''), 'pit-' + slug(d.replace(/^docs\//, '').replace(/\.(md|txt)$/, '')), 'PitCode');
  const ex = path.join(PIT, 'examples');
  if (fs.existsSync(ex)) for (const f of fs.readdirSync(ex).filter((f) => /\.(pit|pitx|pitoss)$/.test(f)).sort()) {
    const code = fs.readFileSync(path.join(ex, f), 'utf8'); if (code.length > 3000) continue;
    entries.push({ id: 'pit-example-' + slug(f), t: 'PitCode example: ' + f, c: 'PitCode', x: 'A complete PitCode program (' + f + '):\n```pitcode\n' + code.trim() + '\n```' });
  }
}
const clean = entries.filter((e) => !hasSwear(e.t + ' ' + e.x));
console.log('PatOS entries: ' + patosCount + ' · PitCode entries: ' + (entries.length - patosCount) + ' · kept: ' + clean.length);

/* ---------- embeddings (bge-m3, for a moment) ---------- */
(async () => {
  const port = 11499; const p = spawn(LLAMA, ['-m', EMBED, '--embedding', '--pooling', 'cls', '-c', '2048', '-ub', '2048', '-b', '2048', '-ngl', '99', '-t', '4', '--port', String(port), '--host', '127.0.0.1', '--no-webui'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 400; i++) { try { if ((await fetch('http://127.0.0.1:' + port + '/health')).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 150)); }
    const dim = 1024, rec = 4 + dim, buf = Buffer.alloc(clean.length * rec);
    for (let i = 0; i < clean.length; i += 16) {
      const batch = clean.slice(i, i + 16).map((e) => (e.t + '\n' + e.x).slice(0, 4000));
      const r = await fetch('http://127.0.0.1:' + port + '/v1/embeddings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ input: batch }) });
      if (!r.ok) throw new Error('embedding ' + r.status + ' ' + (await r.text()).slice(0, 200));
      const j = await r.json() as { data: Array<{ embedding: number[] }> };
      j.data.forEach((d, k) => { const v = d.embedding, n = Math.hypot(...v) || 1, u = v.map((a) => a / n), m = Math.max(...u.map(Math.abs)) || 1, sc = m / 127, at = (i + k) * rec; buf.writeFloatLE(sc, at); u.forEach((a, q) => buf.writeInt8(Math.round(a / sc), at + 4 + q)); });
      process.stdout.write('\rembedded ' + Math.min(clean.length, i + 16) + ' / ' + clean.length);
    }
    fs.writeFileSync(path.join(OUT, 'patos.json.gz'), zlib.gzipSync(JSON.stringify({ source: 'PatOS documentation and catalogs, and the PitCode language documentation', model: 'bge-m3', dim, count: clean.length, entries: clean }), { level: 9 }));
    fs.writeFileSync(path.join(OUT, 'patos.vec'), buf);
    console.log('\nWrote pat-intelligence/data/patos.json.gz and patos.vec');
  } finally { p.kill('SIGTERM'); }
})().catch((e: Error) => { console.error(e.message); process.exit(1); });
