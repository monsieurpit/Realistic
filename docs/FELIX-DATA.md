# Félix: data inventory (FELIX_HOME)

Written for: Patrick, and anyone changing how Félix stores anything. This is step 1.1 of [FELIX-PLAN.md](FELIX-PLAN.md),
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
| `conversation-state.json` | JSON | **new**: stories already told to each person, Noémie today, pending corrections, pending reflections | `storage/state.ts` | 1 |
| `sessions/` | JSON per conversation | privileged (PatOS account) sandboxes, thrown away with the conversation | `memory/store.ts` | 1 |
| `life.db` (+ `-wal`, `-shm`) | SQLite | `state` rows: `state` (LIFE), `mind`, `core`, `self`, `predict`, `npcs` (each with `v: 1`); tables `events`, `actions`, `objects`, `cycles` | `life/db.ts` and the engines | 1 each |
| `nexus/` | various | Nexus AI's own data for him (router cache, recent replies, stances, archive) | Nexus | Nexus's own |
| `backups/` | folders | snapshots (below) | `storage/backup.ts` | — |

Size on Nov 24, 2026: about 10 MB (`nexus/` 8.5 MB of it).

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
```

`restore` and `rollback` refuse while the service runs.
- **Rollback:** sets FELIX_HOME aside (never deletes it) and brings `persona/` back. A `felix-home.disabled` marker
  keeps the next start from migrating again.

## Changing a store later

1. Bump its version in `SCHEMAS` (`storage/schema.ts`).
2. Add a migration (idempotent, with a test).
3. Update this file.

A store whose version doesn't match the code shows up as an integrity problem.
