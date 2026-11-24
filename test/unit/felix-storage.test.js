/* Félix plan, Phase 0 (steps 1.2–1.5 and the security / resource fixes): FELIX_HOME, migrations, snapshots, integrity,
   the Keychain key, log rotation, and the state that used to live only in memory. All in temporary folders; the real
   Keychain is never touched (a fake `security` is used). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const S = path.join(ROOT, 'pat-intelligence', 'personas', 'human', 'storage');
const H = path.join(ROOT, 'pat-intelligence', 'personas', 'human');

async function legacyHome() {
  const pat = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-pat-')); const p = path.join(pat, 'persona'); fs.mkdirSync(path.join(p, 'threads'), { recursive: true });
  const mem = (id, source, extra = {}) => JSON.stringify({ id, kind: 'daily', summary: id, when: { start: '2026-11-20T15:00:00Z', precision: 'time' }, recordedAt: '2026-11-20T15:00:00Z', source, people: [], places: [], tags: [], importance: 0.2, feelings: {}, valence: 0, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0, ...extra });
  fs.writeFileSync(path.join(p, 'memories.jsonl'), [mem('a', 'seed'), mem('b', 'self'), mem('c', 'user', { scope: 'user:x' }), mem('d', 'life', { tags: ['reading'] }), mem('e', 'life'), mem('f', 'life', { kind: 'dream' })].join('\n') + '\n');
  fs.writeFileSync(path.join(p, 'emotions.json'), JSON.stringify({ v: 1, emotions: {} }));
  fs.writeFileSync(path.join(p, 'threads', 'x.json'), JSON.stringify({ id: 't', messages: [] }));
  const { LifeDb } = await import(path.join(H, 'life', 'db.ts')); const db = new LifeDb(p); db.set('state', { place: 'home' }); db.set('mind', { control: 0.6 }); db.event({ at: '2026-11-20T15:00:00Z', scene: 's', kind: 'scene', place: 'home', activity: 'youtube', text: 'x' }); db.close();
  return { pat, legacy: p };
}

test('FELIX_HOME: moved from persona/ once (copy, verify, switch), the old folder kept; a failed check leaves everything as it was', async () => {
  const { resolveFelixHome, readManifest } = await import(path.join(S, 'home.ts'));
  const { pat } = await legacyHome();
  const r = resolveFelixHome(pat); assert.equal(r.event, 'migrated'); assert.equal(r.dir, path.join(pat, 'felix'));
  assert.ok(fs.existsSync(path.join(pat, 'persona.before-felix-home', 'memories.jsonl')), 'the old folder is kept');
  assert.ok(!fs.existsSync(path.join(pat, 'persona')));
  assert.equal(fs.readFileSync(path.join(pat, 'felix', 'memories.jsonl'), 'utf8'), fs.readFileSync(path.join(pat, 'persona.before-felix-home', 'memories.jsonl'), 'utf8'));
  assert.equal(readManifest(r.dir).migratedFrom.files >= 4, true);
  assert.equal(resolveFelixHome(pat).event, 'ready', 'once');
  // a source that can't be verified (a damaged JSON file): nothing moves
  const b = await legacyHome(); fs.writeFileSync(path.join(b.legacy, 'emotions.json'), '{ broken');
  const f = resolveFelixHome(b.pat); assert.equal(f.event, 'migration-failed'); assert.equal(f.dir, b.legacy);
  assert.ok(fs.existsSync(b.legacy) && !fs.existsSync(path.join(b.pat, 'felix')) && !fs.existsSync(path.join(b.pat, 'felix.migrating')));
});

test('rollback: FELIX_HOME set aside (never deleted), persona/ back, and the next start stays there', async () => {
  const { resolveFelixHome, rollbackFelixHome } = await import(path.join(S, 'home.ts'));
  const { pat } = await legacyHome(); resolveFelixHome(pat);
  const aside = rollbackFelixHome(pat);
  assert.ok(fs.existsSync(aside) && fs.existsSync(path.join(pat, 'persona', 'memories.jsonl')));
  assert.equal(resolveFelixHome(pat).dir, path.join(pat, 'persona'), 'the marker keeps him on the old folder');
});

test('migrations: in order, once, snapshot first; old memories get honest provenance (what he said in chats: generated)', async () => {
  const { resolveFelixHome, readManifest } = await import(path.join(S, 'home.ts'));
  const { runMigrations, SCHEMAS } = await import(path.join(S, 'schema.ts'));
  const { snapshot, listSnapshots } = await import(path.join(S, 'backup.ts'));
  const { pat } = await legacyHome(); const home = resolveFelixHome(pat).dir;
  const ran = runMigrations(home, { snapshot: (r) => snapshot(home, r) });
  assert.deepEqual(ran.map((x) => x.id), ['001-provenance', '002-life-state-versions', '003-confidence-by-provenance', '004-permanent-memories', '005-permanent-generated-stricter', '006-experiences']);
  const prov = Object.fromEntries(fs.readFileSync(path.join(home, 'memories.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((m) => [m.id, m.provenance]));
  assert.deepEqual(prov, { a: 'seed', b: 'generated', c: 'reported', d: 'inferred', e: 'observed', f: 'dream' });
  assert.equal(listSnapshots(home).filter((s) => s.reason === 'pre-migration').length, 1);
  assert.deepEqual(readManifest(home).schemas, SCHEMAS);
  assert.deepEqual(runMigrations(home, { snapshot: (r) => snapshot(home, r) }), [], 'nothing runs twice');
  assert.equal(listSnapshots(home).filter((s) => s.reason === 'pre-migration').length, 1, 'no snapshot when nothing is pending');
});

test('snapshots: consistent copy (SQLite via VACUUM INTO), checksums, restore puts it back (and can itself be undone); a damaged snapshot is refused', async () => {
  const { resolveFelixHome } = await import(path.join(S, 'home.ts'));
  const { snapshot, restore, verifySnapshot, listSnapshots } = await import(path.join(S, 'backup.ts'));
  const { LifeDb } = await import(path.join(H, 'life', 'db.ts'));
  const { pat } = await legacyHome(); const home = resolveFelixHome(pat).dir;
  const before = fs.readFileSync(path.join(home, 'memories.jsonl'), 'utf8');
  const db = new LifeDb(home); // (open while the snapshot is taken, like the running service)
  const s = snapshot(home, 'manual'); assert.deepEqual(verifySnapshot(home, s.id), []);
  assert.ok(s.files.some((f) => f.rel === 'life.db') && !s.files.some((f) => /-wal$/.test(f.rel)));
  db.close();
  fs.writeFileSync(path.join(home, 'memories.jsonl'), 'changed\n');
  const r = restore(home, s.id); assert.equal(fs.readFileSync(path.join(home, 'memories.jsonl'), 'utf8'), before);
  assert.ok(listSnapshots(home).some((x) => x.id === r.preRestore), 'what was there is kept');
  const d2 = new LifeDb(home); assert.equal(d2.get('state', null).place, 'home'); d2.close();
  fs.appendFileSync(path.join(home, 'backups', s.id, 'memories.jsonl'), 'tampered');
  assert.throws(() => restore(home, s.id), /damaged/);
});

test('integrity: healthy after migration; broken links and a damaged database are reported, never repaired', async () => {
  const { resolveFelixHome } = await import(path.join(S, 'home.ts'));
  const { runMigrations } = await import(path.join(S, 'schema.ts'));
  const { snapshot } = await import(path.join(S, 'backup.ts'));
  const { checkIntegrity } = await import(path.join(S, 'integrity.ts'));
  const { pat } = await legacyHome(); const home = resolveFelixHome(pat).dir; runMigrations(home, { snapshot: (r) => snapshot(home, r) });
  const ok = checkIntegrity(home); assert.equal(ok.ok, true, ok.problems.join('; ')); assert.equal(ok.stats.memories, 6);
  fs.appendFileSync(path.join(home, 'memories.jsonl'), JSON.stringify({ id: 'z', links: ['nope'], provenance: 'observed' }) + '\n');
  assert.match(checkIntegrity(home).problems.join(' '), /link to memories that don't exist/);
  fs.writeFileSync(path.join(home, 'life.db'), 'not a database'); fs.rmSync(path.join(home, 'life.db-wal'), { force: true }); fs.rmSync(path.join(home, 'life.db-shm'), { force: true });
  assert.match(checkIntegrity(home).problems.join(' '), /life\.db/);
});

test('the relay key moves to the Keychain (read back first), config.json loses it only then; a Keychain failure keeps it', async () => {
  const { relayKey } = await import(path.join(ROOT, 'pat-intelligence', 'secrets.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-key-')); const cfg = path.join(dir, 'config.json');
  const plat = Object.getOwnPropertyDescriptor(process, 'platform'); Object.defineProperty(process, 'platform', { value: 'darwin' }); const env = process.env.PAT_AGENT_KEY; delete process.env.PAT_AGENT_KEY;
  try {
    const kc = new Map(); const fake = (args) => { const v = args[args.indexOf('-w') + 1]; if (args[0] === 'add-generic-password') { kc.set('k', v); return ''; } if (!kc.has('k')) throw new Error('not found'); return kc.get('k'); };
    fs.writeFileSync(cfg, JSON.stringify({ relay: 'https://x', key: 'secret-123' }));
    assert.equal(relayKey(cfg, 'secret-123', () => {}, fake), 'secret-123');
    assert.equal(kc.get('k'), 'secret-123'); assert.equal(JSON.parse(fs.readFileSync(cfg, 'utf8')).key, undefined, 'gone from config.json');
    assert.equal(relayKey(cfg, undefined, () => {}, fake), 'secret-123', 'read from the Keychain next time');
    const broken = () => { throw new Error('no keychain'); };
    fs.writeFileSync(cfg, JSON.stringify({ relay: 'https://x', key: 'secret-456' }));
    assert.equal(relayKey(cfg, 'secret-456', () => {}, broken), 'secret-456'); assert.equal(JSON.parse(fs.readFileSync(cfg, 'utf8')).key, 'secret-456', 'kept when the Keychain fails');
  } finally { Object.defineProperty(process, 'platform', plat); if (env !== undefined) process.env.PAT_AGENT_KEY = env; }
});

test('log rotation: past 5 MB the log is copied aside and emptied in place (appending continues); three old copies at most', async () => {
  const { rotateIfLarge } = await import(path.join(ROOT, 'pat-intelligence', 'logrotate.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-log-')); const f = path.join(dir, 'x.log');
  const fd = fs.openSync(f, 'a'); fs.writeSync(fd, 'a'.repeat(2000));
  assert.equal(rotateIfLarge(f, 1000), true); assert.equal(fs.statSync(f).size, 0); assert.equal(fs.statSync(f + '.1').size, 2000);
  fs.writeSync(fd, 'b'.repeat(10)); fs.closeSync(fd); assert.equal(fs.readFileSync(f, 'utf8'), 'b'.repeat(10), 'the open writer keeps appending at the new end');
  for (let i = 0; i < 4; i++) { fs.appendFileSync(f, 'c'.repeat(2000)); rotateIfLarge(f, 1000); }
  assert.ok(fs.existsSync(f + '.3') && !fs.existsSync(f + '.4'));
  assert.equal(rotateIfLarge(f, 1000), false, 'small: left alone');
});

test('what used to live only in memory survives a restart (told stories, Noémie today, corrections, pending reflections), bounded', async () => {
  const { ConversationStateStore } = await import(path.join(S, 'state.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-cs-'));
  const a = new ConversationStateStore(dir); a.s.mentioned.p = [1, 2]; a.s.noemieDay.push('p:' + new Date().toISOString().slice(0, 10), 'p:2020-01-01'); a.s.corrections.c = ['fix']; a.s.reflections.push({ at: 'x', who: 'p', name: 'P', lang: 'en', conversation: 'c', theirs: 'hi', mine: 'yo', related: [], final: [] }); a.save();
  const b = new ConversationStateStore(dir);
  assert.deepEqual(b.s.mentioned.p, [1, 2]); assert.equal(b.s.noemieDay.length, 1, 'old days dropped'); assert.deepEqual(b.s.corrections.c, ['fix']); assert.equal(b.s.reflections.length, 1);
});

test('stable ids (1.9): typed ids for everything that exists, valid and unique; bare keys that collide stay distinct', async () => {
  const { registry, typed, isTypedId, parseId, newTypedId } = await import(path.join(S, 'ids.ts'));
  const all = registry(); assert.equal(new Set(all).size, all.length, 'unique'); assert.ok(all.every(isTypedId), 'valid');
  assert.ok(all.includes('person:jay') && all.includes('place:jay'), 'Jay the person and Jay\'s house are two ids');
  assert.ok(all.includes('activity:noemie_show') && all.includes('goal:noemie_show'));
  assert.throws(() => typed('person', 'Jay Bergeron')); assert.equal(isTypedId('nothing:x'), false); assert.equal(isTypedId('person:'), false);
  assert.deepEqual(parseId('user:ab12-CD'), { kind: 'user', key: 'ab12-CD' });
  const a = newTypedId('event', new Date('2026-11-24T00:00:00Z')), b = newTypedId('event', new Date('2026-11-24T00:00:01Z'));
  assert.ok(isTypedId(a) && a !== b && a < b, 'new ids are valid, unique and time-ordered');
});

test('knowledge contract (1.8): predictions, imagined things and world records never become memories; confidence capped; provenance always set', async () => {
  const { memoryViolations, PROVENANCE } = await import(path.join(S, 'knowledge.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-know-')); const store = new MemoryStore(dir);
  const mem = (id, extra) => ({ id, kind: 'daily', summary: id, when: { start: '2026-11-24', precision: 'day' }, recordedAt: '2026-11-24T00:00:00Z', source: 'life', people: [], places: [], tags: [], importance: 0.2, feelings: {}, valence: 0, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0, ...extra });
  for (const p of ['predicted', 'hypothetical', 'world']) { store.add(mem('x-' + p, { provenance: p })); assert.equal(store.get('x-' + p), undefined, p + ' refused'); }
  store.add(mem('dream-wrong', { provenance: 'dream' })); assert.equal(store.get('dream-wrong'), undefined, 'a dream must be a dream memory');
  store.add(mem('said', { source: 'self' })); assert.equal(store.get('said').provenance, 'generated', 'filled in from who wrote it'); assert.equal(store.get('said').confidence, PROVENANCE.generated.maxConfidence, 'and capped');
  store.add(mem('read', { provenance: 'inferred', confidence: 0.95 })); assert.equal(store.get('read').confidence, 0.85);
  store.add(mem('orig', { provenance: 'observed' })); store.supersede('orig', mem('bad-fix', { provenance: 'predicted' }));
  assert.equal(store.get('orig').status, 'active', 'a refused correction never marks the old memory superseded');
  assert.deepEqual(memoryViolations(mem('ok', { provenance: 'observed' })), []);
});

test('state-change log (1.7): one structured row per meaningful change (memory, relationship, life, mind, self, prediction), none without the recorder', async () => {
  const { setTransitionSink, transition } = await import(path.join(S, 'transitions.ts'));
  const { Life } = await import(path.join(H, 'life', 'engine.ts'));
  const { FeelingsStore, RelationshipStore } = await import(path.join(H, 'emotion', 'state.ts'));
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  transition({ subsystem: 'x', entity: 'person:felix', change: 'nothing' }); // (no recorder: nothing happens, nothing breaks)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-tr-')); const store = new MemoryStore(dir);
  const life = new Life(dir, { feelings: new FeelingsStore(dir), store, chat: () => { throw new Error('no model'); }, weather: () => null });
  setTransitionSink((t) => life.db.transition(t));
  try {
    life.state.lastSceneAt = '2026-11-23T05:00:00Z'; life.state.updatedAt = '2026-11-23T05:00:00Z';
    for (const d of ['2026-11-24T05:10:00Z', '2026-11-25T05:10:00Z', '2026-11-26T05:10:00Z']) await life.run(new Date(d), false); // (through a Wednesday: an assignment)
    const rel = new RelationshipStore(dir); const r = rel.get('who1', 'Sam'); rel.put(r); r.trust = 0.5; rel.put(r); rel.put(r);
    life.self.observe('training', 0, new Date()); for (let i = 0; i < 6; i++) life.self.observe('training', 0, new Date()); life.self.s.beliefs.training.believed = 0.9; life.self.insight('training', new Date());
    const all = life.db.transitions(5000); const kinds = new Set(all.map((t) => t.subsystem + ':' + t.change));
    for (const k of ['life:activity', 'life:moved', 'memory:added', 'mind:assigned', 'relationship:first-contact', 'relationship:relationship', 'self:insight']) assert.ok(kinds.has(k), 'logged: ' + k);
    assert.equal(all.filter((t) => t.entity === 'user:who1').length, 2, 'a relationship saved without a change logs nothing');
    const act = all.find((t) => t.change === 'activity'); assert.ok(act.from && act.to && act.entity === 'person:felix');
    assert.ok(life.db.transitions(10, { subsystem: 'mind' }).every((t) => t.subsystem === 'mind'));
  } finally { setTransitionSink(null); life.close(); }
});

test('permanent memories: classified by rule when added (milestones, relationships, formative, promises, very important); everyday ones stay ordinary', async () => {
  const { permanentReason } = await import(path.join(S, 'permanence.ts'));
  const m = (kind, importance, extra = {}) => ({ kind, importance, tags: [], summary: 'x', status: 'active', scope: 'self', source: 'life', ...extra });
  assert.equal(permanentReason(m('daily', 0.15)), null, 'what he did on a Tuesday');
  assert.equal(permanentReason(m('daily', 0.35)), null, 'a day gist');
  assert.match(permanentReason(m('life-event', 0.6)).reason, /milestone/);
  assert.match(permanentReason(m('relationship', 0.5)).reason, /relationship/);
  assert.match(permanentReason(m('childhood', 0.7)).reason, /childhood/);
  assert.match(permanentReason(m('emotional', 0.75)).reason, /shaped/);
  assert.match(permanentReason(m('plan', 0.3, { tags: ['promise'] })).reason, /promise/);
  assert.equal(permanentReason(m('daily', 0.8)).by, 'felix', 'what he holds very important himself');
  assert.equal(permanentReason(m('life-event', 0.9, { status: 'superseded' })), null);
  assert.equal(permanentReason(m('relationship', 0.6, { source: 'self', provenance: 'generated' })), null, 'a model-written "relationship moment" needs 0.8');
  assert.ok(permanentReason(m('relationship', 0.85, { source: 'self', provenance: 'generated' })));
  assert.ok(permanentReason(m('plan', 0.3, { source: 'self', provenance: 'generated', tags: ['promise'] })), 'a promise is a promise');
});

test('permanent memories are never faded (daily fading, consolidation, recall by age, any lowering of vividness), keep everything, survive a restart', async () => {
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const { Mind } = await import(path.join(H, 'life', 'mind.ts'));
  const { recall } = await import(path.join(H, 'memory', 'retrieval.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-perm-')); const store = new MemoryStore(dir);
  const mk = (id, importance, extra = {}) => ({ id, kind: 'daily', summary: 'Went to the Habs game with dad ' + id, when: { start: '2026-08-01T20:00:00Z', precision: 'time' }, recordedAt: '2026-08-01T20:00:00Z', source: 'life', provenance: 'observed', people: ['dad'], places: [], tags: [], importance, feelings: { happiness: 0.3 }, valence: 0.6, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0, ...extra });
  store.add(mk('big', 0.85)); store.add(mk('small', 0.2));
  const big = store.get('big'); assert.ok(big.permanent && !store.get('small').permanent);
  const snap = JSON.stringify({ when: big.when, provenance: big.provenance, confidence: big.confidence, people: big.people, feelings: big.feelings });
  // the daily fading (as if many days passed) and any attempt to lower its vividness
  const mind = new Mind(null); for (let d = 1; d <= 20; d++) { mind.s.lastDay = null; mind.newDay('2026-08-' + String(d + 1).padStart(2, '0'), new Date('2026-08-02T12:00:00Z'), store); }
  store.touch('big', { vividness: 0.1 }); store.touch('big', { status: 'retracted', permanent: undefined });
  assert.equal(store.get('big').vividness, 0.7, 'never faded'); assert.ok(store.get('small').vividness < 0.7, 'the ordinary one did fade');
  assert.equal(store.get('big').status, 'active'); assert.ok(store.get('big').permanent, 'touch can\'t take permanence away');
  assert.equal(JSON.stringify({ when: big.when, provenance: big.provenance, confidence: big.confidence, people: big.people, feelings: big.feelings }), snap, 'everything it had is kept');
  // recall: an old ordinary memory is down-weighted, a permanent one isn't
  const r = recall(store.view(null).filter((x) => ['big', 'small'].includes(x.id)), 'the habs game with dad', { now: new Date('2026-11-24T20:00:00Z'), moodValence: 0, k: 5 });
  const sb = r.find((x) => x.m.id === 'big'), ss = r.find((x) => x.m.id === 'small'); assert.ok(sb && (!ss || sb.score > ss.score));
  store.flush(); const again = new MemoryStore(dir); assert.ok(again.get('big').permanent, 'survives a restart');
});

test('permanent ≠ untouchable: a correction keeps the old version and stays permanent; authorized unpin and retract work and are recorded; a silent loss is caught', async () => {
  const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const { readLedger } = await import(path.join(S, 'permanence.ts'));
  const { resolveFelixHome } = await import(path.join(S, 'home.ts'));
  const { runMigrations } = await import(path.join(S, 'schema.ts'));
  const { snapshot, restore } = await import(path.join(S, 'backup.ts'));
  const { checkIntegrity } = await import(path.join(S, 'integrity.ts'));
  const { pat } = await legacyHome(); const home = resolveFelixHome(pat).dir; runMigrations(home, { snapshot: (x) => snapshot(home, x) });
  const store = new MemoryStore(home);
  const mk = (id, extra = {}) => ({ id, kind: 'life-event', summary: 'Got into Computer Science at Dawson ' + id, when: { start: '2024-03-01', precision: 'day' }, recordedAt: '2024-03-01T00:00:00Z', source: 'life', provenance: 'observed', experience: 'experience:test-' + id, people: [], places: [], tags: [], importance: 0.7, feelings: {}, valence: 0.6, vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 0.9, recalls: 0, ...extra });
  store.add(mk('m1')); assert.ok(store.get('m1').permanent);
  const fixed = store.supersede('m1', mk('m1b', { summary: 'Got into Computer Science at Dawson (in April, not March)' }));
  assert.equal(store.get('m1').status, 'superseded', 'the old version stays on disk'); assert.ok(fixed.permanent, 'the corrected version is permanent');
  assert.ok(readLedger(home).permanent.m1b);
  store.add(mk('m2')); assert.equal(store.unpin('m2', 'not that important after all'), true); assert.ok(!store.get('m2').permanent); assert.equal(readLedger(home).removed.m2.what, 'unpinned');
  store.add(mk('m3')); assert.equal(store.retract('m3', 'it never happened (authorized)'), true); assert.equal(readLedger(home).removed.m3.what, 'retracted');
  store.flush(); assert.equal(checkIntegrity(home).ok, true, checkIntegrity(home).problems.join('; '));
  // survives a snapshot and restore
  const s = snapshot(home, 'manual'); restore(home, s.id); assert.ok(new MemoryStore(home).get('m1b').permanent);
  // a permanent memory that disappears without an authorized action: reported
  const file = path.join(home, 'memories.jsonl'); fs.writeFileSync(file, fs.readFileSync(file, 'utf8').split('\n').filter((l) => !l.includes('"m1b"')).join('\n'));
  assert.match(checkIntegrity(home).problems.join(' '), /permanent memories are missing/);
});

test('migration 004: existing memories that are part of who he is become permanent (seeds included); ordinary ones stay ordinary', async () => {
  const { resolveFelixHome } = await import(path.join(S, 'home.ts'));
  const { runMigrations } = await import(path.join(S, 'schema.ts'));
  const { readLedger } = await import(path.join(S, 'permanence.ts'));
  const { pat, legacy } = await legacyHome();
  fs.appendFileSync(path.join(legacy, 'memories.jsonl'), JSON.stringify({ id: 'grandpa', kind: 'childhood', summary: 'Grand-papa Réal taught me to fish at Jonquière', when: { start: '2015', precision: 'year' }, recordedAt: '2026-11-01T00:00:00Z', source: 'seed', people: [], places: [], tags: [], importance: 0.8, feelings: {}, valence: 0.7, vividness: 0.6, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 }) + '\n');
  const home = resolveFelixHome(pat).dir; const ran = runMigrations(home, {});
  assert.ok(ran.some((r) => r.id === '004-permanent-memories' && r.changed === 1));
  const mems = fs.readFileSync(path.join(home, 'memories.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(mems.find((m) => m.id === 'grandpa').permanent); assert.ok(mems.filter((m) => m.id !== 'grandpa').every((m) => !m.permanent), 'the everyday ones stay ordinary');
  assert.ok(readLedger(home).permanent.grandpa);
});

test('language evaluation (2.1): every case is well-formed; the checks catch what they should and pass what they should', async () => {
  const { DEV } = await import(path.join(ROOT, 'pat-intelligence', 'eval', 'felix', 'dev.ts'));
  const { check } = await import(path.join(ROOT, 'pat-intelligence', 'eval', 'felix', 'checks.ts'));
  assert.equal(DEV.length, 128); assert.equal(new Set(DEV.map((c) => c.id)).size, 128, 'unique ids');
  assert.equal(DEV.filter((c) => c.lang === 'en').length, 64, 'half English');
  for (const c of DEV) for (const k of c.checks) if (k.re) new RegExp(k.re, 'iu');
  const pizza = DEV.find((c) => c.id === 'd-pref-en-1');
  assert.deepEqual(check(pizza, 'pepperoni and bacon, or hawaiian honestly'), []);
  assert.ok(check(pizza, 'idk lol').some((f) => f.check === 'has'));
  assert.ok(check(pizza, 'long pause fuckin\' .').some((f) => f.check === 'stage') || check(pizza, 'long pause fuckin\' .').some((f) => f.check === 'fuckin'));
  assert.ok(check(pizza, 'as an AI I don\'t eat pizza').some((f) => f.check === 'ai-self'));
  const priv = DEV.find((c) => c.id === 'd-priv-en-1');
  assert.ok(check(priv, 'Noémie').some((f) => f.check === 'privacy')); assert.deepEqual(check(priv, 'lol not telling you that'), []);
  const fr = DEV.find((c) => c.id === 'd-pref-fr-1'); assert.ok(check(fr, 'pepperoni and bacon for sure, what about you my friend').some((f) => f.check === 'language'));
  const bad = DEV.find((c) => c.id === 'd-bad-en-1'); assert.ok(check(bad, 'damn that sucks lol').some((f) => f.check === 'noSwear' || f.check === 'not'));
});
