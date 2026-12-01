/* PatOS 4.6.0 beta 11: his stream of thought (life/stream.ts) and texting first (life/urges.ts). The stream's shape is
   checked against what experience-sampling research finds (minds wander about half the time, less on demanding tasks,
   more when bored or sleepy; toward the future, the past when low; worries stick with anxiety; sometimes he catches
   himself). Model behaviour, not a claim of experience. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const S = (text, source, orientation, valence, salience, key, people) => ({ text, source, orientation, valence, salience, key, people });

test('the stream\'s shape: about half off-task, less on demanding tasks, more bored or sleepy; future-leaning, past when low; sticky worries with anxiety; catching himself', async () => {
  const { sample } = await import(path.join(H, 'life', 'stream.ts'));
  const onTask = [S('the networks lab', 'task', 'present', 0, 0.5, 't1'), S('subnetting', 'task', 'present', 0, 0.4, 't2')];
  const concerns = [S('Noémie\'s show', 'plan', 'future', 0.3, 0.4, 'c1', ['noemie']), S('the finals', 'worry', 'future', -0.4, 0.5, 'c2'), S('the fight with his dad', 'memory', 'past', -0.3, 0.4, 'c3', ['dad']), S('pizza tonight', 'plan', 'future', 0.2, 0.3, 'c4')];
  const run = (act, o) => { let off = 0, n = 0, fut = 0, past = 0, caught = 0, repeats = 0; for (let i = 0; i < 400; i++) { const th = sample(act + i, new Date('2026-12-01T15:00:00Z'), { activity: act, onTask, concerns, boredom: 0.3, sleepy: 0.3, anxiety: 0.3, sadness: 0.2, control: 0.6, ...o }); let last = null; for (const x of th) { n++; if (x.caught) caught++; else if (!x.onTask) { off++; if (x.seed.orientation === 'future') fut++; if (x.seed.orientation === 'past') past++; if (last && last === x.seed.key && x.seed.source === 'worry') repeats++; last = x.seed.key; } } } return { off: off / n, fut, past, caught, repeats }; };
  const study = run('study', {}), youtube = run('youtube', {}), bored = run('study', { boredom: 0.9, sleepy: 0.8 }), sad = run('youtube', { sadness: 0.7 }), anx = run('youtube', { anxiety: 0.9 }), calm = run('youtube', { anxiety: 0.05 }), lowC = run('study', { control: 0.1 }), hiC = run('study', { control: 0.9 });
  console.log('# off-task: studying ' + study.off.toFixed(2) + ', YouTube ' + youtube.off.toFixed(2) + ', studying bored and sleepy ' + bored.off.toFixed(2) + '; future/past ' + youtube.fut + '/' + youtube.past + ' (low mood ' + sad.fut + '/' + sad.past + ')');
  assert.ok(study.off > 0.2 && study.off < youtube.off, 'demanding tasks leave less room to wander'); assert.ok(youtube.off > 0.45 && youtube.off < 0.85, 'easy ones, more than half');
  assert.ok(bored.off > study.off + 0.1, 'bored and sleepy, he wanders more');
  assert.ok(youtube.fut > youtube.past, 'the mind leans to the future'); assert.ok(sad.past / Math.max(1, sad.fut) > youtube.past / Math.max(1, youtube.fut), 'low mood tilts it to the past');
  assert.ok(anx.repeats > calm.repeats, 'anxious, worries come back again and again'); assert.ok(hiC.caught > lowC.caught, 'with good self-control he catches himself drifting more');
});

test('texting first: the urge builds from thinking about them, missing them, something to share, closeness; anxiety (most with the girl he likes) and an unanswered text hold it back', async () => {
  const { urges } = await import(path.join(H, 'life', 'urges.ts'));
  const base = { id: 'x', name: 'X', closeness: 0.7, hoursSince: 20, unanswered: 0, onMind: 0 }; const me = { loneliness: 0.3, anxiety: 0.3, confidence: 0.5, boredom: 0.3 };
  const u = (c, m = me, share = null) => urges([{ ...base, ...c }], m, share)[0].urge;
  assert.ok(u({ onMind: 0.7 }) > u({}), 'thinking about someone'); assert.ok(u({ unanswered: 1 }) < u({}) - 0.3, 'an unanswered text holds him back');
  assert.ok(u({ crush: true }, { ...me, anxiety: 0.8 }) < u({}, { ...me, anxiety: 0.8 }), 'anxious, the girl he likes is the hardest to text');
  assert.ok(u({ hoursSince: 0.5 }) < u({}) - 0.5, 'they just talked'); const s = urges([{ ...base }], me, 'a surprise quiz he blanked on')[0]; assert.match(s.why, /tell them/);
});

test('in LIFE: a stream window for every quarter hour he\'s awake, none while asleep; about half off-task; he texts people first, for his own reasons', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-stream-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 7 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events('2026-11-23T05:00:00Z', new Date(end).toISOString(), 99999); const st = evs.filter((e) => e.kind === 'stream');
    const slots = new Set(st.map((e) => Math.floor(Date.parse(e.at) / 9e5))); const off = st.filter((e) => !e.data.onTask && !e.data.caught).length / st.length;
    console.log('# stream: ' + st.length + ' thoughts in ' + slots.size + ' windows; off-task ' + off.toFixed(2) + ' (Killingsworth & Gilbert 2010: 0.47)');
    assert.ok(slots.size >= 7 * 14 * 4 * 0.8, 'about four windows an hour he\'s awake');
    { /* (beta 18: in idle moments there can be a second window in the same quarter hour; each window still lasts about three minutes) */ const byQ = new Map(); for (const x of st) { const q = Math.floor(Date.parse(x.at) / 9e5); byQ.set(q, [...(byQ.get(q) || []), Date.parse(x.at)]); } for (const ts of byQ.values()) { ts.sort((a, b) => a - b); let s0 = ts[0], prev = ts[0]; for (const t1 of [...ts.slice(1), Infinity]) { if (t1 - prev > 120000) { assert.ok(prev - s0 <= 200000, 'a window lasts about three minutes'); s0 = t1; } prev = t1; } assert.ok(ts.length <= 30); } }
    assert.ok(off > 0.3 && off < 0.62, 'about half the time, his mind is elsewhere');
    assert.ok(!st.some((e) => e.activity === 'sleep'), 'no stream while asleep');
    const firsts = evs.filter((e) => /^Felt like texting /.test(e.text)); console.log('# texting first: ' + firsts.length + ' — ' + firsts.slice(0, 3).map((e) => e.text).join(' | '));
    assert.ok(firsts.length >= 3 && firsts.length <= 7 * 6, 'he reaches out on his own, a few times a day at most');
    for (const e of firsts) { const h = Number(new Date(e.at).toLocaleString('en-CA', { timeZone: 'America/Toronto', hour: '2-digit', hour12: false })); assert.ok(h >= 8 && h <= 23, 'not in the middle of the night'); assert.match(e.text, /\((to tell them|he's been thinking|they haven't talked|just to talk)/); }
  } finally { life.close(); }
});
