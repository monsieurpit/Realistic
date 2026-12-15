# This Week and the Weekly Cup (5.2)

Leaderboards that start over every Monday, and a weekly competition inside every Messages chat. The code is in `js/gamecenter.js` (the weeks and boards), `js/apps/games.js` (the This Week switch) and `js/apps/messages.js` (`cupSheet`).

## This Week
- Every game with a leaderboard (2048, Snake, Breakout, Orb Runner, Slither) also posts to a board for the week: `<game>-w<year><week>`, for example `orbrunner-w202651`.
- Weeks are ISO weeks, Monday to Sunday, in local time (`PatOS.gc.weekOf(date)` → `{ id, start, ends }`).
- A score goes on the week's board when it beats your best of the week (`gcWeekBest`, synced like the other game stats). Your all-time best is unchanged.
- **Games › Leaderboards** opens on **This Week**, with "A new week starts in N days". **All Time** shows the boards as before. The Daily board has no week switch.

## The Weekly Cup
- In Messages, the trophy button in a group chat, or in a chat with a person, opens the Cup for the people in that chat. The PatOS account is never counted.
- For each game, the people in the chat are ranked on this week's board. First place gets 3 points, second 2 and third 1. Most points wins; a tie goes to whoever has more first places.
- The sheet shows:
  - when the week ends;
  - last week's champion (the same rules on last week's boards);
  - the standings;
  - each game's top 5, with **Play Game**.

  The footer has **Send a Challenge** (the existing challenge card) and **Done**.
- Only the people in the chat are counted, never anyone else on the board.

## Server
No server change. A board is any name matching `/^[a-z0-9-]{1,40}$/` (`macdb/ops.js`), and the Cup reads it with `scoreOf(board, uids)`: one read per game, two weeks at a time.

## API (`PatOS.gc`)
- `weekOf(date)`
- `weekBoard(game, back)`: `back` = 1 for last week
- `weekBest(game)`
- `boardGames()`
- `scoresOf(board, uids)`
- `cup(uids, back)` → `{ week, games: [{ game, name, app, list }], standings: [{ uid, username, points, firsts }] }`

## Tests
`test/browser/weekly52.test.js` covers:
- ISO weeks, including a year with 53 weeks;
- weekly posting, where a lower score posts nothing;
- Cup points and the tie rule;
- only chat members counted;
- the sheet, with last week's champion and Play;
- This Week and All Time in Games.
