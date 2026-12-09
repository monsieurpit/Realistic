# Félix: Phase 0, architecture assessment and proposed roadmap

Written for: Patrick, to review and approve before any feature work starts. It answers Phase 0 of
the former Félix plan (§7, Phase 0; replaced by [FELIX-ROADMAP.md](FELIX-ROADMAP.md)) and builds on [FELIX-PERSONA.md](FELIX-PERSONA.md), the full technical
reference, so it doesn't repeat it.

**Status: APPROVED** (Nov 24, 2026), with D5 (LoRA training) excluded. Foundation batch done: see the corrections and §9.

Everything below was checked on the code at commit `5530384` and on the running Mac mini (November 24, 2026).
Measured values are labelled **observed**; anything else is labelled as an estimate.

---

## 1. Summary

**What exists today, and is a solid base:**
- **One shared state** for Félix across Talk, Messages and LIFE.
- **A deterministic emotion engine** (30 emotions, mood, scars, neutral resting state, paced spreading).
- **Memory** with provenance and supersession.
- **A LIFE world:** scenes, needs, activities, validated choices, timeline in SQLite.
- **A cognitive core:** workspace, 8 processors, recurrence, a self-model, predictions, idle thinking, consolidation,
  typing anticipation.
- **Three rule-based characters with their own decisions** (Jay, Noémie, Amira).
- **A research harness** with 12 reproducible experiments.

About half of the plan's cognitive items (C01–C16) are already partly there.

**What doesn't exist:**
- **A world in the plan's sense:** places are 10 names with travel times, not a map with entities.
- **A World Persona.**
- **Characters with their own memories and knowledge.**
- **Separate world and experience histories.**
- **A simulated computer, health/illness, skills.**
- **A unified, versioned, backed-up data root.**
- **A language evaluation suite.**

**The three biggest risks**, all observed:
1. ~~Memory on the Mac is already tight.~~ **Corrected after investigation (§9):** there was no memory pressure. The
   model's real footprint is about 1.5 GB (the 6 GB "RSS" was mostly its memory-mapped file). The compression is normal
   macOS behaviour across idle apps. Sharing the one loaded model with a budget is still the plan (D4).
2. **Language quality is the weakest link,** and it's the 8B model's limit as much as the prompts'. Everything in the
   plan that talks (Félix, the World Persona, characters) depends on it.
3. **No backups, no migrations, and a plaintext secret.** The plan's larger data model must not be built on that.

**The order I propose differs from the plan in one important place.** The **perception and experience boundary** moves
**before** the World Persona. Today LIFE writes Félix's memories directly. Once an LLM starts proposing world events,
that boundary must already exist, or invented events will leak into his autobiography.

---

## 2. Observed runtime facts

| Item | Observed value |
|---|---|
| Machine | Mac mini M4, 16 GB unified memory |
| Model server (llama-server) | RSS **6.0 GB**: Ministral 3 8B Q4 (`pat-intelligence-v1`, 5.2 GB file) + bge-m3 (0.6 GB) |
| Pat Intelligence service (Node) | RSS ~50 MB |
| Memory pressure | ~284k pages in the compressor (≈ 4.4 GB compressed) and ~6k free pages when measured |
| Model files on disk | **10 GB** in `<PAT_HOME>/models`: two 5.2 GB copies (the Ministral base and `pat-intelligence-v1`) plus bge-m3 |
| Unload policy | `config.json`: `keepLoaded: true`. **Corrected:** `keepLoaded` means the maximum of 15 minutes (`idleSecondsOf`), and the log shows unloads after 900 s idle. The 15-minute rule applies |
| Prepared-prompt restore | 85–95 ms (log) |
| Reply time | greetings 0 s; normal replies 5–8 s warm; 13–17 s for the first message after a restart (prompt rebuilt) |
| Prefill speed | ≈ 200 tokens/s (hardware) |
| Cognitive cycle | ≈ 2 ms (fresh test store); 5–50 ms on his real memory store |
| Slots | 6 pinned slots sharing one KV pool (`-c 20480 -np 6 -kvu`): Félix chat, tone, greeting, checks/reflection, his other jobs, Pat |
| His data (`<PAT_HOME>/persona`) | 10 MB in total: `memories.jsonl` 71 lines (45 seeds), `life.db` 192 KB + 516 KB WAL, vectors 744 KB, Nexus data 8.5 MB, 1 thread |
| Log | one 9.4 MB file, **never rotated**. About 186k of its lines are an old crash loop from Nov 15 (the pre-TypeScript server); historical, no longer happening |
| Outreach in production | no "texted first" in the log yet (the gate has never passed for a real person) |
| Tests | 22 unit files, 75 browser files. At the last run, all Félix, relay and update tests passed |

---

## 3. Persistence and source of truth

| Data | Where | Authoritative? | Write safety | Version / migration |
|---|---|---|---|---|
| Félix's identity, people, temperament, secrets | **code** (`H/identity/profile.ts`, `seed-memories.ts`) | yes (static) | git | none (seeds merged into existing memory) |
| Memories | `<PAT_HOME>/persona/memories.jsonl` (+ `journal.md`, vectors) | yes | atomic (temp file + rename; whole file rewritten) | fields optional; no schema version |
| Emotions | `persona/emotions.json` | yes | atomic | `v: 1`; `repair()` fills missing fields |
| Relationships | `persona/relationships.json` | yes | atomic | none |
| LIFE state, mind, core, self, predictions, NPCs, timeline, decisions, cycles | `persona/life.db` (SQLite WAL) | yes | SQLite transactions per statement | `v: 1` on core, self, predict, npcs; none on `state` or `mind` |
| Threads, outbox | `persona/threads/`, `outbox.json` | yes | atomic | none |
| Nexus data | `persona/nexus/` | Nexus only | Nexus's own | Nexus's own |
| Prepared prompts | `<PAT_HOME>/cache/slots/` | derived (rebuildable) | llama.cpp | — |
| Unread counts | relay `PATOS_DATA/pat/felix.json` (Railway) | transport only | atomic-ish | none |
| Sign-in | Firebase | remote (authentication only) | — | — |
| Experiment results | **repo** `docs/research/results/` | research record | git | `history.jsonl` per commit |
| Relay key | `<PAT_HOME>/config.json` | — | file mode 600 | **plaintext** (plan §4.4 asks for the Keychain) |

**What the plan requires that's missing (W03, §4.3–4.4):**
- **No `FELIX_HOME`.** His data is under `<PAT_HOME>/persona`, his identity is in the code, and results are in the repo.
- **No snapshots or backups.**
- **No schema versions** on most records, and no migration framework.
- **No integrity check.**
- **No log rotation.**
- **The secret is not in the Keychain.**

**What already meets the plan:**
- atomic JSON writes;
- SQLite WAL;
- idempotent outreach and relay notifications (ids decided before sending);
- privileged sessions isolated and disposable.

---

## 4. Component inventory

Full details are in FELIX-PERSONA.md §2 and §5. Labels: **Implemented** · **Partial** · **Experimental** · **Missing**.

| Area | Status | Notes for the plan |
|---|---|---|
| Message pipeline (`H/index.ts`), quickHi, notes, one rewrite | Implemented | keep; it is where C05–C09 attach |
| Nexus v2 (router, specialists, quality gates) | Implemented | keep; the World Persona should *not* go through Nexus (it's a chat engine) |
| Inference (6 pinned slots, slot save/restore, priority queue, `lifeYield`) | Implemented | reuse for the World Persona: one slot, one budget |
| Emotion engine | Implemented | reuse as is; characters need lighter versions (W01) |
| Memory store, recall, provenance, supersession | Implemented (provenance partial on old records) | the basis for C07, C08 and the experience history |
| LIFE scenes and world (`life/world.ts`, `engine.ts`) | Implemented, **shallow world** | the world in the plan replaces `PLACES` and `travelMinutes` with entities and routes |
| Mind (habits, homework, training, secrets) | Implemented | already contains part of C04 (tasks, promises), C14 (body signals) and C09 (secrets) |
| Cognitive core and processors | Experimental | the basis for C13 and C15 |
| Self-model, predictions, autonomy | Experimental | the basis for C10, C12, C16 and C11 |
| NPCs (`life/npcs.ts`) | Experimental, **rule-based** | the seed of W01's characters (state, decisions), with no memory or knowledge of their own |
| Typing anticipation | Experimental | C01, partly done |
| Outreach | Implemented (never fired in production yet) | C02's "unsolicited update" |
| LIFE app, Félix Research app | Implemented | W10 grows from these two |
| Research harness (A–S, B, G, H, I) | Implemented | W11 and §8 build on it |
| World Persona, world entities, map, economy, simulated computer, health, skills, language eval, localization of world text | **Missing** | |

---

## 5. Mapping the accepted proposals to the current code

**Reuse** names what already exists; **Gap** names what has to be built.

### Cognitive items (C01–C16)

| ID | Current state | Reuse | Gap |
|---|---|---|---|
| C01 Typing awareness | **Experimental** | `Life.typing`, `/api/pat/felix/typing`, Experiment B | stop events and durations, start/stop patterns; Félix Talk doesn't send events; effects outside the conversation (LIFE decisions) |
| C02 Autonomous social decisions | **Partial** | plans from chat steer LIFE (`Life.plans`), Jay decides, outreach | Félix doesn't *evaluate* suggestions (accept / postpone / change his mind); no intention objects; no consequence tracking |
| C03 Relationship development | **Partial** | `RelationshipStore` (users), NPC closeness | changes caused by events rather than formulas; NPC closeness currently decays with time, which the plan forbids without a cause |
| C04 Commitments | **Partial** | Mind tasks, plan memories, outreach promises, the "promise kept" check (G) | one commitment model (source, people, deadline, status, consequences); breaking or abandoning commitments |
| C05 Conversation understanding | **Partial** | Nexus router, meaning hints, recall, `peopleIn` | reference resolution across messages, sarcasm, topic tracking; **no evaluation suite** |
| C06 Social interpretation | **Experimental** | interpretation processor, readings with confidence, NPC inference log | readings about *people's emotions*; per-person communication patterns; learning from later evidence |
| C07 Knowledge and uncertainty | **Partial** | `provenance`, `confidence`, supersession, inferred readings, predictions | contradiction evaluation (today the newest wins); provenance on old records; uncertainty in replies |
| C08 Learning from corrections | **Partial** | reflection's "contradiction → correct yourself", `supersede` | source reliability, tracing dependent beliefs, correction history |
| C09 Adaptive communication | **Partial** | frame (length, humour), swear ceiling, familiarity, secrets by trust | learned per-person preferences |
| C10 Autobiographical self | **Experimental** | SelfModel (5 beliefs), day gists, revelation reinterpretation | a narrative linking memories; past-vs-present comparison; more beliefs |
| C11 Curiosity, own questions | **Missing** (fixed list) | `autonomy.unresolved` | questions as objects that are generated, prioritised and resolved |
| C12 Counterfactuals | **Missing** | predictor (expectations only) | imagined alternatives as their own provenance (`hypothetical`); the LLM in idle moments, with an ablation |
| C13 Workspace and competition | **Experimental** | core, modes, ablations (C, D, H, I) | parts with no measured effect (attention, planning, self); conflict resolution |
| C14 Embodiment | **Partial** | needs, body percepts, sleep average, wake-up, body limits | comfort, stress, exertion as variables; beliefs about his body; ties to W07 |
| C15 Self-monitoring | **Experimental** | monitor (changed mind, distraction), Experiment M | overconfidence, unproductive loops, decide-to-delay |
| C16 Learning from experience | **Experimental** | predictor learning, learned preferences | learned strategies (not just values), versioning and reversibility of what's learned |

### World and LIFE items (W01–W11)

| ID | Current state | Reuse | Gap |
|---|---|---|---|
| W01 World Persona | **Missing** | inference slots and priority, the "world validates" pattern of `decide()`, NPC decisions | the whole persona: prompt, contracts, validation, perspectives, budget |
| W02 Autonomous world events | **Partial** (seeded incidents, NPC days) | `INCIDENTS`, `npcs.day`, events table | events with causes and consequences, independent of Félix; quiet days by design |
| W03 Data root | **Partial** | `<PAT_HOME>/persona`, atomic writes, SQLite | `FELIX_HOME` layout, versions, migrations, backups, integrity, Keychain |
| W04 Living world | **Missing** (10 places, 6 travel times, weather from Open-Meteo) | `PLACES`, real Montréal weather | entities, map, buildings, businesses, economy, seasons, development |
| W05 Perception and movement | **Partial** | perception gate, messages gated by activity, travel with variability | perception from location and visibility; routes; walking vs driving |
| W06 Simulated computer | **Missing** (only a `laptop` object) | — | isolated virtual filesystem and apps |
| W07 Health and illness | **Missing** | needs, fatigue, sleep | symptoms, episodes, recovery |
| W08 Skills and attributes | **Missing** (`DOMAINS` competence is static) | `competenceFor` | skills that grow with practice; physical attributes |
| W09 Language EN/FR | **Partial** | dictionaries, Québec lexicon, tells, language checks | eval suite; World Persona language; LIFE localization (today, world text shows in English even in French) |
| W10 LIFE interface | **Partial** | LIFE app, Félix Research | map, people, world vs experience timelines, health, skills, computer |
| W11 World quality and evaluation | **Partial** | experiment harness, history, ablations | world-specific checks (stability, chronology, knowledge-boundary violations) |

---

## 6. Where the plan conflicts with the current architecture

Each of these needs your decision. My recommendation is given for each one.

1. **Memories written directly by LIFE.** `Life.execute` and `incident` call `remember()` for things Félix lived. That
   satisfies "he experienced it", but it bypasses perception. Once the World Persona exists, it would also bypass the
   rule "the World Persona must not write his memories".

   **Recommend:** a perception and experience boundary (Phase 4 below) before the World Persona. Every memory LIFE
   creates must come from an experience record.

2. **NPC closeness decays with time** (`npcs.day`: −0.01/day after 4 days), but plan C03 says no change without a cause.

   **Recommend:** remove the decay when C03 lands (Phase 5).

3. **A World Persona on a memory-constrained machine.** A second loaded model is impossible (6 GB used, memory under
   pressure).

   **Recommend:** the World Persona shares the loaded model through a **seventh slot** (or reuses slot 3). A budget of
   N calls per hour, never while a person is waiting, and cancellable by user jobs, like LIFE today. Measure KV-pool
   pressure before adding a slot.

4. **`FELIX_HOME` vs `PAT_HOME`.** The plan wants one root for all AI data. Pat the assistant shares the models and the
   service.

   **Recommend:**
   - `FELIX_HOME` = `<PAT_HOME>/felix/`, migrated from `persona/` with a reversible migration.
   - Models stay shared in `<PAT_HOME>/models` (not duplicated), and Pat's data stays outside `FELIX_HOME`.
   - Also check whether the second 5.2 GB model file (the Ministral base) is still needed. It's likely only for
     training.

5. **Canonical English world vs Félix's French.** World records are already English. LIFE shows them untranslated in
   French. Mind and core contents carry `textFr` written by hand.

   **Recommend:** keep English canonical, and add a translation cache for LIFE presentation in Phase 7. Don't translate
   with the model on every view: translate once and cache, and only text that's shown.

6. **Characters' minds.** The plan wants each character with memories, knowledge and decisions, reasoned by the World
   Persona. Today they're rule-based.

   **Recommend:** a hybrid. Deterministic state and routine decisions stay rules (cheap, testable). The World Persona
   handles only non-routine social judgments, within the budget. A small cast first: Jay, Noémie, Amira, family.

7. **"Run projects" on the simulated computer.** The plan forbids executing on the real Mac.

   **Recommend:** a virtual filesystem in SQLite with deterministic, simulated results (no real interpreter) in the
   first version. Real sandboxed execution only after a separate security review and your explicit approval.

8. **Continuous simulation vs catch-up.** The plan assumes the Mac never sleeps. LIFE already runs continuously and
   catches missed scenes up by the rules after a restart (gaps over ~2 days are skipped).

   **Recommend:** keep catch-up as crash recovery, add health checks, and record any skipped stretch explicitly.

9. **Process.**
   - The plan's step-by-step approval mode (§10.3) replaces the "push when done" habit for plan work. I'll still push
     each completed and approved step.
   - Each step that ships to devices bumps `beta` and `shown`, with compact notes.
   - Docs-only steps don't bump the beta.

---

## 7. Proposed roadmap

### Order and reasons

Phase numbers here are **mine**; the plan's phase for each is in brackets.

| # | Phase | Plan phase | Why here |
|---|---|---|---|
| 1 | Data foundations, provenance, observability | 1 | everything else stores more data; backups and versions first |
| 2 | Language and conversation reliability | 2 | the weakest link today, and every later persona talks |
| 3 | World substrate (time, entities, map, routes, weather, economy base) | 3 | the world must exist before anything reasons about it |
| 4 | **Perception and experience boundary** | 7 | **moved earlier**: it must exist before the World Persona can propose events |
| 5 | Characters, relationships, commitments | 4 | needs entities (3) and the boundary (4) |
| 6 | World Persona and autonomous events | 5 + 6 | needs everything above; together, because events are its main job |
| 7 | LIFE as the world interface (+ localization) | 8 | progressive views ship with each phase; this phase is the full redesign |
| 8 | Body, health, skills | 9 | needs world and characters; extends C14 |
| 9 | Simulated computer | 10 | isolated, large, least coupled |
| 10 | Deeper cognition (C01–C16 gaps) | 11 | several items start earlier (see the dependency list); this phase finishes them |
| 11 | Long-duration evaluation and research | 12 | after the system is complete enough to run for weeks |

### Dependency graph

```
1 Data ──┬──▶ 2 Language ───────────────────────────────┐
         ├──▶ 3 World substrate ──▶ 4 Perception ──┬──▶ 5 Characters ──▶ 6 World Persona + events ──┐
         │                                          └──▶ 8 Body/health/skills                      │
         │                                                                                          ├──▶ 11 Evaluation
         ├──▶ 7 LIFE (views ship with 3, 4, 5, 6, 8, 9; full redesign after 6) ──────────────────────┤
         └──▶ 9 Simulated computer (needs 1, 3, 4)                                                  │
 10 Cognition: C07/C08 with 2 · C02/C03/C04 with 5 · C14 with 8 · C11/C12/C15/C16 after 6 ─────────┘
```

### Numbered substeps

Each substep is meant to be reviewable on its own, with tests. Sizes are estimates: S ≈ under a day, M ≈ 1–3 days,
L ≈ larger.

**1. Data foundations, provenance, observability**
- 1.1 **(S)** Inventory every persistent record with its owner, schema and size (from §3), and document it in
  `docs/FELIX-DATA.md`.
- 1.2 **(M)** Schema versions on every record (`state`, `mind`, relationships, memories) and a migration runner (ordered,
  idempotent, logged).
- 1.3 **(M)** `FELIX_HOME` = `<PAT_HOME>/felix/`, migrated from `persona/` (copy, verify, switch, keep the old copy
  until confirmed). Rollback tested.
- 1.4 **(M)** Snapshots and backups: a daily consistent snapshot (SQLite backup API plus file copies), retention, and a
  restore command. Restore tested.
- 1.5 **(S)** An integrity check at start-up (JSON parse, SQLite `integrity_check`, broken memory links) with a report in
  Félix Research.
- 1.6 **(S)** The relay key moved to the macOS Keychain (`security` CLI, no admin rights needed), with a fallback
  message if access is denied.
- 1.7 **(S)** Log rotation and structured event logs for state transitions.
- 1.8 **(M)** Unified provenance and knowledge contracts:
  - one enum for memories, contents and future world records, including the plan's `hypothetical` and `report`
    distinctions;
  - provenance derived for old memories;
  - documented in FELIX-PERSONA.md.
- 1.9 **(S)** Stable id scheme for people, places, events and objects, used by everything after.

**2. Language and conversation reliability** (C05, C09, W09, and the start of C07)
- 2.1 **(M)** A reproducible EN/FR evaluation suite:
  - 150–300 held-out multi-turn cases: references, sarcasm, direct questions, his facts, privacy, language staying put,
    swearing, stage directions;
  - automatic checks where possible, plus a rubric for the rest.
- 2.2 **(S)** Baseline measurement, separating the base model, prompt and notes, and post-processing (one change at a
  time).
- 2.3 **(M)** Context preparation: fewer, stronger notes; a note budget; priority by relevance (today up to ~15 notes
  can be sent).
- 2.4 **(M)** Reference and topic tracking across messages (C05): who "she" or "it" is, topic continuation vs change.
- 2.5 **(M)** Fact-consistency check before sending: names, places and facts about people in his life checked against
  the profile and memory. A violation triggers the one rewrite.
- 2.6 **(L, optional, needs approval)** A LoRA on his voice with the existing `Training/` pipeline, judged on the held-out
  suite.
- 2.7 **(S)** Language policy documented: Félix–user conversation vs canonical English world vs LIFE presentation.
- 2.8 **(M)** C07 in replies: uncertainty expressed when a memory is fuzzy, inferred or contradicted.

**3. World substrate** (W04, W05 movement)
- 3.1 **(S)** World clock semantics (one authoritative time, event ordering, scene times as views of it).
- 3.2 **(M)** Entity registry in SQLite (stable ids, type, properties, history rows; nothing overwritten). A world-history
  table separate from the existing events table.
- 3.3 **(L)** A first coherent area: Verdun around his house (streets, Wellington, the dep, Chez Gaby, the park, the
  river path), the metro line to Dawson, and the shop. Authored data, not generated, then validated.
- 3.4 **(M)** Routes and movement: a graph of streets and lines, walking and metro times, no teleporting; LIFE travel
  uses it.
- 3.5 **(M)** Environment: real Montréal weather as now, plus seasons, daylight and conditions as world state that
  affects activities.
- 3.6 **(M)** Economy base: prices as world state (fuel, transit, food), changing for recorded reasons.
- 3.7 **(S)** Validation layer: every change goes through `validate()` → commit → history; an invalid change is
  rejected and logged.
- 3.8 **(M)** World tests: stability across restarts, chronology, no invalid moves, idempotent events.

**4. Perception and experience boundary** (plan Phase 7; W05 perception)
- 4.1 **(M)** Experience records separate from world history (`experiences` table: what he perceived, took part in,
  was told or inferred, with provenance and a link to the world event).
- 4.2 **(M)** A perceivability rule: location, time, visibility, hearing, activity and attention decide what he could
  perceive. It extends today's perception gate.
- 4.3 **(M)** LIFE's `remember()` calls go through experiences only. A test fails if any memory has no experience or
  source.
- 4.4 **(S)** Unnoticed events stay world history and are visible in the creator view, never in his memory.
- 4.5 **(M)** Observations from places along routes (things he passes) as percepts, gated by attention.
- 4.6 **(M)** Experiment: "accessible information only" (the plan's Phase 7 exit criterion), with a deliberate leak test.

**5. Characters, relationships, commitments** (W01 state, C02, C03, C04, C06)
- 5.1 **(M)** A character state model (profile, personality, schedule, goals, a small emotional state, knowledge,
  memories), migrated from `npcs.ts`. Jay, Noémie, Amira, then his family.
- 5.2 **(M)** Knowledge boundaries per character: what each knows, with a test that no character knows unobserved world
  facts.
- 5.3 **(M)** Event-caused relationship changes (C03), for users and characters alike; the time decay removed.
- 5.4 **(M)** One commitment model (C04): promises, plans, tasks, obligations. Created from conversations, LIFE and
  Mind; statuses; consequences of breaking one.
- 5.5 **(M)** Suggestions evaluated, not obeyed (C02): accept, decline, postpone or counter, from his state and
  commitments. Accepted ones become commitments in LIFE.
- 5.6 **(M)** Social interpretation (C06): readings about people's feelings, with confidence and later checks.
- 5.7 **(S)** Outreach tied to commitments and consequences (meaningful updates only).
- 5.8 **(M)** Tests and an experiment: consequences change later behaviour, not just dialogue.

**6. World Persona and autonomous events** (W01, W02)
- 6.1 **(M)** Measure first: KV-pool headroom and latency with a seventh slot, on the Mac. Go / no-go for a dedicated
  slot.
- 6.2 **(M)** The World Persona prompt, responsibilities and boundaries (not Félix, not a narrator). English only.
- 6.3 **(M)** Structured proposal contracts (JSON schemas) for events, outcomes and character decisions. Strict parsing.
- 6.4 **(M)** Context preparation per task, from world state and character perspectives, never Félix's private state.
- 6.5 **(M)** Validation and rejection paths through 3.7; rejected proposals are logged with reasons.
- 6.6 **(M)** Scheduling: a budget per hour, user jobs first, cancellation, back-off when the Mac is under pressure.
- 6.7 **(L)** Autonomous events with causes and consequences, including quiet days, NPC-to-NPC interactions, and
  businesses and construction as world changes.
- 6.8 **(M)** Long-run test (simulated weeks): causal continuity, no timeline corruption, knowledge boundaries hold.
- 6.9 **(S)** Ablation: world with rules only vs with the World Persona, on agreed world-quality metrics.

**7. LIFE as the world interface** (W10; small views also ship with earlier phases)
- 7.1 **(S)** Information architecture: Today, Map, World, People, Relationships, Timelines (world vs his experiences),
  Mind, Skills & health, Computer, Creator/Research.
- 7.2 **(M)** A translation cache service: canonical English, presentation in French, translate once, cache by text hash.
- 7.3 **(L)** Views implemented progressively as each backend becomes real. Nothing displayed that doesn't exist.
- 7.4 **(S)** A test that LIFE views never feed anything back into his perspective.

**8. Body, health, skills** (W07, W08, C14)
- 8.1 **(M)** Body model: comfort, stress, exertion, recovery as variables, tied to the emotion engine and the core.
- 8.2 **(M)** Illness episodes: an uncommon, varied symptom library with progression, as world and body events with
  effects on attendance, energy and mood.
- 8.3 **(M)** Skills and attributes: per-person profiles, practice-based growth with plateaus, effects on outcomes.
- 8.4 **(S)** C14 beliefs: he notices body–behaviour patterns (self-model extension).

**9. Simulated computer** (W06)
- 9.1 **(S)** Security design: a virtual filesystem in SQLite under `FELIX_HOME`, no host paths, no execution. Reviewed
  with you.
- 9.2 **(M)** Files, folders, projects, app state; a first app set: editor, notes, files, browser (a coherent simulated
  web).
- 9.3 **(M)** Deterministic results for his work (Biscuit Bot, the web dev project), tied to skills, commitments and
  time.
- 9.4 **(S)** Isolation tests (no path traversal, no host access).

**10. Deeper cognition** (remaining C items)
- 10.1 **(M)** C10: an autobiographical narrative from gists and the self-model; past-vs-present comparisons.
- 10.2 **(M)** C11: questions as objects that are generated, prioritised, investigated and resolved, replacing the fixed
  `unresolved()` list.
- 10.3 **(M)** C12: counterfactuals with the LLM in idle moments, provenance `hypothetical`, with an ablation.
- 10.4 **(M)** C15: overconfidence and loop detection, decide-to-delay; tested against the monitor's current version.
- 10.5 **(M)** C16: learned strategies, versioned and reversible, with overfitting checks.
- 10.6 **(S)** C01 completion: stop events and patterns; Félix Talk sends events; effects on LIFE decisions.
- 10.7 **(M)** C13 revision: fix or remove the processors H found ineffective; re-run H.

**11. Long-duration evaluation** (W11, §8)
- 11.1 **(M)** Multi-week runs with world and cognition together; the consistency suite from 3.8, 4.6, 5.8 and 6.8.
- 11.2 **(M)** Baselines and ablations across the new parts; the theory-indicator matrix updated (Phase 7 table in
  `docs/research/PHASE-7-EVALUATION.md`).
- 11.3 **(S)** An honest report: positives, negatives, limits.

### Proposed first batch for approval
**Steps 1.1 to 1.5:** inventory, schema versions and migrations, `FELIX_HOME` migration, backups, integrity check. They
change no behaviour, protect everything after, and are testable (migration, rollback and restore tests).

---

## 8. Decisions I need from you

| # | Question | My recommendation |
|---|---|---|
| D1 | Approve the order above, in particular **perception (4) before the World Persona (6)**? | yes |
| D2 | `FELIX_HOME` = `<PAT_HOME>/felix/` with Pat's data and the models outside it? | yes |
| D3 | May I check whether the second 5.2 GB model file (Ministral base) is still needed, and propose deleting it? (Nothing is deleted without your OK.) | yes, check only |
| D4 | World Persona on the shared model, with a budget (e.g. ≤ 20 calls/hour, never while someone waits), decided after the 6.1 measurement? | yes |
| D5 | The LoRA voice training (2.6): in scope, or prompts and checks only? | in scope, after the eval suite exists |
| D6 | Simulated computer: deterministic simulated results only, no real execution? | yes |
| D7 | Process: one step at a time by default, batches when you say so; push after each approved step; beta bump only for steps that ship to devices? | yes |
| D8 | First batch: steps 1.1–1.5? | yes |

I'll wait for your approval (or changes) before starting anything.

---

## 9. After approval: memory investigation and the foundation batch (Nov 24, 2026)

### The memory pressure was a misreading
- **Measured physical footprints** (`vmmap`, `top`): the model server 1.5 GB (compressed part: 96 MB), Claude Code
  300 MB, the Pat Intelligence service 50 MB.
- **Why the model looked like 6 GB:** its 5.2 GB file is memory-mapped, and those pages are file-backed and reclaimable.
- **The ~4.5 GB in the compressor** is spread across idle processes: Bitdefender 428 MB, WindowServer 339 MB, the VS
  Code helpers ~1.2 GB in total, Finder 175 MB, and many around 100 MB. That's how macOS keeps idle memory, not pressure.
- **System-wide memory free:** 76–77% (green).
- **Cleaned up:**
  - an old PatOS dev server left running by an earlier Claude session since Nov 17 (port 61123), stopped;
  - Messages, Photos, Shortcuts and the Roblox menu bar app, quit.
- **Left running:** VS Code, Terminal, Finder, Bitdefender (security), Cloudflare WARP (networking), Antigravity
  (your tool).

### D3: the second model file is needed, so it's kept
`pat-intelligence-v1.gguf` is that same file with only its name and description metadata changed
(`model/create-model.sh`). The base file isn't used at runtime, but `install.sh` re-downloads it (5.2 GB) whenever it's
missing, and `create-model.sh` needs it to rebuild `pat-intelligence-v1`. Not deleted. Changing that would need your
approval.

### Foundation batch (steps 1.1–1.5, plus the security and resource fixes): done
See [FELIX-DATA.md](FELIX-DATA.md).
- **1.1** Inventory: FELIX-DATA.md.
- **1.2** Schema versions and the migration runner (`storage/schema.ts`). Migrations 001 (provenance) and 002 (state
  versions) ran on the Mac: 70 memories and 2 records changed.
- **1.3** FELIX_HOME = `<PAT_HOME>/felix/`: 20 files (9.9 MB) moved, verified and switched. The old folder is kept as
  `persona.before-felix-home/`, and rollback is tested.
- **1.4** Snapshots: a pre-migration snapshot and the first daily snapshot were taken on the Mac (~9.5 MB each).
  Restore is tested.
- **1.5** Integrity check: "healthy" on the Mac; shown in `/status` and Félix Research.
- **Security:** the relay key is in the Keychain and gone from `config.json`. The PatOS server reports the Mac online
  with it. `install.sh` reuses the Keychain key.
- **Resources:** the log was rotated (9.4 MB → .1), checked hourly.
- **Nothing AI-related lives only in memory any more:** stories told, Noémie today, corrections, and pending reflections
  now persist in `conversation-state.json`. Nexus already persisted its own state.
