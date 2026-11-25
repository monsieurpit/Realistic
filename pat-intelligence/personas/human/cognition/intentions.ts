/* Intentions introduced from outside (docs/FELIX-INTENTIONS.md). Patrick, through the PatOS system account, decides WHAT
   Félix will eventually do ("ask Noémie out", "apologize to someone"); Félix's own cognition decides HOW and WHEN.

   Two records, kept apart on purpose:
     the intention    what his cognition holds: a goal ("ask Noémie out"), who it's about, how it develops, when it's
                      acted on, what came of it. Nothing in it says where it came from: to him it's one of his own
                      intentions, and that's all his model ever sees (a test checks every prompt)
     the provenance   private research record (life.db › intention_provenance): the original request, its source, when it
                      was introduced, and every step after (entered cognition, considered, attempts, failures, the act,
                      the answer). Never in his notes, his prompts, or LIFE's ordinary views; in the Creator view only.
   Research rule: contents and acts that come from an introduced intention are never counted as spontaneous thought or
   autonomous initiative (`externalRefs`).

   Lifecycle (status):
     introduced → pending   it reaches his mind at his next waking moment (not while he sleeps)
     pending                a thought in his working memory and a content in his workspace; when it wins, it bears on his
                            plans (the planning processor); readiness grows with time (it's mandatory: within about two
                            days of waking time he does it at the first real opportunity)
     executing              he's acting on it (his model writes his own words, from his situation; written before the
                            act so a restart can't make him do it twice)
     awaiting               he did it; the other person's answer comes when THEY'd answer (their own decision)
     done                   he got the answer and lived its consequences
     impossible             it can't happen as asked (someone his world doesn't simulate): kept and reported, never dropped */
import type { Topic } from './core/types.ts';
import type { CharacterId } from '../social/characters.ts';
import type { ReachKind, Answer } from '../social/respond.ts';

export type IntentStatus = 'pending' | 'executing' | 'awaiting' | 'done' | 'impossible';
export interface Intention {
  id: string; kind: ReachKind;
  /** who it's about (null: he chooses, e.g. "apologize to someone") */
  target: CharacterId | null;
  /** what he means to do, as he'd think it (second person for his prompts; third person for his workspace) */
  goal: string; goalFr: string;
  status: IntentStatus;
  /** when it reached his mind (null: not yet: he was asleep) */
  enteredAt: string | null;
  /** how many times it won his attention, and his own thoughts about it (written by his model, when it ran) */
  considered: number; thoughts: Array<{ at: string; text: string }>;
  attempts: number;
  act?: { at: string; channel: 'text' | 'in person'; with: CharacterId; message: string; attempt: number };
  answer?: Answer & { text: string | null; delivered: boolean; at?: string };
  problem?: string;
}
export interface IntentionsState { v: 1; items: Intention[] }

/** the hours of waking life after which it happens at the first real opportunity, whatever he feels */
export const MANDATORY_HOURS = 48;

const NAMES: Array<[RegExp, CharacterId]> = [[/\bno[ée]mie\b/i, 'noemie'], [/\bjay\b/i, 'jay'], [/\bamira\b/i, 'amira'], [/\b(mom|mother|maman|m[èe]re|ta m[èe]re|your mom)\b/i, 'mom'], [/\b(dad|father|papa|p[èe]re|ton p[èe]re|your dad)\b/i, 'dad'], [/\b(chlo[ée]|sister|s(?:oe|œ)ur)\b/i, 'chloe']];
const DISPLAY: Record<CharacterId, string> = { noemie: 'Noémie', jay: 'Jay', amira: 'Amira', mom: 'your mom', dad: 'your dad', chloe: 'Chloé' };
const DISPLAY3: Record<CharacterId, string> = { noemie: 'Noémie', jay: 'Jay', amira: 'Amira', mom: 'his mom', dad: 'his dad', chloe: 'Chloé' };
const DISPLAY_FR: Record<CharacterId, string> = { noemie: 'Noémie', jay: 'Jay', amira: 'Amira', mom: 'sa mère', dad: 'son père', chloe: 'Chloé' };
/** people his world knows about but doesn't simulate as characters (asking for them is reported, not faked) */
const KNOWN_ONLY = /\b(kevin|priya|olivier|karim|maude|nana|grand-?maman|lise|biscuit)\b/i;

/** strip how a request is phrased to Patrick's side ("I want you to…", "can you…", "PatOS…"): only the goal remains */
export function cleanRequest(text: string): string {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  t = t.replace(/\b(patrick|patos|the system( account)?|le compte système)\b[,:]?\s*/gi, '');
  t = t.replace(/^(félix|felix)[,:]?\s*/i, '').replace(/^(please|stp|svp|s'il te plaît|s'il vous plaît)[,:]?\s*/i, '');
  t = t.replace(/^(i want you to|i'd like you to|i need you to|you should|you have to|you must|can you|could you|go and|je veux que tu|j'aimerais que tu|tu dois|tu devrais|peux-tu|pourrais-tu|va)\s+/i, '');
  t = t.replace(/[.!?]+$/, '').trim();
  return t ? t.charAt(0).toLowerCase() + t.slice(1) : '';
}

/** what the request asks for: the kind of reaching out, who, and the goal in his terms */
export function parseRequest(text: string): { kind: ReachKind; target: CharacterId | null; goal: string; goalFr: string; problem?: string; who: 'named' | 'chosen' } {
  const t = cleanRequest(text); const low = t.toLowerCase();
  const named = NAMES.find(([re]) => re.test(low)); let target: CharacterId | null = named ? named[1] : null;
  const group = /\b(friends|chums|amis|my friends|tes amis|your friends|la gang)\b/i.test(low); const someone = /\b(someone|somebody|quelqu'un)\b/i.test(low);
  const kind: ReachKind = /\b(ask .* out|out on a date|date with|inviter .* (?:à )?sortir|demander .* (?:de )?sortir)\b/i.test(low) ? 'ask_out'
    : /\b(apologi[sz]e|say sorry|s'excuser|t'excuser|excuse-toi)\b/i.test(low) ? 'apologize'
    : /\b(make plans|plan something|hang out|faire des plans|organiser|planifier)\b/i.test(low) ? 'plan'
    : /^(ask|demande|demander)\b/i.test(low) ? 'ask'
    : /^(tell|dis|dire|raconte|raconter|let .* know)\b/i.test(low) ? 'tell' : 'talk';
  if (!target && !group && !someone && KNOWN_ONLY.test(low)) return { kind, target: null, goal: t, goalFr: t, problem: 'the person isn\'t simulated in his world (only mentioned in his profile)', who: 'named' };
  if (!target && !group && !someone) return { kind, target: null, goal: t, goalFr: t, problem: 'no one in his world could be identified in the request', who: 'named' };
  const who: 'named' | 'chosen' = target ? 'named' : 'chosen';
  // the goal, as he'd hold it (his own pronouns: "your dad" stays "your dad" in his prompts)
  const goal = t.replace(/\byour\b/gi, 'your');
  const fr: Record<ReachKind, string> = { ask_out: 'inviter ' + (target ? DISPLAY_FR[target] : 'quelqu\'un') + ' à sortir', apologize: 's\'excuser auprès de ' + (target ? DISPLAY_FR[target] : 'quelqu\'un'), plan: 'faire des plans avec ' + (target ? DISPLAY_FR[target] : 'ses chums'), ask: t, tell: t, talk: 'aller parler à ' + (target ? DISPLAY_FR[target] : 'quelqu\'un') };
  void group;
  return { kind, target, goal, goalFr: /[àâçéèêëîïôûùüÿœ]|\b(le|la|les|de|du|ton|ta|tes)\b/i.test(t) ? t : fr[kind], who };
}

/** in his workspace and working memory (third person, like his other contents) */
export function thoughtOf(i: Intention): { text: string; textFr: string; topic: Topic } {
  const g = i.goal.replace(/\byour\b/gi, 'his').replace(/\byou\b/gi, 'him');
  const topic: Topic = i.target === 'noemie' ? 'noemie' : i.target === 'mom' || i.target === 'dad' || i.target === 'chloe' ? 'family' : 'friends';
  return { text: 'Keeps thinking he should ' + g, textFr: 'Se dit qu\'il devrait ' + i.goalFr.replace(/^(tu|je)\s+/i, ''), topic };
}
export const display = (id: CharacterId, person: 2 | 3 = 2): string => (person === 2 ? DISPLAY[id] : DISPLAY3[id]);

/** how ready he is to act now (0–1+): it grows with waking time since it reached his mind; his nerve (his self-view in
 *  that domain, how close they are) brings it forward, his anxiety holds it back; ≥ 1 is the mandatory point */
export function readiness(i: Intention, now: Date, o: { nerve: number; closeness: number; anxiety: number }): number {
  if (!i.enteredAt) return 0;
  const h = (now.getTime() - Date.parse(i.enteredAt)) / 3600e3; const urgency = h / MANDATORY_HOURS;
  return Math.round((urgency + 0.35 * o.nerve + 0.25 * o.closeness - 0.3 * o.anxiety + 0.1 * Math.min(3, i.considered)) * 100) / 100;
}

/** the research rule: refs of everything that came from introduced intentions (never spontaneous, never autonomous) */
export function externalRefs(s: IntentionsState): Set<string> { return new Set(s.items.flatMap((i) => ['intent:' + i.id, ...(i.act ? ['intent-act:' + i.id] : [])])); }
