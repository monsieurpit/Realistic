/* Reconstructs the original PatOS files from the initial commit, starting with the 1.7.0 snapshot as the comparison base.
   The updater, account-continuity and health bridges are copied into the frozen tree; the release never reads the live tree.
   One time only: refuses to overwrite releases/1.0.0/. */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const updateManager = require('../update-manager.js');
const root = path.join(__dirname, '..');
const source = 'd81da8ae81232916590cde0e3dc3137f4392d059';
const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-1.0.0-'));
const read = (file) => fs.readFileSync(file, 'utf8');
const walkFiles = (dir, prefix) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const rel = path.join(prefix, entry.name);
  return entry.isDirectory() ? walkFiles(path.join(dir, entry.name), rel) : [rel];
});

try {
  const start = path.join(root, 'releases', '1.7.0');
  if (!fs.existsSync(path.join(start, 'index.html'))) throw new Error('The 1.7.0 release snapshot is required as the reconstruction base.');
  const tracked = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', source], { cwd: root, encoding: 'utf8' }).trim().split('\n'));
  fs.cpSync(start, staging, { recursive: true });
  walkFiles(staging, '').forEach((file) => {
    if (!tracked.has(file)) fs.unlinkSync(path.join(staging, file));
  });
  const archive = execFileSync('git', ['archive', '--format=tar', source], { cwd: root, maxBuffer: 200 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', staging], { input: archive });
  if (!read(path.join(staging, 'js/core.js')).includes("PatOS.version = '1.0'")) throw new Error('The selected source commit is not the original PatOS 1.0 source.');

  ['assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png', 'vendor/firebase.js'].forEach((file) => {
    fs.copyFileSync(path.join(root, file), path.join(staging, file));
  });
  fs.copyFileSync(path.join(root, 'js/updatemanager.js'), path.join(staging, 'js/updatemanager.js'));
  fs.copyFileSync(path.join(__dirname, 'legacy-1.0.0-bridge.js'), path.join(staging, 'js/legacy-compat.js'));
  fs.copyFileSync(path.join(__dirname, 'legacy-1.0.0-health.js'), path.join(staging, 'js/legacy-health.js'));

  fs.writeFileSync(path.join(staging, 'js/version.js'),
    '/* Frozen PatOS 1.0.0 release metadata. */\n' +
    'PatOS.version = "1.0.0";\n' +
    'PatOS.releases = [{"version":"1.0.0","date":"2026-11-02","title":{"en":"Release of PatOS","fr":"Release of PatOS"},"notes":{"en":["Release of PatOS."],"fr":["Release of PatOS."]}}];\n' +
    'PatOS.beta = null;\n' +
    'PatOS.build = {"channel":"stable","version":"1.0.0","beta":0};\n');

  const indexFile = path.join(staging, 'index.html');
  const index = read(indexFile);
  const bootTag = '  <script src="js/boot.js"></script>';
  if (!index.includes(bootTag)) throw new Error('The original index.html has no boot script marker.');
  fs.writeFileSync(indexFile, index.replace(bootTag,
    '  <script src="js/version.js"></script>\n' +
    '  <script src="js/updatemanager.js"></script>\n' +
    '  <script src="js/legacy-health.js"></script>\n' +
    '  <script type="patos/firebase" src="vendor/firebase.js"></script>\n' +
    '  <script src="js/legacy-compat.js"></script>\n' + bootTag));

  const bootFile = path.join(staging, 'js/boot.js');
  const boot = read(bootFile);
  const showLockTag = '  function showLock() {';
  if (!boot.includes(showLockTag)) throw new Error('The original boot file has no lock-screen marker.');
  fs.writeFileSync(bootFile, boot.replace(showLockTag,
    '  function showLock() {\n' +
    '    const rolledBack = window.__patosBootOK && window.__patosBootOK();\n' +
    "    if (rolledBack) setTimeout(() => PatOS.notify({ title: 'PatOS went back to the previous version', body: 'The historical version did not start, so PatOS restored the version that worked before.', icon: 'about', duration: 12000 }), 2500);"));

  const result = updateManager.create({ root }).freeze('1.0.0', staging);
  console.log('Saved ' + result.files + ' files in ' + path.relative(process.cwd(), result.dest));
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
