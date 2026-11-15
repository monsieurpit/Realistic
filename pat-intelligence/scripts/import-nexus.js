/* Brings Nexus AI's knowledge into Pat Intelligence (PatOS 4.2): the corpus (src/ai-engine/corpus, ~6,000 entries) and its
   bge-m3 embeddings (corpus/embeddings), filtered for Pat. Run from the PatOS folder:
     node pat-intelligence/scripts/import-nexus.js <path to a Nexus-AI- checkout>
   What is left out, on purpose (Patrick, 4.2): Barça and the soccer corpus, roasts and crude slang, anything that swears,
   Discord and raid-protection material, Nexus's own lore and personal details. Pat must never swear.
   Writes pat-intelligence/data/knowledge.json.gz (the entries, gzipped) and knowledge.vec (one int8 vector of 1024 per entry, in the same
   order, scaled per vector: the first 4 bytes of each are its scale as a float32). */
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const nexus = process.argv[2]; if (!nexus) { console.error('Usage: node pat-intelligence/scripts/import-nexus.js <Nexus-AI- folder>'); process.exit(1); }
const ENGINE = path.join(path.resolve(nexus), 'src', 'ai-engine'); const OUT = path.join(__dirname, '..', 'data');
// 1. the entries: bundle Nexus's knowledge base loader once (esbuild, already a PatOS dev tool) and read every entry
const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pat-nexus-'));
fs.writeFileSync(path.join(tmp, 'entry.ts'), `import { getAllKnowledge } from ${JSON.stringify(path.join(ENGINE, 'knowledgeBase'))};\nprocess.stdout.write(JSON.stringify(getAllKnowledge().map((k: any) => ({ id: k.id, title: k.title, category: k.category, keywords: k.keywords, content: k.content }))));\n`);
require('esbuild').buildSync({ entryPoints: [path.join(tmp, 'entry.ts')], bundle: true, platform: 'node', format: 'cjs', logLevel: 'error', outfile: path.join(tmp, 'dump.cjs') });
const all = JSON.parse(execFileSync(process.execPath, [path.join(tmp, 'dump.cjs')], { maxBuffer: 1 << 28 }).toString('utf8'));
fs.rmSync(tmp, { recursive: true, force: true });
// 2. Pat's filter
const DROP_CATEGORIES = new Set(['soccer', 'Football', 'Discord', 'Slang', 'code-discordjs', 'code-discordpy']);
const DROP_ID = /^kb-(crude|brainrot|discord|raid|roast|nexus|barca|football)/;
const RULES = [
  /bar[cç]a|barcelona|camp nou|lamine yamal|real vardrid/i,                                   // the Barça things
  /\bnexus\b|casseurt|xant_?880|gabberuuhh|stxcked|\+1 \(367\)/i,                              // Nexus's lore and personal details
  /\b(fuck\w*|shit\w*|bitch\w*|cunt|dickhead|asshole|bastard|motherf\w*|tabarna[ck]|c[aâ]lisse|crisse|ostie|osti|sacrament|ciboire|viarge)\b/i, // swearing
  /\bporn\w*|\bnsfw\b|\bnude\w*/i
];
const text = (x) => [x.id, x.title, (x.keywords || []).join(' '), x.content].join(' ');
const { hasSwear } = require('../brain.js'); // (Pat's own list: stricter than the rules above)
const kept = all.filter((x) => x && x.id && x.content && !DROP_CATEGORIES.has(x.category) && !DROP_ID.test(x.id) && !RULES.some((r) => r.test(text(x))) && !hasSwear(text(x)));
// 3. their embeddings (bge-m3, 1024 dims), as int8
const E = path.join(ENGINE, 'corpus', 'embeddings'); const man = JSON.parse(fs.readFileSync(path.join(E, 'manifest.json'), 'utf8'));
if (man.model !== 'bge-m3' || man.dim !== 1024) throw new Error('Expected bge-m3 vectors of 1024 dimensions, found ' + man.model + ' / ' + man.dim);
const vec = new Map(); for (const sh of man.shards) { const j = JSON.parse(fs.readFileSync(path.join(E, sh), 'utf8')); for (const [id, v] of Object.entries(j.vectors)) vec.set(id, v.vector || v); }
const withVec = kept.filter((x) => vec.has(x.id)); const dim = 1024, rec = 4 + dim;
const buf = Buffer.alloc(withVec.length * rec);
withVec.forEach((x, i) => {
  const v = vec.get(x.id); let n = Math.hypot(...v) || 1; const u = v.map((a) => a / n); const m = Math.max(...u.map(Math.abs)) || 1; const scale = m / 127;
  buf.writeFloatLE(scale, i * rec); u.forEach((a, k) => buf.writeInt8(Math.round(a / scale), i * rec + 4 + k));
});
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'knowledge.json.gz'), require('zlib').gzipSync(JSON.stringify({ source: 'Nexus AI corpus (monsieurpit/Nexus-AI-), filtered for Pat', model: 'bge-m3', dim, count: withVec.length, entries: withVec.map((x) => ({ id: x.id, t: x.title, c: x.category, k: (x.keywords || []).slice(0, 24), x: x.content })) }), { level: 9 }));
fs.writeFileSync(path.join(OUT, 'knowledge.vec'), buf);
console.log('Nexus entries: ' + all.length + ' · kept for Pat: ' + kept.length + ' · with a vector: ' + withVec.length);
