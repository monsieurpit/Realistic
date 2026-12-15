# PatOS accounts and data: Firebase sign-in, PatOS Data on the Mac

Since **5.0.3**, Firebase (project `patos-92a43`) only handles **accounts**: usernames, passwords and signing in (Firebase Authentication). Everything else lives in **PatOS Data**, a folder on the owner's Mac in iCloud Drive. That covers saved items, Messages, leaderboards, Spaces, Live, Commons, profiles, bans and announcements.

This change came from Firestore's daily quota (50,000 reads and 20,000 writes on the free plan), which PatOS kept running into.

## 1. Sign-in (Firebase console, once)

In the Firebase console, go to **Build > Authentication > Sign-in method > Email/Password > Enable**. Leave "Email link" off.

People never see or type an email. PatOS turns the username into an address that can never receive mail (`name@patos.invalid`), so there is nothing to verify and no reset email can be sent. Firebase keeps only a salted hash of each password.

## 2. Firestore: only Messages while the Mac is away

Once 5.0.3 is live and the last Firestore data has been imported (see 4 below), paste [`firestore.rules`](../firestore.rules) into **Firestore Database > Rules**. Everything is closed except two collections, used only while the Mac can't be reached:

* `fallback/{cid}`: who is in each accepted conversation (members, names, group). Only the Mac writes it, with the admin key (`macdb/fallback.js`); only a member can read it.
* `fallbackMessages/{id}`: a message sent while the Mac was away. Only its sender can create it, and only to the exact members listed in `fallback/{cid}`, with the same size limits as PatOS Data. Only those members can read it. Nobody can change or delete it from a page.

The Mac moves these messages into PatOS Data (same id, original time, all the usual checks) when it starts, every 2 minutes and when it reconnects, then deletes them from Firestore. Old PatOS versions (5.0.2 and earlier) still talk to Firestore, so once the rules are pasted they can't read or write anything there: they keep what is on the device and can't damage PatOS Data.

Who may do what in PatOS Data is checked on the Mac, in [`macdb/ops.js`](../macdb/ops.js) (section 5).

## 3. PatOS Data on the Mac

```
iCloud Drive/PatOS Data/
  <username> (<uid>)/                Account.json, Profile.json, Game Scores.json, Following.json, Blocked.json,
                                     Ban.json (only when banned), Saved Items/<id>.json (encrypted on the device)
  Shared/System/                     System Account.json, Announcements.json, Verified.json, Usernames.json
  Shared/Conversations/<name> (<id>)/  Conversation.json, Messages.json, Attachments/ (photos, voice messages)
  Shared/Spaces/<name> (<id>)/Space.json, Shared/Spaces/Invitations.json
  Shared/Communities/<name> (<id>)/Community.json
```

* **Readable files.** Each file is plain JSON. You can edit one by hand, for example a score in `Game Scores.json`: the change is picked up and open leaderboards update. A file that disappears is not treated as a delete (iCloud moves files around). To delete data, edit the file.
* **The program:** [`macdb/agent.js`](../macdb/agent.js), started at login by `run-data.sh` (set up by `pat-intelligence/install.sh`) and restarted if it stops. Its log is `PatIntelligence.nosync/logs/patos-data.log`.
* **How pages reach it.** The Mac connects out to the PatOS server ([`data-relay.js`](../data-relay.js)), using the same key as Pat Intelligence (`PAT_AGENT_KEY`).
  * Pages send their requests to the server (`/api/data/call`). The Mac takes them, answers, and the server passes the answer back.
  * Each page keeps one live connection (`/api/data/stream`) that carries the changes to whatever it is showing.
  * Nothing on the Mac is open to the internet.
* **The Mac's key never reaches the pages.** Pages prove who they are with their Firebase sign-in token, which the server checks before anything reaches the Mac.

### Nothing lost, nothing half-written

* **Journal.** Every change is written to a journal on disk (`PatIntelligence.nosync/PatOS Data Journal`, on the Mac: it is tiny and emptied after every save) *before* the page is told it worked. If the Mac loses power or the program is killed, the journal is replayed at the next start. A test kills the program 20 times in the middle of writing, and every confirmed change survives.
* **Whole files only.** Each file is written to a hidden temporary name, flushed to disk, then renamed. Nobody, including iCloud, ever sees half a file.
* **Old iCloud copies are ignored.** iCloud can sometimes put back an older copy of a file. The program remembers what it wrote and ignores such a copy.
* **Unreadable files** are moved aside (`.<name>.unreadable-<time>`), never deleted. Their data comes back from the latest copy (below) and the journal.
* **Copies.** A compressed copy of everything is made at start and every hour when something changed, in iCloud Drive › `PatOS Data Copies` (beside PatOS Data, so they take no room on the Mac). It keeps the last 24 hours, then one per day for 14 days.

### When the Mac is off

The website stays up. Anything that needs the database waits:

* **Messages:** what you send goes through Firestore (section 2) and reaches the other people at once; if Firestore can't be reached either, it waits in the device's outbox.
* **Sync:** unsaved items are kept and sent later.
* **Game Center:** scores are kept and sent later.
* **Live lists** (conversations, leaderboards, Spaces): they show what they had.

When the Mac comes back, the server tells every open page at once. Pages ask for their lists again, and the outbox, Sync and scores go out right away, without waiting for a timer.

## 4. Moving data from Firestore (once, at the switch)

Do this right before the 5.0.3 deploy, so nothing written to Firestore in between is missed:

1. Export everything: `node macdb/tools/firestore-export.js`. It uses the admin key in `PatIntelligence.nosync`, which never goes in the repo or in iCloud, and writes the export there.
2. Import it into an **empty** PatOS Data folder: `node macdb/tools/import-backup.js <export.json>`.
   `--merge` exists, but it only *adds* documents that are missing. It never replaces one that changed, such as a higher score, so it is not a way to catch up.
3. Check it: `node macdb/tools/verify-import.js <export.json>`. It compares every document byte for byte and must end with "OK".
4. Start the agent, deploy, publish the Firestore rules (section 2) and the 5.0.3 forced update together. A device still on 5.0.2 talks to Firestore until it installs 5.0.3, which takes about 10 seconds.
5. Devices still on 5.0.2 keep writing to Firestore until they install 5.0.3 or the rules are published. Once the rules are published, catch up: make a second export, stop the agent, run `node macdb/tools/catch-up.js <first export> <second export>` (`--dry` first to see what it would do), and start the agent again. It takes what changed only in Firestore, never overwrites a document the Mac changed, and writes anything changed on both sides to `<second export>-conflicts.json`.

## 5. Who may do what (checked on the Mac, `macdb/ops.js`)

| What | Who can do what |
| --- | --- |
| Usernames | Anyone signed in can look names up (search). You claim only your own name, once. |
| Saved items (Sync) | Only that person. They are encrypted on the device with a key made from the password, so PatOS Data holds scrambled bytes. |
| Conversations and messages | Only the people in them. A first message is a **request** that only the person asked can accept or decline. A message is written only by its sender (2,000 characters at most). Sending the same message twice saves it once. |
| Groups | Only the people in them. The system account (PatOS) is always in a group and can't be left out or removed. Whoever made the group (or PatOS) adds and removes people. |
| Shared Spaces and Live | Only members, by role (owner > admin > editor > commenter > viewer). A save must carry the next revision, so two people never silently overwrite each other. Presence and voice calls are kept in memory only. A voice signal is readable only by the two people it is between. |
| Commons | Public communities are open to anyone signed in; private ones to members only. A private one has to be asked to join. Moderators handle posts, bans and reports. |
| Profiles, follows, blocks | Anyone signed in reads profiles and follows. You write only your own. Blocks are seen only by you. |
| Leaderboards | You save only your own best score, and a best score only goes up. |
| System account | Bans, announcements, verified badges. |

## How it works on the page

* `vendor/firebase.js` (global `PatFirebase`, source `vendor-src/firebase-entry.js`, rebuilt with `npm run build:firebase`) holds Firebase sign-in plus the PatOS Data client. It loads only for someone with an account, so PatOS opens and works offline without it.
* **Saved to the account:** files, photos and app data (the list is `APP_KEYS` and `GENERAL_SETTINGS` in `js/sync.js`). Device settings (Dock, wallpaper, look, windows…) stay on each device.
* **Messages are not hidden from the database.** The other person has to read them, so they are stored as plain text in PatOS Data on the Mac.
* **Username rules:** 3 to 20 characters: lowercase letters, numbers or underscores.

## Tests

* `node --test test/unit/macdb-store.test.js`, `macdb-ops.test.js`, `macdb-durability.test.js` and `data-relay.test.js` test the files, the rules, the kill-and-replay checks, and the server and Mac together.
* `npm run test:cloud` runs the browser tests against the Firebase **Authentication** emulator (no Java needed), with a PatOS Data agent on a temporary folder. It needs `firebase-tools` (see `test/cloud/emulator.js`).
