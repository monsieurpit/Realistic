# PatOS, explained for an AI assistant helping plan 5.1

This page is a briefing for an AI assistant (for example ChatGPT) that is helping Patrick, PatOS's owner, plan the next
version. It explains what PatOS is, how it is built, the rules every change follows, what 5.0 delivered, and what is
open for 5.1. The full user guide is [README.md](../README.md); each subsystem has its own page in [docs/](.).

The source as one ZIP: `share/PatOS-source.zip` (a snapshot; ask for it to be refreshed after big changes).

---

## 1. What PatOS is

- **A desktop operating system that runs in a web browser.** It is built for a school Chromebook and also runs on Windows,
  Mac, Linux, iPhone and Android. On a phone it turns into a phone OS (its own home screen, gestures and layouts).
- **Made to feel like a real OS, in the style of macOS:** a menu bar, a Dock, windows, Launchpad, Spotlight, Mission
  Control, Control Center, notifications, a lock screen, widgets, profiles, a Terminal, and pretend firmware (Recovery, Safe
  Mode, kernel panics), all simulated.
- **About 77 apps.** Everyday: Finder (Piles), Notes, Calendar, Reminders, Contacts, Weather, Clock, Maps, Translate,
  Dictionary, Calculator, Music, Photos, Videos, Voice Memos, Messages, a browser (Patoogle). Office: Docs, Sheets, Slides,
  Forms, PDF. Making things: PitStudio and PatCode (code editors and PitCode, PatOS's own language), Paint, Freeform, Deskstudio,
  Shortcuts. Games: Orb Runner (PatOS's own 3D runner), 2048, Snake, Breakout, Slither, Chess, Solitaire, Sudoku, Tic-Tac-Toe.
  System: Settings, App Store, Activity Monitor, Tips, Terminal (with a real Linux in the browser).
- **Two languages everywhere:** English and Québec French. French speaks to the user with "tu", never "vous".
- **Accounts and the cloud:** Firebase (Authentication + Firestore) for accounts, Messages, group chats, leaderboards, shared
  spaces. A Node server on **Railway** serves the site and runs the helper services.
- **Pat and Pat Intelligence:** Pat is the assistant. Its basic commands are written rules (no AI). **Pat Intelligence** adds a
  language model that runs on Patrick's own Mac, reached through the Railway server, not at an AI company.
- **Félix and Léo (personas, Mac-side):** Félix is a long-running simulated person whose life can be watched in the **LIFE** app;
  Léo is a racing-driver persona watched in the **Circuit** app. They are research projects that run on the Mac. **PatOS
  versions are about the OS and its apps; Félix and Circuit work is planned separately** (docs/FELIX-*.md, docs/CIRCUIT.md).

## 2. How it is built

| Part | What | Where |
|---|---|---|
| The OS (front end) | Plain HTML, CSS and JavaScript. No framework, no bundler needed to run | `index.html`, `js/`, `css/` |
| Apps | One file each, most loaded when first opened | `js/apps/*.js` (lazy list generated into `js/appmeta.js`) |
| Look | One design system plus the Liquid Glass material | `css/design.css`, `css/glass.css`, docs/DESIGN-SYSTEM.md, docs/LIQUID-GLASS.md |
| Translation | `T('English text')` looks up French in one table | `js/i18n.js`, `js/i18n-fr.js` |
| Storage on the device | IndexedDB, read into memory at start, written in batches | `js/core.js`, `js/preload.js`, docs/STORAGE.md |
| Server | Node, on Railway: files, versions, update log, proxies, push, analytics, Pat relay | `server.js` and `*-server.js` |
| Cloud | Firebase; the security rules are in the repo and pasted into the console by Patrick | `firestore.rules`, `vendor-src/firebase-entry.js` (built into `vendor/firebase.js`) |
| Updates | Every version has its own frozen files; a shared service worker keeps each version on the device | `updates.json`, `releases/<version>/`, `sw.js`, `update-manager.js`, `js/updatemanager.js`, docs/UPDATES.md |
| Notices | Messages with buttons that the PatOS team can show to running copies | `notices.json`, docs/NOTICES.md |
| Pat Intelligence | TypeScript server on the Mac (model, personas) | `pat-intelligence/` |
| Tests | Node's test runner + Playwright (headless Chromium), Firebase emulator for cloud tests | `test/unit`, `test/browser`, `test/cloud` |

Build: `node build.js` (writes `js/version.js`, release notes, app metadata and the single-file builds in `dist/`).
Pushing the working branch deploys to Railway.

## 3. How versions work

- `updates.json` lists every version, newest first, with notes in English and French.
- **A beta** has `"beta": N` (and `"shown"`, the number people see). Only devices with Settings › Software Update › Beta updates
  get it. During a version there is **one** changelog entry with a fixed title (5.0 was "PatOS 5.0: Daylight"); each beta adds
  notes to it, it is never retitled.
- **Releasing:** remove `beta`, build, `node scripts/freeze-release.js X.Y.Z`, commit `releases/X.Y.Z/`, update the README.
- Finished versions install when the person presses Update, or by themselves two days later while PatOS is idle. A release
  marked `"installNow": true` installs right away with a 10-second countdown (5.0.0 was); with `"installAfter": <seconds>` as well, it is downloaded at once and
  PatOS restarts on it after that wait (5.1.0: 15 minutes), unless the person chose Update Now first.
- **A frozen version never changes.** A fix after a release is a new version (5.0.1), not an edit of `releases/5.0.0/`.

## 4. Rules every change follows

These come from Patrick and are not up for debate in a plan; a plan should fit inside them.

1. **Not "vibe coded."** Every screen must look designed by one careful team, like Apple's own apps. No gradients and glows
   everywhere, no emoji as UI icons (PatOS draws its own symbols), no walls of identical cards with uppercase titles, no
   filler text, no motion everywhere, one button style. Spacing on a 4 px grid, three radii, at most four text sizes a screen.
2. **Checked by looking.** Every changed screen is screenshotted in Light and Dark, on a phone, and in French at 130 % zoom
   (French text is longer and must not be cut off).
3. **Dark-friendly.** Patrick finds light mode hard on the eyes; defaults lean dark.
4. **Budgets** (enforced by `test/unit/budget.test.js`): all CSS under **730 KB** (currently right at the limit: new UI needs
   old CSS removed first); start-up JavaScript has its own budget. Raising a budget needs a written reason.
5. **Tests run one file at a time** (the Mac must stay usable); long model evaluations never during the day.
6. **The Firestore rules** are changed in the repo and pasted into the Firebase console by Patrick. Any feature that adds a field
   to a cloud document needs a rules change, and should keep working (degraded) until the new rules are live.
7. **Bump the beta only for UI or web changes**, not for Mac-side or AI-only work.
8. **No school-organizer features.** Patrick doesn't want things like a homework planner. He prefers polish and making existing
   apps and features deeper.

## 5. What 5.0 "Daylight" delivered (released 2026-12-08)

- **Liquid Glass:** clearer, physically based glass (a lens that bends the background at the edge, no tinting).
- **The PatOS Pill** (a dynamic island): spring motion, a second activity that splits off like a drop, replying to messages in it,
  progress with time left.
- **LIFE** redesigned (sidebar, live portrait of Félix, calmer cards).
- **Messages:** drafts, forwarding, any emoji reaction, shared media, chat wallpapers, archive, link previews, @mentions, search in
  every chat, game challenges, group chats, PatOS stickers, voice messages with a real waveform and 1×/1.5×/2× speed, and a Photo
  button with Take a Selfie / PatOS Photos / From This Device.
- **Orb Runner:** slide, close calls, a revive, missions, a Daily Run, music, trails and themes.
- **The OS:** Focus modes, Night Shift, Notification Center with stacks and quick replies, Spotlight that searches messages, a new lock
  screen, virtual desktops and hot corners, a system emoji picker, a welcome tour, a new default Dock, Launchpad that shows every app.
- **Daylight**, the new default wallpaper: a dark 3D bridge scene that follows the time of day; it can be animated (fog, ripples,
  lamps) in Settings.
- **Apps redone:** Shortcuts, Voice Memos, Maps, Translate, Dictionary, Preview, Videos, Piano, Stickies, Tic-Tac-Toe; Gallery
  merged into Photos; phone layouts for more apps.
- **French pass:** every app checked in French at 130 %.
- **Notices:** the PatOS team can show messages with buttons to every running copy (docs/NOTICES.md).

The full list is the 5.0.0 entry in `updates.json`; the plan it followed is [docs/ROADMAP-5.0.md](ROADMAP-5.0.md).

## 6. Open for 5.1 (known, not yet done)

**Left over from 5.0**
- **Auto-install didn't reach every open copy:** on at least one device, the new service worker downloaded 5.0.0 but the open tab
  kept using the old worker, so no countdown appeared and it didn't restart. The worker's take-over of open tabs and the
  "install now" path need fixing and testing on a real open copy.
- **12 failing browser tests** at release time (the run was stopped early): /System protection, the quick capture box, Patoogle,
  Messages link previews, Control Center's drag, the Dock and the 3D wallpaper during drags, opening and closing apps repeatedly,
  Studio projects, Pat's code suggestions. Most look like timing issues; they need to be looked at one by one.
- **CSS clean-up:** fold glass.css's layered 4.2–4.6 overrides (about 127 `!important`) into one 5.0 section. This frees room under
  the CSS budget, which is full. A checker that removes each declaration and compares every computed style was started.
- **Firestore rules** for stickers and voice waveforms must be pasted in (until then they degrade to text / no waveform).

**Back-end projects deliberately left out of 5.0**
- The filesystem storage rewrite (today the whole file tree is saved as one record, `saveFSNow`).
- Replacing the five `Function()` evaluators so a strict Content Security Policy can be turned on.
- A Railway storage volume for server data.

**Areas Patrick likes to see improved**
- Polish and depth in existing apps rather than new categories; the core apps (Messages, Photos, Notes, Music, Calendar, Settings)
  and the system UI (Pill, Control Center, lock screen, widgets, Dock).
- Games, especially Orb Runner.
- Anything that makes PatOS feel more like a real, premium OS, in both languages and on phones.

## 7. How work gets done (useful for the shape of a plan)

- The code is written by Claude Code (an AI coding agent) working in the repo, in **phases**, each shipped as one or more betas.
  A good plan for 5.1 is therefore a list of phases, each with: the goal, the files or apps touched, what "done" looks like
  (visible result + tests), and any rules or cloud changes.
- Big items should be split so each beta is usable on its own. Order by what Patrick cares about most.
- Each phase ends with: build, tests for that area, screenshots (Light, Dark, phone, French 130 %), a beta bump with notes in both
  languages, commit and push.
- Useful pages to read before planning: [README.md](../README.md) (every feature), [docs/ROADMAP-5.0.md](ROADMAP-5.0.md) (the
  shape of the last plan), [docs/DESIGN-SYSTEM.md](DESIGN-SYSTEM.md), [docs/UPDATES.md](UPDATES.md),
  [docs/ARCHITECTURE.md](ARCHITECTURE.md) (older but still the map), [docs/MASTER-ROADMAP.md](MASTER-ROADMAP.md).
