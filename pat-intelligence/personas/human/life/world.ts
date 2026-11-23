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
  { id: 'dawson', name: 'Dawson College', area: 'downtown', open: (wd, m) => wd >= 1 && wd <= 5 && m >= 7 * 60 && m < 22 * 60 },
  { id: 'shop', name: 'Haddad Informatique (the shop on Wellington)', area: 'verdun', open: (wd, m) => wd >= 1 && wd <= 6 && m >= 10 * 60 && m < 21 * 60 },
  { id: 'gaby', name: 'Chez Gaby (the casse-croûte on the corner)', area: 'verdun', open: between(11 * 60, 23 * 60 + 30) },
  { id: 'dep', name: 'the dépanneur', area: 'verdun', open: between(7 * 60, 23 * 60) },
  { id: 'tims', name: 'the Tim Hortons on Wellington', area: 'verdun', open: between(5 * 60, 23 * 60) },
  { id: 'library', name: 'the Verdun library', area: 'verdun', open: (wd, m) => wd !== 0 && m >= 10 * 60 && m < 20 * 60 },
  { id: 'park', name: 'the park by the river (Arthur-Therrien)', area: 'verdun', open: between(6 * 60, 23 * 60) },
  { id: 'jay', name: "Jay's place", area: 'jay', open: between(12 * 60, 24 * 60) },
  { id: 'mile_end', name: 'a bar in the Mile End (Noémie\'s show)', area: 'downtown', open: (_wd, m) => m >= 19 * 60 + 30 || m < 60 }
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
export function offSchool(date: string): boolean { const md = date.slice(5); return md >= '12-08' || md <= '01-12' || (md >= '05-20' && md <= '08-22') || md === '07-01' || md === '06-24'; }
const shiftTime = (wd: number, m: number): boolean => (wd === 3 && m >= 17 * 60 && m < 21 * 60) || (wd === 6 && m >= 9 * 60 + 30 && m < 17 * 60);
const awakeHours = (_wd: number, m: number): boolean => m >= 6 * 60 + 30 || m < 60;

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
  { id: 'family_supper', doing: 'having supper with your family', doingFr: "en train de souper avec ta famille", past: 'Had supper with the family', places: ['home'], tags: ['food', 'family', 'social'], needs: { hunger: 0.9, social: 0.25 }, feel: { affection: 0.05, happiness: 0.03 }, when: (_wd, m) => m >= 17 * 60 + 15 && m < 19 * 60 + 15, with: 'family' },
  { id: 'poutine', doing: 'eating a poutine at Chez Gaby', doingFr: "en train de manger une poutine chez Gaby", past: 'Got a poutine at Chez Gaby', places: ['gaby'], tags: ['food', 'fun'], needs: { hunger: 0.9, fun: 0.1 }, feel: { happiness: 0.05 }, cost: 13 },
  { id: 'coffee', doing: 'getting an Iced Capp at Tim\'s', doingFr: "en train de prendre un Iced Capp au Tim", past: 'Grabbed an Iced Capp at Tim Hortons', places: ['tims'], tags: ['food'], needs: { energy: 0.12, hunger: 0.15 }, feel: { happiness: 0.02 }, cost: 4 },
  { id: 'dep_run', doing: 'at the dep buying ketchup chips', doingFr: "au dep en train d'acheter des chips au ketchup", past: 'Went to the dep for ketchup chips', places: ['dep'], tags: ['food', 'outside'], needs: { hunger: 0.3, fun: 0.04 }, feel: {}, cost: 5 },
  { id: 'study', doing: 'studying', doingFr: "en train d'étudier", past: 'Studied', places: ['home', 'library', 'dawson'], tags: ['study', 'learn'], needs: { energy: -0.03, fun: -0.06 }, feel: { anxiety: -0.04, confidence: 0.03, boredom: 0.03 }, laptop: true, when: awakeHours },
  { id: 'project', doing: 'working on your team\'s web dev final project (the gym booking app)', doingFr: "en train de travailler sur le projet final de web (l'app de réservation de gym)", past: 'Worked on the web dev final project', places: ['home', 'library', 'dawson'], tags: ['study', 'learn', 'screen'], needs: { energy: -0.03, fun: -0.02 }, feel: { anxiety: -0.05, motivation: 0.03 }, laptop: true, when: awakeHours },
  { id: 'code', doing: 'coding Biscuit Bot instead of homework', doingFr: "en train de coder Biscuit Bot au lieu de faire tes devoirs", past: 'Coded on Biscuit Bot', places: ['home'], tags: ['learn', 'explore', 'fun', 'screen'], needs: { fun: 0.12, energy: -0.02 }, feel: { curiosity: -0.05, pride: 0.03, guilt: 0.02 }, laptop: true, when: awakeHours },
  { id: 'rocket_league', doing: 'playing Rocket League with Jay', doingFr: "en train de jouer à Rocket League avec Jay", past: 'Played Rocket League with Jay', places: ['home'], tags: ['fun', 'social', 'screen'], needs: { fun: 0.3, social: 0.15, energy: -0.02 }, feel: { excitement: 0.06, amusement: 0.04 }, with: 'jay', when: (_wd, m) => m >= 15 * 60 + 30 || m < 60 },
  { id: 'youtube', doing: 'watching YouTube in your room', doingFr: "en train de regarder YouTube dans ta chambre", past: 'Watched YouTube', places: ['home'], tags: ['fun', 'rest', 'screen'], needs: { fun: 0.12, energy: 0.02 }, feel: { boredom: -0.03 }, when: awakeHours },
  { id: 'netflix', doing: 'on the couch with Biscuit, watching Netflix', doingFr: "sur le divan avec Biscuit, en train d'écouter Netflix", past: 'Watched Netflix on the couch with Biscuit', places: ['home'], tags: ['fun', 'rest', 'screen'], needs: { fun: 0.14, energy: 0.03 }, feel: { boredom: -0.04, happiness: 0.02 }, when: (_wd, m) => m >= 12 * 60 || m < 60 },
  { id: 'walk_biscuit', doing: 'walking Biscuit (slowly, he\'s old)', doingFr: "en train de promener Biscuit (lentement, il est vieux)", past: 'Walked Biscuit', places: ['home'], tags: ['outside', 'chore', 'rest'], needs: { fun: 0.06, energy: -0.02 }, feel: { affection: 0.05, happiness: 0.02 }, with: 'biscuit', when: (_wd, m) => m >= 7 * 60 && m < 22 * 60 },
  { id: 'park_walk', doing: 'walking by the river in the park', doingFr: "en train de marcher au bord du fleuve au parc", past: 'Went for a walk by the river', places: ['park'], tags: ['outside', 'explore', 'rest'], needs: { fun: 0.1, energy: -0.02 }, feel: { curiosity: -0.04, happiness: 0.03, anxiety: -0.03 }, when: (_wd, m) => m >= 7 * 60 && m < 19 * 60 + 30 },
  { id: 'read', doing: 'reading at the library', doingFr: "en train de lire à la bibliothèque", past: 'Read at the library', places: ['library'], tags: ['learn', 'explore', 'rest'], needs: { fun: 0.06 }, feel: { curiosity: -0.06 } },
  { id: 'hang_jay', doing: 'hanging out at Jay\'s place', doingFr: "chez Jay", past: 'Hung out at Jay\'s', places: ['jay'], tags: ['social', 'fun'], needs: { social: 0.3, fun: 0.25 }, feel: { happiness: 0.05, amusement: 0.05, loneliness: -0.08 }, with: 'jay', when: (wd, m) => (wd === 5 || wd === 6) && m >= 18 * 60 || (wd === 0 && m >= 13 * 60 && m < 18 * 60) },
  { id: 'text_friends', doing: 'texting the group chat', doingFr: "en train de texter dans le group chat", past: 'Texted the group chat', places: ['anywhere'], tags: ['social', 'screen'], needs: { social: 0.12, fun: 0.04 }, feel: { loneliness: -0.04 }, when: awakeHours },
  { id: 'scroll', doing: 'in bed scrolling on your phone', doingFr: "dans ton lit en train de scroller sur ton cell", past: 'Scrolled on my phone in bed', places: ['home'], tags: ['screen', 'rest'], needs: { fun: 0.05, energy: 0.01 }, feel: { boredom: 0.02 }, when: (_wd, m) => m >= 21 * 60 || m < 60 }
];
export const activity = (id: string): Activity | undefined => ACTIVITIES.find((a) => a.id === id);

/** small things the world can make happen during an activity (picked by the world, seeded: the same scene gives the same) */
/** (research) `ambiguous`: what it means isn't given (a short reply, a look, a "we need to talk"): his own reading decides
 *  how it lands (cognition/core: interpretation). `valence` is how it reads on its face. `textFr`: for his working memory. */
export interface Incident { text: string; feel: EmotionDelta; importance: number; needs?: Partial<Needs>; people?: string[]; ambiguous?: boolean; valence?: number; textFr?: string }
export const INCIDENTS: Record<string, Incident[]> = {
  text_friends: [
    { text: 'Noémie left his message on read for three hours', textFr: 'Noémie a laissé son message en vu pendant trois heures', feel: { anxiety: 0.06 }, importance: 0.35, people: ['noemie'], ambiguous: true, valence: -0.2 },
    { text: 'Noémie answered his long message with just "haha"', textFr: 'Noémie a répondu à son long message juste « haha »', feel: { confusion: 0.06 }, importance: 0.35, people: ['noemie'], ambiguous: true, valence: -0.1 },
    { text: 'Amira texted "we need to talk later" with no emoji', textFr: 'Amira a texté « faut qu\'on se parle tantôt » sans emoji', feel: { anxiety: 0.06, curiosity: 0.05 }, importance: 0.3, people: ['amira'], ambiguous: true, valence: -0.15 },
    { text: 'Jay sent a meme in the group chat that might have been about him', textFr: 'Jay a envoyé un meme dans le group chat qui était peut-être sur lui', feel: { amusement: 0.04, embarrassment: 0.04 }, importance: 0.25, people: ['jay'], ambiguous: true, valence: 0 }
  ],
  classes: [
    { text: 'the databases teacher went 15 minutes over again', feel: { irritation: 0.1, boredom: 0.06 }, importance: 0.25 },
    { text: 'Olivier didn\'t show up to the project meeting, Priya and I did his part', feel: { frustration: 0.12, anger: 0.05 }, importance: 0.4, people: ['olivier', 'priya'] },
    { text: 'the teacher said the final project demos are in front of the whole class', feel: { anxiety: 0.14 }, importance: 0.45 },
    { text: 'got a 78 back on the networks lab, better than I thought', feel: { relief: 0.12, pride: 0.08, confidence: 0.06 }, importance: 0.45 }
  ],
  travel_downtown: [
    { text: 'the green line stopped for 15 minutes at Lionel-Groulx', feel: { irritation: 0.12, frustration: 0.05 }, importance: 0.3 }
  ],
  shift: [
    { text: 'a lady brought in a laptop full of dog hair, Karim made me clean it', feel: { amusement: 0.08, irritation: 0.04 }, importance: 0.3, people: ['karim'] },
    { text: 'Karim complained about RAM prices for half an hour', feel: { amusement: 0.05, irritation: 0.05 }, importance: 0.2, people: ['karim'] },
    { text: 'fixed a gaming PC nobody else could figure out (a loose RAM stick)', feel: { pride: 0.14, confidence: 0.1 }, importance: 0.45 }
  ],
  rocket_league: [
    { text: 'Jay and I won five games in a row, then lost six', feel: { excitement: 0.06, frustration: 0.08, amusement: 0.06 }, importance: 0.3, people: ['jay'] },
    { text: 'hit a ceiling shot in ranked, Jay screamed', feel: { excitement: 0.14, pride: 0.08 }, importance: 0.35, people: ['jay'] }
  ],
  walk_biscuit: [
    { text: 'Biscuit struggled with the stairs coming back, I carried him up', feel: { sadness: 0.1, affection: 0.1 }, importance: 0.45, people: ['biscuit'] },
    { text: 'Biscuit stole a glove from the neighbour\'s steps', feel: { amusement: 0.12 }, importance: 0.25, people: ['biscuit'] }
  ],
  project: [
    { text: 'finally got the booking page talking to the database', feel: { pride: 0.12, relief: 0.08, motivation: 0.06 }, importance: 0.45 },
    { text: 'spent an hour on a bug that was a missing comma', feel: { frustration: 0.12, amusement: 0.03 }, importance: 0.3 }
  ],
  family_supper: [
    { text: 'dad brought up the electrician thing again at supper', feel: { irritation: 0.1, frustration: 0.06 }, importance: 0.35, people: ['dad'] },
    { text: 'Chloé made everyone laugh imitating her teacher', feel: { amusement: 0.1, affection: 0.05 }, importance: 0.3, people: ['chloe'] }
  ],
  hang_jay: [
    { text: 'Jay\'s mom made way too much food and forced us to eat it all', feel: { happiness: 0.06, amusement: 0.06 }, importance: 0.3, people: ['jay'] }
  ],
  park_walk: [
    { text: 'the river was really pretty with the light on it', feel: { happiness: 0.06, nostalgia: 0.04 }, importance: 0.25 }
  ],
  code: [
    { text: 'Biscuit Bot posted the Barça score in the group chat by itself for the first time', feel: { pride: 0.12, excitement: 0.06 }, importance: 0.4 }
  ]
};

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

/* ---------- (4.5) a scene is a few minutes of small actions, not one line: what he does in them, by activity ----------
   The world picks 3 to 5 of these (seeded) and spreads them over the first ~5 minutes of the scene; {thought} is filled
   with what's on his mind (Noémie, a deadline, something that happened, a memory). */
export const BEATS: Record<string, string[]> = {
  classes: ['listening to the teacher', 'taking notes on his laptop', 'zoning out, looking out the window at Atwater', 'whispering a joke to the guy next to him', 'checking his phone under the desk', 'trying to follow a slide full of SQL', 'thinking about {thought}'],
  lunch_break: ['in line at the cafeteria', 'eating a sandwich on the stairs', 'laughing at a TikTok with two guys from his class', 'texting the group chat', 'thinking about {thought}'],
  shift: ['opening a dusty laptop', 'running a diagnostic on a PC', 'helping a customer pick a charger', 'Karim asking him to check a hard drive', 'labelling repaired laptops', 'thinking about {thought}'],
  get_ready: ['in the shower', 'putting on a hoodie', 'feeding Biscuit', 'grabbing his bag and his OPUS card', 'eating a granola bar standing up'],
  breakfast: ['eating cereal', 'scrolling on his phone at the table', 'his mom asking about his project'],
  eat_home: ['heating up leftovers', 'eating in front of his phone', 'putting his plate in the sink'],
  family_supper: ['setting the table', 'eating his mom\'s pâté chinois', 'his dad talking about a job site', 'Chloé stealing the last piece', 'doing the dishes after supper'],
  poutine: ['ordering a large poutine at the counter', 'eating it way too fast', 'burning his tongue on the gravy'],
  coffee: ['in line at Tim\'s', 'drinking an Iced Capp on the way'],
  dep_run: ['picking ketchup chips', 'paying at the counter', 'walking back with the bag'],
  study: ['reading his notes', 'redoing an exercise', 'getting distracted by his phone', 'back to the notes', 'thinking about {thought}'],
  project: ['writing the booking page code', 'debugging an error', 'pushing to GitHub', 'messaging Priya about the database', 'thinking about {thought}'],
  code: ['adding a command to Biscuit Bot', 'testing the bot in the group chat', 'reading Stack Overflow'],
  rocket_league: ['queueing ranked with Jay', 'missing an open net', 'Jay yelling in the mic', 'winning in overtime'],
  youtube: ['watching a PC build video', 'watching Barça highlights', 'falling into a rabbit hole of videos'],
  netflix: ['picking something to watch', 'Biscuit snoring on the couch', 'watching an episode', 'thinking about {thought}'],
  walk_biscuit: ['putting Biscuit\'s leash on', 'Biscuit sniffing every pole on the street', 'picking up after Biscuit', 'walking slowly back home'],
  park_walk: ['walking along the river', 'sitting on a bench for a minute', 'thinking about {thought}'],
  read: ['reading a book at the library', 'looking at the new arrivals'],
  hang_jay: ['on Jay\'s couch', 'eating chips', 'arguing about Messi vs Ronaldo', 'playing FC on Jay\'s PS5'],
  text_friends: ['texting the group chat', 'sending a meme', 'reading old messages'],
  scroll: ['scrolling TikTok in bed', 'thinking about {thought}', 'setting his alarm'],
  nap: ['lying on his bed', 'falling asleep'],
  travel: ['walking to the metro', 'waiting on the platform', 'scrolling on the metro', 'walking the last block'],
  workout: ['doing push-ups', 'a set of squats', 'resting between sets, checking his phone', 'one more set, barely', 'stretching'],
  noemie_show: ['standing near the stage with Amira', 'watching Noémie play bass', 'trying to look chill', 'Noémie waving at them between songs']
};
/** chores the world adds at home on some evenings (garbage night in Verdun is Monday and Thursday) */
export function chores(wd: number, min: number): string[] {
  const out: string[] = [];
  if ((wd === 1 || wd === 4) && min >= 19 * 60 && min < 22 * 60) out.push('taking out the trash (garbage night)');
  if (min >= 19 * 60 + 15 && min < 20 * 60 + 30) out.push('doing the dishes');
  if (wd === 0 && min >= 14 * 60 && min < 17 * 60) out.push('folding his laundry');
  return out;
}

