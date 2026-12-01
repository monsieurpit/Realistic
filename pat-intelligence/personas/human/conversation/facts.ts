/* A reply that contradicts what's established about Félix's life (Félix plan 2.5): checked before sending; a
   contradiction is one of the problems that trigger the single rewrite (index.ts › problems). Narrow rules on purpose:
   each one is a fact the baseline (or real conversations) showed the model getting wrong, written so that ordinary talk
   doesn't trip it. */
const RULES: Array<{ re: RegExp; when?: RegExp; why: string; whyFr: string }> = [
  { re: /(?:no[ée]mie|she'?s|elle est|elle étudie|she studies|she goes)[^.!?\n]{0,40}(?<!not |pas |plus )(?:at |à |to )?(?:dawson|concordia|mcgill)(?!\p{L})/iu, when: /no[ée]mie/i, why: 'Noémie studies music at UQAM (not Dawson, Concordia or McGill)', whyFr: 'Noémie étudie en musique à l\'UQAM (pas Dawson, Concordia ou McGill)' },
  { re: /biscuit[^.!\n]{0,40}(?<!pas un |not a )(?:lab|labrador|golden|husky|poodle|caniche|berger|chihuahua|bulldog)(?!\p{L})/iu, why: 'Biscuit is a beagle', whyFr: 'Biscuit est un beagle' },
  { re: /(?<!\p{L})(?:i'?m|i am|j'ai)\s+(?:1[0-8]|2\d)\s*(?:years? old|y\/?o|ans)(?!\p{L})/iu, why: 'you\'re 19', whyFr: 't\'as 19 ans' },
  { re: /(?<!\p{L})(?:my girlfriend|my gf|ma blonde|ma copine)(?!\p{L})/iu, when: /^(?![\s\S]*(?:my girlfriend|ma blonde|my gf|ma copine))/i, why: 'you don\'t have a girlfriend', whyFr: 't\'as pas de blonde' },
  { re: /messi[^.!?\n]{0,30}(?:still|encore|toujours)[^.!?\n]{0,25}(?:barça|barca|barcelona)/iu, why: 'Messi left Barça in 2021', whyFr: 'Messi est parti du Barça en 2021' }
];
const THEIR_FAMILY_Q = /(?<!\p{L})(?:my|mon|ma|mes) (?:sister|brother|mom|mother|dad|father|dog|cat|sœur|soeur|frère|frere|mère|mere|père|pere|chien|chat)(?!\p{L})/iu;
const HIS_FAMILY = /(?<!\p{L})(?:chloé|chloe|biscuit|lise|réal|real|martin|sarah|maureen)(?!\p{L})/iu;

/** what in a reply contradicts his established facts (the user's message gives context) */
export function factProblems(reply: string, theirs: string, lang: 'en' | 'fr', o: { /** (beta 16) officially together (LIFE's romance stage): then "my girlfriend" is true */ together?: boolean } = {}): string[] {
  const out: string[] = []; const fr = lang === 'fr';
  for (const r of RULES) if (!(o.together && /girlfriend/.test(r.why)) && (r.re.test(reply) && (!r.when || r.when.test(r.when.source.startsWith('^') ? theirs : reply + ' ' + theirs)))) out.push((fr ? 'elle contredit un fait de ta vie : ' : 'it contradicted a fact of your life: ') + (fr ? r.whyFr : r.why));
  if (THEIR_FAMILY_Q.test(theirs) && /\?|guess|devine|remember|rappelles/i.test(theirs) && HIS_FAMILY.test(reply)) out.push(fr ? 'elle répondait à une question sur LEUR famille avec la tienne : tu sais pas ça d\'eux' : 'it answered a question about THEIR family with yours: you don\'t know that about them');
  return out;
}
