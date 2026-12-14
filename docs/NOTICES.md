# Notices from the PatOS team

`notices.json` (at the root, never served as a file) is a list of messages that running copies of PatOS show. Every copy reads
`/api/notices` with each update check (every 3 minutes, and after signing in), so a Railway deploy reaches open copies within
minutes. Each notice is shown once per device (unless `"repeat": true`).

```json
[{
  "id": "maintenance-2026-12-20",
  "title": { "en": "Maintenance tonight", "fr": "Maintenance ce soir" },
  "text": { "en": "Messages will be off from 22:00 to 23:00.", "fr": "Messages sera coupé de 22 h à 23 h." },
  "icon": "about",
  "when": { "below": "5.1.0", "atLeast": "4.6.0", "channel": "stable", "from": "2026-12-19T00:00:00Z", "until": "2026-12-21T00:00:00Z" },
  "countdown": 0,
  "then": "dismiss",
  "buttons": [
    { "label": { "en": "Open Software Update", "fr": "Ouvrir Mise à jour" }, "action": "open:settings:update", "primary": true },
    { "label": { "en": "Later", "fr": "Plus tard" }, "action": "dismiss" }
  ]
}]
```

- `when` (all optional): `below` / `atLeast` compare with the running version (a beta is below its finished version),
  `channel` is `beta` or `stable`, `from` / `until` are dates.
- `countdown`: seconds; `{s}` in the text shows what is left, and `then` runs at zero.
- Button actions (nothing else is possible, no code comes from the server): `update` (install the newest version and restart),
  `restart`, `open:<app>` or `open:<app>:<pane>`, `url:https://…`, `dismiss`. At most three buttons.

**Install now.** When the newest finished version in `updates.json` has `"installNow": true`, the server adds a notice by itself:
"PatOS will update to X in {s} seconds", 10 seconds, then `update`. The service worker (`sw.js`, shared by every version) does the
same for copies too old to have notices: it downloads the version at once, shows a system notification (when allowed) and restarts
those windows on it 10 seconds later. Once per device; never on a device that went back to an older version on purpose.

**Wait before installing (5.1).** With `"installAfter": <seconds>` (at most 3600) next to `installNow`, the 10-second notice
gets a first button, "Wait N Minutes" (`later:<minutes>`), next to Update Now. The service worker downloads the version at once and
remembers when the wait ends (`forceAt`); pressing Wait starts it again from that moment (copies from 5.1.1 on; older copies simply
close the notice and keep the first deadline). When it is over, every window still on the old version restarts on the new one
(checked by a timer and on later requests, since a worker can be stopped while it waits). If PatOS already started on the new
version, nothing happens. Only the newest finished version makes this notice, so a device that never installed the previous one
goes straight to the newest. Every finished version is released this way instead of the two-day quiet update.
