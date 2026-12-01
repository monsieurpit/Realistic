/* Félix's world (Project LIFE): the places he can be, how long it takes to get between them, when they're open, what he can
   do there and what each thing does to his needs and feelings. The world is separate from him: he chooses what he wants to
   do, and the world (engine.ts) checks it's possible and decides what happens. Nothing here comes from the model.

   All numbers are deterministic. Needs go from 0 (empty) to 1 (fully satisfied) and change per hour of an activity. */
import type { EmotionDelta } from '../types.ts';

export type Area = 'home' | 'verdun' | 'downtown' | 'jay';
export interface Place { id: string; name: string; area: Area; /** open at this weekday (0 = Sunday) and minute of the day */ open: (wd: number, min: number) => boolean }

const always = (): boolean => true;
const between = (a: number, b: number) => (_wd: number, m: number): boolean => m >= a && m < b;
export const PLACES: Place[] = [
  { id: 'home', name: 'home (the family duplex in Verdun)', area: 'home', open: always },
  { id: 'away', name: 'away on a trip', area: 'home', open: always }, // (beta 11, §23: out of town; life/travel.ts)
  { id: 'family', name: 'his parents\' duplex (where he grew up)', area: 'verdun', open: always }, // (beta 12, §21: once he's moved out)
  { id: 'laundromat', name: 'the laundromat on Bannantyne', area: 'verdun', open: between(7 * 60, 22 * 60) },
  { id: 'dawson', name: 'Dawson College', area: 'downtown', open: (wd, m) => wd >= 1 && wd <= 5 && m >= 7 * 60 && m < 22 * 60 },
  { id: 'shop', name: 'Haddad Informatique (the shop on Wellington)', area: 'verdun', open: (wd, m) => wd >= 1 && wd <= 6 && m >= 10 * 60 && m < 21 * 60 },
  { id: 'gaby', name: 'Chez Gaby (the casse-croûte on the corner)', area: 'verdun', open: between(11 * 60, 23 * 60 + 30) },
  { id: 'dep', name: 'the dépanneur', area: 'verdun', open: between(7 * 60, 23 * 60) },
  { id: 'tims', name: 'the Tim Hortons on Wellington', area: 'verdun', open: between(5 * 60, 23 * 60) },
  { id: 'library', name: 'the Verdun library', area: 'verdun', open: (wd, m) => wd !== 0 && m >= 10 * 60 && m < 20 * 60 },
  { id: 'park', name: 'the park by the river (Arthur-Therrien)', area: 'verdun', open: between(6 * 60, 23 * 60) },
  { id: 'jay', name: "Jay's place", area: 'jay', open: between(12 * 60, 24 * 60) },
  { id: 'mile_end', name: 'a bar in the Mile End (Noémie\'s show)', area: 'downtown', open: (_wd, m) => m >= 19 * 60 + 30 || m < 60 },
  // (4.6.0 beta 7, the expanded world: world/montreal.ts holds their real hours and positions; these are LIFE's fallbacks)
  ...([['cafe', 'Café Rapido'], ['cafe_bloc', 'Café Bloc'], ['bakery', 'Boulangerie du Coin'], ['pho', 'Phở Saigon Verdun'], ['pizza', 'Pizzeria Nonna'], ['shawarma', 'Shawarma Beyrouth'], ['sushi', 'Sushi Mika'], ['brunch', 'Chez Lili'], ['brasserie', 'Le Trèfle'], ['pharmacy', 'the Jean Coutu on Wellington'], ['pharmaprix', 'the Pharmaprix on de l\'Église'], ['walkin', 'a walk-in clinic on Wellington'], ['clsc', 'the CLSC de Verdun'], ['hospital', 'Hôpital de Verdun'], ['barber', 'Barbier Marco'], ['games', 'Pixel Échange'], ['friperie', 'Friperie Le Retour'], ['dollarama', 'the Dollarama'], ['iga', 'the IGA'], ['saq', 'the SAQ'], ['post', 'the post counter'], ['agency', 'the web agency in Griffintown'], ['office', 'an office downtown'], ['dentist', 'a dental clinic on de l\'Église'], ['auditorium', 'the Auditorium de Verdun'], ['rink', 'the outdoor rink in the park'], ['gym', 'a gym on Wellington'], ['dogpark', 'the dog park by the river'], ['community', 'the community centre'], ['culture', 'the cultural centre'], ['church', 'Église Notre-Dame-des-Sept-Douleurs']] as Array<[string, string]>).map(([id, name]) => ({ id, name, area: 'verdun' as Area, open: between(9 * 60, 21 * 60) })),
  ...([['forum', 'the Forum (Cineplex)'], ['alexis_nihon', 'Alexis Nihon'], ['atwater_market', 'Atwater Market'], ['angrignon_mall', 'Carrefour Angrignon'], ['canal', 'the Lachine Canal']] as Array<[string, string]>).map(([id, name]) => ({ id, name, area: 'downtown' as Area, open: between(10 * 60, 21 * 60) })),
  { id: 'old_port', name: 'the Old Port', area: 'downtown', open: between(6 * 60, 23 * 60) }, { id: 'angrignon_park', name: 'Angrignon Park', area: 'verdun', open: between(7 * 60, 21 * 60) }, { id: 'noemie_home', name: 'Noémie\'s apartment (the Plateau)', area: 'downtown', open: () => true }, { id: 'beach', name: 'the Verdun beach', area: 'verdun', open: between(10 * 60, 19 * 60) } /* (beta 28) */
];
export const place = (id: string): Place | undefined => PLACES.find((p) => p.id === id);

/** minutes to get from one area to another (the green line downtown) */
export function travelMinutes(from: Area, to: Area): number {
  if (from === to) return 5; // (around the corner; the same place costs nothing: engine.ts)
  const k = [from, to].sort().join('-');
  return ({ 'home-verdun': 7, 'home-jay': 10, 'jay-verdun': 8, 'downtown-home': 30, 'downtown-verdun': 28, 'downtown-jay': 32 } as Record<string, number>)[k] ?? 30;
}

export type Need = 'energy' | 'hunger' | 'social' | 'fun';
export type Needs = Record<Need, number>;
export const NEEDS: Need[] = ['energy', 'hunger', 'social', 'fun'];
/** how needs drift per hour when nothing feeds them (awake) */
export const DRIFT: Needs = { energy: -0.042, hunger: -0.11, social: -0.035, fun: -0.045 };

export type Tag = 'rest' | 'sleep' | 'food' | 'social' | 'fun' | 'explore' | 'learn' | 'study' | 'work' | 'obligation' | 'outside' | 'screen' | 'chore' | 'family' | 'training';
export interface Activity {
  id: string;
  /** what he's doing, said the way his notes say it: "at Dawson in class" */
  doing: string;
  /** the same, in Québec French (for his French conversations) */
  doingFr?: string;
  /** what the timeline says, first person past ("Went to class at Dawson") */
  past: string;
  places: string[];
  tags: Tag[];
  /** per hour of the activity, added to the needs (DRIFT still applies, except sleep) */
  needs: Partial<Needs>;
  /** felt once when the scene starts */
  feel: EmotionDelta;
  /** dollars it costs (once), or earns per hour */
  cost?: number; pay?: number;
  /** when it can happen at all (weekday 0 = Sunday, minute of the day) */
  when?: (wd: number, min: number, date: string) => boolean;
  /** needs his laptop with him */
  laptop?: boolean;
  /** someone else is part of it */
  with?: string;
}

const weekday = (wd: number): boolean => wd >= 1 && wd <= 5;
/** his classes at Dawson (weekdays): 9:00–10:30, 10:45–12:15, lunch, 13:15–15:30 (a short break around 14:15); the metro ride
 *  before the first one counts (from 8:00). Between them: a break, and lunch from 12:15 to 13:15. */
export const PERIODS: Array<[number, number]> = [[9 * 60, 10 * 60 + 30], [10 * 60 + 45, 12 * 60 + 15], [13 * 60 + 15, 15 * 60 + 30]];
export const BREAKS: Array<[number, number, 'break' | 'lunch']> = [[10 * 60 + 30, 10 * 60 + 45, 'break'], [12 * 60 + 15, 13 * 60 + 15, 'lunch'], [14 * 60 + 15, 14 * 60 + 25, 'break']];
const classTime = (wd: number, m: number, date: string): boolean => weekday(wd) && !offSchool(date) && (m >= 8 * 60 && m < PERIODS[0][1] || PERIODS.slice(1).some(([a, b]) => m >= a - 10 && m < b));
const lunchTime = (wd: number, m: number, date: string): boolean => weekday(wd) && !offSchool(date) && m >= 12 * 60 + 10 && m < 13 * 60 + 15;
/** no regular class: holidays, and the exam period (December 8 to 20) */
/** (beta 21) snow days: schools close for a big storm (LIFE adds them the morning of) */
export const SNOW_DAYS = new Set<string>();
export function offSchool(date: string): boolean { if (SNOW_DAYS.has(date)) return true; const md = date.slice(5); if (date >= '2027-01-13' && date <= '2027-05-20') return true; /* (beta 11: his last semester is the internship, not classes) */ return md >= '12-08' || md <= '01-12' || (md >= '05-20' && md <= '08-22') || md === '07-01' || md === '06-24'; }
const shiftTime = (wd: number, m: number): boolean => (wd === 3 && m >= 17 * 60 && m < 21 * 60) || (wd === 6 && m >= 9 * 60 + 30 && m < 17 * 60);
const awakeHours = (_wd: number, m: number): boolean => m >= 6 * 60 + 30 || m < 60;
/** (Félix plan 5.5) what he has to be doing at that moment anyway: his shift, his classes, or nothing */
export function obligationAt(wd: number, m: number, date: string): 'shift' | 'classes' | null { return shiftTime(wd, m) ? 'shift' : classTime(wd, m, date) && m >= 8 * 60 + 30 ? 'classes' : null; }

export const ACTIVITIES: Activity[] = [
  { id: 'sleep', doing: 'asleep', doingFr: "en train de dormir", past: 'Slept', places: ['home'], tags: ['sleep', 'rest'], needs: { energy: 0.14, hunger: 0.06, social: 0.03, fun: 0.04 }, feel: { fatigue: -0.1 } },
  { id: 'nap', doing: 'napping on your bed', doingFr: "en train de faire une sieste sur ton lit", past: 'Took a nap', places: ['home'], tags: ['rest'], needs: { energy: 0.1 }, feel: { fatigue: -0.08 }, when: (_wd, m) => m >= 12 * 60 && m < 20 * 60 },
  { id: 'classes', doing: 'in class at Dawson', doingFr: "en cours à Dawson", past: 'Went to class at Dawson', places: ['dawson'], tags: ['learn', 'obligation'], needs: { energy: -0.025, fun: -0.03, social: 0.04 }, feel: { boredom: 0.04, curiosity: 0.03 }, when: classTime, laptop: true },
  { id: 'shift', doing: 'working at the shop', doingFr: "à la job à la shop", past: 'Worked a shift at Haddad Informatique', places: ['shop'], tags: ['work', 'obligation', 'social'], needs: { energy: -0.04, social: 0.05, fun: 0.01 }, feel: { confidence: 0.05, pride: 0.03 }, pay: 16.1, when: shiftTime },
  { id: 'get_ready', doing: 'getting ready for school (shower, clothes, Biscuit)', doingFr: "en train de te préparer pour l'école (douche, linge, Biscuit)", past: 'Got ready for school', places: ['home'], tags: ['chore'], needs: { energy: 0.02 }, feel: { fatigue: -0.03 }, when: (wd, m, date) => weekday(wd) && m >= 6 * 60 + 30 && m < 8 * 60 + 40 && !offSchool(date) },
  { id: 'lunch_break', doing: 'on lunch break at Dawson (the cafeteria, or outside with classmates)', doingFr: "en pause dîner à Dawson (à la cafétéria ou dehors avec du monde de ta classe)", past: 'Had lunch at Dawson', places: ['dawson'], tags: ['food', 'social', 'rest'], needs: { hunger: 0.8, social: 0.15, fun: 0.06, energy: 0.03 }, feel: { happiness: 0.02, boredom: -0.03 }, cost: 9, when: lunchTime },
  { id: 'workout', doing: 'working out in the basement (push-ups, squats, his dad\'s old dumbbells)', doingFr: "en train de t'entraîner dans le sous-sol (push-ups, squats, les vieux haltères de ton père)", past: 'Worked out in the basement', places: ['home'], tags: ['training'], needs: { energy: -0.08, fun: 0.03 }, feel: { pride: 0.06, confidence: 0.05, fatigue: 0.05 }, when: (_wd, m) => m >= 7 * 60 && m < 22 * 60 + 30 },
  { id: 'noemie_show', doing: 'at Noémie\'s show in the Mile End (her band is playing)', doingFr: "au show de Noémie dans le Mile End (son band joue)", past: 'Went to Noémie\'s show in the Mile End', places: ['mile_end'], tags: ['social', 'fun', 'outside'], needs: { social: 0.35, fun: 0.3, energy: -0.04 }, feel: { excitement: 0.12, anxiety: 0.1 }, cost: 15, when: (_wd, m, date) => date === '2026-12-05' && m >= 19 * 60 + 30 },
  { id: 'breakfast', doing: 'eating breakfast in the kitchen', doingFr: "en train de déjeuner dans la cuisine", past: 'Had breakfast at home', places: ['home'], tags: ['food'], needs: { hunger: 0.9 }, feel: { happiness: 0.02 }, when: (_wd, m) => m >= 6 * 60 && m < 11 * 60 },
  { id: 'eat_home', doing: 'eating something at home', doingFr: "en train de manger quelque chose à la maison", past: 'Ate at home', places: ['home'], tags: ['food'], needs: { hunger: 0.8 }, feel: {}, when: awakeHours },
  { id: 'family_supper', doing: 'having supper with your family', doingFr: "en train de souper avec ta famille", past: 'Had supper with the family', places: ['home', 'family'], tags: ['food', 'family', 'social'], needs: { hunger: 0.9, social: 0.25 }, feel: { affection: 0.05, happiness: 0.03 }, when: (_wd, m) => m >= 17 * 60 + 15 && m < 19 * 60 + 15, with: 'family' },
  { id: 'poutine', doing: 'eating a poutine at Chez Gaby', doingFr: "en train de manger une poutine chez Gaby", past: 'Got a poutine at Chez Gaby', places: ['gaby'], tags: ['food', 'fun'], needs: { hunger: 0.9, fun: 0.1 }, feel: { happiness: 0.05 }, cost: 13 },
  { id: 'coffee', doing: 'getting an Iced Capp at Tim\'s', doingFr: "en train de prendre un Iced Capp au Tim", past: 'Grabbed an Iced Capp at Tim Hortons', places: ['tims'], tags: ['food'], needs: { energy: 0.12, hunger: 0.15 }, feel: { happiness: 0.02 }, cost: 4 },
  { id: 'dep_run', doing: 'at the dep buying ketchup chips', doingFr: "au dep en train d'acheter des chips au ketchup", past: 'Went to the dep for ketchup chips', places: ['dep'], tags: ['food', 'outside'], needs: { hunger: 0.3, fun: 0.04 }, feel: {}, cost: 5 },
  { id: 'study', doing: 'studying', doingFr: "en train d'étudier", past: 'Studied', places: ['home', 'library', 'dawson', 'cafe'], tags: ['study', 'learn'], needs: { energy: -0.03, fun: -0.06 }, feel: { anxiety: -0.04, confidence: 0.03, boredom: 0.03 }, laptop: true, when: awakeHours },
  { id: 'project', doing: 'working on your team\'s web dev final project (the gym booking app)', doingFr: "en train de travailler sur le projet final de web (l'app de réservation de gym)", past: 'Worked on the web dev final project', places: ['home', 'library', 'dawson', 'cafe'], tags: ['study', 'learn', 'screen'], needs: { energy: -0.03, fun: -0.02 }, feel: { anxiety: -0.05, motivation: 0.03 }, laptop: true, when: awakeHours },
  { id: 'code', doing: 'coding Biscuit Bot instead of homework', doingFr: "en train de coder Biscuit Bot au lieu de faire tes devoirs", past: 'Coded on Biscuit Bot', places: ['home'], tags: ['learn', 'explore', 'fun', 'screen'], needs: { fun: 0.12, energy: -0.02 }, feel: { curiosity: -0.05, pride: 0.03, guilt: 0.02 }, laptop: true, when: awakeHours },
  { id: 'rocket_league', doing: 'playing Rocket League with Jay', doingFr: "en train de jouer à Rocket League avec Jay", past: 'Played Rocket League with Jay', places: ['home'], tags: ['fun', 'social', 'screen'], needs: { fun: 0.3, social: 0.15, energy: -0.02 }, feel: { excitement: 0.06, amusement: 0.04 }, with: 'jay', when: (_wd, m) => m >= 15 * 60 + 30 || m < 60 },
  { id: 'youtube', doing: 'watching YouTube in your room', doingFr: "en train de regarder YouTube dans ta chambre", past: 'Watched YouTube', places: ['home'], tags: ['fun', 'rest', 'screen'], needs: { fun: 0.12, energy: 0.02 }, feel: { boredom: -0.03 }, when: awakeHours },
  { id: 'netflix', doing: 'on the couch with Biscuit, watching Netflix', doingFr: "sur le divan avec Biscuit, en train d'écouter Netflix", past: 'Watched Netflix on the couch with Biscuit', places: ['home'], tags: ['fun', 'rest', 'screen'], needs: { fun: 0.14, energy: 0.03 }, feel: { boredom: -0.04, happiness: 0.02 }, when: (_wd, m) => m >= 12 * 60 || m < 60 },
  { id: 'walk_biscuit', doing: 'walking Biscuit (slowly, he\'s old)', doingFr: "en train de promener Biscuit (lentement, il est vieux)", past: 'Walked Biscuit', places: ['home'], tags: ['outside', 'chore', 'rest'], needs: { fun: 0.06, energy: -0.02 }, feel: { affection: 0.05, happiness: 0.02 }, with: 'biscuit', when: (_wd, m) => m >= 7 * 60 && m < 22 * 60 },
  { id: 'park_walk', doing: 'walking by the river in the park', doingFr: "en train de marcher au bord du fleuve au parc", past: 'Went for a walk by the river', places: ['park'], tags: ['outside', 'explore', 'rest'], needs: { fun: 0.1, energy: -0.02 }, feel: { curiosity: -0.04, happiness: 0.03, anxiety: -0.03 }, when: (_wd, m) => m >= 7 * 60 && m < 19 * 60 + 30 },
  { id: 'read', doing: 'reading at the library', doingFr: "en train de lire à la bibliothèque", past: 'Read at the library', places: ['library'], tags: ['learn', 'explore', 'rest'], needs: { fun: 0.06 }, feel: { curiosity: -0.06 } },
  { id: 'hang_jay', doing: 'hanging out at Jay\'s place', doingFr: "chez Jay", past: 'Hung out at Jay\'s', places: ['jay'], tags: ['social', 'fun'], needs: { social: 0.3, fun: 0.25 }, feel: { happiness: 0.05, amusement: 0.05, loneliness: -0.08 }, with: 'jay', when: (wd, m) => (wd === 5 || wd === 6) && m >= 18 * 60 || (wd === 0 && m >= 13 * 60 && m < 18 * 60) },
  { id: 'text_friends', doing: 'texting the group chat', doingFr: "en train de texter dans le group chat", past: 'Texted the group chat', places: ['anywhere'], tags: ['social', 'screen'], needs: { social: 0.12, fun: 0.04 }, feel: { loneliness: -0.04 }, when: awakeHours },
  { id: 'scroll', doing: 'in bed scrolling on your phone', doingFr: "dans ton lit en train de scroller sur ton cell", past: 'Scrolled on my phone in bed', places: ['home'], tags: ['screen', 'rest'], needs: { fun: 0.05, energy: 0.01 }, feel: { boredom: 0.02 }, when: (_wd, m) => m >= 21 * 60 || m < 60 },
  // ---- (4.6.0 beta 7) the expanded world: each has a reason to happen (LIFE scores them from his state: engine.ts)
  { id: 'pharmacy_run', doing: 'at the pharmacy getting cold medicine', doingFr: "à la pharmacie en train d'acheter des pilules pour le rhume", past: 'Went to the pharmacy for cold medicine', places: ['pharmacy', 'pharmaprix'], tags: ['chore', 'outside'], needs: {}, feel: { relief: 0.03 }, cost: 14, when: (_wd, m) => m >= 9 * 60 && m < 22 * 60 },
  { id: 'walk_in', doing: 'waiting at the walk-in clinic', doingFr: "en train d'attendre au sans rendez-vous", past: 'Went to the walk-in clinic', places: ['walkin', 'clsc'], tags: ['chore'], needs: { fun: -0.04 }, feel: { anxiety: 0.03, boredom: 0.05 }, when: (_wd, m) => m >= 8 * 60 && m < 18 * 60 },
  { id: 'cafe_coffee', doing: 'having a latte at Café Rapido', doingFr: "en train de prendre un latté au Café Rapido", past: 'Had a latte at Café Rapido', places: ['cafe'], tags: ['food', 'rest'], needs: { energy: 0.08, hunger: 0.1, fun: 0.04 }, feel: { happiness: 0.02 }, cost: 5.25, when: (_wd, m) => m >= 7 * 60 && m < 21 * 60 },
  { id: 'bakery', doing: 'getting a chocolatine at the bakery', doingFr: "en train de prendre une chocolatine à la boulangerie", past: 'Got a chocolatine at the bakery', places: ['bakery'], tags: ['food'], needs: { hunger: 0.4 }, feel: { happiness: 0.03 }, cost: 6.5, when: (_wd, m) => m >= 7 * 60 && m < 12 * 60 },
  { id: 'eat_out', doing: 'eating out on Wellington', doingFr: "en train de manger au resto sur Wellington", past: 'Ate out on Wellington', places: ['pho', 'pizza', 'sushi', 'brunch'], tags: ['food', 'fun'], needs: { hunger: 0.9, fun: 0.1 }, feel: { happiness: 0.04 }, cost: 17, when: (wd, m) => (m >= 11 * 60 + 30 && m < 21 * 60) || ((wd === 0 || wd === 6) && m >= 9 * 60 && m < 11 * 60 + 30) },
  { id: 'late_shawarma', doing: 'getting a shawarma at Beyrouth', doingFr: "en train de prendre un shawarma au Beyrouth", past: 'Got a late shawarma', places: ['shawarma'], tags: ['food', 'fun'], needs: { hunger: 0.8, fun: 0.05 }, feel: { happiness: 0.03 }, cost: 15, when: (_wd, m) => m >= 21 * 60 || m < 2 * 60 + 30 },
  { id: 'skate', doing: 'skating at the outdoor rink', doingFr: "en train de patiner à la patinoire extérieure", past: 'Went skating at the outdoor rink', places: ['rink', 'auditorium'], tags: ['outside', 'fun', 'training'], needs: { fun: 0.25, energy: -0.05 }, feel: { happiness: 0.05, excitement: 0.03 }, when: (_wd, m, date) => /-(12|01|02|03)-/.test(date) && m >= 10 * 60 && m < 22 * 60 },
  { id: 'movie', doing: 'at the movies at the Forum', doingFr: "au cinéma au Forum", past: 'Saw a movie at the Forum', places: ['forum'], tags: ['fun', 'screen'], needs: { fun: 0.35 }, feel: { excitement: 0.04 }, cost: 15.5, when: (_wd, m) => m >= 13 * 60 && m < 22 * 60 },
  { id: 'gift_shopping', doing: 'Christmas shopping', doingFr: "en train de magasiner des cadeaux de Noël", past: 'Went Christmas shopping', places: ['alexis_nihon', 'angrignon_mall', 'friperie', 'games', 'dollarama', 'saq'], tags: ['chore', 'explore'], needs: { fun: 0.02 }, feel: { anxiety: 0.02 }, cost: 30, when: (_wd, m, date) => date >= '2026-11-20' && date <= '2026-12-24' && m >= 10 * 60 && m < 20 * 60 },
  { id: 'haircut', doing: 'getting a haircut at Barbier Marco', doingFr: "en train de se faire couper les cheveux chez Barbier Marco", past: 'Got a haircut at Barbier Marco', places: ['barber'], tags: ['chore'], needs: {}, feel: { confidence: 0.04 }, cost: 25, when: (wd, m) => wd >= 1 && wd <= 6 && m >= 9 * 60 && m < 18 * 60 },
  { id: 'pints', doing: 'having pints with Jay at Le Trèfle', doingFr: "en train de prendre une bière avec Jay au Trèfle", past: 'Had pints with Jay at Le Trèfle', places: ['brasserie'], tags: ['social', 'fun'], needs: { social: 0.35, fun: 0.3 }, feel: { happiness: 0.05, amusement: 0.05 }, cost: 24, with: 'jay', when: (wd, m) => (wd >= 4 || wd === 0) && (m >= 20 * 60 || m < 60) },
  { id: 'board_games', doing: 'playing board games at Café Bloc', doingFr: "en train de jouer à des jeux de société au Café Bloc", past: 'Played board games at Café Bloc', places: ['cafe_bloc'], tags: ['social', 'fun'], needs: { social: 0.3, fun: 0.3 }, feel: { amusement: 0.05 }, cost: 5, with: 'friend', when: (_wd, m) => m >= 18 * 60 && m < 23 * 60 },
  { id: 'see_friend', doing: 'grabbing a coffee with a friend', doingFr: "en train de prendre un café avec un ami", past: 'Grabbed a coffee with a friend', places: ['cafe', 'tims'], tags: ['social', 'food'], needs: { social: 0.35, fun: 0.12 }, feel: { happiness: 0.04, loneliness: -0.06 }, cost: 4, with: 'friend', when: (_wd, m) => m >= 9 * 60 && m < 21 * 60 },
  { id: 'dog_park', doing: 'at the dog park with Biscuit', doingFr: "au parc à chiens avec Biscuit", past: 'Took Biscuit to the dog park', places: ['dogpark'], tags: ['outside', 'chore', 'rest'], needs: { fun: 0.06, social: 0.05 }, feel: { affection: 0.05 }, with: 'biscuit', when: (_wd, m) => m >= 7 * 60 && m < 21 * 60 },
  // ---- (4.6.0 beta 9) the home and his things (life/household.ts): each only when it's needed
  { id: 'shovel', doing: 'shoveling the stairs', doingFr: "en train de pelleter les marches", past: 'Shoveled the stairs', places: ['home'], tags: ['chore', 'outside', 'training'], needs: { energy: -0.04 }, feel: { pride: 0.02 }, when: (_wd, m) => m >= 7 * 60 && m < 21 * 60 },
  { id: 'laundry', doing: 'doing your laundry', doingFr: "en train de faire ton lavage", past: 'Did his laundry', places: ['home', 'laundromat'], tags: ['chore'], needs: { fun: -0.02 }, feel: {}, when: (_wd, m) => m >= 8 * 60 && m < 22 * 60 },
  { id: 'clean_room', doing: 'cleaning your room', doingFr: "en train de faire le ménage de ta chambre", past: 'Cleaned his room', places: ['home'], tags: ['chore'], needs: { fun: -0.03 }, feel: { relief: 0.02 }, when: (_wd, m) => m >= 9 * 60 && m < 22 * 60 },
  { id: 'shower', doing: 'in the shower', doingFr: "dans la douche", past: 'Took a shower', places: ['home'], tags: ['chore', 'rest'], needs: {}, feel: { fatigue: -0.02 }, when: (_wd, m) => m >= 6 * 60 + 30 || m < 60 },
  { id: 'cook', doing: 'cooking pasta in the kitchen', doingFr: "en train de te faire des pâtes dans la cuisine", past: 'Cooked himself pasta', places: ['home'], tags: ['food'], needs: { hunger: 0.9, fun: 0.02 }, feel: { pride: 0.01 }, when: (_wd, m) => m >= 11 * 60 && m < 22 * 60 },
  { id: 'groceries', doing: 'doing the groceries at the IGA', doingFr: "en train de faire l'épicerie au IGA", past: 'Did the groceries at the IGA', places: ['iga'], tags: ['chore', 'outside'], needs: {}, feel: {}, cost: 35, when: (_wd, m) => m >= 8 * 60 && m < 21 * 60 },
  { id: 'dentist', doing: 'at the dentist for a cleaning', doingFr: "chez le dentiste pour un nettoyage", past: 'Went to the dentist', places: ['dentist'], tags: ['chore', 'obligation'], needs: {}, feel: { anxiety: 0.03 }, when: () => false },
  { id: 'replace_item', doing: 'buying a new tuque at the Dollarama', doingFr: "en train de t'acheter une nouvelle tuque au Dollarama", past: 'Bought a new tuque at the Dollarama', places: ['dollarama'], tags: ['chore'], needs: {}, feel: {}, cost: 12, when: (_wd, m) => m >= 8 * 60 && m < 21 * 60 },
  { id: 'pickup_parcel', doing: 'picking up a parcel at the post counter', doingFr: "en train d'aller chercher un colis au comptoir postal", past: 'Picked up a parcel at the post counter', places: ['post'], tags: ['chore', 'outside'], needs: {}, feel: { excitement: 0.03 }, when: (_wd, m) => m >= 9 * 60 && m < 21 * 60 },
  // ---- (beta 11, §21) work and the search for it (life/career.ts decides when they're possible)
  { id: 'hobby', doing: 'on your hobby', doingFr: "sur ton hobby", past: 'Spent time on his hobby', places: ['home', 'park', 'gym', 'cafe_bloc'], tags: ['fun', 'learn'], needs: { fun: 0.5 }, feel: { happiness: 0.02, curiosity: 0.02 }, when: (_wd, m) => m >= 9 * 60 && m < 23 * 60 }, // (beta 15, §27/§32: whatever he's into now: life/pursuits.ts)
  { id: 'family_outing', doing: 'with your family', doingFr: "avec ta famille", past: 'Spent time with the family', places: ['home', 'family', 'brunch', 'park', 'community'], tags: ['family', 'social', 'food'], needs: { social: 0.3, hunger: 0.4, fun: 0.1 }, feel: { affection: 0.06, happiness: 0.04, nostalgia: 0.02 }, with: 'family', when: () => false }, // (beta 15, §42: a family tradition, brought by its plan)
  { id: 'office_hours', doing: 'at office hours with your teacher', doingFr: "aux disponibilités de ton prof", past: 'Went to office hours', places: ['dawson'], tags: ['study', 'learn'], needs: { fun: -0.03 }, feel: { anxiety: -0.03, relief: 0.03 }, when: (wd, m, date) => !!date && wd >= 1 && wd <= 5 && (wd === 2 || wd === 4) && m >= 12 * 60 && m < 13 * 60 + 30 }, // (beta 15, §44)
  { id: 'chill', doing: 'lying on the couch doing nothing', doingFr: "couché sur le divan à rien faire", past: 'Did nothing for a while, on purpose', places: ['home'], tags: ['rest'], needs: { energy: 0.02, fun: 0.04 }, feel: { relief: 0.03 }, when: (_wd, m) => m >= 10 * 60 && m < 23 * 60 }, // (beta 15, §39: doing nothing on purpose)
  { id: 'taxes', doing: 'doing your taxes on your laptop', doingFr: "en train de faire tes impôts sur ton laptop", past: 'Did his taxes', places: ['home', 'library'], tags: ['chore'], needs: { fun: -0.06 }, feel: { anxiety: 0.02 }, laptop: true, when: (_wd, m) => m >= 10 * 60 && m < 23 * 60 }, // (beta 12, §20: his first return)
  { id: 'buy_fan', doing: 'buying a fan at the Dollarama', doingFr: "en train d'acheter un ventilateur au Dollarama", past: 'Bought a fan', places: ['dollarama'], tags: ['chore'], needs: {}, feel: { relief: 0.04 }, cost: 30, when: (_wd, m) => m >= 9 * 60 && m < 21 * 60 }, // (beta 12, §24: a heat wave)
  { id: 'driving_lesson', doing: 'at a driving lesson', doingFr: "à ton cours de conduite", past: 'Had a driving lesson', places: ['anywhere'], tags: ['learn', 'obligation'], needs: { fun: 0.02 }, feel: { anxiety: 0.03, excitement: 0.02 }, when: () => false }, // (beta 12, §21: booked; a commitment brings it)
  { id: 'road_test', doing: 'taking your road test at the SAAQ', doingFr: "en train de passer ton examen de conduite à la SAAQ", past: 'Took his road test', places: ['anywhere'], tags: ['obligation'], needs: {}, feel: { anxiety: 0.1 }, when: () => false },
  { id: 'job_apps', doing: 'sending internship applications from your laptop', doingFr: "en train d'envoyer des demandes de stage sur ton laptop", past: 'Sent internship applications', places: ['home', 'library', 'cafe'], tags: ['study', 'chore'], needs: { fun: -0.04 }, feel: { anxiety: 0.03 }, laptop: true, when: (_wd, m) => m >= 9 * 60 && m < 23 * 60 },
  { id: 'interview', doing: 'at a job interview', doingFr: "en entrevue", past: 'Had a job interview', places: ['agency', 'office'], tags: ['obligation', 'work'], needs: {}, feel: { anxiety: 0.08 }, when: () => false },
  { id: 'video_interview', doing: 'in a video interview in your room', doingFr: "en entrevue vidéo dans ta chambre", past: 'Had a video interview', places: ['home'], tags: ['obligation', 'work'], needs: {}, feel: { anxiety: 0.08 }, laptop: true, when: () => false },
  { id: 'internship', doing: 'at your internship', doingFr: "à ton stage", past: 'Worked at his internship', places: ['agency', 'office'], tags: ['obligation', 'work', 'learn'], needs: { energy: -0.03, social: 0.04 }, feel: { confidence: 0.03 }, pay: 18, laptop: true, when: () => false },
  /* (beta 28) time with Noémie that isn't a planned date: an evening in at his place or hers; what they do, they decide together (life/engine.ts › eveningIn) */
  { id: 'hang_noemie', doing: 'hanging out with Noémie', doingFr: 'en train de chiller avec Noémie', past: 'Hung out with Noémie', places: ['home', 'noemie_home'], tags: ['social', 'fun'], needs: { social: 0.3, fun: 0.2 }, feel: { happiness: 0.06, affection: 0.08, loneliness: -0.1 }, with: 'noemie', when: (wd, m) => (m >= 17 * 60 && m < 23 * 60) || ((wd === 0 || wd === 6) && m >= 12 * 60 && m < 23 * 60) },
  /* (beta 35) cuddling with Noémie: only when she's right there with him (life/engine.ts checks she's next to him) */
  { id: 'cuddle_noe', doing: 'cuddling with Noémie', doingFr: 'en train de coller avec Noémie', past: 'Cuddled with Noémie', places: ['home', 'noemie_home'], tags: ['social', 'rest'], needs: { social: 0.25, energy: 0.03, fun: 0.08 }, feel: { affection: 0.12, happiness: 0.06, anxiety: -0.05, loneliness: -0.12, relief: 0.04 }, when: (_wd, m) => m >= 8 * 60 || m < 2 * 60 },
  /* (beta 28) small things he does for her, alone: given or shown to her the next time they're together (social/love.ts › gestures) */
  { id: 'playlist_her', doing: 'making Noémie a playlist', doingFr: 'en train de faire une playlist pour Noémie', past: 'Made Noémie a playlist', places: ['anywhere'], tags: ['fun', 'screen'], needs: { fun: 0.08 }, feel: { affection: 0.05, happiness: 0.03 }, when: (_wd, m) => m >= 9 * 60 && m < 24 * 60 },
  { id: 'plan_surprise', doing: 'planning a surprise for Noémie', doingFr: 'en train de planifier une surprise pour Noémie', past: 'Planned a little surprise for Noémie', places: ['anywhere'], tags: ['fun'], needs: { fun: 0.05 }, feel: { excitement: 0.05, affection: 0.04 }, when: (_wd, m) => m >= 9 * 60 && m < 23 * 60 },
  { id: 'note_her', doing: 'writing Noémie a little note', doingFr: 'en train d\'écrire un petit mot à Noémie', past: 'Wrote Noémie a little note', places: ['home'], tags: ['rest'], needs: {}, feel: { affection: 0.05, anxiety: 0.01 }, when: (_wd, m) => m >= 9 * 60 && m < 24 * 60 },
  /* (beta 28) more of his own life */
  { id: 'journal', doing: 'writing in his notebook', doingFr: 'en train d\'écrire dans ton cahier', past: 'Wrote in his notebook for a while', places: ['home'], tags: ['rest'], needs: { fun: 0.02 }, feel: { anxiety: -0.05, relief: 0.04 }, when: (_wd, m) => m >= 19 * 60 || m < 60 }, /* (writing about what's on his mind eases it a little: Pennebaker 1997; Frattaroli 2006's meta-analysis, a small effect) */
  { id: 'thrift', doing: 'digging through the racks at the friperie', doingFr: 'en train de fouiller dans les racks à la friperie', past: 'Went thrifting at Friperie Le Retour', places: ['friperie'], tags: ['explore', 'fun'], needs: { fun: 0.15 }, feel: { curiosity: -0.05, happiness: 0.03 }, cost: 12, when: (_wd, m) => m >= 10 * 60 && m < 18 * 60 },
  { id: 'games_hunt', doing: 'hunting for used games at Pixel Échange', doingFr: 'en train de chercher des jeux usagés chez Pixel Échange', past: 'Browsed used games at Pixel Échange', places: ['games'], tags: ['explore', 'fun'], needs: { fun: 0.15 }, feel: { curiosity: -0.04, excitement: 0.03 }, cost: 15, when: (_wd, m) => m >= 10 * 60 && m < 20 * 60 },
  { id: 'old_port', doing: 'walking around the Old Port', doingFr: 'en train de te promener dans le Vieux-Port', past: 'Wandered around the Old Port', places: ['old_port'], tags: ['outside', 'explore', 'fun'], needs: { fun: 0.18, energy: -0.03 }, feel: { curiosity: -0.06, happiness: 0.04 }, when: (wd, m) => (wd === 0 || wd === 6) && m >= 11 * 60 && m < 21 * 60 },
  { id: 'angrignon_walk', doing: 'on a long walk in Angrignon Park', doingFr: 'en train de faire une longue marche au parc Angrignon', past: 'Took a long walk in Angrignon Park', places: ['angrignon_park'], tags: ['outside', 'explore', 'rest'], needs: { fun: 0.08, energy: -0.03 }, feel: { anxiety: -0.05, happiness: 0.03 }, when: (_wd, m) => m >= 9 * 60 && m < 18 * 60 },
  { id: 'album', doing: 'listening to an album start to finish, headphones on', doingFr: 'en train d\'écouter un album au complet, écouteurs sur la tête', past: 'Listened to a whole album, headphones on', places: ['home'], tags: ['fun', 'rest'], needs: { fun: 0.12 }, feel: { happiness: 0.03, anxiety: -0.03 }, when: (_wd, m) => m >= 10 * 60 || m < 60 },
  { id: 'date', doing: 'on a date', doingFr: 'en date', past: 'Went on a date', places: ['cafe', 'cafe_bloc', 'pho', 'pizza', 'sushi', 'brasserie', 'atwater_market', 'mile_end', 'forum', 'friperie', 'home', 'rink', 'old_port', 'brunch', 'angrignon_park', 'beach', 'canal'], tags: ['social', 'fun', 'food'], needs: { social: 0.2, fun: 0.12, hunger: 0.25 }, feel: { happiness: 0.04, excitement: 0.03 }, cost: 30, when: () => false }, // (beta 11, §22: only when they've planned one)
  // ---- (beta 11, §23) on a trip: what the trip has to do there, and time to wander (only while away)
  { id: 'trip_do', doing: 'out exploring on your trip', doingFr: 'en train d\'explorer en voyage', past: 'Explored on the trip', places: ['away'], tags: ['fun', 'social', 'new'], needs: { fun: 0.2, social: 0.12, energy: -0.04 }, feel: { happiness: 0.05, excitement: 0.04, curiosity: 0.04 }, cost: 15, when: () => false },
  { id: 'trip_free', doing: 'hanging out, nothing planned, on your trip', doingFr: 'à rien faire de spécial en voyage', past: 'Hung out on the trip', places: ['away'], tags: ['rest', 'social'], needs: { fun: 0.08, social: 0.08, energy: 0.04 }, feel: { happiness: 0.02 }, when: () => false },
  { id: 'event', doing: 'at a neighbourhood event', doingFr: "à un événement du quartier", past: 'Went to a neighbourhood event', places: ['community', 'culture', 'church', 'auditorium', 'games', 'rink'], tags: ['social', 'fun', 'explore', 'outside'], needs: { social: 0.2, fun: 0.25 }, feel: { curiosity: 0.03 }, when: (_wd, m) => m >= 10 * 60 && m < 22 * 60 }
];
export const activity = (id: string): Activity | undefined => ACTIVITIES.find((a) => a.id === id);

/** (roadmap §19) something that happens to him, from a real cause (a character's message, the world's events): the fixed
 *  lists of lines that used to be picked at random were removed in 4.6.0 beta 5 */
/** (research) `ambiguous`: what it means isn't given (a short reply, a look, a "we need to talk"): his own reading decides
 *  how it lands (cognition/core: interpretation). `valence` is how it reads on its face. `textFr`: for his working memory. */
export interface Incident { text: string; feel: EmotionDelta; importance: number; needs?: Partial<Needs>; people?: string[]; ambiguous?: boolean; valence?: number; textFr?: string }


/** things he carries or owns that stay where they were left */
export interface WorldObject { id: string; name: string; location: string }
export const START_OBJECTS: WorldObject[] = [
  { id: 'laptop', name: 'his laptop', location: 'home' },
  { id: 'phone', name: 'his phone', location: 'felix' },
  { id: 'opus', name: 'his OPUS card (transit)', location: 'felix' },
  { id: 'green_hat', name: 'Grand-papa\'s green fishing hat', location: 'home' },
  { id: 'messi_jersey', name: 'the Messi jersey from Uncle Steve', location: 'home' }
];

/** his goals: what he's working toward (progress 0–1; some activities move them) */
export interface Goal { id: string; text: string; due?: string; progress: number; by?: string[] }
export const START_GOALS: Goal[] = [
  { id: 'project', text: 'finish the web dev final project with Priya (and Olivier, in theory)', due: '2026-12-11', progress: 0.35, by: ['project'] },
  { id: 'finals', text: 'pass his finals, especially databases', due: '2026-12-20', progress: 0.2, by: ['study'] },
  { id: 'noemie_show', text: 'go to Noémie\'s show in the Mile End, and maybe actually talk to her', due: '2026-12-05', progress: 0 },
  { id: 'internship', text: 'find an internship (a stage) for the winter', progress: 0.1 }
];



