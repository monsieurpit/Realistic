/* Québec French for the human persona: what's in a message (so he understands "j'ai la chienne", "y fait frette en
   tabarnak"), which expressions fit how he feels right now (a handful, primed in his notes, rotating so he doesn't repeat
   himself), and France's French removed from what he writes. */
import fs from 'node:fs';
import path from 'node:path';
import { CORPUS, FRANCE_TO_QC, type Entry, type Register } from './corpus.ts';
import { SACRES, STACKS } from './sacres.ts';
import type { Emotion } from '../../types.ts';

export interface Word { w: string; fr: string; en: string; reg: Register; tags: string[]; group: string }

let ALL: Word[] | null = null;
export function lexicon(): Word[] {
  if (ALL) return ALL;
  const out: Word[] = [];
  for (const [group, list] of Object.entries(CORPUS)) for (const [w, fr, en, reg, tags] of list as Entry[]) out.push({ w, fr, en, reg, tags: tags.split(' '), group });
  for (const s of SACRES) for (const u of s.uses) out.push({ w: u.form.replace(/!$/, ''), fr: u.meaning, en: u.meaning, reg: 'v', tags: ['sacre', 'intensity' + s.intensity], group: 'sacres' });
  for (const s of SACRES) for (const soft of s.soft) out.push({ w: soft, fr: 'sacre adouci (' + s.base + ')', en: 'softened swear (' + s.base + ')', reg: 'f', tags: ['sacre-soft'], group: 'sacres' });
  // Pat's original dictionary (544 words: things, food, verbs, idioms, people…)
  try {
    const j = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '..', '..', '..', '..', 'data', 'quebecois.json'), 'utf8')) as { entries: Array<{ w: string; fr: string; en: string; g: string }> };
    const have = new Set(out.map((x) => x.w.toLowerCase()));
    for (const e of j.entries) if (e.g !== 'pat-voice' && !have.has(e.w.toLowerCase())) out.push({ w: e.w, fr: e.fr, en: e.en, reg: 'f', tags: [e.g], group: e.g });
  } catch { /* the original dictionary is optional here */ }
  ALL = out; return out;
}
export const lexiconSize = (): number => lexicon().length;

const norm = (t: string): string => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'");
const SKIP = new Set(['ok', 'bye', 'allo', 'salut', 'correct', 'parfait', 'full', 'trop', 'chill', 'bro', 'genre', 'la', 'là', 'ben', 'pis', 'flex', 'random', 'nice', 'cool', 'fine', 'job', 'game', 'party', 'vibe', 'anyway', 'bref', 'sérieux', 'passer', 'compter', 'un but', 'parfait']);

/** the Québec words and sacres in a message, with what they mean (for his notes, so he reads them right) */
export function understand(text: string, max = 6): Word[] {
  const t = ' ' + norm(text) + ' '; const out: Word[] = [];
  for (const e of lexicon()) {
    const w = norm(e.w).replace(/\s*\(.*\)$/, '').replace(/\s*\/.*$/, '').replace(/[!?.]$/, '').trim();
    if (w.length < 3 || SKIP.has(w)) continue;
    const re = new RegExp('(^|[^\\p{L}])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^\\p{L}]|$)', 'u');
    if (re.test(t) && !out.some((o) => norm(o.w) === norm(e.w))) out.push(e);
    if (out.length >= max) break;
  }
  return out;
}

/** how heavy the sacres in a message are (0: none … 5: tabarnak), so he matches the energy, or doesn't */
export function sacreLevel(text: string): number {
  const t = norm(text); let lvl = 0;
  for (const s of SACRES) if (s.spellings.some((sp) => new RegExp('(^|[^\\p{L}])' + norm(sp).replace(/'/g, "'?") + '\\w*', 'u').test(t))) lvl = Math.max(lvl, s.intensity);
  return lvl;
}

const EMO_TAGS: Partial<Record<Emotion, string[]>> = {
  surprise: ['surprise'], shock: ['shock', 'disbelief'], disbelief: ['disbelief'], excitement: ['excitement'], happiness: ['joy', 'approval'], amusement: ['amusement', 'humour'],
  frustration: ['frustration'], irritation: ['irritation'], anger: ['anger'], sadness: ['sadness'], disappointment: ['disappointment'], fatigue: ['fatigue'],
  anxiety: ['anxiety'], fear: ['fear'], embarrassment: ['embarrassment'], affection: ['affection'], loneliness: ['loneliness'], confusion: ['confusion'],
  uncertainty: ['uncertainty', 'confusion'], relief: ['relief'], boredom: ['boredom'], motivation: ['motivation'], hope: ['hope', 'comfort'], nostalgia: ['nostalgia', 'sadness']
};

/** a few expressions that fit how he feels right now; `rude` allows the vulgar ones; `turn` rotates the choice */
export function primeFor(feelings: Emotion[], opts: { rude: boolean; turn: number; topic?: string; n?: number }): Word[] {
  const tags = new Set(feelings.flatMap((f) => EMO_TAGS[f] || [])); if (opts.topic) tags.add(opts.topic);
  const pool = lexicon().filter((e) => e.group !== 'sacres' && (opts.rude || e.reg !== 'v') && e.tags.some((t) => tags.has(t)));
  const disc = lexicon().filter((e) => e.group === 'discourse' || e.group === 'youth');
  const pick = (list: Word[], n: number, salt: number): Word[] => { const out: Word[] = []; for (let i = 0; i < list.length && out.length < n; i++) { const e = list[(opts.turn * 7 + salt + i * 13) % list.length]; if (!out.includes(e)) out.push(e); } return out; };
  return [...pick(pool, (opts.n || 5) - 2, 3), ...pick(disc, 2, 11)];
}

/** France's French out of a Québec French reply */
export function quebecize(text: string): string {
  let out = String(text || '').replace(/’/g, "'"); // (the model's curly apostrophes: "T’inquiète" must match too)
  for (const [re, w] of FRANCE_TO_QC) out = out.replace(re, (m) => (m[0] !== m[0].toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w));
  // fillers piled up ("dawson pis faque ben là"): a person uses one at a time
  out = out.replace(/(?<![\p{L}])(pis|faque|ben là|ben|tsé|genre)(?:[\s,]+(?:pis|faque|ben là|ben|tsé|genre)(?![\p{L}]))+/giu, '$1');
  return out;
}

/** how Québec French works, for his instructions (short: the model already knows French; this sets the dialect) */
export const QC_STYLE = `When you speak French, it's Québec French from Montréal, the way you talk with friends: "chu", "t'es", "y'a", "j'pense", "j'sais pas", "tsé", "genre", "faque", "pis", "ben", "là", "astheure", "tantôt", "à soir", the question "-tu" ("tu viens-tu?", "c'est-tu bon?"), "pantoute", "en masse", "c'est malade", "c'est plate", "c'est poche", "ça a pas d'allure", "voyons donc", "ben là", "mets-en", "chu brûlé", "avoir la chienne", "il fait frette", "mon chum", "ma blonde", "une job", "mon cell", "le dep", and English words dropped in the Montréal way ("c'est full random", "j'suis down"). Never France's French (no "ouais", "mec", "mon pote", "bagnole", "kiffer", "vachement", "putain", "portable" for a phone, "week-end"). Sacres (tabarnak, câlice, crisse, ostie, ciboire, calvaire, sacrament) are real Québec swearing with their own grammar: "Tabarnak!", "frette en tabarnak", "un ostie de bon show", "je m'en câlisse", "crisse ton camp", stacked when you're really mad ("${STACKS[3]}"). They're strong; use them like a real person, not in every sentence.`;
