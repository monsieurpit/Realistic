/* Félix plan batch 7: LIFE's views of the world and of him are read-only (7.4) and show only what exists (7.3); the
   translation cache keeps the records English (7.2). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('watching never changes him: every LIFE view leaves his records, memories and world exactly as they were', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-views-')); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir);
  const life = new Life(dir, { feelings, store, chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    for (let t = Date.parse('2026-11-23T05:00:00Z'); t < Date.parse('2026-11-26T05:00:00Z'); t += 12 * 3600e3) await life.run(new Date(t + 12 * 3600e3), false);
    const snap = () => JSON.stringify({ state: life.state, commitments: life.commitments.s, questions: life.questions.s, mems: store.view(null).length, feel: feelings.state.emotions, ev: life.db.recentEvents(1), tr: life.db.transitions(1), world: life.world.store.history({ limit: 1 }), exps: life.db.experiences({ limit: 1 }) });
    const before = snap();
    const views = ['summary', 'timeline', 'memories', 'map', 'world', 'people', 'timelines', 'mind', 'health', 'computer', 'creator', 'adult', 'others'];
    for (const v of views) { const d = life.summary(v); assert.ok(d && d.now, v); }
    assert.equal(snap(), before, 'nothing changed by watching');
    const m = life.summary('map'); assert.ok(m.map.places.length >= 10 && m.map.places.every((p) => Array.isArray(p.coord)));
    const tl = life.summary('timelines'); assert.ok(Array.isArray(tl.timelines.world) && Array.isArray(tl.timelines.his));
    const s = life.summary('summary'); assert.deepEqual(Object.keys(s.parts).sort(), ['computer', 'health']);
  } finally { life.close(); }
});

test('the translation cache: French only where translated, the English records untouched, missing texts queued', async () => {
  const { Translations } = await import(path.join(H, 'translate.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-tr-'));
  const t = new Translations(dir); const data = { world: { events: [{ what: 'Chez Gaby\'s fryer broke' }] } };
  assert.deepEqual(t.forView(data), {}); assert.equal(t.pending(), 1, 'queued');
  assert.equal(data.world.events[0].what, 'Chez Gaby\'s fryer broke', 'the record stays English');
});
