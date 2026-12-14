# Félix's world: the substrate (plan Phase 3)

Written for: Patrick, and anyone working on Félix's world. This covers steps 3.1–3.8 of the former Félix plan (replaced by [FELIX-ROADMAP.md](FELIX-ROADMAP.md)):
what exists in the world, where it is, when it's open, how long it takes to get there, the weather and season, and
what things cost. The code is in `pat-intelligence/personas/human/world/`.

**Status:** implemented and running on the Mac since November 24, 2026. LIFE uses the world for opening hours,
travel, prices and his position. Perception (what he notices of the world) is the next batch, so today nothing in
the world reaches his memory except what LIFE already did before (his trips and activities).

## 1. One clock (3.1), `world/time.ts`

- **There is one time:** the real time in Montréal. LIFE's scenes, the world's changes and his conversations are all
  views of it.
- **Every change carries the moment it happened.** The history's sequence number orders changes made at the same
  moment.
- **Two rules on dates:**
  - a change can't be dated before its entity's last change (the past isn't rewritten);
  - a change can't be dated more than a minute after the clock.

## 2. The record (3.2, 3.7), `world/store.ts`, `FELIX_HOME/world.db`

| Table | What it holds |
|---|---|
| `entities` | One row per thing: typed id, type, name, properties, version |
| `history` | Every change: order, time, entity, before and after, cause, source, idempotency key |
| `rejections` | Changes that were refused, with the reasons |

- **Every change goes through `apply()`:** validate, then commit the entity and its history row together.
- **A refused change is never applied.** It is logged in `rejections` and in the state-change log.
- **Nothing is deleted.** Removing something sets its status to `gone` and records the cause.
- **What validation checks:**
  - valid ids, and the id's kind matches the type;
  - required properties for each type;
  - references to things that exist;
  - coordinates inside Montréal;
  - well-formed opening hours;
  - a cause on every change;
  - prices move at most 25% per change;
  - the date rules above;
  - moves are possible (see §4).
- **Integrity:** the start-up check runs `checkWorld()`. Every entity must be valid, and its history must be in order
  and lead to its current row.

## 3. Verdun (3.3), `world/verdun.ts`

- **Written by hand, not generated.** It's checked by the same validator, and seeded once (a restart adds nothing).
- **What's in it:**
  - 4 areas, 7 streets;
  - the green line (Verdun to Atwater) and the orange line (Lionel-Groulx to Laurier), with 7 stations;
  - 12 places;
  - the river, the river path and the park's trees;
  - 10 prices;
  - the weather and season record;
  - Félix's position.
- **What's real and what's invented** is recorded on everything (`basis`):

| Basis | Meaning | Examples |
|---|---|---|
| real | The name and kind are real. Coordinates are approximate (± about 100 m); hours are a plausible model, not a listing | Dawson, the metro stations, rue Wellington, the beach, the Natatorium, the park |
| real-type | That kind of place exists there; this particular one is invented | the dépanneur, the Tim Hortons on Wellington |
| fictional | Invented for his life | his family's duplex, Haddad Informatique, Chez Gaby, Jay's place, the Mile End bar |

- **Hours** are set per weekday and can run past midnight (the Mile End bar). The beach and the Natatorium open only
  in summer.

## 4. Routes and movement (3.4), `world/routes.ts`

- **The fastest route wins,** combining walking and the metro:
  - walking: straight-line distance × 1.3, at 80 m a minute;
  - the metro: ride times per stretch, a 5-minute wait to board, 3 minutes to change lines;
  - no metro outside its hours (about 5:30 am to 1 am; 1:30 am Saturday night).
- **Typical times:**

| Trip | Time | How |
|---|---|---|
| Home to Chez Gaby | ~2 min | walking |
| Home to Dawson | ~20 min | green line |
| Home to the Mile End | ~50 min | green line, then orange line |

- **LIFE takes its trip times from these routes.** His timeline says how he went ("Took the green line, then the
  orange line").
- **Every move is checked.** It must start where he is, go to a place that exists, and take at least about 80% of the
  route's time. He can't leave again while he's still on the way. A simulated week in the tests has no refused move,
  and the world's record of where he is always matches LIFE's.

## 5. Environment (3.5), `world/environment.ts`

- **What's tracked:**
  - season;
  - sunrise and sunset (NOAA's approximation for Verdun, within a few minutes);
  - darkness;
  - the real weather, as LIFE already reads it;
  - snow on the ground (it stays until it's 6 °C or warmer);
  - ice along the river banks;
  - the leaves on the park's trees.
- **Recorded only when it changes,** with the cause: night fell, snow on the ground, the weather turned, a 5-degree
  step, the leaves are turning.
- **It affects his day:** a walk by the river is less likely in the dark or in slush, and the beach is closed outside
  summer.

## 6. Economy (3.6), `world/economy.ts`

- **What things cost are world records:** gas, STM fares, the poutine at Gaby's, an Iced Capp, ketchup chips, lunch
  at Dawson, the cover at the bar, his wage, RAM.
- **They change only through recorded changes,** each with a cause, and never when someone mentions a price:

| Price | How it changes |
|---|---|
| Gas | Every week, a few cents up or down for a reason (crude oil, the summer blend, a price war…), between $1.30 and $2.10 |
| Food | Maybe once a season: a supplier raise of a few percent |
| STM fares | Every July 1, about 3% |

- **Deterministic:** the same week gives the same change, and a restart or a replay changes nothing.
- **LIFE pays and earns at the world's prices** instead of fixed numbers.
- **The starting prices are authored estimates for late 2026, not live data.**

## 7. Tests (3.8), `test/unit/felix-world.test.js`

- stable across restarts;
- routes and metro hours;
- opening hours (weekday, past midnight, season, closure);
- nine kinds of invalid change rejected and logged, with nothing changed;
- the past can't be rewritten; no move while on the way;
- idempotent changes;
- the economy over 8 weeks, plus July 1;
- the environment (sun times, night, snow that stays and melts, leaves);
- a simulated LIFE week with every move through the world and none refused.

## 8. Limits (honest)

- **The orange line is one 21-minute stretch.** The stations between Lionel-Groulx and Laurier aren't modelled yet.
- **Only 12 places.** Buses, bikes and cars aren't modelled.
- **No real street network.** Walking times come from distances, not streets.
- **Catching up uses today's weather.** When LIFE catches up on past scenes, it uses the current weather (as before),
  not the weather at those moments.
- **Gas prices are a model,** not the real Montréal price.

## 9. A side effect on Experiment S

- **What changed:** real travel times changed his simulated days, so Experiment S ("he revises what he believed when
  he learns more") changed too.
- **What happened:** after Noémie explained her late replies, his reading was within 0.15 of the truth 5 times out of 5,
  as before. But it was "closer than before" only 3 times out of 5.
- **Why:** in the two other cases he was already within 0.05 of the truth before she explained, so "closer" could
  only fail.
- **The criterion is revised (the second time):** "closer than before" now counts only the readings that were off by
  more than 0.15. The "within 0.15 every time" requirement is unchanged.

## 10. Events and the World Persona (batch 6, steps 6.1–6.9)

### Events (`world/events.ts`)

- **An event is a world record** (type `event`): what happened, the place or the people, when it starts and ends, why
  (its cause, and the earlier events it follows from), what a passer-by sees, and whether it's public or private.
- **The contract is parsed strictly:** unknown fields, missing ends, unknown people and impossible times are refused,
  never repaired.
- **It must fit the world:** no closing what's already closed, no "closing" a home, causes must exist, and the same
  thing can't happen twice at once.
- **Every refusal is logged** with its reasons.
- **Consequences go through the validator too:** a closure closes the place and puts up its sign.
- **When an event ends,** what it changed goes back, on time, recorded ("reopened: … is over").
- **Social events** (Jay and Maude fight; Chloé makes the line-up; Noémie's band gets a show) land in the characters'
  own lives: their mood and stress change, they remember it, they know it.
- **Félix hears about other people's lives only when he's with them** (an experience of being told, provenance
  reported).
- **The rules-only world** is a catalogue of ordinary Verdun life, seeded by the day:
  - the dépanneur's inventory day, Gaby's fryer breaking, sidewalk work on Wellington;
  - a snow-removal night, a green-line slowdown;
  - a "help wanted" sign at the shop;
  - people's own news.

  It never proposes something the world refuses, and most days nothing happens.

### The World Persona (`world/persona.ts`)

- **The world's own intelligence,** in English: not Félix, not a storyteller, no drama for its own sake, never deciding
  anything for him.
- **It proposes 0–2 things,** as JSON in the event contract, and the validator decides.
- **What it sees:** world state and people's public lives (where they are in their week, their goals, how their days
  have been).
- **What it never sees:** Félix's memories, mind, dreams, readings or emotions (a test checks).
- **Budget:** at most once every 3 hours and 4 times a day, and only when LIFE runs with the model. It backs off for 6
  hours after a failure or a call over 60 seconds. Without the model, the rules-only world runs instead.

### Taking turns on the model (`inference/turns.ts`, your design)

- **Félix steps aside:** his prepared prompts (slots 0, 1, 2, 4, 5) are saved to disk.
- **The World Persona runs alone,** with the whole cache.
- **Then Félix's prompts are restored,** so his next reply doesn't pay to read his identity again (about 8 seconds).
- **A message interrupts it,** and Félix is restored before he answers. The service already does one thing at a time.
- **Every hand-off is timed** in the log ("turns: Félix → world → Félix").

### 6.1 measurement and 6.9 ablation

- **Measured on your Mac (November 24):** 6 slots sharing one 20,480-token cache; the model process about 6.3 GB of
  16 GB. A seventh slot would mean restarting the model server with new settings, which you asked to approve first. The
  hand-off above makes it unnecessary.
- **The ablation** (World Persona vs the rules-only world, on the same simulated days) is a script:
  `node pat-intelligence/scripts/world-ablation.ts --days 7`. It needs about 28 model calls. **It hasn't been run to
  completion yet:** the first run was stopped because the Mac got loud. It needs a quiet moment and your go-ahead.

### Tests

`test/unit/felix-world-events.test.js`:
- strict parsing;
- world sense;
- closures that end and reopen;
- the context without Félix's private state;
- a fake model sending good and bad proposals;
- the budget;
- the hand-off;
- four weeks of the world on its own with LIFE: consistent, every closure reopened, news only through people, the
  perception boundary intact.

## 11. The expanded world (roadmap §1, PatOS 4.6.0 beta 7)

`world/montreal.ts`, seed version 5, applied to existing worlds as recorded changes.

### What's in it

- **Places:** 78, up from 18, in 26 categories:
  - **Services:** police, fire, the hospital, the CLSC, a walk-in clinic, the borough hall, a post counter.
  - **Daily needs:** pharmacies, groceries, a fruiterie, a dollar store, a hardware store, the SAQ, a thrift store, a used-games store, a barber, a laundromat, banks.
  - **Food and drink:** two cafés, a bakery, five restaurants (including Kevin's parents' phở place, which his profile mentions), a brasserie.
  - **Community and faith:** the community centre, the cultural centre, a church, a mosque, an elementary school, a daycare.
  - **Sport and parks:** the Auditorium, an outdoor rink, a gym, a skatepark, a dog park, parks.
  - **Homes:** the homes of the people around him.
  - **Beyond Verdun:** Atwater Market, the Lachine Canal, Alexis Nihon, the Forum (Cineplex), the Bell Centre, Polytechnique, Cégep André-Laurendeau, Carrefour Angrignon, Angrignon Park, a web agency in Griffintown.
- **New areas:** LaSalle, Griffintown, and the Plateau around Berri-UQAM.
- **The whole metro lines:**
  - the green line, 15 stations from Angrignon to Berri-UQAM;
  - the orange line, 11 stations from Lionel-Groulx to Laurier.
  - UQAM is now a 32-minute green-line ride, and Noémie's apartment is 42 minutes by green then orange.
- **Prices** for the new activities.

### How real it is

The `basis` field says it for every place:

- **real** for public landmarks. Coordinates are approximate, up to a few hundred metres for the ones whose address I know only roughly.
- **real-type** for a kind of place that exists there, with the specific one invented.
- **fictional** for independent businesses and private homes.

Hours are a plausible model, not a listing.

### Places have roles

Each place has `services` and `staff` roles. Most are used:

- **by an activity** (§12 below);
- **by someone's week:** where they work, live or are a regular;
- **by the neighbourhood calendar** (§13).

Twelve are only the city around him: police, fire, the banks, the borough hall, the post counter, the dentist, the laundromat, the mosque, the daycare, the skatepark and the Bell Centre. He passes them, they can close or post signs, and the World Persona can use them. `felix-map.test.js` lists them and fails on any other unused place.

### The map

- Each place gets a ring in its category's colour: food, shops, health, services, community, sport and parks, school and work, homes.
- Chips show or hide each category. Félix's own place always stays visible.

## 12. New things to do, each with a reason (`life/world.ts`, `life/engine.ts`)

| Activity | When it happens |
|---|---|
| Pharmacy run | Only when he's sick (once per illness). Cold medicine takes the edge off the energy cost of being sick; it doesn't cure |
| Walk-in clinic | Only when he's really sick, or for his ankle. The wait is 2–4 h, then what the doctor said becomes a memory |
| A latte at Café Rapido; studying or the project at the café | Café Rapido is a study spot; a latte has caffeine |
| Bakery | Mornings |
| Eating out (phở, pizza, sushi, weekend brunch) | Hunger, fun and money |
| A late shawarma | Late at night, more likely after a night out |
| Skating | December to March, at the outdoor rink or the Auditorium (effortful, so less likely when he's tired) |
| A movie at the Forum | An evening out |
| Christmas shopping | His family's gifts by the 24th. The deadline pulls harder as it nears: a deadline other people are counting on |
| A haircut | Only when it's been 24 days or more |
| Pints with Jay | Thursday to Sunday nights (Jay decides) |
| Board games or a coffee with a friend | Someone from the people around him (§13), free right now, who decides for themselves |
| The dog park with Biscuit | Dog owners talk |
| A neighbourhood event | Only when one is actually on |

### Bugs fixed along the way

- **He was charged every 15 minutes.** Since the 15-minute pace (4.6.0 beta 1), an activity's price was charged again at every check-in, so the live Félix had been going broke. He now pays once, when he starts. In the trial his money went from below zero by December 1 to between $260 and $550.
- **Every goal but the project was labelled "finals"** in his reasons. Each goal now shows its own reason.
- **Events:** an event took the nearest venue instead of the one actually holding the event.

## 13. The neighbourhood calendar (`world/events.ts › communityCalendar`)

A real borough's kind of calendar, on fixed dates and rules, announced two days ahead whoever runs the world (rules or the World Persona):

- the Christmas market at the community centre on December weekends;
- a free choir concert at the church in mid-December;
- the monthly Smash tournament at Pixel Échange on the last Friday;
- pickup hockey at the outdoor rink when it's frozen;
- free Thursday shows at the cultural centre.

People are at these events by their own weeks (Benoît and Louise at the market, Julie at choir, Olivier at the tournament). Events are one of the ways he meets people.

## 14. Beta 8: the bus, snow, and disruptions in routing

- **The bus:** a real-type line along Wellington, from the library to Charlevoix station.
  - Five stops, about every 10 minutes, 5:00 to 1:00.
  - No route number is claimed.
  - It's drawn dashed grey on the map, and the router treats it like any line ("Took the bus along Wellington").
- **Snow:** with snow on the ground, he walks about 20% slower.
- **Disruptions:** the router now knows about a green-line disruption, which adds about 15 minutes of waiting on that line. So another way can win.
  - With the green line slowed, he takes the bus to Pointe-Saint-Charles (28 min) and Charlevoix (23 min).
  - Dawson still needs the metro, and that trip now honestly takes 33 minutes instead of 18.
  - The engine no longer adds the delay a second time.
- **Honestly:** with a 10-minute wait, the metro or walking wins most ordinary trips, as in real Verdun. The bus earns its place when the metro is disrupted.

## 15. Beta 9: the world's own weather (`world/weather.ts`, roadmap §2)

The real Montréal weather feeds LIFE when it's available. The world now also keeps its own weather, which drives the ground under his feet either way and stands in for the whole weather when there's no live feed (simulations, an outage).

- **Days:** each day's high and low come from approximate Montréal monthly normals (1991–2020), plus an anomaly that persists from day to day, so a cold snap lasts.
- **Precipitation:** snow when it's cold, rain when it's mild, freezing rain or a mix around zero.
- **Hours:** the temperature runs between the dawn low and the mid-afternoon high. The wind chill uses Environment Canada's formula.
- **The ground:**
  - snow depth piles up (about 1 cm per mm of water), packs down, and melts above zero;
  - ice forms after freezing rain or a thaw that freezes again, and lasts a day or two (salt, melt);
  - a storm is 15 cm or more in a day;
  - the outdoor rink needs three days below −2.
- **A forecast for tomorrow,** with a forecast's error: about ±2 °C, and an error on the amount of snow.
- **With a live reading:** the real temperature and conditions replace the simulated ones, and snow and ice follow them the same way.
- **Recorded with a cause:** conditions are written to the world when something changes (5 cm steps of snow, ice, a storm, the rink freezing).

### What the weather changes

| Weather | Effect |
|---|---|
| Snow on the ground | Walking is slower, and snow lands on the duplex's stairs (to shovel) |
| Ice | Slip risk |
| A storm | Outdoor plans are less likely; a storm in the forecast sets his alarm 20 minutes earlier |
| Cold | Forgetting his tuque or mitts costs him (he's cold and irritated) |
| The rink | Skating outdoors only when it's frozen; the Auditorium otherwise |

He checks the forecast at night. Something notable (a storm, 5 cm or more, −20 °C) comes to mind as an expectation.

### The model against Montréal (`felix-home.test.js`)

- **January mean high:** −5.4 °C (the normal is about −5).
- **Snow on the ground:** up to about 60 cm over a winter.
- **Freezing rain and icy days:** both occur.
- **Big storms are rare.** None in this run, which is plausible for one winter.
- **The forecast isn't the weather.**

**Honestly:** this is a plausible model of Montréal weather, not a record of any real day. The World Persona doesn't control it yet.

## 16. Beta 10: the map's shapes and place panels; the World Persona knows the neighbourhood (roadmap §7, §10)

### The map

- **Shapes under the places** (`world/geometry.ts`), real places with approximate lines:
  - the St. Lawrence along Verdun;
  - the main streets (Wellington, avenue de Verdun, boulevard LaSalle, de l'Église, Atwater, Sainte-Catherine);
  - the Lachine Canal;
  - the parks along the river, Angrignon Park, Mount Royal.
- **A panel for each place,** when you click its dot:
  - what it is, and whether it's open or closed now (and why);
  - what you can do there;
  - who's working there now, among people he knows;
  - what's going on there;
  - whether he's ever been.

### The World Persona

- **What it sees:** a dozen of the neighbourhood's people who are out and about right now, with their public lives: role, where they are, what they want. It still sees nothing of Félix's private state.
- **What it can do:** propose things in their lives, or for the businesses they run. The validator accepts them, and the event becomes part of that person's life: mood and memory. He hears about it when they talk.
- **Not done:** it doesn't run the weather or have long-term objectives of its own.
