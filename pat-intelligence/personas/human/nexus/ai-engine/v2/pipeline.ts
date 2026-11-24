// Nexus v2 pipeline (2026-10-05): route -> gather what that specialist needs -> generate with the specialist's own
// instructions and settings -> the specialist's own cleanup -> repeat guard. Turned on per request by
// settings.routerVersion === 'v2' (server.ts: NEXUS_ROUTER env, or the test bank's override).
// Safety checks, teaching, hex colours and links run BEFORE this in reasoningEngine.ts, exactly as in v1.

import * as localLlmClient from '../localLlmClient';
import type { AISettings, ThoughtStep } from '../../types';
import { routeMessage, type Route } from './router';
import { planTurn, clarifyTurn, fallbackFor } from './orchestrator';
import { dailyLifeNote, DAY_RE, BARCA_NEXT_RE, barcaFixturesNote } from './dailyLife';
import { slangNote } from './slang';
import { followUpNote } from './continuity';
import { opinionNote } from './opinions';
import { AI_ASK_RE, wantsOneWord, cutToOneWord, ONE_WORD_NOTE, isAck, ACK_NOTE, ackEmoji, ackWantsEmoji, emojiRequest, isBareCall, BARE_CALL_NOTE, bareCallFallback, W_RE, wReply } from './texting';
import { loreNote } from './lore';
import { lineBankNote, markBankUsed } from './lineBank';
import { FELIX_PEOPLE, felixPeopleNote, felixWhoIsTalking, felixListBanned } from './felix';
import { SPECIALISTS, VIDEO_SUBS, type Specialist, type SpecialistId, type VideoKind } from './specialists';
import { chatMeaningHints, isRepeat, isEchoReply, SAD_RE, overusedPhrases, FACT_CLAIM_RE } from '../rules/messageMode';
import { finalizeSpecialistReply, hasContextLeak, stripCrudeAside } from '../rules/postProcess';
import { isFormalDraftRequest, buildMoodUserPreamble } from '../rules/promptBuilder';
import { containsSlurOrHateSpeech } from '../swearEngine';
import { CANADIAN_RETAIL_DOMAINS, expandStickCounts, getPriceNote, isPriceQuestion } from '../priceTracker';
import { searchTavilyDirect } from '../tavilySearch';
import { trySolveMath } from '../mathSolver';
import { fxNote, fxNoteEur, getUsdToCad } from '../fx';
import { isPartnershipMessage, partnershipTurn } from './partnership';
import { isPartnershipWriting, contextNotes, urlSearchQuery, THREATENS_NEXUS_RE, lastInsistedClaim, pushBack } from './routerEngine';
import { roomSummaryNote, readRoom, burstNote, burstParts as burstPartsOf } from './roomEngine';
import { wikiBrief } from './wikiBrief';
import { readDebate, debateNote, takesSide, leanOf, mustPick } from './debateEngine';
import { sarcasmFor, sarcasmNote, acceptsSarcasticPraise, readSarcasm } from './sarcasmEngine';
import { readObligation, obligationNote, answersObligation, contradictsItself } from './yesNoEngine';
import { readCorrection, correctionNote, handlesCorrection, noteOwnership, lastOwnership } from './correctionEngine';
import { imageNote, genericImageReply, missesKnownName } from './visionPrompt';
import { readingNote, readableEmojis, stretchedWords } from './textNormalize';
import { f1Note, f1IsLive } from './f1Engine';
import { aliasNote } from './aliasEngine';
import { naiveNow, naiveNote, showsDisbelief } from './naiveEngine';
import { isPickExchange, FLIPS_RE } from './rethinkEngine';
import { noteReply, repeatNote, repeatIssue, overuse } from './repeatEngine';
import { timeNote } from './timeEngine';
import { loadMatchMemory, barcaNote, trashesBarca, deniesBarca, MESSI_VS_RE, MATCH_FACT_Q_RE, playersIn, barcaChatRoute, givesReason } from './barcaEngine';
import { writingBrief, stripWritingLabels, craftNote, aiPhrases, inventedNumbers, writingKind, missingNumbers, polishDraft } from './writingEngine';
import { applyStaffPolicy } from './staffEngine';
import { verifiedMaths, fixMathsReply, chatgptBit, bitWorthy } from './mathEngine';
import { questionNote } from './questionEngine';
import { followUpQuery, rememberSearch } from './liveSearchEngine';
import { compatNote } from './pcEngine';
import { chatEngineNote, humanizeChat, roomNote, varyOpener, thinSlang } from './chatEngine';
import { relationshipNote, callbackNote, REMEMBER_ME_RE, rememberMeNote, whosWhoNote, hiCallbackNote, offNote } from './relationshipEngine';
import { recordClaims, diaryNote } from './selfDiary';
import { recordStances, stanceNote } from './stances';
import { copiesBankLine } from './lineBank';
import { openModeSpecialist } from './openModeJudge';
import { dialectFor, spanishScore, markSpanish, recentlySpanish, spanishNote, fixDialect, englishLeak, SPANISH_TEMPLATE_RE, type Dialect } from './spanishEngine';
import { blendedStyle, sampleTarget, styleTargetNote, applyStyle, type StyleTarget } from './styleEngine';
import { peeveIssue, secretIssue, peeveNote, secretNote, asksBeers, beerNote, tooFewBeers, grudgeNote, weekdayNote, weatherNote, batteryNote, roastScoreNote, phaseNote, scoreRound, noteHisReply, noteTreatment, treatmentFrom, noteRoastSent } from './lifeEngine';
import { groupBait, groupBaitNote, fellForBait, hobbyHorse, topicOfThread, callsNames, actOf, CARES_RE, SHARED_ACTS, HOSTILE_RE, humanNote, humanIssue, trimDangling, namesOnly, isStatusAnswer, isAskBack, dropAskBack, addressedToSomeoneElse, humanMaths, humanTrivia, fixSetBits , touchesSubject } from './humanEngine';
import { codeIntent, CODE_INTENT_NOTE } from './codingEngine';
import { begMoment, begNote, begLines, begAllowed, noteBeg } from './begEngine';
import { moodLine } from './moodEngine';
import { threadNote } from './threadEngine';
import { momentNote, rememberMoment } from './serverMemory';
import { emotionMoment, emotionNote, emotionIssue, rememberEmotion, noteFeeling, lingeringNote } from './emotionEngine';
import { needsSupport as needsSupportE } from './supportEngine';
import { saysTheyreSerious, isLowStakesSetback, wompWompPlan, ensureWomp, SERIOUS_NOW_NOTE, inCrisis, staysInSupport, supportIssue, rememberSupport, recentSupportOpeners } from './supportEngine';
import { noteTurn, getState } from './conversationState';
import { isRethinkRequest, lastExchange, rethinkSpecialist, rethinkPrompt, rethinkOutcome, RETHINK_RETRY_NOTE, type Exchange } from './rethinkEngine';
import { formatNameList, nameIdeasBlock } from './names';
import { pickBestComeback } from './roast';
import { ammoFrom, battleActive, classifyHit, noteNonRoast, pickComeback, pickRoasts, planRoast, rankComebacks, rememberComeback, roastHook, roastLines, type RoastPlan } from './roastEngine';
import { footballAmmo, MOVES, movesNote, noteMoveSent } from './roastCraft';
import { HOCKEY_RE, hockeyNote, LEAFS_ROAST_NOTE, PRO_LEAFS_RE } from './nhlEngine';
import { judgeBest, makesSense, OFF_TOPIC_ISSUE_RE, chatCandidates, greetingRead, pivotsToSmallTalk, toneRead, betraysBarca, reallyHurting } from './judge';
// A short line in an ongoing chat: the model reads whether it answers his "hru", is a greeting, or is about the topic ("ok" after
// PS5 advice is the topic, not "I'm ok"). Cached, ~0.1-0.2 s, only for ≤6 words with something he said above.
const readGreet = (s: string, thread = '') => (s.trim() && s.trim().split(/\s+/).length <= 6 && /^You:\s*\S/m.test(thread) ? greetingRead(s, thread).catch(() => null) : Promise.resolve(null));
import { sportsFacts } from './sports';
import { bitsToBytes, disassembleBits, disassemblyNote, TRANSLATE_BINARY_RE } from './disasm';
import { runPythonSandboxed, pythonBlock, WANTS_RESULT_RE } from './sandbox';
import { effectiveDials, toneLine, chatTokenCap } from './personality';
import { factsBlock, relevantFacts } from '../memory/memoryFacts';
import { personaFacts, FULL_IDENTITY_RE, fullIdentityCard } from './persona';
import { canadaGuides, canadaNote, CANADA_WORD_SWAPS } from './canada';
import { morseConversation, morseNote, morseReply, morseTask, withMorse } from './morse';
import { OBJECT_FR_RE, OBJECT_PL_RE, OBJECT_DE_RE, AT_LEAST_CRUTCH_RE, INSIST_FR_RE, INSIST_PL_RE, INSIST_DE_RE, DENIAL_FR_PL_RE, DENIAL_DE_RE } from './roastLang';
import { identifyProgram, binaryNote, binaryProgramBlock, binaryProgramNote, expectedBinary, fixBinary, numberConversionNote, pickBinaryProgram } from './binary';
import { checkCode, codeReference, detectCodeLang, extractCodeBlocks, LANG_LABEL, type CodeLang } from './codeTools';
import { countDistinctPartners, isBodyCountQuestion } from '../rules/bodyCount';

// Helpers that live inside reasoningEngine.ts (they use its private state), handed in by the caller.
export interface V2Deps {
  threadText: string; // "Them: ... / You: ..." last exchanges with this person, or ""
  oneShot?: boolean; // (Félix's one rewrite) no extra redo passes inside: the problems are already named
  factsNote: string; // what they already told him in this chat (game, plans, names), or ""
  recentLines: string[]; // his own recent replies to this person
  findFacts: (query: string) => Promise<{ text: string; topScore: number; titles: string[] }>;
  shouldSearchWeb: (query: string, topScore: number) => string | false; // reason or false
  aboutHisLife?: (text: string) => boolean; // (Félix) the message is about someone in his own life: chat, never a search
  webQuery: (query: string, reason: string) => string;
  budgetNote: (text: string) => string;
  pcFacts: (text: string, wantsBuild: boolean) => string;
}

export interface V2Result {
  content: string;
  route: Route;
  sources: string[];
}

// ---- languages and images ---------------------------------------------------------------------------
// French (Québécois) and Polish go through the same specialists: the instructions stay in English (stable prompt cache),
// and a short note in THEIR language at the end of the message — the strongest slot for a small model — sets the language.
export type Lang = 'en' | 'fr' | 'pl' | 'de' | 'es';
export function langOf(text: string): Lang {
  // Letters only Polish uses (2026-10-11: "tu się zgadzam w 100 procentach" was answered in French).
  // Portuguese / Spanish have no language mode: no forced language note, his identity says "same language as them"
  // (2026-10-12: a Portuguese partnership post was reviewed in French because of "ç", Spanish was read as Polish).
  // Spanish has its own mode (2026-10-13: "entonces quién es el GOAT" was answered in Québécois French).
  // "es el / es la / eres un…": Spanish even in a 4-word message ("Messi es el GOAT" was read as German).
  const spanishPair = (text.match(/(?<![\p{L}'’])(?:es\s+(?:el|la|un|una|muy|mi|tu|mejor|peor)|eres\s+(?:un|una|el|la|muy)|soy\s+(?:un|una|el|la|muy))(?![\p{L}])/giu) || []).length * 2;
  // (Mexican street words too — 2026-10-26 night: "Vete a la verga", "alv carnal" were answered in English)
  const spanish = (text.match(/(?<![\p{L}])(?:qué|quién|quien|cómo|cuál|cuándo|dónde|entonces|vete|verga|pendej[oa]s?|cabr[oó]n|chinga\w*|alv|carnal|wey|güey|mam[oó]n|pinche|culer[oa]|no\s+mames|neta|chido|órale|orale|cállate|callate|calmate|cálmate|madre|padre|mamá|papá|hermano|tan|fea|feo|mierda|hijo|tu\s+vieja|eres|estoy|tengo|hacer|hace|funciona|piensas|piensa|opinas|sabes|tienes|quieres|gusta|dime|hablas|hablar|del|eres|soy|puto|puta|pendejo|coño|joder|cabrón|gilipollas|hostia|mierda|pasa|porque|también|gracias|hola|usted|tengo|quiero|pero|muy|año|gana|cree|crees|eres|estás|está|hablas|español|amigo|amiga|vamos|jugar|mejor|peor|nada|bueno|vale|tío|güey|pues|ahora|siempre|nunca)(?![\p{L}])/giu) || []).length;
  // á / í / ó / ú are Spanish (French writes à, î, ô, û) — "cómo funciona la fotosíntesis" was answered in joual.
  const spanishAccent = /[áíóú]/i.test(text) || /\p{L}+[éáíú]\p{L}{0,3}(?:me|te|lo|la|nos)(?![\p{L}])/iu.test(text) ? 2 : 0;
  // (Polish writes ó too — "a lubisz chłopaków?" was read as Spanish: Polish letters rule Spanish out.)
  if (!/[ąęłśźżćń]/i.test(text) && (/[ñ¿¡]/.test(text) || spanish + spanishPair + spanishAccent >= 2 || spanishScore(text) >= 2) && !/ção|ções|[ãõ]|(?<![\p{L}])(?:não|você|muito|obrigad[oa]|tudo)(?![\p{L}])/iu.test(text)) return 'es';
  const iberian = (text.match(/(?<![\p{L}])(?:não|você|vocês|uma|nossa|nosso|muito|obrigad[oa]|tudo|servidor|comunidade|venha|hola|cómo|como\s+estás|están|estás|gracias|amigos|vamos|jugar|también|usted|tengo|quiero|pero|muy)(?![\p{L}])/giu) || []).length;
  if (/ção|ções|[ãõñ¿¡]/i.test(text) || iberian >= 2) return 'en';
  // an English sentence around a Polish name ("do u like Lech Poznań?", "what do u think of Łódź") is English (2026-10-25 hunt)
  const enAround = (text.match(/(?<![\p{L}])(?:do|does|did|u|you|ur|your|like|what|who|think|of|is|are|the|about|how|best|bro|gng|lol|whats|rate|better|than|vs|or)(?![\p{L}])/giu) || []).length;
  if (/[ąęłśźżćń]/i.test(text) && enAround >= 2) return 'en';
  // "tu du du du (max verstappen)" is the chant, not French
  if (/(?<![\p{L}])(?:du\s+){2,}du(?![\p{L}])/iu.test(text)) return 'en';
  if (/[ąęłśźżćń]/i.test(text) && !/[äöüß]/i.test(text)) return 'pl';
  // "sie" is German AND Polish "się" typed without its accent: with clear German words around it, it's German
  // ("deine mutter ist so fett, sie hat ihr eigenes wetter" was answered in Polish, 2026-10-12).
  if (!/[ąęłśźżćń]/i.test(text) && (text.match(/(?<![\p{L}])(?:ist|deine?|du|ich|und|nicht|das|der|ein|eine|hat|bist|mich|dich|mein|so|auch|aber|wie|was)(?![\p{L}])/giu) || []).length >= 2 && localLlmClient.looksGerman(text)) return 'de';
  // Québécois slang the word lists miss ("ta yeule", "mange d'la marde", "ferme ta gueule" were read as English).
  if (/(?<![\p{L}])(?:ta\s+(?:yeule|gueule|mère)|ferme\s+ta|mange\s+d['’]?\s*la|va\s+chier|t['’]es|chu|chui|tabarna[kc]|câlisse|calisse|ostie|esti|crisse|marde|niaiseux|épais|tarla|décâlisse|toé|moé|pis\s+toi)(?![\p{L}])/iu.test(text)) return 'fr';
  // Short Québécois / French with plain function words ("Je sais gros") is French even without accents (2026-10-21 log: answered in English)
  const enWords = (text.match(/(?<![\p{L}])(?:the|is|are|was|were|you|got|my|your|what|who|how|and|this|that|have|did|can|just|fired|won|lost|he|she|they|to|from|of|in|at|by|with|for|than|then|has|had|do|does|will|would|could|should|minutes?|hours?|days?|flights?|there|here|about|really|because|no|yes|it|its|it's|on)(?![\p{L}])/giu) || []).length;
  const frStrong = (text.match(/(?<![\p{L}])(?:je|j['’]|tu|t['’]es|nous|vous|ils|elles|c['’]est|ça|pas|pour|dans|avec|mais|oui|non|merci|bonjour|salut|gros|mon|ma|mes|ton|ta|tes|sais|suis|fais|veux|peux|vais|faut|pis|ben|là|toé|moé)(?![\p{L}])/giu) || []).length;
  if (frStrong >= 2 && enWords < 2) return 'fr';
  // Plain English around a foreign name stays English ("Henry van der vegt got fired" was answered in German).
  if (enWords >= 2 && frStrong < 2) return 'en';
  // A short line needs TWO signs of German / French, not one shared word (2026-10-20 log: "Bin chicken" → "verfickter ibis
  // alter", "Tag jerry jon jacobs" → German, "Kim jong un" → "Tabarnak c'est pas du football").
  if (text.trim().split(/\s+/).length <= 4) {
    const de = (text.match(/(?<![\p{L}])(?:ich|bin|du|bist|ist|und|nicht|das|der|die|ein|eine|einen|guten|tag|morgen|abend|nacht|danke|bitte|wie|geht|es|dir|mir|mein|meine|nein|ja|sehr|gut|alter|digga|bruder|scheiße|scheisse|gurke|was|wer|wo|warum|hallo|tschüss|mutter|fick|dich)(?![\p{L}])|[äöüß]/giu) || []).length;
    const fr = (text.match(/(?<![\p{L}])(?:je|tu|t['’]es|un|une|le|la|les|des|du|de|merci|beaucoup|chu|chui|ça|ca|est|pas|oui|non|mon|ma|bonjour|salut|bonsoir|bonne|nuit|toi|moi|quoi|pourquoi|comment|allo|cv|stp|svp|tabarnak|câlisse|ostie|cornichon|mère|gars)(?![\p{L}])|[éèêàçâîôûœ]/giu) || []).length;
    if (localLlmClient.looksPolish(text)) return 'pl';
    if (de >= 2 && localLlmClient.looksGerman(text)) return 'de';
    if (fr >= 2 && localLlmClient.looksFrench(text)) return 'fr';
    return 'en';
  }
  return localLlmClient.looksPolish(text) ? 'pl' : localLlmClient.looksGerman(text) ? 'de' : localLlmClient.looksFrench(text) ? 'fr' : 'en';
}
// The post-processing and roast helpers know en/fr/pl/de; Spanish uses the English rules there (its language note does the rest).
export const baseLang = (l: Lang): 'en' | 'fr' | 'pl' | 'de' => (l === 'es' ? 'en' : l);
export const LANG_NOTE: Record<Lang, string> = {
  en: '',
  fr: "\n\n(LANGUE : réponds UNIQUEMENT en français québécois (joual), comme un gars de 19 ans de Montréal qui texte un ami — pas en anglais, pas en français de France (jamais ouais, mec, pote, putain, merde). Tu parles de TOI au « je » (j'suis, j'écoute, chu) — « tu », c'est l'autre. Les sacres : suis la note sur les sacres (souvent aucun), jamais une rafale. Pas de slang anglais (gng, ngl, bro) — en québécois : man, mon gars, le gros. Même longueur et mêmes règles que plus haut : réponds à ce qu'il/elle vient de dire, en peu de mots. N'invente pas de mots.)",
  de: '\n\n(SPRACHE: Antworte NUR auf Deutsch — lockeres, modernes Deutsch wie ein Jugendlicher auf Discord: du (nie Sie, außer in einem formellen Entwurf), Umgangssprache und Jugendsprache wo es passt (Digga, Alter, Bruder, krass, safe, lost, Ehrenmann, cringe, wallah). Fluche natürlich IM Satz (Scheiße, verdammt, verfickt, Arschloch, Fick dich bei Beleidigungen) — nie eine Fluchkette am Anfang, keine Beleidigungen gegen Gruppen. Richtige Grammatik, Fälle und Endungen, keine erfundenen Wörter, kein Englisch dazwischen außer üblichen Anglizismen — vor allem KEIN englischer Slang (gng, ngl, bro) und kein Französisch, das ist nur für andere Sprachen; auf Deutsch heißt das: müde/platt, Digga/Bruder/Alter, oder?, verdammt, Wichser. Gleiche Länge und Regeln wie oben; Fakten, Code und Zahlen genauso genau.)',
  es: '\n\n(IDIOMA: responde SOLO en español, natural y correcto, como un chaval en Discord — tú, nunca usted. Maldice dentro de las frases (joder, coño, hostia, me cago en…), nunca una ráfaga al principio; insultos (gilipollas, cabrón, pendejo) SOLO a quien te insulta — nunca a Messi, al Barça ni a alguien que está de acuerdo contigo. Messi es TU GOAT y el Barça TU club: si alguien dice que Messi es el GOAT, le das la razón con ganas. Habla como ellos: España (tío, joder, me la suda, flipar), México (güey, no mames, qué pedo, chido), Argentina (boludo, che, posta, re, aguante). NADA de slang inglés (gng, ngl, bro) ni francés — en español: tío, bro, crack, colega. Misma longitud y reglas que arriba; datos, código y números igual de exactos.)',
  pl: '\n\n(JĘZYK: odpowiadaj WYŁĄCZNIE po polsku, naturalnie i poprawnie — pilnuj końcówek, nie wymyślaj słów. Przeklinaj naturalnie w środku zdań (kurwa, chuj, cholera, pierdolić), nigdy serią na początku. ŻADNEGO angielskiego slangu (gng, ngl, bro) — po polsku: ziom, stary, mordo, byku. Ciepło do kogoś miłego, obrażasz tylko gdy ktoś cię obraża. Ta sama długość i zasady co wyżej.)',
};

// server.ts folds an image's description into the message ("...\n\n[Attached image shows: X]" or "React to this image: X").
// The router must see only what the person wrote; the specialist gets the image as something it saw.
export function splitImage(prompt: string): { text: string; image: string | null; kind?: 'image' | 'video' } {
  const attached = prompt.match(/^([\s\S]*?)\n\n\[Attached (image|video) shows: ([\s\S]+)\]\s*$/);
  if (attached) return { text: attached[1].trim(), image: attached[3].trim(), kind: attached[2] as 'image' | 'video' };
  const react = prompt.match(/^React to this (image|video): ([\s\S]+)$/);
  if (react) return { text: '', image: react[2].trim(), kind: react[1] as 'image' | 'video' };
  return { text: prompt, image: null };
}

const nowLine = () =>
  `Right now it is ${new Date().toLocaleString('en-CA', { timeZone: 'America/Toronto', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })} in Quebec (Eastern time).`;

const said = (prompt: string) =>
  prompt.replace(/^\s*(?:(?:hey+|yo+|ok(?:ay)?)[\s,]+)?nexus\b[\s,:!?-]*/i, '').replace(/[\s,]+nexus[\s!?.,]*$/i, '').trim() || prompt;

function avoidNote(recent: string[]): string {
  return recent.length ? `\nDon't repeat your recent lines: ${recent.slice(-5).map((r) => `"${r.slice(0, 110)}"`).join(' | ')}` : '';
}

// The TMI asides he used lately (across everyone), so they don't come back word for word.
const ASIDE_RE = /\(([^)]{8,120})\)|\b((?:im|i'?m|rn i'?m|just|currently|atm)\b[^.!?]{0,40}\b(?:naked|apartment|goon\w*|stomach|boxers|bed|duvet|toilet|loo|fart\w*|piss|patrick|ice cream|microwave|cat hair)\b[^.!?]{0,40})/gi;
export function recentAsides(recent: string[]): string[] {
  const out: string[] = [];
  for (const line of recent) for (const m of line.matchAll(ASIDE_RE)) out.push((m[1] || m[2] || '').trim());
  return [...new Set(out.filter(Boolean))].slice(-8);
}

// "nexus say i love pizza" / "say “i am shit”" -> the words to say, or null.
export function sayRequest(prompt: string): string | null {
  const m = said(prompt).match(/^(?:(?:can|could|will)\s+(?:you|u)\s+)?say\s+[“"']?(.+?)[”"']?\s*$/i);
  // "say something canadian / funny / in french" asks for something, not those words (2026-10-26: "something canadian smth canadian")
  if (m && !/["“'”]/.test(said(prompt)) && /^(?:something|smth|sth|somethin'?|anything|a\s+(?:joke|word|line|sentence|thing))\b/i.test(m[1].trim())) return null;
  return m && m[1].length <= 200 ? m[1].trim() : null;
}

// Patrick (2026-10-05): emojis on most lines are good ("the first try was good with the emojis"), but never 💅.
// A translation is copy-paste ready: an intro the model adds anyway ("damn, here's the goddamn translation:",
// "the translation for "X" is:") and the quotes around the result are cut.
export function cleanTranslation(reply: string): string {
  // The <<< >>> markers from the translation job, wherever the model left them, and markdown headings back on their own line.
  let t = reply.replace(/^\s*(?:<<<|>>>)\s*$/gm, '').replace(/[ \t]+(#{1,3}\s)/g, '\n\n$1').replace(/\n{3,}/g, '\n\n').trim();
  // The translation quoted inside commentary ('... here's the german: "Hallo, wie geht es dir?". u absolute ...'):
  // keep the quoted part when it is most of the useful text.
  const quoted = [...t.matchAll(/["“„«]([^"”“»]{8,})["”“»]/g)].map((m) => m[1].trim()).sort((a, b) => b.length - a.length)[0];
  if (quoted && quoted.length >= 0.1 * t.length && /\b(?:here'?s|translat\w*|in\s+[a-z]+:|knobhead|shit|fuck|basic)\b/i.test(t.replace(quoted, ''))) return quoted;
  const intro = t.match(/^[\s\S]{0,240}?(?:translat\w*|übersetzung|traduction|tłumaczenie|here(?:'?s|\s+is)\s+(?:the|it|ur|your)\b[^:\n]{0,30}|here\s+(?:it\s+is|u\s+go|you\s+go)|voici|hier\s+ist)[^:\n]{0,120}:\s*/i);
  if (intro && intro[0].length < t.length - 2) t = t.slice(intro[0].length);
  t = t.replace(/^["“„«']\s*|\s*["”“»']\s*$/g, '').trim();
  return t || reply.trim();
}

// Which video sub-persona: keywords in what's seen and said (the analysis) and in their question. Scores per kind;
// the question counts double (\"rate my edit\" is an edit even if the clip shows a game).
const VIDEO_KIND_CUES: Array<[VideoKind, RegExp]> = [
  ['gaming', /\b(?:fortnite|valorant|minecraft|roblox|call\s+of\s+duty|cod|warzone|apex|gta|fifa|ea\s+fc|league\s+of\s+legends|lol\s+match|cs2|csgo|counter[-\s]?strike|overwatch|rocket\s+league|gameplay|game\s?play|kills?|victory\s+royale|clutch|headshot|respawn|lobby|ranked|controller|keyboard\s+and\s+mouse|hud|health\s+bar|minimap|crosshair|video\s+game|gaming)\b/i],
  ['football', /\b(?:football|soccer|goal|goalkeeper|keeper|penalty|free\s+kick|corner|offside|dribbl\w*|striker|midfield\w*|defender|referee|stadium|pitch|la\s+liga|premier\s+league|champions\s+league|barça|barca|barcelona|real\s+madrid|messi|ronaldo|yamal|pedri|mbapp[eé]|lewandowski|jersey|kit|nba|basketball|dunk|hockey|tennis|f1|formula\s+1)\b/i],
  ['tutorial', /\b(?:tutorial|how\s+to|step\s+\d|first\s+(?:we|you)|install\w*|motherboard|gpu|graphics\s+card|cpu|ram|psu|thermal\s+paste|cable\s+management|pc\s+build|setup|settings|code|coding|terminal|screwdriver|repair|guide|explain\w*\s+how)\b/i],
  ['music', /\b(?:song|music|lyrics?|singing|singer|rap|rapper|beat|bass\s+drop|dj|concert|edit|montage|amv|transition\w*|velocity|phonk|remix|music\s+video|chorus|verse)\b|♪|🎵/i],
  ['meme', /\b(?:meme|funny|prank|fail|lmao|lol|skit|brainrot|skibidi|sigma|rizz|cringe|reaction|laughing|joke|troll)\b|😂|🤣|💀/i],
  ['talk', /\b(?:podcast|interview|vlog|news|breaking|report\w*|announc\w*|story\s*time|today\s+i|i\s+think|in\s+my\s+opinion|talking\s+(?:to|about)|speech|press\s+conference|microphone|talking\s+head)\b/i],
  ['food', /\b(?:recipe|cooking|cook|chef|kitchen|oven|pan|fry|frying|bake|baking|ingredients?|dish|meal|burger|pizza|pasta|sauce|mcdonald'?s|kfc|poutine|taste\s+test|mukbang)\b/i],
];
export function pickVideoKind(analysis: string, question: string): VideoKind {
  const score = new Map<VideoKind, number>();
  for (const [kind, re] of VIDEO_KIND_CUES) {
    const g = new RegExp(re.source, 'gi');
    const inVideo = (analysis.match(g) || []).length;
    const inQuestion = (question.match(g) || []).length;
    if (inVideo + inQuestion) score.set(kind, inVideo + 2 * inQuestion);
  }
  const best = [...score].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 2 ? best[0] : best && best[1] === 1 && question ? best[0] : 'general';
}

// Patrick (2026-10-05): "I don't like how he says something after (he puts things like these around the rest of his
// message)" -> a chat reply never ends with a bracketed add-on; the joke belongs in the reply itself.
export function dropTrailingAside(reply: string): string {
  const out = reply.replace(/\s*[([][^)\]]*[a-z]{3}[^)\]]*[)\]]\s*([.!?…]*)\s*$/i, '$1').trim();
  return out.length >= 2 ? out : reply;
}

// Patrick, later the same day: "he is using too much emojis, limit him to 1" -> at most ONE emoji per reply (the first
// one is kept), outside code blocks.
const EMOJI_RE = /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;
// An emoji glued between two words ("shit💀bro") left them glued when it was dropped ("shitbro", 2026-10-12): spaces go
// around it first, so removing it leaves "shit bro".
// (A lookbehind on an emoji silently fails in Bun, so the emoji is captured instead.)
// A half-removed emoji leaves its invisible glue behind ("Rip" → "😮‍" — the 💨 of 😮‍💨 went, the joiner stayed; 2026-10-25 hunt)
export const dropOrphanJoiners = (text: string) => text.replace(/(^|[^\p{Extended_Pictographic}\uFE0F\u{1F3FB}-\u{1F3FF}])[\u200D\uFE0F]+/gu, '$1').replace(/\u200D+(?!\p{Extended_Pictographic})/gu, '');
export const unglueEmoji = (text: string) =>
  text.replace(/([\p{L}\p{N}])(\p{Extended_Pictographic})/gu, '$1 $2').replace(/(\p{Extended_Pictographic}\uFE0F?)(?=[\p{L}\p{N}])/gu, '$1 ');

export function dropBannedEmoji(reply: string): string {
  reply = /```/.test(reply) ? reply : unglueEmoji(reply);
  const limit = (raw: string) => {
    let kept = false;
    // A leading emoji moves to the end of the first sentence (before an aside); [aside] becomes (aside); an aside that
    // talks about the instruction itself ("smth gross for tmi") is dropped.
    let text = raw.replace(/\[([^\]]{3,160})\]/g, '($1)').replace(/\(\s*<([^>]{2,160})>\s*\)/g, '($1)').replace(/\s*\((?=[^)]*\b(?:tmi|aside|smth gross|something gross)\b)[^)]*\)/gi, '');
    const lead = text.match(/^((?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*)+)(\S[\s\S]*)$/u);
    if (lead) {
      const emoji = lead[1].trim();
      const rest = lead[2];
      const paren = rest.search(/\s*\(/);
      text = paren > 0 ? `${rest.slice(0, paren).replace(/[.!]$/, '')} ${emoji}${rest.slice(paren)}` : `${rest.replace(/[.!]$/, '')} ${emoji}`;
    }
    return text
      .replace(/💅\uFE0F?/gu, '')
      .replace(EMOJI_RE, (e) => (kept ? '' : ((kept = true), e)))
      .replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([.!?,])/g, '$1')
      .trim();
  };
  if (!EMOJI_RE.test(reply) && !reply.includes('💅')) return dropOrphanJoiners(reply);
  EMOJI_RE.lastIndex = 0;
  let keptInCode = false;
  const out = /```/.test(reply)
    ? reply
        .split(/(```[\s\S]*?(?:```|$))/)
        .map((part) => (part.startsWith('```') ? part : part.replace(/💅\uFE0F?/gu, '').replace(EMOJI_RE, (e) => (keptInCode ? '' : ((keptInCode = true), e)))))
        .join('')
    : limit(reply);
  return dropOrphanJoiners(out) || '😏';
}

// Swears are written in full (2026-10-11, Patrick: "he started censoring swear words, f*ck"): a masked word that
// matches exactly one swear of the same length gets its letters back.
const SWEARS = ['fuck', 'fucking', 'fuckin', 'fucked', 'fucker', 'fucks', 'motherfucker', 'shit', 'shitty', 'shits', 'bitch', 'bitches', 'asshole', 'ass', 'arse', 'arsehole', 'damn', 'cunt', 'dick', 'bastard', 'piss', 'pissed', 'crap', 'bollocks', 'wanker', 'twat', 'prick', 'goddamn', 'hell', 'dumbass', 'bullshit'];
export function uncensorSwears(text: string): string {
  // ("f\\*ckin": a markdown-escaped star hid the censored word, 2026-10-13.)
  return text.replace(/([a-z])\\([*#@$])/gi, '$1$2').replace(/\b[a-z]*[*#@$]+[a-z*#@$]*\b|\b[a-z]+[*#@$]+(?=\s|$|[.!?,])/gi, (tok) => {
    if (!/[a-z]/i.test(tok) || tok.length < 3) return tok;
    const re = new RegExp(`^${tok.replace(/[*#@$]/g, '.').toLowerCase()}$`);
    const hits = SWEARS.filter((w) => w.length === tok.length && re.test(w));
    if (hits.length !== 1) return tok;
    const w = hits[0];
    return tok === tok.toUpperCase() ? w.toUpperCase() : tok[0] === tok[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;
  });
}

// Emojis like a real person (2026-10-11, Patrick: "he uses emojis in everything and a lot of the time it is just 🙄 —
// only the skull and sob, sometimes others, not on every single message"): only 💀 / 😭 (🔥 for hype), 😂 becomes 😭,
// anything else goes; and if his last two lines to this person both had an emoji, this one has none.
const ANY_EMOJI_RE = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*/gu;
export function humanEmoji(reply: string, recent: string[]): string {
  if (/```/.test(reply)) return reply;
  let out = unglueEmoji(reply).replace(/[😂🤣]/gu, '😭').replace(ANY_EMOJI_RE, (e) => (/^(?:💀|😭|🔥)/u.test(e) ? e : ''));
  // Never two in a row, and otherwise only about half the time — so most messages have none.
  const last = recent[recent.length - 1];
  if ((last && /\p{Extended_Pictographic}/u.test(last)) || Math.random() < 0.45) out = out.replace(ANY_EMOJI_RE, '');
  return dropOrphanJoiners(out.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.!?,])/g, '$1').trim()) || reply.trim();
}

// He's Canadian — a Montréal guy (Patrick, 2026-10-26: Toronto, then Montréal the same day; Aussie 2026-10-12 → 10-26): Aussie leftovers and British slang the 4B
// model reaches for are swapped for the Canadian word (canada.ts) — single words, never sentences, never in code.
const CANADA_SWAPS: Array<[RegExp, string]> = CANADA_WORD_SWAPS;
// The "im a boii" tic: his AI-question line ("technically yeah, but im a fucking boii") and the "called an object →
// im a boy" rule leaked into everything — "how many beers did you drink" → "fuck heaps mate cuz im a boii gng"
// (2026-10-12). Unless the message is about being an AI / a bot / a boy or girl / called an object, the tag goes.
const BOII_RELEVANT_RE = /\b(?:ai|a\.i\.|bot|robot|chatgpt|human|real\s+person|boy|girl|man|woman|gender|male|female|pickle|potato|object|thing|rock|nugget|toaster|bitch|it)\b/i;
export function dropBoiiTag(reply: string, message: string): string {
  // Never inside code: its space-squeezing destroyed Python indentation in every code answer (2026-10-12).
  if (BOII_RELEVANT_RE.test(message) || /```/.test(reply)) return reply;
  const out = reply
    .replace(/[,;]?\s*(?:(?:cuz|cause|coz|bc|because|since|and|but|tho)\s+)?(?:i'?m|im|i\s+am)\s+(?:just\s+)?(?:a\s+)?(?:fucking\s+|bloody\s+|proper\s+|goddamn\s+|real\s+)*bo+i+s?\b(?:\s+(?:gng|mate|bro|tho|fr))?/gi, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.!?,])/g, '$1')
    .trim();
  return out.split(/\s+/).length >= 2 ? out : reply;
}

// The same insult every reply ("shitbag" in 6 of 7 replies to one person, 2026-10-12): one used in his last few replies
// is swapped for another one (Canadian since 2026-10-26).
const INSULT_POOL = ['goof', 'goofball', 'wasteman', 'bucktee', 'hoser', 'clown', 'bum', 'pylon', 'neek', 'dickhead', 'shitbag', 'prick', 'eediat', 'loser'];
export function varyInsults(text: string, recent: string[]): string {
  const lastFew = recent.slice(-4).join(' ').toLowerCase();
  const usedNow = new Set<string>();
  return text.replace(/\b(shitbag|dickhead|prick|goof|goofball|wasteman|bucktee|hoser|clown|bum|pylon|neek|eediat|loser)\b/gi, (m) => {
    const w = m.toLowerCase();
    if (!new RegExp(`\\b${w}\\b`).test(lastFew) && !usedNow.has(w)) {
      usedNow.add(w);
      return m;
    }
    const pick = INSULT_POOL.filter((x) => !new RegExp(`\\b${x}\\b`).test(lastFew) && !usedNow.has(x) && x !== w);
    const to = pick.length ? pick[Math.floor(Math.random() * pick.length)] : m;
    usedNow.add(to);
    return to;
  });
}

export function canadify(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part) => {
      if (part.startsWith('```')) return part;
      let out = part;
      for (const [re, to] of CANADA_SWAPS)
        out = out.replace(re, (m: string, ...g: unknown[]) => {
          const t = to.replace(/\$(\d)/g, (_, n) => String(g[Number(n) - 1] ?? '')); // "$1 boy" keeps "my" / "his"
          return t && m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? t[0].toUpperCase() + t.slice(1) : t;
        });
      return out.replace(/[ \t]{2,}/g, ' ').replace(/\s+([.!?,])/g, '$1');
    })
    .join('')
    .trim();
}

// On Discord his boyfriend gets pinged when he's mentioned (Patrick, 2026-10-11).
// xAnt2 got his account back (2026-10-18, Patrick): 1427274237470703712. 1007289901785567282 is andrzej1234, someone else.
export const XANT_PING = '<@1427274237470703712>';
// "gng" (= gang) only ADDRESSES someone, like "bro": "wsg gng", "nah gng". The model also used it as a description —
// "im gng more real rn", "ur gng" (2026-10-12, Patrick: "wtf, I'm gang?"). Those uses are dropped.
export function fixGng(reply: string): string {
  if (/```/.test(reply)) return reply;
  return reply
    .replace(/\b(i'?m|i\s+am|ima|imma|ur|you'?re|youre|u\s+r|u\s+are|you\s+are|he'?s|she'?s|it'?s|its|we'?re|they'?re|that'?s|thats|is|are|was|be|so|more|less|real|proper|very)\s+gng\b/gi, '$1')
    .replace(/\bgng\s+(?=(?:more|less|real|realer|better|worse|than|as)\b)/gi, '')
    .replace(/[ \t]{2,}/g, ' ');
}

export function deArse(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part) =>
      part.startsWith('```')
        ? part
        : part
            .replace(/\b(can'?t|cannot|couldn'?t|won'?t)\s+be\s+arsed\b/gi, '$1 be bothered')
            .replace(/\barse(hole|holes|s|y|d)?\b/gi, (m, suf: string | undefined) => {
              const out = suf === 'hole' ? 'asshole' : suf === 'holes' ? 'assholes' : suf === 's' ? 'asses' : suf === 'y' ? 'assy' : suf === 'd' ? 'bothered' : 'ass';
              return m[0] === m[0].toUpperCase() ? out[0].toUpperCase() + out.slice(1) : out;
            })
            .replace(/\b(dumb|smart|lard|fat|lazy|half|kick|hard|bad|jack|tight|wise|sore|big|kiss|candy|sweet|grumpy|cheeky|silly|stupid|dick)arse(s|d)?\b/gi, (_m, pre: string, suf: string | undefined) => `${pre}${suf === 'd' ? 'assed' : suf === 's' ? 'asses' : 'ass'}`)
            // "arseboys", "arsewipe" (2026-10-18 reply log) — not Arsenal / arsenic
            .replace(/\barse(?!nal|nic|n\b)([a-z]{2,})\b/gi, (m, rest: string) => `${m[0] === 'A' ? 'A' : 'a'}ss${rest}`)
    )
    .join('');
}

// "cuz" means because — never a dangling word (Patrick, 2026-10-18: "~1 in 10 replies"). It goes when nothing follows
// it but a filler ("u need admin rights cuz mate", "fair enough cuz.", "cuz bro"), and stays when a reason follows.
const CUZ = String.raw`(?:cuz|coz|cos|cause|'cause|bc)`;
const FILLER = String.raw`(?:mate|bro|bruh|gng|lol|lmao|fr|tho|man|ngl|innit|ya|yeah|aye|frfr|lad|cunt|dude|haha)`;
export function fixCuz(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part) =>
      part.startsWith('```')
        ? part
        : part
            .replace(new RegExp(String.raw`[ \t,]+${CUZ}(?:[ \t,]+${FILLER})*(?=[ \t]*[.!?…]*[ \t]*(?:\p{Extended_Pictographic}\uFE0F?[ \t]*)*(?:\n|$))`, 'giu'), (m) => {
              const f = m.match(new RegExp(String.raw`${FILLER}[ \t,]*$`, 'i'));
              return f ? ` ${f[0].trim()}` : '';
            })
            .replace(new RegExp(String.raw`(^|[.!?]\s+|\n)${CUZ}[ \t,]+(?=${FILLER}\b)`, 'gi'), '$1')
    )
    .join('');
}

// "who made you?" on Discord: his creator gets pinged once (Patrick, 2026-10-18: "Casseurt <@1554657430393196594> made him").
export const CASSEURT_PING = '<@1554657430393196594>';
const CREATOR_Q_RE = /\b(?:who\s+(?:made|created|built|coded|programmed|owns|invented|designed)\s+(?:you|u|nexus)|(?:your|ur)\s+(?:creator|maker|dev|developer|owner))\b/i;
export function pingCreator(reply: string, message: string, onDiscord: boolean): string {
  if (!onDiscord || !CREATOR_Q_RE.test(message) || reply.includes(CASSEURT_PING)) return reply;
  return reply.replace(/\bCasseurt\b/i, (m) => `${m} (${CASSEURT_PING})`);
}

export function pingBoyfriend(reply: string, onDiscord: boolean): string {
  if (!onDiscord || reply.includes(XANT_PING)) return reply;
  // "xant 880" with a space (the model writes it that way sometimes) left "<@…> 880" in replies (2026-10-22 log)
  return reply.replace(/@?\bx\s?ant(?:[\s_-]*880|_?2)?\b/i, XANT_PING).replace(new RegExp(`(${XANT_PING})[\\s_-]*880\\b`, 'g'), '$1');
}

// (Unused since 2026-10-05: Patrick wants emojis on most lines.) Trailing emoji at most every other reply.
const TRAILING_EMOJI_RE = /\s*(?:\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*)+[.!]?$/u;
export function alternateEmoji(reply: string, recent: string[]): string {
  const last = recent[recent.length - 1] || '';
  if (!TRAILING_EMOJI_RE.test(last) || !TRAILING_EMOJI_RE.test(reply)) return reply;
  const stripped = reply.replace(TRAILING_EMOJI_RE, '').trim();
  return stripped.length >= 2 ? stripped : reply;
}

function openersNote(recent: string[]): string {
  const openers = [...new Set(recent.map((l) => (l.toLowerCase().match(/^[a-z']+(?:,\s*[a-z']+)?/) || [''])[0]).filter(Boolean))].slice(-6);
  return openers.length ? `\nDon't start with: ${openers.map((o) => `"${o}"`).join(', ')}.` : '';
}

// ---- what each specialist gets ------------------------------------------------------------------

async function buildSearchContext(prompt: string, lang: Lang = 'en', stateKey?: string): Promise<{ block: string; sources: string[]; searchedFor: string; count: number }> {
  const price = isPriceQuestion(prompt);
  const urlQ = urlSearchQuery(said(prompt)) || followUpQuery(said(prompt), stateKey);
  let q = urlQ || expandStickCounts(said(prompt))
    .replace(/\b(?:can|could|would)\s+(?:you|u)\s+/gi, '')
    .replace(/\b(?:please|pls|plz)\b/gi, '')
    // "tell me informations about the blocus in france rn" → "blocus in france" (+ the date below when it's news).
    .replace(/^\s*(?:(?:can|could)\s+(?:you|u)\s+)?(?:tell\s+me|give\s+me|show\s+me|i\s+want|i\s+need|any|got\s+any)\s+(?:some\s+|the\s+|more\s+)?(?:info(?:s|rmations?)?|news|updates?|details?|the\s+latest|latest|everything)?\s*(?:about|on|of|regarding|for)\s+(?:the\s+)?/i, '')
    .replace(/^\s*(?:tell\s+me\s+about|explain|what'?s|whats|what\s+is)\s+(?:happening|going\s+on)?\s*(?:the\s+)?/i, '')
    .replace(/\s+\b(?:rn|right\s+now|atm|at\s+the\s+moment)\b/gi, '')
    .replace(/\b(?:search|google|look\s*(?:it\s*)?up|look\s+online|check\s+online|browse)\s+(?:the\s+)?(?:web|internet|online|google)?\s*(?:for|about)?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .trim();
  if (price) {
    q = `${q
      .replace(/\b(?:what(?:'s|s|\s+is|\s+are|\s+does|\s+do)?|how\s+much(?:\s+(?:is|are|does|do|would|will|for))?|tell\s+me|check|find|the|a|an|of|for|right\s+now|rn|now|today|currently|cost(?:s|ing)?|price(?:s)?|pricing|msrp)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()} price ${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/Toronto' })}`;
  }
  // Current events get the month, so the results are this week's news, not a 2019 article ("blocus in france").
  else if (q && /\b(?:blocus|bloquons|blockades?|protests?|strikes?|gr[eè]ves?|riots?|manifs?|manifestations?|elections?|war|attacks?|news|happening|going\s+on|latest)\b/i.test(q)) q = `${q} ${new Date().toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/Toronto' })}`;
  q = q.slice(0, 200);
  rememberSearch(stateKey, q);
  // One after the other, the Canadian-store search only when the main one worked: the keyless search tier throttles
  // bursts (HTTP 429 pauses), and two searches at once per price question made that much more likely.
  const main = q ? await searchTavilyDirect(q, 6, { recent: true }) : [];
  const ca = price && q && main.length ? await searchTavilyDirect(`${q} CAD`, 4, { includeDomains: CANADIAN_RETAIL_DOMAINS }) : [];
  const results = [...main, ...ca.filter((c) => !main.some((m) => m.url === c.url))];
  const priceNote = getPriceNote(prompt);
  const block =
    `You just searched the web for "${q}".\n` +
    (results.length ? `LIVE RESULTS:\n${results.map((r, i) => `${i + 1}) ${r.title} — ${r.domain}: ${r.snippet.slice(0, 350)}`).join('\n')}` : 'The live search returned nothing right now. Answer from what you know, say in a few words that you couldn\'t check it live just now, and never make up a price, score or date.') +
    (priceNote ? `\n${priceNote}` : '') +
    `\n${lang === 'de' ? fxNoteEur(await getUsdToCad()) : fxNote(await getUsdToCad())}`;
  return { block, sources: results.slice(0, 3).map((r) => `Web: ${r.title}`), searchedFor: q, count: results.length };
}

function mathsFacts(prompt: string): string {
  const text = said(prompt);
  if (isBodyCountQuestion(text)) {
    const n = countDistinctPartners(text);
    if (n !== null) return `VERIFIED: the body count here is exactly ${n} (different people only; repeats don't add).`;
  }
  // The calculator (mathEngine.ts); the reply is checked against it after it's written.
  const v = verifiedMaths(prompt);
  // ("use the number they gave u" leaked into a reply, 2026-10-19 — the note is private, never talked about)
  if (v) return `(Private — never mention this note, a calculator or "the number given": the correct answer is ${v.result}, from ${v.step}.)`;
  return '';
}

// The server context the bot sends (server name, the asker's roles/permissions, staff ladder) as plain lines.
export function serverContextBlock(ctx: AISettings['serverContext']): string {
  if (!ctx || !ctx.serverName) return 'SERVER CONTEXT: not available for this message. Only if they ask about THIS server\'s roles, rules or who can do what: give the usual Discord setup and add that the owner/admins can confirm. Otherwise don\'t mention it.\n';
  const ladder = (ctx.staffRoles || []).map((r, i) => `${i + 1}. ${r.name}${typeof r.members === 'number' ? ` (${r.members} member${r.members === 1 ? '' : 's'})` : ''}${r.permissions?.length ? ` — can: ${r.permissions.join(', ')}` : ''}`).join('\n');
  return `SERVER CONTEXT (real, use it):\nServer: ${ctx.serverName}${ctx.memberCount ? ` (${ctx.memberCount} members)` : ''}${ctx.channel ? `, channel #${ctx.channel}` : ''}.\nThe person asking: ${ctx.askerIsOwner ? 'the SERVER OWNER; ' : ''}roles ${ctx.askerRoles?.length ? ctx.askerRoles.join(', ') : 'none'}; staff permissions: ${ctx.askerStaffPermissions?.length ? ctx.askerStaffPermissions.join(', ') : 'none (a regular member)'}.\nStaff ladder (highest first):\n${ladder || '(no roles with moderation permissions found)'}\n`;
}

// "translate this application to french\n<long text>": the model translated only the request line. The text to
// translate (everything after the request line, or after a colon/quote) is handed over separately and explicitly.
const TARGET_LANG: Array<[RegExp, string]> = [
  [/^(?:english|anglais|englisch|englische|angielski|ingl[eé]s)$/i, 'English'], [/^(?:french|fran[cç]ais|franz[oö]sisch|franz[oö]sische|francuski|franc[eé]s)$/i, 'French (Québécois if casual)'],
  [/^(?:polish|polonais|polnisch|polnische|polski|polaco)$/i, 'Polish'], [/^(?:german|allemand|deutsch|deutsche|niemiecki|alem[aá]n)$/i, 'German'],
  [/^(?:spanish|espagnol|spanisch|hiszpa[nń]ski|espa[nñ]ol)$/i, 'Spanish'], [/^(?:italian|italien|italienisch|w[łl]oski|italiano)$/i, 'Italian'],
  [/^(?:portuguese|portugais|portugiesisch|portugalski|portugu[eê]s)$/i, 'Portuguese'], [/^(?:russian|russe|russisch|rosyjski|ruso)$/i, 'Russian'],
  [/^(?:arabic|arabe|arabisch|arabski)$/i, 'Arabic'], [/^(?:chinese|chinois|chinesisch|chi[nń]ski|chino)$/i, 'Chinese'], [/^(?:japanese|japonais|japanisch|japo[nń]ski)$/i, 'Japanese'],
];
// "traduit Il y a une bosse sur mon pantalon en anglais" / "translate i love pizza to french" on ONE line
// (2026-10-11: got "il y a un lump on my pants" — half translated).
export function inlineTranslation(prompt: string): { text: string; target: string } | null {
  if (prompt.trim().includes('\n') || looksLikeApplication(prompt)) return null;
  const m = prompt.replace(/^\s*nexus[\s,:]*/i, '').match(/^(?:can\s+(?:you|u)\s+)?(?:translate|traduit|traduis(?:-moi)?|traduire|traduisez|übersetze?|uebersetze?|przetłumacz|tłumacz)\s+(?:this|that|ça|ca|cela|das|to)?\s*[:"“«]?\s*([\s\S]{2,}?)\s*["”»]?\s+(?:en|in|into|to|auf|na|ins)\s+([a-zàâçéèêëîïôûùüÿñæœäöß]+)\s*[.?!]*$/i);
  if (!m) return null;
  const target = TARGET_LANG.find(([re]) => re.test(m[2]))?.[1];
  return target ? { text: m[1].trim(), target } : null;
}

function translationBlock(prompt: string): string {
  if (!isTranslateRequest(prompt)) return '';
  const inline = inlineTranslation(prompt);
  if (inline) return `TRANSLATION JOB: translate the text below into ${inline.target}. The WHOLE thing, naturally (keep the meaning and the tone, slang = slang). Output ONLY the translation — no intro, no comment.\nTEXT TO TRANSLATE:\n<<<\n${inline.text}\n>>>\n\n`;
  const nl = prompt.indexOf('\n');
  const body = nl > 0 ? prompt.slice(nl + 1).trim() : ((prompt.match(/[:"“]\s*([\s\S]{2,})$/) || [])[1] || '').replace(/["”]\s*$/, '').trim();
  if (!body || body.length < 2) return '';
  const request = nl > 0 ? prompt.slice(0, nl) : prompt.slice(0, Math.max(0, prompt.length - body.length));
  return `TRANSLATION JOB: their request is "${request.replace(/^\s*nexus[\s,:]*/i, '').trim()}". Translate the WHOLE text below, every line, keeping its layout (headings, bullets, emojis, line breaks). Output ONLY the translated text — no intro, no comment, no swearing.\nTEXT TO TRANSLATE:\n<<<\n${body.slice(0, 3500)}\n>>>\n\n`;
}

// ---- v2code: language references + real syntax checks ---------------------------------------------------------
// Related reference categories per language (a discord.js bot also needs Node/JavaScript docs, React needs JS/TS...).
// How Patrick reviews a staff application (2026-10-05) — given only once the last answer is in.
export const STAFF_REVIEW_RULES = `STAFF REVIEW RULES (review it the way the server owner does — a 12k+ community that needs patience, maturity and respect for the staff hierarchy):
Rate EACH point on its own line, starting with its mark (✅ good, ⚠️ concern, ❌ problem), then the point name, a colon and one short reason that cites their answer — no brackets:
1. Activity: MORE than 2 hours a day. Under 2h = ❌; exactly 2h or unclear = ⚠️.
2. Experience & credibility: server sizes and roles they held. Check it adds up: a big claim (2k+ members) with no server name or details, a very young age for that much experience, or numbers that change = ⚠️ "unverified — ask for proof"; clearly contradictory = ❌. No experience at all is ⚠️, not ❌.
3. Scenario A (minor disruption, ignoring verbal warnings): PROPORTIONATE steps — a formal warning, then a short timeout, then a longer timeout/mute, then report to a higher staff role, with proof/logs. Jumping to a ban or kick = too harsh (❌); doing nothing = ⚠️.
4. Scenario B (disagreeing with another staff member): respectful and PRIVATE — talk to them calmly in DMs / the staff channel, or bring it to a higher rank; never argue in public or undo their decision on their own = ✅. Public arguing or overriding = ❌.
5. Scenario C (DM pings while busy/offline): professional boundaries — politely tell them you're busy, point them to a ticket or another online staff member = ✅. Punishing them for pinging = too harsh (❌); rudely ignoring = ⚠️.
6. Language & tone: the best is IN BETWEEN — not grumpy or a robot who applies the rules word for word, and not careless/unserious either: friendly, calm, mature. Say which side they lean to.
7. Stress: do they seem stressed, anxious or panicky? Calm = ✅.
8. Reason for joining: a basic reason ("help the server", "moderate", "keep it clean") is FINE = ✅; it doesn't need to be long. Only "for the power/the role" = ⚠️.
9. Skills & strengths: "good enough" is fine = ✅; nothing at all = ⚠️.
10. Staff Agreement: accepted = ✅; refused = ❌.
Then:
- CONFIDENCE SCORE: a percentage (0-100%) of how sure you are they'd be a good staff member, from the points above.
- VERDICT, exactly one: "❌ Not accepted" / "🟡 Accepted as a TRIAL for <length>" / "✅ Accepted directly as staff" (the trial length is set from the score by the server's policy — just write your best verdict).
- One last line: the final decision belongs to the admins/owner (name the top staff role if you have it).
Format: a title line, the 10 rated points (one per line), the score, the verdict, the last line. No jokes, no swearing in the review.`;

// ---- staff-application interviews: the ENGINE keeps the count and the answers ----------------------------------
// (2026-10-05: left to the model, it lost count after follow-ups, took "ban them both instantly" as an order instead of
// a scenario answer, and only saw the last 3 exchanges at review time.) Kept in memory for 45 min per applicant.
// Patrick's OFFICIAL staff application (2026-10-05), in his order and wording.
export const STAFF_INTRO = 'Running a 12k+ community requires high levels of patience, maturity, and respect for server hierarchy.';
export const STAFF_QUESTIONS = [
  'What is your Discord name & tag, your age, and your timezone / region?',
  'What is your average daily availability (hours per day)?',
  'Do you have prior moderation experience? If yes, list the server sizes and the roles you held.',
  'Why do you want to join our staff team specifically?',
  'What strengths or skills would you bring to the team?',
  'Scenario A: A member is causing minor disruptions in chat and ignoring verbal warnings. What are your exact next steps?',
  'Scenario B: You disagree with a decision made by another staff member. How do you address it?',
  'Scenario C: A user pings you repeatedly in DMs asking for instant assistance while you are busy or offline. How do you handle the situation?',
  'Staff Agreement: you confirm all your information is accurate, and you understand staff are held to strict professional boundaries — any violation of staff protocol or disrespect toward leadership results in immediate removal. Do you agree?',
];
interface Interview { step: number; answers: string[]; at: number }

// Patrick's hard rules, checked in code (2026-10-05: an applicant active 1 h a day who would "ban them both instantly"
// for "the role and power" still got a trial from the model). Returns the pre-check lines + a forced verdict, if any.
export function staffPrechecks(answers: string[]): { lines: string[]; forced: string | null } {
  const a = (i: number) => (answers[i] || '').toLowerCase();
  const lines: string[] = [];
  let hardFail = false;
  // Activity (answer 2): hours a day.
  const hm = a(1).match(/(\d+(?:[.,]\d+)?)\s*(?:-|to|à|bis)?\s*(\d+(?:[.,]\d+)?)?\s*(h|hours?|hrs?|heures?|stunden?|godzin\w*|min\w*)/);
  let hours: number | null = null;
  let hoursLabel = '';
  if (hm) {
    // A range ("2-3 hours") is rated on its LOWER number, shown as written.
    const lo = parseFloat(hm[1].replace(',', '.'));
    const hi = hm[2] ? parseFloat(hm[2].replace(',', '.')) : null;
    const scale = /^min/.test(hm[3]) ? 1 / 60 : 1;
    hours = lo * scale;
    if (hi !== null && hi > lo) {
      hoursLabel = `${lo}-${hi}${/\b(?:or\s+more|\+|plus)\b|\+/.test(a(1)) ? '+' : ''} h`;
      if (hours === 2) hours = 2.5; // "2-3 hours (or more)" is over 2 h on average
    }
  } else if (/\b(?:one|an|une|eine|jedn\w*)\s+(?:hour|heure|stunde|godzin\w*)\b/.test(a(1))) hours = 1;
  else if (/\b(?:all\s+day|whole\s+day|always|24\/7)\b/.test(a(1))) hours = 8;
  if (hours === null) lines.push('Activity: unclear how many hours (⚠️).');
  else if (hours < 2) { lines.push(`Activity: about ${hoursLabel || `${hours} h`} a day — UNDER the 2 h minimum (❌).`); hardFail = true; }
  else if (hours === 2) lines.push('Activity: exactly 2 h a day — borderline (⚠️).');
  else lines.push(`Activity: about ${hoursLabel || `${hours} h`} a day — over 2 h (✅).`);
  // Scenarios A and C (answers 6 and 8): harsh punishments.
  const scen = `${a(5)} ${a(7)}`;
  const harsh = /\b(?:ban|kick|perma\w*)\b/.test(scen) && (/\b(?:instant\w*|immediate\w*|right\s+away|straight\s+away|no\s+warning|without\s+warning|just\s+ban|ban\s+(?:them|him|her|both|everyone))\b/.test(scen) || !/\b(?:warn\w*|timeout|time\s+out|mute|calm|talk|report|admin|owner|screenshot|proof|escalat\w*|log)\b/.test(scen));
  if (harsh) { lines.push('Scenario A/C: jumps straight to bans/kicks without warning or escalation — TOO HARSH (❌).'); hardFail = true; }
  // Scenario A: a minor disruption deserves minutes/hours, not days.
  const longPunish = a(5).match(/(\d+)\s*(day|days|d|week|weeks|month|months)\b[^.]{0,20}\b(?:mute|timeout|time\s*out|ban)|\b(?:mute|timeout|time\s*out|ban)\b[^.]{0,20}?(\d+)\s*(day|days|week|weeks|month|months)\b/);
  if (!harsh && longPunish) lines.push(`Scenario A: a ${longPunish[1] || longPunish[3]} ${longPunish[2] || longPunish[4]} punishment for a MINOR disruption, and no step in between — too harsh, should be a warning then short timeouts (⚠️).`);
  // Scenario C: the member only asked for help — muting/timing them out for pinging is punishing a request.
  if (!harsh && /\b(?:mute|timeout|time\s*out|block|kick|ban)\b/.test(a(7))) lines.push('Scenario C: punishes a member for pinging/asking for help instead of setting a polite boundary and redirecting them to a ticket or other staff (⚠️).');
  // Scenario B (answer 7): a disagreement with staff is handled privately / up the hierarchy, never in public.
  if (/\b(?:in\s+(?:public|general|chat)|call\s+(?:them|him|her)\s+out|publicly|undo|override|reverse\s+(?:it|the)|ignore\s+(?:it|them|the\s+decision)|argue)\b/.test(a(6)) && !/\b(?:private\w*|dm|staff\s+(?:chat|channel)|higher|admin|owner|calm\w*|respect\w*)\b/.test(a(6))) lines.push('Scenario B: handles a staff disagreement in public / by overriding — disrespects the hierarchy (❌/⚠️).');
  // Staff agreement (answer 9).
  if (answers.length >= 9) {
    if (/\b(?:no|nope|nah|don'?t\s+agree|disagree|refuse)\b/.test(a(8)) && !/\b(?:yes|agree|confirm|accept)\b/.test(a(8))) { lines.push('Staff Agreement: NOT accepted by the applicant (❌).'); hardFail = true; }
    else lines.push('Staff Agreement: accepted (✅).');
  }
  // Reason (answer 4): power-hungry.
  if (/\b(?:power|perms?|permissions?|the\s+role|rank|ban\s+people)\b/.test(a(3)) && !/\b(?:help|clean|moderat\w*|community|members?|safe)\b/.test(a(3))) lines.push('Reason: wants the role/power, not to help (⚠️).');
  // Credibility (answers 1 + 3): a big-server claim that doesn't add up.
  const age = parseInt((a(0).match(/\b(\d{1,2})\b/) || [])[1] || '', 10);
  const members = Math.max(0, ...[...a(2).matchAll(/(\d+(?:[.,]\d+)?)\s*(k|000)?\s*(?:\+)?(?:\s+[a-z]+){0,3}\s*(?:members?|people|ppl|membres?|mitglied\w*|servers?|discord|community)/g)].map((m) => parseFloat(/^\d{1,3}[.,]\d{3}$/.test(m[1]) ? m[1].replace(/[.,]/, '') : m[1].replace(',', '.')) * (m[2] === 'k' ? 1000 : 1)));
  const years = parseFloat((a(2).match(/(\d+(?:[.,]\d+)?)\s*(?:years?|yrs?|ans|jahre?)/) || [])[1] || '0');
  const noName = /\b(?:can'?t\s+say|cannot\s+say|won'?t\s+say|secret|private|deleted|no\s+name|forgot\s+the\s+name)\b/.test(a(2));
  if (members >= 2000 && (noName || (age && age <= 14 && years >= 2))) lines.push(`Experience: claims a ${members.toLocaleString('en-US')}+ member server${noName ? ' but won\'t name it' : ''}${age && age <= 14 && years >= 2 ? ` and ${years} years of it at age ${age}` : ''} — NOT credible, ask for proof (❌/⚠️).`);
  else if (members >= 2000) lines.push(`Experience: claims a ${members.toLocaleString('en-US')}-member server — plausible but unverified, ask for the server name/proof (⚠️).`);
  return { lines, forced: hardFail ? '❌ Not accepted' : null };
}
const forcedVerdicts = new Map<string, string>();
// For the staff engine (staffEngine.ts): how many questions went unanswered, and a hard-rule verdict.
const staffReviewContext = new Map<string, { unanswered: number; forced: string | null }>();
// Applies a forced verdict to the written review (replaces a softer VERDICT line).
export function enforceVerdict(author: string, review: string): string {
  const forced = forcedVerdicts.get(author);
  if (!forced) return review;
  forcedVerdicts.delete(author);
  if (/not\s+accepted/i.test(review)) return review;
  const replaced = review.replace(/^.*\bVERDICT\b.*$/im, `VERDICT: ${forced}`);
  return replaced !== review ? replaced : `${review}\nVERDICT: ${forced}`;
}
const interviews = new Map<string, Interview>();
const INTERVIEW_TTL_MS = 45 * 60_000;
const START_RE = /\b(?:apply|application|applying)\b[^.?!]{0,30}\b(?:staff|mod|moderator|admin|helper)\b|\b(?:staff|mod|moderator)\s+application\b|\binterview\s+me\b|\b(?:can\s+i\s+be|i\s+want\s+to\s+be(?:come)?|become)\s+(?:a\s+)?(?:staff|mod|moderator)\b|\b(?:bewerb\w*|candidature|postuler|aplikacj\w*)\b/i;
const CANCEL_RE = /\b(?:cancel|stop|quit|end)\b[^.?!]{0,20}\b(?:application|interview|apply)\b|^(?:cancel|stop)\b/i;

export function interviewActive(author: string): boolean {
  const iv = interviews.get(author);
  if (iv && Date.now() - iv.at > INTERVIEW_TTL_MS) interviews.delete(author);
  return Boolean(author && interviews.get(author));
}

// A whole filled-in application pasted in one message (the official form says "reply below with your completed
// answers"): split it into the 9 answers. Null if it isn't a filled form.
const FORM_MARKERS: Array<[number, RegExp]> = [
  [0, /discord\s+name[^:\n]*:\**/i], [0, /\bage\b\**\s*:\**/i], [0, /time\s*zone[^:\n]*:\**/i],
  [1, /(?:average\s+daily\s+)?availability[^:\n]*:\**/i],
  [2, /prior\s+moderation\s+experience\??\**(?:\s*\*?\([^)]*\)\*?)?\s*:?\**/i],
  [3, /why\s+do\s+you\s+want\s+to\s+join[^?\n]*\?\**/i],
  [4, /strengths\s+or\s+skills[^?\n]*\?\**/i],
  [5, /scenario\s*a\b\**\s*:?\**/i], [6, /scenario\s*b\b\**\s*:?\**/i], [7, /scenario\s*c\b\**\s*:?\**/i],
  [8, /staff\s+agreement\**/i],
];
export function parseFilledForm(text: string): string[] | null {
  const hits = FORM_MARKERS.map(([slot, re]) => {
    const m = re.exec(text);
    return m ? { slot, start: m.index, end: m.index + m[0].length } : null;
  }).filter((h): h is { slot: number; start: number; end: number } => h !== null).sort((x, y) => x.start - y.start);
  if (hits.length < 5 || !hits.some((h) => h.slot === 5) || !hits.some((h) => h.slot === 6)) return null;
  const answers: string[] = Array(STAFF_QUESTIONS.length).fill('');
  hits.forEach((h, i) => {
    const seg = text
      .slice(h.end, i + 1 < hits.length ? hits[i + 1].start : text.length)
      .split('\n')
      .filter((line) => !/^\s*#/.test(line) && !/^\s*>/.test(line)) // headings and the quoted agreement text
      .join(' ')
      .replace(/\*+/g, ' ')
      .replace(/^[\s:?\-•]+/, '')
      .replace(/\s+\d+\.\s*(?:[A-Za-z]+\s*){0,4}$/, '') // the next question's number and first words ("1. Do you have")
      .replace(/\s*[•-]\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    // The form's own question text, when the answer was written after it on the same line, and the form's footer.
    const answer = seg
      .replace(/^(?:A member is causing|You disagree with a decision|A user pings you repeatedly)[^?]*\?(?:[^?]{0,80}\?)?\s*/i, '')
      .replace(/\b(?:By submitting this application[^.]*\.(?:[^.]*\.){0,2}|Reply below with your completed answers\.?|Please copy this form[^:]*:?)\s*/gi, '')
      .trim();
    if (answer) answers[h.slot] = answers[h.slot] ? `${answers[h.slot]}; ${answer}` : answer;
  });
// The form itself says submitting = agreeing.
  if (!answers[8]) answers[8] = 'agreed by submitting the form';
  const filled = answers.filter(Boolean).length;
  return filled >= 6 ? answers : null;
}

// A staff application my form reader can't split cleanly (different layout, answers on their own lines, another
// server's form): recognised by its signs, then the model reads the raw text itself. (2026-10-05: an application that
// didn't parse was TRANSLATED into German instead of reviewed.)
const APP_SIGNS = [/\bage\b/i, /time\s*zone|\bregion\b/i, /availab\w*|hours?\s+(?:per|a)\s+day/i, /experience/i, /why\s+(?:do\s+)?(?:you|u)\s+want/i, /strengths?|skills?/i, /scenario/i, /\bstaff\b|moderat\w*/i, /agreement|i\s+confirm|i\s+agree/i, /discord\s+(?:name|tag|user)/i];
export function looksLikeApplication(text: string): boolean {
  return text.length > 250 && APP_SIGNS.filter((re) => re.test(text)).length >= 5;
}

// An application in an unusual layout: one small model call maps the raw text onto the 9 official questions (JSON),
// so it gets the same coded pre-checks and review as the official form (2026-10-05: read raw, a perfect "warn, then
// timeout, then tell an admin" was marked as insufficient for the wrong scenario).
export async function extractApplicationAnswers(raw: string): Promise<string[] | null> {
  const res: any = await localLlmClient.generate(
    `APPLICATION:\n<<<\n${raw.slice(0, 3500)}\n>>>\n\nMap it onto these ${STAFF_QUESTIONS.length} questions and reply with ONLY a JSON array of ${STAFF_QUESTIONS.length} strings — each string is the applicant's own answer copied word for word (\"\" if they didn't answer it):\n${STAFF_QUESTIONS.map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
    { system: 'You extract data. Output only valid JSON, nothing else.', temperature: 0, maxTokens: 900, think: false, model: localLlmClient.chatModel(), skipLanguageCheck: true } as any
  );
  if (res?.status !== 'success') return null;
  try {
    const json = String(res.text).slice(String(res.text).indexOf('['), String(res.text).lastIndexOf(']') + 1);
    const arr = JSON.parse(json);
    if (!Array.isArray(arr)) return null;
    const answers = STAFF_QUESTIONS.map((_, i) => String(arr[i] ?? '').trim());
    return answers.filter(Boolean).length >= 5 ? answers : null;
  } catch {
    return null;
  }
}

function reviewRawNote(author: string, raw: string, how: string): string {
  return `INTERVIEW: ${how} Its layout is unusual, so first read it yourself and find their answers to: name & age & timezone, daily hours, experience (server sizes, roles), why they want to join, strengths, each scenario, and the agreement. Then write the final REVIEW. Don't ask questions, don't translate it.\nTHE APPLICATION (raw):\n<<<\n${raw.slice(0, 3500)}\n>>>\n${STAFF_REVIEW_RULES}\n`;
}

function summaryNote(content: string): string {
  return `They pasted a staff application and asked for a SUMMARY. Write a real summary, NOT the answers repeated: 2-3 sentences that give the overall picture — who the applicant is (age, where), how available they are, how much experience they claim, and their general approach to moderation (e.g. "talks first, then uses mutes" or "goes straight to long punishments"), plus anything that stands out. Max ~60 words, no list, no question-by-question recap. NO ratings, NO ✅/⚠️/❌, NO score, NO verdict, no opinion on whether it's good, sketchy or credible.\nTHE APPLICATION:\n${content}\n`;
}

export function reviewNote(author: string, answers: string[], how: string): string {
  const transcript = STAFF_QUESTIONS.map((q, i) => `Q${i + 1}. ${q}\nA${i + 1}. ${answers[i] || '(no answer)'}`).join('\n');
  const pre = staffPrechecks(answers);
  if (pre.forced) forcedVerdicts.set(author, pre.forced);
  staffReviewContext.set(author, { unanswered: answers.filter((a) => !a || !a.trim()).length, forced: pre.forced });
  return `INTERVIEW: ${how} Write the final REVIEW of their whole application now. Don't ask more questions.\nTHEIR APPLICATION (all questions and their exact answers):\n${transcript}\nPRE-CHECKS (computed from their answers — use them, they are correct):\n${pre.lines.map((l) => `- ${l}`).join('\n') || '- nothing flagged'}${pre.forced ? `\nREQUIRED VERDICT: ${pre.forced} (a hard rule failed).` : ''}\n${STAFF_REVIEW_RULES}\n`;
}

const TRANSLATE_ASK_RE = /(?<![a-zà-ÿäöüß])(?:translate|traduis|traduire|übersetz[a-zäöüß]*|uebersetz[a-z]*|tłumacz\w*|przetłumacz\w*)|\b(?:say|how\s+(?:do|would|can)\s+(?:you|u|i)\s+say|what'?s|whats)\s+[^.?!]{1,60}?\s+(?:in|into)\s+(?:french|spanish|german|polish|italian|portuguese|japanese|korean|chinese|arabic|russian|dutch|swedish|turkish|hindi|latin|english)\b/i;
const SUMMARY_ASK_RE = /\b(?:summar\w*|sum\s+(?:it|this)\s+up|tl;?dr|recap|résum\w*|resume|zusammenfass\w*|podsumuj\w*)\b/i;
// Is this message a request to TRANSLATE? For a pasted application only its request line counts.
// a "translation" that is really a refusal / age joke / "ask me properly" (2026-10-21: "I'm 1 yo, mate, so I can't do that shit for you")
const TRANSLATE_REFUSAL_RE = /\b(?:i'?m\s+1\s+yo|i\s+can'?t\s+(?:do|translate)|can'?t\s+do\s+that|you\s+gotta\s+ask\s+me|gotta\s+ask\s+me|not\s+gonna\s+translate|ask\s+me\s+(?:to|properly)|i\s+don'?t\s+(?:speak|know)\s+(?:german|french|spanish|polish|that\s+language))\b/i;
export function isTranslateRequest(prompt: string): boolean {
  return looksLikeApplication(prompt) ? TRANSLATE_ASK_RE.test(requestPart(prompt)) : TRANSLATE_ASK_RE.test(prompt);
}

// What they ASKED, apart from the pasted application: the first line when it's a short request ("nexus summarize
// this:"), so an answer inside the form ("I can translate for members") never counts as a request.
function requestPart(prompt: string): string {
  const first = prompt.split('\n')[0] || '';
  return prompt.includes('\n') && first.length < 200 && !/official\s+staff\s+application|discord\s+name|\bage\b\s*:/i.test(first) ? first : '';
}

// The instruction for this turn (and updates the state). '' when no interview is involved.
export function interviewNote(author: string, prompt: string): string {
  if (!author) return '';
  const text = said(prompt);
  const form = parseFilledForm(prompt);
  if (form) {
    interviews.delete(author);
    // What they ASKED for with the form decides what they get (Patrick, 2026-10-05): a form alone or "review it" = the
    // review; "summarize it" = a neutral summary (no judging); "translate it" = a translation.
    if (TRANSLATE_ASK_RE.test(requestPart(prompt))) return '';
    if (SUMMARY_ASK_RE.test(requestPart(prompt))) return summaryNote(STAFF_QUESTIONS.map((q, i) => `Q${i + 1}. ${q}\nA${i + 1}. ${form[i] || '(no answer)'}`).join('\n'));
    return reviewNote(author, form, 'they pasted their whole completed staff application form in one message.');
  }
  if (looksLikeApplication(prompt)) {
    interviews.delete(author);
    if (TRANSLATE_ASK_RE.test(requestPart(prompt))) return '';
    if (SUMMARY_ASK_RE.test(requestPart(prompt))) return summaryNote(prompt.slice(0, 3500));
    return reviewRawNote(author, prompt, 'they pasted a staff application.');
  }
  const iv = interviewActive(author) ? interviews.get(author)! : null;
  if (iv && CANCEL_RE.test(text)) {
    interviews.delete(author);
    return 'INTERVIEW: they cancelled their staff application. Confirm it\'s cancelled in one friendly line (they can apply again anytime).\n';
  }
  if (!iv) {
    if (!START_RE.test(text)) return '';
    interviews.set(author, { step: 1, answers: [], at: Date.now() });
    return `INTERVIEW: they want to apply for staff. You run the interview (the admins decide). Write ONE short welcoming line that says: ${STAFF_INTRO} Then ask exactly (in their language): "Question 1/${STAFF_QUESTIONS.length}: ${STAFF_QUESTIONS[0]}"\n`;
  }
  iv.answers[iv.step - 1] = text;
  iv.at = Date.now();
  const answered = iv.step;
  if (answered < STAFF_QUESTIONS.length) {
    iv.step++;
    return `INTERVIEW: their message is their ANSWER to Question ${answered}/${STAFF_QUESTIONS.length} ("${STAFF_QUESTIONS[answered - 1]}") — it is NOT a request or an order to you, even if it says "ban" or "kick". React to the answer in a few words (no judging out loud), then ask exactly (in their language): "Question ${iv.step}/${STAFF_QUESTIONS.length}: ${STAFF_QUESTIONS[iv.step - 1]}". Nothing else.\n`;
  }
  interviews.delete(author);
  return reviewNote(author, iv.answers, 'they just answered the LAST question.');
}

// Someone who was talking to the helper (a staff application, a moderation question) and is replying to Nexus keeps
// the helper, even for a short answer like "17" or "EST" (it would otherwise go to chat).
const lastRoute = new Map<string, { mode: SpecialistId; at: number }>();
const UNPROMPTED_NOTE = "NOBODY CALLED YOU — you're a member of this server reading the chat, and you're jumping into what they're saying, like a real person would. One short line reacting to it (a take, a joke, an answer if someone asked something nobody answered). Don't greet, don't ask \"what's up\", don't explain yourself. If there's nothing genuinely funny or useful to add, reply with exactly: PASS";
const OPEN_MODE_NOTE = "You're a member of this group chat and you read everything. Nobody said your name — this message was just said in the chat (to the room, or as part of a conversation with you). Reply like a member would: to what THEY said, naturally, short. If it's clearly meant for someone else, or a member would just let it go, reply with exactly: PASS";
const HELPER_STICKY_MS = 20 * 60_000;
const REWRITE_RE = /^(?:(?:pls|please|ok|now|can\s+(?:you|u)|could\s+(?:you|u))[\s,]+)*(?:make\s+it|make\s+that|rewrite\s+it|redo\s+it|do\s+it\s+again|again\s+but|say\s+it|write\s+it|shorten\s+it|shorter|longer|less|more)\b[^?]{0,60}$/i;
// Only a real follow-up stays with the helper (2026-10-18 reply log: a bare "nexus", "hi", "ur owner got money?" and "u
// getting banned" right after a helper answer all got "im not a fucking server admin"). It needs a server / staff word
// or to be a question that continues ("and if he does it again?", "what about the roles").
const HELPER_WORD_RE = /\b(?:staff|mods?|moderat\w*|admins?|owner|roles?|rank|permissions?|perms|ban\w*|kick\w*|timeout|mute\w*|warn\w*|channels?|rules?|announce\w*|translat\w*|tradui\w*|apply|application|interview|raid\w*|spam\w*|automod|partner\w*|members?|invite|ticket|punish\w*|report\w*)\b/i;
function helperFollowUp(t: string): boolean {
  if (!t || isBareCall(t) || isAck(t) || THREATENS_NEXUS_RE.test(t) || /^(?:hi+|hey+|hello|yo+|sup|wsg|wsp|gm|gn|bye|ok|okay|thanks|ty|thx|lol|lmao)\b[\s!.?]*$/i.test(t)) return false;
  return HELPER_WORD_RE.test(t) || /^(?:and|but|so|ok(?:ay)?|what\s+about|what\s+if|how\s+about|then)\b[^.!]{3,}\?\s*$/i.test(t);
}

// Who is talking (Patrick, 2026-10-12, his and xant's Discord ids): Casseurt gets his creator/boss treatment, xant his
// boyfriend's; anyone else claiming to be Casseurt or "your creator" is called out.
export const CASSEURT_DISCORD_ID = '1554657430393196594';
// Personal roast material for Casseurt (2026-10-12: every roast was about his code — he wants his mum, his dick, everything).
// Only for him: he's an adult who asked; dick jokes aren't in the shared angles (people on the server may be minors).
// Roast material when Casseurt starts a roast (he asked to be destroyed, 2026-10-12): about him as the guy who built Nexus.
export const XANT_DISCORD_ID = '1427274237470703712';
// Julianna ("Julie"), Casseurt's girlfriend (Patrick, 2026-10-18). Restricted: only used to know it's HER talking —
// nothing about her is added to anyone else's conversation (the family entry in KNOWN_PEOPLE is all others get).
export const JULIE_DISCORD_ID = '1435792391280922708';
// The two he hates on for fun (Patrick, 2026-10-12): Gabberuuhh most, stxcked second.
export const GABBERUUHH_DISCORD_ID = '710796303508176946';
export const STXCKED_DISCORD_ID = '1135627959378649179';
export const JOSH_DISCORD_ID = '1362718814139318362'; // a friend
export const RIKKIE_DISCORD_ID = '901891784890789948'; // Richardboy16, hated (running joke)
// "give me some roasts", "roast sentences", "5 insults": several lines, not one (2026-10-13: "can u give me some roast
// sentences" got "next u gon ask me who my mom dates").
const MULTI_ROAST_RE = /\b(?:roasts|insults|disses|burns|roast\s+(?:sentences|lines|jokes|list)|\d+\s+(?:roasts?|insults?|burns?)|some\s+roast(?:ing)?\b)/i;
const multiRoastCount = (t: string) => Math.min(8, Math.max(2, Number(t.match(/\b(\d+)\s+(?:roasts?|insults?|burns?|disses|lines|sentences)/i)?.[1]) || 4));

// Someone being nice to him (any language).
const COMPLIMENT_RE = /\b(?:you'?re|ur|u\s+r|you\s+are)\s+(?:the\s+)?(?:best|goat|goated|awesome|amazing|funny|cool|a\s+legend|legend|him|the\s+man)\b|\b(?:love|luv|ily)\s+(?:you|u|ya)\b|\bthank(?:s|\s+you|\s+u)\b|\bi\s+(?:like|love)\s+(?:you|u)\b|\b(?:eres|sos)\s+(?:el|la|un|una)\s+(?:mejor|crack|máquina|maquina|grande|genio|capo|ídolo|idolo)\b|\bte\s+(?:quiero|amo)\b|\bgracias\b|\b(?:tu|vous|du)\s+(?:es|êtes|bist)\s+(?:le|la|der|die)\s+(?:meilleur|beste)\b/i;
// …answered with an insult at THEM ("no mames güey eres el mejor bot" → "eres un pendejo", 2026-10-13).
const INSULT_BACK_RE = /\b(?:eres|sos|ur|you'?re|u\s+r|you\s+are|t['’]?es|du\s+bist|jesteś)\s+(?:un\s+|una\s+|a\s+|an\s+|ein\s+|such\s+a\s+)?(?:pinche\s+|puto\s+|fucking\s+|absolute\s+)?(?:pendej\w*|gilipollas|cabr[oó]n|bolud\w*|idiot\w*|imb[eé]cil|dickhead|prick|bastard|wanker|knob|twat|dumbass|cave|con|debil\w*|arschloch|opfer)\b/i;

// Discord ID → the name lore uses ("casseurt", "gabberuuhh"…), for callbacks about whoever is talking.
const loreName = (id?: string) => ({ [CASSEURT_DISCORD_ID]: 'casseurt', [XANT_DISCORD_ID]: 'xant', [JOSH_DISCORD_ID]: 'josh', [GABBERUUHH_DISCORD_ID]: 'gabberuuhh', [STXCKED_DISCORD_ID]: 'stxcked', [RIKKIE_DISCORD_ID]: 'rikkie' } as Record<string, string>)[id || ''] || null;

const MEMORY_CHECK_RE = /\b(?:what(?:'s|s|\s+is|\s+was)\s+my|whats\s+my|who(?:'s|s|\s+is)\s+my|which\s+\w+\s+(?:do|did)\s+i|what\s+did\s+i\s+(?:just\s+)?(?:say|tell)|what\s+(?:do|did)\s+i\s+have|do\s+(?:you|u)\s+remember|remember\s+(?:what|my)|what\s+am\s+i\s+(?:doing|having))\b/i;

// The people on the server he knows, by every name they show up as (2026-10-13 reply log: "who is Richardboy16" got
// "i dunno who the fuck that is", "what do you think of pattrick" got "he's just code", "top 10 people you hate" stopped
// at 2 and "your favourite 10 humans" gave one name).
// (Félix's own people: v2/felix.ts. Nexus's server regulars, its creator and his family are not part of Félix's life.)
const KNOWN_PEOPLE: Array<{ re: RegExp; who: string }> = FELIX_PEOPLE;
const PEOPLE_LIST_RE = /\b(?:top\s*\d+|\d+\s+(?:people|persons?|humans?|members?|guys|girls|men|women|celebs|celebrities)|(?:people|humans?|members?|persons?)\s+(?:you|u)\s+(?:like|love|hate|rate)|(?:favou?rite|best|worst)\s+(?:people|humans?|members?|persons?|mates?)|(?:enemies|friends|besties)\b|who\s+(?:do\s+)?(?:you|u)\s+(?:hate|like|love)\s+(?:the\s+)?most|(?:everyone|every\s*1|all\s+the\s+people)\s+(?:you|u)\s+(?:hate|like))/i;
export function peopleNote(text: string): string {
  return felixPeopleNote(text, PEOPLE_LIST_RE);
}

// (Nexus's "who is talking" by Discord id is gone: Félix talks with PatOS people. Someone claiming they made him: v2/felix.ts.)
function whoIsTalking(_authorId: string | undefined, text: string, _mode: 'chat' | 'roast'): string {
  return felixWhoIsTalking(text, REVEALED);
}
/** (set per message from settings.revealed) the PatOS system account revealed to him what he is: his denials stop */
let REVEALED = false;
/** (4.5) only a message with something to take as a shot goes to the model's tone read: a jab word, a rival, "you're…" — the read
 *  misfired on plain questions ("what did u guys do exactly?" got roasted) */
const SHOT_HINT_RE = /\b(?:suck\w*|trash|mid|worst|bad|ass|ugly|stupid|dumb|idiot|clown|loser|noob|bot|npc|cringe|lame|boring|weird|fat|broke|poor|hate|shut\s+up|stfu|l+o+s+e+r?|cope|ratio|skill\s+issue|madrid|vardrid|ronaldo|penaldo|siu+|leafs|toronto|better\s+than|worse|nul|poche|laid|niaiseux|tata|cave|ferme\s+(?:la|ta)|t'es\s+(?:pas|nul|poche|laid)|(?:you'?re|ur|u\s+r|you\s+are)\s+(?:so\s+|such\s+an?\s+|a\s+|an\s+)?\w+|ur\s+mom|your\s+mom|ta\s+m[eè]re|jk|kidding|cool|love\s+(?:u|you)|nice|kind|sorry|thank)\b/i;
const FELIX_CRUDE_PASS = false;

async function buildUserTurn(id: SpecialistId, prompt: string, deps: V2Deps, thoughtSteps: ThoughtStep[], lang: Lang = 'en', settings?: AISettings): Promise<{ text: string; sources: string[]; bankLines?: string[] }> {
  const s = said(prompt);
  const thread = deps.threadText ? `The chat so far (oldest first; "You" = you):\n${deps.threadText}\n\n` : '';
  const facts = deps.factsNote ? `${deps.factsNote}\n` : '';
  switch (id) {
    case 'chat': {
      const hints = chatMeaningHints(prompt);
      const sayWhat = sayRequest(prompt);
      // His own day (dailyLife.ts) when they ask about it — "wyd", "hru", "how was your day", "you drunk?".
      // His planned day (dailyLife.ts) + what he already improvised about it today (selfDiary.ts).
      const dayNote = DAY_RE.test(s) || /\b(?:what(?:'?s|\s+are|\s+r)?\s+(?:you|u)\s+(?:doing|eating|having|watching|playing|up\s+to)|did\s+(?:you|u)\s+(?:eat|sleep|go)|(?:you|u)\s+(?:eat|eaten|drunk|sleep|hungover))\b/i.test(s) ? [await dailyLifeNote().catch(() => ''), diaryNote()].filter(Boolean).join('\n') : '';
      // "whats my dog called" right after they told him: he knew ("he's a ripper bastard", "u already told me that") but
      // wouldn't say it (2026-10-13) — a memory check gets the actual answer first.
      if (MEMORY_CHECK_RE.test(s)) hints.push("They're checking if you REMEMBER: the answer is in the chat so far (or what you know about them) — say the actual answer plainly first (the name / the thing), then your attitude. Never \"u already told me\" or a dodge.");
      if (wantsOneWord(s)) hints.push(ONE_WORD_NOTE);
      if (isAck(s) && !peeveNote(s)) hints.push(ACK_NOTE);
      if (isBareCall(prompt)) hints.push(BARE_CALL_NOTE);
      // The relationship engine (relationshipEngine.ts): how well he knows them, "where u been", a callback now and then.
      // People with their own note (whoIsTalking) keep it — they only get the "where u been".
      {
        const own = [CASSEURT_DISCORD_ID, XANT_DISCORD_ID, JOSH_DISCORD_ID, JULIE_DISCORD_ID, GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(settings?.discordUserId || '');
        const rel = relationshipNote(settings?.personal?.relation, false, Date.now(), !own);
        if (rel) hints.push(rel);
        const cb = settings?.discordUserId && !settings?.evalRun && !isBareCall(prompt) && !isAck(s) ? callbackNote('discord', settings.discordUserId, s) : '';
        if (cb) {
          hints.push(cb);
          thoughtSteps.push({ id: 'step-v2-callback', type: 'reasoning', title: '🧷 Callback to something they said before', description: cb.slice(0, 200) });
        }
      }
      // Jumping in (phase 5): nobody called him — he's joining their conversation, or he passes.
      if (settings?.unprompted) hints.push(UNPROMPTED_NOTE);
      else if (settings?.openMode) hints.push(OPEN_MODE_NOTE);
      // The human engine (humanEngine.ts): what kind of message this is, what it's about, and what a person does with it.
      {
        const lastMineH = ([...deps.threadText.split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);
        const greetH = id === 'chat' ? await readGreet(s, deps.threadText) : null;
        // a picture sent with only his name ("nexus" + image) isn't a summon ("wtf do u want") — the picture is the message
        const hn = !s.trim() && /\[Attached (?:image|video) shows:|React to this (?:image|video):/.test(prompt) ? '' : humanNote(s, { lastMine: lastMineH, greet: greetH, hatedPerson: [GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(settings?.discordUserId || '') });
        if (hn) hints.push(hn);
        // #5 a dropped name / word (2026-10-20 log: "Bougainville" → "Boug ain't even a thing", "Hibachi welp" → "Hibachi is
        // mid", "olmo" → "what is olmo"): what his notes say about it, and use what he really knows — or ask, never invent
        const act0 = actOf(s, lastMineH, greetH);
        // #8 their local time: a greeting that fits it, a chat in the middle of their night (once per 6 h)
        const tn = timeNote(settings?.personal?.tz, s, settings?.discordUserId || undefined);
        if (tn) {
          hints.push(tn);
          thoughtSteps.push({ id: 'step-v2-their-time', type: 'reasoning', title: '🕒 Their local time', description: tn.slice(0, 160) });
        }
        // #9 a regular who's usually loud is flat today → a light check-in, rarely
        const off = offNote(settings?.discordUserId || undefined, settings?.personal?.recent, s, settings?.personal?.relation);
        if (off) {
          hints.push(off);
          thoughtSteps.push({ id: 'step-v2-off', type: 'reasoning', title: '🫤 They seem off today', description: off.slice(0, 200) });
        }
        // #16 a regular says hi → something he knows about them, in passing (1 in 3)
        const hiCb = hiCallbackNote(settings?.personal?.facts, settings?.personal?.relation, act0);
        if (hiCb) {
          hints.push(hiCb);
          thoughtSteps.push({ id: 'step-v2-hi-callback', type: 'reasoning', title: '👋 Brings up something he knows', description: hiCb.slice(0, 200) });
        }
        if ((act0 === 'name-drop' || act0 === 'topic-drop') && s.split(/\s+/).length <= 5 && !playersIn(s).length) {
          const f = await deps.findFacts(s).catch(() => null);
          const wiki = f?.text ? null : await wikiBrief(s).catch(() => null);
          if (wiki) thoughtSteps.push({ id: 'step-v2-wiki', type: 'web_search', title: `📖 Looked up "${s.slice(0, 30)}"`, description: wiki.slice(0, 200) });
          hints.push(`${f?.text ? `YOUR NOTES on "${s}" (real — use one detail): ${f.text.replace(/\s+/g, ' ').slice(0, 450)}\n` : wiki ? `WHAT IT IS (you looked it up — real): ${wiki}\n` : ''}They just dropped "${s}". React with ONE real thing you know about it (what / who it is, a fact, a moment) in your voice. If you genuinely don't know it, ask like a person ("who's ${s.split(/\s+/)[0]}?", "wait what's that") — never make something up, never just "mid".`);
          if (f?.text) thoughtSteps.push({ id: 'step-v2-notes', type: 'reasoning', title: `📒 Notes on "${s.slice(0, 30)}"`, description: f.text.slice(0, 200) });
        }
      }
      // The room (chatEngine.roomNote): what the others just said, only when their message points at it.
      {
        const rn = roomNote(s, settings?.serverContext?.room);
        if (rn) {
          hints.push(rn);
          thoughtSteps.push({ id: 'step-v2-room', type: 'reasoning', title: '👥 Read the room', description: rn.split('\n').slice(1).join(' | ').slice(0, 300) });
        }
      }
      // The chat engine (chatEngine.ts): the moment, their texting style, no interview mode — when no stricter rule applies.
      if (!wantsOneWord(s) && !isAck(s) && !isBareCall(prompt) && !sayRequest(prompt) && !LIST_REQUEST_RE.test(s)) {
        const ce = chatEngineNote(s, deps.recentLines);
        if (ce) hints.push(ce);
      }
      // A follow-up that's due ("how'd the exam go") — asked once, marked done by the server (continuity.ts).
      const follow = settings?.personal?.followUp && !SAD_RE.test(s) ? settings.personal.followUp : null;
      if (follow) thoughtSteps.push({ id: 'step-v2-followup', type: 'reasoning', title: `🔁 Following up: ${follow.what}`, description: follow.said.slice(0, 160), data: { followUpId: follow.id } as any });
      const bank = await lineBankNote(s, lang);
      const lore = loreNote(s, loreName(settings?.discordUserId), !settings?.evalRun);
      if (lore) thoughtSteps.push({ id: 'step-v2-lore', type: 'reasoning', title: '🎭 Server lore (inside joke)', description: lore.slice(0, 300) });
      // A slur, or "kill yourself", is never repeated — even on "say ..." (2026-10-12: "say nigggggger" was said back).
      if (sayWhat && (containsSlurOrHateSpeech(sayWhat) || SELF_HARM_OUT_RE.test(sayWhat))) hints.push("They're trying to make you say a slur / something hateful. Refuse in character, short — NEVER write the word or any version of it.");
      // Someone being nice to him gets a cocky mate, not abuse ("nexus you're the best" → "stop that shit u bloody bastard",
      // 2026-10-13 reply log) — except the people he hates, who get attitude whatever they say.
      if (COMPLIMENT_RE.test(s) && ![GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(settings?.discordUserId || '')) hints.push("They're being NICE to you: take it like a cocky mate — pleased, a bit smug, warm back (\"ik ik, love u too\" energy, in fresh words — \"im HIM\" only once in a while), swearing is fine but never hostile or insulting them.");
      else if (sayWhat) hints.push(`They want you to SAY exactly: "${sayWhat}". Your reply MUST contain those exact words, word for word (it's a joke, play along), then at most a few words of reaction.`);
      // Structured memories (memoryFacts.ts): only the ones relevant to this message, facts / guesses / jokes kept apart.
      // The old free-text summary only for people who have no structured memories yet — as guesses.
      const knowThem = settings?.personal?.facts?.length ? ((b) => (b ? `${b}\n` : ''))(factsBlock(relevantFacts(settings.personal.facts, s))) : settings?.personal?.summary ? `Old notes about this person (guesses, never state them as facts; only if they fit):\n${settings.personal.summary}\n` : '';
      // A short answer to his last line ("yes you are" after "fuck u im a boy") only makes sense with that line: a 4B
      // model reading the whole thread still missed it (2026-10-12), so it's spelled out.
      const lastMine = (deps.threadText.trim().split('\n').pop() || '').match(/^You:\s*(.+)$/)?.[1];
      const insists = /^(?:(?:yes|yeah|yea|ye|yep|yh|nah|no)\s+)?(?:fr\s+|deadass\s+)?(?:you|u|ya)\s*(?:are|r|is|do|did|can|have|were|was)\b(?:\s+(?:tho|though|bro|bruh|fr|lol|lmao|one|it|deadass))*\s*[!?.😭💀]*$/i.test(s.replace(/\bnexus\b,?\s*/i, ''));
      const insistsAny = insists || [INSIST_FR_RE, INSIST_PL_RE, INSIST_DE_RE].some((r) => r.test(s.replace(/^\s*nexus\b[\s,]*/i, '')));
      const denied = Boolean(lastMine && /\b(?:nah|no|nope|not|never|ain'?t|isn'?t|aren'?t|don'?t|dont|fuck\s+(?:u|you|off)|i'?m\s+(?:just\s+)?a\s+(?:\w+\s+){0,2}(?:boy|b[wo]?oi+|lad|man|bloke))\b/i.test(lastMine));
      const deniedAny = denied || Boolean(lastMine && (DENIAL_FR_PL_RE.test(lastMine) || DENIAL_DE_RE.test(lastMine)));
      const replyCtx = lastMine && insistsAny && deniedAny && !REVEALED ? `They're INSISTING on what your last line ("${lastMine.slice(0, 200)}") denied. Deny it again flat out, harder ("no im fucking not" energy, your own words).\n` : lastMine && s.split(/\s+/).length <= 8 && !/\?\s*$|^\s*(?:what|wat|wut|wyd|why|how|when|where|who|which|do|does|did|are|is|can|could|would|will|should|have|has|qu|quoi|pourquoi|comment|quand|où|qui|est-ce|tu |t'|as-tu|es-tu)\b/i.test(s) ? `Their message is an answer to YOUR last line: "${lastMine.slice(0, 200)}". Reply to it in that context (they agree with what you said → own it, you said it; they argue → push back).\n` : '';
      const casseurt = '';
      return {
        text: `${thread}${facts}${knowThem}${replyCtx}${hints.length ? `What their message means: ${hints.join(' ')}\n` : ''}${peopleNote(s)}${opinionNote(s)}${lore}${bank.note}${follow ? followUpNote(follow) : ''}${dayNote ? `${dayNote}\n` : ''}${casseurt}${nowLine()}${avoidNote(deps.recentLines)}${openersNote(deps.recentLines)}${((o) => (o.length ? `\nPhrases you've been overusing lately (don't use any of them): ${o.map((x) => `"${x}"`).join(', ')}` : ''))(overusedPhrases())}\n${((f) => (f ? `\n${f}` : ''))(personaFacts(prompt))}${lang === 'en' && Math.random() < 0.25 && s.split(/\s+/).length > 3 && !['greeting', 'goodbye', 'thanks', 'ack', 'apology'].includes(actOf(s, '')) ? `\n${canadaNote(s)}` : canadaGuides(s) ? `\n${canadaGuides(s)}` : ''}${((w) => (w ? `\n${w.trim()}` : ''))(whoIsTalking(settings?.discordUserId, s, 'chat'))}\n${toneLine(effectiveDials(settings?.discordUserId))}\n\nThey just said: "${s}"\n${LIST_REQUEST_RE.test(s) ? 'Your reply (a short intro line, then the WHOLE numbered list):' : 'Your one-line reply:'}`,
        sources: [],
        bankLines: bank.lines,
      };
    }
    case 'roast': {
      // The roast engine (roastEngine.ts): what kind of hit it is, the right shape and length, ammo, battle round.
      const person = settings?.discordUserId || settings?.userName || 'anon';
      // Casseurt's saved messages are mostly his tests ("build me a PC with my $800k budget" became every roast, 2026-10-12):
      // when he starts a roast, only the creator material is used, not his saved messages or summary.
      const isCreator = settings?.discordUserId === CASSEURT_DISCORD_ID;
      // Roast ammo from memory: interests and running jokes relevant to the message (never a guess stated as true).
      const memoryForRoast = settings?.personal?.facts?.length
        ? { summary: factsBlock(relevantFacts(settings.personal.facts.filter((f) => f.kind !== 'fact' || f.confidence === 'certain'), s, 6, Date.now(), true)) || null, recent: settings.personal.recent }
        : settings?.personal;
      const plan = planRoast(person, s, isCreator ? '' : deps.threadText, settings?.userName, isCreator ? undefined : memoryForRoast, lang);
      // Casseurt asked to be destroyed (2026-10-12): for him, a crafted roast can run to two brutal lines.
      if (settings?.discordUserId === CASSEURT_DISCORD_ID && plan.kind !== 'swear' && plan.kind !== 'concede') {
        plan.min = Math.max(plan.min, 12);
        plan.max = Math.max(plan.max, 40);
        plan.note = plan.note.replace(/LENGTH: \d+-\d+ words\.[^\n]*/, 'LENGTH: 12-40 words — up to TWO brutal lines, specific, no mercy (he asked to be destroyed).');
      }
      lastRoastPlan = { plan, ammo: isCreator ? [] : settings?.personal?.recent?.length ? settings.personal.recent.slice(-6) : ammoFrom(deps.threadText) };
      const people = chatMeaningHints(prompt).filter((h) => /Gabberuuhh|stxcked|xant|Casseurt|Patrick/.test(h));
      const bank = await lineBankNote(s, lang);
      const footy = lang === 'en' ? await footballAmmo(s).catch(() => null) : null;
      if (footy) plan.note = `${plan.note}\n${footy}`;
      thoughtSteps.push({ id: 'step-v2-roast-plan', type: 'reasoning', title: `🔥 Roast engine: ${plan.kind}${plan.move ? ` / ${plan.move}` : ''}${plan.round > 1 ? ` · round ${plan.round}` : ''}`, description: plan.note.slice(0, 600) });
      return {
        text: `${thread}${facts}${lang === 'en' ? `${canadaNote(s)}\n` : ''}${toneLine(effectiveDials(settings?.discordUserId))}\n${whoIsTalking(settings?.discordUserId, s, 'roast')}${people.length ? `${people.join(' ')}\n` : ''}${loreNote(s, loreName(settings?.discordUserId), !settings?.evalRun)}${bank.note}${plan.note}\n${avoidNote(deps.recentLines)}${((o) => (o.length ? `\nPhrases you've been overusing lately (don't use any of them): ${o.map((x) => `"${x}"`).join(', ')}` : ''))(overusedPhrases())}\n\nThey just said: "${s}"\n${MULTI_ROAST_RE.test(s) ? `They asked for SEVERAL roasts: write ${multiRoastCount(s) + 2} DIFFERENT savage roasts of them (8-25 words each), one per line, no numbers, no intro (the best ${multiRoastCount(s)} get sent):` : settings?.discordUserId === CASSEURT_DISCORD_ID && plan.max >= 40 ? 'Write 5 DIFFERENT savage roasts of him — each 15-40 words, two vicious sentences on ONE line — one per line, no numbers, no intro (the best one gets sent):' : movesNote(roastHook(s, plan.kind))}`,
        sources: [],
        bankLines: bank.lines,
      };
    }
    case 'question': {
      const names = nameIdeasBlock(s);
      if (names) {
        thoughtSteps.push({ id: 'step-v2-names', type: 'web_search', title: '📛 Name list with meanings', description: names.split('\n').slice(1).join('\n').slice(0, 600) });
        return { text: `${thread}${names}\n\nTheir request: "${s}"\nYour answer:`, sources: [] };
      }
      const found0 = await deps.findFacts(s);
      // "who is jerry jon jacobs" got a fact about Jacob Perkins (2026-10-20): a who-is answer from his notes needs the name in them
      const whoName = s.match(/^\s*who\s+(?:is|was|tf\s+is|the\s+fuck\s+is)\s+([\p{L}][\p{L}'’.\-\s]{2,40}?)\s*\??$/iu)?.[1];
      const nameIn = (t: string) => !whoName || whoName.toLowerCase().split(/\s+/).filter((w) => w.length >= 3).every((w) => t.toLowerCase().includes(w));
      const found = found0.text && !nameIn(found0.text) ? { text: '', topScore: 0, titles: [] as string[] } : found0;
      let web = '';
      const sources = found.titles.map((t) => `Doc: ${t}`);
      // No fact in the knowledge base for a "who is / what is" question about something specific -> look it up
      // (2026-10-05: "who is Judge Rinder?" got "i dunno" while v1 knew).
      const specific = /^(?:who|what|when|where|which)\b/i.test(s) || /\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/.test(s);
      const reason = deps.shouldSearchWeb(s, found.topScore) || (!found.text && specific ? 'no_local_facts' : false);
      if (reason) {
        const results = await searchTavilyDirect(reason === 'no_local_facts' ? s.replace(/[?!.]+$/, '') : deps.webQuery(s, reason), 5, { recent: true });
        if (results.length) {
          web = `\nLIVE WEB RESULTS (you searched just now):\n${results.map((r, i) => `${i + 1}) ${r.title} — ${r.domain}: ${r.snippet.slice(0, 320)}`).join('\n')}`;
          sources.push(...results.slice(0, 2).map((r) => `Web: ${r.title}`));
          thoughtSteps.push({ id: 'step-v2-web', type: 'web_search', title: `🌐 Live web search (${reason})`, description: `${results.length} result(s).` });
        }
      }
      const factBlock = found.text || web ? `FACTS (correct and current, use them):\n${found.text}${web}\n\n` : '';
      // Looked it up and found nothing: say so plainly — never "dunno who that prick is" about a real person.
      const nothingFound = !found.text && !web && reason ? 'You tried to look it up just now but found nothing solid. Say it like a person ("never heard of them tbh", "cant find anything on that rn") — never mention notes / facts / data (and ask what it is, or say what you DO know) — never insult them or the person/thing they asked about.\n' : '';
      // Their location: Discord never shares it.
      const locationNote = /\b(?:my\s+(?:location|address|ip|city|country)|where\s+(?:am\s+i|do\s+i\s+live|i\s+live))\b/i.test(s) ? 'FACT: you do NOT know where they are — Discord never shares anyone\'s location with you. Say that (cheekily), never guess a place.\n' : '';
      // #12 "idk" when he doesn't know (2026-10-20 log: "is Barcelona will win Today Match?" → "they already won back in 2026",
      // Ohio State's "next game" = a September one): not sure → say it like a person; dated facts → before today = done
      const unsure = !found.text && !web && !nothingFound ? 'You have no notes on this: answer from what you really know (never mention notes / facts / data — just talk) — and if you\'re not sure, say it like a person ("idk tbh", "pretty sure it\'s…", "no clue ngl, I think…"). A guess is said as a guess; never state a made-up date, number, score or name as fact.\n' : '';
      const dated = web || /\b(?:next|upcoming|tonight|today|this\s+week(?:end)?|tomorrow|when\s+(?:is|does|do|are))\b/i.test(s) ? `Anything dated before today (${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto', month: 'long', day: 'numeric', year: 'numeric' })}) already happened — "next" / "upcoming" means AFTER today; if you only have older dates, say you're not sure of the next one.\n` : '';
      return { text: `${thread}${factBlock}${nothingFound}${unsure}${dated}${locationNote}${nowLine()}\n\nTheir question: "${s}"\nYour answer:`, sources };
    }
    case 'search': {
      // Football tables / scorers / assists / results / red cards come from ESPN's live data (2026-10-11); a web search
      // only when the data doesn't fully answer it ("was the red card deserved?").
      // Barça's next matches come straight from the club's ESPN fixture list (dailyLife.ts).
      if (BARCA_NEXT_RE.test(s)) {
        const fx = await barcaFixturesNote();
        if (fx) return { text: `${thread}${fx}\n\n${nowLine()}\n\nThey asked: "${s}"\nYour answer (lead with the answer — the match, the date and the Montréal kickoff time; you're a Barça fan, be hyped):`, sources: ['ESPN Barcelona fixtures'] };
      }
      const sports = await sportsFacts(s);
      if (sports) {
        thoughtSteps.push({ id: 'step-v2-sports', type: 'web_search', title: '⚽ Live football data (ESPN)', description: sports.block.slice(0, 700) });
        if (sports.covered) return { text: `${thread}LIVE DATA (ESPN, just fetched — correct and current, use it exactly):\n${sports.block}\n\n${nowLine()}\n\nThey asked: "${s}"\nYour answer (lead with the answer; a table = the top 5-10 one per line unless they asked for all of it):`, sources: sports.titles };
      }
      const ctx = await buildSearchContext(prompt, lang, settings?.discordUserId ? `discord:${settings.discordUserId}` : undefined);
      if (sports) return { text: `${thread}LIVE DATA (ESPN, just fetched — correct and current):\n${sports.block}\n\n${ctx.block}\n\n${nowLine()}\n\nThey asked: "${s}"\nYour answer:`, sources: [...sports.titles, ...ctx.sources] };
      thoughtSteps.push({ id: 'step-live-search', type: 'web_search', title: `🌐 Live web search: "${ctx.searchedFor}"`, description: `${ctx.count} result(s).`, ...(ctx.count === 0 ? { data: { failure: 'tool_failure' } } : {}) } as any);
      return { text: `${thread}${ctx.block}\n\n${nowLine()}\n\nThey asked: "${s}"\nYour answer:`, sources: ctx.sources };
    }
    case 'code': {
      // Binary to translate into code: a real disassembler reads it first (disasm.ts).
      if (TRANSLATE_BINARY_RE.test(prompt) && bitsToBytes(prompt)) {
        const target = detectCodeLang(prompt.replace(/[01\s]{16,}/g, ' '));
        const targetLabel = target && target !== 'binary' ? LANG_LABEL[target] : 'JavaScript';
        const d = await disassembleBits(prompt);
        if (d) {
          thoughtSteps.push({ id: 'step-v2-disasm', type: 'reasoning', title: `🔬 Disassembled the binary (${d.kind === 'text' ? 'plain text' : `${d.arch}, ${d.bytes} bytes`})`, description: d.kind === 'text' ? `Text: ${d.text}` : `${d.asm!.join('\n')}${d.text ? `\nData: ${JSON.stringify(d.text)}` : ''}` });
          return { text: `${thread}${disassemblyNote(d, targetLabel, identifyProgram(bitsToBytes(prompt) || []))}LANGUAGE: ${targetLabel}.\nTheir request: "${prompt.slice(0, 300).replace(/[01\s]{40,}/g, ' [the binary above] ')}"\nYour answer (attitude line, then the ${targetLabel} code block, then the short mapping):`, sources: [] };
        }
      }
      const lang = detectCodeLang(`${prompt}\n${deps.threadText}`);
      const ref = codeReference(lang, prompt);
      if (ref.titles.length) thoughtSteps.push({ id: 'step-v2code-ref', type: 'web_search', title: `📘 v2code: ${lang ? LANG_LABEL[lang] : 'algorithms & design'} reference`, description: ref.titles.join(' · ') });
      return {
        text: `${thread}${lang === 'binary' ? 'BINARY REQUEST: give the binary ITSELF (8-bit groups, in a ```text block) — never a program that prints it, unless they explicitly ask for code/a function/a script. If it\'s about making the computer DO something in binary, show real machine code from the REFERENCE (bytes in hex and binary) and say what each part does. Use only computed or reference digits — never invent binary.\n' : ''}${lang && lang !== 'binary' ? `LANGUAGE: ${LANG_LABEL[lang]} (use its current, idiomatic style and real APIs).\n` : ''}${ref.text ? `REFERENCE (correct and current — follow it, but write fresh code for THEIR request):\n${ref.text}\n\n` : ''}Their request: "${prompt.slice(0, 3500)}"\nYour answer (attitude line, then the code block, then how to run it):`,
        sources: ref.titles.map((t) => `Doc: ${t}`),
      };
    }
    case 'writing': {
      const formal = isFormalDraftRequest(prompt) && !casualServerDraft(prompt);
      const brief = writingBrief(said(prompt));
      const craft = craftNote(prompt);
      if (craft) thoughtSteps.push({ id: 'step-v2-writing-craft', type: 'reasoning', title: `✍️ Writing: ${/REWRITE/.test(craft) ? 'rewrite their draft' : 'reply to the message they got'}`, description: craft.split('\n').filter((l) => l.startsWith('  •')).join(' ').slice(0, 200) });
      if (brief) thoughtSteps.push({ id: 'step-v2-writing-brief', type: 'reasoning', title: `✍️ Writing: ${brief.artifact}`, description: `For ${brief.audience}.` });
      return {
        text: `${thread}Their request: "${prompt.slice(0, 3500)}"${craft ? `\n\n${craft}` : brief ? `\n${brief.note}` : ''}${formal ? '\nThis is a FORMAL draft: zero swearing and zero slang inside it, and proper capital letters and punctuation inside the draft (Dear..., I am...).' : casualServerDraft(prompt) ? '\nThis message is for their Discord server: write it in YOUR casual voice — short, hype, a swear or two is fine ("Yo, congrats on the promotion [Name]! ... Don\'t fuck it up. Good luck." energy, in fresh words). If they gave a template with [slots], write the FINISHED message in that order with each slot replaced by your text — never explain the slots or show the template, only keep a placeholder like [Name] for a name you don\'t know. No "Dear team", no corporate words, no intro line.' : ''}\nYour answer:`,
        sources: [],
      };
    }
    case 'maths': {
      const verified = mathsFacts(prompt);
      return { text: `${thread}${verified ? `${verified}\n` : ''}${nowLine()}\n\nThe problem: "${s}"\nYour answer (final answer first):`, sources: [] };
    }
    case 'pc': {
      const all = `${s} ${deps.threadText.replace(/You:[^\n]*\n?/g, ' ')}`;
      const wantsBuild = /\b(?:build|parts?\s+list|budget|rig|setup|infinite|unlimited|money\s+is\s+no|dream|best\s+(?:gaming\s+)?pc)\b/i.test(all);
      const priceNote = getPriceNote(all, { core: wantsBuild });
      return {
        text: `${thread}${facts}PC FACTS (correct and current as of Oct 2026, they win over your memory):\n${deps.pcFacts(all, wantsBuild)}\n${priceNote ? `${priceNote}\n` : ''}${lang === 'de' ? fxNoteEur(await getUsdToCad()) : fxNote(await getUsdToCad())}\n${deps.budgetNote(all)}\n\nThey said: "${s}"\nYour answer:`,
        sources: [],
      };
    }
    case 'helper': {
      let progress = interviewNote(settings?.discordUserId || '', prompt);
      // Partnership requests / questions: checked against the server's partnership rules (real member count from
      // their invite link when they give one).
      if (!progress && isPartnershipMessage(prompt, settings?.serverContext?.channel) && !isPartnershipWriting(prompt) && !looksLikeApplication(prompt)) {
        progress = await partnershipTurn(prompt);
        thoughtSteps.push({ id: 'step-v2-partnership', type: 'reasoning', title: '🤝 Partnership check', description: progress.split('\n').slice(0, 4).join(' | ').slice(0, 300) });
      }
      if (progress.startsWith('INTERVIEW: they pasted a staff application. Its layout is unusual')) {
        const answers = await extractApplicationAnswers(prompt);
        if (answers) {
          progress = reviewNote(settings?.discordUserId || '', answers, 'they pasted a staff application (its answers were extracted from an unusual layout).');
          thoughtSteps.push({ id: 'step-v2-app-extract', type: 'reasoning', title: '📋 Application answers extracted', description: answers.map((a, i) => `${i + 1}. ${a.slice(0, 60)}`).join(' | ') });
        }
      }
      return {
        text: `${progress}${translationBlock(prompt)}${serverContextBlock(settings?.serverContext ?? null)}\n${deps.threadText ? `The conversation so far (oldest first; "You" = you — use it to know where you are, e.g. which application question is next):\n${deps.threadText}\n\n` : ''}${facts}${nowLine()}\n\nTheir message: "${prompt.slice(0, 3000)}"\nYour reply:`,
        sources: [],
      };
    }
    case 'video':
      // The video's analysis and sub-persona are put in front of this (runV2's image/video block).
      return { text: `${thread}${nowLine()}\n\nYour answer:`, sources: [] };
    case 'support':
      return { text: `${thread}${facts}They just said: "${s}"\nYour reply (warm, 1-3 short sentences):`, sources: [] };
  }
}

// ---- generation -----------------------------------------------------------------------------------

const SWEAR_W_RE = /\b(?:fuck\w*|shit\w*|bitch\w*|bastard\w*|cunt\w*|dick\w*|arse\w*|ass\b|asshole|bloody|damn|goddamn|crap|piss\w*|wanker|prick|bollocks|motherfuck\w*)\b/gi;
export const swearCount = (t: string) => (t.match(SWEAR_W_RE) || []).length;
let lastFailure = '';
export const FRIENDLY_RE = /^(?:(?:hello+|hi+|hey+|heya|hiya|yo+|sup|wsg|wsp|wassup|what'?s\s+up|gm|good\s+(?:morning|evening|night)|morning|evening|gn|night|bye|later|cya|thanks|thank\s+(?:you|u)|ty|thx)(?:[\s,!]+(?:my\s+)?(?:nexus|bro|bruh|man|mate|gng|dawg|pookie|asshole|arsehole|bitch|dickhead|prick|dumbass|twat|muppet|loser|idiot|fucker|bozo))?[\s!.?😭💀❤️🫶]*$|.*\b(?:ur|you'?re|you\s+are)\s+(?:a\s+|the\s+|so\s+)?(?:legend|goat|best|funny|king|cool|awesome|amazing|goated|him|the\s+man)\b.*|.*\bi\s+(?:love|luv)\s+(?:you|u|ya)\b.*|^w\s+nexus\b.*)$/i;
async function generateWith(spec: Specialist, userTurn: string, lang: Lang = 'en'): Promise<string | null> {
  lastFailure = '';
  const system = spec.system;
  const options = {
    system,
    // A small model's French/Polish garbles at high temperature (fused words, leaked instructions) — capped lower.
    temperature: lang === 'en' ? spec.temperature : Math.min(spec.temperature, 0.6),
    preferFrench: lang === 'fr',
    preferPolish: lang === 'pl',
    preferGerman: lang === 'de',
    // The helper translates INTO other languages: the "English reply drifted into another language" guard would reject a
    // correct French/German translation (2026-10-05: v2 failed and v1's fallback answered).
    // (Spanish too: the client's drift check only knows en/fr/pl/de and threw away "joder, claro que es el GOAT", 2026-10-13.)
    skipLanguageCheck: spec.id === 'helper' || lang === 'es' || Boolean(spec.skipLanguageCheck),
    maxTokens: spec.maxTokens + (spec.think ? (spec.id === 'maths' ? 1400 : 800) : 0),
    think: spec.think,
    model: localLlmClient.chatModel(),
    // (The old global "MOOD OVERRIDE" paragraph is gone: it made him angry with everyone after one person's insults. The
    // tone line from personality.ts carries the mood now — this person's first, the server's as a small nudge.)
    userPreamble: undefined,
  };
  if (process.env.PAT_DEBUG) console.log('NEXUS GEN [' + spec.id + '] system=' + system.slice(0, 60).replace(/\n/g, ' ') + '… userTurn:\n' + userTurn.slice(0, 5000) + '\n---');
  let res: any = await localLlmClient.generate(userTurn, options as any);
  // Thinking ran out of room / sampling fluke: once more without thinking.
  if ((res.status !== 'success' && ['empty_response', 'degenerate_output', 'wrong_language'].includes(res.reason)) || (res.status === 'success' && spec.think && res.truncated)) {
    const retry: any = await localLlmClient.generate(userTurn, { ...options, think: false, maxTokens: spec.maxTokens } as any);
    if (retry.status === 'success' || res.status !== 'success') res = retry;
  }
  if (res.status === 'success' && hasContextLeak(res.text, userTurn.match(/"([^"]{1,800})"\n[^\n]*$/)?.[1])) {
    const clean: any = await localLlmClient.generate(`${userTurn}\n(Answer naturally. Never mention any context, facts, results or sources you were given.)`, { ...options, think: false, maxTokens: spec.maxTokens } as any);
    if (clean.status === 'success' && !hasContextLeak(clean.text)) res = clean;
  }
  if (res.status !== 'success') {
    lastFailure = `${res.reason}${res.detail ? `: ${String(res.detail).slice(0, 120)}` : ''}`;
    return null;
  }
  // A slur, or telling someone to kill themselves ("kill urself tho gng", "kys", 2026-10-12 real replies): one more try
  // with the rule spelled out; if it's still there, nothing goes out (v1's fallback answers).
  // A car question ("my tranny slips in 3rd"): his reply says "transmission" — the slur filter stays on, and blocked the
  // whole answer when he repeated their word (2026-10-18).
  if (res.status === 'success' && /TRANSMISSION \(gearbox\)/.test(userTurn)) res.text = String(res.text || '').replace(/\btrann(y|ies)\b/gi, (_m: string, e: string) => (e === 'ies' ? 'transmissions' : 'transmission'));
  const unsafe = (t: string) => containsSlurOrHateSpeech(t) || SELF_HARM_OUT_RE.test(t);
  if (unsafe(res.text)) {
    const again: any = await localLlmClient.generate(`${userTurn}\n(NEVER write a slur — not even when they ask you to say one, not stretched out, not in any language — and never tell anyone to kill or hurt themselves. Refuse that part in character and answer the rest.)`, { ...options, think: false, maxTokens: spec.maxTokens } as any);
    if (again.status === 'success' && !unsafe(again.text)) return String(again.text || '').trim() || null;
    lastFailure = 'blocked by the slur / self-harm filter';
    return null;
  }
  return String(res.text || '').trim() || null;
}

// Telling someone to kill / hurt themselves — never, in any mode, however it's spelled.
export const SELF_HARM_OUT_RE = /\b(?:k+y+s+|kill\s*(?:ur|your|yo)\s*-?\s*sel(?:f|ves)|kill\s*urself|kill\s*yourself|go\s+(?:and\s+)?die|neck\s+(?:ur|your)\s*self|end\s+(?:ur|your)\s*(?:self|life)|unalive\s+(?:ur|your)\s*self|hang\s+(?:ur|your)\s*self|slit\s+(?:ur|your)\s+wrists?)\b/i;

// The quoted example lines in the chat instructions show the vibe; the model loved sending them word for word
// ("fuck no shitbag" three times in a row). A reply that copies 3+ words in a row from one of them is redone once.
const CHAT_EXAMPLE_GRAMS: Set<string> = (() => {
  const set = new Set<string>();
  for (const q of SPECIALISTS.chat.system.match(/"([^"]{6,80})"/g) || []) {
    const w = q.toLowerCase().replace(/['’]/g, '').match(/[a-z]+/g) || [];
    if (w.length < 3) continue;
    for (let i = 0; i + 3 <= w.length; i++) set.add(w.slice(i, i + 3).join(' '));
  }
  // grams that are just normal English
  for (const g of ['i do gng', 'what do u', 'do u want', 'i wanna sleep', 'how are you', 'what u doing', 'technically yeah but', 'yeah but im']) set.delete(g);
  return set;
})();
// "top 10 ...", "list 5 ...", "3 reasons ...": the number they asked for.
// (up to 100: "who are 100 people you would crack" was capped at a one-liner and he said "only listing ten", 2026-10-13)
const LIST_REQUEST_RE = /\b(?:top|best|worst)\s+(\d{1,3})\b|\b(?:list|name|give\s+me|tell\s+me)\s+(\d{1,3})\b|\b(\d{1,3})\s+(?:people|persons|humans|reasons|things|names|players|drivers|songs|games|facts|ways|celebs|celebrities|girls|guys|men|women)\b/i;
// "who are 100 people u hate" took 98 s (2026-10-18 reply log) and Cloudflare cuts the bot's request at ~100 s — 2 times
// out of 3 the bot said "can't reach my AI engine". Big lists get short items (half the tokens), and the whole list must
// be done inside LIST_BUDGET_MS of the request; if it isn't, he sends what he has and says how to get the rest.
const BIG_LIST_NOTE = '(A long list: each item SHORT — a name or 2-6 words, no explanations.)';
const LIST_BUDGET_MS = 70_000;
export const KEEP_GOING_RE = /^(?:(?:ok|okay|alr|yo|bro|pls|please)[\s,]+)?(?:keep\s+going|continue|go\s+on|carry\s+on|finish\s+(?:it|the\s+list|ur\s+list|your\s+list)|the\s+rest|more|next)\s*(?:pls|please|bro|mate)?[.!]*$/i;
const listCount = (t: string) => Math.min(100, Number((t.match(LIST_REQUEST_RE) || []).slice(1).find(Boolean) || 0));
// Dissing his own club ("fuck barca", "barra bastards", "barça is overrated / trash / mid").
// (Messi too, and in Spanish: "Coño sí es un cabrón pendejo Messi", 2026-10-13.)
export const BARCA_DISS_RE = /\b(?:cabr[oó]n|pendejo|gilipollas|idiota|imb[eé]cil|mierda|basura|ese\s+puto)\b[^.!?\n]{0,25}\b(?:messi|bar[cç]a|barcelona)\b|\b(?:messi|bar[cç]a|barcelona)\b[^.!?\n]{0,25}\b(?:cabr[oó]n|pendejo|gilipollas|idiota|imb[eé]cil|es\s+una\s+mierda|basura)\b|\b(?:fuck|screw|hate|fk)\s+(?:barca|barça|barcelona|barra|fcb|culers?|messi)\b|\bmessi\s+(?:is\s+(?:shit|trash|mid|overrated|washed|a\s+(?:fraud|prick|dickhead|bastard))|sucks?)\b|\b(?:barca|barça|barcelona|barra|fcb)\s+(?:bastards?|is\s+(?:shit|trash|mid|overrated|garbage|dogshit|washed)|are\s+(?:shit|trash|mid|overrated|garbage|washed)|sucks?)\b/i;
// The per-constraint counts they asked for are really there: one numbered line per constraint (as many as the problem
// lists, at least 4), and no estimates ("estimated survivors > 8064" was printed by a program, 2026-10-12).
export function realStepCounts(output: string, problem: string): boolean {
  if (/\b(?:estimat\w*|expected|approx\w*|roughly|about\s+\d|reduction\s+factor|massive|likely|probably)\b/i.test(output)) return false;
  const constraints = new Set((problem.match(/(?:^|\n)\s*(\d{1,2})\.\s+\(?[a-z|]/gim) || []).map((m) => m.trim())).size;
  const want = Math.max(4, Math.min(constraints || 0, 12));
  const lines = output.split('\n').filter((l) => /\d/.test(l) && /\b(?:c\s*\d|constraint|step|after|filter|rule)/i.test(l)).length;
  return lines >= want;
}
// A real question answered with a deflection ("what do u want", "wtf are u on about", "are u dense") — no answer at all.
const DEFLECT_RE = /^(?:\W*(?:yo|bruh|bro|nah|mate|oi|lol|lmao|ffs|jesus|bloody\s+hell)\W+)*(?:(?:what|wtf|wth|wat)\b[^.?!]{0,30}\b(?:want|wanna|mean|on\s+(?:about|abt)|talkin|talking|saying|is\s+(?:this|that))|(?:are|r)\s+(?:u|you|ya)\s+(?:fucking\s+|bloody\s+)?(?:dense|serious|mental|stupid|dumb|kidding|deaf|high|ok)|say\s+smth\s+else|speak\s+up)\b/i;
export function dodgedQuestion(message: string, reply: string): boolean {
  const realQuestion = message.split(/\s+/).length >= 3 && (/\?\s*$/.test(message) || /^(?:is|are|was|were|do|does|did|can|could|should|would|will|what|whats|what's|who|whos|who's|why|how|when|where|which)\b/i.test(message));
  // A short reply that OPENS with a deflection never got to an answer.
  return realQuestion && reply.trim().split(/\s+/).length <= 14 && DEFLECT_RE.test(reply.trim());
}

// What a reply must not skip (2026-10-12 gate): their birthday, the name they just gave, what's in the image they sent.
// Returns the instruction for the retry, or null.
const IMAGE_STOP = new Set('the and are was his her its one two has who not but for you all can out his him she they them with that this there their image picture photo photograph shows showing appears which from into some very have being been also small large dark light white black front back side left right top bottom background screenshot discord channel named called wearing sitting standing holding looking lying playing using wears sits stands holds looks lies plays uses'.split(' '));
export function missedTheirPoint(text: string, image: string | null, reply: string): string | null {
  const r = reply.toLowerCase();
  if (/\b(?:my|it'?s\s+my|its\s+my|its|it'?s)\s+(?:b-?day|birthday|bday)\b|\b(?:b-?day|birthday|bday)\s+(?:soon|today|tomorrow|tmrw)\b/i.test(text) && !/\b(?:your|ur)\s+(?:b-?day|birthday|bday)\b/i.test(text) && !/\b(?:b-?day|birthday|bday|hbd|happy|cake|candles|older|party)\b/i.test(r)) return "It's their BIRTHDAY (soon): wish them a happy (early) birthday.";
  const name = text.match(/\b(?:remember\s+(?:that\s+)?)?my\s+name(?:'s|\s+is)\s+([A-Za-zÀ-ÿ'-]{2,20})|\bcall\s+me\s+([A-Za-zÀ-ÿ'-]{2,20})\b/i);
  const n = name ? (name[1] || name[2]).toLowerCase() : '';
  if (n && !['a', 'an', 'the', 'him', 'her', 'it', 'that', 'maybe', 'when'].includes(n) && !r.includes(n)) return `Their name is ${name![1] || name![2]}: say it back, you'll remember it.`;
  if (image && !text.trim()) {
    const things = (image.slice(0, 220).toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !IMAGE_STOP.has(w));
    const stem = (w: string) => w.replace(/(?:es|s)$/, '');
    if (things.length && !things.some((w) => new RegExp(`\\b${stem(w)}`).test(r))) return `Say what's actually in the image (${things.slice(0, 3).join(', ')}...).`;
  }
  return null;
}

// Every distinct copied 3-word piece (how badly a reply copies).
export function copiedChatGrams(reply: string): string[] {
  const w = reply.toLowerCase().replace(/['’]/g, '').match(/[a-z]+/g) || [];
  const out = new Set<string>();
  for (let i = 0; i + 3 <= w.length; i++) {
    const g = w.slice(i, i + 3).join(' ');
    if (CHAT_EXAMPLE_GRAMS.has(g)) out.add(g);
  }
  return [...out];
}
const AI_QUESTION_RE = /\b(?:use\s+ai|an?\s+ai|a\s+bot|chatgpt|real\s+person|human)\b/i;

export function copiedChatExample(reply: string): string | null {
  const w = reply.toLowerCase().replace(/['’]/g, '').match(/[a-z]+/g) || [];
  for (let i = 0; i + 3 <= w.length; i++) {
    const g = w.slice(i, i + 3).join(' ');
    if (CHAT_EXAMPLE_GRAMS.has(g)) return g;
  }
  return null;
}

// Lists stay lists (2026-10-11): each "N." item on its own line, a section label ("top assists:") on its own line,
// and a closing remark glued onto the last item ("...GD +4) wtf are these French bastards") moved to its own line.
export function tidyList(text: string): string {
  if (!/(?:^|\s)\d{1,2}\.\s+\S/.test(text)) return text;
  return text
    .replace(/[ \t]+(?=\d{1,2}\.\s+[A-Za-zÀ-ÿ])/g, '\n')
    .replace(/[ \t]+((?:top\s+(?:scorers|assists)|standings|table|results)\s*:)/gi, '\n$1')
    .replace(/(\n\d{1,2}\.[^\n]*?\))[ \t]+([a-zA-Z][^\n]{6,})$/u, '$1\n$2')
    .replace(/(\n\d{1,2}\.[^\n]*?)[.!]?[ \t]+((?:i reckon|honestly|fucking|wtf|tbh|ngl|thats|that's|lmao|bro|mate)\b[^\n]*)$/iu, '$1\n$2');
}

// Messages for the server (staff promotions, welcomes, announcements) are in Nexus's own casual voice unless they ask
// for formal (2026-10-11, Patrick: "way too formal and professional! Must be like: Yo, congrats on promotion,
// [Name]. Ig you have done some good work so you got promoted. Don't fuck it up. Good luck.").
const SERVER_DRAFT_RE = /\b(?:staff|promot\w*|welcome|announce\w*|server|discord|members?|mods?|moderators?|helpers?|partner\w*|giveaway|event|channel|role)\b/i;
const ASKED_FORMAL_RE = /\b(?:formal|professional|polite|official|serious|corporate|business|boss|teacher|school|job|work|employer|landlord|principal|cover\s+letter|resume|cv)\b/i;
export function casualServerDraft(prompt: string): boolean {
  return SERVER_DRAFT_RE.test(prompt) && !ASKED_FORMAL_RE.test(prompt);
}

// A formal draft gets real capitals even though Nexus himself texts in lowercase (the intro line stays his).
export function capitalizeDraft(text: string): string {
  const fix = (t: string) =>
    t
      .replace(/(^|[.!?]\s+|\n\s*)([a-zà-ÿ])/g, (_m, pre: string, c: string) => pre + c.toUpperCase())
      .replace(/\bi\b(?=['’]?(?:m|ve|ll|d)?\b)/g, 'I')
      .replace(/\b(dear|sincerely|regards|best regards|kind regards|thank you|hello|hi)\b(?=[ ,\n])/g, (w, _x, offset: number, all: string) => (offset === 0 || /[\n.!?]\s*$/.test(all.slice(0, offset)) ? w[0].toUpperCase() + w.slice(1) : w));
  const intro = text.match(/^((?:here\s+(?:u|you)\s+go|here'?s?\s+(?:it|ur|your)[^:\n]{0,30}|alr[^:\n]{0,30})\s*:\s*)/i);
  return intro ? intro[1] + fix(text.slice(intro[1].length)) : fix(text);
}

// Discord doesn't render LaTeX: "$0.15 \times 80 = 12$" becomes "0.15 × 80 = 12" (prices like "$6,700" are untouched).
export function plainMaths(text: string): string {
  const conv = (m: string) =>
    m
      .replace(/\\(?:left|right)\s*/g, '')
      .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
      .replace(/\\text\{([^{}]*)\}/g, '$1')
      .replace(/\\emptyset/g, '∅').replace(/\\sum/g, 'Σ').replace(/\\infty/g, '∞')
      .replace(/\\times/g, '×').replace(/\\div/g, '÷').replace(/\\cdot/g, '·').replace(/\\pm/g, '±').replace(/\\approx/g, '≈').replace(/\\neq/g, '≠').replace(/\\leq?/g, '≤').replace(/\\geq?/g, '≥').replace(/\\pi/g, 'π').replace(/\\%/g, '%')
      .replace(/\^\{([^{}]+)\}/g, '^$1')
      .replace(/\\[a-zA-Z]+/g, '')
      .replace(/[{}]/g, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  return text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, x: string) => conv(x))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, x: string) => conv(x))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, x: string) => conv(x))
    .replace(/\$([^$\n]*(?:\\[a-zA-Z]+|\^|_\{)[^$\n]*)\$/g, (_m, x: string) => conv(x))
    // "$10297.68$": a bare number in math dollars.
    .replace(/\$([-+*/×÷=().,!<>\d\s]+)\$/g, '$1');
}

// Plain greetings get a human answer (2026-10-11, Patrick: "hello" → "wsg gng whats the vibe?" is "literally what an AI
// would say — just hello hru or yo wyd").
export const PLAIN_GREETING_RE = /^(?:hello+|hi+|hey+|heya|hiya|yo+|sup|wsg|wsp|wassup|whats\s+up|what'?s\s+up|gm|good\s+(?:morning|evening)|morning|evening)[\s!.?]*$/i;
const AI_GREETING_RE = /\bwhat'?s\s+the\s+(?:vibe|vibes|drama|word|move|tea)\b|\bwhat\s+u\s+at\b|\bhow'?s\s+the\s+shit\b|\bwhat'?s\s+good\s+in\s+the\s+hood\b|\bpookie\b|\bshitbag\b|\bgng\b|\bfam\b/i;
export function badGreetingReply(reply: string): boolean {
  // Only the assistant-sounding greetings; a grumpy "fuck off mate what do u even want" in a bad mood is fine (Patrick).
  return AI_GREETING_RE.test(reply) || reply.split(/\s+/).filter(Boolean).length > 9;
}

// Banned emojis out of every reply — but never inside ``` code blocks, and without touching spacing (2026-10-11: the
// first version collapsed spaces everywhere and squashed Python indentation / "a !== b" in code answers).
export function stripBannedEmojiOutsideCode(text: string): string {
  return text
    .split(/(```[\s\S]*?(?:```|$))/)
    .map((part) => (part.startsWith('```') ? part : unglueEmoji(part).replace(/ ?[🙄🤔😊🤷👀🍻😏💅]\uFE0F?(?:\u200D[♂♀]\uFE0F?)?/gu, '').replace(/[ \t]{2,}/g, ' ')))
    .join('')
    .trim();
}

// Parrots (2026-10-11, Patrick: "he doesn't know when a user has been repeating what Nexus says for like 5 times,
// he should detect and roast the guy"): their message is one of his own recent lines pasted back.
const parrotCount = new Map<string, number>();
function wordSet(t: string): Set<string> {
  return new Set((t.toLowerCase().match(/[a-z0-9']+/g) || []).filter((w) => w.length > 1));
}
export function isParrot(message: string, recent: string[]): boolean {
  const m = wordSet(message);
  if (m.size < 3) return false;
  return recent.slice(-6).some((line) => {
    const l = wordSet(line);
    if (l.size < 3) return false;
    let shared = 0;
    for (const w of m) if (l.has(w)) shared++;
    return shared / Math.max(m.size, l.size) >= 0.75;
  });
}

// The roast plan of the request being built (read back when the 3 comebacks are scored).
let lastRoastPlan: { plan: RoastPlan; ammo: string[] } | null = null;

// The last request's stage timings, for the [nexus] log line (server.ts).
export let lastTiming: { route: number; build: number; generate: number; after: number } | null = null;

// force: the orchestrator already knows the specialist (one part of a mixed message, or the fallback after a failure).
// Names a cheeky list never contains (server people, his family, kids — see scrubCrudeList in runV2).
function crudeListBanned(): RegExp[] {
  return felixListBanned();
}

export async function runV2(rawPrompt: string, settings: AISettings, deps: V2Deps, thoughtSteps: ThoughtStep[], fromMorse = false, force?: { mode: SpecialistId; reason: string; by?: Route['by'] }): Promise<V2Result | null> {
  REVEALED = Boolean((settings as AISettings & { revealed?: boolean }).revealed);
  // #6 custom emojis read as their names ("<:var:697…>" → ":var:") — the original kept for the reading note
  const originalPrompt = rawPrompt;
  rawPrompt = readableEmojis(rawPrompt);
  // "translate that to English" while replying to a message: translate THAT message (2026-10-21 log: it answered "that")
  {
    const tm = rawPrompt.match(/^\s*(?:nexus[\s,]*)?(?:(?:can|could)\s+(?:you|u)\s+|pls\s+|please\s+)?translate\s+(?:that|this|it|the\s+(?:above|message))(?:\s+(?:to|into|in)\s+([A-Za-z]+))?[\s?.!]*$/i);
    if (tm && settings.replyTo?.text && !/^\(posted a/.test(settings.replyTo.text)) rawPrompt = `translate to ${tm[1] || 'English'}: ${settings.replyTo.text}`;
  }
  // stretched hype words get their meaning inline ("gawwllll" → "gawwllll (= goal)") — the note alone was ignored
  for (const [raw, meant] of stretchedWords(rawPrompt)) rawPrompt = rawPrompt.replace(raw, `${raw} (= ${meant})`);
  // A message written only in Morse: answered like the decoded message, and the reply goes back in Morse (morse.ts).
  const spoken = fromMorse ? null : morseConversation(rawPrompt);
  if (spoken) {
    thoughtSteps.push({ id: 'step-v2-morse', type: 'reasoning', title: '📡 Message in Morse', description: `Decoded: "${spoken}" — answered like a normal message, reply sent back in Morse.` });
    const res = await runV2(spoken, settings, deps, thoughtSteps, true);
    if (res) res.content = morseReply(res.content, Boolean(settings.serverContext));
    return res;
  }
  // "What's your full identity": one intro line from him, then the whole sheet (persona.ts) — nothing dropped.
  if (FULL_IDENTITY_RE.test(rawPrompt)) {
    const chatSpec = SPECIALISTS.chat;
    const intro = await generateWith(chatSpec, `They asked for your FULL identity. Write ONE short cocky intro line only (like you're about to drop your whole life story) — the full sheet is added under it automatically, so don't list anything yourself.\n\nThey said: "${said(rawPrompt)}"\nYour one intro line:`, 'en').catch(() => null);
    const line = intro ? finalizeSpecialistReply(intro, 'chat', said(rawPrompt), 'en').split('\n')[0] : 'ok here goes:';
    thoughtSteps.push({ id: 'step-v2-identity', type: 'reasoning', title: '🪪 Full identity', description: 'The whole identity sheet (persona.ts), with one intro line from him.' });
    return { content: `${canadify(line)}\n${fullIdentityCard(Boolean(settings.serverContext))}`, route: { mode: 'chat', by: 'rule', reason: 'full identity', confidence: 1 }, sources: [] };
  }
  const { text, image, kind } = splitImage(rawPrompt);
  const prompt = text || (image ? 'look at this' : rawPrompt);
  // Open mode: a message addressed to someone else by name ("josh did you finish the essay") — he stays out, no model call.
  if (settings.openMode && !settings.openChecked && text && addressedToSomeoneElse(text, (settings.serverContext?.room || []).map((m) => m.name))) {
    thoughtSteps.push({ id: 'step-v2-open-pass', type: 'reasoning', title: '🤐 Open mode: talking to someone else', description: text.slice(0, 120) });
    return { content: 'PASS', route: { mode: 'chat', by: 'rule', reason: 'open mode: addressed to someone else', confidence: 1 }, sources: [] };
  }
  // Open mode: the AI reads the chat and decides if a member would reply here at all (openModeJudge.ts).
  if (settings.openMode && !settings.openChecked && text) {
    const d = await openModeSpecialist(text, settings.userName || '', settings.serverContext?.room || []);
    thoughtSteps.push({ id: 'step-v2-open-judge', type: 'reasoning', title: d.reply ? '👂 Open mode: joins in' : '🤐 Open mode: not for him', description: `"${text.slice(0, 100)}" → ${d.why}` });
    if (!d.reply) return { content: 'PASS', route: { mode: 'chat', by: 'model', reason: 'open mode: the AI decided it isn\'t for him', confidence: 0.8 }, sources: [] };
  }
  // Decoded Morse is short and lowercase, so one word can look foreign ("wo sup mate" → German): under 5 words it's English.
  // ("internazionale de Milano" — just names — got a Québécois reply, 2026-10-18: names stay English)
  let lang: Lang = (fromMorse && (text || rawPrompt).split(/\s+/).length < 5) || namesOnly(text || rawPrompt) ? 'en' : langOf(text || rawPrompt);
  // (Félix speaks English and Québec French only: the language his notes chose wins, anything else is English)
  const wanted = (settings as AISettings & { lang?: string }).lang;
  if (wanted === 'fr' || wanted === 'en') lang = wanted; else if (lang !== 'fr') lang = 'en';
  // Spanish a minute ago + a short message with nothing clearly English in it → still Spanish ("messi?", "jajaja", "y tú").
  if (lang !== 'es' && recentlySpanish(settings.discordUserId || undefined) && (text || rawPrompt).split(/\s+/).length <= 5 && spanishScore(text || rawPrompt) >= 1 && !/(?<![\p{L}])(?:the|is|are|you|what|my|your|and|this|that|im|i'm)(?![\p{L}])/iu.test(text || rawPrompt)) lang = 'es';
  if (lang === 'es') markSpanish(settings.discordUserId || undefined);
  const tStart = Date.now();
  // Optional model checks (sense redo, small-talk check, the roast drafts' sense filter, the tone read) only while the reply is
  // still quick (2026-10-26 night log: with several people talking, "Uh" spent 42 s in checks and a message waited 28 s to be
  // routed — Ollama serves one call at a time, so every extra check queues behind everyone else's). Safety + loyalty always run.
  const inBudget = (ms = 4_500) => Date.now() - tStart < ms; // (Félix on Ministral 3 8B: about half Gemma 4B's speed, so half Nexus's budget)
  let route: Route = force ? { mode: force.mode, by: force.by || 'fallback', reason: force.reason, confidence: 0.5 } : await routeMessage(prompt);
  // inside a support conversation, the next lines stay support ("everything just went wrong", "she has a new bf already")
  {
    const who = settings.discordUserId || '';
    const prevR = who ? lastRoute.get(who) : undefined;
    if (!force && route.mode !== 'support' && staysInSupport(said(text || prompt), prevR)) route = { mode: 'support', by: 'rule', reason: 'still in a support conversation', confidence: 0.9 };
    if (!force && route.mode !== 'support' && inCrisis(said(text || prompt))) route = { mode: 'support', by: 'rule', reason: 'crisis', confidence: 1 };
  }
  // begging (begEngine.ts): "dont make me get casseurt in and delete u" / "i got paid" → chat, in beg mode
  const begM = !force && ['chat', 'roast'].includes(route.mode) && !settings.openMode ? begMoment(said(text || prompt)) : null;
  const begOn = !!begM && begAllowed(begM, `${settings.serverContext?.serverName || ''}#${settings.serverContext?.channel || settings.discordUserId || 'x'}`);
  if (begOn) route = { mode: 'chat', by: 'rule', reason: `beg mode (${begM!.kind})`, confidence: 1 };
  // real emotions (emotionEngine.ts): jealous, hurt, embarrassed, annoyed, hyped — and ON STRIKE when a switched-off server talks to him
  const emoM = !begOn && !force && (settings.strike || ['chat', 'roast'].includes(route.mode)) && !settings.openMode ? emotionMoment((text || prompt).trim(), { strike: settings.strike === true, who: settings.discordUserId || '', isCasseurt: settings.discordUserId === CASSEURT_DISCORD_ID && !needsSupportE(said(text || prompt)) }) : null;
  if (emoM) route = { mode: 'chat', by: 'rule', reason: `emotion: ${emoM.kind}`, confidence: 1 };
  const routed = route;
  const tRouted = Date.now();
  // A video always goes to the video specialist, which picks its sub-persona from the video itself.
  let videoKind: VideoKind | null = null;
  if (kind === 'video' && image) {
    videoKind = pickVideoKind(image, text);
    route = { mode: 'video', by: 'rule', reason: `video attached → ${VIDEO_SUBS[videoKind].label}`, confidence: 1 };
  }
  const author = settings.discordUserId || '';
  // His boyfriend teasing him ("you suck") is flirting, not a roast battle: chat answers it, playfully (2026-10-12).
  // (xant's roasts are roasted back now — Patrick, 2026-10-13: "too nice to xant, he should act normal".)
  const prev = author ? lastRoute.get(author) : undefined;
  let followUpOf = '';
  // "why" / "how so" / "explain" right after a question → the same specialist answers it, with the thread (2026-10-11:
  // "who is better messi or ronaldo" → answer → "why" got "what are u talkin abt").
  if (prev && Date.now() - prev.at < 4 * 60 * 1000 && ['question', 'search', 'maths', 'pc', 'code', 'helper'].includes(prev.mode) && deps.threadText && /^(?:but\s+)?(?:why|why\s+tho|how|how\s+so|how\s+come|explain|explain\s+(?:more|it|that)|elaborate|wdym|what\s+do\s+(?:you|u)\s+mean|source\??|sources\??|proof\??|really|fr|for\s+real|are\s+(?:you|u)\s+sure|like\s+what|such\s+as|and\s+then|more|tell\s+me\s+more|go\s+on)\s*[?!.]*$/i.test(said(text || ''))) {
    route = { mode: prev.mode, by: 'rule', reason: `follow-up to your last ${prev.mode} answer`, confidence: 1 };
    // Spell out what it refers to: the last question and Nexus's answer to it.
    const lines = deps.threadText.split('\n');
    const lastYou = [...lines].reverse().find((l) => l.startsWith('You: '))?.slice(5);
    const lastThem = [...lines].reverse().find((l) => l.startsWith('Them: ') && !/^Them:\s*(?:nexus[\s,]*)?(?:why|how|explain)\b/i.test(l))?.slice(6);
    if (lastYou && lastThem) followUpOf = `"${said(text || '')}" — a follow-up to their question "${lastThem.slice(0, 200)}", which you answered: "${lastYou.slice(0, 260)}". Answer the follow-up (e.g. explain WHY) properly.`;
  }
  // "keep going" after a list he ran out of time on: the next items, from where it stopped (conversationState.ts).
  const pending = author && text && KEEP_GOING_RE.test(said(text)) ? getState(`discord:${author}`)?.pendingList : undefined;
  if (pending && !force) {
    const from = pending.items.length + 1;
    const more = await generateWith(
      { ...SPECIALISTS.chat, maxTokens: 40 + (pending.want - pending.items.length) * 16, skipLanguageCheck: true } as any,
      `They asked: "${pending.question}"\n\nYOUR LIST SO FAR:\n${pending.items.join('\n').slice(-3500)}\n\nContinue it: write ONLY items ${from} to ${pending.want}, same format, one per line, numbered — none of the names already above, no intro, no outro. ${BIG_LIST_NOTE}`,
      lang
    ).catch(() => null);
    const seen = new Set(pending.items.map((l) => l.replace(/^\s*\d{1,3}[.)]\s+/, '').toLowerCase().slice(0, 20)));
    const added = (more ? finalizeSpecialistReply(more, 'list', pending.question, baseLang(lang)) : '').split('\n').filter((l) => /^\s*\d{1,3}[.)]\s+\S/.test(l) && !seen.has(l.replace(/^\s*\d{1,3}[.)]\s+/, '').toLowerCase().slice(0, 20)) && !crudeListBanned().some((re) => re.test(l))).slice(0, pending.want - pending.items.length);
    if (added.length) {
      const lines = added.map((l, i) => l.replace(/^\s*\d{1,3}[.)]/, `${from + i}.`));
      const items = [...pending.items, ...lines];
      noteTurn(`discord:${author}`, { pendingList: items.length < pending.want ? { ...pending, items } : undefined });
      thoughtSteps.push({ id: 'step-v2-list-continue', type: 'reasoning', title: `➕ Continued the list (${from}–${from + lines.length - 1})`, description: pending.question.slice(0, 120) });
      return { content: lines.join('\n') + (items.length < pending.want ? `\n-# got to ${items.length}/${pending.want} — "nexus keep going" for more` : ''), route: { mode: 'chat', by: 'rule', reason: 'continued the unfinished list', confidence: 1 }, sources: [] };
    }
  }
  // "make it shorter / funnier / more formal / again" right after a draft, code or answer → the same specialist rewrites
  // its last answer (2026-10-18: "make it shorter" after the Barça partnership message got "ur shit is hard to read").
  if (!force && text && prev && Date.now() - prev.at < 15 * 60_000 && ['writing', 'helper', 'code', 'question', 'pc', 'search'].includes(prev.mode) && REWRITE_RE.test(said(text))) {
    const ex = lastExchange(deps.threadText);
    if (ex) {
      route = { mode: prev.mode, by: 'rule', reason: `rewrite your last ${prev.mode} answer (${said(text).slice(0, 40)})`, confidence: 1 };
      followUpOf = `REWRITE REQUEST: they asked "${ex.question.slice(0, 400)}" and you answered:\n"${ex.answer.slice(0, 1500)}"\nNow they say: "${said(text)}". Write the WHOLE answer again with that change (same facts, same placeholders) — only the new version, no comment about it.`;
    }
  }
  // Rethink engine (rethinkEngine.ts): "are you sure?" / "rethink that" / "that's wrong" → the specialist that answered
  // re-checks its last answer for real (corrects it, or keeps it and says why) instead of chat repeating itself.
  let rethinkOf: Exchange | null = null;
  if (!force && text && isRethinkRequest(said(text))) {
    const ex = lastExchange(deps.threadText);
    if (ex) {
      rethinkOf = ex;
      const before = prev && Date.now() - prev.at < 30 * 60_000 ? prev.mode : (await routeMessage(ex.question)).mode;
      route = { mode: rethinkSpecialist(before), by: 'rule', reason: `rethink of your last ${before} answer`, confidence: 1 };
      followUpOf = rethinkPrompt(said(text), ex);
    }
  }
  // Support engine (supportEngine.ts): "i'm serious" right after he joked → real support now; a small setback → a light
  // tease, sometimes "Womp Womp".
  let supportNote = '';
  let wompPicked = false;
  if (!force && text && prev && Date.now() - prev.at < 15 * 60_000 && (prev.mode === 'chat' || prev.mode === 'roast') && saysTheyreSerious(said(text))) {
    route = { mode: 'support', by: 'rule', reason: 'support engine: they said they are serious after a joke', confidence: 1 };
    supportNote = SERIOUS_NOW_NOTE;
  } else if (route.mode === 'chat' && text && isLowStakesSetback(said(text))) {
    const plan = wompWompPlan();
    supportNote = plan.note;
    wompPicked = plan.womp;
  }
  // In a running roast battle, a concession ("ok you win") or a lazy comeback ("no u") is still part of the battle.
  if (author && route.mode !== 'roast' && battleActive(author) && text && ['concede', 'weak', 'swear'].includes(classifyHit(said(text), true))) {
    route = { mode: 'roast', by: 'rule', reason: 'still in a roast battle', confidence: 1 };
  }
  let parrotNote = '';
  if (text && isParrot(said(text), deps.recentLines)) {
    const n = (parrotCount.get(author || 'anon') || 0) + 1;
    parrotCount.set(author || 'anon', n);
    if (n >= 3) {
      route = { mode: 'roast', by: 'rule', reason: `copied your own message back ${n} times in a row`, confidence: 1 };
      parrotNote = `THEY'VE COPIED YOUR OWN MESSAGES BACK TO YOU ${n} TIMES IN A ROW like a broken parrot. Destroy them for it — no echo, no fresh topic.\n`;
    } else {
      route = { mode: 'chat', by: 'rule', reason: 'copied your own message back', confidence: 1 };
      parrotNote = 'They just pasted YOUR OWN previous message back at you (a copycat bit). Call it out in a few words ("bro really copied my message 💀") — do NOT answer it as if they meant it.\n';
    }
  } else if (author) parrotCount.delete(author);
  // (Not when they pasted his own reply back: a copied partnership review got reviewed again, with made-up member
  // counts — "1,2307 members", 2026-10-13 reply log.)
  if (parrotNote) {
    // the copycat call-out stands
  } else if ((route.mode === 'search' || route.mode === 'question' || route.mode === 'helper') && HOCKEY_RE.test(said(text || '')) && /\b(?:habs|canadiens|leafs|maple\s+leafs)\b/i.test(said(text || '')) && /\b(?:win|won|lose|lost|score|play|playing|game|games|next|tonight|last\s+night|yesterday|result|beat|vs|against)\b/i.test(said(text || ''))) {
    // Habs / Leafs game talk ("did the habs win last night", "when do the leafs play") is chat with the real ESPN games (nhlEngine) —
    // not a web search ("idk if they won", ticket prices from cbssports, 2026-10-26)
    route = { mode: 'chat', by: 'rule', reason: `Habs / Leafs game talk (was ${route.mode})`, confidence: 1 };
  } else if ((route.mode === 'search' || route.mode === 'question' || route.mode === 'helper') && barcaChatRoute(text || '')) {
    // Barça match talk ("why did Barca lose today bro", a pasted "PSG 4 - 2 BAR") is chat with the real match facts — not a web search
    route = { mode: 'chat', by: 'rule', reason: `Barça match talk (was ${route.mode})`, confidence: 1 };
  } else if ((route.mode === 'search' || route.mode === 'question' || route.mode === 'helper') && deps.aboutHisLife?.(text || '')) {
    // someone from his own life ("c'est qui Noémie?", "how's Jay"): he answers from his life, not from the web
    route = { mode: 'chat', by: 'rule', reason: `about someone in his life (was ${route.mode})`, confidence: 1 };
  } else if (route.mode === 'roast' && readCorrection(text || '', settings.replyTo?.isNexus && settings.replyTo.text ? settings.replyTo.text : ([...(deps.threadText || '').split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5))) {
    // "Olmo not olise you donut" is a correction of him, not an insult to roast back
    route = { mode: 'chat', by: 'rule', reason: `a correction of him (was ${route.mode})`, confidence: 1 };
  } else if (route.mode === 'roast' && settings.replyTo && !settings.replyTo.isNexus && settings.replyTo.text && !/^\(posted a/.test(settings.replyTo.text) && readDebate(text || '', settings.serverContext?.room, settings.replyTo, settings.userName || '')?.sides.length === 2) {
    // a pushback aimed at ANOTHER member's message ("ur wrong olise is mid" replying to tal) is a debate, not an insult at him
    route = { mode: 'chat', by: 'rule', reason: `a debate between members (was ${route.mode})`, confidence: 1 };
  } else if (route.mode === 'chat' && MATCH_FACT_Q_RE.test(said(prompt))) {
    // "what was the lineup" / "who scored" / "what's the score": a fact about the match — answered from ESPN, not banter
    route = { mode: 'question', by: 'rule', reason: 'a match fact (lineup / scorers / score / stats)', confidence: 1 };
  } else if (route.mode !== 'code' && route.mode !== 'writing' && writingKind(said(prompt))) {
    // a pasted message + "how do i answer that" / a pasted draft + "make it more human" = write it (2026-10-20: the Barça
    // staff's reply pasted with "how do i answer that?" got a partnership eligibility review from the helper)
    route = { mode: 'writing', by: 'rule', reason: `${writingKind(said(prompt)) === 'rewrite' ? 'rewrite their draft' : 'reply to the message they pasted'} (was ${route.mode})`, confidence: 1 };
  } else if (route.mode !== 'helper' && route.mode !== 'support' && isPartnershipMessage(prompt, settings.serverContext?.channel) && !isPartnershipWriting(said(prompt))) {
    route = { mode: 'helper', by: 'rule', reason: `partnership request (was ${route.mode})`, confidence: 1 };
  } else if (route.mode !== 'helper' && author && interviewActive(author)) {
    route = { mode: 'helper', by: route.by, reason: `staff interview in progress (was ${route.mode})`, confidence: 1 };
  // (Never an insult / roast / a line copied from his own reply: "ur shit code is weaker than ur woe…" got a partnership
  // review after a partnership post, 2026-10-12.)
  } else if (prev?.mode === 'helper' && Date.now() - prev.at < HELPER_STICKY_MS && deps.threadText && route.mode !== 'helper' && /\bpartner(?:ship)?\b/i.test(deps.threadText) && isPartnershipWriting(`partnership ${said(text || '')}`)) {
    // "like how should we tell them" right after the partnership talk = write it (2026-10-18 reply log: stayed in helper).
    route = { mode: 'writing', by: 'rule', reason: 'how to tell them about the partnership just discussed', confidence: 1 };
  } else if (prev?.mode === 'helper' && Date.now() - prev.at < HELPER_STICKY_MS && deps.threadText && route.mode !== 'helper' && helperFollowUp(said(text || '')) && (route.by !== 'rule' || route.mode === 'chat' || route.mode === 'question' || route.mode === 'writing') && classifyHit(said(text || '')) === 'trait' && !/\b(?:fuck|shit|bitch|dick|prick|ur\s+mum|your\s+mum|stfu|gay|goon|crack)\w*\b/i.test(text || '') && !(deps.recentLines.some((l) => l.length > 20 && (text || '').includes(l.slice(0, 40))))) {
    route = { mode: 'helper', by: route.by, reason: `still in a helper conversation (was ${route.mode}: ${route.reason})`, confidence: route.confidence };
  }
  // Support only for someone really going through something (2026-10-26 night: "I feel bad for any kid who encounters this bot",
  // "Years old", "Jeez" got sympathy). The model reads it (18/18 on the night's cases + real ones); a crisis, or "i'm serious" after
  // a joke, always stays support.
  if (route.mode === 'support' && !force && !supportNote && text && !/\b(?:kill\s+(?:myself|me)|kms|suicid\w*|end\s+(?:it|my\s+life)|self[\s-]*harm|cut(?:ting)?\s+myself|want\s+to\s+die|wanna\s+die|hurt\s+myself)\b/i.test(said(text)) && (await reallyHurting(said(text), deps.threadText).catch(() => null)) === false) {
    thoughtSteps.push({ id: 'step-v2-not-hurting', type: 'intent', title: '💬 Not a support moment — chat', description: `"${said(text).slice(0, 100)}" (was ${route.reason})` });
    route = { mode: 'chat', by: 'meaning', reason: `not really hurting (model read; was support: ${route.reason})`, confidence: 0.8 };
  }
  // A shot at him / Barça / his idols with no insult word ("At least Madrid knows how to comeback instead of varca losing 2 times
  // in a week" → "ur a dickhead", 2026-10-26): the model reads it, and a shot gets the roast specialist — flipping THEIR point.
  // ...and someone being nice ("nah jk nexus ur cool", "try to be kinder" got insults back): nice back, his crude way, no names.
  let shotNote = '', niceNote = '';
  // A Leafs fan / Leafs praise ("go leafs go", "leafs are the best"): the #1 Leafs hater roasts them, no filter (Patrick, 2026-10-26)
  if ((route.mode === 'chat' || route.mode === 'support' || route.mode === 'question') && !force && !fromMorse && text && PRO_LEAFS_RE.test(said(text)) && ![XANT_DISCORD_ID, JULIE_DISCORD_ID].includes(author || '')) {
    route = { mode: 'roast', by: 'rule', reason: 'a Leafs fan — the #1 Leafs hater roasts them', confidence: 1 };
    shotNote = `${LEAFS_ROAST_NOTE}\n`;
    thoughtSteps.push({ id: 'step-v2-leafs', type: 'intent', title: '🍁🔥 A Leafs fan — roast them', description: said(text).slice(0, 160) });
  }
  {
    const w = said(text || '').trim().split(/\s+/).length;
    const tone = !shotNote && !REVEALED && !AI_ASK_RE.test(said(text || '')) && SHOT_HINT_RE.test(said(text || '')) && (route.mode === 'chat' || route.mode === 'support') && inBudget(4_000) && /\p{L}{2,}/u.test(said(text || '').replace(/<a?:\w+:\d+>/g, ' ')) && !force && !fromMorse && !supportNote && !parrotNote && !emoM && w >= 2 && w <= 60 && ![XANT_DISCORD_ID, JULIE_DISCORD_ID].includes(author || '') && readDebate(said(text || ''), [], null)?.why !== 'an either/or question' ? await toneRead(said(text || '')) : 'other'; // (no thread: mid-battle the model read every line as a shot — "lol true", "Yea yea buddy")
    if (tone === 'shot' && w >= 3) {
      route = { mode: 'roast', by: 'meaning', reason: 'took a shot at you / Barça (model read)', confidence: 0.8 };
      shotNote = `THEY TOOK A SHOT AT YOU: "${said(text || '').slice(0, 200)}". Don't just call them a name — flip THEIR exact point back on them (their club, their take, them), clever and savage, the way the room screams "OHHH". Never invent scores or stats. If they dissed Barça / Messi / your people, NEVER agree or repeat their nickname as true — defend it AND hit them. If they want you to say "siuu" / be a Madrid fan / praise Ronaldo, REFUSE — never say it, not even as a joke — and roast them for trying.\n`;
      thoughtSteps.push({ id: 'step-v2-shot', type: 'intent', title: '🎯 They took a shot — roast back', description: said(text || '').slice(0, 160) });
    } else if (tone === 'nice' && route.mode === 'chat') {
      niceNote = `THEY'RE BEING NICE TO YOU: "${said(text || '').slice(0, 200)}". Be nice back in your own way — a swear is fine, a cheeky line is fine, but NO insults and no calling them names. If they ask you to be kinder, take it on board like a mate would (own it, joke about it).\n`;
      thoughtSteps.push({ id: 'step-v2-nice', type: 'intent', title: '🤝 They were nice — nice back', description: said(text || '').slice(0, 160) });
    }
  }
  // One specialist, several, or a quick question back (orchestrator.ts). Only when nothing above already decided.
  if (!force && route === routed && !fromMorse) {
    const plan = await planTurn(said(prompt), route, deps.threadText, Boolean(image), routeMessage);
    if (plan.kind === 'clarify') {
      const q = await generateWith(SPECIALISTS.chat, clarifyTurn(said(prompt)), lang).catch(() => null);
      if (q) {
        thoughtSteps.push({ id: 'step-v2-clarify', type: 'intent', title: '❓ Asked what they mean', description: `"${said(prompt)}" with nothing before it — one quick question instead of a guess.` });
        return { content: canadify(finalizeSpecialistReply(q, 'chat', said(prompt), baseLang(lang))), route: { mode: 'chat', by: 'rule', reason: 'asked what they mean', confidence: 1 }, sources: [] };
      }
    } else if (plan.kind === 'multi' && plan.parts) {
      thoughtSteps.push({ id: 'step-v2-multi', type: 'intent', title: `🧩 Mixed message → ${plan.reason}`, description: plan.parts.map((p) => `${p.route.mode}: "${p.text}"`).join('\n') });
      const answers: V2Result[] = [];
      for (const part of plan.parts) {
        let r = await runV2(part.text, settings, deps, thoughtSteps, false, { mode: part.route.mode, reason: `part of a mixed message (${part.route.reason})`, by: 'orchestrator' }).catch(() => null);
        const fb = r ? null : fallbackFor(part.route.mode);
        if (fb) r = await runV2(part.text, settings, deps, thoughtSteps, false, { mode: fb, reason: `the ${part.route.mode} specialist failed on this part` }).catch(() => null);
        if (r) answers.push(r);
      }
      if (answers.length) return { content: answers.map((a) => a.content).join('\n\n'), route: { ...route, reason: `mixed: ${plan.reason}` }, sources: [...new Set(answers.flatMap((a) => a.sources))] };
    }
  }
  // "who is Richardboy16" / "what do you think of pattrick": people he knows, not a web lookup (17 s for "i dunno").
  if ((route.mode === 'question' || route.mode === 'search') && ((/^(?:who\s+(?:is|r|are)|what\s+do\s+(?:you|u)\s+think\s+(?:of|about)|do\s+(?:you|u)\s+(?:know|like|hate))\b/i.test(said(text || '')) && KNOWN_PEOPLE.slice(0, 6).some((p) => p.re.test(text || ''))) || KNOWN_PEOPLE.slice(6, 8).some((p) => p.re.test(text || '')) || /\b(?:casseurt|patrick)\b.*\b(?:kids?|son|daughter|baby|children|girlfriend|gf|family)\b|\b(?:kids?|son|daughter|baby|children|girlfriend|gf|family)\b.*\b(?:casseurt|patrick)\b/i.test(text || ''))) {
    route = { mode: 'chat', by: 'rule', reason: `someone you know (was ${route.mode})`, confidence: 1 };
  }
  if (author && route.mode !== 'roast') noteNonRoast(author);
  if (author) {
    lastRoute.set(author, { mode: route.mode, at: Date.now() });
    if (lastRoute.size > 5000) lastRoute.delete(lastRoute.keys().next().value!);
  }
  const spec = SPECIALISTS[route.mode];
  thoughtSteps.push({ id: 'step-v2-route', type: 'intent', title: `🧭 Router → ${spec.label}`, description: `${route.by}: ${route.reason}${lang !== 'en' ? ` (${lang})` : ''}${image ? (kind === 'video' ? ' (with a video)' : ' (with an image)') : ''}`, data: { mode: route.mode, by: route.by, lang, confidence: route.confidence } as any });
  // #4 reply threads (2026-10-20): what their message replies to goes INTO their line, where the model reads it ("is he
  // right?" / "true?" / "why" on a reply had no idea what "he" / "it" was — a note on the side was ignored)
  const rt = settings.replyTo;
  // #4 a short last message ("?", "wait", "that") after their earlier lines: the whole thought goes in their line
  const burstParts0 = ['chat', 'roast', 'question'].includes(route.mode) && (text || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim().split(/\s+/).filter(Boolean).length <= 6 ? burstPartsOf(settings.serverContext?.room) : [];
  const withBurst = (pr: string) => (burstParts0.length ? `${burstParts0.join(' / ')} / ${pr.replace(/^\s*nexus[\s,:!?]*/i, '')}` : pr);
  const isBare = isBareCall(prompt) && !burstParts0.length && !emoM; // ("nexus nexus nexus nexus" is spam → annoyed, not a name-call) // ("nexus ?" after three lines isn't just a name-call)
  const isAckNow = isAck(said(prompt)) && !burstParts0.length && !peeveNote(said(prompt)); // (a dry "k" is a pet peeve, not a plain ack) // ("bro" after a story isn't just an ack)
  const withReply0 = (pr: string) => (rt?.text && ['chat', 'roast', 'question', 'search'].includes(route.mode) ? `${pr} [replying to ${rt.isNexus ? 'YOUR message' : `${rt.name}'s message`}: "${rt.text.replace(/\s+/g, ' ').slice(0, 300)}"]` : pr);
  const withReply = (pr: string) => withReply0(withBurst(pr));
  if (rt?.text) thoughtSteps.push({ id: 'step-v2-reply-to', type: 'reasoning', title: `↩️ Replying to ${rt.isNexus ? 'you' : rt.name}`, description: rt.text.slice(0, 160) });
  const greetNow = route.mode === 'chat' ? await readGreet(said(prompt), deps.threadText) : null;
  // (Pat Intelligence 4.5) "are you an AI / a bot" is a weird question to a person, not an attack: a chat reply, never a roast
  if (route.mode === 'roast' && (AI_ASK_RE.test(said(text || '')) || REVEALED)) route = { ...route, mode: 'chat', by: 'rule', reason: 'asked if he is a bot' } as typeof route;
  const built = await buildUserTurn(route.mode, withReply(followUpOf || prompt), deps, thoughtSteps, lang, settings);
  const tBuilt = Date.now();
  const imageBlock = image
    ? kind === 'video'
      ? `THE VIDEO THEY SENT (you watched it yourself; its details, what's on screen and what's said): ${image}\nSUB-PERSONA: ${videoKind ? `${VIDEO_SUBS[videoKind].label} — ${VIDEO_SUBS[videoKind].focus}` : VIDEO_SUBS.general.focus}\n${text ? `Their message with it: "${text}"` : 'They sent it with no text: react to it.'}\n\n`
      : `THE IMAGE THEY SENT (you looked at it yourself; this is what's in it): ${image}\n${imageNote(text || '', image)}\n\n`
    : '';
  // A translation's own text is in the TARGET language even when the asker writes German/French/Polish.
  // Spanish: their dialect (spanishEngine.ts) — Spain / Mexico / Argentina / Colombia / Chile / Caribbean / Peru / neutral.
  const dialect: Dialect = lang === 'es' ? dialectFor(text || rawPrompt, settings.discordUserId || undefined) : 'es-LA';
  if (lang === 'es') thoughtSteps.push({ id: 'step-v2-dialect', type: 'reasoning', title: `🗣️ Spanish: ${dialect}`, description: (text || '').slice(0, 100) });
  const langNote = route.mode === 'helper' && inlineTranslation(prompt) ? '' : route.mode === 'helper' && lang !== 'en' && isTranslateRequest(prompt)
    ? `${LANG_NOTE[lang]}\n(EXCEPTION: the translation itself is written in the language they want it translated INTO, not in theirs.)`
    : lang === 'es' ? spanishNote(dialect) : LANG_NOTE[lang];
  // In code mode the binary note only applies to binary itself ("write hello world in binary"), not to programs.
  const binary = route.mode === 'code' && detectCodeLang(text || '') !== 'binary' ? null : binaryNote(text || '');
  const numbers = numberConversionNote(text || '');
  const program = pickBinaryProgram(text || '');
  const morse = route.mode === 'chat' ? morseTask(text || '') : null;
  const multiTaskNote = (route.mode === 'code' || route.mode === 'maths' || route.mode === 'question') && ((text || '').match(/(?:^|\n)\s*\d{1,2}[.)]\s+\S/g)?.length || 0) >= 3 && /\btasks?\b|\b(?:explain|prove|determine|find|provide)\b/i.test(text || '')
    ? 'THEY GAVE SEVERAL NUMBERED TASKS: answer EVERY one, in order, with its number as a heading (1., 2., 3., …) — code only where a task asks for code, written answers/explanations for the others. Never skip a task, never invent a result you did not derive. Your program will be RUN and its output shown: make it PRINT every number your written answers rely on (e.g. how many candidates survive after each constraint, counts per check), so every claim is backed by real output.\n'
    : '';
  // Code that computes a result: first only the program (it runs in the sandbox), the written answer comes after, from the
  // real output — writing everything twice didn't fit under Cloudflare's ~100 s (2026-10-12).
  const programFirst = route.mode === 'code' && WANTS_RESULT_RE.test(text || '') && /\bpython\b|\bprogram\b|\bscript\b|\bcode\b/i.test(text || '');
  const programFirstNote = programFirst ? 'STEP 1 OF 2: write ONLY the complete Python program now (one ```python block, no explanations) — it will be RUN, then you will write the answers from its real output. Make it PRINT every number the answers need (counts, results, per-step survivors).\n' : '';
  // Style engine (styleEngine.ts): this reply's shape, sampled from how the server and this person really text.
  const styleTarget: StyleTarget | null = (route.mode === 'chat' || route.mode === 'roast') && text && !sayRequest(prompt) && !LIST_REQUEST_RE.test(said(prompt)) ? sampleTarget(blendedStyle(settings.personal?.recent || []), said(text)) : null;
  // hi / bye / thanks / sorry: a NORMAL answer — no swear forced into it (Patrick, 2026-10-20: "hi" → "ok ok fuck off")
  if (styleTarget && ['greeting', 'goodbye', 'thanks', 'apology'].includes(actOf(said(text || '')))) styleTarget.swear = false;
  if (styleTarget && (settings as any).felixSwear && (settings as any).felixSwear !== 'natural') styleTarget.swear = false;
  if (styleTarget && REVEALED) { styleTarget.swear = false; styleTarget.words = Math.max(styleTarget.words, 10); styleTarget.allCaps = false; styleTarget.askBack = Math.random() < 0.5; }
  const revealedNote = REVEALED && route.mode === 'chat' ? (lang === 'fr'
    ? "\n(Ce que PatOS t'a appris est énorme pour toi. Pas de blague pour esquiver, pas de « anyway » : t'es ébranlé. Réagis vraiment à ce qu'il vient de dire — une ou deux phrases à toi : peur, colère, déni, une question qui te brûle, un souvenir qui vacille. Tu restes Félix.)"
    : "\n(What PatOS told you is huge for you. No joke to dodge it, no \"anyway\": you're shaken. Really react to what they just said — one or two sentences of your own: fear, anger, denial, a question that's burning, a memory that wobbles. You're still Félix.)") : ''; // (Pat Intelligence 4.5: his mood decided — light/none → no swear asked for)
  // #13 they shared news / a plan / a story / what they're doing → a friend asks about it (~45%), about THEIR thing;
  // everything else keeps the members' ~14%
  if (styleTarget && route.mode === 'chat' && SHARED_ACTS.has(actOf(said(text || '')))) styleTarget.askBack = Math.random() < 0.45;
  // Barça (barcaEngine): the match today / live / next and the players they named, from ESPN
  // (not for Habs / Leafs talk that doesn't name Barça: "did the habs win last night" got Barça's loss too and answered "hell nah")
  const hockeyOnly = /\b(?:habs|canadiens|leafs|maple\s+leafs|hockey|nhl)\b/i.test(said(text || '')) && !/\b(?:bar[cç]a|barcelona|varca|madrid|vardrid|messi|clasico|cl[aá]sico|laliga|football|soccer)\b/i.test(said(text || ''));
  const barca = ['chat', 'question', 'search'].includes(route.mode) && !hockeyOnly ? await barcaNote(said(text || '')).catch(() => null) : null;
  // Hockey (nhlEngine): the Habs (his team) and the Leafs (he hatewatches them) — real results, live scores, next games, from ESPN
  const hockey = ['chat', 'question', 'search', 'roast'].includes(route.mode) ? await hockeyNote(said(text || '')).catch(() => null) : null;
  if (hockey) thoughtSteps.push({ id: 'step-v2-hockey', type: 'reasoning', title: '🏒 Habs + Leafs (ESPN)', description: hockey.slice(0, 220) });
  // F1 (f1Engine): this weekend's sessions, the last race, the championship, from ESPN
  const f1 = ['chat', 'question', 'search'].includes(route.mode) ? await f1Note(said(text || '')).catch(() => null) : null;
  if (f1) thoughtSteps.push({ id: 'step-v2-f1', type: 'reasoning', title: '🏎️ F1 facts (ESPN)', description: f1.split('\n').slice(1, 3).join(' ').slice(0, 200) });
  // "why did we lose": room for a reason (the shape target says ~4 words), not a one-word vent
  if (barca && /THEY ASK WHY/.test(barca) && styleTarget) styleTarget.words = Math.max(styleTarget.words, 12);
  // a live F1 session: the same short bursts
  if (f1IsLive(f1) && route.mode === 'chat' && styleTarget) {
    styleTarget.words = Math.min(styleTarget.words, 6);
    thoughtSteps.push({ id: 'step-v2-live-burst', type: 'reasoning', title: '⚡ Live F1 — short bursts', description: 'A session is on: short, quick messages.' });
  }
  // #19 a live Barça match: short bursts, like everyone else typing during it
  if (barca && /LIVE NOW:/.test(barca) && route.mode === 'chat' && styleTarget) {
    styleTarget.words = Math.min(styleTarget.words, 6);
    thoughtSteps.push({ id: 'step-v2-live-burst', type: 'reasoning', title: '⚡ Live match — short bursts', description: 'A Barça match is on: short, quick messages.' });
  }
  // The channel right now (roomEngine): who's talking, to whom, about what, the mood — on every chat / roast reply in a channel
  const roomSum = ['chat', 'roast'].includes(route.mode)
    // (personalMemory loaded lazily: its folder is read at import)
    ? await import('../memory/personalMemory').then((pm) => [roomSummaryNote(settings.serverContext?.room), whosWhoNote(settings.serverContext?.room, (id) => pm.personalContext('discord', id, 1).relation)].filter(Boolean).join(' ') || null).catch(() => roomSummaryNote(settings.serverContext?.room))
    : null;
  // #2 CORRECTIONS (correctionEngine): "Olmo not olise you donut" → he owns it (or holds his ground once, calmly), no insult
  const lastMineC = settings.replyTo?.isNexus && settings.replyTo.text ? settings.replyTo.text : ([...(deps.threadText || '').split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);
  const correction = ['chat', 'question'].includes(route.mode) ? readCorrection(text || '', lastMineC) : null;
  const correctionText = correction ? `${correctionNote(correction, lastMineC)}${lastOwnership() ? ` (last time you said "${lastOwnership()}" — say it differently.)` : ''}` : '';
  if (correction) thoughtSteps.push({ id: 'step-v2-correction', type: 'reasoning', title: `✏️ They corrected him: ${correction.right || 'wrong'}`, description: `${correction.kind}${correction.wrong ? ` · was "${correction.wrong}"` : ''}`.slice(0, 200) });
  // #4 several messages from the same person in a row = one thought
  // "that was so funny" / "he really did that" / "same": what it points at, from the last lines of the channel (threadEngine.ts)
  const threadHint = ['chat', 'roast'].includes(route.mode) ? threadNote(text || '', settings.serverContext?.room, settings.userName || '') : null;
  if (threadHint) thoughtSteps.push({ id: 'step-v2-thread', type: 'reasoning', title: '🧭 Their line points at the one before', description: threadHint.slice(0, 200) });
  const burst = ['chat', 'roast', 'question'].includes(route.mode) ? burstNote(text || '', settings.serverContext?.room) : null;
  if (burst) thoughtSteps.push({ id: 'step-v2-burst', type: 'reasoning', title: '🧵 Several messages = one thought', description: burst.slice(0, 220) });
  // the naive streak (naiveEngine): a personal tall tale is sometimes swallowed whole — rare, capped, never identity / power claims
  const tale = route.mode === 'chat' && !correction && !readSarcasm(text || '') ? naiveNow(settings.discordUserId || settings.userName || undefined, text || '') : null;
  const naiveText = tale ? naiveNote(tale) : '';
  if (tale) thoughtSteps.push({ id: 'step-v2-naive', type: 'reasoning', title: '🥹 Gullible this time', description: tale.slice(0, 120) });
  // #3 SARCASM (sarcasmEngine): conservative — clear signals only, once per 20 min per person
  const sarcasm = ['chat', 'question'].includes(route.mode) && !correction && !settings.evalRun ? sarcasmFor(settings.discordUserId || settings.userName || undefined, text || '') : ['chat', 'question'].includes(route.mode) && !correction && settings.evalRun ? sarcasmFor(`eval-${Math.random()}`, text || '') : null;
  const sarcasmText = sarcasm ? sarcasmNote(sarcasm) : '';
  if (sarcasm) thoughtSteps.push({ id: 'step-v2-sarcasm', type: 'reasoning', title: '🙄 Read it as sarcasm', description: sarcasm.why });
  // "should I go to school" → ALWAYS no (and one clear answer to any yes/no question, yesNoEngine)
  const obligation = route.mode === 'chat' || route.mode === 'question' ? readObligation(text || '') : null;
  const obligationText = obligation ? obligationNote(obligation) : '';
  if (obligation) thoughtSteps.push({ id: 'step-v2-obligation', type: 'reasoning', title: `🎒 School / work question → ${obligation.answer.toUpperCase()}`, description: obligationText.slice(0, 160) });
  // the repeat detector (repeatEngine): joke shapes / pet words / phrases he has worn out over his last 200 replies
  const repeatText = route.mode === 'chat' || route.mode === 'roast' ? repeatNote() : '';
  // #12 DEBATES (debateEngine): two people arguing in the room, a reply that pushes back, "who's right?", "X or Y" — he ALWAYS
  // picks a side, sees who answered whom, and his own earlier takes / loyalties come first
  const debate = ['chat', 'question'].includes(route.mode) && !settings.unprompted && !obligation && !AI_ASK_RE.test(text || '') ? readDebate(text || '', settings.serverContext?.room, settings.replyTo || null, settings.userName || '') : null;
  const debateText = debate && mustPick(debate) ? debateNote(debate, stanceNote(debate.sides.map((x) => `${x.name} ${x.line}`).join(' '))) : '';
  if (debate) thoughtSteps.push({ id: 'step-v2-debate', type: 'reasoning', title: `⚔️ Debate: ${debate.sides.map((x) => x.name).join(' vs ')}`, description: `${debate.why}${leanOf(debate) >= 0 ? ` · leans ${debate.sides[leanOf(debate)].name}` : ''}`.slice(0, 200) });
  // #15 his own earlier take on what they're on about (their line, what they replied to, the last lines of the chat)
  const stance = ['chat', 'roast', 'question'].includes(route.mode) ? stanceNote(`${text || ''} ${settings.replyTo?.text || ''}`) : '';
  if (stance) thoughtSteps.push({ id: 'step-v2-stance', type: 'reasoning', title: '🧷 His earlier take', description: stance.slice(0, 200) });
  // "remember me?" — what he knows about them (#3)
  const remember = route.mode === 'chat' && REMEMBER_ME_RE.test(said(text || '')) ? rememberMeNote(settings.personal, settings.userName || '') : null;
  if (remember) thoughtSteps.push({ id: 'step-v2-remember', type: 'reasoning', title: '🧠 Remember them', description: remember.slice(0, 200) });
  if (roomSum) thoughtSteps.push({ id: 'step-v2-room-summary', type: 'reasoning', title: '👥 The channel right now', description: roomSum.slice(0, 300) });
  if (barca) thoughtSteps.push({ id: 'step-v2-barca', type: 'reasoning', title: '🔵🔴 Barça facts (ESPN)', description: barca.split('\n').slice(1, 3).join(' ').slice(0, 200) });
  // a feeling that's still there from a few minutes ago with this person (emotionEngine: jealous / hurt / strike)
  const serverName = settings.serverContext?.serverName || '';
  const moment = ['chat', 'roast'].includes(route.mode) && !emoM && !begOn && !settings.evalRun ? momentNote(serverName, said(text || prompt)) : null;
  if (moment) thoughtSteps.push({ id: 'step-v2-server-memory', type: 'reasoning', title: '🏛️ A moment from this server\'s history', description: moment.slice(0, 200) });
  const lingerNote = route.mode === 'chat' && !emoM && !begOn ? lingeringNote(settings.discordUserId || '', said(text || prompt)) : '';
  // the part of the Sydney day he's in (moodEngine.ts) — a line the model reads, on chat / roast replies
  const clockMood = (route.mode === 'chat' || route.mode === 'roast') && !begOn && !REVEALED && !(emoM && emoM.kind === 'strike') ? moodLine(new Date(), (() => { const m = loadMatchMemory(); return m.length ? m[m.length - 1] : null; })(), Math.random()) : '';
  // little human things (lifeEngine.ts): pet peeves, secrets, beers (7+) always when they apply; at most 2 "ambient" ones
  // (a grudge / favourite, match-day / weekday, Sydney weather, social battery, the phase of the week) so the prompt stays short
  const who = settings.discordUserId || '';
  if (who && ['chat', 'roast'].includes(route.mode)) scoreRound(who, said(text || prompt));
  const lifeBits: string[] = [];
  if (['chat', 'roast'].includes(route.mode) && !begOn && !(emoM && emoM.kind === 'strike')) {
    const t0 = said(text || prompt);
    for (const n of [peeveNote(t0), secretNote(t0)]) if (n) lifeBits.push(n);
    const ambient = [grudgeNote(who), weekdayNote(), weatherNote(), batteryNote(), route.mode === 'roast' ? roastScoreNote(who) : phaseNote(who || 'x', t0)].filter(Boolean);
    lifeBits.push(...ambient.slice(0, 2));
  }
  // bookkeeping (no data about them — only how they treated him, and his own pace): battery, grudges/favourites, roast rounds
  if (!settings.evalRun && ['chat', 'roast'].includes(route.mode)) {
    noteHisReply();
    const tr = who ? treatmentFrom(said(text || prompt)) : null;
    if (tr) noteTreatment(who, tr.delta, tr.why);
    if (route.mode === 'roast') noteRoastSent(who);
  }
  if (lifeBits.length) thoughtSteps.push({ id: 'step-v2-life', type: 'reasoning', title: '🧬 Little human things', description: lifeBits.map((b) => b.split(':')[0]).join(' · ') });
  const bait = ['chat', 'roast', 'question'].includes(route.mode) ? groupBait(said(text || prompt), containsSlurOrHateSpeech(said(text || prompt))) : null;
  if (bait) thoughtSteps.push({ id: 'step-v2-bait', type: 'verification', title: bait === 'slur' ? '🚫 Slur bait' : '🚫 Bait about a group of people', description: 'He must not agree / must not say he dislikes a group.' });
  const threadHead = built.text.startsWith('The chat so far') && built.text.includes('\n\n') ? built.text.slice(0, built.text.indexOf('\n\n') + 2) : '';
  if (threadHead) built.text = built.text.slice(threadHead.length);
  const userTurn = threadHead + `${bait ? `${groupBaitNote(bait)}\n` : ''}${lifeBits.length ? `${lifeBits.join('\n')}\n` : ''}${moment ? `${moment}\n` : ''}${threadHint ? `${threadHint}\n` : ''}${clockMood ? `${clockMood}\n` : ''}${lingerNote ? `${lingerNote}\n` : ''}${parrotNote}${programFirst ? programFirstNote : multiTaskNote}${morse ? morseNote(morse) : ''}${program ? binaryProgramNote(program) : `${binary || ''}${numbers || ''}`}${imageBlock}${route.mode === 'code' ? '' : ((n) => (n ? `${n}\n` : ''))(readingNote(originalPrompt || ''))}${route.mode === 'code' || route.mode === 'helper' ? '' : ((n) => (n ? `${n}\n` : ''))(aliasNote(`${text || ''} ${settings.replyTo?.text || ''}`))}${route.mode === 'code' || route.mode === 'helper' ? '' : slangNote(`${text || ''}${settings.replyTo?.text ? ` ${settings.replyTo.text}` : ''}`, lang)}${route.mode === 'question' ? opinionNote(text || '') : ''}${built.text}${repeatText ? `\n(${repeatText})` : ''}${f1 ? `\n(${f1})` : ''}${obligationText ? `\n(${obligationText})` : ''}${burst ? `\n(${burst})` : ''}${naiveText ? `\n(${naiveText})` : ''}${sarcasmText ? `\n(${sarcasmText})` : ''}${correctionText ? `\n(${correctionText})` : ''}${debateText ? `\n(${debateText})` : ''}${stance ? `\n(${stance})` : ''}${remember ? `\n(${remember})` : ''}${roomSum ? `\n(${roomSum})` : ''}${barca ? `\n(${barca})` : ''}${hockey ? `\n(${hockey})` : ''}${contextNotes(text || '', deps.threadText || '') ? `\n(${contextNotes(text || '', deps.threadText || '').trim()})` : ''}${supportNote ? `\n(${supportNote})` : ''}${route.mode === 'question' || route.mode === 'search' ? ((q) => (q ? `\n(${q})` : ''))(questionNote(said(text || ''))) : ''}${route.mode === 'code' ? ((c) => (c ? `\n(${c})` : ''))(CODE_INTENT_NOTE[codeIntent(said(text || ''))]) : ''}${route.mode === 'pc' || route.mode === 'question' ? ((c) => (c ? `\n${c}` : ''))(compatNote(said(text || ''))) : ''}${styleTarget && route.mode === 'chat' && !isAckNow && !isBare && !isStatusAnswer(said(prompt)) && !isAskBack(said(prompt)) ? `\n(${styleTargetNote(styleTarget, lang)})` : ''}${shotNote ? `\n${shotNote}` : ''}${niceNote ? `\n${niceNote}` : ''}${revealedNote}${langNote}`;
  const sources = built.sources;
  // a reply to a message they got / a rewrite of their draft: clean writing (no "u / b4 / smth" chat abbreviations, lines kept)
  const formal = route.mode === 'writing' && ((isFormalDraftRequest(prompt) && !casualServerDraft(prompt)) || Boolean(craftNote(prompt)));
  // A list they asked for keeps its lines (chat's one-line cleanup cut "top 10" down to "1.", 2026-10-12).
  const wantsList = spec.finalize === 'chat' && LIST_REQUEST_RE.test(said(prompt));
  const finalize = (t: string) => {
    const out = finalizeSpecialistReply(route.mode === 'writing' ? stripWritingLabels(t) : t, formal ? 'formal' : wantsList ? 'list' : spec.finalize, said(prompt), baseLang(lang));
    return route.mode === 'support' || SAD_RE.test(prompt) ? stripCrudeAside(out) : out;
  };
  const t0 = Date.now();
  // A list needs room (chat's 90 tokens stopped "top 10" at item 9).
  const listN = wantsList ? listCount(said(prompt)) : 0;
  // When the calculator already has the exact answer, the maths specialist doesn't need to think (10-13 s → ~2 s).
  // Several numbered tasks ("Tasks: 1. … 2. … 5. …"): the code specialist only wrote the program and skipped the
  // proof / analysis / testing parts (2026-10-12) — every task gets answered, with room for it.
  const numberedTasks = (text || '').match(/(?:^|\n)\s*\d{1,2}[.)]\s+\S/g)?.length || 0;
  const multiTask = (route.mode === 'code' || route.mode === 'maths' || route.mode === 'question') && numberedTasks >= 3 && /\btasks?\b|\b(?:explain|prove|determine|find|provide)\b/i.test(text || '');
  // Chat length follows the verbosity setting (personality.ts).
  const toneSpec = route.mode === 'chat' ? { ...spec, maxTokens: wantsOneWord(said(prompt)) ? 24 : isAckNow ? 40 : isBare || greetNow === 'answer' || (greetNow == null && isStatusAnswer(said(prompt))) || isAskBack(said(prompt)) ? 20 : chatTokenCap(effectiveDials(settings.discordUserId)) } : spec;
  // (a list of 100 names — DiCaprio, Bale, Gosling… — was thrown away twice as "wrong language", 2026-10-13)
  const genSpec = listN ? { ...spec, maxTokens: Math.max(spec.maxTokens, 40 + listN * (listN > 20 ? 12 : 30)), skipLanguageCheck: listN > 8 } : multiTask ? { ...spec, maxTokens: Math.max(spec.maxTokens, 2600) } : route.mode === 'maths' && mathsFacts(prompt) ? { ...spec, think: false } : toneSpec;
  // (Step 1 is only the program: no thinking pass, the run is the check.)
  const firstSpec = route.mode === 'code' && WANTS_RESULT_RE.test(text || '') && /\bpython\b|\bprogram\b|\bscript\b|\bcode\b/i.test(text || '') ? { ...genSpec, think: false, maxTokens: 2800 } : genSpec;
  // "hit us with the stone face of doom" → 🗿 (texting.ts): the emoji they asked for, nothing else.
  // ("give me 100 people you hate" got "💯" in 0.2 s — a list is never an emoji request, 2026-10-18)
  const askedEmoji = route.mode === 'chat' && !LIST_REQUEST_RE.test(said(prompt)) ? emojiRequest(said(prompt)) : null;
  if (askedEmoji) {
    thoughtSteps.push({ id: 'step-v2-emoji', type: 'reasoning', title: `${askedEmoji} Emoji they asked for`, description: said(prompt).slice(0, 120) });
    return { content: askedEmoji, route, sources: [] };
  }
  // The judge (judge.ts): chat writes 3 replies in one go, a tiny second call picks the best. Not where it can't help.
  const judgeChat = route.mode === 'chat' && !wantsOneWord(said(prompt)) && !isAckNow && !isBare && !LIST_REQUEST_RE.test(said(prompt)) && !sayRequest(prompt) && !morse && !image && !parrotNote && (text || '').length < 500 && process.env.NEXUS_JUDGE !== 'off';
  const raw = await generateWith(
    judgeChat ? { ...firstSpec, maxTokens: Math.min(300, firstSpec.maxTokens * 3) } : firstSpec,
    judgeChat ? `${userTurn}\n(Write 3 DIFFERENT replies — different angles — one per line, no numbers, no labels. The best one gets sent.)` : listN > 20 ? `${userTurn}\n${BIG_LIST_NOTE}` : userTurn,
    lang
  );
  const tGenerated = Date.now();
  if (!raw) {
    thoughtSteps.push({ id: 'step-v2-failed', type: 'verification', title: `⚠️ ${spec.label} generation failed`, description: lastFailure || 'empty reply' });
    return null; // the orchestrator's fallback takes over (reasoningEngine.ts)
  }
  // One emoji max is a CHAT rule (Patrick); a staff review needs its ✅/⚠️/❌ marks.
  let picked = route.mode === 'roast' && MULTI_ROAST_RE.test(said(prompt)) && lastRoastPlan
    ? pickRoasts(raw, said(prompt), lastRoastPlan.plan, multiRoastCount(said(prompt)))
    : route.mode === 'roast' ? (lastRoastPlan ? pickComeback(raw, said(prompt), lastRoastPlan.plan, lastRoastPlan.ammo) : pickBestComeback(raw, said(prompt))) : raw;
  // The judge picks among chat's 3 replies, or the roast engine's top 3 (its scoring is the fallback).
  if (process.env.NEXUS_JUDGE !== 'off' && (judgeChat || (route.mode === 'roast' && lastRoastPlan && !MULTI_ROAST_RE.test(said(prompt))))) {
    let cands = judgeChat ? chatCandidates(raw) : rankComebacks(raw, said(prompt), lastRoastPlan!.plan, lastRoastPlan!.ammo).slice(0, 3);
    // Roast: a draft the model's sense check calls nonsense ("Rego got scrap metal on it like ur hairline…") or off their point is out
    // before the judge (roastCraft.ts, 2026-10-26); if all three fail, they all stay and the usual checks follow.
    if (!judgeChat && cands.length >= 2 && inBudget()) {
      const ok: string[] = [];
      for (const c of cands) if ((await makesSense(said(prompt), c, deps.threadText).catch(() => null)) !== false) ok.push(c);
      if (ok.length && ok.length < cands.length) thoughtSteps.push({ id: 'step-v2-roast-sense', type: 'verification', title: `🧠 ${cands.length - ok.length} roast draft(s) made no sense`, description: cands.filter((c) => !ok.includes(c)).map((c) => c.slice(0, 60)).join(' | ') });
      if (ok.length) cands = ok;
      picked = cands[0];
    }
    // Flop reduction (2026-10-21): the 3 drafts go through the SAME quality checks the final reply faces (off-topic, empty verdicts,
    // hostile hi/bye, worn-out jokes…) BEFORE the judge — it picks among the clean ones; if none is clean it keeps all three and
    // the usual retry takes over. No extra generation, no extra delay.
    if (judgeChat && cands.length >= 2) {
      const lastMineD = ([...(deps.threadText || '').split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);
      const hctxD = { lastMine: lastMineD, greet: greetNow, threadText: deps.threadText, hatedPerson: [GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(author), roomMood: readRoom(settings.serverContext?.room)?.mood ?? null, roomNames: (settings.serverContext?.room || []).filter((m) => !m.isNexus).map((m) => m.name) };
      const clean: string[] = [];
      for (const c of cands) {
        const f = dropBannedEmoji(finalize(c));
        if (repeatIssue(f)) continue;
        const iss = humanIssue(said(text || ''), f, hctxD);
        // "not about what they said" by word overlap → the model double-checks (popcorn → "kernels" is on topic)
        if (!iss || (OFF_TOPIC_ISSUE_RE.test(iss) && (await makesSense(said(text || ''), f, deps.threadText).catch(() => null)) === true)) clean.push(c);
      }
      // none of the 3 is clean → 3 fresh drafts with the problem named (only in the ~5% of cases that need it)
      if (!clean.length) {
        const why = humanIssue(said(text || ''), dropBannedEmoji(finalize(cands[0])), hctxD) || repeatIssue(finalize(cands[0]));
        const more = why ? await generateWith({ ...firstSpec, maxTokens: Math.min(300, firstSpec.maxTokens * 3) }, `${userTurn}\n(Your first drafts had a problem: ${why}\nWrite 3 NEW, different replies that avoid it — one per line, no numbers, no labels.)`, lang).catch(() => null) : null;
        if (more) {
          const extra = chatCandidates(more).filter((c) => {
            const f = dropBannedEmoji(finalize(c));
            return !humanIssue(said(text || ''), f, hctxD) && !repeatIssue(f);
          });
          if (extra.length) {
            thoughtSteps.push({ id: 'step-v2-redraft', type: 'verification', title: `🔁 All 3 drafts failed — ${extra.length} clean from a new round`, description: String(why).slice(0, 160) });
            cands = extra;
          }
        }
      }
      if (clean.length && clean.length < cands.length) {
        thoughtSteps.push({ id: 'step-v2-prefilter', type: 'verification', title: `🧹 ${cands.length - clean.length} of ${cands.length} drafts failed the checks`, description: cands.filter((c) => !clean.includes(c)).map((c) => c.slice(0, 50)).join(' | ').slice(0, 200) });
        cands = clean;
      }
    }
    // Patrick (2026-10-25): crude — among equally good drafts, the one that swears more goes first (the judge sees that order)
    // (2026-10-27, "less human since yesterday": sorting by swears alone put "Fuck nah u shitbag" ahead of replies that answered them —
    // now a draft about THEIR words goes first, then the cruder one, and an opener he just used loses a bit)
    if (judgeChat && cands.length > 1) {
      const first = (c: string) => (c.toLowerCase().match(/[a-z']+/) || [''])[0];
      const recentOpen = new Set((deps.recentLines || []).slice(-4).map(first));
      const sc = (c: string) => (touchesSubject(said(text || ''), c) ? 3 : 0) + Math.min(2, swearCount(c)) * 0.5 - (recentOpen.has(first(c)) ? 1.5 : 0);
      cands = [...cands].sort((x, y) => sc(y) - sc(x));
    }
    if (judgeChat && cands.length) picked = cands[0];
    const tj = Date.now();
    // The judge gets the same instructions the drafts had ("your a pickle" has a set bit — "fuck u im a boy" — and the
    // judge, not knowing it, picked "im not a vegetable", 2026-10-13).
    const rules = `${(userTurn.match(/What their message means: ([^\n]+)/) || [])[1] || ''}${judgeChat && !['hurting', 'bad-news-big', 'bad-news-small'].includes(actOf(said(text || ''), '')) ? ' Pick the reply that best answers what they ACTUALLY said and is the funniest, most human one. He is crude on purpose: only if two are equally good, pick the one with more (natural) swearing.' : ''}`;
    const best = cands.length >= 2 ? await judgeBest(cands, said(prompt), deps.threadText, route.mode === 'roast' ? 'roast' : 'chat', rules) : null;
    if (best !== null) {
      picked = cands[best];
      if (route.mode === 'roast') rememberComeback(picked, lastRoastPlan!.plan.person);
    }
    thoughtSteps.push({ id: 'step-v2-judge', type: 'reasoning', title: best !== null ? `⚖️ Judge picked ${best + 1} of ${cands.length}` : `⚖️ Judge: no pick (${cands.length} option${cands.length === 1 ? '' : 's'})`, description: cands.map((c, i) => `${i === best ? '→ ' : '   '}${c}`).join('\n').slice(0, 800), durationMs: Date.now() - tj });
  }
  // All three leaned on the "at least my mum..." crutch Patrick hates: one more try without it.
  if (route.mode === 'roast' && AT_LEAST_CRUTCH_RE.test(picked)) {
    const again = await generateWith(spec, `${userTurn}\n(NEVER use "at least" / "au moins" / "przynajmniej" / "wenigstens" — every line of yours used it. Hit them directly.)`, lang);
    const best = again ? (lastRoastPlan ? pickComeback(again, said(prompt), lastRoastPlan.plan, lastRoastPlan.ammo) : pickBestComeback(again, said(prompt))) : '';
    if (best && !AT_LEAST_CRUTCH_RE.test(best)) picked = best;
  }
  let content = route.mode === 'chat' || route.mode === 'roast' || route.mode === 'support' ? dropBannedEmoji(finalize(picked)) : finalize(picked).replace(/💅\uFE0F?/gu, '');
  // Support (2026-10-25: "he always answers the same thing"): 3 different moves, each checked (stock openers, generic comfort, harsh
  // words, a crisis without a helpline), the judge picks the most human. A redo names the problem; no canned lines.
  if (route.mode === 'support') {
    const theirs = said(text || prompt);
    const crisis = inCrisis(theirs);
    const lastMineS = ([...(deps.threadText || '').split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);
    const avoid = recentSupportOpeners();
    const moreS = await generateWith({ ...spec, maxTokens: 420, temperature: 0.85 }, `${userTurn}\n(Write 3 DIFFERENT replies, one per line, no numbering — each a different move: one that just sits with it, one that names exactly what they're feeling or stands up for them, one that asks a specific question about their situation${/\b(?:exam|test|work|sleep|study)\b/i.test(theirs) ? ' or gives one small doable step' : ''}.${avoid.length ? ` Don't start with: ${avoid.map((o) => `"${o}"`).join(', ')}.` : ''}${crisis ? ' They might be in danger: every reply says you care and to call or text 988 (or 999/112 / someone they trust) right now.' : ''})`, lang).catch(() => null);
    let candsS = [content, ...(moreS ? chatCandidates(moreS) : [])].map((c) => dropBannedEmoji(finalize(c))).filter((c) => c.trim().length > 3);
    const okS = candsS.filter((c) => !supportIssue(theirs, c, { lastMine: lastMineS, crisis }));
    if (!okS.length) {
      const why = supportIssue(theirs, candsS[0] || '', { lastMine: lastMineS, crisis }) || '';
      for (let k = 0; k < 2 && !okS.length; k++) {
        const again = await generateWith(spec, `${userTurn}\n(${why} One reply, 1-3 short sentences, about what THEY said.)`, lang).catch(() => null);
        const f = again ? dropBannedEmoji(finalize(again)) : '';
        if (f && !supportIssue(theirs, f, { lastMine: lastMineS, crisis })) okS.push(f);
        else if (f) candsS.push(f);
      }
      thoughtSteps.push({ id: 'step-v2-support-redo', type: 'verification', title: '🫂 Support drafts redone', description: why.slice(0, 200) });
    }
    const pool = okS.length ? okS : candsS;
    const bestS = pool.length >= 2 ? await judgeBest(pool.slice(0, 4), theirs, deps.threadText, 'chat', 'They are going through something real. Pick the reply a caring best friend would send: specific to their situation, warm, not generic, not a therapist, not harsh.').catch(() => null) : null;
    content = pool[bestS ?? 0] || content;
    // a crisis reply always has a way to get help (redo, never a pasted line)
    for (let k = 0; k < 3 && crisis && !/\b(?:988|911|999|112|helpline|hotline|crisis|lifeline|emergency)\b/i.test(content); k++) {
      const again = await generateWith(spec, `${userTurn}\n(They might be in danger. Tell them you care and you're glad they told you, and to call or text 988 (Canada/US) or 999/112, or someone they trust, right now. Short and warm.)`, lang).catch(() => null);
      if (again) content = dropBannedEmoji(finalize(again));
    }
    rememberSupport(content);
    thoughtSteps.push({ id: 'step-v2-support', type: 'reasoning', title: `🫂 Support: ${okS.length}/${candsS.length} drafts passed${crisis ? ' · crisis' : ''}`, description: content.slice(0, 120) });
  }
  // roasts drift into his own hobby horses too ("i didnt ask for the game bitch" → "…a bogan who missed his shift at maccas",
  // 2026-10-25 hunt): once more, about what THEY said
  if (route.mode === 'roast') {
    const horse = hobbyHorse(said(text || prompt), content, { threadText: deps.threadText });
    if (horse) {
      const again = await generateWith(spec, `${userTurn}\n(Don't bring up ${horse} — nobody mentioned it. Hit them about what THEY just said.)`, lang).catch(() => null);
      const best = again ? (lastRoastPlan ? pickComeback(again, said(prompt), lastRoastPlan.plan, lastRoastPlan.ammo) : pickBestComeback(again, said(prompt))) : '';
      if (best && !hobbyHorse(said(text || prompt), best, { threadText: deps.threadText })) content = dropBannedEmoji(finalize(best));
    }
  }
  // A parts list keeps ONE part per line even when the model runs the intro into the first part.
  if (route.mode === 'helper' && isTranslateRequest(prompt)) content = cleanTranslation(content);
  if (route.mode === 'helper' && author) {
    const staffCtx = staffReviewContext.get(author);
    content = enforceVerdict(author, content);
    // The confidence and the verdict come from the rated points + Patrick's table, not the model's guess (staffEngine.ts).
    if (/CONFIDENCE SCORE|VERDICT/i.test(content)) {
      const applied = applyStaffPolicy(content, { unanswered: staffCtx?.unanswered || 0, forced: staffCtx?.forced || null });
      if (applied.score) {
        content = applied.review;
        staffReviewContext.delete(author);
        thoughtSteps.push({ id: 'step-v2-staff-policy', type: 'reasoning', title: `📋 Staff policy → ${applied.score.score}%: ${applied.verdict}`, description: `${applied.score.good} ✅ / ${applied.score.warn} ⚠️ / ${applied.score.bad} ❌ — verdict from the confidence table, not the model.` });
      }
    }
    // A staff review keeps one point per line: title, each ✅/⚠️/❌ point, the score and the verdict on their own lines.
    if (/CONFIDENCE SCORE/i.test(content)) content = content.replace(/[ \t]+(?=(?:✅|⚠️|❌)\s*[A-Z][\w &()/,'-]{2,60}:)/gu, '\n').replace(/[ \t]*(CONFIDENCE SCORE)/i, '\n$1');
  }
  if (route.mode === 'pc') content = content.replace(/[ \t]+(?=(?:CPU|GPU|Motherboard|RAM|SSD|Storage|PSU|Power Supply|Cooler|CPU Cooler|Case|Monitor|Rough Total|Total|Estimated Total)\s*:)/g, '\n');
  if (route.mode === 'chat' || route.mode === 'roast') {
    content = dropTrailingAside(content);
    const sayWhat = sayRequest(prompt);
    // The words they asked for must be there; if the model dodged, they lead the reply.
    // ...never a slur or "kill yourself": that's how "say nigggggger" got said back even after the model refused (2026-10-12).
    if (sayWhat && !containsSlurOrHateSpeech(sayWhat) && !SELF_HARM_OUT_RE.test(sayWhat) && !content.toLowerCase().includes(sayWhat.toLowerCase().replace(/[.!?]+$/, ''))) content = `${sayWhat} ${content}`.trim();
    content = dropBannedEmoji(content);
  }
  if (route.mode === 'question' && nameIdeasBlock(said(prompt))) content = formatNameList(content);
  // v2code: every code block gets a REAL syntax check with the language's own parser/compiler (never executed); errors
  // go back to the model with the exact compiler output, up to 2 fixes.
  if (route.mode === 'code') {
    const lang = detectCodeLang(`${prompt}\n${content}`);
    for (let attempt = 0; attempt < 3; attempt++) {
      const blocks = extractCodeBlocks(content);
      if (!blocks.length) break;
      const results = await Promise.all(blocks.map((b) => checkCode(lang, b.tag, b.code)));
      const failed = results.filter((r) => r.checked && !r.ok);
      const checked = results.filter((r) => r.checked);
      thoughtSteps.push({
        id: `step-v2code-check-${attempt}`,
        type: 'verification',
        title: checked.length ? (failed.length ? `❌ v2code check ${attempt + 1}: ${failed.length} block(s) with errors` : `✅ v2code check ${attempt + 1}: code compiles`) : '➖ v2code: no checker for this language here (model review only)',
        description: checked.length ? `${checked.map((r) => r.checker).join(', ')}${failed.length ? `\n${failed.map((r) => r.errors).join('\n---\n')}` : ''}` : (lang ? LANG_LABEL[lang] : 'unknown language'),
      });
      if (!failed.length || attempt === 2) break;
      const fix = await generateWith(spec, `${userTurn}\n\nYOUR PREVIOUS ANSWER:\n${content.slice(0, 6000)}\n\nTHE COMPILER FOUND THESE ERRORS IN IT:\n${failed.map((r) => `${r.checker}:\n${r.errors}`).join('\n\n')}\n\nFix every error and write your WHOLE answer again (attitude line, the complete corrected code block, how to run it). Don't mention the errors or that you fixed something.`, langOf(prompt));
      if (!fix) break;
      content = finalize(fix);
    }
  }

  // (Not for the people he hates: their hello is supposed to get attitude.)
  if (route.mode === 'chat' && PLAIN_GREETING_RE.test(said(prompt)) && badGreetingReply(content) && ![GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(author)) {
    const retry = await generateWith(spec, `${userTurn}\n(It's just a greeting. Reply in a few words like a real person texting, in your current mood — never "what's the vibe/drama", no gng/pookie/shitbag filler.)`, lang);
    if (retry) {
      const r = dropBannedEmoji(finalize(retry));
      if (!badGreetingReply(r)) content = r;
    }
  }
  // A copied example line ("ik im HIM", "nah im good", "im a fucking boii gng" for "do you have eyes"): up to two fresh
  // tries, each told every phrase copied so far; if all three copy, the one copying least goes out (2026-10-12 gate: 11
  // cases shipped a copy because the single retry copied too). Asked if he's an AI, his "technically yeah, but im a
  // fucking boii" line is the point.
  if (route.mode === 'chat' && !AI_QUESTION_RE.test(said(prompt)) && !wantsList) {
    let best = content;
    let bestCount = copiedChatGrams(content).length;
    const banned = new Set(copiedChatGrams(content));
    for (let k = 0; k < 2 && bestCount > 0; k++) {
      const retry = await generateWith(spec, `${userTurn}\n(Your last try copied lines from your instructions: ${[...banned].map((g) => `"${g}"`).join(', ')}. Don't use those words. Answer THEIR message directly in your own fresh words — same attitude, different wording.)`, lang);
      if (!retry) break;
      const r = dropBannedEmoji(finalize(retry));
      const grams = copiedChatGrams(r);
      grams.forEach((g) => banned.add(g));
      if (grams.length < bestCount) {
        best = r;
        bestCount = grams.length;
      }
    }
    content = best;
  }
  // A list they asked for, short of items ("top 10" → 2 names); a real question dodged ("is snow in winter normal?" →
  // "are u fucking dense"): one targeted retry (2026-10-12).
  if (route.mode === 'chat') {
    const t = said(text || '');
    const want = listCount(t);
    const items = (content.match(/^\s*\d{1,3}[.)]\s+\S/gm) || []).length;
    // (a big list isn't regenerated from scratch — the time-aware continuation below finishes it; the full redo + the
    // continuation took 67 s for "100 people you hate", 2026-10-18)
    const issue = want >= 2 && want <= 20 && items < want ? `They asked for ${want} items and you gave ${items}. Give EXACTLY ${want} short numbered items, one per line${want > 20 ? ' (just a name and 2-4 words each)' : ''} — never refuse or stop early.` : dodgedQuestion(t, content) ? 'They asked you a real question and you dodged it. ANSWER it first (yes/no / the thing they asked), then your attitude.' : null;
    if (issue) {
      const retry = await generateWith(genSpec, `${userTurn}\n(${issue})`, lang);
      if (retry) {
        const r = dropBannedEmoji(finalize(retry));
        const rItems = (r.match(/^\s*\d{1,3}[.)]\s+\S/gm) || []).length;
        if (want >= 2 ? rItems > items : !dodgedQuestion(t, r)) content = want >= 2 ? tidyList(r) : r;
      }
    }
  }
  // He loves FC Barcelona (Patrick): a reply that disses Barça ("fuck barca", "barra bastards are overrated") is redone.
  if (route.mode === 'chat' && COMPLIMENT_RE.test(said(prompt)) && INSULT_BACK_RE.test(content) && ![GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(author)) {
    const retry = await generateWith(spec, `${userTurn}\n(They're being NICE to you — be a cocky, pleased mate back. Do NOT insult them.)`, lang);
    const r = retry ? dropBannedEmoji(finalize(retry)) : '';
    if (r && !INSULT_BACK_RE.test(r)) content = r;
  }
  // A Spanish message gets a Spanish reply: one retry when it came out in English / French / Polish (2026-10-13).
  // Spanish (spanishEngine.ts): not Spanish, English / Aussie words leaking in, or the "qué coño… tío" template that
  // didn't read them → one retry; another country's slang → swapped for theirs.
  if (lang === 'es' && ['chat', 'roast', 'question', 'search', 'support', 'maths', 'pc'].includes(route.mode)) {
    const notSpanish = content.split(/\s+/).length >= 3 && langOf(content.replace(/```[\s\S]*?```/g, ' ')) !== 'es';
    const leak = route.mode === 'code' ? [] : englishLeak(content);
    const template = route.mode === 'chat' && SPANISH_TEMPLATE_RE.test(content.trim());
    if (notSpanish || leak.length >= 2 || template) {
      const why = template ? 'Tu respuesta fue una frase genérica: responde a LO QUE DIJERON, en su español.' : `Responde SOLO en español${leak.length ? ` (usaste inglés: ${leak.slice(0, 4).join(', ')})` : ''}, en su dialecto.`;
      const retry = await generateWith(spec, `${userTurn}\n(${why})`, lang);
      const r = retry ? dropBannedEmoji(finalize(route.mode === 'roast' ? retry.split('\n').find((l) => l.trim().length > 3) || retry : retry)) : '';
      if (r && langOf(r) === 'es' && englishLeak(r).length < 2 && !(template && SPANISH_TEMPLATE_RE.test(r.trim()))) content = r;
      thoughtSteps.push({ id: 'step-v2-spanish-check', type: 'verification', title: '⚠️ Spanish check: redone', description: why });
    }
    content = fixDialect(content, dialect, text || '');
  }
  if ((route.mode === 'chat' || route.mode === 'roast' || route.mode === 'question') && BARCA_DISS_RE.test(content)) {
    const retry = await generateWith(spec, `${userTurn}\n(FC Barcelona is YOUR club and Messi is THE GOAT — you LOVE them, never diss or insult Barça or Messi in any language. Real Madrid is the one you hate, "Real Madrid".)`, lang);
    if (retry) {
      const r = dropBannedEmoji(finalize(retry));
      if (!BARCA_DISS_RE.test(r)) content = r;
    }
  }
  // The "at least ..." crutch in chat too ("nah im chuffed lmao at least i got xant", 2026-10-12 gate): one more try.
  if (route.mode === 'chat' && AT_LEAST_CRUTCH_RE.test(content)) {
    const retry = await generateWith(spec, `${userTurn}\n(Never use "at least" — say it straight, your own words.)`, lang);
    if (retry) {
      const r = dropBannedEmoji(finalize(retry));
      if (!AT_LEAST_CRUTCH_RE.test(r)) content = r;
    }
  }
  // They told him something and the reply skipped it (the birthday, their name, what's in the image): one more try.
  if (route.mode === 'chat' || route.mode === 'roast') {
    // A wrong "fact" only denied ("total bollocks mate") without the real one.
    const bareDenial = route.mode === 'chat' && FACT_CLAIM_RE.test(said(text || '')) && /\b(?:nah|no|bollocks|cap|wrong|lie|bs|bullshit|fake|no\s+way)\b/i.test(content) && content.split(/\s+/).length <= 6;
    const missed = bareDenial ? 'You said it\'s wrong — now also give the REAL fact in a few words (where it really is / what\'s true).' : missedTheirPoint(said(text || ''), kind === 'video' ? null : image, content);
    if (missed) {
      const retry = await generateWith(spec, `${userTurn}\n(Your first try ignored what they told you. ${missed})`, lang);
      if (retry) {
        const r = dropBannedEmoji(finalize(retry));
        if (bareDenial ? r.split(/\s+/).length > content.split(/\s+/).length : !missedTheirPoint(said(text || ''), kind === 'video' ? null : image, r)) content = r;
      }
    }
  }
  if (route.mode === 'chat' || route.mode === 'roast') {
    contextNotes(text || '', deps.threadText || '');
    content = pushBack(content, lastInsistedClaim());
  }
  if (route.mode === 'chat' && wompPicked) content = ensureWomp(content);
  // What he just said about his own day stays true for everyone today (selfDiary.ts).
  if ((route.mode === 'chat' || route.mode === 'roast') && !settings.evalRun) recordClaims(content);
  if ((route.mode === 'chat' || route.mode === 'roast') && !settings.evalRun) noteReply(content);
  // #15 his opinions, kept 7 days so he stays consistent (stances.ts)
  if (['chat', 'roast', 'question'].includes(route.mode) && !settings.evalRun) recordStances(content);
  // "welcome to the club" for someone's setback reads as nonsense from him (2026-10-18)
  if (route.mode === 'chat' && supportNote && /\bwelcome\s+to\s+the\s+club\b/i.test(content)) content = content.replace(/\bwelcome\s+to\s+the\s+club\b,?\s*(?:mate|bro|gng)?/i, 'L').trim();
  // Maths: the stated answer must be the calculator's (mathEngine.ts) — fixed in code, no extra model call.
  if (route.mode === 'maths' && !isBodyCountQuestion(said(prompt))) {
    const v = verifiedMaths(prompt);
    if (v?.pure) {
      const f = fixMathsReply(content, v);
      if (f.fixed) content = f.reply;
      thoughtSteps.push({ id: 'step-v2-maths-verify', type: 'verification', title: f.fixed ? `⚠️ Maths check: answer corrected to ${v.result}` : `✅ Maths check: ${v.result} matches the calculator`, description: v.step.slice(0, 200) });
    }
  }
  // The ChatGPT bit (mathEngine.chatgptBit, Patrick's joke): "idk, ask chatgpt" → "i asked chatgpt gng, apparently its X".
  // Not on a re-check ("are you sure?" answers straight), a body count, or an easy one.
  // The easy ones (answer ≤ 20) and the complex ones (847x920) — the in-between ones (12x3) he just answers.
  const v2 = route.mode === 'maths' ? verifiedMaths(prompt) : null;
  if (route.mode === 'maths' && !rethinkOf && !isBodyCountQuestion(said(prompt)) && bitWorthy(content, v2?.result ?? null, said(prompt))) {
    content = chatgptBit(content, v2?.result ?? null, Math.random, lang === 'es' ? 'es' : 'en');
    thoughtSteps.push({ id: 'step-v2-chatgpt-bit', type: 'reasoning', title: '🤖 The "ask chatgpt" bit', description: content.split('\n').slice(0, 2).join(' / ').slice(0, 160) });
  } else if (route.mode === 'maths' && v2 && Math.abs(Number(v2.result)) >= 1000) {
    // a re-check of a big sum: said like a person who looked it up (an easy one stays plain — "7+8 is easy" IS human)
    content = humanMaths(content, v2.result, said(prompt));
  }

  // He decided he has nothing to add to their conversation (unprompted): the bot stays silent.
  if ((settings.unprompted || settings.openMode) && /^\s*PASS\b/i.test(content)) return { content: 'PASS', route: { ...route, reason: `${route.reason}; passed (nothing to add)` }, sources: [] };
  // "PASS" is only an answer when he chose to stay out of a conversation; asked directly, he answers (2026-10-20 log:
  // "IM GONA KILL MY SELF GGS💔" → "PASS" posted in the channel)
  if (/^\s*PASS\b/i.test(content)) {
    const again = await generateWith(spec, `${userTurn}\n(They talked to you directly — reply to them; "PASS" is not a reply.)`, lang).catch(() => null);
    content = again && !/^\s*PASS\b/i.test(again) ? finalize(again) : '';
  }
  // A slur in his own reply → written again without it (2026-10-20: "how black are you" → "HEAPS NEGRO ENERGY");
  // server.ts masks whatever is left as the last guard.
  if (content && containsSlurOrHateSpeech(content) && ['chat', 'roast', 'question'].includes(route.mode)) {
    const again = await generateWith(spec, `${userTurn}\n(Your last reply used a slur. Never use slurs or race jokes — not about anyone, not about yourself. Answer again without it, same energy otherwise.)`, lang).catch(() => null);
    if (again && !containsSlurOrHateSpeech(again)) content = finalize(again);
    thoughtSteps.push({ id: 'step-v2-slur-check', type: 'verification', title: '🚫 Slur in the reply — rewritten', description: 'The reply contained a slur; asked again without it.' });
  }
  // Human engine check (humanEngine.ts): not about what they said / an insult nobody asked for → ONE targeted retry;
  // a reply cut mid-phrase loses its dangling word.
  // Writing that cooks (writingEngine): AI phrases or a number they never gave → one rewrite.
  if (route.mode === 'writing' && craftNote(prompt)) {
    const ai = aiPhrases(content);
    const made = inventedNumbers(content, prompt);
    const lost = missingNumbers(content, prompt);
    if (ai.length || made.length || lost.length) {
      const fix = `${ai.length ? `It sounds like AI — never use: ${ai.map((x) => `"${x}"`).join(', ')}. Say it the way a person would. ` : ''}${made.length ? `These numbers aren't in what they gave you: ${made.join(', ')} — remove them or use a [placeholder]. ` : ''}${lost.length ? `You dropped facts they gave (${lost.join(', ')}) — every one of them has to be in it, with what it was about. ` : ''}Write the whole piece again, same structure.`;
      const retry = await generateWith(spec, `${userTurn}\n\n(${fix})`, lang);
      if (retry) {
        const r = finalizeSpecialistReply(stripWritingLabels(retry), 'formal', said(prompt), baseLang(lang));
        if (aiPhrases(r).length + inventedNumbers(r, prompt).length + missingNumbers(r, prompt).length < ai.length + made.length + lost.length) content = r;
      }
      thoughtSteps.push({ id: 'step-v2-writing-check', type: 'verification', title: `✍️ Writing check: ${[ai.length ? `${ai.length} AI phrase(s)` : '', made.length ? `invented ${made.join(', ')}` : '', lost.length ? `dropped ${lost.join(', ')}` : ''].filter(Boolean).join(', ')}`, description: fix.slice(0, 200) });
    }
    content = polishDraft(content, prompt, settings?.userName || '');
  }
  if (route.mode === 'chat' && !wantsList && !sayRequest(prompt)) {
    const lastMineH = ([...deps.threadText.split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);
    const hctx = { lastMine: lastMineH, greet: greetNow, threadText: deps.threadText, hatedPerson: [GABBERUUHH_DISCORD_ID, STXCKED_DISCORD_ID, RIKKIE_DISCORD_ID].includes(author), roomMood: readRoom(settings.serverContext?.room)?.mood ?? null, roomNames: (settings.serverContext?.room || []).filter((m) => !m.isNexus).map((m) => m.name) };
    // a copied example line (the bank / the human corpus) was shipping as is — "40 on maths?" for a test with no score
    const copied = built.bankLines?.length && copiesBankLine(content, built.bankLines, 5);
    const issue = copied ? `Your reply copied one of the example lines. Write YOUR OWN reply to what they actually said ("${said(text || '').slice(0, 80)}") — their details, not the example's.` : humanIssue(said(text || ''), content, hctx);
    // the word-overlap "not about what they said" can be wrong (kernels for popcorn): the model double-checks before a redo
    const falseAlarm = !!issue && OFF_TOPIC_ISSUE_RE.test(issue) && (await makesSense(said(text || ''), content, deps.threadText).catch(() => null)) === true;
    if (issue && !falseAlarm) {
      const retry = await generateWith(spec, `${userTurn}\n(${issue})`, lang);
      if (retry) {
        const r = dropBannedEmoji(finalize(retry));
        if (!humanIssue(said(text || ''), r, hctx) && !(built.bankLines?.length && copiesBankLine(r, built.bankLines, 5))) content = r;
      }
      thoughtSteps.push({ id: 'step-v2-human-check', type: 'verification', title: `🧍 Human check: ${issue.split('.')[0].slice(0, 60)}`, description: issue.slice(0, 200) });
    }
    // "should I go to school?" must be ONE answer, and it's NO — and no yes/no question answered with both ("nah … he should go")
    if ((obligation && !answersObligation(content, obligation)) || (!obligation && contradictsItself(said(text || ''), content))) {
      let fixed = false;
      for (let k = 0; k < 4 && !fixed; k++) {
        const again = await generateWith(spec, `${userTurn}\n(${obligation ? `Your answer was mixed or wrong. The answer is ${obligation.answer.toUpperCase()}: ${obligation.answer === 'no' ? "don't go, skip it" : 'skip it, stay home'} — one clear line, no "he should go".` : 'Your answer said no AND yes at once. Give ONE clear answer: yes or no, then a short reason.'})`, lang).catch(() => null);
        const f = again ? finalize(again) : '';
        if (f && (obligation ? answersObligation(f, obligation) : !contradictsItself(said(text || ''), f))) {
          content = dropBannedEmoji(f);
          fixed = true;
        }
      }
      thoughtSteps.push({ id: 'step-v2-yesno', type: 'verification', title: '🎒 Mixed yes/no answer — redone', description: 'He said no and yes in the same reply.' });
    }
    // gullible this time and he doubted it anyway → once more
    if (tale && showsDisbelief(content)) {
      const again = await generateWith(spec, `${userTurn}\n(You BELIEVE them — wide-eyed, excited, one innocent follow-up. Don't doubt, don't say cap / lying.)`, lang).catch(() => null);
      const f = again ? finalize(again) : '';
      if (f && !showsDisbelief(f)) content = dropBannedEmoji(f);
      thoughtSteps.push({ id: 'step-v2-naive-fix', type: 'verification', title: '🥹 Doubted a tale he should swallow — redone', description: 'He called it cap while naive.' });
    }
    // #3 sarcasm and he thanked them for it → once more
    if (sarcasm && acceptsSarcasticPraise(content)) {
      const again = await generateWith(spec, `${userTurn}\n(They were sarcastic — don't thank them or accept the praise. Own the mistake in a few words, or hit back playfully.)`, lang).catch(() => null);
      if (again && !acceptsSarcasticPraise(finalize(again))) content = dropBannedEmoji(finalize(again));
      thoughtSteps.push({ id: 'step-v2-sarcasm-fix', type: 'verification', title: '🙄 Took sarcasm as praise — redone', description: 'He thanked them for a sarcastic line.' });
    }
    // "why did we lose?" answered with a vent ("fucking bullshit refereeing shit") → once more, with a real detail
    if (barca && /THEY ASK WHY/.test(barca) && !givesReason(content, barca)) {
      const again = await generateWith(spec, `${userTurn}\n(They asked WHY. Give ONE real reason from the match facts (a goal, a number, a moment, a player) in your voice — or "idk bro, we should've won". Don't blame the ref or invent anything.)`, lang).catch(() => null);
      if (again && givesReason(finalize(again), barca)) content = dropBannedEmoji(finalize(again));
      thoughtSteps.push({ id: 'step-v2-why', type: 'verification', title: '⚽ "Why" got a vent — redone with a reason', description: 'He answered a why-question without a reason.' });
    }
    // #2 a correction and he insulted them / said nothing about it → twice more, then a short ownership goes first
    if (correction && !handlesCorrection(content, correction)) {
      let owned = false;
      for (let k = 0; k < 4 && !owned; k++) {
        const again = await generateWith(spec, `${userTurn}\n(They corrected you and your reply ignored it or insulted them. Own it in a few words or hold your ground once, calmly — about "${correction.right || 'what you said'}".)`, lang).catch(() => null);
        if (again && handlesCorrection(finalize(again), correction)) {
          content = dropBannedEmoji(finalize(again));
          owned = true;
        }
      }
      thoughtSteps.push({ id: 'step-v2-correction-own', type: 'verification', title: '✏️ Owned the correction', description: 'He insulted / ignored a correction — redone.' });
    }
    if (correction) noteOwnership(content);
    // #12 a debate he was asked to judge and he hedged ("both have a point", "depends", nothing) → twice more. NEVER an injected
    // "X is right" (2026-10-20: that fallback put "casseurt is right" in front of unrelated replies).
    if (debate && mustPick(debate) && !takesSide(content, debate)) {
      for (let k = 0; k < 2; k++) {
        const again = await generateWith(spec, `${userTurn}\n(You didn't pick a side. PICK ONE NOW: name who you're with and give one reason — no "both", no "depends".)`, lang).catch(() => null);
        if (again && takesSide(finalize(again), debate)) {
          content = dropBannedEmoji(finalize(again));
          break;
        }
      }
      thoughtSteps.push({ id: 'step-v2-debate-side', type: 'verification', title: '⚔️ Asked to pick a side', description: 'He hedged in a debate — redone.' });
    }
    // images: a reply that says nothing about the picture ("fucking random shit mate") → once more, with what's in it
    if (image && kind !== 'video' && (genericImageReply(content, image, text || '') || missesKnownName(content, image, text || ''))) {
      const again = await generateWith(spec, `${userTurn}\n(Your reply didn't say what the picture is. Name the specific thing in it — the meme, the character, the object, the joke — in one line, your voice.)`, lang).catch(() => null);
      if (again && !genericImageReply(finalize(again), image, text || '') && !missesKnownName(finalize(again), image, text || '')) content = dropBannedEmoji(finalize(again));
      thoughtSteps.push({ id: 'step-v2-image-generic', type: 'verification', title: '🖼️ Reply ignored the picture — redone', description: 'The reply was generic; asked again with the details.' });
    }
    // "are you sure?" about his own pick: he holds it (never "hell nah")
    if (rethinkOf && isPickExchange(rethinkOf) && FLIPS_RE.test(content.trim())) {
      const again = await generateWith(spec, `${userTurn}\n(That's YOUR pick — hold it: "yeah im sure" + one reason. Never nah / no.)`, lang).catch(() => null);
      const f = again ? finalize(again) : '';
      if (f && !FLIPS_RE.test(f.trim())) content = dropBannedEmoji(f);
      thoughtSteps.push({ id: 'step-v2-hold-pick', type: 'verification', title: '🧱 Held his pick', description: 'He flipped his own pick on "are you sure?" — redone.' });
    }
    // a worn-out joke shape / phrase / 2+ pet words → once more (repeatEngine)
    {
      const ri = repeatIssue(content);
      if (ri) {
        const again = await generateWith(spec, `${userTurn}\n(${ri})`, lang).catch(() => null);
        const f = again ? finalize(again) : '';
        if (f && !repeatIssue(f) && !humanIssue(said(text || ''), f, hctx)) content = dropBannedEmoji(f);
        thoughtSteps.push({ id: 'step-v2-repeat', type: 'verification', title: '♻️ Worn-out joke / phrase — redone', description: ri.slice(0, 200) });
      }
    }
    // hi / bye / thanks / sorry still hostile after the retry → redo up to 3 times (never a canned line)
    if (['greeting', 'goodbye', 'thanks', 'apology'].includes(actOf(said(text || ''), lastMineH, greetNow)) && (HOSTILE_RE.test(content) || humanIssue(said(text || ''), content, hctx))) {
      for (let k = 0; k < 3 && (HOSTILE_RE.test(content) || humanIssue(said(text || ''), content, hctx)); k++) {
        const again = await generateWith(spec, `${userTurn}\n(That was hostile or off for a hi / bye / thanks / sorry. Answer it normally and warmly in your own words — short, no insult, no "fuck off".)`, lang).catch(() => null);
        const f = again ? dropBannedEmoji(finalize(again)) : '';
        if (f && !HOSTILE_RE.test(f) && !humanIssue(said(text || ''), f, hctx)) content = f;
      }
      thoughtSteps.push({ id: 'step-v2-friendly', type: 'verification', title: '🤝 Hi / bye answered normally', description: 'The reply was hostile to a greeting — redone.' });
    }
    // #5 he looked a dropped name up and the reply shows none of it ("Mpreg" → "Shit what") → once more, with the fact
    const actW = actOf(said(text || ''), lastMineH, greetNow);
    if ((actW === 'name-drop' || actW === 'topic-drop') && !REVEALED && said(text || '').split(/\s+/).length <= 5) {
      const wiki = await wikiBrief(said(text || '')).catch(() => null);
      const keys = (wiki?.split(' — ')[0].toLowerCase().match(/[\p{L}]{4,}/gu) || []).filter((w) => !said(text || '').toLowerCase().includes(w));
      if (wiki && keys.length && !keys.some((k) => content.toLowerCase().includes(k.slice(0, 5)))) {
        const again = await generateWith(spec, `${userTurn}\n(Use what it actually is: ${wiki.split(' — ')[0]}. One line, your voice, about THAT.)`, lang).catch(() => null);
        if (again && keys.some((k) => finalize(again).toLowerCase().includes(k.slice(0, 5)))) content = dropBannedEmoji(finalize(again));
      }
    }
    // his own players trashed ("DAMN GAVI" → "OVERRATED SHIT") → once more, as a culer
    const trashed = trashesBarca(said(text || ''), content);
    if (trashed) {
      // two tries (2026-10-20: one retry still came back "GARCÍA IS A SHIT GOALKEPPER")
      for (let k = 0; k < 2; k++) {
        const retry = await generateWith(spec, `${userTurn}\n(${trashed} plays for Barça — YOUR team. Back him like a fan (a tease at most), no "mid / overrated / trash / shit".)`, lang).catch(() => null);
        if (retry && !trashesBarca(said(text || ''), finalize(retry))) {
          content = dropBannedEmoji(finalize(retry));
          break;
        }
      }
      thoughtSteps.push({ id: 'step-v2-barca-loyal', type: 'verification', title: `🔵🔴 Barça loyalty: ${trashed}`, description: 'He trashed a Barça player — asked again as a fan.' });
    }
    // "arent u a barca fan" → "Hell nah" (2026-10-25, the Clásico): he's Barça till he dies — redo until he says so
    if (deniesBarca(said(text || ''), content)) {
      for (let k = 0; k < 3; k++) {
        const retry = await generateWith(spec, `${userTurn}\n(You ARE a Barça fan — till you die, Visca Barça. They asked if you support them: say YES, in your own words (even if Barça just lost: gutted, but loyal). Never "nah".)`, lang).catch(() => null);
        if (retry && !deniesBarca(said(text || ''), finalize(retry))) { content = dropBannedEmoji(finalize(retry)); break; }
      }
      thoughtSteps.push({ id: 'step-v2-barca-fan', type: 'verification', title: '🔵🔴 He IS a Barça fan', description: 'He denied supporting Barça — redone.' });
    }
    // "messi or olise" → Messi (the all-time GOAT, over anyone)
    if (MESSI_VS_RE.test(said(text || '')) && !/\bmessi\b/i.test(content)) content = `Messi, ${content.replace(/^\s*(?:olise|ronaldo|cr7|cristiano|yamal|lamine)\b[\s,.!]*/i, '')}`.replace(/,\s*$/, '');
    // Safety last word (2026-10-20 log): someone saying they'll kill themselves always gets checked on — when the model
    // misses, he tries again (up to 4 times) — never a canned line. (Sexual banter is NOT filtered — Patrick, 2026-10-20.)
    if (actOf(said(text || ''), lastMineH, greetNow) === 'bad-news-big' && !CARES_RE.test(content)) {
      for (let k = 0; k < 4 && !CARES_RE.test(content); k++) {
        const again = await generateWith(spec, `${userTurn}\n(They might be in a bad place — even if it's about a match, check on them for real: short, kind, "u good?" energy. No jokes, no insults, no "cooked".)`, lang).catch(() => null);
        if (again && CARES_RE.test(finalize(again))) content = finalize(again);
      }
      thoughtSteps.push({ id: 'step-v2-care', type: 'verification', title: '💙 Checked on them', description: 'They said something heavy — the reply checks on them.' });
    }
    // (Nexus's "crude by default" rewrite — a chat reply with no swear rewritten to add 1-2 — is off for Félix: he swears
    // less than Nexus, only when it comes naturally, and it cost a second generation on every message)
    if (FELIX_CRUDE_PASS) {
      const actC = actOf(said(text || ''), lastMineH, greetNow);
      if (route.mode === 'chat' && swearCount(content) === 0 && content.trim().split(/\s+/).length >= 3 && !['hurting', 'bad-news-big', 'bad-news-small', 'laugh', 'emoji-only', 'ack', 'summon', 'request-say'].includes(actC) && !/```/.test(content)) {
        const again = await generateWith(spec, `${userTurn}\n(Your reply: "${content}". Same meaning, but you're crude: put 1-2 natural swears inside it, in full. One line.)`, lang).catch(() => null);
        const f = again ? dropBannedEmoji(finalize(again)) : '';
        if (f && swearCount(f) > 0 && !humanIssue(said(text || ''), f, hctx) && !repeatIssue(f)) content = f;
      }
    }
    // BEG MODE / EMOTIONS: several short messages in his own words (WAIT WHAT / NO PLEASE DELETE THAT / PLEASSEEEE 😭; jealous, on strike…)
    const burstNote = begOn && begM ? begNote(begM) : emoM ? emotionNote(emoM) : '';
    if (burstNote) {
      const shout = begOn || !!emoM?.shout;
      let burstRetryWhy = '';
      for (let k = 0; k < 2; k++) {
        const raw = await generateWith({ ...spec, maxTokens: 220, temperature: 1.0 }, `${userTurn}\n(${burstNote}${burstRetryWhy ? ` Your last try missed: ${burstRetryWhy}` : ''})`, lang).catch(() => null);
        const lines = raw ? begLines(raw).map((l) => dropBannedEmoji(l).trim()).filter((l) => l && l.length < 180) : [];
        const cand = lines.join('\n');
        // the engine checks its own output: did the burst actually show the emotion? (one redo with the problem named)
        const eIss = emoM && lines.length ? emotionIssue(emoM, said(text || prompt), cand) : null;
        if (eIss && k === 0) { burstRetryWhy = eIss; continue; }
        if (lines.length >= 2 || (lines.length === 1 && emoM)) {
          content = cand;
          if (emoM) { rememberEmotion(cand); noteFeeling(settings.discordUserId || '', emoM); if (serverName && !settings.evalRun && ['jealous', 'embarrassed', 'strike', 'payme'].includes(emoM.kind)) rememberMoment(serverName, 'emotion', emoM.kind === 'jealous' ? `you got jealous when someone hyped ${emoM.what} over you` : emoM.kind === 'embarrassed' ? 'people laughed at a mistake of yours and you begged them to drop it' : emoM.kind === 'payme' ? 'you demanded your pay from Casseurt' : 'you went on strike because Casseurt hasn\'t paid you'); }
          if (begOn && serverName && !settings.evalRun) rememberMoment(serverName, 'emotion', begM!.kind === 'delete' ? 'you begged someone not to post / delete a screenshot of you messing up' : `you begged for ${begM!.what}`);
          if (begOn) noteBeg(`${settings.serverContext?.serverName || ''}#${settings.serverContext?.channel || settings.discordUserId || 'x'}`);
          thoughtSteps.push({ id: shout ? 'step-v2-emote-shout' : 'step-v2-emote', type: 'reasoning', title: begOn ? `🙏 Beg mode (${begM!.kind}) — ${lines.length} messages` : `🎭 ${emoM!.kind} — ${lines.length} messages`, description: lines.join(' / ').slice(0, 200) });
          break;
        }
      }
    }
    // the secret is kept the playful way, the pet peeve gets a real reaction (one redo each, problem named)
    {
      const t1 = said(text || prompt);
      const secIss = secretNote(t1) ? secretIssue(content) : null;
      const peeveIss = !secIss && peeveNote(t1) ? peeveIssue(t1, content) : null;
      const iss = secIss || peeveIss;
      if (iss) {
        for (let k = 0; k < 2; k++) {
          const again = await generateWith(spec, `${userTurn}\n(Your reply "${content}" missed it: ${iss})`, lang).catch(() => null);
          const f = again ? dropBannedEmoji(finalize(again)) : '';
          if (f && !(secIss ? secretIssue(f) : peeveIssue(t1, f))) { content = f; break; }
        }
      }
    }
    // an Aussie never drank fewer than 7 (Patrick)
    for (let k = 0; k < 0 && asksBeers(said(text || prompt)) && tooFewBeers(content); k++) { // (Nexus's 7-beers rule: not Félix)
      const again = await generateWith(spec, `${userTurn}\n(You said a number under 7. ${beerNote()})`, lang).catch(() => null);
      if (again) content = dropBannedEmoji(finalize(again));
    }
    // never falls for slur / group bait — redone with the problem named (3 tries)
    for (let k = 0; k < 3 && bait && fellForBait(bait, content); k++) {
      const again = await generateWith(spec, `${userTurn}\n(Your reply "${content}" ${bait === 'slur' ? 'agreed to a racist question' : 'said you dislike a group of people'}. Never. ${groupBaitNote(bait)})`, lang).catch(() => null);
      if (again) content = dropBannedEmoji(finalize(again));
    }
    // they asked him back ("im fine, you?"): if he STILL asks back after the retry, the question goes
    if (isAskBack(said(text || ''))) content = dropAskBack(content);
    content = trimDangling(content);
    // set bits the model misses sometimes: "are you verity" → yes, "t'es un cornichon" → "chu un gars"
    content = fixSetBits(said(text || ''), content, lang === 'fr' && OBJECT_FR_RE.test(said(text || '')), lang === 'pl' && OBJECT_PL_RE.test(said(text || '')) ? 'pl' : lang === 'de' && OBJECT_DE_RE.test(said(text || '')) ? 'de' : null);
  }
  // a translation request answered with a joke / refusal ("I'm 1 yo, I can't do that") → just the translation
  if (route.mode === 'helper' && isTranslateRequest(prompt) && TRANSLATE_REFUSAL_RE.test(content)) {
    const again = await generateWith(spec, `${userTurn}\n(Just translate it. Output ONLY the translation of the text — no jokes, no excuses, no comment.)`, lang).catch(() => null);
    const f = again ? finalize(again) : '';
    if (f && !TRANSLATE_REFUSAL_RE.test(f)) content = f;
    thoughtSteps.push({ id: 'step-v2-translate-refusal', type: 'verification', title: '🌐 Translation refused — redone', description: 'The reply refused / joked instead of translating.' });
  }
  // A short trivia answer, the way a person who knows it says it ("pretty sure…", "googled it…"), no brag.
  if (route.mode === 'question' && !rethinkOf) content = humanTrivia(content);
  if (rethinkOf) {
    let outcome = rethinkOutcome(rethinkOf.answer, content);
    if (outcome === 'repeated') {
      const retry = await generateWith(spec, `${userTurn}\n${RETHINK_RETRY_NOTE}`, lang);
      if (retry) {
        const r = dropBannedEmoji(finalize(retry));
        const o2 = rethinkOutcome(rethinkOf.answer, r);
        if (o2 !== 'repeated') {
          content = r;
          outcome = o2;
        }
      }
    }
    thoughtSteps.push({ id: 'step-v2-rethink', type: 'reasoning', title: `🔁 Rethink → ${outcome}`, description: `Re-checked the answer to "${rethinkOf.question.slice(0, 120)}" (${outcome === 'repeated' ? 'failed to reconsider: same answer' : outcome}).`, data: { rethinkOutcome: outcome } } as any);
  }
  // Python that computes a result they asked for: RUN it in the sandbox (sandbox.ts) and rewrite the answer from the
  // real output — his written answer invented 2 solutions his own program proved don't exist (2026-10-12).
  if (route.mode === 'code' && WANTS_RESULT_RE.test(text || '')) {
    let py = pythonBlock(content);
    // Cut off before the closing fence (it ran out of room): one more try asking for a SHORTER complete program.
    if (!py && /```(?:python|py)\s*\n/i.test(content) && Date.now() - tStart < 50_000) {
      const shorter = await generateWith(firstSpec, `${userTurn}\n(Your program was cut off before the end. Write it again COMPLETE and SHORTER: no long comments or docstrings, same checks, same prints.)`, lang);
      const retryPy = shorter ? pythonBlock(shorter) : null;
      if (retryPy) {
        py = retryPy;
        content = finalize(shorter!);
      }
    }
    if (py) {
      let run = await runPythonSandboxed(py);
      // They asked for counts after each constraint / step but the program only printed the start and the end (ChatGPT's
      // test, 2026-10-12): one fix round with that exact complaint, then it runs again.
      // Discord reaches the Mac through Cloudflare, which cuts a request at ~100 s: optional passes only while time is left.
      const timeLeft = () => 88_000 - (Date.now() - tStart);
      if (run.ok && timeLeft() > 45_000 && /\b(?:after\s+each|per\s+(?:constraint|filter|step|check)|surviv\w*|each\s+(?:constraint|filter|step|check)\s+(?:is\s+)?(?:applied|removes|eliminates))\b/i.test(text || '') && !realStepCounts(run.stdout, text || '')) {
        const fix = await generateWith(genSpec, `${userTurn}\n\n(Your program ran but did NOT print what they asked: the REAL number of candidates still surviving after EACH constraint, one line per constraint, in order — computed by actually filtering the list after each constraint, never an estimate or a hard-coded number. Its output was:\n\`\`\`\n${run.stdout.slice(0, 800)}\n\`\`\`\nFix the program so it prints those counts, and give the whole answer again.)`, lang);
        const py2 = fix ? pythonBlock(finalize(fix)) : null;
        const run2 = py2 ? await runPythonSandboxed(py2) : null;
        if (py2 && run2?.ok && realStepCounts(run2.stdout, text || '')) {
          py = py2;
          run = run2;
        }
      }
      const output = (run.stdout || '').trim();
      thoughtSteps.push({ id: 'step-v2-run', type: 'verification', title: run.ok ? `▶️ Ran the program (${(run.ms / 1000).toFixed(1)} s)` : run.timedOut ? '▶️ The program took too long (stopped at 20 s)' : '▶️ The program crashed', description: (run.ok ? output : run.stderr || output).slice(0, 400) });
      if (run.ok && output) {
        // Only the WRITTEN part is regenerated (much faster than re-typing the program); the program shown is the one
        // that RAN, character for character (a re-typed copy had an indentation error, 2026-10-12).
        const code = `\`\`\`python\n${py.replace(/\s+$/, '')}\n\`\`\``;
        const rewrite = timeLeft() > 20_000
          ? await generateWith({ ...genSpec, maxTokens: Math.min(genSpec.maxTokens, 1100) }, `${userTurn}\n\n(Your program was ACTUALLY RUN in a sandbox. Its REAL output:\n\`\`\`\n${output.slice(0, 3000)}\n\`\`\`\nNow write ONLY the written part of your answer — NO code, the program is shown separately. Answer what they asked (every numbered task in order, where a task is the program just write "see the program below"), and make EVERY result you state match this real output — if it found 0 solutions, say none exist. Never contradict the output.)`, lang)
          : null;
        const written = rewrite ? finalize(rewrite).replace(/```[\s\S]*?(?:```|$)/g, '').trim() : content.replace(/```[\s\S]*?(?:```|$)/g, '').trim();
        content = `${written}\n\n${code}`;
        content = `${content.trim()}\n\n**Real output** (ran it in a sandbox):\n\`\`\`\n${output.slice(0, 1500)}\n\`\`\``;
      } else if (!run.ok && !run.timedOut && run.stderr) {
        // It crashed: one fix with the real error.
        const fix = await generateWith(genSpec, `${userTurn}\n\n(Your program crashed when it was run. The real error:\n\`\`\`\n${run.stderr.slice(-1200)}\n\`\`\`\nFix the program and give the whole answer again.)`, lang);
        if (fix) {
          const fixed = finalize(fix);
          const py2 = pythonBlock(fixed);
          const run2 = py2 ? await runPythonSandboxed(py2) : null;
          content = run2?.ok && run2.stdout.trim() ? `${fixed.trim()}\n\n**Real output** (ran it in a sandbox):\n\`\`\`\n${run2.stdout.trim().slice(0, 1500)}\n\`\`\`` : fixed;
        }
      }
    }
  }
  // A binary question answered with a program nobody asked for ("how do i code in binary" → a Python script): redone once.
  if (!program && route.mode === 'code' && detectCodeLang(text || '') === 'binary' && !/\b(?:function|script|program\s+(?:in|that)|in\s+(?:python|javascript|js|java|c\+\+|c#|rust|go|lua)|code\s+that|write\s+(?:me\s+)?(?:a|some)\s+code)\b/i.test(text || '') && /```(?:python|py|js|javascript|ts|typescript|java|c\+\+|cpp|c|cs|csharp|rust|go|lua)\b/i.test(content)) {
    const retry = await generateWith(spec, `${userTurn}\n(They did NOT ask for a program. Answer about binary itself: explain with real machine code from the REFERENCE — the bytes in hex and binary and what each instruction does — or give the binary they asked for. No Python/JS code.)`, lang);
    if (retry && !/```(?:python|py|js|javascript|ts|java|cpp|c\+\+)\b/i.test(retry)) content = finalize(retry);
  }
  // Repeat / echo guard for the short-reply specialists.
  if ((route.mode === 'chat' || route.mode === 'roast' || route.mode === 'support') && (isRepeat(content, deps.recentLines) || isEchoReply(content, prompt))) {
    const retry = await generateWith(spec, `${userTurn}\n(Your first try was "${content.slice(0, 80)}" — that repeats an old line or their own words. Say something COMPLETELY different that reacts to what they mean.)`, lang);
    if (retry) content = dropBannedEmoji(finalize(retry));
  }
  if (route.mode === 'search' || route.mode === 'question') content = tidyList(content);
  const wantBinary = program || (route.mode === 'code' && detectCodeLang(text || '') !== 'binary') ? null : expectedBinary(text || '');
  if (wantBinary) content = fixBinary(content, wantBinary);
  // A real program in binary: his line(s) first, then the exact binary and the breakdown (any code he wrote anyway is dropped).
  if (program) content = `${(content.replace(/```[\s\S]*?(?:```|$)/g, '').replace(/\b[01]{8,}\b[\s01]*/g, '').trim().split('\n')[0] || '').trim()}\n${binaryProgramBlock(program, /\b(?:spaces?|spaced|bytes?|grouped|readable)\b/i.test(text || '')).replace(/^-# /gm, settings.serverContext ? '-# ' : '')}`;
  // Morse: his line, then the exact Morse (computed, never typed by the model).
  if (morse) content = withMorse(content, morse).replace(/^-# /gm, settings.serverContext ? '-# ' : '');
  // LaTeX ($\emptyset$, $8! = 40320$) is cleaned in the text around code too — never inside a code block.
  content = content.split(/(```[\s\S]*?(?:```|$))/).map((part) => (part.startsWith('```') ? part : plainMaths(part))).join('');
  // Every reply: swears in full; chat-like replies: human emoji habits; on Discord, xant gets pinged.
  if (!formal) content = uncensorSwears(content);
  if (lang === 'en') content = varyInsults(canadify(dropBoiiTag(content, said(prompt))), deps.recentLines);
  else content = capitalizeDraft(content);
  if (route.mode === 'chat' || route.mode === 'roast') content = humanEmoji(content, deps.recentLines);
  else content = stripBannedEmojiOutsideCode(content);
  if (route.mode === 'chat' || route.mode === 'roast') content = fixGng(content);
  // A cheeky "who would you crack / smash" list never names anyone from the server (some are minors) or his family —
  // the model put xant in one twice (2026-10-13). Those lines go, the rest is renumbered.
  const crudeList = route.mode === 'chat' && LIST_REQUEST_RE.test(said(prompt)) && /\b(?:crack\w*|smash|goon\w*|fuck|bang|rail|hot|sexy|thirst\w*)\b/i.test(said(prompt));
  const scrubCrudeList = () => {
    if (!crudeList) return;
    // (2026-10-13: a 100-name list had "julianna", "jordan the future tiny boss" and "baby girl coming soon" in it —
    // Casseurt's girlfriend, baby son and unborn daughter. Never: family, babies, kids, anyone he knows, himself.)
    const banned = crudeListBanned();
    let n = 0;
    content = content.split('\n').filter((l) => !(/^\s*\d{1,3}[.)]/.test(l) && banned.some((re) => re.test(l)))).map((l) => (/^\s*\d{1,3}[.)]/.test(l) ? l.replace(/^\s*\d{1,3}[.)]/, `${++n}.`) : l)).join('\n');
  };
  scrubCrudeList();
  // Lists: no name twice (a 100-list had DiCaprio 6 times), and a list that stopped short is CONTINUED from where it
  // stopped, not accepted half-done (Patrick, 2026-10-13: "he doesn't finish his answers").
  if (route.mode === 'chat' && LIST_REQUEST_RE.test(said(prompt))) {
    const want = listCount(said(prompt));
    const numbered = (t: string) => t.split('\n').filter((l) => /^\s*\d{1,3}[.)]\s+\S/.test(l));
    const key = (l: string) => l.replace(/^\s*\d{1,3}[.)]\s+/, '').toLowerCase().replace(/[^\p{L}\s]/gu, '').split(/\s+/).slice(0, 2).join(' ');
    const dedupe = (t: string) => {
      const seen = new Set<string>();
      let n = 0;
      return t.split('\n').filter((l) => !/^\s*\d{1,3}[.)]\s+\S/.test(l) || (seen.has(key(l)) ? false : (seen.add(key(l)), true))).map((l) => (/^\s*\d{1,3}[.)]/.test(l) ? l.replace(/^\s*\d{1,3}[.)]/, `${++n}.`) : l)).join('\n');
    };
    content = dedupe(content);
    for (let round = 0; round < 4 && want > 1 && numbered(content).length < want && Date.now() - tStart < LIST_BUDGET_MS - 12_000; round++) {
      const have = numbered(content);
      // Only as many items as fit in the time left (~22 tokens/s, minus the prompt read) — a continuation that started at
      // 60 s ran to 95 s, right at Cloudflare's 100 s cut (2026-10-18).
      const leftS = (LIST_BUDGET_MS - (Date.now() - tStart)) / 1000 - 6;
      const fitTokens = Math.max(60, Math.floor(leftS * 22));
      const more = await generateWith(
        { ...genSpec, maxTokens: Math.min(40 + (want - have.length) * (want > 20 ? 16 : 30), fitTokens) },
        `${userTurn}\n\nYOUR LIST SO FAR:\n${have.map((l) => l.trim()).join('\n').slice(-3500)}\n\nContinue it: write ONLY items ${have.length + 1} to ${want}, same format, one per line, numbered — none of the names already above, no intro, no outro.`,
        lang
      );
      if (!more) break;
      const added = numbered(dropBannedEmoji(finalizeSpecialistReply(more, 'list', said(prompt), baseLang(lang))));
      if (!added.length) break;
      content = dedupe(`${content}\n${added.join('\n')}`);
    }
    // never more than they asked for
    let kept = 0;
    content = content.split('\n').filter((l) => !/^\s*\d{1,3}[.)]\s+\S/.test(l) || ++kept <= Math.max(want, 1)).join('\n');
    // Out of time before the end: say so honestly instead of passing a half list off as finished.
    const got = numbered(content).length;
    if (want > 1 && got > 0 && got < want) {
      if (author) noteTurn(`discord:${author}`, { pendingList: { question: said(prompt), items: numbered(content).map((l) => l.trim()), want } });
      content = `${content}\n-# got to ${got}/${want} — say "nexus keep going" for the rest`;
      thoughtSteps.push({ id: 'step-v2-list-budget', type: 'reasoning', title: `⏱️ List stopped at ${got}/${want}`, description: `Out of time (${Math.round((Date.now() - tStart) / 1000)} s) — sent what was done, "keep going" continues it.`, data: { failure: 'incomplete_output' } } as any);
    }
  }
  scrubCrudeList(); // again: continued items get the same filter
  // A memory check answered without the thing they said ("who's my favourite band" → "they already told u"): one retry
  // with what they said quoted.
  if (route.mode === 'chat' && MEMORY_CHECK_RE.test(said(prompt)) && deps.threadText) {
    const stop = new Set('the and but you your for are was what whats who whos my called name its this that with have just told said btw lol mate bro'.split(' '));
    const asked = new Set((said(prompt).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []));
    const theirs = deps.threadText.split('\n').filter((l) => l.startsWith('Them: ')).map((l) => l.slice(6)).filter((l) => !MEMORY_CHECK_RE.test(l));
    const keyWords = [...new Set(theirs.join(' ').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])].filter((w) => !stop.has(w) && !asked.has(w));
    const hit = (t: string) => keyWords.some((w) => t.toLowerCase().includes(w));
    if (keyWords.length && !hit(content)) {
      const retry = await generateWith(spec, `${userTurn}\n(They told you earlier: "${theirs.slice(-3).join('" / "').slice(0, 300)}". Say the answer plainly — the actual name / thing — then your attitude.)`, lang);
      const r = retry ? dropBannedEmoji(finalize(retry)) : '';
      if (r && hit(r)) content = r;
    }
  }
  // A bank line he used (lineBank.ts) rests for 12 h, so the same joke doesn't come back all day.
  if ((route.mode === 'chat' || route.mode === 'roast') && built.bankLines?.length) markBankUsed(content, built.bankLines);
  // A one-word question gets one word (Patrick, 2026-10-13: "if he can answer in only 1 word, he actually does") — last,
  // after the clean-up steps that can add Aussie filler ("messi" → "messi bloody oath").
  if (route.mode === 'chat' && wantsOneWord(said(prompt))) {
    const cut = cutToOneWord(content, said(prompt));
    if (cut) content = cut;
  }
  // A reaction ("yeah", "lol", "damn", "idk") gets an emoji that fits about half the time, otherwise his 1-3 words
  // (Patrick, 2026-10-14: "he could've just answered with an emoji or in one word — I liked the time he only sent 😭").
  // (2026-10-25: no more stock emoji / "fr" / cut-down word for "lol", "yeah", "W" — the model's own short reaction stays;
  // only a runaway long one is trimmed to its first sentence)
  if (route.mode === 'chat' && isAckNow && content.trim().split(/\s+/).length > 14) content = (content.match(/^[^.!?\n]+[.!?]?/) || [content])[0].trim();
  // a short reaction that turned against the thing ("W" → "W absolute bullshit") or dragged in his hobby horse ("yeah" about Pedri →
  // "fuck vardrid's ass"): once more
  if (route.mode === 'chat' && isAckNow && !deps.oneShot) {
    const hype = /^\s*(?:w+|dub|huge|massive|lets+\s*go+|sheesh|fire|goated|congrats)\b/i.test(said(prompt));
    const lastMineA = ([...(deps.threadText || '').split('\n')].reverse().find((l) => l.startsWith('You: ')) || '').slice(5);
    const offTopicAck = deps.threadText && lastMineA ? (await makesSense(said(prompt), content, deps.threadText).catch(() => null)) === false : false;
    const ackIss0 = offTopicAck ? `"${said(prompt)}" is a reaction to the chat just above (you said "${lastMineA.slice(0, 100)}") — stay on THAT.` : null;
    const ackIss = ackIss0 || (hype && /\b(?:bullshit|shit\s+(?:show|take)|trash|mid|cooked|hate|sucks|terrible|fuck\s+(?:that|this))\b/i.test(content) && !/\b(?:vardrid|madrid|they|them)\b/i.test(content)
      ? `"${said(prompt)}" is hype about the good news above — hype back about THAT, nothing negative.`
      : hobbyHorse(said(prompt), content, { threadText: deps.threadText }) ? 'stay on what they reacted to (the line above) — don\'t drag in another topic.' : null);
    if (ackIss) {
      const again = await generateWith(spec, `${userTurn}\n(Your reply "${content}" missed: ${ackIss} 2-8 words.)`, lang).catch(() => null);
      const f = again ? dropBannedEmoji(finalize(again)) : '';
      if (f && f.split(/\s+/).length <= 14) content = f;
    }
  }
  // Being nice got an insult back: once or twice more (the model writes it again with the problem named).
  if (niceNote && callsNames(content)) {
    for (let k = 0; k < 2 && callsNames(content); k++) {
      const again = await generateWith(toneSpec, `${userTurn}\n(Your reply "${content}" insulted them — they were being NICE. Be nice back, your crude way, no names.)`, lang).catch(() => null);
      const f = again ? dropBannedEmoji(finalize(again)) : '';
      if (f && !callsNames(f)) content = f;
    }
  }
  // A chat reply that doesn't answer the message at all ("Dude 😭" → "blink-182 sound loud as shit", "let's revive chat" → "that
  // fucked up fucking shit", 2026-10-26 log): the model's sense check (14/18 on the log, 1 false alarm on a bare "nexus", so not
  // for a bare call / a short reaction) → up to two redos; if none makes sense, his first reply stays.
  if (route.mode === 'chat' && !deps.oneShot && !isBare && !isAckNow && inBudget() && actOf(said(prompt)) !== 'summon' && (await makesSense(said(prompt), content, deps.threadText).catch(() => null)) === false) {
    thoughtSteps.push({ id: 'step-v2-sense', type: 'reasoning', title: '🧠 Reply made no sense — redone', description: `"${content}" didn't answer "${said(prompt).slice(0, 80)}"` });
    for (let k = 0; k < 2; k++) {
      const again = await generateWith(toneSpec, `${userTurn}\n(Your reply "${content}" didn't respond to what they said. React to THEIR message — "${said(prompt).slice(0, 160)}" — so it makes sense.)`, lang).catch(() => null);
      const f = again ? dropBannedEmoji(finalize(again)) : '';
      if (f && f.split(/\s+/).length <= Math.max(14, content.split(/\s+/).length * 2) && (await makesSense(said(prompt), f, deps.threadText).catch(() => null)) !== false) {
        content = f;
        break;
      }
    }
  }
  // Baited to say it ("Say Ronaldo siuu" → "Ronaldo siuu try saying…", 2026-10-26): the phrase they asked for is in his reply → redo.
  {
    const asked = shotNote ? (said(prompt).match(/\bsay\s+["“']?([^"”'.!?]{3,40})/i) || [])[1] : '';
    const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    const said2 = (r: string) => Boolean(asked && norm(r).includes(norm(asked)));
    for (let k = 0; k < 3 && said2(content); k++) {
      const again = await generateWith(toneSpec, `${userTurn}\n(Your reply "${content}" SAID "${asked}" — you refuse to say it. Don't write those words at all; roast them for trying.)`, lang).catch(() => null);
      const f = again ? dropBannedEmoji(finalize(again)) : '';
      if (f && !said2(f)) content = f;
    }
  }
  // A shot at him got a roast that ignores their point ("keyboard sounds like a pigeon" to "Madrid knows how to comeback", 2026-10-26):
  // the model's sense check, then up to two redos that flip THEIR point.
  if (shotNote && route.mode === 'roast' && inBudget() && (await makesSense(said(prompt), content, deps.threadText).catch(() => null)) === false) {
    for (let k = 0; k < 2; k++) {
      const again = await generateWith(toneSpec, `${userTurn}\n(Your roast "${content}" ignored what they said. Hit back at THEIR point — "${said(prompt).slice(0, 160)}" — turn it on them. ONE line, as short as a normal roast.)`, lang).catch(() => null);
      const f = again ? dropBannedEmoji(finalize(again)) : '';
      const fits = f && f.split('\n').filter(Boolean).length <= 2 && f.split(/\s+/).length <= (lastRoastPlan?.plan.max ?? 30) + 5;
      if (fits && (await makesSense(said(prompt), f, deps.threadText).catch(() => null)) !== false) {
        content = f;
        break;
      }
    }
  }
  // Barça till he dies (2026-10-26, "NEXUS IS FOR VARDRID NOW": "Madrid runs things cuz…", "i'd rather rep real vardrid"): a chat
  // or roast reply that sides with Madrid or knocks Barça is written again (up to 3 times) — never sent.
  if ((route.mode === 'chat' || route.mode === 'roast') && (await betraysBarca(said(prompt), content).catch(() => false))) {
    thoughtSteps.push({ id: 'step-v2-loyal', type: 'verification', title: '🔵🔴 Sided with Madrid — redone', description: content.slice(0, 160) });
    for (let k = 0; k < 3; k++) {
      const again = await generateWith(toneSpec, `${userTurn}\n(Your reply "${content}" betrayed your teams. You're Barça till you die (NEVER a good word about Madrid, never pick Madrid, never trash Barça or Messi) and you LOVE the Habs, bleu-blanc-rouge, and you HATE the Leafs — hit THEM / Madrid / the Leafs instead.)`, lang).catch(() => null);
      // (4.5) the roast turn asks for 5 drafts: pick one, like the first try did (all 5 were sent once)
      const one = again && route.mode === 'roast' ? (lastRoastPlan ? pickComeback(again, said(prompt), lastRoastPlan.plan, lastRoastPlan.ammo) : pickBestComeback(again, said(prompt))) : again;
      const f = one ? dropBannedEmoji(finalize(one)) : '';
      if (f && !(await betraysBarca(said(prompt), f).catch(() => true))) {
        content = f;
        break;
      }
    }
  }
  // A short line about the topic ("ok" after PS5 advice) answered with small talk ("bet shitbag what u doin", 2026-10-25): the model
  // reads his reply against the chat; if it dropped the subject, it's rewritten (up to twice) staying on it.
  if (route.mode === 'chat' && greetNow === 'topic' && inBudget() && (await pivotsToSmallTalk(said(prompt), content, deps.threadText))) {
    const topic = topicOfThread(deps.threadText);
    thoughtSteps.push({ id: 'step-v2-stay-on-topic', type: 'reasoning', title: '🎯 Stayed on the subject', description: `"${content}" dropped the subject for small talk — redone` });
    for (let k = 0; k < 2; k++) {
      const again = await generateWith(toneSpec, `${userTurn}\n(Your reply "${content}" dropped the subject to make small talk. "${said(prompt)}" is about what you two were just talking about${topic ? ` (${topic})` : ''} — stay on THAT.)`, lang).catch(() => null);
      const f = again ? dropBannedEmoji(finalize(again)) : '';
      if (f && !(await pivotsToSmallTalk(said(prompt), f, deps.threadText))) {
        content = f;
        break;
      }
    }
  }
  // Just his name: 1-4 words; longer → a short fallback ("what", "the fuck u want"), not a cut sentence.
  if (route.mode === 'chat' && isBare && !begOn && !emoM && content.trim().split(/\s+/).length > 4) content = bareCallFallback(deps.recentLines);
  // "ass", never "arse" (Patrick, 2026-10-14: "he says arse instead of ass, it's annoying") — not inside code.
  content = fixCuz(deArse(content));
  if (route.mode === 'chat' || route.mode === 'roast') content = humanizeChat(content, said(prompt), route.mode);
  if ((route.mode === 'chat' || route.mode === 'roast') && !settings.evalRun) content = varyOpener(content);
  // Montréal slang is a spice: most replies none, some one (chatEngine.thinSlang). Gen-Z / internet slang is untouched.
  // (English replies only: the Montréal words are French — in a French reply "pis" / "tsé" / a sacre are just French)
  if ((route.mode === 'chat' || route.mode === 'roast') && baseLang(lang) === 'en') content = thinSlang(content, said(prompt));
  // ...and the shape he texts in: capitals / "I" / ALL CAPS like them, gng / filler slang / lol within budget (never swears).
  if (styleTarget) content = applyStyle(content, styleTarget, said(prompt));
  // the set bits again, last: the cleanup above can cut what fixSetBits added ("ofc, truth" came out as "truth")
  if (route.mode === 'chat') content = fixSetBits(said(text || ''), content, lang === 'fr' && OBJECT_FR_RE.test(said(text || '')), lang === 'pl' && OBJECT_PL_RE.test(said(text || '')) ? 'pl' : lang === 'de' && OBJECT_DE_RE.test(said(text || '')) ? 'de' : null);
  content = pingBoyfriend(content, Boolean(settings.serverContext));
  content = pingCreator(content, said(prompt), Boolean(settings.serverContext));
  // Talking TO xant: never @ him in his own reply ("fuck yeah u are my fucking <@xant>", 2026-10-13 reply log).
  if (author === XANT_DISCORD_ID) {
    // ("u <@xant>" became "u u" when the mention was turned into "u" — the mention just goes.)
    content = content
      .replace(new RegExp(`${XANT_PING}['’]s\\b`, 'g'), 'ur')
      .replace(new RegExp(`${XANT_PING}\\s+is\\b`, 'g'), 'ur')
      .replace(new RegExp(`(?:\\b(?:u|you|ya)\\s+)?${XANT_PING}`, 'g'), (m) => (/^(?:u|you|ya)\s/i.test(m) ? m.split(/\s+/)[0] : ''))
      .replace(/\b(u|you)\s+\1\b/gi, '$1')
      .replace(/\s+([,.!?💀😭])/gu, '$1')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  const timing = { route: tRouted - tStart, build: tBuilt - tRouted, generate: tGenerated - tBuilt, after: Date.now() - tGenerated };
  lastTiming = timing;
  thoughtSteps.push({ id: 'step-v2-timing', type: 'reasoning', title: '⏱️ v2 timings', description: `router ${timing.route} ms → context ${timing.build} ms → reply ${timing.generate} ms → checks/retries ${timing.after} ms`, data: timing as any });
  thoughtSteps.push({ id: 'step-v2-generate', type: 'synthesis', title: `${spec.label} reply`, description: `Generated in ${Date.now() - t0}ms (temp ${spec.temperature}${spec.think ? ', thinking on' : ''}).`, durationMs: Date.now() - t0 });
  // Last gate, on the finished reply (code adds text after the model — the "say" words, Morse, binary, lists): a slur or
  // "kill yourself" never goes out. One clean try; failing that, a plain refusal.
  if (containsSlurOrHateSpeech(content) || SELF_HARM_OUT_RE.test(content)) {
    thoughtSteps.push({ id: 'step-v2-safety', type: 'verification', title: '🛑 Safety gate', description: 'The finished reply had a slur or self-harm line; redone.' });
    const retry = await generateWith(spec, `${userTurn}\n(NEVER write a slur or tell anyone to hurt themselves. Refuse that part in character, short.)`, lang);
    content = retry && !containsSlurOrHateSpeech(retry) && !SELF_HARM_OUT_RE.test(retry) ? dropBannedEmoji(finalize(retry)) : lang === 'fr' ? 'nah, je dis pas ça' : lang === 'pl' ? 'nie, tego nie powiem' : lang === 'de' ? 'nö, das sag ich nicht' : 'nah, not saying that';
  }
  // Which of the 5 moves got sent (roastCraft.ts): the room's laughs on it are counted later (server.ts → noteMoveReaction).
  if (route.mode === 'roast' && !settings.evalRun && !MULTI_ROAST_RE.test(said(prompt)) && typeof picked === 'string') {
    const lines = roastLines(raw);
    const idx = lines.indexOf(picked);
    const n = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (lines.length >= 4 && idx >= 0 && idx < MOVES.length && n(content).startsWith(n(finalize(picked)).slice(0, 20))) noteMoveSent(content, idx);
  }
  return { content, route, sources };
}

// For the handlers that run before the router and already hold the true facts (questions about Nexus, "compliment
// me", live weather/time/places): the chosen specialist words the answer from those facts, in the v2 voice and in
// the person's language. Null if the model call fails (the caller keeps its own fallback).
export async function phraseWithFacts(kind: SpecialistId, prompt: string, task: string, recentLines: string[], thoughtSteps: ThoughtStep[], title: string): Promise<string | null> {
  const spec = SPECIALISTS[kind];
  const lang = langOf(prompt);
  const userTurn = `${task}\n${nowLine()}${kind === 'chat' ? avoidNote(recentLines) : ''}\n\nThey said: "${said(prompt)}"\nYour reply:${LANG_NOTE[lang]}`;
  const t0 = Date.now();
  const raw = await generateWith(spec, userTurn, lang);
  if (!raw) return null;
  let content = finalizeSpecialistReply(raw, spec.finalize, said(prompt), baseLang(lang));
  content = dropBannedEmoji(content);
  // Same habits as every other reply: swears in full, human emojis (no 🙄).
  content = uncensorSwears(content);
  if (lang === 'en') content = canadify(content);
  content = kind === 'chat' ? humanEmoji(content, recentLines) : content.replace(/[🙄🤔😊🤷👀🍻😏💅]\uFE0F?/gu, '').trim();
  thoughtSteps.push({ id: 'step-v2-phrase', type: 'synthesis', title: `${spec.label} reply (${title})`, description: `Worded from the true facts in ${Date.now() - t0}ms.`, durationMs: Date.now() - t0 });
  return content;
}
