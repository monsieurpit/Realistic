/* Maps (5.0): a real map, drawn by PatOS from map tiles (Esri's street map, dimmed by CSS in Dark, and Esri's imagery for
   Satellite; both work without a key). Drag to move (it glides when you let go), scroll or pinch to zoom, double-click to zoom in, arrows and
   + / − with the keyboard. The panel searches places (OpenStreetMap's search, through js/places.js: around what you are looking
   at first), shows a place's card (directions, save, share), and lists your saved places and recent searches. Right-click (or
   press and hold) on the map to drop a pin and see what is there.
   Saved: mapsSaved (places), mapsRecent (the last searches and places), mapsView (where the map was), mapsStyle. Opened by PatOS
   Intelligence with { lat, lon, label, query, zoom } ("show Paris on the map", "nearest gym"). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s);
  const sym = (n) => PatOS.sym(n);
  const TILE = 256, MINZ = 2, MAXZ = 19;
  const STYLES = {
    map: { max: 19, url: (z, x, y) => 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/' + z + '/' + y + '/' + x, credit: 'Map © Esri · HERE · Garmin · OpenStreetMap contributors' },
    satellite: { max: 19, url: (z, x, y) => 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + z + '/' + y + '/' + x, credit: 'Imagery © Esri · Maxar · Earthstar Geographics' }
  };
  const world = (z) => TILE * Math.pow(2, z);
  const project = (lat, lon, z) => { const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180), W = world(z); return { x: (lon + 180) / 360 * W, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * W }; };
  const unproject = (x, y, z) => { const W = world(z); return { lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * y / W))) * 180 / Math.PI, lon: x / W * 360 - 180 }; };
  const clampZ = (z, max) => Math.max(MINZ, Math.min(max || MAXZ, z));
  const store = { get: (k, d) => PatOS.store.get(k, d), set: (k, v) => PatOS.store.set(k, v) };
  const placeId = (p) => (+p.lat).toFixed(5) + ',' + (+p.lon).toFixed(5);

  PatOS.registerApp({
    onArgs(win, a) { if (win._place) win._place(a); },
    id: 'maps', name: 'Maps', icon: 'maps', category: 'Apps', width: 1000, height: 660, minWidth: 380, minHeight: 380, keywords: 'map maps location directions place address satellite carte plan adresse itinéraire',
    about: 'A map of the world with search, saved places and directions. Map data from OpenStreetMap.',
    launch(win, args) {
      args = args || {};
      if (PatOS.sandboxed) {
        const q0 = h('input', { class: 'field', placeholder: T('Search for a place'), 'aria-label': T('Search for a place') });
        win.body.appendChild(h('div', { class: 'br-blocked' }, h('div', { class: 'bb-ic', html: PatOS.iconHTML('maps') }), h('h2', {}, T('Maps opens in a new tab here')), h('p', {}, T('This page can’t show maps inside it. Search for a place to open it in a new tab.')), q0));
        q0.addEventListener('keydown', (e) => { if (e.key === 'Enter' && q0.value.trim()) PatOS.openExternal('https://www.openstreetmap.org/search?query=' + encodeURIComponent(q0.value)); });
        return;
      }
      const v0 = store.get('mapsView', null) || { lat: 45.5019, lon: -73.5674, z: 12 };
      let view = { lat: v0.lat, lon: v0.lon, z: v0.z }, style = STYLES[store.get('mapsStyle', 'map')] ? store.get('mapsStyle', 'map') : 'map';
      let results = [], sel = null, mode = 'home', lastQuery = '', me = null, anim = 0, inertia = 0;

      const tiles = h('div', { class: 'mpx-tiles' }), pins = h('div', { class: 'mpx-pins' });
      const map = h('div', { class: 'mpx-map', tabindex: '0', role: 'application', 'aria-label': T('Map') + ' — ' + T('arrows move, + and − zoom') }, tiles, pins);
      const q = h('input', { class: 'field mpx-q', type: 'search', placeholder: T('Search Maps'), 'aria-label': T('Search Maps'), spellcheck: 'false', autocomplete: 'off' });
      const body = h('div', { class: 'mpx-pbody' });
      const panel = h('div', { class: 'mpx-panel' }, h('div', { class: 'mpx-search' }, h('span', { class: 'mpx-qi', html: sym('search') }), q), body);
      const btn = (icon, label, fn, cls) => h('button', { class: 'mpx-cb' + (cls ? ' ' + cls : ''), title: T(label), 'aria-label': T(label), html: sym(icon), onclick: fn });
      const styleBtn = h('button', { class: 'mpx-cb mpx-style', title: T('Satellite'), 'aria-label': T('Satellite'), 'aria-pressed': String(style === 'satellite'), html: sym('image'), onclick: () => setStyle(style === 'map' ? 'satellite' : 'map') });
      const ctl = h('div', { class: 'mpx-ctl' }, h('div', { class: 'mpx-group' }, btn('plus', 'Zoom in', () => zoomBy(1)), btn('minus', 'Zoom out', () => zoomBy(-1))), h('div', { class: 'mpx-group' }, btn('location', 'My location', locate, 'mpx-loc'), styleBtn));
      const credit = h('div', { class: 'mpx-credit' });
      const root = h('div', { class: 'mpx' + (style === 'satellite' ? ' sat' : '') }, map, panel, ctl, credit);
      win.body.appendChild(root);

      /* ---------- drawing the map ---------- */
      const layers = new Map(); // tz -> { el, imgs: Map(key -> img) }
      let drawQueued = false;
      function size() { return { w: map.clientWidth, h: map.clientHeight }; }
      function layerFor(tz) { let L = layers.get(tz); if (!L) { L = { el: h('div', { class: 'mpx-layer' }), imgs: new Map(), tz }; tiles.appendChild(L.el); layers.set(tz, L); } return L; }
      function draw() {
        drawQueued = false;
        const { w, h: hh } = size(); if (!w || !hh) return;
        const st = STYLES[style]; const tz = Math.max(0, Math.min(st.max, Math.floor(view.z + 0.0001)));
        const keep = new Set([tz]);
        // the level just above or below stays under the new one until the new tiles are in
        layers.forEach((L) => { if (L.tz !== tz && L.pending !== 0 && Math.abs(L.tz - tz) <= 2) keep.add(L.tz); });
        layers.forEach((L, z) => { if (!keep.has(z)) { L.el.remove(); layers.delete(z); } });
        keep.forEach((z) => paintLayer(layerFor(z), z, z === tz, w, hh));
        [...layers.keys()].sort((a, b) => a - b).forEach((z) => tiles.appendChild(layers.get(z).el)); // the current level on top
        drawPins(w, hh);
        credit.textContent = st.credit;
      }
      function paintLayer(L, tz, main, w, hh) {
        const scale = Math.pow(2, view.z - tz), c = project(view.lat, view.lon, tz), n = Math.pow(2, tz);
        const left = c.x - w / 2 / scale, top = c.y - hh / 2 / scale;
        const x0 = Math.floor(left / TILE), x1 = Math.floor((left + w / scale) / TILE), y0 = Math.max(0, Math.floor(top / TILE)), y1 = Math.min(n - 1, Math.floor((top + hh / scale) / TILE));
        const used = new Set(); let pending = 0;
        if (main) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const k = x + '/' + y; used.add(k);
          let img = L.imgs.get(k);
          if (!img) { const wx = ((x % n) + n) % n; img = new Image(); img.className = 'mpx-tile'; img.alt = ''; img.draggable = false; img.decoding = 'async'; img.onload = () => { img.classList.add('in'); maybeDropUnder(); }; img.onerror = () => { img.classList.add('in', 'err'); maybeDropUnder(); }; img.src = STYLES[style].url(tz, wx, y); L.imgs.set(k, img); L.el.appendChild(img); }
          if (!img.complete) pending++;
          img.style.transform = 'translate3d(' + ((x * TILE - left) * scale).toFixed(1) + 'px,' + ((y * TILE - top) * scale).toFixed(1) + 'px,0) scale(' + scale.toFixed(4) + ')';
        }
        else L.imgs.forEach((img, k) => { const [x, y] = k.split('/').map(Number); used.add(k); img.style.transform = 'translate3d(' + ((x * TILE - left) * scale).toFixed(1) + 'px,' + ((y * TILE - top) * scale).toFixed(1) + 'px,0) scale(' + scale.toFixed(4) + ')'; });
        if (main) { L.imgs.forEach((img, k) => { if (!used.has(k)) { img.remove(); L.imgs.delete(k); } }); L.pending = pending; }
      }
      function maybeDropUnder() {
        const st = STYLES[style]; const tz = Math.max(0, Math.min(st.max, Math.floor(view.z + 0.0001))); const L = layers.get(tz); if (!L) return;
        let pending = 0; L.imgs.forEach((img) => { if (!img.classList.contains('in')) pending++; }); L.pending = pending;
        if (!pending) layers.forEach((o, z) => { if (z !== tz) { o.el.remove(); layers.delete(z); } });
      }
      const redraw = () => { if (!drawQueued) { drawQueued = true; requestAnimationFrame(draw); } };
      const toScreen = (lat, lon) => { const { w, h: hh } = size(); const c = project(view.lat, view.lon, view.z), p = project(lat, lon, view.z); let dx = p.x - c.x; const W = world(view.z); if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W; return { x: w / 2 + dx, y: hh / 2 + (p.y - c.y) }; };
      const toLatLon = (sx, sy) => { const { w, h: hh } = size(); const c = project(view.lat, view.lon, view.z); return unproject(c.x + sx - w / 2, c.y + sy - hh / 2, view.z); };
      function drawPins(w, hh) {
        const want = [];
        store.get('mapsSaved', []).forEach((p) => want.push({ p, kind: 'saved' }));
        if (mode === 'results') results.forEach((p) => want.push({ p, kind: 'result' }));
        if (sel) want.push({ p: sel, kind: 'sel' });
        if (me) want.push({ p: me, kind: 'me' });
        const els = want.map(({ p, kind }) => {
          const s = toScreen(p.lat, p.lon); if (s.x < -40 || s.y < -60 || s.x > w + 40 || s.y > hh + 40) return null;
          const label = kind === 'me' ? T('You are here') : p.name;
          const el = h('button', { class: 'mpx-pin ' + kind, style: { transform: 'translate(' + s.x.toFixed(1) + 'px,' + s.y.toFixed(1) + 'px)' }, title: label, 'aria-label': label, tabindex: kind === 'me' ? '-1' : '0', onclick: (e) => { e.stopPropagation(); if (kind !== 'me') choose(p); } },
            kind === 'sel' ? h('span', { class: 'mpx-pinhead', html: sym(isSaved(p) ? 'star' : 'pin') }) : kind === 'saved' ? h('span', { class: 'mpx-dot', html: sym('star') }) : h('span', { class: 'mpx-dot' }),
            kind === 'result' || kind === 'saved' ? h('span', { class: 'mpx-plabel' }, p.name) : null);
          return el;
        }).filter(Boolean);
        pins.replaceChildren(...els);
      }
      const saveView = PatOS.debounce(() => store.set('mapsView', { lat: +view.lat.toFixed(5), lon: +view.lon.toFixed(5), z: +view.z.toFixed(2) }), 600);
      function setView(lat, lon, z) {
        const max = STYLES[style].max;
        view.z = clampZ(z == null ? view.z : z, max);
        view.lat = Math.max(-84, Math.min(84, lat)); view.lon = ((lon + 540) % 360) - 180;
        redraw(); saveView();
      }
      function stopMotion() { cancelAnimationFrame(anim); anim = 0; cancelAnimationFrame(inertia); inertia = 0; }
      function flyTo(lat, lon, z, ms) {
        stopMotion(); const from = { lat: view.lat, lon: view.lon, z: view.z }, to = { lat, lon, z: clampZ(z == null ? view.z : z, STYLES[style].max) };
        if (PatOS.settings.reduceMotion) return setView(to.lat, to.lon, to.z);
        const t0 = performance.now(), dur = ms || 650;
        const a = project(from.lat, from.lon, 0), b = project(to.lat, to.lon, 0);
        const step = (now) => {
          const k = Math.min(1, (now - t0) / dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          const p = unproject(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, 0);
          const zDip = Math.min(from.z, to.z) - Math.min(3, Math.hypot(b.x - a.x, b.y - a.y) * 0.02);
          const z = k < 0.5 ? from.z + (Math.max(MINZ, Math.min(from.z, zDip)) - from.z) * (e * 2) : Math.max(MINZ, Math.min(from.z, zDip)) + (to.z - Math.max(MINZ, Math.min(from.z, zDip))) * ((e - 0.5) * 2);
          setView(p.lat, p.lon, Math.abs(b.x - a.x) + Math.abs(b.y - a.y) < 1 ? from.z + (to.z - from.z) * e : z);
          if (k < 1) anim = requestAnimationFrame(step); else { anim = 0; setView(to.lat, to.lon, to.z); }
        };
        anim = requestAnimationFrame(step);
      }
      function zoomAt(dz, sx, sy, smooth) {
        const { w, h: hh } = size(); if (sx == null) { sx = w / 2; sy = hh / 2; }
        const target = clampZ(view.z + dz, STYLES[style].max);
        const go = (z) => { const before = toLatLon(sx, sy); view.z = z; const after = toLatLon(sx, sy); setView(view.lat + (before.lat - after.lat), view.lon + (before.lon - after.lon), z); };
        if (!smooth || PatOS.settings.reduceMotion) return go(target);
        stopMotion(); const z0 = view.z, t0 = performance.now();
        const step = (now) => { const k = Math.min(1, (now - t0) / 220), e = 1 - Math.pow(1 - k, 3); go(z0 + (target - z0) * e); if (k < 1) anim = requestAnimationFrame(step); else anim = 0; };
        anim = requestAnimationFrame(step);
      }
      const zoomBy = (d) => zoomAt(d, null, null, true);

      /* ---------- moving the map ---------- */
      const ptrs = new Map(); let last = null, pinch = null, vel = [], downAt = null, holdT = 0;
      map.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.mpx-pin')) return;
        map.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); stopMotion();
        if (ptrs.size === 1) { last = { x: e.clientX, y: e.clientY }; vel = []; downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; clearTimeout(holdT); if (e.pointerType !== 'mouse') holdT = setTimeout(() => { const r = map.getBoundingClientRect(); dropPin(e.clientX - r.left, e.clientY - r.top); downAt = null; }, 600); }
        else if (ptrs.size === 2) { clearTimeout(holdT); const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view.z }; }
        root.classList.add('dragging');
      });
      map.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) clearTimeout(holdT);
        if (ptrs.size === 2 && pinch) { const [a, b] = [...ptrs.values()]; const r = map.getBoundingClientRect(); const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt(pinch.z + Math.log2(d / pinch.d) - view.z, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return; }
        if (!last) return; const dx = e.clientX - last.x, dy = e.clientY - last.y; last = { x: e.clientX, y: e.clientY };
        vel.push({ dx, dy, t: performance.now() }); if (vel.length > 6) vel.shift();
        const c = project(view.lat, view.lon, view.z), p = unproject(c.x - dx, c.y - dy, view.z); setView(p.lat, p.lon);
      });
      const up = (e) => {
        if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); clearTimeout(holdT);
        if (ptrs.size < 2) pinch = null;
        if (ptrs.size === 1) { const [a] = [...ptrs.values()]; last = { x: a.x, y: a.y }; return; }
        root.classList.remove('dragging'); last = null;
        const now = performance.now(), recent = vel.filter((v) => now - v.t < 90);
        if (recent.length > 1 && !PatOS.settings.reduceMotion) {
          let vx = recent.reduce((s, v) => s + v.dx, 0) / recent.length, vy = recent.reduce((s, v) => s + v.dy, 0) / recent.length;
          const glide = () => { vx *= 0.92; vy *= 0.92; if (Math.hypot(vx, vy) < 0.4) { inertia = 0; return; } const c = project(view.lat, view.lon, view.z), p = unproject(c.x - vx, c.y - vy, view.z); setView(p.lat, p.lon); inertia = requestAnimationFrame(glide); };
          inertia = requestAnimationFrame(glide);
        }
      };
      map.addEventListener('pointerup', up); map.addEventListener('pointercancel', up);
      map.addEventListener('wheel', (e) => {
        e.preventDefault(); const r = map.getBoundingClientRect();
        if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) { const dz = -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.012 : 0.0025); stopMotion(); zoomAt(Math.max(-1, Math.min(1, dz)), e.clientX - r.left, e.clientY - r.top); }
        else { const c = project(view.lat, view.lon, view.z), p = unproject(c.x + e.deltaX, c.y + e.deltaY, view.z); setView(p.lat, p.lon); }
      }, { passive: false });
      map.addEventListener('dblclick', (e) => { const r = map.getBoundingClientRect(); zoomAt(e.shiftKey ? -1 : 1, e.clientX - r.left, e.clientY - r.top, true); });
      map.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = map.getBoundingClientRect(); dropPin(e.clientX - r.left, e.clientY - r.top); });
      map.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 240 : 90; const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        if (mv && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); const c = project(view.lat, view.lon, view.z), p = unproject(c.x + mv[0], c.y + mv[1], view.z); flyTo(p.lat, p.lon, view.z, 200); }
        else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1); } else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(-1); }
        else if (e.key === 'Escape' && sel) { e.preventDefault(); back(); }
      });
      win.el.addEventListener('keydown', (e) => { if ((e.key === 'f' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !e.target.closest('input, textarea'))) { e.preventDefault(); q.focus(); q.select(); } });

      /* ---------- places ---------- */
      const isSaved = (p) => store.get('mapsSaved', []).some((x) => placeId(x) === placeId(p));
      function toggleSave(p) {
        const all = store.get('mapsSaved', []); const i = all.findIndex((x) => placeId(x) === placeId(p));
        if (i >= 0) all.splice(i, 1); else all.unshift({ name: p.name, address: p.address || '', lat: +p.lat, lon: +p.lon, type: p.type || '' });
        store.set('mapsSaved', all.slice(0, 100)); drawBody(); redraw();
      }
      function remember(item) { const all = store.get('mapsRecent', []).filter((x) => (x.q || placeId(x)) !== (item.q || placeId(item))); all.unshift(item); store.set('mapsRecent', all.slice(0, 8)); }
      const fromHere = (p) => (me ? PatOS.places.fmtDistance(PatOS.places.distance(me, p)) : '');
      const typeText = (p) => (p.type && !/^(yes|unclassified|administrative)$/.test(p.type) ? T(p.type.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())) : '');
      function choose(p, opts) {
        sel = p; mode = 'place';
        if (!(opts && opts.noRemember)) remember({ name: p.name, address: p.address, lat: p.lat, lon: p.lon, type: p.type });
        const z = Math.max(view.z, p.type === 'city' || p.type === 'administrative' ? 11 : p.type === 'country' ? 5 : 16);
        flyTo(p.lat, p.lon, opts && opts.zoom != null ? opts.zoom : z); drawBody();
      }
      function back() { sel = null; mode = results.length ? 'results' : 'home'; drawBody(); redraw(); }
      async function search(text) {
        text = String(text || '').trim(); if (!text) { results = []; mode = 'home'; sel = null; drawBody(); redraw(); return; }
        lastQuery = text; mode = 'loading'; drawBody();
        try {
          const center = { lat: view.lat, lon: view.lon };
          let l = view.z >= 8 ? await PatOS.places.search(text, center, 10) : [];
          if (!l.length) l = await PatOS.places.search(text, null, 10);
          if (lastQuery !== text) return;
          results = l; remember({ q: text });
          if (l.length === 1) { choose(l[0], { noRemember: false }); return; }
          mode = 'results'; sel = null; drawBody();
          if (l.length) fit(l); else redraw();
        } catch (e) { if (lastQuery !== text) return; mode = 'error'; drawBody(e && e.code === 'offline' ? T('Maps need the internet to search. You’re offline.') : T('The map search didn’t answer. Try again in a moment.')); }
      }
      function fit(list) {
        const { w, h: hh } = size(); const pad = 80, left = panel.offsetWidth + 24;
        let z = STYLES[style].max; const pts0 = list.map((p) => project(p.lat, p.lon, 0));
        const minx = Math.min(...pts0.map((p) => p.x)), maxx = Math.max(...pts0.map((p) => p.x)), miny = Math.min(...pts0.map((p) => p.y)), maxy = Math.max(...pts0.map((p) => p.y));
        const span = Math.max((maxx - minx) / Math.max(100, w - left - pad), (maxy - miny) / Math.max(100, hh - pad * 2));
        z = span > 0 ? Math.min(16, Math.log2(1 / span)) : 15;
        const c = unproject((minx + maxx) / 2 - (left / 2) / Math.pow(2, z), (miny + maxy) / 2, 0); // (keeps the places clear of the panel)
        flyTo(c.lat, c.lon, z);
      }
      async function dropPin(sx, sy) {
        const at = toLatLon(sx, sy); const p = { name: T('Dropped Pin'), address: at.lat.toFixed(5) + ', ' + at.lon.toFixed(5), lat: at.lat, lon: at.lon, type: 'pin' };
        sel = p; mode = 'place'; drawBody(); redraw();
        try { const r = await PatOS.places.reverse(at); if (r && sel === p) { p.address = [r.name, r.address].filter(Boolean).join(', '); drawBody(); } } catch (e) {}
      }
      function locate() {
        const b = ctl.querySelector('.mpx-loc'); b.classList.add('busy');
        PatOS.places.locate({ fresh: true }).then((at) => { me = at; b.classList.remove('busy'); b.classList.add('on'); flyTo(at.lat, at.lon, Math.max(view.z, 15)); drawBody(); })
          .catch((e) => { b.classList.remove('busy'); PatOS.notify({ title: T('Location unavailable'), body: (e && e.message) || T('PatOS couldn’t find where you are.'), icon: 'maps' }); });
      }
      function setStyle(s) {
        style = s; store.set('mapsStyle', s); root.classList.toggle('sat', s === 'satellite');
        styleBtn.setAttribute('aria-pressed', String(s === 'satellite')); styleBtn.innerHTML = sym(s === 'satellite' ? 'grid' : 'image'); styleBtn.title = T(s === 'satellite' ? 'Map' : 'Satellite'); styleBtn.setAttribute('aria-label', styleBtn.title);
        layers.forEach((L) => L.el.remove()); layers.clear(); view.z = clampZ(view.z, STYLES[s].max); redraw();
      }

      /* ---------- the panel ---------- */
      const row = (p, icon, sub, onclick, extra) => h('button', { class: 'mpx-row', onclick }, h('span', { class: 'mpx-ric' + (icon === 'star' ? ' star' : icon === 'search' || icon === 'history' ? ' grey' : ''), html: sym(icon) }), h('span', { class: 'mpx-rt' }, h('b', {}, p.name || p.q), sub ? h('small', {}, sub) : null), extra || null);
      function drawBody(msg) {
        root.classList.toggle('has-sel', mode === 'place');
        if (mode === 'loading') { body.replaceChildren(h('div', { class: 'mpx-note' }, T('Searching…'))); return; }
        if (mode === 'error') { body.replaceChildren(h('div', { class: 'mpx-note' }, msg)); return; }
        if (mode === 'results') {
          body.replaceChildren(results.length ? h('div', { class: 'mpx-list' }, ...results.map((p) => row(p, 'pin', [typeText(p), p.address].filter(Boolean).join(' · '), () => choose(p)))) : h('div', { class: 'mpx-note' }, T('No places found for') + ' “' + lastQuery + '”'));
          return;
        }
        if (mode === 'place' && sel) {
          const p = sel, saved = isSaved(p), d = fromHere(p);
          const share = 'https://www.openstreetmap.org/?mlat=' + (+p.lat).toFixed(5) + '&mlon=' + (+p.lon).toFixed(5) + '#map=17/' + (+p.lat).toFixed(5) + '/' + (+p.lon).toFixed(5);
          body.replaceChildren(h('div', { class: 'mpx-card' },
            h('div', { class: 'mpx-chead' }, h('div', { class: 'mpx-ct' }, h('h2', {}, p.name), h('small', {}, [typeText(p), d].filter(Boolean).join(' · '))), h('button', { class: 'tbtn mpx-close', title: T('Close'), 'aria-label': T('Close'), html: sym('close'), onclick: back })),
            h('div', { class: 'mpx-acts' },
              h('button', { class: 'btn primary', onclick: () => PatOS.places.directions(p, me) }, h('span', { html: sym('location') }), T('Directions')),
              h('button', { class: 'btn' + (saved ? ' on' : ''), 'aria-pressed': String(saved), onclick: () => toggleSave(p) }, h('span', { html: sym('star') }), T(saved ? 'Saved' : 'Save')),
              h('button', { class: 'btn', onclick: (e) => { const b = e.currentTarget; if (navigator.clipboard) navigator.clipboard.writeText(share).then(() => { b.lastChild.textContent = T('Link copied'); setTimeout(() => { if (b.isConnected) b.lastChild.textContent = T('Share'); }, 1500); }).catch(() => {}); } }, h('span', { html: sym('link') }), h('span', {}, T('Share')))),
            p.address ? h('div', { class: 'mpx-info' }, h('small', {}, T('Address')), h('span', {}, p.address)) : null,
            h('div', { class: 'mpx-info' }, h('small', {}, T('Coordinates')), h('span', { class: 'mpx-coord' }, (+p.lat).toFixed(5) + ', ' + (+p.lon).toFixed(5))),
            h('button', { class: 'mpx-link', onclick: () => PatOS.openExternal(share) }, T('Open in OpenStreetMap'))));
          return;
        }
        // home: saved places and recents
        const saved = store.get('mapsSaved', []), recent = store.get('mapsRecent', []);
        const parts = [];
        if (saved.length) parts.push(h('h3', { class: 'mpx-sh' }, T('Saved')), h('div', { class: 'mpx-list' }, ...saved.map((p) => row(p, 'star', p.address, () => choose(p, { noRemember: true })))));
        if (recent.length) parts.push(h('div', { class: 'mpx-shrow' }, h('h3', { class: 'mpx-sh' }, T('Recents')), h('button', { class: 'mpx-clear', onclick: () => { store.set('mapsRecent', []); drawBody(); } }, T('Clear'))), h('div', { class: 'mpx-list' }, ...recent.map((r) => r.q ? row(r, 'search', '', () => { q.value = r.q; search(r.q); }) : row(r, 'history', r.address, () => choose(r)))));
        if (!parts.length) parts.push(h('div', { class: 'mpx-note' }, T(PatOS.isMobile ? 'Search for a place or an address. Touch and hold the map to drop a pin.' : 'Search for a place or an address. Right-click on the map to drop a pin.')));
        body.replaceChildren(...parts);
      }
      q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); search(q.value); } else if (e.key === 'Escape') { e.stopPropagation(); if (q.value) { q.value = ''; search(''); } else map.focus(); } else if (e.key === 'ArrowDown') { const f = body.querySelector('button'); if (f) { e.preventDefault(); f.focus(); } } });
      q.addEventListener('input', () => { if (!q.value.trim() && mode !== 'home') search(''); });

      /* offline: say so, and come back by itself */
      let offCard = null;
      const offline = () => { if (PatOS.isOffline && PatOS.isOffline()) { if (!offCard) { offCard = PatOS.offlineCard(() => { if (offCard) { offCard.remove(); offCard = null; } layers.forEach((L) => L.el.remove()); layers.clear(); redraw(); }, { body: T('Maps need the internet. The map will load by itself when you’re back online.') }); offCard.classList.add('mpx-off'); root.appendChild(offCard); } } };
      // opened on a place (PatOS Intelligence: "show Paris on the map", "nearest gym"); zoom was a box size in degrees
      win._place = (a) => {
        if (!a || !Number.isFinite(+a.lat) || !Number.isFinite(+a.lon)) return false;
        const z = a.zoom ? Math.max(4, Math.min(17, 12 + Math.log2(0.06 / +a.zoom))) : 15;
        const p = { name: String(a.label || a.query || T('Place')).split(',')[0].slice(0, 120), address: String(a.label || '').split(',').slice(1).join(',').trim().slice(0, 200), lat: +a.lat, lon: +a.lon, type: a.type || '' };
        if (a.query) q.value = String(a.query).slice(0, 120);
        if (!map.clientWidth) { view = { lat: p.lat, lon: p.lon, z }; }
        choose(p, { zoom: z }); return true;
      };
      const ro = new ResizeObserver(redraw); ro.observe(map);
      win.on('closed', () => { stopMotion(); ro.disconnect(); });
      PatOS.mapsView = { get view() { return Object.assign({}, view); }, setView, flyTo, search, choose, dropPin, get selected() { return sel; }, toScreen };
      drawBody(); if (!win._place(args)) redraw(); offline();
      setTimeout(() => map.focus({ preventScroll: true }), 50);
    }
  });
})();
