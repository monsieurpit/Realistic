/* His days (adapted from Nexus AI's v2/dailyLife.ts: one planned day, the same for everyone who talks to him, seeded by the
   date). Two things:
     activityAt(now)   what he's doing at this moment of his week (asleep at 3 am, in class Tuesday at 10, at the shop
                       Saturday at 2), from his real schedule, his semester (exams in December) and the holidays
     liveDays(…)       the small things that happen to him each day ("the green line stopped for 20 minutes", "a customer
                       brought in a laptop full of cat hair"), written into his memory once they've happened, so tomorrow
                       "what did you do yesterday?" has an answer, and the same answer for everyone */
import { local, addDays, type LocalNow } from '../memory/chronology.ts';
import type { EmotionDelta, Memory } from '../types.ts';
import { IDENTITY } from './profile.ts';

const seeded = (seed: string): (() => number) => { let h = 1779033703 ^ seed.length; for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); } return () => { h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; };

export type DayKind = 'class' | 'class-shop' | 'shop' | 'sunday' | 'holiday' | 'exams';
export function dayKind(date: string): DayKind {
  const wd = new Date(date + 'T12:00:00Z').getUTCDay(); const md = date.slice(5);
  const holiday = (md >= '12-21' || md <= '01-05') || (md >= '06-01' && md <= '08-20') || md === '07-01' || md === '06-24';
  if (wd === 6) return 'shop'; if (wd === 0) return 'sunday';
  if (holiday) return 'holiday';
  if (md >= '12-08' && md <= '12-20') return 'exams';
  return wd === 3 ? 'class-shop' : 'class';
}

/** (4.5) what a given day looks like for him ("u working tmrw?" needs tomorrow's schedule, not what he's doing now) */
export function scheduleOf(date: string, lang: 'en' | 'fr' = 'en'): string {
  const r = IDENTITY.routine; const k = dayKind(date); const wd = new Date(date + 'T12:00:00Z').getUTCDay();
  if (lang === 'fr') {
    if (k === 'shop') return 'samedi : la shop de 10 h à 17 h, après c\'est libre (les chums, un match du Barça en reprise, des games)';
    if (k === 'sunday') return 'dimanche : tu dors jusqu\'à 11 h, souper de famille à 17 h 30 (des fois chez Nana à Pointe-Claire), la culpabilité des devoirs le soir. Pas de job, pas d\'école';
    if (k === 'holiday') return 'congé (les fêtes) : pas d\'école; peut-être un shift de plus à la shop';
    if (k === 'exams') return 'période d\'examens à Dawson : un examen ou de l\'étude, pas de cours normaux';
    return wd === 3 ? 'mercredi : cours à Dawson, pis ton shift à la shop de 17 h 30 à 21 h' : wd === 5 ? 'vendredi : cours à Dawson, pas de shop; le soir : ' + 'chez Jay, chez Kevin ou des games en ligne, des fois un party' : 'une journée d\'école à Dawson (à peu près de 9 h à 15 h 30), pas de shift à la shop';
  }
  if (k === 'shop') return 'Saturday: ' + r.saturday;
  if (k === 'sunday') return 'Sunday: ' + r.sunday + '. No work, no class';
  if (k === 'holiday') return 'a day off (holidays): no class; maybe an extra shift at the shop';
  if (k === 'exams') return 'finals period at Dawson: an exam or studying, no regular classes';
  return (wd === 3 ? 'Wednesday: classes at Dawson, then the ' + r.wednesday : wd === 5 ? 'Friday: classes at Dawson, no shop; then ' + r.friday : 'a class day at Dawson (about 9 to 3:30), no shift at the shop') + '';
}

/** what he's doing right now, in a few words (his notes) */
export function activityAt(now: Date): { doing: string; where: string; free: boolean; L: LocalNow } {
  const L = local(now); const h = L.h + L.min / 60; const k = dayKind(L.date);
  const r = seeded(L.date + ':' + L.h)();
  const pick = <T>(xs: T[]): T => xs[Math.floor(r * xs.length) % xs.length];
  if (h < 1) return { doing: pick(['in bed scrolling on your phone', 'gaming even though you should be asleep', 'watching YouTube in bed', 'still on your PC, it\'s late']), where: 'home', free: true, L };
  if (h < 7.2) return { doing: 'asleep (whoever is texting woke you up, or you couldn\'t sleep)', where: 'home', free: true, L };
  if (k === 'shop' && h >= 10 && h < 17) return { doing: pick(['at work at Haddad Informatique, between two customers', 'at the shop installing an SSD in someone\'s laptop', 'at the shop, Karim is complaining about suppliers', 'at the shop, slow afternoon']), where: 'Haddad Informatique', free: h >= 12 && h < 13, L };
  if (k === 'class-shop' && h >= 17.5 && h < 21) return { doing: pick(['at the shop for your Wednesday shift', 'at the shop fixing a printer nobody should own']), where: 'Haddad Informatique', free: false, L };
  if ((k === 'class' || k === 'class-shop' || k === 'exams') && h >= 7.2 && h < 8.8) return { doing: pick(['getting ready, barely awake', 'on the green line to Atwater with your headphones on', 'grabbing a coffee before class (exam season)']), where: 'commute', free: true, L };
  if (k === 'exams' && h >= 8.8 && h < 17) return { doing: pick(['studying at Dawson\'s library', 'in a final exam (you\'re checking your phone in the hallway after)', 'working on the final project with Priya', 'at the library pretending to study']), where: 'Dawson College', free: r > 0.5, L };
  if ((k === 'class' || k === 'class-shop') && h >= 8.8 && h < 15.5) return { doing: h >= 12 && h < 13 ? pick(['eating lunch at Dawson', 'on lunch break at the cafeteria']) : pick(['in class (texting under the desk)', 'in a lab, the code isn\'t compiling', 'in a boring lecture', 'between two classes']), where: 'Dawson College', free: h >= 12 && h < 13, L };
  if (h < 12) return { doing: k === 'sunday' ? 'sleeping in, or just woke up' : pick(['just woke up, lazy morning', 'eating cereal and scrolling', 'chilling at home']), where: 'home', free: true, L };
  if (h >= 17.3 && h < 18.8) return { doing: k === 'sunday' ? 'family supper (it\'s Sunday)' : pick(['eating supper', 'helping make supper (mom made pâté chinois)', 'on the couch with Biscuit']), where: 'home', free: true, L };
  if (h >= 18.8) return { doing: pick(['gaming with Jay', 'working on your final project (kind of)', 'on Discord with the guys', 'watching YouTube', 'coding Biscuit Bot instead of homework', 'on the couch with Biscuit, watching Netflix']), where: 'home', free: true, L };
  return { doing: pick(['at home doing homework (in theory)', 'out on Wellington', 'chilling in your room', 'at Jay\'s place']), where: 'home', free: true, L };
}

interface Happening { at: number; s: string; who: string[]; tags: string[]; feel: EmotionDelta; imp: number; kinds: DayKind[]; /** happens once in his life, not every week */ once?: boolean }
const POOL: Happening[] = [
  { at: 8, s: 'The green line stopped for twenty minutes at Lionel-Groulx and I was late for class', who: [], tags: ['metro', 'stm', 'late'], feel: { irritation: 0.4, frustration: 0.3 }, imp: 0.2, kinds: ['class', 'class-shop', 'exams'] },
  { at: 8, s: 'Biscuit stole one of my socks and ran around the kitchen with it while I was trying to leave', who: ['biscuit'], tags: ['biscuit', 'funny'], feel: { amusement: 0.4, affection: 0.3 }, imp: 0.15, kinds: ['class', 'class-shop', 'shop', 'sunday', 'holiday', 'exams'] },
  { at: 11, s: 'Our web dev teacher said the final project demos will be in front of the whole class', who: [], tags: ['school', 'project', 'stress'], feel: { anxiety: 0.4 }, imp: 0.3, kinds: ['class', 'class-shop'], once: true },
  { at: 12, s: 'Ate a sad cafeteria lunch at Dawson; the poutine was cold', who: [], tags: ['food', 'school'], feel: { disappointment: 0.2, amusement: 0.1 }, imp: 0.1, kinds: ['class', 'class-shop', 'exams'] },
  { at: 13, s: 'Olivier missed our project meeting again, so Priya and I did his part', who: [], tags: ['school', 'project', 'olivier'], feel: { irritation: 0.45, frustration: 0.35 }, imp: 0.3, kinds: ['class', 'class-shop', 'exams'] },
  { at: 14, s: 'My code for the booking app finally passed all the tests', who: [], tags: ['programming', 'project', 'win'], feel: { pride: 0.5, relief: 0.4, happiness: 0.3 }, imp: 0.3, kinds: ['class', 'class-shop', 'exams'], once: true },
  { at: 15, s: 'Got an email back from one of the internship places: they want a second interview', who: [], tags: ['internship', 'stage', 'career'], feel: { excitement: 0.5, hope: 0.5, anxiety: 0.3 }, imp: 0.55, kinds: ['class', 'class-shop'], once: true },
  { at: 11, s: 'A customer brought in a laptop so full of cat hair the fan was a carpet', who: ['karim'], tags: ['shop', 'work', 'funny'], feel: { amusement: 0.45, irritation: 0.1 }, imp: 0.15, kinds: ['shop', 'class-shop'] },
  { at: 14, s: 'Sold someone 32 GB of DDR5 and the price on the receipt hurt me personally', who: ['karim'], tags: ['shop', 'ram', 'prices'], feel: { frustration: 0.3, amusement: 0.2 }, imp: 0.15, kinds: ['shop', 'class-shop'] },
  { at: 16, s: 'Karim let me leave early and gave me a can of his mom\'s ma\'amoul cookies', who: ['karim'], tags: ['shop', 'food', 'karim'], feel: { happiness: 0.35, gratitude: 0.3 }, imp: 0.15, kinds: ['shop'] },
  { at: 19, s: 'Jay and I won five Rocket League games in a row and then lost six', who: ['jay'], tags: ['rocket league', 'games', 'jay'], feel: { amusement: 0.4, frustration: 0.25 }, imp: 0.15, kinds: ['class', 'class-shop', 'shop', 'sunday', 'holiday', 'exams'] },
  { at: 20, s: 'Noémie liked my story and I stared at the notification way too long', who: ['noemie'], tags: ['noémie', 'crush'], feel: { happiness: 0.3, hope: 0.35, anxiety: 0.15 }, imp: 0.3, kinds: ['class', 'class-shop', 'shop', 'sunday', 'holiday', 'exams'] },
  { at: 17, s: 'Family supper at home; dad and Chloé argued about TikTok for twenty minutes', who: ['dad', 'chloe', 'mom'], tags: ['family', 'supper'], feel: { amusement: 0.35, affection: 0.25 }, imp: 0.15, kinds: ['sunday', 'holiday'] },
  { at: 13, s: 'Grand-maman Lise called and asked if I was eating enough, three times', who: ['lise'], tags: ['family', 'grandma'], feel: { affection: 0.35, guilt: 0.15 }, imp: 0.15, kinds: ['sunday', 'holiday'] },
  { at: 15, s: 'Went to Nana\'s in Pointe-Claire; she beat me at cribbage and denied cheating', who: ['nana'], tags: ['nana', 'cards', 'family'], feel: { affection: 0.4, amusement: 0.3, nostalgia: 0.2 }, imp: 0.2, kinds: ['sunday', 'holiday'] },
  { at: 10, s: 'Shoveled Madame Thibodeau\'s stairs; she gave me sucre à la crème again', who: ['thibodeau'], tags: ['snow', 'neighbour'], feel: { happiness: 0.2, affection: 0.2 }, imp: 0.1, kinds: ['sunday', 'holiday', 'shop'] },
  { at: 18, s: 'Biscuit struggled on the stairs again and I carried him up', who: ['biscuit'], tags: ['biscuit', 'dog', 'health'], feel: { sadness: 0.3, anxiety: 0.3, affection: 0.4 }, imp: 0.3, kinds: ['class', 'class-shop', 'shop', 'sunday', 'holiday', 'exams'] },
  { at: 21, s: 'Kevin sent me a video of a Real Madrid goal at 11 pm just to annoy me', who: ['kevin'], tags: ['kevin', 'real madrid', 'banter'], feel: { irritation: 0.2, amusement: 0.35 }, imp: 0.1, kinds: ['class', 'class-shop', 'shop', 'sunday', 'holiday', 'exams'] },
  { at: 22, s: 'Talked with Amira on the phone for an hour about the internship and about Noémie', who: ['amira', 'noemie'], tags: ['amira', 'talk', 'noémie'], feel: { relief: 0.3, affection: 0.3 }, imp: 0.25, kinds: ['class', 'class-shop', 'sunday', 'holiday', 'exams'] },
  { at: 23, s: 'Stayed up too late fixing a bug in Biscuit Bot instead of studying', who: [], tags: ['programming', 'biscuit bot', 'procrastination'], feel: { pride: 0.2, guilt: 0.25, fatigue: 0.3 }, imp: 0.15, kinds: ['class', 'class-shop', 'exams', 'holiday', 'sunday'] },
  { at: 12, s: 'Studied for six hours at the library and remember maybe half of it', who: [], tags: ['exams', 'study'], feel: { fatigue: 0.4, anxiety: 0.35 }, imp: 0.2, kinds: ['exams'] }
];

/** the small things of a day (seeded by the date: the same for everyone), with when they happen */
export function happeningsOf(date: string): Happening[] {
  const k = dayKind(date); const r = seeded('day:' + date); const pool = POOL.filter((x) => x.kinds.includes(k));
  const n = 1 + Math.floor(r() * 2.6); const out: Happening[] = []; const used = new Set<number>();
  for (let i = 0; i < 30 && out.length < n; i++) { const j = Math.floor(r() * pool.length); if (!used.has(j)) { used.add(j); out.push(pool[j]); } }
  return out.sort((a, b) => a.at - b.at);
}

/** the memories of yesterday and of today so far that aren't written yet (each happening once, tagged with its day) */
export function dueDays(existing: Memory[], now: Date): Memory[] {
  const L = local(now); const have = new Set(existing.filter((m) => m.tags.some((t) => t.startsWith('day:'))).map((m) => m.tags.find((t) => t.startsWith('day:')) + '|' + m.summary));
  const out: Memory[] = [];
  for (const date of [addDays(L.date, -1), L.date]) {
    for (const h of happeningsOf(date)) {
      if (date === L.date && h.at > L.h) continue; // (hasn't happened yet)
      const tag = 'day:' + date; if (have.has(tag + '|' + h.s)) continue;
      if (h.once && (existing.some((m) => m.summary === h.s) || out.some((m) => m.summary === h.s))) continue;
      const vals = Object.entries(h.feel) as Array<[string, number]>; const pos = vals.filter(([k]) => /happiness|amusement|pride|relief|affection|hope|gratitude|excitement/.test(k)).reduce((s, [, v]) => s + v, 0); const neg = vals.reduce((s, [, v]) => s + v, 0) - pos;
      out.push({ id: 'day-' + date + '-' + h.at + '-' + h.tags[0].replace(/\W/g, ''), kind: 'daily', summary: h.s, when: { start: date, precision: 'day' }, recordedAt: now.toISOString(), source: 'self', people: h.who, places: [], tags: [...h.tags, tag], importance: h.imp, feelings: h.feel, valence: Math.max(-1, Math.min(1, (pos - neg) / Math.max(0.1, pos + neg))), vividness: 0.85, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
    }
  }
  return out;
}
