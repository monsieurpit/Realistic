# Félix: Phase 4, predictive world model (PatOS 4.5.0 beta 11)

Written for: Patrick and future readers of the research. Numbers are in [results/latest.md](results/latest.md).

## What was built

`pat-intelligence/personas/human/cognition/predict.ts`: one predictor, with models kept in `life.db › predict`.

| Model | He predicts | His first guess (prior) |
|---|---|---|
| `travel:<route>` | how long a trip takes | the nominal time, what the map says |
| `enjoy:<activity>` | how good it will feel (−1…1) | optimistic: its usual feel, plus 0.25 for the impact bias (Wilson & Gilbert: people overestimate how good things will feel), plus how much he loves that kind of thing |
| `task:sessions` | how many study sessions an assignment needs | 1.5, the planning fallacy (Buehler et al.: people underestimate) |
| `self:workout` | whether he'll actually train tonight | his self-belief (Phase 3) |
| `social:noemie-talk` | whether he'll talk to Noémie at her show | from his expectation before it |

**How each model learns:**
- Each model is a mean and a variance, updated like a one-dimensional Kalman filter. Early errors teach a lot and later
  ones less, and a little process noise keeps him able to learn if the world changes.
- **Surprise** = |error| / √(his uncertainty + the outcome's noise).
- A surprise of at least 1.5 becomes an `expectation` content ("The trip took 14 minutes longer than he expected",
  "not as good as he thought it would be") that competes for his workspace. If it wins: disappointment and frustration,
  or a pleasant surprise, plus attention and memory, like any content.

**The world got real variability, so there's something to learn:**
- The metro stops now and then (+15 min) and trips vary by ±3 min. He arrives when the *real* trip ends.
- Enjoyment depends on what happens during the activity, on repetition, and on a little noise.
- A study session gets a quarter to a half of an assignment done.

**Unfinished work counts as evidence:** a handed-in assignment teaches him what it *would* have taken (sessions ÷
progress).

**What he learned feeds his decisions:** LIFE scores trips with his *expected* travel time, and fun or social things with
his *learned* enjoyment relative to his prior. Homework urgency scales with how much work he *expects* is left.

**Predictions stay predictions:** they're kept in the predictor's log, never in his memory as events (tested).

## Results (Experiment F, 28 days, learning vs priors kept forever)

Supported.
- **Enjoyment forecasts:** he starts with the impact bias. Without learning, his forecasts stay too optimistic by 0.34 in
  the second half. With learning the bias goes to about 0, and the error is 0.08 against 0.34.
- **Homework:** from a prior of 1.5 sessions to 2.7 expected, with actual 2–3.3. The planning fallacy is mostly
  corrected.
- **Choices:** with learning, he chose fun activities a bit less (28 vs 32 in the second half). His expectations
  deflated toward what those activities actually gave him.
- **Surprises:** 12 prediction errors won his workspace.
- **Travel: no meaningful effect.** The nominal times were already almost unbiased on average (0.30 min without learning,
  0.27 with). The metro stops are rare and large, so they surprise him without moving the mean much. That's a fair
  negative result: learning only matters where the prior is wrong.

Changes to earlier results, all reported in `results/latest.md`:
- **E (self-model):** with the world's new variability, it now holds in 2 of 3 replications, and the aware run is more
  accurate in all three (0.11 vs 0.21, 0.07 vs 0.17, 0.15 vs 0.19).
- **A, C, D, M:** still supported.

## What this does not show
- **The simplest case of predictive processing:** stationary, one level, a mean per key. Predictive processing
  proper is hierarchical (predictions about predictions, precision that is itself learned), and his models don't use
  context (time of day, weather) yet.
- **Designed variability:** the world's noise was designed for these tests.
- **A running average learns the same numbers:** what the architecture adds is that big errors compete for his workspace
  and change his feelings, attention and plans, and that learned expectations change what he chooses.
- **Literature-inspired priors:** the impact bias and planning fallacy are real, but their sizes here are chosen.
