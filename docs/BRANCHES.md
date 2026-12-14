# Branches (5.2)

Try something on your files, settings and app data, then keep it, keep part of it, throw it away, or set it aside for later. The code is `js/branches.js`; it is built on Rewind ([REWIND.md](REWIND.md)).

## Using it
- **Start:** **Alt+Shift+Z**, PatOS menu › **Try Something…**, or Settings › Storage › Try something. Give the branch a name. Rewind keeps a moment ("Branch: name"), and the Pill shows "Trying: name" with a **Review** button. With a branch open, Alt+Shift+Z opens (and closes) Review.
- **Work as usual.** Changes go to your real files right away; the branch only remembers where it started.
- **Review** (the Pill, the PatOS menu, or Settings) shows:
  - a plain summary ("2 files changed · 1 file added · 1 setting changed · 1 app’s data changed");
  - every file, setting and app's data the branch changed, with a checkbox;
  - **before** and **now**, side by side: a file's text, a setting's value ("On", "Off", "Not set"), or an app's data as readable values.
- Then choose one:
  - **Keep Selected:** checked items stay as they are; unchecked ones go back to how they were when the branch started.
  - **Throw Away:** everything goes back. Files made in the branch go to the Trash; app data added in the branch is removed.
  - **Set Aside:** PatOS keeps the branch's state and puts everything back. The PatOS menu then offers **Resume "name"**.
- **Resume:** the branch's changes come back. A file changed since the branch was set aside is never overwritten: the branch's version is saved beside it as "name (branch).ext". A setting or app's data changed meanwhile keeps its newer value. Throwing a resumed branch away returns to how things were just before resuming.

One branch is open at a time. Up to 12 can be set aside.

## What is included
- **Files:** the same ones Rewind covers, empty folders included; not `/System`, the Trash or hidden folders.
- **Settings**, except Rewind's own and anything secret (accounts, sync, keys, tokens, codes).
- **App data:** each app's saved data (notes, reminders, calendar, contacts and so on), with its window reopened after it changes. Histories and game data are left out.
- **Passwords are never part of a branch** (or of Rewind): the Passwords vault and every secret-looking key are excluded by name.
- Before anything is put back, Rewind keeps a "Before Rewind" moment, so Rewind can still undo a choice.

## Pat's jobs run in a branch (5.2 beta 5)
- When Pat changes something (files, settings, calendar, reminders, notes, shortcuts, system), `intelligence.execute` asks for a step first (`patStep(title)`) and ends it when the action finishes. A Pat Intelligence answer is one turn (`patTurn()`), so every command the model runs while answering belongs to the same job.
- The first step opens a branch named "Pat: what he did" (`byPat: true`). The Pill shows it with "Waiting for your review".
- 1.2 seconds after the job settles (no step and no answer still running):
  - nothing changed: the branch closes;
  - one step that changed one thing: it is kept without asking (Pat can undo it, as before);
  - anything bigger: a notification, **Review Pat’s changes**, opens Review. Keep what you want or throw it away.
- If your own branch is open, Pat's changes are simply part of it.
- **Settings › Pat & Intelligence › Review Pat’s changes** turns this off (setting `patBranches`, on by default).

## Storage
- The list of branches is in the `branches` key: `{ active: { id, name, base, started, byPat? }, aside: [{ id, name, base, at, files, setAt, byPat }] }`.
- `base` and `at` are Rewind moments. Rewind never prunes a moment a branch needs (`PatOS.branches.pinned()`), however old.
- The Pill entry uses the Pill's `idle` status (5.2): it shows no spinner, because nothing is working.

## API (`PatOS.branches`)
`start(name, extra)`, `patStep(title)` (returns `end()`), `patTurn()` (returns `{ end() }`), `changes()`, `summary(changes)`, `keep(paths)`, `discard()`, `setAside()`, `resume(id)`, `forget(id)`, `pinned()`, `review()`, `ask()`, `close()`, `menuItems()`, `active`, `aside`.

Rewind's `diff(t, t2)` compares two moments (Resume uses it).

## Tests
`test/browser/branches52.test.js` covers:
- keeping part of a branch;
- throwing one away (a new file goes to the Trash);
- the Pill entry;
- the review screen with before and now;
- unchecking a file and keeping;
- setting aside, a file changed meanwhile, resuming with a copy, and throwing the resumed branch away;
- branch moments kept by Rewind;
- settings and app data in a branch, and passwords never;
- a Pat job: several steps wait in one branch, and one simple change is kept.

`test/browser/pat-intelligence.test.js` (test 9) runs a model answer with two commands in two rounds: they form one Pat branch, and Throw Away undoes both.
