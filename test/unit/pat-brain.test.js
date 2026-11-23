/* Pat Intelligence's brain (pat-intelligence/personas/assistant/brain.ts, 4.2; TypeScript since 4.5): which specialist answers, the language, never swearing, the
   tools, the notes (facts, Québécois words), and the knowledge from Nexus (filtered: no Barça, no crude slang, no lore). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const b = require('../../pat-intelligence/personas/assistant/brain.ts');

test('the router picks one specialist per message, in English and in French', () => {
  const cases = { 'hey whats up': 'chat', 'salut ça va-tu': 'chat', 'what is 487 times 23': 'maths', 'combien font 12 fois 7': 'maths', 'write an email to my teacher': 'writing', 'traduis bonjour en espagnol': 'writing',
    'open notes': 'helper', 'mets un minuteur de 10 minutes': 'helper', 'why is the sky blue?': 'question', "c'est quoi la capitale de l'Australie?": 'question', 'fix this javascript bug': 'code', 'je me sens tellement seul': 'support', 'i feel so lonely': 'support' };
  for (const [t, want] of Object.entries(cases)) assert.equal(b.route(t), want, t);
});

test('the language of the message wins over PatOS’s language', () => {
  assert.equal(b.detectLang('je me sens tellement seul', 'en'), 'fr');
  assert.equal(b.detectLang('combien font 12 fois 7', 'en'), 'fr');
  assert.equal(b.detectLang('what time is it', 'fr'), 'en');
  assert.equal(b.detectLang('ok', 'fr'), 'fr', 'nothing to tell: PatOS’s language');
});

test('Pat never swears: English and Québécois swears are caught, innocent words are not', () => {
  ['this is fucking great', 'oh sh*t', 'Tabarnak!', 'câlisse que c’est loin', 'ostie de bon', 'mon ciboire', 'putain'].forEach((t) => assert.ok(b.hasSwear(t), t));
  ['the Sacré-Cœur basilica', 'a classic Canadian hockey game', 'Hello there', 'pas pire pantoute', 'ayoye, mautadine'].forEach((t) => assert.ok(!b.hasSwear(t), t));
  const c = b.cleanSwears('that is fucking cool, tabarnak', 'fr'); assert.ok(!b.hasSwear(c), c);
});

test('the request: the system prompt never changes; the notes, facts and Québécois words go in the last message', () => {
  const r1 = b.build([{ role: 'user', content: 'hey' }], { lang: 'en', user: 'Sam' });
  const r2 = b.build([{ role: 'user', content: 'why is the sky blue?' }], { lang: 'en', user: 'Alex' });
  assert.equal(r1.messages[0].content, r2.messages[0].content, 'the same system prompt (the model keeps it cached)');
  const qc = b.build([{ role: 'user', content: "j'ai ben de la misère avec mes devoirs à soir" }], { lang: 'fr' });
  assert.equal(qc.lang, 'fr'); assert.match(qc.messages.at(-1).content, /« à soir » = ce soir/); assert.match(qc.messages.at(-1).content, /Réponds en français québécois/);
  ['calculator', 'weather', 'patos_command', 'lookup'].forEach((n) => assert.ok(b.TOOL_NAMES.has(n), n));
  assert.match(b.IDENTITY_EN, /NEVER swear/); assert.match(b.IDENTITY_FR, /ne sacres JAMAIS/);
  assert.match(b.IDENTITY_EN, /calculator/); assert.doesNotMatch(b.IDENTITY_EN + b.IDENTITY_FR, /tabarnak|câlisse|ostie|ciboire/i, 'swears are never even named to the model');
});

test('the knowledge from Nexus: filtered, with a vector for each entry, and the Québécois dictionary has no swears', () => {
  const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '../../pat-intelligence/data/knowledge.json.gz'))).toString('utf8'));
  assert.ok(j.entries.length > 5000); assert.equal(fs.statSync(path.join(__dirname, '../../pat-intelligence/data/knowledge.vec')).size, j.entries.length * (4 + j.dim));
  const all = JSON.stringify(j.entries);
  assert.doesNotMatch(all, /bar[cç]a\b|camp nou|casseurt|xant_?880|\+1 \(367\)/i, 'no Barça, no Nexus lore or personal details');
  j.entries.forEach((e) => assert.ok(!b.hasSwear(e.t + ' ' + e.x), 'no swearing: ' + e.id));
  assert.ok(!j.entries.some((e) => /^kb-(crude|brainrot|discord|raid|roast)/.test(e.id)));
  const qc = JSON.parse(fs.readFileSync(path.join(__dirname, '../../pat-intelligence/data/quebecois.json'), 'utf8'));
  assert.ok(qc.entries.length > 400); qc.entries.forEach((e) => assert.ok(!b.hasSwear(e.w + ' ' + e.fr + ' ' + e.ex), 'dictionary: ' + e.w));
  const r = b.search('poutine', null, 3); assert.ok(r.length === 3 && r[0].entry.t, 'keyword search works without the embedding model');
});
