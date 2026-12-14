# The Pill in 5.3

5.3 starts with an upgrade to the PatOS Pill (`js/pill.js`): a new look, the Shelf, quick controls and game results. Everything the Pill already did (activities, music, timers, the calendar, the weather, flashes and replies) works as before.

## The look
The goal is precision, not effects. Color appears only in what the Pill shows.
- **Capsule:** pure black, a hairline rim (0.5 px) and a soft neutral shadow.
- **No glows or sweeps:** the old colored glow around toned activities, the glowing progress line and the gradient sweep on success are gone. A ringing alarm pulses the rim in its color instead.
- **Activity Overview** (click the Pill, or Alt+A), 404 px wide (or the screen width less 24 px on a phone), with corners of 30 px. Top to bottom:
  - the date and time;
  - the lead card;
  - the other activities in one group with hairline rules;
  - the Shelf;
  - what finished recently (also grouped);
  - a quick-controls bar.
- **Text:** section labels are in sentence case. Numbers use tabular figures.

The styles for these changes sit in `js/pill.js` (`CSS2`), so the CSS budget stays where it is. The older Pill styles are still in `css/design.css`; `CSS2` overrides them where they differ.

## Shelf
- Drag files, pictures, text or links onto the Pill, even when it's resting.
  - While you drag, the resting Pill widens and says "Keep on the Shelf".
  - Files from the computer are saved in `/Documents/Shelf`.
- The resting Pill shows how many things are on the Shelf.
- In the overview, each item is a tile: a thumbnail for pictures, a symbol otherwise.
  - Drag a tile out into any app, Finder or the desktop (`PatOS.dnd.source`).
  - Click a tile to open it. A link opens in the browser; text is copied.
  - × (or Delete) removes it.
  - **Clear** empties the Shelf.
- At most 12 items, newest first. Dropping something already there moves it to the front instead of adding it twice.
- A file that is deleted or moved leaves the Shelf.
- The Shelf is saved on the device (`pillShelf`).
- API: `PatOS.pill.shelf()`, `PatOS.pill.shelve(items)`, `PatOS.pill.clearShelf()`.

## Quick controls
- A segmented control starts a 1, 5, 10 or 25 minute timer. It is the Clock's timer, so the Clock app shows it and you can pause or add time there.
- While a timer runs, the control says so instead.
- The round button turns Do Not Disturb on or off. With a Focus on, it shows that Focus's symbol.

## Game results
- When a score is your best this week in a game with a leaderboard, the Pill shows **New best this week**, with the game, the score and your place among friends on the week's board, for example "#2 of 4 friends".
- The place only appears when the board answers within 2.5 s.
- Clicking it opens Games › Leaderboards.
- `PatOS.gc.report` now sends `newWeek` and `week` (the week's board) with its `gc` event.

## Settings
Settings › Desktop & Multitasking › PatOS Pill has three new switches: **Shelf**, **Quick controls** and **Game results** (`pillShelf`, `pillQuick`, `pillGames`). All three are on by default.

## Tests
- `test/browser/pill53.test.js`:
  - the Shelf: dropping on the Pill, the count, the tiles, no doubles, open, remove, a deleted file, kept after a reload, turned off;
  - quick controls: the timer and Do Not Disturb;
  - game results: the place among friends, and no flash for a score that isn't a new best.
- `test/browser/pill40.test.js` (the older Pill features).
