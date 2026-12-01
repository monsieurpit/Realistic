/* The Creator gives more than "reach out" (PatOS 4.6.0 beta 21): an action for Félix, something to take up, a tip for
   someone else. The what is given; the how and when stay theirs. No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('classify: actions to his activities, hobbies to curiosity, "Name: …" to a tip for them; reaching someone stays an intention', async () => {
  const { classify } = await import(path.join(H, 'cognition', 'nudges.ts'));
  assert.deepStrictEqual(classify('Go to the gym'), { type: 'act', activity: 'workout', goal: 'Go to the gym' });
  assert.strictEqual(classify('Range ta chambre').activity, 'clean_room'); assert.strictEqual(classify('Start learning guitar').hobby, 'bass');
  const tip = classify('Noémie: invite him for a coffee'); assert.strictEqual(tip.type, 'tip'); assert.strictEqual(tip.who, 'noemie'); assert.strictEqual(tip.activity, 'cafe_coffee');
  assert.strictEqual(classify('Mom: talk to him about his sleep').kind, 'bring_up'); assert.strictEqual(classify('Ask Noémie out'), null); assert.strictEqual(classify('Apologize to Jay'), null);
});

test('in his life: an action becomes something he does at a free moment, his way; a tip becomes their own intention; provenance stays private', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cr-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const s0 = '2026-12-05T15:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0; await life.run(new Date('2026-12-05T15:30:00Z'), false);
    const a = life.introduce('Clean your room', { source: 'test' }, new Date('2026-12-05T15:30:00Z')); assert.strictEqual(a.kind, 'act'); assert.strictEqual(a.status, 'pending');
    const b = life.introduce('Jay: ask him to play Rocket League', { source: 'test' }, new Date('2026-12-05T15:30:00Z')); assert.strictEqual(b.kind, 'tip:invite');
    const c = life.introduce('Start learning guitar', { source: 'test' }, new Date('2026-12-05T15:30:00Z')); assert.strictEqual(life.pursuits.s.curious.id, 'bass'); void c;
    assert.ok(life.mind.s.wm.some((w) => /should clean his room/i.test(w.text)), 'on his mind, in his own terms');
    let t = Date.parse('2026-12-05T15:30:00Z'); const end = t + 3 * 864e5; while (t < end) { t += 6 * 3600e3; await life.run(new Date(t), false); }
    const n = life.state.nudges.find((x) => x.id === a.id); console.log('# clean your room: ' + n.status + (n.doneAt ? ' at ' + n.doneAt : '') + '; Jay\'s tip: ' + life.minds.s.minds.jay.intents.filter((x) => x.creator).map((x) => x.status).join(','));
    assert.strictEqual(n.status, 'done', 'he did it within three days'); assert.ok(life.minds.s.minds.jay.intents.some((x) => x.creator), 'it became Jay\'s intention');
    assert.ok(!JSON.stringify(life.mind.s).includes('test'), 'nothing in his mind says where it came from');
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
