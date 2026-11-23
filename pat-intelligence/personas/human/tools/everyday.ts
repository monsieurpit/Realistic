/* Everyday real-world information he reacts to: what things cost, gas in Québec, the dollar, the weather in Montréal.
   Adapted from Nexus AI: priceTracker.ts (search retailer listings, pull the $ prices out, keep the median and the range,
   Canadian retailers first), fx.ts (USD → CAD from the European Central Bank's rates via Frankfurter, then open.er-api.com),
   weatherEngine.ts (Open-Meteo: free, no key). Every figure comes with its date. */
import { search, getJson, getText, type Result } from './search.ts';

/* ---------- prices ---------- */
export const CANADIAN_RETAIL = ['canadacomputers.com', 'memoryexpress.com', 'newegg.ca', 'amazon.ca', 'bestbuy.ca', 'staples.ca', 'walmart.ca'];
/** the $ prices in a text, within a plausible range (Nexus's extractPrices) */
export function extractPrices(text: string, min = 1, max = 100000): number[] {
  const out: number[] = [];
  for (const m of String(text || '').matchAll(/(?:(?:C|CA|US)?\$\s?(\d{1,3}(?:[ ,]\d{3})*(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)|(\d{1,3}(?:[  ]\d{3})*(?:,\d{2})?|\d+(?:,\d{2})?)\s?\$)/g)) {
    const raw = (m[1] || m[2] || '').replace(/[  ]/g, ''); const n = parseFloat(m[1] ? raw.replace(/,(?=\d{3}\b)/g, '').replace(',', '.') : raw.replace(/\./g, '').replace(',', '.'));
    if (Number.isFinite(n) && n >= min && n <= max) out.push(n);
  }
  return out;
}
export function summarize(prices: number[], minSamples = 2): { median: number; low: number; high: number; samples: number } | null {
  if (prices.length < minSamples) return null; const s = [...prices].sort((a, b) => a - b);
  // the outliers (a bundle, a typo, a $1 accessory) out: keep what's within 3× of the middle one
  const mid = s[Math.floor(s.length / 2)]; const kept = s.filter((p) => p >= mid / 3 && p <= mid * 3); if (kept.length < minSamples) return null;
  return { median: kept[Math.floor(kept.length / 2)], low: kept[0], high: kept[kept.length - 1], samples: kept.length };
}
export const isPriceQuestion = (t: string): boolean => /\b(price|prices|cost|costs|how much|combien (?:ça |ca )?(?:coûte|coute|vaut)|prix|co[uû]te|cher|expensive|cheap|deal|on sale|en sp[ée]cial)\b/i.test(t);
export const isGasQuestion = (t: string): boolean => /\b(gas|gasoline|fuel|essence|le gaz|prix du gaz|pump|à la pompe|a la pompe)\b/i.test(t) && /\b(price|prices|cost|how much|prix|combien|co[uû]te|cher|litre|liter|\/l)\b/i.test(t);

export interface PriceFinding { item: string; summary: string; results: Result[]; median?: number; currency: 'CAD' }
/* computer parts: Canada Computers' own search page (real listings, in CAD, today), since web search snippets rarely carry
   prices. Only listings whose names contain the important words of the question are kept ("16gb" and "ddr5"). */
const HARDWARE = /\b(ram|ddr[345]|memory|ssd|nvme|hdd|hard drive|gpu|graphics card|carte graphique|rtx|gtx|radeon|rx ?\d{4}|cpu|processor|processeur|ryzen|core i[3579]|motherboard|carte m[èe]re|psu|power supply|monitor|[ée]cran|keyboard|clavier|mouse|souris|headset|laptop|webcam|router)\b/i;
export async function hardwarePrice(item: string): Promise<{ summary: string; listings: Array<{ name: string; price: number }> } | null> {
  const q = item.toLowerCase().replace(/\b(?:january|february|march|april|may|june|july|august|september|october|november|december|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|20\d\d)\b/g, ' ').replace(/\b(how much|is|are|the|a|an|for|price|prices|cost|of|rn|right now|now|today|combien|coûte|coute|le|la|les|prix|de|du|des|in canada|au canada)\b/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!q) return null;
  const html = await getText('https://www.canadacomputers.com/en/search?s=' + encodeURIComponent(q), { timeout: 9000 }); if (!html) return null;
  const want = q.split(' ').filter((w) => w.length >= 2 && /\d|ddr|rtx|gtx|rx|ssd|nvme/.test(w));
  const listings: Array<{ name: string; price: number }> = []; const re = /data-final_price="\$([\d,.]+)"[\s\S]{0,600}?<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/g; let m;
  while ((m = re.exec(html)) && listings.length < 40) { const name = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(); const price = parseFloat(m[1].replace(/,/g, '')); if (Number.isFinite(price) && want.every((w) => name.toLowerCase().includes(w))) listings.push({ name, price }); }
  // a single 16 GB stick, not a 32 GB kit made of two 16s, when they asked for 16 GB
  const size = /\b(\d+)\s?gb\b/.exec(q); let pick = listings;
  if (size) { const exact = listings.filter((l) => new RegExp('\\b' + size[1] + 'GB \\(1x', 'i').test(l.name) || (new RegExp('^\\D*' + size[1] + 'GB', 'i').test(l.name) && !/\(2x/i.test(l.name))); if (exact.length) pick = exact; }
  if (!/sodimm|laptop|portable/i.test(item)) { const desk = pick.filter((l) => !/SODIMM/i.test(l.name)); if (desk.length) pick = desk; }
  if (!pick.length) return null;
  const sorted = [...pick].sort((a, b) => a.price - b.price); const day = new Date().toISOString().slice(0, 10);
  return { listings: sorted.slice(0, 5), summary: `Canada Computers today (${day}), "${q}": ${sorted.length} listings from $${sorted[0].price} to $${sorted[sorted.length - 1].price} CAD (cheapest: ${sorted[0].name}, $${sorted[0].price}; typical: $${sorted[Math.floor(sorted.length / 2)].price}).` };
}

export async function priceOf(item: string, lang: 'en' | 'fr' = 'en'): Promise<PriceFinding> {
  if (HARDWARE.test(item)) { const h = await hardwarePrice(item).catch(() => null); if (h) return { item, summary: h.summary, results: [], median: h.listings[Math.floor(h.listings.length / 2)].price, currency: 'CAD' }; }
  const q = item.replace(/\b(price|prices|cost|how much (?:is|are|does|do)?|combien (?:coûte|coute|vaut)|le prix d[eu']?|prix d[eu']?|in canada|au canada|right now|rn|maintenant)\b/gi, ' ').replace(/[?]/g, ' ').replace(/\s+/g, ' ').trim() || item;
  const rs = await search(q + ' price Canada', { n: 8, lang: 'en' });
  const canada = rs.filter((r) => CANADIAN_RETAIL.some((d) => r.url.includes(d)) || /\bCA\$|C\$|CAD|\.ca\b/.test(r.url + r.snippet));
  const s = summarize((canada.length >= 2 ? canada : rs).flatMap((r) => extractPrices(r.title + ' ' + r.snippet, 5)));
  const day = new Date().toISOString().slice(0, 10);
  return { item: q, results: rs.slice(0, 5), median: s ? s.median : undefined, currency: 'CAD',
    summary: s ? `Prices found for "${q}" (${s.samples} listings, searched ${day}): about $${s.median} (range $${s.low}–$${s.high}). Listings are in CAD when from Canadian stores; check the dates below.` : `No clear price found for "${q}" in today's search (${day}); the listings below may say.` };
}
export async function gasPrice(lang: 'en' | 'fr' = 'en'): Promise<{ summary: string; results: Result[] }> {
  const rs = await search('prix essence ordinaire moyenne Québec aujourd\'hui ¢/L', { n: 8, lang: 'fr' });
  const cents: number[] = []; for (const r of rs) for (const m of (r.title + ' ' + r.snippet).matchAll(/(\d{3}[,.]\d)\s?¢/g)) { const v = parseFloat(m[1].replace(',', '.')); if (v > 80 && v < 300) cents.push(v); }
  const prov = rs.map((r) => /moyenne provinciale de (\d{3}[,.]\d)\s?¢/i.exec(r.snippet)).find(Boolean);
  const avg = prov ? parseFloat(prov[1].replace(',', '.')) : cents.length ? [...cents].sort((a, b) => a - b)[Math.floor(cents.length / 2)] : null;
  const dated = rs.find((r) => r.date); const day = (dated && dated.date) || new Date().toISOString().slice(0, 10);
  return { results: rs.slice(0, 4), summary: avg ? `Regular gas in Québec: about ${avg.toFixed(1)}¢ a litre ($${(avg / 100).toFixed(2)}/L)${prov ? ' (provincial average)' : ''}, as of ${day}${cents.length > 1 ? `; stations seen from ${Math.min(...cents).toFixed(1)}¢ to ${Math.max(...cents).toFixed(1)}¢` : ''}.` : `No clear gas price in today's search (${day}).` };
}

/* ---------- the dollar ---------- */
let fx: { usdToCad: number; date: string; at: number } | null = null;
export async function usdToCad(): Promise<{ usdToCad: number; date: string } | null> {
  if (fx && Date.now() - fx.at < 6 * 3600e3) return fx;
  const a = await getJson<{ rates?: { CAD?: number }; date?: string }>('https://api.frankfurter.app/latest?from=USD&to=CAD');
  if (a && a.rates && a.rates.CAD) { fx = { usdToCad: a.rates.CAD, date: a.date || '', at: Date.now() }; return fx; }
  const b = await getJson<{ rates?: { CAD?: number }; time_last_update_utc?: string }>('https://open.er-api.com/v6/latest/USD');
  if (b && b.rates && b.rates.CAD) { fx = { usdToCad: b.rates.CAD, date: (b.time_last_update_utc || '').slice(5, 16), at: Date.now() }; return fx; }
  return fx;
}

/* ---------- the weather (his: Montréal, unless they name a city) ---------- */
const WMO: Record<number, string> = { 0: 'clear', 1: 'mostly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'fog', 51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle', 61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain', 71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'rain showers', 81: 'rain showers', 82: 'violent rain showers', 85: 'snow showers', 86: 'heavy snow showers', 95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail' };
export interface Weather { place: string; now: string; tempC: number; feelsC: number; code: number; tomorrow: string; date: string }
const wcache = new Map<string, { at: number; w: Weather }>();
export async function weather(city = 'Montréal'): Promise<Weather | null> {
  const k = city.toLowerCase(); const h = wcache.get(k); if (h && Date.now() - h.at < 20 * 60000) return h.w;
  let lat = 45.4573, lon = -73.5703, place = 'Verdun, Montréal';
  if (!/^montr[ée]al$|^verdun$/i.test(city)) {
    const g = await getJson<{ results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string; country?: string }> }>('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=' + encodeURIComponent(city));
    const r = g && g.results && g.results[0]; if (!r) return null; lat = r.latitude; lon = r.longitude; place = [r.name, r.admin1, r.country].filter(Boolean).join(', ');
  }
  const j = await getJson<{ current?: { temperature_2m: number; apparent_temperature: number; weather_code: number; time: string }; daily?: { temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[] } }>(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code&daily=temperature_2m_max,temperature_2m_min,weather_code&timezone=America%2FMontreal&forecast_days=2`);
  if (!j || !j.current) return null;
  const c = j.current, d = j.daily;
  const w: Weather = { place, tempC: Math.round(c.temperature_2m), feelsC: Math.round(c.apparent_temperature), code: c.weather_code, now: WMO[c.weather_code] || 'mixed', date: c.time.slice(0, 10),
    tomorrow: d && d.temperature_2m_max.length > 1 ? `${WMO[d.weather_code[1]] || 'mixed'}, ${Math.round(d.temperature_2m_min[1])}° to ${Math.round(d.temperature_2m_max[1])}°C` : '' };
  wcache.set(k, { at: Date.now(), w }); return w;
}
export const weatherLine = (w: Weather): string => `Weather in ${w.place} right now (${w.date}): ${w.now}, ${w.tempC}°C (feels like ${w.feelsC}°C)${w.tomorrow ? '; tomorrow: ' + w.tomorrow : ''}.`;
/** what the weather does to him (cold and grey: a bit grumpy; first snow: a kid again; sunny and warm: great) */
export function weatherFeel(w: Weather): { delta: Record<string, number>; why: string } | null {
  if ([71, 73, 75, 85, 86].includes(w.code)) return { delta: { happiness: 0.05, nostalgia: 0.05, irritation: 0.04 }, why: 'it\'s snowing in Montréal' };
  if ([66, 67, 56, 57].includes(w.code)) return { delta: { irritation: 0.1, anxiety: 0.04 }, why: 'freezing rain outside (the spiral staircase…)' };
  if (w.feelsC <= -18) return { delta: { irritation: 0.08, fatigue: 0.05 }, why: 'it\'s brutally cold out' };
  if (w.tempC >= 20 && w.code <= 2) return { delta: { happiness: 0.08, motivation: 0.04 }, why: 'it\'s nice out' };
  if (w.code === 3 || (w.code >= 61 && w.code <= 65)) return { delta: { boredom: 0.03, happiness: -0.03 }, why: 'grey weather' };
  return null;
}
