# PatOS 5.0: system and feature guide

This is the architecture and feature guide for the PatOS 5.0 product line. It maps the visible experience to the browser
code, storage, servers, build and test systems, and links to the deeper subsystem specifications.

## Version and scope

The finished 5.0 line is immutable under `releases/`. The latest finished version recorded in `updates.json` is **5.0.2**;
5.0.2 includes the system-announcement presentation and composer. The working tree is a separate development channel: its
generated `js/version.js` identifies **5.1.0 beta 11**. This distinction matters: the live source tree can contain work
that is not part of a frozen 5.0 release.

This guide covers the active first-party application, the systems it calls, and the 5.0 feature set. `releases/<version>/`
contains complete historical snapshots, while `vendor/`, generated bundles, image/audio assets, and the large Félix
knowledge/research data sets contain third-party, generated, or data files rather than separate PatOS features. Their
roles are identified below, but their individual bytes and corpus entries are not duplicated here.

## Contents

- [What PatOS is](#what-patos-is)
- [How it starts and loads](#how-it-starts-and-loads)
- [The desktop, phone, and visual system](#the-desktop-phone-and-visual-system)
- [App catalogue](#app-catalogue)
- [Shared system services](#shared-system-services)
- [Storage, accounts, sync, and backup](#storage-accounts-sync-and-backup)
- [People, cloud services, and server routes](#people-cloud-services-and-server-routes)
- [Updates and releases](#updates-and-releases)
- [Privacy and security boundaries](#privacy-and-security-boundaries)
- [Build, deployment, tests, and repository map](#build-deployment-tests-and-repository-map)
- [Further reading](#further-reading)

## What PatOS is

PatOS is a browser-based desktop operating system implemented primarily with HTML, CSS, and JavaScript. It runs in a
browser or supported installed web app, is designed to work offline, and does not require the server to boot or use local
apps. Optional server and Firebase services add accounts, cloud collaboration, push notifications, updates, and content
lookups.

The system has four cooperating parts:

| Part | Main implementation | Responsibility |
| --- | --- | --- |
| Browser page | `index.html`, `css/`, `js/` | Desktop shell, windows, apps, settings, local files and data |
| Local database | IndexedDB, initialized by `js/preload.js` and used through `js/core.js` | Persistent settings, records, file contents, blobs and file handles |
| Service worker | `sw.js` | Offline delivery, version-specific caches, controlled update switching, background notifications |
| Optional services | `server.js`, server modules, Firebase | Updates, encrypted Sync, PatDrop, proxy and content APIs, account and collaboration features |

The page is not a remote desktop. Windows and apps are rendered locally. The browser remains the security and capability
boundary: the simulated firmware does not alter the host operating system.

## How it starts and loads

### Boot sequence

1. `index.html` supplies the shell surfaces (boot, lock screen, desktop, menu bar, Dock, Launchpad, Spotlight, panels and
   window container), stylesheets, and an ordered script manifest.
2. `js/preload.js` opens the `patos` IndexedDB database, reads saved values and file records into the startup cache, performs
   the one-time localStorage migration, replays an interrupted-save journal, and then loads the startup scripts in order.
   It also records startup health so a repeatedly failing update can be rolled back.
3. `js/core.js` creates the shared `PatOS` runtime: storage and filesystem APIs, settings, events, app registration and
   launch, UI helpers, and common rendering facilities.
4. System modules initialize the process manager, window manager, shell, services, desktop configuration, search,
   intelligence, accounts, sync, messaging, backup, and other shared features.
5. Apps registered as eager are ready immediately. Apps marked `patos/lazy` are represented by generated metadata; the
   application file is fetched from the version's offline cache when first needed.
6. `js/boot.js` runs the startup presentation and lock/login flow. Reaching the healthy startup point clears the pending
   boot-failure marker. Session restoration and arrival effects are coordinated by `js/session.js` and `js/flow.js`.

The script types in the page distinguish ordinary startup modules, lazy app modules, and optional libraries/data. The
single-file build intentionally inlines lazy code because it cannot fetch separate app files.

### Apps and processes

Built-in apps register through `PatOS.registerApp(...)` and are opened with `PatOS.launch(...)`. App metadata includes the
identifier, displayed name, icon, category, keywords, window size and launch handler. `scripts/appmeta.js` evaluates app
files in a restricted build-time sandbox; `node build.js` uses its result to mark safe registrations lazy and regenerate
`js/appmeta.js`. The generated metadata lets the Dock, Launchpad and search display app names and icons without loading all
app implementation code.

`js/process.js` associates timers, event listeners, animation frames, workers, network requests and media resources with
the app that starts them. Activity Monitor reads those records; Force Quit disposes the app's managed resources. Like
other browser applications, PatOS still has a shared main thread, so an infinite synchronous loop can freeze the page.

## The desktop, phone, and visual system

### Desktop shell and windows

- **Menu bar:** app/system menus, clock, profile picker, connectivity controls, Pat, Spotlight, Command Center and activity
  indicators.
- **Dock and desktop:** pinned and running apps, desktop files, widgets and app shortcuts.
- **Launchpad and Spotlight:** app discovery and system search; Spotlight also searches indexed content and exposes
  supported actions.
- **Mission Control and app switcher:** overview and switching between open windows/apps.
- **Control Center and Command Center:** system controls, status and live activities.
- **Notifications:** banners and a searchable Notification Center with per-app rules and focus/quiet-hour controls.
- **Windows:** focus, minimize, close, resize, snapping/tiling, tabs, keyboard movement, and saved session restoration.
- **PatOS Pill:** a dynamic status surface for supported activities such as playback, messages, copies, downloads and
  backups; it reads shared service state rather than reaching into apps.

These are implemented mainly by `js/shell.js`, `js/wm.js`, `js/wm-pro.js`, `js/pill.js`, `js/command.js`,
`js/services.js`, `js/desktops.js` and `js/session.js`.

### Phone and native shells

`js/mobile.js` selects the phone layout and adapts navigation and gestures: full-screen app windows, list/detail navigation,
home and app-switcher gestures, Control Center and notification gestures, touch-sized controls, safe areas, and phone
status presentation. Users can also choose a device style in Settings. Web Push on iPhone/iPad requires an installed
Home-Screen web app where the platform requires it.

`js/native.js` provides the JavaScript side of the supported native wrapper bridge. The native wrapper is a WebView host,
not a second implementation of the operating system; see [NATIVE-APP.md](NATIVE-APP.md).

### Appearance, language, and accessibility

- Themes, accents, wallpapers, light/dark appearance and Liquid Glass are system-wide.
- Liquid Glass offers clear, regular and elevated materials, blur/saturation, rim and pointer highlights, optional lens
  edges, and reduced-transparency handling. App window contents remain opaque for legibility and rendering cost.
- `css/design.css` and `js/ui.js` provide common design tokens and components; `css/ui.css` styles those shared controls.
  `js/icons.js` and `js/icons-unity.js` provide drawn app/interface symbols.
- `js/i18n.js` selects English or French; French strings are in `js/i18n-fr.js`. Language changes apply live.
- Accessibility settings include text size, contrast, bold text, focus visibility, larger targets, reduced motion and
  transparency. Apps expose accessible control names and focus states; browser tests include automated accessibility
  checks.

## App catalogue

The user-facing catalogue below groups the built-in apps by purpose. An app may call shared system services and its own
specialized module; its main entry file is shown in parentheses. Several support/helper modules are also registered from
`js/apps/` but are not separate everyday apps; they are listed after the catalogue.

### Everyday

| App | Main features |
| --- | --- |
| **Piles** (`finder.js`) | Real files and folders, icon/list views, sorting, paths, tags, multi-select, info and Quick Look, import, Chromebook file access, queued copies/moves, text-file history, duplicate review, Trash and PatDrop sharing |
| **Patoogle** (`browser.js`) | Tabs, bookmarks, site icons and history; public sites through the safety-checked proxy; Google services and sign-in sites open externally; YouTube links route to YouTube |
| **Messages** (`messages.js`, shared logic in `js/chat.js`) | Account chats, contact requests, groups, reactions, replies, edit/unsend, search, photos, voice messages, game challenges, offline outbox, push notifications and official announcements |
| **Calendar** (`calendar.js`) | Day/week/month/year views, repeating events, alerts, colours, notes, and `.ics` import/export |
| **Notes** (`notes.js`) | Folders, pinning, tags, checklists, drawings, pictures, tables, Recently Deleted, export to text or Write |
| **Reminders** (`reminders.js`) | Lists, dates/times, alerts, priorities, flags and smart lists; plain-language quick add |
| **Contacts** (`contacts.js`) | Contacts, phone/email details, photos, favourites, birthdays, vCard import/export |
| **Clock** (`clock.js`) | World clocks, alarms, stopwatch and timer; background alarm notifications |
| **Weather** (`weather.js`) | Saved cities, ten-day forecast, hourly chart and air quality |
| **Maps** (`maps.js`) | Location, place search, nearby places and directions |
| **Calculator** (`calculator.js`) | Basic and scientific calculation; also used as a trusted tool by Pat |
| **Translate** (`translate.js`) | Translation across 20 languages with read-aloud where online services are available |
| **Dictionary** (`dictionary.js`) | Word definitions |
| **Passwords** (`passwords.js`) | Encrypted password records, strength checks, generator, leak check, CSV import/export; no automatic form filling |

### Office, learning, and creation

| App | Main features |
| --- | --- |
| **Write** (`docs.js`) | Rich text, headings, lists, tables, images, search/replace, voice typing, version history, print, `.docx` import/export |
| **Tables** (`sheets.js`) | Multi-sheet spreadsheets, formulas, sorting, charts, fill handle, CSV and `.xlsx` |
| **Stage** (`slides.js`) | Themes, layouts, text/images/shapes, animations, speaker notes, transitions and `.pptx` |
| **Surveys** (`forms.js`) | Surveys, graded quizzes, response forms and results |
| **Cloud** (`drive.js`) | Central view for PatOS documents, sheets, slides and forms |
| **Preview** (`preview.js`, PDF support in `pdfview.js`) | Image/PDF viewing, highlights, drawing, text annotation and exported annotated PDFs |
| **Scanner** (`scanner.js`) | Camera capture, page straighten/cleanup and PDF output |
| **TextEdit** (`textedit.js`) | Plain text and code editing, find/replace, Markdown preview and retained drafts |
| **Freeform** (`freeform.js`) | Multi-board infinite canvas with drawing, stickies, text, shapes and pictures |
| **Grapher** (`grapher.js`) | Function/point/inequality/polar/circle plots, sliders, roots, extrema, intersections, value tables and image export |
| **Flashcards** (`flashcards.js`) | Spaced repetition; missed and known cards receive different review schedules |
| **Focus** (`focus.js`) | Study timer, task, soundscapes, daily goal, streak and weekly chart |
| **Journal** (`journal.js`) | Private daily entries, mood, prompts, word count, streak and search |
| **Books** (`books.js`) | Public-domain classics from Project Gutenberg in a reader that remembers position and appearance |
| **News** (`news.js`) | Headlines from configured publishers and saved stories |
| **Code Studio** (`codestudio.js`) | The HTML/CSS/JavaScript playground with live preview, console and Python via Pyodide; now presented within PatCode, while the old app entry remains supported |
| **PatCode** (`pitstudio.js`, code helpers in `patcoder.js`) | Build PatOS apps with PitCode/HTML/JavaScript, preview and package them, with optional Code with Pat assistance |
| **Terminal** (`terminal.js`, `js/term/`) | xterm.js interface, PatOS shell, scripts and editors, Python/JavaScript workers, and optional browser-hosted Linux |
| **3D Studio** (`studio.js`) | Create 3D scenes from shapes and materials using three.js |
| **PatOS Studio** (`deskstudio.js`) | Visually design desktop configurations: Dock, widgets, panels, menus and shortcuts; preview, apply, version, import and export them |

### Media and games

| App | Main features |
| --- | --- |
| **Photos** (`photos.js`) | Albums, favourites, search, slideshows and image adjustments/crop/rotate |
| **Camera** (`photobooth.js`) | Photos, square images, bursts and video; timer, flash, grid, zoom and filters |
| **Gallery** (`gallery.js`) | Visual collections and presentation mode; can follow folders or Data collections |
| **Music** (`music.js`) | Local music, playlists, queue, album art, generated compositions, visualizer and device media keys |
| **Radio** (`radio.js`) | Live stations by country/genre and favourites |
| **Videos** (`videos.js`) | Local videos, playback speed and Picture-in-Picture |
| **YouTube** (`youtube.js`) | Feed, search, Shorts, channels, comments, related videos, subscriptions, likes, Watch Later and history |
| **Voice Memos** (`voicememos.js`) | Audio recording and playback |
| **Piano** (`piano.js`) | Play with keyboard or pointer |
| **Paint** (`paint.js`) | Brushes, shapes and text |
| **Screen Recorder** (`screenshot.js`) | Screenshots and recordings with microphone/system sound/camera bubble; recordings saved to Videos |
| **Games** (`games.js`) | Game hub, daily challenge, achievements, scores, leaderboards and built-in offline arcade games |
| **Orb Runner** (`orbrunner.js`) | Three.js endless runner, eight themed worlds, obstacles, gems, power-ups, ball shop and saved progression |
| **Slither** (`slither.js`) | Snake game with skins and boost |
| **Chess** (`chess.js`) | Full rules, computer difficulty, friend play and undo |
| **Sudoku** (`sudoku.js`) | Unique-solution puzzles, difficulty levels, notes, hints, undo, timer and best times |
| **Solitaire** (`solitaire.js`) | Klondike, draw-one/draw-three, undo, auto-finish and statistics |
| **Tic-Tac-Toe** (`tictactoe.js`) | Computer or friend play |

### Environment, people, and system apps

| App | Main features |
| --- | --- |
| **World** (`world.js`) | Infinite project boards for files, notes, links, stickies, widgets, apps, collections, zones and pinned windows |
| **Data** (`data.js`) | Local relationship graph/history, explainable links, auto-updating collections and privacy exclusions |
| **Shared Spaces** (`spaces.js`) | Shared workspaces, member roles, files, comments and revisions |
| **PatOS Live** (`livespace.js`) | Real-time Shared Space presence, boards, live notes, tasks and peer-to-peer voice |
| **PatOS Commons** (`commons.js`) | Communities, posts, events, showcases, challenges, profiles, follows, likes, reports and moderation |
| **PatDrop** (`patdrop.js`) | Code-joined encrypted exchange for messages, files, links, clipboard text and apps |
| **Settings** (`settings.js`) | General/device, account, update, appearance, desktop, profile, display, app, notification, sound, privacy, accessibility, storage, backup, sync, intelligence, diagnostic and legal settings |
| **App Store** (`appstore.js`, `getapps.js`, `patapps-ui.js`) | Built-in and community apps, `.patapp` installation, app creation from a form and submission for review; external phone/web apps |
| **Activity Monitor** (`activity.js`) | Process state, CPU/energy estimates, workers/timers and Quit/Force Quit |
| **Timeline** (`timeline.js`) | Local activity history, saved window moments and clipboard history |
| **Capture** (`capture.js`) | Quick-capture inbox for text, pictures and files; recognizes common types and forwards via Universal Actions |
| **Shortcuts** (`shortcuts.js`) | Ordered automations with logs; manual, schedule, unlock and phrase triggers |
| **Tips** (`tips.js`) | Guided feature collections with working Try It actions, in English and French |
| **About PatOS** (`about.js`) | Version and device information |

PatOS includes additional restricted or development surfaces: **Developer Center** (`developer.js`), shared Office editor
components (`office.js`), legal/regulatory content (`legal-docs.js`), and internal **LIFE**, **Circuit**, and **Félix
Research** views (`life.js`, `circuit.js`, `research.js`). The last three observe/support Pat Intelligence personas and are
not ordinary user apps. `stickies.js` supplies the Stickies app/desktop surface. The lazy app metadata also includes
external web-app shortcuts (for example social, media and Google services); those are launch targets, not 40-plus
separately implemented PatOS apps.

For detailed end-user behavior of games, Pat, system services and settings, see the linked documents in
[Further reading](#further-reading).

## Shared system services

These modules are shared APIs and state, not independent apps. They let apps cooperate without each reimplementing
notifications, search, permissions, persistence or process cleanup.

| Capability | Main files | How it works / features |
| --- | --- | --- |
| Files and formats | `js/core.js`, `device.js`, `fileops.js`, `finder-pro.js`, `formats.js`, `fmt-docx.js`, `fmt-xlsx.js`, `fmt-pptx.js`, `zip.js` | PatOS virtual filesystem, browser File System Access links, queued file operations, office format conversion/import/export and ZIP |
| Local search and relationships | `js/fulltext.js`, `data.js`, `js/apps/data.js` | In-memory text index across files and app records; Data makes local explainable links and collections |
| Quick capture and sharing | `js/capture.js`, `js/services.js`, `js/actions-builtin.js` | Capture inbox and Universal Actions; apps advertise supported share operations and content |
| Notifications and live progress | `js/services.js`, `js/alarms.js`, `js/focus.js`, `js/pill.js`, `js/command.js` | Central notification policy, scheduled alarms, Focus/quiet hours, Live Activities and Pill/Command Center views |
| Pat and automation | `js/intelligence.js`, `intel-mind.js`, `intel-know.js`, `intel-40.js`, `knowledge-data.js`, `places.js`, `pat.js`, `shortcuts.js` | One action registry for Pat, Spotlight, Shortcuts and apps; deterministic command parsing and explicit confirmation for consequential actions |
| Pat Intelligence | `js/pat-intelligence.js`, `pat-relay.js`, `pat-intelligence/` | Optional model-backed conversation and tools; a separate service on the project owner's Mac supplies responses. It is not required for Pat's written commands |
| Messaging and presence | `js/chat.js`, `js/account.js`, `js/spaces.js`, `js/link.js` | Account-backed chats, requests, outbox, Shared Spaces and PatDrop client logic |
| Game Center | `js/gamecenter.js`, `firestore.rules` | Achievements, daily seed, leaderboards and score submission constraints |
| Timeline and continuity | `js/timeline.js`, `js/handoff.js`, `js/session.js` | Device-local activity index/clipboard history, short-lived cross-device Handoff when Sync is enabled, and window restoration |
| Account and data protection | `js/account.js`, `account-ui.js`, `sync.js`, `backup.js`, `analytics.js`, `analytics-scrub.js` | Authentication, encrypted cloud records, encrypted code-based Sync, backups, opt-in analytics and report scrubbing |
| Device and setup | `js/setup.js`, `welcome.js`, `tour.js`, `native.js`, `install.js`, `diagnostics.js`, `legal.js` | First-run setup, welcome/tutorial, installed-app integration, support diagnostics and versioned legal notices |
| Runtime and presentation | `js/process.js`, `ui.js`, `icons.js`, `icons-unity.js`, `i18n.js`, `dates.js`, `sounds.js`, `wallpaper.js`, `emoji.js`, `firmware.js`, `kernel-sources.js` | Process ownership, shared UI and icons, locale/date utilities, sound/wallpaper/emoji systems and simulated firmware/terminal resources |
| Specialized execution | `js/pyrun.js`, `js/term/`, `js/apps/patcoder.js`, `vendor/three.min.js`, `vendor/pitcode.js`, `vendor/xterm/` | Python in a worker (Pyodide), PatOS terminal shell and optional Linux, PatCode suggestions/assistance, three-dimensional rendering, PitCode, and terminal display |

`PatOS.on(...)` and `PatOS.emit(...)` provide the event bus. Settings, language, windows, chat, notifications, game scores
and collaboration modules publish events rather than tightly coupling every app to every other app.

### Pat, Shortcuts, and optional language-model use

Pat's written commands match known English/French phrases and can open apps, manage supported local data, do calculations,
set timers/reminders, find files, and invoke registered actions. The system reports what each action did and asks before
significant actions. Shortcuts sequence those same supported actions and stop on failure.

Pat Intelligence is a distinct, optional model-backed service. It can answer open-ended questions and request PatOS tools;
the local action registry remains authoritative for actions. The model service is not bundled as an always-running model
in the browser. Details on model hosting, privacy, tools and setup are in [PAT-INTELLIGENCE.md](PAT-INTELLIGENCE.md).

## Storage, accounts, sync, and backup

### Local data

- The IndexedDB database is named `patos`. `kv` holds settings, app data and file-tree metadata; `fc` holds file contents.
  The preloader also initializes stores for blobs and file handles.
- `js/core.js` exposes the app-facing store and filesystem APIs. Writes are batched; the save journal allows interrupted
  writes to be replayed. First Aid checks storage integrity and preserves damaged data for recovery rather than silently
  deleting it.
- The browser's storage quota is larger than localStorage and can hold large file collections, subject to browser/device
  limits. `js/preload.js` migrates old PatOS localStorage data once.
- On supported Chromium browsers, `js/device.js` can link real files/folders through File System Access. Linked file
  saves write back to the real file when permission remains available.
- Python runs in a worker so computation does not block the UI; it can access the PatOS document files through its
  supported bridge.

### Accounts and Sync

- Accounts use Firebase Authentication with a username and password (no email-based reset flow).
- Account data is encrypted in the browser using a key derived from the password before cloud storage; each device also
  keeps a local copy for offline use. Losing the password means the encrypted cloud copy cannot be recovered.
- Code-based Sync works without a PatOS account. Devices pair with a generated code; each item is encrypted before upload.
  Conflicts are resolved per item, with safeguards when a large set of items appears to disappear.
- App data and selected general preferences sync; device-specific desktop layout, open windows, profile selection,
  wallpaper/appearance and other device choices remain local. Large files may remain on their originating device.

### Backups and recovery

`js/backup.js` supports rolling snapshots, export/import of `.patos-backup` archives, optional password protection,
pre-restore snapshots, and recovery after reinstall. On supported browsers, an authorized local backup folder can receive
automatic backup files and large-file copies. Recovery mode and Storage First Aid are described in [STORAGE.md](STORAGE.md)
and [FIRMWARE.md](FIRMWARE.md).

## People, cloud services, and server routes

### Collaboration and social features

- **Messages:** conversations live in Firestore and are shared across signed-in devices. A first message is a request;
  participants can react, reply, edit or unsend their own recent messages, and send supported attachments. An offline
  outbox queues sends. Official announcements use the system account and are presented by PatOS's notification UI.
- **Shared Spaces:** roles include owner, admin, editor, commenter and viewer. Shared files have revisions and comments;
  the rules authorize each action by membership and role.
- **PatOS Live:** real-time presence, boards, block-based live notes, tasks and WebRTC voice within a Space. Revision
  checks preserve both versions when concurrent changes conflict. Voice is peer-to-peer and has no TURN relay.
- **PatOS Commons:** communities and public/private posts, events, showcases, challenges, profiles, follows, likes,
  reporting, blocking and moderation.
- **PatDrop:** code-paired, encrypted rooms for transferring files, links, text and apps without requiring a PatOS account.
- **Game Center:** friends/everyone leaderboards and game achievements; Firestore rules constrain score ownership and
  monotonic updates.

### Server entry point and modules

`server.js` serves the app and dispatches API paths. Server modules are separate so each service can enforce its own
validation, authentication, rate limits and data storage.

| Server module | Purpose |
| --- | --- |
| `update-manager.js` | Release manifests, version file lists/fingerprints, frozen release resolution and update metadata |
| `sync-server.js` | Opaque encrypted Sync records and quotas |
| `link-server.js` | Encrypted PatDrop room relay and quotas |
| `apps-server.js` | Community app catalog, submissions and `/apprequests` review page |
| `push-server.js` | Web Push subscriptions and message push delivery |
| `analytics-server.js` | Opt-in analytics intake, deletion and protected aggregate summary |
| `admin-server.js` | Restricted beta release/admin operations |
| `backup-server.js` | Backup data migration endpoints |
| `proxy-server.js` | Patoogle proxy for public web pages, with private/local address checks and redirect rechecks |
| `services.js` | News, Books, search suggestions, unfurl and frameability services |
| `yt.js` | YouTube data endpoints used by the YouTube app |
| `pat-relay.js` | Authenticated relay between the page and the owner's Pat Intelligence service |
| `linux-net.js` | Restricted network relay for the browser-hosted Linux terminal |

The route dispatch in `server.js` currently covers:

| Route | Handler / purpose |
| --- | --- |
| `/api/yt/*` | YouTube data (`yt.js`) |
| `/api/news*`, `/api/books/*`, `/api/suggest`, `/api/frameable`, `/api/unfurl` | News/books and web lookup helpers (`services.js`) |
| `/api/sync/*`, `/api/link/*`, `/api/apps/*`, `/api/linux/*` | Sync, PatDrop, community apps and Linux network relay |
| `/api/cloud/*` | Retired Cloud Chrome compatibility response (`/api/cloud/status` reports unavailable; other paths return 410) |
| `/api/proxy` | Patoogle proxy |
| `/api/analytics*`, `/api/push/*`, `/api/pat/*`, `/api/admin/*`, `/api/backup/*` | Analytics, Web Push, Pat relay, administration and backup migration |
| `/apprequests` | Community app review page |
| `/pyodide/*` | Browser Python runtime files |
| `/api/config`, `/api/ping` | Public page configuration and health check |
| `/api/updates`, `/api/updates/beta`, `/api/updates/log`, `/api/notices` | Version metadata, rollout notices and update diagnostics |
| `/_v/<version>/*` | Frozen/beta version files and their fingerprint manifest |
| `/`, `/index.html`, `/sw.js`, other static paths | Version-aware app files and service worker |

WebSocket upgrades are limited to the Linux network relay. Environment variables and authentication requirements are
documented in the root README and the relevant service guides.

### Firebase and rules

`vendor/firebase.js` is generated from `vendor-src/firebase-entry.js` and loaded only when account/cloud functionality
needs it. Firestore is used for account records, conversations/messages, Spaces and Live data, Commons, profiles/follows,
announcements, bans/verification and scores. `firestore.rules` is the authorization layer; it checks identity, membership,
roles, allowed fields, payload sizes, revisions, rate limits and ownership. Client-side checks are not a substitute for
these rules. Rule changes must be deployed to the configured Firebase project.

## Updates and releases

The root folder is the active development build. Finished versions are frozen under `releases/<version>/`; a frozen
version is not rebuilt in place. `updates.json` is the source of release notes and rollout metadata; `node build.js`
generates `js/version.js` and `js/release-notes.js` from it.

The page update manager (`js/updatemanager.js`) asks the server for eligible versions. `update-manager.js` creates the
server-side manifests and resolves frozen versions. `sw.js` downloads files into a version-specific cache, verifies their
SHA-256 fingerprints, and marks a cache complete only when the whole manifest is present. It switches only after the
version is completely saved; it retains a previous version for rollback. A healthy boot is recorded, and repeated failed
boots can return to the previous copy.

Stable and beta channels are separate. Stable releases do not silently become the live beta; beta opt-in is a device
setting. Rollout metadata such as `installNow`, `forceFrom` and `stableOnly` narrows which installed versions/channels
receive an update notice or forced rollout. The 5.0.1 forced rollout originated from 5.0.0; beta devices were excluded.
The 5.0.2 stable release carries the announcement UI update. See [UPDATES.md](UPDATES.md) for the full state machine and
release procedure.

## Privacy and security boundaries

- **Local browser data:** local files, Timeline and clipboard history are available to anyone who can use that browser
  profile/device. Timeline is device-local, can be paused/cleared, does not take screenshots, and excludes Passwords and
  password fields.
- **Account data:** encrypted before upload. The Firebase project stores encrypted account records, but the project owner
  can access unencrypted Messages through Firebase because Messages are not end-to-end encrypted.
- **Code-based Sync and PatDrop:** encrypted on-device; their servers relay/store ciphertext rather than readable
  contents. Message push payloads are encrypted for the receiving device.
- **Passwords:** encrypted with browser/device protection, optionally a master password. Without a master password the
  key is tied to that browser/device; this is not protection from someone already using the unlocked device.
- **Community apps/widgets:** run in sandboxed frames with a content security policy and permission-gated APIs. Sensitive
  capabilities must be declared, approved, and can be revoked in Privacy settings.
- **Terminal code:** JavaScript/Python execution is isolated in a worker and cannot directly access PatOS's IndexedDB or
  service worker. It is still browser-hosted execution, not a full security virtual machine; only run trusted code.
- **Web proxy:** fetches public destinations only and rechecks redirects to avoid private/local network targets.
- **Firebase:** Firestore rules are authoritative for cloud reads/writes. The page itself is untrusted.
- **Pat Intelligence and voice:** the model service is optional; when used, conversation data is sent to the configured
  PatOS service. Hey Pat speech recognition in Chrome uses Google's speech service to transcribe. Both are off until
  enabled as described in their settings/docs.
- **Analytics:** opt-in and designed to avoid account/device identifiers; Pat Conversations is a separate opt-in and may
  include the words sent to Pat after documented scrubbing. This is not a promise of perfect anonymity.
- **Firmware:** `/System`, Recovery, startup keys and kernel panic are simulations in the browser and do not modify the
  actual device.

See [SECURITY.md](SECURITY.md) for trust boundaries, exact data visibility and known limitations.

## Build, deployment, tests, and repository map

### Build and run

Requirements are Node.js 22 or newer and npm.

```sh
npm ci
npm start
npm run build
```

`npm start` serves PatOS locally at port 3000 by default. Opening `index.html` directly allows local features but not
server-backed services. `npm run build` checks release setup, regenerates version/release notes and lazy-app metadata,
then builds `dist/PatOS.html` (single-file offline build) and `dist/artifact.html`. `npm run build:firebase` rebuilds the
Firebase browser bundle after changing its source entry. The app can be deployed to Railway or a compatible Node host;
Firebase rules are deployed separately. Runtime secrets and quotas are configured through environment variables, not
committed source.

### Tests and verification

| Command | Coverage |
| --- | --- |
| `npm test` | Unit and browser test suites |
| `npm run test:unit` | Server modules, app metadata/build budgets, translation, UI helpers, shell behavior and other unit coverage |
| `npm run test:browser` | Playwright/Chromium interaction and rendering across apps, desktop/mobile, storage, updates, security and accessibility |
| `npm run test:cloud` | Firebase emulator tests against the repository's real Firestore rules |
| `npm run typecheck` | TypeScript checks for the separate Pat Intelligence service |

`test/unit/`, `test/browser/` and `test/cloud/` divide these layers; cloud tests use emulators and should not target the
production Firebase project. `test/README.md` documents test setup. The project also has CSS/startup size budgets and a
baseline tool under `scripts/`.

### Active source tree

This is a map of the first-party code paths that define the product. The feature catalogue above maps every everyday app
to its `js/apps/` entry. Some source files are helpers loaded by those apps rather than separate product surfaces.

| Directory / files | Contents |
| --- | --- |
| `index.html` | DOM shell and ordered list of eager/lazy scripts |
| `css/patos.css`, `apps.css`, `apps2.css`, `apps3.css`, `office.css`, `piles.css`, `timeline.css` | Shell and app-specific styling |
| `css/mobile.css` | Phone and touch layouts |
| `css/design.css`, `ui.css`, `glass.css`, `signature.css` | Shared components, Liquid Glass materials, design and icon treatment |
| `css/pat.css`, `firmware.css` | Pat panel and simulated firmware UI |
| `js/core.js`, `preload.js`, `boot.js`, `process.js` | Startup, storage runtime, boot safety and app process ownership |
| `js/wm.js`, `wm-pro.js`, `shell.js`, `mobile.js`, `native.js`, `session.js`, `flow.js` | Windows, desktop shell, mobile/native integration, restoration and arrival |
| `js/desktops.js`, `desk.js`, `profiles.js`, `widgets.js`, `wallpaper.js` | Desktop configurations, Profiles, widgets and wallpaper |
| `js/services.js`, `actions-builtin.js`, `focus.js`, `alarms.js`, `pill.js`, `command.js`, `sounds.js` | Actions, notifications, Focus, alarms and live activity surfaces |
| `js/device.js`, `fileops.js`, `finder-pro.js`, `formats.js`, `fmt-docx.js`, `fmt-xlsx.js`, `fmt-pptx.js`, `zip.js`, `pyrun.js` | Device files, file operations, preview support, office formats, archives and Python |
| `js/fulltext.js`, `data.js`, `capture.js`, `timeline.js`, `handoff.js`, `dates.js` | Search, relationships, capture, activity history and continuity |
| `js/account.js`, `account-ui.js`, `sync.js`, `backup.js`, `link.js`, `chat.js`, `spaces.js`, `gamecenter.js` | Accounts and cloud-related clients |
| `js/intelligence.js`, `intel-mind.js`, `intel-know.js`, `intel-40.js`, `knowledge-data.js`, `places.js`, `pat.js`, `pat-intelligence.js`, `shortcuts.js`, `felix.js` | Pat actions, knowledge, locations, automations, optional model integration and Félix support |
| `js/i18n.js`, `i18n-fr.js`, `ui.js`, `icons.js`, `icons-unity.js`, `emoji.js`, `dates.js`, `settings-catalog.js` | Locale, shared UI, symbols, emoji, date utilities and searchable Settings metadata |
| `js/lockscreen.js`, `appmeta.js` | Lock/login presentation and generated lazy-app names, icons and exports |
| `js/version.js`, `release-notes.js`, `updatemanager.js`, `diagnostics.js`, `legal.js`, `install.js`, `setup.js`, `welcome.js`, `tour.js`, `firmware.js`, `kernel-sources.js`, `analytics.js`, `analytics-scrub.js`, `patapp-format.js`, `patapps.js` | Release metadata/runtime, support, setup, simulated system, analytics and community-app framework |
| `js/apps/*.js` | Built-in apps and app-specific helpers; individual app entry points are mapped in the App catalogue |
| `js/term/*.js` | Shell parser/commands, editors, local model hooks, Linux integration and terminal utilities |
| Root `server.js`, `*-server.js`, `proxy-server.js`, `services.js`, `yt.js`, `pat-relay.js`, `linux-net.js`, `update-manager.js` | HTTP entry point and server-side handlers described above |
| `sw.js` | Offline and version-switching service worker shared across versions |
| `firestore.rules`, `firebase.json`, `vendor-src/`, `vendor/` | Cloud security rules/configuration, Firebase build source and bundled dependencies |
| `build.js`, `scripts/appmeta.js`, `scripts/build-firebase.js`, `scripts/freeze-release.js`, `scripts/make-1.7.0-release.js` | Single-file/build metadata pipeline and release snapshot tools |
| `scripts/analytics.js`, `baseline.js`, `perf.js`, `data-manifest.js`, `data-verify.js`, `railway-data.js`, `render-wallpapers.js`, `build-example.js`, `build-example-pit.js`, `build-firebase.js` | Data validation, performance/baseline tooling, deployment helpers, generated assets/examples and Firebase bundle build |
| `scripts/legal/` | Legal/regulatory text source and generator |
| `package.json`, `package-lock.json`, `.github/workflows/` | Commands/dependencies and CI workflow |
| `pat-intelligence/` | Separate TypeScript model service: `inference/`, assistant and human personas, cognition/life/memory/language systems, Nexus knowledge corpus, evaluation, and training/setup utilities |
| `linux/` | Browser-hosted Linux image and supporting assets/scripts |
| `assets/`, `examples/`, `manifest.webmanifest`, `apprequests.html` | Icons/media, app examples, install metadata and app review surface |
| `test/` | Unit, browser and cloud-emulator tests |
| `docs/` | Subsystem specifications, operational procedures, roadmaps and historical research |
| `releases/<version>/` | Frozen version copies; each is a historical deployable snapshot, not another active source module |

The active app entry list is authoritative in `index.html`; `scripts/appmeta.js` decides which registrations can be lazy.
The generated `js/appmeta.js` is not a manually maintained source of app behavior.

## Further reading

| Document | Subject |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Earlier architecture map; this guide updates the product/features scope for the 5.0 line |
| [SECURITY.md](SECURITY.md) | Data visibility, encryption, trust boundaries and limitations |
| [STORAGE.md](STORAGE.md) | IndexedDB, integrity, backups and recovery |
| [UPDATES.md](UPDATES.md) | Stable/beta channels, manifests, install and rollback |
| [FIREBASE.md](FIREBASE.md) | Firebase setup, collections and rule deployment |
| [SERVICES.md](SERVICES.md) | Universal Actions, Live Activities and Notifications |
| [APP-SDK.md](APP-SDK.md) | `.patapp` apps, widgets, permissions and sandbox API |
| [INTELLIGENCE.md](INTELLIGENCE.md) | Pat's action registry and command phrases |
| [PAT-INTELLIGENCE.md](PAT-INTELLIGENCE.md) | Model service, tools, privacy and setup |
| [GAMES.md](GAMES.md) | Games, Game Center and Orb Runner |
| [PUSH.md](PUSH.md) | Service-worker notifications and Web Push |
| [PATOOGLE-PROXY.md](PATOOGLE-PROXY.md) | Patoogle proxy behavior and constraints |
| [LIQUID-GLASS.md](LIQUID-GLASS.md), [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md) | Appearance, materials and reusable components |
| [TIMELINE.md](TIMELINE.md) | Local activity history and privacy controls |
| [FIRMWARE.md](FIRMWARE.md) | Simulated firmware, Recovery and reinstall behavior |
| [NATIVE-APP.md](NATIVE-APP.md) | Native WebView host and bridge |
| [SYSTEM-ACCOUNT.md](SYSTEM-ACCOUNT.md) | Official PatOS account and administrative capabilities |
| [ANALYTICS.md](ANALYTICS.md) | Opt-in diagnostics analytics and deletion |
| [TERMINAL.md](TERMINAL.md) | PatOS shell, commands and Linux terminal |
| [NOTICES.md](NOTICES.md) | System notices and announcement behavior |
| [test/README.md](../test/README.md) | Test setup and test layers |

For a user-oriented getting-started guide and keyboard shortcuts, see the repository [README](../README.md).
