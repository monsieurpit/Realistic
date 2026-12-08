/* The PatCode nightly loop's requests (pat-intelligence/eval/patcode-tasks.ts, 5.0) are fair: every .pit request has a
   correct answer that passes its own hidden test, every starting app is clean, every mistake put into an app really
   makes PitCode report an error (or, for the blank page, removes draw), and no styles request is already done. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const T = require('../../pat-intelligence/eval/patcode-tasks.ts');

const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval, queueMicrotask, Promise }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'vendor', 'pitcode.js'), 'utf8') + ';this.PitCode=PitCode;', ctx);
const P = ctx.PitCode;
const errs = (src, o) => (P.check(src, o) || []).filter((p) => p.severity === 'error');
const run = async (code, file, files, input) => { let out = ''; const q = (input || []).slice(); const r = await P.run(code, { file, files, write: (t) => { out += t; }, writeError: (t) => { out += 'ERR ' + t; }, readLine: () => (q.length ? q.shift() : null) }); return { out, failed: !!r }; };

test('every .pit request has a correct answer that passes its hidden test or its run', async () => {
  for (const t of T.PIT_TASKS) {
    for (const [n, src] of Object.entries(t.ref)) assert.deepEqual(errs(src, {}), [], t.goal.slice(0, 40) + ' ' + n);
    if (t.accept.pitTest) {
      const r = await run(t.accept.pitTest, 'hidden_test.pit', t.ref, []);
      assert.ok(!r.failed && !/✗|ERR/.test(r.out) && /✓/.test(r.out), t.goal.slice(0, 50) + '\n' + r.out);
    } else {
      const r = await run(t.ref[t.accept.run], t.accept.run, t.ref, t.accept.input);
      assert.ok(!r.failed && new RegExp(t.accept.match, 'm').test(r.out), t.goal.slice(0, 50) + '\n' + r.out);
    }
  }
});

test('every starting app is clean, and every mistake put in really breaks it', () => {
  for (const [n, s] of Object.entries(T.SEEDS)) assert.deepEqual(errs(s.main, { jsx: true }), [], 'seed ' + n);
  const fixes = T.fixTasks('style body {\n  margin: 0\n}\n'); assert.ok(fixes.length >= 20, 'enough fixing requests: ' + fixes.length);
  for (const f of fixes) {
    const bad = f.files['main.pitx'];
    if (f.runtime) assert.doesNotMatch(bad, /draw\(App\)/, f.id); else assert.ok(errs(bad, { jsx: true }).length > 0, f.id + ' should have an error');
  }
  assert.equal(new Set(fixes.map((f) => f.id)).size, fixes.length, 'ids are unique');
});

test('every styles request starts clean and not already done', () => {
  for (const t of T.PITOSS_TASKS) {
    assert.deepEqual(errs(t.startCss, { css: true }), [], t.goal.slice(0, 40));
    assert.ok(T.SEEDS[t.seed], t.seed);
    assert.ok(!t.accept.styles.every((re) => new RegExp(re).test(t.startCss)), 'already done: ' + t.goal.slice(0, 40));
  }
});

test('the nightly order mixes the kinds and keeps every request once', () => {
  const all = T.allTasks('style body {\n  margin: 0\n}\n');
  assert.equal(all.length, T.APP_TASKS.length + T.PIT_TASKS.length + T.PITOSS_TASKS.length + T.fixTasks('x').length);
  assert.equal(new Set(all.map((t) => t.id)).size, all.length);
  assert.deepEqual(all.slice(0, 4).map((t) => t.kind), ['app', 'pit', 'fix', 'pitoss']);
});
