/* Composing a dream from his own mind (the dreaming system, deterministic: no model). What dream research describes,
   as rules:
     day residue      the last day or two, weighted by how emotional and important it was (Freud's term; Fosse et
                      al. 2003: whole episodes rarely replay, fragments do)
     dream-lag        a bump for things 5–7 days old (Nielsen et al. 2004)
     concerns         what's on his mind: worries, unresolved readings of people, a promise he broke, something coming up
                      (the continuity hypothesis: Domhoff; Schredl)
     old memories     sometimes a fragment from long ago (childhood, his grandfather's camp)
     emotion          the dream's feeling comes from his own state and the fragments (anxious → being late, lost,
                      chased, exposed: threat simulation, Revonsuo 2000; good → flying, finding, reuniting)
     recombination    a setting from one fragment, people from another, a plot from a concern; then transformations: places
                      merge, people swap, impossible physics, time jumps, objects change (Hobson's bizarreness). REM late
                      in the night: more bizarre; N2: mundane, thought-like.
   Every element keeps where it came from (the memory id and its role). Nothing here is true of the world. */
import { dice } from '../cognition/core/dice.ts';
import type { Memory } from '../types.ts';
import { IDENTITY } from '../identity/profile.ts';

export type Role = 'setting' | 'person' | 'object' | 'concern' | 'old';
export interface Fragment { memory: string; role: Role; text: string; weight: number; people: string[]; places: string[] }
export interface Transformation { kind: 'merge-places' | 'swap-person' | 'impossible' | 'time-jump' | 'object-changes' | 'cant-do'; text: string }
export interface DreamPlan {
  stage: 'REM' | 'N1' | 'N2' | 'N3'; cycle: number; at: string;
  fragments: Fragment[]; plot: string; transformations: Transformation[];
  emotion: { valence: number; dominant: string; intensity: number };
  bizarreness: number;
  /** it escalated until the fear woke him */
  nightmare: boolean;
  /** dark, without waking him */
  distressing?: boolean;
  theme?: Theme | null;
  /** (research) its feeling step by step, REM's regulation that night, the threat in its fragments, his mood going to sleep */
  trajectory?: number[]; regulation?: number; threat?: number; preSleep?: Record<string, number>;
}

const r2 = (n: number): number => Math.round(n * 100) / 100;
export const PLACE_WORDS: Record<string, string> = { home: 'his room', dawson: 'Dawson', shop: 'the shop', gaby: 'Chez Gaby', dep: 'the dep', tims: 'the Tim\'s', library: 'the library', park: 'the river path', jay: 'Jay\'s basement', mile_end: 'the bar where Noémie plays' };
const NAMES: Record<string, string> = { jay: 'Jay', noemie: 'Noémie', amira: 'Amira', mom: 'his mom', dad: 'his dad', chloe: 'Chloé', karim: 'Karim', kevin: 'Kevin', biscuit: 'Biscuit', lise: 'Grand-maman Lise', real: 'Grand-papa Réal', nana: 'Nana', olivier: 'Olivier', priya: 'Priya' };

/** how much a memory pulls into tonight's dream (0 = not at all) */
export function pull(m: Memory, now: Date): number {
  if (m.kind === 'dream' || m.status !== 'active' || m.scope !== 'self') return 0;
  const ageD = (now.getTime() - Date.parse(m.when.start.length >= 10 ? m.when.start : m.recordedAt)) / 864e5;
  const emo = Math.min(1, Math.abs(m.valence) + Object.values(m.feelings || {}).reduce((s, v) => s + Math.abs(v || 0), 0));
  let w = 0;
  if (ageD >= 0 && ageD <= 2) w = 1.0 - ageD * 0.25; // (day residue)
  else if (ageD >= 5 && ageD <= 7.5) w = 0.55; // (dream-lag)
  else if (ageD > 365 && (m.kind === 'childhood' || m.permanent)) w = 0.18; // (old memories)
  else if (ageD > 2 && ageD < 60) w = 0.15;
  return r2(w * (0.4 + emo * 0.9 + m.importance * 0.6));
}

/** how much threat a memory carries for him (fear, shame, guilt, loss, conflict; his insecurities): 0–1 */
export function threatOf(m: Memory): number {
  const f = m.feelings || {}; const g = (k: string): number => Math.max(0, (f as Record<string, number>)[k] || 0);
  const t = g('fear') * 1.2 + g('anxiety') + g('embarrassment') + g('guilt') + g('shame') * 1.1 + g('sadness') * 0.6 + g('anger') * 0.5 + g('loneliness') * 0.5 + Math.max(0, -m.valence) * 0.5
    + (/(fail|late|lost|alone|died|death|sick|fired|broke up|ignored|embarrass|yelled|fight|bailed|cancel)/i.test(m.summary) ? 0.25 : 0)
    + (/(not good enough|a real trade|Biscuit.*old|never says|cooked)/i.test(m.summary) ? 0.3 : 0); // (his insecurities: identity/profile.ts › fears)
  return Math.min(1, t);
}
/** the theme a threatening fragment brings (what a bad dream is "about") */
export function themeOf(text: string, people: string[]): Theme {
  if (/(died|death|grand-papa|réal|real|biscuit.*old|sick|lost (him|her))/i.test(text) || people.includes('real')) return 'loss';
  if (/(exam|lab|project|due|fail|grade|class|teacher|cooked)/i.test(text)) return 'failure';
  if (/(embarrass|everyone saw|laughed|exposed|said something stupid)/i.test(text)) return 'exposure';
  if (people.some((p) => ['noemie', 'jay', 'amira', 'dad', 'mom', 'chloe'].includes(p)) && /(fight|mad|angry|ignored|bail|cancel|seeing someone|on read|upset)/i.test(text)) return 'rejection';
  if (/(late|metro|missed|shift|karim)/i.test(text)) return 'late';
  return 'chased';
}
/** (research) the unfolding's parameters, and switches to remove a mechanism (ablations); the system never changes them */
export const DREAM_PARAMS = { regulation: 0.75, threat: 0.15, surge: 0.035, jump: 0.15, use: { regulation: true, threat: true, association: true, surge: true, fears: true, carryover: true } };
export type Theme = 'late' | 'chased' | 'failure' | 'exposure' | 'rejection' | 'loss';
const PLOT_BY_THEME: Record<Theme, string[]> = {
  late: ['he\'s late and can\'t get there', 'the metro keeps going past his stop'],
  chased: ['something is chasing him and his legs won\'t move', 'someone is in the house and he can\'t turn on the lights'],
  failure: ['there\'s an exam he never studied for', 'he hands in the project and it\'s blank'],
  exposure: ['everyone can see something embarrassing about him', 'he says something and everyone goes quiet'],
  rejection: ['everyone leaves without him', 'his phone won\'t type the message he needs to send, and she\'s walking away'],
  loss: ['he\'s looking for Biscuit and can\'t find him', 'Grand-papa Réal is at the camp but won\'t turn around']
};

/** a dream unfolding (the same process for every dream: ordinary, bizarre, distressing, nightmare). It starts from a
 *  fragment and moves by association (shared people, places, feelings), each step pulling its feeling toward the
 *  fragment's and pushed darker by its threat, while REM's emotional regulation pulls it back toward calm (weaker when
 *  he went to sleep stressed). A nightmare is a dream whose feeling escalates past the point where the arousal wakes
 *  him; a distressing dream gets dark without waking him. A hard day makes that more likely, never certain. Themes from
 *  recent bad dreams are sensitized for a while (recurring possible, not guaranteed). */
/** his standing fears (identity/profile.ts › fears) as dream material: always there, whatever the day was */
export function fearMemories(): Memory[] {
  return String((IDENTITY as unknown as { fears?: string }).fears || '').split(';').map((x) => x.trim()).filter(Boolean).map((f, i) => ({ id: 'fear:' + i, kind: 'emotional', summary: f, lang: 'en', when: { start: '2020-01-01', precision: 'year' }, recordedAt: '2020-01-01T00:00:00.000Z', source: 'seed', provenance: 'seed', people: /dad/.test(f) ? ['dad'] : /Biscuit/.test(f) ? ['biscuit'] : /No[ée]mie/.test(f) ? ['noemie'] : [], places: [], tags: ['fear'], importance: 0.6, feelings: { anxiety: 0.3, fear: 0.2 }, valence: -0.5, vividness: 0.6, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 }) as Memory);
}

export function compose(o: { memories: Memory[]; now: Date; key: string; stage: 'REM' | 'N1' | 'N2' | 'N3'; cycle: number; concerns: Array<{ text: string; valence: number; memory?: string }>; mood: { anxiety: number; sadness: number; happiness: number; excitement: number; loneliness: number }; themes?: Partial<Record<Theme, number>> }): DreamPlan | null {
  const d = (k: string): number => dice(o.key + ':' + k);
  const stress0 = Math.min(1, o.mood.anxiety * 0.8 + o.mood.sadness * 0.4);
  const pool = [...o.memories.map((m) => ({ m, w: pull(m, o.now), t: threatOf(m) })).filter((x) => x.w > 0).sort((a, b) => b.w - a.w).slice(0, 30),
    ...(DREAM_PARAMS.use.fears ? fearMemories() : []).map((m) => ({ m, w: Math.round((0.12 + stress0 * 0.15) * 100) / 100, t: threatOf(m) }))]; // (his standing fears: a little pull any night, more when stressed)
  if (!pool.length) return null;
  const themes = o.themes || {};
  const pick = (k: string, from: typeof pool, weight: (x: typeof pool[number]) => number): typeof pool[number] | null => { const ws = from.map(weight); const tot = ws.reduce((s, x) => s + x, 0); if (!tot) return null; let r = d(k) * tot; for (let i = 0; i < from.length; i++) { r -= ws[i]; if (r <= 0) return from[i]; } return from[from.length - 1]; };
  // the unfolding: a seed, then associations
  const steps = o.stage === 'REM' ? 3 + Math.min(3, Math.floor(o.cycle / 2)) : o.stage === 'N2' ? 2 : 1; // (N1: a hypnagogic image; N2: a short thought-like sequence; N3: a fragment)
  const path: typeof pool = []; let cur = pick('seed', pool, (x) => x.w); if (!cur) return null; path.push(cur);
  const stress = Math.min(1, o.mood.anxiety * 0.8 + o.mood.sadness * 0.4);
  const regulation = DREAM_PARAMS.use.regulation ? Math.max(0.15, (o.stage === 'REM' ? DREAM_PARAMS.regulation : 0.9) - stress * 0.3) : 0; // (REM sleep regulates emotion; stress weakens it)
  let e = Math.max(-1, Math.min(1, cur.m.valence * 0.4 - cur.t * 0.15 + (o.mood.happiness - o.mood.anxiety) * 0.15 + (d('start') - 0.5) * 0.5));
  const traj: number[] = [Math.round(e * 100) / 100];
  for (let k = 1; k < steps; k++) {
    const c = cur!; const rest = pool.filter((x) => !path.includes(x)); if (!rest.length) break;
    const assoc = (x: typeof pool[number]): number => { const sp = (x.m.people || []).filter((p) => (c.m.people || []).includes(p)).length, pl = (x.m.places || []).filter((p) => (c.m.places || []).includes(p)).length; const fe = Math.sign(x.m.valence) === Math.sign(c.m.valence) ? 0.3 : 0; const th = themes[themeOf(x.m.summary, x.m.people || [])] || 0; return x.w * (0.3 + sp * 0.8 + pl * 0.6 + fe) * (1 + (e < -0.2 ? x.t : 0) + th); }; // (a dark dream finds dark associations; sensitized themes come back)
    const jump = !DREAM_PARAMS.use.association || d('jump' + k) < DREAM_PARAMS.jump; // (an unexpected association: anything at all, old memories and fears included)
    const next = pick('step' + k, rest, jump ? (x) => x.w + 0.05 : assoc); if (!next) break; path.push(next); cur = next;
    e = e + 0.4 * (next.m.valence * 0.5 - e) - (DREAM_PARAMS.use.threat ? next.t * DREAM_PARAMS.threat : 0) + regulation * (0 - e) * 0.5 + (d('drift' + k) - 0.5) * 0.55;
    if (DREAM_PARAMS.use.surge && o.stage === 'REM' && d('surge' + k) < DREAM_PARAMS.surge) e -= 0.45; // (a spontaneous surge of fear in REM, unrelated to the day: REM's limbic activation)
    e = Math.max(-1, Math.min(1, e)); traj.push(Math.round(e * 100) / 100);
  }
  // the concern woven in (what's on his mind becomes part of the story)
  const concern = o.concerns.length && d('use-concern') < 0.7 ? o.concerns[Math.floor(d('concern') * o.concerns.length)] : null;
  if (concern) { e = Math.max(-1, Math.min(1, e + concern.valence * 0.25)); traj.push(Math.round(e * 100) / 100); }
  const frags: Fragment[] = []; const roleFor = (i: number, x: typeof pool[number]): Role => (i === 0 && (x.m.places || []).some((p) => PLACE_WORDS[p]) ? 'setting' : (x.m.people || []).some((p) => NAMES[p]) ? 'person' : (Date.now() - Date.parse(x.m.recordedAt)) / 864e5 > 365 || x.m.kind === 'childhood' ? 'old' : 'object');
  path.forEach((x, i) => frags.push({ memory: x.m.id, role: roleFor(i, x), text: x.m.summary, weight: Math.round(x.w * 100) / 100, people: x.m.people || [], places: x.m.places || [] }));
  if (!frags.some((f) => f.role === 'setting')) { const withPlace = path.find((x) => (x.m.places || []).some((p) => PLACE_WORDS[p])); if (withPlace) frags.find((f) => f.memory === withPlace.m.id)!.role = 'setting'; }
  if (concern && concern.memory) frags.push({ memory: concern.memory, role: 'concern', text: concern.text, weight: 1, people: [], places: [] });
  const low = Math.min(...traj), end = traj[traj.length - 1];
  const intensity = Math.round(Math.min(1, Math.max(Math.abs(low), Math.abs(end)) * 0.9 + (o.stage === 'REM' ? 0.15 : 0)) * 100) / 100;
  const rising = traj.length >= 3 && traj[traj.length - 1] <= traj[traj.length - 2] && traj[traj.length - 1] < traj[traj.length - 3]; // (escalating at the end: still falling, or pinned at its darkest, never recovering)
  const nightmare = o.stage === 'REM' && end < -0.6 && end <= low + 0.05 && rising; // (it ends at its darkest, still falling: the fear wakes him)
  const mean = traj.reduce((x, y) => x + y, 0) / traj.length; const distressing = !nightmare && (mean < -0.4 || end < -0.5); // (dark for most of it, or ending dark: a passing dip isn't a bad dream)
  const valence = Math.round(end * 100) / 100;
  const darkest = path.reduce((a, x) => (x.t > a.t ? x : a), path[0]);
  const theme = valence < -0.25 || distressing || nightmare ? themeOf(darkest.m.summary + ' ' + (concern ? concern.text : ''), darkest.m.people || []) : null;
  const PLOTS_GOOD = ['he can fly, a little above the street', 'he finds a room in the house he never knew was there', 'everyone is there and it\'s easy', 'he wins something and nobody is surprised'];
  const PLOTS_FLAT = ['he\'s looking for something he put down a second ago', 'he\'s waiting for something that keeps not starting', 'he\'s explaining something to someone who keeps changing the subject'];
  const plotList = theme ? PLOT_BY_THEME[theme] : valence > 0.25 ? PLOTS_GOOD : PLOTS_FLAT; const plot = plotList[Math.floor(d('plot') * plotList.length)];
  const dominant = valence < -0.3 ? (nightmare || theme === 'chased' ? 'fear' : theme === 'loss' ? 'sadness' : theme === 'exposure' ? 'embarrassment' : 'anxiety') : valence > 0.3 ? (o.mood.excitement > 0.3 ? 'excitement' : 'happiness') : o.mood.loneliness > 0.4 ? 'loneliness' : 'curiosity';
  const bizarreness = Math.round((o.stage === 'REM' ? Math.min(1, 0.35 + o.cycle * 0.1 + d('biz') * 0.3) : o.stage === 'N1' ? 0.25 + d('biz') * 0.3 : o.stage === 'N2' ? 0.1 + d('biz') * 0.2 : 0.05 + d('biz') * 0.1) * 100) / 100; // (N1 hypnagogic images are odd; N2 is mundane; N3 barely anything)
  const T: Transformation[] = []; const places = frags.flatMap((f) => f.places).filter((p) => PLACE_WORDS[p]); const people = [...new Set(frags.flatMap((f) => f.people).filter((p) => NAMES[p]))];
  const n = Math.round(bizarreness * 3); const kinds: Transformation['kind'][] = ['merge-places', 'swap-person', 'impossible', 'time-jump', 'object-changes', 'cant-do'];
  for (let i = 0; i < n; i++) {
    const k = (nightmare && i === 0 ? 'cant-do' : kinds[Math.floor(d('t' + i) * kinds.length)]) as Transformation['kind']; if (T.some((t) => t.kind === k)) continue;
    if (k === 'merge-places' && new Set(places).size >= 2) { const [a, b] = [...new Set(places)]; T.push({ kind: k, text: PLACE_WORDS[a] + ' was also ' + PLACE_WORDS[b] }); }
    else if (k === 'merge-places') T.push({ kind: k, text: (PLACE_WORDS[places[0]] || 'the place') + ' had a door into Grand-maman Lise\'s kitchen in Jonquière' });
    else if (k === 'swap-person' && people.length >= 2) T.push({ kind: k, text: NAMES[people[0]] + ' was somehow ' + NAMES[people[1]] + ' at the same time' });
    else if (k === 'swap-person' && people.length) T.push({ kind: k, text: NAMES[people[0]] + ' had someone else\'s voice' });
    else if (k === 'impossible') T.push({ kind: k, text: ['the metro ran up the side of a building', 'the river was in the hallway', 'it snowed upward', 'the street kept getting longer'][Math.floor(d('imp' + i) * 4)] });
    else if (k === 'time-jump') T.push({ kind: k, text: ['he was 11 again for a moment', 'it was suddenly the next morning', 'it was summer at the camp, then not'][Math.floor(d('tj' + i) * 3)] });
    else if (k === 'object-changes') T.push({ kind: k, text: ['his phone turned into Grand-papa Réal\'s green fishing hat', 'the poutine was made of RAM sticks', 'his keyboard had letters he didn\'t know'][Math.floor(d('obj' + i) * 3)] });
    else if (k === 'cant-do') T.push({ kind: k, text: ['he couldn\'t read the words on the sign', 'he couldn\'t make his voice loud enough', 'his feet were too heavy to run'][Math.floor(d('cd' + i) * 3)] });
  }
  return { stage: o.stage, cycle: o.cycle, at: o.now.toISOString(), fragments: frags, plot, transformations: T, emotion: { valence, dominant, intensity }, bizarreness, nightmare, distressing, theme, trajectory: traj, regulation: Math.round(regulation * 100) / 100, threat: Math.round(path.reduce((s, x) => s + x.t, 0) / path.length * 100) / 100, preSleep: { ...o.mood } };
}

/** a plain telling of the plan, for when the model isn't there (the facts of the dream, no style) */
export function plainTelling(p: DreamPlan): string {
  const setting = p.fragments.find((f) => f.role === 'setting'); const place = setting ? (setting.places.map((x) => PLACE_WORDS[x]).find(Boolean) || 'somewhere I knew') : 'somewhere I knew';
  const who = [...new Set(p.fragments.flatMap((f) => f.people).filter((x) => NAMES[x]))].map((x) => NAMES[x].replace(/^his /, 'my '));
  return 'I was at ' + place.replace(/^his /, 'my ') + (who.length ? ' with ' + who.join(' and ') : '') + ' and ' + p.plot.replace(/\bhe'?s\b/g, 'I was').replace(/\bhis\b/g, 'my').replace(/\bhim\b/g, 'me').replace(/\bhe\b/g, 'I') + (p.transformations[0] ? '. ' + p.transformations[0].text.replace(/\bhis\b/g, 'my').replace(/\bhe\b/g, 'I').replace(/^./, (c) => c.toUpperCase()) : '') + '.';
}
