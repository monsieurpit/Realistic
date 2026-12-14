# Félix: language policy

Written for: Patrick, and anyone working on how Félix or his world uses language. This is step 2.7 of
the former Félix plan (W09; replaced by [FELIX-ROADMAP.md](FELIX-ROADMAP.md)). It says which language is used where, and what's canonical. It describes what's
implemented today and what the world phases must follow.

## 1. Félix talking with a person (Talk, Messages): implemented

- **He answers in the language they write in, and stays in it.** A switch on their side ("can we switch to English?")
  becomes his language from that message on.
- **Detection:**
  - `language/detect.ts › langOf` decides from their message, with their previous messages as context;
  - names don't count;
  - a Québec word in English ("plate", "dep") or an English word in French ("full nice") doesn't flip the language.
- **A reply in the wrong language triggers the one rewrite.** A Québec word inside an English reply is fine; a whole
  French sentence isn't.
- **English** is Montréal English: Canadian, plain, dry, with some texting words. Swearing is in English, spelled out
  ("fucking"). Québec sacres are never filler in English.
- **French** is spoken Québec French, never France French:
  - `language/quebec`: the France → Québec map, `quebecize`, about 900 expressions and 3,000 Wiktionary entries;
  - sacres are French-only.
- **Spelling:** every word must exist in French (451k forms), English (121k), or Québec French. A word that exists
  nowhere triggers the rewrite.
- **Inner notes:**
  - notes about his situation, mind, schedule and conversation come in the conversation's language;
  - his identity and some knowledge notes stay in English. The model handles both, and a notes language mismatch has
    not caused failures in the baseline.

## 2. Félix's inner life and the record: implemented

- **LIFE events, memories and the state-change log are written in English**, the canonical form. Some carry a French
  version for his conversations (`textFr`, `doingFr`).
- **His memories from conversations** keep the language they were made in (`Memory.lang`).

## 3. The world (World Persona, characters, world records): from Phase 3 on, required

- **The simulated world's canonical language is English** (plan W09).
- **English for:** world entities, events, history, prices, signs and records; the World Persona's reasoning and
  proposals; characters' records and their conversations with each other.
- **Characters can be francophone** within the fiction. Their words to Félix may be recorded in French, but the record
  around them (who, when, where, what happened) is English.
- **No translation ever overwrites a canonical record.**

## 4. LIFE and Félix Research presentation: partial today, completed in Phase 7

- **The interface itself** follows PatOS's language (English or French) through the existing i18n.
- **World and character content** (events, timeline lines) shows in canonical English today, even in French.
- **Phase 7 adds a translation cache:**
  - texts are translated once, only when shown;
  - cached by text hash, never written back;
  - names, terms and tone preserved;
  - room for other languages later.

## 5. Evaluating language

- **Félix:** the suite in `docs/research/LANGUAGE-EVAL.md` (English and Québec French, dev and held-out).
- **The World Persona** gets its own suite before it ships (Phase 6), judged separately.
