/* How a character texts Félix back (roadmap §5, §7, §78.1; docs/FELIX-SOCIAL.md §9). Two separate steps:

     the decision   theirs, from their own state (social/characters.ts): whether they answer at all or leave it on read
                    (closeness, mood, how reliable they are, how many of his texts are already waiting), when (once
                    they're free and awake, sooner if they're impulsive), whether they mention why it took a while
                    (warm people explain more), and the tone (mood, closeness). Deterministic (the world's dice)
     the words      written by the World Persona (it runs the other characters, never Félix's mind), from their profile,
                    what they were doing, how they are with him and their memories of him, at a live moment and within
                    its budget. Without the model, nothing is invented: LIFE records what they did ("Noémie answered,
                    after her rehearsal"), not a made-up quote.
   This replaced fixed lines ("omg sorry I fell asleep", "lol yesss, you coming saturday?") that came back every time. */
import { dice } from '../cognition/core/dice.ts';
import { complete } from '../../../inference/llm.ts';
import { SLOT } from '../../../inference/slots.ts';
import type { Model } from '../../../inference/model.ts';
import { CHARACTERS, type CharacterId, type CharacterState } from './characters.ts';
import { whenFree } from './respond.ts';

export interface ReplyDecision {
  replies: boolean; replyAt: string;
  /** what they were doing when he texted (the true reason for a delay) */
  was: string; delayMin: number;
  /** whether they mention why it took a while */
  explains: boolean;
  tone: 'warm' | 'neutral' | 'short';
  reasons: string[];
}
const sig = (x: number): number => 1 / (1 + Math.exp(-x));

/** their decision, from their state (nothing about Félix's intentions or mind enters it) */
export function decideReply(id: CharacterId, s: CharacterState, at: Date, o: { key: string; unanswered: number; cares?: number }): ReplyDecision {
  const def = CHARACTERS.find((c) => c.id === id)!; const p = def.personality; const w = def.where(at); const reasons: string[] = [];
  const pAnswer = sig((s.closeness - 0.35) * 4 + (s.mood - 0.5) * 1.5 + (p.reliability - 0.5) * 2 - o.unanswered * 1.0 + 1 + ((o.cares ?? 0.65) - 0.65) * 1.5); // (§78.1: if they've come to think he doesn't care, less eager) // (a second and third text with no answer yet: less and less likely to get one)
  if (o.unanswered > 0) reasons.push(o.unanswered + ' of his texts already waiting');
  if (s.mood < 0.4) reasons.push('in a bad mood');
  const replies = dice(o.key + ':answers') < pAnswer;
  const at2 = w.busy || w.asleep ? whenFree(id, at, p.impulsive, o.key) : new Date(at.getTime() + Math.round((2 + (1 - p.impulsive) * 20 * dice(o.key + ':lag')) * 60000));
  const delayMin = Math.round((at2.getTime() - at.getTime()) / 60000);
  if (w.busy || w.asleep) reasons.push('was ' + w.doing);
  const explains = replies && delayMin >= 60 && dice(o.key + ':explains') < p.warmth * 0.8;
  const warmth = (s.closeness + s.mood + p.warmth) / 3; const tone = warmth > 0.62 ? 'warm' : warmth > 0.45 ? 'neutral' : 'short';
  return { replies, replyAt: at2.toISOString(), was: w.doing, delayMin, explains, tone, reasons };
}

/** the World Persona's voice for a character: their words for a reply already decided */
export const CHARACTER_SYSTEM = 'You voice a character in a long-running simulation of Montréal, late 2026, for the world that runs the other people in it. You write ONE text message from that character to their friend Félix (from Verdun, in his last year of cégep), the way that person texts: short, casual, their own words and language. You only write the words of what was already decided (whether they explain a delay, the tone). Never narrate, never add actions, never write for Félix. Output only the text message.';
export async function wordReply(model: Model, id: CharacterId, s: CharacterState, d: ReplyDecision, signal?: AbortSignal, convo: { his?: string | null; thread?: Array<{ from: 'felix' | 'them'; text: string }> } = {}): Promise<string | null> {
  const def = CHARACTERS.find((c) => c.id === id)!; const p = def.personality;
  const how = s.closeness > 0.7 ? 'close friends' : s.closeness > 0.45 ? 'friendly, not very close' : 'a bit distant';
  const memories = s.memories.slice(-3).map((m) => m.what).join('; ');
  const user = 'Character: ' + def.name + '. Personality: ' + (p.warmth > 0.7 ? 'warm' : p.warmth < 0.5 ? 'reserved' : 'friendly') + ', ' + (p.impulsive > 0.7 ? 'impulsive' : 'measured') + ', ' + (p.openness > 0.7 ? 'open' : 'private') + '. What matters to them: ' + def.goals.join('; ') + '.\nWith Félix: ' + how + '.' + (memories ? ' Recently between them: ' + memories + '.' : '') + '\nFélix texted them; they were ' + d.was + (d.delayMin >= 60 ? ' and are answering about ' + (d.delayMin >= 120 ? Math.round(d.delayMin / 60) + ' hours' : 'an hour') + ' later' : '') + '.\n' + (d.explains ? 'They mention why they took a while, in their own words.' : 'They don\'t explain any delay.') + ' Tone: ' + d.tone + '.' + ((convo.thread || []).length ? '\nTheir last texts (oldest first):\n' + convo.thread!.slice(-6).map((l) => (l.from === 'felix' ? 'Félix: ' : def.name + ': ') + l.text).join('\n') : '') + (convo.his ? '\nFélix\'s text they\'re answering: "' + convo.his + '". Answer what he actually wrote, the way they see it.' : '');
  try {
    const r = await complete(model, [{ role: 'system', content: CHARACTER_SYSTEM }, { role: 'user', content: user }], { temperature: 0.9, maxTokens: 60, slot: SLOT.other, timeoutMs: 30000, signal });
    const t = String(r.text || '').trim().replace(/^["“«]\s*|\s*["”»]$/g, '').split('\n')[0].slice(0, 220);
    return t || null;
  } catch { return null; }
}

/** (§78.1) the World Persona's words for a character's own invitation, from their state (decided by them: social/minds.ts) */
export async function wordInvite(model: Model, id: CharacterId, s: CharacterState, about: string, thread: Array<{ from: 'felix' | 'them'; text: string }>, signal?: AbortSignal): Promise<string | null> {
  const def = CHARACTERS.find((c) => c.id === id)!; const how = s.closeness > 0.7 ? 'close friends' : s.closeness > 0.45 ? 'friendly' : 'a bit distant';
  const user = 'Character: ' + def.name + '. What matters to them: ' + def.goals.join('; ') + '.\nWith Félix: ' + how + '.' + (thread.length ? '\nTheir last texts (oldest first):\n' + thread.slice(-4).map((l) => (l.from === 'felix' ? 'Félix: ' : def.name + ': ') + l.text).join('\n') : '') + '\nThey\'re texting him first, to ask him: ' + about + '.';
  try { const r = await complete(model, [{ role: 'system', content: CHARACTER_SYSTEM }, { role: 'user', content: user }], { temperature: 0.9, maxTokens: 60, slot: SLOT.other, timeoutMs: 30000, signal }); const t = String(r.text || '').trim().replace(/^["“«]\s*|\s*["”»]$/g, '').split('\n')[0].slice(0, 220); return t || null; } catch { return null; }
}

