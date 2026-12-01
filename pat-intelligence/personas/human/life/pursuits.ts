/* What he takes up on his own (roadmap §27 curiosity, §30 initiative, §32 interests and hobbies, §33 long-term projects;
   PatOS 4.6.0 beta 15; docs/FELIX-PART3.md §1). Nobody tells him to: interests rise and fall with what he does, curiosity
   comes from what he runs into, and projects are his own, with steps, setbacks, changes of direction, endings.

     interests   his profile's loves (Barça, PC hardware, code, games, music…) are a starting point, not a constant: each
                 session that goes well strengthens one, weeks without it let it fade, and a cue (a friend into it, a
                 match on TV) can bring a dormant one back (interest development: Hidi & Renninger 2006, from triggered
                 situational interest to a well-developed individual one, and back down when it isn't sustained)
     curiosity   from exposure (a friend who's into something, something in the world, a video), novelty (how unfamiliar
                 it is), the information gap (he knows enough to know what he doesn't: Loewenstein 1994) and his
                 openness and boredom (Berlyne 1960; boredom pushes toward novelty: Bench & Lench 2013). When it tips, he
                 tries it; how well it fits him is drawn once (neither he nor the model knows it) and comes out session by
                 session
     hobbies     tried, kept or dropped; several compete for the same evenings (only one can win an evening)
     projects    his own, born from a strong interest or a need (money tight + PC skill: flip a broken PC). Steps, progress
                 from his skill and focus, setbacks (a bug, a ruined roll of film), sometimes a change of direction, and
                 an end: finished (pride, what he learned, sometimes money) or abandoned when the value no longer
                 justifies the effort (expectancy × value: Eccles & Wigfield 2002; disengaging from goals that stop
                 being attainable is healthy: Wrosch et al. 2003)
   The catalogue of hobbies and projects is authored from his life (who he knows, what's in Verdun, what he can afford);
   everything that happens with them is decided by his state and the dice. Deterministic. */
import { dice } from '../cognition/core/dice.ts';

export interface Hobby { id: string; name: string; nameFr: string; place: string; cue: string; cost: number; season?: number[]; interest?: string }
export const HOBBIES: Hobby[] = [
  { id: 'photography', name: 'film photography', nameFr: 'la photo argentique', place: 'park', cue: 'amira', cost: 15 },
  { id: 'bass', name: 'playing bass', nameFr: 'jouer de la basse', place: 'home', cue: 'noemie', cost: 140 },
  { id: 'bouldering', name: 'bouldering', nameFr: 'l\'escalade de bloc', place: 'gym', cue: 'jay', cost: 20 },
  { id: 'chess', name: 'chess (online, then at the café)', nameFr: 'les échecs', place: 'home', cue: 'youtube', cost: 0 },
  { id: 'electronics', name: 'Arduino and electronics', nameFr: 'l\'Arduino pis l\'électronique', place: 'home', cue: 'shop', cost: 45, interest: 'pc' },
  { id: 'cooking', name: 'cooking real meals', nameFr: 'cuisiner pour vrai', place: 'home', cue: 'youtube', cost: 25, interest: 'food' },
  { id: 'running', name: 'running by the river', nameFr: 'courir au bord du fleuve', place: 'park', cue: 'world', cost: 0, season: [5, 6, 7, 8, 9, 10] },
  { id: 'futsal', name: 'a futsal league', nameFr: 'une ligue de futsal', place: 'gym', cue: 'world', cost: 10, season: [10, 11, 12, 1, 2, 3, 4], interest: 'soccer-playing' }, /* (beta 21: indoor soccer through the winter, a weekly league) */
  { id: 'pickup', name: 'pickup soccer', nameFr: 'du soccer pickup', place: 'park', cue: 'world', cost: 0, season: [6, 7, 8, 9], interest: 'soccer-playing' }
];
export interface ProjectDef { id: string; title: string; titleFr: string; from: string; activity: 'project' | 'hobby'; steps: string[]; money?: number; season?: number[] }
export const PROJECTS: ProjectDef[] = [
  { id: 'stats-site', title: 'a Rocket League stats site for him and Jay', titleFr: 'un site de stats Rocket League pour lui pis Jay', from: 'code', activity: 'project', steps: ['pick a stack', 'pull their match history', 'charts that don\'t look ugly', 'put it online', 'show Jay'] },
  { id: 'pc-flip', title: 'flipping a broken PC from Marketplace', titleFr: 'retaper un PC brisé de Marketplace', from: 'pc', activity: 'project', steps: ['find a broken PC cheap', 'figure out what\'s wrong', 'fix it', 'clean it up', 'sell it'], money: 180 },
  { id: 'photo-zine', title: 'a little zine of his photos', titleFr: 'un petit zine de ses photos', from: 'photography', activity: 'hobby', steps: ['shoot three rolls', 'get them developed', 'pick twenty', 'print it at the library', 'give one to Amira'] },
  { id: 'five-dishes', title: 'learning to cook five real dishes', titleFr: 'apprendre cinq vrais plats', from: 'cooking', activity: 'hobby', steps: ['his mom\'s pâté chinois', 'a real curry', 'fresh pasta', 'grand-maman\'s tourtière', 'have people over'] },
  { id: 'first-song', title: 'learning a whole song on bass', titleFr: 'apprendre une toune au complet à la basse', from: 'bass', activity: 'hobby', steps: ['the notes, slowly', 'the riff up to speed', 'the whole thing once', 'play it for Noémie'] },
  { id: 'arduino-light', title: 'an LED strip that flashes when Barça scores', titleFr: 'une lumière DEL qui flashe quand le Barça score', from: 'electronics', activity: 'hobby', steps: ['wire the strip', 'read the score feed', 'make it flash', 'test it on a real match'] },
  { id: 'malenia', title: 'finally beating Malenia', titleFr: 'enfin battre Malenia', from: 'games', activity: 'hobby', steps: ['learn the waterfowl dance', 'reach phase two', 'beat her'] }
];
export interface InterestS { love: number; last: string | null; status: 'active' | 'dormant'; sessions: number; fit?: number; since?: string; tried?: boolean }
export interface Project { id: string; title: string; titleFr: string; from: string; activity: 'project' | 'hobby'; steps: Array<{ text: string; done: boolean }>; progress: number; setbacks: number; status: 'active' | 'finished' | 'abandoned'; started: string; last: string | null; ended?: string; pivot?: string; learned: string[]; /** (an offered, paid project) */ money?: number }
export interface PursuitsState { v: 1; interests: Record<string, InterestS>; projects: Project[]; current: string | null; curious: { id: string; since: string } | null; log: Array<{ at: string; what: string }> }
export type PursuitEvent = { kind: 'curious' | 'tried' | 'kept' | 'faded' | 'returned' | 'project' | 'step' | 'setback' | 'pivot' | 'finished' | 'abandoned'; id: string; text: string; money?: number };
const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
const days = (a: string | null, t: number): number => (a ? (t - Date.parse(a)) / 864e5 : 999);

export class Pursuits {
  s: PursuitsState;
  constructor(s: PursuitsState | null, profile: Array<{ id: string; love: number }> = []) {
    this.s = s && s.v === 1 ? s : { v: 1, interests: {}, projects: [], current: null, curious: null, log: [] };
    for (const p of profile) if (!this.s.interests[p.id]) this.s.interests[p.id] = { love: p.love, last: null, status: 'active', sessions: 0 };
  }
  love(id: string): number { const x = this.s.interests[id]; return x && x.status === 'active' ? x.love : 0; }
  hobby(): Hobby | null { return HOBBIES.find((h) => h.id === this.s.current) || null; }
  active(): Project[] { return this.s.projects.filter((p) => p.status === 'active'); }
  private note(at: Date, what: string): void { this.s.log = [...this.s.log, { at: at.toISOString(), what }].slice(-40); }

  /** a session with one of his interests (from an activity): how it went (0–1) moves the love up or down */
  engaged(id: string, at: Date, quality: number): void { const x = this.s.interests[id]; if (!x) return; x.last = at.toISOString(); x.sessions++; if (x.status === 'dormant') x.status = 'active'; x.love = r3(clamp(x.love + (quality - 0.5) * 0.06 + 0.005)); }
  /** a hobby session: its fit comes out over sessions (drawn once, unknown to him) */
  session(id: string, at: Date, o: { mood: number; skill: number }): { quality: number; first: boolean } {
    const x = this.s.interests[id] || (this.s.interests[id] = { love: 0.3, last: null, status: 'active', sessions: 0 }); const first = !x.tried; x.tried = true;
    if (x.fit === undefined) x.fit = r3(0.2 + dice('fit-hobby:' + id) * 0.7);
    const q = r3(clamp(x.fit * 0.6 + (o.mood - 0.5) * 0.3 + o.skill * 0.2 + (dice('hob:' + id + at.toISOString()) - 0.5) * 0.4 + (first ? 0.1 : 0)));
    this.engaged(id, at, q); return { quality: q, first };
  }
  /** once a day: curiosity, fading and returning, new projects, giving up */
  day(at: Date, o: { date: string; month: number; openness: number; boredom: number; anxiety: number; pressure: number; pcSkill: number; codeSkill: number; friends: Record<string, string[]>; world: string[]; money: number }): PursuitEvent[] {
    const out: PursuitEvent[] = []; const t = at.getTime(); const d = (k: string): number => dice('purs:' + k + ':' + o.date);
    // fading and returning
    for (const [id, x] of Object.entries(this.s.interests)) {
      const idle = days(x.last, t); if (x.status === 'active' && idle > 14) { x.love = r3(clamp(x.love - 0.006)); if (x.love < 0.22 && x.tried !== undefined) { x.status = 'dormant'; out.push({ kind: 'faded', id, text: 'He hasn\'t touched ' + this.name(id) + ' in weeks; the interest faded' }); if (this.s.current === id) this.s.current = null; } }
      else if (x.status === 'dormant') { const h = HOBBIES.find((y) => y.id === id); const cue = !!h && (Object.values(o.friends).some((list) => list.some((i) => i.includes(h.id.slice(0, 5)))) || o.world.some((w) => w.includes(id))); if (cue && d('return:' + id) < 0.05) { x.status = 'active'; x.love = r3(Math.max(x.love, 0.4)); this.s.current = id; out.push({ kind: 'returned', id, text: 'Got back into ' + this.name(id) }); } }
    }
    // curiosity: something he's exposed to, unfamiliar, with a gap he can feel
    if (!this.s.curious) for (const h of HOBBIES) {
      const x = this.s.interests[h.id]; if (x && (x.tried || x.status === 'dormant')) continue; if (h.season && !h.season.includes(o.month)) continue;
      const exposed = h.cue === 'world' ? 0.5 : h.cue === 'youtube' ? 0.35 : h.cue === 'shop' ? 0.4 : (o.friends[h.cue] || []).length ? 0.8 : 0.45; const base = h.interest ? this.love(h.interest) : 0;
      const p = 0.0025 * exposed * (0.5 + o.openness) * (1 + o.boredom * 1.5) * (1 - o.anxiety * 0.5) * (1 + base) * (h.cost > o.money * 0.5 ? 0.2 : 1);
      if (d('curious:' + h.id) < p) { this.s.curious = { id: h.id, since: at.toISOString() }; out.push({ kind: 'curious', id: h.id, text: 'Got curious about ' + h.name + (h.cue !== 'world' && h.cue !== 'youtube' && h.cue !== 'shop' ? ' (from ' + h.cue + ')' : '') }); break; }
    }
    if (this.s.curious && days(this.s.curious.since, t) > 21) this.s.curious = null; // (a curiosity that wasn't acted on, gone)
    // a project of his own: a strong interest without one, or a need
    if (this.active().length < 2) for (const pd of PROJECTS) {
      if (this.s.projects.some((p) => p.id === pd.id && (p.status === 'active' || (p.status === 'finished') || (p.ended && days(p.ended, t) < 120)))) continue;
      const lv = this.love(pd.from); const need = pd.id === 'pc-flip' ? (o.pressure > 0.4 && o.pcSkill > 0.55 ? 0.6 : 0) : 0; const skillOk = pd.activity === 'project' ? o.codeSkill > 0.35 || pd.id === 'pc-flip' : true;
      if (!skillOk || (lv < 0.6 && need === 0)) continue; if (d('proj:' + pd.id) >= 0.004 + need * 0.02 + Math.max(0, lv - 0.6) * 0.01) continue;
      const p: Project = { id: pd.id, title: pd.title, titleFr: pd.titleFr, from: pd.from, activity: pd.activity, steps: pd.steps.map((text) => ({ text, done: false })), progress: 0, setbacks: 0, status: 'active', started: at.toISOString(), last: null, learned: [] };
      this.s.projects = [...this.s.projects, p].slice(-20); this.note(at, 'started ' + p.title); out.push({ kind: 'project', id: p.id, text: 'Started a project of his own: ' + p.title }); break;
    }
    // giving up: no longer worth it (low value, no progress, repeated setbacks, weeks untouched)
    for (const p of this.active()) { const v = this.love(p.from) + (p.id === 'pc-flip' && o.pressure > 0.4 ? 0.3 : 0); const stale = days(p.last || p.started, t);
      if ((stale > 28 && v < 0.55) || (p.setbacks >= 3 && p.progress < 0.5 && d('quit:' + p.id) < 0.15)) { p.status = 'abandoned'; p.ended = at.toISOString(); this.note(at, 'gave up on ' + p.title); out.push({ kind: 'abandoned', id: p.id, text: 'Let go of ' + p.title + (p.setbacks >= 3 ? ' (too many things went wrong)' : ' (he stopped caring enough)') }); } }
    return out;
  }
  /** he tries the hobby he's curious about (the curiosity becomes a hobby, kept or not) */
  tryIt(at: Date): Hobby | null { const c = this.s.curious; if (!c) return null; const h = HOBBIES.find((x) => x.id === c.id) || null; this.s.curious = null; if (h) { this.s.current = h.id; this.s.interests[h.id] = this.s.interests[h.id] || { love: 0.35, last: null, status: 'active', sessions: 0, since: at.toISOString() }; this.note(at, 'tried ' + h.name); } return h; }
  /** a work session on a project: progress from skill and focus; a setback now and then; sometimes a change of direction */
  work(id: string, at: Date, o: { skill: number; focus: number; hours: number; key: string }): PursuitEvent[] {
    const p = this.s.projects.find((x) => x.id === id && x.status === 'active'); if (!p) return []; const out: PursuitEvent[] = []; p.last = at.toISOString();
    if (dice('setback:' + o.key + id) < 0.1) { p.setbacks++; p.progress = r3(Math.max(0, p.progress - 0.05)); const what = ({ 'stats-site': 'the API changed and broke everything', 'pc-flip': 'the motherboard was dead too', 'photo-zine': 'a whole roll came back blank', 'five-dishes': 'burned it', 'first-song': 'his fingers just won\'t', 'arduino-light': 'fried an LED', malenia: 'died 40 times' } as Record<string, string>)[id] || 'it went wrong';
      out.push({ kind: 'setback', id, text: p.title.charAt(0).toUpperCase() + p.title.slice(1) + ': ' + what });
      if (p.setbacks === 2 && !p.pivot && dice('pivot:' + o.key + id) < 0.4) { p.pivot = 'a simpler version'; out.push({ kind: 'pivot', id, text: 'Changed plans on ' + p.title + ': a simpler version' }); } return out; }
    p.progress = r3(clamp(p.progress + (0.05 + o.skill * 0.12) * Math.min(2, o.hours) * (0.5 + o.focus * 0.7) * (p.pivot ? 1.3 : 1)));
    const done = Math.floor(p.progress * p.steps.length + 1e-9); for (let i = 0; i < Math.min(done, p.steps.length); i++) if (!p.steps[i].done) { p.steps[i].done = true; out.push({ kind: 'step', id, text: p.title.charAt(0).toUpperCase() + p.title.slice(1) + ': ' + p.steps[i].text + ', done' }); }
    if (p.progress >= 1) { p.status = 'finished'; p.ended = at.toISOString(); p.learned = [p.steps[p.steps.length - 1].text, ...(p.setbacks ? ['that things break and you fix them'] : [])]; const pd = PROJECTS.find((x) => x.id === id); out.push({ kind: 'finished', id, text: 'Finished ' + p.title, money: pd?.money ?? p.money }); this.note(at, 'finished ' + p.title); }
    return out;
  }
  /** the active project an activity would advance (his most pressing one) */
  projectFor(activity: string): Project | null { return this.active().filter((p) => (activity === 'project' || activity === 'code') ? p.activity === 'project' : p.activity === 'hobby' && (p.from === this.s.current || p.from === 'games')).sort((a, b) => b.progress - a.progress)[0] || null; }
  name(id: string): string { return HOBBIES.find((h) => h.id === id)?.name || ({ barca: 'Barça', hockey: 'the Habs', pc: 'PC hardware', code: 'programming', games: 'video games', music: 'music', movies: 'movies', food: 'food', montreal: 'Montréal life', 'soccer-playing': 'playing soccer' } as Record<string, string>)[id] || id; }
  view(): Record<string, unknown> { return { interests: Object.entries(this.s.interests).sort((a, b) => b[1].love - a[1].love).map(([id, x]) => ({ id, name: this.name(id), love: x.love, status: x.status, sessions: x.sessions })), hobby: this.hobby()?.name || null, curious: this.s.curious ? this.name(this.s.curious.id) : null, projects: this.s.projects.slice(-8).reverse().map((p) => ({ title: p.title, status: p.status, progress: p.progress, steps: p.steps, setbacks: p.setbacks, pivot: p.pivot || null, learned: p.learned })), log: this.s.log.slice(-10).reverse() }; }
}
