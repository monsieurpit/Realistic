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

/* An entry's text → an answer Pat would really give: complete sentences, a short "•" list when the entry is a list, never
   cut mid-sentence, no markdown, code, tables, file names, paths or addresses (the facts in the prompt still have them). */
// a list item without the sentences that needed a code or file name ('' when nothing is left)
function noCode(t: string): string { if (!t.includes('\u0000')) return t; return (t.match(/(?:[^.!?]|[.!?](?=\S))+[.!?]*(?=\s|$)/g) || []).filter((x) => !x.includes('\u0000')).join(' ').trim(); }
export function clean(x: string): string | null {
  if (/```|^\s*\|/m.test(x) && x.replace(/```[\s\S]*?```/g, '').replace(/^\s*\|.*$/gm, '').trim().length < 120) return null; // mostly code or a table
  if (/is where you find:|Words that find it:/i.test(x)) return null;
  if (/WKWebView|message handler|App-Bound|URL scheme|\bschemes?\b|entitlement|Info\.plist/i.test(x)) return null; // how the native app is built: for its developer
  x = x.replace(/\s*Words for it:[^.\n]*\.?/g, '').replace(/\s*Keywords?:[^.\n]*\.?/gi, ''); // search words are for Spotlight, not an answer // a Settings search-word list (the Settings catalog part answers those)
  let s = x.replace(/```[\s\S]*?```/g, '\n').replace(/^\s*\|.*$/gm, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  s = s.replace(/\s*\((?:see [^)]*|[^()]*(?:`|\bjs\/|\.js\b|\.ts\b|\.json\b|\.swift\b|\.html\b|\.css\b|https?:)[^()]*)\)/gi, ''); // (sync-server.js), (js/pill.js), (see …)
  s = s.replace(/\*\*|__|\*(?=\S)|(?<=\S)\*/g, '').replace(/^#+ .*$/gm, '').replace(/\bthree\.js\s*/g, '');
  s = s.replace(/\s*\((?:\d+(?:\.\d+)+(?:\s*b(?:eta)?\s*\d+)?|v?\d+\.\d+[^)]{0,12})\)/g, '')                 // "(3.3)", "(4.2 beta 5)": when it came, not what it does
    .replace(/(^|[ (])(?:www\.)?[a-z0-9-]+\.(?:com|ca|org|net|io|app)\b/gi, '$1\u0000')            // web addresses
    .replace(/ (?:-|·) (?=[A-Z][^:.\n]{1,32}:)/g, '\n- ').replace(/([.!?]) - (?=\S)/g, '$1\n- ');                                           // "… - Arrival: … - Light and dark: …" written on one line
  // code and file names in backticks: the sentence that needs one is left out (marked here, dropped below); plain words keep
  s = s.replace(/`([^`]*)`/g, (m, c) => (/[./()=<>{}_]|^[a-z]+[A-Z]/.test(c) ? '\u0000' : c)).replace(/\b(?:js|scripts|test)\/[\w./-]+|\b[\w-]+\.(?:js|ts|json|html|css|swift)\b/g, '\u0000');
  // a list item that wraps onto the next lines is one item; nested items (indented "- ") are left out, their parent stays
  const lines: string[] = [];
  for (const raw of s.split('\n')) {
    if (!raw.trim() || raw.trim() === '---') { lines.push(''); continue; }
    const nested = /^\s{2,}(?:[-*•]|\d+\.)\s/.test(raw), cont = /^\s{2,}\S/.test(raw) && !nested;
    if (nested) continue;
    if (cont && lines.length && lines[lines.length - 1]) { lines[lines.length - 1] += ' ' + raw.trim(); continue; }
    lines.push(raw.trim());
  }
  for (let k = 0; k < lines.length; k++) lines[k] = lines[k].replace(/[ \t]+/g, ' ');
  while (lines.length && !lines[0]) lines.shift();
  const prose: string[] = []; const items: string[] = [];
  for (const l of lines) {
    if (!l) { if (items.length) break; continue; }
    const b = /^(?:[-*•]|\d+\.)\s+(.*)$/.exec(l);
    if (b) { let t = noCode(b[1]); const first = (t.match(/(?:[^.!?]|[.!?](?=\S))+[.!?]*(?=\s|$)/) || [t])[0].trim(); t = first.length <= 170 ? first : '';
      if (t && !/^[^:]{1,40}:$/.test(t.trim()) && items.length < 5) items.push(t.replace(/\s*[.;]$/, '')); continue; }
    if (items.length) break; // prose after the list: the answer stops at the end of the first list
    if (/^Settings ?[›→>] ?[^.]{2,60}\.?$/.test(l)) { prose.push('It’s in ' + l.replace(/→|>/g, '›').replace(/\.?$/, '.')); continue; }
    prose.push(l);
  }
  const sent = (prose.join(' ').match(/(?:[^.!?]|[.!?](?=\S))+[.!?]+(?=\s|$)/g) || []).map((t) => t.trim()).filter((t) => !t.includes('\u0000'))
    .filter((t) => !/PatOS \d+\.\d+\.\d+|have fun exploring|created by patrick/i.test(t)); // an old version as if it were the current one: the prompt says which version it is
  let head = ''; for (const t of sent) { if ((head + ' ' + t).length > (items.length ? 220 : 420)) break; head = (head ? head + ' ' : '') + t; }
  if (!head && !items.length) return null;
  let out = head;
  if (items.length >= 2) out = (head ? head.replace(/[.:]?$/, head.endsWith('.') ? '.' : ':') : 'Here’s what it has:') + '\n' + items.map((i) => '• ' + i.charAt(0).toUpperCase() + i.slice(1)).join('\n');
  out = out.replace(/`/g, '').replace(/\s+([.,;:])/g, '$1').trim();
  if (/\u0000|\bjs\/|\.js\b|https?:|\{|\}|<\/?[a-z]+>|=>|--[a-z]|\d(?:px|ms|rem)\b|,\.\d/.test(out) || out.length < 40 || out.length > 700) return null; // code or addresses left
  return out;
}
const SKIP_T = /coming next|server api|examples?\b|roadmap|changelog|known issues|internals|\(\d+\/\d+\)\s*$/i;
const GENERIC = /^(the )?(idea|overview|basics|introduction|intro|summary|how it works|what it is|details|notes|more|in short|rules|limits|known limits.*|tips|faq)$/i;
function topic(t: string): string {
  const parts = t.split(' › ');
  if (parts.length > 1 && GENERIC.test(parts[parts.length - 1].replace(/^\d+(\.\d+)*\.?\s*/, '').trim())) parts.pop(); // "The idea" → its section's name
  let s = parts[parts.length - 1].replace(/\(\d+\/\d+\)/, '').replace(/\([^)]*\)/g, '').replace(/^\d+(\.\d+)*\.?\s*/, '').replace(/\s+/g, ' ').trim();
  if (s === s.toUpperCase()) s = s.toLowerCase();
  s = s.replace(/^[^:]{1,20}: /, '').replace(/^PatOS (?=\S)/, '').trim();                   // "the web: Patoogle and the proxy" → "Patoogle and the proxy"
  if (/^(in|on|with|for|from|while|during) /i.test(s) && parts.length > 1) {                  // "In a conversation" → "Messages in a conversation"
    const up = parts[parts.length - 2].replace(/\(\d+\/\d+\)/, '').replace(/^\d+(\.\d+)*\.?\s*/, '').trim();
    s = (up === up.toUpperCase() ? up.toLowerCase() : up).replace(/^PatOS (?=\S)/, '') + ' ' + s.charAt(0).toLowerCase() + s.slice(1);
  }
  return s.replace(/^The /, 'the ');
}
// the parts of one long section ("X (1/3)", "X (2/3)"…) read as one entry
function merged(kb: any, i: number): string {
  const e = kb.entries[i]; const m = /^(.*) \(1\/(\d+)\)$/.exec(e.t); if (!m) return e.x;
  const rest = kb.entries.filter((o: any) => o.t.startsWith(m[1] + ' (') && o.t !== e.t).map((o: any) => o.x);
  return [e.x, ...rest].join('\n');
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
  const asked = new Set<string>();
  for (const i of allowed) {
    const e = kb.entries[i];
    if (/\((?:[2-9]|\d\d)\/\d+\)$/.test(e.t)) continue; // a later part: read with its first part
    if (SKIP_T.test(e.t.replace(/\(1\/\d+\)$/, ''))) { bump('entry left out: section not for users'); continue; }
    const a = clean(merged(kb, i)); if (!a) { bump('entry left out: no clean answer'); continue; }
    let q: string;
    const app = /^PatOS app: (.+)$/.exec(e.t), how = /^How (?:the |PatOS )?(.+?) (?:app )?\((js\/[^)]+)\) works$/.exec(e.t);
    if (app) q = R.pick([`What is ${app[1]} in PatOS?`, `What does ${app[1]} do?`, `What’s the ${app[1]} app for?`]);
    else if (how) {
      // the name the entry gives itself ("Activity Monitor (3.3): …", "Reminders — …"), else the file's name if it reads as words
      const lead = /^([A-Z][\w&'’+ .-]{1,40}?)(?:\s*\([^)]*\))?\s*(?:—|:)/.exec(e.x.trim()); let n = lead ? lead[1].trim() : how[1].replace(/^the /, '');
      if (/^pat-intelligence$/i.test(n)) n = 'Pat Intelligence';
      if (!lead && (/[-_]/.test(n) || n === n.toLowerCase())) { bump('entry left out: no name for the question'); continue; }
      q = R.pick([`How does ${n} work in PatOS?`, `What does ${n} do in PatOS?`, `Tell me about ${n} in PatOS`]);
    }
    else { const t = topic(e.t); if (t.length < 3 || t.length > 50 || /[?—]|what.s new|^patos$|patos \d|\p{Extended_Pictographic}/iu.test(t)) { bump('entry left out: no topic'); continue; } q = /^(how|what|why|where|when|can|is) /i.test(t) ? t.charAt(0).toUpperCase() + t.slice(1).replace(/[?.]?$/, '?') : /\b(applications|apps)$/i.test(t) ? `What ${t.toLowerCase().replace(/applications$/, 'apps')} does PatOS have?` : (/s$/.test(t) && !/ss$/.test(t) ? R.pick([`Tell me about ${t} in PatOS`, `How do ${t} work in PatOS?`]) : R.pick([`Tell me about ${t} in PatOS`, `How does ${t} work in PatOS?`, `What is ${t} in PatOS?`])); }
    const key = q.toLowerCase().replace(/^(tell me about|how does|how do|what is|what does|what’s the|what) /, '').replace(/ (work|do|does patos have)\b.*$/, '');
    if (asked.has(key)) { bump('entry left out: same question as another entry'); continue; } asked.add(key);
    const facts = R.shuffle([hit(i, 0.74), ...others(i, 2).map((j) => hit(j, 0.6))]);
    out.push(ex('patos-grounded', 'kb:' + e.id.replace(/-\d+$/, ''), 'en', [user(q)], say(a), { facts }, 'knowledge'));
    bump('grounded');
    // (2026-12-17) no more "the same question, but the search found nothing" twins: the same question answered both ways
    // taught the first adapter to refuse when the answer was right there (34 copies of one refusal)
  }
  // "I don't know" only for features PatOS really doesn't have (checked: none of these names is in js/, docs/ or index.html),
  // a few, worded differently, so it learns to say so without learning to refuse what the facts do say
  const FAKE_EN = ['Time Vault', 'Hologram mode', 'Focus Garden', 'PatOS Radio', 'Mood Ring', 'Ghost Mode', 'Pocket Mode', 'Mirror Desk'];
  const FAKE_FR = ['le Coffre temporel', 'le Mode fantôme', 'le Jardin de concentration', 'la Radio PatOS'];
  const NO_EN = ['I don’t see anything called {x} in PatOS, so I’d rather not make something up. Spotlight can tell you if it exists.', 'PatOS doesn’t seem to have {x}: it’s not in anything I know about it. If you saw it somewhere, Spotlight is the quickest way to check.', 'Nothing in what I have about PatOS mentions {x}. It might not exist, or it has another name: try Spotlight.', 'I can’t find {x} in PatOS. I don’t want to guess how it works if it isn’t there.'];
  const NO_FR = ['Je vois rien qui s’appelle {x} dans PatOS, fait que j’aime mieux pas inventer. Spotlight peut te dire si ça existe.', 'PatOS a pas {x}, d’après ce que je sais. Si tu l’as vu quelque part, cherche-le dans Spotlight.', 'Rien de ce que j’ai sur PatOS parle de {x}. Ça existe peut-être pas, ou ça porte un autre nom : essaie Spotlight.'];
  const Q_EN = ['How do I turn on {x} in PatOS?', 'Where is {x} in PatOS?', 'What does {x} do in PatOS?'], Q_FR = ['Comment j’active {x} dans PatOS?', 'Où je trouve {x} dans PatOS?'];
  FAKE_EN.forEach((x, n) => { const i = R.pick(idx); out.push(ex('patos-not-in-facts', 'fake:' + x, 'en', [user(Q_EN[n % Q_EN.length].replace('{x}', x))], say(NO_EN[n % NO_EN.length].replace('{x}', x)), { facts: others(i, 3).map((j) => hit(j, 0.55)) }, 'knowledge')); bump('not in facts'); });
  FAKE_FR.forEach((x, n) => { const i = R.pick(idx); out.push(ex('patos-not-in-facts', 'fake:' + x, 'fr', [user(Q_FR[n % Q_FR.length].replace('{x}', x))], say(NO_FR[n % NO_FR.length].replace('{x}', x)), { facts: others(i, 3).map((j) => hit(j, 0.55)) }, 'knowledge')); bump('not in facts fr'); });
  // Québec French, written by hand (gold-fr.ts): same facts, French answer; left out if the entry no longer says what the answer relies on
  PATOS_FR.forEach((g, n) => {
    const i = idx.find((k) => kb.entries[k].id === g.id || kb.entries[k].id.replace(/-\d+$/, '') === g.id);
    if (i === undefined) { bump('fr left out: entry gone (' + g.id + ')'); return; }
    const missing = g.needs.filter((w) => !kb.entries[i].x.includes(w));
    if (missing.length) { bump('fr left out: entry changed (' + g.id + ': ' + missing.join(', ') + ')'); return; }
    const fam = 'kb:' + kb.entries[i].id.replace(/-\d+$/, '');
    g.q.forEach((q) => out.push(ex('patos-grounded', fam, 'fr', [user(q)], say(g.a), { facts: R.shuffle([hit(i, 0.74), ...others(i, 2).map((j) => hit(j, 0.6))]) }, 'gold-fr')));
    bump('grounded fr');
    // (2026-12-17) no French twin either: the same question answered both ways taught the adapter to refuse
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
  // the PatOS version: read from {patosCurrentVersion} in the identity, never remembered. The version in the prompt varies
  // here, so the model learns to read it, not to learn one number by heart
  const liveEn = brain.patosCurrentVersion(false), liveFr = brain.patosCurrentVersion(true);
  const VERS = ['5.3.0', '5.4.0', '5.4.1', '5.5.0', '6.0.0', '6.1.2', '5.4.0 beta 2', '5.6.0 beta 5', '7.0.0 beta 1', '5.3.1', '6.2.0', '5.8.0'];
  const QV_EN = ['What version of PatOS is this?', 'Which PatOS version am I on?', 'What’s the latest version of PatOS?', 'Is PatOS up to date? What version is it?', 'what patos version is it'];
  const QV_FR = ['C’est quoi la version de PatOS?', 'PatOS est rendu à quelle version?', 'J’ai quelle version de PatOS?', 'C’est quoi la dernière version de PatOS?', 'quelle version de patos'];
  VERS.forEach((v, n) => {
    for (const fr of [false, true]) {
      const shown = fr ? v.replace('beta', 'bêta') : v; const q = fr ? QV_FR[n % QV_FR.length] : QV_EN[n % QV_EN.length];
      const a = fr ? R.pick([`PatOS est rendu à la version ${shown}.`, `T’es sur PatOS ${shown}.`, `C’est PatOS ${shown}. Réglages › Mise à jour de logiciels montre si y’en a une nouvelle.`])
                   : R.pick([`PatOS is at version ${shown}.`, `You’re on PatOS ${shown}.`, `It’s PatOS ${shown}. Settings › Software Update shows if there’s a newer one.`]);
      const e = ex('patos-version', 'version:' + v, fr ? 'fr' : 'en', [user(q)], say(a), { facts: others(-1, 2).map((j) => hit(j, 0.5)) }, 'version');
      const sys = e.messages[0]; const live = fr ? liveFr : liveEn;
      if (sys.role !== 'system' || !String(sys.content).includes(live)) { bump('version left out: no version in the prompt'); continue; }
      sys.content = String(sys.content).replace(fr ? 'La version actuelle de PatOS est ' + live : 'The current version of PatOS is ' + live, fr ? 'La version actuelle de PatOS est ' + shown : 'The current version of PatOS is ' + shown);
      out.push(e); bump('version');
    }
  });
  return { examples: out, stats };
}
