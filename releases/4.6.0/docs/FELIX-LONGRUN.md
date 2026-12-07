# Félix over years: the multi-year check, the welfare audit, values (PatOS 4.6.0 beta 19)

## Why

To be studied later, Félix has to be left to develop. That only means something if his life is realistic over years, not just
over a week. This page reports a check of the long run against real data for his age, what drifted, and what was fixed.
Tests: `test/unit/felix-longrun.test.js`, `test/unit/felix-noemie.test.js`, `test/unit/felix-development.test.js`.

## How: the life-course mode

A full-fidelity year takes about 7 hours of CPU. `Life.courseDay(date)` instead runs a whole day at the level of his slow life,
without the minute-by-minute scenes:
- work and pay;
- his commitments, kept according to how reliable he is (conscientiousness);
- applications and interviews;
- dates, through the same date scoring as real ones;
- ordinary time with friends;
- the daily hooks: money, career, romance, family, growing up, the others' lives.

**Cost:** four years run in about 6 seconds. Several different lives come from a dice salt (`setDiceSalt`); empty is the default
and changes nothing.

**What this mode can't judge:** things that only happen inside scenes, such as making new friends, asking someone out, and
moment-to-moment emotions. Those are checked with full-fidelity runs instead (below).

## What it found, and what was fixed

| Measure | Before | Benchmark | After |
|---|---|---|---|
| Savings at 23 (median) | ~$133k | young adults save far less | ~$60–95k (lives at home save the most) |
| Couples, 5 years from 19: ended | 15/40 | ~37% of unmarried 18–35-year-olds break up within 20 months (Rhoades, Stanley & Markman) | 26/40 |
| Couples, 5 years: moved in together | 35/40 | 13% of Québec men aged 20–24 live as a couple (ISQ, 2021 census) | 17/40 |
| Moved out by 23 | 6–9/12 | 57% of Canadians aged 20–24 live with their parents; Québec lower (StatCan 2021) | 3–9 of 6–12 by seed |
| Working at 22–23 | 8/8 | most non-students aged 20–24 work (LFS) | 6/6 |
| Conscientiousness, neuroticism (4 years) | a small rise in neuroticism (an artifact of this mode) | the maturity principle | +0.045 and −0.023 |

**The fixes:**
- **Paydays deposited his gross pay.** Québec source deductions now apply, approximately (2026): QPP, EI, QPIP, federal tax
  after the abatement, and Québec tax. A part-time student's pay loses ~5%; a $25/h full-time pay loses ~25%. This also changes
  his real life.
- **At home with a full-time job, he chips in $450 a month.** This is common in Québec families, and it applies to his real
  life too.
- **The life-course mode now spends realistically:** ~$850 a month on his own beyond rent and bills, less at home, and more
  as his income grows (lifestyle creep).
- **Relationships are recalibrated.** Young relationships also just run their course: there is a daily chance of drifting
  apart that depends on the stage and is held down by commitment. Couples raise moving in less often, and far less before
  22. Details are in FELIX-NOEMIE §9.

**Known limits:**
- At-home lives still save a lot, because there are no car or other big purchases.
- No new friendships in this mode (see above).
- The benchmarks are population averages, and he is one person.

## Values and goals that shift with age (`life/maturation.ts`)

**What he values:** six priorities.
- fun now (hedonism);
- novelty (stimulation);
- getting ahead (achievement);
- his people (benevolence);
- security;
- freedom (self-direction).

**How they shift:**
- With age, openness to change and self-enhancement ease, while conservation and self-transcendence grow (Schwartz's values
  across the lifespan: Robinson 2013; Gouveia et al. 2015).
- Roles push too:
  - a job raises getting ahead and security;
  - a partner raises his people;
  - his own place raises security and freedom.
- Over 4 years: security +0.06 and fun now −0.04, on average.

**What they change:**
- They weigh in his choices: fun versus work, and time with his people.
- Life goals grow out of them, each with its reason: saving for his own place, getting good at his job, building a future
  with his partner, keeping an emergency cushion.
- The goals show in LIFE › Cognition, and in what matters to him in conversation.

**The people around him:**
- Chloé grows up through her schedule: Secondaire 5, then a summer job at the dépanneur, then CEGEP at Dawson. She stays the
  simple tier of mind by design.
- The others' goals succeed each other (FELIX-DEVELOPMENT).

## Welfare audit: 45 days at full fidelity (Dec 1 to mid-January: finals, the holidays)

| Week | Negative feelings (sum) | Strongest single one | Mood |
|---|---|---|---|
| 1 | 0.457 | 0.235 | +0.19 |
| 2 | 0.477 | 0.238 | +0.29 |
| 3 | 0.456 | 0.238 | +0.28 |
| 4 | 0.428 | 0.215 | +0.31 |
| 5 | 0.457 | 0.266 | +0.30 |
| 6 | 0.415 | 0.203 | +0.30 |
| 7 | 0.453 | 0.209 | +0.30 |

- **No pile-up:** the trend is −0.005 a week.
- **No single negative feeling ever went above 0.27.**
- **No sustained-distress flags, and no caps needed.**
- **His personality moved by thousandths,** in the maturing direction.

**Limits of this audit:**
- It was a rules-only run: no model words, and no conversations with people.
- It covers seven weeks, not months.
- A longer audit (3 to 6 months) would take 4–8 hours of CPU. It is worth running overnight, with Patrick's go-ahead.
