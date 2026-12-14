# Universal drag and drop (PatOS 5.1)

Every app gives and takes things through one module, [`js/dnd.js`](../js/dnd.js) (`PatOS.dnd`). What moves is a list of
**items**, the same objects as Universal Actions ([`js/services.js`](../js/services.js)):

| Item | What it is |
| --- | --- |
| `{ type: 'file' \| 'image' \| 'document' \| 'folder', path }` | a PatOS file |
| `{ type: 'image' \| 'file', file, name }` | a file from the computer, or a pasted screenshot (not saved yet) |
| `{ type: 'text', text }`, `{ type: 'url', url }` | text and links |

## Giving: `PatOS.dnd.source(el, getItems)`
`el` can be dragged. The drag carries `application/x-patos-items` (plus `text/plain`, `text/uri-list` and the older
`text/patos-path(s)` for code that still reads them) and shows a chip: the icon, the name, and how many. On a touch screen:
press and hold (0.4 s), then move. A hold without moving is left alone, so it can still open a menu.

## Taking: `PatOS.dnd.target(el, opts)`
- `accepts`: a list of types (`'file'` also takes images and documents), or `(items) => bool`.
- `drop(items, info)`: `info` is `{ x, y, copy, from }`. `from` is `'patos'`, `'outside'` or `'paste'`. `copy` is true with Alt
  (Option) held, and for files from the computer.
- `paste: true`: a picture pasted while the focus is inside `el`, or while its window is in front, comes here too.
  `paste: 'desktop'` takes pictures pasted when no window is in front.
- `hint: true`: marked (`dnd-can`) while a drag it takes is under way. The Dock uses this to dim the apps that can't take it.
- `overClass`: the class while something is held over it (default `dnd-over`). `when()`: only then. `ignore`: a selector for
  parts inside `el` that aren't it (the desktop ignores windows).

A target that doesn't take what is held shows the "can't drop" pointer. Text dragged into a text field is left to the
browser, as always. `PatOS.dnd.save(items, dir)` writes files from the computer into `dir`, and `PatOS.dnd.fileOf(item)` gives
the file itself, to read a picture. `dropAt(x, y, items)` and `overAt(x, y, items)` are for drags PatOS draws itself
(desktop icons, touch).

## Where it is used
- **Desktop:** files from the computer or from PatOS (moved; Alt copies), text (a text clipping), links (a `.url` file), and
  a pasted screenshot ("Screenshot 2026-12-13 at 22.51.07.png"). Each item stays where it was let go.
- **Dock:** an app takes what it has an action for (Photos: pictures; Music: songs; Docs, Sheets, Slides, Videos, Calendar:
  their files; Notes and Reminders: text). Apps that can't take it dim. The Trash takes PatOS files.
- **Desktop icons** can be dropped on apps in the Dock, on windows that take files, and on the Trash.
- **Piles:** folders, the sidebar, the path bar and the folder you are in. Dropped files are moved (Alt copies), files from
  the computer are saved, and a pasted picture is saved in the folder.
- **Messages:** a picture dropped on the open chat, or pasted, is shown first and then sent.
- **Notes, Docs:** pictures go where they are let go. **Slides:** a picture becomes an image on the slide (also pasted).
- **Photos, Gallery, World, Capture, PatDrop, Contacts (`.vcf`), Music (songs):** each takes its own kind of thing.

Reordering inside one app (notes, reminders, slides, bookmarks, tabs, form questions, Shortcuts steps) stays each app's own
business: those drags carry the app's own type and nothing else takes them.

## App Exposé
`PatOS.mission.enter({ app })` shows only that app's windows on this desktop, with its minimized ones along the bottom and a
× on each window to close it. Open it from the Dock's menu ("Show All Windows", when the app has more than one window) or
with Alt+↓ for the app in front. Esc, or Alt+↓ again, leaves.

Tests: `test/browser/dnd51.test.js`.
