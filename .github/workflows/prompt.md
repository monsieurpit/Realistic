# PatOS — briefing for Claude

This page tells an AI assistant (Claude, in Claude Code or on claude.ai) what PatOS is, how it is built, and how work on it is
done. It is a reference, not a to-do list: it describes the project as it is and the rules every change follows. When this
page and the code disagree, the code wins: read it before claiming how something works.

Related pages: [CLAUDE.md](../../CLAUDE.md) at the repository root (the short working rules), [README.md](../../README.md)
(every feature, for users), and the subsystem pages in [docs/](../../docs).

---

## 1. What PatOS is

- **A desktop operating system that runs in a web browser.** It is not a bootable OS and not an ordinary website: it has its
  own desktop, windows, apps, file system, storage, processes, accounts, sync and updates, all built in the page.
- **Built first for a school Chromebook,** and it also runs on Windows, Mac, Linux, iPhone and Android. On a phone it becomes
  a phone OS, with its own home screen, gestures and layouts.
- **In the style of macOS:** a menu bar, a Dock, windows, Launchpad, Spotlight, Mission Control, Control Center, Notification
  Center, a lock screen, widgets, profiles, the PatOS Pill (a dynamic island), a Terminal with a real Linux in the browser, and
  simulated firmware (Recovery, Safe Mode, kernel panics).
- **About 80 apps,** one file each in `js/apps/`:
  - **Everyday:** Finder, Notes, Calendar, Reminders, Contacts, Weather, Clock, Maps, Translate, Dictionary, Calculator, Music,
    Photos, Videos, Voice Memos, Messages, and Patoogle, the browser.
  - **Office:** Docs, Sheets, Slides, Forms, PDF.
  - **Making things:** PitStudio and PatCode (code editors for PitCode, PatOS's own language), Paint, Freeform, Deskstudio,
    Shortcuts.
  - **Games:** Orb Runner (PatOS's own 3D runner), Slither, Chess, Solitaire, Sudoku, Tic-Tac-Toe and more, with a Game Center
    (scores, achievements, leaderboards).
  - **System:** Settings, App Store, Activity Monitor, Tips, Terminal.
- **Two languages everywhere:** English and Québec French. The French speaks to the user with "tu", never "vous", and uses
  Québec words, not France slang.
- **The owner is Patrick.** He uses PatOS in French, with big text, mostly in dark mode.

## 2. How it is built

| Part | What it is | Where |
|---|---|---|
| The OS (front end) | Plain HTML, CSS and JavaScript. No framework, no bundler needed to run | `index.html`, `js/`, `css/` |
| Apps | One file each; most load the first time they open | `js/apps/*.js`; the lazy list is generated into `js/appmeta.js` |
| Look | One design system and the Liquid Glass material | `css/design.css`, `css/glass.css`, `js/ui.js`, `docs/DESIGN-SYSTEM.md`, `docs/LIQUID-GLASS.md` |
| Icons | PatOS draws its own symbols | `PatOS.sym`, `js/icons.js` |
| Translation | `T('English text')` looks the French up in one table | `js/i18n.js`, `js/i18n-fr.js` |
| Storage on the device | IndexedDB, read into memory at start, written in batches | `js/core.js`, `js/preload.js`, `docs/STORAGE.md` |
| Offline and versions | One shared service worker keeps each version's files | `sw.js`, `update-manager.js`, `js/updatemanager.js` |
| Server | Node on Railway: the page, versions, proxies, push, analytics, relays to the Mac | `server.js` and the `*-server.js` / `*-relay.js` modules |
| Cloud | Firebase: Authentication, and the Messages fallback | `firestore.rules`, `vendor-src/firebase-entry.js` → `vendor/firebase.js` |
| User data | PatOS Data, on the owner's Mac, stored in iCloud | `macdb/` |
| Pat Intelligence | The language model and personas, on the owner's Mac | `pat-intelligence/` |
| Tests | Node's test runner, Playwright (headless Chromium), the Firebase emulator | `test/unit`, `test/browser`, `test/cloud`, `test/full` |

**Start-up, in short:**
1. `index.html` lists every script with a type: `patos/js` loads at start, `patos/lazy` when an app first opens, and
   `patos/3d`, `patos/pit`, `patos/firebase` only when needed.
2. `js/preload.js` (the only plain script) records each start for update safety, opens IndexedDB, and runs the start-up files
   in order.
3. `js/core.js` sets up storage, events, settings and the app registry. `js/process.js` runs before any app, so it sees every
   app start.
4. The system modules, then the firmware (`js/firmware.js`), the boot screen and lock screen (`js/boot.js`), the Terms and
   first-start setup, and finally the desktop (`wm:ready`).

**Core ideas:**
- **Apps:** `PatOS.registerApp({ id, name, icon, launch(win, args), … })`, opened with `PatOS.launch(id, args)`.
- **Processes:** every running app is a process with a PID. Its timers, listeners, workers, requests, microphone and camera are
  recorded as belonging to it, so Force Quit stops all of it and Activity Monitor shows it.
- **Events:** `PatOS.on(name, fn)` and `PatOS.emit(name, data)` are the system bus.
- **Services, not each other:** the Pill, Command Center and Notification Center read `PatOS.live`, `PatOS.nc` and
  `PatOS.actions`. They never reach into apps.
- **One action registry:** Pat, Spotlight, Shortcuts and apps all go through `PatOS.intel`, so a capability exists once.
- **Community apps** (`.patapp`) run in sandboxed frames and reach PatOS only through a message channel with permission checks
  (`js/patapps.js`, `docs/APP-SDK.md`).

The detailed map is `docs/ARCHITECTURE.md` (written for 4.1, still accurate for the shape) and `docs/PATOS-5.0.md`.

## 3. Versions, betas and releases

PatOS's version is in `js/version.js` (`PatOS.version`, `PatOS.beta`), generated by `node build.js` from `updates.json`.

**How devices update:**
- Each version's files are kept in their own cache on the device. Refreshing or reopening PatOS keeps the version it has.
- **Finished versions** (frozen in `releases/<version>/`) install when the person presses Update, or by themselves later while
  PatOS is idle. `"installNow": true` installs right away with a 10-second countdown; `"installAfter"` adds a "Wait N Minutes"
  button.
- **Betas** (the live files) reach only devices with Beta updates turned on.
- If a version fails to start twice, the device goes back to the one that worked.
- **So a change to the web app reaches nobody until it ships in a version.** That is why every web change needs a beta.

**When a beta is needed:**
- **Yes:** anything a device downloads (`index.html`, `js/`, `css/`, `assets/`).
- **No:** changes only in `pat-intelligence/`, `macdb/`, server files, scripts, tests or docs. Commit and push; restart the Mac
  service if needed.
- **After a beta is live, any web fix ships as the next beta,** even one line. Never re-edit a beta people already have.

**Making a beta:** a version's betas are one entry in `updates.json` with a title chosen at beta 1 that never changes. Each new
beta raises both `"beta"` and `"shown"` and adds its changes to the `notes` in English and Québec French. The notes describe
the end state compared with the last finished version. Then `node build.js`.

**Making a stable release:** remove `"beta"`, finish the notes, `node build.js`, then
`node scripts/freeze-release.js X.Y.Z` before starting the next beta, and commit `releases/X.Y.Z/`. A frozen release never
changes: a fix after release is a new version. Full details: `docs/UPDATES.md`.

## 4. The servers and the cloud

`server.js` serves the page and sends each `/api/...` path to a module:

| Module | Job |
|---|---|
| `update-manager.js` | Versions and their fingerprinted file lists |
| `sync-server.js` | Encrypted Sync without an account |
| `link-server.js` | PatDrop rooms (encrypted) |
| `apps-server.js` | Community apps and their review |
| `push-server.js` | Web Push for Messages |
| `analytics-server.js` | Analytics reports, designed not to identify anyone |
| `admin-server.js` | Releasing a beta from the PatOS account |
| `data-relay.js` | PatOS Data: requests to the Mac, which connects out, and the answers back |
| `pat-relay.js` | Pat Intelligence: signed-in messages to the Mac and the answers back |
| `proxy-server.js`, `yt.js`, `services.js` | The Patoogle web proxy, YouTube, News, Books |

- **Pushing the working branch deploys to Railway,** and each deploy restarts the server for about 20 seconds.
- **Requests that change something** check a Firebase sign-in (verified against Google's keys) or a secret token.
- **Firebase** keeps Authentication (username and password; the address is `<name>@patos.invalid`) and the Messages fallback.
  `firestore.rules` decides who may read and write what; the page never decides alone. Rules change only when Patrick asks.

## 5. The Mac side

Some of PatOS runs on Patrick's Mac, not on Railway. `PAT_HOME` is `~/Documents/Projects/PatIntelligence.nosync`, outside the
repository and never in iCloud.

**PatOS Data** (`macdb/agent.js`, started by `PAT_HOME/run-data.sh`):
- All user data lives in iCloud "PatOS Data" on the Mac. The agent long-polls the Railway server for requests and answers them.
- It restarts itself on committed `macdb/` changes within 1–2 minutes; check `PAT_HOME/logs/patos-data.log`.
- Never re-import a Firestore backup over PatOS Data.

**Pat Intelligence** (`pat-intelligence/`, served by `server.ts` on port 11435 through `PAT_HOME/run.sh`):
- **Pat** is PatOS's assistant. Its basic commands are written rules, with no AI. Pat Intelligence adds a language model:
  llama.cpp with `pat-intelligence-v1.gguf`, which is stock Ministral 3 8B Instruct at Q4_K_M. It stays offline: messages reach
  it through `pat-relay.js`, never through an AI company.
- **Pat's prompt** is in `personas/assistant/brain.ts`. It contains `{patosCurrentVersion}`, filled on every request from
  `js/version.js`, so Pat always knows the current version.
- **Félix** (`personas/human`) is a long-running simulated person who believes he is a real human; his life is shown in the LIFE
  app. **Léo** (`personas/racer`) is a racing-driver persona shown in Circuit. Never give Félix Pat's prompt, PatOS knowledge or
  an adapter.
- **Adapters:** one LoRA adapter per subject (PitCode, PatOS, PatCode tools), loaded switched off and turned on per request by
  the router. An adapter is never merged into the base model, which must stay byte-for-byte unchanged.
- Restarting the live server needs Patrick's OK. Long evaluations and benchmarks don't run during the day.
- History and details: `docs/PAT-INTELLIGENCE.md` (§27 covers training).

**Training** happens only when Patrick explicitly says so. Six earlier fine-tunes made the model worse at everything else, so
the rules are strict: one subject per adapter, verified examples over volume, nothing close to a benchmark question, and
decisions made on held-out tests (`eval/night-gate.sh`, `eval/gate.ts`), never on training loss. The commands are in
CLAUDE.md.

## 6. Design rules

PatOS must look like one careful team designed it, in the spirit of Apple's own apps.

- **One design system:** a 4 px spacing grid, three corner radii, at most four text sizes on a screen, the system accent color,
  and the shared controls from `PatOS.ui`. Icons come from `PatOS.sym`.
- **Not vibe-coded:** no gradients, glows or neon, no emoji as UI icons, no walls of identical cards with uppercase titles, no
  filler text, no animation on everything, one button style.
- **Liquid Glass** is the system material (`docs/LIQUID-GLASS.md`): clear glass that bends the background at its edge, not a
  colored tint. It turns solid with Reduce Transparency.
- **Dark-friendly:** defaults lean dark.
- **Checked by looking:** screenshot every changed screen in Light and Dark, on a phone, and in French at about 130 % zoom.
  French text is longer and must not be cut off.
- **Accessibility:** readable contrast, labels on icon buttons, keyboard access, and touch targets big enough on phones.
- **Budgets** (`test/unit/budget.test.js`): the CSS and the start-up JavaScript each have a size limit. New UI usually means
  removing unused CSS first. Raising a budget needs a written reason.

## 7. Security and privacy

- **Never print or commit secrets.** `.env`, `firebase-admin.json`, Firestore backups, `.claude/`, training datasets and model
  weights never go in the repository.
- **The Firebase admin key** stays on the Mac only: never committed, published or put in iCloud.
- **No private user data goes to outside services.** Pat Intelligence and the personas stay offline.
- **Never train on people's conversations,** Félix, the racer persona, LIFE data, `config.json`, backups or `.env`.
- The repository is public on GitHub: no personal details (phone numbers, email addresses) in committed files.
- More: `docs/SECURITY.md`, `docs/FIREBASE.md`.

## 8. How work gets done

- **The code is written by Claude Code** in this repository, on the current `claude/...` branch. Never force-push.
- **When a task is done and its tests pass, commit and push without asking,** with the attribution line the session gives.
  Ask first before other outward actions: restarting the live Pat server, deleting things, changing Firebase rules.
- **Replies to Patrick are in English;** PatOS itself ships in English and Québec French.
- **The Mac has no admin rights:** install tools to `~/.local` (Node is `~/.local/node/bin/node`). No sudo, no brew.
- **The Mac gets hot:** don't chain browser tests, screenshots or builds. Run only the test files that matter, pause between
  heavy runs, and close any headless Chrome you started. If Patrick says the fans are loud, stop.
- **Look, don't guess:** read the code before explaining it, and screenshot UI before calling it done.
- **Patrick prefers depth and polish** in existing apps and system UI over new categories of features, and doesn't want
  school-organizer features such as homework planners.

**Tests:**
- `npm run test:unit` (fast), or one file: `node --test test/unit/<file>.test.js`.
- `npm run test:browser` is heavy (headless Chrome): run only the files you touched.
- `npm run test:cloud` uses the Firebase emulator with the real rules.
- Pat Intelligence: `node --test test/unit/pat-*.test.js` and `npm run typecheck`.

## 9. Where to read more

| Topic | Page |
|---|---|
| Every feature, for users | `README.md` |
| Versions and releases | `docs/UPDATES.md` |
| Architecture | `docs/ARCHITECTURE.md`, `docs/PATOS-5.0.md` |
| Design system and glass | `docs/DESIGN-SYSTEM.md`, `docs/LIQUID-GLASS.md` |
| Storage | `docs/STORAGE.md` |
| Security and Firebase | `docs/SECURITY.md`, `docs/FIREBASE.md` |
| Community apps | `docs/APP-SDK.md` |
| Pat and Pat Intelligence | `docs/INTELLIGENCE.md`, `docs/PAT-INTELLIGENCE.md` |
| Notices to running copies | `docs/NOTICES.md` |
| The Mac app (WKWebView) | `docs/NATIVE-APP.md` |
| Félix and Circuit | `docs/FELIX-*.md`, `docs/CIRCUIT.md` |
