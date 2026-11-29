/* Roadmap §5: characters text Félix back on their own terms. The decision is theirs (their state, schedule, how many of
   his texts are waiting); the words come from the World Persona at a live moment; without it, nothing is invented.
   The fixed lines that came back every time ("omg sorry I fell asleep") are gone. Light, no real model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('her decision comes from her state: closer and happier, more answers; more texts waiting, fewer; busy, later', async () => {
  const { decideReply } = await import(path.join(H, 'social', 'replies.ts')); const { newCharacter } = await import(path.join(H, 'social', 'characters.ts'));
  const at = new Date('2026-12-06T19:00:00Z'); const count = (st, un) => { let k = 0; for (let i = 0; i < 200; i++) if (decideReply('noemie', st, at, { key: 'k' + i, unanswered: un }).replies) k++; return k; };
  const close = { ...newCharacter('noemie'), closeness: 0.8, mood: 0.75 }, far = { ...newCharacter('noemie'), closeness: 0.25, mood: 0.35 };
  assert.ok(count(close, 0) > count(far, 0) + 30, count(close, 0) + ' vs ' + count(far, 0));
  assert.ok(count(close, 3) < count(close, 0) - 30, 'texts already waiting: fewer answers');
  const rehearsal = decideReply('noemie', close, new Date('2026-12-01T23:45:00Z'), { key: 'r', unanswered: 0 }); // (Tuesday 6:45 pm: rehearsal)
  assert.ok(rehearsal.delayMin >= 60 && /rehearsal/.test(rehearsal.was), 'at rehearsal: she answers after: ' + rehearsal.delayMin);
  const tones = new Set(); for (let i = 0; i < 50; i++) tones.add(decideReply('noemie', { ...close, mood: i / 50 }, at, { key: 't' + i, unanswered: 0 }).tone); assert.ok(tones.size >= 2);
});

test('no fixed lines: without the model LIFE records what she did; at a live moment the World Persona writes her words from her state', async () => {
  const src = fs.readFileSync(path.join(H, 'life', 'npcs.ts'), 'utf8'); assert.ok(!/fell asleep|lol yesss/.test(src), 'the canned replies are gone');
  let got = null; const srv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { got = JSON.parse(b); r.end(JSON.stringify({ choices: [{ message: { content: 'ok désolée j\'étais en pratique, c\'est quoi le plan?' } }] })); }); });
  await new Promise((r) => srv.listen(0, r));
  try {
    const { decideReply, wordReply } = await import(path.join(H, 'social', 'replies.ts')); const { newCharacter } = await import(path.join(H, 'social', 'characters.ts'));
    const st = { ...newCharacter('noemie'), closeness: 0.8, mood: 0.7, memories: [{ at: '2026-11-30', what: 'spent time with Félix at the show', valence: 0.4 }] };
    const d = { ...decideReply('noemie', st, new Date('2026-12-01T23:45:00Z'), { key: 'w', unanswered: 0 }), explains: true };
    const words = await wordReply({ name: 'fake', url: (p) => 'http://127.0.0.1:' + srv.address().port + p }, 'noemie', st, d);
    assert.match(words, /pratique/); const prompt = got.messages.map((m) => m.content).join('\n');
    assert.match(prompt, /Noémie/); assert.match(prompt, /rehearsal/); assert.match(prompt, /mention why/); assert.ok(!/patrick|patos|intention/i.test(prompt), 'only her side of things');
  } finally { srv.close(); }
  const { Npcs } = await import(path.join(H, 'life', 'npcs.ts'));
  const n = new Npcs(null); n.chars.s.noemie.closeness = 0.9; n.chars.s.noemie.mood = 0.8; const r = n.felixTexts(new Date('2026-12-01T23:45:00Z'));
  if (r.message) { assert.ok(!/"/.test(r.message.text), 'no made-up quote before the World Persona words it: ' + r.message.text); assert.ok(r.message.decision); }
});

test('he texts his friends (not only Noémie) in his own words, and their replies answer what he wrote, with their thread', async () => {
  const prompts = []; const srv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { const j = JSON.parse(b); const sys = j.messages[0].content; prompts.push(j.messages.map((m) => m.content).join('\n'));
    const content = /texting a friend/.test(sys) ? JSON.stringify({ message: 'yo t\'as vu le match hier? on joue ce soir?' }) : /voice a character/.test(sys) ? 'haha oui malade, après 9h?' : /"message"/.test(sys) ? JSON.stringify({ thought: 'ok', message: 'hey wanna play tonight?' }) : JSON.stringify({ choice: 1, thought: 'x' });
    r.end(JSON.stringify({ choices: [{ message: { content } }] })); }); });
  await new Promise((r) => srv.listen(0, r));
  const os = require('os'); const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-texts-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => ({ name: 'fake', url: (p) => 'http://127.0.0.1:' + srv.address().port + p }), weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-12-05T23:00:00Z'; life.state.updatedAt = '2026-12-05T23:00:00Z';
    for (let t = Date.parse('2026-12-05T23:15:00Z'); t <= Date.parse('2026-12-08T04:00:00Z'); t += 15 * 60000) await life.run(new Date(t), true);
    const evs = life.db.events('2026-12-05', '2026-12-09', 20000).filter((e) => e.kind === 'social');
    const to = new Set(evs.filter((e) => /^Texted /.test(e.text)).map((e) => e.data && e.data.npc)); assert.ok(to.size >= 2, 'more than one friend: ' + [...to]);
    assert.ok(evs.some((e) => /^Texted [^:]+: "/.test(e.text)), 'his own words');
    const replyPrompt = prompts.find((p) => /voice a character/.test(p) && /Félix's text they're answering/.test(p)); assert.ok(replyPrompt, 'a reply that answers what he wrote');
    assert.ok(!evs.some((e) => /fell asleep|lol yesss/.test(e.text)));
  } finally { life.close(); srv.close(); }
});
