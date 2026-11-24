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
      let tab = 'now', day = null, timer = 0, busy = false;
      const tabs = h('div', { class: 'lf-tabs', role: 'tablist' });
      const main = h('div', { class: 'lf-main' });
      root.append(h('div', { class: 'lf-head' }, h('div', { class: 'lf-title' }, h('b', {}, 'Félix'), h('small', { class: 'lf-sub' }, L('His life, simulated on PatOS’s computer', 'Sa vie, simulée sur l’ordinateur de PatOS'))), tabs), main);
      // (Félix plan 7.1) the views: his life, the world, the people, the two timelines, his mind; health and computer only
      // once those parts of his life exist (nothing shown that isn't real)
      const TABS = [['now', L('Now', 'Maintenant')], ['map', L('Map', 'Carte')], ['world', L('World', 'Monde')], ['people', L('People', 'Gens')], ['timelines', L('Two timelines', 'Deux chronologies')], ['mind', L('Mind', 'Tête')], ['timeline', L('His day', 'Sa journée')], ['memories', L('Memories', 'Souvenirs')], ['health', L('Body', 'Corps')], ['computer', L('Computer', 'Ordi')], ['creator', L('Creator', 'Créateur')]];
      let parts = { health: false, computer: false };
      TABS.filter(([id]) => (id !== 'health' || parts.health) && (id !== 'computer' || parts.computer)).forEach(([id, label]) =>
        tabs.appendChild(h('button', { class: 'lf-tab' + (tab === id ? ' on' : ''), role: 'tab', 'data-tab': id, onclick: () => { tab = id; [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); load(); } }, label)));
      const t = (iso) => new Date(iso).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Montreal' });
      const pct = (v) => Math.round((Number(v) || 0) * 100);
      const bar = (label, v, cls) => h('div', { class: 'lf-bar' }, h('span', { class: 'lf-bl' }, label), h('span', { class: 'lf-bt' }, h('i', { class: cls || '', style: { width: pct(v) + '%' } })), h('span', { class: 'lf-bv' }, (Number(v) || 0).toFixed(2)));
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
          const c = e.code;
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
          const m = d.map || {}; const pts = [...(m.places || []), ...(m.stations || [])].filter((p) => Array.isArray(p.coord));
          let only = main.dataset.mapAll === '1' ? pts : pts.filter((p) => (p.area || '').includes('verdun') || /station:(verdun|de_l_eglise|lasalle)/.test(p.id)); if (!only.length) only = pts;
          const lat = only.map((p) => p.coord[0]), lon = only.map((p) => p.coord[1]); const [a0, a1, o0, o1] = [Math.min(...lat), Math.max(...lat), Math.min(...lon), Math.max(...lon)];
          const X = (c) => 30 + ((c[1] - o0) / Math.max(1e-6, o1 - o0)) * 760, Y = (c) => 20 + (1 - (c[0] - a0) / Math.max(1e-6, a1 - a0)) * 380;
          const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 820 420'); svg.setAttribute('style', 'width:100%;max-height:440px;background:rgba(127,127,127,.06);border-radius:12px');
          const el = (tag, at, text) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text) e.textContent = text; svg.appendChild(e); return e; };
          const byId = Object.fromEntries(pts.map((p) => [p.id, p]));
          for (const l of m.lines || []) { const ps = (l.stations || []).map((id) => byId[id]).filter((p) => p && only.includes(p)); for (let i = 1; i < ps.length; i++) el('line', { x1: X(ps[i - 1].coord), y1: Y(ps[i - 1].coord), x2: X(ps[i].coord), y2: Y(ps[i].coord), stroke: /orange/.test(l.id) ? '#ff9f0a' : '#30d158', 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.7 }); }
          for (const p of only) { const st = p.id.startsWith('station:'); const here = m.felix && m.felix.place === p.id; el('circle', { cx: X(p.coord), cy: Y(p.coord), r: here ? 9 : st ? 4 : 6, fill: here ? '#0a84ff' : st ? '#8e8e93' : p.status === 'closed' ? '#ff453a' : p.open ? '#30d158' : '#636366' }); el('text', { x: X(p.coord) + 9, y: Y(p.coord) + 4, 'font-size': 11, fill: 'currentColor', opacity: 0.85 }, tr(p.name.replace(/ \(.*\)$/, '')) + (p.sign ? ' — ' + tr(p.sign) : '')); }
          main.appendChild(h('div', { class: 'lf-day' }, h('b', {}, L('Félix is at ', 'Félix est à ') + tr(((m.places || []).find((p) => m.felix && p.id === m.felix.place) || { name: '…' }).name)), h('button', { class: 'btn', onclick: () => { main.dataset.mapAll = main.dataset.mapAll === '1' ? '0' : '1'; load(); } }, main.dataset.mapAll === '1' ? L('Verdun only', 'Verdun seulement') : L('Everything', 'Tout'))));
          main.appendChild(svg);
          main.appendChild(card(L('The others, right now', 'Les autres, en ce moment'), ...(m.people || []).map((p) => row(p.name, tr(p.doing)))));
          main.appendChild(h('p', { class: 'lf-note' }, L('Green: open · grey: closed now · red: closed for a reason · blue: Félix. Coordinates approximate; invented places are marked as such in the world.', 'Vert : ouvert · gris : fermé là · rouge : fermé pour une raison · bleu : Félix. Coordonnées approximatives; les lieux inventés sont marqués comme tels.')));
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
            h('p', { class: 'lf-meta' }, L('Knows ', 'Sait ') + p.knows.length + L(' things about the world (seen or told)', ' affaires du monde (vues ou racontées)')), ...p.memoriesOfHim.slice(0, 3).map((m) => h('p', { class: 'lf-meta' }, '· ' + tr(m.what)))))));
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
            ...(m.ego ? [
              card(L('How he sees himself', 'Comment il se voit'), bar(L('Self-esteem now', 'Estime de soi là'), m.ego.esteem.state, 'g'), bar(L('Self-esteem (lasting)', 'Estime de soi (durable)'), m.ego.esteem.trait, 'g'), bar(L('Feels valued', 'Se sent apprécié'), m.ego.esteem.sociometer, 'g'), bar(L('Humility', 'Humilité'), m.ego.humility, 'g'),
                ...m.ego.domains.map((x) => bar(tr(x.label) + ' (' + L('sure ', 'sûr ') + Math.round(x.certainty * 100) + '%, ' + L('matters ', 'compte ') + Math.round(x.importance * 100) + '%)', x.level, 'g'))),
              card(L('About himself, lately', 'Sur lui-même, dernièrement'), ...(m.ego.threat ? [h('p', { class: 'lf-meta' }, '⚡ ' + tr(m.ego.threat.text))] : []), ...m.ego.pending.map((p) => row(L('to rethink ', 'à repenser ') + t(p.due), tr(p.about))),
                ...(m.ego.episodes.length ? m.ego.episodes.slice(0, 10).map((e) => row(e.response + (e.emotion ? ' · ' + e.emotion : ''), tr(e.text))) : [h('p', { class: 'lf-meta' }, '—')]), ...m.ego.comparisons.slice(0, 4).map((c) => row(c.response, c.who + ' · ' + c.domain + ' (' + c.other + ' / ' + c.self + ')'))),
              card(L('Who he is (changes only over weeks)', 'Qui il est (change seulement sur des semaines)'), ...m.ego.identity.map((a) => bar(tr(a.text), a.certainty, 'g'))),
              h('p', { class: 'lf-note' }, L('Computed records of his self-concept (levels, attributions, defence, reconsideration), not reports of experience.', 'Des enregistrements calculés de son image de soi (niveaux, attributions, défense, remise en question), pas des comptes rendus d’expérience.'))] : []),
            card(L('Reading people', 'Lire le monde'), h('p', { class: 'lf-meta' }, m.readingAccuracy && m.readingAccuracy.checked ? L('Right ', 'Juste ') + m.readingAccuracy.right + '/' + m.readingAccuracy.checked : '—'), ...(m.readings || []).slice(0, 5).map((r) => row(r.outcome || L('open', 'ouvert'), tr(r.text))))));
        },
        health(d) { const x = d.health; if (!x) return message(L('Not part of his life yet.', 'Pas encore dans sa vie.')); main.appendChild(h('div', { class: 'lf-grid' }, card(L('Body', 'Corps'), ...Object.entries(x.body || {}).map(([k, v]) => bar(k, v, 'e')), ...(x.illness ? [h('p', { class: 'lf-meta' }, tr(x.illness.text))] : [])), card(L('Skills', 'Habiletés'), ...Object.entries(x.skills || {}).map(([k, v]) => bar(k, v.level, 'g'))), ...(x.insights || []).length ? [card(L('What he\'s noticed about his body', 'Ce qu’il a remarqué sur son corps'), ...x.insights.map((i) => h('p', { class: 'lf-meta' }, tr(i))))] : [])); },
        computer(d) { const x = d.computer; if (!x) return message(L('Not part of his life yet.', 'Pas encore dans sa vie.')); main.appendChild(h('div', { class: 'lf-grid' }, card(L('Projects', 'Projets'), ...(x.projects || []).map((p) => row(p.name, Math.round(p.progress * 100) + '% · ' + (p.lastChange || '')))), card(L('Files', 'Fichiers'), ...(x.files || []).slice(0, 20).map((f) => row(f.size + ' B', f.path))), card(L('Recent', 'Récent'), ...(x.log || []).slice(0, 12).map((l) => row(t(l.at), tr(l.text)))))); },
        creator(d) { const c = d.creator || {}; main.appendChild(h('div', { class: 'lf-grid' }, card(L('Refused by the world (and why)', 'Refusé par le monde (pis pourquoi)'), ...((c.rejections || []).length ? c.rejections.slice(0, 15).map((x) => row(t(x.at), x.entity + ': ' + (x.reasons || []).join('; '))) : [h('p', { class: 'lf-meta' }, '—')])), card(L('World Persona', 'Persona du monde'), ...((c.persona || []).length ? c.persona.map((x) => row(t(x.at), (x.ok ? '' : '✗ ') + x.accepted + '/' + x.proposed + L(' accepted · ', ' acceptés · ') + Math.round(x.ms / 1000) + ' s')) : [h('p', { class: 'lf-meta' }, L('No call yet (rules only so far).', 'Aucun appel encore (règles seulement).'))])), card(L('Counts', 'Comptes'), ...Object.entries(c.worldCounts || {}).map(([k, v]) => row(k, String(v)))), ...(c.welfare ? [card(L('Welfare policy', 'Politique de bien-être'), h('p', { class: 'lf-meta' }, c.welfare.flagged ? L('Sustained distress flagged since ', 'Détresse prolongée signalée depuis ') + t(c.welfare.flagged) : L('No sustained distress.', 'Pas de détresse prolongée.')), ...(c.welfare.log || []).slice(0, 10).map((x) => row(t(x.at) + ' · ' + x.kind, x.detail)))] : []))); }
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
