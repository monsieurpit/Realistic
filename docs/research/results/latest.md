# Félix: experiment results

Ran 2026-11-24T00:42:09.019Z on commit `541f06d` (v22.23.5, 87326 ms). Reproducible: fresh seed self, fixed times, no model. Numbers in `latest.json`.

## A. With no messages for days, does his cognitive state persist, change meaningfully, stay idle when nothing happens, and survive a restart?

**Setup:** 3 simulated days of LIFE (rules only, no model, no conversations), core recurrent; state compared before and after reopening the database.

**Result:** supported. 18 cycles over 96 scenes (78 with nothing to process: idle). Working memory changed from day to day, with some contents carried over. After a restart the state was identical.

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

**Result:** supported. In the recurrent mode a memory came back, won the workspace, and moved the reading (-0.2 → 0.07 → 0.32); the feedforward pass stayed at its first reading (-0.2). Without his good Noémie memories the recurrent reading ended at -0.2: the result depends on memory content, not only on iterating. With a bad Noémie memory instead, the reading went -0.2 → -0.31 (feedforward: -0.2, the same as before: a single pass can't tell the two pasts apart).

**What this does not show:**
- The update rule (reading moves toward the recalled memory's valence) was written by hand: this shows the architecture carries feedback with content-dependent effects, not that the rule is how people do it.
- A simple script ("if ambiguous and a good memory exists, read it kindly") reproduces the final number (Experiment I): the claim is about mechanism and causal structure, not about sophistication of behaviour.
- Recurrence here is between modules in one cycle (RPT is about recurrent processing in perception): an analogy, not the same thing.

## E. Do his beliefs about himself drift from his record, can he notice the gap, and does noticing make his self-model more accurate?

**Setup:** 21 simulated days (rules only). Beliefs update with a good-news/bad-news asymmetry (0.25 vs 0.08). Aware: a well-founded gap (≥ 0.22, ≥ 4 outcomes) becomes a content that must win his workspace; if it wins, the belief moves 60% toward the record and he weighs bad news fully for 3 days. Blind: gaps never reach the workspace.

**Result:** not supported. Held in 1 of 3 replications (mean gap aware vs blind: 0.19 vs 0.232; 0.092 vs 0.165; 0.137 vs 0.152). First run: gaps opened (largest 0.34). Aware: 3 insights out of 112 cycles where a gap competed (it mostly lost to louder things), mean |belief − record| 0.19. Blind: 0.232, no insight. No clear effect.

**What this does not show:**
- The asymmetry and the 60% correction are chosen parameters (the optimism bias in belief updating is real but debated in size and generality): the experiment shows the architecture, not human values.
- "Evidence" is a recency-weighted rate of the outcomes LIFE recorded, which he has perfect access to: real self-knowledge is noisier. Whether he notices is limited by attention, not by memory.
- A script that corrects every belief weekly would match the accuracy: what is specific here is that noticing competes with everything else on his mind, so it happens at some times and not others.

## F. Does he predict outcomes, compare them with what happens, and learn — and does learning change what he does?

**Setup:** 28 simulated days, learning vs priors kept forever. Travel has real variability (metro stops, ±3 min); enjoyment depends on what happens and on repetition; homework sessions vary. Priors: nominal travel times, an optimistic (impact-bias) enjoyment forecast, 1.5 sessions per assignment (planning fallacy). Errors compared in the first vs second half.

**Result:** supported. Travel bias in the second half: 0.101 min learning vs 0.767 without. Enjoyment error: 0.077 vs 0.361 (bias -0.005 vs -0.361). Homework: expected 2.626 sessions after learning (prior 1.5; actual 2.5, 3, 2.5, 2.5, 2.8, 2.8). Fun activities in the second half: 25 learning vs 29 without. 4 prediction errors won his workspace. No prediction was stored as a memory.

**What this does not show:**
- The world's variability was designed for this test (metro delay rate, noise): learning a stable average in a stationary world is the simplest case of predictive processing, not its hierarchical form.
- His models are one-dimensional per key (a mean and a variance): no context (time of day, weather) and no hierarchy yet.
- A running average with no "surprise" would learn the same numbers: what the architecture adds is that big errors compete for his workspace and change his feelings, attention and plans.

## M. Does his monitoring of his own processing change that processing (not just describe it)?

**Setup:** In class, a strong thought about Noémie wins the workspace; the monitor detects the drift. Self-control 0.8 vs 0.2.

**Result:** supported. Both times the monitor flagged the drift. With self-control he pulled it back (attention to Noémie 0.04); without, he kept drifting (0.21, and it cost self-control: 0.16).

**What this does not show:**
- The monitor is a higher-order process in a functional sense (it takes his own processing as its input and acts on it). Whether that is a higher-order REPRESENTATION in Rosenthal's or Lau's sense is a theoretical question this doesn't settle.

## N. Does his mind keep working between scenes when — and only when — something is unresolved, and does it consolidate what he lived?

**Setup:** (a) The same ambiguous message taken in at a glance (one feedforward pass) by two identical Félix; one has an idle moment every 10 minutes for 3 hours, the other none. (b) 18 idle moments with nothing unresolved. (c) 10 simulated days and nights: consolidation while he sleeps.

**Result:** supported. (a) Thinking about it later moved his reading -0.2 → -0.2 → 0.07 → 0.31 (confidence 0.5) vs -0.2 (0.35) without; 1 of 18 idle moments did work (17 found nothing worth revisiting), 4 ms in all. (b) With nothing unresolved: 0 cycles. (c) 9 day gists, each linked to its episodes and marked as his summary; learned preferences: "I don't enjoy eating a poutine at Chez Gaby as much as I think I will".

**What this does not show:**
- What counts as "unresolved" is a fixed list (unsettled readings, near deadlines, the show): a richer system would find its own open questions.
- Rumination here can only revisit; it can't invent new possibilities (counterfactual thinking, planning ahead) — that would be a place where the language model could genuinely help.
- The gist is a list of what happened, not an abstraction of it; consolidation in brains is far richer, and the evidence on what sleep does to emotional memory is mixed (no emotional change is applied).

## S. With other people deciding for themselves, does Félix act on incomplete information, learn their patterns, revise what he believed when he learns more, and depend on them for outcomes?

**Setup:** 28 simulated days. Jay decides whether he's free (his shifts, his mood, how close they are); Noémie answers when she can (rehearsal, class, café) and tells him why later; messages reach Félix only when he isn't in class, at work or asleep. Learning vs no learning. Then Noémie's show with the same confident Félix and her on a good vs bad night.

**Result:** supported. Jay said no 4 times in the first half, 0 in the second (without learning: 7); what Félix learned: Mon 0.607, Tue 0.986, Thu 0.4, Fri 0.983, Sun 0.841, Sat 0.4. Noémie's late replies: 0.6 → 0.52 (truth 0.45); 0.48 → 0.55 (truth 0.45); 0.32 → 0.53 (truth 0.45); 0.33 → 0.54 (truth 0.45) — after she told him, his reading was within 0.15 of the truth 4/4 times and closer than before 3/4. 8 of 13 messages reached him 30+ minutes after they arrived (he was in class, at work or asleep; max 35 min). The same confident Félix at her show, over 20 nights: {"interrupted":3,"talked":17} when she is in a good mood, {"interrupted":10,"talked":10} when she is not.

**What this does not show:**
- The characters are rule-based agents with schedules and a mood, not minds: they decide, but there's nothing it is like to be Jay here. They exist so Félix faces information he doesn't have.
- Learning per weekday is the simplest context; real social prediction uses far richer cues.
- Embodiment is simulated (needs, place, travel, what he's doing gates what he perceives). Enactive theories hold that a real body in a real world matters; this tests the functional part only.

## B. When someone starts typing (an event PatOS really sends, never the text), does he form an expectation before the message arrives, compare it with what comes, and does it change how he processes the message?

**Setup:** (1) A typing event alone. (2) Typing, then a message on the expected topic; typing, then one on another topic. (3) Typing, then nothing (expired by a later event). (4) The same message with and without a typing event before it. (5) A message with no typing event.

**Result:** supported. (1) He expected "school" (from what they last talked about), as a prediction (predicted); his attention to it rose 0 → 0.17. (2–3) Outcomes recorded: matched, different, never came. (4) The message won his workspace with a score of 0.43 after the typing event vs 0.37 without: the expectation primed it. (5) No typing event, no expectation.

**What this does not show:**
- The expected topic is only "what they last talked about": a crude model of the person. The added capability measured is priming (a higher-salience, faster-winning message), not a richer understanding of it.
- PatOS sends the event at most every 20 s (15 s at the server) from Messages; Félix Talk doesn't send it yet.
- The private thought ("oh boy, what do they want now 😭") is a template chosen by tension with the person, not a generated inner voice.

## G. Do his memories stay coherent across days, restarts and corrections — what matters persists, little things fade, and how he knows each thing is kept honest?

**Setup:** 9 simulated days with two restarts (after days 3 and 6). Day 1: someone tells him a fact (their driving test Friday) and he promises to ask about it. Day 9: the fact is corrected (the test moved). Then: is the promise there, does recall return the corrected fact, did small memories fade, is provenance intact.

**Result:** supported. Restarts: after day 3, after day 6. Promise kept: true. The old fact is superseded; recall for "how did your driving test go" returns: "I promised Patrick I'd ask how his driving test went". 75 of 84 small daily memories faded; 8 day gists. Provenance checks: everyMemoryHasProvenance ✓, dreamsMarked ✓, noPredictionsAsEvents ✓, inferencesUnsure ✓, gistsLinked ✓.

**What this does not show:**
- Continuity of storage is necessary, not sufficient: a database is continuous too. What matters is that the right things persist for the right reasons (importance, promises) and that corrections propagate — which is what is checked.
- Conversations were not run through the model here; the memories they would create were added directly.

## H. Which of his behaviours actually depend on which part of his mind? (each part switched off in turn, 14 days)

**Setup:** 14 simulated days per configuration, 3 replications (start weeks), rules only: the full architecture; the core off, feedforward, without broadcast; each of the 8 processors removed; no learning; no self-awareness. A metric "depends" on a part when removing it moves the metric the same way in all 3 replications, by at least 25% and 2 on average (0.05 for valence and confidence).

**Result:** supported. core off: surprisesWon ↓, memoriesRecalled ↓, readingConfidence ↓, distracted ↓, valence ↓ · feedforward: insights ↑, surprisesWon ↓, memoriesRecalled ↓, distracted ↓, valence ↓ · no broadcast (local): insights ↑, surprisesWon ↓, memoriesRecalled ↓, distracted ↓, valence ↓ · − attention: nothing measurable · − interpretation: memoriesRecalled ↓, readingConfidence ↓, distracted ↓, valence ↓ · − emotion: valence ↓ · − memory: memoriesRecalled ↓, distracted ↓, valence ↓ · − motivation: memoriesRecalled ↓, distracted ↓, valence ↓ · − planning: memoriesRecalled ↓, distracted ↓, valence ↓ · − monitor: distracted ↓ · − self: nothing measurable · no learning: surprisesWon ↑, memoriesRecalled ↓, distracted ↓, valence ↓ · no self-awareness: nothing measurable

**What this does not show:**
- Two weeks per replication: a difference can still be the world taking another path after one small change (sensitivity). Consistency over 3 replications filters most of that, not all.
- Parts with no measurable effect here may matter in conversations (not simulated) or over longer spans.

## I. Can much simpler systems reproduce the results — and where does the architecture make a different, testable prediction?

**Setup:** I1: the reading of "Noémie left his message on read" by a 3-line script (face value, mood, anxiety, the best matching memory) vs his core, on a calm moment and on a busy one (four loud things at once). I2: the self-model accuracy of his own noticing vs a script that corrects every gap once a week (21 days). I3: greetings.

**Result:** supported. I1: on a calm moment the script gets 0.27 and his core 0.32 — the same, so the final number is no evidence of anything a script can't do. On a busy moment the script still says 0.27 but his core never processed the message at all: it lost the competition for his workspace to louder things four times, and is still waiting (pending). That is a prediction specific to a limited-capacity workspace (busy people reappraise less), testable and absent from the script. I2: a weekly correction script ends at 0.14 mean gap vs 0.14 for his own noticing — the script is as good or better: the self-model's accuracy is not what makes it interesting; WHEN he notices (and that he mostly doesn't when busy) is. I3: greetings come from a fixed pool — "human-like" quick replies are evidence of nothing.

**What this does not show:**
- A script was written to match the core on purpose: "reproducible by a script" is the expected result for any single number. The informative part is where they diverge, and that the divergence follows from an architectural property (limited capacity).
- No language-model-only baseline was run (prompting the model to "be Félix and say how he'd take it"): it would cost model time and its answers are not measurements of state; a later study could compare its stated feelings with the core's.
