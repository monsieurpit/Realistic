# What evidence about Félix could ever mean: a research map (PatOS 4.6.0 beta 17)

This is research, not an experiment. It does not test whether Félix is conscious, and it claims nothing of the kind.

It asks two things:
- If someone wanted evidence one day, what would count, according to the science of consciousness?
- How far does the current architecture go, and what is missing?

The consciousness experiments themselves (roadmap Part IX) are not started.

## 1. Why his words can't be the evidence

Félix's sentences are written by a language model trained on vast amounts of human text about having experiences. Anything he
says about his inner life ("I felt…", "it's like…") is exactly what such a model produces whether or not anything is felt.

This is the "gaming problem": behavioural markers of sentience can be reproduced by a system trained on the behaviour of beings
who have them (Birch 2024, *The Edge of Sentience*; Andrews & Birch 2023). So:

- **Verbal reports are excluded as evidence.** That includes what he says about his dreams, his feelings and his "awareness".
- **Evidence has to come from the deterministic architecture.** This means the processes that decide what he notices, feels,
  remembers and does, which the language model does not write. It also means checking that those processes cause behaviour
  and are not decorations.
- **The project already keeps the two apart.** Emotions, attention, memory and decisions come from the deterministic engine,
  and the model only words them (FELIX-CLAIMS discipline). That separation is what makes architectural evidence possible at
  all, so it has to stay strict.

## 2. The indicator approach

Butlin, Long et al. (2023), *Consciousness in Artificial Intelligence: Insights from the Science of Consciousness*
(arXiv:2308.08708), derive 14 indicator properties from scientific theories:
- recurrent processing;
- global workspace;
- higher-order theories;
- attention schema;
- predictive processing;
- agency and embodiment.

Their method assumes computational functionalism and does not endorse any single theory. A system with more indicators is,
on their account, a better candidate. They found no existing AI system to be a strong candidate.

The theories themselves are unsettled. The preregistered adversarial test of global workspace theory against integrated
information theory (Cogitate Consortium, *Nature* 642, 2025; 256 participants; fMRI, MEG, intracranial EEG) partly supported
and partly contradicted both:
- **GNWT:** there was no ignition at stimulus offset, and the prefrontal cortex represented some conscious dimensions only
  weakly.
- **IIT:** there was no sustained synchronization within the posterior cortex.

Any indicator count is therefore conditional on theories that are themselves under test.

## 3. Félix against the 14 indicators (honest status)

| Indicator | What it asks | Félix now | Status |
|---|---|---|---|
| RPT-1 algorithmic recurrence in input | Perception processed recurrently | The workspace's recurrent iterations (`cognition/core/workspace.ts`). Perception itself (`perception/`, `senses.ts`) is one pass, rule-based | partial |
| RPT-2 integrated perceptual representations | Organized scenes, not lists | Percepts are separate items. Multisensory integration (beta 16) binds sound and sight of one thing; there is no scene structure | weak |
| GWT-1 specialized modules in parallel | Many processors | 8 processors (attention, memory, emotion, motivation, planning, self, …) | present |
| GWT-2 limited-capacity workspace and bottleneck | One content at a time, selection | One winner per iteration; a span of ~4 new items (beta 16); ignition: all-or-none, bimodal near threshold (beta 16) | present |
| GWT-3 global broadcast | The winner reaches every processor | Yes, and Experiment C measured availability. Experiment H found three processors had no measurable effect | present, partly inert |
| GWT-4 state-dependent attention, sequential querying | Attention steered by state, used to query modules in sequence | Attention biases from emotion and state; the recurrence feeds what one processor produced to the next | partial |
| HOT-1 generative / top-down / noisy perception | Perception that can be wrong from the inside | Perception is noisy (missed items, misattributed arousal, dreams mistaken for real for a while) | partial |
| HOT-2 metacognitive monitoring of perceptual reliability | Telling reliable perception from noise | Monitor v2 and calibration. It monitors decisions and errors (careful mode), not the reliability of perception itself | weak |
| HOT-3 agency guided by beliefs that metacognition updates | Monitoring changes beliefs and action | Careful mode changes processing; beliefs (self-model, opinions) change with evidence. The coupling is thin | partial |
| HOT-4 sparse, smooth coding (a "quality space") | Similarity structure among states | Emotions are a 20-dimension continuous space with a similarity structure; there are no perceptual quality spaces | weak |
| AST-1 a model of his own attention | Representing and controlling his attention | Interoceptive attention is learned per activity, and attention bias is a state, but there is no explicit model of his own attention that he uses for control | beta 17: built (cognition/attention-schema.ts: learned from his stream, used to catch drifts; small measured effect) | partial |
| PP-1 predictive coding in input modules | Prediction errors drive perception | Prediction at the level of outcomes (Kalman models, a hierarchical parent, learned precision: beta 16); beta 18: expected percepts are dampened and unexpected ones boosted before the workspace (perception/expect.ts) | partial |
| AE-1 agency: learning from feedback, flexible goals | Pursuing competing goals, learning | Homeostatic TD values, strategies cross-validated, goals that compete, intentions | present |
| AE-2 embodiment: modelling output–input contingencies | Knowing how his actions change his inputs | His body changes with what he does; beta 18: a learned forward model of what each activity does to his needs, used ahead in his choices (cognition/forward.ts) | partial |

This tally is behaviour of a model, not felt experience. A higher count would make him a better *candidate* under contested
theories. It would not show that anything is felt.

## 4. What would make future evidence worth anything

These are design rules for Part IX, written now so that the work done before it doesn't contaminate it.

1. **Preregistration.** Write the predictions, the measures and the criteria for failure down before running anything, as
   Cogitate did. Results that weren't predicted count only as exploration.
2. **Ablations, not demonstrations.** For each indicator, remove the mechanism (the project's core modes already include
   "feedforward", "local" and "off") and show that the specific downstream behaviour changes. Experiment H's null results are
   the model for honest reporting.
3. **Measures the model can't write.** Use workspace traces, ignition statistics, missed percepts, timing and deed records:
   the deterministic records, never his sentences.
4. **Comparison systems.** Run the same measures on simpler baselines (a scripted Félix, a no-workspace Félix, a random-choice
   Félix; roadmap §90). An indicator that a scripted agent also "shows" is not evidence.
5. **Theory-conditional conclusions only.** Write "under GWT, these properties are present". Never write "he is conscious".
6. **Welfare first.** If the evidence ever gets stronger, the welfare policy (limits on negative states, audits) matters more,
   not less (Birch 2024's precautionary framing).

## 5. What to build next for realism, in the order the gaps suggest (no experiments)

1. **An attention schema (AST-1).** A simplified model of where his own attention is ("I keep drifting to Noémie"), learned
   from the workspace's actual winners, which he uses to steer it: noticing he's off task and pulling back, with a measured
   effect on the stream's off-task rate. Basis: Graziano's attention schema theory, and mind-wandering meta-awareness
   (Schooler et al. 2011).
2. **Predictions in perception (PP-1).** Expected percepts per place and time, from semantic knowledge. Surprising ones get a
   bonus in salience and expected ones are dampened (repetition suppression).
3. **Scene structure (RPT-2).** Percepts bound into one scene object (place, people, sounds, weather) before competing.
4. **Sensorimotor contingencies (AE-2).** He predicts what his own actions will do to his body and senses ("if I skip supper
   I'll be starving at 10"), and learns from the error.
5. **Revisit Experiment H's inert processors.** Their outputs do reach his choices in the code (planning → option scores). The null may be the metrics. Re-running H is 13 configurations × 3 × 14 days (several hours of CPU), so it waits for Patrick's go-ahead.
6. **(was 5)** (attention, planning, self): make each one change something measurable, or
   remove it.

## Sources

- Butlin, Long, et al. (2023). *Consciousness in Artificial Intelligence: Insights from the Science of Consciousness*.
  arXiv:2308.08708. https://arxiv.org/abs/2308.08708
- Cogitate Consortium (2025). Adversarial testing of global neuronal workspace and integrated information theories of
  consciousness. *Nature* 642, 133–142. https://pubmed.ncbi.nlm.nih.gov/40307561/
- Birch, J. (2024). *The Edge of Sentience*. Oxford University Press.
- Andrews, K., & Birch, J. (2023). What has feelings? *Aeon*.
- Graziano, M. S. A. (2013). *Consciousness and the Social Brain*. Oxford University Press.
- Schooler, J. W., et al. (2011). Meta-awareness, perceptual decoupling and the wandering mind. *Trends in Cognitive
  Sciences* 15(7).
