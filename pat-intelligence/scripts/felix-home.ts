/* FELIX_HOME from the command line (Félix plan, Phase 0). PAT_HOME defaults to ~/Documents/Projects/PatIntelligence.nosync.
     node pat-intelligence/scripts/felix-home.ts status          where it is, schema versions, migrations, last backup
     node pat-intelligence/scripts/felix-home.ts check           the integrity check (exit code 1 when there are problems)
     node pat-intelligence/scripts/felix-home.ts backup [reason] take a snapshot now
     node pat-intelligence/scripts/felix-home.ts snapshots       list the snapshots
     node pat-intelligence/scripts/felix-home.ts restore <id>    put a snapshot back   (the service must be stopped)
     node pat-intelligence/scripts/felix-home.ts rollback        back to the old persona/ folder (the service must be stopped)
     node pat-intelligence/scripts/felix-home.ts permanent       list his permanent memories (and authorized removals)
     node pat-intelligence/scripts/felix-home.ts pin|unpin|retract <memory id> [reason]   authorized actions (service stopped; snapshot first)
   Stopping the service: launchctl stop, or `pkill -f run.sh; pkill -f pat-intelligence/server.ts`, then start it again. */
import path from 'node:path';
import os from 'node:os';
import { readManifest, rollbackFelixHome, HOME_DIR } from '../personas/human/storage/home.ts';
import { snapshot, listSnapshots, restore } from '../personas/human/storage/backup.ts';
import { checkIntegrity } from '../personas/human/storage/integrity.ts';

const PAT_HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const HOME = process.env.FELIX_HOME || path.join(PAT_HOME, HOME_DIR);
const [cmd, arg] = process.argv.slice(2);
async function serviceRunning(): Promise<boolean> { try { const r = await fetch('http://127.0.0.1:' + (process.env.PAT_PORT || 11435) + '/status', { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; } }

if (cmd === 'status' || !cmd) {
  const m = readManifest(HOME); console.log('FELIX_HOME: ' + HOME); console.log(m ? JSON.stringify({ layout: m.layout, created: m.created, migratedFrom: m.migratedFrom, migrations: m.migrations, lastBackup: m.lastBackup }, null, 1) : 'no manifest (not created yet)');
} else if (cmd === 'check') {
  const r = checkIntegrity(HOME); console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1);
} else if (cmd === 'backup') {
  const s = snapshot(HOME, arg || 'manual'); console.log('snapshot ' + s.id + ': ' + s.files.length + ' files, ' + Math.round(s.bytes / 1024) + ' KB');
} else if (cmd === 'snapshots') {
  for (const s of listSnapshots(HOME)) console.log(s.id + '  ' + s.reason + '  ' + Math.round(s.bytes / 1024) + ' KB');
} else if (cmd === 'restore') {
  if (!arg) { console.error('usage: restore <snapshot id>'); process.exit(2); }
  if (await serviceRunning()) { console.error('Stop the Pat Intelligence service first.'); process.exit(1); }
  const r = restore(HOME, arg); console.log('restored ' + r.restored + ' files from ' + arg + ' (what was there is in snapshot ' + r.preRestore + ')');
} else if (cmd === 'rollback') {
  if (await serviceRunning()) { console.error('Stop the Pat Intelligence service first.'); process.exit(1); }
  const aside = rollbackFelixHome(PAT_HOME); console.log('rolled back to persona/ (FELIX_HOME set aside as ' + aside + '; delete felix-home.disabled to migrate again)');
} else if (cmd === 'permanent') {
  const { readLedger } = await import('../personas/human/storage/permanence.ts'); const l = readLedger(HOME);
  for (const [id, p] of Object.entries(l.permanent)) console.log(id + '  [' + p.by + ': ' + p.reason + ']  ' + p.summary);
  console.log(Object.keys(l.permanent).length + ' permanent, ' + Object.keys(l.removed).length + ' removed by an authorized action');
} else if (cmd === 'pin' || cmd === 'unpin' || cmd === 'retract') {
  // (authorized actions on his memory: the service must be stopped, since it keeps his memories in memory and rewrites the file)
  const reason = process.argv.slice(4).join(' ') || 'authorized action';
  if (!arg) { console.error('usage: ' + cmd + ' <memory id> [reason]'); process.exit(2); }
  if (await serviceRunning()) { console.error('Stop the Pat Intelligence service first.'); process.exit(1); }
  snapshot(HOME, 'pre-' + cmd);
  const { MemoryStore } = await import('../personas/human/memory/store.ts'); const store = new MemoryStore(HOME);
  const ok = cmd === 'pin' ? store.pin(arg, reason) : cmd === 'unpin' ? store.unpin(arg, reason) : store.retract(arg, reason);
  store.flush(); console.log(ok ? cmd + ' ' + arg + ': done (' + reason + ')' : cmd + ' ' + arg + ': nothing to do (no such active memory, or already in that state)'); process.exit(ok ? 0 : 1);
} else { console.error('unknown command: ' + cmd); process.exit(2); }
