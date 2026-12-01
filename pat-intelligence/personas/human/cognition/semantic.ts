/* What he knows, as opposed to what happened (roadmap §66 semantic memory, §66.2 replay and abstraction; PatOS 4.6.0
   beta 16; docs/FELIX-COGNITION.md §1). Episodic memories are moments; semantic knowledge is what repeated moments add up
   to: "Fridays, Jay wants to play Rocket League", "the green line breaks down when it's very cold", "Café Rapido is
   where he gets work done". The complementary-learning-systems view (McClelland, McNaughton & O'Reilly 1995; Kumaran,
   Hassabis & McClelland 2016): fast episodic traces, slowly extracted regularities, with sleep replay in between.

     extraction   at night, after replay (life/plasticity.ts), regularities that held at least three times become (or
                  strengthen) a piece of knowledge: what he does where and when; who he does what with; what the world
                  tends to do. Each keeps its instances (provenance) and a confidence that grows with them
     checking     each piece is a prediction too ("Friday evening → Jay"); when it fails it weakens, when it holds it
                  strengthens: knowledge is revisable. Its accuracy is measured against a simple baseline (always
                  predicting the most frequent thing), so "he learned something" is a number
     reconstruction  recalling an old episode rebuilds it from the gist plus what he knows now: details can drift toward
                  the schema (Bartlett 1932; Schacter's "seven sins": misattribution, suggestibility, bias). Here, when a
                  memory older than a month is recalled, it's marked uncertain, and now and then a detail (the day, who
                  was there) comes back as what usually happens instead of what did; the error is logged, never hidden
   Deterministic. */
import { dice } from './core/dice.ts';

export interface Fact { key: string; text: string; kind: 'routine' | 'person' | 'world'; n: number; hits: number; misses: number; confidence: number; first: string; last: string; examples: string[] }
export interface SemanticState { v: 1; facts: Record<string, Fact>; checks: Array<{ at: string; key: string; held: boolean; baseline: boolean }>; reconstructions: Array<{ at: string; memory: string; changed: string }> }
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const DAYPART = (h: number): string => (h < 6 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening');
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export class Semantic {
  s: SemanticState;
  constructor(s: SemanticState | null) { this.s = s && s.v === 1 ? s : { v: 1, facts: {}, checks: [], reconstructions: [] }; }
  /** a night's extraction, from the day's episodes: (weekday, daypart, place, activity, people) */
  extract(episodes: Array<{ at: string; wd: number; hour: number; place: string; activity: string; people: string[] }>, world: Array<{ what: string; cold: boolean }>, at: Date, describe: (activity: string, place: string) => string): Fact[] {
    const out: Fact[] = []; const bump = (key: string, text: string, kind: Fact['kind'], ex: string): void => { const f = this.s.facts[key] || (this.s.facts[key] = { key, text, kind, n: 0, hits: 0, misses: 0, confidence: 0, first: at.toISOString(), last: at.toISOString(), examples: [] }); f.n++; f.last = at.toISOString(); f.examples = [...f.examples, ex].slice(-5); const was = f.confidence; f.confidence = r3(Math.min(0.95, 1 - Math.exp(-(f.n + f.hits) / 4)) * (1 - Math.min(0.6, f.misses / Math.max(1, f.n + f.hits)))); if (was < 0.5 && f.confidence >= 0.5) out.push(f); };
    for (const e of episodes) {
      if (['sleep', 'nap', 'shower', 'get_ready'].includes(e.activity)) continue;
      bump('routine:' + WD[e.wd] + ':' + DAYPART(e.hour) + ':' + e.activity, WD[e.wd] + ' ' + DAYPART(e.hour) + 's he usually ends up ' + describe(e.activity, e.place), 'routine', e.at);
      for (const p of e.people) bump('person:' + p + ':' + e.activity, p + ' = ' + describe(e.activity, e.place), 'person', e.at);
    }
    for (const w of world) if (/green line|metro|slowdown/i.test(w.what)) bump('world:metro' + (w.cold ? ':cold' : ''), w.cold ? 'the green line breaks down when it\'s really cold' : 'the green line breaks down more than it should', 'world', at.toISOString());
    return out;
  }
  /** knowledge used as a prediction: what he'd expect on this weekday and daypart (the strongest routine), and whether it held */
  expect(wd: number, hour: number): Fact | null { const pre = 'routine:' + WD[wd] + ':' + DAYPART(hour) + ':'; return Object.values(this.s.facts).filter((f) => f.key.startsWith(pre) && f.confidence >= 0.5).sort((a, b) => b.confidence - a.confidence)[0] || null; }
  check(at: Date, wd: number, hour: number, actual: string, baseline: string | null): void {
    const f = this.expect(wd, hour); if (!f) return; const held = f.key.endsWith(':' + actual); if (held) f.hits++; else f.misses++;
    f.confidence = r3(Math.min(0.95, 1 - Math.exp(-(f.n + f.hits) / 4)) * (1 - Math.min(0.6, f.misses / Math.max(1, f.n + f.hits))));
    this.s.checks = [...this.s.checks, { at: at.toISOString(), key: f.key, held, baseline: baseline === actual }].slice(-300);
  }
  /** how often his knowledge predicted right, against always guessing his most frequent activity */
  accuracy(): { knowledge: number | null; baseline: number | null; n: number } { const c = this.s.checks; if (c.length < 10) return { knowledge: null, baseline: null, n: c.length }; return { knowledge: r3(c.filter((x) => x.held).length / c.length), baseline: r3(c.filter((x) => x.baseline).length / c.length), n: c.length }; }
  /** recalling an old memory: uncertain, and sometimes a detail drifts toward what usually happens (logged) */
  reconstruct(m: { id: string; summary: string; at: string }, now: Date): { text: string; uncertain: boolean; changed: string | null } {
    const days = (now.getTime() - Date.parse(m.at)) / 864e5; if (days < 30) return { text: m.summary, uncertain: false, changed: null };
    const day = WD.find((w) => m.summary.includes(w)); let text = m.summary; let changed: string | null = null;
    if (day && dice('recon:' + m.id + ':' + now.toISOString().slice(0, 10)) < Math.min(0.25, days / 365 * 0.3)) { const other = WD[(WD.indexOf(day) + 1 + Math.floor(dice('recon-d:' + m.id) * 5)) % 7]; text = text.replace(day, other); changed = day + ' → ' + other; this.s.reconstructions = [...this.s.reconstructions, { at: now.toISOString(), memory: m.id, changed }].slice(-50); }
    return { text, uncertain: true, changed };
  }
  view(): Record<string, unknown> { return { facts: Object.values(this.s.facts).filter((f) => f.confidence >= 0.5).sort((a, b) => b.confidence - a.confidence).slice(0, 15).map((f) => ({ text: f.text, confidence: f.confidence, n: f.n, hits: f.hits, misses: f.misses })), accuracy: this.accuracy(), reconstructions: this.s.reconstructions.slice(-5) }; }
}
