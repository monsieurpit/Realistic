/* Terminal (4.3): full-screen programs for patsh: nano, vi (vim) and less (more). They take the whole pane (the Terminal's
   raw mode: io.raw(keys, onClose, onResize)), draw on the alternate screen like the real ones, and give it back when they quit.
   Files are read and written through patsh's file system (ctx.fs), so PatOS's permissions apply (/System can't be written).
   - nano: type to edit; ^O write out, ^S save, ^X exit (asks to save), ^K cut a line, ^U paste, ^W search, ^\ replace,
     ^_ go to line, ^C where am I, ^G help, M-U undo, M-E redo; `nano +LINE file`.
   - vi: normal mode (hjkl, w b e, 0 ^ $, gg G, counts, x X r ~ J, dd yy p P, d/c/y + motion, u ^R, / ? n N, ^F ^B ^D ^U),
     insert mode (i a I A o O s S C), and : commands (:w :q :q! :wq :x :N :set nu, :s/a/b/g and :%s/a/b/g).
   - less: space/b by page, j/k by line, d/u half pages, g/G, /pattern ?pattern n N, -N line numbers, -S… q quits; with no
     terminal (a pipe) it just copies through like cat.
   Loaded the first time one of them runs (PatOS.patshEditors, a lazy export). */
(function () {
  'use strict';
  const TS = 4; // (a tab shows as up to 4 columns)
  const ESC = '\x1b[';

  /* the keys in one chunk of input: escape sequences, Alt+key, and single characters (a paste comes as one long chunk) */
  function keys(d) {
    const out = []; let i = 0;
    while (i < d.length) {
      if (d[i] === '\x1b') {
        const m = /^\x1b(\[[0-9;?]*[A-Za-z~]|O[A-Za-z]|[^\x1b[O]?)/.exec(d.slice(i)); const k = m ? m[0] : '\x1b';
        out.push(k); i += k.length || 1; continue;
      }
      const c = d.codePointAt(i); const ch = String.fromCodePoint(c); out.push(ch); i += ch.length;
    }
    return out;
  }
  const NAMES = { '\x1b[A': 'up', '\x1b[B': 'down', '\x1b[C': 'right', '\x1b[D': 'left', '\x1bOA': 'up', '\x1bOB': 'down', '\x1bOC': 'right', '\x1bOD': 'left',
    '\x1b[H': 'home', '\x1b[F': 'end', '\x1bOH': 'home', '\x1bOF': 'end', '\x1b[1~': 'home', '\x1b[4~': 'end', '\x1b[7~': 'home', '\x1b[8~': 'end',
    '\x1b[5~': 'pgup', '\x1b[6~': 'pgdn', '\x1b[3~': 'del', '\x1b[2~': 'ins', '\x1b[1;5C': 'wright', '\x1b[1;5D': 'wleft', '\x1b[1;3C': 'wright', '\x1b[1;3D': 'wleft',
    '\x1bf': 'wright', '\x1bb': 'wleft', '\r': 'enter', '\n': 'enter', '\x7f': 'bs', '\b': 'bs', '\t': 'tab', '\x1b': 'esc' };
  const name = (k) => NAMES[k] || (k.length === 1 && k < ' ' ? '^' + String.fromCharCode(k.charCodeAt(0) + 64) : k.length === 2 && k[0] === '\x1b' ? 'M-' + k[1].toUpperCase() : k.startsWith('\x1b') ? 'unknown' : k);
  const printable = (k) => k.length >= 1 && !k.startsWith('\x1b') && k >= ' ' && k !== '\x7f';

  /* columns on screen (tabs are expanded) */
  function dcol(s, x) { let c = 0; for (let i = 0; i < x && i < s.length; i++) c = s[i] === '\t' ? c + TS - (c % TS) : c + 1; return c; }
  function xAt(s, d) { let c = 0, i = 0; for (; i < s.length; i++) { const w = s[i] === '\t' ? TS - (c % TS) : 1; if (c + w > d) break; c += w; } return i; }
  function expand(s) { let o = '', c = 0; for (const ch of s) { if (ch === '\t') { const n = TS - (c % TS); o += ' '.repeat(n); c += n; } else if (ch < ' ' || ch === '\x7f') { o += '\x1b[7m^' + String.fromCharCode((ch.charCodeAt(0) + 64) & 127) + '\x1b[27m'; c += 2; } else { o += ch; c++; } } return o; }
  /* a piece of an expanded line, by columns (it may hold the ^X marks above: they count as 2 columns) */
  function cut(s, from, n) {
    let o = '', c = 0;
    for (const part of s.match(/\x1b\[7m\^.\x1b\[27m|[\s\S]/g) || []) { const w = part.length > 1 ? 2 : 1; if (c >= from && c + w <= from + n) o += part; c += w; if (c >= from + n) break; }
    return o;
  }
  const stripAnsi = (s) => String(s).replace(/\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*(\x07|\x1b\\)|\x1b[()][0-9A-B]/g, '');

  /* the screen: the alternate screen while the program runs; keys go to it; done() gives the pane back */
  function screen(ctx, onKey, onResize) {
    const io = ctx.io; let finish; const ended = new Promise((r) => { finish = r; }); let over = false;
    const end = (code) => { if (over) return; over = true; io.write('\x1b[?1049l\x1b[?25h'); if (io.unraw) io.unraw(); finish(code || 0); };
    io.write('\x1b[?1049h\x1b[H\x1b[2J');
    io.raw((d) => { if (!over) try { onKey(d); } catch (e) { end(1); ctx.error(String(e && e.message || e)); } }, () => { over = true; finish(0); }, () => { if (!over) onResize(); });
    if (ctx.signal && ctx.signal.addEventListener) ctx.signal.addEventListener('abort', () => end(130));
    return { end, ended, cols: () => (io.cols ? io.cols() : 80), rows: () => (io.rows ? io.rows() : 24), write: (s) => io.write(s) };
  }

  /* ---------- the text being edited (nano and vi) ---------- */
  function Doc(text) {
    const D = { lines: String(text).replace(/\r\n?/g, '\n').split('\n'), y: 0, x: 0, top: 0, left: 0, want: 0, modified: false, undo: [], redo: [], lastKind: '' };
    if (D.lines.length > 1 && D.lines[D.lines.length - 1] === '') D.lines.pop(); // (the file's last new line)
    D.text = () => D.lines.join('\n') + '\n';
    D.line = () => D.lines[D.y];
    D.snap = (kind) => { if (kind && kind === D.lastKind) return; D.lastKind = kind || ''; D.undo.push({ l: D.lines.slice(), y: D.y, x: D.x }); if (D.undo.length > 300) D.undo.shift(); D.redo = []; };
    D.restore = (from, to) => { const s = from.pop(); if (!s) return false; to.push({ l: D.lines.slice(), y: D.y, x: D.x }); D.lines = s.l; D.y = Math.min(s.y, D.lines.length - 1); D.x = Math.min(s.x, D.lines[D.y].length); D.modified = true; D.lastKind = ''; return true; };
    D.clamp = (past) => { D.y = Math.max(0, Math.min(D.y, D.lines.length - 1)); const max = D.lines[D.y].length - (past ? 0 : 1); D.x = Math.max(0, Math.min(D.x, Math.max(0, max))); };
    D.vmove = (n, past) => { D.y = Math.max(0, Math.min(D.lines.length - 1, D.y + n)); D.x = xAt(D.lines[D.y], D.want); D.clamp(past); };
    D.setX = (x) => { D.x = x; D.want = dcol(D.lines[D.y], x); };
    D.insert = (s) => {
      const parts = String(s).split('\n'); const L = D.line(); const before = L.slice(0, D.x), after = L.slice(D.x);
      if (parts.length === 1) { D.lines[D.y] = before + s + after; D.setX(D.x + s.length); }
      else { const mid = parts.slice(1, -1); const last = parts[parts.length - 1]; D.lines.splice(D.y, 1, before + parts[0], ...mid, last + after); D.y += parts.length - 1; D.setX(last.length); }
      D.modified = true;
    };
    D.backspace = () => { if (D.x > 0) { const L = D.line(); D.lines[D.y] = L.slice(0, D.x - 1) + L.slice(D.x); D.setX(D.x - 1); D.modified = true; return true; } if (D.y > 0) { const p = D.lines[D.y - 1]; D.lines.splice(D.y - 1, 2, p + D.line()); D.y--; D.setX(p.length); D.modified = true; return true; } return false; };
    D.del = () => { const L = D.line(); if (D.x < L.length) { D.lines[D.y] = L.slice(0, D.x) + L.slice(D.x + 1); D.modified = true; return true; } if (D.y < D.lines.length - 1) { D.lines.splice(D.y, 2, L + D.lines[D.y + 1]); D.modified = true; return true; } return false; };
    D.find = (q, back, from) => {
      if (!q) return null; const n = D.lines.length; let re = null; if (q instanceof RegExp) re = q;
      const at = (s, i) => { if (re) { re.lastIndex = 0; let m, best = -1; const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'); while ((m = g.exec(s))) { if (back ? m.index < i : m.index >= i) { best = m.index; if (!back) break; } if (m[0] === '') g.lastIndex++; } return best; } return back ? (i > 0 ? s.lastIndexOf(q, i - 1) : -1) : s.indexOf(q, i); };
      const y0 = from ? from.y : D.y, x0 = from ? from.x : D.x;
      for (let k = 0; k <= n; k++) {
        const y = back ? (y0 - k + n * 2) % n : (y0 + k) % n; const s = D.lines[y];
        const i = k === 0 ? at(s, back ? x0 : x0 + 1) : at(s, back ? s.length + 1 : 0);
        if (i >= 0 && !(k === n && (back ? i >= x0 : i <= x0) && false)) return { y, x: i, wrapped: back ? y > y0 || (y === y0 && k > 0) : y < y0 || (y === y0 && k > 0) };
      }
      return null;
    };
    D.scroll = (rows, cols, gutter) => {
      if (D.y < D.top) D.top = D.y; if (D.y >= D.top + rows) D.top = D.y - rows + 1;
      const c = dcol(D.line(), D.x); const w = cols - (gutter || 0);
      if (c < D.left) D.left = Math.max(0, c - Math.floor(w / 3)); if (c >= D.left + w) D.left = c - w + Math.floor(w / 3) + 1;
    };
    return D;
  }
  function load(ctx, file) {
    if (!file) return { text: '', isNew: true };
    const p = ctx.resolve(file); const st = ctx.fs.stat(p);
    if (st && st.type === 'dir') return { err: file + ' is a directory' };
    if (!st) return { text: '', isNew: true, path: p };
    const t = ctx.fs.read(p); if (t == null) return { err: file + ': can’t be read' };
    if (/^data:/.test(t)) return { err: file + ' holds binary data (a picture, a sound…): it can’t be edited as text' };
    return { text: t, path: p };
  }
  function save(ctx, D, file) {
    try { const p = ctx.resolve(file); const st = ctx.fs.stat(p); if (st && st.type === 'dir') return { err: file + ' is a directory' }; ctx.fs.write(p, D.text()); D.modified = false; return { ok: true, n: D.lines.length }; }
    catch (e) { return { err: String(e && e.message || e).replace(/^Error:\s*/, '') }; }
  }
  const pos = (r, c) => ESC + r + ';' + c + 'H';

  /* ================= nano ================= */
  async function nano(ctx) {
    let file = null, gotoLine = 0;
    for (const a of ctx.args) { if (/^\+\d+/.test(a)) gotoLine = parseInt(a.slice(1), 10); else if (a === '--help' || a === '-h') { ctx.print('nano [+LINE] [file]   a simple text editor\n  ^O write out  ^S save  ^X exit  ^K cut line  ^U paste  ^W search  ^\\ replace  ^_ go to line  ^C position  ^G help  M-U undo  M-E redo'); return 0; } else if (!/^-/.test(a)) file = a; }
    if (!ctx.isTTY || !ctx.io.raw) { ctx.error('nano needs a terminal'); return 1; }
    const f = load(ctx, file); if (f.err) { ctx.error(f.err); return 1; }
    const D = Doc(f.text); if (gotoLine) { D.y = Math.min(D.lines.length, gotoLine) - 1; D.clamp(true); }
    let msg = f.isNew && file ? '[ New File ]' : file ? '[ Read ' + D.lines.length + ' line' + (D.lines.length === 1 ? '' : 's') + ' ]' : '', prompt = null, cutbuf = null, lastCut = false, lastSearch = '', help = false;
    const S = screen(ctx, onData, draw);
    const HELP = [['^G', 'Help'], ['^O', 'Write Out'], ['^W', 'Where Is'], ['^K', 'Cut'], ['^C', 'Location'], ['M-U', 'Undo'], ['^X', 'Exit'], ['^S', 'Save'], ['^\\', 'Replace'], ['^U', 'Paste'], ['^_', 'Go To Line'], ['M-E', 'Redo']];
    function helpLines(cols, items) {
      const per = Math.ceil(items.length / 2), w = Math.max(10, Math.floor(cols / per)); const row = (list) => list.map(([k, t]) => '\x1b[7m' + k + '\x1b[27m ' + (t + ' '.repeat(w)).slice(0, Math.max(0, w - k.length - 1))).join('').slice(0, cols * 12);
      return [row(items.slice(0, per)), row(items.slice(per))];
    }
    function draw() {
      const cols = S.cols(), rows = S.rows(), n = Math.max(1, rows - 4); let o = '\x1b[?25l';
      const title = '  PatOS nano 4.3', nm = file || 'New Buffer', right = D.modified ? 'Modified  ' : '';
      const mid = Math.max(title.length + 1, Math.floor((cols - nm.length) / 2));
      let bar = (title + ' '.repeat(cols)).slice(0, mid) + nm; bar = (bar + ' '.repeat(cols)).slice(0, cols - right.length) + right;
      o += pos(1, 1) + '\x1b[7m' + bar.slice(0, cols) + '\x1b[0m';
      if (help) {
        const H = ['PatOS nano: a simple text editor.', '', 'Type to write. The arrows, Home/End and PgUp/PgDn move around; Backspace and Delete erase.', '',
          '^O  write the file out (asks for its name)      ^S  save now', '^X  exit (asks to save first)                  ^G  this help', '^K  cut the line (several in a row: together)   ^U  paste what was cut',
          '^W  search (Enter again: the next one)         ^\\  search and replace', '^_  go to a line                               ^C  where the cursor is', 'M-U undo                                       M-E redo',
          '', '^ is the Control key, M- is Option (Alt) or Esc then the key.', '', 'Press any key to go back to the text.'];
        for (let i = 0; i < n; i++) o += pos(2 + i, 1) + '\x1b[2K' + (H[i] || '').slice(0, cols);
      } else {
        D.scroll(n, cols);
        for (let i = 0; i < n; i++) { const L = D.lines[D.top + i]; o += pos(2 + i, 1) + '\x1b[2K'; if (L != null) { const e = expand(L); o += cut(e, D.left, cols); if (D.left > 0 && L.length) o += pos(2 + i, 1) + '\x1b[7m<\x1b[27m'; } }
      }
      o += pos(rows - 2, 1) + '\x1b[2K';
      if (prompt) o += '\x1b[7m' + (prompt.label + prompt.value + ' '.repeat(cols)).slice(0, cols) + '\x1b[0m';
      else if (msg) { const m = msg.slice(0, cols - 2); o += pos(rows - 2, Math.max(1, Math.floor((cols - m.length) / 2) + 1)) + '\x1b[7m' + m + '\x1b[0m'; }
      const hl = prompt ? helpLines(cols, prompt.help || [['^C', 'Cancel']]) : helpLines(cols, HELP);
      o += pos(rows - 1, 1) + '\x1b[2K' + hl[0] + pos(rows, 1) + '\x1b[2K' + hl[1];
      if (prompt) o += pos(rows - 2, Math.min(cols, prompt.label.length + prompt.cur + 1));
      else o += pos(2 + D.y - D.top, dcol(D.line(), D.x) - D.left + 1);
      S.write(o + '\x1b[?25h');
    }
    const ask = (label, value, done, o2) => { prompt = Object.assign({ label, value: value || '', cur: (value || '').length, done }, o2 || {}); };
    function writeOut(then) {
      ask('File Name to Write: ', file || '', (v) => { if (!v) { msg = '[ Cancelled ]'; return; } const r = save(ctx, D, v); if (r.err) { msg = '[ Error writing ' + v + ': ' + r.err + ' ]'; return; } file = v; msg = '[ Wrote ' + r.n + ' line' + (r.n === 1 ? '' : 's') + ' ]'; if (then) then(); });
    }
    function search(q, from) {
      const hit = D.find(q, false, from); if (!hit) { msg = '[ "' + q + '" not found ]'; return false; }
      D.y = hit.y; D.setX(hit.x); msg = hit.wrapped ? '[ Search Wrapped ]' : ''; return true;
    }
    function onPrompt(k) {
      const nm = name(k), p = prompt;
      if (p.yesno) {
        const c = k.toLowerCase(); if (c === 'y') { prompt = null; p.yes(); } else if (c === 'n') { prompt = null; p.no(); } else if (nm === '^C') { prompt = null; msg = '[ Cancelled ]'; }
        return;
      }
      if (nm === 'enter') { prompt = null; p.done(p.value); return; }
      if (nm === '^C' || nm === 'esc') { prompt = null; msg = '[ Cancelled ]'; return; }
      if (nm === 'bs') { if (p.cur > 0) { p.value = p.value.slice(0, p.cur - 1) + p.value.slice(p.cur); p.cur--; } return; }
      if (nm === 'del') { p.value = p.value.slice(0, p.cur) + p.value.slice(p.cur + 1); return; }
      if (nm === 'left') { p.cur = Math.max(0, p.cur - 1); return; } if (nm === 'right') { p.cur = Math.min(p.value.length, p.cur + 1); return; }
      if (nm === 'home' || nm === '^A') { p.cur = 0; return; } if (nm === 'end' || nm === '^E') { p.cur = p.value.length; return; }
      if (printable(k)) { const t = k.replace(/[\r\n]/g, ''); p.value = p.value.slice(0, p.cur) + t + p.value.slice(p.cur); p.cur += t.length; }
    }
    function exit() {
      if (!D.modified) return S.end(0);
      prompt = { label: 'Save modified buffer?  (Y)es  (N)o  ^C Cancel ', value: '', cur: 0, yesno: true, help: [['Y', 'Yes'], ['N', 'No'], ['^C', 'Cancel']],
        yes: () => { if (file) { const r = save(ctx, D, file); if (r.err) { msg = '[ Error writing ' + file + ': ' + r.err + ' ]'; return; } S.end(0); } else writeOut(() => S.end(0)); }, no: () => S.end(0) };
    }
    function onKey(k) {
      if (help) { help = false; return; }
      if (prompt) return onPrompt(k);
      const nm = name(k); const cols = S.cols(), n = Math.max(1, S.rows() - 4);
      if (nm !== '^K') lastCut = false;
      if (nm !== '^C') msg = msg && /^\[ (Read|New File|Wrote)/.test(msg) ? msg : '';
      switch (nm) {
        case 'up': case '^P': D.vmove(-1, true); return; case 'down': case '^N': D.vmove(1, true); return;
        case 'left': case '^B': if (D.x > 0) D.setX(D.x - 1); else if (D.y > 0) { D.y--; D.setX(D.line().length); } return;
        case 'right': case '^F': if (D.x < D.line().length) D.setX(D.x + 1); else if (D.y < D.lines.length - 1) { D.y++; D.setX(0); } return;
        case 'home': case '^A': D.setX(0); return; case 'end': case '^E': D.setX(D.line().length); return;
        case 'pgup': case '^Y': D.vmove(-n, true); D.top = Math.max(0, D.top - n); return; case 'pgdn': case '^V': D.vmove(n, true); D.top = Math.min(Math.max(0, D.lines.length - 1), D.top + n); return;
        case 'wleft': { let x = D.x; const L = D.line(); while (x > 0 && !/\w/.test(L[x - 1])) x--; while (x > 0 && /\w/.test(L[x - 1])) x--; D.setX(x); return; }
        case 'wright': { let x = D.x; const L = D.line(); while (x < L.length && /\w/.test(L[x])) x++; while (x < L.length && !/\w/.test(L[x])) x++; D.setX(x); return; }
        case 'enter': D.snap('nl'); D.insert('\n'); return;
        case 'tab': D.snap('type'); D.insert('\t'); return;
        case 'bs': case '^H': D.snap('bs'); D.backspace(); return;
        case 'del': case '^D': D.snap('del'); D.del(); return;
        case '^O': writeOut(); return;
        case '^S': if (!file) { writeOut(); return; } { const r = save(ctx, D, file); msg = r.err ? '[ Error writing ' + file + ': ' + r.err + ' ]' : '[ Wrote ' + r.n + ' line' + (r.n === 1 ? '' : 's') + ' ]'; } return;
        case '^X': exit(); return;
        case '^G': help = true; return;
        case '^K': D.snap('cut'); { const L = D.lines.splice(D.y, 1)[0]; if (!D.lines.length) D.lines.push(''); cutbuf = lastCut && cutbuf ? cutbuf.concat([L]) : [L]; lastCut = true; D.clamp(true); D.setX(Math.min(D.x, D.line().length)); D.modified = true; } return;
        case '^U': if (!cutbuf) { msg = '[ Cutbuffer is empty ]'; return; } D.snap('paste'); D.lines.splice(D.y, 0, ...cutbuf); D.y += cutbuf.length; D.setX(0); D.modified = true; D.lastKind = ''; return;
        case '^W': ask('Search' + (lastSearch ? ' [' + lastSearch + ']' : '') + ': ', '', (v) => { const q = v || lastSearch; if (!q) return; lastSearch = q; search(q); }); return;
        case '^\\': ask('Search (to replace)' + (lastSearch ? ' [' + lastSearch + ']' : '') + ': ', '', (v) => { const q = v || lastSearch; if (!q) return; lastSearch = q;
          ask('Replace with: ', '', (r) => { D.snap('replace'); let count = 0; D.lines = D.lines.map((L) => { const parts = L.split(q); count += parts.length - 1; return parts.join(r); }); D.clamp(true); if (count) D.modified = true; D.lastKind = ''; msg = '[ Replaced ' + count + ' occurrence' + (count === 1 ? '' : 's') + ' ]'; }); }); return;
        case '^_': case 'M-G': ask('Enter line number, column number: ', '', (v) => { const m = /^\s*(\d+)?\s*(?:[,\s]\s*(\d+))?/.exec(v); if (!m || !m[1]) { msg = '[ Invalid line or column number ]'; return; } D.y = Math.min(D.lines.length, Math.max(1, +m[1])) - 1; D.setX(Math.min(D.line().length, Math.max(0, (+m[2] || 1) - 1))); }); return;
        case '^C': { const tot = D.text().length; let ch = 0; for (let i = 0; i < D.y; i++) ch += D.lines[i].length + 1; ch += D.x; const pc = (a, b) => Math.round(a / Math.max(1, b) * 100);
          msg = '[ line ' + (D.y + 1) + '/' + D.lines.length + ' (' + pc(D.y + 1, D.lines.length) + '%), col ' + (D.x + 1) + '/' + (D.line().length + 1) + ' (' + pc(D.x + 1, D.line().length + 1) + '%), char ' + (ch + 1) + '/' + tot + ' (' + pc(ch + 1, tot) + '%) ]'; } return;
        case 'M-U': if (!D.restore(D.undo, D.redo)) msg = '[ Nothing to undo ]'; return;
        case 'M-E': if (!D.restore(D.redo, D.undo)) msg = '[ Nothing to redo ]'; return;
        case '^L': return;
      }
      if (printable(k)) { D.snap(k.length > 1 ? 'paste' : /\s/.test(k) ? 'space' : 'type'); D.insert(k.replace(/\r\n?/g, '\n')); if (k.length > 1) D.lastKind = ''; return; }
      void cols;
    }
    function onData(d) { const ks = keys(d); if (ks.length > 1 && !ks.some((k) => k.startsWith('\x1b')) && !prompt && !help) { onKey(ks.join('')); } else ks.forEach(onKey); if (!S.over) draw(); }
    draw();
    return S.ended;
  }

  /* ================= vi ================= */
  async function vi(ctx) {
    let file = null, gotoLine = 0;
    for (const a of ctx.args) { if (/^\+\d*$/.test(a)) gotoLine = a === '+' ? -1 : parseInt(a.slice(1), 10); else if (a === '--help' || a === '-h') { ctx.print('vi [+LINE] [file]   the vi editor (i to type, Esc, then :wq to save and quit, :q! to quit without saving)'); return 0; } else if (!/^-/.test(a)) file = a; }
    if (!ctx.isTTY || !ctx.io.raw) { ctx.error('vi needs a terminal'); return 1; }
    const f = load(ctx, file); if (f.err) { ctx.error(f.err); return 1; }
    const D = Doc(f.text); if (gotoLine) { D.y = gotoLine < 0 ? D.lines.length - 1 : Math.min(D.lines.length, gotoLine) - 1; D.clamp(); }
    let mode = 'normal', count = '', pend = '', cmd = null, msg = file ? '"' + file + '"' + (f.isNew ? ' [New]' : ' ' + D.lines.length + 'L, ' + D.text().length + 'B') : '', reg = { text: '', lines: false }, lastFind = null, nu = false, errMsg = false;
    const S = screen(ctx, onData, draw);
    const gutter = () => (nu ? String(D.lines.length).length + 2 : 0);
    function draw() {
      const cols = S.cols(), rows = S.rows(), n = Math.max(1, rows - 1), g = gutter(); let o = '\x1b[?25l';
      if (mode !== 'insert') D.clamp(); D.scroll(n, cols, g);
      for (let i = 0; i < n; i++) {
        const L = D.lines[D.top + i]; o += pos(1 + i, 1) + '\x1b[2K';
        if (L == null) { o += '\x1b[94m~\x1b[0m'; continue; }
        if (g) o += '\x1b[33m' + String(D.top + i + 1).padStart(g - 1) + ' \x1b[0m';
        o += cut(expand(L), D.left, cols - g);
      }
      o += pos(rows, 1) + '\x1b[2K';
      if (cmd) o += cmd.kind + cmd.value;
      else {
        const left = mode === 'insert' ? '\x1b[1m-- INSERT --\x1b[0m' : mode === 'replace' ? '\x1b[1m-- REPLACE --\x1b[0m' : msg ? (errMsg ? '\x1b[97;41m' + msg.slice(0, cols - 20) + '\x1b[0m' : msg.slice(0, cols - 20)) : '';
        const ruler = (pend || count ? (count + pend).padEnd(8) : '        ') + (D.y + 1) + ',' + (D.x + 1) + '        ';
        o += left + pos(rows, Math.max(1, cols - 18)) + ruler.slice(0, 18);
      }
      if (cmd) o += pos(rows, cmd.kind.length + cmd.value.length + 1);
      else o += pos(1 + D.y - D.top, g + dcol(D.line(), D.x) - D.left + 1);
      S.write(o + '\x1b[?25h');
    }
    const say = (m, err) => { msg = m; errMsg = !!err; };
    const isW = (c) => /\w/.test(c), cls = (c) => (c == null ? -1 : /\s/.test(c) ? 0 : isW(c) ? 1 : 2);
    // word motions over the whole text
    function wordFwd(y, x, end) {
      const L = () => D.lines[y];
      if (end) { x++; for (;;) { if (x >= L().length) { if (y >= D.lines.length - 1) return { y, x: Math.max(0, L().length - 1) }; y++; x = 0; continue; } if (cls(L()[x]) !== 0) break; x++; } const c = cls(L()[x]); while (x + 1 < L().length && cls(L()[x + 1]) === c) x++; return { y, x }; }
      const c = cls(L()[x]); while (x < L().length && cls(L()[x]) === c && c !== 0) x++;
      for (;;) { if (x >= L().length) { if (y >= D.lines.length - 1) return { y, x: L().length }; y++; x = 0; if (!L().length) return { y, x }; continue; } if (cls(L()[x]) !== 0) return { y, x }; x++; }
    }
    function wordBack(y, x) {
      const L = () => D.lines[y]; x--;
      for (;;) { if (x < 0) { if (y === 0) return { y: 0, x: 0 }; y--; x = L().length - 1; if (x < 0) return { y, x: 0 }; continue; } if (cls(L()[x]) !== 0) break; x--; }
      const c = cls(L()[x]); while (x > 0 && cls(L()[x - 1]) === c) x--; return { y, x };
    }
    const firstNon = (y) => { const m = /^\s*/.exec(D.lines[y]); return Math.min(m[0].length, Math.max(0, D.lines[y].length - 1)); };
    // a motion → where it goes ({ y, x, lines }), or null
    function motion(k, n) {
      let y = D.y, x = D.x;
      switch (k) {
        case 'h': case 'left': case 'bs': return { y, x: Math.max(0, x - n) };
        case 'l': case 'right': case ' ': return { y, x: Math.min(D.line().length, x + n) };
        case 'j': case 'down': case '^N': case 'enter': case '+': return { y: Math.min(D.lines.length - 1, y + n), x, lines: true, keep: k !== 'enter' && k !== '+' };
        case 'k': case 'up': case '^P': case '-': return { y: Math.max(0, y - n), x, lines: true, keep: k !== '-' };
        case '0': case 'home': return { y, x: 0 };
        case '^': return { y, x: firstNon(y) };
        case '$': case 'end': return { y: Math.min(D.lines.length - 1, y + n - 1), x: Math.max(0, D.lines[Math.min(D.lines.length - 1, y + n - 1)].length - 1), incl: true, eol: true };
        case 'w': case 'W': { let p = { y, x }; for (let i = 0; i < n; i++) p = wordFwd(p.y, p.x); return p; }
        case 'e': case 'E': { let p = { y, x }; for (let i = 0; i < n; i++) p = wordFwd(p.y, p.x, true); return Object.assign(p, { incl: true }); }
        case 'b': case 'B': { let p = { y, x }; for (let i = 0; i < n; i++) p = wordBack(p.y, p.x); return p; }
        case 'G': return { y: count ? Math.min(D.lines.length, n) - 1 : D.lines.length - 1, x: 0, lines: true, first: true };
        case 'gg': return { y: count ? Math.min(D.lines.length, n) - 1 : 0, x: 0, lines: true, first: true };
      }
      return null;
    }
    function textOf(a, b) { // characters from a to b (b excluded), across lines
      if (a.y === b.y) return D.lines[a.y].slice(a.x, b.x);
      return [D.lines[a.y].slice(a.x)].concat(D.lines.slice(a.y + 1, b.y), [D.lines[b.y].slice(0, b.x)]).join('\n');
    }
    function removeRange(a, b) { const head = D.lines[a.y].slice(0, a.x), tail = D.lines[b.y].slice(b.x); D.lines.splice(a.y, b.y - a.y + 1, head + tail); D.y = a.y; D.x = a.x; D.modified = true; }
    function operate(op, m) {
      if (m.lines || op === 'line') {
        const y1 = Math.min(D.y, m.y), y2 = Math.max(D.y, m.y); reg = { text: D.lines.slice(y1, y2 + 1).join('\n'), lines: true };
        if (op === 'y') { D.y = y1; say((y2 - y1 + 1) > 2 ? (y2 - y1 + 1) + ' lines yanked' : ''); return; }
        D.snap(); if (op === 'c') { D.lines.splice(y1, y2 - y1 + 1, (/^\s*/.exec(D.lines[y1]) || [''])[0]); D.y = y1; D.x = D.lines[y1].length; mode = 'insert'; D.modified = true; return; }
        D.lines.splice(y1, y2 - y1 + 1); if (!D.lines.length) D.lines.push(''); D.y = Math.min(y1, D.lines.length - 1); D.x = firstNon(D.y); D.modified = true; if (y2 - y1 + 1 > 2) say((y2 - y1 + 1) + ' fewer lines'); return;
      }
      let a = { y: D.y, x: D.x }, b = { y: m.y, x: m.x }; if (b.y < a.y || (b.y === a.y && b.x < a.x)) [a, b] = [b, a];
      if (m.incl) b = { y: b.y, x: b.x + 1 };
      if (op === 'c' && m.word && b.y === a.y) { while (b.x > a.x && /\s/.test(D.lines[a.y][b.x - 1])) b.x--; }
      reg = { text: textOf(a, b), lines: false };
      if (op === 'y') { D.y = a.y; D.x = a.x; return; }
      D.snap(); removeRange(a, b); if (op === 'c') mode = 'insert';
    }
    function put(before) {
      if (!reg.text && !reg.lines) return; D.snap();
      if (reg.lines) { const L = reg.text.split('\n'); const at = before ? D.y : D.y + 1; D.lines.splice(at, 0, ...L); D.y = at; D.x = firstNon(at); }
      else { const x = before ? D.x : Math.min(D.line().length, D.x + 1); D.x = x; D.insert(reg.text); D.x = Math.max(0, D.x - 1); }
      D.modified = true;
    }
    function ex(line) {
      const c = line.trim(); if (!c) return;
      if (/^\d+$/.test(c)) { D.y = Math.min(D.lines.length, Math.max(1, +c)) - 1; D.x = firstNon(D.y); return; }
      if (c === '$') { D.y = D.lines.length - 1; return; }
      const sub = /^(%|\d+(?:,\d+)?)?s(.)(.*?)\2(.*?)(?:\2([gi]*))?$/.exec(c);
      if (sub) {
        let re; try { re = new RegExp(sub[3], (sub[5] || '').includes('g') ? 'g' : '' + ((sub[5] || '').includes('i') ? 'i' : '')); if ((sub[5] || '').includes('i') && !re.flags.includes('i')) re = new RegExp(sub[3], re.flags + 'i'); } catch (e) { return say('E486: Pattern not found: ' + sub[3], true); }
        let y1 = D.y, y2 = D.y; if (sub[1] === '%') { y1 = 0; y2 = D.lines.length - 1; } else if (sub[1]) { const r = sub[1].split(',').map((x) => +x - 1); y1 = r[0]; y2 = r.length > 1 ? r[1] : r[0]; }
        const rep = sub[4].replace(/\\\//g, '/').replace(/&/g, '$&').replace(/\\(\d)/g, '$$$1'); let n = 0; D.snap();
        for (let y = Math.max(0, y1); y <= Math.min(D.lines.length - 1, y2); y++) { const before = D.lines[y]; const after = before.replace(re, rep); if (after !== before) { n++; D.lines[y] = after; D.y = y; } }
        if (!n) { D.undo.pop(); return say('E486: Pattern not found: ' + sub[3], true); } D.modified = true; D.x = 0; return say(n > 1 ? n + ' substitutions on ' + n + ' lines' : '');
      }
      const m = /^(\w+)(!?)\s*(.*)$/.exec(c); if (!m) return say('E492: Not an editor command: ' + c, true);
      const [, w, bang, arg] = m;
      const doWrite = (to) => { const nameTo = to || file; if (!nameTo) { say('E32: No file name', true); return false; } const r = save(ctx, D, nameTo); if (r.err) { say('E212: Can’t open file for writing: ' + r.err, true); return false; } if (!file) file = nameTo; say('"' + nameTo + '" ' + r.n + 'L, ' + D.text().length + 'B written'); return true; };
      switch (w) {
        case 'w': case 'write': doWrite(arg); return;
        case 'wq': case 'x': case 'xit': case 'exit': if (w !== 'wq' && !D.modified && !arg) { S.end(0); return; } if (doWrite(arg)) S.end(0); return;
        case 'q': case 'quit': if (D.modified && !bang) return say('E37: No write since last change (add ! to override)', true); S.end(0); return;
        case 'qa': case 'qall': if (D.modified && !bang) return say('E37: No write since last change (add ! to override)', true); S.end(0); return;
        case 'e': case 'edit': if (bang || !D.modified) { const f2 = load(ctx, arg || file); if (f2.err) return say(f2.err, true); const N = Doc(f2.text); Object.assign(D, { lines: N.lines, y: 0, x: 0, top: 0, modified: false, undo: [], redo: [] }); if (arg) file = arg; say('"' + file + '" ' + D.lines.length + 'L'); return; } return say('E37: No write since last change (add ! to override)', true);
        case 'set': case 'se': if (/^(nu|number)$/.test(arg)) nu = true; else if (/^(nonu|nonumber)$/.test(arg)) nu = false; else if (arg) say('E518: Unknown option: ' + arg, true); return;
        case 'help': case 'h': say('i type  Esc stop typing  :w save  :q quit  :wq both  :q! quit without saving  u undo  dd delete line  /text search'); return;
      }
      say('E492: Not an editor command: ' + c, true);
    }
    function searchGo(q, back) {
      let re; try { re = new RegExp(q); } catch (e) { re = q; }
      const hit = D.find(re, back); if (!hit) return say('E486: Pattern not found: ' + q, true);
      D.y = hit.y; D.x = hit.x; D.want = dcol(D.line(), D.x); say(hit.wrapped ? (back ? 'search hit TOP, continuing at BOTTOM' : 'search hit BOTTOM, continuing at TOP') : (back ? '?' : '/') + q, hit.wrapped);
    }
    function insertKey(k) {
      const nm = name(k);
      if (nm === 'esc' || nm === '^C' || nm === '^[') { mode = 'normal'; D.lastKind = ''; if (D.x > 0) D.x--; D.want = dcol(D.line(), D.x); return; }
      if (nm === 'enter') { D.snap('ins'); const ind = (/^\s*/.exec(D.line()) || [''])[0]; D.insert('\n' + (D.line().trim() ? ind : '')); return; }
      if (nm === 'bs' || nm === '^H') { D.snap('ins'); D.backspace(); return; }
      if (nm === 'del') { D.snap('ins'); D.del(); return; }
      if (nm === 'tab') { D.snap('ins'); D.insert('\t'); return; }
      if (nm === '^W') { D.snap('ins'); const L = D.line(); let x = D.x; while (x > 0 && /\s/.test(L[x - 1])) x--; while (x > 0 && !/\s/.test(L[x - 1])) x--; D.lines[D.y] = L.slice(0, x) + L.slice(D.x); D.setX(x); D.modified = true; return; }
      if (nm === 'left') { if (D.x > 0) D.setX(D.x - 1); return; } if (nm === 'right') { if (D.x < D.line().length) D.setX(D.x + 1); return; }
      if (nm === 'up') { D.vmove(-1, true); return; } if (nm === 'down') { D.vmove(1, true); return; }
      if (nm === 'home') { D.setX(0); return; } if (nm === 'end') { D.setX(D.line().length); return; }
      if (printable(k)) {
        D.snap('ins');
        if (mode === 'replace') { for (const ch of k) { const L = D.line(); if (ch === '\n' || ch === '\r') { D.insert('\n'); continue; } D.lines[D.y] = L.slice(0, D.x) + ch + L.slice(D.x + 1); D.setX(D.x + 1); D.modified = true; } return; }
        D.insert(k.replace(/\r\n?/g, '\n'));
      }
    }
    function normalKey(k) {
      const nm = name(k); const key = printable(k) ? k : nm;
      if (pend === 'r') { pend = ''; if (printable(k) && D.line().length) { D.snap(); const n = Math.max(1, +count || 1); const L = D.line(); if (D.x + n <= L.length) { D.lines[D.y] = L.slice(0, D.x) + k[0].repeat(n) + L.slice(D.x + n); D.x += n - 1; D.modified = true; } } count = ''; return; }
      if (/^[1-9]$/.test(key) || (key === '0' && count)) { count += key; return; }
      const n = Math.max(1, +count || 1);
      if (pend === 'g') { pend = ''; if (key === 'g') { const m = motion('gg', n); D.y = m.y; D.x = firstNon(D.y); } count = ''; return; }
      if (pend === 'Z') { pend = ''; count = ''; if (key === 'Z') { if (D.modified) { const r = save(ctx, D, file || 'untitled.txt'); if (r.err) return say('E212: ' + r.err, true); } S.end(0); } else if (key === 'Q') S.end(0); return; }
      if (/^[dcy]/.test(pend)) {
        const op = pend[0]; const sub = pend.slice(1);
        if (sub === 'g') { pend = ''; if (key === 'g') operate(op, motion('gg', n)); count = ''; return; }
        if (key === 'g') { pend = op + 'g'; return; }
        pend = ''; const c2 = count; count = '';
        if (key === op) { const m = { y: Math.min(D.lines.length - 1, D.y + n - 1), lines: true }; operate(op, m); return; }
        if (key === 'esc') return;
        let m = (op === 'c' && (key === 'w' || key === 'W')) ? Object.assign(motion('e', n), { word: true }) : motion(key, n);
        if (m && (key === 'w' || key === 'W') && op !== 'c' && m.y > D.y) { m = { y: D.y, x: D.line().length }; } // (dw at a line's last word stops at its end)
        if (!m) return; void c2; operate(op, m); return;
      }
      count = '';
      const m = motion(key, n);
      if (m) { D.y = m.y; if (m.lines && m.keep) D.x = xAt(D.line(), D.want); else if (m.first || (m.lines && !m.keep)) D.x = firstNon(D.y); else D.x = m.x; D.clamp(); if (m.eol) D.want = 1e9; else if (!m.lines) D.want = dcol(D.line(), D.x); return; }
      const rows = Math.max(1, S.rows() - 1);
      switch (key) {
        case 'i': case 'ins': mode = 'insert'; return;
        case 'a': mode = 'insert'; D.x = Math.min(D.line().length, D.x + 1); return;
        case 'I': mode = 'insert'; D.x = (/^\s*/.exec(D.line()) || [''])[0].length; return;
        case 'A': mode = 'insert'; D.x = D.line().length; return;
        case 'o': case 'O': { D.snap(); const ind = (/^\s*/.exec(D.line()) || [''])[0]; const at = key === 'o' ? D.y + 1 : D.y; D.lines.splice(at, 0, ind); D.y = at; D.x = ind.length; mode = 'insert'; D.modified = true; D.lastKind = 'ins'; return; }
        case 'R': mode = 'replace'; return;
        case 'x': case 'del': if (D.line().length) { D.snap(); const L = D.line(); reg = { text: L.slice(D.x, D.x + n), lines: false }; D.lines[D.y] = L.slice(0, D.x) + L.slice(D.x + n); D.modified = true; } return;
        case 'X': if (D.x > 0) { D.snap(); const L = D.line(); const a = Math.max(0, D.x - n); reg = { text: L.slice(a, D.x), lines: false }; D.lines[D.y] = L.slice(0, a) + L.slice(D.x); D.x = a; D.modified = true; } return;
        case 's': D.snap(); { const L = D.line(); D.lines[D.y] = L.slice(0, D.x) + L.slice(D.x + n); } mode = 'insert'; D.modified = true; D.lastKind = 'ins'; return;
        case 'S': operate('c', { y: Math.min(D.lines.length - 1, D.y + n - 1), lines: true }); return;
        case 'D': operate('d', { y: D.y, x: D.line().length }); return;
        case 'C': operate('c', { y: D.y, x: D.line().length }); return;
        case 'Y': operate('y', { y: Math.min(D.lines.length - 1, D.y + n - 1), lines: true }); return;
        case 'd': case 'c': case 'y': pend = key; count = n > 1 ? String(n) : ''; return;
        case 'p': put(false); return; case 'P': put(true); return;
        case 'r': pend = 'r'; count = n > 1 ? String(n) : ''; return;
        case 'g': pend = 'g'; count = n > 1 ? String(n) : ''; return;
        case 'Z': pend = 'Z'; return;
        case 'J': if (D.y < D.lines.length - 1) { D.snap(); for (let i = 0; i < Math.max(1, n - 1) && D.y < D.lines.length - 1; i++) { const a = D.line().replace(/\s+$/, ''), b = D.lines[D.y + 1].replace(/^\s+/, ''); D.lines.splice(D.y, 2, a + (a && b ? ' ' : '') + b); D.x = a.length; } D.modified = true; } return;
        case '~': if (D.line().length) { D.snap(); const L = D.line(); let s = ''; for (let i = D.x; i < Math.min(L.length, D.x + n); i++) s += L[i] === L[i].toUpperCase() ? L[i].toLowerCase() : L[i].toUpperCase(); D.lines[D.y] = L.slice(0, D.x) + s + L.slice(D.x + s.length); D.x = Math.min(L.length - 1, D.x + s.length); D.modified = true; } return;
        case 'u': for (let i = 0; i < n; i++) if (!D.restore(D.undo, D.redo)) { say('Already at oldest change'); break; } return;
        case '^R': for (let i = 0; i < n; i++) if (!D.restore(D.redo, D.undo)) { say('Already at newest change'); break; } return;
        case ':': cmd = { kind: ':', value: '' }; return;
        case '/': case '?': cmd = { kind: key, value: '' }; return;
        case 'n': if (lastFind) searchGo(lastFind.q, lastFind.back); return;
        case 'N': if (lastFind) searchGo(lastFind.q, !lastFind.back); return;
        case '*': { const w = (/\w+/.exec(D.line().slice(D.x)) || [''])[0]; if (w) { lastFind = { q: '\\b' + w + '\\b', back: false }; searchGo(lastFind.q, false); } return; }
        case '^F': case 'pgdn': D.y = Math.min(D.lines.length - 1, D.y + rows * n); D.top = Math.min(Math.max(0, D.lines.length - 1), D.top + rows * n); D.x = firstNon(D.y); return;
        case '^B': case 'pgup': D.y = Math.max(0, D.y - rows * n); D.top = Math.max(0, D.top - rows * n); D.x = firstNon(D.y); return;
        case '^D': D.y = Math.min(D.lines.length - 1, D.y + (rows >> 1)); D.top = Math.min(Math.max(0, D.lines.length - 1), D.top + (rows >> 1)); return;
        case '^U': D.y = Math.max(0, D.y - (rows >> 1)); D.top = Math.max(0, D.top - (rows >> 1)); return;
        case '^G': say('"' + (file || '[No Name]') + '"' + (D.modified ? ' [Modified]' : '') + ' ' + D.lines.length + ' lines --' + Math.round((D.y + 1) / D.lines.length * 100) + '%--'); return;
        case '^L': case 'esc': return;
        case '^C': say('Type  :qa!  and press <Enter> to abandon all changes and exit Vim'); return;
      }
    }
    function cmdKey(k) {
      const nm = name(k);
      if (nm === 'esc' || nm === '^C') { cmd = null; return; }
      if (nm === 'bs') { if (!cmd.value) { cmd = null; return; } cmd.value = cmd.value.slice(0, -1); return; }
      if (nm === 'enter') { const c = cmd; cmd = null; if (c.kind === ':') ex(c.value); else { const q = c.value || (lastFind && lastFind.q); if (q) { lastFind = { q, back: c.kind === '?' }; searchGo(q, c.kind === '?'); } } return; }
      if (printable(k)) cmd.value += k.replace(/[\r\n]/g, '');
    }
    function onKey(k) {
      if (k.length === 2 && k[0] === '\x1b' && printable(k[1]) && !cmd && mode !== 'normal') { insertKey('\x1b'); return onKey(k[1]); } // (Esc then a key, quickly: not Alt)
      if (cmd) return cmdKey(k);
      if (mode === 'insert' || mode === 'replace') return insertKey(k);
      if (msg && !pend) { msg = ''; errMsg = false; }
      normalKey(k);
    }
    function onData(d) { const ks = keys(d); if ((mode === 'insert' || mode === 'replace') && !cmd && ks.length > 1 && !ks.some((k) => k.startsWith('\x1b') || k === '\x7f')) insertKey(ks.join('')); else ks.forEach(onKey); draw(); }
    draw();
    return S.ended;
  }

  /* ================= less ================= */
  async function less(ctx) {
    let file = null, numbers = false, quitIfOne = false;
    for (const a of ctx.args) { if (a === '-N' || a === '--LINE-NUMBERS') numbers = true; else if (a === '-F' || a === '--quit-if-one-screen') quitIfOne = true; else if (/^-[RSXrsi]+$/.test(a) || a === '-+F') continue; else if (a === '--help' || a === '-h') { ctx.print('less [-N] [file]   read a long text a page at a time\n  space/f next page  b previous  j/k a line  d/u half a page  g/G start/end  /text search  n/N next/previous match  q quit'); return 0; } else if (!/^-/.test(a)) file = a; }
    let text;
    if (file) { const p = ctx.resolve(file); const st = ctx.fs.stat(p); if (!st) { ctx.error(file + ': No such file or directory'); return 1; } if (st.type === 'dir') { ctx.error(file + ' is a directory'); return 1; } text = ctx.fs.read(p) || ''; if (/^data:/.test(text)) { ctx.error(file + ' holds binary data'); return 1; } }
    else if (ctx.stdin && !ctx.stdin.isTTY) text = await ctx.stdin.readAll();
    else { ctx.error('Missing filename ("less --help" for help)'); return 1; }
    if (!ctx.isTTY || !ctx.io.raw) { ctx.out(text); return 0; }
    const lines = stripAnsi(text).replace(/\r\n?/g, '\n').split('\n'); if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    if (quitIfOne && lines.length <= (ctx.io.rows ? ctx.io.rows() : 24) - 1) { ctx.out(text); return 0; }
    let top = 0, left = 0, cmd = null, msg = '', pat = null, back = false, count = '';
    const S = screen(ctx, onData, draw);
    const view = () => Math.max(1, S.rows() - 1), maxTop = () => Math.max(0, lines.length - view());
    function mark(s) { if (!pat) return s; try { const re = new RegExp(pat.source, pat.flags.includes('g') ? pat.flags : pat.flags + 'g'); return s.replace(re, (m) => (m ? '\x1b[7m' + m + '\x1b[27m' : m)); } catch (e) { return s; } }
    function draw() {
      const cols = S.cols(), n = view(), g = numbers ? String(lines.length).length + 2 : 0; let o = '\x1b[?25l';
      top = Math.max(0, Math.min(top, maxTop()));
      for (let i = 0; i < n; i++) { const L = lines[top + i]; o += pos(1 + i, 1) + '\x1b[2K'; if (L == null) { o += '\x1b[1m~\x1b[0m'; continue; } if (g) o += '\x1b[33m' + String(top + i + 1).padStart(g - 1) + ' \x1b[0m'; o += mark(cut(expand(L), left, cols - g)); }
      const atEnd = top >= maxTop();
      o += pos(S.rows(), 1) + '\x1b[2K' + (cmd ? cmd.kind + cmd.value : msg ? '\x1b[7m' + msg.slice(0, cols - 1) + '\x1b[27m' : '\x1b[7m' + (atEnd ? '(END)' : top === 0 && file ? file : ':') + '\x1b[27m');
      S.write(o + '\x1b[?25h');
    }
    function find(dir) {
      if (!pat) return; const n = view();
      const start = dir > 0 ? top + 1 : top - 1;
      for (let y = start; y >= 0 && y < lines.length; y += dir) { pat.lastIndex = 0; if (pat.test(lines[y])) { top = Math.min(y, maxTop()); if (y >= top + n) top = y; return; } }
      msg = 'Pattern not found  (press RETURN)';
    }
    function onKey(k) {
      const nm = name(k); const key = printable(k) ? k : nm;
      if (cmd) {
        if (nm === 'esc' || nm === '^C') { cmd = null; return; }
        if (nm === 'bs') { if (!cmd.value) cmd = null; else cmd.value = cmd.value.slice(0, -1); return; }
        if (nm === 'enter') { const c = cmd; cmd = null; if (c.value) { try { pat = new RegExp(c.value, /[A-Z]/.test(c.value) ? '' : 'i'); } catch (e) { msg = 'Invalid pattern  (press RETURN)'; return; } } back = c.kind === '?'; find(back ? -1 : 1); return; }
        if (printable(k)) cmd.value += k.replace(/[\r\n]/g, ''); return;
      }
      if (msg) { msg = ''; if (nm === 'enter') return; }
      if (/^[0-9]$/.test(key)) { count += key; return; }
      const n = +count || 0; count = ''; const page = view();
      switch (key) {
        case 'q': case 'Q': case ':q': S.end(0); return;
        case ' ': case 'f': case 'pgdn': case '^F': case '^V': top += n || page; return;
        case 'b': case 'pgup': case '^B': case 'M-V': top -= n || page; return;
        case 'j': case 'enter': case 'down': case 'e': case '^N': case '^E': case '^J': top += n || 1; return;
        case 'k': case 'y': case 'up': case '^P': case '^Y': case '^K': top -= n || 1; return;
        case 'd': case '^D': top += n || (page >> 1); return;
        case 'u': case '^U': top -= n || (page >> 1); return;
        case 'g': case '<': case 'home': top = n ? n - 1 : 0; return;
        case 'G': case '>': case 'end': top = n ? n - 1 : maxTop(); return;
        case 'right': left += Math.max(1, S.cols() >> 1); return;
        case 'left': left = Math.max(0, left - Math.max(1, S.cols() >> 1)); return;
        case '/': case '?': cmd = { kind: key, value: '' }; return;
        case 'n': find(back ? -1 : 1); return;
        case 'N': find(back ? 1 : -1); return;
        case 'h': case 'H': msg = 'space/f: next page  b: back  j/k: a line  d/u: half a page  g/G: start/end  /text: search  n/N: next/previous  q: quit'; return;
        case '=': case '^G': msg = (file || 'standard input') + ' lines ' + (top + 1) + '-' + Math.min(lines.length, top + page) + '/' + lines.length; return;
      }
    }
    function onData(d) { keys(d).forEach(onKey); draw(); }
    draw();
    return S.ended;
  }

  PatOS.patshEditors = { nano, vi, less, _keys: keys };
})();
