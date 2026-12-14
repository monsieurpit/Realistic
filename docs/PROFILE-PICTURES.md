# Profile pictures and the Game Overlay (5.2)

## Profile pictures
Your picture replaces the letter in your avatar everywhere in PatOS, and everyone who sees you gets it within seconds.

The code:
- `js/avatars.js`: the cache, the live updates and the resizing (`PatOS.avatars`).
- `js/apps/messages.js` (`picSheet`): the picker in Messages.
- `js/avatarcard.js`: the card shown after the update.
- `macdb/ops.js`: the server side (`avatarSet`, `avatarsOf`, and the `avatars` live list).

### Choosing a picture
- **In Messages:** press your picture next to your name in the toolbar. The **Profile Picture** sheet offers:
  - Take a Selfie (the front camera, mirrored, with Retake and Use Photo);
  - Choose from PatOS Photos (every picture in your files, newest first);
  - Import from Computer (any image file);
  - Use Default Picture (your letter, as before).
- **After the update:** everyone signed in to a PatOS account gets the **Choose Your Profile Picture** card once.
  - It can't be skipped: there is no close button, and Esc, clicks outside it and global shortcuts do nothing. Focus stays inside it.
  - Choose Profile Picture shows the same four choices, so Use Default Picture always gets you out in one click.
  - It only appears when PatOS Data answers. With the Mac away the choice couldn't be saved, so it asks at the next sign-in.
  - Accounts that already have a picture (from another device) never see it.
  - It waits for the setup assistant to finish, and doesn't appear while a Show Me guide is recording.
  - The choice is remembered on the device (`patos.avatarChosen` in localStorage, per account).

### Where it shows
- Messages: the chat list, the chat header, messages in groups, the members list, the Weekly Cup and the toolbar.
- Games: the player button and the leaderboards (`ui.avatar(name, uid)`).
- Settings: the account card and the Me pane.
- The lock screen.
- The Game Overlay's chat list.

Every avatar element made with `PatOS.avatars.apply(el, uid)` gets an `<img class="av-pic">` over its letter. The letter and its color stay underneath, so nothing changes for people without a picture. Avatar elements also carry `translate="no"`: before this, a lone "L" or "H" letter was translated in French as "Min" or "Max" (the Weather high and low).

### Size and storage
- A picture is cut to the middle square and saved as a JPEG of at most 40,000 characters (256 px, or smaller until it fits).
- Pictures are stored in PatOS Data, in `profiles/<uid>` (`avatar`, `avatarAt`).
- Pictures already seen are kept on the device (`patos.avatars` in localStorage, up to 120 people), so they show at once, also offline.

### Server (`macdb/ops.js`)
- `avatarSet(img)`: you can set or remove only your own picture; the PatOS account can also remove anyone's. Only `data:image/(jpeg|webp|png);base64,…` up to 40,000 characters is accepted. `profileSet` keeps the picture when the bio changes.
- `avatarsOf(uids)` returns `{ uid: { img, at } }` (at most 500 people).
- The live list `avatars(uids)` sends `{ id, img, at }` for everyone in the list who has a picture. A picture that disappears from the list means it was removed.

## Game Overlay
Alt+G in any game (Games, Orb Runner, Chess, Slither, Solitaire, Sudoku and the other apps filed under games) pauses it and opens a panel over its window. The code is in `js/gameoverlay.js`, loaded the first time it's used.

The panel has:
- **This Week:** your best this week in that game, and where your friends stand on the week's board.
- **Messages:** your 6 latest chats (the PatOS account is left out), each with a one-line reply and **Challenge with your best**.
- **Open Messages** and **Back to Game**. Esc or Alt+G also closes it.

Alt+G does nothing outside a game. Signed out, the Messages part says to sign in.

## Tests
- `test/browser/avatars52.test.js`: importing from the computer, PatOS Photos, live updates from friends, Use Default Picture, Settings, the lock screen and the required card.
- `test/browser/gameoverlay52.test.js`
- `test/unit/macdb-ops.test.js` (profile pictures)
