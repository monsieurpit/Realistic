# Spotlight in PatOS 5.3 (beta 3)

Spotlight gets a new look modeled on macOS 27, and smarter search. It uses no AI model: every feature here is plain rules, so it is instant and works offline.

## The look
- A slimmer, darker and rounder bar of tinted glass. It is frosted enough to read over any wallpaper and has no glow.
- With Liquid Glass on, the bar is always tinted, and more opaque when Settings › Appearance › Glass style is Tinted. With Liquid Glass off, it uses a darker frosted background.
- On a phone, the Pill hides while Spotlight is open so it never covers the search field.
- The styles are injected from `js/shell.js` (`SP_CSS`), because the CSS files are at their size budget.

## Questions in plain words (beta 3)
- `js/spotmind.js` matches a question by its cue words, in any order and with any wording. What is left over is the place:
  - "weather Quebec City", "temperature in Quebec", "will it rain tomorrow in Montréal";
  - "fait-il froid à Québec", "what time is it in Tokyo", "quelle heure est-il à Lyon".
- **Language detection:** telltale French and English words, accents and contractions decide which language the answer is written in.
- Answers come from families, one per kind of question: the weather (current conditions, temperature, rain or snow, wind, humidity, sunrise and sunset, tomorrow, the next 3 days) and the time anywhere.
  - Data comes from Open-Meteo; only the place typed is sent.
  - A request goes out only after the typing pauses for 450 ms.
  - A new family is one call: `PatOS.spotMind.addAnswer(prefix, { group, icon, get })`, plus `addIntent(id, cues)` for its cue words.
- A single ambiguous word ("temp", "rain") and "weather app" stay ordinary searches.

## Learning routines (beta 3)
No AI model. Inspired by the first language models (Shannon's word chains, 1948), it is a Markov chain over what you do in Spotlight.

**What counts as an event:**
- Every result you use from Spotlight: apps, files, settings, actions, shortcuts, notes, contacts, events, sites, commands, "Show in Piles".
- Every answer you read for 1.5 seconds.

**Two levels.** Each event is kept as the item (`file:/Documents/devoir.pdf`) and as its kind (`~kind:pdf`, `~settings`, `~nl:wx`). That is why "after a PDF you open Calculator" is learned from different PDFs, and why a routine that mixes categories is found.

**What is counted.** Events less than 6 minutes apart form one moment. Within a moment, Spotlight counts which event comes right after which, and which events happen together in any order. Each new moment fades the old counts (×0.97).

**When something is suggested.** Only with repeated evidence:
- the first event was seen about twice or more;
- the link was seen about twice or more;
- the link happened in at least 45% of the times.

**Where suggestions show.** Under "Usually Next", right below the top result. When Spotlight opens shortly after you used something, they show with nothing typed.

**Explainable.** The preview says why, for example "Often right after “devoir.pdf” (and similar) · 3×".

**Reversible:**
- "Don't Suggest This" turns one suggestion off.
- "Clear Spotlight History" forgets everything.

**Extensible:**
- Any result is learned by its key.
- Apps, files, answers and "Show in Piles" have their own suggestion rows. Anything else is found again by repeating the search typed back then and taking the same result, so new Spotlight capabilities are suggested with no code of their own.
- `PatOS.spotMind.classify(regex, fn)` groups new keys into kinds.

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
- The "Clear Spotlight History" action forgets recent searches, quick keys, routines and the ranking Spotlight learned.
- All of it stays on this device; Sync doesn't carry it (`spQuick`, `spRecentQ`, `spUsage`, `spMind`, `spGeo`).

## Code and tests
- `js/shell.js`, Spotlight section:
  - `answers()`
  - `scopeOf()` and `scopedFiles()`
  - `learn()` and `quick()`
  - `rememberQ()`
  - `PatOS.spotlightMemory`
- `js/spotmind.js`: `detect()`, `understand()`, answer families, `seen()`, `suggest()`, `why()`, `block()`, `forget()`.
- Tests: `test/browser/spotlight53.test.js` and `test/unit/spotmind.test.js` (learning across files, apps, actions, city questions, weather, notes, sites and shortcuts; thresholds; blocking; forgetting; extending).
