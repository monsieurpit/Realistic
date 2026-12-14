# Félix's computer: security design and what it does (plan batch 9)

Written for: Patrick. This is the 9.1 design to review: it decides how a simulated computer can exist without ever
touching yours. The code is in `pat-intelligence/personas/human/computer/index.ts`.

## Security design (9.1)

- **One SQLite database is the whole computer:** `FELIX_HOME/computer.db` (a `files` table: path, content, size, time).
  Nothing else on disk.
- **Virtual paths only:**
  - every path must be under `/home/felix/`, normalised, at most 200 characters;
  - no `..`, no `.`, no `//`, no backslashes, no control characters, only ordinary characters.

  Anything else is refused, never resolved against the real disk (`/etc/passwd`, `/Users/…`, `C:\`).
- **No execution:** code files are text. "Running the tests" is a number computed from his progress and skill, never
  code being run.
- **No risky imports:** the module imports nothing that could reach your filesystem or run programs (no `fs`, no
  `child_process`, no `eval`, no dynamic `import` or `require`, no `process.env`). A test scans the source.
- **Limits:** 2,000 files, 200 KB a file.

**To review:**
1. Is a database row per file (rather than real folders) acceptable?
2. Should the simulated web's sites be limited further?

## What it does (9.2, 9.3)

- **His projects:**

| Project | Plan |
|---|---|
| Biscuit Bot (his Discord bot) | A `!biscuit` command, `!weather`, a command loader, `!habs`, tests |
| The gym booking app (his web dev final project with Priya and Olivier) | Schema, booking API, calendar page, login, admin view, tests and demo |

- **A work session** moves a project by an amount set by his programming skill and his focus (self-control). It writes
  the project's next files from its plan, logs a commit, and updates the test results (how many pass depends on how
  careful he is).
- **His notes:** a to-do file.
- **The simulated web,** made from public world facts only:
  - the STM's line status (from public disruption events);
  - Dawson's portal (his assignments);
  - r/montreal (public events going on);
  - a parts store (the world's RAM price);
  - the weather.
- **Reading a page is an experience of being told** (provenance reported). It can answer one of his questions ("what's
  going on at Gaby's?"). Private events never appear.

## Tests (9.4)

`test/unit/felix-computer.test.js`:
- traversal and host paths refused;
- limits;
- nothing but its database on disk;
- the source scan;
- deterministic sessions that follow skill;
- the web showing public facts only.
