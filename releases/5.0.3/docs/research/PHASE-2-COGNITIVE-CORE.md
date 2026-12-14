# Félix: Phase 2, the cognitive core (PatOS 4.5.0 beta 9)

Written for: Patrick and future readers of the research. It follows
[PHASE-1-ARCHITECTURE-REVIEW.md](PHASE-1-ARCHITECTURE-REVIEW.md) §4. The latest numbers are in
[results/latest.md](results/latest.md) (`node pat-intelligence/scripts/felix-experiments.ts` regenerates them).

## What was built

Code: `pat-intelligence/personas/human/cognition/core/`

- **`types.ts`:** contents, provenance, reactions, core state, traces.
- **`workspace.ts`:** perception gate, competition, broadcast, bounded recurrence, encoding, modes.
- **`processors.ts`:** seven deterministic processors that wrap the existing subsystems.
- **`experiments.ts`:** Experiments A, C and D.
- **`dice.ts`:** the one shared seeded-random helper (it was copied three times before).

### Perception
LIFE turns what happens into percepts:
- incidents, with ambiguous social ones new in `world.ts`;
- his mind's events: homework remembered or handed in, a skipped workout, the show;
- phone impulses;
- body signals: running on empty and starving, at most once every 3 hours (`interoceptive`).

Each percept carries:
- provenance: `observed`, `recalled`, `inferred`, `interoceptive`, `dream`, `seed`…;
- confidence;
- strength and valence;
- whether it's ambiguous.

A percept is **noticed** only if `strength × (1 + attention bias) − load ≥ 0.12`. The load is 0.08 in class or at work.
Anything below that is recorded in the cycle's trace as *missed*: the world knows it, he doesn't.

### Workspace (GNWT-inspired)
These compete:
- noticed percepts;
- contents left pending from earlier cycles, which fade;
- the top of working memory, re-entering as a thought.

Score = strength × (1 + bias for its topic) + 0.15 × |valence|. **One winner per iteration**, and it must score at least
0.22.

The winner is broadcast to every processor, and all of them read the same state:

| Processor | Wraps | Reacts to |
|---|---|---|
| attention | (new) persistent topic biases | every winner: capture, so persistence comes from winning |
| interpretation | (new) readings of ambiguous things | an ambiguous percept: a first reading from its face value, his current valence and his anxiety. A recalled memory on the same topic: the reading moves toward the memory |
| emotion | `emotion/engine.ts` impulses | readings, recalled memories, strong worries (secondary appraisal: primary affect lands at perception, as before) |
| memory | `memory/retrieval.ts` recall | non-memory contents: brings back the best mood-congruent relevant memory (about the same people, once per cycle) |
| motivation | `life/mind.ts` motivation and self-control | body signals, tasks, Noémie readings, worries |
| planning | LIFE's option scores | adds expiring (2 h) biases: exhaustion favours a nap and penalises training |
| monitor | (first-pass metacognition) | flags `changed-mind`, `uncertain-reading`, `distracted` |

Reactions change his state. What they produce (a recalled memory, a new reading) **must win the workspace itself**
before the other processors can use it. Processors never call each other.

### Recurrence, bounded
- At most 4 iterations per cycle.
- A cycle stops when nothing is loud enough (`quiet`) or nothing moved (`settled`).
- Leftovers wait, at most 6, and fade by 25% an hour.
- With nothing to process, there's no cycle and nothing is logged (`idle`).

### Memory and provenance
- `Memory.provenance` is new. Seeds are `seed`, LIFE events `observed`, dreams `dream`.
- A reading he settled on (confidence ≥ 0.5, |valence| ≥ 0.35) becomes a memory with provenance `inferred`, detail "my
  reading, not a fact", and confidence below 1. A prediction can't become an event memory: none are stored as events.

### Working memory
`Mind.wm` (beta 8) is the core's working memory, not a second one. Winners with French text enter it, and LIFE's scene
thoughts, the decision prompt and Talk keep reading it.

### Modes and trace
- **`PAT_FELIX_CORE`** sets the mode:
  - `recurrent` (default);
  - `feedforward`: every content to every processor in one pass, outputs never processed;
  - `local`: no broadcast, each content to its home processor only;
  - `off`: the core is skipped.
- **Each cycle** goes into `life.db › cycles` (30 days): winners, competitors, reactions, state delta, availability
  (which processors used which content), what was missed, and the state before and after.
- **`GET /research`** on the Mac's local test API returns the core state, working memory and recent cycles. It is
  read-only and changes nothing in him.

## Results (Phase 2 experiments)

All three ran and are supported. They're also unit tests (`test/unit/felix-cognition.test.js`). Summary of
`results/latest.md`:

- **A. Continuity:**
  - Over 3 simulated days with no messages: 16 cycles across 96 scenes, so 80 scenes had nothing to process and stayed
    idle.
  - Working memory changed from day to day and some contents carried over.
  - The state was identical after reopening the database.
- **C. Global availability:**
  - "Running on empty" was used by attention, motivation and planning when broadcast, and only by motivation in
    `local`.
  - An hour later, a nap scores 0.92 in LIFE with broadcast and 0.42 without (core off: 0.42).
  - What he does depends on the content having been globally available.
- **D. Recurrent processing:**
  - For "Noémie left his message on read", feedforward gives 0.08.
  - Recurrent: 0.08 → 0.36 → 0.42, after two good Noémie memories came back and won.
  - With those memories retracted, no relevant memory came back and the reading stayed at 0.08.
  - With a bad Noémie memory instead: 0.08 → −0.11.
  - Feedforward gives 0.08 in every case: one pass can't tell the two pasts apart.

## Performance
- About **2 ms per cycle**, roughly 32 cycles per simulated week, with no model call.
- A week of LIFE took 498 ms with the core and 424 ms without.
- A trace is a few kB, so the 30-day table stays small.
- Replies are untouched, since Talk doesn't run a cycle yet.

## What this does not show (read before the results)
- **Hand-written rules:** the processors' update rules were written by hand. The experiments show the *architecture*:
  limited capacity, broadcast, content-dependent feedback, ablations that change behaviour. They don't show that the
  rules are psychologically right.
- **Simpler systems reproduce each output** (Experiment I, still to formalise):
  - a script reading ambiguous messages kindly when a good memory exists;
  - one rule linking exhaustion to naps.

  The claims are about causal structure (what depends on what), not about how sophisticated the behaviour is.
- **"Ignition" is approximated**, not reproduced: sustained availability is approximated by working-memory persistence
  and attention capture. Recurrence here is between modules, which is an analogy to RPT's recurrent processing in
  perceptual hierarchies.
- **Calibration:** his first reading of "left on read" is slightly positive (0.08) even with extra anxiety, because his
  baseline valence is positive. That calibration is arbitrary.
- **IIT:** nothing here bears on Φ.
- **Words aren't evidence:** what Félix *says* is still written by the language model, and isn't evidence about any of
  this.

## Next (Phase 3)
- **Self-model:** beliefs about himself derived from records, each with confidence. For example "I've been
  training more" against the training log.
- **Discrepancy detection:** compare those beliefs with what the records show, for Experiment E.
- **Calibrated confidence:** check whether his confidence values predict whether he's right.
- **A monitor that changes processing:** a changed mind lowers confidence; repeated distraction changes attention.
- **Talk sends percepts into the core:** a message becomes a percept, after the reply so speed isn't touched.
