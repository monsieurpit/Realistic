/* His questions (Félix plan 10.2, C11): things he doesn't know and wants to, as objects with a life of their own. They
   replace the fixed list of "unresolved" things (autonomy.ts) for everything but deadlines and the show.

     generated     from his own state: an ambiguous reading of someone ("is Amira upset with me?"), a change in the world
                   he noticed without the reason ("what's going on at Chez Gaby?"), a fragment he can't place ("did that
                   really happen, or did I dream it?")
     prioritised   stakes × uncertainty, fading as days pass and as he goes over it without getting anywhere (thinking it
                   over again gives less and less)
     investigated  three ways: he thinks about it (idle moments), he asks someone who might know (when they're together:
                   they answer from what THEY know, characters.ts), or he checks (he sees the place again)
     resolved      with an answer and how he got it; or dropped after a week
   Deterministic, no model. His answers are what people told him or what he saw: their provenance says so. */
import type { Topic } from './core/types.ts';

export interface Question {
  id: string; text: string; topic: Topic;
  about: { kind: 'reading' | 'world' | 'dream'; ref: string; person?: string; entity?: string };
  stakes: number; uncertainty: number; createdAt: string;
  status: 'open' | 'resolved' | 'dropped';
  thoughts: number; lastThought?: string;
  investigations: Array<{ at: string; how: 'thought' | 'asked' | 'checked'; who?: string; result: string }>;
  answer?: { at: string; text: string; by: 'asked' | 'checked' | 'told' | 'evidence' };
}
export interface QuestionsState { v: 1; items: Question[] }

export class Questions {
  s: QuestionsState;
  constructor(s: QuestionsState | null) { this.s = s && s.v === 1 ? s : { v: 1, items: [] }; }
  /** a new question (one per thing it's about) */
  ask(q: Omit<Question, 'status' | 'thoughts' | 'investigations'>): Question {
    const had = this.s.items.find((x) => x.about.ref === q.about.ref && x.status === 'open'); if (had) return had;
    const x: Question = { ...q, status: 'open', thoughts: 0, investigations: [] }; this.s.items = [...this.s.items, x].slice(-80); return x;
  }
  open(): Question[] { return this.s.items.filter((q) => q.status === 'open'); }
  /** how much it pulls at him now */
  priority(q: Question, now: Date): number {
    const days = (now.getTime() - Date.parse(q.createdAt)) / 864e5;
    return Math.round(q.stakes * q.uncertainty * Math.exp(-days / 3) * Math.pow(0.7, q.thoughts) * 1000) / 1000; // (going over it again gives less each time)
  }
  /** the ones worth thinking about in an idle moment */
  top(now: Date, n = 2): Question[] { return this.open().filter((q) => !q.lastThought || now.getTime() - Date.parse(q.lastThought) > 3 * 3600e3).sort((a, b) => this.priority(b, now) - this.priority(a, now)).filter((q) => this.priority(q, now) > 0.05).slice(0, n); }
  thought(id: string, now: Date): void { const q = this.s.items.find((x) => x.id === id); if (!q) return; q.thoughts++; q.lastThought = now.toISOString(); q.investigations.push({ at: now.toISOString(), how: 'thought', result: 'went over it, no answer' }); }
  resolve(id: string, now: Date, text: string, by: NonNullable<Question['answer']>['by'], who?: string): Question | null {
    const q = this.s.items.find((x) => x.id === id && x.status === 'open'); if (!q) return null;
    q.status = 'resolved'; q.answer = { at: now.toISOString(), text, by }; if (by === 'asked' || by === 'checked') q.investigations.push({ at: now.toISOString(), how: by, who, result: text }); return q;
  }
  /** asked someone who didn't know: noted, still open */
  noAnswer(id: string, now: Date, who: string): void { const q = this.s.items.find((x) => x.id === id); if (q) { q.investigations.push({ at: now.toISOString(), how: 'asked', who, result: 'they didn\'t know' }); q.uncertainty = Math.round(q.uncertainty * 0.9 * 100) / 100; } }
  /** a week without an answer: it fades out */
  prune(now: Date): void { for (const q of this.open()) if (now.getTime() - Date.parse(q.createdAt) > 7 * 864e5) q.status = 'dropped'; this.s.items = this.s.items.filter((q) => q.status === 'open' || now.getTime() - Date.parse(q.createdAt) < 30 * 864e5); }
  stats(): { asked: number; resolved: number; dropped: number; byHow: Record<string, number> } { const byHow: Record<string, number> = {}; for (const q of this.s.items) if (q.answer) byHow[q.answer.by] = (byHow[q.answer.by] || 0) + 1; return { asked: this.s.items.length, resolved: this.s.items.filter((q) => q.status === 'resolved').length, dropped: this.s.items.filter((q) => q.status === 'dropped').length, byHow }; }
}
