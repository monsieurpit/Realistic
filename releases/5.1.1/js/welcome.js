/* The Welcome of PatOS's first start (4.1, used by js/setup.js): "welcome", then "bienvenue", drawn one stroke at a time
   like a tube of light inside the Liquid Glass card. Then it flows away along the same strokes and the other word is drawn,
   until Get Started.
   - The letters are PatOS's own: single strokes on a grid (baseline 100, x-height 60, ascender 30), round ends, no font and
     no image, so they look the same on every device and work offline.
   - Three layers make the tube: a soft glow, the colored glass (blue to violet to pink, the colours of PatOS's seal) and a
     thin highlight along its upper edge; a bright tip rides the stroke being drawn.
   - Reduce Motion: the words are shown whole and cross-fade. */
(function () {
  'use strict';
  const GLYPH = {
    w: (x) => [['M', x, 60, 'L', x + 13, 100, 'L', x + 26, 66, 'L', x + 39, 100, 'L', x + 52, 60], 52],
    e: (x) => [['M', x + 3, 80, 'L', x + 40, 80, 'A', 20, 20, 0, 1, 0, x + 35.3, 92.9], 40],
    l: (x) => [['M', x, 30, 'L', x, 90, 'Q', x, 100, x + 9, 100], 9],
    c: (x) => [['M', x + 35.3, 67.1, 'A', 20, 20, 0, 1, 0, x + 35.3, 92.9], 36],
    o: (x) => [['M', x + 20, 60, 'A', 20, 20, 0, 1, 0, x + 20.01, 60], 40],
    m: (x) => [['M', x, 60, 'L', x, 100], ['M', x, 73, 'A', 13, 13, 0, 0, 1, x + 26, 73, 'L', x + 26, 100], ['M', x + 26, 73, 'A', 13, 13, 0, 0, 1, x + 52, 73, 'L', x + 52, 100], 52],
    b: (x) => [['M', x, 30, 'L', x, 100], ['M', x, 80, 'A', 20, 20, 0, 1, 1, x + 40, 80, 'A', 20, 20, 0, 1, 1, x, 80], 40],
    i: (x) => [['M', x, 60, 'L', x, 100], ['M', x, 43, 'L', x, 43.01], 0],
    n: (x) => [['M', x, 60, 'L', x, 100], ['M', x, 76, 'A', 16, 16, 0, 0, 1, x + 32, 76, 'L', x + 32, 100], 32],
    v: (x) => [['M', x, 60, 'L', x + 18, 100, 'L', x + 36, 60], 36],
    u: (x) => [['M', x, 60, 'L', x, 84, 'A', 16, 16, 0, 0, 0, x + 32, 84], ['M', x + 32, 60, 'L', x + 32, 100], 32]
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); Object.keys(attrs || {}).forEach((k) => e.setAttribute(k, attrs[k])); return e; };
  function word(text) { // -> { strokes: ['d', ...], width }
    let x = 0; const strokes = [];
    [...text].forEach((ch, i) => { const g = GLYPH[ch](x); const w = g.pop(); g.forEach((cmd) => strokes.push(cmd.join(' '))); x += w + (i < text.length - 1 ? 15 : 0); });
    return { strokes, width: x };
  }
  /* draws in `stage`, writes each word's line in `sub`; returns stop() */
  function mount(stage, sub, opts) {
    const still = !!opts.still;
    const WORDS = opts.lang === 'fr' ? ['bienvenue', 'welcome'] : ['welcome', 'bienvenue'];
    const W = Math.ceil(Math.max(...WORDS.map((w) => word(w).width))) + 24, svg = sv('svg', { class: 'su-ink', viewBox: '0 20 ' + W + ' 96', role: 'img', 'aria-label': 'Welcome · Bienvenue' });
    const gid = 'suInk' + Math.random().toString(36).slice(2, 7);
    const defs = sv('defs'); const grad = sv('linearGradient', { id: gid, gradientUnits: 'userSpaceOnUse', x1: '0', y1: '30', x2: String(W), y2: '100' });
    [['0', '#5ac8fa'], ['.45', '#7d5cff'], ['1', '#ff4fa0']].forEach(([o, col]) => grad.appendChild(sv('stop', { offset: o, 'stop-color': col })));
    defs.appendChild(grad); svg.appendChild(defs);
    // three layers make the tube: a soft glow, the colored glass, and a thin highlight along its top edge
    const glow = sv('g', { class: 'su-ink-glow', stroke: 'url(#' + gid + ')' }), body = sv('g', { class: 'su-ink-body', stroke: 'url(#' + gid + ')' }), shine = sv('g', { class: 'su-ink-shine' });
    const tip = sv('circle', { class: 'su-ink-tip', r: '4.5', cx: '-20', cy: '-20' });
    svg.append(glow, body, shine, tip);
    stage.appendChild(svg);
    const SUBS = { welcome: 'Welcome to PatOS', bienvenue: 'Bienvenue dans PatOS' };
    let alive = true, n = 0, raf = 0; const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(() => alive && fn(), ms));
    function lay(text) {
      [glow, body, shine].forEach((g) => { g.innerHTML = ''; });
      const wd = word(text), dx = (W - wd.width) / 2;
      [glow, body, shine].forEach((g) => g.setAttribute('transform', 'translate(' + dx.toFixed(1) + ' 0)'));
      tip.setAttribute('transform', 'translate(' + dx.toFixed(1) + ' 0)');
      sub.textContent = SUBS[text]; sub.lang = text === 'welcome' ? 'en' : 'fr';
      return wd.strokes.map((d) => { const ps = [glow, body, shine].map((g) => { const p = sv('path', { d, pathLength: '1' }); g.appendChild(p); return p; }); return { ps, len: ps[1].getTotalLength ? ps[1].getTotalLength() : 60 }; });
    }
    function draw(text) {
      const strokes = lay(text);
      sub.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 0.75, transform: 'none' }], { duration: 700, delay: 300, fill: 'both', easing: 'ease-out' });
      if (still) { svg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, fill: 'both' }); later(() => { svg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'both' }); sub.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 500, fill: 'both' }); later(nextWord, 520); }, 3200); return; }
      svg.getAnimations && svg.getAnimations().forEach((a) => a.cancel());
      const total = strokes.reduce((a, s) => a + s.len, 0), DUR = 2300; let t0 = 0; const plan = [];
      strokes.forEach((s) => {
        const d = Math.max(140, DUR * s.len / total);
        s.ps.forEach((p) => { p.style.strokeDasharray = '1 2'; p.animate([{ strokeDashoffset: 1, opacity: 0 }, { strokeDashoffset: 0.99, opacity: 1, offset: 0.02 }, { strokeDashoffset: 0, opacity: 1 }], { duration: d, delay: t0, fill: 'both', easing: 'cubic-bezier(.45,.05,.35,1)' }); }); // (hidden until its turn: a round end would show as a dot)
        plan.push({ p: s.ps[1], from: t0, d, len: s.len }); t0 += d + 40;
      });
      // the bright tip rides the stroke being drawn
      const start = performance.now();
      const ride = (now) => {
        if (!alive) return; const t = now - start; const cur = plan.find((x) => t >= x.from && t < x.from + x.d);
        if (cur) { const k = (t - cur.from) / cur.d, e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; const pt = cur.p.getPointAtLength(cur.len * e); tip.setAttribute('cx', pt.x.toFixed(2)); tip.setAttribute('cy', pt.y.toFixed(2)); tip.style.opacity = '1'; }
        else tip.style.opacity = '0';
        if (t < t0 + 60) raf = requestAnimationFrame(ride); else tip.style.opacity = '0';
      };
      raf = requestAnimationFrame(ride);
      // hold, then the glass flows away along the same strokes (from where it started) and the next word comes
      later(() => {
        strokes.forEach((s, i) => s.ps.forEach((p) => p.animate([{ strokeDashoffset: 0, opacity: 1 }, { strokeDashoffset: -0.99, opacity: 1, offset: 0.97 }, { strokeDashoffset: -1, opacity: 0 }], { duration: 650, delay: i * 22, fill: 'both', easing: 'cubic-bezier(.55,0,.75,.2)' })));
        sub.animate([{ opacity: 0.75 }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 450, fill: 'both' });
        later(nextWord, 650 + strokes.length * 22 + 120);
      }, t0 + 1700);
    }
    function nextWord() { n++; draw(WORDS[n % 2]); }
    draw(WORDS[0]);
    return () => { alive = false; cancelAnimationFrame(raf); timers.forEach(clearTimeout); };
  }

  PatOS.welcomeInk = { mount, word, GLYPH };
})();
