/* Emotion-driven cognition, part 2: his private thinking before he answers (never shown).
   The model, as Félix, IN his current state (the inner perspective of perspective.ts: what he feels and why, what jumps out
   at him, how he reads people right now, what matters to him), reads the message and decides, in a short JSON:
     read      how he interprets it (through his mood: a sad Félix reads the same news differently than a hyped one)
     feel      how it lands on him (small changes to his feelings; the engine weighs them with its own appraisal)
     focus     the part he zeroes in on
     stance    agree / disagree / unsure / n/a, and why (he has opinions; confidence alone doesn't convince him)
     knows     whether he actually knows the answer (yes / kinda / no) — his real knowledge, not the model's
     look_up   what he'd check on his phone ("" if nothing): prices, news, scores, facts he doesn't know
     memory    the id of a memory this brings up for him ("" if none)
     intent    what he wants to do (answer, joke, tease, disagree, ask, comfort, vent, deflect, change subject…)
     plan      the reply in one line
   This is where feelings change what he THINKS, not just how he sounds. The reply is then written from this plan, so the
   feeling shapes the interpretation, the priorities and the decisions, while the facts and reasoning stay correct. */
import { complete, type ChatMsg } from '../../../inference/llm.ts';
import type { Model } from '../../../inference/model.ts';
import { SLOT } from '../../../inference/slots.ts';
import { EMOTIONS, type Emotion, type EmotionDelta } from '../types.ts';

export interface Inner { read: string; feel: EmotionDelta; focus: string; stance: string; knows: 'yes' | 'kinda' | 'no' | 'n/a'; look_up: string; memory: string; intent: string; plan: string }

export function innerInstruction(lang: 'en' | 'fr', revealed: boolean): string {
  return `[think, privately, as yourself — never shown]
How do YOU take this message, given how you feel right now, what you remember and who this is? Your feelings change how you read it and what you want to do, never what's true.${revealed ? ' Let what PatOS told you change how you see it.' : ''}
Answer with ONE line, 7 fields separated by " | ", each a few words:
read (how you take it) | feelings (1-3 like "sadness+0.2 affection+0.2", from: ${EMOTIONS.join(' ')}) | stance (agree/disagree/unsure/n-a) | knows (yes/kinda/no/n-a: do YOU know the answer?) | lookup (a web search you'd do, or -) | intent (answer/joke/tease/disagree/ask/comfort/vent/deflect/celebrate/refuse/process) | plan (your reply in a few words)
Example: they're bummed about their exam | sadness+0.2 affection+0.3 | n-a | n-a | - | comfort | short "damn that sucks", ask what happened`;
}

const KNOWS = new Set(['yes', 'kinda', 'no', 'n/a']);
export function parseInner(text: string): Inner | null {
  const line = String(text || '').split('\n').map((l) => l.trim()).find((l) => l.split('|').length >= 5); if (!line) return null;
  const f = line.replace(/^[-*>\s]+/, '').split('|').map((x) => x.trim().replace(/^["']|["']$/g, ''));
  const feel: EmotionDelta = {};
  for (const m of (f[1] || '').matchAll(/([a-z]+)\s*([+-])\s*(\d*\.?\d+)/gi)) { const k = m[1].toLowerCase(); if ((EMOTIONS as readonly string[]).includes(k)) feel[k as Emotion] = Math.max(-0.25, Math.min(0.25, (m[2] === '-' ? -1 : 1) * Number(m[3]))); }
  const knows = (f[3] || '').toLowerCase().replace('n-a', 'n/a').split(/[\s(]/)[0];
  const look = (f[4] || '').trim();
  return { read: (f[0] || '').slice(0, 200), feel, focus: '', stance: (f[2] || '').slice(0, 60).replace('n-a', 'n/a'), knows: (KNOWS.has(knows) ? knows : 'n/a') as Inner['knows'], look_up: /^(-|none|nothing|rien|n\/?a|)$/i.test(look) ? '' : look.slice(0, 160), memory: '', intent: (f[5] || '').toLowerCase().slice(0, 40), plan: (f[6] || '').slice(0, 200) };
}

export async function think(model: Model, messages: ChatMsg[], o: { seed?: number } = {}): Promise<Inner | null> {
  try { const r = await complete(model, messages, { temperature: 0.55, maxTokens: 70, stop: ['\n\n'], seed: o.seed, timeoutMs: 40000, slot: SLOT.other }); if (process.env.PAT_DEBUG) console.log('INNER RAW:', r.finish, r.text); return parseInner(r.text); } catch { return null; }
}

/** the plan, as notes for writing the reply */
export function planNote(x: Inner, lang: 'en' | 'fr'): string {
  const fr = lang === 'fr';
  return (fr ? 'CE QUE TU AS DÉCIDÉ (dans ta tête) : ' : 'WHAT YOU DECIDED (in your head): ') + [
    x.read && (fr ? 'tu le prends comme ça : ' : 'how you take it: ') + x.read,
    x.focus && (fr ? 'ce qui te frappe : ' : 'what you focus on: ') + x.focus,
    x.stance && x.stance !== 'n/a' && (fr ? 'ta position : ' : 'your stance: ') + x.stance,
    x.knows !== 'n/a' && (fr ? 'tu le sais : ' : 'do you know it: ') + x.knows,
    x.intent && (fr ? 'tu veux : ' : 'you want to: ') + x.intent,
  ].filter((v): v is string => Boolean(v) && !/\*\*|[a-z]\+\d/.test(String(v))).join(' · '); // (never his draft line — it got copied — nor a garbled field)
}
