/* Roadmap §78.1: the other characters' bounded minds. Beliefs about Félix from what they lived, read through their own
   trust (so they can be wrong); intentions of their own that they act on or forget; plans with each other he only hears
   about if told; their beliefs shape their decisions. Light, deterministic, no model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('beliefs come from what they lived, and are read through their trust: the same broken promise, read two ways', async () => {
  const { Minds } = await import(path.join(H, 'social', 'minds.ts')); const { newCharacter } = await import(path.join(H, 'social', 'characters.ts'));
  const at = new Date('2026-12-02T20:00:00Z'); let generous = 0, harsh = 0;
  for (let i = 0; i < 40; i++) { const m = new Minds(null); const read = m.witness('jay', 'broke', new Date(at.getTime() + i * 60000), { ...newCharacter('jay'), trust: i % 2 ? 0.9 : 0.15 }, 'Rocket League at 8');
    if (i % 2) { if (/came up/.test(read)) generous++; } else if (/doesn't really care/.test(read)) harsh++; }
  assert.ok(generous > 12 && harsh > 8, 'trusting: "something came up" (' + generous + '/20); distrustful: "he doesn\'t care" (' + harsh + '/20)');
  const m = new Minds(null); const r0 = m.belief('jay', 'reliable'); m.witness('jay', 'kept', at, newCharacter('jay'), 'x'); assert.ok(m.belief('jay', 'reliable') > r0);
});

test('intentions of their own: Jay wants to play after a while apart, Noémie wants him at her show, his mom notices his short nights; they forget sometimes', async () => {
  const { Minds } = await import(path.join(H, 'social', 'minds.ts')); const { newCharacter, CHARACTER_IDS } = await import(path.join(H, 'social', 'characters.ts'));
  const chars = Object.fromEntries(CHARACTER_IDS.map((id) => [id, { ...newCharacter(id), lastWithFelix: '2026-11-25T20:00:00Z' }]));
  let jay = 0, show = 0, mom = 0;
  for (let d = 0; d < 6; d++) { const m = new Minds(null); const date = '2026-11-' + (29 + d > 30 ? '0' : '') + ''; const now = new Date(Date.parse('2026-11-29T15:00:00Z') + d * 864e5); const out = m.day(now.toISOString().slice(0, 10), now, { chars, felixShortNights: 2, showDate: '2026-12-05' });
    if (out.some((x) => x.id === 'jay' && x.change === 'formed')) jay++; if (out.some((x) => x.id === 'noemie' && /show/.test(x.intent.about))) show++; if (out.some((x) => x.id === 'mom')) mom++; void date; }
  assert.ok(jay >= 2, 'Jay ' + jay); assert.ok(show >= 1, 'Noémie ' + show); assert.ok(mom >= 2, 'mom ' + mom);
  const m = new Minds(null); m.s.minds.jay.intents.push({ id: 'ci:t', kind: 'invite', about: 'x', aboutFr: 'x', channel: 'text', created: '2026-11-29T12:00:00Z', status: 'pending' });
  let forgot = 0; for (let d = 0; d < 30; d++) { const mm = new Minds(JSON.parse(JSON.stringify(m.s))); mm.day('2026-11-' + String(30).padStart(2, '0') + d, new Date('2026-11-30T15:00:00Z'), { chars, felixShortNights: 0, showDate: null }); if (mm.s.minds.jay.intents[0].status === 'forgot') forgot++; }
  assert.ok(forgot > 0 && forgot < 30, 'Jay (not the most reliable) sometimes forgets: ' + forgot + '/30');
});

test('in LIFE: their invitations reach him and get his answer (a plan if yes), what they bring up in person happens, plans between them stay theirs', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-minds-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 21 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events('2026-11-23', '2026-12-15', 50000);
    const answers = evs.filter((e) => /^Said (yes|no) to /.test(e.text)); assert.ok(answers.length >= 2, 'he answered their invitations: ' + answers.length);
    assert.ok(life.commitments.s.items.some((c) => c.source === 'invitation') || answers.every((e) => /no to/.test(e.text)), 'a yes became a plan');
    const all = Object.values(life.minds.s.minds).flatMap((m) => m.intents); assert.ok(all.length >= 3, 'their own intentions: ' + all.length); assert.ok(all.some((x) => x.status === 'done'), 'some acted on');
    console.log('# intentions: ' + all.map((x) => x.about + ' (' + x.status + ')').join('; ').slice(0, 400) + ' | answers: ' + answers.map((e) => e.text).join('; ').slice(0, 300));
    const theirs = life.world.store.all('event').filter((e) => e.props.visibility === 'private' && (e.props.people || []).every((p) => p !== 'felix') && /Jay and Amira|His parents/.test(String(e.props.what)));
    for (const e of theirs) { const told = life.db.experiences({ limit: 10000 }).filter((x) => x.ref === e.id); for (const x of told) assert.ok(x.mode === 'told', 'he only knows it if told'); }
    assert.ok(life.summary('people').people.every((p) => p.mind && p.mind.beliefs), 'LIFE shows what they think of him');
  } finally { life.close(); }
});
