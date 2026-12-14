# Their lives, the world's agenda, continuity (roadmap Part VII, §75–78.1, PatOS 4.6.0 beta 12)

These files were added or changed:
- `social/lives.ts`
- `world/agenda.ts`
- `life/continuity.ts`
- `life/clock.ts`
- `social/characters.ts` and `social/minds.ts`
- `life/engine.ts`

LIFE's new **Their lives** tab shows all of it.

## 1. The main characters' own lives (§78)

Félix's six main people already had:
- schedules, moods and memories of him;
- beliefs about him;
- short intentions (an invite, something to bring up, news to share).

Now they also have the long arc:

| | |
|---|---|
| **Goals** | From each one's profile: Jay's DEP and moving in with Maude, Noémie's band and her harmony class, Amira's photo project and an exhibit, his mom's garden and fewer evening shifts, his dad's big contract and a Habs game with Félix. Progress comes from their own effort (mood, stress) and the dice. Setbacks happen, and after three a goal can be abandoned. Finishing one is their news |
| **Changes in their lives** | Each has its own clock and a cause from their state: Jay picks up Tuesday nights when money's short; Noémie's band gets a Thursday residency once their show goal is far enough along; Amira gets a darkroom slot; his mom covers evening shifts; his dad throws his back out. A change can move their week (an override in `characters.ts › where`), which changes when they're free for Félix |
| **New interests** | Now and then (openness, mood): bouldering, synths, pottery… They shape the plans they make |
| **With each other** | Two of them make plans when both are free in the evening and close enough: a movie at the Forum, board games at Café Bloc, supper for his parents. Time together brings them closer. These are private world events: Félix knows only if told |
| **Their news reaches him** | Their life events become their own memories, which they may share with him through the existing "share" intentions (`minds.ts`) |

**A simulated year:**
- 9 changes in someone's life;
- 58 plans with each other;
- 33 things passed between them, 2 of them distorted.

## 2. Bounded minds, at different levels, compared (§78.1)

**Tiers:**
- **Full mind** (Jay, Noémie, Amira): goals, changes, interests, plans, gossip, and learning what to expect from Félix.
- **Simpler** (his mom and dad): goals, changes and plans with each other.
- **Schedule and mood only** (Chloé).

**Gossip:**
- A fact passes between two people who spend time together, by the teller's openness.
- Now and then it's distorted in the retelling, by the teller's impulsiveness ("got fired" for "quit").
- Who knows a fact, how (their own, they were there, told by whom) and whether their version is distorted are all kept.

**Facts about Félix:** his life events (a lease, the internship, a trip) are known by the people who were there, and can travel from there.

**Expectations:**
- Jay, Noémie and Amira each learn how likely Félix is to say yes to them (Rescorla–Wagner on his answers), and invite him less when he keeps saying no.
- **Tested:** Jay's invitations in 120 days were 96 when he expected a yes and 37 when he expected a no.

**Four things kept apart:**
- what actually happened (`lives.ts`, the world);
- what each character knows (`know`);
- what Félix believes about them (`social/tom.ts`);
- what Félix has learned (his memories).

**The comparison:** the same 16 days, with every character at "schedule and mood only".
- **Their own plans and progress:** 3.80 with full minds, against 0.72.
- **Félix's day:** his activity sequence stayed identical for about the first third, then diverged. Their lives change his.

**Honest note:** these are rule-based agents. Their behaviour isn't evidence that they experience anything.

## 3. Moments that matter, at the right resolution (§76, §76.1)

| Trigger | When |
|---|---|
| **A body signal** | A strong one (pain, a pounding heart, starving) calls for a decision moment right away, not at the next 15-minute heartbeat |
| **With people** | In person and social (not texting): every 10 minutes instead of 15 |
| **On a long trip** | Over 20 minutes: a checkpoint every 10 minutes, so the world he passes, his body and his mind run, but nothing is decided. A short walk is just its arrival |
| **Quiet periods** | Unchanged: the 15-minute heartbeat stays, because his stream of thought shows every 15 minutes |

**A simulated month, decision moments by cause:**
- 1,038 heartbeats;
- 272 activity ends;
- 15 body signals;
- 7 trip checkpoints;
- 692 social moments. That count was with texting counted as "with people", a mistake since fixed.

## 4. The world's own agenda (§77)

**Roadwork:**
- The city's season runs mid-April to mid-November. Never in winter, never two stretches at once.
- There are 2–4 stretches a year on Wellington, de l'Église and Verdun Avenue, each 2–4 weeks, with a sign on the sidewalk.

**Wellington:** a pedestrian street from mid-June to Labour Day, a real Verdun tradition. The sign is renewed every 30 days, because that's the event contract's limit.

**A struggling shop:**
- Pixel Échange's health drifts down slowly, with good and bad weeks; the holidays help.
- Félix's visits add a little: three a week offset about half the decline.
- Below a point the owner puts up a closing-sale sign. If it keeps falling, the store closes for good. If things pick up, the sign comes down.
- **In simulation:** without him it closed after about ten months. With his visits it stayed open, because his visits kept it above the line at the critical moment. Over time, though, the sales path decides more than he does.

Everything goes through the world's validator.

## 5. Continuity, measured (§75)

- **The fingerprint:** 126 numbers.
  - The fast parts: feelings, needs, sleep pressure and debt, the stress hormone, core affect.
  - The slow parts: relationships, trust, what each person believes about him, what places and people feel like, the strongest connections in his association graph, skills, money, his pending intentions.
- **Across a restart:** what was saved against what was rebuilt from disk at start. Measured drift: 0, nothing missing.
- **Across sleep:** before falling asleep against after waking: 0.967 (a night changes sleep pressure and moods, and keeps most of him).
- **Day to day,** the slow parts: mean 0.983, lowest 0.929. Gradual, not in jumps.

## 6. Honest limits

- The rates and odds are this model's.
- The characters' goals and changes are authored from their profiles. Who gets which tier is a design choice, and so is how much each tier can do.
- Continuity of state is measurable. It isn't the same thing as a continuous experience, and this doesn't claim it is.
