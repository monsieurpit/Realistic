/* Paints PatOS's heavy wallpapers once, on this Mac, so devices show a picture instead of painting it (4.4):
   assets/wallpapers/<look>.webp (2560×1600) and assets/wallpapers/thumbs/<look>.webp (384×240).
   The looks: Daylight's three times of day, Lumen's four times of day, Fold's light, dark and dusk, and the five Silks. It uses PatOS's own painter
   (js/wallpaper.js, PatOS.wallpaper._paint) in a headless browser, so the pictures are exactly what a device would paint.
   Run it after changing a painter, then bump WPV in js/wallpaper.js:   node scripts/render-wallpapers.js [look,look…] */
'use strict';
const fs = require('fs');
const path = require('path');
const { startServer, browser, boot } = require('../test/helpers.js');

const OUT = path.join(__dirname, '..', 'assets', 'wallpapers');
// look → [palette id, theme to paint it under (Fold follows light and dark mode)]
const LOOKS = {
  'daylight-day': ['daylightDay'], 'daylight-dusk': ['daylightDusk'], 'daylight-night': ['daylightNight'],
  'lumen-dawn': ['lumenDawn'], 'lumen-day': ['lumenDay'], 'lumen-dusk': ['lumenDusk'], 'lumen-night': ['lumenNight'],
  'fold-dark': ['fold', 'dark'], 'fold-light': ['fold', 'light'], 'fold-dusk': ['dusk'],
  silk: ['silk'], obsidian: ['obsidian'], embersilk: ['embersilk'], glacier: ['glacier'], dune: ['dune']
};

(async () => {
  fs.mkdirSync(path.join(OUT, 'thumbs'), { recursive: true });
  const srv = await startServer(); const b = await browser(); const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await boot(page, srv.base, { fresh: true });
    let total = 0;
    const only = process.argv[2] ? process.argv[2].split(',') : null;
    for (const [look, [id, theme]] of Object.entries(LOOKS)) {
      if (only && !only.includes(look)) continue;
      const out = await page.evaluate(({ id, theme, look }) => {
        const root = document.documentElement; const before = root.dataset.theme;
        if (theme) root.dataset.theme = theme;
        const key = PatOS.wallpaper._preKey(id);
        const shot = (w, h, q) => { const c = document.createElement('canvas'); PatOS.wallpaper._paint(c, id, w, h); return c.toDataURL('image/webp', q); };
        const big = shot(2560, 1600, 0.86), small = shot(384, 240, 0.82);
        if (theme) { if (before) root.dataset.theme = before; else delete root.dataset.theme; }
        return { key, big, small, look };
      }, { id, theme, look });
      if (out.key !== look) throw new Error(look + ': the painter calls this look "' + out.key + '"');
      for (const [file, url] of [[path.join(OUT, look + '.webp'), out.big], [path.join(OUT, 'thumbs', look + '.webp'), out.small]]) {
        if (!url.startsWith('data:image/webp')) throw new Error('this browser did not make a WebP picture');
        const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(file, buf); total += buf.length;
      }
      console.log('  ' + look.padEnd(12) + ' ok');
    }
    console.log('wallpapers: ' + Object.keys(LOOKS).length + ' looks, ' + (total / 1048576).toFixed(1) + ' MB in assets/wallpapers/');
  } finally { await b.close(); srv.stop(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
