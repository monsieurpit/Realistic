# Which part of Félix runs on what (roadmap §26, PatOS 4.6.0 beta 15)

The language model is one resource Félix's mind uses, not his whole brain. Below is each function and the mechanism it runs on today:
- **D** is deterministic rules and dynamics;
- **L** is learned from his own experience, with values that change;
- **M** is the language model.

Most of his life runs without the model: LIFE simulations and every test run on rules alone.

| Function | Mechanism | Where |
|---|---|---|
| Body: sleep pressure and circadian rhythm, stress hormone, heart, water, stomach, illness, temperature | D | life/physiology.ts, allostasis.ts, body.ts, thermal.ts |
| Interoception (what he feels of his body) | D + L (each channel's volatility, attention per activity) | life/interoception.ts |
| Core affect | D (from body and appraisals) | life/affect.ts |
| What places and people feel like | L (Rescorla–Wagner) | life/affect.ts |
| Named emotions, mood, welfare limits | D | emotion/ |
| Workspace (what wins his attention), recurrence, lapses | D, modulated by his body and stress | cognition/core/ |
| Network states (focused / wandering / vigilant) | D (Wilson–Cowan dynamics) | life/networks.ts |
| Predictions and prediction errors (enjoyment, travel, grades, people) | L (Kalman-style) | cognition/predict.ts |
| Reward-prediction signal | D, from L errors | life/engine.ts |
| Associations, sleep replay, habits | L (Hebbian, tagged replay, downscaling) | life/plasticity.ts |
| Self-model, ego, beliefs about himself | L, from outcomes | cognition/self.ts, ego.ts |
| Opinions with provenance | L, from experience, what others say, reflection | cognition/opinions.ts |
| Weekly look back, hesitation, regret | D, from his record | cognition/reflection.ts |
| Choosing what to do next | D (scoring of possible actions). The model is asked only at real decisions between close options, never at routine check-ins, and only when LIFE runs live | life/engine.ts › options, decide |
| Interests, curiosity, projects | L + D | life/pursuits.ts |
| Money, career, school, family, Biscuit, trips, opportunities | D | life/*.ts |
| His relationship with Noémie: stage, decisions together | D (each side's own state; joint decisions by proposal and compromise) | life/romance.ts, social/couple.ts |
| Other people's minds, lives, gossip | D (bounded minds at three tiers) | social/minds.ts, lives.ts |
| What he knows of the world (perception boundary, theory of mind) | D | perception/, social/tom.ts |
| Stream of thought: which contents come up | D (sampled from his real state) | life/stream.ts |
| Stream of thought: the words | M (only phrases what the rules chose; rejected if it breaks first person or style) | life/engine.ts › thoughtStream |
| Texts and conversation replies: the words | M, with notes built by D from his real state; style checks D | index.ts, conversation/ |
| What he decided to say in an intention (ask her out, apologize): the words | M | life/engine.ts › actOn |
| World events | D (rules catalogue) + M (World Persona proposals, validated by D) | world/events.ts, persona.ts |
| Dreams | D (memory sampling and recombination) | dreams/ |

**The principle:** whenever a function can be a mechanism with checkable dynamics, it is one. The model writes words, wraps the World Persona, and helps at the few decisions where his rules are nearly tied. Removing the model doesn't stop his life (the rule-only mode), and that is how every test runs.

**Development over years** (§25):
- skills grow with practice and fade without it (life/skills.ts);
- associations and habits form and fade (life/plasticity.ts);
- interests rise and fall (life/pursuits.ts);
- opinions are revised (cognition/opinions.ts);
- his body clock and sleep shift with his life (life/physiology.ts).

Age-related cognitive change at 19–25 is small. The model doesn't add deterioration it has no evidence for at this age.
