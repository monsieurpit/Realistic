/* Memory evolution: after he answers, what just became part of his life.
     1. identify  what in this exchange is worth remembering (a fact about his life he just established, a plan, an opinion,
                  something the person told him about themselves, something that moved him)
     2. extract   as short first-person memories, with when it happened (resolved to a date: chronology.ts), who, where,
                  how it felt, how much it matters
     3. connect   to the related memories he already has (given to the model with their ids), and
     4. decide    new / the same thing again (just remembered) / an update (supersedes) / a contradiction of something
                  established (refused, and he's reminded to correct himself next time)
   Done by the model in one short JSON pass AFTER the reply was sent (no wait for the person), with Nexus AI's self-diary
   patterns (v2/selfDiary.ts: "i'm eating…", "i just watched…") as the fallback when the JSON isn't usable. */
import { complete, parseJson, type ChatMsg } from '../../../inference/llm.ts';
import { SLOT } from '../../../inference/slots.ts';
import type { Model } from '../../../inference/model.ts';
import { resolveWhen } from './chronology.ts';
import { peopleIn } from './retrieval.ts';
import { overlap } from '../emotion/appraisal.ts';
import { newId } from './store.ts';
import { EMOTIONS, type Emotion, type EmotionDelta, type Memory, type MemoryKind, type Lang } from '../types.ts';

export interface Extracted {
  self: Array<{ summary: string; when?: string; kind?: string; people?: string[]; places?: string[]; tags?: string[]; importance?: number; feelings?: Record<string, number>; same_as?: string; updates?: string; contradicts?: string }>;
  them: Array<{ summary: string; importance?: number; when?: string }>;
  relationship?: { warmth?: number; inside_joke?: string; note?: string };
}

const KINDS: MemoryKind[] = ['daily', 'life-event', 'plan', 'opinion', 'preference', 'emotional', 'relationship', 'fact', 'conversation', 'knowledge'];

/** the diary task, as a continuation of the very conversation he just answered (the same prompt, so llama.cpp reuses it) */
export function extractionTask(related: Memory[], name: string, todayLabel: string, realDay: string[] = []): string {
  const rel = related.slice(0, 10).map((m) => `${m.id}: ${m.summary.slice(0, 120)}`).join('\n') || '(none)';
  const who = name || 'the person';
  return `[out of character now: you are keeping Félix's diary. Today is ${todayLabel} (Montréal).]
Memories he already has that may be related:
${rel}
${realDay.length ? `What really happened in his life today (already recorded: don't record it again, and never record anything that contradicts it): ${realDay.join('; ')}\n` : ''}From the last exchange only (their message and his reply), write SHORT JSON, nothing invented:
{"self": [things Félix just said about HIS life that are now true for him (what he did, is doing, will do, a new opinion or taste, a plan): {"summary": "first person, specific, under 25 words", "when": "his words (yesterday, tonight, on Saturday) or \\"\\"", "kind": "daily|life-event|plan|opinion|preference|emotional|relationship|fact", "people": [], "importance": 0.1-0.9, "feelings": {"happiness": 0.4}, "same_as" or "updates" or "contradicts": "an id above, when it matches one"}],
 "them": [facts ${who} told about THEIR life: {"summary": "${who} …", "importance": 0.1-0.9, "when": ""}],
 "relationship": {"warmth": -1 to 1, "inside_joke": ""}}
"when": when it HAPPENS — if they asked about tomorrow / Saturday / last night, that's the time. Never about this chat itself (who's texting, what they asked, testing). One memory per separate thing, in English, first person ("I carried Biscuit up the stairs"), never a summary of the whole chat. Nothing he already has (above) or that was already true before this exchange. Jokes, questions and hypotheticals are not facts. Empty lists when there's nothing. Compact JSON on one line, only fields you need.`;
}

/** is there anything in this exchange that COULD be a new fact? (skips the diary pass for "lol" / "nice") */
export function worthReflecting(theirs: string, mine: string): boolean {
  const t = (theirs + ' \n ' + mine).toLowerCase().replace(/’/g, "'");
  if (mine.split(/\s+/).length < 5 && theirs.split(/\s+/).length < 5) return false;
  return /\b(i|i'm|im|i've|i'll|my|me|we|j'ai|je|j'|chu|mon|ma|mes|on a|on va|i think|i like|i love|i hate|j'aime|j'haïs|je pense|yesterday|today|tonight|tomorrow|hier|demain|à soir|ce soir|weekend|fin de semaine|went|got|bought|watched|played|going to|gonna|will|plan|allé|acheté|regardé|joué|va|vais)\b/.test(t);
}

export async function extract(model: Model, conversation: ChatMsg[], mine: string, related: Memory[], name: string, todayLabel: string, signal?: AbortSignal, realDay: string[] = []): Promise<Extracted | null> {
  try {
    const r = await complete(model, [...conversation, { role: 'assistant', content: mine.slice(0, 1500) }, { role: 'user', content: extractionTask(related, name, todayLabel, realDay) }], { temperature: 0.1, maxTokens: 220, json: true, timeoutMs: 45000, signal, slot: SLOT.other });
    if (process.env.PAT_DEBUG) console.log('DIARY RAW:', r.finish, r.text.slice(0, 600));
    const j = parseJson<Extracted>(r.text); if (!j) return null;
    return { self: Array.isArray(j.self) ? j.self.filter((x) => x && typeof x.summary === 'string' && x.summary.length > 6) : [], them: Array.isArray(j.them) ? j.them.filter((x) => x && typeof x.summary === 'string' && x.summary.length > 6) : [], relationship: j.relationship };
  } catch { return null; }
}

/* ---------- the fallback: Nexus AI's self-diary patterns, in English and Québec French ---------- */
const CLAIM_EN = /\b(?:i'?m|im|i\s+am)\s+(?:just\s+|currently\s+|literally\s+)?((?:eating|having|drinking|watching|playing|gaming|at|in\s+the|on\s+the|driving|walking|cooking|making|chilling|lying|sitting|heading|stuck|working|studying|doing)\b[^.!?\n,]{3,60})|\bi\s+(?:just\s+)?((?:had|ate|got|went|watched|played|bought|finished|woke\s+up|made|saw|visited|tried|met|started|lost|won|broke|fixed)\b[^.!?\n,]{3,60})/gi;
const CLAIM_FR = /\b(?:chu|je suis|j'suis)\s+(?:en train de\s+)?((?:en train|au|à la|chez|dans|sur|en)\b[^.!?\n,]{3,60})|\bj'(?:ai|viens de)\s+((?:mang|bu|regard|jou|achet|fini|vu|été|fait|essay|rencontr|commenc|perdu|gagn|cass|répar|pass)\w*\b[^.!?\n,]{3,60})/gi;
const NOT_A_FACT = /\b(you|u|ur|your|tu|toi|ton|ta|if|would|wanna|could|should|si|pourrais|devrais|like a|comme un|pretend|imagine|joking|jk|lol jk)\b/i;
export function fallbackClaims(mine: string): string[] {
  const out: string[] = [];
  for (const re of [CLAIM_EN, CLAIM_FR]) for (const m of String(mine || '').matchAll(re)) {
    const full = m[0].trim().replace(/\s+(?:rn|tho|lol|lmao|bro|fr|ngl|là|genre)\b.*$/i, '');
    if (full.split(/\s+/).length >= 3 && !NOT_A_FACT.test(m[1] || m[2] || '')) out.push(full.charAt(0).toUpperCase() + full.slice(1));
  }
  return [...new Set(out)].slice(0, 3);
}

/* ---------- turning what was extracted into memories ---------- */
export interface Decision { action: 'add' | 'same' | 'update' | 'conflict'; memory?: Memory; target?: string; note?: string }

const cleanFeel = (f: Record<string, number> | undefined): EmotionDelta => {
  const out: EmotionDelta = {}; for (const [k, v] of Object.entries(f || {})) if ((EMOTIONS as readonly string[]).includes(k) && Number.isFinite(+v)) out[k as Emotion] = Math.max(0, Math.min(1, +v)); return out;
};
const VAL: Partial<Record<Emotion, number>> = { happiness: 1, excitement: 0.8, amusement: 0.7, pride: 0.7, affection: 0.6, relief: 0.6, hope: 0.5, gratitude: 0.6, sadness: -1, anger: -0.8, frustration: -0.6, anxiety: -0.6, disappointment: -0.7, embarrassment: -0.5, fear: -0.7, loneliness: -0.6, irritation: -0.5, guilt: -0.5, shame: -0.7 };
export const valenceOfFeelings = (f: EmotionDelta): number => { let s = 0, w = 0; for (const [k, v] of Object.entries(f) as Array<[Emotion, number]>) { s += (VAL[k] || 0) * v; w += v; } return w ? Math.max(-1, Math.min(1, s / w)) : 0; };

export interface DecideContext { now: Date; lang: Lang; who: string | null; conversation?: string; existing: Memory[]; /** their message (its time words count when his reply has none) */ theirs?: string }

export function decide(x: Extracted, cx: DecideContext): Decision[] {
  const out: Decision[] = []; const byId = new Map(cx.existing.map((m) => [m.id, m]));
  for (const f of x.self.slice(0, 5)) {
    const summary = f.summary.trim().slice(0, 300);
    const target = (f.same_as && byId.get(f.same_as)) || cx.existing.find((m) => m.scope === 'self' && overlap(m.summary, summary) >= 0.75);
    if (target && !f.updates && !f.contradicts) { out.push({ action: 'same', target: target.id }); continue; }
    const conflict = f.contradicts && byId.get(f.contradicts);
    // a contradiction of something important he established (his family, his past): his history wins, he'll fix it
    if (conflict && (conflict.source === 'seed' || conflict.importance >= 0.6)) { out.push({ action: 'conflict', target: conflict.id, note: `You just said "${summary}", but that's not true: ${conflict.summary}. If it comes up, correct yourself naturally.` }); continue; }
    const theirWhen = cx.theirs ? resolveWhen(cx.theirs, cx.now) : null;
    let when = (f.when && resolveWhen(f.when, cx.now)) || resolveWhen(summary, cx.now) || theirWhen || { start: cx.now.toISOString(), precision: 'time' as const };
    // ("what are you doing tomorrow?" → "coding" said for tonight: the question's day wins)
    if (theirWhen && theirWhen.precision !== 'time' && when.precision === 'time') when = theirWhen;
    if (/\b(texting|asked (?:me|a)|testing|this (?:chat|conversation)|first time talking)\b/i.test(summary)) continue;
    const kind: MemoryKind = KINDS.includes(f.kind as MemoryKind) ? f.kind as MemoryKind : ('future' in when && when.future ? 'plan' : 'daily');
    const feelings = cleanFeel(f.feelings);
    const ids = Array.from(new Set([...peopleIn(summary + ' ' + (f.people || []).join(' '))]));
    const m: Memory = {
      id: newId('m'), kind: 'future' in when && when.future && kind === 'daily' ? 'plan' : kind, summary, lang: cx.lang,
      when: { start: when.start, precision: when.precision, approximate: when.approximate, age: when.age }, recordedAt: cx.now.toISOString(), source: 'self',
      people: ids.length ? ids : (f.people || []).slice(0, 5).map((p) => String(p).slice(0, 40)), places: (f.places || []).slice(0, 4).map((p) => String(p).slice(0, 60)), tags: (f.tags || []).slice(0, 5).map((t) => String(t).toLowerCase().slice(0, 30)),
      importance: Math.max(0.05, Math.min(0.95, Number(f.importance) || 0.25)), feelings, valence: valenceOfFeelings(feelings), vividness: 0.9, links: [], status: 'active', scope: 'self', conversation: cx.conversation, confidence: 0.9, recalls: 0
    };
    const upd = f.updates && byId.get(f.updates);
    if (upd) out.push({ action: 'update', target: upd.id, memory: m });
    else out.push({ action: 'add', memory: m });
  }
  if (cx.who) for (const f of x.them.slice(0, 4)) {
    const summary = f.summary.trim().slice(0, 300);
    if (/\b(asked|is texting|testing|curious about|wants to know|question)\b/i.test(summary)) continue; // (what they asked isn't a fact about their life)
    if (cx.existing.some((m) => m.scope === 'user:' + cx.who && overlap(m.summary, summary) >= 0.7)) continue;
    const when = resolveWhen(summary, cx.now) || (f.when && resolveWhen(f.when, cx.now)) || (cx.theirs && resolveWhen(cx.theirs, cx.now)) || { start: cx.now.toISOString(), precision: 'time' as const };
    out.push({ action: 'add', memory: { id: newId('u'), kind: 'fact', summary, lang: cx.lang, when: { start: when.start, precision: when.precision }, recordedAt: cx.now.toISOString(), source: 'user', people: [], places: [], tags: [], importance: Math.max(0.1, Math.min(0.9, Number(f.importance) || 0.4)), feelings: {}, valence: 0, vividness: 0.85, links: [], status: 'active', scope: 'user:' + cx.who, conversation: cx.conversation, confidence: 0.8, recalls: 0 } });
  }
  return out;
}
