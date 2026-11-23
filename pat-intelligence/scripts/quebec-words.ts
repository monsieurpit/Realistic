/* Félix's Québec French word list: every entry fr.wiktionary.org files under "français du Québec" (and its sub-categories),
   so his spelling check (personas/human/language/spell.ts) knows Québec words a France-French dictionary doesn't
   (pantoute, achaler, chialer, débarbouillette, magasiner…). Run when you want a fresh list:
     node pat-intelligence/scripts/quebec-words.ts
   Writes personas/human/language/quebec/wiktionary-qc.txt (one word or expression per line). The words come from Wiktionary,
   under the Creative Commons Attribution-ShareAlike 4.0 licence (https://creativecommons.org/licenses/by-sa/4.0/). */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(import.meta.dirname, '..', 'personas', 'human', 'language', 'quebec', 'wiktionary-qc.txt');
const API = 'https://fr.wiktionary.org/w/api.php';
const UA = 'PatIntelligence/1.0 (personal project)';
const ROOTS = ['Catégorie:français du Québec', 'Catégorie:Québécismes'];

async function members(cat: string, type: 'page' | 'subcat'): Promise<string[]> {
  const out: string[] = []; let cont = '';
  for (let i = 0; i < 40; i++) {
    const u = API + '?action=query&format=json&list=categorymembers&cmlimit=500&cmtype=' + type + '&cmtitle=' + encodeURIComponent(cat) + (cont ? '&cmcontinue=' + encodeURIComponent(cont) : '');
    const r = await fetch(u, { headers: { 'User-Agent': UA } }); if (!r.ok) break;
    const j = await r.json() as { query?: { categorymembers?: Array<{ title: string }> }; continue?: { cmcontinue?: string } };
    for (const m of (j.query && j.query.categorymembers) || []) out.push(m.title);
    if (!j.continue || !j.continue.cmcontinue) break; cont = j.continue.cmcontinue;
  }
  return out;
}

const words = new Set<string>(); const seen = new Set<string>();
const queue = [...ROOTS];
while (queue.length && seen.size < 60) {
  const cat = queue.shift()!; if (seen.has(cat)) continue; seen.add(cat);
  for (const t of await members(cat, 'page')) if (!/[:/]/.test(t) && t.length < 60) words.add(t);
  for (const sub of await members(cat, 'subcat')) if (/québec|québécis/i.test(sub)) queue.push(sub);
  process.stdout.write('\r' + seen.size + ' categories, ' + words.size + ' words');
}
const list = [...words].sort((a, b) => a.localeCompare(b, 'fr'));
fs.writeFileSync(OUT, '# Québec French words and expressions from fr.wiktionary.org ("français du Québec"), CC BY-SA 4.0. Built by pat-intelligence/scripts/quebec-words.ts.\n' + list.join('\n') + '\n');
console.log('\nWrote ' + list.length + ' entries to ' + path.relative(process.cwd(), OUT));
