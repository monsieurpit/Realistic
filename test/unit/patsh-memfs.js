/* An in-memory stand-in for PatOS.fs (the parts the shell uses), for the patsh unit tests. */
'use strict';
module.exports = function memfs(seed) {
  const root = { type: 'dir', children: {}, mtime: 1 };
  const norm = (p) => { const parts = []; String(p || '/').replace(/^~/, '').split('/').forEach((x) => { if (!x || x === '.') return; if (x === '..') parts.pop(); else parts.push(x); }); return '/' + parts.join('/'); };
  const get = (p) => { let n = root; for (const k of norm(p).split('/').filter(Boolean)) { if (!n || n.type !== 'dir') return null; n = n.children[k]; } return n || null; };
  const parent = (p) => { p = norm(p); const i = p.lastIndexOf('/'); return { dir: p.slice(0, i) || '/', name: p.slice(i + 1) }; };
  const trash = [];
  const fs = {
    norm, get, isSystem: (p) => norm(p).startsWith('/System'), isRoot: () => false,
    exists: (p) => !!get(p), isDir: (p) => { const n = get(p); return !!n && n.type === 'dir'; },
    read: (p) => { const n = get(p); return n && n.type === 'file' ? n.content : null; },
    write(p, c, extra) { const { dir, name } = parent(p); const d = get(dir); if (!d || d.type !== 'dir') throw new Error('No such folder: ' + dir); d.children[name] = Object.assign({ type: 'file', content: String(c), mtime: Date.now() }, extra || {}); return norm(p); },
    mkdir(p) { const { dir, name } = parent(p); const d = get(dir); if (!d) throw new Error('No such folder'); if (d.children[name]) throw new Error(name + ' already exists'); d.children[name] = { type: 'dir', children: {}, mtime: Date.now() }; return norm(p); },
    remove(p, permanent) { const { dir, name } = parent(p); const d = get(dir); if (!d || !d.children[name]) throw new Error('Not found'); if (!permanent) trash.push(name); delete d.children[name]; },
    rename(p, nn) { const { dir, name } = parent(p); const d = get(dir); d.children[nn] = d.children[name]; delete d.children[name]; return norm(dir + '/' + nn); },
    move(p, to) { const { dir, name } = parent(p); const d = get(dir); const t = get(to); t.children[name] = d.children[name]; delete d.children[name]; return norm(to + '/' + name); },
    copy(p, to) { const { name } = parent(p); const t = get(to); t.children[name] = JSON.parse(JSON.stringify(get(p))); return norm(to + '/' + name); },
    size(n) { if (!n) return 0; return n.type === 'file' ? (n.content || '').length : Object.values(n.children).reduce((a, c) => a + fs.size(c), 0); },
    list(p) { const n = get(p); if (!n || n.type !== 'dir') return []; return Object.keys(n.children).map((name) => ({ name, path: norm(p + '/' + name), ...n.children[name] })); },
    trash
  };
  Object.entries(seed || {}).forEach(([p, c]) => { const parts = norm(p).split('/').filter(Boolean); let cur = ''; parts.slice(0, -1).forEach((x) => { cur += '/' + x; if (!get(cur)) fs.mkdir(cur); }); if (c === null) fs.mkdir(p); else fs.write(p, c); });
  return fs;
};
