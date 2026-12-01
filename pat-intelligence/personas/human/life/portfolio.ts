/* What he makes and puts out there (PatOS 4.6.0 beta 21; docs/FELIX-SELF.md §3). Getting ahead (one of his values) shows up
   as real results: a project he finishes gets released on his GitHub, a website he builds for someone goes live with their
   name on it. What happens next is the world's, not his: most small open-source projects get a handful of stars and nobody
   else (most GitHub repositories have none or a few: Borges & Valente 2018 found stars heavily skewed), and now and then one
   catches on a little when he posts it. Each release becomes part of his record (his identity story's agency, his CV).
   Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Shipped { id: string; name: string; kind: 'github' | 'client'; date: string; quality: number; stars: number; for?: string }
export interface PortfolioState { v: 1; items: Shipped[] }

export class Portfolio {
  s: PortfolioState;
  constructor(s: PortfolioState | null) { this.s = s && s.v === 1 ? s : { v: 1, items: [] }; }
  has(id: string): boolean { return this.s.items.some((x) => x.id === id); }
  /** he ships it (once) */
  ship(x: { id: string; name: string; kind: 'github' | 'client'; quality: number; for?: string }, date: string): Shipped | null { if (this.has(x.id)) return null; const it: Shipped = { ...x, date, stars: 0 }; this.s.items = [...this.s.items, it].slice(-40); return it; }
  /** once a day: stars trickle in (a few, mostly early), and sometimes a post makes one catch on a little */
  day(date: string): Array<{ text: string }> { const out: Array<{ text: string }> = [];
    for (const it of this.s.items.filter((x) => x.kind === 'github')) { const age = (Date.parse(date) - Date.parse(it.date)) / 864e5; const p = (0.08 * it.quality) / (1 + age / 20); if (dice('star:' + it.id + date) < p) it.stars++;
      if (age >= 3 && age <= 60 && it.stars < 25 && dice('viral:' + it.id + date) < 0.0015 * it.quality) { const n = 20 + Math.floor(dice('viral-n:' + it.id) * 120); it.stars += n; out.push({ text: 'Someone shared ' + it.name + ' on Reddit: +' + n + ' stars on GitHub in a day' }); } }
    return out; }
  view(): Record<string, unknown> { return { items: this.s.items.slice().reverse().map((x) => ({ name: x.name, kind: x.kind, date: x.date, stars: x.stars, for: x.for || null })), stars: this.s.items.reduce((a, x) => a + x.stars, 0) }; }
}
