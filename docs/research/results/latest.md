# Félix: experiment results

Ran 2026-11-23T22:40:27.514Z on commit `814fb92` (v22.23.5, 277 ms). Reproducible: fresh seed self, fixed times, no model. Numbers in `latest.json`.

## A. With no messages for days, does his cognitive state persist, change meaningfully, stay idle when nothing happens, and survive a restart?

**Setup:** 3 simulated days of LIFE (rules only, no model, no conversations), core recurrent; state compared before and after reopening the database.

**Result:** supported. 16 cycles over 96 scenes (80 with nothing to process: idle). Working memory changed from day to day, with some contents carried over. After a restart the state was identical.

**What this does not show:**
- Continuity of stored state is a precondition, not evidence of continuous experience: a database also persists.
- The contents come from the world's rules and his seeded life: what persists is meaningful only to the extent those are.

## C. Does an important percept become available to several systems at once, and does that availability change his decisions?

**Setup:** Seed self. One interoceptive percept ("Running on empty", strength 0.6). Workspace broadcast vs "local" (each content only to its home processor). Then LIFE's option scores an hour later, with the core recurrent, local, and off.

**Result:** supported. Broadcast: used by attention, motivation, planning. Local: motivation. A nap scores 0.92 an hour later with broadcast, 0.42 without it (off: 0.42): what he does depends on the content having been globally available.

**What this does not show:**
- "Available to a processor" means its function was called with the content and returned a reaction: GNWT's ignition (sustained, self-amplifying activity) is approximated by working-memory persistence and attention capture, not reproduced.
- In a single program, nothing physically prevents a module from reading any variable; "local" is enforced by the architecture. That is the property tested.
- A body signal lowering motivation and favouring rest would also come from one hard-coded rule: the test is that, in this architecture, it only happens through broadcast.

## D. Does feedback between processors change his final reading of an ambiguous event, and does it depend on what he remembers?

**Setup:** Seed self, anxiety +0.2. One ambiguous percept ("Noémie left his message on read for three hours", face valence −0.2). Recurrent vs feedforward; then two counterfactuals: his good Noémie memories retracted, and retracted with one bad Noémie memory added instead.

**Result:** supported. In the recurrent mode a memory came back, won the workspace, and moved the reading (0.08 → 0.36 → 0.42); the feedforward pass stayed at its first reading (0.08). Without his good Noémie memories the recurrent reading ended at 0.08: the result depends on memory content, not only on iterating. With a bad Noémie memory instead, the reading went 0.08 → -0.11 (feedforward: 0.08, the same as before: a single pass can't tell the two pasts apart).

**What this does not show:**
- The update rule (reading moves toward the recalled memory's valence) was written by hand: this shows the architecture carries feedback with content-dependent effects, not that the rule is how people do it.
- A simple script ("if ambiguous and a good memory exists, read it kindly") reproduces the final number (Experiment I): the claim is about mechanism and causal structure, not about sophistication of behaviour.
- Recurrence here is between modules in one cycle (RPT is about recurrent processing in perception): an analogy, not the same thing.
