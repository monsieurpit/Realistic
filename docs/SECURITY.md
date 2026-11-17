# PatOS security

The one place for how PatOS protects you: who can see what, where the trust boundaries are, what is encrypted, and what PatOS
does **not** protect against. Other documents link here. Current as of **4.1 beta 4** (2026-11-14).

## 1. Who can see your things

| What | Who can read it |
| --- | --- |
| Files, notes, settings, Timeline, clipboard history on the device | Anyone using this browser on this device (like any app's local data). Lock PatOS with a password to keep others out of the desktop |
| Your account's cloud copy (files, notes, settings…) | **Nobody but you.** Encrypted on the device with a key made from your password before it leaves. The database holds only scrambled data |
| Sync without an account | **Nobody but your devices.** Encrypted with a key made from the 28-character code. `sync-server.js` stores only scrambled bytes |
| PatDrop rooms | **Anyone with the room's code.** Encrypted with a key from the code; `link-server.js` can't read it |
| **Messages** | **The two people in the chat, and the owner of the Firebase project** (in the Firebase console). Messages are *not* end-to-end encrypted: they're stored as plain text so the other person's devices can read them. The security rules keep every other account out |
| Message pushes | The receiving device only. The push is encrypted for it (RFC 8291); the push service (Google, Apple, Mozilla, Microsoft) sees only scrambled bytes |
| Shared Spaces, Live, Commons | The people the rules allow (members by role; public communities: everyone signed in), and the Firebase project owner |
| Leaderboards | Everyone signed in (a username and a score) |
| Analytics (only if you turned on Share Analytics with PatOS) | Whoever holds a key from `ANALYTICS_KEYS` (the PatOS project), as a summary. Reports hold no account, username, uid, device id, IP address or time, and are designed not to be linked to a person (not promised to be perfectly anonymous). With Share Pat Conversations, what you said to Pat is in them, as written except emails, links and long numbers ([ANALYTICS.md](ANALYTICS.md)) |
| Hey Pat | In Chrome, your speech is sent to Google's speech service to be turned into text. Off until you turn it on |

## 2. Trust boundaries

1. **The browser sandbox.** PatOS is a web page, so it can only do what the browser lets a web page do. Its "firmware",
   `/System`, Recovery and kernel panics are simulated ([FIRMWARE.md](FIRMWARE.md)). Nothing touches the real device.
2. **The page and code you run:**
   - Terminal JavaScript and Python run in a **locked-down worker**. It can't open PatOS's database, caches, file storage or
     service worker, and can't start more workers.
   - It can still compute and use the internet like any web page.
   - This is a barrier, not a virtual machine. Only run code you trust.
3. **The page and community apps:**
   - `.patapp` apps and third-party widgets run in **sandboxed frames** (`allow-scripts`, with a content security policy).
     They have no access to PatOS's data.
   - They reach PatOS only through a message channel where each sensitive permission (camera, microphone, location, files,
     clipboard, notifications, internet) is declared, shown before installing, and asked again at first use.
   - Settings › Privacy shows and revokes permissions ([APP-SDK.md](APP-SDK.md)).
4. **The page and the database:**
   - The page is never trusted. `firestore.rules` decides every read and write, from your sign-in and the data already
     stored.
5. **The page and PatOS's servers:**
   - Servers trust nothing the page says about who you are. Requests check a **Firebase sign-in token**, verified against
     Google's keys, or a **secret token** (Sync, PatDrop).
   - The push server reads a conversation with the sender's own token, so the rules decide.
6. **The servers and the internet:**
   - The Patoogle proxy only fetches **public** sites. No private or local addresses, re-checked after every redirect.
   - Pushes only go to the real push services.

## 3. Encryption

| Where | How |
| --- | --- |
| Account data | AES-GCM on the device; the key is derived from your password. No password reset: a lost password can't be recovered |
| Sync | AES-GCM per item; key, account id and login token derived from the code with HKDF. The server keeps only a hash of the token |
| PatDrop | Encrypted on the device with a key from the room code |
| Passwords app | Encrypted with a device key, or with your master password. With a master password it stays locked until typed, and locks again with PatOS, on close, or after 15 idle minutes |
| Backup files | Optionally locked with a password |
| Web Push | aes128gcm (RFC 8291), with a VAPID signature (RFC 8292). Checked against the RFC's own example in the tests |
| Messages | **Not encrypted end to end** (see §1) |

## 4. What the database rules enforce

`firestore.rules`, tested against the emulator (`npm run test:cloud`):

- **Messages:**
  - Only members read a conversation.
  - A first message is a request until it's accepted.
  - Messages are added, never changed, except for:
    - each person's own reaction;
    - **your own** message, in its **first 15 minutes**: new words (marked edited), or unsent for both people.
  - What a message carries is checked: a photo or voice message under 400 KB, sound must be audio, replies and game cards
    have fixed fields, and a message is never empty.
- **Shared Spaces:** roles (owner, admin, editor, commenter, viewer), revision-checked writes, file locks, signed authorship.
- **Commons:**
  - Roles, a 20-second posting limit, private reports, bans.
  - Blocks remove follows and prevent new ones.
- **Leaderboards:** your own score, under your own username, only up, between 0 and 100,000,000, on a checked board name.
- **Everywhere:** banned accounts can't write; field whitelists and size limits apply; anything not listed is closed.

## 5. The servers

- **Headers:** `nosniff`, and `frame-ancestors 'self'` (another site can't frame PatOS to trick clicks).
- **What it serves:** never its own source, tests or `node_modules`.
- **Rate limits** on Sync, PatDrop, the proxy, push, analytics and admin.
- **Analytics** (`analytics-server.js`):
  - Every field of a report is checked against a fixed list.
  - Error texts keep only allowed words (`js/analytics-scrub.js`, the same file as the page).
  - No IP or time is stored. The rate limit counts addresses only in memory, under an HMAC with a key made fresh at each
    start. Railway's own request logs may hold addresses.
  - Reports are deleted after 90 days, or sooner by their deletion keys, which only the sending device holds.
  - The summary needs a key from `ANALYTICS_KEYS` (compared in constant time; remove one to withdraw it) or the PatOS
    system account.
- **Admin:**
  - Releasing a beta needs the PatOS system account, a sign-in from the last 5 minutes, and `GITHUB_TOKEN`.
  - The app review page needs `APPS_ADMIN_PASSWORD`.
  - The analytics summary needs a key from `ANALYTICS_KEYS`.
- **Secrets** are environment variables, never in the code.
- **Emulator settings** (`FIREBASE_AUTH_EMULATOR_HOST`, `PUSH_ALLOW_HOSTS`…) are for tests only and must never be set on the
  real server.

## 6. In the page

- **Untrusted content:** documents, notes, slides and pasted text are cleaned before they're shown, so a file can't run
  scripts.
- **Timeline** never records Passwords or password fields, and takes no screenshots.
- **Handoff** never comes from Passwords.
- **The Pill** always shows a real app's icon, so an app can't pass for PatOS. The microphone and camera indicators belong to
  PatOS.
- **Terms:** they must be accepted once per version, on each device.

## 7. Known limits

| Limit | Why |
| --- | --- |
| Messages are readable by the Firebase project owner | Not end-to-end encrypted (§1) |
| Clipboard history and Timeline are stored unencrypted on the device | They are local only and never synced; anyone using the browser could read them. Turn them off in Settings › Privacy |
| Passwords without a master password | The key belongs to this browser on this device: anyone using it can open them |
| The worker for your code is a barrier, not a virtual machine | Only run code you trust |
| One main thread | An app that loops forever freezes PatOS (Force Quit can't stop it from inside) |
| Live voice has no TURN relay | Two very strict networks may not connect |
| Some sites don't work through the proxy | They open in their own window (Cloud Chrome, which covered more with a lot of server memory, was removed in 4.3) |
| A profile is not a lock | Anyone using this PatOS can switch profiles |
| Client-side scores | Leaderboards limit what can be written, but a determined person can post a score they didn't earn |
| The legal texts | They describe what PatOS does, but they aren't legal advice |

## 8. Reporting a problem

Tell the project owner privately (not in a public issue), with what you did and what happened. Settings › Diagnostics makes a
report you can read in full before sharing.
