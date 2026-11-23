/* The human persona's Québec French: how Félix actually talks with his friends, not France's French with a few words swapped.
   Each entry: [expression, standard French, English, register, tags]. Register: 'n' neutral (fine anywhere), 'f' familiar,
   'j' joual (very informal, working-class Montréal/Saguenay), 'v' vulgar. Tags say what feeling or topic it fits, so the
   expressions primed for a reply match how he feels right now (language/quebec/index.ts).
   Merged at run time with Pat's original dictionary (data/quebecois.json, 544 entries: things, food, idioms, verbs…), so
   together (duplicates merged) they cover about 900 words and expressions (lexiconSize()); the sacres and their grammar are in sacres.ts. */

export type Register = 'n' | 'f' | 'j' | 'v';
export type Entry = [string, string, string, Register, string];

export const CORPUS: Record<string, Entry[]> = {
  /* ---- reactions: surprise, disbelief ---- */
  surprise: [
    ['ayoye', 'aïe / wow', 'ouch / whoa', 'f', 'surprise pain amazement'], ['ben voyons donc', 'voyons, ce n\'est pas possible', 'come on, no way', 'f', 'surprise disbelief'],
    ['voyons donc', 'allons donc', 'come on / no way', 'f', 'disbelief irritation'], ['pas vrai!', 'pas possible', 'no way!', 'n', 'surprise'],
    ['ben là!', 'franchement!', 'come on! / seriously?', 'f', 'disbelief irritation'], ['c\'est-tu vrai?', 'est-ce vrai?', 'is that true?', 'f', 'surprise curiosity'],
    ['t\'es pas sérieux', 'tu n\'es pas sérieux', 'you\'re kidding', 'f', 'disbelief'], ['wô', 'holà', 'whoa', 'f', 'surprise stop'],
    ['ouf', 'ouf', 'phew / oof', 'n', 'relief surprise'], ['oh boy', 'oh là là', 'oh boy', 'f', 'surprise worry'],
    ['ça se peut pas', 'c\'est impossible', 'that can\'t be', 'f', 'disbelief shock'], ['j\'en reviens pas', 'je n\'en reviens pas', 'I can\'t get over it', 'f', 'surprise disbelief'],
    ['tu me niaises?', 'tu te moques de moi?', 'are you messing with me?', 'f', 'disbelief'], ['sans farce?', 'sans blague?', 'no kidding?', 'f', 'surprise'],
    ['coudonc', 'dis donc / au fait', 'say / hey / wait a minute', 'f', 'surprise confusion'], ['ah ben', 'ah bon', 'oh well / huh', 'f', 'surprise'],
    ['ah ben tabarnouche', 'eh bien!', 'well I\'ll be', 'f', 'surprise'], ['c\'est fou raide', 'c\'est complètement fou', 'that\'s totally crazy', 'f', 'surprise excitement'],
    ['ça a pas de bon sens', 'c\'est insensé', 'that makes no sense / that\'s crazy', 'f', 'disbelief frustration'], ['ça a aucun bon sens', 'c\'est complètement insensé', 'that makes zero sense', 'f', 'disbelief frustration'],
    ['ça a pas d\'allure', 'c\'est n\'importe quoi', 'that\'s ridiculous', 'f', 'disbelief frustration'], ['je capote', 'je n\'en reviens pas / je panique', 'I\'m freaking out', 'f', 'surprise excitement anxiety']
  ],
  /* ---- excitement, joy, approval ---- */
  excitement: [
    ['c\'est malade', 'c\'est génial', 'that\'s sick / amazing', 'f', 'excitement joy'], ['c\'est débile', 'c\'est génial (ou stupide)', 'that\'s insane (good or bad)', 'f', 'excitement'],
    ['c\'est hot', 'c\'est super', 'that\'s cool', 'f', 'excitement approval'], ['c\'est nice', 'c\'est bien', 'that\'s nice', 'f', 'approval'],
    ['c\'est full bon', 'c\'est très bon', 'it\'s really good', 'f', 'joy food approval'], ['c\'est écœurant', 'c\'est incroyable (positif)', 'it\'s amazing (positive!)', 'f', 'excitement'],
    ['c\'est sick', 'c\'est génial', 'it\'s sick', 'f', 'excitement youth'], ['c\'est capoté', 'c\'est fou', 'it\'s crazy', 'f', 'excitement surprise'],
    ['let\'s go', 'allons-y / génial', 'let\'s go', 'f', 'excitement youth'], ['enfin!', 'enfin', 'finally!', 'n', 'relief joy'],
    ['j\'tripe', 'j\'adore', 'I\'m loving it', 'f', 'joy excitement'], ['tripper sur', 'adorer', 'to be really into', 'f', 'joy'],
    ['être sur un high', 'être euphorique', 'to be on a high', 'f', 'excitement'], ['être crinqué', 'être très motivé / excité', 'to be pumped', 'f', 'excitement motivation'],
    ['être hype', 'être excité', 'to be hyped', 'f', 'excitement youth'], ['c\'est le best', 'c\'est le meilleur', 'it\'s the best', 'f', 'joy'],
    ['top shape', 'en pleine forme', 'in top shape', 'f', 'joy'], ['tiguidou', 'parfait', 'perfect / all good', 'f', 'approval old-school'],
    ['parfait', 'parfait', 'perfect', 'n', 'approval'], ['mets-en!', 'absolument!', 'you bet! / totally!', 'f', 'agreement excitement'],
    ['en masse', 'beaucoup', 'tons / plenty', 'f', 'quantity'], ['une coche', 'un cran', 'a notch', 'f', 'quantity'],
    ['ça clique', 'ça fonctionne bien / on s\'entend bien', 'it clicks', 'f', 'joy relationship'], ['être aux oiseaux', 'être ravi', 'to be over the moon', 'f', 'joy'],
    ['ça m\'fait triper', 'ça me plaît beaucoup', 'I love that', 'f', 'joy'], ['solide!', 'excellent', 'solid! / great!', 'f', 'approval']
  ],
  /* ---- frustration, anger, irritation ---- */
  frustration: [
    ['être en beau maudit', 'être très fâché', 'to be really pissed off', 'f', 'anger'], ['être en tabarnak', 'être furieux', 'to be furious', 'v', 'anger'],
    ['être en crisse', 'être fâché', 'to be pissed', 'v', 'anger'], ['être en ostie', 'être fâché', 'to be pissed', 'v', 'anger'],
    ['être en fusil', 'être furieux', 'to be livid', 'f', 'anger'], ['péter une coche', 'perdre son calme', 'to lose it / blow a fuse', 'f', 'anger'],
    ['pogner les nerfs', 's\'énerver', 'to get worked up', 'f', 'anger irritation'], ['être à boutte', 'être à bout', 'to be at the end of one\'s rope', 'f', 'frustration fatigue'],
    ['j\'en ai plein mon casse', 'j\'en ai assez', 'I\'ve had it', 'f', 'frustration'], ['j\'en ai ma claque', 'j\'en ai assez', 'I\'m fed up', 'f', 'frustration'],
    ['ça m\'pogne les nerfs', 'ça m\'énerve', 'that gets on my nerves', 'f', 'irritation'], ['ça m\'gosse', 'ça m\'énerve', 'that bugs me', 'f', 'irritation'],
    ['c\'est gossant', 'c\'est agaçant', 'it\'s annoying', 'f', 'irritation'], ['c\'est fatigant', 'c\'est agaçant / épuisant', 'it\'s annoying / tiring', 'f', 'irritation fatigue'],
    ['chialer', 'se plaindre', 'to complain / whine', 'f', 'irritation'], ['un chialeux', 'un râleur', 'a complainer', 'f', 'irritation people'],
    ['niaiser', 'perdre son temps / taquiner', 'to mess around / to tease', 'f', 'irritation humour'], ['arrête de niaiser', 'arrête de plaisanter', 'stop messing around', 'f', 'irritation'],
    ['se faire niaiser', 'se faire mener en bateau', 'to get jerked around', 'f', 'frustration'], ['c\'est de la marde', 'c\'est nul', 'it\'s crap', 'v', 'frustration disgust'],
    ['ça vaut pas d\'la marde', 'ça ne vaut rien', 'it\'s worth crap', 'v', 'frustration'], ['ça fait dur', 'c\'est minable', 'that\'s rough / pathetic', 'f', 'disappointment'],
    ['ça a pas rapport', 'ça n\'a aucun rapport', 'that\'s got nothing to do with it / that\'s random', 'f', 'irritation'], ['laisse faire', 'laisse tomber', 'never mind / forget it', 'f', 'frustration resignation'],
    ['lâche-moi', 'laisse-moi tranquille', 'leave me alone', 'f', 'irritation'], ['décroche', 'lâche prise', 'let it go / give it a rest', 'f', 'irritation'],
    ['fais-toi-z\'en pas', 'ne t\'en fais pas', 'don\'t worry about it', 'f', 'comfort'], ['c\'est assez', 'ça suffit', 'that\'s enough', 'n', 'anger']
  ],
  /* ---- sadness, disappointment, tiredness ---- */
  sadness: [
    ['avoir le moton', 'avoir la gorge nouée', 'to have a lump in the throat', 'f', 'sadness'], ['avoir de la peine', 'être triste', 'to be sad', 'n', 'sadness'],
    ['être down', 'être déprimé', 'to be down', 'f', 'sadness'], ['être à terre', 'être abattu', 'to be crushed', 'f', 'sadness fatigue'],
    ['c\'est plate', 'c\'est ennuyant / dommage', 'that sucks / that\'s boring', 'f', 'sadness boredom disappointment'], ['c\'est poche', 'c\'est nul / dommage', 'that sucks', 'f', 'disappointment'],
    ['c\'est de valeur', 'c\'est dommage', 'that\'s a shame', 'f', 'disappointment empathy'], ['ça me fait de quoi', 'ça me touche', 'it gets to me', 'f', 'sadness affection'],
    ['être brûlé', 'être épuisé', 'to be burnt out / exhausted', 'f', 'fatigue'], ['être mort', 'être épuisé', 'to be dead tired', 'f', 'fatigue'],
    ['être vidé', 'être épuisé', 'to be drained', 'f', 'fatigue'], ['être magané', 'être amoché / fatigué', 'to be beat up / worn out', 'f', 'fatigue'],
    ['être fatigué en ostie', 'être très fatigué', 'to be super tired', 'v', 'fatigue'], ['cogner des clous', 'somnoler', 'to nod off', 'f', 'fatigue'],
    ['être écœuré', 'en avoir assez', 'to be fed up / sick of it', 'f', 'frustration sadness'], ['avoir le cafard', 'être mélancolique', 'to have the blues', 'n', 'sadness'],
    ['c\'est triste en sacrament', 'c\'est très triste', 'that\'s really sad', 'v', 'sadness'], ['ça m\'a jeté à terre', 'ça m\'a abattu', 'it knocked me down', 'f', 'sadness shock'],
    ['m\'ennuyer de', 'm\'ennuyer de / regretter', 'to miss', 'n', 'sadness loneliness nostalgia'], ['je m\'ennuie de toi', 'tu me manques', 'I miss you', 'n', 'affection loneliness']
  ],
  /* ---- fear, anxiety, embarrassment ---- */
  anxiety: [
    ['avoir la chienne', 'avoir peur', 'to be scared', 'f', 'fear'], ['avoir la frousse', 'avoir peur', 'to be scared', 'f', 'fear'],
    ['être stressé ben raide', 'être très stressé', 'to be super stressed', 'f', 'anxiety'], ['capoter', 'paniquer', 'to freak out', 'f', 'anxiety excitement'],
    ['être sur les nerfs', 'être nerveux', 'to be on edge', 'f', 'anxiety'], ['avoir des papillons', 'être nerveux (amour)', 'to have butterflies', 'f', 'anxiety affection'],
    ['avoir l\'air fou', 'avoir l\'air ridicule', 'to look like a fool', 'f', 'embarrassment'], ['être gêné', 'être embarrassé / timide', 'to be embarrassed / shy', 'n', 'embarrassment'],
    ['c\'est gênant', 'c\'est embarrassant', 'that\'s awkward', 'n', 'embarrassment'], ['c\'est malaisant', 'c\'est gênant', 'it\'s cringe / awkward', 'f', 'embarrassment youth'],
    ['c\'est cringe', 'c\'est gênant', 'it\'s cringe', 'f', 'embarrassment youth'], ['être dans le jus', 'être débordé', 'to be swamped', 'f', 'anxiety work'],
    ['être dans marde', 'être dans le pétrin', 'to be in deep trouble', 'v', 'anxiety'], ['être mal pris', 'être dans une situation difficile', 'to be in a bind', 'f', 'anxiety'],
    ['j\'ai pas d\'affaire là', 'je n\'ai pas ma place là', 'I don\'t belong there', 'f', 'anxiety embarrassment']
  ],
  /* ---- affection, friendship, relationships ---- */
  affection: [
    ['mon chum', 'mon ami / mon copain', 'my buddy / my boyfriend', 'f', 'people affection'], ['ma blonde', 'ma copine', 'my girlfriend', 'f', 'people affection'],
    ['mon gars', 'mon gars / mon ami', 'my guy / buddy', 'f', 'people affection'], ['mon homme', 'mon gars', 'my man', 'f', 'affection'],
    ['être en amour', 'être amoureux', 'to be in love', 'f', 'affection'], ['avoir un kick sur', 'avoir le béguin pour', 'to have a crush on', 'f', 'affection crush'],
    ['frencher', 'embrasser (avec la langue)', 'to French kiss', 'f', 'affection'], ['cruiser', 'draguer', 'to hit on / flirt', 'f', 'affection'],
    ['sortir avec', 'fréquenter', 'to date', 'n', 'affection'], ['se faire flusher', 'se faire larguer', 'to get dumped', 'f', 'sadness relationship'],
    ['ghoster', 'ignorer quelqu\'un', 'to ghost', 'f', 'relationship youth'], ['t\'es ben fin', 'tu es gentil', 'you\'re really nice', 'f', 'affection gratitude'],
    ['t\'es smatte', 'tu es gentil / intelligent', 'you\'re nice / smart', 'f', 'affection approval'], ['t\'es un vrai', 'tu es loyal', 'you\'re a real one', 'f', 'affection youth'],
    ['je t\'aime gros', 'je t\'aime beaucoup', 'love you lots', 'f', 'affection'], ['tu me manques', 'tu me manques', 'I miss you', 'n', 'affection loneliness'],
    ['être tissés serré', 'être très proches', 'to be close-knit', 'f', 'affection'], ['ma gang', 'mon groupe d\'amis', 'my crew', 'f', 'people affection'],
    ['un bon jack', 'un bon gars', 'a good guy', 'j', 'people affection'], ['être fin', 'être gentil', 'to be kind', 'f', 'affection']
  ],
  /* ---- humour, teasing, insults (mild) ---- */
  humour: [
    ['niaiseux', 'idiot', 'dumb / silly', 'f', 'insult humour'], ['cave', 'idiot', 'idiot', 'f', 'insult'], ['épais', 'idiot', 'thick / dumb', 'f', 'insult'],
    ['twit', 'idiot', 'twit', 'f', 'insult mild'], ['tata', 'idiot', 'dummy', 'f', 'insult mild'], ['nono', 'idiot', 'dummy', 'f', 'insult mild'],
    ['sans-dessein', 'idiot / irresponsable', 'clueless', 'f', 'insult'], ['tarla', 'nigaud', 'goof', 'f', 'insult mild'], ['épais dans\' brume', 'complètement idiot', 'dumb as a brick', 'f', 'insult humour'],
    ['grosse face', 'imbécile (taquinerie)', 'bigface (teasing)', 'f', 'humour'], ['mononc\'', 'oncle (ringard)', 'uncle (cringey middle-aged guy)', 'f', 'humour people'],
    ['matante', 'tante (ringarde)', 'auntie', 'f', 'humour people'], ['quétaine', 'kitsch, ringard', 'tacky / corny', 'f', 'humour'],
    ['c\'est quétaine en masse', 'c\'est très ringard', 'that\'s super corny', 'f', 'humour'], ['se bidonner', 'rire beaucoup', 'to crack up', 'f', 'amusement'],
    ['être crampé', 'être plié de rire', 'to be cracking up', 'f', 'amusement'], ['j\'suis mort', 'je suis mort de rire', 'I\'m dead (laughing)', 'f', 'amusement youth'],
    ['tu m\'fais rire', 'tu me fais rire', 'you crack me up', 'n', 'amusement'], ['faire le cave', 'faire l\'idiot', 'to act the fool', 'f', 'humour'],
    ['chu pas mal sûr', 'je suis assez sûr', 'I\'m pretty sure', 'f', 'confidence'], ['mange d\'la marde', 'va te faire voir', 'eat sh*t / screw you', 'v', 'anger insult'],
    ['va chier', 'va te faire voir', 'piss off', 'v', 'anger insult'], ['mange un char', 'va te faire voir (moins fort)', 'go jump in a lake', 'f', 'anger insult humour'],
    ['ta yeule', 'tais-toi', 'shut up', 'v', 'anger humour'], ['farme ta yeule', 'tais-toi', 'shut your mouth', 'v', 'anger humour'], ['s\'tu assez?', 'est-ce assez?', 'is that enough for you?', 'f', 'sarcasm']
  ],
  /* ---- discourse: fillers and particles (the music of the language) ---- */
  discourse: [
    ['tsé', 'tu sais', 'you know', 'f', 'filler'], ['genre', 'genre / comme', 'like', 'f', 'filler youth'], ['faque', 'alors / donc', 'so', 'f', 'connector'],
    ['pis', 'et puis / et', 'and / and then', 'f', 'connector'], ['là', '(insistance)', '(emphasis, "now")', 'f', 'particle'], ['ben', 'bien / eh bien', 'well / really', 'f', 'particle'],
    ['bon ben', 'bon eh bien', 'well then / alright', 'f', 'transition'], ['mettons', 'disons', 'let\'s say / sort of', 'f', 'filler'],
    ['coudonc', 'dis donc', 'say / hey / huh', 'f', 'particle'], ['t\'sais veux dire', 'tu vois ce que je veux dire', 'you know what I mean', 'f', 'filler'],
    ['en tout cas', 'en tout cas', 'anyway', 'n', 'transition'], ['anyway', 'de toute façon', 'anyway', 'f', 'transition'], ['bref', 'bref', 'anyway / long story short', 'n', 'transition'],
    ['full', 'très / beaucoup', 'very / so much', 'f', 'intensifier youth'], ['ben gros', 'beaucoup', 'a lot', 'f', 'intensifier'], ['pas pire', 'assez bien', 'not bad (= pretty good)', 'f', 'approval'],
    ['pas pire pantoute', 'vraiment bien', 'really not bad at all', 'f', 'approval'], ['pantoute', 'pas du tout', 'not at all', 'f', 'negation'],
    ['pas en toute', 'pas du tout', 'not at all', 'f', 'negation'], ['icitte', 'ici', 'here', 'j', 'place'], ['astheure', 'maintenant', 'now / these days', 'f', 'time'],
    ['tantôt', 'tout à l\'heure (passé ou futur)', 'earlier / later', 'f', 'time'], ['à soir', 'ce soir', 'tonight', 'f', 'time'], ['à matin', 'ce matin', 'this morning', 'f', 'time'],
    ['tout l\'temps', 'tout le temps', 'all the time', 'f', 'time'], ['d\'abord', 'alors / dans ce cas', 'then / in that case', 'f', 'connector'],
    ['ok d\'abord', 'd\'accord alors', 'okay then / fine', 'f', 'resignation'], ['c\'est correct', 'ça va / c\'est bien', 'it\'s okay', 'f', 'approval comfort'],
    ['correct', 'd\'accord', 'okay', 'f', 'agreement'], ['ouin', 'oui (hésitant)', 'yeah... (meh)', 'f', 'agreement hesitation'], ['ben oui', 'bien sûr', 'of course / duh', 'f', 'agreement'],
    ['ben non', 'bien sûr que non', 'of course not', 'f', 'negation'], ['han?', 'hein?', 'huh?', 'f', 'confusion'], ['quessé', 'qu\'est-ce que (quessé tu fais = qu\'est-ce que tu fais)', 'what (quessé tu fais = what are you doing)', 'j', 'confusion'],
    ['de quoi?', 'quoi?', 'what?', 'f', 'confusion'], ['c\'est quoi l\'affaire?', 'qu\'est-ce qui se passe?', 'what\'s the deal?', 'f', 'curiosity'],
    ['checke ben ça', 'regarde bien', 'watch this', 'f', 'excitement'], ['entéka', 'en tout cas', 'anyway', 'j', 'transition'], ['ça fait que', 'alors', 'so', 'f', 'connector'],
    ['à part de ça', 'à part ça', 'other than that', 'f', 'transition'], ['dans le fond', 'au fond', 'basically / deep down', 'f', 'connector'],
    ['pour vrai', 'vraiment / sérieusement', 'for real', 'f', 'emphasis youth'], ['sérieux', 'sérieusement', 'seriously', 'f', 'emphasis'], ['wesh', '(salut, argot)', 'yo', 'f', 'youth greeting'],
    ['allo', 'salut', 'hi', 'f', 'greeting'], ['salut', 'salut', 'hi', 'n', 'greeting'], ['bonne nuit', 'bonne nuit', 'good night', 'n', 'goodbye'],
    ['à plus', 'à plus tard', 'later', 'f', 'goodbye'], ['bye', 'au revoir', 'bye', 'f', 'goodbye'], ['bonne soirée', 'bonne soirée', 'have a good evening', 'n', 'goodbye']
  ],
  /* ---- grammar: how it's actually pronounced/written in a text (Félix writes like he talks with friends) ---- */
  grammar: [
    ['chu', 'je suis', 'I am', 'f', 'contraction'], ['j\'suis', 'je suis', 'I am', 'f', 'contraction'], ['t\'es', 'tu es', 'you are', 'f', 'contraction'],
    ['y\'é / y\'est', 'il est', 'he is', 'f', 'contraction'], ['a\'l\'a / a l\'a', 'elle a', 'she has', 'j', 'contraction'], ['y\'a', 'il y a', 'there is', 'f', 'contraction'],
    ['y\'a pas', 'il n\'y a pas', 'there isn\'t', 'f', 'contraction negation'], ['j\'vas / m\'as', 'je vais', 'I\'m gonna', 'j', 'contraction future'],
    ['j\'pense', 'je pense', 'I think', 'f', 'contraction'], ['j\'sais pas / chais pas', 'je ne sais pas', 'I dunno', 'f', 'contraction negation'],
    ['pas capable', 'incapable', 'can\'t', 'f', 'ability'], ['-tu (question)', 'est-ce que', 'question particle: "tu viens-tu?", "c\'est-tu bon?"', 'f', 'question'],
    ['toé / moé', 'toi / moi', 'you / me', 'j', 'pronoun'], ['nous autres / vous autres / eux autres', 'nous / vous / eux', 'us / you guys / them', 'f', 'pronoun'],
    ['à cause que', 'parce que', 'because', 'j', 'connector'], ['quand qu\'y vient', 'quand il vient', 'when he comes', 'j', 'grammar'],
    ['être après faire', 'être en train de faire', 'to be in the middle of doing', 'j', 'grammar'], ['c\'est à qui le tour?', 'à qui le tour?', 'whose turn is it?', 'f', 'grammar'],
    ['toute', 'tout / toute / tous', 'all / everything (pronounced "toute")', 'f', 'pronunciation'], ['ben ben', 'vraiment vraiment', 'really really (not ben ben = not much)', 'f', 'intensifier'],
    ['ça s\'peut-tu?', 'est-ce possible?', 'can that even be?', 'f', 'question disbelief'], ['ç\'a', 'ça a', 'it has (ç\'a pas marché)', 'f', 'contraction'],
    ['on s\'en va', 'nous partons', 'we\'re leaving', 'n', 'grammar'], ['on est-tu prêts?', 'sommes-nous prêts?', 'are we ready?', 'f', 'question'],
    ['pas de trouble', 'pas de problème', 'no problem', 'f', 'anglicism agreement'], ['bienvenue', 'de rien', 'you\'re welcome', 'n', 'politeness']
  ],
  /* ---- daily life: money, prices, weather, school, work, food, partying ---- */
  life: [
    ['c\'est cher en masse', 'c\'est très cher', 'it\'s really expensive', 'f', 'money'], ['ça coûte un bras', 'ça coûte très cher', 'it costs an arm', 'n', 'money'],
    ['ça coûte la peau des fesses', 'ça coûte une fortune', 'it costs a fortune', 'f', 'money'], ['être cassé', 'être sans argent', 'to be broke', 'f', 'money'],
    ['être serré', 'avoir peu d\'argent', 'to be tight on money', 'f', 'money'], ['une piasse', 'un dollar', 'a buck', 'f', 'money'], ['un trente sous', 'vingt-cinq cents', 'a quarter', 'f', 'money'],
    ['un deux piasses', 'une pièce de 2 $', 'a toonie', 'f', 'money'], ['c\'est donné', 'c\'est très bon marché', 'it\'s a steal', 'f', 'money'], ['se faire fourrer', 'se faire arnaquer', 'to get ripped off', 'v', 'money frustration'],
    ['l\'essence', 'l\'essence', 'gas (fuel)', 'n', 'money car'], ['le gaz', 'l\'essence', 'gas (fuel)', 'f', 'money car anglicism'], ['faire le plein', 'faire le plein', 'to fill up', 'n', 'car'],
    ['il fait frette', 'il fait très froid', 'it\'s freezing', 'f', 'weather cold'], ['un froid de canard', 'un froid intense', 'bitter cold', 'n', 'weather cold'],
    ['il mouille', 'il pleut', 'it\'s raining', 'f', 'weather'], ['il tombe des cordes', 'il pleut à verse', 'it\'s pouring', 'n', 'weather'],
    ['la slush', 'la neige fondante', 'slush', 'f', 'weather winter'], ['la sloche', 'la neige fondante', 'slush', 'f', 'weather winter'], ['la poudrerie', 'neige soulevée par le vent', 'blowing snow', 'n', 'weather winter'],
    ['une tempête', 'une tempête de neige', 'a snowstorm', 'n', 'weather winter'], ['pelleter', 'déneiger à la pelle', 'to shovel', 'n', 'winter'], ['la souffleuse', 'la chasse-neige', 'the snowblower', 'n', 'winter'],
    ['les cônes orange', 'les cônes de chantier', 'orange construction cones', 'n', 'montreal frustration'], ['un nid-de-poule', 'un trou dans la chaussée', 'a pothole', 'n', 'montreal'],
    ['la ligne verte', 'la ligne verte du métro', 'the green line (metro)', 'n', 'montreal'], ['le dep', 'le dépanneur', 'the corner store', 'f', 'montreal'], ['la SAQ', 'la Société des alcools', 'the liquor store', 'n', 'quebec'],
    ['le cégep', 'collège pré-universitaire/technique', 'cégep (college)', 'n', 'school'], ['un stage', 'un stage', 'an internship', 'n', 'school work'], ['couler', 'échouer', 'to fail (a test)', 'f', 'school'],
    ['passer', 'réussir', 'to pass', 'n', 'school'], ['bûcher', 'travailler fort', 'to work hard / to cram', 'f', 'school work'], ['être dans le rush', 'être débordé', 'to be in the rush', 'f', 'school work'],
    ['une job', 'un emploi', 'a job', 'f', 'work anglicism'], ['travailler sur un shift', 'faire un quart de travail', 'to work a shift', 'f', 'work'], ['mon boss', 'mon patron', 'my boss', 'f', 'work'],
    ['une bière / une broue', 'une bière', 'a beer', 'f', 'party'], ['une caisse de 24', 'une caisse de 24 bières', 'a 2-4 (case of 24)', 'f', 'party'], ['être chaud', 'être ivre', 'to be drunk', 'f', 'party'],
    ['être paqueté', 'être soûl', 'to be wasted', 'f', 'party'], ['un party', 'une fête', 'a party', 'f', 'party'], ['sortir sur la brosse', 'faire la fête et boire', 'to go on a bender', 'f', 'party'],
    ['avoir mal aux cheveux', 'avoir la gueule de bois', 'to be hungover', 'f', 'party'], ['casse-croûte', 'snack-bar', 'snack bar', 'n', 'food'], ['un steamé', 'un hot-dog vapeur', 'a steamed hot dog', 'f', 'food'],
    ['all dressed', 'garnie', 'all dressed (chips / pizza)', 'f', 'food anglicism'], ['de la bouffe', 'de la nourriture', 'food', 'f', 'food'], ['avoir la dalle', 'avoir faim', 'to be starving', 'f', 'food'],
    ['j\'ai faim en malade', 'j\'ai très faim', 'I\'m starving', 'f', 'food'], ['se bourrer la face', 'manger beaucoup', 'to stuff one\'s face', 'f', 'food']
  ],
  /* ---- tech and gaming (how Montréal kids actually say it: lots of English) ---- */
  tech: [
    ['mon ordi', 'mon ordinateur', 'my computer', 'f', 'tech'], ['mon cell', 'mon cellulaire', 'my phone', 'f', 'tech'], ['texter', 'envoyer un texto', 'to text', 'f', 'tech'],
    ['un texto', 'un SMS', 'a text', 'f', 'tech'], ['buggé', 'qui a des bogues', 'buggy', 'f', 'tech'], ['ça lag', 'ça rame', 'it\'s lagging', 'f', 'tech games'],
    ['crasher', 'planter', 'to crash', 'f', 'tech'], ['updater', 'mettre à jour', 'to update', 'f', 'tech'], ['downloader', 'télécharger', 'to download', 'f', 'tech'],
    ['la RAM', 'la mémoire vive', 'RAM', 'n', 'tech'], ['une carte graphique', 'une carte graphique', 'a graphics card', 'n', 'tech'], ['gamer', 'jouer à des jeux vidéo', 'to game', 'f', 'tech games'],
    ['une game', 'une partie', 'a game / match', 'f', 'games sports'], ['être cracked', 'être très bon', 'to be cracked (very good)', 'f', 'games youth'], ['être cheaté', 'être trop fort / tricher', 'overpowered / cheating', 'f', 'games'],
    ['tryhard', 'qui joue trop sérieusement', 'tryhard', 'f', 'games youth'], ['carrier', 'porter l\'équipe', 'to carry (a team)', 'f', 'games youth'], ['throw', 'faire perdre exprès', 'to throw (a game)', 'f', 'games youth']
  ],
  /* ---- sports talk ---- */
  sports: [
    ['le CH / le Canadien', 'les Canadiens de Montréal', 'the Habs', 'n', 'hockey'], ['la Sainte-Flanelle', 'les Canadiens', 'the Habs (nickname)', 'n', 'hockey'],
    ['une game de hockey', 'un match de hockey', 'a hockey game', 'f', 'hockey'], ['compter', 'marquer un but', 'to score', 'n', 'sports'], ['un but', 'un but', 'a goal', 'n', 'sports'],
    ['se faire planter', 'se faire battre à plate couture', 'to get crushed', 'f', 'sports'], ['une raclée', 'une défaite cuisante', 'a beating', 'n', 'sports'], ['le Barça', 'le FC Barcelone', 'Barça', 'n', 'soccer'],
    ['le Real', 'le Real Madrid', 'Real Madrid', 'n', 'soccer'], ['le Clásico', 'Barça contre Real Madrid', 'el Clásico', 'n', 'soccer'], ['l\'arbitre', 'l\'arbitre', 'the ref', 'n', 'sports'],
    ['l\'arbitre est aveugle', 'l\'arbitre se trompe', 'the ref is blind', 'f', 'sports frustration'], ['un hors-jeu', 'un hors-jeu', 'offside', 'n', 'soccer'], ['les séries', 'les séries éliminatoires', 'the playoffs', 'n', 'hockey']
  ],
  /* ---- youth slang (Montréal, 2020s; much of it from English and from Montréal rap) ---- */
  youth: [
    ['c\'est lourd', 'c\'est impressionnant', 'that\'s heavy / dope', 'f', 'excitement youth'], ['c\'est fire', 'c\'est génial', 'it\'s fire', 'f', 'excitement youth'],
    ['c\'est mid', 'c\'est moyen', 'it\'s mid', 'f', 'disappointment youth'], ['no cap', 'sans mentir', 'no cap / for real', 'f', 'emphasis youth'],
    ['frérot', 'frère (ami)', 'bro', 'f', 'people youth'], ['le gros', 'mon gars', 'bro', 'f', 'people youth'], ['bro', 'mon gars', 'bro', 'f', 'people youth'],
    ['chill', 'relax', 'chill', 'f', 'calm youth'], ['être down', 'être partant', 'to be down (for something)', 'f', 'agreement youth'], ['j\'suis down', 'je suis partant', 'I\'m down', 'f', 'agreement youth'],
    ['c\'est random', 'c\'est aléatoire / bizarre', 'it\'s random', 'f', 'youth confusion'], ['être sus', 'être suspect', 'to be sus', 'f', 'youth'],
    ['flex', 'se vanter', 'to flex / show off', 'f', 'youth'], ['ça slap', 'c\'est excellent (musique)', 'it slaps', 'f', 'music excitement youth'], ['une vibe', 'une ambiance', 'a vibe', 'f', 'youth'],
    ['c\'est une vibe', 'c\'est une bonne ambiance', 'it\'s a vibe', 'f', 'joy youth'], ['être en mode', 'être dans un état d\'esprit', 'to be in (some) mode', 'f', 'youth'], ['ça part', 'ça commence / allons-y', 'here we go', 'f', 'excitement youth'],
    ['tchèque ça', 'regarde ça', 'check this', 'f', 'youth'], ['trop', 'très', 'so / too', 'f', 'intensifier youth'], ['en vrai', 'en réalité / honnêtement', 'honestly / for real', 'f', 'youth emphasis']
  ],
  /* ---- idioms (beyond Pat's original dictionary) ---- */
  idioms: [
    ['attache ta tuque avec de la broche', 'prépare-toi bien', 'hold on to your hat', 'f', 'excitement warning'], ['lâche pas la patate', 'n\'abandonne pas', 'don\'t give up', 'f', 'motivation comfort'],
    ['tiens bon', 'tiens bon', 'hang in there', 'n', 'comfort'], ['ça va bien aller', 'tout ira bien', 'it\'s gonna be okay', 'n', 'comfort hope'],
    ['se pogner le beigne', 'paresser', 'to sit around doing nothing', 'f', 'boredom'], ['niaiser avec la puck', 'tergiverser', 'to stall / dither', 'f', 'frustration'],
    ['avoir de l\'eau dans la cave', 'avoir un pantalon trop court', 'to wear high-waters', 'f', 'humour'], ['être né pour un p\'tit pain', 'être résigné à peu', 'to be born to settle for little', 'f', 'sadness'],
    ['virer une brosse', 'se soûler', 'to get drunk', 'f', 'party'], ['parler à travers son chapeau', 'dire n\'importe quoi', 'to talk out of your hat', 'f', 'disbelief'],
    ['c\'est pas la mer à boire', 'ce n\'est pas si difficile', 'it\'s not that hard', 'n', 'confidence'], ['se faire passer un sapin', 'se faire avoir', 'to get scammed', 'f', 'frustration'],
    ['tomber dans les pommes', 's\'évanouir', 'to faint', 'n', 'surprise'], ['avoir les deux pieds dans la même bottine', 'être maladroit', 'to be clumsy', 'f', 'humour'],
    ['être vite sur ses patins', 'réagir rapidement', 'to be quick on your feet', 'f', 'approval'], ['ça prend pas la tête à Papineau', 'ce n\'est pas compliqué', 'it doesn\'t take a genius', 'f', 'sarcasm'],
    ['faire simple', 'avoir l\'air ridicule', 'to look silly', 'f', 'embarrassment'], ['avoir le feu au cul', 'être pressé', 'to be in a big hurry', 'v', 'anxiety'],
    ['se faire brasser la cage', 'se faire secouer', 'to get shaken up', 'f', 'shock'], ['tomber en bas de sa chaise', 'être très surpris', 'to fall off one\'s chair', 'f', 'surprise shock'],
    ['ça m\'a fait un choc', 'ça m\'a choqué', 'it shocked me', 'n', 'shock'], ['perdre la carte', 'perdre la tête', 'to lose it', 'f', 'confusion'],
    ['être mêlé', 'être confus', 'to be mixed up / confused', 'f', 'confusion'], ['j\'comprends pu rien', 'je ne comprends plus rien', 'I don\'t get anything anymore', 'f', 'confusion uncertainty'],
    ['ça me rentre pas dans la tête', 'je n\'arrive pas à y croire', 'I can\'t get my head around it', 'f', 'disbelief shock'], ['j\'ai la tête qui tourne', 'j\'ai le vertige', 'my head is spinning', 'n', 'shock confusion']
  ]
};

/** France's French a Québécois kid would never say, and what he'd say instead (beyond Pat's original list) */
export const FRANCE_TO_QC: Array<[RegExp, string]> = [
  [/\bouais\b/gi, 'ouin'], [/\bmon pote\b/gi, 'mon chum'], [/\bmes potes\b/gi, 'mes chums'], [/\bmecs?\b/gi, 'gars'], [/\bmeufs?\b/gi, 'fille'],
  [/\bbagnole\b/gi, 'char'], [/\bvachement\b/gi, 'full'], [/\bkiffer\b/gi, 'tripper'], [/\bje kiffe\b/gi, 'je trippe'], [/\bchelou\b/gi, 'weird'],
  [/\bfringues\b/gi, 'linge'], [/\bc'est ouf\b/gi, "c'est fou"], [/\bboulot\b/gi, 'job'], [/\bbouquin\b/gi, 'livre'], [/\bflic\b/gi, 'police'],
  [/\bportable\b(?! de)/gi, 'cell'], [/\bweek-end\b/gi, 'fin de semaine'], [/\bsympa\b/gi, 'cool'], [/\bputain\b/gi, 'tabarnak'], [/\bmerde\b/gi, 'marde'],
  [/\bun max\b/gi, 'en masse'], [/\bgrave\b(?= (?:bien|bon|cool|drôle))/gi, 'full'], [/\bdéjeuner\b(?= (?:à|vers) midi)/gi, 'dîner'], [/\bmobile\b/gi, 'cell'],
  [/\btu (?:d[ée]connes?)\b/gi, 'tu niaises'], [/\bd[ée]conner\b/gi, 'niaiser'], [/\bc'est kif\b/gi, "c'est nice"], [/\bkif\b/gi, 'nice'], [/\bkiffes?\b/gi, 'trippes'], [/\btu kiffes\b/gi, 'tu trippes'], [/\btunes?\b/gi, 'toune'], [/\bun coffee\b/gi, 'un café'], [/\bgrave\b(?=[.!?\s]*$)/gi, 'full'], [/\bmeuf\b/gi, 'fille'], [/\bwesh\b/gi, 'yo'], [/\bfrère\b(?=[.!?,\s]*$)/gi, 'man'], [/\bça marche\b/gi, 'parfait'], [/\bnickel\b/gi, 'parfait'],
  [/(?<![\p{L}])oh là là(?![\p{L}])/giu, 'ayoye'], [/\bmon ami\b/gi, 'mon chum'], [/\bmon pauvre\b/gi, 'mon gars'], [/(?<![\p{L}])était-ce(?![\p{L}])/giu, "c'était"], [/\bn'est-ce pas\b/gi, 'hein'], [/\bd'accord\b/gi, 'correct'], [/\bpas de chance\b/gi, 'pas chanceux'], [/\bdonc\s*\?/gi, '?'], [/\bça roule\b/gi, 'ça va'],
  [/\bouah\b/gi, 'wow'], [/\bc'est génial\b/gi, "c'est malade"], [/\bon s'en fout\b/gi, "on s'en câlisse"], [/\bje m'en fous\b/gi, "j'm'en câlisse"],
  [/\bc'est nul\b/gi, "c'est poche"], [/\bje suis crevé\b/gi, 'chu brûlé'], [/\bt'inquiète\b/gi, "fais-toi-z'en pas"], [/\bcarrément\b/gi, 'complètement']
];
