# Moving PatOS to a new Railway service without losing anything (roadmap §8)

Updated in 4.6.0 beta 14. The plan from beta 10 needed a shell on Railway and copying files by hand. Now:
- the server has a backup API (`backup-server.js`);
- the Mac has one command for every step (`scripts/railway-data.js`);
- **Pat Intelligence pulls a verified copy of the server's data to the Mac every day** (kept 14 days in `<Pat Intelligence home>/railway-backups/`), so the data never lives only on Railway.

**Rule:** nothing is deleted anywhere, and the old service keeps running, untouched, until the new one has been verified and has worked for 30 days.

## 1. What lives where

| What | Where | What happens in the move |
|---|---|---|
| PatOS accounts (sign-in) | **Firebase**, not Railway | Untouched. **Add the new domain** to Firebase › Authentication › Settings › Authorized domains, or sign-in fails there |
| Sync data, per account | Railway volume › `sync/` | Copied byte for byte (pull, then restore) |
| Push keys | Volume › `push/vapid.json` | Copied byte for byte, so existing push subscriptions keep working. If PUSH_VAPID_PUBLIC/PRIVATE are set as variables, copy those exact values |
| Push subscriptions | Volume › `push/subs.json` | Copied. Devices also re-send theirs when PatOS starts |
| Community apps | Volume › `apps/` | Copied |
| Link rooms | Volume › `link/` | Copied (also rebuildable) |
| Analytics | Volume › `analytics/` | Copied (today's file changes while the server runs; the check knows) |
| Félix's conversations with PatOS users | Volume › `pat/felix.json` | Copied |
| **Félix himself** (memories, LIFE, the world, his mind) | **The Mac** | Not on Railway: nothing to move. The Mac only needs the new URL |
| Settings (variables) | Railway › Variables | Re-entered by hand on the new service (`check` lists which are set, by name only) |
| The URL | the Railway domain | A new service gets a new domain: the Mac is switched with one command, and people open the new address (the old one can send them there) |

**Device note:** what PatOS keeps only in a browser, not in Sync, belongs to the old domain's storage on that device. Sync data comes back; device-only data doesn't move with the domain. Sync before the switch.

## 2. Before (now, nothing to do)

The Mac already keeps a fresh copy every day. To take one right now:

```
node scripts/railway-data.js pull
```

It must say **OK**. Each snapshot is a folder of the files plus `manifest.json`. Every file is checked against its SHA-256 and against the server's own manifest.

## 3. The new Railway service (when you create it)

1. **Create the service** from the same GitHub repo and branch.
2. **Attach a volume.** Without one, data is lost at every deploy; `check` refuses to restore without it.
3. **Variables:** copy them from the old service, with the same values:
   - PAT_AGENT_KEY (the same one: the Mac's Keychain has it);
   - PUSH_VAPID_PUBLIC and PUSH_VAPID_PRIVATE, if set;
   - GITHUB_TOKEN, GITHUB_REPO, GITHUB_BRANCHES;
   - FIREBASE_PROJECT_ID, PATOS_SYSTEM_UID, GOOGLE_CX;
   - plus, **only for the restore,** `PATOS_ALLOW_RESTORE=1`.
4. **Check it from the Mac:**
   ```
   node scripts/railway-data.js check --url https://NEW-DOMAIN
   ```
   Expect: volume attached, empty, restoring add-only. Compare its "set" list with the old one's: `node scripts/railway-data.js check` (no `--url` means the current server).
5. **A last fresh copy:** `node scripts/railway-data.js pull`. Do it during a quiet moment; for a perfect copy, ask people not to use PatOS for those few minutes.
6. **Restore it into the new service:**
   ```
   node scripts/railway-data.js restore --url https://NEW-DOMAIN
   ```
   It uploads the newest snapshot, checks every byte, then compares the new service's manifest with the snapshot. It must say **OK**.
   - Running it twice changes nothing.
   - A different file already there is refused, never overwritten.
7. **Remove `PATOS_ALLOW_RESTORE`** from the new service's variables. Railway redeploys, and the data stays on the volume.
8. **Add the new domain in Firebase** (Authorized domains).
9. **Try the new address yourself:** sign in, open Sync (your data is there), Messages with Félix, a push notification, the community apps.

## 4. The switch

1. **Point the Mac at the new server:**
   ```
   node scripts/railway-data.js switch --url https://NEW-DOMAIN
   ```
   The old config.json is kept beside it. Then restart Pat Intelligence. Its log should show `PatOS server: https://NEW-DOMAIN`, and LIFE live should work.
2. **Send people to the new address:** on the **old** service, set `PATOS_MOVED_TO=https://NEW-DOMAIN`.
   - Every visit is redirected there (307, so sign-ins and Sync requests follow).
   - The old backup routes stay readable for a final comparison.
3. **One more pull from the new server** (`node scripts/railway-data.js pull`): the daily backup now follows the new URL by itself.

## 5. If anything is wrong

- The old service is still there with its volume.
- Remove `PATOS_MOVED_TO` on it and run `switch --url https://OLD-DOMAIN`, then restart Pat Intelligence.
- Anything written on the new service meanwhile can be pulled with `pull --url https://NEW-DOMAIN --out <folder>` and merged by hand.

## 6. Decommission, last

Only after 30 days without a problem on the new service, and with backups verified on the Mac and on a second drive or cloud folder:
1. delete the old service;
2. keep its volume snapshot.

## Status

- **Built and tested** (`test/unit/railway-data.test.js`), with two real servers on this machine:
  - a pull, a second pull that only downloads what changed, a check, a restore (byte for byte, push keys included), a second restore (nothing duplicated), a refused overwrite, and the switch;
  - refused without the key or with a wrong key, refused for paths outside the data folder, refused to write while restoring is off;
  - the old service's redirect.
- **Not done** (needs you): creating the new service, its variables, Firebase's authorized domain, and the switch itself.
