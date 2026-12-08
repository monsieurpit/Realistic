/* Circuit (PatOS 4.6.0 beta 73): Léo, Pat Intelligence's third persona. A rookie racing driver who learns the world's Grand
   Prix circuits, on PatOS's Mac. Completely separate from Pat and Félix: his own identity, his own memory (<HOME>/racer),
   nothing shared with them but the model.
     - His car is physics.ts (grip that depends on the tyre, its temperature and wear, the rain, the fuel load; walls that
       end a run, gravel that slows it, track limits that delete a lap) on real circuit outlines (track.ts).
     - How he learns is learningEngine.ts: driving school behind the coach (imitation), practice generations (evolution),
       study sessions when he's stuck, and a notebook of where it goes wrong. The corpus (corpus.ts) is what the coach
       knows, and what his mind is reminded of at the right moment.
     - When he has mastered a circuit (or the PatOS account calls a weekend), he races it: qualifying, then twelve cars,
       pit stops, the weather, contact, the points, and a championship across the circuits (weekend.ts). Then on to the next.
     - His mind is the model: at the moments that matter (first lap, new best, stuck, a study session, before and after a
       race, every 25 generations) he talks on the team radio, writes in his journal, and decides how to push next
       (focus and risk, which change how the next generations evolve; before a race, how many stops).
   He races only when Pat Intelligence has nothing else to do. server.ts asks him to tick about 20 times a second and tells
   him whether anyone else needs the model: a message to Pat or Félix, or Félix living a moment of his life, pauses the
   session right where it is (every car mid-corner), and it carries on from that exact point when they're done. Nothing
   is lost: the run is in memory, and on disk every few seconds, so even a restart of the Mac picks it up mid-lap.
   Only the PatOS system account can start or stop him (pat-relay.js checks it); anyone signed in can watch. */
import fs from 'node:fs';
import path from 'node:path';
import { HOME, log } from '../../config.ts';
import { complete, parseJson } from '../../inference/llm.ts';
import { SLOT } from '../../inference/slots.ts';
import { hasSwear, cleanSwears, stripEmoji } from '../assistant/brain.ts';
import type { Runtime } from '../../inference/runtime.ts';
import type { Emit, Job } from '../types.ts';
import { geo, ids, shape, type Geo } from './track.ts';
import { DT, tyreFor, type Compound } from './physics.ts';
import { WEIGHTS } from './brain.ts';
import { type EngineState, type Strategy, POP, PRACTICE_LAPS, MINI, Rng, newEngine, evolve, trafficFor, bringIn, addLesson, raceLesson } from './learningEngine.ts';
import { type Weather, newWeather, envOf, describe } from './weather.ts';
import { type Result, type Report, LEO, RIVALS, POINTS, field, matchField, startRace, results, report, raceTape, raceDriver } from './weekend.ts';
import { lessonsFor, circuitNotes, type Situation } from './corpus.ts';
import * as S from './sim.ts';

export type Phase = 'stopped' | 'racing' | 'paused';
export type PauseReason = 'pat' | 'felix' | 'life' | 'busy' | null;
export interface Gate { busy: boolean; reason: PauseReason }
interface RadioLine { at: string; text: string; track: string; gen: number; kind: 'radio' | 'event' }
interface Weekend { at: string; round: number; season: number; grid: number; pos: number; status: string; best: number | null; points: number; winner: string; report?: Report }
interface TrackRec {
  id: string; engine: EngineState; bestLap: number | null; bestLapGen: number | null; firstLapGen: number | null; lastImproveGen: number;
  laps: number; crashes: number; visits: number; mastered: boolean; weekends: Weekend[];
  /** one entry per generation: [generation, his best valid lap that generation in ms or 0, how far the best car got in m] (last 600) */
  history: Array<[number, number, number]>;
}
interface Standing { name: string; number: number; team: string; color: string; points: number; wins: number; podiums: number; leo: boolean }
interface Champ { season: number; round: number; standings: Standing[]; results: Array<{ round: number; track: string; podium: string[]; leo: number; at: string }>; champions: Array<{ season: number; name: string; points: number }> }
interface State {
  v: 2; status: 'stopped' | 'running'; lang: 'en' | 'fr'; track: string; auto: boolean; pending: 'weekend' | null;
  strategy: Strategy; mood: string; rng: number; weather: Weather; radio: RadioLine[]; journal: Array<{ at: string; text: string; track: string }>;
  career: { generations: number; laps: number; crashes: number; simSeconds: number; since: string; races: number; wins: number; podiums: number; poles: number; points: number; studies: number };
  think: { reason: string; detail: string; tries: number; situation: Situation } | null; lastThinkAt: number; unlocked: string[];
  last: { gen: number; finished: number; crashed: number; out: number; bestLap: number; topSpeed: number; studied: boolean } | null;
  champ: Champ; stops: number | null;
  /** his driving, wherever he learned it: the newest best (a hall-of-fame lap anywhere, or the field's leader when he
   *  leaves a circuit). It goes with him: a new circuit starts from it, and a circuit he comes back to gets it in its field */
  skill?: { brain: number[]; track: string; gen: number; lap: number | null; at: string } | null;
  /** (beta 76) his last race's debrief (for the app and his mind) */
  lastRace?: (Report & { track: string; name: string; at: string }) | null;
}
/** text from the model, whatever shape it came in: a string, an object around one ({"text": …}), or a list */
export function textOf(x: unknown, depth = 0): string {
  if (x == null || depth > 3) return '';
  if (typeof x === 'string') return x;
  if (typeof x === 'number' || typeof x === 'boolean') return String(x);
  if (Array.isArray(x)) return x.map((v) => textOf(v, depth + 1)).filter(Boolean).join(' ');
  if (typeof x === 'object') { const o = x as Record<string, unknown>; for (const k of ['text', 'message', 'radio', 'say', 'content', 'line', 'value', 'journal', 'entry']) if (typeof o[k] === 'string') return o[k] as string; for (const v of Object.values(o)) { const t = textOf(v, depth + 1); if (t) return t; } }
  return '';
}
/** a line for the radio or the journal: markdown, stage directions and labels out ("**Radio:** *deep breath* 'Okay…'" → "Okay…") */
export function cleanLine(x: unknown): string {
  let v = textOf(x).replace(/\*\*[^*]{1,30}:\*\*/g, ' ').replace(/^\s*(radio|journal|léo|leo|engineer|ingénieur)\s*:\s*/i, '')
    .replace(/\*[^*]{1,60}\*/g, ' ').replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
  for (let k = 0; k < 2; k++) { const m = /^["'“‘«]\s*([\s\S]*?)\s*["'”’»]$/.exec(v); if (m) v = m[1].trim(); }
  return /\[object \w+\]/.test(v) ? '' : v;
}
const MOODS = ['fired up', 'focused', 'calm', 'happy', 'frustrated', 'tired', 'proud', 'nervous'];
const now = (): string => new Date().toISOString();
const fmtLap = (ms: number | null): string => (ms == null ? '—' : Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0'));
const SPEED_WATCHED = 1, SPEED_ALONE = 60, SPEED_TAIL = 180; // (real time while someone watches; fast-forward when nobody does, and once the car they follow is out: the rest of the generation is over in a couple of seconds, and the next try starts)
const FRAME_STEPS = 3; // (one frame every 3 steps: every 0.1 s of race time)
const blankChamp = (season: number): Champ => ({ season, round: 0, results: [], champions: [], standings: [{ ...LEO, points: 0, wins: 0, podiums: 0, leo: true }, ...RIVALS.map((r) => ({ name: r.name, number: r.number, team: r.team, color: r.color, points: 0, wins: 0, podiums: 0, leo: false }))] });

/* ---------- who Léo is (only his own instructions: he knows nothing of Pat or Félix) ---------- */
const IDENTITY = {
  en: `You are Léo Bouchard, 22, a rookie racing driver from Trois-Rivières, Québec, car number 27 for PatOS Racing. You grew up karting at the local track and dream of Formula 1. You're in a simulator programme, learning the world's Grand Prix circuits one by one.
How it works: you started in driving school behind the coach. In practice, 40 versions of your driving run the circuit at once each generation; the best are kept and the rest changed a little, so you get faster; when you're stuck, you study your onboard with the coach. Cars that leave the track end up in the gravel or the wall. Tyres wear and heat up, it can rain. When you've mastered a circuit you race it against eleven other drivers of the programme, for points and a championship.
You talk to your race engineer on the team radio: short, honest, specific (corners, braking, tyres, weather, lap times, positions), sometimes funny, a bit cocky when it goes well, frustrated but never mean when it doesn't, respectful of your rivals. You never swear or use crude words in any language; polite exclamations only (oh boy, come on, wow). No emoji. You never make up numbers: you only use the ones you're given.`,
  fr: `Tu es Léo Bouchard, 22 ans, un pilote recrue de Trois-Rivières, au Québec, voiture numéro 27 chez PatOS Racing. T'as grandi en karting à la piste du coin pis tu rêves de la Formule 1. T'es dans un programme de simulateur, à apprendre les circuits de Grand Prix du monde un par un.
Comment ça marche : t'as commencé à l'école de pilotage derrière le coach. En pratique, 40 versions de ta conduite roulent sur le circuit à chaque génération; les meilleures sont gardées pis les autres changent un peu, fait que tu deviens plus vite; quand t'es bloqué, tu étudies ta caméra embarquée avec le coach. Les voitures qui sortent de la piste finissent dans le gravier ou dans le mur. Les pneus s'usent pis chauffent, pis il peut pleuvoir. Quand t'as maîtrisé un circuit, tu le cours contre onze autres pilotes du programme, pour des points pis un championnat.
Tu parles à ton ingénieur de course à la radio : court, honnête, précis (virages, freinage, pneus, météo, temps au tour, positions), parfois drôle, un peu frais quand ça va bien, frustré mais jamais méchant quand ça va mal, respectueux de tes adversaires. En français québécois naturel (pis, ben, chu, pantoute), propre. Tu sacres jamais pis tu dis jamais de gros mots, dans aucune langue; seulement des exclamations polies (ayoye, wô, misère, mautadine). Pas d'emoji. T'inventes jamais de chiffres : tu utilises seulement ceux qu'on te donne.`
};

export class RacerPersona {
  rt: Runtime; dir: string; s: State; recs = new Map<string, TrackRec>(); run: S.RunState | null = null; rng: Rng;
  phase: Phase = 'stopped'; pausedFor: PauseReason = null; watchedUntil = 0; private drillSaid = -99; private acc = 0; private savedAt = 0; private saveT: NodeJS.Timeout | null = null;
  /** frames waiting to be sent to the watchers: one every 0.1 s of race time, every car */
  frames: number[][] = []; private frameAcc = 0; private framesFrom = 0; changed = true;
  constructor(rt: Runtime, dir?: string) {
    this.rt = rt; this.dir = dir || path.join(HOME, 'racer');
    fs.mkdirSync(path.join(this.dir, 'tracks'), { recursive: true });
    this.s = this.load(); this.rng = new Rng(this.s.rng);
    const r = this.read<S.RunState>('run.json');
    if (r && r.track === this.s.track && Array.isArray(r.cars) && (r.mode === 'race' ? !!r.race && r.cars.length === r.race.entrants.length : r.cars.length === POP && r.gen === this.rec(r.track).engine.gen)) this.run = r;
    if (this.s.status === 'running') this.phase = 'paused'; // (back after a restart: he carries on as soon as the model is free)
  }

  /* ---------- files (written whole, then renamed: never half a file) ---------- */
  private read<T>(name: string): T | null { try { return JSON.parse(fs.readFileSync(path.join(this.dir, name), 'utf8')) as T; } catch { return null; } }
  private write(name: string, data: unknown): void { const f = path.join(this.dir, name); const tmp = f + '.tmp'; try { fs.writeFileSync(tmp, JSON.stringify(data)); fs.renameSync(tmp, f); } catch (e) { log('racer: could not save ' + name + ': ' + (e as Error).message); } }
  private load(): State {
    const d = this.read<State>('state.json'); const all = ids(); const fresh = !d || d.v !== 2;
    const base: State = { v: 2, status: 'stopped', lang: 'fr', track: all[0], auto: true, pending: null, strategy: { focus: 'pace', risk: 'steady' }, mood: 'fired up', rng: 20261207,
      weather: newWeather(geo(all[0]).meta, new Rng(20261207)), radio: [], journal: [], career: { generations: 0, laps: 0, crashes: 0, simSeconds: 0, since: now(), races: 0, wins: 0, podiums: 0, poles: 0, points: 0, studies: 0 },
      think: { reason: 'hello', detail: '', tries: 0, situation: { reason: 'hello' } }, lastThinkAt: 0, unlocked: [all[0]], last: null, champ: blankChamp(1), stops: null };
    const s: State = fresh ? base : Object.assign(base, d, { career: Object.assign(base.career, d!.career) });
    if (!all.includes(s.track)) s.track = all[0];
    s.unlocked = s.unlocked.filter((id) => all.includes(id)); if (!s.unlocked.includes(s.track)) s.unlocked.push(s.track);
    // (lines saved before the model's answers were cleaned: "[object Object]" and the like go)
    s.radio = (s.radio || []).filter((r) => r && typeof r.text === 'string').map((r) => (r.kind === 'radio' ? { ...r, text: cleanLine(r.text) } : r)).filter((r) => r.text && !/\[object \w+\]/.test(r.text));
    s.journal = (s.journal || []).filter((j) => j && typeof j.text === 'string').map((j) => ({ ...j, text: cleanLine(j.text) })).filter((j) => j.text);
    if (s.skill && (!Array.isArray(s.skill.brain) || s.skill.brain.length !== WEIGHTS)) s.skill = null;
    if (s.strategy.work != null && !(s.strategy.work >= 1 && s.strategy.work <= geo(s.track).corners.length)) s.strategy.work = null;
    return s;
  }
  rec(id: string): TrackRec {
    let r = this.recs.get(id); if (r) return r;
    r = this.read<TrackRec>(path.join('tracks', id + '.json')) || undefined;
    if (!r || !r.engine || !Array.isArray(r.engine.pop) || r.engine.pop.length !== POP || r.engine.pop[0].length !== WEIGHTS) {
      // a circuit he's never driven: he brings his best driving from the others, or (the very first time) goes to driving school
      const from = this.bestBrain(id); const t0 = Date.now();
      r = { id, engine: newEngine(id, from, this.rng, ids()), bestLap: null, bestLapGen: null, firstLapGen: null, lastImproveGen: 0, laps: 0, crashes: 0, visits: 0, mastered: false, weekends: [], history: [] };
      if (r.engine.school) { this.event(this.s.lang === 'fr' ? 'École de pilotage terminée : ' + r.engine.school.samples + ' moments copiés du coach' : 'Driving school done: ' + r.engine.school.samples + ' moments learned from the coach'); log('racer: driving school in ' + (Date.now() - t0) + ' ms'); }
    }
    this.recs.set(id, r); return r;
  }
  /** the best driving he has on any other circuit (the most recent one with a lap): what he brings to a new one */
  private bestBrain(except: string): number[] | null {
    if (this.s.skill && this.s.skill.brain.length === WEIGHTS) return this.s.skill.brain;
    let best: { brain: number[]; at: number } | null = null; let any: { brain: number[]; at: number } | null = null;
    for (const id of ids()) {
      if (id === except) continue; const f = path.join(this.dir, 'tracks', id + '.json'); let st: fs.Stats; try { st = fs.statSync(f); } catch { continue; }
      const r = this.recs.get(id) || this.read<TrackRec>(path.join('tracks', id + '.json'));
      if (r && r.engine && r.firstLapGen != null && (!best || st.mtimeMs > best.at)) best = { brain: r.engine.hall.length ? r.engine.hall[0].brain : r.engine.pop[0], at: st.mtimeMs };
      if (r && r.engine && Array.isArray(r.engine.pop) && r.engine.pop[0] && r.engine.pop[0].length === WEIGHTS && (!any || st.mtimeMs > any.at)) any = { brain: r.engine.pop[0], at: st.mtimeMs };
    }
    return best ? best.brain : any ? any.brain : null; // (a circuit he never got round still taught him something: never back to school)
  }
  save(force = false): void {
    if (!force) { if (!this.saveT) { this.saveT = setTimeout(() => { this.saveT = null; this.save(true); }, 2000); this.saveT.unref?.(); } return; }
    if (this.saveT) { clearTimeout(this.saveT); this.saveT = null; }
    this.s.rng = this.rng.s; this.write('state.json', this.s);
    const r = this.recs.get(this.s.track); if (r) this.write(path.join('tracks', r.id + '.json'), r);
    if (this.run) this.write('run.json', this.run); else { try { fs.unlinkSync(path.join(this.dir, 'run.json')); } catch { /* (none) */ } }
    this.savedAt = Date.now();
  }
  flush(): void { this.save(true); }

  /* ---------- control (the PatOS system account, through the relay) ---------- */
  racing(): boolean { return this.s.status === 'running'; }
  control(c: { action?: string; track?: string; auto?: boolean; lang?: string }): { ok: boolean; error?: string } {
    const fr = (c.lang || this.s.lang) === 'fr';
    if (c.lang === 'en' || c.lang === 'fr') this.s.lang = c.lang;
    if (c.action === 'start') { if (this.s.status !== 'running') { this.s.status = 'running'; this.phase = 'paused'; this.event(fr ? 'Départ de la session' : 'Session started'); this.wantThink('start', '', { reason: 'start', track: this.s.track }); } }
    else if (c.action === 'stop') { if (this.s.status !== 'stopped') { this.s.status = 'stopped'; this.phase = 'stopped'; this.pausedFor = null; this.event(fr ? 'Fin de la session' : 'Session ended'); } }
    else if (c.action === 'track') { const id = String(c.track || ''); if (!ids().includes(id)) return { ok: false, error: 'track' }; if (this.run && this.run.mode === 'race') return { ok: false, error: 'race' }; this.switchTrack(id, 'chosen'); }
    else if (c.action === 'auto') this.s.auto = !!c.auto;
    else if (c.action === 'weekend') {
      if (this.run && this.run.mode === 'race') return { ok: false, error: 'race' };
      if (this.rec(this.s.track).firstLapGen == null) return { ok: false, error: 'nolap' }; // (he can't race a circuit he can't yet get round)
      this.s.pending = 'weekend'; if (this.run) this.run = null; this.frames = []; this.event(fr ? 'Week-end de course demandé' : 'Race weekend called');
    }
    else return { ok: false, error: 'action' };
    this.changed = true; this.save(true); return { ok: true };
  }
  private switchTrack(id: string, why: 'chosen' | 'next'): void {
    if (id === this.s.track) return;
    const from = this.s.track; const left = this.rec(from);
    if (left.engine.gen > 0 && (left.engine.hall.length || !this.s.skill || this.s.skill.lap == null)) this.keepSkill(left, left.engine.hall.length ? left.engine.hall[0].brain : left.engine.pop[0]); // (what he leaves with)
    this.save(true); this.s.track = id; this.s.pending = null; if (!this.s.unlocked.includes(id)) this.s.unlocked.push(id); this.s.strategy.work = null;
    this.s.weather = newWeather(geo(id).meta, this.rng);
    const known = this.recs.has(id) || fs.existsSync(path.join(this.dir, 'tracks', id + '.json'));
    const r = this.rec(id); r.visits++; this.run = null; this.frames = [];
    // back on a circuit he knows: what he has learned since (anywhere) joins the field here, after a simulator session
    if (known && this.s.skill && this.s.skill.track !== id) { bringIn(r.engine, this.s.skill.brain, geo(id), this.rng, envOf(this.s.weather)); this.event(this.s.lang === 'fr' ? 'Simulateur : il ramène ce qu’il a appris à ' + geo(this.s.skill.track).def.name : 'Simulator: he brings back what he learned at ' + geo(this.s.skill.track).def.name); }
    const name = geo(id).def.name;
    this.event((this.s.lang === 'fr' ? 'Nouveau circuit : ' : 'New circuit: ') + name);
    this.wantThink('track', (why === 'next' ? 'You moved on to ' : 'Your engineer sent you to ') + name + (r.firstLapGen != null ? ' (you have driven here before, best lap ' + fmtLap(r.bestLap) + ')' : ' for the first time') + '. Weather: ' + describe(this.s.weather, 'en') + '.', { reason: 'track', track: id, wet: this.s.weather.wet });
  }

  private keepSkill(r: TrackRec, brain: number[]): void { this.s.skill = { brain: brain.slice(), track: r.id, gen: r.engine.gen, lap: r.bestLap, at: now() }; }

  /* ---------- the session: called about 20 times a second by server.ts ---------- */
  setWatched(n: number): void { if (n > 0) this.watchedUntil = Date.now() + 8000; }
  watched(): boolean { return Date.now() < this.watchedUntil; }
  tick(gate: Gate, realMs: number): void {
    if (this.s.status !== 'running') { if (this.phase !== 'stopped') { this.phase = 'stopped'; this.changed = true; } return; }
    if (gate.busy) { if (this.phase !== 'paused' || this.pausedFor !== gate.reason) { this.phase = 'paused'; this.pausedFor = gate.reason; this.changed = true; this.save(true); } return; } // (paused: every car stays exactly where it is)
    if (this.phase !== 'racing') { this.phase = 'racing'; this.pausedFor = null; this.changed = true; }
    if (!this.run) { if (this.s.pending === 'weekend') this.startWeekend(); else { const g = geo(this.s.track), e = this.rec(this.s.track).engine; this.run = S.newPractice(this.s.track, e.gen, this.s.weather, trafficFor(e, g, envOf(this.s.weather))); } this.frames = []; this.frameAcc = 0; }
    const tail = this.run!.mode === 'practice' && !this.run!.cars[0].alive; // (the car the watchers follow is out: nothing left to see in this generation)
    const watching = this.watched() && !tail; const speed = watching ? SPEED_WATCHED : tail && this.watched() ? SPEED_TAIL : SPEED_ALONE;
    this.acc += Math.min(realMs, 250) / 1000 * speed; let steps = Math.floor(this.acc / DT); this.acc -= steps * DT; steps = Math.min(steps, 3000);
    while (steps > 0 && this.run) {
      const chunk = watching ? Math.min(steps, FRAME_STEPS - this.frameAcc) : steps;
      const brains = this.run.mode === 'practice' ? this.rec(this.run.track).engine.pop : [];
      const over = S.advance(this.run, brains, chunk, this.s.weather, this.rng); steps -= chunk;
      if (watching) { this.frameAcc += chunk; if (this.frameAcc >= FRAME_STEPS) { this.frameAcc = 0; this.pushFrame(); } }
      if (over) { if (watching) this.pushFrame(); if (this.run.mode === 'race') this.endRace(); else this.endGeneration(); }
    }
    if (Date.now() - this.savedAt > 10000) this.save(true);
  }
  private pushFrame(): void {
    if (!this.run) return; if (!this.frames.length) this.framesFrom = this.run.t;
    this.frames.push(S.frame(this.run)); if (this.frames.length > 60) { this.frames.shift(); this.framesFrom += 0.1; }
  }
  /** what the watchers get every half second: the frames since last time, where Léo is in his lap, the race, the weather */
  takeFrames(): Record<string, unknown> | null {
    if (!this.run || !this.frames.length) return null;
    const run = this.run; const g = geo(run.track); const w = this.s.weather;
    const out = { kind: 'frames', mode: run.mode, track: run.track, gen: run.gen, t0: Math.round(this.framesFrom * 1000) / 1000, dt: 0.1, cars: run.cars.length + S.trafficShown(run), traffic: S.trafficShown(run), frames: this.frames,
      leo: S.leoInfo(run, g), race: S.raceInfo(run), env: { rain: Math.round(w.rain * 100), wet: Math.round(w.wet * 100), track: Math.round(w.track), air: Math.round(w.air) }, alive: run.cars.filter((x) => x.alive).length };
    this.frames = []; return out;
  }

  /* ---------- after a practice generation ---------- */
  private endGeneration(): void {
    const run = this.run!; const r = this.rec(run.track); const g = geo(run.track); const e = r.engine; const env = envOf(this.s.weather);
    let finished = 0, crashed = 0, out = 0, laps = 0, top = 0; const leo = run.cars[0];
    for (const c of run.cars) { laps += c.laps.length; if (c.end === 'finish') finished++; else if (c.end === 'crash' || c.end === 'damage') crashed++; else out++; if (c.top > top) top = c.top; }
    const gen = e.gen; const res = evolve(e, run.cars, g, this.s.strategy, this.rng, env, S.tapes(run)); const genBest = res.bestLap;
    const prevBest = r.bestLap; const firstLap = genBest != null && r.firstLapGen == null;
    if (firstLap) r.firstLapGen = gen;
    if (genBest != null && (r.bestLap == null || genBest < r.bestLap)) { r.bestLap = genBest; r.bestLapGen = gen; if (prevBest == null || prevBest - genBest >= 300) r.lastImproveGen = gen; if (e.hall.length) this.keepSkill(r, e.hall[0].brain); }
    r.laps += laps; r.crashes += crashed;
    r.history.push([gen, genBest || 0, Math.round(Math.max(...run.cars.map((c) => c.prog)))]); if (r.history.length > 600) r.history.splice(0, r.history.length - 600);
    const C = this.s.career; C.generations++; C.laps += laps; C.crashes += crashed; C.simSeconds = Math.round(C.simSeconds + run.t); if (res.studied) C.studies++;
    this.s.last = { gen, finished, crashed, out, bestLap: genBest || 0, topSpeed: Math.round(top * 3.6), studied: res.studied };
    // what he talks about (one thing at a time: the newest wins)
    const fr = this.s.lang === 'fr'; const wet = this.s.weather.wet; const trouble = this.trouble(r, g);
    const sit = (reason: string): Situation => ({ reason, wet, track: run.track, crashCorner: trouble.corner, offs: leo.offs, worn: leo.wear > 0.6, stuck: e.stuck > 30 });
    if (firstLap) { this.event((fr ? 'Premier tour complet à ' : 'First full lap at ') + g.def.name + ' : ' + fmtLap(genBest)); this.wantThink('first-lap', 'You just completed your very first full clean lap of ' + g.def.name + ' in ' + fmtLap(genBest) + ' (generation ' + gen + ').', sit('first-lap')); }
    else if (genBest != null && prevBest != null && prevBest - genBest >= 500) { this.event((fr ? 'Meilleur tour : ' : 'Best lap: ') + fmtLap(genBest) + ' (−' + ((prevBest - genBest) / 1000).toFixed(2) + ' s)'); this.wantThink('best', 'New personal best at ' + g.def.name + ': ' + fmtLap(genBest) + ', ' + ((prevBest - genBest) / 1000).toFixed(2) + ' s faster than your previous best ' + fmtLap(prevBest) + '. Top speed ' + Math.round(top * 3.6) + ' km/h.' + (res.from ? ' It came from ' + (ORIGIN_EN[res.from] || res.from) + '.' : '') + this.idealText(e), sit('best')); }
    else if (res.restarted) { this.event(fr ? 'Nouveau départ : il repart de ses meilleures versions (temple de la renommée)' : 'Fresh start: he picks up again from his best versions (hall of fame)'); }
    else if (e.drill && e.drill.since === gen && e.drill.why !== 'call' && gen - (this.drillSaid || -99) >= 15) { this.drillSaid = gen; this.event(fr ? 'Exercice au virage ' + e.drill.corner + (e.drill.why === 'crashes' ? ' (là où il se plante le plus)' : ' (là où il perd le plus de temps)') : 'Drill at turn ' + e.drill.corner + (e.drill.why === 'crashes' ? ' (where he crashes most)' : ' (where he loses the most time)')); }
    else if (res.studied) { this.event(fr ? 'Séance d\'étude avec le coach (caméra embarquée)' : 'Study session with the coach (onboard footage)'); this.wantThink('study', 'You were stuck, so you sat down with the coach and studied your own onboard footage: at every moment he told you what he would have done. ' + trouble.text, sit('stuck')); }
    else if (e.stuck === 40) this.wantThink('stuck', 'For 40 generations you have not improved at ' + g.def.name + '. ' + trouble.text + (r.bestLap != null ? ' Your best lap is ' + fmtLap(r.bestLap) + '.' : ''), sit('stuck'));
    else if (gen > 0 && gen % 25 === 0) this.wantThink('debrief', 'Debrief after generation ' + gen + ' at ' + g.def.name + ': best lap ' + fmtLap(r.bestLap) + '; this generation ' + finished + ' cars finished their ' + PRACTICE_LAPS + ' laps, ' + crashed + ' crashed, ' + out + ' stopped or went too slow. Top speed ' + Math.round(top * 3.6) + ' km/h. Weather: ' + describe(this.s.weather, 'en') + '. ' + trouble.text + this.idealText(e) + this.creditText(e), sit('debrief'));
    // mastered: no real progress for a long while after the first lap. Then a race weekend (or, with auto off, he stays)
    const mastered = r.firstLapGen != null && gen - r.firstLapGen >= 80 && gen - r.lastImproveGen >= 60;
    if (mastered && !r.mastered) { r.mastered = true; this.event((fr ? 'Circuit maîtrisé : ' : 'Circuit mastered: ') + g.def.name + ' (' + fmtLap(r.bestLap) + ')'); if (this.s.auto) this.s.pending = 'weekend'; }
    this.run = null; this.frames = []; this.changed = true; this.save(true);
  }
  /** his ideal lap and where his best lap loses against it, in words for his mind */
  private idealText(e: EngineState): string {
    if (!e.ideal) return ''; const w = (e.where || []).filter((x) => x.ms >= 80);
    return ' Your ideal lap (your best pass through each of the ' + MINI + ' mini-sectors, put together) is ' + fmtLap(e.ideal) + '.' + (w.length ? ' Your best lap loses the most ' + w.map((x) => (x.corner ? 'around turn ' + x.corner : 'in mini-sector ' + (x.seg + 1)) + ' (+' + (x.ms / 1000).toFixed(2) + ' s)').join(', ') + '.' : '');
  }
  /** which kinds of learning have made him faster here */
  private creditText(e: EngineState): string {
    const c = Object.entries(e.credit || {}).sort((a, b) => b[1] - a[1]).slice(0, 3); if (!c.length) return '';
    return ' What has made you faster here: ' + c.map(([k, n]) => (ORIGIN_EN[k] || k) + ' (' + n + ')').join(', ') + '.';
  }
  /** where it goes wrong for him here (his notebook), for his mind and the app */
  private trouble(r: TrackRec, g: Geo): { corner: { dir: string; radius: number } | null; text: string; n: number } {
    const nb = r.engine.notebook.corners; let worst = '', score = 0;
    for (const [k, v] of Object.entries(nb)) { const s = v.crashes * 3 + v.offs + v.touches * 2; if (s > score) { score = s; worst = k; } }
    if (!worst) return { corner: null, text: '', n: 0 };
    const c = g.corners.find((x) => x.n === +worst); const v = nb[worst];
    return { corner: c ? { dir: c.dir, radius: c.radius } : null, n: +worst, text: 'Your notebook: turn ' + worst + (c ? ' (a ' + (c.radius < 30 ? 'hairpin' : c.radius < 90 ? 'medium' : 'fast') + ' ' + c.dir + '-hander)' : '') + ' is where it goes wrong most: ' + v.crashes + ' crashes, ' + v.offs + ' times off the track.' };
  }

  /* ---------- race weekends ---------- */
  private startWeekend(): void {
    const id = this.s.track; const g = geo(id); const r = this.rec(id); const e = r.engine; const env = envOf(this.s.weather);
    const pool = [...e.hall.map((h) => h.brain), ...e.pop.slice(0, 8)]; const laps = g.meta.raceLaps;
    const pick = raceDriver(g, pool.length ? pool : [e.pop[0]], env, laps); // (5.0: the driver that gets through race conditions, fastest)
    const entrants = field(pick.brain, pool, this.rng); matchField(g, env, entrants, pick.lap ?? (e.hall.length ? e.hall[0].lap : r.bestLap), this.rng);
    const start: Compound = tyreFor(env.wet, laps); const stops = this.s.stops != null ? this.s.stops : env.wet > 0.22 ? 0 : laps >= 10 ? 1 : 0;
    const st = startRace(g, entrants, env, laps, { start: stops === 0 && env.wet <= 0.22 ? (laps > 9 ? 'hard' : 'medium') : start, stops }, this.s.champ.round + 1);
    this.run = { mode: 'race', track: id, gen: e.gen, t: 0, cars: st.cars, race: st.race }; this.s.pending = null; this.s.stops = null;
    const grid = st.race.quali.findIndex((q) => q.i === 0) + 1; const pole = entrants[st.race.quali[0].i]; const fr = this.s.lang === 'fr';
    if (grid === 1) this.s.career.poles++;
    this.event((fr ? 'Qualifications à ' : 'Qualifying at ') + g.def.name + (fr ? ' : Léo P' : ': Léo P') + grid + (grid === 1 ? ' (pole!)' : ' · pole ' + pole.name + ' ' + fmtLap(st.race.quali[0].ms)));
    this.wantThink('prerace', 'Grand Prix of ' + g.def.name + ', round ' + (this.s.champ.round + 1) + ' of the championship, ' + laps + ' laps. You qualified P' + grid + ' of 12' + (st.race.quali[grid - 1].ms != null ? ' with ' + fmtLap(st.race.quali[grid - 1].ms) : ' without a valid lap') + '; pole: ' + pole.name + ' (' + pole.team + ') in ' + fmtLap(st.race.quali[0].ms) + '. Weather: ' + describe(this.s.weather, 'en') + '. You start on ' + st.race.plan.start + ' tyres, planning ' + st.race.plan.stops + ' stop' + (st.race.plan.stops === 1 ? '' : 's') + '.', { reason: 'prerace', race: true, wet: env.wet, track: id });
    this.changed = true;
  }
  private endRace(): void {
    const run = this.run!; const R = run.race!; const g = geo(run.track); const r = this.rec(run.track); const fr = this.s.lang === 'fr';
    const res: Result[] = results(run.cars, R); const me = res.find((x) => x.leo)!; const grid = R.quali.findIndex((q) => q.i === 0) + 1;
    // the debrief, and what the race teaches him (learned now; it joins the field of the next circuit he drives)
    const rep: Report = report(run.cars, R); const tape = raceTape(R); const li = R.entrants.findIndex((x) => x.leo);
    let lesson: number[] | null = null;
    if (tape && tape.n > 200 && li >= 0) { const L = raceLesson(R.entrants[li].brain, tape, this.rng); lesson = L.brain; rep.lesson = { samples: L.samples, own: L.own }; }
    this.s.lastRace = { ...rep, track: run.track, name: g.def.name, at: now() };
    // the championship
    const ch = this.s.champ; ch.round++;
    for (const x of res) { const st = ch.standings.find((s) => s.name === x.name); if (!st) continue; st.points += x.points; if (x.pos === 1 && x.status === 'finished') st.wins++; if (x.pos <= 3 && x.status === 'finished') st.podiums++; }
    ch.standings.sort((a, b) => b.points - a.points || b.wins - a.wins);
    ch.results.push({ round: ch.round, track: run.track, podium: res.slice(0, 3).map((x) => x.name), leo: me.pos, at: now() }); if (ch.results.length > 40) ch.results.shift();
    const C = this.s.career; C.races++; C.points += me.points; if (me.pos === 1 && me.status === 'finished') C.wins++; if (me.pos <= 3 && me.status === 'finished') C.podiums++; C.simSeconds = Math.round(C.simSeconds + run.t);
    r.weekends.push({ at: now(), round: ch.round, season: ch.season, grid, pos: me.pos, status: me.status, best: me.best, points: me.points, winner: res[0].name, report: rep }); if (r.weekends.length > 20) r.weekends.shift();
    const champPos = ch.standings.findIndex((s) => s.leo) + 1;
    const classified = me.status === 'finished' || me.status.startsWith('+');
    const how = classified ? 'P' + me.pos : (fr ? 'abandon' : 'DNF') + (me.status === 'crash' ? (fr ? ' (accident)' : ' (crash)') : '');
    this.event((fr ? 'Course à ' : 'Race at ') + g.def.name + ' : ' + how + ' · ' + (fr ? 'victoire ' : 'won by ') + res[0].name);
    const crash = run.cars[0].end === 'crash' || run.cars[0].end === 'damage';
    this.wantThink('postrace', 'The Grand Prix of ' + g.def.name + ' is over. You started P' + grid + ' and ' + (classified ? 'finished P' + me.pos + ' (' + me.points + ' points)' : 'did not finish: ' + (crash ? 'you crashed on lap ' + (me.laps + 1) : 'you stopped on lap ' + (me.laps + 1))) + '. Your best lap ' + fmtLap(me.best) + ', ' + me.stops + ' pit stop' + (me.stops === 1 ? '' : 's') + '. Winner: ' + res[0].name + ' (' + res[0].team + '); podium: ' + res.slice(0, 3).map((x) => x.name).join(', ') + '. Championship after round ' + ch.round + ': you are P' + champPos + ' with ' + ch.standings[champPos - 1].points + ' points; leader ' + ch.standings[0].name + ' with ' + ch.standings[0].points + '.' + debriefText(rep), { reason: 'postrace', race: true, damaged: crash, track: run.track });
    this.run = null; this.frames = [];
    // the season: one round per circuit, then a champion and a new season
    if (ch.round >= ids().length) {
      const champ = ch.standings[0]; this.event((fr ? 'Champion de la saison ' : 'Season ') + ch.season + (fr ? ' : ' : ' champion: ') + champ.name + ' (' + champ.points + ' pts)');
      const next = blankChamp(ch.season + 1); next.champions = [...ch.champions, { season: ch.season, name: champ.name, points: champ.points }].slice(-10); this.s.champ = next;
    }
    if (this.s.auto) { const all = ids(); this.switchTrack(all[(all.indexOf(run.track) + 1) % all.length], 'next'); }
    if (lesson) { addLesson(this.rec(this.s.track).engine, lesson, this.rng); this.event(fr ? 'Leçon de course : ' + rep.lesson!.samples + ' moments de la course étudiés, ils rejoignent la pratique' : 'Race lesson: ' + rep.lesson!.samples + ' moments of the race studied; they join practice'); }
    this.changed = true; this.save(true);
  }
  private event(text: string): void { this.s.radio.push({ at: now(), text, track: this.s.track, gen: this.recs.get(this.s.track)?.engine.gen ?? 0, kind: 'event' }); if (this.s.radio.length > 120) this.s.radio.splice(0, this.s.radio.length - 120); this.changed = true; }
  private wantThink(reason: string, detail: string, situation: Situation): void { this.s.think = { reason, detail, tries: 0, situation }; }

  /* ---------- his mind: the model, at the moments that matter ---------- */
  /** server.ts asks this when the model is free: at most once every 90 s (before a race: right away), and only while he races */
  wantsThink(): boolean { return this.s.status === 'running' && !!this.s.think && Date.now() - this.s.lastThinkAt > (this.s.think.reason === 'prerace' ? 5000 : 90000); }
  async think(job: Job, emit: Emit): Promise<void> {
    const t = this.s.think; if (!t) { emit({ type: 'done' }); return; }
    this.s.lastThinkAt = Date.now(); t.tries++;
    const lang = this.s.lang; const id = this.s.track; const r = this.rec(id); const g = geo(id); const ch = this.s.champ; const C = this.s.career;
    const notes = circuitNotes(id, 'en'); const lessons = lessonsFor(t.situation || { reason: t.reason }, 'en', 3);
    const inRace = t.reason === 'prerace';
    const nbTop = Object.entries(r.engine.notebook.corners).map(([k, v]) => ({ n: +k, score: v.crashes * 3 + v.offs + v.touches * 2, ...v })).sort((a, b) => b.score - a.score).slice(0, 3);
    const trend = r.history.slice(-30).filter((h) => h[1] > 0);
    const trendText = trend.length >= 2 ? 'Over the last ' + trend.length + ' generations with a clean lap your best went from ' + fmtLap(trend[0][1]) + ' to ' + fmtLap(Math.min(...trend.map((h) => h[1]))) + '.' : r.history.length ? 'Furthest any of your cars got lately: ' + Math.round(Math.max(...r.history.slice(-10).map((h) => h[2]))) + ' m of the ' + Math.round(g.L) + ' m lap.' : '';
    const learnFacts = (nbTop.length ? 'Your notebook, where it goes wrong most: ' + nbTop.map((c) => 'turn ' + c.n + ' (' + c.crashes + ' crashes, ' + c.offs + ' offs)').join(', ') + '. ' : '') + trendText + (this.s.strategy.work ? ' You are working on turn ' + this.s.strategy.work + '.' : '');
    const facts = [
      'Circuit: ' + g.def.full + ' (' + g.def.name + ', ' + (g.def.length / 1000).toFixed(3) + ' km, ' + g.corners.length + ' corners).' + (notes ? ' ' + notes.text : ''),
      'Generation ' + r.engine.gen + ' here. Your best lap here: ' + fmtLap(r.bestLap) + (r.firstLapGen != null ? ' (first full lap at generation ' + r.firstLapGen + ')' : ' (no full lap yet)') + '.',
      this.s.last && !inRace ? 'Last generation: ' + this.s.last.finished + ' cars finished, ' + this.s.last.crashed + ' crashed, top speed ' + this.s.last.topSpeed + ' km/h.' : '',
      'Your career: ' + C.generations + ' practice generations, ' + C.laps + ' laps, ' + C.crashes + ' crashes, ' + C.races + ' races, ' + C.wins + ' wins, ' + C.podiums + ' podiums, ' + C.poles + ' poles. Season ' + ch.season + ', after ' + ch.round + ' rounds you are P' + (ch.standings.findIndex((s) => s.leo) + 1) + ' in the championship.',
      'Your current approach: focus ' + this.s.strategy.focus + ', risk ' + this.s.strategy.risk + '. Your mood: ' + this.s.mood + '.',
      lessons.length ? 'What your coach drilled into you that fits right now: ' + lessons.map((l) => '"' + l + '"').join(' ') : '',
      this.s.journal.length ? 'Your last journal lines: ' + this.s.journal.slice(-3).map((j) => '"' + j.text + '"').join(' ') : '',
      learnFacts,
      'What just happened: ' + (t.reason === 'hello' || t.reason === 'start' ? 'You are getting in the car for a practice session at ' + g.def.name + '. Weather: ' + describe(this.s.weather, 'en') + '.' : t.detail)
    ].filter(Boolean).join('\n');
    const stopsAsk = inRace ? (lang === 'fr' ? ', "stops": 0, 1 ou 2 (combien d\'arrêts aux puits tu veux faire)' : ', "stops": 0, 1 or 2 (how many pit stops you want to make)') : '';
    const ask = lang === 'fr'
      ? 'Réponds en JSON seulement : {"radio": "ce que tu dis à ton ingénieur à la radio, 1 ou 2 phrases, en français québécois", "journal": "une phrase pour ton journal, en français québécois", "mood": "un de: ' + MOODS.join(', ') + '", "focus": "pace, safety ou consistency", "risk": "bold, steady ou careful", "work": le numéro du virage sur lequel tu veux travailler (1 à ' + g.corners.length + ') ou null' + stopsAsk + '}. Chaque valeur est une simple chaîne de texte (ou un nombre), jamais un objet. focus et risk, c\'est comment tu veux pousser pour la suite : bold essaie de plus gros changements, careful des petits; safety punit plus les sorties de piste, pace cherche la vitesse, consistency la régularité pis les pneus.'
      : 'Answer in JSON only: {"radio": "what you say to your engineer on the radio, 1 or 2 sentences", "journal": "one sentence for your journal", "mood": "one of: ' + MOODS.join(', ') + '", "focus": "pace, safety or consistency", "risk": "bold, steady or careful", "work": the number of the corner you want to work on (1 to ' + g.corners.length + ') or null' + stopsAsk + '}. Every value is a plain string (or a number), never an object. focus and risk are how you want to push next: bold tries bigger changes, careful smaller ones; safety punishes going off more, pace chases speed, consistency rewards smooth laps and saving tyres.';
    const chat = this.rt.chat; let ok = false;
    try {
      await chat.ensure(); chat.hold();
      try {
        const out = await complete(chat, [{ role: 'system', content: IDENTITY[lang] }, { role: 'user', content: facts + '\n\n' + ask }], { slot: SLOT.other, temperature: 0.8, maxTokens: 240, json: true, signal: job.yield, timeoutMs: 45000 });
        const j = parseJson<{ radio?: unknown; journal?: unknown; mood?: unknown; focus?: unknown; risk?: unknown; stops?: unknown; work?: unknown }>(out.text);
        const say = (x: unknown): string => { let v = cleanLine(stripEmoji(textOf(x))).slice(0, 280); if (hasSwear(v)) v = cleanSwears(v, lang); return v; };
        const word = (x: unknown): string => textOf(x).toLowerCase().trim();
        const radio = j ? say(j.radio) : '';
        if (j && radio) {
          const journal = say(j.journal); const mood = word(j.mood), focus = word(j.focus), risk = word(j.risk);
          const stopsT = textOf(j.stops).trim(), stops = Number(stopsT); const work = parseInt(textOf(j.work).replace(/[^0-9]/g, ''), 10);
          this.s.radio.push({ at: now(), text: radio, track: id, gen: r.engine.gen, kind: 'radio' }); if (this.s.radio.length > 120) this.s.radio.splice(0, this.s.radio.length - 120);
          if (journal) { this.s.journal.push({ at: now(), text: journal, track: id }); if (this.s.journal.length > 60) this.s.journal.splice(0, this.s.journal.length - 60); }
          if (MOODS.includes(mood)) this.s.mood = mood;
          if (focus === 'pace' || focus === 'safety' || focus === 'consistency') this.s.strategy.focus = focus;
          if (risk === 'bold' || risk === 'steady' || risk === 'careful') this.s.strategy.risk = risk;
          if (!inRace) this.s.strategy.work = work >= 1 && work <= g.corners.length ? work : null; // (his own call: practice weighs his mistakes there more)
          // his strategy call: how many stops (the race is already under way; the stops still to come follow his call)
          if (inRace && stopsT !== '' && (stops === 0 || stops === 1 || stops === 2) && this.run && this.run.race) this.run.race.plan.stops = stops;
          ok = true; log('racer: radio (' + t.reason + ')');
        }
      } finally { chat.release(); }
    } catch (e) { if ((e as Error).name !== 'AbortError') log('racer: think failed: ' + (e as Error).message); }
    if (ok || t.tries >= 3) { if (this.s.think === t) this.s.think = null; } // (given way to someone, or the model failed: tried again later, three times at most)
    else this.s.lastThinkAt = Date.now() - 60000; // (given way: try again 30 s after the model is free)
    this.changed = true; this.save(); emit({ type: 'done' });
  }

  /* ---------- what the Circuit app shows ---------- */
  view(o: { geo?: boolean; lang?: string } = {}): Record<string, unknown> {
    const id = this.s.track; const g = geo(id); const r = this.rec(id); const e = r.engine; const lang = o.lang === 'en' ? 'en' : o.lang === 'fr' ? 'fr' : this.s.lang;
    const tracks = ids().map((t) => { const gg = geo(t); const rr = this.recs.get(t) || this.read<TrackRec>(path.join('tracks', t + '.json')); const last = rr && rr.weekends && rr.weekends.length ? rr.weekends[rr.weekends.length - 1] : null; return { id: t, name: gg.def.name, full: gg.def.full, country: gg.meta.country, length: gg.def.length, unlocked: this.s.unlocked.includes(t), bestLap: rr ? rr.bestLap : null, gen: rr && rr.engine ? rr.engine.gen : 0, firstLapGen: rr ? rr.firstLapGen : null, mastered: rr ? !!rr.mastered : false, lastRace: last ? { pos: last.pos, status: last.status } : null }; });
    const trouble = this.trouble(r, g); const notes = circuitNotes(id, lang); const run = this.run; const R = run && run.race;
    const corners = Object.entries(e.notebook.corners).map(([k, v]) => ({ n: +k, ...v })).sort((a, b) => (b.crashes * 3 + b.offs + b.touches * 2) - (a.crashes * 3 + a.offs + a.touches * 2)).slice(0, 5);
    const leo = run ? run.cars[0] : null; const w = this.s.weather;
    return {
      phase: this.phase, pausedFor: this.pausedFor, watched: this.watched(), speed: this.watched() ? SPEED_WATCHED : SPEED_ALONE, auto: this.s.auto, pending: this.s.pending,
      mode: run ? run.mode : this.s.pending === 'weekend' ? 'race' : 'practice',
      driver: { ...LEO, mood: this.s.mood, strategy: this.s.strategy },
      track: { id, name: g.def.name, full: g.def.full, country: g.meta.country, length: g.def.length, width: g.def.width, laps: R ? R.laps : PRACTICE_LAPS, raceLaps: g.meta.raceLaps, turns: g.corners.length, anticlockwise: !!g.meta.anticlockwise, notes, ...(o.geo ? shape(g) : {}) },
      weather: { rain: Math.round(w.rain * 100), wet: Math.round(w.wet * 100), track: Math.round(w.track), air: Math.round(w.air), text: describe(w, lang) },
      gen: e.gen, bestLap: r.bestLap, bestLapGen: r.bestLapGen, firstLapGen: r.firstLapGen, stuck: e.stuck, mastered: r.mastered,
      traffic: this.run && this.run.traffic ? this.run.traffic[0].length : 0, learning: { work: this.s.strategy.work || null, skill: this.s.skill ? { track: this.s.skill.track, name: geo(this.s.skill.track).def.name, lap: this.s.skill.lap, gen: this.s.skill.gen } : null, lapLength: Math.round(geo(id).L), sigma: Math.round(e.sigma * 1000) / 1000, studies: e.studies, school: e.school, hall: e.hall.slice(0, 5).map((h) => ({ lap: h.lap, gen: h.gen })), bestSectors: e.notebook.bestSectors, notebook: corners, trouble: trouble.n || null,
        ideal: e.ideal ?? null, where: e.where || [], drill: e.drill || null, starts: e.starts || null, restarts: e.restarts || 0, credit: e.credit || {}, lastWin: e.lastWin || null, self: e.self || 0, simulator: e.simulator || 0, origins: countOrigins(e.origin) },
      lastRace: this.s.lastRace || null,
      lessons: lessonsFor(this.s.think ? this.s.think.situation : { reason: run && run.mode === 'race' ? 'prerace' : 'debrief', wet: w.wet, track: id, crashCorner: trouble.corner, worn: !!leo && leo.wear > 0.6 }, lang, 3),
      history: r.history.slice(-300), weekends: r.weekends.slice(-6).reverse(), last: this.s.last, career: this.s.career, tracks,
      champ: { season: this.s.champ.season, round: this.s.champ.round, rounds: ids().length, standings: this.s.champ.standings, results: this.s.champ.results.slice(-8).reverse(), champions: this.s.champ.champions },
      radio: this.s.radio.slice(-40).reverse(), journal: this.s.journal.slice(-12).reverse(),
      race: R ? { entrants: R.entrants.map((x) => ({ name: x.name, number: x.number, team: x.team, color: x.color, leo: !!x.leo })), quali: R.quali, plan: R.plan, round: R.round, info: S.raceInfo(run!), incidents: R.incidents.slice(-8).reverse(), results: R.finishOrder.length ? results(run!.cars, R) : null } : null,
      run: run ? { t: Math.round(run.t * 10) / 10, alive: run.cars.filter((c) => c.alive).length, cars: run.cars.length, mode: run.mode } : null,
      points: POINTS
    };
  }
  /** the small status the relay passes to the watchers whenever it changes */
  status(): Record<string, unknown> { const r = this.rec(this.s.track); return { kind: 'status', phase: this.phase, pausedFor: this.pausedFor, mode: this.run ? this.run.mode : 'practice', track: this.s.track, gen: r.engine.gen, bestLap: r.bestLap, radio: this.s.radio.length ? this.s.radio[this.s.radio.length - 1] : null }; }

  /* ---------- jobs (the relay or this Mac's test API) ---------- */
  async answer(job: Job, emit: Emit): Promise<void> {
    const q = job.race || {};
    if (q.think) return this.think(job, emit);
    if (q.control) { const res = this.control(q.control); emit({ type: 'race', data: { ...res, view: this.view({ lang: q.lang, geo: true }) } }); emit({ type: 'done' }); return; }
    emit({ type: 'race', data: this.view({ geo: !!q.geo, lang: q.lang }) }); emit({ type: 'done' });
  }
}

/** which reason a waiting or running job gives for pausing the race (server.ts) */
export function pauseReason(job: Job): PauseReason {
  if (job.race) return null;
  if (job.life && job.life.run) return 'life';
  if (job.felix) return 'felix';
  if (job.ctx && job.ctx.persona === 'human') return 'felix';
  if (job.messages || job.warm) return 'pat';
  return 'busy';
}
/** the gate: the race runs only when nothing else wants the model (a life view is answered apart and never counts) */
export function gate(jobs: Job[], lifeBusy: boolean): Gate {
  for (const j of jobs) { const why = pauseReason(j); if (why) return { busy: true, reason: why }; }
  if (lifeBusy) return { busy: true, reason: 'life' };
  return { busy: false, reason: null };
}

/** (beta 76) where a member of the field came from, in words for his mind */
const ORIGIN_EN: Record<string, string> = { school: 'driving school', sim: 'the simulator', skill: 'the driving you brought from other circuits', hall: 'your fastest driving ever, kept in the field', mutation: 'a small change to your best driving', cross: 'mixing two of your best versions', blend: 'the blend of your ten best versions', self: 'learning from your own best moments', study: 'a study session with the coach', race: 'what your last race taught you', newcomer: 'a wild new idea' };
function countOrigins(o: string[] | undefined): Record<string, number> { const out: Record<string, number> = {}; for (const k of o || []) out[k] = (out[k] || 0) + 1; return out; }
/** the race debrief in words, for his mind after the race */
function debriefText(r: Report): string {
  const p: string[] = [];
  p.push(' Debrief: from P' + r.grid + ' you won ' + r.gained + ' place' + (r.gained === 1 ? '' : 's') + ' and lost ' + r.lost + ' along the way.');
  if (r.gap != null) p.push(r.gap > 0 ? 'On the laps that compare you were ' + (r.gap / 1000).toFixed(2) + ' s a lap slower than the winner, ' + r.winner + '.' : 'On the laps that compare you were as fast as the winner, or faster.');
  if (r.pitMs) p.push('You spent ' + (r.pitMs / 1000).toFixed(1) + ' s stationary in the pits.');
  if (r.offs) p.push('You went off the track ' + r.offs + ' time' + (r.offs === 1 ? '' : 's') + '.');
  if (r.contacts) p.push('Contact with other cars: ' + r.contacts + '.');
  if (r.lesson) p.push('You studied ' + r.lesson.samples + ' moments of this race; that lesson joins your practice on the next circuit.');
  return ' ' + p.join(' ');
}
