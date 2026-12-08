/* Code with Pat's careful hands (5.0): the parts of PatCode's coding assistant that decide what an edit does to a file,
   kept apart from the window so the benchmark (pat-intelligence/eval/studio-bench.ts) runs exactly the same rules.
   - guard(): an edit that breaks a file (a new syntax error) or that adds errors while Pat is fixing errors is NOT saved;
     the file stays as it was and Pat is told precisely why. A fix can no longer turn one error into three.
   - cause(): a syntax error is often reported a line or two after the real mistake (an opened ( [ { never closed, a missing
     quote): the bracket that is really open, and the line where its block seems to end, are named.
   - numbered() and stripNumbers(): files are shown with line numbers, and numbers copied into an edit are taken out again.
   - focus(): the first error with its lines and its likely cause, the others one line each (a small model fixes one at a time).
   - findBlock(), reindent(), jsToPit(): finding the block an edit replaces, even with the spaces wrong.
   - pack(): a conversation made small enough to keep, so Pat can continue where he left off. */
(function () {
  'use strict';
  const C = {};

  /* ---------- lines ---------- */
  C.numbered = (src, from, to) => { const L = String(src == null ? '' : src).split('\n'); const a = Math.max(1, from || 1), b = Math.min(L.length, to || L.length); const w = String(b).length; const out = []; for (let i = a; i <= b; i++) out.push(String(i).padStart(w, ' ') + ': ' + L[i - 1]); return out.join('\n'); };
  // "12: code" on every line (copied from a numbered file) → "code"
  C.stripNumbers = (text) => { const L = String(text == null ? '' : text).split('\n'); const re = /^\s*\d{1,5}: ?/; const lines = L.filter((l) => l.trim()); return lines.length && lines.every((l) => re.test(l)) ? L.map((l) => l.replace(re, '')).join('\n') : String(text == null ? '' : text); };

  /* ---------- where a syntax error really comes from ---------- */
  const indentOf = (l) => (String(l).match(/^\s*/) || [''])[0].length;
  const PAIR = { '(': ')', '[': ']', '{': '}' }, OPEN = { ')': '(', ']': '[', '}': '{' };
  // the brackets of PitCode code (strings and // comments skipped; a string's {…} counts as code inside it)
  function brackets(src) {
    const s = String(src || ''); const L = s.split('\n'); const stack = [], suspects = []; let line = 1, col = 0, mismatch = null;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i]; col++;
      if (ch === '\n') { line++; col = 0; continue; }
      if (ch === '/' && s[i + 1] === '/' && s[i - 1] !== ':') { while (i < s.length && s[i] !== '\n') i++; i--; continue; }
      if (ch === '"') { // a text: up to its closing quote on the same line ({…} inside is code, kept simple: skipped)
        let j = i + 1; while (j < s.length && s[j] !== '"' && s[j] !== '\n') { if (s[j] === '\\') j++; j++; }
        if (s[j] !== '"') return { stack, mismatch, suspects, quote: { line, col } };
        col += j - i; i = j; continue;
      }
      if (PAIR[ch]) stack.push({ ch, line, col });
      else if (OPEN[ch]) {
        const top = stack[stack.length - 1];
        if (top && top.ch === OPEN[ch]) { stack.pop(); if (ch === '}' && L[line - 1].trim().startsWith('}') && indentOf(L[line - 1]) < indentOf(L[top.line - 1])) suspects.push(top); } // (a } less indented than its { line: that block probably lost its own })
        else if (!mismatch) { mismatch = { ch, line, col, open: top || null }; if (top) stack.pop(); }
      }
    }
    return { stack, mismatch, suspects, quote: null };
  }
  // where the block opened on a line seems to end: the next line indented as much as it, or less
  function blockEnd(L, at) { const ind = indentOf(L[at - 1]); for (let i = at; i < L.length; i++) { if (!L[i].trim()) continue; if (indentOf(L[i]) <= ind) return i + 1; } return L.length + 1; }
  C.cause = (src, problem) => {
    if (!problem || problem.kind !== 'SyntaxError') return null;
    const L = String(src || '').split('\n'); const b = brackets(src); const show = (n) => (L[n - 1] || '').trim().slice(0, 80);
    if (b.quote) return { line: b.quote.line, text: 'Line ' + b.quote.line + ' starts a text with " that is never closed on that line: add the closing ".' };
    if (b.mismatch && b.mismatch.open) { const o = b.mismatch.open; return { line: o.line, text: 'Line ' + o.line + ' opens \'' + o.ch + '\' (' + show(o.line) + ') that is never closed: line ' + b.mismatch.line + '\'s \'' + b.mismatch.ch + '\' comes first. Add \'' + PAIR[o.ch] + '\' where that ' + (o.ch === '{' ? 'block' : 'list or call') + ' should end, on line ' + o.line + ' or just after it.' }; }
    if (b.mismatch) return { line: b.mismatch.line, text: 'Line ' + b.mismatch.line + ' has a \'' + b.mismatch.ch + '\' that closes nothing: remove it, or add the \'' + OPEN[b.mismatch.ch] + '\' it should close.' };
    if (b.stack.length && b.suspects.length) { const o = b.suspects[0]; const end = blockEnd(L, o.line); return { line: o.line, text: 'The \'{\' on line ' + o.line + ' (' + show(o.line) + ') is never closed: the \'}\' that closes it is less indented than it, so it belongs to an outer block. By its indentation this block ends before line ' + end + ': add a line with \'}\' (indented like line ' + o.line + ') just before line ' + end + '.' }; }
    if (b.stack.length) {
      // the innermost one whose block ends (by its indentation) before the file does is the one left open
      for (let k = b.stack.length - 1; k >= 0; k--) {
        const o = b.stack[k]; const end = blockEnd(L, o.line);
        if (o.ch === '{' && end <= L.length) return { line: o.line, text: 'The \'{\' on line ' + o.line + ' (' + show(o.line) + ') is never closed. By its indentation its block ends before line ' + end + ': add a line with \'}\' (indented like line ' + o.line + ') just before line ' + end + '.' };
        if (o.ch !== '{') return { line: o.line, text: 'Line ' + o.line + ' opens \'' + o.ch + '\' (' + show(o.line) + ') that is never closed: add \'' + PAIR[o.ch] + '\' on that line.' };
      }
      const o = b.stack[b.stack.length - 1]; return { line: o.line, text: 'The \'' + o.ch + '\' on line ' + o.line + ' (' + show(o.line) + ') is never closed: add \'' + PAIR[o.ch] + '\' where it should end.' };
    }
    return null;
  };

  /* ---------- problems, the first one in detail ---------- */
  const isErr = (p) => p && p.severity === 'error';
  C.errors = (problems) => (problems || []).filter(isErr);
  C.hasSyntax = (problems) => (problems || []).some((p) => isErr(p) && p.kind === 'SyntaxError');
  const sig = (p) => (p.kind || '') + ':' + String(p.message || '').replace(/\d+/g, '#');
  C.sig = sig;
  // the checker's "Did you mean 'same'?" for a name that has nothing to do with it led Pat to rename things wrongly
  const tidyMsg = (m) => String(m || '').replace(/ Did you mean '([^']+)'\?/, (all, w) => w.length >= 3 ? all : '');
  /* ---------- a known mistake, said plainly with its fix ----------
     The checker's message is right but sometimes far from what to do (Pat repeated "start = {" six times). */
  const HINTS = [
    [(p) => /Unexpected '[=;]' inside \{\}/.test(p.message), 'In markup, an event calls ONE function, never "=" or ";". Put the changes in a function, one per line (clearDone() => {\n  state.items = state.items.keep((it) => not it.done)\n  save()\n}), then write onClick={() => clearDone()}.'],
    [(p, L) => /^\s*[A-Za-z_]\w*\s*=\s*\{\s*$/.test(L(p.line - 1)) || /^\s*[A-Za-z_]\w*\s*=\s*\{\s*$/.test(L(p.line)), 'A function is written name() => { ... } (with () and =>), never name = { ... }. Example: start() => {\n  loadQuotes()\n}'],
    [(p, L) => /^\s*(from\s+\S+\s+import\b|import\s+[{*\w]|(?!use\b)\w+\s+\{?[\w\s,]*\}?\s*from\s+["'])/.test(L(p.line)), (p) => 'PitCode imports with use, never import/from...import: use { average, largest } from "./stats.pit" (the file name with .pit; the module marks them with share).'],
    [(p, L) => /after 'share'/.test(p.message) || /^\s*share\b/.test(L(p.line)), 'Share each function where it is written, at the top level of the .pit file (no kind needed for a module): share average(list) => {\n  back list.sum() / list.size\n}. Or, after the functions: share { average, largest }.'],
    [(p, L) => /^\s*test\s+["']/.test(L(p.line)), 'A test is a call: test("its name", () => {\n  expect(add(2, 3), 5)\n}). expect(actual, expected) takes two values, never ==.'],
    [(p) => /starts a statement, but this '\{' is a map/.test(p.message), 'A block of statements belongs to a function: name() => { ... }. A "{" after "=" is a map ({key: value}), not a block.'],
    [(p) => /Lists don't have '([^']+)'/.test(p.message), (p) => { const m = /Did you mean '([^']+)'/.exec(p.message); return 'Use the PitCode list word' + (m ? ' ' + m[1] : '') + '. Lists have: size, add, remove, has, keep, map, any, all, find, sum, sort, join, part, isEmpty, random.'; }],
    [(p) => /'(if|else|let|const|var|return|null|undefined|class|this|console)'/.test(p.message) && /JavaScript|PitCode/.test(p.message), 'Write it in PitCode: when / orwhen / other, pit, back, nil, kind, me, say.']
  ];
  /* (5.0) the reading loop: the same file read again and again with nothing changed in between (the nightly loop saw Pat
     ask for lines 12-124 of an 11-line file 30 times). A note from the 3rd read; at the 7th the request stops. */
  C.readWatch = () => {
    const reads = {};
    return (name, args, out) => {
      const f = String((args && args.name) || '');
      if (/^(write_file|edit_file|replace_lines|delete_file)$/.test(name) && out && !out.error) { delete reads[f]; return { out, stop: false }; }
      if (name !== 'read_file' || !f || (out && out.error)) return { out, stop: false };
      reads[f] = (reads[f] || 0) + 1;
      if (reads[f] >= 3) out = Object.assign({}, out, { reading_loop: 'You have read ' + f + ' ' + reads[f] + ' times without changing it: you already have all of it (' + (out && out.lines) + ' lines, there is nothing after line ' + (out && out.lines) + '). Do not read it again: make the change now (edit_file or replace_lines), or finish if it is done.' });
      return { out, stop: reads[f] >= 7 };
    };
  };
  /* (5.0) read_file past the end of a file: said plainly, never an empty answer */
  C.pastEnd = (n, from) => ({ error: 'The file has only ' + n + ' lines, so there is nothing from line ' + from + ': you have already seen all of it. Make the change now.' });
  C.hint = (src, p) => { if (!p) return null; const lines = String(src).split('\n'); const L = (n) => lines[n - 1] || ''; for (const [test, text] of HINTS) { try { if (test(p, L)) return typeof text === 'function' ? text(p) : text; } catch (e) { /* next */ } } return null; };
  C.focus = (src, problems, limit) => {
    const errs = C.errors(problems), warns = (problems || []).filter((p) => !isErr(p));
    if (!errs.length) return warns.slice(0, limit || 6).map((p) => ({ severity: p.severity, line: p.line, message: tidyMsg(p.message) }));
    const first = errs[0]; const why = C.cause(src, first); const at = why ? Math.min(why.line, first.line) : first.line, to = Math.max(first.line, why ? why.line : first.line);
    const head = { severity: 'error', kind: first.kind, line: first.line, col: first.col, message: tidyMsg(first.message), lines: C.numbered(src, at - 2, to + 2) };
    if (why) { head.real_cause_line = why.line; head.cause = why.text; }
    const tip = C.hint(src, first); if (tip) head.how_to_fix = tip;
    return [head].concat(errs.slice(1, limit || 6).map((p) => ({ severity: 'error', kind: p.kind, line: p.line, message: tidyMsg(p.message) })), warns.slice(0, 3).map((p) => ({ severity: p.severity, line: p.line, message: tidyMsg(p.message) })));
  };

  /* ---------- the guard: is this edit saved? ----------
     before/after: the checker's problems for the file before and after the edit. Refused (the file stays as it was):
       - a new syntax error (the file stops being readable at all);
       - while fixing (the file had errors): more errors than before, unless a syntax error was fixed (fixing one often
         shows the errors it was hiding, which is progress), or the same syntax error still exactly there (no progress). */
  C.guard = (before, after) => {
    const B = C.errors(before), A = C.errors(after); const bSyn = C.hasSyntax(before), aSyn = C.hasSyntax(after);
    if (aSyn && !bSyn) return { refuse: true, why: 'it would add a syntax error, so the file could not be read at all' };
    if (bSyn && !aSyn) return null; // (a syntax error fixed: whatever it was hiding can now be seen)
    if (bSyn && aSyn) {
      const b0 = B.find((p) => p.kind === 'SyntaxError'), a0 = A.find((p) => p.kind === 'SyntaxError');
      if (sig(a0) === sig(b0) && a0.line === b0.line) return { refuse: true, why: 'the syntax error is still exactly there: the edit did not touch its real cause' };
      return null; // (the syntax error changed or moved: saved, so Pat sees where it is now; no progress is counted by the
                   // fixing watch, and the best version is kept. Refusing "it moved up" blocked the brace a block needed)
    }
    if (B.length && A.length > B.length) { const left = B.map(sig); const fresh = A.filter((p) => { const i = left.indexOf(sig(p)); if (i < 0) return true; left.splice(i, 1); return false; }); /* (each old error matched once: the rest are new) */ return { refuse: true, why: 'it would add ' + (A.length - B.length) + ' error' + (A.length - B.length > 1 ? 's' : '') + ' while fixing (' + fresh.slice(0, 2).map((p) => 'line ' + p.line + ': ' + tidyMsg(p.message)).join('; ') + ')', fresh }; }
    return null;
  };

  /* ---------- what the app uses, and when a pit command is the right test ----------
     usedByApp: every .pit file the app reaches from its .pitx files through use "./x" (and the files those use).
     onlyPitWork: the changed files are all .pit files the app doesn't use (a program, a module and its tests), so a
     clean `pit run`, `pit test` or `pit check` is the test, not running and clicking the app. */
  const usesOf = (src) => { const out = []; const re = /\buse\b[^"\n]*"\.\/([\w./-]+)"/g; let m; while ((m = re.exec(String(src || '')))) out.push(/\.\w+$/.test(m[1]) ? m[1] : m[1] + '.pit'); return out; };
  C.usedByApp = (files) => { const seen = new Set(); const q = Object.keys(files || {}).filter((n) => /\.pitx$/.test(n)); while (q.length) { const n = q.shift(); usesOf(files[n]).forEach((u) => { if (!seen.has(u) && files[u] != null) { seen.add(u); q.push(u); } }); } return seen; };
  C.onlyPitWork = (touched, files) => { const t = (touched || []).filter(Boolean); if (!t.length || !t.every((f) => /\.pit$/.test(f))) return false; const used = C.usedByApp(files); return !t.some((f) => used.has(f)); };

  /* ---------- did a test pass? (test_app: what the screen shows after the steps) ----------
     expect should be exact text from the screen; a description ("the item should appear...") is checked by the words it
     quotes, and a long description with nothing quoted can't be checked (vague). Placeholders, field values and button
     words count as on the screen too. passed: true, false, or undefined (nothing to check). */
  C.expectCheck = (expect, screen) => {
    const want = expect ? String(expect) : ''; const sc = screen || { text: '', controls: [] };
    const quoted = (want.match(/["“'‘]([^"”'’]{1,60})["”'’]/g) || []).map((q) => q.slice(1, -1));
    const vague = !quoted.length && (want.length > 40 || want.split(/\s+/).length > 6);
    const scr = (String(sc.text || '') + '\n' + (sc.controls || []).join('\n')).toLowerCase();
    const passed = !want || vague ? undefined : quoted.length ? quoted.every((q) => scr.includes(q.toLowerCase())) : scr.includes(want.toLowerCase());
    return { want, quoted, vague, passed };
  };

  /* ---------- finding the block an edit replaces ---------- */
  C.findBlock = (src, old) => {
    const at = src.indexOf(old); if (old && at >= 0) return src.indexOf(old, at + 1) >= 0 ? { error: 'more than once' } : { at, len: old.length, how: 'exact' };
    const tr = String(old || '').trim(); if (tr && tr !== old) { const a2 = src.indexOf(tr); if (a2 >= 0) return src.indexOf(tr, a2 + 1) >= 0 ? { error: 'more than once' } : { at: a2, len: tr.length, how: 'without the spaces around it', trimmed: true }; }
    const norm = (l) => l.trim().replace(/\s+/g, ' '); const S = src.split('\n'); const O = String(old || '').split('\n').map(norm);
    while (O.length && !O[0]) O.shift(); while (O.length && !O[O.length - 1]) O.pop(); if (!O.length) return { error: 'empty' };
    const hits = []; for (let i = 0; i + O.length <= S.length; i++) { let ok = true; for (let k = 0; k < O.length && ok; k++) ok = norm(S[i + k]) === O[k]; if (ok) hits.push(i); }
    if (hits.length === 1) { const i = hits[0]; const start = S.slice(0, i).join('\n').length + (i ? 1 : 0); return { at: start, len: S.slice(i, i + O.length).join('\n').length, how: 'ignoring spaces', indent: (S[i].match(/^\s*/) || [''])[0] }; }
    if (hits.length > 1) return { error: 'more than once' };
    // the closest lines, numbered, so the next try can copy them (or use replace_lines with their numbers)
    const want = new Set((O[0].match(/[A-Za-z_]\w*|\S/g) || [])); let best = -1, score = 0;
    S.forEach((l, i) => { const got = (l.match(/[A-Za-z_]\w*|\S/g) || []); const sc = got.filter((t) => want.has(t)).length / Math.max(1, want.size); if (sc > score) { score = sc; best = i; } });
    return { error: 'not found', closest: best < 0 ? '' : C.numbered(src, best, best + O.length + 1) };
  };
  C.reindent = (text, indent) => { const L = String(text).split('\n'); const ind = L.filter((l) => l.trim()).map((l) => (l.match(/^\s*/) || [''])[0].length); const m = ind.length ? Math.min(...ind) : 0; return L.map((l) => l.trim() ? indent + l.slice(m) : l).join('\n'); };
  C.jsToPit = (c) => String(c || '').split(/("(?:[^"\\\n]|\\.)*")/).map((part, i) => i % 2 ? part : part.replace(/\|\|/g, 'or').replace(/&&/g, 'and').replace(/!==/g, '!=').replace(/===/g, '==').replace(/\b(?:null|undefined)\b/g, 'nil').replace(/!(?=[A-Za-z_(])/g, 'not ')).join('');
  // lines from..to (1-based, inclusive) replaced by text; to = from - 1 inserts before line from
  C.replaceLines = (src, from, to, text) => {
    const L = String(src).split('\n'); from = Math.floor(+from); to = Math.floor(+to);
    if (!(from >= 1) || from > L.length + 1) return { error: 'from must be a line number from 1 to ' + (L.length + 1) + '.' };
    if (!(to >= from - 1) || to > L.length) return { error: 'to must be between ' + (from - 1) + ' (to insert before line ' + from + ') and ' + L.length + '.' };
    let t = C.stripNumbers(String(text == null ? '' : text)).replace(/\n$/, ''); const N = t === '' ? [] : t.split('\n');
    // the new lines take the indentation of the first line replaced, when they come without any
    const base = L[from - 1] != null ? (L[from - 1].match(/^\s*/) || [''])[0] : ''; if (N.length && base && N.every((l) => !l.trim() || !/^\s/.test(l)) && N.length === 1) N[0] = base + N[0];
    return { code: L.slice(0, from - 1).concat(N, L.slice(to)).join('\n'), removed: Math.max(0, to - from + 1), added: N.length };
  };

  /* ---------- keeping a conversation (to continue later) ---------- */
  C.pack = (msgs, max) => {
    const keep = (msgs || []).slice(-(max || 40));
    // it must start on a request or an assistant turn (a tool result alone has no call)
    while (keep.length && keep[0].role === 'tool') keep.shift();
    // and every tool call must have its result (a request stopped in the middle of a step leaves a call without one)
    for (let i = keep.length - 1; i >= 0; i--) {
      const m = keep[i]; if (m.role !== 'assistant' || !m.tool_calls || !m.tool_calls.length) continue;
      const ids = new Set(); for (let j = i + 1; j < keep.length && keep[j].role === 'tool'; j++) ids.add(keep[j].tool_call_id);
      if (!m.tool_calls.every((c) => ids.has(c.id))) { let j = i + 1; while (j < keep.length && keep[j].role === 'tool') j++; keep.splice(i, j - i); }
    }
    return keep.map((m) => {
      if (m.role === 'tool') { const c = String(m.content || ''); return { role: 'tool', tool_call_id: m.tool_call_id, content: c.length > 1600 ? c.slice(0, 1500) + '…(cut: read_file shows the file again)' : c }; }
      if (m.role === 'assistant' && m.tool_calls) return { role: 'assistant', content: String(m.content || '').slice(0, 600), tool_calls: m.tool_calls.map((c) => { let a = null; try { a = JSON.parse((c.function && c.function.arguments) || '{}'); } catch (e) {} if (!a) return c; ['content', 'new_text', 'old_text', 'text'].forEach((k) => { if (typeof a[k] === 'string' && a[k].length > 400) a[k] = a[k].slice(0, 300) + '…(cut)'; }); return Object.assign({}, c, { function: Object.assign({}, c.function, { arguments: JSON.stringify(a) }) }); }) };
      return { role: m.role, content: String(m.content || '').slice(0, 2000) };
    });
  };

  PatOS.patCoder = C;
})();
