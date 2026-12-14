# Félix's stream of thought (PatOS 4.6.0 beta 11)

For every quarter hour he's awake, we get three minutes of what goes through his head. It's sampled from his actual state, the way experience-sampling studies sample people's thoughts. You can see it live on the LIFE app's **Now** tab ("What's going through his head"); it's recorded in `life.db` as events of kind `stream`.

**The claim, precisely:** this is a model of spontaneous thought whose shape is checked against human data. It's model behaviour, not evidence that anything is experienced. If Félix's consciousness is ever argued for, this is one of the measurable pieces such an argument would have to rest on. It isn't the proof.

## How it works

1. **The cognitive model decides what comes up** (`life/stream.ts`), about every 25–40 seconds for three minutes. Each item is:
   - **on task:** about what he's doing, from the activity's real contents (the lab he's studying, the bug he's on, the repair on the bench, the game, Jay, what he just passed, the people he knows who are there);
   - **mind-wandering:** about his current concerns: what's in his working memory, his remembered tasks and deadlines, his worries, his plans and intentions, Noémie, what happened today, his body (hunger, tiredness, pain);
   - **catching himself:** he notices he drifted and comes back.
2. **His model only words it** (`life/engine.ts › thoughtStream`). For the current window, the items are given in order, and the model writes the inner speech for each:
   - short and fragmentary;
   - in the language he'd think it in;
   - "only what the content gives; no new facts".

   Without the model (simulations, or the model busy), the stream records the content itself.

## The science it's shaped to

| Finding | In the model |
|---|---|
| Minds wander about **47%** of waking time (Killingsworth & Gilbert 2010, 250,000 samples) | The base chance of an off-task thought is 0.47 |
| Less on demanding tasks, more on easy or boring ones; more when sleepy or bored (Smallwood & Schooler 2006, 2015) | The chance moves with how demanding the activity is, boredom, sleepiness, and absorption |
| Mind-wandering goes to **current concerns**: unfinished goals, what's coming, worries, people (Klinger 2013) | What it goes to is drawn from his real concerns, weighted by how salient they are |
| **Prospective bias:** more about the future than the past (Baird, Smallwood & Schooler 2011); toward the past when mood is low (Smallwood & O'Connor 2011) | Orientation weights shift with his sadness |
| **Perseverative cognition:** with anxiety, worries come back again and again (Brosschot et al. 2006) | Worries get extra weight with anxiety, and more when the last thought was the same worry |
| Spontaneous thought moves **by association** (Christoff et al. 2016) | A wandering episode continues, preferring contents tied to the last one (the same person) |
| **Meta-awareness:** sometimes people notice they've drifted (Schooler et al. 2011) | On demanding tasks, likelier with good self-control |

The numbers are this model's, set to the direction and rough size of those findings. They aren't fitted to data.

## What it gives (two simulated weeks, rules only, `felix-stream.test.js`)

- **Windows:** about 66 a day, one every quarter hour he's awake. None while he's asleep (his nights have dreams instead).
- **Off-task:** 0.48–0.49 overall (Killingsworth & Gilbert: 0.47). By activity, 0.40 on demanding ones (studying, the project, his shift, a game) and 0.63 on easy ones.
- **Bored and sleepy:** more wandering than when alert.
- **Future vs past:** about 3.2 future thoughts per past thought. That's slightly more prospective than the roughly 2–3 in the literature, partly because his calendar is full in December. With low mood, it tilts toward the past.
- **Worries and catching himself:** worries repeat more when he's anxious, and he catches himself drifting more often with good self-control.

## What it feeds

- **Texting first:** what comes up in the stream counts as "on his mind". Thinking about Noémie makes texting her likelier (see FELIX-SOCIAL, "Texting first").

## Limits

- **Weak in simulations:** on-task contents are only as rich as the activity's state (in simulations, the same activity reads the same).
- **The wording is the model's:** a sentence it writes could be off. The language checks screen AI-style lines; anything else could slip through.
- **One call per quarter hour, when the model is live.** It shares the model's "other" slot and yields to people. `PAT_FELIX_STREAM=off` turns it off.
