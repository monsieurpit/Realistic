# Rewind (5.2)

Rewind shows PatOS as it was at an earlier moment and brings things back from it. The code is `js/rewind.js`.

## Opening it
- **Alt+Z** opens and closes it.
- **PatOS menu › Rewind…** opens it.
- **Finder:** right-click a file and choose **Rewind This File…** to see only that file's versions.
- **Settings › Storage › Rewind** turns it on or off, shows how much it keeps, opens it, and erases its history.

The screen shows:
- the moment's windows, in miniature;
- **Changes since then**: every file changed, deleted or added since that moment, each with **Restore** (or **Put in Trash** for a file added since). Click a file to preview its text as it was;
- a time slider with a tick per moment. The arrow keys move between moments, and Esc closes the screen.

## What a moment holds
- **Files:** the saved tree (names and details, from `PatOS.fs.savedTree()`), plus each file's text, stored once by its content key (the same `h:` keys as the main storage, see [STORAGE.md](STORAGE.md)). Two moments with the same file share one copy.
- **Windows:** `PatOS.session.current()`: which app, which file, where the window was.
- **Big files (videos, recordings):** referenced by their blob id. While a moment still uses a big file, `PatOS.fs.holdBlobs` keeps emptying the Trash from removing it.

Moments are not kept for `/System`, the Trash, or hidden (dot) folders. Since 5.2 beta 5, a moment also keeps your settings (except Rewind's own and secret ones) and each app's data (not histories or game data). Passwords are never part of a moment. Rewind can bring back a setting or an app's data like a file; the app's window reopens with it.

## When moments are kept
- About 20 seconds after you log in.
- Then every 5 minutes while files or windows changed (nothing changed: no moment).
- When the Rewind screen opens (so "now" is the newest moment).
- **Before Rewind:** just before anything is restored, so a restore can itself be undone.

**What is kept:**
- every moment of the last 24 hours (and every "Before Rewind" moment);
- one an hour for 7 days;
- one a day up to 30 days;
- nothing older than 30 days.

Past about 150 MB of text, the oldest moments go first. A text that no moment uses is deleted.

## Storage
A database of its own, `patos-rewind` (stores `cp`: moments, keyed by time; `text`: content key → text). The main `patos` database is unchanged, so older versions of PatOS never see Rewind's data and keep working if you go back. Nothing leaves the device: Rewind is not synced or backed up.

## Restoring
- **One file:** written back with its old text and details. Missing folders are recreated. A file added since that moment goes to the Trash (never deleted).
- **Restore All Files:** the same for every change, after a "Before Rewind" moment.
- **Reopen These Windows:** `PatOS.session.reopen()` with the moment's windows (running single-window apps are brought forward).
- A file is not restored when its text or big-file data is no longer kept, or when a folder now has its name. The count of those is shown.

## API (`PatOS.rewind`)
`checkpoint(label)`, `list()`, `diff(t)`, `fileAt(t, path)`, `versionsOf(path)`, `restoreFile(t, path)`, `restoreAll(t)`, `reopenWindows(t)`, `usage()`, `erase()`, `setOn(bool)`, `keepers(list, now)`, `show({ path, t })`, `close()`, `toggle()`.

## Tests
`test/browser/rewind52.test.js` covers:
- restoring changed, deleted and added files;
- moments surviving a restart;
- the "Before Rewind" moment;
- a file's versions;
- reopening windows;
- Alt+Z and Esc, and a file's own Rewind with its preview;
- erasing;
- the retention rules.
