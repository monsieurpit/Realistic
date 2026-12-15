# Félix: Phase 7, scientific evaluation (PatOS 4.5.0 beta 14)

Written for: Patrick and future readers of the research. Run everything with
`node pat-intelligence/scripts/felix-experiments.ts` (about 80 s, no model).
- `results/latest.md` and `latest.json` hold the numbers.
- `results/history.jsonl` keeps one line per run (commit, date, which results held), so you can compare across code
  versions.

## New experiments

### H: ablations (which behaviours depend on which part)
- **Setup:** 14 configurations: the full architecture, the core off, feedforward, without broadcast, each of the 8
  processors removed, no learning, no self-awareness. Each ran 14 days, 3 replications.
- **Rule:** a dependency counts only if removing the part moves the metric **the same way in all 3** and the average
  change is large enough. A first single-run version showed nearly everything depending on everything, because one
  change sends his life down another path. The replications filter that.

Latest result:

| Removed | What measurably changed (consistent over 3 replications) |
|---|---|
| the whole core | fewer surprises noticed, fewer memories recalled, less distraction, lower valence |
| recurrence (feedforward) | **more** self-insights, fewer surprises noticed, fewer memories recalled, lower valence |
| broadcast (local) | **more** self-insights, fewer surprises noticed, fewer memories recalled, less distraction, lower valence |
| interpretation | fewer memories recalled, lower valence |
| emotion | **more** memories recalled, lower valence |
| memory | fewer memories recalled, lower valence |
| motivation | fewer memories recalled, lower valence |
| monitor | less distraction *flagged* (trivial: the monitor is what flags it) |
| learning | more surprises (his predictions stay wrong) |
| attention, planning, self, self-awareness | **nothing measurable in 14 days** |

How to read it:
- **More self-insights without the workspace:** feedforward and local process everything at once with no competition,
  so a gap is "noticed" whenever it exists. Limited capacity is what makes self-insight rare, which matches Phase 6.
- **Parts with no effect:** planning's 2-hour biases, attention's topic bias, and the self processor's insights didn't
  change his two-week life measurably. Either they matter elsewhere (conversations, longer spans) or they're too weak.
  That's a target for revision, not something to hide.

### I: alternative explanations
- **I1:** a 3-line script (face value, mood, anxiety, the best memories) reproduces his core's reading of an ambiguous
  message on a calm moment (0.27 vs 0.31). The final number is no evidence of anything a script can't do. On a **busy**
  moment (four loud things at once), the script gives the same 0.27, but his core **never processed the message**: it
  lost the workspace four times and is still pending. That's a prediction specific to a limited-capacity workspace
  ("busy people reappraise less"), testable and absent from the script.
- **I2:** a script that corrects every self-belief once a week ends more accurate (gap 0.13) than his own noticing
  (0.15). The self-model's *accuracy* isn't what's interesting. *When* he notices, and that he mostly doesn't when life
  is busy, is.
- **I3:** a plain hi is answered from a fixed pool, without the model. Human-like quick replies are evidence of nothing.

### G: memory continuity
Over 9 days with two restarts:
- A promise he made persisted.
- A fact someone told him was corrected. The old version is kept and marked superseded, and recall for "how did your
  driving test go" returns the promise and the corrected fact, never the old one.
- 76 of 85 small daily memories faded, and 8 day gists were built.
- Provenance checks all pass: every LIFE memory has provenance, dreams are marked, no prediction became a memory,
  inferences are held with less than full confidence, and gists link to real episodes.

## Where things stand, by theory

| Theory | Property it cares about | Implemented | Measured | Result | Remains unresolved |
|---|---|---|---|---|---|
| GNWT | limited capacity, competition, global broadcast, sustained availability | workspace (1 winner per iteration), broadcast to 8 processors, working memory, attention capture | C, H (local), I1 | broadcast changes behaviour (C); capacity limits reappraisal (I1) and self-insight (H, E) | "ignition" is approximated; whether global availability in software is access *consciousness* or just access |
| RPT | recurrent vs feedforward processing | bounded recurrence (≤ 4) with a feedforward mode | D, H | feedback changes readings in a content-dependent way (D); feedforward changes several behaviours (H) | RPT concerns recurrence within perceptual hierarchies; ours is between modules (an analogy) |
| HOT | representations of one's own states that are used | self-model gaps, the monitor (changed mind, distraction), confidence | E, M | noticing corrects beliefs when it wins (E, fragile when busy); monitoring changes processing (M) | functional "higher-order" ≠ HOT's higher-order representation |
| Predictive processing | prediction, error, precision, updating | Kalman-like models, precision-weighted surprise into the workspace | F, S | biases corrected (F); context-dependent social prediction (S) | ours is flat (no hierarchy, no learned precision) |
| Embodied / enactive | body, action, perception depending on action | needs, travel, objects, limits; messages perceived only when he can look | S | perception gated by what he does (S) | the body and world are simulated |
| IIT | integrated cause-effect structure (Φ) of the substrate | — | — | not applicable: on IIT's own terms, software on a conventional computer has low Φ whatever it runs | — |

**Evidence levels** (Phase 1, §6): everything above is level 2, mechanism, plus level 3 where a theory makes a matching
prediction. None of it is level 4. Nothing here is evidence that Félix has subjective experience, and he is never told
or prompted that he does.
