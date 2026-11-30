#!/usr/bin/env node
/* Read-only: compare two manifests made by scripts/data-manifest.js (roadmap §8, docs/RAILWAY-MIGRATION.md). The source
   (the live volume) against a backup or a restored copy: every file must be there with the same size and SHA-256.
   Files only in the copy are listed too (they shouldn't be). Exit code 0 only when the copy is complete and identical.

     node scripts/data-verify.js <source-manifest.json> <copy-manifest.json>

   Files that change while the server runs (analytics of the current day, live push subscriptions) can differ between
   two manifests taken minutes apart: take both with the server stopped or in maintenance, or read the report. */
'use strict';
const fs = require('fs');
const [a, b] = process.argv.slice(2);
if (!a || !b) { console.error('usage: node scripts/data-verify.js <source-manifest.json> <copy-manifest.json>'); process.exit(2); }
const src = JSON.parse(fs.readFileSync(a, 'utf8')), cpy = JSON.parse(fs.readFileSync(b, 'utf8'));
const S = new Map(src.list.map((f) => [f.path, f])), C = new Map(cpy.list.map((f) => [f.path, f]));
const missing = [], changed = [], extra = [];
for (const [p, f] of S) { const g = C.get(p); if (!g) missing.push(p); else if (g.sha256 !== f.sha256 || g.size !== f.size) changed.push(p); }
for (const p of C.keys()) if (!S.has(p)) extra.push(p);
const ok = !missing.length && !changed.length;
console.log((ok ? 'OK' : 'NOT OK') + ': source ' + src.files + ' files (' + src.bytes + ' bytes), copy ' + cpy.files + ' files (' + cpy.bytes + ' bytes)');
for (const [k, xs] of [['missing in the copy', missing], ['different in the copy', changed], ['only in the copy', extra]]) if (xs.length) { console.log(k + ' (' + xs.length + '):'); for (const p of xs.slice(0, 50)) console.log('  ' + p); if (xs.length > 50) console.log('  … ' + (xs.length - 50) + ' more'); }
for (const area of new Set([...Object.keys(src.areas), ...Object.keys(cpy.areas)])) { const x = src.areas[area] || { files: 0 }, y = cpy.areas[area] || { files: 0 }; if (x.files !== y.files) console.log('area ' + area + ': ' + x.files + ' files in the source, ' + y.files + ' in the copy'); }
process.exit(ok ? 0 : 1);
