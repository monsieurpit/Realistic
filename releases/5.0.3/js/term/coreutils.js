/* patsh 2 commands (4.3): the programs the shell runs (js/term/shell.js runs them; js/apps/terminal.js shows them).
   Each one: { run(ctx), usage, desc, cat }. ctx gives args, stdin (a reader: read, readAll, readLine, lines()), out/err/print/
   error, fs (PatOS's files as a Unix file system), resolve(path), display(path), session, io, sleep(ms) (stops on Ctrl+C), check().
   They behave like their Unix namesakes, with the flags people actually use, and the same error messages and exit codes.
   PatOS's own commands (open, theme, wallpaper, neofetch, sudo, ps/kill on real PatOS processes, python, node…) are here too. */
(function (G) {
  'use strict';
  const C = {};
  const P = () => (typeof PatOS !== 'undefined' ? PatOS : null);
  const def = (name, usage, desc, cat, run, more) => { C[name] = { run, usage, desc, cat, more }; };
  const alias = (name, to) => { C[name] = Object.assign({}, C[to], { aliasOf: to }); };
  const A = { bold: (s, ctx) => (ctx && !ctx.isTTY ? s : '\x1b[1m' + s + '\x1b[0m'), color: (n, s, ctx) => (ctx && !ctx.isTTY ? s : '\x1b[' + n + 'm' + s + '\x1b[0m') };

  /* flags: spec "lahR1t" for switches, "n:" for one with a value; long names map to short ones */
  function flags(args, spec, long) {
    const f = {}, o = {}, rest = []; long = long || {};
    const takes = new Set((spec.match(/\w:/g) || []).map((x) => x[0]));
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '--') { rest.push(...args.slice(i + 1)); break; }
      if (a.startsWith('--') && a.length > 2) { const [k, v] = a.slice(2).split('='); const sh = long[k]; if (sh) { if (takes.has(sh)) o[sh] = v != null ? v : args[++i]; else f[sh] = true; } else f[k] = v == null ? true : v; continue; }
      if (a[0] === '-' && a.length > 1 && !/^-\d/.test(a)) {
        for (let j = 1; j < a.length; j++) { const ch = a[j]; if (takes.has(ch)) { o[ch] = a.slice(j + 1) || args[++i]; break; } f[ch] = true; }
        continue;
      }
      rest.push(a);
    }
    return { f, o, rest };
  }
  // text from the files named (or stdin when there are none, or "-")
  async function* inputs(ctx, files) {
    if (!files.length) { yield { name: '-', text: await ctx.stdin.readAll() }; return; }
    for (const n of files) {
      if (n === '-') { yield { name: '-', text: await ctx.stdin.readAll() }; continue; }
      const p = ctx.resolve(n); const st = ctx.fs.stat(p);
      if (!st) { ctx.error(n + ': No such file or directory'); ctx.failed = true; continue; }
      if (st.type === 'dir') { ctx.error(n + ': Is a directory'); ctx.failed = true; continue; }
      yield { name: n, text: ctx.fs.read(p) || '' };
    }
  }
  const lines = (t) => { if (!t) return []; const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
  const human = (n) => { const u = ['B', 'K', 'M', 'G', 'T']; let i = 0; n = +n || 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return (i && n < 10 ? n.toFixed(1) : Math.round(n)) + u[i]; };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const lsDate = (t) => { const d = new Date(t || 0); const old = Date.now() - d > 180 * 864e5; return MON[d.getMonth()] + ' ' + String(d.getDate()).padStart(2) + ' ' + (old ? String(d.getFullYear()).padStart(5) : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')); };
  const user = (ctx) => ctx.env.USER || 'user';

  /* ================= files ================= */
  def('ls', 'ls [-1aAlhRtrSdF] [path…]', 'list a folder', 'files', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'aAlhRtrSd1Fcp', { all: 'a', 'almost-all': 'A', human: 'h', recursive: 'R', reverse: 'r', directory: 'd', classify: 'F' });
    const targets = rest.length ? rest : ['.']; let st = 0; const many = targets.length > 1 || f.R;
    const name = (e, full) => { const isX = e.type === 'file' && /x/.test(e.mode || ''); const suf = f.F ? (e.type === 'dir' ? '/' : isX ? '*' : '') : f.p && e.type === 'dir' ? '/' : ''; const n = full || e.name; return (e.type === 'dir' ? A.color('1;34', n, ctx) : isX ? A.color('1;32', n, ctx) : n) + suf; };
    const row = (e, full) => { const mode = e.mode || (e.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'); const sz = f.h ? human(e.size) : String(e.size || 0); return mode + '  1 ' + user(ctx).padEnd(8) + ' staff  ' + sz.padStart(f.h ? 5 : 8) + ' ' + lsDate(e.mtime) + ' ' + name(e, full); };
    const sortL = (l) => { l.sort(f.t ? (a, b) => (b.mtime || 0) - (a.mtime || 0) : f.S ? (a, b) => (b.size || 0) - (a.size || 0) : (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })); if (f.r) l.reverse(); return l; };
    const cols = (ctx.io && ctx.io.cols && ctx.io.cols()) || 80;
    const grid = (items) => {
      if (!ctx.isTTY || f['1']) { items.forEach((e) => ctx.print(name(e))); return; }
      if (!items.length) return;
      const w = Math.max(...items.map((e) => e.name.length + (f.F || f.p ? 1 : 0))) + 2; const per = Math.max(1, Math.floor(cols / w)); const rows = Math.ceil(items.length / per);
      for (let r = 0; r < rows; r++) { let s = ''; for (let c = 0; c < per; c++) { const e = items[c * rows + r]; if (!e) continue; const plain = e.name.length + (f.F && (e.type === 'dir' || /x/.test(e.mode || '')) || f.p && e.type === 'dir' ? 1 : 0); s += name(e) + (c < per - 1 ? ' '.repeat(Math.max(1, w - plain)) : ''); } ctx.print(s.replace(/\s+$/, '')); }
    };
    const files = [], dirs = [];
    for (const t of targets) { const p = ctx.resolve(t); const s = ctx.fs.stat(p); if (!s) { ctx.error(t + ': No such file or directory'); st = 2; continue; } if (s.type === 'dir' && !f.d) dirs.push([t, p]); else files.push(Object.assign({ name: t }, s)); }
    if (files.length) { sortL(files); if (f.l) files.forEach((e) => ctx.print(row(e))); else grid(files); }
    const listDir = async (label, p, first) => {
      ctx.check();
      let items = ctx.fs.list(p) || [];
      if (!f.a && !f.A) items = items.filter((e) => !e.name.startsWith('.'));
      if (f.a) items = [{ name: '.', type: 'dir', mtime: 0, size: 0 }, { name: '..', type: 'dir', mtime: 0, size: 0 }].concat(items);
      sortL(items);
      if (many) { if (!first || files.length) ctx.print(''); ctx.print(label + ':'); }
      if (f.l) { ctx.print('total ' + Math.ceil(items.reduce((a, e) => a + (e.size || 0), 0) / 512)); items.forEach((e) => ctx.print(row(e))); } else grid(items);
      if (f.R) for (const e of items) if (e.type === 'dir' && e.name !== '.' && e.name !== '..') await listDir(label.replace(/\/$/, '') + '/' + e.name, ctx.fs.norm(p + '/' + e.name), false);
    };
    for (let i = 0; i < dirs.length; i++) await listDir(dirs[i][0], dirs[i][1], i === 0);
    return st;
  });
  alias('dir', 'ls');
  def('cat', 'cat [-nbsA] [file…]', 'show files (or join them)', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'nbsAvET', { number: 'n', 'number-nonblank': 'b', 'squeeze-blank': 's', 'show-all': 'A' });
    if (!rest.length && ctx.stdin.isTTY && !f.n) { for await (const l of ctx.stdin.lines()) ctx.print(l); return 0; } // (cat with no file echoes what you type, until Ctrl+D)
    let n = 0;
    for await (const { text } of inputs(ctx, rest)) {
      if (/^data:/.test(text)) { ctx.error('this file holds binary data (' + human(text.length) + ')'); continue; }
      if (!f.n && !f.b && !f.s && !f.A && !f.E) { ctx.out(text); continue; }
      let prevBlank = false;
      for (let l of text.split('\n').slice(0, text.endsWith('\n') ? -1 : undefined)) {
        if (f.s && !l && prevBlank) continue; prevBlank = !l;
        if (f.A || f.E) l = l.replace(/\t/g, f.A ? '^I' : '\t') + '$';
        ctx.print((f.b ? (l && l !== '$' ? String(++n).padStart(6) + '\t' : '') : f.n ? String(++n).padStart(6) + '\t' : '') + l);
      }
    }
    return ctx.failed ? 1 : 0;
  });
  def('tac', 'tac [file…]', 'show a file last line first', 'text', async (ctx) => { for await (const { text } of inputs(ctx, ctx.args)) lines(text).reverse().forEach((l) => ctx.print(l)); return ctx.failed ? 1 : 0; });
  def('touch', 'touch file…', 'create empty files (or update their date)', 'files', async (ctx) => {
    const { rest } = flags(ctx.args, 'acm'); if (!rest.length) { ctx.error('missing file operand'); return 1; }
    let st = 0; for (const n of rest) { try { ctx.fs.touch(ctx.resolve(n)); } catch (e) { ctx.error("cannot touch '" + n + "': " + clean(e)); st = 1; } } return st;
  });
  const clean = (e) => String(e && e.message || e).replace(/^.*?:\s(?=No such|Is a|Not a|File exists|Permission|Read-only|Operation)/, '');
  def('mkdir', 'mkdir [-p] [-v] dir…', 'make folders', 'files', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'pvm:', { parents: 'p', verbose: 'v' }); if (!rest.length) { ctx.error('missing operand'); return 1; }
    let st = 0; for (const n of rest) { try { ctx.fs.mkdir(ctx.resolve(n), { p: !!f.p }); if (f.v) ctx.print("mkdir: created directory '" + n + "'"); } catch (e) { ctx.error("cannot create directory '" + n + "': " + (/exists/i.test(e.message) ? 'File exists' : /No such/.test(e.message) ? 'No such file or directory' : clean(e))); st = 1; } } return st;
  });
  def('rmdir', 'rmdir dir…', 'remove empty folders', 'files', async (ctx) => {
    let st = 0; for (const n of ctx.args.filter((x) => !x.startsWith('-'))) { const p = ctx.resolve(n); const s = ctx.fs.stat(p); if (!s) { ctx.error("failed to remove '" + n + "': No such file or directory"); st = 1; continue; } if (s.type !== 'dir') { ctx.error("failed to remove '" + n + "': Not a directory"); st = 1; continue; } if ((ctx.fs.list(p) || []).length) { ctx.error("failed to remove '" + n + "': Directory not empty"); st = 1; continue; } try { ctx.fs.remove(p, { permanent: true }); } catch (e) { ctx.error(clean(e)); st = 1; } } return st;
  });
  def('rm', 'rm [-rfiPv] path…', 'move files to the Trash (-P deletes them for good)', 'files', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'rRfidvP', { recursive: 'r', force: 'f', verbose: 'v', permanent: 'P' });
    if (!rest.length) { if (f.f) return 0; ctx.error('missing operand'); return 1; }
    let st = 0;
    for (const n of rest) {
      const p = ctx.resolve(n);
      if (p === '/' || p === ctx.session.home) { ctx.error("it is dangerous to operate recursively on '" + n + "' (refused)"); st = 1; continue; }
      const s = ctx.fs.stat(p); if (!s) { if (!f.f) { ctx.error("cannot remove '" + n + "': No such file or directory"); st = 1; } continue; }
      if (s.type === 'dir' && !f.r && !f.R && !f.d) { ctx.error("cannot remove '" + n + "': Is a directory"); st = 1; continue; }
      if (f.i) { const a = await ctx.io.readLine("rm: remove '" + n + "'? "); if (!/^y/i.test(a || '')) continue; }
      try { ctx.fs.remove(p, { permanent: !!f.P }); if (f.v) ctx.print("removed '" + n + "'"); } catch (e) { ctx.error("cannot remove '" + n + "': " + clean(e)); st = 1; }
    }
    return st;
  }, 'In PatOS, rm moves things to the Trash, so you can still get them back in Piles. Use rm -P to delete for good.');
  const into = (ctx, src, dst, many) => { const dp = ctx.resolve(dst); const ds = ctx.fs.stat(dp); if ((ds && ds.type === 'dir') || many || /\/$/.test(dst)) return ctx.fs.norm(dp + '/' + ctx.resolve(src).split('/').pop()); return dp; };
  def('mv', 'mv [-fniv] source… dest', 'move or rename', 'files', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'fnivT', { force: 'f', verbose: 'v' }); if (rest.length < 2) { ctx.error('missing destination file operand'); return 1; }
    const dst = rest.pop(); const many = rest.length > 1; if (many && !ctx.fs.isDir(ctx.resolve(dst))) { ctx.error("target '" + dst + "' is not a directory"); return 1; }
    let st = 0;
    for (const s of rest) { const sp = ctx.resolve(s); if (!ctx.fs.stat(sp)) { ctx.error("cannot stat '" + s + "': No such file or directory"); st = 1; continue; } const to = into(ctx, s, dst, many); if (to === sp) continue; if (ctx.fs.stat(to) && f.n) continue; if (to.startsWith(sp + '/')) { ctx.error("cannot move '" + s + "' to a subdirectory of itself"); st = 1; continue; } try { ctx.fs.move(sp, to); if (f.v) ctx.print("renamed '" + s + "' -> '" + ctx.display(to) + "'"); } catch (e) { ctx.error("cannot move '" + s + "': " + clean(e)); st = 1; } }
    return st;
  });
  def('cp', 'cp [-rRfnv] source… dest', 'copy files and folders', 'files', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'rRafnvpi', { recursive: 'r', archive: 'a', force: 'f', verbose: 'v' }); if (rest.length < 2) { ctx.error('missing destination file operand'); return 1; }
    const dst = rest.pop(); const many = rest.length > 1; if (many && !ctx.fs.isDir(ctx.resolve(dst))) { ctx.error("target '" + dst + "' is not a directory"); return 1; }
    let st = 0;
    for (const s of rest) { const sp = ctx.resolve(s); const ss = ctx.fs.stat(sp); if (!ss) { ctx.error("cannot stat '" + s + "': No such file or directory"); st = 1; continue; } if (ss.type === 'dir' && !(f.r || f.R || f.a)) { ctx.error("-r not specified; omitting directory '" + s + "'"); st = 1; continue; } const to = into(ctx, s, dst, many); if (ctx.fs.stat(to) && f.n) continue; try { ctx.fs.copy(sp, to, { recursive: true }); if (f.v) ctx.print("'" + s + "' -> '" + ctx.display(to) + "'"); } catch (e) { ctx.error(clean(e)); st = 1; } }
    return st;
  });
  def('ln', 'ln -s target name', 'make a link (PatOS copies the file instead)', 'files', async (ctx) => { const { rest } = flags(ctx.args, 'sfv'); if (rest.length < 2) { ctx.error('missing file operand'); return 1; } try { ctx.fs.copy(ctx.resolve(rest[0]), into(ctx, rest[0], rest[1], false), { recursive: true }); ctx.err('ln: PatOS has no links: made a copy instead\n'); return 0; } catch (e) { ctx.error(clean(e)); return 1; } });
  def('tree', 'tree [-a] [-L depth] [-d] [dir]', 'show a folder as a tree', 'files', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'adL:'); const root = rest[0] || '.'; const max = +o.L || 50; let nd = 0, nf = 0;
    ctx.print(A.color('1;34', root, ctx));
    const walk = (p, pre, depth) => { if (depth > max) return; let items = (ctx.fs.list(p) || []).filter((e) => f.a || !e.name.startsWith('.')); if (f.d) items = items.filter((e) => e.type === 'dir'); items.forEach((e, i) => { const last = i === items.length - 1; ctx.print(pre + (last ? '└── ' : '├── ') + (e.type === 'dir' ? A.color('1;34', e.name, ctx) : e.name)); if (e.type === 'dir') { nd++; walk(ctx.fs.norm(p + '/' + e.name), pre + (last ? '    ' : '│   '), depth + 1); } else nf++; }); };
    if (!ctx.fs.isDir(ctx.resolve(root))) { ctx.error(root + ' [error opening dir]'); return 1; }
    walk(ctx.resolve(root), '', 1); ctx.print('\n' + nd + ' director' + (nd === 1 ? 'y' : 'ies') + (f.d ? '' : ', ' + nf + ' file' + (nf === 1 ? '' : 's')));
  });
  def('find', 'find [dir…] [-name pat] [-iname pat] [-type f|d] [-maxdepth n] [-mindepth n] [-size +N[k|M]] [-newer file] [-empty] [-print] [-delete] [-exec cmd {} \\;]', 'find files', 'files', async (ctx) => {
    const a = ctx.args.slice(); const dirs = []; while (a.length && !a[0].startsWith('-') && a[0] !== '!' && a[0] !== '(') dirs.push(a.shift()); if (!dirs.length) dirs.push('.');
    const tests = []; let maxd = Infinity, mind = 0, exec = null, del = false;
    for (let i = 0; i < a.length; i++) {
      const t = a[i];
      if (t === '-name' || t === '-iname') { const re = G.patsh.globRe(a[++i] || '', { slash: true }); const ci = t === '-iname'; tests.push((e) => (ci ? new RegExp(re.source, 'i') : re).test(e.name)); }
      else if (t === '-path') { const re = G.patsh.globRe(a[++i] || '', { slash: true }); tests.push((e) => re.test(e.shown)); }
      else if (t === '-type') { const ty = a[++i]; tests.push((e) => (ty === 'd' ? e.type === 'dir' : e.type === 'file')); }
      else if (t === '-maxdepth') maxd = +a[++i]; else if (t === '-mindepth') mind = +a[++i];
      else if (t === '-empty') tests.push((e) => (e.type === 'dir' ? !(ctx.fs.list(e.path) || []).length : !e.size));
      else if (t === '-size') { const m = /^([+-]?)(\d+)([ckMG]?)$/.exec(a[++i] || ''); if (m) { const mul = { c: 1, k: 1024, M: 1048576, G: 1073741824, '': 512 }[m[3]]; const n = +m[2] * mul; tests.push((e) => (m[1] === '+' ? e.size > n : m[1] === '-' ? e.size < n : Math.ceil(e.size / mul) === +m[2])); } }
      else if (t === '-newer') { const s = ctx.fs.stat(ctx.resolve(a[++i])); const tm = s ? s.mtime : 0; tests.push((e) => e.mtime > tm); }
      else if (t === '-mtime') { const v = a[++i]; const days = +v.replace(/^[+-]/, ''); tests.push((e) => { const age = (Date.now() - (e.mtime || 0)) / 864e5; return v[0] === '+' ? age > days : v[0] === '-' ? age < days : Math.floor(age) === days; }); }
      else if (t === '-exec') { const cmd = []; i++; while (i < a.length && a[i] !== ';' && a[i] !== '+') cmd.push(a[i++]); exec = cmd; }
      else if (t === '-delete') del = true; else if (t === '-print' || t === '-print0') { /* default */ }
      else if (t === '!' || t === '-not') { const nx = a[++i]; const sub = []; if (nx === '-name') { const re = G.patsh.globRe(a[++i] || '', { slash: true }); sub.push((e) => !re.test(e.name)); } else if (nx === '-type') { const ty = a[++i]; sub.push((e) => (ty === 'd' ? e.type !== 'dir' : e.type !== 'file')); } tests.push(...sub); }
      else { ctx.error('unknown predicate `' + t + "'"); return 1; }
    }
    const quote = (s) => (/[\s'"]/.test(s) ? "'" + s.replace(/'/g, "'\\''") + "'" : s);
    let st = 0;
    for (const d of dirs) {
      const root = ctx.resolve(d); const rs = ctx.fs.stat(root); if (!rs) { ctx.error("'" + d + "': No such file or directory"); st = 1; continue; }
      const found = [];
      const visit = (path, shown, e, depth) => { ctx.check(); if (depth >= mind && depth <= maxd && tests.every((t) => t(Object.assign({ path, shown }, e)))) found.push({ path, shown, e }); if (e.type === 'dir' && depth < maxd) (ctx.fs.list(path) || []).forEach((c) => visit(ctx.fs.norm(path + '/' + c.name), shown.replace(/\/$/, '') + '/' + c.name, c, depth + 1)); };
      visit(root, d, Object.assign({ name: root.split('/').pop() || '/' }, rs), 0);
      for (const it of found) {
        if (exec) { const line = exec.map((x) => (x === '{}' ? quote(it.shown) : quote(x))).join(' '); await ctx.run(line); }
        else if (del) { try { ctx.fs.remove(it.path, { permanent: false }); } catch (e) { ctx.error(clean(e)); st = 1; } }
        else ctx.print(it.shown);
      }
    }
    return st;
  });
  def('du', 'du [-sh] [-d depth] [path…]', 'how much space things take', 'files', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'shacd:', { summarize: 's', 'human-readable': 'h', 'max-depth': 'd' }); const t = rest.length ? rest : ['.'];
    const size = (p) => { const s = ctx.fs.stat(p); if (!s) return 0; if (s.type === 'file') return s.size; return (ctx.fs.list(p) || []).reduce((a, e) => a + size(ctx.fs.norm(p + '/' + e.name)), 0); };
    const fmt = (n) => (f.h ? human(n) : String(Math.ceil(n / 1024)));
    for (const n of t) { const p = ctx.resolve(n); if (!ctx.fs.stat(p)) { ctx.error(n + ': No such file or directory'); continue; } const md = f.s ? 0 : o.d != null ? +o.d : Infinity;
      const walk = (pp, shown, depth) => { let tot = 0; const s = ctx.fs.stat(pp); if (s.type === 'file') tot = s.size; else (ctx.fs.list(pp) || []).forEach((e) => { const cp = ctx.fs.norm(pp + '/' + e.name); tot += e.type === 'dir' ? walk(cp, shown + '/' + e.name, depth + 1) : e.size; if (f.a && e.type !== 'dir' && depth + 1 <= md) ctx.print(fmt(e.size) + '\t' + shown + '/' + e.name); }); if (depth <= md) ctx.print(fmt(tot) + '\t' + shown); return tot; };
      void size; walk(p, n, 0); }
  });
  def('stat', 'stat file…', 'size, type and dates of a file', 'files', async (ctx) => {
    let st = 0; for (const n of ctx.args.filter((x) => !x.startsWith('-'))) { const s = ctx.fs.stat(ctx.resolve(n)); if (!s) { ctx.error("cannot stat '" + n + "': No such file or directory"); st = 1; continue; } ctx.print('  File: ' + n + '\n  Size: ' + s.size + '\t\tBlocks: ' + Math.ceil(s.size / 512) + '\t' + (s.type === 'dir' ? 'directory' : s.size ? 'regular file' : 'regular empty file') + '\nAccess: (' + (s.mode || (s.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--')) + ')  Uid: ' + user(ctx) + '\nModify: ' + new Date(s.mtime || 0).toISOString().replace('T', ' ').replace('Z', '')); } return st;
  });
  def('file', 'file path…', 'what kind of file this is', 'files', async (ctx) => {
    for (const n of ctx.args) { const p = ctx.resolve(n); const s = ctx.fs.stat(p); if (!s) { ctx.print(n + ': cannot open (No such file or directory)'); continue; } if (s.type === 'dir') { ctx.print(n + ': directory'); continue; } const t = ctx.fs.read(p) || ''; const ext = (n.split('.').pop() || '').toLowerCase();
      const kind = s.blob ? 'data (' + human(s.size) + ', stored as a file blob)' : /^data:image/.test(t) ? 'image data' : /^data:/.test(t) ? 'binary data' : !t ? 'empty' : /^#!.*python/.test(t) ? 'Python script, ASCII text executable' : /^#!/.test(t) ? 'shell script, ASCII text executable' : { json: 'JSON data', md: 'Markdown text', html: 'HTML document', js: 'JavaScript source', py: 'Python script', csv: 'CSV text', c: 'C source', pit: 'PitCode source', pitx: 'PitCode source' }[ext] || (/[^\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]/.test(t.slice(0, 2000)) ? 'data' : 'UTF-8 text');
      ctx.print(n + ': ' + kind); }
  });
  def('chmod', 'chmod [+x|-x|755] file…', 'change who may run or write a file', 'files', async (ctx) => {
    const [mode, ...files] = ctx.args.filter((x) => x !== '-R'); if (!mode || !files.length) { ctx.error('missing operand'); return 1; }
    let st = 0;
    for (const n of files) { const p = ctx.resolve(n); const s = ctx.fs.stat(p); if (!s) { ctx.error("cannot access '" + n + "': No such file or directory"); st = 1; continue; }
      let cur = (s.mode || (s.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--')).split('');
      if (/^[0-7]{3,4}$/.test(mode)) { const d = mode.slice(-3).split('').map(Number); const bits = (v) => (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-'); cur = (cur[0] + bits(d[0]) + bits(d[1]) + bits(d[2])).split(''); }
      else { const m = /^([ugoa]*)([+-=])([rwx]+)$/.exec(mode); if (!m) { ctx.error("invalid mode: '" + mode + "'"); return 1; } const who = (m[1] || 'a').replace('a', 'ugo'); const off = { u: 1, g: 4, o: 7 }; const pos = { r: 0, w: 1, x: 2 };
        for (const w of who) for (const b of m[3]) { const i = off[w] + pos[b]; cur[i] = m[2] === '-' ? '-' : b; } }
      try { ctx.fs.chmod(p, cur.join('')); } catch (e) { ctx.error(clean(e)); st = 1; } }
    return st;
  });
  def('basename', 'basename path [suffix]', 'the last part of a path', 'files', async (ctx) => { const a = ctx.args.filter((x) => x !== '-a'); if (!a[0]) { ctx.error('missing operand'); return 1; } const b = a[0].replace(/\/+$/, '').split('/').pop() || '/'; ctx.print(a[1] && b.endsWith(a[1]) && b !== a[1] ? b.slice(0, -a[1].length) : b); });
  def('dirname', 'dirname path', 'a path without its last part', 'files', async (ctx) => { if (!ctx.args[0]) { ctx.error('missing operand'); return 1; } ctx.args.forEach((x) => { const p = x.replace(/\/+$/, ''); const i = p.lastIndexOf('/'); ctx.print(i < 0 ? '.' : i === 0 ? '/' : p.slice(0, i)); }); });
  def('realpath', 'realpath path…', 'the full path', 'files', async (ctx) => { ctx.args.filter((x) => !x.startsWith('-')).forEach((x) => ctx.print(ctx.resolve(x))); });
  alias('readlink', 'realpath');
  def('pwd', 'pwd', 'print the current folder', 'files', async (ctx) => ctx.print(ctx.session.cwd));

  /* ================= text ================= */
  def('echo', 'echo [-neE] text…', 'print text', 'text', async (ctx) => ctx.session.builtins.echo(ctx.args, { stdout: ctx.stdout }));
  def('head', 'head [-n N|-N] [-c N] [file…]', 'the first lines', 'text', async (ctx) => {
    const a = ctx.args.map((x) => (/^-\d+$/.test(x) ? '-n' + x.slice(1) : x)); const { o, rest } = flags(a, 'n:c:qv', { lines: 'n', bytes: 'c' });
    if (!rest.length && ctx.stdin.pipe && o.c == null) { // stream: stop reading (and stop the writer) once we have enough
      let n = +(o.n || 10), k = 0; if (n < 0) { const l = lines(await ctx.stdin.readAll()); l.slice(0, n).forEach((x) => ctx.print(x)); return 0; }
      for await (const l of ctx.stdin.lines()) { if (k++ >= n) break; ctx.print(l); }
      ctx.stdin.close(); return 0;
    }
    let first = true;
    for await (const { name, text } of inputs(ctx, rest)) { if (rest.length > 1) { ctx.print((first ? '' : '\n') + '==> ' + name + ' <=='); first = false; } if (o.c != null) { ctx.out(text.slice(0, +o.c)); continue; } const n = +(o.n || 10); const l = lines(text); (n < 0 ? l.slice(0, n) : l.slice(0, n)).forEach((x) => ctx.print(x)); }
    return ctx.failed ? 1 : 0;
  });
  def('tail', 'tail [-n N|-N|+N] [-f] [file…]', 'the last lines (-f keeps watching)', 'text', async (ctx) => {
    const a = ctx.args.map((x) => (/^-\d+$/.test(x) ? '-n' + x.slice(1) : /^\+\d+$/.test(x) ? '-n+' + x.slice(1) : x)); const { f, o, rest } = flags(a, 'n:c:fFq', { lines: 'n', follow: 'f' });
    const spec = String(o.n || '10'); const from = spec.startsWith('+');
    const take = (t) => { if (o.c != null) return t.slice(-+o.c); const l = lines(t); return (from ? l.slice(+spec.slice(1) - 1) : l.slice(-+spec || l.length)).join('\n') + (l.length ? '\n' : ''); };
    let first = true;
    for await (const { name, text } of inputs(ctx, rest)) { if (rest.length > 1) { ctx.print((first ? '' : '\n') + '==> ' + name + ' <=='); first = false; } ctx.out(take(text)); }
    if ((f.f || f.F) && rest.length === 1) { const p = ctx.resolve(rest[0]); let last = ctx.fs.read(p) || ''; for (;;) { await ctx.sleep(500); const now = ctx.fs.read(p) || ''; if (now !== last) { ctx.out(now.startsWith(last) ? now.slice(last.length) : now); last = now; } } }
    return ctx.failed ? 1 : 0;
  });
  def('grep', 'grep [-iEFvnclLowrRHhqsx] [-e pat] [-A N] [-B N] [-C N] pattern [file…]', 'find lines that match', 'text', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'iEFGPvnclLowrRHhqsxIZe:A:B:C:m:', { 'ignore-case': 'i', 'invert-match': 'v', count: 'c', 'line-number': 'n', recursive: 'r', 'files-with-matches': 'l', 'only-matching': 'o', 'word-regexp': 'w', quiet: 'q', silent: 'q', 'extended-regexp': 'E', 'fixed-strings': 'F', color: 'color', colour: 'color', 'max-count': 'm', include: 'include' });
    const pats = o.e != null ? [o.e] : rest.length ? [rest.shift()] : null; if (!pats) { ctx.err('usage: grep [-iEFvnclLowrRHhqsx] pattern [file…]\n'); return 2; }
    const fixed = f.F || ctx.name === 'fgrep'; let src = pats[0];
    if (fixed) src = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); else if (!(f.E || ctx.name === 'egrep' || f.P)) src = src.replace(/\\([|(){}+?])/g, '§$1').replace(/([|(){}+?])/g, '\\$1').replace(/§([|(){}+?])/g, '$1'); // (basic regular expressions: \| \( \) mean the operators)
    if (f.w) src = '\\b(?:' + src + ')\\b'; if (f.x) src = '^(?:' + src + ')$';
    let re; try { re = new RegExp(src, f.i ? 'i' : ''); } catch (e) { ctx.error('invalid regular expression'); return 2; }
    const reG = new RegExp(re.source, re.flags + 'g');
    const after = +(o.A || o.C || 0), before = +(o.B || o.C || 0), maxN = o.m != null ? +o.m : Infinity;
    const color = ctx.isTTY && f.color !== 'never';
    let files = rest; const recursive = f.r || f.R;
    if (recursive) { const out = []; (files.length ? files : ['.']).forEach((n) => { const p = ctx.resolve(n); const s = ctx.fs.stat(p); if (!s) return; if (s.type === 'file') { out.push(n); return; } const walk = (pp, shown) => (ctx.fs.list(pp) || []).forEach((e) => { if (e.name.startsWith('.')) return; const cp = ctx.fs.norm(pp + '/' + e.name), cs = (shown === '.' ? '' : shown.replace(/\/$/, '') + '/') + e.name; if (e.type === 'dir') walk(cp, cs); else if (!f.include || G.patsh.globRe(f.include).test(e.name)) out.push(cs); }); walk(p, n); }); files = out; }
    const showName = (files.length > 1 || recursive) && !f.h || f.H;
    let total = 0, anyMatch = false;
    for await (const { name, text } of inputs(ctx, files)) {
      if (/^data:/.test(text)) { if (re.test(text)) ctx.print('Binary file ' + name + ' matches'); continue; }
      const L = lines(text); let count = 0, lastPrinted = -1, afterLeft = 0;
      for (let i = 0; i < L.length && count < maxN; i++) {
        const l = L[i]; const hit = re.test(l) !== !!f.v;
        if (hit) {
          count++; anyMatch = true; if (f.q) return 0; if (f.l || f.c || f.L) continue;
          for (let j = Math.max(lastPrinted + 1, i - before); j < i; j++) ctx.print((showName ? name + '-' : '') + (f.n ? (j + 1) + '-' : '') + L[j]);
          if (before || after) { if (lastPrinted >= 0 && i - before > lastPrinted + 1) ctx.print('--'); }
          const pre = (showName ? (color ? A.color('35', name, ctx) + A.color('36', ':', ctx) : name + ':') : '') + (f.n ? (color ? A.color('32', String(i + 1), ctx) + A.color('36', ':', ctx) : (i + 1) + ':') : '');
          if (f.o && !f.v) (l.match(reG) || []).forEach((m) => ctx.print(pre + (color ? A.color('1;31', m, ctx) : m)));
          else ctx.print(pre + (color && !f.v ? l.replace(reG, (m) => A.color('1;31', m, ctx)) : l));
          lastPrinted = i; afterLeft = after;
        } else if (afterLeft > 0 && !f.l && !f.c) { ctx.print((showName ? name + '-' : '') + (f.n ? (i + 1) + '-' : '') + l); lastPrinted = i; afterLeft--; }
      }
      total += count;
      if (f.c) ctx.print((showName ? name + ':' : '') + count);
      if (f.l && count) ctx.print(name); if (f.L && !count) ctx.print(name);
    }
    return ctx.failed && !anyMatch ? 2 : anyMatch ? 0 : 1;
  });
  alias('egrep', 'grep'); alias('fgrep', 'grep');
  def('wc', 'wc [-lwcm] [file…]', 'count lines, words and characters', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'lwcmL', { lines: 'l', words: 'w', bytes: 'c', chars: 'm' }); const all = !f.l && !f.w && !f.c && !f.m;
    const T = [0, 0, 0]; let n = 0;
    const show = (l, w, c, name) => { const parts = []; if (all || f.l) parts.push(l); if (all || f.w) parts.push(w); if (all || f.c || f.m) parts.push(c); ctx.print(parts.map((x) => String(x).padStart(rest.length || parts.length > 1 ? 8 : 0)).join('') + (name && name !== '-' ? ' ' + name : '')); };
    for await (const { name, text } of inputs(ctx, rest)) { const l = (text.match(/\n/g) || []).length, w = (text.match(/\S+/g) || []).length, c = f.m ? [...text].length : new TextEncoder().encode(text).length; T[0] += l; T[1] += w; T[2] += c; n++; show(l, w, c, name); }
    if (n > 1) show(T[0], T[1], T[2], 'total');
    return ctx.failed ? 1 : 0;
  });
  def('sort', 'sort [-nrufbhV] [-k field] [-t sep] [-o file] [file…]', 'sort lines', 'text', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'nrufbhVsMk:t:o:', { numeric: 'n', reverse: 'r', unique: 'u', 'ignore-case': 'f', 'human-numeric-sort': 'h', 'version-sort': 'V', key: 'k', 'field-separator': 't', output: 'o' });
    let L = []; for await (const { text } of inputs(ctx, rest)) L.push(...lines(text));
    const key = (l) => { if (!o.k) return f.b ? l.trimStart() : l; const [a, b] = o.k.split(','); const s = +a.replace(/\D.*/, ''), e = b ? +b.replace(/\D.*/, '') : null; const parts = o.t != null ? l.split(o.t) : l.trim().split(/\s+/); return (e ? parts.slice(s - 1, e) : parts.slice(s - 1)).join(o.t || ' '); };
    const hnum = (s) => { const m = /^\s*(-?[\d.]+)\s*([KMGTP]?)/i.exec(s); return m ? +m[1] * Math.pow(1024, ' KMGTP'.indexOf((m[2] || ' ').toUpperCase())) : 0; };
    const cmp = f.n ? (x, y) => (parseFloat(key(x)) || 0) - (parseFloat(key(y)) || 0) : f.h ? (x, y) => hnum(key(x)) - hnum(key(y)) : (x, y) => { const a = key(x), b = key(y); return f.V ? a.localeCompare(b, undefined, { numeric: true }) : f.f ? a.toLowerCase().localeCompare(b.toLowerCase()) : a < b ? -1 : a > b ? 1 : 0; };
    L.sort(cmp); if (f.r) L.reverse(); if (f.u) L = L.filter((x, i) => i === 0 || cmp(x, L[i - 1]) !== 0);
    if (o.o) { ctx.fs.write(ctx.resolve(o.o), L.join('\n') + (L.length ? '\n' : '')); return 0; }
    L.forEach((l) => ctx.print(l)); return ctx.failed ? 2 : 0;
  });
  def('uniq', 'uniq [-cdui] [file]', 'drop repeated lines', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'cduif:', { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i' }); let L = []; for await (const { text } of inputs(ctx, rest.slice(0, 1))) L = lines(text);
    const eq = (a, b) => (f.i ? a.toLowerCase() === b.toLowerCase() : a === b); const groups = [];
    L.forEach((l) => { const g = groups[groups.length - 1]; if (g && eq(g.l, l)) g.n++; else groups.push({ l, n: 1 }); });
    groups.filter((g) => (f.d ? g.n > 1 : f.u ? g.n === 1 : true)).forEach((g) => ctx.print(f.c ? String(g.n).padStart(7) + ' ' + g.l : g.l));
  });
  def('cut', 'cut -d sep -f list | -c list [file…]', 'cut out columns', 'text', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'sd:f:c:b:', { delimiter: 'd', fields: 'f', characters: 'c' }); if (!o.f && !o.c && !o.b) { ctx.error('you must specify a list of bytes, characters, or fields'); return 1; }
    const list = (spec, max) => { const out = new Set(); String(spec).split(',').forEach((r) => { const m = /^(\d*)-(\d*)$/.exec(r); if (m) { for (let i = +m[1] || 1; i <= (+m[2] || max); i++) out.add(i); } else if (+r) out.add(+r); }); return [...out].sort((a, b) => a - b); };
    const d = o.d == null ? '\t' : o.d;
    for await (const { text } of inputs(ctx, rest)) lines(text).forEach((l) => { if (o.c || o.b) { const ch = [...l]; ctx.print(list(o.c || o.b, ch.length).map((i) => ch[i - 1] || '').join('')); return; } if (!l.includes(d)) { if (!f.s) ctx.print(l); return; } const parts = l.split(d); ctx.print(list(o.f, parts.length).map((i) => parts[i - 1]).filter((x) => x != null).join(d)); });
    return ctx.failed ? 1 : 0;
  });
  def('tr', 'tr [-ds] set1 [set2]', 'replace or delete characters', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'dsc', { delete: 'd', 'squeeze-repeats': 's' });
    const expand = (x) => String(x || '').replace(/\[:(alpha|digit|lower|upper|space|alnum|punct):\]/g, (m, c) => ({ alpha: 'a-zA-Z', digit: '0-9', lower: 'a-z', upper: 'A-Z', space: ' \t\n\r\f\v', alnum: 'a-zA-Z0-9', punct: '!-/:-@[-`{-~' }[c])).replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\').replace(/(.)-(.)/g, (m, a, b) => { let s = ''; for (let i = a.charCodeAt(0); i <= b.charCodeAt(0); i++) s += String.fromCharCode(i); return s; });
    const A1 = expand(rest[0]), B1 = expand(rest[1]); if (!A1) { ctx.error('missing operand'); return 1; }
    const src = await ctx.stdin.readAll(); let out = '', last = '';
    for (const c of src) { const i = A1.indexOf(c); let r = c; if (i >= 0) r = f.d ? '' : B1 ? (B1[Math.min(i, B1.length - 1)]) : c; if (f.s && r && r === last && (B1 ? B1.includes(r) : A1.includes(r))) continue; out += r; if (r) last = r; }
    ctx.out(out);
  });
  def('sed', "sed [-n] [-i] [-E] [-e] 'script' [file…]", 'edit text as it streams (s///, d, p, line ranges)', 'text', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'nirEe:', { quiet: 'n', silent: 'n', 'in-place': 'i', 'regexp-extended': 'E', expression: 'e' });
    const script = o.e != null ? o.e : rest.shift(); if (script == null) { ctx.err("usage: sed [-n] [-i] 'script' [file…]\n"); return 1; }
    const fix = (re) => (f.E || f.r ? re : re.replace(/\\([(){}+?|])/g, '§$1').replace(/([(){}+?|])/g, '\\$1').replace(/§([(){}+?|])/g, '$1'));
    const cmds = []; // [addr1, addr2, cmd, args]
    const addr = (s) => { if (!s) return null; if (s === '$') return { last: true }; if (/^\d+$/.test(s)) return { n: +s }; const m = /^\/(.*)\/$/.exec(s); if (m) return { re: new RegExp(fix(m[1])) }; return null; };
    for (let part of script.split(/;|\n/)) {
      part = part.trim(); if (!part) continue;
      const m = /^((?:\d+|\$|\/(?:[^/\\]|\\.)*\/)?)(?:,((?:\d+|\$|\/(?:[^/\\]|\\.)*\/)))?\s*([sdpqaicy=])(.*)$/s.exec(part);
      if (!m) { ctx.error('-e expression: unknown command: ' + part); return 1; }
      const c = { a1: addr(m[1]), a2: addr(m[2]), cmd: m[3], rest: m[4] };
      if (c.cmd === 's' || c.cmd === 'y') { const d = c.rest[0]; const segs = []; let cur = ''; for (let i = 1; i < c.rest.length; i++) { const ch = c.rest[i]; if (ch === '\\' && c.rest[i + 1] === d) { cur += d; i++; continue; } if (ch === d) { segs.push(cur); cur = ''; continue; } cur += ch; } segs.push(cur);
        if (c.cmd === 's') { const fl = segs[2] || ''; c.re = new RegExp(fix(segs[0]), (fl.includes('g') ? 'g' : '') + (fl.includes('i') || fl.includes('I') ? 'i' : '')); c.rep = segs[1].replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n'); c.print = fl.includes('p'); } else { c.from = segs[0]; c.to = segs[1]; } }
      cmds.push(c);
    }
    const run = (text) => {
      const L = lines(text); const out = []; const inRange = cmds.map(() => false);
      for (let i = 0; i < L.length; i++) {
        let line = L[i], del = false; const extra = []; const isLast = i === L.length - 1;
        const hit = (a) => !a || (a.last ? isLast : a.n ? a.n === i + 1 : a.re.test(line));
        for (let k = 0; k < cmds.length && !del; k++) {
          const c = cmds[k]; let on;
          if (c.a2) { if (!inRange[k] && hit(c.a1)) { inRange[k] = true; on = true; } else if (inRange[k]) { on = true; if (c.a2.n ? i + 1 >= c.a2.n : hit(c.a2)) inRange[k] = false; } else on = false; } else on = c.a1 ? hit(c.a1) : true;
          if (!on) continue;
          if (c.cmd === 's') { const before = line; line = line.replace(c.re, c.rep); if (c.print && line !== before) extra.push(line); }
          else if (c.cmd === 'd') del = true; else if (c.cmd === 'p') extra.push(line); else if (c.cmd === '=') extra.push(String(i + 1));
          else if (c.cmd === 'y') line = [...line].map((ch) => { const j = c.from.indexOf(ch); return j >= 0 ? c.to[j] : ch; }).join('');
          else if (c.cmd === 'q') { if (!f.n) out.push(line); return out; }
          else if (c.cmd === 'a') { extra.push('\u0000A' + c.rest.replace(/^\\?\s*/, '')); } else if (c.cmd === 'i') { out.push(c.rest.replace(/^\\?\s*/, '')); } else if (c.cmd === 'c') { out.push(c.rest.replace(/^\\?\s*/, '')); del = true; }
        }
        extra.filter((x) => !x.startsWith('\u0000A')).forEach((x) => out.push(x));
        if (!del && !f.n) out.push(line);
        extra.filter((x) => x.startsWith('\u0000A')).forEach((x) => out.push(x.slice(2)));
      }
      return out;
    };
    if (f.i) { for (const n of rest) { const p = ctx.resolve(n); const t = ctx.fs.read(p); if (t == null) { ctx.error("can't read " + n + ': No such file or directory'); continue; } ctx.fs.write(p, run(t).join('\n') + '\n'); } return 0; }
    for await (const { text } of inputs(ctx, rest)) run(text).forEach((l) => ctx.print(l));
    return ctx.failed ? 2 : 0;
  });
  def('awk', "awk [-F sep] [-v name=val] 'program' [file…]", "a small awk: patterns, { print … }, $1…$NF, NR, NF, BEGIN/END, sums", 'text', async (ctx) => {
    const { o, rest } = flags(ctx.args, 'F:v:f:'); let prog = o.f ? ctx.fs.read(ctx.resolve(o.f)) : rest.shift(); if (prog == null) { ctx.err("usage: awk [-F sep] 'program' [file…]\n"); return 2; }
    const vars = new Proxy({ NR: 0, NF: 0, FS: o.F == null ? ' ' : o.F.replace(/\\t/, '\t'), OFS: ' ' }, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? 0 : undefined) }); // (an unset awk variable is 0) if (o.v) { const m = /^(\w+)=(.*)$/.exec(o.v); if (m) vars[m[1]] = m[2]; }
    // rules: [pattern] { action }
    const rules = []; let i = 0; prog = prog.trim();
    while (i < prog.length) {
      while (/\s/.test(prog[i] || '')) i++; if (i >= prog.length) break;
      let pat = ''; while (i < prog.length && prog[i] !== '{') pat += prog[i++];
      let act = null; if (prog[i] === '{') { let d = 0, j = i; for (; j < prog.length; j++) { if (prog[j] === '{') d++; else if (prog[j] === '}') { d--; if (!d) break; } else if (prog[j] === '"') { j++; while (j < prog.length && prog[j] !== '"') { if (prog[j] === '\\') j++; j++; } } } act = prog.slice(i + 1, j); i = j + 1; }
      rules.push({ pat: pat.trim(), act });
    }
    let fields = [], out = [];
    const getF = (n) => (n === 0 ? fields.join(vars.OFS === ' ' && vars.FS === ' ' ? ' ' : vars.FS) : fields[n - 1] == null ? '' : fields[n - 1]);
    const expr = (e) => { // translate an awk expression to JavaScript
      return e.replace(/\$\(([^)]+)\)/g, (m, x) => '__f(' + expr(x) + ')').replace(/\$(\d+|NF)/g, (m, x) => '__f(' + (x === 'NF' ? '__v.NF' : x) + ')')
        .replace(/("(?:[^"\\]|\\.)*")|\b([A-Za-z_]\w*)\b(?!\s*\()/g, (m, str, id) => (str ? str : ['__f', '__v', 'length', 'toupper', 'tolower', 'substr', 'index', 'split', 'int', 'sqrt', 'sprintf', 'Math'].includes(id) ? id : '__v.' + id))
        .replace(/~\s*\/((?:[^/\\]|\\.)*)\//g, '.match(/$1/) != null').replace(/(\S+)\s+(\S+)/g, '$1 $2');
    };
    const helpers = { length: (s) => String(s == null ? getF(0) : s).length, toupper: (s) => String(s).toUpperCase(), tolower: (s) => String(s).toLowerCase(), substr: (s, a, b) => String(s).substr(a - 1, b), index: (s, t) => String(s).indexOf(t) + 1, int: (x) => Math.trunc(x), sqrt: Math.sqrt, split: (s, arr, sep) => { const p = String(s).split(sep || /\s+/); return p.length; }, sprintf: (fmt, ...a) => ctx.session.builtins ? (() => { let r = ''; ctx.session.builtins.printf(['-v', '__awk', fmt, ...a.map(String)], { stdout: { write() {} } }); r = vars.__awk || ctx.session.vars.__awk || ''; delete ctx.session.vars.__awk; return r; })() : fmt };
    const compileAct = (a) => {
      const stmts = []; let cur = '', d = 0, q = false; for (const ch of a) { if (ch === '"') q = !q; if (!q && (ch === '{' || ch === '(')) d++; if (!q && (ch === '}' || ch === ')')) d--; if (!q && !d && (ch === ';' || ch === '\n')) { stmts.push(cur); cur = ''; } else cur += ch; } stmts.push(cur);
      const js = stmts.map((s) => s.trim()).filter(Boolean).map((s) => {
        let m;
        if ((m = /^print(?:\s+(.*))?$/s.exec(s))) { const args = m[1] ? m[1].split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => expr(x.trim())) : ['__f(0)']; return '__o.push([' + args.join(',') + '].join(__v.OFS));'; }
        if ((m = /^printf\s*\(?(.*?)\)?$/s.exec(s))) { return '__o.push(sprintf(' + m[1].split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => expr(x.trim())).join(',') + ').replace(/\\n$/, ""));'; }
        if ((m = /^next$/.exec(s))) return 'return "next";';
        return expr(s) + ';';
      }).join('\n');
      return new Function('__f', '__v', '__o', 'length', 'toupper', 'tolower', 'substr', 'index', 'split', 'int', 'sqrt', 'sprintf', js);
    };
    let compiled;
    try { compiled = rules.map((r) => ({ pat: r.pat, act: r.act == null ? null : compileAct(r.act), test: r.pat && r.pat !== 'BEGIN' && r.pat !== 'END' ? new Function('__f', '__v', 'length', 'return (' + (/^\/.*\/$/.test(r.pat) ? '/' + r.pat.slice(1, -1) + '/.test(__f(0))' : expr(r.pat)) + ')') : null })); }
    catch (e) { ctx.error('syntax error in the program: ' + e.message); return 2; }
    const H = [helpers.length, helpers.toupper, helpers.tolower, helpers.substr, helpers.index, helpers.split, helpers.int, helpers.sqrt, helpers.sprintf];
    const exec = (r) => { if (r.act) return r.act(getF, vars, out, ...H); out.push(getF(0)); };
    for (const r of compiled) if (r.pat === 'BEGIN') exec(r);
    const flush = () => { out.forEach((l) => ctx.print(l)); out = []; };
    flush();
    for await (const { text } of inputs(ctx, rest)) for (const l of lines(text)) {
      vars.NR++; fields = vars.FS === ' ' ? l.trim().split(/\s+/).filter(Boolean) : l.split(vars.FS.length === 1 ? vars.FS : new RegExp(vars.FS)); vars.NF = fields.length;
      for (const r of compiled) { if (r.pat === 'BEGIN' || r.pat === 'END') continue; if (r.test && !r.test(getF, vars, helpers.length)) continue; if (exec(r) === 'next') break; }
      flush();
    }
    for (const r of compiled) if (r.pat === 'END') exec(r);
    flush();
  });
  def('rev', 'rev [file…]', 'reverse each line', 'text', async (ctx) => { for await (const { text } of inputs(ctx, ctx.args)) lines(text).forEach((l) => ctx.print([...l].reverse().join(''))); });
  def('seq', 'seq [first [step]] last', 'count numbers', 'text', async (ctx) => {
    const { o, rest } = flags(ctx.args, 's:w', { separator: 's' }); const n = rest.map(Number); if (!n.length || n.some(isNaN)) { ctx.error('missing operand'); return 1; }
    const [a, st, b] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n; const out = []; const dec = Math.max(...rest.map((x) => (x.split('.')[1] || '').length));
    for (let v = a; st > 0 ? v <= b + 1e-9 : v >= b - 1e-9; v += st) { out.push(v.toFixed(dec)); if (out.length > 100000) break; ctx.check(); }
    ctx.out(out.join(o.s != null ? o.s : '\n') + (out.length ? '\n' : ''));
  });
  def('tee', 'tee [-a] [file…]', 'copy what comes in to files and to the screen', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'ai', { append: 'a' }); const ps = rest.map((n) => ctx.resolve(n)); if (!f.a) ps.forEach((p) => ctx.fs.write(p, ''));
    for (;;) { const c = await ctx.stdin.read(); if (c == null) break; ctx.out(c); ps.forEach((p) => ctx.fs.write(p, (ctx.fs.read(p) || '') + c)); }
  });
  def('nl', 'nl [file…]', 'number lines', 'text', async (ctx) => { let n = 0; for await (const { text } of inputs(ctx, ctx.args.filter((x) => !x.startsWith('-')))) lines(text).forEach((l) => ctx.print(l ? String(++n).padStart(6) + '\t' + l : '')); });
  def('paste', 'paste [-d sep] [-s] file…', 'join lines side by side', 'text', async (ctx) => { const { f, o, rest } = flags(ctx.args, 'sd:'); const d = o.d == null ? '\t' : o.d; const all = []; for await (const { text } of inputs(ctx, rest)) all.push(lines(text)); if (f.s) all.forEach((l) => ctx.print(l.join(d))); else { const n = Math.max(0, ...all.map((l) => l.length)); for (let i = 0; i < n; i++) ctx.print(all.map((l) => l[i] || '').join(d)); } });
  def('diff', 'diff [-u] file1 file2', 'compare two files line by line', 'text', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'uqU:'); if (rest.length < 2) { ctx.error('missing operand'); return 2; }
    const A1 = ctx.fs.read(ctx.resolve(rest[0])), B1 = ctx.fs.read(ctx.resolve(rest[1])); if (A1 == null || B1 == null) { ctx.error((A1 == null ? rest[0] : rest[1]) + ': No such file or directory'); return 2; }
    if (A1 === B1) return 0; if (f.q) { ctx.print('Files ' + rest[0] + ' and ' + rest[1] + ' differ'); return 1; }
    const x = lines(A1), y = lines(B1); if (x.length * y.length > 4e6) { ctx.error('the files are too big to compare here'); return 2; }
    const L = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const ops = []; let i = 0, j = 0;
    while (i < x.length || j < y.length) { if (i < x.length && j < y.length && x[i] === y[j]) { ops.push([' ', x[i], i, j]); i++; j++; } else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) { ops.push(['-', x[i], i, j]); i++; } else { ops.push(['+', y[j], i, j]); j++; } }
    if (f.u || o.U != null) {
      const ctxN = o.U != null ? +o.U : 3; ctx.print('--- ' + rest[0] + '\n+++ ' + rest[1]);
      let k = 0; while (k < ops.length) { if (ops[k][0] === ' ') { k++; continue; } const s = Math.max(0, k - ctxN); let e = k; let gap = 0; while (e < ops.length && gap <= ctxN * 2) { if (ops[e][0] === ' ') gap++; else gap = 0; e++; } e = Math.min(ops.length, e - Math.max(0, gap - ctxN));
        const hunk = ops.slice(s, e); const a0 = hunk[0][2] + 1, b0 = hunk[0][3] + 1; ctx.print(A.color('36', '@@ -' + a0 + ',' + hunk.filter((h) => h[0] !== '+').length + ' +' + b0 + ',' + hunk.filter((h) => h[0] !== '-').length + ' @@', ctx));
        hunk.forEach((h) => ctx.print(h[0] === '-' ? A.color('31', '-' + h[1], ctx) : h[0] === '+' ? A.color('32', '+' + h[1], ctx) : ' ' + h[1])); k = e; }
    } else ops.forEach((h) => { if (h[0] === '-') ctx.print('< ' + h[1]); else if (h[0] === '+') ctx.print('> ' + h[1]); });
    return 1;
  });
  def('cmp', 'cmp file1 file2', 'are two files the same', 'text', async (ctx) => { const [a, b] = ctx.args; const x = ctx.fs.read(ctx.resolve(a || '')), y = ctx.fs.read(ctx.resolve(b || '')); if (x == null || y == null) { ctx.error('No such file or directory'); return 2; } if (x === y) return 0; let i = 0; while (x[i] === y[i]) i++; ctx.print(a + ' ' + b + ' differ: char ' + (i + 1) + ', line ' + (x.slice(0, i).split('\n').length)); return 1; });
  def('xargs', 'xargs [-n N] [-I {}] [cmd…]', 'run a command with what comes in as its arguments', 'text', async (ctx) => {
    const { o, rest } = flags(ctx.args, 'n:I:0trd:'); const words = (await ctx.stdin.readAll()).split(o.d != null ? o.d : /\s+/).filter(Boolean); const cmd = rest.length ? rest : ['echo'];
    const q = (s) => (/[\s'"$`\\]/.test(s) ? "'" + s.replace(/'/g, "'\\''") + "'" : s); let st = 0;
    if (o.I) { for (const w of words) st = await ctx.run(cmd.map((c) => c.split(o.I).join(w)).map(q).join(' ')) || st; return st; }
    const n = +o.n || words.length || 1; for (let i = 0; i < Math.max(words.length, 1); i += n) { st = await ctx.run(cmd.concat(words.slice(i, i + n)).map(q).join(' ')) || st; if (!words.length) break; } return st;
  });
  def('base64', 'base64 [-d] [file]', 'encode or decode base64', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'dDiw:', { decode: 'd' }); let t = ''; for await (const x of inputs(ctx, rest)) t += x.text;
    try { if (f.d || f.D) ctx.out(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s+/g, '')), (c) => c.charCodeAt(0)))); else { let bin = ''; new TextEncoder().encode(t).forEach((b) => { bin += String.fromCharCode(b); }); ctx.print(btoa(bin).replace(/.{76}/g, '$&\n')); } } catch (e) { ctx.error('invalid input'); return 1; }
  });
  const hashCmd = (name, algo) => def(name, name + ' [file…]', 'the ' + algo + ' fingerprint of files', 'text', async (ctx) => {
    const subtle = (typeof crypto !== 'undefined' && crypto.subtle) || (typeof require === 'function' ? require('crypto').webcrypto.subtle : null);
    for await (const { name: n, text } of inputs(ctx, ctx.args.filter((x) => !x.startsWith('-')))) {
      let hex;
      if (algo === 'MD5') hex = md5(text); else { const d = await subtle.digest(algo, new TextEncoder().encode(text)); hex = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); }
      ctx.print(hex + '  ' + n);
    }
    return ctx.failed ? 1 : 0;
  });
  hashCmd('sha256sum', 'SHA-256'); hashCmd('sha1sum', 'SHA-1'); hashCmd('sha512sum', 'SHA-512'); hashCmd('md5sum', 'MD5');
  // MD5 (not in Web Crypto): small, standard implementation
  function md5(str) {
    const b = new TextEncoder().encode(str); const n = ((b.length + 8) >> 6) + 1; const w = new Uint32Array(n * 16);
    for (let i = 0; i < b.length; i++) w[i >> 2] |= b[i] << ((i % 4) * 8); w[b.length >> 2] |= 0x80 << ((b.length % 4) * 8); w[n * 16 - 2] = b.length * 8;
    const K = [], S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]; for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let j = 0; j < n * 16; j += 16) {
      let A2 = a0, B2 = b0, C2 = c0, D2 = d0;
      for (let i = 0; i < 64; i++) { let F, g; if (i < 16) { F = (B2 & C2) | (~B2 & D2); g = i; } else if (i < 32) { F = (D2 & B2) | (~D2 & C2); g = (5 * i + 1) % 16; } else if (i < 48) { F = B2 ^ C2 ^ D2; g = (3 * i + 5) % 16; } else { F = C2 ^ (B2 | ~D2); g = (7 * i) % 16; }
        const tmp = D2; D2 = C2; C2 = B2; const x = (A2 + F + K[i] + w[j + g]) >>> 0; const s = S[(i >> 4) * 4 + (i % 4)]; B2 = (B2 + ((x << s) | (x >>> (32 - s)))) >>> 0; A2 = tmp; }
      a0 = (a0 + A2) >>> 0; b0 = (b0 + B2) >>> 0; c0 = (c0 + C2) >>> 0; d0 = (d0 + D2) >>> 0;
    }
    return [a0, b0, c0, d0].map((v) => [0, 1, 2, 3].map((k) => ((v >>> (k * 8)) & 255).toString(16).padStart(2, '0')).join('')).join('');
  }
  def('expr', 'expr a op b', 'arithmetic and comparisons', 'text', async (ctx) => { const a = ctx.args; let v; if (a.length === 3) { const [x, op, y] = a; const nx = +x, ny = +y; v = { '+': nx + ny, '-': nx - ny, '*': nx * ny, '/': Math.trunc(nx / ny), '%': nx % ny, '=': x === y ? 1 : 0, '!=': x !== y ? 1 : 0, '<': nx < ny ? 1 : 0, '>': nx > ny ? 1 : 0, '<=': nx <= ny ? 1 : 0, '>=': nx >= ny ? 1 : 0 }[op]; if (op === ':') v = ((new RegExp('^' + y).exec(x) || [''])[0]).length; } else if (a[0] === 'length') v = (a[1] || '').length; else v = a[0]; if (v == null) { ctx.error('syntax error'); return 2; } ctx.print(String(v)); return v === 0 || v === '' ? 1 : 0; });
  def('jq', "jq [-r] [-c] 'filter' [file]", 'pick values out of JSON (., .key, .[0], .[], keys, length, |)', 'text', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'rcnS', { 'raw-output': 'r', 'compact-output': 'c' }); const filter = rest.shift() || '.'; let t = ''; for await (const x of inputs(ctx, rest)) t += x.text;
    let data; try { data = f.n ? null : JSON.parse(t); } catch (e) { ctx.error('parse error: ' + e.message); return 2; }
    const step = (vals, part) => { part = part.trim(); if (!part || part === '.') return vals; if (part === 'keys') return vals.map((v) => Object.keys(v || {}).sort()); if (part === 'length') return vals.map((v) => (v == null ? 0 : typeof v === 'object' ? Object.keys(v).length : String(v).length)); if (part === 'values') return vals.map((v) => Object.values(v || {}));
      let m = /^select\((.*)\)$/.exec(part); if (m) { const [lhs, op, rhs] = m[1].split(/\s*(==|!=|>=|<=|>|<)\s*/); return vals.filter((v) => { const l = step([v], lhs)[0]; const r = JSON.parse(rhs); return op === '==' ? l === r : op === '!=' ? l !== r : op === '>' ? l > r : op === '<' ? l < r : op === '>=' ? l >= r : l <= r; }); }
      let out = vals; const re = /\.?(?:([A-Za-z_]\w*)|\["([^"]+)"\]|\[(-?\d*)(?::(-?\d*))?\])(\?)?/gy; let s = part.startsWith('.') ? part : '.' + part; re.lastIndex = 0; let pos = 0;
      if (s === '.[]') return [].concat(...vals.map((v) => (Array.isArray(v) ? v : Object.values(v || {}))));
      while (pos < s.length) { re.lastIndex = pos; const mm = re.exec(s); if (!mm) break; pos = re.lastIndex;
        if (mm[1] || mm[2]) out = out.map((v) => (v == null ? null : v[mm[1] || mm[2]]));
        else if (mm[3] === '' && mm[4] === undefined) out = [].concat(...out.map((v) => (Array.isArray(v) ? v : Object.values(v || {}))));
        else if (mm[4] !== undefined) out = out.map((v) => (v || []).slice(mm[3] ? +mm[3] : 0, mm[4] ? +mm[4] : undefined));
        else out = out.map((v) => { const i = +mm[3]; return Array.isArray(v) ? v[i < 0 ? v.length + i : i] : null; }); }
      return out; };
    let vals = [data]; for (const part of filter.split('|')) vals = step(vals, part);
    vals.forEach((v) => ctx.print(f.r && typeof v === 'string' ? v : JSON.stringify(v, null, f.c ? 0 : 2)));
  });

  /* ================= system ================= */
  def('date', 'date [+format] [-u] [-I]', 'the date and time', 'system', async (ctx) => {
    const { f, rest } = flags(ctx.args, 'uIR', { utc: 'u', iso: 'I' }); const d = new Date();
    const g = f.u ? { Y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(), S: d.getUTCSeconds(), w: d.getUTCDay() } : { Y: d.getFullYear(), m: d.getMonth(), d: d.getDate(), H: d.getHours(), M: d.getMinutes(), S: d.getSeconds(), w: d.getDay() };
    const p2 = (n) => String(n).padStart(2, '0'); const tz = f.u ? 'UTC' : (Intl.DateTimeFormat().resolvedOptions().timeZone || '').split('/').pop() || 'local';
    if (f.I) return ctx.print(g.Y + '-' + p2(g.m + 1) + '-' + p2(g.d));
    const fmt = rest.find((x) => x.startsWith('+'));
    if (!fmt) return ctx.print(DAY[g.w] + ' ' + MON[g.m] + ' ' + String(g.d).padStart(2) + ' ' + p2(g.H) + ':' + p2(g.M) + ':' + p2(g.S) + ' ' + tz + ' ' + g.Y);
    ctx.print(fmt.slice(1).replace(/%([a-zA-Z%])/g, (m, c) => ({ Y: g.Y, y: p2(g.Y % 100), m: p2(g.m + 1), d: p2(g.d), e: String(g.d).padStart(2), H: p2(g.H), I: p2(g.H % 12 || 12), M: p2(g.M), S: p2(g.S), p: g.H < 12 ? 'AM' : 'PM', A: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][g.w], a: DAY[g.w], B: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][g.m], b: MON[g.m], h: MON[g.m], j: String(Math.floor((new Date(g.Y, g.m, g.d) - new Date(g.Y, 0, 0)) / 864e5)).padStart(3, '0'), s: Math.floor(d / 1000), u: g.w || 7, w: g.w, Z: tz, F: g.Y + '-' + p2(g.m + 1) + '-' + p2(g.d), T: p2(g.H) + ':' + p2(g.M) + ':' + p2(g.S), D: p2(g.m + 1) + '/' + p2(g.d) + '/' + p2(g.Y % 100), n: '\n', t: '\t', '%': '%' }[c] ?? m)));
  });
  def('cal', 'cal [month year]', 'a calendar', 'system', async (ctx) => {
    const now = new Date(); const m = ctx.args[0] ? +ctx.args[0] - 1 : now.getMonth(), y = ctx.args[1] ? +ctx.args[1] : now.getFullYear();
    const title = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m] + ' ' + y; ctx.print(' '.repeat(Math.floor((20 - title.length) / 2)) + title); ctx.print('Su Mo Tu We Th Fr Sa');
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(); let row = '   '.repeat(first);
    for (let d = 1; d <= days; d++) { const today = d === now.getDate() && m === now.getMonth() && y === now.getFullYear(); row += (today && ctx.isTTY ? '\x1b[7m' + String(d).padStart(2) + '\x1b[0m' : String(d).padStart(2)) + ' '; if ((first + d) % 7 === 0) { ctx.print(row.replace(/\s+$/, '')); row = ''; } }
    if (row) ctx.print(row.replace(/\s+$/, ''));
  });
  def('sleep', 'sleep seconds', 'wait', 'system', async (ctx) => { const n = ctx.args.reduce((a, x) => a + (parseFloat(x) || 0) * ({ s: 1, m: 60, h: 3600 }[x.slice(-1)] || 1), 0); if (!ctx.args.length || isNaN(n)) { ctx.error('missing operand'); return 1; } await ctx.sleep(n * 1000); });
  def('yes', 'yes [text]', 'repeat a line forever (until Ctrl+C, or until what reads it stops)', 'system', async (ctx) => { const l = (ctx.args.join(' ') || 'y') + '\n'; for (let i = 0; ; i++) { ctx.check(); ctx.out(l.repeat(64)); if (i % 4 === 3) await new Promise((r) => setTimeout(r, 0)); } });
  def('env', 'env [NAME=value… command]', 'the environment', 'system', async (ctx) => { const a = ctx.args.slice(); const set = []; while (a.length && /^\w+=/.test(a[0])) set.push(a.shift()); if (a.length) return ctx.run(set.concat(a).join(' ')); const v = Object.assign({}, ctx.env); set.forEach((x) => { const i = x.indexOf('='); v[x.slice(0, i)] = x.slice(i + 1); }); Object.keys(v).sort().forEach((k) => { if (!/^__/.test(k)) ctx.print(k + '=' + v[k]); }); });
  def('printenv', 'printenv [name]', 'show variables', 'system', async (ctx) => { if (ctx.args[0]) { const v = ctx.env[ctx.args[0]]; if (v == null) return 1; ctx.print(v); return 0; } return C.env.run(Object.assign({}, ctx, { args: [] })); });
  def('whoami', 'whoami', 'your user name', 'system', async (ctx) => ctx.print(P() && P().fs.isRoot && P().fs.isRoot() ? 'root' : user(ctx)));
  def('id', 'id', 'your user and groups', 'system', async (ctx) => ctx.print(P() && P().fs.isRoot && P().fs.isRoot() ? 'uid=0(root) gid=0(wheel) groups=0(wheel)' : 'uid=501(' + user(ctx) + ') gid=20(staff) groups=20(staff),12(everyone),80(admin)'));
  def('hostname', 'hostname', "this computer's name", 'system', async (ctx) => ctx.print(ctx.session.host + '.local'));
  def('uname', 'uname [-asrmn]', 'about the system', 'system', async (ctx) => {
    const { f } = flags(ctx.args, 'asrmnvpio', { all: 'a' }); const v = P() ? (P().versionNow ? P().versionNow() : P().version) : '4.3';
    if (f.a) return ctx.print('PatOS ' + ctx.session.host + ' ' + v + ' PatOS Kernel Version ' + v + ': ' + new Date().toDateString() + '; patsh 2 ' + (typeof navigator !== 'undefined' && /arm|aarch/i.test(navigator.userAgent) ? 'arm64' : 'x86_64'));
    const out = []; if (f.s || !Object.keys(f).length) out.push('PatOS'); if (f.n) out.push(ctx.session.host); if (f.r) out.push(v); if (f.m || f.p) out.push('x86_64'); ctx.print(out.join(' '));
  });
  def('uptime', 'uptime', 'how long PatOS has been running', 'system', async (ctx) => { const m = Math.round((typeof performance !== 'undefined' ? performance.now() : 0) / 60000); const d = new Date(); ctx.print(' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + '  up ' + (m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m + ' min') + ',  1 user,  load averages: 0.42 0.38 0.31'); });
  def('clear', 'clear', 'clear the screen', 'system', async (ctx) => { if (ctx.io.clear) ctx.io.clear(); else ctx.out('\x1b[2J\x1b[H'); });
  alias('cls', 'clear'); alias('reset', 'clear');
  def('time', 'time command', 'how long a command takes', 'system', async (ctx) => { const t0 = Date.now(); const st = await ctx.run(ctx.args.map((a) => (/\s/.test(a) ? "'" + a + "'" : a)).join(' ')); const s = (Date.now() - t0) / 1000; ctx.err('\nreal\t0m' + s.toFixed(3) + 's\nuser\t0m' + (s * 0.8).toFixed(3) + 's\nsys\t0m' + (s * 0.05).toFixed(3) + 's\n'); return st; });
  def('watch', 'watch [-n seconds] command', 'run a command again and again (Ctrl+C stops)', 'system', async (ctx) => { const { o, rest } = flags(ctx.args, 'n:t'); const n = +(o.n || 2); for (;;) { if (ctx.io.clear) ctx.io.clear(); ctx.print('Every ' + n.toFixed(1) + 's: ' + rest.join(' ') + '\n'); await ctx.run(rest.join(' ')); await ctx.sleep(n * 1000); } });
  def('true', 'true', 'do nothing, successfully', 'system', async () => 0);
  def('false', 'false', 'do nothing, unsuccessfully', 'system', async () => 1);

  /* ================= help ================= */
  const CATS = { files: 'Files and folders', text: 'Text', system: 'System', patos: 'PatOS', net: 'Internet', dev: 'Programming', shell: 'The shell' };
  def('help', 'help [command]', 'what you can do here', 'shell', async (ctx) => {
    if (ctx.args[0]) return C.man.run(ctx);
    ctx.print(A.bold('PatOS Terminal', ctx) + ' — patsh 2, a real shell: pipes (|), redirects (> >> 2>&1), && || ;, variables, $(…), globs (*.txt),');
    ctx.print('if/for/while/case, functions, scripts (sh file.sh, ./file.sh), jobs (cmd &, jobs, fg) and Ctrl+C. Type ' + A.bold('man <command>', ctx) + ' for details.');
    const byCat = {}; Object.keys(C).sort().forEach((n) => { const c = C[n]; if (c.aliasOf) return; (byCat[c.cat] = byCat[c.cat] || []).push(n); });
    byCat.shell = (byCat.shell || []).concat(['cd', 'export', 'alias', 'source', 'read', 'printf', 'test', 'jobs', 'fg', 'history', 'type', 'which', 'exit']);
    Object.keys(CATS).forEach((k) => { if (!byCat[k]) return; ctx.print(''); ctx.print(A.color('1;36', CATS[k], ctx)); const names = byCat[k].sort(); const cols = (ctx.io.cols && ctx.io.cols()) || 80; let line = ' '; names.forEach((n) => { if (line.length + n.length + 2 > cols) { ctx.print(line); line = ' '; } line += ' ' + n; }); ctx.print(line); });
    ctx.print('\nKeys: Tab completes · ↑/↓ history · Ctrl+R searches it · Ctrl+C stops · Ctrl+L clears · Alt+T new tab · Alt+D split');
  });
  def('man', 'man command', 'the manual page of a command', 'shell', async (ctx) => {
    const n = ctx.args[0]; if (!n) { ctx.print('What manual page do you want?'); return 1; }
    const c = C[n]; const b = ctx.session.builtins[n];
    if (!c && !b) { ctx.error('no manual entry for ' + n); return 1; }
    const BUILT = { cd: ['cd [dir|-|~]', 'change the current folder'], export: ['export NAME=value', 'make a variable last (and pass it on)'], alias: ["alias name='command'", 'a shortcut for a command'], source: ['source file', 'run a script in this shell'], read: ['read [-p prompt] [-s] name…', 'read a line you type into variables'], printf: ['printf format [args…]', 'print formatted text'], test: ['test expr  /  [ expr ]  /  [[ expr ]]', 'check files, strings and numbers (-f -d -e -z -n = != -lt -gt …)'], jobs: ['jobs', 'what runs in the background'], fg: ['fg [%n]', 'bring a background job back'], history: ['history [-c] [n]', 'commands you typed'], type: ['type name', 'what a name is'], which: ['which name', 'where a command is'], exit: ['exit [code]', 'close this shell'], set: ['set [-e] [-x] [args]', 'shell options and arguments'], unset: ['unset name', 'forget a variable'], eval: ['eval text', 'run text as a command'], local: ['local name=value', 'a variable inside a function'], shift: ['shift [n]', 'drop the first arguments'], echo: ['echo [-neE] text', 'print text'], pwd: ['pwd', 'print the current folder'] };
    const [usage, desc] = c ? [c.usage, c.desc] : BUILT[n] || [n, 'a shell built-in'];
    const H = (s) => A.bold(s, ctx);
    ctx.print(H('NAME') + '\n       ' + n + ' - ' + desc + '\n\n' + H('SYNOPSIS') + '\n       ' + usage + (c && c.more ? '\n\n' + H('DESCRIPTION') + '\n       ' + c.more : '') + (c && c.aliasOf ? '\n\n       (same as ' + c.aliasOf + ')' : '') + '\n');
  });

  /* ================= PatOS ================= */
  def('open', 'open [-a App] file|app|url', 'open a file, an app or a web address in PatOS', 'patos', async (ctx) => {
    const p = P(); if (!p) return 1; const { o, rest } = flags(ctx.args, 'a:R'); const q = rest.join(' ');
    const app = (n) => p.appOrder.find((k) => k === n.toLowerCase() || p.apps[k].name.toLowerCase() === n.toLowerCase()) || p.appOrder.find((k) => p.apps[k].name.toLowerCase().startsWith(n.toLowerCase()));
    if (o.a) { const id = app(o.a); if (!id) { ctx.error('Unable to find application named ' + "'" + o.a + "'"); return 1; } if (q) { const pp = ctx.fs.patosPath(ctx.resolve(q)); p.launch(id, pp ? { path: pp } : {}); } else p.launch(id); return 0; }
    if (!q) { ctx.err('usage: open [-a App] file|app|url\n'); return 1; }
    if (/^https?:\/\//.test(q)) { p.launch('browser', { url: q }); return 0; }
    const up = ctx.resolve(q); const pp = ctx.fs.patosPath(up);
    if (pp && ctx.fs.stat(up)) { if (ctx.fs.isDir(up)) p.launch('finder', { path: pp }); else p.openFile(pp); return 0; }
    const id = app(q); if (id) { p.launch(id); return 0; }
    ctx.error('The file ' + up + ' does not exist.'); return 1;
  });
  def('apps', 'apps', 'every app in PatOS', 'patos', async (ctx) => { const p = P(); if (!p) return; p.appOrder.forEach((k) => ctx.print(A.color('33', k.padEnd(14), ctx) + p.apps[k].name)); });
  def('calc', 'calc expression', 'a quick calculator', 'patos', async (ctx) => { try { const e = ctx.args.join(' ').replace(/\^/g, '**').replace(/×/g, '*').replace(/÷/g, '/'); if (!/^[\d+\-*/().%\s*e]+$/i.test(e)) throw 0; ctx.print(String(Function('"use strict";return (' + e + ')')())); } catch (e) { ctx.error('invalid expression'); return 1; } });
  alias('bc', 'calc');
  def('theme', 'theme dark|light|auto', 'change the appearance', 'patos', async (ctx) => { const p = P(); if (!['dark', 'light', 'auto'].includes(ctx.args[0])) { ctx.err('usage: theme dark|light|auto\n'); return 1; } p.setSetting('theme', ctx.args[0]); });
  def('wallpaper', 'wallpaper [name]', 'change the wallpaper', 'patos', async (ctx) => { const p = P(); const all = [...Object.keys(p.wallpaper.live || {}), ...Object.keys(p.wallpaper.palettes || {})]; if (!all.includes(ctx.args[0])) { ctx.print('wallpapers: ' + all.join(', ')); return ctx.args[0] ? 1 : 0; } p.setSetting('wallpaper', ctx.args[0]); });
  def('neofetch', 'neofetch', 'system information, with style', 'patos', async (ctx) => {
    const p = P(); const LOGO = ['        ____        ', '       / __ \\       ', '      / /_/ /       ', '     / ____/        ', '    /_/  PatOS      ', '                    ', '                    '];
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const info = [A.color('1;32', user(ctx) + '@' + ctx.session.host, ctx), '-'.repeat(user(ctx).length + ctx.session.host.length + 1),
      A.color('1;33', 'OS', ctx) + ': PatOS ' + (p ? (p.versionNow ? p.versionNow() : p.version) : ''), A.color('1;33', 'Host', ctx) + ': ' + (/CrOS/.test(nav.userAgent || '') ? 'Chromebook' : nav.platform || 'Web'),
      A.color('1;33', 'Kernel', ctx) + ': JavaScript (' + (((nav.userAgent || '').match(/Chrome\/[\d.]+/) || ['Browser'])[0]) + ')', A.color('1;33', 'Uptime', ctx) + ': ' + Math.round((typeof performance !== 'undefined' ? performance.now() : 0) / 60000) + ' mins',
      A.color('1;33', 'Shell', ctx) + ': patsh 2.0', A.color('1;33', 'Terminal', ctx) + ': PatOS Terminal (xterm.js)', A.color('1;33', 'Resolution', ctx) + ': ' + (typeof screen !== 'undefined' ? screen.width + 'x' + screen.height : '?'),
      A.color('1;33', 'CPU', ctx) + ': ' + (nav.hardwareConcurrency || '?') + ' cores', A.color('1;33', 'Memory', ctx) + ': ' + (nav.deviceMemory ? nav.deviceMemory + ' GB' : 'unknown'), A.color('1;33', 'Apps', ctx) + ': ' + (p ? p.appOrder.length : '?'),
      '', [41, 43, 42, 46, 44, 45, 47].map((c) => (ctx.isTTY ? '\x1b[' + c + 'm   \x1b[0m' : '')).join('')];
    for (let i = 0; i < Math.max(LOGO.length, info.length); i++) ctx.print(A.color('1;35', (LOGO[i] || '').padEnd(22), ctx) + (info[i] || ''));
  });
  def('cowsay', 'cowsay text', 'a talking cow', 'patos', async (ctx) => { let msg = ctx.args.join(' '); if (!msg && !ctx.stdin.isTTY) msg = (await ctx.stdin.readAll()).trim(); msg = msg || 'Moo! Welcome to PatOS.'; ctx.print(' ' + '_'.repeat(msg.length + 2) + '\n< ' + msg + ' >\n ' + '-'.repeat(msg.length + 2) + '\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||'); });
  def('fortune', 'fortune', 'a random message', 'patos', async (ctx) => { const f = ['You will write amazing code today.', 'A 3D galaxy is just a few clicks away. Try `open galaxy`.', 'Homework first, games second. Probably.', 'The best OS is the one you made yourself.', 'Press Alt+L to see every app.', 'Fortune favors the bold (and the people who save their work).', 'There is no place like ~.', 'rm moves things to the Trash in PatOS. You are welcome.']; ctx.print(f[Math.floor(Math.random() * f.length)]); });
  def('hack', 'sudo hack [find]', 'the PatSploit penetration toolkit, or a forensic investigation (needs root)', 'patos', (ctx) => (ctx.args[0] === 'find' ? P().patshForensics.run(ctx) : P().patshHack.run(ctx)));
  def('matrix', 'matrix', 'enter the matrix (any key leaves)', 'patos', async (ctx) => { if (ctx.io.matrix) await ctx.io.matrix(); });
  def('errors', 'errors [clear]', 'problems PatOS wrote down', 'patos', async (ctx) => { const p = P(); if (!p || !p.errors) return; if (ctx.args[0] === 'clear') { p.errors.clear(); ctx.print('errors: cleared'); return; } const l = p.errors.list(); if (!l.length) { ctx.print('No problems written down.'); return; } l.slice(-20).forEach((e) => ctx.print(A.color('33', new Date(e.t).toLocaleString(), ctx) + ' ' + (e.before ? '(before reload) ' : '') + e.where + (e.n > 1 ? ' ×' + e.n : '') + '\n    ' + e.msg)); if (l.length > 20) ctx.print('(' + (l.length - 20) + ' older not shown)'); });
  def('todo', 'todo [text]', 'list reminders, or add one', 'patos', async (ctx) => { const p = P(); if (!ctx.args.length) { const l = p.store.get('reminders', []).filter((r) => !r.done); ctx.print(l.map((r, i) => (i + 1) + '. ' + r.text).join('\n') || 'Nothing to do.'); return; } const items = p.store.get('reminders', []); items.push({ id: Date.now(), text: ctx.args.join(' '), done: false }); p.store.set('reminders', items); ctx.print('Added to Reminders.'); });
  def('sudo', 'sudo command', 'run a command as root (asks for your password)', 'patos', async (ctx) => {
    const p = P(); if (!ctx.args.length) { ctx.err('usage: sudo command\n'); return 1; }
    if (ctx.args[0] === '-k') return 0;
    const now = Date.now(); const ok = ctx.session.sudoUntil && ctx.session.sudoUntil > now;
    if (!ok) {
      for (let tries = 0; ; tries++) {
        const pass = await ctx.io.readLine('Password:', { secret: true }); if (pass == null) { ctx.err('sudo: a password is required\n'); return 1; }
        if (!p.settings.password || pass === p.settings.password) break;
        if (tries >= 2) { ctx.err('sudo: 3 incorrect password attempts\n'); return 1; }
        ctx.err('Sorry, try again.\n');
      }
      ctx.session.sudoUntil = now + 5 * 60000;
    }
    const q = (s) => (/[\s'"$`\\|&;<>()]/.test(s) ? "'" + s.replace(/'/g, "'\\''") + "'" : s);
    return p.fs.asRoot(() => ctx.run(ctx.args.map(q).join(' ')));
  });
  def('reboot', 'reboot [--recovery|--safe|--verbose]', 'restart PatOS', 'patos', async (ctx) => { const p = P(); const m = ctx.args.join(' '); if (/recovery/.test(m)) p.firmware.next('recovery'); else if (/safe/.test(m)) p.firmware.next('safe'); else if (/verbose|-v/.test(m)) p.firmware.next('verbose'); ctx.print('Restarting…'); setTimeout(() => p.firmware.power('restart', true), 400); });
  def('shutdown', 'shutdown -h now | -r now', 'turn PatOS off (or restart it)', 'patos', async (ctx) => { const p = P(); const m = ctx.args.join(' '); if (!/now|-h|-r/.test(m)) { ctx.err('usage: shutdown -h now | shutdown -r now\n'); return 1; } setTimeout(() => p.firmware.power(/-r/.test(m) ? 'restart' : 'shutdown', true), 300); });
  alias('poweroff', 'shutdown');
  def('dmesg', 'dmesg', 'the boot log', 'patos', async (ctx) => { const p = P(); p.firmware.log().forEach((l, i) => ctx.print('[' + (0.1 + i * 0.07).toFixed(6).padStart(12) + '] ' + l)); });
  def('df', 'df [-h]', 'how much storage is used', 'patos', async (ctx) => { let used = 0, quota = 0; try { const e = await navigator.storage.estimate(); used = e.usage || 0; quota = e.quota || 0; } catch (e) {} const h = ctx.args.includes('-h'); const g = (n) => (h ? human(n) : String(Math.round(n / 1024))); ctx.print('Filesystem      ' + (h ? 'Size' : '1K-blocks').padStart(9) + ' ' + 'Used'.padStart(9) + ' ' + 'Avail'.padStart(9) + ' Capacity  Mounted on'); ctx.print('patos-disk      ' + g(quota).padStart(9) + ' ' + g(used).padStart(9) + ' ' + g(Math.max(0, quota - used)).padStart(9) + ' ' + ((quota ? Math.round(used / quota * 100) : 0) + '%').padStart(8) + '  /'); ctx.print('tmpfs           ' + (h ? '64M' : '65536').padStart(9) + ' ' + '0'.padStart(9) + ' ' + (h ? '64M' : '65536').padStart(9) + '       0%  /tmp'); });
  def('free', 'free [-h]', 'memory', 'patos', async (ctx) => { const m = typeof performance !== 'undefined' && performance.memory; const h = ctx.args.includes('-h'); const g = (n) => (h ? human(n) : String(Math.round(n / 1024))); if (!m) { ctx.print('Memory info is not available in this browser.'); return; } ctx.print('               total        used        free'); ctx.print('Mem:    ' + g(m.jsHeapSizeLimit).padStart(12) + g(m.usedJSHeapSize).padStart(12) + g(m.jsHeapSizeLimit - m.usedJSHeapSize).padStart(12)); });
  // real processes (js/process.js): ps · top · kill [-9] <pid> · killall <name>
  def('ps', 'ps [aux]', 'running programs', 'patos', async (ctx) => {
    const p = P(); const l = p && p.proc ? p.proc.list() : []; const all = ctx.args.some((x) => /a|x/.test(x));
    ctx.print('  PID  %CPU   TIME     STATE           COMMAND');
    l.filter((x) => all || !x.system || x.pid === 1).forEach((x) => ctx.print(String(x.pid).padStart(5) + '  ' + x.cpu.toFixed(1).padStart(4) + '  ' + (x.cpuTime / 1000).toFixed(2).padStart(7) + 's  ' + x.state.padEnd(15) + ' ' + x.name));
    ctx.session.jobs.forEach((j) => ctx.print(String(j.pid).padStart(5) + '   0.0     0.00s  ' + (j.done ? 'done' : 'running').padEnd(15) + ' ' + j.text));
    if (!all) ctx.print('(ps aux: with the system processes)');
  });
  def('top', 'top', 'programs using the most processor time', 'patos', async (ctx) => {
    const p = P(); const l = p && p.proc ? p.proc.list().sort((x, y) => y.cpu - x.cpu) : []; const mem = typeof performance !== 'undefined' && performance.memory ? human(performance.memory.usedJSHeapSize) : 'n/a';
    ctx.print('Processes: ' + l.length + ' total, ' + l.filter((x) => x.state === 'running').length + ' running, ' + l.filter((x) => x.state === 'background').length + ' in the background · CPU (measured): ' + l.reduce((s2, x) => s2 + x.cpu, 0).toFixed(1) + '% · JS memory: ' + mem);
    ctx.print('  PID  %CPU  THREADS  ENERGY  MEMORY      COMMAND');
    l.slice(0, 12).forEach((x) => ctx.print(String(x.pid).padStart(5) + '  ' + x.cpu.toFixed(1).padStart(4) + '  ' + String(x.threads).padStart(7) + '  ' + String(x.energy).padStart(6) + '  ' + (x.memory ? human(x.memory) : '-').padEnd(10) + '  ' + x.name));
  });
  /* kill [-9] <pid>…: exactly that PID (digits only, no leading zero). kill = quit (its windows may ask to save), -9 = force
     quit. PatOS's own processes are protected. Only an exact "1" or "42", with sudo, is the kernel panic (on purpose). %n is a
     background job of this shell. */
  def('kill', 'kill [-9|-15] pid…|%job', 'stop a program', 'patos', async (ctx) => {
    const p = P(); const a = ctx.args;
    if (a[0] === '-l') { ctx.print('HUP INT QUIT KILL TERM STOP CONT'); return 0; }
    const fl = a.filter((x) => /^-/.test(x)), args = a.filter((x) => !/^-/.test(x));
    const bad = fl.find((x) => !/^-(9|15|2|KILL|TERM|INT|SIGKILL|SIGTERM|SIGINT|s)$/.test(x)); if (bad) { ctx.error(bad.slice(1) + ': invalid signal specification'); return 1; }
    if (!args.length) { ctx.err('usage: kill [-9] <pid> ...\n'); return 1; }
    const force = fl.some((x) => /9|KILL/.test(x)); let st = 0;
    for (const s of args) {
      if (/^%\d+$/.test(s) || ctx.session.jobs.some((j) => String(j.pid) === s)) { const j = ctx.session.pickJob(s); if (!j) { ctx.error(s + ': no such job'); st = 1; continue; } j.ctrl.abort(); continue; }
      if (!/^[1-9]\d{0,6}$/.test(s)) { ctx.error(s + ': arguments must be process IDs'); st = 1; continue; }
      if (s === '1' || s === '42') { if (!p.fs.isRoot()) { ctx.error(s + ': Operation not permitted'); st = 1; continue; } p.firmware.panic(s === '1' ? 'Attempted to kill init!' : 'Attempted to kill the kernel'); return 0; }
      const pr = p.proc && p.proc.get(+s);
      if (!pr) { ctx.error(s + ': No such process'); st = 1; continue; }
      if (pr.system) { ctx.error(s + ': ' + (p.fs.isRoot() ? pr.name + ' is part of PatOS and can’t be stopped' : 'Operation not permitted')); st = 1; continue; }
      if (force) p.proc.kill(pr.pid); else p.proc.quit(pr.pid);
    }
    return st;
  });
  def('killall', 'killall [-9] name', 'stop programs by name', 'patos', async (ctx) => { const p = P(); const name = ctx.args.filter((x) => !x.startsWith('-')).join(' ').toLowerCase(); if (!name) { ctx.err('usage: killall [-9] <name>\n'); return 1; } const l = (p.proc ? p.proc.list() : []).filter((x) => !x.system && (x.name.toLowerCase() === name || x.app === name)); if (!l.length) { ctx.err('No matching processes were found\n'); return 1; } l.forEach((x) => (ctx.args.includes('-9') ? p.proc.kill(x.pid) : p.proc.quit(x.pid))); });
  def('nvram', 'nvram [boot-args=-v | -d boot-args]', 'firmware settings', 'patos', async (ctx) => { const p = P(); const m = ctx.args.join(' '); if (/boot-args=.*-v/.test(m)) { if (!p.fs.isRoot()) { ctx.error('Operation not permitted (use sudo)'); return 1; } p.firmware.verboseAlways(true); ctx.print('boot-args set: PatOS will start with the boot log.'); } else if (/-d\s+boot-args/.test(m)) { if (!p.fs.isRoot()) { ctx.error('Operation not permitted (use sudo)'); return 1; } p.firmware.verboseAlways(false); ctx.print('boot-args removed.'); } else ctx.print('boot-args\t' + (p.firmware.state().verboseAlways ? '-v' : '')); });
  def('csrutil', 'csrutil status', 'System Integrity Protection', 'patos', async (ctx) => { const p = P(); if (ctx.args[0] === 'disable' || ctx.args[0] === 'enable') { ctx.error('this can only be changed in Recovery (restart holding R, or: reboot --recovery)'); return 1; } ctx.print('System Integrity Protection status: ' + (p.firmware.sipOff() ? 'disabled' : 'enabled') + '.'); });

  /* ================= programming ================= */
  def('python', 'python [file.py] [-c code]', 'run Python (Pyodide, in your browser)', 'dev', async (ctx) => {
    const p = P(); if (!p || !p.python) { ctx.error('not available here'); return 1; }
    if (ctx.args[0] === '--version' || ctx.args[0] === '-V') { ctx.print('Python 3.12 (Pyodide, in your browser)'); return 0; }
    const ci = ctx.args.indexOf('-c'); let code, name = 'main.py';
    if (ci >= 0) code = ctx.args.slice(ci + 1).join(' ');
    else { const f = ctx.args.find((x) => !x.startsWith('-')); if (!f) { if (!ctx.stdin.isTTY) code = await ctx.stdin.readAll(); else { ctx.err('usage: python <file.py>   or   python -c "print(1+1)"\n'); return 2; } } else { const t = ctx.fs.read(ctx.resolve(f)); if (t == null) { ctx.err("python: can't open file '" + f + "': [Errno 2] No such file or directory\n"); return 2; } code = t; name = f.split('/').pop(); } }
    let buf = '', ebuf = '', failed = false;
    const flush = (t, err) => { if (err) { ebuf += t; let i; while ((i = ebuf.indexOf('\n')) >= 0) { ctx.err(ebuf.slice(0, i + 1)); ebuf = ebuf.slice(i + 1); } failed = true; } else { buf += t; let i; while ((i = buf.indexOf('\n')) >= 0) { ctx.out(buf.slice(0, i + 1)); buf = buf.slice(i + 1); } } };
    try {
      const r = await p.python.run(code, { name, onOut: (t) => flush(t), onErr: (t) => flush(t, true), onStatus: () => {},
        onInput: async () => { const prompt = buf; buf = ''; const v = await ctx.io.readLine(prompt, {}); p.python.sendInput(v == null ? '' : v); } });
      if (buf) ctx.out(buf + '\n'); if (ebuf) ctx.err(ebuf + '\n');
      if (r && r.written && r.written.length) ctx.err('(saved: ' + r.written.map((x) => x.replace(/^\/(Documents|Desktop|Downloads)\//, '')).join(', ') + ')\n');
    } catch (e) { ctx.err('python: ' + e.message + '\n'); return 1; }
    return failed ? 1 : 0;
  });
  alias('python3', 'python'); alias('py', 'python');
  def('node', 'node [file.js] [-e code]', 'run JavaScript (in your browser: not real Node.js, no require or npm)', 'dev', async (ctx) => {
    const p = P();
    if (ctx.args.includes('-v') || ctx.args.includes('--version')) { ctx.print('PatOS JavaScript runner (it runs JavaScript in your browser; it is not Node.js, so there is no require() or npm)'); return 0; }
    const ei = ctx.args.findIndex((x) => x === '-e' || x === '-p'); let code;
    if (ei >= 0) { code = ctx.args.slice(ei + 1).join(' '); if (ctx.args[ei] === '-p') code = 'console.log(' + code + ')'; }
    else { const f = ctx.args.find((x) => !x.startsWith('-')); if (!f) { if (!ctx.stdin.isTTY) code = await ctx.stdin.readAll(); else { ctx.err('usage: node <file.js>   or   node -e "console.log(1+1)"   (runs JavaScript in the browser, not real Node.js)\n'); return 9; } } else { const t = ctx.fs.read(ctx.resolve(f)); if (t == null) { ctx.err("node: Cannot find module '" + ctx.resolve(f) + "'\n"); return 1; } code = t.replace(/^#!.*\n/, ''); } }
    const src = (p ? p.workerLockdown : '') + 'const fmt=(x)=>{try{return typeof x==="string"?x:typeof x==="object"&&x!==null?JSON.stringify(x,null,1):String(x)}catch(e){return String(x)}};const send=(t,a)=>postMessage({t,m:a.map(fmt).join(" ")});self.console={log:(...a)=>send("out",a),info:(...a)=>send("out",a),warn:(...a)=>send("err",a),error:(...a)=>send("err",a)};onmessage=async(e)=>{try{await(0,eval)("(async()=>{"+e.data+"\\n})()")}catch(err){send("err",[err&&err.stack?String(err.stack).split("\\n")[0]:err]);postMessage({t:"fail"})}postMessage({t:"done"})};';
    let failed = false;
    await new Promise((res) => {
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); const sg = ctx.signal;
      const end = () => { clearTimeout(to); w.terminate(); res(); };
      const to = setTimeout(() => { ctx.err('node: stopped after 30 seconds\n'); failed = true; end(); }, 30000);
      if (sg) sg.addEventListener('abort', () => { failed = true; end(); }, { once: true });
      w.onmessage = (e) => { if (e.data.t === 'done') end(); else if (e.data.t === 'fail') failed = true; else if (e.data.t === 'err') ctx.err(e.data.m + '\n'); else ctx.out(e.data.m + '\n'); };
      w.onerror = (e) => { ctx.err('node: ' + e.message + '\n'); failed = true; end(); }; w.postMessage(code);
    });
    return failed ? 1 : 0;
  });
  alias('js', 'node');
  def('sh', 'sh [-c command] [-e] [-x] [script [args…]]', 'run a shell script (or text from stdin: curl … | sh)', 'dev', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'exc:s'); const S = ctx.session; const save = { e: S.opts.e, x: S.opts.x };
    if (f.e) S.opts.e = true; if (f.x) S.opts.x = true;
    try {
      if (o.c != null) return await S.runScript(o.c, rest, ctx, rest[0] || 'sh');
      if (rest.length) { const p = ctx.resolve(rest[0]); const src = ctx.fs.read(p); if (src == null) { ctx.err('sh: ' + rest[0] + ': No such file or directory\n'); return 127; } return await S.runScript(src, rest.slice(1), ctx, rest[0]); }
      if (ctx.stdin.isTTY) { ctx.err('sh: this terminal is already a shell (try: sh script.sh)\n'); return 0; }
      return await S.runScript(await ctx.stdin.readAll(), [], Object.assign({}, ctx, { stdin: G.patsh.reader(null) }), 'sh');
    } finally { S.opts.e = save.e; S.opts.x = save.x; }
  });
  alias('bash', 'sh'); alias('zsh', 'sh'); alias('patsh', 'sh');

  /* (5.0) PitCode in the Terminal: pit run / check / test / fmt. A program runs in a locked-down Worker (like node and
     python), so a loop that never ends can't freeze PatOS and a program can't reach PatOS's storage. The files next to
     it (.pit, .pitx, .pitoss, .json) can be used with `use`. ask() reads what was piped in (echo Ann | pit run hi.pit);
     typed answers aren't possible in a Worker, so without input ask() gives nil. Checking and formatting only read the
     code (PitCode's checker), so they run here. */
  const PIT_EXT = /\.(pit|pitx|pitoss|json)$/;
  const pitFiles = (ctx, dir) => {
    const out = {}; let n = 0, size = 0;
    const walk = (d, rel, depth) => {
      let list = []; try { list = ctx.fs.list(d) || []; } catch (e) { return; }
      for (const x of list) {
        if (n >= 300 || size > 3e6) return; const name = x.name || x; const full = d.replace(/\/$/, '') + '/' + name;
        if (x.type === 'dir') { if (depth < 4 && !/^(node_modules|\.git)$/.test(name)) walk(full, rel + name + '/', depth + 1); continue; }
        if (!PIT_EXT.test(name)) continue; const t = ctx.fs.read(full); if (typeof t !== 'string') continue; out[rel + name] = t; n++; size += t.length;
      }
    };
    walk(dir, '', 0); return out;
  };
  const pitWorker = async (ctx, job) => {
    const p = P(); if (!p || !p.pitcodeSource || !p.workerLockdown) { ctx.error('PitCode is not available here'); return { failed: true }; }
    let src; try { src = await p.pitcodeSource(); } catch (e) { ctx.error(e.message); return { failed: true }; }
    const body = p.workerLockdown + ';' + src + `;self.onmessage = async (e) => {
      const d = e.data, q = (d.input || []).slice(); let failed = false;
      const out = (t) => postMessage({ t: 'out', m: String(t) }), err = (t) => { failed = true; postMessage({ t: 'err', m: String(t) }); };
      try { const r = await PitCode.run(d.code, { file: d.file, files: d.files, write: out, writeError: err, readLine: () => q.length ? q.shift() : null }); if (r) failed = true; }
      catch (x) { err(String(x && x.message || x) + '\\n'); }
      postMessage({ t: 'done', failed });
    };`;
    return await new Promise((res) => {
      let failed = false, text = ''; const w = new Worker(URL.createObjectURL(new Blob([body], { type: 'text/javascript' })));
      const end = (f) => { clearTimeout(to); w.terminate(); res({ failed: failed || !!f, text }); };
      const to = setTimeout(() => { ctx.err('pit: stopped after 60 seconds\n'); end(true); }, 60000);
      if (ctx.signal) ctx.signal.addEventListener('abort', () => end(true), { once: true });
      w.onmessage = (e) => { const d = e.data; if (d.t === 'done') { failed = failed || d.failed; end(); } else if (d.t === 'err') { ctx.err(d.m); text += d.m; } else { ctx.out(d.m); text += d.m; } };
      w.onerror = (e) => { ctx.err('pit: ' + e.message + '\n'); end(true); };
      w.postMessage(job);
    });
  };
  const pitOpts = (name) => /\.pitx$/.test(name) ? { jsx: true } : /\.pitoss$/.test(name) ? { css: true } : {};
  def('pit', 'pit [run] file.pit [-e code] | pit check file… | pit test [folder] | pit fmt [-w] file', 'run, check, test and format PitCode (.pit, .pitx, .pitoss)', 'dev', async (ctx) => {
    const p = P(); const a = ctx.args.slice(); let sub = a[0];
    if (!sub || sub === 'help' || sub === '--help' || sub === '-h') { ctx.print('pit run file.pit      run a PitCode program (pit file.pit works too; input can be piped in)\npit -e \'say 1 + 1\'    run a line of PitCode\npit check file…       find mistakes in .pit, .pitx and .pitoss files\npit test [folder]     run the *_test.pit files (test(…) and expect(…))\npit fmt [-w] file     format a file (-w writes it back)'); return sub ? 0 : 2; }
    if (sub === '--version' || sub === '-v') { const pc = p && p.loadPitCode ? await p.loadPitCode() : null; ctx.print('PitCode ' + (pc ? pc.version : '') + ' (in your browser)'); return 0; }
    const input = async () => (ctx.stdin.isTTY ? [] : String(await ctx.stdin.readAll()).replace(/\n$/, '').split('\n'));
    if (sub === '-e') { const code = a.slice(1).join(' '); if (!code) { ctx.err('usage: pit -e \'say 1 + 1\'\n'); return 2; } const r = await pitWorker(ctx, { code, file: 'main.pit', files: {}, input: await input() }); return r.failed ? 1 : 0; }
    if (sub === 'check' || sub === 'fmt') {
      const w = a.includes('-w'); const names = a.slice(1).filter((x) => x !== '-w'); if (!names.length) { ctx.err('usage: pit ' + sub + (sub === 'fmt' ? ' [-w]' : '') + ' file…\n'); return 2; }
      const pc = await p.loadPitCode(); let bad = 0;
      for (const f of names) {
        const path = ctx.resolve(f), t = ctx.fs.read(path); if (t == null) { ctx.err('pit: ' + f + ': No such file\n'); bad++; continue; }
        if (sub === 'fmt') { let out; try { out = pc.format(String(t), '  ', pitOpts(f)); } catch (e) { ctx.err('pit: ' + f + ': ' + e.message + '\n'); bad++; continue; } if (w) { if (out !== t) ctx.fs.write(path, out); ctx.print((out !== t ? 'formatted ' : 'unchanged ') + f); } else ctx.out(out.endsWith('\n') ? out : out + '\n'); continue; }
        const probs = pc.check(String(t), pitOpts(f)) || []; probs.forEach((x) => ctx.print(f + ':' + x.line + ':' + x.col + ': ' + x.severity + ': ' + x.message));
        if (probs.some((x) => x.severity === 'error')) bad++; else if (!probs.length) ctx.print(f + ': no problems');
      }
      return bad ? 1 : 0;
    }
    if (sub === 'test') {
      const dir = ctx.resolve(a[1] || '.'); const files = pitFiles(ctx, dir); const tests = Object.keys(files).filter((n) => /_test\.pit$/.test(n)).sort();
      if (!tests.length) { ctx.print('No *_test.pit files in ' + (a[1] || 'this folder') + '.'); return 1; }
      let pass = 0, fail = 0, broken = 0;
      for (const t of tests) { ctx.print('— ' + t); const r = await pitWorker(ctx, { code: files[t], file: t, files, input: [] }); pass += (r.text.match(/^✓/gm) || []).length; const f = (r.text.match(/^✗/gm) || []).length; fail += f; if (r.failed && !f) broken++; }
      ctx.print((fail || broken ? '✗ ' : '✓ ') + pass + ' passed, ' + fail + ' failed' + (broken ? ', ' + broken + ' file' + (broken > 1 ? 's' : '') + ' with errors' : ''));
      return fail || broken ? 1 : 0;
    }
    if (sub === 'run') a.shift();
    const f = a.find((x) => !x.startsWith('-')); if (!f) { ctx.err('usage: pit run file.pit\n'); return 2; }
    const path = ctx.resolve(f), code = ctx.fs.read(path); if (code == null) { ctx.err('pit: ' + f + ': No such file\n'); return 1; }
    const dir = path.replace(/\/[^/]*$/, '') || '/', name = path.slice(dir.length + 1);
    const r = await pitWorker(ctx, { code: String(code), file: name, files: pitFiles(ctx, dir), input: await input() }); return r.failed ? 1 : 0;
  }, 'Runs PitCode in your browser (PitCode ' + 'is PatOS\'s own language). pit run file.pit runs a program; the .pit, .pitx, .pitoss and .json files next to it can be used with use. pit check finds mistakes, pit test runs *_test.pit files, pit fmt formats. A program runs in a Worker, so Ctrl+C stops it and it can\'t reach PatOS\'s storage; a loop that runs more than 5 seconds is stopped, and so is a program after 60 seconds.');
  alias('pitcode', 'pit');

  /* ================= Linux (js/term/linux.js) ================= */
  // full-screen programs (js/term/editors.js, loaded the first time one runs)
  const ED = () => P().patshEditors;
  def('nano', 'nano [+LINE] [file]', 'edit a text file (^O save, ^X exit)', 'text', (ctx) => ED().nano(ctx));
  def('vi', 'vi [+LINE] [file]', 'the vi editor (i type, Esc, :wq save and quit)', 'text', (ctx) => ED().vi(ctx));
  alias('vim', 'vi');
  def('less', 'less [-N] [file]', 'read a long text a page at a time (q quits)', 'text', (ctx) => ED().less(ctx));
  alias('more', 'less');
  def('linux', 'linux [--stop|--status|--reset|--mem N]', 'a real Linux shell (Alpine Linux, in your browser)', 'dev', async (ctx) => PatOS.patosLinux.run(ctx),
    'Boots Alpine Linux 3.21 (x86) in your browser with v86 and gives this tab its shell: bash, apk, and the real Linux commands. exit comes back to PatOS; Linux keeps running in the background. What you make or install in Linux stays on this device (linux --reset erases it). Up to 4 Terminal tabs can be in Linux at the same time.');

  /* ================= internet ================= */
  async function httpGet(ctx, url, init) {
    try { return await fetch(url, init); }
    catch (e) {
      const p = P(); const base = p && p.server ? await p.server() : null;
      if (base && /^https?:/.test(url)) { try { const r = await fetch(base + '/api/fetch?url=' + encodeURIComponent(url), Object.assign({}, init, { headers: Object.assign({}, (init && init.headers) || {}, p.account && p.account.idToken ? { authorization: 'Bearer ' + await p.account.idToken() } : {}) })); if (r.ok || r.status < 500) return r; } catch (e2) {} }
      throw new Error("the site doesn't allow downloads from web pages (CORS), or there's no internet");
    }
  }
  const saveBytes = async (ctx, path, res) => { const buf = new Uint8Array(await res.arrayBuffer()); const p = P(); const pp = ctx.fs.patosPath(path); const text = (() => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return null; } })(); if (text != null) { ctx.fs.write(path, text); return buf.length; } if (pp && p && p.fs.writeBlob) { await p.fs.writeBlob(pp, new Blob([buf], { type: res.headers.get('content-type') || 'application/octet-stream' })); return buf.length; } let bin = ''; buf.forEach((b) => { bin += String.fromCharCode(b); }); ctx.fs.write(path, 'data:' + (res.headers.get('content-type') || 'application/octet-stream') + ';base64,' + btoa(bin)); return buf.length; };
  def('curl', 'curl [-fsSLIiv] [-o file] [-O] [-X method] [-H header] [-d data] url', 'download from the web', 'net', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'fsSLIivkOo:X:H:d:A:u:w:', { fail: 'f', silent: 's', 'show-error': 'S', location: 'L', head: 'I', include: 'i', output: 'o', 'remote-name': 'O', request: 'X', header: 'H', data: 'd', 'user-agent': 'A' });
    const u = rest[0]; if (!u) { ctx.err("curl: try 'curl --help' or 'curl --manual' for more information\n"); return 2; }
    const url = /^\w+:\/\//.test(u) ? u : 'https://' + u; const headers = {}; if (o.H) { const i = o.H.indexOf(':'); headers[o.H.slice(0, i).trim()] = o.H.slice(i + 1).trim(); }
    const init = { method: o.X || (f.I ? 'HEAD' : o.d != null ? 'POST' : 'GET'), headers, body: o.d != null ? o.d : undefined, redirect: 'follow', signal: ctx.signal || undefined };
    let r; try { r = await httpGet(ctx, url, init); } catch (e) { if (!f.s || f.S) ctx.err('curl: (6) ' + e.message + '\n'); return 6; }
    if (f.f && r.status >= 400) { if (!f.s || f.S) ctx.err('curl: (22) The requested URL returned error: ' + r.status + '\n'); return 22; }
    const head = 'HTTP/2 ' + r.status + '\n' + [...r.headers].map(([k, v]) => k + ': ' + v).join('\n') + '\n';
    if (f.I) { ctx.out(head); return 0; }
    if (f.i) ctx.out(head + '\n');
    const out = o.o || (f.O ? decodeURIComponent(new URL(url).pathname.split('/').pop() || 'index.html') : null);
    if (out) { const n = await saveBytes(ctx, ctx.resolve(out), r); if (!f.s) ctx.err('  % Total    % Received\n100 ' + human(n).padStart(6) + '  100 ' + human(n).padStart(6) + '\n'); return 0; }
    const body = await r.text(); ctx.out(body);
    return 0;
  });
  def('wget', 'wget [-qO file] url', 'download a file', 'net', async (ctx) => {
    const { f, o, rest } = flags(ctx.args, 'qcO:P:', { quiet: 'q', 'output-document': 'O', 'directory-prefix': 'P' }); const u = rest[0]; if (!u) { ctx.err('wget: missing URL\n'); return 1; }
    const url = /^\w+:\/\//.test(u) ? u : 'https://' + u; const name = o.O || decodeURIComponent(new URL(url).pathname.split('/').pop() || 'index.html');
    if (!f.q) ctx.err('--' + new Date().toISOString().replace('T', ' ').slice(0, 19) + '--  ' + url + '\nConnecting to ' + new URL(url).host + '... ');
    let r; try { r = await httpGet(ctx, url, { signal: ctx.signal || undefined }); } catch (e) { if (!f.q) ctx.err('failed: ' + e.message + '.\n'); return 4; }
    if (!f.q) ctx.err('connected.\nHTTP request sent, awaiting response... ' + r.status + ' ' + (r.statusText || '') + '\n');
    if (r.status >= 400) { if (!f.q) ctx.err(new Date().toISOString().slice(0, 19).replace('T', ' ') + ' ERROR ' + r.status + '.\n'); return 8; }
    if (name === '-') { ctx.out(await r.text()); return 0; }
    const path = ctx.resolve((o.P ? o.P.replace(/\/$/, '') + '/' : '') + name);
    const n = await saveBytes(ctx, path, r); if (!f.q) ctx.err("Saving to: '" + name + "'\n\n" + name + '  100%[===================>] ' + human(n) + '\n\n' + "'" + name + "' saved [" + n + ']\n');
    return 0;
  });
  def('ping', 'ping [-c count] host', 'is a website answering', 'net', async (ctx) => {
    const { o, rest } = flags(ctx.args, 'c:i:'); const host = (rest[0] || '').replace(/^https?:\/\//, '').split('/')[0]; if (!host) { ctx.err('usage: ping [-c count] host\n'); return 64; }
    const n = +(o.c || 4); ctx.print('PING ' + host + ': HTTP timing'); const times = [];
    for (let i = 0; i < n; i++) { const t0 = Date.now(); try { await fetch('https://' + host + '/favicon.ico?' + Date.now(), { mode: 'no-cors', cache: 'no-store', signal: ctx.signal || undefined }); const t = Date.now() - t0; times.push(t); ctx.print('reply from ' + host + ': seq=' + i + ' time=' + t + ' ms'); } catch (e) { if (ctx.signal && ctx.signal.aborted) break; ctx.print('Request timeout for seq ' + i); } if (i < n - 1) await ctx.sleep(1000); }
    ctx.print('\n--- ' + host + ' ping statistics ---\n' + n + ' requests, ' + times.length + ' replies' + (times.length ? ', avg ' + Math.round(times.reduce((a, b) => a + b, 0) / times.length) + ' ms' : ''));
    return times.length ? 0 : 2;
  });
  def('weather', 'weather', 'the weather where you are', 'net', async (ctx) => { const p = P(); const pl = p.store.get('weatherPlace', { name: 'Montréal', lat: 45.5019, lon: -73.5674 }); try { const j = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pl.lat}&longitude=${pl.lon}&current=temperature_2m,wind_speed_10m,relative_humidity_2m`)).json(); ctx.print(pl.name + ': ' + Math.round(j.current.temperature_2m) + '°C, wind ' + Math.round(j.current.wind_speed_10m) + ' km/h, humidity ' + j.current.relative_humidity_2m + '%'); } catch (e) { ctx.error('no internet connection'); return 1; } });

  G.patshCommands = C;
  G.patshFlags = flags;
})(typeof PatOS !== 'undefined' ? PatOS : module.exports);
