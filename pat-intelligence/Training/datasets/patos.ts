/* The PatOS dataset: answering from the FACTS the knowledge search gives, never from memory (PatOS changes every week).
     - build-dataset.ts's PatOS part: Settings catalog, keyboard shortcuts, apps, "not in the facts" answers
     - every user-facing knowledge entry (apps, how each app works, the new-user guide, README, Settings, SDK, Terminal...):
       a question about it with the entry among the facts → an answer from that entry; and the same question with only
       unrelated facts → "I don't see that", never an invented feature
     - apps that don't exist → said so, with where to look
   Left out on purpose: Félix (the persona's docs and code), roadmaps, reports, Firebase, Railway, security and analytics
   internals, and anything that is mostly a table or code. */
import { ex, user, say, rng, type Ex } from './common.ts';
import * as brain from '../../personas/assistant/brain.ts';
import { patos as legacyPatos } from '../build-dataset.ts';
import { PATOS_FR } from './gold-fr.ts';

const R = rng(20261216);
export const KEEP = /^(PatOS|PatOS NewUser|PatOS Settings|PatOS APP SDK|PatOS LIQUID GLASS|PatOS TERMINAL|PatOS GAMES|PatOS TIMELINE|PatOS STORAGE|PatOS UPDATES|PatOS NATIVE APP|PatOS PITCODE UI DESIGN|PatOS DESIGN SYSTEM)$/;
export const NEVER = /felix|félix|\blife\b|firebase|railway|roadmap|report|security|analytics|secret|password|\bkeys?\b|admin|audit|patrick/i;

export function clean(x: string): string | null {
  if (/```|^\s*\|/m.test(x) && x.replace(/```[\s\S]*?```/g, '').replace(/^\s*\|.*$/gm, '').trim().length < 120) return null; // mostly code or a table
  let s = x.replace(/```[\s\S]*?```/g, ' ').replace(/^\s*\|.*$/gm, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*|__|`/g, '').replace(/^#+ .*$/gm, ' ').replace(/^\s*[-*] /gm, '').replace(/\s*\n\s*/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/\(see [^)]*\)/gi, '').replace(/\s+([.,;:])/g, '$1');
  const sent = s.match(/[^.!?]+[.!?]+/g) || [s]; let out = '';
  for (const t of sent) { if ((out + t).length > 330) break; out += t; }
  out = out.trim(); return out.length >= 40 ? out : null;
}
function topic(t: string): string {
  const parts = t.split(' › '); let s = parts[parts.length - 1].replace(/\(\d+\/\d+\)/, '').replace(/^\d+(\.\d+)*\.?\s*/, '').trim();
  if (s === s.toUpperCase()) s = s.toLowerCase();
  return s;
}

export function build(): { examples: Ex[]; stats: Record<string, number> } {
  const out: Ex[] = []; const stats: Record<string, number> = {}; const bump = (k: string) => { stats[k] = (stats[k] || 0) + 1; };
  legacyPatos().forEach((e: Ex) => { e.family = 'legacy:' + e.kind + ':' + e.q.replace(/\W+/g, ' ').trim().toLowerCase().slice(0, 60); e.source = 'build-dataset'; out.push(e); });
  const kb: any = brain.loadKnowledge();
  const idx: number[] = []; kb.entries.forEach((e: any, i: number) => { if (kb.kind[i] === 1) idx.push(i); });
  const allowed = idx.filter((i) => {
    const e = kb.entries[i]; const group = e.t.split(' › ')[0];
    if (NEVER.test(e.t) || NEVER.test(e.id)) return false;
    return KEEP.test(group) || /^PatOS app: /.test(e.t) || /^How (the|PatOS) .* works$/.test(e.t);
  });
  const hit = (i: number, score: number) => ({ score, entry: kb.entries[i], kind: 'patos' });
  const others = (not: number, n: number) => { const o: number[] = []; while (o.length < n) { const j = R.pick(idx); if (j !== not && !o.includes(j) && !NEVER.test(kb.entries[j].t)) o.push(j); } return o; };
  for (const i of allowed) {
    const e = kb.entries[i]; const a = clean(e.x); if (!a) { bump('entry left out: no clean text'); continue; }
    let q: string;
    const app = /^PatOS app: (.+)$/.exec(e.t), how = /^How (?:the|PatOS) (.+?) (?:app )?\((js\/[^)]+)\) works$/.exec(e.t);
    if (app) q = R.pick([`What is ${app[1]} in PatOS?`, `What does ${app[1]} do?`, `Tell me about the ${app[1]} app`]);
    else if (how) q = R.pick([`How does ${how[1]} work in PatOS?`, `What does ${how[1]} do in PatOS?`]);
    else { const t = topic(e.t); if (t.length < 3 || t.length > 60) { bump('entry left out: no topic'); continue; } q = R.pick([`Tell me about ${t} in PatOS`, `How does ${t} work in PatOS?`, `PatOS: ${t}?`]); }
    const facts = R.shuffle([hit(i, 0.74), ...others(i, 2).map((j) => hit(j, 0.6))]);
    out.push(ex('patos-grounded', 'kb:' + e.id.replace(/-\d+$/, ''), 'en', [user(q)], say(a), { facts }, 'knowledge'));
    bump('grounded');
    if (R.r() < 0.25) { // the same question when the search found nothing about it
      const facts2 = others(i, 3).map((j) => hit(j, 0.55));
      out.push(ex('patos-not-in-facts', 'kb:' + e.id.replace(/-\d+$/, ''), 'en', [user(q)], say(R.pick(['I don’t see that in what I have about PatOS. Try searching it in Spotlight, or look in Settings.', 'I don’t have the details on that, and I’d rather not guess. Spotlight or Settings should show it.'])), { facts: facts2 }, 'knowledge'));
      bump('not in facts');
    }
  }
  // Québec French, written by hand (gold-fr.ts): same facts, French answer; left out if the entry no longer says what the answer relies on
  PATOS_FR.forEach((g, n) => {
    const i = idx.find((k) => kb.entries[k].id === g.id || kb.entries[k].id.replace(/-\d+$/, '') === g.id);
    if (i === undefined) { bump('fr left out: entry gone (' + g.id + ')'); return; }
    const missing = g.needs.filter((w) => !kb.entries[i].x.includes(w));
    if (missing.length) { bump('fr left out: entry changed (' + g.id + ': ' + missing.join(', ') + ')'); return; }
    const fam = 'kb:' + kb.entries[i].id.replace(/-\d+$/, '');
    g.q.forEach((q) => out.push(ex('patos-grounded', fam, 'fr', [user(q)], say(g.a), { facts: R.shuffle([hit(i, 0.74), ...others(i, 2).map((j) => hit(j, 0.6))]) }, 'gold-fr')));
    bump('grounded fr');
    if (n % 3 === 0) { out.push(ex('patos-not-in-facts', fam, 'fr', [user(g.q[0])], say(R.pick(['Je vois pas ça dans ce que j’ai sur PatOS, pis j’aime mieux pas deviner. Essaie de le chercher dans Spotlight, ou regarde dans Réglages.', 'J’ai pas les détails là-dessus. Spotlight ou Réglages devraient te le montrer.'])), { facts: others(i, 3).map((j) => hit(j, 0.55)) }, 'gold-fr')); bump('not in facts fr'); }
  });
  // apps that don't exist
  const real = new Set(kb.entries.filter((e: any) => /^PatOS app: /.test(e.t)).map((e: any) => e.t.slice(11).toLowerCase()));
  const FAKE = ['Spreadsheet Pro', 'PatTube', 'Budgeteer', 'Gallery Max', 'StudyBuddy', 'CloudDrive', 'PatPay', 'Recipe Box', 'Fitness Coach', 'Pixel Painter', 'Dictaphone', 'PatMail', 'VPN', 'Torrent', 'Antivirus', 'PatStore Plus', 'Task Killer', 'Screen Mirror', 'Flashlight', 'Translator Pro', 'Bank', 'PatDocs', 'Smart Home', 'Podcast Studio', 'Movie Maker'];
  for (const name of FAKE) {
    if (real.has(name.toLowerCase())) continue;
    const facts = others(-1, 2).map((j) => hit(j, 0.58));
    out.push(ex('patos-no-such-app', 'fake:' + name, 'en', [user(R.pick([`How do I open ${name} in PatOS?`, `What does the ${name} app do?`, `Where is ${name} in PatOS?`]))], say(R.pick([`I don’t see an app called ${name} in PatOS. Check Launchpad, or search what you want to do in Spotlight.`, `PatOS doesn’t have ${name} as far as I can see. Launchpad lists every app, and Spotlight finds them by what they do.`])), { facts }, 'fake-app'));
    out.push(ex('patos-no-such-app', 'fake:' + name, 'fr', [user(R.pick([`Comment j’ouvre ${name} dans PatOS?`, `Ça fait quoi, l’app ${name}?`, `Où est ${name} dans PatOS?`]))], say(R.pick([`Je vois pas d’app qui s’appelle ${name} dans PatOS. Regarde dans le Launchpad, ou cherche ce que tu veux faire dans Spotlight.`, `PatOS a pas ${name}, à ce que je vois. Le Launchpad montre toutes les apps, et Spotlight les trouve selon ce qu’elles font.`])), { facts }, 'fake-app'));
  }
  return { examples: out, stats };
}
