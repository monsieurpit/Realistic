# Félix: body, health and skills (plan batch 8)

Written for: Patrick, and anyone working on Félix's life. A computational analogue of a body, not physiology. The code
is in `pat-intelligence/personas/human/life/body.ts` and `skills.ts`.

## The body (8.1)

| Variable | What it does |
|---|---|
| Exertion | Effort in the last hours (a workout, a long walk); costs energy; passes in hours |
| Soreness | After a workout: high the next day, gone in two or three; makes him less likely to work out again |
| Strain | Physical stress load: builds with sustained anxiety, recovers with sleep |
| Comfort | Low when it's cold out, when he's sick, or sore; makes him irritable |

- **They move his energy and feelings** (fatigue, sadness when sick, irritation when uncomfortable) **and his choices.**

## Illness (8.2)

- **Uncommon:** about 2–3 a year when well (the benchmark for colds in adults).
- **More likely with** strain, short nights, winter, and someone sick at home.
- **Kinds:**

| Kind | Course |
|---|---|
| Cold | 6–10 days |
| Flu | Seasonal, 5–8 days, bad |
| Stomach bug | 1–3 days |
| Migraine | A day |
| Sprained ankle | Winter, from slipping on ice |

- **Each kind has its own course:** stages and severity rising to a peak, then easing.
- **When severe:** he stays home from class, and calls in sick for shifts. That's a *cancelled* commitment, not a broken
  one, so no trust is lost.
- **Coming down with it is an experience he feels** (interoceptive), and he remembers it.

## Skills (8.3)

- **Programming, PC repair, Rocket League, fitness, cooking, studying,** starting from his profile.
- **Practice raises them, less as he gets better** (a power law), with plateaus (practice counts, the level doesn't move
  yet). Unused for a week, they fade slowly.
- **They change outcomes:** his project and assignments move faster per session with a better programming or studying
  skill.
- **The characters have their own skills** (Jay mechanics, Noémie bass…), fixed for now.

## What he notices about himself (8.4)

- **From his own daily record:** sleep, workout, mood, sickness. Once there's enough evidence (at least 5 days each way,
  a clear difference), he notices a pattern. For example: "When I sleep less than six and a half hours, the next day is
  worse".
- **It becomes a belief** (a memory, provenance inferred).

## Experiment W (`life/experiment-body.ts`)

- **120 days:**
  - 1 illness (a migraine);
  - classes attended while sick: 2 of 120;
  - one shift called in sick, no obligation broken while sick;
  - 21 skill steps;
  - nothing noticed about himself yet (the differences in his record weren't big enough).
- **Programming 0.3 vs 0.8, 25 days:** project 0.74 vs 0.87. **Supports.**
- **Limits:** rates and courses come from general knowledge, not fitted; one learning curve for every skill.

## A bug the tests found

- **Rounding the body's state to two decimals every hour froze slow decays** (soreness stuck at 0.16 forever). It now
  keeps four decimals.
