# Félix: data inventory (FELIX_HOME)

Written for: Patrick, and anyone changing how Félix stores anything. This is step 1.1 of the former Félix plan (replaced by [FELIX-ROADMAP.md](FELIX-ROADMAP.md)),
with the decisions of [FELIX-PHASE-0.md](FELIX-PHASE-0.md). State as of November 24, 2026.

## Where everything lives

| Location | What | Owner | Authoritative? |
|---|---|---|---|
| `<PAT_HOME>/felix/` (**FELIX_HOME**) | everything Félix has lived and is: below | Félix (Pat Intelligence's human persona) | **yes**: the one source of truth for his state |
| `<PAT_HOME>/models/` | the LLM (`pat-intelligence-v1.gguf`), its source (`Ministral-3-8B-Instruct-2512-Q4_K_M.gguf`, needed by `install.sh` and `model/create-model.sh`), bge-m3 | shared by Pat and Félix | yes |
| `<PAT_HOME>/cache/` | prepared prompts (`slots/`), the Nexus bundle | derived | no: rebuildable, never backed up |
| `<PAT_HOME>/logs/` | service log, rotated past 5 MB (3 old copies) | service | no |
| `<PAT_HOME>/config.json` | relay address, options. **No secrets** since Nov 24, 2026 | service | yes (settings) |
| macOS login Keychain, service "Pat Intelligence", account "relay-key" | the relay key | service | yes (secret) |
| `<PAT_HOME>/persona.before-felix-home/` | the folder as it was before the move (Nov 24, 2026), untouched | — | **no**: a kept copy, safe to delete once you're satisfied |
| repo `pat-intelligence/personas/human/identity/` | his biography, people, temperament, secrets, seed memories | code | yes (static identity) |
| repo `docs/research/results/` | experiment results and history | research record | yes (results) |
| Railway `PATOS_DATA/pat/felix.json` | unread counts and last message per account | relay | transport only (never his state) |
| Firebase | sign-in | Google | authentication only |

Pat the assistant keeps nothing in FELIX_HOME.

## Inside FELIX_HOME

| File | Format | Contents | Written by | Schema |
|---|---|---|---|---|
| `manifest.json` | JSON | layout version, schema versions, migrations applied, where it was migrated from, last backup | `storage/home.ts`, `schema.ts`, `backup.ts` | layout 1 |
| `memories.jsonl` | JSONL | his memories (see FELIX-PERSONA.md §4 for the fields); every memory has `provenance` since migration 001 | `memory/store.ts` | 1 |
| `journal.md` | text | readable diary of new memories | `memory/store.ts` | — |
| `memory-vectors.json` | JSON | bge-m3 vectors of memories (derived, rebuildable) | `memory/vectors.ts` | — |
| `emotions.json` | JSON | emotions, momentum, mood, scars, causes, recent appraisals, `spreadAt` | `emotion/state.ts` | 1 |
| `relationships.json` | JSON | the people he talks with (by keyed id): familiarity, affection, trust, tension | `emotion/state.ts` | 1 |
| `threads/` | JSON per account | the shared Talk / Messages conversation | `threads.ts` | 1 |
| `outbox.json` | JSON | messages he texted first, until the relay confirms them | `outreach.ts` | 1 |
| `world.json` | JSON | match results he has already felt | `index.ts` | 1 |
| `permanent.json` | JSON | the ledger of permanent memories, and every authorized removal (below) | `memory/store.ts`, migrations | 1 |
| `conversation-state.json` | JSON | **new**: stories already told to each person, Noémie today, pending corrections, pending reflections | `storage/state.ts` | 1 |
| `sessions/` | JSON per conversation | privileged (PatOS account) sandboxes, thrown away with the conversation | `memory/store.ts` | 1 |
| `life.db` (+ `-wal`, `-shm`) | SQLite | `state` rows: `state` (LIFE), `mind`, `core`, `self`, `predict`, `npcs` (each with `v: 1`); tables `events`, `actions`, `objects`, `cycles`, **`transitions`** (the state-change log, below), **`experiences`** (what he experienced, plan 4.1: [FELIX-PERCEPTION.md](FELIX-PERCEPTION.md)), **`dreams`** and **`dream_recall`** (every dream and his recall of it over time: [FELIX-DREAMS.md](FELIX-DREAMS.md)); state rows `characters`, `commitments`, `readings` ([FELIX-SOCIAL.md](FELIX-SOCIAL.md)) and `dreaming` | `life/db.ts` and the engines | 1 each |
| `world.db` (+ `-wal`, `-shm`) | SQLite | **the world** (Phase 3): `entities` (places, streets, stations, lines, features, prices, conditions, Félix's position), `history` (every change in order, never overwritten), `rejections` (refused changes and why). See [FELIX-WORLD.md](FELIX-WORLD.md) | `world/store.ts` through `world/index.ts` | 1 each |
| `nexus/` | various | Nexus AI's own data for him (router cache, recent replies, stances, archive) | Nexus | Nexus's own |
| `backups/` | folders | snapshots (below) | `storage/backup.ts` | — |

Size on Nov 24, 2026: about 10 MB (`nexus/` 8.5 MB of it).

## Ids, provenance, state changes (steps 1.7–1.9)

### Stable ids (`storage/ids.ts`)
- **Form:** `<kind>:<key>`, e.g. `person:jay`, `place:jay`, `activity:noemie_show`, `goal:noemie_show`, `user:<who>`,
  `memory:<id>`, `belief:training`, `task:<id>`, `event:…`, `snapshot:…`.
- **Why the kind is part of the id:** bare keys already collide (`jay` is a person and a place).
- **Rules:** ids never change and are never reused. `registry()` lists every id that exists, and a test checks they're
  valid and unique.
- **Existing fields:** they keep bare keys where the field already says the kind (`Memory.people`, `LifeState.place`).
  Everything new from the world phase on uses typed ids.

### The knowledge contract (`storage/knowledge.ts`)
Every piece of information has one provenance:

| Provenance | Lived? | Max confidence | May be a memory? |
|---|---|---|---|
| observed | yes | 1 | yes |
| interoceptive | yes | 0.95 | yes |
| reported | no | 0.9 | yes |
| inferred | no | 0.85 | yes (his reading, not a fact) |
| generated (written by the model) | no | 0.9 | yes |
| seed | yes | 1 | yes |
| dream | yes | 1 | only as a dream memory |
| recalled | — | — | no (a memory coming back keeps its own) |
| **predicted** | no | 0.8 | **never** |
| **hypothetical** (imagined) | no | 0.5 | **never** |
| **world** (the world's own record) | no | 1 | **never** |

How it's enforced:
- `MemoryStore.add` fills in a missing provenance from the source, caps confidence, and refuses what may never be a
  memory (logged, and recorded in the state-change log).
- A refused correction never marks the old memory superseded.
- Migration 003 capped the 3 memories on the Mac that were over their limit.
- The integrity check reports any violation on disk.

### The state-change log (`storage/transitions.ts`, `life.db › transitions`)
- **One row per meaningful change:** subsystem, entity (typed id), change, from, to, cause, ref.
- **Logged:**
  - LIFE activity changes and moves;
  - memories added, superseded or refused;
  - relationship changes (only real ones);
  - self-model insights;
  - prediction updates;
  - homework (assigned, forgotten, remembered, done, handed in);
  - workouts and skips;
  - NPC decisions and closeness;
  - storage (FELIX_HOME events, migrations, snapshots, restores).
- **Not logged:** emotions (they change on every message; their causes are in `emotions.json`).
- **Only the real service records.** Tests and experiments never write into his database.
- **Kept** 180 days. Shown in Félix Research › Cognition › State changes and at `GET /research`.
- **Known gap:** a brand-new mind's very first assignments happen before the log opens. That only affects a fresh
  install's first day.

## Permanent autobiographical memories (`storage/permanence.ts`)

Most memories are ordinary and fade the way a person's do. Some are part of who he is and are kept indefinitely.

**Which memories are permanent** (deterministic rules, applied when a memory is added):

| Rule | Condition |
|---|---|
| life milestones | `life-event`, importance ≥ 0.5 |
| formative childhood | `childhood`, importance ≥ 0.5 |
| meaningful relationship moments | `relationship`, importance ≥ 0.5 |
| experiences that shaped him, defining beliefs | `emotional` / `opinion` / `revelation`, importance ≥ 0.7 |
| promises | tagged `promise`, or a plan or fact about a promise |
| very important to him | importance ≥ 0.8 |
| designated by an authorized action | `felix-home.ts pin` |

**Memories the language model wrote** from conversations (`generated`) need importance ≥ 0.8 or to be a promise, because
the model rated their kind and importance itself. Migration 005 un-marked 7 of those, recorded in the ledger. On Nov 24,
2026: **32 permanent** out of 71, all from his formative life.

**What permanent guarantees:**
- **Never faded:** daily fading, consolidation and old-memory recall all skip it, and `MemoryStore.touch` refuses to
  lower its vividness, change its status or remove its permanence.
- **Kept whole:** provenance, timestamps, confidence and context are untouched.
- **Survives everything:** restarts, migrations, snapshots and restores.
- **Corrections keep both:** the old version stays (superseded) and the new one is permanent.
- **Loss is detected:** the ledger (`permanent.json`, backed up) lets the integrity check report a permanent memory
  that disappears or is retracted without an authorized action.
- **Not in sandboxes:** privileged sandbox memories are never permanent (they're thrown away by design).

**Not untouchable.** These authorized actions need the service stopped, take a snapshot first, and are recorded in the
ledger and the state-change log:
- `felix-home.ts pin <id> [reason]`
- `unpin <id> [reason]`: back to ordinary.
- `retract <id> [reason]`: hidden from recall, kept on disk.

## Guarantees

- **Atomic writes:** JSON and JSONL files are written to a temp file and renamed. SQLite runs in WAL mode.
- **Schema versions and migrations:**
  - `storage/schema.ts` holds the store versions and the migrations, which run at start in order.
  - Each migration runs once and is idempotent.
  - Pending migrations get a snapshot first.
  - Migrations so far:
    - **001:** provenance for older memories. Facts he stated in conversations are marked `generated`, since the model
      wrote them; people's reports `reported`; LIFE events `observed`, his readings `inferred`, dreams `dream`, seeds
      `seed`.
    - **002:** schema versions on LIFE state and mind.
    - **003:** no memory held more surely than its provenance allows (3 capped on the Mac).
    - **004:** permanent memories classified (39 at first).
    - **005:** the stricter rule for model-written memories (7 back to ordinary: 32 permanent).
- **Snapshots** (`storage/backup.ts`):
  - **Taken:** daily (by the server, when idle), before migrations, before a restore, or on demand.
  - **Consistent:** `VACUUM INTO` for SQLite.
  - **Verifiable:** SHA-256 checksums of every file.
  - **Kept:** 7 daily, plus 5 of each other kind.
- **Restore:** checks checksums, takes a pre-restore snapshot, and needs the service stopped.
- **Integrity check** (`storage/integrity.ts`):
  - **When:** at start and after each daily snapshot.
  - **Checks:** schema versions, JSON readability, memory links and supersession, SQLite `quick_check`, snapshot
    freshness.
  - **Shown in:** `GET /status` (local) and Félix Research › Performance.
  - **Reports only:** it never repairs.
- **Secrets:** the relay key is in the Keychain. `install.sh` reuses it and never makes a second one.
- **Bounded growth:**
  - logs are rotated;
  - snapshots are pruned;
  - `cycles` are kept 30 days;
  - conversation state is bounded.
  - **Not yet bounded:** `events` (about 100 rows/day; to decide when the world grows) and memories (by design).

## Commands

```
node pat-intelligence/scripts/felix-home.ts status | check | backup [reason] | snapshots | restore <id> | rollback
                                            permanent | pin <id> [reason] | unpin <id> [reason] | retract <id> [reason]
```

`restore` and `rollback` refuse while the service runs.
- **Rollback:** sets FELIX_HOME aside (never deletes it) and brings `persona/` back. A `felix-home.disabled` marker
  keeps the next start from migrating again.

## Changing a store later

1. Bump its version in `SCHEMAS` (`storage/schema.ts`).
2. Add a migration (idempotent, with a test).
3. Update this file.

A store whose version doesn't match the code shows up as an integrity problem.
