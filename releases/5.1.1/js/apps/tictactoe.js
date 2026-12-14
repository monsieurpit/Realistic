/* Tic-Tac-Toe (5.0): against the computer (Easy, Smart or Unbeatable) or two players on one screen. The first move
   alternates from game to game. Marks are drawn as strokes, the winning line is drawn across the board, the score is kept.
   Play with the mouse, or the keys 1–9 (laid out like a number pad: 7 8 9 on top) or the arrows and Enter; N starts a new
   game. Saved: tttScore ({ cpu: { X, O, D }, friend: { X, O, D } }), tttPrefs ({ mode, diff }). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s);
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  const winner = (b) => { for (const l of LINES) { const [a, c, d] = l; if (b[a] && b[a] === b[c] && b[a] === b[d]) return { p: b[a], line: l }; } return b.every(Boolean) ? { p: 'draw' } : null; };
  function minimax(b, me, turn, depth) {
    const w = winner(b); if (w) return { s: w.p === me ? 10 - depth : w.p === 'draw' ? 0 : depth - 10 };
    let best = { s: turn === me ? -99 : 99, i: -1 };
    for (let i = 0; i < 9; i++) { if (b[i]) continue; b[i] = turn; const r = minimax(b, me, turn === 'X' ? 'O' : 'X', depth + 1); b[i] = null; if (turn === me ? r.s > best.s : r.s < best.s) best = { s: r.s, i }; }
    return best;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  function mark(p) {
    const s = svg('svg', { viewBox: '0 0 100 100', class: 'ttx-mark ' + p, 'aria-hidden': 'true' });
    if (p === 'X') { s.appendChild(svg('path', { d: 'M26 26 74 74', pathLength: '1' })); s.appendChild(svg('path', { d: 'M74 26 26 74', pathLength: '1', class: 'late' })); }
    else s.appendChild(svg('circle', { cx: '50', cy: '50', r: '25', pathLength: '1' }));
    return s;
  }
  // the winning line, from the middle of its first cell to the middle of its last, a little past both
  function strike(line) {
    const c = (i) => ({ x: (i % 3) * 100 / 3 + 100 / 6, y: Math.floor(i / 3) * 100 / 3 + 100 / 6 });
    const a = c(line[0]), b = c(line[2]); const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy), ex = dx / len * 8, ey = dy / len * 8;
    const s = svg('svg', { viewBox: '0 0 100 100', class: 'ttx-strike', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
    s.appendChild(svg('path', { d: `M${a.x - ex} ${a.y - ey} L${b.x + ex} ${b.y + ey}`, pathLength: '1' }));
    return s;
  }

  PatOS.registerApp({
    id: 'tictactoe', name: 'Tic-Tac-Toe', icon: 'tictactoe', width: 400, height: 580, resizable: false, category: '3D & Games', keywords: 'game xo play noughts crosses',
    about: 'Play Tic-Tac-Toe against the computer or a friend.',
    launch(win) {
      const prefs = Object.assign({ mode: 'cpu', diff: 'smart' }, PatOS.store.get('tttPrefs', {}));
      let mode = prefs.mode === 'friend' ? 'friend' : 'cpu', diff = ['easy', 'smart', 'hard'].includes(prefs.diff) ? prefs.diff : 'smart';
      let raw = PatOS.store.get('tttScore', null);
      if (!raw || raw.cpu == null) raw = { cpu: raw && raw.X != null ? raw : { X: 0, O: 0, D: 0 }, friend: { X: 0, O: 0, D: 0 } }; // (older saves had one score)
      const scores = raw;
      let board, turn, over, starter = 'O', games = 0, thinking = 0;

      const modeSeg = h('div', { class: 'ui-seg ttx-seg', role: 'tablist', 'aria-label': T('Opponent') });
      const diffSeg = h('div', { class: 'ui-seg ttx-seg sm', role: 'tablist', 'aria-label': T('Difficulty') });
      const score = h('div', { class: 'ttx-score' });
      const grid = h('div', { class: 'ttx-grid', role: 'grid', 'aria-label': T('Board') });
      const status = h('div', { class: 'ttx-status', role: 'status', 'aria-live': 'polite' });
      const cells = Array.from({ length: 9 }, (_, i) => h('button', { class: 'ttx-cell', 'data-i': String(i), onclick: () => human(i) }));
      cells.forEach((c) => grid.appendChild(c));
      const bNew = h('button', { class: 'btn primary', onclick: () => reset() }, T('New Game'));
      const bClear = h('button', { class: 'ttx-link', onclick: () => { scores[mode] = { X: 0, O: 0, D: 0 }; save(); drawScore(); } }, T('Reset Score'));
      win.body.appendChild(h('div', { class: 'ttx' }, h('div', { class: 'ttx-top' }, modeSeg, diffSeg), score, h('div', { class: 'ttx-board' }, grid), status, h('div', { class: 'ttx-acts' }, bNew, bClear)));

      const save = () => { PatOS.store.set('tttScore', scores); PatOS.store.set('tttPrefs', { mode, diff }); };
      const seg = (el, opts, cur, fn) => el.replaceChildren(...opts.map(([v, l]) => h('button', { class: v === cur ? 'on' : '', role: 'tab', 'aria-selected': String(v === cur), onclick: () => fn(v) }, T(l))));
      function drawSegs() {
        seg(modeSeg, [['cpu', 'vs Computer'], ['friend', '2 Players']], mode, (v) => { mode = v; save(); drawSegs(); games = 0; reset(); });
        seg(diffSeg, [['easy', 'Easy'], ['smart', 'Smart'], ['hard', 'Unbeatable']], diff, (v) => { diff = v; save(); drawSegs(); reset(); });
        diffSeg.style.display = mode === 'cpu' ? '' : 'none';
      }
      const names = () => (mode === 'cpu' ? { X: T('You'), O: T('Computer') } : { X: T('Player X'), O: T('Player O') });
      function drawScore() {
        const s = scores[mode], n = names();
        const col = (p, label, v) => h('div', { class: 'ttx-sc' + (p ? ' ' + p : '') + (p && !over && turn === p ? ' turn' : '') }, h('b', {}, String(v)), h('span', {}, label));
        score.replaceChildren(col('X', n.X, s.X), col('', T('Draws'), s.D), col('O', n.O, s.O));
      }
      function draw() {
        cells.forEach((c, i) => {
          const v = board[i];
          if (v && !c.querySelector('.ttx-mark')) c.replaceChildren(mark(v)); else if (!v && c.firstChild) c.replaceChildren();
          c.classList.toggle('win', !!(over && over.line && over.line.includes(i)));
          c.setAttribute('aria-disabled', String(!!v || !!over || (mode === 'cpu' && turn === 'O')));
          c.setAttribute('aria-label', (v ? v : T('Empty')) + ', ' + T('row') + ' ' + (Math.floor(i / 3) + 1) + ' ' + T('column') + ' ' + (i % 3 + 1));
        });
        const old = grid.querySelector('.ttx-strike'); if (old && !(over && over.line)) old.remove();
        if (over && over.line && !old) grid.appendChild(strike(over.line));
        const n = names();
        status.textContent = over ? (over.p === 'draw' ? T('It’s a draw.') : mode === 'cpu' ? T(over.p === 'X' ? 'You win!' : 'The computer wins.') : T('{n} wins!').replace('{n}', n[over.p]))
          : mode === 'cpu' ? T(turn === 'X' ? 'Your turn' : 'The computer is thinking…') : T('{n}’s turn').replace('{n}', n[turn]);
        grid.classList.toggle('over', !!over);
        drawScore();
      }
      function reset() {
        clearTimeout(thinking); board = Array(9).fill(null); over = null;
        starter = games++ === 0 ? 'X' : (starter === 'X' ? 'O' : 'X'); turn = starter;
        grid.querySelector('.ttx-strike') && grid.querySelector('.ttx-strike').remove();
        cells.forEach((c) => c.replaceChildren());
        draw(); if (mode === 'cpu' && turn === 'O') cpu();
      }
      function human(i) { if (mode === 'cpu' && turn === 'O') return; place(i); }
      function place(i) {
        if (over || board[i]) return;
        board[i] = turn; PatOS.sound && PatOS.sound.tone && PatOS.sound.tone(turn === 'X' ? 600 : 800, 0.06, { vol: 0.06 });
        const w = winner(board);
        if (w) {
          over = w; scores[mode][w.p === 'draw' ? 'D' : w.p]++; save();
          if (mode === 'cpu' && PatOS.gc) PatOS.gc.report('tictactoe', { win: w.p === 'X' });
          if (w.p !== 'draw' && PatOS.sound && PatOS.sound.pop) PatOS.sound.pop();
          draw(); return;
        }
        turn = turn === 'X' ? 'O' : 'X'; draw();
        if (mode === 'cpu' && turn === 'O') cpu();
      }
      function cpu() {
        thinking = setTimeout(() => {
          const empty = board.map((v, j) => (v ? -1 : j)).filter((j) => j >= 0); if (!empty.length || over) return;
          const rand = diff === 'easy' ? 0.7 : diff === 'smart' ? 0.22 : 0;
          const pick = Math.random() < rand ? empty[Math.floor(Math.random() * empty.length)] : (empty.length === 9 ? [0, 2, 4, 6, 8][Math.floor(Math.random() * 5)] : minimax(board.slice(), 'O', 'O', 0).i);
          place(pick);
        }, 380);
      }
      // keys: 1–9 as on a number pad, arrows move between cells, N new game
      const PAD = { 7: 0, 8: 1, 9: 2, 4: 3, 5: 4, 6: 5, 1: 6, 2: 7, 3: 8 };
      const onKey = (e) => {
        if (PatOS.wm.active !== win || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
        if (PAD[e.key] != null) { e.preventDefault(); human(PAD[e.key]); return; }
        if (e.key === 'n' || e.key === 'N') { e.preventDefault(); reset(); return; }
        const at = cells.indexOf(document.activeElement); if (at < 0) return;
        const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key]; if (mv == null) return;
        e.preventDefault(); e.stopPropagation(); let j = at + mv; if (j < 0 || j > 8 || (Math.abs(mv) === 1 && Math.floor(j / 3) !== Math.floor(at / 3))) return;
        cells[j].focus();
      };
      document.addEventListener('keydown', onKey);
      win.on('closed', () => { clearTimeout(thinking); document.removeEventListener('keydown', onKey); });
      win.ttt = { place: human, reset, get board() { return board.slice(); }, get turn() { return turn; }, get over() { return over; } };
      drawSegs(); reset();
    }
  });
})();
