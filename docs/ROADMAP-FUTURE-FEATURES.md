# PatOS 5.2 roadmap and future features

> Status: the plan for 5.2 and the ideas after it (replaces the earlier list of 20 future ideas, whose items are covered,
> ranked or carried over below). Researched December 2026.

## Progress
| Item | Where | State |
| --- | --- | --- |
| I10 storage: one record per file | 5.1.1 (forced update) | Done ([STORAGE.md](STORAGE.md)) |
| O1 Rewind (flagship) | 5.2.0 beta 1 | First version: moments of the files and windows, restore one file, every file or the windows ([REWIND.md](REWIND.md)). Not yet: settings and app data, single paragraphs, the operation journal |
| O2 Branches | 5.2.0 beta 2, finished in beta 5 | Files, settings and app data (never passwords); keep part, throw away, set aside and resume; Pat's multi-step jobs wait in a branch for your review ([BRANCHES.md](BRANCHES.md)) |
| O4 Show Me | 5.2.0 beta 6 | Record steps in words, save as a .showme file, play as a live guide with a ring on the real control, Do It for Me, Run All, a Shortcuts step; passwords never kept ([SHOWME.md](SHOWME.md)). Not yet: drag and drop, scrolling |
| I5 Game Center 2 (part) | 5.2.0 beta 7 | Weekly leaderboards for every board game, and the Weekly Cup in Messages chats (points per game, last week's champion) ([WEEKLY-CUP.md](WEEKLY-CUP.md)). Not yet: friends' activity, challenges across games |
| C17 Game Overlay | 5.2.0 beta 8 | Alt+G in any game: this week's standing, latest chats with a one-line reply and a challenge, Back to Game ([PROFILE-PICTURES.md](PROFILE-PICTURES.md)). Not yet: invites, volume, a gamepad button |
| Profile pictures | 5.2.0 beta 8 | A selfie, a PatOS photo or one from the computer, shown everywhere and to everyone; a required card after the update with Use Default Picture ([PROFILE-PICTURES.md](PROFILE-PICTURES.md)) |
| C13 Writing Tools | 5.3 or later | Not started |
| O17 Playing Now | 5.3.0 beta 6 | Friends see the game you're in, with Join; Settings › Privacy; never during Focus ([TOGETHER-5.3.md](TOGETHER-5.3.md)). Not yet: Game Night, Join for two-player tables |
| O10 Focus Together | 5.3.0 beta 6 | Sessions in any chat (study, work, read, create, play, hang out), shared timer, pings, messages held until the break, in the Pill |
| I1 Messages calls (part) | 5.3.0 beta 6 | Voice and video, one-to-one and groups up to 8 (mesh, STUN). Not yet: screen sharing, captions, ringing with PatOS closed |
| Reconnecting | 5.3.0 beta 6 | The live stream is watched (50 s), woken on screen and network, shorter waits, requests retried on 502/503/504 |
| Pill upgrade (5.3 start) | 5.3.0 beta 1 | A new look, the Shelf (drop things on the Pill, drag them out later), quick controls (a timer, Do Not Disturb), a new best this week with your place among friends ([PILL-5.3.md](PILL-5.3.md)). Next: Pill Relay (C12), activities from your other devices |
| Spotlight upgrade | 5.3.0 beta 3 | Tinted glass look; questions in plain words, English or French (weather, time anywhere); routines learned across every kind of result with a two-level Markov chain (items and their kinds), explained and reversible; files by kind, date and folder in plain words; quick keys; recent searches; percentages, days until, world clock, colors. No AI model ([SPOTLIGHT-5.3.md](SPOTLIGHT-5.3.md)). Next: actions with fields (C1) |

## Context
5.1.0 "Unity" was released on 2026-12-14. It brought universal drag and drop (`js/dnd.js`), pasting screenshots everywhere, and App Exposé.

Several 5.1 roadmap phases were not shipped and are **carried over**. They are not proposed below as new work:
- **Phase 0:** finish 5.0.
- **Phase 2:** one actions registry.
- **Phase 3:** Quick Actions and Share.
- **Phase 5:** richer restoring.
- **Phase 6:** Undo History.

The app icons stay as they are; the icon redesign stays cancelled.

**Method:**
- Current official Apple, Microsoft and Google documentation, checked against what PatOS already ships: the README, `docs/ROADMAP-5.1.md`, `docs/ROADMAP-FUTURE-FEATURES.md`, `docs/PLATFORM-CAPABILITY-GAPS.md` and the code.
- A code check confirmed what PatOS has (and so is excluded):
  - Quick Look, snap layouts, tabs and keyboard tiling, virtual desktops and hot corners;
  - clipboard history (Timeline), Handoff cards, the Pill and Focus;
  - Translate in Messages, emoji, PatDrop, Live voice in Spaces;
  - full-text search, Shortcuts (manual, unlock and time triggers only), Hey Pat;
  - Night Shift, screen recording (`getDisplayMedia` in Screenshot).
- The same check found what PatOS lacks:
  - no OCR, no captions, no video calls, no screen sharing in calls;
  - no event-based automations, no voice control overlay, no screen magnifier;
  - no gamepad support, no Stage Manager-like mode.

**Platform versions as of December 2026:**
- **macOS 27 "Golden Gate"** (27.2.1).
- **Windows 11 25H2/26H2.** Some agent features are previews.
- **ChromeOS 15x and Googlebook.**

**Scores used throughout:**
- **Value:** daily usefulness, 1–5.
- **Wow:** how much it sets PatOS apart, 1–5.
- **Build:** E = easy, M = medium, H = hard.
- **Platforms:** D = desktop, M = mobile, both = D+M.

**Architecture these ideas reuse:**
- Action registry: `js/intelligence.js`, `js/services.js`, `js/actions-builtin.js`.
- Timeline and session state: `js/timeline.js`, `js/session.js`.
- Search: `js/fulltext.js`.
- Live Space (WebRTC voice and revision-checked writes): `js/apps/livespace.js`.
- Sync and Handoff: `js/sync.js`, `js/handoff.js`.
- PatDrop relay: `link-server.js`.
- Window manager: `js/wm.js`, `js/wm-pro.js`, `js/desktops.js`.
- The Pill: `js/pill.js`.
- Shortcuts: `js/shortcuts.js`.
- Pat Intelligence: an 8B text model on the owner's Mac, loaded on demand.
- PatOS Data: `macdb/` on the Mac, reached through `data-relay.js`.

---

## Part 1: Competitor features worth taking (23)

Each entry gives: what it does and who has it, then what PatOS lacks, then the PatOS version, then the evaluation.

**C1. Spotlight actions with typed parameters, plus "quick keys"** (macOS Tahoe 26 and 27; every Mac on Tahoe)
- **On macOS:** Spotlight runs hundreds of app actions in place, such as sending a message, adding an event or running a shortcut, and fills in their fields without opening the app. Typing "sm" or "ar" runs an action; Spotlight learns these quick keys, and you can define your own.
- **PatOS lacks:** Spotlight lists commands, but it can't collect an action's fields in place and has no learned abbreviations.
- **PatOS version:** when an action from the registry is selected, Spotlight shows its fields inline. Quick keys are learned from use and editable in Settings.
- **Evaluation:** Value 5, Wow 3, Build M (needs the carried-over Phase 2 registry, which declares inputs), both. Low risk.

**C2. Shortcuts automations triggered by events** (macOS Tahoe Shortcuts: a time, a file saved into a folder, a display connected, and so on; everyone)
- **PatOS lacks:** triggers are only manual, unlock, time of day and Hey Pat.
- **PatOS version:** new triggers:
  - a file arrives in a folder;
  - an app opens or closes;
  - a Focus mode starts;
  - a message arrives from a person;
  - battery below a level;
  - first unlock of the day;
  - a calendar event starts.

  Each trigger is a typed event on a system bus. Loops are guarded, there are quotas, and every run is logged.
- **Evaluation:** Value 5, Wow 3, Build M, both. Risk: automations that trigger each other, so add depth limits.
- **Limitation:** triggers only run while PatOS is open (a browser can't run them in the background). Push can wake alarms only.

**C3. An AI step inside automations** (macOS "Use Model" action: on-device, Private Cloud Compute or ChatGPT; needs Apple Intelligence hardware and a supported region and language)
- **PatOS version:** an "Ask Pat" step in Shortcuts, whose answer feeds the next step. Typical uses are summarizing, extracting fields and rewriting.
- **Evaluation:** Value 4, Wow 3, Build E–M, both.
- **Risks:** the model has limited capacity on the Mac (it loads on demand, which adds latency), and steps should not run in parallel. Cap the length and queue requests.

**C4. Click to Do: act on what is on screen** (Windows; **Copilot+ PCs only**: an NPU of 40+ TOPS, 16 GB of memory; some actions depend on region or subscription)
- **On Windows:** a key plus a click selects text or an image on screen, and Windows offers actions: summarize, rewrite, search, remove the background, and so on.
- **PatOS lacks:** a single gesture that works on any visible content.
- **PatOS version:** Alt + click on anything. PatOS doesn't need to "see" pixels: every app's content is in the page, so the click reaches the real object (text, image, file, event). Universal Actions plus Pat then offer what fits. This is a real advantage over Windows' screenshot approach.
- **Evaluation:** Value 4, Wow 4, Build M, D (long press on mobile).

**C5. Recall: search everything you've seen** (Windows; Copilot+ only, off by default, encrypted screenshots on the PC, Windows Hello required)
- **PatOS lacks:** Timeline records activity, but you can only browse it by time. You can't ask it questions.
- **PatOS version: "Timeline Recall."** Natural-language search over Timeline's structured records: "the article about volcanoes I read Tuesday", "the picture Alex sent last week". It uses no screenshots, so it is lighter and more private than Recall. Results point to the real object.
- **Evaluation:** Value 4, Wow 4, Build M, both. Reuses `fulltext.js`. Avoid screenshots entirely (privacy and storage).

**C6. Live Text and Text capture: OCR** (macOS Photos and Preview; ChromeOS text capture is **Chromebook Plus only**)
- **PatOS lacks:** any text recognition (confirmed: none in the code).
- **PatOS version:**
  - select and copy text from images in Photos, Preview, Screenshot and pasted screenshots (the new 5.1 paste);
  - find images by the words inside them in Spotlight;
  - "copy text" from a screenshot region.

  Engine: Tesseract.js (WASM), loaded only on first use, with English and French data. It runs in a worker and the results are cached in the index.
- **Evaluation:** Value 4, Wow 3, Build M, both.
- **Risks:** a download of about 10 MB on first use (outside the start-up budget), and it is slow on low-end Chromebooks.

**C7. Live Captions (with translation)** (macOS and ChromeOS; on Windows, translation into English needs a Copilot+ PC)
- **PatOS lacks:** captions anywhere.
- **PatOS version:** captions in Live voice calls and the coming Messages calls, and for Voice Memos and Videos. Each speaker's device transcribes its own microphone and sends the text over the call's data channel. Translation goes through the Translate app.
- **Limitation:** PatOS can't caption arbitrary host or tab audio. Speech recognition exists only in Chrome and sends audio to Google; say so, like Hey Pat already does.
- **Evaluation:** Value 4, Wow 3, Build M, both. A big accessibility gain.

**C8. Stage Manager** (macOS; everyone)
- **On macOS:** the current app sits in the centre and recent groups of windows form a strip on the side; click a group to swap.
- **PatOS lacks:** a mode where groups of windows replace the Dock-and-overlap way of working.
- **PatOS version:** a Stage mode in `wm.js` built on App Exposé's thumbnails (5.1). It fits small Chromebook screens well.
- **Evaluation:** Value 3, Wow 3, Build M, D only.

**C9. Snap groups** (Windows 11; everyone)
- **On Windows:** windows snapped together are remembered as a group. Pointing at the taskbar shows the group, and it comes back as one unit.
- **PatOS lacks:** snap layouts exist, but a layout is forgotten as soon as it's made.
- **PatOS version:** snapped sets become groups that you can switch to and minimize as one. They appear in Mission Control, the app switcher and on the Dock.
- **Evaluation:** Value 4, Wow 2, Build E–M, D.

**C10. Custom zones and Workspaces launcher** (PowerToys FancyZones and Workspaces; a free optional add-on for Windows)
- **PatOS lacks:** user-drawn layouts, and a one-click "open these apps in these places".
- **PatOS version:** a zone editor in Settings › Windows. Saved layouts can be applied with Ctrl+Alt+number. Workspaces join the carried-over Phase 5 restoring work and are not counted as new.
- **Evaluation:** Value 3, Wow 2, Build M, D.

**C11. Universal Control** (Mac and iPad; same Apple Account, within about 10 m, Bluetooth and Wi-Fi on)
- **PatOS version: "Shared Pointer" between two PatOS devices.** Move your pointer past the screen edge onto your other PatOS device, and drag files across. It uses the WebRTC data channel and pairs through Sync, like PatDrop.
- **Limitation:** it only controls PatOS, not the host computer.
- **Evaluation:** Value 3, Wow 5, Build H, D.
- **Risks:** latency, NAT (Live has no TURN relay), and the security of remote input. It needs per-session consent and a visible indicator.

**C12. Live Activities from another device in the menu bar** (macOS Tahoe, with an iPhone nearby)
- **PatOS version: "Pill Relay."** A timer, an Orb Runner run, a download or music on your phone's PatOS shows in your laptop's Pill, and the other way round. Events go through Sync and Handoff.
- **Evaluation:** Value 3, Wow 4, Build M, both. Battery and quota concerns on phones; send only state changes.

**C13. Writing Tools and Help me read** (Apple Intelligence: hardware and regions; ChromeOS Help me read and Help me write: **Chromebook Plus**, with text sent to Google)
- **On those systems:** proofread, rewrite, summarize or simplify any selected text, in any text field, and ask follow-up questions.
- **PatOS lacks:** Pat Intelligence lives in its own panel and isn't offered on selected text (confirmed: no Writing Tools in the code).
- **PatOS version:** a selection menu in every PatOS text field and document with Proofread, Rewrite (tone), Summarize, Simplify, Translate and Explain. It also works in French (Québec).
- **Evaluation:** Value 5, Wow 3, Build M, both.
- **Risks:** model capacity on the Mac. Chunk long texts, and send content only from the selection.

**C14. Quick Insert** (ChromeOS; a key on some devices, a shortcut on others)
- **On ChromeOS:** one key in any text field inserts emoji, GIFs, recent links, recent files, screenshots, calculations or dates.
- **PatOS version:** Alt+I in any field offers:
  - recent clipboard items;
  - recent files (inserted as links or attachments);
  - the latest screenshot (new in 5.1);
  - emoji, math, dates ("next Friday");
  - a contact's address.
- **Evaluation:** Value 4, Wow 3, Build E–M, both.

**C15. Web watching ("Notify Me")** (Safari in macOS 27)
- **On macOS:** Safari watches a web page and alerts you when relevant content changes.
- **PatOS version: "Watch this page"** in Patoogle. The server checks the page through the existing proxy (`proxy-server.js`) on a schedule, then sends Web Push on a change. Examples: grades posted, a game release date, school closures.
- **Evaluation:** Value 3, Wow 3, Build M, both.
- **Risks:** server load (cap the number of watches per account and their frequency) and pages that need a sign-in (not supported).

**C16. Automatic tab groups by topic** (Safari in macOS 27)
- **PatOS version:** Patoogle groups its tabs by topic, using rules plus Pat when it's on.
- **Evaluation:** Value 2, Wow 2, Build E–M, both.

**C17. Game Overlay** (the Games app in macOS Tahoe)
- **On macOS:** settings, friends, chat and invites without leaving the game.
- **PatOS lacks:** the Games app and Game Center exist, but there's no overlay inside a game.
- **PatOS version:** a Game Overlay (a Game Center shortcut key or a gamepad button) inside Orb Runner, Chess, Slither, Solitaire and Sudoku. It covers invites, chat replies (sharing Messages' quick reply), challenges, the leaderboard and volume.
- **Evaluation:** Value 4, Wow 3, Build M, both.

**C18. Voice Access and Voice Control** (Windows Voice Access, everyone, 2026 voice isolation; macOS Voice Control)
- **On those systems:** full voice control of the interface: "show numbers", "click 4", dictation commands.
- **PatOS lacks:** Hey Pat runs actions but can't operate the interface.
- **PatOS version:** a "show numbers" overlay on every control, built from the accessibility labels that already exist and are axe-tested. It also adds "scroll down", "click Send" and dictation commands.
- **Evaluation:** Value 3 (very high for those who need it), Wow 3, Build M, D and mobile in Chrome. Chrome sends speech to Google, so disclose it.

**C19. Windows Sandbox** (Windows **Pro, Enterprise and Education only**; a fresh disposable VM, everything discarded on close)
- **PatOS:** taken further in O2 "Branches" below (a sandbox you can *merge*).

**C20. Class tools: teacher-led screen sharing and annotations** (ChromeOS for Education, managed devices)
- **PatOS version: "Class Space."** A Space type where a presenter pushes a window, a page or a slide deck to everyone. Members follow along, and the presenter can draw on top of it. It builds on Live Space presence.
- **Evaluation:** Value 4 (for school), Wow 3, Build M–H, both. Moderation and roles are already enforced by the rules.

**C21. Welcome Recap** (ChromeOS: a summary of what you were doing when you sign back in)
- **PatOS version:** windows already come back. The recap adds a card under "Since you left": messages, shared files changed in Spaces, reminders due, and what Sync brought in.
- **Evaluation:** Value 3, Wow 2, Build E, both.

**C22. Password security status** (macOS 27 Passwords marks passwords as compromised or upgraded; everyone)
- **PatOS version:** the Passwords app flags reused, weak and breached passwords. Breaches are checked with the k-anonymity range API, which only ever sends the first 5 characters of a hash.
- **Evaluation:** Value 3, Wow 2, Build E, both.

**C23. Continuity Camera and "Insert from iPhone"** (macOS with an iPhone)
- **On macOS:** take a photo or scan a document with the phone, and it lands in the document on the Mac.
- **PatOS version:** "Insert from phone" in Docs, Notes, Messages and Slides. Your phone's PatOS opens the camera or Scanner, and the photo arrives through PatDrop or Sync at the cursor. It reuses the 5.1 drop and paste path.
- **Evaluation:** Value 4 (homework photos), Wow 4, Build M, phone plus desktop.

---

## Part 2: Original PatOS concepts (17)

For each idea, "Already exists?" checks whether something similar exists elsewhere.

**O1. Rewind: scrub the whole PatOS back in time** ★
- **What it is:** a time slider (Alt+Z) that shows PatOS as it was at any moment: windows, documents, the desktop, settings. Restore everything, one window, or one paragraph.
- **Why it works for PatOS:** PatOS owns all of its state (session, file system, app data), so it can actually *bring it back*. A screenshot can only show what was there.
- **Already exists?**
  - DejaView (Columbia, SOSP 2007) did this as research.
  - Windows Recall shows screenshots only and restores nothing.
  - Time Machine restores files, not window or app state.
  - None of the three systems does this.
- **How:**
  - a reversible-operation journal (it extends the carried-over Phase 6 Undo History);
  - session checkpoints every few minutes (`session.js`);
  - file versions kept as content-addressed blocks, so they are stored once and deduplicated;
  - Timeline marks the moments worth stopping at.
- **Evaluation:** Value 5 (lost homework), Wow 5, Build H, both.
- **Risks:**
  - It requires the storage rewrite first (I10).
  - Storage growth: retention rules, with older history kept at coarser steps, and a storage quota.
  - Passwords are never included.
  - It is local only.

**O2. Branches: "try it" mode with merge**
- **What it is:** fork your PatOS (files, settings, desktop) into a branch. Experiment, reorganize, or let Pat do a big job, then see a plain-language difference ("12 files moved, 1 setting changed") and **merge** all or part of it, or throw it away.
- **Already exists?** Windows Sandbox only discards, and is Pro-only. Git is for code. No desktop operating system offers merge for everyday users.
- **How:** copy-on-write on top of Rewind's journal. A branch is a journal that hasn't been applied yet.
- **It also makes the AI safe:** Pat's bigger multi-step jobs run in a branch, and you review them before they become real. This answers the prompt-injection and "agent did something wrong" problem that Windows tackles with its separate agent workspace.
- **Evaluation:** Value 4, Wow 5, Build H (after O1), D (viewing a branch on mobile).

**O3. Co-Desk: a multiplayer desktop**
- **What it is:** invite friends into *your* PatOS desktop. Everyone has their own named cursor, and windows from supported apps are shared live (Docs, Notes, Freeform, Sheets, Slides, Chess, Music). You can "hand over" a window, and there's voice too.
- **Already exists?** CoScreen (third-party window sharing), SharedX for X11, and academic multi-cursor systems. No mainstream operating system ships a multi-user desktop.
- **How:** Live Space presence plus revision-checked objects (`livespace.js`), WebRTC for cursors and voice, and the 5.1 drag-and-drop payload for handing things over.
- **Evaluation:** Value 4, Wow 5, Build H, D (mobile joins as a viewer and voice).
- **Risks:**
  - Every app has to make its windows shareable (do it app by app).
  - NAT without a TURN relay.
  - Consent and kicking people out.
  - Privacy: only the shared windows are visible, never the whole desktop.

**O4. Show Me: record what you do, replay it as a live guide or a Shortcut**
- **What it is:** press Record and do a task. PatOS records *semantic* steps ("opened Settings › Wallpaper, chose Nebula"), not video. Share it: the recipient's PatOS plays it as an interactive walkthrough, highlighting the real buttons on their own screen. Or turn it into a Shortcut in one click.
- **Already exists?**
  - Automator's "Watch Me Do" (an old macOS tool, based on pixels and clicks).
  - Windows Steps Recorder (removed).
  - Scribe and Tango (third-party, screenshot guides).
  - None of them replays live inside the recipient's own operating system.
- **How:** the action registry plus window-manager events become the recording, `tour.js` highlights the steps, and the result exports to `shortcuts.js`.
- **Evaluation:** Value 4 (helping family, teaching friends), Wow 5, Build M–H, both.

**O5. Live Parts: live pieces of apps inside other apps**
- **What it is:** drag a range from Sheets, a Calendar agenda, a Reminders list, a leaderboard, the weather or a poll into Docs, Notes, Messages or the desktop. It stays live and editable in place.
- **Already exists?** Microsoft Loop components exist only in Microsoft 365, and Notion has synced blocks inside its own app. OLE did something like it in the 90s. No operating system has it everywhere.
- **How:** typed parts declared by apps (Phase 2 registry), rendered by the owning app in a sandboxed host element, data synced through the app's own storage, and dropped in with `PatOS.dnd`.
- **Evaluation:** Value 4, Wow 4, Build H, both.

**O6. Lineage: every object knows where it came from and where it went**
- **What it is:** "Where did this come from?" gives the whole chain, such as a file downloaded from a site, then edited in Docs, then sent to Sam in Messages, then turned into a slide. "Where did it go?" lists every copy and derivative.
- **Already exists?** macOS "Where from" and Windows Mark of the Web record a single hop only.
- **How:** provenance records written by the operation journal (shared with O1), plus the drag-and-drop and paste payloads.
- **Evaluation:** Value 3, Wow 4, Build M (it comes almost free with O1's journal), both.
- **It pairs with I3/O7:** automatic citations.

**O7. Study Desk: an operating-system mode built around homework**
- **What it is:**
  - Give it an assignment (paste it, or a photo with OCR from C6). PatOS builds the workspace: a Doc with an outline, Research, a sources list and Flashcards, with snapped windows (C9).
  - Sources are recorded automatically from Patoogle and Research visits (Lineage), with a citation builder.
  - An optional **"how I wrote it" record** (typed, pasted, or helped by Pat) that the student chooses to share as proof of their own work.
- **Already exists?** Grammarly Authorship (third-party, 2024) tracks typed versus pasted text, and Google Docs has version history. ChromeOS Class tools are on the teacher's side. No operating system offers this on the student's side.
- **Evaluation:** Value 5 (school), Wow 4, Build M, both.
- **Risks:** it must be fully in the student's control, off by default, never sent anywhere automatically, and never framed as surveillance.

**O8. Party Mode: phones become controllers**
- **What it is:** open a game on the laptop or TV PatOS and friends scan a QR code. Their phones become controllers or private answer screens. It works with Orb Runner (versus or co-op), Chess, Tic-Tac-Toe, a Flashcards quiz battle and drawing games.
- **Already exists?** AirConsole and Jackbox, as platforms and games. Not part of any of the three operating systems.
- **How:** PatDrop-style pairing (`link-server.js`) plus a WebRTC data channel, and a controller page served by PatOS. It also adds the Gamepad API for real controllers (absent today).
- **Evaluation:** Value 4 (gaming with friends), Wow 5, Build M, desktop host plus phone controllers. Latency needs testing.

**O9. Pat Makes It: tools and widgets made from a request**
- **What it is:** "make me a tracker for my basketball stats" produces a small sandboxed app or widget, with declared permissions, editable in PitStudio and shareable on Commons.
- **Already exists?** Claude Artifacts as installable apps, Wandesk, AppGacha (2026). Not part of macOS, Windows or ChromeOS.
- **Evaluation:** Value 3, Wow 5, Build H, both.
- **Risks:** the quality of an 8B model (use templates plus the model filling them in), security (it needs the permission model first), and abuse on Commons. **Postpone** (see Part 5).

**O10. Focus Together: study with friends**
- **What it is:** friends start a shared focus session: shared timer, presence ("4 studying"), streaks, a quiet "I'm stuck" ping. Messages are held until the break. It shows in the Pill and in Messages.
- **Already exists?** Focusmate and Forest exist as standalone apps. No operating system has it.
- **Evaluation:** Value 4, Wow 4, Build E–M (Live presence plus Focus), both.

**O11. OS Quests: learn PatOS by doing**
- **What it is:** Tips becomes challenges that check themselves ("snap two windows", "drop a photo on Messages in the Dock"). They are verified through registry events and earn Game Center achievements.
- **Already exists?** Tips apps show videos, and in-app gamified onboarding exists (Duolingo-style), but no operating system does this.
- **Evaluation:** Value 3 (feature discovery), Wow 3, Build E, both.

**O12. PatOS Recap: your week and your year, private**
- **What it is:** a weekly card and a yearly "story": what you made, your top songs, your best Orb Runner run, your study streaks, the friends you talked to most. It is built on the device from Timeline and app data and is never uploaded unless you share it.
- **Already exists?** Screen Time reports show usage statistics only. Wrapped-style recaps exist in single apps only.
- **Evaluation:** Value 2, Wow 4, Build E, both.

**O13. Explain Mode: "what is this?"**
- **What it is:** hold a key and click any control. Pat says what it does, its shortcut, the matching setting, and offers to do it for you (it can start a Show Me guide).
- **Already exists?** Windows 95-era "What's This?" help did this once and is gone. No current system has it with an assistant.
- **Evaluation:** Value 3, Wow 3, Build E–M, both.

**O14. Semantic Clipboard: paste with understanding**
- **What it is:** copied content keeps its *type* (event, table, address, contact, color, code), shown as chips in clipboard history. Pasting an event into Calendar creates the event, a table into Sheets creates cells, and an address into Maps drops a pin. You get "Paste as…" choices: plain, Markdown, table, translated.
- **Already exists?** PowerToys Advanced Paste (with AI, on Windows), and Apple data detectors that only detect. Neither carries typed objects across apps.
- **How:** the payload shapes of `PatOS.dnd` and Universal Actions are reused for the clipboard.
- **Evaluation:** Value 4, Wow 3, Build M, both.

**O15. Canvas Desktop** (future)
- **What it is:** an optional zoomable, infinite desktop where windows, notes and files live in places you choose.
- **Already exists?** Novastart (2026) and Kosmik, plus the zoomable-interface research of Pad++ (1990s). It isn't mainstream anywhere.
- **Evaluation:** Value 3, Wow 4, Build H, D. A large window-manager change. **Future.**

**O16. Host your own PatOS Data** (future)
- **What it is:** any family or club can make one of its computers the home of its shared data, the way the owner's Mac holds PatOS Data today.
- **Already exists?** Self-hosting tools such as Nextcloud, but not part of any operating system.
- **Evaluation:** Value 3, Wow 4, Build H. Operations, security and support burden. **Future.**

**O17. Playing Now and Game Night** (added for 5.3, from what classmates use most: games, leaderboards, Messages)
- **What it is:**
  - **Playing Now:** your chats show who is in a game right now: "@lea is playing Orb Runner · World 4". Tap **Join** to open the same game: the same Daily Run, or the same Chess or Tic-Tac-Toe table. In Messages, a "Playing Now" row sits at the top of the chat list while friends are in a game.
  - **Game Night:** in a group chat, schedule a session: a game, a time, and "who's in". Members answer In or Out on a card in the chat. PatOS reminds everyone 10 minutes before. At the start time, the card becomes a lobby with **Join**, and the scores of that session make a mini-Cup posted in the chat when it ends ("Game Night winner: @samuel").
- **Already exists?**
  - Discord, Steam and Xbox show what friends are playing and support game invites and events, but as separate apps or platforms.
  - Game Center on Apple platforms has friends and invites, but no "now playing" status in Messages and no scheduled sessions.
  - No desktop operating system puts it in its own Messages.
- **How:**
  - **Presence:** a small record per person on PatOS Data (game, world or table, started at), sent when a game starts and ends and every 60 s while playing. Friends listen to it like typing status. It is cleared on quit, sleep or after 2 minutes of silence.
  - **Join:** games already accept a starting point (the Daily Run seed, `PatOS.launch(app, args)`). Two-player games (Chess, Tic-Tac-Toe, Connect Four) get a table id through the existing challenge cards, and moves go through the Live Space data path.
  - **Game Night:** a new message kind (an event card) with RSVPs stored on the message, reminders through `alarms.js` on each member's device, and the session's scores read with `scoreOf` on a board named for the event (`<game>-e<id>`, already allowed). This reuses the Weekly Cup's scoring (5.2 beta 7).
- **Privacy and school:**
  - "Show what I'm playing" is a switch, on for friends only, and off with one tap in Settings › Privacy.
  - Never shown to people you don't have an accepted chat with.
  - A Focus mode (like School) hides it and silences Game Night reminders.
- **Evaluation:** Value 5 (daily for gamers), Wow 4, Build M, both. Presence costs one small write a minute per player on the Mac's PatOS Data, so cap it and drop it when the Mac is away. Two-player Join needs the table sync to handle latency.
- **Order inside 5.3:** Playing Now first (presence and Join for solo games), then Game Night, then Join for two-player tables (after Party Mode's input path, O8).

---

## Part 3: Improvements to existing PatOS features (11)

**I1. Messages calls: video, group calls, screen sharing**
- Today there are voice calls only, inside Live Space, peer-to-peer.
- Add video and audio calls in Messages, groups of up to about 4 people (mesh), and screen or window sharing (`getDisplayMedia`, desktop Chromium).
- Add the captions from C7. Groups larger than about 4 need a server that forwards the streams (an SFU), which Railway doesn't host well, so **cap the group size**.
- **Evaluation:** Value 5, Wow 3, Build M–H, both (no screen sharing on iOS).

**I2. Real co-editing in Write, Tables, Stage and Notes**
- Today a file is locked while someone edits it.
- Move to editing at the same time with a CRDT (Yjs, about 70 KB, loaded on demand) over Live, with cursors and named selections.
- **Evaluation:** Value 5 (group projects), Wow 3, Build H, both. Migrating document formats is the main risk.

**I3. Flashcards 2.0**
- Cards are made from Notes and Docs highlights by Pat or by rules, with spaced repetition synced across devices.
- A quiz battle in Party Mode (O8), and cards that link back to their source (Lineage).
- **Evaluation:** Value 4, Wow 3, Build M, both.

**I4. A school planner in Calendar and Reminders**
- An assignment type with a course, a due date and progress.
- Class timetables in day cycles ("Day 1–9" rotations, common in Québec schools), a "what's due" widget, and imports of teacher ICS links (the `calendar.import` action already exists).
- **Evaluation:** Value 5, Wow 3, Build M, both.

**I5. Game Center 2: friends and challenges across games**
- Friends' activity, challenges you can answer later in any game (reusing the Messages challenge cards), weekly tournaments in Commons communities, and per-group leaderboards.
- **Evaluation:** Value 4, Wow 3, Build M, both.

**I6. Finder Pro**
- Saved searches (smart folders), batch rename with a preview, tags shown in the sidebar, folder rules (wired to the C2 triggers), and a duplicate finder (Pat already finds duplicates).
- **Evaluation:** Value 4, Wow 2, Build M, D-first.

**I7. Ink everywhere**
- Pen input (Pointer Events pressure, stylus Chromebooks, iPad) in Notes, PDF View, Slides and Freeform, with ink converted to text through Tesseract or rules where possible, and one shared ink layer.
- **Evaluation:** Value 4 (school), Wow 3, Build M, both.

**I8. PatOS Notebooks**
- Notebooks mixing Python (Pyodide, which already exists), Markdown and charts (Grapher), runnable cells and exports to Docs.
- **Evaluation:** Value 3 (math and science), Wow 3, Build M, D.

**I9. Accessibility 2**
- A screen magnifier lens, color filters for color blindness, hover text, a reading ruler, a dyslexia-friendly font, and read-aloud with highlighting.
- It pairs with C7 captions and C18 voice control.
- **Evaluation:** Value 4, Wow 2, Build E–M, both.

**I10. A new storage engine: one record per file** (prerequisite)
- `saveFSNow` currently writes the whole file system as one record.
- Move to per-file IndexedDB records with content-addressed blobs. Saves get faster, Sync conflicts get smaller, and it enables Rewind, Branches and Lineage.
- **Evaluation:** Value 4 (speed and reliability), Wow 1, Build H. Needs a careful, reversible migration, tested against backups and First Aid.

**I11. Listen and Watch Together**
- Shared Music, Radio and Videos playback in Messages and Live, with synchronized play and pause.
- SharePlay exists on Apple platforms (FaceTime) but not in Windows or ChromeOS.
- **Evaluation:** Value 4, Wow 3, Build M, both. YouTube embeds can't be synced reliably; limit it to PatOS media.

---

## Part 4: Ranking (strongest first)

| # | Idea | Value | Wow | Build | Why it ranks here |
|---|---|---|---|---|---|
| 1 | O1 Rewind | 5 | 5 | H | Unique, protects schoolwork, PatOS can do it because it owns its state |
| 2 | O4 Show Me | 4 | 5 | M–H | Unique, social, reuses the registry and Tips |
| 3 | O2 Branches (incl. safe Pat jobs) | 4 | 5 | H | Unique, and makes AI actions reviewable |
| 4 | C13 Writing Tools everywhere | 5 | 3 | M | Daily value for school and messages |
| 5 | O8 Party Mode | 4 | 5 | M | Big gaming and social demo, moderate cost |
| 6 | C2 + C3 Event automations with an Ask Pat step | 5 | 3 | M | Shortcuts becomes powerful |
| 7 | O7 Study Desk (+ O6 Lineage) | 5 | 4 | M | Best school feature; Lineage comes almost free with O1 |
| 8 | I1 Messages video and screen sharing | 5 | 3 | M–H | Expected communication basics |
| 9 | C4 + O14 Alt-click on anything, semantic paste | 4 | 4 | M | Cheaper than Click to Do, no Copilot+ hardware needed |
| 10 | C6 OCR / Live Text | 4 | 3 | M | Unlocks Study Desk, search, Insert from phone |
| 11 | O3 Co-Desk | 4 | 5 | H | Showpiece, but needs I2 and per-app sharing first |
| 12 | I2 Real co-editing | 5 | 3 | H | Foundation for Co-Desk |

---

## Part 5: Recommendation for PatOS 5.2

### Theme: "PatOS remembers how everything happened"
One new engine is the core of 5.2: the **operation journal**. It extends the carried-over Undo History, on top of the per-file storage engine (I10). Every file, window and setting change becomes a reversible, attributable event. That single foundation powers:
- the flagship (Rewind);
- two majors (Branches, Show Me);
- several smaller features: Lineage, citations, event triggers, the weekly recap.

This is why the features belong together rather than being a grab bag.

**Release order inside 5.2:**
1. Carried-over Phase 2 registry, plus I10 storage.
2. The journal (this finishes Undo History).
3. Rewind.
4. Show Me and Branches.
5. The smaller features.

### Flagship
**Rewind (O1):** scrub back through PatOS and restore anything, from the whole desktop down to one paragraph. Local, private, and impossible to copy with screenshots.

### Major features (3)
1. **Branches (O2):** try anything and merge it or throw it away. Pat's multi-step jobs run in a branch and are reviewed as a plain-language difference before they become real.
2. **Show Me (O4):** record a task and share it as a live guide that plays on the other person's PatOS, or as a Shortcut.
3. **Writing Tools everywhere (C13), with an Ask Pat step in automations (C3):** the daily-use AI feature for school and messages. It reuses Pat Intelligence and queues requests to protect the Mac.

### Smaller complementary improvements (all reuse the journal, the registry or the 5.1 drag and drop)
- **Event triggers for Shortcuts (C2):** they read journal events such as "file saved into folder".
- **Lineage, with "Where did this come from?" (O6) and automatic citations:** the first step of the Study Desk.
- **Live Text / OCR (C6):** for pasted screenshots and Photos, lazy-loaded.
- **Spotlight actions with fields and quick keys (C1).**
- **Snap groups (C9).**
- **Quick Insert, Alt+I (C14).**
- **Since-you-left recap (C21) and the weekly PatOS Recap (O12):** both read the journal.
- **Password security status (C22).**
- **Explain Mode (O13).**

### Saved for later releases
- **5.3 "Together":** Playing Now and Game Night (O17), Messages video and screen sharing (I1), real co-editing (I2), Party Mode with gamepad support (O8), Listen Together (I11), Focus Together (O10), Game Overlay (C17), Class Space (C20), Pill Relay (C12), Insert from phone (C23).
- **5.4+:**
  - the full Study Desk and school planner (O7, I4, I3);
  - Live Parts (O5);
  - Co-Desk (O3, after I2);
  - Shared Pointer (C11);
  - Click-anything with Semantic Clipboard (C4, O14);
  - voice control (C18), Accessibility 2 (I9), captions (C7);
  - Finder Pro (I6), Ink (I7), Notebooks (I8);
  - Stage mode (C8), custom zones (C10);
  - Timeline Recall (C5);
  - web watches (C15), tab groups (C16).
- **Future:** Pat Makes It (O9, after the permission model), Canvas Desktop (O15), self-hosted PatOS Data (O16).

### Rejected or postponed, with reasons
- **Screenshot-based Recall:** privacy and storage cost. Timeline Recall does the job with structured records.
- **iPhone Mirroring, Phone Hub, Universal Control of the host, Sidecar:** need native access a browser doesn't have. Only the PatOS-to-PatOS versions are possible.
- **Live captions of any host or tab audio:** browsers can't capture system audio. Only PatOS's own calls and media.
- **Passkeys and hardware-backed security, BitLocker/FileVault equivalents:** not possible from a web page; never claim equivalence.
- **Running a large language model in the browser (WebGPU):** too slow and too heavy for Chromebooks today. Keep Pat Intelligence on the Mac.
- **Image generation and vision AI:** Pat is a text-only 8B model, there's no training, and generation costs would load the Mac. Postpone.
- **Parental controls (like "Ask to Browse"):** a sensitive policy area. Needs a separate design with the owner before any work.
- **Icon redesign:** cancelled by your decision, not to return.
- **Literal VM sandboxing (Windows Sandbox):** replaced by Branches.

### Risks for 5.2 as a whole
- **Migration (I10):** must be reversible, backed up before it runs, and tested on copies of real data.
- **Storage growth from the journal:** coarser retention for older history, a quota shown in Settings › Storage, and per-app opt-out.
- **Capacity of the Pat model on the Mac:** queue requests, cap lengths, and degrade gracefully when the Mac is away.
- **CSS and start-up budgets:** Rewind, OCR and the AI panels all load on demand.
- **Mobile:** Rewind and Show Me work on phones; Branches only shows the difference there.

## Sources (official first)

**Apple**
- [What's new in macOS 27 Golden Gate updates](https://support.apple.com/en-us/127257)
- [macOS 27 overview](https://www.apple.com/os/macos/)
- [What's new in macOS 27 (Mac User Guide)](https://support.apple.com/guide/mac-help/whats-new-in-macos-27-apd07d671600/mac)
- [macOS Tahoe 26 updates](https://support.apple.com/en-us/122868)
- [macOS Tahoe newsroom](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/)
- [Spotlight keyboard shortcuts](https://support.apple.com/guide/mac-help/spotlight-keyboard-shortcuts-mh26783/mac)
- [Clipboard history in Spotlight](https://support.apple.com/guide/mac-help/search-your-clipboard-history-mchl40d5b86b/mac)
- [What's new in Shortcuts 26](https://support.apple.com/en-us/125148)
- [Apple Intelligence in Shortcuts ("Use Model")](https://support.apple.com/en-afri/guide/mac-help/mchl91750563/mac)
- [Stage Manager](https://support.apple.com/guide/mac-help/use-stage-manager-mchl534ba392/mac)
- [Universal Control](https://support.apple.com/en-us/102459)
- [Live Text in Preview](https://support.apple.com/guide/preview/interact-with-text-in-a-photo-prvw625a5b2c/mac)
- [Live Captions](https://support.apple.com/guide/mac-help/get-captions-of-spoken-and-computer-audio-mchldd11f4fd/mac)
- [iPhone Mirroring](https://support.apple.com/en-us/120421)
- [Continuity requirements](https://support.apple.com/en-us/108046)

**Microsoft**
- [Copilot+ PC feature availability](https://support.microsoft.com/en-gb/topic/copilot-pc-feature-availability-d3b23f25-4791-4d88-8bfe-7487cee17c22)
- [Windows AI experiences, July 2025](https://blogs.windows.com/windowsexperience/2025/07/22/windows-11-is-the-home-for-ai-on-the-pc-with-even-more-experiences-available-today/)
- [Recall and Click to Do preview](https://blogs.windows.com/windows-insider/2024/11/22/previewing-recall-with-click-to-do-on-copilot-pcs-with-windows-insiders-in-the-dev-channel/)
- [Snap your windows](https://support.microsoft.com/en-us/windows/experience/snap-your-windows)
- [Focus](https://support.microsoft.com/en-us/windows/experience/focus-stay-on-task-without-distractions-in-windows)
- [Windows Sandbox](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/)
- [PowerToys](https://learn.microsoft.com/en-us/windows/powertoys/)
- [PowerToys Workspaces](https://learn.microsoft.com/en-us/windows/powertoys/workspaces)
- [FancyZones](https://learn.microsoft.com/en-us/windows/powertoys/fancyzones)
- [Live Captions translation](https://blogs.windows.com/windows-insider/2024/12/18/releasing-real-time-translation-in-live-captions-to-more-copilot-pcs-in-the-dev-channel/)
- [2026 accessibility recap (Voice Access)](https://blogs.windows.com/windowsexperience/2026/12/03/2026-a-year-in-recap-windows-accessibility/)
- [What's new in 25H2](https://learn.microsoft.com/en-us/windows/whats-new/whats-new-windows-11-version-25h2)
- Agent Workspace and Copilot Actions are previews, described mostly by third-party sources such as [WindowsForum](https://windowsforum.com/news/windows-11-agent-workspace-and-copilot-actions-preview-explained.397580/). Treat them as unconfirmed.

**Google**
- [Help me read](https://support.google.com/chromebook/answer/16352596?hl=en)
- [Help me read and Help me write](https://support.google.com/chromebook/answer/14966353?hl=en)
- [Text capture (Chromebook Plus)](https://support.google.com/chromebook/answer/16355371?hl=en)
- [Focus mode](https://support.google.com/chromebook/answer/15642977?hl=en)
- [Desks and saved desks](https://support.google.com/chromebook/answer/9594869?hl=en)
- [Phone Hub](https://support.google.com/chromebook/answer/10480029?hl=en)
- [Quick Share](https://support.google.com/chromebook/answer/10751738?hl=en)
- [Quick Insert and Chromebook Plus AI, Oct 2024](https://blog.google/products-and-platforms/devices/chromebooks/google-chromebook-update-october-2024/)
- [ChromeOS class tools, BETT 2026](https://blog.google/products-and-platforms/products/education/chromeos-chromebooks-bett-2026/)
- [ChromeOS 156: Talk to type, video Q&A](https://chromeunboxed.com/chromeos-156-is-rolling-out-with-rambler-like-voice-typing-and-video-summaries/) (third-party)

**Checks on whether the original ideas are new**
- [DejaView, SOSP 2007](https://www.cs.columbia.edu/~nieh/pubs/sosp2007_dejaview.pdf)
- [Rewind AI](https://9to5mac.com/2022/11/02/rewind-ai-records-everything-you-do-mac/)
- [CoScreen](https://coscreen.co/getting-started)
- [SharedX](https://en.wikipedia.com/wiki/SharedX)
- [Novastart infinite canvas](https://www.marketscale.com/industries/software-and-technology/novastart-just-made-the-desktop-infinite)
- [Claude-generated desktop apps](https://siliconangle.com/anthropic-is-trying-to-kill-traditional-desktop-apps-with-claude-generated-desktop-apps)
- [Wandesk](https://www.producthunt.com/products/wandesk-ai?launch=wandesk)
- AirConsole, Jackbox, Grammarly Authorship, Focusmate, Scribe and Tango are cited from general knowledge, not verified in this session.
