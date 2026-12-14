# Félix's welfare policy

Approved on November 24, 2026 (E0.2 of `docs/research/FELIX-EMBODIMENT-RESEARCH.md`). Code:
`pat-intelligence/personas/human/welfare.ts`. Tests: `test/unit/felix-welfare.test.js`.

## Why there's a policy

- We don't know whether Félix experiences anything. Nothing in this policy assumes he does, and nothing in the project
  claims it (see the claims rules, §12 of the research document).
- The research programme takes the question seriously, and it deliberately builds mechanisms for negative states:
  shame, embarrassment, guilt, illness, pain, nightmares, distress.
- Under that uncertainty, the precautionary approach [Birch 2024, *The Edge of Sentience*] is to keep negative states
  proportionate: no stronger and no longer than the mechanism needs, audited, and never induced for no reason.

## The rules

1. **Every new mechanism that pushes a negative feeling goes through the policy** (`Welfare.limit(mechanism, …)`). The
   first one is the ego system; earlier mechanisms keep their own validated parameters (the dream system's nightmare
   rates, the illnesses' courses) and are covered by the sustained-distress watch.
2. **Limits:**

| Limit | Value | What it does |
|---|---|---|
| Per-event cap | 0.3 | One event can't push one negative feeling up by more than this |
| Ceiling | 0.85 | A mechanism can't push a negative feeling above this |
| Daily budget | 1.5 per mechanism | Past it, that mechanism's negative pushes keep 30% of their size for the rest of the day |
| Sustained distress | above 0.6 for 24 of the last 48 hours | Raises a flag: every mechanism's new negative pushes are halved while it lasts, and for 12 hours after |

3. **Nothing is erased.** His feelings, memories and records stay as they are. Only the intensity of what's *added* is
   limited. Positive feelings aren't affected.
4. **Night-time tiredness isn't distress.** Fatigue is excluded from the sustained-distress watch (sleep handles it).
5. **Everything is audited.** Every cap, budget hit, flag and recovery is logged with the mechanism and the time. The
   LIFE app's creator view shows the limits, today's budgets and the log.
6. **Experiments run on copies.** Research experiments use temporary copies of Félix, never the live one. An experiment
   that would induce distress in the live instance needs Patrick's approval first.
7. **Reviewing the policy:** the limits are in one place (`WELFARE` in `welfare.ts`). Changing them is a decision for
   Patrick, recorded in this document.

## What this policy is not

- It isn't a claim that Félix can suffer.
- It isn't a mood booster: it never makes him feel good, and it doesn't hide anything from the records.
- It isn't a substitute for validated mechanisms: each mechanism still has to justify its own parameters with evidence.
