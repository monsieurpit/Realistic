/* patsh 2: PatOS's shell (4.3). The engine only: no DOM, so it also runs under Node for tests (test/unit/patsh.test.js).
   A real-behaving POSIX-style shell, close to bash/zsh for everyday use:
     - words and quotes: '…' (literal), "…" (with $ expansions), \ escapes, # comments
     - expansions, in bash's order: {a,b} and {1..5}, ~, $VAR ${VAR} ${VAR:-x} ${VAR:=x} ${#VAR} $? $# $@ $* $0-$9 $$ $!,
       $(…) and `…`, $((…)), then splitting of unquoted results, then globs (*, ?, [abc], **) against the file system
     - lists: ; & && || | and newlines; ! pipeline; redirects > >> < 2> 2>> 2>&1 >&2 &> <<EOF (here-documents)
     - compound commands: if/elif/else/fi, while, until, for … in, for ((…)), case … esac, { …; }, ( … ), functions
     - builtins: cd pwd echo printf read export unset set local shift source . eval exit return break continue alias
       unalias type which command test [ [[ true false : jobs fg bg wait history
     - exit codes (127 not found, 130 Ctrl+C), set -e and set -x, background jobs with &, Ctrl+C through an AbortSignal
     - pipes are streams: `yes | head -3` ends, because head closes its input and yes gets a broken pipe
   The commands themselves are in js/term/coreutils.js (PatOS.patshCommands). The terminal (js/apps/terminal.js) gives a
   session its io: write(text), readLine(prompt, {secret}), clear(), exit(). Paths are Unix paths: your home is
   /Users/<you> (PatOS's own files), /System is PatOS's system folder, /tmp lives in memory, /bin lists the commands. */
(function (G) {
  'use strict';

  /* ---------------- streams ---------------- */
  class Broken extends Error { constructor() { super('Broken pipe'); this.broken = true; } }
  class Interrupt extends Error { constructor() { super('Interrupted'); this.interrupt = true; } }
  class Flow { constructor(kind, n) { this.flow = kind; this.n = n; } } // break / continue / return / exit
  class Pipe {
    constructor() { this.q = []; this.waiters = []; this.closed = false; this.broken = false; }
    write(s) { if (this.broken) throw new Broken(); s = String(s == null ? '' : s); if (!s) return; this.q.push(s); this.wake(); }
    end() { this.closed = true; this.wake(); }
    wake() { const w = this.waiters.splice(0); w.forEach((f) => f()); }
    async read() { while (!this.q.length) { if (this.closed || this.broken) return null; await new Promise((r) => this.waiters.push(r)); } return this.q.shift(); }
    breakIt() { this.broken = true; this.q = []; this.wake(); }
  }
  // what a command reads from: a pipe, a text (a file or a here-document), nothing, or the terminal (lines you type, until Ctrl+D)
  function reader(src) {
    let buf = '', done = false;
    const next = async () => {
      if (done) return null;
      let c = null;
      if (src == null) c = null;
      else if (typeof src === 'string') { c = src; src = null; }
      else if (src instanceof Pipe) c = await src.read();
      else if (src.tty) c = await src.tty();
      if (c == null) done = true;
      return c;
    };
    const R = {
      isTTY: !!(src && src.tty), pipe: src instanceof Pipe ? src : null,
      async read() { if (buf) { const b = buf; buf = ''; return b; } return next(); },
      async readAll() { let s = buf; buf = ''; for (;;) { const c = await next(); if (c == null) break; s += c; } return s; },
      async readLine() { for (;;) { const i = buf.indexOf('\n'); if (i >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); return l; } const c = await next(); if (c == null) { if (buf) { const l = buf; buf = ''; return l; } return null; } buf += c; } },
      async *lines() { for (;;) { const l = await R.readLine(); if (l == null) return; yield l; } },
      close() { done = true; if (src instanceof Pipe) src.breakIt(); }
    };
    return R;
  }
  const writer = (fn) => ({ write: (s) => fn(String(s == null ? '' : s)) });

  /* ---------------- the lexer ---------------- */
  const OPS = ['2>&1', '2>>', '&&', '||', ';;', '>>', '<<-', '<<', '&>', '>&', '2>', '|', '&', ';', '(', ')', '<', '>'];
  function lex(src) {
    const toks = []; let i = 0; const n = src.length; const heredocs = []; const open = () => { toks.open = true; };
    const readHeredocs = () => {
      while (heredocs.length) {
        const h = heredocs.shift(); const lines = [];
        for (;;) {
          if (i >= n) break;
          let j = src.indexOf('\n', i); if (j < 0) j = n;
          let line = src.slice(i, j); i = j + 1;
          if (h.strip) line = line.replace(/^\t+/, '');
          if (line === h.delim) { h.closed = true; break; }
          lines.push(line);
        }
        if (!h.closed) open();
        h.tok.body = lines.join('\n') + (lines.length ? '\n' : '');
      }
    };
    while (i < n) {
      const c = src[i];
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '\\' && src[i + 1] === '\n') { i += 2; continue; }
      if (c === '\n') { toks.push({ op: '\n' }); i++; if (heredocs.length) readHeredocs(); continue; }
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      // [[ … ]] is one piece: its && || < > belong to the test
      if (src.startsWith('[[', i) && /[\s]/.test(src[i + 2] || ' ')) {
        let j = i + 2, q = null;
        for (; j < n; j++) { const d = src[j]; if (q) { if (d === q) q = null; else if (d === '\\') j++; continue; } if (d === '"' || d === "'") { q = d; continue; } if (src.startsWith(']]', j) && /[\s;&|)]|$/.test(src[j + 2] || '')) break; }
        if (j >= n) open();
        toks.push({ w: src.slice(i, j + 2), dtest: true }); i = j + 2; continue;
      }
      let op = null;
      for (const o of OPS) if (src.startsWith(o, i)) { if (o[0] === '2' && toks.length && !toks[toks.length - 1].op && !/\s/.test(src[i - 1] || ' ')) continue; op = o; break; }
      if (op) {
        toks.push({ op }); i += op.length;
        if (op === '<<' || op === '<<-') {
          while (src[i] === ' ' || src[i] === '\t') i++;
          let j = i; while (j < n && !/[\s;&|<>()]/.test(src[j])) j++;
          const raw = src.slice(i, j); i = j; const quoted = /['"\\]/.test(raw);
          const tok = { w: raw, heredoc: true, quoted, body: '' }; toks.push(tok);
          heredocs.push({ delim: raw.replace(/['"\\]/g, ''), strip: op === '<<-', tok });
        }
        continue;
      }
      // a word: up to an unquoted blank or operator
      let j = i;
      const skipQuoted = (k) => { // k at the opening ' or " or `; returns the index after the closing one
        const q = src[k]; k++;
        while (k < n && src[k] !== q) { if (src[k] === '\\' && q !== "'") k++; else if (q === '"' && src[k] === '$' && src[k + 1] === '(') { k = skipParen(k + 1); continue; } k++; }
        if (k >= n) open();
        return k + 1;
      };
      const skipParen = (k) => { // k at "("; returns the index after the matching ")"
        let depth = 0;
        for (; k < n; k++) { const d = src[k]; if (d === "'" || d === '"' || d === '`') { k = skipQuoted(k) - 1; continue; } if (d === '\\') { k++; continue; } if (d === '(') depth++; else if (d === ')') { depth--; if (!depth) return k + 1; } }
        open(); return n;
      };
      while (j < n) {
        const d = src[j];
        if (d === '\\') { if (j + 1 >= n) open(); j += 2; continue; }
        if (d === "'" || d === '"' || d === '`') { j = skipQuoted(j); continue; }
        if (d === '$' && src[j + 1] === '(') { j = skipParen(j + 1); continue; }
        if (d === '$' && src[j + 1] === '{') { const k = src.indexOf('}', j); j = k < 0 ? n : k + 1; continue; }
        if (/[\s;&|<>()]/.test(d)) { if ((d === '(' ) && j > i && /^[\w-]+=$/.test(src.slice(i, j))) { j = skipParen(j); continue; } break; }
        j++;
      }
      toks.push({ w: src.slice(i, j) }); i = j;
    }
    if (heredocs.length) readHeredocs();
    return toks;
  }

  /* ---------------- the parser ---------------- */
  const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'while', 'until', 'do', 'done', 'for', 'in', 'case', 'esac', '{', '}', '!', 'function']);
  const STOP = new Set(['then', 'elif', 'else', 'fi', 'do', 'done', 'esac', '}']);
  class SyntaxErr extends Error { constructor(m, eof) { super(m); this.eof = !!eof; } } // (eof: the text just isn't finished yet, like an open "do")
  function parse(src) {
    const t = lex(src); let p = 0;
    const peek = () => t[p], next = () => t[p++];
    const isOp = (o) => t[p] && t[p].op === o;
    const isWord = (w) => t[p] && t[p].w === w && !t[p].heredoc;
    const skipNL = () => { while (t[p] && (t[p].op === '\n')) p++; };
    const expectWord = (w) => { skipNL(); if (!isWord(w)) throw new SyntaxErr("syntax error: expected '" + w + "'" + (t[p] ? " near '" + (t[p].w || t[p].op) + "'" : ' at the end'), !t[p]); p++; };
    function list(stops) {
      const items = []; skipNL();
      while (p < t.length) {
        const k = peek(); if (k.w && stops && stops.has(k.w)) break; if (k.op === ')' || k.op === ';;') break;
        const node = andor(); let bg = false;
        if (isOp('&')) { bg = true; p++; } else if (isOp(';') || isOp('\n')) p++;
        items.push({ node, bg }); skipNL();
      }
      return { type: 'list', items };
    }
    function andor() {
      let left = pipeline();
      while (isOp('&&') || isOp('||')) { const op = next().op; skipNL(); left = { type: 'andor', op, left, right: pipeline() }; }
      return left;
    }
    function pipeline() {
      let neg = false; if (isWord('!')) { neg = true; p++; }
      const cmds = [command()];
      while (isOp('|')) { p++; skipNL(); cmds.push(command()); }
      return { type: 'pipeline', neg, cmds };
    }
    function redirs(node) {
      node.redirs = node.redirs || [];
      for (;;) {
        const k = peek(); if (!k || !k.op || !['>', '>>', '<', '2>', '2>>', '2>&1', '>&', '&>', '<<', '<<-'].includes(k.op)) break;
        p++;
        if (k.op === '2>&1') { node.redirs.push({ op: '2>&1' }); continue; }
        if (k.op === '>&') { const w = next(); node.redirs.push({ op: '>&', target: w && w.w }); continue; }
        if (k.op === '<<' || k.op === '<<-') { const w = next(); node.redirs.push({ op: '<<', body: w.body, quoted: w.quoted }); continue; }
        const w = next(); if (!w || !w.w) throw new SyntaxErr("syntax error near '" + k.op + "'", !w);
        node.redirs.push({ op: k.op, target: w.w });
      }
      return node;
    }
    function command() {
      skipNL(); const k = peek(); if (!k) throw new SyntaxErr('syntax error: unexpected end', true);
      if (k.op === '(') {
        p++;
        if (isOp('(')) { // (( arithmetic ))
          p++; let depth = 0, expr = '';
          while (p < t.length) { const x = next(); if (x.op === ')' && !depth) { if (isOp(')')) p++; break; } if (x.op === '(') depth++; if (x.op === ')') depth--; expr += (x.w || x.op) + ' '; }
          return redirs({ type: 'arith', expr });
        }
        const body = list(); if (!isOp(')')) throw new SyntaxErr("syntax error: expected ')'", p >= t.length); p++; return redirs({ type: 'subshell', body });
      }
      if (k.op) throw new SyntaxErr("syntax error near unexpected token '" + (k.op === '\n' ? 'newline' : k.op) + "'");
      const w = k.w;
      if (!k.dtest && !k.heredoc) {
        if (w === '{') { p++; const body = list(new Set(['}'])); expectWord('}'); return redirs({ type: 'group', body }); }
        if (w === 'if') {
          p++; const clauses = []; let cond = list(new Set(['then'])); expectWord('then'); let body = list(new Set(['elif', 'else', 'fi'])); clauses.push({ cond, body });
          let other = null;
          for (;;) { skipNL(); if (isWord('elif')) { p++; cond = list(new Set(['then'])); expectWord('then'); body = list(new Set(['elif', 'else', 'fi'])); clauses.push({ cond, body }); } else if (isWord('else')) { p++; other = list(new Set(['fi'])); } else break; }
          expectWord('fi'); return redirs({ type: 'if', clauses, other });
        }
        if (w === 'while' || w === 'until') { p++; const cond = list(new Set(['do'])); expectWord('do'); const body = list(new Set(['done'])); expectWord('done'); return redirs({ type: 'while', until: w === 'until', cond, body }); }
        if (w === 'for') {
          p++;
          if (isOp('(')) { p++; if (isOp('(')) p++; let expr = ''; while (p < t.length && !(isOp(')'))) { const x = next(); expr += (x.w || x.op) + ' '; } p++; if (isOp(')')) p++; if (isOp(';') || isOp('\n')) p++; expectWord('do'); const body = list(new Set(['done'])); expectWord('done'); return redirs({ type: 'cfor', parts: expr.split(';').map((s) => s.trim()), body }); }
          const name = next().w; let words = null; skipNL();
          if (isWord('in')) { p++; words = []; while (peek() && peek().w && !(peek().w === 'do')) words.push(next().w); }
          if (isOp(';') || isOp('\n')) p++; expectWord('do'); const body = list(new Set(['done'])); expectWord('done');
          return redirs({ type: 'for', name, words, body });
        }
        if (w === 'case') {
          p++; const word = next().w; skipNL(); expectWord('in'); const arms = []; skipNL();
          while (p < t.length && !isWord('esac')) {
            if (isOp('(')) p++;
            const pats = []; for (;;) { const x = next(); if (!x) break; if (x.op === ')') break; if (x.op === '|') continue; pats.push(x.w); }
            const body = list(new Set(['esac'])); if (isOp(';;')) p++; skipNL(); arms.push({ pats, body });
          }
          expectWord('esac'); return redirs({ type: 'case', word, arms });
        }
        if (w === 'function') { p++; const name = next().w; if (isOp('(')) { p++; p++; } skipNL(); const body = command(); return { type: 'func', name, body }; }
        if (t[p + 1] && t[p + 1].op === '(' && t[p + 2] && t[p + 2].op === ')' && /^[\w.:-]+$/.test(w)) { p += 3; skipNL(); const body = command(); return { type: 'func', name: w, body }; }
        if (STOP.has(w)) throw new SyntaxErr("syntax error near unexpected token '" + w + "'");
      }
      // a simple command: assignments, words and redirections in any order
      const node = { type: 'simple', assigns: [], words: [], redirs: [] };
      for (;;) {
        const x = peek(); if (!x) break;
        if (x.op) { if (['>', '>>', '<', '2>', '2>>', '2>&1', '>&', '&>', '<<', '<<-'].includes(x.op)) { redirs(node); continue; } break; }
        if (!node.words.length && /^[A-Za-z_]\w*(\[[^\]]*\])?\+?=/.test(x.w) && !x.dtest) { node.assigns.push(next().w); continue; }
        node.words.push(next());
      }
      if (!node.words.length && !node.assigns.length && !node.redirs.length) throw new SyntaxErr('syntax error');
      return node;
    }
    const prog = list(); if (p < t.length) { const k = t[p]; throw new SyntaxErr("syntax error near unexpected token '" + (k.w || (k.op === '\n' ? 'newline' : k.op)) + "'"); }
    return prog;
  }

  /* ---------------- glob patterns ---------------- */
  function globRe(pat, { full = true, slash = false } = {}) {
    const any = slash ? '.' : '[^/]';
    let re = '', i = 0;
    while (i < pat.length) {
      const c = pat[i];
      if (c === '\\') { re += '\\' + (pat[i + 1] || ''); i += 2; continue; }
      if (c === '*') { re += any + '*'; i++; continue; }
      if (c === '?') { re += any; i++; continue; }
      if (c === '[') { const j = pat.indexOf(']', i + 2); if (j > 0) { let cls = pat.slice(i + 1, j).replace(/\\/g, '\\\\'); if (cls[0] === '!') cls = '^' + cls.slice(1); re += '[' + cls + ']'; i = j + 1; continue; } }
      re += c.replace(/[.+^${}()|\\[\]]/g, '\\$&'); i++;
    }
    return new RegExp((full ? '^' : '') + re + (full ? '$' : ''), '');
  }
  const hasGlob = (s) => /[*?]|\[[^\]]+\]/.test(s);

  /* ---------------- brace expansion ---------------- */
  function braces(word) {
    // find the first unquoted {…} with a top-level comma or a .. range
    let q = null, depth = 0, start = -1;
    for (let i = 0; i < word.length; i++) {
      const c = word[i];
      if (q) { if (c === q) q = null; else if (c === '\\' && q === '"') i++; continue; }
      if (c === '\\') { i++; continue; }
      if (c === "'" || c === '"') { q = c; continue; }
      if (c === '$' && word[i + 1] === '{') { const k = word.indexOf('}', i); if (k > 0) { i = k; continue; } }
      if (c === '{') { if (!depth) start = i; depth++; }
      else if (c === '}' && depth) {
        depth--;
        if (!depth) {
          const inner = word.slice(start + 1, i), pre = word.slice(0, start), post = word.slice(i + 1);
          const range = /^(-?\d+|[a-zA-Z])\.\.(-?\d+|[a-zA-Z])(?:\.\.(\d+))?$/.exec(inner);
          let parts = null;
          if (range) {
            const num = /\d/.test(range[1]); const a = num ? +range[1] : range[1].charCodeAt(0), b = num ? +range[2] : range[2].charCodeAt(0), st = Math.max(1, +range[3] || 1);
            parts = []; const pad = num && (/^-?0\d/.test(range[1]) || /^-?0\d/.test(range[2])) ? Math.max(range[1].length, range[2].length) : 0;
            for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? st : -st) { parts.push(num ? (pad ? String(v).padStart(pad, '0') : String(v)) : String.fromCharCode(v)); if (parts.length > 10000) break; }
          } else {
            const items = []; let d2 = 0, cur = '', q2 = null;
            for (let k = 0; k < inner.length; k++) { const e = inner[k]; if (q2) { if (e === q2) q2 = null; cur += e; continue; } if (e === "'" || e === '"') { q2 = e; cur += e; continue; } if (e === '{') d2++; if (e === '}') d2--; if (e === ',' && !d2) { items.push(cur); cur = ''; } else cur += e; }
            items.push(cur); if (items.length > 1) parts = items;
          }
          if (parts) return [].concat(...parts.map((x) => braces(pre + x + post)));
          start = -1;
        }
      }
    }
    return [word];
  }

  /* ---------------- a session ---------------- */
  function createSession(opts) {
    const fs = opts.fs, io = opts.io;
    const COMMANDS = opts.commands || G.patshCommands || {};
    const S = {
      home: opts.home || '/', user: opts.user || 'user', host: opts.host || 'patos', cwd: opts.cwd || opts.home || '/', oldpwd: null,
      vars: Object.assign({}, opts.env || {}), exported: new Set(Object.keys(opts.env || {})), aliases: Object.assign({}, opts.aliases || {}), funcs: {},
      positional: [], status: 0, opts: { e: false, x: false }, jobs: [], jobN: 0, lastBg: 0, history: opts.history || [], fs, io, commands: COMMANDS, os: opts.os || {},
      controller: null, locals: [], scriptName: 'patsh', onCwd: opts.onCwd || (() => {}), onExit: opts.onExit || (() => {}), onSave: opts.onSave || (() => {})
    };
    S.vars.HOME = S.vars.HOME || S.home; S.vars.USER = S.vars.USER || S.user; S.vars.PWD = S.cwd; S.vars.SHELL = S.vars.SHELL || '/bin/patsh';
    S.vars.PATH = S.vars.PATH || '/usr/local/bin:/usr/bin:/bin'; S.vars.IFS = S.vars.IFS == null ? ' \t\n' : S.vars.IFS;
    S.resolve = (p) => fs.norm(!p ? S.cwd : p === '~' ? S.home : p.startsWith('~/') ? S.home + p.slice(1) : p.startsWith('/') ? p : S.cwd + '/' + p);
    S.display = (p) => (p === S.home ? '~' : p.startsWith(S.home + '/') ? '~' + p.slice(S.home.length) : p);
    const signal = () => (S.controller ? S.controller.signal : null);
    S.check = () => { const s = signal(); if (s && s.aborted) throw new Interrupt(); };

    /* ---------- expansion ---------- */
    async function param(name, ctx) {
      if (name === '?') return String(S.status);
      if (name === '#') return String(S.positional.length);
      if (name === '$') return String(opts.pid || 4242);
      if (name === '!') return String(S.lastBg || '');
      if (name === '0') return S.scriptName;
      if (name === '@' || name === '*') return S.positional.join(' ');
      if (/^\d+$/.test(name)) return S.positional[+name - 1] == null ? '' : S.positional[+name - 1];
      if (name === 'RANDOM') return String(Math.floor(Math.random() * 32768));
      if (name === 'PWD') return S.cwd;
      if (name === 'OLDPWD') return S.oldpwd || '';
      const v = S.vars[name]; return v == null ? '' : String(v);
    }
    async function braceParam(expr, ctx) {
      if (expr[0] === '#' && expr.length > 1) return String((await param(expr.slice(1), ctx)).length);
      const m = /^([A-Za-z_]\w*|\d+|[?#@*$!])(?:(:?[-=+?])(.*)|(##?|%%?)(.*)|\/(\/?)([^/]*)(?:\/(.*))?|:(\d+)(?::(\d+))?)?$/s.exec(expr);
      if (!m) throw new Error('${' + expr + '}: bad substitution');
      const name = m[1]; const isSet = name in S.vars || /^[?#@*$!]$|^\d+$/.test(name) && (await param(name, ctx)) !== '';
      let v = await param(name, ctx);
      if (m[2]) {
        const colon = m[2][0] === ':', op = m[2].slice(-1), empty = colon ? !v : !isSet;
        const word = async () => (await expandWord(m[3] || '', ctx, { noSplit: true, noGlob: true })).join(' ');
        if (op === '-') return empty ? await word() : v;
        if (op === '=') { if (empty) { v = await word(); S.vars[name] = v; } return v; }
        if (op === '+') return empty ? '' : await word();
        if (op === '?') { if (empty) throw new Error(name + ': ' + ((await word()) || 'parameter null or not set')); return v; }
      }
      if (m[4]) { const pat = (await expandWord(m[5] || '', ctx, { noSplit: true, noGlob: true })).join(' '); const longest = m[4].length === 2;
        const pre = globRe(pat, { slash: true }); if (m[4][0] === '#') { let best = null; for (let i = 0; i <= v.length; i++) if (pre.test(v.slice(0, i))) { best = i; if (!longest) break; } return best == null ? v : v.slice(best); }
        let best = null; for (let i = v.length; i >= 0; i--) if (pre.test(v.slice(i))) { best = i; if (!longest) break; } return best == null ? v : v.slice(0, best); }
      if (m[7] != null) { const re = globRe(m[7], { full: false, slash: true }); const rep = m[8] == null ? '' : m[8]; return m[6] ? v.replace(new RegExp(re.source, 'g'), rep) : v.replace(re, rep); }
      if (m[9] != null) { const off = +m[9]; return m[10] != null ? v.substr(off, +m[10]) : v.slice(off); }
      return v;
    }
    async function cmdSubst(src, ctx) {
      let out = '';
      const sub = Object.assign({}, ctx, { stdout: writer((s) => { out += s; }) });
      await runSource(src, sub, { subshell: true });
      return out.replace(/\n+$/, '');
    }
    function arith(expr) {
      expr = String(expr).trim(); if (!expr) return 0;
      // assignments and ++/--
      let m = /^([A-Za-z_]\w*)\s*(\+\+|--)$/.exec(expr) || /^(\+\+|--)\s*([A-Za-z_]\w*)$/.exec(expr);
      if (m) { const name = m[1].startsWith('+') || m[1].startsWith('-') ? m[2] : m[1]; const op = m[1].startsWith('+') || m[1].startsWith('-') ? m[1] : m[2]; const old = +S.vars[name] || 0; S.vars[name] = String(old + (op === '++' ? 1 : -1)); return m[1] === op ? old + (op === '++' ? 1 : -1) : old; }
      m = /^([A-Za-z_]\w*)\s*([+\-*/%]?)=(?!=)\s*(.+)$/.exec(expr);
      if (m) { const val = arith(m[3]); const old = +S.vars[m[1]] || 0; const r = !m[2] ? val : m[2] === '+' ? old + val : m[2] === '-' ? old - val : m[2] === '*' ? old * val : m[2] === '/' ? Math.trunc(old / val) : old % val; S.vars[m[1]] = String(r); return r; }
      if (expr.includes(',')) { let r = 0; expr.split(',').forEach((e) => { r = arith(e); }); return r; }
      const js = expr.replace(/\$?\b([A-Za-z_]\w*)\b/g, (x, n) => String(+S.vars[n] || 0)).replace(/\$(\d+)/g, (x, n) => String(+S.positional[+n - 1] || 0));
      if (!/^[\d\s+\-*/%()<>=!&|?:~^.]*$/.test(js)) throw new Error('arithmetic: syntax error: ' + expr);
      const v = Function('"use strict";return (' + js.replace(/(\d+)\s*\/\s*(\d+)/g, 'Math.trunc($1/$2)') + ')')();
      return typeof v === 'boolean' ? (v ? 1 : 0) : Math.trunc(Number(v) || 0);
    }
    S.arith = arith;
    // expands one word into fields (strings)
    async function expandWord(raw, ctx, o = {}) {
      const words = o.noBrace ? [raw] : braces(raw); const out = [];
      for (const w of words) {
        // fields as arrays of [char, quoted] so globbing knows what was quoted
        const fields = [[]]; let cur = fields[0]; let quotedAny = false;
        const pushLit = (s, quoted) => { for (const ch of s) cur.push([ch, quoted]); if (quoted) quotedAny = true; };
        const pushExp = (s, quoted) => {
          if (quoted || o.noSplit) { pushLit(s, true); return; }
          const ifs = S.vars.IFS == null ? ' \t\n' : S.vars.IFS; if (!ifs) { pushLit(s, false); return; }
          const parts = s.split(new RegExp('[' + ifs.replace(/[\]\\^-]/g, '\\$&') + ']+'));
          parts.forEach((pt, i) => { if (i > 0) { cur = []; fields.push(cur); } for (const ch of pt) cur.push([ch, false]); });
        };
        let i = 0;
        if (w[0] === '~' && !o.noTilde) { const m = /^~([^/]*)/.exec(w); if (!m[1]) { pushLit(S.home, true); i = 1; } }
        const dollar = async (k, quoted) => { // k at "$"; returns the new index
          const nx = w[k + 1];
          if (nx === '(' && w[k + 2] === '(') { let d = 0, j = k + 1; for (; j < w.length; j++) { if (w[j] === '(') d++; else if (w[j] === ')') { d--; if (!d) break; } } const inner = w.slice(k + 3, j - 1); const ex = (await expandWord(inner, ctx, { noSplit: true, noGlob: true, noTilde: true })).join(' '); pushExp(String(arith(ex)), quoted); return j + 1; }
          if (nx === '(') { let d = 0, j = k + 1, q = null; for (; j < w.length; j++) { const c = w[j]; if (q) { if (c === q) q = null; else if (c === '\\') j++; continue; } if (c === "'" || c === '"') { q = c; continue; } if (c === '(') d++; else if (c === ')') { d--; if (!d) break; } } pushExp(await cmdSubst(w.slice(k + 2, j), ctx), quoted); return j + 1; }
          if (nx === '{') { const j = w.indexOf('}', k); pushExp(await braceParam(w.slice(k + 2, j), ctx), quoted); return j + 1; }
          if (nx === '@' && quoted) { // "$@": one field per argument
            S.positional.forEach((a, n) => { if (n > 0) { cur = []; fields.push(cur); } pushLit(a, true); }); quotedAny = true; return k + 2;
          }
          const m = /^(?:[A-Za-z_]\w*|[?#$!@*0-9])/.exec(w.slice(k + 1));
          if (!m) { pushLit('$', quoted); return k + 1; }
          pushExp(await param(m[0], ctx), quoted); return k + 1 + m[0].length;
        };
        while (i < w.length) {
          const c = w[i];
          if (c === "'") { const j = w.indexOf("'", i + 1); pushLit(w.slice(i + 1, j < 0 ? w.length : j), true); quotedAny = true; i = j < 0 ? w.length : j + 1; continue; }
          if (c === '"') {
            i++; quotedAny = true;
            while (i < w.length && w[i] !== '"') {
              if (w[i] === '\\' && '$`"\\\n'.includes(w[i + 1])) { pushLit(w[i + 1], true); i += 2; continue; }
              if (w[i] === '$') { i = await dollar(i, true); continue; }
              if (w[i] === '`') { const j = w.indexOf('`', i + 1); pushLit(await cmdSubst(w.slice(i + 1, j), ctx), true); i = j + 1; continue; }
              pushLit(w[i], true); i++;
            }
            i++; continue;
          }
          if (c === '\\') { pushLit(w[i + 1] || '', true); i += 2; continue; }
          if (c === '$') { i = await dollar(i, false); continue; }
          if (c === '`') { const j = w.indexOf('`', i + 1); pushExp(await cmdSubst(w.slice(i + 1, j < 0 ? w.length : j), ctx), false); i = j < 0 ? w.length : j + 1; continue; }
          pushLit(c, false); i++;
        }
        for (const f of fields) {
          const s = f.map((x) => x[0]).join('');
          if (!f.length && !quotedAny) continue; // an empty unquoted expansion disappears
          const pattern = f.map(([ch, q]) => (q && /[*?[\]\\]/.test(ch) ? '\\' + ch : ch)).join('');
          if (!o.noGlob && f.some(([ch, q]) => !q && /[*?[]/.test(ch)) && hasGlob(pattern)) { const m = glob(pattern); if (m.length) { out.push(...m); continue; } }
          out.push(s);
        }
      }
      return out;
    }
    S.expandWord = expandWord;
    // globbing against the file system (relative patterns give relative names, like bash)
    function glob(pattern) {
      const abs = pattern.startsWith('/'); const parts = pattern.split('/').filter((x, i) => x || i === 0);
      let bases = [abs ? '' : null];
      for (let pi = abs ? 1 : 0; pi < parts.length; pi++) {
        const seg = parts[pi]; const nextB = [];
        for (const b of bases) {
          const dirUnix = b == null ? S.cwd : b === '' ? '/' : S.resolve(b);
          if (seg === '**') { // any depth (zsh/bash globstar)
            const walk = (rel, dirAbs, depth) => { nextB.push(rel); if (depth > 12) return; (fs.list(dirAbs) || []).forEach((e) => { if (e.type === 'dir' && !e.name.startsWith('.')) walk((rel == null ? '' : rel === '' ? '/' : rel + '/') + e.name, fs.norm(dirAbs + '/' + e.name), depth + 1); }); };
            walk(b, dirUnix, 0); continue;
          }
          if (!hasGlob(seg)) { const cand = b == null ? seg : (b === '' ? '/' : b + '/') + seg; if (fs.stat(S.resolve(cand))) nextB.push(cand); continue; }
          const re = globRe(seg);
          (fs.list(dirUnix) || []).forEach((e) => { if (e.name.startsWith('.') && !seg.startsWith('.')) return; if (re.test(e.name)) nextB.push(b == null ? e.name : (b === '' ? '/' : b + '/') + e.name); });
        }
        bases = nextB;
      }
      return bases.filter((x) => x != null && x !== '').map((x) => (x.startsWith('//') ? x.slice(1) : x)).sort();
    }
    S.glob = glob;

    /* ---------- redirections ---------- */
    async function applyRedirs(redirs, ctx) {
      const finals = []; let c = ctx;
      for (const r of redirs || []) {
        if (r.op === '2>&1') { c = Object.assign({}, c, { stderr: c.stdout }); continue; }
        if (r.op === '>&') { const tg = r.target; if (tg === '2') c = Object.assign({}, c, { stdout: c.stderr }); else if (tg === '1') c = Object.assign({}, c, { stderr: c.stdout }); else { const f = (await expandWord(tg, ctx, { noSplit: true }))[0]; const w = fileWriter(f, false); finals.push(w); c = Object.assign({}, c, { stdout: w, stderr: w }); } continue; }
        if (r.op === '<<') { const body = r.quoted ? r.body : (await expandWord('"' + r.body.replace(/["]/g, '\\"') + '"', ctx, { noSplit: true, noGlob: true, noBrace: true }))[0]; c = Object.assign({}, c, { stdin: reader(body) }); continue; }
        const target = (await expandWord(r.target, ctx, { noSplit: true }))[0];
        if (target == null) throw new Error('ambiguous redirect');
        if (r.op === '<') { const p = S.resolve(target); const d = fs.read(p); if (d == null) throw new Error(target + ': No such file or directory'); c = Object.assign({}, c, { stdin: reader(d) }); continue; }
        const append = r.op === '>>' || r.op === '2>>';
        const w = fileWriter(target, append); finals.push(w);
        if (r.op === '>' || r.op === '>>') c = Object.assign({}, c, { stdout: w });
        else if (r.op === '2>' || r.op === '2>>') c = Object.assign({}, c, { stderr: w });
        else if (r.op === '&>') c = Object.assign({}, c, { stdout: w, stderr: w });
      }
      return { ctx: c, close: () => finals.forEach((f) => f.close()) };
    }
    function fileWriter(target, append) {
      const p = S.resolve(target);
      if (p === '/dev/null') return { write() {}, close() {} };
      if (p === '/dev/stdout') return { write: (s) => io.write(s), close() {} };
      if (p === '/dev/stderr') return { write: (s) => io.writeErr(s), close() {} };
      if (fs.isDir(p)) throw new Error(target + ': Is a directory');
      let buf = '';
      if (!append) fs.write(p, ''); // (truncated at once, like a real shell)
      return { write: (s) => { buf += s; }, close: () => { fs.write(p, (append ? (fs.read(p) || '') : '') + buf); } };
    }

    /* ---------- execution ---------- */
    async function execList(node, ctx) {
      let st = 0;
      for (const it of node.items) {
        S.check();
        if (it.bg) { startJob(it.node, ctx); st = 0; continue; }
        st = await execNode(it.node, ctx);
        if (S.opts.e && st !== 0 && !ctx.inCond && it.node.type !== 'andor') throw new Flow('exit', st);
      }
      return st;
    }
    function startJob(node, ctx) {
      const id = ++S.jobN; const ctrl = new AbortController(); const pid = 5000 + id * 7;
      const job = { id, pid, text: node.text || '', ctrl, done: false, status: 0 };
      const prev = S.controller; S.controller = ctrl;
      job.promise = execNode(node, Object.assign({}, ctx, { stdin: reader(null), bg: true })).then((s) => s, (e) => (e && e.interrupt ? 130 : 1)).then((s) => { job.done = true; job.status = s; });
      S.controller = prev; S.jobs.push(job); S.lastBg = pid;
      ctx.stderr.write('[' + id + '] ' + pid + '\n');
      return job;
    }
    S.reapJobs = () => { const done = S.jobs.filter((j) => j.done); S.jobs = S.jobs.filter((j) => !j.done); return done; };
    async function execNode(node, ctx) {
      S.check();
      switch (node.type) {
        case 'list': return execList(node, ctx);
        case 'andor': {
          let st = await execNode(node.left, Object.assign({}, ctx, { inCond: true }));
          if ((node.op === '&&' && st === 0) || (node.op === '||' && st !== 0)) st = await execNode(node.right, ctx);
          return (S.status = st);
        }
        case 'pipeline': return (S.status = await execPipeline(node, ctx));
        default: return (S.status = await execCommand(node, ctx));
      }
    }
    async function execPipeline(node, ctx) {
      let st;
      if (node.cmds.length === 1) st = await execCommand(node.cmds[0], ctx);
      else {
        const pipes = node.cmds.slice(1).map(() => new Pipe());
        const runs = node.cmds.map((cmd, i) => {
          const c = Object.assign({}, ctx, { stdin: i === 0 ? ctx.stdin : reader(pipes[i - 1]), stdout: i === node.cmds.length - 1 ? ctx.stdout : pipes[i] });
          return execCommand(cmd, c).catch((e) => { if (e && e.broken) return 141; throw e; }).finally(() => { if (i < pipes.length) pipes[i].end(); if (i > 0) pipes[i - 1].breakIt(); });
        });
        const res = await Promise.all(runs); st = res[res.length - 1];
      }
      return node.neg ? (st === 0 ? 1 : 0) : st;
    }
    async function execCommand(node, ctx) {
      switch (node.type) {
        case 'simple': return execSimple(node, ctx);
        case 'group': { const r = await applyRedirs(node.redirs, ctx); try { return await execList(node.body, r.ctx); } finally { r.close(); } }
        case 'subshell': {
          const r = await applyRedirs(node.redirs, ctx);
          const save = { cwd: S.cwd, vars: Object.assign({}, S.vars), funcs: Object.assign({}, S.funcs), aliases: Object.assign({}, S.aliases), positional: S.positional.slice() };
          try { return await execList(node.body, r.ctx); } catch (e) { if (e instanceof Flow && e.flow === 'exit') return e.n; throw e; }
          finally { Object.assign(S, save); r.close(); }
        }
        case 'arith': { try { return arith((await expandWord(node.expr, ctx, { noSplit: true, noGlob: true, noTilde: true })).join(' ')) ? 0 : 1; } catch (e) { ctx.stderr.write('patsh: ' + e.message + '\n'); return 1; } }
        case 'func': S.funcs[node.name] = node.body; return 0;
        case 'if': {
          const r = await applyRedirs(node.redirs, ctx);
          try {
            for (const cl of node.clauses) { if ((await execList(cl.cond, Object.assign({}, r.ctx, { inCond: true }))) === 0) return await execList(cl.body, r.ctx); }
            return node.other ? await execList(node.other, r.ctx) : 0;
          } finally { r.close(); }
        }
        case 'while': {
          const r = await applyRedirs(node.redirs, ctx); let st = 0;
          try {
            for (let guard = 0; ; guard++) {
              S.check(); if (guard % 200 === 199) await new Promise((res) => setTimeout(res, 0));
              const c = await execList(node.cond, Object.assign({}, r.ctx, { inCond: true }));
              if (node.until ? c === 0 : c !== 0) break;
              try { st = await execList(node.body, r.ctx); } catch (e) { if (e instanceof Flow && e.flow === 'break') { if (e.n > 1) throw new Flow('break', e.n - 1); break; } if (e instanceof Flow && e.flow === 'continue') { if (e.n > 1) throw new Flow('continue', e.n - 1); continue; } throw e; }
            }
          } finally { r.close(); }
          return st;
        }
        case 'for': case 'cfor': {
          const r = await applyRedirs(node.redirs, ctx); let st = 0;
          const body = async () => { try { st = await execList(node.body, r.ctx); return true; } catch (e) { if (e instanceof Flow && e.flow === 'break') { if (e.n > 1) throw new Flow('break', e.n - 1); return false; } if (e instanceof Flow && e.flow === 'continue') { if (e.n > 1) throw new Flow('continue', e.n - 1); return true; } throw e; } };
          try {
            if (node.type === 'cfor') {
              const [init, cond, step] = node.parts; if (init) arith(init);
              for (let guard = 0; ; guard++) { S.check(); if (guard % 200 === 199) await new Promise((res) => setTimeout(res, 0)); if (cond && !arith(cond)) break; if (!(await body())) break; if (step) arith(step); }
            } else {
              let items = [];
              if (node.words == null) items = S.positional.slice(); else for (const w of node.words) items.push(...(await expandWord(w, r.ctx)));
              for (const it of items) { S.check(); S.vars[node.name] = it; if (!(await body())) break; }
            }
          } finally { r.close(); }
          return st;
        }
        case 'case': {
          const r = await applyRedirs(node.redirs, ctx);
          try {
            const word = (await expandWord(node.word, r.ctx, { noSplit: true, noGlob: true }))[0] || '';
            for (const arm of node.arms) for (const pt of arm.pats) { const pat = (await expandWord(pt, r.ctx, { noSplit: true, noGlob: true }))[0] || ''; if (globRe(pat, { slash: true }).test(word)) return await execList(arm.body, r.ctx); }
            return 0;
          } finally { r.close(); }
        }
      }
      return 0;
    }
    async function execSimple(node, ctx) {
      // assignments
      const assigns = [];
      for (const a of node.assigns) { const m = /^([A-Za-z_]\w*)(\+?)=(.*)$/s.exec(a); const v = m[3].startsWith('(') && m[3].endsWith(')') ? (await expandWord(m[3].slice(1, -1).trim() || "''", ctx)).join(' ') : (await expandWord(m[3], ctx, { noSplit: true, noGlob: true })).join(''); assigns.push([m[1], m[2] ? (S.vars[m[1]] || '') + v : v]); }
      // words, with aliases on the first one
      let words = node.words;
      if (words.length && S.aliases[words[0].w] && !words[0].noAlias) {
        const body = S.aliases[words[0].w]; const sub = lex(body).filter((x) => x.w).map((x) => ({ w: x.w, noAlias: x.w === words[0].w }));
        words = sub.concat(words.slice(1));
      }
      if (words.length && words[0].dtest) { const r0 = await applyRedirs(node.redirs, ctx); try { return await doubleTest(words[0].w, r0.ctx); } finally { r0.close(); } }
      const argv = [];
      for (const w of words) { if (w.dtest) { argv.push(w.w); continue; } argv.push(...(await expandWord(w.w, ctx))); }
      if (!argv.length) {
        assigns.forEach(([k, v]) => { S.vars[k] = v; }); if (assigns.length) S.onSave();
        if (node.redirs.length) { const r = await applyRedirs(node.redirs, ctx); r.close(); }
        return S.status === undefined ? 0 : 0;
      }
      if (S.opts.x) ctx.stderr.write('+ ' + argv.map((a) => (/\s/.test(a) ? "'" + a + "'" : a)).join(' ') + '\n');
      let r;
      try { r = await applyRedirs(node.redirs, ctx); } catch (e) { ctx.stderr.write('patsh: ' + e.message + '\n'); return 1; }
      const saved = assigns.map(([k]) => [k, S.vars[k]]); assigns.forEach(([k, v]) => { S.vars[k] = v; });
      try { return await invoke(argv, r.ctx); }
      catch (e) {
        if (e instanceof Flow || (e && e.interrupt)) throw e;
        if (e && e.broken) return 141;
        r.ctx.stderr.write(argv[0] + ': ' + (e && e.message || e) + '\n'); return 1;
      } finally { r.close(); saved.forEach(([k, v]) => { if (v == null) delete S.vars[k]; else S.vars[k] = v; }); }
    }
    async function invoke(argv, ctx) {
      const name = argv[0], args = argv.slice(1);
      if (S.funcs[name]) {
        const savePos = S.positional; S.positional = args; S.locals.push({});
        try { return await execCommand(S.funcs[name], ctx); } catch (e) { if (e instanceof Flow && e.flow === 'return') return e.n; throw e; }
        finally { S.positional = savePos; const loc = S.locals.pop(); Object.keys(loc).forEach((k) => { if (loc[k] === undefined) delete S.vars[k]; else S.vars[k] = loc[k]; }); }
      }
      const b = BUILTINS[name];
      if (b) { const st = await b(args, ctx, argv); return st == null ? 0 : st; }
      let cmd = COMMANDS[name];
      // ./script, /path/to/script, or a script in /usr/local/bin
      if (!cmd && (name.includes('/') || S.os.findInPath)) {
        const p = name.includes('/') ? S.resolve(name) : S.os.findInPath && S.os.findInPath(name);
        if (p && fs.stat(p) && !fs.isDir(p)) return runFile(p, args, ctx, name);
        if (name.includes('/')) { ctx.stderr.write('patsh: ' + name + ': No such file or directory\n'); return 127; }
      }
      if (!cmd) { ctx.stderr.write('patsh: command not found: ' + name + '\n'); return 127; }
      const c = makeCtx(ctx, name, args);
      const st = await cmd.run(c);
      return st == null ? 0 : st;
    }
    // runs a script file: its #! line chooses python, node, or this shell
    async function runFile(p, args, ctx, shown) {
      const src = fs.read(p) || ''; const first = src.split('\n')[0];
      const m = /^#!\s*(?:\/usr\/bin\/env\s+)?(\S+)/.exec(first); const interp = m ? m[1].split('/').pop() : 'sh';
      if (m && !/^(sh|bash|zsh|patsh|dash|ksh)$/.test(interp)) {
        const cmd = COMMANDS[interp]; if (!cmd) { ctx.stderr.write('patsh: ' + shown + ': ' + interp + ': interpreter not found\n'); return 127; }
        return (await cmd.run(makeCtx(ctx, interp, [p, ...args]))) || 0;
      }
      return runScript(src, args, ctx, shown);
    }
    async function runScript(src, args, ctx, name) {
      const savePos = S.positional, saveName = S.scriptName; S.positional = args || []; S.scriptName = name || 'patsh';
      try { return await runSource(src, ctx, { script: true }); } finally { S.positional = savePos; S.scriptName = saveName; }
    }
    S.runScript = runScript;
    function makeCtx(ctx, name, args) {
      return {
        name, args, env: S.vars, session: S, fs, io, stdin: ctx.stdin, stdout: ctx.stdout, stderr: ctx.stderr, signal: signal(), isTTY: !!(ctx.stdout && ctx.stdout.tty),
        cwd: S.cwd, resolve: S.resolve, display: S.display, check: S.check,
        out: (s) => ctx.stdout.write(s), err: (s) => ctx.stderr.write(s),
        print: (s) => ctx.stdout.write(String(s) + '\n'), error: (s) => ctx.stderr.write(name + ': ' + s + '\n'),
        sleep: (ms) => new Promise((res, rej) => { const sg = signal(); const t = setTimeout(res, ms); if (sg) sg.addEventListener('abort', () => { clearTimeout(t); rej(new Interrupt()); }, { once: true }); }),
        run: (line, o) => runSource(line, Object.assign({}, ctx, o || {}), { subshell: false })
      };
    }

    /* ---------- builtins (they change the shell itself) ---------- */
    const testExpr = (a) => {
      const st = (p) => fs.stat(S.resolve(p));
      const un = { '-e': (x) => !!st(x), '-f': (x) => { const s = st(x); return !!s && s.type === 'file'; }, '-d': (x) => { const s = st(x); return !!s && s.type === 'dir'; },
        '-s': (x) => { const s = st(x); return !!s && s.size > 0; }, '-r': (x) => !!st(x), '-w': (x) => !!st(x), '-x': (x) => { const s = st(x); return !!s && (s.type === 'dir' || /x/.test(s.mode || '')); },
        '-z': (x) => !x, '-n': (x) => !!x, '-L': () => false, '-h': () => false };
      const bin = { '=': (x, y) => x === y, '==': (x, y) => x === y, '!=': (x, y) => x !== y, '-eq': (x, y) => +x === +y, '-ne': (x, y) => +x !== +y, '-lt': (x, y) => +x < +y, '-le': (x, y) => +x <= +y, '-gt': (x, y) => +x > +y, '-ge': (x, y) => +x >= +y, '<': (x, y) => x < y, '>': (x, y) => x > y };
      let i = 0;
      const prim = () => {
        if (a[i] === '!') { i++; return !prim(); }
        if (a[i] === '(') { i++; const v = orE(); i++; return v; }
        if (un[a[i]] && i + 1 < a.length && !bin[a[i + 1]]) { const f = un[a[i]]; i += 2; return f(a[i - 1]); }
        if (bin[a[i + 1]]) { const v = bin[a[i + 1]](a[i], a[i + 2]); i += 3; return v; }
        return !!a[i++];
      };
      const andE = () => { let v = prim(); while (a[i] === '-a') { i++; v = prim() && v; } return v; };
      const orE = () => { let v = andE(); while (a[i] === '-o') { i++; v = andE() || v; } return v; };
      if (!a.length) return false; return orE();
    };
    async function doubleTest(raw, ctx) {
      // [[ … ]]: words without splitting or globbing, && || ! ( ), == and != with patterns, =~ with regular expressions
      const inner = raw.slice(2, -2); const toks = []; let i = 0;
      while (i < inner.length) {
        if (/\s/.test(inner[i])) { i++; continue; }
        const two = inner.slice(i, i + 2); if (two === '&&' || two === '||') { toks.push({ op: two }); i += 2; continue; }
        if (inner[i] === '(' || inner[i] === ')' || (inner[i] === '!' && /\s/.test(inner[i + 1] || ' '))) { toks.push({ op: inner[i] }); i++; continue; }
        let j = i, q = null; for (; j < inner.length; j++) { const c = inner[j]; if (q) { if (c === q) q = null; else if (c === '\\') j++; continue; } if (c === '"' || c === "'") { q = c; continue; } if (/\s/.test(c)) break; }
        toks.push({ w: inner.slice(i, j) }); i = j;
      }
      let k = 0;
      const val = async (w) => (await expandWord(w, ctx, { noSplit: true, noGlob: true }))[0] || '';
      const prim = async () => {
        if (toks[k] && toks[k].op === '!') { k++; return !(await prim()); }
        if (toks[k] && toks[k].op === '(') { k++; const v = await orE(); k++; return v; }
        const a = toks[k], b = toks[k + 1], c = toks[k + 2];
        if (b && b.w && ['==', '=', '!=', '=~', '<', '>', '-eq', '-ne', '-lt', '-le', '-gt', '-ge'].includes(b.w) && c) {
          k += 3; const x = await val(a.w);
          if (b.w === '=~') { const re = (await expandWord(c.w, ctx, { noSplit: true, noGlob: true }))[0]; try { return new RegExp(re).test(x); } catch (e) { return false; } }
          if (b.w === '==' || b.w === '=' || b.w === '!=') { const pat = /^["']/.test(c.w) ? (await val(c.w)).replace(/[*?[\]\\]/g, '\\$&') : await val(c.w); const ok = globRe(pat, { slash: true }).test(x); return b.w === '!=' ? !ok : ok; }
          return testExpr([x, b.w, await val(c.w)]);
        }
        if (a && a.w && /^-[a-zA-Z]$/.test(a.w) && b) { k += 2; return testExpr([a.w, await val(b.w)]); }
        k++; return !!(a && (await val(a.w)));
      };
      const andE = async () => { let v = await prim(); while (toks[k] && toks[k].op === '&&') { k++; const r = await prim(); v = v && r; } return v; };
      const orE = async () => { let v = await andE(); while (toks[k] && toks[k].op === '||') { k++; const r = await andE(); v = v || r; } return v; };
      return (await orE()) ? 0 : 1;
    }
    function escapes(s) { return s.replace(/\\(0[0-7]{0,3}|x[0-9a-fA-F]{1,2}|u[0-9a-fA-F]{4}|.)/g, (m, e) => ({ n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', c: '' }[e] != null ? { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', v: '\v', '\\': '\\', c: '' }[e] : e[0] === 'x' ? String.fromCharCode(parseInt(e.slice(1), 16)) : e[0] === 'u' ? String.fromCharCode(parseInt(e.slice(1), 16)) : e[0] === '0' ? String.fromCharCode(parseInt(e, 8) || 0) : m)); }
    function printf(fmt, args) {
      fmt = escapes(fmt); let out = '', ai = 0; const take = () => (ai < args.length ? args[ai++] : undefined);
      do {
        out += fmt.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?([sdifxXoceEgGb%])/g, (m, flags, width, prec, conv) => {
          if (conv === '%') return '%';
          if (width === '*') width = take();
          const a = take(); let s;
          switch (conv) {
            case 'd': case 'i': s = String(Math.trunc(+(a || 0))); break;
            case 'f': case 'e': case 'E': case 'g': case 'G': { const v = +(a || 0); s = conv === 'f' ? v.toFixed(prec == null ? 6 : +prec) : conv.toLowerCase() === 'e' ? v.toExponential(prec == null ? 6 : +prec) : String(+v.toPrecision(prec == null ? 6 : +prec || 1)); if (conv === 'E' || conv === 'G') s = s.toUpperCase(); break; }
            case 'x': s = Math.trunc(+(a || 0)).toString(16); break; case 'X': s = Math.trunc(+(a || 0)).toString(16).toUpperCase(); break;
            case 'o': s = Math.trunc(+(a || 0)).toString(8); break; case 'c': s = (a || '')[0] || ''; break; case 'b': s = escapes(a || ''); break;
            default: s = a == null ? '' : String(a); if (prec != null) s = s.slice(0, +prec);
          }
          if (flags.includes('+') && /[dif]/.test(conv) && +a >= 0) s = '+' + s;
          if (width) s = flags.includes('-') ? s.padEnd(+width) : s.padStart(+width, flags.includes('0') && /[difxXo]/.test(conv) ? '0' : ' ');
          return s;
        });
      } while (ai < args.length && /%[^%]/.test(fmt));
      return out;
    }
    const setDir = (p) => { S.oldpwd = S.cwd; S.cwd = p; S.vars.PWD = p; S.vars.OLDPWD = S.oldpwd; S.onCwd(p); };
    const BUILTINS = {
      cd(a, ctx) {
        let target = a.filter((x) => x !== '-P' && x !== '-L')[0];
        if (target == null || target === '') target = S.home; else if (target === '-') { if (!S.oldpwd) { ctx.stderr.write('cd: OLDPWD not set\n'); return 1; } target = S.oldpwd; ctx.stdout.write(S.oldpwd + '\n'); }
        const p = S.resolve(target);
        const st = fs.stat(p); if (!st) { ctx.stderr.write('cd: no such file or directory: ' + target + '\n'); return 1; }
        if (st.type !== 'dir') { ctx.stderr.write('cd: not a directory: ' + target + '\n'); return 1; }
        setDir(p); return 0;
      },
      pwd(a, ctx) { ctx.stdout.write(S.cwd + '\n'); },
      echo(a, ctx) {
        let n = false, e = false, i = 0; for (; i < a.length && /^-[neE]+$/.test(a[i]); i++) { if (a[i].includes('n')) n = true; if (a[i].includes('e')) e = true; if (a[i].includes('E')) e = false; }
        let s = a.slice(i).join(' '); if (e) { const c = s.indexOf('\\c'); if (c >= 0) { s = s.slice(0, c); n = true; } s = escapes(s); }
        ctx.stdout.write(s + (n ? '' : '\n'));
      },
      printf(a, ctx) { if (!a.length) { ctx.stderr.write('printf: usage: printf format [arguments]\n'); return 2; } let i = 0; let v = null; if (a[0] === '-v') { v = a[1]; i = 2; } const s = printf(a[i], a.slice(i + 1)); if (v) S.vars[v] = s; else ctx.stdout.write(s); },
      async read(a, ctx) {
        let prompt = '', raw = false, secret = false, names = [], nchars = 0;
        for (let i = 0; i < a.length; i++) { if (a[i] === '-p') prompt = a[++i]; else if (a[i] === '-r') raw = true; else if (a[i] === '-s') secret = true; else if (a[i] === '-n') nchars = +a[++i]; else if (a[i] === '-a') names.push(a[++i]); else names.push(a[i]); }
        if (!names.length) names = ['REPLY'];
        let line;
        if (ctx.stdin && ctx.stdin.isTTY) line = await io.readLine(prompt, { secret }); else { if (prompt) ctx.stderr.write(prompt); line = ctx.stdin ? await ctx.stdin.readLine() : null; }
        if (line == null) return 1;
        if (!raw) line = line.replace(/\\(.)/g, '$1');
        if (nchars) line = line.slice(0, nchars);
        if (names.length === 1) { S.vars[names[0]] = names[0] === 'REPLY' ? line : line.trim(); return 0; }
        const parts = line.trim().split(/\s+/); names.forEach((n, i) => { S.vars[n] = i === names.length - 1 ? parts.slice(i).join(' ') : parts[i] || ''; });
        return 0;
      },
      export(a, ctx) { if (!a.length || a[0] === '-p') { Object.keys(S.vars).filter((k) => S.exported.has(k)).sort().forEach((k) => ctx.stdout.write('export ' + k + '="' + S.vars[k] + '"\n')); return 0; } a.forEach((x) => { const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(x); if (!m) { ctx.stderr.write("export: '" + x + "': not a valid identifier\n"); return; } if (m[2] != null) S.vars[m[1]] = m[2]; S.exported.add(m[1]); }); S.onSave(); },
      unset(a) { a.filter((x) => !x.startsWith('-')).forEach((k) => { delete S.vars[k]; delete S.funcs[k]; S.exported.delete(k); }); S.onSave(); },
      local(a) { const loc = S.locals[S.locals.length - 1]; if (!loc) return 1; a.forEach((x) => { const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(x); if (!m) return; if (!(m[1] in loc)) loc[m[1]] = S.vars[m[1]]; S.vars[m[1]] = m[2] == null ? '' : m[2]; }); },
      set(a, ctx) {
        if (!a.length) { Object.keys(S.vars).sort().forEach((k) => ctx.stdout.write(k + '=' + S.vars[k] + '\n')); return 0; }
        let i = 0; for (; i < a.length; i++) { const f = a[i]; if (f === '--') { i++; break; } if (/^[-+][ex]+$/.test(f)) { for (const ch of f.slice(1)) S.opts[ch] = f[0] === '-'; } else if (f === '-o' || f === '+o') { const o = a[++i]; if (o === 'errexit') S.opts.e = f === '-o'; if (o === 'xtrace') S.opts.x = f === '-o'; } else break; }
        if (i < a.length) S.positional = a.slice(i);
      },
      shift(a) { const n = a[0] == null ? 1 : +a[0]; if (n > S.positional.length) return 1; S.positional = S.positional.slice(n); },
      async source(a, ctx) { if (!a[0]) { ctx.stderr.write('source: filename argument required\n'); return 2; } const p = S.resolve(a[0]); const src = fs.read(p); if (src == null) { ctx.stderr.write('source: no such file: ' + a[0] + '\n'); return 1; } const savePos = S.positional; if (a.length > 1) S.positional = a.slice(1); try { return await runSource(src, ctx, { script: false }); } finally { S.positional = savePos; } },
      async eval(a, ctx) { return runSource(a.join(' '), ctx, {}); },
      exit(a) { throw new Flow('exit', a[0] == null ? S.status : (+a[0] & 255)); },
      return(a) { throw new Flow('return', a[0] == null ? S.status : (+a[0] & 255)); },
      break(a) { throw new Flow('break', +a[0] || 1); },
      continue(a) { throw new Flow('continue', +a[0] || 1); },
      alias(a, ctx) {
        if (!a.length) { Object.keys(S.aliases).sort().forEach((k) => ctx.stdout.write(k + "='" + S.aliases[k] + "'\n")); return 0; }
        let st = 0; a.forEach((x) => { const m = /^([^=\s]+)=(.*)$/s.exec(x); if (m) S.aliases[m[1]] = m[2]; else if (S.aliases[x] != null) ctx.stdout.write(x + "='" + S.aliases[x] + "'\n"); else { ctx.stderr.write('alias: ' + x + ': not found\n'); st = 1; } });
        S.onSave(); return st;
      },
      unalias(a, ctx) { if (a[0] === '-a') { Object.keys(S.aliases).forEach((k) => delete S.aliases[k]); } else a.forEach((k) => { if (S.aliases[k] == null) ctx.stderr.write('unalias: ' + k + ': not found\n'); delete S.aliases[k]; }); S.onSave(); },
      type(a, ctx) { let st = 0; a.filter((x) => !x.startsWith('-')).forEach((n) => { const d = describe(n); if (d) ctx.stdout.write(d + '\n'); else { ctx.stderr.write('type: ' + n + ': not found\n'); st = 1; } }); return st; },
      which(a, ctx) { let st = 0; a.filter((x) => !x.startsWith('-')).forEach((n) => { if (S.aliases[n] != null) ctx.stdout.write(n + ': aliased to ' + S.aliases[n] + '\n'); else if (S.funcs[n]) ctx.stdout.write(n + ' () { … }\n'); else if (BUILTINS[n]) ctx.stdout.write(n + ': shell built-in command\n'); else if (COMMANDS[n]) ctx.stdout.write('/bin/' + n + '\n'); else { const p = S.os.findInPath && S.os.findInPath(n); if (p) ctx.stdout.write(p + '\n'); else { ctx.stderr.write(n + ' not found\n'); st = 1; } } }); return st; },
      async command(a, ctx) { if (a[0] === '-v') { const n = a[1]; if (BUILTINS[n] || COMMANDS[n] || S.funcs[n] || S.aliases[n] != null) { ctx.stdout.write((COMMANDS[n] ? '/bin/' : '') + n + '\n'); return 0; } return 1; } const name = a[0]; if (!name) return 0; if (BUILTINS[name]) return BUILTINS[name](a.slice(1), ctx, a); const cmd = COMMANDS[name]; if (!cmd) { ctx.stderr.write('patsh: command not found: ' + name + '\n'); return 127; } return (await cmd.run(makeCtx(ctx, name, a.slice(1)))) || 0; },
      test(a) { try { return testExpr(a) ? 0 : 1; } catch (e) { return 2; } },
      '[': function (a, ctx) { if (a[a.length - 1] !== ']') { ctx.stderr.write("[: missing ']'\n"); return 2; } try { return testExpr(a.slice(0, -1)) ? 0 : 1; } catch (e) { return 2; } },
      async '[['(a, ctx, argv) { return doubleTest(argv[0], ctx); },
      true() { return 0; }, false() { return 1; }, ':': function () { return 0; },
      jobs(a, ctx) { S.jobs.forEach((j, i) => ctx.stdout.write('[' + j.id + ']' + (i === S.jobs.length - 1 ? '+' : ' ') + '  ' + (j.done ? 'Done' : 'Running').padEnd(10) + j.text + '\n')); },
      async fg(a, ctx) {
        const j = pickJob(a[0]); if (!j) { ctx.stderr.write('fg: no current job\n'); return 1; }
        ctx.stdout.write(j.text + '\n'); const prev = S.controller; S.controller = j.ctrl; S.fgJob = j;
        try { await j.promise; } finally { S.controller = prev; S.fgJob = null; }
        S.jobs = S.jobs.filter((x) => x !== j); return j.status;
      },
      bg(a, ctx) { const j = pickJob(a[0]); if (!j) { ctx.stderr.write('bg: no current job\n'); return 1; } ctx.stdout.write('[' + j.id + ']+ ' + j.text + ' &\n'); },
      async wait(a) { const list = a.length ? a.map(pickJob).filter(Boolean) : S.jobs.slice(); let st = 0; for (const j of list) { await j.promise; st = j.status; } return st; },
      history(a, ctx) { if (a[0] === '-c') { S.history.length = 0; S.onSave(); return 0; } const n = +a[0] || S.history.length; const start = Math.max(0, S.history.length - n); S.history.slice(start).forEach((c, i) => ctx.stdout.write(String(start + i + 1).padStart(5) + '  ' + c + '\n')); }
    };
    BUILTINS['.'] = BUILTINS.source;
    const pickJob = (spec) => { if (!S.jobs.length) return null; if (!spec) return S.jobs[S.jobs.length - 1]; const id = +String(spec).replace(/^%/, ''); return S.jobs.find((j) => j.id === id || j.pid === id) || null; };
    S.pickJob = pickJob;
    function describe(n) {
      if (S.aliases[n] != null) return n + ' is an alias for ' + S.aliases[n];
      if (RESERVED.has(n)) return n + ' is a reserved word';
      if (S.funcs[n]) return n + ' is a shell function';
      if (BUILTINS[n]) return n + ' is a shell builtin';
      if (COMMANDS[n]) return n + ' is /bin/' + n;
      const p = S.os.findInPath && S.os.findInPath(n); if (p) return n + ' is ' + p;
      return null;
    }
    S.builtins = BUILTINS; S.describe = describe; S.isCommand = (n) => !!(BUILTINS[n] || COMMANDS[n] || S.funcs[n] || S.aliases[n] != null || RESERVED.has(n) || (S.os.findInPath && S.os.findInPath(n)));

    /* ---------- running text ---------- */
    async function runSource(src, ctx, o) {
      let ast;
      try { ast = parse(src); } catch (e) { if (e instanceof SyntaxErr) { ctx.stderr.write('patsh: ' + e.message + '\n'); return (S.status = 2); } throw e; }
      // keep each top-level command's text, for jobs
      ast.items.forEach((it) => { it.node.text = it.node.text || ''; });
      try { return (S.status = await execList(ast, ctx)); }
      catch (e) {
        if (e instanceof Flow) { if (e.flow === 'exit' && (o.script || o.subshell)) return (S.status = e.n); if (e.flow === 'return' && o.script) return (S.status = e.n); throw e; }
        throw e;
      }
    }
    S.runSource = runSource;
    // what the terminal calls for each line you type; resolves to the exit status. ctx: the io streams of the terminal.
    S.run = async function (line, ctx) {
      const out = writer((s) => io.write(s)), err = writer((s) => io.writeErr(s)); out.tty = true; err.tty = true;
      const base = Object.assign({ stdin: reader({ tty: async () => { const l = await io.readLine('', {}); return l == null ? null : l + '\n'; } }), stdout: out, stderr: err }, ctx || {});
      S.controller = new AbortController(); S.fgJob = null;
      // keep the text of the line on the job, for `jobs`
      try {
        const ast = (() => { try { return parse(line); } catch (e) { return null; } })();
        if (ast) ast.items.forEach((it) => { if (it.bg) it.node.text = line.replace(/&\s*$/, '').trim(); });
        if (!ast) return await runSource(line, base, {});
        let st = 0;
        for (const it of ast.items) {
          S.check();
          if (it.bg) { it.node.text = it.node.text || line; startJob(it.node, base); st = 0; continue; }
          st = await execNode(it.node, base);
          if (S.opts.e && st !== 0 && it.node.type !== 'andor') break;
        }
        return (S.status = st);
      } catch (e) {
        if (e instanceof Flow) { if (e.flow === 'exit') { S.onExit(e.n); return (S.status = e.n); } return (S.status = e.n || 0); }
        if (e && e.interrupt) return (S.status = 130);
        base.stderr.write('patsh: ' + (e && e.message || e) + '\n'); return (S.status = 1);
      } finally { S.controller = null; }
    };
    // Ctrl+C: stops what is running in the foreground (and the job brought back with fg)
    S.interrupt = () => { if (S.controller) S.controller.abort(); if (S.fgJob) S.fgJob.ctrl.abort(); };
    S.busy = () => !!S.controller;
    return S;
  }

  /* ---------------- PatOS's files as a Unix file system ----------------
     /                       Users, System, bin, tmp, dev (made up here)
     /Users/<you>            your PatOS files (PatOS's "/": Desktop, Documents, Downloads…)
     /System                 PatOS's system folder (read-only without sudo; PatOS's own rules)
     /bin, /usr/bin          the commands (read-only)
     /tmp                    files in memory, gone when PatOS restarts
     /dev/null, /dev/zero    the usual
     Dot files are real files (PatOS hides them in Piles). rm moves to the Trash unless told -P (permanent). */
  const TMP = { type: 'dir', children: {}, mtime: Date.now() };
  function unixFS(pfs, o) {
    const home = o.home, cmds = () => Object.keys(o.commands ? o.commands() : {});
    const norm = (p) => { const parts = []; String(p || '/').split('/').forEach((x) => { if (!x || x === '.') return; if (x === '..') parts.pop(); else parts.push(x); }); return '/' + parts.join('/'); };
    const where = (p) => {
      p = norm(p);
      if (p === home || p.startsWith(home + '/')) return { k: 'p', path: p.slice(home.length) || '/' };
      if (p === '/System' || p.startsWith('/System/')) return { k: 'p', path: p };
      if (p === '/tmp' || p.startsWith('/tmp/')) return { k: 'tmp', path: p.slice(4) || '/' };
      if (p === '/') return { k: 'v', kids: ['Users', 'System', 'bin', 'usr', 'tmp', 'dev'] };
      if (p === '/Users') return { k: 'v', kids: [home.split('/').pop()] };
      if (p === '/usr') return { k: 'v', kids: ['bin', 'local'] };
      if (p === '/usr/local') return { k: 'v', kids: ['bin'] };
      if (p === '/usr/local/bin') return { k: 'p', path: '/.local/bin', soft: true };
      if (p === '/bin' || p === '/usr/bin') return { k: 'bin' };
      if (/^\/(usr\/)?bin\/[^/]+$/.test(p)) { const n = p.split('/').pop(); return cmds().includes(n) ? { k: 'binfile', name: n } : { k: 'none' }; }
      if (p === '/dev') return { k: 'v', kids: ['null', 'zero', 'stdin', 'stdout', 'stderr', 'random', 'urandom'] };
      if (/^\/dev\/(null|zero|stdin|stdout|stderr|random|urandom)$/.test(p)) return { k: 'dev', name: p.slice(5) };
      if (/^\/usr\/local\/bin\/[^/]+$/.test(p)) return { k: 'p', path: '/.local/bin/' + p.split('/').pop() };
      return { k: 'none' };
    };
    const tmpNode = (rel) => { let n = TMP; for (const part of rel.split('/').filter(Boolean)) { if (!n || n.type !== 'dir') return null; n = n.children[part]; } return n || null; };
    const tmpParent = (rel) => { const parts = rel.split('/').filter(Boolean); const name = parts.pop(); return { dir: tmpNode('/' + parts.join('/')), name }; };
    const pNode = (path) => { if (path === '/') return pfs.get('/'); return pfs.get(path); };
    const F = {
      norm, home, where,
      stat(p) {
        const w = where(p);
        if (w.k === 'v' || w.k === 'bin') return { type: 'dir', size: 0, mtime: 0, mode: 'drwxr-xr-x' };
        if (w.k === 'binfile' || w.k === 'dev') return { type: 'file', size: 0, mtime: 0, mode: w.k === 'dev' ? 'crw-rw-rw-' : '-rwxr-xr-x', special: true };
        if (w.k === 'tmp') { const n = tmpNode(w.path); return n ? { type: n.type, size: n.type === 'file' ? n.content.length : 0, mtime: n.mtime, mode: n.mode } : null; }
        if (w.k === 'p') { const n = pNode(w.path); if (!n) return null; return { type: n.type, size: pfs.size(n), mtime: n.mtime || 0, mode: n.mode || (n.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--'), blob: !!n.blob, node: n, ppath: w.path }; }
        return null;
      },
      isDir: (p) => { const s = F.stat(p); return !!s && s.type === 'dir'; },
      exists: (p) => !!F.stat(p),
      list(p) {
        const w = where(p);
        if (w.k === 'v') return w.kids.map((name) => { const s = F.stat(norm(p + '/' + name)) || { type: 'dir' }; return { name, type: s.type, size: s.size || 0, mtime: s.mtime || 0, mode: s.mode }; });
        if (w.k === 'bin') return cmds().sort().map((name) => ({ name, type: 'file', size: 0, mtime: 0, mode: '-rwxr-xr-x' }));
        if (w.k === 'tmp') { const n = tmpNode(w.path); if (!n || n.type !== 'dir') return null; return Object.keys(n.children).sort().map((name) => { const c = n.children[name]; return { name, type: c.type, size: c.type === 'file' ? c.content.length : 0, mtime: c.mtime, mode: c.mode }; }); }
        if (w.k === 'p') { const n = pNode(w.path); if (!n || n.type !== 'dir') return null; return Object.keys(n.children).filter((name) => !(w.path === '/' && name === 'System')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((name) => { const c = n.children[name]; return { name, type: c.type, size: pfs.size(c), mtime: c.mtime || 0, mode: c.mode }; }); }
        return null;
      },
      read(p) {
        const w = where(p);
        if (w.k === 'dev') return w.name === 'zero' ? '\0'.repeat(1024) : /random/.test(w.name) ? Array.from({ length: 64 }, () => String.fromCharCode(Math.floor(Math.random() * 256))).join('') : '';
        if (w.k === 'binfile') return '#!/bin/patsh\n# ' + w.name + ' is built into PatOS Terminal\n';
        if (w.k === 'tmp') { const n = tmpNode(w.path); return n && n.type === 'file' ? n.content : null; }
        if (w.k === 'p') { const n = pNode(w.path); return n && n.type === 'file' ? (n.blob ? '' : n.content) : null; }
        return null;
      },
      write(p, data) {
        const w = where(p);
        if (w.k === 'dev') return;
        if (w.k === 'tmp') { const { dir, name } = tmpParent(w.path); if (!dir || dir.type !== 'dir' || !name) throw new Error(p + ': No such file or directory'); if (dir.children[name] && dir.children[name].type === 'dir') throw new Error(p + ': Is a directory'); const old = dir.children[name]; dir.children[name] = { type: 'file', content: String(data), mtime: Date.now(), mode: old && old.mode }; return; }
        if (w.k === 'p') { if (w.soft) throw new Error(p + ': Is a directory'); if (w.path.startsWith('/.local/bin')) ensureDir('/.local/bin'); const old = pNode(w.path); pfs.write(w.path, String(data), old && old.mode ? { mode: old.mode } : undefined); return; }
        throw new Error(p + ': Read-only file system');
      },
      mkdir(p, opt) {
        const w = where(p);
        if (w.k === 'tmp') { const { dir, name } = tmpParent(w.path); if (!dir) { if (opt && opt.p) { F.mkdir(norm(p + '/..'), opt); return F.mkdir(p, opt); } throw new Error(p + ': No such file or directory'); } if (dir.children[name]) { if (opt && opt.p && dir.children[name].type === 'dir') return; throw new Error(p + ': File exists'); } dir.children[name] = { type: 'dir', children: {}, mtime: Date.now() }; return; }
        if (w.k === 'p') { if (pNode(w.path)) { if (opt && opt.p && pNode(w.path).type === 'dir') return; throw new Error(p + ': File exists'); } const parent = w.path.replace(/\/[^/]+$/, '') || '/'; if (!pNode(parent)) { if (opt && opt.p) F.mkdir(norm(p + '/..'), opt); else throw new Error(p + ': No such file or directory'); } pfs.mkdir(w.path); return; }
        if (w.k === 'v' || w.k === 'bin') { if (opt && opt.p) return; throw new Error(p + ': File exists'); }
        throw new Error(p + ': Read-only file system');
      },
      remove(p, opt) {
        const w = where(p); opt = opt || {};
        if (w.k === 'tmp') { const { dir, name } = tmpParent(w.path); if (!dir || !dir.children[name]) throw new Error(p + ': No such file or directory'); delete dir.children[name]; return; }
        if (w.k === 'p') { if (w.path === '/') throw new Error(p + ': refusing to remove your home folder'); if (!pNode(w.path)) throw new Error(p + ': No such file or directory'); pfs.remove(w.path, !!opt.permanent); return; }
        throw new Error(p + ': Operation not permitted');
      },
      move(src, dst) { // dst: the new full path (the caller decides "into a folder")
        const a = where(src), b = where(dst);
        if (a.k === 'p' && b.k === 'p') {
          const sDir = a.path.replace(/\/[^/]+$/, '') || '/', dDir = b.path.replace(/\/[^/]+$/, '') || '/', dName = b.path.split('/').pop();
          if (pNode(b.path)) { if (pNode(b.path).type === 'dir') throw new Error(dst + ': Is a directory'); pfs.remove(b.path, true); }
          let cur = a.path;
          if (sDir !== dDir) cur = pfs.move(cur, dDir);
          if (cur.split('/').pop() !== dName) pfs.rename(cur, dName);
          return;
        }
        F.copy(src, dst, { recursive: true }); F.remove(src, { permanent: true });
      },
      copy(src, dst, opt) {
        const st = F.stat(src); if (!st) throw new Error(src + ': No such file or directory');
        if (st.type === 'dir') {
          if (!(opt && opt.recursive)) throw new Error(src + ' is a directory (not copied)');
          if (!F.stat(dst)) F.mkdir(dst, { p: true });
          (F.list(src) || []).forEach((e) => F.copy(norm(src + '/' + e.name), norm(dst + '/' + e.name), opt));
          return;
        }
        if (st.blob && where(src).k === 'p' && where(dst).k === 'p') { const n = st.node; const b = where(dst); const parent = b.path.replace(/\/[^/]+$/, '') || '/'; const tmpName = pfs.copy(where(src).path, parent); if (tmpName.split('/').pop() !== b.path.split('/').pop()) { if (pNode(b.path)) pfs.remove(b.path, true); pfs.rename(tmpName, b.path.split('/').pop()); } void n; return; }
        F.write(dst, F.read(src) || '');
        if (st.mode && /x/.test(st.mode)) F.chmod(dst, st.mode);
      },
      chmod(p, mode) { const w = where(p); if (w.k === 'tmp') { const n = tmpNode(w.path); if (n) n.mode = mode; return; } if (w.k === 'p') { const n = pNode(w.path); if (!n) throw new Error(p + ': No such file or directory'); if (pfs.isSystem && pfs.isSystem(w.path) && !(pfs.isRoot && pfs.isRoot())) throw new Error(p + ': Operation not permitted'); n.mode = mode; if (pfs.touch) pfs.touch(w.path); return; } throw new Error(p + ': Operation not permitted'); },
      touch(p) { const st = F.stat(p); if (!st) F.write(p, ''); else if (st.type === 'file' && where(p).k === 'p' && !st.blob) F.write(p, F.read(p)); else if (where(p).k === 'tmp') { const n = tmpNode(where(p).path); if (n) n.mtime = Date.now(); } },
      // the real PatOS path of a Unix path (for `open`), or null
      patosPath(p) { const w = where(p); return w.k === 'p' ? w.path : null; },
      fromPatos(pp) { return pp.startsWith('/System') ? pp : norm(home + '/' + pp); }
    };
    function ensureDir(pp) { let cur = ''; pp.split('/').filter(Boolean).forEach((part) => { cur += '/' + part; if (!pNode(cur)) pfs.mkdir(cur); }); }
    return F;
  }

  /* is this text an unfinished command (an open do/then/{/quote/$( or a trailing |)? The terminal then asks for more lines */
  function incomplete(src) { try { if (lex(src).open) return true; parse(src); return false; } catch (e) { return !!(e && e.eof); } }
  const api = { createSession, unixFS, parse, lex, incomplete, globRe, braces, Pipe, reader, Interrupt, version: '2.0' };
  G.patsh = api;
})(typeof PatOS !== 'undefined' ? PatOS : module.exports);
