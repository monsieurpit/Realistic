# PatOS architecture

How the whole system fits together: what runs when, where each kind of thing lives, and how the parts talk. Each subsystem
has its own document with the details; this page is the map. Current as of **4.1 beta 4** (2026-11-14).

## 1. Shape of the system

PatOS is a web app made of plain HTML, CSS and JavaScript, with no framework and no build step needed to run it. It has three
layers:

| Layer | What it is | Where |
| --- | --- | --- |
| **The page** | Everything you see and use. It runs in the browser, works offline, and keeps your data on the device | `index.html`, `css/`, `js/` |
| **The service worker** | Keeps each version's files for offline use, decides which version runs, and shows pushes | `sw.js` |
| **The servers** | Optional helpers. PatOS opens and works without them | `server.js` and its modules on Railway; Firebase (Auth and Firestore) |

The page never depends on a server to start. Servers add accounts, messages, sync, the web proxy, Cloud Chrome, community apps
and pushes.

## 2. Start-up, step by step

1. **`index.html`** lists every script. Each has a type that controls when it loads:
   - `type="patos/js"`: loaded at start, in order.
   - `type="patos/lazy"`: an app read the first time it is opened.
   - `patos/3d`, `patos/pit`, `patos/firebase`: three.js, PitCode and the Firebase SDK, loaded only when needed.
2. **`js/preload.js`** (the only plain script):
   - **Update safety:** each start is written down. Two failed starts in a row ask the service worker to go back to the
     version that worked before.
   - **Data:** it opens IndexedDB, loads settings and the file tree into memory, and moves old localStorage data over once.
   - Then it runs every `patos/js` file in order.
3. **`js/core.js`:** storage (`PatOS.store`, `PatOS.fs`), events (`PatOS.on/emit`), settings, the app registry, sounds and the
   3D renderer helper.
4. **`js/process.js`:** must run before any app, so it sees every app start (see §5).
5. **The system modules,** in the order `index.html` lists them:
   - formats, the window manager, wallpapers, the design system and services;
   - the shell, the Pill, widgets, profiles, Data and search;
   - Intelligence and Pat;
   - mobile, alarms, sessions, Timeline, Handoff, backups, Sync, PatDrop;
   - accounts, Messages, the Game Center, setup, the legal screen;
   - the eager apps, shortcuts.
6. **`js/firmware.js`:** startup keys (Recovery, Safe Mode, verbose boot), `/System`, the reinstall flow.
7. **`js/boot.js`:** the boot screen, then the lock screen. Reaching the lock screen marks the start as good (update safety).
8. **`js/legal.js`** (Terms, once per version) and **`js/setup.js`** (first start) cover everything until they're done. The
   Welcome drawing (`js/welcome.js`, `type="patos/welcome"`) is read only when setup shows.
9. **Login:** `wm:ready` fires, `js/session.js` reopens the windows from last time, and `js/flow.js` plays the arrival.

## 3. Core modules

| Module | Job |
| --- | --- |
| `core.js` | `PatOS.store` (key-value data, written to IndexedDB in batches), `PatOS.fs` (the file tree), settings, events, the app registry (`PatOS.registerApp`, `PatOS.launch`), `PatOS.makeRenderer` |
| `wm.js`, `wm-pro.js` | Windows: open/close/minimize animations, focus, magnetic edges, snap layouts, tabs, keyboard tiling |
| `shell.js` | Menu bar, Dock, Launchpad, Spotlight, Control Center, notification banners, desktop icons, Mission Control |
| `services.js` | Universal Actions, Live Activities, Notifications 2.0 ([SERVICES.md](SERVICES.md)) |
| `pill.js`, `command.js` | The Pill and Command Center, which only read the services |
| `widgets.js`, `desk.js`, `profiles.js` | Widgets, desktop configurations, profiles ([PATOS-4.0.md](PATOS-4.0.md)) |
| `intelligence.js`, `intel-*.js`, `pat.js`, `shortcuts.js` | The action registry, Pat, Shortcuts, Hey Pat ([INTELLIGENCE.md](INTELLIGENCE.md)) |
| `fulltext.js`, `data.js`, `timeline.js` | Search inside everything, connections, the activity history |
| `account.js`, `sync.js`, `backup.js`, `chat.js`, `spaces.js`, `link.js` | Accounts, Sync (what follows you: app data and Settings › General), backups, Messages, Shared Spaces, PatDrop |
| `pat-intelligence.js` | Pat Intelligence's client: when to use the model, streaming, PatOS's tools (Calculator, Weather, actions, Wikipedia), warming up when Pat opens ([PAT-INTELLIGENCE.md](PAT-INTELLIGENCE.md)) |
| `native.js` | The PatOS app for macOS and iOS (a `WKWebView`): links stay in PatOS or go to Safari ([NATIVE-APP.md](NATIVE-APP.md)) |
| `analytics.js`, `analytics-scrub.js` | Share Analytics with PatOS and Pat Conversations, off unless turned on; the word allowlist shared with the server ([ANALYTICS.md](ANALYTICS.md)) |
| `gamecenter.js` | Scores, achievements, leaderboards, the daily challenge ([GAMES.md](GAMES.md)) |
| `ui.js`, `icons.js`, `i18n.js` | The design system's components, icons, French |

## 4. Apps

- **Registering:** an app is `PatOS.registerApp({ id, name, icon, launch(win, args), onArgs, menus })`.
- **Launching:** `PatOS.launch(id, args)` makes a window and calls `launch` inside the app's process.
- **Lazy apps:** most apps are lazy.
  - `scripts/appmeta.js` reads each app file in a sandbox when you build.
  - The app's name, icon and keywords go into `js/appmeta.js`, so Launchpad, the Dock and search know it.
  - Its code is read when it is first opened. The text is read ahead from the offline copy, so this is instant.
- **3D apps** (`needs3D`) wait for three.js. Every 3D animation draws through `renderer.paced()`, which waits for the graphics
  chip.
- **Community apps** (`.patapp`) run in sandboxed frames and reach PatOS only through a message channel with permission checks
  (`js/patapps.js`, [APP-SDK.md](APP-SDK.md)).
- **Widgets:**
  - Built-in widgets render in the page, each as its own process.
  - Third-party widgets run in sandboxed frames like community apps.

## 5. Processes

Every running app is a process with a PID (`js/process.js`).

- **What a process owns:** while an app's code runs, everything it starts is recorded as belonging to it. That covers timers,
  animation frames, listeners, workers, network requests, the microphone and camera, and players.
- **Measurements:** CPU time, long freezes (over 250 ms), a memory estimate and energy impact.
- **Force Quit** stops all of it.
- **Activity Monitor** shows it.
- **Limit:** a web page has one main thread, so an app that loops forever freezes all of PatOS.

## 6. Storage

- **Where things live:** IndexedDB `patos` has two stores.
  - `kv`: settings, lists and the file tree.
  - `fc`: file contents.
- **How saving works:**
  - **One write is one transaction:** a write covers the tree, the contents and the cleanup together.
  - **The journal:** a journal in localStorage catches saves interrupted by closing the page.
  - **Integrity check at start-up:** damaged records are kept aside, never erased.
  - **Backups:** daily snapshots, export files and the auto-backup folder.
- **More:** [STORAGE.md](STORAGE.md).
- **What never leaves the device:** Timeline, clipboard history, which profile you're in, and big files (over about 9 MB).

## 7. Offline and versions

- **The service worker** (`sw.js`) is the same file for every version. It keeps each version's files in its own cache, checked
  against a fingerprinted list (`update-manager.js` on the server).
- **Moving versions:**
  - **Finished versions** (frozen in `releases/`): a device only moves when the person presses Update.
  - **Betas** (the main folder): only devices with Beta updates on.
- **Rollback:** if a version doesn't start twice, the device goes back to the previous one (§2).
- **More:** [UPDATES.md](UPDATES.md).

## 8. Servers

`server.js` serves the page and sends each `/api/...` path to a module:

| Module | Job | Its data |
| --- | --- | --- |
| `update-manager.js` | Versions and their file lists | the repo (`releases/`) |
| `sync-server.js` | Encrypted Sync without an account | `PATOS_DATA/sync` |
| `link-server.js` | PatDrop rooms (encrypted) | `PATOS_DATA/link` |
| `apps-server.js` | Community apps and their review | `PATOS_DATA/apps` |
| `push-server.js` | Web Push for Messages | `PATOS_DATA/push` |
| `analytics-server.js` | Analytics reports (designed not to identify), deleting them by their keys, and the summary (with a key from `ANALYTICS_KEYS`) | `PATOS_DATA/analytics` |
| `admin-server.js` | Releasing a beta (the PatOS account only), freezing it in `releases/` in the same commit | GitHub |
| `pat-relay.js` | Pat Intelligence: signed-in messages to the owner's Mac (which connects out) and the answers back ([PAT-INTELLIGENCE.md](PAT-INTELLIGENCE.md)) | memory only |
| `proxy-server.js` | The Patoogle web proxy | none |
| `cloud-browser.js` | Cloud Chrome | a running Chrome |
| `yt.js`, `services.js` | YouTube, News, Books | none |

Requests that change something check a Firebase sign-in (verified against Google's keys) or a secret token. Limits are set by
environment variables (README › Environment variables).

## 9. Firebase

- **Authentication:** username and password; the username is the email's first part, `<name>@patos.invalid`.
- **Firestore holds:**
  - account records and encrypted account data;
  - conversations and messages;
  - Shared Spaces, Live and Commons;
  - leaderboards;
  - announcements, bans and verified badges.
- **Rules:** `firestore.rules` decides who may read and write what. The page never decides alone.
- **The SDK** is bundled into `vendor/firebase.js` from `vendor-src/firebase-entry.js` (`npm run build:firebase`). It loads
  only when there's an account.
- **More:** [FIREBASE.md](FIREBASE.md), [SECURITY.md](SECURITY.md).

## 10. How parts talk

- **Events:** `PatOS.on(name, fn)` and `PatOS.emit(name, data)` are the system's bus, for example `chat`, `gc`, `notif`,
  `live`, `setting`, `lang` and `wm:ready`.
- **Services, not each other:** the Pill, Command Center and Notification Center read `PatOS.live`, `PatOS.nc` and
  `PatOS.actions`. They don't reach into apps.
- **One action registry:** Pat, Spotlight, Shortcuts and apps all call `PatOS.intel`, so a capability exists once.
- **The service worker** talks to the page with messages: click a notification to open a chat, the Stop and Snooze buttons,
  Python's `input()`, update steps.

## 11. Tests

There are three layers ([test/README.md](../test/README.md)):
- **Unit:** server pieces, budgets, French completeness, the design system, Web Push.
- **Browser:** Playwright and Chromium, every app.
- **Cloud:** the Firebase emulator with the real rules.
