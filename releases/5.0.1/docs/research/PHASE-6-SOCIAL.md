# Félix: Phase 6, social and embodied cognition (PatOS 4.5.0 beta 13)

Written for: Patrick and future readers of the research. Numbers are in [results/latest.md](results/latest.md).

## What was built

**`life/npcs.ts`: the people in his world, with lives of their own** (kept in `life.db › npcs`, seeded, inside the
fiction only):

| Person | Their week | Their decisions |
|---|---|---|
| Jay | evening shifts at the Provigo (Wednesday, Saturday, some Mondays), Dawson by day | when Félix wants to play or hang out: free or not, and willing or not (his mood, how close they've been lately) |
| Noémie | UQAM classes, band rehearsal Tuesday and Thursday evenings, café on Saturday mornings | answers when *she* can; when she was busy, she later says why ("sorry!! was at rehearsal") |
| Amira | Concordia by day | (her "we need to talk later" is ambiguous to him) |

Their moods move with their own days, and closeness fades slowly when he doesn't see them.

**Félix only knows what he perceives or is told:**
- **Plans with Jay need Jay.** The world asks Jay. When Jay says no, Félix gets the reason (`reported`) and does
  something else. His model of when Jay is free is learned **per weekday** (the first context-dependent prediction),
  and it lowers the score of plans with Jay on days that usually fail.
- **Texting Noémie** (from his phone, while texting people, scrolling or on YouTube): if she's busy, he sees the
  message left on read, an **ambiguous** percept he reads with his own mood and memories. Her explanation reaches him
  later and settles his reading on what's now known (confidence 0.9). Each case is logged: his reading before, after,
  and the truth.
- **Her show takes two:** whether he goes up to her (his confidence), and whether she has the time and mood (hers).
  There's a new outcome: he went up to her, but she was packing up with the band ("thirty seconds, a hug, 'text me!'").

**Embodiment (simulated):**
- **Perception depends on what he's doing:** messages wait while he's in class, at work or asleep, and reach him when he
  can look at his phone.
- **His body sets limits:** no workout below 0.15 energy (the world refuses it).
- **His needs, place, travel and objects** stay validated by LIFE.

## Results (Experiment S, 28 days): supported
- **Jay:** he said no 4 times in the first half and 2 in the second. Without learning, 10 in the second half. Félix
  learned Jay is rarely free on Saturdays and Fridays (0.4) and usually free otherwise (0.6–0.97).
- **Noémie's late replies:** his readings before he knew why were 0.61, 0.35 and 0.56 (his memories of her make him
  read silences kindly). Each time, what she told him moved his reading toward what was true (0.45).
- **Perception gated by action:** 7 of 10 messages reached him 30+ minutes after they arrived, because he was in class,
  at work or asleep.
- **Her agency:** the same confident Félix at her show, over 20 nights, talked to her 17 times when she was in a good
  mood and 10 when she wasn't.

## A finding about the self-model (Experiment E): fragile when life gets busy
Since the social world was added, **E holds in only 1 of 3 replications.** In the first run, the gap content competed
232 times and won 2: more percepts (Jay, Noémie, messages) now fill his workspace, and a self-gap rarely wins.

The mechanism still holds every time: blind never notices, and noticing never makes him less accurate (0.19 vs 0.195;
equal; 0.125 vs 0.187). But the size of the effect depends on how busy his life is. That's an interaction the
architecture predicts (limited capacity), so it's reported, not tuned away. The E test now checks the mechanism; the
effect size is in the results.

## What this does not show
- **Agents, not minds:** they have schedules, a mood and decisions, but nothing here models what it is like to be Jay.
  They exist so Félix faces information he doesn't have.
- **Weekday is the simplest social context.**
- **Embodiment is simulated:** what he perceives depends on what he's doing, and his body limits what he can do. Enactive
  theories hold that a real body in a real world matters, and this tests only the functional part.
