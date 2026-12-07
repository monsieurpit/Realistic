/* Liquid Glass (css/glass.css, js/shell.js): one material system with three tiers, a lens on the Dock's edges in Chromium,
   a menu bar that reads the wallpaper under it, glass titlebars over opaque window contents, and every way to turn it down. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { startServer, browser, boot, skipNoBrowser } = require('../helpers');

let srv, b;
test.before(async () => { if (skipNoBrowser) return; srv = await startServer(); b = await browser(); });
test.after(async () => { if (b) await b.close(); if (srv) srv.stop(); });

const look = (page) => page.evaluate(() => {
  const cs = (sel) => { const e = document.querySelector(sel); return e ? getComputedStyle(e) : null; };
  const win = document.querySelector('.window:not(.tb-hidden)');
  return {
    cls: document.documentElement.className, wpTop: document.documentElement.dataset.wpTop || null,
    dock: cs('#dock').backdropFilter, dockBg: cs('#dock').backgroundColor, lens: document.querySelector('#dock').style.getPropertyValue('--lg-lens'),
    menubarColor: cs('#menubar').color,
    window: win ? getComputedStyle(win).backdropFilter : null, titlebar: win ? getComputedStyle(win.querySelector('.titlebar')).backdropFilter : null,
    body: win ? getComputedStyle(win.querySelector('.win-body')).backgroundImage : null
  };
});

test('the glass is see-through, the Dock bends at its edges, and only titlebars (not whole windows) blur', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => PatOS.launch('textedit')); await page.waitForSelector('.window .titlebar'); await page.waitForTimeout(400);
  const g = await look(page);
  assert.match(g.cls, /\blg-on\b/); assert.match(g.cls, /\blg-refract\b/, 'Chromium gets the lens');
  assert.match(g.dock, /blur\(0px\)/, 'the Dock is the clear tier (no blur on top: the lens frosts only its edge): ' + g.dock);
  assert.match(g.dock, /saturate\(1\.0[0-6]\) brightness\(1\)/, 'the Dock\'s own look (4.2 beta 8: a clear slab; 5.0: barely saturated, like real glass) wins over the shared rule: ' + g.dock);
  assert.match(g.dock, /url\("?#lg-lens-\d+"?\)/, 'the Dock uses a lens made for its size: ' + g.dock);
  const filterOk = await page.evaluate((id) => { const f = document.getElementById(id); return !!(f && f.querySelector('feImage') && f.querySelector('feDisplacementMap')); }, g.lens.replace(/^url\(#|\)$/g, ''));
  assert.ok(filterOk, 'the lens filter exists: ' + g.lens);
  const alpha = Number((g.dockBg.match(/[\d.]+(?=\))/) || ['1'])[0]); assert.ok(alpha <= 0.06, 'the Dock tint is transparent: ' + g.dockBg);
  assert.equal(g.window, 'none', 'a window does not blur everything behind it');
  assert.match(g.titlebar, /blur/, 'its titlebar is glass');
  assert.match(g.body, /linear-gradient/, 'its contents sit on an opaque layer');
  assert.deepEqual(errors, []); await page.close();
});

test('the menu bar follows the wallpaper under it, not the theme', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => { PatOS.setSetting('theme', 'dark'); PatOS.setSetting('wallpaper', 'sunrise'); }); await page.waitForTimeout(400);
  let g = await look(page); assert.equal(g.wpTop, 'light'); assert.equal(g.menubarColor, 'rgb(17, 17, 17)', 'dark words over a light picture, even in dark mode');
  await page.evaluate(() => { PatOS.setSetting('theme', 'light'); PatOS.setSetting('wallpaper', 'midnight'); }); await page.waitForTimeout(400);
  g = await look(page); assert.equal(g.wpTop, 'dark'); assert.equal(g.menubarColor, 'rgb(255, 255, 255)', 'white words over a dark picture, even in light mode');
  await page.close();
});

test('Tinted, Reduce transparency, the system preference, and Liquid Glass off all work and are in Settings', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => PatOS.setSetting('glassStyle', 'tinted')); let g = await look(page);
  assert.match(g.cls, /\blg-tinted\b/); const alpha = Number((g.dockBg.match(/[\d.]+(?=\))/) || ['0'])[0]); assert.ok(alpha > 0.3, 'tinted is thicker: ' + g.dockBg);
  await page.evaluate(() => PatOS.setSetting('reduceTransparency', true)); g = await look(page);
  assert.equal(g.dock, 'none', 'no blur with Reduce transparency'); assert.doesNotMatch(g.cls, /\blg-refract\b/);
  await page.evaluate(() => PatOS.setSetting('reduceTransparency', false));
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(100); g = await look(page);
  assert.match(g.cls, /\breduce-motion\b/, 'the system asking for less motion counts');
  await page.evaluate(() => PatOS.setSetting('liquidGlass', false)); g = await look(page);
  assert.doesNotMatch(g.cls, /\blg-on\b/); assert.equal(g.lens, '', 'no lens without Liquid Glass');
  await page.evaluate(() => { PatOS.setSetting('liquidGlass', true); PatOS.launch('settings', { pane: 'appearance' }); });
  await page.waitForSelector('.st-main h3:has-text("Liquid Glass")');
  const labels = await page.$$eval('.st-main .st-row .st-rl span', (els) => els.map((e) => e.textContent.trim()));
  for (const l of ['Liquid Glass', 'Glass style', 'Lens edges', 'Reduce transparency']) assert.ok(labels.includes(l), l + ' in ' + labels.join('|'));
  assert.ok(!labels.includes(''), 'no setting without a name');
  assert.deepEqual(errors, []); await page.close();
});

test('a notification does not cover an open Control Center', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); await boot(page, srv.base, { fresh: true });
  await page.click('#mb-cc'); await page.waitForSelector('#control-center:not(.hidden)');
  await page.evaluate(() => PatOS.notify({ title: 'Hello', body: 'Over the panel?', icon: 'notes' })); await page.waitForTimeout(700);
  const [cc, t] = await page.evaluate(() => [document.querySelector('#control-center').getBoundingClientRect().toJSON(), document.querySelector('#toasts .toast').getBoundingClientRect().toJSON()]);
  assert.ok(t.right <= cc.left + 1, 'the toast is beside the panel: ' + JSON.stringify({ cc, t }));
  await page.close();
});

test('every glass surface is a thick pane: Control Center tiles and menus get a lens, and their rim takes the color behind them', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.click('#mb-cc'); await page.waitForSelector('#control-center:not(.hidden) .cc-tile'); await page.waitForTimeout(400);
  const tile = await page.evaluate(() => { const t = document.querySelector('#control-center .cc-tile'); const id = t.style.getPropertyValue('--lg-lens').replace(/^url\(#|\)$/g, ''); const f = document.getElementById(id);
    return { lens: t.style.getPropertyValue('--lg-lens'), bf: getComputedStyle(t).backdropFilter, boost: f ? Array.from(f.querySelectorAll('feColorMatrix')).filter((m) => m.getAttribute('result') !== 'bleed').filter((m) => !['1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'].includes(m.getAttribute('values'))).length : -1, split: f ? [...f.querySelectorAll('feColorMatrix')].filter((x) => x.getAttribute('result') !== 'bleed').length : 0, shadeStep: f ? Array.from(f.querySelectorAll('feComposite[operator="arithmetic"]')).map((e) => [e.getAttribute('k1'), e.getAttribute('k2')].join('/')) : [],
      masks: f ? f.querySelectorAll('feImage').length : 0, flood: f && f.querySelector('feFlood').getAttribute('flood-color'), after: getComputedStyle(t, '::after').content, afterBg: getComputedStyle(t, '::after').backgroundImage, afterBorder: getComputedStyle(t, '::after').borderTopWidth }; });
  assert.match(tile.lens, /^url\(#lg-lens-\d+\)$/, 'a tile has its own lens');
  assert.match(tile.bf, /url\(/, 'and uses it: ' + tile.bf);
  // (3.3 renderer) color matrices may only take red, green or blue apart (the rainbow edge bends each by its own amount) and
  // those three add back up to the picture as it was: no color is boosted or added. (4.2 beta 7) The one exception is the
  // frosted edge's color bleeding (result bleed): it saturates the background's own colors, only where the frost map shows it
  assert.equal(tile.boost, 0, 'no color is boosted or added: the glass is the color of what is behind');
  assert.ok(tile.split === 0 || tile.split === 3, 'red, green and blue, each once: ' + tile.split);
  assert.equal(tile.shadeStep.filter((x) => x === '.3/.85' || x === '.7/.65').length, 1, 'the bevel is shaded in one cheap step (bent × (.85 + .3 × shade), or the slab\'s .65 + .7 × shade): ' + tile.shadeStep);
  assert.ok(tile.shadeStep.filter((x) => x !== '.3/.85' && x !== '.7/.65').every((x) => /^\/1$/.test(x)), 'every other step only adds (the light on the rim, the colors put back together): ' + tile.shadeStep);
  assert.ok(tile.masks >= 4 && tile.masks <= 6, '(4.2 beta 8: the slab lens has no rim light, so 4) one picture bends, one shades the bevel, one is the light on the rim (and its band, for the rainbow edge), one frosts the edge and one is the light bouncing inside (4.2 beta 7): ' + tile.masks);
  assert.equal(tile.flood, 'rgb(128,128,128)', 'where the map is missing nothing moves (no flashing bar)');
  // (4.2 beta 7) the only thing on the face is the reflection: one faint radial band, no border; the bevel itself stays clear glass
  assert.ok(tile.after === 'none' || (/^radial-gradient/.test(tile.afterBg) && tile.afterBorder === '0px'), 'with the lens, nothing is painted on the bevel (it stays clear glass): ' + tile.afterBg);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#control-center .cc-tile.cc-slider')).borderTopLeftRadius), '999px', 'a slider tile is a pill');
  await page.keyboard.press('Escape'); await page.click('.mb-logo'); await page.waitForSelector('.menu'); await page.waitForTimeout(300);
  assert.match(await page.evaluate(() => document.querySelector('.menu').style.getPropertyValue('--lg-lens')), /lg-lens/, 'a menu that just opened gets a lens too');
  assert.deepEqual(errors, []); await page.close();
});

test('one fixed light for all the glass, readable words over busy pictures, and glass that lifts when pressed', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  // the light leans toward the pointer
  const angle = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--g-angle').trim());
  await page.mouse.move(20, 400); await page.waitForTimeout(50); const left = await angle();
  await page.mouse.move(1260, 400); await page.waitForTimeout(50); const right = await angle();
  assert.equal(left, '150deg'); assert.equal(right, '150deg', 'the light stays put (a moving light made the rims jump)');
  // a smooth wallpaper is not busy; a picture full of fine detail is, and glass with words thickens over it
  await page.evaluate(() => PatOS.setSetting('wallpaper', 'sunrise')); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.wpBusy || null), null);
  const busy = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 960; c.height = 640; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 960, 640); x.fillStyle = '#000'; for (let i = 0; i < 960; i += 20) for (let j = 0; j < 640; j += 20) if ((i + j) % 40 === 0) x.fillRect(i, j, 20, 20); return c.toDataURL('image/png'); });
  await page.evaluate((u) => { PatOS.setSetting('customWallpaper', u); PatOS.setSetting('wallpaper', 'custom'); }, busy); await page.waitForTimeout(800);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.wpBusy || null), '1');
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--g-blur').trim()), '4px');
  // pressing a Control Center tile lifts it, like Apple's interactive glass (Task 14; before, it sank in): no inner shade,
  // a wider shadow under it
  await page.click('#mb-cc'); await page.waitForSelector('#control-center:not(.hidden) .cc-tile'); await page.waitForTimeout(300);
  // (the pressed state is forced through the DevTools protocol: a real held click is flaky, because Control Center can redraw
  // its tiles while the button is down, and a redrawn tile is no longer the one being pressed)
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#control-center .cc-tile.cc-slider' });
  await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] }); await page.waitForTimeout(500);
  const pressed = await page.evaluate(() => getComputedStyle(document.querySelector('#control-center .cc-tile.cc-slider')).boxShadow);
  await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
  assert.doesNotMatch(pressed, /inset/, 'pressed glass does not sink: ' + pressed);
  assert.match(pressed, /0px 14px 30px -6px/, 'it lifts: ' + pressed);
  assert.deepEqual(errors, []); await page.close();
});

test('buttons and search bars are glass: capsules with a light rim, see-through in a titlebar, recessed fields', { skip: skipNoBrowser }, async () => {
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errors = await boot(page, srv.base, { fresh: true });
  await page.evaluate(() => PatOS.launch('settings', { pane: 'appearance' })); await page.waitForSelector('.st-search'); await page.waitForTimeout(300);
  const st = await page.evaluate(() => { const cs = (e) => getComputedStyle(e);
    const search = document.querySelector('.st-search'), btn = document.querySelector('.window .st-main .btn:not(.primary):not(.danger)') || document.querySelector('.window .btn:not(.primary):not(.danger)');
    return { searchBg: cs(search).backgroundImage, searchR: cs(search).borderTopLeftRadius, searchShadow: cs(search).boxShadow, btnBg: btn ? cs(btn).backgroundImage : null, btnR: btn ? cs(btn).borderTopLeftRadius : null }; });
  assert.match(st.searchBg, /(conic|linear)-gradient\([^)]*rgba\(255, 255, 255/, 'the search bar has the glass rim: ' + st.searchBg);
  assert.equal(st.searchR, '999px', 'search bars are capsules');
  assert.match(st.searchShadow, /inset/, 'fields are recessed');
  if (st.btnBg) { assert.match(st.btnBg, /conic-gradient/, 'buttons have the glass rim'); assert.equal(st.btnR, '999px', 'buttons are capsules'); }
  await page.evaluate(() => { PatOS.wm.closeAll(); PatOS.launch('finder'); }); await page.waitForSelector('.window .titlebar .tbtn'); await page.waitForTimeout(300);
  const tb = await page.evaluate(() => { const t = document.querySelector('.window .titlebar .tbtn'); const c = getComputedStyle(t); return { bg: c.backgroundImage, r: c.borderTopLeftRadius }; });
  assert.doesNotMatch(tb.bg, /conic-gradient/, 'a titlebar button has no opaque base: it is see-through: ' + tb.bg);
  assert.equal(tb.r, '999px');
  assert.deepEqual(errors, []); await page.close();
});
