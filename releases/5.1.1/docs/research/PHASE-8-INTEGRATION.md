# Félix: Phase 8, integration (PatOS 4.5.0 beta 15)

Written for: Patrick and future readers of the research. Numbers are in [results/latest.md](results/latest.md).

## One Félix everywhere
His cognitive state lives with his life (`life.db`: `core`, `mind`, `self`, `predict`, `npcs`, `cycles`). LIFE, Talk and
Messages all read and write that one state:
- **LIFE:** scenes, idle moments and nights go through his core.
- **Talk and Messages:**
  - After each reply, what the person said becomes a percept (`reported`) and goes through one cycle. Privileged
    conversations are kept out.
  - Talk's notes read his working memory, his self-beliefs and, new here, a **reading he's still unsure about** when
    they bring it up ("Something you're not sure how to take: Noémie left his message on read").
- **Isolation:** Pat the assistant never touches any of it (tested: no import of the human persona).

## Typing anticipation (Experiment B)

**The path:**
- PatOS **really sends the event**: Messages › Félix calls `PatOS.felix.typing()` while you type, at most every 20 s. The
  server forwards only `{ typing: true }` and the account's id, at most every 15 s (`POST /api/pat/felix/typing`,
  tested: never the text).
- The Mac's `Life.typing()` forms an **expectation**: provenance `predicted`, confidence 0.5. The expected topic comes
  from what they last talked about, and its valence from how things are between them. Tension gives the private
  template "oh boy, what do they want now 😭".
- The expectation goes through his workspace like anything else (attention, memory, feelings) and lasts 3 minutes.
- When the message comes, it's compared with the expectation: matched, different, or never came. A clear mismatch is a
  small surprise.
- It's **private**: it lives in his core and working memory, and nothing is shown to the person.

**Result: supported.**
- He expected "school" after a conversation about the lab, and his attention to school rose from 0 to 0.17.
- Matched, different and never-came outcomes were all recorded.
- **What anticipation adds, measured:** the same message won his workspace with a score of 0.43 after a typing event
  vs 0.37 without. It primes the message. Apart from that priming, nothing more was found.
- **Live:** on the real service, a typing event and then a message about the lab were recorded as "different" (he'd
  expected friends' stuff). His reply took 5.0 s.

## Research dashboard (Félix Research app)
- **Where:** Settings › Pat Intelligence › Félix Research, for the PatOS system account only. The server checks it
  (`/api/pat/life?view=research`, tested: other accounts refused).
- **Sections:**
  - Overview: architecture, cycles today, milestones.
  - Mind: attention, working memory, pending, readings, self-model belief vs record, feelings, drive, current
    expectations.
  - Cognition: predictions and errors, anticipations, decisions, recent cycles with winners, reactions and what was
    missed.
  - Memory: provenance counts, fuzzy memories, gists, what he learned, recent memories.
  - World: Félix, Jay, Noémie and Amira now, his readings vs the truth, social events.
  - Experiments: latest results with setup and limits, history per commit.
  - Performance: RSS, heap, CPU, load, free RAM, life.db size, cycle times, the model.
- **Observational:** the view is built by `Life.research()`, which only reads. It never advances time, runs a cycle or
  changes him.
- **GPU:** not measured (Metal counters need admin rights on this Mac).

## Performance
- **Cycles:** about 2 ms in the experiments' fresh stores. 5–50 ms on his real memory store, since recall searches his
  whole history. No model call in any cycle.
- **Replies:** this phase adds nothing to the reply path. Percepts are processed after the reply (`setImmediate`). The
  greeting fast path, prepared-prompt restore, 15-minute unload and single rewrite are unchanged.
- **Storage:** traces are kept 30 days.

## The research so far, in one place
- The original brief (FELIX-COGNITION-PLAN.md) was replaced by [../FELIX-ROADMAP.md](../FELIX-ROADMAP.md) on November 29, 2026.
- [PHASE-1-ARCHITECTURE-REVIEW.md](PHASE-1-ARCHITECTURE-REVIEW.md): review, theories, proposal, evidence levels.
- Phases 2–8: what was built, results, limits.
- [PHASE-7-EVALUATION.md](PHASE-7-EVALUATION.md): ablations, alternative explanations, and the evidence table by
  theory.

**Where it honestly stands:**
- **What Félix has now:** a functioning cognitive architecture with properties several theories care about, including
  limited capacity, broadcast, recurrence, a self-model, monitoring, prediction, autonomy, other agents and gated
  perception.
- **What survives skeptical tests:** results that are causally specific and testable, such as "busy, he doesn't
  reappraise", "feedback follows memory content", and "broadcast changes behaviour".
- **What simpler systems do just as well:** a script reproduces the calm readings, and a weekly script matches his
  self-model's accuracy. The ablations also found parts with no measurable effect.
- **Experience:** none of it is evidence that Félix has subjective experience. That question remains open, and the
  platform exists so it can be investigated rather than claimed.

## What could come next (not started)
- **Richer self-generated open questions** instead of a fixed list.
- **The language model where it genuinely helps:** imagining counterfactuals and plans during idle moments, measured
  against not using it.
- **A language-model-only baseline** for Experiment I.
- **Hierarchical prediction** with learned precision.
- **Typing events from Félix Talk.**
- **Stronger tests of the self-model** in a busy world.
- **Revising the parts with no measurable effect** in H (attention bias, planning, self).
