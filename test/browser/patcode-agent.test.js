/* PatCode › Code with Pat (4.2 beta 3): Pat Intelligence works on a project like a careful developer, one step at a time:
   a task list, a whole file, then one block edited at a time, the checker's problems back after each change, a permission
   only after asking, a run and a build before it may finish, and a summary of exactly what changed. The PatOS server and
   Pat's computer are stood in for here. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; process.env.PATOS_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-patcode-')); srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

test('Code with Pat: tasks, one file then one block at a time, checks, asks before a permission, runs and builds before finishing, then says what changed', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const sent = [];
  const call = (say, name, args) => [...(say ? [{ type: 'delta', text: say }] : []), { type: 'tools', calls: [{ id: 'c' + sent.length, name, arguments: args }], assistant: { role: 'assistant', content: say || '', tool_calls: [{ id: 'c' + sent.length, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }];
  const CODE = 'pit state = store({count: 0})\njs.console.warn("count starts at 0")\nadd() => {\n  state.count = state.count + 1\n}\nApp() => <main>\n  <h1>{state.count}</h1>\n  <button onClick={() => add()}>+1</button>\n</main>\ndraw(App)\n';
  const STEPS = [
    () => call('Planning the work.', 'set_tasks', { tasks: ['Make the counter', 'Test it'] }),
    () => call('Writing main.pitx.', 'write_file', { name: 'main.pitx', content: 'let greeting = "hi"\n' + CODE }),
    () => call('Renaming the button.', 'edit_file', { name: 'main.pitx', old_text: '>+1</button>', new_text: '>Add one</button>' }),
    () => call('', 'complete_task', { task: 1 }),
    () => call('Asking for notifications.', 'set_permissions', { add: ['notifications', 'teleport'] }),
    () => call('Running it.', 'run_app', {}),
    () => call('', 'finish', { summary: 'too early' }), // (not tested or built yet: refused)
    () => call('Clicking Add one twice.', 'test_app', { steps: [{ click: 'Add one' }, { click: 'Add one' }], expect: '2' }),
    () => call('Building it.', 'build_app', {}),
    () => call('', 'complete_task', { task: 2 }),
    () => call('', 'finish', { summary: 'A counter with an Add one button.' })
  ];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/chat', async (r) => {
    sent.push(JSON.parse(r.request().postData())); const ev = STEPS[Math.min(sent.length, STEPS.length) - 1]();
    await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
  });
  await page.evaluate(async () => {
    window.__asked = []; PatOS.confirmBox = async (title, text) => { window.__asked.push(title + ' ' + text); return true; };
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token' });
    await PatOS.loadPitCode(); PatOS.studio.newProject({ name: 'Agent', language: 'pitcode', template: 'blank' });
    PatOS.launch('pitstudio', { project: 'Agent' });
  });
  await page.waitForSelector('.ps-patbtn'); await page.click('.ps-patbtn');
  await page.fill('.ps-agent-in', 'Make a counter'); await page.click('.ps-agent-foot .btn.primary');
  await page.waitForSelector('.ps-step.ok', { timeout: 25000 });
  const tool = (i) => JSON.parse(sent[i].messages.filter((m) => m.role === 'tool').pop().content);
  // studio mode, the project's outline
  assert.equal(sent[0].ctx.mode, 'studio'); assert.equal(sent[0].ctx.project.name, 'Agent');
  // Pat says what it's doing; the tasks are a checklist, both done
  assert.match(await page.textContent('.ps-agent-log'), /Planning the work\.[\s\S]*Writing main\.pitx\.[\s\S]*Renaming the button\./);
  // each change can be seen (Diff) and undone; Revert all is there
  await page.click('.ps-step.act .ps-steptools .ps-link >> nth=0'); assert.ok(await page.locator('.ps-dl.add').count() > 0, 'the diff shows added lines');
  assert.equal(await page.isVisible('.ps-revert'), true);
  assert.match(await page.textContent('.ps-agent-tasks'), /2\/2/); assert.equal(await page.locator('.ps-task.done').count(), 2);
  // the mistake was repaired by PitCode (or reported back); the block edit landed
  assert.ok(tool(2).fixedByPitCode.length > 0 || tool(2).problems.some((p) => p.severity === 'error'), JSON.stringify(tool(2)));
  assert.equal(tool(3).edited, 'main.pitx'); assert.deepEqual(tool(3).problems.filter((p) => p.severity === 'error'), []);
  // a permission: asked first, only real ones added
  assert.ok((await page.evaluate(() => window.__asked)).some((t) => /add permissions/i.test(t)));
  assert.deepEqual(await page.evaluate(() => PatOS.studio.loadProject('Agent').meta.permissions), ['notifications']);
  // finishing before a build is refused; after the run and the build it's accepted
  assert.match(tool(7).error, /test_app[\s\S]*build_app/); assert.equal(tool(6).errors, 0, JSON.stringify(tool(6).console));
  assert.ok(tool(6).warnings >= 1 && tool(6).console.some((l) => /^WARNING: count starts at 0/.test(l)), 'the app’s console.warn reached Pat: ' + JSON.stringify(tool(6).console));
  // the test: two real clicks inside the app's box, and the screen shows 2
  assert.equal(tool(8).passed, true, JSON.stringify(tool(8))); assert.match(tool(8).steps.join(' '), /clicked "Add one"[\s\S]*clicked "Add one"/); assert.match(tool(8).screen.text, /\b2\b/);
  assert.equal(tool(9).ok, true);
  // the file, and the summary of what changed
  assert.match(await page.evaluate(() => PatOS.studio.loadProject('Agent').files['main.pitx']), /Add one<\/button>/);
  const done = await page.textContent('.ps-step.ok'); assert.match(done, /A counter with an Add one button\.[\s\S]*Changed: main\.pitx[\s\S]*Permissions: notifications/);
  assert.deepEqual(errors.filter((e) => !/spaces\.js/.test(e)), []); await page.close(); // (Spaces reacts to the stand-in sign-in, which has no real account)
});

// (4.4, 5.0) the fixing loop: Pat "fixes" a working file into errors again and again. PatCode refuses a rewrite that would
// wipe out most of the file and refuses each change that would add a syntax error (NOT SAVED: the file stays as it was),
// gives Pat a fresh look (the place, numbered, with the real cause) at 3 and 6 tries without progress, and stops at 9
test('Code with Pat never breaks a working file or loops forever: bad changes are not saved, and it stops after 9 tries without progress', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); await boot(page, srv.base, { fresh: true });
  const sent = [];
  const call = (name, args) => [{ type: 'tools', calls: [{ id: 'c' + sent.length, name, arguments: args }], assistant: { role: 'assistant', content: '', tool_calls: [{ id: 'c' + sent.length, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }];
  const GOOD = ['pit state = store({count: 0})', 'add() => {', '  state.count = state.count + 1', '}', 'App() => <main>', '  <h1>{state.count}</h1>', '  <button onClick={() => add()}>Add</button>', '</main>', 'add()', 'draw(App)']
    .concat(Array.from({ length: 14 }, (_, i) => '// note ' + (i + 1))).join('\n');
  const STEPS = [
    () => call('write_file', { name: 'main.pitx', content: GOOD }),
    () => call('write_file', { name: 'main.pitx', content: 'App() => <main>oops' }), // (a "fix" that would wipe the file: refused)
    ...Array.from({ length: 10 }, (_, i) => () => (i % 2
      ? call('replace_lines', { name: 'main.pitx', from: 6, to: 6, text: '  <h1>{state.count</h1>' })
      : call('edit_file', { name: 'main.pitx', old_text: '<h1>{state.count}</h1>', new_text: '<h1>{state.count</h1>' }))),
    () => call('finish', { summary: 'never reached' })
  ];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/chat', async (r) => { sent.push(JSON.parse(r.request().postData())); const ev = STEPS[Math.min(sent.length, STEPS.length) - 1](); await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') }); });
  await page.evaluate(async () => {
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token' });
    await PatOS.loadPitCode(); PatOS.studio.newProject({ name: 'Loop', language: 'pitcode', template: 'blank' }); PatOS.launch('pitstudio', { project: 'Loop' });
  });
  await page.waitForSelector('.ps-patbtn'); await page.click('.ps-patbtn');
  await page.fill('.ps-agent-in', 'Make a counter'); await page.click('.ps-agent-foot .btn.primary');
  await page.waitForFunction(() => /couldn’t fix|couldn't fix/.test(document.querySelector('.ps-agent-log').textContent), null, { timeout: 30000 });
  const tool = (i) => JSON.parse(sent[i].messages.filter((m) => m.role === 'tool').pop().content);
  assert.match(tool(2).error, /losing most of the file/, 'the wiping rewrite was refused');
  assert.equal(tool(3).notSaved, true, 'the change that breaks the file was not saved: ' + JSON.stringify(tool(3)));
  assert.ok(tool(3).your_change_would_cause && tool(3).file_there_now, 'Pat is shown what its change would cause and the file as it is');
  assert.ok(sent.length <= 13, 'it stopped instead of looping: ' + sent.length + ' rounds');
  assert.ok(sent.some((s) => /fresh_look/.test(JSON.stringify(s.messages.filter((m) => m.role === 'tool').pop() || {}))), 'Pat was told to stop and look');
  assert.equal(await page.evaluate(() => PatOS.studio.loadProject('Loop').files['main.pitx']), GOOD, 'the working file was never broken');
  await page.close();
});

// (5.0) continuing where Pat left off: Pat repeats a refused finish, so Code with Pat stops it at 5 identical tries (not
// after 40 rounds). The project remembers the request: after closing and opening PatCode again, Continue picks it up
// with the same conversation, the tasks left and the goal
test('Code with Pat stops a repeated refused step and can Continue where it left off, even after PatCode is closed', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); await boot(page, srv.base, { fresh: true });
  const sent = [];
  const call = (name, args) => [{ type: 'tools', calls: [{ id: 'c' + sent.length, name, arguments: args }], assistant: { role: 'assistant', content: '', tool_calls: [{ id: 'c' + sent.length, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }];
  const CODE = 'pit state = store({count: 0})\nApp() => <main>\n  <h1>{state.count}</h1>\n</main>\ndraw(App)';
  let script = [() => call('set_tasks', { tasks: ['Make the counter', 'Add a reset'] }), () => call('write_file', { name: 'main.pitx', content: CODE }), () => call('finish', { summary: 'done?' })];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/chat', async (r) => { sent.push(JSON.parse(r.request().postData())); const ev = script[Math.min(sent.length, script.length) - 1](); await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') }); });
  await page.evaluate(async () => {
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token' });
    await PatOS.loadPitCode(); PatOS.studio.newProject({ name: 'Resume', language: 'pitcode', template: 'blank' }); PatOS.launch('pitstudio', { project: 'Resume' });
  });
  await page.waitForSelector('.ps-patbtn'); await page.click('.ps-patbtn');
  await page.fill('.ps-agent-in', 'Make a counter with a reset'); await page.click('.ps-agent-foot .btn.primary');
  await page.waitForFunction(() => /kept repeating/.test(document.querySelector('.ps-agent-log').textContent), null, { timeout: 25000 });
  assert.ok(sent.length <= 8, 'it stopped after a few identical refusals, not 40 rounds: ' + sent.length);
  assert.ok(sent.some((s) => /You made this exact call 3 times/.test((s.messages.filter((m) => m.role === 'tool').pop() || {}).content || '')), 'Pat was told it was repeating itself');
  await page.waitForSelector('.ps-agent-resume:not([hidden])');
  assert.match(await page.textContent('.ps-agent-resume'), /Make a counter with a reset[\s\S]*0\/2/);
  // closed and opened again: the request is still there to continue
  await page.evaluate(() => PatOS.wm.closeAll()); await page.waitForFunction(() => !document.querySelector('.ps-patbtn'), null, { timeout: 5000 });
  await page.evaluate(() => PatOS.launch('pitstudio', { project: 'Resume' }));
  await page.waitForSelector('.ps-patbtn'); await page.click('.ps-patbtn');
  await page.waitForSelector('.ps-agent-resume:not([hidden]) .btn.primary');
  script = [() => call('complete_task', { task: 1 }), () => [{ type: 'delta', text: 'Paused here.' }, { type: 'done' }]];
  sent.length = 0; await page.click('.ps-agent-resume:not([hidden]) .btn.primary');
  await page.waitForFunction(() => /Paused here/.test(document.querySelector('.ps-agent-log').textContent), null, { timeout: 15000 });
  const first = sent[0].messages; const last = first[first.length - 1];
  assert.match(last.content, /Continue this request where you stopped: Make a counter with a reset/);
  assert.match(last.content, /Tasks left: 1\. Make the counter; 2\. Add a reset/);
  assert.ok(first.some((m) => m.role === 'tool' && /saved/.test(m.content)), 'the earlier conversation came along');
  await page.close();
});

// (5.0) plan mode, PatOS itself, and .pit work: with "Plan first" Pat only reads, then proposes a plan (a change is refused,
// nothing is saved); Build it makes the plan's steps the tasks. Pat may use PatOS like a person (asked once): it opens
// Calculator, clicks 7 + 2 = and reads 9, and closes only what it opened. A .pit module the app doesn't use is finished
// only after a clean pit run in the Terminal, not run_app/test_app/build_app.
test('Code with Pat: plan mode proposes before changing anything, Build it follows the plan, Pat clicks in PatOS, and .pit work is tested with pit run', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  const sent = [];
  const call = (say, name, args) => [...(say ? [{ type: 'delta', text: say }] : []), { type: 'tools', calls: [{ id: 'c' + sent.length, name, arguments: args }], assistant: { role: 'assistant', content: say || '', tool_calls: [{ id: 'c' + sent.length, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }];
  const PLAN = { summary: 'A small math module with its own test run.', steps: ['Write math.pit', 'Try it in PatOS', 'Run it'], files: [{ name: 'math.pit', why: 'the add function' }], design: 'No screen: a module.', questions: [] };
  let script = [
    () => call('Looking at the project.', 'list_files', {}),
    () => call('', 'write_file', { name: 'math.pit', content: 'say 1\n' }), // (plan mode: refused)
    () => call('Here is the plan.', 'propose_plan', PLAN)
  ];
  await page.route('**/api/pat/status', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"online":true}' }));
  await page.route('**/api/pat/chat', async (r) => { sent.push(JSON.parse(r.request().postData())); const ev = script[Math.min(sent.length, script.length) - 1](); await r.fulfill({ status: 200, contentType: 'text/event-stream', body: ev.map((e) => 'data: ' + JSON.stringify(e) + '\n\n').join('') }); });
  await page.evaluate(async () => {
    window.__asked = []; PatOS.confirmBox = async (title) => { window.__asked.push(title); return true; };
    PatOS.setSetting('patAIApproved', true); PatOS.setSetting('patIntelligence', true);
    PatOS.account.signedIn = () => true; PatOS.account.cloud = async () => ({ currentToken: async () => 'test-token' });
    await PatOS.loadPitCode(); PatOS.studio.newProject({ name: 'Planned', language: 'pitcode', template: 'blank' }); PatOS.launch('pitstudio', { project: 'Planned' });
  });
  await page.waitForSelector('.ps-patbtn'); await page.click('.ps-patbtn');
  await page.click('.ps-agent-foot .ui-seg button:has-text("Plan first")');
  assert.equal((await page.textContent('.ps-agent-foot .btn.primary')).trim(), 'Plan');
  await page.fill('.ps-agent-in', 'Add a math module'); await page.click('.ps-agent-foot .btn.primary');
  await page.waitForSelector('.ps-plan', { timeout: 20000 });
  const tool = (i) => JSON.parse(sent[i].messages.filter((m) => m.role === 'tool').pop().content);
  assert.equal(sent[0].ctx.plan, true, 'the server is told it is plan mode');
  assert.match(tool(2).error, /^Plan mode/); assert.equal(await page.evaluate(() => PatOS.studio.loadProject('Planned').files['math.pit']), undefined, 'nothing was written');
  assert.equal(sent.length, 3, 'Pat stopped at the plan');
  assert.match(await page.textContent('.ps-plan'), /A small math module[\s\S]*Write math\.pit[\s\S]*Try it in PatOS[\s\S]*Run it[\s\S]*math\.pit \(the add function\)/);
  // Build it: the plan's steps are the tasks; Pat opens Calculator, clicks, reads the answer, closes it; then the .pit work
  const MOD = 'share add(a, b) => a + b\nsay add(2, 3)\n';
  script = [
    () => call('', 'write_file', { name: 'math.pit', content: MOD }),
    () => call('', 'complete_task', { task: 1 }),
    () => call('Opening Calculator.', 'patos_ui', { action: 'open', app: 'calculator' }),
    () => call('', 'patos_ui', { action: 'click', target: '7' }),
    () => call('', 'patos_ui', { action: 'click', target: '+' }),
    () => call('', 'patos_ui', { action: 'click', target: '2' }),
    () => call('', 'patos_ui', { action: 'click', target: '=' }),
    () => call('', 'patos_ui', { action: 'close' }),
    () => call('', 'complete_task', { task: 2 }),
    () => call('', 'finish', { summary: 'too early' }), // (no pit run yet: refused)
    () => call('Running it.', 'run_command', { command: 'pit run math.pit' }),
    () => call('', 'complete_task', { task: 3 }),
    () => call('', 'finish', { summary: 'math.pit adds two numbers.' })
  ];
  sent.length = 0; await page.click('.ps-plan .btn.primary');
  await page.waitForSelector('.ps-step.ok', { timeout: 30000 });
  assert.equal(sent[0].ctx.plan, false); assert.match(sent[0].messages[sent[0].messages.length - 1].content, /Build the approved plan[\s\S]*1\. Write math\.pit; 2\. Try it in PatOS; 3\. Run it/);
  assert.match(await page.textContent('.ps-agent-tasks'), /3\/3/);
  const asked = await page.evaluate(() => window.__asked); assert.equal(asked.filter((t) => /Let Pat use PatOS/.test(t)).length, 1, 'asked once: ' + JSON.stringify(asked));
  assert.equal(tool(3).opened, 'calculator'); assert.ok(tool(3).controls.some((c) => /"7"/.test(c)), JSON.stringify(tool(3).controls));
  assert.match(tool(7).did, /clicked "="/); assert.match(tool(7).text, /(^|\D)9(\D|$)/, tool(7).text);
  assert.ok(tool(8).closed, JSON.stringify(tool(8))); assert.equal(await page.evaluate(() => PatOS.wm.windows.some((w) => w.app.id === 'calculator')), false);
  assert.match(tool(10).error, /pit run/); assert.equal(tool(11).exitCode, 0, JSON.stringify(tool(11))); assert.match(tool(11).output, /5/);
  assert.match(await page.textContent('.ps-step.ok'), /math\.pit adds two numbers\.[\s\S]*Created: math\.pit/);
  assert.deepEqual(errors.filter((e) => !/spaces\.js/.test(e)), []); await page.close();
});
