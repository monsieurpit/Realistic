# Félix and Noémie: a relationship two people make (PatOS 4.6.0 beta 15)

`life/romance.ts` holds where the relationship is. `social/couple.ts` holds the decisions they make together. `social/lives.ts` holds Noémie's own life. The wiring is in `life/engine.ts › coupleDay` and `romanceDay`.

## 1. Where they are (their real state, not rewritten)

**On November 30, 2026, at 21:20 in Montréal** (02:20 UTC on December 1), he asked Noémie out through his own intention, and her answer was hers: yes. His live LIFE database shows:
- stage: **dating**, not official;
- trust 0.50;
- satisfaction 0.60 for each of them;
- her interest 0.6;
- fit 0.65.

Nothing was migrated: this work builds forward from that state.

## 2. The stages (possibilities, not a track)

`STAGE_ORDER`: interested → **dating** → **together** (official) → **established** → **committed** (long-term) → engaged → married. A relationship can stay where it is, move forward, or end.

| Step | How it happens |
|---|---|
| **Official** | A "what are we?" talk. One of them raises it when they want it enough, and the other answers from their own state. **"Not yet" is a real answer**: the one who asked takes a small hit, and the topic waits about a month (Knobloch & Solomon 2002 on relational uncertainty). He can't make her his girlfriend: it needs two yeses. She asks it about half the time (tested) |
| **Established** | Not a decision but a state they reach: six months official, with trust and satisfaction built by what they've lived |
| **Long-term commitment** | A talk about the future, again two yeses |
| **Moving in** | Talked about in spring, for July 1, Québec's moving day. Needs both of them, established or committed, money okay. Where to live is decided together (Verdun, the Plateau, or in between), and LIFE's home moves there |
| **Engagement** | Only once committed, both 23 or older, more than two years in, both satisfied, money okay, and both wanting it |

Each person's **wanting** (`wants`) is their own:
- satisfaction;
- trust;
- commitment;
- how long they've been together;
- age;
- money;
- for her, her independence.

Neither sees the other's.

## 3. Commitment

This is Rusbult's investment model, the evidence-based part: Le & Agnew 2003's meta-analysis finds satisfaction, investments and alternatives each predict commitment, and commitment predicts staying.

- **Here:** commitment = satisfaction + what they've invested (months, dates) − how good the alternatives look. The weights are this model's.
- **What it does:** it holds people through a bad stretch, and low commitment can end things without a crisis.

## 4. Deciding together (`social/couple.ts`)

**Each one's values:**
- **Félix's** come from what he's actually enjoyed: his feelings about places, his interests, money pressure.
- **Noémie's** come from her own tastes: music, cafés, the Plateau, vintage, her budget, her mood.
- Neither sees the other's numbers. When proposing, each guesses the other's.

**How a decision goes:**
- **Caring about the other:** each weighs the other's outcome too, more when they feel close and satisfied (Kelley & Thibaut 1978; Rusbult & Van Lange 2003).
- **The exchange:** whoever brings it up proposes, and the other accepts if it's close enough to their own best, or counters.
- **Compromise:** if they still disagree, they take the option best for both, the one that maximizes the product of their gains (Nash 1950's bargaining solution). That's a model of a fair compromise, not a claim about how couples think. "Verdun or the Plateau" ends in Saint-Henri (tested).
- **Balance:** who gave in is remembered. After giving in again and again, a partner holds firmer (tested). A lasting imbalance is felt (equity theory: Walster et al. 1978), and it can become a disagreement ("she feels like he always gets his way").

**Over 400 random decisions:** his pick 141, her pick 165, agreed 94.

**Topics:**

| Topic | When |
|---|---|
| Which evening | Only evenings both are free: her rehearsals, her shift and a residency night block it; his obligations and the family holidays too |
| Where | Varied: what they just did appeals less to both (Ratner, Kahn & Kahneman 1999) |
| How much time together | Each wants their own amount. His rises with loneliness and satisfaction and drops when work is heavy. Hers rises with satisfaction and drops with her goals and band. When the gap is big, they talk and settle on a number of evenings a week |
| Boundaries and expectations | Brought up once relevant: how much to text, whether they're seeing other people, her band nights. Each becomes an agreement |
| A disagreement | They decide how to handle it: talk it out tonight, give it a day, or let it go. Talking it out makes repair likelier (Gottman & Levenson 1992). Tested: made up the next day 134/200 talked, 75/200 avoided |

## 5. Two independent lives

**Noémie:**
- her goals (the band's next show, her harmony class, an EP);
- changes in her life that move her week;
- new interests;
- plans with Jay and Amira without Félix;
- her mood, her stress, her own answers;
- her own decision to stay or leave, which doesn't follow his.

**Félix:** dates are limited to what they agreed. In 30 simulated days his other activities (friends, family, work, school, projects) outnumbered dates more than five to one (tested).

## 6. What changes with experience (not with time passing)

**From experiences:**
- dates (quality from both their moods, nerves, sleep and fit);
- promises kept or broken;
- disagreements and how they handle them;
- each decision's outcome for each of them;
- going quiet;
- jealousy;
- meeting her family.

**Two slow pulls,** both from the evidence:
- How well they fit drifts a little, slightly downward on average, because people change.
- Satisfaction settles a little lower in the first years (Lavner & Bradbury 2010).
- Trust can't climb forever: it's pulled toward what their fit supports.

## 7. Where it shows

| Where | What |
|---|---|
| **LIFE** | Planned dates with the place they chose, and who chose it. The Life tab shows the stage, the talks, both commitments (hers marked "he can't see this"), what they decided, who gave in, their agreements |
| **His thoughts** | "Are we a thing now, officially?", "she said 'not yet'... what does that mean", an unresolved disagreement, the last thing that happened |
| **His conversations** | When Noémie comes up: the real stage ("you are NOT officially together yet"), trust, the next date, agreements, the last "not yet", and that she has her own life. With people he barely knows, he doesn't go into details. His old crush is no longer treated as a secret |
| **Social memory** | Her character remembers dates, talks, fights and repairs |

## 8. Persistence

Everything is saved in his LIFE database (`romance`, `couple`). Tested: the bond and every decision are identical across a restart in the middle of a month.

## 9. Measured

**40 simulated couples starting from their exact state, over five years** (recalibrated in beta 18):

| Outcome | Couples |
|---|---|
| Ended | 26 |
| Still together and committed | 12 |
| Married (both after 24) | 2 |
| Moved in together at some point | 17 |

- This is a prediction of the model, not of them.
- **Beta 18 recalibration.** Before it, only 15 of 40 couples ended and 35 moved in, which was too stable and too settled for 19-year-olds. Two changes:
  - **Breakups.** Young relationships also just run their course, with no crisis needed: about 37% of unmarried 18–35-year-olds had a breakup within 20 months (Rhoades, Stanley & Markman's national sample). There's now a small daily chance of drifting apart, highest while dating and held down by commitment.
  - **Moving in.** It's rarer this young: 13% of Québec men aged 20–24 live as a couple (ISQ, 2021 census). Couples raise it less, and far less before 22.
- The test now requires 18–34 of 40 couples to end and at most 24 to move in.

## 10. Limits

- The weights, rates and thresholds are this model's.
- Noémie's tastes are authored from her profile.
- The stage labels follow Knapp's relational stages as names, not as a claimed sequence.
- Her inner life is a rule-based agent's state. It isn't evidence that she experiences anything.
