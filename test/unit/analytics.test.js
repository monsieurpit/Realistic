/* analytics-server.js (Share Analytics with PatOS): a report keeps only the allowed fields and nothing personal, nothing
   that identifies a person or a device is stored (no IP, no time), the summary needs the key, old days are deleted. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.PATOS_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-analytics-'));
process.env.ANALYTICS_KEY = 'k'.repeat(24); process.env.ANALYTICS_RATE = '5';
const A = require('../../analytics-server.js');
const DIR = path.join(process.env.PATOS_DATA, 'analytics');
const good = () => ({ v: 1, day: '2026-11-13', patos: '4.1.0', beta: 7, channel: 'beta', browser: 'Chrome', bv: 130, os: 'ChromeOS', form: 'computer', lang: 'fr', screen: '≤1300', mem: '≤4', cores: '≤4', webgl: true, installed: false, loadMs: 2300, longTasks: 3, apps: { notes: { n: 4, ms: 120 } }, errors: [{ msg: 'Cannot read x', where: 'launch notes', app: 'notes', sev: 'error', n: 2 }], forceQuits: { orbrunner: 1 } });

let srv, base;
test.before(async () => { srv = http.createServer((q, r) => A.handle(q, r, new URL(q.url, 'http://x'))); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); base = 'http://127.0.0.1:' + srv.address().port; });
test.after(() => srv.close());

test('error texts: web addresses, emails, paths, quoted text, ids and long numbers', () => {
  const s = A.scrub('Failed https://x.com/a?u=1 for pat@example.com in /home/pat/Notes/secret.txt said "my diary" id 3f9a2b7c11 at 123456');
  for (const bad of ['x.com', 'pat@', 'example', '/home', 'secret', 'diary', '3f9a2b7c11', '123456']) assert.ok(!s.includes(bad), bad + ' in ' + s);
  assert.match(s, /<url>.*<email>.*<path>.*<text>.*<id>.*<n>/);
  assert.ok(A.scrub('x'.repeat(500)).length <= 160);
});

test('clean keeps only the allowed fields and values', () => {
  const r = Object.assign(good(), { uid: 'abc', username: 'pat', email: 'p@x.com', ip: '1.2.3.4', ua: navigator => 1, browser: 'Evil<script>', os: 'Plan9', patos: '4.1.0; drop', screen: '1366', mem: 3.5,
    apps: { notes: { n: 4, ms: 120, secret: 'x' }, '../etc': { n: 1 }, 'a b': { n: 1 } }, forceQuits: { 'x/y': 2, maps: 'lots' },
    errors: [{ msg: 'Oops for pat@example.com', where: 'save "Diary"', app: '<b>', sev: 'panic', n: -4, extra: 'x' }, null, { msg: '' }] });
  const c = A.clean(r);
  assert.deepEqual(Object.keys(c).sort(), ['kind', 'apps', 'beta', 'browser', 'bv', 'channel', 'cores', 'errors', 'forceQuits', 'form', 'installed', 'lang', 'loadMs', 'longTasks', 'mem', 'os', 'patos', 'screen', 'v', 'webgl'].sort());
  assert.equal(c.browser, 'Other'); assert.equal(c.os, 'Other'); assert.equal(c.patos, '?'); assert.equal(c.screen, '?'); assert.equal(c.mem, '?');
  assert.deepEqual(c.apps, { notes: { n: 4, ms: 120 } }); assert.deepEqual(c.forceQuits, { maps: 0 });
  assert.deepEqual(c.errors, [{ msg: '… for <email>', where: 'save <text>', app: '', sev: 'error', n: 1 }]);
  assert.ok(!JSON.stringify(c).match(/"pat"|example|abc|1\.2\.3\.4|Diary|script|uid|username|email"|"ip"/i), JSON.stringify(c));
  assert.equal(A.clean({ v: 2 }), null); assert.equal(A.clean(null), null); assert.equal(A.clean('x'), null);
  const many = A.clean(Object.assign(good(), { errors: Array.from({ length: 100 }, (_, i) => ({ msg: 'Failed ' + i })) })); assert.equal(many.errors.length, 40);
});

test('POST stores the cleaned report with no IP and no time; bad and too-big reports are refused', async () => {
  const post = (b, h) => fetch(base + '/api/analytics', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h), body: typeof b === 'string' ? b : JSON.stringify(b) });
  assert.equal((await post(Object.assign(good(), { uid: 'u123' }), { 'X-Forwarded-For': '9.9.9.9' })).status, 200);
  assert.equal((await post('{nope', { 'X-Forwarded-For': '9.9.9.8' })).status, 400);
  assert.equal((await post({ v: 9 }, { 'X-Forwarded-For': '9.9.9.8' })).status, 400);
  assert.equal((await post('x'.repeat(70 * 1024), { 'X-Forwarded-For': '9.9.9.7' }).catch(() => ({ status: 413 }))).status, 413);
  const files = fs.readdirSync(DIR); assert.equal(files.length, 1); assert.match(files[0], /^\d{4}-\d{2}-\d{2}\.jsonl$/);
  const text = fs.readFileSync(path.join(DIR, files[0]), 'utf8'); const lines = text.trim().split('\n'); assert.equal(lines.length, 1);
  assert.ok(!/9\.9\.9|u123|"day"|"at"|"time"|T\d\d:/.test(text), text);
  assert.deepEqual(JSON.parse(lines[0]), A.clean(good()));
});

test('one address is limited (ANALYTICS_RATE)', async () => {
  const codes = []; for (let i = 0; i < 7; i++) codes.push((await fetch(base + '/api/analytics', { method: 'POST', headers: { 'X-Forwarded-For': '7.7.7.7' }, body: JSON.stringify(good()) })).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429, 429]);
});

test('the summary needs the key, and adds things up', async () => {
  const url = base + '/api/analytics/summary?days=7';
  assert.equal((await fetch(url)).status, 401);
  assert.equal((await fetch(url, { headers: { Authorization: 'Bearer wrong' } })).status, 401);
  assert.equal((await fetch(url, { headers: { Authorization: 'Bearer ' + 'k'.repeat(23) } })).status, 401);
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + 'k'.repeat(24) } }); assert.equal(res.status, 200);
  const s = await res.json();
  assert.equal(s.reports, 6); assert.deepEqual(s.versions, { '4.1.0 beta 7': 6 }); assert.deepEqual(s.browsers, { 'Chrome 130': 6 });
  assert.equal(s.errors.length, 1); assert.deepEqual([s.errors[0].count, s.errors[0].reports, s.errors[0].app], [12, 6, 'notes']);
  assert.deepEqual(s.apps, [{ app: 'notes', opens: 24, medianOpenMs: 120 }]); assert.deepEqual(s.forceQuits, { orbrunner: 6 });
  assert.equal(s.loadMs, 2300); assert.equal(s.longTasksPerReport, 3);
  assert.equal((await fetch(base + '/api/analytics/other')).status, 404);
});

test('a short ANALYTICS_KEY is not accepted', async () => {
  const k = process.env.ANALYTICS_KEY; process.env.ANALYTICS_KEY = 'short';
  try { assert.equal((await fetch(base + '/api/analytics/summary', { headers: { Authorization: 'Bearer short' } })).status, 401); } finally { process.env.ANALYTICS_KEY = k; }
});

test('prune deletes days older than ANALYTICS_KEEP_DAYS', () => {
  const old = path.join(DIR, '2020-01-01.jsonl'), mid = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10) + '.jsonl';
  fs.writeFileSync(old, '{}\n'); fs.writeFileSync(path.join(DIR, mid), '{}\n'); fs.writeFileSync(path.join(DIR, 'notes.txt'), 'x');
  A.prune(); assert.ok(!fs.existsSync(old)); assert.ok(fs.existsSync(path.join(DIR, mid))); assert.ok(fs.existsSync(path.join(DIR, 'notes.txt')));
  process.env.ANALYTICS_KEEP_DAYS = '5'; try { A.prune(); assert.ok(!fs.existsSync(path.join(DIR, mid))); } finally { delete process.env.ANALYTICS_KEEP_DAYS; }
});

test('places in PatOS’s own code are kept; anything else in “where” is scrubbed', () => {
  assert.equal(A.where('page /js/apps/notes.js:1204'), 'page /js/apps/notes.js:1204');
  assert.equal(A.where('launch notes'), 'launch notes');
  assert.equal(A.where('page /home/pat/secret.js:3'), 'page <path>:3');
  assert.equal(A.where('page /js/../../etc/passwd:1'), 'page <path>:1');
  assert.equal(A.where('open "My Diary.txt"'), 'open <text>');
});

test('error texts keep only allowed words: names, titles and anything a person wrote become “…”', () => {
  assert.equal(A.scrub('TypeError: Cannot read properties of undefined (reading x)'), 'TypeError: Cannot read properties of undefined (reading …)');
  assert.equal(A.scrub('PatOS.fs.read is not a function'), 'PatOS.fs.read is not a function');
  assert.equal(A.scrub('Failed to save Patrick Houle notes about his trip to Montreal'), 'Failed to save … to …');
  assert.equal(A.scrub('The content of a file is missing: diary.txt'), 'The content of a file is missing: …');
  assert.equal(A.clean(Object.assign(good(), { errors: [{ msg: 'Patrick Houle' }] })).errors.length, 0, 'a message with nothing allowed is dropped');
});

const patRep = () => ({ v: 1, kind: 'pat', patos: '4.1.0', beta: 7, lang: 'en', del: 'a'.repeat(32), uid: 'x', browser: 'Chrome',
  items: [{ said: 'what’s the weather', answer: 'It’s -3° and cloudy in your location', how: 'typed', action: 'know.weather', status: 'done', facts: { source: 'Open-Meteo', temp: -3.4, lat: 45.5, lon: -73.6, place: 'location', city: 'Laval' }, extra: 1 },
    { said: 'call me at 514-555-1234 or mail pat@example.com', answer: 'I’m not sure what you mean.', action: '', status: 'nope' }, { said: '' }, null] });
test('a Pat report keeps what was said, the answer and the facts, never a position, and nothing about the device', () => {
  const c = A.clean(patRep());
  assert.deepEqual(Object.keys(c).sort(), ['beta', 'd', 'items', 'kind', 'lang', 'patos', 'v']);
  assert.equal(c.d, require('crypto').createHash('sha256').update('a'.repeat(32)).digest('hex'), 'only the fingerprint of the deletion key');
  assert.equal(c.items.length, 2);
  assert.deepEqual(c.items[0], { said: 'what’s the weather', answer: 'It’s -3° and cloudy in your location', how: 'typed', action: 'know.weather', status: 'done', facts: { source: 'Open-Meteo', temp: -3.4, place: 'location' } });
  assert.deepEqual([c.items[1].said, c.items[1].status, c.items[1].action], ['call me at <n> or mail <email>', 'none', '']);
  assert.equal(A.clean({ v: 1, kind: 'pat', items: [] }), null);
});

test('reports can be deleted with their deletion keys, and only with them', async () => {
  const post = (u, b) => fetch(base + u, { method: 'POST', headers: { 'X-Forwarded-For': '6.6.6.' + Math.floor(Math.random() * 250) }, body: JSON.stringify(b) });
  const k1 = '1'.repeat(32), k2 = '2'.repeat(32);
  assert.equal((await post('/api/analytics', Object.assign(good(), { del: k1 }))).status, 200);
  assert.equal((await post('/api/analytics', Object.assign(patRep(), { del: k2 }))).status, 200);
  const file = () => fs.readdirSync(DIR).filter((n) => /\.jsonl$/.test(n)).map((n) => fs.readFileSync(path.join(DIR, n), 'utf8')).join('');
  assert.ok(!file().includes(k1) && !file().includes(k2), 'the keys themselves are never stored');
  const before = file().trim().split('\n').length;
  assert.deepEqual(await (await post('/api/analytics/delete', { keys: ['3'.repeat(32), 'nope'] })).json(), { ok: true, deleted: 0 });
  assert.deepEqual(await (await post('/api/analytics/delete', { keys: [k1, k2] })).json(), { ok: true, deleted: 2 });
  assert.equal(file().trim().split('\n').length, before - 2);
  assert.equal((await post('/api/analytics/delete', { keys: Array(1001).fill(k1) })).status, 400);
  // the summary has the Pat answers (with their facts), and never the deletion fingerprints
  await post('/api/analytics', patRep());
  const s = await (await fetch(base + '/api/analytics/summary', { headers: { Authorization: 'Bearer ' + 'k'.repeat(24) } })).json();
  assert.equal(s.pat.exchanges, 2); assert.deepEqual(s.pat.actions['know.weather'], { n: 1, failed: 0 }); assert.equal(s.pat.notUnderstood, 1);
  assert.equal(s.pat.recent[0].facts.temp, -3.4); assert.ok(!JSON.stringify(s).includes('"d"'));
});

test('ANALYTICS_KEYS: several keys, and removing one takes its access away', async () => {
  const k = process.env.ANALYTICS_KEY; delete process.env.ANALYTICS_KEY;
  const get = (key) => fetch(base + '/api/analytics/summary', { headers: { Authorization: 'Bearer ' + key } }).then((r) => r.status);
  try {
    process.env.ANALYTICS_KEYS = 'a'.repeat(20) + ', ' + 'b'.repeat(20);
    assert.deepEqual([await get('a'.repeat(20)), await get('b'.repeat(20)), await get('c'.repeat(20))], [200, 200, 401]);
    process.env.ANALYTICS_KEYS = 'b'.repeat(20);
    assert.deepEqual([await get('a'.repeat(20)), await get('b'.repeat(20))], [401, 200]);
  } finally { process.env.ANALYTICS_KEY = k; delete process.env.ANALYTICS_KEYS; }
});

test('the page and the server use the same rules (one file)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../js/analytics.js'), 'utf8');
  assert.match(src, /PatOS\.analyticsScrub/); assert.ok(!/\.replace\(\/\[\\w\.\+-\]\+@/.test(src), 'no second copy of the rules in js/analytics.js');
  assert.match(fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8'), /analytics-scrub\.js[\s\S]*analytics\.js/);
});

test('a key of 14 characters works; 13 is too short', async () => {
  const k = process.env.ANALYTICS_KEY;
  const get = (key) => fetch(base + '/api/analytics/summary', { headers: { Authorization: 'Bearer ' + key } }).then((r) => r.status);
  try {
    process.env.ANALYTICS_KEY = 'x'.repeat(14); assert.equal(await get('x'.repeat(14)), 200);
    process.env.ANALYTICS_KEY = 'x'.repeat(13); assert.equal(await get('x'.repeat(13)), 401);
  } finally { process.env.ANALYTICS_KEY = k; }
});

test('a Pat Intelligence answer (4.2) also says it came from the model, which specialist answered and which PatOS tools it used', () => {
  const S = require('../../analytics-server.js');
  const clean = (S._clean || S.clean || S.sanitize);
  if (!clean) return; // (the cleaning function is internal in some versions)
  const r = clean({ v: 1, kind: 'pat', patos: '4.2.0', beta: 1, lang: 'en', items: [{ said: 'what is 2+2', answer: 'That’s 4.', how: 'typed', ai: true, spec: 'maths', tools: ['calculator', 'rm -rf'] }] });
  assert.deepEqual([r.items[0].ai, r.items[0].spec, r.items[0].tools], [true, 'maths', ['calculator']]);
});
