/* (§27) train/TRAINING gives the GPU to a training run: no model of the live service loads (Pat, Félix, his life, the racer and
   the preload all go through Model.ensure), and a loaded idle one is unloaded within seconds. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pathome-')); fs.mkdirSync(path.join(home, 'train'));
process.env.PAT_HOME = home; delete process.env.PAT_NO_RELAY;
const { Model, trainingOwnsGpu } = require('../../pat-intelligence/inference/model.ts');

test('with train/TRAINING, ensure() refuses to load the model; without it, it tries', async () => {
  const m = new Model('test', [], 1, () => ({ llama: '/nonexistent/llama-server', idleSeconds: 60 }));
  fs.writeFileSync(path.join(home, 'train', 'TRAINING'), '');
  assert.equal(trainingOwnsGpu(), true);
  await assert.rejects(m.ensure(), /training run is using the GPU/);
  assert.equal(m.proc, null, 'nothing was started');
  fs.rmSync(path.join(home, 'train', 'TRAINING'));
  assert.equal(trainingOwnsGpu(), false);
  process.env.PAT_NO_RELAY = '1'; fs.writeFileSync(path.join(home, 'train', 'TRAINING'), '');
  assert.equal(trainingOwnsGpu(), false, 'the benchmark copy is what is being tested: not blocked'); delete process.env.PAT_NO_RELAY;
});
