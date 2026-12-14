/* PatOS 5.0.3 — brings into PatOS Data what was written to Firestore after the first import (Mac-only tool).
     node macdb/tools/catch-up.js <first export.json> <later export.json> [PatOS Data folder] [--dry]
   Run it with the agent stopped. Between the two exports, devices still on 5.0.2 kept writing to Firestore while devices on
   5.0.3 wrote to PatOS Data. Each document is compared three ways (first export, later export, PatOS Data now):
   - not changed in Firestore: nothing to do;
   - changed in Firestore, not on the Mac: the Firestore version is taken (added, changed, or removed);
   - changed on both sides: the Mac's version is kept, and both are written to a report beside the later export, so nothing is
     lost and the owner can look. Nothing is ever removed from PatOS Data that the Mac changed. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { Store, stable } = require('../store.js');
const { convert } = require('./import-backup.js');

const MEMORY_ONLY = (p) => /^spaces\/[^/]+\/presence\//.test(p);
const NOT_DATA = (p) => /^fallback(Messages)?\//.test(p); // (Firestore's own: the Mac's copy of who is in each chat, and messages waiting for the Mac, which it moves itself)
// the same document always gives the same string, whatever order Firestore gave its fields in
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v));
// what PatOS Data would keep of a document (memory-only fields such as "typing…" are not saved), as one comparable string
function key(p, d) {
  if (d === undefined) return '';
  const w = Store.where(p); const o = Store.strip(JSON.parse(JSON.stringify(d, (k, v) => v)));
  if (w && w.strip) w.strip.forEach((f) => delete o[f]);
  return canon(JSON.parse(stable(o)));
}
function plan(first, later, store) {
  const A = new Map(convert(first).docs.map((d) => [d.path, d.data]));
  const B = new Map(convert(later).docs.map((d) => [d.path, d.data]));
  const res = { add: [], change: [], remove: [], conflicts: [], same: 0 };
  for (const p of new Set([...A.keys(), ...B.keys()])) {
    if (MEMORY_ONLY(p) || NOT_DATA(p)) continue;
    const a = A.get(p), b = B.get(p), l = store.has(p) ? store.get(p) : undefined;
    const ka = key(p, a), kb = key(p, b), kl = key(p, l);
    if (ka === kb || kl === kb) { res.same++; continue; } // (Firestore didn't change it, or the Mac already has the same)
    if (kl !== ka) { res.conflicts.push({ path: p, first: a === undefined ? null : a, firestore: b === undefined ? null : b, mac: l === undefined ? null : l }); continue; }
    if (b === undefined) res.remove.push({ op: 'delete', path: p });
    else (a === undefined ? res.add : res.change).push({ op: 'set', path: p, data: b });
  }
  return res;
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), dry = process.argv.includes('--dry');
  if (args.length < 2) { console.error('usage: catch-up.js <first export.json> <later export.json> [folder] [--dry]'); process.exit(2); }
  const root = args[2] || path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'PatOS Data');
  const first = JSON.parse(fs.readFileSync(args[0], 'utf8')), later = JSON.parse(fs.readFileSync(args[1], 'utf8'));
  const s = new Store(root, { watch: false }); const n = s.load();
  if (!n) { console.error('PatOS Data is empty at ' + root + ': import first (import-backup.js).'); process.exit(1); }
  const r = plan(first, later, s);
  console.log('PatOS Data: ' + n + ' documents. From Firestore: ' + r.add.length + ' to add, ' + r.change.length + ' to change, ' + r.remove.length + ' to remove; ' + r.conflicts.length + ' changed on both sides (the Mac’s version is kept)');
  r.add.concat(r.change, r.remove).slice(0, 40).forEach((c) => console.log('  ' + (c.op === 'delete' ? '-' : r.add.includes(c) ? '+' : '~') + ' ' + c.path));
  if (r.conflicts.length) {
    const out = args[1].replace(/\.json$/, '') + '-conflicts.json';
    if (!dry) { fs.writeFileSync(out, JSON.stringify(r.conflicts, null, 1)); fs.chmodSync(out, 0o600); }
    r.conflicts.slice(0, 40).forEach((c) => console.log('  ! ' + c.path));
    console.log((dry ? 'would write ' : 'both versions are in ') + out);
  }
  if (dry) return;
  const todo = r.add.concat(r.change, r.remove);
  for (let i = 0; i < todo.length; i += 500) s.apply(todo.slice(i, i + 500));
  await s.flush();
  const check = new Store(root, { watch: false }); console.log('done: PatOS Data now holds ' + check.load() + ' documents');
}
if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
module.exports = { plan };
