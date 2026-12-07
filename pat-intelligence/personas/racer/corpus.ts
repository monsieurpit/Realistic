/* Circuit (PatOS 4.6.0 beta 73): Léo's driving corpus. What a racing driver learns (in karting, in junior series, from
   coaches and onboard footage), in English and Québec French, and what's worth knowing about each circuit he races.
   It's used three ways:
     1. coach.ts drives by these principles (the numbers at the end: how close to the limit, where to brake, the line), and
        learningEngine.ts sends him to driving school with that coach before his first session;
     2. at each moment for his mind (index.ts), the lessons that fit what just happened (a crash in a hairpin, worn tyres, a
        wet track, a race start) are put in front of him as his own notes, so what he says and decides is grounded;
     3. the Circuit app shows what he knows about the circuit he's on.
   General racing knowledge, written for this simulator: nothing here is copied from a book. */

export type Topic = 'braking' | 'line' | 'corners' | 'throttle' | 'tyres' | 'wet' | 'limits' | 'racecraft' | 'strategy' | 'mind' | 'car';
export interface Lesson { id: string; topic: Topic; tags: string[]; en: string; fr: string }

export const LESSONS: Lesson[] = [
  // braking
  { id: 'brake-straight', topic: 'braking', tags: ['crash', 'braking', 'hairpin', 'chicane'], en: 'Do the hard braking in a straight line. Tyres can brake or turn at full strength, not both at once.', fr: 'Fais ton gros freinage en ligne droite. Un pneu peut freiner ou tourner à fond, pas les deux en même temps.' },
  { id: 'brake-peak', topic: 'braking', tags: ['braking', 'pace'], en: 'Hit the brakes hard right away, when downforce is highest at top speed, then ease off as the car slows and grip drops.', fr: 'Frappe les freins fort tout de suite, quand l’appui est au max à haute vitesse, pis relâche à mesure que l’auto ralentit pis que le grip baisse.' },
  { id: 'trail-brake', topic: 'braking', tags: ['braking', 'corners', 'pace'], en: 'Trail braking: let the brake pressure fade as you turn in. The grip you stop using to brake becomes grip to turn.', fr: 'Le trail braking : laisse la pression des freins diminuer en tournant. Le grip que t’arrêtes d’utiliser pour freiner devient du grip pour tourner.' },
  { id: 'lockup', topic: 'braking', tags: ['crash', 'braking', 'wet', 'tyres'], en: 'A lock-up means you asked for more braking than the tyre had. It flat-spots the tyre and the car goes straight on. Brake earlier, not harder.', fr: 'Un blocage, c’est que t’as demandé plus de freinage que le pneu en avait. Ça fait un plat sur le pneu pis l’auto tire tout droit. Freine plus tôt, pas plus fort.' },
  { id: 'brake-markers', topic: 'braking', tags: ['braking', 'consistency'], en: 'Pick a braking marker for every corner and move it a few metres at a time. Big jumps end in the wall.', fr: 'Choisis un repère de freinage pour chaque virage pis déplace-le de quelques mètres à la fois. Les gros sauts finissent dans le mur.' },
  // line
  { id: 'oio', topic: 'line', tags: ['line', 'corners', 'pace'], en: 'Outside, inside, outside: use the whole width of the track to make the corner as wide and fast as it can be.', fr: 'Extérieur, intérieur, extérieur : utilise toute la largeur de la piste pour rendre le virage le plus large pis le plus rapide possible.' },
  { id: 'late-apex', topic: 'line', tags: ['line', 'corners', 'hairpin', 'pace'], en: 'Late apex before a straight: turn in a bit later, hit the inside after the middle of the corner, and you can go to full throttle sooner. Exit speed counts all the way down the straight.', fr: 'Apex tardif avant une ligne droite : tourne un peu plus tard, touche l’intérieur après le milieu du virage, pis tu peux remettre les gaz plus tôt. La vitesse de sortie compte tout le long de la droite.' },
  { id: 'sacrifice', topic: 'line', tags: ['line', 'chicane', 'corners'], en: 'In a series of corners, give up a little speed in the first one to set up the one that leads onto the straight.', fr: 'Dans une série de virages, sacrifie un peu de vitesse dans le premier pour bien placer celui qui mène à la ligne droite.' },
  { id: 'eyes', topic: 'line', tags: ['line', 'mind'], en: 'Look where you want to go, not at the wall. The hands follow the eyes.', fr: 'Regarde où tu veux aller, pas le mur. Les mains suivent les yeux.' },
  // corners
  { id: 'hairpin', topic: 'corners', tags: ['hairpin', 'crash', 'braking'], en: 'Hairpins are won on the exit: brake deep but in a straight line, get the car turned, and only then open the throttle.', fr: 'Les épingles se gagnent à la sortie : freine tard mais en ligne droite, fais tourner l’auto, pis seulement là, remets les gaz.' },
  { id: 'fast-sweeper', topic: 'corners', tags: ['fast', 'crash', 'commitment'], en: 'Fast corners are about commitment and downforce: the faster you go, the more grip you have, but a mistake there is a big one.', fr: 'Les virages rapides, c’est de l’engagement pis de l’appui : plus tu vas vite, plus t’as de grip, mais une erreur là, c’est une grosse erreur.' },
  { id: 'chicane', topic: 'corners', tags: ['chicane', 'limits', 'kerbs'], en: 'Chicanes: straighten the line as much as the kerbs allow, but stay within the white lines or the lap is deleted.', fr: 'Les chicanes : redresse la ligne autant que les vibreurs le permettent, mais reste dans les lignes blanches ou le tour est effacé.' },
  // throttle
  { id: 'throttle-unwind', topic: 'throttle', tags: ['throttle', 'corners', 'slide'], en: 'Open the throttle as you unwind the steering. Full power with full lock is a spin.', fr: 'Remets les gaz à mesure que tu redresses le volant. Plein gaz avec le volant braqué, c’est un tête-à-queue.' },
  { id: 'smooth', topic: 'throttle', tags: ['smooth', 'tyres', 'consistency', 'wet'], en: 'Smooth is fast. Every jerk of the wheel scrubs speed and heats the tyres.', fr: 'Doux, c’est rapide. Chaque coup de volant brusque frotte de la vitesse pis chauffe les pneus.' },
  // tyres
  { id: 'tyre-window', topic: 'tyres', tags: ['tyres', 'cold', 'start'], en: 'Tyres have a temperature window. Cold, they have no grip: the first lap out of the pits is the most dangerous.', fr: 'Les pneus ont une fenêtre de température. Froids, ils ont pas de grip : le premier tour en sortant des puits est le plus dangereux.' },
  { id: 'tyre-cliff', topic: 'tyres', tags: ['tyres', 'wear', 'strategy'], en: 'Worn tyres lose grip slowly, then all at once (the cliff). Pit before the cliff, not after.', fr: 'Les pneus usés perdent du grip tranquillement, pis d’un coup (la falaise). Rentre aux puits avant la falaise, pas après.' },
  { id: 'compounds', topic: 'tyres', tags: ['tyres', 'strategy'], en: 'Soft is the fastest and wears the quickest, hard is the slowest and lasts. Medium is in between, and often the race tyre.', fr: 'Le tendre est le plus vite pis s’use le plus vite, le dur est le plus lent pis dure longtemps. Le medium est entre les deux, pis c’est souvent le pneu de course.' },
  { id: 'slide-heat', topic: 'tyres', tags: ['tyres', 'slide', 'smooth'], en: 'Sliding overheats the tyres and wears them. A car that slides less is faster ten laps later.', fr: 'Glisser surchauffe pis use les pneus. Une auto qui glisse moins est plus vite dix tours plus tard.' },
  // wet
  { id: 'wet-grip', topic: 'wet', tags: ['wet', 'braking'], en: 'In the wet, grip can drop by a third or more: brake much earlier and much more gently.', fr: 'Sous la pluie, le grip peut baisser d’un tiers ou plus : freine beaucoup plus tôt pis beaucoup plus doucement.' },
  { id: 'wet-line', topic: 'wet', tags: ['wet', 'line'], en: 'In the wet, the dry racing line is rubbered in and slippery: look for grip just off it.', fr: 'Sous la pluie, la trajectoire sèche est pleine de gomme pis glissante : cherche le grip juste à côté.' },
  { id: 'crossover', topic: 'wet', tags: ['wet', 'tyres', 'strategy'], en: 'Slicks to intermediates when the track is too wet for slicks, intermediates to full wets when there is standing water. Getting the timing right wins races.', fr: 'Des slicks aux intermédiaires quand la piste est trop mouillée pour les slicks, des intermédiaires aux pluie quand l’eau reste sur la piste. Le bon timing gagne des courses.' },
  { id: 'aquaplane', topic: 'wet', tags: ['wet', 'crash', 'fast'], en: 'Aquaplaning: at high speed the tyre rides on the water and the car stops responding. Lift, keep the wheel straight, wait.', fr: 'L’aquaplanage : à haute vitesse le pneu flotte sur l’eau pis l’auto répond plus. Lève le pied, garde le volant droit, attends.' },
  // limits
  { id: 'track-limits', topic: 'limits', tags: ['limits', 'kerbs'], en: 'All four wheels over the white line and the lap doesn’t count. Fast and invalid is slower than clean.', fr: 'Les quatre roues passé la ligne blanche pis le tour compte pas. Vite pis invalide, c’est plus lent que propre.' },
  { id: 'runoff', topic: 'limits', tags: ['limits', 'crash', 'runoff'], en: 'Gravel and grass have almost no grip. Off the track, slow down in a straight line before you try to come back.', fr: 'Le gravier pis le gazon ont presque pas de grip. Hors piste, ralentis en ligne droite avant d’essayer de revenir.' },
  { id: 'walls', topic: 'limits', tags: ['crash', 'walls', 'monaco', 'street'], en: 'On street circuits the wall is the track limit. Brushing it costs time and damages the car; hitting it ends your day.', fr: 'Sur les circuits urbains, le mur, c’est la limite de la piste. Le frôler coûte du temps pis brise l’auto; le frapper, ta journée est finie.' },
  // racecraft
  { id: 'slipstream', topic: 'racecraft', tags: ['racecraft', 'overtake', 'drs'], en: 'Behind another car on a straight, its slipstream cuts your drag. Pull out late to pass.', fr: 'Derrière une autre auto dans une ligne droite, son aspiration coupe ta traînée. Déboîte tard pour dépasser.' },
  { id: 'drs', topic: 'racecraft', tags: ['racecraft', 'overtake', 'drs'], en: 'DRS opens the rear wing on the straights for less drag: in a race, only within a second of the car ahead.', fr: 'Le DRS ouvre l’aileron arrière dans les lignes droites pour moins de traînée : en course, seulement à moins d’une seconde de l’auto devant.' },
  { id: 'overtake', topic: 'racecraft', tags: ['racecraft', 'overtake'], en: 'Pass on the inside into a braking zone, or get a better exit from the corner before the straight. Leave room: a collision ends both races.', fr: 'Dépasse à l’intérieur au freinage, ou sors mieux du virage avant la ligne droite. Laisse de la place : un accrochage finit les deux courses.' },
  { id: 'defend', topic: 'racecraft', tags: ['racecraft', 'defend'], en: 'Defending: one move only, before the braking zone. Covering the inside makes the other driver take the long way.', fr: 'Défendre : un seul mouvement, avant le freinage. Couvrir l’intérieur force l’autre à faire le grand tour.' },
  { id: 'start', topic: 'racecraft', tags: ['start', 'racecraft', 'race'], en: 'At the start, cold tyres and a crowded first corner: gaining one place is good, losing the race there is easy.', fr: 'Au départ, pneus froids pis premier virage plein de monde : gagner une place c’est bien, perdre la course là, c’est facile.' },
  // strategy
  { id: 'undercut', topic: 'strategy', tags: ['strategy', 'pit'], en: 'The undercut: pit first, and fresh tyres make up the time over the car that stays out on old ones.', fr: 'L’undercut : rentre aux puits en premier, pis les pneus neufs reprennent le temps sur l’auto qui reste dehors sur des vieux.' },
  { id: 'pit-loss', topic: 'strategy', tags: ['strategy', 'pit'], en: 'A pit stop costs about twenty seconds. It has to buy more than that in tyre grip.', fr: 'Un arrêt aux puits coûte à peu près vingt secondes. Il faut qu’il rapporte plus que ça en grip.' },
  { id: 'fuel', topic: 'strategy', tags: ['fuel', 'strategy'], en: 'Fuel is weight: the car gets faster as the tank empties, a few tenths a lap over a race.', fr: 'L’essence, c’est du poids : l’auto devient plus vite à mesure que le réservoir se vide, quelques dixièmes au tour sur une course.' },
  // mind
  { id: 'reset', topic: 'mind', tags: ['mind', 'crash', 'stuck'], en: 'After a crash, reset: understand what happened, change one thing, go again. Not ten things.', fr: 'Après un accident, recommence à zéro : comprends ce qui s’est passé, change une affaire, repars. Pas dix affaires.' },
  { id: 'consistency', topic: 'mind', tags: ['mind', 'consistency', 'stuck'], en: 'Speed comes from consistency first. Ten clean laps teach more than one heroic one.', fr: 'La vitesse vient d’abord de la constance. Dix tours propres en apprennent plus qu’un tour héroïque.' },
  { id: 'plateau', topic: 'mind', tags: ['mind', 'stuck', 'pace'], en: 'Stuck at the same time for a while: the last tenths are in the corners you think you already know.', fr: 'Bloqué au même temps depuis un bout : les derniers dixièmes sont dans les virages que tu penses déjà connaître.' },
  // car
  { id: 'downforce', topic: 'car', tags: ['car', 'fast', 'downforce'], en: 'Downforce grows with the square of speed: a fast corner can have more grip than a slow one.', fr: 'L’appui grandit avec le carré de la vitesse : un virage rapide peut avoir plus de grip qu’un lent.' },
  { id: 'damage', topic: 'car', tags: ['car', 'damage', 'walls'], en: 'A damaged front wing costs downforce: the car understeers and is slower everywhere until it’s fixed.', fr: 'Un aileron avant brisé coûte de l’appui : l’auto sous-vire pis est plus lente partout jusqu’à ce qu’on le répare.' }
];

/* ---------- the circuits ---------- */
export interface CircuitNotes { corners: string[]; en: string; fr: string }
export const CIRCUITS: Record<string, CircuitNotes> = {
  montreal: { corners: ['Senna S', 'L’Épingle (the hairpin)', 'Droit du Casino', 'the final chicane and the Wall of Champions'],
    en: 'On Île Notre-Dame, between the river and the Olympic basin. Stop-and-go: long straights, heavy braking into slow chicanes, walls close everywhere. The last chicane, right next to the Wall of Champions, punishes anyone who carries a bit too much.',
    fr: 'Sur l’île Notre-Dame, entre le fleuve pis le bassin olympique. Ça arrête pis ça repart : longues lignes droites, gros freinages pour des chicanes lentes, des murs proches partout. La dernière chicane, collée sur le Mur des Champions, punit ceux qui arrivent un peu trop vite.' },
  monza: { corners: ['Rettifilo chicane', 'Curva Grande', 'Lesmo 1 and 2', 'Ascari', 'Parabolica'],
    en: 'The Temple of Speed: the fastest lap of the year, flat out most of the way, low downforce. Everything is about braking late for the chicanes and the exit of Parabolica onto the main straight.',
    fr: 'Le Temple de la vitesse : le tour le plus rapide de l’année, à fond presque tout le long, peu d’appui. Tout est dans le freinage tardif pour les chicanes pis la sortie de la Parabolica vers la grande ligne droite.' },
  spielberg: { corners: ['Turn 1', 'Remus (turn 3)', 'Rindt', 'the last two right-handers'],
    en: 'Short and up and down in the Styrian hills: three big braking zones uphill, then fast corners down the valley. A short lap means traffic and small gaps.',
    fr: 'Court pis ça monte pis ça descend dans les collines de Styrie : trois gros freinages en montée, pis des virages rapides en descendant. Un tour court, ça veut dire du trafic pis des petits écarts.' },
  silverstone: { corners: ['Abbey', 'Copse', 'Maggotts, Becketts and Chapel', 'Stowe', 'Club'],
    en: 'Built on an old airfield, fast and flowing. Maggotts-Becketts-Chapel is a high-speed left-right sequence where rhythm and commitment are everything. The weather changes fast.',
    fr: 'Bâti sur un ancien aéroport, rapide pis fluide. Maggotts-Becketts-Chapel, c’est une série gauche-droite à haute vitesse où le rythme pis l’engagement sont tout. La météo change vite.' },
  interlagos: { corners: ['Senna S', 'Curva do Sol', 'Descida do Lago', 'Junção'],
    en: 'Anticlockwise, in a bowl in São Paulo. The Senna S right after the start drops downhill; Junção leads onto a long uphill run to the line, so its exit matters most. Storms arrive in minutes.',
    fr: 'Dans le sens antihoraire, dans un bol à São Paulo. Le S de Senna juste après le départ descend; la Junção mène à une longue montée jusqu’à la ligne, donc sa sortie compte le plus. Les orages arrivent en quelques minutes.' },
  spa: { corners: ['La Source', 'Eau Rouge and Raidillon', 'the Kemmel straight', 'Les Combes', 'Pouhon', 'Blanchimont', 'the Bus Stop chicane'],
    en: 'The longest lap and the drivers’ favourite, in the Ardennes forest. Eau Rouge-Raidillon is taken nearly flat out uphill. It can rain on one part of the circuit and be dry on another.',
    fr: 'Le plus long tour pis le préféré des pilotes, dans la forêt des Ardennes. Eau Rouge-Raidillon se prend presque à fond en montée. Il peut pleuvoir sur un bout du circuit pis être sec sur un autre.' },
  suzuka: { corners: ['the Esses', 'Degner', 'the hairpin', 'Spoon', '130R', 'the Casio Triangle chicane'],
    en: 'A figure of eight: the track crosses over itself on a bridge. The Esses in sector one reward a perfect rhythm, and 130R is one of the fastest corners anywhere.',
    fr: 'En forme de huit : la piste passe par-dessus elle-même sur un pont. Les S du premier secteur récompensent un rythme parfait, pis le 130R est un des virages les plus rapides au monde.' },
  monaco: { corners: ['Sainte Dévote', 'Massenet and Casino', 'Mirabeau', 'the Grand Hotel hairpin', 'Portier', 'the tunnel', 'the Nouvelle chicane', 'Tabac', 'Piscine', 'Rascasse'],
    en: 'Streets barely wider than the cars, walls everywhere and no run-off. The slowest hairpin of the year and a tunnel at full speed. Almost impossible to pass: qualifying is everything, and one touch of the wall ends the race.',
    fr: 'Des rues à peine plus larges que les autos, des murs partout pis aucun dégagement. L’épingle la plus lente de l’année pis un tunnel à pleine vitesse. Presque impossible de dépasser : la qualif, c’est tout, pis une touche au mur finit la course.' }
};

/* ---------- what the coach drives by (coach.ts) ---------- */
export const PRINCIPLES = {
  /** how much of the tyre's grip the coach uses in corners (driving school: well inside the limit) */
  schoolMargin: 0.8,
  /** how much of the braking the coach plans for: a buffer for the unexpected */
  brakeMargin: 0.85,
  /** how far the line moves toward the inside at the apex, as a share of the room there is */
  apexUse: 0.75,
  /** how far before the corner the line sets up on the outside, in metres */
  setup: 60,
  /** a late apex: the inside is touched this far after the tightest point, in metres */
  apexLate: 10
};

/* ---------- finding the lessons that fit a moment ---------- */
export interface Situation { reason: string; wet?: number; worn?: boolean; crashCorner?: { dir: string; radius: number } | null; offs?: number; damaged?: boolean; track?: string; race?: boolean; stuck?: boolean }
export function lessonsFor(s: Situation, lang: 'en' | 'fr', max = 3): string[] {
  const want = new Map<string, number>(); const add = (t: string, w = 1): void => { want.set(t, (want.get(t) || 0) + w); };
  if (s.reason === 'stuck') { add('stuck', 3); add('pace'); }
  if (s.reason === 'best' || s.reason === 'debrief') add('pace', 2);
  if (s.reason === 'first-lap') { add('consistency', 2); add('line'); }
  if (s.reason === 'track' || s.reason === 'start' || s.reason === 'hello') { add('line'); add('cold'); add('consistency'); }
  if (s.reason === 'prerace' || s.race) { add('start', 3); add('strategy', 2); add('racecraft'); }
  if (s.reason === 'postrace') { add('racecraft', 2); add('strategy'); add('mind'); }
  if ((s.wet || 0) > 0.25) { add('wet', 4); }
  if (s.worn) add('wear', 3);
  if (s.damaged) add('damage', 3);
  if ((s.offs || 0) > 0) add('limits', 2);
  if (s.crashCorner) { add('crash', 2); add(s.crashCorner.radius < 30 ? 'hairpin' : s.crashCorner.radius < 90 ? 'braking' : 'fast', 3); }
  if (s.track === 'monaco') add('walls', 2);
  const scored = LESSONS.map((l) => ({ l, s: l.tags.reduce((a, t) => a + (want.get(t) || 0), 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.l.id.localeCompare(b.l.id));
  return scored.slice(0, max).map((x) => x.l[lang]);
}
export function circuitNotes(id: string, lang: 'en' | 'fr'): { text: string; corners: string[] } | null { const c = CIRCUITS[id]; return c ? { text: c[lang], corners: c.corners } : null; }
