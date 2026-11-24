/* Does every word Félix wrote exist? (Pat Intelligence 4.5). The 8B model sometimes makes words up, mostly in French
   ("tu kizes?", "un roulot' d'hiver", "j'goûte pas"). A word passes if it's in the full French dictionary (Grammalecte's,
   every form: data/words-fr.txt), the English one (data/words-en.txt) — people in Montréal mix both —, the Québec words
   (his lexicon, language/quebec, and Wiktionary's "français du Québec": quebec/wiktionary-qc.txt), texting words, sacres,
   names from his life, or a capitalized name. Contractions are split (j'suis → suis, c'est-tu → est, tu), stretched words
   shortened (ohhh → oh). index.ts asks for one rewrite when a reply has a word that exists nowhere.

   The word lists are searched in place (a sorted list, binary search): a few MB of memory. They're built once by
   scripts/build-dictionaries.ts in its own process (started here the first time if they're missing; checks are skipped
   until they exist). */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { lexicon } from './quebec/index.ts';
import { PEOPLE } from '../identity/profile.ts';
import { log } from '../../../config.ts';

const ROOT = path.join(import.meta.dirname, '..', '..', '..');
const DATA = path.join(ROOT, 'data');

class WordList {
  private text: string; private starts: Uint32Array;
  constructor(file: string) {
    this.text = fs.readFileSync(file, 'utf8');
    const s: number[] = [0]; for (let i = 0; i < this.text.length - 1; i++) if (this.text.charCodeAt(i) === 10) s.push(i + 1);
    this.starts = Uint32Array.from(s);
  }
  private at(i: number): string { const a = this.starts[i]; const b = i + 1 < this.starts.length ? this.starts[i + 1] - 1 : this.text.length - 1; return this.text.slice(a, b); }
  has(w: string): boolean { let lo = 0, hi = this.starts.length - 1; while (lo <= hi) { const mid = (lo + hi) >> 1; const x = this.at(mid); if (x === w) return true; if (x < w) lo = mid + 1; else hi = mid - 1; } return false; }
}

let fr: WordList | null = null, en: WordList | null = null, building = false, triedAt = 0, extra: Set<string> | null = null;
function lists(): boolean {
  if (fr && en) return true;
  const f = path.join(DATA, 'words-fr.txt'), e = path.join(DATA, 'words-en.txt');
  if (fs.existsSync(f) && fs.existsSync(e)) { fr = new WordList(f); en = new WordList(e); return true; }
  if (!building && Date.now() - triedAt > 3600e3) { // (built once, in its own process: its ~800 MB peak never touches the service; a failure is retried an hour later)
    building = true; triedAt = Date.now(); log('spell: building the French and English word lists (once)');
    const c = spawn(process.execPath, [path.join(ROOT, 'scripts', 'build-dictionaries.ts')], { stdio: 'ignore' });
    c.on('exit', () => { building = false; });
  }
  return false;
}

const TEXTING = 'rly srsly smth sth wtv wtvr whatev ppl abt nvm ofc wym idek bc bcuz cos ttyl gotchu gotcha ight aight finna ion iono ong deadass bruv mhm mmm ohh ahh ooh aww welp yessir nahh tmrw tmr tmrw tonite thru lil luv sry srry wassup whatcha shoulda coulda woulda outta kinda lotta ' +
  'lol lmao lmfao lmaoo ngl fr frfr tbh idk idc rn tn u ur ya yall bro bruh brah gonna wanna gotta kinda sorta tryna lowkey highkey sus cap rizz mid bet vibe vibes gg ez ok okay yeah yea yep yup nah nope sup wsg wyd hbu wbu hmu omg smh imo btw ikr tho cuz gimme lemme dunno aint haha hahaha hehe ugh uhh hmm meh yikes oof damn dang fuckin pls plz thx ty np wtf af irl dm dms pc gpu cpu ram ssd ddr5 fps noob og istg fml jk asap bday gf bf wifi ' +
  'mdr ptdr jsp jpp tkt slt cc bcp pk pcq stp svp ' +
  'chu chus j\'va j\'vas va toé moé icitte pis faque ben bin tsé tantôt pantoute ouin astheure frette ostie osti esti estie câlice calice câlisse calisse crisse criss tabarnak tabarnac tabernak tabarouette ciboire calvaire sacrament maudit mautadine câline coudonc ayoye ish wô full nice chill weird anyway cute toune tounes dep blonde chum chums char job party fun cool';
function known(): Set<string> {
  if (extra) return extra;
  const s = new Set<string>(TEXTING.split(/\s+/));
  const add = (phrase: string): void => { for (const w of phrase.toLowerCase().replace(/[’]/g, "'").split(/[^\p{L}']+/u)) if (w) { s.add(w); const bare = w.replace(/^(?:[ldjtmnsc]|qu)'/, ''); if (bare) s.add(bare); } };
  for (const x of lexicon()) add(x.w);
  try { for (const line of fs.readFileSync(path.join(import.meta.dirname, 'quebec', 'wiktionary-qc.txt'), 'utf8').split('\n')) if (line && !line.startsWith('#')) add(line); } catch { /* no list */ }
  for (const p of PEOPLE) { add(p.name); if (p.calls) add(p.calls); for (const k of p.keys || []) add(k); }
  for (const w of 'hochelaga rosemont plateau griffintown ndg mile-end longueuil laval uqam mcgill concordia cégep cegep dep metro elden malenia zelda valorant fortnite tiktok insta snap youtube twitch netflix spotify félix felix biscuit verdun dawson montréal montreal wellington haddad gaby barça barca messi yamal lamine pedri habs canadiens leafs jonquière kénogami pointe-claire atwater lionel-groulx stm opus tim hortons capp poutine confetti kaytranada fouki discord rocket league minecraft fifa ea fc ryzen radeon nvidia python javascript'.split(' ')) s.add(w);
  extra = s; return s;
}

function exists(w: string): boolean {
  const k = known(); const lw = w.toLowerCase();
  if (k.has(lw) || fr!.has(lw) || en!.has(lw)) return true;
  const short = lw.replace(/(\p{L})\1{1,}/gu, '$1'); const two = lw.replace(/(\p{L})\1{2,}/gu, '$1$1'); // (ohhh, ohh, yesss, noooon)
  const forms = [short, two];
  if (/in$/.test(lw)) forms.push(lw + 'g'); // (texting drops the g: doin, nothin, watchin)
  if (/nt$/.test(lw)) forms.push(lw.slice(0, -1) + "'t"); // (didnt, doesnt)
  return forms.some((x) => k.has(x) || fr!.has(x) || en!.has(x));
}

/** words in a reply that exist in neither language nor in Québec French (empty when the lists aren't built yet) */
export function unknownWords(text: string, context = ''): string[] {
  if (!lists()) return [];
  const out: string[] = [];
  const t = String(text || '').replace(/[’]/g, "'").replace(/https?:\/\/\S+/g, ' ').replace(/@\w+/g, ' ');
  const tokens = t.split(/[^\p{L}'-]+/u).filter(Boolean);
  // (a word they used themselves, or that came up in the conversation, is a word: "elden ring", "hochelaga", a friend's name)
  const theirs = new Set(String(context || '').toLowerCase().replace(/[’]/g, "'").split(/[^\p{L}']+/u).flatMap((w) => [w, ...w.split("'")]).filter(Boolean));
  tokens.forEach((tok, i) => {
    if (tok.includes('-') && known().has(tok.toLowerCase().replace(/^'+|'+$/g, ''))) return; // (lionel-groulx, pointe-claire: known as a whole)
    for (let part of tok.split('-')) {
      part = part.replace(/^'+|'+$/g, '');
      if (!part) continue;
      const whole = part.toLowerCase(); if (part.includes("'") && (fr!.has(whole) || en!.has(whole) || known().has(whole))) continue; // (didn't, aujourd'hui, isn't: whole words)
      if (/^\p{L}+n'?t$/u.test(whole) && en!.has(whole.replace(/'?t$/, "'t"))) continue;
      // contractions: j'suis, t'as, c'est, l'école, qu'est-ce, y'a → the word after the apostrophe (and the pieces of "j'te")
      const pieces = part.split("'").filter(Boolean);
      for (const w of pieces) {
        if (w.length < 3 || /\d/.test(w)) continue;
        if (/^\p{Lu}/u.test(w) && i > 0) continue; // (a capitalized word mid-sentence: a name)
        if (theirs.has(w.toLowerCase())) continue;
        if (!exists(w)) out.push(w);
      }
    }
  });
  return [...new Set(out)];
}
