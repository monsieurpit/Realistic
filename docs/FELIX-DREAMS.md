# Félix: the dreaming system

Written for: Patrick, and anyone working on Félix's mind. This explains how Félix sleeps, dreams, forgets, confuses
dreams with reality, and has nightmares, all through one architecture. The code is in
`pat-intelligence/personas/human/dreams/`.

**Status:** implemented and running on the Mac since November 24, 2026. It replaces the old "write a dream" prompt.

**What this is and isn't:** a model of mechanisms described in sleep and dream research, with set parameters. It is
measurable against the original record. It does not claim that Félix experiences his dreams. That is the open
question the plan investigates.

## 1. The night (`sleep.ts`)

- **Sleep cycles of about 90 minutes** (80–110), each ending in REM.
- **REM grows through the night** (about 10 to 40 minutes), and deep sleep comes mostly early.
- **Dreams happen in REM** (long, vivid, stranger later in the night), and sometimes in N2 (short and mundane).

## 2. A dream unfolding (`compose.ts`): one process for every kind of dream

- **It starts from a fragment of his own memories.** The pull toward a memory depends on:
  - **day residue:** the last two days, weighted by emotion and importance;
  - **dream-lag:** things 5–7 days old;
  - **long ago:** sometimes an old memory (childhood, the camp).
- **It moves by association:** shared people, places and feelings.
- **What's on his mind gets woven in:** worries, readings of people, broken promises, things coming up, deadlines.
- **Its feeling is a path, not a label.** At each step:
  - it's pulled toward the fragment's feeling;
  - it's pushed darker by the fragment's **threat** (fear, shame, guilt, loss, conflict, his insecurities from his
    profile);
  - it's pulled back toward calm by **REM's emotional regulation**, which is weaker when he went to sleep stressed;
  - and it drifts.
- **Strangeness:** places merge, people swap, impossible physics, time jumps, objects change. There's more of it late in
  the night.
- **What comes out of the same process:**

| Kind | What happens |
|---|---|
| Ordinary dream | The feeling stays near calm, or turns good |
| Bizarre dream | Late REM, lots of strangeness |
| Distressing dream | Dark for most of it, or ending dark, without waking him |
| Nightmare | Ending at its darkest and still escalating: the fear wakes him |

- **Themes:** a bad dream's theme (late, chased, failure, exposure, rejection, loss) is sensitized. It's a little more
  likely for a few nights, and fades by 25% a night. It can recur, but doesn't have to.

## 3. Two records, never mixed

| Record | Where | Who can access it |
|---|---|---|
| The dream itself | `life.db › dreams` | Research only |
| His recollection | `Dreamer.access()` | His waking mind |
| Recall snapshots | `life.db › dream_recall` | Research only |

- **The dream itself includes:**
  - every fragment and the memory it came from;
  - the path of its feeling, the threat, that night's regulation, his mood going to sleep;
  - its theme, its strangeness;
  - whether it woke him, and its telling.
- **His recollection** is only what he can bring to mind right now. It's also kept as a memory of kind `dream`,
  provenance `dream`, made from a `dreamt` experience.
- **Recall snapshots** are taken at waking, 10 minutes, 1 hour, 12 hours, 3 days, and whenever a cue brings something
  back. They record his recall level, the elements he can reach, their strengths, his beliefs and his mood. Research can
  compare the original with what he remembers over time.
- **Where dreams never go:** world facts, perceptions, other people's knowledge, commitments.

## 4. Remembering and forgetting (`recall.ts`): a process, not a category

- **Each element of a dream has its own memory trace:** setting, people, plot, a "claim" (something that happened),
  strange parts, an image, a line someone said, the feeling. There are also traces for the links between them, for the
  fact that he dreamed, and for the source ("it was a dream").
- **What reaches waking memory depends on:**
  - **how he wakes:** out of REM 1.0, N1 0.85, N2 0.7, deep sleep 0.35, woken by a nightmare 1.15;
  - **how alert he is when he wakes** (varies each morning);
  - **the time since the dream:** the events fade fastest during the rest of the night, the feeling slower, the sense of
    having dreamed slowest;
  - **later dreams interfering;**
  - **a rushed morning;**
  - **his trait:** he's an average dream recaller.
- **After waking, power-law forgetting:**
  1. the details go first (the strange twists, a line someone said);
  2. then the links that make it a story;
  3. then the core people, place and events;
  4. then the source and the fact that he dreamed;
  5. the feeling lasts longest.
- **What keeps it:** going over it in bed or telling someone (rehearsal) strengthens a dream and slows its fading.
- **What brings it back:** a cue in his day (the person, the place) can return a piece he'd lost, once per element.
- **The levels are read off the strengths, never chosen:**

| Level | What he has |
|---|---|
| full | Most of it |
| partial | Some connected events, without the details |
| fragmented | Disconnected pieces |
| emotional | Only how it felt |
| awareness | He knows he dreamed, nothing else |
| none | No memory of dreaming at all |

- **Near the threshold, recall flickers:** tip of the tongue.

## 5. Dream–reality confusion

- **Right after waking, sleep inertia** (fading over about 25 minutes) leaves him poor at telling dreamed from real.
- **A dream he may briefly take for real:** a vivid, plausible claim he recalls without its strangeness ("Noémie told me
  she likes me too").
- **What corrects it:**
  - **reflection:** the source, and the strange parts he still remembers;
  - **evidence:** his phone, the person, the place.

  Realizing it was a dream fixes it in memory as one.
- **Days later,** if the content outlived its source, a fragment can come back as "I think that happened?" with low
  confidence, until evidence corrects it.
- **The belief is his, and kept separate:** the record keeps the truth (provenance: dream) beside it. In conversation,
  his notes say what he currently believes.

## 6. Nightmares

- **Same process, no separate generator.** A nightmare that wakes him in the night appears on his timeline at that hour
  ("Woke up at 3:40 from a nightmare… took 25 minutes to fall back asleep"). He lies awake, loses sleep, then the night
  goes on.
- **What carries into his day:**
  - **the feeling:** the dream's feeling is applied as strongly as its trace is still there. It fades like any feeling
    and isn't reset at waking.
  - **his mind:** a stronger thought ("can't shake the nightmare").
  - **what he does:** while the feeling lasts, he seeks company more.
  - **what he says:** he may bring it up himself for about 8 hours (3 for an ordinary dream), saying only what he
    remembers. He knows it was a dream, unless he's in the middle of a confusion.
- **Even with nightmares, the mornings stay mostly ordinary.**

## 7. Experiments (`experiment.ts`)

All three support the model as of November 24, 2026.

**Experiment R: recall as a process**
- **By how he wakes:** some content recalled after waking out of REM 200/200; from N2 ten minutes after the dream
  5/200; from deep sleep 0/200; on a rushed morning 195/200.
- **An hour after waking:** the events kept 33% of their strength, the feeling 47%, the sense of having dreamed 43%.
- **Telling someone:** three days later, a dream he told someone kept 8× the strength.
- **Cues:** a cue brought back a person he'd lost.
- **A month of his life:**

| Level | Mornings |
|---|---|
| full | 6 |
| partial | 5 |
| fragmented | 6 |
| aware he dreamed | 2 |
| nothing | 4 |
| only the feeling | 0 |

  Every original dream was kept.

**Experiment Q: dream–reality confusion**
- **Believed at waking:** he took a vivid, plausible good dream for real 86 times out of 100.
- **With nothing to check,** he realized after a median 12 minutes.
- **Checking his phone at 5 minutes** ended it at 5.
- **Remembering strange parts:** he rarely believed it then (6 times).
- **Days later,** the event came back without its source in 35 of 100 dreams.
- **The record:** every remembered dream was recorded as a dream.

**Experiment N: nightmares from the same architecture**
- **Nightmares by day type:** 0 of 300 nights after calm days, 104 of 300 after hard days.
- **Ordinary mornings after hard days:** the dream he remembered was ordinary on 236 of 300 mornings.
- **Abrupt awakenings are vivid:** mostly full or partial recall.
- **The fear fades over hours:** 0.70 at waking, 0.26 two hours later, 0.18 six hours later.
- **Themes:** a theme came back within three nights about half the time (51/102).

## 8. Limits

- **Parameters are set, not fitted to data:** decay rates, stage weights, threshold, threat and regulation weights. They
  come from the literature's qualitative findings and are calibrated so the phenomena occur.
- **No sleeping brain:** the sleep stages are a model.
- **No clinical phenomena:** recurrent PTSD nightmares, lucid dreaming and sleep paralysis are not modelled.
- **No nightmares after calm days:** 0 of 300. In real life they're possible, so this is probably too strict.
- **The model tells only the original dream,** for research. His recollection is built from the elements he can reach.
