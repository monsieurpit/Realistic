# Associations that change with experience, and sleep that sorts them (roadmap §63, §45, PatOS 4.6.0 beta 12)

`pat-intelligence/personas/human/life/plasticity.ts`, wired into `life/engine.ts`.

## 1. The graph

- **Nodes:** what's active in a moment:
  - the place, the activity and the people there;
  - his strongest feeling;
  - a strong body signal;
  - the time of day.
- **Nodes come and go:** they're created when first active and removed when they lose every connection. The structure changes, not only the weights.
- **Hebbian learning:** what's active together gets connected, Δw = η·aᵢ·aⱼ·(1 − w) per hour together (Hebb 1949). The rule is bounded, so weights saturate. Arousal raises η (§62).
- **Tags:** a connection made or strengthened today carries a tag set by how salient the moment was. This follows synaptic tagging and capture (Frey & Morris 1997).
- **Daytime:** a slow decay of everything (a 90-day time constant).

## 2. Sleep

- **Replay:** tagged connections are replayed, the most salient first, and strengthened (prioritised replay: Mattar & Daw 2018).
- **Downscaling:** everything is then scaled down (synaptic homeostasis: Tononi & Cirelli 2014):
  - untagged connections the most (×0.85 a night);
  - tagged ones less (×0.965);
  - connections replayed on three or more nights barely at all (×0.99). These are consolidated (stabilisation: Dudai 2004).
- **Pruning:** the weakest connections are removed.
- **The ablation:** sleep was turned off, with the same days lived. Without sleep there's no selective keeping: the meaningful-to-trivial ratio was far lower than with sleep (tested).

## 3. Habits

- **What they are:** context (time of day and place) → what he does there, strengthened by each repetition: w ← w + 0.05·(1 − w).
- **How long:** about two months of daily repetition reaches ~95% (Lally et al. 2010: median 66 days to the plateau). They fade without use.
- **Cued, not chosen:** habit strength adds to an option however much he'd enjoy it (Wood & Rünger 2016). It's capped low (×0.45) so his days don't collapse into routine.
- **His reasons:** they say "habit" when it's strong.

## 3½. The day's memories, replayed

- **What's replayed:** at night, before the replay of tagged connections, the day's remembered episodes (the place, the people, the topics) are re-activated in the graph.
- **The important ones tag strongest:** what he remembered as important gets consolidated; what he didn't record fades. This is the memory side of replay (Wilson & McNaughton 1994; Diekelmann & Born 2010).

## 4. Reading it back

- **Spreading activation:** a place strongly connected to someone who isn't there brings them to mind ("Being here makes me think of …"), at most every three hours, as a percept that competes in his workspace.
- **Habits** change his choices.

## 5. Checked (`test/unit/felix-part5.test.js`)

- **What mattered stays:** a salient pairing (the park and Noémie, repeated) survives three weeks; a trivial one fades relative to it.
- **The ablation:** without sleep, no selective keeping.
- **Structural change:** an unused connection and its nodes are gone after enough nights.
- **Habits:** gradual, near the plateau after about two months, and mostly faded after three months without use.
- **In LIFE, two weeks:**
  - 51 nodes and 231 connections, with replay and pruning every night;
  - habits such as breakfast at home in the morning (15 repetitions, strength 0.54);
  - habit in the reasons for 37 of 400 choices. That was measured at a weight of ×0.6, before I lowered it to ×0.45, so it's now somewhat less.

## 6. Honest limits

- The rates are this model's.
- This is a small graph over symbols, not neurons.
- "Learning" here means the structure changes with experience and changes behaviour back. It doesn't mean the values in the graph are known to correspond to anything neural.
