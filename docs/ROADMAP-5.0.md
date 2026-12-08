# PatOS 5.0 "Daylight": full roadmap

## Context
You asked for 5.0 to be "the biggest update ever", in this order:
1. More transparent, more realistic Liquid Glass.
2. A much better dynamic island (the Pill).
3. LIFE far better, without its UI bugs.
4. Messages far better.
5. Orb Runner.
6. "And etc.": anything useful, and better UIs everywhere.

Since 4.5, almost every release has been about Félix. The core apps and OS features have barely changed. 5.0 shifts the focus back to the OS and its everyday apps.

### Already shipped (live)
- **beta 1:** real-glass Liquid Glass.
- **beta 2:** the Pill.
  - It moves on a spring and splits off a second bubble like a drop.
  - Scroll, swipe or click the bubble to switch activities.
  - You can reply to a message inside the Pill.
  - It shows progress with time left.
  - Buttons no longer draw as white squares.
- **beta 3:** LIFE redesigned.
  - A sidebar, so every section fits.
  - A live portrait of Félix.
  - Cleaner cards, percentages instead of decimals.
  - Map labels and filter chips no longer overlap.
  - Internal ids and stray quote marks are cleaned out of the text.

### Rules for every beta
- **Changelog:** one `updates.json` entry, 5.0.0 "PatOS 5.0: Daylight".
  - Bump `beta` (internal, now 79) and `shown` (now 3).
  - Add notes to it without ever retitling it, and keep the README "In beta" line current.
- **Bump rule:** bump the beta only for UI or web changes, not for Mac-only or AI changes.
- **Ship each finished piece:** build, commit and push it; pushing deploys to Railway.
- **One test file at a time,** so the Mac stays quiet.
- **Check each change in a browser:** screenshots, Light and Dark, desktop and phone.
- **CSS budget:** about 28 KB of room is left under 720 KB.
  - Each phase removes the old rules it replaces.
  - If it still has to go up, raise it on purpose, with a reason written in the test.

### Quality bar: nothing should look vibe coded
Every screen must look designed by one careful team, the way Apple's own apps feel. It must not look like a generic AI-generated page.

**What we avoid**
- **Gradients and glows:** gradients on everything, glowing shadows, neon accents, purple-to-blue blobs.
- **Emoji as icons:** UI icons are PatOS's own drawn symbols (`PatOS.sym`); emoji only appear inside content.
- **Card grids everywhere:** walls of identical rounded cards, each with an UPPERCASE title. Structure comes from layout, type and spacing, not boxes around everything.
- **Inconsistent sizes:** random spacing, radii and font sizes from one screen to the next.
- **Text that adds nothing:** labels like "✨ Powered by…", and filler sentences.
- **Motion everywhere:** animation on everything. Motion is short, springy and only where something changes.
- **Inconsistent buttons:** a different button style in each app.

**What we do**
- **One set of sizes and styles from `css/design.css`:**
  - spacing on a 4 px grid
  - 3 radii: small 8, medium 12, large 16–20
  - 4 text sizes per screen at most
  - the system accent colour
  - the shared button, field, segmented and sheet styles
- **Order of importance:** one clear title, one primary action, everything else quieter.
- **Real empty, loading and error states,** written in plain PatOS words.
- **Details checked at 2x zoom:** alignment, text truncation, focus rings, hover and pressed states, Light and Dark, French text length.

**A review step before every beta**
- Screenshot each changed screen.
- Compare it with the screens around it in PatOS.
- Fix anything on the avoid list.

LIFE beta 3 gets a second pass under this bar in Phase E: fewer uppercase card titles and a calmer portrait.

---

## Phase A: Messages (beta 4–5)
**Files:** `js/apps/messages.js`, `js/chat.js`, `css/apps2.css` (`.m2-` rules), `firestore.rules`.

**A1. Look and feel**
- A new conversation design:
  - bubble tails and grouping
  - smoother scrolling that doesn't rebuild the whole thread on each new message (today every `chat:messages` event redraws everything)
  - day separators that stay at the top while you scroll
  - a frosted header
- Chat wallpapers: a few built in, plus your own photo, saved per chat.
- Swipe (or drag) a message to reply; hover actions on desktop.
- A full reaction picker: any emoji, several per person, and who reacted.
- An emoji and sticker picker, PatOS's own built-in sticker set.
- Only one voice message plays at a time (today line 144 does nothing).
- Shared code for the conversation and the group screen (now copy-pasted, lines 295–335 and 363–401).

**A2. Features**
- Drafts saved per chat; the list shows "Draft:".
- Link previews: title, site and image, through a small server endpoint that fetches the page's Open Graph tags safely, with a timeout and a size cap.
- Forwarding.
- Polls.
- @mentions in groups.
- Shared media: a gallery of a chat's photos, voice messages and links.
- Search across every message, on this device.
- Archive and delete a chat; block a person (the rules refuse their messages).
- Pin and mute synced between devices (today they stay on one device).
- Older messages load as you scroll up.

**A3. Game challenges that work**
- Opening a challenge starts Orb Runner (or the game) with the score to beat.
- The result comes back to the chat as a card ("beat it by 1,240").

**Tests:** extend `test/cloud/messages41.test.js` and `groups.test.js` (Firebase emulator); add `test/browser/messages50.test.js` for UI that needs no cloud.

## Phase B: Orb Runner (beta 6)
**Files:** `js/apps/orbrunner.js`, `.or-` rules in `css/apps.css`, `js/gamecenter.js`.

- **New HUD and screens:**
  - a cleaner score, gems and multiplier
  - an on-screen pause button for touch
  - no keyboard hint on phones
  - a real game-over screen: score, best, gems earned, world reached, "New best!", Play again, Challenge a friend
- **Gameplay:**
  - a slide/duck move (swipe down or the down arrow) with low obstacles to slide under
  - difficulty in waves instead of a straight speed ramp
  - a near-miss bonus
  - one revive per run, paid in gems
- **Meta:**
  - Missions: 3 at a time, for example "collect 300 gems in one run", with rewards.
  - Daily Run: the same seed for everyone, with a daily leaderboard (Game Center).
  - Trails and themes added to the Ball Shop.
  - More achievements.
- **Sound:** music for each world, synthesized; a mute button.
- **French:** remove the `G()` helper that bypasses translation (line 12).
- **Challenges:** receives the score to beat from Phase A3 and shows a ghost marker for it.
- **Tests:** extend `test/browser/orbrunner41.test.js`.

## Phase C: The OS itself (beta 7–8)
- **Control Center 2:** modules you can rearrange, Night Shift (warm display, with a schedule), a Focus picker.
- **Focus modes:** Work, Sleep, Personal and custom (DND is only on/off today).
  - Each one chooses which apps' notifications get through.
  - The Pill and menu bar show which Focus is on.
- **Notification Center:**
  - grouped by app, with a summary
  - quick replies (shared with Messages)
  - interactive widgets on the right side
- **Spotlight:** finds calendar events, messages and contacts; filters (Apps / Files / Messages / Web); quick actions such as calculator, unit conversion and "timer 5 min".
- **Lock screen:** clock styles, widgets, a now-playing card, notification previews.
- **Virtual desktops** in Mission Control, with a three-finger or Ctrl+arrow swipe between them, and **hot corners** in Settings.
- **Emoji picker** for the whole system (Ctrl+Cmd+Space style) that works in any text field.
- **Light-theme readability** over dark wallpapers.
  - This is a known issue in `docs/MASTER-ROADMAP.md`.
  - The fix is an adaptive scrim behind the text, matched to the wallpaper's brightness.

**Files:** `js/shell.js`, `js/wm.js`, `js/wm-pro.js`, `js/widgets.js`, `js/pill.js`, `css/design.css`, `css/glass.css`, `js/settings-catalog.js`.

## Phase D: Apps that were left behind (shipped: betas 14–19)
These are the smallest or most dated apps (100 lines or fewer). Each gets a real redesign, not a reskin:
- **Shortcuts** (79 lines, a system feature):
  - a visual action editor
  - triggers (time, Focus on, app opened)
  - a gallery of ready-made shortcuts
- **Voice Memos** (73): a waveform, trimming, transcription where the browser supports it.
- **Maps** (54, a web wrapper): a real map app with search, directions links and saved places, on open data.
- **Translate** (56), **Dictionary** (59) and **Preview** (57): modern layouts, history, favourites.
- **Videos** (58) and **Piano** (58): a proper player; piano keys with recording and playback.
- **Stickies** (32) and **Tic-Tac-Toe** (47): small but polished.
- **Merge overlaps:**
  - Gallery into Photos.
  - Code Studio into PatCode (both stay findable through their old names).

## Phase E: Better UIs everywhere, and the final beta (shipped: betas 20–24; release on hold)
- **Design pass:** every app was opened in Light, Dark and on a phone (contact sheets of all 75 apps), and what looked broken or off was fixed. **Done** (betas 22–23).
- **Phone layouts:** an automatic check found no app wider than the phone screen; the apps that still had a desktop two-pane layout got one for phones: Dictionary and the Developer Center (a list, then a page), Data, World and Games (sections in a row above the page), Sudoku (numbers under the board), plus Settings' search, Grapher, Music, Passwords, PatOS Studio and Freeform. **Done** (beta 22).
- **LIFE, second pass:** plain card titles instead of small capitals, solid bars, nothing pulsing, a simpler portrait. **Done** (beta 23).
- **Faster start-up:** Patoogle, the Developer Center and the Emoji & Symbols picker load when first used; start-up JavaScript went from 1,926 KB (648 KB gzipped) to 1,816 KB (610 KB). **Done** (beta 24).
- **Clean-up:** 293 CSS declarations that could never apply removed (11.6 KB; glass.css from 140 to 127 `!important`), then rules for classes nothing uses. **Done** (betas 21–22). Folding glass.css's 4.2–4.6 layers into one 5.0 section is left for 5.1: each fold changes how many screens look, for a few KB.
- **Tips app:** a New in 5.0 tour (14 tips that open each feature) and a 5.0 welcome after the update. **Done** (beta 21).
- **Release:** remove `beta`, build, `node scripts/freeze-release.js 5.0.0`, commit `releases/5.0.0`, update the README. **On hold:** 5.0 stays in beta so it can be tested and its bugs found first.

## Not in 5.0
- Félix and Circuit simulation work (AI and Mac only).
- The filesystem storage rewrite (`saveFSNow` saves everything as one record).
- Replacing the five `Function()` evaluators so a strict security policy (CSP) can be used.
- The Railway storage volume.

These are worth doing, but they are back-end projects for 5.1.

## Verification (each phase)
1. `node build.js`; the unit tests for the files touched; `test/unit/budget.test.js`.
2. The browser tests for that area, one file at a time; cloud tests through the Firebase emulator for Messages.
3. Screenshots (scripts in the scratchpad) in Light, Dark and phone mode, looked at before shipping.
4. Bump the beta, add the note, commit, push, and check the beta on Railway (`/_v/beta`).
