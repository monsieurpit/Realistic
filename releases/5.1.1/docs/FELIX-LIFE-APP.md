# LIFE: the window into Félix's world (plan batch 7)

Written for: Patrick (the LIFE app is for the PatOS system account only). The code is in `js/apps/life.js` (the app)
and `pat-intelligence/personas/human/life/views.ts` (the data).

## The views (7.1, 7.3)

| View | What it shows |
|---|---|
| Now | What he's doing, his needs, emotions, plans, mind, goals, last decisions |
| Map | Verdun (or everything): places coloured by open, closed now or closed for a reason, with their signs; the green and orange lines; where Félix is; where the others are in their week |
| World | The weather and season, what's going on (events, with 🔒 for private ones), prices, and the world's latest changes, each marked 👁 if he noticed it |
| People | Each character's week, mood, stress, closeness and trust toward him, what they know (seen or told), their memories of him; his commitments |
| Two timelines | One day side by side: what happened in the world, and what he experienced (perceived, told, felt, dreamt) |
| Mind | What he's wondering about, his life story week by week, what he's learned works, his "what if"s, his dreams as he remembers them (never the originals), his track record reading people |
| His day, Memories | As before |
| Body | His body, an illness if he has one, his skills, what he's noticed about himself |
| Computer | His projects, files, recent activity |
| Creator | What the world refused and why, the World Persona's calls, counts |

- **A tab appears only once that part of his life exists.**

## Watching never changes him (7.4)

- **Every view only reads.** A test opens all of them and checks that his state, commitments, questions, memories,
  feelings, events, state-change log, world and experiences are byte-for-byte unchanged.
- **A leak was found and fixed:** the Now view used to make plan commitments while reading them.

## French (7.2), `translate.ts`

- **The records stay canonical English.**
- **What LIFE shows in French** is translated once by the model, in Québec French, cached by text hash in
  `FELIX_HOME/translations.json`, and never written back.
- **Until a text is translated, the English shows.** Translating happens only while his life is already running with
  the model, 4 texts at a time.

## Deployment

- **The relay (`pat-relay.js`) needs a redeploy** on Railway for the new views and the language parameter (and for
  "stopped typing", batch 10).
