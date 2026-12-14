/* (5.2) PatOS Data restarts on new code in macdb/ by itself, only when it's safe: committed, settled, and loading. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { codeWatch } = require('../../macdb/agent.js');

test('restarts only on new code that is committed, settled and loads', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codewatch-'));
  fs.writeFileSync(path.join(dir, 'ops.js'), 'module.exports = 1;');
  let committed = true, loads = true, restarts = 0; const logs = [];
  const w = codeWatch({ dir, every: 0, committed: () => committed, loads: () => loads, onUpdate: () => restarts++, log: (m) => logs.push(m) });
  assert.equal(w.check(), 'same', 'nothing changed');
  fs.writeFileSync(path.join(dir, 'ops.js'), 'module.exports = 2;');
  assert.equal(w.check(), 'settling', 'waits one more check after a change');
  committed = false; assert.equal(w.check(), 'uncommitted', 'an unfinished edit is never picked up');
  committed = true; loads = false;
  assert.equal(w.check(), 'broken'); assert.equal(w.check(), 'broken'); assert.equal(logs.length, 1, 'said once');
  assert.equal(restarts, 0);
  loads = true; assert.equal(w.check(), 'restart'); assert.equal(restarts, 1);
  // a file added counts too; going back to the code it started with doesn't restart
  const w2 = codeWatch({ dir, every: 0, committed: () => true, loads: () => true, onUpdate: () => restarts++, log: () => {} });
  fs.writeFileSync(path.join(dir, 'extra.js'), '');
  assert.equal(w2.check(), 'settling'); fs.unlinkSync(path.join(dir, 'extra.js')); assert.equal(w2.check(), 'same');
  assert.equal(restarts, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the real check: the macdb code loads in a separate Node', () => {
  const dir = path.join(__dirname, '..', '..', 'macdb');
  let restarts = 0;
  const w = codeWatch({ dir, every: 0, committed: () => true, onUpdate: () => restarts++, log: () => {} });
  assert.equal(w.check(), 'same'); assert.equal(restarts, 0);
});
