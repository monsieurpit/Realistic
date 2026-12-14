# Spotlight in PatOS 5.3 (beta 2)

Spotlight gets a new look modeled on macOS 27, and smarter search. It uses no AI model: every feature here is plain rules, so it is instant and works offline.

## The look
- A slimmer, darker and rounder bar of tinted glass. It is frosted enough to read over any wallpaper and has no glow.
- With Liquid Glass on, the bar is always tinted, and more opaque when Settings › Appearance › Glass style is Tinted. With Liquid Glass off, it uses a darker frosted background.
- On a phone, the Pill hides while Spotlight is open so it never covers the search field.
- The styles are injected from `js/shell.js` (`SP_CSS`), because the CSS files are at their size budget.

## Files in plain words
- Type a kind of file, a date and a folder, in English or French:
  - "pdf from last week"
  - "photos d'hier"
  - "documents in Downloads"
- **Kinds:** photos and images, PDF, videos, music, documents, presentations, spreadsheets, folders.
- **Dates:** today, yesterday, this week, last week, this month, last month, recent (the last 7 days).
- **Folders:** any folder at the top of your files, by its English or French name.
- A line under the filters shows how the words were understood, for example "Showing PDF · Last Week". The newest files come first.
- A kind word alone, such as "photos", stays an ordinary search, so the Photos app still comes first.

## Quick keys
When you pick a result after typing up to 6 letters, Spotlight remembers the pair. The next time you type those letters, that result comes first and the letters show on the row. Picking something else teaches it the new choice.

## Recent searches
- When you open Spotlight with nothing typed, your last 3 searches that led somewhere show first.
- Enter on one types it again.

## Instant answers
| Kind | Examples |
| --- | --- |
| Percentages | "15% of 80", "20% off 50", "15 % de 80" |
| Days until a date | "days until Christmas", "jours avant le 3 mars", "days until 2027-06-24" |
| World clock | "time in Tokyo", "heure à Paris" (about 50 cities) |
| Colors | "#5e5ce6" (a swatch and its rgb value) |

The calculator, unit conversions, timers and definitions work as before. Enter copies an answer.

## Privacy
- The "Clear Spotlight History" action forgets recent searches, quick keys and the ranking Spotlight learned.
- All of it stays on this device; Sync doesn't carry it (`spQuick`, `spRecentQ`, `spUsage`).

## Code and tests
- `js/shell.js`, Spotlight section:
  - `answers()`
  - `scopeOf()` and `scopedFiles()`
  - `learn()` and `quick()`
  - `rememberQ()`
  - `PatOS.spotlightMemory`
- Test: `test/browser/spotlight53.test.js`.
