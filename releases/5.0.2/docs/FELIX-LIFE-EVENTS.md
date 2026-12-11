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

## 8. Beta 6: bad things happen, with causes (`life/hassles.ts`)

Beta 5 removed the scripted random incidents, which left his days too gentle. The dream validation showed it (FELIX-DREAMS §14). Bad things are back as **risks of a situation**. The chance of each depends on what's actually going on, and the world's dice only decide whether a risk that's really there comes true.

| Where | Hassles | What raises the chance |
|---|---|---|
| On the way | Forgot his laptop charger (then the laptop dies in class); OPUS card left at home (pays a ticket); dozed off on the metro and missed his stop; slipped on ice | Sleepiness, rushing, low self-control; ice, the dark |
| Arriving | Late for class (counted from the real start, not the window that opens early for the trip) or for his shift (Karim notices) | Leaving too late |
| In the stretch he lived | An angry customer, a slammed Saturday; a surprise quiz (goes well if he's prepared); Olivier not doing his part near the deadline; an hour lost to a typo bug; Jay snapping after a loss | Busy days, sleepiness, preparation, the deadline, Jay's stress |
| At a counter (Tim's, Chez Gaby) | The line out the door; out of what he wanted | Peak hours |
| At home | Chloé takes his hoodie; Biscuit struggles on the stairs | Chloé's mood; Biscuit's age and the cold |
| Money | The phone bill comes out on the 1st ($45); "down to $29" | What he has left |
| Parents | Bringing something up becomes **a talk or a fight** | His irritation, fatigue and stress, theirs, trust, and the topic (the DEP is touchy). A fight lowers trust and closeness a little |

**What every hassle goes through:**

- the same path as anything that happens to him: a percept, his feelings (under the welfare limit), his self-esteem, a memory, a reading of someone;
- plus its own consequences: time, money, a relationship, a dead laptop;
- and a recorded cause (`data.why`).

**How often, against people (`test/unit/felix-hassles.test.js`):**

- **Stressor days:** 46% of days have an NSDE-type stressor (arguments, work and school, home and money, people close to him). Daily-diary data has about 40% (Almeida 2005). With every minor annoyance counted, it's 71%.
- **How clean the comparison is:** the rates were set per event before measuring. But the mapping onto NSDE categories was chosen after a first count, so this is a check, not a clean held-out test.

**Bugs the first count exposed, fixed:**

- **He went home ten minutes before class.** The window hadn't opened yet, so he left and came back late. He now doesn't head off when an obligation starts within 50 minutes.
- **Saturday shift:** he could only "arrive" once the shop was open. Staff now go in up to 30 minutes before opening.
- **Wrong category:** "line out the door" applied to lunch at Dawson. It now applies only at counters.

**Other fixes in beta 6:**

- When Jay says no, a plan with him is called off on Jay's side, not marked broken by Félix.
- Félix doesn't text Jay again for 3 hours after a no.
- Naps last at most 90 minutes, with none within 3 hours of the last.
- A plan's pull starts 15 minutes before its time, not 75: "Rocket League at 8" no longer starts at 6:51.
- Experiment K counts Félix's *attempts* to be with Jay (including when Jay says no). It used to count only the times they ended up together, which mixed in Jay's own decisions. After a broken promise: 18 attempts vs 11. Beta 16: Karim's request now comes Thursday afternoon (asked on Tuesday, Félix may notice the clash ahead and cancel on Jay with a rain check, a separate path with its own smaller costs). With learned values, playing with Jay on the kept Thursday makes playing again worth more, so the raw attempt count rose in the kept copy too (20 vs 17); the make-it-up drive is now measured where it acts: 3 choices to be with Jay because he owed him one, vs 0.
- The simulation no longer depends on the real date: finished homework and his "lived" record were pruned against the real clock, and runs across midnight came out differently.

## 9. Beta 7: fixes that the expanded world exposed

Adding places, people and activities changed his days enough to surface older flaws. These fixes are all in `life/engine.ts` and `social/commitments.ts`.

- **Charged every 15 minutes:** an activity's price was charged again at every check-in, since the 15-minute pace (beta 1). He now pays once.
- **Plans were marked done by text:** "Play Rocket League tonight" was marked done by its wording, so every later invitation worded the same way lost its pull and couldn't be kept. It's now keyed by date and plan.
- **A same-day plan was "done" at any hour:** playing at 3:35 pm fulfilled an 8 pm plan. Only playing around its time counts now.
- **Late is now its own outcome:** for a plan with a person, past the 45-minute grace he's late, not gone. Showing up within the next 90 minutes is "kept, late" (a small dent in trust); after that it's broken.
- **Jay's answer and Jay's own plans agree:**
  - If Jay was about to invite Félix for that tonight, he says yes.
  - If he says no for tonight, he drops his own invite for tonight.
  - Before, he could say "too tired tonight" and then invite Félix to play that night.
- **Cold start:** a fresh life that begins asleep at night starts with mid-night sleep pressure, not a rested one, so it doesn't "wake up rested" at 5 am.
- **Experiment K's promise moved from 8 pm to 6:30 pm.** With lateness as its own outcome, the 6-to-9 shift no longer broke an 8 pm promise: he'd show up at 9:15, late. At 6:30 the shift really makes it impossible.
  - Result: Jay's trust is 1.0 when kept vs 0.72 when broken, and Jay said yes 72 vs 65 times out of 74.
  - Félix sought Jay out 14 vs 7 times after breaking it.

## 10. Beta 9: the home and his things (`life/household.ts`, roadmap §13, §15, §16, §17)

Each part of the home has its own state and a reason to act. Each chore happens only when it's needed:

| Part of the home | What changes it | What he does |
|---|---|---|
| The stairs (the duplex's outdoor staircase, his family's and Madame Thibodeau's) | Collect the snow that falls; until someone shovels, she can't get out | Shovelling, his job, from 3 cm. She stops for a word, so their relationship moves too |
| The fridge | Every meal lowers it, the family's too; his mom shops on Wednesdays and Saturdays | Empty, eating at home isn't much of an option: he cooks or eats out (money), or does the groceries himself |
| Clean clothes | One outfit a day | Laundry (washer, then dryer) at two outfits or fewer |
| His room | Gets messier day by day, faster when he's stressed | Cleaning it. Past a point his mom brings it up, and it can turn into a fight |
| A shower | Daily, more or less | Sooner after a workout |
| An appointment | The dentist on December 16 at 10:30 | An alarm an hour before, so he makes it even during exams, when he sleeps in |

### His things

He carries his keys, wallet, phone, OPUS card, laptop charger and backpack, plus a tuque and mitts when it's cold.

- **Forgetting:** leaving home, he can forget one. It's likelier when he's tired or rushing.
- **Leaving one behind:** he can leave one at a place without noticing. Back there, it's usually still there, because the staff kept it behind the counter.
- **Replacing:** a lost tuque gets replaced at the Dollarama when it's cold.
- **What it costs him:**
  - no tuque in the cold means he's cold;
  - no keys and nobody home means he's locked out, waiting on the stairs for his mom.

### Four weeks of December (`felix-home.test.js`)

- shovelling twice;
- laundry 4 times;
- cleaning his room 3 times;
- groceries twice;
- cooking 14 times;
- 24 showers.

### Calibration

The first trial had the fridge empty every week, so he lived on poutine (19 in four weeks). His mom's twice-weekly shop now covers what the family eats (9–13 poutines).

### Not modelled

Thirst, doors and furniture, and clothing beyond winter wear.

## 11. Beta 9 (continued): his phone, getting around, people on the way

### His phone (`life/phone.ts`, roadmap §3)

- **Battery:** it drains with use: scrolling, texting, the metro's bad signal, and faster in the cold. It charges at home, overnight by his bed or plugged in by his desk.
- **When it's dead, or left at home:**
  - no texts out;
  - nothing comes in until it's back, then "Phone back on: 3 messages waiting";
  - no scrolling, and no inviting friends.
- **Notifications:** while he's studying or on the project, an incoming message can pull him off it. It's likelier when his self-control is low or he's bored. It costs about twenty minutes and a little guilt.

### Getting around (roadmap §11, §12)

- **The OPUS monthly pass:** bought at the station machine on his first trip of the month ($58.75, the world's price), if he can afford it; otherwise single fares.
- **Uber:** only when the metro is closed or a storm makes a long walk, and only with money and a working phone. A car can beat the walking route, and the world's validator now accepts that for a car.
- **Missed metros:** the doors close in his face sometimes, more when he's running for it.
- **The map:** while he's travelling, it shows where he is, along the straight line between the two places.

### People on the way (roadmap §18)

- **Running into people:** someone he actually knows (an acquaintance or a friend) whose own week has them on the move along the same way at the same time. About twice a week. They talk a few minutes, or it's a wave.
- **What people ask of him, from their own goals,** once he knows them and they're talking:
  - Benoît needs volunteers for the Christmas market;
  - Hugo fills his Smash tournament;
  - Priya wants the project finished before the deadline.
- **His answer** comes from how much he likes them, his confidence, his boredom or anxiety, and how tired he is. A yes becomes a plan on his calendar.

### First visits (roadmap §19)

The first time he goes somewhere, it's its own experience and memory: "First time at Café Rapido". A Verdun kid has been to most places in the neighbourhood, so only a few are new.

### Other fixes

- **Christmas gifts:** a mall trip covers two gifts, and the last gift is as pressing as the first. Before, he could stop at 95%.
- **His alarm** now also wakes him for any morning commitment, not just class or a shift. Before, he slept through the dentist during exams.

## 12. Beta 10: inside an activity, resuming, discovering (`life/steps.ts`, roadmap §16.1, §16.2)

### Steps inside a work session

A session of studying, the project or code is made of steps, and only the good minutes count as progress:

- **focus blocks:** about 20–50 min, longer when he's alert and in control;
- **breaks:** more of them when he's tired;
- **a snack:** when hunger nags;
- **phone detours:** likelier with low self-control and boredom;
- **a fade:** past a point, nothing more goes in.

When a session ends, his timeline says what it was made of, for example "Worked on the web dev final project for 1.4 h: 3 focused blocks".

How much it differs: alert and in control, two hours gives about 94 good minutes. Tired and low on self-control, about 17, with more phone detours, and it often ends in a fade.

### Resuming

A study session, project stretch, coding, reading or workout he dropped or had interrupted in the last 36 hours pulls him back ("picking up where he left off").

### Discovering

Board-game nights at Café Bloc aren't simply available. He finds out about them by going there, or from someone who goes (Léa, Tom, Karl): "Tom told him about the board-game nights at Café Bloc".

## 13. Beta 10: birthdays (`life/birthdays.ts`, roadmap §9)

- **His own birthday (April 3):** he turns a year older, his friends text, there's cake at supper.
- **His family's birthdays:** cake at supper.
- **His friends' birthdays (Jay, Kevin, Amira, Noémie):**
  - he remembers to text, likelier with a working phone (it reminds him) and good self-control that day;
  - or he forgets, realizes the next day, sends a late text, and the friend minds a little.
- **Dates:**
  - **from his profile:** his own and Chloé's;
  - **authored here:** the others, because their profiles give only a year. They're marked `authored: true` in the file, to change in one place.
