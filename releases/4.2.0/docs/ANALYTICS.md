# Share Analytics with PatOS (4.1)

Reports that help find and fix what goes wrong in PatOS, like "Share iPhone Analytics" but for PatOS. Reports go
only to PatOS's own server. They are **designed so they are not linked to a person**. They are not promised to be perfectly
anonymous: a rare combination (an old browser on an unusual device, say) could still stand out.

## The switches

All three are in Settings › Privacy & Security › Analytics.

| Switch | What it does |
| --- | --- |
| **Share Analytics with PatOS** | The device report. Off unless turned on, on each device; kept in `localStorage` (`patos-analytics-on`), never synced, never in a backup |
| **Share Pat Conversations** | Adds what was said to Pat, the answers and their data. A second consent, off unless turned on, only available while the first is on |

- **See What's Shared** shows today's reports exactly as they will be sent.
- **Delete Reports Already Sent** deletes this device's reports from the server (see "Deleting").
- **About Analytics & Privacy** opens Settings › Legal & Regulatory › Analytics. The Privacy Policy has its own section.
- **Turning sharing off:**
  - It stops at once: a report being sent is cancelled (`AbortController`), and nothing more is collected.
  - It deletes today's data and the reports waiting to be sent.
  - It offers to delete the reports already sent.

## The device report

Every 5 minutes while PatOS is in use, what happened since the last report is sent, then collecting starts fresh.
Nothing new, no report (`js/analytics.js`). The server allows 120 reports an hour per address (`ANALYTICS_RATE`).

| Field | What it is |
| --- | --- |
| `v`, `kind` | Format 1, `device` |
| `patos`, `beta`, `channel` | The PatOS version, the beta number, `beta` or `release` |
| `browser`, `bv`, `os`, `form`, `lang` | Browser family and major version, system family, `phone` or `computer`, `en` or `fr` |
| `screen`, `mem`, `cores` | Screen width, memory (GB) and processor cores, as ranges (`≤1300`, `≤4`, `>8`…) |
| `webgl`, `installed` | Whether 3D works, whether PatOS is installed as an app |
| `loadMs` | Median start-up time, rounded to 100 ms |
| `apps` | `{ id: { n, ms } }`: times each app was opened, median opening time (rounded to 10 ms) |
| `errors` | `[{ msg, where, app, sev, n }]`: PatOS's own error log, grouped, at most 40 |
| `longTasks` | Freezes over 250 ms |
| `forceQuits` | `{ id: n }`: apps that had to be force-quit |

## The Pat report (only with Share Pat Conversations)

A separate report, so Pat's words are never next to the device facts.

| Field | What it is |
| --- | --- |
| `v`, `kind`, `patos`, `beta`, `lang` | Format 1, `pat`, the PatOS version and the language: nothing else about the device |
| `items[]` | Up to 50 per report, 200 a day: `{ said, answer, how, action, status, facts }` |

- **`said`, `answer`:** the person's words and Pat's final answer. Answers that arrive later (the weather, Wikipedia) are
  caught when they come.
  - Emails, web addresses and long numbers (phone numbers) are replaced.
  - Everything else stays as written, so it can hold personal things. The switch says so.
- **`how`:** `typed` or `voice`.
- **`action`:** the PatOS Intelligence action that answered (`know.weather`), or empty when Pat didn't understand.
- **`facts`:** the data the answer was made from, at that moment. Positions and names are never kept: `S.facts` drops
  `lat`, `lon`, `city`, `name`…

  | Answer | Facts |
  | --- | --- |
  | Weather | `source`, `day`, `temp`, `feels`, `code`, `wind`, `hi`, `lo`, `rain`, `place` (`named`, `saved` or `location`) |
  | Sunrise and sunset | `source`, `which`, `time` |
  | Currency | `source`, `amount`, `from`, `to`, `result`, `date` |
  | Wikipedia | `source`, `lang`, `title` |

  Other answers can add facts by returning `facts` from their action (`js/intel-know.js` shows how). PatOS Intelligence
  passes them along in the `intel:result` event; the Pat panel announces each question with `pat:asked`.

So "Pat said 13°" can be checked against `facts.temp: 12.6` from Open-Meteo.

## How it stays unlinked

**No identity:**
- No account, username, uid, device id or lasting random id.
- Each report has its own random deletion key; the server keeps only its SHA-256. Nothing joins two reports.

**Error texts are an allowlist** (`js/analytics-scrub.js`, one file used by both the page and the server, so the two
can't drift apart):
1. First, web addresses, emails, paths, quoted text, hex ids and numbers of 4 digits or more become `<url>`, `<email>`…
2. Then a word is kept only if it is in `WORDS` or is a code name. Anything else becomes `…`.
   - `WORDS` holds the browser's own error words and the words of PatOS's own error messages.
   - Code names are `getContext`, `max_size`, `TypeError`, or dotted names from a known root such as `PatOS.fs.read`.
   - So `Failed to save Patrick's trip notes` becomes `Failed to save …`.
3. A message with nothing allowed is dropped.
4. `where` is kept only when it is a place in PatOS's code (`page /js/apps/notes.js:120`, `launch notes`); otherwise it
   gets the same allowlist.

**The server checks a fixed list:** `clean()` keeps only the fields above, with allowed values. Anything else is dropped.

**Device facts** are ranges. No user agent string is sent.

**IP addresses:**
- The server writes a report with no address and no time: the day is the file name.
- To stop floods it counts each address in memory for one hour, under an HMAC with a key made fresh at every start, at
  most 120 reports an hour (`ANALYTICS_RATE`).
- `server.js` logs no requests.
- **Railway** (the host) may keep its own request logs with addresses. PatOS can't turn those off, and they aren't joined
  to reports. The Privacy Policy says so.
- Requests are sent without cookies or referrer.

**Kept 90 days** (`ANALYTICS_KEEP_DAYS`) in `PATOS_DATA/analytics/YYYY-MM-DD.jsonl`, at most 30 MB a day.

## Deleting

- **Who holds the keys:** only the device that sent the reports. It keeps each report's deletion key for 90 days
  (`patos-analytics-sent`).
- **Deleting:** `POST /api/analytics/delete { keys: [...] }` (at most 1,000 per request; the device keeps its latest 5,000 keys and sends them in groups) deletes the matching reports, and returns
  `{ deleted }`.
- **Unlinked until then:** sending the keys together links those reports only at the moment they are deleted.
- **If the browser's data is cleared,** the keys are gone. Those reports can't be found early, and still go after 90 days.

## Reading the data

`GET /api/analytics/summary?days=7` (at most 90) needs `Authorization: Bearer <key>`:
- **Keys:** any key in `ANALYTICS_KEYS` (comma-separated) or `ANALYTICS_KEY`, at least 14 characters each, compared in
  constant time.
- **Or** a sign-in of the PatOS system account.
- **Withdrawing a key:** remove it from `ANALYTICS_KEYS` and redeploy. A URL alone never gives access.

**What it returns:**
- Versions, browsers and systems.
- The errors, most reports first, with the versions and browsers they happen on.
- Apps with their median opening time, force quits, load time and freezes.
- `pat`: exchanges per action, failures, how many weren't understood, and the latest 300 exchanges with their facts.

```bash
ANALYTICS_KEY=... node scripts/analytics.js 7
```

`--json` prints the raw summary.

### Setting it up on Railway

1. Add a volume to the service (mount path `/data`), so reports survive a deploy. PatOS uses it by itself
   (`RAILWAY_VOLUME_MOUNT_PATH`); setting `PATOS_DATA` is not needed.
2. Set `ANALYTICS_KEYS` (or `ANALYTICS_KEY`) to a long random secret. Without one, only the PatOS account can read the
   summary.

### Fixing what went wrong (for a Claude Code session)

When asked to "fix what went wrong in the analytics":

1. **Get the key:** ask with `request_credential` for host `realistic-production.up.railway.app` (Authorization: Bearer),
   or use `ANALYTICS_KEY` if it is set. Never put the key in the repo or the chat.
2. **Read the summary:** `node scripts/analytics.js 14 --json`.
3. **Errors first,** the ones seen in the most reports:
   - `where` names the code place, `app` the app.
   - `versions` and `browsers` say where it happens.
   - Then slow apps (`medianOpenMs`), force quits and freezes.
4. **Then Pat** (`pat.recent`):
   - Answers that don't match their `facts`, such as a rounded temperature that's wrong.
   - Actions with many `failed`.
   - Phrases Pat didn't understand (`action` empty), which become new words in PatOS Intelligence.
5. **Fix each one:** reproduce it in a test, fix it, and release as usual (a beta first).

## Code

| Part | File |
| --- | --- |
| The allowlist and scrubbing (page and server) | `js/analytics-scrub.js` (`errorText`, `placeText`, `patText`, `facts`) |
| Collecting, the reports, sending, deleting | `js/analytics.js` (`PatOS.analytics`: `on`, `set`, `patOn`, `setPat`, `preview`, `previewPat`, `queued`, `send`, `sentCount`, `deleteSent`) |
| Pat's side | `js/pat.js` (`pat:asked`), `js/intelligence.js` (`intel:result`), `js/intel-know.js` (`facts`) |
| The Settings rows | `js/apps/settings.js` (Privacy pane) |
| The server | `analytics-server.js` (`handle`, `clean`, `summary`, `remove`, `prune`) |
| The summary in a terminal | `scripts/analytics.js` |
| The legal texts | `scripts/legal/docs_*.py` (`svc-analytics`) and `scripts/legal/policy_*.py` |
| Tests | `test/unit/analytics.test.js`, `test/browser/analytics41.test.js` |
