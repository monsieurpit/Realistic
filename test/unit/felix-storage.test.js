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
  assert.deepEqual(ran.map((x) => x.id), ['001-provenance', '002-life-state-versions']);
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
