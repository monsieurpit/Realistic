# Félix: technical reference

Written for: Patrick, as the main technical reference for Félix (Pat Intelligence's human persona) when planning
changes. State as of **PatOS 4.5.0 beta 16, shown as beta 3** (November 24, 2026).

Paths are relative to the repository root. `H/` means `pat-intelligence/personas/human/`, and `<PAT_HOME>` means the Pat
Intelligence home on the Mac mini (`~/Documents/Projects/PatIntelligence.nosync`). Félix's data lives in
**`<PAT_HOME>/felix/` (FELIX_HOME)** since Nov 24, 2026; [FELIX-DATA.md](FELIX-DATA.md) lists every file. Line counts are approximate and only
show size.

**Status labels, used everywhere below:**

| Label | Meaning |
|---|---|
| **[Implemented]** | in production: runs on the Mac for every user, tested |
| **[Partial]** | works, with known gaps listed next to it |
| **[Experimental]** | research mechanism: runs in production, but its value is being measured (see §8); may be revised or removed |
| **[Planned]** | not built; written down so it isn't reinvented or assumed |

**Contents:**
1. Overview and architecture diagrams
2. Every subsystem
3. How the subsystems communicate
4. Every store and state variable
5. The complete cycles (message, scene, cognitive, idle, night)
6. LIFE, the social world, autonomous processing
7. Emotion, personality, self-model
8. Nexus and the language model
9. Experiments, results, limitations, failed hypotheses
10. Research dashboard and measurements
11. Configuration, operations, tests
12. Source map
13. Known gaps and where to start

---

## 1. Overview

Félix Bergeron-Walsh, 19, from Verdun (Montréal), Computer Science at Dawson, part-time at a computer shop, has a
crush on Noémie. He is one of the two personas of Pat Intelligence (the other is Pat, the assistant, which is completely
separate). He runs on PatOS's Mac mini (M4, 16 GB):
- one local LLM, Ministral 3 8B Q4 (`pat-intelligence-v1`), via llama.cpp;
- the bge-m3 embedding model.

He's three things stacked:
1. **A conversational persona:** Talk (in the Pat app) and Messages, one shared thread per account. Replies are written
   by the LLM through the vendored Nexus AI v2 pipeline, from notes built deterministically from his state.
2. **A simulated life (LIFE):** a world with places, activities, needs, money, other people and time. Scenes every
   45 minutes (hourly at night) decide what he does: the rules score the options, the model picks among the top 4, and
   the world validates the pick.
3. **A cognitive architecture (research):** percepts, a limited-capacity global workspace, eight processors, bounded
   recurrence, a self-model, predictions, autonomy, anticipation, other agents, with experiments that test it against
   simpler explanations.

Everything about him is **one state** on the Mac, shared by Talk, Messages and LIFE.

### 1.1 Deployment

```
 PatOS client (browser / native)                  Railway: realistic-production                Mac mini (PatOS's computer)
 ┌──────────────────────────────┐   HTTPS   ┌──────────────────────────────────┐  long-poll   ┌─────────────────────────────────────┐
 │ js/pat.js        Talk         │──────────▶│ pat-relay.js                     │◀────────────│ pat-intelligence/server.ts           │
 │ js/apps/messages.js Félix row │           │  verifies Firebase sign-in       │  /agent/next │  queue (users before LIFE)           │
 │ js/felix.js   PatOS.felix     │           │  who = HMAC(uid) (never the uid) │  /agent/events│  personas/index.ts → human/ | assistant/
 │ js/apps/life.js   LIFE app    │           │  system-account checks           │              │  inference/ (llama-server, slots)    │
 │ js/apps/research.js Research  │           │  felix.json (unread), push       │              │  <PAT_HOME>/persona/ (his state)     │
 └──────────────────────────────┘           │ push-server.js (Web Push)        │              └─────────────────────────────────────┘
                                             └──────────────────────────────────┘
```

### 1.2 Inside the Mac: his parts and what connects them

```
                         ┌───────────────────────────── HumanPersona (H/index.ts) ─────────────────────────────┐
 message ──▶ quickHi? ──▶│ relax → world feelings → appraisal → recall → notesFor ──▶ Nexus v2 (LLM) ──▶ checks │──▶ reply
   (Talk/Messages)       │      (emotion/)        (emotion/)  (memory/)   ▲  reads: Life.situation, Mind,  ▲       │
                         │                                               │  SelfModel, core readings,      │ 1 rewrite
                         │                                               │  secrets, relationship          │ max
                         │  after the reply: heard() → core cycle; reflection (LLM, later) → memories          │
                         └─────────────────────────────────────────┬───────────────────────────────────────────┘
                                                                   │ same objects
 server.ts lifeTick (20 s) ──▶ Life (H/life/engine.ts) ◀───────────┘
   scene due → Life.run → scene: mindScene / feelBody / inbox → decide (rules + LLM pick, validated) → execute
   no scene  → Life.idle (only if something is unresolved)                    │
   night     → dream / awake / consolidation                                 ▼ percepts (Content, with provenance)
                               ┌──────────────── Cognitive core (H/cognition/core/workspace.ts) ────────────────┐
                               │ perception gate → competition (1 winner / iteration) → broadcast → reactions   │
                               │ ↺ up to 4 iterations · trace → life.db cycles                                  │
                               │ processors: attention · interpretation · emotion · memory · motivation ·       │
                               │             planning · monitor · self                                          │
                               └───────┬──────────┬───────────┬──────────┬───────────┬─────────────────────────┘
                                       ▼          ▼           ▼          ▼           ▼
                                FeelingsStore  MemoryStore   Mind     SelfModel   Predictor      Npcs (world)
                                (emotions.json)(memories.jsonl)(life.db: mind)(self)(predict)   (life.db: npcs)
```

---

## 2. Every subsystem

The file list for each subsystem is in §12.

### 2.1 Persona entry point: `H/index.ts` (`HumanPersona`, ~560 lines) [Implemented]
- **Owns** the stores (memory, feelings, relationships, vectors, threads), `Life` and `Outreach`.
- **Jobs:**
  - `answer` (a message);
  - `lifeRun` (a scene);
  - `lifeView` (the LIFE app; `view=research` for Félix Research);
  - `felixThread` (Messages thread; also **typing events**);
  - `warm` (load the model and read his prompts ahead);
  - `forget` (clear a conversation / privileged sandbox).
- **Answer path:** §5.1.
- **Builds the notes** (`notesFor`) that become Nexus's `factsNote`.
- **Reflection** (after replies, debounced 6 s): the LLM extracts memories (`memory/extraction.ts`).
- **Outreach** after live scenes.
- **`quickHi`:** instant greetings, no model [Implemented].
- **`researchView`:** read-only [Implemented].
- **`inHisLife()`:** routes questions about people in his life to chat, never to web search [Implemented].

### 2.2 Identity: `H/identity/` [Implemented]
- **`profile.ts` (~280 lines):**
  - `IDENTITY` (name, age, family, school, job);
  - `PEOPLE` (15: family, Jay, Kevin, Amira, Noémie, Camille, Karim, teachers…, each with `about`, `details`,
    `feeling`, `keys`);
  - `INTERESTS` (Barça, Habs, PC, code, games, music…, with `love`);
  - `OPINIONS`, `DOMAINS` (competence);
  - `TEMPERAMENT` (resting baseline per emotion, **neutral since beta 10**; reactivity; resilience 0.6);
  - `FEELS_LIKE`;
  - **`SECRETS`** (noemie_crush, driving_test, coco, trade_doubts, olivier: each with text, level, who knows, detection
    regex);
  - songs and movies.
- **`seed-memories.ts`:** his starting autobiography (~45 seeds, provenance `seed`), merged into an existing life when
  new seeds are added.
- **`daily-life.ts`:** the old fixed schedule (`activityAt`, `scheduleOf(date, lang)`, `dueDays`). It's used when LIFE
  isn't running, and `scheduleOf` for "what are you doing tomorrow" notes.
- **`prompt.ts`:** `competenceFor` (how well he knows a domain).

### 2.3 Emotion: `H/emotion/` [Implemented]
- **`engine.ts`:** pure functions, detailed in §7.1.
- **`appraisal.ts`:** rule-based reading of a message (EN/FR) into an emotion delta plus tags: compliment, insult,
  apology, thanks, their good/bad news, crisis, AI accusation, excitement, laughter, low effort, surprise, rival praise,
  miss you, goodbye, repetition. It's adapted from Nexus's emotion moments.
- **`state.ts`:** `FeelingsStore` (emotions.json) and `RelationshipStore` (relationships.json; per person: familiarity,
  affection, trust, tension, inside jokes, notes; default trust 0.3).

### 2.4 Memory: `H/memory/` [Implemented]
- **`store.ts`:** `MemoryStore`, append-only JSONL with supersession (old versions kept, marked) and `journal.md`.
  - **Privileged sessions** (the PatOS system account): an overlay in `sessions/<conv>.json`, thrown away with the
    conversation.
  - **API:** `view(who, session)` (active only, scopes self + user:who), `get`, `add`, `touch`, `supersede`,
    `forgetSession`.
- **`retrieval.ts`:** `recall()` scores memories by:
  - BM25-ish words (EN/FR synonyms);
  - bge-m3 meaning (when vectors exist);
  - the people named;
  - time words ("yesterday", "when you were a kid");
  - recency for everyday things;
  - importance and vividness;
  - mood congruence.

  Then spreading activation along links. Threshold 0.26. `peopleIn()`, `SPORTS_TALK`.
- **`vectors.ts`:** int8 bge-m3 vectors (`memory-vectors.json`).
- **`extraction.ts`:** the post-reply LLM pass (identify, extract, connect, decide new / same / update / contradiction),
  with a pattern fallback.
- **`chronology.ts`:** Montréal time (`local()`, `TZ`), `resolveWhen`, `describeWhen`.
- **Forgetting:**
  - **permanent autobiographical memories** (milestones, formative experiences, meaningful relationship moments,
    promises: `storage/permanence.ts`) never fade and are never removed by age; see FELIX-DATA.md;
  - small LIFE memories (importance < 0.3) lose 12% vividness a day (`Mind.newDay`);
  - after a day gist they also lose 20% once;
  - faded ones (< 0.4) reach Talk marked "fuzzy" [Implemented].

### 2.5 Language: `H/language/` and `H/style/` [Implemented]
- **`detect.ts`:** `langOf` (ignores names), `mainLanguage`.
- **`quebec/`:**
  - `corpus.ts`: the France→Québec map, with Unicode lookarounds for accented words;
  - `index.ts`: `quebecize`, `understand`, `lexicon` (~900 expressions);
  - `sacres.ts`;
  - `wiktionary-qc.txt` (3,033 entries, CC BY-SA).
- **`spell.ts`:** `unknownWords()`, binary search over `pat-intelligence/data/words-fr.txt` (451k forms) and
  `words-en.txt` (121k), built by `scripts/build-dictionaries.ts`. Plus texting words, sacres, Québec words and names.
  A word that exists nowhere triggers the rewrite.
- **`swearing.ts`:** `swearMode`, his swearing ceiling by mood, familiarity and context.
- **`style/tells.ts`:**
  - `tidy` (em dashes, stage notes, links);
  - `oneDraft` (removes alternative drafts, including quote-glued ones);
  - `tellsOf` (corny or AI-like lines, roleplay stage directions);
  - `leaks` (his private notes showing up).

### 2.5b Following the conversation and checking facts: `H/conversation/` [Implemented, batch 3]
- **`track.ts`:** deterministic notes, given top priority, about what's happening in the exchange: who "she", "he" or
  "it" is, a topic change, an answer to his question, a correction, a question about *their* life, their good or bad
  news.
- **`facts.ts`:** rules for facts he gets wrong (Noémie at UQAM, Biscuit a beagle, he's 19, no girlfriend, Messi left
  Barça, never his family's names for theirs). A violation triggers the one rewrite.
- **Notes in `notesFor`** have priorities: 1 essential (always kept), 2 knowledge, 3 colour. They fit a ~1,100-character
  budget of at most 8 notes, and serious moments drop the colour.
- **Deterministic guarantees after the rewrite:** a crisis always gets the help line, and a secret still given away is
  replaced by a deflection.

### 2.6 Cognition, message-level: `H/cognition/perspective.ts`, `inner.ts`
- **`perspective.ts` [Implemented]:** `frameOf(emotions)` gives:
  - patience, energy, sociability, humour, confidence, assertiveness, openness;
  - a reading style (charitable / neutral / suspicious / pessimistic / optimistic);
  - attention words, priorities, expectation, memory lens;
  - reply length, temperature, and the chance he asks something back.

  It sets the reply's shape and the "YOUR INNER STATE" note (`briefVoice`).
- **`inner.ts` [Experimental, off by default]:** a private LLM "thinking" pass (JSON: read, focus, stance, knows,
  look_up, intent, plan). It only runs with `PAT_COGNITION=deep`, and then only on revelations or strong moments. It's
  off because it added about 10 s and the 8B model's plans were often garbled. Its "feel" output is never applied.

### 2.7 Tools: `H/tools/` [Implemented]
- `calculator.ts`;
- `everyday.ts` (weather for Montréal, Open-Meteo);
- `knowledge.ts` (local knowledge with vectors);
- `search.ts` (web search query building);
- `sports.ts` (ESPN results for Barça and the Habs; results move his mood once per match).

Nexus also has its own tools (prices, FX, maths, Tavily search, wiki briefs).

### 2.8 Authority: `H/authority/system.ts` [Implemented]
- **Speak as PatOS:** for the PatOS system account only, checked by the relay (`ctx.authority = 'system'`).
- **What it does:** what PatOS states becomes true for him in that conversation. Identity-breaking statements are
  **revelations** (impact, a 10-day scar, reinterpretation of memories).
- **Scope:** everything is in the session overlay and forgotten when the conversation is deleted. Privileged
  conversations are excluded from LIFE's timeline, the core (`heard`), outreach and secret ledgers.

### 2.9 Threads and outreach: `H/threads.ts`, `H/outreach.ts` [Implemented]
- **`Threads`:** one conversation per account `who` (`threads/`), shared by Talk and Messages; unread, read marks,
  history.
- **`Outreach`:** he texts first.
  1. A deterministic gate: awake and free, someone he really talks with, no barging in, no double texting, at most once
     a day per person.
  2. A scored reason: something from his day, their news, loneliness.
  3. Only then the model writes the text.
  4. An id fixed before writing (`'o' + scene + '-' + who`), so a message is never sent twice.

  `outbox.json` is flushed every 30 s by server.ts to the relay, which pushes a notification (deduplicated by id).

### 2.10 LIFE world: `H/life/` [Implemented]
- **`schedule.ts`:** scene times. Every 45 min by day; at night 00:00, 00:45, then 01:00, 02:00, 03:00, 04:00 (never
  x:30); 05:00 onward normal; 15-minute scenes. `lastScene`, `sceneNow`, `nextScene`, `scenesBetween`.
- **`world.ts`:**
  - `PLACES` (home, dawson, shop, gaby, dep, tims, library, park, jay, mile_end);
  - `travelMinutes` (nominal);
  - needs `DRIFT` (energy −0.042/h, hunger −0.11/h, social −0.035/h, fun −0.045/h);
  - `ACTIVITIES` (doing, doingFr, past, places, tags, needs effects, feel, cost, pay, when, with, laptop);
  - `INCIDENTS` (per activity; `ambiguous` and `valence` fields for research);
  - `BEATS` (small timed actions), `chores`;
  - class `PERIODS` and `BREAKS`, `offSchool`;
  - `START_OBJECTS`, `START_GOALS`.
- **`engine.ts` (`Life`, ~720 lines):** the scene cycle (§5.2), options scoring, model decision plus validation,
  execution, beats, incidents, dreams, plans from conversations (`plans()`, `PLAN_MAP`, time parsing), `situation()`
  for Talk, `dayLog()`, `onChat`, `texted`, `fromTalk`, `summary()` (LIFE app). The research hooks come next.
- **Research hooks:** `core`, `self`, `predictor`, `npcs`, `heard`, `typing`, `idle`, `research()`, `inbox`,
  `textNoemie`, `feelBody`, consolidation, wake-up.
- **`db.ts`:** `LifeDb` (SQLite, §4).
- **`mind.ts`:** §2.11.
- **`npcs.ts`:** §6.3.

### 2.11 Mind: `H/life/mind.ts` (`Mind`) [Implemented]
Deterministic habits and inner life (beta 8), persisted in `life.db › mind`:
- **Working memory** `wm`: at most 5 thoughts, salience fading 15%/h. It's the core's working memory too.
- **Motivation** per domain (school, training, work, social, gaming, projects, family) drifting to its base at 1.2%/h,
  and **self-control** `control` (wears down with hours, fatigue and stress; +0.12/h asleep).
- **`pull()`:** score adjustments for LIFE options:
  - homework urgency (scaled by *predicted* sessions left);
  - training evenings (Mon / Wed / Fri, after 18:00);
  - fun pulls when he's bored or tired.
- **`impulse()`:** the phone wins over study, training, sleep or getting up (seeded probability, at most every 3 h). He
  notices 20–50 minutes later, which gives back a bit of control.
- **Tasks:**
  - the networks lab (Mon → Thu) and databases homework (Wed → next Mon), every school week;
  - a task not started can be forgotten once;
  - `reminders()`: school or the last day brings it back, sometimes with a scare ("cooked… still 4 days");
  - progress is 0.25–0.5 per session;
  - handed in finished, rushed or half done on the due day.
- **Training plan:** sessions, skips, streak, inspiration.
- **Worries and expectations:** finals, Noémie's show (`show.expectation`, `show.outcome`: talked / interrupted /
  chickened).
- **People last seen.**
- **Secrets:** `disclosure()` (EN/FR notes by trust ≥ 0.6), `noteTold()`, `opensUp()`, `leaked()` (feeds the rewrite).
- **Noémie as a moving story:** `noemie(now, lang, open)` (public vs private version), `noemieWeight()`.
- **`notes()`:** at most 2 short Talk notes that fit the message.

### 2.12 Cognitive core: `H/cognition/core/` [Experimental]
Detailed in §5.3.
- **`types.ts`:** `Content`, `Reaction`, `CoreState`, traces.
- **`workspace.ts`:** `Core`, the cycle, modes, encode, `topicOf`.
- **`processors.ts`:** the 8 processors, `HOME`, `POSITIVITY_OFFSET`.
- **`experiments.ts`, `evaluation.ts`:** the experiments.
- **`dice.ts`:** the shared seeded random function.

### 2.13 Self-model: `H/cognition/self.ts` [Experimental]
Beliefs about himself next to his record (§7.3).

### 2.14 Predictions: `H/cognition/predict.ts` [Experimental]
Kalman-like models with surprise (§6.4).

### 2.15 Autonomy: `H/cognition/autonomy.ts` [Experimental]
`unresolved()` (idle thinking) and `consolidate()` (night) (§6.5).

### 2.16 Nexus: `H/nexus/` [Implemented]
Detailed in §8.

---

## 3. How the subsystems communicate

The rule of the architecture: **the world owns facts, the mind owns beliefs.** LIFE validates what's possible. Félix's
state only changes through:
- the emotion engine's `impulse()`;
- the core's reactions;
- explicit store writes.

| From → to | Mechanism | Status |
|---|---|---|
| Message → his feelings | `appraise()` → `impulse()` (index.ts step 4) | Implemented |
| Message → his memory | `recall()` (step 6), then reflection (`extract`) after the reply | Implemented |
| His state → the reply | `notesFor()`: situation, body, earlier today, "just now" beat, Noémie, mind notes, self-belief, uncertain readings, secrets, schedule, day log, inner state, relationship, memories → Nexus `factsNote` | Implemented |
| Message → his core | `Life.heard(text, now, who)` after the reply (`setImmediate`): one `message` percept, one cycle; compares it with any typing expectation | Experimental |
| Typing → his core | client `PatOS.felix.typing()` → `POST /api/pat/felix/typing` → job `{felix: {typing: true}}` → `Life.typing()` | Experimental |
| Chat → LIFE | `Life.onChat` (social need +0.04, a timeline line per conversation per hour), `fromTalk` (diary plans become timeline events), plans read by `Life.plans()` and steering options | Implemented |
| LIFE → chat | `Life.situation()`, `Life.now()`, `dayLog()`, Mind and Self notes, `__felixLife` global read by Nexus's dailyLife note | Implemented |
| LIFE → outreach | after a live scene: `Outreach.consider()` | Implemented |
| World events → core | percepts pushed into `Life.seen` during a scene: incidents, mind events, impulses, body signals, travel and enjoyment prediction errors, Jay's answers, NPC messages, self gaps. Processed once at scene end (`core.cycle`) | Experimental |
| Core → LIFE decisions | `core.planBias(activity)` added to option scores (2-hour biases); motivation and control changes go through Mind, which `pull()` reads | Experimental |
| Core → memory | `encode()`: settled readings (confidence ≥ 0.5, \|valence\| ≥ 0.35) become `inferred` memories; memory processor recall | Experimental |
| Core → working memory | winners with French text enter `Mind.wm`, read by LIFE thoughts, the decision prompt and Talk | Experimental |
| Self-model ↔ core | gaps become `self` percepts; the `self` processor's `insight` calls `SelfModel.insight()` | Experimental |
| Predictor ↔ LIFE | `expect()` in option scoring (travel, enjoyment, Jay); `resolve()` at outcomes; surprises become `expectation` percepts | Experimental |
| NPCs ↔ LIFE | `jayAnswers()` in `decide()`; `felixTexts()`, then the inbox delivered by `Life.inbox()` when he can look; `noemieAfterShow()` | Experimental |
| Server → LIFE | `lifeTick` every 20 s: a due scene → `life.run` job (yields to users); none → `Life.idle()` if the queue is empty | Implemented / Experimental (idle) |
| Mac → relay | long-poll `/api/pat/agent/next`, events `/agent/events`, outbox `/agent/notify` | Implemented |

Users always go first:
- The queue in server.ts puts user jobs before LIFE jobs.
- A new user job aborts a running scene's model call (`lifeYield`); the scene then finishes by the rules.

---

## 4. Every store and state variable

All of these live in **FELIX_HOME** (`<PAT_HOME>/felix/`, formerly `persona/`), unless noted otherwise. FELIX-DATA.md has the
full inventory, schema versions, snapshots, integrity and commands.

| Store | Format | Contents | Written by |
|---|---|---|---|
| `emotions.json` | JSON (`EmotionalState`) | `emotions` (30 values 0–1), `momentum`, `mood {valence, arousal}`, `scars[]`, `causes[]` (≤ 24), `recent[]` (≤ 20 appraisals), `lastTalk`, `turns` | `FeelingsStore` (every impulse, relax, wake) |
| `relationships.json` | JSON map who → `Relationship` | familiarity, affection, trust, tension, conversations, messages, insideJokes, notes | `RelationshipStore` (after replies and reflection) |
| `memories.jsonl` | JSONL (`Memory`) | everything he remembers, see the fields below | `MemoryStore` |
| `journal.md` | markdown | human-readable diary of new memories | `MemoryStore` |
| `memory-vectors.json` | JSON | int8 bge-m3 vectors by memory id | `VectorIndex` |
| `sessions/<conv>.json` | JSON | privileged overlay: memories, emotions, relationships, truths | `MemoryStore` sessions |
| `threads/` | JSON per account | the shared Talk/Messages conversation, readAt | `Threads` |
| `outbox.json` | JSON | messages he texted first, until the relay confirms | `Outreach` |
| `world.json` | JSON | which match results he has already felt | `HumanPersona` |
| `conversation-state.json` | JSON | stories told per person, Noémie today, pending corrections, pending reflections (persisted since Nov 24) | `storage/state.ts` |
| `manifest.json`, `backups/` | JSON, folders | layout and schema versions, migrations; daily snapshots | `storage/` |
| `nexus/` | various | Nexus's own data (repeat guard, style memory, router cache, prices…) | Nexus |
| `life.db` | SQLite (WAL) | below | `LifeDb` |
| `<PAT_HOME>/cache/slots/` | llama.cpp slot files | the prepared prompts, saved before unload (~200 MB each) | `Model.saveSlots` |
| `<PAT_HOME>/cache/nexus-engine.mjs` | JS bundle | Nexus bundled by esbuild | `nexus/bridge.ts` |
| relay `PATOS_DATA/pat/felix.json` | JSON (Railway) | unread counts per account, last message | `pat-relay.js` |

**`Memory` fields** (`H/types.ts`):
- identity and content: `id`, `kind` (childhood, life-event, daily, conversation, relationship, preference, opinion,
  emotional, fact, plan, knowledge, revelation, dream), `summary`, `detail`, `lang`;
- time: `when {start, end, precision, age, approximate}`, `recordedAt`;
- origin: `source` (seed / self / user / system / world / life), **`provenance`** (observed / reported / inferred /
  recalled / predicted / hypothetical / world / dream / generated / interoceptive / seed). Always set since the
  foundation work; the rules for each are in `storage/knowledge.ts` and FELIX-DATA.md;
- context: `people`, `places`, `tags`;
- weight: `importance`, `feelings`, `valence`, `vividness`;
- history: `links`, `supersedes`, `status` (active / superseded / retracted), `scope` (self or user:who),
  `conversation`, `confidence`, `recalls`, `lastRecalled`, `reinterpretation`.

### `life.db` tables
- **`state` (k → JSON):**
  - **`state`:** `LifeState`:
    - place, activity, since, until, needs (energy, hunger, social, fun), money, goals;
    - lastScene, lastSceneAt, updatedAt;
    - `lived` (incident, plan and memory keys with dates; also `consolidated:<day>`, `texted-noemie`);
    - recent activities, travelUntil, travelTo, talks;
    - `body` (last body signals), `sleepAvg`, `idleAt`, `revisited`.
  - **`mind`:** `MindState`: motivation, control, wm, tasks, worries, training, people, told (who → secret ids),
    impulseAt, lastDay, show.
  - **`core`:** `CoreState`: bias (topic → 0–1), pending (≤ 6 contents), plan (activity → {v, until}), readings (ref →
    valence, confidence, text, about, topic, at, history, encoded), lastCycleAt, cycles, seq, expecting (who →
    expectation), anticipations (≤ 30).
  - **`self`:** `SelfState`: beliefs (training, school, phone, sleep, noemie), each with claim, believed, evidence, n,
    aware, insights, history (≤ 40).
  - **`predict`:** `PredictState`: models (key → mean, v, n, prior), open (≤ 40), log (≤ 400 outcomes with error and
    surprise), seq.
  - **`npcs`:** `NpcsState`: people (jay, noemie, amira → mood, closeness, lastWithFelix, log), inbox, seq,
    inferences (≤ 50: his reading of a silence before and after he learned why, vs the truth).
- **`events`:** the timeline (at, scene, kind, place, activity, text, data). Kinds: scene, activity, continue, travel,
  beat, incident, mind, impulse, social, talk, plan, dream, awake, sleep, consolidation, gap.
- **`actions`:** each decision (options with scores, chosen, by model or rules, thought, valid, note: "impulse…",
  "Jay said no…").
- **`objects`:** things that stay where they were left (his laptop).
- **`cycles`:** each cognitive cycle's full trace (§5.3), kept 30 days.

---

## 5. The complete cycles

### 5.1 A message (`HumanPersona.answer`) [Implemented]
1. **Thread:** the message goes into the account's shared thread (Talk and Messages); history comes from the thread.
2. **quickHi:** a bare greeting gets an instant reply from where he is (class, work, asleep, travelling), never the
   same as his recent lines. **No model.** Done.
3. **Time passes:** `relax()` relaxes his feelings for the elapsed time; `dueDays` when LIFE isn't running.
4. **World:** sports results move his mood once per match.
5. **Appraisal:** loneliness after long silences; `impulse(appraisal)`; an apology resolves hurt causes.
6. **Authority** (privileged only): statements become truths; revelations bring impact, a scar and a reinterpretation.
7. **Recall:** k = 4 with bge-m3 (800 ms cap); strong memories bring their feelings back.
8. **Frame and notes:** `frameOf(st)` gives his state's effect on the reply; `notesFor()` builds the notes.
9. **Nexus v2:** `runV2()` with Félix's settings (§8) writes the reply.
10. **Checks:** `tidy`, `oneDraft`, `plainHi`. Then **one combined rewrite at most** if:
    - it came out empty or leaked his notes;
    - it has a serious tell;
    - it's in the wrong language;
    - it has words that exist nowhere;
    - it **gave away a secret** to someone he doesn't trust.

    Then `quebecize` for French, and emoji capped at 2.
11. **After the reply:**
    - `noteTold` (secrets ledger);
    - `Life.heard` (core cycle, typing comparison);
    - `onChat` (LIFE);
    - `keepHot` (warm prompt);
    - the thread gets his reply;
    - relationship updates;
    - reflection queued (LLM, after 6 s of quiet).

### 5.2 A LIFE scene (`Life.scene`) [Implemented, with Experimental parts marked]
1. **`advance(t)`:**
   - needs drift plus the activity's effects (sleep restores energy 0.14/h);
   - money from paid work;
   - needs → emotions (fatigue, irritation, loneliness, boredom);
   - `relax`;
   - `core.passTime` and `mind.passTime` [Exp].
2. **Day scenes:**
   - **`mindScene`:**
     - NPC day [Exp];
     - phone outcome for yesterday [Exp];
     - `newDay` (assignments, forgetting, hand-ins, memory fading, inspiration);
     - `upcoming` (worries);
     - `reminders`, `checkSkipped`.

     Each happening goes on the timeline, into his feelings, into memory if important, and becomes a percept [Exp].
     Self-model outcomes are observed, and the biggest self gap becomes a `self` percept [Exp].
   - **`feelBody`:** "running on empty" / "starving", at most every 3 h [Exp].
   - **`inbox`:** NPC messages, only if he's not in class, at work or asleep [Exp].
3. **Night scene while asleep:**
   - consolidation once per night [Exp];
   - then awake (anxiety, hunger), a dream (LLM, live scenes only; stored as `dream`), or sleep.
4. **Otherwise `decide()`:**
   - `options()` scores every possible activity: needs, emotions, variety, tags, obligations, goals, interests, plans,
     cost, *predicted* travel [Exp], learned enjoyment [Exp], Mind `pull` [Exp for sessions], core plan bias [Exp], Jay
     availability [Exp], body limits, a little seeded noise.
   - Obligations (classes, shift) are forced unless energy < 0.15.
   - Otherwise the **LLM picks among the top 4** (JSON choice + thought; prompt includes his body, feelings, goals, what
     he's stuck on, his willpower, homework), and the world **revalidates** the pick.
   - Then **impulse** (the phone may win) and **Jay's answer** (he may say no → fallback).
   - The action is logged.
5. **`execute()`:**
   - travel with real variability and prediction error [Exp];
   - laptop goes with him;
   - **wake-up** reset when leaving sleep [Exp: neutral mood];
   - the activity's feelings;
   - an incident (30%, seeded, not repeated within 10 days);
   - **beats** (3–5 timed small actions, chores, class breaks);
   - Mind `did`;
   - enjoyment prediction error [Exp];
   - Noémie texting [Exp];
   - the show outcome (his confidence and her night) [Exp];
   - goals progress, plans kept, the activity's memory (once per activity per day).
6. **End of scene:** **`core.cycle(sc.start, seen)`** [Exp]; inference bookkeeping [Exp]; save everything.

Missed scenes (Mac asleep or off) are lived by the rules only. Gaps longer than about 64 scenes are skipped ("a stretch
of days went by").

### 5.3 A cognitive cycle (`Core.cycle`) [Experimental]
1. **Perception gate:** each percept is noticed if `strength × (1 + bias[topic]) − load ≥ 0.12`, where load is 0.08 in
   class or at work. Otherwise it's recorded as *missed*: the world knows it, he doesn't.
2. **Candidates:**
   - pending contents from earlier cycles (they fade 25%/h);
   - noticed percepts;
   - the top working-memory thought (strength = salience × 0.6) if salience ≥ 0.3;
   - with nothing at all, **no cycle** (idle).
3. **Iteration** (at most `MAX_ITER` = 4):
   - score = strength × (1 + bias) + 0.15 × |valence| (+0.02 if not a thought);
   - stop if the best is below 0.22 ("quiet");
   - the winner is broadcast to all active processors, which all see the same state;
   - reactions are applied: emotion impulses (weight 0.7), attention bias, motivation, control, 2-hour plan biases,
     readings, confidence changes, working-memory thoughts, insights, flags;
   - new contents join the candidates;
   - the winner enters working memory (if it has French text);
   - stop if nothing moved and nothing new ("settled").
4. **After:** leftovers with strength ≥ 0.2 stay pending (≤ 6); settled readings are encoded as `inferred` memories;
   the trace is written.
5. **Modes** (`PAT_FELIX_CORE` or `deps.coreMode`):
   - `recurrent` (default);
   - `feedforward` (all contents to all processors in one pass, outputs never processed);
   - `local` (each content only to its `HOME` processor);
   - `off`.

   `deps.disabled` removes processors (ablation).
6. **Trace:**
   - at, scene (key, `idle`, `talk` or `typing`), mode, durationMs, percepts, missed, stop (quiet / limit / settled /
     idle);
   - per iteration: winner, competitors, reactions, delta;
   - availability (content → processors that used it), flags (changed-mind, uncertain-reading, distracted,
     insight:x), before and after snapshots.

**The 8 processors** (`processors.ts`):

| Processor | Reacts to | Effect |
|---|---|---|
| attention | every winner | bias[topic] += 0.12 × strength (+0.08 if strongly valenced) |
| interpretation | ambiguous percept; recalled memory on an open reading's topic; a reported explanation | first reading = 0.05 (positivity offset) + 0.4 × face + 0.5 × current valence − 0.6 × (anxiety − rest); memory: 0.55 × reading + 0.45 × memory valence × confidence + 0.1 × valence; explanation: 0.8 × told + 0.2 × reading, confidence 0.9 |
| emotion (secondary appraisal) | readings, recalled memories, strong worries, prediction errors | small impulses (primary affect already landed at perception) |
| memory | non-memory contents (and rumination thoughts with a ref) | best mood-congruent relevant memory (score ≥ 0.42, by words, meaning or people; about the same people), once per cycle |
| motivation | body (control −0.04), tasks, Noémie readings, school worries | Mind motivation and control |
| planning | body, tasks, worries, Noémie readings, `bears` | 2-hour option biases (nap +0.5, study −0.25, workout −0.35 when exhausted…) |
| monitor | readings (changed mind → confidence −0.15 and a "not sure" thought; strong reading on thin evidence → flag); drift in class or at work (control > 0.5 → topic bias −0.1, else control −0.02) | metacognitive regulation |
| self | `self` contents (a gap) | `SelfModel.insight`, guilt or pride, motivation, plans |

### 5.4 An idle moment (`Life.idle`) [Experimental]
- **When:** called by lifeTick when no scene is due and the queue is empty; never asleep; at most every 10 min.
- **Seeds** (`autonomy.unresolved`), at most 2, each at most every 3 h:
  - unsettled readings (confidence < 0.55, < 1 day old, not encoded) → rumination thought;
  - homework due within 1.5 days and under half done;
  - Noémie's show within 2 days.
- **None:** no cycle, nothing logged.

### 5.5 A night [Implemented / Experimental]
- **Consolidation** (first night scene from 01:00, the day 12 h earlier):
  - a day gist (≥ 3 episodes, `inferred`, linked; small episodes fade 20%);
  - learned preferences when an activity's enjoyment differs from expectation beyond his general optimism (≥ 0.12;
    supersedes older).
- **Dreams** (LLM, live only, provenance `dream`), or a moment awake.
- **Wake-up** (`wake()`) when the first awake activity starts. See §7.1.

---

## 6. LIFE, the social world, autonomous processing

### 6.1 Time and schedule [Implemented]
- **Montréal time everywhere** (`chronology.ts`).
- **School weeks:** class periods 9:00–10:30, 10:45–12:15, 13:15–15:30, with a break at 10:30, lunch 12:15–13:15 and a
  break at 14:15.
- **Shifts:** at the computer shop.
- **Fixed events:** Noémie's show on **December 5, 2026** (19:30, Mile End); finals from December 8; the web dev project
  deadline.
- **Off-school days:** `offSchool()`.

### 6.2 Body and needs [Implemented; embodiment parts Experimental]
- **Needs** 0–1: energy, hunger, social, fun. Drift per hour, plus activity effects.
- **Needs feed emotions:** low energy → fatigue, hunger → irritation, social → loneliness, fun → boredom.
- **Body limits:** no workout below 0.15 energy; obligations skipped only below 0.15 energy.
- **Body signals** become interoceptive percepts.
- **Sleep:** average tracked (`sleepAvg`, EMA 0.2).
- **Perception depends on action:** messages wait while he's in class, at work or asleep.
- **Weather** affects outside activities (when known).
- **[Planned]:** physical comfort, cold walks as percepts, a phone battery.

### 6.3 Other people (`life/npcs.ts`) [Experimental]
- **Jay:**
  - his week: Provigo evening shifts (Wed, Sat, some Mondays), Dawson by day;
  - `jayAnswers()`: busy → no with the reason; otherwise willing with probability 0.55 + 0.3 × mood + 0.15 × closeness;
  - Félix learns `social:jay-free:<weekday>`.
- **Noémie:**
  - her week: UQAM classes, rehearsal Tue/Thu 18:30–22:00, café Sat 8–13;
  - `felixTexts()`: free → a quick warm reply; busy → a message with the real reason when she's free again;
  - Félix meanwhile reads the silence (an ambiguous percept), and her explanation later settles his reading;
  - `noemieAfterShow()`: open with probability 0.25 + 0.5 × mood + 0.2 × closeness.
- **Amira:** Concordia by day; an ambiguous "we need to talk later" incident.
- **Shared mechanics:** daily mood drift (seeded); closeness −0.01/day after 4 days apart, +0.02 when together.
- **In the fiction only:** they never contact real people.
- **Other characters** (family, Kevin, Karim, Olivier, Priya, Chloé, Biscuit) exist only as profile text and incident
  participants [Planned: their own state].

### 6.4 Predictions (`cognition/predict.ts`) [Experimental]

| Key | Predicts | Prior | Noise (R) |
|---|---|---|---|
| `travel:<a-b>` | trip minutes | nominal | 16 |
| `enjoy:<activity>` | how good it feels (−1…1) | usual feel + 0.25 (impact bias) + love × 0.1 | 0.05 |
| `task:sessions` | sessions an assignment needs | 1.5 (planning fallacy) | 0.4 |
| `self:workout` | trains tonight | self-belief | 0.2 |
| `social:noemie-talk` | talks to her at the show | from his expectation | 0.2 |
| `social:jay-free:<wd>` | Jay free | 0.8 | 0.2 |
| `social:typing-topic` | the message matches what he expected | 0.5 | 0.2 |

**How they update:**
- Kalman gain K = v / (v + R), mean += K × error, v = (1 − K) × v + Q. Learning can be turned off (`deps.learn`).
- Surprise = |error| / √(v + R). Surprises ≥ 1.5 (≥ 1 for typing) become percepts.
- Unfinished homework teaches too (sessions ÷ progress).
- Predictions are never written to memory as events.

### 6.5 Autonomous processing [Experimental]
- **Idle thinking:** §5.4.
- **Consolidation:** §5.5.
- **Outreach** (texting first) is the oldest autonomous behaviour [Implemented].
- **LLM in autonomy:** dreams and the scene choice only.
- **[Planned]:** the LLM for counterfactuals and plans in idle moments, measured against not using it.

---

## 7. Emotion, personality, self-model

### 7.1 Emotion engine (`emotion/engine.ts`) [Implemented]
- **The 30 emotions:**
  happiness, sadness, excitement, anger, irritation, frustration, curiosity, confusion, surprise, fear, anxiety,
  embarrassment, confidence, boredom, loneliness, affection, jealousy, nostalgia, disappointment, relief, motivation,
  amusement, pride, guilt, gratitude, hope, shock, disbelief, uncertainty, fatigue.
- **Three speeds:**
  - emotions: per-emotion half-lives, from surprise 6 min to affection 24 h; strong feelings linger;
  - mood: valence and arousal with a half-life of about 4 h;
  - scars: baseline shifts over days.
- **`impulse()`:**
  - scaled by reactivity, then by mood congruence (±35%);
  - momentum (same direction +30% max);
  - saturation near 1 (max 0.97);
  - then `interact()` (cross-influences such as frustration → irritation, relief → −anxiety);
  - each cause is recorded.
- **`relax()`:** toward `baselineNow` (temperament + scars + circadian fatigue).
- **`resolve()`:** eases a cause and brings relief.
- **`salient()`:** what he's feeling above rest.
- **Neutral resting mood (beta 10):** baseline valence = 0 (`valenceOf` is relative to rest); a fresh state's mood is 0.
- **Wake-up (`wake()`, beta 10):**
  - good feelings keep 20% of their excess, bad ones 50%, affection 70%;
  - mood ×0.2 if positive, ×0.5 if negative;
  - arousal 0.15, fatigue +0.1 (sleep inertia);
  - a short night relative to his average adds irritation and fatigue and lowers motivation;
  - a long one helps a little.

  Grounded in experience-sampling findings, with sources in `docs/research/PHASE-3-SELF-MODEL.md`.
- **Who changes his emotions:** only the engine, from rules and the core's reactions. The LLM never sets them (the inner
  pass's "feel" is ignored).

### 7.2 Personality [Implemented]
His personality comes from several places, not one prompt:
- **Temperament:** reactivity, e.g. excitement 1.25, amusement 1.2, anger 0.7; resilience 0.6.
- **Interests and opinions.**
- **Swearing ceiling.**
- **Frame:** humour, patience and the rest (§2.6).
- **Nexus's IDENTITY and HOW YOU TALK guide**, in English and French.
- **Secrets policy.**
- **Habits:** in Mind.

He believes he is human. There are no "don't act like an AI" rules: the identity is written as his life, not as rules.

### 7.3 Self-model (`cognition/self.ts`) [Experimental]

| Belief | Starts at | Outcomes |
|---|---|---|
| training: "I stick to my training plan" | 0.7 | workout 1 / skipped 0 |
| school: "I keep up with my homework" | 0.65 | finished 1 / rushed 0.6 / half done 0 / remembered at the last minute 0.2 |
| phone: "I don't waste that much time on my phone" | 0.6 | impulse 0 / a day without one 1 |
| sleep: "I get enough sleep" | 0.6 | ≥ 7.5 h 1 / ≥ 6.5 h 0.5 / less 0 |
| noemie: "I can actually talk to Noémie" | 0.4 | the show: talked or went up 1 / chickened 0 |

**How it works:**
- **Two numbers per belief:** `evidence` is a running rate (weight max(0.2, 1/n)); `believed` updates with an
  asymmetry: good news 0.25, bad news 0.08, or 0.3 for 3 days after an insight.
- **Gaps:** a gap ≥ 0.22 on ≥ 4 outcomes is noticeable and becomes a `self` content that must win his workspace.
- **Insight:** the belief moves 60% toward the record, and he stays aware for 3 days.
- **Talk:** `note()` speaks from the belief, or from the insight if recent.
- **`calibration()`:** error for beliefs with many vs few outcomes.

**[Planned]:**
- how he thinks others see him;
- abilities and limitations as beliefs;
- confidence calibration against outcomes for his readings and predictions.

---

## 8. Nexus and LLM integration

### 8.1 Models and serving [Implemented]
- **`inference/runtime.ts`:**
  - **Chat model:** llama-server `-c 20480` (2 × the configured ctx), `-np 6 -kvu`, q8_0 KV cache, `--cache-ram 0`,
    `--slot-save-path <PAT_HOME>/cache/slots`, `--spec-type ngram-simple`, optional LoRA.
  - **Embedding model:** bge-m3 (`--embedding`, pooling cls).
- **`inference/slots.ts`:** pinned slots: 0 Félix chat, 1 tone read, 2 greeting read, 3 small checks and reflection,
  4 his other jobs (roast, search, question…), 5 Pat the assistant. `slotFor(system)` routes by prompt.
- **`inference/model.ts`:** load on demand. After **15 minutes idle** it saves slots 0, 1, 2, 4 and 5 to disk and
  unloads. Restore on load takes about 16–90 ms instead of about 13 s of prefill.
- **`inference/llm.ts`:** `complete`, `parseJson`.
- **`inference/ollama-compat.ts`:** an Ollama-style API on port + 5 for Nexus.
- **Speed:**
  - greetings 0 s;
  - typical replies 5–8 s warm (target ≤ 5 s not always met);
  - the first message after a restart 14–17 s (the prompt is rebuilt);
  - prefill about 200 tok/s (hardware).
- **Gemma** is not used for Félix. Pat's own model choices are separate.

### 8.2 Nexus v2 (`H/nexus/`) [Implemented]
- **What it is:** Nexus AI, a Discord bot engine, vendored under `ai-engine/` and bundled by esbuild (`bridge.ts`, with
  shims for `bun:sqlite`) into `<PAT_HOME>/cache/nexus-engine.mjs`. It's rebuilt when its files change. Its data lives
  in `<PAT_HOME>/persona/nexus/`.
- **`runV2(text, settings, deps, steps)`** (`v2/pipeline.ts`): route (rules, then a labelled-example router with bge-m3
  embeddings) → gather what the specialist needs → generate with the specialist's instructions → its cleanup → repeat
  guard.
  - **Specialists** (`v2/specialists.ts`): chat, roast, question, search, code, writing, maths, pc, video, helper,
    support. Félix's `IDENTITY` (no disclaimers) and "HOW YOU TALK" guide in EN/FR are in chat, roast and support.
  - **Rule routes that keep Félix in chat:** Barça and Habs talk, people in his life (`deps.aboutHisLife`, beta 8),
    corrections, debates.
- **What Félix gives it (`deps`):** `threadText`, **`factsNote`** (all his notes), `recentLines`, `findFacts` (his local
  knowledge, disabled for people in his life), `shouldSearchWeb` (not about himself or people in his life),
  `webQuery`, `budgetNote`, `pcFacts`, `aboutHisLife`.
- **Settings:** `discordUserId` (his per-person key), `userName`, `lang`, `revealed`, `routerVersion 'v2'`,
  `felixSwear`.
- **Félix-specific Nexus files:**
  - `v2/felix.ts` (his people);
  - `v2/persona.ts` (`toYou()`: third-person facts become "you");
  - `v2/humanEngine.ts` (acts: merci, coulé/poché, goodbyes, random words);
  - `v2/dailyLife.ts` (reads `globalThis.__felixLife`, his real day).
- **Nexus's Observatory** (SQLite traces of its own stages) exists but isn't wired into Félix Research [Planned].

### 8.3 Where the LLM is used (and where it isn't)

| Use | When | Notes |
|---|---|---|
| Reply | every non-greeting message | Nexus v2 |
| Rewrite | at most once per reply | combined problem list |
| Reflection (memory extraction) | after replies, when quiet | JSON, pattern fallback |
| LIFE scene choice | live scenes only | top 4 options, validated |
| Dreams | live night scenes | stored as `dream` |
| Outreach text | after the deterministic gate | checked like replies |
| Inner thinking | only `PAT_COGNITION=deep` | off by default |
| **Not used** | emotions, appraisal, the core and its processors, mind habits, self-model, predictions, NPCs, idle thinking, consolidation, typing, research view | all deterministic |

---

## 9. Experiments, results, limitations, failed hypotheses

**How to run them:** `node pat-intelligence/scripts/felix-experiments.ts` (about 80 s, no model, fresh temporary
copies of his starting self, fixed dates; never his real state).
- **Output:** `docs/research/results/latest.md` and `latest.json`, plus a line per run in `history.jsonl`.
- **Unit tests:** most experiments are also tests (`test/unit/felix-cognition.test.js`). H is too slow and only runs in
  the script.
- **Latest numbers below:** results run of Nov 23, 2026 on the beta 15 code (logged commit `57ee5ca`).

| ID | Question | Status | Key numbers |
|---|---|---|---|
| A | continuity without messages | supported | 19 cycles / 96 scenes (77 idle); working memory changes and carries over; identical after restart |
| C | global availability | supported | broadcast: attention, motivation, planning (local: motivation only); a nap scores 0.92 vs 0.42 |
| D | recurrent vs feedforward | supported | recurrent −0.2 → 0.07 → 0.31; feedforward −0.2; no good memories: −0.2; a bad memory: −0.31 |
| E | self-model accuracy | **not supported** (1/3) | aware vs blind gap: 0.19 vs 0.195, 0.172 vs 0.172, 0.125 vs 0.187; gaps won 2 of 232 competitions |
| F | prediction and learning | supported | enjoyment bias −0.004 vs −0.359; homework 1.5 → 2.64 sessions; travel bias 0.17 vs 0.91 min |
| M | metacognitive regulation | supported | attention to Noémie in class 0.04 (control 0.8) vs 0.21 (control 0.2) |
| N | autonomy | supported | rumination −0.2 → 0.31 (confidence 0.5) vs −0.2; 0 cycles when nothing is unresolved; 9 gists in 10 days; one learned preference |
| S | social world | supported | Jay refusals 4 → 2 (no learning: 10); Sat/Fri 0.4; Noémie readings moved toward truth 3/3; 7/10 messages seen 30+ min late; show: talked 17/20 (her good nights) vs 10/20 |
| B | typing anticipation | supported | expected topic "school", attention 0 → 0.17; matched / different / never came; priming 0.43 vs 0.37 |
| G | memory continuity | supported | promise kept; corrected fact superseded and not recalled; 76/85 small memories faded; provenance checks all pass |
| H | ablations (3 replications) | supported | see below |
| I | alternative explanations | supported | calm: script 0.27 vs core 0.31; busy: core never processed it (pending); weekly script gap 0.132 vs his noticing 0.152 |

**H** (dependencies consistent over 3 replications):
- **core off:** fewer surprises noticed, fewer memories recalled, less distraction, lower valence.
- **feedforward and local:** **more** insights (no competition), fewer surprises, fewer memories recalled.
- **removing interpretation, memory or motivation:** fewer memories recalled, valence changes.
- **removing emotion:** more memories recalled.
- **removing the monitor:** less distraction flagged (trivial).
- **no learning:** more surprises.
- **No measurable effect:** attention, planning, self, self-awareness.

### 9.1 Failed hypotheses and negative results (keep these in mind)
1. **Self-insight improves accuracy (E):** supported in 2–3 of 3 before the social world. With it, only 1 of 3: in a
   busy workspace, self-gaps almost never win. The mechanism holds (blind never notices, noticing never hurts); the
   effect is fragile.
2. **Learning travel times matters (F):** in the first versions it made no meaningful difference (the nominal times
   were already unbiased). The latest run shows a difference (0.17 vs 0.91 min), because the world's travel became more
   variable. Treat it as weak.
3. **Learned preferences emerge from experience (N):** the first version produced a "preference" for every activity.
   That was just the built-in impact bias, fixed by subtracting his general optimism. After the fix, 0–1 preferences in
   10 days.
4. **The attention, planning and self processors shape his life (H):** no measurable effect in 14 days.
5. **His own noticing beats a simple script (I2):** no. A weekly correction script is as accurate (0.132 vs 0.152).
6. **The final reading of an ambiguous event shows sophistication (I1):** no. A 3-line script reproduces it when calm.
   Only the busy case (no reappraisal) distinguishes the architecture.
7. **A private LLM thinking pass improves replies (`inner.ts`):** off. It took about 10 s and gave garbled plans.
8. **A positive resting mood is realistic:** replaced by a neutral one. The research says the positivity offset is in
   appraisal, not resting mood.
9. **The 8B model follows its notes:** it often doesn't:
   - vague or invented homework answers;
   - once it covered Noémie with a lie ("ma cousine") when told to keep the crush private;
   - once it named Noémie as a crush to a stranger. The leak check plus rewrite now catches that.

   Notes reduce these failures; they don't eliminate them.
10. **Replies under 5 s:** not reliably (5–8 s warm, 14–17 s after a restart).
11. **An explanation always moves his reading closer to the truth (S):** not when he was already close. After Noémie
    explained a silence, a good memory of her came back and nudged one reading from 0.48 past the truth (0.45) to 0.55.
    The criterion was revised in beta 16 to "within 0.15 of the truth every time, closer in most cases".

### 9.2 Bugs found by the experiments (fixed; listed so they aren't reintroduced)
- **Emotions saturated in fast conversations (beta 16):** feelings spread to each other on every impulse, and a fast
  chat fires dozens a minute, so anxiety, irritation and anger reached about 0.9 and he became hostile. Spreading is
  now paced by time (full strength at most once per 10 min, `SPREAD_MIN`, `EmotionalState.spreadAt`), and the same
  memory's feelings come back at most once per 30 min.
- **Exhaustion eroded motivation permanently:** zero workouts in two weeks. It now drains control only.
- **Wrong day consolidated:** "3 h ago" at the 3 am scene. Now 12 h.
- **E's largest gap sampled once a day:** missed same-day corrections. Now per observation.
- **Recall over a pre-filtered set:** BM25 idf collapsed, so no Noémie memories came back. Now it scores over all, then
  filters.
- **Lexical false recall:** "left on read" matched "my left eyebrow". Memories about a person must share the person.
- **Energy drained to 0 by 8 pm:** drift softened.
- **The show's NPC decision used one fixed draw:** now per night.

### 9.3 Limitations that apply to everything
- **Hand-written rules:** the rules and parameters were written by hand. The results show what the *architecture* does
  (causal structure, capacity limits), not that the values are psychologically right.
- **A fully observed world:** every number his mind uses is perfectly observed from LIFE. Real self-knowledge and
  perception are noisier.
- **Short and seeded runs:** 14–28 day seeded runs, with replications only for E and H.
- **Theory mapping:**
  - GNWT "ignition" is approximated by working-memory persistence;
  - RPT's recurrence is between modules (an analogy);
  - "higher-order" is functional;
  - prediction is flat (no hierarchy);
  - embodiment is simulated;
  - IIT doesn't apply to software on conventional hardware.
- **What he says isn't evidence:** his words are the LLM's, so they're never evidence about his state. Nothing here is
  evidence of subjective experience (evidence levels in `docs/research/PHASE-1-ARCHITECTURE-REVIEW.md` §6).

---

## 10. Research dashboard and measurements

### Félix Research (`js/apps/research.js`) [Implemented]
- **Access:** Settings › Pat Intelligence › Félix Research, for the PatOS system account only. The relay checks it
  (`/api/pat/life?view=research`).
- **Refresh:** every minute while open.
- **Read-only:** `Life.research()` and `HumanPersona.researchView()` never advance time or run a cycle.

| Section | Shows |
|---|---|
| Overview | core mode, processors, cycles total and today (idle, talk, typing), milestones, RAM, avg cycle, model |
| Mind | attention biases, working memory, pending, readings (with history), self-model believed vs record, feelings, mood, self-control, motivation, current expectations |
| Cognition | prediction models, recent prediction errors, anticipations, decisions, the last 15 cycles (winners, provenance, reactions, missed) |
| Memory | counts by provenance, fuzzy, gists, learned preferences, recent memories with provenance, confidence, vividness |
| World | Félix's place, doing, needs, usual sleep; Jay, Noémie, Amira (now, mood, closeness, last together); his readings vs the truth; social events |
| Experiments | `latest.json` with setup, result and limits per experiment; history per commit |
| Performance | RSS, heap, CPU user/system, load, free/total RAM, uptime, life.db size, avg/max cycle ms, model |

### Other views
- **LIFE app** (`js/apps/life.js`) [Implemented]: Now (state, needs, emotions, plans, goals, his mind, decisions,
  recent), Timeline (per day, scenes and events), Memories.
- **Local test API** on the Mac only (`127.0.0.1:11435`):
  - `POST /v1/pat` (a message as any `who`, any `now`);
  - `POST /v1/forget`;
  - `POST /v1/typing`;
  - `GET /status`;
  - `GET /life?view=…`;
  - `GET /felix?who=`;
  - `GET /research?n=` (raw core, mind, self, predict, npcs, cycles).
- **Not measured:** GPU usage (Metal counters need admin rights); per-stage reply timings for Félix (Nexus's
  Observatory has them, not wired in).

---

## 11. Configuration, operations, tests

**Environment variables:**
- `PAT_HOME`;
- `PAT_NO_LIFE=1` (no LIFE);
- `PAT_FELIX_CORE` (recurrent / feedforward / local / off);
- `PAT_COGNITION` (fast / deep);
- `PAT_DEBUG` (notes size, Nexus step timings);
- `PAT_NO_RELAY`;
- Nexus's own `NEXUS_*` (bundled defaults).

**Running:**
- `<PAT_HOME>/run.sh` loops `node pat-intelligence/server.ts`; killing the process restarts it on the current code.
- Log: `<PAT_HOME>/logs/pat-intelligence.log`.
- The relay (`pat-relay.js`) deploys with the site on Railway.

**Language evaluation** (Félix plan batch 2, `pat-intelligence/eval/felix/`):
- `run.ts`: an isolated copy of the service, reset before every case, recording each reply's stages.
- `compare.ts`: the baseline tables.
- Cases: 128 dev (repo) + 64 held-out (FELIX_HOME, checksum only).
- See docs/research/LANGUAGE-EVAL.md. Never runs against the real Félix.

**Tests:**
- `npm run typecheck`: strict tsconfig, plus a loose one for eval/ and Training/.
- `test/unit/pat-felix.test.js`: persona, LIFE, mind, plans, outreach, spelling, quickHi, tells.
- `test/unit/felix-cognition.test.js`: core guarantees, provenance, mood, self-model, predictions, experiments A C D E F
  M N S B G I, isolation from the assistant.
- `test/unit/pat-relay.test.js`: relay routes, including typing and research access.
- `test/browser/pat-intelligence.test.js`.

At beta 15, 51 unit and relay tests and 18 browser tests passed.

**Releases:** every push is a new beta in `updates.json`. `beta` is the number devices compare (it only goes up); `shown` is the number people see (restarted at 3 in 4.5.0). Each release keeps a few compact EN/FR notes. `node build.js` builds `dist/`.

---

## 12. Source map

| Area | Files |
|---|---|
| Server, queue, LIFE tick, test API | `pat-intelligence/server.ts`, `config.ts`, `personas/index.ts`, `personas/types.ts` |
| Inference | `pat-intelligence/inference/runtime.ts`, `model.ts`, `slots.ts`, `llm.ts`, `ollama-compat.ts` |
| Persona entry | `H/index.ts` |
| Identity | `H/identity/profile.ts`, `seed-memories.ts`, `daily-life.ts`, `prompt.ts` |
| Emotion | `H/emotion/engine.ts`, `appraisal.ts`, `state.ts` |
| Memory | `H/memory/store.ts`, `retrieval.ts`, `vectors.ts`, `extraction.ts`, `chronology.ts` |
| Message-level cognition | `H/cognition/perspective.ts`, `inner.ts` |
| Cognitive core | `H/cognition/core/workspace.ts`, `processors.ts`, `types.ts`, `dice.ts` |
| Self, prediction, autonomy | `H/cognition/self.ts`, `predict.ts`, `autonomy.ts` |
| Experiments | `H/cognition/core/experiments.ts` (A C D E F M N S), `evaluation.ts` (B G H I), `pat-intelligence/scripts/felix-experiments.ts` |
| LIFE | `H/life/engine.ts`, `world.ts`, `schedule.ts`, `db.ts`, `mind.ts`, `npcs.ts` |
| Language and style | `H/language/detect.ts`, `spell.ts`, `swearing.ts`, `quebec/*`, `H/style/tells.ts`, `pat-intelligence/scripts/build-dictionaries.ts`, `quebec-words.ts`, `pat-intelligence/data/words-*.txt` |
| Tools | `H/tools/*.ts` |
| Authority | `H/authority/system.ts` |
| Threads, outreach | `H/threads.ts`, `H/outreach.ts` |
| Nexus | `H/nexus/bridge.ts`, `entry.ts`, `shims/`, `ai-engine/v2/pipeline.ts`, `specialists.ts`, `felix.ts`, `persona.ts`, `humanEngine.ts`, `dailyLife.ts`, `router*.ts` |
| Relay and push | `pat-relay.js`, `push-server.js` |
| Client | `js/felix.js`, `js/pat.js`, `js/pat-intelligence.js`, `js/apps/messages.js`, `js/apps/life.js`, `js/apps/research.js`, `js/apps/settings.js`, `js/i18n-fr.js` |
| Docs | `docs/PAT-INTELLIGENCE.md` (feature history), `docs/research/` (brief, phases 1–8, results) |

---

## 13. Known gaps and where to start

**Partial (works, with gaps):**
- **Notes vs the 8B model:** the model sometimes ignores notes (homework details, privacy cover stories).
  Possible directions: shorter, stronger notes; a check for contradictions with known facts; a LoRA on his voice.
- **Speed:** 5–8 s warm. The prompt size is the main cost; measure with `PAT_DEBUG`.
- **Typing events:** sent from Messages only, not from Félix Talk.
- **Feelings across characters:** other people besides Jay, Noémie and Amira have no state of their own.
- **Conversation memories** older than beta 9 have no `provenance` (derive it from `source`).

**Experimental (measured; candidates for revision):**
- attention bias, planning biases and the self processor showed no measurable effect (H);
- self-insight is fragile in a busy world (E);
- learned preferences are rare (N);
- predictions are one-level and use only weekday as context.

**Planned (not built):**
- **Cognition:**
  - open questions he finds himself (not a fixed list);
  - LLM-assisted counterfactuals and plans in idle moments, with an ablation;
  - hierarchical prediction with learned precision.
- **Self-model:** how he thinks others see him; abilities and limitations as beliefs; calibration of readings and
  predictions against outcomes.
- **Evaluation:**
  - an LLM-only baseline for Experiment I;
  - longer runs and more replications for every experiment;
  - comparing what he *says* about his feelings with the core's state.
- **Other people:** more characters with state (family, coworkers).
- **Embodiment:** physical comfort and weather percepts.
- **Dashboard:** Nexus Observatory stage timings in Félix Research; GPU metrics (needs admin).

**Before adding something, check here first:** most "new" ideas touch an existing subsystem. Habits and willpower live
in Mind. Beliefs about himself live in SelfModel. Expectations live in Predictor. What competes for his attention goes
through the core. Facts about the world belong to LIFE.
