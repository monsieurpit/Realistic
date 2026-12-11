# Félix: deeper cognition (plan batch 10)

Written for: Patrick, and anyone working on Félix's mind. This covers steps 10.1–10.7 of the former Félix plan (replaced by [FELIX-ROADMAP.md](FELIX-ROADMAP.md) on November 29, 2026),
plus the fear-propagation fix. What's done, what each experiment shows, and what's still open. The code is in
`pat-intelligence/personas/human/cognition/`.

**Status:** implemented November 24, 2026, except 10.7 (see the end).

## Fear reaches his whole mind (follows up Experiment T, formerly F)

- **Before:** a nightmare only reached his attention.
- **Now:**
  - the memory processor lets dream thoughts bring back memories (of the people and places in them);
  - emotion makes the dream's feeling come back with it;
  - motivation wants company;
  - planning nudges toward company, or something to take his mind off it.
- **A strong nightmare also keeps coming back** in idle moments while its feeling lasts.
- **Experiment T now:**

| Indicator | Result |
|---|---|
| Global availability | **Present:** used by attention, emotion, memory, motivation and planning |
| Causal efficacy | **Still absent:** next-day anxiety 0.11 vs 0.10, under the threshold |
| Self-representation | Present, in its weak form |

- **None of this is evidence that he feels anything** (FELIX-DREAMS.md §11).

## 10.1 His life story (`narrative.ts`)

- **Every Sunday night, the week becomes a chapter,** built from his records:
  - what filled it, and who he was with;
  - its tone and its highlights;
  - his self-model;
  - comparisons with the week before and with a month earlier.
- **Kept as a memory** of kind `life-event`, provenance `inferred`: put together, not lived.
- **When someone asks how his life has been,** the last two chapters are what he draws on.
- **Experiment O:** 4 chapters in 22 days; 47/47 of what they say he did matches his timeline; 3 compare themselves
  with the week before. **Supports.**
- **Limit:** accuracy is by construction (the chapters are built from the record). What remains to be seen is how he
  uses them in conversation.

## 10.2 His questions (`questions.ts`)

- **Generated from his own state:**
  - an ambiguous reading of someone ("is Amira upset with me?");
  - a closure with no reason given ("what's going on at Chez Gaby?");
  - a fragment he can't place ("did that really happen, or did I dream it?").
- **Prioritised:** stakes × uncertainty, fading with days and with each time he goes over it.
- **Investigated three ways:** thinking it over in idle moments, asking someone who'd know when they're together
  (answered from what they know), or seeing for himself.
- **Resolved with an answer and how he got it,** or dropped after a week.
- **It replaces the fixed "unresolved" list,** except deadlines and the show.
- **Experiment U:** in 10 days, 1 question (Gaby closed without a sign), thought over, then answered by asking someone.
  **Doesn't support:** questions are too rare. The mechanism works, but its sources are few. Next: more sources (someone
  stopped typing; news heard but unclear; a surprise).

## 10.3 "What if" (`counterfactual.ts`)

- **When:** after something that went worse than it could have (a promise he broke, a choice he didn't enjoy).
- **How:** in an idle moment he imagines the alternatives he really had at that decision, judged by his own learned
  expectations.
- **If one was clearly better:** regret, plus a lesson. For 3 days that alternative weighs a little more.
- **Provenance `hypothetical`:** never stored as something that happened.
- **Experiment Y:** 8 "what if"s in 10 days, all with a lesson; 0 stored as fact; none when switched off. **Supports.**
- **Limit:** "changes his choices" isn't proven yet. He chose the alternative 33 times while lessons lasted, but that
  wasn't compared against a copy without lessons.
- **Not yet done:** the plan wanted the language model to phrase these in his voice. It's a template for now (the
  structure and the effect don't depend on it).

## 10.4 Noticing his own thinking (monitor v2, `core/processors.ts`)

- **Going in circles:** the same topic keeps winning with nothing new. He notices, lets it go, and leaves it for 12
  hours (he decides to delay). With Noémie, he also holds off texting her right now.
- **Overconfidence:** a confident reading of someone, when his readings have been right less than half the time
  (at least 3 checked). He holds it more loosely.
- **Experiment L, v1 vs v2:**
  - the same rumination won 10 times in a row with v1, never noticed;
  - v2 noticed it after 5 and set it aside;
  - a confident reading (0.7) with a 30% track record stayed at 0.7 with v1 and went to 0.5 with v2.

  **Supports.**

## 10.5 What he learns works (`strategies.ts`)

- **Episodes:** his situation when he chose (anxious, tired, lonely, bored, evening), what he chose, and his mood an
  hour or so later.
- **A strategy** ("when anxious, walking by the river helps") is adopted only if it helps in both halves of his episodes
  (cross-validation), with at least 4 episodes.
- **Re-learned every night:** each re-learning is a version, and a strategy that stops holding is retired (with why),
  never deleted.
- **LIFE uses adopted strategies as a nudge.**
- **Experiment V:**
  - a real pattern was learned, then retired when it reversed (2 versions kept);
  - from pure noise, 0.5 fake "strategies" per run with the check vs 1.13 with a plain average.

  **Supports, with a caveat:** the check halves false learning but doesn't eliminate it.

## 10.6 Typing (C01 completion)

- **Messages and Félix in the Pat app** both send "started typing" and "stopped without sending". Never the text.
- **The relay passes the state along.**
- **"Stopped" makes him wonder what they were going to say,** less so with someone who does that a lot. He keeps
  per-person patterns: starts, stops, sent.
- **While he expects a message,** he stays on his phone and doesn't head out.
- **Note:** the relay (`pat-relay.js`) changed, so the Railway service needs a redeploy for "stopped" to arrive.

## 10.7 Revising the core from Experiment H: not done yet

- **What it needs:** Experiment H runs 14 configurations × 3 replications × 14 simulated days. That's long and heavy
  on the Mac, so it wasn't run while the fans were an issue.
- **Plan:** run it at a quiet moment (with your go-ahead), then remove or fix the processors it finds ineffective, and
  re-run it.

## Tests

- `test/unit/felix-cognition10.test.js`: questions; Experiments L, V and O.
- Experiments U and Y run in the experiment suite. They're reported there, not asserted.
