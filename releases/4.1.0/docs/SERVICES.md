# PatOS system services

Three small services that the whole system shares (`js/services.js`): **Universal Actions**, **Live Activities** and
**Notifications**. The screens that show them (the share menu, the Pill, Command Center, Notification Center and banners)
are built on these and nothing else. Current as of **4.1 beta 4**.

## Universal Actions (`PatOS.actions`)

What can be done with a thing, from anywhere: send a file to PatDrop, make a reminder from text, add a link to Notes.

**An object** is plain data that says what it is:

| Type | Fields |
| --- | --- |
| `file`, `document`, `folder` | `{ path }` |
| `image` | `{ path }` or `{ url }` |
| `text` | `{ text }` |
| `url` | `{ url, title? }` |
| `contact` | `{ name, phone?, email? }` |
| `event` | `{ title, start?, end? }` |

`PatOS.actions.of(x)` turns a file path, text or link into one.

**An action:**
```js
PatOS.actions.register({ id: 'notes.add', app: 'notes', title: 'Add to Notes', icon: 'note',
  accepts: ['text', 'url'] /* or (obj) => true */, order: 50,
  run(obj) { /* ... */ return { message: 'Added to Notes' }; }, undo(result) { /* optional */ } });
```

**How actions behave:**
- **Which ones show:** only actions whose app is installed. An action that accepts `file` also takes images and documents.
- **What `run` gets:** a copy of the object, never more than it was given.
- **Running one:** `PatOS.actions.run(id, obj)` returns `{ ok, message, result, undo }`. A failure is said, never hidden.
- **The share menu:** `PatOS.actions.sheet(obj, x, y)` opens it.
- **Community apps** (sandboxed) can't register actions here. They use their own permission system ([APP-SDK.md](APP-SDK.md)).
- **The built-in actions** are in `js/actions-builtin.js`. Reminders, notes and events go through PatOS Intelligence, so its
  permissions apply.

## Live Activities (`PatOS.live`)

Something happening now: a copy, a backup, a download, a recording.

```js
const a = PatOS.live.start({ app, title, detail, progress /* 0..1, or null if it can't be measured */,
  open: { app, args }, pause, resume, cancel, retry });
a.update({ progress, detail, title, stats: { speed, file } });
a.end('done' | 'failed' | 'cancelled', message);
```

**How activities behave:**
- **The operation drives it:** progress is only what it reports, and only the controls it gives are offered. The Pill and
  Command Center call `PatOS.live.act(id, 'pause' | 'resume' | 'cancel' | 'retry' | 'open')`.
- **Stalled:** an activity with no news for 10 minutes is marked stalled, not still running.
- **Ended:** finished ones stay in `PatOS.live.recent()` for a while. A failure, or a long job that finished, also notifies.
- **The `live` event** fires on every change.

The Pill has its own richer activities on top of this (`PatOS.pill.create`, see `js/pill.js`).

## Notifications (`PatOS.notify`, `PatOS.nc`)

```js
PatOS.notify({ title, body, icon /* the app */, priority: 'low' | 'normal' | 'high' | 'urgent', category,
  actions: [{ label, run }], open: { app, args }, onClick, key /* same key = one notification, updated */,
  at /* a time to deliver it */, tag, chat /* device notifications: see PUSH.md */ });
```

**History (Notification Center):**
- Kept on this device, never synced.
- Searchable and grouped by app.
- Kept for `notifKeepDays` (default 7), at most 400.

**Rules per app** (Settings › Notifications):
- Allow, banners and sounds.
- Quiet hours, Do Not Disturb and Focus keep banners and sounds away, except urgent ones.
- Everything still lands in the history.
- Low-priority notifications never show a banner or play a sound.

**Repeats:**
- The same notification again within a minute is counted (×2) instead of piling up.
- On screen, its banner shows the new count.

**Banners** (`js/shell.js`):
- One per app at a time: a new one from the same app takes the banner, with "+N".
- At most three on screen. The oldest makes room and stays in the history.
- They glide into place, and hovering keeps one open.
- Urgent ones, and ones with buttons, are never merged.

**Scheduled notifications** (`at`):
- They wait in a saved queue (`PatOS.nc.scheduled()`).
- They're delivered on time, checked every 20 seconds, also after a restart.
- Their buttons can't be saved; their `open` link can.

**Device notifications:**
- When PatOS isn't the window in front, `PatOS.systemNotify` shows the operating system's own notification through the service
  worker.
- Messages also uses Web Push ([PUSH.md](PUSH.md)).

**Other effects:**
- An app that notifies while it isn't in front makes its Dock icon hop (`PatOS.dock.attention`).
- Messages and important notifications show in the Pill instead of a banner.

**Reading the history:**

| Call | What it does |
| --- | --- |
| `PatOS.nc.list({ app, q })` | The history, newest first, optionally one app or a search |
| `PatOS.nc.open(id)` | Opens a notification |
| `PatOS.nc.act(id, i)` | Runs one of its buttons |
| `PatOS.nc.dismiss(id)` | Removes one |
| `PatOS.nc.clear()` | Removes all |

The `notif` event fires on every change.
