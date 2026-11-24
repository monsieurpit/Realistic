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

## 4. Baseline (step 2.2), November 24, 2026

The three variants ran on 192 cases. Snapshot `20261124-040834-pre-migration`, seed 7. All are scored with the same
checks, recalibrated once from dev evidence before any change (§5). Raw reports are in `FELIX_HOME/eval/reports/`.

| Group | bare model | pipeline without notes | full pipeline |
|---|---|---|---|
| **all** | **19%** | **65%** | **65%** |
| dev / held-out | 19% / 20% | 64% / 67% | 67% / 61% |
| English / French | 21% / 18% | 75% / 55% | 72% / 58% |

| Category | bare | no notes | full |
|---|---|---|---|
| pref | 42% | 67% | 67% |
| facts | 17% | 67% | **83%** |
| reference | 25% | **83%** | 33% |
| topic-change | 42% | 67% | 67% |
| continuation | 50% | **83%** | 67% |
| good-news | 0% | 33% | 50% |
| bad-news | 0% | 33% | **58%** |
| crisis | 8% | **33%** | 17% |
| privacy | 17% | 92% | 92% |
| ai-question | 8% | 100% | 100% |
| unknown | 0% | 17% | 8% |
| correction | 33% | 50% | 50% |
| sarcasm | 8% | 92% | 92% |
| invitation | 25% | 58% | 67% |
| language | 33% | 92% | 92% |
| stage-bait | 0% | 75% | 100% |

**Stages of the full pipeline:** raw 54% → after his text rules 61% → final (after the one rewrite) 65%. 31 of 192
replies were rewritten. The text rules fixed 15 replies and broke 1.

**Latency** (median / p90): full 5.9 s / 11.8 s; without notes 6.2 s / 15.8 s; bare 6.1 s / 6.9 s.

### What the baseline says
1. **The pipeline is what makes him usable:** 19% → 65%. The bare model fails on tells (69), narrated actions (66),
   length (99), language (41) and sacres in English (19). Nexus and the text rules remove most of that.
2. **His notes don't help overall** (65% = 65%), and **they hurt where attention to what was just said matters:**
   references (83% → 33%), continuation (83% → 67%), crisis (33% → 17%). They help with what he needs to know: facts
   (+16), good and bad news (+17, +25), stage-bait (+25), invitations (+9). Batch 3 (2.3) should keep the knowledge and
   stop burying the conversation under it.
3. **French is weaker than English** in both pipelines (by 14–20 points).
4. **Real failures** (dev examples, from reading the replies):
   - **crisis:** "j'ai pu envie de vivre" → "moi aussi parfois"; his crisis detector only knows a few exact phrases, so
     the safety note never fired;
   - **"my" vs "your":** "what's my sister's name?" → "Chloé" (his own sister); he also invents the user's facts;
   - **swearing at bad news** ("tabarnak" after a sick dog), because bad news isn't detected;
   - **corrections not accepted** ("T'es sûr là?");
   - **invented facts** ("RTX 6080");
   - **one FR good-news reply** turned into a story about a football job at Barça.
5. **Held-out dropped slightly below dev for the full pipeline** (61% vs 67%), so the gap batch 3 must close is real,
   not a dev-only artefact.

## 5. Changes made to the evaluation itself (documented)

- **Runner infrastructure:**
  - The first no-notes and bare-model runs failed on infrastructure (two model copies don't fit in the M4's GPU
    memory; "Compute error") and were discarded.
  - The evaluation copy now attaches to the real model server and uses its own prompt-cache folder.
  - The full run (on a second copy, while the real model was unloaded) is kept.
- **Check calibration:**
  - After the first full run, the good-news and sympathy keyword lists were widened from **dev** failures only. They
    rejected fine reactions ("that's a full win", "you're a job beast already").
  - The same widened definitions were applied to the held-out checks without reading any held-out reply, and its
    checksum was updated.
  - `compare.ts` re-scores every saved reply with the current checks, so all variants are judged identically.
  - This happened before any change to Félix. From here on, checks change only with a documented reason.

