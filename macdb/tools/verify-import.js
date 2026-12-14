#!/usr/bin/env node
/* Checks a PatOS Data folder against a Firestore backup (firestore-export.js), document by document and byte for byte:
   every document of the backup must be in the folder with the same fields and values (times to the millisecond), and every
   saved item (Sync) must be the exact text its pieces made in Firestore. It reads the backup on its own (not with
   import-backup.js's code), so a mistake there can't hide here.
   Usage: node macdb/tools/verify-import.js <backup.json> [folder]   (exit code 0 = all there and equal) */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { Store, Ts } = require('../store.js');

/* Firestore's typed value -> a plain value, times as { $ms } */
function val(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return { $ms: Date.parse(v.timestampValue) };
  if ('mapValue' in v) { const o = {}; for (const k of Object.keys(v.mapValue.fields || {})) o[k] = val(v.mapValue.fields[k]); return o; }
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('referenceValue' in v) return v.referenceValue;
  if ('bytesValue' in v) return v.bytesValue;
  if ('geoPointValue' in v) return Object.assign({}, v.geoPointValue);
  return { $unknown: JSON.stringify(v) };
}
/* a stored value in the same shape */
function norm(v) {
  if (v instanceof Ts) return { $ms: v.ms };
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = norm(v[k]); return o; }
  return v;
}
function same(a, b, at, diffs) {
  if (a === b) return;
  if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) return;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) { diffs.push(at + ': ' + JSON.stringify(a).slice(0, 80) + ' ≠ ' + JSON.stringify(b).slice(0, 80)); return; }
  const keys = new Set(Object.keys(a).concat(Object.keys(b)));
  for (const k of keys) same(a[k], b[k], at + '.' + k, diffs);
}

function verify(backup, store) {
  const MEMORY_ONLY = (p) => /^spaces\/[^/]+\/presence\//.test(p); // (who is in a space right now: never saved, as before)
  const chunks = new Map(); for (const d of backup.documents) { const m = /^accounts\/([^/]+)\/chunks\/(.+)$/.exec(d.path); if (m && !d.missing) chunks.set(m[1] + '|' + m[2], d.fields.d.stringValue); }
  const res = { checked: 0, items: 0, itemBytes: 0, unfinished: 0, memoryOnly: 0, missing: [], different: [] };
  for (const d of backup.documents) {
    if (d.missing || /^accounts\/[^/]+\/chunks\//.test(d.path)) continue;
    if (MEMORY_ONLY(d.path)) { res.memoryOnly++; continue; }
    const rec = /^accounts\/([^/]+)\/records\/r(.+)$/.exec(d.path);
    if (rec) {
      const f = d.fields; const n = Number((f.n && f.n.integerValue) || 0), t = Number(f.t.integerValue != null ? f.t.integerValue : f.t.doubleValue), del = !!(f.del && f.del.booleanValue);
      let data = ''; let whole = true; if (!del) for (let i = 0; i < n; i++) { const c = chunks.get(rec[1] + '|c' + rec[2] + '.' + t + '.' + i); if (c == null) { whole = false; break; } data += c; }
      if (!whole) { res.unfinished++; continue; } // (a save that never finished: Firestore never gave it out either)
      const got = store.get('accounts/' + rec[1] + '/records/' + rec[2]); res.checked++; res.items++;
      if (!got) { res.missing.push(d.path); continue; }
      const diffs = [];
      if (got.t !== t) diffs.push('t'); if (!!got.del !== del) diffs.push('del'); if ((got.iv || '') !== ((f.iv && f.iv.stringValue) || '')) diffs.push('iv');
      if (!del && got.data !== data) diffs.push('data (' + String(got.data || '').length + ' vs ' + data.length + ' characters)');
      if (f.at && f.at.timestampValue && (!(got.at instanceof Ts) || got.at.ms !== Date.parse(f.at.timestampValue))) diffs.push('at');
      if (diffs.length) res.different.push(d.path + ': ' + diffs.join(', ')); else res.itemBytes += data.length;
      continue;
    }
    res.checked++;
    const got = store.get(d.path); if (!got) { res.missing.push(d.path); continue; }
    const want = {}; for (const k of Object.keys(d.fields || {})) want[k] = val(d.fields[k]);
    if (/^conversations\/[^/]+$/.test(d.path)) delete want.typing; // ("typing…" is kept in memory only, as it should: it is seconds old or nothing)
    const diffs = []; same(want, norm(got), d.path, diffs);
    if (diffs.length) res.different.push(...diffs.slice(0, 5));
  }
  return res;
}

if (require.main === module) {
  const file = process.argv[2]; if (!file) { console.error('usage: verify-import.js <backup.json> [folder]'); process.exit(2); }
  const root = process.argv[3] || path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'PatOS Data');
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  const store = new Store(root, { watch: false }); const n = store.load();
  const r = verify(backup, store);
  console.log('PatOS Data: ' + n + ' documents in ' + root);
  console.log('checked ' + r.checked + ' documents of the backup (' + r.items + ' saved items, ' + (r.itemBytes / 1048576).toFixed(1) + ' MB compared byte for byte); ' + r.unfinished + ' unfinished saves and ' + r.memoryOnly + ' "who is here" left out on purpose');
  if (r.missing.length) console.log('MISSING (' + r.missing.length + '):\n  ' + r.missing.slice(0, 50).join('\n  '));
  if (r.different.length) console.log('DIFFERENT (' + r.different.length + '):\n  ' + r.different.slice(0, 50).join('\n  '));
  if (!r.missing.length && !r.different.length) console.log('OK: everything is there, and the same.');
  process.exit(r.missing.length || r.different.length ? 1 : 0);
}
module.exports = { verify };
