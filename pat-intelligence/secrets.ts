/* Secrets on this Mac (Félix plan, Phase 0: security). The relay key that lets this Mac talk to the PatOS server lives in
   the macOS login Keychain (service "Pat Intelligence", account "relay-key"), not in config.json. The `security` command
   needs no admin rights and no prompt for an item it created.
   Moving an existing key: it's written to the Keychain, read back, and only when the read-back matches is it removed from
   config.json. If the Keychain can't be used, the key stays where it is and the service keeps working (logged).
   PAT_AGENT_KEY in the environment always wins (tests, a one-off run). */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

export const KEYCHAIN = { service: 'Pat Intelligence', account: 'relay-key' };
type Run = (args: string[]) => string;
const security: Run = (args) => execFileSync('/usr/bin/security', args, { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();

export function keychainGet(run: Run = security): string | null { try { const v = run(['find-generic-password', '-s', KEYCHAIN.service, '-a', KEYCHAIN.account, '-w']); return v || null; } catch { return null; } }
export function keychainSet(value: string, run: Run = security): boolean { try { run(['add-generic-password', '-s', KEYCHAIN.service, '-a', KEYCHAIN.account, '-w', value, '-U']); return keychainGet(run) === value; } catch { return false; } }

/** the relay key: environment, then Keychain, then (moving it to the Keychain) config.json */
export function relayKey(configFile: string, configKey: string | undefined, log: (s: string) => void, run: Run = security): string {
  if (process.env.PAT_AGENT_KEY) return process.env.PAT_AGENT_KEY;
  if (process.platform !== 'darwin') return configKey || '';
  const kc = keychainGet(run);
  if (kc && !configKey) return kc;
  if (configKey) {
    if (kc === configKey || keychainSet(configKey, run)) {
      try { const c = JSON.parse(fs.readFileSync(configFile, 'utf8')) as Record<string, unknown>; delete c.key; const tmp = configFile + '.' + process.pid + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(c, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(tmp, configFile); log('security: the relay key is now in the Keychain (removed from config.json)'); }
      catch (e) { log('security: key stored in the Keychain, but config.json could not be updated: ' + (e as Error).message); }
      return configKey;
    }
    log('security: the Keychain could not be used; the relay key stays in config.json');
    return configKey;
  }
  return kc || '';
}
