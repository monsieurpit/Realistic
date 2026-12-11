# Félix in love: moments, thoughts and actions (PatOS 4.6.0 betas 25–28)

These are model behaviours drawn from relationship research. They are not claims about feelings. Code:
`social/love.ts`, `social/romantic-mind.ts`, `life/engine.ts`. Tests: `test/unit/felix-love.test.js`.

## Moments (`social/love.ts`, beta 25; beta 27 tuning)

- **Bids** (Gottman): small reaches for attention or connection.
  - On a good evening he turns toward about 83% of hers; stable couples average about 86%.
  - When he's distracted or tired, he turns toward far fewer.
- **Good news** (Gable et al. 2004).
- **Depth** (Altman & Taylor; Aron et al.): each step happens once.
- **Affection:** never ahead of the relationship's stage, and nothing explicit.
- **Upkeep between dates:** texts and small gifts (Stafford & Canary 1991).
- **Skill:** dates get easier with practice.
- **Pace:** about one moment every 10–20 minutes, never the same one within about 1.5 hours.
- **Settings:** each moment fits where they are: a walk, the metro, a meal, his room, the morning, the rink, a movie or a
  shop.
- **At night:** no moments and no 3-minute check-ins between 10:45 pm and 6:30 am. When she stays over, they go to bed
  together.

## Romantic thoughts (`social/romantic-mind.ts`)

- **No list of lines.** Each thought is built from his record, then put into words by his model.
- **With her:** dwelling on what just happened, a shared memory, how far they've come, what's next, her life and goals,
  how deep they've gone, wanting to be closer, a feeling he can't name yet, doubt.
- **Apart:**
  - missing her, as the days since he last saw her add up;
  - the afterglow of the last time;
  - what she texted;
  - waiting for her answer;
  - places that bring her back (cue-dependent recall).
- **Thoughts lead to actions.** Some thoughts carry what they pull him toward: seeing her, making her something,
  planning a surprise. Each time he thinks one, the pull grows. It fades with a half-life of 2 hours and adds to his
  choices (`LifeState.pull`).

## All his thoughts (beta 28)

- **Association by topic:** a shared word, place or thing leads from one thought to the next, as well as a shared person
  (Christoff et al. 2016).
- **New kinds:**
  - what someone he saw today might have thought (Mar, Mason & Litvack 2012);
  - in the evening, how his day went;
  - picturing what's coming, as a scene (episodic future thinking: Schacter, Addis & Buckner 2007).
- **Pull toward doing:** tasks due and plans for today carry their activity, so thinking about them makes doing them
  likelier.

## What he does with her, and for her (beta 28)

- **Evenings in (`hang_noemie`):** when she's free, it's been a day and a half, and she's up for it. What they do is
  decided together (`social/couple.ts`): a movie, cooking, Rocket League, her bass, studying, talking, walking Biscuit.
- **For her:**
  - a playlist, a note, or planning a surprise (`playlist_her`, `note_her`, `plan_surprise`), at most one at a time;
  - each is given in person the next time they're together;
  - the surprise becomes the next date he proposes.
- **Date ideas by season:**
  - winter: skating;
  - the Old Port at night;
  - any time: brunch, pizza, a movie night at his place;
  - warmer months: Angrignon Park, the Verdun beach, BIXIs on the canal.

## Without her (beta 28)

- **New activities:**
  - journaling (more when something's on his mind; expressive writing has small effects: Frattaroli 2006);
  - thrifting;
  - hunting for used games;
  - the Old Port;
  - a long walk in Angrignon Park;
  - a whole album, headphones on.

## Beta 30: a date, voiced from both sides (`social/date-minds.ts`)

### Her side: the World Persona
- **The role:** the World Persona voices Noémie in person, as it already voices the characters' texts.
- **What it decides:** what she does and says next, and how she takes his last move (toward, neutral or away).
- **What it sees:**
  - her life: her profile, goals, mood, stress and what's been happening to her;
  - the place, the time and the weather;
  - what has visibly passed between them tonight.
- **What it never sees:** his feelings, thoughts or memories. A test checks this.

### His side: his own model
- **The role:** his own model decides what he does and says, from his feelings, nerves and practice.
- **Present or not:** whether he's present for her move is decided first by his state (attention, tiredness,
  irritation). His words follow that outcome.

### The conversation
- **One thread:** the last exchanges go to both sides, so the conversation builds on itself.
- **Pace:** a turn about every 6 minutes, alternating between them.
- **Unanswered moves:** after 12 minutes without an answer, the move is resolved by state.

### Validation
- **Kinds:** a closed list of kinds of move.
- **Length:** capped.
- **Content:** nothing explicit; affection never ahead of their stage.
- **Each side's limit:** neither writes the other's actions or feelings.

### Without the model
- **Fallback:** the small repertoire in `love.ts` runs instead, and nothing is quoted.

### After the evening
- **The memory:** it's kept by its best moment and its ending (the peak-end rule: Kahneman et al. 1993).
- **Her text:** 20–45 minutes after they part, she texts him in her own words (the World Persona).
  - Without the model: "Noémie texted that she got home", with no invented quote.
- **Bug fixed:** since beta 25, his own decisions were skipped while he was with her. They now run alongside the date.
