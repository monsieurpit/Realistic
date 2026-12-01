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
   Apart (beta 28): missing her as the days since they saw each other add up; the afterglow of the last time; what she
   texted; waiting for her answer (the longer, the more it nags: Shaver & Mikulincer's attachment activation, small here);
   places that bring her back (cue-dependent recall: Tulving & Thomson 1973). Some thoughts carry what they pull him
   toward: seeing her, making her something, planning the next date (life/engine.ts › pull)
   Deterministic (the record and the dice). Model behaviour, not a claim about what he feels. */
import { dice } from '../cognition/core/dice.ts';
import { AFFECTION, DEPTH, type Moment } from './love.ts';

export interface RomSeed { text: string; source: 'person' | 'memory' | 'plan' | 'meta' | 'perception'; orientation: 'past' | 'present' | 'future'; valence: number; salience: number; key: string; /** (beta 28) what the thought pulls him toward doing */ act?: string }
export interface RomInput {
  at: Date; name: string; together: boolean; stage: string; monthsTogether: number;
  moments: Moment[];                                 /* the last of theirs, newest last */
  shared: Array<{ summary: string; at: string; importance: number }>;   /* his memories with her */
  upcoming: string[];                                /* what's next with her (tonight's next step, plans) */
  herGoals: string[]; herLately: string[];           /* her own life: what she's working toward, what happened to her */
  depth: number; affection: number;                  /* love state */
  anxiety: number; affectionFelt: number; happiness: number;
  around: string | null;                             /* where they are, from the world (weather, light, place), or null */
  /* (beta 28) apart */
  herText?: string | null;                           /* the last thing she texted (recent) */
  waiting?: number | null;                           /* minutes since his last text, unanswered */
  lastTogether?: { at: string; what: string } | null;
  reminder?: string | null;                          /* a memory of her at the place he is now */
}
const ago = (at: Date, iso: string): number => (at.getTime() - Date.parse(iso)) / 60000;
const lc = (s: string): string => s.replace(/^./, (c) => c.toLowerCase());

/** up to n seeds for this moment, chosen from what's true right now */
export function romanticSeeds(o: RomInput, n = 5): RomSeed[] {
  const slot = Math.floor(o.at.getTime() / 18e4); const d = (k: string): number => dice('rom:' + k + ':' + slot); const out: RomSeed[] = []; const nm = o.name;
  const recent = o.moments.filter((m) => ago(o.at, m.at) >= 0 && ago(o.at, m.at) < (o.together ? 45 : 24 * 60));
  /* savouring: a good moment, still warm (or, apart, the best of today) */
  for (const [i, m] of recent.filter((x) => x.delta > 0).slice(-3).reverse().entries()) out.push({ text: (o.together ? 'what just happened: ' : 'replaying earlier: ') + lc(m.text) + (m.says ? ' (« ' + m.says + ' »)' : ''), source: 'person', orientation: o.together ? 'present' : 'past', valence: 0.6, salience: 0.62 - i * 0.08, key: 'rom:savour:' + m.at });
  /* (beta 30) what she just said, in her words */
  { const said = recent.filter((m) => m.by === 'her' && m.says && ago(o.at, m.at) < 8).slice(-1)[0]; if (said) out.push({ text: 'what ' + nm + ' just said: « ' + said.says + ' »', source: 'person', orientation: 'present', valence: 0.5, salience: 0.68, key: 'rom:said' }); }
  { const mine = recent.filter((m) => m.by === 'him' && m.says && ago(o.at, m.at) < 8).slice(-1)[0]; if (mine) out.push({ text: 'what he just told her: « ' + mine.says + ' », and how she took it', source: 'meta', orientation: 'present', valence: 0.35, salience: 0.55, key: 'rom:mine' }); }
  /* a moment that went wrong sticks too */
  const miss = recent.filter((x) => x.delta < 0 && ago(o.at, x.at) < 15).slice(-1)[0]; if (miss) out.push({ text: 'still a bit stuck on it: ' + lc(miss.text), source: 'person', orientation: 'past', valence: -0.3, salience: 0.5 + o.anxiety * 0.3, key: 'rom:miss:' + miss.at });
  /* reminiscing: a shared memory, likelier the more it mattered */
  o = { ...o, shared: o.shared.filter((m) => m.summary.length >= 30 && o.at.getTime() - Date.parse(m.at) > 3 * 3600e3 && !/^(texted|asked|i asked|still unsure|the week of|\w+day \d\d-\d\d)\b|patrick|\bAI\b|["“«*]/i.test(m.summary)) }; /* (a memory worth dwelling on, not the log of a text) */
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
  /* apart */
  if (!o.together) {
    const days = o.lastTogether ? (o.at.getTime() - Date.parse(o.lastTogether.at)) / 864e5 : null;
    if (days !== null && days < 0.6 && o.lastTogether!.what) out.push({ text: 'still on a high from ' + lc(o.lastTogether!.what), source: 'memory', orientation: 'past', valence: 0.65, salience: 0.6 - days * 0.4, key: 'rom:afterglow' });
    if (days !== null && days >= 1.5) out.push({ text: 'missing ' + nm + '; ' + Math.round(days) + ' days since ' + (o.lastTogether!.what ? lc(o.lastTogether!.what) : 'he saw her'), source: 'person', orientation: 'past', valence: -0.1, salience: Math.min(0.65, 0.3 + days * 0.07), key: 'rom:missing', act: 'hang_noemie' });
    if (o.herText) out.push({ text: 'what ' + nm + ' texted: "' + o.herText + '"', source: 'person', orientation: 'past', valence: 0.4, salience: 0.5, key: 'rom:text' });
    if (o.waiting) out.push({ text: nm + ' hasn\'t answered yet (' + (o.waiting < 90 ? o.waiting + ' minutes' : Math.round(o.waiting / 60) + ' hours') + ')', source: 'meta', orientation: 'present', valence: -0.15 - o.anxiety * 0.3, salience: Math.min(0.6, 0.25 + o.waiting / 300 + o.anxiety * 0.3), key: 'rom:waiting' });
    if (o.reminder) out.push({ text: 'this place makes him think of ' + nm + ': ' + lc(o.reminder), source: 'memory', orientation: 'past', valence: 0.45, salience: 0.5, key: 'rom:cue' });
  }
  /* what thinking it pulls him toward */
  for (const x of out) if (!x.act && !o.together) { const k = x.key.split(':')[1]; x.act = k === 'goal' ? 'note_her' : k === 'feel' || k === 'savour' || k === 'afterglow' ? (d('act:' + k) < 0.5 ? 'playlist_her' : 'note_her') : k === 'next' || k === 'far' ? 'plan_surprise' : undefined; }
  /* a few, varied: the most salient of each kind, then by salience with a little chance */
  const seen = new Set<string>(); const byKind = out.map((s, i) => ({ s, r: s.salience + (d('j' + i) - 0.5) * 0.15 })).sort((a, b) => b.r - a.r).filter((x) => { const k = x.s.key.split(':')[1]; if (seen.has(k)) return false; seen.add(k); return true; });
  return byKind.slice(0, n).map((x) => x.s);
}
