/* (5.0) The welcome tour: once after making an account, and once for everyone updating to 5.0 (PatOS.store "tour50").
   Six short steps (Welcome, Messages, Games, Wallpaper, Pat, Tips) in one card, each with the real app icons and a button
   that opens the thing it talks about. Opening an app folds the tour into a small bar at the bottom, so you can look
   around and come back to it; the last step points to Tips. Esc or Skip ends it for good; Tips › New can show it again.
   Loaded the first time it's shown (PatOS.lazyExports in js/shell.js); its few styles come with it. */
(function () {
  'use strict';
  const FR = () => PatOS.lang === 'fr';
  const L = (en, fr) => (FR() ? fr : en);
  const h = PatOS.h;
  const icon = (id) => h('span', { class: 'tr-app', html: PatOS.iconHTML(id), 'aria-hidden': 'true' });
  const point = (sym, b, s) => h('li', {}, h('span', { class: 'tr-pi', html: PatOS.sym(sym) }), h('div', {}, h('b', {}, b), h('span', {}, s)));

  const CSS = `
.tr { position: fixed; inset: 0; z-index: 9000; display: grid; place-items: center; padding: 20px; background: rgba(0,0,0,.34); animation: uiFade var(--dur-fast); }
.tr-card { width: min(520px, 100%); max-height: calc(100% - 24px); overflow: auto; border-radius: var(--r-lg); background: var(--win-solid, #1c1c1e); color: var(--text); box-shadow: 0 24px 60px rgba(0,0,0,.4), inset 0 0 0 .5px var(--border2); }
.tr.first .tr-card { animation: uiRise var(--dur-med) var(--ease-out); }
.tr:not(.first) .tr-hero, .tr:not(.first) .tr-body { animation: trStep 160ms var(--ease-out); }
@keyframes trStep { from { opacity: .35; } }
.tr-hero { display: flex; align-items: center; justify-content: center; gap: 14px; height: 148px; background: var(--card); border-bottom: .5px solid var(--border); }
.tr-app { width: 64px; height: 64px; display: block; } .tr-app > * { width: 100% !important; height: 100% !important; }
.tr-hero.many .tr-app { width: 52px; height: 52px; }
.tr-hero.wps { gap: 10px; padding: 0 20px; }
.tr-wp { flex: 1; max-width: 104px; padding: 0; border: 0; background: none; color: var(--text2); font: inherit; font-size: 12px; cursor: pointer; display: grid; gap: 6px; justify-items: center; }
.tr-wp img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: var(--r-sm); box-shadow: inset 0 0 0 .5px var(--border2); outline: 2px solid transparent; outline-offset: 2px; transition: outline-color var(--dur-fast); }
.tr-wp.on img { outline-color: var(--accent); } .tr-wp.on { color: var(--text); }
.tr-body { padding: 22px 26px 8px; }
.tr-k { margin: 0 0 4px; font-size: 13px; font-weight: 600; color: var(--accent); }
.tr-body h2 { margin: 0 0 8px; font-size: 24px; font-weight: 700; letter-spacing: -.01em; }
.tr-body > p { margin: 0 0 16px; font-size: 14px; line-height: 1.45; color: var(--text2); }
.tr-pts { list-style: none; margin: 0 0 6px; padding: 0; display: grid; gap: 12px; }
.tr-pts li { display: grid; grid-template-columns: 24px 1fr; gap: 12px; align-items: start; }
.tr-pi { color: var(--accent); display: grid; place-items: center; height: 20px; } .tr-pi svg { width: 20px; height: 20px; }
.tr-pts b { display: block; font-size: 14px; font-weight: 600; } .tr-pts span:not(.tr-pi) { display: block; margin-top: 1px; font-size: 13px; line-height: 1.35; color: var(--text2); }
.tr-go { display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 0; } .tr-go .btn, .tr-foot .btn { white-space: nowrap; }
.tr-foot { display: flex; align-items: center; gap: 8px; padding: 18px 26px 20px; }
.tr-dots { display: flex; gap: 6px; margin-right: auto; } .tr-dots i { width: 6px; height: 6px; border-radius: 3px; background: var(--border2); transition: width var(--dur-fast), background var(--dur-fast); }
.tr-dots i.on { width: 16px; background: var(--accent); }
.tr-skip { border: 0; background: none; color: var(--text2); font: inherit; font-size: 13px; padding: 6px 8px; cursor: pointer; border-radius: var(--r-sm); } .tr-skip:hover { color: var(--text); }
.tr-mini { position: fixed; left: 50%; bottom: 88px; transform: translateX(-50%); z-index: 9000; display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 16px; border-radius: 999px; background: var(--win-solid, #1c1c1e); color: var(--text); box-shadow: 0 10px 30px rgba(0,0,0,.35), inset 0 0 0 .5px var(--border2); font-size: 13px; animation: uiFade var(--dur-fast); white-space: nowrap; }
.tr-mini b { font-weight: 600; } .tr-mini span { color: var(--text2); }
.tr-mini .tr-x { width: 28px; height: 28px; border: 0; border-radius: 14px; background: none; color: var(--text2); font-size: 16px; cursor: pointer; } .tr-mini .tr-x:hover { background: var(--hover); color: var(--text); }
html.mobile .tr { padding: 0; place-items: end stretch; } html.mobile .tr-card { width: 100%; max-height: 92%; border-radius: var(--r-lg) var(--r-lg) 0 0; }
html.mobile .tr-foot { flex-wrap: wrap; } html.mobile .tr-foot .btn { flex: 1; } html.mobile .tr-dots { width: 100%; justify-content: center; margin: 0 0 6px; } html.mobile .tr-go .btn { flex: 1; }
html.mobile .tr-mini { bottom: 96px; }
@media (prefers-reduced-motion: reduce) { .tr, .tr-card, .tr-mini, .tr-hero, .tr-body { animation: none !important; } }`;

  let root = null, mini = null, at = 0, onKey = null, keep = null;
  const done = () => PatOS.store.set('tour50', true);

  /* the steps: kicker, title, text, points, hero, the button that opens something (and what it opens) */
  function steps() {
    const name = (PatOS.settings.userName || '').trim();
    const fresh = !!PatOS.store.get('tourFresh', false); // (set by the setup assistant: a new account; otherwise someone updating)
    const WP = ['lumen', 'aurora', 'waves', 'nebula'].filter((id) => PatOS.wallpaper && (PatOS.wallpaper.live[id] || PatOS.wallpaper.palettes[id]));
    return [
      { k: fresh ? 'PatOS' : 'PatOS 5.0', t: fresh ? (name ? L('Welcome, ', 'Bienvenue, ') + name : L('Welcome to PatOS', 'Bienvenue dans PatOS')) : L('Welcome to PatOS 5.0', 'Bienvenue dans PatOS 5.0'),
        p: L('Here’s a quick look at what you’ll use most. It takes about a minute.', 'Voici un petit tour de ce que tu vas utiliser le plus. Ça prend environ une minute.'),
        hero: () => h('div', { class: 'tr-hero many' }, ...['messages', 'orbrunner', 'slither', 'notes', 'tips'].map(icon)) },
      { k: L('Messages', 'Messages'), t: L('Talk with your friends', 'Jase avec tes amis'),
        p: L('Find people by their username. Your first message is a request; once they accept, you can chat freely.', 'Trouve du monde par son nom d’utilisateur. Ton premier message est une demande; une fois acceptée, vous jasez librement.'),
        pts: [['people', L('Group chats', 'Groupes'), L('Press the people button to make one with your friends.', 'Appuie sur le bouton des personnes pour en créer un avec tes amis.')],
          ['smile', L('Reactions and replies', 'Réactions et réponses'), L('Hover a message, or swipe it on a phone.', 'Survole un message, ou glisse-le sur un téléphone.')],
          ['trophy', L('Game challenges', 'Défis de jeux'), L('Send a score and dare a friend to beat it.', 'Envoie un score et mets un ami au défi de le battre.')]],
        hero: () => h('div', { class: 'tr-hero' }, icon('messages')), go: [L('Open Messages', 'Ouvrir Messages'), () => PatOS.launch('messages')] },
      { k: L('Games', 'Jeux'), t: L('Play, and beat your friends', 'Joue, et bats tes amis'),
        p: L('Every game keeps your best score, and the leaderboards show where you stand against everyone.', 'Chaque jeu garde ton meilleur score, et les classements montrent où tu te situes face à tout le monde.'),
        pts: [['gem', 'Orb Runner', L('Dodge, slide and grab gems across eight worlds. New road every day in the Daily Run.', 'Esquive, glisse et ramasse des gemmes dans huit mondes. Une nouvelle route chaque jour dans la Course du jour.')],
          ['game', 'Slither', L('Steer with the mouse, eat to grow, hold click to boost.', 'Dirige avec la souris, mange pour grandir, garde le clic pour accélérer.')],
          ['trophy', L('Leaderboards', 'Classements'), L('Sign in to put your scores on them.', 'Connecte-toi pour y mettre tes scores.')]],
        hero: () => h('div', { class: 'tr-hero' }, icon('orbrunner'), icon('slither'), icon('games')),
        go: [L('Play Orb Runner', 'Jouer à Orb Runner'), () => PatOS.launch('orbrunner')], go2: [L('All Games', 'Tous les jeux'), () => PatOS.launch('games')] },
      { k: L('Wallpaper', 'Fond d’écran'), t: L('Make it yours', 'Fais-le à ton goût'),
        p: L('Pick one now; it changes right away. Settings has many more, live 3D ones, and your own pictures.', 'Choisis-en un maintenant; il change tout de suite. Réglages en a plein d’autres, en 3D animée, et tes propres photos.'),
        hero: () => { const row = h('div', { class: 'tr-hero wps', role: 'group', 'aria-label': L('Wallpapers', 'Fonds d’écran') });
          const paint = () => row.replaceChildren(...WP.map((id) => { const src = PatOS.wallpaper.live[id] || PatOS.wallpaper.palettes[id]; const on = PatOS.settings.wallpaper === id;
            return h('button', { class: 'tr-wp' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => { PatOS.setSetting('wallpaper', id); if (src.live) PatOS.setSetting('live3d', true); paint(); } }, h('img', { src: PatOS.wallpaper.thumb(id), alt: '' }), PatOS.t(src.name)); }));
          paint(); return row; },
        pts: [['palette', L('Light, dark and your color', 'Clair, sombre et ta couleur'), L('In Settings › Appearance.', 'Dans Réglages › Apparence.')]],
        go: [L('More Wallpapers', 'Plus de fonds d’écran'), () => PatOS.launch('settings', { pane: 'wallpaper' })] },
      { k: 'Pat', t: L('Ask Pat anything', 'Demande n’importe quoi à Pat'),
        p: L('Pat answers questions, helps you write and study, and does things in PatOS for you: “timer 10 minutes”, “open Notes”, “explain photosynthesis”.', 'Pat répond à tes questions, t’aide à écrire et à étudier, et fait des choses dans PatOS pour toi : « minuteur 10 minutes », « ouvre Notes », « explique la photosynthèse ».'),
        pts: [['note', L('Notes', 'Notes'), L('Write, make checklists and keep them on all your devices.', 'Écris, fais des listes et garde-les sur tous tes appareils.')],
          ['search', L('Search everything', 'Cherche partout'), L('Ctrl+Space finds apps, files and messages.', 'Ctrl+Espace trouve des apps, des fichiers et des messages.')]],
        hero: () => h('div', { class: 'tr-hero' }, icon('pat'), icon('notes')), go: [L('Ask Pat', 'Demander à Pat'), () => PatOS.pat && PatOS.pat.open && PatOS.pat.open()] },
      { k: L('You’re all set', 'C’est prêt'), t: L('There’s a lot more in Tips', 'Il y en a bien plus dans Astuces'),
        p: L('Tips shows everything PatOS can do, one short tip at a time, each with a button that takes you right there.', 'Astuces montre tout ce que PatOS peut faire, une courte astuce à la fois, chacune avec un bouton qui t’y amène.'),
        hero: () => h('div', { class: 'tr-hero' }, icon('tips')), last: true }
    ];
  }

  function close(finished) {
    if (root) root.remove(); if (mini) mini.remove(); root = mini = null;
    if (onKey) document.removeEventListener('keydown', onKey, true); if (keep) document.removeEventListener('focusin', keep, true); onKey = keep = null;
    if (finished !== false) done();
  }
  /* an app was opened from the tour: the tour becomes a bar at the bottom until you come back to it */
  function fold(S) {
    if (root) root.remove(); root = null;
    if (onKey) document.removeEventListener('keydown', onKey, true); if (keep) document.removeEventListener('focusin', keep, true); onKey = keep = null;
    const next = Math.min(at + 1, S.length - 1);
    mini = h('div', { class: 'tr-mini', role: 'region', 'aria-label': L('Welcome tour', 'Tour de bienvenue') },
      h('b', {}, L('Tour', 'Tour')), h('span', {}, (at + 1) + ' / ' + S.length),
      h('button', { class: 'btn primary', onclick: () => { mini.remove(); mini = null; at = next; show(); } }, L('Continue Tour', 'Continuer le tour')),
      h('button', { class: 'tr-x', 'aria-label': L('End the tour', 'Terminer le tour'), onclick: () => close() }, '×'));
    document.body.appendChild(mini);
  }
  function show() {
    const S = steps(); at = Math.max(0, Math.min(at, S.length - 1)); const s = S[at];
    if (mini) { mini.remove(); mini = null; }
    if (!document.getElementById('tr-css')) document.head.appendChild(h('style', { id: 'tr-css' }, CSS));
    const back = at > 0 ? h('button', { class: 'btn', onclick: () => { at--; show(); } }, L('Back', 'Retour')) : h('button', { class: 'tr-skip', onclick: () => close() }, L('Skip', 'Passer'));
    const primary = s.last
      ? h('button', { class: 'btn', onclick: () => close() }, L('Done', 'Terminé'))
      : h('button', { class: 'btn primary', onclick: () => { at++; show(); } }, at === 0 ? L('Start', 'Commencer') : L('Next', 'Suivant'));
    const open = (g) => g && h('button', { class: 'btn', onclick: () => { g[1](); fold(S); } }, g[0]);
    const card = h('div', { class: 'tr-card' }, s.hero(),
      h('div', { class: 'tr-body' }, h('p', { class: 'tr-k' }, s.k), h('h2', { id: 'tr-t' }, s.t), h('p', {}, s.p),
        s.pts ? h('ul', { class: 'tr-pts' }, ...s.pts.map((x) => point(...x))) : null,
        s.go || s.last ? h('div', { class: 'tr-go' }, s.last ? h('button', { class: 'btn primary', onclick: () => { close(); PatOS.launch('tips'); } }, L('Open Tips', 'Ouvrir Astuces')) : null, open(s.go), open(s.go2)) : null),
      h('div', { class: 'tr-foot' }, h('div', { class: 'tr-dots', 'aria-label': (at + 1) + ' / ' + S.length }, ...S.map((_, i) => h('i', { class: i === at ? 'on' : '' }))),
        back, primary));
    if (!root) {
      root = h('div', { id: 'tour50', class: 'tr first', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tr-t' });
      document.body.appendChild(root); setTimeout(() => root && root.classList.remove('first'), 400);
      onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
        else if (e.key === 'ArrowRight' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && at < S.length - 1) { e.preventDefault(); at++; show(); }
        else if (e.key === 'ArrowLeft' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && at > 0) { e.preventDefault(); at--; show(); }
      };
      keep = (e) => { if (root && !root.contains(e.target)) { const b = root.querySelector('.tr-foot .btn.primary, .tr-go .btn.primary'); b && b.focus(); } }; // (focus stays in the tour while it's open)
      document.addEventListener('keydown', onKey, true); document.addEventListener('focusin', keep, true);
    }
    root.replaceChildren(card);
    setTimeout(() => { const b = root && root.querySelector('.tr-foot .btn.primary, .tr-go .btn.primary'); b && b.focus(); }, 30);
    return root;
  }

  PatOS.tour = { open(step) { at = step || 0; return show(); }, close, isOpen: () => !!(root || mini) };
})();
