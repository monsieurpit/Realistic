/* Hearing and smell, and putting the senses together (roadmap §65.1; PatOS 4.6.0 beta 16; docs/FELIX-COGNITION.md §5).
   Until now he perceived the world by sight. This adds what reaches his ears and nose, from the world's actual state, and
   integrates them:

     sounds    the snowplow scraping at night after snow (and Biscuit howling at it), sirens near the hospital, the metro's
               brakes, the café's noise, rain on the window, the downstairs neighbour's TV
     smells    fries from Chez Gaby, coffee at the cafés, bread from the bakery in the morning, wet pavement after rain,
               a burned pan when he cooks badly
     integration  a sound and a sight of the same thing are one stronger percept, more so when each alone is weak
               (multisensory enhancement and inverse effectiveness: Stein & Stanford 2008)
     memory    smells bring back memories, often older and more emotional ones than other cues do (Herz 2004; Willander
               & Larsson 2006): a smell can make an associated memory come to mind
   The percepts go to the same workspace as everything else (noticed or missed by his attention). Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface SenseEvent { channel: 'hearing' | 'smell'; text: string; textFr: string; strength: number; valence: number; source: string; sight?: boolean }

/** what reaches his ears and nose right now, from where he is and what the world is doing */
export function senses(o: { place: string; hour: number; snowing: boolean; snowCm: number; rain: boolean; activity: string; outside: boolean; key: string; cookedBadly?: boolean; biscuitHome: boolean }): SenseEvent[] {
  const out: SenseEvent[] = []; const d = (k: string): number => dice('sense:' + k + ':' + o.key);
  if (o.snowCm >= 5 && (o.hour >= 22 || o.hour < 5) && d('plow') < 0.35) { out.push({ channel: 'hearing', text: 'The snowplow scraping down the street', textFr: 'La charrue qui gratte dans la rue', strength: o.place === 'home' ? 0.3 : 0.2, valence: -0.05, source: 'snowplow' }); if (o.biscuitHome && o.place === 'home') out.push({ channel: 'hearing', text: 'Biscuit howling at the snowplow, again', textFr: 'Biscuit qui hurle après la charrue, encore', strength: 0.35, valence: 0.1, source: 'biscuit' }); }
  if (o.rain && (o.place === 'home' || o.outside) && d('rain') < 0.4) out.push({ channel: 'hearing', text: 'Rain on the window', textFr: 'La pluie sur la fenêtre', strength: 0.15, valence: 0.05, source: 'rain' });
  if ((o.place === 'hospital' || o.outside) && d('siren') < 0.05) out.push({ channel: 'hearing', text: 'A siren going by', textFr: 'Une sirène qui passe', strength: 0.3, valence: -0.1, source: 'siren', sight: d('siren-see') < 0.5 });
  if (['cafe', 'cafe_bloc', 'tims'].includes(o.place)) { out.push({ channel: 'smell', text: 'Coffee and steamed milk', textFr: 'L\'odeur du café pis du lait chaud', strength: 0.18, valence: 0.15, source: 'coffee' }); if (d('chatter') < 0.5) out.push({ channel: 'hearing', text: 'The café\'s noise, cups, someone laughing', textFr: 'Le bruit du café, des tasses, quelqu\'un qui rit', strength: 0.12, valence: 0.05, source: 'chatter' }); }
  if (o.place === 'gaby' || (o.outside && d('fries') < 0.15)) out.push({ channel: 'smell', text: 'Fries from Chez Gaby', textFr: 'L\'odeur des frites de Chez Gaby', strength: 0.25, valence: 0.2, source: 'fries' });
  if (o.place === 'bakery' || (o.hour >= 6 && o.hour < 10 && o.outside && d('bread') < 0.1)) out.push({ channel: 'smell', text: 'Fresh bread from the bakery', textFr: 'Le pain chaud de la boulangerie', strength: 0.22, valence: 0.25, source: 'bread' });
  if (o.rain && o.outside) out.push({ channel: 'smell', text: 'Wet pavement', textFr: 'L\'asphalte mouillé', strength: 0.12, valence: 0, source: 'petrichor' });
  if (o.activity === 'cook' && o.cookedBadly) out.push({ channel: 'smell', text: 'Something burning in the pan', textFr: 'Quelque chose qui brûle dans la poêle', strength: 0.5, valence: -0.3, source: 'burnt' });
  if (o.place === 'home') { // (home's everyday sounds and smells)
    if (o.hour >= 19 && o.hour < 23 && d('tv') < 0.25) out.push({ channel: 'hearing', text: 'Madame Thibodeau\'s TV through the floor', textFr: 'La télé de Madame Thibodeau à travers le plancher', strength: 0.18, valence: 0, source: 'tv' });
    if (o.hour >= 19 && o.hour < 22 && d('hockey') < 0.2) out.push({ channel: 'hearing', text: 'His dad yelling at the Habs game in the living room', textFr: 'Son père qui crie après la game du Canadien dans le salon', strength: 0.3, valence: 0.1, source: 'hockey', sight: false });
    if (o.hour >= 16 && o.hour < 22 && d('chloe') < 0.2) out.push({ channel: 'hearing', text: 'Chloé\'s music through the wall', textFr: 'La musique de Chloé à travers le mur', strength: 0.2, valence: -0.05, source: 'chloe' });
    if (o.hour >= 17 && o.hour < 19 && d('supper') < 0.45) out.push({ channel: 'smell', text: 'Supper cooking (his mom\'s pâté chinois?)', textFr: 'Le souper qui cuit (le pâté chinois de sa mère?)', strength: 0.3, valence: 0.25, source: 'supper' });
    if (o.snowCm > 0 && d('radiator') < 0.15) out.push({ channel: 'hearing', text: 'The radiator clanking', textFr: 'Le calorifère qui cogne', strength: 0.15, valence: 0, source: 'radiator' });
  }
  if (o.activity === 'travel' && d('metro') < 0.3) out.push({ channel: 'hearing', text: 'The metro\'s brakes screeching into the station', textFr: 'Les freins du métro qui crient en arrivant à la station', strength: 0.2, valence: -0.05, source: 'metro', sight: true });
  return out;
}
/** sight and sound of the same thing are one stronger percept; weak ones gain the most (inverse effectiveness) */
export function integrate(strength: number, alsoSeen: boolean): number { if (!alsoSeen) return strength; return Math.round(Math.min(0.9, strength + (1 - strength) * 0.35 * (1 - strength)) * 1000) / 1000; }
