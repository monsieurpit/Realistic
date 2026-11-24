/* Suggestions are evaluated, not obeyed (Félix plan 5.5, C02). "Wanna get poutine at 9?", "tu viens au party samedi?",
   "come to the gym with me tomorrow": he decides from his own life, deterministically, before he answers:

     a hard no      he has to be somewhere (his shift, his classes), he already promised something then, it's the middle
                    of the night, or the place is closed / out of reach then           → decline, or counter (another time)
     a soft no      he's broke for it, he's exhausted, or things are tense with them   → decline or postpone
     yes            otherwise                                                           → accept: it becomes a commitment

   The decision is given to his reply as its first note (he says it his way); an accepted one becomes a commitment in
   LIFE (social/commitments.ts) once his reply doesn't refuse it. Nothing here comes from the model. */
import { local } from '../memory/chronology.ts';
import { obligationAt, activity as activityOf } from '../life/world.ts';
import { planActivity, type Life } from '../life/engine.ts';
import { whenSaid } from './commitments.ts';

export type Decision = 'accept' | 'decline' | 'postpone' | 'counter';
export interface Evaluation { decision: Decision; reasons: string[]; activity: string | null; date: string; minute: number | null; counter?: { date: string; minute: number }; note: string }

const ASK = /(?<!\p{L})(wanna|want to|do you want|you want to|let'?s|lets|come (?:to|with|over|by)|are you (?:free|down|coming)|u down|you down|can you come|join (?:me|us)|you coming|tu veux|ça te tente|ca te tente|viens-tu|tu viens|t'es-tu libre|es-tu libre|on va|on pourrait|veux-tu|t'es down|t'es partant)(?!\p{L})/iu;
export function isSuggestion(text: string): boolean { return ASK.test(text) && (!!planActivity(text) || whenSaid(text, new Date()).said || /\b(party|movie|film|game|match|show|souper|dinner|lunch|dîner|bouffe|eat|manger|hang|chill)\b/i.test(text)); }

const hhmm = (m: number): string => { const h = Math.floor(m / 60) % 24, mm = m % 60; return (h % 12 || 12) + (mm ? ':' + String(mm).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); };

/** what he decides about it, and why (his own life decides) */
export function evaluate(text: string, now: Date, life: Life, o: { lang: 'en' | 'fr'; tension?: number; name?: string } = { lang: 'en' }): Evaluation {
  const fr = o.lang === 'fr'; const w = whenSaid(text, now); const act = planActivity(text);
  const L = local(now); const nowMin = L.h * 60 + L.min;
  const minute = w.minute ?? (w.date === L.date ? Math.min(23 * 60, Math.max(nowMin + 60, 19 * 60)) : 19 * 60);
  const at = new Date(now.getTime() + ((Date.parse(w.date + 'T12:00:00Z') - Date.parse(L.date + 'T12:00:00Z')) / 60000 + (minute - nowMin)) * 60000);
  const wd = local(at).wd;
  const hard: string[] = [], soft: string[] = [];
  const ob = obligationAt(wd, minute, w.date); if (ob) hard.push(ob === 'shift' ? (fr ? 'tu travailles à la shop à ce moment-là' : 'you\'re working your shift at the shop then') : (fr ? 't\'es en cours à Dawson à ce moment-là' : 'you\'re in class at Dawson then'));
  const clash = life.commitments.around(w.date, minute).filter((c) => c.kind !== 'task'); if (clash.length) hard.push((fr ? 'tu as déjà promis : ' : 'you already said yes to something then: ') + clash[0].text);
  if (minute >= 24 * 60 + 60 || (minute >= 60 && minute < 7 * 60)) hard.push(fr ? 'c\'est en pleine nuit' : 'it\'s the middle of the night');
  const a = act ? activityOf(act) : undefined;
  if (a && !a.places.includes('anywhere') && !a.places.includes('home')) {
    const open = a.places.filter((p) => life.world.get('place:' + p) && life.world.isOpen('place:' + p, at));
    if (!open.length) hard.push(fr ? 'c\'est fermé à ce moment-là' : 'the place is closed then');
  }
  const cost = a ? life.world.activityPrice(a.id, a.cost || 0) : 0; if (cost && cost > life.state.money) soft.push(fr ? 't\'as pas l\'argent pour ça' : 'you\'re broke for that');
  const soon = (at.getTime() - now.getTime()) / 3600e3 < 3; if (soon && life.state.needs.energy < 0.18) soft.push(fr ? 't\'es complètement brûlé' : 'you\'re completely wiped out');
  if ((o.tension ?? 0) < -0.4) soft.push(fr ? 'ça va pas trop entre vous deux en ce moment' : 'things are tense between you two right now');
  let decision: Decision = 'accept'; let counter: { date: string; minute: number } | undefined;
  if (hard.length) {
    // another time that works: later the same day, or the same time on the next few days
    for (let d = 0; d < 4 && !counter; d++) for (const m of d === 0 ? [minute + 120, minute + 180] : [minute]) {
      const date = local(new Date(at.getTime() + d * 864e5)).date; const wd2 = local(new Date(at.getTime() + d * 864e5)).wd;
      if (m >= 23 * 60 + 30 || (d === 0 && m <= minute)) continue;
      if (!obligationAt(wd2, m, date) && !life.commitments.around(date, m).length) { counter = { date, minute: m }; break; }
    }
    decision = counter ? 'counter' : 'decline';
  } else if (soft.length) decision = soft.some((s) => /brûlé|wiped/.test(s)) ? 'postpone' : 'decline';
  const why = [...hard, ...soft];
  const day = (date: string): string => (date === L.date ? (fr ? 'aujourd\'hui' : 'today') : date === local(new Date(now.getTime() + 864e5)).date ? (fr ? 'demain' : 'tomorrow') : new Date(date + 'T12:00:00Z').toLocaleDateString(fr ? 'fr-CA' : 'en-CA', { weekday: 'long', timeZone: 'UTC' }));
  const note = decision === 'accept'
    ? (fr ? 'Ils te proposent quelque chose (' + day(w.date) + ' vers ' + hhmm(minute) + ') : t\'es libre pis ça te tente. Dis oui, clairement.' : 'They\'re suggesting something (' + day(w.date) + ' around ' + hhmm(minute) + '): you\'re free and you\'re down. Say yes, clearly.')
    : decision === 'counter'
      ? (fr ? 'Ils te proposent quelque chose, mais ' + why[0] + '. Dis non pour ce moment-là, pis propose plutôt ' + day(counter!.date) + ' vers ' + hhmm(counter!.minute) + '.' : 'They\'re suggesting something, but ' + why[0] + '. Say you can\'t then, and offer ' + day(counter!.date) + ' around ' + hhmm(counter!.minute) + ' instead.')
      : decision === 'postpone'
        ? (fr ? 'Ils te proposent quelque chose, mais ' + why[0] + '. Dis pas ce soir, une autre fois.' : 'They\'re suggesting something, but ' + why[0] + '. Say not tonight, another time.')
        : (fr ? 'Ils te proposent quelque chose, mais ' + why[0] + '. Dis non, simplement, avec la vraie raison.' : 'They\'re suggesting something, but ' + why[0] + '. Say no, simply, with the real reason.');
  return { decision, reasons: why, activity: act, date: w.date, minute, counter, note };
}

/** did his reply refuse (so an "accept" doesn't become a commitment if he said no anyway) */
export function refused(reply: string): boolean { return /(?<!\p{L})(can'?t|cannot|nah|no+|nope|not tonight|another time|pas capable|peux pas|j'peux pas|chu pas capable|non|une autre fois|pas ce soir)(?!\p{L})/iu.test(reply); }
