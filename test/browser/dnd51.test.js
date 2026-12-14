/* (5.1) Universal drag and drop (js/dnd.js) and App Exposé: files from the computer and from PatOS land where they are let go,
   things that can't take a drop say so, pasted screenshots are saved, the Dock opens what is dropped on it, desktop icons can
   be dropped on apps, and App Exposé shows (and closes) one app's windows. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

// a 2×2 red PNG, as the computer would give it
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8DAwMDAxMDAAAAeAQIBnNnFqwAAAABJRU5ErkJggg==';
// drags made in the page, like the browser makes them: one DataTransfer for dragstart, dragover and drop
const helpers = () => {
  window.__png = (name) => { const bin = atob(window.__PNG); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], name || 'red.png', { type: 'image/png' }); };
  window.__at = (el) => { const r = el.getBoundingClientRect(); return { clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + Math.min(r.height / 2, 40)) }; };
  window.__dropOn = (el, dt, at) => {
    const p = Object.assign(window.__at(el), at || {});
    const over = new DragEvent('dragover', Object.assign({ bubbles: true, cancelable: true, dataTransfer: dt }, p)); el.dispatchEvent(over);
    // (a drag made by a script can't change dropEffect, so "can't drop" is read from the target's dnd-no class)
    const refused = !over.defaultPrevented || !!document.querySelector('.dnd-no'); const accepted = !refused;
    if (accepted) el.dispatchEvent(new DragEvent('drop', Object.assign({ bubbles: true, cancelable: true, dataTransfer: dt }, p)));
    return { accepted, refused };
  };
  window.__dragFrom = (src) => { const dt = new DataTransfer(); src.dispatchEvent(new DragEvent('dragstart', Object.assign({ bubbles: true, cancelable: true, dataTransfer: dt }, window.__at(src)))); return dt; };
  window.__endDrag = (src, dt) => src.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt }));
};
async function open(name) {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(([png, fn]) => { window.__PNG = png; (0, eval)('(' + fn + ')')(); }, [PNG, helpers.toString()]);
  return { page, errors };
}

test('the desktop takes files from the computer, text and links, and a pasted screenshot', { skip: skipNoBrowser }, async () => {
  const { page, errors } = await open();
  const r = await page.evaluate(async () => {
    const desk = document.getElementById('desktop'); const out = {};
    const dt = new DataTransfer(); dt.items.add(window.__png('From Mac.png'));
    out.file = window.__dropOn(desk, dt, { clientX: 300, clientY: 300 });
    const t = new DataTransfer(); t.setData('text/plain', 'Buy milk'); out.text = window.__dropOn(desk, t, { clientX: 400, clientY: 300 });
    const u = new DataTransfer(); u.setData('text/uri-list', 'https://www.example.com/page'); u.setData('text/plain', 'https://www.example.com/page'); out.url = window.__dropOn(desk, u, { clientX: 500, clientY: 300 });
    // a screenshot pasted with no window in front
    const c = new DataTransfer(); c.items.add(window.__png('image.png'));
    document.body.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: c }));
    await new Promise((res) => setTimeout(res, 600));
    out.names = PatOS.fs.list('/Desktop').map((x) => x.name);
    out.clip = PatOS.fs.read('/Desktop/Text Clipping.txt'); out.link = PatOS.fs.read('/Desktop/example.com.url');
    out.pos = (PatOS.settings.desktopPositions || {})['From Mac.png'];
    return out;
  });
  assert.ok(r.file.accepted && r.text.accepted && r.url.accepted, 'the desktop takes all three');
  assert.ok(r.names.includes('From Mac.png'), 'the file from the computer is on the desktop: ' + r.names);
  assert.equal(r.clip, 'Buy milk'); assert.equal(r.link, 'https://www.example.com/page');
  assert.ok(r.names.some((n) => /^Screenshot \d{4}-\d\d-\d\d at \d\d\.\d\d\.\d\d\.png$/.test(n)), 'the pasted picture is saved as a screenshot: ' + r.names);
  assert.ok(r.pos && Math.abs(r.pos.x - 256) <= 8 && Math.abs(r.pos.y - 256) <= 8, 'it stays where it was let go: ' + JSON.stringify(r.pos));
  assert.deepEqual(errors, []);
  await page.close();
});

test('Piles: dragging a file onto a folder moves it (Alt copies); a window that can’t take it says so', { skip: skipNoBrowser }, async () => {
  const { page, errors } = await open();
  await page.evaluate(() => { PatOS.fs.mkdir('/Documents/Box'); PatOS.fs.write('/Documents/plan.txt', 'the plan'); PatOS.fs.write('/Documents/copy me.txt', 'x'); PatOS.launch('finder', { path: '/Documents' }); });
  await page.waitForSelector('.window[data-app="finder"] [data-path="/Documents/plan.txt"]');
  const r = await page.evaluate(async () => {
    const W = document.querySelector('.window[data-app="finder"]');
    const item = (p) => W.querySelector('[data-path="' + p + '"]'); const out = {};
    let src = item('/Documents/plan.txt'); let dt = window.__dragFrom(src);
    out.types = [...dt.types];
    out.chipHints = document.body.classList.contains('dnd-active');
    await new Promise((res) => setTimeout(res, 20));
    out.hint = document.body.classList.contains('dnd-active');
    out.move = window.__dropOn(item('/Documents/Box'), dt); window.__endDrag(src, dt);
    await new Promise((res) => setTimeout(res, 300));
    out.moved = [PatOS.fs.exists('/Documents/Box/plan.txt'), PatOS.fs.exists('/Documents/plan.txt')];
    out.hintAfter = document.body.classList.contains('dnd-active');
    src = item('/Documents/copy me.txt'); dt = window.__dragFrom(src);
    window.__dropOn(item('/Documents/Box'), dt, { altKey: true }); window.__endDrag(src, dt);
    await new Promise((res) => setTimeout(res, 300));
    out.copied = [PatOS.fs.exists('/Documents/Box/copy me.txt'), PatOS.fs.exists('/Documents/copy me.txt')];
    // Calculator takes nothing: the pointer says "can't drop"
    PatOS.launch('calculator'); await new Promise((res) => setTimeout(res, 500));
    const calc = document.querySelector('.window[data-app="calculator"] .win-body');
    src = item('/Documents/Box'); dt = window.__dragFrom(src);
    out.calc = window.__dropOn(calc, dt); window.__endDrag(src, dt);
    return out;
  });
  assert.ok(r.types.includes('application/x-patos-items') && r.types.includes('text/patos-path'), 'the shared format, and the old one for older code: ' + r.types);
  assert.ok(r.hint, 'while dragging, PatOS shows what can take it');
  assert.ok(r.move.accepted, 'the folder takes it'); assert.deepEqual(r.moved, [true, false], 'moved');
  assert.ok(!r.hintAfter, 'the hints go away when the drag ends');
  assert.deepEqual(r.copied, [true, true], 'Alt copies');
  assert.equal(r.calc.accepted, false, 'a window that takes nothing doesn’t take it (the browser shows "can’t drop")');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the Dock: a picture dropped on Photos opens there, apps that can’t take it dim, a file dropped on the Trash goes there', { skip: skipNoBrowser }, async () => {
  const { page, errors } = await open();
  await page.evaluate(() => { PatOS.fs.write('/Desktop/old.txt', 'bye'); PatOS.setSetting('dockPinned', ['finder', 'photos', 'calculator', 'notes']); });
  await page.waitForSelector('#dock .dock-item[data-app="photos"]');
  const r = await page.evaluate(async () => {
    const dock = (id) => document.querySelector('#dock .dock-item[data-app="' + id + '"]'); const out = {};
    const dt = new DataTransfer(); dt.items.add(window.__png('Holiday.png'));
    dock('calculator').dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    out.dim = [dock('photos').classList.contains('dnd-can'), dock('calculator').classList.contains('dnd-can')];
    out.calc = window.__dropOn(dock('calculator'), dt).accepted;
    out.photos = window.__dropOn(dock('photos'), dt).accepted;
    await new Promise((res) => setTimeout(res, 1200));
    out.saved = PatOS.fs.exists('/Downloads/Holiday.png'); out.opened = PatOS.wm.isRunning('photos');
    // a desktop icon dragged (PatOS's own drag) onto the Trash in the Dock
    const icon = document.querySelector('.desk-icon[data-path="/Desktop/old.txt"]');
    out.trash = await PatOS.dnd.dropAt(...Object.values(window.__at(dock('trash'))), [PatOS.actions.of('/Desktop/old.txt')]);
    out.gone = !PatOS.fs.exists('/Desktop/old.txt') && !!icon;
    return out;
  });
  assert.deepEqual(r.dim, [true, false], 'Photos takes pictures, Calculator dims');
  assert.equal(r.calc, false);
  assert.ok(r.photos && r.saved && r.opened, 'the picture is saved and opens in Photos: ' + JSON.stringify(r));
  assert.ok(r.trash && r.gone, 'the Trash takes it');
  assert.deepEqual(errors, []);
  await page.close();
});

test('Notes takes a dropped picture; App Exposé shows one app’s windows, closes one, and Esc leaves', { skip: skipNoBrowser }, async () => {
  const { page, errors } = await open();
  await page.evaluate(() => PatOS.launch('notes')); await page.waitForSelector('.window[data-app="notes"] [contenteditable="true"]');
  await page.evaluate(() => { const b = document.querySelector('.window[data-app="notes"] .nt-new, .window[data-app="notes"] [aria-label="New Note"]'); if (b) b.click(); });
  const notes = await page.evaluate(async () => {
    const ed = document.querySelector('.window[data-app="notes"] [contenteditable="true"]');
    const dt = new DataTransfer(); dt.items.add(window.__png()); const r = window.__dropOn(ed, dt);
    await new Promise((res) => setTimeout(res, 800)); return { accepted: r.accepted, imgs: ed.querySelectorAll('img').length };
  });
  assert.ok(notes.accepted && notes.imgs >= 1, 'the picture is in the note: ' + JSON.stringify(notes));
  await page.evaluate(() => { PatOS.launch('textedit'); PatOS.launch('textedit'); PatOS.launch('calculator'); });
  await page.waitForFunction(() => PatOS.wm.windowsOf('textedit').length === 2);
  await page.evaluate(() => PatOS.mission.enter({ app: 'textedit' }));
  await page.waitForTimeout(450);
  const shown = await page.evaluate(() => ({ head: document.querySelector('.mc-app-head') && document.querySelector('.mc-app-head').textContent, closes: document.querySelectorAll('.mc-close').length,
    scaled: PatOS.wm.windows.filter((w) => w.el.classList.contains('mc')).map((w) => w.app.id).sort(), spaces: !!document.querySelector('#mission .mc-spaces') }));
  assert.match(shown.head, /TextEdit[\s\S]*2 windows/); assert.equal(shown.closes, 2); assert.deepEqual(shown.scaled, ['textedit', 'textedit'], 'only that app’s windows'); assert.equal(shown.spaces, false);
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/expose.png' : '/dev/null' }).catch(() => {});
  await page.click('.mc-close');
  await page.waitForFunction(() => PatOS.wm.windowsOf('textedit').length === 1);
  await page.waitForFunction(() => PatOS.mission.on && document.querySelectorAll('.mc-close').length === 1, null, { timeout: 3000 });
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !PatOS.mission.on && !document.querySelector('.mc-close'));
  // the Dock's menu offers it when an app has more than one window; Alt+↓ shows the app in front
  await page.evaluate(() => { PatOS.launch('textedit'); }); await page.waitForFunction(() => PatOS.wm.windowsOf('textedit').length === 2);
  await page.keyboard.press('Alt+ArrowDown'); await page.waitForFunction(() => PatOS.mission.on && PatOS.mission.app === 'textedit');
  await page.keyboard.press('Alt+ArrowDown'); await page.waitForFunction(() => !PatOS.mission.on);
  assert.deepEqual(errors, []);
  await page.close();
});
