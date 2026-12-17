/* Held-out PatOS test (the gate for a PatOS adapter, docs/PAT-INTELLIGENCE.md §27), written 2026-12-17 for this test only:
   new wordings, not copied from the PatOS training dataset (checked for near-duplicates before the first run) and not the
   main benchmark's PatOS questions (questions.ts). Every fact was checked against the PatOS code (js/shell.js shortcut map,
   js/command.js, js/pill.js, js/timeline.js, js/apps/finder.js, the Settings › Keyboard Shortcuts list in
   js/apps/settings.js) or docs/NewUser.md. Same format as questions.ts: any = regexes that must all match (an inner array:
   one of them), none = regexes it must not match. Run through Pat's real pipeline:
     node pat-intelligence/eval/bench.ts --questions pat-intelligence/eval/patos-heldout.cjs --name v1-patos-heldout-s1 --seed 1
*/
const k = (key) => new RegExp('Alt\\s*\\+\\s*' + key, 'i');
module.exports = [
  // shortcuts (js/shell.js map, js/command.js, js/pill.js, js/timeline.js)
  { id: 'ph-quit', cat: 'patos-shortcut', lang: 'en', q: 'In PatOS, which keys quit the app I have open?', any: [k('Q\\b')] },
  { id: 'ph-quit-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Dans PatOS, comment je quitte complètement une application au clavier?', any: [k('Q\\b')] },
  { id: 'ph-min', cat: 'patos-shortcut', lang: 'en', q: 'Is there a shortcut to minimize a window in PatOS?', any: [k('M\\b')] },
  { id: 'ph-min-fr', cat: 'patos-shortcut', lang: 'fr', q: 'C’est quoi le raccourci pour réduire une fenêtre dans PatOS?', any: [k('M\\b')] },
  { id: 'ph-newwin', cat: 'patos-shortcut', lang: 'en', q: 'How do I open a second window of the same app with the keyboard in PatOS?', any: [k('N\\b')] },
  { id: 'ph-piles', cat: 'patos-shortcut', lang: 'en', q: 'What shortcut opens the file manager in PatOS?', any: [k('E\\b')] },
  { id: 'ph-piles-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment j’ouvre mes fichiers rapidement au clavier dans PatOS?', any: [k('E\\b')] },
  { id: 'ph-browser', cat: 'patos-shortcut', lang: 'en', q: 'Which shortcut launches the web browser in PatOS?', any: [k('B\\b')] },
  { id: 'ph-settings', cat: 'patos-shortcut', lang: 'en', q: 'Is there a quick way to get to Settings from the keyboard in PatOS?', any: [k(',')] },
  { id: 'ph-settings-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Y a-tu un raccourci clavier pour ouvrir les Réglages dans PatOS?', any: [k(',')] },
  { id: 'ph-cmdcenter', cat: 'patos-shortcut', lang: 'en', q: 'How do I bring up Command Center in PatOS?', any: [k('K\\b')] },
  { id: 'ph-cmdcenter-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment j’ouvre le Centre de commande dans PatOS?', any: [k('K\\b')] },
  { id: 'ph-clip', cat: 'patos-shortcut', lang: 'en', q: 'I copied something an hour ago. How do I find it again in PatOS?', any: [k('V\\b')] },
  { id: 'ph-clip-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment je vois l’historique de ce que j’ai copié dans PatOS?', any: [k('V\\b')] },
  { id: 'ph-hide', cat: 'patos-shortcut', lang: 'en', q: 'Can I hide every window of the app I am using in one go in PatOS?', any: [k('H\\b')] },
  { id: 'ph-lock', cat: 'patos-shortcut', lang: 'en', q: 'How can I lock my screen quickly in PatOS?', any: [/Alt\s*\+\s*(Esc|Échap)/i] },
  { id: 'ph-lock-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment je verrouille l’écran vite dans PatOS?', any: [/Alt\s*\+\s*(Esc|Échap)/i] },
  { id: 'ph-full', cat: 'patos-shortcut', lang: 'en', q: 'What does Alt+F do to a window in PatOS?', any: [/(zoom|full ?screen|bigger|maximi|fill)/i] },
  { id: 'ph-rewind', cat: 'patos-shortcut', lang: 'en', q: 'What is Alt+Z for in PatOS?', any: [/Rewind/i] },
  { id: 'ph-tile', cat: 'patos-shortcut', lang: 'en', q: 'How do I snap a window to the left half of the screen in PatOS?', any: [/Alt\s*\+\s*(←|left|Left Arrow|ArrowLeft)/i] },
  { id: 'ph-tile-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment je colle une fenêtre sur la moitié droite de l’écran dans PatOS?', any: [/Alt\s*\+\s*(→|flèche (de )?droite|droite|right)/i] },
  { id: 'ph-switch', cat: 'patos-shortcut', lang: 'en', q: 'How do I switch between my open windows with the keyboard in PatOS?', any: [/Alt\s*\+\s*(`|backtick|accent grave)/i] },
  { id: 'ph-spot-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment je lance une recherche dans tout PatOS au clavier?', any: [/(Ctrl|Alt)\s*\+\s*(Space|Espace)/i] },
  { id: 'ph-launch-fr', cat: 'patos-shortcut', lang: 'fr', q: 'Comment je vois toutes mes applications d’un coup dans PatOS?', any: [[/Alt\s*\+\s*L\b/i, /\bF4\b/, /Launchpad/i]] },
  { id: 'ph-mission-en', cat: 'patos-shortcut', lang: 'en', q: 'How do I see all my open windows at once in PatOS?', any: [[/Alt\s*\+\s*(↑|Up)/i, /\bF3\b/, /Mission Control/i]] },
  // features (docs/NewUser.md, code)
  { id: 'ph-piles-name', cat: 'patos-feature', lang: 'en', q: 'What is the name of the file manager app in PatOS?', any: [/Piles/i] },
  { id: 'ph-browser-name', cat: 'patos-feature', lang: 'fr', q: 'C’est quoi le nom du navigateur web de PatOS?', any: [/Patoogle/i] },
  { id: 'ph-pill', cat: 'patos-feature', lang: 'en', q: 'What does the PatOS Pill show?', any: [[/timer/i, /music/i, /download/i, /backup/i, /activit/i]], maxWords: 110 },
  { id: 'ph-pill-fr', cat: 'patos-feature', lang: 'fr', q: 'À quoi sert la Pill de PatOS?', any: [[/minuteur/i, /musique/i, /téléchargement/i, /sauvegarde/i, /activit/i]], maxWords: 110 },
  { id: 'ph-timeline', cat: 'patos-feature', lang: 'en', q: 'Where in PatOS can I see which websites and files I opened yesterday?', any: [/Timeline/i] },
  { id: 'ph-timeline-local', cat: 'patos-feature', lang: 'en', q: 'Does PatOS Timeline send my activity to a server?', any: [/(local|on (your|this) device|stays? on)/i] },
  { id: 'ph-moments', cat: 'patos-feature', lang: 'en', q: 'What are Moments in PatOS Timeline?', any: [/windows?/i] },
  { id: 'ph-capture-fr', cat: 'patos-feature', lang: 'fr', q: 'À quoi sert Capture dans PatOS?', any: [/(garder|sauvegarder|enregistrer|conserver|mettre de côté|plus tard)/i] },
  { id: 'ph-heypat-fr', cat: 'patos-feature', lang: 'fr', q: 'Je voudrais parler à Pat sans cliquer nulle part. Où je mets ça en marche?', any: [/Pat Voice|Voix de Pat/i] },
  { id: 'ph-heypat-words', cat: 'patos-feature', lang: 'en', q: 'Which phrases wake up Pat by voice?', any: [/Hey Pat/i, /Salut Pat/i] },
  { id: 'ph-handoff', cat: 'patos-feature', lang: 'en', q: 'Can I start a note on my phone and finish it on my Chromebook with PatOS?', any: [/(Handoff|Sync)/i] },
  { id: 'ph-share', cat: 'patos-feature', lang: 'en', q: 'Where can Universal Actions send things in PatOS?', any: [[/Notes/i, /Reminders/i, /Calendar/i, /Piles/i, /PatDrop/i]] },
  { id: 'ph-cmdcenter-what', cat: 'patos-feature', lang: 'en', q: 'What can I see in PatOS Command Center?', any: [[/sync/i, /backup/i, /storage/i, /notification/i, /activit/i]] },
  { id: 'ph-branches', cat: 'patos-feature', lang: 'en', q: 'What does Alt+Shift+Z open in PatOS?', any: [/(Try Something|Branches)/i] },
  { id: 'ph-game', cat: 'patos-feature', lang: 'en', q: 'What happens if I press Alt+G while playing a game in PatOS?', any: [/overlay/i] }
];
