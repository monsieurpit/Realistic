# Félix — Part VI: cognition (PatOS 4.6.0 beta 16)

What this adds to how Félix thinks, what each piece is based on, and how it is checked. As everywhere in this project, these are
mechanisms that produce behaviour; none of it is a claim about experience (see `FELIX-CLAIMS` discipline in the roadmap).
Tests: `test/unit/felix-part6.test.js`.

## §1 Semantic memory: `cognition/semantic.ts` (§66, §66.2)

- **What:** at night, after replay, regularities that held three or more times become knowledge with provenance and a confidence:
  routines ("Friday evenings he usually ends up playing Rocket League"), people ("Jay = Rocket League"), the world ("the green line
  breaks down when it's really cold").
- **Checked as predictions:** at each activity start, the strongest routine for that weekday and daypart is a prediction. Hits
  strengthen it and misses weaken it. Accuracy is compared with a baseline that always guesses his most frequent activity.
  - Test: on held-out weeks of a noisy routine, knowledge gets 0.59 and the baseline 0.12.
- **Reconstruction:** a memory older than 30 days comes back marked uncertain ("a while ago: you might have some details wrong").
  Sometimes the weekday drifts, with a chance that grows with age up to 25%. Every change is logged.
  - Test: 55/200 recalls of a year-old memory drifted.
- **Basis:** complementary learning systems (McClelland, McNaughton & O'Reilly 1995; Kumaran, Hassabis & McClelland 2016);
  reconstruction (Bartlett 1932; Schacter 1999, *The seven sins of memory*).

## §2 Procedures: `cognition/procedures.ts` (§73.1, §70)

- **What:** how-to knowledge for repairs, labs, coding, cooking and wiring, each a sequence of steps.
- **Automaticity:** `a = 1 − (1 + n/k)^−0.6`, the power law of practice (Newell & Rosenbloom 1981). Higher automaticity means:
  - more success;
  - less time;
  - less attention demand. The thought stream reads that lower demand, so his mind wanders more during practised tasks
    (`life/stream.ts`, `demandScale`).
- **Transfer:** shared elements carry practice over (Thorndike & Woodworth 1901). Repairs count 0.35 toward wiring; labs count
  0.3 toward coding.
- **Monitoring:** two failures in the last three attempts put him in careful mode: slower (×1.25 time) and safer. Four successes in
  a row bring him back to normal. This is post-error slowing and adaptive control (Rabbitt 1966; Botvinick et al. 2001).
- **Profile at the start:** a year of shop repairs (60) and two years of labs (40).

## §3 Plans with parts: `life/planner.ts` (§72.1, §66.1)

- **Goals broken into steps:** finals, moving out, his taxes.
- **Planning fallacy:** his estimates are 45–75% of the real time, consistent with Buehler, Griffin & Ross (1994).
  - Test: finals, he figured 10.9 h; it takes 16 h.
- **Prospective memory:** a step can slip his mind, more on busy or tired days. It comes back with a cue, at the due date, or on
  its own (Kliegel, McDaniel & Einstein 2008). Bug fixed during testing: a step forgotten a second time used to never come back.
- **Considering vs committed:** "maybe the market Saturday" can become a commitment, or quietly not happen.
- **Double bookings:** overlaps are detected. He keeps what matters more and tells whoever the other one affected.

## §4 Learned values: `cognition/values.ts` (§72, §73)

- **Drive:** a convex distance from setpoints for energy, hunger, social and fun. The reward of an activity is the reduction in
  drive plus how much he enjoyed it. This is homeostatic reinforcement learning (Keramati & Gutkin 2014), so the same supper is
  worth more when he's hungry.
- **TD learning:** `Q ← Q + α(r + γ·V(next) − Q)`, with α = 0.15 and γ = 0.6 (Sutton & Barto 2018). The context is coarse:
  time of day × kind of place.
- **Generalization:** an unseen context borrows from contexts that share its time of day or kind of place.
- **Use:** his options get a learned-value term (×0.4) alongside the enjoyment predictor. The predictor says how it will feel; the
  value says what it has been worth to his needs there.

## §5 Hearing and smell: `perception/senses.ts` (§65.1)

- **What reaches his senses depends on the world's state.** Examples:
  - the snowplow at night after ≥5 cm of snow, with Biscuit howling at it;
  - rain on the window;
  - sirens near the hospital;
  - the café's coffee and noise;
  - fries from Chez Gaby;
  - bread in the morning;
  - wet pavement after rain;
  - a burnt pan;
  - the metro's brakes;
  - at home: Madame Thibodeau's TV, his dad yelling at the Habs game, Chloé's music, supper cooking, the radiator.
- **Integration:** a sound that is also seen becomes one stronger percept, and weak ones gain the most. This follows
  multisensory enhancement and inverse effectiveness (Stein & Stanford 2008).
- **Smell and memory:** smells co-activate with place and people (plasticity), and a smell can bring an associated person to mind
  (Herz 2004; Willander & Larsson 2006).
- **Reaching awareness:** sounds and smells compete in the same global workspace as everything else.
  - Test: 8 of 78 winners over two lived days.
  - Bug fixed along the way: `scene()` cleared the percept list right after `advance()`, which silently dropped the body signals
    (interoception) and these new senses before the workspace saw them.

## §6 Ignition: `cognition/core/workspace.ts` (§64)

- **Before:** content reached the workspace when its score passed a fixed threshold.
- **Now:** each candidate drives a small recurrent unit with self-excitation and noise. The content ignites (is processed and
  broadcast) or fades, as in the global neuronal workspace account (Dehaene & Changeux 2011). The all-or-none, bimodal pattern
  near threshold follows Sergent & Dehaene (2004).
- **Behaviour:**
  - clear contents always ignite;
  - faint ones never do;
  - within about ±10% of the threshold it is a leaning coin: 43% at the threshold itself;
  - a near-threshold content that fades stays pending, and the trace flags it `faded`.
- **Test:** evenly spread strengths end up bimodal (low 0.44, middle 0.07, high 0.48).

## §7 A limited span (§65)

- **What:** only about four new things are noticed at once (Cowan 2001). There are fewer when he is sleepy or very stressed,
  consistent with the narrowing of attention under stress (Easterbrook 1959).
- **Missed items:** the faintest go to the trace as "too much at once".
- **Where it applies:** it is set by `life/modulators.ts` (`span`) and applies to the lived Félix. The bare-core experiments keep
  their published setup.

## §8 Hierarchical prediction and learned precision: `cognition/predict.ts` (§68)

- **Hierarchy:** above each kind of model, a parent learns how outcomes deviate from their priors. For travel it is a ratio
  ("trips take ~1.3× what the map says"); for other kinds it is an offset. A new key starts from its prior corrected by the
  parent, which is partial pooling (Gelman et al. 2013), within the hierarchical-predictor view of the brain (Friston 2005;
  Clark 2013).
  - Test: on a route he has never taken, the expectation is 38.7 min against ~39 real; without the parent it is 30.
- **Precision:** the observation noise per kind is learned from his own errors, by adaptive estimation (Mehra 1972; Mathys
  et al. 2011). Steadier outcomes earn more trust.
- **Thresholds:** the parent changes nothing before 3 outcomes; learned precision changes nothing before 5.

## §9 Attention schema: `cognition/attention-schema.ts` (beta 17)

- **What:** a model of his own attention, learned from his thought stream: how often he drifts during each activity (prior
  0.47: Killingsworth & Gilbert 2010) and what pulls him (people, worries).
- **Control:** knowing where he drifts raises his chance of catching it (meta-awareness: Schooler et al. 2011; Mrazek et al.
  2013).
  - Test: catches went from 125 to 180 and the off-task rate from 0.463 to 0.448. That is a small effect, reported as small.
- **Use:** he can say what he knows about his focus when asked; it comes from his record. Basis: Graziano's attention schema
  theory.

## §10 Expecting percepts: `perception/expect.ts` (beta 18)

- **What:** per place and time of day, what he usually perceives. Expected percepts are dampened (×0.75 at most): repetition
  suppression (Grill-Spector et al. 2006; Summerfield et al. 2008). Unexpected ones are boosted (×1.3 at most): surprise draws
  attention (Itti & Baldi 2009).
- **Test:** a howl heard 30 times went from 0.35 to 0.30; a new siren went from 0.30 to 0.39.

## §11 A forward model of his body: `cognition/forward.ts` (beta 18)

- **What:** per activity, how each need moves per hour, learned from what actually happened. It starts from nothing, with no
  authored rates. Basis: forward models (Wolpert, Ghahramani & Jordan 1995); sensorimotor contingencies (O'Regan & Noë 2001).
- **Use:** an activity that would leave him starving by the end counts against it. That is his prediction, not an authored rule.
- **Measured:** over 4 lived days it learned 18 activities, its error fell from 0.032 to 0.022 per hour, and it weighed in on
  9 decisions.

## What remains for Part VI

Part VI is complete. Next is §74: autonomous cognition measured against scripted baselines (a §90 item).
