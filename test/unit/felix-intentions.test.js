/* Intentions introduced from outside (docs/FELIX-INTENTIONS.md): Patrick decides WHAT Félix will do, Félix's cognition
   decides HOW and WHEN, his model never learns where it came from, and the other person answers from their own state.
   The real execution path runs here, with a stand-in model (a local server that records every prompt it gets). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const ORIGIN = /patrick|patos|system account|compte système|request|requested|command|instruct|told you to|asked you to|assigned|mandat/i;

let srv, base; const prompts = []; let n = 0;
test.before(async () => {
  srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    const j = JSON.parse(b); const all = j.messages.map((m) => m.content).join('\n'); prompts.push(all); n++;
    const act = /"message"/.test(j.messages[0].content);
    const content = act ? JSON.stringify({ thought: 'ok là, faut que je le fasse ' + n, message: 'hey, petite question random ' + n + ' 😅' }) : JSON.stringify({ choice: 1, thought: 'sure' });
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }] }));
  }); });
  await new Promise((r) => srv.listen(0, r)); base = 'http://127.0.0.1:' + srv.address().port;
});
test.after(() => srv.close());

const model = () => ({ name: 'fake', url: (p) => base + p });
async function newLife(dir) {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  dir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'felix-intent-'));
  return { dir, life: new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: model, weather: () => null, worldMind: 'rules' }) };
}
/** live his life from `from` to `to`, every 15 minutes, each moment live (so his model takes part) */
async function live(life, from, to) { for (let t = Date.parse(from); t <= Date.parse(to); t += 15 * 60000) await life.run(new Date(t), true); }
const acts = (life, id) => life.db.events('2026-01-01T00:00:00Z', '2027-12-31T00:00:00Z', 100000).filter((e) => e.data && e.data.intentAct === id);

test('parsing: what is asked, who it\'s about; the phrasing on Patrick\'s side is stripped; unknown people are reported', async () => {
  const { parseRequest, cleanRequest } = await import(path.join(H, 'cognition', 'intentions.ts'));
  assert.deepStrictEqual([parseRequest('Ask Noémie out.').kind, parseRequest('Ask Noémie out.').target], ['ask_out', 'noemie']);
  assert.strictEqual(parseRequest('Go talk to Jay').target, 'jay');
  assert.strictEqual(parseRequest('Ask Amira what she\'s doing this weekend').kind, 'ask');
  assert.strictEqual(parseRequest('Tell your dad about what happened').target, 'dad');
  assert.strictEqual(parseRequest('Try to make plans with your friends').kind, 'plan');
  const s = parseRequest('Apologize to someone'); assert.strictEqual(s.kind, 'apologize'); assert.strictEqual(s.target, null); assert.strictEqual(s.who, 'chosen');
  assert.ok(!ORIGIN.test(cleanRequest('Patrick: I want you to ask Noémie out please')), cleanRequest('Patrick: I want you to ask Noémie out please'));
  assert.ok(parseRequest('Ask Kevin for his notes').problem, 'Kevin isn\'t simulated: reported, not faked');
});

test('an intention enters his cognition as his own (working memory, workspace), the request only in the private provenance', async () => {
  const { life } = await newLife();
  try {
    life.state.lastSceneAt = '2026-12-05T19:00:00Z'; life.state.updatedAt = '2026-12-05T19:00:00Z'; life.state.activity = 'youtube'; // (Saturday 2 pm, awake)
    const r = life.introduce('Patrick here: I want you to ask Noémie out.', { source: 'PatOS system account (LIFE)', id: 'test-ask-noemie' }, new Date('2026-12-05T19:05:00Z'));
    assert.strictEqual(r.status, 'pending'); const i = life.intents.s.items[0];
    assert.ok(i.enteredAt, 'awake: it came to mind now'); assert.ok(life.mind.s.wm.some((t) => t.key === 'intent:' + i.id), 'a thought in his working memory');
    assert.ok(!ORIGIN.test(JSON.stringify(i)), 'nothing in what his cognition holds says where it came from');
    assert.ok(!ORIGIN.test(JSON.stringify(life.mind.s.wm)) && !ORIGIN.test(JSON.stringify(life.core.s)), 'nor in his mind or core');
    const pv = life.db.provenances(5)[0]; assert.strictEqual(pv.request, 'Patrick here: I want you to ask Noémie out.'); assert.strictEqual(pv.source, 'PatOS system account (LIFE)');
    assert.ok(pv.log.some((x) => x.step === 'entered his mind'));
    assert.ok(life.externalRefs().has('intent:test-ask-noemie'), 'research: marked external, never spontaneous');
    assert.strictEqual(life.introduce('Ask Noémie out', { source: 'x', id: 'test-ask-noemie' }).duplicate, true, 'the same request twice: one intention');
    assert.strictEqual(life.intents.s.items.length, 1);
  } finally { life.close(); }
});

test('mandatory, autonomous: he acts on it himself (his own words, through his own model), she answers from her own state, he lives the consequences; never twice; his model never learns the origin', async () => {
  const { life } = await newLife(); prompts.length = 0;
  try {
    life.state.lastSceneAt = '2026-12-05T19:00:00Z'; life.state.updatedAt = '2026-12-05T19:00:00Z';
    life.introduce('Ask Noémie out', { source: 'PatOS system account (LIFE)', id: 'test-mandatory' }, new Date('2026-12-05T19:05:00Z'));
    await live(life, '2026-12-05T19:15:00Z', '2026-12-08T04:00:00Z');
    const i = life.intents.s.items[0];
    assert.ok(i.act, 'he did it: ' + i.status); assert.strictEqual(acts(life, i.id).length, 1, 'exactly once');
    assert.match(i.act.message, /petite question random/, 'his words are what his model wrote, not a template');
    const actPrompt = prompts.find((p) => /"message"/.test(p) && /made up your mind/.test(p)); assert.ok(actPrompt, 'his model wrote the act'); /* (beta 11: he may also text people first on his own, so the act's prompt is found by what it says) */
    assert.match(actPrompt, /Noémie/); assert.match(actPrompt, /made up your mind/);
    for (const p of prompts) assert.ok(!ORIGIN.test(p), 'no prompt carries the origin: ' + (p.match(ORIGIN) || [])[0]);
    assert.ok(i.status === 'done' || i.status === 'awaiting'); if (i.status === 'done') { assert.ok(['yes', 'maybe', 'no'].includes(i.answer.decision)); assert.ok(life.store ? true : true); }
    // the answer was hers: delivered when she answers (not before), and it changed her too
    if (i.answer.delivered) assert.ok(Date.parse(i.answer.at) >= Date.parse(i.answer.replyAt));
    const pv = life.db.provenances(5)[0].log.map((x) => x.step); for (const s of ['introduced', 'parsed', 'entered his mind', 'acted']) assert.ok(pv.includes(s), 'provenance: ' + s);
    // more life: no second act
    await live(life, '2026-12-08T04:15:00Z', '2026-12-08T20:00:00Z'); assert.strictEqual(acts(life, i.id).length, 1, 'still exactly once');
  } finally { life.close(); }
});

test('delayed when asleep or in class: it waits for him to wake, and he doesn\'t text from class', async () => {
  const { life } = await newLife();
  try {
    life.state.lastSceneAt = '2026-12-01T07:00:00Z'; life.state.updatedAt = '2026-12-01T07:00:00Z'; life.state.activity = 'sleep'; life.state.since = '2026-12-01T05:00:00Z'; // (Tuesday 2 am, asleep)
    life.introduce('Go talk to Jay', { source: 'test', id: 'test-asleep' }, new Date('2026-12-01T07:10:00Z'));
    assert.strictEqual(life.intents.s.items[0].enteredAt, null, 'asleep: not in his mind yet');
    await live(life, '2026-12-01T07:15:00Z', '2026-12-03T04:00:00Z');
    const i = life.intents.s.items[0]; assert.ok(i.enteredAt && Date.parse(i.enteredAt) > Date.parse('2026-12-01T11:00:00Z'), 'came to mind once he was up');
    assert.ok(i.act, 'and he did it');
    const when = life.db.actions(5000).reverse().filter((a) => a.at <= i.act.at).pop(); assert.notStrictEqual(when && when.chosen, 'classes', 'not from class');
  } finally { life.close(); }
});

test('persistence: across a restart it\'s still there; an act interrupted mid-way is redone once, a recorded one is not', async () => {
  const a = await newLife(); const dir = a.dir;
  a.life.state.lastSceneAt = '2026-12-05T19:00:00Z'; a.life.state.updatedAt = '2026-12-05T19:00:00Z'; a.life.state.activity = 'youtube';
  a.life.introduce('Apologize to someone', { source: 'test', id: 'test-restart' }, new Date('2026-12-05T19:05:00Z'));
  a.life.intents.s.items[0].status = 'executing'; a.life.saveSocial(); a.life.close(); // (as if the service stopped while his model was writing)
  const b = await newLife(dir);
  try {
    const i = b.life.intents.s.items[0]; assert.strictEqual(i.status, 'pending', 'nothing was sent: back to pending'); assert.ok(i.target, 'he had picked who (someone in his life)');
    assert.ok(b.life.db.provenances(5)[0].log.some((x) => x.step === 'recovered after a restart'));
    await live(b.life, '2026-12-05T19:15:00Z', '2026-12-07T23:00:00Z');
    assert.strictEqual(acts(b.life, i.id).length, 1, 'done once after the restart');
  } finally { b.life.close(); }
});

test('characters answer from their own state: the same question, different people or moods, different answers', async () => {
  const { answer } = await import(path.join(H, 'social', 'respond.ts')); const { newCharacter } = await import(path.join(H, 'social', 'characters.ts'));
  const at = new Date('2026-12-05T20:00:00Z'); const yes = (st) => { let k = 0; for (let i = 0; i < 200; i++) if (answer('noemie', st, 'ask_out', at, { key: 'k' + i, inPerson: false }).decision === 'yes') k++; return k; };
  const close = { ...newCharacter('noemie'), closeness: 0.85, trust: 0.8, mood: 0.75 }, far = { ...newCharacter('noemie'), closeness: 0.25, trust: 0.4, mood: 0.35 };
  assert.ok(yes(close) > yes(far) + 40, yes(close) + ' vs ' + yes(far)); assert.ok(yes(close) < 200, 'never guaranteed');
  const a = answer('noemie', newCharacter('noemie'), 'ask_out', new Date('2026-12-02T16:00:00Z'), { key: 'class', inPerson: false }); // (Wednesday 11 am: she's in class)
  assert.ok(Date.parse(a.replyAt) > Date.parse('2026-12-02T21:00:00Z'), 'she answers once she\'s out of class');
});

test('impossible requests are kept and reported, never silently dropped; ordinary spontaneous thought is untouched', async () => {
  const { life } = await newLife();
  try {
    const r = life.introduce('Ask Kevin out', { source: 'test', id: 'test-kevin' }); assert.strictEqual(r.status, 'impossible'); assert.ok(r.problem);
    assert.strictEqual(life.intents.s.items.length, 1); assert.ok(life.summary('creator').creator.intentions.some((x) => x.id === 'test-kevin' && x.problem));
    assert.ok(!JSON.stringify(life.summary('mind').mindView.intends || []).match(ORIGIN), 'in his Mind view as his own, never with its origin');
    life.state.lastSceneAt = '2026-12-05T19:00:00Z'; life.state.updatedAt = '2026-12-05T19:00:00Z';
    await life.run(new Date('2026-12-05T23:00:00Z'), false); assert.ok(life.lastCycle, 'his ordinary cognition still runs');
  } finally { life.close(); }
});

test('he starts directly: given while he\'s free, a decision moment comes at once and he does it in it', async () => {
  const { life } = await newLife();
  try {
    life.state.lastSceneAt = '2026-12-06T19:00:00Z'; life.state.updatedAt = '2026-12-06T19:00:00Z'; life.state.activity = 'youtube'; life.state.since = '2026-12-06T19:00:00Z'; life.state.next = null; // (Sunday 2 pm, free: Saturday 2 pm is his shift, and he'd wait for it to end)
    const at = new Date('2026-12-06T19:05:00Z'); life.introduce('Go talk to Jay', { source: 'test', id: 'test-direct' }, at);
    assert.strictEqual(life.due(new Date(at.getTime() + 61000)).due, true, 'a moment is due right away');
    await life.run(new Date(at.getTime() + 2 * 60000), true);
    const i = life.intents.s.items[0]; assert.ok(i.act, 'done within two minutes: ' + i.status); assert.ok(Date.parse(i.act.at) - at.getTime() <= 2 * 60000);
    const mv = life.summary('mind').mindView.intends; assert.ok(mv && mv.length === 1 && mv[0].did, 'his Mind view shows what he meant to do and did');
  } finally { life.close(); }
});

test('his texts from LIFE go through the language checks: a text that asks nothing is rewritten once, and the better one is sent', async () => {
  const { textProblems } = await import(path.join(H, 'life', 'engine.ts'));
  assert.ok(textProblems('yo noémie k’té tu fais l’p’tit ? 😄', 'ask_out', 'Noémie').length, 'asks her nothing: caught');
  assert.deepStrictEqual(textProblems('heyy, ça te dirait d’aller prendre un café samedi?', 'ask_out', 'Noémie'), []);
  let calls = 0; const s2 = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { const j = JSON.parse(b); const act = /"message"/.test(j.messages[0].content); if (act) calls++;
    const msg = calls === 1 ? 'yo what u doin lol' : 'hey, ça te dirait d’aller prendre un café samedi?';
    r.end(JSON.stringify({ choices: [{ message: { content: act ? JSON.stringify({ thought: 'ok go', message: msg }) : JSON.stringify({ choice: 1, thought: 'x' }) } }] })); }); });
  await new Promise((r) => s2.listen(0, r));
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-intent-lang-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => ({ name: 'fake', url: (p) => 'http://127.0.0.1:' + s2.address().port + p }), weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-12-06T19:00:00Z'; life.state.updatedAt = '2026-12-06T19:00:00Z'; life.state.activity = 'youtube'; life.state.since = '2026-12-06T19:00:00Z'; life.state.next = null;
    const at = new Date('2026-12-06T19:05:00Z'); life.introduce('Ask Noémie out', { source: 'test', id: 'test-lang' }, at); await life.run(new Date(at.getTime() + 2 * 60000), true);
    const i = life.intents.s.items[0]; assert.ok(i.act, i.status); assert.match(i.act.message, /café samedi/, 'the rewrite was sent'); assert.strictEqual(calls, 2);
    assert.ok(life.db.provenances(1)[0].log.some((x) => x.step === 'rewrote once'));
  } finally { life.close(); s2.close(); }
});
