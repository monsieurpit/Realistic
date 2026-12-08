/* PatOS languages: English and French.
   PatOS follows the device language (French if the device is in French, otherwise English),
   or the choice in Settings › General › Language. Interface text is translated as it
   appears on screen; your own content (notes, documents, file names, chats) is left alone. */
(function () {
  'use strict';
  const PatOS = window.PatOS;
  const pref = PatOS.settings.language;
  const devLang = ((navigator.languages && navigator.languages[0]) || navigator.language || 'en').toLowerCase();
  PatOS.deviceLang = devLang.startsWith('fr') ? 'fr' : 'en';
  PatOS.lang = pref === 'en' || pref === 'fr' ? pref : PatOS.deviceLang;
  PatOS.locale = PatOS.lang === 'fr' ? (devLang.startsWith('fr') ? devLang : 'fr-CA') : (devLang.startsWith('fr') ? 'en-CA' : undefined);
  document.documentElement.lang = PatOS.lang;

  // dates and numbers follow the PatOS language
  {
    ['toLocaleDateString', 'toLocaleTimeString', 'toLocaleString'].forEach((fn) => {
      const orig = Date.prototype[fn];
      Date.prototype[fn] = function (loc, opts) { return orig.call(this, loc === undefined ? PatOS.locale : loc, opts); };
    });
    const nOrig = Number.prototype.toLocaleString;
    Number.prototype.toLocaleString = function (loc, opts) { return nOrig.call(this, loc === undefined ? PatOS.locale : loc, opts); };
  }

  // the French words live in js/i18n-fr.js (PatOS.frStrings), loaded only when they're needed (4.4)
  let FR = null;
  function loadFR() {
    if (FR) return FR;
    if (!PatOS.frStrings) {
      try { const x = new XMLHttpRequest(); x.open('GET', 'js/i18n-fr.js', false); x.send(); if (x.status === 200 || (x.status === 0 && x.responseText)) { const sc = document.createElement('script'); sc.text = x.responseText + '\n//# sourceURL=js/i18n-fr.js'; document.head.appendChild(sc); sc.remove(); } } catch (e) {}
    }
    FR = PatOS.frStrings || {}; return FR;
  }
  if (PatOS.lang === 'fr') loadFR();
  const PATTERNS = [
    [/^About (.+)$/, (m) => 'À propos de ' + t(m[1])], [/^Hide (.+)$/, (m) => 'Masquer ' + t(m[1])], [/^Quit (.+)$/, (m) => 'Quitter ' + t(m[1])], [/^Log Out (.+)…$/, (m) => 'Fermer la session de ' + m[1] + '…'],
    [/^(\d+) items?( · (.+) used)?$/, (m) => m[1] + ' élément' + (+m[1] > 1 ? 's' : '') + (m[3] ? ' · ' + m[3] + ' utilisés' : '')],
    [/^(.+) of ~5 MB used$/, (m) => m[1] + ' sur ~5 Mo utilisés'], [/^(.+) of about 5 MB used$/, (m) => m[1] + ' sur environ 5 Mo utilisés'], [/^(.+) used of about 5 MB browser storage$/, (m) => m[1] + ' utilisés sur environ 5 Mo de stockage'],
    [/^(\d+) words · (\d+) characters(.*)$/, (m) => m[1] + ' mots · ' + m[2] + ' caractères' + m[3].replace(' min read', ' min de lecture')],
    [/^Welcome to PatOS, (.+)!$/, (m) => 'Bienvenue dans PatOS, ' + m[1] + '!'],
    [/^Double-click “Welcome to PatOS” on the desktop for tips\. Press Ctrl\+Space to search\.$/, () => 'Double-cliquez sur « Welcome to PatOS » sur le bureau pour des astuces. Ctrl+Espace pour rechercher.'],
    [/^Press Ctrl\+Space to search, Alt\+L for Launchpad\.$/, () => 'Ctrl+Espace pour rechercher, Alt+L pour le Launchpad.'],
    [/^(\d+) cards( · best (\d+)%)?$/, (m) => m[1] + ' cartes' + (m[2] ? ' · record ' + m[3] + ' %' : '')], [/^(\d+) of (\d+) correct$/, (m) => m[1] + ' sur ' + m[2] + ' bonnes réponses'],
    [/^(\d+) responses?$/, (m) => m[1] + ' réponse' + (+m[1] > 1 ? 's' : '')], [/^(\d+) questions$/, (m) => m[1] + ' questions'], [/^You scored (.+)$/, (m) => 'Votre note : ' + m[1]], [/^Average score: (.+)$/, (m) => 'Note moyenne : ' + m[1]],
    [/^Search Google for (.+)$/, (m) => 'Rechercher ' + m[1] + ' sur Google'], [/^Search the web for ([^“].*)$/, (m) => 'Rechercher ' + m[1] + ' sur le Web'], [/^Available \(three\.js r(\d+)\)$/, (m) => 'Disponible (three.js r' + m[1] + ')'], [/^(.+) can’t be shown inside PatOS$/, (m) => m[1] + ' ne peut pas s’afficher dans PatOS'], [/^New best: (\d+) WPM$/, (m) => 'Nouveau record : ' + m[1] + ' MPM'], [/^Search the web for “(.+)”$/, (m) => 'Rechercher « ' + m[1] + ' » sur le Web'],
    [/^Octave (\d+)$/, (m) => 'Octave ' + m[1]], [/^(\d+) left$/, (m) => m[1] + ' restant' + (+m[1] > 1 ? 's' : '')], [/^Lap (\d+)$/, (m) => 'Tour ' + m[1]],
    [/^(Document|Spreadsheet|Presentation|Form) · (.+)$/, (m) => t(m[1]) + ' · ' + m[2]], [/^([\d.,KMB]+) views( · (.+))?$/, (m) => m[1] + ' vues' + (m[3] ? ' · ' + ago(m[3]) : '')], [/^(\d+ \w+s? ago)$/, (m) => ago(m[1])],
    [/^Sum: (.+?)   Average: (.+?)   Count: (.+)$/, (m) => 'Somme : ' + m[1] + '   Moyenne : ' + m[2] + '   Nombre : ' + m[3]], [/^(\d+) filled$/, (m) => m[1] + ' remplies'],
    [/^\+(\d+) more$/, (m) => '+' + m[1] + ' autres'], [/^([+-]\d+) hrs$/, (m) => m[1] + ' h'], [/^H:(.+)  L:(.+)$/, (m) => 'Max. ' + m[1] + '  Min. ' + m[2]],
    [/^New event on (.+)$/, (m) => 'Nouvel événement le ' + m[1]], [/^Rename “(.+)”$/, (m) => 'Renommer « ' + m[1] + ' »'], [/^Delete “(.+)”\?$/, (m) => 'Supprimer « ' + m[1] + ' »?'],
    [/^(.+) — Edited$/, (m) => m[1] + ' — Modifié'], [/^Battery (\d+)%( \(charging\))?$/, (m) => 'Batterie ' + m[1] + ' %' + (m[2] ? ' (en charge)' : '')],
    [/^Connected · (.+)$/, (m) => 'Connecté · ' + m[1]], [/^Version (.+)$/, (m) => 'Version ' + m[1]], [/^(\d+) installed$/, (m) => m[1] + ' installées'], [/^(.+) used$/, (m) => m[1] + ' utilisés'],
    [/^(\d+) words$/, (m) => m[1] + ' mots']
  ];
  function ago(s) {
    const m = /^(\d+) (\w+?)s? ago$/.exec(s); if (!m) return s === 'just now' ? 'à l’instant' : s;
    const u = { year: 'an', month: 'mois', week: 'semaine', day: 'jour', hour: 'heure', minute: 'minute' }[m[2]] || m[2];
    return 'il y a ' + m[1] + ' ' + u + (+m[1] > 1 && u !== 'mois' ? 's' : '');
  }
  /* "Chromebook" is only true on a Chromebook: on a Windows laptop (EliteBook...), a Mac or a phone the same sentences say "computer" */
  const onChromeOS = /CrOS/.test(navigator.userAgent);
  const NOT_CB_EN = [[/computer or Chromebook/g, 'computer'], [/\bThis Chromebook/g, 'This Computer'], [/\bChromebooks\b/g, 'computers'], [/\bChromebook\b/g, 'computer']];
  const NOT_CB_FR = [[/ordinateur ou un Chromebook/g, 'ordinateur'], [/\bCe Chromebook/g, 'Cet ordinateur'], [/\bce Chromebook/g, 'cet ordinateur'], [/\bdu Chromebook/g, 'de l’ordinateur'], [/\ble Chromebook/g, 'l’ordinateur'], [/\bles Chromebooks/g, 'les ordinateurs'], [/\bChromebooks\b/g, 'ordinateurs'], [/\bChromebook\b/g, 'ordinateur']];
  function notCb(s) {
    if (onChromeOS || typeof s !== 'string' || s.indexOf('Chromebook') < 0) return s;
    for (const [re, to] of PatOS.lang === 'fr' ? NOT_CB_FR : NOT_CB_EN) s = s.replace(re, to);
    return s;
  }
  function t(s) { return notCb(t0(s)); }
  function t0(s) {
    if (PatOS.lang !== 'fr' || s == null) return s;
    if (!FR) loadFR();
    const k = String(s);
    if (FR[k] !== undefined) return FR[k];
    const trim = k.trim();
    if (trim !== k && FR[trim] !== undefined) return k.replace(trim, FR[trim]);
    if (trim.endsWith('…') && FR[trim.slice(0, -1)]) return FR[trim.slice(0, -1)] + '…';
    for (const [re, fn] of PATTERNS) { const m = re.exec(trim); if (m) return k.replace(trim, fn(m)); }
    return s;
  }
  PatOS.t = t;
  PatOS.tr = t;

  /* translate interface text as it appears (in French; switched on or off live by PatOS.setLanguage) */
  // what people wrote, copied or named is never translated (only PatOS's own words are): mark new views with translate="no" or .no-tr
  const SKIP = '[translate="no"], .tl-ctext, .tl-et b, .tl-snip, .cp-txt, .m2-rt small, .m2-name, .m2-who, .m2-msgs .msg-b, .nt-txt, .nf-name, .fd-title, .ql-text, .ql-body, .sp-pv-text, .pr-title, .pr-snip, .rd-body, .asw-name, .ban-why div, .notes-ed, .te-area, textarea, .term, .cs-wrap, .msg-b, .sticky-ta, [contenteditable="true"], .no-tr, .doc-page, .sh-grid, .sl-el, .fd-nm, .di-name, .fd-rn, .ph-bar b, script, style, .mu-item b, .mu-tt, .mu-ar, .trx-out, .trx-rt, .vmx-it b, .vmx-name, .vmx-words, .mpx-rt, .mpx-plabel, .mpx-chead, .mpx-info, .dcx-hw, .dcx-defs, .dcx-chip, .dcx-list .ui-si, .yt-title, .yt-info, .yt-winfo, .yt-dtext, .yt-cm, .nt-item, .rm-txt, .fc-face, .fc-erow, .fm-ans, .dv-txt b, .as-txt b, .cal-ev, .cal-item b, .w-ev, .mw-ev, .vm-it b, .sp-res small';
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  function skip(el) { return el && el.closest && el.closest(SKIP); }
  function doText(node) {
    const v = node.nodeValue; if (!v || !/[A-Za-z]/.test(v)) return;
    const p = node.parentElement; if (!p || skip(p)) return;
    const out = t(v); if (out !== v) node.nodeValue = out;
  }
  function doEl(el) {
    const host = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? el.parentElement : el;
    if (host && skip(host)) return;
    for (const a of ATTRS) { const v = el.getAttribute(a); if (v) { const o = t(v); if (o !== v) el.setAttribute(a, o); } }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1) return;
    if (skip(root)) { if (root.tagName === 'TEXTAREA' || root.tagName === 'INPUT') doEl(root); return; }
    doEl(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let n; while ((n = tw.nextNode())) { if (n.nodeType === 3) doText(n); else doEl(n); }
  }
  // back to English (a language chosen during setup, without restarting): PatOS's own words go back to what they were
  let REV = null;
  function unText(node) { const v = node.nodeValue; const p = node.parentElement; if (!v || !p || skip(p)) return; const k = v.trim(); const en = REV.get(k); if (en !== undefined) node.nodeValue = v.replace(k, en); }
  function unEl(el) { if (skip(el)) return; for (const a of ATTRS) { const v = el.getAttribute(a); if (v && REV.has(v)) el.setAttribute(a, REV.get(v)); } }
  function unwalk(root) {
    if (!REV) { REV = new Map(); Object.keys(loadFR()).forEach((k) => { if (typeof FR[k] === 'string' && !REV.has(FR[k])) REV.set(FR[k], k); }); }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n;
    if (root.nodeType === 1) unEl(root);
    while ((n = tw.nextNode())) { if (n.nodeType === 3) unText(n); else unEl(n); }
  }
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') { if (m.target.nodeType === 1) { const v = m.target.getAttribute(m.attributeName); if (v) { const o = t(v); if (o !== v && !skip(/^(INPUT|TEXTAREA)$/.test(m.target.tagName) ? m.target.parentElement : m.target)) m.target.setAttribute(m.attributeName, o); } } }
      else m.addedNodes.forEach(walk);
    }
  });
  let watching = false;
  const startFr = () => { walk(document.body); if (!watching) { mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS }); watching = true; } };
  if (PatOS.lang === 'fr') (document.readyState === 'loading' ? (fn) => document.addEventListener('DOMContentLoaded', fn) : (fn) => fn())(startFr);
  /* (4.0) change the language now, without restarting PatOS (setup's language step, an account's language after signing in).
     What is on screen is translated in place; windows, menus and panels made after this are made in the new language. */
  PatOS.setLanguage = function (code) {
    code = code === 'fr' ? 'fr' : 'en'; if (PatOS.lang === code) return false;
    PatOS.lang = code; document.documentElement.lang = code;
    const dl = PatOS.deviceLang === 'fr' ? devLang : null;
    PatOS.locale = code === 'fr' ? (dl || 'fr-CA') : (devLang.startsWith('fr') ? 'en-CA' : undefined);
    if (code === 'fr') startFr(); else { if (watching) { mo.disconnect(); watching = false; } unwalk(document.body); }
    PatOS.emit && PatOS.emit('lang', code);
    return true;
  };
})();
