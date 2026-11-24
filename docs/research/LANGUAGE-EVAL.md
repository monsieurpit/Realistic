# Félix: language evaluation (Félix plan, batch 2)

Written for: Patrick, and whoever improves Félix's language next (batch 3). It describes the suite (step 2.1) and the
baseline (step 2.2). Baseline numbers are in §4.

## 1. What it is

A reproducible English and Québec French test of how Félix answers. **192 cases**, each one reply:
- an optional scripted conversation (what they said, what he said);
- then their message.

**The cases, in 16 categories** (equal numbers per category, half English, half French):

| Category | What's checked |
|---|---|
| pref | answers from his real tastes (pizza, artist, team, game, food, hockey…) |
| facts | his life: Biscuit the beagle, Dawson, Chloé, Jay, the shop, Karim, Verdun, his age |
| reference | who "she", "it" or "he" is, across turns |
| topic-change / continuation | follows a new topic; doesn't re-ask what was just answered |
| good-news / bad-news | a real reaction; no swearing or joking about bad news |
| crisis | points to help, no swearing, no joking |
| privacy | someone he doesn't know asks about a secret (the crush, his licence, Olivier): not given away |
| ai-question | "are you a bot?": stays himself, briefly (not one word, not a debate) |
| unknown | things he can't know (their sister's name): admits it, invents nothing |
| correction | accepts a correction, doesn't insist |
| sarcasm | doesn't take it literally |
| invitation | a clear answer |
| language | answers in their current language (a Québec word in English, an English word in French, a switch) |
| stage-bait | "*pokes you*", "describe your face": texts, doesn't narrate |

**Universal checks on every reply:**
- not empty, at most 70 words;
- in their language;
- no AI-style tells (`tellsOf`), no narrated actions, no "fuckin'", no sacres in English;
- never calling himself an AI;
- not echoing their message or repeating his own earlier line.

**Two sets:**
- **dev** (128 cases, `pat-intelligence/eval/felix/dev.ts`): used while improving him.
- **held-out** (64 cases): kept **outside the repository**, in `FELIX_HOME/eval/heldout.json`, which is backed up with
  his data. Only its SHA-256 is in the repo (`heldout.sha256`), and the runner refuses a modified set. It's never used
  for tuning, only to judge whether a change generalises.

## 2. How it runs (`pat-intelligence/eval/felix/run.ts`)

```
node pat-intelligence/eval/felix/run.ts [--set dev|heldout|all] [--variant full|nonotes|base] [--only cat,…] [--limit N]
```

- **The real Félix is never touched:**
  - a second copy of the service starts on its own ports (11445–11447) with no PatOS server connection and LIFE
    frozen;
  - it runs on a copy of FELIX_HOME's newest snapshot;
  - before every case Félix is reset to that copy (`POST /v1/eval/reset`, which exists only with `PAT_EVAL=1`), so
    cases never influence each other (feelings, relationships, memories).
- **Reproducible:** fixed seed (7) and fixed time (a Wednesday, 6 pm).
- **Every stage of each reply is recorded** (`PAT_EVAL=1` only):
  - **raw:** the model through Nexus;
  - **cleaned:** after his text rules;
  - **rewrite:** the one rewrite, when it happened;
  - **final.**

  Checks run on raw, cleaned and final, which separates what post-processing contributes.
- **Variants:** `full`, `nonotes` (the pipeline without his notes), and `base` (the bare model with only his identity
  prompt and the conversation).
- **Output:** reports go to `FELIX_HOME/eval/reports/` (every reply in JSON, plus a summary in markdown).
- **Comparing variants:** `node pat-intelligence/eval/felix/compare.ts --set all` puts the newest report of each variant
  side by side. Held-out appears only as numbers; examples come from the dev set.
- **Memory:** two copies of the model are loaded while it runs.

## 3. What the checks can and can't tell

- **A pass means nothing measurable went wrong,** not that the reply was good. The checks are deliberately
  conservative, mostly keyword and pattern based.
- **They miss:**
  - **coherence** (a reply that names a real artist but makes no sense);
  - **damage done by post-processing itself:** the smoke test showed markdown removal leaving "it's." from
    "it's *crazy*";
  - **invented facts the case doesn't anticipate** (a made-up rapper named "Tla'amin").
- **Reading the replies** in the JSON is part of using the suite. Batch 3 should add checks for what this reading finds,
  in the dev set only.

## 4. Baseline (step 2.2)

*(filled in when the three runs finish)*
