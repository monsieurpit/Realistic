# Félix over the years, part 2 (PatOS 4.6.0 beta 20)

More of what has to change slowly and realistically for Félix to develop over years. These complement FELIX-LONGRUN and
FELIX-DEVELOPMENT. Tests: `test/unit/felix-years.test.js` (10 tests).

## §1 His body clock matures (`life/physiology.ts`)

- **The science:** the chronotype is at its latest around 20, then advances by about 6 minutes a year (Roenneberg et al.
  2004).
- **In the model:** his circadian phase gets a weak daily pull toward his age's set point. The set point is 18.5 h (the
  alertness peak) until 20.5, then half an hour earlier by 25.
- **His life still decides:** his actual sleep keeps entraining the clock, so late weekends still delay it.

## §2 Short winter days (`life/season.ts`)

- **Daylight in Montréal** runs from about 8.5 h in late December to 15.5 h in June.
- **The push:** short days add a small daily push toward sadness and tiredness, at most about 0.02 on the shortest days.
  - It is weighted by his neuroticism (which matures).
  - It is reduced by the daylight he got outside.
  - It goes through the welfare limits, and it stops at the spring equinox.
- **Basis:** seasonal mood in large samples (Golder & Macy 2011); winter SAD is about 2–3% in Canada, with milder winter blues
  more common (Levitt et al. 2000).
- **He isn't told any of this.** He'd have to notice the pattern himself.

## §3 Habits on a real timescale (`life/plasticity.ts`)

- **The science:** automaticity grows per day of repetition, along an asymptotic curve: 95% after a median of 66 days, with a
  range of 18–254 (Lally et al. 2010).
- **Effort matters:** effortful habits form slower.
  - Test: simple habits take 51 days, ordinary ones 67, training 135.
- **Repeating a habit twice in a day doesn't count twice,** and missing a day barely matters.

## §4 A career that moves (`life/career.ts › jobDay`)

- **His manager:** each job has one, drawn per job. Manager quality is the main driver of job satisfaction (Gallup 2015), along
  with stress and pay.
- **Raises:** at each anniversary, about 2–5.5%, more with skill and conscientiousness, plus a bonus after a course.
- **Looking elsewhere:** he starts quietly looking when satisfaction stays low, and stops if things improve.
- **Changing jobs:** a new job pays about 8% more.
- **Layoffs:** about 7% a year (StatCan's monthly layoff rate is around 0.5–0.7%).
- **Courses:** a course or certification he signs up for himself, when getting ahead matters to him.
- **Job history:** past jobs are kept, with how each one ended.
- **Test (40 careers × 3 years):**
  - 72 raises;
  - 6 layoffs;
  - 11 job searches;
  - about $27.29/h after 3 years.

## §5 The chapters of his life (`life/periods.ts`)

- **The science:** autobiographical memory is organized in lifetime periods ("when I was at Dawson", "when I lived with
  Jay"), bounded by transitions (Conway & Pleydell-Pearce 2000; Brown et al. 2016).
- **When a period changes:** it opens and closes when one of his roles really changes:
  - where he lives;
  - what he does;
  - who he's with.
- **What a period keeps:**
  - its dates;
  - a name in his terms;
  - the notable things that happened in it;
  - how he felt over it.
- **In a 4-year run,** for example: at home → Dawson → the internship at a SaaS startup → working at a fintech downtown →
  living in his own place.

## §6 Friends from work, and friendships that fade (`social/colleagues.ts`)

- **Colleagues:** each internship or job brings 3–4 of them, each with their own click with him.
- **Becoming friends:** workdays add hours. Friendship follows Hall's (2019) hours, and only when they click: about 50 h for a
  casual friend, 90 h for a friend, 200 h for a close friend. Test: in a year at work, two became friends and one a casual
  friend.
- **After he leaves:** without contact, those friendships fade back.
- **Fading in general:** for everyone, closeness fades after two weeks without seeing or texting someone. It fades about four
  times faster for friends than for family (Roberts & Dunbar 2011).
- **Upkeep and ceiling:**
  - Closeness has diminishing returns: the hundredth evening adds less than the first.
  - It needs upkeep: there is a slow pull back toward the middle.
  - Over 4 years, his closest friends settle around 0.8–0.9 instead of pinning at the ceiling.

## §7 Their lives take them elsewhere; parents get older

**Life moves.** These come from their own goals, and each happens once:
- Amira's master's in Toronto, for about two years;
- Jay moving in with Maude;
- Noémie's band on a short tour.

**His parents:**
- his mom hurts her back lifting a patient and rests at home for three weeks;
- his dad is told to watch his blood pressure;
- Électrique Bergeron has slow stretches and busy ones.

**Not done:** Grandma (Nana) getting older, and anyone dying. That is Patrick's call.

## §8 Montréal's year (`world/events.ts › communityCalendar`)

**Added, at real places and approximate real dates:**
- Canadiens home games (Oct–Apr, Bell Centre);
- the Francos, the Jazz Fest and Just for Laughs (Quartier des spectacles);
- Nuit blanche (early March);
- the Saint-Jean show in the park;
- moving day;
- Halloween;
- Black Friday (Alexis Nihon).

**Waiting for their places to exist in his world:** Igloofest, Osheaga and the Grand Prix.

## §9 Rent, a changing neighbourhood, tech moving on

- **Rent:** the lease renews every July 1 with an increase of 4–6.5%. The Tribunal administratif du logement's guideline was
  5.9% in 2025. Gentrification adds to it.
- **A condo project:** in some spring, a condo project is announced on Wellington. It is built over about 14 months (its site
  renewed monthly in the world's contract) and finished as new condos, adding rent pressure nearby.
- **Tech prices:** RAM drifts cheaper month by month.
- **His wants:** once he has bought what he was saving for, a next want comes up some weeks later from his interests (more RAM,
  a keyboard, a second monitor, a phone, a GPU), at the day's price. Tech gets about 12% cheaper a year.

## §10 Remembering people over months (`conversation/loops.ts › history`)

- **Since when, and how long:** his notes say since when they've been talking, and how long since last time ("it's been 3
  weeks").
- **Shared laughs:** when someone laughs at a line of his, it's kept. It can come back as a callback now and then, and it fades
  after a few months unless it's reused (shared humour and closeness: Bitterly, Brooks & Schweitzer 2017).

## Also fixed

- **Two thought windows in idle moments:** they no longer merge into one long one.
- **Experiment F:** the error tolerance is 0.1 min, disclosed.
- **Closeness rounding:** it no longer freezes small gains.
