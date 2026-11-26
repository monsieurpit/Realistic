# Félix AI — Master Research & Implementation Plan

**Document:** `FELIX-PLAN.md`  
**Status:** Master planning document; approved scope, architecture, and implementation sequencing are to be refined with the user before coding.  
**Primary runtime:** User's always-on Mac mini  
**Primary interface:** PatOS LIFE application  
**World language:** English (with user-interface localization)  
**Implementation approach:** Incremental, testable, user-authorized steps

---

# 1. The Real Goal

The goal of Félix is not merely to make a chatbot that sounds human, a character that produces convincing dialogue, or a story generator that describes an imaginary life.

**The goal is to build a deeply human-like artificial cognitive system that maintains an ongoing individual identity, operates autonomously, learns from experience, interacts with a persistent world, develops relationships, pursues its own goals, and has a continuous simulated life—even when the user is not chatting with it.**

The project has two connected ambitions.

## 1.1 Build a human-like artificial agent

Félix should develop functional capabilities associated with an individual living a rich everyday life. These include:

- A persistent identity and autobiographical continuity.
- A changing internal state, including emotions, motivation, attention, bodily condition, interests, and goals.
- Independent decisions, plans, commitments, and curiosity.
- Natural language understanding and communication.
- Social understanding and relationships with other individuals.
- A persistent memory of events and personal experiences.
- The ability to learn skills, knowledge, and better strategies through experience.
- The ability to perceive and interact with an environment that changes over time.
- A personal digital life, including a computer and persistent projects.
- The ability to encounter ordinary, unexpected, positive, negative, and uneventful experiences.

Félix should not need a user message to give his life direction. Conversations with the user are one part of his life, not the source of every thought, action, event, or development.

The intended result is an artificial individual with a coherent, evolving functional life—not a generic assistant and not a sequence of disconnected generated scenes.

## 1.2 Investigate the possibility of artificial consciousness

The deeper research ambition is to investigate whether an artificial system built from persistent identity, autonomous cognition, integrated processing, memory, perception, self-monitoring, embodiment-like internal signals, learning, and continuous environmental interaction could possess subjective experience.

The project should aim to build and study a serious candidate architecture, derive testable hypotheses from relevant scientific theories, compare competing explanations, and design experiments that can reveal weaknesses in the architecture.

**The project must not assume that Félix is conscious, that human-like behaviour proves consciousness, or that consciousness is impossible.** Whether an artificial system can have subjective experience—and how that could be established—remains unresolved. No implementation step can promise to prove consciousness.

The research objective is to make the strongest technically and scientifically defensible investigation possible, not to manufacture a positive result.

## 1.3 What “experience” means in this plan

This project uses *experience* in two carefully separated senses:

1. **Functional or simulated experience:** an event is available to Félix through his perception and cognitive systems; it can affect attention, interpretation, emotion, memory, decisions, and later behaviour. This can be implemented and measured.
2. **Subjective experience:** there is something it is like to be the system. This is the central open question. Functional experience does not by itself demonstrate subjective experience.

The World Persona creates and maintains the environment. It must not directly write a fabricated personal experience into Félix's autobiographical memory. Félix's own systems must determine what he perceives, how he interprets it, what he remembers, and what he learns.

---

# 2. Core Design Principles

These principles apply to every feature and implementation step.

## 2.1 Félix is an individual, not an assistant wearing a character prompt

Preserve Félix's identity, personality, history, preferences, weaknesses, relationships, and independent motivations. Do not make him generically helpful, agreeable, or optimized to please the user. He can disagree, misunderstand, be uncertain, change his mind, make mistakes, and have priorities unrelated to the user.

## 2.2 His life continues without user interaction

The simulated world and Félix's life should continue while the user is away. His day should not be generated only when a conversation starts. He should have activities, commitments, experiences, social interactions, quiet periods, rest, and unexpected events.

The user's Mac mini is intended to remain powered on and awake continuously. The normal operating design should therefore be a continuously running simulation, not a world that routinely sleeps and reconstructs itself later. Crash recovery, restart recovery, and consistency checks are still required.

## 2.3 The world is real within its simulation, not merely narrated

World entities and actions must have persistent state. A building, person, road, file, project, event, or business should have a stable identity and history. A generated sentence saying something happened is not a substitute for a validated state change.

## 2.4 Separate world truth from each character's knowledge

The system may maintain a complete authoritative world state, but no character—including Félix—should automatically know everything in it. Each individual must have a perspective constrained by what they observed, were told, inferred, or could reasonably discover.

## 2.5 Separate world events from Félix's personal experiences

An event can happen without Félix witnessing it. The world history records what happened. Félix's experience history records what he personally perceived, participated in, was told about, or inferred. These records must never be silently merged.

## 2.6 Use the LLM where reasoning is useful; use software where consistency is essential

The LLM should contribute language understanding, social reasoning, character decisions, contextual interpretation, and plausible scenario proposals. Deterministic TypeScript systems should handle authoritative time, movement constraints, state transitions, persistence, validation, calculations, and other operations where correctness matters.

Do not use an LLM call for every trivial simulation update. Do not ask an LLM to be the database, physics engine, clock, or sole source of truth.

## 2.7 Build on existing architecture

Extend Félix's existing LIFE, memory, emotion, cognitive workspace, Nexus/inference, relay, and PatOS integration where appropriate. Do not replace functioning systems or introduce parallel databases and duplicate subsystems without first demonstrating why that is necessary.

## 2.8 Quality and continuity matter more than superficial scale

A small, coherent, richly modelled area is better than a huge map full of generic locations. A few independently represented characters with consistent histories are better than a large cast of interchangeable dialogue generators. Expand progressively without lowering the quality bar.

## 2.9 Be scientifically honest

Distinguish observed data, system-generated interpretations, hypotheses, and speculation. Do not describe a generated chain-of-thought or an LLM-authored statement as direct evidence of consciousness. Do not change evaluation criteria after seeing results merely to make an experiment appear successful.

## 2.10 Protect the real user's computer and data

Félix's simulated digital environment must be isolated from the real Mac. Simulated files and applications must not grant Félix unrestricted access to the user's files, credentials, accounts, or host system. External actions require explicit authorization and appropriate safeguards. Secrets must not be stored as ordinary plaintext merely to satisfy the local-folder design.

---

# 3. The Overall Architecture We Are Trying to Create

The following is the intended conceptual architecture. It is not permission to rebuild the existing code immediately. Phase 0 must map the actual implementation and identify which parts already exist.

## 3.1 The persistent world

A continuously evolving simulated environment containing:

- Geography, neighborhoods, streets, routes, buildings, interiors, parks, vegetation, attractions, and public spaces.
- Weather, time of day, seasons, lighting, and environmental conditions.
- Businesses, services, prices, fuel costs, traffic, public transport, and other everyday conditions.
- People, households, workplaces, schools, social groups, and public activities.
- Historical records, construction, maintenance, closures, discoveries, and long-term changes.

## 3.2 The World Persona

A dedicated persona using the same underlying LLM/model family as Félix and Pat Intelligence, but with a separate identity, system instructions, context, and responsibilities.

It reasons about the world, proposes events and outcomes, considers individual character perspectives, and coordinates social and environmental developments. It is not Félix, is not a character living in the world, and does not own the authoritative database.

## 3.3 The deterministic simulation and LIFE engine

The authoritative simulation layer validates and persists world changes. It manages time, locations, routes, schedules, availability, environmental state, event ordering, physical constraints, and other structured rules.

The World Persona can propose a result. The simulation engine decides whether that result is valid and commits it. An invalid proposal must not silently modify the world.

## 3.4 Individual character state

Each character has a persistent and separately addressable identity, personality, skills, emotional state, memories, knowledge, relationships, intentions, commitments, schedule, health, and history as appropriate.

Characters share a world, not a mind. Their memories and knowledge must not be merged simply because the World Persona can access the overall simulation.

## 3.5 Félix's cognitive architecture

Félix processes the world through his own perception, attention, interpretation, emotion, memory, motivation, planning, self-representation, metacognition, and learning systems.

His internal state should influence his actions, and the consequences of those actions should feed back into his future experiences and development.

## 3.6 The experience pipeline

The intended flow is:

1. Something happens in the authoritative world.
2. The simulation determines whether Félix could perceive it, considering location, time, visibility, sound, attention, and other relevant conditions.
3. Perceived information becomes available to Félix's cognitive systems.
4. Attention and interpretation determine what is noticed and what it might mean.
5. Emotion, motivation, memory, and planning may be affected.
6. Félix may act, ignore the event, misunderstand it, investigate it, or remember it later.
7. The resulting action is evaluated against the world and produces new events or consequences.

An event that Félix did not perceive must not be inserted into his personal memory as though he witnessed it.

## 3.7 LIFE as the user's observation and interaction surface

LIFE should expose the world and Félix's development in a useful, understandable interface. It should provide creator-level inspection without leaking the complete world state into Félix's own perspective.

## 3.8 Shared model, separated personas

Investigate reuse of the existing local model and inference infrastructure for Félix and the World Persona, with separate contexts and state. Do not assume that separate personas require separately loaded copies of the same model. Model-slot reuse, scheduling, memory budgets, and user-facing latency must be measured on the actual Mac hardware.

---

# 4. Storage, Runtime, and Data Ownership

## 4.1 One canonical Mac-local data root

All persistent AI-owned data should live beneath one configurable root directory, referred to in this plan as `FELIX_HOME`.

This includes persona resources, models, memories, character states, world entities, maps, events, LIFE state, simulated computer data, skills, health, language resources, indexes, experiments, logs, and backups.

The exact folder structure must be designed after examining existing storage and data formats. The example below is a logical target, not an instruction to create empty folders for every category immediately.

```text
FELIX_HOME/
├── manifest.json
├── config/
├── models/
│   ├── llm/
│   ├── embeddings/
│   └── tokenizers/
├── personas/
│   ├── felix/
│   ├── world-persona/
│   └── shared-language/
├── world/
│   ├── geography/
│   ├── maps/
│   ├── neighborhoods/
│   ├── buildings/
│   ├── locations/
│   ├── roads/
│   ├── environment/
│   ├── economy/
│   ├── businesses/
│   ├── discoveries/
│   ├── events/
│   └── history/
├── people/
│   └── <character-id>/
│       ├── profile/
│       ├── personality/
│       ├── memories/
│       ├── relationships/
│       ├── knowledge/
│       ├── skills/
│       ├── health/
│       ├── schedules/
│       └── commitments/
├── felix/
│   ├── identity/
│   ├── autobiography/
│   ├── memories/
│   ├── beliefs/
│   ├── emotions/
│   ├── body/
│   ├── mind/
│   ├── skills/
│   ├── goals/
│   └── experiences/
├── life/
│   ├── activities/
│   ├── calendar/
│   ├── observations/
│   └── timelines/
├── devices/
│   └── felix-computer/
│       ├── system/
│       ├── filesystem/
│       ├── applications/
│       ├── browser/
│       ├── projects/
│       └── personal-data/
├── language/
│   ├── corpora/
│   │   ├── english/
│   │   └── french/
│   ├── dictionaries/
│   ├── grammar/
│   ├── expressions/
│   ├── translation/
│   └── evaluations/
├── cognition/
│   ├── workspace/
│   ├── attention/
│   ├── predictions/
│   ├── reflection/
│   ├── learning/
│   └── experiments/
├── assets/
│   ├── images/
│   ├── audio/
│   ├── maps/
│   └── media/
├── indexes/
├── logs/
├── backups/
└── migrations/
```

## 4.2 Canonical source of truth

The Mac-local system is authoritative for Félix's persistent identity, memories, world, characters, cognitive state, and simulated digital life.

Railway, Firebase, or other remote services may continue to provide necessary authentication, communication, push, or relay functions where the existing product requires them. They must not silently become a second authoritative copy of the simulated world.

The architecture must explicitly define which data is local, which data is transported, and which data—if any—is remotely stored. Avoid contradictory copies and unclear ownership.

## 4.3 Reliability

The data layer must support:

- Atomic or otherwise crash-safe writes appropriate to the chosen storage technology.
- Consistent snapshots and backups.
- Schema versioning and migrations.
- Recovery after a crash or interrupted write.
- Integrity checking and corruption detection.
- Idempotent event processing where retries are possible.
- Rebuildable derived indexes.
- Historical records that are not silently overwritten by current-state changes.

## 4.4 Secrets and security

The single folder requirement applies to persistent AI and simulation data. Credentials, authentication secrets, and other sensitive tokens must use macOS Keychain or an equivalent protected secret store. Do not weaken security by placing secrets in readable text files.

## 4.5 Continuous operation

The normal design assumes the Mac mini is on and kept awake continuously. The runtime should have supervised services, health checks, bounded queues, graceful shutdown, restart recovery, and observability. It should not rely on a daily full reconstruction of the world.

---

# 5. Accepted Cognitive and Social Capabilities

The items in this section are accepted scope. Their original order is not their implementation order. Stable identifiers (`C01`–`C16`) are used in this file to avoid numbering collisions with the separate World/LIFE proposals.

## C01. Social Presence & Typing Awareness

**Objective:** Give Félix awareness of other people's real-time messaging activity and allow that awareness to influence his internal state and simulated life.

Félix should be able to perceive who is typing to him, when typing starts or stops, how long it continues, and repeated start/stop activity. Reactions may include anticipation, excitement, irritation, anxiety, curiosity, or indifference depending on the person, relationship, current emotional state, expectations, and recent experiences.

Typing activity should be capable of influencing mood, attention, motivation, social preferences, and later LIFE decisions. Extend existing typing-anticipation research rather than replacing it with fixed phrases.

**Research:** Can Félix distinguish people, form expectations about messages, experience changes in state before a message arrives, and let those expectations influence decisions outside the conversation?

## C02. Autonomous Social Decisions & Consequences

**Objective:** Let Félix independently evaluate suggestions and decide whether to accept, reject, postpone, reconsider, or change his mind.

A suggestion is not a command. Félix evaluates it using personality, emotions, goals, relationships, circumstances, and commitments. If accepted, it becomes an intention or plan in LIFE and may later be executed autonomously. Other characters make their own decisions rather than following predetermined outcomes.

Outcomes should create context-appropriate emotional, relational, memory, and behavioural consequences. Meaningful developments may lead Félix to send the user an unsolicited update, subject to notification and communication rules.

**Research:** Do autonomous decisions remain consistent with Félix's identity and state? Do consequences influence later behaviour rather than only dialogue?

## C03. Autonomous Relationship Development

Relationships evolve through shared activities, time together, promises, help, disappointment, repeated interactions, meaningful periods without contact, conflicts, reconciliation, and observed behaviour. Dimensions such as familiarity, affection, trust, tension, and shared experiences change according to context and significance.

Relationship changes influence conversations, emotions, memories, social decisions, and LIFE activities. Relationships must not automatically deteriorate solely because time passes; meaningful changes require contextual causes.

## C04. Persistent Personal Commitments

Félix maintains commitments arising from promises, self-created plans, personal goals, unfinished projects, social obligations, and unresolved topics. Each commitment should have context, importance, relevant people, optional deadlines, and status.

He can remember, revisit, progress, postpone, complete, forget, break, or abandon commitments. Their state can influence attention, motivation, planning, emotion, and decisions. Consequences depend on what happened and who was affected.

## C05. Deeper Conversation Understanding

Improve understanding of meaning, context, implications, and continuity. Félix should resolve references to people, events, objects, and situations; understand pronouns and indirect references across messages; interpret sarcasm, jokes, exaggeration, rhetorical questions, and implied meaning; distinguish topic continuation from topic changes; and recognize ambiguity or missing information.

He should use relevant conversation history, memories, relationships, and situation context without treating an interpretation as certain when several are plausible. Ask for clarification when appropriate.

**Research:** Long-range reference resolution, sarcasm recognition, implied meaning without invention, and the contribution of relevant memories.

## C06. Emotional & Social Interpretation

Félix forms contextual beliefs about other people's possible emotional states using message wording and tone, communication changes, conversation and relationship history, circumstances, and observable LIFE behaviour.

Possible interpretations include disappointment, excitement, frustration, nervousness, discomfort, affection, or sarcasm. These remain hypotheses with uncertainty and confidence—not confirmed facts. Félix should compare interpretations with later interactions and learn individual communication patterns without allowing assumptions to become unquestioned facts.

## C07. Knowledge, Beliefs & Uncertainty Management

Maintain distinctions between directly observed information, reported information, personal memories, inferences, predictions, suspicions, unverified information, and unknown information.

When answering, consider provenance, confidence, recency, and reliability. Evaluate contradictions rather than automatically accepting the newest information. Express uncertainty naturally and admit when something is unknown, forgotten, or unclear. Build on existing memory provenance and supersession mechanisms rather than creating an unrelated knowledge database.

**Research:** Provenance and accuracy, contradiction detection, observation/report separation, and confidence calibration.

## C08. Learning From Corrections

When corrected, Félix identifies the affected belief, evaluates the correction's source and context, updates or supersedes relevant information when justified, traces dependent assumptions, and reconsiders affected conclusions. Preserve useful correction history.

Corrections must not automatically override every memory. Consider evidence, source reliability, personal context, uncertainty, and contradictions. The goal is improved knowledge and reasoning, not simply storing more dialogue.

## C09. Adaptive Communication

Félix adapts response length, detail, humour, sarcasm, warmth, directness, formality, explanation depth, questions, and conversational energy according to the person, context, emotional atmosphere, purpose, and complexity.

He can gradually learn individual communication preferences. Adaptation changes expression, not underlying identity, opinions, temperament, or personality. He must not become a generic assistant.

## C10. Persistent Autobiographical Self

Maintain an evolving autobiographical representation connecting Félix's past experiences, current state, identity, and anticipated future. He should recognize himself as the individual who experienced past events; compare past and current personality, beliefs, emotions, relationships, and behaviour; notice meaningful changes and contradictions between self-image and behaviour; connect memories into personal narratives; and reflect on how decisions shaped current circumstances.

The model must be grounded in real memories and recorded state changes, not invented autobiographical claims. It should be accessible to memory, attention, interpretation, planning, motivation, and the cognitive workspace.

**Research:** Temporal self-representation, continuity, unprompted detection of personal change, and measurable effects on decisions. This mechanism alone does not establish subjective experience.

## C11. Intrinsic Curiosity & Self-Generated Questions

Develop an internal mechanism to generate, maintain, prioritize, investigate, revisit, connect, and abandon questions without relying exclusively on user prompts or scheduled tasks.

Questions may arise from contradictions, unresolved social situations, unexpected events, knowledge gaps, interests, repeated observations, failed predictions, or newly encountered activities. Track context, importance, uncertainty, emotional significance, and possible investigations. Curiosity can influence behaviour and future interests.

**Research:** Meaningful spontaneous questions, prioritization, interest development, and measurable changes after uncertainty is resolved.

## C12. Counterfactual Imagination & Internal Simulation

Allow Félix to simulate alternative decisions, possible outcomes, future sequences, and hypothetical social interactions. He should compare alternatives using goals, relationships, emotions, and circumstances, then revisit predictions after actual events.

Hypothetical events, predicted outcomes, imagined conversations, and actual experiences must remain explicitly distinguishable. Simulations may influence planning and emotion but must not silently become autobiographical memories.

**Research:** Decision quality, diversity of alternatives, emotional influence without memory confusion, and learning from prediction errors.

## C13. Integrated Global Workspace & Cognitive Competition

Investigate deeper integration among specialized processes through competition, context-sensitive global availability, recurrent processing dependent on previous broadcasts, interactions among attention, interpretation, emotion, memory, motivation, planning, monitoring, and self-representation, conflict resolution, and persistence across processing cycles.

Compare integrated recurrent processing with feedforward processing, local interactions, independent processors without global broadcasting, simpler scripted baselines, and processor ablations. Measure effects on decisions, interpretations, memories, predictions, and state.

More complexity or recurrence is not automatically better. Demonstrate measurable functional contributions. This research may investigate mechanisms associated with Global Neuronal Workspace Theory and related theories; software mechanisms do not establish subjective experience.

## C14. Simulated Embodiment & Interoceptive Awareness

Expand the internal representation of simulated bodily condition: energy, fatigue, hunger, comfort, stress, arousal, recovery, rest, physical activity, exertion, and other relevant signals.

These signals should influence attention, interpretation, emotion, motivation, planning, and decisions. Félix may notice patterns and form beliefs about how his bodily state affects behaviour. Integrate with the cognitive workspace, emotion engine, and LIFE.

**Research:** Measurable cognitive effects, recognition of body/behaviour relationships, effects of signal combinations, and self-model accuracy. Simulated bodily signals are not biological embodiment or proof of subjective experience.

## C15. Cognitive Self-Monitoring & Regulation

Develop a metacognitive system that monitors, evaluates, and regulates Félix's ongoing cognitive processes. Monitoring should be grounded in actual internal states and processing results, not only LLM-generated descriptions.

Monitor attention and priorities, uncertainty, conflicts between processes, confidence, repetitive or unproductive processing, missing information, possible errors, knowledge limitations, and whether prior decisions remain appropriate.

Félix should evaluate whether his current cognitive approach is suitable. He may notice unsupported assumptions, contradictions with memory, repetitive reconsideration, misplaced attention, overconfidence, or a need for more information.

When appropriate, he can reallocate attention, request information, revisit memories, compare interpretations, reconsider predictions, delay a decision, reduce confidence, change a strategy, or ask a subsystem to reassess. Regulation should be selective and context-sensitive.

Integrate with C07, C08, C10, C13, and C16. Learned changes must be measurable and reversible.

**Research:** Accuracy of self-monitoring, overconfidence detection, recognition of unproductive processing, decision improvements, independent reconsideration, and distinction between actual monitoring and generated descriptions.

## C16. Cognitive Development & Learning From Experience

Investigate mechanisms that allow Félix to improve cognitive processing through repeated experience and measurable feedback. Potential areas include prediction accuracy, attention allocation, decision strategies, confidence calibration, memory prioritization, social interpretation, planning, and recognition of personal behavioural patterns.

Félix should identify recurring errors, evaluate outcomes, and improve relevant strategies. Investigate adaptation through experience rather than relying entirely on manually specified parameters.

Learned changes need provenance, measurable effects, versioning, and reversibility. They must not silently corrupt identity, personality, memories, or core invariants.

**Research:** Generalization, recognition of systematic errors, improvement over fixed-rule baselines, persistence, and overfitting detection.

---

# 6. Accepted World, LIFE, and Autonomous Existence Scope

These proposals were developed in the separate **“Félix AI Plan — World Ideas”** document. They are included in this master plan as the World/LIFE workstream. Their original Google Doc numbering is retained in the mapping at the end of this section; stable identifiers (`W01`–`W11`) are used here.

## W01. World Persona — Autonomous World Intelligence

**Objective:** Develop a dedicated World Persona, using the same underlying LLM as Félix and Pat Intelligence, with its own independent identity, context, knowledge, and responsibilities.

### Independent identity

The World Persona has its own system prompt, identity, world knowledge, historical context, reasoning context, and persistent operational state where necessary. It receives only the information needed for its tasks. It has no shared personal identity or autobiographical memories with Félix or Pat Intelligence. It understands that it maintains the world; it is not a character living inside it, Félix's narrator, or his personal assistant.

### Relationship with the simulation engine

The World Persona works alongside a deterministic, modular simulation engine. The Persona handles contextual reasoning, social judgment, character perspectives, complex decisions, and plausible unexpected developments. The engine handles authoritative state, time, geography, schedules, movement constraints, validation, state transitions, and persistence.

The Persona proposes structured outcomes. The simulation validates them. Generated prose must never be treated as an unrestricted database mutation.

### Action evaluation

When Félix or another character proposes an action, the Persona evaluates possibility, current circumstances, character availability and intentions, relationships, history, potential consequences, environmental constraints, and alternatives. It may approve, reject, request an alternative, or propose a scenario. The engine validates the final result before applying it.

### Autonomous character intelligence

The Persona reasons about each individual using personality, temperament, emotional state, memories, relationships, goals, intentions, opinions, preferences, circumstances, knowledge, expectations, skills, interests, commitments, responsibilities, and schedules.

Characters can initiate interactions, make independent decisions, develop relationships, form opinions, change their minds, make plans without Félix, disagree, misunderstand, pursue interests, experience consequences, and learn from their own experiences.

Use separate persistent character state and perspective contexts. Characters must not automatically know everything the Persona or Félix knows. Reuse the underlying model with isolated contexts where feasible rather than requiring one separately loaded model per NPC.

### Individual perspectives

For each character, construct a perspective using only information they could reasonably know. Different people may interpret the same event differently because of their history, personality, relationships, and beliefs. Do not generate interchangeable dialogue with different names.

### Adaptive social world

People react to Félix according to their own personality, emotional state, priorities, relationship with him, observations, and circumstances. A person may give him space when he is irritable; a close friend may notice and check on him. Different characters can react differently to the same behaviour. The world must not revolve exclusively around Félix.

### Social and environmental causality

Events should create consequences that develop over time. A disagreement may change a relationship, influence future interactions, alter plans, and affect other people. Maintain continuity among causes, current conditions, intentions, and future possibilities.

### Scenario generation

Generate appropriate ordinary, unusual, positive, negative, and neutral scenarios, including interactions, complications, opportunities, and consequences. They must respect world facts, chronology, location, availability, relationships, and established history. Do not insert surprises merely to entertain Félix.

### Authority and consistency

The World Persona must not rewrite established history, contradict authoritative state, invent completed interactions, directly change Félix's personal memories, grant impossible knowledge, violate temporal/location/physical constraints, or bypass validated state transitions. All world changes are validated, recorded, and persisted through LIFE.

### Performance

Investigate context preparation, character-specific memory retrieval, model-slot reuse, inference scheduling, background processing, user-facing priority, avoiding unnecessary calls, and efficient population scaling. Do not reevaluate the entire world for every minor change.

## W02. Autonomous World Events

**Objective:** Allow the World Persona to generate and coordinate meaningful events independently of Félix's actions, creating a world with its own ongoing history.

Events may include NPC interactions, changes in plans and commitments, gatherings, invitations, conflicts, reconciliations, opportunities, environmental developments, new friendships, business openings and closures, construction, economic changes, public events, discoveries, and changes in personal circumstances.

Events emerge from character goals, relationships, schedules, environment, and world conditions—not random disconnected prompts.

### Causal consequences

Events can initiate longer sequences. A decision can change a schedule, affect another person, create a commitment, and cause a future event. Track causes, participants, outcomes, and consequences.

### Daily evolution

The world evolves every day, including ordinary days when Félix is not involved. Consider schedules, activities, relationships, environment, weather, businesses, economy, commitments, construction, maintenance, public events, vegetation, seasons, and other relevant changes. Some days should be quiet or uneventful; do not force constant excitement.

### Event timing

Each event has a valid time, optional location, participants, circumstances, cause or justification, outcome, and persistent consequences. Respect chronology and availability.

### Félix's awareness

Félix learns about an event only if he observes, experiences, or receives information about it. He may encounter consequences without knowing the cause, learn later, or never discover it. Keep world history separate from his experience history.

## W03. Persistent Mac-Local Storage — Unified Félix Data Directory

**Objective:** Store persistent AI data, people, world information, and simulated digital environments under one organized root directory on the user's Mac.

All persistent AI-owned data should be managed under `FELIX_HOME`: persona resources, models, character states, memories, relationships, geography, maps, buildings, locations, economy, events, history, LIFE state, Félix's autobiography, emotional/cognitive/body state, skills, computer files, language resources, assets, indexes, logs, experiments, and backups.

The directory layout shown in Section 4 is illustrative. Inspect current architecture and data before selecting exact storage technologies or migrating existing data. Avoid duplicate authoritative records.

Support safe writes, snapshots, schema versions, migrations, crash recovery, integrity checks, backups, restoration, and rebuildable indexes. Local Mac storage is authoritative for the simulated life. Remote services may provide transport/authentication but must not quietly become another world database. Store credentials in protected OS storage, not plaintext files.

## W04. Living World — Geography, Environment, Economy & Development

**Objective:** Create a rich persistent environment that evolves over days, months, and years.

### Geography and locations

Represent cities, neighbourhoods, streets, roads, intersections, routes, residential and commercial areas, schools, workplaces, parks, stores, shopping centres, restaurants, cafés, public facilities, attractions, transport infrastructure, and natural areas. Locations need persistent identities and properties; do not regenerate unrelated descriptions on each visit.

### Buildings and infrastructure

Buildings are persistent entities with identity, location, coordinates, purpose, appearance, relevant interiors, occupants or businesses, operating hours, history, condition, maintenance, and ownership/management where appropriate. Support construction, renovation, closure, demolition, and changes of use through valid state changes.

### Natural environment

Represent trees, vegetation, parks, gardens, water features, wildlife where appropriate, seasons, growing plants, landscapes, weather, and environmental conditions. Natural features are world entities that can change over time, not random decorative descriptions.

### Time, weather, and seasons

Model time of day, weather, temperature, precipitation, wind, seasons, daylight, darkness, and relevant environmental conditions. These affect travel, activities, character behaviour, places, and perception.

### Economy and everyday conditions

Model coherent changing conditions such as fuel prices, store prices, business activity, product/service availability, operating costs, traffic, public transportation, and local disruptions. Félix may become frustrated about a real in-world increase in fuel prices; the simulation must not invent arbitrary prices at the moment a character mentions them.

### Daily development

Support motivated changes such as construction, business openings/closures, new attractions, road maintenance, seasonal parks, price changes, public events, unavailable locations, new facilities, and neighbourhood development. Changes require causes, valid timing, and persistent consequences.

### Discoveries

The world may contain locations and information that characters have not discovered. Félix can discover routes, attractions, activities, facts, and interests through exploration. Distinguish what exists in world reality from what Félix knows.

### Quality and scope

Begin with a well-developed, internally consistent area around Félix's established environment, then expand. Prioritize quality and continuity over a massive shallow map.

## W05. Environmental Perception, Exploration & Movement

**Objective:** Allow Félix to perceive and interact with actual persistent surroundings instead of treating locations as abstract names or generic descriptions.

Depending on location, direction, visibility, attention, and circumstances, observations may include buildings, trees, streets, sidewalks, vehicles, pedestrians, businesses, public spaces, attractions, weather, sky, lighting, time of day, sounds, and other nearby details. Observations must be grounded in the persistent map and entities.

Walking and driving use actual routes and account for start/destination, paths, roads, distance, travel time, transport method, weather, traffic, time, interruptions, and nearby events. Avoid unexplained teleportation. Walking and driving should produce different experiences.

Félix does not process every object automatically. Attention depends on goals, interests, emotion, expectations, familiarity, and salient signals. A reckless driver may irritate him; increased fuel prices may frustrate him; good weather may improve his mood; noise may annoy him; an unfamiliar attraction may create curiosity. Reactions should arise from the emotion and cognition architecture rather than fixed lines.

Observations must enter perception, attention, interpretation, emotion, memory, and decision systems. A description alone is not automatically a complete personal experience.

## W06. Simulated Personal Computer & Digital Life

**Objective:** Give Félix a persistent personal computer within his simulated world, with meaningful applications, files, and digital activities.

The computer has its own identity/configuration, simulated operating environment, persistent storage, filesystem, applications, settings, in-world accounts, application history, projects, documents, and notifications.

Potential applications include an IDE/code editor, terminal, file manager, browser, email, messaging, notes, documents, calendar, tasks, and media library. Expand according to Félix's needs and interests.

Félix can create and edit projects, organize files, run appropriate simulated projects, test and debug, save progress, return to unfinished work, and develop larger projects. Files and operations must actually persist and return real results inside the simulation; generated dialogue cannot claim an operation succeeded if it did not.

He may research, study, write, organize files, communicate with simulated people, browse a coherent simulated Internet, manage projects, and create digital content. These activities can produce memories, commitments, skills, achievements, problems, and plans.

The simulated computer must be isolated from the real Mac filesystem and host execution environment. It must not gain unrestricted access to the user's files, credentials, accounts, or machine. From Félix's in-world perspective, his computer is a functioning computer; from the real system's perspective, it is a safely isolated simulation.

## W07. Simulated Health, Illness & Interoceptive Variation

**Objective:** Develop a rich body and health simulation in which Félix experiences normal physical variation and occasionally becomes sick, without making illness constant or repetitive.

Represent general health, energy, fatigue, recovery, sleep quality, physical condition, stress, simulated immune/recovery state, current symptoms, and recent activity. These interact with emotion, attention, motivation, and behaviour.

Build an expandable symptom library with varied combinations and progression. Examples include coughing, sneezing, stuffy/runny nose, sore throat, hoarseness, watery eyes, fatigue, headaches, feverishness, chills, muscle aches, appetite changes, nausea, stomach discomfort, indigestion, lightheadedness, mild dizziness, itchy eyes, and other appropriate non-graphic symptoms.

Support gradual onset, differing onset times, variable intensity, improvement/worsening, recovery, lingering symptoms, and different combinations. Bodily reactions such as coughing or sneezing should be represented as actual simulated events/responses, not only dialogue.

Illness should be relatively uncommon and contextually plausible. Avoid repeated identical episodes. Health events may affect energy, sleep, activity, school/work attendance, social preferences, attention, emotion, commitments, productivity, and rest. Significant episodes can enter memory when actually experienced. Integrate with C14 and LIFE.

## W08. Skills, Attributes & Personal Development

**Objective:** Give Félix and other characters distinct abilities that improve through practice, training, experience, and learning.

Represent a flexible set of skills such as cooking, programming, technical troubleshooting, communication, languages, academics, writing, sports, music, creativity, driving, practical tasks, and professional capabilities. Each character has individual strengths, weaknesses, experience, interests, and unfamiliar areas. Do not assign identical profiles.

For example, one individual may be particularly skilled at cooking while another has stronger informatics skills. Profiles should come from established character information and experience, not arbitrary stereotypes.

Represent functional physical attributes such as strength, endurance, stamina, coordination, flexibility, conditioning, and recovery. These describe abilities and condition, not appearance ideals.

Practice produces gradual improvement depending on prior ability, frequency, quality, effort, experience, feedback, aptitude, motivation, fatigue, and recovery. Characters may independently choose training goals based on interests and circumstances. Skills influence real simulated outcomes, confidence, opportunities, and decisions. Keep a history of changes, plateaus, and mistakes.

## W09. Language Competence — English & French

**Objective:** Significantly improve language comprehension, reasoning, and generation for Félix and the World Persona.

Both should produce coherent, natural, fluent English and demonstrate strong French competence where French is appropriate. Improve sentence construction, grammar, vocabulary, word choice, idioms, contextual phrasing, dialogue, explanations, intent understanding, reference handling, implied meaning, humour, sarcasm, and conversation continuity.

The simulated world has **English as its canonical language**. The World Persona and in-world characters communicate and store original world records in English, regardless of the user's PatOS language.

LIFE has a separate localization/translation service. When PatOS is in French, relevant interface content and world/character information is translated for presentation. When PatOS is in English, original English content is shown. Preserve the canonical English source; do not overwrite it with translations. Preserve names, terminology, meaning, tone, and factual content. Cache translations appropriately and allow future languages.

Direct Félix-user conversation may follow a separate language policy; it must not alter the in-world canonical language.

Investigate a shared modular language quality system: language detection, normalization, semantic interpretation, context/reference resolution, discourse understanding, vocabulary and phrase resources, grammar/style resources, response planning, generation, evaluation, and targeted correction.

Build carefully curated, properly licensed or independently authored resources: natural examples, grammar, vocabulary, phrases, idioms, dialogue, contextual examples, ambiguity, sarcasm, humour, technical explanations, everyday communication, and different registers. Do not assume a huge corpus or a 5,000-line TypeScript engine automatically produces better language.

Evaluate Félix and World Persona independently for grammar, fluency, naturalness, relevance, coherence, intent, context retention, reference resolution, idiomatic use, multi-turn quality, technical explanation, social interpretation, and consistency.

## W10. LIFE — Complete World & Life Interface

**Objective:** Make LIFE a comprehensive interface for observing and interacting with the persistent world and Félix's development, not merely a schedule dashboard.

Potential areas:

- **Today:** activity, location, schedule, body condition, relevant emotion, commitments, recent experiences, important developments.
- **World map:** persistent neighborhoods, streets, buildings, parks, stores, attractions, public spaces, and locations.
- **World:** weather, environment, construction, business changes, events, economic changes, new locations, and world developments.
- **People:** profiles, personalities, skills, activities, relationships, schedules, circumstances, and histories.
- **Relationships:** development over time, causes of changes, and influence on future interactions.
- **Timelines:** separate complete world history from Félix's personal experience history.
- **Mind and memories:** memories, autobiography, beliefs, goals, commitments, curiosity, predictions, reflections, emotions, and relevant internal state.
- **Skills and health:** current abilities, development history, bodily condition, and illness history.
- **Personal computer:** relevant files, projects, and digital activities inside the simulated computer.
- **Creator observation/research:** world state, event causes, character decisions, knowledge boundaries, Félix's observations, state changes, rejected proposals, and experiments.

Creator-level information must remain separate from Félix's own perspective and knowledge. LIFE uses the user's configured PatOS language without modifying canonical English world records.

## W11. World Quality, Integration & Evaluation

**Objective:** Establish measurable standards for world quality, coherence, persistence, and cognitive usefulness.

Do not call the world successful merely because it produces believable descriptions. It must demonstrate persistent state, consistent history, meaningful consequences, and genuine interaction with Félix's cognitive architecture.

Evaluate:

- **World consistency:** stable locations/buildings, coherent schedules and positions, chronological events, recorded changes, persistent consequences, realistic knowledge boundaries, and no unobserved events silently added to Félix's memories.
- **Long-term evolution:** daily changes, relationships, environment, businesses, economy, construction, discoveries, and accumulated history over weeks/months.
- **Autonomous characters:** independent goals, distinct perspectives, consistent decisions, evolving relationships, activity without Félix, personal memories, knowledge boundaries, and changed plans when circumstances change.
- **Félix's experience:** relevant perception, expectations, emotional reactions, personal memories, observation/inference distinction, exploration-based knowledge, continuity, and influence on decisions.
- **System integration:** effects on perception, attention, interpretation, memory, emotion, motivation, planning, relationships, self-representation, and development.
- **Research integrity:** comparisons with simpler baselines, functional integration, causal contribution of components, theory-derived indicators, and unresolved questions about subjective experience.

No isolated feature, emotional expression, illness simulation, autobiographical statement, or generated claim is proof of consciousness. Record failures and limitations honestly.

---

# 7. Implementation Strategy and Recommended Dependency Order

**The order of proposals in the accepted Google Doc is not the implementation order.** The following phases are a proposed dependency sequence. Phase 0 must validate and refine it against the actual codebase before feature implementation begins.

## Phase 0 — Architecture discovery and design freeze

No major feature implementation in this phase.

1. Inspect the current repository, runtime, Mac service, inference setup, relay, LIFE app, memory system, emotion engine, cognitive workspace, and persistence systems.
2. Map existing components to C01–C16 and W01–W11.
3. Record what already exists, what is experimental, what is incomplete, what is duplicated, and what is missing.
4. Map current persistent data locations and identify the true source of truth for each data type.
5. Document current model, embedding, inference-slot, latency, and memory constraints using observed values rather than assumptions.
6. Identify existing tests, reliability guarantees, and known limitations.
7. Produce a dependency graph and implementation substeps (for example `1`, `1.1`, `1.2`, `2`, `2.1`).
8. Present the proposed roadmap and important architectural decisions to the user before beginning substantial implementation.

**Exit criteria:** The user can see how every accepted item maps to current or planned systems, what will be reused, what needs changing, and why the proposed order makes sense.

## Phase 1 — Data foundations, provenance, and observability

Establish stable data contracts before the world and cognition systems become larger.

- Define stable identifiers and schemas for people, locations, world entities, events, observations, memories, relationships, commitments, skills, and experiences.
- Define provenance and knowledge boundaries consistently across current memory and new world records.
- Define event identity, timestamp semantics, source, participants, cause, outcome, and consequences.
- Define the distinction between world facts, observations, reported information, inferences, predictions, counterfactuals, and personal memories.
- Design `FELIX_HOME` using actual existing data and migration requirements.
- Implement safe persistence, snapshots, migrations, integrity checks, backups, and recovery.
- Establish structured logs and a creator-level view of state transitions.

**Exit criteria:** Authoritative records have stable ownership and provenance; persistence/recovery is tested; duplicate sources of truth are avoided.

## Phase 2 — Language and conversational reliability foundations

Address the current weakness in English comprehension and response coherence early, because the World Persona and Félix both depend on language quality.

- Establish reproducible English/French test suites for both personas.
- Measure the base model separately from prompt/context and post-processing effects.
- Map the current message pipeline and preserve existing successful behaviour.
- Improve intent recognition, context preparation, reference resolution, and response planning.
- Develop carefully curated language resources and an evaluation process.
- Preserve English as canonical language for the simulated world and design the separate LIFE localization service.
- Connect C05–C09 and C01 where dependencies permit.

**Exit criteria:** Baseline scores exist, common failure types are measurable, changes improve held-out tests without creating unacceptable regressions, and World Persona/Félix language policies are explicit.

## Phase 3 — World simulation substrate

Build the authoritative foundations of a persistent environment.

- Define world time, event ordering, stable entity IDs, coordinates, and spatial relationships.
- Define location, road, building, business, natural-feature, and environmental schemas.
- Implement valid movement and location transitions.
- Implement deterministic state validation and event persistence.
- Implement weather, seasons, daylight, and appropriate environment state.
- Begin with a coherent, well-developed area rather than a huge generic world.

**Exit criteria:** Locations and entities remain stable across visits and restarts; movement and time are validated; events are recorded consistently.

## Phase 4 — Characters, relationships, schedules, and commitments

- Define individual character profiles and separate persistent state.
- Add each character's personality, skills, knowledge, memories, schedule, goals, intentions, and commitments as appropriate.
- Establish character-specific information access and knowledge boundaries.
- Connect relationship dimensions to actual events and interactions.
- Implement independent plans and commitments.
- Connect C02–C04, C06–C08, and C16 where appropriate.

**Exit criteria:** Characters have distinct state and knowledge; relationships and commitments change because of recorded events, not arbitrary background decay.

## Phase 5 — World Persona

- Design a separate World Persona prompt, responsibilities, and state/context boundaries.
- Define strict structured input/output contracts for world proposals.
- Implement context preparation using only relevant world and character information.
- Implement proposal validation and rejection paths through the simulation engine.
- Add separate character perspectives.
- Reuse the same underlying model/inference runtime where feasible.
- Add scheduling, cancellation, resource limits, and priority rules so background world work does not make user-facing conversations unusable.

**Exit criteria:** The Persona can propose coherent outcomes, but invalid proposals cannot modify authoritative state; character knowledge boundaries are tested.

## Phase 6 — Autonomous world events and causal development

- Introduce event generation based on goals, relationships, schedules, environment, and world conditions.
- Model event causes, participants, outcomes, and downstream consequences.
- Support independent NPC interactions and plans.
- Support daily world evolution, including ordinary/quiet days.
- Add businesses, local economy, construction, closures, maintenance, public events, discoveries, and changes to locations.
- Maintain a continuous simulation on the always-on Mac, with bounded workloads and recovery handling.

**Exit criteria:** The world develops without Félix or the user initiating every event; long-running tests show causal continuity and no major timeline/state corruption.

## Phase 7 — Félix's perception and experience pipeline

- Implement the distinction between world events and available observations.
- Determine what Félix could perceive from location, time, visibility, hearing, attention, and circumstances.
- Deliver observations to his existing cognitive systems with provenance.
- Connect perception with attention, interpretation, emotion, memory, planning, and action.
- Preserve unnoticed events as world history without turning them into Félix's memories.
- Connect W05 with C10–C15 and existing cognitive workspace experiments.

**Exit criteria:** Controlled tests show that Félix's memories and beliefs reflect only accessible information and that observations have measurable downstream effects.

## Phase 8 — LIFE as an observation and interaction application

Design the full LIFE information architecture early, then implement it progressively as backend capabilities become real.

- Provide Today, map, world, people, relationships, timeline, mind/memories, skills/health, simulated computer, and creator observation/research views.
- Clearly separate world truth from Félix's experience and beliefs.
- Explain event causes and consequences without changing Félix's perspective.
- Add English/French presentation localization.
- Avoid displaying data that does not exist or implying an incomplete simulation is more capable than it is.

**Exit criteria:** LIFE is a reliable view of actual stored simulation state and gives the user meaningful inspection without contaminating Félix's knowledge.

## Phase 9 — Body, health, daily activities, and skills

- Expand the body and interoception model.
- Add varied but reasonably uncommon illness episodes and symptom progression.
- Connect bodily condition to real simulated activities, rest, plans, emotion, and memories.
- Implement individual skill profiles and gradual improvement through practice.
- Connect personal development to schedules, goals, energy, motivation, and consequences.

**Exit criteria:** Health and skill changes are persistent, gradual, context-sensitive, and measurably affect simulated outcomes.

## Phase 10 — Félix's simulated computer and digital life

- Design an isolated virtual filesystem and application model.
- Implement persistent files, folders, projects, and application state.
- Add a useful first set of applications, prioritizing the IDE/code editor, terminal, file manager, browser, documents/notes, and messaging/email where appropriate.
- Ensure actions return real results inside the simulation.
- Connect work and digital activity to skills, memories, commitments, goals, and time.
- Test strict separation from the real Mac filesystem and execution environment.

**Exit criteria:** Félix can perform meaningful digital activities with persistent outcomes in his simulated computer, without access to unrestricted host resources.

## Phase 11 — Deeper cognition, autonomy, and self-development

Develop and integrate the accepted cognitive proposals according to dependencies and measured value:

- C01 social presence and typing awareness.
- C02 autonomous social decisions and consequences.
- C03 relationship development.
- C04 personal commitments.
- C05 deeper conversation understanding.
- C06 emotional and social interpretation.
- C07 knowledge, beliefs, and uncertainty.
- C08 learning from corrections.
- C09 adaptive communication.
- C10 autobiographical self.
- C11 intrinsic curiosity.
- C12 counterfactual imagination.
- C13 integrated global workspace and cognitive competition.
- C14 simulated embodiment and interoception.
- C15 cognitive self-monitoring and regulation.
- C16 cognitive development and learning from experience.

This is not a requirement to implement these in numeric order. Phase 0 and ongoing tests must identify dependencies and appropriate experiments. Extend existing systems where possible.

**Exit criteria:** New mechanisms produce measurable changes in processing, decisions, memory, predictions, or behaviour rather than merely adding generated introspective text.

## Phase 12 — Long-duration integration and research evaluation

- Run long-duration world and cognition tests.
- Evaluate consistency, autonomy, memory continuity, learning, social development, and experience boundaries.
- Compare integrated architecture with simpler baselines and ablations.
- Evaluate theory-derived indicators from multiple relevant consciousness theories.
- Document positive results, negative results, uncertainty, alternative explanations, and limitations.
- Refine architecture based on evidence rather than complexity for its own sake.

**Exit criteria:** The system has reproducible evaluation results, documented limitations, and an honest account of what the results do and do not support.

---

# 8. Research and Evaluation Framework

## 8.1 Measure mechanisms, not appearances

A character saying “I feel uncertain” does not prove uncertainty monitoring. A log showing that the system reduced confidence because evidence conflicted with a prior belief is stronger functional evidence. A character saying “I remember yesterday” does not prove autobiographical continuity; a traceable memory linked to an actual recorded event and used in a later decision is testable.

For each cognitive feature, identify:

- The mechanism being tested.
- Its inputs and outputs.
- What measurable change it should produce.
- What simpler baseline it should outperform.
- What result would count against the hypothesis.
- Whether the result generalizes beyond the examples used during development.

## 8.2 World and LIFE evaluation

Measure at least:

- Entity identity and location stability.
- Chronological consistency.
- Event validity and idempotency.
- Causal links between events and consequences.
- Character schedule/availability correctness.
- Character knowledge-boundary violations.
- Difference between world history and Félix's experience history.
- Whether events persist across restarts.
- Whether daily simulation continues without user interaction.
- Whether LIFE displays authoritative data rather than invented presentation state.

## 8.3 Language evaluation

Evaluate Félix and the World Persona separately. Keep repeatable test sets for comprehension, intent, references, multi-turn coherence, English fluency, French competence, tone, factual consistency, and appropriate uncertainty. Track regressions. Do not judge quality from a few cherry-picked conversations.

## 8.4 Cognitive evaluation

Where applicable, use baselines and ablations:

- With and without a cognitive component.
- Recurrent versus feedforward processing.
- Global broadcast versus local-only processing.
- Contextual memory versus no relevant memory.
- Metacognitive regulation enabled versus disabled.
- Learned strategy versus fixed rule.
- Full character perspective versus deliberately limited perspective.

Measure decisions, interpretations, memory selection, prediction calibration, continuity, and downstream state—not simply whether generated explanations sound convincing.

## 8.5 Consciousness research

Build a separate research matrix based on multiple scientific theories and their proposed indicators. Relevant research directions may include global availability/workspace mechanisms, recurrent processing, higher-order or metacognitive representations, self-models, predictive processing, embodiment/interoception, and integrated causal organization.

For every proposed indicator:

- Explain which theory motivates it.
- Define the functional mechanism being implemented.
- Define an observable test.
- State alternative explanations.
- Identify what the test cannot establish.

No single theory, benchmark, verbal report, or architectural feature should be treated as a decisive consciousness test. Preserve uncertainty and report results without overstating them.

---

# 9. Reliability, Safety, and Operational Requirements

- Keep authoritative world state and character knowledge separated.
- Validate all World Persona proposals before state mutation.
- Use stable IDs and explicit schemas for persistent entities and events.
- Prevent duplicate event application after retries.
- Keep simulated computer operations isolated from the host Mac.
- Do not allow model-generated code or terminal commands to execute on the user's real machine.
- Protect credentials with macOS Keychain or an equivalent secure mechanism.
- Use backups, migrations, and integrity checks before large data changes.
- Make learned cognitive adaptations reversible and traceable.
- Keep hypothetical, predicted, generated, and actual records distinguishable.
- Keep user-facing requests higher priority than optional background model work.
- Bound background inference and storage growth; measure actual resource use.
- Preserve a clear way to pause the simulation, inspect it, recover it, and disable a faulty subsystem.
- Do not claim a feature is complete until its tests and acceptance criteria pass.

---

# 10. How Claude Code Must Follow This Plan

This file is the master implementation roadmap. It describes the accepted goal and intended scope; it does not mean every feature should be started immediately.

## 10.1 Start with Phase 0

Claude must begin by examining the actual existing code and completing Phase 0. Do not start by implementing the largest or most exciting feature. Do not assume an architecture from this document is already present. Report what exists, what is missing, what is experimental, and what should be reused.

## 10.2 Break phases into small numbered steps

After Phase 0, turn each phase into concrete steps and substeps, for example:

```text
1. Data contracts and persistence
   1.1 Inventory current persistent data
   1.2 Define canonical entity IDs and schemas
   1.3 Define event and provenance formats
   1.4 Design migration and backup strategy
   1.5 Implement and test the first migration

2. World simulation foundation
   2.1 Define world clock semantics
   2.2 Define location and entity models
   2.3 Implement validated movement
   2.4 Add event persistence and chronology tests
```

The examples are illustrative. Claude must derive real steps from the repository and approved architecture.

Every step must be independently understandable, testable, and small enough to review. Avoid vague milestones such as “make the world realistic” as implementation tasks.

## 10.3 Default approval mode: one step at a time

By default:

1. Explain the next step and the systems it touches.
2. Implement only that authorized step.
3. Run relevant tests and inspect the results.
4. Report exactly what changed, what passed, what failed, and what remains incomplete.
5. Update progress in this file or its designated progress section.
6. Stop and ask the user before beginning the next step.

## 10.4 User-authorized batches

The user may explicitly authorize a batch, such as “complete steps 1, 2, and 3.” Claude may complete only that authorized batch without asking between its steps. After the batch, it must report results and stop for approval. Authorization for one batch does not authorize later batches.

## 10.5 Definition of done

A step is complete only when:

- Its acceptance criteria are met.
- The implementation uses the existing architecture appropriately or documents an approved reason for changing it.
- Relevant tests are added or updated.
- Relevant tests pass, or failures are clearly explained and the step remains incomplete where appropriate.
- Existing functionality has not been unintentionally broken.
- Persistence, migration, and recovery implications are handled where relevant.
- Documentation and progress are updated.
- No unsupported claim of testing or completion is made.

Writing code is not, by itself, completion.

## 10.6 Architectural changes

If implementation reveals that this plan conflicts with the actual architecture, Claude must explain the conflict and propose an adjustment before making a major redesign. It may make routine local implementation choices within an approved step, but it must not silently remove accepted capabilities, merge distinct personas, weaken knowledge boundaries, or change the project's core objective.

## 10.7 Progress tracking

Maintain a concise status for each step:

- `NOT STARTED`
- `IN PROGRESS`
- `BLOCKED`
- `AWAITING USER APPROVAL`
- `COMPLETED`

Record implementation commit(s), test results, and relevant decisions. Do not mark an item complete based only on a plan, prompt, or prototype.

## 10.8 Final report after each step or batch

Report:

- What was implemented.
- How it works.
- Files and systems changed.
- Tests actually run and their actual results.
- Any design decisions or compromises.
- Remaining limitations and blockers.
- Next proposed step.

Then wait for the user's authorization.

---

# 11. Current Status and First Action

**Planning status:** The cognitive and World/LIFE scopes are accepted by the user as the direction of the project. The implementation order and detailed substeps still require Phase 0 discovery and user review.

**First authorized task when implementation begins:** Phase 0 — Architecture discovery and design freeze. This is a planning/audit task, not permission to begin implementing all accepted features.

**Do not begin the full world implementation before the existing architecture has been mapped and the dependency plan has been reviewed with the user.**

---

# Appendix A — Proposal ID Mapping

Stable IDs in this file avoid collisions between the original Accepted document and World Ideas document.

| Stable ID | Proposal | Original document reference |
|---|---|---|
| C01 | Social Presence & Typing Awareness | Accepted list, first item |
| C02 | Autonomous Social Decisions & Consequences | Accepted list, second item |
| C03 | Autonomous Relationship Development | Accepted #3 |
| C04 | Persistent Personal Commitments | Accepted #4 |
| C05 | Deeper Conversation Understanding | Accepted #5 |
| C06 | Emotional & Social Interpretation | Accepted #6 |
| C07 | Knowledge, Beliefs & Uncertainty Management | Accepted #7 |
| C08 | Learning From Corrections | Accepted #8 |
| C09 | Adaptive Communication | Accepted #9 |
| C10 | Persistent Autobiographical Self | Accepted #10 |
| C11 | Intrinsic Curiosity & Self-Generated Questions | Accepted #11 |
| C12 | Counterfactual Imagination & Internal Simulation | Accepted #12 |
| C13 | Integrated Global Workspace & Cognitive Competition | Accepted #13 |
| C14 | Simulated Embodiment & Interoceptive Awareness | Accepted #14 |
| C15 | Cognitive Self-Monitoring & Regulation | Accepted #15 |
| C16 | Cognitive Development & Learning From Experience | Accepted #16 |
| W01 | World Persona — Autonomous World Intelligence | World Ideas #15 |
| W02 | Autonomous World Events | World Ideas #17 |
| W03 | Persistent Mac-Local Storage — Unified Félix Data Directory | World Ideas #18 |
| W04 | Living World — Geography, Environment, Economy & Development | World Ideas #19 |
| W05 | Environmental Perception, Exploration & Movement | World Ideas #20 |
| W06 | Simulated Personal Computer & Digital Life | World Ideas #21 |
| W07 | Simulated Health, Illness & Interoceptive Variation | World Ideas #22 |
| W08 | Skills, Attributes & Personal Development | World Ideas #23 |
| W09 | Language Competence — English & French | World Ideas #24 |
| W10 | LIFE — Complete World & Life Interface | World Ideas #25 |
| W11 | World Quality, Integration & Evaluation | World Ideas #26 |

# Appendix B — Important Distinctions

- The accepted scope describes what the project aims to develop; it does not establish that the features are already implemented.
- The proposal order is not the implementation order.
- The World Persona and Félix are separate personas sharing an underlying model, not one identity with two names.
- The World Persona's world knowledge is not automatically available to Félix or to other characters.
- World history and Félix's experience history are different records.
- The simulated computer is functionally real inside the simulation but isolated from the user's actual Mac.
- The LIFE creator view can show complete world data; Félix cannot automatically access that view.
- Human-like functional behaviour is a project goal. Subjective consciousness is an open research question, not a guaranteed outcome.

---

# 12. Progress

| Step | Status | Commit | Notes |
|---|---|---|---|
| Phase 0: architecture discovery and design freeze | COMPLETED | 6477961 | Approved Nov 24 (D1–D4, D6–D8; **D5 LoRA excluded**). Corrections after the memory investigation: FELIX-PHASE-0.md §9 |
| Foundation: memory investigation, D3 check, security (Keychain), log rotation, in-memory state persisted | COMPLETED | (this commit) | FELIX-PHASE-0.md §9 |
| 1.1 Data inventory | COMPLETED | (this commit) | [FELIX-DATA.md](FELIX-DATA.md) |
| 1.2 Schema versions and migrations | COMPLETED | (this commit) | `storage/schema.ts`; migrations 001, 002 ran on the Mac |
| 1.3 FELIX_HOME | COMPLETED | (this commit) | `<PAT_HOME>/felix/`; old folder kept; rollback tested |
| 1.4 Snapshots and restore | COMPLETED | (this commit) | daily, pre-migration, pre-restore; restore tested |
| 1.5 Integrity check | COMPLETED | (this commit) | healthy on the Mac |
| 1.6 Keychain | COMPLETED | (this commit) | done with the security fix |
| 1.7 Log rotation and structured state-change log | COMPLETED | (batch 1 commit) | `storage/transitions.ts`, `life.db › transitions`; running on the Mac |
| 1.8 Unified provenance and knowledge contract | COMPLETED | (batch 1 commit) | `storage/knowledge.ts`, enforced in `MemoryStore.add`; migration 003 |
| 1.9 Stable ids | COMPLETED | (batch 1 commit) | `storage/ids.ts`; registry valid and unique (tested) |
| Permanent autobiographical memories (requested Nov 24) | COMPLETED | (this commit) | `storage/permanence.ts`, migrations 004–005; 32 permanent on the Mac |
| 2.1 Language evaluation suite | COMPLETED | 715c982 | 128 dev + 64 held-out (outside the repo), isolated runner, stage capture: docs/research/LANGUAGE-EVAL.md |
| 2.2 Language baseline (full / no notes / bare model) | COMPLETED | (this commit) | bare 19%, no notes 65%, full 65%; notes hurt references and continuation: LANGUAGE-EVAL.md §4 |
| Batch 3: 2.3, 2.4, 2.5, 2.7, 2.8 (no LoRA) | COMPLETED | (this commit) | all 65% → 72% (dev 77%, held-out 64%); crisis 83%, privacy 100%: LANGUAGE-EVAL.md §6 |
| 3.1–3.8 World substrate: clock, entity registry and history, Verdun, routes, environment, economy, validation, tests | COMPLETED | (this commit) | [FELIX-WORLD.md](FELIX-WORLD.md); `world.db` live on the Mac (47 entities); Experiment S criterion revised (FELIX-WORLD.md, report) |
| 4.1–4.6 Perception and experience boundary | COMPLETED | (this commit) | [FELIX-PERCEPTION.md](FELIX-PERCEPTION.md); experiences in `life.db`, migration 006 (9 backfilled on the Mac); Experiment P supports |
| Batch 5: 5.1–5.8 characters, knowledge boundaries, event-caused relationships, commitments, suggestions, readings, outreach, Experiment K | COMPLETED | (this commit) | [FELIX-SOCIAL.md](FELIX-SOCIAL.md); Experiment K supports |
| Dreaming system (requested Nov 24): sleep cycles, dreams from his memories, recall as a process, dream–reality confusion, nightmares | COMPLETED | (this commit) | [FELIX-DREAMS.md](FELIX-DREAMS.md); Experiments R, Q, N support |
| Batch 6: 6.2–6.8 events, World Persona, contract, context, validation, budget, model turns | COMPLETED | (this commit) | [FELIX-WORLD.md](FELIX-WORLD.md) §10; 6.1 measured (no 7th slot: the turn-taking instead); **6.9 ablation script ready, not yet run to completion** |
| Batch 10: 10.1–10.6 life story, questions, counterfactuals, monitor v2, strategies, typing; fear propagation | COMPLETED | (this commit) | [FELIX-COGNITION-10.md](FELIX-COGNITION-10.md); L, V, Y, O support; U doesn't (questions too rare) |
| 10.7 Revising the core from Experiment H | NOT STARTED | — | heavy run; needs a quiet moment and approval |
| Batch 7: 7.1–7.4 LIFE as the world's window, translation cache, read-only | COMPLETED | (this commit) | [FELIX-LIFE-APP.md](FELIX-LIFE-APP.md); relay redeploy needed |
| Batch 8: 8.1–8.4 body, illness, skills, body patterns | COMPLETED | (this commit) | [FELIX-BODY.md](FELIX-BODY.md); Experiment W supports |
| Batch 9: 9.1–9.4 simulated computer | COMPLETED (design to review) | (this commit) | [FELIX-COMPUTER.md](FELIX-COMPUTER.md) |
| Batches 3–15 | NOT STARTED | — | order: FELIX-PHASE-0.md §7, batches as agreed |
