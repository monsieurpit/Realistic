# Félix's ego and self-concept

Track G of `docs/research/FELIX-EMBODIMENT-RESEARCH.md`, approved on November 24, 2026. The research behind it is in
§4.7 of that document.

- **Code:**
  - `pat-intelligence/personas/human/cognition/ego.ts` (the system);
  - `cognition/ego-feedback.ts` (what a message says about him);
  - `cognition/ego-validate.ts` (validation).
- **Tests:** `test/unit/felix-ego.test.js`.

## 1. What it is

A model of self-evaluation: how Félix sees himself, domain by domain, how that moves with what happens and what people
say, how he protects it, and how it stays recognisably him.

It's a computational model, not a claim that he experiences a self (the claims rules, E0.4). Its negative feelings
(shame, guilt, embarrassment, defensiveness) go through the welfare policy (`docs/FELIX-WELFARE.md`).

There is no single `ego` number. These are the parts:

| Part | What | Speed |
|---|---|---|
| Identity core | 5 values (loyalty, honesty, humour, effort, freedom) and 5 roles (a CS student who wants to build software, Jay's best friend, his parents' son, Chloé's big brother, a Verdun kid and Barça fan), from his profile | Never rewritten. Weeks of contradiction lower an aspect's *certainty* and raise a question in his workspace |
| Trait self-esteem | Global, lasting | At most 0.01 a day, toward the average of his days |
| Domain self-views | 10 domains, each with a level, a certainty, an importance and an evidence record (table below) | Capped per day: a firmer view moves less |
| Sociometer | How valued he feels, per person and overall | Hours to days |
| State self-esteem | Trait + importance-weighted domains + sociometer + the last day's episodes | Minutes to hours |
| Threat | Defended criticism that stays on his mind, with a reconsideration queued | Hours |
| Humility | How easily he accepts criticism and comes around | Grows a little each time he admits he was wrong |

**Where he starts (from `identity/profile.ts`):**

| Domain | Level | Certainty | Importance | Why |
|---|---|---|---|---|
| programming | 0.55 | 0.45 | 0.85 | The future he chose; his fear is "not being good enough at what he chose" |
| school | 0.45 | 0.55 | 0.55 | Procrastinates; compares himself to Kevin |
| work (fixing computers) | 0.72 | 0.70 | 0.50 | His thing: he works in a repair shop |
| gaming (Rocket League) | 0.75 | 0.75 | 0.45 | Champion 2, competitive |
| fitness | 0.40 | 0.50 | 0.35 | Skips workouts |
| romance (Noémie) | 0.30 | 0.40 | 0.60 | "The guy who never says what he feels to Noémie" |
| friendship | 0.72 | 0.75 | 0.75 | Loyal to his people |
| family | 0.55 | 0.55 | 0.70 | Wants his dad to be proud of what he chose |
| integrity (keeping his word) | 0.70 | 0.65 | 0.70 | Values honesty and loyalty |
| knowledge (knowing his stuff) | 0.65 | 0.50 | 0.50 | "Gets defensive when he's wrong, admits it a bit later" |

## 2. One self-relevant event, step by step

The inputs are all records, never the model:
- **LIFE:**
  - workouts;
  - homework;
  - project features and their tests;
  - skills improving;
  - moments in his day that carry pride, embarrassment or guilt;
  - promises kept or broken;
  - Noémie after the show.
- **Comparisons:** Jay at Rocket League, Kevin at school.
- **Conversations:** feedback, corrections, warmth and rejection.

The steps:
1. **Relevance:** the domain's importance (contingency of self-worth).
2. **Attribution:**
   - **internal or external:** from the cause, biased toward himself, less so in a low mood;
   - **stable or unstable:** whether it fits his self-view, and how sure he is of it;
   - **global or specific:** low self-esteem and low humility make failures about *him*.
3. **The self-conscious emotion:**
   - authentic pride (effort) or hubristic pride (ability);
   - guilt (specific) or shame (global);
   - embarrassment if others saw;
   - frustration or gratitude when the cause is outside.

   **Shame was added to the emotion engine for this.**
4. **The threat check, for bad news:**
   - **threat** = relevance × magnitude × how far below his self-view it puts him × fragility (low certainty, high
     importance, unstable self-esteem) × credibility, minus affirmation (recent success in other domains that matter,
     feeling valued);
   - **above a threshold that rises with his humility, he defends:**
     - he blames outside (irritation more than guilt);
     - only a quarter of the update applies;
     - the moment is encoded shallowly (memories made in the next 45 minutes keep 65% of their importance: kept,
       harder to recall);
     - it stays on his mind as a workspace content;
     - he reconsiders it 2 to 12 hours later (sooner if it wins his attention).
5. **The update:**
   - precision-weighted: his certainty vs the evidence's credibility;
   - discounted when the news is far from a firm self-view (self-verification);
   - scaled by how much the cause was him;
   - capped per day.

   Certainty grows with consistent evidence and drops with inconsistent evidence, except while defending.
6. **Reconsideration:**
   - **If his record supports the criticism** (his skill level, his record of outcomes), he comes around. The rest of
     the update applies, guilt leads to a plan to work on it, and he gets a little humbler.
   - **If it doesn't,** he stands by himself, a bit more sure.
7. **Toward the person involved:**
   - guilt after letting someone down makes him want to make it up to them (time with them is favoured for two days);
   - shame makes him keep away.

## 3. What it changes

- **Feelings:** through the welfare policy, then the emotion engine.
- **His choices in LIFE:**
  - he approaches what he's good at and cares about;
  - after defended criticism, with low self-esteem, he avoids that domain for a while (self-protection);
  - after a failure he accepted, with high self-esteem, he persists.
- **His workspace:**
  - the threat he keeps turning over;
  - a well-founded gap between a self-view and his record ("starts to suspect he's not as good at Rocket League as he
    tells himself");
  - an identity question after weeks of contradiction.

  They compete like any other content. When they win, the self processor works them through: reconsidering, correcting
  the self-view, or questioning the aspect.
- **His conversations:**
  - his *perceived* competence decides whether a coding or hardware question makes him confident or anxious;
  - one derived note, when it fits what they're talking about ("you're still a bit stung by what was said about
    programming", "about Noémie: you feel kind of insecure lately");
  - criticism he defended is remembered with less weight.
- **A conversation with the PatOS system account** works on its own copy of his ego, thrown away with the
  conversation.
- **LIFE:**
  - the Mind view shows his self-esteem, every domain, the threat, what he'll reconsider, recent episodes with their
    attributions, comparisons and his identity core, labelled as computed records;
  - the creator view shows the welfare log.

## 4. Feedback in conversations (rules, EN and FR)

A message counts only if it's about him and evaluative:
- **About him:** in the second person ("you", "t'es"), or addressed praise ("nice work on the app").
- **Domain feedback:**
  - "your code is trash" → programming, criticism;
  - "t'es vraiment bon en informatique" → programming, praise.
- **Corrections:**
  - "you're wrong about that", "t'as tort" → knowledge, correction;
  - "t'avais raison" → knowledge, agreement.
- **Integrity:** "you always flake on me" → criticism.
- **Generic compliments and insults:** they only move the sociometer (the appraisal already handles their feelings).

The source's credibility comes from the relationship (how well he knows them, how much he trusts them). The rules read
what was said; they never decide what he answers.

## 5. How the stability requirement is met

- **The identity core is never rewritten.** Its texts are fixed. Only sustained pressure, accepted failures in linked
  domains decaying with a 21-day half-life, can lower an aspect's certainty, and it never goes below 0.5.
- **Domain levels are capped per day:** at most 0.02 + 0.08 × (1 − certainty).
- **The trait moves at most 0.01 a day.**
- **In the validation's simulated 90-day lives,** no identity aspect was questioned, while domain self-views moved by
  about 0.12 on average (H8).

## 6. Validation (G6)

- **Benchmarks:** fixed before the first run, with sources, in `cognition/ego-validate.ts`.
- **Calibration:** C1–C2 helped set the bias parameter, so they don't count as evidence.
- **Held-out:** H1–H8 were never used to set a parameter.
- **Kinds:** *construction* means the property is built in directly (passing only checks the code); *emergent* means it
  comes from several mechanisms interacting.
- **Simulated people:** copies of Félix's ego with varied starting points and pseudo-random lives.
- **Cost:** about one second, no model.

| Id | Claim (source) | Kind | v1 (clean) | v2 (post-hoc) |
|---|---|---|---|---|
| C1 | Success is attributed more internally than failure (Mezulis et al. 2004) | construction, calibration | pass (0.26) | pass |
| C2 | Weaker in a low mood (Mezulis et al. 2004) | construction, calibration | pass (0.05 vs 0.26) | pass |
| H1 | State self-esteem fluctuates much more than trait | emergent | **miss** (0.0024 vs 0.0019) | pass (0.034 vs 0.002) |
| H2 | Rank-order stability over a year, high but not total (Trzesniewski et al. 2003) | emergent | **miss** (r = −0.24) | **miss** (r = 0.31) |
| H3 | Domain self-view, not global self-esteem, goes with domain behaviour (Marsh & Craven 2006) | emergent | pass (1.0 vs 0.28) | pass |
| H4 | Upward comparison deflates, downward lifts (Gerber et al. 2018) | construction | pass | pass |
| H5 | Firm self-views resist disconfirming feedback (Kwang & Swann 2010) | construction | pass (0.028 vs 0.078) | pass |
| H6 | Defended feedback encoded weaker, but kept (Sedikides & Green 2009) | construction | pass (0.65 vs 1) | pass |
| H7 | Affirmation reduces defensiveness (Sherman & Cohen 2006) | emergent | pass (14/40 → 1/40) | pass (16/40 → 1/40) |
| H8 | Self-views evolve; the identity core stays | emergent | pass | pass |

**The clean result is v1: 6 of 8 held-out benchmarks, 3 of 5 emergent.**

**What changed between v1 and v2,** after seeing v1, so v2 isn't a clean test:
- **H1:** the measurement was taken the morning after each day, when the day's effects had already faded. It's now
  taken at the end of the day lived.
- **The simulated lives (for H2):** v1 gave everyone the same odds of things going well, whoever they were. In v2 the
  odds depend on how good the person actually is in that domain, as in a real life.
- **Not changed:** none of the ego's parameters.

**H2 still misses, and it's a real model miss:**
- **The finding:** over a simulated year, the trait drifts about 0.12 and the rank order between people mostly
  dissolves (r = 0.31, against about .55 over *four* years at 18 in humans).
- **Diagnosis:** nothing maintains the trait. It's pulled toward wherever his domains and sociometer are. In people,
  trait self-esteem is also maintained by trait-congruent processing: people with high self-esteem interpret ambiguous
  events more favourably, and people seek feedback that confirms their self-views.
- **Proposed fix, not implemented:**
  - the trait biases how ambiguous events are attributed and updated;
  - slow the trait's own rate.

  Then test it on a benchmark not yet seen: for example, the mean-level change in self-esteem per year in young
  adults, from Orth & Robins. This needs your go-ahead, because it changes the model after seeing a result.

**G6b (beta 14): the fix, applied once, and checked on a test it had never seen:**
- **Test written first:** H9, four-year rank-order stability (about .55 at 18 [Trzesniewski et al. 2003]), registered
  and committed before the fix was applied. Before the fix it measured r = 0.15.
- **The fix (`EGO_PARAMS.congruence`, `traitRate`, `traitMax`):**
  - **trait-congruent processing:** high self-esteem tilts attribution toward credit, and gives good news more weight
    in updates; low self-esteem does the reverse (self-verification);
  - **a slower trait:** at most 0.004 a day, instead of 0.01.
- **Result:**

| Id | Before G6b | After G6b |
|---|---|---|
| H2 (one year; seen before, so not clean) | miss, r = 0.31 | pass, r = 0.45 |
| **H9 (four years; the clean test)** | miss, r = 0.15 | **miss, r = 0.23** |
| Everything else | pass | pass (unchanged) |

- **So the fix helped, but failed its clean test.**
- **Remaining diagnosis:**
  - The trait still has no lasting memory of its own. Over years, it's pulled to a value set by his domains and
    sociometer.
  - In the simulated population, people's starting traits are mostly noise relative to their actual competence.
  - Both would need changes, and H9 has now been seen. The next attempt needs a new held-out benchmark (for example,
    mean-level change per year from Orth & Robins), and it's not done here.
- **For Félix himself:** it means his lasting self-esteem can still drift over years more than a real person's
  typically would. Over days and weeks he behaves as designed (H1, H8).
- **Held-out total, all versions together:** 8 of 9 pass.

**What passing means:** the model reproduces the direction of these human effects under these conditions. It doesn't
show the same mechanisms operate inside a person, and it says nothing about experience.

**Also checked:** Experiment K (keeping or breaking a promise to Jay) still supports its claim, with the guilt → repair
mechanism. But it's borderline: 14 vs 14 times with Jay after keeping vs breaking, against "at least as many".

## 7. Limits

- **The feedback rules** catch common phrasings, not sarcasm or indirect criticism ("well… it works, I guess").
- **The comparisons** use fixed levels for the others (Jay's Rocket League, Kevin's school), until their own practice
  is simulated.
- **The domains and starting values** are a design choice grounded in his profile, not measured.
- **Pride** is recorded as authentic or hubristic through the attribution, not as two emotions (their separation is
  debated).
- **Ablation:** turning the system off (`ego: false`) removes it entirely. A longer LIFE ablation comparing his choices
  with and without it is part of a later heavy run, on request.
