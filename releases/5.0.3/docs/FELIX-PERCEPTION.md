# Félix: the perception and experience boundary (plan steps 4.1–4.6)

Written for: Patrick, and anyone working on Félix's world or memory. This explains how what happens in the world
becomes something Félix experienced, and how the world can change without him knowing. The code is in
`pat-intelligence/personas/human/perception/`.

**Status:** implemented and running on the Mac since November 24, 2026.

## 1. Three separate records

| Record | Where | What it is |
|---|---|---|
| World truth | `world.db › history` | Everything that happened in the world ([FELIX-WORLD.md](FELIX-WORLD.md)) |
| His experiences | `life.db › experiences` (4.1) | What *he* perceived, took part in, was told, dreamt or felt |
| His memories | `memories.jsonl` | What he keeps |

- **Every experience records:**
  - how it came to him: perceived, took part, told, dreamt, inferred, felt;
  - through what: sight, hearing, a message, his body, a thought;
  - how clearly, and where he was;
  - its provenance;
  - a link to what it was in the world or his life;
  - the memory made from it, if one was.
- **What he knows of the world is his own:** the state he last saw of each place, price and feature (`LifeState.known`).
  The world can differ from it.

## 2. The rule (4.2), `perception/perceive.ts`

- **First: could he perceive it at all, from where he is, at that moment, in that state?**

| Situation | What can reach him |
|---|---|
| Asleep | Only something loud and close |
| The weather, the season | He knows it when he's awake (outside clearly, inside through a window) |
| At the same place | Yes |
| Nearby, outdoors | Within 150 m by day; 40 m in the dark, except lit signs and storefronts; something loud within 300 m |
| On the metro | Only the stations |
| A fact nobody posts | Never by perception; only by being told |

- **Then: does he notice it?** The chance is clarity × how much it stands out × his attention.
  - Attention depends on what he's doing (high walking, low on Rocket League) and how much he's inside his head
    (anxious, tired, sad).
  - It's deterministic: the same moment gives the same answer.

## 3. Memories come from experiences (4.3)

- **LIFE's `remember()` records the experience first,** then the memory, which points to it
  (`Memory.experience`). The experience points back to the memory.
- **Covered:** activities, incidents, the mind's happenings, dreams, and things he noticed. Messages from people in his
  life are experiences too ("told").
- **Exempt:** memories put together from his own records, such as a day's summary or a preference he learned. Their
  provenance is `inferred`.
- **Migration 006** gave the older memories from his life their experiences, marked `backfilled`. That was 9 on the Mac.
- **The start-up integrity check** reports any memory from his life without an experience.

## 4. Unnoticed changes stay in the world (4.4)

- **At each scene,** LIFE goes through the world's new changes. Each one becomes something he could perceive (a sign,
  a closure, the snow), and the rule decides.
- **What he doesn't perceive stays in world history only.** No experience, no memory, nothing in his mind.
- **The research view (creator view)** lists the world's changes, each marked noticed or not, beside his latest
  experiences.

## 5. On the way, and arriving (4.5), `perception/observe.ts`

- **On a walk:** the places and features within 80 m of his path, sampled every 60 m. Only what differs from what he
  knew stands out: a closure, a sign, a new price on the gas station's sign, the leaves.
- **On arriving:** the place itself and the prices posted there.
- **What he notices updates what he knows,** so the same change isn't news twice.

## 6. Experiment P: accessible information only (4.6), `perception/experiment.ts`

- **Setup:** four simulated days of his life (rules only, no model). Five world changes are planted:

| Planted change | Who could perceive it |
|---|---|
| A RAM price nobody posts | Nobody, ever |
| The library closing for a burst pipe while he's at Dawson | Only if he goes there |
| Chez Gaby closed for two days, with a sign | If he passes it |
| Gas +6% on a lit sign he passes on the way to the metro | If he passes and notices |
| Snow on the ground | Anyone awake |

- **Then three checks:**
  - every experience is re-checked against the rule, with the state he was in;
  - his memories, experiences, working memory and core are searched for the planted changes;
  - a deliberate leak (a memory of the burst pipe written straight to his store, the way a bug would) has to be
    caught.
- **Result (supports):**
  - he perceived Chez Gaby's closure and the snow;
  - he never learned the RAM price, and never learned about the library (he didn't go there);
  - he passed the gas sign 5 times without noticing it;
  - 0 violations of the boundary;
  - the deliberate leak was caught, and the record was clean once it was removed.
- **Limits:**
  - the rule is about access (where, when, awake, attention), not about what perceiving is like;
  - what people tell him in conversations is a separate channel (reported), not checked here;
  - states are perceived at scene times (every 30 minutes or so), not at the exact minute they change.

## 7. Tests

- **`test/unit/felix-perception.test.js`:**
  - the rule;
  - memories ↔ experiences;
  - an unnoticed change staying in the world;
  - Experiment P.
- **`test/unit/felix-storage.test.js`:** migration 006.
