# Félix: Phase 5, autonomous cognition (PatOS 4.5.0 beta 12)

Written for: Patrick and future readers of the research. Numbers are in [results/latest.md](results/latest.md).

## What was built (`cognition/autonomy.ts`, `Life.idle`, LIFE's night scenes)

**Between scenes:** the server's LIFE tick (every 20 s) calls `Life.idle()` when no scene is due and no one is waiting.
At most one idle moment runs every 10 minutes, never while he's asleep. His core runs **only if something is
unresolved**:
- **A reading he hasn't settled:** confidence below 0.55, from the last day. He *keeps thinking about it*: the thought
  re-enters his workspace, brings memories back, and the reading can move and firm up.
- **Homework due within a day and a half**, less than half done (prospective memory).
- **Noémie's show within two days** (anticipation).

Each item comes back at most every 3 hours, and at most two per idle moment. With nothing unresolved there's no cycle
and no log: the system is idle.

**While he sleeps (no model):** once a night, the day that just ended is consolidated.
- **A day gist:** "Wednesday 11-04: got ready for school; went to class at Dawson; Olivier didn't show up to the
  project meeting…". It's linked to its episodes and marked as his summary (`inferred`). The small episodes then fade
  faster, while the gist stays.
- **Learned preferences:** when his learned enjoyment of an activity differs from what he expects *beyond his general
  optimism*, it becomes general knowledge about himself ("I don't enjoy X as much as I think I will"). A new one
  replaces the old (superseded, never deleted). Everything turns out a little less fun than he expects (the impact bias
  all his priors carry), and that alone isn't a preference.

## Results (Experiment N): supported
- **(a) Rumination:** the same ambiguous message, taken in at a glance (one quick pass), by two identical Félix.
  - With idle moments over 3 hours, his reading went −0.2 → 0.07 → 0.31 (confidence 0.35 → 0.5) as memories came back.
  - Without them, it stayed at −0.2 (0.35).
  - Only 1 of 18 idle moments did any work: it found nothing else worth revisiting. The 18 took 2.4 ms in all.
- **(b) Idle:** with nothing unresolved, 18 idle moments produced 0 cycles.
- **(c) Consolidation:** 10 days made 9 day gists, each linked to at least 3 episodes and all marked `inferred`.
- **Preferences:** no learned preference emerged in 10 days once his general optimism was factored out. A first
  version produced one for every activity, which was the impact bias, not a preference. That was fixed before the
  result.

**Bug found:** at first, consolidation never made a gist. The 3 am night scene's "3 hours ago" was still the same day,
so it consolidated the day that had just begun. It now uses the day that ended (12 hours earlier).

## What this does not show
- **What counts as unresolved is a fixed list.** A richer mind would find its own open questions.
- **Rumination can only revisit, not imagine.** Counterfactuals and planning ahead are where the language model could
  genuinely help: a candidate for a later, measured use of the model.
- **Gists are lists of events, not abstractions.** No emotional change is applied in sleep, since the evidence is mixed
  (Phase 3).
- **Scheduled and idle aren't experience.** Persistent background activity is a property several theories care about
  (GNWT's spontaneous activity, for one). Here it's scheduled and condition-gated code, and its existence isn't evidence
  of experience.
