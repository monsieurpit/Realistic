# Branches (5.2)

Try something on your files, then keep it, keep part of it, throw it away, or set it aside for later. The code is `js/branches.js`; it is built on Rewind ([REWIND.md](REWIND.md)).

## Using it
- **Start:** **Alt+Shift+Z**, PatOS menu › **Try Something…**, or Settings › Storage › Try something. Give the branch a name. Rewind keeps a moment ("Branch: name"), and the Pill shows "Trying: name" with a **Review** button. With a branch open, Alt+Shift+Z opens (and closes) Review.
- **Work as usual.** Changes go to your real files right away; the branch only remembers where it started.
- **Review** (the Pill, the PatOS menu, or Settings) shows:
  - a plain summary ("2 files changed · 1 file added · 1 file deleted");
  - every file the branch changed, with a checkbox;
  - the file's text **before** and **now**, side by side.
- Then choose one:
  - **Keep Selected:** checked files stay as they are; unchecked files go back to how they were when the branch started.
  - **Throw Away:** every file goes back. Files made in the branch go to the Trash.
  - **Set Aside:** PatOS keeps the branch's state and puts every file back. The PatOS menu then offers **Resume "name"**.
- **Resume:** the branch's changes come back. A file changed since the branch was set aside is never overwritten: the branch's version is saved beside it as "name (branch).ext". Throwing a resumed branch away returns to how things were just before resuming.

One branch is open at a time. Up to 12 can be set aside.

## What is included
- Only files, the same ones Rewind covers: not `/System`, the Trash or hidden folders.
- Settings, app data and passwords are not part of a branch.
- Before anything is put back, Rewind keeps a "Before Rewind" moment, so Rewind can still undo a choice.

## Storage
- The list of branches is in the `branches` key: `{ active: { id, name, base, started }, aside: [{ id, name, base, at, files, setAt }] }`.
- `base` and `at` are Rewind moments. Rewind never prunes a moment a branch needs (`PatOS.branches.pinned()`), however old.
- The Pill entry uses the Pill's `idle` status (5.2): it shows no spinner, because nothing is working.

## API (`PatOS.branches`)
`start(name)`, `changes()`, `summary(changes)`, `keep(paths)`, `discard()`, `setAside()`, `resume(id)`, `forget(id)`, `pinned()`, `review()`, `ask()`, `close()`, `menuItems()`, `active`, `aside`.

Rewind's `diff(t, t2)` compares two moments (Resume uses it).

## Tests
`test/browser/branches52.test.js` covers:
- keeping part of a branch;
- throwing one away (a new file goes to the Trash);
- the Pill entry;
- the review screen with before and now;
- unchecking a file and keeping;
- setting aside, a file changed meanwhile, resuming with a copy, and throwing the resumed branch away;
- branch moments kept by Rewind.
