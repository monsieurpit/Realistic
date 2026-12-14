/* Size budgets from the quality baseline (docs/QUALITY-BASELINE.md, roadmap Task 2). Timing numbers depend on the
   machine, so CI can't hold them; sizes can. These limits leave ~8% headroom over 3.0.0 beta 7, so normal work fits and a
   sudden jump (a library pulled in at start-up, a big file inlined) fails here and has to be a decision, not an accident.
   Raise a budget on purpose, in the same commit, with the reason in the commit message. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const ROOT = path.join(__dirname, '..', '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const sizeOf = (files) => files.reduce((o, f) => { const b = fs.readFileSync(path.join(ROOT, f)); o.kb += b.length / 1024; o.gz += zlib.gzipSync(b, { level: 9 }).length / 1024; return o; }, { kb: 0, gz: 0 });
const scripts = [...html.matchAll(/<script(?: type="patos\/(\w+)")? src="([^"]+)"/g)].map((m) => ({ kind: m[1] || 'plain', src: m[2] }));

const BUDGET = {
  eagerJs: { kb: 2150, gz: 715 },   // 4.2.0 beta 7: 715 KB gzipped (Prism Glass lens layers); 4.2.0 beta 3: 2,130 KB (French for PatCode's Code with Pat and Pat Intelligence's new answers); 3.0.0 beta 7: 1,223 KB, 398 KB gzipped; raised in 3.1.0 beta 7 (1,330 KB): Handoff, Pat skills, error log, Liquid Glass motion, Patoogle proxy features, 3.1 notes; raised in 3.1.0 beta 14 (1,403 KB, 455 KB gz): the firmware (boot screens, Recovery, reinstall) must run before login; raised in 3.2.0 beta 3 (1,488 KB): PatOS Intelligence (js/intelligence.js, the action registry used by Pat, Spotlight, Shortcuts and apps) and the shared date parser (js/dates.js, moved out of a lazy app); then 505 KB gz with the settings catalog and diagnostics (start-up files, so Spotlight finds settings before Settings is opened); then 530 KB gz for Intelligence 2 (js/intel-mind.js: conversation memory, questions, places; js/places.js); 545 KB gz for Pat 3 (js/intel-know.js: facts, translate, weather, currencies, web answers; the facts themselves load on demand); 3.3 (547 KB gz): the system services (notifications 2.0, live activities, universal actions, Command Center, Capture, the file queue and versions, Shared Spaces), about 26 KB gz, which must run from the start; 3.3 beta 8 (1,721 KB): sound design, window manager 2.0, the glass renderer and the PatOS Pill (all must run from the start); 3.3 beta 11 (1,772 KB): the process system (js/process.js must be the first thing to run, so it sees every app start); 4.0: the widget platform, desktop configurations and profiles run from the start (the desktop is made of them); the 4.0 apps (Studio, World, Data, Gallery, Live, Commons) load only when opened; 4.0 beta 8 (1,960 KB): the PatOS AI actions (js/intel-40.js) must be registered before Pat answers the first question; 4.0 beta 12 (660 KB gz): the completed Pill (weather, favourites, copy speed) and the menu bar's profile switcher, which run from the start; 4.0 beta 14 (1,990 KB): search inside everything (js/fulltext.js), which must see every change to keep its index up to date; 4.1 beta 6 (2,010 KB): the longer Terms of Use and Privacy Policy (js/legal.js), which must be readable before login, offline, on the very first start; 4.1 beta 7 (2,036 KB, 671 KB gz): Share Analytics (js/analytics.js and its word allowlist js/analytics-scrub.js), which must run from the start to see the first errors, and the Privacy Policy's analytics section Raised in 4.1.0 beta 9 (2,048 KB, 674 KB gz; 2,036 KB before): the PatOS app for Mac and iPhone (js/native.js), Sync's list of what follows you and the account clean-up, the Terms kept in three places; the Welcome drawing stays out of start-up (js/welcome.js). Raised in 4.2.0 beta 1 (2,092 KB): 4.1 betas 11-12 added /System/Kernel and the GitHub mirror to start-up (2,143 KB); the kernel sources now load only when /System/Kernel is written (js/kernel-sources.js), and Pat Intelligence's client loads when Pat is first asked.
  css: { kb: 745 }                  // 5.2.0 beta 1 (741 KB): Rewind (the moment, its windows in miniature, the changes list, the time scrubber, phone layout); 5.1.0 beta 15 (735 KB): universal drag and drop (drag chips, drop highlights, the Dock dimming apps that can't take what you hold) and App Exposé; 5.0.0 beta 21 (727 KB): Phase E removed 293 declarations that could never apply (a later rule with the same selector, in the same context, always set the same property: 11.6 KB, 13 of glass.css's !important), checked by comparing every element's computed style before and after; 5.0.0 beta 17 (736 KB): Maps, Translate, Dictionary, Preview, Videos and Piano redesigned, after removing about 15 KB of rules nothing uses; room for Stickies, Tic-Tac-Toe and the merges until Phase E folds glass.css's old overrides; 5.0.0 beta 14 (723 KB): Phase D redesigns the apps left behind (Shortcuts first), after removing 5 KB of rules nothing uses; 5.0.0 beta 1 (687 KB): room for 5.0, the biggest redesign (real glass, the island, LIFE, Messages); 4.6.0 beta 75 (683 KB): group chats in Messages; 4.2.0 beta 7 (666 KB): Prism Glass; 4.2.0 beta 5 (657 KB): macOS Liquid Glass and Code with Pat's panel; 3.0.0 beta 7: 447 KB; 3.2.0 beta 5 (492 KB): Pat’s new conversation panel; beta 7 (502 KB, after removing the old orb and dead Messages rules): Settings polish, the wallpaper page and code suggestions; 3.3 (515 KB): Command Center, the crystal Dock, notifications 2.0, and room for the 3.3 system screens; 3.3 beta 8: window tabs and the PatOS Pill; 4.0: widgets, Studio, World, Gallery, Data, Commons and Live Raised in 4.2.0 beta 1 (642 KB): Settings › Pat Intelligence and the cleaner PatOS Intelligence page.
};

test('JavaScript loaded before login stays within its budget', () => {
  const s = sizeOf(scripts.filter((x) => x.kind === 'js' || x.kind === 'plain').map((x) => x.src));
  assert.ok(s.kb <= BUDGET.eagerJs.kb, 'start-up JS is ' + Math.round(s.kb) + ' KB, budget ' + BUDGET.eagerJs.kb + ' KB');
  assert.ok(s.gz <= BUDGET.eagerJs.gz, 'start-up JS is ' + Math.round(s.gz) + ' KB gzipped, budget ' + BUDGET.eagerJs.gz + ' KB');
});

test('stylesheets stay within their budget', () => {
  const s = sizeOf([...html.matchAll(/href="(css\/[^"]+)"/g)].map((m) => m[1]));
  assert.ok(s.kb <= BUDGET.css.kb, 'CSS is ' + Math.round(s.kb) + ' KB, budget ' + BUDGET.css.kb + ' KB');
});

test('big libraries stay out of start-up (three.js, Firebase, PitCode load on demand)', () => {
  scripts.filter((x) => /three|firebase|pitcode/.test(x.src)).forEach((x) => assert.match(x.kind, /^(3d|firebase|pit)$/, x.src + ' must not load at start-up'));
});
