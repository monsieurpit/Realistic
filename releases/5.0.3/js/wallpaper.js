/* PatOS wallpapers: procedural 2D art + live three.js 3D wallpapers */
(function () {
  'use strict';
  const { $ } = PatOS;

  const PALETTES = {
    // Daylight (5.0, the starting wallpaper): a bridge over a strait in fog, always dark; "Daylight" follows the time of day
    daylight:      { name: 'Daylight', daylight: true, variant: 'auto', dark: true },
    daylightDay:   { name: 'Daylight Blue Hour', daylight: true, variant: 'day', dark: true },
    daylightDusk:  { name: 'Daylight Dusk', daylight: true, variant: 'dusk', dark: true },
    daylightNight: { name: 'Daylight Night', daylight: true, variant: 'night', dark: true },
    // Lumen (the PatOS signature): liquid light, folded like satin, painted pixel by pixel. "Lumen" follows the time of day
    lumen:       { name: 'Lumen', lumen: true, variant: 'auto', dark: true },
    lumenDawn:   { name: 'Lumen Dawn', lumen: true, variant: 'dawn', dark: true },
    lumenDay:    { name: 'Lumen Day', lumen: true, variant: 'day', dark: false },
    lumenDusk:   { name: 'Lumen Dusk', lumen: true, variant: 'dusk', dark: true },
    lumenNight:  { name: 'Lumen Night', lumen: true, variant: 'night', dark: true },
    // calm sculpted sheets (painted by paintFolds): Fold follows light and dark mode, Dusk stays violet
    fold:      { name: 'Fold', fold: true, variant: 'auto', dark: true },
    dusk:      { name: 'Dusk', fold: true, variant: 'dusk', dark: true },
    // premium (painted by paintSilk below): ribbons of silk lit from above, with grain and a vignette
    silk:      { name: 'Silk', silk: true, dark: true, base: ['#06060b', '#0e0b1c', '#04040a'],
      glows: [[.72, .28, .55, '#3b2bff', .35], [.2, .8, .5, '#0a5cff', .25]],
      ribbons: [{ y: .30, amp: .10, thick: .30, col: '#5a3cff', hi: '#e2d8ff', ph: .4 }, { y: .55, amp: .12, thick: .34, col: '#1f5bff', hi: '#cfe6ff', ph: 2.1 }, { y: .78, amp: .08, thick: .22, col: '#a32cff', hi: '#ffd8ff', ph: 4.0 }] },
    obsidian:  { name: 'Obsidian', silk: true, dark: true, base: ['#020203', '#09090d', '#020203'],
      glows: [[.5, .55, .6, '#2a2a3a', .4]],
      ribbons: [{ y: .52, amp: .14, thick: .26, col: '#2c2c3a', hi: '#f0f0ff', ph: 1.2 }, { y: .70, amp: .06, thick: .10, col: '#1c1c26', hi: '#a9a9c8', ph: 3.3 }] },
    embersilk: { name: 'Flame', silk: true, dark: true, base: ['#0a0403', '#160705', '#060202'],
      glows: [[.25, .3, .5, '#ff4a12', .3], [.8, .75, .5, '#c2185b', .28]],
      ribbons: [{ y: .34, amp: .11, thick: .30, col: '#ff5a1f', hi: '#ffe0bf', ph: .9 }, { y: .62, amp: .10, thick: .30, col: '#c81d5e', hi: '#ffc2d6', ph: 2.8 }] },
    glacier:   { name: 'Glacier', silk: true, dark: false, base: ['#eaf2ff', '#d5e5fb', '#f2f5fb'],
      glows: [[.3, .25, .6, '#ffffff', .6], [.8, .7, .5, '#b9cfff', .4]],
      ribbons: [{ y: .36, amp: .10, thick: .30, col: '#8db6ff', hi: '#ffffff', ph: .3 }, { y: .64, amp: .11, thick: .30, col: '#b6a9ff', hi: '#ffffff', ph: 2.4 }] },
    dune:      { name: 'Dune', silk: true, dark: false, base: ['#f7e8d8', '#efd3ba', '#e8c2a5'],
      glows: [[.7, .2, .6, '#fff6ea', .7], [.2, .8, .5, '#f0b9a0', .35]],
      ribbons: [{ y: .40, amp: .09, thick: .32, col: '#dcae88', hi: '#fff6ec', ph: 1.6 }, { y: .70, amp: .10, thick: .30, col: '#d89582', hi: '#fff0ea', ph: 3.6 }] },
    sonora:   { name: 'Sonora',   base: ['#1b0f3b', '#3a1c71', '#0b1a4a'], bands: ['#7b2ff7', '#f107a3', '#3a86ff', '#ff6ec7', '#5f0f9e'], dark: true },
    monterra: { name: 'Monterra', base: ['#2b0a2f', '#7a1d3a', '#ff6a3d'], bands: ['#ff9a3c', '#ff3d68', '#a4133c', '#ffd166', '#6a0d52'], dark: true },
    aurora:   { name: 'Aurora',   base: ['#020b1c', '#05263b', '#0b0423'], bands: ['#00f5a0', '#00d9f5', '#7f5af0', '#2cb67d', '#00a6fb'], dark: true },
    sunrise:  { name: 'Sunrise',  base: ['#ffd6a5', '#ffadad', '#fdffb6'], bands: ['#ff8fab', '#ffc6ff', '#ffb703', '#fb6f92', '#ffd166'], dark: false },
    ocean:    { name: 'Ocean',    base: ['#03045e', '#023e8a', '#0077b6'], bands: ['#00b4d8', '#48cae4', '#0096c7', '#90e0ef', '#023e8a'], dark: true },
    mint:     { name: 'Mint',     base: ['#e0fff4', '#e8e4ff', '#d8f3ff'], bands: ['#9bf6ff', '#bdb2ff', '#caffbf', '#a0c4ff', '#ffc6ff'], dark: false },
    midnight: { name: 'Midnight', base: ['#050508', '#0d1020', '#06060c'], bands: ['#1f2a5a', '#2d1b4e', '#14325c', '#3b1f5f', '#0f3d5e'], dark: true },
    ember:    { name: 'Ember',    base: ['#140400', '#3a0a00', '#1a0500'], bands: ['#ff4800', '#ff8500', '#ffaa00', '#c1121f', '#ff6d00'], dark: true }
  };
  const LIVE = {
    nebula:   { name: 'Nebula',   live: true, fallback: 'sonora' },
    waves:    { name: 'Dot Waves', live: true, fallback: 'ocean' },
    crystals: { name: 'Crystals', live: true, fallback: 'aurora' },
    tunnel:   { name: 'Warp',     live: true, fallback: 'midnight' }
  };

  function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  function hash(str) { let x = 2166136261; for (const c of str) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; }

  /* Silk: ribbons of fabric lit from above. A ribbon is ~70 fine strands laid side by side; each strand's color comes from
     where it sits across the ribbon (a specular highlight near its upper edge, shade in the fold below, soft edges), and the
     ribbon's width swells and pinches along its length, so the strands cross and the fabric seems to twist. Then an ambient
     glow, a vignette and fine grain. Painted once per size and kept (see drawStatic). */
  const mixc = (a, b, t) => { const p = (c) => [1, 3, 5].map((i) => parseInt(c.substr(i, 2), 16)); const x = p(a), y = p(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  function paintSilk(ctx, p, w, hgt, r) {
    const g = ctx.createLinearGradient(0, 0, w * .4, hgt);
    p.base.forEach((c, i) => g.addColorStop(i / (p.base.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hgt);
    p.glows.forEach(([x, y, rad, col, a]) => {
      const rg = ctx.createRadialGradient(x * w, y * hgt, 0, x * w, y * hgt, rad * Math.max(w, hgt));
      rg.addColorStop(0, col + Math.round(a * 255).toString(16).padStart(2, '0')); rg.addColorStop(1, col + '00');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, hgt);
    });
    const N = 72, step = Math.max(6, w / 220);
    try { ctx.filter = `blur(${Math.max(.4, w / 2600).toFixed(2)}px)`; } catch (e) {}
    ctx.globalCompositeOperation = p.dark ? 'screen' : 'source-over';
    p.ribbons.forEach((rb, ri) => {
      const f1 = 1.1 + r() * .8, f2 = 2.3 + r() * 1.4, tw = 1.6 + r() * 1.2;
      const centre = (x) => hgt * rb.y + Math.sin(x / w * Math.PI * f1 + rb.ph) * hgt * rb.amp + Math.sin(x / w * Math.PI * f2 + rb.ph * 1.7) * hgt * rb.amp * .35;
      const width = (x) => hgt * rb.thick * (.55 + .45 * Math.sin(x / w * Math.PI * tw + rb.ph * 2.3)); // swells and pinches: the twist
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const hl = Math.exp(-Math.pow((t - .3) / .085, 2)), sh = Math.exp(-Math.pow((t - .74) / .16, 2)), edge = Math.pow(Math.sin(Math.PI * t), .7);
        ctx.strokeStyle = mixc(mixc(rb.col, rb.hi, Math.min(1, hl * .95)), p.dark ? '#000000' : '#5a4636', sh * (p.dark ? .55 : .25));
        ctx.globalAlpha = edge * (p.dark ? .5 : .55); ctx.lineWidth = Math.max(1, hgt * rb.thick / N * 1.8);
        ctx.beginPath();
        for (let x = -step * 2; x <= w + step * 2; x += step) { const y = centre(x) + (t - .5) * width(x); x === -step * 2 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    // vignette: the corners fall off, so the light sits in the middle of the screen
    const v = ctx.createRadialGradient(w / 2, hgt * .45, Math.min(w, hgt) * .3, w / 2, hgt / 2, Math.max(w, hgt) * .78);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, p.dark ? 'rgba(0,0,0,.55)' : 'rgba(90,60,40,.16)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .55; ctx.fillStyle = grainPattern(ctx, r); ctx.fillRect(0, 0, w, hgt); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  /* Fold: a few large sheets laid over each other in long, calm curves, lit from the upper right. Each sheet is one smooth
     gradient (lighter where it turns toward the light, deeper where it falls away), a soft rim of light along its edge, and a
     soft shadow on the sheet behind it. No strands or fine lines: the calm comes from big shapes and gentle light. */
  const FOLDS = {
    dark: { dark: true, bg: ['#0a0b12', '#151829', '#07080d'], glow: [.8, .08, 'rgba(160,140,255,.32)'], sheets: ['#14172a', '#1c2038', '#252a48', '#30365c', '#3e4573'], rim: [222, 214, 255], shade: 'rgba(0,0,0,.65)' },
    light: { dark: false, bg: ['#f3ece3', '#e8ddd0', '#dacfbf'], glow: [.8, .08, 'rgba(255,255,255,.85)'], sheets: ['#e0d4c5', '#e8dfd3', '#efe8de', '#f6f1ea', '#fcfaf6'], rim: [255, 255, 255], shade: 'rgba(110,84,58,.26)' },
    dusk: { dark: true, bg: ['#0c0a1d', '#191237', '#090716'], glow: [.76, .12, 'rgba(176,120,255,.3)'], sheets: ['#1f1942', '#292055', '#35296a', '#433382', '#5541a0'], rim: [232, 216, 255], shade: 'rgba(4,0,18,.6)' }
  };

  /* Lumen: domain-warped noise (a field folded into itself twice) gives flowing, silky shapes; read as a height field it is
     lit like satin (soft shade, a sheen and a specular glint), then colored along a four-color ramp. Painted at a quarter
     size (smooth by nature) and drawn up, then light streaks, a vignette and grain at full size. About 0.2 s, once; kept. */
  const LUMEN = {
    night: { ramp: ['#03030c', '#140f45', '#4a24c9', '#2fc6ff', '#e9f3ff'], glow: '#6d4bff', dark: true },
    dawn:  { ramp: ['#120818', '#4b1650', '#d2457a', '#ff9d6b', '#fff0dc'], glow: '#ff7a8a', dark: true },
    day:   { ramp: ['#0b2f78', '#1d6bff', '#46c8ff', '#b9ecff', '#ffffff'], glow: '#8fd8ff', dark: false },
    dusk:  { ramp: ['#08020f', '#3a0b4d', '#b4167a', '#ff5a5f', '#ffd29a'], glow: '#ff3d8b', dark: true }
  };
  function lumenVariant(p) {
    if (p.variant !== 'auto') return p.variant;
    const hr = new Date().getHours();
    return hr >= 5 && hr < 9 ? 'dawn' : hr >= 9 && hr < 17 ? 'day' : hr >= 17 && hr < 21 ? 'dusk' : 'night';
  }
  function noise2(seed) {
    const P = new Uint8Array(512), r = rng(seed); const b = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    for (let i = 0; i < 512; i++) P[i] = b[i & 255];
    const G = new Float32Array(256); for (let i = 0; i < 256; i++) G[i] = r();
    const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      const a = G[P[P[X] + Y]], b2 = G[P[P[X + 1] + Y]], c = G[P[P[X] + Y + 1]], d = G[P[P[X + 1] + Y + 1]];
      return a + (b2 - a) * u + (c - a) * v + (a - b2 - c + d) * u * v; };
    return (x, y) => { let s = 0, a = .5; for (let o = 0; o < 4; o++) { s += a * n(x, y); x = x * 2.02 + 17.3; y = y * 2.03 + 9.1; a *= .38; } return s / .8; };
  }
  const hex3 = (c) => [1, 3, 5].map((i) => parseInt(c.substr(i, 2), 16));
  function paintLumen(ctx, p, w, hgt, seed) {
    const L = LUMEN[lumenVariant(p)], ramp = L.ramp.map(hex3), fbm = noise2(seed);
    const cw = Math.max(160, Math.min(900, Math.round(w / 2.5))), ch = Math.max(100, Math.round(cw * hgt / w)), asp = cw / ch;
    const F = new Float32Array(cw * ch), Q = new Float32Array(cw * ch);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const x = i / cw * .95 * asp, y = j / ch * .95;
      const qx = fbm(x, y), qy = fbm(x + 5.2, y + 1.3);
      const rx = fbm(x + 2.2 * qx + 1.7, y + 2.2 * qy + 9.2), ry = fbm(x + 2.2 * qx + 8.3, y + 2.2 * qy + 2.8);
      const k = j * cw + i; F[k] = fbm(x + 2.4 * rx, y + 2.4 * ry); Q[k] = Math.hypot(qx, qy);
    }
    let lo = 1, hi = 0; for (let k = 0; k < F.length; k++) { if (F[k] < lo) lo = F[k]; if (F[k] > hi) hi = F[k]; }
    const sc = 1 / Math.max(.001, hi - lo), off = document.createElement('canvas'); off.width = cw; off.height = ch;
    const oc = off.getContext('2d'), img = oc.createImageData(cw, ch), D = img.data;
    const lx = -.45, ly = -.62, lz = .64; // light from the upper left
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const k = j * cw + i, f = (F[k] - lo) * sc;
      const fx = (F[j * cw + Math.min(cw - 1, i + 1)] - F[j * cw + Math.max(0, i - 1)]) * sc * cw * .05;
      const fy = (F[Math.min(ch - 1, j + 1) * cw + i] - F[Math.max(0, j - 1) * cw + i]) * sc * ch * .05 * asp;
      const nl = 1 / Math.hypot(fx, fy, 1), nx = -fx * nl, ny = -fy * nl, nz = nl;
      const dif = Math.max(0, nx * lx + ny * ly + nz * lz);
      const hz = nz + lz, hl = 1 / Math.hypot(nx * 0 + lx, ly, hz) , spec = Math.pow(Math.max(0, (nx * lx + ny * ly + nz * hz) * hl), 70);
      // the ramp: depth (f, curved toward the dark end so most of the screen stays calm) plus a lift from the folds
      const bx = i / cw, by = j / ch, band = by - (.92 - bx * .78 - .16 * Math.sin(bx * 3.4 + 1.1)), M = Math.exp(-band * band / .055);
      let t = (Math.pow(f, 1.3) * .62 + .14) * (.28 + .9 * M) + Math.min(1, Q[k] * .9) * .16 + (dif - .6) * .25; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const seg = t * (ramp.length - 1), s0 = Math.min(ramp.length - 2, Math.floor(seg)), u = seg - s0, A = ramp[s0], B = ramp[s0 + 1];
      const shade = .6 + .5 * dif, sheen = (spec * (L.dark ? 200 : 110) + Math.pow(dif, 8) * 22) * (.25 + .75 * M);
      const o = k * 4;
      D[o] = Math.min(255, (A[0] + (B[0] - A[0]) * u) * shade + sheen); D[o + 1] = Math.min(255, (A[1] + (B[1] - A[1]) * u) * shade + sheen); D[o + 2] = Math.min(255, (A[2] + (B[2] - A[2]) * u) * shade + sheen); D[o + 3] = 255;
    }
    oc.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(off, 0, 0, w, hgt);
    // a soft bloom of the brightest light
    try { ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = L.dark ? .22 : .12; ctx.filter = `blur(${Math.round(w / 50)}px)`; ctx.drawImage(off, 0, 0, w, hgt); ctx.restore(); } catch (e) { ctx.restore(); }
    const g = ctx.createRadialGradient(w * .3, hgt * .2, 0, w * .3, hgt * .2, Math.max(w, hgt) * .7);
    g.addColorStop(0, L.glow + '30'); g.addColorStop(1, L.glow + '00'); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, hgt); ctx.globalCompositeOperation = 'source-over';
    const v = ctx.createRadialGradient(w / 2, hgt * .45, Math.min(w, hgt) * .35, w / 2, hgt / 2, Math.max(w, hgt) * .8);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, L.dark ? 'rgba(0,0,0,.5)' : 'rgba(10,40,90,.18)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = L.dark ? .22 : .16; ctx.fillStyle = grainPattern(ctx, rng(seed)); ctx.fillRect(0, 0, w, hgt); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  /* Daylight (5.0, the starting wallpaper): a suspension bridge across a strait, fog low on the water, headlands behind it.
     Always dark, so it is easy on the eyes. The bridge is a small 3D model (stepped towers, portals, deck, main cables and
     hangers) seen through a pinhole camera and lit by one light; the hills are height fields lit by the same light; the water
     mirrors the towers. Its blue hour, dusk and night follow the time of day. Painted once per size; kept (see drawStatic). */
  const DAYLIGHT = {
    day:   { sky: ['#0a1428', '#16294a', '#2d4a70', '#5b7393'], sun: [.84, .2, '#d8e6ff', .16], haze: '#3a5274', water: ['#3c5576', '#182a46', '#08111f'],
             hill: ['#0e1a2c', '#2b4060'], fog: [150, 172, 200], fogA: .55, bridge: '#a33a2a', L: [.3, .65, -.7], amb: .32, dif: .75, cloud: [140, 165, 200] },
    dusk:  { sky: ['#0b0f24', '#251f45', '#6b3c55', '#c26a4e'], sun: [.86, .565, '#ffc98a', .5], haze: '#7a4a52', water: ['#9a5a4c', '#3a2a44', '#0b0d1e'],
             hill: ['#120f22', '#46304a'], fog: [214, 160, 150], fogA: .6, bridge: '#a8332a', L: [.9, .2, .1], amb: .22, dif: .95, cloud: [220, 130, 120] },
    night: { sky: ['#02040b', '#050b1c', '#0d1832', '#1b2748'], sun: [.16, .14, '#dfe7ff', .12], haze: '#141f3a', water: ['#1a2848', '#0a1328', '#03060f'],
             hill: ['#04070f', '#121a32'], fog: [92, 106, 140], fogA: .5, bridge: '#8a2c24', L: [.2, -.3, -.93], amb: .24, dif: .75, cloud: [60, 75, 110], lamps: true }
  };
  function daylightVariant(p) {
    if (p.variant !== 'auto') return p.variant;
    const hr = new Date().getHours();
    return hr >= 8 && hr < 17 ? 'day' : (hr >= 17 && hr < 21) || (hr >= 5 && hr < 8) ? 'dusk' : 'night';
  }
  function paintDaylight(ctx, p, w, hgt, seed) {
    const V = DAYLIGHT[daylightVariant(p)], fbm = noise2(seed), r = rng(seed);
    const tall = w < hgt, hz = hgt * .58, f = tall ? hgt * .95 : Math.max(w, hgt * 1.6) * .9, cx = tall ? w * .45 + .46 * f : w / 2, camH = 90; // (upright phones: the near tower, tall)
    const rgb = (c) => (typeof c === 'string' ? hex3(c) : c), css = (c, a) => { c = rgb(c); return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a == null ? 1 : a})`; };
    const lerp3 = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const S = Math.min(w / 2560, hgt / 1600) || 1; // (sizes in pixels were chosen at 2560 wide)

    // 1. the sky, the sun's glow and a few long, thin clouds
    const sky = ctx.createLinearGradient(0, 0, 0, hz);
    V.sky.forEach((c, i) => sky.addColorStop(i / (V.sky.length - 1), c)); ctx.fillStyle = sky; ctx.fillRect(0, 0, w, hz + 2);
    const [sx, sy, sc, sa] = V.sun, gx = sx * w, gy = sy * hgt;
    const glow = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(w, hgt) * .55);
    glow.addColorStop(0, css(sc, sa)); glow.addColorStop(.25, css(sc, sa * .35)); glow.addColorStop(1, css(sc, 0));
    ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = glow; ctx.fillRect(0, 0, w, hz + 2); ctx.globalCompositeOperation = 'source-over';
    if (V.lamps) { for (let i = 0; i < 260; i++) { const x = r() * w, y = Math.pow(r(), 1.6) * hz * .8, a = (.25 + r() * .6) * (1 - y / hz); ctx.fillStyle = `rgba(230,236,255,${a.toFixed(2)})`; ctx.fillRect(x, y, S * (r() < .1 ? 2.2 : 1.3), S * (r() < .1 ? 2.2 : 1.3)); } }
    const lw = Math.max(80, Math.round(w / 6)), lh = Math.max(50, Math.round(hz / 6)), cl = document.createElement('canvas'); cl.width = lw; cl.height = lh;
    { const g = cl.getContext('2d'), im = g.createImageData(lw, lh), D = im.data, cc = V.cloud;
      for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) { const x = i / lw, y = j / lh; const n = fbm(x * 1.6 + 3, y * 14 + 1.7);
        const a = sm(.6, .8, n) * sm(.15, .45, y) * (1 - sm(.6, .9, y)) * .22; const o = (j * lw + i) * 4; D[o] = cc[0]; D[o + 1] = cc[1]; D[o + 2] = cc[2]; D[o + 3] = a * 255; }
      g.putImageData(im, 0, 0); }
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cl, 0, 0, w, hz);

    // 2. headlands: a long ridge behind the far tower on the right, a low one far away on the left. Their slopes are a height
    //    field lit by the same light as the bridge, so they read as land, not cut paper.
    const hillW = Math.max(160, Math.round(w / 3)), hillH = Math.max(60, Math.round(hgt * .3 / 3));
    const hH = Math.min(hgt, w / 1.25), ridge = (X) => hz - hH * (sm(.5, 1.05, X) * .15 + sm(.62, .8, X) * .02 + (fbm(X * 6 + 11, 2) - .5) * .035 * sm(.48, .7, X) + sm(.0, .45, 1 - X) * .018 * (1 - sm(.4, .55, X)) + (fbm(X * 9, 7) - .5) * .008);
    const top = hz - hgt * .3;
    { const hc = document.createElement('canvas'); hc.width = hillW; hc.height = hillH; const g = hc.getContext('2d'), im = g.createImageData(hillW, hillH), D = im.data;
      const H = (x, y) => fbm(x * 5, y * 4) + fbm(x * 16 + 4, y * 12) * .35; const L = V.L, a0 = rgb(V.hill[0]), a1 = rgb(V.hill[1]), hzc = rgb(V.haze);
      for (let j = 0; j < hillH; j++) for (let i = 0; i < hillW; i++) {
        const x = i / hillW, y = j / hillH, e = .004; const dx = (H(x + e, y) - H(x - e, y)) / (2 * e) * .09, dy = (H(x, y + e) - H(x, y - e)) / (2 * e) * .09;
        const nl = 1 / Math.hypot(dx, dy, 1), d = Math.max(0, (-dx * L[0] + dy * Math.max(.2, L[1]) * -1 + Math.abs(L[2]) + .4) * nl * .55);
        const c = lerp3(a0, a1, Math.min(1, d)), py = top + y * (hz - top), depth = sm(top, hz, py);
        const fogd = .12 + .3 * depth; const o = (j * hillW + i) * 4;
        D[o] = c[0] + (hzc[0] - c[0]) * fogd; D[o + 1] = c[1] + (hzc[1] - c[1]) * fogd; D[o + 2] = c[2] + (hzc[2] - c[2]) * fogd; D[o + 3] = 255; }
      g.putImageData(im, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.moveTo(0, hz + 2); for (let x = 0; x <= w; x += Math.max(2, w / 600)) ctx.lineTo(x, ridge(x / w)); ctx.lineTo(w, hz + 2); ctx.closePath(); ctx.clip();
      ctx.drawImage(hc, 0, top, w, hz - top + 2);
      // a soft rim where the light grazes the ridge
      ctx.strokeStyle = css(V.sun[2], .12); ctx.lineWidth = 3 * S; ctx.filter = `blur(${(2 * S).toFixed(1)}px)`; ctx.beginPath();
      for (let x = 0; x <= w; x += Math.max(2, w / 600)) ctx.lineTo(x, ridge(x / w) + 2 * S); ctx.stroke(); ctx.filter = 'none'; ctx.restore(); }

    // 3. the bridge, as a 3D model
    const ux = .62 / .9964, uz = .78 / .9964, px = uz, pz = -ux, T0x = -300, T0z = 650, SPAN = 1280;
    const W3 = (t, lat, y) => [T0x + ux * SPAN * t + px * lat, y, T0z + uz * SPAN * t + pz * lat];
    const proj = (P, m) => [cx + f * P[0] / P[2], hz - f * ((m ? -P[1] : P[1]) - camH) / P[2]];
    const Ln = Math.hypot(...V.L), L = V.L.map((v) => v / Ln), base = rgb(V.bridge), haze = rgb(V.haze);
    const faces = [];
    const shade = (n, z, tone) => { const d = Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]); const k = (V.amb + V.dif * d) * (tone || 1);
      const c = base.map((v) => Math.min(255, v * k + (d > .6 ? (d - .6) * 60 * V.dif : 0))); const a = 1 - Math.exp(-z / 5200); return lerp3(c, haze, a * .85); };
    // a box: t (along the bridge), half-length along it, lateral center, half-width across it, from y0 to y1
    const box = (t, ha, lat, hb, y0, y1, tone, col) => {
      const dt = ha / SPAN, C = (sa, sb, y) => W3(t + sa * dt, lat + sb * hb, y);
      const q = [[C(-1, -1, y0), C(-1, 1, y0), C(-1, 1, y1), C(-1, -1, y1), [-ux, 0, -uz]], [C(1, 1, y0), C(1, -1, y0), C(1, -1, y1), C(1, 1, y1), [ux, 0, uz]],
        [C(-1, 1, y0), C(1, 1, y0), C(1, 1, y1), C(-1, 1, y1), [px, 0, pz]], [C(1, -1, y0), C(-1, -1, y0), C(-1, -1, y1), C(1, -1, y1), [-px, 0, -pz]],
        [C(-1, -1, y1), C(-1, 1, y1), C(1, 1, y1), C(1, -1, y1), [0, 1, 0]], [C(-1, -1, y0), C(1, -1, y0), C(1, 1, y0), C(-1, 1, y0), [0, -1, 0]]];
      q.forEach((fc) => { const n = fc[4], pts = fc.slice(0, 4), m = pts.reduce((s, P) => [s[0] + P[0] / 4, s[1] + P[1] / 4, s[2] + P[2] / 4], [0, 0, 0]);
        if (n[0] * m[0] + n[1] * (m[1] - camH) + n[2] * m[2] >= 0) return; faces.push({ pts, n, z: Math.hypot(m[0], m[1] - camH, m[2]), tone, col }); });
    };
    // towers: two legs that step in as they rise (four stages), joined by portal beams
    [0, 1].forEach((tt) => {
      const st = [[0, 66, 9, 6.5], [66, 120, 8, 5.8], [120, 172, 7, 5.2], [172, 206, 6, 4.6], [206, 227, 5.2, 4]];
      [-15, 15].forEach((lat) => st.forEach(([y0, y1, a, b2]) => { box(tt, a, lat, b2, y0, y1); box(tt, a + .9, lat, b2 + .9, y1 - 1.6, y1, .82); }));
      [[56, 63, 1], [128, 136, .9], [170, 177, .9], [204, 211, .9], [219, 226, .95]].forEach(([y0, y1, tone]) => box(tt, 4, 0, 10.5, y0, y1, tone));
    });
    // the deck (road on top, a truss below), in short pieces so it sorts well against the towers
    for (let t = -.45; t < 2.8; t += t > 1.6 ? .05 : .018) { const hs = (t > 1.6 ? .025 : .009); box(t + hs, hs * SPAN, 0, 14, 64, 70, 1); box(t + hs, hs * SPAN, 0, 13, 57, 64, .62); }
    const deckTop = faces.filter((fc) => fc.n[1] === 1 && fc.pts[0][1] === 70); deckTop.forEach((fc) => { fc.col = lerp3('#3a3a40', haze, 1 - Math.exp(-fc.z / 5200)); });
    const fillFace = (g, fc, m) => { const P = fc.pts.map((Q) => proj(Q, m)); if (fc.pts.some((Q) => Q[2] < 40)) return; g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
      const c = fc.col || shade(fc.n, fc.z, fc.tone); let fill = css(c);
      if (!fc.col && fc.n[1] === 0) { const ys = P.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), hy = fc.pts.map((Q) => Q[1]), lo = Math.min(...hy), hi = Math.max(...hy);
        if (y1 - y0 > 2) { const gr = g.createLinearGradient(0, y1, 0, y0), k = (yy) => .62 + .5 * Math.pow(yy / 227, 1.3); gr.addColorStop(0, css(c.map((v) => v * k(lo)))); gr.addColorStop(1, css(c.map((v) => Math.min(255, v * k(hi))))); fill = gr; } }
      g.fillStyle = fill; g.fill(); g.strokeStyle = fill; g.lineWidth = .6; g.stroke(); };
    faces.sort((a, b) => b.z - a.z);
    // main cables: two, sagging between the towers and down to the anchorages beyond
    const cableY = (t) => (t >= 0 && t <= 1 ? 74 + 153 * Math.pow(2 * t - 1, 2) : t < 0 ? 68 + 159 * Math.pow(Math.max(0, (t + .3) / .3), 1.7) : 68 + 159 * Math.pow(Math.max(0, (1.3 - t) / .3), 1.7));
    const cables = (g, m, lat) => {
      const col = shade([px * Math.sign(lat), .4, pz * Math.sign(lat)], 1500, .85);
      for (let t = -.3; t < 1.3; t += .004) { const A = W3(t, lat, cableY(t)), B = W3(t + .004, lat, cableY(t + .004)); if (A[2] < 60) continue;
        const a = proj(A, m), b = proj(B, m); g.strokeStyle = css(col); g.lineWidth = Math.max(.9 * S, f * 1.1 / A[2]); g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.lineCap = 'butt';
      for (let t = -.29; t < 1.29; t += .011) { const y = cableY(t); if (y < 72 || (Math.abs(t) < .006) || Math.abs(t - 1) < .006) continue; const A = W3(t, lat, y), B = W3(t, lat, 70); if (A[2] < 60) continue;
        const a = proj(A, m), b = proj(B, m); g.strokeStyle = css(col, .7); g.lineWidth = Math.max(.5 * S, f * .35 / A[2]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
    };

    // 4. the water, with the bridge mirrored in it and a path of light under the sun
    const wat = ctx.createLinearGradient(0, hz, 0, hgt); V.water.forEach((c, i) => wat.addColorStop(i / (V.water.length - 1), c)); ctx.fillStyle = wat; ctx.fillRect(0, hz, w, hgt - hz);
    { const rc = document.createElement('canvas'); rc.width = w; rc.height = hgt; const g = rc.getContext('2d');
      faces.forEach((fc) => fillFace(g, fc, true)); cables(g, true, -14); cables(g, true, 14);
      ctx.save(); ctx.beginPath(); ctx.rect(0, hz, w, hgt - hz); ctx.clip(); ctx.globalAlpha = .16; ctx.filter = `blur(${(2.5 * S).toFixed(1)}px)`;
      const band = Math.max(2, Math.round(3 * S)); for (let y = Math.floor(hz); y < hgt; y += band) { const k = (y - hz) / (hgt - hz), off = Math.sin(y * .17 + k * 7) * (.6 + k * 5) * S; ctx.drawImage(rc, 0, y, w, band, off, y, w, band); }
      ctx.restore(); }
    { const sxp = V.lamps ? w * .5 : gx, cnt = Math.round(900 * (w / 2560)); ctx.save(); ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < cnt; i++) { const k = Math.pow(r(), 1.4), y = hz + 2 + k * (hgt - hz), spread = (40 + k * 520) * S * (V.lamps ? .6 : 1), x = sxp + (r() + r() + r() - 1.5) * spread;
        const a = (V.lamps ? .08 : .22) * (1 - k * .7) * V.sun[3] * 2.2; ctx.fillStyle = css(V.sun[2], Math.min(.6, a)); ctx.fillRect(x, y, (6 + r() * 26) * S * (.4 + k), Math.max(1, S * (.8 + k * 1.4))); }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.035)'; for (let i = 0; i < 260 * (w / 2560); i++) { const k = r(), y = hz + 2 + k * k * (hgt - hz); ctx.fillRect(r() * w, y, (20 + r() * 80) * S * (.3 + k), Math.max(1, S)); } }

    // 5. far parts of the bridge, the fog bank, then the near parts and the cables
    const low = (fc) => fc.pts.every((Q) => Q[1] <= 57) && !fc.col, far = faces.filter(low), near = faces.filter((fc) => !low(fc));
    far.forEach((fc) => fillFace(ctx, fc));
    const fogLayer = (y0, y1, amt, sx0) => { const fw = Math.max(120, Math.round(w / 5)), fh = Math.max(24, Math.round((y1 - y0) / 5)), fc = document.createElement('canvas'); fc.width = fw; fc.height = fh;
      const g = fc.getContext('2d'), im = g.createImageData(fw, fh), D = im.data, col = V.fog, lit = rgb(V.sun[2]);
      for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const x = i / fw, y = j / fh, n = fbm(x * 2.4 + sx0, y * 1.4 + sx0 * .3);
        const a = sm(.3, .62, n + y * .15) * sm(0, .45, y) * (1 - sm(.7, 1, y)) * amt * (.35 + .65 * sm(.15, .8, x)); const hl = (1 - y) * .35;
        const o = (j * fw + i) * 4; D[o] = col[0] + (lit[0] - col[0]) * hl; D[o + 1] = col[1] + (lit[1] - col[1]) * hl; D[o + 2] = col[2] + (lit[2] - col[2]) * hl; D[o + 3] = a * 255; }
      g.putImageData(im, 0, 0); ctx.save(); ctx.filter = `blur(${(3 * S).toFixed(1)}px)`; ctx.drawImage(fc, 0, y0, w, y1 - y0); ctx.restore(); };
    fogLayer(hz - hgt * .02, hz + hgt * .09, V.fogA * 1.6, 2);
    near.forEach((fc) => fillFace(ctx, fc));
    cables(ctx, false, -14); cables(ctx, false, 14);

    // night: lamps along the road and the red lights on top of the towers
    if (V.lamps) { ctx.save(); ctx.globalCompositeOperation = 'screen';
      const dot = (P, rad, c, a) => { if (P[2] < 60) return; const [x, y] = proj(P), rr = Math.max(.9 * S, f * rad / P[2]); const g = ctx.createRadialGradient(x, y, 0, x, y, rr * 4); g.addColorStop(0, css(c, a)); g.addColorStop(.25, css(c, a * .45)); g.addColorStop(1, css(c, 0)); ctx.fillStyle = g; ctx.fillRect(x - rr * 4, y - rr * 4, rr * 8, rr * 8); };
      for (let t = -.4; t < 1.7; t += .022) [-13, 13].forEach((lat) => dot(W3(t, lat, 75), .55, '#ffcf8a', .75));
      [0, 1].forEach((tt) => [-15, 15].forEach((lat) => dot(W3(tt, lat, 229), .9, '#ff4a3a', .9)));
      ctx.restore(); }

    // 6. a gentle vignette and grain, like the other PatOS wallpapers
    const v = ctx.createRadialGradient(w * .5, hgt * .45, Math.min(w, hgt) * .3, w / 2, hgt / 2, Math.max(w, hgt) * .8);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = v; ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = .18; ctx.fillStyle = grainPattern(ctx, r); ctx.fillRect(0, 0, w, hgt); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  const vkey = (p) => (!p ? '' : p.fold ? '|' + foldVariant(p) : p.lumen ? '|' + lumenVariant(p) : p.daylight ? '|' + daylightVariant(p) : '');
  function foldVariant(p) { return p.variant === 'auto' ? (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark') : p.variant; }
  function paintFolds(ctx, p, w, hgt, r) {
    const f = FOLDS[foldVariant(p)];
    const bg = ctx.createLinearGradient(0, 0, w * .4, hgt);
    f.bg.forEach((c, i) => bg.addColorStop(i / (f.bg.length - 1), c));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, hgt);
    const gl = ctx.createRadialGradient(w * f.glow[0], hgt * f.glow[1], 0, w * f.glow[0], hgt * f.glow[1], Math.max(w, hgt) * .75);
    gl.addColorStop(0, f.glow[2]); gl.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 0, w, hgt);
    const N = f.sheets.length, step = Math.max(2, w / 220);
    for (let i = 0; i < N; i++) {
      // each sheet's edge: a long diagonal sweep with one or two slow waves along it
      const y0 = hgt * (.06 + i * .19), slope = -.38 - r() * .12, a1 = hgt * (.09 + r() * .07), f1 = 1.1 + r() * .7, ph1 = r() * 6.28, a2 = hgt * (.025 + r() * .03), f2 = 2.6 + r() * 1.2, ph2 = r() * 6.28;
      const edge = (x) => y0 + slope * (x - w / 2) * (hgt / w) + a1 * Math.sin(x / w * Math.PI * f1 + ph1) + a2 * Math.sin(x / w * Math.PI * f2 + ph2);
      let lo = Infinity, hi = -Infinity; for (let x = 0; x <= w; x += step) { const y = edge(x); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const shape = () => { ctx.beginPath(); ctx.moveTo(-step, edge(-step)); for (let x = 0; x <= w + step; x += step) ctx.lineTo(x, edge(x)); ctx.lineTo(w + step, hgt + 10); ctx.lineTo(-step, hgt + 10); ctx.closePath(); };
      const col = f.sheets[i], g = ctx.createLinearGradient(w, lo, w * .2, hi + hgt * .55);
      g.addColorStop(0, mixc(col, f.dark ? '#ffffff' : '#ffffff', f.dark ? .1 : .45)); g.addColorStop(.3, col); g.addColorStop(1, mixc(col, f.dark ? '#000000' : '#8a7058', f.dark ? .45 : .16));
      // the soft shadow this sheet casts on the one behind it
      ctx.save(); ctx.shadowColor = f.shade; ctx.shadowBlur = hgt * .07; ctx.shadowOffsetY = -hgt * .012; ctx.fillStyle = g; shape(); ctx.fill(); ctx.restore();
      // a rim of light along the edge, fading into the sheet
      // (one wide stroke, softened by a blur and clipped to the sheet: a smooth band of light, no stepped lines)
      ctx.save(); shape(); ctx.clip();
      ctx.filter = `blur(${Math.max(1, hgt * .014).toFixed(1)}px)`;
      ctx.strokeStyle = `rgba(${f.rim[0]},${f.rim[1]},${f.rim[2]},${f.dark ? .16 : .5})`; ctx.lineWidth = hgt * .045; ctx.beginPath();
      for (let x = -step; x <= w + step; x += step) { const y = edge(x) + hgt * .012; x === -step ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
      ctx.filter = 'none'; ctx.restore();
    }
    const v = ctx.createRadialGradient(w * .55, hgt * .4, Math.min(w, hgt) * .35, w / 2, hgt / 2, Math.max(w, hgt) * .8);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, f.dark ? 'rgba(0,0,0,.45)' : 'rgba(90,64,40,.1)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, hgt);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = f.dark ? .35 : .25; ctx.fillStyle = grainPattern(ctx, r); ctx.fillRect(0, 0, w, hgt); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function paint(canvas, id, w, hgt) {
    const p = PALETTES[id] || PALETTES.sonora;
    if (p.daylight) { canvas.width = w; canvas.height = hgt; paintDaylight(canvas.getContext('2d'), p, w, hgt, hash('daylight')); return; }
    if (p.lumen) { canvas.width = w; canvas.height = hgt; paintLumen(canvas.getContext('2d'), p, w, hgt, hash('lumen' + (p.seed || ''))); return; }
    if (p.fold) { canvas.width = w; canvas.height = hgt; paintFolds(canvas.getContext('2d'), p, w, hgt, rng(hash(id))); return; }
    if (p.silk) { canvas.width = w; canvas.height = hgt; paintSilk(canvas.getContext('2d'), p, w, hgt, rng(hash(id))); return; }
    canvas.width = w; canvas.height = hgt;
    const ctx = canvas.getContext('2d');
    const r = rng(hash(id));
    const g = ctx.createLinearGradient(0, 0, w, hgt);
    p.base.forEach((c, i) => g.addColorStop(i / (p.base.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, hgt);
    const blur = Math.round(Math.min(w, hgt) / 18);
    // soft glows
    for (let i = 0; i < 5; i++) {
      const x = r() * w, y = r() * hgt, rad = (0.3 + r() * 0.5) * Math.max(w, hgt);
      const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, p.bands[i % p.bands.length] + 'aa'); rg.addColorStop(1, p.bands[i % p.bands.length] + '00');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, hgt);
    }
    // flowing bands
    try { ctx.filter = `blur(${blur}px)`; } catch (e) {}
    for (let b = 0; b < 6; b++) {
      const col = p.bands[b % p.bands.length];
      const yBase = hgt * (0.25 + b * 0.12 + r() * 0.08);
      const amp = hgt * (0.08 + r() * 0.14), freq = 1 + r() * 2.2, phase = r() * Math.PI * 2, thick = hgt * (0.08 + r() * 0.12);
      const grad = ctx.createLinearGradient(0, yBase - amp, w, yBase + amp);
      grad.addColorStop(0, col + '00'); grad.addColorStop(0.3 + r() * 0.3, col + 'dd'); grad.addColorStop(1, col + '22');
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let x = -40; x <= w + 40; x += 20) { const y = yBase + Math.sin((x / w) * Math.PI * freq + phase) * amp; x === -40 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      for (let x = w + 40; x >= -40; x -= 20) { const y = yBase + thick + Math.sin((x / w) * Math.PI * freq + phase + 0.6) * amp * 0.8; ctx.lineTo(x, y); }
      ctx.closePath(); ctx.fill();
    }
    ctx.filter = 'none';
    // subtle grain: one small noise tile, repeated (touching every pixel one by one took over a second on a modest laptop)
    ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = grainPattern(ctx, r); ctx.fillRect(0, 0, w, hgt); ctx.globalCompositeOperation = 'source-over';
  }
  let grainTile = null;
  function grainPattern(ctx, r) {
    if (!grainTile) { grainTile = document.createElement('canvas'); grainTile.width = grainTile.height = 96; const g = grainTile.getContext('2d'); const img = g.createImageData(96, 96); for (let i = 0; i < img.data.length; i += 4) { const v = 118 + Math.floor(r() * 20); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; } g.putImageData(img, 0, 0); }
    return ctx.createPattern(grainTile, 'repeat');
  }

  const thumbCache = {};
  function thumb(id0) {
    const id = id0, tk = id0 + vkey(PALETTES[id0]);
    const pk = !LIVE[id0] && prePossible() && preKey(id0); if (pk) return preURL(pk, true);
    if (thumbCache[tk]) return thumbCache[tk];
    const c = document.createElement('canvas');
    const src = LIVE[id] ? LIVE[id].fallback : id;
    paint(c, src, 192, 120);
    if (LIVE[id]) decorateThumb(c, id);
    return (thumbCache[tk] = c.toDataURL('image/jpeg', 0.85));
  }
  function decorateThumb(c, id) {
    const ctx = c.getContext('2d'); const r = rng(hash(id + 'x'));
    if (id === 'nebula') { ctx.fillStyle = '#05010f'; ctx.fillRect(0, 0, c.width, c.height); for (let i = 0; i < 600; i++) { const a = r() * Math.PI * 6, d = r() * 55; ctx.fillStyle = `hsla(${260 + d * 2},90%,${60 + r() * 30}%,.9)`; ctx.fillRect(96 + Math.cos(a + d / 12) * d * 1.4, 60 + Math.sin(a + d / 12) * d * 0.6, 1.3, 1.3); } }
    if (id === 'waves') { ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, c.width, c.height); for (let z = 0; z < 22; z++) for (let x = 0; x < 40; x++) { const px = x * 5 + (z % 2) * 2, py = 40 + z * 3.6 + Math.sin(x * 0.4 + z * 0.5) * 5; ctx.fillStyle = `hsla(${190 + z * 3},90%,${45 + z * 1.5}%,.9)`; ctx.fillRect(px, py, 1.4, 1.4); } }
    if (id === 'crystals') { for (let i = 0; i < 9; i++) { ctx.fillStyle = `hsla(${160 + i * 20},80%,60%,.55)`; const x = r() * 192, y = r() * 120, s = 10 + r() * 18; ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.8, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s * 0.8, y); ctx.fill(); } }
    if (id === 'tunnel') { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); for (let i = 0; i < 260; i++) { const a = r() * Math.PI * 2, d = 4 + r() * 100; ctx.strokeStyle = `hsla(${200 + r() * 120},90%,70%,.8)`; ctx.beginPath(); ctx.moveTo(96 + Math.cos(a) * d, 60 + Math.sin(a) * d); ctx.lineTo(96 + Math.cos(a) * d * 1.25, 60 + Math.sin(a) * d * 1.25); ctx.stroke(); } }
  }

  /* ---------- live 3D wallpaper ---------- */
  let three = null;
  // the 3D wallpaper pauses during drags (window moves and resizes, the selection box, files) and Dock magnification, and
  // goes on from the same moment ~0.3 s after they stop (see the render loop below)
  let holdUntil = 0;
  const hold = (ms) => { holdUntil = Math.max(holdUntil, performance.now() + (typeof ms === 'number' && ms > 0 ? ms : 300)); };
  // (5.0) it also holds still while a window opens, closes or shrinks into the Dock, Mission Control comes and goes, or a panel
  // slides in: those moves are short, and frames spent on the wallpaper then are frames the move does not get
  if (PatOS.on) { [['wm:open', 450], ['wm:close', 400], ['wm:minimize', 550], ['mission:enter', 500]].forEach(([ev, ms]) => PatOS.on(ev, () => hold(ms))); PatOS.on('shell:motion', (ms) => hold(+ms || 400)); }
  document.addEventListener('pointermove', (e) => { if (e.buttons || (e.target && e.target.closest && e.target.closest('#dock'))) hold(); }, { passive: true, capture: true });
  function stop3D() {
    if (!three) return;
    cancelAnimationFrame(three.raf);
    three.dispose && three.dispose();
    three.renderer.dispose();
    // give the graphics memory back right away instead of waiting for the browser to clean up
    try { three.renderer.forceContextLoss(); } catch (e) {}
    three = null;
    // a canvas whose context was let go can't draw again, so the next start gets a fresh one
    const old = $('#wallpaper3d'); if (old) { const fresh = old.cloneNode(false); fresh.classList.remove('on'); old.replaceWith(fresh); }
  }
  function start3D(id) {
    stop3D();
    if (!PatOS.has3D) return false;
    const canvas = $('#wallpaper3d');
    let renderer;
    try { renderer = PatOS.makeRenderer(canvas, { antialias: false }); } catch (e) { return false; }
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 500);
    const low = PatOS.settings.quality3d === 'low';
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => { mouse.tx = (e.clientX / innerWidth - 0.5) * 2; mouse.ty = (e.clientY / innerHeight - 0.5) * 2; };
    window.addEventListener('pointermove', onMove);
    let update = () => {};
    const disposables = [];

    if (id === 'nebula') {
      renderer.setClearColor(0x05010f, 1);
      const N = low ? 14000 : 32000, arms = 4;
      const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      const inner = new THREE.Color('#ffd1f5'), outer = new THREE.Color('#3a5bff'), mid = new THREE.Color('#b84dff');
      for (let i = 0; i < N; i++) {
        const rad = Math.pow(Math.random(), 1.6) * 26;
        const branch = ((i % arms) / arms) * Math.PI * 2, spin = rad * 0.32;
        const rx = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * (1 + rad * 0.25);
        const ry = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * (0.6 + rad * 0.06);
        const rz = Math.pow(Math.random(), 3) * (Math.random() < 0.5 ? 1 : -1) * (1 + rad * 0.25);
        pos[i * 3] = Math.cos(branch + spin) * rad + rx; pos[i * 3 + 1] = ry; pos[i * 3 + 2] = Math.sin(branch + spin) * rad + rz;
        const c = inner.clone().lerp(rad < 9 ? mid : outer, Math.min(1, rad / 18));
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({ size: 0.09, sizeAttenuation: true, vertexColors: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      const galaxy = new THREE.Points(geo, mat); galaxy.rotation.x = 0.35; scene.add(galaxy);
      // background stars
      const S = low ? 1500 : 4000, sp = new Float32Array(S * 3);
      for (let i = 0; i < S; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(80 + Math.random() * 120); sp.set([v.x, v.y, v.z], i * 3); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.5, color: 0xffffff, transparent: true, opacity: 0.8 })); scene.add(stars);
      // glowing core sprite
      const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d');
      const rg = gx.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,220,255,1)'); rg.addColorStop(0.2, 'rgba(220,120,255,.5)'); rg.addColorStop(1, 'rgba(80,0,160,0)');
      gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
      const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false }));
      core.scale.set(18, 18, 1); scene.add(core);
      disposables.push(geo, mat, sg);
      camera.position.set(0, 9, 30);
      update = (t) => {
        galaxy.rotation.y = t * 0.035; stars.rotation.y = t * 0.004;
        camera.position.x += (mouse.x * 6 - camera.position.x) * 0.03;
        camera.position.y += (9 - mouse.y * 4 - camera.position.y) * 0.03;
        camera.lookAt(0, 0, 0);
      };
    } else if (id === 'waves') {
      renderer.setClearColor(0x020617, 1);
      const W = low ? 120 : 200, D = low ? 70 : 110;
      const pos = new Float32Array(W * D * 3);
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const i = (z * W + x) * 3; pos[i] = (x - W / 2) * 0.5; pos[i + 1] = 0; pos[i + 2] = (z - D / 2) * 0.5; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() } },
        vertexShader: `uniform float uTime; uniform vec2 uMouse; varying float vH; varying float vD;
          void main(){ vec3 p = position;
            float d = length(p.xz - uMouse*vec2(25.0,12.0));
            p.y = sin(p.x*0.18 + uTime*0.9)*1.6 + cos(p.z*0.22 + uTime*0.7)*1.4 + sin(d*0.35 - uTime*2.0)*0.9*exp(-d*0.05);
            vH = p.y; vec4 mv = modelViewMatrix*vec4(p,1.0); vD = -mv.z;
            gl_PointSize = 90.0 / vD; gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `varying float vH; varying float vD;
          void main(){ vec2 c = gl_PointCoord-0.5; float a = smoothstep(0.5,0.1,length(c));
            vec3 col = mix(vec3(0.1,0.45,1.0), vec3(0.95,0.3,1.0), clamp(vH*0.25+0.5,0.0,1.0));
            gl_FragColor = vec4(col, a*clamp(1.4-vD/70.0,0.0,1.0)); }`
      });
      scene.add(new THREE.Points(geo, mat)); disposables.push(geo, mat);
      camera.position.set(0, 7, 24); camera.lookAt(0, 0, 0);
      update = (t) => {
        mat.uniforms.uTime.value = t; mat.uniforms.uMouse.value.set(mouse.x, mouse.y);
        camera.position.x += (mouse.x * 3 - camera.position.x) * 0.02; camera.lookAt(0, 0, -4);
      };
    } else if (id === 'crystals') {
      renderer.setClearColor(0x04121a, 1);
      scene.fog = new THREE.Fog(0x04121a, 18, 60);
      scene.add(new THREE.AmbientLight(0x406080, 1.2));
      const l1 = new THREE.PointLight(0x00f5a0, 220, 80); l1.position.set(10, 10, 10); scene.add(l1);
      const l2 = new THREE.PointLight(0x7f5af0, 220, 80); l2.position.set(-12, -6, 6); scene.add(l2);
      const l3 = new THREE.DirectionalLight(0xffffff, 0.8); l3.position.set(0, 10, 5); scene.add(l3);
      const geos = [new THREE.IcosahedronGeometry(1, 0), new THREE.OctahedronGeometry(1, 0), new THREE.TetrahedronGeometry(1, 0), new THREE.DodecahedronGeometry(1, 0)];
      const items = [];
      const count = low ? 26 : 50;
      for (let i = 0; i < count; i++) {
        const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.45 + Math.random() * 0.35, 0.7, 0.55), metalness: 0.6, roughness: 0.15, flatShading: true, transparent: true, opacity: 0.92 });
        const mesh = new THREE.Mesh(geos[i % geos.length], m);
        mesh.position.set((Math.random() - 0.5) * 50, (Math.random() - 0.5) * 30, -Math.random() * 40);
        const s = 0.5 + Math.random() * 1.8; mesh.scale.setScalar(s);
        mesh.userData = { rx: (Math.random() - 0.5) * 0.01, ry: (Math.random() - 0.5) * 0.012, fy: Math.random() * 6, y0: mesh.position.y };
        scene.add(mesh); items.push(mesh); disposables.push(m);
      }
      geos.forEach((g) => disposables.push(g));
      camera.position.set(0, 0, 18);
      update = (t) => {
        items.forEach((m) => { m.rotation.x += m.userData.rx; m.rotation.y += m.userData.ry; m.position.y = m.userData.y0 + Math.sin(t * 0.5 + m.userData.fy) * 0.8; });
        camera.position.x += (mouse.x * 4 - camera.position.x) * 0.03; camera.position.y += (-mouse.y * 3 - camera.position.y) * 0.03; camera.lookAt(0, 0, -10);
      };
    } else if (id === 'tunnel') {
      renderer.setClearColor(0x000000, 1);
      const N = low ? 2500 : 6000;
      const pos = new Float32Array(N * 6), col = new Float32Array(N * 6);
      const speeds = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 18, z = -Math.random() * 200;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        pos.set([x, y, z, x, y, z - 2], i * 6);
        const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.3, 0.9, 0.65);
        col.set([c.r, c.g, c.b, 0, 0, 0], i * 6); speeds[i] = 0.6 + Math.random();
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending });
      const lines = new THREE.LineSegments(geo, mat); scene.add(lines); disposables.push(geo, mat);
      camera.position.set(0, 0, 5);
      update = (t, dt) => {
        const p = geo.attributes.position.array;
        for (let i = 0; i < N; i++) {
          const k = i * 6, v = speeds[i] * dt * 40;
          p[k + 2] += v; p[k + 5] += v;
          if (p[k + 2] > 6) { p[k + 2] -= 200; p[k + 5] -= 200; }
          p[k + 5] = p[k + 2] - 1.5 - speeds[i] * 2;
        }
        geo.attributes.position.needsUpdate = true;
        lines.rotation.z = t * 0.05;
        camera.position.x += (mouse.x * 2 - camera.position.x) * 0.04; camera.position.y += (-mouse.y * 2 - camera.position.y) * 0.04;
        camera.lookAt(0, 0, -50);
      };
    }

    const resize = () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
    resize(); window.addEventListener('resize', resize);
    canvas.classList.add('on');
    let last = performance.now(), t = 0, acc = 0, pend = 0;
    /* How often the 3D wallpaper draws. Every frame it draws, everything see-through over it (the Dock, widgets, menus, titlebars)
       has to be filtered again, which is most of what PatOS costs to draw. So: 60 frames a second only with High quality; 30 with
       Balanced and Low (the wallpapers drift slowly, 30 looks the same); 10 while PatOS is not the window you are using (it keeps
       moving, but nobody is looking at it closely); none while a maximized window covers it (see js/shell.js). */
    const frameMs = () => (!document.hasFocus() ? 100 : PatOS.settings.quality3d === 'high' && !PatOS.weakDevice ? 0 : 1000 / 30);
    three = { renderer, raf: 0, paused: false };
    const loop = (now) => {
      three.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (three.paused || document.hidden) return;
      // while something is being dragged or the Dock is magnifying, the picture holds still: each wallpaper frame makes the
      // graphics chip filter every glass surface again, and that work is better spent on the thing that is moving
      if (now < holdUntil) return;
      // frames that are skipped still count as time, so the wallpaper moves at the same speed whatever the frame rate
      pend += dt; const fm = frameMs(); if (fm) { acc += dt * 1000; if (acc < fm - 2) return; acc = 0; }
      const step = Math.min(0.15, pend); pend = 0;
      mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
      t += PatOS.settings.reduceMotion ? step * 0.2 : step;
      if (!renderer.gpuReady()) return; // the graphics chip is still busy with the last frame
      update(t, step); renderer.paced(scene, camera);
    };
    three.raf = PatOS.proc ? PatOS.proc.sys('wallpaperd', () => requestAnimationFrame(loop)) : requestAnimationFrame(loop); // (its frames are measured as wallpaperd: js/process.js)
    three.dispose = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('resize', resize); disposables.forEach((d) => d.dispose()); };
    return true;
  }

  /* ---------- (5.0) Daylight, moving (Settings › Wallpaper › Animate Daylight; off unless turned on) ----------
     The painted picture stays as it is; a light layer over it moves three things: the water (strips of the picture shift a
     little, so the reflections ripple), a band of fog drifting slowly across the strait, and at night the road lamps
     flickering and the red lights on the towers fading in and out. 2D only, at most 24 frames a second (fewer while PatOS is not
     the window you are using). It holds still while something is dragged or a window moves, and while a window covers the
     desktop; it doesn't run on weak devices, with Low quality, or with Reduce Motion. */
  let dl = null;
  const dlCam = (w, hgt) => { // (the same camera and bridge as paintDaylight)
    const tall = w < hgt, hz = hgt * .58, f = tall ? hgt * .95 : Math.max(w, hgt * 1.6) * .9, cx = tall ? w * .45 + .46 * f : w / 2, camH = 90;
    const ux = .62 / .9964, uz = .78 / .9964, px = uz, pz = -ux;
    const W3 = (t, lat, y) => [-300 + ux * 1280 * t + px * lat, y, 650 + uz * 1280 * t + pz * lat];
    const proj = (P) => [cx + f * P[0] / P[2], hz - f * (P[1] - camH) / P[2], f / P[2]];
    return { hz, f, W3, proj };
  };
  function stopDaylight() { if (!dl) return; cancelAnimationFrame(dl.raf); window.removeEventListener('resize', dl.onResize); dl.canvas.remove(); dl = null; }
  function startDaylight(id) {
    stopDaylight();
    const p = PALETTES[id];
    if (!p || !p.daylight || !PatOS.settings.daylightLive || PatOS.safeBoot || PatOS.weakDevice || PatOS.settings.quality3d === 'low' || PatOS.settings.reduceMotion || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return false;
    const base = $('#wallpaper'); if (!base) return false;
    const canvas = document.createElement('canvas'); canvas.id = 'wp-daylight'; canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    base.after(canvas);
    const V = DAYLIGHT[daylightVariant(p)], ctx = canvas.getContext('2d'), r = rng(hash('daylight-live'));
    let G = null;
    const build = () => {
      const iw = innerWidth, ih = innerHeight; canvas.width = iw; canvas.height = ih;
      // where the painting is on screen: painted at the screen's size, or the 2560×1600 picture drawn to cover it
      const pic = preFits() && !!preKey(id), Wp = pic ? 2560 : iw, Hp = pic ? 1600 : ih, s = pic ? Math.max(iw / Wp, ih / Hp) : 1, ox = (iw - Wp * s) / 2, oy = (ih - Hp * s) / 2;
      const C = dlCam(Wp, Hp), X = (x) => ox + x * s, Y = (y) => oy + y * s;
      const hz = Y(C.hz), fogY0 = Y(C.hz - Hp * .02), fogY1 = Y(C.hz + Hp * .09);
      // the fog: a strip of soft noise that repeats seamlessly from left to right, drifted by moving where it's drawn
      const fbm = noise2(hash('daylight-fog')), fw = Math.max(200, Math.round(iw / 3)), fh = Math.max(20, Math.round((fogY1 - fogY0) / 3)), fogC = document.createElement('canvas'); fogC.width = fw; fogC.height = fh;
      { const g = fogC.getContext('2d'), im = g.createImageData(fw, fh), D = im.data, col = V.fog, P = 3; const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
        for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) { const x = i / fw, y = j / fh, n = fbm(x * P, y * 1.6 + 4) * (1 - x) + fbm((x - 1) * P, y * 1.6 + 4) * x;
          const a = sm(.4, .68, n) * sm(0, .5, y) * (1 - sm(.65, 1, y)); const o = (j * fw + i) * 4; D[o] = col[0]; D[o + 1] = col[1]; D[o + 2] = col[2]; D[o + 3] = a * 255; }
        g.putImageData(im, 0, 0); }
      // sparkles on the water: under the sun (or, at night, under the bridge lamps)
      const sunX = V.lamps ? X(Wp * .5) : X(V.sun[0] * Wp), sp = [];
      for (let i = 0; i < Math.round(110 * Math.min(2, iw / 1440)); i++) { const k = Math.pow(r(), 1.4), spread = (40 + k * 520) * (iw / 2560) * (V.lamps ? .7 : 1);
        sp.push({ x: sunX + (r() + r() + r() - 1.5) * spread, y: hz + 3 + k * (ih - hz), w: (5 + r() * 18) * (.5 + k) * (iw / 1440), ph: r() * 6.28, sp: .6 + r() * 1.4, a: (1 - k * .75) }); }
      // the night lights, where the painter put them
      const lamps = [], tops = [];
      if (V.lamps) { for (let t = -.4; t < 1.7; t += .022) [-13, 13].forEach((lat) => { const q = C.proj(C.W3(t, lat, 75)); if (q[2] > 0) lamps.push([X(q[0]), Y(q[1]), Math.max(.9, .55 * q[2] * s), r() * 6.28]); });
        [0, 1].forEach((tt) => [-15, 15].forEach((lat) => { const q = C.proj(C.W3(tt, lat, 229)); tops.push([X(q[0]), Y(q[1]), Math.max(1.2, .9 * q[2] * s)]); })); }
      // what is NOT water below the horizon: the deck (its underside is a straight line on screen) and the towers down to the water
      const line = (lat) => { const A = C.proj(C.W3(-.45, lat, 56)), B = C.proj(C.W3(2.8, lat, 56)); const ax = X(A[0]), ay = Y(A[1]), bx = X(B[0]), by = Y(B[1]); const k = (by - ay) / ((bx - ax) || 1); return (x) => ay + (x - ax) * k; };
      const dA = line(14), dB = line(-14), deckY = (x) => Math.max(dA(x), dB(x));
      const towers = [0, 1].map((tt) => { let x0 = Infinity, x1 = -Infinity, yb = -Infinity; [-24, 24].forEach((lat) => [-10, 10].forEach((da) => [0, 70].forEach((yy) => { const q = C.proj(C.W3(tt + da / 1280, lat, yy)); x0 = Math.min(x0, X(q[0])); x1 = Math.max(x1, X(q[0])); if (yy === 0) yb = Math.max(yb, Y(q[1])); }))); return [x0 - 2, x1 + 2, yb + 2]; });
      G = { iw, ih, hz, fogY0, fogY1, fogC, sp, lamps, tops, deckY, towers };
    };
    build();
    const onResize = PatOS.debounce(build, 250); window.addEventListener('resize', onResize);
    let last = performance.now(), t = 0, acc = 0;
    dl = { canvas, raf: 0, paused: false, onResize };
    const draw = () => {
      const { iw, ih, hz, fogY0, fogY1, fogC, sp, lamps, tops, deckY, towers } = G; ctx.clearRect(0, 0, iw, ih);
      // 1. the water ripples: strips of the water below the horizon, each shifted a pixel or two, slowly (never the bridge itself)
      const bw = base.width, bh = base.height, kx = bw / iw, ky = bh / ih, band = 3, STEP = 24;
      for (let y = Math.ceil(hz) + 1; y < ih; y += band) { const d = (y - hz) / (ih - hz), off = Math.sin(y * .09 - t * 1.1) * (.4 + d * 2.2) + Math.sin(y * .023 + t * .45) * d * 1.2;
        let run = -1;
        for (let x = 0; x <= iw; x += STEP) {
          const water = x < iw && y > deckY(x + STEP / 2) + 3 && !towers.some(([a, b2, yb]) => y < yb && x + STEP > a && x < b2);
          if (water && run < 0) run = x; else if (!water && run >= 0) { ctx.drawImage(base, run * kx, y * ky, (x - run) * kx, band * ky, run + off, y, x - run, band); run = -1; }
        } }
      // 2. sparkles that come and go
      ctx.globalCompositeOperation = 'lighter';
      const sc = rgbS(V.sun[2]);
      sp.forEach((q) => { const a = Math.pow(Math.max(0, Math.sin(t * q.sp + q.ph)), 3) * q.a * (V.lamps ? .18 : .32) * Math.min(1, V.sun[3] * 3); if (a < .01) return; ctx.fillStyle = `rgba(${sc},${a.toFixed(3)})`; ctx.fillRect(q.x + Math.sin(t * .3 + q.ph) * 3, q.y, q.w, 1.2); });
      ctx.globalCompositeOperation = 'source-over';
      // 3. the fog drifting right to left (two layers at two speeds), fading out toward the near tower
      const fw = (fogY1 - fogY0) * fogC.width / fogC.height * 1.0, segW = Math.max(iw, fw);
      [[.55, 6, .5], [.35, 11, .8]].forEach(([alpha, speed, yo]) => { const x0 = -((t * speed * (iw / 1440)) % segW); ctx.globalAlpha = alpha * V.fogA; for (let x = x0; x < iw; x += segW) ctx.drawImage(fogC, x, fogY0 + yo * 4, segW, fogY1 - fogY0); });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'destination-out'; const m = ctx.createLinearGradient(0, 0, iw, 0); m.addColorStop(0, 'rgba(0,0,0,.85)'); m.addColorStop(.2, 'rgba(0,0,0,.55)'); m.addColorStop(.6, 'rgba(0,0,0,0)'); ctx.fillStyle = m; ctx.fillRect(0, fogY0 - 2, iw, fogY1 - fogY0 + 4 + 8);
      ctx.globalCompositeOperation = 'source-over';
      // 4. night: lamps flicker a little; the red lights on the towers breathe
      if (lamps.length) { ctx.globalCompositeOperation = 'lighter';
        const glow = (x, y, rr, c, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, rr * 4); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(.3, `rgba(${c},${a * .35})`); g.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = g; ctx.fillRect(x - rr * 4, y - rr * 4, rr * 8, rr * 8); };
        lamps.forEach(([x, y, rr, ph]) => { const f = .5 + .5 * Math.sin(t * 7 + ph * 3) * Math.sin(t * 2.3 + ph); glow(x, y, rr, '255,207,138', (.06 + .05 * f).toFixed(3)); });
        const b = .5 + .5 * Math.sin(t * 2.2); tops.forEach(([x, y, rr]) => glow(x, y, rr * (1 + b * .4), '255,74,58', (.25 + .55 * b).toFixed(3)));
        ctx.globalCompositeOperation = 'source-over'; }
    };
    const rgbS = (c) => hex3(c).join(',');
    const loop = (now) => {
      dl.raf = requestAnimationFrame(loop);
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      if (dl.paused || document.hidden || now < holdUntil) return;
      acc += dt * 1000; const fm = document.hasFocus() ? 1000 / 24 : 1000 / 8; if (acc < fm - 2) return; t += acc / 1000; acc = 0;
      draw();
    };
    dl.raf = PatOS.proc ? PatOS.proc.sys('wallpaperd', () => requestAnimationFrame(loop)) : requestAnimationFrame(loop);
    return true;
  }

  /* How light the wallpaper is under the menu bar and under the Dock. Liquid Glass uses it so the menu bar's words are dark
     over a light picture and white over a dark one, whatever the theme (html[data-wp-top] / [data-wp-bottom], css/glass.css).
     Read once each time the wallpaper is drawn, from a few pixels: nothing runs in the background. */
  function readTone(c) {
    try {
      if (!c.width || !c.height) return;
      const s = document.createElement('canvas'); s.width = 48; s.height = 32;
      const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 48, 32);
      const band = (y0, y1) => {
        const d = x.getImageData(0, y0, 48, Math.max(1, y1 - y0)).data; let sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
          sum += 0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]);
        }
        return sum / (d.length / 4);
      };
      const topRows = Math.max(1, Math.round(32 * 34 / Math.max(1, innerHeight)));
      // 0.3 relative luminance: white text and black text have about the same contrast against it
      const root = document.documentElement;
      root.dataset.wpTop = band(0, topRows) > 0.3 ? 'light' : 'dark';
      root.dataset.wpBottom = band(32 - Math.max(2, topRows * 3), 32) > 0.3 ? 'light' : 'dark';
      // the picture as a whole (Liquid Glass takes its words and body from it, not from light or dark mode: css/glass.css)
      root.dataset.wpTone = band(0, 32) > 0.3 ? 'light' : 'dark';
      // how busy the picture is: the average jump in brightness between neighbouring pixels (smooth gradients are near 0,
      // photos of leaves or text are high). Glass that holds words thickens a little over busy pictures (css/glass.css).
      const d = x.getImageData(0, 0, 48, 32).data, L = new Float32Array(48 * 32);
      for (let i = 0; i < L.length; i++) L[i] = (d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 + d[i * 4 + 2] * 0.0722) / 255;
      let edge = 0, n = 0;
      for (let y = 0; y < 31; y++) for (let x2 = 0; x2 < 47; x2++) { const i = y * 48 + x2; edge += Math.abs(L[i] - L[i + 1]) + Math.abs(L[i] - L[i + 48]); n += 2; }
      if (edge / n > 0.06) root.dataset.wpBusy = '1'; else delete root.dataset.wpBusy;
    } catch (e) { /* a picture the browser won't let PatOS read: the theme decides instead */ delete document.documentElement.dataset.wpTop; delete document.documentElement.dataset.wpBottom; delete document.documentElement.dataset.wpTone; delete document.documentElement.dataset.wpBusy; }
  }

  /* (4.4) the heavy looks (Silk, Lumen's four times of day, Fold's three) are painted once, on the owner's Mac, by
     scripts/render-wallpapers.js with this same painter, into assets/wallpapers/*.webp (2560×1600, and 384×240 thumbnails).
     A device shows the picture instead of painting it (Silk took up to 1.8 s on a school Chromebook). Phones held upright,
     the single-file build and a missing picture still paint, exactly as before. Bump WPV when a painter changes. */
  const WPV = '1';
  const preKey = (id) => { const p = PALETTES[id]; if (!p) return null; if (p.lumen) return 'lumen-' + lumenVariant(p); if (p.daylight) return 'daylight-' + daylightVariant(p); if (p.fold) return 'fold-' + foldVariant(p); if (p.silk) return id; return null; };
  const preURL = (key, small) => 'assets/wallpapers/' + (small ? 'thumbs/' : '') + key + '.webp?v=' + WPV;
  const prePossible = () => !PatOS.singleFile && /^https?:$/.test(location.protocol);
  const preFits = () => prePossible() && innerWidth / Math.max(1, innerHeight) >= 1.2;
  function drawStatic(id) {
    const c = $('#wallpaper');
    const scale = 0.5;
    if (id === 'custom' && PatOS.settings.customWallpaper) {
      const img = new Image();
      img.onload = () => {
        c.width = innerWidth; c.height = innerHeight; const ctx = c.getContext('2d');
        const s = Math.max(c.width / img.width, c.height / img.height);
        ctx.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
        readTone(c);
      };
      img.src = PatOS.settings.customWallpaper; return;
    }
    const src = LIVE[id] ? LIVE[id].fallback : id, full = PALETTES[src] && (PALETTES[src].silk || PALETTES[src].fold || PALETTES[src].lumen || PALETTES[src].daylight) ? Math.min(1, 2560 / innerWidth) / scale : 1;
    const w = Math.max(320, Math.round(innerWidth * scale * full)), hh = Math.max(200, Math.round(innerHeight * scale * full));
    // the painting is the same every time for a given size, so the last one is kept and shown again
    const key = src + vkey(PALETTES[src]) + '|' + w + 'x' + hh, saved = PatOS.store.get('wpCache', null);
    if (saved && saved.key === key && saved.url) {
      c.width = w; c.height = hh; const img = new Image(); const mine = ++drawN;
      img.onload = () => { if (mine === drawN) { c.getContext('2d').drawImage(img, 0, 0, w, hh); readTone(c); } };
      img.onerror = () => { if (mine === drawN) { PatOS.store.remove('wpCache'); paint(c, src, w, hh); readTone(c); } };
      img.src = saved.url; return;
    }
    const pk = preFits() && preKey(src);
    if (pk) { // the picture made on the Mac, drawn to fill the screen (centered); painted here only if it can't be had
      const img = new Image(); const mine = ++drawN;
      img.onload = () => { if (mine !== drawN) return; c.width = w; c.height = hh; const s2 = Math.max(w / img.width, hh / img.height); c.getContext('2d').drawImage(img, (w - img.width * s2) / 2, (hh - img.height * s2) / 2, img.width * s2, img.height * s2); readTone(c); };
      img.onerror = () => { if (mine === drawN) { paint(c, src, w, hh); readTone(c); } };
      img.src = preURL(pk); return;
    }
    ++drawN; paint(c, src, w, hh); readTone(c);
    const keep = () => { try { PatOS.store.set('wpCache', { key, url: c.toDataURL('image/jpeg', 0.88) }); } catch (e) {} };
    if (window.requestIdleCallback) requestIdleCallback(keep, { timeout: 4000 }); else setTimeout(keep, 1500);
  }
  let drawN = 0;

  function apply() {
    let id = PatOS.settings.wallpaper;
    if (!PALETTES[id] && !LIVE[id] && id !== 'custom') id = 'daylight';
    drawStatic(id);
    if (LIVE[id] && PatOS.settings.live3d && !PatOS.safeBoot) { // (Safe Boot: no 3D, js/firmware.js)
      if (window.THREE) { if (!start3D(id)) stop3D(); }
      else if (PatOS.webgl) {
        // the flat picture shows right away; three.js loads once PatOS has finished starting
        stop3D(); const want = id;
        const go = () => PatOS.load3D().then((ok) => { if (ok && PatOS.settings.wallpaper === want && PatOS.settings.live3d && !three) start3D(want); });
        if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2500 }); else setTimeout(go, 800);
      }
    } else stop3D();
    if (PALETTES[id] && PALETTES[id].daylight && PatOS.settings.daylightLive) startDaylight(id); else stopDaylight();
    const lockBg = $('.lock-bg');
    if (lockBg) lockBg.style.backgroundImage = `url(${id === 'custom' && PatOS.settings.customWallpaper ? PatOS.settings.customWallpaper : thumbLarge(id)})`;
  }
  let lockCache = {};
  function thumbLarge(id0) {
    // (Fold looks different in light and dark mode, so each look is kept on its own)
    const id = id0 + vkey(PALETTES[id0]);
    const pk = preFits() && preKey(LIVE[id0] ? LIVE[id0].fallback : id0); if (pk) return preURL(pk);
    if (lockCache[id]) return lockCache[id];
    const saved = PatOS.store.get('wpLockCache', null);
    if (saved && saved.id === id && saved.url) return (lockCache[id] = saved.url);
    const all = PatOS.store.get('wpThumbs', {}); if (all[id]) return (lockCache[id] = all[id]);
    const c = document.createElement('canvas'); paint(c, LIVE[id0] ? LIVE[id0].fallback : id0, 640, 400);
    lockCache[id] = c.toDataURL('image/jpeg', 0.8);
    PatOS.store.set('wpLockCache', { id, url: lockCache[id] });
    if (id0 !== PatOS.settings.wallpaper) { all[id] = lockCache[id]; PatOS.store.set('wpThumbs', all); } // (made again by itself if lost)
    return lockCache[id];
  }
  // Fold follows light and dark mode: paint it again when the theme changes
  new MutationObserver(() => { const p = PALETTES[PatOS.settings.wallpaper]; if (p && p.fold && p.variant === 'auto' && document.getElementById('wallpaper')) apply(); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  // Lumen follows the time of day: dawn, day, dusk and night (checked every few minutes; repainted only when it changes)
  let lumenNow = lumenVariant({ variant: 'auto' }) + daylightVariant({ variant: 'auto' });
  setInterval(() => { const v = lumenVariant({ variant: 'auto' }) + daylightVariant({ variant: 'auto' }); if (v === lumenNow) return; lumenNow = v; const p = PALETTES[PatOS.settings.wallpaper]; if (p && (p.lumen || p.daylight) && p.variant === 'auto' && document.getElementById('wallpaper')) apply(); }, 5 * 60 * 1000);
  PatOS.wallpaper = {
    palettes: PALETTES, live: LIVE, apply, thumb, thumbLarge,
    _paint: paint, _preKey: preKey, // (for scripts/render-wallpapers.js)
    isDark(id) { id = id || PatOS.settings.wallpaper; return LIVE[id] ? true : PALETTES[id] ? (PALETTES[id].lumen ? LUMEN[lumenVariant(PALETTES[id])].dark : PALETTES[id].dark) : true; },
    lumenVariant: () => lumenVariant({ variant: 'auto' }),
    daylightVariant: () => daylightVariant({ variant: 'auto' }),
    pause(on) { if (three) three.paused = on; if (dl) dl.paused = on; },
    hold, held: () => performance.now() < holdUntil,
    stop() { stop3D(); stopDaylight(); },
    daylightMoving: () => !!dl,
  };
  window.addEventListener('resize', PatOS.debounce(() => { const id = PatOS.settings.wallpaper; drawStatic(LIVE[id] || PALETTES[id] || id === 'custom' ? id : 'sonora'); }, 200));
  PatOS.on('setting:wallpaper', apply);
  PatOS.on('setting:live3d', apply);
  PatOS.on('setting:customWallpaper', apply);
  PatOS.on('setting:quality3d', apply);
  PatOS.on('setting:daylightLive', apply);
  PatOS.on('setting:reduceMotion', apply);
})();
