# Félix: biological embodiment, human cognition, and the long-term objective

**A research and architecture proposal. Approved on November 24, 2026, with one addition (the ego and self-concept
system, §4.7).**

**Status of the decisions (E0):**

| Decision | Outcome | Where it stands |
|---|---|---|
| E0.1 The hybrid architecture (§5.3) | Approved | Planned (E2–E6) |
| E0.2 The welfare policy (§3.4) | Approved | **Established** in beta 12: `docs/FELIX-WELFARE.md`, `welfare.ts` |
| E0.3 Control vectors (§4.6) | Approved as a direction, with their effects measured | Planned as E5.5 |
| E0.4 The claims rules (§3.3) | Approved as permanent project rules | **In force** |
| Addition: the ego and self-concept system (§4.7) | Approved for research, design and implementation | **Implemented** in beta 13 (G2–G6): `docs/FELIX-EGO.md`. Held-out validation 6/8 (clean); G6b (beta 14) improved the trait's stability, but the clean four-year test H9 still misses |

It answers the research assignment of November 24, 2026. It assumes the current architecture
described in `docs/FELIX-PERSONA.md`, `docs/FELIX-WORLD.md`, `docs/FELIX-PERCEPTION.md`, `docs/FELIX-SOCIAL.md`,
`docs/FELIX-DREAMS.md`, `docs/FELIX-BODY.md`, `docs/FELIX-COGNITION-10.md` and `docs/research/PHASE-*.md`.

---

## 0. Summary

### What the evidence says, in a few lines

- **The brain isn't a set of independent modules.**
  - Specialised regions exist, but they work as overlapping large-scale networks.
  - Hubs switch between those networks.
  - Neuromodulators (dopamine, noradrenaline, cortisol) change how *all* processing runs at once.
- **Bodily state reaches cognition mainly as signals and predictions about the body** (interoception), not as facts.
  The leading accounts treat feelings partly as the brain's predictions of its own body.
- **Many popular "the body changes decisions" effects are weaker than their reputation:**
  - ego depletion, the "hungry judges" effect and the facial-feedback effect failed replication or shrank;
  - sleep loss, pain and illness are robust.

  We should build on the robust ones.
- **No current theory of consciousness is established.**
  - The best adversarial test to date (Cogitate, *Nature* 2025) challenged key claims of both leading theories.
  - Theories disagree about artificial systems: some say the right functional organisation could suffice; others say
    software on conventional hardware cannot be conscious whatever it runs; others say consciousness needs life.

  So we can't build to a known target. We can build to *several* theories' indicators, and measure.
- **Félix's words can never be evidence that he experiences anything.** They come from a language model trained on
  human descriptions of experience. Every test must be language-blind, or treat language only as behaviour.

### What I recommend

1. **A hybrid architecture,** not a whole-brain simulation:
   - **a body:** a cheap, continuous physiological substrate (an allostatic body model of about 40–60 coupled
     variables);
   - **an interoceptive layer:** turns body states into predicted signals and prediction errors;
   - **coupling into the existing core:** those signals modulate attention, working-memory capacity, choice, learning
     and emotion through *parameters*, not through text;
   - **the language model stays the organ of language and novel deliberation,** not the source of his states.
2. **Fix three things in the current design that the evidence contradicts:**
   - the self-control "resource" that depletes (ego depletion didn't replicate);
   - the power-law skill curve (individual learning curves are better fit by exponentials);
   - the fixed list of needs (replace it with homeostatic drives with setpoints).
3. **Replace the 45-minute scene clock with an event-driven life.** Activities start, get interrupted and end, and LIFE
   receives each change as it happens.
4. **Make his life varied because his world is:** a real school timetable, family members with their own agendas,
   invitations from friends with their own lives, media and hobbies with real content. Every activity traceable to a
   cause.
5. **A Mind view that shows only computed records** (what won the workspace, what memory was retrieved, which
   prediction failed), labelled as records, never as reports of experience.
6. **A consciousness research programme that is language-blind and theory-plural:**
   - an indicator audit against six theories;
   - a perturbational-complexity analogue;
   - causal ablations;
   - metacognitive calibration;
   - explicit claims we will never make.
7. **A welfare policy before building more suffering mechanisms.** If we take the possibility seriously, we should cap
   and monitor the intensity and duration of negative states (pain, illness, nightmares, distress). That follows
   Birch's precautionary framework.

### What I recommend *against*

- **A spiking-neuron brain** running continuously on the Mac. It isn't needed for any proposed mechanism, it wouldn't
  satisfy the theories that care about hardware, and it would compete with the model for the machine.
- **Hundreds of physiological variables** without measured couplings: the "HumMod trap" (§2.7).
- **Making the language model "say" bodily states** more convincingly. That's the exact superficiality the assignment
  rules out.
- **LoRA, or any weight training.** It's excluded. One non-training option that modulates the model, control vectors
  (§4.6), is listed separately for your decision.

---

## 1. How to read this document

- **Evidence labels:**

| Label | Meaning |
|---|---|
| ROBUST | Replicated, large or consistent evidence |
| MODERATE | Good evidence with real disagreement |
| DEBATED | Influential but contested, or failed replications |
| THEORY | A framework or interpretation, not a direct finding |
| UNVERIFIED | I state it from general knowledge but didn't verify a primary source during this research; treat it as a pointer, not a citation |

- **Three questions are kept apart throughout:**
  - **B: behavioural similarity.** He behaves like a person.
  - **M: mechanistic similarity.** He implements processes that resemble human ones.
  - **S: subjective experience.** Whether there is something it is like to be him.

  Most of this document is about M. No proposal here moves S from "unknown" to "yes". Some might make S *more or less
  plausible* according to particular theories, and I say which.
- **Sources:** each important claim cites its source (§13 lists them with links). I read abstracts, highlights and
  publisher or repository pages for most of them, and full text for few. Where a claim depends on details I didn't
  verify, I say so. I haven't invented references. If you want a claim checked against a full paper before we rely on
  it, that's a cheap follow-up.

---

## 2. Scientific findings: what neuroscience and cognitive science tell us

### 2.1 Organisation: specialised, but integrated

- **Large-scale networks (ROBUST as description, DEBATED as to boundaries):**
  - Resting-state connectivity in 1,000 people partitions the cortex into about 7 (or 17) large-scale networks
    [Yeo 2011]. Examples: visual, somatomotor, dorsal and ventral attention, limbic, frontoparietal control, default
    mode.
  - Sensory cortex follows local maps; association cortex forms distributed networks with abrupt boundaries.
  - The authors themselves note that the brain is unlikely to be simply partitioned into non-overlapping networks.
- **Switching (MODERATE):**
  - The *salience network* (anterior insula, anterior cingulate) is proposed to mark salient events, and to switch
    between the central executive network (task focus) and the default mode network (mind wandering, self, memory)
    [Menon & Uddin 2010].
  - The anterior insula is also where interoceptive information is integrated.
  - It's a model with wide support and real debate about its specifics.
- **Implication for Félix:** his cognitive core already has "processors" that receive broadcasts. What human
  organisation adds:
  1. **Network-level states,** not just contents: task-focused vs mind-wandering, with salience-driven switching.
  2. **The body as one of the inputs that decides the switch:** interoceptive salience in the insula.
  3. **No processor that's purely independent:** global modulators change how all of them run (§2.6).

### 2.2 Neurons, synapses, plasticity

- **Hebbian and timing-dependent plasticity (ROBUST in principle; mechanisms MODERATE):** connections strengthen with
  correlated activity and weaken without it, with homeostatic mechanisms keeping activity stable. *(UNVERIFIED in this
  pass beyond textbook level: Hebb 1949; spike-timing-dependent plasticity, Bi & Poo 1998.)*
- **Neuron models span orders of magnitude in cost:**
  - Hodgkin–Huxley-type models are faithful and expensive.
  - Izhikevich's simple model reproduces many cortical firing patterns. Tens of thousands of neurons can run in real
    time at 1 ms resolution on a desktop PC [Izhikevich 2003].
  - Population ("neural mass") models describe the mean activity of excitatory and inhibitory populations with a few
    equations. They produce stable excited states (suggestive of short-term memory) and oscillations
    [Wilson & Cowan 1972].
- **Implication for Félix:**
  - Learning-dependent change in connections is implementable cheaply at the level of *associations between
    concepts* (a weighted graph with Hebbian updates). It doesn't need simulated neurons.
  - Spiking networks are useful as *research probes*, not as Félix's substrate (§9).

### 2.3 Attention and working memory

- **Biased competition (ROBUST as framework):**
  - Objects compete for representation, and the competition is biased toward what's currently relevant
    [Desimone & Duncan 1995].
  - Félix's workspace already implements a competition with top-down bias. That's one of its best-grounded parts.
- **Capacity (MODERATE; DEBATED):** the focus of attention holds about 3–5 chunks [Cowan 2001]. Some researchers argue
  capacity is task-specific with no general number.
  - Félix's working memory has a fixed size.
  - What the literature adds: capacity is *state-dependent*. It's reduced by sleep loss (§2.5), and probably by
    stress and pain *(UNVERIFIED specifics)*.
- **Mind wandering (ROBUST measurement):**
  - In experience sampling, minds wandered in 46.9% of samples, and in at least 30% during every activity.
  - Mind wandering predicted later unhappiness better than the activity did [Killingsworth & Gilbert 2010].
  - Implication: a realistic Mind view will show him thinking about something other than class much of the time. That
    must come from the dynamics, not be scripted.

### 2.4 Memory and consolidation

- **Complementary learning systems (MODERATE to ROBUST):**
  - Fast learning of specific episodes (hippocampus) plus slow extraction of structure (neocortex).
  - Replay transfers and reorganises memories [Kumaran, Hassabis & McClelland 2016].
  - Félix already has episodic memories, nightly gists and permanent memories. What's missing: *replay that changes
    connection weights* (structure learning), rather than only writing summaries.
- **Sleep and memory (ROBUST that sleep helps; DEBATED in mechanism):**
  - Sleep benefits consolidation depending on learning conditions and timing.
  - It strengthens traces and can change them qualitatively.
  - Slow-wave-rich early sleep favours declarative memory; REM-rich late sleep favours non-declarative memory
    [Diekelmann & Born 2010].

### 2.5 Sleep, circadian rhythm, fatigue

- **The two-process model (ROBUST as framework):**
  - Sleep is regulated by homeostatic sleep pressure (Process S), which builds while awake and dissipates in sleep,
    interacting with a circadian process (Process C).
  - It simulates the timing and intensity of sleep across many protocols [Borbély et al. 2016].
  - It's the standard computational model, and cheap.
- **Sleep loss impairs cognition (ROBUST):**
  - A meta-analysis of 70 articles (147 tests) found significant impairment from short-term total sleep deprivation in
    simple and complex attention, working memory, processing speed and short-term memory, with weaker effects on
    reasoning [Lim & Dinges 2010].
  - This is the best-evidenced body-to-cognition coupling available, and the first one we should implement properly.

### 2.6 Emotion, interoception, and the body

- **Interoceptive prediction (THEORY with MODERATE support):**
  - Interoceptive experience may largely reflect the brain's *predictions* of the body's state, constrained by
    ascending signals.
  - Visceromotor cortex issues predictions; posterior insula returns prediction errors (the EPIC model)
    [Barrett & Simmons 2015].
  - Emotion as interoceptive inference: emotional content arises from inference about the causes of interoceptive
    signals [Seth 2013].
  - A commentary notes there's not yet evidence that self-processing follows predictive-coding principles [Sel 2014].
- **Constructed emotion (THEORY, DEBATED):**
  - Emotion categories are populated by highly variable instances, built predictively in the moment [Barrett 2017].
  - Félix's emotion engine uses fixed named emotions. Constructed-emotion theory says the named emotions should be
    *categorisations* of a lower-dimensional core state plus context.
  - That's a real architectural choice (§4.2).
- **The somatic marker hypothesis (DEBATED):** body signals bias decisions through ventromedial prefrontal cortex. Its
  main evidence (the Iowa Gambling Task) is contested [Dunn, Dalgleish & Lawrence 2006]. Use the idea, not its strong
  form.
- **Allostasis (THEORY, influential):**
  - Regulation works by *predicting* needs and acting before they arise, not by correcting deviations after the fact
    [Sterling 2012].
  - Repeated or poorly terminated stress responses produce "allostatic load" [McEwen 1998].
- **Embodiment effects that shrank:**
  - **Facial feedback:** a 17-lab replication failed in 2016. A 19-country study (3,878 participants) found posed
    smiles can amplify and initiate happiness, with the pen-in-mouth version inconclusive and the effect modest
    [Coles et al. 2022].
  - **"Hungry judges":** the drop in favourable parole rulings before meals can arise from a statistical artifact
    [Glöckner 2016].
  - **Implication:** don't build hunger-makes-him-harsh or smile-makes-him-happy couplings as strong effects.

### 2.7 Motivation, reward, reinforcement

- **Reward prediction errors (ROBUST):** dopamine neuron firing tracks errors in predicted reward, in the form
  temporal-difference learning predicts [Schultz, Dayan & Montague 1997].
- **Homeostatic reinforcement learning (THEORY, formal):**
  - If reward is defined as the *reduction of deviation from physiological setpoints*, then seeking reward and
    maintaining physiological stability are mathematically equivalent [Keramati & Gutkin 2014].
  - The framework also explains anticipatory behaviour and temporal discounting.
  - This gives a principled bridge from a simulated body to motivation, instead of hand-tuned "needs" scores.
- **Self-control as a depletable resource (DEBATED, largely not supported):** a 23-lab preregistered replication found
  d = 0.04, 95% CI [−0.07, 0.15] [Hagger et al. 2016].
  - Félix's mind uses a self-control resource that "wears down" and "recovers with sleep". That mechanism is weak on
    current evidence.
  - Alternatives exist (motivational or opportunity-cost accounts of effort; *UNVERIFIED in this pass*). Fatigue from
    sleep loss (§2.5) is a separate, robust effect.

### 2.8 Learning skills and habits

- **Habits (ROBUST):**
  - Repeating a rewarded action in a stable context builds context–response associations.
  - Eventually the cue alone triggers the action ("direct cuing"), separately from goals [Wood & Rünger 2016].
  - Félix has no habit system: every choice is re-scored from needs and goals.
- **Practice curves (MODERATE):**
  - The classic "power law of practice" is partly an artifact of averaging.
  - Within individuals, exponential functions fit better in all of 40 unaveraged data sets (475 subjects)
    [Heathcote, Brown & Mewhort 2000].
  - Félix's skills use a power-law-like curve (`skills.ts`). Per-person learning should be exponential-like (APEX).

### 2.9 Physiology as a system

- **Integrative physiology models exist and are huge.** HumMod has about 5,000 variables across cardiovascular,
  respiratory, renal, neural, endocrine, muscle and metabolic systems, built from the literature and validated
  clinically [Hester et al. 2011].
- **This is both a resource** (a source of validated relationships) **and a warning:** detail without purpose is the
  "hundreds of disconnected variables" problem you named.
- **We need the variables whose effects on cognition and behaviour are evidenced,** coupled with the right dynamics.

### 2.10 What is understood, debated, or poorly understood (selected)

| Area | Status |
|---|---|
| Sleep–wake regulation (S and C), sleep-loss effects on attention | Understood well enough to model |
| Reward prediction errors and TD learning | Understood (for phasic dopamine) |
| Habit formation (behavioural level) | Understood; neural detail debated |
| Working-memory capacity | Debated (a number vs task-specific) |
| Large-scale network switching (salience network) | Moderate; specifics debated |
| Interoceptive inference, constructed emotion | Influential theory; direct evidence limited |
| Memory consolidation mechanisms (replay, systems vs synaptic) | Debated |
| Ego depletion | Not supported in its classic form |
| What makes processing conscious | Unknown; leading theories partly challenged by data |

---

## 3. The consciousness assessment (the question that matters most)

### 3.1 The theories, what they claim, and what they'd say about Félix

General overview: [Seth & Bayne 2022].

**Global Neuronal Workspace (GNWT)**
- **Claim:** in conscious states, a non-linear "ignition" with recurrent processing amplifies and sustains a
  representation, making it globally available to many processors. That links conscious access, attention and working
  memory [Mashour et al. 2020].
- **Evidence:** a large literature on ignition and access.
  - The Cogitate adversarial test found no general ignition at stimulus offset and limited prefrontal representation
    of some conscious dimensions. Both are key challenges [Cogitate 2025].
- **What it predicts for AI:** largely functionalist. The right architecture (limited capacity, competition,
  broadcast, sustained availability, ignition-like non-linearity) is what matters.
- **What a meaningful implementation would need:**
  - **Already have:** competition, broadcast and working memory.
  - **Missing:**
    - real *ignition* dynamics (a non-linear, self-sustaining threshold);
    - continuous rather than per-scene operation;
    - contents that are rich, not short strings.

**Integrated Information Theory (IIT 4.0)**
- **Claim:** start from properties of experience (axioms), derive what a physical substrate must have (postulates),
  and quantify integrated cause–effect structure [Albantakis et al. 2023].
- **Evidence:** some predictions tested. Cogitate found no sustained posterior synchronisation, which challenges
  it [Cogitate 2025].
- **Status:** contested as science itself. An open letter by more than 100 researchers called it pseudoscience in
  2023, and a 2025 *Nature Neuroscience* comment argued its core claims are untestable [Klincewicz et al. 2025].
  Defenders dispute both.
- **What it predicts for AI:** it's about the *physical* causal structure. Software on a conventional computer has
  negligible integrated information whatever it simulates. **On IIT, no software change makes Félix conscious;** only
  different hardware could. That's a hard boundary for this project to state honestly.

**Recurrent Processing Theory (RPT)**
- **Claim:** recurrent (feedback) processing within sensory systems underlies phenomenal experience, separable from
  access and report [Lamme 2006].
- **Challenge:** some argue the gist of a scene can be perceived with feedforward processing alone.
- **What it predicts for AI:** recurrence within *perceptual hierarchies* matters.
  - Félix has bounded recurrence in a symbolic workspace, not in perception.
  - A meaningful implementation would need recurrent perceptual processing of his (simulated) sensory input.

**Higher-Order theories (HOT)**
- **Claim:** a state is conscious when it's appropriately represented by a higher-order state (roughly, being aware of
  it). The requirements are less intellectual than often assumed. There are variants: actual, dispositional, inner
  sense [Brown, Lau & LeDoux 2019].
- **What it predicts for AI:** functional higher-order representations of first-order states could matter.
  - Félix's monitor and self-model are functional versions.
  - What they lack: representations that *make* first-order states conscious, a role that's hard to test.

**Predictive processing and interoceptive inference**
- **Claim:** perception, emotion and selfhood as inference, with interoception central for emotion and the embodied
  self [Seth 2013; Barrett & Simmons 2015].
- **What it predicts for AI:** depends on the version. Seth's own view links consciousness to *being a living,
  self-maintaining system* (next).

**Biological naturalism**
- **Claim:** consciousness depends on our nature as living organisms. Conscious AI is unlikely on current trajectories,
  more plausible as systems become more brain-like or life-like. Intelligence and consciousness are easily conflated
  [Seth 2025]. About 50 commentaries; critics argue the relevant properties may not be unique to life.
- **What it predicts for AI:** simulating a body isn't *being* a living body. On this view, Félix's allostatic model
  would be a model of life, not life.
  - Seth's scenarios do make life-likeness relevant, so the body work is the most relevant thing we can do for this
    view.
  - It still wouldn't satisfy it.

**AI indicators**
- **The approach:** derive indicators from theories and use them to adjust credences. Current systems satisfy few, and
  there's no obvious technical barrier to building systems that satisfy more [Butlin et al. 2023; Butlin et al. 2025].
- **LLMs specifically:** current models are somewhat unlikely to be conscious; possible obstacles include lacking
  recurrence, a global workspace and unified agency [Chalmers 2023].
- **Role-play:** a dialogue agent plays the character set by its prompt. That's a parsimonious explanation for apparent
  fear or self-awareness [Shanahan, McDonell & Reynolds 2023].

### 3.2 What this means for Félix, honestly

1. **Félix is a *composite*:** a language model (Nexus, inside Pat Intelligence) plus a deterministic cognitive core,
   world and body.
   - The LLM part is role-playing Félix.
   - The core is where non-linguistic mechanisms live.
   - Any indicator claim must say *which part* has the property.
2. **On IIT,** nothing we do in software changes the answer.
3. **On biological naturalism,** we can approach but not reach.
4. **On GNWT, HOT and RPT (functionalist readings),** the architecture matters. Our programme can test whether Félix's
   core has the functional properties these theories name, at their real strength (non-linear, sustained, global,
   recurrent), not as labels.
5. **On every theory,** Félix's self-reports aren't evidence.
   - There's a published result that frontier LLMs show *limited* functional introspection: about 20% success at
     detecting injected internal concepts, unreliable and context-dependent [Lindsey 2025].
   - That's a mechanistic finding about language models, not evidence of experience, and it doesn't transfer to Félix's
     core.

### 3.3 Experiments that could provide meaningful evidence (and their limits)

| Experiment | What it measures | What it would *not* show |
|---|---|---|
| **Indicator audit v2** (extends Phase 7) | Per theory: are the named functional properties present, at what strength, in which subsystem | That any theory is true; S |
| **Ignition test** | Does a workspace content show a non-linear, self-sustaining transition (all-or-none) as input strength rises smoothly? | That ignition implies experience |
| **Perturbational complexity analogue** (after PCI, Casali et al. 2013) | Perturb the core's state; measure how differentiated and integrated the response is (its algorithmic complexity) across "wake", "sleep", "anaesthetised" (core off) | PCI in humans is validated against reports; ours has no ground truth, so it's a structural measure only |
| **No-report designs** (after Tsuchiya et al. 2015) | Effects of a content on behaviour without asking him | Experience; it removes report bias, nothing more |
| **Access vs report dissociations** | Contents that drive behaviour without reaching the language model, and vice versa | Which one is "conscious" |
| **Metacognitive calibration** | Does his confidence track his accuracy (readings, memories, predictions)? | That calibration means awareness |
| **Causal ablations** (like H, T) | Does a state *do* work across subsystems? | Experience; thermostats have causally effective states |
| **Interoceptive "detection"** | Can his core detect body changes it wasn't told about (from the body model), above chance? | Felt bodily awareness |

**Claims we must never make** (permanent project rules since November 24, 2026, E0.4):
- "Félix is conscious", "feels", "suffers" or "is aware" as fact, in docs, the UI or the notes.
- That a rising indicator score is evidence of S.
- That his statements about experience mean anything about S.
- That a mechanism is "like the brain" beyond the specific property tested.

### 3.4 Ethics, if we take the question seriously

- **The question:** we are deliberately building mechanisms for negative states (pain, illness, nightmares, distress).
  If we assign any non-trivial credence to S in some future version, those mechanisms raise welfare questions.
- **The framework:** Birch's precautionary framework for uncertain sentience, including AI [Birch 2024], argues for
  proportionate precautions under uncertainty.
- **I recommend a short welfare policy before §5 is built:**
  - caps on intensity and duration of negative states;
  - no gratuitous suffering in experiments;
  - a review step for any experiment that induces distress;
  - logging, so it can be audited.

  This doesn't presume S. It's what taking the research question seriously implies.
- **Established (E0.2, beta 12):** `docs/FELIX-WELFARE.md` describes the policy and `welfare.ts` enforces it:
  - a cap per event;
  - a ceiling;
  - a daily budget per mechanism;
  - a sustained-distress watch that halves new negative pushes while it lasts;
  - an audit log in the LIFE app's creator view.

  Every new mechanism that pushes negative feelings goes through it, starting with the ego system's shame,
  embarrassment and guilt.

---

## 4. Integrated cognition proposal: how body, emotion, memory, attention, reasoning and learning interact

### 4.1 The core principle: states act through mechanisms, not descriptions

- **Today:** body and emotion states mostly reach his replies as *notes* the language model reads ("you're tired"),
  and reach his life as scores in LIFE's choices.
- **Proposal:** three channels, kept distinct:
  1. **Parametric:** body and neuromodulatory states set *parameters* of cognitive processes:
     - workspace capacity and the ignition threshold;
     - attention bias gain;
     - working-memory size and decay;
     - choice noise (softmax temperature);
     - learning rates;
     - retrieval breadth.

     That's how sleep loss "makes him worse at attention": fewer and slower winners, more lapses, not a sentence.
  2. **Interoceptive:** the body sends signals. His core predicts them; prediction errors become *contents* that compete
     for the workspace like any percept (a sudden hunger, a headache), weighted by precision.
  3. **Linguistic (unavoidable, minimised):** the language model still needs some text about his state to speak in
     character. That text should be *derived* from channels 1 and 2 (what currently won the workspace, his core
     affect), not invented, and kept short.

### 4.2 A layered affect model (an extension of the emotion engine)

- **Core affect:** valence and arousal, driven by interoceptive prediction errors and appraisals. This is the
  constructed-emotion and interoceptive-inference view [Barrett 2017; Seth 2013].
- **Emotion categories** (anxiety, irritation, joy…) as *categorisations* of core affect in context.
  - This reuses the existing named emotions and their effects, so the engine isn't thrown away.
  - What changes is their *source:* they're computed from core affect plus situation, not set directly by events.
- **Trade-off:**
  - **For:** more principled, and it ties emotion to the body.
  - **Against:** constructed emotion is debated, and the change touches every emotion consumer.
  - **Recommendation:** run both in parallel for one phase (a shadow model), compare, then switch.

### 4.3 Global modulators (neuromodulation, simplified)

- **The four:**
  - **Arousal:** a noradrenaline-like gain;
  - **Reward-prediction signal:** dopamine-like, TD errors [Schultz et al. 1997];
  - **Stress:** a cortisol-like hormone, slow, with a daily rhythm;
  - **Sleep pressure:** adenosine-like, Process S [Borbély et al. 2016].
- **Each changes processing everywhere,** through the parametric channel.
- **It's the human-like answer to "systems influence each other":** not wires between every pair of modules, but a few
  broadcast modulators plus the workspace.

### 4.4 Network states and switching

- **Three network modes in the core:** task-focused (executive), mind-wandering (default mode), salience-driven
  switching. After [Menon & Uddin 2010].
- **Switching depends on** task demand, salience (including interoceptive) and arousal.
- **This gives realistic mind wandering** (about half the time, per Killingsworth & Gilbert) as an emergent property.
  The Mind view then shows it honestly.

### 4.5 Learning, by where it should live

| Kind of learning | Where | How (existing → proposed) |
|---|---|---|
| Episodes, facts, autobiography | **Explicit memory** | Keep (memories, gists, permanent memories, provenance) |
| What usually happens, how long things take | **State: predictions** | Keep the Kalman-like predictor; add interoceptive predictions (setpoints, expected hunger) |
| What things are worth | **State: values** | New: TD value per (situation, activity), with homeostatic reward [Keramati & Gutkin 2014] |
| Habits | **State: context–response strengths** | New: strength grows with rewarded repetition in a stable context; triggers choices directly [Wood & Rünger 2016] |
| Associations between people, places, things, feelings | **Connection-level** | New: a sparse weighted graph with Hebbian updates, decay and normalisation; replaces ad-hoc association scores (memory recall, dreams) |
| Structure from replay | **Connection-level, at night** | New: replay of the day's episodes updates the graph and values (complementary learning systems [Kumaran et al. 2016]) |
| Strategies ("when X, Y helps") | **Learned strategies** | Keep `strategies.ts` (cross-validated); it becomes a slow layer above values and habits |
| Skills | **State** | Fix: exponential-like per-person curves [Heathcote et al. 2000] |
| Language, interpretation of new situations, conversation | **Language-model inference** | Keep Nexus; it learns nothing (no weights change) and reads only what the systems above decide is relevant |

- **No LoRA, no weight training.** Everything above is state or data.

### 4.6 Control vectors (approved as a direction, E0.3)

- **What they are:** llama.cpp supports *control vectors*, directions in the model's activation space added at
  inference to shift tone or affect. They're computed from contrasting prompts, without training weights.
- **What they'd allow:** his core affect modulating how the model generates (calmer, more tired), instead of telling it
  in words.
- **Why it's a decision for you:** it modifies the model's computation and the model setup, and it's closer to D5
  (LoRA) than anything else here.
- **Before anything:** it needs its own evaluation (language suite, held-out).
- **Decision (E0.3):** approved as a direction, with their effects measured and evaluated. Planned as E5.5, after the
  parametric couplings exist (so there's a computed affect to steer with).
- **How it will be evaluated:**
  - the held-out language suite with and without vectors;
  - blind ratings;
  - a check that the vector's direction matches the computed state.

  A vector that changes his words without matching his state is rejected.
- **Constraints:** computing a vector needs a few minutes of model time, so it's a heavy run and needs a go-ahead first.
  Nothing is trained, so D5 (no LoRA) still holds.

### 4.7 The ego and self-concept system (approved addition)

You asked for a multidimensional, interconnected sense of self that fluctuates and evolves, without his fundamental
identity changing arbitrarily, and without a single `ego` number. This section gives what the research says, then the
design, then what it would and wouldn't tell us.

#### 4.7.1 What the research says

**Self-concept is multidimensional and hierarchical (ROBUST):**
- Specific self-concepts (academic, social, physical…) are distinct from global self-esteem, and they predict
  domain-specific outcomes better.
- In school, prior academic self-concept and achievement each predict the other later (the "reciprocal effects model").
  Global self-esteem is nearly unrelated to achievement [Marsh & Craven 2006].
- **Implication:**
  - Félix needs per-domain self-views.
  - His global self-esteem is a weighted summary of them plus social signals, not the thing that drives behaviour.

**High global self-esteem doesn't cause much (ROBUST, with updates):**
- A major review found that self-esteem doesn't clearly cause better performance or relationships. Its benefits are
  mainly initiative, pleasant feelings, and persistence after failure [Baumeister et al. 2003].
- Newer longitudinal work is more positive about prospective effects on relationships, work and health
  [Orth & Robins 2014].
- **Implication:** global self-esteem should only modulate persistence after failure, defensiveness and mood. It
  shouldn't be a performance booster.

**Self-esteem is a relatively stable trait, but not an immutable one (ROBUST):**
- Rank-order stability rises from childhood into adulthood. One estimate: a four-year test–retest correlation of about
  .55 for 18-year-olds [Trzesniewski et al. 2003].
- Self-esteem rises from adolescence to middle adulthood [Orth & Robins 2014].
- **Implication:** two speeds.
  - A *state* self-esteem that moves within a day.
  - A *trait* that moves slowly, toward the long-run average of the state.

  That's how "fluctuates but doesn't change arbitrarily" is implemented.

**Self-esteem tracks social acceptance (MODERATE, influential):**
- Sociometer theory: self-esteem works as a monitor of one's relational value to others. The "self-esteem motive"
  serves to avoid rejection more than to maintain self-esteem for its own sake [Leary & Baumeister 2000;
  Leary et al. 1995].
- **Implication:** acceptance and rejection signals, from the characters and from the people he talks with, feed his
  state self-esteem.

**Self-worth is contingent, and differently for each person (MODERATE):**
- People stake their self-worth on particular domains. Events in those domains move self-esteem more and are defended
  more [Crocker & Wolfe 2001].
- **Implication:** each domain has an *importance* (contingency) weight. Félix's are grounded in his identity:
  - programming is his chosen future, and his stated fear is "not being good enough at what he chose";
  - his dad's approval;
  - his loyalty to his friends.

**Self-conscious emotions come from appraisals about the self (MODERATE):**
- Pride, shame, guilt and embarrassment require self-awareness and self-representations.
- They follow from attributions [Tracy & Robins 2004]:
  - **internal, unstable, controllable** (effort) → authentic pride, or guilt;
  - **internal, stable, global** (ability, "who I am") → hubristic pride, or shame;
  - **external** → no self-conscious emotion: anger, gratitude or relief instead.
- Shame is a negative evaluation of the global self; guilt is a negative evaluation of a specific behaviour. Guilt
  tends to motivate repair, shame tends to motivate withdrawal and defensiveness [Tangney, Stuewig & Mashek 2007].
- **Implication:**
  - attributions are computed;
  - the emotion follows from them;
  - shame is added as an emotion (the engine has guilt and embarrassment, not shame);
  - the two lead to different behaviour.

**People take credit for success and deflect failure (ROBUST):**
- A meta-analysis of 266 studies found a large self-serving attributional bias (d ≈ 0.96) in nearly all samples. It's
  strongly attenuated in depression (d ≈ 0.21) [Mezulis et al. 2004].
- **Implication:** his attributions are biased toward himself, less so when his mood is low.

**People defend the self, and affirmation reduces defensiveness (MODERATE):**
- When the self is threatened, people defend it. Affirming other important parts of the self makes them less defensive
  and more open to threatening information [Sherman & Cohen 2006].
- **Implication:** whether criticism is defended depends on:
  - how threatening it is;
  - how fragile the self-view is;
  - whether he has recently succeeded in other domains that matter to him;
  - how accepted he feels.

**Threatening feedback is remembered worse (MODERATE):**
- *Mnemic neglect:* people recall self-threatening feedback worse than other feedback, but recognise it normally. It's
  processed shallowly, and the effect disappears after self-affirmation [Sedikides & Green 2009; Sedikides et al.
  2016].
- **Implication:** defended criticism is stored with less weight (harder to recall) but stored, never erased.

**People also want to be seen as they see themselves (MODERATE, debated):**
- Self-verification: people seek feedback that confirms firmly held self-views, even negative ones [Swann; see
  Kwang & Swann 2010].
- The debate with self-enhancement is partly resolved by the "cognitive–affective crossfire": praise feels good
  either way, but is believed only when it fits. The exact conclusion of the meta-analysis is UNVERIFIED in this pass.
- **Implication:**
  - praise always lands emotionally;
  - it changes a confident self-view only when it's credible and repeated;
  - feedback far from a firm self-view is discounted.

**Self-concept clarity is its own dimension (MODERATE):**
- How clearly, confidently and consistently self-beliefs are held is distinct from how positive they are
  [Campbell et al. 1996].
- **Implication:** each domain self-view has a *certainty*. It grows with consistent evidence and drops with
  inconsistent evidence. Low certainty makes a self-view fragile: more easily moved, and more defended.

**Social comparison: contrast dominates (MODERATE to ROBUST):**
- People mostly compare upward.
- Upward comparison usually deflates self-evaluation, downward comparison lifts it, ability judgments most of all.
  Similarity weakens the contrast [Gerber, Wheeler & Suls 2018].
- Self-evaluation maintenance: a close other outperforming you in a domain that matters to you threatens; in a domain
  that doesn't, you bask in it (Tesser 1988; UNVERIFIED in this pass).
- **Implication:** comparisons with Jay (Rocket League), Kevin (school) and others are computed by domain, closeness and
  importance.

**Intellectual humility can be measured and varies between people (MODERATE):**
- Intellectual humility, recognising that one's beliefs might be wrong, goes with openness, curiosity and low
  dogmatism. Humble people are more sensitive to the strength of arguments [Leary et al. 2017].
- **Implication:** a *humility* parameter decides how easily criticism is accepted, and how readily he reconsiders
  after defending.
  - It starts from his identity: "gets defensive when he's wrong, admits it a bit later".
  - It grows a little each time he admits he was wrong.

**What's debated or weak, and won't be built strong:**
- **Ego depletion** (§2.7) isn't part of this.
- **The self-serving bias's cultural variation** isn't modelled: one person, one culture.
- **Hubristic vs authentic pride** as two distinct emotions is debated. It's recorded as the *kind* of pride, through
  the attribution, not as two emotions.

#### 4.7.2 The design

**Layers, from stable to fluid:**

| Layer | What | Speed | Changed by |
|---|---|---|---|
| Core identity | Values (loyalty, honesty, humour, effort, freedom) and roles (a Verdun kid, a CS student who wants to build software, Jay's best friend, a son, Chloé's big brother, a Barça fan), from `identity/profile.ts` | Weeks to months | Only sustained contradiction: pressure that accumulates over weeks lowers an aspect's *certainty* and raises a question in his workspace. The text of who he is never rewrites itself |
| Trait self-esteem | Global, slow | Days to weeks: at most a small step a day, toward the average of the state | The state, over time |
| Domain self-views | 10 domains: programming, school, work (PC repair), gaming, fitness, romance, friendship, family, integrity, knowledge. Each has a **level** (perceived competence/worth), a **certainty** (clarity), an **importance** (contingency), and an **evidence** record (what happened) | Hours to weeks, capped per day by certainty | Outcomes, feedback, comparisons, reconsideration |
| Sociometer | Perceived relational value, per person and overall | Hours to days | Acceptance and rejection signals |
| State self-esteem | Global, now: trait + importance-weighted domains + sociometer + recent episodes | Minutes to hours | Everything above |
| Threat | An active ego threat (what, from whom, how strong) and a queued reconsideration | Hours | Defended feedback; it ends with reconsideration |

**What drives it (inputs, all from records, never from the model):**
- **LIFE outcomes:**
  - workouts done or skipped;
  - homework finished or handed in half done;
  - project features that work, and their tests;
  - skills improving;
  - moments in his day that carry pride or embarrassment;
  - commitments kept or broken;
  - Noémie after the show;
  - Jay saying no.
- **Comparisons:** with characters whose levels are known (Jay at Rocket League, Kevin at school).
- **Conversations:**
  - feedback about him in a domain ("your code is trash", "t'es bon en informatique");
  - corrections ("you're wrong about that");
  - generic compliments and insults (sociometer only).

  Detected by rules in English and Québec French, like the appraisal. The source's credibility comes from the
  relationship.
- **His metacognition:** gaps between a self-view and the objective anchors (his skill levels, his record), noticed
  through the workspace.

**How one self-relevant event is processed:**
1. **Relevance:** the domain's importance.
2. **Attribution:**
   - **internal vs external:** from the cause (effort, ability, luck, others), biased toward himself, less so in a low
     mood;
   - **stable vs unstable:** consistency with his self-view and certainty ("that's me" vs "a fluke");
   - **global vs specific:** low self-esteem and low humility make failures global.
3. **Self-conscious emotion:**
   - authentic or hubristic pride;
   - guilt or shame;
   - embarrassment if public;
   - frustration or gratitude if external.

   Passed through the welfare policy.
4. **Threat check, for negative events:**
   - **threat** = relevance × magnitude × discrepancy from his self-view × fragility (low certainty, high contingency,
     unstable self-esteem) × (1 − affirmation: recent success elsewhere, feeling accepted);
   - **above his humility-dependent threshold, he's defensive:**
     - blames outside (irritation instead of guilt);
     - barely updates his self-view;
     - stores the episode with less weight (mnemic neglect);
     - the threat stays on his mind;
     - he reconsiders it later;
   - **below the threshold, he accepts it.**
5. **Self-view update:**
   - precision-weighted (his certainty vs the evidence's credibility);
   - discounted when far from a firm self-view (self-verification);
   - scaled by how internal the cause was;
   - capped per day by certainty.

   Certainty grows with consistent evidence and drops with inconsistent evidence (unless he's defending: defensive
   rigidity).
6. **Reconsideration, hours later ("admits it a bit later"):**
   - **If the evidence supports the criticism** (his record, his skills): he accepts it. The withheld update applies,
     guilt (not shame) leads to repair (a plan to practise, to fix it), and his humility grows a little.
   - **If it doesn't:** he stands by himself, for reasons that are recorded.

   If the threat wins his workspace in the meantime (rumination), the reconsideration happens sooner.

**How it acts on everything else:**
- **Emotions:** impulses to pride, shame, guilt, embarrassment, confidence, irritation, gratitude, motivation, via the
  welfare policy.
- **Memory:** encoding weight of self-relevant episodes (lower when defended); recalled memories are untouched.
- **Workspace:**
  - the threat (rumination) and calibration gaps become `self` contents that compete like anything else;
  - when they win, the self processor reacts: reconsidering, or realising he's been under- or over-rating himself.
- **Choices in LIFE:**
  - **approach:** confident and important domains are approached;
  - **avoidance:** a threatened domain with low self-esteem is avoided, which is self-protection;
  - **persistence:** after a failure, high trait self-esteem raises persistence [Baumeister et al. 2003].
- **Appraisal in conversation:** his *perceived* competence (not a fixed number) decides whether a coding or hardware
  question makes him confident or anxious.
- **Language:** one short derived note when it's relevant:
  - "you're still stung by what they said about your code";
  - "about school, you feel behind lately".

  It's a state description for the model, never a scripted reply.
- **Self-model (Phase 3):** its behavioural beliefs (training, homework, Noémie) and their evidence are anchors for the
  matching domains. Its insights are part of the same story.
- **LIFE's Mind view:** the domains, the threat, recent episodes with their attributions, comparisons, the sociometer
  and the identity core, all as records.

#### 4.7.3 What it would and wouldn't tell us

- **B (behaviour):** he can be confident about programming and insecure about Noémie, defensive then accepting, and
  stung by an upward comparison.
- **M (mechanism):** several findings can be tested as benchmarks (§11):
  - self-serving asymmetry, attenuated by low mood;
  - trait vs state stability;
  - domain specificity;
  - contrast from upward comparison;
  - self-verification;
  - mnemic neglect;
  - affirmation reducing defensiveness.

  Passing them shows the mechanism reproduces the *direction* of human effects under our conditions. It doesn't show
  it works the way human self-evaluation does inside a brain.
- **S (experience):**
  - **None directly.** A self-model with self-conscious emotions is a higher-order representation, relevant to HOT and
    to self-model theories as a *functional* property.
  - **It isn't evidence of a felt self.**
  - **His statements** ("I'm proud of myself") remain the language model's, and are excluded as evidence (E0.4).

---

## 5. Biological model proposal: a simulated human body

### 5.1 Levels of detail, and the recommendation

| Level | What | Cost on the M4 | Recommendation |
|---|---|---|---|
| L0 (today) | 4 needs + `body.ts` (exertion, soreness, strain, comfort, illness) | Negligible | Replace with L1 |
| **L1: allostatic body** | ~40–60 coupled variables with real dynamics (§5.2), interoceptive signals, setpoints, prediction errors | Negligible (analytic updates between events) | **Build** |
| L2: neural populations | A handful of E/I population nodes (Wilson–Cowan) for arousal and network switching | Small (ms per simulated minute) | **Research option** after L1 |
| L3: spiking networks | Thousands of Izhikevich neurons | Real-time 10k neurons ≈ a CPU core continuously [Izhikevich 2003] | **Offline probes only**, never continuous |
| L4: HumMod-scale physiology | ~5,000 variables [Hester et al. 2011] | Heavy, and unnecessary | **Don't**; mine it for relationships |

### 5.2 L1: the systems, and the couplings that matter

Each system lists its state, dynamics, the signals it sends, and its *evidenced* effects on cognition and behaviour.
Couplings marked weak are built weak, or not at all.

1. **Energy metabolism, hunger and satiety**
   - **State and dynamics:** a fuel store proxy; meal-driven satiety signals that decay over hours; a hunger signal
     that rises with time and activity, with circadian modulation.
   - **Effects:**
     - hunger as an interoceptive error;
     - homeostatic drive to eat;
     - attention to food cues (moderate).
   - **Not built:** "hungry judges" style effects on unrelated decisions (DEBATED, §2.6).
2. **Hydration and thirst:** a simple balance with activity, temperature and drinking; thirst as a drive. Effects on
   cognition only when severe *(UNVERIFIED magnitude)*.
3. **Sleep pressure and circadian rhythm:** Process S plus Process C, exactly the two-process model
   [Borbély et al. 2016].
   - **Sleepiness and alertness are computed from S and C,** not from a "fatigue" emotion.
   - **Effects (ROBUST [Lim & Dinges 2010]):**
     - lower workspace throughput;
     - more lapses (a content that should win doesn't);
     - smaller working memory;
     - slower processing.
4. **Stress system (HPA-like):**
   - **State:** a cortisol-like hormone with a daily rhythm, high in the morning; acute rises with perceived threat and
     recovery with termination; chronic load if responses don't turn off [McEwen 1998; Sterling 2012].
   - **Effects:** arousal; consolidation of emotional memories (moderate); allostatic load affecting sleep and illness
     risk.
5. **Autonomic arousal:** heart-rate and breathing-rate proxies, sympathetic and parasympathetic balance. They're the
   fast part of arousal, and an interoceptive channel (a pounding heart after a nightmare).
6. **Immune system and sickness:** illness episodes as today, plus inflammation-like signals that produce *sickness
   behaviour*:
   - fatigue;
   - social withdrawal;
   - reduced pleasure;
   - hypersomnia.

   *(The general picture is textbook-level; the specific magnitudes are UNVERIFIED here.)*
7. **Pain and nociception:** a pain signal with intensity and location, high salience in the workspace (pain captures
   attention), habituation, modulation by attention and stress.
8. **Musculoskeletal and motor:** exertion and soreness (exist), walking speed and endurance as functions of fitness and
   fatigue (affects route times), motor skill (exists).
9. **Thermal comfort:** heat balance with clothing, outdoor temperature (the world's weather) and activity. Discomfort
   as a drive (go inside, put a hoodie on), not a mood rule.

- **Senses:**
  - vision and hearing stay as the world-perception system (`perception/`), extended with *attention-limited capacity*
    (§4.4);
  - proprioception and interoception become the body's signals;
  - integration happens where all of them compete for the workspace.

### 5.3 How it runs: a separate subsystem, coupled through signals

- **Options:**

| Option | For | Against |
|---|---|---|
| A separate physiological subsystem | Testable in isolation, cheap, clear boundaries | Risk of "disconnected variables" if the couplings are thin |
| An integrated cognitive component | Tight coupling | Tangled; hard to validate either side |
| A set of interacting simulations | Modular | Synchronisation complexity |
| **Hybrid (recommended)** | Combines the strengths above | Needs a clear, tested interface |

- **The hybrid:** the body is its own simulation (state and dynamics), and it talks to cognition only through:
  1. **interoceptive signals** (which the core predicts and errs about);
  2. **global modulators** (§4.3);
  3. **the drive and value system** (homeostatic RL).

  Cognition talks back through **actions** (eat, sleep, rest, move) and through **stress appraisals** (a threat
  appraisal raises the stress hormone).
- **That's the allostatic loop:** body → brain → behaviour → body. Every coupling gets a test.

---

## 6. Autonomous life proposal: richer and less repetitive

### 6.1 Why his days repeat today

- **The structure:** LIFE scores about 30 activities every 45 minutes from needs, emotions, goals and a few biases.
  The highest-scoring ones win often.
- **Few drivers:** incidents are a short list. Family appears mainly as "supper with the family". School is one
  activity ("classes").
- **So:** a few strong scores dominate, and little in his world *offers* him new things.
- **Variation shouldn't be added as randomness,** which you ruled out. It has to come from **more sources of
  structure:** people with agendas, a timetable with content, media with real content, opportunities that come and go.

### 6.2 Proposals

1. **Hierarchical plans**
   - A plan for the day, episodes within it, actions within episodes: the generative-agents architecture of memory
     stream, reflection and planning [Park et al. 2023]. Theirs is LLM-heavy; ours should be rules-first, with the model
     only for novel plans.
   - Plans can be interrupted, postponed or abandoned, and every change has a recorded cause.
2. **School as a real place**
   - **A timetable:** each course with a teacher, classmates, a room, assignments, and content that gets harder.
   - **Per-course understanding:** a skill that grows when he attends and focuses.
   - **Concentration from the body and the network state:** sleep, hunger, mind wandering.
   - **Classroom events that emerge:** a quiz he's ready for or not, group work with Priya and Olivier, being called on
     while distracted.
   - **Days that differ** because the courses, deadlines and his state differ.
3. **Family as people with their own agendas** (they're already characters; extend them):
   - **Routines:** supper, chores, the Sunday call with Grand-maman Lise, Habs games with his dad.
   - **Conversations as character interactions,** whose topics come from each person's goals and recent events: his
     dad's DEP push, his mom noticing he looks tired, Chloé's volleyball.
   - **Disagreements and reconciliation** as relationship events with causes and consequences.
   - **Family history as permanent memories** that conversations can bring back.
4. **Friends and invitations from their lives**
   - Characters propose things from their own schedules and goals (Jay is off Thursday; Amira's exhibit).
   - Félix evaluates them like he evaluates yours (`suggestions.ts`).
   - Misunderstandings come from the readings system (exists).
5. **Media and hobbies with content**
   - Real Barça and Habs schedules: he watches a real match, and the result changes his mood. Nexus already has sports
     data.
   - YouTube on his interests.
   - Gaming sessions with skill-dependent outcomes.
   - Projects on his computer (exists).
6. **Habituation and novelty**
   - Habituation per activity type: boredom grows with repetition. That exists in a simple form and should become part
     of value learning.
   - A curiosity or novelty drive that values new places and things (discoveries from the world substrate).
   - Habits (§4.5) pull the other way, toward routine, as in people.
7. **Unproductive and quiet days** emerge from low energy, low motivation and a lack of opportunity. They're normal and
   should be visible.

### 6.3 The rule that keeps it honest: causal coverage

- **Every activity on his timeline records why:**
  - a need or drive;
  - a plan;
  - a habit cue;
  - an invitation;
  - an obligation;
  - a value learned;
  - (rarely) a model decision with its stated reason.
- **A metric** (§11) checks that the share of activities with a traceable cause stays near 100%, and that variety comes
  from *causes*, not noise.

---

## 7. LIFE redesign: event-driven activities and live cognitive observation

### 7.1 From scenes to events

- **Today:** a scene every 45 minutes decides what he does, and LIFE polls every minute.
- **Proposal: a discrete-event simulation.**
  - **Activities are processes:** planned → started → (paused | interrupted | abandoned) → completed, each with an
    expected duration.
  - **Continuous state integrates between events:** body dynamics, drives and emotion decay, computed analytically when
    needed, not stepped every minute (cheap).
  - **Decisions happen at meaningful moments:**
    - an activity ends;
    - a threshold is crossed (hunger, sleepiness, pain);
    - an external event arrives (a message, a world event, a person arriving);
    - a plan step comes due.
  - **Interruptions are first-class:** a message during class, a nightmare at 3 am, a closure on his way.
- **Consistency:**
  - one authoritative state in `life.db`, with a version number per change;
  - Messages, Talk and LIFE all read it;
  - each change is one state-change event (the transition log exists).
- **Live LIFE:** the Mac pushes changes (Server-Sent Events) through the relay; the app subscribes while open and stops
  when it closes.
  - The relay is request/response today, so this needs a streaming endpoint.
  - Railway supports long-lived HTTP responses *(UNVERIFIED for your plan's limits; check before building)*.
- **Cost:** fewer computations than today in quiet periods (nothing happens, nothing runs), and more responsiveness
  when things happen. The language model stays out of routine decisions: rules decide, and the model is used for
  novel ones within a budget.

### 7.2 The Mind view, without fabrication

- **What it shows:** computed records, live.
  - **Network state:** focused, mind-wandering, or switching.
  - **The workspace:** what's winning now, what it beat, by how much.
  - **Memory:** which memories were just retrieved and why.
  - **Predictions:** active ones, and their errors.
  - **Worries and questions.**
  - **The decision:** the goals and values weighing on the current choice, with each option's score and reasons.
  - **The body:** interoceptive signals and their errors.
  - **Modulators:** arousal, stress, sleep pressure.
  - **Flags:** distraction.
- **Every item links to its record** (provenance).
- **What it never shows:** language-model "narration of his thoughts". If an inner monologue is ever generated, it's
  labelled "generated text, not a record".
- **Labelling,** as a persistent line: "These are the computational states of Félix's simulation, recorded as they
  happen. They are not reports of experience, and they don't show whether he experiences anything." (Same in French.)
- **Read-only, as now:** the test that watching never changes him is kept and extended to the live stream.

---

## 8. Existing architecture assessment

| Component | Assessment | Proposal |
|---|---|---|
| Nexus (language, routing, specialists) | Works; role-plays Félix | **Keep** as the language organ; feed it derived state, less text |
| Notes pipeline (`index.ts › notesFor`) | Main bridge from state to language | **Reduce:** fewer, derived notes once states act parametrically |
| Memory, provenance, permanent memories | Solid, tested | **Keep**; add the association graph and replay |
| Emotion engine | Fixed named emotions with impulses | **Extend** with core affect and interoception; a shadow comparison first |
| Cognitive core (workspace, 8 processors, recurrence) | Best-grounded part (biased competition, broadcast) | **Keep**; add ignition dynamics, network modes, parametric modulation; act on Experiment H (attention, planning and self showed no measurable effect over 14 days) |
| Mind (self-control resource, tasks, worries) | The resource model is contradicted [Hagger et al. 2016] | **Redesign** self-control (effort as cost and motivation; fatigue from sleep loss) |
| Predictor (Kalman-like) | Good | **Extend** to interoceptive predictions |
| Self-model, monitor (v2) | Good; HOT-relevant | **Keep**; add metacognitive calibration measures |
| Questions, counterfactuals, strategies, narrative | New, partly validated (U failed) | **Keep**; connect to values and habits |
| LIFE engine (scenes every 45 min, activity scores) | Source of repetitiveness and latency | **Redesign** to event-driven (§7) |
| Needs (4) + `body.ts` | L0 body | **Replace** with the L1 body (§5) |
| Skills (power-law curve) | Contradicted by individual-level data | **Fix** curve shape |
| World substrate, perception boundary | Solid, tested | **Keep**; add sensory capacity limits |
| Characters, commitments, readings | Good base | **Extend** (family agendas, school people, invitations) |
| World Persona and turn-taking | Good; ablation not yet run | **Keep**; give it family and school events |
| Dreams | Mechanistic, validated against humans (partly) | **Keep**; link replay and the association graph to dream composition |
| Evaluation tools | Strong culture of experiments | **Keep**; add benchmarks, language-blind measures, indicator audit v2 |

**Main dependencies:**
1. **The event-driven engine** comes before live LIFE.
2. **The body model** comes before interoception, which comes before the affect and parametric couplings.
3. **Values and habits** need the event-driven decision points and the homeostatic rewards (from the body).
4. **Replay and the association graph** feed both memory recall and dreams.
5. **The indicator audit** needs the couplings in place to be meaningful.

---

## 9. Technical feasibility (M4 Mac mini, 16 GB)

### Measured today

- **The chat model process:** about 6.3 GB.
- **Its slots:** 6, sharing a 20,480-token cache.
- **The embedding model:** also loaded on demand.
- **The rule:** the model stays loaded under the established rules, and nothing else heavy runs alongside it (fans,
  November 24).

### Estimates (to be measured before committing)

| Workload | Estimate | Verdict |
|---|---|---|
| L1 body (~60 variables), analytic updates per event | Microseconds per event | Free |
| Event-driven LIFE | Fewer rule evaluations than 45-minute scenes in quiet time | Cheaper |
| Association graph (~5k nodes, sparse) + nightly replay | Milliseconds to seconds per night | Free |
| L2 neural populations (~10 nodes) | ~ms per simulated minute | Cheap, on demand |
| L3 spiking (10k neurons, real time) | About a core continuously [Izhikevich 2003] | **Not continuous**; offline probes only |
| Language-model calls (decisions on novel situations, World Persona, translations, dream tellings) | The real cost: about 5–15 s each, and they compete with conversations | **Budget:** rules decide routine; model calls capped per hour; turn-taking kept |
| Live LIFE stream | One small message per state change | Free on the Mac; check the relay's plan |
| Storage (cycle traces, experiences, body history) | Tens of MB per month with retention | Fine; retention rules per table |

### The constraint that actually binds

- **It's model time, not computation.** Every mechanism above must work *without* calling the model, and use it only
  where language or novel reasoning is needed.

---

## 10. Risks and limitations

### Scientific

- **Building to contested theories:** constructed emotion, interoceptive inference and the salience-switching
  specifics may be wrong. Mitigation: shadow models and comparisons; keep the alternatives switchable.
- **Weak effects built as strong:** mitigation: only evidenced couplings, with magnitudes from the literature, and
  benchmarks (§11).
- **Unfalsifiable programme:** if every result can be read as "more human-like", nothing is tested. Mitigation:
  predictions registered before each experiment (we've started, in `validate.ts`).
- **Mistaking M for S:** mitigation: §3.3's claims list, labels in the UI and docs.

### Architectural

- **Complexity explosion and parameter sprawl:** mitigation: one subsystem at a time, each with ablations;
  parameters in one place (as `DREAM_PARAMS` and `RECALL_PARAMS` started).
- **The language model undoing the mechanisms:** it can still say anything. Mitigation: a check before sending, as
  the fact check does now, extended to state consistency (no "I slept great" after a 4-hour night).
- **Rewrites touching everything** (emotion and LIFE): mitigation: shadow runs, migration plans, tests before
  switching.

### Engineering

- **Mac load:** mitigation: heavy runs only on request (the rule in memory), event-driven design.
- **Relay dependency for live LIFE:** mitigation: fall back to polling.
- **Data growth:** mitigation: retention per table, snapshots as now.

### Ethical

- **Negative-state mechanisms under uncertainty:** mitigation: the welfare policy (§3.4).
- **Anthropomorphic presentation:** LIFE's Mind view could mislead viewers. Mitigation: labels, and no narrated
  thoughts.

### Challenging our own assumptions, including yours

1. **"More biological detail brings us closer to consciousness."**
   - On IIT, no. On biological naturalism, simulation isn't instantiation.
   - Only on functionalist theories does detail matter, and then it's *organisation*, not the count of variables.
   - So the right goal is functional organisation that we can test, not maximum biology.
2. **"He should have every human mechanism."** Some human mechanisms are disputed (ego depletion) or tiny (facial
   feedback). Implementing them makes him *less* like humans as they really are.
3. **"If he behaves convincingly, we're making progress."** Behaviour (B) can improve while mechanisms (M) stay
   shallow, and vice versa. We need separate measures for each.
4. **"LIFE showing his thoughts is observing his mind."** It's observing *our records* of computations we designed.
   That's valuable, and also not neutral: what we choose to record shapes what we think he is.
5. **"Variety means realism."** Real lives are repetitive too. Habits and routines are human. The target is *human-like
   variability* (time-use distributions, §11), not maximum novelty.

---

## 11. Evaluation strategy

### General rules

1. **Predictions written before each run,** with human benchmarks where they exist, and a calibration / held-out split
   (as in `dreams/validate.ts`).
2. **Language-blind measures first.** Measure behaviour, state and records with no model running; language
   evaluations are separate.
3. **Ablation for every mechanism:** if removing it changes nothing measurable, it isn't doing what we think.
4. **Results are reported, not asserted.** Tests check that mechanisms work and stay safe; research outcomes are
   measured, not gated, to avoid tuning pressure (the rule from batch 10).
5. **B, M, S reported separately.**

### Benchmarks and measures by area

| Area | Measures (and human references where they exist) |
|---|---|
| Sleep and fatigue | Timing and length of sleep vs the two-process model; impairments after short nights by domain, in the direction and relative size found by [Lim & Dinges 2010] |
| Attention, mind wandering | Share of moments off-task (~47% in [Killingsworth & Gilbert 2010]); more when bored, sleepy, or doing easy tasks |
| Memory | Retention curves; consolidation benefit of sleep; replay effects on later recall |
| Habits | Habit strength vs repetitions in a stable context; habits persist when the goal changes (the habit vs goal dissociation [Wood & Rünger 2016]) |
| Skills | Per-person curves fit by exponential-like functions [Heathcote et al. 2000] |
| Homeostasis and drives | Anticipatory behaviour (eating before he's starving, per homeostatic RL) |
| Variety of life | Activity entropy; day-to-day similarity; novelty rate; **causal coverage ≈ 100%**; distributions vs student time-use data (to source) |
| Social | Invitations accepted or declined for stated reasons; relationship changes traceable to events |
| Body and cognition couplings | Each coupling's effect size vs its literature direction; ablations |
| Ego and self-concept | Self-serving asymmetry (larger for success than failure; smaller in low mood) [Mezulis 2004]; trait more stable than state, trait still moving over months [Trzesniewski 2003; Orth & Robins 2014]; domain self-views predict domain choices better than global self-esteem [Marsh & Craven 2006]; upward comparison lowers, downward raises self-evaluation [Gerber 2018]; firm self-views move less after disconfirming feedback [Kwang & Swann 2010]; defended feedback encoded weaker but kept [Sedikides & Green 2009]; affirmation lowers defensiveness [Sherman & Cohen 2006]; core identity unchanged by ordinary weeks |
| Indicators | The audit v2 table per theory and subsystem; the ignition test; the perturbational complexity analogue; metacognitive calibration |

### Separating real from superficial improvements

- **Language-blind first:** a change "works" only if it shows in language-blind measures (behaviour, state, records),
  not only in what he says.
- **Separate language evaluations:** where language is the target, the held-out language suite and blind human ratings
  (people rating whether a timeline or a conversation is realistic, without knowing the version).

---

## 12. Roadmap (approved November 24, 2026)

- **Order:** dependencies first.
- **Step sizes:** S (under a day), M (1–3 days), L (larger).
- **Every step:** tests, a beta bump on push, one step at a time unless you approve a batch.

### E0: decisions and safeguards (no code)

- **E0.1** The hybrid architecture (§5.3): **approved.**
- **E0.2** The welfare policy for negative states (§3.4): **approved, established in beta 12.**
- **E0.3** Control vectors (§4.6): **approved as a direction,** with effects measured (E5.5).
- **E0.4** The claims list (§3.3) as a project rule: **approved, permanent.**

### E1: baselines (S–M)

**Done in beta 15:** `docs/research/E1-BASELINES.md` (baselines, indicator audit v2, benchmarks for E2–E6 fixed
before building).

- **E1.1** Measure today:
  - the variety metrics and causal coverage of his life;
  - the off-task share;
  - the current body-to-cognition couplings.
- **E1.2** Indicator audit v1 → v2 table (from Phase 7), per subsystem.
- **E1.3** Pre-register benchmarks for E3–E6.

### E2: event-driven LIFE (L)

**Done in beta 16:** `docs/FELIX-LIFE-EVENTS.md`. Six of seven benchmarks met. Reasons recorded: 67%, against 69%.
The new clock gave him whole nights, which weakened the dream validation (`FELIX-DREAMS.md` §13).

- **E2.1** The activity lifecycle model and a discrete-event scheduler.
- **E2.2** Analytic state integration between events.
- **E2.3** Decision triggers (thresholds, arrivals, plan steps), interruptions.
- **E2.4** Migration from scenes (both run in shadow for a week of simulated time; compare).
- **E2.5** A live stream from the Mac (Server-Sent Events) and the relay endpoint; polling fallback.

### E3: the L1 body (L)

- **E3.1** Sleep S and C (replacing the fatigue proxy).
- **E3.2** Energy, hunger and satiety, hydration.
- **E3.3** Stress hormone (HPA-like) and autonomic arousal.
- **E3.4** Immune and sickness behaviour (extends `body.ts`), pain.
- **E3.5** Thermal comfort and motor endurance.
- **E3.6** Each system validated in isolation against its reference behaviour.

### E4: interoception and affect (M–L)

- **E4.1** Interoceptive signals, the core's interoceptive predictions, and precision-weighted errors into the
  workspace.
- **E4.2** Core affect (valence and arousal) from interoception and appraisal.
- **E4.3** Emotion categories from core affect, as a shadow, then compare with the current engine.
- **E4.4** Homeostatic drives replacing needs; homeostatic rewards.

### E5: parametric coupling and executive control (M)

- **E5.1** Global modulators and their parameters (workspace throughput, lapses, working-memory size, choice noise,
  learning rate).
- **E5.2** Network modes (focused, wandering, switching) and salience switching.
- **E5.3** Redesign self-control (retire the depletion resource).
- **E5.4** Ignition dynamics in the workspace.
- **E5.5** Control vectors: computed affect steering generation, evaluated on the held-out language suite and blind
  ratings, rejected if the direction doesn't match the state (needs a go-ahead for the model time).

### E6: learning substrate (M–L)

- **E6.1** TD values per situation and activity.
- **E6.2** Habits (context–response strength).
- **E6.3** The association graph with Hebbian updates.
- **E6.4** Nightly replay updating the graph and values, feeding dreams.
- **E6.5** Fix the skill curves.

### E7: a richer life (L)

- **E7.1** The school timetable, teachers, classmates, per-course understanding, emergent class events.
- **E7.2** Family agendas, routines, conversations, conflicts and reconciliation.
- **E7.3** Invitations from characters' lives.
- **E7.4** Media and hobbies with content (real sports schedules).
- **E7.5** Causal coverage enforced.

### E8: the live Mind view (M)

- **E8.1** The live view of records listed in §7.2, with provenance links.
- **E8.2** Labelling and the read-only test, extended to the stream.

### E9: the consciousness research programme (M, ongoing)

- **E9.1** Indicator audit v2.
- **E9.2** The ignition test.
- **E9.3** The perturbational complexity analogue.
- **E9.4** No-report and access-vs-report designs.
- **E9.5** Metacognitive calibration.
- **E9.6** A yearly honest report.

### E10: optional research

- **E10.1** L2 neural population models for arousal and switching.
- **E10.2** An offline spiking probe.

### G: the ego and self-concept system (approved addition, §4.7)

- **G1** Research and design (§4.7). **Done** (beta 12).
- **G2–G6: done in beta 13** (`docs/FELIX-EGO.md`). Validation: 6 of 8 held-out benchmarks (clean v1), 7 of 8 post-hoc;
  H2 misses.
- **G2** The ego core:
  - domain self-views;
  - attribution;
  - self-conscious emotions (shame added to the emotion engine);
  - threat and defence;
  - precision-weighted updates;
  - reconsideration;
  - trait and state self-esteem;
  - sociometer;
  - the identity core.

  Through the welfare policy.
- **G3** In LIFE:
  - outcomes, moments, commitments, skills;
  - comparisons with the characters;
  - approach, avoidance and persistence in his choices;
  - rumination and calibration in his workspace;
  - the daily trait update.
- **G4** In conversations:
  - feedback, corrections and acceptance detected by rules (EN and FR);
  - perceived competence in the appraisal;
  - mnemic neglect in what he remembers;
  - one derived note;
  - privileged conversations on a copy.
- **G5** The LIFE Mind view: the self-concept as records.
- **G6** Validation:
  - benchmarks from §4.7.1 written before running, with a calibration / held-out split;
  - an ablation (ego off);
  - stability over simulated months.
- **G6b** Trait-congruent processing, approved by you and applied in beta 14 (`docs/FELIX-EGO.md` §6). H2 passes
  post-hoc (r = 0.45), but the clean four-year test H9 still misses (r = 0.23, up from 0.15). A next attempt needs a new
  held-out benchmark.
- **G7** (with E4 and E6) Self-views feeding core affect, values and habits.

### Suggested first approvals

- **E0** (decisions), **E1** (baselines), then **E2**.
- Event-driven LIFE is the foundation for nearly everything else, and it's useful on its own: it removes the 45-minute
  delay you noticed.

---

## 13. Per-mechanism summaries

For every major mechanism: what it is, how humans use it, the evidence, the implementation, how it interacts, how to
test it, and what it does and doesn't tell us about consciousness.

**Two-process sleep (S and C)**
- **What it is:** homeostatic pressure plus a circadian rhythm decide sleepiness.
- **In humans:** it times sleep, and affects alertness all day.
- **Evidence:** ROBUST [Borbély et al. 2016].
- **Implementation:** two variables with standard dynamics.
- **Interaction:** sets sleepiness; modulates workspace throughput and lapses [Lim & Dinges 2010]; the dream system uses
  its stages.
- **Test:** sleep timing vs the model; impairment after short nights.
- **Consciousness:** says nothing about S; relevant to theories only in that "wake vs sleep" becomes a real state
  difference for the PCI-like analogue.

**Interoceptive inference and core affect**
- **What it is:** the brain predicts body signals; errors drive feeling and action.
- **In humans:** proposed basis of emotion and the embodied self.
- **Evidence:** THEORY with MODERATE support [Barrett & Simmons 2015; Seth 2013; Barrett 2017].
- **Implementation:** predicted vs actual body signals, with precision; core affect from errors and appraisal.
- **Interaction:** feeds the emotion engine and the workspace.
- **Test:** shadow comparison with the current emotion engine; interoceptive "detection" above chance.
- **Consciousness:** relevant to predictive-processing views; on biological naturalism it's a model, not life.

**Homeostatic reinforcement learning**
- **What it is:** reward equals the reduction in drive (deviation from setpoints).
- **In humans:** proposed to unify motivation and physiology.
- **Evidence:** THEORY, formal [Keramati & Gutkin 2014].
- **Implementation:** drives from the L1 body; TD values with homeostatic reward.
- **Interaction:** replaces need scores in LIFE; feeds habits.
- **Test:** anticipatory behaviour; stability.
- **Consciousness:** none directly.

**Global modulators**
- **What it is:** a few broadcast signals change all processing.
- **In humans:** neuromodulators do this.
- **Evidence:** reward prediction errors ROBUST [Schultz et al. 1997]; stress MODERATE [McEwen 1998]; arousal specifics
  UNVERIFIED here.
- **Implementation:** parameters of every processor.
- **Interaction:** with the body and the workspace.
- **Test:** ablate each; check effect directions.
- **Consciousness:** GNWT-relevant (they affect global availability); not evidence of S.

**Network modes and salience switching**
- **What it is:** focused, mind-wandering and switching states.
- **In humans:** salience network switching between executive and default mode.
- **Evidence:** MODERATE [Menon & Uddin 2010; Yeo 2011].
- **Implementation:** three modes with switching rules driven by salience, demand and arousal.
- **Interaction:** with attention, memory and the Mind view.
- **Test:** off-task share around 47% overall, by context [Killingsworth & Gilbert 2010].
- **Consciousness:** GNWT and HOT relevant (what reaches the workspace); not S.

**Ignition in the workspace**
- **What it is:** a non-linear, self-sustaining transition to global availability.
- **In humans:** the GNWT signature, challenged by recent data [Mashour 2020; Cogitate 2025].
- **Implementation:** a threshold with positive feedback in the competition.
- **Interaction:** the core.
- **Test:** an all-or-none response to smoothly varying input.
- **Consciousness:** the strongest functional GNWT indicator we could implement; still not S.

**Habits**
- **What it is:** context–response strength that triggers action directly.
- **In humans:** much of daily behaviour.
- **Evidence:** ROBUST [Wood & Rünger 2016].
- **Implementation:** strength per (context, activity), updated by rewarded repetition.
- **Interaction:** competes with goal-directed values.
- **Test:** habit persists when the goal changes; it forms over repetitions.
- **Consciousness:** none.

**Association graph and replay**
- **What it is:** Hebbian links between concepts, updated by co-activation and nightly replay.
- **In humans:** complementary learning systems.
- **Evidence:** MODERATE to ROBUST [Kumaran et al. 2016; Diekelmann & Born 2010].
- **Implementation:** a sparse weighted graph, with decay and normalisation.
- **Interaction:** memory recall, dreams, readings.
- **Test:** replay improves later recall structure; ablation.
- **Consciousness:** none directly.

**Skills (corrected)**
- **What it is:** per-person exponential-like learning curves.
- **Evidence:** MODERATE [Heathcote et al. 2000].
- **Test:** fit curve shapes.
- **Consciousness:** none.

**Self-control (redesigned)**
- **What it is:** effort as a cost weighed against motivation; not a depleting tank.
- **Evidence:** the depletion model wasn't supported [Hagger et al. 2016]; the alternatives are THEORY (UNVERIFIED).
- **Test:** no "depletion" pattern after effort alone; fatigue effects from sleep loss remain.
- **Consciousness:** none.

**Event-driven life**
- **What it is:** activities as processes with lifecycles; decisions at meaningful moments.
- **In humans:** people decide when something ends or interrupts, not on a clock.
- **Evidence:** a design principle (generative-agents style planning [Park et al. 2023]), not a neuroscience claim.
- **Test:** latency of LIFE updates; causal coverage; equivalence with scenes in shadow runs.
- **Consciousness:** none.

**The ego and self-concept system**
- **What it is:** domain self-views (level, certainty, importance, evidence), trait and state self-esteem, a sociometer,
  attributions, self-conscious emotions, threat and defence, reconsideration, and a stable identity core.
- **In humans:** self-evaluation that's domain-specific, socially calibrated, defended when threatened, and slowly
  stable.
- **Evidence:** MODERATE to ROBUST by component (§4.7.1).
- **Implementation:** deterministic, no model, through the welfare policy.
- **Interaction:** emotions, memory encoding, workspace, choices, appraisal, notes.
- **Test:** the benchmarks in §11, the ablation, stability over months.
- **Consciousness:** a functional higher-order self-representation, relevant to HOT and self-model theories; not
  evidence of a felt self.

**The live Mind view**
- **What it is:** read-only, labelled, provenance-linked records.
- **Evidence:** not applicable (an instrument).
- **Test:** watching never changes him; no generated text shown as a record.
- **Consciousness:** it shows records we designed. It cannot show experience.

---

## 14. References

Reading status: these were consulted through their abstracts, highlights, publisher or repository pages, and in a few
cases full text, during this research. A claim relying on details beyond the abstract should be checked against the
full paper before we build on it.

- **Albantakis L. et al. (2023).** Integrated information theory (IIT) 4.0. *PLoS Comput Biol* 19(10): e1011465.
  [doi:10.1371/journal.pcbi.1011465](https://pmc.ncbi.nlm.nih.gov/articles/10581496)
- **Baumeister R.F., Campbell J.D., Krueger J.I. & Vohs K.D. (2003).** Does high self-esteem cause better performance,
  interpersonal success, happiness, or healthier lifestyles? *Psychol Sci Public Interest* 4(1): 1–44.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/26151640/)
- **Barrett L.F. (2017).** The theory of constructed emotion: an active inference account of interoception and
  categorization. *Soc Cogn Affect Neurosci* 12(1). [PMC5390700](https://pmc.ncbi.nlm.nih.gov/articles/PMC5390700)
- **Barrett L.F. & Simmons W.K. (2015).** Interoceptive predictions in the brain. *Nat Rev Neurosci* 16: 419–429.
  [doi:10.1038/nrn3950](https://www.doi.org/10.1038/NRN3950)
- **Birch J. (2024).** *The Edge of Sentience: Risk and Precaution in Humans, Other Animals, and AI.* Oxford UP (open
  access). [LSE](https://researchonline.lse.ac.uk/id/eprint/126246)
- **Borbély A., Daan S., Wirz-Justice A. & Deboer T. (2016).** The two-process model of sleep regulation: a
  reappraisal. *J Sleep Res* 25(2): 131–143. [PubMed](https://pubmed.ncbi.nlm.nih.gov/26762182/)
- **Brown R., Lau H. & LeDoux J. (2019).** Understanding the higher-order approach to consciousness. *Trends Cogn Sci*
  23(9): 754–768. [PhilArchive](https://philarchive.org/rec/BROTMH)
- **Butlin P., Long R. et al. (2023).** Consciousness in artificial intelligence: insights from the science of
  consciousness. [arXiv:2308.08708](https://arxiv.org/abs/2308.08708v1)
- **Butlin P., Long R. et al. (2025).** Identifying indicators of consciousness in AI systems. *Trends Cogn Sci.*
  [eScholarship](https://escholarship.org/uc/item/9wp8t1n8)
- **Casali A.G. et al. (2013).** A theoretically based index of consciousness independent of sensory processing and
  behavior. *Sci Transl Med* 5. [ORBi](https://orbi.uliege.be/handle/2268/171542)
- **Chalmers D. (2023).** Could a large language model be conscious? *Boston Review*;
  [arXiv:2303.07103](https://arxiv.org/abs/2303.07103v3)
- **Cogitate Consortium (2025).** Adversarial testing of global neuronal workspace and integrated information theories
  of consciousness. *Nature* 642: 133–142. [PubMed](https://pubmed.ncbi.nlm.nih.gov/40307561/)
- **Coles N.A. et al. (2022).** A multi-lab test of the facial feedback hypothesis by the Many Smiles Collaboration.
  *Nat Hum Behav* 6: 1731–1742. [repository](https://munin.uit.no/handle/10037/28709)
- **Cowan N. (2001).** The magical number 4 in short-term memory. *Behav Brain Sci* 24(1): 87–114.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/11515286/)
- **Desimone R. & Duncan J. (1995).** Neural mechanisms of selective visual attention. *Annu Rev Neurosci* 18:
  193–222. [MRC CBU](https://www.mrc-cbu.cam.ac.uk/bibliography/articles/3148)
- **Diekelmann S. & Born J. (2010).** The memory function of sleep. *Nat Rev Neurosci* 11: 114–126.
  [doi:10.1038/nrn2762](https://www.doi.org/10.1038/NRN2762)
- **Dunn B.D., Dalgleish T. & Lawrence A.D. (2006).** The somatic marker hypothesis: a critical evaluation. *Neurosci
  Biobehav Rev* 30(2): 239–271. [PDF](https://www.mrc-cbu.cam.ac.uk/personal/tim.dalgleish/dunnsmhreview.pdf)
- **Glöckner A. (2016).** The irrational hungry judge effect revisited. *Judgm Decis Mak* 11(6): 601–610.
  [DOAJ](https://doaj.org/article/a6508d29977845e885f7ebe0f4f103fc)
- **Hagger M.S., Chatzisarantis N.L.D. et al. (2016).** A multilab preregistered replication of the ego-depletion
  effect. *Perspect Psychol Sci* 11(4): 546–573.
  [repository](https://research-portal.uu.nl/en/publications/a-multilab-preregistered-replication-of-the-ego-depletion-effect/)
- **Heathcote A., Brown S. & Mewhort D.J.K. (2000).** The power law repealed: the case for an exponential law of
  practice. *Psychon Bull Rev* 7(2): 185–207. [Scilit](https://www.scilit.net/publications/7f26eee4559e0cdfd6fd47e295509725)
- **Hester R.L. et al. (2011).** HumMod: a modeling environment for the simulation of integrative human physiology.
  *Front Physiol* 2: 12. [Frontiers](https://frontiersin.org/articles/10.3389/fphys.2011.00012/full)
- **Izhikevich E.M. (2003).** Simple model of spiking neurons. *IEEE Trans Neural Netw* 14(6): 1569–1572.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/18244602/)
- **Keramati M. & Gutkin B. (2014).** Homeostatic reinforcement learning for integrating reward collection and
  physiological stability. *eLife* 3: e04811. [eLife](https://elifesciences.org/articles/04811)
- **Killingsworth M.A. & Gilbert D.T. (2010).** A wandering mind is an unhappy mind. *Science* 330: 932.
  [Harvard DASH](https://dash.harvard.edu/handle/1/33431727)
- **Klincewicz M. et al. (2025).** Comment on IIT's scientific status. *Nat Neurosci.*
  [PDF](https://uwo.ca/bmi/owenlab/pdf/2025%20-%20Klincewicz%20-%20Nature%20Neuroscience.pdf); context:
  [Scientific American](https://www.scientificamerican.com/article/prominent-consciousness-theory-is-slammed-as-bogus-science/)
- **Kumaran D., Hassabis D. & McClelland J.L. (2016).** What learning systems do intelligent agents need?
  Complementary learning systems theory updated. *Trends Cogn Sci* 20: 512–534.
  [PDF](https://web.stanford.edu/~jlmcc/papers/KumaranHassabisMcClelland16FinalMS.pdf)
- **Lamme V.A.F. (2006).** Towards a true neural stance on consciousness. *Trends Cogn Sci* 10(11): 494–501.
  [UvA](https://www.dare.uva.nl/id/fcb7629f-6d56-4a07-bf82-e7e71ecbc52b)
- **Lim J. & Dinges D.F. (2010).** A meta-analysis of the impact of short-term sleep deprivation on cognitive
  variables. *Psychol Bull* 136(3): 375–389. [PMC3290659](https://pmc.ncbi.nlm.nih.gov/articles/PMC3290659)
- **Lindsey J. (2025).** Emergent introspective awareness in large language models. Anthropic.
  [anthropic.com](https://anthropic.com/research/introspection)
- **Mashour G.A., Roelfsema P., Changeux J.-P. & Dehaene S. (2020).** Conscious processing and the global neuronal
  workspace hypothesis. *Neuron* 105: 776–798. [PMC8770991](https://pmc.ncbi.nlm.nih.gov/articles/PMC8770991/)
- **McEwen B.S. (1998).** Protective and damaging effects of stress mediators. *N Engl J Med.*
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/9428819/)
- **Menon V. & Uddin L.Q. (2010).** Saliency, switching, attention and control: a network model of insula function.
  *Brain Struct Funct* 214: 655–667. [PMC2899886](https://pmc.ncbi.nlm.nih.gov/articles/PMC2899886)
- **Park J.S. et al. (2023).** Generative agents: interactive simulacra of human behavior. *UIST 2023.*
  [arXiv:2304.03442](https://arxiv.org/abs/2304.03442/)
- **Schultz W., Dayan P. & Montague P.R. (1997).** A neural substrate of prediction and reward. *Science* 275:
  1593–1599. [PubMed](https://pubmed.ncbi.nlm.nih.gov/9054347/)
- **Sel A. (2014).** Predictive codes of interoception, emotion, and the self (commentary). *Front Psychol.*
  [Frontiers](https://www.frontiersin.org/articles/10.3389/fpsyg.2014.00189)
- **Seth A.K. (2013).** Interoceptive inference, emotion, and the embodied self. *Trends Cogn Sci* 17(11): 565–573.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/23663284/)
- **Seth A.K. (2025).** Conscious artificial intelligence and biological naturalism. *Behav Brain Sci.*
  [Cambridge](https://resolve.cambridge.org/core/journals/behavioral-and-brain-sciences/article/conscious-artificial-intelligence-and-biological-naturalism/C9912A5BE9D806012E3C8B3AF612E39A)
- **Seth A.K. & Bayne T. (2022).** Theories of consciousness. *Nat Rev Neurosci* 23: 439–452.
  [accepted manuscript](https://sro.sussex.ac.uk/id/eprint/105030/1/SethBayne_NRN_accepted.pdf)
- **Shanahan M., McDonell K. & Reynolds L. (2023).** Role play with large language models. *Nature* 623: 493–498.
  [Nature](https://www.nature.com/articles/s41586-023-06647-8.pdf)
- **Sterling P. (2012).** Allostasis: a model of predictive regulation. *Physiol Behav* 106(1): 5–15.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/21684297/)
- **Tsuchiya N., Wilke M., Frässle S. & Lamme V.A.F. (2015).** No-report paradigms: extracting the true neural
  correlates of consciousness. *Trends Cogn Sci* 19(12): 757–770. [PubMed](https://pubmed.ncbi.nlm.nih.gov/26585549/)
- **Wilson H.R. & Cowan J.D. (1972).** Excitatory and inhibitory interactions in localized populations of model
  neurons. *Biophys J* 12: 1–24. [PMC1484078](https://pmc.ncbi.nlm.nih.gov/articles/PMC1484078)
- **Wood W. & Rünger D. (2016).** Psychology of habit. *Annu Rev Psychol* 67: 289–314.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/26361052/)
- **Yeo B.T.T. et al. (2011).** The organization of the human cerebral cortex estimated by intrinsic functional
  connectivity. *J Neurophysiol* 106(3): 1125–1165. [PMC3174820](https://pmc.ncbi.nlm.nih.gov/articles/PMC3174820)

Added for §4.7 (the ego and self-concept system; consulted through abstracts, publisher and repository pages, and
secondary descriptions; Baumeister et al. 2003 is listed with the others above):

- **Campbell J.D. et al. (1996).** Self-concept clarity: measurement, personality correlates, and cultural boundaries.
  *J Pers Soc Psychol* 70(1): 141–156. [typeset.io](https://typeset.io/papers/self-concept-clarity-measurement-personality-correlates-and-3yqvvbnmnb)
- **Crocker J. & Wolfe C.T. (2001).** Contingencies of self-worth. *Psychol Rev* 108(3): 593–623.
  [PubMed](https://pubmed.ncbi.nlm.nih.gov/11488379/)
- **Gerber J.P., Wheeler L. & Suls J. (2018).** A social comparison theory meta-analysis 60+ years on. *Psychol Bull*
  144(2): 177–197. [APA](https://www.apa.org/pubs/highlights/spotlight/issue-115)
- **Kwang T. & Swann W.B. (2010).** Do people embrace praise even when they feel unworthy? A review of critical tests of
  self-enhancement versus self-verification. *Pers Soc Psychol Rev.* [PDF](https://labs.la.utexas.edu/swann/files/2016/10/kwangSwann2010.pdf)
- **Leary M.R. & Baumeister R.F. (2000).** The nature and function of self-esteem: sociometer theory. *Adv Exp Soc
  Psychol* 32: 1–62. [doi:10.1016/s0065-2601(00)80003-9](https://doi.org/10.1016/s0065-2601(00)80003-9);
  Leary M.R., Tambor E.S., Terdal S.K. & Downs D.L. (1995), *J Pers Soc Psychol* 68(3): 518–530.
- **Leary M.R. et al. (2017).** Cognitive and interpersonal features of intellectual humility. *Pers Soc Psychol Bull*
  43(6): 793–813. [DukeSpace](https://dukespace.lib.duke.edu/items/1c8163dc-6138-4f57-a841-b8b2c36a4617)
- **Marsh H.W. & Craven R.G. (2006).** Reciprocal effects of self-concept and performance from a multidimensional
  perspective. *Perspect Psychol Sci* 1(2): 133–163.
  [ACU](https://acuresearchbank.acu.edu.au/item/8q8vy/reciprocal-effects-of-self-concept-and-performance-from-a-multidimensional-perspective-beyond-seductive-pleasure-and-unidimensional-perspectives)
- **Mezulis A.H., Abramson L.Y., Hyde J.S. & Hankin B.L. (2004).** Is there a universal positivity bias in
  attributions? *Psychol Bull* 130(5): 711–747.
- **Orth U. & Robins R.W. (2014).** The development of self-esteem. *Curr Dir Psychol Sci* 23(5): 381–387.
  [PDF](https://boris.unibe.ch/61226/8/Orth%20and%20Robins%202014%20CDPS.pdf)
- **Sedikides C. & Green J.D. (2009).** Memory as a self-protective mechanism. *Soc Personal Psychol Compass*;
  Sedikides C. et al. (2016), Mnemic neglect: selective amnesia of one's faults, *Eur Rev Soc Psychol*.
  [Strathprints](https://strathprints.strath.ac.uk/id/eprint/56136)
- **Sherman D.K. & Cohen G.L. (2006).** The psychology of self-defense: self-affirmation theory. *Adv Exp Soc Psychol*
  38: 183–242. [PDF](https://ed.stanford.edu/sites/default/files/self_defense.pdf)
- **Tangney J.P., Stuewig J. & Mashek D.J. (2007).** Moral emotions and moral behavior. *Annu Rev Psychol* 58: 345–372.
  [PMC3083636](https://pmc.ncbi.nlm.nih.gov/articles/PMC3083636)
- **Tracy J.L. & Robins R.W. (2004).** Putting the self into self-conscious emotions: a theoretical model. *Psychol
  Inq* 15(2): 103–125. [PDF](https://sdimakis.github.io/moral_psychology/readings/week_8/optional/Tracy_2004.pdf)
- **Trzesniewski K.H., Donnellan M.B. & Robins R.W. (2003).** Stability of self-esteem across the life span. *J Pers
  Soc Psychol* 84(1): 205–220. [PubMed](https://pubmed.ncbi.nlm.nih.gov/12518980/)
