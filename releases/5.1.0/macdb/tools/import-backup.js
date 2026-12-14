/* PatOS 5.0.3 — puts a Firestore backup (made by firestore-export.js) into PatOS Data (Mac-only tool).
     node macdb/tools/import-backup.js <backup.json> [PatOS Data folder] [--merge] [--dry]
   - Firestore's typed values become plain JSON (dates stay dates).
   - Sync's saved items were split into pieces under 1 MB in Firestore (accounts/<uid>/chunks); they are put back together
     here into one saved item each (accounts/<uid>/records/<rid>: { t, del, iv, at, data }), still encrypted.
   - The folder must be empty, unless --merge: then only documents that aren't there yet are added (nothing is replaced).
   - --dry: checks and counts, writes nothing. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { Store, Ts } = require('../store.js');

function plain(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return new Ts(Date.parse(v.timestampValue));
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = plain(x); return o; }
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain);
  if ('referenceValue' in v) return String(v.referenceValue);
  if ('bytesValue' in v) return String(v.bytesValue);
  if ('geoPointValue' in v) return Object.assign({}, v.geoPointValue);
  return null;
}
const fields = (f) => { const o = {}; for (const [k, x] of Object.entries(f || {})) o[k] = plain(x); return o; };

/* the backup's documents -> [{ path, data }] for PatOS Data, and a report */
function convert(backup) {
  const out = [], report = { documents: 0, records: 0, recordsIncomplete: [], skipped: [] };
  const chunks = new Map(); // 'uid|c<rid>.<t>.<i>' -> d
  for (const d of backup.documents) { const m = /^accounts\/([^/]+)\/chunks\/(.+)$/.exec(d.path); if (m && !d.missing) chunks.set(m[1] + '|' + m[2], plain(d.fields.d)); }
  for (const d of backup.documents) {
    if (d.missing) continue; // (a document that only holds others, like scores/<board>)
    const p = d.path;
    if (/^accounts\/[^/]+\/chunks\//.test(p)) continue;
    const rec = /^accounts\/([^/]+)\/records\/r(.+)$/.exec(p);
    if (rec) {
      const [, uid, rid] = rec; const x = fields(d.fields); report.records++;
      const item = { t: x.t, del: !!x.del, iv: x.iv || '', at: x.at instanceof Ts ? x.at : new Ts(Date.parse(d.updateTime) || 0) };
      if (!item.del) {
        let data = '', ok = true; for (let i = 0; i < (x.n || 0); i++) { const c = chunks.get(uid + '|c' + rid + '.' + x.t + '.' + i); if (typeof c !== 'string') { ok = false; break; } data += c; }
        if (!ok) { report.recordsIncomplete.push(p); continue; } // (Firestore never showed these either: a save that didn't finish)
        item.data = data;
      }
      out.push({ path: 'accounts/' + uid + '/records/' + rid, data: item }); continue;
    }
    if (!Store.okPath(p)) { report.skipped.push(p); continue; }
    out.push({ path: p, data: fields(d.fields) });
  }
  report.documents = out.length;
  return { docs: out, report };
}

async function main() {
  const args = process.argv.slice(2).filter((a) => !a.startsWith('--')), flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
  const file = args[0]; if (!file) { console.error('usage: import-backup.js <backup.json> [folder] [--merge] [--dry]'); process.exit(2); }
  const root = args[1] || path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs', 'PatOS Data');
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { docs, report } = convert(backup);
  const s = new Store(root, { watch: false }); const had = s.load();
  if (had && !flags.includes('--merge')) { console.error('PatOS Data already holds ' + had + ' documents: nothing done (use --merge to add only what is missing).'); process.exit(1); }
  const todo = docs.filter((d) => !s.has(d.path));
  console.log('backup: ' + backup.count + ' Firestore documents -> ' + docs.length + ' PatOS Data documents (' + report.records + ' saved items put back together' + (report.recordsIncomplete.length ? ', ' + report.recordsIncomplete.length + ' unfinished ones left out' : '') + ')');
  if (report.skipped.length) console.log('skipped (unusable names): ' + report.skipped.join(', '));
  console.log((flags.includes('--merge') ? 'to add: ' : 'to write: ') + todo.length + ' into ' + root);
  if (flags.includes('--dry')) return;
  for (let i = 0; i < todo.length; i += 500) s.apply(todo.slice(i, i + 500).map((d) => ({ op: 'set', path: d.path, data: d.data })));
  await s.flush();
  const check = new Store(root, { watch: false }); const n = check.load();
  console.log('done: PatOS Data now holds ' + n + ' documents');
}
if (require.main === module) main().catch((e) => { console.error(e && e.stack || e); process.exit(1); });
module.exports = { convert, plain };
