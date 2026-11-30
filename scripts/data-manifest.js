#!/usr/bin/env node
/* Read-only: a manifest of a PatOS data folder (roadmap §8, docs/RAILWAY-MIGRATION.md). Every file under the folder with
   its size and SHA-256, plus counts per top-level area (sync, push, apps, link, analytics, pat). It never writes into
   the folder it reads; the manifest goes to stdout or to a file you name OUTSIDE that folder.

     node scripts/data-manifest.js <data-folder> [out.json]

   Run it against the live volume (from a Railway shell) and against every backup and restore, then compare them with
   scripts/data-verify.js. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(process.argv[2] || process.env.PATOS_DATA || '');
const out = process.argv[3] ? path.resolve(process.argv[3]) : null;
if (!process.argv[2] && !process.env.PATOS_DATA) { console.error('usage: node scripts/data-manifest.js <data-folder> [out.json]'); process.exit(2); }
if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) { console.error('not a folder: ' + root); process.exit(2); }
if (out && (out === root || out.startsWith(root + path.sep))) { console.error('the manifest must be written outside the folder it describes'); process.exit(2); }

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) walk(p);
    else if (e.isFile()) { const b = fs.readFileSync(p); files.push({ path: path.relative(root, p).split(path.sep).join('/'), size: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') }); }
  }
})(root);
files.sort((a, b) => a.path.localeCompare(b.path));
const areas = {}; for (const f of files) { const a = f.path.split('/')[0]; areas[a] = areas[a] || { files: 0, bytes: 0 }; areas[a].files++; areas[a].bytes += f.size; }
const manifest = { made: new Date().toISOString(), root, files: files.length, bytes: files.reduce((n, f) => n + f.size, 0), areas, list: files };
const json = JSON.stringify(manifest, null, 1);
if (out) { fs.writeFileSync(out, json); console.log('manifest: ' + files.length + ' files, ' + manifest.bytes + ' bytes → ' + out); } else process.stdout.write(json + '\n');
