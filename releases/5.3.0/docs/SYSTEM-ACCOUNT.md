# The PatOS account (the system account)

One PatOS account is **PatOS** itself: its name shows as "PatOS" (not @patos) with a badge (a seal with a check mark, drawn in
code by `PatOS.systemBadge` in `js/account.js`). It can:

- **Message anyone without a request.** Its first message opens the chat at once, and nobody can decline it.
- **See every account** in Messages (All Accounts).
- **Ban and unban** (Messages › open a person › Ban, with a reason). A banned person sees "Your account has been banned" with
  the reason and can only log out. Their account can no longer send messages or save anything (the database refuses it, not
  just the app). They can make a new account. Unban gives them their account back.
- **Release the beta as a finished version** (Settings › Software Update › Release PatOS x.y.z), without a developer.
- **PatOS Commons (4.1):** it shows as **@PatOS** with the badge (people PatOS verified get the blue badge), and it owns
  **PatOS Official**, a public community made the first time the account signs in (`comEnsureOfficial`). Its id
  `patos-official`, and its name in any spelling, are kept for the system account by `firestore.rules`, so nobody can make a
  community that passes for it; the badge is shown from the id, never from the name. It is always first in Discover.

## Security: why nobody else can become it

- Being PatOS is not about the name. It is the account whose id is in the database document `config/system`, and **no app,
  account or person can write that document**: only the Firebase console can (see `firestore.rules`). So even someone who
  grabbed the name "patos" first would get nothing.
- Every power is checked by the database rules (`firestore.rules`) or by PatOS's server (`admin-server.js`), never only by
  the app, so a modified PatOS page can't fake it.
- Releasing asks for the password again, and the server only accepts a sign-in made in the last 5 minutes, checked against
  Google's signature.
- The account must have a password of at least 14 characters. Don't use it on shared devices, and keep a lock password on
  your PatOS (Settings › Privacy & Security).

## Set it up (once)

1. **Publish the new rules.** Firebase console › Firestore Database › Rules: replace everything with `firestore.rules` and press
   Publish. (Bans and the PatOS account only work with these rules.)
2. **Make the account.** In PatOS: Settings › Account › Create Account, username `PatOS` (it is saved as `patos`, and shown as
   PatOS), with a long password.
3. **Make it the system account.** Settings › Account now shows "Make this the PatOS system account" with its id and a Copy
   button. In the Firebase console: Firestore Database › Start collection › Collection ID `config` › Document ID `system` ›
   field `uid`, type string, value: the id you copied › Save.
4. Restart PatOS. Settings › Account says "PatOS system account", with the badge.

If someone else already took the name "patos": delete that account in the Firebase console (Authentication) and its
`usernames/patos` document, then do step 2.

## Releasing from PatOS (GitHub)

A release is a commit to the repository on GitHub (`updates.json` without the beta number, and `js/version.js`), and
Railway deploys it like any other change (a few minutes). The server needs a GitHub token for that:

1. github.com › Settings › Developer settings › Fine-grained tokens › Generate new token. Repository access: **only** this
   repository. Permissions: **Contents: Read and write** (nothing else). Pick an expiration.
2. Railway › your service › Variables: `GITHUB_TOKEN` = the token. Optional: `GITHUB_BRANCHES` = the branches to release on,
   separated by commas (the default is the repository's default branch; use the branch Railway deploys).
3. Redeploy. Settings › Software Update › Release PatOS x.y.z is now enabled for the PatOS account.

Before the next beta starts, the released version is frozen in `releases/<version>/` (`node scripts/freeze-release.js`);
`node build.js` refuses to build a new beta until that is done, so it can't be forgotten.

## Tests

`test/cloud/rules.test.js` (nobody can make themselves PatOS, no-request messages, can't be declined, bans block writing) and
`test/cloud/accounts.test.js` (the whole thing in real PatOS pages), against the Firebase emulator; `test/unit/admin-server.test.js`
(forged, expired, other-project and old sign-ins are refused; only the PatOS account can release; the GitHub commit).

## The Gold Medal (5.3.0 beta 5)

The system account can give the **Gold Medal** to one person: the #1 PatOS Player.

- **Giving it:** in Messages, open a chat with the person, then More (⋯) › **Give Gold Medal**. Only one person holds it at a time. Giving it to someone else moves it (PatOS asks first). **Take Back Gold Medal** removes it.
- **What everyone sees:** a gold medal drawn by PatOS (`PatOS.medalBadge`, flat colours, no image or emoji) next to the person's name in Messages and Commons. A chat with them shows "@name is the #1 PatOS Player". The holder gets a notification when they receive it.
- **Its permission:** the holder can write messages of up to 4,000 characters instead of 2,000. PatOS Data checks this on every send and edit. While the Mac is away, messages travel through Firestore, which allows 2,000 at most, so a longer message waits on the device until the Mac is back.
- **Live, no restart:** it is one record in PatOS Data (`medal/top`: `{ uid, username, at, by }`, saved in `Shared/Other.json`). Every page subscribes to the `medal` live list, so the medal appears, moves or disappears within a second, without restarting PatOS.
- **Which versions show it:** the code that draws the medal is new in 5.3.0 beta 5. A device needs that code once (one restart to beta 5 or later, or 5.3.0 when it is released). The frozen 5.2.0 release can't draw it. After that, every change to who holds it is live.
- **Code:**
  - server: `macdb/ops.js` (`giveMedal`, `medalOf`, `maxText`, and the `medal` live list);
  - client: `vendor-src/firebase-entry.js` (`listenMedal`, `giveMedal`), `js/account.js` (`medal`, `hasMedal`, `maxText`, `giveMedal`, `PatOS.medalBadge`), `js/apps/messages.js` and `js/apps/commons.js`.
- **Tests:** `test/unit/macdb-ops.test.js`, "(5.3) the Gold Medal".
