/* Per-subject adapters (pat-intelligence/inference/adapters.ts, §27): an adapter is used only for its subject's messages,
   loaded at scale 0 so everything else is plain v1, and no "adapters" in config.json means the server starts exactly as before. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const a = require('../../pat-intelligence/inference/adapters.ts');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patadapters-'));
const file = (n) => { const f = path.join(dir, n + '.gguf'); fs.writeFileSync(f, 'x'); return f; };
const P = file('pitcode'), S = file('swe'), G = file('general');

test('no adapters: the llama-server arguments are exactly the ones before adapters existed', () => {
  assert.deepEqual(a.loraArgs(undefined, []), []);
  assert.deepEqual(a.loraArgs('/old.gguf', []), ['--lora', '/old.gguf']);
  assert.deepEqual(a.adapterSpecs(undefined), []);
  assert.deepEqual(a.adapterSpecs({}), []);
});

test('adapters load at scale 0 (off), in a fixed order, after an always-on lora at scale 1', () => {
  const specs = a.adapterSpecs({ swe: S, pitcode: { file: P, scale: 0.8 } });
  assert.deepEqual(specs.map((s) => s.name), ['pitcode', 'swe'], 'the subjects order, not the config order');
  assert.equal(specs[0].scale, 0.8);
  assert.deepEqual(a.loraArgs(undefined, specs), ['--lora-init-without-apply', '--lora-scaled', P + ':0', '--lora-scaled', S + ':0']);
  assert.deepEqual(a.loraArgs('/old.gguf', specs).slice(0, 3), ['--lora-init-without-apply', '--lora-scaled', '/old.gguf:1']);
});

test('bad adapter entries are left out with a warning, never crash Pat', () => {
  const warn = []; const specs = a.adapterSpecs({ pitcode: path.join(dir, 'missing.gguf'), swe: '/a:b.gguf', bogus: P, patos: { file: P, scale: 9 } }, (m) => warn.push(m));
  assert.deepEqual(specs.map((s) => s.name), ['patos']);
  assert.equal(specs[0].scale, 1, 'a scale out of range falls back to 1');
  assert.equal(warn.length, 3);
});

test('PAT_ADAPTERS for the benchmark copy', () => {
  assert.deepEqual(a.parseAdapterEnv('pitcode=/a.gguf, swe=/b.gguf'), { pitcode: '/a.gguf', swe: '/b.gguf' });
  assert.deepEqual(a.parseAdapterEnv(''), {});
});

test('routing: PatCode and PitCode questions get the PitCode adapter, nothing else does', () => {
  const loaded = ['pitcode'];
  assert.equal(a.subjectFor({ studio: true, query: 'make a todo app' }, { project: { language: 'pitcode' } }, loaded), 'pitcode');
  assert.equal(a.subjectFor({ specialist: 'code', query: 'How do I loop in PitCode?' }, undefined, loaded), 'pitcode');
  assert.equal(a.subjectFor({ specialist: 'code', query: 'fix my styles.pitoss' }, undefined, loaded), 'pitcode');
  assert.equal(a.subjectFor({ specialist: 'code', query: 'fix this javascript bug' }, undefined, loaded), null, 'no swe adapter loaded: plain v1');
  assert.equal(a.subjectFor({ specialist: 'chat', query: 'hey pat' }, undefined, loaded), null);
  assert.equal(a.subjectFor({ specialist: 'question', query: 'where is dark mode?', facts: [{ kind: 'patos', score: 0.8 }] }, undefined, loaded), null);
  assert.equal(a.subjectFor({ studio: true, query: 'add a button' }, { project: { language: 'web' } }, loaded), null, 'an HTML + JavaScript project is not PitCode');
});

test('routing with every adapter: each subject to its own, general only outside code', () => {
  const loaded = ['pitcode', 'swe', 'patos', 'general'];
  assert.equal(a.subjectFor({ specialist: 'code', query: 'fix this javascript bug' }, undefined, loaded), 'swe');
  assert.equal(a.subjectFor({ studio: true, query: 'add a button' }, { project: { language: 'web' } }, loaded), 'swe');
  assert.equal(a.subjectFor({ specialist: 'question', query: 'where is dark mode?', facts: [{ kind: 'patos', score: 0.7 }] }, undefined, loaded), 'patos');
  assert.equal(a.subjectFor({ specialist: 'question', query: 'why is the sky blue?', facts: [{ kind: 'patos', score: 0.3 }] }, undefined, loaded), 'general');
  assert.equal(a.subjectFor({ specialist: 'chat', query: 'hey' }, undefined, loaded), 'general');
});

test('forcing one adapter on every message (the worst-case benchmark)', () => {
  assert.equal(a.subjectFor({ specialist: 'chat', query: 'hey' }, undefined, ['pitcode'], 'pitcode'), 'pitcode');
  assert.equal(a.subjectFor({ specialist: 'chat', query: 'hey' }, undefined, ['pitcode'], 'swe'), null, 'a forced adapter that isn’t loaded: plain v1');
});

test('the request names only its adapter (others stay at 0), and keeps an always-on lora at 1', () => {
  const specs = a.adapterSpecs({ pitcode: P, swe: S, general: G });
  assert.equal(a.loraRequest(null, specs, false), null, 'no subject: no lora field, plain v1');
  assert.deepEqual(a.loraRequest('swe', specs, false), [{ id: 1, scale: 1 }]);
  assert.deepEqual(a.loraRequest('swe', specs, true), [{ id: 0, scale: 1 }, { id: 2, scale: 1 }]);
  assert.equal(a.loraRequest('patos', specs, false), null, 'not loaded');
});
