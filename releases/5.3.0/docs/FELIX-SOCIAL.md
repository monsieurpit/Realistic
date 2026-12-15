# Félix: characters, relationships and commitments (plan batch 5, steps 5.1–5.8)

Written for: Patrick, and anyone working on the people in Félix's world. The code is in
`pat-intelligence/personas/human/social/`.

**Status:** implemented and running on the Mac since November 24, 2026.

## 1. Characters (5.1), `social/characters.ts`

- **Who:** Jay, Noémie, Amira, his mom, his dad, Chloé.
- **Each has:**
  - a personality: warmth, reliability, impulsiveness, openness;
  - goals;
  - a week of their own in the world's places;
  - a small emotional state (mood, stress);
  - closeness and trust toward Félix;
  - what they know;
  - their memories of him.
- **Their weeks follow his profile:**

| Character | Their week |
|---|---|
| Jay | A DEP in auto mechanics; the Couche-Tard on Wellington, sometimes nights |
| Noémie | UQAM, band rehearsals, a café shift |
| Amira | Concordia |
| His mom | The physio clinic |
| His dad | Job sites |
| Chloé | Monseigneur-Richard, volleyball after school |

- **A fix:** the older Phase 6 code had Jay at "the Provigo" and studying at Dawson, which contradicted his profile.
- **Migration:** the old per-person state (`life.db › npcs`) carried over once, closeness and mood intact. The characters
  live in `life.db › characters`.
- **New places in the world for them:** the Couche-Tard, the clinic, Monseigneur-Richard, Concordia, UQAM.

## 2. What characters know (5.2)

- **Seeing it:** they perceive world changes with the same rule as Félix, from where they are, asleep or awake, indoors
  or out ([FELIX-PERCEPTION.md](FELIX-PERCEPTION.md)). Someone outside the modelled area perceives nothing of Verdun.
- **Being told:** when Félix spends time with someone (Jay, his family at supper), he tells them what he noticed in the
  last two days.
- **Every fact records how they know it (saw or told) and since when.** The tests re-check each "saw" against the rule,
  and each "told" against a moment Félix was actually with them.

## 3. Relationships change through events (5.3)

- **The slow fading with time is gone.** A month apart changes nothing between them by itself.
- **What changes it:**
  - time together (closeness up);
  - a promise kept (trust up);
  - a promise broken (trust, mood and closeness down).
- **Every change is logged** with its cause in the state-change log and in the character's memories.
- **Trust changes their decisions:** Jay says yes less when Félix hasn't kept his word, and below a point he says so ("you'd
  probably bail anyway").

## 4. Commitments (5.4), `social/commitments.ts`

- **One model for:**
  - promises;
  - plans;
  - tasks (school assignments, from his mind);
  - obligations (his shifts, or an extra shift Karim asks him to cover).
- **Created from:** plan memories from conversations, accepted suggestions, LIFE and his mind.
- **Statuses:**

| Status | When |
|---|---|
| kept | He did it in its window (±90 min; for a shift, most of it) |
| broken | The window passed and he didn't |
| lapsed | Nothing in his life can be checked against it; no consequence |
| cancelled / postponed | Recorded with the reason |

- **What breaking one does:**
  - the person trusts him less;
  - he feels guilty and remembers it;
  - for a week he wants to make it up (he chooses to be with them more);
  - a user he let down gets an apology (5.7).

## 5. Suggestions are evaluated, not obeyed (5.5), `social/suggestions.ts`

- **Every suggestion is checked against his life** ("wanna get poutine at 9?", "tu viens au party samedi?"):
  - **a hard no:** his shift or classes, something he already said yes to, the middle of the night, the place closed
    then. He declines or offers another time.
  - **a soft no:** broke, exhausted, things tense with them. He declines or postpones.
  - **otherwise yes.**
- **The decision is the first note of his reply.** An accepted one becomes a commitment, unless his reply says no anyway.
- **Every decision is logged.**

## 6. Reading people (5.6), `social/readings.ts`

- **Something ambiguous from someone** ("we need to talk later" with no emoji, a meme that might be about him) gives a
  reading of what they feel, with a confidence.
- **His own state tilts it:** anxious, he reads it darker; confident, lighter.
- **The truth is the character's own** (their goals and mood). When he learns it (Amira explains, Jay tells him), the
  reading is checked as right or wrong, by how much. The record of these checks is how well he reads people.

## 7. Texting first, tied to commitments (5.7)

- **Two new reasons to text first:**
  - an apology he owes: always sent;
  - a plan with them coming up in 1–3 hours: "still on?"
- **A broken plan with a user** costs some of their trust, once.

## 8. Experiment K: consequences change later behaviour (5.8), `social/experiment.ts`

- **Setup:** two copies of the same Félix and the same week. Tuesday he promises Jay Rocket League Thursday at 8. In one
  copy only, Karim asks him to cover a shift Thursday 6–9 (the one manipulation). Everything after that follows LIFE's
  own rules.
- **Result (supports):**

| | Kept it | Bailed |
|---|---|---|
| Jay's trust | 0.84 | 0.68 |
| Jay's chance of saying yes | 0.90 | 0.84 |
| Jay said yes, when free | 67/74 | 64/74 |
| Félix chose to be with Jay | 9 times | 14 times (making up for it) |
| Guilt right after | 0.09 | 0.24 |

  He remembers letting Jay down.
- **Limits:**
  - the cause is manipulated;
  - Jay is a rule-based character;
  - one promise over 14 days shows the mechanism exists, not how large it is in general.

## 9. Tests

`test/unit/felix-social.test.js`:
- characters and migration, with no fading over time;
- knowledge boundaries (re-checked);
- commitments: kept, broken, lapsed;
- suggestions: shift, closed place, the middle of the night, his wallet, yes;
- readings tilted and checked;
- Experiment K.

## Characters text back on their own terms (roadmap §5, PatOS 4.6.0 beta 3)

- **Before:** Noémie's replies to Félix were fixed lines chosen by her situation: "omg sorry I fell asleep" whenever
  she'd been asleep, "lol yesss, you coming saturday?" whenever she was free. Félix also texted her at random,
  including at night, so the same line kept coming back.
- **Now (`social/replies.ts`), two separate steps:**
  1. **Her decision, from her own state:**
     - **whether she answers at all,** or leaves it on read. That depends on closeness, mood, how reliable she is, and
       how many of his texts are already waiting (each one lowers the chance);
     - **when:** once she's free and awake (after rehearsal, class or her café shift), sooner if she's impulsive;
     - **whether she mentions why it took a while:** warm people explain more often;
     - **her tone:** warm, neutral or short, from her mood and closeness.

     Deterministic, from the world's dice.
  2. **Her words,** written by the World Persona from her profile, what she was doing, how she is with him and her
     memories of him. This happens at a live moment, taking its turn on the model (at most 3 replies per moment).
     Without the model, LIFE records what she did ("Noémie answered, a while later"; "she'd been at band rehearsal"),
     never a made-up quote. What she wrote becomes one of her memories of him.
- **He doesn't text her** between 23:30 and 8:00.
- **Tests:** `test/unit/felix-replies.test.js`. They check:
  - her decision follows her state;
  - texts already waiting lower the chance of an answer;
  - at rehearsal she answers after it ends;
  - her tone varies;
  - the fixed lines are gone from the code;
  - the World Persona's prompt holds only her side;
  - no quote exists before it's worded.
- **Side effect on Experiment S:**
  - Since he no longer texts at night, her replies rarely reach him while he can't look, and she only sometimes explains
    a delay.
  - S's "seen late" and "revised toward the truth" measures had no cases in its 14 days. They're now reported rather
    than gated.
  - Its mechanisms are still asserted: people decide for themselves, he learns Jay's patterns, and her mood at the show
    matters.
- **Beta 4: every friend, and real conversations.**
  - **Who he texts:** Jay, Amira or Noémie, from most free moments on his phone (not sleep, class, work or a workout;
    at least 2 hours between bursts). Who gets the text depends on how close they are, how long it's been, and his
    crush.
  - **His words:** written by his own model at a live moment, from his situation, who they are to him, how he feels,
    his day and their last texts. They go through the language checks. Without the model, LIFE records "Texted Jay",
    without inventing words.
  - **Their reply:** still their decision. The World Persona's words answer what he actually wrote, with their last
    texts in view (`npcs.thread`).
  - **Memories:** both sides become memories of each other.

## The other characters' minds (roadmap §78.1, PatOS 4.6.0 beta 5)

`social/minds.ts`, tested in `test/unit/felix-minds.test.js`. Deliberately simpler than Félix's architecture, and
different for each person: their personality sets how they read him, how reliably they follow through, how often they
plan.

- **Beliefs about him:** reliable, cares about them, around.
  - **Built only from what they lived with him:** a promise kept or broken, a text, time together, an invitation
    accepted or declined.
  - **Read through their own trust and warmth:** the same broken promise is "something came up for him" to someone who
    trusts him and "he doesn't really care" to someone who doesn't. So their beliefs can be wrong.
  - **What they shape:** whether they answer his texts, whether they make plans with him, and whether Noémie says yes.
- **Intentions of their own, from their goals and situation:**
  - Jay wants to play after a few days apart.
  - Noémie wants him at her show.
  - Amira proposes a photo walk.
  - His mom brings up his sleep after short nights.
  - His dad brings up the DEP.
  - Chloé asks for help with her laptop.
  - Jay, Amira and Noémie share their own news (what really happened in their lives). Bad news comes as "can we talk
    later?", which Félix reads through his own mood; the truth comes out when he hears from them.

  They act when they're free (by text) or when they're with him (in person). They forget more often the less reliable
  they are, and let stale intentions go.
- **His answers to their invitations are his decision:** is he free then, how tired or lonely is he, how close are
  they. A yes becomes a plan, his reply is written by his model, and their belief about him moves with his answer.
- **Their own evenings:** Jay and Amira go to a movie, his parents go out for supper. These are real private events in
  the world; he hears about them only if one of them tells him.
- **LIFE's People view** shows what each of them thinks of him, what they mean to do, and how they read the last thing
  that happened.
- **Not evidence of anyone's experience:** these are rule-based agents, there so that Félix faces people who decide for
  themselves.


## What he thinks they know (roadmap §46.1, PatOS 4.6.0 beta 5)

`social/tom.ts`. Félix keeps a model of what each person knows about the world. It is built **only from his own evidence**, never from what the characters really know (`characters.ts › knows`, which he can't see; a test checks that `tom.ts` never reads it):

- **saw-with-me**: they were there, awake, when he noticed it. He assumes they saw it too, and he can be wrong.
- **i-told**: he told them.
- **they-told**: they told him, for example when he asked about a closed place.

Asked about a person and a thing, the model gives one of three answers:

- **knows**: what they have matches what he knows now.
- **outdated**: they saw or heard a state that has changed since. This is a false belief.
- **unsure**: he has nothing to go on, so it says nothing rather than guess.

When he's with someone, he tells them only the things he thinks they don't know or have wrong. An outdated picture comes to mind as an inferred percept ("Jay probably still thinks Gaby's is closed").

The tests (`felix-tom.test.js`) check it three ways:

- **The classic false-belief task.** It is checked against what Jay actually believes.
- **400 random false-belief cases.** The model is compared with a baseline that assumes everyone knows the world's current state. It must beat that baseline, and its only errors must be cases where Jay learned something on his own.
- **LIFE.** Whenever he thinks he told someone something, they really were told.

## The people around him (roadmap §4, PatOS 4.6.0 beta 7)

`social/population.ts`. There are 41 people, written by hand. These aren't the six main characters (who have their own minds); they're everyone else.

### Who

- **People his profile names, now with lives:** Kevin, Karim, Madame Thibodeau, Priya, Olivier, Maude, Camille, and Kevin's parents.
- **People who work where he goes:** the baristas at Café Rapido, the pharmacist, the hardware-store owner, the barber, the used-games store owner and clerk, Gaby, the dep owner, the Tim's shift lead, the walk-in doctor, the bartender, the librarian and the evening desk clerk, the community-centre coordinator, the shawarma cook, Biscuit's vet.
- **His classmates.**
- **Neighbours and regulars:** the lady with the little dog, the old man with the husky, the night-shift ER nurse, a developer at the Griffintown agency and his partner, a choir volunteer.
- **Friends of his friends:** Jay's coworker, Noémie's drummer, Amira's photographer friend, Kevin's friend from Poly.

### What each person has

- a name, age and role;
- a Big Five personality;
- what they like;
- a history, a goal, and how he'd describe them before knowing their name;
- a week: work, school, the places they're regulars at;
- links to other people;
- dated events in their lives.

### They live without him

- Where they are follows their week, even when he isn't there.
- Their moods drift around a baseline set by their personality.
- Students get stressed during finals.
- What's coming in their lives happens on its date (Léa sells her first illustration on December 9).

### Stages

| Stage | What it means |
|---|---|
| stranger | |
| familiar | a face he recognizes ("the barista with paint on her hands") |
| met | they've talked and he knows the name |
| acquaintance | he knows a bit about their life |
| friend | they can hang out |

People who are named in his profile start where his history puts them. His classmates have been "met" since August.

### How he meets people

One first moment per visit. How likely they are to talk depends on the kind of moment:

- they serve him;
- they're in his class;
- they work with him;
- a friend introduces them;
- an event;
- being a regular at the same place;
- the dog park.

Their sociability, how open he is right now (loneliness and confidence raise it; anxiety and sleepiness lower it) and their stress all count. Names come after a few conversations, rarely the first.

### Liking and closeness

- **Liking** is a running average of how their conversations go: shared interests, their agreeableness, both moods. It isn't a counter that only climbs.
- **Closeness** grows with hours together and liking on both sides.
- **Friendship** needs closeness ≥ 0.4 and liking ≥ 0.55 on both sides.
- Talking, they tell him their news once he knows them.

### Hanging out

- He texts a friend his age who is free right now (not his boss or the 84-year-old downstairs).
- They decide from how much they like him, their sociability, their mood and their stress.
- A no holds him off for 12 hours. A yes means no second invite that evening.

### The People page

It shows what he knows, never more:

- a familiar face has no name;
- he learns a role when they meet;
- a history once they're acquaintances;
- their goals and where they are now once they're friends.

Acquaintances and friends appear on the map.

### Tests (`felix-population.test.js`)

- **Whole people:** every person has an identity, real places and real links.
- **Their lives go on.**
- **Meeting takes time:**
  - a name on the first visit is rare (< 12%);
  - forty purchases don't make a friend;
  - less in common means less liking.
- **Five weeks in LIFE:**
  - he notices new people where he goes (the evening barista, the shawarma cook, the librarian, the library clerk) and talks with some of them;
  - names come later;
  - the people he knew stay known;
  - he only asks people his age to hang out;
  - the People page grows.
- **Hall (2019) comparison:** the hours at which a friendship forms are recorded, to compare with Hall (about 50 h for a casual friend, 90 h for a friend). In five weeks no new friendship formed, so there's nothing to compare yet.

### Beta 8: newcomers, the rhythm of hanging out, and the friendship hours

#### Newcomers arrive for a reason (`PersonDef.arrives`, `Population.arrivals`)

| Person | Why they arrive | What happens |
|---|---|---|
| Samuel | Karim hires him about six days after the "help wanted" sign goes up | The sign comes down. He works Félix's shifts, so they're coworkers |
| Karl | Café Bloc hires holiday help (December 12) | |
| Nour | Karim's niece, home from Ottawa for the holidays (December 19) | She helps at the shop, then leaves on January 4 |
| Élodie | A sublet in the sixplex (January 2) | |

Anyone working the same shift at the shop counts as a coworker. Before, only Karim did, so Félix never talked to Samuel.

#### Hanging out follows his social need

- He reaches out when he wants company: a real social deficit, or loneliness.
- After a hangout there's a day or so before the next invite.
- Over five weeks that's 9 asks and 6 hangouts, on top of his time with Jay and his family.

#### The friendship hours, against Hall (2019)

Four months, rules only. Hall found about 50 h together for a casual friend and about 90 h for a friend.

| Person | Hours together | Stage |
|---|---|---|
| Samuel | 52 h | closeness 0.39, just under the friendship line |
| His classmates | about 48 h | acquaintances |
| Priya, Olivier | 70+ h | still acquaintances (their mutual liking isn't high enough) |

- The model lands in Hall's range for the person he clicks with best, and is slower for the rest.
- The closeness rate was set before this measurement. Still, it's one run, and Hall's "casual friend" isn't exactly this model's "friend", so it's a weak check.

## Texting first (PatOS 4.6.0 beta 11, `life/urges.ts`)

Who he texts first, when, and why now come from his own urge to reach out, not a dice roll.

### What builds the urge

- **On his mind:** he's been thinking about them, in what won his attention and what came up in his stream of thought.
- **Missing them:** loneliness, and how long since they last talked.
- **Something to share:** a thing that just happened to him (a bad quiz, a first visit, a good game) goes to the closest friend.
- **Closeness.**

### What holds it back

- **Anxiety:** strongest with the girl he likes. Confidence pushes back.
- **An unanswered text of his:** he doesn't double-text, mostly.
- **Too soon:** they talked an hour ago.

### What happens

- When the urge tips, the dice decide; the same urge doesn't always win.
- His reason is recorded ("Felt like texting Noémie (he's been thinking about them)").
- His reason goes into the prompt his model writes the text from, so the words are about something.
- She answers from her own state, as before.

### How often

In a simulated week, a few times a day (29 in a week), never in the middle of the night.

### The intentions you plant

Planted intentions are unchanged and separate: they keep their private provenance.
