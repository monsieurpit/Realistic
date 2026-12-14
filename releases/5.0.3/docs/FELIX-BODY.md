# Félix's body: sleep, what he feels, and how it changes his mind (Phase 2)

PatOS 4.6.0 beta 6. Roadmap §14 (sleep), §59 (a simulated body), §60 (interoception), §62 (global modulation), §67 (the dream validation, redone).

**What this is:** a computational analogue of a body. It isn't physiology, and it says nothing about whether anything is felt. "Feels" below means the variable he acts on, as opposed to the body's true value.

**The rule it was built to:** his physical state has to change what he *does*, not add another dashboard. Every part below is coupled to a decision or to how his mind processes things. The coupling is tested in a controlled experiment (§5).

## 1. Sleep: the two-process model (`life/physiology.ts`)

### Process S, sleep pressure

- **While he's awake,** pressure rises toward 1 with a time constant of 18.2 h.
- **While he's asleep,** it falls toward 0 with a time constant of 4.2 h.
- Source: Borbély 1982; Daan, Beersma & Borbély 1984.

### Process C, the body clock

- **Shape:** a 24 h cosine. His alertness peaks at 20:00 to start with, which is late, as for most 19-year-olds (Roenneberg et al. 2004).
- **Entrainment:** each night the clock moves 15% of the way toward about 15 h after the middle of his sleep.
  - Late weekends push it later.
  - A regular 8 am schedule pulls it earlier.

### What follows from S and C

- **Falling asleep:** he falls asleep only when the pressure (S minus the clock's contribution minus caffeine) reaches the upper threshold. Lying down is not enough. If it's too early, or he had a coffee, he lies awake ("Lying in bed, can't fall asleep (the coffee from earlier)").
- **Waking on his own:** happens when the pressure drops to the lower threshold.
  - On school days his alarm usually gets him up before that, and the alarm is recorded.
  - Waking with the pressure still high leaves more grogginess (sleep inertia, which fades over about 25 min; Tassi & Muzet 2000).
- **Caffeine:** an Iced Capp adds about 90 mg (approximate), with a half-life of 5 h (Institute of Medicine 2001).
  - It masks pressure.
  - An Iced Capp at 8 pm delays sleepiness by about an hour.
- **Naps** lower the pressure too, so a late nap pushes bedtime later. Naps are recorded, but they don't count as nights or move his body clock.
- **Settings:**
  - Fixed from the start: the time constants and thresholds, from the literature.
  - Chosen by checking the model on its own, before it was coupled to anything: the clock's starting peak (20:00) and the lower threshold (0.19). They were checked against free-day sleep of about 9 h and a sleep onset around midnight.

**What it replaced:** fixed 7.5 to 9 h nights picked with dice, a sleep need that filled up at +0.14 an hour, and a bedtime window from 23:00.

## 2. Interoception: what he feels of his body (`life/interoception.ts`)

The body has true values: sleepiness, hunger, soreness, cold. **He only has estimates of them, and his choices read the estimates.**

- **Each estimate** moves toward the true value at a rate set by his interoceptive attention.
  - Absorbed in Rocket League (0.8), code or the project, he tracks his body poorly.
  - Idle or anxious, he tracks it closely.
  - In the test, after 30 minutes of gaming his felt hunger is 0.52 against a true 0.8, compared with 0.71 when he isn't absorbed.
  - This is the precision-weighting idea (Seth 2013; Barrett & Simmons 2015). The rates are this model's own.
- **What he's used to:** he learns what he usually feels at each time of day.
- **When it stands out:** a big surprise ("Way more tired than usual for the afternoon") or a strong signal ("Starving", "Can barely keep my eyes open") becomes a body content in the workspace. If it wins, it appears on his timeline as "Felt: …".
- **Tiredness:** his tiredness emotion follows what he feels of his sleepiness. It's no longer a separate counter.

## 3. How his body changes his mind (`life/modulators.ts`)

Each modulator is a function of his alertness (from §1) and of being sick. **Rested and healthy, every modulator is neutral,** so nothing changes for a rested Félix.

| Modulator | What it changes | Evidence for the direction |
|---|---|---|
| Lapse | The content that should win his workspace on an iteration sometimes isn't processed (it waits). None at ordinary daytime sleepiness, then rises steeply | Lim & Dinges 2010; Van Dongen et al. 2003 |
| Notice | A higher threshold, so more gets past him ("too tired to notice") | |
| Capacity | Fewer rounds of processing in a cycle (4 → 2) | |
| Learning | Less homework, project and skill progress per hour | |
| Motor | Worse Rocket League and repairs when he's tired | Psychomotor slowing (Lim & Dinges 2010) |
| Effort cost | Workouts, studying, the project and long walks are harder to choose when he's sleepy; rest and naps are easier | Massar et al. 2019; Engle-Friedman 2014 |

The magnitudes are this model's choices. They follow the direction and nonlinearity of the evidence but weren't fitted to it.

## 4. Decisions that read the body

| Decision | What drives it now |
|---|---|
| Going to bed | Felt sleepiness; class or work in the morning pulls bedtime earlier |
| Falling asleep | Pressure against the threshold |
| Waking on a free day | The two-process model |
| Naps | Felt sleepiness |
| Coffee | Felt sleepiness before 17:00 (he avoids it after 18:00) |
| Effortful activities | Penalized by sleepiness |
| Eating | Felt hunger |

The **Health** page shows all of this: sleep and alertness, what he feels next to his true values, the modulators, and **the choices his body changed lately** with their reasons.

## 5. The experiment (`test/unit/felix-sleep.test.js`)

### The protocol

Two identical Félix run on the same week. One is kept up until 3 am on Sunday night: bed isn't available to him, a sleep-restriction protocol. Then we compare what each one does on Monday.

### The predictions

They were written before the first run, from the direction of the human evidence:

| | Rested | Restricted | Prediction |
|---|---|---|---|
| Sunday night's sleep | 7.5 h | 4.2 h | (the manipulation) |
| Monday sleepiness | 0.26 | 0.43 | P1 sleepier ✓ |
| Attention lapse risk through the day | 0.017 | 0.056 | P2 higher risk ✓ (rested ≈ 0 ✓) |
| Compensation | — | a 1.3 h nap after class | P3 a nap, a coffee or an earlier night ✓ |
| Effortful choices | park walk, workout, project | workout, project (no walk) | P5 fewer ✓ (beta 6) · **tied 3 vs 3 since beta 7**: after his nap he did the workout and the project in the evening; P5 is now reported, not asserted |
| Monday sleep | 8.05 h | 6.7 h night + 1.3 h nap = 8.0 h | P4 (revised) ✓ |

### What the first run showed

The first run found the coupling too weak. The restricted Félix did *exactly* the same activities, a workout included. That was the "dashboard" failure, and it led to adding the effort cost (§3).

### P2's measure was revised, and that is disclosed

- **The original measure** was observed lapses.
- **Why it changed:** a single Monday gives only about 9–10 workspace iterations per copy. That's too few: one run came out 2 lapses to 0 the "wrong" way, by chance.
- **Now:** P2 compares the lapse risk his state carries, sampled hourly while he's awake, with the observed counts reported beside it.
- **A design bug the same check exposed:** the lapse formula gave about 4% per iteration at ordinary daytime sleepiness, against this module's own "near zero rested" design. It now starts above a sleepiness of 0.2.

### P4 was revised after the first run, and that is disclosed

- **The original prediction** was "Monday night he sleeps at least as long".
- **The first run falsified it:** the nap pushed his bedtime later. That's a real effect of late naps.
- **The two-process claim is about total recovered sleep,** so P4 now counts naps. The test says so too.

## 6. Known limits

- **Too regular:** he sleeps more regularly, and longer on school nights, than typical students. Nothing models screens or evening light pushing the body clock later, so social jet lag misses (B11, §7).
- **Recovery sleep is too short:** after 20 h awake, recovery sleep is about 8 h. S saturates, so the model underestimates long recovery sleep.
- **Interoception is limited:** one precision per activity, and no heartbeat or breathing channel yet.
- **Not built yet:**
  - the stress hormone system and autonomic arousal (FELIX-EMBODIMENT-RESEARCH §5.2.4–5);
  - thirst;
  - pain beyond soreness;
  - a post-lunch dip.

## 7. Sleep against human data (with the dream validation, `dreams/validate.ts`)

These are new held-out targets, written before the first run (see also FELIX-DREAMS §14).

| | Target | Model | |
|---|---|---|---|
| B7 deep-sleep rebound (N3 in cycles 1–2, 20 h vs 16 h awake) | 1.1–2.0 | 1.16 | ✓ held-out (low end) |
| B8 share of N3 in the first third (calibration) | 0.6–0.95 | 0.80 | ✓ after fixing the stage order |
| B9 median sleep-onset latency at home | 5–30 min | 15 | ✓ held-out |
| B10 free-day minus workday sleep | +0.5 to 2.5 h | +0.96 | ✓ held-out |
| B11 social jet lag | 0.75–3 h | 0.45 | ✗ held-out (predicted miss, §6) |

**About B8:** N3 used to come after all of a cycle's N2, which pushed it late. A cycle now runs N1, a short N2, N3, the rest of N2, then REM.

## 8. Beta 8: sleep debt and evening light (what beta 6 left out)

### Sleep debt (`physiology.ts › debt`)

- **How it adds up:** each night adds what he slept under his need (8 h) and pays back what he slept over it. Naps pay back too.
- **What it does:**
  - adds to his sleepiness, up to +0.25;
  - lets him sleep longer when nothing wakes him;
  - helps him fall asleep sooner.
- **Why:** impairment accumulates over repeated short nights even when Process S looks recovered (Van Dongen et al. 2003; Banks & Dinges 2007). The magnitudes are this model's.

### Evening light (`physiology.ts › light`)

- Screen time after 9 pm delays his body clock a little each night (up to 15 minutes after three hours), against the pull of where his sleep falls (Chang et al. 2015).
- This is what makes his weekends and the exam period drift later.

### What changed in his nights

- **School nights:** 6–8 h, ended by the alarm.
- **Free days and exams:** 9–10 h, asleep around 1:30 and up around 10:30.
- **Over four months:** 7.5 h on average.

### Against human data (held-out)

| Target | Before (beta 6) | Now (beta 8) | |
|---|---|---|---|
| B11 social jet lag | 0.49 | **1.27** | now passes |
| B10 free-day minus workday sleep | 0.96 | **2.7** | now just over (target 0.5–2.5): 6.4 h on school nights, 9.1 h on free days |
| B9 time to fall asleep | 15 min | **45 min** | now misses |

B9 and B10 are reported, not tuned. They're the classic picture of a late body clock forced up by an alarm: he goes to bed by the clock before his late clock is ready, and lies awake. That's the delayed-phase student's insomnia.

### The sleep experiment

- **P5 (fewer effortful choices) flips between runs:** 2 vs 3, then 2 vs 2, with small changes elsewhere. The effect is real but small, so it stays reported, not asserted.
- **Debt shows in the other measures:** the restricted Félix's lapse risk is about twice the rested one's.

## 9. Beta 10: symptoms he reads, and pain (`life/symptoms.ts`, roadmap §14.1)

He no longer wakes up with a diagnosis. Before, the code told him "coming down with a cold" the moment it started.

- **A first sign:** he feels one. It's either the first stage of a real illness, or a sign with nothing behind it (dry winter air and a short night give scratchy throats and headaches too). False signs are likelier with sleep debt and in winter.
- **His reading:** he reads it as "getting sick" or "probably nothing".
  - A real illness pushes him toward "sick", and so does anxiety.
  - Anxious, he over-reads a nothing: 0.56 of false signs read as sick, against 0.28 when he's calm.
  - Calm, he can wave off a real one: 0.56 of real signs read as sick, against 0.88 when he's anxious.
- **What he does with it:** he acts on his reading, right or wrong. He rests more, or buys cold medicine "just in case".
- **The check:** two days later the truth checks him ("He read it right: it was a cold").
- **Pain** is now a felt channel: a sprained ankle (worse when he's walking) and a migraine. It has high salience, because pain grabs attention.

## 10. Beta 11: warm or cold (`life/thermal.ts`, roadmap §24)

- **The scale:** thermal sensation on the ASHRAE seven-point scale, from −3 (cold) through 0 (neutral) to +3 (hot).
- **The model:** simplified in the spirit of Fanger's PMV. There is a neutral temperature that drops with clothing (clo) and effort (met), and the sensation is the distance from it:
  - indoors, one step per 4 °C;
  - outdoors in a coat, one step per 8 °C, because a parka holds the heat in.
- **Where he is:**
  - Outside: the wind chill.
  - At home: his dad's thermostat rule, 20.5 °C by day and 18.5 °C at night.
  - Dawson and the metro in winter: warm, about 23–24 °C, which is too warm in a coat.
  - Shops and cafés: about 21.5 °C.
- **What he wears:**
  - Outside in winter: coat, tuque and mitts (about 2 clo); a forgotten tuque or mitts costs some.
  - Indoors: a hoodie (0.8 clo).
  - Asleep: under the covers.
- **What he's doing:** sitting about 1.2 met, walking 2, shovelling 3.5.
- **What he does about it** (adaptive comfort, de Dear & Brager 1998):
  - unzips on the metro;
  - puts on a hoodie and nudges the thermostat (his dad says something);
  - pulls his hood up and walks faster;
  - opens a window.
- **Effects:** comfort lowers his body's comfort, and being too cold outside makes outdoor options worse, while a hot drink scores better on a cold day.
- **Checked** (`felix-adulthood.test.js`), at −8 °C wind chill, walking:
  - his coat on the metro: +2.2;
  - outside fully dressed: −2.2; without tuque and mitts: −2.6;
  - shovelling: −1.5;
  - asleep at 18.5 °C under the covers: about +0.5.
  - In the warm months: 33 °C in a T-shirt reads +2.8, 10 °C in a jacket −1, 20 °C comfortable.
- **Honest note:** these are this model's approximations of those standards, not a fitted PMV.

## 11. Beta 12: heat waves, a fan, hot nights (`world/weather.ts`, `life/thermal.ts`, roadmap §24)

**Heat waves:**
- From mid-June to August, a heat wave can start on any day (about 2% a day): 2–4 days, 6–8.5 °C above normal.
- It counts as a heat wave when it meets Environment Canada's criteria for Montréal: highs ≥ 33 °C and lows ≥ 20 °C, or a humidex ≥ 40.
- The humidex is computed from a dew point typical of the day.
- Over 20 simulated summers: about 1.5 a summer on average, some summers none, never outside June–August.

**At home in summer:**
- With no air conditioning upstairs, the indoor temperature follows the day's high (about 22 °C plus 0.6 °C for every degree the high is above 22).
- From May to September there's no heating to turn up: cool, he just pulls on a hoodie.
- **A fan:** in a heat wave with no fan, buying one at the Dollarama ($30) becomes an option, stronger after a hot, sleepless night. Its moving air feels about 2.5 °C cooler (ASHRAE 55's elevated air speed).
- **Simulated:** he bought one the morning after the first hot night. The next night his bed read −0.17 with the fan; in an earlier run with no fan, the same night read +0.46.

**Hot nights:**
- A hot bed raises the pressure he needs to fall asleep and wakes him earlier [Okamoto-Mizuno & Mizuno 2012; Minor et al. 2022, who found hot nights shorten sleep].
- **Sweaty:** on a hot day, a second shower comes due after 12 hours.
- **Outside:** in the afternoon sun during a heat wave, outdoor activities lose appeal.

## 12. Beta 12: the rest of the body's regulation (`life/allostasis.ts`, roadmap §59)

This is the L1 "allostatic body" from FELIX-EMBODIMENT-RESEARCH §5.2. It talks to his mind only through three paths:
- interoceptive signals;
- global modulators;
- his drives.

| Part | Dynamics | What it changes |
|---|---|---|
| **Stress hormone** (cortisol-like) | A daily rhythm, plus an acute part, plus a slow load. The rhythm rises in the small hours to a morning peak, rises further in the first ~45 min after waking (Clow et al. 2010), then declines until midnight. The acute part is driven by anxiety, fear, pain and illness, with a ~1.1 h half-life. The load builds while the acute part stays high for days and clears with sleep (McEwen 1998) | Acute: workspace capacity, lapses, how faint things get missed, learning (§62); hyperarousal that delays sleep (Riemann et al. 2010). Load: body strain (illness risk) |
| **Heart, breath, HRV** | Heart rate from effort (met), arousal, heat, fever, alcohol and sleep. Resting rate is lower when he's fitter (about 68 bpm at his fitness). HRV (RMSSD) is lower with stress, short sleep, alcohol and illness (Thayer et al. 2012) | The heart and breath channels he feels (§60); an unexplained racing heart reads as nerves (§61) |
| **Water** | A deficit in litres. He loses about 0.1 L/h awake and 0.04 L/h asleep, plus sweat with effort or heat. Meals, coffees, beers and water put it back. Thirst starts around 1% of body mass; past about 1.4%, a headache | The thirst he feels (he drinks when he notices, and notices late when absorbed); slightly more tired and irritable (Ganio et al. 2011; Armstrong et al. 2012) |
| **Sickness behaviour** | An inflammation-like signal while he has a cold, the flu or a stomach bug (not for a sprain or a migraine) (Dantzer et al. 2008) | Less wanting company, less pleasure from fun, more rest |

**Checked (`test/unit/felix-part5.test.js`):**
- **Stress hormone:** the waking rise, then the decline; an acute rise half gone in an hour; load built by five days of stress, partly cleared by a night.
- **Heart rate:** sleep lowers it; effort, nerves and fever raise it; a fitter body rests lower.
- **Water:** heat and effort dry him out, then come thirst and a headache, and drinking fixes them.
- **In LIFE:**
  - His hormone is higher in the morning than in the evening.
  - **The same five days, with and without a planted flu:**
    - well: 3 social activities and 6 of rest;
    - with the flu: 1 social activity and 8 of rest.

**Also in beta 12:**
- **Stomach:** a meal fills it, and it empties with a ~1.5 h half-life (Camilleri 2006). Full, food and a workout don't appeal ("still full", "just ate").
- **Immune memory:** just over a cold, the same bug is about a third as likely for 45 days, and a flu about 5% as likely for most of the season.
- **Walking:** with a sprained ankle (+35%), or with legs that are very sore, every trip on foot takes longer.

**Against human data:** these are calibration checks. The ranges informed the design, so they aren't held out.

| Measure | Range | Result |
|---|---|---|
| Resting heart rate, seated | 60–80 bpm | 75.6 bpm |
| HRV | 20–80 ms | 53 ms |
| Night-time heart-rate dip | 8–20% (set before measuring) | **21%: a miss**, reported, not tuned |

**Honest note:** the magnitudes are this model's, shaped to the direction and rough size of the findings. It's an analogue of a body, not physiology.
