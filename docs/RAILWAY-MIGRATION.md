# Replacing Railway without losing anything (roadmap §8)

A plan to move the PatOS server off Railway when it's time, written in 4.6.0 beta 10. **Nothing in this document has been done.**

- **The rule:** no deletion and no redeployment of the current service until every step up to "Verify the copy" has passed, twice.
- **Infrastructure and storage stay separate:** the service (code, environment) and the volume (data) are migrated and verified independently.

## 1. What exists, and where

| What | Where it lives | Notes |
|---|---|---|
| PatOS accounts (sign-in) | **Firebase Authentication** (Google), not Railway | Untouched by any move of the server. The server only verifies Firebase tokens |
| Sync data, per account | Railway volume › `sync/` | "Accounts live in PATOS_DATA" (sync-server.js). **The most important folder** |
| Push keys and subscriptions | Volume › `push/vapid.json`, `push/subs.json` | Keep `vapid.json` **byte-identical**: new keys would break every existing push subscription. Or set PUSH_VAPID_PUBLIC/PRIVATE to the same values |
| Community apps | Volume › `apps/` (pending, accepted, tickets) | |
| Link rooms | Volume › `link/` | Rebuildable (a device recreates its room), but copy it anyway |
| Analytics | Volume › `analytics/` | 90 days; the current day changes while the server runs |
| Félix's conversations with PatOS users (and unread counts) | Volume › `pat/felix.json` | The relay's copy |
| **Félix himself** (memories, LIFE, the world, his mind) | **The Mac** (FELIX_HOME, daily snapshots, integrity checks) | Not on Railway. The relay holds only `felix.json` and messages in memory |
| Configuration | Railway variables: PAT_AGENT_KEY, PUSH_VAPID_*, PATOS_DATA / the volume mount, Firebase settings, any other secret | Export them **by name**. Copy values into the new host's secret store, never into the repo |
| The URL | `realistic-production.up.railway.app` | The Mac's config.json and PatOS clients point to it. A new URL means updating those, or keeping a redirect |

## 2. Back up (read-only toward Railway)

1. **Export the variables:** from Railway's dashboard or `railway variables`, kept in a password manager, not in the repo.
2. **Snapshot the volume:** with Railway's volume backup, if the plan has it. Also copy the files themselves:
   - from a Railway shell into an archive, downloaded to the Mac;
   - read-only on the server side.
3. **Make a manifest of the live volume** (from a Railway shell): `node scripts/data-manifest.js $PATOS_DATA /tmp/source.json`, then download it.
4. **Unpack the archive on the Mac** in a new folder, then make a manifest of it: `node scripts/data-manifest.js ./railway-backup-YYYYMMDD ./backup.json`.
5. **Verify:** `node scripts/data-verify.js source.json backup.json` must say **OK**.
   - For a clean comparison, take both while the server is in maintenance (no writes).
   - Otherwise only today's analytics file and live push subscriptions may differ, and the report lists them.
6. **Keep two independent copies:** the Mac and an external drive or cloud folder.

## 3. Rehearse (the new host, nothing switched yet)

1. Deploy the same commit to the new host, with a **new, empty volume** and its own test URL.
2. Restore the backup into the new volume. Make a manifest there and verify it against `source.json`: it must say **OK**.
3. Set the same variables, including `vapid.json` (or the same VAPID keys) and the same PAT_AGENT_KEY.
4. **Check it works, against the test URL:**
   - sign in with a test account (Firebase);
   - Sync shows the test account's data;
   - a push reaches a test device;
   - the community apps list is complete;
   - `GET /api/pat/status` answers.
5. **Check accounts:** the number of accounts in `sync/` is the same as on Railway, nothing is duplicated, and per-account file counts match.
6. **Write down every problem** and redo the rehearsal from step 1 until it passes cleanly. Twice.

## 4. Switch (the only moment anything changes for users)

1. Put Railway in maintenance, or stop writes, and announce a short window.
2. Take a **final** backup and manifest (section 2), and verify it.
3. Restore that final backup on the new host, and verify it.
4. Point the URL at the new host, or update the Mac's `config.json` and the PatOS clients.
5. Restart the Mac's service, and check that `Pat Intelligence … PatOS server:` shows the new URL and that LIFE live works.
6. Watch for 48 h: errors, sign-ins, Sync, push, Félix's conversations.

## 5. Roll back, if anything is wrong

Railway is still there, untouched, with its volume. Point the URL and `config.json` back, and restart the Mac's service. Data written on the new host during the window is exported with the same manifest tools, to be merged by hand.

## 6. Decommission, last

Only after **30 days** without a problem on the new host, and with the final backup verified and stored twice:

1. Delete the Railway service.
2. Keep the Railway volume snapshot.

Never delete the volume before the service is gone and the backups are verified.

## Status

- **Written:** the plan, and the two read-only tools:
  - `scripts/data-manifest.js` makes a manifest;
  - `scripts/data-verify.js` compares two manifests.
- **Not done:** everything else. It needs Patrick's go-ahead and access to Railway.
