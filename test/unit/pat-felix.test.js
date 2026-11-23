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
  const BAD = [/\bnexus\b/i, /casseurt/i, /\bxant\b/i, /discord\s+bot/i, /\byou(?:'re| are) (?:an? )?(?:ai|bot|assistant|language model|program)\b/i, /\bas an ai\b/i, /\bhow can i help\b(?![^.]*\bno\b)/i, /\bcreated by\b|\byour creator\b/i];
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
  assert.equal(new Set(Object.values(SLOT)).size, 6);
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
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model in tests'); }, weather: () => null });
  life.state.lastSceneAt = '2026-11-23T05:00:00Z'; // (Monday, midnight in Montréal)
  await life.run(new Date('2026-11-24T05:10:00Z'), false);
  const evs = life.db.events('2026-11-23T05:00:00Z', '2026-11-24T06:00:00Z', 2000);
  const at = (hm) => evs.filter((e) => e.scene.endsWith(hm) && (e.kind === 'activity' || e.kind === 'continue' || e.kind === 'sleep' || e.kind === 'dream' || e.kind === 'awake')).map((e) => e.activity + ':' + e.text).join(' | ');
  assert.match(at('03:00'), /sleep/i, 'asleep at 3 am');
  assert.match(at('10:15'), /class/i, 'in class on a Monday morning');
  assert.ok(evs.some((e) => e.kind === 'travel' && /green line/i.test(e.text)), 'took the metro downtown');
  assert.equal(evs.filter((e) => e.kind === 'scene').length, 32, 'every scene, none skipped (00:45, four night scenes, 05:00–23:45, then 00:00)');
  for (const k of ['energy', 'hunger', 'social', 'fun']) assert.ok(life.state.needs[k] >= 0 && life.state.needs[k] <= 1);
  assert.ok(store.view(null).some((m) => m.source === 'life'), 'what the world recorded became his memories');
  assert.ok(!store.view(null).some((m) => m.source === 'life' && m.kind !== 'daily' && m.kind !== 'dream'));
  // Saturday morning: no class; broke: no poutine
  life.state.money = 2; life.state.place = 'home'; life.state.activity = 'youtube';
  const sat = life.options(new Date('2026-11-28T16:00:00Z')).map((o) => o.act.id); // (11 am, Saturday)
  assert.ok(!sat.includes('classes')); assert.ok(sat.includes('shift'), 'his Saturday shift'); assert.ok(!sat.includes('poutine') && !sat.includes('coffee'), 'no money, no poutine');
  life.close();
});
