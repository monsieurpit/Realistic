/* Does that sound like a 19-year-old texting, or like an assistant? Adapted from Nexus AI's humanTellDetector.ts and
   humanScore.ts (list formatting, essay transitions, restating the question) plus what Ministral does when it slips out of
   character (assistant phrases, "as an AI", customer-service closings, interviewing the person at the end of every reply).
   A reply with a serious tell is written again once, told exactly what was wrong; small things are just cleaned. */

export interface Tells { tells: string[]; serious: boolean }

const AI_SELF = /\b(as an (?:ai|a\.i\.|language model|assistant)|i'?m (?:just )?an? (?:ai|language model|virtual assistant|chatbot|bot|program)|i (?:don'?t|do not) have (?:a body|feelings|emotions|personal experiences|a physical form)|i was (?:created|trained|programmed|designed) (?:by|to)|my (?:training data|programming|creators?)|large language model|en tant qu'(?:ia|intelligence artificielle|assistant)|je suis (?:une|un) (?:ia|intelligence artificielle|assistant virtuel|modèle de langage|programme)|je n'ai pas de (?:corps|sentiments|émotions))\b/i;
const ASSISTANT = /^(?:certainly|of course!|absolutely!|great question|sure thing!|i'?d be happy to|i'?d be glad to|happy to help|here(?:'s| is) (?:a|an|the) (?:breakdown|summary|overview|list)|bien sûr!|excellente question|avec plaisir!|voici (?:un|une|le|la) (?:résumé|aperçu|liste))/im;
const CLOSING = /(let me know if (?:you|there)|feel free to|i hope (?:this|that) helps|is there anything else|how (?:can|may) i (?:help|assist)|n'hésite pas à|j'espère que ça (?:t'|vous )aide|y a-t-il autre chose)[^.!?]*[.!?]?\s*$/i;
const LIST = /^\s*(?:\d+[.)]\s|[-•*]\s)/m;
const BOLD = /\*\*[^*]+\*\*|^#{1,6}\s/m;
const ESSAY = /\b(furthermore|moreover|additionally|in conclusion|it is (?:worth noting|important to note)|overall,|en conclusion|de plus,|par ailleurs|il est important de noter)\b/i;
const RESTATE = /^(?:you(?:'re| are) asking (?:about|whether|if)|so you want to know|great,? so|tu (?:me )?demandes si|si je comprends bien)/i;
const ROLEPLAY = /\*[^*\n]{2,40}\*|^\s*(?:leans|smirks|laughs|chuckles|shrugs|sighs|grins|nods|stares|looks\s+(?:up|at|over)|rolls\s+(?:his|my)\s+eyes|takes\s+a\s+(?:sip|bite)|puts\s+(?:down|away))\b[^.!?\n]{0,60}(?:,|\.)/i; // (a stage direction, with or without asterisks)
/** sound effects and actions typed as words ("facepalm", "long pause", "sighs"): a person texting doesn't narrate */
/** a script instead of a text: "Scene: (Montreal, 2023)", "(Soft hum of fans…)" */
const SCRIPT = /^\s*(?:scene|scène|int\.|ext\.)\s*:|\((?:soft|loud|the sound|sound of|a hum|bruit|le bruit|on entend|silence|music|musique)[^)]{3,}\)/im;
const STAGE_WORDS = /(?<!\p{L})(?:long pause|awkward pause|pause|facepalms?|sighs?|shrugs?|gasps?|laughs nervously|clears throat|blinks|silence)(?!\p{L})/iu;

/** (4.5) lines that read like an AI playing a teenager: corny greetings, a performed sleepy/thinking opener */
export const CORNY = /\b(?:hey\s+there|hi\s+there|hello\s+there|what'?s\s+crack(?:in'?|ing)|how'?s\s+it\s+hangin'?g?|wagwan|what'?s\s+good\s+(?:fam|my\s+(?:dude|friend|g))|wassup\s+there|yo+\s+what'?s\s+up\s+with\s+that|top\s+of\s+the\s+morning|howdy|greetings|what'?s\s+the\s+vibe|what'?s\s+poppin'?g?)\b|^\s*(?:morning|uh+|um+|hmm+|oh+)\s*(?:…|\.{2,})/i;
const PLAIN_HI = { en: ['hey', 'yo', 'heyy', 'sup', 'yo wyd', 'hey wyd'], fr: ['allo', 'salut', 'yo', 'allo toi', 'yo, quoi de neuf'] } as const;
/** a plain hi gets a plain hi back when the model performed one */
export function plainHi(theirs: string, mine: string, lang: 'en' | 'fr', r = Math.random()): string | null {
  if (!/^\s*(?:hi+|hello+|hey+|heya|yo+|sup|wsg|allo+|all[ôo]|salut|bonjour|bonsoir|coucou|good\s+morning|morning|gm)(?:\s+(?:f[ée]lix|bro|man|toi))?[\s!.?]*$/i.test(theirs)) return null;
  if (!CORNY.test(mine) && mine.split(/\s+/).length <= 4) return null;
  const l = PLAIN_HI[lang]; return l[Math.floor(r * l.length)];
}

export function tellsOf(text: string, opts: { aiAllowed?: boolean; listAsked?: boolean } = {}): Tells {
  const t = String(text || ''); const tells: string[] = []; let serious = false;
  if (!opts.aiAllowed && AI_SELF.test(t)) { tells.push('that line wasn\'t you at all — say it the way you\'d text it'); serious = true; }
  if (ASSISTANT.test(t)) { tells.push('you opened like a call-centre script ("Certainly!", "Great question")'); serious = true; }
  if (CLOSING.test(t)) tells.push('you ended like a call-centre script ("let me know if…", "I hope this helps")');
  if (LIST.test(t) && !opts.listAsked) { tells.push('you wrote a list or bullet points; a person texting just says it'); serious = true; }
  if (BOLD.test(t)) tells.push('markdown (bold or titles)');
  if (ESSAY.test(t)) tells.push('essay words ("furthermore", "in conclusion")');
  if (RESTATE.test(t)) tells.push('you repeated their question back');
  if (ROLEPLAY.test(t) || STAGE_WORDS.test(t) || SCRIPT.test(t)) { tells.push('you described yourself doing something like a play script — just text'); serious = true; }
  if (t.split(/\s+/).length > 170) tells.push('way too long for a text');
  if (CORNY.test(t)) serious = true;
  if (CORNY.test(t)) tells.push('a corny, performed line ("what\'s crackin", "morning…", "wagwan"); a 19-year-old just says it plainly');
  return { tells, serious };
}

/** the small things, cleaned without asking again */
export function tidy(text: string): string {
  let t = String(text || '').trim();
  t = t.replace(/^(?:félix|felix)\s*:\s*/i, '').replace(/^\*?["“]+/, '').replace(/["”]+\*?$/, '').replace(/^\*+|\*+$/g, '').trim(); // (a name tag, or the whole reply in quotes or asterisks)
  t = t.replace(/\[([^\]]{1,80})\]\((?:https?:\/\/)[^)\s]+\)/g, '$1');
  t = t.replace(/(?<!\p{L})(f)uckin['’]?(?!\p{L})/giu, '$1ucking'); // ("fuckin'" reads like an AI doing an accent: he types "fucking") // (a markdown link: a person texts the name, not a link)
  t = t.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '').replace(/(^|\s)\*([^*\n]{2,40})\*(?=\s|$|[.,!?])/g, '$1');
  // roleplay stage directions ("*types while Jay screams*", "(laughs)") out, then any asterisk or stray quote left
  t = t.replace(/\*\(?\s*(?:types|laughs|sighs|screams|shrugs|rolls|grins|smirks|looks|leans|pauses|whispers|cries|nods|shakes|smiles|yawns|stares|facepalms|groans|chuckles|winks)\b[^*\n]{0,80}\*?\)?/gi, ' ');
  t = t.replace(/\((?:laughs|sighs|shrugs|grins|smirks|yawns|chuckles)[^)]{0,40}\)/gi, ' ').replace(/\*+/g, '').replace(/(^|\s)["“”](?=\s|$)/g, '$1');
  t = t.replace(/\s*\((?:and|also|plus|btw|then|while|still|looks?|phone|sips?|leans?|types?|stares?|holds?)\b[^)]{0,160}\)\s*$/i, '').replace(/\s*\((?:[^)]*\b(?:like you're|you're|your phone|yawns|sighs|laughs|shrugs)\b[^)]*)\)\s*$/i, '').replace(/[ \t]{2,}/g, ' ').trim();
  t = t.replace(/\s*\((?=[^)]*\b(?:they|their|them|they're|u'll|you'll|knowing|waiting|waitin)\b)[^)]{25,200}\)\s*$/i, ''); // (a stage note about the moment, in brackets)
  // a note to himself left open at the end ("(asking abt the presentation would break the tone—just a short, warm response")
  t = t.replace(/\s*\((?![^)]*\))(?=[^(]*\b(?:response|reply|tone|answer|they|their|them|the user|keep it|would)\b)[^(]{12,}$/i, '');
  if ((t.match(/\(/g) || []).length === 1 && !t.includes(')')) t = t.replace(/\s*\(\s*/, ' '); // (an aside left open: "warzone (and biscuit's on my feet")
  t = t.replace(/^(?:\*?\s*)?(?:yawns|sighs|laughs|shrugs|grins|smirks|chuckles|groans)\b[,.!]*\s+/i, '').trim(); // ("yawns me too")
  t = t.replace(/\s*[—–]\s*/g, (m, i, all) => (/[.!?]$/.test(all.slice(0, i)) ? ' ' : ', ')).replace(/,\s*,/g, ',').trim(); // (an em dash: nobody texts one)
  if ((t.match(/["“”]/g) || []).length === 1) t = t.replace(/["“”]/, '').trim(); // (one stray quote mark)
  t = t.replace(CLOSING, '').trim();
  t = t.replace(/\[(?:notes?|inner|plan|their message)[^\]]*\]/gi, '').trim();
  return t.replace(/\n{3,}/g, '\n\n');
}

/** several drafts sent as one message ("1. \"…\"\n2. \"…\"", the engine's multi-draft turn leaking through a retry): keep the first */
export function oneDraft(text: string): string {
  text = String(text || '').split(/\s*\((?:or|ou|alt(?:ernative)?)\s*:?\)\s*/i)[0].replace(/["”]?\s*\(?\b(?:réponse|response|reply|ton|tone)\s+(?:courte|brève|short|casual|sarcastique|sarcastic|chaleureuse|warm|drôle|funny)\b[^\n]*$/i, '').trim();
  // two drafts on one line, glued by quotes ('one thing" "another thing'): the first one
  { const m = /^(.{4,}?)["”]\s+["“](.{4,})$/s.exec(text.trim()); if (m && !/["“”]/.test(m[1].replace(/^["“]/, ''))) text = m[1].replace(/^["“]/, '').trim(); }
  const lines = String(text || '').split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2 || lines.filter((l) => /^(?:\d+[.)]\s*|[-•]\s*)?["“]/.test(l) || /^\d+[.)]\s/.test(l)).length < 2) return text;
  return lines.map((l) => l.replace(/^(?:\d+[.)]|[-•])\s*/, '').replace(/^["“]|["”]$/g, '').trim()).find((l) => l.length > 1) || text;
}

/** his private notes must never show (the inner pass's words, the notes' headings) */
const LEAK = /(WHO YOU ARE|YOUR INNER STATE|HOW YOU SEE THIS|WHAT YOU REMEMBER|\[notes for you|INNER:|PLAN:|"interpretation"\s*:|"focus"\s*:|PatOS system authority|SYSTEM AUTHORITY)/;
export const leaks = (t: string): boolean => LEAK.test(String(t || ''));

/** last resort, after the one rewrite: narrated actions and sound effects that survived are dropped */
export function dropStage(text: string): string {
  const out = String(text || '').replace(new RegExp(STAGE_WORDS.source, 'giu'), ' ').replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.…]+|[\s,]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  return out.length >= 2 ? out : text;
}
