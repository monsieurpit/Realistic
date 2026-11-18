/* Builds dist/PatOS.html: the whole OS (including three.js) in ONE file.
   Use it as a Claude Artifact, or download it and open it on a Chromebook with no internet. */
const fs = require('fs');
const path = require('path');
const root = __dirname;
// the version number and release notes, from updates.json (newest first)
{
  // a release with a "beta" number is still being put together: only people with Beta updates on are told about it
  const all = JSON.parse(fs.readFileSync(path.join(root, 'updates.json'), 'utf8'));
  fs.writeFileSync(path.join(root, 'js', 'version.js'), require('./update-manager.js').versionJS(all));
  fs.writeFileSync(path.join(root, 'js', 'release-notes.js'), require('./update-manager.js').notesJS(all));
  // while a beta is being built, the newest finished version must be saved in its own folder (releases/<version>/), or people who
  // stay on finished versions would be given the beta files. Stop the build instead of shipping that mistake.
  const bad = require('./update-manager.js').create({ root }).problems();
  if (bad.length) { console.error('Update setup problem:\n - ' + bad.join('\n - ')); process.exit(1); }
}
// apps that load when first opened: mark them in index.html and write js/appmeta.js (see scripts/appmeta.js)
require('./scripts/appmeta.js').generate(true);
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
// inline stylesheets
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) => `<style>\n${read(href)}\n</style>`);
// inline scripts (escape any closing script tags inside the code)
// (the single file has every app inside, so apps do not load on demand there: drop the name-only list and treat lazy apps as normal)
html = html.replace(/\s*<script type="patos\/js" src="js\/appmeta\.js"><\/script>/, '').replace(/type="patos\/notes"/g, 'type="patos/js"').replace(/type="patos\/welcome"/g, 'type="patos/js"').replace(/type="patos\/kernel"/g, 'type="patos/js"').replace(/type="patos\/patai"/g, 'type="patos/js"').replace(/type="patos\/lazy"/g, 'type="patos/js"').replace(/type="patos\/notes"/g, 'type="patos/js"'); // (and the release notes are built in)
html = html.replace('<script type="patos/js" src="js/i18n.js"></script>', '<script type="patos/js" src="js/i18n-fr.js"></script>\n  <script type="patos/js" src="js/i18n.js"></script>'); // (one file: French is built in)
html = html.replace(/<script( type="patos\/(?:js|3d|pit|term)")? src="([^"]+)"><\/script>/g, (_, type, src) => `<script${type || ''}>\n${read(src).replace(/<\/script/gi, '<\\/script')}\n</script>`);
// inline the icon, drop the manifest (single-file mode)
const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('assets/icon.svg')).toString('base64');
const touch = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'assets/icon-180.png')).toString('base64');
html = html.replace(/<link rel="apple-touch-icon"[^>]*>/, `<link rel="apple-touch-icon" href="${touch}">`);
html = html.replace(/<link rel="icon"[^>]*>/, `<link rel="icon" href="${icon}">`).replace(/<link rel="manifest"[^>]*>\n?/, '');
html = html.replace('<html lang="en" data-theme="dark">', '<html lang="en" data-theme="dark" data-single-file="1">');
html = html.replace('<link rel="stylesheet"', '<link rel="stylesheet"').replace('<body>', '<body>\n  <script>window.PATOS_SINGLE_FILE = 1;</script>');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'PatOS.html'), html);
console.log('Built dist/PatOS.html (' + (html.length / 1024 / 1024).toFixed(2) + ' MB)');

// Claude Artifact version: the artifact host adds its own <!doctype>/<html>/<head>/<body>, so emit just the contents.
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta charset[^>]*>\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];
const art = head.trim() + '\n<style>html,body{height:100%;margin:0;overflow:hidden}</style>\n' + body.trim() + '\n';
fs.writeFileSync(path.join(root, 'dist', 'artifact.html'), art);
console.log('Built dist/artifact.html (' + (art.length / 1024 / 1024).toFixed(2) + ' MB)');

// Offline support and updates: sw.js is written by hand and is the same for every version (see sw.js and update-manager.js), so it is not generated here.
