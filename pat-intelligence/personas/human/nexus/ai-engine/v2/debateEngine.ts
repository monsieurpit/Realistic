// Debate engine (2026-10-20, Patrick: "I want him to ALWAYS pick a side in debates, and make sure he can see the answers to
// other messages or pings and detect if it is a debate"). Today's log: "Prime Megan Fox or Prime Messi" → "Messi bro who wins
// cup?", "who do you think wins the league", "Is nexus goat" … and when two members argued he either ignored it or
// answered with a verdict about nothing. From the channel's last messages (who replied to whom, who pinged whom) and what the
// asker said: is this a debate, who are the sides, what does each say — then a note that makes him pick one (his own takes,
// his loyalties and his favourites first), and a check that he actually did (no "both have a point", "depends", "who cares").
// Deterministic, no model call.

export interface DebateMsg {
  name: string;
  text: string;
  isNexus?: boolean;
  self?: boolean; // the person talking to him now (earlier lines)
  replyTo?: string;
  mentions?: string[];
}
export interface Side { name: string; line: string; self?: boolean }
export interface Debate {
  sides: Side[]; // 2 (or 1 + the option they're asking about)
  asked: boolean; // they asked him to judge ("who's right", "agree?", "take a side")
  why: string;
}

const ASKS_JUDGE_RE = /\b(?:who(?:'?s|\s+is)\s+(?:right|wrong|correct|winning|better)|who\s+(?:wins|won|do\s+(?:you|u)\s+(?:agree\s+with|side\s+with|support|believe|think\s+(?:is|wins|won|will\s+win))|should\s+win)|(?:do\s+(?:you|u)\s+)?agree\??|(?:am\s+i|is\s+(?:he|she|they))\s+(?:right|wrong)|who\s+(?:you|u)\s+with|pick\s+(?:a\s+)?side|take\s+(?:a\s+)?side|your\s+(?:take|side|vote)|settle\s+(?:this|it)|be\s+(?:the\s+)?(?:judge|ref(?:eree)?)|tell\s+(?:him|her|them)\s+(?:he'?s|she'?s|they'?re)\s+wrong|back\s+me\s+up|(?:true|facts|real|fr)\s*\?+\s*$)\b/i;
const THIS_OR_THAT_RE = /^(?:\s*nexus[\s,]*)?(?:who(?:'?s|\s+is)\s+better[:,]?\s*)?[\p{L}\d.'’\- ]{2,30}?\s+(?:or|vs\.?|versus|v)\s+[\p{L}\d.'’\- ]{2,30}\s*\??\s*$/iu;
const DISAGREE_RE = /\b(?:nah|nope|wrong|cap|no\s+way|not\s+true|that'?s\s+(?:not\s+true|false|bs|wrong|cap)|actually|bro\s+what|u\s+(?:wrong|trippin)|you'?re\s+(?:wrong|trippin|delusional)|ur\s+(?:wrong|trippin|delusional)|l\s+take|bad\s+take|worst\s+take|clown|delusional|copium|cope|disagree|not\s+even\s+close|stop\s+the\s+cap|lies|you\s+wish|in\s+your\s+dreams|dreaming)\b/i;
const CLAIM_RE = /\b(?:is|are|was|were|will|should|better|best|worst|goat|mid|overrated|underrated|washed|trash|cooked|wins?|won|lose|lost|deserves?)\b/i;

const DEBATE_STOP = new Set('that this with they them their what when your about have from just like dont cant into been were will would there here then than very really nexus bro mate fuck shit damn yeah nope nahh'.split(' '));
const norm = (s: string) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Is this a debate, and who are the sides? `text` = what they just said (to him); `replyTo` = the message they replied to. */
export function readDebate(text: string, room: DebateMsg[] | undefined, replyTo?: { name: string; text: string; isNexus?: boolean } | null, asker = ''): Debate | null {
  const t = (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  const asked = ASKS_JUDGE_RE.test(t);
  const people = (room || []).filter((m) => !m.isNexus && m.text?.trim());
  const sides: Side[] = [];
  // 1. they replied to someone's message with a claim / a pushback / an ask to judge → that message vs theirs
  if (replyTo && !replyTo.isNexus && replyTo.text && !/^\(posted a/.test(replyTo.text) && replyTo.name) {
    if (asked || ((DISAGREE_RE.test(t) || CLAIM_RE.test(t)) && t.split(/\s+/).length >= 3)) {
      sides.push({ name: replyTo.name, line: replyTo.text });
      if (t && !asked) sides.push({ name: asker || 'them', line: t, self: true });
      else {
        // "who's right?" on one message: the person they argue with is in the room (the one who answered it, or who it answered)
        const other = people.filter((m) => m.name !== replyTo.name && (m.replyTo === replyTo.name || (m.mentions || []).includes(replyTo.name)))[0] || people.filter((m) => m.name !== replyTo.name && !m.self).slice(-1)[0];
        if (other) sides.push({ name: other.name, line: other.text });
      }
      if (sides.length >= 2 || asked) return { sides: sides.slice(0, 2), asked, why: 'they replied to a message with a claim / pushback' };
    }
  }
  // 2. the room: two people going back and forth, at least one pushback between them
  const last = people.slice(-8);
  const byName = new Map<string, DebateMsg[]>();
  for (const m of last) (byName.get(m.name) || byName.set(m.name, []).get(m.name)!).push(m);
  const speakers = [...byName.entries()].sort((a, b) => b[1].length - a[1].length);
  if (speakers.length >= 2 && speakers[0][1].length >= 2 && speakers[1][1].length >= 1) {
    const [[a, am], [b, bm]] = speakers;
    const between = last.filter((m) => (m.name === a || m.name === b) && ((m.replyTo === a || m.replyTo === b) || (m.mentions || []).some((x) => x === a || x === b) || norm(m.text).includes(norm(m.name === a ? b : a))));
    const pushback = last.some((m) => (m.name === a || m.name === b) && DISAGREE_RE.test(m.text));
    const alternating = last.slice(-4).every((m, i, arr) => i === 0 || m.name !== arr[i - 1].name) && new Set(last.slice(-4).map((m) => m.name)).size === 2;
    // (2026-10-20 log, the bug: with two members arguing in the channel EVERY message to him — "Ig 😭", "What'd I do",
    // "I guess bro" — got "casseurt is right". He only joins when the message is about the argument: it asks him to judge,
    // names one of them, or shares a topic word with what they said.)
    const topicWords = (x: string) => (norm(x).match(/[\p{L}]{4,}/gu) || []).filter((w) => !DEBATE_STOP.has(w));
    const mine = new Set(topicWords(t));
    const about = asked || norm(t).includes(norm(a)) || norm(t).includes(norm(b)) || [am, bm].some((ms) => ms.some((x) => topicWords(x.text).some((w) => mine.has(w))));
    if (pushback && (between.length >= 1 || alternating) && (asked || last.length >= 3) && about && (asked || t.split(/\s+/).length >= 3)) {
      return { sides: [{ name: a, line: am[am.length - 1].text }, { name: b, line: bm[bm.length - 1].text }], asked, why: 'two people arguing in the room' };
    }
  }
  // 3. "X or Y" / "who's better X or Y" — the options are the sides
  const m = t.match(THIS_OR_THAT_RE);
  if (m) {
    const parts = t.replace(/^(?:who(?:'?s|\s+is)\s+better[:,]?\s*)/i, '').split(/\s+(?:or|vs\.?|versus|v)\s+/i).map((x) => x.replace(/[?!.]+$/, '').trim()).filter(Boolean);
    if (parts.length === 2) return { sides: [{ name: parts[0], line: parts[0] }, { name: parts[1], line: parts[1] }], asked: true, why: 'an either/or question' };
  }
  // 3b. a longer either/or question: "which one would it be Tex or Over The Edge", "does Johnny like Dallas Winston or ponyboy curtis" → the
  // two options at the last "or" (2026-10-21 log: "Tex over the edge shit is boring" — no pick)
  if (!m) {
    const eo = eitherOr(t);
    if (eo) return { sides: [{ name: eo[0], line: eo[0] }, { name: eo[1], line: eo[1] }], asked: true, why: 'an either/or question' };
  }
  // 4. they ask him to judge and the room has a claim on the table
  if (asked && people.length >= 2) {
    const claims = people.filter((x) => CLAIM_RE.test(x.text)).slice(-2);
    if (claims.length === 2 && claims[0].name !== claims[1].name) return { sides: claims.map((c) => ({ name: c.name, line: c.text })), asked, why: 'asked to judge' };
    if (claims.length >= 1) return { sides: [{ name: claims[claims.length - 1].name, line: claims[claims.length - 1].text }], asked, why: 'asked to judge one claim' };
  }
  return null;
}

// ── his loyalties / favourites: used to lean a side when he has no stance of his own on it ──
const LOYAL = /\b(?:messi|bar[cç]a|visca|culers?|olise|verstappen|max\s+verstappen|red\s+bull|parramatta|eels|casseurt|xant|maccas|mcdonald'?s|drill|drake|fortnite)\b/i;
const FOE = /\b(?:ronaldo|cr7|cristiano|real\s+madrid|madrid|vardrid|vinicius|bellingham|mbapp[eé]|hamilton|ferrari|nsw\s+blues|blues|burger\s+king|kfc)\b/i;

/** Which side his loyalties lean to: index into sides, or -1 when neither. */
export function leanOf(d: Debate): number {
  const score = (s: Side) => (LOYAL.test(`${s.name} ${s.line}`) ? 1 : 0) - (FOE.test(`${s.name} ${s.line}`) ? 1 : 0) + (/casseurt|xant/i.test(s.name) && !s.self ? 2 : 0);
  if (d.sides.length < 2) return -1;
  const a = score(d.sides[0]), b = score(d.sides[1]);
  return a === b ? -1 : a > b ? 0 : 1;
}

export function debateNote(d: Debate, ownTake = ''): string {
  const lean = leanOf(d);
  const sides = d.sides.map((s, i) => `${i + 1}) ${s.name}${s.self ? ' (the one talking to you)' : ''}: "${s.line.replace(/\s+/g, ' ').slice(0, 200)}"`).join('\n');
  const l = lean >= 0 ? `Your loyalties lean to ${d.sides[lean].name}'s side (your club / your players / your people) — you can take it, but only if you actually agree.` : '';
  return `THERE'S A DEBATE (${d.why}):\n${sides}\nYOU ALWAYS PICK A SIDE — never "both have a point", never "depends", never "who cares", never neutral. Name who you're with ("${d.sides[0].name} is right", "nah ${d.sides[1]?.name || 'bro'}…") and give ONE specific reason, short, in your voice. ${l}${ownTake ? ` ${ownTake}` : ''}`.trim();
}

const HEDGE_RE = /\b(?:both\s+(?:of\s+(?:you|them)\s+)?(?:have|got|are|r|make|made)|each\s+(?:has|have)|either\s+(?:one|way|of)|neither\s+(?:of|is)|depends|it\s+depends|who\s+cares|i\s+don'?t\s+care|idc|no\s+right\s+answer|(?:it'?s|its)\s+(?:all\s+)?(?:subjective|up\s+to\s+you|a\s+matter\s+of)|can'?t\s+(?:pick|choose|decide)|i'?m\s+(?:staying|neutral)|agree\s+to\s+disagree|fair\s+(?:point|enough)\s+(?:on|from)\s+both|good\s+points\s+(?:from|on)\s+both)\b/i;

/** Did he take a side? (no hedging, and he names a person / an option / "ur right / ur wrong"). */
export function takesSide(reply: string, d: Debate): boolean {
  const r = norm(reply);
  if (!r) return false;
  if (HEDGE_RE.test(reply)) return false;
  const named = d.sides.some((s) => {
    const n = norm(s.name);
    return (n.length >= 3 && r.includes(n)) || (s.line === s.name && n.split(' ').some((w) => w.length >= 4 && r.includes(w))); // an option: any real word of it
  });
  const direct = /\b(?:ur|your|you'?re|youre|u\s+r|u)\s+(?:right|wrong|correct|trippin|delusional|cooked|cap)\b|\b(?:he'?s|she'?s|they'?re|hes|shes)\s+(?:right|wrong|correct|trippin|delusional|cooked|cap)\b|\b(?:agree|with\s+(?:him|her|them)|sides?\s+with|team\s+\w+|i'?m\s+with|im\s+with|facts|real\s+shit|nah\s+(?:he|she|they|u|ur)|yeah\s+(?:he|she|they|u|ur))\b/i.test(reply);
  return named || direct;
}

/** Does he HAVE to pick a side here? Only when they asked him, gave him options, or pushed back on someone's message —
 *  never for a room argument his message isn't about. */
export function mustPick(d: Debate): boolean {
  return d.asked || d.why === 'an either/or question' || /replied to a message/.test(d.why);
}

const PICK_KEY = /^(?:like|love|prefer|between|be|watch|play|get|choose|pick|want|rather|have|eat|drink|buy|use|support|follow|take|bring|rate|is|are|was|does|do|go|visit|read|listen)$/i;
/** "… [options] A or B?" → [A, B] when it's a question and a real pick (not "yes or no"). */
export function eitherOr(text: string): [string, string] | null {
  const q = (text || '').replace(/[?!.]+$/, '').trim();
  const asks = /\?\s*$/.test(text || '') || /^(?:so\s+|ok\s+|bro\s+)?(?:which|who|what|would|do|does|did|is|are|was|should|could|can|if|between|choose|pick|rate)\b/i.test(q) || /\bwhich\s+(?:one|do)\b/i.test(q);
  if (!asks) return null;
  if (/\beither\b/i.test(q) || /^(?:so\s+)?(?:is|was)\s+(?:this|it|that)\s+true\b/i.test(q)) return null; // a description / a fact-check, not a choice
  const idx = q.toLowerCase().lastIndexOf(' or ');
  if (idx < 0) return null;
  const right = q.slice(idx + 4).trim().split(/\s+/).slice(0, 4).join(' ');
  const lw = q.slice(0, idx).trim().split(/\s+/);
  let k = -1;
  for (let i = lw.length - 1; i >= 0; i--) if (PICK_KEY.test(lw[i])) { k = i; break; }
  const left = (k >= 0 && k < lw.length - 1 ? lw.slice(k + 1) : lw.slice(-2)).slice(-4).join(' ');
  const bad = /^(?:no|yes|not|nothing|something|else|maybe|never|both)$/i;
  if (!left || !right || bad.test(left) || bad.test(right) || left.toLowerCase() === right.toLowerCase()) return null;
  return [left, right];
}
