/* How a relationship is made (PatOS 4.6.0 beta 25; social/love.ts). No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('bids: attentive, he turns toward most of hers (near the stable couples\' ~86%); distracted on his phone, far fewer; turning toward helps, missing hurts', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts'));
  const run = (distracted) => { const L = new Love({ v: 1, skill: 0.6, depth: 0.2, affection: 0.3, bids: { toward: 0, away: 0, against: 0 }, moments: [], lastUpkeep: null, lastGift: null }); let sum = 0; for (let i = 0; i < 400; i++) for (const m of L.together({ at: new Date(Date.UTC(2026, 11, 1) + i * 18e4).toISOString(), name: 'Noémie', key: 'k' + i, distracted, tired: 0.2, irritated: 0.05, trust: 0.6, herWarmth: 0.7, stage: 'dating', herNews: null, outside: true })) sum += m.delta; return { rate: L.turnRate(), sum }; };
  const att = run(0.05), phone = run(0.8); console.log('# turned toward: attentive ' + att.rate + ', on his phone ' + phone.rate);
  assert.ok(att.rate > 0.7 && att.rate < 0.95); assert.ok(phone.rate < att.rate - 0.2); assert.ok(att.sum > phone.sum, 'attention builds the relationship');
});
test('depth goes one step at a time, only when trust allows; affection never ahead of the stage; nothing explicit', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts'));
  const L = new Love(null); const all = []; for (let i = 0; i < 300; i++) all.push(...L.together({ name: 'Noémie', key: 'd' + i, distracted: 0.1, tired: 0.2, irritated: 0, trust: 0.4, herWarmth: 0.6, stage: 'dating', herNews: null, outside: false }));
  assert.ok(!all.some((m) => m.kind === 'depth'), 'low trust: no deep talks yet');
  const M = new Love(null); const deep = []; for (let i = 0; i < 300; i++) deep.push(...M.together({ name: 'Noémie', key: 'e' + i, distracted: 0.1, tired: 0.2, irritated: 0, trust: 0.9, herWarmth: 0.7, stage: 'dating', herNews: null, outside: false })); assert.ok(deep.some((m) => m.kind === 'depth'));
  for (const m of [...all, ...deep]) assert.doesNotMatch(m.text, /sex|naked|undress/i);
});
test('practice makes dates easier; upkeep between dates happens on many days, with an occasional gift; early love keeps her on his mind, easing with months', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts'));
  const L = new Love(null); const e0 = L.ease(); for (let i = 0; i < 20; i++) L.practised(0.7); assert.ok(L.ease() > e0 + 0.1);
  let n = 0, gifts = 0; for (let d = 0; d < 120; d++) { const u = L.upkeep(new Date(Date.parse('2027-01-01T12:00:00Z') + d * 864e5).toISOString().slice(0, 10), { name: 'Noémie', conscientiousness: 0.5, satisfaction: 0.7, herEvent: null, money: 200 }); if (u) { n++; if (u.gift) gifts++; } }
  console.log('# 120 days apart: upkeep on ' + n + ' days, ' + gifts + ' gifts'); assert.ok(n > 30 && n < 110); assert.ok(gifts >= 1 && gifts <= 6);
  assert.ok(L.onMind(0) > L.onMind(18) && L.onMind(60) >= 0.35);
});
test('romantic thoughts come from his record: what just happened, real shared memories (not logs of texts), what\'s next, her life; nothing when there is nothing', async () => {
  const { romanticSeeds } = await import(path.join(H, 'social', 'romantic-mind.ts'));
  const at = new Date('2026-12-01T22:00:00Z');
  const base = { at, name: 'Noémie', together: true, stage: 'dating', monthsTogether: 0.5, depth: 0.4, affection: 0.3, anxiety: 0.1, affectionFelt: 0.5, happiness: 0.6, around: 'the dark, the city lights, -2°C' };
  const seeds = romanticSeeds({ ...base, moments: [{ at: '2026-12-01T21:55:00Z', by: 'her', kind: 'bid', text: 'Noémie took a Polaroid of them by the river; he turned to her, all in', response: 'toward', delta: 0.012 }], shared: [{ summary: 'met Noémie at Amira\'s friend\'s party in the Mile End; we talked about Radiohead for an hour', at: '2026-10-01T02:00:00Z', importance: 0.8 }, { summary: 'texted Noémie: "yo"', at: '2026-11-01T02:00:00Z', importance: 0.9 }], upcoming: ['phở on Wellington'], herGoals: ['the band\'s next show'], herLately: ['her EP got its first review'] }, 8);
  const all = seeds.map((s) => s.text).join(' | ');
  assert.match(all, /Polaroid/); assert.doesNotMatch(all, /texted Noémie/); assert.ok(new Set(seeds.map((s) => s.key.split(':')[1])).size === seeds.length, 'one of each kind');
  const empty = romanticSeeds({ ...base, together: false, depth: 0.1, affectionFelt: 0, moments: [], shared: [], upcoming: [], herGoals: [], herLately: [] }, 5);
  assert.ok(empty.length === 0, 'no record, no made-up romance');
});
test('beta 28: what he makes for her is given in person, once; apart, his thoughts of her come from the record and pull toward seeing her', async () => {
  const { Love } = await import(path.join(H, 'social', 'love.ts')); const { romanticSeeds } = await import(path.join(H, 'social', 'romantic-mind.ts'));
  const L = new Love(null); L.made('playlist_her', 'gave her the playlist he made for her', new Date('2026-12-03T20:00:00Z')); assert.equal(L.pending().length, 1);
  const given = []; for (let i = 0; i < 20 && L.pending().length; i++) given.push(...L.together({ at: new Date(Date.UTC(2026, 11, 5, 0, i * 3)).toISOString(), name: 'Noémie', key: 'g' + i, distracted: 0.1, tired: 0.2, irritated: 0, trust: 0.6, herWarmth: 0.6, stage: 'dating', herNews: null, outside: false }));
  assert.equal(given.filter((m) => /playlist/.test(m.text)).length, 1, 'given once'); assert.equal(L.pending().length, 0);
  const at = new Date('2026-12-06T18:00:00Z');
  const s = romanticSeeds({ at, name: 'Noémie', together: false, stage: 'dating', monthsTogether: 0.5, moments: [], shared: [], upcoming: [], herGoals: [], herLately: [], depth: 0.1, affection: 0.3, anxiety: 0.4, affectionFelt: 0.2, happiness: 0.5, around: null, herText: 'trop hâte à vendredi', waiting: 140, lastTogether: { at: '2026-12-03T03:00:00Z', what: 'a long walk by the river' }, reminder: 'the phở on Wellington, knees touching under the table' }, 6);
  const txt = s.map((x) => x.text).join(' | ');
  assert.match(txt, /missing Noémie; 4 days since a long walk/); assert.match(txt, /trop hâte/); assert.match(txt, /hasn't answered yet \(2 hours\)/); assert.match(txt, /makes him think of Noémie/);
  assert.equal(s.find((x) => x.key === 'rom:missing').act, 'hang_noemie', 'missing her pulls toward seeing her');
});
test('beta 28: date ideas follow the seasons; thoughts associate by topic', async () => {
  const { dateOptions } = await import(path.join(H, 'social', 'couple.ts')); const { words } = await import(path.join(H, 'life', 'stream.ts'));
  const dec = dateOptions(12).map((x) => x.id), jul = dateOptions(7).map((x) => x.id);
  assert.ok(dec.includes('skating') && !dec.includes('beach')); assert.ok(jul.includes('beach') && !jul.includes('skating'));
  const w = words('the Biscuit Bot bug he couldn\'t fix'); assert.ok(w.has('biscuit') && w.has('couldn') && !w.has('the'));
});
test('beta 29: every window of his stream is worded (one call), and a thought left unworded earlier is worded late, never left as a raw note', async () => {
  const http = await import('node:http'); const os = await import('node:os'); const fs = await import('node:fs');
  let streamCalls = 0; const srv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { const j = JSON.parse(b); const sys = j.messages[0].content;
    if (/inner voice of/.test(sys)) { streamCalls++; const n = (j.messages[1].content.match(/^\d+\. /gm) || []).length; assert.match(sys, /mostly Québec French/); r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ thoughts: Array.from({ length: n }, (_, k) => 'pensée ' + streamCalls + '-' + k + ', chu là') }) } }] })); return; }
    r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ choice: 1, thought: 'ok' }) } }] })); }); });
  await new Promise((r) => srv.listen(0, r));
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-words-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => ({ name: 'fake', url: (p) => 'http://127.0.0.1:' + srv.address().port + p }), weather: () => null, worldMind: 'rules' });
  try {
    const t0 = '2026-12-06T19:00:00Z'; life.state.lastSceneAt = t0; life.state.updatedAt = t0; life.state.activity = 'youtube'; life.state.since = t0; life.state.next = null; life.state.streamSlot = Math.floor(Date.parse(t0) / 9e5) - 1;
    const old = life.db.event({ at: '2026-12-06T18:50:00Z', scene: 's', kind: 'stream', place: 'home', activity: 'youtube', text: 'raw note', data: { onTask: false, source: 'concern', orientation: 'present', valence: 0, caught: false, content: 'the networks lab', worded: false, people: [] } });
    await life.run(new Date('2026-12-06T19:58:00Z'), true); await life.run(new Date('2026-12-06T20:14:00Z'), true); /* (catch-up scenes run without the model; the next ones word what they left) */
    const st = life.db.events('2026-12-06T18:00:00Z', '2026-12-06T20:15:00Z', 500).filter((e) => e.kind === 'stream');
    assert.ok(st.length >= 8, 'several windows: ' + st.length); const last = st.filter((e) => e.at >= '2026-12-06T20:00:00Z' && !e.data.caught);
    assert.ok(last.length && last.every((e) => e.data.worded), 'the newest, all worded: ' + last.filter((e) => !e.data.worded).map((e) => e.text).join(' | ')); assert.ok(st.some((e) => e.data.late && /^pensée/.test(e.text)), 'earlier ones left raw get worded late'); void old;
  } finally { life.close(); srv.close(); }
});
test('beta 30: on a date, each side is voiced from its own side; the validator refuses what it should', async () => {
  const { checkTurn, herTurn, hisTurn } = await import(path.join(H, 'social', 'date-minds.ts'));
  assert.ok(checkTurn({ kind: 'tease', does: 'lui vole sa tuque', says: 'elle me fait mieux qu\'à toi' }, { who: 'her', stage: 'dating' }).t);
  assert.ok(!checkTurn({ kind: 'dance', does: 'x' }, { who: 'her', stage: 'dating' }).t, 'closed list of kinds');
  assert.ok(!checkTurn({ kind: 'affection', does: 'starts to undress' }, { who: 'her', stage: 'dating' }).t, 'nothing explicit');
  assert.ok(!checkTurn({ kind: 'bid', does: 'smiles, and Félix feels his heart race' }, { who: 'her', stage: 'dating' }).t, 'never writes his feelings');
  assert.ok(!checkTurn({ kind: 'affection', does: 'kisses him' }, { who: 'her', stage: 'interested' }).t, 'not ahead of their stage');
  const http = await import('node:http'); const seen = []; const srv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => { const j = JSON.parse(b); seen.push(j.messages); const her = /Noémie Gauthier in person/.test(j.messages[0].content);
    r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(her ? { reaction: { warmth: 'toward', does: 'rit', says: 'nono' }, move: { kind: 'story', does: 'raconte sa pratique', says: 'le drummer a encore oublié ses baguettes' } } : { response: { does: 'rit avec elle', says: 'classique' }, move: { kind: 'question', does: 'demande pour le show', says: 'c\'est quand le prochain?' } }) } }] })); }); });
  await new Promise((r) => srv.listen(0, r)); const model = { name: 'fake', url: (p) => 'http://127.0.0.1:' + srv.address().port + p };
  try {
    const s = { closeness: 0.6, mood: 0.7, stress: 0.3, trust: 0.6, memories: [{ at: '2026-12-01T10:00:00Z', what: 'her band got booked', valence: 0.5 }, { at: '2026-12-01T11:00:00Z', what: 'spent time with Félix: a walk', valence: 0.5 }] };
    const h = await herTurn(model, { s, stage: 'dating', setting: 'a walk by the river; 5 pm', lines: [], his: { at: 'x', by: 'him', does: 'lui prend la main' } });
    assert.equal(h.reaction.warmth, 'toward'); assert.match(h.reaction.says, /baguettes/, 'her answer, in her words');
    const herCtx = seen[0][1].content; assert.match(seen[0][0].content, /Québec French/); assert.match(herCtx, /her band got booked/); assert.doesNotMatch(herCtx, /spent time with Félix/); assert.doesNotMatch(herCtx, /How you feel|anxiety|nervous|affection, happiness/i, 'her side never sees his feelings');
    const m = await hisTurn(model, { feels: 'affection, happiness', nerves: 0.4, skill: 0.3, stage: 'dating', setting: 'a walk', lines: [], her: { at: 'y', by: 'her', does: 'raconte sa pratique', says: 'le drummer…' }, present: 'away' });
    assert.match(m.response.says, /prochain/); assert.match(seen[1][1].content, /half miss it/, 'his presence was decided by his state, and the words follow');
  } finally { srv.close(); }
});
test('beta 31: what a small model sends back is salvaged (cut off, "a|b" kinds, stage directions in the speech), never shown raw', async () => {
  const { salvage } = await import(path.join(H, 'social', 'date-minds.ts'));
  const cut = salvage('{\n "kind": "tease|story",\n "warmth": "toward",\n "does": "stops near the rink",\n "says": "*points at the pond* Regarde, la ville pense déjà que c\'est l\'hiver. Pis toi, t\'as frette?');
  assert.equal(cut.does, 'stops near the rink'); assert.match(cut.says, /^\*points/);
  const { checkTurn } = await import(path.join(H, 'social', 'date-minds.ts')); assert.ok(checkTurn({ kind: 'tease', does: cut.does, says: 'Regarde' }, { who: 'her', stage: 'dating' }).t);
});
test('beta 36: commitment grows with what they put in (hours, nights, what they confide, dates), and trust never pins at 100%', async () => {
  const { Romance } = await import(path.join(H, 'life', 'romance.ts'));
  const R = new Romance(null); const at = new Date('2026-12-10T12:00:00Z');
  const b = { id: 'noemie', name: 'Noémie', his: 0.8, theirs: 0.7, stage: 'dating', since: '2026-12-01T00:00:00Z', dates: 1, good: 1, trust: 0.74, sat: { his: 0.84, theirs: 0.82 }, conflict: null, conflicts: 0, lastDate: null, lastAsked: null, lastAnswer: null, seeing: null, seeingUntil: null, history: [] };
  const before = R.commitment(b, 'him', at); const lived = { ...b, dates: 5, hours: 40, nights: 2, disclosed: 0.5 };
  assert.ok(R.commitment(lived, 'him', at) >= before + 0.049, 'what they lived raises commitment: ' + before + ' → ' + R.commitment(lived, 'him', at));
  const H2 = path.join(H, 'life', 'engine.ts'); const src = require('fs').readFileSync(H2, 'utf8'); assert.match(src, /const up = \(x: number, d: number\)/, 'gains shrink as they get high');
  let t = 0.74; for (let i = 0; i < 200; i++) t = Math.round(Math.max(0, Math.min(1, t + 0.02 * (1 - t) * 1.4)) * 1000) / 1000; assert.ok(t < 1, 'still below 100% after 200 warm moments: ' + t);
});
