/* Tiny zero-dependency static server for PatOS (used on Render / any Node host). */
/* Where the server keeps its data (Sync, PatDrop, community apps, push keys, analytics): PATOS_DATA, or else the volume
   Railway attaches (RAILWAY_VOLUME_MOUNT_PATH, set by Railway itself), or else ./data, which a redeploy wipes. */
if (!process.env.PATOS_DATA && process.env.RAILWAY_VOLUME_MOUNT_PATH) process.env.PATOS_DATA = process.env.RAILWAY_VOLUME_MOUNT_PATH;
if (!process.env.PATOS_DATA && process.env.RAILWAY_ENVIRONMENT) console.warn('PatOS: no volume attached: Sync, PatDrop, push keys and analytics are lost at every deploy (add a volume to this service).');
const http = require('http');
const fs = require('fs');
const path = require('path');
const yt = require('./yt.js');
const services = require('./services.js');
const syncServer = require('./sync-server.js');
const appsServer = require('./apps-server.js');
const linkServer = require('./link-server.js');
const proxyServer = require('./proxy-server.js');
const adminServer = require('./admin-server.js');
const pushServer = require('./push-server.js');
const analyticsServer = require('./analytics-server.js');
const patRelay = require('./pat-relay.js');
const dataRelay = require('./data-relay.js');
const backupServer = require('./backup-server.js');
const linuxNet = require('./linux-net.js');
const { sendFile, sendJSON, sendPyodide } = require('./http-util.js');
const updateManager = require('./update-manager.js');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.patapp': 'application/json'
};
const versions = updateManager.create({ root: ROOT });
/* 4.3: Cloud Chrome was removed. Its Chrome profile (sign-ins and cookies of the sites opened in it) is deleted from the data
   folder the first time this version starts, so nothing of it stays on the server (the legal texts say so). */
try { const old = path.resolve(process.env.PATOS_DATA || path.join(ROOT, 'data'), 'cloud-chrome'); if (fs.existsSync(old)) { fs.rmSync(old, { recursive: true, force: true }); console.log('PatOS: removed the old Cloud Chrome profile'); } } catch (e) { console.warn('PatOS: could not remove the old Cloud Chrome profile: ' + e.message); }
const updLog = []; // (see /api/updates/log)
// one step of the update log: kept in memory (GET /api/updates/log) and written to the server's log (Railway › Deploy Logs)
function updNote(dev, ev, d) {
  const e = { t: Date.now(), dev: String(dev || '?').slice(0, 24), ev: String(ev).slice(0, 40), d: JSON.stringify(d || {}).slice(0, 900) };
  updLog.push(e); if (updLog.length > 600) updLog.splice(0, updLog.length - 600);
  console.log('[update] ' + e.dev + ' ' + e.ev + ' ' + e.d);
}
// the browser asking for update files, seen from the server (works even with an old service worker on the device)
const browserOf = (req) => { const ua = String(req.headers['user-agent'] || ''); return ((/(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua) || [])[0] || 'browser') + (/Mobile/.test(ua) ? ' mobile' : '') + (/Windows/.test(ua) ? ' Windows' : /Mac OS/.test(ua) ? ' Mac' : /CrOS/.test(ua) ? ' ChromeOS' : /Android/.test(ua) ? ' Android' : /Linux/.test(ua) ? ' Linux' : ''); }; // which files each version of PatOS is made of (see update-manager.js)
versions.problems().forEach((p) => console.error('PatOS update setup: ' + p));

const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end('Bad request'); }
  /* (roadmap §8) after a move: PATOS_MOVED_TO=https://new-host on the OLD service sends every visit there (307 keeps the
     method and body, so sign-ins and Sync requests follow too). Unset, nothing changes. The backup routes stay here, so the
     old data can still be read for a final check. */
  { const moved = (process.env.PATOS_MOVED_TO || '').trim().replace(/\/+$/, ''); if (/^https:\/\/[^\s/]+$/.test(moved) && !p.startsWith('/api/backup/')) { res.writeHead(307, { Location: moved + req.url, 'Cache-Control': 'no-store' }); return res.end(); } }
  if (p.startsWith('/api/yt/')) return yt.handle(req, res, new URL(req.url, 'http://x'));
  if (p.startsWith('/api/news') || p.startsWith('/api/books/') || p === '/api/suggest' || p === '/api/frameable' || p === '/api/unfurl') return services.handle(req, res, new URL(req.url, 'http://x'));
  if (p.startsWith('/api/sync/')) return syncServer.handle(req, res, new URL(req.url, 'http://x'));
  if (p.startsWith('/api/link/')) return linkServer.handle(req, res, new URL(req.url, 'http://x'));
  if (p.startsWith('/api/apps/')) return appsServer.handle(req, res, new URL(req.url, 'http://x'));
  if (p.startsWith('/api/linux/')) return linuxNet.handle(req, res, new URL(req.url, 'http://x')).catch(() => { if (!res.headersSent) { res.writeHead(500); res.end(); } }); // Linux's internet (linux-net.js)
  // Cloud Chrome was removed in 4.3 (it is gone from the server): older versions still ask, and are told it isn't available
  if (p.startsWith('/api/cloud/')) { if (p === '/api/cloud/status') return sendJSON(req, res, 200, { available: false, removed: true }); res.writeHead(410, { 'Content-Type': 'application/json' }); return res.end('{"error":"Cloud Chrome was removed from PatOS"}'); }
  if (p === '/api/proxy') return proxyServer.handle(req, res, new URL(req.url, 'http://x')).catch(() => { if (!res.headersSent) { res.writeHead(502); res.end('Proxy error'); } else res.destroy(); }); // Patoogle (proxy-server.js)
  if (p === '/api/analytics' || p.startsWith('/api/analytics/')) return analyticsServer.handle(req, res, new URL(req.url, 'http://x')); // anonymous analytics (analytics-server.js)
  if (p.startsWith('/api/push/')) return pushServer.handle(req, res, new URL(req.url, 'http://x')); // Web Push for Messages (push-server.js)
  if (p.startsWith('/api/data/')) return dataRelay.handle(req, res, new URL(req.url, 'http://x')); // PatOS Data: the database on the owner's Mac (data-relay.js, macdb/)
  if (p.startsWith('/api/pat/')) return patRelay.handle(req, res, new URL(req.url, 'http://x')); // Pat Intelligence: to the owner's Mac and back (pat-relay.js)
  if (p.startsWith('/api/admin/')) return adminServer.handle(req, res, new URL(req.url, 'http://x')); // the PatOS account's powers (admin-server.js)
  if (p.startsWith('/api/backup/')) return backupServer.handle(req, res, new URL(req.url, 'http://x')); // backups and restores of the data folder, for moving hosts (backup-server.js, docs/RAILWAY-MIGRATION.md)
  if (p === '/apprequests' || p === '/apprequests/') return appsServer.page(req, res);
  if (p.startsWith('/pyodide/')) return sendPyodide(req, res, p).then((ok) => { if (!ok) { res.writeHead(404); res.end('Not found'); } });
  if (p === '/api/config') return sendJSON(req, res, 200, { googleCx: (process.env.GOOGLE_CX || '').trim() });
  if (p === '/recovery' || p === '/recovery/' || p === '/software-update' || p === '/software-update/') {
    return sendFile(req, res, path.join(ROOT, 'recovery.html'), TYPES['.html'], { 'Cache-Control': 'no-store' }).then((ok) => {
      if (!ok) { res.writeHead(404); res.end('Not found'); }
    }).catch(() => { if (!res.headersSent) { res.writeHead(500); res.end('Could not open PatOS Recovery.'); } });
  }
  // the list of PatOS versions and what changed in each (read fresh, so a running PatOS can see the newest one)
  // (update log, from the server's side: what this browser asks for while updating)
  if (p === '/sw.js' || p === '/' || p === '/index.html' || p === '/api/updates/beta' || (p.startsWith('/_v/') && p.endsWith('/patos-release.json'))) {
    const ck = (/(?:^|;\s*)patos_ch=([0-9a-z.]{1,20})/.exec(req.headers.cookie || '') || [])[1] || '';
    updNote('srv:' + browserOf(req), 'GET ' + p, { sw: req.headers['service-worker'] === 'script' || undefined, cookie: ck || undefined, cache: req.headers['cache-control'] || undefined });
  }
  if (p === '/api/updates' || p === '/api/updates/beta') {
    let all = []; try { all = JSON.parse(fs.readFileSync(path.join(ROOT, 'updates.json'), 'utf8')); } catch (e) {}
    return sendJSON(req, res, 200, p === '/api/updates' ? all.filter((r) => !r.beta).map((r) => (/^\d+\.\d+\.\d+$/.test(String(r.version)) && fs.existsSync(path.join(ROOT, 'releases', r.version, 'index.html')) ? Object.assign({}, r, { available: true }) : r)) : all.find((r) => r.beta) || null); // (available: a frozen copy exists, so a device can go back to it) // releases, or the beta being built
  }
  // (5.0) notices from the PatOS team: notices.json (a list; see docs/NOTICES.md), plus one made by itself when the newest finished
  // version says "installNow" in updates.json (a 10-second countdown, then the update). Read fresh, like the list of versions.
  if (p === '/api/notices') {
    let list = []; try { const l = JSON.parse(fs.readFileSync(path.join(ROOT, 'notices.json'), 'utf8')); if (Array.isArray(l)) list = l.filter((n) => n && typeof n.id === 'string'); } catch (e) {}
    let all = []; try { all = JSON.parse(fs.readFileSync(path.join(ROOT, 'updates.json'), 'utf8')); } catch (e) {}
    const r = all.find((x) => x && !x.beta && /^\d+\.\d+\.\d+$/.test(String(x.version)));
    if (r && r.installNow) {
      const v = String(r.version).replace(/\.0$/, '');
      const afterS = Math.min(3600, Math.max(0, +r.installAfter || 0)), after = afterS && Math.max(1, Math.round(afterS / 60)); // (5.1) "installAfter": the service worker restarts on it later
      const notice = after ? (suffix, when) => ({ id: 'install-' + r.version + suffix, when,
        title: { en: 'PatOS ' + v + ' is here', fr: 'PatOS ' + v + ' est arrivé' },
        text: { en: 'PatOS will update to ' + v + ' by itself in about ' + after + ' minutes. Your windows come back after. To update right away, choose Update Now.', fr: 'PatOS passera à ' + v + ' tout seul dans environ ' + after + ' minutes. Tes fenêtres reviennent ensuite. Pour le faire tout de suite, choisis Mettre à jour.' },
        buttons: [{ label: { en: 'Later', fr: 'Plus tard' }, action: 'dismiss' }, { label: { en: 'Update Now', fr: 'Mettre à jour' }, action: 'stable:' + r.version, primary: true }] })
        : (suffix, when) => ({ id: 'install-' + r.version + suffix, forceVersion: r.version, when, countdown: 10, then: 'stable:' + r.version,
        title: { en: 'PatOS ' + v + ' is here', fr: 'PatOS ' + v + ' est arrivé' },
        text: { en: 'PatOS will update to ' + v + ' in {s} seconds. Your windows come back after.', fr: 'PatOS passera à ' + v + ' dans {s} secondes. Tes fenêtres reviennent ensuite.' },
        buttons: [{ label: { en: 'Update Now', fr: 'Mettre à jour' }, action: 'stable:' + r.version, primary: true }] });
      const stableWhen = r.forceFrom ? { channel: 'stable', below: r.version, atLeast: r.forceFrom } : { channel: 'stable', below: r.version };
      list.unshift(notice('', stableWhen));
      if (!r.forceFrom && !r.stableOnly) list.unshift(notice('-beta', { channel: 'beta' }));
    }
    return sendJSON(req, res, 200, list);
  }
  // the files of one version of PatOS: /_v/<version>/<file> (see update-manager.js and sw.js)
  if (p.startsWith('/_v/')) {
    const parts = p.split('/'); const r = versions.resolve(parts[2] || '');
    if (!r) { res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }); return res.end('No such version'); }
    const rel = parts.slice(3).join('/');
    if (rel === 'patos-release.json') return sendJSON(req, res, 200, versions.manifestOf(r));
    const vfile = versions.fileOf(r, rel);
    if (!vfile) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    return sendFile(req, res, vfile, TYPES[path.extname(vfile).toLowerCase()] || 'application/octet-stream').then((ok) => { if (!ok) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); } }).catch(() => { res.writeHead(500); res.end(); });
  }
  // the update log: what devices' service workers did while updating (anonymous: a random device number and version names only).
  // Kept in memory (the last 600 steps), to find out why a device doesn't move to a version. GET reads it, POST adds a step.
  if (p === '/api/updates/log') {
    if (req.method === 'POST') {
      let body = ''; req.on('data', (c) => { body += c; if (body.length > 4000) req.destroy(); });
      return req.on('end', () => { try { const e = JSON.parse(body); if (e && typeof e.dev === 'string' && typeof e.ev === 'string') updNote(e.dev.slice(0, 12), e.ev, e.d); } catch (er) {} res.writeHead(204, { 'Cache-Control': 'no-store' }); res.end(); });
    }
    const dev = new URL(req.url, 'http://x').searchParams.get('dev');
    return sendJSON(req, res, 200, dev ? updLog.filter((x) => x.dev === dev) : updLog.slice(-200));
  }
  if (p === '/api/ping') { res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); return res.end('{"patos":true}'); }
  // the plain address shows the newest finished version (or the beta, when the server is started with PATOS_ROOT=beta)
  const ch = (/(?:^|;\s*)patos_ch=([0-9a-z.]{1,20})/.exec(req.headers.cookie || '') || [])[1] || ''; // (the version this device installed)
  const file = versions.rootFile(p, ch);
  if (!file) { res.writeHead(404); return res.end('Not found'); }
  sendFile(req, res, file, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', { Vary: 'Accept-Encoding, Cookie' }).then((ok) => { if (!ok) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found'); } }).catch(() => { res.writeHead(500); res.end('Server error'); });
});
// WebSockets: only Linux's internet relay (linux-net.js); Cloud Chrome's live connection was removed in 4.3
server.on('upgrade', (req, sock) => { if (String(req.url).startsWith('/api/linux/wisp')) linuxNet.upgrade(req, sock); else sock.destroy(); });
server.keepAliveTimeout = 65000; server.headersTimeout = 70000;
server.listen(PORT, () => { console.log('PatOS running on port ' + PORT); try { yt.warm(); } catch (e) {} });
