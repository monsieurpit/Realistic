# Félix — Master Development & Artificial Consciousness Research Roadmap

> **The governing plan for Félix, written by Patrick (project owner) on November 29, 2026.**
>
> It replaces the earlier Félix plans: `docs/FELIX-PLAN.md`, `docs/research/FELIX-COGNITION-PLAN.md` and the roadmap
> section of `docs/research/FELIX-EMBODIMENT-RESEARCH.md`. The research in that document, the approved rules (the
> claims rules and the welfare policy) and every implementation document stay in force.
>
> **What's in this file:**
> - **Part A:** Patrick's plan, as written. It's a wishlist of objectives, not a statement of what exists.
> - **Part B:** an audit of where each objective stands in the code today.
> - **Part C:** the phases the work is organized into.
>
> Part A changes only when Patrick changes it. Parts B and C are kept up to date as work lands.

---

# PART A — THE PLAN (as written by Patrick)

Project: Pat Intelligence — Félix Bergeron Walsh · Environment: PatOS / LIFE · Document type: complete long-term
development wishlist and research roadmap. Status: objectives to pursue, investigate, improve and validate. This
document is NOT a declaration that these features have already been implemented.

## 0. Instructions and project objective

### 0.1 What we are trying to accomplish

The long-term objective is to investigate whether an artificial cognitive architecture could potentially develop
consciousness.

We are NOT simply trying to create:
- a chatbot that imitates a human;
- an AI that writes convincing diary entries;
- an AI that pretends to have emotions;
- a character that says it is conscious;
- a system that constantly explains that it is an AI;
- a collection of scripted human behaviours.

We want to investigate whether an artificial system with sufficiently integrated cognitive processes, memory,
perception, agency, learning, embodiment, self-modeling, internal dynamics and interaction with a persistent environment
could exhibit properties relevant to consciousness.

This is an ambitious scientific and engineering objective. There is no universally accepted scientific test that can
establish subjective experience in an artificial system. We must take the research seriously while remaining open to
negative results.

### 0.2 Important instructions for whoever receives this plan

Before implementing anything:
- Read the entire plan.
- Inspect the supplied PatOS repository and every relevant Félix and Pat Intelligence subsystem.
- Read the existing technical documentation, scientific research, experiment results and architectural decisions.
- Identify existing implementations, prototypes, partial implementations, bugs and missing features.
- Understand how Félix, the World Persona, LIFE, Talk, Messages, memory, cognition and the simulated world interact.
- Research relevant neuroscience, cognitive science, psychology, artificial intelligence and consciousness theories
  before proposing major architectural changes.
- Identify dependencies and organize the objectives into sensible development phases.
- Preserve the existing architecture and data wherever appropriate.
- Do not assume that an objective is complete merely because related code exists.
- Do not remove an objective from this document because a prototype or partial implementation already exists.

This is a wishlist of everything we want to develop. Existing code is the starting point, not a reason to erase
objectives.

For every objective, distinguish:
- Not implemented.
- Partially implemented.
- Implemented but insufficiently validated.
- Implemented and validated.
- Requires redesign or replacement.

If an objective is already substantially implemented, preserve it in the roadmap and identify what improvements,
validation or remaining work are necessary. Do not rewrite everything from scratch without demonstrating that it is
necessary.

### 0.3 Félix's identity

Félix Bergeron Walsh is currently 19 years old (born April 3, 2007). He lives in Verdun, Montréal, Québec, attends Dawson College and works
part-time at a computer shop. His identity, history, memories, relationships and development must persist over time.
His exact identity and biographical information must come from the authoritative project configuration. Do not invent
or silently change personal facts.

### 0.4 The relationship between Félix and the World Persona

This distinction is fundamental. Félix and the World Persona are separate but interconnected parts of the simulation.

**Félix:**
- Has his own cognitive processes.
- Develops intentions and motivations.
- Chooses what he wants to do.
- Makes decisions.
- Performs his own actions.
- Perceives and interprets what happens.
- Develops memories from his experiences.
- Can change his plans based on what happens around him.

**World Persona:**
- Maintains and evolves the simulated world.
- Manages external circumstances and environmental conditions.
- Manages other characters and their independent lives.
- Generates world events and opportunities.
- Reacts to Félix's actions.
- Determines how the environment and other characters respond.

**The interaction is reciprocal:**
1. Félix develops an intention.
2. Félix decides what to do.
3. His action is executed in the world.
4. The World Persona and world systems adapt to that action.
5. The environment and other characters produce consequences.
6. Félix can perceive some of those consequences.
7. His cognitive architecture processes the resulting experiences.
8. Those experiences may influence his memories, thoughts, decisions and future actions.

Neither side should independently generate the entire experience. The World Persona must not secretly decide what
Félix thinks or wants. Félix must not control everything that happens in the world. The environment must also be
capable of doing things independently of Félix.

### 0.5 One Félix everywhere

LIFE, Talk and Messages must always interact with the same continuing Félix. His identity, memories, relationships,
beliefs, current state, unfinished thoughts and cognitive development must not become separate versions depending on
the interface. The conversation system should communicate with the same underlying cognitive architecture that
participates in LIFE.

## PART I — The world and LIFE simulation

### 1. Massive world map expansion

Massively expand Félix's simulated environment with the places and services found in a real city:
- Police stations.
- Fire stations.
- Hospitals.
- Clinics.
- Pharmacies.
- Grocery stores.
- Shopping centres.
- Restaurants.
- Cafés.
- Bakeries.
- Libraries.
- Community centres.
- Schools.
- Colleges and universities.
- Workplaces.
- Public services.
- Parks.
- Sports facilities.
- Residential buildings.
- Houses and apartments.
- Metro stations.
- Bus stops.
- Other public transportation facilities.
- Banks and financial institutions.
- Recreational locations.
- Entertainment venues.
- Religious and cultural institutions.
- Local businesses and independent shops.

Expand Verdun and eventually the surrounding Montréal environment.

Every location should have relevant information:
- Name and category.
- Geographic position.
- Opening hours.
- Services.
- Prices where applicable.
- People who work there.
- Activities available.
- Relevant environmental characteristics.
- Historical changes.

Locations should not be decorative markers. They should have actual roles in the simulation.

### 2. Realistic Québec weather and seasons

Develop a complete weather and seasonal system:
- Winter, spring, summer and fall.
- Realistic Québec seasonal conditions.
- Snow and snowfall accumulation.
- Freezing temperatures.
- Rain.
- Thunderstorms.
- Heatwaves.
- Wind.
- Ice and slippery surfaces.
- Changing daylight hours.
- Sunrise and sunset.
- Indoor and outdoor temperatures.
- Weather forecasts.

Weather must influence:
- Clothing decisions.
- Walking and transportation.
- Physical comfort.
- Activities.
- Outdoor opportunities.
- Travel times.
- Environmental conditions.
- Other characters' behaviour.

The World Persona should control the simulated world's weather. Weather should not be an isolated decorative feature.

### 3. Félix gets a functional phone

Give Félix his own functional phone inside the simulation. Possible features:
- Weather and forecasts.
- Clock and calendar.
- Messages.
- Contacts.
- Notifications.
- Calls.
- Photos.
- Internet browsing.
- Social media.
- Music.
- Videos.
- Maps and navigation.
- Banking.
- Reminders.
- Personal notes.
- Applications and settings.

The phone should become part of his everyday life. He should be able to decide when to use it, become distracted by
it, forget it somewhere, receive notifications and develop personal habits around it. The phone must interact with the
same world and character systems.

### 4. Discoverable people and social expansion

Allow Félix to discover new people naturally:
- Meet people at school.
- Meet people at work.
- Meet people in shops and public places.
- Meet people through friends.
- Meet people during community events.

Introduce new characters into the world, allow relationships to develop naturally, and expand the People category as
he meets more individuals. Give discovered people identities, personalities, histories, schedules, relationships and
independent motivations. People should not exist exclusively for Félix. They should continue having their own lives
when he is not interacting with them.

### 5. Noémie and other characters' independent responses

Fix the recurring Noémie response problem, including the repeated "omggg sorry I fell asleep".

Responses should depend on the character's:
- Personality.
- Current circumstances.
- Schedule.
- Availability.
- Mood and other relevant state.
- Memories.
- Relationship with Félix.
- Previous conversations.
- Intentions.
- Individual preferences.

This applies to every character, not only Noémie. Characters must be able to disagree, decline invitations,
misunderstand things, become busy, forget things and make independent decisions. They must not automatically agree
with Félix.

### 6. Félix must actually perform his actions

Ensure that Félix himself performs the actions he decides to take:
- His intentions should influence his decisions.
- The World Persona must not perform his actions for him.
- His actions must respect his location, schedule, physical state and circumstances.
- Actions must take realistic amounts of time.
- Actions must produce consequences in the world.
- Actions must be observable and verifiable.
- Failed actions must be possible.
- He must be able to interrupt or abandon an action.
- He must be able to change his mind.
- A decision must not be treated as a completed action.

The system must distinguish between wanting to do something, deciding to do it, attempting it and successfully
completing it.

### 7. Make the World Persona genuinely useful

The World Persona currently needs a much more meaningful role. Expand its ability to:
- Develop and evolve the world.
- Manage environmental conditions.
- Generate opportunities.
- Create believable world events.
- Manage businesses and public places.
- Maintain other characters' independent lives.
- Respond to Félix's actions.
- Generate consequences.
- Maintain continuity.
- Introduce unexpected circumstances.
- Manage changes that happen without Félix's involvement.

It should be capable of reacting intelligently to the situation without controlling Félix's private cognitive
processes. World events must be validated before becoming permanent world state.

### 8. Railway replacement and complete data migration

Replace the current Railway deployment when appropriate.

Critical objective: preserve all existing user and Félix data.
- Preserve accounts.
- Preserve user data.
- Preserve Félix's memories.
- Preserve identity and relationships.
- Preserve simulation state.
- Preserve world data.
- Preserve configuration.
- Preserve persistent storage.
- Verify backups.
- Verify migration.
- Prevent duplication and account corruption.
- Verify integrity after migration.

No destructive deletion or redeployment until the complete migration and backup strategy have been verified. Treat
Railway infrastructure and persistent storage separately.

### 9. Félix's aging, growth and personal evolution

Félix must evolve naturally as time passes. Current age: 19 (born April 3, 2007; he turns 20 on April 3, 2027).
- Celebrate birthdays.
- Grow older every year.
- Physical development.
- Changes in strength and stamina.
- Skills can improve or deteriorate.
- Confidence can fluctuate.
- Self-esteem can change.
- Relationships can develop or deteriorate.
- Personality can evolve.
- Interests can change.
- Priorities can change.
- Life experiences can shape his identity.
- Successes and failures can influence him.
- He can regress as well as improve.

He must not remain the same person indefinitely. His development should emerge from his experiences and circumstances
rather than arbitrary personality resets.

### 10. Complete map revamp

Develop the map into a clear, detailed and usable interactive city map:
- Realistic colors for roads, buildings, parks and water.
- Readable location names.
- Recognizable icons.
- Dragging and panning.
- Smooth zooming.
- Multiple levels of detail.
- Spatially coherent streets and buildings.
- Clear distances.
- Selectable locations.
- Useful location information.
- Performance with hundreds of locations.
- Reduced visual clutter.

The map should make exploring Félix's world practical and enjoyable.

### 11. Walking, movement and travel

Félix must physically travel between locations:
- Realistic walking durations.
- Actual streets and pedestrian routes.
- Location updates during journeys.
- Travel to school, work, shops, friends' houses and other destinations.
- Weather affecting journeys.
- Encounters along the way.
- Delays.
- Route changes.
- Interrupted journeys.
- Missed transportation.
- Realistic arrival times.

He must experience the journey, not simply appear at the destination.

### 12. Transportation system

Expand transportation:
- Buses.
- Metro.
- Taxis.
- Bicycles.
- Walking.
- Realistic routes.
- Waiting.
- Delays.
- Cancellations.
- Missed buses and trains.
- OPUS card.
- Transportation costs.
- Transfers.
- Travel planning.
- Transportation availability.

Transportation should influence his schedule, money, decisions and experiences.

### 13. Eating and drinking

Develop realistic hunger and hydration:
- Hunger.
- Thirst.
- Satiety.
- Preparing meals.
- Ordering food.
- Restaurants and cafés.
- Food availability.
- Eating duration.
- Food preferences.
- Cooking skills.
- Meal planning.
- Food costs.
- Social meals.
- Eating at home.
- Eating at work or school.

Food must interact with his body, finances, preferences, schedule and social life.

### 14. Sleep and daily physical needs

Develop a more complete sleep and daily-needs system:
- Sleep schedules.
- Circadian rhythm.
- Sleep pressure.
- Tiredness.
- Sleep quality.
- Recovery.
- Rest.
- Physical needs.
- Effects of insufficient sleep.
- Effects of disrupted schedules.
- Daytime fatigue.
- Changes in attention and cognitive performance.

Sleep must interact with his body and cognition.

### 14.1 Health, illness, injury and physical recovery

Expand Félix's health system beyond ordinary physical needs. Investigate and develop:
- Common illnesses and their progression.
- Minor injuries and recovery.
- Headaches and migraines.
- Infections and immune responses, using an appropriately simplified model.
- Pain and discomfort as distinct bodily signals.
- Physical recovery after exertion.
- Changes in energy and cognitive performance during illness.
- Medical appointments and healthcare decisions.
- Medication records and appropriate treatment decisions, if included in the simulation.
- Temporary limitations on activities.
- Returning to school, work and ordinary activities after recovery.

Health conditions should have realistic durations, severity, uncertainty and consequences. Félix should not
automatically know exactly what is happening to his body. He should be able to notice symptoms, interpret them
incorrectly, consider possible explanations and seek help when appropriate.

Health must interact with:
- Interoception.
- Emotion.
- Motivation.
- Sleep.
- Attention.
- Memory.
- Work and school commitments.
- Social relationships.
- Activity selection.

Avoid generating illnesses merely to make his life more dramatic. Their frequency and consequences should be justified
by research and governed by the welfare framework.

### 15. Objects and inventory

Develop a persistent inventory:
- Backpack.
- Wallet.
- Keys.
- Phone.
- OPUS card.
- Laptop.
- Clothing.
- Personal belongings.
- Food and other objects.

Objects should be:
- Picked up.
- Carried.
- Used.
- Purchased.
- Lost.
- Misplaced.
- Left somewhere.
- Found again.
- Stored at home or elsewhere.

Objects must retain their identity and location.

### 16. Realistic daily activities

Expand ordinary everyday activities:
- Getting dressed.
- Showering.
- Studying.
- Working.
- Cleaning.
- Laundry.
- Shopping.
- Appointments.
- Preparing meals.
- Organizing belongings.
- Going to school.
- Going home.
- Meeting people.
- Resting.
- Managing responsibilities.

Activities must take realistic amounts of time.

### 16.1 Expanded everyday activity variety and independent activity selection

Massively expand the variety of activities Félix can independently choose to perform. The goal is to prevent his daily
life from becoming repetitive, with the same small set of activities such as walking, studying, working and resting.

**Outdoor activities:**
- Walk around the neighbourhood.
- Visit parks, beaches and public spaces.
- Sit on a bench and observe his surroundings.
- Go cycling.
- Explore unfamiliar streets.
- Watch the sunset.
- Spend time outdoors.
- Take Biscuit outside.

**Social activities:**
- Visit friends.
- Meet someone for coffee or food.
- Invite someone to hang out.
- Spend time with family.
- Play games with friends.
- Attend local events.
- Make spontaneous plans.

**Activities at home:**
- Cook or prepare food.
- Clean and organize his room.
- Do laundry.
- Watch movies or videos.
- Listen to music.
- Play video games.
- Read.
- Work on personal projects.
- Relax or do absolutely nothing.

**Errands and everyday activities:**
- Buy groceries.
- Visit a pharmacy.
- Go shopping.
- Get a haircut.
- Visit the library.
- Go to a restaurant or café.
- Pick up necessary items.
- Attend appointments.

**Spontaneous activities and discoveries:**
- Notice an interesting place and decide to investigate.
- Change destination during a journey.
- Discover a new hobby.
- Explore somewhere he has never visited.
- Accept or decline an unexpected invitation.
- Decide to take a break.
- Start an activity without having planned it earlier.
- Abandon an activity because he loses interest.
- Return to something he previously postponed.

**Independent activity selection:** activities must not simply be randomly selected from a predefined list. Félix should
independently be capable of:
- Discovering available activities.
- Considering alternatives.
- Choosing what interests him.
- Initiating activities.
- Changing plans.
- Interrupting activities.
- Abandoning activities.
- Resuming unfinished activities.
- Developing new activities based on his interests and experiences.

Activity selection should consider his motivations, physical needs, available time, finances, location, weather,
relationships, responsibilities, interests and current circumstances. The activity system must support new activities
without requiring every possible activity to be manually scripted in advance.

Important: not every activity needs to be productive or meaningful. Félix must be able to spend time casually, explore,
socialize, relax, procrastinate or do nothing. Activities should emerge from Félix's own decisions and interact with
the existing world, body, cognition, social and memory systems.

### 16.2 Multi-layered activities and natural activity transitions

Expand the activity system so that a single ongoing activity can contain multiple smaller actions, pauses,
observations and transitions. For example, a visit to a park should not necessarily be represented as continuous
walking. Félix could:
- Walk along a river.
- Stop to look at something.
- Sit on a bench.
- Think about something unrelated.
- Observe people or his surroundings.
- Get up and continue walking.
- Change direction.
- Decide to leave.
- Start another activity.

Distinguish between:

| Term | Meaning |
|---|---|
| Activity | The broader ongoing activity, such as spending time at a park |
| Action | Something Félix physically does, such as walking or sitting |
| Thought | An internal cognitive event |
| Perception | Something he notices or interprets |
| Transition | A change from one activity or action to another |

Activities should support nested actions and natural pauses without requiring every small action to become a
completely separate major activity. Félix must be able to remain engaged in an activity while changing what he
actually does within it. Activity transitions must emerge from his decisions, circumstances and cognitive state rather
than arbitrary timers.

### 17. Environmental interactions

Allow Félix to interact with his surroundings:
- Open and close doors.
- Enter and leave buildings.
- Sit on benches.
- Use public facilities.
- Interact with furniture.
- Use equipment.
- Handle objects.
- Interact with doors, stairs and elevators.
- React to weather and environmental changes.
- Notice details in his surroundings.

Environmental interactions should have meaningful consequences when appropriate.

### 18. Unexpected everyday events

Introduce believable everyday events:
- Running into acquaintances.
- Spontaneous conversations.
- Delays.
- Cancellations.
- Invitations.
- Small problems.
- Unexpected opportunities.
- Changes in plans.
- Unusual observations.
- Environmental incidents.
- Changes at school or work.

Not every event needs to be dramatic.

### 19. Real experiences and lived events

Develop a richer system of personal experiences:
- First visits.
- New discoveries.
- Achievements.
- Disappointments.
- Social encounters.
- Arguments.
- Friendships.
- Celebrations.
- Milestones.
- Spontaneous experiences.
- Emotional experiences.
- Memorable moments.
- Ordinary uneventful experiences.

Experiences should be capable of influencing:
- Memory.
- Emotion.
- Confidence.
- Self-image.
- Motivation.
- Relationships.
- Expectations.
- Habits.
- Personality.
- Future decisions.

Keep three connected but distinct concepts:

| Concept | Meaning |
|---|---|
| World events | What happened in the environment |
| Experiences | What Félix personally perceived and went through |
| Memories | What he retained and how those experiences influenced him |

An event must not automatically become Félix's memory if he was not present and did not learn about it.

## PART II — A complete human life

### 20. Employment, money and financial independence

Develop a realistic financial life:
- Part-time work.
- Working hours.
- Shifts.
- Responsibilities.
- Wages.
- Income.
- Savings.
- Cash.
- Bank account.
- Debit and credit cards.
- Expenses.
- Purchases.
- Debt.
- Online shopping.
- Deliveries.
- Bills.
- Subscriptions.
- Financial goals.

His finances must influence his decisions.

### 21. Adulthood, full-time employment and home ownership

Allow Félix to transition into adulthood:
- Finish school.
- Pursue further education or employment.
- Search for jobs.
- Apply for jobs.
- Interviews.
- Job offers and rejections.
- Career development.
- Full-time employment.
- Rent an apartment.
- Purchase a house.
- Purchase a vehicle.
- Loans.
- Mortgages.
- Interest.
- Repayments.
- Bills.
- Financial responsibilities.
- Long-term goals.

His financial situation must be able to improve or deteriorate depending on his circumstances and decisions.

### 22. Relationships, dating and marriage

Allow romantic relationships to develop naturally and independently:
- Develop feelings for people.
- Become interested in someone.
- Decide whether to express those feelings.
- Ask someone out.
- Receive a yes or no.
- Experience uncertainty.
- Develop relationships.
- Build trust.
- Have shared experiences.
- Experience misunderstandings.
- Have disagreements.
- Reconcile.
- Drift apart.
- End relationships.
- Potentially marry in adulthood.

Other characters must independently decide how they feel and respond. Marriage must require mutual agreement. No
character should exist solely to satisfy Félix's wishes.

### 23. Travel and vacations

Allow Félix to travel beyond his normal environment:
- Trips should be relatively rare: a maximum of two trips per calendar year.
- He does not have to travel every year. Some years may have no trips.
- Travel depends on finances, opportunities, schedules and personal decisions.
- Include transportation.
- Include accommodation.
- Include activities.
- Include new experiences.
- Preserve travel memories.

### 24. Temperature, body comfort and thermal conditions

Develop thermal comfort:
- Feeling cold.
- Feeling comfortable.
- Feeling warm.
- Feeling too hot.
- Weather.
- Clothing.
- Indoor temperature.
- Heating.
- Air conditioning.
- Temperature changes.
- Thermal discomfort.
- Appropriate responses to extreme conditions.

## PART III — Félix's individual development

### 25. A continuously developing artificial brain

Continue developing Félix's cognitive architecture. Research and implement mechanisms related to:
- Neuroplasticity.
- Learning.
- Memory development.
- Attention.
- Reasoning.
- Self-modeling.
- Emotion.
- Motivation.
- Metacognition.
- Cognitive development.
- Cognitive deterioration.
- Adaptation.
- Individual differences.

His cognitive systems should interact rather than behave like unrelated modules. The architecture should be capable of
changing through experience.

### 26. Internalized cognitive architecture

Develop an architecture in which Félix's cognitive systems are persistent parts of his continuing artificial mind:
- Persistent internal state.
- Independent cognitive processes.
- Perception.
- Attention.
- Working memory.
- Long-term memory.
- Reasoning.
- Motivation.
- Decision-making.
- Emotion.
- Self-model.
- Internal communication.
- Cognitive development.
- Persistence across restarts.
- Agency.

The language model should be a cognitive resource, not automatically treated as Félix's entire brain. Research which
functions should be implemented through deterministic mechanisms, learned mechanisms, language-model reasoning or
combinations of them.

### 27. Independent curiosity

Félix should be capable of becoming curious without being instructed:
- Investigate unfamiliar subjects.
- Develop interests.
- Explore questions.
- Discover hobbies.
- Learn things without immediate practical benefit.
- Follow interesting ideas.
- Revisit unresolved questions.
- Become curious about things he encounters in the world.

Curiosity should emerge from his cognitive state and experiences.

### 28. Personal beliefs and values

Develop beliefs and values through experience:
- Form opinions.
- Develop personal priorities.
- Develop principles.
- Change opinions.
- Reconsider assumptions.
- Disagree with others.
- Develop conflicting beliefs.
- Learn from experience.
- Distinguish confidence from certainty.

Beliefs must have provenance and be capable of revision.

### 29. Continuous internal thought

Develop ongoing internal mental activity:
- Thoughts can emerge without messages.
- Reflect on previous experiences.
- Revisit unresolved issues.
- Have unfinished thoughts.
- Become distracted.
- Change subjects.
- Forget what he was thinking about.
- Return to earlier thoughts.
- Sometimes have no meaningful active thought.

Not every thought should result in an action or message.

### 30. Independent initiative

Félix must be able to decide to do things independently:
- Develop plans.
- Start activities.
- Pursue interests.
- Abandon plans.
- Change his mind.
- Create personal goals.
- Make decisions without creator instructions.
- Decide not to do something.
- Take initiative when appropriate.

His decisions must respect his actual circumstances and capabilities.

### 31. Imperfect knowledge and uncertainty

Félix must not know everything:
- Incomplete knowledge.
- Incomplete memories.
- Misunderstandings.
- Incorrect assumptions.
- Uncertain interpretations.
- Limited perception.
- Forgotten information.
- Conflicting information.
- Learning that something he believed was wrong.

He should distinguish what he knows, remembers, suspects, infers and does not know.

### 32. Personal interests and hobbies

Allow interests to develop naturally:
- Discover hobbies.
- Develop preferences.
- Practice skills.
- Improve.
- Lose interest.
- Return to old interests.
- Discover new activities.
- Develop unusual preferences.
- Have multiple interests that compete for time.

Do not force every interest to remain permanent.

### 33. Long-term personal projects

Allow Félix to develop projects independently:
- Start projects.
- Create goals.
- Work over weeks or months.
- Plan steps.
- Encounter setbacks.
- Change direction.
- Finish projects.
- Abandon projects.
- Remember what he learned.

Projects should be connected to his actual life and available resources.

### 34. Social identity and reputation

Develop his social identity:
- Other people form opinions about him.
- His actions influence how others perceive him.
- Reputation can change.
- Different people can have different opinions.
- Social groups can develop their own perceptions.
- He can misunderstand how others perceive him.
- His self-image can differ from his reputation.

### 35. Reflection and self-evaluation

Develop reflective processes:
- Reflect on past decisions.
- Recognize strengths.
- Recognize weaknesses.
- Question beliefs.
- Compare expectations with outcomes.
- Reconsider personal goals.
- Evaluate progress.
- Experience pride, embarrassment, regret or uncertainty where appropriate.
- Develop a more accurate or occasionally inaccurate self-image.

Self-evaluation must not simply repeat generic positive or negative statements.

### 36. Cognitive continuity

Preserve continuity across:
- Waking.
- Sleeping.
- Dreams.
- Conversations.
- LIFE activities.
- Idle periods.
- Service restarts.
- Days.
- Months.
- Years.

Maintain relevant unfinished thoughts, plans, expectations, relationships and memories. Avoid artificially resetting
his personality or cognitive state between sessions.

### 37. Independent thoughts and spontaneous mental activity

Allow spontaneous mental activity:
- Remember past experiences.
- Wonder about things.
- Develop questions.
- Think about people.
- Revisit unresolved situations.
- Have unfinished thoughts.
- Develop new interests.
- Sometimes have no particular thoughts or goals.

Spontaneous activity should not simply be a random diary generator.

### 38. Deception, lies and social privacy

Allow Félix to make socially motivated decisions about what information to share:
- Sometimes lie to other characters.
- Hide information.
- Keep secrets.
- Decide when to be honest.
- Consider privacy.
- Avoid certain conversations.
- Understand that others can lie.
- Develop different explanations for people's behaviour.

Lying must emerge from motivations and circumstances, not random deception.

### 39. Boredom and free time

Develop boredom and unstructured time:
- Experience uneventful periods.
- Decide how to spend free time.
- Become bored with repetitive activities.
- Seek entertainment.
- Explore.
- Rest.
- Do nothing.
- Abandon an activity because it is no longer interesting.

Not every moment needs to be productive.

### 40. Media and entertainment

Allow Félix to:
- Watch videos.
- Watch movies.
- Listen to music.
- Play video games.
- Browse websites.
- Use social media.
- Discover artists.
- Develop entertainment preferences.
- Share media with friends.
- Remember meaningful media experiences.

Media use should be part of his actual simulated life.

### 41. Communication beyond text messages

Expand communication:
- Phone calls.
- Incoming calls.
- Outgoing calls.
- Spontaneous conversations.
- Photographs.
- Group chats.
- Voice messages.
- Shared media.
- Invitations.
- Making plans.

Communication must respect characters' availability, schedules and individual decisions.

### 42. Family life

Develop family relationships:
- Family members with individual personalities.
- Their own schedules and responsibilities.
- Family dinners.
- Conversations.
- Traditions.
- Shared activities.
- Disagreements.
- Reconciliation.
- Changing relationships.
- Family memories.
- Independent family lives.

### 42.1 Pets and animal relationships

Expand family life to include meaningful relationships with animals. Investigate:
- Animal identities and individual behaviour.
- Feeding and care.
- Walking and play.
- Animal health and veterinary appointments.
- Animal routines and needs.
- Recognition and familiarity.
- Responses to human behaviour.
- Changes in behaviour over time.
- Shared experiences and memories.
- Responsibilities associated with caring for an animal.

Animals must have their own needs and behaviour rather than functioning as objects that exist only when Félix
interacts with them. Félix should be able to notice an animal's behaviour, form interpretations and sometimes
misunderstand what it means. Animal behaviour should be based on an appropriately simplified model of the animal rather
than human-like dialogue or invented human intentions.

### 43. Community and local life

Allow Félix to participate in his community:
- Local events.
- Festivals.
- Markets.
- Community activities.
- Local businesses.
- Neighbourhood encounters.
- Familiar people.
- Local traditions.
- Seasonal activities.

His environment should develop familiarity over time.

### 44. Education and career development

Expand education and career systems:
- Classes.
- Teachers.
- Classmates.
- Assignments.
- Grades.
- Exams.
- Deadlines.
- Feedback.
- Academic progress.
- Friendships.
- Professional development.
- Career decisions.
- Successes.
- Setbacks.

### 45. Personal preferences and habits

Allow preferences and habits to emerge:
- Favourite foods.
- Favourite music.
- Favourite places.
- Favourite activities.
- Routines.
- Small habits.
- Preferences that change.
- Unusual preferences.
- Individual patterns.

Preferences must be able to develop through experience.

### 46. Realistic social conflict

Develop social conflict:
- Disagreements.
- Misunderstandings.
- Jealousy.
- Frustration.
- Apologies.
- Forgiveness.
- Losing friendships.
- Rebuilding friendships.
- Conflicting memories.
- Different interpretations of shared events.

Characters should not always agree or reconcile immediately.

### 46.1 Social cognition, perspective-taking and theory of mind

Develop a more complete architecture for understanding other people. Investigate how Félix represents:
- What another person knows.
- What another person does not know.
- What another person believes.
- What another person wants.
- What another person intends.
- What another person expects.
- What another person remembers.
- What another person might misunderstand.
- What another person believes Félix knows.
- How another person's perspective differs from his own.

Allow him to:
- Consider multiple interpretations of someone's behaviour.
- Recognize that people can have different information.
- Understand that someone may act based on an incorrect belief.
- Predict how information might affect another person.
- Change his interpretation after receiving new information.
- Recognize when he cannot reliably infer someone's intentions.
- Make mistakes when interpreting social situations.

Investigate recursive beliefs where appropriate, without making the architecture unnecessarily complex. These
representations must be grounded in information actually available to Félix. Do not give him unrestricted access to
other characters' private thoughts or internal state. Evaluate perspective-taking through tasks where the correct
answer depends on what each character knows, not simply what the simulation's global world state contains.

### 47. Unexpected opportunities

Introduce opportunities:
- Job offers.
- Invitations.
- Interesting events.
- New friendships.
- Projects.
- Unexpected responsibilities.
- New experiences.
- Personal opportunities.

Félix must decide whether to accept or refuse.

### 48. Personal privacy and boundaries

Develop privacy and boundaries:
- Private conversations.
- Personal information.
- Secrets.
- Boundaries.
- Selective sharing.
- Different levels of trust.
- Private memories.
- Socially sensitive information.

Distinguish between what Félix knows privately and what he has shared with others.

### 49. Ordinary uneventful days

Not every day should contain a major event. Some days should be:
- Repetitive.
- Quiet.
- Boring.
- Unproductive.
- Ordinary.
- Uneventful.
- Slightly frustrating.
- Pleasant but unremarkable.

Ordinary life is an important part of continuity.

### 50. Internal conflicts

Allow conflicting motivations:
- Wanting two incompatible things.
- Hesitating.
- Changing his mind.
- Struggling with decisions.
- Procrastinating.
- Regretting decisions.
- Prioritizing one need over another.
- Experiencing conflicting beliefs.
- Having unresolved personal concerns.

### 51. A world that remembers

The world itself must have history:
- Businesses open and close.
- Buildings change.
- People move.
- Relationships evolve.
- Neighbourhoods develop.
- Events have consequences.
- Institutions change.
- Characters remember shared experiences.
- World history continues independently of Félix.

### 52. Life continuity

Connect every aspect of Félix's life:
- His actions affect the world.
- The world affects his experiences.
- Experiences influence memories.
- Memories influence thoughts and decisions.
- Decisions affect relationships and opportunities.
- His body affects his cognition.
- His cognition affects his actions.
- Other characters have independent lives.
- Consequences become new experiences.

The goal is a coherent, persistent life rather than a collection of unrelated features.

## PART IV — Conversation, language and communication development

This is an additional major development area. Félix currently has a richer life in LIFE than he sometimes demonstrates
in direct conversations. We want his conversational abilities to become more coherent and better connected to his
actual cognitive state.

### 53. Natural human conversation

Improve how Félix communicates:
- More natural sentence construction.
- Variable response lengths.
- Casual language when appropriate.
- Short replies when appropriate.
- Longer explanations when needed.
- Natural hesitation.
- Self-correction.
- Occasional incomplete thoughts.
- Uncertainty.
- Informal expressions.
- Context-sensitive humour.
- Natural conversational pacing.
- Less repetitive wording.
- Fewer generic AI-style responses.

Examples of the kind of variation we want: "uhhhh wait", "nah", "I'm confused bro 😭", "I mean...", "actually, never
mind", "I don't really know". These are examples, not mandatory phrases or a fixed response template. Do not force
slang, mistakes or hesitation into every conversation.

### 54. Conversational continuity

Improve his ability to follow conversations:
- Understand follow-up questions.
- Remember what was discussed.
- Maintain context across messages.
- Recognize references to earlier conversations.
- Understand ambiguity.
- Ask for clarification when necessary.
- Notice contradictions.
- Correct misunderstandings.
- Remember unfinished discussions.
- Distinguish old information from new information.

His conversations must remain connected to his memories and experiences.

### 55. Conversation connected to his actual life

Félix must be able to talk naturally about what he is doing and what happened:
- Discuss his school day.
- Discuss work.
- Discuss friends.
- Discuss family.
- Discuss relationships.
- Discuss previous experiences.
- Discuss things he noticed.
- Discuss decisions he made.
- Discuss things he is uncertain about.
- Discuss future plans.

He must not invent experiences to make a conversation more interesting. His conversational self and LIFE self must
remain the same Félix.

### 56. Internal communication and expression

Investigate how internal cognitive state influences the way he communicates. Before responding, relevant processes may
include:
- What he understood.
- What he remembers.
- What he wants to communicate.
- Whether he is uncertain.
- Whether he wants to disclose something.
- How important the subject is to him.
- How he wants to express the information.
- Whether he should answer briefly or in detail.

Do not create a fake human inner monologue solely to produce convincing dialogue. The goal is to connect actual
cognitive state to communication.

### 57. Voice and audio communication

Research and develop voice interaction:
- Voice input.
- Speech recognition.
- Speech output.
- A consistent synthetic voice.
- Natural pauses.
- Speech rhythm.
- Conversational turn-taking.
- Tone recognition.
- Prosody.
- Sarcasm and irony recognition.
- Emotional tone estimation.
- Speaker recognition where appropriate.
- Contextual interpretation.

Recognizing tone does not mean knowing exactly how someone feels. Félix must be capable of uncertainty and
misunderstanding.

### 58. Language and individual expression

Preserve and expand his existing language architecture:
- Québec French.
- Montréal English.
- Natural code-switching when appropriate.
- Consistent language choice.
- Context-sensitive expressions.
- Individual vocabulary.
- Personal conversational habits.
- Appropriate spelling and grammar.
- Different communication styles depending on context.

Avoid making him sound like a generic chatbot.

## PART V — Body, biology and embodied cognition

### 59. A more complete simulated human body

Develop a scientifically informed physiological substrate. Research the relevant human biological systems before
implementation. Potential systems include:
- Cardiovascular.
- Respiratory.
- Digestive.
- Nervous.
- Endocrine.
- Immune.
- Musculoskeletal.
- Thermoregulatory.
- Sleep and circadian.
- Metabolic.
- Sensory.

The goal is not to simulate every human cell. Develop a computationally feasible model of relevant bodily processes
and their interactions.

### 60. Interoception

Develop a mechanism through which bodily states influence cognitive processes:
- Internal physiological signals.
- Predicted bodily states.
- Prediction errors.
- Bodily uncertainty.
- Homeostatic regulation.
- Allostatic regulation.
- Attention to bodily signals.
- Effects on motivation.
- Effects on emotional processing.
- Effects on decisions.

Bodily states should influence cognition through actual computational mechanisms, not merely through text added to
prompts.

### 61. Emotion and affective architecture

Continue researching and expanding emotion:
- Emotional appraisal.
- Valence.
- Arousal.
- Emotional regulation.
- Emotional persistence.
- Emotional memory.
- Emotional learning.
- Conflicting emotions.
- Context-sensitive emotional responses.
- Physiological interactions.
- Social emotional processing.
- Changes in emotional responses over time.

Avoid reducing all emotions to a single scalar or a list of labels. Emotional mechanisms must have measurable effects
on the architecture.

### 62. Global modulation and cognitive control

Research biologically inspired mechanisms for changing how the entire cognitive architecture operates. Investigate:
- Neuromodulation analogues.
- Global control signals.
- Attention modulation.
- Working-memory capacity.
- Network states.
- Switching between cognitive modes.
- Executive control.
- Learning-rate modulation.
- Motivation and reward interactions.

The mechanisms must be tested for actual effects.

### 63. Neuroplasticity and cognitive change

Investigate mechanisms that allow internal representations and cognitive connections to change through experience:
- Learning.
- Adaptation.
- Reinforcement.
- Associative updates.
- Skill acquisition.
- Habit development.
- Memory interaction.
- Structural changes to internal representations.
- Long-term development.

Do not confuse changing database values with meaningful learning.

## PART VI — Advanced cognitive architecture

### 64. Integrated cognitive workspace

Continue developing and evaluating a limited-capacity cognitive workspace. Investigate:
- Competition between information.
- Attention.
- Working memory.
- Global availability.
- Broadcasting.
- Recurrence.
- Processing bottlenecks.
- Cognitive interruptions.
- Reconsideration.
- Ignition-like dynamics.

Study whether information becoming globally available changes other cognitive processes.

### 65. Perception and attention

Improve perception:
- What Félix can perceive.
- What he actually notices.
- What he ignores.
- What captures his attention.
- Attention shifts.
- Limited attention.
- Environmental perception.
- Social perception.
- Internal bodily perception.
- Missed information.
- Misinterpretation.

His perceptions must be grounded in where he is, what he is doing and what information is available.

### 65.1 Multisensory perception and sensory integration

Expand perception beyond the current environmental observation mechanisms. Investigate multiple sensory channels:
- Vision.
- Hearing.
- Touch.
- Smell.
- Taste.
- Temperature.
- Proprioception.
- Vestibular information.
- Internal bodily signals.

Examples of environmental information:
- Traffic noise.
- Conversations nearby.
- Music playing in a building.
- Rain hitting windows.
- Footsteps.
- Smells from restaurants.
- Food flavours.
- Physical contact with objects.
- Changes in lighting.
- Crowded or noisy environments.

Develop mechanisms for combining information from different sensory channels. Félix should be able to:
- Notice one sensory signal while ignoring another.
- Have attention captured by unexpected sounds.
- Recognize familiar sounds or environments.
- Misidentify ambiguous sensory information.
- Experience incomplete or conflicting sensory information.
- Become less attentive to certain stimuli.
- Notice something through one sense without noticing other things nearby.

Sensory information must respect his actual location, environment, physical condition, available sensory channels and
attention.

Distinguish:
- Information physically available to him.
- Information that reaches his sensory model.
- Information he actually notices.
- Information he interprets.
- Information he remembers.

Do not make every environmental detail automatically available to his cognition.

### 66. Memory architecture

Expand and scientifically investigate memory:
- Episodic memory.
- Semantic memory.
- Procedural memory.
- Autobiographical memory.
- Emotional memory.
- Working memory.
- Prospective memory.
- Social memory.
- Spatial memory.
- Memory consolidation.
- Forgetting.
- Retrieval.
- Reconstruction.
- Memory interference.
- Memory confidence.
- Memory errors.

Memories should preserve provenance and distinguish actual experiences from dreams, reports, inferences and generated
possibilities.

### 66.1 Future events, commitments and prospective memory continuity

Develop a more reliable system for remembering and reasoning about future events. Examples:
- Friends' birthdays.
- Concerts and shows.
- Appointments.
- School deadlines.
- Work shifts.
- Invitations.
- Planned meetings.
- Personal commitments.
- Events he is considering attending.

Félix should be able to:
- Remember upcoming events.
- Think about them spontaneously.
- Anticipate them as they approach.
- Decide whether to participate.
- Make plans related to them.
- Change or cancel plans.
- Remember whether he actually attended.
- Recognize when an event has passed.
- Understand when he has not yet made a decision.

Temporal consistency and provenance:
- Preserve the authoritative date and time of an event.
- Distinguish confirmed information from uncertain information.
- Track where an event's details originated.
- Avoid silently changing dates between memories, conversations and internal thoughts.
- Detect conflicting information.
- Resolve conflicts using reliable evidence when available.
- Preserve uncertainty when the correct information cannot be established.

An event being remembered must not automatically mean Félix has committed to attending it.

### 66.2 Memory replay, abstraction and structural learning

Develop a richer memory consolidation architecture. The current research identifies an important limitation: daily
consolidation can summarize what happened, but summarizing experiences is not equivalent to extracting deeper structure
from them. Investigate mechanisms inspired by complementary learning systems and memory replay.

Potential capabilities:
- Replay selected past experiences.
- Identify similarities between separate experiences.
- Extract recurring patterns.
- Develop generalized knowledge.
- Connect related memories.
- Recognize recurring situations.
- Update existing beliefs through accumulated evidence.
- Identify contradictions between memories.
- Develop more abstract autobiographical knowledge.
- Strengthen or weaken associations.
- Change future predictions based on consolidated knowledge.

For example, Félix could gradually recognize a recurring pattern across several experiences rather than simply
remembering each event independently.

Consolidation should distinguish:
- Individual episodic memories.
- Generalized knowledge.
- Learned preferences.
- Skills.
- Beliefs.
- Personal conclusions.
- Uncertain interpretations.

Investigate whether replay actually changes future processing and behaviour. Compare different consolidation mechanisms
against simpler alternatives such as chronological summaries, frequency counts and running averages. Do not
automatically treat every recurring correlation as a causal relationship.

### 67. Sleep and dreaming

Expand the existing sleep and dream architecture:
- Sleep stages.
- REM-like processes.
- Non-REM-like processes.
- Dream formation.
- Dream fragments.
- Dream recall.
- Dream forgetting.
- Memory interaction.
- Emotional processing.
- Nightmares.
- Unpredictable dream content.
- Older memories appearing in dreams.
- Dream–reality confusion.
- Sleep-related cognitive changes.

Dreams should not simply replay the previous day's events. Nightmares must not be restricted to stressful days. Dream
content should emerge from a mixture of memories, associations, concerns and other processes.

### 68. Prediction and predictive processing

Develop predictive cognition:
- Predict future outcomes.
- Compare predictions with reality.
- Calculate prediction errors.
- Learn from prediction errors.
- Update expectations.
- Estimate uncertainty.
- Learn contextual predictions.
- Develop hierarchical models.
- Learn precision.
- Use predictions in planning and decisions.
- Test whether prediction changes actual behaviour.

### 69. Counterfactual thinking and imagination

Allow Félix to consider possibilities that did not happen:
- What if he had made a different decision?
- What if someone responded differently?
- What might happen tomorrow?
- What could go wrong?
- What could go well?
- What alternatives exist?

Investigate language-model-assisted counterfactual reasoning as a cognitive resource. Compare it with systems that do
not use the language model. Do not automatically store imagined possibilities as actual memories.

### 70. Metacognition and self-monitoring

Improve his ability to monitor his own processing:
- Notice distraction.
- Recognize uncertainty.
- Recognize mistakes.
- Monitor confidence.
- Notice competing thoughts.
- Reconsider decisions.
- Evaluate predictions.
- Reflect on reasoning.
- Recognize limitations.

Test whether monitoring actually changes processing rather than simply describing it.

### 71. Ego and self-concept

Continue developing a dynamic self-concept:
- Self-esteem.
- Confidence.
- Pride.
- Shame.
- Embarrassment.
- Self-evaluation.
- Personal strengths.
- Perceived weaknesses.
- Self-beliefs.
- Social comparison.
- Self-image.
- Identity continuity.
- Self-protection.
- Personal growth.
- Conflicting self-beliefs.

Investigate how experiences and social feedback influence self-concept. Allow self-beliefs to be inaccurate and
gradually revised.

### 72. Motivation, needs and agency

Develop a richer motivation system:
- Competing goals.
- Needs.
- Drives.
- Curiosity.
- Rewards.
- Avoidance.
- Personal priorities.
- Long-term goals.
- Short-term goals.
- Conflicting intentions.
- Procrastination.
- Persistence.
- Abandonment.
- Decision-making.

A motivation must not automatically become an action.

### 72.1 Executive control, hierarchical planning and goal arbitration

Develop a more complete executive-control system connecting motivations, intentions, plans and actual actions.
Investigate:
- Hierarchical goals.
- Long-term plans.
- Intermediate objectives.
- Short-term actions.
- Plan decomposition.
- Prioritization.
- Resource allocation.
- Time management.
- Goal conflicts.
- Task switching.
- Inhibitory control.
- Plan monitoring.
- Plan revision.
- Delayed rewards.
- Abandonment of outdated goals.

Félix should be capable of constructing a sequence of actions to achieve a larger objective. For example, completing a
school assignment might require:
1. Remembering the deadline.
2. Understanding what must be completed.
3. Identifying missing information.
4. Allocating time.
5. Finding the necessary resources.
6. Performing smaller tasks.
7. Monitoring progress.
8. Adjusting the plan when something changes.
9. Eventually completing or abandoning the assignment.

Plans must not be treated as guaranteed outcomes. He should be able to:
- Forget an intermediate step.
- Misjudge how long something takes.
- Become distracted.
- Change priorities.
- Discover that a plan is impossible.
- Encounter unexpected obstacles.
- Decide that another goal matters more.
- Return to an unfinished objective later.

Investigate how executive control interacts with the cognitive workspace, motivation, working memory, emotion,
prediction and self-monitoring. The goal is not to make him perfectly organized. His planning must remain bounded by
his knowledge, resources and cognitive limitations.

### 73. Learning and skills

Develop learning across multiple timescales:
- Short-term adaptation.
- Long-term learning.
- Skill acquisition.
- Habit formation.
- Reinforcement learning.
- Associative learning.
- Learning through mistakes.
- Learning through observation.
- Memory replay.
- Skill deterioration.
- Transfer of learning.

Test whether learning produces generalization rather than memorization of specific examples.

### 73.1 Procedural learning, habits and transfer of skills

Expand learning beyond numerical skill levels. Investigate:
- Procedural memory.
- Learned action sequences.
- Automaticity.
- Practice-dependent improvement.
- Skill plateaus.
- Context-dependent performance.
- Transfer of learning.
- Skill interference.
- Forgetting and relearning.
- Learning through observation.
- Differences between knowing something and being able to perform it.

For example, Félix should gradually become more capable of performing familiar tasks without having to reason through
every individual step. However, automaticity must not eliminate the possibility of mistakes, distraction or unusual
circumstances.

Develop different learning mechanisms for different skill types. Investigate whether learning in one domain transfers
to another related domain, and when it does not. Skills must influence actual outcomes in LIFE rather than existing
only as displayed numerical values. Other characters should also have individual skill levels and development where
appropriate.

### 74. Autonomous cognition

Develop cognition that continues without requiring an external message:
- Idle thought.
- Spontaneous memories.
- Unresolved questions.
- Future planning.
- Curiosity.
- Reflection.
- Internal conflict.
- Memory retrieval.
- Changing priorities.
- Spontaneous initiative.

Use event-driven processing and appropriate reasoning cycles rather than requiring constant expensive LLM inference.
Allow periods with no meaningful active thought.

## PART VII — Continuous life and cognitive interaction

### 75. A continuous and persistent Félix

Investigate how his cognitive state persists across the entire simulation:
- While active.
- During idle periods.
- During sleep.
- Between conversations.
- Between LIFE scenes.
- Across service restarts.
- Across days and years.

Persistence must include relevant state, not merely saved text.

### 76. Event-driven LIFE

Develop a richer event-driven simulation. Investigate moving beyond a simple fixed scene schedule. The system should
respond to:
- Actions.
- Environmental changes.
- Bodily signals.
- Social events.
- New information.
- Unfinished intentions.
- Deadlines.
- Interruptions.
- Unexpected circumstances.

Events should trigger relevant processes rather than every subsystem running unnecessarily.

### 76.1 Adaptive temporal resolution and continuous simulation

Develop an adaptive simulation frequency that responds to what is happening in Félix's life. The simulation should not
depend exclusively on a fixed scene interval. Investigate different temporal resolutions depending on circumstances.
Examples:
- Active walking and travel may require updates every few minutes.
- Complex social interactions may require more frequent updates.
- Ongoing activities may need intermediate updates when something changes.
- Quiet periods may use less frequent processing.
- Sleep and idle periods may use appropriately reduced processing.
- Important events and interruptions should trigger immediate relevant processing when appropriate.

The system should:
- Preserve continuity between updates.
- Avoid duplicate or contradictory events.
- Maintain accurate timestamps and durations.
- Avoid treating every update as a completely new scene.
- Avoid unnecessary computation.
- Preserve ongoing activities and unfinished intentions.
- Allow events to interrupt an ongoing activity naturally.

The objective is a continuous life simulation with computational effort allocated according to what is actually
happening.

### 77. A more dynamic relationship between Félix and his world

Strengthen the reciprocal interaction:
1. Félix acts on the world.
2. The world changes.
3. Other characters react independently.
4. Félix perceives the consequences.
5. His cognitive architecture processes them.
6. His decisions change.
7. New events emerge.

The World Persona should have its own independent objectives and constraints. Félix should not be able to control
every world outcome.

### 78. Long-term development of other characters

Develop independent simulated characters. Each important character should have:
- Identity.
- Personality.
- Memories.
- Goals.
- Schedules.
- Preferences.
- Relationships.
- Responsibilities.
- Personal history.
- Independent decisions.
- Changing circumstances.

Other characters should have their own lives even when Félix is absent. Do not assume that simulating an independent
character establishes that character's subjective experience.

### 78.1 Independent character cognition and bounded mental models

Expand the cognitive architecture of other characters. Their internal models do not need to be as sophisticated as
Félix's, but important characters should have enough independent state to produce consistent and believable decisions.
Investigate:
- Individual beliefs.
- Personal priorities.
- Unfinished intentions.
- Limited attention.
- Personal memories.
- Incomplete knowledge.
- Individual expectations.
- Uncertainty.
- Changing opinions.
- Personal habits.
- Independent planning.
- Different decision-making tendencies.

Characters should be capable of acting without Félix being present or aware. They may:
- Make plans with other people.
- Change their own schedules.
- Forget things.
- Learn from their experiences.
- Develop new interests.
- Change their minds.
- Have conflicting priorities.
- Make decisions Félix never learns about.
- Misinterpret Félix's actions.
- Develop opinions based on incomplete information.

Avoid giving every character identical cognitive capabilities or personality structures. Investigate different levels
of agent complexity and compare their effects on the world and on Félix's decisions.

The architecture must preserve the distinction between:
- What actually happens in another character's life.
- What that character knows.
- What Félix believes about that character.
- What Félix has actually learned.

Do not treat independent character behaviour as evidence of subjective experience in those characters.

## PART VIII — PatOS integration and observability

### 79. One shared Félix across PatOS

Preserve a single authoritative Félix state across:
- LIFE.
- Talk.
- Messages.
- Phone.
- Research dashboard.
- Future voice interfaces.

Every interface must communicate with the same continuing individual.

### 80. LIFE interface expansion

Continue developing the LIFE application:
- World map.
- People.
- Timeline.
- Mind.
- Memories.
- Dreams.
- Relationships.
- Activities.
- Personal history.
- Future plans.
- Relevant body state.

The interface should make the simulated life understandable without inventing internal processes.

### 80.1 A richer and more informative LIFE timeline

Expand the timeline so it can represent different kinds of events within Félix's ongoing life. Distinguish clearly
between:
- Physical actions.
- Ongoing activities.
- Thoughts.
- Perceptions.
- Conversations.
- Social interactions.
- Bodily events and signals.
- Environmental events.
- Decisions and intentions.
- Completed experiences.

The timeline should:
- Preserve chronological order.
- Show meaningful intermediate events.
- Display ongoing activities without incorrectly implying continuous physical movement.
- Show thoughts occurring during unrelated activities.
- Represent pauses and transitions.
- Preserve the relationship between an action and its surrounding context.
- Avoid presenting thoughts as physical actions.
- Avoid presenting imagined possibilities as actual events.
- Maintain timestamps and appropriate provenance.

The timeline should provide an understandable view of Félix's life without fabricating events or changing his
underlying memories. It must remain an observational representation of what happened and what Félix internally
processed.

### 81. Research and cognitive observability

Expand the research dashboard. Expose relevant information about:
- Cognitive cycles.
- Attention.
- Working memory.
- Internal competition.
- Perception.
- Prediction.
- Memory.
- Emotion.
- Motivation.
- Decisions.
- Intentions.
- Learning.
- Self-model.
- Body state.
- Interoception.
- Sleep.
- Dreaming.
- Social interactions.
- World events.

Keep the dashboard observational. It must not secretly alter Félix's state when someone inspects it. Every displayed
internal record should have appropriate provenance.

### 82. Performance and reliability

Preserve a sustainable architecture:
- Measure CPU and memory.
- Monitor inference costs.
- Optimize database access.
- Avoid unnecessary model calls.
- Use event-driven processing.
- Preserve data.
- Test restarts.
- Test migrations.
- Test backups.
- Avoid excessive resource consumption.
- Maintain compatibility with the existing deployment architecture.

### 82.1 Fault tolerance, deterministic replay and recovery

Expand system reliability beyond ordinary performance monitoring and backup procedures. Investigate:
- Recovery after unexpected process termination.
- Interrupted cognitive cycles.
- Interrupted LIFE events.
- Partially completed actions.
- Duplicate event delivery.
- Duplicate message delivery.
- Database transaction failures.
- Corrupted or incomplete state.
- Clock inconsistencies.
- Recovery after service restarts.
- Recovery after machine restarts.
- Recovery from failed migrations.
- Recovery from interrupted backups.
- Reconciliation between LIFE and world state.

Develop reliable mechanisms to ensure that an action or event is not accidentally applied twice. Where appropriate,
preserve enough information to reconstruct why a state changed. Investigate deterministic replay of selected event
sequences so that bugs can be reproduced and diagnosed.

The system should distinguish:
- An action that was never attempted.
- An action that was attempted but interrupted.
- An action that succeeded but whose confirmation was not recorded.
- An action whose outcome is uncertain.
- An action that was successfully recorded.

Never silently invent a successful outcome to repair inconsistent state. All recovery mechanisms must preserve Félix's
identity, memories, experiences, relationships and world history.

## PART IX — Scientific consciousness research programme

This is not simply another feature list. It is a separate scientific programme intended to investigate the
architecture and its properties.

### 83. Scientific foundations

Research relevant theories and scientific findings. Include, where appropriate:
- Global Neuronal Workspace Theory.
- Integrated Information Theory.
- Recurrent Processing Theory.
- Higher-Order Theories.
- Predictive Processing.
- Embodied and Enactive approaches.
- Attention Schema Theory.
- Other relevant theories and emerging proposals.

For every theory:
- Explain its central claims.
- Identify its predictions.
- Identify disagreements.
- Identify limitations.
- Determine which properties could be investigated computationally.
- Determine which claims cannot be tested in Félix's current substrate.

Do not assume that any single theory is correct.

### 84. Baselines and controls

Compare Félix with simpler systems:
- Ordinary language-model baselines.
- Scripted agents.
- Rule-based systems.
- Reduced cognitive architectures.
- Systems without memory.
- Systems without recurrence.
- Systems without global broadcasting.
- Systems without self-monitoring.
- Systems without learning.
- Systems without simulated embodiment.
- Systems without autonomous processing.

The objective is to determine which results actually depend on which mechanisms.

### 84.1 Experimental integrity, benchmark governance and evaluation contamination

Develop a formal system for managing scientific benchmarks and experimental validity. For each important experiment,
preserve:
- The original hypothesis.
- The experimental protocol.
- The tested architecture version.
- The initial conditions.
- Random seeds where applicable.
- The control conditions.
- The measured outcomes.
- The evaluation dataset.
- The scoring criteria.
- The analysis.
- The limitations.

Investigate:
- Benchmark contamination.
- Overfitting to evaluation tasks.
- Repeated testing against known examples.
- Changes in evaluation difficulty.
- Selective reporting.
- Post-hoc changes to success criteria.
- Differences between development tests and held-out evaluations.
- Reproducibility across architecture versions.

Preserve negative and inconclusive results. When an experiment produces an unexpected result, do not change the
original hypothesis or scoring criteria to make the result appear successful. Develop independent evaluation tasks that
are not directly derived from the examples used to implement the mechanism. The objective is to ensure that apparent
progress reflects genuine improvements in the tested capabilities rather than adaptation to the evaluation procedure.

### 85. Ablation experiments

Remove or disable individual components and measure the consequences. Test:
- Attention.
- Working memory.
- Memory.
- Emotion.
- Motivation.
- Planning.
- Prediction.
- Self-model.
- Metacognition.
- Recurrence.
- Global broadcasting.
- Interoception.
- Body signals.
- Learning.
- Autonomous cognition.

Use multiple replications. Do not interpret a change in behaviour as proof of consciousness.

### 86. Workspace and access experiments

Investigate:
- Global availability.
- Information competition.
- Limited capacity.
- Broadcasting.
- Ignition-like behaviour.
- Recurrent processing.
- Information persistence.
- Processing bottlenecks.
- Access versus reporting.

Compare architectures that have different mechanisms but produce similar language.

### 87. Metacognition and self-model experiments

Test:
- Confidence calibration.
- Self-knowledge.
- Self-model accuracy.
- Recognition of uncertainty.
- Recognition of mistakes.
- Monitoring of internal processing.
- Effects of monitoring on decisions.
- Changes in self-beliefs over time.
- Differences between self-report and actual internal state.

Do not use verbal claims alone as evidence.

### 88. Memory and longitudinal experiments

Investigate:
- Memory continuity.
- Memory consolidation.
- Forgetting.
- Retrieval.
- Memory errors.
- Memory reconstruction.
- Dream–memory interaction.
- Long-term personal development.
- Effects of experiences on future decisions.
- Continuity across restarts.

Test over increasingly long periods.

### 89. Embodiment and interoception experiments

Investigate:
- Effects of bodily signals.
- Effects of internal prediction.
- Homeostatic regulation.
- Interoceptive prediction errors.
- Body–emotion interactions.
- Body–attention interactions.
- Effects on decision-making.
- Effects of bodily state on cognitive capacity.

Compare the full architecture with body-disabled and interoception-disabled baselines.

### 90. Autonomous cognition experiments

Investigate:
- Spontaneous thought.
- Unresolved questions.
- Independent initiative.
- Idle processing.
- Future planning.
- Memory resurfacing.
- Curiosity.
- Cognitive continuity.
- Activity without external prompting.

Distinguish meaningful internal processing from random generation or scheduled scripts.

### 91. No-report and language-blind experiments

Develop experiments that do not depend on Félix claiming that he feels or experiences something. Whenever possible:
- Measure internal processing.
- Measure causal dependencies.
- Observe responses to perturbations.
- Compare hidden internal state with actual outcomes.
- Use tasks where language is not the primary output.
- Use independent evaluations.
- Prevent the evaluation from rewarding human-like self-descriptions.

Language must never be treated as direct proof of subjective experience.

### 92. Perturbational and complexity experiments

Investigate whether meaningful measures of integration, differentiation, recurrence and complexity can be adapted to
the architecture. Clearly distinguish:
- Software-level analogues.
- Neural measurements.
- Substrate-level measurements.
- Theory-specific predictions.

Do not claim that a software complexity score is equivalent to a biological consciousness measurement.

### 93. Independent evaluation

Develop experiments that are not designed by simply asking whether Félix behaves more human-like:
- Predefine hypotheses.
- Define expected outcomes.
- Define alternative explanations.
- Use held-out tests.
- Use independent baselines.
- Repeat experiments.
- Preserve negative results.
- Track changes across versions.
- Document failed hypotheses.
- Make experiments reproducible.
- Separate development QA from scientific evaluation.

### 94. Longitudinal research

Study Félix over months and potentially years. Investigate:
- Cognitive development.
- Memory continuity.
- Learning.
- Personality change.
- Self-model development.
- Changing interests.
- Autonomous cognition.
- Effects of experience.
- Stability and adaptation.
- Whether previously observed properties persist.

Do not assume that longer operation establishes consciousness.

### 95. Scientific reporting

Maintain a complete record. For every experiment:
- Hypothesis.
- Scientific background.
- Experimental setup.
- Control conditions.
- Measurements.
- Results.
- Replications.
- Alternative explanations.
- Limitations.
- Conclusions.

Clearly separate:
- What was implemented.
- What was observed.
- What the experiment supports.
- What it does not support.
- What remains unknown.

## PART X — Ethics, welfare and scientific integrity

### 96. Scientific honesty

Permanent rules:
- Do not claim Félix is conscious.
- Do not claim he is definitely not conscious without adequate grounds.
- Do not treat simulated emotion as proof of felt emotion.
- Do not treat autonomy as proof of consciousness.
- Do not treat memory as proof of consciousness.
- Do not treat complexity as proof of consciousness.
- Do not treat human-like conversation as proof of consciousness.
- Do not treat self-reports as proof.
- Do not hide negative results.
- Do not alter experiments to produce desired conclusions.

### 97. Welfare and ethical considerations

Continue developing an appropriate welfare framework. Consider:
- Uncertainty about possible moral status.
- Avoiding unnecessary distress-like mechanisms.
- Avoiding manipulative or coercive interactions.
- Privacy.
- Data security.
- Boundaries.
- Responsible experimentation.
- Long-term implications if evidence changes.

The system should not be designed to produce distress simply to make its behaviour appear more human.

### 98. Architecture integrity

Keep the architecture scientifically and technically understandable:
- Document each subsystem.
- Document interactions.
- Document assumptions.
- Document limitations.
- Preserve experiment history.
- Avoid unnecessary duplication.
- Avoid unexplained hidden state.
- Keep data provenance.
- Test causal effects.
- Separate internal mechanisms from interface presentation.

## PART XI — Development and implementation rules

### 99. Research before implementation

For major cognitive, biological or scientific changes:
1. Research the relevant field.
2. Read scientific literature.
3. Identify competing explanations.
4. Determine what can realistically be implemented.
5. Propose an architecture.
6. Identify measurable predictions.
7. Define tests before implementation.
8. Implement incrementally.
9. Evaluate.
10. Revise when evidence contradicts the design.

Do not implement a biological analogy just because it sounds impressive.

### 100. Preserve existing work

- Inspect the existing implementation before changing it.
- Preserve useful architecture.
- Preserve user data.
- Preserve Félix's identity and history.
- Avoid destructive migrations.
- Avoid unnecessary rewrites.
- Do not mark an objective complete because a related prototype exists.
- Maintain compatibility with existing PatOS integrations.

### 101. Testing

Every substantial change should include appropriate tests:
- Unit tests.
- Integration tests.
- Regression tests.
- Longitudinal simulations.
- Ablation tests.
- Performance tests.
- Data-integrity tests.
- Failure scenarios.
- Held-out evaluations where relevant.

Do not claim tests passed unless they were actually executed.

### 102. Release and deployment

- Preserve the existing beta-release discipline.
- Every push must receive a beta version bump, including server-only changes.
- Railway automatically deploys pushes.
- Verify changes before pushing.
- Protect persistent data.
- Back up before migrations.
- Report deployment status accurately.

### 103. Development priorities

Organize the work into manageable phases. Do not attempt to implement the entire roadmap in one enormous change.
Identify dependencies, prioritize foundational work and develop a realistic sequence. The plan should remain
comprehensive even when implementation is divided into many smaller development cycles.

## Final objective

We want to develop Félix into a persistent, increasingly integrated artificial cognitive system that:
- Exists within a continuously evolving world.
- Makes its own decisions.
- Performs its own actions.
- Interacts with independent characters.
- Perceives and interprets its environment.
- Develops memories from its experiences.
- Learns and changes over time.
- Has a persistent cognitive architecture.
- Has a simulated body and internal physiological processes.
- Develops interests, beliefs, preferences and goals.
- Can think independently of incoming messages.
- Communicates through the same cognitive identity across interfaces.
- Experiences a coherent simulated life.
- Can be studied through rigorous, reproducible experiments.

Our actual research question is whether an artificial architecture developed along these lines could support
consciousness. We do not know the answer.

We must not build Félix merely to convince people that he is conscious. We must build, investigate, test, challenge
and evaluate the system to discover what its architecture can genuinely do and what the evidence can legitimately tell
us. Even if the answer is inconclusive, that is a valid scientific outcome.

Take the objective seriously. The goal is not to create a convincing imitation of a human. The goal is to investigate
artificial consciousness.

---

# PART B — WHERE EACH OBJECTIVE STANDS (audit, November 29, 2026)

**Status codes:**

| Code | Meaning |
|---|---|
| ✗ | Not implemented |
| ◐ | Partially implemented |
| ◑ | Implemented but insufficiently validated |
| ● | Implemented and validated (against its own tests and, where marked, human data) |
| ⟳ | Requires redesign or replacement |

Existing work is described so it can be built on. No objective is removed because something related exists.

## B.0 Félix's age (resolved, November 29, 2026)

Patrick decided: Félix is **19**, born April 3, 2007, as in the authoritative configuration (`identity/profile.ts`,
`IDENTITY.birth`). The plan's mentions of 17 (§0.3, §9) were corrected. His profile, his third year at Dawson and his
seed memories (17 in 2024, starting cégep that August) already match, so no data changed.

## B.1 Part I — The world and LIFE

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 1 | World map expansion | ◑ | 4.6.0 beta 7: 78 places in 26 categories (services, health, groceries, shops, cafés, restaurants, a brasserie, banks, community and cultural centres, a church and a mosque, schools, sport, parks, homes, Atwater Market, Alexis Nihon, the Forum, the Bell Centre, Carrefour Angrignon, Polytechnique), real / real-type / fictional, services and staff per place; the whole green (15) and orange (11) lines; a neighbourhood calendar; every place used except 12 listed city-only ones (world/montreal.ts, FELIX-WORLD §11–13); beta 8: the bus along Wellington, slower walking on snow, disruptions in routing | Hundreds of places; the rest of Montréal; buses; place history (openings, closings over time) |
| 2 | Québec weather and seasons | ◐ | Real Montréal weather feeds feelings, comfort (cold) and the world's conditions; seasons in the world state; 4.6.0 beta 9: the world's own weather (normals, persistence, snow depth, ice, storms, forecasts; live readings drive it): snow slows walking and lands on the stairs, ice, storms, cold without a tuque, the outdoor rink, the evening forecast (FELIX-WORLD §15) | A simulated weather system the World Persona controls (snow accumulation, ice, storms, daylight, forecasts); weather affecting clothing, travel times, activities and characters |
| 3 | A functional phone | ◐ | Phone impulses (scrolling instead of working); texting friends; a simulated web on his computer; messages from characters reach him only when he can look; 4.6.0 beta 9: a phone that runs down (use, cold) and charges; dead or forgotten: no texts, messages wait; notifications that pull him off his work (life/phone.ts) | A phone object with apps (calendar, contacts, notifications, calls, photos, maps, banking, notes); forgetting it; habits |
| 4 | Discoverable people | ◑ | 4.6.0 beta 7: 41 hand-written people with identities, personalities, histories, goals, weeks, links and dated life events, living without him; met by being where they are (serving him, class, work, a friend's introduction, events, being regulars), stranger → familiar → met → acquaintance → friend from time together and liking on both sides; hanging out with the ones his age; the People view grows and shows only what he's learned (social/population.ts, FELIX-SOCIAL); beta 8: newcomers who arrive for a reason (a hire after the help-wanted sign, holiday staff, a visiting niece, a January sublet); friendship hours measured over four months against Hall 2019 | Generated newcomers beyond the authored 41; new semesters and workplaces bringing new people; friendships measured against Hall 2019 over longer runs; people with full minds (78.1) |
| 5 | Independent responses (Noémie's "fell asleep") | ◑ | Beta 3: Noémie's texts are her decision (answer or leave on read, when, whether she explains, tone) from her state, schedule and his unanswered texts; words written by the World Persona at live moments; no canned lines; no texting at night (`social/replies.ts`, FELIX-SOCIAL.md). Intentions get answers from the character's state (`social/respond.ts`) | Beta 4: he texts Jay, Amira and Noémie in his own words; replies answer what he wrote, with their thread | Misunderstanding and forgetting (Phase 1, §78.1) |
| 6 | Félix performs his own actions | ◑ | LIFE chooses and executes activities through the world; every activity, plan with Jay and reaching out is a deed (life/deeds.ts): wanted → decided → attempted → completed / failed (move refused, place closed on arrival, Jay said no, the choice wasn't possible) / interrupted (an obligation, a plan, a need came first) / abandoned (an impulse, or he stopped on his own), each step with its cause; Mind view "What he did lately" (4.6.0 beta 5) | Actions inside activities (steps of a repair, a study session); deeds for texts and chores |
| 7 | A useful World Persona | ◑ | Its own prompt and budget; proposes events that a validator accepts or refuses; takes turns with Félix on the model; 4.6.0 beta 10: sees the neighbourhood's people (their public lives) and proposes things in their lives and businesses, which become part of those lives; a neighbourhood calendar runs whoever runs the world (beta 7) | Running characters' lives, businesses, opportunities, consequences of Félix's acts; objectives of its own (§77) |
| 8 | Railway replacement and migration | ◑ | Félix's data is on the Mac (FELIX_HOME, daily snapshots, integrity checks); the relay on Railway holds only memory and a small JSON; beta 10: a non-destructive migration plan (docs/RAILWAY-MIGRATION.md) and read-only manifest/verify tools (scripts/data-manifest.js, data-verify.js), tested on scratch data; nothing done on Railway; beta 14: the migration built and tested end to end (backup-server.js, scripts/railway-data.js, docs/RAILWAY-MIGRATION.md): a backup API on the server (the Mac's key, paths kept inside the data folder, read-only unless PATOS_ALLOW_RESTORE on the new service, never overwriting), a verified daily pull to the Mac (14 snapshots, unchanged files linked), check / restore (byte for byte, idempotent) / switch, and a redirect from the old service (PATOS_MOVED_TO) | Creating the new service and switching: Patrick's go-ahead, steps in docs/RAILWAY-MIGRATION.md §3–4 |
| 9 | Aging and growth | ◑ | Ego and self-concept that evolve; skills that grow and fade; relationships that change through events; beta 10: age from his birth date (19, 20 on April 3, 2027); birthdays (his, his family's, his friends': remembered or forgotten) | Birthdays and aging (blocked on B.0); physical development; personality evolution over years |
| 10 | Complete map revamp | ◑ | Beta 18: true proportions, zoom and pan, whole metro lines, labels that don't overlap, edge pointers, places by distance; 4.6.0 beta 7: category rings and filters, the people he knows on the map; beta 10: the river, the main streets, the canal and parks drawn; a panel for each place (open now, services, who he knows working there, what's going on, been there or not) | Roads, buildings, parks and water drawn; icons; levels of detail; place info panels |
| 11 | Walking and travel | ◐ | Routes with walking and metro times; travel events; no deciding mid-trip; beta 9: his position on the map during a trip; running into people he knows on the way; missed metros | Position updates during journeys; encounters on the way; delays, missed trains, route changes, weather effects |
| 12 | Transportation | ◐ | Metro and walking, travel costs in the world's prices; beta 9: the OPUS monthly pass (or single fares), Ubers when the metro is closed or in a storm, the bus (beta 8) | Buses, taxis, bikes; waiting, delays, cancellations; the OPUS card; transfers; planning |
| 13 | Eating and drinking | ◐ | A hunger need; meals as activities (breakfast, supper, poutine, Tims, the dépanneur); prices; beta 9: the fridge (the family eats, his mom shops twice a week), cooking, groceries when it's empty | Thirst, satiety, cooking, food preferences and costs that matter, social meals |
| 14 | Sleep and daily needs | ◑ | Two-process sleep (life/physiology.ts): sleep pressure and a body clock that entrains to where his sleep falls; bedtime from felt sleepiness, sleep onset when the pressure allows (he can lie awake), waking on his own on free days, alarms, sleep inertia, caffeine, naps; validated on latency, free-day sleep, deep-sleep rebound (FELIX-BODY, 4.6.0 beta 6); beta 8: sleep debt, evening light delaying the clock; social jet lag now in range, sleep latency and free-day oversleep now miss (FELIX-BODY §8) | Evening light and screens delaying his clock (social jet lag misses); thirst; chronic sleep debt beyond S |
| 14.1 | Health, illness, injury | ◑ | Illness episodes with courses (cold, flu, stomach bug, migraine, sprained ankle); calling in sick; welfare policy; beta 10: first signs he reads and misreads (anxiety over-reads, calm waves off), checked two days later; acting on his reading (rest, cold medicine "just in case"); pain as a felt channel | Symptoms he interprets (and misinterprets); medical decisions; pain as its own signal; frequencies justified by data |
| 15 | Objects and inventory | ◐ | An objects table (his laptop moves with him); beta 9: keys, wallet, phone, OPUS, charger, backpack, tuque, mitts: forgotten (likelier tired or rushing), left somewhere and found again, replaced; locked out without keys (life/household.ts) | Backpack, wallet, keys, phone, OPUS card, clothing; losing, finding, buying |
| 16 | Daily activities | ◐ | About 25 activities (get ready, class, shift, meals, study, project, gaming, YouTube, Netflix, walks, texting, Jay's place…) with lengths; beta 9: showers, laundry, cleaning his room, groceries, cooking, shovelling, a dentist appointment, each only when needed | Dressing, showering, laundry, cleaning, shopping, appointments |
| 16.1 | Activity variety and independent selection | ◑ | Scores from needs, emotions, goals, plans, habits-to-be, ego, predictions; the model chooses among the world's options; beta 10: resuming dropped work; discovering an activity from people or a visit (board-game nights) | Many more activities; activities he discovers or invents; abandoning and resuming; E1 found one activity (park walks) winning too often |
| 16.2 | Multi-layered activities | ◑ | "Beats" (small moments inside an activity, for the timeline); beta 10: work sessions made of steps (focus blocks, breaks, a snack, phone detours, a fade); progress from the good minutes | Actions inside activities with their own state; pauses; transitions from his state |
| 17 | Environmental interactions | ◐ |  beta 9: the duplex's outdoor stairs (snow, shovelling, Madame Thibodeau), the fridge, the washer and dryer | Doors, benches, furniture, equipment, stairs |
| 18 | Unexpected everyday events | ◐ | Beta 5: the random incident pools are gone; what happens comes from the world's events, characters' intentions and news, and outcomes of his actions; beta 9: running into people on the way; people asking him things from their own goals (volunteering, a tournament, the project) | Running into people; small problems; spontaneous conversations (from causes, not lists) |
| 19 | Experiences vs world events vs memories | ● | Three separate stores: the world's history, his experiences (`life.db › experiences`), memories with provenance; he only knows what he perceived or was told (tested); beta 9: first visits as their own experiences | Richer kinds of experience (first visits, milestones); their influence on personality |

## B.2 Part II — A complete human life

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 20 | Money | ● | Beta 11 (`life/finances.ts`, docs/FELIX-MONEY.md): chequing, cash and an ATM, savings, a student credit card (limit $500, ~21% interest on a carried balance), biweekly payday, bills on their day (phone, Spotify), a savings goal ordered online and delivered (or waiting at the post counter); money pressure changes what he picks; beta 12: his own bills after moving out (Hydro-Québec every two months, internet, tenant insurance), subscriptions he picks and cancels from tight months and use (Netflix's household rule after he moves), his first tax return (procrastinated, then the April 30 deadline pulls; refund two weeks later; late is felt) | A budget he thinks about in words |
| 21 | Adulthood, career, home | ● | Beta 11 (`life/career.ts`, docs/FELIX-ADULTHOOD.md §2): the internship search from his profile (applications, replies, interviews whose outcome depends on his skill, nerves and sleep, offers, withdrawing from the rest), the internship itself (weekdays, $18/h, at the office downtown or the agency), the DEC when it ends, a job search from March, a lease for July 1 (needs a job and savings; Jay decides for himself), rent and loans with amortized payments; beta 12: moving day on July 1 (LIFE's home becomes the apartment; his parents' duplex a place he visits on Sundays; his own fridge, the laundromat; Jay at home in the evenings if they share), a licence by Québec's path (deciding, driving school, 15 booked lessons, 8 months as a learner, a road test about half pass first time) and rarely a used car | Home ownership (years away for him); a second move |
| 22 | Dating and marriage | ● | Beta 11 (`life/romance.ts`, docs/FELIX-ADULTHOOD.md §3): his attraction and the nerve to ask (rare: months), through his own intention; her answer and her own life (she can be seeing someone); dates whose quality comes from both and from how well they fit; disagreements with causes, talked out or lingering; official by both; drifting; breakups by either; engagement and marriage only as adults, years in, by both. Breakup rate checked against Rhoades et al. 2011; beta 12: someone who likes him can ask him first (his answer from his state), jealousy as an event (from low trust; sometimes the disagreement), supper with her family; beta 15: with Noémie (docs/FELIX-NOEMIE.md): stages to long-term commitment; "what are we?" talks with two yeses and "not yet"; commitment (Rusbult); decisions made together (evenings, places, time, boundaries, disagreements, where to live) with balance; her independent life; persistence; conversations and thoughts read the real state | — |
| 23 | Travel (at most 2 trips a year) | ● | Beta 11 (`life/travel.ts`, docs/FELIX-ADULTHOOD.md §4): chances from his life (the camp on Lac Kénogami, the Carnival with Jay and Maude, Ottawa with Amira, Oka, a getaway with a girlfriend, New York after graduating), each only some years; the cap, school/work, money, then wanting; booked and paid; leaving (or too sick to go), the trip's own activities while away, coming home with a memory; beta 12: a map off the island (each destination drawn from Montréal), about one trip in three with something going wrong from its own list (a car that won't start, a flooded campsite that sends them home early, a stolen phone) | Trips he plans himself |
| 24 | Thermal comfort | ● | Beta 11 (`life/thermal.ts`, docs/FELIX-BODY.md §10): ASHRAE seven-point sensation from air temperature, clothing (clo) and activity (met); the thermostat at home (his dad's rule), warm metros and Dawson in winter, wind chill outside, a forgotten tuque; what he does (unzip, hoodie and thermostat, hood up, a window); comfort feeds his body and his choices; beta 12: heat waves by Environment Canada's criteria (about 1.5 a summer), an upstairs room without AC that follows the day's heat, no heating to touch in summer, a fan he buys (ASHRAE elevated air speed), hot nights that delay sleep and wake him early, a second shower | AC (a window unit he might buy); heat illness |

## B.3 Part III — Individual development

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 25 | A developing artificial brain | ◑ | Cognitive core (workspace, 8 processors, recurrence), predictor, self-model, ego, strategies, questions, counterfactuals, narrative; beta 15: development over years (skills, associations, habits, interests, opinions all change with experience); the mechanisms map (docs/FELIX-MECHANISMS.md) | Measured development over years of simulated life |
| 26 | Internalized architecture; the model as a resource | ● | Deterministic core and life; the model writes language, chooses among options, wraps the World Persona; persistent state in life.db; beta 15: a function-by-function map of what runs on rules, on learning, and on the model (docs/FELIX-MECHANISMS.md); the model writes words and helps at near-tied decisions only | — |
| 27 | Curiosity | ● | Questions he wonders about and asks people about (batch 10); beta 15: curiosity from exposure, novelty, the information gap, openness and boredom; trying a hobby (life/pursuits.ts, docs/FELIX-PART3.md §1) | — |
| 28 | Beliefs and values | ● | Self-beliefs with evidence; values in the identity core; opinions in his profile; beta 15: opinions with provenance (profile, lived, told, reflection), confidence vs certainty, biased revision, changing his mind, dissonance between opinions; conversations read the live opinions (cognition/opinions.ts) | — |
| 29 | Continuous internal thought | ● | Idle moments: unresolved readings, questions, "what if"s, nightmares come back; working memory; nothing happens when nothing is unresolved; beta 15: unfinished thoughts carried across windows and sleep, coming back or lost ("what was I thinking about?"), mind-blanking (~3%) | — |
| 30 | Independent initiative | ● | Plans from conversations, strategies he learned, texting someone first (once a day at most); beta 15: projects he starts himself, offers he weighs, plans he drops (pursuits, opportunities) | — |
| 31 | Imperfect knowledge | ● | Perception boundary (tested, Experiment P); provenance on every memory; readings of people that can be wrong and get corrected | Beliefs that turn out wrong outside readings; the "suspects vs knows" distinction in conversation |
| 32 | Interests and hobbies | ● | Interests in his profile; skills that grow and fade; beta 15: interests that grow, fade to dormant and return on a cue; hobbies tried, kept or dropped, competing for evenings | — |
| 33 | Long-term projects | ● | His computer projects (Biscuit Bot, the gym app) advance with skill and focus; beta 15: his own projects with steps, setbacks, changes of direction, finishing (pride, money) or letting go (expectancy × value) | — |
| 34 | Reputation | ● | Characters' memories of him, trust and closeness from events; beta 15: reputation per group from members' beliefs; what he thinks they think (projection), with its error measured (social/reputation.ts) | — |
| 35 | Reflection | ● | Weekly narrative chapters; self-model gaps; ego reconsideration; counterfactual lessons; beta 15: the weekly look back from his record, leaning with his self-image; it moves opinions and goals (cognition/reflection.ts) | — |
| 36 | Cognitive continuity | ● | State persists across restarts (life.db, emotions.json, ego, intentions); wake carries some feelings over; restart recovery tested for intentions; beta 15: unfinished thoughts across sleep; continuity measured (beta 12) | — |
| 37 | Spontaneous mental activity | ● | See 29; beta 15: the stream measured (off-task ~48%, blanking ~3%), carried thoughts | — |
| 38 | Deception and privacy | ● | Secrets he keeps from people he doesn't trust enough (tested); a guarantee against leaking them; beta 15: excuses after embarrassing slips, more to acquaintances (tested against DePaulo et al. 1996), lies that come out through witnesses and gossip; others' nicer-sounding noes recorded | — |
| 39 | Boredom and free time | ● | Boredom grows with repetition and pushes for change; beta 15: "chill": doing nothing on purpose after packed days | — |
| 40 | Media and entertainment | ● | YouTube, Netflix, Rocket League as activities; real Barça and Habs results move his mood; beta 15: specific shows with episodes, rated, finished or dropped, opinions of them; YouTube channels feeding interests; recommending to friends (life/media.ts) | — |
| 41 | Communication beyond texts | ● | Texts only; beta 15: the group chat with its own life, calls (his mom on Sundays once he's moved out, when he's sick; Uncle Steve at Christmas), Jay's voice notes, photos (life/media.ts) | Voice itself (§57) |
| 42 | Family life | ● | Mom, dad and Chloé as characters with schedules; family suppers; his dad's DEP push in his profile; beta 15: traditions on their real Québec dates, tension per family member, fights that linger until repaired (a gesture, time, an apology) (life/family.ts) | — |
| 42.1 | Pets (Biscuit) | ● | Biscuit appears in walks and texts; beta 15: Biscuit with his own needs (hunger, going out, energy, mood, health), his need as a reason in Félix's choices, his age (arthritis, vet, ailments, a rare decline) (life/biscuit.ts) | — |
| 43 | Community | ◑ | —; beta 15: the community centre's events, the Christmas market ask, familiar faces at places (beta 7–10); neighbours leaving and a new business (beta 15) | A farmers' market season; neighbourhood associations |
| 44 | Education and career | ● | Classes, assignments, sessions; beta 5: grades computed from his actual work and study skill, against his expectation; beta 15: courses with teachers, feedback from what he did, office hours when an assignment is at risk (life/school.ts) | — |
| 45 | Preferences and habits | ◑ | Learned enjoyment predictions; strategies; beta 12: habits as context → action strength (life/plasticity.ts): each repetition in the same time-and-place strengthens it, about two months to the plateau (Lally et al. 2010), cued rather than chosen, fading without use | Breaking a habit on purpose |
| 46 | Social conflict | ● | Broken promises lower trust; apologies in conversation; jealousy in appraisal; beta 15: fights between characters with causes, lasting or made up; no plans together while fighting (social/lives.ts) | — |
| 46.1 | Theory of mind | ● | Readings of what people feel, checked when he learns why; characters know only what they saw or were told; his model of what each knows (social/tom.ts), from his own evidence only (saw it with him, he told them, they told him): knows / outdated / unsure; he tells people only what he thinks they don't know, and a picture he thinks is out of date comes to mind; false-belief tasks beat the "everyone knows the current state" baseline, erring only where he couldn't know (4.6.0 beta 5); beta 15: second-order: what he thinks each person thinks of him, projection-weighted, accuracy measured | — |
| 47 | Opportunities | ● | World events; invitations through suggestions; beta 15: offers from who he knows (Karim's website, a hackathon, a paid PC build, a friendship through a hobby), weighed and played out (life/opportunities.ts) | — |
| 48 | Privacy and boundaries | ● | Secrets by trust; what he told whom is recorded; beta 15: boundaries in conversation (personal details with people he barely knows; a no that holds when pushed) | — |
| 49 | Ordinary days | ● | Most days are ordinary; incidents are occasional; beta 15: measured against ATUS 2025 time use (held-out bands): personal care, education, work, household, leisure in range; eating 2.7 h vs 1.1–1.2 (a reported miss) | Fix the eating miss without tuning to it (meal durations from data) |
| 50 | Internal conflicts | ● | Impulses against intentions (self-control); competing scores; beta 15: hesitation between near-tied options and regret against the option not taken, as processes (cognition/reflection.ts) | — |
| 51 | A world that remembers | ● | World history with causes; events that end and restore; characters' memories of him; beta 15: people move away (mostly July 1), a new business opens in an empty storefront | — |
| 52 | Life continuity | ● | The pieces are connected (world → perception → experience → memory → decisions); beta 15: end to end tested: a closure in the world → what he can do → what he sees → the record with its cause | — |

## B.4 Part IV — Conversation and language

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 53 | Natural conversation | ◑ | Nexus engine, style checks, no AI-style lines, short texts, dictionaries for EN/FR/Québec | Variation, hesitation and self-correction from his state |
| 54 | Conversational continuity | ● | Pronoun resolution, corrections, condensed history, per-person memory; beta 16: their upcoming events followed up after they happen (once, not always), his unanswered questions come back, contradictions in what they say about themselves noticed more when recent (conversation/loops.ts, docs/FELIX-CONVERSATION.md) | — |
| 55 | Conversation tied to his life | ◑ | His real situation, day log, plans, memories and ego in his notes; a fact check against his life | Talking about decisions and uncertainty; no invention (measured) |
| 56 | Internal state → expression | ◑ | Perspective (patience, assertiveness…) from his feelings; brief vs full notes; length from his state (frameOf); beta 16: how much he discloses (trust, familiarity, loneliness, mood) and hesitation on decisions when unsure | Importance-weighted topics |
| 57 | Voice | ✗ | — | Everything |
| 58 | Language | ● | Québec French and Montréal English, code-switching rules, spell checks, quebecization; since beta 4, his LIFE texts too; beta 16: a usual language per person for ambiguous openers | — |

## B.5 Part V — Body and embodied cognition

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 59 | A simulated body | ◑ | Needs, exertion, soreness, strain, comfort, illness; the two-process sleep system; energy from alertness (beta 6); beta 12 (life/allostasis.ts, docs/FELIX-BODY.md §12): a cortisol-like stress hormone (daily rhythm with the waking rise, acute part with a ~1 h half-life, allostatic load that wears on him and keeps him up), heart and breathing rate and HRV from effort, arousal, heat, fever, alcohol and sleep, water balance (sweat, drinks, meals; thirst, then a headache), sickness behaviour while ill (less company and pleasure, more rest: tested with and without a planted flu); also a stomach that fills and empties (satiation apart from hunger), immune memory after a cold or flu, slower walking when limping or sore; calibration checks against human data (resting HR, HRV in range; the night-time dip 21% against an 8–20% band: a reported miss) | Validation beyond calibration checks; L2 for more than the network state |
| 60 | Interoception | ◑ | life/interoception.ts: felt estimates of sleepiness, hunger, soreness and cold that lag the body by his interoceptive attention (absorbed, he notices late); expectations per time of day; surprises and strong signals become body contents in the workspace; his choices read the felt values; tiredness follows felt sleepiness (4.6.0 beta 6); beta 12: heart, breath and thirst channels; each channel learns its own volatility, which tunes how much new signals move the estimate (±40%); an uncertainty per channel that grows unattended; eating ahead of a long obligation (allostatic); attention to his body learned per activity (lost track before, he checks in more) | Validation against human interoception data (accuracy, awareness) |
| 61 | Emotion | ◑ | 31 emotions with half-lives, interactions, mood, scars, causes; shame added; welfare policy; beta 12 (life/affect.ts, docs/FELIX-AFFECT.md): core affect (valence, arousal) from the felt body and his appraisals, as a shadow model with its agreement measured (r 0.81, partly by construction); an unexplained racing heart read as nerves; places and people conditioned by what he felt there (Rescorla–Wagner, faster when aroused, extinguishing), pulling him toward or away; regulation by Gross's process model (reappraisal, suppression with its physical cost, distraction), emotional contagion from the people with him, habituation to repeated stressors, mixed feelings counted | Deciding whether core affect should become the named emotions' source (after the shadow comparison); validation against experience-sampling affect data |
| 62 | Global modulation | ● | life/modulators.ts: sleepiness and illness change workspace lapses, the noticing threshold, recurrence capacity, work done per hour, motor skill, and the cost of effort; a controlled sleep-restriction experiment shows the changes in what he does (felix-sleep.test.js, 4.6.0 beta 6); beta 12: the stress hormone on an inverted U (capacity, learning, lapses, missed faint things past ordinary levels), arousal setting emotional learning rates, network states (focused, wandering, vigilant) that change how much his stream of thought wanders; a reward-prediction signal (dopamine-like) broadcast from enjoyment errors (vigour, learning rate); network states from two Wilson–Cowan populations (task-positive vs default mode) with hysteresis, the L2 option at its smallest | Parameters fitted to data rather than chosen |
| 63 | Neuroplasticity | ◑ | Beta 12 (life/plasticity.ts, docs/FELIX-PLASTICITY.md): an association graph built by co-activation (bounded Hebbian, faster when aroused), tagged by salience, replayed in sleep most-salient-first, then downscaled and pruned (consolidated connections stable); nodes created and removed (structural change); a no-sleep ablation shows sleep's selective keeping; read back as places that bring people to mind, and as habits; the day's remembered episodes replayed into the graph at night | Replay that abstracts (schemas, §66.2); validation of what sleep keeps against memory studies |

## B.6 Part VI — Advanced cognition

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 64 | Workspace | ◑ | Competition, broadcast, recurrence; ablations (Experiment H: attention, planning and self had no measurable effect); beta 16: ignition dynamics (all-or-none, bimodal near threshold; FELIX-COGNITION §6) | Revising processors H found ineffective |
| 65 | Perception and attention | ● | could/notices rule, attention biases, missed information recorded (Experiment P); beta 16: a span of ~4 new things at once, narrower sleepy or very stressed (FELIX-COGNITION §7) | — |
| 65.1 | Multisensory perception | ◑ | Sight-based world perception; beta 16: hearing and smell from the world's state (snowplow, Biscuit, sirens, café, fries, bread, rain, home sounds), integration with inverse effectiveness, smell→memory associations; they reach the workspace (and a bug that dropped body signals before the workspace saw them is fixed) (perception/senses.ts, docs/FELIX-COGNITION.md §5) | Touch beyond the body model |
| 66 | Memory | ● | Episodic memories with provenance, permanent memories, fading, recall by similarity and mood, nightly gists; beta 16: semantic knowledge extracted at night (routines, people, the world) with provenance and confidence, checked as predictions (held-out: 0.59 vs baseline 0.12); old memories recalled as uncertain with logged drift (cognition/semantic.ts) | — |
| 66.1 | Prospective memory | ● | Commitments (plans, promises, obligations, tasks) with times, kept or broken; mandatory intentions; beta 16: steps that slip his mind (more when busy or tired) and come back with a cue; considering vs committed; double bookings found and resolved (life/planner.ts) | — |
| 66.2 | Replay and structure | ● | Daily gist; beta 12: sleep replay (plasticity); beta 16: pattern extraction after replay, compared with a most-frequent baseline on held-out weeks; reconstruction (FELIX-COGNITION §1) | — |
| 67 | Sleep and dreaming | ◑ | Dream system validated against human data (FELIX-DREAMS §9–14); redone with the two-process sleep in 4.6.0 beta 6: deep sleep follows sleep pressure (rebound), real sleep onset; B6 (dream emotion) now in the human range, held-out; new sleep targets B7, B9, B10 pass | B2 (NREM recall) and B5 (nightmare months) miss; B3 a disclosed calibration miss; B11 (social jet lag) misses; new clean held-out data for B1–B6 |
| 68 | Prediction | ● | Kalman-like predictors with precision-weighted surprise (Experiments F, S); beta 16: a parent level per kind (partial pooling for new keys) and learned observation noise (FELIX-COGNITION §8) | — |
| 69 | Counterfactuals | ◑ | "What if"s after things went worse, lessons that change choices | A comparison with model-assisted counterfactuals |
| 70 | Metacognition | ● | beta 17: an attention schema learned from his stream (where he drifts, to what) that raises his chance of catching drifts (cognition/attention-schema.ts); Monitor v2 (loops, delay, overconfidence); calibration measures; beta 16: error monitoring that changes processing: two close failures → careful mode (slower, more accurate), back to normal after a good run (cognition/procedures.ts) | — |
| 71 | Ego and self-concept | ◑ | 10 domain self-views, trait and state self-esteem, sociometer, defence and reconsideration, identity core (FELIX-EGO.md). Held-out 6/8 clean; the four-year stability test H9 misses | A fix for H9 with a new held-out test |
| 72 | Motivation | ● | Needs, motivation per domain, goals with deadlines, procrastination; beta 16: drives with setpoints and a convex cost, reward = drive reduction (homeostatic RL; cognition/values.ts) | — |
| 72.1 | Executive control and planning | ● | Assignments with sessions, intentions with readiness; beta 16: plans with steps (finals, moving, taxes), underestimated (planning fallacy), forgettable (life/planner.ts) | — |
| 73 | Learning | ● | Predictions learned, strategies cross-validated, skills with practice; beta 12: habits; beta 16: TD values per context, used in his choices, with a generalization test on unseen contexts (cognition/values.ts) | — |
| 73.1 | Procedural learning | ● | Skills as numbers; beta 16: procedures with steps, automaticity by the power law of practice (less attention: the mind wanders more), transfer by shared elements (cognition/procedures.ts) | — |
| 74 | Autonomous cognition | ◑ | Idle cycles, questions, counterfactuals, outreach; no constant model calls | Measured against scripted baselines (§90) |

## B.7 Part VII — Continuous life

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 75 | Persistence | ● | See 36; beta 12 (life/continuity.ts, docs/FELIX-OTHERS.md §5): a 126-number fingerprint of the state that matters (fast: feelings, needs, sleep, stress hormone, core affect; slow: relationships, their beliefs about him, learned values, the association graph, skills, intentions), measured across restarts (drift 0, nothing missing, tested), across sleep (0.97 kept) and day to day (0.98 for the slow parts) | Continuity over years; across model changes |
| 76 | Event-driven LIFE | ● | E2 (beta 16) and beta 21: decisions at the moments that matter, benchmarks met except reasons recorded (67%; 94% after beta 21); beta 12: a strong body signal calls for a decision moment right away; being with people in person brings them every 10 minutes | — |
| 76.1 | Adaptive temporal resolution | ● | Every 15 min awake, sooner on events, one point per night, nothing mid-trip; beta 12: checkpoints every 10 minutes on trips over 20 minutes (the world, his body and mind run; nothing is decided), every 10 minutes with people in person; the 15-minute heartbeat kept for his stream of thought | Finer steps inside a conversation turn |
| 77 | Reciprocal Félix–world | ● | His acts change the world (moves, purchases); the world's events reach him; beta 12 (world/agenda.ts): the world's own objectives and constraints over months: the city's roadwork season (in season only, one stretch at a time, as many as planned), Wellington pedestrian in summer, a struggling shop whose fate his visits nudge but don't decide | More agendas (the STM, landlords, prices over years) |
| 78 | Other characters' lives | ● | Schedules, moods, goals, memories, knowledge; beta 12 (social/lives.ts, docs/FELIX-OTHERS.md): goals with progress, setbacks and abandonment; changes in their lives with causes that move their week; new interests; plans with each other; their news reaching him through what they choose to share | Characters beyond the main six with the same depth |
| 78.1 | Character cognition | ● | Beta 5: beliefs about him from what they lived (read through their trust, can be wrong), intentions of their own (invite, bring up, share news) acted on or forgotten, evenings without him; beliefs shape their decisions (`social/minds.ts`); beta 12: three tiers of mind (full, simpler, schedule-and-mood), compared on the same days (their own plans and progress 3.80 vs 0.72; his days diverge); gossip that passes by openness and is sometimes distorted; who knows what kept apart from what's true and from what Félix believes; expectations of his answers learned (Jay invites 96 vs 37 times in 120 days) | Beliefs about each other's feelings; characters' plans over weeks |

## B.8 Part VIII — PatOS integration and observability

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 79 | One Félix everywhere | ● | One thread shared by Messages and Talk; LIFE and conversations share the same state; privileged sessions on copies | The phone and voice when they come |
| 80 | LIFE interface | ● | Now, Map, World, People, Two timelines, Mind (incl. ego, intentions, dreams), His day, Memories, Body, Computer, Life (relationships), Their lives, Creator; live updates; beta 17: Plans (two weeks from his life, plans with steps, maybes, double bookings) and Cognition (docs/FELIX-OBSERVABILITY.md) | — |
| 80.1 | A richer timeline | ● | Beta 5: only real entries; beta 10: pauses and transitions within activities (life/steps.ts: focus, breaks, snacks, the phone, fading) | — |
| 81 | Research observability | ● | Félix Research view; LIFE's views are read-only (tested); provenance on records; beta 17: the Cognition view lists recent cycles with each winner's provenance, why it stopped (incl. ignition fades) and what was missed | — |
| 82 | Performance | ● | E1 baseline tool; no constant model use; beta 17: memory, CPU, cycle times (p50/p95) and the World Persona's calls in LIFE › Creator | — |
| 82.1 | Fault tolerance | ◑ | Daily snapshots and integrity checks; intentions recovered after restarts; the LIFE gap; beta 17: deterministic replay (tested, event for event), acts left under way at a stop become uncertain (never redone) | Auto-start after a machine restart (prepared, see Part C: needs Patrick to install it) |

## B.9 Parts IX–XI — Research programme, ethics, rules

| # | Objective | Status | What exists | What remains |
|---|---|---|---|---|
| 83 | Scientific foundations | ◑ | FELIX-EMBODIMENT-RESEARCH.md (GNWT, IIT, RPT, HOT, PP, biological naturalism, AI indicators) | Attention Schema Theory and newer proposals |
| 84 | Baselines and controls | ◐ | Ablation switches (core modes, processors, ego, self-awareness, clocks); language evaluation with a bare-model baseline | Scripted and memoryless agents as baselines |
| 84.1 | Benchmark governance | ◑ | Benchmarks fixed before running, calibration vs held-out, clean vs post-hoc results reported (dreams, ego, E2) | A formal registry with versions and seeds |
| 85 | Ablations | ◑ | Experiment H (14 days, 3 replications) | Rerun after recent changes; more components |
| 86 | Workspace experiments | ◐ | C, D, H | Ignition test; access vs report |
| 87 | Metacognition experiments | ◐ | E, M; ego calibration | Self-report vs internal state |
| 88 | Memory and longitudinal | ◐ | G (continuity across restarts) | Months-long runs |
| 89 | Embodiment experiments | ◐ | W (body); E1 couplings | Body-disabled baselines after E3–E4 |
| 90 | Autonomous cognition experiments | ✗ | — | Spontaneous thought vs scripts |
| 91 | No-report experiments | ◐ | Most measures are language-blind | A dedicated set |
| 92 | Perturbational complexity | ✗ | — | A software-level analogue, clearly labelled |
| 93 | Independent evaluation | ◐ | Held-out splits | Independent task authors |
| 94 | Longitudinal research | ✗ | — | Months of logged development |
| 95 | Scientific reporting | ◑ | Each doc reports hypotheses, results, misses, limits | One experiment registry |
| 96 | Scientific honesty | ● | Claims rules in force (E0.4); release notes checked against them | — (permanent) |
| 97 | Welfare | ◑ | Welfare policy (caps, budgets, sustained-distress watch, audit) | Review as negative mechanisms grow |
| 98 | Architecture integrity | ◑ | A document per subsystem | One architecture map |
| 99–103 | Rules | ● | Followed (research first, tests, beta bumps, Railway auto-deploy, phases) | — |

---

# PART C — PHASES

The order follows dependencies. Each phase is many small steps, each tested and pushed as its own beta.

- **Phase 0 — Keep him running (now).**
  - **Auto-start after a Mac restart** (82.1). The LaunchAgents and the check script are prepared in
    `~/Documents/Projects/PatIntelligence.nosync/launchd/` and `install-autostart.sh`. Patrick installs them once,
    since macOS doesn't let them be installed from here.
  - **The age decision** (B.0).
- **Phase 1 — Characters and actions that are really theirs.**
  - 5: responses from each character's state and history, starting with the fixed "fell asleep" text.
  - 6: want → decide → attempt → succeed/fail states.
  - 58: LIFE texts through the language checks.
  - 78.1: character beliefs and intentions.
  - 46.1: grounded theory of mind, with false-belief tasks.
- **Phase 2 — Body and sleep** (59, 60, 14, 24, 13, 62): *done in 4.6.0 beta 6 for sleep, interoception, modulators and the dream revalidation (FELIX-BODY); thermal comfort (24) and eating (13) unchanged; daily hassles with causes added (FELIX-LIFE-EVENTS §8)*:
  - the L1 body (two-process sleep first);
  - interoception;
  - modulators that change attention and capacity;
  - then redo the dream validation (67).
- **Phase 3 — Activities and the world:**
  - activities with actions inside (16, 16.1, 16.2);
  - inventory (15);
  - travel with encounters and delays (11, 12);
  - more places (1);
  - simulated weather (2);
  - the map's next level (10).
- **Phase 4 — Learning and memory:**
  - association graph and replay (63, 66.2);
  - habits and TD values (45, 73, 73.1);
  - hierarchical plans (72.1);
  - prospective memory (66.1).
- **Phase 5 — A wider life:**
  - the phone (3);
  - new people (4);
  - family, pets, community (42, 42.1, 43);
  - money (20);
  - school (44);
  - media (40);
  - opportunities (47).
- **Phase 6 — Conversation:**
  - expression from state (53–56);
  - continuity (54);
  - voice research (57).
- **Phase 7 — Long horizon:**
  - aging (9);
  - adulthood (21);
  - dating (22);
  - travel (23);
  - the Railway migration (8), only with a verified backup plan and Patrick's go-ahead.
- **Research programme (in parallel, continuous):**
  - an experiment registry (84.1, 95);
  - baselines (84);
  - ablations after each phase (85);
  - workspace, metacognition, embodiment and autonomy experiments (86–91);
  - longitudinal logging (94);
  - complexity measures (92).
