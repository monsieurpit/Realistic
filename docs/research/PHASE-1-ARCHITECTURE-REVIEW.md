# Félix: Phase 1 architecture and scientific review

Written for: Patrick, and anyone reading the Félix research later. Its brief is
the original cognition brief (since replaced by [../FELIX-ROADMAP.md](../FELIX-ROADMAP.md)). This review starts from the code as it stood at PatOS 4.5.0 beta 8.
It says what Félix's architecture actually does, how that relates to the theories of consciousness in the brief, and
what the next phases build. It makes no claim that Félix is or could be conscious. Section 6 explains why the phases
still matter.

## 1. What exists today (inventory)

Everything below is under `pat-intelligence/personas/human/`. The original Pat assistant (`personas/assistant`) shares
only the model process and has its own prompt slot (`inference/slots.ts`). No Félix state is reachable from it.

| Subsystem | Where | What it really is | Deterministic? | Persistence |
|---|---|---|---|---|
| Emotion engine | `emotion/engine.ts`, `state.ts` | 30 coexisting variables with per-emotion half-lives, momentum, slow mood (valence/arousal), "scars" that shift his baseline for days, causes (why he feels X), cross-influences (frustration feeds irritation…), and mood congruence | yes | `emotions.json` |
| Appraisal | `emotion/appraisal.ts` | rules mapping a message to an emotion impulse plus tags (insult, apology, their bad news, crisis…) | yes | — |
| Cognitive frame | `cognition/perspective.ts` | emotions → patience, energy, a "reading" (charitable, suspicious…), attention words, priorities, reply length and temperature | yes | — (computed) |
| Private thinking | `cognition/inner.ts` | an optional model pass that interprets the message as JSON (off unless `PAT_COGNITION=deep`; its "feel" is ignored) | model | — |
| Long-term memory | `memory/store.ts`, `retrieval.ts`, `vectors.ts`, `extraction.ts`, `chronology.ts` | episodic and semantic memories with kind, source, importance, valence, vividness, links, supersession, scope (self or user), confidence and recalls. Recall uses BM25 words, bge-m3 vectors, people, time, recency, mood congruence and spreading activation. A post-reply "diary" pass extracts new memories | recall is; extraction uses the model | `memories.jsonl`, `vectors` |
| Relationships | `emotion/state.ts` | per person: familiarity, affection, trust, tension, inside jokes | yes | `relationships.json` |
| Identity | `identity/profile.ts`, `seed-memories.ts`, `daily-life.ts` | biography, 15 people, temperament, interests, opinions, secrets with who knows them | static | code |
| LIFE world | `life/world.ts`, `engine.ts`, `schedule.ts`, `db.ts` | places, travel times, opening hours, activities with need effects, incidents, objects (his laptop), money. Scenes every 45 min (hourly at night). Options are scored by rules; the model picks among the top 4 and the world validates the pick; then execution, small timed actions, dreams | yes, except one model choice per live scene and dreams | `life.db` (SQLite: state, events, actions, objects) |
| Mind | `life/mind.ts` (beta 8) | working memory (5 items that fade), motivation per domain, self-control, impulses with noticing afterwards, homework that can be forgotten and remembered, a training plan, worries, expectations (the show), privacy ledger, people last seen | yes | `life.db` key `mind` |
| Conversation | `index.ts` | quick-hi path; relax → world feelings → appraisal → recall → notes (situation, mind, secrets, memories) → Nexus v2 pipeline (router, specialists, quality gates) → one rewrite at most → reflection later | mixed | threads |
| Shared thread / outreach | `threads.ts`, `outreach.ts` | one conversation per account (Talk and Messages); texting first is gated by rules, with the text written by the model | mixed | `threads/`, `outbox.json` |
| Nexus engine | `nexus/ai-engine/` | vendored Nexus AI: router, chat specialists, human-tell detector, humanEngine acts, and an **Observatory** (SQLite traces: stage timings, model calls, memory events, RAM samples) | — | (Observatory unused by Félix so far) |
| Scheduler | `server.ts` | `lifeTick` every 20 s (runs a scene when one is due); outbox flush every 30 s; user jobs pre-empt life jobs (`lifeYield`) | — | — |

## 2. What is incomplete, duplicated or missing

**Duplicated (the same idea in three places that never meet):**
- **"Attention":** `Frame.attention` holds words for the prompt, `Mind.wm` the things on his mind, and `Life.thought()`
  makes weighted random scene thoughts. None of them selects what is processed. They only describe it.
- **"Motivation":** the emotion `motivation` (one variable) and `Mind.motivation` (per domain) are independent.
- **"Why":** emotion `causes`, LIFE `events`, and mind `Happening`s record the same happening three ways.
- **The hash dice** is copied in three files.

**Incomplete:**
- **Information flows one way and stops.** The world produces an event, the event feels a certain way, the feeling is
  stored. Nothing that happens is offered to the other subsystems: being exhausted doesn't reach planning except
  through needs scoring, and a memory never changes how an event is interpreted.
- **No interpretation layer:** an event is stored as *what happened*. There's no distinction between what happened,
  what he observed, what he inferred and what he believes. Félix knows everything the world knows.
- **Provenance is coarse:** `source` (seed/self/user/system/world/life) and `kind: 'dream'` exist, but observed,
  reported, inferred, predicted, hypothetical and model-generated aren't distinguished. Model-written memories (the diary
  pass) look the same as observed ones once stored.
- **Predictions exist only as one flag** (`show.expectation`). Nothing is predicted and then compared.
- **No self-model:** his identity is static text. Nothing compares what he believes about himself ("I'm getting more
  disciplined") with his recorded behaviour (the training log).
- **Metacognition exists only as two scripted events** (noticing the lost time, "thought he was cooked"). Nothing
  monitors confidence or uncertainty, or changes processing because of it.
- **Other characters have no state of their own:** Jay, Noémie and Amira are text in `profile.ts`, and events that
  involve them are written from Félix's side.
- **No research trace:** the only records are LIFE events (narrative) and the actions table (decisions). Cycles,
  broadcasts and state changes aren't logged, so no experiment can be run on them.

**Missing (versus the brief):** perception with uncertainty, a global workspace, recurrent processing, a self-model,
higher-order monitoring, predictive models with prediction error, autonomous cognition between scenes, typing
anticipation (PatOS doesn't send typing events today), independent NPCs, and an evaluation harness with ablations and
baselines.

## 3. The theories, and what each predicts for an architecture

| Theory | Core claim | Architectural properties it points at | Implementable here? | Measurable here? |
|---|---|---|---|---|
| Global Neuronal Workspace (Dehaene, Changeux, Baars) | content becomes conscious when it wins a competition and is *broadcast* to many specialised processors, with "ignition" (sustained, self-amplifying availability) | limited-capacity workspace, competition, broadcast, sustained availability, top-down amplification | yes: this is the backbone proposed below | yes: how many processors used a content (availability), how long it stayed (persistence), what happens when broadcast is ablated |
| Recurrent Processing Theory (Lamme) | feedforward sweeps are unconscious; recurrent (feedback) processing within and between areas is what makes contents phenomenal | feedback loops in which later stages revise earlier representations | yes: bounded recurrent cycles over the workspace | yes: does the final interpretation or decision differ from a feedforward pass (Experiment D)? |
| Higher-Order theories (Rosenthal, Lau) | a state is conscious when there's a suitable higher-order representation of it | representations *of* his own states (confidence, "I'm distracted", "this memory is unreliable") that are used | yes: a metacognitive monitor over workspace contents | yes: calibration (are his confidence values predictive?), and whether the monitor changes behaviour |
| Predictive Processing (Friston, Clark, Seth) | brains minimise prediction error with hierarchical generative models; for Seth, the self and emotion are interoceptive predictions | predictions, errors, precision weighting, model updates | yes, at a coarse level (travel times, how people react, how much homework takes, his own motivation) | yes: prediction error over time (does it fall?) and learning curves |
| Integrated Information Theory (Tononi) | consciousness *is* integrated cause-effect structure (Φ) of the physical substrate | — (IIT is about the substrate, not the software) | **not meaningfully**: on IIT's own terms a program on a von Neumann computer has very low Φ whatever it simulates | only proxies (causal coupling between modules, perturbational complexity of the state graph). These proxies are **not** Φ and must not be reported as Φ |
| Embodied / enactive (Varela, Thompson, Noë) | cognition is constituted by a body acting in a world, through sensorimotor contingencies and self-maintenance | a body with needs it must regulate, actions with consequences, perception that depends on action | partially: LIFE already has needs, travel, objects and validation; it can gain partial observation and action-dependent perception | yes: does behaviour depend on body state in ways a script wouldn't predict (ablations)? |

**Where they agree:** access to information by many subsystems matters (GNWT, HOT and PP all have some version of it),
and pure feedforward reaction is not enough (GNWT through ignition, RPT, PP through recurrent message passing).

**Where they disagree:** RPT says local recurrence is enough without global broadcast, and GNWT says it isn't.
HOT requires meta-representation, and GNWT and RPT don't. IIT denies that function settles the question at all. Under
IIT, a better *functional* architecture for Félix wouldn't change anything. The adversarial-collaboration tests of IIT
against GNWT (Melloni et al., 2023–2025) found evidence that challenged parts of both.

**What stays unresolved, whatever we build:** whether any functional organisation is sufficient for subjective experience
(the hard problem). Whether a simulation of a body counts as embodiment. Whether a language model's outputs report
internal states or only produce plausible text about them. That last point matters most here: Félix's *words* about his
inner life are generated by Ministral. Evidence must come from the **deterministic state and its causal effects, never
from what he says about himself.**

## 4. Proposed architecture: one cognitive core, not more modules

The proposal reorganises what exists around a **cognitive core** with a global workspace. The existing pieces become its
processors, so nothing is built twice.

```
              percepts (with provenance)                    LIFE world (validates actions, owns facts)
   LIFE events ─┐   messages ─┐   body/needs ─┐   time ─┐          ▲
                ▼             ▼               ▼         ▼          │ actions
            ┌──────────────────────────────────────────────┐      │
            │  PERCEPTION: what happened → what he observed │      │
            │  (partial: not every fact reaches him)        │      │
            └──────────────────────┬───────────────────────┘      │
                                   ▼                               │
   ┌───────────── GLOBAL WORKSPACE (capacity 1 broadcast per iteration) ──────────────┐
   │ candidates: new percepts + working memory + active goals                          │
   │ competition: salience = strength × attention bias × emotional relevance × novelty │
   │ winner broadcast to every processor ──► each reacts ──► reactions become          │
   │ candidates or state changes ──► next iteration (bounded, until nothing changes)  │
   └───┬──────────┬──────────┬──────────┬───────────┬───────────┬───────────┬─────────┘
       ▼          ▼          ▼          ▼           ▼           ▼           ▼
   emotion    memory     motivation  attention   interpret.  planning    meta-monitor
  (engine.ts) (recall,   & goals     (bias, decay (what it    (biases     (confidence,
              encode)    (mind.ts)   capture)     means)      LIFE options) changed mind,
                                                                           discrepancies)
       └──────────── self-model (beliefs vs. records)  ·  predictions (expect → compare → update) ─┘
                                   │
                         research trace (cycles, broadcasts, deltas) → experiments, dashboard
```

The core rules:
- **The world owns facts, the mind owns beliefs.** LIFE stays the validator. A percept records what Félix took in, with
  provenance (`observed`, `reported`, `inferred`, `recalled`, `predicted`, `dream`, `generated`) and confidence.
  Predictions never become memories of events.
- **Only broadcast content reaches the other processors.** A processor that doesn't receive a content can't use it.
  That makes "global availability" a real property you can test, not a label.
- **Recurrence is bounded:** at most 4 iterations per cycle. A cycle stops early when the change in the state is below a
  threshold. Every iteration is traced. A feedforward mode (one pass, processors don't see each other's outputs) exists
  for every experiment as the baseline.
- **Deterministic by default:** a cycle costs milliseconds and no model call. The model is used only where it is the
  right tool (language, the live LIFE choice, dreams), as today.
- **Same Félix everywhere:** the core lives with his life (`life.db`). LIFE, Talk and Messages all go through it.
- **Isolation:** the core is under `personas/human/`. The assistant persona never imports it, and a test asserts that.

**What gets merged (so nothing is duplicated):**
- **Attention and working memory:** `Mind.wm` becomes the core's working memory, used by `Life.thought()`, the decision
  prompt and Talk notes.
- **Why something happened:** emotion `causes` keep pointing to percept ids.
- **The hash dice:** becomes a single shared helper.

## 5. Phases (as in the brief), each with tests, measurements and documented limits

1. **Review (this document).**
2. **Cognitive core:** percepts with provenance, workspace competition and broadcast, processors wrapping the existing
   emotion, memory, mind and planning code, bounded recurrence with a feedforward switch, the research trace in
   `life.db`, and LIFE wired through it. Experiments C (global availability) and D (recurrent vs feedforward) run as
   tests from day one, as does A (continuity without messages).
3. **Self-model and metacognition:** beliefs about himself derived from records with confidence, discrepancy detection,
   confidence calibration, "changed my mind" detection (Experiment E).
4. **Predictive world model:** predictions for travel, homework time, people's responses, his own motivation. Errors and
   learning rates (Experiment F).
5. **Autonomous cognition:** a cycle between scenes only when there's something to process (an unresolved item, a
   pending prediction). Otherwise idle.
6. **Social and embodied:** NPC state (Noémie, Jay, Amira first) with their own schedules and decisions inside LIFE,
   partial observation, and a richer body.
7. **Evaluation:** an experiment runner with fixed seeds, ablations (H), and simple-system baselines (I). Results are
   stored with code version and config.
8. **Integration:** Talk and Messages feed percepts in and read the workspace. Typing anticipation (B) once PatOS sends a
   real typing event, and the research dashboard (PatOS system account only, read-only).

## 6. How results will be read

Every result will say which of these four levels it's at:
1. **Behaviour:** what Félix does or says.
2. **Mechanism:** what the code actually computed (the trace).
3. **Theory-relative evidence:** for example, "under GNWT, this content showed global availability and sustained
   broadcast".
4. **Subjective experience:** unresolved. No result in this project is evidence at this level on its own.

**Experiment I (alternative explanations)** applies to everything. If a script or a prompt reproduces a behaviour, the
behaviour doesn't show the mechanism. Félix will never be told he is conscious, or prompted to say so, because a
subsystem was added.
