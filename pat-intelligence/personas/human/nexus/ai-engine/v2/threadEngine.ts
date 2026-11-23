// Following a busy conversation (2026-10-25, plan item 5): in a fast channel "that", "he", "same", "wait what" point at something a
// few lines up, and the model — which only gets the room as a summary — guessed or ignored it ("that was so funny" → an answer
// out of nowhere). From the channel's last messages (the bot sends them with who replied to whom and how long ago), in CODE:
// what a pointing message points at, who is in this exchange, and who the line is probably for. No model call.

export interface ThreadMsg { name: string; text: string; id?: string; isNexus?: boolean; self?: boolean; ago?: number; replyTo?: string; mentions?: string[] }
export interface ThreadRead { points: boolean; referent: { name: string; text: string; ago: number; isNexus: boolean } | null; participants: string[]; forSomeoneElse: string | null }

// a line that only makes sense next to the one before it
const POINTS_RE = /^(?:(?:lmao+|lol+|bro+|wait+|nah+|yeah+|ye+|ok(?:ay)?|but|and|so|omg|wtf|damn|fr)[\s,]+)*(?:(?:that|this|it|its|it's|thats|that's|those|these|he|she|they|them|him|her|his|their|same|exactly|true|facts|real|agreed|deadass|fr|bruh|wow|what|huh|why|how|who|where|when|really|seriously|no\s+way|nah|nope|yep|yes|yeah|ok|okay|lol|lmao|lmfao|wait)\b|\bbro\s+what|\bwhat\s+(?:the\s+fuck|tf|the\s+hell)\b)/i;
const SELF_CONTAINED_RE = /\b(?:barca|barcelona|madrid|messi|ronaldo|olise|yamal|f1|verstappen|fortnite|minecraft|valorant|fifa|school|work|game|match|goal|team|club|player|season|league)\b/i;

/** What this new message is pointing at, from the room (oldest first; the last element is the message just before this one). */
export function readThread(text: string, room: ThreadMsg[] | undefined, myName = ''): ThreadRead {
  const t = (text || '').replace(/^\s*(?:hey\s+|yo\s+)?nexus[\s,:!?]*/i, '').trim();
  const lines = (room || []).filter((m) => m.text && (m.ago === undefined || m.ago <= 240));
  const participants = [...new Set(lines.slice(-8).filter((m) => !m.isNexus && !m.self).map((m) => m.name))];
  const words = t.split(/\s+/).filter(Boolean).length;
  const points = words > 0 && words <= 12 && POINTS_RE.test(t) && !SELF_CONTAINED_RE.test(t);
  // the line just before this one that isn't the sender's own (a person reacts to someone ELSE, or to Nexus)
  const before = [...lines].reverse().find((m) => !m.self && (m.name !== myName || m.isNexus) && !(m.text.trim() === t));
  const referent = before ? { name: before.isNexus ? 'Nexus' : before.name, text: before.text.replace(/\s+/g, ' ').slice(0, 200), ago: before.ago ?? 0, isNexus: Boolean(before.isNexus) } : null;
  // for someone else: they replied to / mentioned another person, or the last two lines were a back-and-forth that excludes Nexus
  let forSomeoneElse: string | null = null;
  const me = [...lines].reverse().find((m) => m.self);
  if (me?.replyTo && me.replyTo !== 'Nexus') forSomeoneElse = me.replyTo;
  else if (me?.mentions?.length) forSomeoneElse = me.mentions[0];
  return { points, referent, participants, forSomeoneElse };
}

/** The note for the model, or null when nothing needs spelling out. */
export function threadNote(text: string, room: ThreadMsg[] | undefined, myName = ''): string | null {
  const r = readThread(text, room, myName);
  if (!r.points || !r.referent) return null;
  const rf = r.referent;
  if (rf.ago > 150) return null; // too long ago to be what "that" means
  if (rf.isNexus) return `THEY'RE ANSWERING YOU: their line points back at what you just said ("${rf.text}") — "that / it / he" means THAT. React to it as the one who said it.`;
  const others = r.participants.filter((p) => p !== rf.name).slice(0, 3);
  return `WHAT THEIR LINE POINTS AT: "that / this / he / she / same" is about ${rf.name}'s message just before (${rf.ago ? `${Math.max(1, Math.round(rf.ago))} s ago` : 'just now'}): "${rf.text}".${others.length ? ` Others in this exchange: ${others.join(', ')}.` : ''} React to THAT (they weren't talking to you unless they said so) — if you can't tell what it refers to, a short "wait what" is fine, never an answer about something else.`;
}
