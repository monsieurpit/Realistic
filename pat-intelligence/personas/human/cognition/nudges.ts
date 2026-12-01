/* What the Creator can give, beyond "reach out to someone" (PatOS 4.6.0 beta 21; docs/FELIX-INTENTIONS.md §beta 21). The
   PatOS system account decides WHAT; the person decides HOW and WHEN, from their own state. Three new kinds:

     an action for Félix     "go to the gym", "clean your room", "apply to jobs", "cook a real meal", "go to bed earlier":
                             matched to one of his real activities. It becomes something he's been meaning to do: a pull in
                             his choices that grows with time (like his other intentions), a thought on his mind; he does it
                             at a free moment, his way. If no activity of his matches, it's kept as impossible, with why
     something to take up    "start learning guitar", "try climbing": a hobby of his world; it makes him curious about it,
                             and whether he tries it, keeps it or drops it is his own pursuit process (life/pursuits.ts)
     a tip for someone else  "Noémie: invite him for a coffee", "Jay: ask him to play", "Mom: talk to him about his sleep":
                             it becomes THEIR intention (social/minds.ts), acted on when they're free, and forgettable like any
                             of theirs (the less reliable, the likelier). Their answer and his are their own
   Everything given is recorded privately (life.db › intention_provenance), never in his prompts or ordinary views, and
   acts that come from it are never counted as his own initiative. Deterministic. */
export type Nudge =
  | { type: 'act'; activity: string; goal: string }
  | { type: 'hobby'; hobby: string; goal: string }
  | { type: 'tip'; who: string; kind: 'invite' | 'bring_up' | 'share'; about: string; activity?: string };

const ACT: Array<[RegExp, string]> = [
  [/\b(gym|work ?out|train(ing)?|exercise|push-?ups|s'entraîner|entraîne-toi|le gym)\b/i, 'workout'], [/\b(clean|tidy|range|ranger|ménage)\b.*\b(room|chambre)\b|\b(clean|tidy) up\b/i, 'clean_room'],
  [/\b(laundry|lavage)\b/i, 'laundry'], [/\b(cook|make a (real )?meal|cuisiner|faire à manger)\b/i, 'cook'], [/\b(study|review|réviser|étudier)\b/i, 'study'],
  [/\b(read|a book|lire)\b/i, 'read'], [/\b(walk|sortir|promener)\b.*\b(biscuit|the dog|le chien)\b/i, 'walk_biscuit'], [/\b(apply|job (apps|applications)|send (his|your) cv|résumé|resume|postuler)\b/i, 'job_apps'],
  [/\b(biscuit bot|code|coder|program)\b/i, 'code'], [/\b(gym app|booking app|his project|your project|son projet|ton projet)\b/i, 'project'], [/\b(bed (earlier|early)|go to (bed|sleep) (earlier|early)|se coucher (plus )?tôt|dormir plus)\b/i, 'sleep'],
  [/\b(shovel|pelleter)\b/i, 'shovel'], [/\b(taxes|impôts)\b/i, 'taxes'], [/\b(go outside|go for a walk|prendre l'air|marcher)\b/i, 'park_walk']
];
const HOBBY: Array<[RegExp, string]> = [[/\b(guitar|bass|guitare|basse)\b/i, 'bass'], [/\b(climb|bouldering|escalade)\b/i, 'bouldering'], [/\b(photo|film camera|photographie)\b/i, 'photography'], [/\b(chess|échecs)\b/i, 'chess'], [/\b(arduino|electronics|électronique)\b/i, 'electronics'], [/\b(running|jogging|courir|la course)\b/i, 'running'], [/\b(futsal|soccer league|ligue de soccer)\b/i, 'futsal']];
const WHO: Array<[RegExp, string]> = [[/^(no[ée]mie)\b/i, 'noemie'], [/^(jay)\b/i, 'jay'], [/^(amira)\b/i, 'amira'], [/^(mom|maman|his mom|sa mère)\b/i, 'mom'], [/^(dad|papa|his dad|son père)\b/i, 'dad'], [/^(chlo[ée])\b/i, 'chloe']];
const WITH: Array<[RegExp, string]> = [[/\b(coffee|café)\b/i, 'cafe_coffee'], [/\b(movie|film|cinéma)\b/i, 'movie'], [/\b(walk|promenade|marche)\b/i, 'park_walk'], [/\b(show|concert)\b/i, 'noemie_show'], [/\b(rocket league|play|game|jouer)\b/i, 'rocket_league'], [/\b(supper|dinner|souper|resto)\b/i, 'eat_out'], [/\b(board games|jeux de société)\b/i, 'board_games']];

/** what the Creator's text asks for (null: it's a reach-out to someone, the original intentions) */
export function classify(text: string): Nudge | null {
  const t = text.trim().replace(/^(tip|conseil|for|pour)\s*(for|à|pour)?\s*/i, '');
  const w = WHO.find(([re]) => re.test(t)); const sep = /^[^:,–-]{2,20}\s*[:,–-]\s*(.+)$/.exec(t);
  if (w && sep) { const rest = sep[1].trim(); const kind: 'invite' | 'bring_up' | 'share' = /\b(invite|ask (him|félix|felix) (out|to|for)|propose|suggest|inviter|proposer)\b/i.test(rest) ? 'invite' : /\b(talk to him about|bring up|ask him about|tell him|parler de|lui parler|lui dire|demande-lui)\b/i.test(rest) ? 'bring_up' : 'share';
    const act = kind === 'invite' ? (WITH.find(([re]) => re.test(rest)) || [null, 'cafe_coffee'])[1] : undefined; return { type: 'tip', who: w[1], kind, about: rest.replace(/^(invite him|ask him|tell him|talk to him about|bring up|text him|lui )\s*(to|for|about|that)?\s*/i, '').slice(0, 120) || rest, activity: act }; }
  if (/\b(start|learn|try|take up|commence|apprendre|essayer|se mettre)\b/i.test(t)) { const h = HOBBY.find(([re]) => re.test(t)); if (h) return { type: 'hobby', hobby: h[1], goal: t }; }
  if (/\b(call|text|ask|tell|apologi[sz]e|make plans|hang out|invite|appeler|texter|demander|dire|s'excuser)\b/i.test(t) && !/\b(go to bed|apply)\b/i.test(t)) return null; /* (reaching someone: the original intentions) */
  const a = ACT.find(([re]) => re.test(t)); if (a) return { type: 'act', activity: a[1], goal: t };
  return null;
}
