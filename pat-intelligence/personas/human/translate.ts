/* The translation cache (Félix plan 7.2, W09): the world's records are canonical English; LIFE shows them in French when
   PatOS is in French. A text is translated once (by the model, in Québec French), cached by its hash in
   FELIX_HOME/translations.json, and never written back into a record. Until it's translated, the English shows.
   Translating happens only when his life is already running with the model (a few texts at a time), never on the fly
   while someone waits. Names, places and numbers stay as they are. */
import crypto from 'node:crypto';
import path from 'node:path';
import type { Model } from '../../inference/model.ts';
import { complete } from '../../inference/llm.ts';
import { SLOT } from '../../inference/slots.ts';
import { readJson, writeJson } from './persistence.ts';
import { log } from '../../config.ts';

const KEYS = ['what', 'cause', 'text', 'name', 'doing', 'sign', 'recollection', 'now', 'why'];
const hash = (s: string): string => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

export class Translations {
  private file: string; private s: { v: 1; items: Record<string, { en: string; fr: string; at: string }> }; private want = new Map<string, string>();
  constructor(dir: string) { this.file = path.join(dir, 'translations.json'); this.s = readJson(this.file, { v: 1 as const, items: {} }); }
  get(en: string): string | null { const x = this.s.items[hash(en)]; return x ? x.fr : null; }
  /** the French for every translatable string in a view (and the missing ones queued) */
  forView(data: unknown): Record<string, string> {
    const out: Record<string, string> = {};
    const walk = (x: unknown, key = ''): void => {
      if (typeof x === 'string') { if (KEYS.includes(key) && x.length >= 3 && x.length <= 400 && /[a-z]/i.test(x)) { const fr = this.get(x); if (fr) out[x] = fr; else if (this.want.size < 300) this.want.set(hash(x), x); } return; }
      if (Array.isArray(x)) { for (const y of x) walk(y, key); return; }
      if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k);
    };
    walk(data); return out;
  }
  pending(): number { return this.want.size; }
  /** translate a few of the queued texts (when the model is already up for his life) */
  async fill(model: Model, max = 4, signal?: AbortSignal): Promise<number> {
    let n = 0;
    for (const [h, en] of [...this.want].slice(0, max)) {
      if (signal && signal.aborted) break;
      try {
        const r = await complete(model, [{ role: 'system', content: 'Translate into natural Québec French (not France French). Keep names, places, brands, numbers and times exactly. Output only the translation, nothing else.' }, { role: 'user', content: en }], { temperature: 0.2, maxTokens: 200, slot: SLOT.other, timeoutMs: 30000, signal });
        const fr = String(r.text || '').trim().replace(/^["“]|["”]$/g, '');
        if (fr && fr.length < en.length * 3 + 20) { this.s.items[h] = { en, fr, at: new Date().toISOString() }; n++; }
        this.want.delete(h);
      } catch (e) { if (!(signal && signal.aborted)) log('translate: ' + (e as Error).message); break; }
    }
    if (n) writeJson(this.file, this.s);
    return n;
  }
}
