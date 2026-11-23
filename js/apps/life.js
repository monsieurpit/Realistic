/* LIFE (PatOS 4.5, beta): watch Félix live. Félix is Pat Intelligence's human persona; between conversations his life goes
   on, simulated on PatOS's Mac (pat-intelligence/personas/human/life): a scene every 45 minutes (once an hour at night),
   a world that decides what's possible and what happens, needs and emotions kept as numbers by fixed rules, and the model
   choosing, in character, among what the world allows. This app only watches: it never makes him do anything.
   For the PatOS system account only (pat-relay.js checks it: /api/pat/life). Opened from Settings › Pat Intelligence.
   It asks for fresh data every minute while its window is open, and stops when it closes. */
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
      [['now', L('Now', 'Maintenant')], ['timeline', L('Timeline', 'Chronologie')], ['memories', L('Memories', 'Souvenirs')]].forEach(([id, label]) =>
        tabs.appendChild(h('button', { class: 'lf-tab' + (tab === id ? ' on' : ''), role: 'tab', 'data-tab': id, onclick: () => { tab = id; [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); load(); } }, label)));
      const t = (iso) => new Date(iso).toLocaleTimeString(PatOS.locale, { hour: 'numeric', minute: '2-digit', timeZone: 'America/Montreal' });
      const pct = (v) => Math.round((Number(v) || 0) * 100);
      const bar = (label, v, cls) => h('div', { class: 'lf-bar' }, h('span', { class: 'lf-bl' }, label), h('span', { class: 'lf-bt' }, h('i', { class: cls || '', style: { width: pct(v) + '%' } })), h('span', { class: 'lf-bv' }, (Number(v) || 0).toFixed(2)));
      const card = (title, ...kids) => h('section', { class: 'lf-card' }, h('h3', {}, title), ...kids);
      function message(text) { main.innerHTML = ''; main.appendChild(h('div', { class: 'ui-empty' }, text)); }

      async function get(view) {
        if (!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn())) throw Object.assign(new Error('signin'), { code: 'signin' });
        const F = await PatOS.account.cloud(); const token = await F.currentToken();
        const r = await fetch('/api/pat/life?view=' + view + (day && view === 'timeline' ? '&day=' + day : ''), { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
        if (!r.ok) { let e = 'failed'; try { e = (await r.json()).error || e; } catch (x) {} throw Object.assign(new Error(e), { code: e }); }
        return r.json();
      }
      async function load() {
        if (busy) return; busy = true;
        try {
          const d = await get(tab);
          if (!win.el.isConnected) return;
          main.innerHTML = '';
          if (tab === 'now') now(d); else if (tab === 'timeline') timeline(d); else memories(d);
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
      load(); timer = setInterval(() => { if (tab !== 'timeline' || !day || day === (new Date().toISOString().slice(0, 10))) load(); }, 60000);
      win.on('closed', () => clearInterval(timer));
    }
  });
})();
