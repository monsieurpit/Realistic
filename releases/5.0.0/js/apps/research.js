/* Félix Research (PatOS 4.5 beta 15): a window onto the research platform around Félix (docs/research/). It shows his
   cognitive architecture as it runs on PatOS's Mac — attention, working memory, the workspace's cycles, his readings,
   self-model, predictions, memory by provenance, the other people in his world, the experiment results and how the
   service is doing. It only observes: reading it changes nothing in him and tells him nothing (pat-intelligence:
   Life.research, read-only). For the PatOS system account only (pat-relay.js checks it: /api/pat/life?view=research).
   It refreshes every minute while its window is open. Separate from Félix Talk and Messages. */
(function () {
  'use strict';
  const { h } = PatOS;
  const FR = () => PatOS.lang === 'fr';
  const L = (en, fr) => (FR() ? fr : en);
  PatOS.registerApp({
    id: 'research', name: 'Félix Research', icon: 'pat', launchpad: false, width: 980, height: 680, category: 'Utilities', hidden: true, keywords: 'felix research cognition consciousness workspace experiments pat intelligence',
    launch(win) {
      if (!document.getElementById('rs-style')) document.head.appendChild(h('style', { id: 'rs-style' }, `.rs { display: flex; flex-direction: column; height: 100%; color: var(--text); }
.rs-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px 8px; border-bottom: 1px solid rgba(127,127,127,.2); flex-wrap: wrap; }
.rs-head b { font-size: 17px; } .rs-sub { opacity: .65; display: block; }
.rs-tabs { display: flex; gap: 4px; flex-wrap: wrap; } .rs-tab { border: 0; background: transparent; color: inherit; padding: 6px 10px; border-radius: 8px; cursor: pointer; font: inherit; }
.rs-tab.on { background: var(--accent, #0a84ff); color: #fff; }
.rs-main { flex: 1; overflow: auto; padding: 14px 16px 18px; }
.rs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 12px; }
.rs-card { background: rgba(127,127,127,.09); border-radius: 12px; padding: 12px 14px; } .rs-card h3 { margin: 0 0 8px; font-size: 12px; text-transform: uppercase; letter-spacing: .04em; opacity: .7; }
.rs-row { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; padding: 3px 0; border-bottom: 1px solid rgba(127,127,127,.1); } .rs-row span:last-child { opacity: .75; text-align: right; font-variant-numeric: tabular-nums; }
.rs-it { font-size: 12px; padding: 5px 0; border-bottom: 1px solid rgba(127,127,127,.1); } .rs-it small { display: block; opacity: .65; }
.rs-ok { color: #30d158; font-weight: 600; } .rs-no { color: #ff9f0a; font-weight: 600; }
.rs-note { opacity: .7; font-size: 12px; margin: 0 0 12px; }
.rs-cy { font-size: 12px; margin: 8px 0; padding: 8px 10px; border-radius: 8px; background: rgba(127,127,127,.07); } .rs-cy ol { margin: 4px 0 0 18px; padding: 0; }`));
      const root = h('div', { class: 'rs' }); win.body.appendChild(root);
      let tab = 'overview', timer = 0, data = null, busy = false;
      const main = h('div', { class: 'rs-main' }); const tabs = h('div', { class: 'rs-tabs', role: 'tablist' });
      const TABS = [['overview', L('Overview', 'Aperçu')], ['mind', L('Mind', 'Tête')], ['cognition', L('Cognition', 'Cognition')], ['memory', L('Memory', 'Mémoire')], ['world', L('World', 'Monde')], ['experiments', L('Experiments', 'Expériences')], ['performance', L('Performance', 'Performance')]];
      TABS.forEach(([id, label]) => tabs.appendChild(h('button', { class: 'rs-tab' + (tab === id ? ' on' : ''), role: 'tab', 'data-tab': id, onclick: () => { tab = id; [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.tab === id)); draw(); } }, label)));
      root.append(h('div', { class: 'rs-head' }, h('div', {}, h('b', {}, 'Félix Research'), h('small', { class: 'rs-sub' }, L('His cognitive architecture, observed (read-only)', 'Son architecture cognitive, observée (lecture seule)'))), tabs), main);
      const card = (title, ...kids) => h('section', { class: 'rs-card' }, h('h3', {}, title), ...kids);
      const row = (k, v) => h('div', { class: 'rs-row' }, h('span', {}, k), h('span', {}, v == null ? '—' : typeof v === 'number' ? String(Math.round(v * 100) / 100) : String(v)));
      const it = (text, sub) => h('div', { class: 'rs-it' }, text, sub ? h('small', {}, sub) : null);
      const t = (iso) => (iso ? new Date(iso).toLocaleString(PatOS.locale, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Montreal' }) : '—');
      const kv = (o) => Object.entries(o || {}).map(([k, v]) => row(k, v));

      async function load() {
        if (busy) return; busy = true;
        try {
          const F = await PatOS.account.cloud(); const tok = await F.currentToken();
          const r = await fetch('/api/pat/life?view=research', { headers: { Authorization: 'Bearer ' + tok }, cache: 'no-store' });
          if (!r.ok) { let e = 'failed'; try { e = (await r.json()).error || e; } catch (x) {} throw new Error(e); }
          data = await r.json(); draw();
        } catch (e) { main.textContent = ''; main.appendChild(h('div', { class: 'ui-empty' }, e.message === 'offline' ? L('PatOS’s computer is offline.', 'L’ordinateur de PatOS est hors ligne.') : e.message === 'system' ? L('For the PatOS account only.', 'Pour le compte PatOS seulement.') : L('Couldn’t load.', 'Impossible de charger.'))); }
        finally { busy = false; }
      }
      function draw() {
        if (!data) return; main.textContent = ''; const d = data;
        main.appendChild(h('p', { class: 'rs-note' }, L('Mechanisms, not proof of experience: see docs/research. Updated ', 'Des mécanismes, pas une preuve d’expérience : voir docs/research. Mis à jour ') + t(d.now) + '.'));
        const grid = h('div', { class: 'rs-grid' }); main.appendChild(grid);
        const o = d.overview || {}, m = d.mind || {}, c = d.cognition || {}, me = d.memory || {}, w = d.world || {}, p = d.performance || {};
        if (tab === 'overview') {
          grid.append(card(L('Architecture', 'Architecture'), row(L('Core mode', 'Mode'), o.mode), row(L('Processors', 'Processeurs'), (o.processors || []).join(', ')), row(L('Cycles (all time)', 'Cycles (total)'), o.cycles), row(L('Last cycle', 'Dernier cycle'), t(o.lastCycleAt))),
            card(L('Last 24 hours', 'Dernières 24 h'), row(L('Cycles', 'Cycles'), o.cyclesToday), row(L('Idle thinking', 'Réflexion au repos'), o.idleToday), row(L('After messages', 'Après des messages'), o.talkToday), row(L('Typing (anticipation)', 'Saisie (anticipation)'), o.typingToday)),
            card(L('Research milestones', 'Étapes'), ...['1 Review', '2 Workspace, recurrence', '3 Self-model, metacognition', '4 Prediction', '5 Autonomy', '6 Social, embodied', '7 Evaluation', '8 Integration'].map((x) => it(L('Phase ', 'Phase ') + x))),
            card(L('System', 'Système'), row('RAM (MB)', p.rssMB), row(L('Cycle (avg ms)', 'Cycle (ms moy.)'), p.avgCycleMs), row(L('Model', 'Modèle'), p.model)));
        } else if (tab === 'mind') {
          grid.append(card(L('Attention', 'Attention'), ...kv(m.attention)), card(L('Working memory', 'Mémoire de travail'), ...(m.workingMemory || []).map((x) => it(x.text, 'salience ' + x.salience))),
            card(L('Waiting (pending)', 'En attente'), ...(m.pending || []).map((x) => it(x.text, x.kind + ' · ' + x.provenance + ' · ' + x.strength))),
            card(L('Readings (interpretations)', 'Lectures (interprétations)'), ...Object.values(m.readings || {}).map((r) => it(r.text, 'valence ' + r.valence + ' · confidence ' + r.confidence + ' · ' + (r.history || []).join(' → ')))),
            card(L('Self-model: belief vs record', 'Image de soi : croyance vs dossier'), ...Object.values(m.self || {}).map((b) => it(b.claim, L('believes ', 'croit ') + b.believed + ' · ' + L('record ', 'dossier ') + b.evidence + ' · n ' + b.n + ' · ' + (b.insights || []).length + L(' insights', ' prises de conscience')))),
            card(L('Feelings and drive', 'Émotions et élan'), ...(m.feelings || []).map((f) => row(f.e, f.v)), row(L('mood (valence)', 'humeur (valence)'), m.mood && m.mood.valence), row(L('self-control', 'autocontrôle'), m.control), ...kv(m.motivation)),
            card(L('Expecting (typing)', 'Attend (saisie)'), ...Object.values(m.expecting || {}).map((x) => it(x.text, t(x.at)))));
        } else if (tab === 'cognition') {
          grid.append(card(L('Predictions', 'Prédictions'), ...Object.entries((c.predictions || {}).models || {}).map(([k, x]) => row(k, x.mean + ' (n ' + x.n + ', prior ' + x.prior + ')'))),
            card(L('Prediction errors (recent)', 'Erreurs de prédiction (récentes)'), ...((c.predictions || {}).recent || []).slice(0, 12).map((x) => it(x.key, L('expected ', 'prévu ') + x.expected + ' · ' + L('got ', 'obtenu ') + x.actual + ' · surprise ' + x.surprise))),
            card(L('Anticipations', 'Anticipations'), ...(c.anticipations || []).map((x) => it(x.outcome + ': ' + x.expected + (x.got ? ' → ' + x.got : ''), t(x.at)))),
            card(L('Decisions', 'Décisions'), ...(c.decisions || []).map((x) => it(x.scene.slice(11) + ' · ' + x.chosen, x.by + (x.note ? ' — ' + x.note : '')))),
            card(L('State changes', 'Changements d’état'), ...(d.transitions || []).slice(0, 25).map((x) => it(x.subsystem + ' · ' + x.entity + ' · ' + x.change + (x.to !== undefined ? ' → ' + JSON.stringify(x.to).slice(0, 80) : ''), t(x.at) + (x.cause ? ' — ' + x.cause : '')))));
          main.appendChild(h('h3', {}, L('Recent cycles', 'Cycles récents')));
          for (const cy of (c.cycles || []).slice(0, 15)) main.appendChild(h('div', { class: 'rs-cy' }, h('b', {}, t(cy.at) + ' · ' + (cy.scene || '') + ' · ' + cy.mode + ' · ' + cy.stop + ' · ' + cy.durationMs + ' ms' + (cy.flags && cy.flags.length ? ' · ' + cy.flags.join(', ') : '')),
            h('ol', {}, ...(cy.iterations || []).map((i) => h('li', {}, i.winner ? i.winner.kind + ' (' + i.winner.provenance + '): ' + i.winner.text + ' → ' + i.reactions.map((r) => r.by).join(', ') : L('all at once', 'tout d’un coup')))),
            cy.missed && cy.missed.length ? h('small', {}, L('Missed: ', 'Pas remarqué : ') + cy.missed.map((x) => x.text).join('; ')) : null));
        } else if (tab === 'memory') {
          grid.append(card(L('By provenance', 'Par provenance'), row(L('total', 'total'), me.total), ...kv(me.byProvenance), row(L('fuzzy (faded)', 'flous'), me.fuzzy), row(L('day gists', 'résumés de journée'), me.gists)),
            card(L('Permanent memories', 'Souvenirs permanents') + ' (' + (me.permanent || []).length + ')', ...(me.permanent || []).slice(0, 40).map((x) => it(x.summary, x.reason + ' · ' + x.by + ' · ' + x.provenance))),
            card(L('Learned about himself', 'Appris sur lui-même'), ...(me.learned || []).map((x) => it(x))),
            card(L('Recent', 'Récents'), ...(me.recent || []).map((x) => it(x.summary, x.kind + ' · ' + x.provenance + ' · confidence ' + x.confidence + ' · vividness ' + x.vividness))));
        } else if (tab === 'world') {
          grid.append(card(L('Félix', 'Félix'), row(L('where', 'où'), w.place), row(L('doing', 'fait'), w.doing), ...kv(w.needs), row(L('usual sleep (h)', 'sommeil habituel (h)'), w.sleepAvg)),
            ...Object.entries(w.people || {}).map(([id, x]) => card(id, row(L('now', 'maintenant'), x.now), row(L('mood', 'humeur'), x.mood), row(L('closeness', 'proximité'), x.closeness), row(L('last with Félix', 'dernière fois avec Félix'), t(x.lastWithFelix)))),
            card(L('His readings vs the truth', 'Ses lectures vs la vérité'), ...(w.inferences || []).map((x) => it(x.before + ' → ' + x.after + ' (' + L('truth ', 'vérité ') + x.truth + ')', t(x.at)))),
            card(L('Social', 'Social'), ...(w.social || []).map((e) => it(e.text, t(e.at)))));
        } else if (tab === 'experiments') {
          const ex = d.experiments;
          if (!ex) { main.appendChild(h('div', { class: 'ui-empty' }, L('No results on this Mac yet (node pat-intelligence/scripts/felix-experiments.ts).', 'Pas encore de résultats sur ce Mac.'))); return; }
          main.appendChild(h('p', { class: 'rs-note' }, L('Ran ', 'Exécuté ') + t(ex.meta && ex.meta.ranAt) + ' · commit ' + (ex.meta && ex.meta.commit) + ' · ' + (ex.meta && ex.meta.ms) + ' ms'));
          for (const r of ex.results || []) main.appendChild(card(r.id + '. ' + r.question, h('p', {}, h('span', { class: r.supports ? 'rs-ok' : 'rs-no' }, r.supports ? L('Supported', 'Appuyé') : L('Not supported', 'Non appuyé')), ' — ' + r.reading), h('small', {}, L('Setup: ', 'Montage : ') + r.setup), ...(r.limits || []).map((l) => it('⚠ ' + l))));
          if ((d.history || []).length) main.appendChild(card(L('History', 'Historique'), ...d.history.slice().reverse().map((x) => it(t(x.ranAt) + ' · ' + x.commit, Object.entries(x.results || {}).map(([k, v]) => k + (v ? '✓' : '✗')).join(' ')))));
        } else {
          grid.append(card(L('Service', 'Service'), row('RSS (MB)', p.rssMB), row('Heap (MB)', p.heapMB), row(L('CPU user (s)', 'CPU utilisateur (s)'), p.cpuUserS), row(L('CPU system (s)', 'CPU système (s)'), p.cpuSystemS), row(L('Uptime (h)', 'En marche (h)'), p.uptimeH)),
            card(L('Machine', 'Machine'), row(L('Load', 'Charge'), (p.load || []).join(' / ')), row(L('Free / total RAM (MB)', 'RAM libre / totale (Mo)'), p.freeMemMB + ' / ' + p.totalMemMB), row('GPU', p.gpu), row(L('Model', 'Modèle'), p.model)),
            card(L('Storage (FELIX_HOME)', 'Stockage (FELIX_HOME)'), row(L('Folder', 'Dossier'), p.health && p.health.felixHome), row(L('Integrity', 'Intégrité'), p.health && p.health.integrity ? (p.health.integrity.ok ? L('healthy', 'saine') : p.health.integrity.problems.length + L(' problem(s)', ' problème(s)')) : '—'),
              ...((p.health && p.health.integrity && p.health.integrity.problems) || []).map((x) => it('⚠ ' + x)), ...((p.health && p.health.integrity && p.health.integrity.warnings) || []).map((x) => it(x)),
              ...((p.health && p.health.snapshots) || []).slice(0, 5).map((x) => row(x.reason + ' · ' + t(x.at), x.kb + ' KB'))),
            card(L('Cognition', 'Cognition'), row(L('Cycle avg (ms)', 'Cycle moyen (ms)'), p.avgCycleMs), row(L('Cycle max (ms)', 'Cycle max (ms)'), p.maxCycleMs), row(L('life.db (MB)', 'life.db (Mo)'), p.lifeDbMB)));
        }
      }
      load(); timer = setInterval(() => { if (!document.hidden) load(); }, 60000);
      win.on('closed', () => clearInterval(timer));
    }
  });
})();
