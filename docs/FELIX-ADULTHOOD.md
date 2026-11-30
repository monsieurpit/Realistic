# Félix grows up: work, love, trips (roadmap §21–23, PatOS 4.6.0 beta 11)

Three modules sit in `pat-intelligence/personas/human/life/`, wired into `life/engine.ts` and shown in LIFE's new **Life** tab (view `adult`):
- `career.ts`
- `romance.ts`
- `travel.ts`

Money is in `docs/FELIX-MONEY.md`, and warm or cold in `docs/FELIX-BODY.md` §10.

## 1. The rule they share

Nothing here is scripted to happen. Each thing that comes up comes from his life, or from someone else's: an answer, an opportunity, an offer. Each decision is made by whoever it belongs to:
- his, from his state;
- theirs, from theirs.

"Yes" from someone else is always their own dice and their own reasons.

## 2. Work, the end of school, his own place (`career.ts`, §21)

**Where he starts (his profile):**
- His last year of Computer Science Technology at Dawson.
- He needs an internship for winter 2027. He applied to nine places and heard back from two:
  - The agency in Griffintown interviewed him. It went "okay, I think", and they decide around December 9.
  - The other ghosted him after a coding test.

**Applications:**
- **When he sends them:** an evening on his laptop, at most every two days, while he still needs an internship. The need is greater with his anxiety and as January 19 gets closer.
- **Where to:** only employers he isn't already waiting on, and not one that said no in the last two months, from a list of 22 plausible Montréal employers.
- **Replies:** each application gets an answer in 5–20 days, or never. Most never answer, and silence becomes "ghosted" after 30 days.

**Interviews:**
- An answer is an interview or a no. The interview is in person (the agency, or an office downtown) or by video from his room, and it becomes a commitment in his calendar.
- How it goes depends on his programming skill, his confidence, his nerves and how rested he is.
- The decision 4–12 days later depends on his skill, how the interview went, and a referral if Daniel (who works at the agency) knows him well enough.

**Offers:** he takes the first internship offer and withdraws from the rest, cancelling any interviews still in his calendar. A second offer gets "no, thanks".

**The internship:**
- January 19 to April 30, 2027, on weekdays, at $18/h, at the employer's office.
- Pay goes through his payday.
- His last semester is the internship, so there are no classes after the holidays (`offSchool`).

**After:**
- His DEC, once the internship is done.
- A job search from March, with job offers starting after the internship ends.
- **A lease for July 1** (Québec's moving day), considered March to May. He signs only if:
  - he has a job;
  - he has about $1,500 saved;
  - he wants to (steadier when he feels capable).
- Jay decides separately whether he wants out of his parents' place too (his own dice, once a year):
  - with Jay: a 4½ in Verdun at $725 each;
  - alone: a 3½ at $1,250.
- **Rent and loans** come out on the 1st. Loans use standard amortization: interest first, then principal.

**Simulated** from Nov 28, 2026 to Feb 5, 2027 (rules only):
- 14 evenings of applications;
- rejections and ghosting;
- one video interview, then an offer he accepted (a fintech startup downtown);
- 13 internship days from January 19, paid on payday.

**Not yet:** moving his LIFE home to the apartment on July 1 (his parents not there, his own groceries). For now the lease, the rent and the move-in date are recorded.

## 3. Dating, and what two people decide (`romance.ts`, §22)

**His side:**
- How drawn he is to someone. Noémie, from his profile: a lot. Someone he has met: only sometimes, by the dice of chemistry, and only from people he actually knows. Following his profile, these are women around his age.
- **The nerve to ask** builds from:
  - his attraction;
  - closeness;
  - confidence;
  - having seen her lately.
- It's held back by:
  - his nerves;
  - a recent no (four months);
  - a recent "maybe" (a month).
- Even on a brave day it rarely tips. When it does with Noémie, it goes through his own intention ("Ask Noémie out", source `self`), so the act, her answer and his feelings are the same real events as everything else he means to do.
- **Checked:**
  - median wait: months;
  - very anxious and unsure of himself: never in 400 days.

**Her side:**
- Her answer is hers (`social/respond.ts › answer`): her closeness, trust, mood and what she's figuring out.
- If she's seeing someone, it's no.
- Her life goes on without him: single, she can start seeing someone (her own dice, from her openness), and it ends on its own clock. He hears about it ("Jay mentioned it").

**Together:**
- **Dates:** about once a week, on a Friday or Saturday evening when both are free, at a café, the phở place, sushi or the market. Each one goes well or not, from:
  - his mood, nerves and sleep;
  - her mood;
  - how well they fit (drawn once per couple; neither knows it).
- **Satisfaction:** each of them is satisfied separately, and each settles over time toward how well they really fit, with ordinary ups and downs.
- **Disagreements:** they have causes, which come from the state:
  - he cancelled on her (a broken commitment to her);
  - he went quiet for days;
  - his stress;
  - summer plans;
  - something that came out wrong.
- A disagreement gets talked out (more likely with trust and warmth) or lingers, and trust drops.
- **Official:** only when both want it.
- **Drifting:** when they barely see each other.
- **A breakup:** by either of them, when one is unhappy enough.
- **Engaged:** only when:
  - both are at least 22;
  - they're more than two years in;
  - both are happy;
  - money isn't on fire;
  - both want it.
- The wedding comes a year or so after.

**Checked:**
- In 4-year simulations of a couple, about a third end within 20 months. That's in line with Rhoades, Kamp Dush, Atkins, Stanley & Markman (2011), who found 36.5% of unmarried 18–35-year-olds' relationships ended over 20 months.
- Most who keep dating make it official.
- Engagement is rare (5 of 60 couples by age 23; in Québec most couples marry around 30, if at all).
- Never engaged before both are 22 and two years in.
- Official never happens if only he wants it.

## 4. Trips (`travel.ts`, §23)

**Chances come from his life, and each comes up only some years:**

| Trip | With | How often | Cost |
|---|---|---|---|
| The week at the family camp on Lac Kénogami, where his dad fishes every summer (and grand-maman Lise in Jonquière) | family | 85% of years | $60 |
| A few days at grand-maman's after Christmas | family | 35% | $20 |
| The Québec City Carnival in Jay's Mazda, Airbnb split three ways | Jay and Maude | 55% | $170 |
| Ottawa (an exhibit at the National Gallery) | Amira | 30% | $150 |
| Camping at Oka | friends | 40% | $90 |
| A weekend in Mont-Tremblant | a girlfriend, once official | 50% | $260 |
| New York by bus, after graduating | Jay | 25% | $650 |

**Deciding, in order:**
1. Two trips already this year: no.
2. School, the internship or work on those days: no. A family summer week is possible if he can take the days.
3. He can't afford it, or money is tight: no.
4. Otherwise, whether he wants to: how close he is to who's going, novelty, how he feels, and the cost.

A yes is booked and paid. If his shop shift falls on those days, he asks Karim for the time off.

**Going:**
- He leaves on the morning of the first day, unless he's too sick, in which case the trip goes without him.
- While away he's at `away`: the trip's own activities in order ("Québec City: the night parade"), free time, sleep. Nothing that needs home or the city.
- He comes home on the last evening, with a memory of the best part.

**Checked:**
- Never more than two trips a year.
- The cap says no sometimes.
- School, work and money say no before wanting does.
- In LIFE, a planted Carnival trip: left Saturday at 9:00, the night parade and the ice palace, slept there, came home Sunday evening, kept a memory.

**Not yet:** a place on the map for the trip itself (he's "away"); things going wrong on a trip.

## 5. Honest limits

- The weights are this model's. Wages, rents, prices and the list of employers are plausible estimates.
- The trip and romance chances are authored from his profile.
- These modules describe behaviour, not experience. A "breakup" here is a recorded change in his state and memories: his model's behaviour, not something felt.
