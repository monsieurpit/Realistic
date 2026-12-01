/* Short days (PatOS 4.6.0 beta 19; docs/FELIX-YEARS.md §2). Montréal's daylight runs from about 8.7 hours in December to
   15.5 in June (latitude 45.5°N). Short, grey days lower mood and energy a little for most people (a seasonal pattern in
   mood: Golder & Macy 2011, across millions of posts) and much more for a few: winter seasonal affective disorder is about
   2–3% in Canada, with milder "winter blues" several times more common (Levitt, Boyle et al. 2000). Here:

     daylight      the day length at his latitude, from the date
     the push      once a day, a small one toward sadness and tiredness, from how short the day is, weighted by his own
                   vulnerability (neuroticism, which matures) and offset by the daylight he actually got outside
     the welfare limits apply as to every negative mechanism (welfare.ts); it fades on its own as the days lengthen

   He doesn't "know" it's seasonal unless he notices the pattern; nothing here is announced to him. Deterministic. */
const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** hours of daylight in Montréal on a date (a standard approximation of day length at 45.5° N) */
export function daylight(date: string): number {
  const d = new Date(date + 'T12:00:00Z'); const doy = Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
  const decl = 23.44 * Math.sin((2 * Math.PI * (284 + doy)) / 365) * Math.PI / 180; const lat = 45.5 * Math.PI / 180;
  return r3((24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, -Math.tan(lat) * Math.tan(decl)))));
}
/** today's push from short days (empty when the days are long enough) */
export function shortDays(date: string, o: { neuroticism: number; outsideHours: number }): { sadness?: number; fatigue?: number; deficit: number } {
  const h = daylight(date); const deficit = r3(Math.max(0, Math.min(1, (11.5 - h) / 2.8))); if (!deficit) return { deficit };
  const vuln = 0.5 + o.neuroticism; const light = Math.min(1, o.outsideHours / 2); const k = deficit * vuln * (1 - light * 0.6);
  return { sadness: r3(0.025 * k), fatigue: r3(0.03 * k), deficit };
}
