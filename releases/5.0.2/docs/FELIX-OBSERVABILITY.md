# Félix — Part VIII: seeing him work, and surviving stops (PatOS 4.6.0 beta 17)

Tests are in `test/unit/felix-part8.test.js`.

## LIFE views

- **Plans (§80).**
  - The next 14 days as his life holds them (`dayPlan`).
  - His plans with steps: each step shows what he figured, what it took, and whether it slipped his mind.
  - What he's only considering.
  - Double bookings, and whether he noticed them ahead or too late.
- **Cognition (§81).**
  - What he knows: facts with confidence, his accuracy against a baseline, and what he misremembered.
  - His how-to knowledge, and how automatic each piece is.
  - His learned values.
  - His model of his own attention.
  - Expectations at the parent level, and the noise he has learned to expect.
  - His last 40 workspace cycles: each winner with its provenance, why the cycle stopped (including `faded` from ignition),
    and what he missed and why.
  - These are records of processes, not evidence of experience. The page says so.
- **Creator: what running him costs (§82).**
  - process memory and CPU;
  - workspace cycle time, p50 and p95;
  - the World Persona's call count, success rate, median duration, accepted / proposed, repaired and scheduled.

## Fault tolerance (§82.1)

- **Deterministic replay.** The same start and the same inputs give the same life, event for event. Tested: two runs of a day,
  603 events each, identical.
  - This holds in rules mode and without live weather.
  - With the model, the words differ, but the deterministic decisions behind them don't.
- **Uncertain acts.**
  - An activity left under way when PatOS stopped is marked `uncertain` at the next start. It is never counted as done or as
    failed, and never redone.
  - The activity he's still doing continues as it was.
  - A message he couldn't write yet stays a pending retry.

## Already done earlier

- **Pauses inside activities (§80.1 / §16.2):** focus blocks, breaks, snacks, the phone, fading (beta 10, `life/steps.ts`).
