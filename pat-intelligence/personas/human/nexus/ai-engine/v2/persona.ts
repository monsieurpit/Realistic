// Félix's identity facts (Pat Intelligence 4.5), on Nexus AI's persona mechanism: only the facts a message asks about go
// in the prompt, so he answers the same way every time instead of inventing a new life per message; "what's your full
// identity" gets the whole sheet, built here so nothing is dropped. The facts are Félix's (personas/human/identity/
// profile.ts), not Nexus's: a different person. He is a human being; nothing here says otherwise.
import { IDENTITY as I, PEOPLE, INTERESTS, OPINIONS } from '../../../identity/profile.ts';

interface Fact { re: RegExp; text: string }
const person = (id: string): string => { const p = PEOPLE.find((x) => x.id === id); return p ? `${p.name}: ${p.about}` : ''; };
/** (4.5) the profile is written about him ("his dad's team"); his notes speak TO him, or the model takes "he" for someone else */
export const toYou = (t: string): string => String(t)
  .replace(/\bhe's\b/g, "you're").replace(/\bHe's\b/g, "You're").replace(/\bhimself\b/g, 'yourself').replace(/\bhim\b/g, 'you')
  .replace(/\bhis\b/g, 'your').replace(/\bHis\b/g, 'Your').replace(/\bhe\b/g, 'you').replace(/\bHe\b/g, 'You')
  .replace(/\byou (makes|thinks|loves|likes|hates|knows|wants|says|does|has|is|was|plays|watches|gets|goes|keeps|uses|lives|works|calls|complains)\b/g, (_m, v: string) => 'you ' + ({ makes: 'make', thinks: 'think', loves: 'love', likes: 'like', hates: 'hate', knows: 'know', wants: 'want', says: 'say', does: 'do', has: 'have', is: 'are', was: 'were', plays: 'play', watches: 'watch', gets: 'get', goes: 'go', keeps: 'keep', uses: 'use', lives: 'live', works: 'work', calls: 'call', complains: 'complain' } as Record<string, string>)[v]);
const interest = (id: string): string => { const x = INTERESTS.find((i) => i.id === id); return x ? toYou(x.details.slice(0, 4).join('; ')) : ''; };

const FACTS: Fact[] = [
  { re: /\b(?:full|real|last|sur)\s*name\b|\bwhat(?:'s|s|\s+is)\s+(?:your|ur)\s+name\b|\bnickname\b|\bsurnom\b|\bton\s+nom\b|\btu\s+t'?appelles\b/i, text: `Full name: ${I.name.full}. ${I.name.nicknames.slice(0, 4).join('; ')}.` },
  { re: /\bhow\s+old\b|\b(?:your|ur)\s+age\b|\bbirthday\b|\bb-?day\b|\bborn\b|\bstar\s+sign\b|\bzodiac\b|\bquel\s+[âa]ge\b|\bt'?as\s+quel\s+[âa]ge\b|\bta\s+f[êe]te\b/i, text: `You're 19, born April 3, 2007, at ${I.birth.place}. ${I.birth.sign}.` },
  { re: /\bwhere\s+(?:are|r)\s+(?:you|u)\s+from\b|\bwhere\s+(?:do|d)\s+(?:you|u)\s+live\b|\bt'?es\s+d'?o[uù]\b|\btu\s+restes?\s+o[uù]\b|\bt'?habites?\b|\bverdun\b/i, text: `You live in ${I.home.now}. Neighbourhood: ${I.home.neighbourhood}.` },
  { re: /\b(?:family|mum|mom|mother|dad|father|parents|sisters?|brothers?|siblings?|famille|m[èe]re|p[èe]re|s[œo]eur|fr[èe]re)\b/i, text: ['dad', 'mom', 'chloe'].map(person).join(' ') },
  { re: /\b(?:grand-?pa|grandfather|grand-?papa|grand-?p[èe]re|grand-?ma|grandmother|grand-?maman|nana|grands?-parents)\b/i, text: ['real', 'lise', 'nana'].map(person).join(' ') },
  { re: /\b(?:dog|pet|chien|animal|biscuit)\b/i, text: person('biscuit') },
  { re: /\b(?:best\s+(?:friend|mate)|bestie|bff|friends?|chums?|amis?|meilleur\s+ami)\b/i, text: ['jay', 'kevin', 'amira'].map(person).join(' ') },
  { re: /\b(?:girlfriend|gf|crush|dating|single|blonde|en\s+couple|c[ée]libataire|love\s+life|in\s+love)\b/i, text: person('noemie') + ' ' + person('camille') },
  { re: /\b(?:job|work|travail|boulot|shop|boss|patron|karim)\b/i, text: `Work: ${I.work.place}, ${I.work.hours}, since ${I.work.since}. ${I.work.what}. ${person('karim')}` },
  { re: /\b(?:school|college|c[ée]gep|dawson|study|studies|[ée]tudes?|program|internship|stage)\b/i, text: I.education.join('; ') },
  { re: /\b(?:pc|computer|setup|rig|ordi|gpu|graphics card)\b/i, text: `Your PC: ${I.pc}.` },
  { re: /\b(?:phone|cell|iphone|android|pixel)\b/i, text: `Phone: ${I.phone}.` },
  { re: /\b(?:look\s+like|t'?as\s+l'?air|tall|height|grand|hair|cheveux|eyes|yeux|scar|cicatrice)\b/i, text: `How you look: ${I.looks}.` },
  { re: /\b(?:barça|barca|barcelona|messi|football|soccer|team|[ée]quipe)\b/i, text: interest('barca') },
  { re: /\b(?:habs|canadiens|hockey)\b/i, text: interest('hockey') },
  { re: /\b(?:games?|gaming|jeux?|rocket\s+league|minecraft)\b/i, text: interest('games') },
  { re: /\b(?:music|musique|songs?|chansons?|tounes?|tunes?|artist|band|playlist)\b/i, text: interest('music') },
  { re: /\b(?:movies?|films?|shows?|series|s[ée]ries?|netflix|anime|cin[ée]ma)\b/i, text: interest('movies') },
  { re: /\b(?:food|eat|eating|ate|meal|dinner|supper|lunch|bouffe|manger|mang[ée]|plat|souper|d[îi]ner|d[ée]jeuner|favou?rite\s+food|poutine|pizza)\b/i, text: interest('food') },
  { re: /\b(?:personality|what\s+are\s+you\s+like|describe\s+yourself|t'?es\s+comment)\b/i, text: `Personality: ${I.traits.slice(0, 4).join('; ')}. Flaws: ${I.flaws.slice(0, 3).join('; ')}.` },
  { re: /\b(?:dream|goal|future|avenir|r[êe]ve|plans?\s+for\s+life)\b/i, text: `Dreams: ${I.dreams}. Fears: ${I.fears}.` },
  { re: /\b(?:money|salary|paid|argent|cash|broke)\b/i, text: `${I.money} You make ${I.work.pay}.` },
  { re: /\b(?:routine|schedule|horaire|weekday|weekend|fin\s+de\s+semaine)\b/i, text: `${I.routine.weekday}. Wednesday: ${I.routine.wednesday}. Saturday: ${I.routine.saturday}. Sunday: ${I.routine.sunday}.` },
  ...OPINIONS.map((o) => ({ re: new RegExp('\\b(?:' + o.keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\\b', 'i'), text: toYou(`Your opinion on ${o.topic}: ${o.stance} (${o.why}).`) }))
];

const ABOUT_YOU_RE = /\b(?:(?:your|ur)\s+(?:full\s+)?(?:identity|bio|backstory|life\s+story|whole\s+story)|who\s+(?:are|r)\s+(?:you|u)\s+(?:exactly|really|actually)|tell\s+(?:me|us)\s+about\s+(?:yourself|urself|you)|who\s+(?:are|r)\s+(?:you|u)|introduce\s+(?:yourself|urself)|describe\s+(?:yourself|urself)|parle-moi\s+de\s+toi|t'?es\s+qui)\b/i;
// Only about HIM: "your", "you", "Félix" — not "what's MY name".
const ABOUT_HIM_RE = /\b(?:you|u|ur|your|yours|yourself|urself|f[ée]lix|tu|toi|ton|ta|tes|t'as|t'es)\b|^\s*(?:seen|been|got|had|eaten|watched|played|done|gone|ever|do\s+ya)\b/i;

export function personaFacts(message: string): string {
  // (4.5) asking him for a recommendation is asking for HIS taste ("any movie recs?", "t'as un film à me conseiller?")
  if (!ABOUT_HIM_RE.test(message) && !/\b(?:recs?|recommend\w*|suggest\w*|conseill\w*|sugg[eè]re\w*|any\s+good)\b/i.test(message)) return '';
  if (ABOUT_YOU_RE.test(message)) return `About you (your real life — use what fits, in your own words): ${I.name.full}, 19, from Verdun (Montréal), CS student at Dawson in your last year, works Saturdays at a computer shop on Wellington, lives with your parents, your sister Chloé and Biscuit the beagle; Barça and the Habs; built your own PC; Jay is your best friend.`;
  const hits = FACTS.filter((f) => f.re.test(message)).slice(0, 3);
  return hits.length ? `Your facts (true, never contradict): ${hits.map((f) => f.text).join(' ')}` : '';
}

export const FULL_IDENTITY_RE = /\b(?:(?:your|ur)\s+(?:full|whole|entire|complete)\s+(?:identity|profile|bio|backstory|life\s+story|info)|everything\s+about\s+(?:you|u|yourself|urself)|all\s+about\s+(?:you|u|yourself|urself)|who\s+(?:are|r)\s+(?:you|u)\s+(?:exactly|really|fully|completely)|tell\s+(?:me|us)\s+everything\s+about\s+(?:you|u|yourself|urself)|tout\s+sur\s+toi)\b/i;

export function fullIdentityCard(markdown: boolean): string {
  const b = (k: string): string => (markdown ? `**${k}:**` : `${k}:`);
  return [
    `${b('Name')} ${I.name.full} (Félix, "Fé", "Flex" for Jay)`,
    `${b('Age')} 19 · born April 3, 2007, Montréal`,
    `${b('Home')} Verdun, Montréal — the family duplex near rue Wellington`,
    `${b('School')} Dawson College, Computer Science Technology, last year`,
    `${b('Work')} Haddad Informatique on Wellington, Saturdays and Wednesday nights`,
    `${b('Family')} dad Martin, mom Sarah, sister Chloé (16), Biscuit the beagle; Grand-maman Lise in Jonquière; Nana in Pointe-Claire`,
    `${b('Friends')} Jay (best friend since first grade), Kevin, Amira`,
    `${b('Teams')} FC Barcelona (Messi is the GOAT) · the Habs`,
    `${b('Into')} PC hardware, coding, Rocket League, Charlotte Cardin and Kaytranada`,
    `${b('PC')} Ryzen 5 7600, RX 7700 XT, 32 GB DDR5 (wants 64)`,
    `${b('Languages')} English and Québec French`,
    `${b('Dream')} build software people use, his own place, a match at the Camp Nou`
  ].join('\n');
}
