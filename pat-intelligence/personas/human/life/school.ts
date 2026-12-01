/* School, as people (roadmap §44; PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §8). His fall 2026 semester of Computer Science
   Technology at Dawson (the 420.B0 program, authored): courses with their teachers, assignments that come back with a
   comment, office hours when something's going wrong, classmates he works with (social/population.ts: Priya, Olivier, Jo,
   Aïcha, Félix-Antoine, Mei).

     courses     each assignment belongs to a course with its teacher (the networks lab, the databases homework, the web
                 team project, finals)
     feedback    a grade comes back with the teacher's comment, from what he actually did: how far he got, how many
                 sessions it took, whether he handed it in late or unfinished, whether he went to office hours. Feedback
                 that's specific and about the work helps more than a number alone (Hattie & Timperley 2007); here it
                 moves how he sees himself in school and what the teacher thinks of him
     office hours when an assignment is at risk (due soon, not far along) and he's worried enough to ask: an hour at
                 Dawson; the next session on it goes further, and the teacher remembers that he came (help-seeking is
                 underused by students who need it most: Karabenick & Knapp 1991; anxiety and pride both hold it back)
   The courses and teachers are fictional and authored; grades are computed from his work (life/engine.ts). Deterministic. */
export interface Course { id: string; name: string; teacher: string; style: 'warm' | 'dry' | 'strict' }
export const COURSES: Course[] = [
  { id: 'networks', name: 'Network Administration', teacher: 'Mr. Okafor', style: 'dry' },
  { id: 'db', name: 'Databases II', teacher: 'Ms. Lemieux', style: 'strict' },
  { id: 'web', name: 'Web Server Applications (the team project)', teacher: 'Mr. Bastien', style: 'warm' },
  { id: 'hum', name: 'Humanities: Ethics', teacher: 'Ms. Rioux', style: 'warm' }
];
export interface SchoolState { v: 1; rapport: Record<string, number>; feedback: Array<{ at: string; course: string; teacher: string; score: number; comment: string }>; officeHours: Array<{ at: string; course: string; task: string }>; boost: Record<string, number> }
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

export class School {
  s: SchoolState;
  constructor(s: SchoolState | null) { this.s = s && s.v === 1 ? s : { v: 1, rapport: { networks: 0.5, db: 0.45, web: 0.6, hum: 0.55 }, feedback: [], officeHours: [], boost: {} }; }
  courseOf(title: string): Course { return COURSES.find((c) => (c.id === 'networks' && /network|réseau|lab/i.test(title)) || (c.id === 'db' && /database|données/i.test(title)) || (c.id === 'web' && /project|projet|web/i.test(title)) || (c.id === 'hum' && /ethic|humanit|essay/i.test(title))) || COURSES[0]; }
  /** the comment that comes back with a grade, from what he did */
  comment(o: { title: string; score: number; progress: number; sessions: number; late: boolean; went: boolean }): { course: Course; text: string } {
    const c = this.courseOf(o.title); const parts: string[] = [];
    if (o.progress < 0.6) parts.push(c.style === 'strict' ? 'Incomplete: sections 3 and 4 are missing.' : 'You stopped partway; what\'s there is on the right track.');
    else if (o.score >= 85) parts.push(c.style === 'dry' ? 'Correct and clean.' : 'Really solid work, the logic is clear.');
    else if (o.score >= 70) parts.push(c.style === 'strict' ? 'Works, but the queries aren\'t normalized.' : 'Good overall; the edge cases need more care.');
    else parts.push(c.style === 'warm' ? 'I know you can do better than this; come see me.' : 'Several errors. Review the chapter.');
    if (o.sessions <= 1 && o.score < 75) parts.push('This looks rushed.'); if (o.late) parts.push('Handed in late.'); if (o.went) parts.push('Glad you came to office hours: it shows.');
    const text = c.teacher + ' (' + c.name + '): "' + parts.join(' ') + '"'; this.s.feedback = [...this.s.feedback, { at: new Date().toISOString(), course: c.id, teacher: c.teacher, score: o.score, comment: parts.join(' ') }].slice(-20);
    this.s.rapport[c.id] = Math.round(clamp((this.s.rapport[c.id] ?? 0.5) + (o.score - 70) / 400 + (o.went ? 0.04 : 0)) * 1000) / 1000; return { course: c, text };
  }
  /** an assignment at risk that office hours could help with (due within 2 days, under 40% done) */
  atRisk(tasks: Array<{ id: string; title: string; due: string; progress: number; done: boolean }>, date: string): { id: string; title: string; course: Course } | null {
    const t = tasks.filter((x) => !x.done && x.progress < 0.4 && x.due >= date && (Date.parse(x.due) - Date.parse(date)) / 864e5 <= 2).sort((a, b) => a.due.localeCompare(b.due))[0]; return t ? { id: t.id, title: t.title, course: this.courseOf(t.title) } : null;
  }
  went(at: Date, task: string, title: string): Course { const c = this.courseOf(title); this.s.officeHours = [...this.s.officeHours, { at: at.toISOString(), course: c.id, task }].slice(-20); this.s.boost[task] = 0.15; this.s.rapport[c.id] = Math.round(clamp((this.s.rapport[c.id] ?? 0.5) + 0.05) * 1000) / 1000; return c; }
  wentFor(task: string): boolean { return this.s.officeHours.some((x) => x.task === task); }
  view(): Record<string, unknown> { return { courses: COURSES.map((c) => ({ ...c, rapport: this.s.rapport[c.id] })), feedback: this.s.feedback.slice(-6).reverse(), officeHours: this.s.officeHours.slice(-4).reverse() }; }
}
