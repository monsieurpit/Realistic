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

test('routing: only the prompt the PitCode adapter was trained on gets it (code specialist + cheat sheet)', () => {
  const loaded = ['pitcode'];
  assert.equal(a.subjectFor({ specialist: 'code', pitcode: true, query: 'How do I loop in PitCode?' }, undefined, loaded), 'pitcode');
  assert.equal(a.subjectFor({ specialist: 'code', pitcode: false, query: 'my patcode project' }, undefined, loaded), null, 'no cheat sheet in the prompt: plain v1');
  assert.equal(a.subjectFor({ specialist: 'code', query: 'fix this javascript bug' }, undefined, loaded), null, 'no swe adapter loaded: plain v1');
  assert.equal(a.subjectFor({ specialist: 'chat', pitcode: true, query: 'hey pat' }, undefined, loaded), null);
  assert.equal(a.subjectFor({ specialist: 'question', query: 'what is PitCode?' }, undefined, loaded), null, 'other specialists never get it');
  assert.equal(a.subjectFor({ specialist: 'question', query: 'where is dark mode?', facts: [{ kind: 'patos', score: 0.8 }] }, undefined, loaded), null);
});

test('routing: PatCode (multi-turn tool calls) only for an adapter loaded with studio', () => {
  const loaded = ['pitcode'];
  assert.equal(a.subjectFor({ studio: true, query: 'make a todo app' }, { project: { language: 'pitcode' } }, loaded), null, 'off by default: not trained on PatCode');
  assert.equal(a.subjectFor({ studio: true, query: 'make a todo app' }, { project: { language: 'pitcode' } }, loaded, undefined, ['pitcode']), 'pitcode');
  assert.equal(a.subjectFor({ studio: true, query: 'add a button' }, { project: { language: 'web' } }, loaded, undefined, ['pitcode']), null, 'an HTML + JavaScript project is not PitCode');
  assert.equal(a.adapterSpecs({ pitcode: P })[0].studio, false);
  assert.equal(a.adapterSpecs({ pitcode: { file: P, studio: true } })[0].studio, true);
});

test('brain.build marks exactly the prompts that carry the PitCode cheat sheet', () => {
  const brain = require('../../pat-intelligence/personas/assistant/brain.ts');
  const b = (q, extra) => brain.build([{ role: 'user', content: q }], { lang: 'en' }, extra);
  for (const [q, sp] of [['Write a PitCode program that prints 1 to 5', 'code'], ['fix my styles.pitoss', 'code'], ['Write a JavaScript function that adds two numbers', 'code'], ['what is PitCode?', 'question'], ['hi', 'chat']]) {
    const x = b(q, { specialist: sp }); const sheet = x.messages.some((m) => /PITCODE CHEAT SHEET/.test(String(m.content)));
    assert.equal(!!x.pitcode, sheet, q);
  }
  assert.equal(b('Write a PitCode program that prints 1 to 5', { specialist: 'code' }).pitcode, true);
  assert.equal(b('Write a JavaScript function that adds two numbers', { specialist: 'code' }).pitcode, false);
});

test('routing with every adapter: each subject to its own, general only outside code', () => {
  const loaded = ['pitcode', 'swe', 'patos', 'general'];
  assert.equal(a.subjectFor({ specialist: 'code', query: 'fix this javascript bug' }, undefined, loaded), 'swe');
  assert.equal(a.subjectFor({ studio: true, query: 'add a button' }, { project: { language: 'web' } }, loaded, undefined, ['swe']), 'swe');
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
  assert.equal(a.loraRequest(null, specs, false), null, 'no subject: nothing to switch on (the defaults below keep it plain v1)');
  assert.deepEqual(a.loraRequest('swe', specs, false), [{ id: 1, scale: 1 }]);
  assert.deepEqual(a.loraRequest('swe', specs, true), [{ id: 0, scale: 1 }, { id: 2, scale: 1 }]);
  assert.equal(a.loraRequest('patos', specs, false), null, 'not loaded');
});

/* Measured 2026-12-16 on llama.cpp build 12426: --lora-init-without-apply still leaves an adapter at scale 1, and a request
   without a "lora" field uses that scale. So the adapters must be switched off by default when the model loads. */
test('every adapter is off by default (an always-on lora stays at 1), set and checked when the model loads', () => {
  const specs = a.adapterSpecs({ pitcode: P, swe: S, general: G });
  assert.deepEqual(a.loraDefaults([], false), [], 'no adapters: nothing to set (the server runs exactly as before)');
  assert.deepEqual(a.loraDefaults(specs, false), [{ id: 0, scale: 0 }, { id: 1, scale: 0 }, { id: 2, scale: 0 }]);
  assert.deepEqual(a.loraDefaults(specs, true), [{ id: 0, scale: 1 }, { id: 1, scale: 0 }, { id: 2, scale: 0 }, { id: 3, scale: 0 }]);
  const src = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'pat-intelligence', f), 'utf8');
  assert.match(src('inference/runtime.ts'), /chat\.loraDefaults = loraDefaults\(adapters, !!C\.lora\)/, 'the chat model gets the defaults');
  const model = src('inference/model.ts');
  assert.match(model, /\/lora-adapters'\), \{ method: 'POST'/, 'set right after loading');
  assert.match(model, /not serving with them/, 'and checked: a model whose adapters stay on is stopped, never used');
  assert.ok(model.indexOf("'/lora-adapters'") < model.indexOf("log(this.name, 'ready in'"), 'before the model counts as ready');
  assert.match(src('personas/assistant/answer.ts'), /else if \(specs\.length\) body\.lora = loraDefaults\(/, 'Pat\'s other messages say scale 0 explicitly too');
});

test('the PatOS adapter only gets messages about PatOS, not a weather question that found a PatOS page', () => {
  const a = require('../../pat-intelligence/inference/adapters.ts'); const loaded = ['pitcode', 'patos'];
  assert.equal(a.subjectFor({ specialist: 'question', aboutPatOS: true, query: 'What does Alt+E do in PatOS?' }, undefined, loaded), 'patos');
  assert.equal(a.subjectFor({ specialist: 'question', query: 'Quelle température il fait à Québec?', facts: [{ kind: 'patos', score: 0.66 }] }, undefined, loaded), null, '0.66 is not close enough');
  assert.equal(a.subjectFor({ specialist: 'helper', query: 'shortcut for the file manager?', facts: [{ kind: 'patos', score: 0.95 }] }, undefined, loaded), 'patos', 'a close PatOS page');
  assert.equal(a.subjectFor({ specialist: 'maths', aboutPatOS: true, query: 'what is 2+2 in PatOS calculator' }, undefined, loaded), null, 'maths never');
});
