/* Looking things up online, for prices, news, scores and anything he doesn't know. Adapted from Nexus AI's search services
   (tavilySearch.ts: Tavily's keyless mode or a free key; webSearchEngine.ts: DuckDuckGo and Wikipedia without keys), plus
   Bing's RSS results and news, which need no key and carry a date for each result. Providers are tried in order until one
   answers; results are cached 20 minutes. EVERY result keeps its date (or "undated"), so he always says how recent a
   price or a score is ("as of Nov 22"). Only the search words leave the Mac, never the conversation. */
import fs from 'node:fs';
import path from 'node:path';
import { HOME, log } from '../../../config.ts';

export interface Result { title: string; snippet: string; url: string; source: string; date: string | null; provider: string }

export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const cache = new Map<string, { at: number; r: Result[] }>();
const CACHE_MS = 20 * 60000;
const decode = (s: string): string => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_m, n: string) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
const host = (u: string): string => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const isoDay = (d: string | null | undefined): string | null => { if (!d) return null; const t = Date.parse(d); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null; };

export async function getText(url: string, opt: { timeout?: number; headers?: Record<string, string>; method?: string; body?: string } = {}): Promise<string | null> {
  try { const r = await fetch(url, { method: opt.method || 'GET', headers: { 'user-agent': UA, 'accept-language': 'en-CA,fr-CA;q=0.8', ...(opt.headers || {}) }, body: opt.body, signal: AbortSignal.timeout(opt.timeout || 8000) }); return r.ok ? await r.text() : null; } catch { return null; }
}
export async function getJson<T>(url: string, timeout = 8000): Promise<T | null> { const t = await getText(url, { timeout, headers: { accept: 'application/json' } }); if (!t) return null; try { return JSON.parse(t) as T; } catch { return null; } }

/* ---------- providers ---------- */
function tavilyKey(): string | null {
  if (process.env.TAVILY_API_KEY) return process.env.TAVILY_API_KEY;
  try { const c = JSON.parse(fs.readFileSync(path.join(HOME, 'config.json'), 'utf8')) as { tavilyKey?: string }; if (c.tavilyKey) return c.tavilyKey; } catch { /* no config */ }
  return null;
}
let tavilyOffUntil = 0;
async function tavily(q: string, n: number, recent: boolean): Promise<Result[]> {
  if (Date.now() < tavilyOffUntil) return [];
  const key = tavilyKey(); const headers: Record<string, string> = { 'Content-Type': 'application/json', accept: 'application/json' };
  if (key) headers.Authorization = 'Bearer ' + key; else headers['X-Tavily-Access-Mode'] = 'keyless';
  try {
    const r = await fetch('https://api.tavily.com/search', { method: 'POST', headers, body: JSON.stringify({ query: q.slice(0, 380), max_results: Math.min(8, Math.max(3, n)), search_depth: 'basic', include_answer: false, ...(recent ? { time_range: 'month' } : {}) }), signal: AbortSignal.timeout(9000) });
    if (!r.ok) { tavilyOffUntil = Date.now() + (r.status === 429 ? 5 * 60000 : 30 * 60000); return []; }
    const j = await r.json() as { results?: Array<{ title?: string; content?: string; url?: string; published_date?: string }> };
    return (j.results || []).slice(0, n).map((x) => ({ title: decode(x.title || ''), snippet: decode(x.content || '').slice(0, 500), url: x.url || '', source: host(x.url || ''), date: isoDay(x.published_date), provider: 'tavily' }));
  } catch { tavilyOffUntil = Date.now() + 10 * 60000; return []; }
}
function rssItems(xml: string, provider: string, n: number): Result[] {
  const out: Result[] = [];
  for (const it of xml.match(/<item>[\s\S]*?<\/item>/g) || []) {
    const g = (tag: string): string => (new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>').exec(it) || [])[1] || '';
    const url = decode(g('link')); out.push({ title: decode(g('title')), snippet: decode(g('description')).slice(0, 500), url, source: decode(g('News:Source')) || host(url), date: isoDay(decode(g('pubDate'))), provider });
    if (out.length >= n) break;
  }
  return out;
}
async function bing(q: string, n: number, lang: 'en' | 'fr'): Promise<Result[]> {
  const xml = await getText('https://www.bing.com/search?format=rss&q=' + encodeURIComponent(q) + '&setlang=' + (lang === 'fr' ? 'fr-CA' : 'en-CA') + '&cc=CA');
  return xml ? rssItems(xml, 'bing', n) : [];
}
async function bingNews(q: string, n: number, lang: 'en' | 'fr'): Promise<Result[]> {
  const xml = await getText('https://www.bing.com/news/search?format=rss&q=' + encodeURIComponent(q) + '&setlang=' + (lang === 'fr' ? 'fr-CA' : 'en-CA') + '&cc=CA');
  return xml ? rssItems(xml, 'bing-news', n) : [];
}
async function duck(q: string, n: number): Promise<Result[]> {
  const html = await getText('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q)); if (!html) return [];
  const out: Result[] = []; const re = /class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g; let m;
  while ((m = re.exec(html)) && out.length < n) { let url = decode(m[1]); const u = /uddg=([^&]+)/.exec(url); if (u) url = decodeURIComponent(u[1]); out.push({ title: decode(m[2]), snippet: decode(m[3]), url, source: host(url), date: null, provider: 'duckduckgo' }); }
  return out;
}
export async function wikipedia(q: string, lang: 'en' | 'fr' = 'en'): Promise<Result[]> {
  const s = await getJson<{ query?: { search?: Array<{ title: string }> } }>('https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&srlimit=1&format=json&srsearch=' + encodeURIComponent(q));
  const title = s && s.query && s.query.search && s.query.search[0] && s.query.search[0].title; if (!title) return [];
  const j = await getJson<{ title?: string; extract?: string; timestamp?: string; content_urls?: { desktop?: { page?: string } } }>('https://' + lang + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')));
  if (!j || !j.extract) return [];
  return [{ title: j.title || title, snippet: j.extract.slice(0, 900), url: (j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || '', source: 'Wikipedia', date: isoDay(j.timestamp), provider: 'wikipedia' }];
}

export interface SearchOptions { n?: number; lang?: 'en' | 'fr'; news?: boolean; recent?: boolean }
/** the web, the first provider that answers; news first when it's about what's happening */
/** a texted question → what a search engine understands ("how much is gas in montreal rn" → "gas price montreal today";
 *  Bing's feed answered the raw one with the dictionary entry for "much") */
export function searchQuery(q: string): string {
  let t = ' ' + String(q || '').toLowerCase().replace(/[?!.,]+/g, ' ') + ' ';
  const price = /\b(how much|price|prices|cost|combien|prix)\b/.test(t);
  t = t.replace(/\b(how much (?:is|are|does|do|for)?|what(?:'s| is| are)? the price of|what(?:'s| is)|combien (?:co[uû]te|coûtent|vaut|est)?|c'est combien)\b/g, ' ');
  t = t.replace(/\b(rn|tn|atm|u|ur|lol|lmao|bro|bruh|fr|ngl|tbh|pls|plz|yo|hey|man|dude|right now|asti|tabarnak|genre|tsé)\b/g, (w) => (w === 'rn' || w === 'right now' || w === 'atm' ? ' today ' : ' '));
  t = t.replace(/^\s*(?:is it true that|is it true|did you hear|did u hear|est-ce que c'est vrai que|c'est vrai que)\b/, ' ');
  t = t.replace(/\b(in|at|the|a|an|of|is|are|en|au|le|la|les|du|de|un|une|des)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (price && !/\b(price|prix)\b/.test(t)) t = t.replace(/^(\S+(?:\s\S+)?)/, '$1 price');
  return t || String(q || '').trim();
}

export async function search(q0: string, o: SearchOptions = {}): Promise<Result[]> {
  const q = searchQuery(q0);
  const n = o.n || 5, lang = o.lang || 'en'; const key = [q.toLowerCase().trim(), n, lang, o.news ? 'n' : ''].join('|');
  const hit = cache.get(key); if (hit && Date.now() - hit.at < CACHE_MS) return hit.r;
  let r: Result[] = [];
  const tries: Array<() => Promise<Result[]>> = o.news ? [() => bingNews(q, n, lang), () => tavily(q, n, true), () => bing(q, n, lang)] : [() => tavily(q, n, !!o.recent), () => bing(q, n, lang), () => duck(q, n)];
  for (const t of tries) { r = (await t()).filter((x) => x.title || x.snippet); if (r.length) break; }
  if (!r.length) r = await wikipedia(q, lang);
  if (!r.length) log('web search: nothing found (every provider)'); else { if (cache.size > 300) cache.delete(cache.keys().next().value!); cache.set(key, { at: Date.now(), r }); }
  return r;
}

/** results as dated lines for his notes */
export function asNotes(rs: Result[], max = 5): string {
  return rs.slice(0, max).map((x) => '- ' + (x.date ? '[' + x.date + '] ' : '[undated] ') + x.title + (x.source ? ' (' + x.source + ')' : '') + ': ' + x.snippet.slice(0, 280)).join('\n');
}
