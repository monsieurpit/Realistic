# Part III: Félix's individual development (roadmap §25–52, PatOS 4.6.0 beta 15)

What was added in beta 15, by objective. Each section names its file. Everything here is the model's behaviour, decided by his state and the world's dice. None of it is a claim that anything is felt.

## 1. Interests, curiosity, hobbies (§27, §32; `life/pursuits.ts`)

- **Interests change.** His profile's loves (Barça, PC hardware, code, games…) are where he starts, not a constant.
  - A session that goes well strengthens an interest. Weeks without one let it fade, and it can go dormant.
  - A cue (a friend into it, something in the world) can bring a dormant interest back.
  - This follows the four-phase model of interest development (Hidi & Renninger 2006).
  - His choices read the current values, not the profile's.
- **Curiosity** comes from:
  - exposure: a friend who's into something, the world, a video;
  - novelty;
  - the information gap (Loewenstein 1994);
  - his openness and boredom (Berlyne 1960; Bench & Lench 2013).
  - Tested: over two months, bored copies got curious 46 times in 60 runs, calm ones 30.
- **Trying a hobby:** when curiosity tips, a "hobby" activity at the right place becomes an option ("curious about film photography"). How well the hobby suits him is drawn once and comes out session by session. Several hobbies compete for the same evenings.
- **The catalogue**, authored from his life:
  - film photography (through Amira);
  - bass (through Noémie);
  - bouldering (through Jay);
  - chess;
  - Arduino;
  - cooking;
  - running;
  - pickup soccer.

## 2. Opinions with provenance (§28, §31; `cognition/opinions.ts`)

- **Where they start:** his profile's opinions; experience changes them from there.
- **Every change keeps its source:** profile, lived, told (weighted by closeness and trust, never by how confidently it was said), or reflection.
- **Confidence and certainty are kept apart:** how strongly he feels it, against how much evidence it rests on. One bad evening makes an opinion confident but uncertain.
- **Forming opinions:** strong, settled feelings about places and people (life/affect.ts) become opinions he'd say out loud ("Café Rapido is a good place to be"). So do finished or dropped shows.
- **Revising:** contrary evidence counts for less the surer he is (biased assimilation: Lord, Ross & Lepper 1979). A run of it can flip an opinion, and that's recorded as having changed his mind.
- **Dissonance** (Festinger 1957): two opinions that pull against each other, both held strongly ("I should save" vs. "I deserve nice things"). The weaker gives a little.
  - What he does feeds them: treats bought while money is tight push "I deserve nice things"; a week on the card pushes "I should save".
- **His conversations** read the live opinions, with their history: "you changed your mind (…)", "you don't have much to go on".

## 3. Reflection, hesitation, regret (§35, §50; `cognition/reflection.ts`)

- **The weekly look back** happens on Sunday and comes from his own record:
  - promises kept and broken;
  - what turned out better or worse than he expected;
  - skills that moved;
  - his projects;
  - money on the card.
- **His self-image leans the reading:** the same broken promises are "stuff came up" when he's confident and "he let people down again" when he isn't (self-serving attribution: Mezulis et al. 2004).
- **What it changes:** his feelings, his opinions (a week on the card makes "I should save" stronger), and his goals.
- **Hesitation:** when two options are nearly tied, he goes back and forth for a few minutes (Janis & Mann 1977), and the option he didn't take is remembered.
- **Regret:** when what he chose turns out clearly worse than he expected and the runner-up was close, he regrets it (Zeelenberg & Pieters 2007): "Should have walked Biscuit instead".

## 4. Thoughts that carry over (§29, §36, §37; `life/stream.ts`, `life/engine.ts`)

- **Unfinished thoughts:** a thought left mid-way when a window ends or something interrupts is kept.
  - It fades with a ~2 h half-life awake.
  - A night keeps about a third of it, and more of a worry: the worry is back on waking.
  - It can come back in a later window, which shows as "came back".
  - Or it's lost: "what was I thinking about?", when it was interrupted.
- **Mind-blanking:** sometimes nothing at all, more when sleepy or bored. Experience-sampling studies find it in a minority of samples (Ward & Wegner 2013; Andrillon et al. 2021). He has it in about 3% of thoughts.

## 5. Reputation, his reads of people, lies, boundaries (§34, §38, §46.1, §48)

`social/reputation.ts`; `index.ts` for boundaries.

- **Reputation** per group (family, friends, work, the neighbourhood), from the members' own beliefs.
- **What he thinks they think** comes half from what he sees of them and half from his own self-view (Kenny & DePaulo 1993). Its error against their real belief is measured.
  - Simulated: his family actually thinks 0.88 of him; he thinks 0.65.
- **His lies:** after letting someone down for an embarrassing reason, he may give a nicer-sounding excuse. That's more likely with acquaintances and when nobody saw.
  - Tested: 85 in 300 to an acquaintance, 13 in 300 to a close friend (DePaulo et al. 1996). Non-embarrassing reasons are just said.
  - A lie can come out through the people who saw it (the gossip in social/lives.ts). Then trust drops, and he feels guilt and embarrassment.
- **Their lies:** a nicer-sounding no ("I'm busy") is recorded with the real reason. He only hears the nicer one.
- **Boundaries** in conversation:
  - his address, number, last name or photos aren't for people he barely knows;
  - a no doesn't change because someone pushes.

## 6. Family life (§42; `life/family.ts`)

- **Traditions on their real Québec dates,** each planned as something the family expects:
  - the réveillon and Christmas;
  - New Year's Day;
  - the sugar shack;
  - Mother's and Father's Day;
  - the Fête nationale;
  - Thanksgiving;
  - Chloé's volleyball final.
- **Tension with each of them:** raised by the fights the existing talk-or-fight mechanism produces, and faded by ordinary good time together.
- **Repair:** a fight lingers until it's repaired, by a gesture (his dad offering a ride, his mom's pâté chinois), by time, or by his apology (Gottman & Levenson 1992).

## 7. Biscuit (§42.1; `life/biscuit.ts`)

- **His own needs:** hunger (fed at 7:00 and 18:00), needing to go out, energy, mood, health.
- **Who walks him:** the family when they're home and free. When he needs out and Félix is home, that's a reason in Félix's choices, from the dog's state.
- **His behaviour:** meets Félix at the door.
- **His age:**
  - arthritis means short walks in the cold;
  - the spring vet check;
  - the ailments an old dog gets;
  - a rare decline, and death, decided by the dice, never written in as a plot point.
- **After Félix moves out,** Biscuit stays with the family.

## 8. School (§44; `life/school.ts`)

- **Courses with their teachers** (fictional): Network Administration (Mr. Okafor), Databases II (Ms. Lemieux), Web Server Applications (Mr. Bastien), Ethics (Ms. Rioux).
- **Grades come back with a comment** built from what he did: how far he got, how many sessions, late or unfinished, whether he went to office hours (Hattie & Timperley 2007).
- **Office hours** happen when an assignment is at risk and he's worried enough, held back by embarrassment (Karabenick & Knapp 1991). They help the next session and the teacher's view of him.

## 9. His own projects and what's offered to him (§30, §33, §47; `life/pursuits.ts`, `life/opportunities.ts`)

- **Projects he starts himself,** from a strong interest or a need:
  - a Rocket League stats site;
  - flipping a broken PC (needs money and PC skill);
  - a photo zine;
  - five dishes;
  - a song on bass;
  - an LED that flashes when Barça scores;
  - beating Malenia.
- **How they unfold:** steps, progress from skill and focus, setbacks, sometimes a change to a simpler version. Then finished (pride, what he learned, sometimes money) or let go when it stops being worth it (Eccles & Wigfield 2002; Wrosch et al. 2003).
- **Offers,** from who he knows and when it makes sense:
  - Karim's website ($300);
  - a hackathon with Jo and Aïcha;
  - a PC build for Jay's cousin ($80);
  - a friendship through a hobby (Mathis, Simone).
- **Decided** value against cost, from his state, and played out by his skills.

## 10. Media and communication (§40, §41; `life/media.ts`)

- **Shows** with episodes, rated by how well each suits him: finished or dropped, then an opinion of it. One he loved is recommended to the friend who'd like it.
- **YouTube channels** feed his interests.
- **"Les gars", the group chat,** has its own life: quiet days, days it blows up.
- **Calls:**
  - his mom on Sundays once he's moved out, or when he's sick;
  - Uncle Steve on video at Christmas.
- **Jay's voice notes.**
- **Photos:** the first snow, sent to the family chat.

## 11. Doing nothing, ordinary days, a world that changes (§39, §49, §51)

- **"Chill":** lying on the couch doing nothing on purpose, after a packed day or when drained, not when bored.
- **Time use against human data** (ATUS 2025, ages 15–19 and 20–24). The bands were written down before measuring.

| Hours per day | Félix | Band | |
|---|---|---|---|
| Personal care incl. sleep | 8.6 | in | |
| Education | 3.8 | in | |
| Work | 1.8 | in | |
| Household | 1.2 | in | |
| Leisure | 5.9 | in | |
| **Eating** | **2.7** | **1.1–1.2** | **a miss** |

  The eating miss is reported, not tuned. His meals run long, and family supper counts as eating.
- **A world that changes:** neighbours move away, mostly on July 1, for their own reasons. A new business opens in the storefront Pixel Échange left.

## 12. The architecture (§25, §26, §52)

- **What runs on which mechanism** (deterministic, learned, or the language model) is laid out in `docs/FELIX-MECHANISMS.md`.
- **End to end** (§52): a closure in the world (Chez Gaby, renovations) means nothing happens there, he sees or hears it, and it's in the world's record with its cause. Tested.

## Tests

`test/unit/felix-part3.test.js` has 7 tests: pursuits; opinions; reflection; reputation and lies; family, Biscuit, school, media and opportunities; LIFE with time use; end to end.
