/* (5.3) Spotlight's understanding and memory (js/spotmind.js): language detection, plain-word questions, and the
   generic Markov-chain learning across every kind of result (files, apps, actions, questions, settings, notes, sites). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

function load() {
  const store = {}; let t = 0;
  global.PatOS = { lang: 'en', t: (x) => x, store: { get: (k, d) => (k in store ? JSON.parse(store[k]) : d), set: (k, v) => { store[k] = JSON.stringify(v); } },
    fs: { get: () => ({ type: 'file' }) }, fileKind: (p) => (/\.pdf$/.test(p) ? 'pdf' : /\.(png|jpg)$/.test(p) ? 'image' : 'text') };
  const real = Date.now; Date.now = () => real() + t;
  delete require.cache[path.resolve(__dirname, '../../js/spotmind.js')]; require('../../js/spotmind.js');
  return { M: global.PatOS.spotMind, step: () => { t += 40e3; }, gap: () => { t += 20 * 60e3; }, restore: () => { Date.now = real; } };
}

test('language detection and plain-word questions, French and English', () => {
  const { M, restore } = load();
  assert.equal(M.detect('quel temps fait-il à Québec').lang, 'fr');
  assert.equal(M.detect('what’s the weather in Toronto').lang, 'en');
  const u = (q) => { const r = M.understand(q); return r && [r.id, r.place, r.day, r.lang]; };
  assert.deepEqual(u('Weather Quebec City'), ['wx.now', 'quebec', 0, 'en']);
  assert.deepEqual(u('Temperature in Quebec'), ['wx.temp', 'quebec', 0, 'en']);
  assert.deepEqual(u('will it rain tomorrow in Montréal'), ['wx.rain', 'montreal', 1, 'en']);
  assert.deepEqual(u('fait-il froid à Québec'), ['wx.temp', 'quebec', 0, 'fr']);
  assert.deepEqual(u('quelle heure est-il à Lyon'), ['time', 'lyon', 0, 'fr']);
  assert.deepEqual(u('quel temps il fait à Saint-Jean-sur-Richelieu'), ['wx.now', 'saint jean sur richelieu', 0, 'fr']);
  assert.equal(u('temp'), null, 'one ambiguous word is an ordinary search');
  assert.equal(u('weather app'), null, 'asking for the app is an ordinary search');
  assert.equal(M.normalize('can you show me the pdf I downloaded yesterday'), 'pdf i downloaded yesterday');
  restore();
});

test('learns across kinds: a new PDF brings the app and the action used after other PDFs', () => {
  const { M, step, gap, restore } = load();
  for (const x of ['a', 'b', 'c']) { M.seen('file:/Documents/' + x + '.pdf', { label: x }); step(); M.seen('app:calculator'); step(); M.seen('do:reveal'); gap(); }
  const s = M.suggest('file:/Documents/new.pdf');
  assert.deepEqual(s.map((x) => x.key), ['app:calculator', 'do:reveal']);
  assert.equal(s[0].level, 'kind'); assert.equal(s[0].after, 3);
  assert.deepEqual(M.suggest('file:/Documents/notes.txt'), [], 'another kind of file learned nothing');
  restore();
});

test('questions about a city go together, in either order', () => {
  const { M, step, gap, restore } = load();
  for (let i = 0; i < 3; i++) { const a = ['nl:time', 'nl:wx.now']; if (i % 2) a.reverse(); M.seen(a[0], { place: 'tokyo' }); step(); M.seen(a[1], { place: 'tokyo' }); gap(); }
  assert.deepEqual(M.suggest('nl:time').map((x) => x.key), ['nl:wx.now']);
  assert.deepEqual(M.suggest('nl:wx.now').map((x) => x.key), ['nl:time']);
  restore();
});

test('weather → temperature → forecast comes back in the usual order', () => {
  const { M, step, gap, restore } = load();
  for (let i = 0; i < 3; i++) { M.seen('nl:wx.now'); step(); M.seen('nl:wx.temp'); step(); M.seen('nl:wx.forecast'); gap(); }
  assert.deepEqual(M.suggest('nl:wx.now').map((x) => x.key), ['nl:wx.temp', 'nl:wx.forecast']);
  restore();
});

test('a routine across categories (a note, a site, a shortcut), not strictly one after the other', () => {
  const { M, step, gap, restore } = load();
  for (let i = 0; i < 3; i++) { M.seen('note:1', { raw: 'homework' }); step(); if (i === 1) { M.seen('app:music'); step(); } M.seen('web:https://www.khanacademy.org/x', { raw: 'khan' }); step(); M.seen('sc:focus', { raw: 'focus' }); gap(); }
  const s = M.suggest('note:1');
  assert.deepEqual(s.map((x) => x.key), ['web:https://www.khanacademy.org/x', 'sc:focus']);
  assert.equal(s[0].info.raw, 'khan', 'enough to show it again');
  assert.equal(M.why(s[0], 'Homework'), 'Often right after “Homework” · 2×');
  restore();
});

test('no false assumptions: once is not a habit; turned off and cleared on request', () => {
  const { M, step, gap, restore } = load();
  M.seen('setk:theme'); step(); M.seen('app:music'); gap();
  assert.deepEqual(M.suggest('setk:theme'), []);
  // a link seen in fewer than half the times is not suggested
  for (let i = 0; i < 5; i++) { M.seen('app:notes'); step(); if (i === 0) M.seen('app:chess'); gap(); }
  assert.deepEqual(M.suggest('app:notes'), []);
  for (let i = 0; i < 3; i++) { M.seen('app:photos'); step(); M.seen('app:preview'); gap(); }
  assert.deepEqual(M.suggest('app:photos').map((x) => x.key), ['app:preview']);
  M.block('app:photos', 'app:preview');
  assert.deepEqual(M.suggest('app:photos'), []);
  M.forget();
  assert.deepEqual(M.suggest('app:photos'), []);
  assert.equal(M.current(), null);
  restore();
});

test('extensible: a new kind of result is learned by its key, and new kinds can be grouped', () => {
  const { M, step, gap, restore } = load();
  for (let i = 0; i < 3; i++) { M.seen('recipe:' + i, { raw: 'pasta' }); step(); M.seen('app:timer'); gap(); }
  assert.deepEqual(M.suggest('recipe:9'), [], 'unknown keys are their own kind');
  M.forget(); M.classify(/^recipe:/, () => 'recipes');
  for (let i = 0; i < 3; i++) { M.seen('recipe:' + i, { raw: 'pasta' }); step(); M.seen('app:timer'); gap(); }
  assert.deepEqual(M.suggest('recipe:9').map((x) => x.key), ['app:timer']);
  restore();
});
