# Intentions introduced from outside

Patrick decides **what** Félix will eventually do. Félix's own cognition decides **how** and **when**, and his model
never learns where the intention came from.

- **Code:**
  - `pat-intelligence/personas/human/cognition/intentions.ts` (parsing, lifecycle, readiness, research refs);
  - `social/respond.ts` (how characters answer);
  - `life/engine.ts` (`introduce`, `enterMind`, `intentContent`, `intentsAtPoint`, `actOn`, `actPrompt`,
    `deliverAnswers`, `recoverIntents`);
  - `life/db.ts` (the private provenance table);
  - `pat-relay.js` (`POST /api/pat/life/intend`);
  - `js/apps/life.js` (Creator tab).
- **Tests:**
  - `test/unit/felix-intentions.test.js`;
  - `test/unit/pat-relay.test.js`.

## 1. Where a request comes in

- **The only way in:** LIFE › Creator › Intentions, for the PatOS system account only.
- **The checks:**
  - the relay checks the sign-in and the account before anything reaches the Mac;
  - each request carries an id, so sending it twice makes one intention.
- **Not through his conversations:** a request typed in a chat with Félix would reach his model, which would reveal its
  origin.

## 2. Two records, kept apart

| Record | Holds | Who reads it |
|---|---|---|
| **The intention** (`life.db › intentions`) | The goal ("ask Noémie out"), who it's about, its status, his thoughts about it (written by his model), the act, the answer | His cognition (as one of his own intentions) |
| **The provenance** (`life.db › intention_provenance`) | The original request, its source, when it was introduced, and every step after (parsed, who he chose, entered his mind, won his attention, waiting, failed, retried, acted, answered, recovered) | Research and the Creator view only. Never his notes, prompts, working memory or ordinary LIFE views |

**What the request is reduced to:** before anything reaches his cognition, it's reduced to the goal. Phrasing on
Patrick's side ("Patrick:", "I want you to", "can you", "please", "PatOS") is stripped.

## 3. How it goes through his cognition

1. **Introduced.**
   - The request is parsed into a kind (ask out, talk, ask, tell, make plans, apologize) and a person.
   - **"Someone" or "your friends":** he picks who, from his own life. To apologize: someone he let down lately, or
     the relationship with the least trust. For plans: his closest friend.
   - **Someone his world doesn't simulate** (Kevin, Karim…): the intention is kept as `impossible`, with the reason,
     and reported in the Creator view. It isn't faked, and it isn't dropped.
2. **It comes to mind.** At once if he's awake, otherwise when he wakes:
   - a thought in his working memory ("Keeps thinking he should ask Noémie out");
   - a content in his workspace, like his other contents.

   **In LIFE's Mind view** (beta 20) it shows under "What he means to do" as his own: the goal, its status, his
   thoughts, what he did, the answer. Never who gave it.

   Working memory is what his conversations and his own decisions already read: someone texting him may hear about
   it if it fits, the way it would for anything on his mind.
3. **It competes.** At every waking moment it's a content of his workspace. Its strength grows with his readiness, and
   it bears on the activity he'd do it through: texting, or being with them. When it wins, the planning processor turns
   that into a pull on his choices.
4. **Readiness** grows with waking time since it came to mind:
   - **brought forward by:** his self-view in that domain (romance for asking someone out), how close they are, and how
     often it won his attention;
   - **held back by:** his anxiety.
5. **The moment: at once (beta 20).**
   - **When it starts:** giving an intention makes a decision moment right away. LIFE runs it within about 20 seconds,
     with his model.
   - **When he acts:** at the first moment he can reach them. "Can reach": awake, not in class or at work, and not
     texting people between 23:30 and 8:00 or while they sleep. In person if he's with them.
   - **Waiting:** if he can't, it waits for the first moment that changes. The provenance notes why he's waiting.
   - **Readiness** (step 4) now only sets how strongly it stands out in his workspace. It no longer delays the act.
   - **Before beta 20** he waited until he felt ready, or for up to about 48 waking hours. Patrick asked for him to
     start directly.
6. **The act.** His model writes his thought and his words, from:
   - the time and his situation;
   - who they are to him (his profile);
   - how close they are and whether things are off;
   - promises he broke to them;
   - how he feels and his last day or so;
   - what he's made up his mind to do.

   Nothing else: a test reads every prompt for any trace of origin. What his model writes is what's sent. No template,
   no prewritten message.
7. **Their answer** is theirs (`social/respond.ts`):
   - **What decides it:** their personality, closeness, trust, mood, stress, goals ("still figuring out what she
     wants"), and their schedule.
   - **When it comes:** when they'd answer (out of class, awake). In person, on the spot.
   - **What it does to them:** it changes their closeness, trust and mood.
   - **Asking someone out is never guaranteed** to get a yes.
8. **Consequences**, through his normal systems:
   - feelings (through the welfare policy);
   - his self-view (the ego system: romance, friendship, integrity or family);
   - his memories (what he did, what they answered);
   - a percept in his workspace;
   - a plan if Jay says yes to hanging out;
   - the thought leaves his working memory.

## 4. Mandatory, safe, never twice

- **It's never forgotten.** An intention stays until it's done (or reported impossible).
- **Retries:**
  - if his model fails or writes nothing, it's recorded (`failed`, `retry later`) and he tries again at a later
    moment;
  - if a moment comes while the rules are catching up without the model (the Mac was asleep), it waits for a live
    moment.
- **Never twice:**
  - the act is marked `executing` before his model writes;
  - the act, the answer decided by them, the event, their memory and his memory are recorded together;
  - after a restart, `executing` with no recorded act goes back to `pending` (nothing was sent), and with a recorded
    act it goes to `awaiting`;
  - the same request id never makes two intentions.

## 5. Research rule

- **Never counted as his own.** Contents and acts that come from an introduced intention never count as spontaneous
  thought or autonomous initiative.
- **How to tell them apart:** they carry the refs `intent:<id>` (contents) and `intent-act:<id>` (acts, answers and
  their memories). `Life.externalRefs()` gives the set to exclude, and the provenance table holds the full record.
- **Wording:** none of this makes or proves consciousness. It's a way to introduce intentions into the architecture
  while keeping autonomous cognition measurable apart from them.

## 6. Tests

`test/unit/felix-intentions.test.js` runs the real execution path with a stand-in model: a local server that records
every prompt.

| Test | What it checks |
|---|---|
| Parsing | The kind and person; Patrick's phrasing stripped; an unsimulated person reported |
| Entering cognition | Working memory and workspace hold it; nothing his cognition holds says where it came from; the provenance has the request and source; the research refs mark it; the same id twice makes one intention |
| Mandatory, autonomous | Over simulated days he acts, exactly once. His words are his model's output. No prompt contains the origin. Her answer is delivered no earlier than she answers. The provenance has every step. More days: still once |
| Asleep or in class | It comes to mind only once he's up, and he doesn't text from class |
| Restarts | Interrupted mid-act, it's back to pending and done once after the restart |
| Independent answers | The same question gets more yeses when she's close and in a good mood than when she isn't, never always; in class, she answers once she's out |
| Impossible, no regression | Kept and reported in Creator; his ordinary cognition still runs |

`test/unit/pat-relay.test.js`: only the system account can give an intention, and it reaches the Mac as a LIFE job.

## 7. Example run (from the test setup)

- **Saturday 14:05** "Ask Noémie out" is introduced. It comes to mind and wins his attention through the afternoon and
  evening.
- **Sunday 8:19** once she's awake, he texts her: "heyy Noémie, ça te dirait d'aller prendre un café samedi? 😅". The
  words came from the stand-in model in the test. Live, they're his model's.
- **8:34** she answers (in her world). He sees it at his next moment, 8:46.
- **Her answer:** **no**. Her reason, from her own state: she's still figuring out what she wants.

## 8. Limits

- **The parsing** knows six kinds of reaching out and the six simulated people. Anything else becomes a generic "talk"
  intention, or is reported.
- **Their replies are decisions plus reasons,** without words of their own yet. Wording them through the World Persona
  is the next step.
- **Readiness thresholds** (0.6 and 1, with the mandatory point at 48 waking hours) are design choices, not measured.
- **What's understood about the act:** what he wrote is stored, but the characters don't read its tone yet. Their
  answer comes from their state, not from how well he put it.
- **Text only, or in person** when he's already with them. He doesn't travel to someone just for this; the event clock
  and his own plans bring him there.

## 9. Language checks on what he sends (roadmap §58, PatOS 4.6.0 beta 4)

- **Same checks as chat:** the texts his model writes from LIFE (acting on an intention, texting a friend) now go
  through what his chat replies go through:
  - words that exist (EN, FR, Québec French, texting words);
  - no AI-style lines;
  - not too long for a text;
  - Québec French when it's French.
- **Asking someone out or making plans** must actually invite them to something: a question, plus something to do or a
  time. A bare "what's up?" fails, and that was exactly the beta 20 message to Noémie.
- **A failed check:** one rewrite, naming the problem; the better of the two is sent. The rewrite is recorded in the
  provenance.
- **Code:** `textProblems` in `life/engine.ts`.
- **Test:** in `felix-intentions.test.js`, a first try that asks nothing is rewritten, and the rewrite is what she gets.

