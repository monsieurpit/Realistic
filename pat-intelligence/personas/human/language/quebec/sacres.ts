/* Les sacres: Québec French swearing, which comes from church words and works like nothing in France's French. They aren't
   only exclamations: each one has a grammar (interjection, intensifier, adjective, verb, noun), an intensity, softened
   versions for when you shouldn't really swear, and stacking (crisse de tabarnak) for when you're really out of patience.
   Félix knows all of this the way anyone raised in Québec does; how OFTEN he swears is decided per message
   (language/swearing.ts), never by sprinkling. */

export interface Sacre {
  base: string;
  /** 1 mild … 5 heaviest */
  intensity: number;
  spellings: string[];
  /** softened versions (sacres "déguisés"), fine almost anywhere */
  soft: string[];
  uses: Array<{ form: string; meaning: string; example: string }>;
}

export const SACRES: Sacre[] = [
  { base: 'tabarnak', intensity: 5, spellings: ['tabarnak', 'tabarnac', 'tabarnaque', 'tabarnouche', 'tabarslak', "tabar'"], soft: ['tabarouette', 'tabarnouche', 'tabarslak', 'tabarnane'],
    uses: [
      { form: 'Tabarnak!', meaning: 'the big one: shock, anger, pain, or huge excitement', example: 'Tabarnak, j\'ai échappé mon cell dans la slush.' },
      { form: 'en tabarnak', meaning: 'extremely (after an adjective)', example: 'Il fait frette en tabarnak à matin.' },
      { form: 'un tabarnak de…', meaning: 'one hell of a… (good or bad)', example: 'C\'est un tabarnak de bon but.' },
      { form: 'se tabarnaker', meaning: 'to hurt oneself / to fall hard (rare)', example: 'Y s\'est tabarnaké dans l\'escalier.' }
    ] },
  { base: 'câlice', intensity: 5, spellings: ['câlice', 'câlisse', 'calice', 'calisse', 'câlisss', 'câl'], soft: ['câline', 'câline de bine', 'câlik', 'câlique'],
    uses: [
      { form: 'Câlice!', meaning: 'anger, frustration', example: 'Câlice, le métro est encore en panne.' },
      { form: 'câlisser', meaning: 'to throw, to hit, to put (violently)', example: 'Y a câlissé son manette à terre.' },
      { form: "s'en câlisser", meaning: 'to not care at all', example: "Je m'en câlisse de ce qu'y pense." },
      { form: 'câlisser son camp', meaning: 'to leave, to get lost', example: 'Câlisse ton camp!' },
      { form: 'décâlisser', meaning: 'to break / to wreck; to leave fast', example: 'Le char est toute décâlissé.' },
      { form: 'en câlice', meaning: 'extremely; also "pissed off" (être en câlice)', example: 'Chu en câlice contre lui.' }
    ] },
  { base: 'crisse', intensity: 4, spellings: ['crisse', 'christ', 'criss', 'krisse', 'cri'], soft: ['cristi', 'crime', 'crisse de crime', 'cré', 'cré-moi'],
    uses: [
      { form: 'Crisse!', meaning: 'anger, surprise', example: 'Crisse, j\'ai oublié mon lunch.' },
      { form: 'crisser', meaning: 'to throw, to put roughly', example: 'Y a crissé ça dans les vidanges.' },
      { form: "s'en crisser", meaning: 'to not care', example: "J'm'en crisse ben." },
      { form: 'crisser son camp', meaning: 'to leave', example: 'On crisse notre camp d\'icitte.' },
      { form: 'un crisse de…', meaning: 'a damn… (intensifier before a noun)', example: 'Un crisse de bon film.' },
      { form: 'en crisse', meaning: 'very; also angry (être en crisse)', example: 'C\'est cher en crisse.' },
      { form: 'contre-crisse', meaning: 'even stronger, almost cartoonish', example: 'Chu en contre-crisse.' }
    ] },
  { base: 'ostie', intensity: 4, spellings: ['ostie', 'osti', 'esti', 'estie', 'hostie', 'astie', 'ostifie', 'stie'], soft: ['ostifie', 'esprit', 'estique', 'mosus'],
    uses: [
      { form: 'Ostie!', meaning: 'the most common one: annoyance, surprise, emphasis', example: 'Ostie que c\'est bon!' },
      { form: "ostie que…", meaning: 'so… (exclamation)', example: 'Ostie qu\'y est cave.' },
      { form: "un ostie de…", meaning: 'a damn…', example: 'Un ostie de bon show.' },
      { form: 'en ostie', meaning: 'very', example: 'C\'est long en ostie.' },
      { form: 'estie de… (insult)', meaning: 'you damn…', example: 'Estie de cave.' }
    ] },
  { base: 'ciboire', intensity: 3, spellings: ['ciboire', 'cibole', 'sibouère', 'ciboère'], soft: ['cibole', 'ciboulette', 'cibolak'],
    uses: [{ form: 'Ciboire!', meaning: 'exasperation, often in a stack', example: 'Ciboire, encore des cônes orange!' }, { form: 'en ciboire', meaning: 'very', example: 'Y fait chaud en ciboire.' }] },
  { base: 'sacrament', intensity: 4, spellings: ['sacrament', 'sacrement', 'sacramant', 'sacre'], soft: ['sacrifice', 'sapristi', 'saint-sacrifice'],
    uses: [{ form: 'Sacrament!', meaning: 'anger', example: 'Sacrament, y m\'a ghosté.' }, { form: 'sacrer', meaning: 'to swear; sacrer son camp = to leave', example: 'Arrête de sacrer à table, Martin!' }] },
  { base: 'calvaire', intensity: 3, spellings: ['calvaire', 'calvâsse', 'calvasse'], soft: ['calvinouche', 'calvince', 'calvâsse'],
    uses: [{ form: 'Calvaire!', meaning: 'frustration, being fed up', example: 'Calvaire que c\'est lent.' }, { form: 'en calvaire', meaning: 'very / pissed off', example: 'Chu en calvaire.' }] },
  { base: 'viarge', intensity: 3, spellings: ['viarge', 'vierge', 'viarse'], soft: ['viarnouche'],
    uses: [{ form: 'Viarge!', meaning: 'surprise, anger (a bit old-school)', example: 'Viarge, as-tu vu le prix?' }] },
  { base: 'mautadit', intensity: 1, spellings: ['mautadit', 'maudit', 'mosus', 'mautadine'], soft: ['mautadine', 'mosus', 'maudine'],
    uses: [{ form: 'Maudit! / Mautadit!', meaning: 'mild: darn, damn', example: 'Mautadine, j\'ai oublié!' }, { form: 'un maudit…', meaning: 'a damn… (mild)', example: 'Un maudit bon gars.' }, { form: 'maudit que…', meaning: 'so… (mild)', example: 'Maudit que t\'es drôle.' }] },
  { base: 'baptême', intensity: 2, spellings: ['baptême', 'batême', 'batinse'], soft: ['batinse', 'batèche', 'bateau'],
    uses: [{ form: 'Baptême!', meaning: 'surprise, mild anger (old-school)', example: 'Baptême, c\'est rendu cher!' }] },
  { base: 'torrieu', intensity: 1, spellings: ['torrieu', 'torieu', 'torvis'], soft: ['torvis', 'torrieux'],
    uses: [{ form: 'Torrieu!', meaning: 'mild surprise (grandparent energy)', example: 'Torrieu que t\'as grandi!' }] }
];

/** stacking (the angrier, the longer): "crisse de câlice de tabarnak" */
export const STACKS = ['ostie de tabarnak', 'crisse de câlice', 'câlice de tabarnak', 'crisse de câlice de tabarnak', 'ostie de crisse', 'sacrament de calvaire'];

/** what to use at what intensity (for the swear decision: language/swearing.ts) */
export function sacresUpTo(max: number): string[] { return SACRES.filter((s) => s.intensity <= max).map((s) => s.base); }
export const SOFT_SACRES = SACRES.flatMap((s) => s.soft);
