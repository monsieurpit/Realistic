/* Small helpers for the PatOS server: compressed JSON, and static files that are compressed once and cached. */
'use strict';
const zlib = require('zlib');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { promisify } = require('util');
const gzip = promisify(zlib.gzip), brotli = promisify(zlib.brotliCompress);

/* Sent with every file: the browser must trust the Content-Type (no guessing a text file is a script), and PatOS's pages may only
   be shown inside PatOS itself, so another site can't put PatOS in an invisible frame and trick clicks (passwords, accounts). */
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
const PAGE = { 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "frame-ancestors 'self'" };
const pick = (req) => { const a = String(req.headers['accept-encoding'] || ''); return /\bbr\b/.test(a) ? 'br' : /\bgzip\b/.test(a) ? 'gzip' : null; };
const compressible = (type) => /^(text\/|application\/(json|javascript|manifest\+json|wasm)|image\/svg)/.test(type);

async function sendJSON(req, res, code, obj, headers) {
  const body = Buffer.from(JSON.stringify(obj));
  const h = Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', Vary: 'Accept-Encoding' }, SAFE, headers || {});
  const enc = body.length > 800 ? pick(req) : null;
  if (!enc) { res.writeHead(code, h); return res.end(body); }
  const out = await (enc === 'br' ? brotli(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }) : gzip(body));
  h['Content-Encoding'] = enc; res.writeHead(code, h); res.end(out);
}

/* Files are compressed once and kept in memory, but only up to a budget (PATOS_FILE_CACHE_MB, 96 MB by default), least recently
   used first out. (5.0.3: the cache used to keep every file of every version ever asked for, raw and twice compressed, and filled
   the server's memory.) The same file asked for by many people at once is read and compressed once, not once per request. Files
   over 8 MB (Python's) are never kept: they are streamed from the disk. */
const BUDGET = Math.max(16, +process.env.PATOS_FILE_CACHE_MB || 96) * 1048576, BIG = 8 * 1048576, KEEP_RAW = 256 * 1024;
const files = new Map(); // file path -> { mtimeMs, size, etag, raw, br, gz, bytes } (Map order = least recently used first)
let cached = 0;
const touch = (file, f) => { files.delete(file); files.set(file, f); };
function account(f, add) { f.bytes += add; cached += add; for (const [k, v] of files) { if (cached <= BUDGET) break; if (v === f) continue; files.delete(k); cached -= v.bytes; } }
const busy = new Map(); // one read or compression at a time per file and kind
const once = (key, fn) => { if (busy.has(key)) return busy.get(key); const p = fn().finally(() => busy.delete(key)); busy.set(key, p); return p; };
async function entry(file, st) {
  let f = files.get(file);
  if (f && f.mtimeMs === st.mtimeMs && f.size === st.size) { touch(file, f); return f; }
  return once('r' + file, async () => {
    const raw = await fs.promises.readFile(file);
    if (f && files.get(file) === f) { files.delete(file); cached -= f.bytes; }
    f = { mtimeMs: st.mtimeMs, size: st.size, etag: '"' + crypto.createHash('sha1').update(raw).digest('base64').slice(0, 20) + '"', raw: null, br: null, gz: null, bytes: 0, _raw: raw };
    files.set(file, f); if (raw.length <= KEEP_RAW) { f.raw = raw; account(f, raw.length); }
    return f;
  });
}
const rawOf = async (file, f) => f.raw || f._raw || fs.promises.readFile(file);
async function packed(file, f, enc) {
  if (f[enc]) return f[enc];
  return once(enc + file, async () => {
    const raw = await rawOf(file, f);
    const out = enc === 'br' ? await brotli(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: raw.length > 2e6 ? 5 : 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }) : await gzip(raw, { level: 9 });
    if (files.get(file) === f && !f[enc]) { f[enc] = out; account(f, out.length); }
    return out;
  });
}
async function sendFile(req, res, file, type, extra) {
  let st; try { st = await fs.promises.stat(file); } catch (e) { return false; }
  if (!st.isFile()) return false;
  const h = Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-cache', Vary: 'Accept-Encoding' }, SAFE, /^text\/html/.test(type) ? PAGE : null, extra || {});
  if (st.size > BIG) { // streamed, never kept (its ETag comes from its size and time, not its bytes)
    h.ETag = '"s' + st.size.toString(36) + '-' + Math.floor(st.mtimeMs).toString(36) + '"';
    if (req.headers['if-none-match'] === h.ETag) { res.writeHead(304, h); res.end(); return true; }
    const enc = compressible(type) && /\bgzip\b/.test(String(req.headers['accept-encoding'] || '')) ? 'gzip' : null;
    if (!enc) h['Content-Length'] = st.size; else h['Content-Encoding'] = 'gzip';
    res.writeHead(200, h); if (req.method === 'HEAD') { res.end(); return true; }
    const src = fs.createReadStream(file); src.on('error', () => res.destroy());
    (enc ? src.pipe(zlib.createGzip({ level: 6 })) : src).pipe(res);
    return true;
  }
  const f = await entry(file, st); h.ETag = f.etag;
  try {
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); res.end(); return true; }
    const enc = compressible(type) && st.size > 600 ? pick(req) : null;
    const body = enc ? await packed(file, f, enc) : await rawOf(file, f);
    if (enc) h['Content-Encoding'] = enc;
    h['Content-Length'] = body.length;
    res.writeHead(200, h); res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  } finally { f._raw = null; }
}
sendFile._stats = () => ({ files: files.size, bytes: cached, budget: BUDGET });

/* Pyodide (Python for the browser) is fetched once from its official CDN and kept on disk, so schools that block the CDN can still run Python */
const os = require('os');
const PY_VER = 'v0.26.4', PY_DIR = path.join(os.tmpdir(), 'patos-pyodide-' + PY_VER);
const PY_OK = /^\/pyodide\/[A-Za-z0-9._+-]+\.(js|mjs|wasm|zip|json|whl|data|tar)$/;
const pyFetching = new Map();
async function pyFile(name) {
  const file = path.join(PY_DIR, name);
  try { await fs.promises.access(file); return file; } catch (e) {}
  if (pyFetching.has(name)) return pyFetching.get(name);
  const p = (async () => {
    await fs.promises.mkdir(PY_DIR, { recursive: true });
    const r = await fetch('https://cdn.jsdelivr.net/pyodide/' + PY_VER + '/full/' + name);
    if (!r.ok) throw new Error('CDN ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer()); const tmp = file + '.' + process.pid + '.part';
    await fs.promises.writeFile(tmp, buf); await fs.promises.rename(tmp, file); return file;
  })().finally(() => pyFetching.delete(name));
  pyFetching.set(name, p); return p;
}
async function sendPyodide(req, res, pathname) {
  if (!PY_OK.test(pathname)) return false;
  const name = pathname.slice('/pyodide/'.length); let file;
  try { file = await pyFile(name); } catch (e) { res.writeHead(502, { 'Content-Type': 'text/plain' }); res.end('Python files are not available: ' + e.message); return true; }
  const type = { js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', wasm: 'application/wasm', json: 'application/json', zip: 'application/zip' }[name.split('.').pop()] || 'application/octet-stream';
  const ok = await sendFile(req, res, file, type, { 'Cache-Control': 'public, max-age=604800, immutable' }); if (!ok) { res.writeHead(404); res.end('Not found'); }
  return true;
}
module.exports = { sendJSON, sendFile, sendPyodide };
