/* LIFE (PatOS 4.5, beta): watch Félix live. Félix is Pat Intelligence's human persona; between conversations his life goes
   on, simulated on PatOS's Mac (pat-intelligence/personas/human/life): he decides at the moments that matter (E2),
   a world that decides what's possible and what happens, needs and emotions kept as numbers by fixed rules, and the model
   choosing, in character, among what the world allows. This app only watches: it never makes him do anything.
   For the PatOS system account only (pat-relay.js checks it: /api/pat/life). Opened from Settings › Pat Intelligence.
   While its window is open it listens to his life live (E2: each decision point, streamed by the relay) and falls back
   to asking every minute; it stops when it closes. */
(function () {
  'use strict';
  const { h } = PatOS;
  const FR = () => PatOS.lang === 'fr';
  const L = (en, fr) => (FR() ? fr : en);
  PatOS.registerApp({
    id: 'life', name: 'LIFE', icon: 'pat', width: 920, height: 640, category: 'Utilities', hidden: true, keywords: 'felix life simulation pat intelligence persona timeline',
    launch(win) {
      // (its styles come with it, the first time it opens: nothing in PatOS's stylesheets for an app most people never open)
      if (!document.getElementById('lf-style')) document.head.appendChild(h('style', { id: 'lf-style' }, `.lf { display: flex; flex-direction: column; height: 100%; color: var(--text); }
.lf-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px 8px; border-bottom: 1px solid var(--border, rgba(127,127,127,.2)); }
.lf-title { display: flex; flex-direction: column; } .lf-title b { font-size: 17px; } .lf-sub { opacity: .65; }
.lf-tabs { display: flex; gap: 4px; } .lf-tab { border: 0; background: transparent; color: inherit; padding: 6px 12px; border-radius: 8px; cursor: pointer; font: inherit; }
.lf-tab.on { background: var(--accent, #0a84ff); color: #fff; }
.lf-main { flex: 1; overflow: auto; padding: 14px 16px 18px; }
.lf-live { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; } .lf-live small { opacity: .65; }
.lf-dot { width: 9px; height: 9px; border-radius: 50%; background: #8e8e93; } .lf-live.on .lf-dot { background: #30d158; box-shadow: 0 0 0 4px rgba(48,209,88,.2); }
.lf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.lf-card { background: rgba(127,127,127,.09); border-radius: 12px; padding: 12px 14px; } .lf-card h3 { margin: 0 0 8px; font-size: 13px; text-transform: uppercase; letter-spacing: .04em; opacity: .7; }
.lf-doing { font-size: 16px; font-weight: 600; margin: 0 0 4px; } .lf-meta, .lf-note { margin: 2px 0; opacity: .7; font-size: 12px; }
.lf-bar { display: grid; grid-template-columns: 96px 1fr 38px; align-items: center; gap: 8px; margin: 5px 0; font-size: 12px; }
.lf-bt { height: 7px; border-radius: 4px; background: rgba(127,127,127,.2); overflow: hidden; } .lf-bt i { display: block; height: 100%; border-radius: 4px; background: #0a84ff; }
.lf-bt i.e { background: #bf5af2; } .lf-bt i.g { background: #30d158; } .lf-bv { text-align: right; opacity: .7; font-variant-numeric: tabular-nums; }
.lf-goal { margin: 6px 0; font-size: 12px; } .lf-goal .lf-bar { grid-template-columns: 0 1fr 38px; }
.lf-dec { margin: 6px 0; font-size: 12px; } .lf-dec small { display: block; opacity: .7; }
.lf-ev { display: flex; gap: 10px; padding: 6px 0; font-size: 13px; border-bottom: 1px solid rgba(127,127,127,.12); }
.lf-time, .lf-kind { flex: 0 0 auto; min-width: 64px; opacity: .6; font-size: 11px; text-transform: uppercase; padding-top: 2px; }
.lf-th { display: block; opacity: .6; font-style: italic; margin-top: 2px; } .lf-ev.k-dream { color: #bf5af2; } .lf-ev.k-talk { color: #0a84ff; } .lf-ev.k-plan { color: #30d158; } .lf-ev.k-incident { font-weight: 600; }
.lf-scene { margin: 12px 0 2px; font-weight: 700; font-size: 12px; opacity: .8; } .lf-scene.night { color: #5e5ce6; }
.lf-day { display: flex; align-items: center; justify-content: center; gap: 12px; margin-bottom: 10px; }`));
      const root = h('div', { class: 'lf' }); win.body.appendChild(root);
      let tab = 'now', day = null, timer = 0, busy = false, mapView = null, mapHide = new Set(); // (the map's framing survives refreshes)
      const tabs = h('div', { class: 'lf-tabs', role: 'tablist' });
      const main = h('div', { class: 'lf-main' });
      root.append(h('div', { class: 'lf-head' }, h('div', { class: 'lf-title' }, h('b', {}, 'Félix'), h('small', { class: 'lf-sub' }, L('His life, simulated on PatOS’s computer', 'Sa vie, simulée sur l’ordinateur de PatOS'))), tabs), main);
      // (Félix plan 7.1) the views: his life, the world, the people, the two timelines, his mind; health and computer only
      // once those parts of his life exist (nothing shown that isn't real)
      const TABS = [['now', L('Now', 'Maintenant')], ['map', L('Map', 'Carte')], ['world', L('World', 'Monde')], ['people', L('People', 'Gens')], ['timelines', L('Two timelines', 'Deux chronologies')], ['mind', L('Mind', 'Tête')], ['timeline', L('His day', 'Sa journée')], ['memories', L('Memories', 'Souvenirs')], ['health', L('Body', 'Corps')], ['computer', L('Computer', 'Ordi')], ['adult', L('Life', 'Vie')], ['others', L('Their lives', 'Leurs vies')], ['creator', L('Creator', 'Créateur')]];
      let parts = { health: false, computer: false };
      TABS.filter(([id]) => (id !== 'health' || parts.health) && (id !== 'computer' || parts.computer)).forEach(([id, label]) =>
        tabs.appendChild(h('button', { class: 'lf-tab' + (tab === id ? ' on' : ''), role: 'tab', 'data-tab': id, onclick: () => { tab = id; [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); load(); } }, label)));
      const t = (iso) => new Date(iso).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Montreal' });
      const pct = (v) => Math.round((Number(v) || 0) * 100);
      const bar = (label, v, cls) => h('div', { class: 'lf-bar' }, h('span', { class: 'lf-bl' }, label), h('span', { class: 'lf-bt' }, h('i', { class: cls || '', style: { width: pct(v) + '%' } })), h('span', { class: 'lf-bv' }, (Number(v) || 0).toFixed(2)));
  // (beta 12, §23) a map beyond the island: Montréal, the river, and where his trips go
  function tripMap(tv) {
    const W = 300, H = 210, X = (lon) => ((lon + 76.6) / 6.4) * W, Y = (lat) => ((49 - lat) / 8.8) * H; const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const river = [[45.02, -74.73], [45.5, -73.55], [46.35, -72.55], [46.81, -71.21], [47.5, -70.1]].map(([a, o]) => X(o).toFixed(1) + ',' + Y(a).toFixed(1)).join(' ');
    const home = tv.home || [45.46, -73.57]; const hx = X(home[1]), hy = Y(home[0]); const col = { done: '#34c759', planned: '#0a84ff', away: '#ff9f0a', declined: '#8e8e93', cancelled: '#8e8e93', proposed: '#8e8e93' };
    const pts = (tv.trips || []).filter((t) => t.coord).map((t) => { const x = X(t.coord[1]), y = Y(t.coord[0]); const c = col[t.status] || '#8e8e93'; return '<line x1="' + hx.toFixed(1) + '" y1="' + hy.toFixed(1) + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + c + '" stroke-width="1.5" stroke-dasharray="' + (t.status === 'done' ? '' : '4 3') + '" opacity=".8"/><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" fill="' + c + '"/><text x="' + (x + 6).toFixed(1) + '" y="' + (y + 4).toFixed(1) + '" font-size="10" fill="currentColor">' + esc(t.where) + '</text>'; }).join('');
    const d = document.createElement('div'); d.className = 'lf-tripmap'; d.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" style="max-width:420px;display:block;margin:4px 0 8px" role="img" aria-label="Trips map"><rect width="' + W + '" height="' + H + '" rx="8" fill="rgba(127,127,127,.08)"/><polyline points="' + river + '" fill="none" stroke="#5ac8fa" stroke-width="3" opacity=".6"/>' + pts + '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="5" fill="currentColor"/><text x="' + (hx + 7).toFixed(1) + '" y="' + (hy - 5).toFixed(1) + '" font-size="10" font-weight="600" fill="currentColor">Montréal</text></svg>';
    return d;
  }
      const card = (title, ...kids) => h('section', { class: 'lf-card' }, h('h3', {}, title), ...kids);
      function message(text) { main.innerHTML = ''; main.appendChild(h('div', { class: 'ui-empty' }, text)); }

      async function get(view) {
        if (!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn())) throw Object.assign(new Error('signin'), { code: 'signin' });
        const F = await PatOS.account.cloud(); const token = await F.currentToken();
        const r = await fetch('/api/pat/life?view=' + view + (day && (view === 'timeline' || view === 'timelines') ? '&day=' + day : '') + (FR() ? '&lang=fr' : ''), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
        if (!r.ok) { let e = 'failed'; try { e = (await r.json()).error || e; } catch (x) {} throw Object.assign(new Error(e), { code: e }); }
        return r.json();
      }
      async function load() {
        if (busy) return; busy = true;
        try {
          const d = await get(tab);
          if (!win.el.isConnected) return;
          main.innerHTML = '';
          tr = (x) => (d.fr && typeof x === 'string' && d.fr[x]) || x; // (7.2: French where it's been translated; English until then)
          if (d.parts) { const before = JSON.stringify(parts); parts = d.parts; if (JSON.stringify(parts) !== before) drawTabs(); }
          if (tab === 'now') now(d); else if (tab === 'timeline') timeline(d); else if (tab === 'memories') memories(d); else (VIEWS[tab] || (() => message('…')))(d);
        } catch (e) {
          const c = e.code; if (!c) console.warn('LIFE view:', e); // (a bug in a view, not a network or sign-in problem: say so in the console)
          message(c === 'system' ? L('Only the PatOS account can watch Félix’s life.', 'Seul le compte PatOS peut suivre la vie de Félix.')
            : c === 'signin' ? L('Sign in with the PatOS account first.', 'Connecte-toi d’abord avec le compte PatOS.')
            : c === 'offline' ? L('Pat Intelligence’s computer isn’t reachable right now. Félix’s life goes on there; try again in a bit.', 'L’ordinateur de Pat Intelligence est injoignable pour l’instant. La vie de Félix continue là-bas; réessaie tantôt.')
            : L('Couldn’t load Félix’s life.', 'Impossible de charger la vie de Félix.'));
        } finally { busy = false; }
      }

      function head(d) {
        const s = d.scene || {};
        return h('div', { class: 'lf-live' + (s.live ? ' on' : '') },
          h('span', { class: 'lf-dot' }), h('b', {}, s.live ? (s.night ? L('Night scene now', 'Scène de nuit en cours') : L('Scene now', 'Scène en cours')) : L('Between scenes', 'Entre deux scènes')),
          h('small', {}, L('next scene at ', 'prochaine scène à ') + t(s.nextAt)));
      }
      function now(d) {
        const st = d.state || {}; const n = st.needs || {}; const e = d.emotions || {};
        main.appendChild(head(d));
        main.appendChild(h('div', { class: 'lf-grid' },
          card(L('Right now', 'En ce moment'), h('p', { class: 'lf-doing' }, st.doing || '…'), h('p', { class: 'lf-meta' }, (st.placeName || '') + ' · ' + L('since ', 'depuis ') + t(st.since)),
            h('p', { class: 'lf-meta' }, '$' + Number(st.money || 0).toFixed(2) + ' · ' + L('laptop: ', 'portable : ') + (st.laptop === 'felix' ? L('with him', 'avec lui') : L('at home', 'à la maison')))),
          ((d.stream || []).length ? card(L('What\'s going through his head', 'Ce qui lui passe par la tête'), ...d.stream.filter((x) => Date.parse(x.at) <= Date.now()).slice(-8).map((x) => h('div', { class: 'lf-ev' }, h('span', { class: 'lf-kind' }, t(x.at) + ' · ' + (x.caught ? L('back to it', 'revient') : x.onTask ? L('on task', 'sur sa tâche') : L('wandering', 'dans la lune'))), h('span', {}, tr(x.text)))),
            h('p', { class: 'lf-note' }, L('Every 15 minutes he\'s awake: three minutes of what goes through his head. What comes up is sampled from his state (what he\'s doing, his concerns, his body); his model only puts it into words. Model behaviour, not proof of experience.', 'Aux 15 minutes quand il est réveillé : trois minutes de ce qui lui passe par la tête. Ce qui monte est tiré de son état (ce qu’il fait, ses préoccupations, son corps); son modèle ne fait que le mettre en mots. Un comportement du modèle, pas une preuve d’expérience.'))) : null),
          card(L('Needs', 'Besoins'), bar(L('Energy', 'Énergie'), n.energy, 'n'), bar(L('Hunger (fed)', 'Faim (rassasié)'), n.hunger, 'n'), bar(L('Social', 'Social'), n.social, 'n'), bar(L('Fun', 'Plaisir'), n.fun, 'n')),
          card(L('Emotions (computed)', 'Émotions (calculées)'), ...['happiness', 'curiosity', 'stress', 'loneliness', 'confidence', 'boredom'].map((k) => bar(k, e[k], 'e')),
            h('p', { class: 'lf-note' }, L('Internal variables kept by fixed rules, not feelings the model announces.', 'Des variables internes tenues par des règles fixes, pas des sentiments annoncés par le modèle.'))),
          (d.plans && d.plans.length) ? card(L('Plans (from his conversations)', 'Plans (de ses conversations)'), ...d.plans.map((p) => h('div', { class: 'lf-dec' }, h('b', {}, p.date + (p.minute != null ? ' · ' + String(Math.floor(p.minute / 60)).padStart(2, '0') + ':' + String(p.minute % 60).padStart(2, '0') : '')), h('small', {}, p.text)))) : null,
          d.mind ? card(L('His mind', 'Sa tête'), bar(L('Self-control', 'Autocontrôle'), d.mind.control, 'e'),
            ...['school', 'training', 'social'].map((k) => bar(L('Motivation: ', 'Motivation : ') + ({ school: L('school', 'école'), training: L('training', 'entraînement'), social: L('people', 'monde') })[k], (d.mind.motivation || {})[k], 'e')),
            ...(d.mind.tasks || []).map((x) => h('div', { class: 'lf-goal' }, h('span', {}, x.text + ' · ' + x.due + (x.remembered ? '' : L(' (forgotten)', ' (oublié)'))), bar('', x.progress, 'g'))),
            ...(d.mind.worries || []).slice(0, 3).map((w) => h('p', { class: 'lf-meta' }, L('Worried: ', 'Inquiet : ') + w.text)),
            ...(d.mind.onMind || []).slice(0, 3).map((w) => h('p', { class: 'lf-meta' }, L('On his mind: ', 'En tête : ') + w)),
            d.mind.training ? h('p', { class: 'lf-meta' }, L('Training: ', 'Entraînement : ') + d.mind.training.sessions + L(' sessions, ', ' séances, ') + d.mind.training.skipped + L(' skipped, streak ', ' sautées, série de ') + d.mind.training.streak) : null) : null,
          card(L('Goals', 'Objectifs'), ...(d.goals || []).map((g) => h('div', { class: 'lf-goal' }, h('span', {}, g.text + (g.due ? ' · ' + g.due : '')), bar('', g.progress, 'g')))),
          card(L('Last decisions', 'Dernières décisions'), ...(d.decisions || []).map((a) => h('div', { class: 'lf-dec' }, h('b', {}, a.scene.slice(11) + ' · ' + a.chosen), h('small', {}, (a.by === 'model' ? L('his choice', 'son choix') : L('rules', 'règles')) + (a.thought ? ' — “' + a.thought + '”' : '') + (a.note && a.note !== 'accepted' ? ' (' + a.note + ')' : ''))))),
          card(L('Recent', 'Récent'), ...(d.recent || []).filter((x) => x.kind !== 'scene').map((x) => h('div', { class: 'lf-ev k-' + x.kind }, h('span', { class: 'lf-time' }, t(x.at)), h('span', {}, x.text))))));
      }
      function timeline(d) {
        day = d.day;
        const shift = (n) => { const x = new Date(day + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); day = x.toISOString().slice(0, 10); load(); };
        main.appendChild(h('div', { class: 'lf-day' }, h('button', { class: 'btn', onclick: () => shift(-1) }, '‹'), h('b', {}, new Date(day + 'T12:00:00Z').toLocaleDateString(PatOS.locale, { weekday: 'long', month: 'long', day: 'numeric' })), h('button', { class: 'btn', onclick: () => shift(1), disabled: day >= d.today }, '›')));
        const list = h('div', { class: 'lf-tl' });
        const evs = d.events || []; if (!evs.length) list.appendChild(h('div', { class: 'ui-empty' }, L('Nothing recorded that day.', 'Rien d’enregistré cette journée-là.')));
        for (const x of evs) {
          if (x.kind === 'scene') { list.appendChild(h('div', { class: 'lf-scene' + (/Night/.test(x.text) ? ' night' : '') }, x.scene.slice(11) + (/Night/.test(x.text) ? ' · ' + L('night', 'nuit') : ''))); continue; }
          const thought = x.data && x.data.thought ? h('small', { class: 'lf-th' }, '“' + x.data.thought + '”') : null;
          list.appendChild(h('div', { class: 'lf-ev k-' + x.kind }, h('span', { class: 'lf-kind' }, x.kind), h('span', {}, x.text, thought)));
        }
        main.appendChild(list);
      }
      function memories(d) {
        main.appendChild(h('div', { class: 'lf-tl' }, ...(d.memories || []).map((m) => h('div', { class: 'lf-ev k-' + m.kind }, h('span', { class: 'lf-kind' }, m.kind + (m.source === 'life' ? ' · life' : '')), h('span', {}, m.summary, h('small', { class: 'lf-th' }, String(m.when).slice(0, 16).replace('T', ' ')))))));
      }
      // ---------- Félix plan 7: the world's views ----------
      let tr = (x) => x;
      function drawTabs() { tabs.innerHTML = ''; TABS.filter(([id]) => (id !== 'health' || parts.health) && (id !== 'computer' || parts.computer)).forEach(([id, label]) => tabs.appendChild(h('button', { class: 'lf-tab' + (tab === id ? ' on' : ''), role: 'tab', 'data-tab': id, onclick: () => { tab = id; [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); load(); } }, label))); }
      const row = (a, b, cls) => h('div', { class: 'lf-ev' + (cls ? ' ' + cls : '') }, h('span', { class: 'lf-kind' }, a), h('span', {}, b));
      const VIEWS = {
        map(d) {
          // (a real map: true proportions (km, not stretched degrees), two framings (Verdun, all of Montréal), zoom with the
          // wheel or the buttons, drag to move; whole metro lines; labels placed so they don't overlap or leave the frame;
          // places out of view shown at the edge with their direction and distance; who's where; a list by distance)
          const m = d.map || {}; const W = 820, H = 460, PAD = 34, NS = 'http://www.w3.org/2000/svg';
          // (4.6.0 beta 7: the expanded world, by category; a ring of the category's colour, and chips to show or hide each one)
          const GROUPS = { food: ['restaurant', 'cafe', 'bakery', 'bar', 'grocery'], shops: ['store', 'mall', 'pharmacy', 'bank', 'business'], health: ['hospital', 'clinic'], services: ['police', 'fire', 'public'], community: ['community', 'culture', 'worship', 'venue', 'cinema'], sport: ['sport', 'park'], school: ['school', 'workplace'], homes: ['home', 'residence'] };
          const GCOL = { food: '#ff9f0a', shops: '#ffd60a', health: '#ff375f', services: '#64d2ff', community: '#bf5af2', sport: '#30d158', school: '#5e5ce6', homes: '#ac8e68' };
          const GNAME = { food: L('Food', 'Bouffe'), shops: L('Shops', 'Commerces'), health: L('Health', 'Santé'), services: L('Services', 'Services'), community: L('Community', 'Communauté'), sport: L('Sport & parks', 'Sport et parcs'), school: L('School & work', 'École et travail'), homes: L('Homes', 'Maisons') };
          const groupOf = (p) => Object.keys(GROUPS).find((g) => GROUPS[g].includes(p.kind)) || 'shops';
          const places = (m.places || []).filter((p) => Array.isArray(p.coord) && (!mapHide.has(groupOf(p)) || (m.felix && p.id === m.felix.place))), stations = (m.stations || []).filter((p) => Array.isArray(p.coord));
          const all = [...places, ...stations]; if (!all.length) return message(L('No map yet.', 'Pas encore de carte.'));
          const LAT0 = 45.47, KX = 111.32 * Math.cos((LAT0 * Math.PI) / 180), KY = 110.57;
          const km = (c) => [(c[1] + 73.57) * KX, (c[0] - LAT0) * KY];
          const byId = Object.fromEntries(all.map((p) => [p.id, p])); const felixAt = m.felix ? (m.felix.coord ? { id: 'felix:moving', name: L('on his way to ', 'en route vers ') + (m.felix.travelling || ''), coord: m.felix.coord } : byId[m.felix.place]) : null;
          const verdun = all.filter((p) => (p.area || '').includes('verdun') || /station:(verdun|de_l_eglise)/.test(p.id));
          const fit = (ps) => { const xs = ps.map((p) => km(p.coord)[0]), ys = ps.map((p) => km(p.coord)[1]); const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
            const s = Math.min((W - 2 * PAD - 120) / Math.max(0.2, x1 - x0), (H - 2 * PAD) / Math.max(0.2, y1 - y0), 1600); return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s }; };
          if (!mapView) mapView = { ...fit(verdun.length ? verdun : all), preset: 'verdun' };
          const V = mapView; const sx = (p) => W / 2 + (km(p.coord)[0] - V.cx) * V.s, sy = (p) => H / 2 - (km(p.coord)[1] - V.cy) * V.s;
          const inView = (x, y, m0 = 6) => x >= m0 && x <= W - m0 && y >= m0 && y <= H - m0;
          const dist = (a, b) => { const A = km(a.coord), B = km(b.coord); return Math.hypot(A[0] - B[0], A[1] - B[1]); };
          const nice = (p) => tr(p.name.replace(/ \(.*\)$/, ''));
          const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('style', 'width:100%;height:auto;max-height:480px;background:rgba(127,127,127,.06);border-radius:12px;touch-action:none;cursor:grab;user-select:none');
          const el = (tag, at, text, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; (parent || svg).appendChild(e); return e; };
          const color = (p) => (p.id.startsWith('station:') ? '#fff' : p.status === 'closed' ? '#ff453a' : p.open ? '#30d158' : '#8e8e93');
          const boxes = []; let hidden = 0; const note = h('span', {});
          function paint() {
          svg.replaceChildren(); boxes.length = 0; hidden = 0;
          // a faint 1 km grid, a scale bar and north
          { const step = V.s * (V.s > 600 ? 0.25 : 1); const ox = (W / 2 - V.cx * V.s) % step, oy = (H / 2 + V.cy * V.s) % step;
            for (let x = ox; x < W; x += step) el('line', { x1: x, y1: 0, x2: x, y2: H, stroke: 'currentColor', opacity: 0.05 }); for (let y = oy; y < H; y += step) el('line', { x1: 0, y1: y, x2: W, y2: y, stroke: 'currentColor', opacity: 0.05 });
            const bar = [0.1, 0.2, 0.5, 1, 2, 5].find((k) => k * V.s >= 60) || 5; el('line', { x1: 16, y1: H - 16, x2: 16 + bar * V.s, y2: H - 16, stroke: 'currentColor', 'stroke-width': 2, opacity: 0.6 }); el('text', { x: 16, y: H - 22, 'font-size': 10, fill: 'currentColor', opacity: 0.6 }, bar < 1 ? bar * 1000 + ' m' : bar + ' km');
            el('text', { x: W - 18, y: 22, 'font-size': 12, 'font-weight': 700, fill: 'currentColor', opacity: 0.5, 'text-anchor': 'middle' }, 'N'); el('path', { d: 'M' + (W - 18) + ' 26 l-5 12 l5 -3 l5 3 z', fill: 'currentColor', opacity: 0.5 }); }
          // (beta 10) the river, the parks, the canal and the main streets, under everything
          for (const sh of m.shapes || []) { const pts = (sh.area || sh.line || []).map((c) => sx({ coord: c }) + ',' + sy({ coord: c })).join(' '); if (!pts) continue;
            if (sh.area) el('polygon', { points: pts, fill: sh.kind === 'water' ? 'rgba(10,132,255,.18)' : 'rgba(48,209,88,.14)', stroke: 'none' }); else el('polyline', { points: pts, fill: 'none', stroke: sh.kind === 'canal' ? 'rgba(10,132,255,.45)' : 'currentColor', 'stroke-width': sh.kind === 'canal' ? 3 : 2, opacity: sh.kind === 'canal' ? 1 : 0.16, 'stroke-linecap': 'round' }); }
          // whole metro lines, in station order (they run off the map like real lines do)
          for (const l of m.lines || []) { const ps = (l.stations || []).map((id) => byId[id]).filter(Boolean); if (ps.length < 2) continue;
            el('polyline', { points: ps.map((p) => sx(p) + ',' + sy(p)).join(' '), fill: 'none', stroke: l.mode === 'bus' ? '#8e8e93' : /orange/.test(l.id) ? '#ff9f0a' : '#30d158', 'stroke-dasharray': l.mode === 'bus' ? '6 5' : 'none', 'stroke-width': l.mode === 'bus' ? 3 : 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.55 }); }
          // labels: greedy placement, never overlapping, never outside
          const free = (b) => b.x0 >= 2 && b.x1 <= W - 2 && b.y0 >= 2 && b.y1 <= H - 2 && !boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
          const label = (x, y, text, size, r, bold) => { const w = text.length * size * 0.56, hgt = size + 2;
            for (const [dx, dy, anchor] of [[r + 4, size / 3, 'start'], [-(r + 4), size / 3, 'end'], [0, -(r + 5), 'middle'], [0, r + size + 3, 'middle']]) {
              const x0 = anchor === 'start' ? x + dx : anchor === 'end' ? x + dx - w : x - w / 2; const b = { x0, x1: x0 + w, y0: y + dy - size, y1: y + dy - size + hgt };
              if (free(b)) { boxes.push(b); el('text', { x: x + dx, y: y + dy, 'font-size': size, 'font-weight': bold ? 700 : 400, fill: 'currentColor', opacity: bold ? 1 : 0.85, 'text-anchor': anchor }, text); return true; } }
            return false; };
          const shown = all.filter((p) => inView(sx(p), sy(p))); const off = places.filter((p) => !inView(sx(p), sy(p)));
          // markers first (so labels keep clear of them), Félix and open places above the rest
          for (const p of shown) { const st = p.id.startsWith('station:'); const r = st ? (p.bus ? 3 : 4.5) : 6; boxes.push({ x0: sx(p) - r, x1: sx(p) + r, y0: sy(p) - r, y1: sy(p) + r });
            const c = el('circle', { onclick: '', cx: sx(p), cy: sy(p), r, fill: color(p), stroke: st ? (p.bus ? '#8e8e93' : '#30d158') : GCOL[groupOf(p)], 'stroke-width': st ? 2 : 2.5, style: 'cursor:pointer' }); el('title', {}, nice(p) + (p.sign ? ' — ' + tr(p.sign) : '') + (st ? '' : p.status === 'closed' ? L(' (closed)', ' (fermé)') : p.open ? L(' (open)', ' (ouvert)') : L(' (closed now)', ' (fermé là)')), c); }
          if (felixAt && inView(sx(felixAt), sy(felixAt))) { el('circle', { cx: sx(felixAt), cy: sy(felixAt), r: 13, fill: 'rgba(10,132,255,.18)' }); el('circle', { cx: sx(felixAt), cy: sy(felixAt), r: 7, fill: '#0a84ff', stroke: '#fff', 'stroke-width': 2 }); label(sx(felixAt), sy(felixAt), 'Félix', 12, 13, true); }
          // who else is where (initials, next to the place)
          const people = (m.people || []).filter((q) => q.place && byId[q.place] && inView(sx(byId[q.place]), sy(byId[q.place])));
          const atPlace = {}; for (const q of people) (atPlace[q.place] = atPlace[q.place] || []).push(q);
          for (const [pid, qs] of Object.entries(atPlace)) qs.forEach((q, i) => { const x = sx(byId[pid]) - 10 - i * 15, y = sy(byId[pid]) - 13; boxes.push({ x0: x - 7, x1: x + 7, y0: y - 7, y1: y + 7 }); const g = el('circle', { cx: x, cy: y, r: 7, fill: '#bf5af2', stroke: '#fff', 'stroke-width': 1 }); el('title', {}, q.name + ' — ' + tr(q.doing), g); el('text', { x, y: y + 3.5, 'font-size': 9, 'font-weight': 700, fill: '#fff', 'text-anchor': 'middle' }, (q.name.replace(/^his /, '')[0] || '?').toUpperCase()); });
          const order = shown.filter((p) => p !== felixAt).sort((a, b) => (a.id.startsWith('station:') ? 1 : 0) - (b.id.startsWith('station:') ? 1 : 0) || (felixAt ? dist(a, felixAt) - dist(b, felixAt) : 0));
          for (const p of order) if (!label(sx(p), sy(p), nice(p), p.id.startsWith('station:') ? 10 : 11, 6)) hidden++;
          // places out of view: at the edge, grouped by direction, with the distance
          if (off.length) { const center = { coord: [V.cy / KY + LAT0, V.cx / KX - 73.57] }; const groups = {};
            for (const p of off) { const a = Math.atan2(-(sy(p) - H / 2), sx(p) - W / 2); const k = Math.round(a / (Math.PI / 4)); (groups[k] = groups[k] || []).push(p); }
            for (const [k, ps] of Object.entries(groups)) { const a = Number(k) * (Math.PI / 4); const ex = W / 2 + Math.cos(a) * (W / 2 - 70), ey = H / 2 - Math.sin(a) * (H / 2 - 24); const arrow = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'][((Number(k) % 8) + 8) % 8];
              const txt = arrow + ' ' + ps.slice(0, 3).map((p) => nice(p) + ' ' + dist(p, center).toFixed(1) + ' km').join(', ') + (ps.length > 3 ? ' +' + (ps.length - 3) : '');
              const w = txt.length * 10 * 0.56; const x = Math.max(6 + w / 2, Math.min(W - 6 - w / 2, ex)); el('text', { x, y: ey, 'font-size': 10, fill: 'currentColor', opacity: 0.6, 'text-anchor': 'middle' }, txt); } }
          note.textContent = hidden ? L(hidden + ' labels hidden to keep it readable (hover a dot, or zoom in). ', hidden + ' noms cachés pour que ça reste lisible (survole un point, ou zoome). ') : '';
          }
          paint();
          // (beta 10) a place's panel: click a dot
          const panel = h('div', { class: 'lf-grid' }); svg.addEventListener('click', (e) => { const t0 = e.target; if (!t0 || t0.tagName !== 'circle') return; const ttl = t0.querySelector('title'); const nm = ttl ? ttl.textContent.split(' — ')[0].split(' (')[0] : ''; const p = places.find((q) => nice(q) === nm); if (!p) return; panel.innerHTML = '';
            panel.appendChild(card(nice(p), h('p', { class: 'lf-meta' }, (p.kind || '') + ' · ' + (p.status === 'closed' ? L('closed', 'fermé') + (p.sign ? ' — ' + tr(p.sign) : '') : p.open ? L('open now', 'ouvert là') : L('closed now', 'fermé là')) + (p.basis ? ' · ' + p.basis : '')), ...(p.about ? [h('p', { class: 'lf-meta' }, tr(p.about))] : []), ...((p.services || []).length ? [h('p', { class: 'lf-meta' }, L('Here: ', 'Ici : ') + p.services.join(', '))] : []), ...((p.staffNow || []).length ? [h('p', { class: 'lf-meta' }, L('Working now (people he knows): ', 'Travaille là (du monde qu’il connaît) : ') + p.staffNow.join(', '))] : []), ...((p.events || []).length ? [h('p', { class: 'lf-meta' }, L('Going on: ', 'En cours : ') + p.events.map(tr).join('; '))] : []), h('p', { class: 'lf-meta' }, p.visited ? L('He\'s been here.', 'Il est déjà venu.') : L('He\'s never been here.', 'Il est jamais venu.')))); });
          // interaction: wheel zoom around the pointer, drag to move
          const toSvg = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
          const zoom = (f, px, py) => { const kx = V.cx + (px - W / 2) / V.s, ky = V.cy - (py - H / 2) / V.s; V.s = Math.max(40, Math.min(6000, V.s * f)); V.cx = kx - (px - W / 2) / V.s; V.cy = ky + (py - H / 2) / V.s; V.preset = null; paint(); };
          svg.addEventListener('wheel', (e) => { e.preventDefault(); const [px, py] = toSvg(e); zoom(e.deltaY < 0 ? 1.25 : 0.8, px, py); }, { passive: false });
          let drag = null; svg.addEventListener('pointerdown', (e) => { drag = { p: toSvg(e), cx: V.cx, cy: V.cy }; svg.setPointerCapture(e.pointerId); svg.style.cursor = 'grabbing'; });
          svg.addEventListener('pointermove', (e) => { if (!drag) return; const [px, py] = toSvg(e); V.cx = drag.cx - (px - drag.p[0]) / V.s; V.cy = drag.cy + (py - drag.p[1]) / V.s; V.preset = null; if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) drag.raf = 0; paint(); }); });
          svg.addEventListener('pointerup', () => { drag = null; svg.style.cursor = 'grab'; });
          const redraw = () => { main.innerHTML = ''; VIEWS.map(d); };
          const btn = (text, on, f) => h('button', { class: 'btn' + (on ? ' on' : ''), onclick: f }, text);
          main.appendChild(h('div', { class: 'lf-day' }, h('b', {}, L('Félix is at ', 'Félix est à ') + (felixAt ? nice(felixAt) : '…') + (m.felix && m.felix.travelling ? L(' (on his way to ', ' (en route vers ') + m.felix.travelling + ')' : '')),
            btn('Verdun', V.preset === 'verdun', () => { Object.assign(V, fit(verdun), { preset: 'verdun' }); redraw(); }), btn('Montréal', V.preset === 'all', () => { Object.assign(V, fit(all), { preset: 'all' }); redraw(); }),
            btn('+', false, () => zoom(1.4, W / 2, H / 2)), btn('−', false, () => zoom(1 / 1.4, W / 2, H / 2))));
          main.appendChild(h('div', { class: 'lf-day' }, ...Object.keys(GROUPS).map((g) => h('button', { class: 'btn' + (mapHide.has(g) ? '' : ' on'), style: { borderColor: GCOL[g] }, onclick: () => { if (mapHide.has(g)) mapHide.delete(g); else mapHide.add(g); redraw(); } }, '● ' + GNAME[g] + ' (' + (m.places || []).filter((p) => groupOf(p) === g).length + ')'))));
          main.appendChild(svg); main.appendChild(panel);
          main.appendChild(h('p', { class: 'lf-note' }, L('● green: open · grey: closed now · red: closed for a reason · blue: Félix · purple: someone he knows · white: metro · dashed grey: the bus. Scroll to zoom, drag to move, click a place below to go there. ', '● vert : ouvert · gris : fermé là · rouge : fermé pour une raison · bleu : Félix · mauve : quelqu’un qu’il connaît · blanc : métro · gris pointillé : l’autobus. Défile pour zoomer, glisse pour bouger, clique un lieu en bas pour y aller. ') , note, L('Coordinates approximate.', 'Coordonnées approximatives.')));
          const listed = places.slice().sort((a, b) => (felixAt ? dist(a, felixAt) - dist(b, felixAt) : 0));
          main.appendChild(h('div', { class: 'lf-grid' },
            card(L('Places, nearest first', 'Lieux, du plus proche'), ...listed.map((p) => h('div', { class: 'lf-ev', style: { cursor: 'pointer' }, onclick: () => { const c = km(p.coord); Object.assign(V, { cx: c[0], cy: c[1], s: Math.max(V.s, 1200), preset: null }); redraw(); } },
              h('span', { style: { color: color(p) === '#fff' ? '' : color(p), flex: '0 0 auto' } }, '●'), h('span', {}, nice(p) + (felixAt ? ' · ' + (dist(p, felixAt) < 1 ? Math.round(dist(p, felixAt) * 1000) + ' m' : dist(p, felixAt).toFixed(1) + ' km') : '') + (p.sign ? ' — ' + tr(p.sign) : ''))))),
            card(L('The others, right now', 'Les autres, en ce moment'), ...(m.people || []).map((p) => row(p.name, tr(p.doing) + (p.place && byId[p.place] ? ' · ' + nice(byId[p.place]) : ''))))));
        },
        world(d) {
          const w = d.world || {}; const c = w.conditions || {};
          main.appendChild(h('div', { class: 'lf-grid' },
            card(L('Weather and season', 'Météo et saison'), h('p', { class: 'lf-doing' }, c.weather ? tr(c.weather.now) + ', ' + c.weather.tempC + '°C' : '—'), h('p', { class: 'lf-meta' }, (c.season || '') + (c.dark ? L(' · dark', ' · noir') : '') + (c.groundSnow ? L(' · snow on the ground', ' · neige au sol') : ''))),
            card(L('Going on', 'En cours'), ...((w.events || []).length ? w.events.map((e) => row(e.kind + (e.visibility === 'private' ? ' 🔒' : ''), tr(e.what) + (e.status !== 'active' ? ' (' + e.status + ')' : ''))) : [h('p', { class: 'lf-meta' }, L('Nothing special: a quiet day.', 'Rien de spécial : une journée tranquille.'))])),
            card(L('Prices', 'Prix'), ...(w.prices || []).map((p) => row(tr(p.name), '$' + Number(p.amount).toFixed(2) + ' / ' + p.unit)))));
          main.appendChild(card(L('What changed in the world (and whether he noticed)', 'Ce qui a changé dans le monde (pis s’il l’a remarqué)'), ...(w.history || []).slice(0, 40).map((x) => row(t(x.at) + (x.noticedByHim ? ' 👁' : ''), x.entity.replace(/^\w+:/, '') + ': ' + tr(x.cause)))));
        },
        people(d) {
          main.appendChild(h('div', { class: 'lf-grid' }, ...(d.people || []).map((p) => card(p.name, h('p', { class: 'lf-doing' }, tr(p.now)), bar(L('Mood', 'Humeur'), p.mood, 'e'), bar(L('Stress', 'Stress'), p.stress, 'e'), bar(L('Close to him', 'Proche de lui'), p.closeness, 'g'), bar(L('Trusts him', 'Lui fait confiance'), p.trust, 'g'),
            h('p', { class: 'lf-meta' }, L('Knows ', 'Sait ') + p.knows.length + L(' things about the world (seen or told)', ' affaires du monde (vues ou racontées)')), ...p.memoriesOfHim.slice(0, 3).map((m) => h('p', { class: 'lf-meta' }, '· ' + tr(m.what))), ...(p.mind ? [h('p', { class: 'lf-meta' }, L('Thinks he’s: ', 'Pense qu’il est : ') + L('reliable ', 'fiable ') + Math.round(p.mind.beliefs.reliable * 100) + '% · ' + L('cares ', 'tient à elle/lui ') + Math.round(p.mind.beliefs.cares * 100) + '% · ' + L('around ', 'dispo ') + Math.round(p.mind.beliefs.around * 100) + '%'), ...p.mind.intents.filter((x) => x.status === 'pending').slice(0, 2).map((x) => h('p', { class: 'lf-meta' }, L('Means to: ', 'A l’intention de : ') + tr(x.about))), ...p.mind.readings.slice(0, 1).map((r) => h('p', { class: 'lf-meta' }, L('Read it as: ', 'L’a pris comme : ') + '“' + tr(r.read) + '”'))] : []), ...((p.hisModel || []).length ? [h('p', { class: 'lf-meta' }, L('Félix thinks they know: ', 'Félix pense qu’ils savent : ') + p.hisModel.slice(-3).map((b) => b.entity.replace(/^place:/, '') + ' ' + (b.status === 'closed' ? L('closed', 'fermé') : L('open', 'ouvert')) + ' (' + ({ 'saw-with-me': L('saw it with him', 'vu avec lui'), 'i-told': L('he told them', 'il leur a dit'), 'they-told': L('they told him', 'ils lui ont dit') }[b.how] || b.how) + ')').join(', '))] : [])))));
          if ((d.others || []).length) { const ST = { familiar: L('a familiar face', 'une face connue'), met: L('met', 'rencontré'), acquaintance: L('an acquaintance', 'une connaissance'), friend: L('a friend', 'un ami') };
            main.appendChild(h('h3', { class: 'lf-h' }, L('People he\'s met (' + d.others.length + ')', 'Les gens qu’il a rencontrés (' + d.others.length + ')')));
            main.appendChild(h('div', { class: 'lf-grid' }, ...d.others.map((o) => card(o.name || tr(o.knownAs), h('p', { class: 'lf-doing' }, (ST[o.stage] || o.stage) + (o.how ? ' · ' + tr(o.how) : '')), ...(o.role ? [h('p', { class: 'lf-meta' }, tr(o.role))] : [h('p', { class: 'lf-meta' }, tr(o.knownAs))]), ...(o.history ? [h('p', { class: 'lf-meta' }, tr(o.history))] : []), ...(o.goal ? [h('p', { class: 'lf-meta' }, L('Wants: ', 'Veut : ') + tr(o.goal))] : []), ...(o.now ? [h('p', { class: 'lf-meta' }, L('Now: ', 'Là : ') + tr(o.now))] : []),
              bar(L('He likes them', 'Il l’aime bien'), o.liking, 'g'), bar(L('Close', 'Proche'), o.close, 'g'), h('p', { class: 'lf-meta' }, L('Seen ', 'Vu ') + o.seen + L(' times · talked ', ' fois · a jasé ') + o.talks + L(' times · ', ' fois · ') + Math.round(o.hours) + L(' h together', ' h ensemble')), ...(o.heard || []).slice(-2).map((x) => h('p', { class: 'lf-meta' }, '· ' + tr(x))))))); }
          if ((d.commitments || []).length) main.appendChild(card(L('His commitments', 'Ses engagements'), ...d.commitments.map((c) => row(c.status + ' · ' + c.kind, tr(c.text) + ' — ' + c.date + (c.why ? ' (' + tr(c.why) + ')' : '')))));
        },
        timelines(d) {
          day = d.day; const shift = (n) => { const x = new Date(day + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); day = x.toISOString().slice(0, 10); load(); };
          main.appendChild(h('div', { class: 'lf-day' }, h('button', { class: 'btn', onclick: () => shift(-1) }, '‹'), h('b', {}, new Date(day + 'T12:00:00Z').toLocaleDateString(PatOS.locale, { weekday: 'long', month: 'long', day: 'numeric' })), h('button', { class: 'btn', onclick: () => shift(1) }, '›')));
          const tl = d.timelines || { world: [], his: [] };
          main.appendChild(h('div', { class: 'lf-grid', style: { gridTemplateColumns: '1fr 1fr' } },
            card(L('The world (what happened)', 'Le monde (ce qui s’est passé)'), ...(tl.world.length ? tl.world.map((x) => row(t(x.at) + (x.noticedByHim ? ' 👁' : ''), tr(x.cause))) : [h('p', { class: 'lf-meta' }, '—')])),
            card(L('Félix (what he experienced)', 'Félix (ce qu’il a vécu)'), ...(tl.his.length ? tl.his.map((x) => row(t(x.at) + ' · ' + x.mode, tr(x.text))) : [h('p', { class: 'lf-meta' }, '—')]))));
          main.appendChild(h('p', { class: 'lf-note' }, L('👁: he noticed it. The world goes on whether he knows or not; he only knows what he perceived or was told.', '👁 : il l’a remarqué. Le monde continue qu’il le sache ou pas; il sait juste ce qu’il a perçu ou ce qu’on lui a dit.')));
        },
        mind(d) {
          const m = d.mindView || {};
          main.appendChild(h('div', { class: 'lf-grid' },
            card(L('Wondering about', 'Se demande'), ...((m.questions || []).length ? m.questions.map((q) => row(q.status, tr(q.text) + (q.answer ? ' → ' + tr(q.answer.text) : ''))) : [h('p', { class: 'lf-meta' }, '—')])),
            card(L('His story, week by week', 'Son histoire, semaine par semaine'), ...((m.story || []).length ? m.story.map((c) => h('p', { class: 'lf-meta' }, tr(c.text))) : [h('p', { class: 'lf-meta' }, L('No chapter yet (the first comes on a Sunday night).', 'Pas encore de chapitre (le premier vient un dimanche soir).'))])),
            card(L('What he\'s learned works', 'Ce qu’il a appris qui marche'), ...((m.strategies || []).length ? m.strategies.map((s) => row('v' + s.version + (s.retired ? ' ✗' : ''), L('when ', 'quand ') + s.situation + ': ' + s.activity + ' (+' + s.effect + ', ' + s.n + ')')) : [h('p', { class: 'lf-meta' }, '—')])),
            card(L('“What if…”', '« Et si… »'), ...((m.counterfactuals || []).length ? m.counterfactuals.map((c) => h('p', { class: 'lf-meta' }, tr(c.text))) : [h('p', { class: 'lf-meta' }, '—')])),
            card(L('Dreams (as he remembers them)', 'Rêves (comme il s’en souvient)'), ...((m.dreams || []).length ? m.dreams.map((x) => row(x.kind + ' · ' + x.level, tr(x.recollection))) : [h('p', { class: 'lf-meta' }, L('None he remembers.', 'Aucun dont il se souvient.'))]), ...(m.beliefs || []).map((b) => h('p', { class: 'lf-meta' }, L('Believes (from a dream): ', 'Croit (d’un rêve) : ') + tr(b.text)))),
            ...((m.intends || []).length ? [card(L('What he means to do', 'Ce qu’il a l’intention de faire'), ...m.intends.map((x) => h('div', { class: 'lf-dec' }, h('b', {}, tr(x.goal.charAt(0).toUpperCase() + x.goal.slice(1)) + ' · ' + ({ pending: L('on his mind', 'dans sa tête'), executing: L('doing it now', 'en train'), awaiting: L('waiting for an answer', 'attend une réponse'), done: L('done', 'fait') }[x.status] || x.status)),
              ...x.thoughts.slice(-2).map((t) => h('small', {}, L('Thought: ', 'Pensée : ') + '“' + t + '”')), x.did ? h('small', {}, t(x.did.at) + ' · ' + (x.did.channel === 'text' ? L('texted: ', 'a texté : ') : L('said: ', 'a dit : ')) + '“' + x.did.message + '”') : null, x.answer ? h('small', {}, L('Answer: ', 'Réponse : ') + x.answer) : null)))] : []),
            ...(m.ego ? [
              card(L('How he sees himself', 'Comment il se voit'), bar(L('Self-esteem now', 'Estime de soi là'), m.ego.esteem.state, 'g'), bar(L('Self-esteem (lasting)', 'Estime de soi (durable)'), m.ego.esteem.trait, 'g'), bar(L('Feels valued', 'Se sent apprécié'), m.ego.esteem.sociometer, 'g'), bar(L('Humility', 'Humilité'), m.ego.humility, 'g'),
                ...m.ego.domains.map((x) => bar(tr(x.label) + ' (' + L('sure ', 'sûr ') + Math.round(x.certainty * 100) + '%, ' + L('matters ', 'compte ') + Math.round(x.importance * 100) + '%)', x.level, 'g'))),
              card(L('About himself, lately', 'Sur lui-même, dernièrement'), ...(m.ego.threat ? [h('p', { class: 'lf-meta' }, '⚡ ' + tr(m.ego.threat.text))] : []), ...m.ego.pending.map((p) => row(L('to rethink ', 'à repenser ') + t(p.due), tr(p.about))),
                ...(m.ego.episodes.length ? m.ego.episodes.slice(0, 10).map((e) => row(e.response + (e.emotion ? ' · ' + e.emotion : ''), tr(e.text))) : [h('p', { class: 'lf-meta' }, '—')]), ...m.ego.comparisons.slice(0, 4).map((c) => row(c.response, c.who + ' · ' + c.domain + ' (' + c.other + ' / ' + c.self + ')'))),
              card(L('Who he is (changes only over weeks)', 'Qui il est (change seulement sur des semaines)'), ...m.ego.identity.map((a) => bar(tr(a.text), a.certainty, 'g'))),
              h('p', { class: 'lf-note' }, L('Computed records of his self-concept (levels, attributions, defence, reconsideration), not reports of experience.', 'Des enregistrements calculés de son image de soi (niveaux, attributions, défense, remise en question), pas des comptes rendus d’expérience.'))] : []),
            card(L('What he did lately', 'Ce qu’il a fait dernièrement'), h('p', { class: 'lf-meta' }, Object.entries(m.deedCounts || {}).map(([k, n]) => ({ completed: L('done', 'fait'), failed: L('failed', 'raté'), interrupted: L('interrupted', 'interrompu'), abandoned: L('gave up', 'abandonné'), attempted: L('ongoing', 'en cours'), decided: L('decided', 'décidé'), wanted: L('wanted', 'voulu') }[k] || k) + ' ' + n).join(' · ') || '—'), ...(m.deeds || []).slice(0, 10).map((x) => row(({ completed: '✓', failed: '✗', interrupted: '⏸', abandoned: '↩', attempted: '…', decided: '·', wanted: '·' }[x.status] || x.status) + ' ' + t(x.at), tr(x.what) + (x.why && x.why.length ? ' — ' + tr(x.why[x.why.length - 1].replace(/^\w+: /, '')) : '')))),
            card(L('Reading people', 'Lire le monde'), h('p', { class: 'lf-meta' }, m.readingAccuracy && m.readingAccuracy.checked ? L('Right ', 'Juste ') + m.readingAccuracy.right + '/' + m.readingAccuracy.checked : '—'), ...(m.readings || []).slice(0, 5).map((r) => row(r.outcome || L('open', 'ouvert'), tr(r.text))))));
        },
        health(d) { const x = d.health; if (!x) return message(L('Not part of his life yet.', 'Pas encore dans sa vie.')); main.appendChild(h('div', { class: 'lf-grid' }, card(L('Body', 'Corps'), ...Object.entries(x.body || {}).map(([k, v]) => bar(k, v, 'e')), ...(x.illness ? [h('p', { class: 'lf-meta' }, tr(x.illness.text))] : [])), card(L('Skills', 'Habiletés'), ...Object.entries(x.skills || {}).map(([k, v]) => bar(k, v.level, 'g'))),...(x.sleep ? [card(L('Sleep and alertness', 'Sommeil et vigilance'), bar(L('Sleepiness now', 'Somnolence là'), x.sleep.sleepiness, 'e'), bar(L('Sleep pressure (Process S)', 'Pression de sommeil (processus S)'), x.sleep.pressure, 'e'), h('p', { class: 'lf-meta' }, L('Body clock peak ', 'Pic de l’horloge ') + Math.floor(x.sleep.peakAt) + ':' + String(Math.round((x.sleep.peakAt % 1) * 60)).padStart(2, '0') + (x.sleep.caffeineMg ? ' · ' + L('caffeine ', 'caféine ') + x.sleep.caffeineMg + ' mg' : '') + (x.sleep.avgSleep7 ? ' · ' + L('last 7 nights: ', '7 dernières nuits : ') + x.sleep.avgSleep7 + ' h' : '')),
              ...(x.sleep.nights || []).slice(0, 5).map((n) => row(t(n.onset) + '→' + t(n.wake), n.hours + ' h' + (n.alarm ? L(' · alarm', ' · cadran') : '') + (n.latencyMin >= 20 ? L(' · took ', ' · a pris ') + n.latencyMin + L(' min to fall asleep', ' min à s’endormir') : ''))))] : []),
            ...(x.home ? [card(L('Home and his things', 'La maison pis ses affaires'), ...(x.outside && x.outside.weather ? [h('p', { class: 'lf-meta' }, tr(x.outside.weather.now) + (x.outside.snowCm ? ' · ' + x.outside.snowCm + L(' cm of snow', ' cm de neige') : '') + (x.outside.ice ? L(' · icy sidewalks', ' · trottoirs glacés') : '') + (x.outside.storm ? L(' · a snowstorm', ' · une tempête') : '')), h('p', { class: 'lf-meta' }, tr(x.outside.forecast.text))] : []),
              bar(L('Fridge', 'Frigo'), x.home.fridge, 'g'), bar(L('Room mess', 'Désordre de sa chambre'), x.home.roomMess, 'e'), h('p', { class: 'lf-meta' }, L('Clean outfits: ', 'Linge propre : ') + x.home.cleanOutfits + (x.home.stairsCm >= 1 ? L(' · snow on the stairs: ', ' · neige dans les marches : ') + Math.round(x.home.stairsCm) + ' cm' : '')),
              h('p', { class: 'lf-meta' }, Object.entries(x.home.items).filter(([, v]) => v !== 'with-him-or-home').map(([k, v]) => k + ': ' + (v === 'home' ? L('left at home', 'oublié à la maison') : v === 'gone' ? L('lost', 'perdu') : L('left at ', 'oublié à ') + String(v).replace(/^lost:place:/, ''))).join(' · ') || L('He has all his things.', 'Il a toutes ses affaires.')))] : []),
            ...(x.felt ? [card(L('What he feels vs his body', 'Ce qu’il ressent vs son corps'), ...Object.keys(x.felt).map((k) => bar(({ sleepy: L('tired', 'fatigué'), hungry: L('hungry', 'faim'), sore: L('sore', 'courbaturé'), cold: L('cold', 'froid'), pain: L('pain', 'douleur') }[k] || k) + ' — ' + L('felt ', 'ressenti ') + Math.round(x.felt[k] * 100) + '% · ' + L('actual ', 'réel ') + Math.round(((x.truth || {})[k] || 0) * 100) + '%', x.felt[k], 'e')), h('p', { class: 'lf-note' }, L('He acts on what he feels: absorbed in a game, he notices hunger or tiredness late.', 'Il agit selon ce qu’il ressent : pris dans une game, il remarque la faim ou la fatigue en retard.')))] : []),
            ...(x.mind ? [card(L('How his body changes his mind', 'Comment son corps change sa tête'), bar(L('Alertness', 'Vigilance'), x.mind.alertness, 'g'), bar(L('Chance of an attention lapse', 'Chance d’un trou d’attention'), x.mind.lapse * 2, 'e'), bar(L('Work done per hour', 'Travail fait par heure'), x.mind.learning, 'g'), h('p', { class: 'lf-meta' }, L('Workspace rounds: ', 'Tours de traitement : ') + x.mind.capacity + '/4'),
              ...((x.changed || []).length ? [h('p', { class: 'lf-meta' }, L('Choices his body changed lately:', 'Choix que son corps a changés dernièrement :')), ...x.changed.map((c) => row(t(c.at), c.chosen + ' — ' + c.why.join('; ')))] : []))] : []),
             ...(x.insights || []).length ? [card(L('What he\'s noticed about his body', 'Ce qu’il a remarqué sur son corps'), ...x.insights.map((i) => h('p', { class: 'lf-meta' }, tr(i))))] : [],
             ...(x.inner ? (() => { const b = x.inner.body || {}, af = x.inner.affect || {}, pl = x.inner.plasticity || {}; const ag = af.agreement || {}; const nm = (id) => String(id).replace(/^(place|person|act|feel|body|time):/, ''); // (beta 12, Part V)
               return [card(L('Inside: hormones, heart, water', 'En dedans : hormones, cœur, eau'), bar(L('Stress hormone (cortisol-like)', 'Hormone de stress (type cortisol)'), Math.min(1, b.cortisol || 0), 'e'), bar(L('Allostatic load', 'Charge allostatique'), b.load || 0, 'e'), row(L('Heart', 'Cœur'), (b.heartRate || '–') + ' bpm · ' + L('breathing ', 'respiration ') + (b.breathing || '–') + '/min · HRV ' + (b.hrv || '–') + ' ms'), bar(L('Thirst', 'Soif'), b.thirst || 0, 'e'), row(L('Water deficit', 'Manque d’eau'), (b.waterDeficitL || 0).toFixed(2) + ' L · ' + L('drinks today: ', 'verres aujourd’hui : ') + (b.drinksToday || 0)), h('p', { class: 'lf-note' }, L('A computational analogue of a body: numbers with dynamics that change what he does, not physiology.', 'Un analogue computationnel du corps : des chiffres avec une dynamique qui change ce qu’il fait, pas de la physiologie.'))),
                 card(L('Core affect and what things feel like', 'Affect de base et ce que les choses lui font'), bar(L('Pleasant', 'Agréable'), ((af.valence || 0) + 1) / 2, 'g'), bar(L('Activated', 'Activé'), ((af.arousal || 0) + 1) / 2, 'b'), h('p', { class: 'lf-meta' }, L('Agreement with the emotion engine: ', 'Accord avec le moteur d’émotions : ') + (ag.r === null || ag.r === undefined ? '–' : 'r = ' + ag.r) + ' (n ' + (ag.n || 0) + ')'), ...(af.learned || []).slice(0, 8).map((v) => row(nm(v.id), (v.value > 0 ? '+' : '') + v.value + ' (' + v.n + ')'))),
                 card(L('Associations and habits', 'Associations et habitudes'), h('p', { class: 'lf-meta' }, (pl.nodes || 0) + L(' things, ', ' choses, ') + (pl.edges || 0) + L(' connections · replayed ', ' connexions · rejouées ') + (pl.replayed || 0) + L(', pruned ', ', élaguées ') + (pl.pruned || 0) + L(' over ', ' sur ') + (pl.nights || 0) + L(' nights', ' nuits')), ...(pl.strongest || []).slice(0, 6).map((e) => row(nm(e.a) + ' ↔ ' + nm(e.b), String(e.w))), ...(pl.habits || []).slice(0, 6).map((hb) => row(L('Habit: ', 'Habitude : ') + hb.action, hb.cue.replace('@', ' @ ') + ' · ' + hb.strength + ' (' + hb.n + ')'))),
                 card(L('How his mind is running', 'Comment sa tête fonctionne'), ...(x.inner.networks ? [row(L('Network state', 'État du réseau'), ({ focused: L('focused on the task', 'concentré sur la tâche'), wandering: L('mind wandering', 'dans la lune'), vigilant: L('on alert', 'en alerte') }[x.inner.networks.mode] || x.inner.networks.mode) + ' · ' + x.inner.networks.switches + L(' switches', ' bascules')), bar(L('Task network', 'Réseau de la tâche'), x.inner.networks.taskNetwork || 0, 'g'), bar(L('Default mode', 'Mode par défaut'), x.inner.networks.defaultMode || 0, 'b')] : []), row(L('Better or worse than expected', 'Mieux ou pire que prévu'), String(x.inner.rpe || 0)), ...(x.inner.regulation ? [row(L('Handling feelings', 'Gestion des émotions'), L('reappraisal ', 'réévaluation ') + x.inner.regulation.counts.reappraisal + ' · ' + L('suppression ', 'suppression ') + x.inner.regulation.counts.suppression + ' · ' + L('distraction ', 'distraction ') + x.inner.regulation.counts.distraction), row(L('Mixed feelings', 'Sentiments mélangés'), String(x.inner.regulation.mixedMoments))] : []), row(L('Stomach', 'Estomac'), String(b.stomach ?? 0)))]; })() : []))); },
        computer(d) { const x = d.computer; if (!x) return message(L('Not part of his life yet.', 'Pas encore dans sa vie.')); main.appendChild(h('div', { class: 'lf-grid' }, card(L('Projects', 'Projets'), ...(x.projects || []).map((p) => row(p.name, Math.round(p.progress * 100) + '% · ' + (p.lastChange || '')))), card(L('Files', 'Fichiers'), ...(x.files || []).slice(0, 20).map((f) => row(f.size + ' B', f.path))), card(L('Recent', 'Récent'), ...(x.log || []).slice(0, 12).map((l) => row(t(l.at), tr(l.text)))))); },
        adult(d) { const x = d.adult; if (!x) return message(L('Not part of his life yet.', 'Pas encore dans sa vie.')); const m = x.money || {}, c = x.career || {}, r = x.romance || {}, tv = x.travel || {}, th = x.thermal; const $ = (n) => '$' + Number(n || 0).toFixed(2);
          const ST = { applied: L('applied', 'envoyée'), interview: L('interview', 'entrevue'), offer: L('offer', 'offre'), rejected: L('no', 'refusée'), ghosted: L('no answer', 'pas de réponse'), accepted: L('accepted', 'acceptée'), declined: L('declined', 'déclinée') };
          main.appendChild(h('div', { class: 'lf-grid' },
            card(L('Money', 'Argent'), row(L('Chequing', 'Compte'), $(m.chequing)), row(L('Cash', 'Comptant'), $(m.cash)), row(L('Savings', 'Épargne'), $(m.savings)), row(L('Credit card', 'Carte de crédit'), $(m.credit) + ' / ' + $(m.creditLimit)), row(L('Earned, not paid yet', 'Gagné, pas encore payé'), $(m.earnedNotPaid) + ' · ' + L('payday in ', 'paie dans ') + m.nextPaydayIn + L(' d', ' j')), bar(L('How tight money feels', 'À quel point l’argent est serré'), m.pressure || 0, 'e'), ...(m.goal ? [h('p', { class: 'lf-meta' }, L('Saving for ', 'Il économise pour ') + m.goal.what + ' (' + $(m.goal.price) + ')')] : []), ...(m.recent || []).slice(0, 6).map((x) => row(t(x.at), x.what + ' ' + (x.amount < 0 ? '−' : '+') + $(Math.abs(x.amount)) + ' · ' + x.how))),
            card(L('Work and school', 'Travail et école'), ...(c.internship ? [row(L('Internship', 'Stage'), c.internship.employer + ' · ' + c.internship.start + ' → ' + c.internship.end + ' · $' + c.internship.wage + '/h')] : [h('p', { class: 'lf-meta' }, L('No internship yet: he needs one for the winter.', 'Pas encore de stage : il lui en faut un pour l’hiver.'))]), ...(c.job ? [row(L('Job', 'Emploi'), c.job.employer + ' · ' + L('from ', 'dès ') + c.job.start)] : []), ...(c.graduated ? [row(L('DEC', 'DEC'), L('graduated ', 'diplômé ') + c.graduated)] : []), ...(c.lease ? [row(L('Lease', 'Bail'), c.lease.start + ' · $' + c.lease.rent + (c.lease.with ? ' · ' + L('with ', 'avec ') + c.lease.with : ''))] : []), ...(c.loans || []).map((l) => row(L('Loan', 'Prêt'), l.what + ' · ' + $(l.balance) + ' · ' + $(l.monthly) + L('/month', '/mois'))), ...(c.applications || []).slice(0, 8).map((a) => row(a.appliedAt.slice(0, 10), a.employer + ' · ' + (ST[a.status] || a.status)))),
            card(L('Love life', 'Vie amoureuse'), ...(r.partner ? [row(L('With', 'Avec'), r.partner.name + ' · ' + r.partner.stage + L(' since ', ' depuis ') + String(r.partner.since || '').slice(0, 10)), bar(L('Trust', 'Confiance'), r.partner.trust, 'g'), bar(L('How happy he is', 'À quel point il est heureux'), r.partner.satisfaction.his, 'g'), ...(r.partner.conflict ? [h('p', { class: 'lf-meta' }, L('A disagreement: ', 'Un désaccord : ') + r.partner.conflict.cause)] : [])] : r.crush ? [row(L('He likes', 'Il aime bien'), r.crush.name + (r.crush.seeingSomeone ? L(' (she\'s seeing someone)', ' (elle voit quelqu’un)') : '')), h('p', { class: 'lf-meta' }, r.crush.asked ? L('Asked her ', 'Il lui a demandé le ') + String(r.crush.asked).slice(0, 10) + ': ' + r.crush.answer : L('He hasn’t told her.', 'Il ne lui a pas dit.'))] : [h('p', { class: 'lf-meta' }, L('Nobody right now.', 'Personne pour l’instant.'))]), ...(r.history || []).slice(0, 6).map((x) => row(t(x.at), x.who + ': ' + x.what)), h('p', { class: 'lf-note' }, L('Every yes has to come from their side too: they decide for themselves.', 'Chaque oui doit venir de l’autre aussi : chacun décide pour soi.'))),
            card(L('Trips', 'Voyages'), h('p', { class: 'lf-meta' }, L('This year: ', 'Cette année : ') + (tv.thisYear || 0) + ' / ' + (tv.cap || 2)), tripMap(tv), ...(tv.trips || []).map((x) => row(x.start, x.what + ' · ' + x.status + (x.why && x.status === 'declined' ? ' (' + x.why + ')' : '') + (x.best ? ' · ' + L('best part: ', 'meilleur moment : ') + x.best : '') + (x.mishap ? ' · ' + L('what went wrong: ', 'ce qui a mal tourné : ') + x.mishap : '')))),
            card(L('Home, bills, licence', 'Logement, factures, permis'), row(L('Lives', 'Habite'), x.home && x.home.moved ? (x.home.lives === 'shared' ? L('his own place, with Jay', 'son appart, avec Jay') : L('his own place', 'son appart')) : L('with his family', 'chez ses parents')), ...((m.bills || []).map((b) => row(b.what, $(b.amount) + (b.every > 1 ? L(' every 2 months', ' aux 2 mois') : L('/month', '/mois')) + (b.sub ? ' · ' + L('subscription', 'abonnement') : '')))), ...((m.taxes || []).map((tx) => row(L('Taxes ', 'Impôts ') + tx.year, tx.status + (tx.refund ? ' · ' + L('refund ', 'remboursement ') + $(tx.refund) : '')))), ...(x.driving ? [row(L('Licence', 'Permis'), ({ none: L('none (the metro does fine)', 'aucun (le métro fait la job)'), learner: L('learner · lessons ', 'apprenti · cours ') + x.driving.lessons, probation: L('probationary since ', 'probatoire depuis ') + x.driving.since }[x.driving.stage] || x.driving.stage)), ...(x.driving.car ? [row(L('Car', 'Auto'), x.driving.car.what)] : [])] : [])),
            ...(th ? [card(L('Warm or cold', 'Chaud ou froid'), bar(L('Comfort', 'Confort'), th.comfort, 'g'), row(L('Feels', 'Sensation'), (th.sensation <= -2 ? L('cold', 'froid') : th.sensation <= -1 ? L('cool', 'frais') : th.sensation < 1 ? L('comfortable', 'confortable') : th.sensation < 2 ? L('warm', 'chaud') : L('hot', 'très chaud')) + ' (' + th.sensation + ')'), row(L('Where', 'Où'), th.where + ' · ' + th.air + '°C · ' + th.clo + ' clo'), ...(th.heatWave ? [h('p', { class: 'lf-meta' }, L('A heat wave', 'Une vague de chaleur') + (th.fan ? L(' (he has a fan)', ' (il a un ventilateur)') : L(' (no fan)', ' (pas de ventilateur)')))] : []), ...(th.response ? [h('p', { class: 'lf-meta' }, th.response)] : []))] : []))); },
        others(d) { const x = d.others; if (!x) return message(L('Not part of his life yet.', 'Pas encore dans sa vie.')); const N = { jay: 'Jay', noemie: 'Noémie', amira: 'Amira', mom: L('His mom', 'Sa mère'), dad: L('His dad', 'Son père'), chloe: 'Chloé' }; const T = { rich: L('full mind', 'esprit complet'), medium: L('simpler mind', 'esprit plus simple'), simple: L('schedule and mood', 'horaire et humeur') }; // (beta 12, Part VII)
          main.appendChild(h('div', { class: 'lf-grid' }, ...Object.entries(x.lives || {}).map(([id, l]) => card((N[id] || id) + ' · ' + (T[l.tier] || l.tier), ...(l.goals || []).map((g) => bar(g.text + (g.status !== 'active' ? ' (' + g.status + ')' : ''), g.progress, 'g')), ...(l.changes || []).map((c) => h('p', { class: 'lf-meta' }, c.what + ' — ' + c.cause + (c.until ? ' (' + L('until ', 'jusqu’au ') + c.until + ')' : ''))), ...(l.interests || []).length ? [h('p', { class: 'lf-meta' }, L('New interests: ', 'Nouveaux intérêts : ') + l.interests.join(', '))] : [], ...(x.minds && x.minds[id] ? [h('p', { class: 'lf-meta' }, L('What they think of him: reliable ', 'Ce qu’ils pensent de lui : fiable ') + x.minds[id].beliefs.reliable + ' · ' + L('cares ', 'tient à eux ') + x.minds[id].beliefs.cares + (l.tier === 'rich' ? ' · ' + L('expects a yes ', 's’attend à un oui ') + l.expectYes : ''))] : []))),
            card(L('With each other', 'Entre eux'), ...(x.plans || []).map((p) => row(t(p.at), p.what)), ...Object.entries(x.between || {}).map(([k, v]) => bar(k.split('|').map((i) => N[i] || i).join(' & '), v, 'g'))),
            card(L('Who knows what', 'Qui sait quoi'), ...(x.facts || []).map((f) => h('div', { class: 'lf-dec' }, h('b', {}, f.text), h('small', {}, f.knownBy.map((k) => (N[k.id] || k.id) + ' (' + (k.how === 'told' ? L('told by ', 'par ') + (N[k.by] || k.by) : k.how === 'own' ? L('their own', 'à eux') : L('was there', 'était là')) + (k.distorted ? L(', a distorted version', ', une version déformée') : '') + ')').join(' · ')))), h('p', { class: 'lf-note' }, L('What happened, what each of them knows, and what Félix believes are kept apart.', 'Ce qui s’est passé, ce que chacun sait, pis ce que Félix croit sont gardés séparés.'))),
            card(L('The world\'s own agenda', 'L’agenda du monde'), ...(x.agenda && x.agenda.log || []).map((e) => row(t(e.at), e.what)), ...(x.agenda ? [bar(L('Pixel Échange is doing', 'Pixel Échange va'), x.agenda.shop.health, 'g')] : [])),
            card(L('Continuity', 'Continuité'), ...(x.continuity ? [row(L('Across sleep', 'Pendant le sommeil'), String(x.continuity.acrossSleep ?? '–')), row(L('Day to day (slow parts)', 'D’un jour à l’autre (parties lentes)'), x.continuity.dayToDay ? x.continuity.dayToDay.mean + ' (min ' + x.continuity.dayToDay.min + ')' : '–'), ...(x.continuity.restarts || []).map((r) => row(L('Restart ', 'Redémarrage ') + t(r.at), L('drift ', 'écart ') + r.drift + (r.missing ? ' · ' + r.missing + L(' missing', ' manquants') : '')))] : []))));
        },
        creator(d) { const c = d.creator || {};
          // (intentions: what Félix will eventually do, decided here; how and when stay his. The request and everything after
          // it are recorded privately: his model only ever holds the intention as his own. docs/FELIX-INTENTIONS.md)
          const input = h('input', { type: 'text', placeholder: L('e.g. Ask Noémie out · Go talk to Jay · Apologize to someone', 'ex. Invite Noémie à sortir · Va parler à Jay · Excuse-toi auprès de quelqu’un'), style: { flex: '1', padding: '6px 10px', borderRadius: '8px', border: '1px solid rgba(127,127,127,.35)', background: 'transparent', color: 'inherit', font: 'inherit' } });
          const status = h('small', { class: 'lf-meta' }, '');
          const give = async () => { const text = input.value.trim(); if (!text) return; status.textContent = L('Sending…', 'Envoi…');
            try { const F = await PatOS.account.cloud(); const token = await F.currentToken(); const id = 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
              const r = await fetch('/api/pat/life/intend', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, id }) });
              const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'failed');
              status.textContent = j.intention && j.intention.problem ? L('Kept, but it can’t happen as asked: ', 'Gardé, mais ça peut pas arriver comme demandé : ') + j.intention.problem : L('Given. He’ll do it, his own way.', 'Donné. Il va le faire, à sa façon.'); input.value = ''; setTimeout(load, 800);
            } catch (e) { status.textContent = e.message === 'offline' ? L('Pat Intelligence’s computer isn’t reachable.', 'L’ordinateur de Pat Intelligence est injoignable.') : L('Couldn’t send it.', 'Impossible de l’envoyer.'); } };
          input.addEventListener('keydown', (e) => { if (e.key === 'Enter') give(); });
          const ST = { pending: L('on his mind', 'dans sa tête'), executing: L('doing it', 'en train'), awaiting: L('waiting for an answer', 'attend une réponse'), done: L('done', 'fait'), impossible: L('can’t happen as asked', 'impossible comme demandé') };
          main.appendChild(card(L('Intentions (what he’ll do; how is his)', 'Intentions (ce qu’il va faire; comment, c’est à lui)'), h('div', { style: { display: 'flex', gap: '8px', margin: '4px 0 6px' } }, input, h('button', { class: 'btn', onclick: give }, L('Give', 'Donner'))), status,
            ...((c.intentions || []).length ? c.intentions.slice(0, 12).map((x) => h('div', { class: 'lf-dec' }, h('b', {}, '“' + (x.request || x.goal) + '” · ' + (ST[x.status] || x.status)),
              x.act ? h('small', {}, t(x.act.at) + ' · ' + (x.act.channel === 'text' ? L('texted ', 'a texté ') : L('said to ', 'a dit à ')) + ({ noemie: 'Noémie', jay: 'Jay', amira: 'Amira', mom: L('his mom', 'sa mère'), dad: L('his dad', 'son père'), chloe: 'Chloé' }[x.act.with] || x.act.with) + ': “' + x.act.message + '”') : null,
              x.answer && x.answer.delivered ? h('small', {}, L('Answer: ', 'Réponse : ') + x.answer.decision + (x.answer.reasons.length ? ' (' + x.answer.reasons.join(', ') + ')' : '') + (x.answer.text ? ' “' + x.answer.text + '”' : '')) : x.answer ? h('small', {}, L('Answer expected around ', 'Réponse attendue vers ') + t(x.answer.replyAt)) : null,
              x.problem ? h('small', {}, '⚠ ' + x.problem) : null,
              h('small', {}, (x.log || []).reduce((out, l) => { const last = out[out.length - 1]; if (last && last.step === l.step) last.n++; else out.push({ step: l.step, at: l.at, n: 1 }); return out; }, []).map((l) => t(l.at) + ' ' + l.step + (l.n > 1 ? ' ×' + l.n : '')).join(' → ')))) : [h('p', { class: 'lf-meta' }, L('None yet.', 'Aucune pour l’instant.'))]),
            h('p', { class: 'lf-note' }, L('Private research record: Félix never sees who gave an intention. Acts that come from one are never counted as his own initiative.', 'Dossier de recherche privé : Félix voit jamais qui a donné une intention. Ce qui en découle compte jamais comme son initiative à lui.'))));
          main.appendChild(h('div', { class: 'lf-grid' }, card(L('Refused by the world (and why)', 'Refusé par le monde (pis pourquoi)'), ...((c.rejections || []).length ? c.rejections.slice(0, 15).map((x) => row(t(x.at), x.entity + ': ' + (x.reasons || []).join('; '))) : [h('p', { class: 'lf-meta' }, '—')])), card(L('World Persona', 'Persona du monde'), ...((c.persona || []).length ? c.persona.map((x) => row(t(x.at), (x.ok ? '' : '✗ ') + x.accepted + '/' + x.proposed + L(' accepted · ', ' acceptés · ') + Math.round(x.ms / 1000) + ' s')) : [h('p', { class: 'lf-meta' }, L('No call yet (rules only so far).', 'Aucun appel encore (règles seulement).'))])), card(L('Counts', 'Comptes'), ...Object.entries(c.worldCounts || {}).map(([k, v]) => row(k, String(v)))), ...(c.welfare ? [card(L('Welfare policy', 'Politique de bien-être'), h('p', { class: 'lf-meta' }, c.welfare.flagged ? L('Sustained distress flagged since ', 'Détresse prolongée signalée depuis ') + t(c.welfare.flagged) : L('No sustained distress.', 'Pas de détresse prolongée.')), ...(c.welfare.log || []).slice(0, 10).map((x) => row(t(x.at) + ' · ' + x.kind, x.detail)))] : []))); }
      };
      // (E2) live: the relay streams each decision point of his life while this window is open; without it, every minute
      let live = null, liveOn = false; const fresh = () => { if (tab !== 'timeline' || !day || day === (new Date().toISOString().slice(0, 10))) load(); };
      async function listen() {
        if (!win.el.isConnected || !(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn())) return;
        try {
          const F = await PatOS.account.cloud(); const token = await F.currentToken(); live = new AbortController();
          const r = await fetch('/api/pat/life/stream', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: live.signal });
          if (!r.ok || !r.body) throw new Error('no stream');
          liveOn = true; const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = ''; let first = true;
          for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 2); if (line.startsWith('data: ')) { if (first) first = false; else fresh(); } } }
        } catch (e) { /* closed, or not available: the minute poll carries on */ }
        liveOn = false; if (win.el.isConnected) setTimeout(listen, 5000);
      }
      load(); listen(); timer = setInterval(() => { if (!liveOn) fresh(); }, 60000);
      win.on('closed', () => { clearInterval(timer); if (live) live.abort(); });
    }
  });
})();
