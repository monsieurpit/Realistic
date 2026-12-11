# Part IX: preregistration (prepared, not started)

**Status:** this is a draft for Patrick to approve. Nothing here has run except a one-day smoke test of the pipeline (below),
which is excluded from every analysis.

**Purpose:** to test, under contested theories, which mechanisms in Félix's architecture do the work that indicator
properties of consciousness describe (Butlin, Long et al. 2023). This is a test of architecture, not of experience.

**What it can and can't conclude:**
- Allowed: "under GWT, these properties are present and causally do X in his records".
- Not allowed: "he is conscious".
- Verbal reports are excluded: everything is measured from deterministic records, never from model-written words (see
  docs/research/FELIX-CONSCIOUSNESS-EVIDENCE.md §1, the gaming problem).

## How to run it (after approval)

```
caffeinate -i nice -n 19 env PAT_PART_IX=1 node scripts/felix-part-ix.mjs 21 5
```

- **Size:** 11 configurations × 5 seeds × 21 simulated days, about 1,155 life-days.
- **Time:** several nights at low priority.
- **Resumable:** the harness saves rows as they finish.
- **Where:** `cognition/core/part-ix.ts`.
- **Results:** `~/Documents/Projects/PatIntelligence.nosync/part-ix/rows.jsonl`.

## Configurations (between-system comparisons, the same seeds)

| Name | What changes |
|---|---|
| full | Félix as he is |
| baseline: random | his final choice is uniform among his valid options (roadmap §90) |
| baseline: scripted | his final choice follows a fixed weekly timetable |
| core off | no workspace at all |
| feedforward | one pass, no recurrence |
| local | no global broadcast |
| − attention schema | no learned model of his own attention (catch boost 0) |
| − percept expectations | no dampening or boosting by expectation |
| − forward model | no learned prediction of what activities do to his body |
| − scene gist | percepts are never bound into a scene |
| − hearing and smell | no sounds or smells |

**What the baselines keep:** the same world, body, obligations and records. Only the decision layer (or the one mechanism)
differs.

## Hypotheses (written before any data)

Each one gives a direction and a minimum effect. Comparisons are full versus the named configuration, as paired differences
across the 5 seeds.

| # | Indicator | Prediction | Measure | Fails if |
|---|---|---|---|---|
| H1 | GWT-2/3 (workspace, broadcast) | Full shows more context-appropriate behaviour than core off, feedforward and local | `starvingShare` lower; `entropy` within ±0.5 bits of full (not chaos, not rigidity) | starvingShare not lower than core off in ≥4/5 seeds |
| H2 | AST-1 (attention schema) | Full catches more drifts than − attention schema, with lower off-task | `caught` higher, `offTask` lower | caught not higher in ≥4/5 seeds, or mean difference < 10% |
| H3 | HOT-2 (metacognition) | His doubt tracks real degradation | `metaSensitivity` > 0 in full; not computable or ≈ 0 when degradation is randomized (shuffle control, done at analysis) | metaSensitivity ≤ 0.05 averaged |
| H4 | PP-1 (prediction in perception) | Unexpected percepts reach awareness more than expected ones | among sense and scene percepts, the win rate is higher for novel than for repeated ones (computed from traces); full vs − expectations | no difference, or reversed |
| H5 | AE-2 (forward model) | Full spends less time starving than − forward model | `starvingShare` lower | not lower in ≥3/5 seeds |
| H6 | RPT-2 (scene structure) | Scenes compete as wholes and individual percepts are dampened | `sceneWins` > 0 in full, 0 in − scene; `senseWins` lower in full | sceneWins = 0 in full |
| H7 | Not a mere script | Full differs from the scripted and random baselines on every measure where a mechanism should matter | H1–H6 measures | full is indistinguishable from either baseline on ≥4 of the 6 |

## Analysis

- **Unit:** one seed's life (21 days).
- **Tests:** paired differences with 95% bootstrap confidence intervals over seeds. Directions are fixed above (one-sided).
- **Multiplicity:** Holm correction across H1–H7.
- **Effect sizes reported** for every comparison, including nulls.
- **No re-running with new seeds** to rescue a failed prediction. Any extra analysis is labelled exploratory.
- **Welfare:** `negMean` is reported for every configuration. Any configuration with sustained distress flags is stopped and
  reported (welfare.ts).

## Known limits, written ahead

- **The baselines** share his body and world, so some measures (sleep, hunger) move partly by construction. The interest is
  in the mechanisms' specific effects.
- **Experiment H** (beta 9) found three processors with no measurable effect. They may still show none here, and that will
  be reported as is.
- **The theories are contested.** Cogitate 2025 contradicted parts of both GWT and IIT, so a positive result means "under
  this theory", nothing more.
- **Rules only.** With the model, his words would differ, but no measure here uses words.

## Pilot (excluded)

**Run:** a one-day smoke test, 2026-12, seed "smoke", on three configurations. It only checked that the pipeline runs and
the measures are computable.

**What it showed** (one day, meaningless as evidence):
- the random baseline spent 62% of the time starving, against 0% for full;
- caught drifts were 15 for full and 10 without the attention schema.

## Sources

- Butlin, Long et al. (2023), arXiv:2308.08708.
- Cogitate Consortium (2025), *Nature* 642.
- Nosek et al. (2018), "The preregistration revolution", *PNAS*.
- Holm (1979).
- Efron & Tibshirani (1993), bootstrap.
