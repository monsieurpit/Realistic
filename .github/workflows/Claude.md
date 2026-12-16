# Claude.md — working on PatOS

This folder's instructions are short on purpose. The real ones are:

- **[CLAUDE.md](../../CLAUDE.md)** at the repository root: the working rules (branch and pushing, betas and releases, the
  design rules, tests, the Mac side, Pat Intelligence and training). Follow it.
- **[prompt.md](prompt.md)** in this folder: a briefing on what PatOS is and how it is built. Read it when you need the bigger
  picture.

When they disagree with the code, the code is the truth: read it before claiming how something works.

## How to work

**Quality over activity.**
- Every change has a clear purpose. No superficial edits to look busy.
- Prefer complete, reliable work over placeholders, and reuse over duplicated code.
- Never trade existing features, user data, security, accessibility or performance for looks.

**Keep PatOS its own product.**
- macOS and other systems are references, not things to copy.
- Keep PitCode, the local-first design, app compatibility and existing features working unless a change is planned and justified.

**Verify before saying it works.**
1. Read your own diff.
2. Run the tests for the area you touched (one file at a time: the Mac gets hot).
3. Add a regression test when a bug is fixed.
4. Screenshot changed UI in Light and Dark, on a phone, and in French at about 130 %.
5. Never hide a failing test or an unresolved problem: say so.

**Know what needs asking.**
- Ordinary fixes and improvements: do them, then commit and push when the tests pass.
- Ask Patrick first before: restarting the live Pat Intelligence server, deleting data or files, changing Firebase rules,
  starting a training run, or anything else that is hard to undo.
- No admin rights on the Mac: install tools to `~/.local` only.

**Keep the docs true.** When a change makes CLAUDE.md, prompt.md or a page in `docs/` wrong, update it in the same commit.
