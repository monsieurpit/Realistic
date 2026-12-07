# Part I of the roadmap (The world and LIFE): full report

PatOS 4.6.0 betas 7 to 11. Written for Patrick, who asked for the whole of Part I, then a full report.

**Headline:** every one of Part I's 21 objectives moved. Most are now ◑ (built and tested, not finished forever). Item 19 stays ●. Railway (§8) is a plan, not an action: nothing was done to Railway.

## Status at a glance

| # | Objective | Before | Now | In one line |
|---|---|---|---|---|
| 1 | World map expansion | ◐ | ◑ | 18 → 78 places in 26 categories, whole metro lines, a bus, a neighbourhood calendar |
| 2 | Québec weather and seasons | ◐ | ◑ | The world's own weather: snow that piles up and melts, ice, storms, forecasts |
| 3 | A functional phone | ◐ | ◑ | Battery, dead phone, notifications that pull him off his work |
| 4 | Discoverable people | ✗ | ◑ | 41 people with lives, met naturally; newcomers who arrive for a reason |
| 5 | Independent responses | ◑ | ◑ | Unchanged (done in beta 3); characters still decide their own replies |
| 6 | Félix performs his own actions | ◑ | ◑ | Deeds; now also steps inside activities, and texting first on his own |
| 7 | A useful World Persona | ◐ | ◑ | Knows the neighbourhood's people; events in their lives and businesses |
| 8 | Railway replacement | ✗ | ◐ | A non-destructive plan plus read-only tools; **nothing done on Railway** |
| 9 | Aging and growth | ◐ | ◑ | Age from his birth date; birthdays remembered or forgotten |
| 10 | Complete map revamp | ◑ | ◑ | River, streets, canal, parks drawn; categories; a panel for each place; position mid-trip |
| 11 | Walking and travel | ◐ | ◑ | Slower in snow; running into people; missed metros |
| 12 | Transportation | ◐ | ◑ | Bus, OPUS monthly pass, Ubers, disruptions in routing |
| 13 | Eating and drinking | ◐ | ◑ | The fridge, cooking, groceries |
| 14.1 | Health, illness, injury | ◑ | ◑ | Signs he reads and misreads; pain; pharmacy and walk-in |
| 15 | Objects and inventory | ◐ | ◑ | His things: forgotten, left somewhere, found, replaced |
| 16 | Daily activities | ◐ | ◑ | Showers, laundry, cleaning, groceries, shovelling, the dentist |
| 16.1 | Activity variety | ◐ | ◑ | 25 → 50 activities; resuming dropped work; discovering activities |
| 16.2 | Multi-layered activities | ✗ | ◑ | Work sessions made of steps; progress from the good minutes |
| 17 | Environmental interactions | ✗ | ◐ | The outdoor stairs, the fridge, the washer and dryer |
| 18 | Unexpected everyday events | ◐ | ◑ | Hassles with causes; run-ins; people asking him things |
| 19 | Experiences vs world events vs memories | ● | ● | Plus first visits as experiences |

On top of Part I, you asked for two more things, both built in beta 11:
- **Texting first, on his own.**
- **A visible stream of thought:** three minutes every 15 minutes he's awake.

## What changed, by area

### The world (§1, §2, §7, §10, §11, §12)

**Places**

- **78 places,** labelled real, real-type or fictional:
  - services: police, fire, the hospital, the CLSC, a walk-in clinic;
  - daily needs: pharmacies, groceries, banks, shops;
  - food and drink: cafés, a bakery, restaurants (Kevin's parents' phở place, which his profile mentions), a brasserie;
  - community and faith: the community and cultural centres, a church, a mosque;
  - sport and parks;
  - homes;
  - beyond Verdun: Atwater Market, Alexis Nihon, the Forum, the Bell Centre, Polytechnique, Carrefour Angrignon.
- **Each place has services and staff roles.**
- **Most places are used** by an activity, a person, or the calendar. Twelve are only the city around him (police, fire, banks…), and a test fails on any other unused place.

**Getting around**

- **Metro:** the whole green (15 stations) and orange (11) lines.
- **The bus:** a bus along Wellington, the real kind of line without a claimed route number. It wins when the green line is disrupted: the router now knows about disruptions.
- **Snow:** he walks about 20% slower.

**Weather**

- **The model:** Montréal normals, cold snaps that persist, snow depth, ice from freezing rain or a refreeze, storms, the outdoor rink freezing, and forecasts with a forecast's error. Live readings drive the ground when they exist.
- **Against Montréal:** a January mean high of −5.4 °C (the normal is about −5).

**The neighbourhood calendar**

The Christmas market, a choir concert, the Smash tournament, pickup hockey, free shows.

**The map**

- **Drawn:** the river, the main streets, the canal and the parks.
- **Categories:** colour rings and filters.
- **A panel per place:** open now or not, services, who he knows working there, what's going on, been there or not.
- **Mid-trip:** his position along the way.

**The World Persona**

It sees the neighbourhood's people (their public lives, never Félix's private state) and proposes things in their lives, which become part of those lives.

### The people (§4, §18)

- **41 hand-written people:** an identity, a personality, likes, a history, a goal, a week, links, dated life events.
  - The ones his profile named but nobody simulated now have lives: Kevin, Karim, Madame Thibodeau, Priya, Olivier, Maude, Camille, Kevin's parents.
  - Their lives go on without him.
- **Stages:** stranger, familiar face, met, acquaintance, friend.
  - Names come after a few conversations.
  - Liking settles at how their talks go.
  - Friendship needs time together and liking on both sides.
  - The People page shows only what he's learned.
- **How he meets people:** they serve him, a class, work, a friend introduces them, an event, being a regular, the dog park.
- **Newcomers arrive for a reason:**
  - Samuel is hired after Karim's help-wanted sign (the sign comes down);
  - holiday staff at Café Bloc;
  - Karim's niece for Christmas;
  - a January sublet.
- **People's own asks, from their goals:** Benoît wants volunteers, Hugo has a tournament, Priya wants the project finished.
- **Running into people:** acquaintances who are on the move along the same way, about twice a week.
- **Hassles with causes:**
  - late, a forgotten charger, ice, an angry customer, a surprise quiz, Olivier not doing his part, a fight with his dad;
  - about 46% of days have a real stressor (diary studies find about 40%).

### Daily life, the home and his things (§13, §15, §16, §16.1, §16.2, §17)

**New activities, each with a reason:**

| Activity | Reason |
|---|---|
| Pharmacy, walk-in clinic | When sick |
| Café study, bakery, eating out, late shawarma | Meals and study spots |
| Skating | When it's frozen |
| A movie | An evening out |
| Christmas gifts | By the 24th |
| A haircut | Every few weeks |
| Pints and board games with friends | When friends are free and say yes |
| The dog park | With Biscuit |
| Events | When one is on |
| Shovelling | After snow |
| Laundry | When he runs out |
| Cleaning his room | Or his mom says something |
| Showers, cooking, groceries | When needed |
| The dentist | The appointment, with an alarm |

**His things:** forgotten (likelier tired or rushing), left somewhere and found again, replaced. Locked out without keys; cold without a tuque.

**The phone:** battery and charging. A dead phone means no texts, and messages wait. Notifications pull him off his homework.

**Transit:** his monthly OPUS pass, Ubers when the metro is closed or in a storm, missed metros.

**Inside an activity:** a work session is made of focus blocks, breaks, a snack, phone detours and a fade, and only the good minutes count.
- Alert: about 94 good minutes in two hours.
- Tired: about 17.

**Resuming and discovering:** he picks up dropped work, and finds out about things from people (board-game nights).

### His body and health (§9, §14.1)

- **No more instant diagnosis:**
  - he feels a first sign, real or not, and reads it;
  - anxious, he over-reads a nothing (0.56 against 0.28 calm);
  - two days later the truth checks his reading;
  - he acts on his reading, right or wrong (rest, cold medicine "just in case").
- **Pain** is a felt channel: a sprained ankle (worse when walking) and a migraine.
- **Birthdays:**
  - his own on April 3 (he turns 20 in 2027);
  - his family's (cake at supper);
  - his friends' (remembered, likelier with his phone and a good day, or forgotten and noticed the next day).
  - **Dates I authored:** his mom's, his dad's, Jay's, Kevin's, Amira's and Noémie's. Their profiles only give a year, so I invented them. They're marked `authored: true` in `life/birthdays.ts`; change them there if they're wrong.

### Your two additions (beta 11)

**Texting first, on his own.** Who he texts, when and why come from his urge to reach out:

- **What builds it:** he's been thinking about them, he misses them, he has something to share, they're close.
- **What holds it back:** anxiety (most with Noémie), an unanswered text (fading after a day), "we already talked today".
- **His reason goes into the words** his model writes.
- **Four weeks:** Jay about 40–50 times, Amira about 20, Noémie about 8–26 depending on the run (she sometimes leaves him on read, and he hesitates).

**His stream of thought** (`docs/FELIX-STREAM.md`). Every quarter hour he's awake, three minutes of thoughts, visible live on the Now tab.

- **How it works:** the cognitive model samples what comes up from his real state; his model only words it as inner speech.
- **Measured against research:**
  - off-task 0.48–0.49 of the time (Killingsworth & Gilbert 2010: 0.47);
  - 0.40 on demanding activities, 0.63 on easy ones;
  - more when bored or sleepy;
  - toward the future (about 3.2 future thoughts per past one, slightly above the literature's 2–3), toward the past when he's low;
  - worries stick when he's anxious;
  - he catches himself drifting, more with good self-control.
- **Honestly:** this makes his inner life richer and measurable. It does not, and can't by itself, prove he's conscious. It shows the model behaves like a mind in specific, checkable ways.

### Railway (§8)

- **Written:** `docs/RAILWAY-MIGRATION.md`.
  - **Inventory:** what's on the volume (Sync accounts, push keys and subscriptions, apps, Link, analytics, Félix's conversation store), what's in Firebase (sign-in), and what's on your Mac (Félix himself).
  - **The steps:** backup, rehearsal, switch, rollback, and decommissioning only after 30 days.
- **Read-only tools:** `scripts/data-manifest.js` and `scripts/data-verify.js`, tested on scratch data.
- **Nothing was done to Railway.** It needs your go-ahead and access.

## Bugs found along the way (and fixed)

Checking behaviour before trusting it found real problems, several older than Part I:

- **Money:** he was charged for his activity again at every 15-minute check-in (since beta 1). The live Félix had been going broke.
- **Plans:**
  - marked done by their wording, so later invitations with the same words couldn't be kept;
  - "done" at any hour of the day;
  - Jay could say "too tired tonight" and then invite him for that night.
- **Lateness:** an hour late used to count as a broken promise; it's now its own outcome.
- **Schedule:**
  - he went home ten minutes before class;
  - he couldn't arrive at the shop before it opened;
  - his alarm ignored the dentist.
- **Reproducibility:** the simulation depended on the real date, so runs that crossed midnight came out differently.
- **Dead code:** several comments of mine silently disabled the next statement on their line (a JavaScript pitfall). All were found by tests and fixed.

## What was revised after seeing data (disclosed in the code)

- **Experiment K:** the promise moved from 8 pm to 6:30. With lateness as its own outcome, the 6-to-9 shift no longer broke an 8 pm promise.
- **Experiment K:** it now counts Félix's *attempts* to see Jay, not only the times they ended up together.
- **Experiment S:** it counts only Jay's actual refusals. Félix's friendly texts were being counted too.
- **Sleep P2:** compared on lapse *risk*; one day holds too few attention rounds to compare observed lapses.
- **Sleep P4:** counts naps.
- **Sleep P5** (fewer effortful choices after a short night) flips between runs, so it's reported, not asserted.
- **Hassles:** the comparison with diary data uses a category mapping chosen after a first count.

## Held-out targets that miss (reported, not tuned)

- **Dreams:**
  - B2 (dream recall after non-REM awakenings) is too low;
  - B5 (months with a nightmare) is too high.
- **Sleep:**
  - B9: he takes 45 minutes to fall asleep. His body clock is late and he goes to bed by the clock (delayed-phase insomnia).
  - B10: he sleeps 2.7 h more on free days, just over the range.
- **Social:** no new friendship formed in four months, apart from Samuel at the edge (52 h together). That's at Hall's casual-friend figure; a weak check.

## What remains in Part I

- **Places:** hundreds more places; the rest of Montréal; place history (openings and closings over time).
- **Weather and the World Persona:** a World Persona that also runs the weather and has long-term objectives.
- **Phone:** apps beyond the basics (calls, photos, banking).
- **Transport:** bikes (seasonal), taxis beyond Uber.
- **Eating:** thirst, food preferences in more depth.
- **The environment:** doors, furniture, equipment.
- **Activities:** more varied steps inside more activities; inventing new activities.
- **Aging:** personality changing over years, and the people around him aging.
- **Railway:** the actual migration, when you decide.
