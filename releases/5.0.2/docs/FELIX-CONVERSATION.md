# Félix — Part IV: conversation (PatOS 4.6.0 beta 16)

How Félix's texting now carries the conversation forward, per person.
- Code: `conversation/loops.ts`, wired in `index.ts`.
- Everything here is decided without a model call. It becomes notes for his reply, and the model writes the words.
- Tests: `test/unit/felix-part4.test.js`.

## §54 What a conversation leaves behind

- **Things coming up for them.** When someone says something is coming up for them ("I have a big exam Friday"), he keeps it.
  - After the day has passed, at the start of the next stretch of talk (3 h or more since the last message), it can come back
    as a follow-up: "so how'd the exam go?".
  - It comes back once, and not every time: sometimes it slips his mind (85% for their events).
  - Basis: responsiveness is central to closeness (Reis & Shaver 1988), and follow-up questions in particular raise liking
    (Huang, Yeomans, Brooks, Minson & Gino 2017).
- **His own unanswered questions.** A question he asked that they never answered before going quiet can come back within
  3 days (60%).
- **Contradictions.** What people say about themselves is kept: age, where they live, a pet or none, siblings or an only child,
  what they study, where they work.
  - When a new statement clashes with an old one, he may notice. The chance is 0.15 + 0.7·e^(−days/30), so a detail from
    yesterday is usually caught and one from two months ago usually isn't.
  - Noticing becomes a note: he can raise it lightly ("wait didn't u say…?") or let it go. It is never an accusation.
  - A second sibling is not a contradiction.

## §56 State → expression

- **Disclosure: how much of himself he shares right now.** It is set by:
  - trust and familiarity (social penetration: Altman & Taylor 1973);
  - loneliness (he wants to talk);
  - mood: a bad mood makes people disclose less and more carefully (Forgas 2011).
  - It comes out as "little / some / a lot". This sits on top of the secrets system, which still decides what he never tells
    someone.
- **Hesitation.** On a real decision, when he's unsure (low confidence or high uncertainty), he can think out loud instead of
  giving a clean answer.
- **Length.** Reply length is unchanged: it was already set by his state (`frameOf`: energy, patience).

## §58 Language per person

- **Counting.** Who he talks to in French and who in English is counted per person.
- **Ambiguous openers.** A first "ok" or "lol" in a new conversation, with nothing to go on, gets that person's usual language.
- **Basis.** Bilinguals tend to keep one language per relationship (Grosjean 2010).

## §55 No invention, now tied to his life

- **What changed.** The fact check used to hardcode "you don't have a girlfriend". It now reads the real relationship stage:
  - while he and Noémie are dating but not official, "my girlfriend" is flagged;
  - once they're official, it isn't.

## Limits

- The patterns that recognize events and self-statements are narrow on purpose, in English and French.
- The rates are this model's.
- The real test is in conversation: whether follow-ups feel natural rather than scripted. Only people talking with him can
  judge that.
