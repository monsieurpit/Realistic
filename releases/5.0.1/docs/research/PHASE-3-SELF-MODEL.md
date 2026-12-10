# Félix: Phase 3, self-model and metacognition (PatOS 4.5.0 beta 10)

Written for: Patrick and future readers of the research. It builds on
[PHASE-2-COGNITIVE-CORE.md](PHASE-2-COGNITIVE-CORE.md). Numbers are in [results/latest.md](results/latest.md).

## 1. A neutral resting mood (requested)

His resting state is now neutral: at rest, and when he wakes up, he isn't happy or sad until something happens or he
thinks of something. What the research says, and how it's used:

- **Positivity offset** (Cacioppo and colleagues): people read *neutral things* as slightly positive. That's a bias in
  appraisal, not a happy resting mood. So the resting valence is 0. A small offset (+0.05) applies only when he
  interprets an ambiguous event, and the literature finds it lower in depression.
- **Overnight carry-over:** experience-sampling studies find negative affect tends to persist overnight, and positive
  affect doesn't. On waking (`emotion/engine.ts › wake`), good feelings keep 20% of their excess over rest and bad
  feelings 50%. Affection toward people keeps 70%, since it isn't a mood. Mood resets near 0 with low arousal (sleep
  inertia).
- **Sleep and emotional memory:** evidence on whether sleep takes the edge off emotional memories is mixed ("sleep to
  forget, sleep to remember" against studies where emotional response is kept or strengthened). So it's only a partial
  reset, and his memories themselves aren't touched.
- **Sleep relative to his own usual:** sleeping longer than his own average goes with better mood and motivation after
  waking. LIFE keeps a running average of his sleep: a short night (for him) adds irritation and fatigue and lowers
  motivation, and a longer one helps a little.
- **Temperament vs mood:** his personality stays in how strongly he reacts (quick to laugh, dramatic about football).
  His resting state carries no built-in mood.

**Effect elsewhere:**
- Experiment D now starts from a more realistic place: an anxious Félix first reads "left on read" at −0.2 (it was
  +0.08). Good memories still bring it up, to 0.31.
- His live replies stay in his voice.

Sources:
- [Positivity offset](https://en.wikipedia.org/wiki/Positivity_offset); Cacioppo, Gardner & Berntson,
  [the affect system](https://acs.ist.psu.edu/misc/dirk-files/Papers/AffectiveProcessing/AffectSystemParallIntegrProcComp.htm)
- Overnight affect and sleep:
  [PMC8637582](https://pmc.ncbi.nlm.nih.gov/articles/PMC8637582), [PMC4458846](https://pmc.ncbi.nlm.nih.gov/articles/PMC4458846),
  [PMC10247919](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10247919/), [PubMed 37804715](https://pubmed.ncbi.nlm.nih.gov/37804715/)
- Walker & van der Helm 2009,
  [Psych. Bulletin](https://walkerlab.berkeley.edu/reprints/WalkerVanDerHelm_PsychBull_2009.pdf); mixed evidence:
  [PMC7927201](https://pmc.ncbi.nlm.nih.gov/articles/PMC7927201), [Frontiers 2015](https://www.frontiersin.org/articles/10.3389/fpsyg.2015.01439/full)

## 2. The self-model (`cognition/self.ts`)

Five beliefs about himself, each kept with two numbers:
- **believed:** his own view.
- **evidence:** a recency-weighted rate of the outcomes LIFE recorded, with *n* counting the outcomes it rests on.

| Belief | Outcomes (from LIFE) |
|---|---|
| I stick to my training plan | workout done 1, skipped 0 |
| I keep up with my homework | finished 1, handed in rushed 0.6, half done 0, remembered at the last minute 0.2 |
| I don't waste that much time on my phone | an impulse 0, a day without one 1 |
| I get enough sleep | ≥ 7.5 h 1, ≥ 6.5 h 0.5, less 0 |
| I can actually talk to Noémie | the show: talked 1, chickened out 0 |

- **Optimism bias:** beliefs update with a good-news/bad-news asymmetry (0.25 vs 0.08: the optimism bias in belief
  updating, Sharot et al. 2011, real but debated in generality). So beliefs drift above the record.
- **The gap:** a gap of at least 0.22, resting on at least 4 outcomes, becomes a content ("Realizes he's skipped more
  workouts than he admits to himself"). That's a representation of the mismatch between his self-belief and his record.
  It must **win the workspace**.
- **If it wins,** the self processor:
  - moves the belief 60% toward the record;
  - makes him weigh bad news fully for 3 days;
  - adds a little guilt and resolve;
  - favours the matching activity for 2 hours.
- **If it loses,** nothing happens and the gap stays.
- **Talk:** when a conversation touches it, he speaks from his *belief* ("you think you're pretty good at it"), which can
  be wrong. After an insight he speaks from the insight ("you realized lately it's less true than you thought").

## 3. A monitor that changes processing

- **Changed mind:** when a reading flips sign, he trusts it less (confidence −0.15). A thought about not being sure
  enters working memory.
- **Distraction in class or at work:** with self-control above 0.5 he pulls his mind back (the topic loses attention).
  Below that, he keeps drifting, and it costs a little self-control.
- **Talk feeds the core:** after each reply, what the person said becomes a percept (`reported`) and goes through one
  cycle (privileged conversations excluded). The reply is never delayed.

## 4. Results

- **E. Self-model accuracy** (21 days, aware vs blind, replicated from 3 start weeks):
  - **Supported in 2 of 3** replications.
  - The mean |belief − record| was lower when he could notice in **every** replication: 0.16 vs 0.19, 0.05 vs 0.22,
    0.15 vs 0.21.
  - In the first, the difference (0.03) was below the 0.05 criterion set before the run.
  - Gap contents competed in 87 cycles of the first run and **won 3 times**: most of the time something louder had his
    attention.
  - One measurement bug was fixed after the first run: the largest gap was sampled once a day, which missed gaps he
    noticed and corrected the same day. The criterion itself was not changed.
- **M. Metacognitive regulation:** the monitor flagged the drift both times. With self-control 0.8, his attention to
  Noémie in class ended at 0.04. At 0.2 it ended at 0.21, and his self-control dropped to 0.16. Supported.
- **A, C, D** are still supported (see results).

## 5. Bug found on the way

**Exhaustion was cutting his motivation for good:** "running on empty" reduced his school and training *motivation*
each time it won. Because he's drained most evenings, it accumulated over days, and over two weeks he did no workouts (3–4 with the core
off). Realistically, exhaustion takes willpower now, not how much he cares. It now lowers self-control (restored by
sleep) and gives short-lived plan biases only. With the core on, his life is again comparable to the core off (4
workouts in both).

## 6. What this does not show

- **Evidence is too clean:** "evidence" is LIFE's perfect record of his outcomes. Real self-knowledge is noisier, and
  part of the gap could be memory, which isn't modelled here.
- **Chosen parameters:** the asymmetry, the 60% correction and the 0.22 threshold were chosen by hand.
- **A simpler system:** a weekly script correcting every belief would match the accuracy. What's specific here is that
  noticing depends on his cognitive state at the time: what else is on his mind, and whether a gap's content wins.
- **Higher-order theories:** "higher-order" here is functional (a process that takes his own processing as input and acts
  on it). Whether that's a higher-order representation in HOT's sense is a theoretical question this doesn't settle.
- **What he says isn't evidence:** what Félix says about himself is still written by the language model. It reflects the
  self-model through the notes it receives, and it's not evidence about any inner state.

## Next (Phase 4: predictive world model)

- **Predictions:** travel times, how long homework takes, how people respond, how motivated he'll be. Each one is stored
  as a prediction, never as an event.
- **Errors and learning:** prediction errors and learning rates, measured over time for Experiment F.
- **Expectations against what happens:** the Noémie show expectation becomes a proper prediction.
