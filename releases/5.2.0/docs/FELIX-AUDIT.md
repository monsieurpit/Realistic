# Félix — the beta 17 audit: what was written for him that his life now decides, and a useful World Persona

## Why this audit

Patrick's rule: Félix must do everything he can do by himself. The audit looked for places where a written script stood in for
something his simulated life already knows or decides. Tests are in `test/unit/felix-audit.test.js`.

## Fixed

| Was written | Now | Where |
|---|---|---|
| "u working tmrw?" was answered from a fixed weekly script ("Sunday: you sleep till 11, family supper at 17:30…") | That day as his life holds it: classes (or the exam period), shifts, his internship or job, what he committed to (dates with Noémie, plans, the dentist), what he's only considering | `life/engine.ts › dayPlan`, used by `index.ts` (the script is a fallback only when LIFE isn't running) |
| His identity line for Noémie: "the girl he likes… he doesn't know if she likes him back" | Follows the real relationship stage: seeing each other since Nov 30 (not official), official, a future together, or ended. Her line also says she has her own life | `identity/prompt.ts › LIVE_PEOPLE`, set by LIFE |
| Her Dec 5 show was scripted as "will he finally talk to her or chicken out" | While they're seeing each other: going to her show as her date. How the night goes after is her call (she has time, or she's packing up with the band) | `life/mind.ts › showOutcome`, `seeingNoemie` |
| The fact check flagged "my girlfriend" as false, forever | Reads the real stage: allowed once they're official | `conversation/facts.ts` (beta 16) |
| Texting first about something you mentioned depended on his diary (written by the model) noticing it | Also deterministic: what you said was coming up is a reason to text and ask how it went, once | `outreach.ts` + `conversation/loops.ts` |
| A double booking cancelled the plan silently | He texts the person, it costs a bit of trust (less than not showing up), he feels a little guilty and remembers it, and he owes them one (a rain check) | `life/engine.ts › cancelledOn` (beta 16) |

## The World Persona was nearly useless; now it isn't

**What the live record showed.** In his live world, over a week, it made 31 proposals, and 1 happened. Almost every refusal
was about form, not sense:

| Reason refused | Count |
|---|---|
| A change planned for later, when the world only accepted changes starting now | 10 |
| A place written as a name ("brasserie") or a list | 9 |
| Visibility left out | 6 |
| JSON wrapped in a code fence | 5 |
| A sign written as "null" | 1 |

**What changed.**
- Form is repaired when the meaning is unambiguous, and every repair is counted with the call.
- Sense stays the validator's job: real places and causes, plausibility, nothing involving Félix.
- Changes planned for later in the next 3 days are scheduled. They happen when their time comes, if they still fit then.

**Replay of the live refusals.** Every one of the 25 that could be parsed now passes and would be scheduled. The other 5 were
stored cut off and can't be judged.

**Where to see it.** LIFE › Creator now shows calls, accepted / proposed, repaired and scheduled.

## Still written, on purpose

- **His backstory, profile and the authored world:** his family, the places, Noémie's band calendar, the dentist appointment.
  These are the given world, not his decisions.
- **The instant reply to a plain "hi" (`quickHi`):** speed. It still depends on his situation.
- **The shop's shift times:** his employer decides those, not him.
