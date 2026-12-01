/* Looking back (roadmap §35 reflection and self-evaluation, §50 internal conflict: hesitation and regret as processes;
   PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §3). Not generic "I did great this week": every item comes from his own
   record, and it can be wrong in the direction his self-image leans.

     the weekly look back   on a quiet evening at the end of the week, he goes over what actually happened: promises kept
                            and broken, what turned out better or worse than he expected (the enjoyment predictor's
                            errors), skills that moved, his projects, money, grades. Strengths and weaknesses come out of
                            those numbers, and his self-image filters them: confident, he credits himself more and
                            discounts the misses (self-serving attribution: Mezulis et al. 2004); low, the reverse
                            (Pyszczynski & Greenberg 1987). Each item can move an opinion about himself or a goal
                            (a stalled project gets reconsidered; a week of eating out on the card makes "I should save"
                            stronger)
     hesitation             when two options are nearly tied, he goes back and forth before choosing (a decision conflict:
                            Janis & Mann 1977; choosing between close options takes longer: the drift-diffusion account,
                            Ratcliff & McKoon 2008): it takes time, and the runner-up is remembered
     regret                 when what he chose turns out clearly worse than he expected and the runner-up was close, he
                            regrets it: comparing with the option not taken (Zeelenberg & Pieters 2007). It stings more
                            when the choice was his alone, and it teaches (the enjoyment predictor already learns; regret
                            also becomes a lesson in what he'd do next time)
   Deterministic. */
export interface Review { at: string; week: string; items: Array<{ text: string; valence: number; kind: 'kept' | 'broke' | 'better' | 'worse' | 'skill' | 'project' | 'money' | 'grade' }>; strengths: string[]; weaknesses: string[]; bias: number }
export interface ReflectionState { v: 1; reviews: Review[]; hesitations: Array<{ at: string; a: string; b: string; minutes: number }>; regrets: Array<{ at: string; chose: string; over: string; text: string }> }

export class Reflection {
  s: ReflectionState;
  constructor(s: ReflectionState | null) { this.s = s && s.v === 1 ? s : { v: 1, reviews: [], hesitations: [], regrets: [] }; }
  /** the weekly look back, from his records; his confidence (0–1) tilts how he reads them */
  review(at: Date, week: string, o: { kept: number; broke: number; better: Array<{ what: string; by: number }>; worse: Array<{ what: string; by: number }>; skills: Array<{ skill: string; by: number }>; projects: Array<{ title: string; status: string; progress: number }>; cardSpending: number; grades: Array<{ title: string; score: number; expected: number }>; confidence: number }): Review | null {
    if (this.s.reviews.some((r) => r.week === week)) return null;
    const bias = Math.round((o.confidence - 0.5) * 100) / 100; const items: Review['items'] = [];
    if (o.kept + o.broke > 0) items.push({ kind: o.broke > o.kept ? 'broke' : 'kept', text: 'Kept ' + o.kept + ' of ' + (o.kept + o.broke) + ' things he said he\'d do' + (o.broke ? (bias > 0.1 ? ' (stuff came up)' : bias < -0.1 ? ' (he let people down again)' : '') : ''), valence: o.kept >= o.broke ? 0.3 : -0.4 + bias * 0.3 });
    for (const b of o.better.slice(0, 2)) items.push({ kind: 'better', text: b.what + ' was better than he expected', valence: 0.3 });
    for (const w of o.worse.slice(0, 2)) items.push({ kind: 'worse', text: w.what + ' was worse than he thought it\'d be', valence: -0.2 });
    for (const s of o.skills) if (Math.abs(s.by) >= 0.01) items.push({ kind: 'skill', text: (s.by > 0 ? 'Getting better at ' : 'Rusty at ') + s.skill.replace('_', ' '), valence: s.by > 0 ? 0.3 : -0.2 });
    for (const p of o.projects) items.push({ kind: 'project', text: p.status === 'active' ? (p.progress < 0.2 ? 'Hasn\'t really moved on ' + p.title : 'Making progress on ' + p.title) : (p.status === 'finished' ? 'Finished ' : 'Dropped ') + p.title, valence: p.status === 'finished' ? 0.5 : p.status === 'active' ? (p.progress < 0.2 ? -0.2 : 0.2) : -0.1 });
    if (o.cardSpending > 60) items.push({ kind: 'money', text: '$' + Math.round(o.cardSpending) + ' on his card this week, mostly food out', valence: -0.3 });
    for (const g of o.grades) items.push({ kind: 'grade', text: g.title + ': ' + g.score + (g.score >= g.expected ? ' (better than he thought)' : ' (worse than he thought)'), valence: g.score >= g.expected ? 0.3 : -0.3 });
    const credit = (x: Review['items'][number]): number => x.valence + (x.valence > 0 ? bias * 0.2 : bias * 0.2); // (his self-image leans the reading)
    const strengths = items.filter((x) => credit(x) > 0.2).map((x) => x.text).slice(0, 3), weaknesses = items.filter((x) => credit(x) < -0.15).map((x) => x.text).slice(0, 3);
    const r: Review = { at: at.toISOString(), week, items, strengths, weaknesses, bias }; this.s.reviews = [...this.s.reviews, r].slice(-26); return r;
  }
  hesitated(at: Date, a: string, b: string, minutes: number): void { this.s.hesitations = [...this.s.hesitations, { at: at.toISOString(), a, b, minutes }].slice(-40); }
  regret(at: Date, chose: string, over: string, text: string): void { this.s.regrets = [...this.s.regrets, { at: at.toISOString(), chose, over, text }].slice(-30); }
  view(): Record<string, unknown> { const r = this.s.reviews[this.s.reviews.length - 1]; return { lastReview: r || null, hesitations: this.s.hesitations.slice(-6).reverse(), regrets: this.s.regrets.slice(-6).reverse() }; }
}
