/* The training gate (pat-intelligence/eval/gate.ts) on made-up reports: a real held-out gain with nothing else changed is
   GO; no gain, a leak into unrouted answers, a hard regression, mixed code versions or missing seeds are not. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const g = require('../../pat-intelligence/eval/gate.ts');

function write(dir, name, set, seed, results, commit = 'abc1234') {
  fs.writeFileSync(path.join(dir, 'bench-' + name + '-' + set + '-s' + seed + '-2026.json'), JSON.stringify({ summary: { name, seed, commit }, results }));
}
const item = (id, cat, lang, pass, adapter = null, text = id + (pass ? ' ok' : ' bad')) => ({ id, cat, lang, pass, fails: pass ? [] : ['x'], text, adapter });
function world({ heldoutA = 0.4, heldoutB = 0.8, leak = 0, hardFail = false, commitB = 'abc1234', seedsB = 3 } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patgate-'));
  for (let s = 1; s <= 3; s++) {
    const H = (rate, ad) => Array.from({ length: 40 }, (_, i) => item('h' + i, 'pitcode-write', i % 4 ? 'en' : 'fr', i < rate * 40, ad));
    write(dir, 'v1', 'heldout', s, H(heldoutA, null));
    if (s <= seedsB) write(dir, 'pc', 'heldout', s, H(heldoutB, 'pitcode'), commitB);
  }
  for (let s = 1; s <= 2; s++) {
    const M = (b) => Array.from({ length: 60 }, (_, i) => {
      if (i < 5) return item('m' + i, 'pitcode', 'en', b ? true : i < 3, b ? 'pitcode' : null);
      let pass = i % 3 !== 0; if (b && i - 5 < leak) pass = !pass; if (b && hardFail && i === 10) pass = false;
      return item('m' + i, i < 30 ? 'patos' : 'personality', 'en', pass, null, b && i - 5 < leak ? 'changed' : undefined);
    });
    write(dir, 'v1', 'main', s, M(false)); write(dir, 'pc', 'main', s, M(true), commitB);
  }
  return dir;
}

test('a real held-out gain, routed items better, nothing else changed: GO', () => {
  const r = g.gate(world(), 'v1', 'pc'); assert.equal(r.go, true, r.md);
});
test('no held-out gain: NO-GO', () => {
  const r = g.gate(world({ heldoutB: 0.4 }), 'v1', 'pc'); assert.equal(r.go, false); assert.match(r.md, /no significant gain/);
});
test('unrouted answers changing (a leak): NO-GO', () => {
  const r = g.gate(world({ leak: 6 }), 'v1', 'pc'); assert.equal(r.go, false); assert.match(r.md, /isolation/);
});
test('an item v1 always passes and B always fails: NO-GO', () => {
  const r = g.gate(world({ hardFail: true }), 'v1', 'pc'); assert.equal(r.go, false); assert.match(r.md, /hard regressions: m10/);
});
test('A and B from different code: NO-GO', () => {
  const r = g.gate(world({ commitB: 'def5678' }), 'v1', 'pc'); assert.equal(r.go, false); assert.match(r.md, /different code/);
});
test('missing seeds: no verdict', () => {
  const r = g.gate(world({ seedsB: 2 }), 'v1', 'pc'); assert.equal(r.go, false); assert.equal(r.missing, true);
});
test('the bootstrap interval brackets the mean and is reproducible', () => {
  const d = [1, 0, 1, 1, 0, 1, 0, 1, 1, 1]; const a = g.bootstrap(d), b = g.bootstrap(d);
  assert.deepEqual(a, b); assert.ok(a[1] <= a[0] && a[0] <= a[2]);
});
