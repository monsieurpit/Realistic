/* Project LIFE: Félix's life, simulated continuously (Pat Intelligence 4.5). One character, a world that exists apart from
   him (world.ts), and a cycle that runs at every scene (schedule.ts):

     1. observe     where he is, the time, what he's doing, the weather
     2. evaluate    his needs (energy, hunger, social, fun) and his emotions — numbers kept by deterministic code, never
                    announced by the model (emotion/engine.ts: the same feelings his conversations use)
     3. plan        the world lists what he can do right now (open, reachable, affordable, at the right time) and scores it
                    from his needs, emotions, personality, obligations and goals; the model (when it runs) picks one of the
                    best few, in character, with a one-line thought
     4. validate    the world checks the choice again; anything else is refused and the rules' best option is used
     5. execute     the world moves him, charges or pays him, moves his laptop, picks what happens (incidents, seeded)
     6. experience  needs and emotions change by fixed amounts (and keep changing with time between scenes)
     7. remember    what the WORLD recorded becomes his memory (memory/store.ts, source "life"); a thought or a dream from
                    the model is never taken as a fact (dreams are kept as dreams)

   Emotions are internal variables that steer his choices: curiosity → exploring and learning, boredom → a change of
   activity, low energy → rest, loneliness / a low social need → people, anxiety → studying or calming down.
   Scenes he missed while the Mac was off are lived by the rules alone (no model), so his timeline has no holes. */
import type { Model } from '../../../inference/model.ts';
import { complete, parseJson } from '../../../inference/llm.ts';
import { SLOT } from '../../../inference/slots.ts';
import { log } from '../../../config.ts';
import { local, TZ } from '../memory/chronology.ts';
import type { MemoryStore } from '../memory/store.ts';
import { newId } from '../memory/store.ts';
import type { FeelingsStore } from '../emotion/state.ts';
import { impulse, relax, salient, wake } from '../emotion/engine.ts';
import { IDENTITY, INTERESTS } from '../identity/profile.ts';
import type { EmotionDelta, Emotion, EmotionalState } from '../types.ts';
import type { Weather } from '../tools/everyday.ts';
import { LifeDb, type LifeEvent } from './db.ts';
import { dice } from '../cognition/core/dice.ts';
import { Mind, type MindState, type Happening } from './mind.ts';
import { Core, topicOf } from '../cognition/core/workspace.ts';
import { SelfModel, gapContent, type SelfState } from '../cognition/self.ts';
import { Predictor, type PredictState } from '../cognition/predict.ts';
import { unresolved, consolidate, IDLE_EVERY_MIN } from '../cognition/autonomy.ts';
import { Npcs, whereIs, type NpcsState, type NpcId } from './npcs.ts';
import { transition } from '../storage/transitions.ts';
import { World } from '../world/index.ts';
import { attentionFor, could, notices, type Observer, type Stimulus } from '../perception/perceive.ts';
import { arriving, changeStimulus, initialKnown, passing, visibleState, type Known } from '../perception/observe.ts';
import { newTypedId } from '../storage/ids.ts';
import type { Experience } from './db.ts';
/** how long he keeps expecting a message once someone started typing (minutes) */
export const ANTICIPATION_MIN = 3;
import type { Content, CoreMode, CoreState, CycleTrace } from '../cognition/core/types.ts';
import { lastScene, nextScene, scenesBetween, sceneNow, type Scene } from './schedule.ts';
import { ACTIVITIES, BEATS, BREAKS, DRIFT, INCIDENTS, NEEDS, PLACES, START_GOALS, START_OBJECTS, activity, chores, place, travelMinutes, type Activity, type Goal, type Needs } from './world.ts';

export interface LifeState {
  place: string; activity: string; since: string; until: string;
  needs: Needs; money: number; goals: Goal[];
  lastScene: string | null; lastSceneAt: string | null; updatedAt: string;
  /** incidents already lived (text → day), so the same thing doesn't happen every week */
  lived: Record<string, string>;
  /** (research) when he last felt each body signal (perception: once in a while, not every scene) */
  body?: Record<string, string>;
  /** (beta 9) his usual night's sleep, hours (a running average: a short night is short for HIM) */
  sleepAvg?: number;
  /** (Phase 5) the last idle moment, and when each unresolved thing was last revisited */
  idleAt?: string; revisited?: Record<string, string>;
  /** his last activities, newest last (variety: the same kind of thing over and over gets old) */
  recent?: string[];
  /** on his way somewhere: until when, and where to */
  travelUntil?: string; travelTo?: string;
  /** (Félix plan 4.4) what he knows of the world: the state he last saw of each thing (the world can differ) */
  known?: Known;
  /** the last world change (world.db history seq) his perception has gone through */
  worldSeq?: number;
  /** the last time each conversation was logged on his timeline (one line per conversation per hour, not every message) */
  talks?: Record<string, string>;
}
export interface Option { act: Activity; place: string; travel: number; score: number; why: string[] }
interface Deps { feelings: FeelingsStore; store: MemoryStore; chat: () => Model; weather: () => Weather | null; coreMode?: CoreMode; /** (experiments) false: gaps in his self-model never reach his workspace */ selfAware?: boolean; /** (experiments) false: he never updates his predictions */ learn?: boolean; /** (experiments) processors of his core switched off */ disabled?: string[] }

const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const round = (n: number): number => Math.round(n * 100) / 100;
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = (d: Date): string => { const L = local(d); const h = L.h % 12 || 12; return h + ':' + String(L.min).padStart(2, '0') + (L.h < 12 ? ' am' : ' pm'); };

export class Life {
  readonly db: LifeDb;
  private deps: Deps;
  /** aborted when someone sends a message: the model call stops and the rules finish the scene (people come first) */
  private yieldSignal?: AbortSignal;
  private s: LifeState;
  /** (4.5) his mind: attention, motivation and self-control, what he's putting off, his worries, his secrets (mind.ts) */
  readonly mind: Mind;
  /** (research, beta 9) his cognitive core: perception, workspace, broadcast, bounded recurrence (cognition/core/) */
  readonly core: Core;
  /** (research, Phase 3) what he believes about himself vs. what his record shows (cognition/self.ts) */
  readonly self: SelfModel;
  /** (research, Phase 4) what he expects, and what he learns when it doesn't happen (cognition/predict.ts) */
  readonly predictor: Predictor;
  /** (research, Phase 6) the other people in his world, with lives and decisions of their own (life/npcs.ts) */
  readonly npcs: Npcs;
  /** (Félix plan, Phase 3) the world: places, hours, routes, environment, prices (world/), separate from his life */
  readonly world: World;
  /** what reached him during the scene being lived (processed together at its end) */
  private seen: Content[] = [];
  /** the last cycle (tests and the research view read it) */
  lastCycle: CycleTrace | null = null;
  /** hours of his last night's sleep (the self-model reads it) */
  lastSleep: number | null = null;
  constructor(dir: string, deps: Deps) {
    this.db = new LifeDb(dir); this.deps = deps;
    const now = new Date();
    this.s = this.db.get<LifeState | null>('state', null) || {
      place: 'home', activity: local(now).h < 7 ? 'sleep' : 'youtube', since: now.toISOString(), until: nextScene(now).start.toISOString(),
      needs: { energy: 0.7, hunger: 0.6, social: 0.5, fun: 0.5 }, money: 340, goals: START_GOALS.map((g) => ({ ...g })),
      lastScene: null, lastSceneAt: null, updatedAt: now.toISOString(), lived: {}
    };
    if (!this.db.objects().length) for (const o of START_OBJECTS) this.db.putObject(o);
    // (the world existed before the scenes LIFE may still catch up on: authored from an hour before the last one)
    const since = new Date(Math.min(now.getTime(), (this.s.lastSceneAt ? Date.parse(this.s.lastSceneAt) : now.getTime()) - 3600e3));
    this.world = new World(dir, since); this.world.syncLocation('person:felix', 'place:' + this.s.place, since);
    this.mind = new Mind(this.db.get<MindState | null>('mind', null));
    this.self = new SelfModel(this.db.get<SelfState | null>('self', null));
    this.npcs = new Npcs(this.db.get<NpcsState | null>('npcs', null));
    this.predictor = new Predictor(this.db.get<PredictState | null>('predict', null)); if (deps.learn === false) this.predictor.learn = false;
    this.core = new Core(this.db.get<CoreState | null>('core', null), { feelings: deps.feelings, store: deps.store, mind: () => this.mind, self: () => this.self, mode: deps.coreMode, disabled: deps.disabled, trace: (t) => this.db.cycle(t) });
    if (!this.mind.s.lastDay && local(now).h >= 5) { this.mind.newDay(local(now).date, now, this.deps.store); this.db.set('mind', this.mind.s); } // (a new mind: today's already started)
  }
  get state(): LifeState { return this.s; }
  private save(): void { this.db.set('state', this.s); this.db.set('mind', this.mind.s); this.db.set('core', this.core.s); this.db.set('self', this.self.s); this.db.set('predict', this.predictor.s); this.db.set('npcs', this.npcs.s); }
  saveMind(): void { this.db.set('mind', this.mind.s); }
  private laptopAt(): string { return (this.db.objects().find((o) => o.id === 'laptop') || { location: 'home' }).location; }

  /* ---------- 2 + 6: time passes (needs drift, the activity feeds them, needs move emotions) ---------- */
  private advance(to: Date): void {
    const from = Date.parse(this.s.updatedAt); const h = Math.min(24, Math.max(0, (to.getTime() - from) / 3600e3));
    if (h <= 0) return;
    const a = activity(this.s.activity); const n = { ...this.s.needs };
    if (a && a.id === 'sleep') { n.energy += 0.14 * h; n.hunger += DRIFT.hunger * 0.4 * h; }
    else for (const k of NEEDS) n[k] += (DRIFT[k] + ((a && a.needs[k]) || 0)) * h;
    for (const k of NEEDS) n[k] = round(clamp(n[k]));
    if (a && a.pay) { this.s.money = round(this.s.money + this.world.activityPrice(a.id, a.pay) * h); }
    this.s.needs = n; this.s.updatedAt = to.toISOString();
    // needs move feelings (fixed rules)
    const w = Math.min(1, h); const d: EmotionDelta = {};
    if (n.energy < 0.35) d.fatigue = (0.35 - n.energy) * 0.4 * w; else if (n.energy > 0.7) d.fatigue = -0.05 * w;
    if (n.hunger < 0.3) d.irritation = 0.05 * w;
    if (n.social < 0.3) d.loneliness = (0.3 - n.social) * 0.3 * w; else if (n.social > 0.6) d.loneliness = -0.04 * w;
    if (n.fun < 0.3) d.boredom = (0.3 - n.fun) * 0.35 * w; else if (n.fun > 0.6) d.boredom = -0.04 * w;
    let st = relax(this.deps.feelings.state, to, local(to).h);
    if (Object.keys(d).length) st = impulse(st, d, { why: 'how his body and his day feel', now: to, weight: 0.8 });
    this.deps.feelings.save(st);
    const em = this.deps.feelings.state.emotions;
    this.core.passTime(h, to);
    this.mind.passTime(h, { sleeping: !!a && a.id === 'sleep', stress: em.anxiety, fatigue: Math.max(em.fatigue, 1 - n.energy) });
  }

  /** (4.4) what he knows of the world (the first time: the world as authored, which he grew up in) */
  private knownWorld(at: Date): Known { if (!this.s.known) this.s.known = initialKnown(this.world, at.toISOString()); return this.s.known; }
  /** where he is and what state he's in, for perception */
  private observer(at: Date, moving: 'walk' | 'metro' | null, placeKey = this.s.place): Observer {
    const wp = this.world.get('place:' + placeKey); const env = this.world.conditions(); const a = activity(this.s.activity);
    const outdoors = !!moving || (!!wp && wp.props.kind === 'park') || (!!a && a.tags.includes('outside'));
    return { at, place: 'place:' + placeKey, coord: wp && Array.isArray(wp.props.coord) ? (wp.props.coord as [number, number]) : null, asleep: !moving && this.s.activity === 'sleep', indoors: !outdoors, dark: !!env.dark, moving, attention: attentionFor(moving ? 'travel' : this.s.activity, moving, this.deps.feelings.state.emotions) };
  }
  /** (4.2) what reaches him of these: only what he could perceive and does notice becomes an experience (and, when it
   *  stands out, a memory); the rest stays in the world, unnoticed */
  private sense(stims: Stimulus[], o: Observer, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const known = this.knownWorld(o.at);
    for (const st of stims) {
      const p = could(o, st); if (!notices(o, st, p)) continue;
      const id = this.db.experience({ id: newTypedId('experience', o.at), at: o.at.toISOString(), mode: 'perceived', channel: p.channel, text: st.text, place: o.place, ref: st.ref, provenance: 'observed', clarity: round(p.clarity), data: { why: p.why, salience: st.salience, entity: st.entity, passAt: st.passAt, lit: st.lit, observer: { place: o.place, asleep: o.asleep, indoors: o.indoors, dark: o.dark, moving: o.moving, attention: round(o.attention) } } });
      const e = this.world.get(st.entity); if (e) known[st.entity] = { seen: o.at.toISOString(), state: visibleState(e) };
      ev('noticed', st.text, { experience: id, ref: st.ref, entity: st.entity });
      this.seen.push(this.core.percept({ at: o.at, kind: 'event', topic: 'day', text: st.text, provenance: 'observed', confidence: round(p.clarity), strength: round(st.salience * 0.5), ref: id }));
      if (st.salience >= 0.8) this.remember(o.at, 'daily', st.text, [], 0.3, {}, ['world', 'noticed'], undefined, id);
    }
  }
  /** (4.4) the world's changes since the last scene, each perceived or not from where he is */
  private perceiveWorld(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    try {
      const top = this.world.store.history({ limit: 1 })[0]; const last = this.s.worldSeq;
      if (last === undefined) { this.s.worldSeq = top ? top.seq : 0; this.knownWorld(sc.start); return; } // (the first time: what exists now is what he grew up with)
      const rows = this.world.store.history({ fromSeq: last, limit: 500 }).reverse(); if (!rows.length) return;
      this.s.worldSeq = rows[rows.length - 1].seq;
      const known = this.knownWorld(sc.start); const o = this.observer(sc.start, null);
      this.sense(rows.map((h) => changeStimulus(this.world, h, known)).filter((x): x is Stimulus => !!x), o, ev);
    } catch (e) { log('perception: ' + (e as Error).message); }
  }

  /** minutes from one place to another (the world's route; the old area table if the world doesn't know one of them) */
  private minutes(from: string, to: string, at: Date): number {
    if (from === to) return 0; const r = this.world.route('place:' + from, 'place:' + to, at); if (r) return r.minutes;
    const a = place(from), b = place(to); return a && b ? travelMinutes(a.area, b.area) : 30;
  }
  /** open then? (the world's hours, season and status; the place's own rule if the world doesn't know it) */
  private openAt(id: string, at: Date, wd: number, min: number): boolean { return this.world.get('place:' + id) ? this.world.isOpen('place:' + id, at) : !!place(id) && place(id)!.open(wd, min); }

  /* ---------- 3: what he could do right now, scored ---------- */
  options(now: Date): Option[] {
    const L = local(now); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const min = L.h * 60 + L.min;
    const e = this.deps.feelings.state.emotions; const n = this.s.needs; const here = place(this.s.place) || PLACES[0];
    const weather = this.deps.weather(); const bad = !!weather && (weather.code >= 51 || weather.feelsC < -12);
    const env = this.world.conditions(); // (the world's recorded environment: dark, snow on the ground, the season)
    const laptop = this.laptopAt(); const out: Option[] = []; const plans = this.plans(now);
    const love = (id: string): number => (INTERESTS.find((i) => i.id === id) || { love: 0 }).love;
    let sc0 = 0;
    for (const a of ACTIVITIES) {
      sc0 = 0;
      if (a.when && !a.when(wd, min, L.date)) continue;
      // where: here if possible, else the nearest open place
      const where = a.places.includes('anywhere') ? [here.id] : a.places;
      const best = where.map((id) => place(id)).filter((p): p is NonNullable<typeof p> => !!p)
        .map((p) => ({ p, t: p.id === here.id ? 0 : this.minutes(here.id, p.id, now) })).filter(({ p, t }) => t <= 60 && this.openAt(p.id, new Date(now.getTime() + t * 60000), wd, (min + t) % 1440))
        .sort((x, y) => (x.p.id === here.id ? -1 : y.p.id === here.id ? 1 : x.t - y.t))[0];
      if (!best) continue;
      const cost = this.world.activityPrice(a.id, a.cost || 0); // (the world's price today, not a fixed number)
      if (a.cost && cost > this.s.money) continue;
      if (a.laptop && laptop === 'home' && best.p.id !== 'home' && here.id !== 'home') continue; // (his laptop is at home)
      if (a.tags.includes('outside') && bad && a.id !== 'walk_biscuit') continue;
      if (a.tags.includes('outside') && a.tags.includes('explore') && (env.dark || env.groundSnow)) sc0 -= (env.dark ? 0.35 : 0) + (env.groundSnow ? 0.2 : 0); // (a walk by the river in the dark, or in the slush)
      const why: string[] = []; let sc = sc0; sc0 = 0;
      for (const k of NEEDS) { const g = a.needs[k] || 0; const def = 1 - n[k]; if (g > 0) sc += g * Math.pow(def, 1.3) * 3; else sc += g * def * 2; if (g > 0.1 && def > 0.5) why.push(k); }
      const has = (t: string): boolean => (a.tags as string[]).includes(t);
      if (has('explore') || has('learn')) { sc += e.curiosity * 0.8; if (e.curiosity > 0.5) why.push('curiosity'); }
      if (has('fun') || has('explore')) sc += e.boredom * 0.7;
      if (a.id === this.s.activity && !has('obligation') && a.id !== 'sleep') { sc -= 0.15 + e.boredom * 1.0; } // (boredom wants a change)
      const rec = (this.s.recent || []).slice(-3).map((id) => activity(id)).filter((x): x is Activity => !!x);
      if (has('screen') && has('fun') && rec.filter((x) => x.tags.includes('screen') && x.tags.includes('fun')).length >= 2) sc -= 0.3 + e.boredom * 0.5; // (a third screen in a row)
      if (a.id === 'get_ready' && this.s.activity !== 'get_ready') sc += 1.6;
      if (a.id === 'breakfast' && min < 9 * 60 + 30) sc += 0.6;
      if (has('study') && wd >= 1 && wd <= 5 && min >= 19 * 60 && min < 22 * 60 + 30) sc += 0.45 * (1 - e.boredom); // (weeknight homework guilt)
      if (has('social')) { sc += e.loneliness * 1.0 + (1 - n.social) * 0.3 + e.confidence * 0.15; if (e.loneliness > 0.4) why.push('loneliness'); }
      if (has('rest')) { sc += e.fatigue * 0.6 + (1 - n.energy) * 0.5; }
      if (has('study')) { sc += e.anxiety * 0.6; }
      if (a.id === 'classes') { sc += n.energy < 0.12 ? 0.4 : 2.2; why.push('class'); }
      if (a.id === 'shift') { sc += 3; why.push('his shift'); }
      if (a.id === 'family_supper') sc += 0.9;
      if (a.id === 'sleep') { const night = min >= 23 * 60 || min < 7 * 60; sc += night ? (1 - n.energy) * 2 + (min < 7 * 60 ? 2 : 0.6) : -1.2; if (night) why.push('it\'s late'); }
      if (a.id === 'scroll' && (min >= 23 * 60 + 30 || min < 60)) sc += 0.3;
      if (a.id === 'workout' && n.energy < 0.15) continue; // (Phase 6: his body can't — the world refuses it)
      if (a.with === 'jay') { const pj = this.predictor.expect('social:jay-free:' + wd, 0.8); sc += (pj - 0.8) * 1.5; } // (what he's learned about when Jay's free)
      // his goals: deadlines get closer
      for (const g of this.s.goals) if (g.by && g.by.includes(a.id) && g.due) { const days = (Date.parse(g.due + 'T23:00:00Z') - now.getTime()) / 864e5; const u = clamp((14 - days) / 14) * 0.9 * (1 - g.progress); if (u > 0.05) { sc += u; why.push(g.id === 'project' ? 'the project deadline' : 'finals'); } }
      // his personality: what he loves
      if (has('screen')) sc += love('pc') * 0.15; if (a.id === 'rocket_league') sc += love('games') * 0.3; if (a.id === 'code') sc += love('code') * 0.25; if (a.id === 'poutine') sc += love('food') * 0.2;
      for (const pl of plans) if (pl.activity === a.id && pl.date === L.date && !this.s.lived['plan:' + pl.text] && (pl.minute == null || Math.abs(pl.minute - min) <= 75)) { sc += pl.minute == null ? 1.2 : 2.6; why.push('he said he would'); }
      const mp = this.mind.pull(a.id, now, { boredom: e.boredom, fatigue: Math.max(e.fatigue, 1 - n.energy), anxiety: e.anxiety, sessions: this.predictor.expect('task:sessions', 1.5) }); sc += mp.score; if (mp.why) why.push(mp.why);
      const pb = this.core.planBias(a.id, now); if (pb) { sc += pb; if (pb > 0.15) why.push('on his mind'); }
      if (a.cost) sc -= cost / 40;
      // (Phase 4) what he expects: how long the trip takes, how good it'll feel (his learned models, not the world's numbers)
      sc -= (best.t ? this.predictor.expect('travel:' + route(here.area, best.p.area), best.t) : 0) / 60;
      if (has('fun') || has('social')) { const pr = enjoyPrior(a); sc += (this.predictor.expect('enjoy:' + a.id, pr) - pr) * 0.8; }
      sc += (dice(L.date + ':' + min + ':' + a.id) - 0.5) * 0.2; // (a little of the unexpected, the same each time)
      out.push({ act: a, place: best.p.id, travel: best.t, score: round(sc), why });
    }
    return out.sort((x, y) => y.score - x.score);
  }

  /* ---------- the whole cycle, for every scene since the last one ---------- */
  async run(now = new Date(), useModel = true, yieldSignal?: AbortSignal): Promise<string> {
    this.yieldSignal = yieldSignal;
    const from = this.s.lastSceneAt ? new Date(this.s.lastSceneAt) : new Date(now.getTime() - 3 * 3600e3);
    let todo = scenesBetween(from, now, 400);
    if (!todo.length) return 'no new scene';
    if (todo.length > 64) { // (off for more than about two days: time just passes, then he picks his life up again)
      this.advance(todo[todo.length - 2].start);
      this.db.event({ at: todo[todo.length - 2].start.toISOString(), scene: todo[todo.length - 2].key, kind: 'gap', place: this.s.place, activity: this.s.activity, text: 'A stretch of days went by the way they usually do' });
      todo = todo.slice(-1);
    }
    let last = '';
    for (let i = 0; i < todo.length; i++) last = await this.scene(todo[i], useModel && i === todo.length - 1);
    return last;
  }

  private async scene(sc: Scene, useModel: boolean): Promise<string> {
    const t = sc.start; this.advance(t);
    try { for (const c of this.world.tick(t, this.deps.weather())) transition({ at: t.toISOString(), subsystem: 'world', entity: c.entity, change: 'changed', cause: c.cause }); } catch (e) { log('world tick: ' + (e as Error).message); }
    const at = t.toISOString(); const ev = (kind: string, text: string, data?: Record<string, unknown>): number => this.db.event({ at, scene: sc.key, kind, place: this.s.place, activity: this.s.activity, text, data });
    ev('scene', (sc.night ? 'Night scene ' : 'Scene ') + sc.key.slice(11), { needs: this.s.needs, by: useModel ? 'model' : 'rules' });
    this.seen = [];
    this.perceiveWorld(sc, ev); // (4.4: what changed in the world since the last scene, where he could perceive it)
    if (!sc.night) { this.mindScene(sc, ev); this.feelBody(sc); this.inbox(sc, ev); }
    let summary = '';
    if (sc.night && this.s.activity === 'sleep') summary = await this.night(sc, useModel, ev);
    else summary = await this.decide(sc, useModel, ev);
    // (research) what reached him in this scene goes through his cognitive core: competition, broadcast, recurrence
    if (this.seen.length || this.core.s.pending.length) { this.lastCycle = this.core.cycle(sc.start, this.seen, { scene: sc.key, activity: this.s.activity }) || this.lastCycle; }
    for (const i of this.npcs.s.inferences) if (i.after === null && this.core.s.readings[i.ref]) i.after = this.core.s.readings[i.ref].valence; // (his reading once he knew why)
    this.seen = [];
    this.s.lastScene = sc.key; this.s.lastSceneAt = at; this.s.until = nextScene(new Date(t.getTime() + 60000)).start.toISOString();
    this.save();
    return summary;
  }

  /* night: still asleep — a dream, a moment awake, or just sleep */
  private async night(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<string> {
    // (Phase 5) once a night, his memory consolidates the day that just ended
    const day = local(new Date(sc.start.getTime() - 12 * 3600e3)).date; // (any night scene, 00:00–05:59: the day that just ended)
    if (local(sc.start).h >= 1 && local(sc.start).h < 6 && !this.s.lived['consolidated:' + day]) {
      this.s.lived['consolidated:' + day] = sc.start.toISOString();
      const c = consolidate(this.deps.store, this.predictor, day, sc.start, Object.fromEntries(ACTIVITIES.map((a) => [a.id, a.doing.replace(/^(?:in|at|on) /, '')])));
      if (c.gist || c.preferences.length) ev('consolidation', 'While he slept: ' + (c.gist ? 'his day became one memory' : '') + (c.gist && c.preferences.length ? '; ' : '') + c.preferences.map((p) => p.summary.toLowerCase()).join('; '), { gist: c.gist ? c.gist.id : null, preferences: c.preferences.length, faded: c.faded });
    }
    const e = this.deps.feelings.state.emotions; const r = dice(sc.key + ':night');
    const wake = clamp(0.06 + e.anxiety * 0.35 + (1 - this.s.needs.hunger) * 0.08 + e.excitement * 0.1);
    if (r < wake) {
      const text = ['Woke up for a minute, checked my phone, went back to sleep', 'Woke up thirsty, drank water in the dark kitchen, back to bed', 'Woke up from Biscuit snoring and couldn\'t fall back asleep right away'][Math.floor(dice(sc.key + ':w') * 3)];
      ev('awake', text); this.deps.feelings.save(impulse(this.deps.feelings.state, { fatigue: 0.04 }, { why: 'woke up in the night', now: sc.start, weight: 0.6 }));
      return text;
    }
    const intensity = salient(this.deps.feelings.state, 3).reduce((s, x) => s + x.above, 0);
    if (r < wake + clamp(0.3 + intensity * 0.5)) {
      const dream = useModel ? await this.dream(sc) : '';
      const text = dream || 'Had a dream I can\'t really remember';
      ev('dream', text);
      if (dream) this.remember(sc.start, 'dream', 'Dreamt that ' + dream.replace(/^i dreamt( that)?\s*/i, '').replace(/^./, (c) => c.toLowerCase()), [], 0.15, {}, ['dream'], 'A dream — not something that really happened.');
      return text;
    }
    ev('sleep', 'Slept'); return 'Slept';
  }

  private async dream(sc: Scene): Promise<string> {
    const recent = this.deps.store.view(null).filter((m) => m.scope === 'self' && m.kind !== 'dream').slice(-12).map((m) => m.summary).slice(-5);
    const feel = salient(this.deps.feelings.state, 3).map((x) => x.e).join(', ');
    try {
      const r = await complete(this.deps.chat(), [
        { role: 'system', content: 'You write the dream a 19-year-old guy from Montréal (Félix) is having right now, the way he\'d tell it in the morning: one or two short sentences, first person, past tense, dream logic (odd mixes, places that change), nothing explicit. No intro.' },
        { role: 'user', content: 'Things on his mind lately: ' + recent.join(' | ') + '\nHow he feels: ' + feel + '\nThe dream:' }
      ], { temperature: 0.95, maxTokens: 70, slot: SLOT.other, timeoutMs: 60000, signal: this.yieldSignal });
      return String(r.text || '').replace(/^["“]|["”]$/g, '').trim().slice(0, 300);
    } catch (e) { log('life: dream failed:', (e as Error).message); return ''; }
  }

  /* day (or awake at night): plan, validate, execute, experience, remember */
  private async decide(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<string> {
    const opts = this.options(sc.start); if (!opts.length) { ev('stay', 'Kept doing what I was doing'); return 'no option'; }
    const top: Option[] = []; for (const o of opts) if (!top.some((x) => x.act.id === o.act.id)) { top.push(o); if (top.length >= 4) break; }
    let chosen = top[0]; let by: 'model' | 'rules' = 'rules'; let thought = ''; let note = 'the rules\' best option';
    // class and his shifts: he goes (a real person doesn't reconsider them every 45 minutes), unless he's exhausted
    const duty = opts.find((o) => o.act.tags.includes('obligation'));
    if (duty && this.s.needs.energy >= 0.15) { chosen = duty; note = 'an obligation (' + duty.act.id + ')'; }
    else if (useModel && top.length > 1) {
      const pick = await this.ask(sc, top);
      if (pick) {
        const o = top[pick.choice - 1];
        // 4. validate: the world checks it again (it must be one of the options it offered, still possible now)
        const recheck = o && this.options(sc.start).find((x) => x.act.id === o.act.id && x.place === o.place);
        if (recheck) { chosen = recheck; by = 'model'; thought = pick.thought; note = 'accepted'; }
        else { note = 'refused: "' + String(pick.choice) + '" is not possible right now (the rules chose)'; thought = pick.thought; }
      } else note = 'the model gave no valid choice (the rules chose)';
    }
    // (4.5) an impulse can win over what he meant to do (his self-control decides), and he notices after
    if (!chosen.act.tags.includes('obligation')) {
      const em = this.deps.feelings.state.emotions;
      const imp = this.mind.impulse(chosen.act.id, sc.start, { boredom: em.boredom, fatigue: Math.max(em.fatigue, 1 - this.s.needs.energy) }, sc.key);
      const alt = imp && (opts.find((x) => x.act.id === imp.activity) || opts.find((x) => x.act.id === 'youtube'));
      if (imp && alt) {
        ev('impulse', imp.text, { meant: chosen.act.id }); this.self.observe('phone', 0, sc.start);
        this.seen.push(this.core.percept({ at: sc.start, kind: 'activity', topic: 'phone', text: imp.text, textFr: imp.textFr, provenance: 'observed', confidence: 1, strength: 0.35, valence: -0.2 }));
        this.db.event({ at: new Date(sc.start.getTime() + imp.afterMin * 60000).toISOString(), scene: sc.key, kind: 'beat', place: this.s.place, activity: alt.act.id, text: imp.after });
        this.mind.think('impulse', 'wasting time on his phone instead of doing stuff', 'perdre son temps sur son cell au lieu de faire ses affaires', 0.4, sc.start);
        this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: 0.05, boredom: -0.03 }, { why: 'scrolled instead of what he meant to do', now: sc.start, weight: 0.7 }));
        note = 'impulse: meant ' + chosen.act.id + ', ended up ' + alt.act.id; chosen = alt;
      }
    }
    // (Phase 6) plans with Jay need Jay: he decides for himself (and Félix learns when Jay tends to be free)
    if (chosen.act.with === 'jay' && this.s.activity !== chosen.act.id) {
      const ans = this.npcs.jayAnswers(sc.start); transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:jay', change: 'decision', to: { yes: ans.yes }, cause: ans.why }); const wd = new Date(local(sc.start).date + 'T12:00:00Z').getUTCDay();
      this.predictor.resolve('social:jay-free:' + wd, ans.yes ? 1 : 0, sc.start, undefined, 0.8);
      if (!ans.yes) {
        ev('social', 'Texted Jay to ' + (chosen.act.id === 'rocket_league' ? 'play' : 'hang out') + ': ' + ans.why, { npc: 'jay', yes: false });
        this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: 'friends', text: ans.why, textFr: ans.whyFr, provenance: 'reported', confidence: 1, strength: 0.35, valence: -0.2, people: ['jay'] }));
        const alt = opts.find((o) => o.act.with !== 'jay' && !o.act.tags.includes('obligation') && o.act.id !== 'sleep');
        if (alt) { note = 'Jay said no (' + ans.why + '): ' + alt.act.id; chosen = alt; }
      } else this.npcs.together('jay', sc.start, chosen.act.id);
    }
    this.db.action({ at: sc.start.toISOString(), scene: sc.key, options: top.map((o) => ({ id: o.act.id, score: o.score })), chosen: chosen.act.id, by, thought, valid: !note.startsWith('refused') && !note.startsWith('the model gave'), note });
    return this.execute(sc, chosen, thought, ev);
  }

  private async ask(sc: Scene, top: Option[]): Promise<{ choice: number; thought: string } | null> {
    const L = local(sc.start); const wd = WD[new Date(L.date + 'T12:00:00Z').getUTCDay()];
    const n = this.s.needs; const word = (v: number, lo: string, mid: string, hi: string): string => (v < 0.3 ? lo : v < 0.6 ? mid : hi);
    const body = [word(n.energy, 'exhausted', 'a bit tired', 'rested'), word(n.hunger, 'hungry', 'could eat', 'not hungry'), word(n.social, 'missing people', 'fine on people', 'had enough people for now'), word(n.fun, 'bored out of his mind', 'could use something fun', 'entertained')].join(', ');
    const feels = salient(this.deps.feelings.state, 4).map((x) => x.e + (x.v > 0.6 ? ' (strong)' : '')).join(', ') || 'calm';
    const goals = this.s.goals.filter((g) => g.progress < 1).map((g) => g.text + (g.due ? ' (by ' + g.due + ')' : '')).join('; ');
    const mine = this.plans(sc.start).filter((p) => p.date === L.date).map((p) => p.text).join('; ');
    const cur = activity(this.s.activity);
    const mt = this.mind.top(); const due = this.mind.pending(sc.start).filter((t) => t.remembered).map((t) => t.text + ' (due ' + t.due + ', ' + Math.round(t.progress * 100) + '% done)').join('; ');
    const will = this.mind.s.control < 0.3 ? ' Your willpower is low right now.' : this.mind.s.control > 0.7 ? ' You feel disciplined today.' : '';
    const lines = top.map((o, i) => (i + 1) + ') ' + o.act.doing + (o.place !== this.s.place ? ' (' + (place(o.place) || { name: o.place }).name + ', ' + o.travel + ' min away)' : '') + (o.act.cost ? ' — $' + o.act.cost : ''));
    try {
      const r = await complete(this.deps.chat(), [
        { role: 'system', content: 'You are ' + IDENTITY.name.full + ', 19, from Verdun in Montréal, a Computer Science student at Dawson who works at a computer shop. You are living your day. Decide what you do next, like yourself — the way a real 19-year-old would, not the "productive" answer. Answer only JSON: {"choice": <number>, "thought": "<one short line in your head, first person, casual>"}' },
        { role: 'user', content: 'It\'s ' + wd + ', ' + clock(sc.start) + '. You\'re at ' + (place(this.s.place) || { name: this.s.place }).name + (cur ? ', you were ' + cur.doing : '') + '.\nYour body: ' + body + '. On your mind: ' + feels + '.' + (mt ? ' Stuck in your head: ' + mt.text + '.' : '') + will + '\nYour goals: ' + goals + '.' + (due ? '\nHomework you know about: ' + due + '.' : '') + (mine ? '\nYou told people you would: ' + mine + '.' : '') + '\nWhat you can do now:\n' + lines.join('\n') + '\nYour choice:' }
      ], { temperature: 0.7, maxTokens: 70, json: true, slot: SLOT.other, timeoutMs: 60000, signal: this.yieldSignal });
      const j = parseJson(r.text) as { choice?: unknown; thought?: unknown } | null;
      const c = Number(j && j.choice);
      return Number.isInteger(c) && c >= 1 && c <= top.length ? { choice: c, thought: String((j && j.thought) || '').slice(0, 200) } : null;
    } catch (e) { log('life: decision failed:', (e as Error).message); return null; }
  }

  /* 5–7: the world carries it out, he lives it, and what the world recorded becomes his memory */
  private execute(sc: Scene, o: Option, thought: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): string {
    const from = place(this.s.place) || PLACES[0]; const to = place(o.place) || PLACES[0];
    const a = o.act; const said: string[] = [];
    if (to.id !== from.id) {
      // his laptop goes with him when he'll need it, and comes back home with him
      if (a.laptop && from.id === 'home') this.db.putObject({ id: 'laptop', name: 'his laptop', location: 'felix' });
      if (to.id === 'home' && this.laptopAt() === 'felix') this.db.putObject({ id: 'laptop', name: 'his laptop', location: 'home' });
      const way = this.world.route('place:' + from.id, 'place:' + to.id, sc.start); // (the world's map: walking, the metro, its hours)
      const base = way ? way.minutes : travelMinutes(from.area, to.area); const metro = way ? way.metro : from.area === 'downtown' || to.area === 'downtown';
      // (Phase 4: the world's real time — a metro stop now and then, a few minutes either way — against what he expected)
      const stopped = metro && dice(sc.key + ':metro') < 0.15;
      const t = Math.max(3, Math.ceil(base * 0.85), base + (stopped ? 15 : 0) + Math.round((dice(sc.key + ':jitter') - 0.5) * 6)); // (a little faster than usual at most: the route is the world's)
      const rk = 'travel:' + route(from.area, to.area); this.predictor.predict(rk, base, sc.start, sc.key);
      const how = way ? this.world.routeWords(way) : metro ? 'Took the green line' : 'Walked';
      { const mv = this.world.move('person:felix', 'place:' + to.id, sc.start, t, how.toLowerCase() + ', ' + t + ' min'); if (!mv.ok) log('world: the move to ' + to.id + ' was refused: ' + (mv.reasons || []).join('; ')); }
      transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'moved', from: { place: from.id }, to: { place: to.id }, cause: how.toLowerCase() + ', ' + t + ' min (nominal ' + base + ')' });
      ev('travel', how + (to.id === 'home' ? ' home' : ' to ' + to.name.split(' (')[0]) + ' (' + t + ' min)', { from: from.id, to: to.id, minutes: t, nominal: base });
      this.s.place = to.id; this.s.travelUntil = new Date(sc.start.getTime() + t * 60000).toISOString(); this.s.travelTo = to.id === 'home' ? 'home' : to.name.split(' (')[0];
      if (stopped) this.incident(sc, INCIDENTS.travel_downtown[0], ev);
      // (4.5) what he passes on the way, and what he finds when he gets there
      if (way) { const known = this.knownWorld(sc.start); this.sense(passing(this.world, way, known), this.observer(sc.start, way.metro && !way.legs.some((l) => l.mode === 'walk') ? 'metro' : 'walk', from.id), ev); }
      { const arrive = new Date(sc.start.getTime() + t * 60000); this.sense(arriving(this.world, 'place:' + to.id, this.knownWorld(arrive)), this.observer(arrive, null, to.id), ev); }
      const pe = this.predictor.resolve(rk, t, sc.start, sc.key);
      if (pe && pe.surprise >= 1.5) this.seen.push(this.core.percept({ at: sc.start, kind: 'expectation', topic: 'day', text: pe.error > 0 ? 'The trip took ' + Math.round(pe.error) + ' minutes longer than he expected' : 'Got there ' + Math.round(-pe.error) + ' minutes sooner than he expected', textFr: pe.error > 0 ? 'Le trajet a pris ' + Math.round(pe.error) + ' minutes de plus que prévu' : 'Arrivé ' + Math.round(-pe.error) + ' minutes plus tôt que prévu', provenance: 'observed', confidence: 1, strength: 0.25 + Math.min(0.5, Math.abs(pe.error) / 40), valence: pe.error > 0 ? -0.3 : 0.2 }));
    }
    const continuing = a.id === this.s.activity && to.id === from.id;
    if (!continuing && this.s.activity === 'sleep' && a.id !== 'sleep') {
      // (beta 9) he wakes up close to neutral: yesterday mostly stays in yesterday (emotion/engine.ts › wake)
      const slept = Math.max(0, (sc.start.getTime() - Date.parse(this.s.since)) / 3600e3); const usual = this.s.sleepAvg ?? 7.5;
      if (slept >= 3) { this.deps.feelings.save(wake(this.deps.feelings.state, sc.start, local(sc.start).h, slept, usual)); this.s.sleepAvg = round(usual * 0.8 + Math.min(12, slept) * 0.2); this.lastSleep = slept; this.self.observe('sleep', slept >= 7.5 ? 1 : slept >= 6.5 ? 0.5 : 0, sc.start); }
    }
    if (!continuing) { transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'activity', from: { activity: this.s.activity, place: from.id }, to: { activity: a.id, place: to.id }, cause: thought ? 'his choice: ' + thought.slice(0, 120) : undefined, ref: 'event:scene-' + sc.key.replace(/[^0-9]/g, '') }); this.s.activity = a.id; this.s.since = sc.start.toISOString(); }
    this.s.recent = [...(this.s.recent || []), a.id].slice(-6);
    const cost = a.cost ? this.world.activityPrice(a.id, a.cost) : 0;
    if (cost) { this.s.money = round(this.s.money - cost); }
    const short = to.name.split(' (')[0]; const named = a.past.toLowerCase().includes(short.split(' ').slice(-1)[0].toLowerCase()) || a.past.toLowerCase().includes(short.split(' ')[0].toLowerCase());
    const text = continuing ? 'Still ' + a.doing.replace(/^(?:in|at|on) /, (m) => m) : a.past + (to.id === 'home' || named ? '' : ' (' + short + ')');
    ev(continuing ? 'continue' : 'activity', text, { activity: a.id, thought, cost, money: this.s.money });
    said.push(text);
    this.deps.feelings.save(impulse(this.deps.feelings.state, a.feel, { why: a.past.toLowerCase(), now: sc.start, weight: 0.8 }));
    // the world may make something happen (seeded: the same scene, the same thing)
    const pool = (INCIDENTS[a.id] || []).filter((x) => !this.s.lived[x.text] || (sc.start.getTime() - Date.parse(this.s.lived[x.text])) / 864e5 > 10);
    if (pool.length && dice(sc.key + ':incident') < 0.3) { const x = pool[Math.floor(dice(sc.key + ':which') * pool.length)]; this.incident(sc, x, ev); said.push(x.text); }
    this.beats(sc, a, to.id !== from.id ? this.minutes(from.id, to.id, sc.start) : 0, to.id);
    if (['text_friends', 'scroll', 'youtube'].includes(a.id)) this.textNoemie(sc, ev); // (he texts her from wherever he is on his phone)
    // (Phase 4) how good it actually was, against how good he expected it to be (fun and social things)
    if (!continuing && (a.tags.includes('fun') || a.tags.includes('social'))) {
      const inc = this.seen.filter((c) => c.kind === 'event' || c.kind === 'social').reduce((x, c) => x + (c.valence || 0), 0);
      const reps = (this.s.recent || []).slice(-4, -1).filter((id) => id === a.id).length;
      const felt = Math.max(-1, Math.min(1, valenceOfFeel(a.feel) + inc * 0.5 - reps * 0.15 + (dice(sc.key + ':felt') - 0.5) * 0.2));
      const pe = this.predictor.resolve('enjoy:' + a.id, felt, sc.start, sc.key, enjoyPrior(a));
      if (pe && pe.surprise >= 1.5) this.seen.push(this.core.percept({ at: sc.start, kind: 'expectation', topic: topicOf(a.past), text: pe.error < 0 ? a.past + ': not as good as he thought it would be' : a.past + ': better than he expected', textFr: pe.error < 0 ? 'Moins le fun que prévu : ' + (a.doingFr || a.doing) : 'Mieux que prévu : ' + (a.doingFr || a.doing), provenance: 'observed', confidence: 1, strength: 0.25 + Math.min(0.4, pe.surprise * 0.1), valence: pe.error < 0 ? -0.25 : 0.3 }));
    }
    if (!continuing || ['study', 'workout'].includes(a.id)) this.happen(sc, this.mind.did(a.id, sc.start, a.with && a.with !== 'family' ? [a.with] : a.with === 'family' ? ['mom', 'dad', 'chloe'] : []), ev);
    if (a.id === 'noemie_show' && !continuing) { const her = this.npcs.noemieAfterShow(sc.start); const h = this.mind.showOutcome(sc.start, this.deps.feelings.state.emotions.confidence, her.open); if (h) this.npcs.together('noemie', sc.start, 'her show'); if (h) { this.happen(sc, [h], ev, 0.8, ['noemie']); said.push(h.text); } }
    for (const g of this.s.goals) if (g.by && g.by.includes(a.id)) g.progress = round(Math.min(1, g.progress + 0.03));
    // a plan he made in a conversation, kept
    for (const pl of this.plans(sc.start)) if (pl.activity === a.id && pl.date === local(sc.start).date && !this.s.lived['plan:' + pl.text]) { this.s.lived['plan:' + pl.text] = sc.start.toISOString(); ev('plan', 'Did what I said I would: ' + pl.text.replace(/^./, (c) => c.toLowerCase())); }
    // the memory: what's worth remembering from it (going out, seeing people, work — not every YouTube video)
    const today = local(sc.start).date; const key = 'mem:' + a.id + ':' + today;
    if (!['sleep', 'youtube', 'scroll', 'eat_home', 'netflix', 'text_friends'].includes(a.id) && !this.s.lived[key]) {
      this.s.lived[key] = sc.start.toISOString();
      this.remember(sc.start, 'daily', text, a.with && a.with !== 'family' ? [a.with] : a.with === 'family' ? ['mom', 'dad', 'chloe'] : [], 0.15, a.feel, [a.id, ...a.tags]);
    }
    this.prune();
    return said.join(' — ');
  }

  /** (4.5) the scene's few minutes of small actions: 3 to 5 of them (seeded), spread over its first ~5 minutes, a chore some
   *  evenings at home, and the break between classes when it falls during this scene */
  private beats(sc: Scene, a: Activity, travelMin: number, at: string): void {
    const travelled = travelMin > 0;
    const L = local(sc.start); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const min = L.h * 60 + L.min;
    const pool = [...(travelled ? (BEATS.travel || []).slice(0, 3) : []), ...(BEATS[a.id] || [])];
    if (!pool.length) return;
    const order = pool.map((b, i) => ({ b, r: dice(sc.key + ':beat:' + i) })).sort((x, y) => x.r - y.r).map((x) => x.b);
    const n = Math.min(order.length, 3 + Math.floor(dice(sc.key + ':beats') * 3));
    const picked = travelled ? [...pool.slice(0, Math.min(2, pool.length)), ...order.filter((b) => !pool.slice(0, 2).includes(b))].slice(0, n) : order.slice(0, n);
    if (at === 'home') { const c = chores(wd, min); if (c.length && dice(sc.key + ':chore') < 0.7) picked.push(c[Math.floor(dice(sc.key + ':which-chore') * c.length)]); }
    const travelBeats = travelled ? picked.filter((b) => (BEATS.travel || []).includes(b)).length : 0;
    picked.forEach((b, i) => {
      const text = b.replace('{thought}', this.thought(sc, i));
      // (on the way: spread over the trip; then what he does there, once he's arrived)
      const off = i < travelBeats ? Math.round((i * travelMin * 60000) / Math.max(1, travelBeats)) : travelMin * 60000 + Math.round(((i - travelBeats) * 5 * 60000) / Math.max(1, picked.length - travelBeats));
      this.db.event({ at: new Date(sc.start.getTime() + off).toISOString(), scene: sc.key, kind: 'beat', place: this.s.place, activity: a.id, text: text.charAt(0).toUpperCase() + text.slice(1) });
    });
    if (a.id === 'classes') for (const [b0, b1, kind] of BREAKS) if (kind === 'break' && b0 > min && b0 < min + 45) this.db.event({ at: new Date(sc.start.getTime() + (b0 - min) * 60000).toISOString(), scene: sc.key, kind: 'beat', place: this.s.place, activity: a.id, text: 'Break between classes (' + (b1 - b0) + ' min): the vending machine, his phone, a quick chat in the hallway' });
  }
  /** what's on his mind right now (seeded): Noémie most of all, a deadline, something that happened, a memory */
  private thought(sc: Scene, i: number): string {
    const now = sc.start; const opts: Array<[number, string]> = [];
    const showDays = (Date.parse('2026-12-05T20:00:00Z') - now.getTime()) / 864e5;
    opts.push([showDays > 0 && showDays < 30 ? 3.5 : 2, showDays > 0 && showDays < 30 ? 'Noémie, and her show on December 5 (is he actually going to talk to her this time?)' : 'Noémie (he still hasn\'t told her)']);
    for (const g of this.s.goals) if (g.due && g.progress < 1 && g.id !== 'noemie_show') { const d = (Date.parse(g.due + 'T23:00:00Z') - now.getTime()) / 864e5; if (d > 0 && d < 21) opts.push([1.5, g.id === 'project' ? 'the web dev project due ' + g.due.slice(5).replace('-', '/') + ' (and Olivier doing nothing)' : g.id === 'finals' ? 'his finals, especially databases' : g.text]); }
    const inc = this.db.events(new Date(now.getTime() - 12 * 3600e3).toISOString(), now.toISOString(), 200).filter((e) => e.kind === 'incident').pop();
    if (inc) opts.push([1.2, inc.text.replace(/^./, (c) => c.toLowerCase())]);
    for (const t of this.mind.s.wm.slice(0, 2)) opts.push([1 + t.salience * 2, t.text]);
    const e = this.deps.feelings.state.emotions; if (e.loneliness > 0.4) opts.push([1, 'how long it\'s been since he really hung out with people']);
    opts.push([0.8, 'Biscuit getting old']); opts.push([0.6, 'Grand-papa\'s green hat in his closet']); opts.push([0.7, 'Barça\'s next match']);
    const total = opts.reduce((t, [w]) => t + w, 0); let r = dice(sc.key + ':thought:' + i) * total;
    for (const [w, t] of opts) { r -= w; if (r <= 0) return t; }
    return opts[0][1];
  }

  /** (4.5) at the start of a day scene: a new day (his assignments, what fades), what's coming (worries), what he
   *  suddenly remembers, a skipped workout */
  private mindScene(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const L = local(sc.start); const out: Happening[] = [];
    if (L.h >= 5 && this.mind.s.lastDay && this.mind.s.lastDay !== L.date) { // (a new day: yesterday without a phone impulse counts for him)
      const imp = this.mind.s.impulseAt ? local(new Date(this.mind.s.impulseAt)).date : ''; if (imp !== this.mind.s.lastDay) this.self.observe('phone', 1, sc.start);
    }
    if (L.h >= 5 && this.mind.s.lastDay !== L.date) this.npcs.day(L.date); // (their days go on too)
    if (L.h >= 5) out.push(...this.mind.newDay(L.date, sc.start, this.deps.store));
    out.push(...this.mind.upcoming(sc.start, this.deps.feelings.state.emotions.confidence));
    if (this.s.activity !== 'sleep') out.push(...this.mind.reminders(sc.start, this.s.place));
    out.push(...this.mind.checkSkipped(sc.start));
    this.happen(sc, out, ev);
    // (Phase 3) the biggest well-founded gap between what he believes about himself and his record can come to mind
    // (it still has to win his workspace)
    if (this.deps.selfAware !== false && this.s.activity !== 'sleep') { const g = this.self.gaps(sc.start)[0]; if (g) { const c = gapContent(g.b, g.gap, sc.start); this.seen.push(this.core.percept({ at: sc.start, kind: 'self', topic: g.b.topic, text: c.text, textFr: c.textFr, provenance: 'inferred', confidence: Math.min(0.9, 0.4 + g.b.n * 0.05), strength: c.strength, valence: c.valence, belief: g.b.id })); } }
  }
  /** what happened in his head: on his timeline, in his feelings, and the bigger ones in his memory */
  private happen(sc: Scene, hs: Happening[], ev: (k: string, t: string, d?: Record<string, unknown>) => number, importance = 0, people: string[] = []): void {
    for (const h of hs) {
      ev('mind', h.text);
      const task = /^Suddenly remembered|^Handing in|^Finished/.test(h.text);
      const t = h.text; // (Phase 3: what this outcome says about him)
      if (/^Workout done|^Skipped his workout/.test(t)) this.predictor.resolve('self:workout', /^Workout/.test(t) ? 1 : 0, sc.start, undefined, this.self.s.beliefs.training.believed);
      if (/^Finished /.test(t) && h.data && h.data.sessions) this.predictor.resolve('task:sessions', h.data.sessions, sc.start, undefined, 1.5);
      else if (/^Handing in /.test(t) && h.data && h.data.sessions > 0 && h.data.progress >= 0.3) this.predictor.resolve('task:sessions', Math.round(h.data.sessions / h.data.progress * 10) / 10, sc.start, undefined, 1.5); // (unfinished: what it would have taken, from how far his sessions got him)
      if (/^(Talked to|Saw|Went up to) Noémie after the show/.test(t)) this.predictor.resolve('social:noemie-talk', /^Talked/.test(t) ? 1 : /^Went up/.test(t) ? 0.5 : 0, sc.start, undefined, this.mind.s.show && this.mind.s.show.expectation === 'talk' ? 0.65 : 0.3);
      if (/^Workout done/.test(t)) this.self.observe('training', 1, sc.start); else if (/^Skipped his workout/.test(t)) this.self.observe('training', 0, sc.start);
      else if (/^Finished /.test(t)) this.self.observe('school', 1, sc.start); else if (/^Handing in .*rushed/.test(t)) this.self.observe('school', 0.6, sc.start); else if (/^Handing in .*(half done|barely started)/.test(t)) this.self.observe('school', 0, sc.start); else if (/^Suddenly remembered .*barely started/.test(t)) this.self.observe('school', 0.2, sc.start);
      else if (/^Talked to Noémie after the show/.test(t)) this.self.observe('noemie', 1, sc.start); else if (/^Went up to Noémie after the show/.test(t)) this.self.observe('noemie', 1, sc.start); else if (/^Saw Noémie after the show/.test(t)) this.self.observe('noemie', 0, sc.start);
      this.seen.push(this.core.percept({ at: sc.start, kind: task ? 'task' : /worr/i.test(h.text) ? 'worry' : 'event', topic: topicOf(h.text, people), text: h.text, provenance: /^Suddenly remembered/.test(h.text) ? 'recalled' : 'observed', confidence: 1, strength: 0.35 + (importance || (task ? 0.3 : 0.1)), valence: valenceOfFeel(h.feel || {}), feel: h.feel, people }));
      if (h.feel) this.deps.feelings.save(impulse(this.deps.feelings.state, h.feel, { why: h.text.toLowerCase(), now: sc.start, weight: 0.8 }));
      const imp = importance || (/^Suddenly remembered|^Finished/.test(h.text) ? 0.3 : 0);
      if (imp) this.remember(sc.start, 'daily', h.text, people, imp, h.feel || {}, ['life', 'mind']);
    }
  }

  /** (Phase 6) messages from the people in his life reach him when HE can see them: not in class, at work or asleep
   *  (what he knows depends on what he's doing). A reply that explains a silence settles his reading of it. */
  private inbox(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (['classes', 'shift', 'sleep'].includes(this.s.activity)) return;
    const got = this.npcs.arrived(sc.start); if (!got.length) return;
    this.npcs.take(got.map((m) => m.id));
    for (const m of got) {
      ev('social', m.text, { npc: m.from, delayMin: Math.round((sc.start.getTime() - Date.parse(m.deliverAt)) / 60000) });
      this.db.experience({ id: newTypedId('experience', sc.start), at: sc.start.toISOString(), mode: 'told', channel: 'message', text: m.text, place: 'place:' + this.s.place, ref: 'npc:' + m.id, provenance: 'reported', clarity: 1, data: { from: 'person:' + m.from, sentAt: m.deliverAt } }); // (4.1: what he was told, as he got it)
      let ref: string | undefined;
      if (m.explains) { const open = Object.entries(this.core.s.readings).filter(([, r]) => r.topic === 'noemie' && /on read/.test(r.about)).sort((a, b) => b[1].at.localeCompare(a[1].at))[0]; if (open) { ref = open[0]; this.npcs.s.inferences = [...this.npcs.s.inferences, { at: sc.start.toISOString(), ref: open[0], before: open[1].valence, after: null, truth: m.valence, delayMin: Math.round((sc.start.getTime() - Date.parse(m.deliverAt)) / 60000) }].slice(-50); } }
      this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: m.from === 'noemie' ? 'noemie' : 'friends', text: m.text, textFr: m.textFr, provenance: 'reported', confidence: 1, strength: 0.55, valence: m.valence, people: [m.from], ref }));
    }
  }
  /** (Phase 6) he texts Noémie (while texting people): she answers when she can */
  private textNoemie(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (this.s.lived['texted-noemie'] && sc.start.getTime() - Date.parse(this.s.lived['texted-noemie']) < 8 * 3600e3) return;
    if (dice(sc.key + ':noemie-text') >= 0.3) return;
    this.s.lived['texted-noemie'] = sc.start.toISOString();
    const r = this.npcs.felixTexts(sc.start); ev('social', 'Texted Noémie', { npc: 'noemie', quick: r.quick });
    if (!r.quick) this.seen.push(this.core.percept({ at: new Date(sc.start.getTime() + 40 * 60000), kind: 'social', topic: 'noemie', text: 'Noémie left his message on read', textFr: 'Noémie a laissé son message en vu', provenance: 'observed', confidence: 1, strength: 0.6, valence: -0.2, people: ['noemie'], ambiguous: true }));
  }

  /** (research) his body, as he feels it: running on empty, starving — noticed now and then, not every scene */
  private feelBody(sc: Scene): void {
    const n = this.s.needs; const felt = this.s.body || (this.s.body = {});
    const sig: Array<[string, boolean, string, string, number]> = [['empty', n.energy < 0.2, 'Running on empty', 'Complètement brûlé', 0.2 - n.energy], ['hungry', n.hunger < 0.2, 'Starving', 'Crève de faim', 0.2 - n.hunger]];
    for (const [k, on, text, textFr, by] of sig) {
      if (!on) { delete felt[k]; continue; }
      if (felt[k] && sc.start.getTime() - Date.parse(felt[k]) < 3 * 3600e3) continue;
      felt[k] = sc.start.toISOString();
      this.seen.push(this.core.percept({ at: sc.start, kind: 'body', topic: 'body', text, textFr, provenance: 'interoceptive', confidence: 0.9, strength: 0.4 + by * 2, valence: -0.6 }));
    }
  }

  private incident(sc: Scene, x: { text: string; feel: EmotionDelta; importance: number; needs?: Partial<Needs>; people?: string[]; ambiguous?: boolean; valence?: number; textFr?: string }, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    ev('incident', x.text, { importance: x.importance });
    const T = x.text.charAt(0).toUpperCase() + x.text.slice(1);
    this.seen.push(this.core.percept({ at: sc.start, kind: (x.people || []).length ? 'social' : 'event', topic: topicOf(x.text, x.people), text: T, textFr: x.textFr, provenance: 'observed', confidence: 1, strength: 0.3 + x.importance, valence: x.valence ?? valenceOfFeel(x.feel), feel: x.feel, people: x.people, ambiguous: x.ambiguous }));
    this.s.lived[x.text] = sc.start.toISOString();
    this.deps.feelings.save(impulse(this.deps.feelings.state, x.feel, { why: x.text, now: sc.start }));
    if (x.needs) for (const k of NEEDS) this.s.needs[k] = round(clamp(this.s.needs[k] + (x.needs[k] || 0)));
    if (x.importance >= 0.25) this.remember(sc.start, 'daily', x.text.charAt(0).toUpperCase() + x.text.slice(1), x.people || [], x.importance, x.feel, ['life']);
  }

  /** (4.3) a memory from his life is made from an experience: the experience first (what he lived, how, where), then the
   *  memory pointing to it. `exp`: an experience already recorded (something he noticed), or how this one came to him */
  private remember(at: Date, kind: 'daily' | 'dream', summary: string, people: string[], importance: number, feelings: EmotionDelta, tags: string[], detail?: string, exp?: string | Partial<Experience>): void {
    const xid = typeof exp === 'string' ? exp : this.db.experience({ id: newTypedId('experience', at), at: at.toISOString(), mode: kind === 'dream' ? 'dreamt' : 'took-part', channel: kind === 'dream' ? 'thought' : 'sight', text: summary, place: 'place:' + this.s.place, ref: null, provenance: kind === 'dream' ? 'dream' : 'observed', clarity: 1, ...(exp || {}) });
    const mid = newId('l');
    const v = Object.entries(feelings).reduce((s, [k, n]) => s + (['happiness', 'pride', 'relief', 'amusement', 'excitement', 'affection', 'confidence', 'gratitude', 'hope'].includes(k) ? 1 : ['sadness', 'anger', 'irritation', 'frustration', 'anxiety', 'fear', 'loneliness', 'embarrassment', 'disappointment', 'guilt'].includes(k) ? -1 : 0) * (n || 0), 0);
    this.deps.store.add({ id: mid, experience: xid, kind, summary, detail, lang: 'en', when: { start: at.toISOString(), precision: 'time' }, recordedAt: new Date().toISOString(), source: 'life', provenance: kind === 'dream' ? 'dream' : 'observed', people, places: [this.s.place], tags, importance, feelings, valence: Math.max(-1, Math.min(1, v * 4)), vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
    if (this.deps.store.get(mid)) this.db.linkExperience(xid, mid);
  }
  private prune(): void { const cut = Date.now() - 30 * 864e5; for (const [k, v] of Object.entries(this.s.lived)) if (Date.parse(v) < cut) delete this.s.lived[k]; }

  /* ---------- for his conversations ---------- */
  /** what he's doing right now, if his life has been running (else null: the old daily schedule is used) */
  now(now = new Date()): { doing: string; doingFr: string; place: string; needs: Needs; activity: string } | null {
    if (!this.s.lastSceneAt || now.getTime() - Date.parse(this.s.until) > 90 * 60000) return null;
    const a = activity(this.s.activity); if (!a) return null;
    return { doing: a.doing, doingFr: a.doingFr || a.doing, place: (place(this.s.place) || { name: this.s.place }).name, needs: this.s.needs, activity: a.id };
  }
  /** his day as the world logged it (today, or yesterday with offset -1): what he did, in order, with what happened */
  dayLog(now = new Date(), offset = 0): string[] {
    const L = local(now); const d = new Date(Date.parse(L.date + 'T12:00:00Z') + offset * 864e5).toISOString().slice(0, 10);
    const evs = this.db.events(new Date(Date.parse(d + 'T00:00:00Z') - 2 * 3600e3).toISOString(), offset === 0 ? now.toISOString() : new Date(Date.parse(d + 'T00:00:00Z') + 30 * 3600e3).toISOString(), 600).filter((e) => e.scene.slice(0, 10) === d);
    const out: string[] = []; let last = '';
    for (const e of evs) {
      const hm = clock(new Date(e.at)).replace(':00', '');
      if (e.kind === 'activity' && e.activity !== last && e.activity !== 'sleep') { out.push(hm + ' ' + e.text.charAt(0).toLowerCase() + e.text.slice(1)); last = e.activity; }
      else if (e.kind === 'incident' || e.kind === 'mind' || e.kind === 'impulse' || e.kind === 'dream' || e.kind === 'awake' || (e.kind === 'talk' && /^Made a plan|^From a conversation/.test(e.text))) out.push(hm + ' ' + (e.kind === 'dream' ? '(a dream) ' : '') + e.text);
      else if (e.kind === 'activity' && e.activity === 'sleep' && last !== 'sleep') { out.push(hm + ' went to bed'); last = 'sleep'; }
    }
    return out.slice(-14);
  }
  /** someone texted him: a little social need met, and (once an hour per conversation) a line on his timeline. A conversation
   *  with the PatOS account's authority stays out of his life (its sandbox: authority/) */
  onChat(now = new Date(), o: { name?: string; conversation?: string; privileged?: boolean } = {}): void {
    if (o.privileged) return;
    this.advance(now); this.s.needs.social = round(clamp(this.s.needs.social + 0.04));
    const k = o.conversation || o.name || 'someone'; const talks = this.s.talks || (this.s.talks = {});
    if (!talks[k] || now.getTime() - Date.parse(talks[k]) > 3600e3) {
      talks[k] = now.toISOString(); const ls = lastScene(now);
      this.db.event({ at: now.toISOString(), scene: ls.key, kind: 'talk', place: this.s.place, activity: this.s.activity, text: 'Texted with ' + (o.name || 'someone') + ' (while ' + ((activity(this.s.activity) || { doing: 'around' }).doing) + ')' });
      for (const [kk, v] of Object.entries(talks)) if (now.getTime() - Date.parse(v) > 2 * 864e5) delete talks[kk];
    }
    this.save();
  }
  /** (Phase 5) a moment between scenes: if something is unresolved (an unsettled reading, homework due soon, the show),
   *  his core takes it up; otherwise nothing happens at all. At most one every IDLE_EVERY_MIN minutes, never asleep. */
  idle(now = new Date()): CycleTrace | null {
    if (this.core.mode === 'off' || this.s.activity === 'sleep') return null;
    if (this.s.idleAt && now.getTime() - Date.parse(this.s.idleAt) < IDLE_EVERY_MIN * 60000) return null;
    this.s.idleAt = now.toISOString();
    const seen = this.s.revisited || (this.s.revisited = {});
    const seeds = unresolved(this.core.s, this.mind, now, seen);
    if (!seeds.length) return null; // (nothing to think about: idle)
    for (const k of Object.keys(seen)) if (now.getTime() - Date.parse(seen[k]) > 2 * 864e5) delete seen[k];
    const cs = seeds.map(({ key, ...c }) => { seen[key] = now.toISOString(); return this.core.percept({ ...c, at: now }); });
    const t = this.core.cycle(now, cs, { scene: 'idle', activity: this.s.activity }); if (t) this.lastCycle = t;
    this.save(); return t;
  }
  /** (research) a message someone sent him, after he answered: a percept for his core (what they said, as they said it) */
  heard(text: string, now = new Date(), who = ''): CycleTrace | null {
    if (this.core.mode === 'off' || !text.trim()) return null;
    const topic = topicOf(text); const cs: Content[] = [this.core.percept({ at: now, kind: 'message', topic, text: text.slice(0, 200), provenance: 'reported', confidence: 0.8, strength: 0.35 })];
    // (Phase 8) he was expecting something from them (they'd started typing): what came, against what he expected
    const ex = who && this.core.s.expecting ? this.core.s.expecting[who] : undefined;
    if (ex && now.getTime() - Date.parse(ex.at) < ANTICIPATION_MIN * 60000) {
      const match = ex.topic === topic; delete this.core.s.expecting![who];
      const pe = this.predictor.resolve('social:typing-topic', match ? 1 : 0, now, undefined, 0.5);
      this.core.s.anticipations = [...(this.core.s.anticipations || []), { at: now.toISOString(), who, expected: ex.topic, got: topic, outcome: match ? 'matched' as const : 'different' as const }].slice(-30);
      if (!match && pe && pe.surprise >= 1) cs.push(this.core.percept({ at: now, kind: 'expectation', topic, text: 'Not what he thought they were going to say', textFr: 'Pas ce qu\'il pensait qu\'on allait lui dire', provenance: 'observed', confidence: 1, strength: 0.3, valence: 0 }));
    }
    const t = this.core.cycle(now, cs, { scene: 'talk', activity: this.s.activity }); if (t) this.lastCycle = t;
    this.save(); return t;
  }
  /** (Phase 8) someone started typing to him (PatOS sends the event; never the text): before the message arrives, he
   *  expects something from them — from what they last talked about and how things are between them. The expectation is
   *  his (provenance "predicted"), goes through his workspace like anything else (attention, memory, feelings), stays a
   *  few minutes, and is compared with what actually comes. It's private: nothing of it is shown to them. */
  typing(who: string, o: { name?: string; last?: string; tension?: number; familiarity?: number } = {}, now = new Date()): CycleTrace | null {
    if (this.core.mode === 'off' || !who) return null;
    const ex = this.core.s.expecting || (this.core.s.expecting = {});
    for (const [k, e] of Object.entries(ex)) if (now.getTime() - Date.parse(e.at) > ANTICIPATION_MIN * 60000) { delete ex[k]; this.core.s.anticipations = [...(this.core.s.anticipations || []), { at: now.toISOString(), who: k, expected: e.topic, got: null, outcome: 'never came' as const }].slice(-30); }
    if (ex[who] && now.getTime() - Date.parse(ex[who].at) < 2 * 60000) return null; // (already expecting them)
    const topic = o.last ? topicOf(o.last) : 'friends'; const name = o.name || 'someone';
    const tension = o.tension ?? 0; const close = o.familiarity ?? 0.2;
    const valence = tension < -0.2 ? -0.25 : close > 0.4 ? 0.2 : 0.05;
    const text = tension < -0.2 ? name + ' is typing… oh boy, what do they want now 😭' : topic !== 'friends' && topic !== 'day' ? name + ' is typing — probably about ' + ({ noemie: 'Noémie', school: 'school', training: 'the gym', body: 'how he\'s doing', family: 'his family', work: 'work', phone: 'something on his phone', money: 'money', self: 'him', friends: 'stuff', day: 'stuff' } as Record<string, string>)[topic] + ' again' : name + ' is typing…';
    const textFr = tension < -0.2 ? name + ' écrit… oh boy, qu\'est-ce qu\'ils veulent encore 😭' : name + ' est en train d\'écrire…';
    ex[who] = { at: now.toISOString(), topic, valence, text };
    const c = this.core.percept({ at: now, kind: 'expectation', topic, text, textFr, provenance: 'predicted', confidence: 0.5, strength: 0.3, valence });
    const t = this.core.cycle(now, [c], { scene: 'typing', activity: this.s.activity }); if (t) this.lastCycle = t;
    this.save(); return t;
  }
  /** he texted someone first (outreach.ts): it's part of his day */
  texted(name: string, text: string, at = new Date()): void {
    this.db.event({ at: at.toISOString(), scene: lastScene(at).key, kind: 'talk', place: this.s.place, activity: this.s.activity, text: 'Texted ' + name + ' first: "' + text.slice(0, 160) + '"' });
  }
  /** something from a conversation became part of his life (his diary pass decided it was worth it): it goes on his timeline */
  fromTalk(m: { kind: string; summary: string; when: { start: string } }, now = new Date()): void {
    const ls = lastScene(now);
    this.db.event({ at: now.toISOString(), scene: ls.key, kind: 'talk', place: this.s.place, activity: this.s.activity, text: (m.kind === 'plan' ? 'Made a plan: ' : 'From a conversation: ') + m.summary, data: { kind: m.kind, when: m.when.start } });
  }

  /** his plans: what he said he'd do (his "plan" memories from conversations and his life), mapped to what the world can do */
  plans(now = new Date()): Array<{ text: string; date: string; minute: number | null; activity: string | null }> {
    const out: Array<{ text: string; date: string; minute: number | null; activity: string | null }> = [];
    const today = local(now).date; const horizon = new Date(now.getTime() + 7 * 864e5).toISOString().slice(0, 10);
    for (const m of this.deps.store.view(null)) {
      if (m.kind !== 'plan' || m.scope !== 'self' || m.source === 'seed') continue;
      const w = m.when.start; const date = w.length > 10 ? local(new Date(w)).date : w.slice(0, 10);
      if (date.length !== 10 || date < today || date > horizon) continue;
      let minute: number | null = null;
      const clockSaid = /\b(?:at\s+|à\s+|vers\s+|till\s+|until\s+)?(\d{1,2})(?::(\d{2})|h(\d{2})?)?\s*(am|pm|h)?\b/i.exec(m.summary.replace(/\b(?:19|20)\d{2}\b/g, ''));
      const said = clockSaid && (clockSaid[4] || clockSaid[2] || /\b(?:at|à|vers)\s+\d/i.test(clockSaid[0])) ? ((): number | null => { let hh = Number(clockSaid[1]); const mm = Number(clockSaid[2] || clockSaid[3] || 0); const ap = (clockSaid[4] || '').toLowerCase(); if (hh > 23 || mm > 59) return null; if (ap === 'pm' && hh < 12) hh += 12; else if (!ap && hh < 12 && (hh >= 1 && hh <= 7 || /\b(tonight|ce soir|à soir|evening|soirée|night)\b/i.test(m.summary))) hh += 12; return hh * 60 + mm; })() : null;
      if (said != null) minute = said; // ("see u at 4", "9pm"): the time he said
      else if (w.length > 10 && m.when.precision === 'time' && Math.abs(Date.parse(w) - Date.parse(m.recordedAt)) > 30 * 60000) { const L = local(new Date(w)); minute = L.h * 60 + L.min; }
      else if (/\b(tonight|ce soir|à soir|evening|soirée)\b/i.test(m.summary)) minute = 20 * 60;
      else if (/\b(after school|après l'école|après les cours|afternoon|après-midi)\b/i.test(m.summary)) minute = 16 * 60;
      else if (/\b(morning|matin)\b/i.test(m.summary)) minute = 9 * 60;
      out.push({ text: m.summary, date, minute, activity: planActivity(m.summary) });
    }
    return out.sort((a, b) => (a.date + (a.minute ?? 0)).localeCompare(b.date + (b.minute ?? 0))).slice(0, 8);
  }

  /** his situation right now, for his conversations: what he's doing, on his way somewhere, busy, worn out, what happened lately */
  situation(now = new Date()): { doing: string; doingFr: string; place: string; activity: string; beat: string | null; travelling: string | null; busy: 'class' | 'work' | 'asleep' | null; minutesIn: number; needs: Needs; earlier: Array<{ id: number; at: string; text: string }>; plansToday: string[] } | null {
    const n = this.now(now); if (!n) return null;
    const travelling = this.s.travelUntil && now.getTime() < Date.parse(this.s.travelUntil) ? (this.s.travelTo || 'somewhere') : null;
    const busy = n.activity === 'classes' ? 'class' : n.activity === 'shift' ? 'work' : n.activity === 'sleep' ? 'asleep' : null;
    const earlier = this.db.events(new Date(now.getTime() - 10 * 3600e3).toISOString(), now.toISOString(), 300).filter((e) => e.kind === 'incident' && Number((e.data || {}).importance || 0) >= 0.3).slice(-3).map((e) => ({ id: e.id || 0, at: e.at, text: e.text }));
    const today = local(now).date;
    const beat = this.db.events(new Date(now.getTime() - 15 * 60000).toISOString(), now.toISOString(), 50).filter((e) => e.kind === 'beat').pop();
    return { ...n, beat: beat ? beat.text : null, travelling, busy, minutesIn: Math.round((now.getTime() - Date.parse(this.s.since)) / 60000), earlier, plansToday: this.plans(now).filter((p) => p.date === today).map((p) => p.text) };
  }

  /* ---------- (research, Phase 8) for the Félix Research app: read-only — nothing here changes him ---------- */
  research(now = new Date(), extra: Record<string, unknown> = {}): Record<string, unknown> {
    const st = this.deps.feelings.state; const cyc = this.db.cycles<CycleTrace>(400, new Date(now.getTime() - 864e5).toISOString());
    const mems = this.deps.store.view(null).filter((m) => m.scope === 'self');
    const byProv: Record<string, number> = {}; for (const m of mems) { const k = m.provenance || (m.source === 'seed' ? 'seed' : m.source); byProv[k] = (byProv[k] || 0) + 1; }
    const a = activity(this.s.activity);
    return {
      now: now.toISOString(),
      overview: { mode: this.core.mode, processors: ['attention', 'interpretation', 'emotion', 'memory', 'motivation', 'planning', 'monitor', 'self'], cycles: this.core.s.cycles, lastCycleAt: this.core.s.lastCycleAt, cyclesToday: cyc.length, idleToday: cyc.filter((c) => c.scene === 'idle').length, typingToday: cyc.filter((c) => c.scene === 'typing').length, talkToday: cyc.filter((c) => c.scene === 'talk').length },
      mind: { attention: this.core.s.bias, workingMemory: this.mind.s.wm, pending: this.core.s.pending.map((c) => ({ kind: c.kind, topic: c.topic, text: c.text, strength: c.strength, provenance: c.provenance })), readings: this.core.s.readings, expecting: this.core.s.expecting || {}, self: this.self.s.beliefs, calibration: this.self.calibration(), control: this.mind.s.control, motivation: this.mind.s.motivation, feelings: salient(st, 6).map((x) => ({ e: x.e, v: round(x.v), above: round(x.above) })), mood: st.mood, worries: this.mind.s.worries, tasks: this.mind.pending(now) },
      cognition: { cycles: cyc.slice(0, 25), predictions: { models: this.predictor.s.models, open: this.predictor.s.open, recent: this.predictor.s.log.slice(-25).reverse() }, anticipations: (this.core.s.anticipations || []).slice(-10).reverse(), decisions: this.db.actions(10) },
      memory: { total: mems.length, byProvenance: byProv, recent: mems.slice(-25).reverse().map((m) => ({ id: m.id, kind: m.kind, summary: m.summary, provenance: m.provenance || m.source, confidence: m.confidence, vividness: m.vividness, when: m.when.start })), fuzzy: mems.filter((m) => m.vividness < 0.4).length, gists: mems.filter((m) => m.tags.includes('gist')).length, permanent: mems.filter((m) => m.permanent).map((m) => ({ id: m.id, summary: m.summary, reason: m.permanent!.reason, by: m.permanent!.by, provenance: m.provenance || m.source })), learned: mems.filter((m) => m.tags.includes('learned')).map((m) => m.summary) },
      worldState: ((ws) => { const seen = this.db.noticedWorld(); return { ...ws, history: ws.history.map((h) => ({ ...h, noticed: seen.has(h.seq) })) }; })(this.world.summary(15)), // (the creator view: world truth, each change marked noticed by him or not)
      experiences: this.db.experiences({ limit: 20 }),
      world: { place: (place(this.s.place) || { name: this.s.place }).name, doing: a ? a.doing : this.s.activity, needs: this.s.needs, sleepAvg: this.s.sleepAvg ?? null, people: Object.fromEntries((Object.keys(this.npcs.s.people) as NpcId[]).map((id) => [id, { ...this.npcs.s.people[id], now: whereIs(id, now).doing }])), inbox: this.npcs.s.inbox.length, inferences: this.npcs.s.inferences.slice(-10), social: this.db.recentEvents(80).filter((e) => e.kind === 'social').slice(0, 12) },
      performance: { avgCycleMs: cyc.length ? round(cyc.reduce((x, c) => x + c.durationMs, 0) / cyc.length) : null, maxCycleMs: cyc.length ? Math.max(...cyc.map((c) => c.durationMs)) : null, ...extra },
    };
  }

  /* ---------- for the LIFE app (js/apps/life.js) ---------- */
  summary(view: string, day?: string): Record<string, unknown> {
    const now = new Date(); const L = local(now); const e = this.deps.feelings.state.emotions;
    const sn = sceneNow(now), ls = lastScene(now), nx = nextScene(now);
    const named: Record<string, number> = { happiness: e.happiness, curiosity: e.curiosity, stress: e.anxiety, loneliness: e.loneliness, confidence: e.confidence, boredom: e.boredom };
    const a = activity(this.s.activity);
    const base = {
      now: now.toISOString(), tz: TZ, today: L.date,
      scene: { live: !!sn, current: sn ? sn.key : null, last: ls.key, next: nx.key, nextAt: nx.start.toISOString(), night: !!sn && sn.night },
      state: { place: this.s.place, placeName: (place(this.s.place) || { name: this.s.place }).name, activity: this.s.activity, doing: a ? a.doing : this.s.activity, since: this.s.since, until: this.s.until, needs: this.s.needs, money: this.s.money, laptop: this.laptopAt() },
      emotions: Object.fromEntries(Object.entries(named).map(([k, v]) => [k, round(v)])),
      allEmotions: Object.fromEntries(Object.entries(e).map(([k, v]) => [k, round(v as number)])) as Record<Emotion, number>,
      goals: this.s.goals, objects: this.db.objects(), plans: this.plans(now),
      mind: { control: this.mind.s.control, motivation: this.mind.s.motivation, onMind: this.mind.s.wm.map((t) => t.text), worries: this.mind.s.worries.map((w) => ({ text: w.text, intensity: w.intensity })), tasks: this.mind.pending(now).map((t) => ({ text: t.text, due: t.due, progress: t.progress, remembered: t.remembered })), training: this.mind.s.training }
    };
    if (view === 'timeline') {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day! : L.date;
      const start = new Date(Date.parse(d + 'T00:00:00Z') - 2 * 3600e3).toISOString(), end = new Date(Date.parse(d + 'T00:00:00Z') + 30 * 3600e3).toISOString();
      const evs = this.db.events(start, end, 600).filter((x) => x.scene.slice(0, 10) === d);
      return { ...base, day: d, events: evs, actions: this.db.actions(40).filter((x) => x.scene.slice(0, 10) === d) };
    }
    if (view === 'memories') {
      const mems = this.deps.store.view(null).filter((m) => m.scope === 'self').slice(-60).reverse().map((m) => ({ id: m.id, kind: m.kind, summary: m.summary, when: m.when.start, source: m.source, importance: m.importance }));
      return { ...base, memories: mems };
    }
    return { ...base, recent: this.db.recentEvents(12) as LifeEvent[], decisions: this.db.actions(6) };
  }
  close(): void { this.db.close(); this.world.close(); }
}
export type { EmotionalState };

/** what a plan he made means in his world ("rocket league with jay tonight" → rocket_league), or null when the world has no such activity */
const PLAN_MAP: Array<[RegExp, string]> = [
  [/\b(rocket league|rl|ranked|play(?:ing)? (?:games|online)|gaming|jouer)\b/i, 'rocket_league'], [/\b(jay'?s|chez jay|at jay|hang(?:ing)? out|chill(?:ing)? with)\b/i, 'hang_jay'],
  [/\b(poutine|chez gaby|casse-croûte)\b/i, 'poutine'], [/\b(tim'?s|tim hortons|iced capp|coffee|café)\b/i, 'coffee'], [/\b(project|projet|booking app)\b/i, 'project'],
  [/\b(study|studying|étudier|exam|finals|examen|réviser)\b/i, 'study'], [/\b(walk|marche|park|parc|river|fleuve)\b/i, 'park_walk'], [/\b(library|bibliothèque|biblio|read|lire)\b/i, 'read'],
  [/no[ée]mie'?s show|show de no[ée]mie|her show|son show/i, 'noemie_show'], [/\b(gym|work ?out|working out|training|lift(?:ing)?|m'entraîner|entraînement|s'entraîner)\b/i, 'workout'],
  [/\b(netflix|movie|film|série|show)\b/i, 'netflix'], [/\b(biscuit bot|code|coder|coding)\b/i, 'code'], [/\b(sleep early|go to bed|me coucher|dormir)\b/i, 'sleep'], [/\b(biscuit|the dog|le chien)\b/i, 'walk_biscuit']
];
export function planActivity(text: string): string | null { for (const [re, id] of PLAN_MAP) if (re.test(text)) return id; return null; }

/** −1…1: how a set of feelings reads (pleasant minus unpleasant) */
function valenceOfFeel(f: EmotionDelta): number {
  const good = ['happiness', 'pride', 'relief', 'amusement', 'excitement', 'affection', 'confidence', 'gratitude', 'hope'], bad = ['sadness', 'anger', 'irritation', 'frustration', 'anxiety', 'fear', 'loneliness', 'embarrassment', 'disappointment', 'guilt', 'confusion'];
  let v = 0; for (const [k, n] of Object.entries(f)) v += (good.includes(k) ? 1 : bad.includes(k) ? -1 : 0) * (n || 0);
  return Math.max(-1, Math.min(1, Math.round(v * 400) / 100));
}

/** a route's key (the same either way) */
const route = (a: string, b: string): string => [a, b].sort().join('-');
/** how good he expects an activity to be before he's learned it: its usual feel, plus the impact bias (people
 *  overestimate how good things will feel), plus how much he loves that kind of thing */
function enjoyPrior(a: Activity): number {
  const love = a.id === 'rocket_league' ? 0.85 : a.id === 'code' ? 0.75 : a.tags.includes('social') ? 0.6 : 0.5;
  return Math.max(-1, Math.min(1, Math.round((valenceOfFeel(a.feel) + 0.25 + love * 0.1) * 100) / 100));
}
