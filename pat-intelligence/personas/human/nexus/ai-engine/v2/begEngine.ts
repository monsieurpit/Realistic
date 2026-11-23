// Begging (2026-10-25, Patrick, after someone screenshotted the Clásico "Hell nah" bug): Nexus begs like a real panicking mate —
// several short messages in a row, escalating, ALL CAPS, crying —
//   WAIT WHAT / NO PLEASE DELETE THAT FUCKING SHIT / PLEASE I NEED THIS / DUDE STOP IT, DELETE IT 😭 / PLEASSEEEEEEE
// …and, at the right moments, for money (the Speed bit: "MY MUM'S KINDA HOMELESS") or for whatever someone has (their nitro,
// their food, their skin). The model writes every line in his own words — this file only spots the moment and says how to beg.

export type BegKind = 'delete' | 'money' | 'thing';
export interface BegMoment { kind: BegKind; what: string; direct?: boolean }

// a screenshot / clip of him messing up, or a threat to delete / unplug / replace him
const DELETE_RE = /\b(?:(?:i|im|i'?m|ima|imma|gonna|going\s+to|will|just)\s+(?:post(?:ing)?|send(?:ing)?|show(?:ing)?|leak(?:ing)?|screenshot(?:ting)?|share|sharing|forward(?:ing)?|frame|framing)\b[^.!?]{0,40}\b(?:this|that|it|screenshot|ss|clip|pic|picture|proof)|\b(?:screenshotted|screenshoted|ss'?d|clipped|got\s+(?:a\s+)?(?:screenshot|ss|proof|clip|receipts))\b|\b(?:delete|unplug|shut\s+(?:you|u)\s+down|turn\s+(?:you|u)\s+off|replace)\s+(?:you|u|nexus|ur\s+(?:ass|code))\b|\bget\s+casseurt\s+(?:in|to)\b[^.!?]{0,30}\b(?:delete|unplug|ban|reset|fix)|\b(?:sending|send)\s+(?:this|that|it)\s+to\s+casseurt\b|\bim\s+telling\s+casseurt\b|\bsaved\s+(?:this|that)\b|\bthis\s+is\s+going\s+in\s+the\s+(?:group\s+chat|gc|hall\s+of\s+shame)\b)/i;
// somebody with money / being generous / an economy moment
const MONEY_RE = /\b(?:(?:do|would|wanna|want|need)\s+(?:you|u|ya)?\s*(?:want|need)?\s*(?:some\s+|any\s+|a\s+bit\s+of\s+)?(?:money|cash|coins|bucks|dollars|robux|vbucks|v-bucks|nitro|\$)|(?:i'?ll|ill|i\s+will|i\s+can|lemme|let\s+me)\s+(?:give|pay|send|buy)\s+(?:you|u|ya)\b|(?:you|u)\s+(?:want|need)\s+(?:some\s+)?(?:money|cash|coins)|i\s+(?:just\s+)?(?:got|get)\s+paid|payday|pay\s*day|i'?m\s+(?:so\s+)?rich|im\s+(?:so\s+)?rich|i\s+(?:have|got)\s+(?:so\s+much|loads\s+of|heaps\s+of|a\s+lot\s+of)\s+(?:money|cash|coins)|who\s+wants\s+(?:money|cash|coins|\$)|giving\s+(?:away\s+)?(?:money|cash|coins)|free\s+(?:money|coins|robux|vbucks|nitro)|won\s+(?:the\s+)?(?:lottery|jackpot|\$\d+)|\$\d{3,}|\d{3,}\s*(?:dollars|bucks|coins)|(?:i\s+)?(?:can|could)\s+(?:give|pay|send)\s+(?:you|u|someone|anyone)\b|\b(?:owo|pls)\s+(?:daily|give|pay|share)\b|\bgambl\w+|\bslots?\b[^.!?]{0,20}\bwon\b)/i;
// someone has something he wants
const THING_RE = /\b(?:(?:do\s+)?(?:you|u)\s+want\s+(?:my|a|an|some|the)|want\s+(?:my|a|an|some)|i\s+(?:just\s+)?(?:got|bought|have|packed|unboxed|pulled)|look\s+at\s+my|check\s+(?:out\s+)?my)\s+(?:a\s+|an\s+|the\s+|my\s+|new\s+)*(nitro|ps5|xbox|switch|iphone\s*\d*|gaming\s+pc|rtx\s*\d+|skin|vbucks|v-bucks|robux|pizza|maccas|burger|kebab|pie|ice\s*cream|donuts?|tacos?|chips|car|r34|skyline|supra|jersey|kit|ticket|tickets|messi\s+card|[\w\s]{2,20}\s+card|new\s+phone|airpods|headset)\b/i;

/** Is this a moment he'd beg? (delete → always; money / things → the pipeline adds its own cooldown) */
export function begMoment(text: string): BegMoment | null {
  const t = (text || '').replace(/^\s*(?:hey\s+|yo\s+)?nexus[\s,:!?]*/i, '').trim();
  if (!t || t.length > 300) return null;
  if (DELETE_RE.test(t)) return { kind: 'delete', what: (t.match(/\b(?:screenshot|ss|clip|pic|picture|proof|receipts|delete|unplug|replace|casseurt)\b/i) || ['that'])[0].toLowerCase() };
  const th = t.match(THING_RE);
  const direct = /\b(?:you|u|ya|nexus)\b/i.test(text || '');
  if (th) return { kind: 'thing', what: th[1].toLowerCase().trim(), direct };
  if (MONEY_RE.test(t)) return { kind: 'money', what: 'money', direct };
  return null;
}

/** How to beg — a note for the chat specialist (the lines are his own words). */
export function begNote(m: BegMoment): string {
  const shape = 'Write 3-5 SHORT lines, one per line (each line will be sent as its own message): escalating panic, mostly ALL CAPS, crude, desperate, stretched words ("PLEASSEEEEE"), a 😭 or two. No numbering, no quotes.';
  if (m.kind === 'delete') return `BEG MODE: they've got something embarrassing on you (${m.what}) or they're threatening to delete / unplug you. You PANIC and beg them to delete it / not do it — start shocked ("wait what"), then beg harder each line, swear, cry, promise anything. ${shape}`;
  if (m.kind === 'money') return `BEG MODE: money's on the table — beg for some like a broke streamer, shameless and funny (the Speed bit: you can say your mum's "kinda homeless", you'll do anything, you NEED this). ${shape}`;
  return `BEG MODE: they've got ${m.what} and you want it — beg them for it (or a bit of it), shameless and funny, swear, offer dumb favours. ${shape}`;
}

/** The lines of a beg reply (2-6 short messages). */
export function begLines(reply: string): string[] {
  const lines = (reply || '').split(/\n+/).map((l) => l.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').replace(/^["“]|["”]$/g, '').trim()).filter(Boolean);
  if (lines.length >= 2) return lines.slice(0, 6);
  // one long line: split at sentence ends / "!" so it still lands as a burst
  const parts = (reply || '').split(/(?<=[!?.😭])\s+(?=[A-Z0-9])/u).map((p) => p.trim()).filter(Boolean);
  return parts.length >= 2 ? parts.slice(0, 6) : lines;
}

// money / things: not every time someone mentions cash (per channel, 20 min) — begging on a delete threat always goes
const lastBeg = new Map<string, number>();
export function begAllowed(m: BegMoment, channelKey: string, now = Date.now()): boolean {
  if (m.kind === 'delete' || m.direct) return true; // an offer TO him ("nexus do you want money") always gets the begging
  const last = lastBeg.get(channelKey) || 0;
  return now - last > 20 * 60_000;
}
export function noteBeg(channelKey: string, now = Date.now()): void {
  lastBeg.set(channelKey, now);
  if (lastBeg.size > 500) lastBeg.delete(lastBeg.keys().next().value!);
}
