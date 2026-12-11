# Part VII (continuous life and cognitive interaction): full report

PatOS 4.6.0 beta 12 (internal 45). Written for Patrick, who asked me to start another whole part of my choosing right after the Part V report. The details are in docs/FELIX-OTHERS.md.

**I chose Part VII** because it's what makes the people around Félix live without him: their own goals, changes, plans and gossip, a world with its own agenda, and continuity you can measure.

All six objectives are now ●.

| # | Objective | Before | Now | In one line |
|---|---|---|---|---|
| 75 | A continuous, persistent Félix | ◑ | ● | A 126-number fingerprint of the state that matters, measured across restarts (drift 0), across sleep (0.97) and day to day (0.98) |
| 76 | Event-driven LIFE | ● | ● | Body signals and being with people now call for decision moments too |
| 76.1 | Adaptive temporal resolution | ◑ | ● | Checkpoints every 10 minutes on long trips (nothing decided), every 10 minutes with people in person; the 15-minute beat stays for his stream of thought |
| 77 | Félix and his world | ◑ | ● | The world's own agenda: the roadwork season, Wellington's summer street, a struggling shop whose fate his visits nudge but don't decide |
| 78 | Other characters' lives | ◐ | ● | Goals, setbacks, changes with causes that move their week, new interests, plans with each other, news that reaches him if they share it |
| 78.1 | Character cognition | ◑ | ● | Three tiers of mind, compared; gossip, sometimes distorted; who knows what kept apart from what's true; expectations of his answers learned |

## What the tests and simulations showed

**A year of their lives:**
- 9 changes;
- 58 plans with each other;
- 33 things passed between them, 2 of them distorted.

**Expectations:** Jay invited Félix 96 times in 120 days when he expected a yes, and 37 times when he expected a no.

**The agenda over two years:**
- roadwork only in season, one stretch at a time;
- Wellington pedestrian only in summer;
- the shop closed after about ten months without him. In this run, his three visits a week kept it open.

**Continuity:** restart drift 0, nothing missing; 0.967 kept across sleep; day to day a mean of 0.983 (lowest 0.929).

**Levels compared** (same 16 days, with every character at "schedule and mood"):
- Their own plans and progress: 3.80 with full minds, against 0.72.
- Félix's activity sequence stayed identical for 34% of it, then diverged.

## Bugs and fixes during Part VII

- The continuity check ran in the constructor before the state existed. It now runs at the first moment after a start.
- The agenda logged everything twice.
- Texting counted as "with people", which brought hundreds of extra 10-minute moments a month. It's now people in person only.
- Twice, a `//` comment swallowed the rest of a line (the agenda's summer street). The type checker caught it.

## Tuned after seeing results (disclosed)

- **The shop at first closed within four months**, and three visits a week sent it to near-perfect health: he controlled it. I slowed its decline (from 0.004 to 0.0015 a day) and shrank his effect (from 0.01 to 0.002 a visit).
  - Even so, in the tested run his visits happened to keep it above the line at the critical moment.
  - So "his visits nudge but don't decide" holds in general, but not in every run. I'm telling you that rather than claiming more.

## Tests

- **New:** `test/unit/felix-part7.test.js`, 5 tests:
  - the clock;
  - their lives;
  - the four-way separation and expectations;
  - the agenda;
  - continuity in LIFE with a restart, plus the levels comparison.
- **The full suite:** see docs/FELIX-PART5-REPORT.md §5.

## What remains

- Beliefs about each other's feelings (second order).
- Characters' plans over weeks.
- The same depth for the neighbourhood's people beyond the main six.
- More world agendas (the STM, landlords, prices over years).
- Continuity over years and across model changes.

## Honest limits

- These are rule-based agents with authored goals and changes. Their behaviour is not evidence of their experience.
- Continuity of state is measurable. It isn't the same thing as a continuous experience.
