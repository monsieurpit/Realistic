/* The people around Félix (roadmap §4; PatOS 4.6.0 beta 7; docs/FELIX-SOCIAL.md, "The people around him"). Not the six main characters
   (social/characters.ts, with their own minds): the barista, the pharmacist, his classmates, the neighbours, Jay's
   coworker, Kevin's parents, the regulars at the dog park. Written by hand, each with an identity, a personality (Big
   Five, 0–1), what they like, a history, what they want, a week (where they are when), the places they're regulars at,
   and the people they know. They live their days whether he's there or not (where they are, their mood, what happens
   to them), and he only knows them as far as he's met them:

     stranger      he's never noticed them
     familiar      a face he recognizes ("the barista with paint on her hands at Café Rapido"), seen a few times
     met           they've talked and he knows their name
     acquaintance  they've talked a few times; he knows a bit about their life
     friend        enough time together, and they like each other: they can text, he can ask them to hang out

   Becoming friends takes time spent together and liking on both sides, not a schedule: the hours it actually takes
   are measured and compared with human data (about 50 h for a casual friend, 90 h for a friend: Hall 2019), reported,
   not tuned. Deterministic (the world's dice). Model behaviour, not a claim about anyone's experience. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';

export type Stage = 'stranger' | 'familiar' | 'met' | 'acquaintance' | 'friend';
export const STAGES: Stage[] = ['stranger', 'familiar', 'met', 'acquaintance', 'friend'];
export interface Traits { e: number; a: number; o: number; c: number; n: number }
type Block = { days: number[]; from: number; to: number; place: string; doing: string; busy?: boolean };
export interface PersonDef {
  id: string; name: string; age: number; pronoun: 'he' | 'she' | 'they'; role: string; home: string; traits: Traits; likes: string[];
  history: string; goal: string; knownAs: string;
  /** their week: work, school, the places they're regulars at (minutes of the day; to > 1440 runs past midnight) */
  week: Block[];
  /** who they know (main characters or other people), and how */
  links?: Array<{ to: string; how: string }>;
  /** already known to Félix before his simulated life started (his profile names them) */
  known?: { stage: Stage; how: string; close?: number; liking?: number };
  /** what's coming in their life (a date, a cause): it happens to them whether he's there or not */
  life?: Array<{ date: string; what: string; mood: number; stress?: number }>;
  /** (4.6.0 beta 8) someone who arrives later, for a reason: on a date, or some days after something in the world (Karim's help-wanted sign); and leaves, if they're only passing through */
  arrives?: { date?: string; after?: 'help-wanted'; days?: number; because: string }; leaves?: string;
}
const H = (h: number, m = 0): number => h * 60 + m;
const WK = [1, 2, 3, 4, 5], ALL = [0, 1, 2, 3, 4, 5, 6], WE = [0, 6];
const T = (e: number, a: number, o: number, c: number, n: number): Traits => ({ e, a, o, c, n });
const DAWSON_CLASS: Block[] = [{ days: WK, from: H(9), to: H(15, 30), place: 'place:dawson', doing: 'in class at Dawson', busy: true }];

export const PEOPLE_DEFS: PersonDef[] = [
  // ---- people his profile already names (now with lives)
  { id: 'kevin', name: 'Kevin Nguyen', age: 19, pronoun: 'he', role: 'engineering student at Polytechnique; works at his parents\' phở restaurant on weekends', home: 'place:kevin_home', traits: T(0.45, 0.55, 0.6, 0.85, 0.4), likes: ['games', 'code', 'food', 'pc'],
    history: 'Félix\'s friend since Secondaire 1; did Sciences de la nature in two years; texted "8" for a year after the 8–2', goal: 'get into the co-op program at Polytechnique', knownAs: 'Kevin',
    week: [{ days: WK, from: H(8, 30), to: H(17), place: 'place:poly', doing: 'at Polytechnique', busy: true }, { days: [5, 6, 0], from: H(17), to: H(21, 30), place: 'place:pho', doing: 'working the dinner rush at the restaurant', busy: true }],
    links: [{ to: 'anh', how: 'his mom' }, { to: 'bao', how: 'his dad' }, { to: 'zack', how: 'his friend from Poly' }], known: { stage: 'friend', how: 'friends since Secondaire 1', close: 0.75, liking: 0.8 },
    life: [{ date: '2026-12-14', what: 'Kevin bombed his calculus II final and is quietly freaking out', mood: -0.3, stress: 0.3 }] },
  { id: 'karim', name: 'Karim Haddad', age: 54, pronoun: 'he', role: 'owner of Haddad Informatique', home: 'place:river_tower', traits: T(0.6, 0.45, 0.4, 0.8, 0.45), likes: ['pc', 'food', 'barca'],
    history: 'has fixed computers on Wellington since 1998; Lebanese-Quebecer; complains about RAM prices and customers, secretly a softie', goal: 'keep the shop alive against the big-box stores', knownAs: 'Karim',
    week: [{ days: [1, 2, 3, 4, 5, 6], from: H(9, 30), to: H(21), place: 'place:shop', doing: 'at the shop', busy: true }], known: { stage: 'acquaintance', how: 'his boss', close: 0.3, liking: 0.6 } },
  { id: 'thibodeau', name: 'Madame Thibodeau', age: 84, pronoun: 'she', role: 'retired; the downstairs tenant', home: 'place:thibodeau', traits: T(0.65, 0.85, 0.5, 0.6, 0.35), likes: ['montreal', 'food'],
    history: 'has lived in the duplex since 1971; tells stories about Verdun in the sixties; her cat Pistache', goal: 'stay in her home as long as she can', knownAs: 'Madame Thibodeau',
    week: [{ days: [0], from: H(9, 30), to: H(11, 30), place: 'place:church', doing: 'at Sunday mass' }, { days: [2], from: H(14), to: H(16), place: 'place:library', doing: 'at the library' }, { days: [1, 3, 5], from: H(10), to: H(11), place: 'place:fruiterie', doing: 'doing her groceries' }],
    known: { stage: 'acquaintance', how: 'the downstairs neighbour', close: 0.3, liking: 0.75 }, life: [{ date: '2026-12-18', what: 'Madame Thibodeau slipped on her front steps; a bruised wrist', mood: -0.3, stress: 0.2 }] },
  { id: 'priya', name: 'Priya Raman', age: 20, pronoun: 'she', role: 'Computer Science classmate at Dawson; his project teammate', home: 'place:river_tower', traits: T(0.5, 0.6, 0.65, 0.9, 0.5), likes: ['code', 'books', 'music'],
    history: 'does most of the team project; wants to do a bachelor\'s at McGill; volunteers at the library homework club', goal: 'get into McGill computer science', knownAs: 'Priya',
    week: [...DAWSON_CLASS, { days: [2, 4], from: H(16, 30), to: H(19), place: 'place:library', doing: 'at the library homework club' }], known: { stage: 'acquaintance', how: 'his project teammate', close: 0.22, liking: 0.6 } },
  { id: 'olivier', name: 'Olivier Dubé', age: 19, pronoun: 'he', role: 'Computer Science classmate at Dawson; the teammate who does nothing', home: 'place:sixplex', traits: T(0.75, 0.5, 0.45, 0.2, 0.3), likes: ['games', 'hockey', 'music'],
    history: 'funny, charming and allergic to deadlines; plays in the Smash tournament every month', goal: 'pass without anyone noticing he didn\'t do much', knownAs: 'Olivier',
    week: [...DAWSON_CLASS, { days: [4, 5], from: H(20), to: H(25), place: 'place:brasserie', doing: 'at Le Trèfle' }], known: { stage: 'acquaintance', how: 'his project teammate', close: 0.25, liking: 0.4 } },
  { id: 'maude', name: 'Maude Lefebvre', age: 19, pronoun: 'she', role: 'cashier at the IGA; Jay\'s girlfriend', home: 'place:sixplex', traits: T(0.7, 0.6, 0.55, 0.55, 0.6), likes: ['music', 'movies', 'food'],
    history: 'with Jay for a year and a half, dramatically; wants to be a hairdresser', goal: 'start the hairdressing DEP in January', knownAs: 'Maude',
    week: [{ days: [4, 5, 6, 0], from: H(12), to: H(20), place: 'place:iga', doing: 'working at the IGA', busy: true }, { days: [1, 2, 3], from: H(19), to: H(23), place: 'place:jay', doing: 'at Jay\'s' }],
    links: [{ to: 'jay', how: 'his girlfriend' }], known: { stage: 'met', how: 'Jay\'s girlfriend', close: 0.15, liking: 0.5 } },
  { id: 'camille', name: 'Camille Lavoie', age: 19, pronoun: 'she', role: 'nursing student at Cégep André-Laurendeau; works at the Pharmaprix', home: 'place:sixplex', traits: T(0.6, 0.65, 0.5, 0.7, 0.45), likes: ['movies', 'music', 'sport'],
    history: 'his ex from Secondaire 4; it ended fine, mostly; seeing her is still a little awkward', goal: 'finish nursing and work in pediatrics', knownAs: 'Camille',
    week: [{ days: WK, from: H(8), to: H(16), place: 'place:andre_laurendeau', doing: 'at her cégep', busy: true }, { days: [5, 6, 0], from: H(10), to: H(18), place: 'place:pharmaprix', doing: 'working at the Pharmaprix', busy: true }, { days: [0], from: H(8, 30), to: H(9, 30), place: 'place:angrignon_park', doing: 'jogging in Angrignon Park' }], known: { stage: 'met', how: 'his ex from Secondaire 4', close: 0.1, liking: 0.4 } },
  { id: 'anh', name: 'Anh Nguyen', age: 50, pronoun: 'she', role: 'co-owner of Phở Saigon Verdun (Kevin\'s mom)', home: 'place:kevin_home', traits: T(0.55, 0.75, 0.4, 0.9, 0.4), likes: ['food'],
    history: 'came from Saigon in 1998; opened the restaurant in 2006; always gives Félix extra spring rolls', goal: 'see Kevin graduate, then retire', knownAs: 'Kevin\'s mom',
    week: [{ days: [0, 2, 3, 4, 5, 6], from: H(10, 30), to: H(21, 30), place: 'place:pho', doing: 'at the restaurant', busy: true }], links: [{ to: 'kevin', how: 'her son' }, { to: 'bao', how: 'her husband' }], known: { stage: 'met', how: 'Kevin\'s mom', close: 0.2, liking: 0.6 } },
  { id: 'bao', name: 'Bao Nguyen', age: 52, pronoun: 'he', role: 'co-owner and cook at Phở Saigon Verdun (Kevin\'s dad)', home: 'place:kevin_home', traits: T(0.3, 0.6, 0.4, 0.85, 0.35), likes: ['food', 'hockey'],
    history: 'quiet, a Canadiens fan, cooks the broth for 12 hours', goal: 'keep the restaurant going through the winter', knownAs: 'Kevin\'s dad',
    week: [{ days: [0, 2, 3, 4, 5, 6], from: H(9), to: H(21, 30), place: 'place:pho', doing: 'in the kitchen at the restaurant', busy: true }], links: [{ to: 'kevin', how: 'his son' }], known: { stage: 'met', how: 'Kevin\'s dad', close: 0.15, liking: 0.55 } },

  // ---- (beta 8) people who arrive later, each for a reason
  { id: 'samuel', name: 'Samuel Trudel', age: 18, pronoun: 'he', role: 'new part-time tech at Haddad Informatique', home: 'place:sixplex', traits: T(0.45, 0.7, 0.6, 0.6, 0.6), likes: ['pc', 'games', 'code'],
    history: 'just out of Secondaire 5, nervous, asks a lot of questions; Karim hired him off the help-wanted sign', goal: 'save for a car and not get fired in his first month', knownAs: 'the new guy at the shop',
    week: [{ days: [3], from: H(17), to: H(21), place: 'place:shop', doing: 'working at the shop', busy: true }, { days: [6], from: H(10), to: H(17), place: 'place:shop', doing: 'working at the shop', busy: true }],
    links: [{ to: 'karim', how: 'his new boss' }], arrives: { after: 'help-wanted', days: 6, because: 'Karim hired someone off the help-wanted sign' } },
  { id: 'karl', name: 'Karl Dumont', age: 30, pronoun: 'he', role: 'new evening barista at Café Bloc (hired for the holidays)', home: 'place:river_tower', traits: T(0.7, 0.6, 0.65, 0.5, 0.35), likes: ['games', 'music', 'movies'],
    history: 'moved back from Québec City after a breakup; knows the rules of every board game ever made', goal: 'start over in Montréal', knownAs: 'the new guy explaining board games at Café Bloc',
    week: [{ days: [3, 4, 5, 6, 0], from: H(16), to: H(23), place: 'place:cafe_bloc', doing: 'working at Café Bloc', busy: true }], arrives: { date: '2026-12-12', because: 'Café Bloc hired help for the holidays' } },
  { id: 'nour', name: 'Nour Haddad', age: 21, pronoun: 'she', role: 'Karim\'s niece, home from university in Ottawa for the holidays; helping at the shop', home: 'place:river_tower', traits: T(0.75, 0.6, 0.7, 0.65, 0.4), likes: ['code', 'barca', 'music', 'food'],
    history: 'studies software engineering at uOttawa; teases her uncle about his "museum of a shop"', goal: 'land a summer internship in Montréal', knownAs: 'the girl helping Karim at the shop over the holidays',
    week: [{ days: [1, 2, 3, 4, 5, 6], from: H(12), to: H(18), place: 'place:shop', doing: 'helping at the shop', busy: true }], links: [{ to: 'karim', how: 'her uncle' }], arrives: { date: '2026-12-19', because: 'home for the holidays' }, leaves: '2027-01-04' },
  { id: 'elodie', name: 'Élodie Marchand', age: 24, pronoun: 'she', role: 'new tenant in the sixplex (a sublet); nursing student at McGill', home: 'place:sixplex', traits: T(0.55, 0.75, 0.6, 0.7, 0.45), likes: ['books', 'music', 'dogs'],
    history: 'sublets the third floor from January to June; carries her bike up the stairs every day', goal: 'finish her nursing degree without going broke', knownAs: 'the new tenant in the sixplex who carries her bike up the stairs',
    week: [{ days: [1, 3, 5], from: H(17, 30), to: H(18, 15), place: 'place:dogpark', doing: 'walking her landlord\'s dog at the dog park' }], arrives: { date: '2027-01-02', because: 'a sublet starting in January' } },

  // ---- the people who work where he goes
  { id: 'lea', name: 'Léa Gagnon', age: 22, pronoun: 'she', role: 'barista at Café Rapido; illustrator', home: 'place:river_tower', traits: T(0.65, 0.7, 0.85, 0.5, 0.45), likes: ['art', 'music', 'games', 'movies'],
    history: 'studied illustration at UQAM, draws comics on receipt paper between customers; has paint on her hands most days', goal: 'sell her first comic at the Expozine fair', knownAs: 'the barista with paint on her hands at Café Rapido',
    week: [{ days: [1, 3, 5, 6], from: H(7), to: H(15), place: 'place:cafe', doing: 'working at Café Rapido', busy: true }, { days: [0], from: H(13), to: H(17), place: 'place:cafe_bloc', doing: 'drawing at Café Bloc' }],
    links: [{ to: 'mathis', how: 'her coworker' }], life: [{ date: '2026-12-09', what: 'Léa sold her first illustration online', mood: 0.3 }] },
  { id: 'mathis', name: 'Mathis Roy', age: 24, pronoun: 'he', role: 'barista at Café Rapido; plays bass in a band', home: 'place:sixplex', traits: T(0.75, 0.6, 0.7, 0.4, 0.3), likes: ['music', 'hockey', 'food'],
    history: 'dropped out of a music program, plays bass in three bands at once, knows every regular\'s order', goal: 'tour Québec with one of his bands next summer', knownAs: 'the tall barista at Café Rapido who hums while he works',
    week: [{ days: [2, 4, 0], from: H(7), to: H(15), place: 'place:cafe', doing: 'working at Café Rapido', busy: true }, { days: [6], from: H(14), to: H(21), place: 'place:cafe', doing: 'working at Café Rapido', busy: true }, { days: [5], from: H(21), to: H(25), place: 'place:brasserie', doing: 'at Le Trèfle' }], links: [{ to: 'lea', how: 'his coworker' }, { to: 'laurence', how: 'they play together sometimes' }] },
  { id: 'ines', name: 'Inès Lefort', age: 23, pronoun: 'she', role: 'evening barista at Café Rapido; psychology student at Concordia', home: 'place:sixplex', traits: T(0.6, 0.75, 0.75, 0.6, 0.5), likes: ['books', 'music', 'movies', 'games'],
    history: 'studies for her psych exams behind the counter; recommends a book to anyone who looks tired', goal: 'get into a master\'s in clinical psychology', knownAs: 'the evening barista at Café Rapido who reads behind the counter',
    week: [{ days: WK, from: H(15), to: H(21), place: 'place:cafe', doing: 'working the evening at Café Rapido', busy: true }, { days: [6], from: H(10), to: H(14), place: 'place:library', doing: 'studying at the library' }], links: [{ to: 'lea', how: 'her coworker' }] },
  { id: 'tom', name: 'Tom Nadeau', age: 19, pronoun: 'he', role: 'evening clerk at the Verdun library; Dawson student (Liberal Arts)', home: 'place:river_tower', traits: T(0.4, 0.7, 0.8, 0.55, 0.55), likes: ['games', 'books', 'movies', 'code'],
    history: 'reads fantasy novels at the desk; secretly writes a tabletop RPG; recognizes Félix from the Dawson hallways', goal: 'run his tabletop campaign with real players', knownAs: 'the guy at the library desk in the evenings (he\'s at Dawson too)',
    week: [{ days: [1, 2, 3, 4], from: H(16), to: H(20), place: 'place:library', doing: 'working the desk at the library', busy: true }, { days: [5], from: H(18), to: H(23), place: 'place:cafe_bloc', doing: 'playing board games at Café Bloc' }] },
  { id: 'nadia', name: 'Nadia Bouchard', age: 31, pronoun: 'she', role: 'pharmacist at the Jean Coutu', home: 'place:river_tower', traits: T(0.5, 0.75, 0.5, 0.9, 0.35), likes: ['books', 'sport'],
    history: 'runs half-marathons; explains everything twice, kindly', goal: 'buy a condo before 35', knownAs: 'the pharmacist at the Jean Coutu',
    week: [{ days: WK, from: H(9), to: H(17, 30), place: 'place:pharmacy', doing: 'working at the pharmacy', busy: true }] },
  { id: 'ferland', name: 'Jean-Guy Ferland', age: 67, pronoun: 'he', role: 'owner of Quincaillerie Ferland', home: 'place:sixplex', traits: T(0.55, 0.6, 0.3, 0.8, 0.3), likes: ['hockey', 'montreal'],
    history: 'third generation in the store; knows his dad from job sites', goal: 'find someone to take over the store', knownAs: 'the old man at the hardware store',
    week: [{ days: [1, 2, 3, 4, 5, 6], from: H(9), to: H(17), place: 'place:hardware', doing: 'at his hardware store', busy: true }], links: [{ to: 'dad', how: 'knows him from job sites' }] },
  { id: 'marco', name: 'Marco Ricci', age: 45, pronoun: 'he', role: 'barber at Barbier Marco', home: 'place:river_tower', traits: T(0.85, 0.65, 0.4, 0.6, 0.3), likes: ['hockey', 'barca', 'food'],
    history: 'talks hockey nonstop; his shop has a signed Carey Price photo', goal: 'open a second chair and hire someone', knownAs: 'the barber on Wellington',
    week: [{ days: [2, 3, 4, 5, 6], from: H(9), to: H(19), place: 'place:barber', doing: 'cutting hair', busy: true }] },
  { id: 'hugo', name: 'Hugo Lapointe', age: 27, pronoun: 'he', role: 'owner of Pixel Échange (used video games)', home: 'place:sixplex', traits: T(0.6, 0.65, 0.8, 0.45, 0.4), likes: ['games', 'pc', 'code', 'movies'],
    history: 'opened the store with his savings in 2023; repairs old consoles in the back; runs the monthly Smash tournament', goal: 'make the store last past its third year', knownAs: 'the guy who runs the used-games store',
    week: [{ days: [0, 3, 4, 5, 6], from: H(11), to: H(20), place: 'place:games', doing: 'at his store', busy: true }], links: [{ to: 'yasmine', how: 'his employee' }, { to: 'olivier', how: 'a tournament regular' }] },
  { id: 'yasmine', name: 'Yasmine Aït-Ali', age: 20, pronoun: 'she', role: 'clerk at Pixel Échange; Concordia computation arts student', home: 'place:amira_home', traits: T(0.55, 0.5, 0.85, 0.6, 0.45), likes: ['games', 'art', 'code', 'music'],
    history: 'the best Smash player on Wellington, and she knows it; makes pixel art', goal: 'make an indie game with friends', knownAs: 'the girl at the game store who\'s better than everyone at Smash',
    week: [{ days: WK, from: H(10), to: H(16), place: 'place:concordia', doing: 'at Concordia', busy: true }, { days: [5, 6, 0], from: H(12), to: H(20), place: 'place:games', doing: 'working at Pixel Échange', busy: true }], links: [{ to: 'amira', how: 'they know each other from Concordia' }] },
  { id: 'gaby', name: 'Gabrielle "Gaby" Ouellet', age: 58, pronoun: 'she', role: 'owner of Chez Gaby', home: 'place:sixplex', traits: T(0.8, 0.6, 0.4, 0.7, 0.4), likes: ['food', 'hockey', 'montreal'],
    history: 'has run the casse-croûte for 25 years; knows every kid in the neighbourhood by their order', goal: 'replace the old fryer before it dies for good', knownAs: 'Gaby',
    week: [{ days: ALL, from: H(11), to: H(20), place: 'place:gaby', doing: 'at Chez Gaby', busy: true }], known: { stage: 'met', how: 'the owner of Chez Gaby, since he was a kid', close: 0.15, liking: 0.6 } },
  { id: 'ravi', name: 'Ravi Patel', age: 40, pronoun: 'he', role: 'owner of the dépanneur', home: 'place:river_tower', traits: T(0.6, 0.65, 0.45, 0.85, 0.35), likes: ['food', 'barca'],
    history: 'took over the dep from his uncle; watches cricket on his phone behind the counter', goal: 'send his daughter to a good private school', knownAs: 'the guy at the dep',
    week: [{ days: ALL, from: H(7), to: H(19), place: 'place:dep', doing: 'at the dep', busy: true }] },
  { id: 'chantal', name: 'Chantal Deschamps', age: 50, pronoun: 'she', role: 'shift lead at the Tim Hortons', home: 'place:river_tower', traits: T(0.65, 0.55, 0.3, 0.8, 0.5), likes: ['hockey', 'food'],
    history: 'has worked mornings at Tim\'s for 15 years; calls everyone "mon beau"', goal: 'make it to retirement with her knees intact', knownAs: 'the morning lady at Tim\'s',
    week: [{ days: WK, from: H(5), to: H(13), place: 'place:tims', doing: 'working at Tim\'s', busy: true }] },
  { id: 'caron', name: 'Dr. Émilie Caron', age: 38, pronoun: 'she', role: 'family doctor at the walk-in clinic', home: 'place:river_tower', traits: T(0.45, 0.7, 0.6, 0.9, 0.4), likes: ['books', 'sport'],
    history: 'sees forty patients a day; runs on coffee and patience', goal: 'take a real vacation this year', knownAs: 'the doctor at the walk-in',
    week: [{ days: [1, 3, 5], from: H(8), to: H(16), place: 'place:walkin', doing: 'seeing patients at the walk-in', busy: true }] },
  { id: 'luc', name: 'Luc Bergevin', age: 35, pronoun: 'he', role: 'bartender at Le Trèfle; runs trivia night', home: 'place:sixplex', traits: T(0.8, 0.55, 0.6, 0.5, 0.35), likes: ['hockey', 'music', 'movies'],
    history: 'knows a useless fact about everything; Habs games on every screen', goal: 'save enough to open his own bar', knownAs: 'the bartender at Le Trèfle',
    week: [{ days: [2, 3, 4, 5, 6], from: H(17), to: H(27), place: 'place:brasserie', doing: 'behind the bar at Le Trèfle', busy: true }] },
  { id: 'isabelle', name: 'Isabelle Côté', age: 44, pronoun: 'she', role: 'librarian at the Verdun library', home: 'place:river_tower', traits: T(0.45, 0.8, 0.75, 0.8, 0.4), likes: ['books', 'montreal', 'art'],
    history: 'started the homework club; recommends exactly one book to everyone, and it\'s always good', goal: 'get the borough to keep the library open on Sundays', knownAs: 'the librarian with the big glasses',
    week: [{ days: [2, 3, 4, 5, 6], from: H(10), to: H(18), place: 'place:library', doing: 'working at the library', busy: true }] },
  { id: 'benoit', name: 'Benoît Lalonde', age: 33, pronoun: 'he', role: 'coordinator at the community centre', home: 'place:sixplex', traits: T(0.75, 0.8, 0.6, 0.7, 0.35), likes: ['sport', 'music', 'montreal'],
    history: 'organizes the Christmas market and the food bank; always looking for volunteers', goal: 'find twenty volunteers for the Christmas market', knownAs: 'the guy who runs the community centre',
    week: [{ days: WK, from: H(9), to: H(17), place: 'place:community', doing: 'at the community centre', busy: true }, { days: [6, 0], from: H(9, 30), to: H(17), place: 'place:community', doing: 'running the Christmas market', busy: true }] },
  { id: 'sami', name: 'Sami Khoury', age: 26, pronoun: 'he', role: 'cook at Shawarma Beyrouth', home: 'place:river_tower', traits: T(0.65, 0.6, 0.5, 0.6, 0.35), likes: ['food', 'barca', 'games'],
    history: 'a Barça fan too; argues about Messi with anyone who stays long enough', goal: 'open a food truck', knownAs: 'the shawarma guy',
    week: [{ days: [4, 5, 6, 0], from: H(17), to: H(27), place: 'place:shawarma', doing: 'on the grill at Beyrouth', busy: true }] },
  { id: 'fontaine', name: 'Dr. Claire Fontaine', age: 42, pronoun: 'she', role: 'veterinarian on avenue de Verdun', home: 'place:river_tower', traits: T(0.5, 0.8, 0.55, 0.85, 0.4), likes: ['dogs', 'books'],
    history: 'diagnosed Biscuit\'s arthritis in October', goal: 'hire a second vet', knownAs: 'Biscuit\'s vet',
    week: [{ days: WK, from: H(8), to: H(18), place: 'place:vet', doing: 'at the clinic', busy: true }], known: { stage: 'met', how: 'Biscuit\'s vet', close: 0.05, liking: 0.5 } },

  // ---- his classmates (in his classes at Dawson)
  { id: 'jo', name: 'Jonathan "Jo" Mercier', age: 20, pronoun: 'he', role: 'Computer Science classmate at Dawson', home: 'place:river_tower', traits: T(0.7, 0.6, 0.6, 0.45, 0.35), likes: ['games', 'pc', 'hockey', 'code'],
    history: 'sits behind him in networks; builds custom keyboards; always has a bag of Doritos', goal: 'land an internship at a game studio', knownAs: 'the guy who sits behind him in networks', known: { stage: 'met', how: 'in his classes since August', close: 0.05, liking: 0.5 }, week: [...DAWSON_CLASS, { days: [5], from: H(18), to: H(22), place: 'place:games', doing: 'at Pixel Échange' }] },
  { id: 'aicha', name: 'Aïcha Diallo', age: 19, pronoun: 'she', role: 'Computer Science classmate at Dawson', home: 'place:amira_home', traits: T(0.3, 0.7, 0.8, 0.85, 0.5), likes: ['code', 'books', 'music'],
    history: 'quiet, the best programmer in the class, explains recursion better than the teacher', goal: 'get a scholarship to Polytechnique', knownAs: 'the quiet girl who always finishes the lab first', known: { stage: 'met', how: 'in his classes since August', close: 0.05, liking: 0.5 }, week: [...DAWSON_CLASS, { days: [6], from: H(10), to: H(14), place: 'place:library', doing: 'studying at the library' }] },
  { id: 'fa', name: 'Félix-Antoine Girard', age: 21, pronoun: 'he', role: 'Computer Science classmate at Dawson', home: 'place:sixplex', traits: T(0.8, 0.5, 0.4, 0.5, 0.3), likes: ['sport', 'hockey', 'music'],
    history: '"the other Félix"; plays in a beer league, laughs too loud in class', goal: 'finish the DEC and work for his uncle\'s IT company', knownAs: 'the other Félix in his class', known: { stage: 'met', how: 'in his classes since August', close: 0.05, liking: 0.5 }, week: [...DAWSON_CLASS, { days: [4, 6], from: H(19), to: H(22), place: 'place:rink', doing: 'playing pickup hockey' }, { days: [1, 3], from: H(17, 30), to: H(19), place: 'place:gym', doing: 'at the gym' }] },
  { id: 'mei', name: 'Mei Lin Zhou', age: 20, pronoun: 'she', role: 'Computer Science classmate at Dawson; works at the Alexis Nihon food court', home: 'place:river_tower', traits: T(0.55, 0.7, 0.65, 0.65, 0.45), likes: ['food', 'movies', 'code'],
    history: 'reviews every restaurant in Montréal on her phone; works weekends at the food court', goal: 'start a food blog that actually gets readers', knownAs: 'the girl in his class who always knows where to eat', known: { stage: 'met', how: 'in his classes since August', close: 0.05, liking: 0.5 },
    week: [...DAWSON_CLASS, { days: WE, from: H(11), to: H(19), place: 'place:alexis_nihon', doing: 'working at the food court', busy: true }] },

  // ---- neighbours and regulars
  { id: 'rosa', name: 'Rosa Medeiros', age: 61, pronoun: 'she', role: 'retired seamstress; lives in the sixplex', home: 'place:sixplex', traits: T(0.75, 0.75, 0.4, 0.6, 0.4), likes: ['dogs', 'food', 'montreal'],
    history: 'from the Azores; her little dog Lulu; brings soup to Madame Thibodeau', goal: 'see her grandchildren in Toronto more', knownAs: 'the lady with the little white dog at the dog park',
    week: [{ days: ALL, from: H(17, 30), to: H(18, 30), place: 'place:dogpark', doing: 'at the dog park with Lulu' }, { days: [1, 3, 5], from: H(8), to: H(8, 45), place: 'place:wilson_park', doing: 'walking Lulu in the little park' }, { days: [4], from: H(10), to: H(11, 30), place: 'place:maxi', doing: 'doing her groceries at the Maxi' }, { days: [0], from: H(9, 30), to: H(11, 30), place: 'place:church', doing: 'at Sunday mass' }], links: [{ to: 'thibodeau', how: 'brings her soup' }] },
  { id: 'gilles', name: 'Gilles Beaulieu', age: 72, pronoun: 'he', role: 'retired bus driver; a dog-park and Tim\'s regular', home: 'place:river_tower', traits: T(0.7, 0.55, 0.35, 0.6, 0.35), likes: ['hockey', 'dogs', 'montreal'],
    history: 'drove the 58 for thirty years; his husky Kaïa; opinions about the Canadiens\' power play', goal: 'see the Habs win one more Cup', knownAs: 'the old man with the husky',
    week: [{ days: ALL, from: H(7), to: H(8, 30), place: 'place:tims', doing: 'having his coffee at Tim\'s' }, { days: ALL, from: H(17), to: H(18), place: 'place:dogpark', doing: 'at the dog park with Kaïa' }] },
  { id: 'kenny', name: 'Kenny Wong', age: 34, pronoun: 'he', role: 'ER nurse at Hôpital de Verdun (nights); lives in the sixplex', home: 'place:sixplex', traits: T(0.5, 0.7, 0.55, 0.75, 0.45), likes: ['games', 'food', 'sport'],
    history: 'works nights in the ER, sleeps days; plays Mario Kart to unwind', goal: 'switch to day shifts', knownAs: 'the guy from the sixplex in scrubs',
    week: [{ days: [0, 1, 2, 4], from: H(19), to: H(31), place: 'place:hospital', doing: 'on a night shift in the ER', busy: true }, { days: [5, 6], from: H(13), to: H(15), place: 'place:cafe', doing: 'at Café Rapido' }] },
  { id: 'daniel', name: 'Daniel Ouimet', age: 28, pronoun: 'he', role: 'developer at the web agency in Griffintown', home: 'place:river_tower', traits: T(0.55, 0.65, 0.7, 0.7, 0.35), likes: ['code', 'pc', 'sport', 'music'],
    history: 'self-taught, got hired at the agency from a Dawson internship six years ago; runs the river path every morning', goal: 'become a team lead', knownAs: 'the runner who works on a laptop at Café Rapido on weekends',
    week: [{ days: [6], from: H(8), to: H(9), place: 'place:canal', doing: 'running along the Lachine Canal' }, { days: WK, from: H(9), to: H(18), place: 'place:agency', doing: 'at work in Griffintown', busy: true }, { days: WE, from: H(9, 30), to: H(12, 30), place: 'place:cafe', doing: 'on his laptop at Café Rapido' }], links: [{ to: 'julie', how: 'his partner' }] },
  { id: 'julie', name: 'Julie Bernier', age: 29, pronoun: 'she', role: 'teacher at the elementary school', home: 'place:river_tower', traits: T(0.65, 0.8, 0.6, 0.75, 0.45), likes: ['books', 'music', 'art'],
    history: 'teaches grade 3; sings in the church choir in December', goal: 'get her class through the year without lice', knownAs: 'the teacher who waves at the crossing',
    week: [{ days: WK, from: H(7, 30), to: H(16), place: 'place:elementary', doing: 'teaching', busy: true }, { days: [0], from: H(14), to: H(17), place: 'place:church', doing: 'at choir' }], links: [{ to: 'daniel', how: 'her partner' }] },
  { id: 'louise', name: 'Louise Pelletier', age: 66, pronoun: 'she', role: 'retired; choir member and community-centre volunteer', home: 'place:sixplex', traits: T(0.7, 0.85, 0.5, 0.7, 0.35), likes: ['music', 'food', 'montreal'],
    history: 'runs the tourtière table at the Christmas market every year', goal: 'sell 200 tourtières for the food bank', knownAs: 'the lady at the tourtière table',
    week: [{ days: [0], from: H(9, 30), to: H(11, 30), place: 'place:church', doing: 'at Sunday mass' }, { days: [6, 0], from: H(12), to: H(17), place: 'place:community', doing: 'at the tourtière table' }, { days: [4], from: H(9), to: H(12), place: 'place:community', doing: 'volunteering at the food bank' }] },

  // ---- friends of his friends
  { id: 'etienne', name: 'Étienne Paquette', age: 20, pronoun: 'he', role: 'works nights at the Couche-Tard with Jay', home: 'place:sixplex', traits: T(0.6, 0.6, 0.55, 0.4, 0.4), likes: ['games', 'music', 'pc'],
    history: 'Jay\'s coworker; builds PCs for his cousins; wants to do the same thing Félix does', goal: 'save for a 4090', knownAs: 'Jay\'s coworker',
    week: [{ days: [3, 5, 6], from: H(16), to: H(24), place: 'place:couche_tard', doing: 'working at the Couche-Tard', busy: true }, { days: [0, 1], from: H(19), to: H(23), place: 'place:jay', doing: 'gaming at Jay\'s' }], links: [{ to: 'jay', how: 'his coworker' }] },
  { id: 'laurence', name: 'Laurence Gagné', age: 21, pronoun: 'she', role: 'drummer in Noémie\'s band; UQAM student', home: 'place:noemie_home', traits: T(0.85, 0.5, 0.75, 0.4, 0.3), likes: ['music', 'art', 'movies'],
    history: 'Noémie\'s roommate and drummer; loud, funny, protective of Noémie', goal: 'get the band a proper EP recorded', knownAs: 'the drummer in Noémie\'s band',
    week: [{ days: WK, from: H(10), to: H(16), place: 'place:uqam', doing: 'at UQAM', busy: true }], links: [{ to: 'noemie', how: 'her roommate and drummer' }, { to: 'mathis', how: 'they play together sometimes' }] },
  { id: 'simone', name: 'Simone Arsenault', age: 20, pronoun: 'she', role: 'photography student at Concordia; Amira\'s friend', home: 'place:amira_home', traits: T(0.55, 0.7, 0.9, 0.5, 0.5), likes: ['art', 'movies', 'montreal'],
    history: 'shoots film like Amira; sells prints at the Atwater Market on Saturdays', goal: 'have her first solo show', knownAs: 'Amira\'s friend with the old camera',
    week: [{ days: WK, from: H(10), to: H(16), place: 'place:concordia', doing: 'at Concordia', busy: true }, { days: [6], from: H(10), to: H(15), place: 'place:atwater_market', doing: 'selling prints at the market' }], links: [{ to: 'amira', how: 'her friend' }] },
  { id: 'zack', name: 'Zack Morrison', age: 19, pronoun: 'he', role: 'engineering student at Polytechnique; Kevin\'s friend', home: 'place:river_tower', traits: T(0.7, 0.5, 0.5, 0.55, 0.35), likes: ['games', 'code', 'sport'],
    history: 'Kevin\'s Valorant duo; English from the West Island, terrible French, tries anyway', goal: 'make the Polytechnique esports team', knownAs: 'Kevin\'s friend from Poly',
    week: [{ days: WK, from: H(8, 30), to: H(17), place: 'place:poly', doing: 'at Polytechnique', busy: true }, { days: [6], from: H(18), to: H(22), place: 'place:pho', doing: 'eating at the Nguyens\' restaurant' }], links: [{ to: 'kevin', how: 'his friend' }] }
];

/** (beta 10) what people ask of him, from their own goals, when they know him well enough and they're talking: Benoît
 *  needs volunteers for the Christmas market, Hugo fills his Smash tournament, Priya wants the project done before the deadline */
export interface Ask { id: string; who: string; from: string; to: string; minStage: Stage; ask: string; activity: string; next: (date: string) => { date: string; minute: number } | null; durationMin: number; why: string }
const nextWd = (date: string, wd: number, hour: number): { date: string; minute: number } => { let d = new Date(date + 'T12:00:00Z'); for (let i = 1; i <= 7; i++) { d = new Date(d.getTime() + 864e5); if (d.getUTCDay() === wd) return { date: d.toISOString().slice(0, 10), minute: hour * 60 }; } return { date, minute: hour * 60 }; };
export const ASKS: Ask[] = [
  { id: 'market', who: 'benoit', from: '2026-11-25', to: '2026-12-18', minStage: 'met', ask: 'help out at the Christmas market on Saturday', activity: 'event', next: (d) => nextWd(d, 6, 10), durationMin: 180, why: 'he needs twenty volunteers' },
  { id: 'smash', who: 'hugo', from: '2026-11-01', to: '2027-03-31', minStage: 'met', ask: 'come to the Smash tournament on Friday', activity: 'event', next: (d) => { const n = nextWd(d, 5, 18); const day = new Date(n.date + 'T12:00:00Z'); const last = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)).getUTCDate(); return day.getUTCDate() > last - 7 ? n : null; }, durationMin: 180, why: 'he likes a full bracket' },
  { id: 'project', who: 'priya', from: '2026-11-23', to: '2026-12-09', minStage: 'acquaintance', ask: 'meet at the library to finish the project', activity: 'project', next: (d) => { const n = nextWd(d, new Date(d + 'T12:00:00Z').getUTCDay() >= 5 ? 1 : new Date(d + 'T12:00:00Z').getUTCDay() + 1, 16); return n; }, durationMin: 120, why: 'the deadline is the 11th and Olivier won\'t' }
];

export interface Rel { stage: Stage; seen: number; talks: number; hours: number; liking: number; theirs: number; close: number; met: string | null; how: string | null; since: string | null; last: string | null; heard: string[]; hoursAtFriend?: number }
export interface Lived { mood: number; stress: number; memories: Array<{ at: string; what: string }> }
export interface PopulationState { v: 1; rel: Record<string, Rel>; lives: Record<string, Lived>; lastDay: string | null; arrived?: Record<string, string>; signSince?: string | null; /** (beta 15, §51) who moved away, when and why */ left?: Record<string, { date: string; why: string }> }

const clamp = (n: number, a = 0, b = 1): number => (n < a ? a : n > b ? b : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const minuteOf = (at: Date): { wd: number; m: number; date: string } => { const L = local(at); return { wd: new Date(L.date + 'T12:00:00Z').getUTCDay(), m: L.h * 60 + L.min, date: L.date }; };

export class Population {
  s: PopulationState;
  constructor(s: PopulationState | null) {
    this.s = s && s.v === 1 ? s : { v: 1, rel: {}, lives: {}, lastDay: null };
    for (const p of PEOPLE_DEFS) {
      if (!this.s.rel[p.id]) this.s.rel[p.id] = { stage: p.known ? p.known.stage : 'stranger', seen: p.known ? 10 : 0, talks: p.known ? 6 : 0, hours: p.known ? (p.known.close || 0) * 120 : 0, liking: p.known ? p.known.liking || 0.5 : 0.5, theirs: p.known ? p.known.liking || 0.5 : 0.5, close: p.known ? p.known.close || 0.1 : 0, met: null, how: p.known ? p.known.how : null, since: null, last: null, heard: [] };
      if (!this.s.lives[p.id]) this.s.lives[p.id] = { mood: 0.55, stress: 0.3, memories: [] };
    }
  }
  def(id: string): PersonDef | undefined { return PEOPLE_DEFS.find((p) => p.id === id); }
  /** where they are now: their week; otherwise home (asleep at night) */
  where(id: string, at: Date): { place: string; doing: string; busy: boolean; asleep: boolean } {
    const p = this.def(id)!; const { wd, m } = minuteOf(at);
    for (const b of p.week) {
      const inDay = b.days.includes(wd) && m >= b.from && m < Math.min(b.to, 1440); const past = b.to > 1440 && b.days.includes((wd + 6) % 7) && m < b.to - 1440;
      if (inDay || past) return { place: b.place, doing: b.doing, busy: !!b.busy, asleep: false };
    }
    const sleeps = p.age >= 60 ? m >= H(22) || m < H(7) : m >= H(23, 30) || m < H(7, 30);
    return { place: p.home, doing: sleeps ? 'asleep' : 'at home', busy: sleeps, asleep: sleeps };
  }
  /** is this person part of his world yet (and still)? Most always were; some arrive later, for a reason */
  isHere(id: string, at: Date): boolean {
    const p = this.def(id)!; const d = local(at).date; { const gone = (this.s.left || {})[id]; if (gone && gone.date <= d) return false; } if (!p.arrives) return true; const a = (this.s.arrived || {})[id];
    const gone = (this.s.left || {})[id]; if (gone && gone.date <= d) return false;
    return !!a && a <= d && (!p.leaves || d < p.leaves);
  }
  /** (beta 15, §51) moving day (July 1) and the odd move during the year: a few neighbours leave the neighbourhood, for their
   *  own reasons (Québec's moving day turns over a large share of leases every year). Main characters and the people Félix's
   *  life is built around stay */
  departures(date: string): Array<{ id: string; why: string }> {
    const out: Array<{ id: string; why: string }> = []; const left = this.s.left || (this.s.left = {}); const july = date.slice(5) === '07-01';
    for (const p of PEOPLE_DEFS) { if (left[p.id] || ['karim', 'kevin', 'priya', 'olivier', 'maude', 'thibodeau', 'gaby', 'anh', 'bao'].includes(p.id) || !/sixplex|river_tower/.test(p.home)) continue;
      if (dice('leave:' + p.id + ':' + date) < (july ? 0.08 : 0.0004)) { const why = ['a bigger place in Lachine', 'moving in with their partner', 'a job in Toronto', 'the rent went up too much'][Math.floor(dice('leave-why:' + p.id + date) * 4)]; left[p.id] = { date, why }; out.push({ id: p.id, why }); } }
    return out;
  }
  /** (once a day) who arrives today: a date reached, or enough days since something in the world (Karim's sign) */
  arrivals(date: string, signUp: boolean): Array<{ id: string; because: string }> {
    const out: Array<{ id: string; because: string }> = []; const arr = this.s.arrived || (this.s.arrived = {});
    if (signUp && !this.s.signSince) this.s.signSince = date;
    for (const p of PEOPLE_DEFS) { if (!p.arrives || arr[p.id]) continue; const a = p.arrives;
      const due = a.date ? date >= a.date : a.after === 'help-wanted' && !!this.s.signSince && (Date.parse(date) - Date.parse(this.s.signSince)) / 864e5 >= (a.days || 7);
      if (due) { arr[p.id] = date; out.push({ id: p.id, because: a.because }); } }
    return out;
  }
  /** who's at a place right now (awake, and part of his world) */
  presentAt(place: string, at: Date): string[] { return PEOPLE_DEFS.filter((p) => { if (!this.isHere(p.id, at)) return false; const w = this.where(p.id, at); return w.place === place && !w.asleep; }).map((p) => p.id); }

  /** (their own lives, once a day) moods drift to their baseline, what's coming in their lives happens on its day */
  day(date: string, at: Date): Array<{ id: string; what: string }> {
    if (this.s.lastDay === date) return []; this.s.lastDay = date; const out: Array<{ id: string; what: string }> = [];
    const finals = date >= '2026-12-08' && date <= '2026-12-20';
    for (const p of PEOPLE_DEFS) {
      const L = this.s.lives[p.id]; const base = 0.6 - p.traits.n * 0.2;
      L.mood = r3(clamp(L.mood + (base - L.mood) * 0.3 + (dice('pop-mood:' + p.id + ':' + date) - 0.5) * 0.12));
      L.stress = r3(clamp(L.stress * 0.8 + (finals && /student|classmate/i.test(p.role) ? 0.15 : 0.04) + p.traits.n * 0.03));
      for (const e of p.life || []) if (e.date === date) { L.mood = r3(clamp(L.mood + e.mood)); if (e.stress) L.stress = r3(clamp(L.stress + e.stress)); L.memories = [...L.memories, { at: at.toISOString(), what: e.what }].slice(-8); out.push({ id: p.id, what: e.what }); }
    }
    return out;
  }

  /** (beta 10) something happens in their life (from the World Persona or the world's rules): their mood, their memory */
  happen(id: string, at: Date, what: string, mood = 0, stress = 0): void { const L = this.s.lives[id]; if (!L) return; L.mood = r3(clamp(L.mood + mood)); L.stress = r3(clamp(L.stress + stress)); L.memories = [...L.memories, { at: at.toISOString(), what }].slice(-8); }
  /** a stretch he spends somewhere with people around: he notices faces, and sometimes they talk. `ctx` says what kind of
   *  moment it is (they serve him, they're in his class, they work with him, they were introduced by a friend, an event) */
  encounter(id: string, at: Date, minutes: number, ctx: 'serve' | 'class' | 'cowork' | 'friend-intro' | 'event' | 'regular' | 'dogs' | 'hangout', him: { open: number; likes: string[]; mood: number }, key: string, where = ''): { first?: 'familiar' | 'met'; stage?: Stage; talked: boolean; heard?: string } {
    const p = this.def(id)!; const r = this.s.rel[id]; const L = this.s.lives[id]; if (minutes < 5) return { talked: false };
    r.seen++; r.last = at.toISOString(); const before = r.stage;
    if (r.stage === 'stranger' && (r.seen >= 3 || ctx === 'friend-intro' || ctx === 'serve' && dice('pop-notice:' + key) < 0.3)) r.stage = 'familiar';
    const base: Record<typeof ctx, number> = { serve: 0.65, class: 0.22, cowork: 0.85, 'friend-intro': 0.85, event: 0.3, regular: 0.08, dogs: 0.35, hangout: 1 };
    const known = STAGES.indexOf(r.stage) >= 2 ? 0.15 : 0;
    const p0 = clamp((base[ctx] + known) * (0.6 + 0.4 * p.traits.e) * (0.6 + 0.8 * him.open) * (L.stress > 0.7 ? 0.7 : 1));
    if (dice('pop-talk:' + key) >= p0) return { talked: false, first: before === 'stranger' && r.stage === 'familiar' ? 'familiar' : undefined };
    const talkMin = Math.min(minutes, { serve: 3, class: 10, cowork: minutes * 0.3, 'friend-intro': 25, event: 15, regular: 8, dogs: 10, hangout: minutes * 0.85 }[ctx]);
    r.talks++; r.hours = r3(r.hours + talkMin / 60);
    const shared = p.likes.filter((x) => him.likes.includes(x)).length;
    const quality = clamp(0.35 + shared * 0.12 + (p.traits.a - 0.5) * 0.4 + (L.mood - 0.5) * 0.3 + (him.mood - 0.5) * 0.3 + (dice('pop-q:' + key) - 0.5) * 0.3);
    // (how much they like each other: an average of how their conversations go, not a count that only climbs)
    const w = Math.min(0.25, 0.05 + talkMin / 120); const theirQ = clamp(quality * (0.75 + p.traits.a * 0.5));
    r.liking = r3(clamp(r.liking + w * (quality - r.liking))); r.theirs = r3(clamp(r.theirs + w * (theirQ - r.theirs)));
    // closeness grows with time talking and liking on both sides (and slower the closer they already are)
    r.close = r3(clamp(r.close + (talkMin / 60) * 0.012 * Math.max(0, Math.min(r.liking, r.theirs) - 0.3) * 2 * (1 - r.close)));
    let first: 'familiar' | 'met' | undefined;
    if (STAGES.indexOf(r.stage) < 2 && (ctx === 'friend-intro' || ctx === 'cowork' || ctx === 'hangout' || dice('pop-name:' + key) < (r.talks <= 1 ? 0.06 : 0.15 + r.talks * 0.08)) /* (names come after a few conversations, rarely the first) */) { r.stage = 'met'; r.met = at.toISOString(); r.how = r.how || ({ serve: 'at ' + (where || 'a place he goes'), class: 'in class', cowork: 'at work', 'friend-intro': 'through a friend', event: 'at a neighbourhood event', regular: 'a regular at ' + (where || 'a place he goes'), dogs: 'at the dog park', hangout: 'hanging out' }[ctx]); first = 'met'; }
    if (r.stage === 'met' && r.talks >= 5 && r.liking >= 0.45) { r.stage = 'acquaintance'; r.since = at.toISOString(); }
    if (r.stage === 'acquaintance' && r.close >= 0.4 && r.liking >= 0.55 && r.theirs >= 0.55) { r.stage = 'friend'; r.since = at.toISOString(); r.hoursAtFriend = r.hours; }
    // talking, they tell him what's going on with them (what he hasn't heard)
    let heard: string | undefined; if (STAGES.indexOf(r.stage) >= 2) { const news = L.memories.find((x) => !r.heard.includes(x.at)); if (news) { r.heard = [...r.heard, news.at].slice(-12); heard = news.what; } }
    return { talked: true, first, stage: r.stage !== before ? r.stage : undefined, heard };
  }
  /** more time together within the same visit (a shift side by side, a class, a hangout): hours and closeness grow, no
   *  new first impression */
  accrue(id: string, minutes: number, ctx: string): void {
    const r = this.s.rel[id]; const share = ctx === 'hangout' ? 0.85 : ctx === 'cowork' ? 0.3 : ctx === 'class' ? 0.1 : 0; if (!share || minutes < 5) return;
    const m = minutes * share; r.hours = r3(r.hours + m / 60); r.close = r3(clamp(r.close + (m / 60) * 0.012 * Math.max(0, Math.min(r.liking, r.theirs) - 0.3) * 2 * (1 - r.close)));
    if (r.stage === 'acquaintance' && r.close >= 0.4 && r.liking >= 0.55 && r.theirs >= 0.55) { r.stage = 'friend'; r.since = new Date().toISOString(); r.hoursAtFriend = r.hours; }
  }
  /** who he'd text to hang out with now: someone he's friends (or friendly acquaintances) with, free right now */
  toSee(at: Date): { id: string; name: string; score: number } | null {
    let best: { id: string; name: string; score: number } | null = null;
    for (const p of PEOPLE_DEFS) { const r = this.s.rel[p.id]; if (!this.isHere(p.id, at) || STAGES.indexOf(r.stage) < 3 || p.age < 16 || p.age > 32 || ['karim'].includes(p.id)) continue; /* (someone his age he'd actually text, not his boss or the neighbour downstairs) */ const w = this.where(p.id, at); if (w.busy || w.asleep) continue; const sc = Math.min(r.liking, r.theirs) + r.close * 0.5; if (!best || sc > best.score) best = { id: p.id, name: p.name.replace(/ ".*"/, ''), score: r3(sc) }; }
    return best;
  }
  /** whether they say yes (their mood, how much they like him, how sociable they are, their stress) */
  answer(id: string, at: Date): { yes: boolean; why: string } {
    const p = this.def(id)!; const r = this.s.rel[id]; const L = this.s.lives[id]; const first = p.name.split(' ')[0].replace(/"/g, '');
    const yes = dice('pop-yes:' + id + ':' + at.toISOString().slice(0, 13)) < clamp(0.15 + r.theirs * 0.45 + p.traits.e * 0.2 + L.mood * 0.2 - L.stress * 0.25);
    return yes ? { yes, why: first + ' said sure' } : { yes, why: first + (L.stress > 0.6 ? ' is swamped right now' : ' can\'t today') };
  }
  /** what he knows of each person he's at least noticed (the People view): never more than he's learned */
  view(at: Date): Array<Record<string, unknown>> {
    return PEOPLE_DEFS.filter((p) => this.s.rel[p.id].stage !== 'stranger').map((p) => { const r = this.s.rel[p.id]; const k = STAGES.indexOf(r.stage); const w = this.where(p.id, at);
      return { id: p.id, stage: r.stage, name: k >= 2 ? p.name : null, knownAs: p.knownAs, role: k >= 2 ? p.role : null, history: k >= 3 ? p.history : null, goal: k >= 4 ? p.goal : null, how: r.how, met: r.met, since: r.since, seen: r.seen, talks: r.talks, hours: r.hours, liking: r.liking, close: r.close, now: k >= 4 ? w.doing : null, heard: k >= 2 ? (this.s.lives[p.id].memories.filter((x) => r.heard.includes(x.at)).map((x) => x.what)) : [] }; })
      .sort((a, b) => STAGES.indexOf(b.stage as Stage) - STAGES.indexOf(a.stage as Stage) || Number(b.hours) - Number(a.hours));
  }
}
