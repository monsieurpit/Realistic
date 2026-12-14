/* The cloud tests (5.0.3): the Firebase Authentication emulator for accounts, and PatOS Data for everything else (a Mac agent,
   macdb/agent.js, on a throw-away folder, answering the test server: see startServer in test/helpers.js).
   Needs firebase-tools (no Java: only the Authentication emulator runs). Where it is: $FIREBASE_TOOLS_BIN,
   ~/.local/fbtools/node_modules/.bin/firebase, /tmp/fbtools/node_modules/.bin/firebase, or firebase on the PATH.
   (npm i firebase-tools in any of those folders. The tests are skipped when it is not there.) */
'use strict';
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const BIN = [process.env.FIREBASE_TOOLS_BIN, path.join(os.homedir(), '.local/fbtools/node_modules/.bin/firebase'), '/tmp/fbtools/node_modules/.bin/firebase', 'firebase'].filter(Boolean).find((b) => { try { return b === 'firebase' ? spawnSync('firebase', ['--version']).status === 0 : fs.existsSync(b); } catch (e) { return false; } });
const skip = !BIN ? 'firebase-tools is not installed (npm i firebase-tools)' : false;
const ports = { auth: 9199, firestore: 8180 };
/* (5.0.3) Java for the Firestore emulator (Messages while the Mac is away): ~/.local/java, or the one on the PATH */
const JAVA = (() => { try { const d = path.join(os.homedir(), '.local/java'); const j = fs.readdirSync(d).find((x) => fs.existsSync(path.join(d, x, 'Contents/Home/bin/java'))); return j ? path.join(d, j, 'Contents/Home/bin') : ''; } catch (e) { return ''; } })();
async function ready() {
  try { const r = await fetch('http://127.0.0.1:' + ports.auth + '/'); if (!(r.ok && (await r.json()).authEmulator?.ready === true)) return false; } catch (e) { return false; }
  try { return (await fetch('http://127.0.0.1:' + ports.firestore + '/')).ok; } catch (e) { return false; }
}
/* the test server (started after this) checks the emulator's tokens, and a Mac agent answers it from a new folder */
function dataEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patos-data-test-'));
  Object.assign(process.env, { FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:' + ports.auth, FIREBASE_PROJECT_ID: 'demo-patos', PAT_AGENT_KEY: 'test-agent-key-0123456789abcdef', __PATOS_DATA_DIR: dir, __PATOS_FALLBACK_EMU: '127.0.0.1:' + ports.firestore });
  return () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} };
}
async function start() {
  const clean = dataEnv();
  if (await ready()) return { stop() { clean(); }, ports }; // one is already running
  const child = spawn(BIN, ['emulators:start', '--only', 'auth,firestore', '--project', 'demo-patos'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: Object.assign({}, process.env, JAVA ? { PATH: JAVA + ':' + process.env.PATH } : {}) });
  let log = ''; child.stdout.on('data', (d) => { log += d; }); child.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 240; i++) { if (await ready()) return { stop: () => { try { process.kill(-child.pid, 'SIGTERM'); } catch (e) {} spawnSync('sleep', ['1.5']); try { process.kill(-child.pid, 'SIGKILL'); } catch (e) {} child.stdout.destroy(); child.stderr.destroy(); child.unref(); clean(); }, ports }; await new Promise((r) => setTimeout(r, 500)); }
  child.kill(); throw new Error('the emulator did not start:\n' + log.slice(-2000));
}
/* what the Firebase console did before 5.0.3, now on the Mac's data: name the system account, read what is saved */
const data = () => { if (!global.__patosData) throw new Error('PatOS Data is not running (start the server after emu.start())'); return global.__patosData; };
function setSystem(uid) { data().store.apply([{ op: 'set', path: 'config/system', data: { uid } }]); return Promise.resolve(); }
function get(p) { return data().store.get(p); }
function ids(p) { return data().store.ids(p); }
/* (5.0.3) Firestore in the emulator, as its owner (no rules): what waits there while the Mac is away */
async function fsGet(p) { const r = await fetch('http://127.0.0.1:' + ports.firestore + '/v1/projects/demo-patos/databases/(default)/documents/' + p, { headers: { Authorization: 'Bearer owner' } }); return r.ok ? r.json() : null; }
module.exports = { start, skip, ports, ROOT, setSystem, get, ids, data, fsGet };
