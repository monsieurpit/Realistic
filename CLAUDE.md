# CLAUDE.md — working on PatOS (this repository)

PatOS is a web operating system (vanilla JS, `index.html` + `js/` + `css/`), served by `server.js` on Railway, with a Mac
side (Pat Intelligence, PatOS Data) that runs on Patrick's Mac. Reply to Patrick in **English**; PatOS itself ships in
English and Québec French.

## Everyday rules
- **Branch:** work on the current `claude/...` branch. Never force-push. Pushing deploys PatOS on Railway.
- **When a task is done and its tests pass: commit and push without asking.** End commit messages with the
  `Co-Authored-By` line the session gives you. Still ask before other outward actions (restarting the live Pat server,
  deleting things, changing Firebase rules).
- **Never commit:** `.claude/`, `.env`, `firebase-admin.json`, Firestore backups, training datasets or weights.
- **No admin rights on the Mac:** install tools to `~/.local` (Node is `~/.local/node/bin/node`). No sudo, no brew.
- **The Mac gets hot:** don't chain browser tests, screenshots or builds. Run only the test files that matter, pause between
  heavy runs, kill any headless Chrome you started. If Patrick says the fans are loud, stop and wait.
- **Look, don't guess:** read the code before claiming how something works; screenshot UI before saying it is done.

## Beta or not?
A beta is needed **only when the web app changes** (anything a device downloads: `index.html`, `js/`, `css/`, `assets/`).
- **No beta, no `updates.json` entry:** changes only in `pat-intelligence/`, `macdb/`, server files, scripts, tests, docs.
  Commit, push, and restart the Mac service if needed (see below).
- **Any web change after a beta is live ships as the NEXT beta**, even a one-line fix: devices only update when `beta` goes up.
  Never re-edit a beta that people already have.

### Making a beta (`updates.json`)
- A version's betas are **one entry** (for example 5.4.0, "PatOS 5.4: …"). The title is chosen once, at beta 1, and never
  changes.
- Each new beta: raise **both** `"beta"` and `"shown"` on that same entry (`shown` is the number people see), and **add** the
  new changes to its `notes` (`en` and `fr`). Merge with an existing note when it's the same topic.
- Notes describe the end state compared with the last finished version. No "fixed X" for something that is new in this
  version. Write the French notes in natural Québec French.
- Then `node build.js` (writes `js/version.js`). It refuses to build a beta if the newest finished version isn't frozen in
  `releases/`.

### Making a stable release (beta → finished version)
Full details: `docs/UPDATES.md`. For version X.Y.Z:
1. In `updates.json`, remove the `"beta"` number from the X.Y.Z entry and finish its notes. `installNow: true` starts the
   10-second update countdown on devices; `stableOnly: true` keeps beta devices out of that forced update.
2. `node build.js` (now `PatOS.build` says `stable`).
3. `node scripts/freeze-release.js X.Y.Z` → `releases/X.Y.Z/`. Do it **before** starting the next beta (the next beta changes
   the live files). A frozen release never changes.
4. Commit `releases/X.Y.Z/` with everything else, push.
5. To start the next version, add a new entry with `"beta": 1, "shown": 1` and a new title.

## Before shipping UI
- **One design system** (`css/design.css`, `PatOS.ui`, `docs/DESIGN-SYSTEM.md`): 4 px grid, 3 corner radii, at most 4 text
  sizes, the system accent, the shared controls. Icons come from `PatOS.sym`.
- **Must not look vibe-coded:** no gradients, glows or neon, no emoji as UI icons, no walls of identical cards, no filler text,
  no animation on everything.
- **Screenshot every new control in French at about 130 % zoom** as well as in English. Patrick runs PatOS in French with big
  text, and things that fit in English overflow.

## Tests
- `npm run test:unit` (fast), or one file: `node --test test/unit/<file>.test.js`.
- `npm run test:browser` is heavy (headless Chrome): run only the files you touched.
- Pat Intelligence: `node --test test/unit/pat-*.test.js`, and `npm run typecheck`.

## The Mac side
`PAT_HOME` = `~/Documents/Projects/PatIntelligence.nosync` (outside the repo, never in iCloud).
- **PatOS Data** (`macdb/agent.js`, started by `run-data.sh`): all user data lives in iCloud "PatOS Data"; Firebase keeps only
  Auth and the Messages fallback. Committed `macdb/` changes are picked up by the agent itself in 1–2 min. Check
  `PAT_HOME/logs/patos-data.log` for "new code in macdb/: restarting on it"; if it didn't happen, `kill -TERM` the agent.js
  pid (that's allowed without asking). Ship server changes with or before the client release that needs them.
  Never re-import a Firestore backup over PatOS Data. Change Firebase rules only when Patrick explicitly asks.
- **Pat Intelligence** (`pat-intelligence/`, served by `server.ts` on port 11435 through `run.sh`): the assistant "Pat",
  on llama.cpp with `pat-intelligence-v1.gguf` (stock Ministral 3 8B Instruct, Q4_K_M). It stays offline.
  Restarting the live server: ask Patrick first (send SIGTERM to `server.ts`; `run.sh` restarts it 5 s later).
  Before shipping a Pat flow, send its real message shapes to `http://127.0.0.1:11435/v1/pat` once.
  No long eval or benchmark runs during the day: Patrick may be using Pat.

## Pat Intelligence: prompts, personas, adapters
- **Pat's prompt:** `personas/assistant/brain.ts`. `IDENTITY_EN` / `IDENTITY_FR` contain `{patosCurrentVersion}`, filled on
  every request from `js/version.js` by `identity(fr)`, so Pat always knows the current PatOS version and beta. Keep it in both
  languages. `answer.ts` warms the cache with the same `identity(fr)` text.
- **Félix** (`personas/human`) is a simulated human who believes he is a real person. Never give him Pat's prompt,
  PatOS knowledge or an adapter, and never use his files, conversations, LIFE data or the racer persona for training.
- **Adapters** (`inference/adapters.ts`): one LoRA adapter per subject (pitcode, patos, studio…), loaded at scale 0 and
  switched on per request by the router (`subjectFor`). The PitCode adapter is used only when the code specialist sees PitCode
  (`PIT_RE`). **Never merge an adapter into the base model**: v1 must stay byte-for-byte unchanged
  (`Training/verify-base.sh`).

## Training (only with Patrick's explicit OK)
Six earlier fine-tunes made the model worse at everything else. The rules that prevent a seventh:
- **Never start a training run unless Patrick says so.** Datasets, checks and evals can be prepared without asking.
- **One subject per adapter.** Never mix PatOS, PitCode, PatCode tools and general chat in one dataset.
- **Quality over quantity:** real questions, answers written or checked against the source, verified code (the PitCode
  checker), real Québec French with no France slang. Drop doubtful examples instead of padding.
- **Datasets:** `node pat-intelligence/Training/build-datasets.ts <pitcode|patos|swe|general|studio>` →
  `PAT_HOME/train/datasets/<name>-<date>-<hash>/`. Check with
  `train/venv/bin/python -I pat-intelligence/Training/check_dataset.py <MLX base> <dataset> <maxlen>`.
  Anything close to a benchmark question is removed (`tooClose`, on subject words). Never weaken that filter or an eval
  threshold to get a better result.
- **Train:** `DATA=<dataset> STOP_HOUR=7 sh pat-intelligence/Training/train.sh <run name> <iterations>`. It checks the base
  model, waits for the live model to step aside (the `train/TRAINING` marker), caps MLX memory (`mlx_capped.py`), and stops on
  swap +3 GB, free memory under 10 %, two worse validation losses in a row, or 7 AM. Run it detached
  (`perl -MPOSIX -e 'POSIX::setsid(); exec @ARGV' nohup …`) so stopping a command doesn't kill it.
- **Resume** a stopped run: `train/venv/bin/python -I pat-intelligence/Training/resume_plan.py <run> <plan dir>`, then
  `RESUME=<plan dir> sh pat-intelligence/Training/train.sh <new name> 0`.
- **Watch:** `pit training` (newest run, resumes stitched together).
- **Decide on held-out results, never on training loss.** `eval/night-gate.sh` compares A (v1 alone), B (adapter, routed) and C
  (adapter forced on); `eval/gate.ts` says GO only if PitCode improves significantly with no regression elsewhere.
  An adapter goes live only after a GO.

## Where to read more
`docs/UPDATES.md` (versions and releases), `docs/PAT-INTELLIGENCE.md` (Pat, §27 training history), `docs/DESIGN-SYSTEM.md`,
`docs/ARCHITECTURE.md`, `docs/SECURITY.md`, `docs/APP-SDK.md`.
