// Writing Engine (2026-10-18, roadmap step 11): works out WHAT piece they want before the writing specialist writes —
// the artifact (announcement, message to another server, email, post…), who reads it, and the format — so the reply is
// the ready-to-send piece, not commentary about it. Deterministic, no model call.
//   "we're getting a partnership with the official Barça server, how should we tell them?" → a message to THEIR staff
//   (+ a short announcement for our members), ready to paste — it used to print "draft to a friend/crush/group chat:"
//   and then talk about it.

const PARTNER_RE = /\bpartner(?:ship|ships|ing|ed)?\b|\bcollab\w*\b|\baffiliat\w*\b/i;
const TO_THEM_RE = /\b(?:tell|ask|message|dm|reach\s+out\s+to|contact|reply\s+to|answer|respond\s+to)\s+(?:them|their\s+(?:staff|owner|mods?|server|team)|the\s+(?:other\s+server|owner|staff\s+there))\b/i;
const TO_OURS_RE = /\b(?:announce|announcement|tell\s+(?:everyone|the\s+server|our\s+(?:server|members|community)|the\s+members|the\s+community|people)|post\s+(?:it|about\s+it|in)|ping\s+everyone)\b/i;

export interface WritingBrief {
  artifact: string;
  audience: string;
  note: string;
}

export function writingBrief(text: string): WritingBrief | null {
  const t = text || '';
  if (PARTNER_RE.test(t)) {
    const toThem = TO_THEM_RE.test(t);
    const toOurs = TO_OURS_RE.test(t);
    if (toThem && !toOurs) return { artifact: 'partnership message', audience: "the other server's staff", note: "WRITE THE MESSAGE TO THE OTHER SERVER'S STAFF, ready to paste on Discord: friendly and professional, says who we are, that we're keen on the partnership, the next step (ad swap / channel / roles), and a sign-off. 4-8 short lines. Then ONE line: \"and for our server:\" + a 2-3 line hype announcement. No facts they didn't give (member counts, dates) — use [placeholders]." };
    return { artifact: 'partnership announcement', audience: 'our members', note: 'WRITE THE ANNOUNCEMENT for our server, ready to paste on Discord: a hype title line, 2-4 short lines (who we partnered with, why it\'s good for members, where to find them), an optional @everyone line. No facts they didn\'t give — use [placeholders] for links / numbers.' };
  }
  if (/\b(?:announcement|announce)\b/i.test(t)) return { artifact: 'announcement', audience: 'the server', note: 'WRITE THE ANNOUNCEMENT itself, ready to paste: a title line, 2-5 short lines, no commentary.' };
  if (/\b(?:e-?mail|letter)\b/i.test(t)) return { artifact: 'email', audience: 'whoever they named', note: 'WRITE THE EMAIL itself (subject line, greeting, body, sign-off), ready to send.' };
  if (/\b(?:dm|message|text)\s+(?:to|for)\b/i.test(t)) return { artifact: 'message', audience: 'whoever they named', note: 'WRITE THE MESSAGE itself, ready to send, in the tone they want.' };
  return null;
}

/** Labels from his instructions that must never be printed ("DRAFT to a friend/crush/group chat:", "SUMMARY:"). */
export function stripWritingLabels(reply: string): string {
  return reply.replace(/^\s*(?:draft\s+to\s+(?:a\s+)?(?:friend|teacher|boss|crush|group\s+chat)[^:\n]*|summary|translation|creative(?:\s*\([^)]*\))?|by\s+type)\s*:\s*/i, '').trim();
}

// ── Writing that cooks (2026-10-20, Patrick: "make Nexus write cool things like you did, I want him to cook"). What made the
// Barça partnership reply good, as rules + checks:
//   1. it answers EVERY point the other side asked for, in their order (their list → our sections);
//   2. it sounds like a person: no AI phrases ("we're excited about the possibility of…"), contractions, plain words;
//   3. concrete beats vague: what the event actually looks like, step by step, instead of "increase engagement";
//   4. only the facts they gave (12,200 members, the 68K partner) — never invented numbers, a [placeholder] instead;
//   5. "make this more human / less AI" on a pasted draft = a rewrite that keeps every fact and cuts the robot.

export type WritingKind = 'reply-to' | 'rewrite' | null;

// a pasted message they received (a greeting / sign-off / "we'd appreciate…") + they want to answer it
const RECEIVED_RE = /(?:^|\n)\s*(?:hi|hello|hey|dear|bonjour|hola)\b[^\n]{0,60},?\s*\n|(?:best\s+regards|kind\s+regards|regards|sincerely|cheers|thanks\s+again|cordialement)\s*,?\s*\n|\bwe(?:'d| would)\s+(?:appreciate|like|love)\b|\bplease\s+(?:provide|send|let\s+us\s+know)\b/i;
const ANSWER_IT_RE = /\b(?:answer|reply|respond|répondre|repondre|responder)\b|\bwhat\s+(?:do|should)\s+(?:i|we)\s+(?:say|send|reply|answer)\b|\bwanted\s+to\s+(?:answer|reply|say|send)\b/i;
const REWRITE_ASK_RE = /\b(?:make\s+(?:it|this|that)\s+(?:\w+\s+){0,3}(?:better|more\s+human|human(?:\s*like)?|less\s+(?:ai|robotic|formal|cringe)|sound\s+(?:human|natural|better|less\s+ai)|natural|cooler|shorter|more\s+professional)|(?:too\s+(?:much\s+)?(?:ai|robotic|formal|long|cringe))|rewrite|re-?word|reformulate|polish|improve\s+(?:it|this|that|my)|fix\s+(?:it|this|my)\s+(?:message|text|draft|reply)|sounds?\s+(?:like\s+)?(?:ai|chatgpt|a\s+robot))\b/i;

export function writingKind(text: string): WritingKind {
  const t = text || '';
  const long = t.length > 220 || t.split('\n').length >= 4;
  if (!long) return null;
  if (REWRITE_ASK_RE.test(t)) return 'rewrite';
  if (RECEIVED_RE.test(t) && ANSWER_IT_RE.test(t)) return 'reply-to';
  return null;
}

/** What the other side asked for: the lines of a list after a "…covering:" / "please provide:" line, and their questions. */
export function theirAsks(text: string): string[] {
  const lines = (text || '').split('\n').map((l) => l.trim());
  const asks: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/:\s*$/.test(lines[i]) || !/\b(?:covering|provide|include|following|breakdown|details|questions|need|know)\b/i.test(lines[i])) continue;
    for (let j = i + 1; j < lines.length && asks.length < 10; j++) {
      const l = lines[j].replace(/^[-•*\d.)\s]+/, '');
      if (!l) {
        if (asks.length) break;
        continue;
      }
      if (l.split(/\s+/).length > 18) break;
      asks.push(l.replace(/[.;]\s*$/, ''));
    }
  }
  // their questions — not the person's own "how do i answer that?"
  for (const q of (text || '').match(/[^.?!\n]{8,140}\?/g) || []) if (asks.length < 10 && !asks.includes(q.trim()) && !ANSWER_IT_RE.test(q) && !REWRITE_ASK_RE.test(q) && !/^\s*(?:nexus\b|how\s+(?:do|should|can)\s+(?:i|we)|what\s+(?:do|should)\s+(?:i|we)|can\s+(?:you|u))/i.test(q)) asks.push(q.trim());
  return asks;
}

const CRAFT = `HOW TO WRITE IT SO IT COOKS (this is what makes it good):
- SHAPE: a short warm greeting ("Hey!") + one thanks line → the content (short **header** + 1-3 plain sentences or a few bullets each) → a simple next step ("Let us know what you think") → a short sign-off with the names.
- Sound like a real person who runs a Discord server wrote it, not an AI: plain words, contractions (we're, it's, we'd), short paragraphs, sentences of different lengths. Warm, confident, never begging.
- Concrete beats vague: say what will actually happen (the steps of the event, who does what) instead of "boost engagement" / "foster community".
- Use ONLY the facts in their message (numbers, names, what they already do). A fact you don't have → a [placeholder], never an invented number.
- Make the reader want it: one line on what THEY get out of it, in their terms.
- End with a simple next step and a short friendly sign-off.
- BANNED (sounds like AI): "I hope this message finds you well", "we're excited about the possibility", "thrilled", "delighted", "delve", "leverage", "synergy", "seamless", "foster", "elevate", "in today's", "valuable insights", "mutually beneficial", "don't hesitate to reach out", "we look forward to the opportunity", "furthermore", "moreover", "additionally", "we propose", "boasting", "performance metrics", "key stakeholders", "strategy", "initiatives" (say what you'll actually do instead).
- Plain clear English inside the piece — none of your Toronto / texting slang in it (it's THEIR message, not yours).
- None of YOUR stuff inside it: no favourite players, no opinions, no jokes, no persona — only what they gave you.
- Output the piece itself, ready to paste (no "here u go:" before it). After it, at most ONE short line in your own voice saying what you changed or one tip to make it stronger — never a comment about who it's from.`;

/** Who the pasted message was written to ("Hi Casseurt and Andrezj," → "Casseurt & Andrezj") — they sign the reply. */
export function addressedTo(text: string): string | null {
  const m = (text || '').match(/(?:^|\n)\s*(?:nexus[\s,]*)?(?:[Hh]i|[Hh]ello|[Hh]ey|[Dd]ear)\s+([A-Z][\p{L}\d_.-]{1,30}(?:\s*(?:,|and|&)\s*[A-Z][\p{L}\d_.-]{1,30}){0,3})\s*[,!]/u);
  if (!m || /^(?:there|all|everyone|team|guys)$/i.test(m[1])) return null;
  const names = m[1].split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}` : names[0];
}

/** The note for a reply to a message they received / a rewrite of their draft (null for other writing). */
export function craftNote(text: string): string | null {
  const kind = writingKind(text);
  if (kind === 'reply-to') {
    const asks = theirAsks(text);
    const to = addressedTo(text);
    return `${CRAFT}\n\nTHIS IS A REPLY TO THE MESSAGE THEY PASTED: write the reply they'll send back, AS THEM — never as Félix, never signed Félix.${to ? ` Sign it "${to}" (the message was addressed to them).` : ''} Plain clear English inside it (you, your, before — no u / ur / b4 / reckon / mate), no swearing. Put each section on its own lines with a blank line between them.${asks.length ? ` Answer EVERY point the other side asked for, in this order, each with its own short bold header or paragraph:\n${asks.map((a) => `  • ${a}`).join('\n')}` : ' Answer every question / request in it, in order.'}`;
  }
  if (kind === 'rewrite') return `${CRAFT}\n\nTHIS IS A REWRITE of the draft they pasted: keep EVERY fact, number, name and point in it, and WHO does what exactly as they wrote it (if they asked the other side to post an announcement, it stays the other side) — add nothing they didn't give, but make it sound human and better — fix the structure, cut the AI phrases, make the vague parts concrete. If they also pasted the message they're answering, make sure every point it asked for is covered.`;
  return null;
}

const AI_PHRASES = /\b(?:we\s+propose|boasting|performance\s+metrics|key\s+stakeholders|i\s+hope\s+this\s+(?:message|email)\s+finds\s+you\s+well|(?:we'?re|we\s+are|i'?m|i\s+am)\s+(?:so\s+|very\s+|truly\s+)?(?:excited|thrilled|delighted)\s+(?:about|to|by)\s+the\s+(?:possibility|opportunity|prospect)|delve|leverag(?:e|ing)|synerg(?:y|ies)|seamless(?:ly)?|foster(?:ing)?|elevat(?:e|ing)\s+(?:the|our|your)|in\s+today'?s\s+(?:\w+\s+)?(?:world|landscape|age)|valuable\s+insights?|mutually\s+beneficial|don'?t\s+hesitate\s+to\s+reach\s+out|look\s+forward\s+to\s+the\s+opportunity|furthermore|moreover|tapestry|testament\s+to)\b/gi;
export function aiPhrases(draft: string): string[] {
  return [...new Set((draft.match(AI_PHRASES) || []).map((x) => x.toLowerCase()))];
}

// numbers in the draft that aren't anywhere in what they gave ("12,200" = "12200" = "12.2k"; "68K" = "68,000")
const numVals = (t: string): number[] =>
  [...(t || '').matchAll(/(\d[\d,.]*)\s*(k|K)?(?![\d])/g)].map((m) => {
    const n = Number(m[1].replace(/,(?=\d{3})/g, '').replace(/,/g, '.'));
    return m[2] ? n * 1000 : n;
  }).filter((n) => Number.isFinite(n));
export function inventedNumbers(draft: string, source: string): number[] {
  const known = new Set(numVals(source).map((n) => Math.round(n)));
  return [...new Set(numVals(draft.replace(/\[[^\]]*\]/g, ' ')).map((n) => Math.round(n)))].filter((n) => n >= 20 && !known.has(n) && !(n >= 1900 && n <= 2100));
}

// Nexus's Aussie / texting voice leaking into a draft for someone else ("we reckon this could be a ripper collaboration")
const DRAFT_SLANG: Array<[RegExp, string]> = [
  [/\bwe\s+reckon\b/gi, 'we think'], [/\bi\s+reckon\b/gi, 'I think'], [/\breckon\b/gi, 'think'], [/\b(?:a\s+)?ripper\b/gi, 'a great'], [/\bheaps\s+of\b/gi, 'lots of'], [/\bheaps\b/gi, 'a lot'],
  [/\s*,?\s*\b(?:eh|ahlie|styll|wallahi)\b\??/gi, ''], [/\bmans\s+is\b/gi, 'I am'], [/\bstoked\b/gi, 'really happy'], [/\bkeen\s+as\b/gi, 'really keen'], [/,?\s*\bmate\b/gi, ''], [/\bbloody\s+/gi, ''], [/\barvo\b/gi, 'afternoon'], [/\bgng\b\s*/gi, ''], [/\bngl\b\s*/gi, ''],
  [/\bu\b/g, 'you'], [/\bur\b/g, 'your'], [/\bb4\b/gi, 'before'], [/\bsmth\b/gi, 'something'], [/\bpromo\b/gi, 'promotion'],
];
export function deslangDraft(draft: string): string {
  let out = draft;
  for (const [re, to] of DRAFT_SLANG) out = out.replace(re, to);
  return out.replace(/\ba\s+a\s+great\b/gi, 'a great').replace(/[ \t]{2,}/g, ' ');
}

/** Numbers they gave (≥ 20) that the piece dropped — a rewrite that loses "5,000" lost a fact. */
export function missingNumbers(draft: string, source: string): number[] {
  const have = new Set(numVals(draft).map((n) => Math.round(n)));
  const src = (source || '').replace(/(?:^|\n)\s*(?:best\s+regards|kind\s+regards|regards)[\s\S]*?(?=\n\s*\n|$)/i, ' ');
  return [...new Set(numVals(src).map((n) => Math.round(n)))].filter((n) => n >= 20 && !have.has(n) && !(n >= 1900 && n <= 2100));
}

/** Last touches: a capital first letter; the sign-off gets the real names ("[Your Name] and Andrezj" → "Casseurt & Andrezj"). */
export function polishDraft(draft: string, source: string, author = ''): string {
  let out = deslangDraft(draft || '').replace(/^\s*here\s+(?:u|you)\s+go\s*:?\s*/i, '').replace(/^(\p{Ll})/u, (c) => c.toUpperCase());
  // the names it was addressed to; else (their own draft) the person asking
  const to = addressedTo(source) || (author && !/^(?:tester|anon|flowtester|estester)$/i.test(author) ? author : null);
  if (to) {
    const lines = out.split('\n');
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 3); i--) {
      if (/\[(?:your|their|our)\s+names?\]|\bnexus\b/i.test(lines[i]) && lines[i].split(/\s+/).length <= 6) {
        lines[i] = to;
        break;
      }
    }
    out = lines.join('\n');
  }
  // a reply to their message always opens and closes like one (the model sometimes jumps straight to the first header)
  if (writingKind(source) === 'reply-to') {
    const paras = out.split(/\n\s*\n/);
    if (!/^\s*(?:hey|hi|hello|dear|yo|bonjour|hola)\b/i.test(paras[0] || '')) paras.unshift('Hey!\n\nThanks for getting back to us, we really appreciate it.');
    // his one-line comment glued under the sign-off ("Casseurt & Andrezj\nNah, …") is its own paragraph
    const names0 = addressedTo(source);
    if (names0) {
      const lp = (paras[paras.length - 1] || '').split('\n');
      const at = lp.findIndex((l) => l.trim() === names0);
      if (at >= 0 && at < lp.length - 1) paras.splice(paras.length - 1, 1, lp.slice(0, at + 1).join('\n'), lp.slice(at + 1).join(' ').trim());
    }
    // his one-line comment after the piece stays last
    const last = paras[paras.length - 1] || '';
    const tail = paras.length >= 3 && !/\*\*|^\s*[-*•]/.test(last) && last.split('\n').length === 1 && last.split(/\s+/).length <= 20 && !/\b(?:let\s+us\s+know|thanks|cheers|regards|best)\b/i.test(last) ? [paras.pop() as string] : [];
    const names = addressedTo(source);
    const signed = names ? paras.slice(-2).join('\n').includes(names) : /\n\s*(?:thanks(?:\s+again)?|cheers|best(?:\s+regards)?|regards)\s*,?\s*\n/i.test(`\n${paras.slice(-1)[0]}`);
    if (names && !signed) paras.push(`Thanks again,\n${names}`);
    // the names alone with no "thanks" before them → "Thanks again," on top
    else if (names && paras[paras.length - 1].trim() === names) paras[paras.length - 1] = `Thanks again,\n${names}`;
    // never dissing the piece he just handed over ("nah it still sounds like a corporate pamphlet")
    if (tail.length && /\b(?:still\s+sounds|sounds\s+(?:like\s+)?(?:a\s+)?(?:corporate|ai|bot|robot)|corporate|pamphlet|cringe|mid|trash|awful|bad|boring)\b/i.test(tail[0])) tail.pop();
    out = [...paras, ...tail].join('\n\n');
  }
  // a bare "[Placeholder]" says nothing — name what goes there
  out = out.replace(/\[\s*placeholder\s*\]/gi, '[Discord / channel]');
  return out.trim();
}
