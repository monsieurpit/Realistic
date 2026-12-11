# PatOS 5.1 roadmap (draft)

Name: to be decided (5.0 was "Daylight"). Every phase follows the rules in [PATOS-FOR-AI.md](PATOS-FOR-AI.md) §4: not vibe
coded, screenshots in Light, Dark, phone and French at 130 %, budgets, tests one file at a time, rules pasted by Patrick.

## What already exists (5.1 builds on it)
- **Universal Actions** (`js/services.js`, `js/actions-builtin.js`): what each app can do with content. Becomes the one registry
  behind Quick Actions, App Intents and Share Extensions.
- **Window restoring** (`js/session.js`): windows come back after a reload (app, file, place, size).
- **Drag and drop:** about 19 apps each handle drops their own way.
- **Icons:** every app icon and about 118 interface symbols are drawn in code in `js/icons.js`.
- Not yet: Undo History, App Exposé.

## Phase 0: Finish 5.0
- Auto-install: the new service worker must take over open tabs; test "install now" on a real open copy.
- The 12 browser tests that failed at release, one by one.
- Fold glass.css's 4.2–4.6 layers into one 5.0 section (the CSS budget is full; 5.1's new UI needs the room).
- Firestore rules for stickers and voice waveforms pasted in.

## Phase 1: A new icon family
**1a. The style spec, approved before anything is redrawn**
- App icons: the macOS look. A rounded-square tile on the macOS grid (the same corner shape, margins and optical size
  for every icon), real depth (a soft lit surface, a contact shadow, light from the top), rich but controlled materials
  (glass, metal, paper, fabric where they fit the app), one detailed object per icon rather than a flat glyph.
- PatOS's own drawings: inspired by how macOS icons are made, never copies of Apple's icons (no Finder face, no Safari
  compass, no Apple trademarks). Each app gets an original object that says what it does.
- Interface symbols: SF Symbols-like. One stroke weight per size, a shared 24 px grid, the same corner and end shapes,
  optically centred, drawn for Light and Dark.
- A contact sheet of every icon at 16, 32, 64 and 128 px, Light and Dark, reviewed by Patrick.

**1b. Interface symbols (about 118):** used everywhere (toolbars, sidebars, menus, Control Center, Settings, window
controls), so first.

**1c. App icons, completely redesigned, in batches of about 15**, each batch reviewed on its contact sheet:
1. Core: Piles (Finder), Settings, Messages, Notes, Calendar, Photos, Music, Mail-like and browser apps, App Store, Launchpad.
2. Productivity: Docs, Sheets, Slides, Forms, PDF, Reminders, Contacts, Clock, Calculator, Weather, Maps.
3. Making things: PitStudio, PatCode, Terminal, Paint, Freeform, Deskstudio, Shortcuts, Developer.
4. Media and learning: Videos, Voice Memos, Piano, Radio, Books, Dictionary, Translate, Flashcards, News.
5. Games and the rest: Orb Runner, Games, Chess, Solitaire, Sudoku, Snake, Tic-Tac-Toe, LIFE, Circuit, Tips, and the
   remaining system apps.

**Rollout:** the same icons in the Dock, Launchpad, Piles, the App Store, desktop shortcuts, Spotlight, the app switcher,
notifications and the phone's home screen.

**Done when:** every icon passes its contact sheet, none is unrecognizable at 16 px, and no two icons look like each other.

## Phase 2: One actions foundation
Universal Actions upgraded into one registry: each action declares what it accepts (text, image, file types), what it
returns, and whether it needs permission. Clear errors when an app or action is unavailable. Apps register their own.

## Phase 3: Quick Actions and Share Extensions (on Phase 2)
- **Quick Actions:** right-click (or long press) on files, apps and content shows the registered actions: Rename, Preview,
  Convert, Resize, Translate, Search, Share. They respect file permissions.
- **Share:** the Share menu lists only the apps that can take what is shared. Small steps (to Notes, to Messages) run without
  opening the whole app. Shortcuts and Spotlight can use the same actions (App Intents).

## Phase 4: Universal drag and drop
One shared payload format; previews, highlighted drop targets and a clear "can't drop here"; dropping a file on a Dock icon
opens it with that app; images and files into editors, Messages and documents; touch: long press, then drag. The 19 existing
drop handlers move to it.

## Phase 5: App Exposé and richer restoring
- **App Exposé:** every window of one app, from the Dock (right-click), a keyboard shortcut or a gesture. Click to bring one
  forward, × to close it.
- **Restoring:** apps choose what comes back (document, scroll position, drafts, tabs). Missing files and old saved state are
  handled; Settings can turn it off and clear saved sessions.

## Phase 6: Undo History
File operations first (move, rename, Trash, copy), plus operations apps register. Each entry shows its app and whether it can
be undone; it refuses when the item changed since (never overwrites newer work). Undo inside each app keeps working.

## Open questions
1. The version's name.
2. Undo: file operations only in 5.1?
