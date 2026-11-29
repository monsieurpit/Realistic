/* Roadmap §46.1: Félix's theory of mind, grounded in his own evidence only. False-belief tasks: the right answer depends
   on what each character knows, not on the world's current state. Scored against the characters' real knowledge, and
   against a baseline that assumes everyone knows the world as it is now. Light, deterministic. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const CLOSED = { status: 'closed', sign: 'Fermé aujourd\'hui' }, OPEN = { status: 'open', sign: null };

test('the classic false-belief task: they saw it closed with him, it reopened while they were away; he knows they still think it\'s closed', async () => {
  const { Tom } = await import(path.join(H, 'social', 'tom.ts')); const { Characters } = await import(path.join(H, 'social', 'characters.ts'));
  const tom = new Tom(null); const chars = new Characters(null); const t1 = new Date('2026-12-02T20:00:00Z'), t2 = new Date('2026-12-03T20:00:00Z');
  tom.saw('jay', 'place:gaby', CLOSED, t1); chars.learn('jay', 'place:gaby', { since: t1.toISOString(), how: 'saw', state: CLOSED }); // (together, both see it closed)
  const mine = OPEN; // (it reopened; Félix walked by and saw it; Jay didn't)
  const a = tom.believes('jay', 'place:gaby', mine);
  assert.strictEqual(a.answer, 'outdated'); assert.strictEqual(a.state.status, 'closed', 'he thinks Jay still believes it\'s closed');
  assert.strictEqual(chars.s.jay.knows['place:gaby'].state.status, 'closed', 'and that\'s what Jay actually believes');
  assert.notStrictEqual(mine.status, 'closed', 'the world-state baseline (everyone knows it\'s open) would get it wrong');
  tom.told('jay', 'place:gaby', OPEN, t2); assert.strictEqual(tom.believes('jay', 'place:gaby', mine).answer, 'knows', 'once he tells him, he knows Jay knows');
  assert.strictEqual(tom.believes('amira', 'place:gaby', mine).answer, 'unsure', 'about someone he has no evidence on: unsure, not a guess');
});

test('false-belief tasks at scale: his model beats the "everyone knows the current state" baseline, and errs only where he couldn\'t know', async () => {
  const { Tom, sameState } = await import(path.join(H, 'social', 'tom.ts')); const { dice } = await import(path.join(H, 'cognition', 'core', 'dice.ts'));
  let tomRight = 0, tomWrongUnknowable = 0, tomWrongOther = 0, baseRight = 0, unsure = 0, n = 0;
  for (let i = 0; i < 400; i++) {
    const tom = new Tom(null); let world = OPEN; let theirs = null; let mine = OPEN; let theyLearnedAlone = false; const at = (k) => new Date(Date.parse('2026-12-01T12:00:00Z') + k * 3600e3);
    for (let step = 0; step < 4; step++) {
      const r = dice('fb:' + i + ':' + step); const flip = dice('fb-flip:' + i + ':' + step) < 0.5; if (flip) world = world.status === 'open' ? CLOSED : OPEN;
      if (r < 0.3) { mine = world; theirs = world; tom.saw('jay', 'p', world, at(step)); }            // (together)
      else if (r < 0.55) { mine = world; }                                                             // (only Félix sees it)
      else if (r < 0.7) { mine = world; theirs = world; tom.told('jay', 'p', world, at(step)); }       // (he sees it and tells Jay)
      else if (r < 0.85) { theirs = world; theyLearnedAlone = true; }                                   // (Jay sees it on his own: Félix can't know)
    }
    if (!theirs) continue; n++;
    const a = tom.believes('jay', 'p', mine); const truthTheyKnowCurrentMine = sameState(theirs, mine);
    if (a.answer === 'unsure') { unsure++; continue; }
    const tomSaysMatchesMine = a.answer === 'knows';
    if (tomSaysMatchesMine === truthTheyKnowCurrentMine && (a.answer === 'knows' || sameState(a.state, theirs))) tomRight++; else if (theyLearnedAlone) tomWrongUnknowable++; else tomWrongOther++;
    if (sameState(world, theirs)) baseRight++;
  }
  const decided = n - unsure;
  console.log('# ToM right ' + tomRight + '/' + decided + ' (unsure ' + unsure + '); wrong where Jay learned alone ' + tomWrongUnknowable + ', other errors ' + tomWrongOther + '; baseline right ' + baseRight + '/' + n);
  assert.strictEqual(tomWrongOther, 0, 'every error is a case he had no way to know about');
  assert.ok(tomRight / decided > baseRight / n + 0.1, 'grounded model > "everyone knows the current state"');
});

test('in LIFE: what he tells people depends on what he thinks they know, and his model never reads their minds', async () => {
  const src = fs.readFileSync(path.join(H, 'social', 'tom.ts'), 'utf8'); assert.ok(!/\.knows\b/.test(src.replace(/\/\*[\s\S]*?\*\//g, '')), 'tom.ts never reads the characters\' real knowledge');
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-tom-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    let t = Date.parse('2026-11-23T05:00:00Z'); const end = t + 21 * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const entries = Object.values(life.tom.s.about).reduce((n, m) => n + Object.keys(m || {}).length, 0);
    assert.ok(entries >= 1, 'he formed beliefs about what others know: ' + entries);
    for (const [id, m] of Object.entries(life.tom.s.about)) for (const [e, b] of Object.entries(m || {})) if (b.how === 'i-told') { const k = life.npcs.chars.s[id].knows[e]; assert.ok(k, id + ' really was told ' + e); }
  } finally { life.close(); }
});
