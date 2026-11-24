/* Remembering: which memories come back for this message. Only those go in the prompt (never his whole life).
   The score of each memory, like a person's recall:
     words     what the message and the memory share (both languages; "ton père" finds his dad), BM25-style, rare words count more
     meaning   bge-m3 similarity, when the vectors are there (memory/vectors.ts); otherwise words alone
     people    a person or place named in the message, and in the memory
     time      "yesterday" finds yesterday; "when you were a kid" finds childhood; "this week" finds this week
     weight    how much it matters to him (importance) and how vivid it still is
     recency   for everyday things: recent ones first (what he did yesterday, not in 2023)
     mood      congruence: when he's sad, sad memories come back more easily (and happy ones when he's happy)
   Then spreading activation: the best memories bring their linked ones (the same event, the same people) a little. */
import { PEOPLE } from '../identity/profile.ts';
import { resolveWhen, daysBetween, local, whenMs } from './chronology.ts';
import type { Memory } from '../types.ts';

const STOP = new Set(('the a an of to in on at for and or but is are was were be been it its this that these those i you he she we they me my your his her our their what who how why when where which with about do does did have has had so just like really very not no yes ok okay oh hey yo bro de la le les des du un une et ou est sont pour avec sur dans qui que quoi comment pourquoi quand quel quelle je tu il elle on nous vous ils ce cet cette mon ma mes ton ta tes son sa ses pas ne ben ca ça tsé genre faque là la pis' +
  // (texting filler and everyday verbs: in a small set of memories they're rare, so "got" / "soon" matched "dad got the truck stuck")
  ' got get gets getting gonna wanna gotta any some soon now then still also too much many more all can could would should will want know think say said see go going went come came make made take thing things stuff time day lol lmao haha hahaha thx thanks pls plz fr ngl tbh rn idk omg wow nah yeah yea yep sup wyd hbu wbu smth something anything nothing u ur r ya im i\'m dont don\'t cant can\'t one two out up down off over back after before only even ever never always lot lots kinda sorta pretty right well good bad cool nice fait faire fais avoir eu as ai suis es était veux peux vais va vas aller dit dire chose choses temps jour mais aussi encore déjà deja toujours jamais rien quelque tout tous toute toutes bin ouin ouais oui non mdr lol').split(' '));
const SYN: Record<string, string> = { pere: 'dad', papa: 'dad', father: 'dad', "p'pa": 'dad', mere: 'mom', maman: 'mom', mother: 'mom', soeur: 'sister', frere: 'brother', chien: 'dog', chat: 'cat', grandpa: 'grandfather', grandmere: 'grandmother', grandma: 'grandmother', job: 'work', travail: 'work', boulot: 'work', ecole: 'school', cegep: 'school', foot: 'soccer', football: 'soccer', hiver: 'winter', neige: 'snow', ordi: 'computer', ordinateur: 'computer', pc: 'computer', jeu: 'game', jeux: 'games', musique: 'music', chanson: 'song', fete: 'birthday', anniversaire: 'birthday', blonde: 'girlfriend', chum: 'friend', ami: 'friend', amie: 'friend', amis: 'friends', souper: 'dinner', diner: 'lunch', peche: 'fishing', pecher: 'fishing', camp: 'camp', chalet: 'camp', enfant: 'kid', petit: 'kid', enfance: 'childhood', mort: 'died', decede: 'died', pleurer: 'cried', pleure: 'cried', hockey: 'hockey', barca: 'barça', barcelone: 'barcelona', match: 'game', partie: 'game' };

export const SPORTS_TALK = /\b(barça|barca|barcelona|match|game|score|won|lost|win|lose|habs|canadiens?|hockey|soccer|football|foot|la ?liga|champions|villarreal|madrid|partie|but|gagn\w*|perdu)\b/i;
export function terms(s: string): string[] {
  const out: string[] = [];
  for (let w of String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'").split(/[^\p{L}\p{N}']+/u)) {
    w = w.replace(/^(?:l|d|j|m|t|s|c|qu|n)'/, ''); if (w.length < 3 || STOP.has(w)) continue;
    out.push(SYN[w] || w); if (w.length > 5 && w.endsWith('s')) out.push(w.slice(0, -1));
  }
  return out;
}
/** a date to compare (a year counts as its middle, a month as its 15th) */
const dayOf = (s: string): string => (s.length === 4 ? s + '-07-01' : s.length === 7 ? s + '-15' : s.length > 10 ? local(new Date(s)).date : s.slice(0, 10));
const textOf = (m: Memory): string => [m.summary, m.detail || '', m.tags.join(' '), m.people.join(' '), m.places.join(' '), m.reinterpretation || ''].join(' ');

/** the people a message is about (ids from identity/profile.ts) */
export function peopleIn(text: string): string[] {
  const t = ' ' + String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’]/g, "'") + ' ';
  return PEOPLE.filter((p) => p.keys.some((k) => { const w = k.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); return new RegExp('[^\\p{L}]' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^\\p{L}]', 'u').test(t); })).map((p) => p.id);
}

export interface RecallOptions {
  now: Date;
  /** −1 … 1: his mood right now (for mood congruence) */
  moodValence: number;
  /** a bge-m3 vector of the message, and the memories' vectors (by id), when available */
  qvec?: number[] | null;
  vectors?: Map<string, { v: Int8Array; s: number }>;
  k?: number;
  /** the conversation so far (recent turns weigh in a little, so a follow-up still finds the memory) */
  context?: string;
}
export interface Recalled { m: Memory; score: number; why: string[] }

export function recall(mems: Memory[], query: string, o: RecallOptions): Recalled[] {
  if (!mems.length) return [];
  const qt = terms(query), ct = o.context ? terms(o.context) : [];
  const df = new Map<string, number>(); const docs = mems.map((m) => { const ts = new Set(terms(textOf(m))); ts.forEach((w) => df.set(w, (df.get(w) || 0) + 1)); return ts; });
  const N = mems.length; const idf = (w: string): number => Math.log(1 + (N - (df.get(w) || 0) + 0.5) / ((df.get(w) || 0) + 0.5));
  const qWho = peopleIn(query + ' ' + (o.context || '').slice(-300));
  const when = resolveWhen(query, o.now); const today = local(o.now).date;
  const childhood = /\b(kid|child|childhood|little|young|grow(?:ing)? up|enfant|enfance|petit|jeune|quand t'etais|quand tu etais|when you were)\b/i.test(query.normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const recentAsk = /\b(today|yesterday|this week|lately|recently|this weekend|tonight|wyd|what are you doing|what did you do|aujourd'hui|hier|cette semaine|dernierement|en fin de semaine|ce soir|tu fais quoi|t'as fait quoi|qu'est-ce que t'as fait|quoi de neuf|what'?s new|how was your)\b/i.test(query.normalize('NFD').replace(/[̀-ͯ]/g, ''));
  let qn = 0; if (o.qvec) { for (const x of o.qvec) qn += x * x; qn = Math.sqrt(qn) || 1; }
  const sporty = SPORTS_TALK.test(query + ' ' + (o.context || '').slice(-200));
  const out: Recalled[] = mems.map((m, i) => {
    const why: string[] = []; let s = 0;
    if (m.source === 'world' && !sporty) return { m, score: 0, why }; // (a match result comes back only when they talk sports)
    let lex = 0; for (const w of new Set(qt)) if (docs[i].has(w)) lex += idf(w); for (const w of new Set(ct)) if (docs[i].has(w)) lex += idf(w) * 0.25;
    if (lex) { s += Math.min(1, lex / 6) * 0.5; why.push('words'); }
    const vv = o.vectors && o.vectors.get(m.id);
    if (o.qvec && vv && vv.v.length === o.qvec.length) { let dot = 0; for (let d = 0; d < vv.v.length; d++) dot += vv.v[d] * o.qvec[d]; const cos = (dot * vv.s) / qn; if (cos > 0.45) { s += (cos - 0.45) * 1.4; why.push('meaning'); } }
    const ppl = qWho.filter((p) => m.people.includes(p)).length; if (ppl) { s += 0.18 * ppl; why.push('people'); }
    if (when && !('future' in when && when.future)) {
      const dd = Math.abs(daysBetween(dayOf(m.when.start), dayOf(when.start)));
      if (when.precision === 'day' || when.precision === 'time') { if (dayOf(m.when.start) === dayOf(when.start)) { s += 0.45; why.push('that day'); } else if (dd <= 2 && m.when.precision !== 'year') s += 0.08; }
      else if (m.when.start.startsWith(when.start.slice(0, when.precision === 'year' ? 4 : 7))) { s += 0.3; why.push('that time'); }
    }
    if (childhood && (m.kind === 'childhood' || (m.when.age != null && m.when.age <= 12))) { s += 0.25; why.push('childhood'); }
    const ageDays = Math.max(0, (o.now.getTime() - whenMs(m.when)) / 864e5);
    if (recentAsk && (m.kind === 'daily' || m.kind === 'conversation' || m.kind === 'plan' || m.kind === 'life-event') && ageDays < 10) { s += 0.35 * (1 - ageDays / 10); why.push('recent'); }
    if (m.kind === 'plan' && daysBetween(today, m.when.start.slice(0, 10)) >= -1 && daysBetween(today, m.when.start.slice(0, 10)) <= 21 && /\b(plan|next|soon|bientot|prochain|demain|tomorrow|weekend|fin de semaine|coming up|s'en vient|show|exams?|finals?|examens?|project|projet)\b/i.test(query)) { s += 0.2; why.push('upcoming'); }
    if (!s) return { m, score: 0, why };
    s += m.importance * 0.12 + m.vividness * 0.05 + Math.min(0.05, m.recalls * 0.01);
    // mood congruence (only lifts what was already relevant)
    s += Math.max(0, o.moodValence * m.valence) * 0.08;
    if ((m.kind === 'daily' || m.kind === 'conversation') && ageDays > 30 && !m.permanent) s *= 0.6; // (the little things fade; permanent memories don't)
    return { m, score: s, why };
  }).filter((r) => r.score > 0.26).sort((a, b) => b.score - a.score); // (importance + vividness alone are ~0.16: one weak shared word isn't "relevant")
  // spreading activation: linked memories of the best few come along, a little weaker
  const k = o.k || 6; const top = out.slice(0, k); const have = new Set(top.map((r) => r.m.id));
  const byId = new Map(mems.map((m) => [m.id, m]));
  for (const r of top.slice(0, 3)) for (const l of r.m.links) { const lm = byId.get(l); if (lm && !have.has(l) && top.length < k + 2) { top.push({ m: lm, score: r.score * 0.55, why: ['linked to ' + r.m.id] }); have.add(l); } }
  return top;
}
