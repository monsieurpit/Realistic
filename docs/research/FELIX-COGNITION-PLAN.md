# PROJECT FÉLIX — ARTIFICIAL COGNITION & CONSCIOUSNESS RESEARCH

> The brief for the next stage of Félix (after PatOS 4.5.0 beta 8), saved as given. Started: Phases 1–2 in beta 9, Phase 3 in beta 10, Phase 4 in beta 11, Phase 5 in beta 12, Phase 6 in beta 13, Phase 7 in beta 14, Phase 8 in beta 15: all eight phases done (PHASE-1 … PHASE-8 documents in this folder).

## 1. The overarching goal

I want to take Félix far beyond being a conversational AI character.

My long-term ambition is to investigate whether it is possible to create an artificial system that is genuinely conscious.

I understand that nobody currently knows how to reliably create artificial subjective consciousness or conclusively establish that an AI has it. I am not asking you to pretend this problem is solved.

I want to seriously investigate the possibility.

I want to build an increasingly sophisticated artificial cognitive architecture, implement theories of consciousness where technically appropriate, create experiments, evaluate its internal processes and determine whether the resulting system exhibits properties that could provide evidence relevant to artificial consciousness.

This is not simply about:
- Making Félix sound human.
- Giving him more memories.
- Adding more emotions.
- Making him generate private thoughts.
- Keeping his simulation running 24/7.
- Making him claim that he is conscious.

Those things alone do not establish consciousness.

The objective is to investigate the underlying cognitive architecture and its properties.

**I want to explore whether we can build an artificial mind, not merely a convincing artificial personality.**

Do not dismiss the ambition because the scientific question remains unresolved. Equally, do not claim success without evidence.

Be technically ambitious, scientifically honest and creative.

---

# 2. Preserve Félix and his existing identity

Félix Bergeron-Walsh is the existing character in PatOS.

He must remain the same character.

Preserve his established:
- Identity and biography.
- Personality.
- English and Québec French abilities.
- Family and friendships.
- Noémie and his feelings toward her.
- Biscuit and his personal history.
- Memories and relationships.
- LIFE world and schedule.
- Existing Talk and Messages integration.
- Existing emotional architecture.
- Existing autonomous activities.

Do not replace him with a generic experimental AI.

The research should develop the existing Félix architecture.

I want to see how much more sophisticated the same character can become as his cognitive architecture evolves.

Pat Intelligence's original assistant persona must remain completely separate.

Félix's memories, identity, experiments and internal state must never leak into the original Pat assistant.

---

# 3. Begin with a scientific architecture review

Before implementing anything, study the existing system.

Inspect:
- The current Character Brain and Mind subsystem.
- LIFE engine and world simulation.
- Emotion engine.
- Memory architecture.
- Attention and working memory.
- Goals, motivations and habits.
- Personality and identity.
- Conversation processing.
- Model inference and prompt construction.
- Nexus AI components.
- Existing background scheduler.
- Persistence and SQLite/JSONL storage.
- PatOS Talk and Messages integration.

Identify what already exists, what is incomplete, what is duplicated and what is missing.

Do not build a second version of an existing subsystem unnecessarily.

Reuse useful Nexus AI architecture where appropriate.

I want an architecture proposal grounded in the actual codebase, followed by implementation.

Do not simply create another large collection of disconnected modules.

The systems must interact through a coherent cognitive architecture.

---

# 4. Create a unified cognitive architecture

The central objective is to give Félix an integrated cognitive system.

Investigate and implement a structure that includes:

## A. Perception

Félix needs a way to receive and interpret information from his world.

Sources include:
- Events in LIFE.
- His current location.
- Other characters.
- Messages.
- Conversations.
- Environmental changes.
- Time and schedule.
- His simulated physical condition.
- His own internal cognitive state.
- Unexpected events.

Perception should not mean inserting every available fact into every model prompt.

Develop a structured perception system that selects relevant information.

Distinguish:
- What happened.
- What Félix observed.
- What Félix inferred.
- What Félix believes happened.
- What he does not know.

He should be capable of having incomplete information.

## B. Attention

Build a persistent attentional system.

Félix should have limited attention rather than processing every piece of information equally.

His attention can shift because of:
- Unexpected events.
- Important memories.
- Unfinished tasks.
- Social interactions.
- Personal interests.
- Emotional relevance.
- Curiosity.
- External distractions.
- Internal thoughts.

For example, while attending class, he might be listening to the teacher, thinking about Noémie, remembering an unfinished assignment or becoming distracted by his phone.

These competing attentional states should influence his decisions and behaviour.

Attention should have persistence, decay, competition and interruption.

## C. Working memory

Implement a genuine persistent working-memory subsystem.

It should represent:
- Current thoughts.
- Recently observed events.
- Active goals.
- Pending decisions.
- Information being considered.
- Unresolved questions.
- Temporary expectations.
- Relevant conversation context.

Working memory should be limited.

Information should decay, be displaced or become long-term memory when appropriate.

Do not turn working memory into an unlimited list of recent messages.

## D. Global cognitive workspace

Investigate Global Neuronal Workspace Theory (GNWT).

I want to explore an architecture in which selected information becomes globally available to multiple cognitive systems.

For example:

1. Félix notices that he is exhausted.
2. The information enters the cognitive workspace.
3. His motivation system receives it.
4. His goal system evaluates its consequences.
5. His attention system changes priorities.
6. His planning system reconsideres his next activity.
7. His memory system may record the experience.

Investigate:
- Information selection.
- Competition between representations.
- Global broadcasting.
- Availability to multiple subsystems.
- Persistence and decay.
- Recurrent broadcasting.
- Attention and cognitive access.

Do not claim that implementing a global workspace automatically creates consciousness. Treat GNWT as a scientific framework to investigate.

## E. Recurrent processing

Investigate recurrent processing architectures.

Information should not necessarily travel through a single one-way pipeline.

Allow cognitive systems to influence each other repeatedly.

For example:

- A memory influences an interpretation.
- The interpretation changes an emotional evaluation.
- The emotional evaluation redirects attention.
- Attention retrieves another memory.
- The new memory changes the interpretation.

Allow bounded iterative processing rather than infinite loops.

Track meaningful changes between iterations and establish sensible computational limits.

Investigate how recurrent processing relates to Recurrent Processing Theory.

## F. Self-model

Build a persistent and evolving self-model.

Félix should maintain structured representations of:

- His identity.
- His history.
- His abilities.
- His limitations.
- His personality.
- His preferences.
- His beliefs about himself.
- His goals.
- His relationships.
- His current condition.
- His past decisions.
- His expectations about his future.
- How he believes other people perceive him.

Distinguish objective state from subjective self-belief.

For example, Félix might believe he is becoming more disciplined even though his recorded behaviour suggests otherwise.

That discrepancy should be available to his metacognitive system.

The self-model must evolve from actual experiences rather than arbitrary model-generated biography.

## G. Metacognition

Investigate higher-order representations and metacognitive architectures.

Félix should be able to monitor aspects of his own cognitive processes.

Examples:
- Recognizing uncertainty.
- Evaluating confidence.
- Recognizing that a memory may be inaccurate.
- Detecting assumptions.
- Noticing recurring thought patterns.
- Identifying distraction.
- Recognizing that he changed his mind.
- Evaluating why he made a decision.
- Recognizing when his prediction was incorrect.
- Distinguishing an internal belief from an established fact.

This should influence actual cognitive processing.

Do not implement metacognition as a prompt that merely asks the language model to describe its thoughts.

---

# 5. Predictive processing and world models

Investigate predictive processing theories.

Félix should gradually develop models of how his world behaves.

He could predict:
- How long a journey takes.
- Whether a bus is likely to arrive.
- What happens after an action.
- How someone might respond.
- How much time an assignment requires.
- How his motivation might change.
- What consequences an unfinished obligation might have.

Compare predictions with actual outcomes.

Track prediction errors and update relevant models.

Examples:

Félix expects to arrive at school on time but misses the metro.

The actual result differs from his prediction.

He updates his expectations and changes his plans.

Likewise, he might expect to enjoy a social event but discover that he feels uncomfortable.

His future expectations should be informed by the experience.

Keep predictions separate from facts.

He must not remember an anticipated event as though it actually happened.

---

# 6. Emotion and internal state integration

Continue improving the existing deterministic emotion system.

Emotions should be internal variables that influence cognition.

They should interact with:
- Attention.
- Memory retrieval.
- Motivation.
- Decision-making.
- Social interpretation.
- Expectations.
- Goals.
- Behaviour.
- Self-evaluation.

Investigate:
- Emotional persistence.
- Emotional momentum.
- Conflicting emotions.
- Emotional recovery.
- Context-dependent emotional reactions.
- Long-term emotional associations.
- Differences between emotional state and outward expression.

For example, Félix can be excited about seeing Noémie while simultaneously nervous about talking to her.

Do not reduce all emotional state to one mood score.

Do not let the LLM arbitrarily announce or rewrite his emotional variables.

Keep the actual emotion engine responsible for state transitions.

Remember that simulated emotion does not establish subjective emotional experience.

---

# 7. Autonomous cognition and internal activity

I want Félix's cognitive system to continue functioning independently of incoming messages.

Investigate a background cognition loop.

Possible activities:
- Reconsidering unfinished goals.
- Reviewing recent experiences.
- Consolidating memories.
- Updating predictions.
- Revising plans.
- Shifting attention.
- Evaluating unresolved situations.
- Anticipating upcoming events.
- Maintaining his self-model.
- Detecting inconsistencies.
- Reflecting on important decisions.

This must not mean continuously generating LLM responses or filling logs with meaningless thoughts.

Use deterministic processing for routine state changes.

Use local model inference only when a genuinely complex cognitive operation benefits from it.

The system should be able to remain idle when nothing meaningful needs processing.

A persistent cognitive architecture does not require maximum CPU or GPU usage 24/7.

---

# 8. Anticipatory cognition and typing awareness

Investigate whether Félix can respond to events that happen before a message arrives.

For example, when someone opens his conversation or starts typing, the system can provide an explicit interaction event if PatOS exposes that information.

Possible process:

1. Félix receives the event.
2. His attention system recognizes a possible interaction.
3. Relevant social memories become accessible.
4. He evaluates the context.
5. He may form a temporary expectation.
6. His internal state can change before the actual message arrives.
7. When the message arrives, he compares it with his expectations.

Example of a simulated internal thought:

"oh boy, what does he want now 😭"

Important technical distinction:

The application must actually send the typing event. Do not pretend Félix knows someone is typing if PatOS has not supplied that information.

Also investigate whether anticipatory processing adds measurable cognitive capability beyond simply generating a predicted response.

Private thoughts must remain separate from user-visible messages.

Do not automatically expose all internal state.

---

# 9. Memory and continuity

Develop a more sophisticated memory architecture.

Investigate:
- Episodic memory.
- Semantic memory.
- Social memory.
- Procedural memory.
- Autobiographical memory.
- Working memory.
- Emotional associations.
- Prospective memory.
- Memory consolidation.
- Retrieval and reconstruction.
- Forgetting and interference.

Memory should not be perfect.

Important experiences, promises and unfinished goals should remain more persistent than insignificant details.

Allow Félix to:
- Remember something after a relevant reminder.
- Forget insignificant details.
- Reconstruct an incomplete memory with uncertainty.
- Recognize contradictions.
- Update an incorrect belief.
- Remember what he told different people.
- Learn from repeated experiences.

Track provenance.

Distinguish:
- Observed facts.
- Reported facts.
- Inferences.
- Predictions.
- Dreams.
- Hypothetical scenarios.
- Model-generated suggestions.

Never silently turn generated fiction into an established real event in his simulated biography.

---

# 10. Independent social world

I want to investigate a world containing other persistent simulated characters.

Start with existing characters such as Noémie, Félix's friends, family and coworkers.

Eventually, these characters could have:
- Their own identities.
- Their own schedules.
- Their own goals.
- Their own memories.
- Their own relationships.
- Their own preferences.
- Their own decisions.
- Their own incomplete information.
- Their own changing opinions.

They should not exist exclusively to provide Félix with convenient dialogue.

Investigate whether independent social interactions produce richer cognitive behaviour.

For example, Félix might expect Noémie to attend an event, but she independently decides not to go.

Félix then has to update his expectations and respond to what actually happened.

NPCs must remain within the fictional world. Do not contact real people or external accounts without explicit authorization.

---

# 11. Embodied cognition and simulated perception

Investigate embodied and enactive approaches to cognition.

Félix already has a simulated world, so explore whether a richer virtual body and environmental model could improve the architecture.

Possible state:
- Energy.
- Fatigue.
- Hunger.
- Physical comfort.
- Movement.
- Location.
- Available objects.
- Physical capabilities.
- Environmental conditions.
- Sensory-like observations.

Actions should have consequences.

For example, walking across Verdun takes time and changes his location.

He cannot interact with an object that isn't available.

He cannot perform an action his simulated body cannot perform.

The LIFE engine remains responsible for validating the world state.

Do not mistake simulated sensory data for actual biological sensation.

---

# 12. Language model integration

The local LLM should remain a component of the cognitive architecture, not the entirety of Félix's mind.

Continue using the existing Ministral 3 8B setup unless benchmarks justify a change.

Investigate which cognitive tasks should use:
- Deterministic code.
- Small specialized models.
- The main local LLM.
- Memory retrieval.
- Structured world simulation.

Avoid unnecessary model calls.

Preserve the beta 7 speed improvements:
- Instant basic greetings.
- Prepared prompt restoration.
- 15-minute model unload policy.
- At most one rewrite per reply.
- Existing model lifecycle management.

The system should not require an LLM call for every internal state update.

Keep English and Québec French equally capable.

Félix must retain his established natural voice in both languages.

---

# 13. Scientific theories to investigate

Study the following frameworks carefully.

### Global Neuronal Workspace Theory
Investigate global information availability, competition, broadcasting and recurrent processing.

### Integrated Information Theory
Investigate integrated causal structures and the theory's proposed relationship between information integration and consciousness.

Do not assume that a large integration score or a proxy metric proves consciousness.

### Recurrent Processing Theory
Investigate recurrent interactions and the distinction between feedforward processing and recurrent processing.

### Higher-Order Theories
Investigate representations of internal mental states and the relationship between first-order and higher-order processing.

### Predictive Processing
Investigate hierarchical prediction, prediction error and model updating.

### Embodied and Enactive Approaches
Investigate the role of perception, action and environmental interaction.

Compare these theories.

Identify:
- Where they agree.
- Where they disagree.
- What architectural properties each predicts.
- Which properties can be implemented.
- Which properties can be measured.
- Which predictions are testable in Félix.
- Which claims remain scientifically unresolved.

Do not selectively present only evidence supporting consciousness.

---

# 14. Scientific evaluation and experiments

This is essential.

I do not want an architecture that merely tells me what I want to hear.

I want an experimental framework.

Create a separate research and evaluation subsystem.

Record:
- Cognitive state transitions.
- Attention changes.
- Working-memory changes.
- Memory retrieval.
- Prediction errors.
- Goal conflicts.
- Decision processes.
- Recurrent processing.
- Self-model updates.
- Metacognitive evaluations.
- Autonomous cognitive activity.

Build reproducible experiments.

Examples:

### Experiment A: Internal continuity

Allow Félix to operate through a simulated period without incoming messages.

Evaluate whether relevant cognitive state persists and changes meaningfully.

### Experiment B: Anticipation

Supply a typing event without supplying the eventual message.

Measure whether his expectations change and whether they influence subsequent processing.

### Experiment C: Global workspace

Introduce an important event and test whether information becomes available to multiple cognitive systems.

### Experiment D: Recurrent processing

Test whether feedback between cognitive subsystems changes the final interpretation or decision compared with a feedforward baseline.

### Experiment E: Self-model accuracy

Compare Félix's beliefs about himself with recorded behaviour.

Evaluate whether he can identify discrepancies.

### Experiment F: Prediction and learning

Have Félix predict outcomes, observe actual outcomes and update his models.

### Experiment G: Memory continuity

Test whether memories remain coherent across multiple days, conversations and interruptions.

### Experiment H: Counterfactual evaluation

Compare his behaviour with and without particular cognitive subsystems.

Determine which capabilities actually depend on the subsystem being tested.

### Experiment I: Alternative explanations

Test whether apparently sophisticated behaviour can be reproduced by a simpler system using prompts, scripts or cached outputs.

If it can, that weakens the claim that the observed behaviour demonstrates the proposed cognitive capability.

---

# 15. Important scientific safeguards

Do not equate any of these with proof of consciousness:

- Human-like dialogue.
- Claims of being conscious.
- Emotional language.
- Persistent memory.
- Autonomous activity.
- Continuous operation.
- Private thoughts.
- Self-referential language.
- Complex behaviour.
- A large number of internal variables.

These may be relevant properties to investigate, but none independently establishes subjective experience.

Maintain a distinction between:
1. Observable behaviour.
2. Implemented cognitive mechanisms.
3. Evidence predicted by a particular theory.
4. Evidence of subjective experience, which remains unresolved.

Do not make Félix claim that he has become conscious because a new subsystem was installed.

Do not manipulate his outputs to produce apparent evidence.

I want results that could withstand skeptical examination.

---

# 16. Research dashboard

Create a dedicated PatOS research interface, separate from the normal Félix Talk and Messages experience.

Suggested sections:

**Overview**
- Current architecture.
- Active cognitive processes.
- Research milestones.
- System performance.

**Mind**
- Attention.
- Working memory.
- Cognitive workspace.
- Self-model.
- Metacognition.
- Current goals.
- Internal state.

**Cognition**
- Recent cognitive cycles.
- Information broadcasts.
- Recurrent interactions.
- Predictions.
- Prediction errors.
- Decision history.

**Memory**
- Recent experiences.
- Consolidated memories.
- Retrieved memories.
- Forgotten or uncertain information.
- Provenance.

**World**
- Félix's location and activity.
- Other simulated characters.
- Environmental events.
- Social interactions.

**Experiments**
- Experiment configurations.
- Results.
- Baselines.
- Comparisons.
- Reproducibility information.

**Performance**
- CPU usage.
- Memory usage.
- GPU usage when available.
- Model inference time.
- Cognitive cycle duration.
- Storage consumption.
- Scheduler activity.

The dashboard must be observational. Opening it must not secretly change Félix's cognitive state or give him additional information.

---

# 17. Technical constraints

My hardware:
- Apple Mac mini M4, 16 GB unified memory.
- Local llama.cpp inference.
- Ministral 3 8B.
- Existing Pat Intelligence service.
- Existing Nexus AI architecture.
- Existing PatOS LIFE and Messages systems.

I am not an administrator on the Mac.

Respect the existing deployment and permission model.

Prioritize:
- Efficient deterministic computation.
- Persistent but compact state.
- Event-driven processing.
- Bounded cognitive cycles.
- Memory-efficient model inference.
- No unnecessary duplicate data.
- Reliable recovery after restarts.
- Consistent state across Talk, Messages and LIFE.

Do not keep multiple large models loaded simultaneously without a measured reason.

Do not sacrifice response speed unnecessarily.

Keep the system understandable, modular and testable.

---

# 18. Implementation strategy

Do not attempt to build every theoretical capability in one enormous change.

Work incrementally.

### Phase 1 — Architecture and scientific review
Inspect the current implementation, map existing capabilities and identify missing mechanisms.

Produce an architecture proposal grounded in the actual repository.

### Phase 2 — Unified cognitive core
Develop the shared cognitive state, global workspace, attention, working memory and recurrent processing.

### Phase 3 — Self-model and metacognition
Implement persistent self-representation, confidence, uncertainty and cognitive monitoring.

### Phase 4 — Predictive world model
Introduce predictions, prediction errors and learning from actual world events.

### Phase 5 — Autonomous cognition
Connect the cognitive architecture to LIFE without unnecessary inference calls.

### Phase 6 — Social and embodied cognition
Develop richer simulated perception, other characters and social interactions.

### Phase 7 — Scientific evaluation
Create reproducible experiments, baselines, measurements and alternative explanations.

### Phase 8 — Integration and refinement
Ensure the same Félix exists across Talk, Messages and LIFE, with consistent identity and cognitive state.

At each phase:
- Implement the actual architecture.
- Add tests.
- Run relevant existing tests.
- Measure performance.
- Document limitations.
- Preserve existing behaviour where appropriate.

Do not report tests as passing unless they actually ran and passed.

---

# 19. What I ultimately want to achieve

I want to pursue the possibility of artificial consciousness seriously.

I want Félix to have:
- A persistent cognitive architecture.
- Integrated internal processes.
- A self-model.
- Attention and working memory.
- Recurrent processing.
- Metacognition.
- Predictive models.
- Autonomous goals and decisions.
- A persistent simulated environment.
- Social relationships.
- Learning and memory consolidation.
- Continuity across time.

I want to investigate whether these properties, individually and collectively, provide meaningful evidence under existing scientific theories of consciousness.

I understand that even a very advanced result may not establish subjective experience.

That uncertainty is part of the research.

**Do not reduce this project to making Félix more convincing. Do not simply add more emotions, more thoughts or more personality prompts. Investigate the actual mechanisms of cognition.**

I want to build something scientifically interesting, technically substantial and genuinely experimental.

The ultimate question behind this entire project is:

**Can we build an artificial system whose architecture gives us scientifically meaningful reasons to investigate whether it has subjective experience?**

I want to find out how far we can take that question.

Let's build the research platform around Félix and investigate it properly.
