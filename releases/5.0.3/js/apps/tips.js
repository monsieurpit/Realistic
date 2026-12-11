/* Tips (4.0; every app and feature since 5.0): how to use PatOS, from the first things (the Dock, Spotlight, windows) to the less obvious ones (World, Data,
   Live, Commons), and every keyboard shortcut. Each tip has a "Try it" that does the real thing: it opens the app or the
   panel, or presses the shortcut for you. Tips you have seen are remembered on this device; "New in 5.0" shows first after
   the update (the 4.0 tips now sit with the others). Every tip is written in English and French here (not in js/i18n.js: they are long and only shown here). */
(function () {
  'use strict';
  const { h } = PatOS; const T = (s) => PatOS.t(s);
  const L = (o) => (PatOS.lang === 'fr' ? o[1] : o[0]);
  PatOS.iconDefs.tips = { bg: 'linear-gradient(160deg,#ffd60a,#ff9f0a)', svg: () => '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><path d="M32 10c-9.4 0-17 7.2-17 16.2 0 5.6 3 9.8 6.4 13 1.9 1.8 3 4 3 6.4V48h15.2v-2.4c0-2.4 1.1-4.6 3-6.4 3.4-3.2 6.4-7.4 6.4-13C49 17.2 41.4 10 32 10z" fill="#fff"/><rect x="24.5" y="50" width="15" height="4" rx="2" fill="#fff" opacity=".85"/><rect x="26.5" y="55.5" width="11" height="3.5" rx="1.75" fill="#fff" opacity=".7"/></svg>' };
  // a key press, as if you pressed it (the shortcut tips "Try it" with the real thing)
  const press = (code, mods) => () => { const o = Object.assign({ code, key: code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true }, mods || { altKey: true }); document.dispatchEvent(new KeyboardEvent('keydown', o)); };
  const open = (app, args) => () => PatOS.launch(app, args || {});
  const settings = (pane) => open('settings', { pane });

  // [id, collection, app icon, [title en, title fr], [text en, text fr], keys?, try label?, try fn?]
  const C = {
    new: ['New in 5.0', 'Nouveau dans 5.0', 'sparkle'], basics: ['Essentials', 'L’essentiel', 'star'], windows: ['Windows & desktop', 'Fenêtres et bureau', 'window'],
    work: ['Get things done', 'Être efficace', 'check'], yours: ['Make it yours', 'À ton goût', 'wand'], together: ['Together', 'Ensemble', 'person'],
    privacy: ['Privacy & safety', 'Confidentialité', 'shield'], keys: ['Keyboard shortcuts', 'Raccourcis clavier', 'grid'],
    msg: ['Messages', 'Messages', 'bubble'], games: ['Games', 'Jeux', 'game'], apps: ['Every app', 'Toutes les apps', 'apps'], system: ['System & updates', 'Système', 'gear']
  };
  const TIPS = [
    // ---------- new in 5.0 ----------
    ['glass50', 'new', 'about', ['Clearer Liquid Glass', 'Un Liquid Glass plus clair'], ['Glass shows what’s behind it, without tinting it.', 'Le verre montre ce qu’il y a derrière, sans le teinter.'], null, ['Appearance', 'Apparence'], settings('appearance')],
    ['pill50', 'new', 'activity', ['The Pill, livelier', 'La Pilule, plus vivante'], ['Scroll or swipe it to switch activities; answer messages in it.', 'Fais-la défiler ou glisse-la pour changer d’activité; réponds aux messages dedans.'], 'Alt+A', ['Open the Pill', 'Ouvrir la Pilule'], () => PatOS.pill && PatOS.pill.expand()],
    ['focus50', 'new', 'focus', ['Focus for each part of your day', 'Une Concentration pour chaque moment'], ['Work, Personal, Sleep or your own, each with its apps and schedule.', 'Travail, Personnel, Sommeil ou la tienne, chacune avec ses apps et son horaire.'], null, ['Focus settings', 'Réglages de Concentration'], settings('focus')],
    ['night50', 'new', 'settings', ['Night Shift', 'Veilleuse'], ['Warmer colors after dark, on a schedule or by hand.', 'Des couleurs plus chaudes le soir, selon un horaire ou à la main.'], null, ['Display settings', 'Réglages de l’écran'], settings('display')],
    ['nc50', 'new', 'chat', ['Notifications in stacks', 'Des notifications en piles'], ['Each app’s notifications are grouped; answer a message right there.', 'Les notifications de chaque app sont groupées; réponds à un message directement.'], null, ['Open Notification Center', 'Ouvrir le Centre de notifications'], () => PatOS.hotCorners.run('nc')],
    ['spot50', 'new', 'finder', ['Spotlight finds your messages', 'Spotlight trouve tes messages'], ['Search words in your chats, and filter: Apps, Files, Messages, Web.', 'Cherche des mots dans tes conversations, et filtre : Apps, Fichiers, Messages, Web.'], 'Ctrl+Space', ['Search', 'Chercher'], () => PatOS.spotlight.show()],
    ['desk50', 'new', 'launchpad', ['Up to six desktops', 'Jusqu’à six bureaux'], ['Ctrl+← and Ctrl+→ move between them; Mission Control shows them all.', 'Ctrl+← et Ctrl+→ passent de l’un à l’autre; Mission Control les montre tous.'], null, ['Mission Control', 'Mission Control'], () => PatOS.mission && PatOS.mission.toggle()],
    ['lock50', 'new', 'passwords', ['A new lock screen', 'Un nouvel écran verrouillé'], ['Clock styles, widgets, what’s playing and your notifications.', 'Styles d’horloge, widgets, ce qui joue et tes notifications.'], null, ['Lock Screen settings', 'Réglages de l’écran verrouillé'], settings('lock')],
    ['emoji50', 'new', 'typing', ['Emoji in every text field', 'Des émojis dans chaque champ de texte'], ['Over 750 emoji and symbols, in English or French.', 'Plus de 750 émojis et symboles, en français ou en anglais.'], 'Ctrl+Shift+Space', ['Open Emoji & Symbols', 'Ouvrir Émojis et symboles'], () => PatOS.emoji && PatOS.emoji.open()],
    ['msg50', 'new', 'messages', ['A better Messages', 'Un meilleur Messages'], ['Drafts, forwarding, any reaction, link previews, wallpapers and search.', 'Brouillons, transferts, n’importe quelle réaction, aperçus de liens, fonds et recherche.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['orb50', 'new', 'orbrunner', ['Orb Runner’s Daily Run', 'La Course du jour d’Orb Runner'], ['Slide, close calls, missions, music, and the same road for everyone each day.', 'Glissades, frôlements, missions, musique, et la même route pour tous chaque jour.'], null, ['Play', 'Jouer'], open('orbrunner')],
    ['apps50', 'new', 'maps', ['Apps redesigned', 'Des apps repensées'], ['Maps, Shortcuts, Voice Memos, Translate, Piano, Stickies and more.', 'Plans, Raccourcis, Mémos vocaux, Traduction, Piano, Post-it et plus.'], null, ['Open Maps', 'Ouvrir Plans'], open('maps')],
    ['code50', 'new', 'pitstudio', ['The Playground in PatCode', 'Le Bac à sable dans PatCode'], ['HTML, CSS, JavaScript and Python with a live preview.', 'HTML, CSS, JavaScript et Python avec un aperçu en direct.'], null, ['Open the Playground', 'Ouvrir le Bac à sable'], open('pitstudio', { playground: {} })],
    ['auto50', 'new', 'about', ['Updates install themselves', 'Les mises à jour s’installent toutes seules'], ['Two days after a new version comes out, PatOS installs it while you aren’t using it. Your work and windows come back.', 'Deux jours après la sortie d’une nouvelle version, PatOS l’installe pendant que tu ne t’en sers pas. Ton travail et tes fenêtres reviennent.'], null, ['Software Update', 'Mise à jour'], settings('update')],
    ['back50', 'new', 'about', ['Go back to an older version', 'Reviens à une ancienne version'], ['Any finished version from 1.7.0 on: Software Update › Update history.', 'N’importe quelle version finie depuis la 1.7.0 : Mise à jour › Historique des mises à jour.'], null, ['Update history', 'Historique'], settings('update')],
    ['plan50', 'new', 'pitstudio', ['Plan first with Pat in PatCode', 'Planifie d’abord avec Pat dans PatCode'], ['Pat shows a plan before changing anything. Build it, or change the plan.', 'Pat montre un plan avant de changer quoi que ce soit. Construis-le, ou change le plan.'], null, ['Open PatCode', 'Ouvrir PatCode'], open('pitstudio')],
    ['welcome50', 'new', 'tips', ['The welcome tour, again', 'Le tour de bienvenue, encore'], ['Messages, games, wallpapers and Pat, in a minute.', 'Messages, jeux, fonds d’écran et Pat, en une minute.'], null, ['Start the tour', 'Commencer le tour'], () => PatOS.welcome50 && PatOS.welcome50()],
    // ---------- Messages ----------
    ['msgstart', 'msg', 'messages', ['Start a conversation', 'Commence une conversation'], ['Search for a username. Your first message is a request: you keep chatting once they accept.', 'Cherche un nom d’utilisateur. Ton premier message est une demande : vous continuez une fois qu’elle est acceptée.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msggroup', 'msg', 'messages', ['Group chats', 'Les conversations de groupe'], ['New Group, pick your friends, give it a name. Add people, rename it or leave whenever you want.', 'Nouveau groupe, choisis tes amis, donne-lui un nom. Ajoute du monde, renomme-le ou quitte-le quand tu veux.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgreply', 'msg', 'messages', ['Reply to one message', 'Réponds à un message précis'], ['Point at a message and press Reply. Your answer shows what it’s replying to.', 'Pointe un message et appuie sur Répondre. Ta réponse montre à quoi elle répond.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgheart', 'msg', 'messages', ['Double-click to love it', 'Double-clique pour l’aimer'], ['Double-click a message for a heart, or pick any reaction under More reactions.', 'Double-clique un message pour un cœur, ou choisis n’importe quelle réaction dans Plus de réactions.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgedit', 'msg', 'messages', ['Edit, unsend or forward', 'Modifie, annule ou transfère'], ['Right-click a message. An unsent message goes away for both of you.', 'Clic droit sur un message. Un message annulé disparaît pour vous deux.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgvoice', 'msg', 'voicememos', ['Voice messages and photos', 'Messages vocaux et photos'], ['Record your voice or send a picture from the bar under the conversation.', 'Enregistre ta voix ou envoie une image depuis la barre sous la conversation.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgpin', 'msg', 'messages', ['Pin, mute and archive', 'Épingle, mets en sourdine et archive'], ['Right-click a conversation in the list. Pinned ones stay on top.', 'Clic droit sur une conversation dans la liste. Celles épinglées restent en haut.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgwall', 'msg', 'messages', ['A wallpaper for each chat', 'Un fond pour chaque conversation'], ['Wallpaper… in the … menu of a chat: a built-in one or your photo. Only you see it.', 'Fond d’écran… dans le menu … d’une conversation : un fond intégré ou ta photo. Toi seul le vois.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgsearch', 'msg', 'finder', ['Find an old message', 'Retrouve un vieux message'], ['The magnifier at the top of a chat searches it. Spotlight searches every chat at once.', 'La loupe en haut d’une conversation cherche dedans. Spotlight cherche dans toutes à la fois.'], 'Ctrl+Space', ['Search', 'Chercher'], () => PatOS.spotlight.show()],
    ['msgmedia', 'msg', 'photos', ['Photos, voice and links of a chat', 'Photos, vocaux et liens d’une conversation'], ['Everything shared in a conversation, in one place: Photos, Voice and Links… in the … menu.', 'Tout ce qui a été partagé dans une conversation, au même endroit : Photos, vocaux et liens… dans le menu ….'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgdraft', 'msg', 'messages', ['Drafts wait for you', 'Tes brouillons t’attendent'], ['Leave a chat in the middle of a sentence: it’s still there, and the list says Draft.', 'Quitte une conversation au milieu d’une phrase : elle est encore là, et la liste dit Brouillon.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgchal', 'msg', 'orbrunner', ['Challenge a friend', 'Lance un défi à un ami'], ['Send your best Orb Runner or game score in a chat. They play to beat it, and the result comes back.', 'Envoie ton meilleur score d’Orb Runner ou d’un jeu dans une conversation. Ton ami joue pour le battre, et le résultat revient.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgnotif', 'msg', 'settings', ['Get notified of new messages', 'Sois averti des nouveaux messages'], ['Turn on notifications in Messages. On a phone or tablet, add PatOS to your Home Screen first.', 'Active les notifications dans Messages. Sur un téléphone ou une tablette, ajoute d’abord PatOS à ton écran d’accueil.'], null, ['Open Messages', 'Ouvrir Messages'], open('messages')],
    ['msgdrop', 'msg', 'patdrop', ['Send files with PatDrop', 'Envoie des fichiers avec PatDrop'], ['Drop files, links and clipboard text into a friend’s PatOS, encrypted.', 'Dépose des fichiers, des liens et du texte copié dans le PatOS d’un ami, chiffrés.'], null, ['Open PatDrop', 'Ouvrir PatDrop'], open('patdrop')],
    // ---------- games ----------
    ['gamesapp', 'games', 'games', ['Every game in one place', 'Tous les jeux au même endroit'], ['2048, Snake, Minesweeper, Memory, Connect Four and Breakout, with your stats for every game.', '2048, Snake, Démineur, Memory, Puissance 4 et Breakout, avec tes stats pour chaque jeu.'], null, ['Open Games', 'Ouvrir Jeux'], open('games')],
    ['gdaily', 'games', 'games', ['The Daily Challenge', 'Le Défi du jour'], ['The same 2048 for everyone today, with its own leaderboard.', 'Le même 2048 pour tout le monde aujourd’hui, avec son propre classement.'], null, ['Play today’s', 'Jouer à celui d’aujourd’hui'], open('games')],
    ['gboards', 'games', 'games', ['Leaderboards', 'Les classements'], ['Your best score against everyone, or only your friends: the people you talk to in Messages.', 'Ton meilleur score contre tout le monde, ou seulement tes amis : les gens avec qui tu parles dans Messages.'], null, ['See the leaderboards', 'Voir les classements'], open('games')],
    ['gach', 'games', 'games', ['Achievements', 'Les succès'], ['Every game has some to unlock. Games shows the ones you have left.', 'Chaque jeu en a à débloquer. Jeux montre ceux qu’il te reste.'], null, ['Open Games', 'Ouvrir Jeux'], open('games')],
    ['orbplay', 'games', 'orbrunner', ['Orb Runner: how to play', 'Orb Runner : comment jouer'], ['← and → switch lanes, Space jumps, ↓ slides under low walls. On a touch screen, swipe.', '← et → changent de voie, Espace saute, ↓ glisse sous les murs bas. Sur un écran tactile, glisse.'], null, ['Play', 'Jouer'], open('orbrunner')],
    ['orbmiss', 'games', 'orbrunner', ['Missions and the Shop', 'Les missions et la Boutique'], ['Three missions at a time give you gems. Spend them on new balls and trails.', 'Trois missions à la fois te donnent des gemmes. Dépense-les pour de nouvelles balles et traînées.'], null, ['Play', 'Jouer'], open('orbrunner')],
    ['orbnear', 'games', 'orbrunner', ['Close calls and a second chance', 'Les frôlements et une deuxième chance'], ['Pass close to an obstacle for bonus points. Once a run, continue with gems.', 'Passe tout près d’un obstacle pour des points en plus. Une fois par course, continue avec des gemmes.'], null, ['Play', 'Jouer'], open('orbrunner')],
    ['slplay', 'games', 'slither', ['Slither: grow and survive', 'Slither : grandis et survis'], ['Steer with the mouse and eat dots to grow. Hold the button (or Boost) to go faster: it costs a little length.', 'Dirige avec la souris et mange des points pour grandir. Garde le bouton enfoncé (ou Turbo) pour aller plus vite : ça coûte un peu de longueur.'], null, ['Play', 'Jouer'], open('slither')],
    ['sltrap', 'games', 'slither', ['Trap the other snakes', 'Piège les autres serpents'], ['A snake that runs into your body is out, and leaves its dots for you.', 'Un serpent qui fonce dans ton corps est éliminé, et te laisse ses points.'], null, ['Play', 'Jouer'], open('slither')],
    ['slpow', 'games', 'slither', ['Slither power-ups', 'Les bonus de Slither'], ['Speed, Magnet, Shield, Double and Far sight, for a few seconds each.', 'Vitesse, Aimant, Bouclier, Double et Vue au loin, pour quelques secondes chacun.'], null, ['Play', 'Jouer'], open('slither')],
    ['sllook', 'games', 'slither', ['Your snake, your way', 'Ton serpent, à ta façon'], ['Pick your colors and nickname, and Easy, Normal or Hard bots.', 'Choisis tes couleurs et ton surnom, et des robots Facile, Normal ou Difficile.'], null, ['Play', 'Jouer'], open('slither')],
    ['chess', 'games', 'chess', ['Chess', 'Échecs'], ['Every rule, against the computer or a friend.', 'Toutes les règles, contre l’ordinateur ou un ami.'], null, ['Play', 'Jouer'], open('chess')],
    ['sudoku', 'games', 'sudoku', ['Sudoku', 'Sudoku'], ['A fresh puzzle every game, with exactly one answer.', 'Une nouvelle grille à chaque partie, avec une seule réponse.'], null, ['Play', 'Jouer'], open('sudoku')],
    ['solitaire', 'games', 'solitaire', ['Solitaire', 'Solitaire'], ['Classic Klondike solitaire.', 'Le solitaire Klondike classique.'], null, ['Play', 'Jouer'], open('solitaire')],
    ['ttt', 'games', 'tictactoe', ['Tic-Tac-Toe', 'Tic-Tac-Toe'], ['Against the computer or a friend next to you.', 'Contre l’ordinateur ou un ami à côté de toi.'], null, ['Play', 'Jouer'], open('tictactoe')],
    ['circuit', 'games', 'circuit', ['Watch Léo learn to race', 'Regarde Léo apprendre à courser'], ['Léo learns real Grand Prix circuits, then races eleven rivals for the championship.', 'Léo apprend de vrais circuits de Grand Prix, puis affronte onze rivaux pour le championnat.'], null, ['Open Circuit', 'Ouvrir Circuit'], open('circuit')],
    // ---------- every app ----------
    ['a-browser', 'apps', 'browser', ['Patoogle', 'Patoogle'], ['The web browser: tabs, bookmarks and history.', 'Le navigateur web : onglets, signets et historique.'], null, ['Open', 'Ouvrir'], open('browser')],
    ['a-youtube', 'apps', 'youtube', ['YouTube', 'YouTube'], ['Search, Shorts, channels, comments and subscriptions.', 'Recherche, Shorts, chaînes, commentaires et abonnements.'], null, ['Open', 'Ouvrir'], open('youtube')],
    ['a-music', 'apps', 'music', ['Music', 'Musique'], ['Your songs, playlists and a queue. It can make music too.', 'Tes chansons, des listes de lecture et une file d’attente. Elle peut aussi faire de la musique.'], null, ['Open', 'Ouvrir'], open('music')],
    ['a-radio', 'apps', 'radio', ['Radio', 'Radio'], ['Live stations from around the world.', 'Des stations en direct du monde entier.'], null, ['Open', 'Ouvrir'], open('radio')],
    ['a-photobooth', 'apps', 'photobooth', ['Camera', 'Caméra'], ['Photos, square photos, bursts and videos, with a timer, grid and filters.', 'Photos, photos carrées, rafales et vidéos, avec minuterie, grille et filtres.'], null, ['Open', 'Ouvrir'], open('photobooth')],
    ['a-paint', 'apps', 'paint', ['Paint', 'Paint'], ['Brushes, shapes and text.', 'Pinceaux, formes et texte.'], null, ['Open', 'Ouvrir'], open('paint')],
    ['a-freeform', 'apps', 'freeform', ['Freeform', 'Freeform'], ['An endless whiteboard: draw, add notes, shapes and pictures.', 'Un tableau blanc sans fin : dessine, ajoute des notes, des formes et des images.'], null, ['Open', 'Ouvrir'], open('freeform')],
    ['a-stickies', 'apps', 'stickies', ['Stickies', 'Post-it'], ['Small colored notes that stay on your desktop.', 'De petites notes de couleur qui restent sur ton bureau.'], null, ['Open', 'Ouvrir'], open('stickies')],
    ['a-reminders', 'apps', 'reminders', ['Reminders', 'Rappels'], ['Type “Math test friday at 3pm !!” and the date and priority are set for you.', 'Tape un rappel avec son jour et son heure, comme « Math test friday at 3pm !! » : la date et la priorité sont mises pour toi.'], null, ['Open', 'Ouvrir'], open('reminders')],
    ['a-clock', 'apps', 'clock', ['Clock', 'Horloge'], ['World clocks, alarms, a stopwatch and a timer.', 'Horloges du monde, alarmes, chronomètre et minuterie.'], null, ['Open', 'Ouvrir'], open('clock')],
    ['a-weather', 'apps', 'weather', ['Weather', 'Météo'], ['Ten days ahead, your cities and air quality.', 'Dix jours à l’avance, tes villes et la qualité de l’air.'], null, ['Open', 'Ouvrir'], open('weather')],
    ['a-calculator', 'apps', 'calculator', ['Calculator', 'Calculatrice'], ['Basic and scientific, with a history you can reuse.', 'De base et scientifique, avec un historique réutilisable.'], null, ['Open', 'Ouvrir'], open('calculator')],
    ['a-grapher', 'apps', 'grapher', ['Grapher', 'Grapheur'], ['Graph equations with sliders, roots and crossing points.', 'Trace des équations avec curseurs, racines et points d’intersection.'], null, ['Open', 'Ouvrir'], open('grapher')],
    ['a-flashcards', 'apps', 'flashcards', ['Flashcards', 'Cartes mémoire'], ['Cards you know come back later, cards you miss come back today.', 'Les cartes que tu sais reviennent plus tard, celles que tu rates reviennent aujourd’hui.'], null, ['Open', 'Ouvrir'], open('flashcards')],
    ['a-dictionary', 'apps', 'dictionary', ['Dictionary', 'Dictionnaire'], ['English words: meanings, examples, how they sound.', 'Des mots anglais : sens, exemples, prononciation.'], null, ['Open', 'Ouvrir'], open('dictionary')],
    ['a-translate', 'apps', 'translate', ['Translate', 'Traduction'], ['Twenty languages, read aloud.', 'Vingt langues, lues à voix haute.'], null, ['Open', 'Ouvrir'], open('translate')],
    ['a-books', 'apps', 'books', ['Books', 'Livres'], ['Thousands of free classic books.', 'Des milliers de livres classiques gratuits.'], null, ['Open', 'Ouvrir'], open('books')],
    ['a-news', 'apps', 'news', ['News', 'Nouvelles'], ['Live headlines from NPR, Radio-Canada, La Presse and more.', 'Les manchettes en direct de NPR, Radio-Canada, La Presse et plus.'], null, ['Open', 'Ouvrir'], open('news')],
    ['a-journal', 'apps', 'journal', ['Journal', 'Journal'], ['A private diary: one page a day, with your mood.', 'Un journal privé : une page par jour, avec ton humeur.'], null, ['Open', 'Ouvrir'], open('journal')],
    ['a-sheets', 'apps', 'sheets', ['Tables', 'Tableaux'], ['Spreadsheets with formulas and charts.', 'Des feuilles de calcul avec formules et graphiques.'], null, ['Open', 'Ouvrir'], open('sheets')],
    ['a-slides', 'apps', 'slides', ['Stage', 'Scène'], ['Slide decks with themes and animations, then present.', 'Des présentations avec thèmes et animations, puis présente.'], null, ['Open', 'Ouvrir'], open('slides')],
    ['a-forms', 'apps', 'forms', ['Surveys', 'Sondages'], ['Surveys and quizzes, with the results.', 'Des sondages et des quiz, avec les résultats.'], null, ['Open', 'Ouvrir'], open('forms')],
    ['a-drive', 'apps', 'drive', ['Cloud', 'Nuage'], ['All your documents, spreadsheets and presentations.', 'Tous tes documents, feuilles de calcul et présentations.'], null, ['Open', 'Ouvrir'], open('drive')],
    ['a-textedit', 'apps', 'textedit', ['TextEdit', 'TextEdit'], ['Text and code, with find and replace and a Markdown preview.', 'Du texte et du code, avec rechercher-remplacer et un aperçu Markdown.'], null, ['Open', 'Ouvrir'], open('textedit')],
    ['a-preview', 'apps', 'preview', ['Preview', 'Aperçu'], ['Read PDFs and pictures; highlight and write on PDFs.', 'Lis des PDF et des images; surligne et écris sur les PDF.'], null, ['Open', 'Ouvrir'], open('preview')],
    ['a-scanner', 'apps', 'scanner', ['Scanner', 'Numériseur'], ['Scan pages with the camera into a PDF.', 'Numérise des pages avec la caméra en PDF.'], null, ['Open', 'Ouvrir'], open('scanner')],
    ['a-screenshot', 'apps', 'screenshot', ['Screen Recorder', 'Enregistreur d’écran'], ['Record your screen with your voice, or take a picture of it.', 'Enregistre ton écran avec ta voix, ou prends-en une image.'], null, ['Open', 'Ouvrir'], open('screenshot')],
    ['a-voicememos', 'apps', 'voicememos', ['Voice Memos', 'Mémos vocaux'], ['Record, trim, play faster, and read what you said.', 'Enregistre, coupe, écoute plus vite, et lis ce que tu as dit.'], null, ['Open', 'Ouvrir'], open('voicememos')],
    ['a-videos', 'apps', 'videos', ['Videos', 'Vidéos'], ['Watch your own video files.', 'Regarde tes propres fichiers vidéo.'], null, ['Open', 'Ouvrir'], open('videos')],
    ['a-piano', 'apps', 'piano', ['Piano', 'Piano'], ['Play with your keyboard or the mouse, and record it.', 'Joue avec ton clavier ou la souris, et enregistre-le.'], null, ['Open', 'Ouvrir'], open('piano')],
    ['a-contacts', 'apps', 'contacts', ['Contacts', 'Contacts'], ['Numbers, emails and birthdays.', 'Numéros, courriels et anniversaires.'], null, ['Open', 'Ouvrir'], open('contacts')],
    ['a-maps', 'apps', 'maps', ['Maps', 'Plans'], ['Search places, save them and get directions.', 'Cherche des lieux, enregistre-les et obtiens l’itinéraire.'], null, ['Open', 'Ouvrir'], open('maps')],
    ['a-google', 'apps', 'google', ['Google', 'Google'], ['Your Google apps, opened in your browser.', 'Tes apps Google, ouvertes dans ton navigateur.'], null, ['Open', 'Ouvrir'], open('google')],
    ['a-studio', 'apps', 'studio', ['3D Studio', 'Studio 3D'], ['Build a little 3D scene.', 'Construis une petite scène 3D.'], null, ['Open', 'Ouvrir'], open('studio')],
    ['a-terminal', 'apps', 'terminal', ['Terminal', 'Terminal'], ['A real shell, a real Linux with linux, and PitCode with pit run.', 'Un vrai shell, un vrai Linux avec linux, et PitCode avec pit run.'], null, ['Open', 'Ouvrir'], open('terminal')],
    ['a-developer', 'apps', 'code', ['Developer Center', 'Centre des développeurs'], ['Templates, checking a .patapp and the SDK reference.', 'Modèles, vérification d’un .patapp et la référence du SDK.'], null, ['Open', 'Ouvrir'], open('developer')],
    ['a-pitstudio', 'apps', 'pitstudio', ['PatCode', 'PatCode'], ['Make your own apps in PitCode, alone or with Pat.', 'Fais tes propres apps en PitCode, seul ou avec Pat.'], null, ['Open', 'Ouvrir'], open('pitstudio')],
    ['a-timeline', 'apps', 'timeline', ['Timeline', 'Timeline'], ['Everything you did, day by day.', 'Tout ce que tu as fait, jour par jour.'], null, ['Open', 'Ouvrir'], open('timeline')],
    ['a-appstore', 'apps', 'appstore', ['App Store', 'App Store'], ['Every PatOS app: open, pin, hide or show it.', 'Toutes les apps de PatOS : ouvre, épingle, masque ou affiche.'], null, ['Open', 'Ouvrir'], open('appstore')],
    // ---------- system & updates ----------
    ['sysupdate', 'system', 'about', ['Software Update', 'Mise à jour de logiciels'], ['What’s new, and the button to update now instead of waiting.', 'Les nouveautés, et le bouton pour mettre à jour maintenant au lieu d’attendre.'], null, ['Software Update', 'Mise à jour'], settings('update')],
    ['sysbeta', 'system', 'about', ['Beta updates', 'Mises à jour bêta'], ['Try the next version early. Turn it off to stay on finished versions.', 'Essaie la prochaine version d’avance. Éteins-les pour rester sur les versions finies.'], null, ['Software Update', 'Mise à jour'], settings('update')],
    ['sysabout', 'system', 'about', ['About PatOS', 'À propos de PatOS'], ['Which version you run, and this device.', 'La version que tu as, et cet appareil.'], null, ['Open', 'Ouvrir'], open('about')],
    ['sysactivity', 'system', 'activity', ['Activity Monitor', 'Moniteur d’activité'], ['See what uses your computer, and quit what’s stuck.', 'Vois ce qui utilise ton ordinateur, et quitte ce qui est bloqué.'], null, ['Open', 'Ouvrir'], open('activity')],
    ['sysstorage', 'system', 'settings', ['Storage', 'Stockage'], ['How much space PatOS uses, and what takes it.', 'Combien d’espace PatOS utilise, et ce qui le prend.'], null, ['Storage', 'Stockage'], settings('storage')],
    ['syssound', 'system', 'settings', ['Sound', 'Son'], ['Volume and system sounds.', 'Volume et sons du système.'], null, ['Sound', 'Son'], settings('sound')],
    ['syskeys', 'system', 'settings', ['Keyboard', 'Clavier'], ['Your keyboard and shortcuts.', 'Ton clavier et tes raccourcis.'], null, ['Keyboard', 'Clavier'], settings('keyboard')],
    ['sysperm', 'system', 'settings', ['What apps may do', 'Ce que les apps ont le droit de faire'], ['Camera, microphone, location and more, app by app.', 'Caméra, micro, position et plus, app par app.'], null, ['Permissions', 'Permissions'], settings('permissions')],
    ['sysinstall', 'system', 'settings', ['Install PatOS like an app', 'Installe PatOS comme une app'], ['Its own window and icon, and it works offline.', 'Sa propre fenêtre et son icône, et il marche hors ligne.'], null, ['Install & Start Up', 'Installation et démarrage'], settings('startup')],
    ['syspatai', 'system', 'pat', ['Pat Intelligence', 'Pat Intelligence'], ['Pat’s smarter answers, and how they’re handled.', 'Les réponses plus intelligentes de Pat, et comment elles sont traitées.'], null, ['Pat Intelligence', 'Pat Intelligence'], settings('patai')],
    // ---------- from 4.0 (now with the others) ----------
    ['w40', 'yours', 'clock', ['Widgets on your desktop', 'Des widgets sur ton bureau'], ['Right-click the desktop and choose Edit Widgets.', 'Clic droit sur le bureau, puis Modifier les widgets.'], null, ['Edit widgets', 'Modifier les widgets'], () => PatOS.widgets && PatOS.widgets.edit && PatOS.widgets.edit(true)],
    ['studio40', 'yours', 'deskstudio', ['Design your whole desktop in Studio', 'Dessine tout ton bureau dans Studio'], ['Arrange widgets, panels, the Dock and menus, then keep or undo.', 'Place widgets, panneaux, Dock et menus, puis garde ou annule.'], null, ['Open Studio', 'Ouvrir Studio'], open('deskstudio')],
    ['prof40', 'yours', 'settings', ['A profile for each part of your life', 'Un profil pour chaque partie de ta vie'], ['Each profile has its own look, Dock, widgets and windows.', 'Chaque profil a son apparence, son Dock, ses widgets et ses fenêtres.'], null, ['Switch profile', 'Changer de profil'], () => { const b = document.getElementById('mb-profile'); if (b) b.click(); else settings('profiles')(); }],
    ['world40', 'work', 'world', ['Think big in World', 'Voir grand dans Monde'], ['An endless board for notes, files, links and windows.', 'Un tableau sans fin pour notes, fichiers, liens et fenêtres.'], null, ['Open World', 'Ouvrir Monde'], open('world')],
    ['data40', 'work', 'data', ['See what goes together with Data', 'Vois ce qui va ensemble avec Data'], ['Shows what goes together, and why.', 'Montre ce qui va ensemble, et pourquoi.'], null, ['Open Data', 'Ouvrir Data'], open('data')],
    ['gal40', 'work', 'photos', ['Galleries you can present', 'Des galeries à présenter'], ['In Photos: pictures, notes and links, laid out and presented.', 'Dans Photos : images, notes et liens, mis en page et présentés.'], null, ['Open Photos', 'Ouvrir Photos'], open('photos')],
    ['search40', 'basics', 'finder', ['Search inside everything', 'Chercher dans tout'], ['Spotlight finds the words inside your files and notes.', 'Spotlight trouve les mots dans tes fichiers et notes.'], 'Ctrl+Space', ['Search', 'Chercher'], () => PatOS.spotlight.show()],
    ['ai40', 'work', 'pat', ['Ask Pat for more', 'Demande plus à Pat'], ['Try “prepare my desktop for school tomorrow”.', 'Essaie « prépare mon bureau pour l’école demain ».'], null, ['Ask Pat', 'Demander à Pat'], open('pat')],
    ['live40', 'together', 'livespace', ['Work together live', 'Travaillez ensemble en direct'], ['Boards, notes, tasks and calls in a Shared Space.', 'Tableaux, notes, tâches et appels dans un espace partagé.'], null, ['Open Live', 'Ouvrir Live'], open('livespace')],
    ['commons40', 'together', 'commons', ['Join a community', 'Rejoins une communauté'], ['Communities with posts, events and challenges.', 'Des communautés avec publications, événements et défis.'], null, ['Open Commons', 'Ouvrir Commons'], open('commons')],
    // ---------- essentials ----------
    ['dock', 'basics', 'finder', ['The Dock', 'Le Dock'], ['Click to open. Hold and drag to move. Drag out to remove.', 'Clique pour ouvrir. Maintiens et glisse pour déplacer. Glisse dehors pour retirer.'], null, ['Dock settings', 'Réglages du Dock'], settings('dock')],
    ['launchpad', 'basics', 'launchpad', ['Every app in Launchpad', 'Toutes les apps dans Launchpad'], ['All your apps. Type to find one.', 'Toutes tes apps. Tape pour en trouver une.'], 'Alt+L', ['Open Launchpad', 'Ouvrir Launchpad'], () => PatOS.launchpad.show()],
    ['spotlight', 'basics', 'finder', ['Find anything with Spotlight', 'Trouve tout avec Spotlight'], ['Apps, files, settings, math and conversions.', 'Apps, fichiers, réglages, calculs et conversions.'], 'Ctrl+Space', ['Open Spotlight', 'Ouvrir Spotlight'], () => PatOS.spotlight.show()],
    ['pat', 'basics', 'pat', ['Pat does things for you', 'Pat fait des choses pour toi'], ['Ask in your own words: timers, reminders, files, settings.', 'Demande avec tes mots : minuteries, rappels, fichiers, réglages.'], null, ['Ask Pat', 'Demander à Pat'], open('pat')],
    ['cc', 'basics', 'settings', ['Control Center', 'Centre de contrôle'], ['Wi-Fi, dark mode, volume and more.', 'Wi-Fi, mode sombre, volume et plus.'], null, ['Open Control Center', 'Ouvrir le Centre de contrôle'], () => { const b = document.getElementById('mb-cc'); if (b) b.click(); }],
    ['notifs', 'basics', 'settings', ['Notifications', 'Notifications'], ['Click the time in the menu bar.', 'Clique l’heure dans la barre des menus.'], null, ['Notification settings', 'Réglages des notifications'], settings('notifications')],
    ['piles', 'basics', 'finder', ['Your files in Piles', 'Tes fichiers dans Piles'], ['Your documents, downloads and pictures.', 'Tes documents, téléchargements et images.'], null, ['Open Piles', 'Ouvrir Piles'], open('finder')],
    ['command', 'basics', 'settings', ['Command Center', 'Centre de commande'], ['Copies, downloads and backups in one place.', 'Copies, téléchargements et sauvegardes au même endroit.'], 'Alt+K', ['Open it', 'L’ouvrir'], () => PatOS.command && PatOS.command.open()],
    ['undo', 'basics', 'finder', ['Nothing is lost in the Trash', 'Rien n’est perdu dans la Corbeille'], ['Deleted files can be put back from the Trash.', 'Les fichiers supprimés peuvent être remis depuis la Corbeille.'], null, ['Open the Trash', 'Ouvrir la Corbeille'], open('finder', { path: '/.Trash' })],
    // ---------- windows & desktop ----------
    ['snap', 'windows', 'settings', ['Snap windows side by side', 'Mets des fenêtres côte à côte'], ['Drag a window to an edge to fill half the screen.', 'Glisse une fenêtre vers un bord pour remplir la moitié de l’écran.']],
    ['tile', 'windows', 'settings', ['Tile all your windows', 'Range toutes tes fenêtres'], ['Puts every window side by side.', 'Place toutes les fenêtres côte à côte.'], 'Ctrl+Alt+T', ['Tile them now', 'Les ranger maintenant'], () => PatOS.wmPro && PatOS.wmPro.tileAll()],
    ['mission', 'windows', 'settings', ['See every window', 'Vois toutes les fenêtres'], ['See all your windows at once.', 'Vois toutes tes fenêtres d’un coup.'], 'Alt+Up', ['Show them', 'Les montrer'], () => PatOS.mission && PatOS.mission.toggle()],
    ['tabs', 'windows', 'notes', ['Windows as tabs', 'Des fenêtres en onglets'], ['Drag a window onto another of the same app to make tabs.', 'Glisse une fenêtre sur une autre de la même app pour faire des onglets.']],
    ['fullscreen', 'windows', 'settings', ['Full screen', 'Plein écran'], ['The green button. Point at the top to see the menu bar.', 'Le bouton vert. Pointe en haut pour voir la barre des menus.']],
    ['desktop', 'windows', 'finder', ['Your desktop', 'Ton bureau'], ['Right-click for folders, wallpaper and widgets.', 'Clic droit pour les dossiers, le fond d’écran et les widgets.']],
    // ---------- get things done ----------
    ['notes', 'work', 'notes', ['Notes', 'Notes'], ['Folders, #tags, pinned notes, checklists, drawings and tables. Spotlight finds any word in them.', 'Dossiers, #étiquettes, notes épinglées, listes à cocher, dessins et tableaux. Spotlight trouve n’importe quel mot dedans.'], null, ['Open Notes', 'Ouvrir Notes'], open('notes')],
    ['notesdel', 'work', 'notes', ['Deleted notes wait 30 days', 'Les notes supprimées attendent 30 jours'], ['Find them in Recently Deleted and put them back.', 'Retrouve-les dans Supprimés récemment et remets-les.'], null, ['Open Notes', 'Ouvrir Notes'], open('notes')],
    ['notesexp', 'work', 'notes', ['Turn a note into a document', 'Fais d’une note un document'], ['Open it in Write, export it to Word, or print it as a PDF.', 'Ouvre-la dans Écrire, exporte-la en Word ou imprime-la en PDF.'], null, ['Open Notes', 'Ouvrir Notes'], open('notes')],
    ['calendar', 'work', 'calendar', ['Calendar and Reminders', 'Calendrier et Rappels'], ['Or tell Pat: “remind me to call mom tomorrow at 5”.', 'Ou dis à Pat : « rappelle-moi d’appeler maman demain à 17 h ».'], null, ['Open Calendar', 'Ouvrir Calendrier'], open('calendar')],
    ['shortcuts', 'work', 'shortcuts', ['Shortcuts do several things at once', 'Les raccourcis font plusieurs choses d’un coup'], ['Do several things with one click.', 'Fais plusieurs choses d’un clic.'], null, ['Open Shortcuts', 'Ouvrir Raccourcis'], open('shortcuts')],
    ['clipboard', 'work', 'timeline', ['Everything you copied', 'Tout ce que tu as copié'], ['Paste something you copied earlier.', 'Colle quelque chose copié plus tôt.'], 'Alt+V', ['Show it', 'L’afficher'], () => PatOS.timeline && PatOS.timeline.clipPanel()],
    ['capture', 'work', 'capture', ['Capture a thought in a second', 'Note une idée en une seconde'], ['Type a thought and press Enter.', 'Tape une idée et appuie sur Entrée.'], 'Alt+C', ['Capture now', 'Capturer maintenant'], press('KeyC')],
    ['timeline', 'work', 'timeline', ['Go back in time with Timeline', 'Remonte le temps avec Timeline'], ['Reopen what you were doing.', 'Rouvre ce que tu faisais.'], null, ['Open Timeline', 'Ouvrir Timeline'], open('timeline')],
    ['office', 'work', 'docs', ['Documents, sheets and slides', 'Documents, feuilles et présentations'], ['Open and save Word, Excel and PowerPoint files.', 'Ouvre et enregistre des fichiers Word, Excel et PowerPoint.'], null, ['Open Docs', 'Ouvrir Docs'], open('docs')],
    ['focus', 'work', 'focus', ['Focus', 'Concentration'], ['Quiet notifications while you work.', 'Fais taire les notifications pendant que tu travailles.'], null, ['Open Focus', 'Ouvrir Concentration'], open('focus')],
    // ---------- make it yours ----------
    ['wallpaper', 'yours', 'settings', ['Change the wallpaper', 'Change le fond d’écran'], ['PatOS Signature, live 3D, pictures, or your own photo. Right-click the desktop to get there fast.', 'PatOS Signature, 3D animé, images ou ta propre photo. Clic droit sur le bureau pour y aller vite.'], null, ['Choose a wallpaper', 'Choisir un fond d’écran'], settings('wallpaper')],
    ['wplumen', 'yours', 'settings', ['A wallpaper that follows your day', 'Un fond qui suit ta journée'], ['Lumen goes from dawn to day, dusk and night by itself. Pick one moment to keep it still.', 'Lumen passe de l’aube au jour, au crépuscule et à la nuit tout seul. Choisis un moment pour le garder fixe.'], null, ['Choose Lumen', 'Choisir Lumen'], settings('wallpaper')],
    ['wp3d', 'yours', 'settings', ['Live 3D wallpapers', 'Des fonds 3D animés'], ['They move gently behind your windows. On a slow computer, turn off Animate 3D wallpaper.', 'Ils bougent doucement derrière tes fenêtres. Sur un ordinateur lent, éteins Animer le fond d’écran 3D.'], null, ['Live 3D wallpapers', 'Fonds 3D animés'], settings('wallpaper')],
    ['wpown', 'yours', 'photos', ['Your own photo as the wallpaper', 'Ta propre photo en fond d’écran'], ['Settings › Wallpaper › Choose a Photo.', 'Réglages › Fond d’écran › Choisir une photo.'], null, ['Choose a photo', 'Choisir une photo'], settings('wallpaper')],
    ['wpglass', 'yours', 'settings', ['Glass that suits your wallpaper', 'Du verre qui va avec ton fond'], ['Transparent, or tinted for more contrast on a busy picture.', 'Transparent, ou teinté pour plus de contraste sur une image chargée.'], null, ['Glass style', 'Style du verre'], settings('wallpaper')],
    ['appearance', 'yours', 'settings', ['Light, dark and your color', 'Clair, sombre et ta couleur'], ['Light or dark, and your color.', 'Clair ou sombre, et ta couleur.'], null, ['Appearance', 'Apparence'], settings('appearance')],
    ['dockyours', 'yours', 'settings', ['Your Dock, your way', 'Ton Dock, à ta façon'], ['Size, magnification and hiding.', 'Taille, agrandissement et masquage.'], null, ['Dock settings', 'Réglages du Dock'], settings('dock')],
    ['speed', 'yours', 'settings', ['Faster on a slow computer', 'Plus rapide sur un ordinateur lent'], ['Settings › Display has a lighter look.', 'Réglages › Affichage propose une apparence plus légère.'], null, ['Display settings', 'Réglages d’affichage'], settings('display')],
    ['access', 'yours', 'settings', ['Accessibility', 'Accessibilité'], ['Bigger text, fewer animations, less transparency.', 'Texte plus grand, moins d’animations, moins de transparence.'], null, ['Accessibility', 'Accessibilité'], settings('accessibility')],
    ['apps', 'yours', 'appstore', ['Get more apps', 'Obtiens plus d’apps'], ['Apps and games, with permissions you control.', 'Apps et jeux, avec des permissions que tu contrôles.'], null, ['Open the App Store', 'Ouvrir l’App Store'], open('appstore')],
    // ---------- together ----------
    ['account', 'together', 'settings', ['Your PatOS account', 'Ton compte PatOS'], ['Your files and settings on every device.', 'Tes fichiers et réglages sur tous tes appareils.'], null, ['Sync settings', 'Réglages de synchro'], settings('sync')],
    ['spaces', 'together', 'spaces', ['Share files in a Space', 'Partage des fichiers dans un espace'], ['Share files with people you invite.', 'Partage des fichiers avec les gens que tu invites.'], null, ['Open Shared Spaces', 'Ouvrir Espaces partagés'], open('spaces')],
    ['handoff', 'together', 'settings', ['Continue on another device', 'Continue sur un autre appareil'], ['Start on one device, pick up on another.', 'Commence sur un appareil, continue sur un autre.']],
    // ---------- privacy & safety ----------
    ['backup', 'privacy', 'settings', ['Back up everything', 'Sauvegarde tout'], ['Save a backup of everything, restore it any time.', 'Sauvegarde tout, restaure quand tu veux.'], null, ['Open Command Center', 'Ouvrir le Centre de commande'], () => PatOS.command && PatOS.command.open()],
    ['passwords', 'privacy', 'passwords', ['Keep passwords safe', 'Garde tes mots de passe en sécurité'], ['Logins locked with a master password.', 'Des identifiants verrouillés par un mot de passe principal.'], null, ['Open Passwords', 'Ouvrir Mots de passe'], open('passwords')],
    ['privacy', 'privacy', 'settings', ['You decide what is kept', 'Tu décides ce qui est gardé'], ['Choose what PatOS remembers.', 'Choisis ce dont PatOS se souvient.'], null, ['Privacy settings', 'Réglages de confidentialité'], settings('privacy')],
    ['lock', 'privacy', 'settings', ['Lock your screen', 'Verrouille ton écran'], ['Lock from Spotlight or Control Center.', 'Verrouille depuis Spotlight ou le Centre de contrôle.']]
  ];
  // every shortcut that really works (each is a tip of its own in Keyboard shortcuts)
  const KEYS = [
    ['Ctrl+Space', ['Spotlight search', 'Recherche Spotlight'], () => PatOS.spotlight.show()], ['Alt+L', ['Launchpad', 'Launchpad'], () => PatOS.launchpad.show()],
    ['Alt+Up', ['Mission Control', 'Mission Control'], () => PatOS.mission && PatOS.mission.toggle()], ['Alt+K', ['Command Center', 'Centre de commande'], () => PatOS.command && PatOS.command.open()],
    ['Alt+A', ['Activity Overview in the Pill', 'Aperçu des activités dans la Pill'], () => PatOS.pill && PatOS.pill.expand()], ['Alt+V', ['Clipboard history', 'Historique du presse-papiers'], () => PatOS.timeline && PatOS.timeline.clipPanel()],
    ['Alt+C', ['Quick Capture', 'Capture rapide'], press('KeyC')], ['Ctrl+Alt+T', ['Tile all windows', 'Ranger toutes les fenêtres'], () => PatOS.wmPro && PatOS.wmPro.tileAll()],
    ['Alt+W', ['Close the window', 'Fermer la fenêtre'], null], ['Alt+M', ['Minimize the window', 'Réduire la fenêtre'], null]
  ];
  KEYS.forEach(([k, label, run]) => TIPS.push(['key:' + k, 'keys', 'settings', label, ['Press ' + k + '.', 'Appuie sur ' + k + '.'], k, run ? ['Try it', 'Essayer'] : null, run]));
  const tipOf = (t) => ({ id: t[0], col: t[1], icon: t[2], title: t[3], text: t[4], keys: t[5] || '', tryLabel: t[6] || null, run: t[7] || null });
  const ALL = TIPS.map(tipOf);
  PatOS.tips = { all: () => ALL.map((t) => ({ id: t.id, col: t.col, icon: t.icon, title: L(t.title), keys: t.keys, canTry: !!t.run })), collections: () => Object.keys(C) };

  PatOS.registerApp({
    id: 'tips', name: 'Tips', icon: 'tips', width: 980, height: 660, minWidth: 380, minHeight: 360, category: 'Apps', keywords: 'tips help how to learn guide astuces aide apprendre conseils',
    about: 'How to use PatOS: the essentials, the rest, and every shortcut.',
    launch(win, args) {
      const seen = new Set(PatOS.store.get('tipsSeen', []) || []);
      const markSeen = (id) => { if (!seen.has(id)) { seen.add(id); PatOS.store.set('tipsSeen', [...seen]); } };
      let col = args.col && C[args.col] ? args.col : 'new', q = '';
      const side = h('nav', { class: 'tp-side ui-side', 'aria-label': T('Tips') }), main = h('div', { class: 'tp-main' });
      win.body.appendChild(h('div', { class: 'tips-app' }, side, main)); // (not "tp": that is the Terminal's purple text)
      const unread = (c) => ALL.filter((t) => t.col === c && !seen.has(t.id)).length;
      function drawSide() {
        side.innerHTML = '';
        const search = PatOS.ui.search({ placeholder: 'Search tips', value: q, onInput: (v) => { q = v; drawMain(); } });
        side.appendChild(search);
        [['new', 'basics', 'windows'], ['msg', 'games', 'yours'], ['work', 'apps', 'together', 'privacy', 'system'], ['keys']].forEach((grp, gi) => {
          side.appendChild(h('h4', { class: 'ui-sh' }, L([['Start here', 'Pour commencer'], ['Most used', 'Les plus utilisés'], ['Go further', 'Aller plus loin'], ['Shortcuts', 'Raccourcis']][gi])));
          grp.forEach((c) => { const n = unread(c); side.appendChild(h('button', { class: 'tp-si' + (col === c && !q ? ' on' : ''), 'aria-current': col === c && !q ? 'page' : null, 'data-col': c, onclick: () => { col = c; q = ''; draw(); } }, h('span', { html: PatOS.sym(C[c][2]), 'aria-hidden': 'true' }), h('span', { class: 'tp-sl' }, L([C[c][0], C[c][1]])), n ? h('small', { title: L(['Not seen yet', 'Pas encore vus']) }, String(n)) : null)); });
        });
      }
      const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      function card(t, big) {
        const isNew = !seen.has(t.id);
        const el = h('article', { class: 'tp-card' + (big ? ' big' : '') + (isNew ? ' unseen' : ''), 'data-id': t.id },
          h('div', { class: 'tp-ic', html: t.col === 'keys' ? PatOS.sym('grid') : PatOS.iconHTML(t.icon), 'aria-hidden': 'true' }),
          h('div', { class: 'tp-body' }, h('h3', {}, L(t.title)), h('p', {}, L(t.text)),
            h('div', { class: 'tp-foot' }, t.keys ? PatOS.ui.kbd(t.keys) : null, h('span', { class: 'tp-grow' }),
              t.run ? h('button', { class: 'btn' + (big ? ' primary' : ''), onclick: () => { markSeen(t.id); try { t.run(); } catch (e) {} drawSide(); el.classList.remove('unseen'); } }, L(t.tryLabel || ['Try it', 'Essayer'])) : null)));
        return el;
      }
      function drawMain() {
        main.innerHTML = '';
        if (q.trim()) {
          const w = fold(q.trim()); const l = ALL.filter((t) => fold(L(t.title) + ' ' + L(t.text) + ' ' + t.keys).includes(w));
          main.append(h('header', { class: 'tp-head' }, h('h1', {}, L(['Search', 'Recherche'])), h('p', {}, l.length + ' ' + L(l.length === 1 ? ['tip', 'astuce'] : ['tips', 'astuces']))));
          if (!l.length) main.appendChild(PatOS.ui.empty({ title: 'Nothing matches.', text: '' }));
          else main.appendChild(h('div', { class: 'tp-grid' }, ...l.map((t) => card(t))));
          return;
        }
        const list = ALL.filter((t) => t.col === col);
        main.append(h('header', { class: 'tp-head' }, h('span', { class: 'tp-hic', html: PatOS.sym(C[col][2]), 'aria-hidden': 'true' }), h('div', {}, h('h1', {}, L([C[col][0], C[col][1]])), h('p', {}, list.length + ' ' + L(['tips', 'astuces']) + (unread(col) ? ' · ' + unread(col) + ' ' + L(['not seen yet', 'pas encore vues']) : '')))));
        if (col === 'keys') { main.appendChild(PatOS.ui.group(list.map((t) => PatOS.ui.row({ label: L(t.title), control: h('span', { class: 'tp-krow' }, PatOS.ui.kbd(t.keys), t.run ? h('button', { class: 'btn', onclick: () => { markSeen(t.id); t.run(); } }, L(['Try it', 'Essayer'])) : null) })))); list.forEach((t) => markSeen(t.id)); drawSide(); return; }
        const [first, ...rest] = list;
        main.appendChild(card(first, true));
        main.appendChild(h('div', { class: 'tp-grid' }, ...rest.map((t) => card(t))));
        // seen once they have been on screen for a moment
        clearTimeout(win._tpSeen); win._tpSeen = setTimeout(() => { list.forEach((t) => markSeen(t.id)); drawSide(); }, 2500);
      }
      function draw() { drawSide(); drawMain(); main.scrollTop = 0; }
      win._tips = { open: (c) => { col = c; q = ''; draw(); }, search: (s) => { q = s; drawMain(); }, seen: () => [...seen] };
      draw();
    },
    onArgs(win, args) { if (args && args.col && win._tips) win._tips.open(args.col); }
  });

})();
