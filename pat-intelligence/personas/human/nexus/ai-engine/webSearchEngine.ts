import { AISettings, KnowledgeItem, WebSearchResult } from '../types';
import { processForSearch, BM25Engine } from './bm25Engine';
import { isCasseurtMention, detectUserInsult } from './swearEngine';
import { postToDiscordLog } from './discordLogWebhook';
import { isLiveSearchAvailable, isTrustedDomain, searchTavilyDirect } from './tavilySearch';

/**
 * Autonomous Zero-API-Key Web Search Engine
 *
 * Implements real live web searching across Google Web, DuckDuckGo, and Wikipedia
 * without requiring any paid Google Custom Search SDKs, API keys, or external AI models.
 * Unlimited queries, infinite quota, 100% free and client/server executable.
 */

// Helper to sanitize HTML tags and decode entities
export function stripHtmlTags(html: string): string {
  if (!html) return '';
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&#x2F;/g, '/')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cleans conversational noise from user prompts to generate crisp search keywords
 * e.g. "can you search on google who won the 2024 champions league?" -> "who won the 2024 champions league"
 */
export function extractSearchQuery(prompt: string): string {
  let cleaned = prompt.trim();

  // Leading punctuation left behind by the Discord bot stripping its own mention/wake token
  // ("Nexus, what is he on about" arrives here as ", what is he on about" or "what is he on
  // about"). Drop it so the prefix patterns below can anchor.
  cleaned = cleaned.replace(/^[\s,;:–—-]+/, '').trim();

  // ALWAYS-SAFE prefixes — pure conversational scaffolding / explicit search commands whose
  // removal can never destroy the meaning of the query. Stripped unconditionally.
  const safePrefixes = [
    /^(?:can you|can u|could you|could u|please|hey|yo|bro|nexus|dude)[\s,]+/i,
    // "can u send me Donald Tusk?" left "send me Donald Tusk" — filler verbs like this dilute a
    // short entity-name query with noise words that outweigh the actual name in a keyword search,
    // which is exactly the kind of query that most needs its real subject isolated cleanly.
    /^(?:send me|give me|show me|pull up|find me)\s+/i,
    // "search on google for X" AND bare "search on google X" (no "for") both need their own
    // alternative — the module doc's own example, "can you search on google who won the 2024
    // champions league?", has no "for" in it and fell through every alternative unmatched,
    // leaving "search on google" stuck on the front of the query sent to the search engines.
    /^(?:search on google for|search on google|search google for|google search for|search google|search for|look up on google|look up|google)\s+/i,
    /^(?:tell me about|tell me who|tell me what|tell me when|tell me where|tell me how|tell me why)\s+/i,
    /^(?:what is the latest on|what's the latest on|what do you know about)\s+/i,
    /^(?:do you know|can you find|find out|give me info on|give me information about)\s+/i,
    /^(?:i told him|i asked|someone asked|tell me)\s+/i,
  ];

  for (const prefix of safePrefixes) {
    cleaned = cleaned.replace(prefix, '').trim();
  }

  // INTERROGATIVE prefixes ("what is", "who is") — only worth stripping when what's left is a
  // real entity/topic ("what is the boiling point of mercury" -> "boiling point of mercury").
  // For an idiom or a pronoun-subject question ("what is he on about", "what's up with that")
  // stripping it leaves a meaningless fragment that Google 429s on (reported live:
  // "Nexus, what is he on about" -> searched as "he on about"). So only strip when the
  // remainder still has 3+ words AND doesn't start with a pronoun/preposition — otherwise keep
  // the whole question, exactly as Patrick asked ("je veux que tout au complet soit envoyé").
  const interrogativePrefix = /^(?:what is|whats|what's|who\s+is|who\s+was|whos|who's)\s+/i;
  const withoutInterrogative = cleaned.replace(interrogativePrefix, '').trim();
  const remWords = withoutInterrogative.split(/\s+/);
  const startsWeak = /^(?:he|she|it|they|them|him|her|that|this|those|these|on|about|up|with|of|for|to|in)\b/i.test(
    withoutInterrogative
  );
  if (withoutInterrogative !== cleaned && remWords.length >= 3 && !startsWeak) {
    cleaned = withoutInterrogative;
  }

  // Clean conversational profanities/fillers embedded inside search questions
  // e.g., "what the hell happened" -> "what happened", "what the fuck is" -> "what is"
  cleaned = cleaned
    .replace(/\b(?:what|who|where|when|why|how)\s+the\s+(?:hell|fuck|shit|heck)\b/gi, (match) => {
      return match.split(/\s+/)[0];
    })
    .replace(/\b(?:the\s+fuck|the\s+hell|fucking|damn|ass|kurwa)\b/gi, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned || prompt.trim();
}

/**
 * 1. Google Web Search (Direct HTML Scraping - 0 API Keys, 0 Paid SDKs, Infinite Quota)
 */
export async function searchGoogleDirect(query: string, maxResults: number = 5): Promise<WebSearchResult[]> {
  try {
    const encodedQuery = encodeURIComponent(query);
    const searchUrl = `https://www.google.com/search?q=${encodedQuery}&hl=en&gl=us&num=${Math.max(maxResults * 2, 8)}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    const response = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const msg = `[Google Search] HTTP ${response.status} returned for query "${query}"`;
      console.warn(msg);
      postToDiscordLog(msg, 'warn');
      return [];
    }

    const html = await response.text();
    const results: WebSearchResult[] = [];

    // 0. Extract Google Featured Snippet / AI Overview / Direct Answer Box if present
    const featuredSnippetRegexes = [
      /<div[^>]*class="[^"]*(?:hgKElc|IZ6rdc|LGOjhe|kno-rdesc|Z0LcW|O5uR6d|yXK7lf)[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
      /<div[^>]*data-attrid="wa:\/description"[^>]*>([\s\S]*?)<\/div>/i,
      /<div[^>]*class="[^"]*(?:BNeawe iBp4fe AP7Wnd|BNeawe s3v9rd AP7Wnd)[^"]*"[^>]*>([\s\S]*?)<\/div>/i,
      /<span[^>]*class="[^"]*(?:hgKElc|aCOpRe)[^"]*"[^>]*>([\s\S]*?)<\/span>/i,
    ];

    for (const fsRegex of featuredSnippetRegexes) {
      const fsMatch = html.match(fsRegex);
      if (fsMatch) {
        const directText = stripHtmlTags(fsMatch[1]);
        if (directText && directText.length > 25) {
          results.push({
            title: `Google Direct Answer / Overview: ${query}`,
            url: `https://www.google.com/search?q=${encodedQuery}`,
            snippet: directText,
            source: 'google',
            domain: 'google.com (Quick Answer / AI Overview)',
          });
          break;
        }
      }
    }

    // Parse Google Organic Result blocks
    // Google structures results inside <div class="g"> or <div> containing <h3> and <a>
    const blockRegex = /<div class="g"[^>]*>([\s\S]*?)<\/div>(?=(?:<div class="g"|<\/div>\s*<\/div>\s*<div id="foot))/gi;
    let blockMatch;

    while ((blockMatch = blockRegex.exec(html)) !== null && results.length < maxResults) {
      const blockHtml = blockMatch[1];

      // Extract Link & Title: <a href="https://..." ...><h3 ...>Title</h3></a>
      const linkMatch = blockHtml.match(/<a\s+(?:[^>]*?\s+)?href=["'](https?:\/\/[^"'>]+)["'][^>]*>[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (linkMatch) {
        const rawUrl = linkMatch[1];
        const rawTitle = linkMatch[2];

        // Skip internal google links
        if (rawUrl.includes('google.com') || rawUrl.includes('webcache.googleusercontent.com')) {
          continue;
        }

        const title = stripHtmlTags(rawTitle);
        if (!title) continue;

        // Extract Snippet
        let snippet = '';
        const snippetMatch =
          blockHtml.match(/<div[^>]*class="[^"]*(?:VwiC3b|yXK7lf|MUxGbd|aCOpRe)[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ||
          blockHtml.match(/<span[^>]*class="[^"]*(?:aCOpRe|hgKElc)[^"]*"[^>]*>([\s\S]*?)<\/span>/i);

        if (snippetMatch) {
          snippet = stripHtmlTags(snippetMatch[1]);
        } else {
          // Fallback: extract text after h3
          const afterH3 = blockHtml.split(/<\/h3>/i)[1] || '';
          snippet = stripHtmlTags(afterH3).slice(0, 240);
        }

        let domain = '';
        try {
          domain = new URL(rawUrl).hostname.replace(/^www\./, '');
        } catch {
          domain = 'web';
        }

        if (snippet.length > 20) {
          results.push({
            title,
            url: rawUrl,
            snippet,
            source: 'google',
            domain,
          });
        }
      }
    }

    // Fallback: if block regex missed due to layout changes, extract via general <h3> and <a> patterns
    if (results.length === 0) {
      const genericH3Regex = /<a\s+href="\/url\?q=(https?:\/\/[^"&]+)&amp;[^"]*"[^>]*>[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>[\s\S]*?<div[^>]*>([\s\S]*?)<\/div>/gi;
      let gMatch;
      while ((gMatch = genericH3Regex.exec(html)) !== null && results.length < maxResults) {
        const rawUrl = decodeURIComponent(gMatch[1]);
        const title = stripHtmlTags(gMatch[2]);
        const snippet = stripHtmlTags(gMatch[3]);
        if (title && snippet && !rawUrl.includes('google.com')) {
          let domain = '';
          try {
            domain = new URL(rawUrl).hostname.replace(/^www\./, '');
          } catch {
            domain = 'web';
          }
          results.push({
            title,
            url: rawUrl,
            snippet: snippet.slice(0, 260),
            source: 'google',
            domain,
          });
        }
      }
    }

    return results;
  } catch (err: any) {
    console.warn('[Google Search] Failed:', err?.message || err);
    postToDiscordLog(`[Google Search] Failed: ${err?.message || err}`, 'warn');
    return [];
  }
}

/**
 * 2. DuckDuckGo HTML / Lite Search (Fast, direct, 0 API key fallback)
 */
export async function searchDuckDuckGoDirect(query: string, maxResults: number = 5): Promise<WebSearchResult[]> {
  try {
    const encoded = encodeURIComponent(query);
    const url = `https://html.duckduckgo.com/html/?q=${encoded}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timeoutId);

    if (!resp.ok) return [];

    const html = await resp.text();
    const results: WebSearchResult[] = [];

    // Parse DuckDuckGo result blocks
    const resultBlockRegex = /<div class="result\s+results_links[^>]*>([\s\S]*?)<\/div>\s*<\/div>/gi;
    let match;

    while ((match = resultBlockRegex.exec(html)) !== null && results.length < maxResults) {
      const block = match[1];

      // Extract title and URL
      // Attribute order on the DDG-served anchor is `<a rel="nofollow" class="result__a" href="...">`,
      // not class-then-href — a regex anchored on "<a class=..." right after "<a " never matched a
      // single real result, silently dropping every DuckDuckGo response.
      const titleMatch = block.match(/<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i);
      const snippetMatch = block.match(/<a class="result__snippet"[^>]*>([\s\S]*?)<\/a>/i);

      if (titleMatch) {
        let rawUrl = titleMatch[1];
        // Decode DuckDuckGo redirect URL
        if (rawUrl.includes('uddg=')) {
          const uMatch = rawUrl.match(/uddg=([^&]+)/);
          if (uMatch) {
            rawUrl = decodeURIComponent(uMatch[1]);
          }
        }

        const title = stripHtmlTags(titleMatch[2]);
        // Some DDG result types (list-page/disambiguation-style results in particular) simply
        // don't render a result__snippet element at all — requiring one to be non-empty silently
        // dropped an otherwise perfectly good title+URL match entirely, sometimes discarding the
        // single most relevant result on the page.
        const snippet = snippetMatch ? stripHtmlTags(snippetMatch[1]) : '';

        if (title && rawUrl.startsWith('http')) {
          let domain = '';
          try {
            domain = new URL(rawUrl).hostname.replace(/^www\./, '');
          } catch {
            domain = 'duckduckgo';
          }

          results.push({
            title,
            url: rawUrl,
            snippet,
            source: 'duckduckgo',
            domain,
          });
        }
      }
    }

    return results;
  } catch (err: any) {
    console.warn('[DuckDuckGo Search] Failed:', err?.message || err);
    postToDiscordLog(`[DuckDuckGo Search] Failed: ${err?.message || err}`, 'warn');
    return [];
  }
}

/**
 * 3. Wikipedia Knowledge Search (Direct open encyclopedia API - 0 keys, infinite quota)
 */
// Wikipedia search works best on the topic's keywords, not the whole question — "who won the 2026
// world cup" ranked the Group A/B pages above the final; "what happened with the louvre heist"
// found Lupin (TV series) instead of "2025 Louvre heist" (which "louvre heist" finds first).
const WIKI_QUESTION_SCAFFOLD_RE =
  /^(?:(?:hey|yo|ok(?:ay)?|so|bro|nexus)[\s,]+)*(?:(?:do|does|did|can|could)\s+(?:you|u)\s+(?:know|tell\s+me|explain)\s+)?(?:what\s+happened\s+(?:with|to|at|in|during)|what(?:'?s|\s+is|\s+are|\s+was|\s+were)|who(?:'?s|\s+is|\s+are|\s+was|\s+were)|who\s+won|who\s+invented|who\s+made|who\s+owns|when\s+(?:is|was|did|does)|where\s+(?:is|was|are)|how\s+(?:much|many|old|tall|big)\s+(?:is|are|was|does|did)?|tell\s+me\s+about|explain|give\s+me\s+info\s+(?:on|about))\s+/i;
export function buildWikipediaQuery(query: string): string {
  const cleaned = query
    .trim()
    .replace(/[?!.]+$/, '')
    .replace(WIKI_QUESTION_SCAFFOLD_RE, '')
    .replace(/^(?:the|a|an)\s+/i, '')
    // "whats the latest on gta 6" -> "gta 6" (searching "latest on gta 6" found nothing useful)
    .replace(/^(?:any\s+)?(?:latest|newest|recent)?\s*(?:news|updates?|info)?\s*(?:on|about|for|with)\s+/i, '')
    .replace(/^(?:latest|news)\s+/i, '')
    .replace(/\s+(?:today|now|right now|currently|rn|lately|these days)$/i, '')
    .trim();
  return cleaned.length >= 3 ? cleaned : query;
}

// Intro sections (everything above the first heading) — the summary endpoint only returned the
// first paragraph, which often isn't where the answer is: "Mark Carney is the current prime
// minister of Canada" and "Spain won the final against defending champion Argentina 1–0" both sit
// further down their article's intro. One batched request for all titles instead of one per hit.
const WIKI_INTRO_MAX_CHARS = 2500;

// Wikimedia's bot policy wants a User-Agent that names the tool and a way to reach its owner. The
// old generic "CustomNexusAI/2.0 (Autonomous Cognitive Agent...)" got HTTP 429 after ~8 quick
// requests (measured 2026-09-30: 8x 200 then 429s), so a busy channel — plus the learning worker's
// own verification searches — silently lost web answers. With this one: 14/14 in the same burst.
const WIKI_USER_AGENT = 'PatIntelligence/1.0 (personal project)';

// Short cache: the same question gets asked by several people in a row, and the learning worker
// re-verifies facts the chat just searched. Also stops hammering Wikipedia after a 429.
const WIKI_CACHE_MS = 10 * 60 * 1000;
const wikiCache = new Map<string, { at: number; results: WebSearchResult[] }>();
let wikiBackoffUntil = 0;

export async function searchWikipediaKnowledge(query: string, maxResults: number = 3): Promise<WebSearchResult[]> {
  const cacheKey = `${buildWikipediaQuery(query).toLowerCase()}|${maxResults}`;
  const cached = wikiCache.get(cacheKey);
  if (cached && Date.now() - cached.at < WIKI_CACHE_MS) return cached.results;
  if (Date.now() < wikiBackoffUntil) return [];
  const results = await searchWikipediaUncached(query, maxResults);
  if (results.length > 0) {
    wikiCache.set(cacheKey, { at: Date.now(), results });
    if (wikiCache.size > 300) wikiCache.delete(wikiCache.keys().next().value!);
  }
  return results;
}

async function searchWikipediaUncached(query: string, maxResults: number): Promise<WebSearchResult[]> {
  try {
    const wikiQuery = buildWikipediaQuery(query);
    const searchApiUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      wikiQuery
    )}&utf8=&format=json&origin=*&srlimit=${maxResults}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);
    const headers = { 'User-Agent': WIKI_USER_AGENT, Accept: 'application/json' };

    const resp = await fetch(searchApiUrl, { signal: controller.signal, headers });
    if (!resp.ok) {
      clearTimeout(timeoutId);
      if (resp.status === 429) {
        const retryAfter = Number(resp.headers.get('retry-after'));
        wikiBackoffUntil = Date.now() + (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 30_000);
        console.warn('[Wikipedia Search] rate-limited (429) — backing off');
      }
      return [];
    }
    const data = await resp.json();
    const searchItems: any[] = (data?.query?.search || []).slice(0, maxResults);
    if (searchItems.length === 0) {
      clearTimeout(timeoutId);
      return [];
    }

    const intros = new Map<string, string>();
    try {
      const titles = searchItems.map((i) => i.title).join('|');
      const introResp = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&redirects=1&format=json&origin=*&titles=${encodeURIComponent(titles)}`,
        { signal: controller.signal, headers }
      );
      if (introResp.ok) {
        const introData = await introResp.json();
        for (const page of Object.values<any>(introData?.query?.pages || {})) {
          if (page?.title && page?.extract) intros.set(page.title, String(page.extract).slice(0, WIKI_INTRO_MAX_CHARS));
        }
        for (const r of introData?.query?.redirects || []) {
          if (intros.has(r.to)) intros.set(r.from, intros.get(r.to)!);
        }
      }
    } catch {
      // Snippet-only results are still better than nothing.
    }
    clearTimeout(timeoutId);

    return searchItems.map((item: any): WebSearchResult => {
      const title = item.title;
      return {
        title: `${title} (Wikipedia)`,
        url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`,
        snippet: intros.get(title) || stripHtmlTags(item.snippet || ''),
        source: 'wikipedia',
        domain: 'wikipedia.org',
      };
    });
  } catch (err: any) {
    console.warn('[Wikipedia Search] Failed:', err?.message || err);
    postToDiscordLog(`[Wikipedia Search] Failed: ${err?.message || err}`, 'warn');
    return [];
  }
}

// Short-lived cache so a burst of near-identical questions (common in a busy Discord channel)
// doesn't re-scrape Google/DuckDuckGo/Wikipedia for the same query within a few minutes.
const SEARCH_CACHE_TTL_MS = 3 * 60 * 1000;
// Words that mean the answer changes with time — Tavily is asked for the last month only.
const RECENCY_CUE_RE = /\b(?:latest|news|today|tonight|yesterday|this\s+(?:week|month)|right\s+now|currently|breaking|recent(?:ly)?|just\s+(?:announced|released)|price|score)\b/i;
const searchResultCache = new Map<string, { expiresAt: number; value: UnifiedSearchResponse }>();

function normalizeTitleForDedup(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s*[-|–—]\s*(?:wikipedia|the free encyclopedia).*$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface UnifiedSearchResponse {
  query: string;
  results: WebSearchResult[];
  totalSources: number;
  engineUsed: string;
}

/**
 * Unified Live Web Search Orchestrator
 * Queries Google, DuckDuckGo, and Wikipedia concurrently, merges & deduplicates,
 * and returns ranked results without touching external AI APIs or paid SDKs.
 */
export async function executeUnifiedWebSearch(
  rawPrompt: string,
  options: {
    limit?: number;
    provider?: 'all' | 'google' | 'duckduckgo' | 'wikipedia' | 'tavily';
    includeWikipedia?: boolean;
    // Only keep results from sources good enough to verify a fact against (Wikipedia, major news,
    // .gov/.edu...). The learning system uses this — a random website ranking well must not be able
    // to make Nexus learn something.
    trustedOnly?: boolean;
    // 'learning' searches draw on a small reserved share of the live-search budget.
    purpose?: 'chat' | 'learning';
  } = {}
): Promise<UnifiedSearchResponse> {
  const query = extractSearchQuery(rawPrompt);
  const limit = options.limit || 5;
  const provider = options.provider || 'all';
  const liveOn = await isLiveSearchAvailable();

  const cacheKey = `${provider}::${limit}::${options.trustedOnly ? 'trusted' : 'any'}::${liveOn ? 'l' : 'nl'}::${query.toLowerCase()}`;
  const cached = searchResultCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const promises: Promise<WebSearchResult[]>[] = [];

  // Tavily is the real search engine (keyless, no account); Google/DuckDuckGo block automated
  // requests and return nothing, so while live search is available they're skipped instead of
  // adding a wasted round trip.
  if ((provider === 'tavily' || provider === 'all') && liveOn) {
    promises.push(searchTavilyDirect(query, limit, { purpose: options.purpose, recent: RECENCY_CUE_RE.test(query) }));
  }
  if ((provider === 'google' || provider === 'all') && !(provider === 'all' && liveOn)) {
    promises.push(searchGoogleDirect(query, limit));
  }
  if ((provider === 'duckduckgo' || provider === 'all') && !(provider === 'all' && liveOn)) {
    promises.push(searchDuckDuckGoDirect(query, limit));
  }
  if (provider === 'wikipedia' || provider === 'all' || options.includeWikipedia) {
    promises.push(searchWikipediaKnowledge(query, 3));
  }

  const settled = await Promise.allSettled(promises);
  const allResults: WebSearchResult[] = [];
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();

  for (const s of settled) {
    if (s.status === 'fulfilled' && Array.isArray(s.value)) {
      for (const item of s.value) {
        const cleanUrl = item.url.replace(/[?#].*$/, '').toLowerCase();
        const normalizedTitle = normalizeTitleForDedup(item.title);
        // Skip exact URL repeats and near-duplicate titles (different engines frequently
        // surface the same page via different URLs — e.g. with/without a trailing slash,
        // a mobile subdomain, or a tracking-parameter variant that the URL-only check misses).
        if (
          !seenUrls.has(cleanUrl) &&
          !(normalizedTitle && seenTitles.has(normalizedTitle)) &&
          item.snippet &&
          item.title
        ) {
          seenUrls.add(cleanUrl);
          if (normalizedTitle) seenTitles.add(normalizedTitle);
          allResults.push(item);
        }
      }
    }
  }

  // Score relevance of search results against query terms
  const queryTerms = processForSearch(query);
  const visible = options.trustedOnly ? allResults.filter((r) => r.source === 'wikipedia' || isTrustedDomain(r.domain)) : allResults;
  const scored = visible.map((r) => {
    let score = 1.0;
    const lowerTitle = r.title.toLowerCase();
    const lowerSnippet = r.snippet.toLowerCase();

    for (const term of queryTerms) {
      if (lowerTitle.includes(term)) score += 2.5;
      if (lowerSnippet.includes(term)) score += 1.2;
    }

    // Boost Wikipedia and trusted sources for factual accuracy
    if (r.source === 'wikipedia') score += 1.5;
    if (r.domain?.includes('.gov') || r.domain?.includes('.edu') || r.domain?.includes('.org')) score += 0.8;
    if (r.source !== 'wikipedia' && isTrustedDomain(r.domain)) score += 1.2;

    return { ...r, score };
  });

  scored.sort((a, b) => (b.score || 0) - (a.score || 0));
  const finalResults = scored.slice(0, limit);

  const response: UnifiedSearchResponse = {
    query,
    results: finalResults,
    totalSources: finalResults.length,
    engineUsed: provider === 'all' ? (liveOn ? 'Tavily + Wikipedia' : 'Google Web + DuckDuckGo + Wikipedia (Free Infinite Engine)') : provider,
  };

  // Only cache genuine hits — an empty result (e.g. a transient scrape failure) shouldn't be
  // remembered for 3 minutes and starve a retry that might actually succeed.
  if (finalResults.length > 0) {
    if (searchResultCache.size > 200) {
      const oldestKey = searchResultCache.keys().next().value;
      if (oldestKey) searchResultCache.delete(oldestKey);
    }
    searchResultCache.set(cacheKey, { expiresAt: Date.now() + SEARCH_CACHE_TTL_MS, value: response });
  }

  return response;
}

/**
 * Converts Web Search results into KnowledgeItems for the reasoning engine
 */
export function convertSearchResultsToKnowledgeItems(
  results: WebSearchResult[],
  query: string
): KnowledgeItem[] {
  return results.map((res, index) => {
    return {
      id: `web-search-${Date.now()}-${index}`,
      title: res.title,
      category: 'web-search',
      keywords: processForSearch(res.title + ' ' + query),
      content: `${res.snippet} (Source: ${res.domain || res.source} - ${res.url})`,
      createdAt: Date.now(),
    };
  });
}

export type WebSearchTriggerReason =
  | 'always'
  | 'meaning'
  | 'explicit'
  | 'current-events'
  | 'low-confidence-fallback'
  | false;

/**
 * Determines whether the user query should automatically trigger a live Google web search,
 * and why. Strictly prevents searching for conversational chit-chat (e.g. "how are you doing",
 * "what's up"), greetings, insults (e.g. "fuck you"), feelings, roasts, or math.
 * Triggers primarily for finding the meaning of something, explicit search requests, current
 * event lookups, or as a last-resort fallback when the local corpus has no confident match.
 * The returned reason is falsy when no search should happen, and truthy (a non-empty string)
 * otherwise, so `if (shouldTriggerLiveWebSearch(...))` still works as a plain boolean check.
 *
 * `matchedConfidence` must be a 0-1 confidence score (see reasoningEngine.ts's
 * assessCorpusConfidence/computeConfidence), NOT a raw BM25 score. Raw scores don't work here:
 * on a corpus this size, even irrelevant queries ("what does yeet mean", random gibberish) land
 * a top BM25 score of 4-8 against some unrelated document — the number reflects generic word
 * overlap, not whether the match is actually relevant, so a raw-score threshold never fires.
 */
export function shouldTriggerLiveWebSearch(
  query: string,
  settings?: AISettings,
  matchedConfidence?: number
): WebSearchTriggerReason {
  if (settings?.webSearchMode === 'disabled') return false;
  if (settings?.webSearchMode === 'always') return 'always';

  // Every "never search" pattern below is anchored to the start of the message ("^who...",
  // "^what..."), so simply addressing the bot by name first ("Nexus, who created you?") silently
  // defeats all of them — same bug class fixed alongside this in reasoningEngine.ts's
  // classifyBotMetaQuestion (stripVocativeAddress there); duplicated narrowly here rather than
  // shared to avoid a circular import between the two files.
  const q = query.toLowerCase().trim().replace(/^(?:hey|yo|ok(?:ay)?)?[\s,]*nexus[\s,!.:]+/i, '').trim();

  // 1. NEVER SEARCH: Insults, curses, and toxicity (handled directly by Discord crashout/roast engine)
  // Reuses swearEngine's detectUserInsult instead of maintaining a second, separately-drifting
  // insult list — this file used to have its own copy that (like swearEngine's) was missing bare
  // "fuck yourself" (only "go fuck yourself"), so telling the bot to fuck itself triggered a live
  // Google search for the word "fuck" instead of being recognized as hostility directed at it.
  // One list now, so a fix to either detection path can't silently miss the other.
  if (detectUserInsult(q)) return false;

  // 2. NEVER SEARCH: Conversational chit-chat, greetings, small-talk, and personal inquiries
  const isConversational =
    /^(?:yo|wassup|wazzup|what'?s\s*up|whats\s*up|what\s*up|sup|hey|hello|hi|howdy|good\s*(?:morning|afternoon|evening|night))\b/i.test(q) ||
    /(?:how\s+are\s+(?:you|u)|how\s+you\s+doing|how\s+u\s+doing|how'?s\s+it\s+going|hows\s+it\s+going|how\s+you\s+been|hru|wyd|what\s+are\s+you\s+doing|wym|wdym|what\s+do\s+you\s+mean)/i.test(q) ||
    // "who\s+made" widened to also accept the common informal/typo'd verb "maked" and "u" for
    // "you" — observed live, "who maked u" fell through this whole check (only the grammatically
    // correct "who made you" matched) and got searched verbatim, rate-limited by Google (429) for
    // a personal question about the bot with nothing on the web that could ever answer it.
    /^(?:who\s+are\s+you|what\s+are\s+you|what\s+is\s+your\s+name|who\s+(?:made|maked|created)\s+(?:you|u)|tell\s+me\s+about\s+yourself|are\s+you\s+real|are\s+you\s+an\s+ai|what\s+can\s+you\s+do|help\s+me)\b/i.test(q) ||
    /^(?:thanks|thank\s+you|thx|ty|appreciate\s+it|much\s+appreciated|bye|goodbye|cya|see\s+ya|see\s+you)\b/i.test(q) ||
    /^(?:lol|lmao|lmfao|haha|hahaha|xd|fr|fr\s+fr|no\s+cap|ong|facts|ok|okay|nice|cool)\b/i.test(q) ||
    /(?:tell\s+me\s+a\s+joke|make\s+me\s+laugh|roast\s+me|can\s+you\s+swear|say\s+fuck)\b/i.test(q) ||
    // Personal questions/banter directed AT the bot ("why are you here", "are you gay", "do you
    // like X", "you freak") aren't factual lookups — there's nothing on the web that answers them,
    // so a corpus miss here should fall through to a normal conversational reply, not a web search
    // for whatever topic word happens to be in the sentence (e.g. searching for the literal song
    // "Right Now" because someone asked "do you like the songs playing right now").
    // "why don't/doesn't you" mirrors reasoningEngine.ts's identical PERSONAL_QUESTION_REGEX fix —
    // observed live, "why don't you like Poland" was never covered here either (only the
    // affirmative "why do you" was).
    /^(?:why\s+are\s+(?:you|u)|why\s+do\s+(?:you|u)|why\s+don'?t\s+(?:you|u)|why\s+doesn'?t\s+(?:you|u)|are\s+(?:you|u))\b/i.test(q) ||
    // "do u" (not just "do you") — observed live: "do u like me" and "what do u think about X"
    // both slipped past this as literal search queries, rephrased as "Meaning of do u like me"
    // and rate-limited by Google (429) since neither is a real, searchable lookup — they're
    // personal opinion questions directed at the bot, same category as the "do you" case already
    // handled below, just in text-speak spelling.
    // "support" added after "do you support israel" got searched verbatim and rate-limited (429)
    // — an opinion/stance question about the bot, same as "do you think/believe", not a lookup.
    // "have"/"got"/"has" added after "do you have dih" and "you got any bitches" both got searched
    // verbatim and rate-limited (429) — a question about whether the BOT itself possesses
    // something, never a real lookup regardless of what the something is.
    // The subject slot allows one stutter/typo repeat ("do u u like X", observed live exactly this
    // way, breaking the plain single-word match) — `(?:you|u)` said twice, second optional.
    /\bdo\s+(?:you|u)(?:\s+(?:you|u))?\s+(?:like|love|hate|think|believe|even|support|agree\s+with|have|got|has)\b/i.test(q) ||
    /\b(?:you|u)\s+got\s+any\b/i.test(q) ||
    // "do u wanna/want to see/show/tell/hear smth/something" — teasing banter directed at the
    // bot ("do u wana see smth"), not a real information request. Observed live: got searched
    // verbatim and rate-limited (429) — nothing on the web answers "does the bot want to show you
    // something", the question isn't actually asking to look anything up at all.
    // "wana" (single n) is the exact informal spelling observed live alongside "wanna" — both
    // kept rather than assuming the double-n spelling is the only real-world variant.
    /\b(?:do\s+(?:you|u)\s+)?(?:wanna|wana|want\s+to)\s+(?:see|show|tell|hear)\s+(?:some\s?thing|smth|somethin)\b/i.test(q) ||
    // "how [long/big/small/thick] is your X" — a question about the bot's own body/attributes,
    // observed live as "how long is your dih", never a real factual lookup regardless of the noun.
    /\bhow\s+(?:long|big|small|thick|tall)\s+is\s+your\b/i.test(q) ||
    /\b(?:you|u)\s+(?:freak|weirdo|creep|dork|nerd|loser|goober)\b/i.test(q) ||
    // "can you [verb] [someone]" — a hypothetical/willingness question about the bot directed at
    // a specific person (a mention, a name, or "me"/"him"/"her"), not a real lookup. Observed live:
    // "can you fuck @M0Hammed" got searched verbatim and rate-limited (429). Generalized to any
    // verb rather than enumerating them (fuck/kiss/marry/fight/beat/...) — the whack-a-mole
    // pattern already caused repeat 429s several times this session for the exact same reason.
    /\bcan\s+(?:you|u)\s+\w+\s+(?:me\b|him\b|her\b|them\b|@\w+)/i.test(q) ||
    // "can I [verb] ... you/yo/ur/ya" — the "I" mirror of the above, same dead-end-for-search
    // category. Observed live: "can i nut in yo butt 😂" got searched verbatim and rate-limited
    // (429). Wider gap between verb and target than the "can you" case since these often have a
    // few words in between ("nut IN YO butt" vs. a direct object right after the verb).
    /\bcan\s+i\s+.{0,25}\b(?:you|u|yo|ur|ya)\b/i.test(q) ||
    // "can we [verb] together/with me" — the "we" mirror of "can you"/"can I" above, same
    // dead-end-for-search category. Observed live: "can we both fuck togheter" and "Meaning of ...
    // Can we fuck togehter? I have been waiting to ask you this" both got searched verbatim and
    // rate-limited (429).
    /\bcan\s+we\s+(?:both\s+)?\w+\s+(?:together|togheter|togehter|with\s+me)\b/i.test(q) ||
    // "should [he/she/they] go [verb] [himself/herself/themselves]" — a rhetorical remark about a
    // third party mentioned in conversation, not a factual lookup. Observed live: "should he go
    // fuck himslef" got searched verbatim and rate-limited (429).
    // "self" spelled loosely ("himslef") to tolerate the transposition typo observed live.
    /\bshould\s+(?:he|she|they|it)\s+go\s+\w+\s+(?:him|her|them|it)s(?:el|le)f\b/i.test(q) ||
    // "which hand ... goon(ing)" — a crude personal-preference question, never a real lookup
    // regardless of phrasing. Observed live: both "which hand do you goon with" and "which hand is
    // the best for gooning" got searched verbatim and DuckDuckGo-aborted.
    /\bwhich\s+hand\b.{0,20}\bgoon/i.test(q) ||
    // A bare "is/are X" fragment with nothing else — observed live as "is crazy" and
    // "is crashingout", both single trailing words with no article or subject noun. These are what
    // "nexus is crazy"/"you are crashingout" look like once the upstream Discord bot strips the
    // bot's own name/mention off the front before forwarding the message here, so by the time this
    // function sees it the subject is already gone and there's nothing left for the `^(?:nexus|
    // you|u)\s+(?:is|are)` pattern further below to match against. Narrowly scoped to EXACTLY
    // "is/are" plus one bare word (no article, no second content word) — a genuine factual
    // question ("is the earth flat", "is water wet") virtually always has more than one content
    // word after is/are, so this doesn't swallow real lookups.
    /^(?:is|are)\s+[a-ząćęłńóśźż]+[?!.]*$/i.test(q) ||
    // "can I [verb]" with no target at all — a broader permission/hypothetical question directed
    // at the bot ("can I set fire to an orphanage", "can I skip school"), not just the
    // targeted-at-someone case above. Google has no sensible answer to a permission question
    // shaped like this either way, so this only ever skips a wasted, nonsensical search — corpus
    // retrieval is untouched by this function and still runs normally. Observed live: both got
    // searched verbatim and rate-limited (429). Anchored to the start of the message so it doesn't
    // swallow "can I" appearing mid-sentence in an unrelated real question.
    /^can\s+i\s+\w/i.test(q) ||
    // "how to [crude/intimate activity] properly" — never a genuine factual lookup. There's no
    // encyclopedia answer to "how to goon properly" or "how to fuck with my girlfriend properly",
    // it's a request for the persona's own in-character take, same dead-end-for-search category
    // as the "can you"/"can I" cases above. Observed live: both got searched verbatim and
    // rate-limited (429). Generalized via a shared crude-verb list plus a "my [partner]" mention
    // rather than enumerating exact phrasings one report at a time.
    (/\bhow\s+(?:to|do\s+i|can\s+i)\b/i.test(q) &&
      /\b(?:properly|right|correctly|well)\b/i.test(q) &&
      (/\b(?:goon(?:ing)?|jerk(?:ing)?\s*off|edg(?:e|ing)|nut(?:ting)?|smash(?:ing)?|bang(?:ing)?|fuck(?:ing)?|screw(?:ing)?|eat(?:ing)?\s+(?:her|him)\s+out)\b/i.test(q) ||
        /\bmy\s+(?:girlfriend|boyfriend|wife|husband|girl|bae|partner|gf|bf)\b/i.test(q))) ||
    // "what does X have to do with Y" — a fixed English idiom that always means "why is X
    // relevant/being brought up", a meta-callout about the conversation itself, never a real
    // factual lookup. Observed live: "what does my question have to you being naked watching some
    // shitty series" (the user calling out an off-topic tangent in the bot's own prior reply) got
    // searched verbatim and rate-limited (429) — it starts with "what", so it passed the
    // looks-like-a-question gate below despite being pure rhetorical callback, not a question
    // about the world.
    // "you"/"u" variant also covers a dropped-word typo of the idiom ("what does X have to YOU"
    // instead of "have to do with you") — observed live exactly this way; the general "have to do
    // with ANYTHING" form below wouldn't have caught the typo'd version since "do with" was
    // missing entirely from the actual message.
    /\bwhat\s+(?:does|do|did)\s+.{0,60}\s+have\s+to\s+(?:do\s+with\s+)?(?:you|u)\b/i.test(q) ||
    /\bwhat\s+(?:does|do|did)\s+.{0,60}\s+have\s+to\s+do\s+with\b/i.test(q) ||
    // Polish opinion questions directed at the bot ("jak myślisz kto wygra..." = "what do you
    // think who'll win...", "co myślisz o..." = "what do you think about...") — same category as
    // the English "do you think" case above, just never had a Polish equivalent. Observed live:
    // one of these got rephrased into a literal (and unanswerable, it's not a real lookup) Google
    // search for "Meaning of jak myślisz kto wygra ligę mistrzów" and rate-limited (429).
    // "sądzisz" (a synonym of "myślisz", "you think") was never covered here — observed live,
    // "co sądzisz o gżegżółkach" got searched verbatim as "Meaning of co sądzisz o gżegżółkach"
    // and rate-limited (429). Mirrors reasoningEngine.ts's identical addition.
    /\b(?:jak|co)\s+(?:myślisz|sądzisz)\b/i.test(q) ||
    /\btwoim\s+zdaniem\b/i.test(q) ||
    // "czy lubisz X" (do you like X) is always a personal preference question directed at the
    // bot, for ANY X — there's never a real "meaning" lookup to do regardless of what X is. Kept
    // as an explicit list for the most common cases (also referenced by reasoningEngine.ts's
    // PERSONAL_QUESTION_REGEX_PL for routing, not just this search gate).
    // "ty" made optional in two slots — "czy ty działasz" (do you work/function) broke this
    // entirely since "ty" sits between "czy" and the verb, which neither this branch nor the
    // verb-ending fallback below allowed for. Observed live, searched verbatim as "Meaning of czy
    // ty działasz" and rate-limited (429). Mirrors reasoningEngine.ts's identical fix.
    /\b(?:czy\s+)?(?:ty\s+)?(?:nie\s+)?(?:ty\s+)?(?:lubisz|kochasz|nienawidzisz|chcesz|potrafisz|możesz|mozesz|oglądasz|ogladasz|mieszkasz|znasz|grasz)\b/i.test(q) ||
    // General fallback for the same class of question, covering every OTHER 2nd-person verb —
    // the explicit list above kept resurfacing new 429s one verb at a time as new phrasings got
    // reported live ("pójdziesz ze mną na ryby", "myjesz się ze swoim starym", "czy masz rodzinę",
    // "pracowałeś z epsteinem", "czy umiesz gadać po polsku" — 5 different verbs in a single batch
    // of reports, on top of the 7 already listed above). Polish 2nd-person-singular verbs are
    // grammatically regular here: present tense always ends "-sz" (masz, umiesz, pójdziesz,
    // myjesz...), past tense always ends "-łeś"/"-łaś" (pracowałeś, byłeś...) — matching the verb
    // ending directly, anchored to the start of the message (optionally after "czy"/"nie"), covers
    // every phrasing without having to enumerate verbs as they get reported one at a time. A
    // message that happens to start with an unrelated word ending in "-sz" is still just skipping
    // a live web search in favor of a normal local/LLM reply, not a hard failure either way, and a
    // handful of nouns share that ending (kosz, grosz) which is an acceptable false-positive rate
    // for a NEVER-SEARCH gate.
    // Trailing \b replaced with a negative lookahead — a code review caught that JS's \b is
    // ASCII-only and silently fails to assert a boundary right after a Polish diacritic (the same
    // defect already fixed elsewhere this session, e.g. swearEngine.ts's Polish insult list and
    // reasoningEngine.ts's REASSURANCE_REGEX_PL). Verified live: as originally written with a
    // trailing \b, this regex never matched ANY -łeś/-łaś past-tense verb (both end in "ś"),
    // including the exact "pracowałeś z epsteinem" example the comment above cites as the reason
    // this fallback exists — so every past-tense Polish question was silently still 429-ing.
    /^(?:czy\s+)?(?:ty\s+)?(?:nie\s+)?(?:ty\s+)?[a-ząćęłńóśźż]{2,}(?:sz|łeś|łaś)(?![a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ])/i.test(q) ||
    // "czy powiesz X" (will you say X) — a request for the bot to say/repeat something, not a
    // lookup. Observed live: "czy powiesz "Mommy 🤤"" got searched verbatim and rate-limited.
    /\bczy\s+powiesz\b/i.test(q) ||
    // Polish greetings/small-talk ("jak tam u ciebie" = "how's it going with you", "co tam" =
    // "what's up", "co nowego" = "what's new", "jak leci"/"jak się masz" = "how are you") — the
    // same "how are you"/"what's up" English carve-out above never had Polish coverage at all.
    // Observed live: "jak tam u ciebie" got searched verbatim as "Meaning of jak tam u ciebie" and
    // rate-limited (429) — this keeps surfacing one new Polish small-talk phrasing at a time, so
    // this covers the common variants together instead of patching them one report at a time.
    // "cześć" ends in "ć" — same ASCII-\b defect as above, fixed the same way; "czesc" (informal,
    // ASCII) was already fine and is the only spelling that was ever actually matching.
    /^(?:cześć|czesc|siema|siemka|hej|elo|witam)(?![a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ])/i.test(q) ||
    // "tam" isn't always present by the time this runs (something upstream strips it in some
    // paths) — observed live, "jak tam u ciebie?" reached this function as "jak u ciebie" and slid
    // past the "tam" requirement, triggering the exact same 429 this whole block exists to avoid.
    // "tam" is now optional everywhere it appears instead of assumed present.
    /\bjak\s+(?:tam\s+)?(?:u\s+ciebie|leci|się\s+masz|się\s+miewasz)\b/i.test(q) ||
    // "słychać" ends in "ć" — same defect; "slychac" (ASCII fallback spelling) was the only one
    // that ever matched despite "słychać" being the far more common, correctly-accented spelling.
    /\bco\s+(?:tam\s+)?(?:nowego|słychać|slychac|u\s+ciebie)(?![a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ])/i.test(q) ||
    /^co\s+tam\b/i.test(q) ||
    // "dziękuję" ends in "ę" — same defect; only the informal "dziekuje" spelling ever matched.
    /^(?:dzięki|dzieki|dziękuję|dziekuje|pa|do\s+zobaczenia|na\s+razie)(?![a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ])/i.test(q) ||
    // Meta-commentary/questions about the bot's own swearing, in Polish ("będzie pierdolił po
    // polsku czaisz" = "[it]'ll be swearing in Polish, you get it") — observed live, got searched
    // verbatim as "Meaning of będzie pierdolił po polsku czaisz" and rate-limited (429). There's
    // nothing to look up here, it's banter about the bot's own behavior, same category as the
    // English swearing-related chit-chat this file never had a Polish equivalent for. "pierdol"
    // covers every inflected form (pierdoli/pierdolił/pierdolisz/pierdolenie/...).
    /\bpierdol[a-ząćęłńóśźż]*\b.*\bpolsku\b|\bpolsku\b.*\bpierdol[a-ząćęłńóśźż]*\b/i.test(q) ||
    // Structural catch-all, not another one-off phrasing: this whole block's history is a long
    // list of "observed live: X got searched verbatim and rate-limited" fixes, each patching one
    // specific crude/rhetorical/directed remark at a time — a losing game against an unbounded
    // space of ways someone can phrase something aimed at a specific person. A message referencing
    // a Discord mention is never a real "look this up" request — a person isn't a topic Google can
    // define — so this fires regardless of the verb or phrasing around it. Observed live in server
    // logs: "how to touch @Bacon2" and a much more disturbing message naming another user both got
    // searched verbatim and rate-limited (429) despite neither being close to any pattern above.
    /<@!?\d+>|@[\w.]{2,32}\b/.test(query) ||
    // Same idea for a message that's a rhetorical callout/exclamation rather than a real question
    // — "who let you cuss", "who told you that" — no factual answer exists to look up, it's a
    // remark about the bot's own behavior. General on the verb so new phrasings of the same
    // rhetorical shape don't need their own regex each time they're reported.
    /^who\s+(?:let|told|said|allowed)\s+(?:you|u)\b/i.test(q) ||
    // "nexus is crazy" / "you're wild" / "u are insane" — a remark ABOUT the bot itself, addressed
    // by name or "you", never a real request to look up the adjective. Observed live: "nexus is
    // crazy" got treated as a request to define "crazy" and searched verbatim, rate-limited (429)
    // — worse, the corpus match it pulled ("Crazy Horse", "Crazy Frog") then got mangled by the
    // swear-substitution pass into "insane as fuck as hell Horse" since it read "crazy" as a plain
    // adjective rather than half of a proper noun. General on the adjective/verb so it doesn't need
    // a new pattern each time a different one gets reported the same way "are you X" already is.
    /^(?:nexus|you|u)\s+(?:is|are|'s)\s+\w+/i.test(q) ||
    /^you'?re\s+\w+/i.test(q) ||
    // French/Québécois — found in a full French-support review: "tu aimes le football?" (a
    // personal-preference question about the bot, the exact same shape as the English "do you
    // like X" case already covered above) had zero coverage and triggered a real
    // low-confidence-fallback search, the same 429-quota-burning bug already fixed many times
    // over for English. Covers greetings, personal preference/opinion questions, thanks/bye, and
    // identity/creator/contact questions — the same categories the English block above covers.
    /^(?:salut|bonjour|bonsoir|allo|coucou)\b/i.test(q) ||
    /(?:comment\s+(?:ça|ca)\s+va|comment\s+tu\s+vas|quoi\s+de\s+neuf|ça\s+va\s*\?|ca\s+va\s*\?)/i.test(q) ||
    /^(?:merci|merci\s+beaucoup|au\s+revoir|bye|salut\s*!?$)/i.test(q) ||
    /\btu\s+(?:aimes?|penses?|crois|préfères|preferes)\b/i.test(q) ||
    /\bqui\s+t'?a\s+(?:créé|cree|fait|programmé|programme)\b/i.test(q) ||
    /\b(?:quel\s+est\s+ton|c'?est\s+quoi\s+ton)\s+num[eé]ro\b/i.test(q) ||
    /\bcomment\s+tu\s+(?:fonctionnes?|marches?)\b/i.test(q) ||
    /\bt'?es\s+(?:une?\s+)?(?:ia|intelligence\s+artificielle|robot)\b/i.test(q);

  if (isConversational) return false;

  // 3. NEVER SEARCH: Math calculations, code requests, and Casseurt roasts
  if (/\d+\s*[+\-*/÷×^%]\s*\d+/.test(q) || q.startsWith('solve ') || q.startsWith('calculate ') || q.startsWith('compute ')) {
    return false;
  }
  // A "square/cube root/log of X" where X isn't a number at all — observed live, "what the square
  // root of a potato" got searched verbatim and rate-limited (429). Nothing on the web answers a
  // joke math question about a non-numeric noun; a genuine numeric one ("square root of 144") is
  // still perfectly answerable by the model itself without a search either way.
  if (/\b(?:square|cube)\s+root\s+of\s+(?!\d)[a-ząćęłńóśźż]+\b/i.test(q)) {
    return false;
  }
  if (isCasseurtMention(q)) {
    return false;
  }
  if (/^(?:write\s+(?:a\s+)?(?:python|javascript|typescript|rust|c\+\+|code|script|function)|implement\s+|code\s+a)\b/i.test(q)) {
    return false;
  }

  // 4. TRIGGER: Finding the MEANING or DEFINITION of something
  //
  // Unconditional until this fix — ANY "what does X mean/stand for" phrasing forced a live Google
  // search regardless of whether the local corpus already had a confident, correct answer.
  // Observed live: "what does CEO stand for" went straight to Google and answered with an
  // unrelated Wikipedia bio (a YouTuber who happened to also hold a "CEO" title once) even after
  // the corpus gained a correct, well-matched "CEO" acronym entry (BM25 score 52+ on a direct
  // test) — this trigger never gave the corpus a chance to be checked at all. Now only forces the
  // web search when the corpus doesn't already clear the same confidence floor
  // (CONFIDENCE_FLOOR in reasoningEngine.ts) used everywhere else confidence gates a decision —
  // undefined confidence (caller didn't pass one) still triggers the search, same as before.
  // "what does X mean" is covered, but not its equally-common contracted form "what's X mean" /
  // "whats X mean" — verified live, "what does rizz mean" correctly returned 'meaning' but "what's
  // rizz mean" returned false, and with no confidence score to fall back on, the query was silently
  // dropped with no search at all.
  const isMeaningSearch =
    /(?:what\s+is\s+the\s+meaning\s+of|what\s+does\s+.+\s+mean|what'?s\s+.+\s+mean|meaning\s+of|definition\s+of|define\s+|what\s+is\s+the\s+definition\s+of|what\s+does\s+.+\s+stand\s+for|what\s+means\s+|meaning\s+behind)/i.test(q);
  if (isMeaningSearch && (matchedConfidence === undefined || matchedConfidence < 0.5)) return 'meaning';

  // 5. TRIGGER: Explicit user requests to search Google or the web
  //
  // The bare "look\s+up\s+" and "google\s+" alternatives matched ANYWHERE in a message, including
  // idiomatic uses that have nothing to do with searching — verified live: "i look up to my older
  // brother a lot" and "i use google chrome for everything" both triggered a real, wasted web
  // search (webSearched: true) despite neither being a request to look anything up. Narrowed to
  // require an actual imperative/request shape — "look up X [for me]", "can/could you
  // google/search X", "go google X" — instead of the bare verb appearing anywhere in the sentence.
  const isExplicitSearch =
    /(?:search\s+(?:google|on\s+google|the\s+web)|google\s+search|look\s+up\s+on\s+google|find\s+info\s+on)\b/i.test(q) ||
    /^(?:can|could|will|would)\s+(?:you|u)\s+(?:google|search)\b/i.test(q) ||
    /^(?:please\s+)?(?:go\s+)?google\s+(?:it|this|that|up)\b/i.test(q) ||
    /\blook\s+up\s+.{2,60}(?:\s+for\s+me)?[?.!]?$/i.test(q) && !/\blook\s+up\s+to\b/i.test(q);
  if (isExplicitSearch) return 'explicit';

  // 6. TRIGGER: Specific real-time / current events, recent releases, sports finals, or live lookups
  //
  // This was a narrow list of specific hardcoded examples (literally "2024 ucl final",
  // "price of bitcoin") rather than general shapes — verified live: "who is the current president
  // of the united states" matched nothing here (no corpus confidence check even runs for
  // "current"-shaped questions the corpus can't win at by design) and got a genuine non-answer
  // ("the question isn't directly answered..."), and "is the queen of england still alive" was
  // answered confidently from static corpus content with zero web verification — the exact class
  // of question (a fact that can change after the corpus was written) this trigger exists for.
  // Added general "current X" / "is X still Y" / "latest version" shapes rather than more
  // hardcoded examples.
  const isCurrentEventOrLiveLookup =
    /(?:latest\s+news|breaking\s+news|what\s+happened\s+in|who\s+won\s+the\s+202|release\s+date\s+of|stock\s+price\s+of|price\s+of\s+bitcoin|weather\s+in|who\s+played\s+in|2024\s+ucl\s+final|2024\s+champions\s+league)/i.test(q) ||
    /\b(?:current|latest|newest)\s+(?:president|prime\s+minister|pm|ceo|king|queen|pope|leader|version|update|champion|record\s+holder)\b/i.test(q) ||
    // Bare "who is the CEO/president/leader of X" — no "current" qualifier at all. Observed live:
    // "who is the CEO of twitter" answered confidently from static parametric memory (Elon Musk,
    // correct as of the LLM's training data but not verified against anything live) and never
    // triggered a search, while the near-identical "who is the CURRENT ceo of X" already did.
    // These leadership-role questions are inherently time-sensitive regardless of whether the
    // asker bothers to say "current" — a CEO/president/PM can change at any time, so the absence
    // of that one qualifier word shouldn't be what decides whether this gets verified live.
    /\bwho(?:'?s|\s+is)\s+the\s+(?:president|prime\s+minister|pm|ceo|king|queen|pope|leader|governor|mayor|chairman|chairwoman|chairperson)\s+of\b/i.test(q) ||
    // "dead" deliberately excluded from this list — verified live, "is my phone battery dead"
    // false-positived on it (an object, not a person's mortality). "did X die" below covers the
    // mortality-check case more safely; a real "is a person still alive" question almost always
    // uses "still", which everyday object questions ("is my wifi still down") don't share often
    // enough to be worth excluding on their own.
    /\bis\s+.{2,40}\s+still\s+(?:alive|the\s+president|the\s+ceo|in\s+office|married)\b/i.test(q) ||
    /\bis\s+.{2,40}\s+(?:dating|retired)\b/i.test(q) ||
    /\bdid\s+.{2,40}\s+(?:die|pass\s+away|retire|resign|get\s+married|get\s+divorced|win)\b/i.test(q) ||
    // Only the explicit "now/today/currently" qualifier — bare "how old is X" also covers static,
    // never-changing facts ("how old is the earth", "how old is the universe") that the corpus
    // already answers fine and shouldn't be forced to the web.
    /\bhow\s+old\s+is\s+.{2,40}\s+(?:now|today|currently)\b/i.test(q) ||
    // Polish: "kto jest prezydentem/premierem/..." (who is the president/PM/...), same
    // time-sensitive-leadership-role reasoning as the English "who is the president of X" check
    // above — this whole trigger had zero Polish coverage. Verified live: "kto jest prezydentem
    // usa" fell through to normal corpus retrieval with no live-verification safety net at all,
    // and matched a completely unrelated 1980 Olympic hockey document via weak keyword overlap.
    // Trailing negative lookahead instead of \b — "królową" ends in "ą", a Polish diacritic, and
    // JS's \b is ASCII-only (same defect just fixed twice already in reasoningEngine.ts's own new
    // Polish patterns this session; verified live that a bare trailing \b here genuinely failed to
    // match "kto jest królową anglii").
    /\bkto\s+jest\s+(?:aktualnym|obecnym)?\s*(?:prezydentem|premierem|królem|królową|papieżem|dyrektorem|prezesem|burmistrzem|liderem)(?![a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ])/i.test(q) ||
    /\bczy\s+.{2,40}\s+(?:nadal|jeszcze)\s+żyje\b/i.test(q) ||
    // French: same gap as Polish had before its own fix above, found in a full French-support
    // review — "qui est le président actuel de la France" fell straight through to static corpus
    // retrieval with no live-verification safety net.
    /\bqui\s+est\s+le\s+(?:président|president|premier\s+ministre|pape|roi|maire|chef)(?:\s+(?:actuel|actuelle))?\s+(?:de|du|des|d')\b/i.test(q) ||
    /\best[- ]ce\s+que\s+.{2,40}\s+est\s+(?:encore|toujours)\s+(?:en\s+vie|vivant|vivante)\b/i.test(q);
  if (isCurrentEventOrLiveLookup) return 'current-events';

  // Live data Wikipedia can't have — prices, exchange rates, last night's results, what's on now.
  // With a real search engine behind it (Brave) these are answerable; before, they got an invented
  // number or a "don't know".
  const isLiveData =
    /\b(?:bitcoin|btc|ethereum|eth|solana|dogecoin|crypto|gold|silver|oil|s&p|nasdaq|dow|tesla|apple|nvidia)\b.{0,20}\b(?:price|worth|value|at)\b|\b(?:price|cost)\s+of\s+(?!living\b)\w+/i.test(q) ||
    /\bhow\s+much\s+(?:is|are|does|do)\b.{0,40}\b(?:cost|worth|now|today|right\s+now)\b/i.test(q) ||
    /\b(?:exchange\s+rate|usd\s+to\s+\w+|\w+\s+to\s+usd|cad\s+to\s+\w+)\b/i.test(q) ||
    /\b(?:score|result|results|highlights|lineup|lineups)\b.{0,40}\b(?:last\s+night|yesterday|today|tonight|this\s+weekend)\b|\bwho\s+won\b.{0,40}\b(?:last\s+night|yesterday|today)\b/i.test(q) ||
    /\bwhat(?:'?s|\s+is)\s+(?:happening|going\s+on)\b.{0,30}\b(?:in|with|at)\b/i.test(q) ||
    /\b(?:next|upcoming|last|latest|recent)\s+(?:match|game|fixture|result|episode|season|album|release)s?\b|\bwhen\s+(?:is|are|does|do|did)\b.{0,40}\b(?:play|playing|plays|kick\s*off|next\s+(?:match|game)|come\s+out|release[sd]?|premiere)s?\b/i.test(q);
  if (isLiveData) return 'current-events';

  // Recency wording on a real question — the corpus is a snapshot, so these go to the web even when
  // it has a similar-looking doc. Found live (2026-09-30): "what happened with the louvre heist"
  // matched the corpus's 1911 Mona Lisa theft doc with high confidence (so no search) and answered
  // confidently about the wrong heist; the 2025 one is in Wikipedia's "2025 Louvre heist".
  const asksSomething =
    q.includes('?') || /^(?:whats|whos|hows|wheres|whens|what|who|when|where|why|how|which|is|are|was|were|does|do|did|has|have|can|could|will|would)\b/i.test(q);
  const hasRecencyCue =
    /\bwhat\s+happened\s+(?:with|to|at|in|during)\b/i.test(q) ||
    /\b(?:latest|recent(?:ly)?|breaking|news|update\s+on|so\s+far|this\s+(?:week|month|year|season)|last\s+(?:week|night|month|season)|yesterday|tonight|right\s+now|currently|nowadays)\b/i.test(q) ||
    /\b20(?:2[4-9]|3\d)\b/.test(q) ||
    /\bwho\s+(?:won|is\s+winning|scored)\b/i.test(q);
  if (asksSomething && hasRecencyCue) return 'current-events';

  // 7. FALLBACK: Local corpus has no confident match — reach for the web instead of giving up.
  // Threshold calibrated against real corpus data: genuinely relevant matches average ~0.6,
  // irrelevant ones ~0.3, with the boundary sitting around 0.4.
  //
  // Only for messages that actually look like a question/information request in the first place.
  // A declarative statement addressed at the bot ("don't worry, everyone loves you") isn't a
  // greeting, an insult, or any other pattern this function already excludes — it's just not a
  // question at all, so it was falling all the way through to here and getting scored on
  // whatever unrelated corpus document happened to share the most keywords, then searched for
  // verbatim (producing e.g. an actual Google search for "everyone loves u" that came back with
  // completely unrelated Japanese-grammar and diss-track results). Nothing on the web answers a
  // statement that isn't asking anything, so require question-shape before ever reaching here.
  // "tell me about labubu" / "explain the louvre heist" / "info on X" are questions too — without
  // these a weak corpus match never searched and the reply fell to small-talk filler.
  const looksLikeQuestion =
    q.includes('?') ||
    /^(?:whats|whos|what|who|when|where|why|how|which|is|are|was|were|does|do|did|can|could|will|would|should)\b/i.test(q) ||
    /^(?:tell\s+me\s+(?:about|more\s+about)|explain|describe|info\s+(?:on|about)|give\s+me\s+info)\b/i.test(q);
  // A bare leading question word with nothing real after it ("Is nexus" gets trigger-word-stripped
  // down to just "Is" before this ever runs) still satisfied looksLikeQuestion above, then got
  // searched verbatim as "Meaning of Is" — a lookup for a stopword, rate-limited by Google (429)
  // for a query that was never answerable in the first place. Require at least one real word of
  // substance (4+ letters, so short but meaningful words like "cat" still count while bare "is"/
  // "are"/"do" alone don't) beyond the leading question word.
  const hasSubstantiveContent = q.replace(/^[a-ząćęłńóśźż]+\b/i, '').match(/[a-ząćęłńóśźż]{4,}/i) !== null;
  if (typeof matchedConfidence === 'number' && matchedConfidence < 0.42 && looksLikeQuestion && hasSubstantiveContent) {
    return 'low-confidence-fallback';
  }

  // For all other standard knowledge queries, rely on internal knowledge base
  return false;
}

// A full, well-formed question ("will Alvarez come to Barca", "does the treaty still apply") reads
// as absurd with "Meaning of" glued onto the front — nobody searches "meaning of will X happen".
// That prefix only makes sense for a bare term/phrase lookup (the actual reason it was added: a
// definition-style query like "rizz" needs rephrasing into something a search engine returns an
// explainer for). Same leading-word list shouldTriggerLiveWebSearch's own looksLikeQuestion check
// already uses to decide this is question-shaped in the first place — reused here to decide HOW to
// phrase it, not just whether to search at all.
// Polish question starters added after "czy Barcelona zaczyna wracać do formy w jakiej może
// zdobyć ligę mistrzów" (is Barcelona starting to return to the form to win the Champions
// League) — a genuine, well-formed Polish question — got the exact same "Meaning of" treatment
// ("Meaning of czy Barcelona..."), the same nonsensical-prefix bug this whole check exists to
// prevent, just never extended past English.
const ALREADY_A_QUESTION_REGEX =
  /^(?:what|who|when|where|why|how|which|is|are|was|were|does|do|did|can|could|will|would|should|czy|jak|co|kto|kiedy|gdzie|dlaczego|ile)\b/i;

/**
 * Builds the actual text sent to the search engines for a query that has already
 * been approved by shouldTriggerLiveWebSearch(). The low-confidence fallback case
 * gets rephrased as "Meaning of X" so the search engine returns a definition/explainer
 * instead of unrelated results for the raw (often conversational) user prompt — but only
 * for a bare term/phrase, not a query that's already a full, well-formed question (observed
 * live: "will Alvarez come to Barca" was rephrased into "Meaning of will Alvarez come to
 * Barca", nonsensical wording for what should just be searched as the question it already is).
 */
export function buildWebSearchQuery(query: string, reason: WebSearchTriggerReason): string {
  if (reason === 'low-confidence-fallback' && !ALREADY_A_QUESTION_REGEX.test(query.trim())) {
    return `Meaning of ${query}`;
  }
  return query;
}
