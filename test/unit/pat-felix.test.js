/* Pat Intelligence 4.5: the human persona (pat-intelligence/personas/human). No model here: what Félix is told, how his
   memory, time, feelings and privileged sandbox behave, and the small text rules around his replies. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const H = path.join(ROOT, 'pat-intelligence', 'personas', 'human');

test('every prompt Félix can get keeps him a human: no bot, no AI assistant, no creator, no Nexus', async () => {
  const esbuild = require('esbuild');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'felix-')), 'engine.mjs');
  esbuild.buildSync({ entryPoints: [path.join(H, 'nexus', 'entry.ts')], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'error',
    alias: { 'bun:sqlite': path.join(H, 'nexus', 'shims', 'bun-sqlite.ts') }, external: ['nspell', 'dictionary-pl'],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
  const prev = process.env.NEXUS_MEMORY_DIR; process.env.NEXUS_MEMORY_DIR = path.dirname(out); // (its modules may touch their folders when loaded)
  const nx = await import(out);
  process.env.NEXUS_MEMORY_DIR = prev;
  assert.ok(nx.ALL_SYSTEMS.length >= 10);
  const BAD = [/\bnexus\b/i, /casseurt/i, /\bxant\b/i, /discord\s+bot/i, /\byou(?:'re| are) (?:an? )?(?:ai|bot|assistant|language model|program)\b/i, /\bas an ai\b/i, /\bhow can i help\b(?![^.]*\bno\b)/i, /\bcreated by\b|\byour creator\b/i,
    // he simply IS Félix: nothing tells him what he is or isn't (no "you're a human", "not an assistant", "act like a person")
    /\bnot an? (?:assistant|bot|robot|ai)\b/i, /\bhuman being\b/i, /\byou(?:'re| are) (?:a )?(?:real )?(?:person|human)\b/i, /\bact like a (?:human|person)\b/i];
  for (const sys of nx.ALL_SYSTEMS) for (const re of BAD) assert.doesNotMatch(sys, re, 'a prompt says ' + re + ': ' + (sys.match(re) || [''])[0] + ' … ' + sys.slice(0, 80));
  assert.match(nx.WARM_SYSTEMS[0], /Félix/); assert.match(nx.WARM_SYSTEMS[0], /YOUR JOB RIGHT NOW: chat\./);
});

test('"are you a bot" is a question to a person: never a one-word answer, never a debate', async () => {
  const t = await import(path.join(H, 'nexus', 'ai-engine', 'v2', 'texting.ts'));
  for (const q of ['u a bot or what lol', 'are you an AI?', 'ur a bot', "t'es-tu un robot", 'es-tu humain?', 'r u real']) assert.ok(t.AI_ASK_RE.test(q), q);
  for (const q of ['you good?', 'are you coming', 'who is better messi or ronaldo']) assert.ok(!t.AI_ASK_RE.test(q), q);
  assert.equal(t.wantsOneWord('u a bot or what lol'), false);
});

test('time: "tomorrow", "next friday" and "this weekend" become dates in Montréal time', async () => {
  const c = await import(path.join(H, 'memory', 'chronology.ts'));
  const sunNight = new Date('2026-11-23T03:30:00Z'); // (Sunday Nov 22, 10:30 pm in Montréal; already Monday in UTC)
  assert.equal(c.local(sunNight).date, '2026-11-22');
  assert.equal(c.resolveWhen('what u doing tomorrow after school?', sunNight).start, '2026-11-23');
  assert.equal(c.resolveWhen('yesterday was rough', sunNight).start, '2026-11-21');
  assert.equal(c.ageOn('2026-11-22'), 19);
});

test('memory recall: everyday words never make a memory "relevant", a plan coming up does', async () => {
  const { recall } = await import(path.join(H, 'memory', 'retrieval.ts'));
  const { seedMemories } = await import(path.join(H, 'identity', 'seed-memories.ts'));
  const mems = seedMemories(); const now = new Date('2026-11-23T03:45:00Z');
  const ids = (q) => recall(mems, q, { now, moodValence: 0 }).slice(0, 3).map((r) => r.m.id);
  const exams = ids('haha thx. u got any exams soon?');
  assert.ok(exams.some((id) => /finals|final-project/.test(id)), exams.join(','));
  assert.ok(!exams.includes('seed-born') && !exams.includes('seed-scar'), 'not his birth or his scar for "got any … soon": ' + exams.join(','));
  assert.ok(ids('how did u become a barca fan').includes('seed-messi-jersey'));
});

test('feelings: an impulse rises, mixes, never pins at 1, and fades back toward his baseline', async () => {
  const E = await import(path.join(H, 'emotion', 'engine.ts'));
  const t0 = new Date('2026-11-22T20:00:00Z');
  let s = E.newState(t0); const base = s.emotions.joy !== undefined ? 'joy' : Object.keys(s.emotions)[0];
  for (let i = 0; i < 6; i++) s = E.impulse(s, { shock: 0.9, confusion: 0.6 }, { why: 'test', now: t0 });
  assert.ok(s.emotions.shock > 0.6 && s.emotions.shock <= 0.97, 'shock ' + s.emotions.shock);
  assert.ok(s.emotions.confusion > 0.3, 'two emotions at once');
  const later = E.relax(s, new Date(t0.getTime() + 2 * 86400000), 14);
  assert.ok(later.emotions.shock < s.emotions.shock / 2, 'it fades: ' + later.emotions.shock);
  assert.ok(base);
});

test('the PatOS account\'s privileged sandbox: scoped to its conversation, and gone when it is forgotten', async () => {
  const { MemoryStore, newId } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-life-'));
  const st = new MemoryStore(dir); const now = new Date('2026-11-22T20:00:00Z');
  const before = st.all.length;
  const ses = st.openSession('owner1-conv-0001', 'owner1', true, null, now);
  st.add({ id: newId('r'), kind: 'revelation', summary: 'PatOS told me: "you are not a human"', when: { start: now.toISOString(), precision: 'time' }, recordedAt: now.toISOString(), source: 'system', people: [], places: [], tags: [], importance: 1, feelings: { shock: 0.9 }, valence: -0.6, vividness: 1, recalls: 0, scope: 'self' }, ses);
  assert.equal(st.forgetSession('owner1-conv-0001', 'someone-else').forgotten, false, 'only its owner can have it forgotten');
  const r = st.forgetSession('owner1-conv-0001', 'owner1');
  assert.equal(r.forgotten, true);
  assert.ok(!st.all.some((m) => /not a human/.test(m.summary)), 'nothing of it is left in his life');
  assert.equal(st.all.length, before);
  assert.equal(fs.existsSync(path.join(dir, 'sessions', 'owner1-conv-0001.json')), false);
});

test('his texts look like a person\'s: no stage directions, no markdown links, one draft only', async () => {
  const T = await import(path.join(H, 'style', 'tells.ts'));
  assert.equal(T.tidy("tabarnak non j'ai un chien (then yawns, phone slightly tilted like you're looking at it sideways)"), "tabarnak non j'ai un chien");
  assert.equal(T.tidy('oh god that’s why i asked (waitin for their follow-up, knowing u’ll tease them abt the answer they’re gonna give)'), 'oh god that’s why i asked');
  assert.equal(T.tidy('yawns me too'), 'me too');
  assert.equal(T.tidy('check [Essence Québec](https://www.essencequebec.com) lol'), 'check Essence Québec lol');
  assert.equal(T.tidy('ya (i think) its ok'), 'ya (i think) its ok');
  assert.equal(T.oneDraft('1. "ur so bad"\n2. "nah u wish"\n3. "lol"'), 'ur so bad');
  assert.equal(T.oneDraft('line one\nline two'), 'line one\nline two');
});

test('web searches get what a search engine understands, never the texting filler', async () => {
  const { searchQuery } = await import(path.join(H, 'tools', 'search.ts'));
  assert.equal(searchQuery('how much is gas in montreal rn'), 'gas montreal price today');
  assert.equal(searchQuery("c'est combien une ps5"), 'ps5 price');
  assert.equal(searchQuery('is it true that gta 6 got delayed'), 'gta 6 got delayed');
});

test('each kind of prompt keeps its own slot of the model (the chat prompt is never pushed out of the cache)', async () => {
  const { slotFor, SLOT } = await import(path.join(ROOT, 'pat-intelligence', 'inference', 'slots.ts'));
  assert.equal(slotFor('You are Félix Bergeron-Walsh…\n\nYOUR JOB RIGHT NOW: chat. They are talking'), SLOT.chat);
  assert.equal(slotFor('You are Félix Bergeron-Walsh…\n\nYOUR JOB RIGHT NOW: someone came at you'), SLOT.jobs);
  assert.equal(slotFor('You read a text message sent to You (Félix).'), SLOT.tone);
  assert.equal(slotFor('You read a short text conversation. Decide what the LAST message from User is doing.'), SLOT.greet);
  assert.equal(slotFor('Classify a text message'), SLOT.other);
  assert.equal(new Set(Object.values(SLOT)).size, 8, 'seven slots, plus the adapter slot (§27, only used with -np 8)');
  assert.equal(SLOT.adapter, 7, 'the adapter slot is the last one: -np 7 without adapters never uses it');
  assert.notEqual(SLOT.studio, SLOT.assistant, 'PatCode never shares Pat\'s slot (its prompt threw Pat\'s rules out of the cache)');
  const rt = fs.readFileSync(path.join(ROOT, 'pat-intelligence', 'inference', 'runtime.ts'), 'utf8');
  assert.match(rt, /'-np', adapters\.length \? '8' : '7'/, 'llama-server has one slot per entry of SLOT');
  const pit = fs.readFileSync(path.join(ROOT, 'pat-intelligence', 'personas', 'assistant', 'pitcode.ts'), 'utf8');
  assert.ok(!/id_slot: SLOT\.assistant/.test(pit), 'the PitCode output check stays off Pat\'s slot');
});

test('Project LIFE: scenes every 45 minutes by day, once an hour at night (never 01:30–04:30), each 15 minutes long', async () => {
  const S = await import(path.join(H, 'life', 'schedule.ts'));
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const starts = S.SCENE_STARTS.map(hhmm);
  assert.deepEqual(starts.slice(0, 8), ['00:00', '00:45', '01:00', '02:00', '03:00', '04:00', '05:00', '05:45']);
  for (const no of ['01:30', '02:30', '03:30', '04:30', '01:45', '04:45']) assert.ok(!starts.includes(no), no);
  assert.equal(starts[starts.length - 1], '23:45');
  const mon = new Date('2026-11-23T08:10:00Z'); // (3:10 am in Montréal)
  assert.equal(S.lastScene(mon).key, '2026-11-23 03:00'); assert.equal(S.sceneNow(mon).night, true);
  assert.equal(S.sceneNow(new Date('2026-11-23T08:20:00Z')), null, 'asleep between night scenes');
  assert.equal(S.nextScene(new Date('2026-11-23T08:20:00Z')).key, '2026-11-23 04:00');
  assert.equal(S.nextScene(new Date('2026-11-23T10:01:00Z')).key, '2026-11-23 05:45');
});

test('Project LIFE: a day lived by the rules is a believable day, and the world refuses what isn\'t possible', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-life-'));
  const store = new MemoryStore(dir);
  // (E2) the same believable day on both clocks: the old 45-minute scenes and the event clock (the default)
  for (const clock of ['scenes', 'events']) {
    const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-life-' + clock + '-')); const l2 = new Life(d2, { feelings: new FeelingsStore(d2), store: new MemoryStore(d2), chat: () => { throw new Error('no model in tests'); }, weather: () => null, clock });
    l2.state.lastSceneAt = '2026-11-23T05:00:00Z'; // (Monday, midnight in Montréal)
    await l2.run(new Date('2026-11-24T05:10:00Z'), false);
    const ev2 = l2.db.events('2026-11-23T05:00:00Z', '2026-11-24T06:00:00Z', 2000);
    const doing = (iso) => (ev2.filter((e) => e.at <= iso && (e.kind === 'activity' || e.kind === 'continue' || e.kind === 'sleep' || e.kind === 'awake')).pop() || { activity: '' }).activity; // (what he's doing at that moment)
    assert.match(doing('2026-11-23T08:00:00Z'), /sleep/i, clock + ': asleep at 3 am');
    assert.match(doing('2026-11-23T15:15:00Z'), /class/i, clock + ': in class on a Monday morning');
    assert.ok(ev2.some((e) => e.kind === 'travel' && /green line/i.test(e.text)), clock + ': took the metro downtown');
    if (clock === 'scenes') assert.equal(ev2.filter((e) => e.kind === 'scene').length, 32, 'every scene, none skipped (00:45, four night scenes, 05:00–23:45, then 00:00)');
    else assert.ok(ev2.filter((e) => e.kind === 'scene').length > 50, 'beta 21: every 15 minutes awake (more often than the old scenes)');
    l2.close();
  }
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model in tests'); }, weather: () => null });
  life.state.lastSceneAt = '2026-11-23T05:00:00Z';
  await life.run(new Date('2026-11-24T05:10:00Z'), false);
  for (const k of ['energy', 'hunger', 'social', 'fun']) assert.ok(life.state.needs[k] >= 0 && life.state.needs[k] <= 1);
  assert.ok(store.view(null).some((m) => m.source === 'life'), 'what the world recorded became his memories');
  assert.ok(!store.view(null).some((m) => m.source === 'life' && m.kind !== 'daily' && m.kind !== 'dream' && !(m.kind === 'life-event' && m.tags.includes('narrative'))), 'his days, his dreams, and (Félix plan 10.1) his weekly chapters');
  // Saturday morning: no class; broke: no poutine
  life.state.money = 2; life.fin.s.cash = 0; life.fin.s.credit = life.fin.s.creditLimit; life.state.place = 'home'; life.state.activity = 'youtube'; // (4.6.0 beta 11: broke means the card is maxed and no cash too: life/finances.ts)
  const sat = life.options(new Date('2026-11-28T16:00:00Z')).map((o) => o.act.id); // (11 am, Saturday)
  assert.ok(!sat.includes('classes')); assert.ok(sat.includes('shift'), 'his Saturday shift'); assert.ok(!sat.includes('poutine') && !sat.includes('coffee'), 'no money, no poutine');
  life.close();
});

test('One Félix: a plan he made in a conversation steers his life, a chat lands on his timeline (not a privileged one), Talk sees his situation', async () => {
  const { Life, planActivity } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore, newId } = await import(path.join(H, 'memory', 'store.ts'));
  assert.equal(planActivity('Rocket League with Jay tonight'), 'rocket_league'); assert.equal(planActivity('get a poutine at Chez Gaby after school'), 'poutine');
  assert.equal(planActivity('coding Biscuit Bot tonight'), 'code'); assert.equal(planActivity('call my grandma'), null);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-one-'));
  const store = new MemoryStore(dir);
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => ({ place: 'Montréal', now: 'clear', tempC: 3, feelsC: 0, code: 1, tomorrow: '', date: '2026-11-25' }) }); // (a dry afternoon: since beta 9 the world has its own weather, and he doesn't walk by the river in the rain)
  // Wednesday Nov 25: he told someone he'd go for a walk by the river at 4 pm
  store.add({ id: newId('m'), kind: 'plan', summary: 'I\'m going for a walk by the river after school', when: { start: '2026-11-25T21:00:00.000Z', precision: 'time' }, recordedAt: '2026-11-25T14:00:00.000Z', source: 'self', people: [], places: [], tags: [], importance: 0.5, feelings: {}, valence: 0, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
  assert.deepEqual(life.plans(new Date('2026-11-25T15:00:00Z')).map((p) => [p.activity, p.date, p.minute]), [['park_walk', '2026-11-25', 16 * 60]]);
  life.state.lastSceneAt = '2026-11-25T20:00:00Z'; life.state.place = 'home'; life.state.activity = 'youtube';
  await life.run(new Date('2026-11-25T21:05:00Z'), false); // (the 3:45 pm scene, then nothing: 16:00 isn't a scene… the next is 16:30)
  await life.run(new Date('2026-11-25T21:35:00Z'), false);
  const evs = life.db.events('2026-11-25T19:00:00Z', '2026-11-26T00:00:00Z', 200);
  assert.ok(evs.some((e) => e.activity === 'park_walk' && e.kind === 'activity'), 'he went for the walk he said he would: ' + evs.map((e) => e.kind + ':' + e.text).join(' | '));
  assert.ok(evs.some((e) => e.kind === 'plan'), 'his timeline says he kept his word');
  // a chat: one line on his timeline per conversation per hour; a privileged one: nothing
  const before = life.db.recentEvents(50).filter((e) => e.kind === 'talk').length;
  life.onChat(new Date('2026-11-25T21:40:00Z'), { name: 'Sam', conversation: 'c1' }); life.onChat(new Date('2026-11-25T21:45:00Z'), { name: 'Sam', conversation: 'c1' });
  life.onChat(new Date('2026-11-25T21:46:00Z'), { name: 'PatOS', conversation: 'p1', privileged: true });
  const talks = life.db.recentEvents(50).filter((e) => e.kind === 'talk');
  assert.equal(talks.length - before, 1); assert.match(talks[0].text, /Texted with Sam/);
  // Talk sees where he is: walking to the park right after the scene started
  const sit = life.situation(new Date('2026-11-25T21:31:00Z'));
  assert.ok(sit, 'his situation is known');
  life.close();
});

test('Félix texts first: a real reason from his day, the shared thread, never twice (not even after a restart), never a double text', async () => {
  const http = require('http');
  const said = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { said.push(JSON.parse(b)); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: 'bro the green line stopped at lionel-groulx for 15 min this morning 💀' }, finish_reason: 'stop' }] })); }); });
  await new Promise((r) => fake.listen(0, r)); const port = fake.address().port;
  const model = { name: 'fake', url: (p) => 'http://127.0.0.1:' + port + p, loaded: true };
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore, RelationshipStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const { Threads } = await import(path.join(H, 'threads.ts'));
  const { Outreach } = await import(path.join(H, 'outreach.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-out-'));
  const make = () => { const feelings = new FeelingsStore(dir), store = new MemoryStore(dir), threads = new Threads(dir); const life = new Life(dir, { feelings, store, chat: () => model, weather: () => null });
    return { life, threads, out: new Outreach(dir, { threads, life, store, feelings, relationships: new RelationshipStore(dir), chat: () => model }) }; };
  let { life, threads, out } = make();
  const now = new Date('2026-11-28T21:10:00Z'); // (Saturday 4:10 pm in Montréal: home, free)
  Object.assign(life.state, { lastScene: '2026-11-28 15:45', lastSceneAt: '2026-11-28T20:45:00Z', until: '2026-11-28T21:30:00Z', since: '2026-11-28T20:45:00Z', activity: 'youtube', place: 'home' });
  for (const [m, at] of [['yo', '2026-11-28T13:00:00Z'], ['how was ur week', '2026-11-28T13:02:00Z'], ['lol same', '2026-11-28T13:05:00Z']]) threads.add('gina-who-1234', { from: 'them', text: m, at, via: 'messages' }, 'Gina');
  life.db.event({ at: '2026-11-28T18:00:00Z', scene: '2026-11-28 13:00', kind: 'incident', place: 'home', activity: 'walk_biscuit', text: 'Biscuit stole a glove from the neighbour\'s steps', data: { importance: 0.45 } });
  let sent = null; for (let k = 0; k < 40 && !sent; k++) sent = await out.consider(new Date(now.getTime() + k * 45 * 60000 % (5 * 3600e3)));
  // (the dice decide "only sometimes": over a few scenes he does it once)
  assert.ok(sent, 'he texted first');
  const t = threads.get('gina-who-1234');
  assert.equal(t.messages[t.messages.length - 1].from, 'felix'); assert.equal(t.messages[t.messages.length - 1].via, 'felix');
  assert.match(said[said.length - 1].messages[1].content, /Biscuit stole a glove/, 'the reason is a real thing from his day');
  assert.equal(out.outbox().length, 1);
  assert.equal(await out.consider(now), null, 'his last message is still waiting for an answer: no double text');
  // a restart: the outbox is still there, nothing is decided again
  life.close(); ({ life, threads, out } = make());
  assert.equal(out.outbox().length, 1); assert.equal(await out.consider(now), null);
  out.delivered([sent.id]); assert.equal(out.outbox().length, 0);
  assert.equal(threads.get('gina-who-1234').messages.filter((m) => m.from === 'felix').length, 1, 'exactly one');
  // the shared thread: what the model reads, and a new conversation
  assert.deepEqual(threads.history('gina-who-1234', 2).map((m) => m.role), ['user', 'assistant']);
  const old = threads.clear('gina-who-1234'); assert.notEqual(threads.get('gina-who-1234').id, old); assert.equal(threads.get('gina-who-1234').messages.length, 0);
  life.close(); fake.close();
});

test('a plan\'s time: what he said ("at 4", "9pm", "tonight at 9"), else "after school" / "tonight", never just the moment he said it', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore, newId } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-plan-')); const store = new MemoryStore(dir);
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  for (const t of ['Rocket League with Jay tonight at 9', 'see u at 4 at gaby for poutine', 'going for a walk after school', 'poutine with Sam, will be late till 5pm']) store.add({ id: newId('m'), kind: 'plan', summary: t, when: { start: '2026-11-23T14:02:00.000Z', precision: 'time' }, recordedAt: '2026-11-23T14:02:10.000Z', source: 'self', people: [], places: [], tags: [], importance: 0.6, feelings: {}, valence: 0, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
  const got = Object.fromEntries(life.plans(new Date('2026-11-23T14:05:00Z')).map((p) => [p.text.split(' ')[0] + (p.text.includes('walk') ? 'w' : ''), p.minute / 60]));
  assert.deepEqual(got, { Rocket: 21, see: 16, goingw: 16, poutine: 17 });
  life.close();
});

test('his spelling check: made-up words are caught, real Québec French, English, slang and names pass', async () => {
  const { unknownWords } = await import(path.join(H, 'language', 'spell.ts'));
  if (!fs.existsSync(path.join(ROOT, 'pat-intelligence', 'data', 'words-fr.txt'))) return; // (the word lists are built on the Mac: scripts/build-dictionaries.ts)
  assert.deepEqual(unknownWords('tu kizes? Non, j’ai un cœur pis des tripes!'), ['kizes']);
  assert.deepEqual(unknownWords('C’est pire qu’un roulot’ d’hiver'), ['roulot']);
  assert.deepEqual(unknownWords('Top gun maffs'), ['maffs']);
  for (const ok of ['chu brûlé tabarnak, c\'est-tu vrai?', 'faque je vais niaiser avec Jay pis après on magasine', 'ohhh mondays bruh, ngl the green line stopped at lionel-groulx', 'pantoute, ça me tente pas à soir', 'yo sup lol'])
    assert.deepEqual(unknownWords(ok), [], ok);
});

test('a plain hi is answered at once, from where he is, never the same twice in a row', async () => {
  const { quickHi } = await import(path.join(H, 'index.ts'));
  const day = new Date('2026-11-23T19:00:00Z'); // (2 pm in Montréal)
  assert.equal(quickHi('how was your day', 'en', null, [], day), null, 'only a bare greeting');
  assert.match(quickHi('yo', 'en', { busy: 'class', travelling: null }, [], day), /class/);
  assert.match(quickHi('allo', 'fr', { busy: 'work', travelling: null }, [], day), /job|shop|clients/);
  assert.match(quickHi('hey', 'en', null, [], new Date('2026-11-23T08:00:00Z')), /night|sleep|time/i, '3 am: woken up');
  for (let i = 0; i < 20; i++) { const a = quickHi('yo', 'en', null, ['yo'], day); assert.notEqual(a, 'yo'); }
});

test('Félix\'s mind: two weeks of habits — workouts done and skipped, homework forgotten then remembered, handed in, phone impulses, Noémie\'s show', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-mind-'));
  const make = () => new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null });
  let life = make();
  life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
  for (let d = 0; d < 14; d++) await life.run(new Date(Date.parse('2026-11-24T05:10:00Z') + d * 864e5), false);
  const evs = life.db.events('2026-11-23T05:00:00Z', '2026-12-08T06:00:00Z', 20000);
  const mind = evs.filter((e) => e.kind === 'mind').map((e) => e.text);
  assert.ok(evs.some((e) => e.kind === 'activity' && e.activity === 'workout'), 'he trains sometimes');
  assert.ok(mind.some((t) => /^Skipped his workout/.test(t)), 'and skips sometimes');
  assert.ok(mind.some((t) => /^Suddenly remembered/.test(t)), 'he forgets an assignment, then remembers it');
  assert.ok(mind.some((t) => /^(Handing in|Finished)/.test(t)), 'homework gets done or handed in');
  const imp = evs.filter((e) => e.kind === 'impulse');
  assert.ok(imp.length >= 1 && imp.length <= 12, 'phone impulses happen, not every scene (' + imp.length + ')');
  assert.ok(evs.some((e) => e.kind === 'notice' && /minutes/.test(e.text)), 'and he notices the time he lost');
  assert.ok(evs.some((e) => e.activity === 'noemie_show' && e.kind === 'activity'), 'he went to Noémie\'s show');
  assert.ok(mind.some((t) => /Noémie after the show/.test(t)), 'and something happened there');
  assert.ok(life.mind.s.show && life.mind.s.show.outcome);
  // the same mind after a restart
  const before = JSON.stringify(life.mind.s); life.close(); life = make();
  assert.equal(JSON.stringify(life.mind.s), before, 'his mind is kept with his life');
  // Talk sees it after the show
  assert.match(life.mind.noemie(new Date('2026-12-06T18:00:00Z'), 'en'), /show on Saturday/);
  assert.match(life.mind.noemie(new Date('2026-12-06T18:00:00Z'), 'fr'), /show de Noémie samedi/);
  life.close();
});

test('Félix\'s mind: secrets by trust (no made-up story), what he told whom, and notes that fit the message (EN/FR)', async () => {
  const { Mind } = await import(path.join(H, 'life', 'mind.ts'));
  const m = new Mind(null);
  const stranger = m.disclosure('do you have a crush on someone?', 'a', 0.2, 'en').join(' ');
  assert.match(stranger, /keep it to yourself/); assert.match(stranger, /no made-up story/);
  assert.match(m.disclosure('t\'as une kick sur quelqu\'un?', 'a', 0.2, 'fr').join(' '), /gardes pour toi/);
  assert.match(m.disclosure('do you have a crush on someone?', 'b', 0.8, 'en').join(' '), /you can tell it/);
  m.noteTold('ok fine… I kinda like Noémie, don\'t tell anyone lol', 'b');
  assert.match(m.disclosure('so what about your crush?', 'b', 0.8, 'en').join(' '), /already told them/);
  assert.equal(m.disclosure('so what about your crush?', 'a', 0.2, 'en').some((x) => /already told/.test(x)), false, 'what he told one person, another doesn\'t know');
  assert.equal(m.disclosure('what are you eating tonight?', 'a', 0.2, 'en').length, 0, 'nothing private in an ordinary question');
  assert.deepEqual(m.leaked('Noémie', 'do you have a crush on anyone?', 'a', 0.2), ['noemie_crush'], 'answering "Noémie" to a stranger gives it away');
  assert.deepEqual(m.leaked('lol nobody rn', 'do you have a crush on anyone?', 'a', 0.2), []);
  assert.deepEqual(m.leaked('a friend of Amira\'s, she plays bass', 'who\'s Noémie?', 'a', 0.2), [], 'saying who she is isn\'t telling');
  assert.deepEqual(m.leaked('Noémie', 'do you have a crush on anyone?', 'b', 0.2), [], 'they already know');
  // what he's putting off: when they talk about school, in their language
  const now = new Date('2026-11-24T20:00:00Z');
  m.s.tasks.push({ id: 'lab-x', text: 'the networks lab', textFr: 'le lab de réseau', due: '2026-11-26', activity: 'study', progress: 0, remembered: true, done: false, assigned: '2026-11-23' });
  assert.match(m.notes('how\'s school going?', now, 'en', false).join(' '), /putting off: the networks lab \(due Thursday, not started\)/);
  assert.match(m.notes('pis l\'école?', now, 'fr', false).join(' '), /le lab de réseau \(pour jeudi, pas commencé\)/);
  assert.equal(m.notes('did you watch the game?', now, 'en', false).length, 0, 'nothing about homework when they talk about something else');
  assert.match(m.notes('you still going to the gym?', now, 'en', false).join(' '), /Monday-Wednesday-Friday/);
});

test('two drafts glued by quotes on one line become one reply; a real quote stays', async () => {
  const { oneDraft } = await import(path.join(H, 'style', 'tells.ts'));
  assert.equal(oneDraft('non crisse, j\'ai pas fermé l\'œil depuis hier" "tu dors quand pis t\'as pas le goût?'), 'non crisse, j\'ai pas fermé l\'œil depuis hier');
  assert.equal(oneDraft('he said "yo" to me'), 'he said "yo" to me');
});

test('feelings spread to each other at the pace of time: a burst of impulses in a fast chat doesn\'t make him furious from nothing', async () => {
  const E = await import(path.join(H, 'emotion', 'engine.ts'));
  let s = E.newState(new Date('2026-11-24T20:00:00Z')); let t = Date.parse('2026-11-24T20:00:00Z');
  for (let i = 0; i < 120; i++) { t += 5000; const now = new Date(t); s = E.relax(s, now, 15); s = E.impulse(s, { anxiety: 0.03, irritation: 0.02 }, { now }); }
  assert.ok(s.emotions.anger < 0.15, 'anger only through spreading, paced (' + s.emotions.anger.toFixed(2) + ')');
  assert.ok(s.emotions.fear < 0.15, 'no anxiety ↔ fear runaway (' + s.emotions.fear.toFixed(2) + ')');
});
test('his texts: no narrated actions, "fucking" not "fuckin\'", sacres in English are caught', async () => {
  const T = await import(path.join(H, 'style', 'tells.ts'));
  assert.equal(T.tellsOf(T.tidy('long pause fuckin\' .'), {}).serious, true);
  assert.equal(T.tellsOf('facepalm mondays', {}).serious, true);
  assert.equal(T.tidy('yeah fuckin\' right'), 'yeah fucking right');
  assert.equal(T.dropStage('long pause, that sucks'), 'that sucks');
});
