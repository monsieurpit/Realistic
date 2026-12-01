/* What he thinks, and why (roadmap §28 beliefs and values, §31 confidence vs certainty, §35 reconsidering; PatOS 4.6.0
   beta 15; docs/FELIX-PART3.md §2). His profile's opinions (Messi over Ronaldo, pineapple on pizza, PC over console…) are
   where he starts; from there, opinions are formed, strengthened, weakened and sometimes reversed by what he lives, and each
   one keeps where it came from.

     an opinion   a topic, a stance (−1 against … +1 for, with words for it), and two things kept apart (§31):
                  · confidence: how strongly he feels it (what he'd say)
                  · certainty: how much evidence it rests on (how many experiences, how consistent)
                  He can be confident and wrong; an opinion from one bad evening is confident and uncertain
     provenance   every change is a source: his profile, something he lived (a place, a person, an activity), something
                  someone told him (weighted by how close and trusted they are, never by how confidently they said it),
                  a reflection
     forming      from his own experience: when what a place or a person or an activity feels like to him (life/affect.ts,
                  the enjoyment predictor) has settled strongly enough, it becomes an opinion he'd say out loud ("Café Rapido
                  is the best place to work", "the IGA is depressing")
     revising     evidence moves the stance, less when he's already sure (biased assimilation: Lord, Ross & Lepper 1979;
                  the stronger and older an opinion, the more it resists); a contradiction he can't ignore (several in a
                  row) can flip it, and that's recorded as having changed his mind
     conflicts    some opinions pull against each other ("I should save" vs "I deserve nice things"); when both are held
                  strongly, it's dissonance (Festinger 1957), and the weaker one gives (or the conflict stays, noted)
     disagreeing  when someone he talks with holds the opposite, he can hold his ground (strong, certain) or move a little
   Deterministic. */
export interface Source { at: string; kind: 'profile' | 'lived' | 'told' | 'reflection'; what: string; who?: string; push: number }
export interface Op { id: string; topic: string; stance: number; words: [string, string]; confidence: number; certainty: number; n: number; sources: Source[]; changed?: Array<{ at: string; from: number; to: number; why: string }>; keys: string[] }
export interface OpinionsState { v: 1; ops: Record<string, Op>; conflicts: Array<{ a: string; b: string; at: string; resolved?: string }> }
const clamp = (n: number, a = -1, b = 1): number => (n < a ? a : n > b ? b : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** pairs that pull against each other when both are held (stance > 0.4) */
export const TENSIONS: Array<[string, string, string]> = [['save-money', 'treat-myself', 'saving vs. treating himself'], ['code-career', 'dad-trade', 'his CS path vs. his dad\'s "real trade"'], ['own-place', 'stay-home', 'his own place vs. staying home']];

/** the live opinions, for the conversation prompt (identity/prompt.ts): null until LIFE runs */
export const LIVE: { get: (() => Array<{ id: string; topic: string; stance: string; strength: number; why: string; keys: string[] }>) | null } = { get: null };

export class Opinions {
  s: OpinionsState;
  constructor(s: OpinionsState | null, profile: Array<{ id: string; topic: string; stance: string; strength: number; why: string; keys: string[] }> = []) {
    this.s = s && s.v === 1 ? s : { v: 1, ops: {}, conflicts: [] };
    for (const p of profile) if (!this.s.ops[p.id]) this.s.ops[p.id] = { id: p.id, topic: p.topic, stance: p.strength, words: [p.stance, 'not anymore: ' + p.stance], confidence: p.strength, certainty: 0.6, n: 3, sources: [{ at: '2026-11-01T00:00:00Z', kind: 'profile', what: p.why, push: p.strength }], keys: p.keys };
    for (const [a, b, topic] of TENSIONS) for (const [id, w] of [[a, topic.split(' vs. ')[0]], [b, topic.split(' vs. ')[1]]]) if (!this.s.ops[id]) this.s.ops[id] = { id, topic: w, stance: id === 'save-money' ? 0.5 : id === 'code-career' ? 0.6 : id === 'dad-trade' ? 0.15 : id === 'stay-home' ? 0.3 : id === 'treat-myself' ? 0.3 : 0.35, /* (below the "torn" line at the start: dissonance has to come from what he lives) */ words: ['for ' + w, 'against ' + w], confidence: 0.5, certainty: 0.3, n: 1, sources: [{ at: '2026-11-01T00:00:00Z', kind: 'profile', what: 'where he started', push: 0 }], keys: [] };
  }
  get(id: string): Op | null { return this.s.ops[id] || null; }
  /** evidence about an opinion (push −1…1 toward against/for), from a source with a weight (0–1) */
  evidence(id: string, push: number, weight: number, src: Omit<Source, 'push'>, init?: { topic: string; words: [string, string]; keys?: string[] }): { flipped: boolean; op: Op } | null {
    let o = this.s.ops[id]; if (!o) { if (!init) return null; o = this.s.ops[id] = { id, topic: init.topic, stance: 0, words: init.words, confidence: 0, certainty: 0, n: 0, sources: [], keys: init.keys || [] }; }
    const agrees = Math.sign(push) === Math.sign(o.stance) || o.stance === 0; const resist = agrees ? 1 : 1 / (1 + o.certainty * 2 + Math.abs(o.stance)); // (contrary evidence counts for less the surer he is)
    const before = o.stance; o.stance = r3(clamp(o.stance + (push - o.stance * 0.2) * weight * 0.35 * resist)); o.n++;
    const consistent = o.sources.slice(-6).filter((x) => Math.sign(x.push) === Math.sign(push)).length / Math.max(1, Math.min(6, o.sources.length));
    o.certainty = r3(clamp(Math.min(1, o.n / 12) * (0.4 + 0.6 * consistent), 0, 1)); o.confidence = r3(clamp(Math.abs(o.stance) * (0.6 + 0.4 * o.certainty) + (src.kind === 'lived' ? 0.05 : 0), 0, 1));
    o.sources = [...o.sources, { ...src, push: r3(push) }].slice(-12);
    const flipped = before !== 0 && Math.sign(before) !== Math.sign(o.stance) && Math.abs(o.stance) > 0.1;
    if (flipped) o.changed = [...(o.changed || []), { at: src.at, from: before, to: o.stance, why: src.what }].slice(-6);
    return { flipped, op: o };
  }
  /** what he'd say about it (null if he has no real opinion) */
  say(id: string): string | null { const o = this.s.ops[id]; if (!o || Math.abs(o.stance) < 0.2) return null; return (o.stance > 0 ? o.words[0] : o.words[1]) + (o.certainty < 0.35 ? ' (from not much, honestly)' : ''); }
  /** someone he talks with holds the opposite: does he hold his ground? (strong and certain: yes) */
  disagree(id: string, theirStance: number, closeness: number, trust: number, at: Date, who: string): 'holds' | 'moves' | 'agrees' {
    const o = this.s.ops[id]; if (!o) return 'agrees'; if (Math.sign(theirStance) === Math.sign(o.stance)) return 'agrees';
    const r = this.evidence(id, theirStance, 0.25 * (closeness * 0.5 + trust * 0.5), { at: at.toISOString(), kind: 'told', what: who + ' thinks otherwise', who }); return r && Math.abs(r.op.stance - o.stance) < 0.02 ? 'holds' : 'moves';
  }
  /** opposing opinions both held strongly: dissonance; the weaker gives a little (or it stays, noted) */
  dissonance(at: Date): Array<{ a: string; b: string; text: string }> {
    const out: Array<{ a: string; b: string; text: string }> = [];
    for (const [a, b, topic] of TENSIONS) { const A = this.s.ops[a], B = this.s.ops[b]; if (!A || !B || A.stance < 0.4 || B.stance < 0.4) continue;
      const weak = A.confidence <= B.confidence ? A : B; weak.stance = r3(weak.stance - 0.05); const open = this.s.conflicts.find((c) => c.a === a && c.b === b && !c.resolved); if (!open) { this.s.conflicts = [...this.s.conflicts, { a, b, at: at.toISOString() }].slice(-20); out.push({ a, b, text: 'Torn: ' + topic }); }
      if (weak.stance < 0.4 && open) open.resolved = at.toISOString(); }
    return out;
  }
  /** the opinions as the conversation prompt reads them */
  live(): Array<{ id: string; topic: string; stance: string; strength: number; why: string; keys: string[] }> {
    return Object.values(this.s.ops).filter((o) => o.keys.length && Math.abs(o.stance) >= 0.2).map((o) => { const last = o.sources[o.sources.length - 1]; const ch = o.changed && o.changed[o.changed.length - 1]; return { id: o.id, topic: o.topic, stance: this.say(o.id) || o.words[0], strength: o.confidence, why: (ch ? 'you changed your mind (' + ch.why + '); ' : '') + (last ? last.what : '') + (o.certainty < 0.35 ? '; you don\'t have much to go on' : ''), keys: o.keys }; });
  }
  view(): Record<string, unknown> { return { opinions: Object.values(this.s.ops).sort((a, b) => b.confidence - a.confidence).slice(0, 16).map((o) => ({ topic: o.topic, says: this.say(o.id), stance: o.stance, confidence: o.confidence, certainty: o.certainty, sources: o.sources.slice(-3).map((x) => x.kind + ': ' + x.what + (x.who ? ' (' + x.who + ')' : '')), changed: o.changed || [] })), conflicts: this.s.conflicts.slice(-5) }; }
}
