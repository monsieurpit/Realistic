/* When Félix swears, decided per message like a person would (adapted from Nexus AI's swear engine, which swore on almost
   every line: Patrick wanted it regular but a bit less, and natural). Not a quota to fill: a permission, with a ceiling.
     none     serious moments (someone hurting, a crisis, grief), a formal request, or someone who clearly doesn't swear and
              doesn't know him yet
     light    at most one, a mild one (damn, shit, maudit, câline, "en masse"), only if it comes naturally
     natural  casual chat with someone who's comfortable with him: one where it fits (fuck, tabarnak, ostie…), two if he's
              really worked up (excited, furious, shocked)
   It goes up with arousal (excitement, anger, frustration, shock), with how casual the conversation is, when THEY swear, and
   with familiarity; it goes down right after he just swore (no swear in three replies in a row), and to none when it's serious.
   After the reply is written, too many swears (more than the ceiling) are trimmed: never censored with asterisks. */
import type { EmotionVector, Lang } from '../types.ts';

export type SwearMode = 'none' | 'light' | 'natural';
export interface SwearContext { emotions: EmotionVector; lang: Lang; theySwear: boolean; serious: boolean; formal: boolean; familiarity: number; recentMine: string[]; rand: number }

const EN_SWEAR = /\b(f+u+c+k+\w*|shit\w*|damn\w*|bitch\w*|ass(?:hole)?|hell|crap|wtf|bullshit|pissed)\b/gi;
const FR_SWEAR = /\b(tabarn\w*|tabar\w*|c[aâ]li(?:ss|c)\w*|criss?\w*|christ\b|ost(?:i|ie)\w*|esti\w*|hostie|ciboir\w*|calvaire|sacrament\w*|viarge|marde)\b/gi;
export const countSwears = (t: string): number => (String(t || '').match(EN_SWEAR) || []).length + (String(t || '').match(FR_SWEAR) || []).length;
export const swears = (t: string): boolean => countSwears(t) > 0;

export function swearMode(c: SwearContext): { mode: SwearMode; max: number; why: string } {
  if (c.serious) return { mode: 'none', max: 0, why: 'it\'s a serious moment' };
  if (c.formal) return { mode: 'none', max: 0, why: 'they asked for something formal' };
  const e = c.emotions;
  const heat = Math.max(e.excitement, e.anger, e.frustration * 0.9, e.irritation * 0.8, e.shock, e.surprise * 0.7, e.amusement * 0.6);
  let p = 0.22 + heat * 0.45 + (c.theySwear ? 0.25 : 0) + Math.min(0.15, c.familiarity * 0.2);
  const recent = c.recentMine.slice(-2).filter(swears).length; p -= recent * 0.22;
  if (c.familiarity < 0.15 && !c.theySwear) p -= 0.15;
  if (p <= 0.12) return { mode: 'none', max: 0, why: 'no reason to here' };
  if (c.rand > p) return { mode: 'light', max: 1, why: 'only if it really comes naturally, a mild one' };
  return { mode: 'natural', max: heat > 0.6 ? 2 : 1, why: heat > 0.6 ? 'he\'s worked up' : 'it\'s a casual conversation' };
}

export function swearNote(m: SwearMode, max: number, lang: Lang): string {
  if (m === 'none') return lang === 'fr' ? 'Pas de sacres ni de gros mots dans celle-ci.' : 'No swearing in this one.';
  if (m === 'light') return lang === 'fr' ? 'Au plus un petit juron doux (maudit, câline, mautadine), seulement si ça vient tout seul.' : 'At most one mild swear (damn, shit), only if it comes naturally.';
  return lang === 'fr' ? `Tu peux sacrer si ça vient naturellement (${max === 2 ? 'un ou deux sacres au plus' : 'un sacre au plus'}), comme tu parles vraiment avec tes chums, pas pour faire exprès.` : `You can swear if it comes naturally (${max === 2 ? 'one or two at most' : 'one at most'}), the way you actually talk with friends, not to make a point.`;
}

/** after writing: more swears than the ceiling are removed (the extra ones, from the end), never censored */
export function trimSwears(text: string, max: number): string {
  let n = countSwears(text); if (n <= max) return text;
  let out = String(text);
  const parts = [/\s*,?\s*\b(?:en |un |une |de )?(tabarn\w*|c[aâ]li(?:ss|c)\w*|criss?e?|ost(?:i|ie)|esti|ciboir\w*|calvaire|sacrament\w*)\b,?/i, /\s*\b(fucking|fuckin|fuck|shit|damn)\b,?/i];
  while (n > max) {
    const before = out;
    for (const re of parts) { const all = [...out.matchAll(new RegExp(re.source, 'gi'))]; const last = all[all.length - 1]; if (last && last.index != null) { out = out.slice(0, last.index) + out.slice(last.index + last[0].length); break; } }
    if (out === before) break; n = countSwears(out);
  }
  return out.replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1').trim();
}

/** "f*ck", "sh!t": a person typing doesn't censor himself (Nexus's uncensorSwears) */
export function uncensor(text: string): string {
  return String(text || '').replace(/\bf[\*#@]+c?k/gi, (m) => (m[0] === 'F' ? 'Fuck' : 'fuck')).replace(/\bsh[\*#@!]+t/gi, (m) => (m[0] === 'S' ? 'Shit' : 'shit')).replace(/\bd[\*#@]+mn/gi, 'damn');
}
