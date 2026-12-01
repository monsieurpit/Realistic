/* The chapters of his life (PatOS 4.6.0 beta 19; docs/FELIX-YEARS.md §5). Autobiographical memory is organized in lifetime
   periods ("when I was at Dawson", "when I lived with Jay"), which hold general events, which hold episodes (Conway &
   Pleydell-Pearce 2000's self-memory system; Conway 2005). People date and tell their past through these periods, and
   transitions (moving, a new job, a breakup) are what bound them (Brown et al. 2016's transition theory: "living in the
   dorms", "after the move"). Here a period opens and closes when one of his roles really changes:

     where he lives   with his family · his own place · with Jay · with his partner
     what he does     at Dawson · the internship · his job at X · between jobs
     love             single · with Noémie (or whoever)

   Each period keeps its dates, a name in his words, the notable things that happened in it (from his record), and how he
   felt over it. In conversation, "how have you changed?" or "what was the internship like?" reaches a period, not a list of
   days. Deterministic; nothing is invented: every period is a stretch of his actual record. */
export interface Period { id: string; kind: 'home' | 'work' | 'love'; name: string; from: string; to: string | null; notable: string[]; mood: number[] }
export interface PeriodsState { v: 1; periods: Period[]; sig: Record<string, string> }

export class Periods {
  s: PeriodsState;
  constructor(s: PeriodsState | null) { this.s = s && s.v === 1 ? s : { v: 1, periods: [], sig: {} }; }
  /** once a day: has a role changed? (closes the old period, opens a new one) */
  day(date: string, roles: { home: string; homeName: string; work: string; workName: string; love: string; loveName: string }, mood: number): Array<{ closed: Period | null; opened: Period }> {
    const out: Array<{ closed: Period | null; opened: Period }> = [];
    for (const [kind, key, name] of [['home', roles.home, roles.homeName], ['work', roles.work, roles.workName], ['love', roles.love, roles.loveName]] as Array<[Period['kind'], string, string]>) {
      if (this.s.sig[kind] === key) continue; this.s.sig[kind] = key;
      const open = this.s.periods.find((p) => p.kind === kind && !p.to); if (open) open.to = date;
      const p: Period = { id: kind + ':' + date, kind, name, from: date, to: null, notable: [], mood: [] }; this.s.periods = [...this.s.periods, p].slice(-60); out.push({ closed: open || null, opened: p });
    }
    for (const p of this.s.periods.filter((x) => !x.to)) { p.mood = [...p.mood, Math.round(mood * 100) / 100].slice(-400); }
    return out;
  }
  /** something notable happened: it belongs to the periods open now */
  note(text: string): void { for (const p of this.s.periods.filter((x) => !x.to)) p.notable = [...p.notable, text.slice(0, 120)].slice(-12); }
  /** the period a date or a word falls in */
  find(q: { date?: string; word?: string }): Period | null { if (q.date) return this.s.periods.filter((p) => p.from <= q.date! && (!p.to || p.to > q.date!)).slice(-1)[0] || null; if (q.word) { const w = q.word.toLowerCase(); return this.s.periods.slice().reverse().find((p) => p.name.toLowerCase().includes(w)) || null; } return null; }
  /** a period told briefly, in his terms */
  tell(p: Period, now: string): string { const avg = p.mood.length ? p.mood.reduce((a, b) => a + b, 0) / p.mood.length : 0; const months = Math.max(1, Math.round((Date.parse(p.to || now) - Date.parse(p.from)) / 864e5 / 30)); return p.name + ' (' + p.from.slice(0, 7) + (p.to ? ' to ' + p.to.slice(0, 7) : ', still now') + ', ' + months + ' month' + (months > 1 ? 's' : '') + ', ' + (avg > 0.25 ? 'mostly good' : avg < -0.05 ? 'a hard stretch' : 'ups and downs') + ')' + (p.notable.length ? ': ' + p.notable.slice(-4).join('; ') : ''); }
  view(): Record<string, unknown> { return { periods: this.s.periods.slice(-12).reverse().map((p) => ({ name: p.name, kind: p.kind, from: p.from, to: p.to, notable: p.notable.slice(-5) })) }; }
}
