/* What a conversation leaves behind, per person (roadmap §54 continuity, §56 state → expression, §58 language; PatOS
   4.6.0 beta 16; docs/FELIX-CONVERSATION.md). No model call: notes for his reply, decided here.

     unfinished   a question he asked that they never answered before going quiet; something they said was coming up
                  for them (an exam Friday, an interview, a game) that a friend would ask about afterwards. Next time
                  it can come back ("so how'd the exam go?"), once, and only after it happened: following up on what
                  someone told you is a large part of what makes talk feel responsive (Reis & Shaver 1988; Huang et al.
                  2017 found follow-up questions in particular raise liking)
     contradictions  what they say about themselves (age, where they live, a pet, a sibling, school, work) is kept;
                  when a new statement doesn't match, he may notice, more likely the more recent and the better he
                  knows them (forgetting: a month-old detail is often gone). Noticing is a possibility, not a rule
     language     who he talks to in French and who in English: counted per person, so a first "ok" or "lol" in a new
                  conversation gets their usual language (bilinguals keep a language per relationship: Grosjean 2010)
     disclosure   how much of himself he shares right now, from trust and familiarity (social penetration: Altman &
                  Taylor 1973), how lonely he is (he wants to talk), and his mood (in a bad mood people disclose less
                  and more carefully: Forgas 2011)
     hesitation   when he's unsure (a real decision, low confidence), he can think out loud ("idk… maybe?"), instead of a
                  clean answer
   Deterministic (dice). */
import { dice } from '../cognition/core/dice.ts';

export interface Loop { id: string; kind: 'unanswered' | 'their-event'; text: string; textFr: string; at: string; due?: string; done?: string }
export interface Claim { key: string; value: string; said: string; at: string }
export interface PersonTalk { lang: { en: number; fr: number }; loops: Loop[]; claims: Record<string, Claim>; noticed: string[]; lastAt: string | null; /** (beta 19) when they first talked, and the laughs they shared (his line they laughed at; reused, it becomes theirs) */ first?: string; laughs?: Array<{ line: string; at: string; uses: number; last: string }>; lastMine?: string }
export interface LoopsState { v: 1; people: Record<string, PersonTalk> }

const WD: Record<string, number> = { sunday: 0, dimanche: 0, monday: 1, lundi: 1, tuesday: 2, mardi: 2, wednesday: 3, mercredi: 3, thursday: 4, jeudi: 4, friday: 5, vendredi: 5, saturday: 6, samedi: 6 };
const EVENT = /(?<!\p{L})(exam|test|quiz|midterm|final|interview|job interview|date|game|match|tryouts?|audition|appointment|surgery|presentation|recital|show|examen|intra|entrevue|rendez-vous|rdv|présentation|spectacle|opération|partiel)(?!\p{L})/iu;
const WHEN = /(?<!\p{L})(tomorrow|tmrw|tmr|tonight|demain|ce soir|à soir|this (?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|on (?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(?:dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)(?: prochain)?|next week|la semaine prochaine)(?!\p{L})/iu;
const MINE = /(?<!\p{L})(i have|i got|i've got|ive got|my|j'ai|mon|ma|j'ai un|j'ai une)(?!\p{L})/iu;
/** what someone says about themselves, as (key, value) */
const CLAIMS: Array<{ key: string; re: RegExp }> = [
  { key: 'age', re: /(?<!\p{L})(?:i'?m|i am|j'ai)\s+(\d{2})\s*(?:years? old|yo|y\/o|ans)(?!\p{L})/iu },
  { key: 'lives', re: /(?<!\p{L})(?:i live in|i'm from|i am from|j'habite (?:à|a|en|dans)|je reste (?:à|a|en|dans)|je viens de)\s+([\p{L}][\p{L}\- ]{2,24}?)(?=[.,!?\n]|$| and | pis | et )/iu },
  { key: 'pet', re: /(?<!\p{L})(?:i have|i got|j'ai)\s+(?:a|an|un|une)\s+(dog|cat|bird|hamster|rabbit|chien|chat|chienne|chatte|oiseau|lapin)(?!\p{L})/iu },
  { key: 'no-pet', re: /(?<!\p{L})(?:i don'?t have|i have no|j'ai pas de|j'ai aucun)\s+(?:a |any |d')?(pets?|dog|cat|animal|animaux|chien|chat)(?!\p{L})/iu },
  { key: 'sibling', re: /(?<!\p{L})(?:i have|i got|j'ai)\s+(?:a|an|un|une|two|deux|three|trois)?\s*(?:little |big |older |younger |petite? |grande? )?(sisters?|brothers?|sœurs?|soeurs?|frères?|freres?)(?!\p{L})/iu },
  { key: 'only-child', re: /(?<!\p{L})(only child|enfant unique|i don'?t have (?:any )?siblings|j'ai pas de (?:frère|soeur|sœur))(?!\p{L})/iu },
  { key: 'study', re: /(?<!\p{L})(?:i study|i'm studying|i'm in|j'étudie en|je suis en|chu en)\s+([\p{L}][\p{L}\- ]{2,24}?)(?=[.,!?\n]|$| at | à )/iu },
  { key: 'work', re: /(?<!\p{L})(?:i work at|i work for|je travaille (?:à|a|chez|pour)|je job (?:à|chez))\s+([\p{L}][\p{L}\-' ]{1,24}?)(?=[.,!?\n]|$)/iu }
];
/** pairs of claims that can't both be true */
const CLASH: Array<[string, string]> = [['pet', 'no-pet'], ['sibling', 'only-child']];
const norm = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/s$/, '').trim();

export class Loops {
  s: LoopsState;
  constructor(s: LoopsState | null) { this.s = s && s.v === 1 ? s : { v: 1, people: {} }; }
  private p(who: string): PersonTalk { return this.s.people[who] || (this.s.people[who] = { lang: { en: 0, fr: 0 }, loops: [], claims: {}, noticed: [], lastAt: null }); }

  /** their usual language with him, once there's enough to say (null: no history) */
  usual(who: string): 'en' | 'fr' | null { const l = this.s.people[who]?.lang; if (!l || l.en + l.fr < 3) return null; return l.fr > l.en * 1.5 ? 'fr' : l.en > l.fr * 1.5 ? 'en' : null; }

  /** a message from them: language, what they say about themselves (and whether it clashes), events coming up for them, and the answers to his open questions */
  heard(who: string, text: string, lang: 'en' | 'fr', now: Date): { contradiction: { before: Claim; now: Claim; noticed: boolean } | null } {
    const P = this.p(who); P.lang[lang]++; const at = now.toISOString(); if (!P.first) P.first = at;
    /* (beta 19) they laughed at what he just said: a shared laugh, kept (inside jokes start as shared laughs and become theirs with reuse: Bitterly, Brooks & Schweitzer 2017 on shared humour and closeness) */
    if (P.lastMine && P.lastAt && now.getTime() - Date.parse(P.lastAt) < 30 * 60000 && /(?<!\p{L})(lol+|lmao+|haha+|hahaha|mdr+|ptdr|😂|🤣|💀|dead|jpp|trop drôle|so funny)(?!\p{L})/iu.test(text)) { const line = P.lastMine.slice(0, 90); const L0 = P.laughs || (P.laughs = []); const same = L0.find((x) => x.line === line); if (same) { same.uses++; same.last = at; } else P.laughs = [...L0, { line, at, uses: 1, last: at }].slice(-12); } let contradiction: { before: Claim; now: Claim; noticed: boolean } | null = null;
    // (a reply after his question: the question is answered)
    if (P.lastAt && now.getTime() - Date.parse(P.lastAt) < 3 * 3600e3) for (const l of P.loops) if (l.kind === 'unanswered' && !l.done && Date.parse(l.at) >= Date.parse(P.lastAt) - 60000) l.done = at;
    for (const c of CLAIMS) { const m = c.re.exec(text); if (!m) continue; const cl: Claim = { key: c.key, value: norm(m[1]), said: text.slice(0, 120), at };
      const prev = P.claims[c.key]; const clashKey = CLASH.find((x) => x.includes(c.key)); const other = clashKey ? P.claims[clashKey[0] === c.key ? clashKey[1] : clashKey[0]] : undefined;
      const before = prev && prev.value !== cl.value && !(c.key === 'sibling') ? prev : other; // (a second sibling isn't a contradiction)
      if (before && !contradiction) { const days = (now.getTime() - Date.parse(before.at)) / 864e5; const p = 0.15 + 0.7 * Math.exp(-days / 30); contradiction = { before, now: cl, noticed: dice('contra:' + who + ':' + c.key + ':' + at) < p }; }
      P.claims[c.key] = cl; if (other && clashKey) delete P.claims[clashKey[0] === c.key ? clashKey[1] : clashKey[0]]; }
    // (something coming up for them: a friend asks after)
    const ev = EVENT.exec(text); const wh = WHEN.exec(text);
    if (ev && wh && MINE.test(text) && !/\?\s*$/.test(text.trim())) { const due = dueDate(wh[1].toLowerCase(), now); const id = 'ev:' + norm(ev[1]) + ':' + due; if (!P.loops.some((l) => l.id === id)) P.loops = [...P.loops, { id, kind: 'their-event' as const, text: 'their ' + ev[1].toLowerCase() + ' (' + wh[1] + ')', textFr: 'leur ' + ev[1].toLowerCase() + ' (' + wh[1] + ')', at, due }].slice(-12); }
    P.lastAt = at; return { contradiction };
  }
  /** his reply: a question he asked stays open until they answer */
  said(who: string, reply: string, now: Date): void { const P = this.p(who); P.lastMine = reply.trim().split('\n')[0]; const q = reply.split(/(?<=[.!?\n])\s+/).reverse().find((x) => /\?\s*$/.test(x)); if (q && q.split(/\s+/).length >= 3) P.loops = [...P.loops.filter((l) => !(l.kind === 'unanswered' && !l.done)), { id: 'q:' + now.getTime().toString(36), kind: 'unanswered' as const, text: q.trim().slice(0, 120), textFr: q.trim().slice(0, 120), at: now.toISOString() }].slice(-12); P.lastAt = now.toISOString(); }

  /** at the start of a new stretch of talk (3 h or more since): what was left open, now relevant. Marks it used. */
  open(who: string, now: Date, newStretch: boolean): Loop | null {
    const P = this.s.people[who]; if (!P || !newStretch) return null;
    const ripe = P.loops.filter((l) => !l.done && (l.kind === 'unanswered' ? now.getTime() - Date.parse(l.at) < 3 * 864e5 : !!l.due && l.due <= now.toISOString().slice(0, 10) && now.getTime() - Date.parse(l.due + 'T23:59:00Z') < 4 * 864e5));
    const pick = ripe.find((l) => l.kind === 'their-event') || ripe[0]; if (!pick) return null;
    if (dice('loop:' + pick.id + ':' + now.toISOString().slice(0, 13)) > (pick.kind === 'their-event' ? 0.85 : 0.6)) return null; // (not every time: sometimes it slips his mind)
    pick.done = now.toISOString(); return pick;
  }
  /** (beta 17) their events that have happened and he hasn't asked about (for texting first: outreach.ts) */
  due(who: string, now: Date): Loop[] { const P = this.s.people[who]; if (!P) return []; const today = new Date(now.getTime() - 5 * 3600e3).toISOString().slice(0, 10); return P.loops.filter((l) => l.kind === 'their-event' && !l.done && !!l.due && l.due < today && now.getTime() - Date.parse(l.due + 'T23:59:00Z') < 3 * 864e5); }
  /** he followed up (by text first): it's no longer open */
  done(who: string, id: string, now: Date): void { const l = this.s.people[who]?.loops.find((x) => x.id === id); if (l) l.done = now.toISOString(); }
  /** (beta 19) the history of talking with them: since when, how long since last time, and a shared laugh he could call back to (it fades unless reused) */
  history(who: string, now: Date): { since: string | null; months: number; gapDays: number | null; laugh: string | null } {
    const P = this.s.people[who]; if (!P) return { since: null, months: 0, gapDays: null, laugh: null }; const months = P.first ? Math.floor((now.getTime() - Date.parse(P.first)) / 864e5 / 30) : 0; const gap = P.lastAt ? Math.floor((now.getTime() - Date.parse(P.lastAt)) / 864e5) : null;
    const live = (P.laughs || []).filter((x) => (now.getTime() - Date.parse(x.last)) / 864e5 < 60 * (1 + x.uses)); const pick = live.length && dice('laugh:' + who + ':' + now.toISOString().slice(0, 13)) < 0.15 ? live.sort((a, b) => b.uses - a.uses)[0] : null;
    return { since: P.first ? P.first.slice(0, 7) : null, months, gapDays: gap, laugh: pick ? pick.line : null };
  }
  view(who: string): Record<string, unknown> { const P = this.s.people[who]; return P ? { usual: this.usual(who), open: P.loops.filter((l) => !l.done).map((l) => l.text), claims: Object.values(P.claims).map((c) => c.key + ': ' + c.value) } : {}; }
}

/** the day an event they mentioned falls on (YYYY-MM-DD, Montréal-ish: the UTC date of noon local) */
export function dueDate(w: string, now: Date): string {
  const day = new Date(now.getTime() - 5 * 3600e3); const d0 = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12));
  const add = (n: number): string => new Date(d0.getTime() + n * 864e5).toISOString().slice(0, 10);
  if (/tonight|ce soir|à soir/.test(w)) return add(0); if (/tomorrow|tmrw|tmr|demain/.test(w)) return add(1); if (/next week|semaine prochaine/.test(w)) return add(7);
  const k = Object.keys(WD).find((x) => w.includes(x)); if (k) { const diff = (WD[k] - d0.getUTCDay() + 7) % 7 || 7; return add(diff); } return add(1);
}

/** how much of himself he shares right now, and whether he hesitates (from trust, familiarity, loneliness, mood, confidence) */
export function expression(o: { trust: number; familiarity: number; loneliness: number; valence: number; confidence: number; uncertainty: number; decision: boolean }): { disclose: 'little' | 'some' | 'a lot'; hesitate: boolean; score: number } {
  const score = Math.round((0.15 + o.trust * 0.45 + o.familiarity * 0.25 + o.loneliness * 0.2 + Math.min(0, o.valence) * 0.25 + Math.max(0, o.valence) * 0.1) * 1000) / 1000;
  return { disclose: score >= 0.6 ? 'a lot' : score >= 0.38 ? 'some' : 'little', hesitate: o.decision && (o.confidence < 0.4 || o.uncertainty > 0.4), score };
}
