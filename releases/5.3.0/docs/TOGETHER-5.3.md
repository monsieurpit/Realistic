# PatOS 5.3 "Together": Playing Now, sessions together, calls, and reconnecting

5.3.0 beta 6 adds three ways to do things with friends, and makes the connection to PatOS Data come back on its own.
Everything here is about right now: PatOS Data keeps it in memory only (never in the PatOS Data folder), and the
sound and pictures of a call go straight between browsers.

## Playing Now

- **What friends see:** while a game is the window in front and PatOS is on screen, friends see "@lea · Orb Runner · World 4":
  - at the top of Messages, under **Playing Now**, with **Join**;
  - under the person's name in their chat ("is playing Orb Runner · World 4"), with a Join button.
- **Join:** opens the same game. In the Games app, it opens the same game inside it.
- **Who sees it:** only people you have an accepted one-to-one chat with. PatOS Data checks this, not the page.
- **When it's off:**
  - **Settings › Privacy › Show What I'm Playing** turns it off;
  - it is never shared while a Focus mode is on.
- **How it's kept fresh:** it's sent when the game in front changes, and every 60 s while playing. PatOS Data writes it at most once every 20 s, and removes it 150 s after the last word.
- **Details:** a game can say where you are with `PatOS.playingDetail(game, text)` (Orb Runner says its world).

## Together (sessions in a chat)

- **Not only homework:** a session can be Study, Work, Read, Create, Game Time or Hang Out.
- **Starting one:** anyone in an accepted chat or a group starts it from the **Together** button (on a phone, in ⋯). It posts a short message in the chat, so friends on older versions know too.
- **The timer:** rounds of focus and break (15 to 90 minutes of focus, no break or 5 to 15 minutes, 1 to 4 rounds), shared by everyone. Each device works out the time from the start, so nothing ticks on the server.
- **Where it shows:**
  - a band at the top of the chat: what it is, the phase and time left, the round, how many are in, recent pings;
  - the Pill, as a live activity.
- **Pings:** **I'm Stuck**, **Done** and **Keep Going** reach everyone in the session at once, at most one every 20 s each.
- **During focus:** message notifications wait. At the break, one notification says how many came and from whom.
- **Ending:** **Leave** takes you out. **End for Everyone** is for the person who started it. The session ends on its own after its last round.

## Calls in Messages

- **Starting:** voice or video, from the phone and camera buttons in any accepted chat or group.
- **Ringing:** the call rings on every device of the people in the chat, with **Accept** and **Decline**. It rings for 45 s; after that, it's a missed call.
- **How many people:**
  - one-to-one: 2 people. It's over when one hangs up or declines.
  - a group: up to 8. Each browser connects to each other one; the last one out ends it, and Decline only concerns you.
- **While in a call:**
  - **Mute** and **Camera**; the window can be made smaller, and the Pill shows "In a call".
  - Someone else in the chat sees **Join Call** at the top of the chat.
- **Your camera and microphone:** used only while you are in the call, and asked for before anyone is rung.
- **The connection:** STUN only (no relay server), so two people behind very strict networks may not connect. Sound and pictures never go through PatOS Data or Railway; only the connection details do.
- **Not yet:** ringing when PatOS is closed (no push for calls), and screen sharing.

## Reconnecting on its own (the phone fix)

Every new version restarts the server for a few seconds. Before beta 6, a phone could keep a dead live connection and show nothing until PatOS was closed and opened again. Now:

- **The connection is checked:** the server writes at least every 20 s. Nothing for 50 s means the connection died without closing, so it is dropped and made again.
- **Coming back on screen:**
  - coming back to PatOS (a phone unlocked, the tab shown again) or getting the network back checks the connection at once;
  - waiting between tries is 10 s at most (it was 30 s), and asking again for a list is 20 s at most (it was 1 minute).
- **Requests during a restart:** a request answered with 502, 503 or 504 (the server restarting, so the request never reached PatOS) is sent again, up to 5 times over about 20 s.

## Code

- **Server:** `macdb/ops.js`. Store helpers: `playSet`, `togStart`, `togJoin`, `togLeave`, `togEnd`, `togPing`, `mcStart`, `mcJoin`, `mcBeat`, `mcLeave`, `mcDecline`, `mcSignal`, `mcSignalDel`. Live lists: `playing`, `together`, `callsMine`, `callPeers`, `callSignals`.
- **Memory only:** `macdb/store.js` keeps `playing/`, `together/` and `calls/` in memory only.
- **Bundle:** `vendor-src/firebase-entry.js` has the client calls, the stream watchdog, waking up, and retrying on 502/503/504.
- **Page:** `js/together.js` (`PatOS.together`), loaded once signed in, from `js/chat.js`.
- **UI:**
  - `js/apps/messages.js`: Playing Now, the call and Together buttons, the bands, the session sheet;
  - `js/apps/settings.js`: Privacy;
  - `js/gamecenter.js`: `PatOS.playingDetail`.

## Tests

- `test/unit/macdb-ops.test.js`: the three "(5.3 Together)" tests.
- `test/browser/together53.test.js`: Playing Now, a session, calls and the Gold Medal banner, with a fake PatOS Data.
