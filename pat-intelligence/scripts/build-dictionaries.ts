/* Félix's dictionaries, expanded once: every valid form of every word in the French dictionary (Grammalecte's, through
   dictionary-fr, MPL-2.0) and the English one (dictionary-en, MIT/BSD), written as sorted word lists to
   pat-intelligence/data/words-fr.txt and words-en.txt. The spelling check (personas/human/language/spell.ts) searches those
   lists: a few MB of memory, where the Hunspell dictionaries themselves take ~600 MB once expanded in memory. Runs in its
   own process (spell.ts starts it the first time, install.sh too), so that memory is given back as soon as it's done.
     node pat-intelligence/scripts/build-dictionaries.ts */
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(import.meta.dirname, '..', 'data');
const nspell = (await import('nspell')).default as unknown as (d: { aff: Uint8Array; dic: Uint8Array }) => { data: Record<string, unknown> };
for (const [lang, mod] of [['fr', 'dictionary-fr'], ['en', 'dictionary-en']] as const) {
  const t0 = Date.now();
  const dict = (await import(mod)).default as { aff: Uint8Array; dic: Uint8Array };
  const words = new Set<string>();
  for (const w of Object.keys(nspell(dict).data)) {
    if (/^(?:[ldjtmnsc]|qu|jusqu|lorsqu|puisqu|quoiqu)['’]/i.test(w)) continue; // (l'auto, d'abord… the word itself is there)
    if (w.length > 40 || /\d/.test(w)) continue;
    words.add(w.toLowerCase());
  }
  const list = [...words].sort();
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'words-' + lang + '.txt'), list.join('\n') + '\n');
  console.log(lang + ': ' + list.length + ' word forms in ' + (Date.now() - t0) + ' ms');
}
