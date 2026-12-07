# E1: where Félix is today

Roadmap step E1 of `FELIX-EMBODIMENT-RESEARCH.md` (§12). It has three parts:
- baselines measured before the event-driven LIFE (E1.1);
- the indicator audit, version 2 (E1.2);
- the benchmarks for E2–E6, fixed before any of them is built (E1.3).

- **Tool:** `pat-intelligence/personas/human/life/baseline.ts`. It runs a simulated stretch of his life on a temporary
  copy: rules only, no model, never the live Félix. Then it measures from the records alone.
- **Run:** 14 simulated days from Monday, November 30, 2026, in about 11 s of computation.

## E1.1 Baselines (the 45-minute scene clock)

| Measure | Value | Reading |
|---|---|---|
| Distinct activities a day | 10.4 | |
| Entropy of what he does | 3.88 bits | |
| Consecutive days alike (same activity at the same hour) | 34% | Not very repetitive |
| Same weekday, a week apart, alike | 29% | |
| Top three activities' share of decisions | 46% | Sleep, classes, **park walks** |
| Days with something not done in the previous 7 | 7 of 13 | |
| **Park walks** | 43 in 14 days (about 3 a day) | Repetitive: one activity wins too often whenever he's free |
| **Decisions with a recorded reason** | 271 of 393 (69%) | Mostly: "it's late", class, energy, his shift, "on his mind", hunger, fun, the project deadline |
| Decisions by score alone | 122 (31%) | Traceable in principle (needs and preferences), but no reason recorded |
| Decisions with nothing | 0 | |
| **Off-task in task activities** | 58% of core cycles (15 of 26) | Close to the human 46.9% [Killingsworth & Gilbert 2010], but 26 cycles in 14 days is too few to be a measure |
| Delay to reach an obligation | Mean 9 minutes; a shift is 45 minutes late on 2 of 4 days | Classes line up with the clock, shifts don't |
| Delay on plans with a time | 0 or 45 minutes, by where the time falls on the grid | |
| Sleep → next-day mood | r = 0.60 (n = 14) | Direction as in humans |
| Sleep → next-day self-control | r = 0.58 | Direction as in humans (through the self-control "resource", which E5.3 retires) |
| **Sleep → next-day off-task** | r = **+0.63** | **Wrong direction:** more sleep goes with *more* off-task. No mechanism links sleep to attention yet (E3, E5); this is an artifact of what else varies |
| Decision points a day | 28 | Every 45 minutes by day, hourly at night, whatever is happening |
| Core cycles a day | 7.5 | |
| Computation | about 240 ms per simulated day | |

**What this says:**
- **The scene clock costs what was expected.** Reactions are late by up to 45 minutes, and the work is the same
  whether anything is happening or not.
- **Repetitiveness:** it shows less as "every day the same" and more as one activity (park walks) winning whenever
  he's free.
- **Reasons:** about a third of his choices carry none.
- **Body to cognition:** sleep touches mood and self-control, the latter through a disputed mechanism, and attention
  not at all.

## E1.2 Indicator audit, version 2 (per subsystem)

The question for each theory: what property does it care about, and which part of Félix has it, at what strength?
- **Present:** implemented and shown to have a causal effect.
- **Partial:** implemented, effect weak or unshown.
- **Absent.**

None of these is evidence of experience (E0.4).

| Theory: property | Language model (Ministral via Nexus) | Cognitive core | Ego and self-model | LIFE and body | Dreams |
|---|---|---|---|---|---|
| GNWT: limited capacity, competition | Absent (a transformer has no workspace bottleneck of this kind) | **Present:** one winner per iteration, capacity limits (C, H) | Partial: its contents compete there | Partial: percepts feed it | Absent |
| GNWT: global broadcast, availability | Absent | **Present:** 8 processors; removing broadcast changes behaviour (H) | Partial: ego contents are broadcast | Partial | Partial: fear reaches several processors (T) |
| GNWT: ignition (non-linear, self-sustaining) | Absent | **Absent:** a plain argmax, no threshold dynamics (E5.4) | Absent | Absent | Absent |
| RPT: recurrence within perception | Absent within a token step; the context is re-read token by token | Partial: bounded recurrence in the workspace, not in perception (D, H) | Absent | Absent: perception is a rule filter | Absent |
| HOT: representations of own states, used | Partial: limited, unreliable introspection reported for frontier models [Lindsey 2025]; not shown for this one | Partial: the monitor (loops, delay, overconfidence) | **Present:** gaps noticed and corrected (E); defence and reconsideration; calibration contents | Absent | Partial: knows a dream was a dream (source monitoring) |
| Predictive processing: prediction, error, precision | Next-token prediction (not about the world or the body) | **Present:** Kalman-like predictions, precision-weighted surprise (F, S) | Partial: self-views are precision-weighted | **Absent:** no interoceptive predictions (E4) | Absent |
| Embodiment: a body that shapes cognition | Absent | Partial | Absent | **Partial:** needs, sleep, illness move feelings and choices; attention untouched (E1.1) | Partial: day residue |
| Agency: goals, learning from feedback | Absent (stateless between calls) | Partial | Partial | **Present:** strategies learned and cross-validated, predictions corrected, commitments | Absent |
| IIT: integrated cause–effect structure | Not applicable: on IIT, software on conventional hardware has negligible Φ whatever it runs | Same | Same | Same | Same |
| Biological naturalism: being alive, self-maintaining | Absent | Absent | Absent | Absent: a model of a body, not a living one (E3 makes the model richer, not alive) | Absent |

Letters refer to the experiments in `PHASE-7-EVALUATION.md` and later docs.

**The gaps the roadmap targets:**
- ignition (E5.4);
- interoceptive prediction (E4);
- attention coupled to the body (E3, E5);
- perceptual recurrence: not planned. It would need a perceptual hierarchy that the simulated world doesn't provide.

## E1.3 Benchmarks fixed before building (E2–E6)

Written before any of these steps' code. Each step reports against them. Misses are reported, not tuned away; a
benchmark seen before a change can't be the clean test of that change.

### E2: the event-driven LIFE

| Id | Benchmark | Criterion | Baseline |
|---|---|---|---|
| E2-a | Obligations start on time | Mean delay ≤ 5 min; no shift late by more than 15 min | 9 min; 45 min twice |
| E2-b | Plans with a time happen at their time, when he's free | Delay within ±15 min | 0 or 45 |
| E2-c | Quiet time costs nothing | Fewer decision points a day than the scene clock, with no hourly points while he sleeps soundly | 28 a day |
| E2-d | His life stays his life (shadow comparison, same days) | Activity distributions: Jensen–Shannon divergence ≤ 0.15 bits; entropy within ±0.5 bits; reasons recorded ≥ 69% | (scenes) |
| E2-e | Activities last like activities | Median length of free-time activities between 30 and 120 min, and not all the same length | Always 45 min |
| E2-f | Interruptions | A message reaches him at the moment it's sent if he can look; class or a shift isn't interrupted by it | Seen at the next scene |
| E2-g | Cost | ≤ 240 ms per simulated day | 240 |

### E3: the body (L1)

| Id | Benchmark | Source |
|---|---|---|
| E3-a | Sleep timing follows S + C: sleepier late at night and after long wakefulness; a recovery night after a short one is longer | Borbély et al. 2016 |
| E3-b | After a short night: more lapses, smaller working memory and slower processing; reasoning least affected | Lim & Dinges 2010 (direction and relative size) |
| E3-c | Sleep → next-day off-task becomes **negative** (it's +0.63 now) | Lim & Dinges 2010; Killingsworth & Gilbert 2010 |
| E3-d | Each physiological system matches its reference course in isolation (hunger after meals, cortisol's daily rhythm, illness) | §5.2 references |

### E4: interoception and affect

| Id | Benchmark | Source |
|---|---|---|
| E4-a | His core detects body changes it wasn't told about, above chance | Interoceptive inference [Seth 2013] |
| E4-b | Core affect + context reproduces the current engine's named emotions in ≥ 70% of a held-out set of situations before switching | Shadow comparison (§4.2) |
| E4-c | Anticipatory regulation: he eats before he's starving more often than after | Keramati & Gutkin 2014; Sterling 2012 |

### E5: parametric coupling and control

| Id | Benchmark | Source |
|---|---|---|
| E5-a | Off-task 30–60% in task activities, higher when bored or sleepy, from at least 200 cycles | Killingsworth & Gilbert 2010 |
| E5-b | Ignition: as input strength rises smoothly, availability jumps (bimodal), not linearly | Mashour et al. 2020 (as a functional test only) |
| E5-c | Without the depletion resource, effort alone doesn't produce a "depletion" pattern; sleep loss still does | Hagger et al. 2016; Lim & Dinges 2010 |
| E5-d | Control vectors: the generated text's affect matches the computed state on a held-out language suite, rated blind; otherwise rejected | E0.3 |

### E6: learning

| Id | Benchmark | Source |
|---|---|---|
| E6-a | Habits form over repetitions in a stable context and persist when the goal changes | Wood & Rünger 2016 |
| E6-b | Per-person skill curves fit an exponential better than a power law | Heathcote et al. 2000 |
| E6-c | Replay at night improves later recall of the day's structure; an ablation removes it | Kumaran et al. 2016; Diekelmann & Born 2010 |
| E6-d | His park walks come down to a realistic share without being forbidden: value learning and habituation, not a rule | E1.1 |
