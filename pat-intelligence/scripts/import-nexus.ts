/* Brings Nexus AI's knowledge into Pat Intelligence (PatOS 4.2; TypeScript and two packs since 4.5): the corpus
   (src/ai-engine/corpus, ~6,000 entries) and its bge-m3 embeddings (corpus/embeddings). Run from the PatOS folder:
     node pat-intelligence/scripts/import-nexus.ts <path to a Nexus-AI- checkout> [--pack assistant|human|both]
   assistant (data/knowledge.*): Pat's general knowledge. Left out on purpose (Patrick, 4.2): Barça and the soccer corpus,
     roasts and crude slang, anything that swears, Discord and raid-protection material, Nexus's own lore and personal details.
   human (data/human-knowledge.*, 4.5): what the human persona knows on top of that, as a football fan: the soccer and Barça
     entries Pat's pack leaves out (still no Discord, raids, roasts, slurs or Nexus lore).
   Each pack: <name>.json.gz (the entries) and <name>.vec (one int8 vector of 1024 per entry, in the same order, scaled per
   vector: the first 4 bytes of each are its scale as a float32). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { hasSwear } from '../personas/assistant/brain.ts';

interface Entry { id: string; title: string; category: string; keywords?: string[]; content: string }
const args = process.argv.slice(2); const nexus = args.find((a) => !a.startsWith('--'));
const pack = (args[args.indexOf('--pack') + 1] || 'assistant') as 'assistant' | 'human' | 'both';
if (!nexus) { console.error('Usage: node pat-intelligence/scripts/import-nexus.ts <Nexus-AI- folder> [--pack assistant|human|both]'); process.exit(1); }
const ENGINE = path.join(path.resolve(nexus), 'src', 'ai-engine'); const OUT = path.join(import.meta.dirname, '..', 'data');
// 1. the entries: bundle Nexus's knowledge base loader once (esbuild, already a PatOS dev tool) and read every entry
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pat-nexus-'));
fs.writeFileSync(path.join(tmp, 'entry.ts'), `import { getAllKnowledge } from ${JSON.stringify(path.join(ENGINE, 'knowledgeBase'))};\nprocess.stdout.write(JSON.stringify(getAllKnowledge().map((k: any) => ({ id: k.id, title: k.title, category: k.category, keywords: k.keywords, content: k.content }))));\n`);
const esbuild = createRequire(import.meta.url)('esbuild') as { buildSync: (o: Record<string, unknown>) => void };
esbuild.buildSync({ entryPoints: [path.join(tmp, 'entry.ts')], bundle: true, platform: 'node', format: 'cjs', logLevel: 'error', outfile: path.join(tmp, 'dump.cjs') });
const all = JSON.parse(execFileSync(process.execPath, [path.join(tmp, 'dump.cjs')], { maxBuffer: 1 << 28 }).toString('utf8')) as Entry[];
fs.rmSync(tmp, { recursive: true, force: true });
const text = (x: Entry): string => [x.id, x.title, (x.keywords || []).join(' '), x.content].join(' ');
// 2. the filters
const NEVER = [/\bnexus\b|casseurt|xant_?880|gabberuuhh|stxcked|\+1 \(367\)|real vardrid/i, /\bporn\w*|\bnsfw\b|\bnude\w*/i]; // (Nexus's lore, and anything adult)
const NEVER_CAT = new Set(['Discord', 'Slang', 'code-discordjs', 'code-discordpy']); const NEVER_ID = /^kb-(crude|brainrot|discord|raid|roast|nexus)/;
const FOOTBALL_CAT = new Set(['soccer', 'Football']); const FOOTBALL_ID = /^kb-(barca|football)/; const FOOTBALL = /bar[cç]a|barcelona|camp nou|lamine yamal/i;
const SWEAR = /\b(fuck\w*|shit\w*|bitch\w*|cunt|dickhead|asshole|bastard|motherf\w*|tabarna[ck]|c[aâ]lisse|crisse|ostie|osti|sacrament|ciboire|viarge)\b/i;
const base = all.filter((x) => x && x.id && x.content && !NEVER_CAT.has(x.category) && !NEVER_ID.test(x.id) && !NEVER.some((r) => r.test(text(x))));
const football = (x: Entry): boolean => FOOTBALL_CAT.has(x.category) || FOOTBALL_ID.test(x.id) || FOOTBALL.test(text(x));
const packs: Record<string, Entry[]> = {
  knowledge: base.filter((x) => !football(x) && !SWEAR.test(text(x)) && !hasSwear(text(x))), // (Pat's own list: stricter than the rule above)
  'human-knowledge': base.filter((x) => football(x) && !/\b(slur|n-word)\b/i.test(text(x)))
};
// 3. their embeddings (bge-m3, 1024 dims), as int8
const E = path.join(ENGINE, 'corpus', 'embeddings'); const man = JSON.parse(fs.readFileSync(path.join(E, 'manifest.json'), 'utf8')) as { model: string; dim: number; shards: string[] };
if (man.model !== 'bge-m3' || man.dim !== 1024) throw new Error('Expected bge-m3 vectors of 1024 dimensions, found ' + man.model + ' / ' + man.dim);
const vec = new Map<string, number[]>(); for (const sh of man.shards) { const j = JSON.parse(fs.readFileSync(path.join(E, sh), 'utf8')) as { vectors: Record<string, number[] | { vector: number[] }> }; for (const [id, v] of Object.entries(j.vectors)) vec.set(id, Array.isArray(v) ? v : v.vector); }
fs.mkdirSync(OUT, { recursive: true });
for (const [name, kept] of Object.entries(packs)) {
  if (pack !== 'both' && (pack === 'human') !== (name === 'human-knowledge')) continue;
  const withVec = kept.filter((x) => vec.has(x.id)); const dim = 1024, rec = 4 + dim; const buf = Buffer.alloc(withVec.length * rec);
  withVec.forEach((x, i) => {
    const v = vec.get(x.id)!; const n = Math.hypot(...v) || 1; const u = v.map((a) => a / n); const m = Math.max(...u.map(Math.abs)) || 1; const scale = m / 127;
    buf.writeFloatLE(scale, i * rec); u.forEach((a, k) => buf.writeInt8(Math.round(a / scale), i * rec + 4 + k));
  });
  const source = name === 'knowledge' ? 'Nexus AI corpus (monsieurpit/Nexus-AI-), filtered for Pat' : 'Nexus AI corpus (monsieurpit/Nexus-AI-): football and FC Barcelona, for the human persona';
  fs.writeFileSync(path.join(OUT, name + '.json.gz'), zlib.gzipSync(JSON.stringify({ source, model: 'bge-m3', dim, count: withVec.length, entries: withVec.map((x) => ({ id: x.id, t: x.title, c: x.category, k: (x.keywords || []).slice(0, 24), x: x.content })) }), { level: 9 }));
  fs.writeFileSync(path.join(OUT, name + '.vec'), buf);
  console.log(name + ': ' + withVec.length + ' entries with a vector (of ' + kept.length + ' kept, ' + all.length + ' in Nexus)');
}
