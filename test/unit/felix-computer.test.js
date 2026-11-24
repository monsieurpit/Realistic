/* Félix plan batch 9: his simulated computer. Isolation (9.4): no path traversal, no host paths, no code execution, limits;
   deterministic work tied to skill (9.3); a web made of public facts only (9.2). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const C = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human', 'computer');

test('isolation: only virtual paths under /home/felix/, no traversal, no host paths; limits hold', async () => {
  const { safePath, Computer, LIMITS } = await import(path.join(C, 'index.ts'));
  for (const bad of ['/etc/passwd', '../secrets', '/home/felix/../../etc/passwd', '/home/felix/./x', '/home/felix//x', 'C:\\Windows', '/home/felix/a\u0000b', '/Users/patrickhoule/x', '', 42, null, '/home/felix/' + 'a'.repeat(300)]) assert.equal(safePath(bad), null, String(bad).slice(0, 40));
  assert.equal(safePath('/home/felix/code/biscuit-bot/index.js'), '/home/felix/code/biscuit-bot/index.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-pc-')); const pc = new Computer(dir, null);
  try {
    assert.equal(pc.write('/etc/hosts', 'x', new Date()), false); assert.equal(pc.write('/home/felix/../x', 'x', new Date()), false);
    assert.equal(pc.write('/home/felix/big.txt', 'x'.repeat(LIMITS.bytes + 1), new Date()), false, 'too big');
    assert.equal(pc.write('/home/felix/notes/ok.md', 'hi', new Date()), true); assert.equal(pc.read('/home/felix/notes/ok.md'), 'hi');
    assert.deepEqual(fs.readdirSync(dir).filter((f) => !/^computer\.db/.test(f)), [], 'nothing on the real disk but its database');
  } finally { pc.close(); }
});

test('no execution, no real filesystem: the computer module imports nothing that could touch the host or run code', () => {
  const src = fs.readFileSync(path.join(C, 'index.ts'), 'utf8');
  for (const bad of [/from ['"](node:)?fs['"]/, /child_process/, /\beval\s*\(/, /new Function\s*\(/, /\brequire\s*\(/, /\bimport\s*\(/, /process\.env/, /\bspawn\b|(?<!\.)\bexec(Sync)?\s*\(/]) assert.ok(!bad.test(src.replace(/"[^"\n]*"|'[^'\n]*'/g, '""')), 'found ' + bad);
});

test('his work is deterministic and follows his skill; the web shows public facts only', async () => {
  const { Computer } = await import(path.join(C, 'index.ts'));
  const mk = () => new Computer(fs.mkdtempSync(path.join(os.tmpdir(), 'felix-pc-')), null); const at = new Date('2026-11-25T23:00:00Z');
  const a = mk(), b = mk(), c = mk();
  try {
    const ra = a.session('gym-app', at, { skill: 0.3, focus: 0.6, hours: 3 }), rb = b.session('gym-app', at, { skill: 0.8, focus: 0.6, hours: 3 }), rc = c.session('gym-app', at, { skill: 0.3, focus: 0.6, hours: 3 });
    assert.ok(rb.progress > ra.progress, 'a better programmer gets further'); assert.deepEqual(ra, rc, 'the same session, the same result');
    assert.ok(a.files('/home/felix/school/').length >= 1, 'files written into his project');
    const page = a.page('reddit', { lineStatus: null, assignments: [], publicEvents: [{ what: 'Sidewalk work on Wellington', at: '' }], ramPrice: 150, weather: null });
    assert.deepEqual(page.lines, ['Sidewalk work on Wellington']); assert.equal(a.page('nowhere', {}), null);
  } finally { a.close(); b.close(); c.close(); }
});
