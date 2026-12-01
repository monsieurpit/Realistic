/* Who he is, as a story he tells (PatOS 4.6.0 beta 21; docs/FELIX-SELF.md §1). Narrative identity: in late adolescence
   and the twenties people start telling their life as a story that explains who they've become (McAdams 2001; McAdams &
   McLean 2013), and the story gets more coherent with age (Habermas & Bluck 2000: the "life story schema" develops through
   adolescence). Its themes are measured in research:
     agency         mastery, achievement, independence (a raise, a finished course, his own place)
     communion      love, friendship, belonging (a partner, close friends, family)
     redemption     a chapter that started badly and ended well; contamination, the reverse. Redemption is linked to
                    well-being and generativity (McAdams et al. 2001)
   Here the story is built ONLY from his record: his life chapters (life/periods.ts) with how he felt in them, his roles,
   what he values now, and what stood out. A snapshot is kept at each birthday, so how he'd describe himself at 19 can be
   compared with 22. The words are templates over facts; in conversation the model words them as his. Deterministic. */
import type { Period } from './periods.ts';

export interface StoryShot { age: number; date: string; text: string; agency: number; communion: number; redemption: number; contamination: number; coherence: number; chapters: number }
export interface StoryState { v: 1; shots: StoryShot[] }
const r2 = (n: number): number => Math.round(n * 100) / 100;

export class IdentityStory {
  s: StoryState;
  constructor(s: StoryState | null) { this.s = s && s.v === 1 ? s : { v: 1, shots: [] }; }
  /** a chapter's arc: did it start low and end high (redemption), or the reverse (contamination)? */
  static arc(p: Period): 'redemption' | 'contamination' | 'flat' { const m = p.mood; if (m.length < 30) return 'flat'; const k = Math.floor(m.length / 3); const a = m.slice(0, k).reduce((x, y) => x + y, 0) / k, b = m.slice(-k).reduce((x, y) => x + y, 0) / k; return b - a > 0.15 ? 'redemption' : a - b > 0.15 ? 'contamination' : 'flat'; }
  /** the story as he'd tell it now */
  compose(o: { age: number; date: string; periods: Period[]; roles: { home: string; work: string; love: string }; values: Record<string, number>; traitsMoved: Record<string, number>; agencyEvents: number; closeFriends: number; partner: boolean; goals: string[] }): StoryShot {
    const V = { hedonism: 0.65, stimulation: 0.6, achievement: 0.5, benevolence: 0.6, security: 0.35, selfDirection: 0.7, ...o.values }; o = { ...o, values: V };
    const me = (t: string): string => t.replace(/\bhis\b/g, 'my').replace(/\bhim\b/g, 'me').replace(/\bhe\b/g, 'I'); const work = /^the internship/.test(o.roles.work) ? 'doing ' + o.roles.work : o.roles.work;
    const closed = o.periods.filter((p) => p.to); const arcs = closed.map((p) => ({ p, a: IdentityStory.arc(p) })); const red = arcs.filter((x) => x.a === 'redemption').length, con = arcs.filter((x) => x.a === 'contamination').length;
    const agency = r2(Math.min(1, 0.2 + o.agencyEvents * 0.08 + (o.values.achievement - 0.5) + (o.roles.home.includes('own') ? 0.15 : 0)));
    const communion = r2(Math.min(1, 0.2 + o.closeFriends * 0.12 + (o.partner ? 0.2 : 0) + (o.values.benevolence - 0.6)));
    const coherence = r2(Math.min(1, 0.25 + Math.max(0, o.age - 17) * 0.08 + Math.min(0.3, closed.length * 0.04))); /* (grows with age and with chapters to connect: Habermas & Bluck 2000) */
    const parts: string[] = [];
    parts.push(me('I\'m ' + o.age + ', ' + work + ', ' + o.roles.home + (o.roles.love !== 'single' ? ', ' + o.roles.love : '') + '.'));
    if (closed.length) { const last = closed.slice(-3).map((x) => x.name + (IdentityStory.arc(x) === 'redemption' ? ' (rough at first, good in the end)' : IdentityStory.arc(x) === 'contamination' ? ' (started well, ended badly)' : '')); parts.push(me('The last chapters: ' + last.join('; ') + '.')); }
    if (coherence >= 0.5 && closed.length >= 2) parts.push(agency > communion ? 'Looking back, it\'s mostly been about proving I can do things on my own.' : 'Looking back, it\'s mostly been about my people.');
    const tm = o.traitsMoved; if ((tm.conscientiousness || 0) > 0.02) parts.push('I\'m more responsible than I used to be.'); if ((tm.neuroticism || 0) < -0.02) parts.push('I stress less than I did.');
    if ((o.values.security || 0) > 0.4) parts.push('I care more about being stable now.'); if ((o.values.hedonism || 0) < 0.62) parts.push('Gaming all night doesn\'t do it for me like before.');
    if (o.goals.length) parts.push(me('What I\'m going for: ' + o.goals.slice(-2).join(', ') + '.'));
    return { age: o.age, date: o.date, text: parts.join(' '), agency, communion, redemption: red, contamination: con, coherence, chapters: closed.length };
  }
  /** keep a snapshot (at a birthday, or the first time) */
  snapshot(shot: StoryShot): boolean { if (this.s.shots.some((x) => x.age === shot.age)) return false; this.s.shots = [...this.s.shots, shot].slice(-20); return true; }
  /** how he'd say he's changed since an earlier age (null when there's no earlier snapshot) */
  changedSince(age: number, now: StoryShot): string | null { const then = this.s.shots.find((x) => x.age === age); if (!then) return null; const d: string[] = []; if (now.agency - then.agency > 0.1) d.push('more sure of what he can do'); if (now.communion - then.communion > 0.1) d.push('closer to people'); if (now.communion - then.communion < -0.1) d.push('more on his own'); if (now.coherence - then.coherence > 0.1) d.push('a clearer sense of where his life is going'); return d.length ? 'Since ' + age + ': ' + d.join(', ') : 'Since ' + age + ': not that different, honestly'; }
  view(): Record<string, unknown> { return { shots: this.s.shots.slice().reverse() }; }
}
