# Félix's life on an event clock (E2)

Roadmap step E2 of `docs/research/FELIX-EMBODIMENT-RESEARCH.md` (§7.1). Its benchmarks were fixed beforehand in
`docs/research/E1-BASELINES.md` (E1.3).

- **Code:**
  - `pat-intelligence/personas/human/life/clock.ts` (the scheduler and activity lengths);
  - `life/engine.ts` (`runEvents`, `due`, `arrive`, stretches);
  - `life/baseline.ts` (measures, shadow comparison);
  - `pat-relay.js` and `js/apps/life.js` (live).
- **Tests:**
  - `test/unit/felix-life-events.test.js`;
  - `test/unit/pat-relay.test.js` (the live stream);
  - `test/unit/pat-felix.test.js` (a believable day on both clocks).

## 1. What changed

**Before:** his life ran on a 45-minute clock (hourly at night). Every 45 minutes he decided again, whatever was
happening:
- every activity lasted 45 minutes;
- a shift could start up to 45 minutes late;
- a quiet afternoon cost as much computation as a busy one;
- the clock even re-decided while he slept.

**Now:** he decides at the moments that matter.

| Moment | When |
|---|---|
| `end` | The activity reaches its length. Each has a range (breakfast 15–30 min, a match 45–150, an evening at Jay's 90–240); boredom or tiredness cuts it short; obligations last their window |
| `obligation` | A class or a shift can actually start (its window includes the trip; LIFE checks the place is open) |
| `plan` | A plan with a time comes due |
| `threshold` | A need will cross its line (hunger, energy, fun, people), computed ahead from how fast it's moving |
| `late` | After 22:30, every 45 minutes while he's up (sleep pressure, until E3 models it) |
| `night` | Asleep: one point around 3 am for what the night does (consolidation, strategies, a moment awake, with the chance of four hourly checks) |
| `wake` | His morning: 40–60 min before his first obligation, or, on a free day, about 8 hours of sleep (not before 6:30, not after 11:30) |
| `arrival` | A message reaches him and he can look (not in class, at work or asleep) |
| `heartbeat` | Every 15 minutes while he's awake (beta 21, Patrick's request; was at most 3 hours). The other moments can come sooner |

- **Between moments, nothing runs.** His state is integrated over the gap when the next moment comes: needs, body and
  feelings already move by elapsed time.
- **What an activity did** (practice, his project's progress) is counted by the time it really lasted, when the stretch
  ends.
- **In the middle of something,** he has a recorded pull to keep going ("in the middle of it"), so a moment that isn't
  about his activity doesn't make him drop it for no reason.
- **Kept clocks:** the old clock is kept (`clock: 'scenes'`) for comparisons. The event clock is the default, and the
  server asks LIFE whether a moment is due (`due()`).
- **LIFE live:**
  - At each moment, the Mac sends the relay a small change: what he's doing, where, until when, and the next moment
    with its reason.
  - The LIFE app, while its window is open, listens to the stream and refreshes its view. Without the stream it keeps
    asking every minute.
  - The relay keeps only the latest change, in memory, for the PatOS system account only.

## 2. Results against the benchmarks fixed beforehand

14 simulated days from Monday, November 30, 2026, rules only, same days on both clocks.

| Id | Benchmark | Scene clock | Event clock | |
|---|---|---|---|---|
| E2-a | Obligations on time (mean ≤ 5 min, none > 15) | 4.6 min mean; Saturday shifts 23 min late | **0.6 min mean, 3 at most** | ✓ |
| E2-b | Plans with a time at their time (±15 min) | On the grid: 0 or 45 | A test plan at 8 pm is weighed at 8 pm | ✓ (test) |
| E2-c | Quiet time costs nothing | 28 decisions a day; hourly at night | **21 a day; at most 2 points a night** | ✓ |
| E2-d | His life stays his life | | Time-use divergence 0.05 bits (≤ 0.15); entropy 3.94 vs 3.96 bits | ✓ |
| | Reasons recorded ≥ 69% | 69% | **67%** | **✗ miss** |
| E2-e | Activities last like activities (median 30–120 min, varied) | Always 45 (5 lengths) | **50 min median, 80 lengths** | ✓ |
| E2-f | A message reaches him at once if he can look; class isn't interrupted | At the next scene | Due within a minute; class untouched | ✓ (test) |
| E2-g | ≤ 240 ms per simulated day | 145 | **218** | ✓ |

**Measurement corrections, found while doing this, and applied to both clocks:**
- **Lateness:** it was first measured from when a window opens, which includes the trip. Leaving early counted as late.
  It's now measured from the real start (9:00 class, 10:00 / 17:30 shift), with the trip.
- **The E1 baseline** still lists shifts as 45 minutes late, measured the old way. Measured the new way, the scene
  clock's Saturday shifts are 23 minutes late.

**The miss:** 67% of choices with a recorded reason, against 69%.
- The rest are decided by scores alone (needs and preferences). They're traceable in principle, but carry no named
  reason.
- I didn't count "why he decided now" (the moment's cause) as "why he chose this", which would have passed it.
- E7.5 (causal coverage enforced) is where this gets fixed.

## 3. Side effects, reported

- **Whole nights:**
  - The scene clock had been breaking his nights (in bed at 23:00, up scrolling at 23:45, back to sleep).
  - On the event clock, he sleeps about 23:15 to 7:15 on weekdays. His profile says bed around 1 am; that's for E3's
    sleep model.
  - This changed the dream results: see `docs/FELIX-DREAMS.md` §13. One recall parameter was recalibrated on its
    calibration target. The held-out agreement is weaker than before (1 of 4), and none of it is a clean test any more.
- **Faster everywhere:** local times are now computed with one cached formatter per time zone. That made both clocks
  faster (the scene clock from 240 to 145 ms per simulated day) without changing any result.
- **Two relay tests had been out of date since earlier batches:** the language in LIFE requests, and typing start/stop.
  They were updated to the current protocol.

## 4. Limits

- **The activity lengths** are ranges I set from ordinary experience, not from time-use data.
- **"Late" is a stand-in** for sleep pressure until E3 (two-process sleep).
- **The arrival moment** only knows that a message came, not what it says.
- **The live stream** carries what he's doing and the next moment. The views reload from the Mac as before.

## 5. Beta 21: a moment every 15 minutes

- **The change:** Patrick asked for his actions to happen every 15 minutes, and more often when needed. The heartbeat
  is now 15 minutes while he's awake. Nights stay quiet (one night point, then his morning).
- **Keeping the model calm:** at a 15-minute check-in in the middle of an activity, the model isn't asked. His rules
  and his inertia decide. The model is asked at real decisions: an activity ending, something arriving, a plan or an
  obligation.
- **No jumping around:** the "in the middle of it" pull went from 0.7 to 1.2, so the extra check-ins don't make him
  hop between activities.
- **Measured over 7 simulated days:**

| Measure | Before (3-hour heartbeat) | Beta 21 |
|---|---|---|
| Moments a day | 21 | about 65 |
| Free-time activity, median length | 50 min | 45 min |
| Lateness to obligations | 0.6 min | 0 |
| Choices with a recorded reason | 67% | 94% (mostly "in the middle of it") |
| Computation per simulated day | 218 ms | about 650 ms |

- **E2-c** ("fewer decision points than the scene clock") is superseded by this decision. Quiet nights still hold.

## 6. Beta 5: his timeline shows only what's real (roadmap §19, §29, §80.1)

Patrick pointed out that "His day" and the "Recent" card read as scripted, and three parts were.

| What it was | Where it came from | What replaced it |
|---|---|---|
| "Beats" ("zoning out, looking out the window at Atwater", "missing an open net") | Lines picked at random from fixed lists per activity | **Removed.** Nothing is written for him |
| "Thinking about …" | Mostly dice over a fixed list ("Biscuit getting old", "Barça's next match") | **What actually won his workspace,** logged as a thought: his thoughts, worries, interpretations, expectations, and the memories that came back ("Remembered: …") |
| Incidents (about 25: "got a 78 back on the networks lab", "Amira texted 'we need to talk later'") | Picked at random from fixed pools, and they moved his feelings, memories and self-view | **Things with causes** (below) |
| A metro stop 15% of the time | A dice roll | **Only the world's real disruptions** on the line |
| The truth behind his readings of people | Hand-written per incident | **What actually happened to that person,** recorded when the reading formed |

**The new sources of what happens to him:**
- **Grades** (§44): back 3 to 5 days after he hands something in. They're computed from how far he actually got and his
  study skill, then compared with what he expected. They move his feelings, his school self-view and his predictions.
- **Repair jobs at the shop** (§73.1): each one succeeds or fails from his PC-repair skill against the job's
  difficulty; a failed one goes to Karim. Reported once per shift.
- **Ranked games:** won or lost from his Rocket League skill (worse when he's exhausted). Reported once per session.
- **Characters' own intentions and news** (§78.1): invitations, things they bring up, their news, "can we talk later?".
- **The world's events,** as before.

**Fixes this exposed (the scripted lines had been hiding them):**
- **Obligations re-triggering:** an obligation whose window was open but not taken made a decision moment every 5
  minutes. He asked Jay to play every 5 minutes for an hour. An obligation now triggers once, when its window opens.
- **Leaving the shop:** arriving ten minutes early for his shift, he left again, because the shift wasn't startable yet.
  Now he waits for an obligation that starts within 20 minutes. When Jay says no, his fallback is his next-best option,
  his shift included, not a walk.
- **Duplicate class breaks:** they were logged once per check-in; now once.
- **Repeated memories:** the same memory came back several times a day. His memory processor had no habituation; now
  a memory that just came back doesn't come back for 12 hours.

**What remains templated, honestly:**
- **Some descriptions are fixed phrasings of real things:** "Got 78 on the networks lab", "At the shop: fixed 2 of 4".
  The outcome is computed; only the sentence is a template.
- **The task reminders and body signals** ("Suddenly remembered…", "Starving") are fixed phrasings of his real state.
- **His decisions are recorded with his reasons.**


## 7. Beta 5: what he does, step by step (roadmap §6)

`life/deeds.ts`, a table in `life.db`. A decision is not a done thing. Every activity he starts, every plan with Jay and every time he reaches out to someone is a deed, with the cause of each step:

- **wanted / decided / attempted**: he chose it (his thought, or the moment's cause), then set off or started.
- **completed**: it ran its expected length, he slept ≥ 5 h, or they answered him.
- **failed**: the world didn't let it happen. The move was refused, the place was closed when he got there, Jay said no, or his choice wasn't possible right now.
- **interrupted**: something he had to do came first: an obligation, a plan, a need, or how late it got.
- **abandoned**: he stopped on his own before the end, or an impulse took over before he started.

Nothing is invented: the record only follows what the rest of his life did. Mind › "What he did lately" shows the steps. The test is `felix-deeds.test.js`.
