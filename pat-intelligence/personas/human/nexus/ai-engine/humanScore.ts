// Human Score (2026-10-18, "maxed-out human" plan, phase 1): how human his chat replies read, measured on real
// conversations (the reply log), so every humanity change is proven by numbers instead of vibes.
//
// Signals (chat + roast replies only — answers, code and maths are allowed to look like answers):
//   aiPhrase      an assistant / therapist phrase ("let me know if", "as an AI", "it sounds like you're feeling")
//   interview     the reply ends with a question (people don't interview each other every line)
//   length        a reply 4x+ longer than a short message (they said 3 words, he wrote a paragraph)
//   opener        the same first two words as 3%+ of his replies
//   cuz           a dangling "cuz" (fixCuz would change it)
//   missed        he ignored what they told him (missedTheirPoint)
//   catchphrase   "im HIM" in 3%+ / "W pack" in 1%+ of replies
// Score = 100 − weighted rates (per 100 replies). 90+ = reads human; under 70 = a bot people can spot.

import { fixCuz, missedTheirPoint } from './v2/pipeline';
import { styleOf, styleDistance } from './v2/styleEngine';

const AI_PHRASE_RE = /\b(?:as\s+an?\s+(?:ai|language\s+model|chatbot)|let\s+me\s+know\s+if|feel\s+free\s+to|is\s+there\s+anything\s+else|hope\s+(?:this|that)\s+helps|happy\s+to\s+help|i'?m\s+here\s+to\s+help|great\s+question|it\s+sounds\s+like\s+(?:you'?re|you\s+are)\s+(?:feeling|going)|i\s+understand\s+(?:how\s+you\s+feel|your)|your\s+feelings\s+are\s+valid|certainly!|absolutely!|i\s+apologi[sz]e\s+for)\b/i;

export interface HumanRow {
  userText: string;
  reply: string;
  mode: string;
}

export interface HumanReport {
  replies: number;
  rates: Record<'aiPhrase' | 'interview' | 'length' | 'opener' | 'cuz' | 'missed' | 'catchphrase', number>;
  topOpeners: Array<{ opener: string; pct: number }>;
  score: number;
  // how close his texting style is to the members' (styleEngine.styleDistance; swearing left out on purpose)
  style: { score: number; gaps: Array<{ feature: string; members: number; nexus: number }> };
  worst: Array<{ signal: string; userText: string; reply: string }>;
}

const WEIGHT = { aiPhrase: 3, interview: 0.6, length: 0.5, opener: 0.5, cuz: 2, missed: 1.5, catchphrase: 1 };
const words = (s: string) => (s || '').trim().split(/\s+/).filter(Boolean).length;
const opener = (s: string) => (s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim().split(/\s+/).slice(0, 2).join(' ');

export function humanReport(rows: HumanRow[]): HumanReport {
  const chat = rows.filter((r) => (r.mode === 'chat' || r.mode === 'roast') && r.reply && !/```/.test(r.reply));
  const n = chat.length || 1;
  const openerCount = new Map<string, number>();
  for (const r of chat) {
    const o = opener(r.reply);
    if (o) openerCount.set(o, (openerCount.get(o) || 0) + 1);
  }
  const overusedOpeners = new Set([...openerCount].filter(([, c]) => c / n >= 0.03 && c >= 3).map(([o]) => o));
  const him = chat.filter((r) => /\bi'?m\s+him\b|\bim\s+him\b/i.test(r.reply)).length / n;
  const wpack = chat.filter((r) => /\bw\s+pack\b/i.test(r.reply)).length / n;
  const count = { aiPhrase: 0, interview: 0, length: 0, opener: 0, cuz: 0, missed: 0 };
  const worst: HumanReport['worst'] = [];
  const flag = (signal: string, r: HumanRow) => {
    if (worst.length < 30) worst.push({ signal, userText: r.userText.slice(0, 120), reply: r.reply.slice(0, 160) });
  };
  for (const r of chat) {
    if (AI_PHRASE_RE.test(r.reply)) (count.aiPhrase++, flag('aiPhrase', r));
    if (/\?\s*(?:\p{Extended_Pictographic}\s*)*$/u.test(r.reply.trim())) count.interview++;
    if (r.mode === 'chat' && words(r.userText) <= 6 && words(r.reply) >= Math.max(14, words(r.userText) * 4) && !/^\s*\d+[.)]/m.test(r.reply)) (count.length++, flag('length', r));
    if (overusedOpeners.has(opener(r.reply))) count.opener++;
    if (fixCuz(r.reply) !== r.reply) (count.cuz++, flag('cuz', r));
    try {
      if (missedTheirPoint(r.userText, null, r.reply)) (count.missed++, flag('missed', r));
    } catch {
      /* a check that throws doesn't count */
    }
  }
  const pct = (c: number) => Math.round((c / n) * 1000) / 10;
  const rates = { aiPhrase: pct(count.aiPhrase), interview: pct(count.interview), length: pct(count.length), opener: pct(count.opener), cuz: pct(count.cuz), missed: pct(count.missed), catchphrase: Math.round((Math.max(0, him - 0.03) + Math.max(0, wpack - 0.01)) * 1000) / 10 };
  // Some questions back are human — only the part over 20% counts.
  const penalty = rates.aiPhrase * WEIGHT.aiPhrase + Math.max(0, rates.interview - 20) * WEIGHT.interview + rates.length * WEIGHT.length + rates.opener * WEIGHT.opener + rates.cuz * WEIGHT.cuz + rates.missed * WEIGHT.missed + rates.catchphrase * WEIGHT.catchphrase;
  return {
    replies: chat.length,
    rates,
    topOpeners: [...openerCount].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([o, c]) => ({ opener: o, pct: pct(c) })),
    score: Math.max(0, Math.min(100, Math.round(100 - penalty))),
    style: styleDistance(styleOf(chat.map((r) => r.userText)), styleOf(chat.map((r) => r.reply))),
    worst,
  };
}
