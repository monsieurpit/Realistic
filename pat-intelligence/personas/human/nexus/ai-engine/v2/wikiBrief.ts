// What a dropped name IS, from Wikipedia (2026-10-20, Patrick's list #5 "unknown words"): the 4B model didn't know
// "Bougainville" / "hibachi" and called Lincoln City "civil war nonsense". Free API, no key, ~1 s, cached a day; only a
// page whose title really matches what they wrote ("Villainbuum" → "Villain Number One" is refused).

const UA = 'PatIntelligence/1.0 (personal project)';
const cache = new Map<string, { at: number; v: string | null }>();
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** "Bougainville" → null (a bare disambiguation), "athletic club Bilbao" → "Athletic Club Bilbao: Spanish football club — …". */
export async function wikiBrief(query: string): Promise<string | null> {
  const q = (query || '').replace(/^\s*nexus[\s,:!?]*/i, '').trim();
  if (q.length < 3 || q.length > 60) return null;
  const key = norm(q);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 86400e3) return hit.v;
  let v: string | null = null;
  try {
    const s = await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=1&namespace=0&format=json`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(3000) }).then((r) => r.json());
    const title: string | undefined = s?.[1]?.[0];
    // the title has to be what they said (every word of it), not a fuzzy cousin
    const words = key.split(' ');
    if (title && words.every((w) => norm(title).split(' ').includes(w))) {
      const d = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(3000) }).then((r) => r.json());
      const extract = String(d?.extract || '').replace(/\s+/g, ' ').trim();
      if (d?.type === 'disambiguation') v = /:\s*\S/.test(extract) && extract.length > 40 ? `${title} can mean: ${extract.replace(/^.*?(?:refer to|mean)\s*:\s*/i, '').slice(0, 260)}` : null;
      else if (extract) v = `${title}${d?.description ? `: ${d.description}` : ''} — ${extract.slice(0, 260)}`;
    }
  } catch {
    v = null;
  }
  cache.set(key, { at: Date.now(), v });
  return v;
}
