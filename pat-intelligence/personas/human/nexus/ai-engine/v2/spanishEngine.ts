// Spanish engine (2026-10-19, Patrick: "massively improve Spanish… as good as English, understand Spanish as well as
// English"). The real log: every Spanish message got the same Spain template ("qué coño… tío"), even from a Latin
// American ("Tío es un español diferente, el latín" → "coño, qué pendejo es ese tío" — Spain + Mexico mixed, and he
// didn't get the point); "porque eres asi w" (w = wey) → "qué coño significa eso tío".
// So, in code (no model call):
//   1. the DIALECT of their Spanish (Spain, Mexico, Argentina/Uruguay, Colombia, Chile, Caribbean, Peru, or neutral Latin
//      American) from the words they use — kept per person for 30 min;
//   2. the reply note for THAT dialect: its pronoun (vos / tú), its slang and swears, never another country's;
//   3. after generation: English / Aussie words that leaked in are flagged, and another dialect's slang is swapped for the
//      person's equivalent (a Mexican never gets "tío", an Argentine never gets "güey").
// Runs on the engine Mac (Railway only hosts the Discord bot); everything here is a few KB.

export type Dialect = 'es-ES' | 'es-MX' | 'es-AR' | 'es-CO' | 'es-CL' | 'es-CAR' | 'es-PE' | 'es-LA';

const w = (list: string) => new RegExp(`(?<![\\p{L}])(?:${list})(?![\\p{L}])`, 'giu');
const MARKERS: Array<[Dialect, RegExp, number]> = [
  ['es-ES', w('tío|tía|tíos|vale|mola|molan|guay|joder|hostia|coño|gilipollas|flipa[rs]?|flipando|chaval|chavala|vosotros|vosotras|sois|tenéis|queréis|habéis|estáis|vais|os|currar|curro|pasta|móvil|ordenador|me la suda|en plan|tronco|majo|maja|pringado|cutre|de puta madre|qué fuerte|mogollón|chulo|pillar|piba|pibe(?=\\s+de\\s+españa)'), 1],
  ['es-MX', w('güey|guey|wey|we|no mames|qué pedo|que pedo|chido|chida|neta|órale|orale|chingón|chingona|chingada|chingado|pinche|cabrón|carnal|morro|morra|chamba|lana|naco|fresa|padre(?=\\s|$)|qué onda|ahorita|ándale|andale|verga|alv|ptm|mande|vato|bato|crudo|chafa|aguas|simón|nel|mamón|mamona|cuate'), 1],
  ['es-AR', w('che|boludo|boluda|boludos|vos|sos|tenés|querés|sabés|podés|vení|mirá|decime|dale|posta|re|bondi|chabón|chabona|pibe|piba|mina|laburo|laburar|quilombo|guita|birra|la concha|forro|forra|flashear|flasheaste|garpar|chamuyo|copado|copada|al pedo|mufa|joya|aguante|ojete|bardo|fiaca'), 1],
  ['es-CO', w('parce|parcero|parcera|bacano|bacana|chimba|gonorrea|marica|qué más|que mas|berraco|berraca|guayabo|chévere|parche|una nota|qué hubo|quiubo|mamera|sapo|gomelo|pola'), 1],
  ['es-CL', w('weón|weon|weona|wn|po|cachai|cachái|bacán|fome|pololo|polola|carrete|cuático|al tiro|la raja|filete|huevón|huevon|pucha|caleta|altiro|choro|cuea|ql|qliao|culiao'), 1],
  ['es-CAR', w('pana|asere|qué lo que|klk|vaina|chévere|bacano|jevo|jeva|mi pana|tremendo|janguear|corillo|bellaco|cabrón(?=.*\\bboricua)|wepa|acere|qué bolá|guagua'), 1],
  ['es-PE', w('causa|pata|bacán|chévere|jato|chamba|jerga|pe|al toque|chibolo|chibola|huachafo|pituco|mano(?=\\s|$)'), 1],
];
// Someone saying they speak Latin American Spanish / aren't from Spain.
const LATINO_RE = /(?<![\p{L}])(?:latino|latín|latinoamericano|latinoamerica|latam|no\s+soy\s+de\s+españa|español\s+(?:latino|de\s+latinoamérica|neutro))(?![\p{L}])/iu;
const SPAIN_RE = /(?<![\p{L}])(?:de\s+españa|español\s+de\s+españa|soy\s+español|soy\s+española|madrid|barcelona\s+(?:es\s+)?mi\s+ciudad|castellano)(?![\p{L}])/iu;

export function detectDialect(text: string): { dialect: Dialect; sure: boolean } {
  const t = text || '';
  if (LATINO_RE.test(t)) return { dialect: 'es-LA', sure: true };
  const scores = MARKERS.map(([d, re]) => [d, (t.match(re) || []).length] as const).sort((a, b) => b[1] - a[1]);
  if (SPAIN_RE.test(t)) return { dialect: 'es-ES', sure: true };
  const [best, second] = scores;
  if (best[1] === 0) return { dialect: 'es-LA', sure: false };
  // "che" + "vos" = Argentina even with one Spain word around; a tie stays neutral
  if (second && best[1] === second[1]) return { dialect: 'es-LA', sure: false };
  return { dialect: best[0], sure: best[1] >= 2 };
}

// Per person, for 30 min: one "güey" earlier in the chat keeps it Mexican.
const remembered = new Map<string, { dialect: Dialect; at: number }>();
export function dialectFor(text: string, person?: string, now = Date.now()): Dialect {
  const d = detectDialect(text);
  const prev = person ? remembered.get(person) : undefined;
  const fresh = prev && now - prev.at < 30 * 60_000 ? prev.dialect : undefined;
  const pick = d.sure || !fresh ? (d.dialect !== 'es-LA' || !fresh || d.sure ? d.dialect : fresh) : fresh;
  if (person) remembered.set(person, { dialect: pick, at: now });
  if (remembered.size > 5000) remembered.delete(remembered.keys().next().value as string);
  return pick;
}

const DIALECT_NOTE: Record<Dialect, string> = {
  'es-ES': 'Español de ESPAÑA: tú / vosotros. Slang: tío, tía, vale, mola, flipar, en plan, me la suda, de puta madre, qué fuerte, chaval. Tacos: joder, hostia, coño, me cago en, gilipollas, cabrón. NUNCA güey, boludo, parce, wey.',
  'es-MX': 'Español de MÉXICO: tú. Slang: güey, no mames, qué pedo, chido, neta, órale, chingón, pinche, carnal, ahorita, qué onda. Tacos: verga, chingada, puta madre, pendejo, cabrón. NUNCA tío, vale, mola, joder, coño, boludo.',
  'es-AR': 'Español de ARGENTINA / URUGUAY: VOS (sos, tenés, querés, mirá, decime). Slang: che, boludo, re, posta, dale, quilombo, copado, chabón, birra, laburo, al pedo. Tacos: la concha de tu madre, forro, boludo, la puta madre. NUNCA tú/eres, tío, güey, vale, mola.',
  'es-CO': 'Español de COLOMBIA: tú (o usted entre panas). Slang: parce, bacano, qué más, pues, chimba (bueno), berraco, parche, chévere, una nota. Tacos: gonorrea, hijueputa, marica (entre amigos). NUNCA tío, güey, boludo, vale.',
  'es-CL': 'Español de CHILE: tú. Slang: weón, po, cachai, bacán, fome, la raja, al tiro, caleta, carrete. Tacos: weón, culiao, conchetumare. NUNCA tío, güey, boludo, vale.',
  'es-CAR': 'Español del CARIBE (Puerto Rico / República Dominicana / Cuba / Venezuela): tú. Slang: pana, mi pana, qué lo que, klk, vaina, chévere, tremendo, janguear, asere (Cuba). Tacos: coño (Caribe), mamaguevo, cabrón. NUNCA tío, güey, boludo, vale.',
  'es-PE': 'Español de PERÚ: tú. Slang: causa, pata, bacán, chévere, jato, al toque, chamba, pe. Tacos: huevón, conchatumare, mierda. NUNCA tío, güey, boludo, vale.',
  'es-LA': 'Español LATINO neutro (no de España): tú. Slang común: bro, no manches, qué onda, chévere, de una, neta, wey solo si ellos lo usan. Tacos: mierda, puta madre, pendejo, cabrón. NUNCA tío, vale, mola, vosotros, joder (eso es de España).',
};

/** The language note for a Spanish reply, in their dialect (replaces the old one-size Spain-flavoured note). */
export function spanishNote(dialect: Dialect): string {
  return `\n\n(IDIOMA: responde SOLO en español, natural y correcto, como un chaval en Discord — nunca usted salvo en Colombia. ${DIALECT_NOTE[dialect]} Maldice dentro de las frases, nunca una ráfaga al principio; insultos SOLO a quien te insulta — nunca a Messi ni al Barça (Messi es TU GOAT, el Barça TU club). Entiende lo que dicen y responde a ESO, no con una frase genérica (nunca "qué onda con eso"). Un saludo o "cómo estás" → contesta cómo estás tú, normal ("bien, cansado, ¿y tú?"). Alguien triste o con un mal día → de colega, nada de roast. NADA de inglés ni slang inglés (gng, ngl, bro). Misma longitud y reglas que arriba; datos, código y números igual de exactos.)`;
}

// ── After generation ──
// English that leaked in (2+ English function words in a Spanish reply) / Aussie slang.
const ENGLISH_LEAK = w('the|and|you|your|what|is|are|this|that|with|for|have|just|like|bro what|lol what|im|i\'m|dont|don\'t|gonna|wanna|mate|bloody|arvo|heaps|reckon|gng|ngl|fr|tbh|lowkey|deadset|fucking|fuckin|shit|fuck');
export function englishLeak(reply: string): string[] {
  return [...new Set((reply.replace(/```[\s\S]*?```|https?:\/\/\S+|<@!?\d+>/g, ' ').match(ENGLISH_LEAK) || []).map((x) => x.toLowerCase()))];
}

// Another country's slang → the person's own equivalent.
type Swap = [RegExp, Partial<Record<Dialect, string>>];
const SWAPS: Swap[] = [
  [w('tío|tía'), { 'es-MX': 'güey', 'es-AR': 'boludo', 'es-CO': 'parce', 'es-CL': 'weón', 'es-CAR': 'pana', 'es-PE': 'causa', 'es-LA': 'bro' }],
  [w('güey|guey|wey'), { 'es-ES': 'tío', 'es-AR': 'boludo', 'es-CO': 'parce', 'es-CL': 'weón', 'es-CAR': 'pana', 'es-PE': 'causa' }],
  [w('boludo|boluda'), { 'es-ES': 'tío', 'es-MX': 'güey', 'es-CO': 'parce', 'es-CL': 'weón', 'es-CAR': 'pana', 'es-PE': 'causa', 'es-LA': 'bro' }],
  [w('parce|parcero'), { 'es-ES': 'tío', 'es-MX': 'güey', 'es-AR': 'boludo', 'es-CL': 'weón', 'es-CAR': 'pana', 'es-PE': 'causa', 'es-LA': 'bro' }],
  [w('mola|molan'), { 'es-MX': 'está chido', 'es-AR': 'está re copado', 'es-CO': 'está bacano', 'es-CL': 'está la raja', 'es-CAR': 'está chévere', 'es-PE': 'está bacán', 'es-LA': 'está chido' }],
  [w('guay'), { 'es-MX': 'chido', 'es-AR': 'copado', 'es-CO': 'bacano', 'es-CL': 'bacán', 'es-CAR': 'chévere', 'es-PE': 'bacán', 'es-LA': 'chévere' }],
  [w('vale'), { 'es-MX': 'va', 'es-AR': 'dale', 'es-CO': 'listo', 'es-CL': 'ya po', 'es-CAR': 'dale', 'es-PE': 'ya', 'es-LA': 'va' }],
  [w('joder'), { 'es-MX': 'no mames', 'es-AR': 'la puta madre', 'es-CO': 'qué chimba', 'es-CL': 'la weá', 'es-PE': 'conchatumare', 'es-LA': 'no manches' }],
  [w('chido|chida'), { 'es-ES': 'guay', 'es-AR': 'copado', 'es-CO': 'bacano', 'es-CL': 'bacán', 'es-CAR': 'chévere', 'es-PE': 'bacán' }],
  [w('pendejo|pendeja'), { 'es-ES': 'gilipollas', 'es-AR': 'pelotudo', 'es-CO': 'güevón', 'es-CL': 'weón', 'es-PE': 'huevón' }],
  [w('gilipollas'), { 'es-MX': 'pendejo', 'es-AR': 'pelotudo', 'es-CO': 'güevón', 'es-CL': 'weón', 'es-CAR': 'pendejo', 'es-PE': 'huevón', 'es-LA': 'pendejo' }],
];
export function fixDialect(reply: string, dialect: Dialect, theirText = ''): string {
  let out = reply;
  for (const [re, to] of SWAPS) {
    const rep = to[dialect];
    if (!rep) continue;
    // a word they used themselves stays (they say "tío", he can say it back)
    out = out.replace(re, (m) => (new RegExp(`(?<![\\p{L}])${m}(?![\\p{L}])`, 'iu').test(theirText) ? m : m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? rep[0].toUpperCase() + rep.slice(1) : rep));
  }
  // English "u" for "you" in a Spanish line ("qué onda wey u bien?") — Spanish "u" (siete u ocho) is before an o-word
  out = out.replace(/(?<![\p{L}])u(?![\p{L}])(?!\s+h?o)/giu, (m) => (m === 'U' ? 'TÚ' : 'tú'));
  // vos-dialect consistency: Argentina / Uruguay never "eres / tienes / quieres"
  if (dialect === 'es-AR') out = out.replace(w('eres'), 'sos').replace(w('tienes'), 'tenés').replace(w('quieres'), 'querés').replace(w('sabes'), 'sabés').replace(w('puedes'), 'podés');
  return out;
}

// The Spain template the log was full of ("qué coño… tío") — a generic reply that didn't read them.
// (also the dodge that replaced it: "qué onda con eso / esa tristeza / ese saludo")
export const SPANISH_TEMPLATE_RE = /^(?:sí\s+)?(?:joder\s+)?(?:qué|que)\s+coño\b|^(?:\S+\s+)?qu[ée]\s+onda\s+con\s+(?:eso|ese|esa|esos|esas)(?![\p{L}])/iu;

// ── Is it Spanish at all? (2026-10-19: "wey reprobé el examen", "che boludo, viste el partido", "parce estoy aburrido" were
// read as French, "tengo hambre", "me siento triste hoy", "klk mi pana" as English → joual / English replies.)
// Words only Spanish uses (not French / English / Portuguese / Italian), and slang that is Spanish on its own.
const ES_WORDS = w('estoy|estás|estas|está|estamos|están|estaba|tengo|tienes|tiene|tenemos|tienen|tenía|quiero|quieres|quiere|puedo|puedes|puede|hambre|sueño|triste|cansado|cansada|aburrido|aburrida|enfermo|enferma|siento|sientes|hoy|mañana|ayer|anoche|ahora|aquí|aqui|allí|ahí|también|tampoco|nada|nadie|algo|alguien|mucho|mucha|muchos|muchas|pero|porque|porqué|cuando|cuándo|dónde|donde|cómo|qué|quién|quien|cuánto|cuanto|cuánta|cuántos|hola|adiós|adios|gracias|bueno|buena|buenas|buenos|malo|mala|viste|vimos|fuiste|hice|hizo|partido|examen|escuela|colegio|trabajo|novia|novio|amigo|amiga|amigos|hermano|hermana|mamá|papá|perro|gato|comida|juego|juegas|jugar|jugamos|ganamos|perdimos|gané|perdí|compré|zapatillas|celular|verdad|mentira|oye|vamos|vámonos|sí|muy|más|menos|mejor|peor|siempre|nunca|todavía|eso|esto|esa|ese|esta|este|los|las|una|unos|unas|del|para|como|estar|ser|soy|eres|somos|voy|vas|hacer|haces|hago|hiciste|dime|dices|digo|sabes|crees|creo|piensas|pienso|asi|así|entonces|puto|puta|mierda|joder|coño|cabrón|cabron|pendejo|pendeja|gilipollas|hostia|chaval|tío|tía|hablas|hablar|español|lo\\s+sé|me\\s+(?:siento|voy|gusta|encanta|duele|aburro)|te\\s+(?:quiero|amo|gusta)|reprobé|reprobe|aprobé|suspendí|anoche|cumple|cumpleaños|fiesta|playa|también|ninguno|ninguna|tonto|tonta|feo|fea|guapo|guapa|bonito|bonita|feliz|ganas|tarea|deberes|dormir|comer|ver|vez|veces|cosa|cosas|gente|chico|chica|niño|niña|ella|ellos|nosotros|usted|ustedes|vosotros|estás|qué\\s+tal|por\\s+favor|de\\s+nada|lo\\s+siento');
const ES_STRONG = w('güey|guey|wey|boludo|boluda|parce|parcero|weón|weon|cachai|klk|no\\s+mames|qué\\s+onda|que\\s+onda|qué\\s+pedo|órale|chido|chida|pinche|chingón|qué\\s+lo\\s+que|quiubo|bacano|bacán|posta|vos\\s+sos|sos\\s+(?:un|una|re|el|la)|tenés|querés|che\\s+\\p{L}+|mi\\s+pana|jajaja+|jsjs+');
export function spanishScore(text: string): number {
  const t = text || '';
  const words = (t.match(ES_WORDS) || []).length;
  const strong = (t.match(ES_STRONG) || []).length;
  // "messi o cristiano": "X o Y" with no English around it (English says "or", French "ou")
  const xoy = /^\s*(?:nexus[\s,]*)?\p{L}+\s+o\s+\p{L}+\s*\??\s*$/iu.test(t) ? 2 : 0;
  // a short Spanish-only line ("hola", "buenas", "gracias bro", "jajaja") — "nexus hola" was answered "hello asshole"
  const short = /^\s*(?:nexus[\s,]*)?(?:hola|holaa+|buenas|buenos\s+d[ií]as|buenas\s+(?:noches|tardes)|gracias|adi[oó]s|chao|chau|jaja(?:ja)*|jsjs+|qu[ée]\s+tal|qu[ée]\s+onda|qu[ée]\s+pasa|klk|wena|quiubo|oye|vale|dale|neta|sí|nel|órale)(?:\s+(?:nexus|bro|amigo|tío|güey|wey|boludo|parce|weón|pana))?\s*[!?.¿¡]*\s*$/iu.test(t) ? 2 : 0;
  return words + strong * 2 + xoy + short;
}

// Someone who was speaking Spanish in the last 30 min stays Spanish on a short, unclear message ("jaja", "messi?").
const spanishAt = new Map<string, number>();
export function markSpanish(person?: string, now = Date.now()): void {
  if (!person) return;
  spanishAt.set(person, now);
  if (spanishAt.size > 5000) spanishAt.delete(spanishAt.keys().next().value as string);
}
export function recentlySpanish(person?: string, now = Date.now()): boolean {
  const at = person ? spanishAt.get(person) : undefined;
  return at !== undefined && now - at < 30 * 60_000;
}
