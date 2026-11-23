// Open mode — should he reply at all? (Patrick, 2026-10-19: "Josh was asking who's at school tomorrow to me and he
// answered!" → "make the AI analyse if he should answer or not"). Code catches pings, replies and names
// (nexusOpenModeService.js on the bot, humanEngine.addressedToSomeoneElse here); THIS reads the chat like a person and
// decides REPLY / SKIP before anything is written: a question for the humans about their real lives, two people talking,
// something a member would just let go → SKIP. One short call (one word out), only in open mode. If it fails, he stays
// silent — never a guess in someone else's conversation.
import * as localLlmClient from '../localLlmClient';

const SYSTEM = `You decide whether Nexus should reply to a message in a Discord group chat. Nexus is a member of the chat: an AI with a persona (a guy from Montréal — no school, no job, he isn't in the members' real lives). Nobody said his name. Answer with ONE word: REPLY or SKIP.
REPLY when:
- it's said to Nexus (he spoke just before and they're answering him, or "you/u" clearly means him),
- it's said to the whole room in a way any member could jump in: an opinion, a hot take, banter, a joke, "X or Y?", a general question anyone could answer, someone sharing news with everyone.
SKIP when:
- it's aimed at a specific person (by name, or continuing a talk between two other people),
- it's about the humans' own real-life plans or places Nexus isn't part of (who's at school tomorrow, who's coming over, are we meeting up, did you do the homework),
- it's a private or personal matter between other people,
- a normal member would just let it go,
- understanding it needs something Nexus didn't see: what "that / this / it / he / she / they" refers to, an earlier conversation, a picture, a link, a game or a voice chat he wasn't in, an inside joke (2026-10-25, Patrick: "he answers even to things he doesn't have context"),
- it's a short reaction ("lol", "fr", "same", "true", "W") to someone else.
DEFAULT IS SKIP. Only say REPLY when it is clearly for him or clearly open to the whole room AND he fully understands it on its own. When unsure → SKIP.`

export interface RoomLine {
  name: string;
  text: string;
  isNexus?: boolean;
}
export interface OpenSignals { inConversation?: boolean; needsContext?: boolean; tiny?: boolean; othersTalking?: boolean }

// The open-mode SPECIALIST (2026-10-25, Patrick: "I don't want a % that he answers, I want a specialist that analyses the
// messages"). No dice: it reads the chat, gets the signals code computed (is he in this conversation, does the line point at
// something he didn't see, are two other people mid-conversation), thinks in ONE line, then decides. Default SKIP.
export const SPECIALIST_SYSTEM = `You are the part of Nexus that reads a Discord group chat and decides whether Nexus should jump in. Nexus is a member: a crude, funny Montréal guy (an AI) — Barça, F1, cars, gaming, banter, roasts. He is not in the members' real lives (no school, no job, no meetups).
Think like a real member deciding whether to type something. Answer in exactly 2 lines:
WHY: <one short reason: who it's for, whether Nexus understands it on its own, whether a member would jump in>
DECISION: REPLY or SKIP

REPLY only if ALL are true:
1. it's for him (he's in this conversation and they're answering him, or "you/u/nexus" means him) OR it's open to the whole room (a hot take, banter, a joke, "X or Y?", a question anyone can answer, someone announcing their news to everyone — "i got a job guys", "chat is dead" is an invitation —, roast battle, football/F1/cars/gaming talk);
2. he fully understands it from what he can see (no "that/this/he" pointing at something he didn't see, no picture/voice chat/game he wasn't in, no inside joke);
3. a normal member would actually say something, and he has something worth saying.
SKIP when it's aimed at a specific person, two other people are talking (even about football — he walked in late; if WHAT CODE NOTICED says others are talking among themselves and the line doesn't name him: SKIP), it's about their school / homework / work / real-life plans (he isn't in those), it's about their real-life plans, it's a reaction ("lol", "fr", "same") to someone else, it's private, or you're unsure. DEFAULT IS SKIP. Any topic can be open to the room (not only his interests) — what matters is who it's for and whether he understands it.
EXAMPLES:
josh↔sam talking about last night's match, then kai: "honestly best game this season" → WHY: josh and sam are mid-conversation, he walked in late. DECISION: SKIP
josh: "i just got a new job guys" → WHY: news announced to everyone, any member would say congrats. DECISION: REPLY
sam: "school is so boring" → kai: "fr" → WHY: a reaction to sam, nothing for him. DECISION: SKIP
Nexus: "olise is the best rn" → kai: "lol true" → WHY: they're answering him. DECISION: REPLY
kai: "did u do the maths homework" → WHY: their real-life school stuff, not his. DECISION: SKIP
kai: "chat is dead" → WHY: an invitation to anyone. DECISION: REPLY`;

export function specialistPrompt(text: string, speaker: string, room: RoomLine[] = [], sig: OpenSignals = {}): string {
  const lines = room.slice(-8).map((m) => `${m.isNexus ? 'Nexus' : m.name}: ${m.text.slice(0, 160)}`).join('\n');
  const facts = [
    sig.inConversation ? 'Nexus spoke in the last 2 minutes — he IS in this conversation.' : 'Nexus has not been part of this conversation.',
    sig.othersTalking ? 'The last few lines are other people talking among themselves.' : '',
    sig.needsContext ? 'The new line starts with a word that points at something before it ("that", "this", "he", "same"…).' : '',
    sig.tiny ? 'The new line is only a tiny reaction.' : '',
  ].filter(Boolean).join(' ');
  return `${lines ? `THE CHAT (oldest first):\n${lines}\n\n` : 'THE CHAT: (nothing before)\n\n'}NEW MESSAGE from ${speaker || 'someone'}: "${text.slice(0, 400)}"\nWHAT CODE NOTICED: ${facts}\n\nWHY / DECISION:`;
}

export async function openModeSpecialist(text: string, speaker: string, room: RoomLine[] = [], sig: OpenSignals = {}): Promise<{ reply: boolean; why: string }> {
  try {
    const r: any = await localLlmClient.generate(specialistPrompt(text, speaker, room, sig), { system: SPECIALIST_SYSTEM, temperature: 0, maxTokens: 60, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 15000 });
    const raw = r?.status === 'success' ? String(r.text || '').trim() : '';
    const why = (raw.match(/WHY:\s*(.+)/i) || [])[1]?.trim().slice(0, 200) || raw.slice(0, 120) || 'no answer';
    const decision = (raw.match(/DECISION:\s*(REPLY|SKIP)/i) || [])[1]?.toUpperCase();
    return { reply: decision === 'REPLY', why };
  } catch {
    return { reply: false, why: 'error' };
  }
}

export function openModePrompt(text: string, speaker: string, room: RoomLine[] = []): string {
  const lines = room.slice(-6).map((m) => `${m.isNexus ? 'Nexus' : m.name}: ${m.text.slice(0, 160)}`).join('\n');
  return `${lines ? `THE CHAT JUST BEFORE (oldest first):\n${lines}\n\n` : 'THE CHAT JUST BEFORE: (nothing)\n\n'}THE NEW MESSAGE, from ${speaker || 'someone'}: "${text.slice(0, 400)}"\n\nShould Nexus reply? One word (REPLY or SKIP):`;
}

export async function shouldReplyInOpenMode(text: string, speaker: string, room: RoomLine[] = []): Promise<{ reply: boolean; raw: string }> {
  try {
    const r: any = await localLlmClient.generate(openModePrompt(text, speaker, room), { system: SYSTEM, temperature: 0, maxTokens: 4, think: false, skipLanguageCheck: true, model: localLlmClient.chatModel(), timeoutMs: 12000 } as any);
    const raw = r?.status === 'success' ? String(r.text || '').trim() : '';
    if (/\bREPLY\b/i.test(raw)) return { reply: true, raw };
    return { reply: false, raw: raw || 'no answer' };
  } catch {
    return { reply: false, raw: 'error' };
  }
}
