# PatOS

A desktop operating system that runs in a web browser. It is built for a school Chromebook, and also runs on Windows, Mac,
Linux, iPhone and Android. On a phone it turns into a phone OS.

![PatOS](assets/icon.svg)

- **Released version:** 5.0.1 Stable (frozen in `releases/5.0.1`, based on 5.0.0): the existing welcome tour now appears reliably after sign-up and remembers completion per account. The 5.0.0 release features remain unchanged: clearer Liquid Glass, a livelier PatOS Pill, a redesigned, calmer LIFE, a better Messages (drafts, forwarding, any reaction, shared media, wallpapers, archive, link previews, @mentions, search in every chat, Orb Runner challenges), and an Orb Runner with sliding, close calls, a revive, missions, a Daily Run, music and trails, plus Focus modes, Night Shift, a Notification Center with stacks and quick replies, a Spotlight that searches your messages and has filters, a new lock screen with clock styles, widgets, now playing and notifications, desktops with hot corners, an emoji picker for every text field, a smoother desktop, redesigned Shortcuts, Voice Memos, Translate, Dictionary, Preview, Videos, Piano, Stickies and Tic-Tac-Toe, a real Maps app, Gallery inside Photos, a Playground in PatCode, a Léo in Circuit who learns again and races properly, a 5.0 welcome with a New in 5.0 tour in Tips, better phone layouts for Dictionary, the Developer Center, Data, World, Games and Sudoku, and a Code with Pat that never breaks a working file, can Continue where it stopped, designs in the PatOS look, can plan first and use PatOS like you do, and a pit command in the Terminal, a Tips app that covers all of PatOS, updates that install by themselves two days after release, and going back to any finished version from 1.7.0, group chats where whoever made the group or PatOS adds and removes people, Pat Intelligence on by default, out of beta and with no daily limit (12 messages a minute, the rest wait in line), less text to read everywhere, a welcome tour for new accounts and 5.0, a new starting Dock, Daylight (a new dark 3D starting wallpaper), a Launchpad that shows every app, an animated Daylight you can turn on, and in Messages selfies and PatOS Photos, stickers, and voice messages with their waveform and speed.
- **In beta:** PatOS 5.1 "Unity" (beta 11): restores the previous app artwork, includes the sign-up Welcome Tour and 1,000-member Messages groups, and gives body-only official announcements a larger, polished system notification. Plan: [docs/ROADMAP-5.1.md](docs/ROADMAP-5.1.md).
- **Languages:** English and French, everywhere.
- **AI only if you ask for it:** Pat, search and the "smart" features are written rules you can read. **Pat Intelligence** (4.2, beta, off unless you request it) adds a language model that runs on PatOS's own computer, not at an AI company. See [docs/PAT-INTELLIGENCE.md](docs/PAT-INTELLIGENCE.md).

---

## Contents

1. [Using PatOS](#using-patos)
2. [The first start](#the-first-start)
3. [The desktop](#the-desktop)
4. [Your environment: widgets, Studio, Profiles, World](#your-environment)
5. [Liquid Glass and the look](#liquid-glass-and-the-look)
6. [On a phone](#on-a-phone)
7. [Every app](#every-app)
8. [Games](#games)
9. [Messages](#messages)
10. [Pat, PatOS Intelligence, Shortcuts and Hey Pat](#pat-patos-intelligence-shortcuts-and-hey-pat)
11. [Finding things and getting things done](#finding-things-and-getting-things-done)
12. [Files and documents](#files-and-documents)
13. [Accounts, Sync, Backups](#accounts-sync-backups)
14. [Working with other people](#working-with-other-people)
15. [Notifications](#notifications)
16. [The web: Patoogle and the proxy](#the-web-patoogle-and-the-proxy)
17. [Making apps and widgets](#making-apps-and-widgets)
18. [Settings](#settings)
19. [Keyboard shortcuts](#keyboard-shortcuts)
20. [Accessibility](#accessibility)
21. [Under the hood: processes, firmware, updates](#under-the-hood)
22. [Security and privacy](#security-and-privacy)
23. [Speed on slow computers](#speed-on-slow-computers)
24. [Running and deploying](#running-and-deploying)
25. [Server API](#server-api)
26. [Tests](#tests)
27. [Project layout](#project-layout)
28. [More documentation](#more-documentation)

---

## Using PatOS

There are three ways to use it:

- **The website:** open the PatOS address in Chrome, Edge, Safari or Firefox. In Chrome, ⋮ › Install makes it an app with its
  own window and shelf icon (Settings › Install & Start Up). Once installed, the Chromebook's Files app can open documents
  with PatOS.
- **One file, no server:** `dist/PatOS.html` holds everything, three.js included, and works offline. Apps that need the
  server (YouTube, News, Books, accounts) ask you to use the website.
- **On a phone:** open the website, then Share › Add to Home Screen (iPhone), or Install (Android). It runs full screen like a
  real app. On iPhone this is also what allows notifications.
- **The PatOS app for Mac (macOS 14+) and iPhone (iOS 17+):** a native window around the website. Links to other sites open
  in Safari or Patoogle without leaving PatOS, and the install offers are hidden. See [docs/NATIVE-APP.md](docs/NATIVE-APP.md).

PatOS keeps working offline. Docs, Sheets, Slides, Notes, Code Studio (Python too), files, PDFs, books you opened, saved news
and weather all work without internet. Changes wait on the device and go out when the connection is back.

---

## The first start

1. **Terms and Privacy Policy** (`js/legal.js`, English and French). You read them to the end and accept them once per
   version, on each device. The acceptance is kept in three places on the device, so it isn't asked again by mistake.
2. **Welcome**: "welcome", then "bienvenue", drawn by hand in light inside the glass card, in PatOS's own single-stroke
   letters (`js/welcome.js`). Then **language**. Choosing English or French switches the whole system at once, with no restart.
3. **Account (required):**
   - **Sign in:** your files, app data and General settings (name, language, clock) come down; then this device's look and
     wallpaper.
   - **Create one:** a username and a password. There is no email and no password reset.
4. **Name, look (light or dark, accent), wallpaper**, done.

Already have a backup? The first screen offers *I already have a backup*.

---

## The desktop

### Menu bar
- **Left:** the PatOS menu (About, Settings, App Store, Force Quit, Sleep, Restart, Shut Down, Lock), then the open app's
  name and its menus (File, Edit, View, Window, Help).
- **Right:**
  - **Status:** battery (the Chromebook's real level), Wi-Fi.
  - **Profile switcher:** pick which profile to be in (see [Profiles](#profiles)).
  - **Pat:** the speech bubble.
  - **Spotlight.**
  - **Command Center** and **Control Center.**
  - **The clock:** it opens Notification Center.
- **Adapts to the wallpaper:** the menu bar's words turn dark or white depending on the wallpaper under them.

### The PatOS Pill
A dark glass capsule at the top of the screen that shows what is happening right now and changes shape with it (`js/pill.js`).

**What it shows:**
- music (with what's next);
- timers and alarms (with Stop and Snooze);
- copies, downloads and backups with real progress;
- Focus sessions, the next event and reminder, running Shortcuts and Sync;
- the microphone or camera in use (with Turn off);
- the battery and network;
- the weather (with alerts from the forecast);
- Music favourites and up next, and copy speed.

**How it changes:**
- **Expanding:** point at it or press Alt+A for the **Activity Overview**, with every activity and its controls.
- **Flashes:** volume, brightness, Do Not Disturb, charging, and messages.

**For developers:** apps and Shortcuts can add their own activities (`PatOS.pill.create`).

### Dock
- **Basics:** magnification, a running-app dot, right-click menus (Open, Keep in Dock, Quit, Show in Piles), auto-hide, and
  Trash.
- **Rearranging:** press and hold an icon, then drag it. Drag it up and away to remove it.
- **Badges:** a red number on an icon. Messages shows unread chats, and apps can set their own (`PatOS.dock.badge`).
- **Hops:**
  - An app that is opening hops while it loads.
  - An app that isn't in front hops once when it sends a notification (urgent ones, three times).
- **Size and hiding:** Settings › Home Screen & Dock, and per profile.

### Windows
- **Basics:** drag, resize from any edge, minimize, zoom (maximize), full screen, close. Windows remember where they were.
- **Opening:** windows grow out of their Dock icon however you open them (a Dock click, Spotlight, a file, Pat).
- **Minimizing (the genie):** the window's bottom pinches toward its Dock icon, then the whole window pours into it. Restoring
  plays it backwards.
- **Magnetic edges:** a window you move clicks to the screen's edges and to the windows around it, with thin guides. Hold
  Shift to place it freely.
- **Snapping:**
  - **Snap layouts:** drag a window to the top of the screen to pick halves, thirds, two thirds or quarters.
  - **Throw:** flick a window toward the left or right edge and it fills that half.
- **Tabs:** drop a window on the title bar of another window of the same app, or Window › Merge All Windows. Drag a tab down
  to make it a window again.
- **Keyboard tiling:**

  | Keys | What it does |
  | --- | --- |
  | Ctrl+Alt+← → ↑ ↓ | Halves; press again for thirds and two thirds |
  | Ctrl+Alt+U, I, J, K | Quarters |
  | Ctrl+Alt+Enter | Fill the screen |
  | Ctrl+Alt+C | Center the window |
  | Ctrl+Alt+T | Tile every window |

- **They come back:** windows reopen after a reload or a crash, where they were (`js/session.js`).

### Launchpad, Spotlight, Mission Control, app switcher
- **Launchpad** (Alt+L or F4): every app in pages and folders, with a search. Apps arrive in a wave.
- **Spotlight** (Ctrl+Space or Alt+Space): finds all of these, with a preview panel:
  - apps, settings and quick actions;
  - files, and the words *inside* files, notes, reminders, events, contacts and captures;
  - passwords (by site name) and websites;
  - math, unit conversions ("5 km to mi") and quick timers ("timer 10");
  - Pat's commands, and Handoff cards from your other device.
- **Mission Control** (Alt+↑ or F3): every window side by side.
- **App switcher:** hold Alt and press `.

### Control Center and Command Center
- **Control Center:** quick settings. Brightness, volume, dark mode, Focus and Do Not Disturb, full screen, screen recording,
  Wi-Fi.
- **Command Center** (Alt+K): "what is going on, did it work, what needs me".
  - Things that need attention, and the activities running now.
  - The state of Sync, backups, storage and your account.
  - Recent notifications, and a search for commands and places.

### Desktop
- **Icons:** desktop icons, drag-select, right-click menus, and dragging files onto folders or the Trash.
- **Widgets:** see [your environment](#your-environment).
- **Wallpapers:**
  - **Live three.js 3D wallpapers** (Nebula, Dot Waves, Crystals, Warp) that react to your mouse.
  - **Picture wallpapers**, or your own photo.
- **Lock screen and boot:** the lock screen has an optional password. There's also a boot screen with a particle intro, and
  Sleep, Restart and Shut Down.
- **Motion (Flow):** after you log in, the wallpaper settles, the menu bar drops in and the Dock rises. Switching between light
  and dark is a circle that grows from where you clicked. Reduce Motion turns all of this off.
- **Sounds:** one family of interface sounds made live, with no audio files, all in one musical key (`js/sounds.js`). Settings
  › Sound has the theme, the volume and a "Try them" button.

---

## Your environment

### Widgets
The desktop is a dashboard (`js/widgets.js`).

- **Built-in widgets (13):** Clock, Calendar, Up Next, Reminders, Music, System, Weather, Notes, Countdown, Apps, Photo,
  Collection, Smart Stack.
- **Edit mode:**
  - Add, move and resize widgets, in 3 sizes.
  - Change each widget's options.
  - Stack several in a Smart Stack.
- **Kinds of widgets:**
  - **Studio widgets:** made from blocks in PatOS Studio, with no code.
  - **Third-party widgets:** run in a sandboxed frame and only get what they're allowed.
- **Speed:** every widget is its own process, so a slow one can't freeze the desktop.

### PatOS Studio
A visual editor for your whole desktop (the `deskstudio` app). It covers the wallpaper, look, Dock, widgets, panels, extra
menus and your own keyboard shortcuts.

- **Editing:** drag things on a live stage, snapped to 8 pixels, or use the arrow keys.
- **Preview** shows it on the real desktop, and **Revert** puts it back.
- **Saving:** each save keeps the earlier version, and you can export or import a `.patdesk` file.
- **Widget maker:** blocks become a widget.

### Profiles
Separate environments like School, Personal, Gaming or Development (`js/profiles.js`).

- **Each profile has its own:**
  - look (wallpaper, theme, accent, glass);
  - Dock, widgets and panels;
  - notification rules;
  - open windows, which are kept hidden while you're in another profile.
- **Shared by every profile:** files, notes, calendar, messages, photos, music, apps, passwords and your account.
- **Switching:** from the menu bar.
- **Not a lock:** anyone using this PatOS can switch. It's about what you see, not who you are.

### World
Infinite boards for a project (the `world` app).

- **What goes on a board:**
  - stickies, files, links, notes, widgets and apps;
  - collections;
  - real windows pinned to the board;
  - zones that move files into a folder (only after you say yes).
- **Speed:** it only draws what's on screen.

### Data
How your things connect (the `data` app).

- **What it shows:** related files, notes, events and reminders, each link with a reason, plus a graph and history.
- **Collections** keep themselves up to date.
- **Privacy:** you can exclude folders and kinds of things.

### Gallery
Visual collections (the `gallery` app).

- **Layouts:** 5 of them, plus a present mode.
- **Following:** a collection can follow a folder or a Data collection.
- **Sharing** never includes file paths.

---

## Liquid Glass and the look

One glass material for the whole system, in three tiers:

| Tier | Where |
| --- | --- |
| Clear | Dock and widgets |
| Regular | Tiles and notifications |
| Elevated | Menus, Spotlight and dialogs |

- **How it looks:**
  - It is truly see-through: the wallpaper and windows show through, blurred and saturated.
  - A light rim, and a highlight that follows the pointer.
- **The lens:** in Chrome, Edge and on Chromebooks, the edges bend what's behind them like a real lens. This 3D bend is kept on
  widgets too.
- **Inside windows:** contents stay solid and only title bars are glass, so text is easy to read and windows are cheaper to
  draw.
- **Settings › Appearance:**
  - Liquid Glass on or off.
  - Transparent or Tinted.
  - Lens edges.
  - Reduce transparency. The device's own reduce-transparency and reduce-motion preferences are followed too.
- **More:** [docs/LIQUID-GLASS.md](docs/LIQUID-GLASS.md).

**The rest of the look:**
- light and dark themes, and accent colors;
- one design system for every app: sidebars, lists, empty pages, sheets and segmented controls (`js/ui.js`, `css/ui.css`,
  [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md));
- hand-drawn glass app icons (`js/icons.js`).

**Languages:**
- PatOS uses French when your device is in French, English otherwise. Change it in Settings › General › Language, or during
  setup.
- The switch happens live, with no restart.
- Pat understands its commands in both languages.

---

## On a phone

On an iPhone, iPad or Android phone, PatOS uses a phone layout automatically. You can also pick it in Settings › General ›
Device style.

- **Lock and home screen:**
  - The lock screen opens with a swipe up.
  - The home screen has pages with widgets and a 4-app dock.
  - Touch and hold an icon for quick actions.
- **Apps:** apps open full screen, zooming out of their icon, with list-to-detail screens and the Back button.
- **Gestures:**
  - Swipe up from the bottom bar to go home.
  - Swipe up and pause for the app switcher, then swipe a card up to close it.
  - Pull down from the top right for Control Center, from the top left for notifications.
  - Pull down on the home screen to search.
- **Status bar and Dynamic Island:**
  - On a real phone, PatOS uses the phone's own status bar and safe areas.
  - A Dynamic Island shows what's playing.
- **Notifications on iPhone** need PatOS added to the Home Screen (iOS 16.4 or later). Messages explains this when needed.

---

## Every app

66 apps. Apps load the first time they are opened (see [Speed](#speed-on-slow-computers)).

### Everyday
| App | What it does |
| --- | --- |
| **Piles** (files) | Icon and list views, sorting, path bar, multi-select, color tags, info panel, Quick Look (Space), keyboard navigation, Trash, import from your computer, real files and folders on the Chromebook, a queue for big copies and moves, version history for text files, duplicate finder (nothing is deleted without a yes), Send with PatDrop |
| **Patoogle** | Web browser with tabs, bookmarks, site icons and history. Sites open inside PatOS through the proxy (see [the web](#the-web-patoogle-and-the-proxy)). YouTube links open in the YouTube app |
| **Messages** | Chat with PatOS accounts (see [Messages](#messages)) |
| **Calendar** | Day, week, month and year views, repeating events, alerts, colors, notes, .ics import and export |
| **Notes** | Folders, pinned notes, #tags, checklists, drawings, pictures, tables, Recently Deleted, export to text or Write |
| **Reminders** | Lists with colors, due dates and times with alerts, priorities, flags, smart lists (Today, Scheduled, Flagged, All, Completed). Quick add in plain words: "Math test friday at 3pm !!" |
| **Contacts** | Phone numbers, emails, photos, favorites, birthdays, vCard import and export |
| **Clock** | World clocks, alarms, stopwatch, timer. Alarms ring on time even in the background |
| **Weather** | 10-day forecast, saved cities, 24-hour chart, air quality |
| **Maps** | Where you are, search for places, what's nearby, directions |
| **Calculator** | Basic and scientific |
| **Translate** | 20 languages, with read-aloud (needs internet) |
| **Dictionary** | Word definitions |
| **Passwords** | Encrypted password list (see [Security](#security-and-privacy)): strength check, generator, leak check, CSV import and export. Copy a login when you need it; PatOS never fills passwords on its own |

### Office
| App | What it does |
| --- | --- |
| **Write** (Docs) | Headings, fonts, colors, lists, tables, images, find and replace, voice typing, version history, print, .docx import and export |
| **Tables** (Sheets) | Real formulas (SUM, AVERAGE, IF, COUNTIF, SUMIF…), several sheets, sorting, charts, a fill handle, CSV and .xlsx |
| **Stage** (Slides) | Themes, layouts, text, images, shapes, animations, speaker notes, full-screen presenting with transitions, .pptx |
| **Surveys** (Forms) | Surveys and graded quizzes, answering, results |
| **Cloud** (Drive) | Every document, spreadsheet, presentation and form in one place |
| **Preview** | Reads PDFs and pictures; highlight, draw, add text and export the annotated PDF |
| **Scanner** | Photograph a page, straighten it, clean it up and save it as a PDF |
| **TextEdit** | Text and code, find and replace, Markdown preview; unsaved text is kept as a draft |
| **Freeform** | Endless whiteboard: drawing, sticky notes, text, shapes, pictures, several boards |

### Learning
| App | What it does |
| --- | --- |
| **Grapher** | Graphing calculator: functions, points, inequalities, polar curves, circles, sliders, roots, highs and lows, crossing points, tables of values, save as a picture |
| **Flashcards** | Spaced repetition: cards you know come back later, cards you miss come back today |
| **Focus** | Study timer (25/5/15) with your task, rain or noise sounds, a daily goal, streaks and a 7-day chart |
| **Journal** | One private page a day with your mood, a question, word count, streak and search |
| **Books** | 70,000 free classics from Project Gutenberg in a page-turning reader (text size, themes, remembers your page) |
| **News** | Live headlines from NPR, Al Jazeera, Engadget, Space.com, NASA, Radio-Canada and La Presse, with saved stories |

### Photos, video and sound
| App | What it does |
| --- | --- |
| **Photos** | Albums, favorites, search, slideshow, and an editor (filters, brightness, contrast, color, warmth, vignette, crop, rotate) |
| **Camera** | Photos, square photos, bursts and videos, with a timer, flash, grid, zoom and filters |
| **Gallery** | Visual collections (see [your environment](#gallery)) |
| **Music** | Your songs, playlists, a queue, album art, songs composed live, a visualizer, and the device's media keys (Chromebook keys, iPhone lock screen) |
| **Radio** | Thousands of live stations by country or genre, with favorites |
| **Videos** | Your own videos with speed control and Picture in Picture |
| **YouTube** | Home feed, search with suggestions, Shorts, channels, comments, related videos, autoplay, subscriptions, likes, Watch Later and history (no API key on the website) |
| **Voice Memos** | Record and play back |
| **Piano** | Play with the keyboard or the mouse |
| **Paint** | Brushes, shapes and text |
| **Screen Recorder** | Pictures and recordings of the screen, with the microphone, system sound and a camera bubble; saved to Videos |

### Making things
| App | What it does |
| --- | --- |
| **Code Studio** | HTML, CSS and JavaScript with live preview and a console, and real Python (Pyodide) |
| **PatCode** | Make your own PatOS apps, alone or with Pat Intelligence's **Code with Pat** (see [Making apps](#making-apps-and-widgets)) |
| **Terminal** | A shell (see below) |
| **3D Studio** | Build a 3D scene with shapes and materials (three.js) |
| **PatOS Studio** | Design your desktop (see [your environment](#patos-studio)) |
| **World**, **Data** | Boards and connections (see [your environment](#world)) |

### People
| App | What it does |
| --- | --- |
| **Shared Spaces** | Workspaces shared with other accounts (see [working with others](#working-with-other-people)) |
| **PatOS Live** | Real-time boards, live notes, tasks and voice inside a Shared Space |
| **PatOS Commons** | Communities: posts, events, showcases, challenges |
| **PatDrop** | Chat with a friend by code and drop files, links, clipboard text and apps |

### Games
**Games** (the hub), **Orb Runner**, **Slither**, **Chess**, **Sudoku**, **Solitaire** and **Tic-Tac-Toe**. See [Games](#games).

### System
| App | What it does |
| --- | --- |
| **Settings** | Everything (see [Settings](#settings)) |
| **App Store** | Every app, community apps, Develop (install a `.patapp`, make one from a form, send it for review), and **Phone & Web apps**: Snapchat, Instagram, TikTok, WhatsApp, Spotify, Discord, Roblox and 30 more (the real app on a phone, the website on a computer) |
| **Activity Monitor** | Every process: CPU, memory estimate, energy, timers and workers, Quit and Force Quit |
| **Timeline** | What you did, day by day (see [finding things](#finding-things-and-getting-things-done)) |
| **Capture** | The inbox for things saved with Alt+C |
| **Shortcuts** | Automations (see [Pat](#pat-patos-intelligence-shortcuts-and-hey-pat)) |
| **Tips** | Tips in 8 collections (what's new, the basics, windows, getting work done, making it yours, together, privacy, keys), each with a working "Try it", in English and French |
| **About PatOS** | Version and this device |

### Terminal
A real terminal emulator (xterm.js) running **patsh 2**, PatOS's own shell, which behaves like bash/zsh. The details are
in [docs/TERMINAL.md](docs/TERMINAL.md).

- **The shell:** quotes and escapes, globs (`*.txt`, `**`), `{a,b}` and `{1..9}`, `$VAR`, `${VAR:-x}`, `$(…)`, `$((…))`,
  pipes that stream (`yes | head` ends), `;` `&&` `||`, redirects (`>` `>>` `<` `2>` `2>&1` `&>`, here-documents),
  `if`/`for`/`while`/`until`/`case`, functions, scripts (`sh file.sh`, `./file.sh` with `#!`, `curl … | sh`), exit codes,
  `set -e`/`-x`, background jobs (`&`, `jobs`, `fg`, `wait`) and Ctrl+C.
- **Commands** (with their real flags; `man <command>` for each): files (`ls -lahRt`, `cp -r`, `mv`, `rm -rf`, `mkdir -p`,
  `find … -exec`, `du -sh`, `chmod`, `tree`, `stat`, `file`), text (`grep -rniEvc`, `sed`, `awk`, `cut`, `tr`, `sort -k`,
  `uniq -c`, `wc`, `head`/`tail -f`, `diff -u`, `jq`, `xargs`, `base64`, `sha256sum`, `md5sum`), system (`date +FMT`, `cal`,
  `ps`, `top`, `kill`, `env`, `uname -a`, `watch`, `time`), PatOS (`open`, `apps`, `theme`, `wallpaper`, `neofetch`,
  `sudo`, `reboot`), internet (`curl`, `wget`, `ping`) and programs (`python`, `node`, `sh`).
- **Files:** your PatOS files are your home, `/Users/<you>`; `/System` is PatOS's system folder; `/tmp` lives in memory.
  `rm` moves things to the Trash (`rm -P` deletes for good).
- **The window:** tabs (Alt+T) and split panes (Alt+D, Alt+Shift+D), themes (PatOS Dark and Light, Solarized, Dracula,
  Nord, Matrix), a Liquid Glass background, zsh-like editing with suggestions from history (→), Tab completion, Ctrl+R
  search, and colors that show whether a command exists.
- **Programs:** `python` runs real Python (Pyodide); `node` runs JavaScript in the browser (not Node.js: no `require`, no npm).
- **Linux:** `linux` gives the pane a real Linux (Alpine Linux 3.21 in v86, in the browser): bash, BusyBox and a real 6.12
  kernel; `exit` comes back to PatOS. For everyone, up to four tabs at once; its files stay on the device; signed in, it has the internet (`apk add`, `wget`, `curl`, through `linux-net.js`). AI models run on the device with `ollama run llama3.2:1b` or `llama-cli` (llama.cpp in WebAssembly, wllama). See [docs/TERMINAL.md](docs/TERMINAL.md#linux-linux).

**`sudo`:** it's the only way to touch `/System` (see [firmware](#firmware-pretend-but-real-feeling)).

---

## Games

### The Games app
- **Home:**
  - the **Daily Challenge**: the same 2048 for everyone each day, with its own leaderboard;
  - what's new;
  - all 12 games with your best score or wins.
- **Achievements:** 25 across every game, like "Reach world 8" or "Beat the computer at chess". Several unlocked at once show as
  one banner.
- **Leaderboards:**
  - Boards for 2048, Snake, Breakout, Orb Runner, Slither and the daily challenge.
  - Show your **friends** (the people you talk to in Messages) or **everyone**.
  - Scores only go up, and you can only post your own, under your own username. The security rules enforce this.
- **Arcade games inside it (all offline):** 2048, Snake, Minesweeper (3 levels), Breakout, Connect Four (3 levels) and Memory
  (4 × 4 and 6 × 6).
- **Game Center service:** every PatOS game reports its rounds (`js/gamecenter.js`). Details are in
  [docs/GAMES.md](docs/GAMES.md).

### Orb Runner
An original 3D endless runner (three.js).

- **Controls:** ← → or A / D switch lanes, Space or ↑ jumps, P or Esc pauses. On a touch screen: swipe, or tap a side.
- **8 worlds:** a new one every 1,500 points. Each has its own colors, sun, weather, scenery and obstacles. Later worlds add
  rolling balls and gem arcs to jump for.

  | # | World | Scenery and weather |
  | --- | --- | --- |
  | 1 | Neon Highway | lamp posts, stars |
  | 2 | Crystal Caverns | crystal spires, snow |
  | 3 | Ember Core | lava rocks, rising embers |
  | 4 | Emerald Ruins | broken columns, fireflies |
  | 5 | Deep Space | a ringed planet, stars rushing by |
  | 6 | Aurora Peaks | northern lights in the sky |
  | 7 | Golden Dunes | pyramids, blowing dust |
  | 8 | Prism | floating rainbow prisms |

- **Ball Shop:**
  - Gems are money: they're kept in your wallet between runs.
  - 11 balls, each drawn by hand in 2D for the shop and built in 3D on the road:
    - Neon (free).
    - Jewels: Ruby, Sapphire, Emerald, Amethyst.
    - Textured: Opal, Magma, Galaxy.
    - Royal Gold, studded with gems.
    - Diamond and Prism, with gems orbiting around them.
- **Power-ups:**
  - Magnet: gems fly to you.
  - Shield: one free hit.
  - Double: everything counts twice.
- **Saved between runs:** your best score, gems, owned balls and furthest world. On the low 3D quality setting, the weather is
  turned off.

### The other games
- **Slither:** grow your snake, with skins and a boost.
- **Chess:** full rules, against the computer (3 levels) or a friend, with undo.
- **Sudoku:** fresh puzzles with exactly one answer (easy, medium, hard), notes, hints, undo, timer and best times.
- **Solitaire:** Klondike. Drag or tap, draw 1 or 3, undo, auto-finish, stats.
- **Tic-Tac-Toe:** against the computer or a friend.

---

## Messages

Chat with people who have a PatOS account (`js/apps/messages.js`, `js/chat.js`).

### Starting a chat
- Search for a username.
- Your first message is a **request**: they get no notifications from you until they accept. If they decline, you can't
  message them, but they can change their mind later.

### The chat list
- Colored avatars and times ("11:44 PM", "Tue").
- Unread chats in bold.
- Sections: **Requests**, **Pinned**, **Messages** and **Declined**.
- The search finds your chats and new people.

### In a conversation
- **Bubbles:** messages from the same person are grouped, with the tail at the end of each group and a time break after a gap.
- **Status:** the header shows "typing…", and your last message says "Delivered", then "Seen".
- **Message actions:** point at a message for **React**, **Reply** and **More**. You can also right-click, or double-click
  for ❤️.
  - **Reactions:** ❤️ 👍 😂 😮 😢 🔥, one per person.
  - **Replies:** the quote shows in the bubble, and clicking it jumps to the original.
  - **Edit or unsend** your own message within 15 minutes. It then says "Edited" or "You unsent a message". Press ↑ in an
    empty field to edit your last message.
  - **Copy** a message.
- **Links** open in Patoogle.
- **Search inside a chat:** matches are highlighted, and ↑ / ↓ move between them.
- **Pin and mute a chat:** a muted chat gets no banner, no sound and no phone push.

### Sending
- A field that grows as you type. Enter sends, and Shift+Enter starts a new line.
- The **+** menu:
  - **Photo:** made smaller to fit.
  - **Voice message:** up to a minute, with a play button and a waveform.
  - **Game challenge:** a card with your best score that your friend answers by pressing **Play**.
- **Emoji**, and a microphone that turns into a send button when you type.

### Where messages live
- In the cloud database, the same on every device. Other accounts can't read them (the security rules), but they are **not end-to-end encrypted**: the owner of the Firebase project can read them in the Firebase console. See [docs/SECURITY.md](docs/SECURITY.md).
- **Offline:** what you send waits in an outbox on the device.
- **Notifications:** new messages notify you even when PatOS isn't in front, or is closed (see [Notifications](#notifications)).
- **The system account:** the PatOS account (see [docs/SYSTEM-ACCOUNT.md](docs/SYSTEM-ACCOUNT.md)) can message everyone,
  announce, verify and ban.

---

## Pat, PatOS Intelligence, Shortcuts and Hey Pat

### Pat Intelligence (4.2, beta)
Pat's own language model, for everything Pat's written commands can't answer: questions, explanations, homework help,
writing, code (PitCode too) and conversation, in **English and Québécois French**, in short answers, and it **never swears**.

- **Turning it on:** Settings › Pat Intelligence (with a Beta tag) › Request Pat Intelligence; approved by itself after 5
  seconds. Needs a PatOS account and the internet.
- **Tools, not guesses:** math is done by the PatOS **Calculator**, the weather by **Weather**, and timers, reminders, notes,
  apps and settings by PatOS's own **actions** (which still ask before anything big); Wikipedia for facts it's unsure of.
- **It knows PatOS and PitCode:** every app, setting, document and version note, and the whole PitCode language, plus about
  5,500 entries of general knowledge from Nexus AI and a 544-entry Québécois dictionary.
- **The model:** `pat-intelligence-v1`, made from Ministral 3 8B (Apache 2.0), not retrained, text only, running with
  llama.cpp on the owner's Mac. Loaded only when someone talks to Pat (or opens Pat, to answer sooner), unloaded after 60
  seconds, under 8 GB while answering.
- **Private by design:** off unless requested; only the conversation's last messages, your first name, the time and the
  language are sent; nothing is kept. Share Pat Conversations (off unless turned on) helps train and improve the model.
- **Clear commands still answer instantly and offline**, without the model.
- **Everything about it:** [docs/PAT-INTELLIGENCE.md](docs/PAT-INTELLIGENCE.md).

### Pat
The speech bubble in the top bar (on a phone, the Pat app). Type or say what you want. Without Pat Intelligence, Pat is
**not an AI**: it matches your words against written actions, and every action says what it did, or why it didn't.

**What Pat can do:**
- open, close and arrange apps;
- math and conversions;
- timers, alarms, reminders, events and notes ("remind me to study tomorrow at 5pm");
- settings (dark mode, volume, wallpaper);
- the time and date;
- jokes;
- facts (capitals, units, definitions) and live answers (weather, currencies);
- translation;
- places ("bring me to the nearest gym", "directions to the library");
- files ("the document I edited last Tuesday", "find duplicate files in Downloads");
- "everything related to biology", "make a collection about biology";
- "prepare my desktop for school tomorrow";
- "summarize my notifications";
- automations from words ("every weekday at 8 open calendar and notes", saved only after a yes).

**How it works:**
- **One registry:** Pat, Spotlight, Shortcuts and apps all use the same list of actions (`js/intelligence.js`), so each
  capability exists once.
- **What makes it feel smart:**
  - **Rules for meaning:** synonyms and slang, French and English, small typos.
  - **Memory of the conversation:** "and tomorrow?" carries on from your last question.
  - **Several steps in one sentence**, each checked and reported on its own.
  - **Phrases you teach it.**
- **Permissions:** Settings › Pat & Intelligence turns off whole kinds of actions (files, settings, calendar…).
- **More:** every action and its words are in [docs/INTELLIGENCE.md](docs/INTELLIGENCE.md).

### Shortcuts
Little automations: a list of steps that run one after the other and stop at the first mistake, with a log of what happened.

- **Steps:**
  - open or close an app;
  - ask Pat for a timer or reminder;
  - play music;
  - dark or light mode, volume;
  - show a notification or a message box;
  - say something out loud;
  - wait;
  - open a page or a file;
  - run another shortcut.
- **Starts:**
  - by hand;
  - **when you unlock PatOS**;
  - **every day at a time**, on the days you choose;
  - by saying **"Hey Pat, <its phrase>"**;
  - by typing its name to Pat.
- **Gallery:** starting points like Good morning, Study time, Bedtime and When I unlock.

### Hey Pat
Settings › Pat Voice. It's off until you turn it on.

- **Listening:** it then listens for "Hey Pat" (or "Salut Pat") while PatOS is open, and does what follows. The answer is
  shown, and spoken if you want.
- **One question:** the microphone in Pat's panel asks one question without the wake word.
- **Privacy:**
  - A microphone pill shows the whole time it listens.
  - It stops when the tab is hidden.
  - In Chrome, the sound is sent to Google's speech service to be turned into text.

---

## Finding things and getting things done

- **Search inside everything** (`js/fulltext.js`):
  - **What it indexes:** the words inside your files, notes, reminders, events, contacts and captures, kept up to date as you
    edit.
  - **Words in any order**, and the matching passage is shown.
  - **Used by** Spotlight, Piles and Pat.
- **Timeline** (`js/timeline.js`, the Timeline app):
  - **What it records:** the apps and files you open, the files you save, sites you visit and notes you write.
  - **Moments:** sets of open windows, put back in one click.
  - **Clipboard history:** Alt+V, with pins.
  - **Privacy:**
    - It stays on this device and is never synced.
    - There are no screenshots, and nothing from Passwords or password fields is recorded.
    - You can pause it, forget the last hour, a day or everything, or turn it off.
- **Capture:**
  - **Alt+C:** save anything now (text, a picture, files) and sort it later.
  - **Recognized:** links, emails, phone numbers, dates and files are recognized by plain rules, and the rule is shown.
  - **Sending on:** with Universal Actions.
- **Universal Actions:** a Share menu everywhere. Send a thing to Notes, Reminders, Calendar, Piles or PatDrop. Each action
  only calls what the app really supports.
- **Handoff:**
  - A card says "Continue from iPhone: Notes — Shopping list" on your other device, above the Dock and in Spotlight.
  - It only works when Sync is on, and only for the last 30 minutes.
  - Never from Passwords.
- **Live Activities:** copies, backups, downloads and Shared Spaces report real progress to the Pill and Command Center.

---

## Files and documents

- **Storage:** everything is stored in the browser's database (IndexedDB), which can hold gigabytes. It's loaded at start by
  `js/preload.js`. Old localStorage data moves over once.
- **Real files** on a Chromebook or computer (Chrome's File System Access, `js/device.js`):
  - **Opened files stay linked:** saving in PatOS saves the real file.
  - **Linked folders:** you can link a whole folder.
- **Formats:**
  - Word, Excel and PowerPoint, opened and saved by Write, Tables and Stage (`js/fmt-*.js`).
  - Zip compress and extract (`js/zip.js`, no libraries).
  - PDF with pdf.js and pdf-lib.
- **Python:** real Python (Pyodide) runs in a worker, so an endless loop can't freeze PatOS and Stop really stops it.
  `input()` works, and files in Documents are reachable.
- **Storage health:** if the file list is ever damaged, it's preserved, not erased, and First Aid checks it. Backups are
  checksummed and verified. See [docs/STORAGE.md](docs/STORAGE.md).

---

## Accounts, Sync, Backups

### Accounts
- **What you need:** a username and a password (no email). Accounts use Firebase Authentication.
- **What's saved:** like a phone's cloud, your files and what you make in your apps (notes, calendar, reminders, contacts,
  installed apps and their data, scores…), and the settings of Settings › General (name, language, clock). The Dock, the
  desktop, widgets, profiles, open windows, the wallpaper and look, Software Update, the keyboard and every other setting stay
  on each device. What an account made before 4.1 held of those is removed from it (see [docs/FIREBASE.md](docs/FIREBASE.md)).
  - It's **encrypted on the device with a key made from your password**, so the database holds nothing readable.
  - A copy stays on each device, so PatOS opens and works offline.
- **No password reset:** nobody can open your cloud copy without the password.
- **Big files:** files over about 9 MB stay on the device where they are.
- **Setting up the Firebase project:** [docs/FIREBASE.md](docs/FIREBASE.md).

### Sync without an account
Settings › Sync.

- **How:** turn it on, get a 28-character code, and type it on your other device.
- **What follows you:** the same as with an account: files, app data and Settings › General.
- **Encrypted:** each item is sealed with AES-GCM before it leaves. The server (`sync-server.js`) only stores scrambled bytes.
- **Conflicts:** the later change wins, per item. If most of your items vanish at once, Sync asks before deleting them
  elsewhere.
- **Moving:** *Make a New Code* starts a fresh account. *Server address* points an old copy at a new Railway address.

### Backups
Settings › Backup & Restore.

- **Snapshots:** a daily snapshot (the last 7), plus one before any restore. "Restore PatOS to how it was on Tuesday."
- **Export:** everything to one `.patos-backup` file, optionally locked with a password.
- **Auto-backup folder** (Chrome):
  - A backup file every day, on the real disk, which survives even if the website is deleted.
  - Big files are kept there too, in `PatOS-files/`, up to 1 GB.
- **Reinstalling:** a reinstall keeps a rescue copy and offers it back after setup.

---

## Working with other people

- **Shared Spaces:**
  - **What's in a space:** workspaces with files, comments and members shared with other accounts.
  - **Roles:** owner, admin, editor, commenter or viewer, checked by the server rules.
  - **Editing:** a file can be locked while someone edits it, and earlier versions are kept.
- **PatOS Live:** inside a Shared Space, in real time.
  - **What you share:** presence ("here now"), boards, live notes, tasks and voice calls.
  - **Clashes:** writes are revision-checked, so a clash keeps both versions.
  - **Voice** is peer-to-peer (WebRTC) with no relay, so two very strict networks may not connect.
- **PatOS Commons:** communities of PatOS people.
  - **What you can do:** posts, events (added to your Calendar), showcases (try someone's shared desktop, then put yours
    back), challenges, profiles, follows and likes.
  - **For You and Discover:** Home shows the best posts first and Discover the biggest communities, by written rules where
    followers count the most (`PatOS.commonsRank` in `js/apps/commons.js`); Latest is one tap away.
  - **PatOS itself:** the PatOS account is @PatOS with its badge, and owns **PatOS Official** (see
    [docs/SYSTEM-ACCOUNT.md](docs/SYSTEM-ACCOUNT.md)).
  - **Moderation:** reports, bans and blocks.
  - **Limits:** a 20-second posting limit, and reports stay private.
- **PatDrop:** no account needed.
  - **Joining:** one person makes a 28-character code and the other types it. Your own devices join by themselves through
    Sync.
  - **What you can send:** messages, files (up to about 7 MB), links, clipboard text and apps. An app is only installed if you
    press Install.
  - **Encrypted on the device:** the server (`link-server.js`) holds only scrambled bytes.

---

## Notifications

- **Notification Center:** the clock in the menu bar.
  - History grouped by app and searchable, kept 7 days by default.
  - The same notification twice is counted (×2) instead of piling up.
- **Banners:**
  - One banner per app at a time, showing the newest with a "+2" for the others.
  - Never more than three on screen; the oldest makes room and stays in Notification Center.
  - They glide into place.
  - Hovering keeps one open.
  - Urgent ones and ones with buttons are never merged.
- **Rules:** Settings › Notifications.
  - Per app: allow, banners and sounds.
  - Quiet hours, Do Not Disturb and Focus. Urgent ones still show.
  - Scheduled notifications arrive on time, even after a restart.
- **Device notifications:** the operating system's own notifications, on ChromeOS, Windows, macOS, Android, and iPhone or iPad
  with PatOS on the Home Screen.
  - **PatOS open but not in front:** the notification shows through the service worker.
  - **PatOS in the background or closed:** **Web Push** from the PatOS server (`push-server.js`). It's encrypted for each
    device and only sent to Google, Apple, Mozilla and Microsoft push services.
  - **Clicking one** opens the right place (a message opens its chat).
  - **Asking:** Messages asks once to turn them on. On iPhone in Safari, it explains the Home Screen step instead.
  - **More:** [docs/PUSH.md](docs/PUSH.md).
- **Alarms, timers and reminders** ring on time in the background, with Stop and Snooze buttons on the device's notification
  (`js/alarms.js`).

---

## The web: Patoogle and the proxy

- **Patoogle** shows sites inside PatOS through **the proxy** (`proxy-server.js`, [docs/PATOOGLE-PROXY.md](docs/PATOOGLE-PROXY.md)),
  which fetches public sites and rewrites them to show in a frame. It never visits private or local network addresses,
  re-checked after every redirect. Sites that need a sign-in open in their own window.
- **Cloud Chrome** (a real Chrome on the server) was removed in 4.3 to free the server's memory; `/api/cloud/status` now
  answers `available: false` for older versions.
- **Google:** Patoogle's start page has Classroom, Gmail, Docs, Drive and more. Google's own apps open in their own window, signed in as usual.

---

## Making apps and widgets

- **Apps:** an app is one `.patapp` file, a web page in a locked box (a sandboxed frame).
  - **How it talks to PatOS:** only through `patos.storage`, `patos.notify`, `patos.files` and a few more.
  - **Sensitive things:** camera, microphone, location, files, clipboard, notifications and internet must each be declared.
    They're shown before installing, asked again at first use, and visible and revocable in Settings › Privacy.
  - **Offline and Sync:** apps work offline and follow you with Sync. Permissions don't: each device asks for itself.
- **PatCode** (formerly PitCode Studio): makes apps in [PitCode](https://github.com/monsieurpit/PitCode) or in HTML and JavaScript. Its **✦ Pat** button lets Pat Intelligence write the app with you: it writes PitCode, checks it, runs the app and fixes what fails, and asks you before adding a permission.
  - Run, a console, project settings and Build.
  - Projects live in Documents › Studio.
- **Publishing:** App Store › Develop sends an app for review.
  - **Where submissions go:** they wait at `/apprequests`, protected by `APPS_ADMIN_PASSWORD`. The page only shows code as
    text.
  - **After review:** accepted apps are listed in App Store › Community.
- **Widgets:**
  - **Third-party widgets** are declared like apps.
  - **Studio widgets** are made from blocks, with no code.
- **The full guide:** [docs/APP-SDK.md](docs/APP-SDK.md). Example: [examples/hello.patapp](examples/hello.patapp).

---

## Settings

Panes:
- General (name, language, device style)
- Account and Continuity
- Software Update (Beta updates)
- Appearance (theme, accent, Liquid Glass)
- Wallpaper
- Desktop & Multitasking, Home Screen & Dock
- Profiles
- Displays & 3D (3D quality)
- Applications (per app: notifications, Launchpad)
- Notifications
- Sound
- Lock Screen
- Internet & Connectivity (Network)
- Install & Start Up
- Privacy & Security (Permissions, Privacy, Share Analytics with PatOS and Pat Conversations, Timeline, Handoff)
- Keyboard
- Storage
- Backup & Restore
- Sync
- Pat & Intelligence (Pat Intelligence, with its Beta tag; PatOS Intelligence; Pat Voice)
- Accessibility
- PatOS Intelligence
- Diagnostics
- This Device
- Legal & Regulatory

Settings has its own search, and Spotlight finds every setting too (`js/settings-catalog.js`).

---

## Keyboard shortcuts

Chromebooks reserve most Ctrl shortcuts, so PatOS uses **Alt**.

| Keys | What it does |
| --- | --- |
| Ctrl+Space or Alt+Space | Spotlight |
| Alt+L or F4 | Launchpad |
| Alt+↑ or F3 | Mission Control |
| Hold Alt, press ` | App switcher |
| Alt+K | Command Center |
| Alt+A | Activity Overview in the Pill |
| Alt+V | Clipboard history |
| Alt+C | Quick Capture |
| Alt+W / Alt+Q / Alt+M | Close the window / quit the app / minimize |
| Alt+← / Alt+→ | Tile the window left / right |
| Ctrl+Alt+← → ↑ ↓ | Halves, then thirds and two thirds |
| Ctrl+Alt+U, I, J, K | Quarters |
| Ctrl+Alt+Enter / Ctrl+Alt+C | Fill the screen / center |
| Ctrl+Alt+T | Tile every window |
| Alt+T / Alt+E / Alt+B / Alt+, | Terminal / Piles / Patoogle / Settings |
| Space (in Piles) | Quick Look |
| Hold R, Shift, V or Alt while PatOS starts | Recovery, Safe Mode, verbose boot, startup disk |

You can add your own shortcuts in PatOS Studio, per profile.

---

## Accessibility

- **Settings › Accessibility:**
  - text size, bold text, high contrast;
  - visible focus, bigger targets;
  - Reduce Motion, Reduce Transparency;
  - screen reader announcements.
- **Device preferences** for reduce-motion and reduce-transparency are followed.
- **Keyboard:** every app works with the keyboard.
- **Screen readers:** controls have labels for screen readers, and notifications are announced.
- **Checked automatically:** accessibility is tested with axe-core (`test/browser/a11y.test.js`).

---

## Under the hood

### Processes
Every app that runs is a process, with a PID (`js/process.js`).

- **What PatOS tracks for each one:**
  - everything it starts: timers, animation loops, listeners, workers, network requests, the microphone and camera, players;
  - its real CPU time, long freezes, a memory estimate and energy impact.
- **States:** Running, Background, Not responding, Ended.
- **Quit and Force Quit:** Quit closes its windows normally. **Force Quit** stops everything it started. System jobs (copies,
  backups) are never stopped by force-quitting the app that started them.
- **Where to see it:** Activity Monitor shows all of it.

### Firmware (pretend, but real-feeling)
All of this is pretend: nothing here touches the device (`js/firmware.js`, [docs/FIRMWARE.md](docs/FIRMWARE.md)).

- **/System** can't be changed except with `sudo` in the Terminal.
- **Deleting it** (`sudo rm -rf /System`):
  - PatOS freezes and restarts, then says it can't find its system.
  - It offers to reinstall, with a rescue copy of your files offered back after setup.
- **Startup keys:**
  - R: Recovery (restore a snapshot, reinstall, Disk Utility First Aid, a Terminal with `resetpassword` and `csrutil`).
  - Shift: Safe Mode.
  - V: verbose boot.
  - Alt: startup disk.
- **Kernel panic** with `sudo kill 1`, and real restart and shut-down sequences.

### Updates and versions
`updates.json` lists every version, newest first, with notes in English and French. `npm run build` turns it into
`js/version.js` and `js/release-notes.js`.

- **Finished versions:**
  - They're frozen in `releases/<version>` (`node scripts/freeze-release.js X.Y.Z`).
  - A device only moves to one when the person presses Update. Refreshing never changes your version.
  - Updating saves the new files on the device, checks each one, and switches at the next restart. If a new version doesn't
    start, PatOS goes back.
- **Betas:**
  - An entry with `"beta": N` is a beta, served from the main folder.
  - Only devices with **Settings › Software Update › Beta updates** on get it.
  - A beta is never published as finished without the owner's say. The PatOS account can release it from Settings
    (`admin-server.js`, needs `GITHUB_TOKEN`).
- **The service worker** (`sw.js`) is the same for every version. It keeps each version's files in their own cache.
- **More:** [docs/UPDATES.md](docs/UPDATES.md).

### Diagnostics
Settings › Diagnostics makes a report you read in full before copying or saving it: versions, what the browser can do,
problems PatOS wrote down, and file health (`js/diagnostics.js`).

### Share Analytics with PatOS
Settings › Privacy & Security › **Share Analytics with PatOS**, off unless you turn it on, on each device (`js/analytics.js`).
- **What it sends:** a report every 5 minutes while PatOS is in use (only when something new happened), designed not to be linked to you: errors, freezes, force quits, how often and how
  fast each app opens, load time, the PatOS and browser versions, the system family, and rough device facts in ranges.
  Error texts keep only allowed words (`js/analytics-scrub.js`, shared by the page and the server).
- **Share Pat Conversations** (a second switch, off unless turned on): what you said to Pat, Pat's answer, the action and
  the data it came from (the weather's temperature, say), as a separate report. Emails, links and long numbers are
  replaced; your other words are sent as written.
- **What it never sends:** no account, username, uid or device id, so nothing links a report to you or to another report.
  No files, messages, websites or location.
- **See What's Shared** shows today's reports exactly. Turning it off stops at once, deletes what was waiting, and offers
  to delete the reports already sent (each has a deletion key only this device holds).
- **The server** (`analytics-server.js`) keeps no IP address and no time (Railway's own logs may have addresses), checks
  every field against a fixed list, and deletes reports after 90 days. The summary needs a key from `ANALYTICS_KEYS`:
  `node scripts/analytics.js 7`.
- **More:** [docs/ANALYTICS.md](docs/ANALYTICS.md).

---

## Security and privacy

- **Firestore rules** (`firestore.rules`) enforce:
  - roles in Spaces and Communities;
  - next-revision writes for shared editing;
  - signed authorship;
  - field whitelists and size limits;
  - message requests;
  - edits and unsends of your own messages only, within 15 minutes;
  - what a message may carry (photo, voice, reply, game card), all checked;
  - leaderboard scores that only go up, under your own name;
  - the Commons rate limit, bans and blocks.

  [docs/FIREBASE.md](docs/FIREBASE.md) lists everything the database holds and what the rules allow.
- **Encryption on the device:** account data and Sync are encrypted before they leave. PatDrop and push payloads are
  end-to-end encrypted. **Messages are not**: other accounts can't read them, but the Firebase project owner can.
- **The full picture** (who can see what, trust boundaries, known limits) is in [docs/SECURITY.md](docs/SECURITY.md).
- **Passwords** are encrypted whenever the browser allows it.
  - **Without a master password:** the key belongs to this browser on this device.
  - **With one:** the list stays locked until you type it, and locks again with PatOS, when you close Passwords, or after 15
    idle minutes.
- **Safe display:** documents, notes, slides and pasted text are cleaned before they're shown, so a file can't run scripts
  inside PatOS.
- **Code you run** (Terminal JavaScript and Python) lives in a locked-down worker that can't open PatOS's database, caches or
  storage.
- **Apps and widgets** from others run in sandboxed frames with a content security policy, and only get what you allowed.
- **The server:**
  - It sends `nosniff` and `frame-ancestors 'self'`.
  - It only proxies public websites, and push only goes to real push services.
  - It never serves its own source, tests or `node_modules`.
  - Every request that changes something checks a Firebase sign-in or a secret token.
- **Settings › Legal & Regulatory:** Legal Notices, the Software License Agreement, the Warranty, the Terms of Use and Privacy
  Policy, Health & Safety, a notice for each service (Account & Sync, Messages, Notifications, Shared Spaces and Commons,
  Game Center, the web, the App Store, speech, location and lookups, Analytics), the open-source licenses word for word, and a
  Regulatory Information card. In English and French, loaded only when the page opens (`js/apps/legal-docs.js`, made by
  `python3 scripts/legal/gen.py` from `scripts/legal/`).
- **Terms and Privacy Policy** (`js/legal.js`): accepted once per version, on each device. They describe what PatOS really
  does with data, but they are not legal advice.
- **No third-party analytics and no tracking.** PatOS's own analytics are designed not to identify you, and are off unless
  you turn them on. **No AI model unless you request Pat Intelligence**, which runs on PatOS's own computer.

---

## Speed on slow computers

PatOS is tuned for a 4 GB Chromebook.

- **Apps load when opened.** `scripts/appmeta.js` (run by `node build.js`) reads each app file in a sandbox.
  - Apps that only register themselves are marked `type="patos/lazy"` in `index.html`.
  - Their name, icon and keywords go into `js/appmeta.js`, so Launchpad, the Dock and search know them from the start.
  - Their code is read the first time they're opened.
  - The files are read ahead from the offline copy, so opening is instant.
- **3D:** three.js only loads when something 3D is about to show. Every 3D animation waits for the graphics chip to finish a
  frame (`PatOS.makeRenderer().paced`), so a slow GPU gets fewer frames instead of lag.
- **Measured** with a processor slowed 6×: 79% less idle work and 122 → 34 graphics layers in 4.0.
- **Size budgets:** the start-up JavaScript and CSS have size budgets that fail the tests if they grow by accident
  (`test/unit/budget.test.js`).

---

## Running and deploying

### Locally
```bash
npm install
```
```bash
npm start
```
Then open http://localhost:3000. You can also open `index.html` directly, without the server features.

### Building
```bash
npm run build
```
This writes `js/version.js`, `js/appmeta.js`, `dist/PatOS.html` and `dist/artifact.html`. After changing
`vendor-src/firebase-entry.js`, rebuild the Firebase bundle:
```bash
npm run build:firebase
```

### On Railway (or Render)
- **Build command:** `npm install && npm run build`.
- **Start command:** `npm start`. `PORT` is set by the host.
- **Add a volume** to the service (any mount path, such as `/data`). PatOS finds it by itself (Railway's
  `RAILWAY_VOLUME_MOUNT_PATH`); `PATOS_DATA` overrides it. Sync accounts, PatDrop rooms, community apps, push keys and
  analytics reports live there. Without a volume they are wiped at every deploy.
- **Firebase:** publish `firestore.rules` in the Firebase console whenever it changes ([docs/FIREBASE.md](docs/FIREBASE.md)).

### Environment variables
| Variable | What it does |
| --- | --- |
| `PORT` | The port (set by the host) |
| `PATOS_DATA` | Where the server keeps data (default: the Railway volume, if one is attached, else `./data`) |
| `PATOS_ROOT` | Which copy to serve (tests) |
| `FIREBASE_PROJECT_ID` | The Firebase project (default `patos-92a43`) |
| `PATOS_SYSTEM_UID` | The PatOS system account's uid (otherwise read from the database) |
| `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCHES` | Releasing a beta from Settings (the PatOS account only) |
| `APPS_ADMIN_PASSWORD` | The `/apprequests` review page |
| `PUSH_VAPID_PUBLIC`, `PUSH_VAPID_PRIVATE` | A fixed Web Push key (otherwise one is made and kept in `PATOS_DATA/push`) |
| `PUSH_SUBJECT` | The contact sent to push services (default `https://<this server>`) |
| `SYNC_QUOTA_MB`, `SYNC_MAX_ACCOUNTS`, `SYNC_RATE` | Sync limits (300 MB, 200 accounts, 240 requests a minute) |
| `LINK_QUOTA_MB`, `LINK_MAX_ROOMS`, `LINK_RATE` | PatDrop limits (100 MB, 100 rooms, 240 requests a minute) |
| `PROXY_OFF`, `PROXY_RATE`, `PROXY_DAILY_MB`, `PROXY_TIMEOUT_MS` | The Patoogle proxy |
| `GOOGLE_CX` | A Google search engine id for Patoogle (optional) |
| `ANALYTICS_KEYS`, `ANALYTICS_KEY` | The secret keys (14 characters or more; several separated by commas, remove one to withdraw it) that read the Share Analytics summary ([docs/ANALYTICS.md](docs/ANALYTICS.md)) |
| `PAT_AGENT_KEY` | Pat Intelligence: the secret the owner's Mac uses to connect (24 characters or more; the same as `"key"` in `~/Documents/Projects/PatIntelligence.nosync/config.json`). Without it, Pat Intelligence is offline ([docs/PAT-INTELLIGENCE.md](docs/PAT-INTELLIGENCE.md)) |
| `LINUX_NET_OFF`, `LINUX_NET_USER_MB`, `LINUX_NET_DAILY_MB`, `LINUX_NET_PORTS` | Linux's internet relay (`linux-net.js`): `1` turns it off; MB per account per day (150) and for everyone (500); allowed ports (`80,443`). Never set `LINUX_NET_TEST_TOKEN` on a real server (tests only) |
| `ANALYTICS_KEEP_DAYS`, `ANALYTICS_RATE` | How long analytics reports are kept (90 days), and reports allowed per address per hour (120) |

Tests only: `FIREBASE_AUTH_EMULATOR_HOST`, `FIRESTORE_EMULATOR_HOST`, `PUSH_ALLOW_HOSTS` and `PROXY_TEST_HOSTS`. Never set
these on the real server.

---

## Server API

| Path | What it does |
| --- | --- |
| `/api/updates`, `/api/updates/beta`, `/api/updates/log` | Versions, the beta being built, the update log |
| `/_v/<version>/…` | The files of each version, with a fingerprinted list (`update-manager.js`) |
| `/api/sync/…` | Encrypted Sync (`sync-server.js`) |
| `/api/link/…` | PatDrop rooms (`link-server.js`) |
| `/api/apps/…`, `/apprequests` | Community apps and their review (`apps-server.js`) |
| `/api/admin/status`, `/api/admin/release` | Releasing a beta (the PatOS account only, `admin-server.js`) |
| `/api/push/key`, `/subscribe`, `/unsubscribe`, `/message` | Web Push for Messages (`push-server.js`) |
| `/api/pat/status`, `/api/pat/chat`, `/api/pat/warm`, `/api/pat/agent/next`, `/api/pat/agent/events` | Pat Intelligence: signed-in messages to the owner's Mac and the answers back (`pat-relay.js`) |
| `/api/analytics`, `/api/analytics/delete`, `/api/analytics/summary` | Share Analytics: daily reports in, deleting reports by their keys, the summary out with a key (`analytics-server.js`) |
| `/api/proxy`, `/api/frameable` | The Patoogle proxy, and whether a site can be shown in a frame |
| `/api/cloud/…` | Removed in 4.3 (Cloud Chrome): `status` answers `available: false`, the rest 410 |
| `/api/yt/…` | YouTube data (`yt.js`) |
| `/api/news`, `/api/news/feeds`, `/api/books/search`, `/api/books/text`, `/api/suggest` | News, Books and search suggestions (`services.js`) |
| `/api/config`, `/api/ping` | Small settings for the page, and a health check |
| `/pyodide/*` | Python for the browser |

---

## Tests

| Command | What it runs |
| --- | --- |
| `npm test` | Unit and browser tests |
| `npm run test:unit` | Server pieces, budgets, French completeness, the design system, Web Push encryption (checked against RFC 8291's own example) |
| `npm run test:browser` | Every app in Chromium through Playwright: English, French and iPhone; files and formats; offline start; crash recovery; timers; Spotlight; security; accessibility; Games; Orb Runner; the desktop |
| `npm run test:cloud` | Accounts, Sync, Messages (replies, voice, edits, the rules), Spaces, Live (a real two-person voice call), Commons, leaderboards, Web Push and onboarding, against the Firebase emulator with the real `firestore.rules`. Never against the real project |

- **Installing:** `npm ci` installs the exact Playwright version, and `npx playwright install chromium` fetches its browser.
  Browser tests are skipped when Playwright isn't installed.
- **More:** see `test/README.md`.

---

## Project layout

```
index.html              the page (which scripts load at start, which only when opened)
css/                    the system and app styles (ui.css is the design system, glass.css is Liquid Glass)
js/core.js              storage, file system, settings, events, sounds, app registry
js/wm.js, wm-pro.js     the window manager
js/shell.js             menu bar, Dock, Launchpad, Spotlight, Control Center, notifications, desktop
js/pill.js              the PatOS Pill
js/widgets.js, desk.js, profiles.js   widgets, desktop configurations, profiles
js/chat.js              Messages (with Web Push)
js/gamecenter.js        scores, achievements, leaderboards, the daily challenge
js/intelligence.js, intel-*.js, pat.js, shortcuts.js   Pat and PatOS Intelligence
js/sync.js, account.js, backup.js   Sync, accounts, backups
js/pat-intelligence.js  Pat Intelligence in PatOS (tools, streaming)
pat-intelligence/       Pat Intelligence on the owner's Mac: the service, the brain, the knowledge, install.sh
pat-relay.js            Pat Intelligence's relay on the server
js/apps/*.js            one file per app
js/i18n.js              French
server.js               the server, and the routes below
push-server.js, sync-server.js, link-server.js, apps-server.js, admin-server.js, proxy-server.js, yt.js, services.js, update-manager.js
sw.js                   the service worker (offline, versions, push)
firestore.rules         the database rules
updates.json            every version and its notes
releases/               frozen finished versions
build.js, scripts/      builds and tools
vendor/                 three.js, pdf.js, pdf-lib, PitCode, the Firebase bundle
test/                   unit, browser and cloud tests
docs/                   the detailed documentation
```

---

## More documentation

| Document | About |
| --- | --- |
| [ARCHITECTURE.md](docs/ARCHITECTURE.md) | The map of the whole system: start-up, modules, apps, processes, storage, versions, servers, Firebase |
| [SECURITY.md](docs/SECURITY.md) | Who can see what, trust boundaries, encryption, the rules, known limits |
| [SERVICES.md](docs/SERVICES.md) | Universal Actions, Live Activities, Notifications |
| [PATOS-5.0.md](docs/PATOS-5.0.md), [PATOS-4.0-REPORT.md](docs/PATOS-4.0-REPORT.md) | 5.0 system and feature guide; historical 4.0 report |
| [GAMES.md](docs/GAMES.md) | The Games app, Game Center, Orb Runner |
| [PUSH.md](docs/PUSH.md) | Device notifications and Web Push |
| [PAT-INTELLIGENCE.md](docs/PAT-INTELLIGENCE.md) | Pat Intelligence: the model, the specialists, the tools, the knowledge, speed and memory, the connection, privacy, setup |
| [ANALYTICS.md](docs/ANALYTICS.md) | Share Analytics with PatOS and Pat Conversations: what is collected, how it stays unlinked, deleting, reading it |
| [FIREBASE.md](docs/FIREBASE.md) | Setting up Firebase, the database and the rules |
| [SYSTEM-ACCOUNT.md](docs/SYSTEM-ACCOUNT.md) | The PatOS account and its powers |
| [NATIVE-APP.md](docs/NATIVE-APP.md) | The PatOS app for macOS and iOS: what the website does inside it, and the Swift bridge |
| [APP-SDK.md](docs/APP-SDK.md) | Making `.patapp` apps |
| [INTELLIGENCE.md](docs/INTELLIGENCE.md) | Every Pat action and its words |
| [DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md), [LIQUID-GLASS.md](docs/LIQUID-GLASS.md), [SIGNATURE.md](docs/SIGNATURE.md) | The look |
| [STORAGE.md](docs/STORAGE.md), [TIMELINE.md](docs/TIMELINE.md), [UPDATES.md](docs/UPDATES.md), [FIRMWARE.md](docs/FIRMWARE.md) | How the system works |
| [PATOOGLE-PROXY.md](docs/PATOOGLE-PROXY.md) | The web in Patoogle |
| [QUALITY-BASELINE.md](docs/QUALITY-BASELINE.md) | Measurements and budgets (*historical: 3.0.0 beta 7*) |
| [LONG-TERM-ROADMAP.md](docs/LONG-TERM-ROADMAP.md) | The governing plan and how work is done |
| [MASTER-ROADMAP.md](docs/MASTER-ROADMAP.md) | The first audit (*historical: 3.0.0 beta 6*) and roadmap status |
| [ROADMAP-4.1-NEXUS.md](docs/ROADMAP-4.1-NEXUS.md) | Plans not built yet |

Documents marked *historical* describe an older version; each says which at its top. The current state is in this README,
ARCHITECTURE.md and SECURITY.md.

**Third-party code:**
- `vendor/three.min.js`: three.js r160 (MIT).
- `vendor/pdf/`: pdf.js 3.11.174 (Apache-2.0) and pdf-lib 1.17.1 (MIT), with their licenses.
- `vendor/firebase.js`: the Firebase JavaScript SDK (Apache-2.0).
- Python: Pyodide (MPL-2.0).
