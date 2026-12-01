/* What goes through his mind when he's with her, or thinking of her (PatOS 4.6.0 beta 27; docs/FELIX-LOVE.md §thoughts).
   No list of romantic lines: every thought is built from his record (what just happened between them, their shared
   memories, what's coming, her own life, how far they've come) and only then put into his words by his model. The kinds
   are the ones research on love and on thought finds:

     savouring      dwelling on a good moment while it's still warm (Bryant & Veroff 2007)
     reminiscing    shared memories, which couples revisit and which bind them (Alea & Bluck 2007)
     how far        comparing now with the start: the sense of a relationship growing (Aron's self-expansion; Aron et al. 2000)
     anticipating   what's next together, savoured ahead (Loewenstein 1987)
     her world      her life, her plans and worries: partners' inner lives occupy people in love (Fisher 2004: "intrusive
                    thinking" about the beloved, and about what matters to them)
     what he feels  noticing his own feelings, naming them or not yet (meta-emotion); the wish to be closer
     unsure         wondering if she feels the same, after a missed bid or when he's anxious (Murray, Holmes & Griffin 2000)
   Deterministic (the record and the dice). Model behaviour, not a claim about what he feels. */
import { dice } from '../cognition/core/dice.ts';
import { AFFECTION, DEPTH, type Moment } from './love.ts';

export interface RomSeed { text: string; source: 'person' | 'memory' | 'plan' | 'meta' | 'perception'; orientation: 'past' | 'present' | 'future'; valence: number; salience: number; key: string }
export interface RomInput {
  at: Date; name: string; together: boolean; stage: string; monthsTogether: number;
  moments: Moment[];                                 /* the last of theirs, newest last */
  shared: Array<{ summary: string; at: string; importance: number }>;   /* his memories with her */
  upcoming: string[];                                /* what's next with her (tonight's next step, plans) */
  herGoals: string[]; herLately: string[];           /* her own life: what she's working toward, what happened to her */
  depth: number; affection: number;                  /* love state */
  anxiety: number; affectionFelt: number; happiness: number;
  around: string | null;                             /* where they are, from the world (weather, light, place), or null */
}
const ago = (at: Date, iso: string): number => (at.getTime() - Date.parse(iso)) / 60000;
const lc = (s: string): string => s.replace(/^./, (c) => c.toLowerCase());

/** up to n seeds for this moment, chosen from what's true right now */
export function romanticSeeds(o: RomInput, n = 5): RomSeed[] {
  const slot = Math.floor(o.at.getTime() / 18e4); const d = (k: string): number => dice('rom:' + k + ':' + slot); const out: RomSeed[] = []; const nm = o.name;
  const recent = o.moments.filter((m) => ago(o.at, m.at) >= 0 && ago(o.at, m.at) < (o.together ? 45 : 24 * 60));
  /* savouring: a good moment, still warm (or, apart, the best of today) */
  for (const [i, m] of recent.filter((x) => x.delta > 0).slice(-3).reverse().entries()) out.push({ text: (o.together ? 'what just happened: ' : 'replaying earlier: ') + lc(m.text), source: 'person', orientation: o.together ? 'present' : 'past', valence: 0.6, salience: 0.62 - i * 0.08, key: 'rom:savour:' + m.at });
  /* a moment that went wrong sticks too */
  const miss = recent.filter((x) => x.delta < 0 && ago(o.at, x.at) < 15).slice(-1)[0]; if (miss) out.push({ text: 'still a bit stuck on it: ' + lc(miss.text), source: 'person', orientation: 'past', valence: -0.3, salience: 0.5 + o.anxiety * 0.3, key: 'rom:miss:' + miss.at });
  /* reminiscing: a shared memory, likelier the more it mattered */
  o = { ...o, shared: o.shared.filter((m) => m.summary.length >= 30 && o.at.getTime() - Date.parse(m.at) > 3 * 3600e3 && !/^(texted|asked|i asked|still unsure|the week of)\b|patrick|\bAI\b|["“«*]/i.test(m.summary)) }; /* (a memory worth dwelling on, not the log of a text) */
  if (o.shared.length) { const tot = o.shared.reduce((a, m) => a + m.importance, 0); let r = d('mem') * tot; const m = o.shared.find((x) => (r -= x.importance) <= 0) || o.shared[0]; out.push({ text: 'remembering, with ' + nm + ': ' + lc(m.summary.slice(0, 140)), source: 'memory', orientation: 'past', valence: 0.45, salience: 0.42, key: 'rom:mem:' + m.at }); }
  /* how far they've come: the first memory of her against now */
  { const first = [...o.shared].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0]; if (first && d('far') < 0.35) out.push({ text: 'how far they\'ve come since ' + lc(first.summary.slice(0, 110)) + (o.monthsTogether < 1 ? ', not even a month ago' : ''), source: 'memory', orientation: 'past', valence: 0.5, salience: 0.38, key: 'rom:far' }); }
  /* anticipating */
  for (const [i, u] of o.upcoming.slice(0, 2).entries()) out.push({ text: (o.together ? 'next, with her: ' : 'coming up with ' + nm + ': ') + lc(u), source: 'plan', orientation: 'future', valence: 0.5, salience: 0.42 - i * 0.1, key: 'rom:next:' + i });
  /* her world */
  if (o.herLately.length && d('lately') < 0.6) { const w = o.herLately[Math.floor(d('lw') * o.herLately.length)]; out.push({ text: nm + ' lately: ' + lc(w), source: 'person', orientation: 'past', valence: 0.2, salience: 0.36, key: 'rom:lately' }); }
  if (o.herGoals.length && d('goal') < 0.5) { const g = o.herGoals[Math.floor(d('gw') * o.herGoals.length)]; out.push({ text: 'what ' + nm + ' cares about right now: ' + lc(g) + '; wanting it to go well for her', source: 'person', orientation: 'future', valence: 0.35, salience: 0.34, key: 'rom:goal' }); }
  /* what he feels: how deep they've gone, how close he wants to be */
  { const lvl = Math.min(DEPTH.length - 1, Math.floor(o.depth * DEPTH.length)); if (o.depth > 0.3 && d('depth') < 0.4) out.push({ text: 'that they already talked about ' + DEPTH[lvl] + ', and she listened', source: 'meta', orientation: 'present', valence: 0.5, salience: 0.36, key: 'rom:depth' }); }
  { const ai = Math.min(AFFECTION.length - 1, Math.floor(o.affection * AFFECTION.length) + 1); if (o.together && ai < AFFECTION.length - 1 && d('want') < 0.35) out.push({ text: 'wanting ' + AFFECTION[ai] + ', not sure if it\'s the moment', source: 'meta', orientation: 'future', valence: 0.3, salience: 0.4, key: 'rom:want' }); }
  if (o.affectionFelt > 0.35 && d('feel') < 0.5) out.push({ text: o.monthsTogether < 3 ? 'what this is, with ' + nm + '; a feeling he hasn\'t named yet' : 'how much ' + nm + ' matters to him now', source: 'meta', orientation: 'present', valence: 0.6, salience: 0.35 + o.affectionFelt * 0.3, key: 'rom:feel' });
  /* unsure */
  if ((miss || o.anxiety > 0.3) && d('unsure') < 0.5 + o.anxiety * 0.4) out.push({ text: 'wondering if ' + nm + ' feels the same way he does', source: 'meta', orientation: 'present', valence: -0.2, salience: 0.3 + o.anxiety * 0.4, key: 'rom:unsure' });
  /* where they are, with her in it */
  if (o.together && o.around && d('here') < 0.5) out.push({ text: nm + ' next to him; ' + o.around, source: 'perception', orientation: 'present', valence: 0.4, salience: 0.38, key: 'rom:here' });
  /* a few, varied: the most salient of each kind, then by salience with a little chance */
  const seen = new Set<string>(); const byKind = out.map((s, i) => ({ s, r: s.salience + (d('j' + i) - 0.5) * 0.15 })).sort((a, b) => b.r - a.r).filter((x) => { const k = x.s.key.split(':')[1]; if (seen.has(k)) return false; seen.add(k); return true; });
  return byKind.slice(0, n).map((x) => x.s);
}
