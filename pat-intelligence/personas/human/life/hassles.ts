/* Daily hassles, with causes (roadmap §19, §80.1; docs/FELIX-LIFE-EVENTS.md §8). Bad things happen to people most days in
   small ways (a stressor on about 40% of days in daily-diary studies [Almeida 2005, NSDE]). They don't come from a list
   drawn at random: each one here is a RISK that exists only in a situation, with a chance set by what's actually going on
   (how sleepy he is, whether he's rushing, the ice, his skill, the deadline, how tense the other person is). The world's
   dice only decide whether a risk that is really there comes true, the way it does for anyone. Each has a cause he can
   see, and consequences (time, money, his feelings, a relationship) that LIFE applies (life/engine.ts › hassle()).

   The rates are this model's, set per event from plausibility BEFORE comparing the total with the diary data (the
   comparison is a held-out check, test/unit/felix-hassles.test.js, not something they were tuned to). Deterministic. */
import { dice } from '../cognition/core/dice.ts';
import type { EmotionDelta } from '../types.ts';

export interface Hassle {
  id: string; text: string; textFr: string; why: string; feel: EmotionDelta; importance: number;
  money?: number; minutes?: number; people?: string[]; relation?: { id: string; trust?: number; closeness?: number; stress?: number }; valence?: number;
  /** something that changes what follows (LIFE reads it): his charger is at home, he's late, the laptop is dead */
  effect?: 'no-charger' | 'no-opus' | 'late';
}
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const roll = (key: string, p: number): boolean => dice('hassle:' + key) < clamp(p);

/** leaving a place: what he forgets, the ice, the metro */
export function onTheWay(c: { key: string; fromHome: boolean; sleepy: number; rushing: boolean; control: number; laptop: boolean; walk: boolean; metro: boolean; ice: boolean; dark: boolean }): Hassle[] {
  const out: Hassle[] = []; const tired = Math.max(0, c.sleepy - 0.3);
  if (c.fromHome && c.laptop && roll(c.key + ':charger', 0.015 + tired * 0.12 + (c.rushing ? 0.05 : 0) + (1 - c.control) * 0.03))
    out.push({ id: 'charger', text: 'Forgot his laptop charger at home', textFr: 'A oublié son chargeur de laptop à maison', why: c.rushing ? 'he left in a rush' : tired > 0.2 ? 'he was half asleep' : 'it happens', feel: { irritation: 0.08, frustration: 0.04 }, importance: 0.2, effect: 'no-charger' });
  if (c.fromHome && c.metro && roll(c.key + ':opus', 0.008 + tired * 0.05 + (c.rushing ? 0.03 : 0)))
    out.push({ id: 'opus', text: 'Got to the metro and his OPUS card was still at home; paid for a ticket', textFr: 'Arrivé au métro, sa carte OPUS était restée à maison; a payé un billet', why: c.rushing ? 'he left in a rush' : 'he changed jackets', feel: { irritation: 0.1, frustration: 0.05 }, importance: 0.2, money: -3.75, effect: 'no-opus' });
  if (c.metro && roll(c.key + ':missed', 0.06 + (c.rushing ? 0.08 : 0))) out.push({ id: 'missed-metro', text: 'Watched the metro doors close in his face; waited for the next one', textFr: 'A vu les portes du métro se fermer devant lui; a attendu le prochain', why: c.rushing ? 'he was running for it' : 'bad timing', feel: { irritation: 0.06 }, importance: 0.12, minutes: 5 });
  if (c.metro && roll(c.key + ':doze', Math.max(0, c.sleepy - 0.5) * 0.35))
    out.push({ id: 'doze', text: 'Dozed off on the metro and missed his stop', textFr: 'S\'est endormi dans le métro pis a manqué sa station', why: 'he was exhausted', feel: { embarrassment: 0.06, irritation: 0.08 }, importance: 0.25, minutes: 12 });
  if (c.walk && c.ice && roll(c.key + ':ice', 0.03 + tired * 0.04 + (c.dark ? 0.02 : 0) + (c.rushing ? 0.02 : 0)))
    out.push({ id: 'slip', text: 'Slipped on a patch of ice on the sidewalk; a sore hip and wet jeans', textFr: 'A glissé sur une plaque de glace sur le trottoir; une hanche qui fait mal pis des jeans mouillés', why: 'ice on the sidewalk' + (c.dark ? ', in the dark' : '') + (c.rushing ? ', and he was hurrying' : ''), feel: { embarrassment: 0.08, irritation: 0.06 }, importance: 0.3 });
  return out;
}

/** arriving late to something he had to be at */
export function late(c: { key: string; what: 'classes' | 'shift'; minutes: number; trustKarim: number }): Hassle | null {
  if (c.minutes < 6) return null;
  if (c.what === 'shift') return { id: 'late-shift', text: 'Got to the shop ' + c.minutes + ' minutes late; Karim looked at the clock and said nothing', textFr: 'Arrivé à la shop ' + c.minutes + ' minutes en retard; Karim a regardé l\'heure sans rien dire', why: 'he left too late', feel: { guilt: 0.1, anxiety: 0.06 }, importance: 0.35, people: ['karim'], effect: 'late' };
  return { id: 'late-class', text: 'Walked into class ' + c.minutes + ' minutes late, everyone turned around', textFr: 'Rentré dans le cours ' + c.minutes + ' minutes en retard, tout le monde s\'est retourné', why: 'he left too late', feel: { embarrassment: 0.1, anxiety: 0.04 }, importance: 0.3, effect: 'late' };
}

/** a stretch of an activity, lived: what can go wrong in it (rates per hour, so a longer stretch carries more) */
export function during(c: { key: string; activity: string; hours: number; wd: number; hour: number; sleepy: number; repair: number; studying: number; prepared: number | null; deadlineDays: number | null; noCharger: boolean; jayStress: number }): Hassle[] {
  const out: Hassle[] = []; const h = Math.min(4, c.hours); const tired = Math.max(0, c.sleepy - 0.3);
  if (c.activity === 'shift') {
    const busy = c.wd === 6 ? 2.2 : c.wd === 5 ? 1.4 : 1; // (Saturdays at a repair shop)
    if (roll(c.key + ':customer', (0.04 + tired * 0.04) * busy * h)) out.push({ id: 'customer', text: 'A customer got angry at him about the price of a repair', textFr: 'Un client s\'est fâché contre lui à cause du prix d\'une réparation', why: 'a customer who expected it to be cheaper', feel: { irritation: 0.1, anxiety: 0.06, embarrassment: 0.04 }, importance: 0.3 });
    if (c.wd === 6 && roll(c.key + ':slammed', 0.25 * Math.min(1, h / 3))) out.push({ id: 'slammed', text: 'The shop was slammed all afternoon; no time for a break', textFr: 'La shop a été pleine tout l\'après-midi; pas le temps de prendre une pause', why: 'a Saturday', feel: { fatigue: 0.08, irritation: 0.05 }, importance: 0.2 });
  }
  if (c.activity === 'classes') {
    if (c.prepared !== null && roll(c.key + ':quiz', 0.06 * h)) {
      const ok = c.prepared * 0.6 + c.studying * 0.4 - tired * 0.3 > 0.45;
      out.push(ok ? { id: 'quiz-ok', text: 'Surprise quiz in class; he actually knew it', textFr: 'Quiz surprise en classe; il le savait pour vrai', why: 'he\'d done the work', feel: { pride: 0.08, relief: 0.05 }, importance: 0.25, valence: 0.4 }
        : { id: 'quiz-bad', text: 'Surprise quiz in class and he blanked on half of it', textFr: 'Quiz surprise en classe pis il a blanké sur la moitié', why: c.prepared < 0.4 ? 'he hadn\'t done the readings' : 'he was too tired to think', feel: { embarrassment: 0.08, anxiety: 0.08, guilt: 0.05 }, importance: 0.35 });
    }
    if (c.noCharger && roll(c.key + ':battery', 0.5 * h)) out.push({ id: 'battery', text: 'His laptop died in the middle of class (no charger)', textFr: 'Son laptop est mort en plein cours (pas de chargeur)', why: 'he forgot his charger', feel: { frustration: 0.08, irritation: 0.05 }, importance: 0.25 });
  }
  if (c.activity === 'project' && c.deadlineDays !== null && c.deadlineDays <= 10 && roll(c.key + ':olivier', 0.12 * Math.min(1, h)))
    out.push({ id: 'olivier', text: 'Olivier still hasn\'t pushed his part of the project; Priya is fed up too', textFr: 'Olivier a toujours pas pushé sa partie du projet; Priya est tannée elle aussi', why: 'a teammate who doesn\'t do his share, ' + c.deadlineDays + ' days before the deadline', feel: { frustration: 0.12, anxiety: 0.06 }, importance: 0.3 });
  if ((c.activity === 'project' || c.activity === 'code') && roll(c.key + ':bug', (0.05 + tired * 0.1) * h))
    out.push({ id: 'bug', text: 'Lost an hour to a bug that turned out to be a typo', textFr: 'A perdu une heure sur un bug qui était juste une faute de frappe', why: tired > 0.2 ? 'he was tired' : 'it happens to everyone', feel: { frustration: 0.1, embarrassment: 0.03 }, importance: 0.2 });
  if (c.activity === 'rocket_league' && roll(c.key + ':tilt', (0.05 + c.jayStress * 0.1) * h))
    out.push({ id: 'jay-snap', text: 'Jay snapped at him after a lost game', textFr: 'Jay a pogné les nerfs contre lui après une game perdue', why: c.jayStress > 0.4 ? 'Jay was already stressed' : 'a bad loss', feel: { irritation: 0.08, sadness: 0.03 }, importance: 0.25, people: ['jay'], relation: { id: 'jay', closeness: -0.01 } });
  return out;
}

/** at a counter: the line, what they're out of (peak hours and the place decide) */
export function atCounter(c: { key: string; activity: string; hour: number; wd: number }): Hassle | null {
  const peak = (c.hour >= 12 && c.hour < 13.5) || (c.wd === 6 && c.hour >= 11 && c.hour < 14) || (c.activity === 'coffee' && c.hour >= 7.5 && c.hour < 9);
  if (roll(c.key + ':line', peak ? 0.3 : 0.04)) return { id: 'line', text: 'The line was out the door; waited twenty minutes', textFr: 'La file sortait dehors; a attendu vingt minutes', why: peak ? 'the rush' : 'bad luck', feel: { irritation: 0.07, boredom: 0.04 }, importance: 0.15, minutes: 20 };
  if (roll(c.key + ':out', 0.04)) return { id: 'sold-out', text: c.activity === 'coffee' ? 'Tim\'s Iced Capp machine was broken' : 'They were out of what he wanted', textFr: c.activity === 'coffee' ? 'La machine à Iced Capp du Tim était brisée' : 'Il leur en restait pu', why: 'the place', feel: { disappointment: 0.06, irritation: 0.04 }, importance: 0.12 };
  return null;
}

/** at home, once a day: the people and the dog he lives with */
export function atHome(c: { key: string; chloeHome: boolean; chloeMood: number; biscuitAge: number; cold: boolean }): Hassle[] {
  const out: Hassle[] = [];
  if (c.chloeHome && roll(c.key + ':chloe', 0.04 + Math.max(0, 0.5 - c.chloeMood) * 0.1)) out.push({ id: 'chloe', text: 'Chloé took his hoodie (again) and won\'t give it back', textFr: 'Chloé a pris son hoodie (encore) pis veut pas lui redonner', why: 'Chloé', feel: { irritation: 0.07, amusement: 0.02 }, importance: 0.15, people: ['chloe'] });
  if (roll(c.key + ':biscuit', 0.02 + Math.max(0, c.biscuitAge - 10) * 0.012 + (c.cold ? 0.02 : 0))) out.push({ id: 'biscuit', text: 'Biscuit could barely get up the stairs this morning', textFr: 'Biscuit était presque pas capable de monter les marches à matin', why: 'his arthritis' + (c.cold ? ', worse in the cold' : ''), feel: { sadness: 0.08, anxiety: 0.06 }, importance: 0.35, people: ['biscuit'] });
  return out;
}

/** when a parent brings something up: a talk, or a fight, depending on both of them right then */
export function talkOrFight(c: { key: string; topic: 'sleep' | 'dep' | 'other'; his: { irritation: number; fatigue: number; stress: number }; theirStress: number; trust: number }): 'talk' | 'fight' {
  const touchy = c.topic === 'dep' ? 0.25 : c.topic === 'sleep' ? 0.1 : 0.03;
  const p = touchy + c.his.irritation * 0.35 + c.his.fatigue * 0.15 + c.his.stress * 0.15 + c.theirStress * 0.25 - c.trust * 0.2;
  return roll(c.key + ':fight', p) ? 'fight' : 'talk';
}
