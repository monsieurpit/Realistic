# Core affect, and what places and people come to feel like (roadmap §60–62, PatOS 4.6.0 beta 12)

`pat-intelligence/personas/human/life/affect.ts`, `life/interoception.ts` and `life/modulators.ts`, wired into `life/engine.ts`.

## 1. Core affect: from his body and his appraisals

- **What it is:** two dimensions, recomputed at every step:
  - how pleasant things are (valence);
  - how activated he is (arousal).
- **Where it comes from:**
  - what he feels of his body: hunger, thirst, pain, cold or heat, soreness, sleepiness, a racing heart, his breathing;
  - the emotion engine's mood (his appraisals).
- **The theory:** this is the constructed-emotion and interoceptive-inference view (Russell 2003; Barrett 2017; Seth 2013).
- **A shadow model:** as FELIX-EMBODIMENT-RESEARCH §4.2 recommends, it runs alongside the 31 named emotions; it doesn't replace them. LIFE measures how far the two agree.
- **The agreement:** over two simulated weeks, r = 0.81 with the engine's mood.
  - That's partly by construction: mood is one of core affect's inputs.
  - The body's share is what can make them disagree. A hungry, sore, thirsty body with the same mood gives clearly lower valence (tested).

## 2. Arousal looks for a cause

- **The rule:** a racing heart he can't explain (no effort, no coffee, not a workout) is read as nerves: it adds a little anxiety, more if he's already anxious.
- **Explained arousal doesn't:** a workout or a run for the bus.
- **The research:** this is misattribution of arousal (Schachter & Singer 1962; Dutton & Aron 1974). How well the original findings replicate is debated; the model uses only the direction.
- **How he perceives his heart:** the heart channel is felt only when it's strong. Most people are poor at sensing their heartbeat (Garfinkel et al. 2015).

## 3. What places and people come to feel like (emotional learning)

- **The rule:** each place he's at and each person he's with learn the core valence of being there or with them, by the Rescorla–Wagner rule: V ← V + α·(experienced − V) (Rescorla & Wagner 1972).
- **One strong moment** (an incident) is a single, larger trial.
- **Arousal raises α:** emotional moments are learned faster (McGaugh 2004).
- **Extinction comes free:** when a place stops predicting the feeling, the same rule brings its value back (tested: bad times at the IGA, then good times).
- **The effect:** learned values pull him toward or away from places, and toward or away from people for activities with them (life/engine.ts › options). His reasons say "he likes it at …" or "bad feeling about …".
- **Activities are left out on purpose:** how much he enjoys an activity is the enjoyment predictor's job (cognition/predict.ts). This module is about contexts.
- **Two simulated weeks:**
  - the shop came to feel slightly negative (−0.15);
  - his family slightly warm (+0.12);
  - Dawson and Jay's place mildly positive.

## 4. Interoception, learned (§60)

- **New channels:** heart, breath, thirst.
- **Learned volatility:** each channel learns how changeable it has been, from how much his felt values moved. A changeable channel gives new signals more weight; a steady one leans on what he expected. The gain moves by up to ±40% around the per-activity attention rate.
  - This follows the precision-weighting idea (Seth 2013; Allen et al. 2022).
  - **Still per activity:** attention itself (how absorbed an activity keeps him).
- **Uncertainty:** each channel carries a Kalman-style variance. It grows while he isn't attending and shrinks when he does.
- **Eating ahead:** an allostatic choice. Hungry-ish with class, his shift or work starting within the hour, food gets a boost ("eat now: no chance until after class").

## 5. Global modulation (§62)

| Signal | Effect |
|---|---|
| **Sleepiness** (beta 6) | Lapses, how faint things get missed, workspace capacity, learning, motor skill |
| **Stress** (the acute hormone) | An inverted U: ordinary levels change nothing. Past them, capacity and learning shrink, and lapses and missed faint things rise (Arnsten 2009; Easterbrook 1959) |
| **Arousal** (core affect) | How fast associations and context values are learned, `emoLearn` (McGaugh 2004) |
| **Network state** | Focused, wandering (very sleepy or low arousal) or vigilant (high arousal or stress) (Aston-Jones & Cohen 2005; Menon & Uddin 2010). The stream of thought wanders more in the wandering state and is pulled off task more in the vigilant one |

All of them are neutral for a rested, calm Félix.

## 6. What he does with a feeling (`life/regulation.ts`)

Gross's process model (Gross 1998, 2015): the strategy comes from the situation, and each has its cost.

| Strategy | When | Effect |
|---|---|---|
| **Reappraisal** | Self-control ≥ 0.45 and not foggy | The feeling fades fastest, with no physical cost (Gross & John 2003) |
| **Suppression** | With people he doesn't trust enough to show it | The feeling stays and his stress hormone rises (Gross & Levenson 1997) |
| **Distraction** | Tired or alone | Fades while absorbed, and pulls him to a screen ("to take his mind off it") |

- **Contagion:** the mood of the people with him rubs off, more with people he's close to (Hatfield et al. 1993).
- **Mixed feelings:** positive and negative both above 0.35 are counted (Larsen et al. 2001).
- **Changes over time:** the same kind of stressor jolts the stress hormone less each time within two months (habituation: Grissom & Bhatnagar 2009). The 5th interview jolts him less than half as much as the 1st (tested).
- **Not seen yet in LIFE:** in two calm simulated weeks no negative feeling reached 0.35, so regulation never fired there. It's tested on its own.

## 7. A reward-prediction signal and network dynamics (§62)

- **The reward-prediction signal** (dopamine-like): when something goes better or worse than he expected (the enjoyment predictor's error), a signal is broadcast. It decays with a 2 h half-life (Schultz et al. 1997).
  - Better than expected: more of that kind of thing (vigour: Niv et al. 2007).
  - Worse: less of the same.
  - Either way, it speeds emotional learning.
- **Network states from dynamics:** `life/networks.ts` has two Wilson–Cowan excitatory/inhibitory populations (Wilson & Cowan 1972), a task-positive network and the default mode, that inhibit each other (Fox et al. 2005). Task demand, arousal, sleepiness and salience drive them.
  - **The parameters:** picked by a grid search so that both states are stable and he gets back into a task within half an hour.
  - **Hysteresis:** the same middling demand gives "focused" after studying and "wandering" after resting.
  - **This is the L2 "neural populations" research option** from FELIX-EMBODIMENT-RESEARCH §5.1, at its smallest size.
- **Attention to his body, learned:** if what he felt was far from his body during an activity (he'd lost track), he checks in more during it next time. If not, the adjustment fades back.

## 8. Honest limits

- The weights are this model's.
- Core affect is a shadow model. Whether it should replace the named emotions' sources is a decision for after a comparison phase.
- None of this shows that anything is felt: it's behaviour and internal state that can be measured.
