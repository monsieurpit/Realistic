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
import fs from 'node:fs';
import path from 'node:path';
import { ageOn, local, TZ, BIRTH } from '../memory/chronology.ts';
import type { MemoryStore } from '../memory/store.ts';
import { newId } from '../memory/store.ts';
import type { FeelingsStore } from '../emotion/state.ts';
import { impulse, relax, salient, wake, valenceOf } from '../emotion/engine.ts';
import { Strategies, situationsOf, type StrategiesState } from '../cognition/strategies.ts';
import { imagine, type CounterfactualsState } from '../cognition/counterfactual.ts';
import { IDENTITY, INTERESTS, PEOPLE, OPINIONS } from '../identity/profile.ts';
import type { EmotionDelta, Emotion, EmotionalState } from '../types.ts';
import type { Weather } from '../tools/everyday.ts';
import { LifeDb, type LifeEvent } from './db.ts';
import { dice } from '../cognition/core/dice.ts';
import { Mind, type MindState, type Happening } from './mind.ts';
import { Core, topicOf } from '../cognition/core/workspace.ts';
import { SelfModel, gapContent, type SelfState } from '../cognition/self.ts';
import { Welfare, type WelfareState } from '../welfare.ts';
import { Ego, ACTIVITY_DOMAIN, type EgoState, type EgoResult, type SelfEvent, type SelfDomain } from '../cognition/ego.ts';
import { OTHERS } from './skills.ts';
import { parseRequest, thoughtOf, readiness, display, externalRefs, MANDATORY_HOURS, type Intention, type IntentionsState } from '../cognition/intentions.ts';
import { answer as characterAnswer } from '../social/respond.ts';
import { wordReply, wordInvite } from '../social/replies.ts';
import { Minds, type MindsState, type Witnessed } from '../social/minds.ts';
import { Tom, type TomState } from '../social/tom.ts';
import { Deeds } from './deeds.ts';
import { Physiology, CAFFEINE, LOWER, type PhysioState } from './physiology.ts';
import { Interoception, type Channel, type InteroState } from './interoception.ts';
import { modulators, type Modulators } from './modulators.ts';
import { atCounter, atHome, during, late, onTheWay, talkOrFight, type Hassle } from './hassles.ts';
import { ASKS, Population, PEOPLE_DEFS, STAGES, type PopulationState } from '../social/population.ts';
import { Household, type HouseState } from './household.ts';
import { Phone, type PhoneState } from './phone.ts';
import { session as workSession } from './steps.ts';
import { Symptoms, type SymptomState } from './symptoms.ts';
import { birthdaysOn, remembers as remembersBirthday } from './birthdays.ts';
import { tips as urgeTips, urges as reachUrges } from './urges.ts';
import { Finances, type FinanceState } from './finances.ts';
import { thermal, type Thermal } from './thermal.ts';
import { Career, type CareerState } from './career.ts';
import { Romance, type RomanceState } from './romance.ts';
import { Travel, CHANCES, type TravelState, type Trip } from './travel.ts';
import { Driving, COURSE, PERMIT, LESSONS, type DrivingState } from './driving.ts';
import { Allostasis, type AlloState } from './allostasis.ts';
import { Affect, type AffectState } from './affect.ts';
import { Plasticity, type PlastState } from './plasticity.ts';
import { Networks, type NetState } from './networks.ts';
import { Regulation, type RegState } from './regulation.ts';
import { Lives, type LivesState } from '../social/lives.ts';
import { Continuity, type ContinuityState } from './continuity.ts';
import { Agenda, type AgendaState } from '../world/agenda.ts';
import { Pursuits, HOBBIES, type PursuitsState } from './pursuits.ts';
import { Opinions, LIVE as LIVE_OPINIONS, type OpinionsState } from '../cognition/opinions.ts';
import { LIVE_PEOPLE } from '../identity/prompt.ts';
import { Reflection, type ReflectionState } from '../cognition/reflection.ts';
import { Reputation, GROUPS, type RepState, type Group } from '../social/reputation.ts';
import { Family, TRADITIONS, type FamilyState } from './family.ts';
import { Biscuit, type BiscuitState } from './biscuit.ts';
import { School, type SchoolState } from './school.ts';
import { Media, type MediaState } from './media.ts';
import { Opportunities, type OppState } from './opportunities.ts';
import { Couple, DATE_OPTIONS, dateOptions, type CoupleState, type Opt } from '../social/couple.ts';
import { Semantic, type SemanticState } from '../cognition/semantic.ts';
import { Procedures, type ProcState } from '../cognition/procedures.ts';
import { AttentionSchema, type AttnState } from '../cognition/attention-schema.ts';
import { PerceptExpect, type ExpectState } from '../perception/expect.ts';
import { gist as sceneGist, bind as bindScene, reliability as percReliability, perceive as percPerceive } from '../perception/scene.ts';
import { ForwardModel, type FwdState } from '../cognition/forward.ts';
import { Maturation, type MatState } from './maturation.ts';
import { shortDays } from './season.ts';
import { Periods, type PeriodsState } from './periods.ts';
import { IdentityStory, type StoryState } from './identity-story.ts';
import { Health, type HealthState } from './health.ts';
import { Portfolio, type PortfolioState } from './portfolio.ts';
import { Civic, type CivicState } from '../world/civic.ts';
import { MoneyLife, type MoneyLifeState } from './money.ts';
import { classify as classifyNudge } from '../cognition/nudges.ts';
import { stepAt as specialStepAt, guestHere as specialGuest, type SpecialPlan } from './special.ts';
import { Love, type LoveState, type Moment } from '../social/love.ts';
import { romanticSeeds, type RomSeed } from '../social/romantic-mind.ts';
import { herTurn, hisTurn, herAfter } from '../social/date-minds.ts';
import { Colleagues, drift as closenessDrift, type ColleaguesState } from '../social/colleagues.ts';
import { Planner, type PlannerState } from './planner.ts';
import { Values, context as valueContext, type ValuesState } from '../cognition/values.ts';
import { senses, integrate } from '../perception/senses.ts';
import { sample as sampleStream, DEMAND as STREAM_DEMAND, type Seed as StreamSeed } from './stream.ts';
import { unknownWords } from '../language/spell.ts';
import { mainLanguage } from '../language/detect.ts';
import { quebecize } from '../language/quebec/index.ts';
import { tellsOf, tidy, oneDraft } from '../style/tells.ts';
import { Predictor, type PredictState } from '../cognition/predict.ts';
import { unresolved, consolidate, IDLE_EVERY_MIN } from '../cognition/autonomy.ts';
import { NAMES, Npcs, charactersFromNpcs, type NpcsState, type NpcId, type NpcMessage } from './npcs.ts';
import { Characters, CHARACTERS, CHARACTER_IDS, type CharacterId, type CharacterState } from '../social/characters.ts';
import type { HistoryRow } from '../world/store.ts';
import { Commitments, GRACE_MIN, LATE_MIN, isMeetup, type Commitment, type CommitmentsState } from '../social/commitments.ts';
import { Readings, truthOf, type ReadingsState } from '../social/readings.ts';
import { Dreamer, type DreamingState } from '../dreams/index.ts';
import { Questions, type QuestionsState } from '../cognition/questions.ts';
import { chapter, type NarrativeState } from '../cognition/narrative.ts';
import { isoWeek } from '../world/economy.ts';
import { strengths as dreamStrengths, type Trace } from '../dreams/recall.ts';
import { DREAM_PARAMS } from '../dreams/compose.ts';
const emotionStrength = (tr: Trace, at: number): number => { const e = tr.elements.find((x) => x.kind === 'emotion'); return e ? dreamStrengths(tr, at).el[e.id] || 0 : 0; };
import { transition } from '../storage/transitions.ts';
import { World } from '../world/index.ts';
import { lifeView } from './views.ts';
import { Body, ILLNESSES, type BodyState } from './body.ts';
import { Skills, type SkillsState } from './skills.ts';
import { Computer, type ComputerState } from '../computer/index.ts';
import { applyEvent, calendarProposals, endEvents, rulesProposals, type Proposal } from '../world/events.ts';
import { mayRun, propose, type PersonaState } from '../world/persona.ts';
import { attentionFor, could, notices, type Observer, type Stimulus } from '../perception/perceive.ts';
import { arriving, changeStimulus, initialKnown, passing, visibleState, type Known } from '../perception/observe.ts';
import { newTypedId } from '../storage/ids.ts';
import type { Experience } from './db.ts';
/** how long he keeps expecting a message once someone started typing (minutes) */
export const ANTICIPATION_MIN = 3;
import type { Content, CoreMode, CoreState, CycleTrace } from '../cognition/core/types.ts';
import { lastScene, nextScene, scenesBetween, sceneNow, type Scene } from './schedule.ts';
import { nextPoint, sceneAt, lengthOf, type Point, type PointCause } from './clock.ts';
import { ACTIVITIES, BREAKS, DRIFT, NEEDS, PERIODS, PLACES, START_GOALS, START_OBJECTS, SNOW_DAYS, activity, offSchool, place, travelMinutes, type Activity, type Goal, type Needs } from './world.ts';

type LifeCF = CounterfactualsState & { queue?: Array<{ id: string; about: string; at: string; felt?: number }> };
export interface LifeState {
  /** (beta 12) the activity behind the last reward-prediction signal */ rpeFrom?: string;
  /** (beta 15) a life never run yet (its first moment sets where he starts) */ fresh?: boolean;
  /** (beta 15) thoughts left unfinished */ openThoughts?: Array<{ seed: StreamSeed; at: string; salience: number; interrupted?: boolean; returned?: number; lost?: boolean }>;
  /** (beta 15) the option he almost chose */ runnerUp?: { chose: string; over: string; overDoing: string; gap: number; at: string };
  place: string; activity: string; since: string; until: string;
  needs: Needs; money: number; goals: Goal[];
  lastScene: string | null; lastSceneAt: string | null; updatedAt: string;
  /** incidents already lived (text → day), so the same thing doesn't happen every week */
  lived: Record<string, string>;
  /** (beta 11, §23) the trip he's on: which, how far through its list, where he left from */
  trip?: { id: string; n: number; from: string } | null;
  /** (research) when he last felt each body signal (perception: once in a while, not every scene) */
  body?: Record<string, string>;
  /** (E2) when the activity he's doing should end; the next decision point and why; things that reached him; the night done */
  /** (roadmap §19) the session going on: games and repair jobs so far (reported once when it ends) */ tally?: { activity: string; since: string; games: number; won: number; jobs: number; fixed: number; hardest: string | null; lost: string | null } | null;
  /** (roadmap §44) grades for work he handed in, back a few days later */ grades?: Array<{ task: string; title: string; at: string; score: number; delivered?: boolean }>;
  expectedEnd?: string | null; next?: { at: string; cause: PointCause; detail?: string } | null; pending?: Array<{ at: string; cause: PointCause; detail?: string }>; nightDone?: string | null;
  /** (beta 9) his usual night's sleep, hours (a running average: a short night is short for HIM) */
  sleepAvg?: number;
  /** (Phase 5) the last idle moment, and when each unresolved thing was last revisited */
  idleAt?: string; revisited?: Record<string, string>;
  /** his last activities, newest last (variety: the same kind of thing over and over gets old) */
  recent?: string[];
  /** (§6) the deed going on now (life/deeds.ts) */ deed?: string | null; /** (beta 28) what he keeps thinking about doing (activity → pull, decaying) */ pull?: Record<string, { v: number; at: string }>; /** (beta 28) what they're doing on an evening in */ withHer?: string | null; /** (beta 30) the date's model turns: last call, last success, failures in a row */ dateCalls?: { at: string | null; ok: string | null; fails: number }; /** (beta 35) the talk in bed before they fall asleep */ bedTalk?: { at: string; done: boolean } | null; /** (beta 35) when they last cuddled */ lastCuddle?: string | null; /** (beta 36) the last scene he was with his partner */ withPartnerAt?: string | null; /** (beta 18) dreams he told himself in his own words */ dreamTold?: Record<string, string>; /** (beta 22) the stream's window spacing in minutes (15, or 5 on a date) */ streamQ?: number; /** (beta 22) a special plan from the Creator (life/special.ts), and what of it has happened */ special?: SpecialPlan & { done: string[] }; /** (beta 21) actions given by the Creator: things he's been meaning to do */ nudges?: Array<{ id: string; activity: string; goal: string; status: string; at: string; doneAt?: string }>; /** (beta 18, HOT-2) observed percepts: degraded (truth), unsure (his sense), both */ perc?: { n: number; degraded: number; unsure: number; both: number };
  /** (hassles) his charger stayed home; the last day the home hassles were lived; the last phone bill */ noCharger?: boolean; homeDay?: string; billMonth?: string; /** (beta 11) the last time a thermal response made his timeline */ thermalNote?: string; /** (beta 11) the last quarter hour his stream of thought covered */ streamSlot?: number; /** (beta 10) activities he found out about */ discovered?: string[]; /** (beta 10) a friend's birthday he forgot (he realizes the next day) */ forgotBday?: { id: string; name: string; date: string } | null; /** (beta 10) the month of his OPUS pass; where a trip started, for the map; the places he's been */ passMonth?: string; travelFrom?: string; travelStart?: string; visited?: string[]; asked?: Record<string, string>; /** (beta 9) the evening he checked the forecast, and the date a storm makes him leave earlier */ forecastDay?: string; stormDay?: string; /** Jay said no: not again until then */ jayNoUntil?: string;
  /** (§4) the friend he's with now (see_friend, board_games); a friend said no: not again until then */ withFriend?: string | null; friendNoUntil?: string; /** (beta 7) his last haircut; this illness's pharmacy run and clinic visit */ lastHaircut?: string; medsFor?: string; clinicFor?: string; medsUntil?: string;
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
interface Deps { /** (Félix plan 6.6) taking turns on the model with Félix (inference/turns.ts) */ turns?: { asWorld<T>(model: Model, fn: (signal?: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T | null> }; /** (Félix plan 6.9) who moves the world: the World Persona (with the model; rules when it can't), rules only, or nothing */ worldMind?: 'persona' | 'rules' | 'off'; feelings: FeelingsStore; store: MemoryStore; chat: () => Model; weather: () => Weather | null; coreMode?: CoreMode; /** (beta 21, Part IX preparation: comparison systems, roadmap §90) 'random': picks uniformly among his valid options; 'scripted': a fixed weekly timetable; unset: Félix as he is. Only the final choice changes: the world, his body and his records run the same */ baseline?: 'random' | 'scripted'; /** (beta 21, Part IX) mechanisms switched off, one at a time, to measure what each contributes: 'attn' (attention schema), 'expect' (percept expectations), 'fwd' (forward model), 'scene' (scene gist), 'senses' (hearing and smell) */ ablate?: string[]; /** (experiments) false: gaps in his self-model never reach his workspace */ selfAware?: boolean; /** (experiments) false: he never updates his predictions */ learn?: boolean; /** (experiments, track G) false: no ego and self-concept system */ ego?: boolean; /** (E2) when he decides: at the moments that matter (events, the default) or on the old 45-minute scene clock */ clock?: 'scenes' | 'events'; /** (experiments) processors of his core switched off */ disabled?: string[]; /** (experiments, Phase 2: a sleep-restriction protocol) while true, bed and naps aren't available: he's kept up */ keptAwake?: (at: Date) => boolean }

const clamp = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);
const round = (n: number): number => Math.round(n * 100) / 100;
/** (track G) which skill is which self-concept domain; Kevin's level at school (identity/profile.ts: "good at everything school-related") */
const SKILL_DOMAIN: Record<string, SelfDomain> = { programming: 'programming', pc_repair: 'work', rocket_league: 'gaming', fitness: 'fitness', studying: 'school' };
const KEVIN_SCHOOL = 0.85;
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const clock = (d: Date): string => { const L = local(d); const h = L.h % 12 || 12; return h + ':' + String(L.min).padStart(2, '0') + (L.h < 12 ? ' am' : ' pm'); };

/** (beta 23) a thought without its words still reads as his own: first person, not a note about him */
function firstPerson(t: string): string { return t.replace(/\bare he and ([A-ZÀ-Ý][\wé]+)\b/g, 'are $1 and I').replace(/\bhe and ([A-ZÀ-Ý][\wé]+)\b/g, '$1 and I').replace(/\bhe doesn't\b/g, 'I don\'t').replace(/\bhe's\b/g, 'I\'m').replace(/\bhe is\b/g, 'I am').replace(/\bhis\b/g, 'my').replace(/\bhim\b/g, 'me').replace(/\bhe\b/g, 'I').replace(/\bhimself\b/g, 'myself'); }
/** (beta 21, Part IX) the scripted comparison: the same week every week, written in advance (a timetable a script would follow) */
function scriptedAt(at: Date): string { const L = local(at); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const h = L.h;
  if (h < 7 || h >= 23) return 'sleep'; if (h === 7) return 'breakfast'; if (h === 12) return wd >= 1 && wd <= 5 ? 'lunch_break' : 'eat_home'; if (h === 18) return 'family_supper';
  if (h >= 19 && h < 21) return ['youtube', 'study', 'rocket_league', 'study', 'rocket_league', 'netflix', 'board_games'][wd]; if (h >= 21) return 'scroll'; return wd === 0 || wd === 6 ? ['chill', 'code', 'walk_biscuit', 'youtube'][h % 4] : 'study'; }
/** (beta 21) the group each hobby puts him in (people he'll see there every week) */
const HOBBY_GROUP: Record<string, string> = { futsal: 'the futsal league', bouldering: 'the climbing gym', pickup: 'the pickup soccer games', chess: 'the chess regulars at the café', running: 'the Saturday running club' };
/** (beta 18) the next person he has a plan with in the coming day, for rehearsing what he'll say */
function withPeopleSoon(life: Life, at: Date): { id: string; name: string; when: string | null; what?: string } | null {
  const c = life.commitments.open().filter((x) => x.to && x.to.startsWith('person:') && Date.parse(x.date + 'T23:00:00Z') - at.getTime() < 36 * 3600e3 && Date.parse(x.date + 'T23:00:00Z') > at.getTime()).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (c) { const id = c.to!.slice(7); return { id, name: (CHARACTER_IDS as string[]).includes(id) ? display(id as CharacterId) : (PEOPLE_DEFS.find((p) => p.id === id)?.name.split(' ')[0] || id), when: c.date === local(at).date ? 'later' : 'tomorrow', what: c.text.replace(/\s*\(.*$/, '').slice(0, 60) }; }
  const p = life.romance.partner(); return p ? { id: p.id, name: p.name, when: null, what: 'what they\'ll do next' } : null;
}
/** (beta 36) a gain that shrinks as it gets high (a hundredth good moment adds less than the first); losses count fully */
const up = (x: number, d: number): number => Math.round(Math.max(0, Math.min(1, d > 0 ? x + d * (1 - x) * 1.4 : x + d)) * 1000) / 1000;
/** (beta 35) what fits each part of an evening together: the same guidance for both of them (their words are their own) */
const SITUATION = {
  walking: 'walking outside together in the cold: what they see around them (the river, the lights, the ice, people passing), their day, holding hands; keep moving, warm hands in pockets',
  metro: 'on the metro or walking to it: a bit loud and public, so quieter, shorter things; sitting or standing close, her head on his shoulder maybe; the stations going by',
  eating: 'eating at a small restaurant, sitting across from each other: the food (what they ordered, how it tastes, sharing a bite, too hot, too spicy), warming up after the cold, small talk turning into real talk; public, so affection is small (knees touching, a hand across the table, stealing a bite); they thank the server, nobody else joins them',
  skating: 'skating at the outdoor rink: wobbling, holding on to each other, laughing, cold cheeks, a hot chocolate after',
  screen: 'watching a movie together: few words, whispered; reactions to the movie; leaning on each other',
  shop: 'browsing a shop together: picking things up, showing each other, teasing about style',
  cuddling: 'cuddling on his bed (or the couch), wrapped up together, her head on his chest or him holding her from behind, a blanket, music low: slow, soft talk, long comfortable silences, little kisses, laughing quietly, playing with each other\'s hands or hair',
  room: 'in his room at his place: relaxed, music on maybe, sitting on his bed or the floor, Biscuit around; talking more openly; cozy affection (leaning on each other, holding hands, a kiss)',
  late: 'late in his room, she\'s staying over and they\'re getting ready to sleep: tired and happy, brushing teeth, him lending her a t-shirt or a hoodie to sleep in, making room in his bed; easy, sweet, a little shy about sharing the bed for the first time, and completely comfortable with each other; either of them can say they\'re tired',
  bed: 'lying in his bed together in the dark, about to fall asleep, cuddled up (her head on his chest or spooning), whispering: a few soft last words (how happy they are about tonight, something true, a small laugh), a goodnight, maybe a kiss goodnight, then sleepy silence; tender and comfortable',
  morning: 'waking up and having breakfast together: sleepy, messy hair, a bit shy and happy about the night, coffee or toast, teasing about who snored or stole the blanket, their day ahead (class), how they slept'
} as const;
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
  /** (Félix plan 5.4) his promises, plans, tasks and obligations, in one place (social/commitments.ts) */
  readonly commitments: Commitments;
  /** the dreaming system: his nights' dreams (research records) and what he recalls of them (dreams/) */
  readonly dreamer: Dreamer;
  /** (Félix plan 10.2) his questions: what he wants to know, investigated and resolved (cognition/questions.ts) */
  readonly questions: Questions;
  /** (Félix plan 8.1–8.4) his body: exertion, soreness, strain, comfort, illness, the patterns he notices */
  readonly body: Body;
  /** (Phase 2, §14) his sleep pressure and body clock: the two-process model (life/physiology.ts) */
  readonly physio: Physiology;
  /** (Phase 2, §60) what he feels of his body, which is what he acts on (life/interoception.ts) */
  readonly intero: Interoception;
  /** (E0.2) the welfare policy: limits on how strong and how long negative states get (welfare.ts) */
  readonly welfare: Welfare;
  /** (track G) his ego and self-concept: domain self-views, self-esteem, threat and defence, identity (cognition/ego.ts) */
  readonly ego: Ego;
  /** (intentions) what he means to do, including intentions introduced from outside (cognition/intentions.ts); their
   *  origin is only in the private provenance table (life.db › intention_provenance) */
  readonly intents: { s: IntentionsState };
  /** (§78.1) the other characters' bounded minds: beliefs about him, intentions of their own (social/minds.ts) */
  readonly minds: Minds;
  /** (§46.1) his model of what each of them knows, from his own evidence only (social/tom.ts) */
  readonly tom: Tom;
  /** (§6) what he actually does, step by step: wanted, decided, attempted, then completed / failed / interrupted / abandoned (life/deeds.ts) */
  readonly deeds: Deeds;
  /** (§4) the people around him: who works where he goes, his classmates, the neighbours; met as he lives (social/population.ts) */
  readonly pop: Population;
  /** (beta 9) the home and his things: the stairs, the fridge, clothes, his room, what he carries (life/household.ts) */
  readonly house: Household;
  /** (beta 10) his phone: battery, notifications, what changes when it's dead (life/phone.ts) */
  readonly phone: Phone;
  /** (beta 10) the first signs of being sick, and how he reads them (life/symptoms.ts) */
  readonly symptoms: Symptoms;
  /** (beta 11, §20) his accounts, pay cycle, bills, card, savings goal, online orders (life/finances.ts) */
  readonly fin: Finances;
  /** (beta 11, §21) the internship search, work, graduating, his own place one day (life/career.ts) */
  readonly career: Career;
  /** (beta 11, §22) who he likes, who likes him, and what they decide (life/romance.ts) */
  readonly romance: Romance;
  /** (beta 11, §23) trips that come up, what he decides, being away (life/travel.ts) */
  readonly travel: Travel;
  /** (beta 12, §21) a licence, maybe a car */
  readonly driving: Driving;
  /** (beta 12, Part V §59) stress hormone, heart and breath, water, sickness */
  readonly allo: Allostasis;
  /** (§60–61) core affect and what places and people come to feel like */
  readonly affect: Affect;
  /** (§63) associations that change with experience and sleep; habits */
  readonly plast: Plasticity;
  /** (§62) task-positive vs default-mode networks, from population dynamics */
  readonly net: Networks;
  /** (§61) what he does with a feeling */
  readonly reg: Regulation;
  /** (beta 12, §78–78.1) the main characters' own lives over months */
  readonly lives: Lives;
  /** (beta 12, §75) continuity measured */
  readonly cont: Continuity;
  /** (beta 12, §77) the world's own objectives */
  readonly agenda: Agenda;
  /** (beta 15, §27/§30/§32/§33) interests, curiosity, hobbies, his own projects */
  readonly pursuits: Pursuits;
  /** (beta 15, §28) what he thinks, with provenance */
  readonly opinions: Opinions;
  /** (beta 15, §35/§50) looking back, hesitating, regretting */
  readonly reflection: Reflection;
  /** (beta 15, §34/§38/§46.1) how others see him, how he thinks they do, and lies */
  readonly rep: Reputation;
  /** (beta 15, §42) traditions, tension, fights and making up */
  readonly family: Family;
  /** (beta 15, §42.1) the family's beagle */
  readonly biscuit: Biscuit;
  /** (beta 15, §44) courses, teachers, feedback, office hours */
  readonly school: School;
  /** (beta 15, §40/§41) shows, channels, sharing, the group chat, calls, voice notes, photos */
  readonly media: Media;
  /** (beta 15, §47) offers that come out of who he is and who he knows */
  readonly opps: Opportunities;
  /** (beta 15) decisions he and his partner make together */
  couple: Couple;
  /** (beta 16, §66/§66.2) what he knows, distilled from what happened */
  readonly semantic: Semantic;
  /** (beta 16, §73.1/§70) how-to knowledge: automaticity, transfer, being careful after mistakes */
  readonly procs: Procedures;
  /** (beta 17) his model of his own attention (cognition/attention-schema.ts) */
  readonly attn: AttentionSchema;
  /** (beta 18) what he expects to perceive where he is (perception/expect.ts) */
  readonly expectP: PerceptExpect;
  /** (beta 18) what his activities do to his body, learned (cognition/forward.ts) */
  readonly fwd: ForwardModel;
  /** (beta 18) personality that matures, his and theirs (life/maturation.ts) */
  readonly mat: Maturation;
  /** (beta 19) the chapters of his life (life/periods.ts) */
  readonly periods: Periods;
  /** (beta 21) who he is, as a story (life/identity-story.ts) */
  readonly story: IdentityStory;
  /** (beta 21) his health over the years (life/health.ts) */
  readonly health: Health;
  /** (beta 21) what he's made and put out there (life/portfolio.ts) */
  readonly portfolio: Portfolio;
  /** (beta 21) elections, strikes, the news (world/civic.ts) */
  readonly civic: Civic;
  /** (beta 21) TFSA, credit score, a car, the Barcelona fund (life/money.ts) */
  readonly moneyLife: MoneyLife;
  /** (beta 25) how the relationship is made, moment by moment (social/love.ts) */
  readonly love: Love;
  /** (beta 19) the people at his internship and jobs (social/colleagues.ts) */
  readonly colleagues: Colleagues;
  private fwdStart: { act: string; at: number; needs: Record<string, number> } | null = null;
  private lastScene: string | null = null;
  private toTell: { dream: string; level: string; items: string[]; feel: string; nightmare: boolean; at: string } | null = null;
  /** (beta 18) a dream he remembers, told in his own words by the model: only what he recalled, the gaps stay gaps. A
   *  telling that brings in a name or a place that isn't in what he recalled is refused (the recollection stays) */
  private async tellDream(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    const x = this.toTell; if (!x || !useModel) return; this.toTell = null; if (sc.start.getTime() - Date.parse(x.at) > 3 * 3600e3) return;
    const pieces = x.items.map((t) => t.replace(/\bhe's\b/g, 'I was').replace(/\bhis\b/g, 'my').replace(/\bhe\b/g, 'I').replace(/\bhim\b/g, 'me'));
    try {
      const r = await complete(this.deps.chat(), [{ role: 'system', content: 'You are ' + IDENTITY.name.full + ', ' + ageOn(local(sc.start).date) + ', from Verdun. You just woke up and you\'re going over a dream in your head, the way people do: casual, first person, a few short sentences, in English. Use ONLY the pieces given; do not add any person, place, object or event that isn\'t in them. ' + (x.level === 'full' ? 'You remember it fairly well.' : x.level === 'partial' ? 'You remember some of it; say the rest is gone.' : 'You only have fragments; say you can\'t put it together.') + ' Answer in JSON: {"telling": "..."}' }, { role: 'user', content: 'What you remember: ' + pieces.join('; ') + (x.feel ? '. How it felt: ' + x.feel : '') + (x.nightmare ? '. It was a nightmare and it woke you up.' : '') }], { temperature: 0.8, maxTokens: 120, json: true, slot: SLOT.other, timeoutMs: 40000, signal: this.yieldSignal });
      const t = tidy(oneDraft(String(((parseJson(r.text) as { telling?: unknown } | null) || {}).telling || '').trim())).slice(0, 420); if (!t) return;
      const allowed = (pieces.join(' ') + ' I Biscuit Félix').toLowerCase(); const names = (t.match(/(?<![.!?]\s|^)\b[A-ZÀ-Ý][a-zà-ÿ'-]{2,}/g) || []).filter((w) => !/^I'/.test(w) && !['Okay', 'Like', 'Weird', 'Then', 'And', 'But', 'Somehow'].includes(w) && !allowed.includes(w.toLowerCase()));
      if (names.length || textProblems(t, 'talk', '').length) { log('dream telling refused (' + (names.join(', ') || 'text problems') + ')'); return; }
      this.s.dreamTold = { ...(this.s.dreamTold || {}), [x.dream]: t }; const keys = Object.keys(this.s.dreamTold); if (keys.length > 30) delete this.s.dreamTold[keys[0]];
      ev('dream-told', 'Going over the dream in his head: "' + t + '"', { dream: x.dream, level: x.level });
    } catch { /* the model's busy: the recollection stays as it is */ }
  }
  /** (beta 16, §72.1/§66.1) plans with steps, considering vs committed, double bookings */
  readonly planner: Planner;
  /** (beta 16, §72/§73) what things have been worth to his needs, by context (TD, homeostatic reward) */
  readonly values: Values;
  private actCounts: Record<string, number> = {};
  /** (§62) a reward-prediction signal (dopamine-like): how much better or worse things went than he expected, decaying (half-life 2 h) */
  rpe = 0;
  private dayEps: Array<{ place: string; people: string[]; tags: string[]; importance: number }> = [];
  private distractPull = 0;
  private contChecked = false;
  /** (8.3) his skills, growing with practice */
  readonly skills: Skills;
  /** (Félix plan, batch 9) his computer: files, projects, notes, a small web (computer/) */
  readonly computer: Computer;
  /** (Félix plan 10.5) what he's learned works for him (cognition/strategies.ts) */
  readonly strategies: Strategies;
  /** (Félix plan 10.3) his "what if"s, and the ones still to think through */
  counterfactuals: CounterfactualsState & { queue?: Array<{ id: string; about: string; at: string; felt?: number }> };
  /** (Félix plan 10.1) his life story, week by week (cognition/narrative.ts) */
  narrative: NarrativeState;
  /** (Félix plan 6.6) the World Persona's budget and record */
  worldPersona: PersonaState;
  /** dreams whose original telling the model still has to write (done when a scene has the model) */
  private toNarrate: string[] = [];
  /** (5.6) his readings of what people feel, checked when he learns the truth (social/readings.ts) */
  readonly readings: Readings;
  /** (Félix plan, Phase 3) the world: places, hours, routes, environment, prices (world/), separate from his life */
  readonly world: World;
  /** what reached him during the scene being lived (processed together at its end) */
  private seen: Content[] = [];
  /** the last cycle (tests and the research view read it) */
  lastCycle: CycleTrace | null = null;
  /** hours of his last night's sleep (the self-model reads it) */
  lastSleep: number | null = null;
  constructor(dir: string, deps: Deps) {
    this.db = new LifeDb(dir); this.deps = deps; this.deeds = new Deeds(this.db.handle());
    const now = new Date();
    this.s = this.db.get<LifeState | null>('state', null) || {
      place: 'home', activity: local(now).h < 7 ? 'sleep' : 'youtube', since: now.toISOString(), until: nextScene(now).start.toISOString(),
      needs: { energy: 0.7, hunger: 0.6, social: 0.5, fun: 0.5 }, money: 340, goals: START_GOALS.map((g) => ({ ...g })),
      lastScene: null, lastSceneAt: null, updatedAt: now.toISOString(), lived: {}, fresh: true
    };
    if (!this.db.objects().length) for (const o of START_OBJECTS) this.db.putObject(o);
    SNOW_DAYS.clear(); for (const k of Object.keys(this.s.lived)) if (k.startsWith('snowday:')) SNOW_DAYS.add(k.slice(8));
    { const n = this.deeds.recover(new Date(this.s.updatedAt), this.s.deed || null); if (n) log('life: ' + n + ' deed' + (n > 1 ? 's' : '') + ' left under way at the last stop marked uncertain'); } /* (beta 17, §82.1) */
    if (!this.s.goals.some((g) => g.id === 'gifts')) this.s.goals.push({ id: 'gifts', text: 'Christmas gifts for his mom, his dad and Chloé', due: '2026-12-24', progress: 0, by: ['gift_shopping'] }); // (4.6.0 beta 7: December)
    if (!this.s.lastHaircut) this.s.lastHaircut = new Date(Date.parse(this.s.updatedAt) - (8 + Math.floor(dice('haircut-seed') * 20)) * 864e5).toISOString();
    // (the world existed before the scenes LIFE may still catch up on: authored from an hour before the last one)
    const since = new Date(Math.min(now.getTime(), (this.s.lastSceneAt ? Date.parse(this.s.lastSceneAt) : now.getTime()) - 3600e3));
    this.commitments = new Commitments(this.db.get<CommitmentsState | null>('commitments', null)); this.readings = new Readings(this.db.get<ReadingsState | null>('readings', null)); this.worldPersona = this.db.get<PersonaState | null>('worldPersona', null) || { calls: [] }; this.questions = new Questions(this.db.get<QuestionsState | null>('questions', null)); this.narrative = this.db.get<NarrativeState | null>('narrative', null) || { v: 1, chapters: [] }; this.strategies = new Strategies(this.db.get<StrategiesState | null>('strategies', null)); this.body = new Body(this.db.get<BodyState | null>('body', null)); this.physio = new Physiology(this.db.get<PhysioState | null>('physio', null)); this.intero = new Interoception(this.db.get<InteroState | null>('intero', null)); this.welfare = new Welfare(this.db.get<WelfareState | null>('welfare', null)); this.ego = new Ego(this.db.get<EgoState | null>('ego', null)); this.intents = { s: this.db.get<IntentionsState | null>('intentions', null) || { v: 1, items: [] } }; this.minds = new Minds(this.db.get<MindsState | null>('minds', null)); this.tom = new Tom(this.db.get<TomState | null>('tom', null)); this.pop = new Population(this.db.get<PopulationState | null>('population', null)); this.house = new Household(this.db.get<HouseState | null>('house', null)); this.phone = new Phone(this.db.get<PhoneState | null>('phone', null)); this.symptoms = new Symptoms(this.db.get<SymptomState | null>('symptoms', null)); this.fin = new Finances(this.db.get<FinanceState | null>('finances', null)); this.career = new Career(this.db.get<CareerState | null>('career', null)); this.romance = new Romance(this.db.get<RomanceState | null>('romance', null)); this.travel = new Travel(this.db.get<TravelState | null>('travel', null)); this.driving = new Driving(this.db.get<DrivingState | null>('driving', null)); this.allo = new Allostasis(this.db.get<AlloState | null>('allostasis', null)); this.affect = new Affect(this.db.get<AffectState | null>('affect', null)); this.plast = new Plasticity(this.db.get<PlastState | null>('plasticity', null)); this.net = new Networks(this.db.get<NetState | null>('networks', null)); this.reg = new Regulation(this.db.get<RegState | null>('regulation', null)); this.lives = new Lives(this.db.get<LivesState | null>('lives', null)); this.agenda = new Agenda(this.db.get<AgendaState | null>('agenda', null)); this.pursuits = new Pursuits(this.db.get<PursuitsState | null>('pursuits', null), INTERESTS.map((i) => ({ id: i.id, love: i.love }))); this.opinions = new Opinions(this.db.get<OpinionsState | null>('opinions', null), OPINIONS); LIVE_OPINIONS.get = () => this.opinions.live(); this.reflection = new Reflection(this.db.get<ReflectionState | null>('reflection', null)); this.rep = new Reputation(this.db.get<RepState | null>('reputation', null)); this.family = new Family(this.db.get<FamilyState | null>('family', null)); this.biscuit = new Biscuit(this.db.get<BiscuitState | null>('biscuit', null)); this.school = new School(this.db.get<SchoolState | null>('school', null)); this.media = new Media(this.db.get<MediaState | null>('media', null)); this.opps = new Opportunities(this.db.get<OppState | null>('opportunities', null)); this.couple = new Couple(this.db.get<CoupleState | null>('couple', null)); this.semantic = new Semantic(this.db.get<SemanticState | null>('semantic', null)); this.procs = new Procedures(this.db.get<ProcState | null>('procedures', null)); this.attn = new AttentionSchema(this.db.get<AttnState | null>('attention-schema', null)); this.expectP = new PerceptExpect(this.db.get<ExpectState | null>('percept-expect', null)); this.fwd = new ForwardModel(this.db.get<FwdState | null>('forward-model', null)); this.mat = new Maturation(this.db.get<MatState | null>('maturation', null)); this.periods = new Periods(this.db.get<PeriodsState | null>('periods', null)); this.story = new IdentityStory(this.db.get<StoryState | null>('identity-story', null)); this.health = new Health(this.db.get<HealthState | null>('health', null)); this.portfolio = new Portfolio(this.db.get<PortfolioState | null>('portfolio', null)); this.civic = new Civic(this.db.get<CivicState | null>('civic', null)); this.moneyLife = new MoneyLife(this.db.get<MoneyLifeState | null>('money-life', null)); this.love = new Love(this.db.get<LoveState | null>('love', null)); this.colleagues = new Colleagues(this.db.get<ColleaguesState | null>('colleagues', null)); this.planner = new Planner(this.db.get<PlannerState | null>('planner', null)); this.values = new Values(this.db.get<ValuesState | null>('values', null)); this.cont = new Continuity(this.db.get<ContinuityState | null>('continuity', null)); this.recoverIntents(); this.skills = new Skills(this.db.get<SkillsState | null>('skills', null)); this.computer = new Computer(dir, this.db.get<ComputerState | null>('computer', null)); this.counterfactuals = this.db.get<LifeCF | null>('counterfactuals', null) || { v: 1, items: [], queue: [] }; this.dreamer = new Dreamer(this.db, this.db.get<DreamingState | null>('dreaming', null)); this.dreamer.mood = () => { const e = this.deps.feelings.state.emotions; return { anxiety: round(e.anxiety), fear: round(e.fear), sadness: round(e.sadness), happiness: round(e.happiness), fatigue: round(e.fatigue) }; };
    if (!this.commitments.get('task:dentist-2026-12')) this.commitments.add({ id: 'task:dentist-2026-12', kind: 'obligation', text: 'Dentist cleaning, Wednesday the 16th at 10:30', to: null, activity: 'dentist', date: '2026-12-16', minute: 10 * 60 + 30, durationMin: 50, source: 'calendar', createdAt: '2026-11-20T15:00:00Z' } as never, new Date('2026-11-20T15:00:00Z')); // (beta 9: a real appointment on his calendar)
    this.world = new World(dir, since); this.world.syncLocation('person:felix', 'place:' + this.s.place, since);
    this.mind = new Mind(this.db.get<MindState | null>('mind', null));
    this.mind.skillFactor = (id) => (id === 'project' ? 0.7 + this.skills.level('programming') * 0.6 : id === 'study' ? 0.75 + this.skills.level('studying') * 0.5 : 1) * (id === 'project' || id === 'study' ? this.mods(new Date(this.s.updatedAt)).learning : 1); // (8.3: a better programmer gets more done per session)
    this.self = new SelfModel(this.db.get<SelfState | null>('self', null));
    { const ns = this.db.get<NpcsState | null>('npcs', null); const cs = this.db.get<Record<string, CharacterState> | null>('characters', null); this.npcs = new Npcs(ns, cs ? new Characters(cs) : charactersFromNpcs(ns)); }
    this.npcs.chars.relocated = { family: this.moved(), roommate: this.moved() && this.career.s.home.with === 'jay', partner: this.moved() && this.career.s.home.with && this.career.s.home.with !== 'jay' ? this.career.s.home.with : null }; // (beta 12: after moving day; beta 15: or living with his partner)
    this.npcs.chars.lives = this.lives; // (beta 12: their lives' changes move their week)
    LIVE_PEOPLE.get = (id) => { if (id !== 'noemie') return null; const b = this.romance.s.bonds.noemie; if (!b || ['none', 'interested'].includes(b.stage)) return null; const since = b.since ? local(new Date(b.since)).date : null; const sat = b.sat ? b.sat.his : 0.6;
      if (b.stage === 'ended') return { details: ['they saw each other for a while' + (since ? ' (from ' + since + ')' : '') + ', and it ended', 'they still have friends in common (Amira)'], feeling: sat > 0.5 ? 'it still stings a bit; he misses her sometimes' : 'mixed; it\'s better this way, mostly' };
      const st: Record<string, string> = { dating: 'they\'re seeing each other' + (since ? ' since ' + since : '') + ', not official yet (no labels)', together: 'she\'s his girlfriend, official', established: 'she\'s his girlfriend; they\'ve been together a good while', committed: 'she\'s his girlfriend, and they see a future together', engaged: 'they\'re engaged', married: 'they\'re married' };
      return { details: [st[b.stage] || 'they\'re together', 'he went to her band\'s show in April 2026 and they talked outside for an hour after', 'she has her own life: her band, UQAM, her friends'], feeling: sat > 0.7 ? 'he\'s really happy with her' : sat > 0.5 ? 'he likes her a lot; still figuring things out' : 'things have been a bit off lately' }; };
    this.mind.seeingNoemie = () => { const b = this.romance.s.bonds.noemie; return !!b && !['none', 'interested', 'ended'].includes(b.stage); };
    this.mind.romanceNote = (lang, open, now) => { const b = this.romance.s.bonds.noemie; if (!b || ['none', 'interested'].includes(b.stage)) return null; const fr = lang === 'fr'; const since = b.since ? local(new Date(b.since)).date : '';
      if (b.stage === 'ended') return fr ? 'Noémie : vous avez arrêté de vous voir' + (b.endedBy === 'them' ? ' (c\'est elle qui a mis fin)' : ' (c\'est toi qui as mis fin)') + '. Ça fait encore quelque chose.' : 'Noémie: you two stopped seeing each other' + (b.endedBy === 'them' ? ' (she ended it)' : ' (you ended it)') + '. It still stings a bit.';
      const stage = ({ dating: fr ? 'vous vous voyez (vous datez) depuis le ' + since + ', mais vous êtes PAS officiellement ensemble' : 'you\'ve been seeing each other since ' + since + ', but you are NOT officially together yet', together: fr ? 'c\'est ta blonde officiellement' : 'she\'s officially your girlfriend', established: fr ? 'ta blonde depuis un bon bout, vous êtes un couple établi' : 'your girlfriend for a while now, an established couple', committed: fr ? 'ta blonde, pis vous voulez que ça dure' : 'your girlfriend, and you both want this to last', engaged: fr ? 'ta fiancée' : 'your fiancée', married: fr ? 'ta femme' : 'your wife' } as Record<string, string>)[b.stage] || b.stage;
      const lastDate = this.couple.s.decisions.filter((d) => d.topic === 'date place').slice(-1)[0]; const ag = this.couple.s.agreements.map((a) => a.text).slice(0, 2).join('; '); const notYet = (b.dtr || []).filter((x) => x.answer === 'not yet').slice(-1)[0];
      if (!open) return fr ? 'Noémie Gauthier : ' + (b.stage === 'dating' ? 'vous vous voyez depuis peu (pas officiel)' : 'ta blonde') + '. Tu rentres pas dans les détails avec du monde que tu connais peu.' : 'Noémie Gauthier: ' + (b.stage === 'dating' ? 'you\'ve recently started seeing each other (not official)' : 'your girlfriend') + '. You don\'t go into details with people you barely know.';
      return (fr ? 'Noémie : ' : 'Noémie: ') + stage + '. ' + (fr ? 'Confiance ' : 'Trust ') + b.trust + (fr ? ', comment tu te sens dans la relation ' : ', how you feel about it ') + b.sat.his + '. ' + (b.dates ? (fr ? b.dates + ' dates jusqu\'ici' : b.dates + ' dates so far') + (lastDate ? (fr ? '; la prochaine : ' : '; the next one: ') + lastDate.label : '') + '. ' : '') + (ag ? (fr ? 'Ce que vous avez convenu : ' : 'What you\'ve agreed on: ') + ag + '. ' : '') + (b.conflict ? (fr ? 'Un désaccord pas réglé : ' : 'An unresolved disagreement: ') + b.conflict.cause + '. ' : '') + (notYet ? (fr ? 'La dernière fois que « c\'est quoi nous deux » est sorti, la réponse a été « pas encore ». ' : 'The last time "what are we?" came up, the answer was "not yet". ') : '') + (fr ? 'Elle a sa vie à elle (son band, l\'UQAM, ses amis); tu sais pas tout ce qu\'elle pense.' : 'She has her own life (her band, UQAM, her friends); you don\'t know everything she thinks.'); };
    { const b = this.romance.s.bonds.noemie; if (b && !['none', 'interested'].includes(b.stage)) this.mind.retired.add('noemie_crush'); if (this.driving.s.stage === 'probation') this.mind.retired.add('driving_test'); } // (beta 15: secrets that aren't anymore)
    this.predictor = new Predictor(this.db.get<PredictState | null>('predict', null)); if (deps.learn === false) this.predictor.learn = false;
    this.core = new Core(this.db.get<CoreState | null>('core', null), { accuracy: () => { const a = this.readings ? this.readings.accuracy() : null; return a && a.checked >= 3 ? a.right / a.checked : null; }, feelings: deps.feelings, store: deps.store, mind: () => this.mind, self: () => this.self, ego: () => (deps.ego === false ? null : this.ego), mode: deps.coreMode, disabled: deps.disabled, trace: (t) => this.db.cycle(t) });
    if (!this.mind.s.lastDay && local(now).h >= 5) { this.mind.newDay(local(now).date, now, this.deps.store); this.db.set('mind', this.mind.s); } // (a new mind: today's already started)
    { /* (beta 22) a special plan from the Creator, loaded once */ try { const f = path.join(dir, 'special-plans.json'); if (fs.existsSync(f)) { const plans = JSON.parse(fs.readFileSync(f, 'utf8')) as SpecialPlan[]; for (const p of plans) if (!this.s.special || this.s.special.id !== p.id) { if ((this.s.lived['special:' + p.id])) continue; this.s.lived['special:' + p.id] = new Date().toISOString(); this.s.special = { ...p, done: [] }; { const lv = this.lives.s.lives[p.with as CharacterId]; if (lv) { const d0 = local(new Date(p.guest.from)).date, d1 = local(new Date(p.guest.to)).date; lv.changes = [...lv.changes, { id: 'special-' + p.id, at: new Date().toISOString(), what: 'spending the evening and the night with Félix (skipping rehearsal)', cause: 'Félix asked her', until: d1, override: { wd: [0, 1, 2, 3, 4, 5, 6], from: local(new Date(p.guest.from)).h * 60 + local(new Date(p.guest.from)).min, to: 24 * 60, doing: 'with Félix (the evening, staying over)', busy: true, place: 'place:home', since: d0, until: d0 } } as never]; } } this.db.provenance({ id: p.id, request: p.request.slice(0, 600), source: 'PatOS system account (Creator): a special plan, outcome forced (he asks, she says yes, it happens)', at: new Date().toISOString() }); } } } catch (e) { log('special plan: ' + (e as Error).message); } } /* (beta 21: a snow day survives a restart) */
  }
  get state(): LifeState { return this.s; }
  private save(): void { this.db.set('state', this.s); this.db.set('mind', this.mind.s); this.db.set('core', this.core.s); this.db.set('self', this.self.s); this.db.set('predict', this.predictor.s); this.db.set('npcs', this.npcs.s); this.db.set('characters', this.npcs.chars.s); this.db.set('commitments', this.commitments.s); this.db.set('readings', this.readings.s); this.db.set('dreaming', this.dreamer.s); this.db.set('worldPersona', this.worldPersona); this.db.set('questions', this.questions.s); this.db.set('narrative', this.narrative); this.db.set('strategies', this.strategies.s); this.db.set('body', this.body.s); this.db.set('physio', this.physio.s); this.db.set('intero', this.intero.s); this.db.set('skills', this.skills.s); this.db.set('computer', this.computer.s); this.db.set('counterfactuals', this.counterfactuals); this.db.set('welfare', this.welfare.s); this.db.set('ego', this.ego.s); this.db.set('intentions', this.intents.s); this.db.set('minds', this.minds.s); this.db.set('tom', this.tom.s); this.db.set('population', this.pop.s); this.db.set('house', this.house.s); this.db.set('phone', this.phone.s); this.db.set('symptoms', this.symptoms.s); this.db.set('finances', this.fin.s); this.db.set('career', this.career.s); this.db.set('romance', this.romance.s); this.db.set('travel', this.travel.s); this.db.set('driving', this.driving.s); this.db.set('allostasis', this.allo.s); this.db.set('affect', this.affect.s); this.db.set('plasticity', this.plast.s); this.db.set('networks', this.net.s); this.db.set('regulation', this.reg.s); this.db.set('lives', this.lives.s); this.db.set('agenda', this.agenda.s); this.db.set('pursuits', this.pursuits.s); this.db.set('opinions', this.opinions.s); this.db.set('reflection', this.reflection.s); this.db.set('reputation', this.rep.s); this.db.set('family', this.family.s); this.db.set('biscuit', this.biscuit.s); this.db.set('school', this.school.s); this.db.set('media', this.media.s); this.db.set('opportunities', this.opps.s); this.db.set('couple', this.couple.s); this.db.set('semantic', this.semantic.s); this.db.set('procedures', this.procs.s); this.db.set('attention-schema', this.attn.s); this.db.set('percept-expect', this.expectP.s); this.db.set('forward-model', this.fwd.s); this.db.set('maturation', this.mat.s); this.db.set('periods', this.periods.s); this.db.set('identity-story', this.story.s); this.db.set('health', this.health.s); this.db.set('portfolio', this.portfolio.s); this.db.set('civic', this.civic.s); this.db.set('money-life', this.moneyLife.s); this.db.set('love', this.love.s); this.db.set('colleagues', this.colleagues.s); this.db.set('planner', this.planner.s); this.db.set('values', this.values.s); this.cont.saved(this.fingerprint()); this.db.set('continuity', this.cont.s); }
  saveMind(): void { this.db.set('mind', this.mind.s); }
  /** (5.4) commitments and readings, saved now (a conversation or outreach changed them) */
  saveSocial(): void { this.db.set('population', this.pop.s); this.db.set('tom', this.tom.s); this.db.set('ego', this.ego.s); this.db.set('intentions', this.intents.s); this.db.set('minds', this.minds.s); this.db.set('welfare', this.welfare.s); this.db.set('commitments', this.commitments.s); this.db.set('readings', this.readings.s); this.db.set('characters', this.npcs.chars.s); this.db.set('dreaming', this.dreamer.s); }
  /* ---------- (track G) the ego: self-relevant events, through the welfare policy, into his feelings and plans ---------- */
  /** what an ego result does: its feelings (limited by the welfare policy) land on him, and a repair plan nudges his next choices */
  egoApply(r: EgoResult | null, at: Date): EgoResult | null {
    if (!r) return null;
    const lim = this.welfare.limit('ego', r.emotions, this.deps.feelings.state.emotions, at).delta;
    if (Object.keys(lim).length) this.deps.feelings.save(impulse(this.deps.feelings.state, lim, { why: r.episode.text.toLowerCase().slice(0, 160), now: at }));
    if (r.repair) for (const a of ACTIVITIES) if (a.with === r.repair.who) { const cur = this.core.s.plan[a.id]; this.core.s.plan[a.id] = { v: round((cur && Date.parse(cur.until) > at.getTime() ? cur.v : 0) + r.repair.v), until: new Date(at.getTime() + 48 * 3600e3).toISOString() }; } // (guilt: make it up to them; shame: keep away)
    if (r.plan) for (const [act, v] of Object.entries(r.plan)) { const cur = this.core.s.plan[act]; this.core.s.plan[act] = { v: round((cur && Date.parse(cur.until) > at.getTime() ? cur.v : 0) + v), until: new Date(at.getTime() + 24 * 3600e3).toISOString() }; }
    return r;
  }
  /** (track G) whether the ego system runs (experiments switch it off) */
  egoOn(): boolean { return this.deps.ego !== false; }
  private egoEvent(ev: SelfEvent, at: Date): EgoResult | null { if (this.deps.ego === false) return null; return this.egoApply(this.ego.event(ev, at, { mood: this.deps.feelings.state.mood.valence }), at); }
  private egoCompare(who: string, domain: SelfDomain, other: number, closeness: number, at: Date): void { if (this.deps.ego === false) return; this.egoApply(this.ego.compare(who, domain, other, closeness, at), at); }
  /** someone in his life showed how much they value him (−1 … 1) */
  private egoAccept(who: string, value: number, at: Date): void { if (this.deps.ego === false) return; const c = (CHARACTER_IDS as string[]).includes(who) ? this.npcs.chars.s[who as CharacterId].closeness : 0.4; this.ego.accept(who, value, c, at); }
  /** his record and skills, as the anchors his self-views can be checked against */
  private egoAnchors(): void {
    const sk = this.skills; const b = this.self.s.beliefs; const C = this.npcs.chars.s; const avg = (xs: number[]): number => round(xs.reduce((a, x) => a + x, 0) / xs.length);
    const done = this.commitments.s.items.filter((c) => c.status === 'kept' || c.status === 'broken');
    const a: Partial<Record<SelfDomain, { level: number; n: number }>> = {
      programming: { level: sk.level('programming'), n: 10 }, work: { level: sk.level('pc_repair'), n: 10 }, gaming: { level: sk.level('rocket_league'), n: 10 },
      fitness: { level: b.training.n >= 4 ? avg([sk.level('fitness'), b.training.evidence]) : sk.level('fitness'), n: 10 },
      school: { level: b.school.n >= 4 ? avg([sk.level('studying'), b.school.evidence]) : sk.level('studying'), n: 10 },
      friendship: { level: avg([C.jay.closeness, C.amira.closeness]), n: 6 }, family: { level: avg([C.mom.closeness, C.dad.closeness, C.chloe.closeness]), n: 6 }
    };
    if (b.noemie.n >= 3) a.romance = { level: b.noemie.evidence, n: b.noemie.n };
    if (done.length >= 3) a.integrity = { level: round(done.filter((c) => c.status === 'kept').length / done.length), n: done.length };
    this.ego.setAnchors(a);
  }
  /* ---------- (intentions) an intention introduced from outside: WHAT is given; HOW and WHEN are his ---------- */
  /** introduce an intention (the PatOS system account, through LIFE). Idempotent on the request id. The request and its
   *  source go ONLY to the private provenance table; his cognition gets the goal, as one of his own intentions */
  introduce(text: string, o: { source: string; id?: string }, now = new Date()): { id: string; status: string; kind: string; target: string | null; problem?: string; duplicate?: boolean } {
    const id = o.id && /^[A-Za-z0-9_-]{6,64}$/.test(o.id) ? o.id : 'i' + now.getTime().toString(36) + Math.floor(dice(text + now.toISOString()) * 1e6).toString(36);
    const have = this.intents.s.items.find((x) => x.id === id); if (have) return { id, status: have.status, kind: have.kind, target: have.target, problem: have.problem, duplicate: true };
    { /* (beta 21) an action for him, something to take up, or a tip for someone else */ const n = classifyNudge(String(text)); if (n) { this.db.provenance({ id, request: String(text).slice(0, 600), source: o.source, at: now.toISOString() });
        if (n.type === 'act') { const ok = !!activity(n.activity); const x = { id, activity: n.activity, goal: n.goal.slice(0, 160), status: ok ? 'pending' : 'impossible', at: now.toISOString() } as { id: string; activity: string; goal: string; status: string; at: string; doneAt?: string }; this.s.nudges = [...(this.s.nudges || []), x].slice(-30); this.db.provenanceStep(id, ok ? 'parsed' : 'impossible', now.toISOString(), { kind: 'act', activity: n.activity });
          if (ok) { const g3 = n.goal.replace(/\byour\b/gi, 'his').replace(/\byou\b/gi, 'him').replace(/^(go |to )/i, ''); this.mind.think('nudge:' + id, 'Keeps thinking he should ' + g3.charAt(0).toLowerCase() + g3.slice(1), 'Se dit qu\'il devrait ' + g3, 0.5, now); }
          this.db.set('state', this.s); this.db.set('mind', this.mind.s); return { id, status: x.status, kind: 'act', target: n.activity, problem: ok ? undefined : 'no activity of his matches' }; }
        if (n.type === 'hobby') { this.pursuits.s.curious = { id: n.hobby, since: now.toISOString() }; this.db.provenanceStep(id, 'curious', now.toISOString(), { hobby: n.hobby }); this.db.set('pursuits', this.pursuits.s); return { id, status: 'done', kind: 'hobby', target: n.hobby }; }
        if (n.type === 'tip') { const it = this.minds.introduce(n.who as CharacterId, { kind: n.kind, about: n.about, activity: n.activity }, now); this.db.provenanceStep(id, 'their intention', now.toISOString(), { who: n.who, kind: n.kind, intent: it.id }); this.saveSocial(); return { id, status: 'pending', kind: 'tip:' + n.kind, target: n.who }; } } }
    const p = parseRequest(text);
    this.db.provenance({ id, request: String(text).slice(0, 600), source: o.source, at: now.toISOString() });
    const i: Intention = { id, kind: p.kind, target: p.target, goal: p.goal, goalFr: p.goalFr, status: p.problem ? 'impossible' : 'pending', enteredAt: null, considered: 0, thoughts: [], attempts: 0, problem: p.problem };
    this.intents.s.items = [...this.intents.s.items, i].slice(-60);
    this.db.provenanceStep(id, p.problem ? 'impossible' : 'parsed', now.toISOString(), { kind: p.kind, target: p.target, who: p.who, goal: p.goal, problem: p.problem });
    if (!p.problem && this.s.activity !== 'sleep') this.enterMind(i, now, true); // (awake: it comes to mind now; asleep: when he wakes)
    if (!p.problem) { this.s.pending = [...(this.s.pending || []), { at: now.toISOString(), cause: 'arrival' as PointCause, detail: 'something on his mind' }].slice(-5); this.s.next = null; } // (a decision moment right away: he gets to it at once if he can)
    this.saveSocial(); this.db.set('state', this.s); this.db.set('mind', this.mind.s); this.db.set('core', this.core.s);
    return { id, status: i.status, kind: i.kind, target: i.target, problem: i.problem };
  }
  /** a restart in the middle of acting: if the act was recorded it happened (awaiting); if not, it didn't (pending) */
  private recoverIntents(): void {
    for (const i of this.intents.s.items) if (i.status === 'executing') { i.status = i.act ? 'awaiting' : 'pending'; this.db.provenanceStep(i.id, 'recovered after a restart', new Date().toISOString(), { status: i.status }); }
    if (this.intents.s.items.some((i) => i.status === 'pending') && this.s.lastSceneAt) { this.s.pending = [...(this.s.pending || []), { at: new Date().toISOString(), cause: 'arrival' as PointCause, detail: 'something on his mind' }].slice(-5); this.s.next = null; } // (after a restart: a moment soon, so what he means to do isn't left waiting)
  }
  /** it reaches his mind: a thought in his working memory and a content in his workspace (the way his other intentions do).
   *  "Someone" or "your friends": HE picks who, from his own life */
  private enterMind(i: Intention, now: Date, cycleNow = false): void {
    if (!i.target) {
      const C = this.npcs.chars.s; const owes = CHARACTER_IDS.filter((id) => this.commitments.owes('person:' + id, now).length);
      const pick: CharacterId = i.kind === 'apologize' ? (owes[0] || [...CHARACTER_IDS].sort((a, b) => C[a].trust - C[b].trust)[0]) : i.kind === 'ask_out' ? 'noemie' : (['jay', 'amira'] as CharacterId[]).sort((a, b) => C[b].closeness - C[a].closeness)[0];
      i.target = pick; const nm = display(pick); i.goal = i.goal.replace(/\b(someone|somebody|my friends|your friends|his friends|friends|quelqu'un)\b/i, nm); i.goalFr = i.goalFr.replace(/\b(quelqu'un|ses chums|tes amis)\b/i, nm);
      this.db.provenanceStep(i.id, 'he chose who', now.toISOString(), { target: pick, why: i.kind === 'apologize' ? (owes.length ? 'he let them down lately' : 'the relationship with the least trust') : i.kind === 'ask_out' ? 'his crush' : 'his closest friend' });
    }
    i.enteredAt = now.toISOString(); const t = thoughtOf(i);
    this.mind.think('intent:' + i.id, t.text, t.textFr, 0.55, now);
    this.db.provenanceStep(i.id, 'entered his mind', now.toISOString(), { thought: t.text });
    if (cycleNow) { const c = this.intentContent(i, now); const tr = this.core.cycle(now, [c], { scene: 'thought', activity: this.s.activity, mod: this.mods(new Date(this.s.updatedAt)) }); if (tr) { this.lastCycle = tr; this.noteConsidered(tr, now); } }
  }
  /** the channel he'd use: in person if he's with them, otherwise by text */
  private channelFor(i: Intention, at: Date): { channel: 'text' | 'in person'; activity: string } {
    const w = this.npcs.chars.where(i.target!, at); if (w.place && w.place === 'place:' + this.s.place && !w.asleep) return { channel: 'in person', activity: i.target === 'jay' ? 'hang_jay' : ['mom', 'dad', 'chloe'].includes(i.target!) ? 'family_supper' : 'text_friends' };
    return { channel: 'text', activity: 'text_friends' };
  }
  private intentReadiness(i: Intention, at: Date): number {
    const C = this.npcs.chars.s[i.target!]; const dom: SelfDomain = i.kind === 'ask_out' ? 'romance' : ['mom', 'dad', 'chloe'].includes(i.target!) ? 'family' : i.kind === 'apologize' ? 'integrity' : 'friendship';
    return readiness(i, at, { nerve: this.ego.s.domains[dom].level, closeness: C.closeness, anxiety: this.deps.feelings.state.emotions.anxiety });
  }
  /** the intention as a content of his workspace: it bears on his plans the readier he is */
  /** (beta 12) intentions waiting for a live moment the rules can't give (no model): since when */
  private rulesWait = new Map<string, number>();
  private intentContent(i: Intention, at: Date): Content {
    const t = thoughtOf(i); const r = Math.min(1.2, this.intentReadiness(i, at)); const ch = this.channelFor(i, at);
    const stalled = this.rulesWait.has(i.id) && at.getTime() - this.rulesWait.get(i.id)! > 3600e3; // (beta 12: with no live moment to act in, an intention stops pulling him toward the channel after an hour: without this, a pending "ask her out" kept him texting for eight hours in rule-only runs)
    return this.core.percept({ at, kind: 'thought', topic: t.topic, text: t.text, textFr: t.textFr, provenance: 'inferred', confidence: 0.9, strength: Math.min(0.9, 0.3 + 0.3 * r), valence: i.kind === 'ask_out' ? -0.1 : 0, people: [i.target!], ref: 'intent:' + i.id, bears: stalled ? {} : { [ch.activity]: Math.round((0.3 + 0.4 * r) * 100) / 100 } });
  }
  private noteConsidered(tr: CycleTrace, at: Date): void {
    const won = new Set(tr.iterations.filter((x) => x.winner).map((x) => x.winner!.text));
    for (const i of this.intents.s.items) if (i.status === 'pending' && won.has(thoughtOf(i).text)) { i.considered++; // (once per cycle, however many iterations it won)
 this.db.provenanceStep(i.id, 'won his attention', at.toISOString(), { considered: i.considered }); }
  }
  /** can he act on it now? awake, not in class or at work, and (by text) they aren't asleep; in person if he's with them */
  private canReach(i: Intention, at: Date): boolean {
    if (this.s.activity === 'sleep') return false; const a = activity(this.s.activity); const w = this.npcs.chars.where(i.target!, at);
    if (this.channelFor(i, at).channel === 'in person') return true;
    if (a && a.tags.includes('obligation')) return false; if (w.asleep) return false;
    const m = local(at).h * 60 + local(at).min; return m >= 8 * 60 && m < 23 * 60 + 30; // (he doesn't text people in the middle of the night)
  }
  /** at a decision point: intentions come to mind, and the ones he's ready for (or that can't wait any longer) are acted on */
  private async intentsAtPoint(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    for (const i of this.intents.s.items.filter((x) => x.status === 'pending')) {
      if (this.s.activity === 'sleep') continue;
      if (!i.enteredAt) { this.enterMind(i, sc.start); continue; }
      const ch = this.channelFor(i, sc.start);
      if (!this.canReach(i, sc.start)) { if (this.waitNoted.get(i.id) !== this.s.activity) { this.waitNoted.set(i.id, this.s.activity); this.db.provenanceStep(i.id, 'waiting: he can\'t reach them right now', sc.start.toISOString(), { activity: this.s.activity }); } continue; } // (asleep, in class, at work, or the middle of the night: the first moment that changes)
      void ch;
      if (!useModel) { if (!this.rulesWait.has(i.id)) this.rulesWait.set(i.id, sc.start.getTime()); this.db.provenanceStep(i.id, 'waiting: an opportunity, but no live moment to act in (the rules are catching up)', sc.start.toISOString()); continue; }
      this.rulesWait.delete(i.id);
      await this.actOn(i, sc, ch.channel, ev);
    }
  }
  /** the act: his model writes what HE says, from his situation and the relationship (nothing about where the intention
   *  came from); recorded before anything else so a retry or a restart can never do it twice */
  private async actOn(i: Intention, sc: Scene, channel: 'text' | 'in person', ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    const at = sc.start; const who = i.target!; i.status = 'executing'; i.attempts++; this.db.set('intentions', this.intents.s);
    const deed = this.deeds.create({ id: 'deed:' + i.id, kind: 'reach-out', what: ({ ask_out: 'ask ' + display(who) + ' out', apologize: 'apologize to ' + display(who), plan: 'make plans with ' + display(who) } as Record<string, string>)[i.kind] || 'talk to ' + display(who), target: 'person:' + who, status: 'decided', at, why: 'he made up his mind' }); this.deeds.attempt(deed, at, (channel === 'text' ? 'writing a text' : 'saying it in person') + ' (try ' + i.attempts + ')');
    let thought = '', message = '';
    const ask = async (extra: string): Promise<void> => {
      const msgs = this.actPrompt(i, at, channel); if (extra) msgs[1].content += '\n' + extra;
      const r = await complete(this.deps.chat(), msgs, { temperature: 0.8, maxTokens: 160, json: true, slot: SLOT.other, timeoutMs: 60000, signal: this.yieldSignal });
      const j = parseJson(r.text) as { thought?: unknown; message?: unknown } | null; thought = String((j && j.thought) || '').trim().slice(0, 240); message = tidy(oneDraft(String((j && j.message) || '').trim())).slice(0, 400);
    };
    try {
      await ask('');
      // (roadmap §58) the same checks as his chat replies: real words (EN, FR, Québec), no AI-style lines, and it has to do
      // what he set out to do; one rewrite at most, the better of the two kept
      const problems = (t: string): string[] => textProblems(t, i.kind, display(who));
      const first = { thought, message, n: problems(message) };
      if (message && first.n.length) { await ask('(Your first try had a problem: ' + first.n.join('; ') + '. Write it again, as you, in real words.)'); if (!message || problems(message).length >= first.n.length) ({ thought, message } = first); this.db.provenanceStep(i.id, 'rewrote once', at.toISOString(), { problems: first.n }); }
      if (message && mainLanguage(message) === 'fr') message = quebecize(message);
    } catch (e) { this.db.provenanceStep(i.id, 'failed', at.toISOString(), { attempt: i.attempts, why: (e as Error).message.slice(0, 160) }); }
    if (!message) { this.deeds.attempt(deed, at, 'no words came out; he\'ll try again'); i.status = 'pending'; this.db.provenanceStep(i.id, 'retry later', at.toISOString(), { attempt: i.attempts, why: 'no words came out' }); this.db.set('intentions', this.intents.s); return; }
    const C = this.npcs.chars.s[who]; const inPerson = channel === 'in person';
    const ans = characterAnswer(who, C, i.kind, at, { key: i.id, inPerson, owed: this.commitments.owes('person:' + who, at).length > 0, reliable: this.minds.belief(who, 'reliable'), cares: this.minds.belief(who, 'cares'), taken: !!this.romance.s.bonds[who]?.seeing }); // (their decision, from their state)
    i.act = { at: at.toISOString(), channel, with: who, message, attempt: i.attempts }; i.answer = { ...ans, text: null, delivered: false }; i.status = 'awaiting';
    { const selfView = this.deps.feelings.state.emotions.confidence; const yes = /yes|sure|oui/i.test(String(ans.decision)); this.rep.observe(who, yes ? 0.8 : /maybe/i.test(String(ans.decision)) ? 0.55 : 0.35, selfView); // (beta 15, §46.1: what he reads into their answer)
      if (!yes && !(ans.reasons || []).some((r0) => /busy|work|class|shift/i.test(String(r0))) && dice('their-lie:' + i.id) < 0.4) { this.rep.theirLie(who, (ans.reasons || []).join(', ') || 'didn\'t feel like it', 'I\'m busy', at); } } // (§38: a nicer-sounding no; he only hears the nicer one)
    if (thought) { i.thoughts = [...i.thoughts, { at: at.toISOString(), text: thought }].slice(-6); this.mind.think('intent:' + i.id, thought, thought, 0.6, at); }
    const name = display(who, 3).replace(/^his /, 'his ');
    const text = (inPerson ? 'Said to ' : 'Texted ') + name + ': "' + message + '"';
    ev('social', text, { npc: who, intentAct: i.id, channel });
    this.npcs.chars.event(who, at, (inPerson ? 'Félix said to them: "' : 'Félix texted them: "') + message.slice(0, 160) + '"', { valence: 0, ref: 'intent-act:' + i.id });
    this.remember(at, 'daily', text, [who], i.kind === 'ask_out' ? 0.6 : 0.35, i.kind === 'ask_out' ? { anxiety: 0.12, excitement: 0.08 } : {}, ['reached-out'], undefined, { mode: 'took-part', channel: inPerson ? 'conversation' : 'message', provenance: 'observed', ref: 'intent-act:' + i.id });
    if (i.kind === 'ask_out') this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('intentions', { anxiety: 0.12, excitement: 0.1 }, this.deps.feelings.state.emotions, at).delta, { why: 'just ' + (inPerson ? 'asked ' : 'texted ') + name, now: at }));
    this.db.provenanceStep(i.id, 'acted', at.toISOString(), { channel, message, attempt: i.attempts, thought, answerAt: ans.replyAt });
    this.saveSocial();
    if (inPerson) await this.deliverAnswers(sc, true, ev);
  }
  /** what his model is given to act: his situation, who they are to him, how things are, how he feels, and what he's made
   *  up his mind to do. Never: who or what introduced it (a test reads every prompt) */
  actPrompt(i: Intention, at: Date, channel: 'text' | 'in person'): Array<{ role: 'system' | 'user'; content: string }> {
    const L = local(at); const wd = WD[new Date(L.date + 'T12:00:00Z').getUTCDay()]; const who = i.target!; const C = this.npcs.chars.s[who]; const prof = PEOPLE.find((p) => p.id === who);
    const close = C.closeness > 0.75 ? 'really close' : C.closeness > 0.5 ? 'close' : C.closeness > 0.35 ? 'friendly, not super close' : 'a bit distant lately';
    const trust = C.trust < 0.45 ? ' Things have been a bit off between you lately.' : '';
    const owed = this.commitments.owes('person:' + who, at).map((c) => c.text).slice(0, 2); const feels = salient(this.deps.feelings.state, 3).map((x) => x.e).join(', ') || 'calm';
    const recent = this.dayLog(at, 0).slice(-4).concat(this.dayLog(at, -1).slice(-3)).join('; ');
    const cur = activity(this.s.activity); const nm = display(who);
    return [
      { role: 'system', content: 'You are ' + IDENTITY.name.full + ', ' + ageOn(local(at).date) + ', from Verdun in Montréal, a Computer Science student at Dawson who works at a computer shop. You are living your day, as yourself. Answer only in JSON: {"thought": "what goes through your head right before, one short sentence", "message": "exactly what you ' + (channel === 'text' ? 'text' : 'say to') + ' them, in your own words, the language you use with them"}.' },
      { role: 'user', content: 'It\'s ' + wd + ', ' + clock(at) + '. You\'re at ' + (place(this.s.place) || { name: this.s.place }).name + (cur ? ', ' + cur.doing : '') + '.\n' + nm.charAt(0).toUpperCase() + nm.slice(1) + (prof ? ': ' + prof.feeling : '') + '. You\'re ' + close + '.' + trust + (owed.length ? ' You let them down lately: ' + owed.join('; ') + '.' : '') + '\nHow you feel: ' + feels + '.' + (recent ? '\nYour last day or so: ' + recent + '.' : '') + '\nYou\'ve made up your mind: you\'re going to ' + i.goal + ', ' + (channel === 'text' ? 'by text, now' : 'right now, in person') + '. ' + (i.thoughts.length ? 'You\'d been thinking: "' + i.thoughts[i.thoughts.length - 1].text + '". ' : '') + 'Write it the way you\'d really do it.' }
    ];
  }
  /** the answers that have come (when THEY answered, and when he can see it): his feelings, his self-view, his memory,
   *  their relationship, a plan if they said yes */
  private async deliverAnswers(sc: Scene, inPersonOnly: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    const at = sc.start; const sit = this.situation(at);
    for (const i of this.intents.s.items.filter((x) => x.status === 'awaiting' && x.answer && !x.answer.delivered && Date.parse(x.answer.replyAt) <= at.getTime())) {
      const inPerson = i.act!.channel === 'in person'; if (inPersonOnly && !inPerson) continue;
      if (!inPerson && (this.s.activity === 'sleep' || (sit && sit.busy && sit.busy !== 'asleep'))) continue; // (he sees it when he can look)
      const a = i.answer!; const who = i.target!; const name = display(who, 3); const Nm = name.charAt(0).toUpperCase() + name.slice(1);
      const said: Record<string, string> = { yes: 'said yes', maybe: 'said maybe, not right now', no: 'said no', replied: 'answered', forgave: 'said it\'s fine, they\'re good', cooled: 'said okay, but kept it short' };
      const text = Nm + ' ' + said[a.decision] + (a.text ? ': "' + a.text + '"' : '');
      a.delivered = true; a.at = at.toISOString(); i.status = 'done'; this.deeds.finish('deed:' + i.id, 'completed', at, 'they ' + (said[a.decision] || a.decision));
      this.npcs.chars.event(who, at, 'answered Félix (' + a.decision + ')', { ...a.effect, ref: 'intent-act:' + i.id });
      const feel: EmotionDelta = a.decision === 'yes' ? { happiness: 0.3, excitement: 0.25, relief: 0.2, pride: 0.1 } : a.decision === 'maybe' ? { hope: 0.15, uncertainty: 0.15, anxiety: 0.05 } : a.decision === 'no' ? { disappointment: 0.3, sadness: 0.15, embarrassment: 0.1 } : a.decision === 'forgave' ? { relief: 0.25, affection: 0.1 } : a.decision === 'cooled' ? { guilt: 0.1, sadness: 0.05 } : { happiness: 0.05, affection: 0.05 };
      this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('intentions', feel, this.deps.feelings.state.emotions, at).delta, { why: text.toLowerCase().slice(0, 160), now: at }));
      const v = a.decision === 'yes' || a.decision === 'forgave' ? 1 : a.decision === 'no' || a.decision === 'cooled' ? -1 : a.decision === 'maybe' ? 0.3 : 0.2;
      const dom: SelfDomain = i.kind === 'ask_out' ? 'romance' : ['mom', 'dad', 'chloe'].includes(who) ? 'family' : i.kind === 'apologize' ? 'integrity' : 'friendship';
      if (v !== 0.2) this.egoEvent({ kind: 'outcome', domain: dom, valence: Math.sign(v), magnitude: i.kind === 'ask_out' ? 0.6 : 0.3, cause: 'effort', public: false, text, source: { who: Nm, closeness: this.npcs.chars.s[who].closeness, credibility: 1 }, ref: 'intent-act:' + i.id }, at);
      this.seen.push(this.core.percept({ at, kind: 'social', topic: thoughtOf(i).topic, text, provenance: inPerson ? 'observed' : 'reported', confidence: 1, strength: 0.6, valence: v * 0.6, people: [who], ref: 'intent-act:' + i.id }));
      this.remember(at, 'daily', text, [who], i.kind === 'ask_out' ? 0.75 : 0.4, feel, ['reached-out'], undefined, { mode: inPerson ? 'took-part' : 'told', channel: inPerson ? 'conversation' : 'message', provenance: inPerson ? 'observed' : 'reported', ref: 'intent-act:' + i.id });
      ev('social', text, { npc: who, intentAnswer: i.id, decision: a.decision });
      if (i.kind === 'ask_out') this.romance.asked(who, a.decision, at); // (beta 11: what she said is where they are now)
      if (i.kind === 'plan' && a.decision === 'yes' && who === 'jay') { const d = local(new Date(at.getTime() + 864e5)).date; this.commitments.add({ id: 'task:plan-' + i.id, kind: 'plan', text: 'Hang out with Jay', to: 'person:jay', activity: 'hang_jay', date: d, minute: 19 * 60, source: 'conversation', createdAt: at.toISOString() } as never, at); }
      this.mind.s.wm = this.mind.s.wm.filter((x) => x.key !== 'intent:' + i.id); // (done: it leaves his working memory)
      this.db.provenanceStep(i.id, 'answered', at.toISOString(), { decision: a.decision, reasons: a.reasons });
    }
    this.saveSocial();
  }
  private waitNoted = new Map<string, string>(); // (the provenance notes a wait once per reason, not at every moment)
  /** (research) refs of contents and acts that came from introduced intentions: never spontaneous, never autonomous */
  externalRefs(): Set<string> { return externalRefs(this.intents.s); }
  /* ---------- (§78.1) the other characters' minds ---------- */
  /** something a character lived with him: their belief about him moves, through their own reading of it */
  private witness(id: string, kind: Witnessed, at: Date, what: string): void { if (!(CHARACTER_IDS as string[]).includes(id)) return; const read = this.minds.witness(id as CharacterId, kind, at, this.npcs.chars.s[id as CharacterId], what); if (kind === 'broke' || kind === 'declined' || kind === 'ignored') transition({ at: at.toISOString(), subsystem: 'npc', entity: 'person:' + id, change: 'reads-felix', cause: what.slice(0, 100) + ' → ' + read }); }
  /** their day: intentions formed, forgotten or dropped; evenings they spend with each other, without him */
  /** (beta 11, §23) leaving on a trip (or not, if he's sick that morning) and coming home */
  /** (beta 12, §21) July 1: moving day. LIFE's home becomes his apartment; his parents' duplex is somewhere he visits */
  private moveOut(at: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const h = this.career.s.home; const withJay = h.with === 'jay'; const withP = h.with && h.with !== 'jay' ? h.with : null; const what = withJay ? 'a 4½ in Verdun with Jay' : withP ? 'a 4½ with ' + ((CHARACTER_IDS as string[]).includes(withP) ? display(withP as CharacterId) : withP) : 'a 3½ in Verdun';
    this.house.moveOut(withJay); this.fin.moveOut(withJay); this.npcs.chars.relocated = { family: true, roommate: withJay, partner: withP };
    const home = this.world.get('place:home'); const old = home ? home.props.coord : [45.4598, -73.5688];
    if (!this.world.get('place:family')) this.world.store.apply({ kind: 'create', entity: 'place:family', type: 'place', name: 'his parents\' duplex', props: { basis: 'fictional', kind: 'residence', area: 'area:verdun', street: 'street:his_street', coord: old, hours: 'always', about: 'the upstairs of a duplex, a 5½, where he grew up' }, at: at.toISOString(), cause: 'Félix moved out', source: 'world:life', key: 'family-home' } as never, at);
    if (home) this.world.store.apply({ kind: 'update', entity: 'place:home', props: { name: 'home (' + what + ')', coord: withJay ? [45.4569, -73.5731] : [45.4622, -73.5701], about: withJay ? 'a 4½ on a side street off Verdun Avenue, second floor, with Jay' : 'a 3½ above a shop, second floor, his own' }, at: at.toISOString(), cause: 'moving day', source: 'world:life', key: 'moved:' + local(at).date } as never, at);
    this.world.invalidateRoutes();
    ev('life', 'Moving day: moved into ' + what + (withJay ? ' (Jay\'s Mazda, four trips)' : ' (his dad\'s F-150, two trips)') + '. The fridge is empty', { moved: true });
    this.remember(at, 'life-event', 'Moved out of my parents\' place into ' + what, withJay ? ['mom', 'dad', 'jay'] : ['mom', 'dad'], 0.85, { excitement: 0.15, pride: 0.12, anxiety: 0.06, nostalgia: 0.08 }, ['home', 'moving']);
    this.deps.feelings.save(impulse(this.deps.feelings.state, { excitement: 0.12, pride: 0.1, anxiety: 0.05 }, { why: 'his own place', now: at }));
    for (const id of ['mom', 'dad', 'chloe'] as CharacterId[]) this.npcs.chars.event(id, at, 'Félix moved out', { mood: id === 'mom' ? -0.06 : id === 'chloe' ? 0.03 : -0.01, valence: 0, ref: 'moved' });
    transition({ at: at.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'moved out', from: { home: 'family' }, to: { home: what }, cause: 'the lease he signed starts' });
  }
  /** (beta 15, §28/§35) once a day: opinions formed from what places, people and activities have come to feel like;
   *  dissonance; and on Sundays, the week looked back on, from his own record */
  private opinionsDay(at: Date, date: string, wd: number, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const O = this.opinions; const iso = at.toISOString();
    for (const [id, x] of Object.entries(this.affect.s.values)) { if (x.n < 10 || Math.abs(x.v) < 0.25) continue; const [kind, ref] = id.split(':'); const name = kind === 'place' ? (place(ref)?.name || ref).replace(/ \(.*\)$/, '') : (CHARACTER_IDS as string[]).includes(ref) ? display(ref as CharacterId) : (PEOPLE_DEFS.find((p0) => p0.id === ref)?.name.split(' ')[0] || ref);
      const words: [string, string] = kind === 'place' ? [name + ' is a good place to be', 'doesn\'t like going to ' + name] : [name + ' is good people', name + ' gets on his nerves'];
      const before = O.get(id)?.stance ?? 0; const r = O.evidence(id, Math.sign(x.v) * Math.min(1, Math.abs(x.v) * 2), 0.15, { at: iso, kind: 'lived', what: 'how it\'s felt to be ' + (kind === 'place' ? 'there' : 'with them') }, { topic: name, words, keys: name.toLowerCase().split(/\s+/).filter((w0) => w0.length > 3).slice(0, 2) });
      if (r && Math.abs(before) < 0.2 && Math.abs(r.op.stance) >= 0.2) ev('mind', 'His opinion now: ' + O.say(id), { opinion: id }); if (r && r.flipped) ev('mind', 'Changed his mind: ' + O.say(id), { opinion: id, flipped: true }); }
    for (const x of O.dissonance(at)) { ev('mind', x.text, { dissonance: [x.a, x.b] }); this.seen.push(this.core.percept({ at, kind: 'thought', topic: 'self', text: x.text, provenance: 'inferred', confidence: 0.8, strength: 0.35, valence: -0.15 })); }
    if (wd !== 0) return; const week = date; const since = at.getTime() - 7 * 864e5; const inWeek = (t0?: string | null): boolean => !!t0 && Date.parse(t0) >= since;
    const res = this.commitments.s.items.filter((c) => inWeek(c.resolvedAt)); const log = this.predictor.s.log.filter((l) => l.key.startsWith('enjoy:') && inWeek(l.at));
    const nm = (k: string): string => activity(k.slice(6))?.past || k.slice(6); const best = log.filter((l) => l.error > 0.2).sort((a0, b0) => b0.error - a0.error).map((l) => ({ what: nm(l.key), by: l.error })); const worst = log.filter((l) => l.error < -0.2).sort((a0, b0) => a0.error - b0.error).map((l) => ({ what: nm(l.key), by: l.error }));
    const skills: Record<string, number> = {}; for (const g of this.skills.s.log.filter((g0) => inWeek(g0.at))) skills[g.skill] = (skills[g.skill] || 0) + (g.to - g.from);
    const card = this.fin.s.history.filter((h0) => inWeek(h0.at) && (h0.how === 'credit' || h0.how === 'split') && h0.amount < 0).reduce((n0, h0) => n0 - h0.amount, 0);
    const r = this.reflection.review(at, week, { kept: res.filter((c) => c.status === 'kept').length, broke: res.filter((c) => c.status === 'broken').length, better: best, worse: worst, skills: Object.entries(skills).map(([skill, by]) => ({ skill, by })), projects: this.pursuits.s.projects.filter((p0) => p0.status === 'active' || inWeek(p0.ended)).map((p0) => ({ title: p0.title, status: p0.status, progress: p0.progress })), cardSpending: card, grades: [], confidence: this.deps.feelings.state.emotions.confidence });
    if (!r) return; ev('mind', 'Looked back on his week: ' + (r.strengths[0] ? 'good: ' + r.strengths[0].toLowerCase() : 'nothing great') + (r.weaknesses[0] ? '; not good: ' + r.weaknesses[0].toLowerCase() : ''), { review: week });
    const pos = r.items.filter((i) => i.valence > 0).length, neg = r.items.filter((i) => i.valence < 0).length; this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('review', { pride: pos * 0.02, disappointment: neg * 0.02, uncertainty: neg > pos ? 0.03 : 0 }, this.deps.feelings.state.emotions, at).delta, { why: 'looking back on his week', now: at }));
    this.remember(at, 'daily', 'Looking back on the week: ' + [...r.strengths.slice(0, 2), ...r.weaknesses.slice(0, 2)].join('; '), [], 0.45, {}, ['review']);
    if (card > 60) O.evidence('save-money', 0.6, 0.4, { at: iso, kind: 'reflection', what: '$' + Math.round(card) + ' on his card in a week' }); if (best.some((b0) => /coded|project/i.test(b0.what))) O.evidence('code-career', 0.5, 0.3, { at: iso, kind: 'reflection', what: 'coding went better than he expected' });
  }
  /** (beta 15) what he and his partner decide together, once a day. Each side's values come from their own state; the
   *  decision from social/couple.ts (proposals, acceptance, compromise, balance). See docs/FELIX-NOEMIE.md */
  private coupleDay(at: Date, date: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    { const b0 = this.romance.s.bonds.noemie; if (b0 && !['none', 'interested'].includes(b0.stage)) this.mind.retired.add('noemie_crush'); }
    const R = this.romance; const p = R.partner(); if (!p) return; if (this.couple.s.partner && this.couple.s.partner !== p.id) this.couple = new Couple(null); this.couple.s.partner = p.id; const C = this.couple; const isChar = (CHARACTER_IDS as string[]).includes(p.id); const her = isChar ? this.npcs.chars.s[p.id as CharacterId] : null; const em = this.deps.feelings.state.emotions;
    const care = { felix: Math.min(0.9, 0.3 + p.sat.his * 0.5), partner: Math.min(0.9, 0.3 + p.sat.theirs * 0.5) }; const tol = { felix: 0.1 + Math.min(0.3, em.affection * 0.2), partner: 0.12 }; const pressure = this.fin.pressure(this.s.money, date);
    const proposer = (k0: string): 'felix' | 'partner' => { const last = C.s.decisions.slice(-1)[0]; const base = last ? (last.proposer === 'felix' ? 0.35 : 0.65) : 0.5; return dice('propose:' + k0 + date) < base + (em.confidence - 0.5) * 0.3 ? 'felix' : 'partner'; };
    const felt = (d: { utility: { f: number; p: number }; by: string; conceded: string | null }, opts: Opt[]): void => { const f0 = C.felt(d as never, opts); p.sat.his = up(p.sat.his, f0.felix * 0.06 + (d.by === 'compromise' ? 0.005 : 0)); p.sat.theirs = up(p.sat.theirs, f0.partner * 0.06 + (d.by === 'compromise' ? 0.005 : 0)); if (Math.abs(C.imbalance()) > 0.45 && C.s.concede.felix + C.s.concede.partner >= 6 && !p.conflict && dice('imbal:' + date) < 0.15) { p.conflict = { cause: C.imbalance() > 0 ? 'he feels like she always decides' : 'she feels like he always gets his way', since: at.toISOString() }; p.conflicts++; ev('social', 'He and ' + p.name + ' had a disagreement: ' + p.conflict.cause, { romance: 'conflict', who: p.id }); } };
    const herFree = (when: Date): boolean => { if (!isChar) return true; const w = this.npcs.chars.where(p.id as CharacterId, when); return !w.busy && !w.asleep; }; // (her week: rehearsals, her shift, a residency night)
    // how much time together: each wants their own amount (his: loneliness, satisfaction, how busy; hers: satisfaction, her goals and band, her independence)
    C.s.timeWanted.felix = round(Math.max(0.5, Math.min(4, 1.2 + p.sat.his * 1.5 + (em.loneliness ?? 0) * 1.2 - (this.career.working(date, 1) ? 0.4 : 0))));
    const herGoals = this.lives.s.lives[p.id as CharacterId]?.goals.filter((g) => g.status === 'active').length ?? 2; C.s.timeWanted.partner = round(Math.max(0.5, Math.min(4, 0.9 + p.sat.theirs * 1.6 - herGoals * 0.15 - 0.25 + (her ? (her.mood - 0.6) * 0.5 : 0))));
    const agreed = C.s.timeAgreed ?? 1; const gap = Math.max(Math.abs(C.s.timeWanted.felix - agreed), Math.abs(C.s.timeWanted.partner - agreed));
    if (gap > 0.8 && (!C.s.lastTalk.time || (at.getTime() - Date.parse(C.s.lastTalk.time)) / 864e5 > 21)) { C.s.lastTalk.time = at.toISOString(); const opts: Opt[] = [1, 2, 3].map((n) => ({ id: String(n), label: n + (n === 1 ? ' evening' : ' evenings') + ' a week', f: round(1 - Math.abs(n - C.s.timeWanted.felix) / 3), p: round(1 - Math.abs(n - C.s.timeWanted.partner) / 3) }));
      const d = C.decide('time together', opts, { at, proposer: proposer('time'), care, tolerance: tol, key: 'time:' + date }); if (d) { C.s.timeAgreed = Number(d.chose); felt(d, opts); ev('social', 'He and ' + p.name + ' talked about how much to see each other: ' + d.label + ' (' + d.by + ')', { couple: 'time', by: d.by }); this.remember(at, 'daily', 'Talked with ' + p.name + ' about how often we see each other: ' + d.label, [p.id], 0.45, {}, ['romance', 'couple']); } }
    // boundaries and expectations: brought up once they're relevant (texting after two dates, exclusivity after four, her band nights once they clash)
    for (const [topic, cond, opts0] of [['texting', p.dates >= 2, [{ id: 'daily', label: 'text every day', f: 0.8, p: 0.45 }, { id: 'loose', label: 'text when there\'s something to say', f: 0.4, p: 0.8 }, { id: 'evenings', label: 'a check-in most evenings', f: 0.65, p: 0.65 }]], ['exclusive', p.dates >= 4 && p.stage === 'dating', [{ id: 'yes', label: 'not seeing anyone else', f: 0.9, p: 0.35 + p.sat.theirs * 0.6 }, { id: 'open', label: 'not exclusive yet', f: 0.2, p: 0.5 }]], ['space', p.dates >= 3, [{ id: 'band', label: 'her band nights are hers', f: 0.5, p: 0.9 }, { id: 'shows', label: 'he comes to her shows, not rehearsals', f: 0.75, p: 0.7 }]]] as Array<[string, boolean, Opt[]]>) {
      if (!cond || C.agreement(topic) || dice('talk:' + topic + date) > 0.15) continue; const d = C.decide(topic, opts0, { at, proposer: proposer(topic), care, tolerance: tol, key: topic + ':' + date }); if (!d) continue; C.agree(topic, d.label, at); felt(d, opts0);
      ev('social', 'He and ' + p.name + ' talked about ' + (topic === 'exclusive' ? 'whether they\'re seeing other people' : topic === 'texting' ? 'texting' : 'space') + ': ' + d.label, { couple: topic, by: d.by }); this.remember(at, 'daily', 'We talked about ' + topic + ': ' + d.label, [p.id], 0.5, {}, ['romance', 'couple']); if (topic === 'exclusive' && d.chose === 'open') p.sat.his = round(clamp(p.sat.his - 0.04)); }
    // a disagreement: how they handle it (talk now, wait a day, let it go), from both of them; it changes how likely it gets resolved
    if (p.conflict && !p.conflict.talked && !p.conflict.avoided) { const opts: Opt[] = [{ id: 'talk', label: 'talk it out tonight', f: 0.6 - em.anxiety * 0.4, p: 0.75 }, { id: 'wait', label: 'give it a day', f: 0.55, p: 0.5 }, { id: 'drop', label: 'let it go', f: 0.4 + em.anxiety * 0.3, p: 0.3 }];
      const d = C.decide('disagreement', opts, { at, proposer: proposer('conflict'), care, tolerance: tol, key: 'conflict:' + date }); if (d) { if (d.chose === 'talk') p.conflict.talked = true; else if (d.chose === 'drop') p.conflict.avoided = true; felt(d, opts); ev('social', 'About ' + p.conflict.cause + ': they decided to ' + d.label, { couple: 'conflict', by: d.by }); } }
    // the next date: which evening works for both, then where (his values from what he's enjoyed; hers from her tastes, her week, her mood)
    const every = 7 / Math.max(0.5, C.s.timeAgreed ?? 1); if (this.commitments.open().some((c) => c.id.startsWith('task:date-')) || (p.lastDate && (at.getTime() - Date.parse(p.lastDate)) / 864e5 < every - 0.5)) return;
    const nights: Opt[] = []; for (let k0 = 1; k0 <= 6; k0++) { const d0 = local(new Date(at.getTime() + k0 * 864e5)).date; const wd = new Date(d0 + 'T12:00:00Z').getUTCDay(); const t19 = new Date(Date.parse(d0 + 'T00:00:00Z') + 24 * 3600e3); const busyHim = this.commitments.open().some((c) => c.date === d0 && (c.kind === 'obligation' || (c.minute !== null && Math.abs((c.minute || 0) - 19 * 60) < 180))) || ['12-24', '12-25', '12-31', '01-01'].includes(d0.slice(5)); if (busyHim || !herFree(t19)) continue; // (not on a day he already has something, nor the family holidays)
      nights.push({ id: d0, label: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][wd], f: (wd === 5 || wd === 6 ? 0.8 : 0.5) - (wd >= 1 && wd <= 4 ? 0.1 : 0), p: (wd === 5 || wd === 6 ? 0.75 : 0.55) + (wd === 0 ? 0.1 : 0) }); }
    if (!nights.length) { if (!C.s.lastTalk.noNight || (at.getTime() - Date.parse(C.s.lastTalk.noNight)) / 864e5 > 6) { C.s.lastTalk.noNight = at.toISOString(); this.db.event({ at: at.toISOString(), scene: '', kind: 'notice', place: this.s.place, activity: this.s.activity, text: 'No evening this week works for both him and ' + p.name + ' (her band, his schedule)', data: { couple: 'no-night' } }); } return; }
    const dn = C.decide('which evening', nights, { at, proposer: proposer('night'), care, tolerance: tol, key: 'night:' + date }); if (!dn) return;
    const music = this.pursuits.love('music'), food = this.pursuits.love('food'), games = this.pursuits.love('games');
    const opts: Opt[] = dateOptions(Number(dn.chose.slice(5, 7))).map((x) => { const v = this.affect.value('place:' + x.place); const f = round(clamp(0.45 + v * 0.4 + (x.tags.includes('music') ? music * 0.25 : 0) + (x.tags.includes('food') ? food * 0.2 : 0) + (x.tags.includes('games') ? games * 0.25 : 0) - (x.cost / 100) * (0.5 + pressure * 1.5) - (x.id === 'cook' && this.moved() ? 0 : x.id === 'cook' ? 0.15 : 0))); const pp = round(clamp(x.her + (her ? (her.mood - 0.6) * 0.3 : 0) - x.cost / 300 + (dice('her-taste:' + x.id + date) - 0.5) * 0.15)); const recent = C.s.decisions.filter((d0) => d0.topic === 'date place').slice(-3).filter((d0) => d0.chose === x.id).length * 0.15; /* (variety: what they just did is less appealing to both: people seek variety in repeated choices, Ratner, Kahn & Kahneman 1999) */ return { id: x.id, label: x.label, f: round(clamp(f - recent)), p: round(clamp(pp - recent)), place: x.place, cost: x.cost }; });
    const sur = this.love.s.surprise && opts.find((o0) => o0.id === this.love.s.surprise) ? this.love.s.surprise : null; if (sur) { const o0 = opts.find((x) => x.id === sur)!; o0.f = round(clamp(o0.f + 0.35)); } /* (beta 28: the surprise he planned: he brings it up, and wants it) */
    const dv = C.decide('date place', opts, { at, proposer: sur ? 'felix' : proposer('place'), care, tolerance: tol, key: 'place:' + date }); if (!dv) return; felt(dv, opts); if (sur) this.love.s.surprise = null;
    const venue = DATE_OPTIONS.find((x) => x.id === dv.chose)!; const mins = venue.minute ?? (venue.place === 'mile_end' ? 20 * 60 : venue.place === 'atwater_market' || venue.place === 'friperie' ? 14 * 60 : 19 * 60); /* (a show at 8; the market and the thrift store in the afternoon: when they're open) */ this.commitments.add({ id: 'task:date-' + p.id + '-' + dn.chose + '@' + venue.place, kind: 'obligation', text: 'A date with ' + p.name + ': ' + venue.label, to: 'person:' + p.id, activity: 'date', date: dn.chose, minute: mins, durationMin: 150, source: 'conversation', createdAt: at.toISOString() } as never, at);
    ev('social', 'Planned a date with ' + p.name + ' for ' + dn.label + ': ' + venue.label + ' (' + (sur && dv.chose === sur ? 'the surprise he\'d been planning' : dv.by === 'his pick' ? 'his idea' : dv.by === 'her pick' ? 'her idea' : dv.by === 'compromise' ? 'they met in the middle' : 'they both wanted it') + ')', { couple: 'date', place: venue.place, by: dv.by });
  }
  /** (beta 12, §21) once a day: deciding to get his licence, lessons to book, practice with his dad, the road test, a car */
  private drivingDay(at: Date, date: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const D = this.driving; const wd = new Date(date + 'T12:00:00Z').getUTCDay(); const em = this.deps.feelings.state.emotions;
    if (D.consider(date, { working: !!this.career.s.job || !!this.career.working(date, 1), graduated: !!this.career.s.graduated, money: this.s.money + this.fin.s.savings, pressure: this.fin.pressure(this.s.money, date), partner: !!this.romance.partner(), tripsThisYear: this.travel.count(Number(date.slice(0, 4))), age: ageOn(date) })) {
      if (D.s.considered[date] === 'retry') { ev('life', 'Decided to give the road test another try (two fails ago, he swore he didn\'t need a car)', { driving: 'retry' }); this.remember(at, 'daily', 'Decided to try the road test again', ['dad'], 0.45, { anxiety: 0.05, hope: 0.06 }, ['driving']); } else {
      const r = this.fin.pay(COURSE + PERMIT, this.s.money, at, 'driving school and his learner\'s licence'); this.s.money = r.chequing;
      ev('life', 'Decided to get his licence: passed the SAAQ knowledge test and signed up for driving school ($' + (COURSE + PERMIT) + ')', { driving: 'learner' }); this.remember(at, 'life-event', 'Got my learner\'s licence, finally signed up for driving school', ['dad'], 0.55, { excitement: 0.08, pride: 0.06 }, ['driving']); this.npcs.chars.event('dad', at, 'Félix is learning to drive', { mood: 0.04, valence: 0.4, ref: 'driving' }); } }
    const open = this.commitments.open(); const away = this.s.place === 'away';
    if (D.lessonDue() && !open.some((c) => c.id.startsWith('task:lesson-'))) for (let k = 2; k <= 9; k++) { const d = local(new Date(at.getTime() + k * 864e5)).date; if (new Date(d + 'T12:00:00Z').getUTCDay() !== 6) continue; this.commitments.add({ id: 'task:lesson-' + (D.s.lessons + 1) + '-' + d, kind: 'obligation', text: 'Driving lesson ' + (D.s.lessons + 1) + '/' + LESSONS, to: null, activity: 'driving_lesson', date: d, minute: 10 * 60, durationMin: 60, source: 'booking', createdAt: at.toISOString() } as never, at); break; }
    if (D.s.stage === 'learner' && wd === 0 && !away && !this.moved() && dice('drive-dad:' + date) < 0.3) { D.practise(1.5); ev('life', 'Drove the F-150 around Verdun with his dad (he only grabbed the door handle twice)', { driving: 'practice' }); this.npcs.chars.together('dad', at, 'a drive in the F-150, Félix at the wheel'); }
    if (D.eligible(date)) { for (let k = 14; k <= 21; k++) { const d = local(new Date(at.getTime() + k * 864e5)).date; const w = new Date(d + 'T12:00:00Z').getUTCDay(); if (w < 1 || w > 5) continue; D.book(d); this.commitments.add({ id: 'task:roadtest-' + d, kind: 'obligation', text: 'Road test at the SAAQ', to: null, activity: 'road_test', date: d, minute: 10 * 60, durationMin: 60, source: 'booking', createdAt: at.toISOString() } as never, at); const r = this.fin.pay(35, this.s.money, at, 'the SAAQ road test'); this.s.money = r.chequing; ev('life', 'Booked his road test for ' + d, { driving: 'booked' }); break; } }
    if (date.slice(8, 10) === '02' && D.carDecision(date, { job: !!this.career.s.job, savings: this.fin.s.savings, pressure: this.fin.pressure(this.s.money, date), needs: (this.romance.partner() ? 0.4 : 0) + (this.career.s.job && this.career.s.job.place !== 'office' ? 0.4 : 0) })) {
      const c = D.s.car!; const down = Math.min(this.fin.s.savings - 500, 3000); this.fin.s.savings = Math.round((this.fin.s.savings - down) * 100) / 100; const loan = this.career.borrow('a car loan (' + c.what + ')', c.price - down, 0.079, 48, at);
      this.fin.s.bills = [...(this.fin.s.bills || []), { id: 'car-insurance', what: 'car insurance', day: 10, amount: c.insurance, how: 'debit' }];
      ev('life', 'Bought ' + c.what + ' ($' + c.price + ': $' + down + ' down, a loan for the rest at $' + loan.monthly.toFixed(2) + '/month; insurance $' + c.insurance + '/month)', { car: c.what }); this.remember(at, 'life-event', 'Bought my first car, ' + c.what, ['dad', 'jay'], 0.7, { excitement: 0.15, pride: 0.1, anxiety: 0.06 }, ['car', 'money']); }
    void em;
  }
  /** (beta 12, §20) once a day: the subscriptions he keeps or drops, his tax return, a refund that lands */
  private moneyDay(at: Date, date: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    for (const n of this.fin.review(date, { netflixFree: !this.moved() })) ev('money', n, { subscription: true });
    for (const t of this.fin.refunds(at)) { this.s.money = Math.round((this.s.money + (t.refund || 0)) * 100) / 100; ev('money', 'His tax refund came in: $' + (t.refund || 0).toFixed(2) + ' (federal and Québec)', { taxes: t.year }); this.deps.feelings.save(impulse(this.deps.feelings.state, { happiness: 0.06, relief: 0.04 }, { why: 'a tax refund', now: at })); }
    const t = this.fin.taxes(date); if (t && t.status === 'todo' && date.slice(5) === '05-01') { ev('money', 'Missed the April 30 deadline for his ' + t.year + ' taxes (no penalty when you\'re owed a refund, but his credits wait)', { taxes: 'late' }); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('money', { guilt: 0.05, anxiety: 0.04 }, this.deps.feelings.state.emotions, at).delta, { why: 'late taxes', now: at })); }
  }
  private tripStep(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const L = local(sc.start); const t = this.travel.ongoing(sc.start, L.date, L.h);
    if (t && this.s.place !== 'away' && this.s.activity !== 'sleep') {
      if (this.body.s.illness && this.body.severity(sc.start) > 0.5) { t.status = 'cancelled'; t.why = 'he was sick the morning they left'; ev('trip', 'Too sick to go: ' + t.what + ' without him', { trip: t.id }); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('travel', { disappointment: 0.2, sadness: 0.08 }, this.deps.feelings.state.emotions, sc.start).delta, { why: 'missing the trip', now: sc.start })); return; }
      t.status = 'away'; this.s.trip = { id: t.id, n: 0, from: this.s.place }; this.s.place = 'away'; this.s.travelUntil = undefined; this.s.travelTo = undefined;
      ev('travel', 'Left for ' + t.where + ': ' + t.transport + '; staying at ' + t.lodging, { trip: t.id, to: 'away' }); transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'left town', from: { place: this.s.trip.from }, to: { place: 'away', where: t.where }, cause: t.what });
      this.deps.feelings.save(impulse(this.deps.feelings.state, { excitement: 0.15, happiness: 0.08 }, { why: 'leaving for ' + t.where, now: sc.start }));
    } else if (!t && this.s.place === 'away') {
      const tr = this.travel.s.trips.find((x) => x.id === this.s.trip?.id); const did = this.s.trip?.n ?? 0; this.s.place = 'home'; this.s.trip = null; /* (beta 12: read before clearing; beta 11 read it after, so the best part was always the first) */
      if (tr) { tr.status = 'done'; const done = tr.doThere.slice(0, Math.max(1, did)); tr.best = done[Math.floor(dice('trip-best:' + tr.id) * done.length)];
        ev('travel', 'Back home from ' + tr.where + ' (' + tr.transport.replace(/^.*\((.*)\)$/, '$1') + ' on the road)', { trip: tr.id, to: 'home' }); const chars = tr.with.filter((x) => (CHARACTER_IDS as string[]).includes(x)) as CharacterId[];
        this.remember(sc.start, 'life-event', (tr.what.charAt(0).toUpperCase() + tr.what.slice(1)) + ' (' + tr.start + '): the best part was ' + tr.best, chars, 0.75, { happiness: 0.15, nostalgia: 0.08 }, ['trip', tr.id]); }
      transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'came home', from: { place: 'away' }, to: { place: 'home' }, cause: tr ? tr.what : 'trip over' });
    }
  }
  /** (beta 11, §23) once a day: a trip that comes up, and what he decides */
  private travelDay(at: Date, date: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const partner = this.romance.partner(); const em = this.deps.feelings.state.emotions;
    for (const t of this.travel.proposals(date, { partner: partner && partner.stage !== 'dating' ? partner.id : null, graduated: !!this.career.s.graduated, barcelona: !!this.moneyLife.s.fund.ready && !this.moneyLife.s.fund.gone })) {
      const ch = CHANCES.find((c) => t.id.startsWith(c.id + '-'))!; const busy: string[] = []; let shop = false;
      for (let d = Date.parse(t.start + 'T12:00:00Z'); d <= Date.parse(t.end + 'T12:00:00Z'); d += 864e5) { const ds = new Date(d).toISOString().slice(0, 10); const wd = new Date(d).getUTCDay(); if ((wd >= 1 && wd <= 5 && !offSchool(ds) && ds.slice(5) < '05-20') || this.career.working(ds, wd)) busy.push(ds); if (wd === 6 || wd === 4) shop = true; }
      const chars = t.with.filter((x) => (CHARACTER_IDS as string[]).includes(x)) as CharacterId[]; const closeness = chars.length ? chars.reduce((n, c) => n + this.npcs.chars.s[c].closeness, 0) / chars.length : (this.pop.s.rel[t.with[0]]?.close ?? 0.5);
      const r = this.travel.decide(t, { busyDays: busy, canAfford: this.s.money + this.fin.s.savings + (t.id.startsWith('barcelona') ? this.moneyLife.s.fund.barcelona : 0) - t.cost >= 50, pressure: this.fin.pressure(this.s.money, date), closeness, anxiety: em.anxiety, boredom: em.boredom, family: !!ch.family, canTakeDays: !this.career.s.internship || date > this.career.s.internship.end ? dice('days-off:' + t.id) < 0.6 : false });
      const by = t.by === 'felix' ? 'He' : t.by === 'dad' ? 'His dad' : t.by === 'mom' ? 'His mom' : (PEOPLE.find((p) => p.id === t.by)?.calls || display(t.by as CharacterId) || t.by); const byN = by.charAt(0).toUpperCase() + by.slice(1); /* (beta 21: a trip he proposes himself) */
      ev('social', byN + ' proposed ' + t.what + ' (' + t.start + '): ' + (r.yes ? 'he\'s in' : 'he said no: ' + r.why), { trip: t.id, yes: r.yes, why: r.why });
      if ((CHARACTER_IDS as string[]).includes(t.by)) this.npcs.chars.event(t.by as CharacterId, at, 'Félix ' + (r.yes ? 'is coming on ' : 'can\'t come on ') + t.what, { closeness: r.yes ? 0.02 : -0.01, valence: r.yes ? 0.4 : -0.1, ref: 'trip:' + t.id });
      if (r.yes) { if (t.id.startsWith('barcelona')) this.s.money = round(this.s.money + this.moneyLife.spendFund(date)); /* (the fund pays for it) */ const p = this.fin.pay(t.cost, this.s.money, at, t.what + ' (' + t.transport.replace(/ \(.*\)$/, '') + ', ' + t.lodging + ')'); this.s.money = p.chequing; ev('money', 'Paid his share for ' + t.what + ': $' + t.cost + (p.how === 'credit' ? ' (on his card)' : ''), { money: this.s.money });
        if (shop || this.career.s.job) ev('work', (this.career.s.job && date >= this.career.s.job.start ? 'Asked for the time off at work for ' : 'Asked Karim for the time off for ') + t.where + '; it was fine', { trip: t.id });
        this.remember(at, 'daily', 'Said yes to ' + t.what + ' (' + t.start + ')', chars, 0.45, { excitement: 0.12, happiness: 0.06 }, ['trip', 'plans']); }
    }
  }
  /** (beta 11, §22) once a day: whether he works up the nerve, her own life, how things are between them, the next date */
  private romanceDay(at: Date, date: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n); const em = this.deps.feelings.state.emotions; const R = this.romance;
    const isChar = (id: string): id is CharacterId => (CHARACTER_IDS as string[]).includes(id);
    const contact = (id: string): number => { const ts = [isChar(id) ? this.npcs.chars.s[id].lastWithFelix : this.pop.s.rel[id]?.last, this.s.lived['texted:' + id]].filter(Boolean).map((x) => Date.parse(String(x))); return ts.length ? (at.getTime() - Math.max(...ts)) / 864e5 : 30; };
    const p0 = R.partner(); const pid = p0?.id || 'noemie'; const theirs = isChar(pid) ? this.npcs.chars.s[pid] : null; const life = this.pop.s.lives[pid]; const def = PEOPLE_DEFS.find((x) => x.id === pid);
    const cands = PEOPLE_DEFS.filter((d) => d.pronoun === 'she' && d.age >= 18 && d.age <= 24 && this.pop.s.rel[d.id] && STAGES.indexOf(this.pop.s.rel[d.id].stage) >= 2).map((d) => ({ id: d.id, name: d.name.replace(/ ".*"/, '').split(' ')[0], liking: this.pop.s.rel[d.id].liking, theirs: this.pop.s.rel[d.id].theirs }));
    const evs = R.day(at, { date, theirOpenness: theirs ? 0.75 : def?.traits.o ?? 0.6, theirStress: theirs ? theirs.stress : life?.stress ?? 0.3, theirWarmth: theirs ? 0.6 : def?.traits.a ?? 0.6, hisStress: clamp01(em.anxiety * 0.6 + this.fin.pressure(this.s.money, date) * 0.4), brokenToThem: this.commitments.owes('person:' + pid, at).length, contactDays: contact(pid), ages: { his: ageOn(date), theirs: pid === 'noemie' ? Number(date.slice(0, 4)) - 2007 : def?.age ?? 20 }, moneyOk: this.fin.s.credit < 200 && this.s.money > 0, candidates: cands });
    for (const e of evs) {
      const b = R.s.bonds[e.id]; const ref = 'romance:' + e.id + ':' + date;
      if (e.kind === 'asked-him') { const c = cands.find((x) => x.id === e.id)!; const cr0 = R.crush(); const want = 1 / (1 + Math.exp(-((c.liking - 0.55) * 6 - (cr0 && cr0.id !== c.id ? (cr0.his - 0.5) * 3 : 0) + (em.loneliness ?? 0) * 0.6 + em.confidence * 0.3 - em.anxiety * 0.4))); const yes = dice('says-yes:' + e.id + ':' + date) < want; R.askedBy(e.id, c.name, c.liking, c.theirs, yes, at); ev('social', c.name + ' asked him out: ' + (yes ? 'he said yes' : 'he said no' + (cr0 ? ' (he still thinks about ' + cr0.name + ')' : '')), { romance: 'asked-him', who: e.id, yes }); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('romance', yes ? { happiness: 0.15, excitement: 0.15, pride: 0.05 } : { guilt: 0.04, pride: 0.04 }, this.deps.feelings.state.emotions, at).delta, { why: c.name + ' asked him out', now: at })); this.egoAccept(e.id, 0.5, at); this.remember(at, yes ? 'life-event' : 'daily', c.name + ' asked me out; I said ' + (yes ? 'yes' : 'no'), [], yes ? 0.7 : 0.45, yes ? { happiness: 0.15 } : { guilt: 0.04 }, ['romance']); continue; }
      const feel: EmotionDelta = e.kind === 'seeing' ? { sadness: 0.12, disappointment: 0.12, jealousy: 0.06 } : e.kind === 'stopped-seeing' ? { hope: 0.06 } : e.kind === 'together' ? { happiness: 0.2, affection: 0.15, excitement: 0.1 } : e.kind === 'conflict' ? { sadness: 0.06, anxiety: 0.06, frustration: 0.05 } : e.kind === 'made-up' ? { relief: 0.12, affection: 0.06 } : e.kind === 'lingering' ? { sadness: 0.05, uncertainty: 0.05 } : e.kind === 'drifting' ? { loneliness: 0.05, uncertainty: 0.04 } : e.kind === 'breakup' ? (e.by === 'them' ? { sadness: 0.3, disappointment: 0.2, loneliness: 0.12 } : { guilt: 0.12, sadness: 0.12, relief: 0.08 }) : e.kind === 'engaged' || e.kind === 'married' ? { happiness: 0.3, affection: 0.2, excitement: 0.2 } : e.kind === 'new-crush' ? { excitement: 0.06, anxiety: 0.04 } : e.kind === 'not-yet' ? (/^He asked|^He brought/.test(e.text) ? { disappointment: 0.1, uncertainty: 0.08 } : { guilt: 0.04, uncertainty: 0.04 }) : e.kind === 'established' || e.kind === 'committed' ? { affection: 0.12, happiness: 0.1 } : e.kind === 'move-in' ? { excitement: 0.15, anxiety: 0.05, affection: 0.1 } : e.kind === 'jealous' ? { jealousy: 0.12 + (1 - (b?.trust ?? 0.5)) * 0.1, anxiety: 0.04 } : e.kind === 'family' ? (/well/.test(e.text) ? { relief: 0.1, happiness: 0.08 } : { embarrassment: 0.1, anxiety: 0.04 }) : {};
      if (Object.keys(feel).length) this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('romance', feel, this.deps.feelings.state.emotions, at).delta, { why: e.text.toLowerCase(), now: at }));
      const heard = e.kind === 'seeing' || e.kind === 'stopped-seeing'; // (her life: he hears about it, from Jay or her stories)
      if (heard) this.db.event({ at: at.toISOString(), scene: '', kind: 'notice', place: this.s.place, activity: this.s.activity, text: (e.id === 'noemie' ? 'Jay mentioned it: ' : 'He heard: ') + e.text, data: { romance: e.kind, who: e.id } });
      else ev('social', e.text, { romance: e.kind, who: e.id });
      const big = ['together', 'breakup', 'engaged', 'married', 'family', 'committed', 'move-in'].includes(e.kind);
      if (e.kind === 'move-in' && !this.career.s.lease && this.career.s.home.kind === 'family') { const opts: Opt[] = [{ id: 'verdun', label: 'a 4½ in Verdun', f: 0.8, p: 0.4 }, { id: 'plateau', label: 'a 4½ on the Plateau', f: 0.35, p: 0.85 }, { id: 'sthenri', label: 'a 4½ in Saint-Henri (in between)', f: 0.65, p: 0.65 }]; const d = this.couple.decide('where to live', opts, { at, proposer: 'partner', care: { felix: 0.7, partner: 0.7 }, tolerance: { felix: 0.15, partner: 0.15 }, key: 'home:' + date }); if (d) { this.career.s.lease = { start: R.s.bonds[e.id].livesTogether || (date.slice(0, 4) + '-07-01'), rent: 760, with: e.id, signedAt: at.toISOString() }; ev('life', 'They found ' + d.label + ' for July 1 ($760 each; ' + d.by + ')', { couple: 'home', by: d.by }); } } // (beta 15: where they'll live, decided together) this.remember(at, big ? 'life-event' : 'daily', e.text, isChar(e.id) ? [e.id] : [], big ? 0.8 : 0.4, feel, ['romance'], undefined);
      if (isChar(e.id) && !heard) this.npcs.chars.event(e.id, at, e.text, { closeness: e.kind === 'together' ? 0.06 : e.kind === 'breakup' ? -0.25 : e.kind === 'conflict' ? -0.02 : e.kind === 'made-up' ? 0.02 : 0, trust: e.kind === 'lingering' ? -0.03 : 0, valence: e.kind === 'breakup' || e.kind === 'conflict' ? -0.5 : 0.3, ref });
      if (e.kind === 'breakup') this.egoEvent({ kind: 'outcome', domain: 'romance', valence: -1, magnitude: e.by === 'them' ? 0.6 : 0.3, cause: e.by === 'them' ? 'unknown' : 'effort', public: false, text: e.text, ref }, at);
      void b;
    }
    // his nerve: Noémie through his intentions (a real act, her real answer); someone he met, when he next sees her
    const cr = R.crush(); if (cr) { const closeness = isChar(cr.id) ? this.npcs.chars.s[cr.id].closeness : this.pop.s.rel[cr.id]?.close ?? 0.3; const c = R.courage(at, { closeness, confidence: em.confidence, anxiety: em.anxiety, loneliness: em.loneliness ?? 0, sawLately: contact(cr.id) < 4 });
      if (c?.tips) { cr.lastAsked = at.toISOString(); if (isChar(cr.id)) { if (!this.intents.s.items.some((x) => x.kind === 'ask_out' && ['pending', 'considering', 'executing', 'awaiting'].includes(x.status))) this.introduce('Ask ' + cr.name + ' out', { source: 'self', id: 'selfask-' + cr.id + '-' + date }, at); }
        else { const r = this.pop.s.rel[cr.id]; const yes = 1 / (1 + Math.exp(-((cr.theirs - 0.5) * 5 + ((r?.theirs ?? 0.5) - 0.5) * 2 - 0.3))); const d = cr.seeing ? 'no' : dice('ask-pop:' + cr.id + ':' + date) < yes ? 'yes' : 'no'; R.asked(cr.id, d, at); ev('social', 'He asked ' + cr.name + ' out: she said ' + d, { romance: 'ask', who: cr.id, decision: d }); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('romance', d === 'yes' ? { happiness: 0.25, excitement: 0.2, relief: 0.15 } : { disappointment: 0.25, embarrassment: 0.1 }, this.deps.feelings.state.emotions, at).delta, { why: 'asked ' + cr.name + ' out', now: at })); } } }
    this.coupleDay(at, date, ev); // (beta 15: dates, weekends, time together, boundaries, disagreements, the future: decided together)
  }
  private mindsDay(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    { const L6 = local(sc.start); const r = this.fin.day(L6.date, sc.start, this.s.money); this.s.money = r.chequing; for (const n of r.notes) ev('money', n, { money: this.s.money }); // (beta 11: payday, bills, the card's statement)
      for (const od of this.fin.s.orders.filter((x) => x.status === 'at-door')) { const wd = new Date(L6.date + 'T12:00:00Z').getUTCDay(); if (wd === 0 || wd === 6) { od.status = 'received'; ev('money', 'His ' + od.what.replace(/^a /, '') + ' arrived; his dad took it in', { delivered: od.what }); this.remember(sc.start, 'daily', 'Set up his new ' + od.what.replace(/^a /, ''), [], 0.4, { happiness: 0.1, pride: 0.05 }, ['money', 'goal']); } else { od.status = 'at-post'; ev('notice', 'A delivery slip on the door: his ' + od.what.replace(/^a /, '') + ' is waiting at the post counter', { parcel: od.what }); } } // (weekday: nobody home)
      { const em = this.deps.feelings.state.emotions; const dan = this.pop.s.rel.daniel; // (beta 11: replies, interviews, offers: the search goes on whether he's thinking about it or not)
        for (const r of this.career.day(sc.start, { skill: this.skills.level('programming'), confidence: em.confidence, anxiety: em.anxiety, sleepiness: this.physio.sleepiness(sc.start), referral: (emp) => /Griffintown/.test(emp) && !!dan && STAGES.indexOf(dan.stage) >= 3 })) {
          const ap = r.app; if (r.what === 'interview') { const iv = new Date(ap.interviewAt!); const Li = local(iv); this.commitments.add({ id: 'task:interview-' + ap.id, kind: 'obligation', text: 'Interview with ' + ap.employer, to: null, activity: ap.place === 'home' ? 'video_interview' : 'interview', date: Li.date, minute: 10 * 60, durationMin: 60, source: 'email', createdAt: sc.start.toISOString() } as never, sc.start); ev('work', ap.employer.charAt(0).toUpperCase() + ap.employer.slice(1) + ' wants an interview (' + Li.date + ' at 10:00' + (ap.place === 'home' ? ', by video' : '') + ')', { app: ap.id }); this.deps.feelings.save(impulse(this.deps.feelings.state, { excitement: 0.1, anxiety: 0.06, hope: 0.08 }, { why: 'an interview', now: sc.start })); }
          else if (r.what === 'rejected') { ev('work', ap.employer.charAt(0).toUpperCase() + ap.employer.slice(1) + ' said no', { app: ap.id }); this.egoEvent({ kind: 'outcome', domain: 'work', valence: -1, magnitude: 0.3, cause: 'unknown', public: false, text: ap.employer + ' turned him down', ref: 'app:' + ap.id }, sc.start); }
          else if (r.what === 'ghosted') this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: 'Still nothing from ' + ap.employer + ': probably never', data: { app: ap.id } });
          else if (r.what === 'offer') { const want = (ap.kind === 'internship' && this.career.needsInternship(L6.date)) || (ap.kind === 'job' && !this.career.s.job); ev('work', ap.employer.charAt(0).toUpperCase() + ap.employer.slice(1) + ' offered him ' + (ap.kind === 'internship' ? 'the internship' : 'a job') + (want ? ': he said yes' : ': he said no, thanks'), { app: ap.id, offer: true }); if (want) { this.career.accept(ap.id, sc.start); for (const c of this.commitments.open().filter((x) => x.id.startsWith('task:interview-'))) this.commitments.resolve(c.id, 'cancelled', sc.start, 'he took another offer'); this.egoEvent({ kind: 'outcome', domain: 'work', valence: 1, magnitude: 0.6, cause: 'ability', public: true, text: 'Got ' + (ap.kind === 'internship' ? 'his internship' : 'a job') + ' at ' + ap.employer, ref: 'app:' + ap.id }, sc.start); this.remember(sc.start, 'life-event', 'Got ' + (ap.kind === 'internship' ? 'my internship' : 'a job') + ' at ' + ap.employer, ['mom', 'dad'], 0.7, { pride: 0.15, relief: 0.15, happiness: 0.12 }, ['work', 'career']); for (const id of ['mom', 'dad'] as CharacterId[]) this.npcs.chars.event(id, sc.start, 'Félix got ' + (ap.kind === 'internship' ? 'his internship' : 'a job'), { mood: 0.1, valence: 1, ref: 'career:' + ap.id }); } else this.career.s.apps.find((x) => x.id === ap.id)!.status = 'declined'; }
        }
        if (L6.date.slice(8) === '01' && this.career.s.job && !this.moved() && this.s.lived['pension:' + L6.date.slice(0, 7)] === undefined) { this.s.lived['pension:' + L6.date.slice(0, 7)] = sc.start.toISOString(); const r0 = this.fin.pay(450, this.s.money, sc.start, 'his share at home (groceries, Hydro)'); this.s.money = r0.chequing; ev('money', 'Gave his parents his $450 for the month (his share now that he works full-time)', {}); } /* (beta 18, multi-year check: a working adult child living at home usually chips in) */
        this.career.condoPressure = this.agenda.condoPressure();
        { /* (beta 21) weather extremes from Montréal's climate, with their consequences: a big storm closes the schools, an ice storm cuts the power, a heat wave can set a record */
          const today = ((this.world.conditions() as unknown as { wx?: { today?: { date: string; snowCm: number; precip: string; mm: number; hi: number } } }).wx || {}).today;
          if (today && today.date === L6.date) {
            if (today.snowCm >= 25 && !this.s.lived['snowday:' + L6.date]) { this.s.lived['snowday:' + L6.date] = sc.start.toISOString(); SNOW_DAYS.add(L6.date); for (const pl of ['place:dawson', 'place:high_school']) applyEvent(this.world, { kind: 'closure', what: 'Closed for the snowstorm', place: pl, startsAt: sc.start.toISOString(), endsAt: new Date(sc.start.getTime() + 14 * 3600e3).toISOString(), cause: Math.round(today.snowCm) + ' cm of snow overnight', sign: 'Fermé: tempête de neige', visibility: 'public' }, sc.start, 'world:environment'); ev('news', 'Snow day: ' + Math.round(today.snowCm) + ' cm, the schools are closed and half the city is shovelling', {}); this.remember(sc.start, 'daily', 'A snow day: ' + Math.round(today.snowCm) + ' cm, no school', [], 0.4, { happiness: 0.05, excitement: 0.04 }, ['weather']); }
            if (today.precip === 'freezing rain' && today.mm >= 12 && !this.s.lived['icestorm:' + L6.date]) { this.s.lived['icestorm:' + L6.date] = sc.start.toISOString(); const hrs = 6 + Math.floor(dice('ice-out:' + L6.date) * 30); applyEvent(this.world, { kind: 'disruption', what: 'The power is out after the freezing rain (Hydro-Québec is working on it)', place: 'place:home', startsAt: sc.start.toISOString(), endsAt: new Date(sc.start.getTime() + hrs * 3600e3).toISOString(), cause: 'ice-laden branches came down on the lines', sign: 'Panne de courant', visibility: 'public' }, sc.start, 'world:environment'); ev('news', 'An ice storm: everything is glazed, branches down, the power out for about ' + hrs + ' h', {}); this.remember(sc.start, 'daily', 'The ice storm: the power out for ' + hrs + ' hours', [], 0.5, { anxiety: 0.04, boredom: 0.04 }, ['weather']); }
            if (today.hi >= 34 && !this.s.lived['heatrecord:' + L6.date.slice(0, 7)]) { this.s.lived['heatrecord:' + L6.date.slice(0, 7)] = sc.start.toISOString(); ev('news', 'A heat record for the date: ' + Math.round(today.hi) + ' °C in Montréal', {}); this.civic.hear(sc.start, 'A heat record: ' + Math.round(today.hi) + ' °C'); } } }
        if (L6.date.slice(8) === '02') { const job = this.career.s.job; const far = job && /Saint-Laurent|Lachine|Laval|Longueuil/.test(job.employer) ? 'his job in ' + (job.employer.match(/Saint-Laurent|Lachine|Laval|Longueuil/) || [''])[0] + ' is over an hour by bus' : null; /* (beta 21: the money decisions of his twenties) */
          const r = this.moneyLife.month(L6.date, { chequing: this.s.money, cardBalance: this.fin.s.credit, cardLimit: this.fin.s.creditLimit, missed: false, working: !!job && L6.date >= job.start, licensed: !!this.driving && !['none', 'learner'].includes(String(this.driving.s.stage)), reasonForCar: far, security: (this.mat.s.values || { security: 0.35 }).security, age: ageOn(L6.date) });
          if (r.out) this.s.money = round(Math.max(0, this.s.money - r.out)); for (const t of r.events) { ev('money', t, {}); this.remember(sc.start, 'daily', t, [], 0.45, /Barcelona|Bought/.test(t) ? { excitement: 0.08, pride: 0.05 } : {}, ['money']); } }
        { const wd7 = new Date(L6.date + 'T12:00:00Z').getUTCDay(); for (const x of this.civic.day(L6.date, { openness: this.mat.s.felix.openness, conscientiousness: this.mat.s.felix.conscientiousness, familyVotes: true, friendsPolitical: this.npcs.chars.s.amira.closeness > 0.6 ? 0.6 : 0.2, busy: !!this.career.working(L6.date, wd7), age: ageOn(L6.date) })) { ev('news', x.text, { civic: x.kind }); if (x.kind === 'voted' || x.kind === 'skipped' || x.kind === 'strike') this.remember(sc.start, 'daily', x.text, [], x.kind === 'strike' ? 0.35 : 0.45, x.kind === 'voted' ? { pride: 0.03 } : x.kind === 'skipped' ? { guilt: 0.02 } : { frustration: 0.04 }, ['civic']); } } /* (beta 21: civic life) */
        for (const x of this.family.siblings(L6.date, { chloeAge: 16 + (Date.parse(L6.date) - Date.parse('2026-12-01')) / 365.25 / 864e5, livesTogether: !this.moved() })) { ev('family', x.text, { chloe: true }); this.npcs.chars.together('chloe', sc.start, 'a sibling moment'); this.npcs.chars.event('chloe', sc.start, x.text, { closeness: x.closeness, valence: 0.4 }); this.remember(sc.start, 'daily', x.text, ['chloe'], 0.4, { affection: 0.06 }, ['family', 'chloe']); } /* (beta 21: Chloé and him, growing up) */
        for (const nu of (this.s.nudges || []).filter((x) => x.status === 'pending' && sc.start.getTime() - Date.parse(x.at) > 7 * 864e5)) { nu.status = 'dropped'; this.db.provenanceStep(nu.id, 'dropped', sc.start.toISOString(), { why: 'a week went by and he never got to it' }); } /* (beta 21: a nudge he never gets to fades, like anyone's good intentions) */
        { const p = this.romance.partner(); if (p && (CHARACTER_IDS as string[]).includes(p.id) && !this.onDate(sc.start)) { const C9 = this.npcs.chars.s[p.id as CharacterId]; const seenToday = C9.lastWithFelix && local(new Date(C9.lastWithFelix)).date === L6.date; const ci = this.minds.s.minds[p.id as CharacterId]?.intents.find((x) => x.status === 'pending' && x.kind === 'invite'); const show = this.commitments.open().find((c) => c.to === 'person:' + p.id && c.date >= L6.date);
          const u = seenToday ? null : this.love.upkeep(L6.date, { name: p.name, conscientiousness: this.mat.s.felix.conscientiousness, satisfaction: p.sat.his, herEvent: show ? show.text.replace(/\s*\(with [^)]*\)/, '').toLowerCase() : ci ? ci.about : null, money: this.s.money });
          if (u && NAMES[p.id as NpcId]) { const ob = this.npcs.s.outbox || (this.npcs.s.outbox = []); ob.push({ id: 'out:' + sc.start.getTime().toString(36) + p.id + 'u', to: p.id as NpcId, at: sc.start.toISOString(), text: null, why: u.why } as unknown as (typeof ob)[number]); if (u.gift) { this.s.money = round(Math.max(0, this.s.money - 25)); ev('romance', 'Got ' + p.name + ' ' + u.gift, {}); } p.sat.theirs = up(p.sat.theirs, (u.gift ? 0.02 : 0.006)); } } } /* (beta 25: keeping it alive between dates) */
        for (const x of this.portfolio.day(L6.date)) { ev('computer', x.text, {}); this.remember(sc.start, 'daily', x.text, [], 0.55, { pride: 0.1, excitement: 0.08 }, ['project', 'github']); }
        { const w = this.fin.newWant(L6.date); if (w) { ev('money', 'Started wanting ' + w + ': saving up for it', {}); this.periods.note('started saving for ' + w); } }
        const wasHome = this.career.s.home.kind; for (const d of this.career.dues(L6.date)) { if (!d.amount) { ev('money', 'His lease renewed for another year: ' + d.what.replace(/^rent \(renewed: /, '').replace(/\)$/, ''), {}); continue; } const r = this.fin.pay(d.amount, this.s.money, sc.start, d.what); this.s.money = r.chequing; ev('money', d.what.charAt(0).toUpperCase() + d.what.slice(1) + ': $' + d.amount.toFixed(2) + (r.how === 'credit' ? ' (on his card)' : r.how === 'declined' ? ' (declined!)' : ''), { money: this.s.money }); }
        if (wasHome === 'family' && this.moved()) this.moveOut(sc.start, ev);
        { const auto = 0.4 + this.deps.feelings.state.emotions.confidence * 0.4; /* (wanting his own place: steadier when he feels capable) */ const lz = this.career.lease(L6.date, sc.start, { money: this.s.money + this.fin.s.savings, autonomy: auto, jayWants: dice('jay-moves-out:' + L6.date.slice(0, 4)) < 0.45 }); if (lz?.signed) { this.opinions.evidence('own-place', 0.7, 0.4, { at: sc.start.toISOString(), kind: 'lived', what: 'signed a lease' }); ev('life', 'Signed a lease for July 1: ' + lz.why, { lease: true }); this.remember(sc.start, 'life-event', 'Signed my first lease: ' + lz.why, ['mom', 'dad'], 0.75, { excitement: 0.15, anxiety: 0.08, pride: 0.1 }, ['home', 'career']); for (const id of ['mom', 'dad'] as CharacterId[]) this.npcs.chars.event(id, sc.start, 'Félix is moving out on July 1', { mood: id === 'mom' ? -0.05 : 0.02, valence: 0, ref: 'lease' }); } }
        const i0 = this.career.s.internship; if (i0 && L6.date > i0.end && !this.career.s.graduated) { this.career.s.graduated = L6.date; ev('life', 'Finished his internship: he has his DEC', {}); this.remember(sc.start, 'life-event', 'Finished my DEC in Computer Science Technology', ['mom', 'dad'], 0.8, { pride: 0.15, happiness: 0.1, uncertainty: 0.05 }, ['school', 'career']); } }
      this.romanceDay(sc.start, L6.date, ev); this.travelDay(sc.start, L6.date, ev); this.drivingDay(sc.start, L6.date, ev); this.moneyDay(sc.start, L6.date, ev); this.healthDay(sc, L6.date, ev); this.allo.s.drinks = 0; /* (beta 12: a day's drinks counted fresh) */ this.cont.day(L6.date, this.fingerprint()); { const em6 = this.deps.feelings.state.emotions; for (const x of this.pursuits.day(sc.start, { date: L6.date, month: L6.m, openness: this.mat.s.felix.openness, boredom: em6.boredom, anxiety: em6.anxiety, pressure: this.fin.pressure(this.s.money, L6.date), pcSkill: this.skills.level('pc_repair'), codeSkill: this.skills.level('programming'), friends: Object.fromEntries(CHARACTER_IDS.map((id) => [id, this.lives.s.lives[id].interests])), world: this.world.store.all('event').filter((e0) => e0.props.status === 'active').map((e0) => String(e0.props.what).toLowerCase()), money: this.s.money + this.fin.s.savings })) { ev('mind', x.text, { pursuit: x.kind, id: x.id }); if (['project', 'abandoned', 'returned'].includes(x.kind)) this.remember(sc.start, 'daily', x.text, [], 0.45, x.kind === 'abandoned' ? { disappointment: 0.04, relief: 0.04 } : { excitement: 0.06 }, ['pursuit', x.id]); if (x.kind === 'curious') this.seen.push(this.core.percept({ at: sc.start, kind: 'thought', topic: 'day', text: x.text, provenance: 'inferred', confidence: 0.9, strength: 0.35, valence: 0.2 })); } } // (beta 15: curiosity, fading, his own projects)
      this.opinionsDay(sc.start, L6.date, L6.wd, ev); // (beta 15, §28/§35)
      { const fin = this.s.goals.find((g) => g.id === 'finals'); if (fin && fin.due && fin.progress < 1 && (Date.parse(fin.due) - Date.parse(L6.date)) / 864e5 <= 21 && this.planner.make('finals', fin.due, sc.start)) ev('mind', 'Made a plan for finals: ' + this.planner.s.plans.slice(-1)[0].steps.map((x) => x.text + ' (~' + Math.round(x.est / 60 * 10) / 10 + ' h)').join(', '), { plan: 'finals' }); // (beta 16, §72.1: his estimates are optimistic)
        const tx = this.fin.taxes(L6.date); if (tx && tx.status === 'todo' && L6.date.slice(5) >= '03-01' && this.planner.make('taxes', L6.date.slice(0, 4) + '-04-30', sc.start)) ev('mind', 'Made a plan for his taxes', { plan: 'taxes' }); if (this.career.s.lease && !this.moved() && this.planner.make('move', this.career.s.lease.start, sc.start)) ev('mind', 'Made a plan for moving out', { plan: 'move' });
        const em8 = this.deps.feelings.state.emotions; for (const x of this.planner.day(L6.date, { busy: Math.min(1, this.commitments.open().filter((c) => c.date === L6.date).length / 3), tired: this.physio.sleepiness(sc.start), cue: (t0) => this.seen.some((c) => c.text && c.text.toLowerCase().includes(t0.split(' ')[0])) })) ev('mind', x.kind === 'forgot' ? '' + x.text.charAt(0).toUpperCase() + x.text.slice(1) + ' slipped his mind' : 'Oh no: he forgot about ' + x.text + '!', { plan: x.plan, pm: x.kind });
        const open = this.commitments.open().filter((c) => c.date >= L6.date); for (const [ia, ib] of Planner.overlaps(open.map((c) => ({ id: c.id, date: c.date, minute: c.minute, durationMin: c.durationMin, text: c.text })))) { if (this.planner.s.conflicts.some((x) => x.a === ia && x.b === ib)) continue; const A = this.commitments.get(ia)!, B = this.commitments.get(ib)!; const pri = (c: typeof A): number => (c.kind === 'obligation' ? 3 : c.to ? 2 : 1); const [keep, drop] = pri(A) >= pri(B) ? [A, B] : [B, A]; const ahead = dice('conflict-notice:' + ia + ib) < 0.75 - em8.anxiety * 0.1;
          this.planner.s.conflicts = [...this.planner.s.conflicts, { at: sc.start.toISOString(), a: ia, b: ib, kept: keep.id, noticed: (ahead ? 'ahead' : 'late') as 'ahead' | 'late' }].slice(-20); if (ahead) { this.commitments.resolve(drop.id, 'cancelled', sc.start, 'double-booked with ' + keep.text); this.cancelledOn(sc, drop, keep.text); ev('mind', 'Noticed he double-booked ' + keep.date + ': kept ' + keep.text.toLowerCase() + ', cancelled ' + drop.text.toLowerCase(), { conflict: [ia, ib] }); } } } // (beta 16, §66.1: double bookings, noticed ahead or not)
      { /* (beta 18) growing up: maturity, adult roles, and what his days were like */ const wd6 = new Date(L6.date + 'T12:00:00Z').getUTCDay(); const prevD = local(new Date(sc.start.getTime() - 864e5)).date; const pb = this.romance.partner(); const res = this.commitments.s.items.filter((c) => c.resolvedAt && local(new Date(c.resolvedAt)).date === prevD);
        const socialH = this.db.events(new Date(sc.start.getTime() - 864e5).toISOString(), sc.start.toISOString(), 3000).filter((e) => e.kind === 'activity' && activity(e.activity || '')?.tags.includes('social')).length * 0.5;
        this.physio.age = (Date.parse(L6.date) - Date.parse(BIRTH)) / 365.25 / 864e5;
        { /* (beta 19) the people at work, and closeness that fades without contact */ const wd9 = new Date(L6.date + 'T12:00:00Z').getUTCDay(); const wk9 = this.career.working(L6.date, wd9); const cur = this.career.s.job && L6.date >= this.career.s.job.start ? this.career.s.job.employer : this.career.s.internship && L6.date >= this.career.s.internship.start && L6.date <= this.career.s.internship.end ? this.career.s.internship.employer : null;
          if (cur) { for (const c of this.colleagues.join(cur, L6.date)) void c; } for (const p of this.colleagues.s.people) if (p.current && (p.kind || 'work') === 'work' && p.at !== cur) this.colleagues.leave(p.at); { const hg = HOBBY_GROUP[this.pursuits.s.current || ''] || null; for (const p of this.colleagues.s.people) if (p.current && p.kind === 'hobby' && p.at !== hg) p.current = false; } /* (a hobby dropped: its group too) */
          if (wk9) for (const x of this.colleagues.workday(L6.date)) { const txt = x.to === 'casual' ? x.who.name + ' (' + x.who.role + ' at work) and he get along: they eat lunch together most days now' : x.to === 'friend' ? x.who.name + ' from work is a real friend now: they text outside work' : x.who.name + ' from work has become one of his close friends'; ev('social', txt, { colleague: x.who.id, stage: x.to }); if (x.to !== 'casual') this.remember(sc.start, 'daily', txt, [], 0.5, { happiness: 0.06, affection: 0.05 }, ['friends', 'work']); }
          for (const x of this.colleagues.fade(L6.date)) ev('social', 'Hasn\'t really talked to ' + x.who.name + ' since leaving ' + x.who.at + ': they\'ve drifted apart a bit', { colleague: x.who.id, stage: x.to });
          for (const id of CHARACTER_IDS) { const C9 = this.npcs.chars.s[id]; const last = [C9.lastWithFelix, this.s.lived['texted:' + id]].filter(Boolean).map((x) => Date.parse(x as string)).reduce((a, b) => Math.max(a, b), 0); const days = last ? (sc.start.getTime() - last) / 864e5 : 30; const kin = ['mom', 'dad', 'chloe'].includes(id); C9.closeness = closenessDrift(C9.closeness, days, kin); C9.closeness = Math.round((C9.closeness - 0.0015 * (C9.closeness - (kin ? 0.6 : 0.5))) * 1e5) / 1e5; } /* (beta 20: closeness needs upkeep: a slow pull back toward the middle, which regular time together outweighs; it settles in the high 0.8s for his closest, not at the ceiling) */
          for (const [id, r9] of Object.entries(this.pop.s.rel)) { if (STAGES.indexOf(r9.stage) < 3 || !r9.last) continue; const days = (sc.start.getTime() - Date.parse(r9.last)) / 864e5; r9.close = closenessDrift(r9.close, days, false); if (r9.stage === 'friend' && r9.close < 0.2 && days > 120) { r9.stage = 'acquaintance'; const nm = PEOPLE_DEFS.find((p0) => p0.id === id)?.name.split(' ')[0] || id; ev('social', 'He and ' + nm + ' have drifted apart: it\'s been months', { person: id }); } } }
        { /* (beta 19) the chapters of his life: a role really changed? */ const cs = this.career.s; const pb = this.romance.partner(); const hk = !this.moved() ? 'family' : cs.home.with ? 'with:' + cs.home.with : 'own'; const wk = cs.job && L6.date >= cs.job.start ? 'job:' + cs.job.employer : cs.internship && L6.date >= cs.internship.start && L6.date <= cs.internship.end ? 'intern:' + cs.internship.employer : !cs.graduated ? 'dawson' : 'between';
          const roles = { home: hk, homeName: hk === 'family' ? 'living at home with his family' : hk === 'own' ? 'living in his own place' : 'living with ' + (cs.home.with || 'a roommate').replace(/^./, (c) => c.toUpperCase()), work: wk, workName: wk === 'dawson' ? 'at Dawson (Computer Science)' : wk.startsWith('intern:') ? 'the internship at ' + wk.slice(7) : wk.startsWith('job:') ? 'working at ' + wk.slice(4) : 'between jobs', love: pb ? 'with:' + pb.id : 'single', loveName: pb ? 'with ' + pb.name : 'single' };
          if (!this.story.s.shots.length || L6.date.slice(5) === BIRTH.slice(5)) { const shot = this.storyNow(L6.date, roles); if (this.story.snapshot(shot) && this.story.s.shots.length > 1) ev('life', 'Turning ' + shot.age + ': ' + (this.story.changedSince(this.story.s.shots[0].age, shot) || ''), {}); } /* (beta 21: who he is, as a story, at each birthday) */
          for (const x of this.periods.day(L6.date, roles, this.deps.feelings.state.mood.valence)) if (x.closed) ev('life', 'A chapter closed: ' + x.closed.name + ' (' + x.closed.from.slice(0, 7) + ' to ' + L6.date.slice(0, 7) + '); now: ' + x.opened.name, { period: x.opened.id }); }
        for (const jx of this.career.jobDay(L6.date, sc.start, { skill: this.skills.level('programming'), conscientiousness: this.mat.s.felix.conscientiousness, achievement: (this.mat.s.values || { achievement: 0.5 }).achievement, stress: this.allo.s.load })) { /* (beta 19: a working life that moves) */
          ev('work', jx.text, { job: jx.kind }); if (jx.kind !== 'settled') this.remember(sc.start, 'daily', jx.text, [], jx.kind === 'laid-off' ? 0.8 : jx.kind === 'raise' ? 0.55 : 0.45, jx.kind === 'laid-off' ? { shock: 0.15, anxiety: 0.15, sadness: 0.1 } : jx.kind === 'raise' ? { pride: 0.08, happiness: 0.06 } : jx.kind === 'looking' ? { frustration: 0.05 } : { motivation: 0.05 }, ['work']);
          if (jx.kind === 'course-done') this.skills.practise('code', 30, sc.start); }
        if (!this.courseMode) { const outsideH = this.db.events(new Date(sc.start.getTime() - 864e5).toISOString(), sc.start.toISOString(), 3000).filter((e) => e.kind === 'activity' && activity(e.activity || '')?.tags.includes('outside')).length * 0.5; const sd = shortDays(L6.date, { neuroticism: this.mat.s.felix.neuroticism, outsideHours: outsideH }); /* (beta 19: short, grey days, a little; less when he got outside in daylight) */
          if (sd.deficit > 0 && (sd.sadness || sd.fatigue)) { const lim = this.welfare.limit('season', { sadness: sd.sadness || 0, fatigue: sd.fatigue || 0 }, this.deps.feelings.state.emotions, sc.start).delta; if (Object.keys(lim).length) this.deps.feelings.save(impulse(this.deps.feelings.state, lim, { why: 'the short, grey days', now: sc.start })); } } /* (beta 19: his body clock matures) */
        this.mat.day(L6.date, { age: ageOn(L6.date), working: !!this.career.working(L6.date, wd6) || !!this.career.s.job, committed: !!pb && ['together', 'established', 'committed', 'engaged', 'married'].includes(pb.stage), ownPlace: this.moved(), anxiety: this.courseMode ? 0.3 : this.deps.feelings.state.emotions.anxiety, socialHours: this.courseMode ? 1.5 : socialH, kept: res.filter((c) => c.status === 'kept').length, broke: res.filter((c) => c.status === 'broken').length, goalsDone: CHARACTER_IDS.flatMap((id) => (this.lives.s.lives[id]?.goals || []).filter((g) => g.status === 'done').map((g) => 'goal:' + id + ':' + g.id)) });
        const f = this.mat.s.felix; this.mind.traitControl = Math.round((1 + (0.45 - f.conscientiousness) * 0.8) * 1000) / 1000; this.mind.traitWorry = Math.round((1 + (f.neuroticism - 0.5) * 0.8) * 1000) / 1000; }
      for (const x of this.pop.departures(L6.date)) { const r0 = this.pop.s.rel[x.id]; const nm = PEOPLE_DEFS.find((p0) => p0.id === x.id)?.name.split(' ')[0] || x.id; transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:' + x.id, change: 'moved away', cause: x.why }); if (r0 && STAGES.indexOf(r0.stage) >= 2) { this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: nm + ' moved away (' + x.why + ')', data: { left: x.id } }); this.remember(sc.start, 'daily', nm + ' moved away', [], 0.3, { nostalgia: 0.03 }, ['neighbourhood']); } } // (beta 15, §51: people leave)
      { const em7 = this.deps.feelings.state.emotions; const busyWk = (d0: string): boolean => this.commitments.open().some((c) => c.date === d0) || !!this.career.working(d0, new Date(d0 + 'T12:00:00Z').getUTCDay()); // (beta 15, §47)
        for (const x of this.opps.day(sc.start, { date: L6.date, month: L6.m, codeSkill: this.skills.level('programming'), pcSkill: this.skills.level('pc_repair'), karimClose: this.pop.s.rel.karim?.close ?? 0.6, jayClose: this.npcs.chars.s.jay.closeness, pressure: this.fin.pressure(this.s.money, L6.date), confidence: em7.confidence, anxiety: em7.anxiety, busyWeekend: busyWk, hobby: this.pursuits.s.current, love: (id) => this.pursuits.love(id), activeProjects: this.pursuits.active().length })) {
          const by = (CHARACTER_IDS as string[]).includes(x.by) ? display(x.by as CharacterId) : (PEOPLE_DEFS.find((p0) => p0.id === x.by)?.name.split(' ')[0] || x.by); ev('social', by.charAt(0).toUpperCase() + by.slice(1) + ' offered him ' + x.what + ': ' + (x.status === 'accepted' ? 'he said yes' : 'he passed (' + x.why + ')'), { opportunity: x.id, yes: x.status === 'accepted' });
          if (x.status !== 'accepted') continue; this.remember(sc.start, 'daily', 'Said yes to ' + x.what, [], 0.5, { excitement: 0.08 }, ['opportunity']);
          if (x.kind === 'project') this.pursuits.s.projects.push({ id: x.id, title: x.what.replace(/ \(\$\d+\)/, ''), titleFr: x.whatFr, from: 'code', activity: 'project', steps: [{ text: 'meet Karim about what he wants', done: false }, { text: 'a design he likes', done: false }, { text: 'build it', done: false }, { text: 'put it online', done: false }], progress: 0, setbacks: 0, status: 'active', started: sc.start.toISOString(), last: null, learned: [], money: x.pays });
          else if (x.date) this.commitments.add({ id: 'task:opp-' + x.id, kind: 'plan', text: x.what.charAt(0).toUpperCase() + x.what.slice(1), to: null, activity: x.kind === 'friend' ? 'hobby' : 'project', date: x.date, minute: 10 * 60, durationMin: x.kind === 'event' ? 600 : 240, source: 'conversation', createdAt: sc.start.toISOString() } as never, sc.start); } }
      { const burst = this.media.chatDay(L6.date, { habsGame: [2, 4, 6].includes(L6.wd) && dice('habs-night:' + L6.date) < 0.5 && ![7, 8].includes(L6.m), weekend: L6.wd === 0 || L6.wd === 6 }); if (burst) this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: burst, data: { groupChat: 'burst' } }); // (beta 15, §41)
        const sick = this.body.severity(sc.start); if ((this.moved() && L6.wd === 0) || (sick > 0.4 && !this.npcs.chars.where('mom', sc.start).place?.endsWith(this.s.place))) { const mins = 10 + Math.floor(dice('momcall:' + L6.date) * 25); this.media.call(sc.start, 'mom', mins, sick > 0.4 ? 'he\'s sick' : 'Sunday'); ev('social', 'His mom called (' + mins + ' min)' + (sick > 0.4 ? ': "are you taking something for it?"' : ': the week, Biscuit, whether he\'s eating'), { call: 'mom' }); this.npcs.chars.together('mom', sc.start, 'a phone call'); this.s.needs.social = round(clamp(this.s.needs.social + 0.08)); }
        if (L6.date.slice(5) === '12-25') { this.media.call(sc.start, 'steve', 20, 'Christmas'); ev('social', 'Video call with Uncle Steve in Halifax for Christmas (he asked about Barça first)', { call: 'steve' }); }
        if (dice('voice:' + L6.date) < 0.3 && !this.phone.dead) { this.media.s.voice++; this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: 'Jay sent a ' + (1 + Math.floor(dice('voice-len:' + L6.date) * 3)) + '-minute voice message (he listened at 1.5×)', data: { voice: 'jay' } }); }
        const cnd = this.world.conditions(); const season = (L6.m >= 7 ? L6.date.slice(0, 4) : String(Number(L6.date.slice(0, 4)) - 1)); if ((cnd.snowCm || 0) >= 2 && !this.s.lived['first-snow:' + season]) { this.s.lived['first-snow:' + season] = sc.start.toISOString(); this.media.photo(sc.start, 'family', 'the first snow'); ev('social', 'Sent the family chat a photo of the first snow (and Biscuit losing his mind in it)', { photo: 'first-snow' }); } }
      for (const u of this.family.upcoming(L6.date, 10)) { const cid = 'task:trad-' + u.t.id + '-' + u.date; if (this.commitments.get(cid)) continue; this.commitments.add({ id: cid, kind: 'obligation', text: u.t.what.charAt(0).toUpperCase() + u.t.what.slice(1), to: null, activity: 'family_outing', date: u.date, minute: u.t.minute, durationMin: u.t.durationMin, source: 'family', createdAt: sc.start.toISOString() } as never, sc.start); } // (beta 15, §42: the year's family moments, as plans)
      { const together = (['mom', 'dad', 'chloe'] as CharacterId[]).filter((id) => { const t0 = this.npcs.chars.s[id].lastWithFelix; return !!t0 && sc.start.getTime() - Date.parse(t0) < 864e5; }); const apologized = this.intents.s.items.filter((x) => x.kind === 'apologize' && x.status === 'done' && x.target && x.act && sc.start.getTime() - Date.parse(x.act.at) < 864e5).map((x) => x.target!);
        for (const x of this.family.day(L6.date, { together, apologized })) { ev('social', x.text, { family: x.who }); this.npcs.chars.event(x.who as CharacterId, sc.start, 'made up with Félix', { closeness: 0.02, trust: 0.02, valence: 0.4, ref: 'repair:' + L6.date }); this.deps.feelings.save(impulse(this.deps.feelings.state, { relief: 0.08, affection: 0.04 }, { why: x.text, now: sc.start })); } }
      for (const x of this.biscuit.day(sc.start, L6.date)) { ev('life', x.text, { biscuit: x.kind });
        if (x.kind === 'died') { this.remember(sc.start, 'life-event', x.text, ['mom', 'dad', 'chloe'], 1, { sadness: 0.4 }, ['biscuit', 'loss']); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('loss', { sadness: 0.35, loneliness: 0.1, nostalgia: 0.15 }, this.deps.feelings.state.emotions, sc.start).delta, { why: 'Biscuit died', now: sc.start })); for (const id of ['mom', 'dad', 'chloe'] as CharacterId[]) this.npcs.chars.happen(id, sc.start, 'Biscuit died', { mood: -0.2, stress: 0.05 }, 'biscuit-died'); }
        else if (x.kind === 'decline' || x.kind === 'sick') { this.remember(sc.start, 'daily', x.text, ['mom', 'dad', 'chloe'], x.kind === 'decline' ? 0.7 : 0.35, { sadness: x.kind === 'decline' ? 0.15 : 0.04, anxiety: 0.05 }, ['biscuit']); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('biscuit', { sadness: x.kind === 'decline' ? 0.15 : 0.04, anxiety: 0.05 }, this.deps.feelings.state.emotions, sc.start).delta, { why: x.text, now: sc.start })); } } // (beta 15, §42.1)
      for (const l of this.rep.undiscovered('felix')) if ((CHARACTER_IDS as string[]).includes(l.to) && this.lives.knows(l.to as CharacterId, l.id)) { this.rep.discover(l.id, sc.start); const nm = display(l.to as CharacterId); ev('social', nm.charAt(0).toUpperCase() + nm.slice(1) + ' found out the excuse wasn\'t true (he\'d really ' + l.truth.replace(/^was /, 'been ') + ')', { lie: l.id, discovered: true }); this.npcs.chars.event(l.to as CharacterId, sc.start, 'found out Félix lied: he said "' + l.told + '" but ' + l.truth, { trust: -0.15, closeness: -0.04, valence: -0.6, ref: l.id }); this.witness(l.to, 'broke', sc.start, 'he lied about why'); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('lie', { guilt: 0.12, embarrassment: 0.1 }, this.deps.feelings.state.emotions, sc.start).delta, { why: 'caught in a lie', now: sc.start })); this.egoEvent({ kind: 'outcome', domain: 'integrity', valence: -1, magnitude: 0.4, cause: 'effort', public: true, text: 'caught in a lie to ' + nm, ref: l.id }, sc.start); } // (beta 15, §38: a lie can come out, through the people who saw) for (const x of this.agenda.day(sc.start, this.world)) transition({ at: sc.start.toISOString(), subsystem: 'world', entity: 'world:agenda', change: 'agenda', cause: x }); // (beta 12: continuity measured; the world's own agenda)
      const o = this.fin.maybeOrder(sc.start, this.s.money); if (o) { ev('money', 'Ordered ' + o.what + ' online, from his savings ($' + o.price + '); arriving in about four days', { order: o.what }); this.remember(sc.start, 'daily', 'Finally ordered ' + o.what + ' with the money he saved', [], 0.4, { pride: 0.08, excitement: 0.08 }, ['money', 'goal']); }
      const pr = this.fin.pressure(this.s.money, L6.date); if (pr >= 0.5) { this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('money', { anxiety: 0.05 }, this.deps.feelings.state.emotions, sc.start).delta, { why: 'money is tight until payday', now: sc.start })); this.seen.push(this.core.percept({ at: sc.start, kind: 'worry', topic: 'money', text: 'Money\'s tight until payday ($' + Math.round(this.s.money) + ' left' + (this.fin.s.credit > 0 ? ', $' + Math.round(this.fin.s.credit) + ' on the card' : '') + ')', provenance: 'observed', confidence: 1, strength: 0.35, valence: -0.3 })); } }
    { // (beta 10, §9: birthdays: his own, his family's, his friends' — remembered, or not)
      const L5 = local(sc.start); const usable = !this.phone.dead && this.house.s.items.phone === 'with-him-or-home'; const fg = this.s.forgotBday;
      if (fg && fg.date < L5.date) { ev('mind', 'Realized he forgot ' + fg.name + '\'s birthday yesterday; texted a late happy birthday', { birthday: fg.id, forgot: true }); this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: 0.08, embarrassment: 0.04 }, { why: 'forgot ' + fg.name + '\'s birthday', now: sc.start })); if ((CHARACTER_IDS as string[]).includes(fg.id)) this.npcs.chars.event(fg.id as CharacterId, sc.start, 'Félix forgot their birthday (texted the next day)', { closeness: -0.02, valence: -0.3, ref: 'bday:' + fg.date }); this.s.forgotBday = null; }
      for (const b of birthdaysOn(L5.date)) {
        if (b.kind === 'self') { const text = 'His birthday: ' + ageOn(L5.date) + ' today. His friends texted, cake at supper'; ev('life', text, { birthday: 'felix' }); this.remember(sc.start, 'life-event', text, ['mom', 'dad', 'chloe', 'jay'], 0.6, { happiness: 0.2, affection: 0.1 }, ['birthday']); this.core.s.plan.family_supper = { v: 0.8, until: new Date(sc.start.getTime() + 20 * 3600e3).toISOString() }; continue; }
        if (b.kind === 'family') { const text = b.name.charAt(0).toUpperCase() + b.name.slice(1) + '\'s birthday: cake at supper'; ev('life', text, { birthday: b.id }); this.remember(sc.start, 'daily', text, [b.id], 0.4, { affection: 0.06, happiness: 0.05 }, ['birthday', 'family']); this.core.s.plan.family_supper = { v: 0.8, until: new Date(sc.start.getTime() + 20 * 3600e3).toISOString() }; continue; }
        if (remembersBirthday(b, L5.date, { phone: usable, control: this.mind.s.control })) { ev('social', 'Texted ' + b.name + ' happy birthday', { birthday: b.id }); if ((CHARACTER_IDS as string[]).includes(b.id)) this.npcs.chars.event(b.id as CharacterId, sc.start, 'Félix remembered their birthday', { closeness: 0.01, valence: 0.4, ref: 'bday:' + L5.date }); }
        else this.s.forgotBday = { id: b.id, name: b.name, date: L5.date };
      } }
    { const sign = this.world.store.all('event').some((e) => e.props.status === 'active' && e.props.place === 'place:shop' && /help wanted|embauche/i.test(String(e.props.sign || '') + String(e.props.what))); // (beta 8: newcomers arrive for a reason)
      for (const x of this.pop.arrivals(local(sc.start).date, sign)) { transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:' + x.id, change: 'arrived', cause: x.because }); if (x.id === 'samuel') for (const e of this.world.store.all('event')) if (e.props.status === 'active' && e.props.place === 'place:shop' && /help wanted/i.test(String(e.props.what))) this.world.store.apply({ kind: 'update', entity: e.id, props: { status: 'over' }, at: sc.start.toISOString(), cause: 'Karim hired Samuel: the sign came down', source: 'world:people', key: 'evt-hired:' + e.id }, sc.start); if (x.id === 'samuel') { const shop = this.world.get('place:shop'); if (shop && shop.props.sign && /embauche|help wanted/i.test(String(shop.props.sign))) this.world.store.apply({ kind: 'update', entity: 'place:shop', props: { sign: null }, at: sc.start.toISOString(), cause: 'Karim hired Samuel: the help-wanted sign came down', source: 'world:people', key: 'sign-down:' + sc.start.toISOString().slice(0, 10) }, sc.start); } } }
    { const L2 = local(sc.start); const mom = this.npcs.chars.where('mom', sc.start); for (const x of this.house.day(L2.date, { stressed: this.deps.feelings.state.emotions.anxiety, momShopsToday: !this.moved() && [3, 6].includes(new Date(L2.date + 'T12:00:00Z').getUTCDay()) })) transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'place:home', change: 'household', cause: x }); void mom; } // (beta 9: the home's day)
    for (const x of this.pop.day(local(sc.start).date, sc.start)) transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:' + x.id, change: 'life', cause: x.what }); // (§4: their lives go on, whether he's there or not)
    const L = local(sc.start); const show = ACTIVITIES.find((a) => a.id === 'noemie_show'); let showDate: string | null = null;
    for (let d = 0; d <= 7 && show && show.when; d++) { const dt = local(new Date(sc.start.getTime() + d * 864e5)).date; if (show.when(0, 20 * 60, dt)) { showDate = dt; break; } }
    const short = this.body.s.days.slice(-3).filter((x) => x.sleep !== null && x.sleep < 6.5).length;
    for (const c of this.minds.day(L.date, sc.start, { expect: Object.fromEntries(CHARACTER_IDS.map((id) => [id, this.lives.s.lives[id].expectYes])) as Record<CharacterId, number>, chars: this.npcs.chars.s, felixShortNights: short, showDate, felixRoomMess: this.moved() ? 0 : this.house.s.mess })) transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:' + c.id, change: 'intent-' + c.change, cause: c.intent.about });
    this.shareKnowledge(sc.start); /* (beta 37) */
    for (const x of this.lives.day(local(sc.start).date, sc.start, this.npcs.chars.s, (id, at) => this.npcs.chars.where(id, at))) { // (beta 12, §78: their own lives: goals, changes, interests, plans with each other, what passes between them)
      transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:' + x.id, change: 'life-' + x.kind, cause: x.text.slice(0, 120) });
      if (x.kind === 'plan' && x.with) { const r = applyEvent(this.world, { kind: 'social', what: x.text, people: x.with, startsAt: sc.start.toISOString(), cause: 'their own plans, without him', visibility: 'private', effect: { mood: 0.05 } }, sc.start, 'world:characters'); if (r.ok) for (const id of x.with) this.npcs.chars.happen(id, sc.start, x.text, { mood: 0.05 }, r.id!); }
      else if (x.kind !== 'heard') { const good = x.kind === 'done' || x.kind === 'goal' || x.kind === 'interest'; const r = applyEvent(this.world, { kind: 'social', what: x.text, people: [x.id], startsAt: sc.start.toISOString(), cause: 'their own life', visibility: 'private', effect: { mood: good ? 0.06 : -0.05 } }, sc.start, 'world:characters'); if (r.ok) this.npcs.chars.happen(x.id, sc.start, x.text, { mood: good ? 0.06 : -0.05, stress: x.kind === 'setback' || x.kind === 'change' ? 0.04 : 0 }, r.id!); } }
    void ev;
  }
  /** what they meant to do that they can do now: an invitation by text (it reaches him when he can look), or something they
   *  bring up in person when they're with him */
  private mindsAct(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const together = CHARACTER_IDS.filter((id) => { const w = this.npcs.chars.where(id, sc.start); return !!w.place && w.place === 'place:' + this.s.place && !w.asleep; });
    for (const { id, intent } of this.minds.due(sc.start, together)) {
      const name = id === 'mom' ? 'His mom' : id === 'dad' ? 'His dad' : id === 'chloe' ? 'Chloé' : NAMES[id as NpcId];
      if (intent.kind === 'share') { // (their own news: told, or, if it's bad, "can we talk later")
        const mem = this.npcs.chars.s[id].memories.find((x) => x.ref === intent.ref); if (mem) mem.toldFelix = true; this.minds.done(id, intent.id, sc.start);
        const name2 = NAMES[id as NpcId];
        if ((intent.valence ?? 0) >= 0) { const text = name2 + ' texted him: ' + intent.about.replace(/^./, (c) => c.toLowerCase()); const xid = this.db.experience({ id: newTypedId('experience', sc.start), at: sc.start.toISOString(), mode: 'told', channel: 'message', text, place: 'place:' + this.s.place, ref: intent.ref || null, provenance: 'reported', clarity: 1, data: { from: 'person:' + id } }); ev('social', text, { npc: id, event: intent.ref }); this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: id === 'noemie' ? 'noemie' : 'friends', text, provenance: 'reported', confidence: 0.9, strength: 0.4, valence: 0.3, people: [id] })); this.remember(sc.start, 'daily', text, [id], 0.3, { happiness: 0.04 }, ['told', 'their-life'], undefined, xid); }
        else this.incident(sc, { text: name2 + ' texted "can we talk later?", nothing else', feel: { anxiety: 0.06, curiosity: 0.05 }, importance: 0.3, people: [id], ambiguous: true, valence: -0.1, truth: { valence: intent.valence ?? -0.3, text: name2 + ': ' + intent.about.replace(/^./, (c) => c.toLowerCase()) } }, ev);
        continue;
      }
      if (intent.channel === 'text') {
        if (!['jay', 'noemie', 'amira'].includes(id)) continue;
        const mid = 'n' + (++this.npcs.s.seq).toString(36);
        this.npcs.s.inbox.push({ id: mid, from: id as NpcId, deliverAt: sc.start.toISOString(), text: name + ' texted to ask him: ' + intent.about, textFr: name + ' lui a texté pour lui demander : ' + intent.aboutFr, valence: 0.3, worded: false, invite: { intent: intent.id, about: intent.about, activity: intent.activity, date: intent.date, minute: intent.minute } });
        this.minds.done(id, intent.id, sc.start);
      } else {
        const em = this.deps.feelings.state.emotions; const C0 = this.npcs.chars.s[id]; const topic = /sleep/.test(intent.about) ? 'sleep' : /DEP/.test(intent.about) ? 'dep' : 'other';
        const how = talkOrFight({ key: intent.id, topic, his: { irritation: em.irritation, fatigue: em.fatigue, stress: em.anxiety }, theirStress: C0.stress, trust: C0.trust }); // (a talk, or a fight: both of them, right then)
        const text = name + ' brought up ' + intent.about + (how === 'fight' ? ', and it turned into a fight' : ''); const feel: EmotionDelta = how === 'fight' ? { irritation: 0.15, frustration: 0.08, guilt: 0.05, sadness: 0.04 } : /sleep/.test(intent.about) ? { guilt: 0.06, irritation: 0.04, affection: 0.04 } : /DEP/.test(intent.about) ? { irritation: 0.12, frustration: 0.06 } : { affection: 0.05 };
        if (['mom', 'dad', 'chloe'].includes(id)) this.family.record(id, intent.about, how === 'fight', sc.start);
        if (/DEP/.test(intent.about)) { this.opinions.evidence('dad-trade', how === 'fight' ? -0.3 : 0.25, 0.15, { at: sc.start.toISOString(), kind: 'told', what: 'his dad on the DEP' + (how === 'fight' ? ', and it turned into a fight' : ''), who: 'dad' }); } // (beta 15: calm, his dad's point lands a little; a fight digs him in) // (beta 15, §42: it lingers until it's repaired)
        if (how === 'fight') { C0.trust = round(clamp(C0.trust - 0.02)); C0.closeness = round(clamp(C0.closeness - 0.01)); C0.stress = round(clamp(C0.stress + 0.05)); this.npcs.chars.event(id, sc.start, 'had a fight with Félix about ' + intent.about, { valence: -1, ref: 'fight:' + intent.id }); }
        ev('social', text, { npc: id, intent: intent.id, stressor: how === 'fight' });
        this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: 'family', text, provenance: 'observed', confidence: 1, strength: 0.5, valence: /DEP/.test(intent.about) ? -0.3 : 0, people: [id], feel }));
        this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('characters', feel, this.deps.feelings.state.emotions, sc.start).delta, { why: text.toLowerCase(), now: sc.start }));
        this.remember(sc.start, 'daily', text, [id], 0.35, feel, ['family']);
        if (/sleep/.test(intent.about)) { const cur = this.core.s.plan.sleep; this.core.s.plan.sleep = { v: round((cur && Date.parse(cur.until) > sc.start.getTime() ? cur.v : 0) + 0.3), until: new Date(sc.start.getTime() + 24 * 3600e3).toISOString() }; }
        this.minds.done(id, intent.id, sc.start);
      }
    }
  }
  /** his answer to their invitation (his decision: free then? up for it? how close are they?), a plan if yes */
  private answerInvite(m: { from: NpcId; invite: NonNullable<NpcMessage['invite']> }, at: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): boolean {
    const inv = m.invite; const id = m.from; const C = this.npcs.chars.s[id as CharacterId]; const e = this.deps.feelings.state.emotions; const reasons: string[] = []; this.rep.observe(id, 0.85, e.confidence); // (beta 15: they thought of him)
    let busy = false;
    if (inv.date && inv.minute != null) { const when = new Date(Date.parse(inv.date + 'T12:00:00Z') + (inv.minute - 12 * 60) * 60000 + 5 * 3600e3); const L = local(when); busy = ACTIVITIES.some((a) => a.tags.includes('obligation') && a.when && a.when(L.wd, L.h * 60 + L.min, L.date)) || this.commitments.open().some((c) => c.date === inv.date && c.minute != null && Math.abs(c.minute - (inv.minute as number)) < 90); }
    if (busy) reasons.push('he\'s busy then');
    const score = 0.4 + C.closeness * 0.5 - (busy ? 2 : 0) - e.fatigue * 0.2 + e.loneliness * 0.3 + (id === 'noemie' ? 0.3 : 0) - (inv.activity === 'park_walk' && this.world.conditions().weather && (this.world.conditions().weather as { tempC?: number }).tempC !== undefined && ((this.world.conditions().weather as { tempC: number }).tempC < -12) ? 0.3 : 0);
    const yes = score + (dice('invite:' + inv.intent) - 0.5) * 0.3 > 0.55;
    if (!busy && !yes) reasons.push('not feeling it');
    const name = NAMES[id];
    ev('social', (yes ? 'Said yes to ' : 'Said no to ') + name + ': ' + inv.about + (reasons.length ? ' (' + reasons.join(', ') + ')' : ''), { npc: id, invite: inv.intent, yes });
    this.witness(id, yes ? 'accepted' : 'declined', at, 'Félix ' + (yes ? 'said yes' : 'said no') + ' to ' + inv.about); this.lives.answered(id, yes); // (beta 12: they learn what to expect from him)
    if (yes && inv.activity && inv.date) this.commitments.add({ id: 'task:inv-' + inv.intent.replace(/[^A-Za-z0-9_-]/g, '_'), kind: 'plan', text: inv.about.charAt(0).toUpperCase() + inv.about.slice(1) + ' (with ' + name + ')', to: 'person:' + id, activity: inv.activity, date: inv.date, minute: inv.minute ?? null, source: 'invitation', createdAt: at.toISOString() } as never, at);
    const ob = this.npcs.s.outbox || (this.npcs.s.outbox = []); ob.push({ id: 'out:' + at.getTime().toString(36) + id + 'r', to: id, at: at.toISOString(), text: null, context: name + ' asked you: ' + inv.about + '. You ' + (yes ? 'said yes' : 'said no') + (reasons.length ? ' (' + reasons.join(', ') + ')' : '') + '. Answer them.' }); this.npcs.s.outbox = ob.slice(-10);
    return yes;
  }
  /** (roadmap §29, §80.1) what actually won his workspace, on his timeline as a thought: computed by his architecture,
   *  never picked from a list. Only his inner contents (thoughts, worries, memories, readings, expectations, himself), the
   *  same one not twice within three hours */
  private logThoughts(tr: CycleTrace, at: Date, scene: string): void {
    const inner = new Set(['thought', 'worry', 'memory', 'interpretation', 'expectation', 'self', 'task', 'body']); const recent = this.db.events(new Date(at.getTime() - 3 * 3600e3).toISOString(), new Date(at.getTime() + 60000).toISOString(), 400).filter((e) => e.kind === 'thought').map((e) => e.text);
    for (const it of tr.iterations) { const w = it.winner; if (!w || !inner.has(w.kind)) continue; const LBL: Record<string, string> = { memory: 'Remembered: ', interpretation: 'Thinking about: ', worry: 'Worried: ', expectation: 'Expecting: ', body: 'Felt: ' }; const text = (LBL[w.kind] || '') + w.text.slice(0, 200); if (recent.includes(text)) continue; recent.push(text);
      this.db.event({ at: at.toISOString(), scene, kind: 'thought', place: this.s.place, activity: this.s.activity, text, data: { kind: w.kind, provenance: w.provenance } }); }
  }
  private laptopAt(): string { return (this.db.objects().find((o) => o.id === 'laptop') || { location: 'home' }).location; }

  /* ---------- 2 + 6: time passes (needs drift, the activity feeds them, needs move emotions) ---------- */
  /** which procedure an activity practises (cognition/procedures.ts), if any */
  private procFor(id: string): string | null { return id === 'study' ? 'lab' : id === 'project' || id === 'code' ? 'code' : id === 'cook' ? 'cook' : id === 'shift' ? 'repair' : id === 'hobby' && this.pursuits.s.current === 'electronics' ? 'wiring' : null; }
  private advance(to: Date): void {
    const from = Date.parse(this.s.updatedAt); const h = Math.min(24, Math.max(0, (to.getTime() - from) / 3600e3));
    if (h <= 0) return;
    const a = activity(this.s.activity); const n = { ...this.s.needs };
    if (a && a.id === 'sleep') { n.hunger += DRIFT.hunger * 0.4 * h; }
    else for (const k of NEEDS) if (k !== 'energy') n[k] += (DRIFT[k] + ((a && a.needs[k]) || 0)) * h; // (energy: from his body below, not a drift)
    for (const k of NEEDS) n[k] = round(clamp(n[k]));
    if (a && a.pay) this.fin.earn(this.world.activityPrice(a.id, a.pay) * h, local(to).date); // (beta 11: wages land on payday, every second Friday)
    // (8.1) his body's own course; being sick or worn out costs energy
    { const w = this.weatherNow(); this.body.pass(to, { activity: this.s.activity, outside: !!a && a.tags.includes('outside'), tempC: w ? w.tempC : null, anxiety: this.deps.feelings.state.emotions.anxiety, asleep: !!a && a.id === 'sleep' });
      // (Phase 2: sleep pressure and his body clock; he's asleep only once the pressure lets him, not when he lies down)
      const inBed = !!a && (a.id === 'sleep' || a.id === 'nap'); if (!this.physio.s.lastAt) { this.physio.s.S = a && a.id === 'sleep' ? 0.5 : 0.35; if (a && a.id === 'sleep') this.physio.fallAsleep(new Date(from)); } // (a fresh start: asleep at night means mid-night pressure, not a rested 0.3)
      const wasAsleep = this.physio.s.asleep;
      this.physio.s.heat = inBed && this.lastThermal ? round(clamp((this.lastThermal.sensation - 0.5) / 1.5)) : 0; // (beta 12: a hot room keeps him up and wakes him early)
      this.physio.pass(to, inBed, !!a && a.id === 'nap');
      if (!wasAsleep && this.physio.s.asleep && a && a.id === 'sleep') this.cont.fellAsleep(local(to).date, this.fingerprint()); else if (!this.physio.s.asleep && (() => { const n = this.cont.s.nights[this.cont.s.nights.length - 1]; return !!n && !n.after; })()) this.cont.woke(this.fingerprint()); // (beta 12, §75: what a night keeps)
      { const Lh = local(to).h; if (a && !inBed && a.tags.includes('screen') && (Lh >= 21 || Lh < 3)) this.physio.light(Math.round(h * 60)); }
      { const w1 = this.weatherNow(); const st = this.phone.pass(to, { activity: this.s.activity, atHome: this.s.place === 'home', asleep: this.physio.s.asleep, travelling: !!this.s.travelUntil && Date.parse(this.s.travelUntil) > from, cold: !!w1 && w1.feelsC <= -10 && (!!this.s.travelUntil || (!!a && a.tags.includes('outside'))), withHim: this.house.s.items.phone === 'with-him-or-home' }); // (beta 10: his phone's battery)
        if (st === 'died') { this.db.event({ at: to.toISOString(), scene: sceneAt(to).key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: 'His phone died', data: { phone: 'dead' } }); this.seen.push(this.core.percept({ at: to, kind: 'event', topic: 'phone', text: 'Phone\'s dead', textFr: 'Mon cell est mort', provenance: 'observed', confidence: 1, strength: 0.35, valence: -0.2 })); }
        if (st === 'back') { const n0 = this.phone.flush(); this.db.event({ at: to.toISOString(), scene: sceneAt(to).key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: 'Phone back on' + (n0 ? ': ' + n0 + ' message' + (n0 > 1 ? 's' : '') + ' waiting' : ''), data: { phone: 'back', waiting: n0 } }); } } // (screens late in the evening: light that delays his clock)
      n.energy = this.energyOf(to, this.physio.sleepiness(to));
      { const th = this.thermalNow(to); this.body.s.comfort = round(Math.min(this.body.s.comfort, th.comfort)); this.lastThermal = th; // (beta 11, §24: how warm or cold he is, and what he does about it)
        if (th.response && (!this.s.thermalNote || to.getTime() - Date.parse(this.s.thermalNote) > 4 * 3600e3) && a && a.id !== 'sleep') { this.s.thermalNote = to.toISOString(); this.db.event({ at: to.toISOString(), scene: sceneAt(to).key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: th.response.charAt(0).toUpperCase() + th.response.slice(1) + ' (' + Math.round(th.air) + '°C ' + th.where + ')', data: { thermal: th.sensation } });
          if (/thermostat/.test(th.response) && this.npcs.chars.where('dad', to).place === 'place:home' && dice('thermo:' + local(to).date) < 0.4) this.db.event({ at: new Date(to.getTime() + 20 * 60000).toISOString(), scene: sceneAt(to).key, kind: 'notice', place: this.s.place, activity: this.s.activity, text: 'His dad turned it back down: "on chauffe pas le dehors"', data: { thermostat: 'dad' } }); } } }
    { // (beta 12, Part V §59) the rest of his body's regulation: stress hormone, heart and breath, water
      const ill = this.body.s.illness; const sev = this.body.severity(to); const em1 = this.deps.feelings.state.emotions; const Lh = local(to);
      this.allo.pass(to, Lh.h + Lh.min / 60, { awake: !this.physio.s.asleep, wokeAt: this.physio.s.wokeAt, met: this.lastThermal?.met ?? 1.2, anxiety: em1.anxiety, fear: em1.fear ?? 0, pain: this.painNow(to), illness: sev, inflammatory: !!ill && sev > 0 && ill.kind !== 'ankle' && ill.kind !== 'migraine', heat: Math.max(0, (this.lastThermal?.sensation ?? 0) / 3), fitness: this.skills.level('fitness'), alcohol: this.s.activity === 'pints' || (this.s.recent || []).slice(-2).includes('pints'), debtH: this.physio.s.debt || 0 });
      this.body.s.strain = round(clamp(this.body.s.strain + this.allo.s.load * 0.004 * h)); this.physio.s.stressArousal = round(clamp(this.allo.s.acute * 0.8 + this.allo.s.load * 0.3)); // (allostatic load: wear, and a mind that won't settle at night)
      if (!this.physio.s.asleep && this.intero.s.felt.thirsty >= 0.4 && !(this.s.travelUntil && Date.parse(this.s.travelUntil) > to.getTime()) && !(a && a.tags.includes('outside'))) this.allo.drink(to, 0.4); // (he notices he's thirsty, and there's water: he drinks. Absorbed, he notices late: interoception)
      { const Lb = local(to); const fam = (['mom', 'dad', 'chloe'] as CharacterId[]).map((id) => this.npcs.chars.where(id, to)); const home0 = this.moved() ? 'place:family' : 'place:home'; for (const x of this.biscuit.pass(to, Lb.h, { familyHome: fam.some((w) => w.place === home0 && !w.asleep), familyFree: fam.some((w) => w.place === home0 && !w.asleep && !w.busy), asleepAtNight: Lb.h < 7 || Lb.h >= 23 })) void x; } // (beta 15, §42.1: Biscuit's own needs; the family feeds and walks him too)
      if (this.physio.s.asleep && !this.s.lived['semantic:' + local(to).date]) { this.s.lived['semantic:' + local(to).date] = to.toISOString(); const since = new Date(to.getTime() - 24 * 3600e3).toISOString(); const eps = this.db.events(since, to.toISOString(), 3000).filter((e) => e.kind === 'activity').map((e) => { const L0 = local(new Date(e.at)); return { at: e.at, wd: L0.wd, hour: L0.h, place: e.place, activity: e.activity, people: [] as string[] }; }); const wx = this.world.store.all('event').filter((e) => e.props.kind === 'disruption' && Date.parse(String(e.props.startsAt || 0)) > to.getTime() - 864e5).map((e) => ({ what: String(e.props.what), cold: (this.weatherNow()?.tempC ?? 0) < -15 })); for (const f of this.semantic.extract(eps, wx, to, (act, pl) => (activity(act)?.doing || act).replace(/\byour\b/g, 'his') + (pl && pl !== 'home' ? '' : ''))) transition({ at: to.toISOString(), subsystem: 'mind', entity: 'person:felix', change: 'knows', cause: f.text }); } // (beta 16, §66/§66.2: what repeated days add up to, extracted in sleep)
      if (this.physio.s.asleep && this.dayEps.length) { for (const e of this.dayEps) this.plast.coactivate(to, 0.25, [['place:' + e.place, 1], ...e.people.map((p0) => ['person:' + p0, 0.9] as [string, number]), ...e.tags.slice(0, 3).map((t0) => ['topic:' + t0, 0.6] as [string, number])], { salience: Math.min(1, e.importance * 1.2), rate: 1 }); this.dayEps = []; } // (§63: the day's memories replayed into the graph, the important ones tagged strongest)
      if (this.physio.s.asleep) { const r = this.plast.sleep(h); if (r.replayed) transition({ at: to.toISOString(), subsystem: 'mind', entity: 'person:felix', change: 'replay', cause: r.replayed + ' connections replayed, ' + r.pruned + ' pruned' }); } }
    this.s.needs = n; this.s.updatedAt = to.toISOString();
    // (Phase 2, §60) what he feels of his body: the estimate he acts on; what stands out comes to mind
    const em0 = this.deps.feelings.state.emotions; const awake = !this.physio.s.asleep;
    let salient0 = 0; const truth0 = this.bodyTruth(to);
    for (const sig of this.intero.update(to, h, truth0, this.intero.attentionFor(this.s.activity, em0.anxiety), local(to).h + local(to).min / 60, awake)) { this.seen.push(this.core.percept({ at: to, kind: 'body', topic: 'body', text: sig.text, textFr: sig.textFr, provenance: 'interoceptive', confidence: 0.85, strength: sig.strength, valence: sig.valence })); salient0 = Math.max(salient0, sig.strength); if (sig.strength >= 0.5) this.s.pending = [...(this.s.pending || []).filter((p0) => p0.cause !== 'body'), { at: to.toISOString(), cause: 'body' as PointCause, detail: sig.text.slice(0, 60) }].slice(-5); if (sig.strength >= 0.5) this.s.next = null; } // (beta 12, §76: a strong body signal calls for a decision now)
    if (awake) this.intero.learnAttention(this.s.activity, truth0, h); // (beta 12: lost track of his body during this before? he checks in more next time)
    // needs move feelings: tiredness is felt sleepiness, not a separate count
    const w = Math.min(1, h); const d: EmotionDelta = {}; const felt = this.intero.s.felt;
    if (awake) d.fatigue = (felt.sleepy * 0.85 - em0.fatigue) * 0.5 * w;
    if (felt.hungry > 0.7) d.irritation = 0.05 * w;
    { const dh = this.allo.dehydration(); if (dh > 0) { d.fatigue = (d.fatigue || 0) + dh * 0.05 * w; d.irritation = (d.irritation || 0) + dh * 0.04 * w; } // (beta 12: mild dehydration: a little more tired and irritable)
      const explained = (this.lastThermal?.met ?? 1.2) >= 1.6 || this.physio.s.caffeine > 150 || this.s.activity === 'workout'; const mis = awake ? this.affect.misattribute(felt.heart || 0, explained, em0.anxiety) : 0; if (mis > 0) d.anxiety = (d.anxiety || 0) + mis * w; // (§61: a racing heart he can't explain reads as nerves)
      const md = this.mods(to); const here = this.s.place; const withMe = this.peopleHere(to);
      this.affect.update(to, h, { felt, mood: this.deps.feelings.state.mood.valence, activation: Math.max(-1, Math.min(1, (this.deps.feelings.state.mood.arousal - 0.3) * 1.5)), cues: [{ id: 'place:' + here, weight: here === 'home' ? 0.4 : 1 }, ...withMe.map((id) => ({ id: 'person:' + id, weight: 0.8 }))], learnRate: md.emoLearn ?? 1, awake });
      if (awake) { const a1 = activity(this.s.activity); const demand = !a1 ? 0.3 : a1.tags.includes('study') || a1.tags.includes('work') || a1.tags.includes('obligation') ? 0.75 : a1.tags.includes('training') || a1.tags.includes('social') ? 0.5 : a1.tags.includes('screen') ? 0.35 : a1.tags.includes('rest') ? 0.1 : 0.3;
        this.net.step(h * 60, { demand, arousal: this.affect.s.arousal, sleepy: felt.sleepy, salience: Math.min(1, salient0 + this.allo.s.acute * 0.5) }); // (§62: which network leads, from their dynamics)
        const emx = this.deps.feelings.state.emotions as unknown as Record<string, number>; const worst = Regulation.worst(emx); // (§61: what he does with a feeling)
        if (worst) { const trust = withMe.length ? withMe.reduce((s0, id) => s0 + ((CHARACTER_IDS as string[]).includes(id) ? this.npcs.chars.s[id as CharacterId].trust : this.pop.s.rel[id]?.close ?? 0.3), 0) / withMe.length : 1;
          const st = this.reg.choose({ worst: worst[1], control: this.mind.s.control, alertness: 1 - felt.sleepy, withPeople: withMe.length, trust, alone: !withMe.length }); const r = this.reg.apply(st, worst, h, to);
          for (const [k, v] of Object.entries(r.delta)) (d as Record<string, number>)[k] = ((d as Record<string, number>)[k] || 0) + v; if (r.arousal) this.allo.s.acute = round(clamp(this.allo.s.acute + r.arousal * 0.08 * Math.min(1, h))); this.distractPull = r.pull; }
        if (Regulation.mixed(emx)) this.reg.s.mixed++;
        const ppl = withMe.map((id) => (CHARACTER_IDS as string[]).includes(id) ? { mood: this.npcs.chars.s[id as CharacterId].mood, closeness: this.npcs.chars.s[id as CharacterId].closeness } : { mood: this.pop.s.lives[id]?.mood ?? 0.6, closeness: this.pop.s.rel[id]?.close ?? 0.3 });
        for (const [k, v] of Object.entries(Regulation.contagion(ppl, h))) (d as Record<string, number>)[k] = ((d as Record<string, number>)[k] || 0) + v; } // (§61: their mood rubs off on him)
      this.rpe = Math.round(this.rpe * Math.pow(0.5, h / 2) * 1000) / 1000;
      if (awake) { const top = Object.entries(em0).filter(([k]) => k !== 'fatigue').sort((x, y) => (y[1] as number) - (x[1] as number))[0] as [string, number] | undefined; const L1 = local(to); const part = L1.h < 6 ? 'night' : L1.h < 12 ? 'morning' : L1.h < 18 ? 'afternoon' : 'evening';
        const act: Array<[string, number]> = [['place:' + here, 1], ['act:' + this.s.activity, 1], ['time:' + part, 0.4], ...withMe.map((id) => ['person:' + id, 0.8] as [string, number])]; if (top && top[1] > 0.3) act.push(['feel:' + top[0], top[1]]); for (const c of ['pain', 'hungry', 'thirsty', 'cold', 'hot'] as Channel[]) if ((felt[c] || 0) >= 0.45) act.push(['body:' + c, felt[c]]);
        this.plast.coactivate(to, h, act, { salience: Math.min(1, (top ? top[1] : 0) * 0.6 + Math.abs(this.affect.s.valence) * 0.5), rate: md.emoLearn ?? 1 }); } }
        if (awake && !(this.deps.ablate || []).includes('senses') && (!this.s.lived['senses'] || to.getTime() - Date.parse(this.s.lived['senses']) > 40 * 60000)) { this.s.lived['senses'] = to.toISOString(); const a2 = activity(this.s.activity); const cnd = this.world.conditions(); const w2 = this.weatherNow(); const travelling = !!this.s.travelUntil && Date.parse(this.s.travelUntil) > to.getTime(); // (beta 16, §65.1: what reaches his ears and nose)
          for (const se of senses({ place: this.s.place, hour: local(to).h, snowing: !!w2 && w2.code >= 71 && w2.code <= 77, snowCm: cnd.snowCm || 0, rain: !!w2 && w2.code >= 51 && w2.code <= 67, activity: travelling ? 'travel' : this.s.activity, outside: travelling || (!!a2 && a2.tags.includes('outside')), key: to.toISOString().slice(0, 16), biscuitHome: this.biscuit.alive() && !this.moved() })) {
            const strength = integrate(se.strength, !!se.sight); this.seen.push(this.core.percept({ at: to, kind: 'event', topic: 'day', text: (se.channel === 'smell' ? '(smell) ' : '(sound) ') + se.text, textFr: se.textFr, provenance: 'observed', confidence: 0.9, strength, valence: se.valence }));
            if (se.channel === 'smell') { this.plast.coactivate(to, 0.25, [['smell:' + se.source, 1], ['place:' + this.s.place, 0.8], ...this.peopleHere(to).map((p0) => ['person:' + p0, 0.8] as [string, number])], { salience: 0.4, rate: 1 }); const as0 = this.plast.associates(['smell:' + se.source], 'person:', 1)[0]; const pid = as0 ? as0.id.slice(7) : ''; if (as0 && as0.w >= 0.3 && !this.peopleHere(to).includes(pid)) this.seen.push(this.core.percept({ at: to, kind: 'thought', topic: 'friends', text: se.text.replace(/^./, (c) => c.toLowerCase()) + ': it makes him think of ' + ((CHARACTER_IDS as string[]).includes(pid) ? display(pid as CharacterId) : pid), provenance: 'inferred', confidence: 0.8, strength: 0.3, valence: 0.15, people: [pid] })); } } } // (smells bring people and moments back: Herz 2004)
        if (awake) { const here = this.s.place; const withMe = this.peopleHere(to); const last = this.s.lived['assoc-thought']; const as = this.plast.associates(['place:' + here], 'person:', 1)[0]; const pid = as ? as.id.slice(7) : ''; // (§63: a place that brings someone to mind, by what happened there with them)
          if (as && as.w >= 0.3 && !withMe.includes(pid) && (!last || to.getTime() - Date.parse(last) > 3 * 3600e3)) { this.s.lived['assoc-thought'] = to.toISOString(); const nm = (CHARACTER_IDS as string[]).includes(pid) ? display(pid as CharacterId) : (PEOPLE_DEFS.find((x) => x.id === pid)?.name.split(' ')[0] || pid); this.seen.push(this.core.percept({ at: to, kind: 'social', topic: 'friends', text: 'Being here makes me think of ' + nm, textFr: 'Être ici me fait penser à ' + nm, provenance: 'inferred', confidence: 0.8, strength: Math.min(0.5, 0.2 + as.w * 0.5), valence: this.affect.value('person:' + pid) * 0.5, people: [pid] })); } }
    { const sick = this.body.severity(to); if (sick > 0.2) { d.fatigue = (d.fatigue || 0) + sick * 0.08 * w; d.sadness = (d.sadness || 0) + sick * 0.03 * w; } if (this.body.s.comfort < 0.5) d.irritation = (d.irritation || 0) + (0.5 - this.body.s.comfort) * 0.1 * w; } // (8.1: feeling sick, cold, sore)
    if (n.social < 0.3) d.loneliness = (0.3 - n.social) * 0.3 * w; else if (n.social > 0.6) d.loneliness = -0.04 * w;
    if (n.fun < 0.3) d.boredom = (0.3 - n.fun) * 0.35 * w; else if (n.fun > 0.6) d.boredom = -0.04 * w;
    let st = relax(this.deps.feelings.state, to, local(to).h);
    if (Object.keys(d).length) st = impulse(st, d, { why: 'how his body and his day feel', now: to, weight: 0.8 });
    this.deps.feelings.save(st);
    this.welfare.observe(st.emotions, to, h); // (E0.2: sustained distress is watched; while flagged, new negative pushes are halved)
    const em = this.deps.feelings.state.emotions;
    this.core.passTime(h, to);
    this.mind.passTime(h, { sleeping: this.physio.s.asleep, stress: em.anxiety, fatigue: Math.max(em.fatigue, 1 - n.energy) });
  }
  /** (Phase 2) for the clock: when he'd wake on his own (in bed), or get sleepy enough for bed (up) */
  private sleepTimes(): { wakeAt: string | null; sleepyAt: string | null } {
    const now = new Date(this.s.updatedAt); if (this.s.activity !== 'sleep') { const t = this.physio.sleepyAt(now, 0.7); return { wakeAt: null, sleepyAt: t ? t.toISOString() : null }; }
    if (this.physio.s.asleep) { const since = this.physio.s.onsetAt ? (now.getTime() - Date.parse(this.physio.s.onsetAt)) / 60000 : 0; return { wakeAt: this.physio.naturalWake(now, Math.max(0, 90 - since)).toISOString(), sleepyAt: null }; }
    const on = this.physio.onsetIfBed(now) || new Date(now.getTime() + 6 * 3600e3); const P = new Physiology({ ...this.physio.s, S: Physiology.evolve(this.physio.s.S, (on.getTime() - now.getTime()) / 3600e3, false), asleep: true });
    return { wakeAt: P.naturalWake(on).toISOString(), sleepyAt: null };
  }
  /** an obligation that starts within `min` minutes (and where), so he doesn't wander off right before it */
  private dutySoon(now: Date, min: number): { id: string; place: string } | null {
    for (let m = 5; m <= min; m += 5) { const t = new Date(now.getTime() + m * 60000); const L = local(t); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const a = ACTIVITIES.find((x) => x.tags.includes('obligation') && x.when && x.when(wd, L.h * 60 + L.min, L.date)); if (a && a.id !== this.s.activity) return { id: a.id, place: a.places[0] }; }
    return null;
  }
  /** (Phase 2) does he have class or a shift early tomorrow (before 10:30)? — what a 19-year-old weighs at bedtime */
  private earlyTomorrow(now: Date): boolean {
    const L = local(new Date(now.getTime() + (local(now).h >= 12 ? 864e5 : 0))); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay();
    for (let m = 6 * 60; m <= 10 * 60 + 30; m += 15) if (ACTIVITIES.some((a) => a.tags.includes('obligation') && a.when && a.when(wd, m, L.date))) return true;
    return this.commitments.open().some((c) => c.kind === 'obligation' && c.date === L.date && c.minute !== null && c.minute <= 10 * 60 + 30);
  }
  /** (Phase 2) his physical energy: alertness from the two-process model, less exertion and being sick */
  private energyOf(at: Date, sleepiness: number): number { const meds = this.s.medsUntil && Date.parse(this.s.medsUntil) > at.getTime() ? 0.7 : 1; return round(clamp(1 - sleepiness * 0.9 - this.body.s.exertion * 0.25 - this.body.severity(at) * 0.35 * meds)); } // (cold medicine takes the edge off: it doesn't cure)
  /** (beta 9) the weather now: the live reading when there is one, otherwise the world's own (world/weather.ts) */
  weatherNow(): Weather | null { const live = this.deps.weather(); if (live) return live; const c = this.world.conditions(); return c.weather ? { place: 'Montréal', now: c.weather.now, tempC: c.weather.tempC, feelsC: c.weather.feelsC, code: c.weather.code, tomorrow: '', date: '' } : null; }
  /** (beta 11) the thermal state right now */
  lastThermal: Thermal | null = null;
  thermalNow(at: Date): Thermal { const a = activity(this.s.activity); const w = this.weatherNow(); const travelling = !!this.s.travelUntil && Date.parse(this.s.travelUntil) > at.getTime(); const L = local(at);
    return thermal({ outdoors: !!a && a.tags.includes('outside') && !travelling, travelling, metro: travelling && dice('metro-trip:' + this.s.travelStart) < 0.7, place: this.s.place, activity: this.s.activity, hour: L.h, outsideC: w ? w.tempC : null, feelsC: w ? w.feelsC : null, tuque: this.house.s.items.tuque === 'with-him-or-home', mitts: this.house.s.items.mitts === 'with-him-or-home', winter: [11, 12, 1, 2, 3].includes(L.m), dayHigh: Math.max(w ? w.tempC : -99, ((this.world.conditions() as unknown as { wx?: { today?: { hi: number } } }).wx?.today?.hi) ?? -99), humidex: this.world.conditions().humidex ?? null, fan: !!this.house.s.fan, ownPlace: this.moved(), month: L.m }); }
  /** (beta 12, §75) the state that matters, as numbers 0–1 (fast: feelings, needs, body; slow: relationships, beliefs, learned values, the graph) */
  fingerprint(): Record<string, number> {
    const f: Record<string, number> = {}; const r = (n: number): number => Math.round(n * 10000) / 10000; const st = this.deps.feelings.state;
    for (const [k, v] of Object.entries(st.emotions)) f['fast.emo.' + k] = r(v as number); for (const k of NEEDS) f['fast.need.' + k] = r(this.s.needs[k]);
    f['fast.body.S'] = r(this.physio.s.S); f['fast.body.debt'] = r(Math.min(1, (this.physio.s.debt || 0) / 20)); f['fast.body.acute'] = r(this.allo.s.acute); f['fast.affect.v'] = r((this.affect.s.valence + 1) / 2);
    f['slow.body.phase'] = r((this.physio.s.phase - 17) / 5); f['slow.body.load'] = r(this.allo.s.load); f['slow.money'] = r(Math.max(0, Math.min(1, this.s.money / 2000)));
    for (const id of CHARACTER_IDS) { const c = this.npcs.chars.s[id]; f['slow.rel.' + id + '.close'] = r(c.closeness); f['slow.rel.' + id + '.trust'] = r(c.trust); for (const b of ['reliable', 'cares', 'around'] as const) f['slow.mind.' + id + '.' + b] = r(this.minds.belief(id, b)); }
    for (const [k, x] of Object.entries(this.affect.s.values).sort((a, b) => b[1].n - a[1].n).slice(0, 20)) f['slow.value.' + k] = r((x.v + 1) / 2);
    for (const [k, w] of Object.entries(this.plast.s.w).sort((a, b) => b[1] - a[1]).slice(0, 30)) f['slow.edge.' + k] = r(w);
    for (const id of ['programming', 'pc_repair', 'rocket_league', 'fitness', 'cooking', 'studying'] as const) f['slow.skill.' + id] = r(this.skills.level(id));
    f['slow.intents.pending'] = r(Math.min(1, this.intents.s.items.filter((i) => i.status === 'pending').length / 5)); return f;
  }
  /** (beta 15, §34/§46.1) reputation, from what people actually think vs what he thinks they think */
  repView(): Record<string, unknown> { const act = (id: string): number | null => (CHARACTER_IDS as string[]).includes(id) ? this.minds.belief(id as CharacterId, 'cares') : null; const groups = Object.fromEntries((Object.keys(GROUPS) as Group[]).map((g) => [g, Reputation.actual(g, act, g === 'neighbourhood' ? Object.values(this.pop.s.rel).map((r0) => r0.liking).filter((x) => typeof x === 'number') : [])])) as Record<Group, number | null>; return this.rep.view(act, groups); }
  /** (beta 12, Part V) who's with him right now (his activity's company, and anyone in his life at the same place, awake) */
  private peopleHere(at: Date): string[] {
    const a = activity(this.s.activity); const out = new Set<string>(); if (a && a.with && a.with !== 'family' && a.with !== 'friend') out.add(a.with); if (a && a.with === 'friend' && this.s.withFriend) out.add(this.s.withFriend);
    if (this.s.place !== 'away') for (const id of CHARACTER_IDS) { const w = this.npcs.chars.where(id, at); if (w.place === 'place:' + this.s.place && !w.asleep) out.add(id); }
    { const sp = this.s.special; if (sp && specialGuest(sp, at) && (this.s.place === 'home' || specialStepAt(sp, at))) out.add(sp.with); } /* (beta 22: she's with him) */
    if (this.s.activity === 'date') { const p = this.romance.partner(); if (p) out.add(p.id); } /* (beta 28: on a planned date, his partner is there) */
    return [...out];
  }
  /** (beta 12, §63) the context a habit is cued by: time of day and place */
  private habitCue(at: Date, placeId: string): string { const h = local(at).h; return (h < 6 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening') + '@' + placeId; }
  /** (beta 12, §24) a heat wave in the world right now */
  heatWave(): boolean { return !!this.world.conditions().heat; }
  /** (views) his body's true signals now */
  bodyNow(at: Date): Record<Channel, number> { return this.bodyTruth(at); }
  /** (§60) his body's true signals, for interoception */
  private bodyTruth(at: Date): Record<Channel, number> { const w = this.weatherNow(); return { sleepy: this.physio.sleepiness(at), hungry: round(clamp(1 - this.s.needs.hunger)), sore: round(this.body.s.soreness), cold: round(clamp(Math.max(w && w.tempC !== null && w.tempC < 0 ? 0.9 - this.body.s.comfort : 0, this.lastThermal ? -this.lastThermal.sensation / 3 : 0))), pain: round(Math.max(this.painNow(at), this.allo.dehydration() * 0.4)), /* (beta 12: a dehydration headache) */ heart: round(clamp((this.allo.s.hr - (74 - this.skills.level('fitness') * 18)) / 60)), breath: round(clamp((this.allo.s.rr - 14) / 14)), thirsty: this.allo.thirst(), hot: round(clamp(this.lastThermal ? this.lastThermal.sensation / 3 : 0)) }; }
  /** (beta 10) pain: a sprained ankle (worse when he's walking), a migraine */
  private painNow(at: Date): number { const ill = this.body.s.illness; const sev = this.body.severity(at); if (!ill || !sev) return 0; const walking = !!this.s.travelUntil && Date.parse(this.s.travelUntil) > at.getTime(); return round(clamp(ill.kind === 'ankle' ? sev * (walking ? 1.6 : 0.7) : ill.kind === 'migraine' ? sev * 1.1 : 0)); }
  /** (§62) how his body is changing how his mind works right now */
  mods(at: Date): Modulators { const m = modulators(this.physio.alertness(at), this.body.severity(at), { stress: Math.min(1, this.allo.s.acute * 1.6), arousal: this.affect.s.arousal }); return { ...m, mode: this.net.s.lastAt ? this.net.s.mode : m.mode, emoLearn: Math.round((m.emoLearn ?? 1) * (1 + Math.abs(this.rpe) * 0.5) * 1000) / 1000 }; } // (beta 12: the network state from its dynamics once they run; a surprise, good or bad, speeds learning) // (beta 12, §62: the stress hormone and core arousal too)
  /** (§60) his needs as he feels them (what his choices read): sleepiness and hunger are his estimates, not the truth */
  private feltNeeds(at: Date): Needs { const f = this.intero.s.felt; return { ...this.s.needs, energy: this.energyOf(at, f.sleepy), hunger: round(clamp(1 - f.hungry)) }; }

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
      const e = this.world.get(st.entity); if (e) { known[st.entity] = { seen: o.at.toISOString(), state: visibleState(e) }; for (const id of this.withHim(o)) this.tom.saw(id, st.entity, visibleState(e), o.at); } // (§46.1: whoever was there with him, he assumes saw it too)
      ev('noticed', st.text, { experience: id, ref: st.ref, entity: st.entity });
      this.seen.push(this.core.percept({ at: o.at, kind: 'event', topic: 'day', text: st.text, provenance: 'observed', confidence: round(p.clarity), strength: round(st.salience * 0.5), ref: id }));
      if (st.salience >= 0.8) this.remember(o.at, 'daily', st.text, [], 0.3, {}, ['world', 'noticed'], undefined, id);
      // (10.2) seeing it answers what he wondered about it; a closure with no reason given makes him wonder
      for (const q of this.questions.open()) if (q.about.kind === 'world' && q.about.entity === st.entity) this.questions.resolve(q.id, o.at, st.text, 'checked');
      if (e && e.type === 'place' && e.props.status === 'closed' && !e.props.sign) this.questions.ask({ id: 'q-' + id, text: 'What\'s going on at ' + e.name.replace(/ \(.*\)$/, '') + '?', topic: 'day', about: { kind: 'world', ref: 'world:' + st.entity + ':' + o.at.toISOString().slice(0, 10), entity: st.entity }, stakes: ['place:gaby', 'place:shop', 'place:dawson', 'place:dep'].includes(st.entity) ? 0.5 : 0.3, uncertainty: 0.8, createdAt: o.at.toISOString() });
    }
  }
  /** (beta 37) what people know travels between them, the way it does: friends and family pass on what they saw or
   *  heard when they talk (likelier the closer they are), and what's public across the city (the metro, the weather,
   *  festivals, big venues, city events) reaches everyone in Montréal through the news and their phones, whatever their
   *  neighbourhood. Each knows it as told or heard, with who from: never more than someone could plausibly have heard */
  private shareKnowledge(at: Date): void {
    const C = this.npcs.chars; const date = local(at).date; if (this.s.lived['share:' + date]) return; this.s.lived['share:' + date] = at.toISOString(); const rel = this.lives.s.rel as Record<string, number>; const d = (k: string): number => dice('share:' + k + ':' + date);
    for (const [pair, close] of Object.entries(rel)) { const [a, b] = pair.split('|') as [CharacterId, CharacterId]; if (!C.s[a] || !C.s[b]) continue;
      for (const [from, to] of [[a, b], [b, a]] as Array<[CharacterId, CharacterId]>) { if (d(from + '>' + to) > 0.25 + close * 0.6) continue; /* (did they talk today: closer, more often) */
        const fresh = Object.entries(C.s[from].knows).filter(([k, v]) => v.how !== 'grew-up' && at.getTime() - Date.parse(v.since) < 5 * 864e5 && at.getTime() > Date.parse(v.since) && !C.s[to].knows[k]) /* (only what they knew before today: one step a day, not a chain in one moment) */.sort((x, y) => (x[1].since < y[1].since ? 1 : -1)).slice(0, 1 + Math.floor(d('n' + from + to) * 3));
        for (const [k, v] of fresh) C.learn(to, k, { since: at.toISOString(), how: 'told', by: 'person:' + from, ref: v.ref, state: v.state }); } }
    const pub = this.world.store.all('event').filter((e) => e.props.status === 'active' && at.getTime() - Date.parse(e.updatedAt) < 3 * 864e5 && (['disruption', 'festival', 'civic', 'strike', 'weather'].includes(String(e.props.kind)) || /^(place:(old_port|parc_jean_drapeau|bell_centre|forum)|line:|station:)/.test(String(e.props.place || ''))));
    for (const e of pub) for (const id of CHARACTER_IDS) if (!C.s[id].knows[e.id] && d('news:' + id + e.id) < 0.7) C.learn(id, e.id, { since: at.toISOString(), how: 'heard', ref: e.id, state: { what: e.name } });
  }
  /** (5.2) the other people perceive the world too, from where THEY are (the same rule): what each knows is theirs */
  private charactersPerceive(rows: HistoryRow[], at: Date): void {
    const env = this.world.conditions(); const C = this.npcs.chars;
    for (const id of CHARACTER_IDS) {
      const w = C.where(id, at); if (!w.place) continue; const wp = this.world.get(w.place); if (!wp || !Array.isArray(wp.props.coord)) continue; // (somewhere outside the modelled world: nothing of Verdun reaches them)
      const o: Observer = { at, place: w.place, coord: wp.props.coord as [number, number], asleep: !!w.asleep, indoors: wp.props.kind !== 'park', dark: !!env.dark, moving: null, attention: 0.5 };
      const known: Known = Object.fromEntries(Object.entries(C.s[id].knows).map(([k, v]) => [k, { seen: v.since, state: v.state }]));
      const base = this.knownWorld(at); for (const k of Object.keys(base)) if (!known[k]) known[k] = base[k]; // (what they grew up with: the world as it was authored, like him)
      for (const h of rows) {
        const st = changeStimulus(this.world, h, known); if (!st) continue; const p = could(o, st); if (!notices(o, st, p, id)) continue;
        const e = this.world.get(st.entity); if (e) C.learn(id, st.entity, { since: at.toISOString(), how: 'saw', ref: st.ref || undefined, state: visibleState(e), observer: { place: o.place, asleep: o.asleep, indoors: o.indoors, dark: o.dark, why: p.why } });
      }
    }
  }
  /** who is with him, awake, where he is (what he can see for himself: not what they know) */
  private withHim(o: Observer): CharacterId[] {
    if (o.asleep || !o.place) return []; return CHARACTER_IDS.filter((id) => { const w = this.npcs.chars.where(id, o.at); return w.place === o.place && !w.asleep; });
  }
  /** (5.2, §46.1) when he's with someone, he tells them what he noticed lately (the last two days) that he thinks they
   *  don't know or have wrong, from his own model of them (social/tom.ts), never from what they really know. A picture
   *  of theirs he thinks is out of date comes to mind first */
  private tellAbout(ids: CharacterId[], at: Date): void {
    const partner = this.romance.partner(); const close = ids.some((id) => (partner && partner.id === id) || id === 'jay'); /* (beta 37: his girlfriend and his best friend hear more of his days: the smaller things too, from the last few days) */
    const xs = this.db.experiences({ fromIso: new Date(at.getTime() - (close ? 4 : 2) * 864e5).toISOString(), toIso: at.toISOString(), limit: 80 }).filter((x) => x.mode === 'perceived' && x.data && x.data.entity && Number(x.data.salience) >= (close ? 0.3 : 0.5));
    const seenE = new Set<string>(); const facts = xs.map((x) => { const e = this.world.get(String(x.data!.entity)); if (!e || seenE.has(e.id)) return null; seenE.add(e.id); return { entity: e.id, name: e.name.replace(/ \(.*\)$/, ''), state: (this.s.known && this.s.known[e.id] ? this.s.known[e.id].state : visibleState(e)), ref: x.id }; }).filter((f): f is { entity: string; name: string; state: Record<string, unknown>; ref: string } => !!f);
    for (const id of ids) {
      const tell = facts.filter((f) => this.tom.believes(id, f.entity, f.state).answer !== 'knows'); if (!tell.length) continue;
      for (const f of tell) { const b = this.tom.believes(id, f.entity, f.state); if (b.answer === 'outdated') { const was = b.state && b.state.status === 'closed' ? 'closed' : 'open'; this.seen.push(this.core.percept({ at, kind: 'inner', topic: 'friends', text: (id === 'mom' ? 'Mom' : id === 'dad' ? 'Dad' : id === 'chloe' ? 'Chloé' : NAMES[id as NpcId]) + ' probably still thinks ' + f.name + ' is ' + was, provenance: 'inferred', confidence: round(b.confidence), strength: 0.3, people: [id] })); } }
      this.npcs.chars.toldBy(id, at, tell); for (const f of tell) this.tom.told(id, f.entity, f.state, at);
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
      this.charactersPerceive(rows, sc.start);
    } catch (e) { log('perception: ' + (e as Error).message); }
  }

  /** minutes from one place to another (the world's route; the old area table if the world doesn't know one of them) */
  private minutes(from: string, to: string, at: Date): number {
    if (from === to || from === 'away' || to === 'away') return 0; /* (out of town: leaving and coming back are their own steps: tripStep) */ const pace = 1 + (this.body.s.illness?.kind === 'ankle' && this.body.severity(at) > 0 ? 0.35 : 0) + Math.max(0, this.body.s.soreness - 0.4) * 0.25; /* (beta 12, §59: limping, or legs killing him: slower on foot) */ const r = this.world.route('place:' + from, 'place:' + to, at); if (r) return Math.round(r.minutes * pace);
    const a = place(from), b = place(to); return a && b ? travelMinutes(a.area, b.area) : 30;
  }
  /** open then? (the world's hours, season and status; the place's own rule if the world doesn't know it) */
  private openAt(id: string, at: Date, wd: number, min: number): boolean { return this.world.get('place:' + id) ? this.world.isOpen('place:' + id, at) : !!place(id) && place(id)!.open(wd, min); }

  /* ---------- 3: what he could do right now, scored ---------- */
  /** (§21) has he moved out? From July 1 of a signed lease, LIFE's "home" is his apartment, and his parents' duplex is "family" */
  moved(): boolean { return this.career.s.home.kind === 'apartment'; }
  /** where each thing can happen, given where he lives: the basement washer and suppers at home only while he lives there;
   *  after, the laundromat, and supper at his parents' on Sundays (or when they've planned one) */
  private placeFilter(id: string, wd: number, where: string[]): string[] {
    const m = this.moved(); return where.filter((p) => {
      if (p === 'family') { const pl = this.core.s.plan.family_supper; return m && (id !== 'family_supper' || wd === 0 || (!!pl && Date.parse(pl.until) > Date.parse(this.s.updatedAt))); }
      if (id === 'date') { const c = this.commitments.open().find((c0) => c0.id.startsWith('task:date-') && c0.id.includes('@')); if (c) return p === c.id.split('@')[1]; } // (beta 15: where they decided to go)
      if (id === 'family_outing') { const c = this.commitments.open().find((c0) => c0.id.startsWith('task:trad-') && c0.activity === 'family_outing'); const where = c ? (TRADITIONS.find((t) => c.id.startsWith('task:trad-' + t.id + '-'))?.where || 'home') : 'home'; const w2 = where === 'home' && m ? 'family' : where; return p === w2; } // (beta 15: where the family tradition happens)
      if (id === 'hobby') { const h = this.pursuits.hobby() || (this.pursuits.s.curious ? HOBBIES.find((x) => x.id === this.pursuits.s.curious!.id) || null : null); return !!h && p === h.place; } // (beta 15: where his hobby happens)
      if (p === 'laundromat' && id === 'laundry') return m;
      if (p === 'home' && m && (id === 'family_supper' || id === 'laundry')) return false;
      return true; });
  }
  options(now: Date): Option[] {
    const L = local(now); const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const min = L.h * 60 + L.min;
    const e = this.deps.feelings.state.emotions; const n = this.feltNeeds(now); const here = place(this.s.place) || PLACES[0]; // (§60: his needs as he feels them)
    const sleepy = this.intero.s.felt.sleepy; const earlyT = this.earlyTomorrow(now); const soonDuty = this.dutySoon(now, 50);
    const stopped = this.deeds.recent(40).filter((d) => ['interrupted', 'abandoned'].includes(d.status) && d.endedAt && now.getTime() - Date.parse(d.endedAt) < 36 * 3600e3).map((d) => d.what); // (beta 10: what he dropped lately)
    const weather = this.weatherNow(); const bad = !!weather && (weather.code >= 51 || weather.feelsC < -12);
    const env = this.world.conditions(); // (the world's recorded environment: dark, snow on the ground, the season)
    const laptop = this.laptopAt(); const out: Option[] = []; const plans = this.plans(now);
    const love = (id: string): number => this.pursuits.love(id); // (beta 15: his interests as they are now, not as his profile froze them)
    let sc0 = 0;
    const shaken = this.nightmarePull(now);
    const emo0 = this.deps.feelings.state.emotions; const sits = situationsOf({ anxiety: emo0.anxiety, fatigue: Math.max(emo0.fatigue, 1 - this.s.needs.energy), loneliness: emo0.loneliness, boredom: emo0.boredom }, L.h);
    const lessons = this.counterfactuals.items.filter((c) => c.lesson && Date.parse(c.lesson.until) > now.getTime());
    const expectingMsg = Object.values(this.core.s.expecting || {}).some((e) => now.getTime() - Date.parse(e.at) < ANTICIPATION_MIN * 60000);
    for (const a of ACTIVITIES) {
      sc0 = 0;
      // (5.4) an obligation he took on (an extra shift Karim asked him to cover): it happens when it's due, even outside the usual hours
      const owed = this.commitments.open().find((c) => c.kind === 'obligation' && c.activity === a.id && c.date === L.date && c.minute !== null && min >= c.minute - 15 && min < c.minute + (c.durationMin || 180));
      const early = !owed && a.id === this.s.activity && a.tags.includes('obligation') && !!a.when && !a.when(wd, min, L.date) && [5, 10, 15, 20].some((dm) => a.when!(new Date(now.getTime() + dm * 60000).getDay() === now.getDay() ? wd : (wd + 1) % 7, (min + dm) % 1440, L.date)); // (beta 5: there a little early for his shift or class: he waits for it, he doesn't leave)
      const atWork = a.id === 'internship' && !!this.career.working(L.date, wd) && min >= 8 * 60 + 30 && min < 17 * 60; // (beta 11: his internship's weekdays)
      const onTrip = a.id.startsWith('trip_') && this.s.place === 'away'; // (beta 11: away, the trip's own activities)
      if (owed) sc0 += 3; else if (early) sc0 += 3; else if (atWork) sc0 += 3; else if (onTrip) sc0 += a.id === 'trip_do' && min >= 9 * 60 && min < 22 * 60 && (this.s.trip?.n ?? 0) < (this.travel.s.trips.find((t) => t.id === this.s.trip?.id)?.doThere.length || 0) ? 2.2 : 0.5; /* (what they came for, in the daytime) */ else if (a.when && !a.when(wd, min, L.date)) continue;
      // where: here if possible, else the nearest open place
      const where = this.placeFilter(a.id, wd, this.s.place === 'away' ? (a.places.includes('away') || a.places.includes('anywhere') || ['sleep', 'nap', 'shower'].includes(a.id) ? ['away'] : []) : a.places.includes('anywhere') ? [here.id] : a.id === 'internship' ? [this.career.working(L.date, wd)?.place || 'agency'] : a.id === 'interview' ? [this.career.s.apps.find((x) => x.status === 'interview' && this.commitments.get('task:interview-' + x.id)?.date === L.date)?.place || 'agency'].filter((x) => x !== 'home') : a.id === 'event' ? a.places.filter((id) => this.world.store.all('event').some((e) => e.props.status === 'active' && e.props.kind === 'community' && e.props.place === 'place:' + id && Date.parse(String(e.props.startsAt)) <= now.getTime() + 30 * 60000 && Date.parse(String(e.props.endsAt || 0)) > now.getTime() + 30 * 60000)) : a.places); // (an event: where something is actually on)
      const best = where.map((id) => place(id)).filter((p): p is NonNullable<typeof p> => !!p)
        .map((p) => ({ p, t: p.id === here.id ? 0 : this.minutes(here.id, p.id, now) })).filter(({ p, t }) => t <= 60 && (this.openAt(p.id, new Date(now.getTime() + t * 60000), wd, (min + t) % 1440) || (a.id === 'shift' && this.openAt(p.id, new Date(now.getTime() + (t + 30) * 60000), wd, (min + t + 30) % 1440)))) /* (open when he gets there; for his shift, opening within half an hour: staff go in first) */
        .sort((x, y) => (x.p.id === here.id ? -1 : y.p.id === here.id ? 1 : x.t - y.t))[0];
      if (!best) continue;
      const cost = this.world.activityPrice(a.id, a.cost || 0); // (the world's price today, not a fixed number)
      if (a.cost && !this.fin.canAfford(cost, this.s.money)) continue; // (beta 11: his account, his cash, what's left on his card)
      if (a.laptop && laptop === 'home' && best.p.id !== 'home' && here.id !== 'home') continue; // (his laptop is at home)
      if (a.tags.includes('outside') && bad && a.id !== 'walk_biscuit') continue;
      if (a.tags.includes('outside') && min >= 11 * 60 && min < 18 * 60 && this.heatWave()) sc0 -= 0.5; // (beta 12: a heat wave: not in the afternoon sun)
      if (a.tags.includes('outside') && a.tags.includes('explore') && (env.dark || env.groundSnow)) sc0 -= (env.dark ? 0.35 : 0) + (env.groundSnow ? 0.2 : 0); // (a walk by the river in the dark, or in the slush)
      const why: string[] = []; let sc = sc0; sc0 = 0;
      { // (beta 12, Part V) what places and people have come to feel like (§61), habits (§63), sickness behaviour (§59), eating ahead (§60)
        if (!a.tags.includes('obligation') && best.p.id !== 'home') { const v = this.affect.value('place:' + best.p.id); if (Math.abs(v) > 0.08) { sc += v * 0.6; if (v > 0.25) why.push('he likes it at ' + best.p.name.replace(/ \(.*\)$/, '')); else if (v < -0.2) why.push('bad feeling about ' + best.p.name.replace(/ \(.*\)$/, '')); } }
        if (a.with && a.with !== 'family' && a.with !== 'friend') { const v = this.affect.value('person:' + a.with); sc += v * 0.5; }
        { const kind = (this.world.get('place:' + best.p.id)?.props.kind as string) || best.p.id; const qv = this.values.estimate(valueContext(L.h, kind), a.id); if (Math.abs(qv) > 0.02) sc += qv * 0.4; } // (beta 16, §73: what doing this here, now, has been worth to his needs)
        const hab = this.plast.habit(this.habitCue(now, here.id), a.id, now); if (hab > 0.05) { sc += hab * 0.45; if (hab > 0.45) why.push('habit'); }
        const ill0 = this.body.s.illness; const sick = this.allo.sickness({ illness: this.body.severity(now), inflammatory: !!ill0 && ill0.kind !== 'ankle' && ill0.kind !== 'migraine' }); if (sick > 0.05) { if (a.tags.includes('social')) sc -= sick * (a.with === 'family' || a.id === 'date' ? 0.6 : 1.8); /* (beta 20: sickness withdraws him from people in general (Eisenberger et al. 2017), less from his closest support (Inagaki et al. 2015)) */ if (a.tags.includes('fun') || a.tags.includes('explore')) sc -= sick * 0.4; if (a.tags.includes('rest') || a.id === 'sleep' || a.id === 'nap') sc += sick * 0.6; if (sick > 0.3 && a.tags.includes('social')) why.push('feels too sick to see anyone'); }
        { const full = this.allo.full(); if (full > 0.45 && a.tags.includes('food') && a.id !== this.s.activity && this.intero.s.felt.hungry < 0.5) { sc -= (full - 0.35) * 2.5; why.push('still full'); } /* (not the meal he's eating, and not when he's actually hungry: satiation stops a second meal, it doesn't cut the first short) */ if (full > 0.4 && (a.id === 'workout' || a.id === 'skate')) { sc -= (full - 0.3) * 1.5; why.push('just ate'); } } // (§59: a full stomach)
        if (this.rpe > 0.15 && this.s.rpeFrom) { const last = activity(this.s.rpeFrom); if (last && a.id !== last.id && a.tags.some((t0) => last.tags.includes(t0) && t0 !== 'screen')) sc += this.rpe * 0.35; } else if (this.rpe < -0.2 && a.id === this.s.rpeFrom) sc += this.rpe * 0.4; // (§62: better than expected: more of that kind of thing (vigour); worse: less of that)
        if (this.distractPull > 0.2 && a.tags.includes('screen') && a.tags.includes('fun')) { sc += this.distractPull * 0.8; why.push('to take his mind off it'); } // (§61: distraction)
        if (a.tags.includes('food') && soonDuty && ['classes', 'shift', 'internship'].includes(soonDuty.id) && this.intero.s.felt.hungry >= 0.3) { sc += 0.7; why.push('eat now: no chance until after ' + (soonDuty.id === 'classes' ? 'class' : soonDuty.id === 'shift' ? 'his shift' : 'work')); } }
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
      { const V = this.mat.s.values; if (V) { if (has('fun') && !has('learn')) sc += (V.hedonism - 0.65) * 1.2; if (a.id === 'study' || a.id === 'project' || a.id === 'code' || a.id === 'job_apps') sc += (V.achievement - 0.5) * 1.2; if (a.with === 'family' || a.id === 'date' || a.id === 'hang_jay') sc += (V.benevolence - 0.6) * 1.0; } } /* (beta 18: what he values, which shifts with age and roles: life/maturation.ts) */
      if (has('rest')) { sc += e.fatigue * 0.6 + (1 - n.energy) * 0.5; }
      if (has('study')) { sc += e.anxiety * 0.6; }
      if (a.id === 'classes') { sc += n.energy < 0.12 ? 0.4 : 2.2; why.push('class'); }
      if (a.id === 'shift') { sc += 3; why.push('his shift'); }
      if (a.id === 'family_supper') { if (!this.moved() && !['mom', 'dad'].some((id) => { const w = this.npcs.chars.where(id as CharacterId, now); return w.place === 'place:home' && !w.asleep; })) continue; sc += 0.9; } /* (beta 18: a family supper needs his parents home: not the night they went out, just the two of them) */
      if (a.id === 'sleep') { // (Phase 2: bed when he feels sleepy enough; a class or a shift in the morning pulls bedtime earlier; never in the middle of the day)
        const night = min >= 21 * 60 + 30 || min < 6 * 60; if (!night) sc -= 2;
        else { { const sp8 = this.s.special; const cuddled8 = !!this.s.lastCuddle && now.getTime() - Date.parse(this.s.lastCuddle) >= 25 * 60000 && now.getTime() - Date.parse(this.s.lastCuddle) < 4 * 3600e3; /* (a real cuddle first, not three minutes) */ if (sp8 && specialGuest(sp8, now) && this.s.place === 'home' && (min >= 22 * 60 + 30 || min < 6 * 60) && (cuddled8 || min >= 23 * 60 + 30 || min < 6 * 60)) { sc += 1.6; why.push('she\'s staying over: bed, together'); } } /* (beta 35: after cuddling, or once it's late) */ if (this.s.activity === 'cuddle_noe' && this.s.lastCuddle && now.getTime() - Date.parse(this.s.lastCuddle) < 25 * 60000 && !(min >= 0 && min < 6 * 60 && min >= 60)) { sc -= 3; why.push('still cuddling'); } /* (beta 27) */ const owed = Math.min(0.9, (this.physio.s.debt || 0) * 0.15); /* (beta 16: he knows when he's short on sleep: owed sleep pulls bedtime earlier, which is how recovery nights happen) */ sc += (sleepy - 0.72) * 6 + owed + (earlyT && min >= 23 * 60 ? 0.5 : 0) + (min >= 1 * 60 && min < 6 * 60 ? 0.8 : 0); if (owed >= 0.4 && sleepy < 0.75) why.push('he needs to catch up on sleep'); else if (sleepy >= 0.75) why.push('exhausted'); else if (earlyT && min >= 23 * 60) why.push('class or work in the morning'); else why.push('it\'s late'); } }
      if (a.id === 'nap') { sc += (sleepy - 0.4) * 4 - (min >= 16 * 60 ? 0.6 : 0); if (sleepy >= 0.5) why.push('wiped out'); } // (beta 16: a nap late in the day wrecks the night, and he knows it)
      { const effort = has('training') ? 1 : a.id === 'study' || a.id === 'project' ? 0.7 : has('explore') && has('outside') ? 0.4 : has('learn') && !has('obligation') ? 0.4 : 0; // (Phase 2: sleep loss makes effort cost more [Massar et al. 2019; Engle-Friedman 2014]; easy things cost nothing)
        if (effort && sleepy > 0.35) { sc -= (sleepy - 0.35) * effort * 3.5; if (sleepy > 0.5 && effort >= 0.7) why.push('too tired for it'); } }
      if (CAFFEINE[a.id]) { if (sleepy >= 0.45 && min < 17 * 60) { sc += (sleepy - 0.4) * 2.2; why.push('needs a coffee'); } else if (min >= 18 * 60) sc -= 0.6; } // (he knows a coffee this late keeps him up)
      if (a.id === 'scroll' && (min >= 23 * 60 + 30 || min < 60)) sc += 0.3;
      if (a.id === 'workout' && this.s.needs.energy < 0.15) continue;
      { const sp7 = this.s.special; if (sp7 && sp7.steps.some((x) => x.activity === a.id && Date.parse(x.from) > now.getTime() && Date.parse(x.from) - now.getTime() <= 100 * 60000)) continue; } /* (beta 27: not breakfast alone an hour before breakfast together) */
      if (a.id === 'cuddle_noe') { const p8 = this.romance.partner(); if (!p8 || p8.id !== 'noemie' || !this.peopleHere(now).includes('noemie') || ['classes', 'shift'].includes(this.s.activity)) continue; if (a.id !== this.s.activity) { const e8 = this.deps.feelings.state.emotions; const overnight = !!(this.s.special && specialGuest(this.s.special, now)) && this.s.place === 'home'; const cuddled = !!this.s.lastCuddle && now.getTime() - Date.parse(this.s.lastCuddle) < 4 * 3600e3; sc += 0.4 + e8.affection * 1.2 + e8.loneliness * 0.4 + (this.s.place === 'home' && (min >= 20 * 60 || min < 60) ? 0.5 : 0) + (overnight && !cuddled && (min >= 21 * 60 + 30 || min < 60) ? 1.8 : 0); why.push(overnight && !cuddled ? 'she\'s staying over: cuddling before sleep' : 'she\'s right here'); } } /* (beta 35: only with her next to him) */
      if (['hang_noemie', 'playlist_her', 'plan_surprise', 'note_her'].includes(a.id) && a.id !== this.s.activity) { const g = this.togetherGate(a.id, now); /* (once started, he finishes it) */ if (g === null) continue; sc += g; if (g > 0.3) why.push(a.id === 'hang_noemie' ? 'he misses her' : 'thinking about her'); } /* (beta 28: time with her, and small things for her) */
      if (a.id === 'journal') sc += e.anxiety * 0.9 + Math.min(0.3, (this.mind.s.worries || []).length * 0.1) - 0.25; /* (more when something's on his mind) */
      if (a.id === 'games_hunt') sc += love('games') * 0.5 - 0.15; if (a.id === 'album') sc += love('music') * 0.4 - 0.25; if (a.id === 'thrift') sc += (this.mat.s.values ? (this.mat.s.values.stimulation ?? 0.5) - 0.4 : 0.1);
      if (a.id === 'old_port' || a.id === 'angrignon_walk') sc += e.curiosity * 0.4 + (wd === 0 || wd === 6 ? 0.25 : 0) - (bad ? 0.8 : 0);
      { const pl = this.s.pull && this.s.pull[a.id]; if (pl) { const v = pl.v * Math.pow(0.5, (now.getTime() - Date.parse(pl.at)) / (2 * 3600e3)); if (v > 0.05) { sc += Math.min(1, v); if (v > 0.3) why.push('it\'s been on his mind'); } } } /* (beta 28: what he keeps thinking about pulls him toward doing it) */
      { const sp6 = this.s.special; if (sp6 && specialGuest(sp6, now) && this.s.place === 'home' && !has('obligation') && (a.tags.includes('outside') || !a.places.includes('home') || (has('food') && sp6.steps.some((x) => ['breakfast', 'eat_out'].includes(x.activity) && Date.parse(x.from) > now.getTime() && Date.parse(x.from) - now.getTime() <= 150 * 60000)))) continue; } /* (she's staying over: he doesn't head out alone, or eat without her) */
      if ((a.id === 'sleep' || a.id === 'nap') && this.deps.keptAwake && this.deps.keptAwake(now)) continue; // (experiments: kept up)
      if ((['scroll', 'text_friends'].includes(a.id) || a.with === 'friend') && (this.phone.dead || this.house.s.items.phone !== 'with-him-or-home')) continue; // (beta 10: no phone, none of that)
      if (a.id === 'nap') { const lastNap = (this.physio.s.naps || []).slice(-1)[0]; if ((this.s.activity === 'nap' && now.getTime() - Date.parse(this.s.since) >= 90 * 60000) || (lastNap && now.getTime() - Date.parse(lastNap.wake) < 3 * 3600e3)) continue; } // (a nap is 20–90 minutes, not the afternoon; and not one after another)
      if (a.with === 'jay' && this.s.activity !== a.id && this.s.jayNoUntil && Date.parse(this.s.jayNoUntil) > now.getTime()) continue; // (Jay already said no tonight) // (Phase 6: his body can't — the world refuses it)
      { const nu = this.strategies.nudge(sits, a.id); if (nu.score) { sc += nu.score; why.push(nu.why!); } } // (10.5: what he's learned works for him)
      { const ls = lessons.filter((c) => c.lesson!.activity === a.id); if (ls.length) { sc += Math.max(...ls.map((c) => c.lesson!.weight)); why.push('last time he wished he had'); } } // (10.3: a "what if" that taught him something)
      { const sick = this.body.severity(now); if (sick > 0.55 && (has('obligation') || a.tags.includes('outside') || best.t > 0)) sc -= 3 * sick; if (sick > 0.3 && a.id === 'workout') sc -= 1.5; if (sick > 0.3 && (has('rest') || a.id === 'sleep' || a.id === 'nap')) { sc += sick; why.push('feels sick'); } if (this.body.s.soreness > 0.5 && a.id === 'workout') sc -= 0.6; } // (8.1–8.2: his body decides some things)
      if (expectingMsg && ['text_friends', 'scroll'].includes(a.id)) { sc += 0.4; why.push('waiting for a message'); } // (10.6: someone's typing to him: he stays on his phone)
      if (expectingMsg && best.t > 0) sc -= 0.25; // (and doesn't head out right now)
      if (DREAM_PARAMS.use.carryover && shaken > 0.15 && (has('social') || a.with === 'family')) { sc += shaken * 0.6; why.push('shaken by a nightmare'); } // (after a nightmare: company, while the feeling lasts)
      if (a.with && this.commitments.owes('person:' + a.with, now).length) { sc += 0.8; why.push('he owes ' + a.with + ' one'); } // (5.8: he let them down lately: he wants to make it up)
      if (a.with === 'jay') { const pj = this.predictor.expect('social:jay-free:' + wd, 0.8); sc += (pj - 0.8) * 1.5; } // (what he's learned about when Jay's free)
      // his goals: deadlines get closer
      for (const g of this.s.goals) if (g.by && g.by.includes(a.id) && g.due) { const days = (Date.parse(g.due + 'T23:00:00Z') - now.getTime()) / 864e5; const u = clamp((14 - days) / 14) * (g.id === 'gifts' ? 2.4 : 0.9) * (g.id === 'gifts' ? (g.progress < 0.99 ? 1 : 0) : 1 - g.progress) + (g.id === 'gifts' && g.progress < 0.99 && days < 2 ? (2 - Math.max(0, days)) * 0.9 : 0); /* (the last gift is as pressing as the first; beta 12: and the pull climbs steeply in the last two days, as motivation does near a deadline (temporal motivation: Steel 2007)) */ if (u > 0.05) { sc += u; why.push(g.id === 'project' ? 'the project deadline' : g.id === 'finals' ? 'finals' : g.id === 'gifts' ? 'Christmas is coming, no gifts yet' : g.text.slice(0, 40)); } /* (gifts for his family by the 24th: a deadline other people are counting on) */ }
      // his personality: what he loves
      if (has('screen')) sc += love('pc') * 0.15; if (a.id === 'rocket_league') sc += love('games') * 0.3; if (a.id === 'code') sc += love('code') * 0.25; if (a.id === 'poutine') sc += love('food') * 0.2;
      for (const pl of plans) if (pl.activity === a.id && pl.date === L.date && !this.s.lived['plan:' + pl.date + ':' + pl.text] && (pl.minute == null || (pl.minute - min <= 15 && min - pl.minute <= 75))) { sc += pl.minute == null ? 1.2 : 2.6; why.push('he said he would'); } /* (a plan at 8 starts around 8, not at 6:45; it can run late) */
      const mp = this.mind.pull(a.id, now, { boredom: e.boredom, fatigue: Math.max(e.fatigue, 1 - n.energy), anxiety: e.anxiety, sessions: this.predictor.expect('task:sessions', 1.5) }); sc += mp.score; if (mp.why) why.push(mp.why);
      { const hrs = a.id === 'sleep' || (this.deps.ablate || []).includes('fwd') ? 0 : 2; const hu = hrs ? this.fwd.ahead(a.id, 'hunger', n.hunger, hrs) : null; if (hu !== null && hu < 0.15 && n.hunger >= 0.15 && !a.tags.includes('food')) { sc -= 0.35; why.push('he\'d be starving by the end'); } } /* (beta 18, AE-2: his learned forward model, not an authored rule) */
      for (const nu of (this.s.nudges || []).filter((x) => x.status === 'pending' && x.activity === a.id)) { if (a.id === 'sleep' && L.h < 21) continue; sc += 1.2 + Math.min(2, (now.getTime() - Date.parse(nu.at)) / 864e5); why.push('he\'s been meaning to'); } /* (beta 21: the Creator's actions, as his own pull) */
      const pb = this.core.planBias(a.id, now); if (pb) { sc += pb; if (pb > 0.15) why.push('on his mind'); }
      if (this.clockMode() === 'events' && a.id === this.s.activity && a.id !== 'sleep' && this.s.expectedEnd && Date.parse(this.s.expectedEnd) > now.getTime() + 5 * 60000) { const sick9 = this.body.severity(now); sc += 1.2 * (sick9 > 0.35 && (has('social') || has('outside')) ? 0.25 : 1); why.push('in the middle of it'); } /* (beta 20: feeling sick, he cuts a visit or an outing short) */ /* (beta 21: stronger now that he checks in every 15 minutes) */ // (E2: a person finishes what they started, unless something matters more)
      for (const it of this.intents.s.items) if (it.status === 'pending' && it.enteredAt && it.target && this.channelFor(it, now).activity === a.id && this.canReach(it, now) && !(this.rulesWait.has(it.id) && now.getTime() - this.rulesWait.get(it.id)! > 3600e3)) { /* (beta 12: not while stalled with no live moment to act in) */ const r = this.intentReadiness(it, now); if (r >= 0.6) { sc += r >= 1 ? 3 : 0.8 * r; why.push('been meaning to ' + it.goal.replace(/\byour\b/gi, 'his').slice(0, 60)); } } // (intentions: the moment he picks, or the one that can't wait)
      if (this.deps.ego !== false) { const ap = this.ego.approach(a.id, now); sc += ap.score; if (ap.why) why.push(ap.why); } // (track G: approach, self-protection, persistence)
      { // (4.6.0 beta 7: the expanded world; each one only when there's a reason for it)
        const sick = this.body.severity(now); const ill = this.body.s.illness;
        const worried = this.symptoms.worried(now); if (a.id === 'pharmacy_run') { const real = sick >= 0.2 && !!ill && this.s.medsFor !== ill.since; const justInCase = worried && this.s.medsFor !== 'worry:' + L.date && !(ill && this.s.medsFor === ill.since); if (!real && !justInCase) continue; sc += real ? 1 + sick * 2 : 0.6; why.push(real ? 'feels sick, out of cold medicine' : 'thinks he\'s getting sick: just in case'); }
        if (worried && (a.id === 'nap' || (a.tags.includes('rest') && a.id !== 'sleep'))) { sc += 0.3; why.push('thinks he\'s coming down with something'); } // (beta 10: he acts on his reading, right or wrong)
        if (a.id === 'walk_in') { if (!ill || (sick < 0.5 && ill.kind !== 'ankle') || this.s.clinicFor === ill.since) continue; sc += 1.5 + sick * 2; why.push(ill.kind === 'ankle' ? 'his ankle' : 'really sick'); }
        if (a.id === 'haircut') { const days = this.s.lastHaircut ? (now.getTime() - Date.parse(this.s.lastHaircut)) / 864e5 : 30; if (days < 24) continue; sc += Math.min(1.2, (days - 24) / 8); why.push('needs a haircut'); }
        if (a.id === 'gift_shopping') { const g = this.s.goals.find((x) => x.id === 'gifts'); if (!g || g.progress >= 0.99) continue; }
        if (a.id === 'event') { const evx = this.world.store.all('event').find((e) => e.props.status === 'active' && e.props.kind === 'community' && e.props.place === 'place:' + best.p.id && Date.parse(String(e.props.startsAt)) <= now.getTime() + 30 * 60000 && Date.parse(String(e.props.endsAt || 0)) > now.getTime() + 30 * 60000); if (!evx) continue; sc += 0.6 + e.curiosity * 0.4; why.push(String(evx.props.what).slice(0, 50)); }
        if (a.with === 'friend') { if (this.s.friendNoUntil && Date.parse(this.s.friendNoUntil) > now.getTime() && this.s.activity !== a.id) continue; if (this.s.activity !== a.id && 1 - n.social < 0.45 && e.loneliness < 0.3) continue; /* (he reaches out when he wants company, not whenever someone's free) */ const f = this.s.activity === a.id && this.s.withFriend ? { id: this.s.withFriend, name: this.s.withFriend, score: 0.6 } : this.pop.toSee(now); if (!f) continue; sc += f.score * 1.2 + e.loneliness * 0.5; why.push('see ' + f.name); }
        if (a.id === 'late_shawarma' && ['pints', 'hang_jay', 'noemie_show', 'board_games'].includes(this.s.activity)) { sc += 0.8; why.push('after a night out'); }
        if (a.id === 'dog_park') sc += 0.15;
        if (a.id === 'walk_biscuit' || a.id === 'dog_park') { if (!this.biscuit.alive() || this.moved()) continue; const nOut = this.biscuit.needsOut(); if (nOut > 0.6) { sc += (nOut - 0.5) * 2; why.push('Biscuit needs to go out'); } } // (beta 15, §42.1: from the dog's own need) // (Biscuit likes the other dogs, a little)
        if (a.id === 'job_apps') { const need = this.career.searching(L.date); const last = this.s.lived['apps-sent']; if (!need || !this.career.canApply(now) || (last && now.getTime() - Date.parse(last) < 2 * 864e5)) continue; const daysLeft = (Date.parse('2027-01-19T12:00:00Z') - now.getTime()) / 864e5; sc += 0.4 + e.anxiety * 0.6 + (daysLeft < 40 ? (40 - daysLeft) / 40 : 0); why.push(daysLeft < 40 ? 'still no internship, ' + Math.max(0, Math.round(daysLeft)) + ' days before it starts' : 'his internship search'); }
        if (a.id === 'taxes') { const t = this.fin.taxes(L.date); if (!t || t.status !== 'todo' || L.date.slice(5) < '03-01') continue; const left = (Date.parse(L.date.slice(0, 4) + '-04-30T23:00:00Z') - now.getTime()) / 864e5; sc += -0.2 + (left < 45 ? (45 - left) / 45 * 1.4 : 0) + (left < 0 ? 0.6 : 0) + this.mind.s.control * 0.3 - e.boredom * 0.2; why.push(left >= 0 ? 'his taxes, due in ' + Math.round(left) + ' days' : 'his taxes, late'); } // (beta 12: procrastinated, then the deadline pulls)
        if (a.id === 'buy_fan') { const hot = this.intero.s.felt.hot; if (this.house.s.fan || !this.heatWave() || hot < 0.25) continue; sc += hot * 3 + 0.7 + (this.physio.s.nights.slice(-1)[0]?.latencyMin ?? 0) / 120; why.push('it\'s a heat wave and he has no fan'); }
        if (a.id === 'hobby') { const cur = this.pursuits.s.curious ? HOBBIES.find((x) => x.id === this.pursuits.s.curious!.id) : null; const h = cur || this.pursuits.hobby(); if (!h || (h.season && !h.season.includes(L.m))) continue;
          if (cur) { sc += 0.5 + e.curiosity * 0.9 + e.boredom * 0.4; why.push('curious about ' + h.name); } else { sc += this.pursuits.love(h.id) * 1.3 + e.boredom * 0.3 - 0.2; why.push(h.name); } } // (beta 15: whatever he's into, or curious about)
        { const pj = ['project', 'code', 'hobby'].includes(a.id) ? this.pursuits.projectFor(a.id) : null; if (pj) { sc += 0.3 + this.pursuits.love(pj.from) * 0.4; why.push('his project: ' + pj.title); } }
        if (a.id === 'office_hours') { const r0 = this.school.atRisk(this.mind.s.tasks.map((t) => ({ id: t.id, title: t.text, due: t.due, progress: t.progress, done: !!t.done })), L.date); if (!r0 || this.school.wentFor(r0.id)) continue; sc += e.anxiety * 1.6 + this.mind.s.control * 0.4 - e.embarrassment * 0.8 - 0.3; why.push(r0.title + ' is due and he\'s stuck: ask ' + r0.course.teacher); } // (beta 15, §44: help-seeking, held back by pride)
        if (a.id === 'chill') { const busy = (this.s.recent || []).slice(-6).filter((x) => { const r0 = activity(x); return !!r0 && (r0.tags.includes('obligation') || r0.tags.includes('work') || r0.tags.includes('study')); }).length; sc += (1 - n.energy) * 0.6 + busy * 0.12 + e.anxiety * 0.3 - e.boredom * 0.8 - 0.2; if (busy >= 3) why.push('a packed day: he needs to do nothing for a bit'); } // (beta 15, §39: rest that isn't sleep or a screen: after demands, when drained, not when bored)
        if (a.id === 'pickup_parcel') { if (!this.fin.s.orders.some((x) => x.status === 'at-post')) continue; sc += 1.4; why.push('his parcel is waiting at the post counter'); }
        if (['study', 'project', 'code', 'read', 'workout'].includes(a.id) && stopped.includes(a.past) && this.s.activity !== a.id) { sc += 0.35; why.push('picking up where he left off'); } // (beta 10, §16.1: resuming)
        if (a.id === 'board_games' && !(this.s.discovered || []).includes('board_games')) continue; // (beta 10, §16.1: something he has to find out about)
        // (beta 9: the home and his things, each only when it's true)
        const hs = this.house.s; const recentWorkout = (this.s.recent || []).slice(-2).includes('workout');
        if (a.id === 'shovel') { if (hs.stairsCm < 3 || L.h < 7) continue; sc += 1 + Math.min(1.5, hs.stairsCm / 10); why.push(Math.round(hs.stairsCm) + ' cm of snow on the stairs'); }
        if (a.id === 'laundry') { if (hs.clothes > 2) continue; sc += 1.2 - hs.clothes * 0.3; why.push('out of clean clothes'); }
        if (a.id === 'clean_room') { if (hs.mess < 0.6 && !(this.s.nudges || []).some((x) => x.status === 'pending' && x.activity === 'clean_room')) continue; /* (beta 21: meaning to do it is reason enough) */ sc += (hs.mess - 0.6) * 4 + (this.core.planBias('clean_room', now) || 0); why.push('his room is a disaster'); }
        if (a.id === 'shower') { if (!this.house.showerDue(now, recentWorkout, this.heatWave() && (this.lastThermal?.sensation ?? 0) >= 1)) continue; sc += recentWorkout ? 1.6 : 0.7; why.push(recentWorkout ? 'sweaty after his workout' : 'needs a shower'); }
        if (a.id === 'cook') { if (hs.fridge < 0.3) continue; sc += love('food') * 0.2 - 0.2; }
        if (a.id === 'eat_home' || a.id === 'breakfast') { if (hs.fridge < 0.15) { sc -= 1; why.push('nothing to eat at home'); } }
        if (a.id === 'groceries') { if (hs.fridge >= 0.25) continue; sc += (0.25 - hs.fridge) * 6 + 0.4 + (this.moved() ? 1.2 : 0); why.push(this.moved() ? 'his fridge is empty, and nobody else is filling it' : 'the fridge is empty'); }
        if (a.id === 'replace_item') { const w0 = this.weatherNow(); if (!(this.house.missing().some((x) => x.id === 'tuque')) || !w0 || w0.tempC > -2) continue; sc += 1.2; why.push('lost his tuque, and it\'s cold'); }
        if (a.tags.includes('outside') && env.storm && !has('obligation') && a.id !== 'shovel') { sc -= 1.5; why.push('a snowstorm'); }
        { const w9 = this.weatherNow(); if (w9 && w9.feelsC <= -22 && a.tags.includes('outside') && !has('obligation') && a.id !== 'shovel' && a.id !== 'walk_biscuit') { sc -= 0.9; why.push('too cold out (' + Math.round(w9.feelsC) + '°C)'); } if (this.intero.s.felt.cold > 0.4 && ['coffee', 'cafe_coffee'].includes(a.id)) { sc += 0.4; why.push('something hot to warm up'); } } // (beta 11, §24)
        if (a.id === 'skate' && best.p.id === 'rink' && !env.rinkFrozen) continue; // (the outdoor rink needs a cold spell)
      }
      if (soonDuty && best.t > 0 && !has('obligation') && best.p.id !== soonDuty.place) { sc -= 3; why.push('class or work soon'); } // (he doesn't head off somewhere right before he has to be somewhere: he'd be late)
      if (a.cost) { const pr = this.fin.pressure(this.s.money, L.date); sc -= (cost / 40) * (1 + pr * (a.id === 'gift_shopping' ? 0.8 : 2) + (this.fin.s.goal ? 0.3 : 0)); /* (beta 12: gifts his family is counting on are spending he's already committed to in his head: tight money weighs less on them) */ if (pr > 0.4 && cost >= 8) why.push('money\'s tight'); } // (beta 11: short before payday, a balance on his card, saving: things cost more to him)
      // (Phase 4) what he expects: how long the trip takes, how good it'll feel (his learned models, not the world's numbers)
      sc -= (best.t ? this.predictor.expect('travel:' + route(here.area, best.p.area), best.t) : 0) / 60;
      if (has('fun') || has('social')) { const pr = enjoyPrior(a); sc += (this.predictor.expect('enjoy:' + a.id, pr) - pr) * 0.8; }
      sc += (dice(L.date + ':' + min + ':' + a.id) - 0.5) * 0.2; // (a little of the unexpected, the same each time)
      out.push({ act: a, place: best.p.id, travel: best.t, score: round(sc), why });
    }
    return out.sort((x, y) => y.score - x.score);
  }

  /* ---------- the whole cycle, for every scene since the last one ---------- */
  /** (E2) which clock runs his life */
  clockMode(): 'scenes' | 'events' { return this.deps.clock || 'events'; }
  /** (E2) the clock's state for the scheduler */
  /** (beta 22) on a date: the date activity, a special plan's time together, or his partner with him (awake) */
  private onDate(at: Date): boolean { if (this.physio.s.asleep || this.s.activity === 'sleep') return false; const sp = this.s.special; if (sp && specialStepAt(sp, at)) return true; { const L9 = local(at); const m9 = L9.h * 60 + L9.min; if ((m9 >= 22 * 60 + 45 || m9 < 6 * 60 + 30) && !(this.s.activity === 'cuddle_noe' && m9 >= 20 * 60)) return false; } /* (beta 35: cuddling before sleep, they still talk) */ /* (beta 27: night is for sleeping, even together) */ const p = this.romance.partner(); return !!p && this.peopleHere(at).includes(p.id) && !['family_supper', 'classes', 'shift'].includes(this.s.activity); /* (beta 27: only while she's actually there) */ }
  private clockState(): Parameters<typeof nextPoint>[1] {
    // (an activity begun before the event clock, or without an end: it gets its length from when it started)
    const end = this.s.expectedEnd || (this.s.activity !== 'sleep' ? new Date(Date.parse(this.s.since) + lengthOf(this.s.activity, new Date(this.s.since), { boredom: 0, fatigue: 0 }) * 60000).toISOString() : null);
    return { activity: this.s.activity, since: this.s.since, expectedEnd: end, needs: this.s.needs, asleep: this.s.activity === 'sleep', pending: this.s.pending || [], plans: this.commitments.open().filter((c) => c.activity && c.minute !== null).map((c) => ({ date: c.date, minute: c.minute, text: c.text })), energy: this.s.needs.energy, nightDone: this.s.nightDone || null, travelUntil: this.s.travelUntil || null, ...this.sleepTimes(), extraPrepMin: this.s.stormDay && this.s.stormDay === local(new Date(Date.parse(this.s.updatedAt) + 12 * 3600e3)).date ? 20 : 0, ready: (at) => this.options(at).some((o) => o.act.tags.includes('obligation')), travelStart: this.s.travelStart || null, date: this.onDate(new Date(this.s.updatedAt)), social: (() => { const a0 = activity(this.s.activity); return !!a0 && a0.tags.includes('social') && !a0.tags.includes('screen') && a0.id !== 'text_friends' && !this.physio.s.asleep; /* (with people in person, not texting) */ })() };
  }
  /** (E2) is a decision point due (and is it happening now, or a missed one the rules catch up on)? The server asks */
  due(now = new Date()): { due: boolean; live: boolean } {
    if (this.clockMode() === 'scenes') { const sc = lastScene(now); return { due: this.s.lastScene !== sc.key, live: !!sceneNow(now) }; }
    const n = this.s.next ? new Date(this.s.next.at) : this.s.lastSceneAt ? nextPoint(new Date(this.s.lastSceneAt), this.clockState()).at : now;
    return { due: n.getTime() <= now.getTime(), live: now.getTime() - n.getTime() < 15 * 60000 };
  }
  /** (E2) something reached him that he can look at now: a decision point right away */
  arrive(now: Date, detail: string): void { const sit = this.situation(now); if (sit && sit.busy) return; this.s.pending = [...(this.s.pending || []).filter((p) => Date.parse(p.at) > now.getTime() - 3600e3), { at: now.toISOString(), cause: 'arrival' as PointCause, detail: detail.slice(0, 80) }].slice(-5); this.s.next = null; }
  async run(now = new Date(), useModel = true, yieldSignal?: AbortSignal): Promise<string> {
    if (this.s.fresh) { const t0 = new Date(this.s.lastSceneAt || this.s.updatedAt); this.s.activity = local(t0).h < 7 ? 'sleep' : 'youtube'; this.s.since = t0.toISOString(); this.s.until = nextScene(t0).start.toISOString(); delete this.s.fresh; } // (beta 15: a brand-new life starts from ITS time, not from the real clock when it was created: tests set their own time, and the real date leaked in)
    if (!this.contChecked) { this.contChecked = true; this.cont.restarted(this.fingerprint(), now); } // (beta 12, §75: what survived the restart, checked before anything moves)
    this.yieldSignal = yieldSignal;
    if (this.clockMode() === 'events') return this.runEvents(now, useModel);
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

  /** (E2) live the decision points up to now, each at its moment */
  private async runEvents(now: Date, useModel: boolean): Promise<string> {
    let from = this.s.lastSceneAt ? new Date(this.s.lastSceneAt) : new Date(now.getTime() - 3 * 3600e3);
    if (now.getTime() - from.getTime() > 2 * 864e5) { // (off for more than two days: time just passes, then he picks his life up again)
      const at = new Date(now.getTime() - 3600e3); this.advance(at); this.db.event({ at: at.toISOString(), scene: sceneAt(at).key, kind: 'gap', place: this.s.place, activity: this.s.activity, text: 'A stretch of days went by the way they usually do' });
      this.s.lastSceneAt = at.toISOString(); this.s.expectedEnd = null; this.s.pending = []; from = at;
    }
    let last = 'no decision point due'; let p: Point = this.s.next && Date.parse(this.s.next.at) > from.getTime() ? { at: new Date(this.s.next.at), cause: this.s.next.cause, detail: this.s.next.detail } : nextPoint(from, this.clockState());
    for (let i = 0; i < 400 && p.at.getTime() <= now.getTime(); i++) {
      this.point = p; this.s.pending = (this.s.pending || []).filter((x) => Date.parse(x.at) > p.at.getTime());
      last = await this.scene(sceneAt(p.at, p.cause === 'night'), useModel && now.getTime() - p.at.getTime() < 15 * 60000);
      p = nextPoint(p.at, this.clockState()); this.s.next = { at: p.at.toISOString(), cause: p.cause, detail: p.detail }; this.s.until = this.s.expectedEnd && this.s.activity !== 'sleep' ? this.s.expectedEnd : p.at.toISOString(); this.save();
    }
    this.point = null; return last;
  }
  /** (E2) the decision point being lived (null on the scene clock) */
  private point: Point | null = null;
  /** (E2) the activity that just ended its stretch: what that time did (practice, his project), by how long it really lasted */
  private closeStretch(to: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (this.clockMode() !== 'events' || !this.s.lastSceneAt) return;
    const h = Math.min(4, Math.max(0, (to.getTime() - Date.parse(this.s.lastSceneAt)) / 3600e3)); if (h < 0.1) return;
    const a = activity(this.s.activity); if (a) this.work(a, new Date(this.s.lastSceneAt), h, sceneAt(new Date(this.s.lastSceneAt)).key, ev);
    if (a && a.id !== 'sleep') { // (hassles in the stretch he just lived: their chance grows with its length)
      const at = new Date(this.s.lastSceneAt); const L0 = local(at); const tasks = this.mind.pending(at).filter((x) => x.activity === 'study'); const g = this.s.goals.find((x) => x.id === 'project');
      this.meetPeople(a, at, h, ev); // (§4: the people where he spent it)
      for (const x of during({ key: sceneAt(at).key + ':' + a.id, activity: a.id, hours: h, wd: new Date(L0.date + 'T12:00:00Z').getUTCDay(), hour: L0.h, sleepy: this.physio.sleepiness(at), repair: this.skills.level('pc_repair'), studying: this.skills.level('studying'), prepared: tasks.length ? tasks.reduce((n, x) => n + x.progress, 0) / tasks.length : 0.6, deadlineDays: g && g.due ? Math.round((Date.parse(g.due + 'T23:00:00Z') - at.getTime()) / 864e5) : null, noCharger: !!this.s.noCharger, jayStress: this.npcs.chars.s.jay.stress })) this.hassle(new Date(at.getTime() + h * 1800e3), sceneAt(at).key, x, ev);
    }
  }
  /** (roadmap §44) a grade for work he handed in: from how far he got and how good he is at studying, back a few days later */
  private scheduleGrade(task: string, title: string, progress: number, at: Date): void {
    const g = this.s.grades || (this.s.grades = []); if (g.some((x) => x.task === task)) return;
    const score = Math.round(Math.max(20, Math.min(98, 45 + 45 * progress + (this.skills.level('studying') - 0.4) * 25 + (dice('grade:' + task) - 0.5) * 12)));
    this.s.grades = [...g, { task, title, at: new Date(at.getTime() + (3 + Math.floor(dice('grade-when:' + task) * 3)) * 864e5).toISOString(), score }].slice(-20);
  }
  /** grades that are back (on the portal: he sees them when he's awake), against what he expected */
  private deliverGrades(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (this.s.activity === 'sleep') return;
    for (const g of (this.s.grades || []).filter((x) => !x.delivered && Date.parse(x.at) <= sc.start.getTime())) {
      g.delivered = true; const expected = this.predictor.expect('grade', 72); const diff = g.score - expected;
      const text = 'Got ' + g.score + ' on ' + g.title; ev('school', text, { task: g.task, score: g.score, expected: Math.round(expected) });
      { const t0 = this.mind.s.tasks.find((x) => x.id === g.task); const fb = this.school.comment({ title: g.title, score: g.score, progress: t0 ? t0.progress : 1, sessions: t0?.sessions || 1, late: !!t0 && t0.progress < 1, went: this.school.wentFor(g.task) }); ev('school', fb.text, { feedback: fb.course.id }); this.remember(sc.start, 'daily', fb.text, [], 0.35, {}, ['school', 'feedback']); } // (beta 15, §44: the teacher's comment, from what he did)
      const feel: EmotionDelta = diff >= 8 ? { relief: 0.12, pride: 0.1, happiness: 0.06 } : diff <= -8 ? { disappointment: 0.15, frustration: 0.05 } : { relief: 0.04 };
      this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('school', feel, this.deps.feelings.state.emotions, sc.start).delta, { why: text.toLowerCase(), now: sc.start }));
      this.predictor.resolve('grade', g.score, sc.start, undefined, 72);
      if (Math.abs(diff) >= 5) this.egoEvent({ kind: 'outcome', domain: 'school', valence: Math.sign(diff), magnitude: Math.min(0.6, Math.abs(diff) / 30), cause: 'effort', text, ref: 'grade:' + g.task }, sc.start);
      this.seen.push(this.core.percept({ at: sc.start, kind: 'event', topic: 'school', text, provenance: 'observed', confidence: 1, strength: 0.5, valence: diff / 40, feel }));
      this.remember(sc.start, 'daily', text, [], 0.4, feel, ['school', 'grade']);
    }
  }
  /** (roadmap §19, §73.1) the outcomes of what he does, from his skill against the job, not from a list of lines: repair
   *  jobs at the shop (fixed, or handed to Karim), ranked games (won or lost). They move his feelings and his self-view */
  private outcomes(a: Activity, at: Date, hours: number, key: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const sig = (x: number): number => 1 / (1 + Math.exp(-x));
    if (this.s.tally && this.s.tally.activity !== a.id) this.flushTally(at, ev); // (a new session: the last one is reported, once)
    const T = this.s.tally || (this.s.tally = { activity: a.id, since: at.toISOString(), games: 0, won: 0, jobs: 0, fixed: 0, hardest: null, lost: null });
    if (a.id === 'shift') {
      const JOBS: Array<[string, number]> = [['a laptop that won\'t boot', 0.55], ['a PC that keeps crashing', 0.6], ['a cracked laptop screen', 0.45], ['a slow computer full of malware', 0.4], ['a desktop with a dead power supply', 0.5], ['a laptop with liquid damage', 0.8], ['a PC that won\'t post after a RAM upgrade', 0.65]];
      const n = hours >= 0.4 ? Math.max(1, Math.round(hours * 0.8)) : (dice(key + ':job?') < hours * 0.8 ? 1 : 0); // (a job about every hour and a quarter)
      for (let i = 0; i < n; i++) { const [what, diff] = JOBS[Math.floor(dice(key + ':job:' + i) * JOBS.length)]; T.jobs++; const pe0 = this.procs.effect('repair'); const ok = dice(key + ':fix:' + i) < sig((this.skills.level('pc_repair') * this.mods(at).motor - diff) * 6 + pe0.success * 4); this.procs.outcome('repair', ok, at); this.procs.practise('repair', 1); if (ok) { T.fixed++; if (diff >= 0.65) T.hardest = what; } else T.lost = T.lost || what; } // (beta 16, §73.1: automaticity helps; after two misses he slows down and double-checks)
    }
    if (a.id === 'rocket_league') {
      const p = sig((this.skills.level('rocket_league') * this.mods(at).motor - 0.7) * 8); /* (Phase 2: tired, his reactions are slower) */ const games = hours >= 0.3 ? Math.max(1, Math.round(hours * 3)) : (dice(key + ':game?') < hours * 3 ? 1 : 0);
      for (let i = 0; i < games; i++) { T.games++; if (dice(key + ':rl:' + i) < p) T.won++; }
    }
  }
  /** (roadmap §19, §73.1) a session's outcomes, reported once when it ends: what the shift and the games actually gave him */
  private flushTally(at: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const T = this.s.tally; this.s.tally = null; if (!T) return;
    if (T.jobs) {
      const text = 'At the shop: fixed ' + T.fixed + ' of ' + T.jobs + (T.hardest ? ', including ' + T.hardest : '') + (T.lost ? '; couldn\'t fix ' + T.lost + ', Karim took over' : '');
      ev('work', text, { fixed: T.fixed, jobs: T.jobs });
      if (T.lost) this.egoEvent({ kind: 'outcome', domain: 'work', valence: -1, magnitude: 0.25, cause: 'ability', public: true, text, ref: 'work:' + T.since }, at); else if (T.hardest) this.egoEvent({ kind: 'outcome', domain: 'work', valence: 1, magnitude: 0.3, cause: 'ability', text, ref: 'work:' + T.since }, at);
      if (T.lost || T.hardest) this.remember(at, 'daily', text, ['karim'], 0.3, T.lost ? { frustration: 0.06 } : { pride: 0.06 }, ['work']);
    }
    if (T.games) {
      const text = 'Ranked: won ' + T.won + ' of ' + T.games; ev('game', text, { won: T.won, games: T.games });
      const v = T.won / T.games - 0.5; if (T.games >= 3 && Math.abs(v) >= 0.2) { this.deps.feelings.save(impulse(this.deps.feelings.state, v > 0 ? { excitement: 0.08, pride: 0.05 } : { frustration: 0.1, irritation: 0.04 }, { why: text.toLowerCase(), now: at })); this.egoEvent({ kind: 'outcome', domain: 'gaming', valence: Math.sign(v), magnitude: Math.min(0.5, Math.abs(v)), cause: 'ability', text, ref: 'game:' + T.since }, at); }
    }
  }
  /** what an hour or so of an activity does: his project moves, his skills grow (by the hours it really took) */
  private work(a: Activity, at: Date, hours: number, key: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    void key;
    this.outcomes(a, at, hours, key, ev); // (roadmap §19, §73.1: what his skill actually gets him)
    // (beta 10, roadmap §16.2: what the stretch was made of: focus blocks, breaks, a snack, the phone, the point where nothing goes in; the good minutes are what counts)
    let eff = 1; if (['study', 'project', 'code'].includes(a.id) && hours >= 0.1) { const em = this.deps.feelings.state.emotions; const ses = workSession(key + ':' + a.id, hours * 60, { alertness: this.physio.alertness(at), control: this.mind.s.control, hunger: this.intero.s.felt.hungry, boredom: em.boredom });
      eff = Math.max(0.15, Math.min(1.2, ses.goodMinutes / (hours * 60 * 0.75))); const phones = ses.steps.filter((x) => x.kind === 'phone').length; if (phones) this.self.observe('phone', 0, at);
      void ses; }
    if (a.id === 'project' || a.id === 'code') { const w = this.computer.session(a.id === 'project' ? 'gym-app' : 'biscuit-bot', at, { skill: this.skills.level('programming'), focus: this.mind.s.control * (eff !== 1 ? eff : this.mods(at).learning), hours }); /* (Phase 2: foggy, less gets done; beta 10: by the stretch's good minutes) */ if (w && w.progress >= 1) { const nm = a.id === 'project' ? 'the gym booking app' : 'Biscuit Bot'; const shp = this.portfolio.ship({ id: a.id === 'project' ? 'gym-app' : 'biscuit-bot', name: nm, kind: 'github', quality: Math.min(1, 0.4 + (w.tests.total ? w.tests.passing / w.tests.total : 0.5) * 0.6) }, local(at).date); if (shp) { ev('computer', 'Released ' + nm + ' v1.0 on his GitHub', { shipped: shp.id }); this.periods.note('released ' + nm + ' on GitHub'); } } /* (beta 21) */
      if (w && w.feature) { ev('computer', (a.id === 'project' ? 'The gym app: ' : 'Biscuit Bot: ') + 'got ' + w.feature + ' working (tests ' + w.tests.passing + '/' + w.tests.total + ')', { progress: w.progress }); const ok = w.tests.total ? w.tests.passing / w.tests.total : 1; this.egoEvent({ kind: 'outcome', domain: 'programming', valence: ok >= 0.6 ? 1 : -1, magnitude: ok >= 0.6 ? 0.35 : 0.25, cause: this.skills.level('programming') > 0.5 ? 'ability' : 'effort', text: 'Got ' + w.feature + ' working' + (ok >= 0.6 ? '' : ', but half the tests fail'), ref: 'computer:' + key }, at); } }
    for (const g of this.skills.practise(a.id, hours, at, Math.max(0.4, this.mind.s.control) * (eff !== 1 ? eff : this.mods(at).learning))) { ev('skill', 'Getting better at ' + g.skill.replace('_', ' ') + ' (' + g.from.toFixed(2) + ' → ' + g.to.toFixed(2) + ')', g); const dom = SKILL_DOMAIN[g.skill]; if (dom) this.egoEvent({ kind: 'outcome', domain: dom, valence: 1, magnitude: 0.15, cause: 'effort', text: 'Getting better at ' + g.skill.replace('_', ' ') }, at); } // (8.3; track G: noticing he's improving)
  }

  private async scene(sc: Scene, useModel: boolean): Promise<string> {
    const t = sc.start;
    { const at0 = t.toISOString(); this.closeStretch(t, (kind, text, data) => this.db.event({ at: at0, scene: sc.key, kind, place: this.s.place, activity: this.s.activity, text, data })); }
    this.seen = []; /* (beta 16: cleared BEFORE advance(), whose body signals and sounds/smells used to be wiped right after) */
    this.advance(t);
    try { const snowCm = this.world.conditions().snowCm; if (typeof snowCm === 'number') this.house.snow(snowCm); } catch { /* */ }
    try { for (const c of this.world.tick(t, this.deps.weather())) { transition({ at: t.toISOString(), subsystem: 'world', entity: c.entity, change: 'changed', cause: c.cause }); if (/^price:(gas_regular|stm_fare|stm_monthly_student|poutine_gaby|latte|ram_ddr5_32|shop_wage)$/.test(c.entity)) { const txt = (c.entity === 'price:shop_wage' ? 'Karim: ' : 'In the news: ') + c.cause; this.civic.hear(t, txt); if (['scroll', 'youtube', 'text_friends'].includes(this.s.activity)) this.seen.push(this.core.percept({ at: t, kind: 'event', topic: 'day', text: txt, provenance: 'reported', confidence: 0.9, strength: 0.22, valence: /up|went up|increase|raised/.test(c.cause) ? -0.1 : 0.05 })); } } } catch (e) { log('world tick: ' + (e as Error).message); } /* (beta 21: what changes in the world reaches him as news) */
    const at = t.toISOString(); const ev = (kind: string, text: string, data?: Record<string, unknown>): number => this.db.event({ at, scene: sc.key, kind, place: this.s.place, activity: this.s.activity, text, data });
    ev('scene', (sc.night ? 'Night scene ' : 'Scene ') + sc.key.slice(11), { needs: this.s.needs, by: useModel ? 'model' : 'rules', cause: this.point ? this.point.cause : 'scene', detail: this.point ? this.point.detail : undefined }); // (why this moment: research and debugging)
    await this.worldEvents(sc, useModel, ev); // (6.7: things happen in the world on their own)
    if (!sc.night) this.reviewCommitments(sc, ev);
    this.perceiveWorld(sc, ev); // (4.4: what changed in the world since the last scene, where he could perceive it)
    if (!sc.night) { this.small(sc, ev); await this.tellDream(sc, useModel, ev); this.mindScene(sc, ev); /* (Phase 2: body signals come from interoception, in advance()) */ await this.wordReplies(sc, useModel); this.inbox(sc, ev); }
    let summary = '';
    const forced = this.specialScene(sc, ev);
    { const ph = this.romance.partner(); if (ph) { const here = this.peopleHere(sc.start).includes(ph.id); const last = this.s.withPartnerAt ? Date.parse(this.s.withPartnerAt) : null; if (here && last) ph.hours = Math.round(((ph.hours || 0) + Math.min(3 * 3600e3, Math.max(0, sc.start.getTime() - last)) / 3600e3) * 100) / 100; this.s.withPartnerAt = here ? sc.start.toISOString() : null; ph.disclosed = this.love.s.depth; } } /* (beta 36: time together, and how much they've confided, are what they've invested) */
    if (!sc.night && this.onDate(sc.start)) { const voiced = await this.dateTurns(sc, useModel, ev); this.loveMoments(sc, ev, voiced || useModel); /* (beta 31: with the model on, what happens between them is only what they do: no repertoire lines) */ } /* (beta 25; beta 30: the two of them voiced by the models; alongside his own decisions, not instead of them) */
    if (forced) summary = forced;
    else if (sc.night && this.s.activity === 'sleep') summary = await this.night(sc, useModel, ev);
    else summary = await this.decide(sc, useModel, ev);
    if (this.s.bedTalk && !this.s.bedTalk.done) { this.s.bedTalk.done = true; if (useModel) await this.dateTurns(sc, useModel, ev, { bed: true }); } /* (beta 35) */
    await this.dateClose(sc, useModel, ev); /* (beta 30) */
    if (!sc.night) this.shareKnowledge(sc.start); /* (beta 37: once a day, at the first scene of the day) */
    // (research) what reached him in this scene goes through his cognitive core: competition, broadcast, recurrence
    if (!sc.night) this.dreamTick(sc, ev);
    if (useModel) while (this.toNarrate.length && !(this.yieldSignal && this.yieldSignal.aborted)) await this.narrate(this.toNarrate.shift()!);
    if (!sc.night) await this.deliverAnswers(sc, false, ev); // (intentions: answers that have come, when he can see them)
    { /* (beta 18, RPT-2) arriving somewhere, or who's there changing: the scene as one gist, its parts bound into it */
      const travelling = !!this.s.travelUntil && Date.parse(this.s.travelUntil) > sc.start.getTime(); const here = this.peopleHere(sc.start); const key = this.s.place + '|' + here.slice().sort().join(',');
      if (!travelling && !this.physio.s.asleep && key !== this.lastScene && !(this.deps.ablate || []).includes('scene')) { this.lastScene = key; const pl = place(this.s.place); const names = here.map((id) => (CHARACTER_IDS as string[]).includes(id) ? display(id as CharacterId).replace(/^your /, 'his ') : (PEOPLE_DEFS.find((p0) => p0.id === id)?.name.split(' ')[0] || id));
        const w = this.weatherNow(); const wx = !w ? null : w.code >= 71 && w.code <= 77 ? 'snow outside' : w.code >= 51 && w.code <= 67 ? 'rain on the windows' : w.code <= 1 ? 'sun outside' : 'a grey sky'; const h = local(sc.start).h; const dp = h < 6 ? 'the middle of the night' : h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'late evening';
        const g = sceneGist({ placeName: pl ? pl.name : this.s.place, people: names, senses: this.seen.filter((p) => /^\((sound|smell)\)/.test(p.text)).map((p) => p.text.replace(/^\((sound|smell)\) /, '').replace(/^./, (c) => c.toLowerCase())), weather: wx, daypart: dp });
        if (g) { bindScene(this.seen, () => true); this.seen.push(this.core.percept({ at: sc.start, kind: 'event', topic: 'day', text: g, provenance: 'observed', confidence: 1, strength: 0.28, valence: 0.05, people: here })); } }
    }
    { /* (beta 18, HOT-2) how reliable his perception is right now, and how reliable he feels it is */
      const r = percReliability({ alertness: this.physio.alertness(sc.start), load: STREAM_DEMAND[this.s.activity] ?? 0.3, feltSleepy: this.intero.s.felt.sleepy || 0, absorbed: (STREAM_DEMAND[this.s.activity] ?? 0.3) * 0.5 });
      const before = this.seen.map((p) => p as unknown as { degraded?: boolean; unsure?: boolean }); const st = percPerceive(this.seen as unknown as Array<{ kind: string; text: string; strength: number; confidence: number; provenance?: string; degraded?: boolean; unsure?: boolean }>, r, sc.key);
      if (st.degraded || st.unsure || before.length) { const P = this.s.perc || (this.s.perc = { n: 0, degraded: 0, unsure: 0, both: 0 }); for (const p of before) { const q = p as { degraded?: boolean; unsure?: boolean; kind?: string; provenance?: string }; if (!/^\(?(sound|smell)\)|^Maybe: \((sound|smell)\)/.test(String((q as { text?: string }).text || '').replace(/^\((sound|smell)\) maybe /, '($1) ')) && !(q.kind === 'social' && ((q as { people?: string[] }).people || []).length)) continue; P.n++; if (q.degraded) P.degraded++; if (q.unsure) P.unsure++; if (q.degraded && q.unsure) P.both++; } }
    }
    if (this.seen.length && !(this.deps.ablate || []).includes('expect')) this.expectP.adjust(this.s.place, local(sc.start).h, this.seen); /* (beta 18, PP-1: what he expected here is a little fainter, what he didn't a little louder) */
    if (this.seen.length || this.core.s.pending.length) { const tr = this.core.cycle(sc.start, this.seen, { scene: sc.key, activity: this.s.activity, mod: this.mods(new Date(this.s.updatedAt)) }); if (tr) { this.lastCycle = tr; this.noteConsidered(tr, sc.start); this.logThoughts(tr, sc.start, sc.key); } }
    await this.thoughtStream(sc, useModel); // (beta 11: three minutes of his stream of thought, every quarter hour he's awake)
    for (const i of this.npcs.s.inferences) if (i.after === null && this.core.s.readings[i.ref] && Date.parse(this.core.s.readings[i.ref].at) >= Date.parse(i.at)) i.after = this.core.s.readings[i.ref].valence; // (his reading once he knew why: once it was revised after the explanation came, not merely at the end of that moment — beta 21)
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
    // (10.5) once a night, what he's learned about what works for him
    if (local(sc.start).h >= 1 && local(sc.start).h < 6 && !this.s.lived['strategies:' + local(sc.start).date]) { this.s.lived['strategies:' + local(sc.start).date] = sc.start.toISOString(); for (const c of this.strategies.learn(sc.start)) ev('strategy', (c.change === 'adopted' ? 'Learned: ' : c.change === 'retired' ? 'Stopped believing: ' : 'More sure: ') + 'when ' + c.strategy.situation + ', ' + (activity(c.strategy.activity)?.doing || c.strategy.activity) + ' helps (' + c.strategy.effect + ', ' + c.strategy.n + ' times, v' + c.strategy.version + ')', { strategy: c.strategy.id, change: c.change }); }
    // (10.1) Sunday night: the week that ended becomes a chapter of his story
    { const L = local(sc.start); const wk = isoWeek(local(new Date(sc.start.getTime() - 864e5)).date);
      if (L.wd === 1 && L.h >= 1 && L.h < 6 && !this.narrative.chapters.some((c) => c.week === wk)) {
        const to = local(sc.start).date; const from = local(new Date(sc.start.getTime() - 7 * 864e5)).date;
        const c = chapter(wk, from, to, this.db.events(from + 'T05:00:00Z', to + 'T05:00:00Z', 20000), this.deps.store.view(null), this.self.s, this.narrative.chapters);
        this.narrative.chapters = [...this.narrative.chapters, c].slice(-26);
        this.deps.store.add({ id: newId('n'), kind: 'life-event', summary: c.text, detail: 'How I see that week, looking back (put together from what happened).', lang: 'en', when: { start: from, precision: 'day' }, recordedAt: sc.start.toISOString(), source: 'life', provenance: 'inferred', people: Object.keys(c.people), places: [], tags: ['narrative', 'week:' + wk], importance: 0.4, feelings: {}, valence: c.tone, vividness: 0.8, links: [], status: 'active', scope: 'self', confidence: 0.8, recalls: 0 });
        ev('narrative', c.text, { week: wk });
      } }
    const e = this.deps.feelings.state.emotions; const r = dice(sc.key + ':night');
    const w1 = clamp(0.06 + e.anxiety * 0.35 + (1 - this.s.needs.hunger) * 0.08 + e.excitement * 0.1);
    const wake = this.point ? 1 - Math.pow(1 - w1, 4) : w1; // (E2: one night point stands for the four hourly scenes: the same chance of a moment awake in the night)
    if (this.point) this.s.nightDone = local(sc.start).date;
    if (r < wake) {
      const text = ['Woke up for a minute, checked my phone, went back to sleep', 'Woke up thirsty, drank water in the dark kitchen, back to bed', 'Woke up from Biscuit snoring and couldn\'t fall back asleep right away'][Math.floor(dice(sc.key + ':w') * 3)];
      ev('awake', text); this.deps.feelings.save(impulse(this.deps.feelings.state, { fatigue: 0.04 }, { why: 'woke up in the night', now: sc.start, weight: 0.6 }));
      return text;
    }
    // (his dreams are worked out when he wakes up, from the night's sleep cycles: dreams/, wakeDreams)
    ev('sleep', 'Slept'); return 'Slept';
  }

  /* day (or awake at night): plan, validate, execute, experience, remember */
  private async decide(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<string> {
    if (this.point && this.point.cause === 'travel' && this.s.travelUntil && Date.parse(this.s.travelUntil) > sc.start.getTime()) return 'on the way'; // (beta 12, §76.1: a checkpoint on the way: the world, his body and his mind ran; nothing to decide)
    this.tripStep(sc, ev);
    const opts = this.options(sc.start); if (!opts.length) { ev('stay', 'Kept doing what I was doing'); return 'no option'; }
    const top: Option[] = []; for (const o of opts) if (!top.some((x) => x.act.id === o.act.id)) { top.push(o); if (top.length >= 4) break; }
    let chosen = top[0]; let by: 'model' | 'rules' = 'rules'; let thought = ''; let note = 'the rules\' best option';
    // class and his shifts: he goes (a real person doesn't reconsider them every 45 minutes), unless he's exhausted
    const duty = opts.find((o) => o.act.tags.includes('obligation'));
    if (duty && this.s.needs.energy >= 0.15) { chosen = duty; note = 'an obligation (' + duty.act.id + ')'; }
    else if (this.deps.baseline === 'random') { chosen = opts[Math.floor(dice('baseline-rand:' + sc.key) * opts.length)]; note = 'baseline: random'; }
    else if (this.deps.baseline === 'scripted') { const want = scriptedAt(sc.start); chosen = opts.find((o) => o.act.id === want) || opts.find((o) => o.act.id === this.s.activity) || opts[0]; note = 'baseline: scripted (' + want + ')'; }
    else if (useModel && top.length > 1 && !(this.point && this.point.cause === 'heartbeat' && this.s.expectedEnd && Date.parse(this.s.expectedEnd) > sc.start.getTime() + 5 * 60000)) { // (a 15-minute check-in in the middle of something: his rules and his inertia decide; the model is asked at real decisions)
      const pick = await this.ask(sc, top);
      if (pick) {
        const o = top[pick.choice - 1];
        // 4. validate: the world checks it again (it must be one of the options it offered, still possible now)
        const recheck = o && this.options(sc.start).find((x) => x.act.id === o.act.id && x.place === o.place);
        if (recheck) { chosen = recheck; by = 'model'; thought = pick.thought; note = 'accepted'; }
        else { note = 'refused: "' + String(pick.choice) + '" is not possible right now (the rules chose)'; thought = pick.thought; const d = this.deeds.create({ kind: 'activity', what: o ? o.act.past : 'option ' + String(pick.choice), status: 'decided', at: sc.start, why: pick.thought || 'his choice' }); this.deeds.finish(d, 'failed', sc.start, 'not possible right now (the world refused it)'); }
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
        this.db.event({ at: new Date(sc.start.getTime() + imp.afterMin * 60000).toISOString(), scene: sc.key, kind: 'notice', place: this.s.place, activity: alt.act.id, text: imp.after });
        this.mind.think('impulse', 'wasting time on his phone instead of doing stuff', 'perdre son temps sur son cell au lieu de faire ses affaires', 0.4, sc.start);
        this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: 0.05, boredom: -0.03 }, { why: 'scrolled instead of what he meant to do', now: sc.start, weight: 0.7 }));
        { const d = this.deeds.create({ kind: 'activity', what: chosen.act.past, status: 'decided', at: sc.start, why: thought || note }); this.deeds.finish(d, 'abandoned', sc.start, 'an impulse: ended up ' + alt.act.doing + ' instead'); }
        note = 'impulse: meant ' + chosen.act.id + ', ended up ' + alt.act.id; chosen = alt;
      }
    }
    // (Phase 6) plans with Jay need Jay: he decides for himself (and Félix learns when Jay tends to be free)
    { const free = top.filter((o) => !o.act.tags.includes('obligation')); if (free.length >= 2 && chosen.act.id === free[0].act.id && free[0].act.id !== this.s.activity) { const diff = free[0].score - free[1].score; if (diff < 0.05 && free[1].score > 1) { const mins = Math.round(3 + (0.05 - diff) * 140); this.reflection.hesitated(sc.start, free[0].act.id, free[1].act.id, mins); ev('mind', 'Went back and forth between ' + free[0].act.doing.replace(/^(at |on |in )/, '') + ' and ' + free[1].act.doing.replace(/^(at |on |in )/, '') + ' (' + mins + ' min)', { hesitated: [free[0].act.id, free[1].act.id] }); }
      this.s.runnerUp = { chose: free[0].act.id, over: free[1].act.id, overDoing: free[1].act.past, gap: Math.round(diff * 1000) / 1000, at: sc.start.toISOString() }; } } // (beta 15, §50: a near tie takes time; the option not taken is remembered, for regret)
    if (chosen.act.with === 'jay' && this.s.activity !== chosen.act.id) {
      const Lj = local(sc.start); const jayPlans = this.minds.s.minds.jay.intents.filter((x) => x.status === 'pending' && x.kind === 'invite' && x.activity === chosen.act.id && x.date === Lj.date);
      const ans0 = this.npcs.jayAnswers(sc.start); const ans = jayPlans.length && !ans0.yes && !/can't, he's/.test(ans0.why) ? { yes: true, why: 'Jay was about to ask him anyway', whyFr: 'Jay allait lui demander de toute façon' } : ans0; // (Jay's answer and Jay's own plans for tonight agree)
      if (!ans.yes) for (const x of this.minds.s.minds.jay.intents) if (x.status === 'pending' && x.kind === 'invite' && x.date === Lj.date) x.status = 'dropped'; // (he said no for tonight: he won't turn around and invite him for tonight)
      transition({ at: sc.start.toISOString(), subsystem: 'npc', entity: 'person:jay', change: 'decision', to: { yes: ans.yes }, cause: ans.why }); const wd = new Date(local(sc.start).date + 'T12:00:00Z').getUTCDay();
      this.predictor.resolve('social:jay-free:' + wd, ans.yes ? 1 : 0, sc.start, undefined, 0.8); this.egoAccept('jay', ans.yes ? 0.3 : -0.2, sc.start); // (track G: the sociometer)
      if (ans.yes && chosen.act.id === 'rocket_league') this.egoCompare('Jay', 'gaming', OTHERS.jay.rocket_league ?? 0.72, this.npcs.chars.s.jay.closeness, sc.start);
      if (!ans.yes) {
        ev('social', 'Texted Jay to ' + (chosen.act.id === 'rocket_league' ? 'play' : 'hang out') + ': ' + ans.why, { npc: 'jay', yes: false });
        this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: 'friends', text: ans.why, textFr: ans.whyFr, provenance: 'reported', confidence: 1, strength: 0.35, valence: -0.2, people: ['jay'] }));
        { const d = this.deeds.create({ kind: 'plan', what: chosen.act.past, target: 'person:jay', status: 'decided', at: sc.start, why: thought || note }); this.deeds.attempt(d, sc.start, 'texted Jay'); this.deeds.finish(d, 'failed', sc.start, ans.why); }
        this.s.jayNoUntil = new Date(sc.start.getTime() + 3 * 3600e3).toISOString(); // (he got his answer: he doesn't ask again every 15 minutes)
        { const L1 = local(sc.start); for (const c of this.commitments.open()) if (c.to === 'person:jay' && c.activity === chosen.act.id && c.date === L1.date) { this.commitments.resolve(c.id, 'cancelled', sc.start, 'Jay couldn\'t: ' + ans.why); ev('commitment', 'Called off: ' + c.text + ' (' + ans.why + ')', { commitment: c.id }); } } // (Jay's no: called off on his side, not broken by Félix)
        const alt = opts.find((o) => o.act.with !== 'jay' && o.act.id !== 'sleep'); // (beta 5: his next-best option, his shift included: not a walk instead of work)
        if (alt) { note = 'Jay said no (' + ans.why + '): ' + alt.act.id; chosen = alt; }
      } else { this.npcs.together('jay', sc.start, chosen.act.id); this.witness('jay', 'together', sc.start, chosen.act.id); this.tellAbout(['jay'], sc.start); this.hearFrom(['jay'], sc.start, ev); for (const rd of this.readings.open('jay')) this.reveal(rd.id, sc.start, ev); }
    }
    // (§4) with a friend from the people he's met: he texts them, they decide from their own state
    if (chosen.act.with === 'friend' && this.s.activity !== chosen.act.id) {
      const f = this.pop.toSee(sc.start); const ans = f ? this.pop.answer(f.id, sc.start) : null;
      if (f && ans && ans.yes) { this.s.withFriend = f.id; this.s.friendNoUntil = new Date(sc.start.getTime() + 30 * 3600e3).toISOString(); /* (a hangout, then a day or so before the next invite) */ ev('social', 'Texted ' + f.name + ' to ' + (chosen.act.id === 'board_games' ? 'play board games at Café Bloc' : 'grab a coffee') + ': ' + ans.why, { person: f.id, yes: true }); }
      else { if (f && ans) ev('social', 'Texted ' + f.name + ' to hang out: ' + ans.why, { person: f.id, yes: false }); this.s.friendNoUntil = new Date(sc.start.getTime() + 12 * 3600e3).toISOString(); const alt = opts.find((o) => o.act.with !== 'friend' && o.act.id !== 'sleep'); if (alt) { note = 'friend couldn\'t: ' + alt.act.id; chosen = alt; } }
    }
    if (chosen.act.with !== 'friend' && this.s.activity !== chosen.act.id) this.s.withFriend = null;
    this.db.action({ at: sc.start.toISOString(), scene: sc.key, options: [...top, ...(top.includes(chosen) ? [] : [chosen])].map((o) => ({ id: o.act.id, score: o.score, why: o.why.slice(0, 4), travel: o.travel })), chosen: chosen.act.id, by, thought, valid: !note.startsWith('refused') && !note.startsWith('the model gave'), note });
    const done = this.execute(sc, chosen, thought, ev);
    await this.composeTexts(sc, useModel, ev); // (roadmap §5: his words for the texts he just sent)
    await this.intentsAtPoint(sc, useModel, ev); // (intentions: acted on when he's ready and can, or when it can't wait)
    return done;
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
        { role: 'system', content: 'You are ' + IDENTITY.name.full + ', ' + ageOn(local(sc.start).date) + ', from Verdun in Montréal, a Computer Science student at Dawson who works at a computer shop. You are living your day. Decide what you do next, like yourself — the way a real ' + ageOn(local(sc.start).date) + '-year-old would, not the "productive" answer. Answer only JSON: {"choice": <number>, "thought": "<one short line in your head, first person, casual>"}' },
        { role: 'user', content: 'It\'s ' + wd + ', ' + clock(sc.start) + '. You\'re at ' + (place(this.s.place) || { name: this.s.place }).name + (cur ? ', you were ' + cur.doing : '') + '.\nYour body: ' + body + '. On your mind: ' + feels + '.' + (mt ? ' Stuck in your head: ' + mt.text + '.' : '') + will + '\nYour goals: ' + goals + '.' + (due ? '\nHomework you know about: ' + due + '.' : '') + (mine ? '\nYou told people you would: ' + mine + '.' : '') + '\nWhat you can do now:\n' + lines.join('\n') + '\nYour choice:' }
      ], { temperature: 0.7, maxTokens: 70, json: true, slot: SLOT.other, timeoutMs: 60000, signal: this.yieldSignal });
      const j = parseJson(r.text) as { choice?: unknown; thought?: unknown } | null;
      const c = Number(j && j.choice);
      return Number.isInteger(c) && c >= 1 && c <= top.length ? { choice: c, thought: String((j && j.thought) || '').slice(0, 200) } : null;
    } catch (e) { log('life: decision failed:', (e as Error).message); return null; }
  }

  /* 5–7: the world carries it out, he lives it, and what the world recorded becomes his memory */
  /** (§6) the deed he's in ends (it ran its course, something else came first, or he stopped on his own), and the new
   *  one is decided and attempted. Only what happened: no outcome is invented here */
  /** (hassles) one happens: through the same path as anything that happens to him (a percept, his feelings, his
   *  self-esteem, a memory, a reading of someone), plus its own consequences (money, a relationship, what it changes) */
  private hassle(at: Date, key: string, x: Hassle, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (this.s.lived['hassle:' + key + ':' + x.id]) return; this.s.lived['hassle:' + key + ':' + x.id] = at.toISOString();
    { const dk = 'hassle-day:' + local(at).date + ':' + x.id.replace(/-(ok|bad)$/, ''); if (['quiz', 'slammed', 'olivier', 'customer', 'jay-snap', 'bug', 'line'].includes(x.id.replace(/-(ok|bad)$/, ''))) { if (this.s.lived[dk]) return; this.s.lived[dk] = at.toISOString(); } } // (beta 9: once a day at most: one surprise quiz, not three)
    ev('hassle', x.text, { hassle: x.id, why: x.why, stressor: (x.valence ?? -1) < 0, money: x.money, minutes: x.minutes });
    const sc = { key, date: local(at).date, minute: local(at).h * 60 + local(at).min, start: at, end: at, night: false } as Scene;
    this.incident(sc, { text: x.text, textFr: x.textFr, feel: this.welfare.limit('hassles', x.feel, this.deps.feelings.state.emotions, at).delta, importance: x.importance, people: (x.people || []).filter((p) => (CHARACTER_IDS as string[]).includes(p)), valence: x.valence ?? -0.3 }, () => 0);
    if (x.money) { if (x.money < 0) this.spend(-x.money, x.text, at, ev, false); else this.s.money = round(this.s.money + x.money); }
    if (x.relation && (CHARACTER_IDS as string[]).includes(x.relation.id)) { const C = this.npcs.chars.s[x.relation.id as CharacterId]; if (x.relation.trust) C.trust = round(clamp(C.trust + x.relation.trust)); if (x.relation.closeness) C.closeness = round(clamp(C.closeness + x.relation.closeness)); }
    if (x.effect === 'no-charger') this.s.noCharger = true;
  }
  /** (§4) the people where he spent a stretch: faces he notices, people he talks to (what kind of moment it is decides
   *  how likely: they serve him, they're in his class, they work with him, a friend introduces them, an event), the news
   *  they tell him, and how far he knows them. Only what happened: no one appears because the code wants them to */
  private meetPeople(a: Activity, at: Date, hours: number, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const here = 'place:' + this.s.place; const mid = new Date(at.getTime() + hours * 1800e3); const minutes = hours * 60;
    const ids = this.pop.presentAt(here, mid); if (here === 'place:home' && a.id !== 'sleep' && !this.s.lived['stairs:' + local(at).date] && dice('thibodeau:' + local(at).date) < 0.25) { this.s.lived['stairs:' + local(at).date] = at.toISOString(); ids.push('thibodeau'); } // (once in a while, on a given day) // (the duplex: the downstairs neighbour, on the stairs now and then)
    if (!ids.length) return;
    const em = this.deps.feelings.state.emotions; const open = clamp(0.5 + em.loneliness * 0.3 + em.confidence * 0.25 - em.anxiety * 0.25 - this.physio.sleepiness(at) * 0.3);
    const him = { open, likes: INTERESTS.map((i) => i.id), mood: clamp(0.5 + valenceOf(em) * 0.5) }; const placeName = (this.world.get(here)?.name || this.s.place).replace(/ \(.*\)$/, '');
    const buys = !!a.cost || ['pharmacy_run', 'walk_in', 'haircut', 'coffee', 'cafe_coffee', 'poutine', 'dep_run', 'eat_out', 'late_shawarma', 'bakery', 'gift_shopping'].includes(a.id);
    for (const id of ids) {
      const d = PEOPLE_DEFS.find((x) => x.id === id)!; const w = this.pop.where(id, mid); const classmate = /classmate/i.test(d.role);
      const viaFriend = (d.links || []).some((l) => l.to === a.with || (l.to === 'jay' && ['hang_jay', 'pints'].includes(a.id)) || (l.to === 'noemie' && a.id === 'noemie_show') || (l.to === 'kevin' && this.s.withFriend === 'kevin'));
      const ctx = this.s.withFriend === id && a.with === 'friend' ? 'hangout' : (a.id === 'classes' || a.id === 'lunch_break') && classmate ? 'class' : a.id === 'shift' && w.place === 'place:shop' && w.busy ? 'cowork' : viaFriend ? 'friend-intro' : a.id === 'event' ? 'event' : (a.id === 'dog_park' || a.id === 'walk_biscuit') && /dog park/.test(w.doing) ? 'dogs' : w.busy && buys ? 'serve' : 'regular'; // (working and he isn't their customer, or just there too: a regular's chance of a word, now and then)
      const visit = 'enc:' + id + ':' + this.s.since + ':' + this.s.place; if (this.s.lived[visit]) { this.pop.accrue(id, minutes, ctx); continue; } this.s.lived[visit] = at.toISOString(); // (one first moment per visit; the rest of the visit is time together)
      const r0 = this.pop.s.rel[id].stage; const o = this.pop.encounter(id, mid, minutes, ctx, him, sceneAt(at).key + ':' + id, placeName); const name = d.name.replace(/ ".*"/, ''); const r = this.pop.s.rel[id];
      if (o.first === 'met' && STAGES.indexOf(r0) < 2) {
        const text = (ctx === 'friend-intro' ? 'Met ' + name + ' (' + ((d.links || []).find((l) => ['jay', 'noemie', 'amira', 'kevin'].includes(l.to))?.how || 'a friend of a friend') + ')' : 'Met ' + name + ', ' + d.knownAs.replace(/^the /, 'the ')) + ' — ' + (r.liking >= 0.5 ? 'easy to talk to' : 'a bit awkward');
        ev('social', text, { person: id, stage: 'met', how: r.how }); this.seen.push(this.core.percept({ at: mid, kind: 'social', topic: 'friends', text, provenance: 'observed', confidence: 1, strength: 0.4, valence: r.liking >= 0.5 ? 0.3 : 0, people: [id] }));
        this.remember(mid, 'daily', text, [id], 0.35, r.liking >= 0.5 ? { happiness: 0.03, curiosity: 0.03 } : { embarrassment: 0.02 }, ['people', 'met']);
      } else if (o.stage === 'acquaintance' || o.stage === 'friend') {
        const text = o.stage === 'friend' ? name + ' feels like a real friend now' : 'Getting to know ' + name + ' (' + d.role.split(';')[0] + ')';
        ev('social', text, { person: id, stage: o.stage, hours: r.hours }); this.seen.push(this.core.percept({ at: mid, kind: 'social', topic: 'friends', text, provenance: 'inferred', confidence: 0.8, strength: o.stage === 'friend' ? 0.5 : 0.3, valence: 0.4, people: [id] }));
        this.remember(mid, 'daily', text, [id], o.stage === 'friend' ? 0.5 : 0.3, { happiness: 0.04, affection: 0.03 }, ['people', o.stage]);
      } else if (o.first === 'familiar') this.db.event({ at: mid.toISOString(), scene: sceneAt(at).key, kind: 'notice', place: this.s.place, activity: a.id, text: 'Starting to recognize ' + d.knownAs, data: { person: id, stage: 'familiar' } });
      if (o.talked && !(this.s.discovered || []).includes('board_games') && d.week.some((b) => b.place === 'place:cafe_bloc')) { (this.s.discovered = this.s.discovered || []).push('board_games'); const text = name + ' told him about the board-game nights at Café Bloc'; ev('social', text, { person: id, discovered: 'board_games' }); this.remember(mid, 'daily', text, [id], 0.25, { curiosity: 0.05 }, ['discovered']); } // (beta 10: he finds out about things from people)
      if (o.talked) { const L3 = local(mid); for (const q of ASKS) { if (q.who !== id || L3.date < q.from || L3.date > q.to || STAGES.indexOf(this.pop.s.rel[id].stage) < STAGES.indexOf(q.minStage)) continue; const asked = this.s.asked || (this.s.asked = {}); if (asked[q.id] && (q.id !== 'smash' || asked[q.id] >= L3.date.slice(0, 7))) continue; const when = q.next(L3.date); if (!when) continue; asked[q.id] = q.id === 'smash' ? L3.date.slice(0, 7) : L3.date; // (beta 10: what they ask of him, from their own goals)
          const em3 = this.deps.feelings.state.emotions; const yes = dice('ask:' + q.id + ':' + L3.date) < clamp(0.25 + r.liking * 0.45 + em3.confidence * 0.15 + (q.activity === 'event' ? em3.boredom * 0.2 : em3.anxiety * 0.3) - em3.fatigue * 0.15);
          const text2 = name + ' asked him to ' + q.ask + ' (' + q.why + '): he said ' + (yes ? 'yes' : 'he couldn\'t'); ev('social', text2, { person: id, ask: q.id, yes }); this.remember(mid, 'daily', text2, [id], 0.3, yes ? { happiness: 0.03 } : { guilt: 0.02 }, ['people', 'asked']);
          if (yes) this.commitments.add({ id: 'task:ask-' + q.id + '-' + when.date, kind: 'plan', text: q.ask.charAt(0).toUpperCase() + q.ask.slice(1) + ' (with ' + name + ')', to: 'person:' + id, activity: q.activity, date: when.date, minute: when.minute, durationMin: q.durationMin, source: 'asked', createdAt: mid.toISOString() } as never, mid); } }
      if (o.heard) { const text = name + ' told me: ' + o.heard.replace(new RegExp('^' + d.name.split(' ')[0].replace(/"/g, '') + ' '), '').replace(/^./, (c) => c.toLowerCase()); const xid = this.db.experience({ id: newTypedId('experience', mid), at: mid.toISOString(), mode: 'told', channel: 'conversation', text, place: here, ref: null, provenance: 'reported', clarity: 1, data: { from: 'person:' + id } }); ev('social', text, { person: id }); this.remember(mid, 'daily', text, [id], 0.25, {}, ['told', 'their-life'], undefined, xid); }
    }
  }
  /** (beta 11) what's on task and what's on his mind right now, as the stream's raw material: only what's really there */
  private streamSeeds(at: Date): { onTask: StreamSeed[]; concerns: StreamSeed[] } {
    const a = activity(this.s.activity); const onTask: StreamSeed[] = []; const concerns: StreamSeed[] = []; const tasks = this.mind.pending(at);
    const S = (text: string, source: StreamSeed['source'], orientation: StreamSeed['orientation'], valence: number, salience: number, key: string, people?: string[]): StreamSeed => ({ text, source, orientation, valence, salience, key, people });
    const travelling = !!this.s.travelUntil && Date.parse(this.s.travelUntil) > at.getTime();
    if (travelling) { onTask.push(S('getting to ' + (this.s.travelTo || 'where he\'s going'), 'activity', 'present', 0, 0.4, 'trip')); for (const e of this.db.events(new Date(at.getTime() - 45 * 60000).toISOString(), at.toISOString(), 60).filter((x) => x.kind === 'noticed' || x.kind === 'perception').slice(-2)) onTask.push(S(e.text, 'perception', 'present', 0, 0.45, 'seen:' + e.id)); }
    else if (a) {
      onTask.push(S(a.doing.replace(/^(in|at|on) /, ''), 'activity', 'present', 0, 0.35, 'activity'));
      if (a.id === 'study' || a.id === 'classes') for (const t of tasks.filter((x) => x.activity === 'study').slice(0, 2)) onTask.push(S(t.text, 'task', 'present', -0.1, 0.5, 'task:' + t.id));
      if (a.id === 'project' || a.id === 'code') { onTask.push(S(a.id === 'project' ? 'the gym booking app' : 'Biscuit Bot', 'task', 'present', 0, 0.5, 'proj')); for (const e of this.db.events(new Date(at.getTime() - 864e5).toISOString(), at.toISOString(), 200).filter((x) => x.kind === 'computer' || (x.kind === 'hassle' && /bug|Olivier/.test(x.text))).slice(-2)) onTask.push(S(e.text, 'task', 'present', -0.05, 0.5, 'comp:' + e.id)); }
      if (a.id === 'shift') { const T = this.s.tally; onTask.push(S(T && T.hardest ? T.hardest : 'the repairs waiting on the bench', 'task', 'present', 0, 0.5, 'bench'), S('Karim', 'person', 'present', 0, 0.3, 'karim', ['karim'])); }
      if (a.with && a.with !== 'family') onTask.push(S(a.with === 'friend' && this.s.withFriend ? (PEOPLE_DEFS.find((x) => x.id === this.s.withFriend)?.name || 'his friend') : NAMES[a.with as NpcId] || a.with, 'person', 'present', 0.2, 0.45, 'with', [a.with]));
      if (a.with === 'family' || a.id === 'family_supper') onTask.push(S('his family at the table', 'person', 'present', 0.1, 0.4, 'family', ['mom', 'dad', 'chloe']));
      if (['youtube', 'netflix', 'scroll'].includes(a.id)) { const top = INTERESTS.slice().sort((x, y) => y.love - x.love)[Math.floor(dice('watch:' + this.s.since) * 3)]; if (top) onTask.push(S('a video about ' + top.id, 'activity', 'present', 0.1, 0.4, 'watch')); }
    }
    if (!travelling) { for (const id of this.pop.presentAt('place:' + this.s.place, at).filter((x) => STAGES.indexOf(this.pop.s.rel[x].stage) >= 2).slice(0, 2)) { const dd = PEOPLE_DEFS.find((x) => x.id === id)!; onTask.push(S(dd.name.replace(/ ".*"/, '') + ' (' + this.pop.where(id, at).doing + ')', 'person', 'present', 0.1, 0.35, 'here:' + id, [id])); }
      for (const e of this.db.events(new Date(at.getTime() - 30 * 60000).toISOString(), at.toISOString(), 60).filter((x) => x.kind === 'noticed' || x.kind === 'hassle' || x.kind === 'notice').slice(-2)) onTask.push(S(e.text, 'perception', 'present', -0.05, 0.4, 'now:' + e.id)); } // (what's around him: people he knows here, what just happened)
    for (const w of this.mind.s.wm.slice(0, 4)) concerns.push(S(w.text, 'concern', 'present', 0, Math.max(0.2, w.salience), 'wm:' + w.key));
    for (const t of tasks.filter((x) => x.remembered).slice(0, 3)) { const days = Math.max(0, (Date.parse(t.due + 'T23:00:00Z') - at.getTime()) / 864e5); concerns.push({ ...S(t.text + (days < 2 ? ' (due ' + (days < 1 ? 'tomorrow' : 'in two days') + ')' : ''), 'task', 'future', -0.2, 0.3 + Math.max(0, 0.5 - days / 10), 'task:' + t.id), act: t.activity || undefined }); }
    for (const w of (this.mind.s.worries || []).slice(0, 3)) concerns.push(S(w.text, 'worry', 'future', -0.4, 0.3 + w.intensity * 0.5, 'worry:' + w.key));
    for (const c of this.commitments.open().filter((x) => x.date >= local(at).date).slice(0, 3)) concerns.push({ ...S(c.text, 'plan', 'future', 0.1, 0.35, 'plan:' + c.id, c.to && c.to.startsWith('person:') ? [c.to.slice(7)] : undefined), act: c.date === local(at).date && c.minute === null && c.activity ? c.activity : undefined });
    { const p = this.romance.partner(); if (p) { const isN = p.id; const nm = p.name; // (beta 15: the relationship in his head: where it is, what's unsettled)
        if (p.stage === 'dating') concerns.push(S((p.dtr || []).some((x) => x.answer === 'not yet') ? nm + ' said "not yet"... what does that mean' : 'are he and ' + nm + ' a thing now, officially? he doesn\'t want to rush it', 'person', 'future', 0, 0.45, 'rel:status', [isN]));
        if (p.conflict) concerns.push(S('still a bit weird with ' + nm + ' since ' + p.conflict.cause, 'worry', 'past', -0.35, 0.5, 'rel:conflict', [isN]));
        const last = p.history[p.history.length - 1]; if (last && at.getTime() - Date.parse(last.at) < 2 * 864e5) concerns.push(S(nm + ': ' + last.what, 'person', 'past', 0.2, 0.4, 'rel:last', [isN])); } }
    for (const i of this.intents.s.items.filter((x) => x.status === 'pending' && x.enteredAt).slice(0, 2)) concerns.push(S(i.goal, 'plan', 'future', 0.1, 0.4, 'intent:' + i.id, i.target ? [i.target] : undefined));
    const nC = this.npcs.chars.s.noemie; const pM = this.romance.partner(); const months = pM && pM.since ? (at.getTime() - Date.parse(pM.since)) / 864e5 / 30 : 99; const onMind = pM && pM.id === 'noemie' ? this.love.onMind(months) / 0.55 : 1; /* (beta 25: early love: she's on his mind a lot) */ if (pM && !this.onDate(at) && !this.physio.s.asleep && dice('rom-apart:' + Math.floor(at.getTime() / 9e5)) < Math.min(0.8, 0.35 * onMind)) for (const r of this.romSeeds(at, pM, false, false, false, null).slice(0, 3)) concerns.push({ ...S(r.text, r.source, r.orientation, r.valence, round(r.salience * 0.8), r.key, [pM.id]), act: r.act }); /* (beta 27: early love: she comes to mind, from what's real) */ concerns.push(S('Noémie', 'person', this.s.goals.find((g) => g.id === 'noemie_show' && g.due && g.due >= local(at).date) ? 'future' : 'present', 0.3, Math.min(0.9, (0.25 + nC.closeness * 0.3) * onMind), 'noemie', ['noemie']));
    for (const e of this.db.events(new Date(at.getTime() - 10 * 3600e3).toISOString(), at.toISOString(), 300).filter((x) => ['hassle', 'social', 'game', 'school', 'work'].includes(x.kind) || (x.data && x.data.firstVisit)).slice(-4)) concerns.push(S(e.data && e.data.special && /answered/.test(e.text) ? (this.romance.partner()?.name || 'Noémie') + ' said yes to tonight, and she\'s skipping practice for it' : e.text, 'memory', 'past', /couldn|angry|blanked|late|fight|snapped/.test(e.text) ? -0.3 : 0.1, 0.35, 'ev:' + e.id));
    { /* (beta 23) a date: what they're doing, her, the moment, what they talk about, how he feels; absorbed in her, his worries come up less (people's minds wander least in conversation and intimacy: Killingsworth & Gilbert 2010) */
      const dateNow = this.onDate(at); const p = this.romance.partner(); const sp = this.s.special; const st = sp ? specialStepAt(sp, at) : null;
      if (dateNow && p) { const nm = p.name; const outside = this.s.place === 'park' || this.s.place === 'beach'; const w = this.weatherNow(); const dark = local(at).h >= 17 || local(at).h < 7;
        if (st) onTask.unshift(S(st.text.replace(/^./, (c) => c.toLowerCase()), 'activity', 'present', 0.5, 0.6, 'date:step')); else if (this.s.activity === 'hang_noemie' && this.s.withHer) onTask.unshift(S(this.s.withHer + ', with ' + nm, 'activity', 'present', 0.5, 0.6, 'date:in')); else if (this.s.activity === 'date') { const c0 = this.commitments.s.items.filter((c) => c.id.startsWith('task:date-') && c.date === local(at).date).slice(-1)[0]; if (c0) onTask.unshift(S(c0.text.replace(/^A date with [^:]+: /, '') + ', with ' + nm, 'activity', 'present', 0.5, 0.6, 'date:plan')); }
        for (const r of this.romSeeds(at, p, true, outside, dark, w)) onTask.push({ ...S(r.text, r.source, r.orientation, r.valence, r.salience, r.key, [p.id]), act: r.act }); /* (beta 27: from his record, not from a list) */
        for (const c of concerns) c.salience = round(c.salience * (c.people && c.people.includes(p.id) ? 0.5 : 0.25)); for (let i = concerns.length - 1; i >= 0; i--) if ((/^imagining talking to /.test(concerns[i].text) && (concerns[i].people || []).includes(p.id)) || concerns[i].key === 'noemie' || (concerns[i].key.startsWith('ev:') && concerns[i].text.includes(nm))) concerns.splice(i, 1); /* (beta 29: she's right here: not her bare name, not her text from this morning) */ for (let i = onTask.length - 1; i >= 0; i--) if (onTask[i].key === 'with' && (onTask[i].people || []).includes(p.id)) onTask.splice(i, 1); }
      else if (sp && !st && Date.parse(sp.guest.from) > at.getTime() && Date.parse(sp.guest.from) - at.getTime() < 8 * 3600e3) { const mins = Math.round((Date.parse(sp.guest.from) - at.getTime()) / 60000); concerns.push(S('tonight with ' + (p ? p.name : 'Noémie') + ': Atwater after class' + (mins < 90 ? ', in ' + mins + ' minutes' : ''), 'plan', 'future', 0.6, 0.55, 'date:soon', p ? [p.id] : undefined), S('she\'s staying over tonight', 'plan', 'future', 0.55, 0.45, 'date:stay', p ? [p.id] : undefined)); }
    }
    { /* (beta 18) what minds wander to, from the research: the future most (Smallwood et al. 2009; Baird et al. 2011), other people (Mar, Mason & Litvack 2012), old memories a place or person brings back, open questions, a song stuck in his head (Liikkanen 2012), and "what if"s. Each from his own record */
      const L9 = local(at); const tmr = local(new Date(at.getTime() + 864e5)).date; const plan = this.dayPlan(tmr); const d = (k: string): number => dice('idle:' + k + ':' + Math.floor(at.getTime() / 9e5));
      if (plan && d('tmr') < 0.3) { const parts = plan.split('; ').filter((x) => !/^(classes at Dawson|your shift at the shop|nothing planned)/.test(x)); if (!parts.length) parts.push(''); const pick = parts[Math.floor(d('tmr-p') * parts.length)]; if (pick) concerns.push(S('tomorrow: ' + pick, 'plan', 'future', 0, 0.28, 'idle:tomorrow')); }
      for (const c of this.planner.s.considering.filter((x) => !x.became && x.date >= L9.date).slice(0, 1)) concerns.push(S('maybe ' + c.what + '?', 'plan', 'future', 0.15, 0.35, 'idle:maybe:' + c.id));
      { const who = withPeopleSoon(this, at); if (who && d('rehearse') < 0.3) concerns.push(S('imagining talking to ' + who.name + (who.what ? ' (' + who.what + ')' : '') + (who.when ? ', ' + who.when : ''), 'person', 'future', 0.1, 0.3, 'idle:rehearse:' + who.id, [who.id])); }
      { const here = 'place:' + this.s.place; const as = this.plast.associates([here], 'person:', 2).filter((x) => x.w >= 0.2); const old = this.deps.store.view(null).filter((m) => m.scope === 'self' && m.importance >= 0.5 && m.kind !== 'dream' && Date.parse(m.when.start.length > 10 ? m.when.start : m.when.start + 'T12:00:00Z') < at.getTime() - 30 * 864e5 && (as.some((x) => (m.people || []).includes(x.id.slice(7))) || (m.places || []).some((p0) => here.includes(p0)) || d('old:' + m.id) < 0.02)); const m = old[Math.floor(d('pick') * old.length)]; if (m && d('remin') < 0.5) concerns.push(S(m.summary.slice(0, 140), 'memory', 'past', 0.1, 0.4, 'idle:mem:' + m.id, m.people)); }
      for (const q of this.questions.open().slice(0, 1)) if (d('q') < 0.5) concerns.push(S('wondering: ' + q.text, 'meta', 'present', 0, 0.35, 'idle:q:' + q.id));
      if (d('earworm') < 0.15) { const songs = ['"Confetti" by Charlotte Cardin', '"Something About Us" (Daft Punk)', '"Blinding Lights"', '"10%" by Kaytranada', '"Gayé" by Fouki']; concerns.push(S(songs[Math.floor(d('song') * songs.length)] + ' stuck in his head', 'meta', 'present', 0.1, 0.3, 'idle:song')); }
      { /* (beta 28) other people's minds: what someone he saw or talked to today might have thought (people spend much of their mind-wandering on others, and on what they think: Mar, Mason & Litvack 2012) */
        const soc = this.db.events(new Date(at.getTime() - 8 * 3600e3).toISOString(), at.toISOString(), 300).filter((e) => e.kind === 'social' && !(e.data && (e.data as Record<string, unknown>).special) && e.text.length >= 35 && !/\b(answered|texted|replied|a while later|left (him )?on read)\b/i.test(e.text)).slice(-3); const e0 = soc[Math.floor(d('tom') * soc.length)];
        const who = e0 ? (Object.entries(NAMES) as Array<[string, string]>).find(([, n]) => n && e0.text.includes(n)) : null; if (e0 && who && d('tom-go') < 0.45) concerns.push(S('wondering what ' + who[1] + ' really thought: ' + e0.text.slice(0, 110), 'person', 'past', 0, 0.32, 'idle:tom:' + e0.id, [who[0]])); }
      if (L9.h >= 20 && d('eval') < 0.35) { /* (beta 28) how today went, in the evening (people review their day: Klinger; the evening is when it happens most) */ const today = this.deeds.recent(40).filter((x) => (x.endedAt || '').slice(0, 10) === at.toISOString().slice(0, 10)); const done = today.filter((x) => x.status === 'completed').map((x) => x.what.toLowerCase()).slice(0, 3); const dropped = today.filter((x) => ['abandoned', 'interrupted', 'failed'].includes(x.status)).map((x) => x.what.toLowerCase()).slice(0, 1);
        if (done.length || dropped.length) concerns.push(S('how today went: ' + (done.length ? done.join(', ') : 'not much') + (dropped.length ? '; never finished ' + dropped[0] : ''), 'meta', 'past', dropped.length ? -0.1 : 0.15, 0.3, 'idle:eval')); }
      { /* (beta 28) picturing what's coming, as a scene (episodic future thinking: Schacter, Addis & Buckner 2007; Atance & O'Neill 2001) */ const offMs = Date.UTC(L9.y, L9.m - 1, L9.d, L9.h, L9.min) - Math.floor(at.getTime() / 60000) * 60000; const nx = this.commitments.open().filter((c) => c.minute !== null && Date.parse(c.date + 'T00:00:00Z') + (c.minute || 0) * 60000 - offMs > at.getTime()).sort((x, y) => (x.date + String(x.minute).padStart(4, '0')).localeCompare(y.date + String(y.minute).padStart(4, '0')))[0];
        if (nx && d('picture') < 0.3) { const whenMs = Date.parse(nx.date + 'T00:00:00Z') + (nx.minute || 0) * 60000 - offMs; const hrs = (whenMs - at.getTime()) / 3600e3; if (hrs > 0.5 && hrs < 30) concerns.push(S('picturing it: ' + nx.text.replace(/^./, (c) => c.toLowerCase()) + (hrs < 1.5 ? ', within the hour' : hrs < 12 ? ', in ' + Math.round(hrs) + ' hours' : ', tomorrow'), 'plan', 'future', nx.to === 'person:noemie' ? 0.5 : 0.1, 0.36, 'idle:picture:' + nx.id, nx.to && nx.to.startsWith('person:') ? [nx.to.slice(7)] : undefined)); } }
      const cf = this.counterfactuals.items[this.counterfactuals.items.length - 1]; if (cf && at.getTime() - Date.parse(cf.at) < 2 * 864e5 && d('cf') < 0.5) concerns.push(S(cf.text, 'memory', 'past', -0.15, 0.35, 'idle:cf:' + cf.at));
    }
    const f = this.intero.s.felt; if (f.hungry > 0.6) concerns.push(S('being hungry', 'body', 'present', -0.2, f.hungry * 0.6, 'hungry')); if (f.sleepy > 0.6) concerns.push(S('how tired he is', 'body', 'present', -0.2, f.sleepy * 0.6, 'tired')); if (f.pain > 0.3) concerns.push(S('the pain', 'body', 'present', -0.5, f.pain, 'pain'));
    // (habituation: what he's already been thinking about lately comes back less, unless it matters a lot; a hoodie doesn't come up fifteen times a day)
    const recent = this.db.events(new Date(at.getTime() - 3 * 3600e3).toISOString(), at.toISOString(), 400).filter((e) => e.kind === 'stream'); const seen = new Map<string, number>(); for (const e of recent) { const k = String((e.data && e.data.content) || e.text); seen.set(k, (seen.get(k) || 0) + 1); }
    for (const x of [...onTask, ...concerns]) { const n = seen.get(x.text) || 0; if (n) x.salience = round(x.salience / (1 + n * (x.source === 'worry' ? 0.3 : 0.8))); }
    return { onTask, concerns };
  }
  /** (beta 11) three minutes of his stream of thought, for every quarter hour he's awake: what comes up is sampled from his
   *  state (life/stream.ts); his model only puts the latest window into inner speech. The thoughts are recorded (kind
   *  'stream') at their own seconds, so the LIFE app shows them as they come */
  private async thoughtStream(sc: Scene, useModel: boolean): Promise<void> {
    if (this.s.activity === 'sleep' || this.physio.s.asleep || process.env.PAT_FELIX_STREAM === 'off') return;
    const dateNow = this.onDate(sc.start); const Q = (dateNow ? 3 : 15) * 60000; if ((this.s.streamQ || 15) !== Q / 60000) { this.s.streamQ = Q / 60000; this.s.streamSlot = Math.floor(sc.start.getTime() / Q) - 1; } /* (beta 26: on a date or with Noémie, a 1-minute window every 3 minutes) */ const slot = Math.floor(sc.start.getTime() / Q); const from = Math.max((this.s.streamSlot ?? slot - 1) + 1, slot - 3); if (from > slot) return;
    /* (beta 18) idle moments think more: when what he's doing asks little of his mind (scrolling, the metro, lying around), a second window each quarter hour */
    const idleAct = !dateNow && ((!!this.s.travelUntil && Date.parse(this.s.travelUntil) > sc.start.getTime()) || ((STREAM_DEMAND[this.s.activity] ?? 0.3) <= 0.35)); const wins: Array<[number, boolean]> = []; for (let k = from; k <= slot; k++) { wins.push([k, false]); if (idleAct && k * Q + Q / 2 + 190000 <= sc.start.getTime()) wins.push([k, true]); /* (only once that half of the quarter has passed: two separate windows, never one long one) */ }
    const batch: Array<{ th: Array<{ onTask: boolean; caught?: boolean; seed: StreamSeed; at: string }>; start: Date; ids: number[] }> = [];
    for (let wi = 0; wi < wins.length; wi++) { const [k, half] = wins[wi];
      const both = wins.some(([k2, h2]) => k2 === k && h2); const start = half ? new Date(k * Q + Q / 2) : both ? new Date(k * Q) : new Date(Math.min(Math.max(k * Q, sc.start.getTime() - (slot - k) * Q), (k + 1) * Q - ((dateNow ? 60 : 180) * 1000 + 10000))); /* (a window stays inside its slot, whatever its length) */ /* (two windows in a quarter: the first at its start, the second halfway: never one long one) */ /* (a window stays inside its quarter hour) */ const em = this.deps.feelings.state.emotions; const seeds = this.streamSeeds(start);
      const th = sampleStream(String(k) + (half ? 'h' : ''), start, { activity: dateNow ? 'date' : !!this.s.travelUntil && Date.parse(this.s.travelUntil) > start.getTime() ? 'travel' : this.s.activity, onTask: seeds.onTask, concerns: seeds.concerns, boredom: em.boredom, sleepy: this.physio.sleepiness(start), mode: this.mods(start).mode, window: dateNow ? 60 : 180, catchBoost: (this.deps.ablate || []).includes('attn') ? 0 : this.attn.catchBoost(this.s.activity), demandScale: ((pf) => pf ? Math.min(1.2, this.procs.effect(pf).demand + 0.25) : 1)(this.procFor(this.s.activity)), anxiety: em.anxiety, sadness: em.sadness, control: this.mind.s.control, carried: this.carriedThoughts(start) }); this.afterStream(th, start, sc.key);
      batch.push({ th, start, ids: th.map((x) => this.db.event({ at: x.at, scene: sc.key, kind: 'stream', place: this.s.place, activity: this.s.activity, text: x.caught ? '(back to it)' : firstPerson(x.seed.text), data: { onTask: x.onTask, source: x.seed.source, orientation: x.seed.orientation, valence: x.seed.valence, caught: !!x.caught, content: x.seed.text, worded: false, people: x.seed.people || [] } })) }); /* (written now, as each window passes, so the next one knows what he just thought; worded below) */
    }
    /* (beta 29) every window worded, not only the last: one call for all of them, plus any earlier thoughts left unworded
       (a busy model, a timeout) from the last three hours, which are worded late rather than shown as raw notes */
    const items: Array<{ x: { onTask: boolean; caught?: boolean; seed: StreamSeed; at: string }; id: number | null; data?: Record<string, unknown> }> = [];
    if (useModel) for (const e of this.db.events(new Date(sc.start.getTime() - 3 * 3600e3).toISOString(), sc.start.toISOString(), 600).filter((e) => e.kind === 'stream' && e.data && (e.data as Record<string, unknown>).worded === false && !(e.data as Record<string, unknown>).caught && !batch.some((b) => b.ids.includes(e.id as number))).slice(-6)) { const d0 = e.data as Record<string, unknown>; items.push({ x: { onTask: !!d0.onTask, seed: { text: String(d0.content || e.text), source: (d0.source as StreamSeed['source']) || 'concern', orientation: (d0.orientation as StreamSeed['orientation']) || 'present', valence: Number(d0.valence) || 0, salience: 0.3, key: 'late', people: (d0.people as string[]) || [] }, at: e.at }, id: e.id ?? null, data: d0 }); }
    for (const b of batch) b.th.forEach((x, n) => { if (!x.caught) items.push({ x, id: b.ids[n], data: { onTask: x.onTask, source: x.seed.source, orientation: x.seed.orientation, valence: x.seed.valence, caught: false, content: x.seed.text, people: x.seed.people || [] } }); });
    let words: string[] = []; const todo = items.slice(-12);
    if (useModel && todo.length) try {
      const recentLines = this.db.events(new Date(sc.start.getTime() - 3 * 3600e3).toISOString(), sc.start.toISOString(), 600).filter((e) => e.kind === 'stream' && (e.data as Record<string, unknown> | undefined)?.worded).slice(-8).map((e) => e.text);
      /* (beta 31) his own thoughts: the model thinks them as him. The sampler only decides how many, and which stay on what
         he's doing and which drift (the research's rates: life/stream.ts); what's in reach of his mind is given as
         material, not as lines to reword: he can pick, combine, react, doubt, want, or go somewhere else */
      const slots = todo.map(({ x }, n) => (n + 1) + '. ' + (x.caught ? '[he notices his mind drifted, and comes back]' : x.onTask ? '[with what he\'s doing]' : '[mind wandering]')).join('\n');
      const reach = [...new Set(todo.filter(({ x }) => !x.caught).map(({ x }) => x.seed.text.replace(/^(what just happened|replaying earlier|next, with her|coming up with [^:]+|still a bit stuck on it|remembering, with [^:]+): /i, '')))].sort(() => 0).slice(0, 14).map((t0) => '- ' + t0).join('\n');
      const stNow = this.s.special ? specialStepAt(this.s.special, sc.start) : null;
      const sys = 'You are the inner voice of ' + IDENTITY.name.full + ', 19, from Verdun (Montréal): his own thoughts as they pass through his head, in first person. Nobody reads them; he isn\'t performing. For each numbered slot, think one thought, in order. "[with what he\'s doing]" stays with the moment; "[mind wandering]" drifts wherever his mind goes: something in reach, a memory it brings back, a wish, a worry, a question to himself, something he notices; "[he notices his mind drifted]" he catches himself. What\'s listed as in reach is NOT a script: pick, combine, react, doubt, want, feel, or think something it sparks. Don\'t make up facts about the world or other people: no new names, places or events, nothing she said that isn\'t given, no numbers he can\'t know; a wish or an imagining is clearly his own ("j\'aimerais…", "si jamais…"). His reactions, wishes and feelings are his own. Plain words, the way a 19-year-old really thinks: no stacked metaphors, no poetry, at most one simple image now and then. Language: mostly Québec French (about three in four; joual fine: chu, j\'sais pas, pis, toute), English slipping in like it does for a Montréal 19-year-old. Form varies: a fragment, a question, one word, an image, a feeling he can\'t name. The tone is how he feels right now. With someone he loves: tender, specific, sometimes shy or funny; no clichés. He swears only when annoyed. JSON only: {"thoughts": ["...", ...]} with exactly one per slot.';
      const r = await complete(this.deps.chat(), [{ role: 'system', content: sys }, { role: 'user', content: 'He\'s ' + (stNow ? stNow.text.replace(/^./, (c) => c.toLowerCase()) : ((activity(this.s.activity) || { doing: 'around' }).doing)) + ', ' + clock(sc.start) + '. How he feels: ' + (salient(this.deps.feelings.state, 4).map((x) => x.e).join(', ') || 'calm') + '.' + (this.onDate(sc.start) ? '\nFacts: ' + this.dateFacts(sc.start) + ((): string => { const ls = (this.love.s.lines || []).slice(-4); return ls.length ? '\nWhat was just said between them (real, word for word):\n' + ls.map((l) => (l.by === 'him' ? 'Félix' : 'Noémie') + ' (' + l.does + ')' + (l.says ? ': « ' + l.says + ' »' : '')).join('\n') : ''; })() : '') + '\nIn reach of his mind right now:\n' + reach + (recentLines.length ? '\nHis last thoughts (his mind moves on; don\'t repeat them): ' + recentLines.map((t0) => '"' + t0.slice(0, 80) + '"').join(' · ') : '') + '\nSlots:\n' + slots }], { temperature: 0.8, maxTokens: Math.min(800, 60 + todo.length * 55), json: true, slot: SLOT.other, timeoutMs: 90000, signal: this.yieldSignal });
      const j = parseJson(r.text) as { thoughts?: unknown[] } | null; words = Array.isArray(j && j.thoughts) ? (j!.thoughts as unknown[]).map((x) => { const t = typeof x === 'string' ? x : x && typeof x === 'object' ? String((x as Record<string, unknown>).text ?? (x as Record<string, unknown>).thought ?? (x as Record<string, unknown>).line ?? Object.values(x as Record<string, unknown>).find((v) => typeof v === 'string') ?? '') : ''; return tidy(t.replace(/\*([^*\n]{1,40})\*/g, '$1')).slice(0, 160); }) : []; /* (a thought sent as an object was shown as "[object Object]"; beta 31: an *emphasized* word is his emphasis, kept, not cut as a stage direction) */
    } catch { words = []; }
    const off = items.length - todo.length;
    items.forEach(({ x, id, data }, n0) => { const n = n0 - off; const w0 = n >= 0 ? words[n] : undefined; const w = w0 && !/\[object /.test(w0) && !/^\s*\[[^\]]*\]\s*$/.test(w0) && !/^\s*\[(with what|mind wandering|he notices)/i.test(w0) && !(!(x.seed.people || []).length && /\b(he|his|him|himself|Félix|lui)\b/i.test(w0)) && !textProblems(w0, 'talk', '').some((p) => /AI|assistant/i.test(p)) ? w0 : null; /* (his own head is first person: "why is he working on this" with nobody else in it is a slip) */
      if (id !== null && w) this.db.retext(id, w, { ...(data || {}), worded: true, own: true, ...(batch.some((b) => b.ids.includes(id)) ? {} : { late: true }) }); });
    this.s.streamSlot = slot;
  }
  /** (beta 15, §29/§36) unfinished thoughts: what he was thinking about when a window ended mid-thought, or when he fell
   *  asleep. They fade (half-life ~2 h awake; a night keeps a third of most, more of a worry: the worry is back on waking),
   *  can come back in a later window ("back to it"), or are lost ("what was I thinking about?") */
  private carriedThoughts(at: Date): StreamSeed[] {
    const list = this.s.openThoughts || []; const out: StreamSeed[] = []; const keep: NonNullable<LifeState['openThoughts']> = [];
    for (const x of list) { const h = (at.getTime() - Date.parse(x.at)) / 3600e3; const nights = this.physio.s.nights.filter((n) => Date.parse(n.onset) > Date.parse(x.at) && Date.parse(n.wake) <= at.getTime()); const slept = nights.reduce((n0, n) => n0 + n.hours, 0); const awakeH = Math.max(0, h - slept); const s0 = x.salience * Math.pow(0.5, awakeH / 2) * (nights.length ? (x.seed.source === 'worry' ? 0.6 : 0.33) : 1);
      if (s0 < 0.08) { if (x.interrupted && !x.lost && dice('forgot:' + x.seed.key + x.at) < 0.3) this.db.event({ at: at.toISOString(), scene: '', kind: 'stream', place: this.s.place, activity: this.s.activity, text: 'what was I thinking about?', data: { forgot: x.seed.text, source: 'meta' } }); continue; }
      keep.push(x); out.push({ ...x.seed, key: 'carried:' + x.seed.key, salience: Math.min(0.8, s0 + 0.1) }); }
    this.s.openThoughts = keep; return out;
  }
  private afterStream(th: Array<{ onTask: boolean; caught?: boolean; seed: StreamSeed; at: string }>, start: Date, key: string): void {
    this.attn.observe(this.s.activity, th); /* (beta 17: what his own attention did, into his model of it) */
    { const P = this.s.pull || (this.s.pull = {}); for (const t of th) { const act = (t.seed as StreamSeed & { act?: string }).act; if (!act || t.caught) continue; const o = P[act]; const v0 = o ? o.v * Math.pow(0.5, (start.getTime() - Date.parse(o.at)) / (2 * 3600e3)) : 0; P[act] = { v: round(Math.min(1.5, v0 + 0.25 * (t.seed.salience + 0.5))), at: start.toISOString() }; } for (const k of Object.keys(P)) if (start.getTime() - Date.parse(P[k].at) > 12 * 3600e3) delete P[k]; } /* (beta 28: a thought about doing something makes doing it likelier: implementation intentions and the pull of current concerns, Klinger 2013) */
    const list = this.s.openThoughts || []; for (const t of th) if (t.seed.key.startsWith('carried:')) { const k = t.seed.key.slice(8); const x = list.find((y) => y.seed.key === k); if (x) { x.returned = (x.returned || 0) + 1; x.salience *= 0.6; } } // (came back to it: it's less unfinished now)
    const last = th[th.length - 1]; if (last && !last.onTask && !last.caught && last.seed.key !== 'blank' && !last.seed.key.startsWith('carried:')) { const interrupted = !!this.point && ['obligation', 'arrival', 'body', 'plan'].includes(this.point.cause); this.s.openThoughts = [...list.filter((y) => y.seed.key !== last.seed.key), { seed: { ...last.seed }, at: start.toISOString(), salience: last.seed.salience + 0.2, interrupted }].slice(-6); }
    void key;
  }
  /** (beta 11) paying for something: cash where cash is normal (an ATM first if he's out), his debit, then his card */
  private spend(amount: number, what: string, at: Date, ev: ((k: string, t: string, d?: Record<string, unknown>) => number) | null, cashOk: boolean): void {
    if (cashOk && this.fin.s.cash < amount && this.s.money >= 60) { this.s.money = round(this.s.money - 40); this.fin.s.cash = round(this.fin.s.cash + 40); this.fin.log(at, 'ATM at the Desjardins', 40, 'withdrawal'); if (ev) ev('money', 'Took $40 out at the Desjardins ATM', { atm: 40 }); }
    { const pr0 = this.fin.pressure(this.s.money, local(at).date); if (pr0 > 0.4 && amount >= 8 && /poutine|shawarma|coffee|ate out|pizza|sushi|game|brunch/i.test(what)) this.opinions.evidence('treat-myself', 0.4, 0.08, { at: at.toISOString(), kind: 'lived', what: what.toLowerCase() + ' anyway, money tight or not' }); } // (beta 15, §28: what he does feeds what he tells himself)
    const r = this.fin.pay(amount, this.s.money, at, what, { cashOk }); this.s.money = r.chequing;
    if (ev && (r.how === 'credit' || r.how === 'split')) ev('money', 'On his credit card: ' + what.replace(/^./, (c) => c.toLowerCase()) + ' ($' + amount.toFixed(2) + '; the card is at $' + this.fin.s.credit.toFixed(2) + ')', { credit: this.fin.s.credit });
    if (ev && r.how === 'declined') ev('money', 'His card was declined (' + what + ')', { declined: amount });
  }
  /** how many minutes the class or shift had already been going when he gets there (0 if he's on time) */
  private lateBy(a: Activity, arrive: Date): number {
    const L = local(arrive); const m = L.h * 60 + L.min; const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); if (!a.when || !a.when(wd, m, L.date)) return 0;
    const starts = a.id === 'classes' ? PERIODS.map((p) => p[0]) : wd === 6 ? [10 * 60] : [17 * 60]; // (the real start, not the window that opens early for the trip)
    const st = starts.filter((x) => x <= m).pop(); return st === undefined ? 0 : Math.max(0, m - st);
  }
  private obligationOver(id: string, now: Date): boolean {
    const a = activity(id); if (!a || !a.tags.includes('obligation') || !a.when) return false; const L = local(now);
    return !a.when(new Date(L.date + 'T12:00:00Z').getUTCDay(), L.h * 60 + L.min, L.date);
  }
  /** (beta 18) the small things people do between and inside activities, each from his state and each with an effect: a
   *  glass of water when he's getting dehydrated, letting Biscuit out when he needs it, catching up on the group chat,
   *  standing up after sitting too long, a playlist for working, the snow outside, tidying a little. At most one a scene,
   *  not every scene. They're recorded as "beats" (his conversations read the latest as "a moment ago") */
  private small(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (this.physio.s.asleep || this.s.activity === 'sleep' || (!!this.s.travelUntil && Date.parse(this.s.travelUntil) > sc.start.getTime())) return;
    const d = (k: string): number => dice('small:' + k + ':' + sc.key); if (d('any') > 0.4) return;
    const busy = ['classes', 'shift'].includes(this.s.activity); const home = this.s.place === 'home'; const at = sc.start; const mins = (at.getTime() - Date.parse(this.s.since)) / 60000; const L = local(at);
    const lastDrink = this.allo.s.lastDrink ? (at.getTime() - Date.parse(this.allo.s.lastDrink)) / 60000 : 999; const w = this.weatherNow();
    const C: Array<[boolean, number, () => string]> = [
      [this.allo.s.deficit > 0.45 && lastDrink > 45, 0.45, () => { this.allo.drink(at, 0.25); return busy ? 'Drank from his water bottle' : 'Got up for a glass of water'; }],
      [home && !this.moved() && this.biscuit.alive() && this.biscuit.needsOut() > 0.7 && !busy, 0.7, () => { this.biscuit.s.out = 0.3; return 'Let Biscuit out in the yard for a few minutes'; }],
      [this.media.s.chat.unread >= 3 && !busy, 0.6, () => { const n = this.media.readChat(); this.s.needs.social = round(clamp(this.s.needs.social + 0.02)); return 'Caught up on the group chat (' + n + ' messages)'; }],
      [mins > 90 && ['study', 'code', 'project', 'youtube', 'netflix', 'rocket_league', 'scroll'].includes(this.s.activity), 0.5, () => { this.deps.feelings.save(impulse(this.deps.feelings.state, { fatigue: -0.02 }, { why: 'stretching after sitting too long', now: at })); return 'Stood up and stretched; his back cracked'; }],
      [['study', 'code', 'project', 'clean_room', 'laundry'].includes(this.s.activity) && mins < 20, 0.35, () => { this.s.needs.fun = round(clamp(this.s.needs.fun + 0.02)); return 'Put on a playlist to get going'; }],
      [home && !!w && w.code >= 71 && w.code <= 77 && L.h >= 7 && L.h < 21, 0.4, () => { this.seen.push(this.core.percept({ at, kind: 'event', topic: 'day', text: 'The snow coming down outside his window', textFr: 'La neige qui tombe dehors', provenance: 'observed', confidence: 1, strength: 0.25, valence: 0.15 })); return 'Watched the snow come down outside the window for a minute'; }],
      [home && this.house.s.mess > 0.6 && !busy, 0.25, () => { this.house.s.mess = round(Math.max(0, this.house.s.mess - 0.05)); return 'Threw the clothes on his chair into the hamper'; }]
    ];
    const ok = C.filter(([c]) => c); if (!ok.length) return; const tot = ok.reduce((a, b) => a + b[1], 0); let r = d('pick') * tot; for (const [, wgt, fn] of ok) { r -= wgt; if (r <= 0) { const text = fn(); ev('beat', text, { small: true }); return; } }
  }
  private startDeed(sc: Scene, a: Activity, thought: string, travels: boolean): void {
    const now = sc.start;
    { const f = this.fwdStart; const n0 = this.s.needs as unknown as Record<string, number>; if (f && f.act === this.s.activity) this.fwd.learn(f.act, f.needs, n0, (now.getTime() - f.at) / 3600e3); this.fwdStart = { act: a.id, at: now.getTime(), needs: { ...n0 } }; } /* (beta 18, AE-2: what that activity really did to his body) */
    { const prevA = activity(this.s.activity); const mins = (now.getTime() - Date.parse(this.s.since)) / 60000; // (beta 10, §16.2: when a work session ends, what it was made of)
      if (prevA && ['study', 'project', 'code'].includes(prevA.id) && mins >= 30) { const em = this.deps.feelings.state.emotions; const ses = workSession(this.s.since + ':' + prevA.id, Math.min(300, mins), { alertness: this.physio.alertness(new Date(this.s.since)), control: this.mind.s.control, hunger: this.intero.s.felt.hungry, boredom: em.boredom });
        this.db.event({ at: now.toISOString(), scene: sc.key, kind: 'steps', place: this.s.place, activity: prevA.id, text: prevA.past + ' for ' + (mins >= 60 ? (mins / 60).toFixed(1) + ' h' : Math.round(mins) + ' min') + ': ' + ses.summary, data: { steps: ses.steps, goodMinutes: ses.goodMinutes } }); } } const prev = this.s.deed ? this.deeds.get(this.s.deed) : null;
    if (prev && prev.status === 'attempted') {
      const since = Date.parse(this.s.since); const hours = (now.getTime() - since) / 3600e3; const end = this.s.expectedEnd ? Date.parse(this.s.expectedEnd) : 0; const cause = this.point ? this.point.cause : null; const detail = this.point && this.point.detail ? ' (' + this.point.detail + ')' : '';
      const forced: Record<string, string> = { obligation: 'something he had to go to', plan: 'a plan', threshold: 'his body (a need)', late: 'how late it got', wake: 'waking up' };
      if (this.s.activity === 'sleep') this.deeds.finish(prev.id, hours >= 5 || cause === 'wake' ? 'completed' : 'interrupted', now, hours >= 5 || cause === 'wake' ? 'slept ' + hours.toFixed(1) + ' h' : 'woke after ' + hours.toFixed(1) + ' h' + (cause ? ': ' + (forced[cause] || cause) : ''));
      else if (this.obligationOver(this.s.activity, now)) this.deeds.finish(prev.id, 'completed', now, 'it was over (' + Math.round(hours * 60) + ' min)'); // (class or his shift ends on the schedule, not on his say)
      else if (end ? now.getTime() >= end - 5 * 60000 || (now.getTime() - since) >= 0.85 * (end - since) : hours >= 0.5) this.deeds.finish(prev.id, 'completed', now, 'it ran its course (' + Math.round(hours * 60) + ' min)'); // (the last few minutes: the same line his inertia uses)
      else if (cause && forced[cause]) this.deeds.finish(prev.id, 'interrupted', now, forced[cause] + ' came first' + detail + ', after ' + Math.round(hours * 60) + ' min');
      else this.deeds.finish(prev.id, 'abandoned', now, 'stopped on his own after ' + Math.round(hours * 60) + ' min' + (end ? ' (about ' + Math.round((end - now.getTime()) / 60000) + ' min early)' : '') + ', for ' + a.doing);
    }
    const d = this.deeds.create({ kind: a.tags.includes('obligation') ? 'obligation' : a.with && a.with !== 'family' ? 'social' : 'activity', what: a.past, target: a.with && a.with !== 'family' ? 'person:' + a.with : null, status: 'decided', at: now, why: thought || (this.point ? 'at a ' + this.point.cause + ' moment' : 'his rules\' choice') });
    this.deeds.attempt(d, now, travels ? 'set off' : 'started'); this.s.deed = d;
  }
  private execute(sc: Scene, o: Option, thought: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): string {
    const from = place(this.s.place) || PLACES[0]; const to = place(o.place) || PLACES[0];
    const a = o.act; const said: string[] = [];
    if (!(a.id === this.s.activity && to.id === from.id)) this.startDeed(sc, a, thought, to.id !== from.id); // (§6: the last one ends, how; this one is decided and attempted)
    if (to.id !== from.id) {
      // his laptop goes with him when he'll need it, and comes back home with him
      if (a.laptop && from.id === 'home') this.db.putObject({ id: 'laptop', name: 'his laptop', location: 'felix' });
      if (to.id === 'home' && this.laptopAt() === 'felix') this.db.putObject({ id: 'laptop', name: 'his laptop', location: 'home' });
      const way = this.world.route('place:' + from.id, 'place:' + to.id, sc.start); // (the world's map: walking, the metro, its hours)
      let uber = false; let base = way ? way.minutes : travelMinutes(from.area, to.area); const metro = way ? way.metro : from.area === 'downtown' || to.area === 'downtown'; if (metro && this.civic.reduced(local(sc.start).date, local(sc.start).h)) base = Math.round(base * 1.6 + 10); /* (beta 21: a strike day outside rush hour: the bus, or a long wait) */
      // (beta 10: transit for real: his monthly OPUS pass, or single fares; an Uber when the metro's closed or a storm makes the walk long)
      { const Lt = local(sc.start); const month = Lt.date.slice(0, 7); const night = Lt.h >= 1 && Lt.h < 5; const wxT = this.world.conditions();
        if (way && !way.metro && !way.legs.some((l) => l.mode === 'bus') && base > 30 && (night || wxT.storm) && this.s.money > 30 && this.phone.s.battery > 0.02) { const km = way.minutes * 80 / 1000 / 1.3; const fare = Math.round(7 + km * 1.9); base = Math.max(8, Math.round(km / 0.45) + 6); uber = true; this.spend(fare, 'an Uber', sc.start, null, false); ev('money', 'Took an Uber ' + (to.id === 'home' ? 'home' : 'to ' + to.name.split(' (')[0]) + ' ($' + fare + ': ' + (night ? 'the metro was closed' : 'a snowstorm') + ')', { fare, uber: true }); }
        else if (way && way.legs.some((l) => l.mode !== 'walk')) { if (this.s.passMonth !== month) { const pass = this.world.price('price:stm_monthly_student', 58.75); if (this.s.money >= pass + 40) { this.s.passMonth = month; this.spend(pass, 'his OPUS pass', sc.start, null, false); ev('money', 'Bought his ' + new Date(Lt.date + 'T12:00:00Z').toLocaleString('en-CA', { month: 'long' }) + ' OPUS pass at the machine: $' + pass, { pass }); } else { const fare = this.world.price('price:stm_fare', 3.75); this.spend(fare, 'a metro fare', sc.start, null, false); } } } }
      // (Phase 4: the world's real time against what he expected; a stop only when the world has a real disruption on the line, not a dice roll)
      const disruption = metro && (!way || way.legs.some((l) => l.line === 'line:green')) ? this.world.store.all('event').find((e) => e.props.status === 'active' && e.props.kind === 'disruption' && /green line|ligne verte|métro|metro/i.test(String(e.props.what))) : undefined; const stopped = !!disruption;
      let t = Math.max(3, Math.ceil(base * 0.85), base + (stopped && !way ? 15 : 0) + Math.round((dice(sc.key + ':jitter') - 0.5) * 6)); /* (with the world's route, the disruption's delay is already in it: beta 8) */ // (a little faster than usual at most: the route is the world's)
      // (hassles, with causes: what he forgets, the ice, dozing off on the metro; and whether he's already late)
      const lateBy = a.tags.includes('obligation') && (a.id === 'classes' || a.id === 'shift') ? this.lateBy(a, new Date(sc.start.getTime() + t * 60000)) : 0;
      { const w0 = this.weatherNow(); const env0 = this.world.conditions(); const walk = !uber && (way ? way.legs.some((l) => l.mode === 'walk') : !metro);
        const hz = onTheWay({ key: sc.key + ':' + to.id, fromHome: from.id === 'home', sleepy: this.physio.sleepiness(sc.start), rushing: lateBy > 0 || (a.tags.includes('obligation') && this.point?.cause === 'obligation' && this.lateBy(a, new Date(sc.start.getTime() + (t + 10) * 60000)) > 0), control: this.mind.s.control, laptop: !!a.laptop, walk, metro, ice: !!env0.groundSnow && !!w0 && w0.tempC !== null && w0.tempC <= 1, dark: !!env0.dark });
        for (const x of hz) { if (x.minutes) t += x.minutes; this.hassle(sc.start, sc.key, x, ev); if (x.effect === 'no-charger') this.house.s.items.charger = 'home'; }
        // (beta 9: his things: what he forgets at home, what he left somewhere, what he gets back)
        const cold = !!w0 && w0.feelsC <= 0;
        if (from.id === 'home') { const sleepy0 = this.physio.sleepiness(sc.start); for (const it of this.house.leave(sc.key, { sleepy: sleepy0, rushing: lateBy > 0, cold })) { const bad = (it.winter && !!w0 && w0.feelsC <= -10) || it.id === 'keys' || it.id === 'phone'; ev('notice', 'Left without ' + it.name + (it.winter && w0 ? ' (' + Math.round(w0.feelsC) + '°C)' : ''), { item: it.id }); if (bad) this.hassle(sc.start, sc.key, { id: 'forgot-' + it.id, text: 'Halfway there, realized he\'d left ' + it.name + ' at home', textFr: 'À mi-chemin, il s\'est rendu compte qu\'il avait oublié ' + it.nameFr + ' à la maison', why: sleepy0 > 0.5 ? 'he was half asleep' : lateBy > 0 ? 'he left in a rush' : 'it happens', feel: it.winter ? { irritation: 0.07 } : { anxiety: 0.05, irritation: 0.05 }, importance: 0.2 }, ev); }
          for (const it of this.house.missing()) if (it.winter && cold) ev('notice', 'Still no ' + it.name.replace(/^his /, '') + (this.house.s.items[it.id].startsWith('lost:') ? ' (he left it at ' + (this.world.get(this.house.s.items[it.id].slice(5))?.name || 'some place').replace(/ \(.*\)$/, '') + ')' : ''), { item: it.id }); }
        else { const lost = this.house.leavePlace(sc.key, 'place:' + from.id, { sleepy: this.physio.sleepiness(sc.start), cold }); if (lost) this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'notice', place: from.id, activity: this.s.activity, text: 'Left ' + lost.name + ' at ' + from.name.replace(/ \(.*\)$/, '') + ' (without noticing)', data: { item: lost.id, hidden: true } }); }
        for (const it of this.house.findAt('place:' + to.id, sc.key)) { const text = 'Got ' + it.name + ' back at ' + to.name.replace(/ \(.*\)$/, '') + ': they\'d kept it behind the counter'; ev('notice', text, { item: it.id }); this.deps.feelings.save(impulse(this.deps.feelings.state, { relief: 0.06 }, { why: text.toLowerCase(), now: sc.start })); } }
      const rk = 'travel:' + route(from.area, to.area); this.predictor.predict(rk, base, sc.start, sc.key);
      const how = uber ? 'Took an Uber' : way ? this.world.routeWords(way) : metro ? 'Took the green line' : 'Walked';
      { const mv = this.world.move('person:felix', 'place:' + to.id, sc.start, t, (uber ? 'an Uber' : how.toLowerCase()) + ', ' + t + ' min', uber ? 'car' : undefined); if (!mv.ok) { log('world: the move to ' + to.id + ' was refused: ' + (mv.reasons || []).join('; ')); if (this.s.deed) this.deeds.finish(this.s.deed, 'failed', sc.start, 'the world refused the move: ' + (mv.reasons || []).join('; ').slice(0, 120)); } }
      transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'moved', from: { place: from.id }, to: { place: to.id }, cause: how.toLowerCase() + ', ' + t + ' min (nominal ' + base + ')' });
      ev('travel', how + (to.id === 'home' ? ' home' : ' to ' + to.name.split(' (')[0]) + ' (' + t + ' min)', { from: from.id, to: to.id, minutes: t, nominal: base });
      { // (beta 10: running into someone he knows who's on the move along the same way)
        const areas = new Set([String(this.world.get('place:' + from.id)?.props.area || ''), String(this.world.get('place:' + to.id)?.props.area || '')]);
        for (const p of PEOPLE_DEFS) { const r = this.pop.s.rel[p.id]; if (STAGES.indexOf(r.stage) < 3 || !this.pop.isHere(p.id, sc.start)) continue; /* (people he actually knows, not everyone he's met once) */ const w0b = this.pop.where(p.id, new Date(sc.start.getTime() - 10 * 60000)), w1b = this.pop.where(p.id, new Date(sc.start.getTime() + (t + 10) * 60000)); if (w0b.place === w1b.place || w0b.asleep || w1b.asleep) continue;
          const theirs = [String(this.world.get(w0b.place)?.props.area || ''), String(this.world.get(w1b.place)?.props.area || '')]; if (!theirs.some((x) => areas.has(x)) || dice('runinto:' + sc.key + ':' + p.id) >= 0.07) continue;
          const on = way && way.metro ? 'on the metro' : uber ? 'getting out of his Uber' : 'on ' + (to.id === 'home' || from.id === 'home' ? 'his street' : 'Wellington'); const nm = p.name.replace(/ ".*"/, '');
          const o2 = this.pop.encounter(p.id, sc.start, 10, 'regular', { open: 0.7, likes: INTERESTS.map((i) => i.id), mood: 0.6 }, sc.key + ':way:' + p.id, on); const text = 'Ran into ' + nm + ' ' + on + (o2.talked ? '; they talked for a few minutes' : '; a wave'); ev('social', text, { person: p.id, onTheWay: true }); this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: 'friends', text, provenance: 'observed', confidence: 1, strength: 0.3, valence: 0.2, people: [p.id] })); break; } }
      { const vis = this.s.visited || (this.s.visited = ['home', 'dawson', 'shop', 'gaby', 'dep', 'tims', 'library', 'park', 'jay', 'mile_end', 'pho', 'pizza', 'iga', 'maxi', 'pharmacy', 'pharmaprix', 'dollarama', 'church', 'community', 'auditorium', 'rink', 'dogpark', 'alexis_nihon', 'angrignon_mall', 'atwater_market', 'forum', 'vet', 'dentist', 'barber', 'bakery', 'shawarma', 'couche_tard', 'high_school', 'natatorium', 'beach', 'agency', 'canal']); // (a Verdun kid has been most places; some are new)
        if (to.id === 'cafe_bloc' && !(this.s.discovered || []).includes('board_games')) (this.s.discovered = this.s.discovered || []).push('board_games');
        if (!vis.includes(to.id)) { vis.push(to.id); const arrive = new Date(sc.start.getTime() + t * 60000); const text = 'First time at ' + to.name.split(' (')[0]; const xid = this.db.experience({ id: newTypedId('experience', arrive), at: arrive.toISOString(), mode: 'perceived', channel: 'place', text, place: 'place:' + to.id, ref: null, provenance: 'observed', clarity: 1, data: { firstVisit: true } }); ev('notice', text, { firstVisit: to.id }); this.remember(arrive, 'daily', text, [], 0.3, { curiosity: 0.04, excitement: 0.03 }, ['place', 'first'], undefined, xid); this.seen.push(this.core.percept({ at: arrive, kind: 'event', topic: 'day', text, provenance: 'observed', confidence: 1, strength: 0.35, valence: 0.2 })); } }
      this.s.travelFrom = from.id; this.s.travelStart = sc.start.toISOString(); this.s.place = to.id; this.s.travelUntil = new Date(sc.start.getTime() + t * 60000).toISOString(); this.s.travelTo = to.id === 'home' ? 'home' : to.name.split(' (')[0];
      if (to.id === 'home' && from.id !== 'home' && !this.moved() && this.biscuit.alive() && (!this.s.lived['biscuit-greet'] || sc.start.getTime() - Date.parse(this.s.lived['biscuit-greet']) > 4 * 3600e3)) { this.s.lived['biscuit-greet'] = new Date(Date.parse(this.s.travelUntil!)).toISOString(); this.db.event({ at: this.s.travelUntil!, scene: sc.key, kind: 'notice', place: 'home', activity: a.id, text: 'Biscuit met him at the door, tail going', data: { biscuit: 'greet' } }); this.deps.feelings.save(impulse(this.deps.feelings.state, { happiness: 0.03, affection: 0.04 }, { why: 'Biscuit at the door', now: sc.start })); } // (beta 15, §42.1)
      if (stopped && disruption) { const txt = 'Stuck on the metro: ' + String(disruption.props.what).replace(/^./, (c) => c.toLowerCase()); this.seen.push(this.core.percept({ at: sc.start, kind: 'event', topic: 'day', text: txt, provenance: 'observed', confidence: 1, strength: 0.45, valence: -0.3, feel: { irritation: 0.1, frustration: 0.05 }, ref: disruption.id })); this.deps.feelings.save(impulse(this.deps.feelings.state, { irritation: 0.1, frustration: 0.05 }, { why: txt.toLowerCase(), now: sc.start })); ev('perception', txt, { event: disruption.id }); }
      // (4.5) what he passes on the way, and what he finds when he gets there
      if (way) { const known = this.knownWorld(sc.start); this.sense(passing(this.world, way, known), this.observer(sc.start, way.metro && !way.legs.some((l) => l.mode === 'walk') ? 'metro' : 'walk', from.id), ev); }
      { const arrive = new Date(sc.start.getTime() + t * 60000); this.sense(arriving(this.world, 'place:' + to.id, this.knownWorld(arrive)), this.observer(arrive, null, to.id), ev); const wp = this.world.get('place:' + to.id); if (wp && wp.props.status === 'closed' && this.s.deed) this.deeds.finish(this.s.deed, 'failed', arrive, to.name.split(' (')[0] + ' was closed when he got there' + (wp.props.sign ? ' ("' + String(wp.props.sign) + '")' : '')); }
      { const lb = a.id === 'classes' || a.id === 'shift' ? this.lateBy(a, new Date(sc.start.getTime() + t * 60000)) : 0; const lt = lb ? late({ key: sc.key, what: a.id as 'classes' | 'shift', minutes: lb, trustKarim: 0.7 }) : null; if (lt) this.hassle(new Date(sc.start.getTime() + t * 60000), sc.key, lt, ev); }
      if (to.id === 'home') { this.s.noCharger = false; // (back with his charger)
        if (this.house.s.items.keys !== 'with-him-or-home') { const anyone = (['mom', 'dad', 'chloe'] as CharacterId[]).some((id) => { const w1 = this.npcs.chars.where(id, new Date(sc.start.getTime() + t * 60000)); return w1.place === 'place:home'; }); if (!anyone) { t += 25; this.hassle(new Date(sc.start.getTime() + t * 60000), sc.key, { id: 'locked-out', text: 'Locked out: no keys and nobody home; waited on the stairs for his mom', textFr: 'Barré dehors : pas de clés pis personne à la maison; a attendu sa mère dans les marches', why: 'he left his keys at home', feel: { irritation: 0.1, boredom: 0.05 }, importance: 0.25, minutes: 25 }, ev); } }
        this.house.home(); }
      const pe = this.predictor.resolve(rk, t, sc.start, sc.key);
      if (pe && pe.surprise >= 1.5) this.seen.push(this.core.percept({ at: sc.start, kind: 'expectation', topic: 'day', text: pe.error > 0 ? 'The trip took ' + Math.round(pe.error) + ' minutes longer than he expected' : 'Got there ' + Math.round(-pe.error) + ' minutes sooner than he expected', textFr: pe.error > 0 ? 'Le trajet a pris ' + Math.round(pe.error) + ' minutes de plus que prévu' : 'Arrivé ' + Math.round(-pe.error) + ' minutes plus tôt que prévu', provenance: 'observed', confidence: 1, strength: 0.25 + Math.min(0.5, Math.abs(pe.error) / 40), valence: pe.error > 0 ? -0.3 : 0.2 }));
    }
    const continuing = a.id === this.s.activity && to.id === from.id;
    if (!continuing && this.s.activity === 'sleep' && a.id !== 'sleep') {
      // (beta 9) he wakes up close to neutral: yesterday mostly stays in yesterday (emotion/engine.ts › wake)
      // (Phase 2) what he slept is from when he actually fell asleep, not when he lay down; an alarm is when the pressure wasn't down yet
      const onsetAt = this.physio.s.onsetAt; const alarm = this.physio.s.asleep && this.physio.pressure(sc.start) > LOWER + 0.02;
      const slept = onsetAt ? Math.max(0, (sc.start.getTime() - Date.parse(onsetAt)) / 3600e3) : 0; const usual = this.s.sleepAvg ?? 7.5;
      const night = this.physio.wake(sc.start, alarm);
      if (night) ev('wake', (alarm ? 'Woke up to his alarm after ' : 'Woke up on his own after ') + slept.toFixed(1) + ' h of sleep' + (night.latencyMin >= 30 ? ' (took ' + night.latencyMin + ' min to fall asleep)' : ''), { hours: round(slept), alarm, latencyMin: night.latencyMin, groggy: round(this.physio.inertia(sc.start)) });
      const before = { ...this.deps.feelings.state.emotions };
      if (slept >= 3) { this.deps.feelings.save(wake(this.deps.feelings.state, sc.start, local(sc.start).h, slept, usual)); this.s.sleepAvg = round(usual * 0.8 + Math.min(12, slept) * 0.2); this.lastSleep = slept; this.self.observe('sleep', slept >= 7.5 ? 1 : slept >= 6.5 ? 0.5 : 0, sc.start); }
      if (slept >= 3) this.wakeDreams(sc, new Date(night ? night.bed : this.s.since), before, ['get_ready', 'classes', 'shift'].includes(a.id), ev, night ? { asleepAt: Date.parse(night.onset), sOnset: night.sOnset } : undefined); // (after waking up near neutral: the dream's mood is on top; Phase 2: his real sleep onset and pressure)
    }
    if (!continuing && a.id === 'sleep') { const sp9 = this.s.special; if (sp9 && specialGuest(sp9, sc.start) && this.s.place === 'home' && !sp9.done.includes('bed')) { sp9.done.push('bed'); const nm9 = sp9.with === 'noemie' ? 'Noémie' : sp9.with; this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'romance', place: 'home', activity: 'sleep', text: 'Went to bed with ' + nm9 + ': curled up together in his bed, talking in the dark until they fell asleep next to each other', data: { special: sp9.id } }); this.remember(sc.start, 'daily', 'Fell asleep next to ' + nm9 + ' in his bed, her there all night', [sp9.with], 0.7, { affection: 0.15, happiness: 0.1 }, ['romance', 'special']); this.npcs.chars.together(sp9.with as CharacterId, sc.start, 'falling asleep together'); this.s.bedTalk = { at: sc.start.toISOString(), done: false }; const pb = this.romance.partner(); if (pb && pb.id === sp9.with) pb.nights = (pb.nights || 0) + 1; } } /* (beta 27: the night together, in the same bed; beta 35: their few words in the dark, voiced after this scene) */
    if (!continuing && a.id === 'sleep') { // (Phase 2: lying down isn't falling asleep: the pressure decides how long it takes)
      this.physio.goToBed(sc.start); const on = this.physio.onsetIfBed(sc.start); const lat = on ? (on.getTime() - sc.start.getTime()) / 60000 : 999;
      if (lat >= 30) { const why = this.physio.s.caffeine >= 40 ? 'the coffee from earlier' : 'he just isn\'t tired yet'; const text = 'Lying in bed, can\'t fall asleep (' + why + ')'; ev('awake', text, { latencyMin: Math.round(lat), caffeineMg: Math.round(this.physio.s.caffeine) }); this.seen.push(this.core.percept({ at: sc.start, kind: 'body', topic: 'body', text: 'Can\'t sleep', textFr: 'Pas capable de dormir', provenance: 'interoceptive', confidence: 0.9, strength: 0.35, valence: -0.2 })); }
    }
    { const L0 = local(sc.start); if (L0.h >= 20 && L0.h < 23 && a.id !== 'sleep' && this.s.forecastDay !== L0.date) { this.s.forecastDay = L0.date; const f = this.world.forecast(sc.start); const notable = f.storm || f.snowCm >= 5 || f.lo <= -20; // (beta 9: he checks the weather app at night; what's notable comes to mind)
      if (notable) { const tomorrow = local(new Date(sc.start.getTime() + 864e5)).date; if (f.storm) this.s.stormDay = tomorrow; ev('notice', 'Checked the forecast: ' + f.text.replace(/^Tomorrow: /, 'tomorrow, '), { forecast: f }); this.seen.push(this.core.percept({ at: sc.start, kind: 'expectation', topic: 'day', text: f.text + (f.storm ? ': going to be a mess getting to class' : ''), provenance: 'reported', confidence: 0.7, strength: f.storm ? 0.45 : 0.25, valence: f.storm ? -0.2 : -0.05 })); } } }
    if (!continuing && CAFFEINE[a.id]) { this.physio.drink(CAFFEINE[a.id]); this.allo.drink(sc.start, 0.25); }
    if (!continuing && a.id === 'hobby' && HOBBY_GROUP[this.pursuits.s.current || '']) { const g = HOBBY_GROUP[this.pursuits.s.current!]; const Ld = local(sc.start).date; for (const c of this.colleagues.join(g, Ld, 'hobby')) void c; for (const x of this.colleagues.session(g, Ld, 90)) { const txt = x.to === 'casual' ? x.who.name + ' from ' + g + ' and he hit it off: they grab a beer after now' : x.to === 'friend' ? x.who.name + ' (from ' + g + ') is a friend now, outside of it too' : x.who.name + ' from ' + g + ' is one of his close friends now'; ev('social', txt, { hobby: g, stage: x.to }); if (x.to !== 'casual') this.remember(sc.start, 'daily', txt, [], 0.5, { happiness: 0.06, affection: 0.05 }, ['friends', 'hobby']); }
      const kind = this.pursuits.s.current === 'bouldering' ? 'climbing' : ['futsal', 'pickup'].includes(this.pursuits.s.current!) ? 'futsal' : null; if (kind && this.health.play(kind, sc.key) && this.body.injure(sc.start)) { const what = kind === 'futsal' ? 'Twisted his ankle at ' + (this.pursuits.s.current === 'pickup' ? 'pickup soccer' : 'futsal') : 'Came off the wall badly at the climbing gym and hurt his ankle'; ev('health', what, { injury: kind }); this.health.injured(Ld, what); this.remember(sc.start, 'daily', what, [], 0.5, { pain: 0.2, frustration: 0.08 }, ['health', 'injury']); } } /* (beta 21: the regulars of his hobbies become friends by the same hours; playing has its risks) */
    if (!continuing) for (const nu of (this.s.nudges || []).filter((x) => x.status === 'pending' && x.activity === a.id)) { nu.status = 'done'; nu.doneAt = sc.start.toISOString(); this.db.provenanceStep(nu.id, 'done', sc.start.toISOString(), { activity: a.id }); } /* (beta 21) */
    if (!continuing && ['workout', 'futsal', 'climbing'].includes(a.id) && this.health.play(a.id as 'workout' | 'futsal' | 'climbing', sc.key) && this.body.injure(sc.start)) { const what = a.id === 'futsal' ? 'Twisted his ankle at futsal' : a.id === 'climbing' ? 'Fell badly off the wall at climbing and hurt his ankle' : 'Tweaked something working out'; ev('health', what, { injury: a.id }); this.health.injured(local(sc.start).date, what); this.remember(sc.start, 'daily', what, [], 0.5, { pain: 0.2, frustration: 0.08 }, ['health', 'injury']); } /* (beta 21: playing carries a risk) */
    if (!continuing) { if (a.tags.includes('food')) this.allo.ate(sc.start); if (a.id === 'pints') this.allo.drink(sc.start, 0.2); if (!a.tags.includes('obligation') && a.id !== 'sleep') this.plast.repeat(this.habitCue(sc.start, this.s.place), a.id, sc.start, a.tags.includes('training') ? 1 : a.id === 'study' || a.id === 'project' || a.id === 'code' ? 0.8 : a.tags.includes('screen') || a.tags.includes('food') ? 0.2 : 0.5); /* (effortful habits form slower) */ } // (beta 12: water with meals and drinks; a repetition in its context, for habits) // (Phase 2: the caffeine is real: it holds sleepiness off for hours)
    if (!continuing) { const msg = this.house.did(a.id, sc.start); if (['eat_home', 'breakfast', 'family_supper'].includes(a.id)) this.house.ate(); if (a.id === 'replace_item') this.house.replace('tuque'); if (msg) ev('chore', msg, { activity: a.id }); if (a.id === 'shovel' && msg) { this.pop.encounter('thibodeau', sc.start, 10, 'hangout', { open: 0.6, likes: INTERESTS.map((i) => i.id), mood: 0.6 }, sc.key + ':shovel', 'the stairs'); this.remember(sc.start, 'daily', msg, ['thibodeau'], 0.2, { pride: 0.03 }, ['home', 'snow']); } } // (beta 9: the home and his things)
    if (!continuing && a.id === 'pickup_parcel') for (const od of this.fin.s.orders.filter((x) => x.status === 'at-post')) { od.status = 'received'; ev('chore', 'Picked up his ' + od.what.replace(/^a /, '') + ' at the post counter', { parcel: od.what }); this.remember(sc.start, 'daily', 'Picked up and set up his new ' + od.what.replace(/^a /, ''), [], 0.4, { happiness: 0.1, pride: 0.05 }, ['money', 'goal']); }
    if (!continuing && a.id === 'trip_do') { const t = this.travel.s.trips.find((x) => x.id === this.s.trip?.id); const n = this.s.trip?.n ?? 0; const what = t && this.travel.next(t, n); if (t && t.mishap && !t.mishap.done && n === t.mishap.at) { const m = t.mishap; m.done = true; ev('trip', t.where + ': ' + m.text, { trip: t.id, mishap: true }); if (m.cost) { const r = this.fin.pay(m.cost, this.s.money, sc.start, 'on the trip: ' + m.text.slice(0, 40)); this.s.money = r.chequing; } this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('travel', { frustration: -m.mood * 0.6, sadness: -m.mood * 0.3 }, this.deps.feelings.state.emotions, sc.start).delta, { why: m.text.slice(0, 60), now: sc.start })); for (const c of t.with.filter((x) => (CHARACTER_IDS as string[]).includes(x)) as CharacterId[]) if (m.closeness) this.npcs.chars.event(c, sc.start, 'on the trip: ' + m.text, { closeness: m.closeness, valence: -0.3, ref: 'mishap:' + t.id }); this.remember(sc.start, 'daily', t.where + ': ' + m.text, t.with.filter((x) => (CHARACTER_IDS as string[]).includes(x)), 0.5, { frustration: 0.08 }, ['trip', t.id, 'mishap']); }
      if (t && what) { this.s.trip!.n = n + 1; const text = t.where + ': ' + what; ev('trip', text, { trip: t.id }); const chars = t.with.filter((x) => (CHARACTER_IDS as string[]).includes(x)) as CharacterId[]; this.remember(sc.start, 'daily', text, chars, 0.55, { happiness: 0.1, excitement: 0.06 }, ['trip', t.id]); for (const c of chars) this.npcs.chars.together(c, sc.start, what); } }
    if (!continuing && ['playlist_her', 'plan_surprise', 'note_her'].includes(a.id)) { const p = this.romance.partner(); if (p) this.forHer(a.id, p, sc.start); } /* (beta 28) */
    if (a.id !== 'hang_noemie') this.s.withHer = null;
    if (a.id === 'cuddle_noe') { this.love.s.affection = round(clamp(this.love.s.affection + 0.01)); if (!continuing) { this.s.lastCuddle = sc.start.toISOString(); const p7 = this.romance.partner(); if (p7) { p7.trust = up(p7.trust, 0.005); this.npcs.chars.event('noemie', sc.start, 'cuddled with Félix', { closeness: 0.015, valence: 0.7 }); this.remember(sc.start, 'daily', 'Cuddled with Noémie' + (this.s.place === 'home' ? ' on his bed' : ''), ['noemie'], 0.5, { affection: 0.08 }, ['romance']); } } } /* (beta 35) */
    if (!continuing && a.id === 'hang_noemie') this.eveningIn(sc.start, ev); /* (beta 28) */
    if (!continuing && a.id === 'date') { const p = this.romance.partner(); if (p) { const em = this.deps.feelings.state.emotions; const isChar = (CHARACTER_IDS as string[]).includes(p.id); const theirMood = isChar ? this.npcs.chars.s[p.id as CharacterId].mood : (this.pop.s.lives[p.id]?.mood ?? 0.6); const q = this.romance.dated(p.id, sc.start, { mood: Math.min(1, Math.max(0, 0.5 + (em.happiness - em.sadness) * 0.5)), anxiety: em.anxiety * (1 - this.love.ease()), sleepiness: this.physio.sleepiness(sc.start), theirMood, key: sc.key }); this.love.practised(q); const where = (place(this.s.place) || { name: this.s.place }).name; const text = (p.dates === 1 ? 'First date with ' : 'A date with ') + p.name + ' at ' + where + (q >= 0.7 ? ': it went really well' : q >= 0.5 ? ': a nice time' : q >= 0.35 ? ': a bit awkward' : ': it didn\'t click tonight'); ev('social', text, { date: p.id, quality: q }); this.remember(sc.start, 'daily', text, isChar ? [p.id as CharacterId] : [], p.dates === 1 ? 0.75 : 0.5, q >= 0.5 ? { happiness: 0.12, affection: 0.1, excitement: 0.06 } : { uncertainty: 0.08, embarrassment: 0.04 }, ['romance', 'date']); if (isChar) this.npcs.chars.together(p.id as CharacterId, sc.start, 'a date'); this.commitments.open().filter((c) => c.id.startsWith('task:date-') && c.date === local(sc.start).date).forEach((c) => this.commitments.resolve(c.id, 'kept', sc.start, 'they went')); } }
    if (!continuing && a.id === 'taxes') { const t = this.fin.file(local(sc.start).date, sc.start); if (t) ev('money', 'Did his ' + t.year + ' taxes online' + (t.status === 'late' ? ' (late)' : '') + ': about $' + Math.round(t.refund || 0) + ' coming back in two weeks', { taxes: t.year }); }
    if (!continuing && a.id === 'buy_fan') { this.house.s.fan = true; ev('chore', 'Bought a box fan at the Dollarama for his room', { fan: true }); }
    if (!continuing && a.id === 'driving_lesson') { this.driving.lesson(); ev('life', 'Driving lesson ' + this.driving.s.lessons + '/' + LESSONS + (this.driving.s.lessons <= 2 ? ' (parallel parking: no)' : this.driving.s.lessons >= 12 ? ' (the instructor barely talked)' : ''), { driving: 'lesson' }); for (const c of this.commitments.open().filter((x) => x.id.startsWith('task:lesson-') && x.date === local(sc.start).date)) this.commitments.resolve(c.id, 'kept', sc.start, 'went'); }
    if (!continuing && a.id === 'road_test') { const em = this.deps.feelings.state.emotions; const r = this.driving.test(sc.start, { anxiety: em.anxiety, sleepiness: this.physio.sleepiness(sc.start), key: sc.key }); const text = r.passed ? 'Passed his road test: a probationary licence' : 'Failed his road test (' + (r.score < 0.4 ? 'a full stop he rolled through' : 'his shoulder checks') + '); he can retake it in a month'; ev('life', text, { driving: r.passed ? 'passed' : 'failed' }); this.remember(sc.start, 'life-event', text, ['dad'], 0.65, r.passed ? { pride: 0.15, happiness: 0.12 } : { disappointment: 0.15, embarrassment: 0.08 }, ['driving']); this.egoEvent({ kind: 'outcome', domain: 'knowledge', valence: r.passed ? 1 : -1, magnitude: 0.4, cause: r.passed ? 'ability' : 'effort', public: true, text, ref: 'roadtest:' + sc.key }, sc.start); for (const c of this.commitments.open().filter((x) => x.id.startsWith('task:roadtest-'))) this.commitments.resolve(c.id, 'kept', sc.start, 'went'); }
    if (!continuing && a.id === 'netflix') this.fin.used('netflix');
    if (!continuing && a.id !== 'sleep') { const L9 = local(sc.start); const kind = (this.world.get('place:' + this.s.place)?.props.kind as string) || this.s.place; this.values.step(valueContext(L9.h, kind), a.id, this.s.needs as unknown as Record<string, number>, null, sc.start); // (beta 16: TD values with homeostatic reward)
      const top = Object.entries(this.actCounts).sort((x, y) => y[1] - x[1])[0]; this.semantic.check(sc.start, L9.wd, L9.h, a.id, top ? top[0] : null); this.actCounts[a.id] = (this.actCounts[a.id] || 0) + 1; // (§66: his knowledge as a prediction, against the most-frequent baseline)
      const proc = this.procFor(a.id); if (proc && proc !== 'repair') this.procs.practise(proc, 1); /* (repairs practise per job, in the shift) */
      for (const [pid, act] of [['finals', 'study'], ['taxes', 'taxes'], ['move', 'clean_room']] as Array<[string, string]>) if (a.id === act) for (const x of this.planner.work(pid, 60, sc.start)) ev('mind', (pid === 'finals' ? 'Finals: ' : pid === 'taxes' ? 'Taxes: ' : 'Moving: ') + x.text, { plan: pid, step: x.kind }); }
    if (!continuing) for (const c of this.commitments.open().filter((c0) => c0.id.startsWith('task:opp-') && c0.date === local(sc.start).date && c0.activity === a.id)) { const id = c.id.slice(9); // (beta 15, §47: an opportunity he said yes to, lived)
      if (id === 'cousin-pc') { this.s.money = round(this.s.money + 80); ev('work', 'Built the gaming PC for Jay\'s cousin: it posted first try; +$80', { opportunity: id }); this.pursuits.engaged('pc', sc.start, 0.8); }
      else if (id === 'hackathon') { const won = dice('hack-win:' + c.date) < 0.25 / (1 + Math.exp(-(this.skills.level('programming') - 0.6) * 6)) * 2; ev('school', 'The hackathon at Concordia with Jo and Aïcha: ' + (won ? 'they won a category prize!' : 'no prize, but they shipped something and he barely slept'), { opportunity: id, won }); for (const p0 of ['jo', 'aicha']) { const r0 = this.pop.s.rel[p0]; if (r0) { r0.liking = round(Math.min(1, (r0.liking ?? 0.5) + 0.1)); r0.close = round(Math.min(1, (r0.close ?? 0.3) + 0.1)); } } this.remember(sc.start, 'life-event', 'The hackathon with Jo and Aïcha' + (won ? ': we won a prize' : ''), [], 0.65, { pride: won ? 0.15 : 0.06, happiness: 0.08 }, ['hackathon']); }
      else if (id.startsWith('friend-')) { const p0 = id.slice(7); const r0 = this.pop.s.rel[p0]; if (r0) { r0.close = round(Math.min(1, (r0.close ?? 0.3) + 0.12)); r0.liking = round(Math.min(1, (r0.liking ?? 0.5) + 0.08)); } ev('social', c.text + ': they got along', { opportunity: id }); }
      this.commitments.resolve(c.id, 'kept', sc.start, 'went'); }
    if (!continuing && a.id === 'netflix') { const em = this.deps.feelings.state.emotions; for (const x of this.media.watch(sc.start, 1.5, Math.max(0, Math.min(1, 0.5 + (em.happiness - em.sadness) * 0.5)))) { if (x.kind !== 'episode' || (x.rating ?? 0.5) >= 0.75 || (x.rating ?? 0.5) < 0.35) ev('media', x.text, { show: x.show.id, rating: x.rating }); // (beta 15, §40)
        if (x.kind === 'finished' || x.kind === 'dropped') { const r = x.rating ?? 0.5; this.opinions.evidence('show:' + x.show.id, r * 2 - 1, 0.5, { at: sc.start.toISOString(), kind: 'lived', what: x.kind === 'finished' ? 'watched all of it' : 'dropped it after a few episodes' }, { topic: x.show.name, words: [x.show.name + ' is really good', x.show.name + ' wasn\'t for him'], keys: x.show.name.toLowerCase().split(/\s+/).filter((w0) => w0.length > 3).slice(0, 2) });
          if (x.kind === 'finished' && r >= 0.65) { const to = x.show.for.find((id) => (CHARACTER_IDS as string[]).includes(id)) || x.show.for[0]; const nm = (CHARACTER_IDS as string[]).includes(to) ? display(to as CharacterId) : (PEOPLE_DEFS.find((p0) => p0.id === to)?.name.split(' ')[0] || to); this.media.shared(sc.start, x.show.name, to); ev('social', 'Texted ' + nm + ': "you HAVE to watch ' + x.show.name + '"', { shared: x.show.id, to }); if ((CHARACTER_IDS as string[]).includes(to)) this.npcs.chars.event(to as CharacterId, sc.start, 'Félix recommended ' + x.show.name, { closeness: 0.01, valence: 0.3, ref: 'share:' + x.show.id }); } } } }
    if (!continuing && a.id === 'youtube') { const y = this.media.youtube(sc.start, (id) => this.pursuits.love(id)); this.pursuits.engaged(y.interest, sc.start, 0.6); }
    if (!continuing && (a.id === 'text_friends' || a.id === 'scroll') && !this.phone.dead) { const n0 = this.media.readChat(); if (n0 >= 20) { ev('social', 'Caught up on the group chat (' + n0 + ' messages) and sent a meme back', { groupChat: n0 }); this.s.needs.social = round(clamp(this.s.needs.social + 0.05)); } }
    if (!continuing && a.id === 'office_hours') { const r0 = this.school.atRisk(this.mind.s.tasks.map((t) => ({ id: t.id, title: t.text, due: t.due, progress: t.progress, done: !!t.done })), local(sc.start).date); if (r0) { const c = this.school.went(sc.start, r0.id, r0.title); const t0 = this.mind.s.tasks.find((x) => x.id === r0.id); if (t0) t0.progress = round(Math.min(1, t0.progress + 0.15)); ev('school', 'Went to see ' + c.teacher + ' about ' + r0.title + ': it finally made sense', { officeHours: c.id }); } }
    if (!continuing && a.id === 'family_outing') { const c = this.commitments.open().find((c0) => c0.id.startsWith('task:trad-') && c0.date === local(sc.start).date); if (c) { this.family.s.done[c.text] = local(sc.start).date; ev('social', c.text, { tradition: c.id }); this.remember(sc.start, 'daily', c.text, ['mom', 'dad', 'chloe'], 0.55, { affection: 0.08, nostalgia: 0.05, happiness: 0.05 }, ['family', 'tradition']); /* (the plan closes when it's over: resolving it on arrival let him leave after ten minutes) */ for (const id of ['mom', 'dad', 'chloe'] as CharacterId[]) this.npcs.chars.together(id, sc.start, c.text); } } // (beta 15, §42)
    if (!continuing && (a.id === 'walk_biscuit' || a.id === 'dog_park')) { const w0 = this.weatherNow(); const r0 = this.biscuit.walked(sc.start, w0 ? w0.feelsC : null); if (r0.short) ev('notice', 'A short walk: Biscuit\'s back legs don\'t like the cold', { biscuit: 'short' }); }
    if (!continuing && a.id === 'hobby') { const em = this.deps.feelings.state.emotions; let h = this.pursuits.hobby(); if (this.pursuits.s.curious) { h = this.pursuits.tryIt(sc.start); if (h && h.cost) this.spend(h.cost, 'to try ' + h.name, sc.start, ev, false); }
      if (h) { const r = this.pursuits.session(h.id, sc.start, { mood: Math.max(0, Math.min(1, 0.5 + (em.happiness - em.sadness) * 0.5)), skill: Math.min(1, (this.pursuits.s.interests[h.id]?.sessions || 0) / 20) }); ev('mind', (r.first ? 'Tried ' + h.name + ' for the first time: ' : 'Some ' + h.name + ': ') + (r.quality >= 0.65 ? 'loved it' : r.quality >= 0.45 ? 'pretty good' : 'meh'), { hobby: h.id, quality: r.quality }); if (r.first) this.remember(sc.start, 'daily', 'Tried ' + h.name + ' for the first time', [], 0.45, { curiosity: 0.06, happiness: r.quality > 0.5 ? 0.06 : 0 }, ['hobby', h.id]); } }
    if (!continuing && ['project', 'code', 'hobby'].includes(a.id)) { const pj = this.pursuits.projectFor(a.id); if (pj) for (const x of this.pursuits.work(pj.id, sc.start, { skill: pj.activity === 'project' ? this.skills.level(pj.id === 'pc-flip' ? 'pc_repair' : 'programming') : Math.min(1, (this.pursuits.s.interests[pj.from]?.sessions || 0) / 20), focus: this.mind.s.control * (this.mods(sc.start).learning || 1), hours: 1.2, key: sc.key })) {
      ev('mind', x.text, { project: x.id, step: x.kind }); if (x.kind === 'finished') { { const shp = this.portfolio.ship(x.id === 'shop-site' ? { id: x.id, name: 'the new website for Haddad Informatique', kind: 'client', quality: 0.7, for: 'Karim' } : { id: x.id, name: pj.title, kind: 'github', quality: 0.5 + this.skills.level('programming') * 0.5 }, local(sc.start).date); if (shp) ev('computer', shp.kind === 'client' ? 'The website he built for Karim went live: his name in the footer' : 'Put ' + shp.name + ' up on his GitHub', { shipped: shp.id }); } /* (beta 21: what he makes goes out there) */ if (x.money) { this.s.money = round(this.s.money + x.money); ev('money', 'Got $' + x.money + ' for it', { money: this.s.money }); } this.remember(sc.start, 'life-event', x.text, [], 0.7, { pride: 0.15, happiness: 0.1 }, ['project', x.id]); this.egoEvent({ kind: 'outcome', domain: pj.activity === 'project' ? 'programming' : 'knowledge', valence: 1, magnitude: 0.4, cause: 'effort', public: false, text: x.text, ref: 'project:' + x.id }, sc.start); this.deps.feelings.save(impulse(this.deps.feelings.state, { pride: 0.12, happiness: 0.08 }, { why: x.text, now: sc.start })); }
      else if (x.kind === 'setback') this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('project', { frustration: 0.08 }, this.deps.feelings.state.emotions, sc.start).delta, { why: x.text, now: sc.start })); } } // (beta 15, §33: his own projects)
    if (!continuing) this.agenda.visit(this.s.place); // (beta 12: one customer among many)
    if (!continuing && a.id === 'job_apps') { this.s.lived['apps-sent'] = sc.start.toISOString(); const n = 2 + Math.floor(dice('apps-n:' + sc.key) * 3); const sent = this.career.apply(sc.start, n, this.skills.level('programming')); if (sent.length) ev('work', 'Sent ' + sent.length + (sent[0].kind === 'job' ? ' job' : ' internship') + ' application' + (sent.length > 1 ? 's' : '') + ' (' + sent.map((x) => x.employer).slice(0, 2).join(', ') + (sent.length > 2 ? '…' : '') + ')', { applications: sent.length }); }
    if (!continuing && (a.id === 'interview' || a.id === 'video_interview' || a.id === 'road_test')) this.allo.jolt(0.3, a.id === 'road_test' ? 'test' : 'interview', sc.start); // (§59, §61: an interview is a stressor; the 5th jolts him less than the 1st)
    if (!continuing && (a.id === 'interview' || a.id === 'video_interview')) { const app = this.career.s.apps.find((x) => x.status === 'interview' && this.commitments.get('task:interview-' + x.id)?.date === local(sc.start).date); if (app) { const em = this.deps.feelings.state.emotions; const q = this.career.interviewed(app.id, sc.start, { skill: this.skills.level('programming'), confidence: em.confidence, anxiety: em.anxiety, sleepiness: this.physio.sleepiness(sc.start) }); const text = 'The interview with ' + app.employer + (q >= 0.65 ? ' went well' : q >= 0.45 ? ' went okay, he thinks' : ' went badly: he blanked on a question'); ev('work', text, { interview: app.id, quality: q }); this.remember(sc.start, 'daily', text, [], 0.5, q >= 0.65 ? { pride: 0.08, hope: 0.08 } : q >= 0.45 ? { uncertainty: 0.06 } : { embarrassment: 0.08, anxiety: 0.06 }, ['work', 'interview']); } }
    if (!continuing) { // (4.6.0 beta 7: what the new places do)
      const ill = this.body.s.illness;
      if (a.id === 'pharmacy_run' && !ill) this.s.medsFor = 'worry:' + local(sc.start).date; if (a.id === 'pharmacy_run' && ill) { this.s.medsFor = ill.since; this.s.medsUntil = new Date(sc.start.getTime() + 3 * 864e5).toISOString(); this.deps.feelings.save(impulse(this.deps.feelings.state, { relief: 0.05, irritation: -0.03 }, { why: 'got cold medicine', now: sc.start })); }
      if (a.id === 'walk_in' && ill) { this.s.clinicFor = ill.since; const k = ill.kind; const said = k === 'flu' ? 'the flu: rest, fluids, and a note for school' : k === 'ankle' ? 'a sprain, not a fracture: ice it, and no hockey for two weeks' : k === 'stomach' ? 'a stomach bug: it\'ll pass in a day or two' : 'viral: nothing to do but rest'; this.remember(sc.start, 'daily', 'The doctor at the walk-in said it\'s ' + said, ['caron'], 0.35, { relief: 0.08, anxiety: -0.06 }, ['body', 'clinic']); ev('body', 'At the walk-in clinic: ' + said, { illness: k }); }
      if (a.id === 'haircut') this.s.lastHaircut = sc.start.toISOString();
      if (a.id === 'gift_shopping') { const g = this.s.goals.find((x) => x.id === 'gifts'); if (g) { g.progress = round(Math.min(1, g.progress + (['alexis_nihon', 'angrignon_mall'].includes(to.id) ? 0.67 : 0.34))); /* (a mall: two gifts in one trip; a small shop: one) */ ev('mind', g.progress >= 0.99 ? 'Christmas gifts: done (his mom, his dad, Chloé)' : 'Got a Christmas gift (' + Math.round(g.progress * 3) + ' of 3)', { goal: 'gifts', progress: g.progress }); } }
    }
    if (!continuing && ['coffee', 'poutine', 'cafe_coffee', 'bakery', 'eat_out', 'late_shawarma'].includes(a.id)) { /* (a counter: Tim's, Chez Gaby; not the cafeteria with classmates) */ const L0 = local(sc.start); const x = atCounter({ key: sc.key + ':' + a.id, activity: a.id, hour: L0.h + L0.min / 60, wd: new Date(L0.date + 'T12:00:00Z').getUTCDay() }); if (x) this.hassle(sc.start, sc.key, x, ev); }
    { const L0 = local(sc.start); if (to.id === 'home' && a.id !== 'sleep' && L0.h >= 7 && this.s.homeDay !== L0.date) { this.s.homeDay = L0.date; const wc = this.weatherNow(); const ch = this.npcs.chars.where('chloe', sc.start); for (const x of atHome({ key: L0.date, chloeHome: ch.place === 'place:home' && !ch.asleep, chloeMood: this.npcs.chars.s.chloe.mood, biscuitAge: 12, cold: !!wc && wc.tempC !== null && wc.tempC < -10 })) this.hassle(sc.start, sc.key, x, ev); }
      void L0; } // (beta 11: bills come out through life/finances.ts on their day)
    // (batch 9) on his computer: a session on his project moves it (skill, focus); on his phone he sometimes reads the web
    if (this.clockMode() === 'scenes') this.work(a, sc.start, 0.75, sc.key, ev); // (the scene clock: 45 minutes each time; the event clock counts the real stretch when it ends)
    if (a.id === 'scroll' && dice(sc.key + ':browse') < 0.35) this.browse(sc, ev);
    if (this.clockMode() === 'events') { const e1 = this.deps.feelings.state.emotions; const ends = this.s.expectedEnd ? Date.parse(this.s.expectedEnd) : 0; if (a.id === 'sleep') this.s.expectedEnd = null; else if (!continuing || ends <= sc.start.getTime() + 60000) this.s.expectedEnd = new Date(sc.start.getTime() + (o.travel || 0) * 60000 + lengthOf(a.id, sc.start, { boredom: e1.boredom, fatigue: Math.max(e1.fatigue, 1 - this.s.needs.energy) }) * (continuing ? 0.5 : 1) * 60000).toISOString(); } // (E2: how long this stretch should last)
    if (!continuing) { const e0 = this.deps.feelings.state.emotions; this.strategies.start(sc.start, situationsOf({ anxiety: e0.anxiety, fatigue: Math.max(e0.fatigue, 1 - this.s.needs.energy), loneliness: e0.loneliness, boredom: e0.boredom }, local(sc.start).h), a.id, valenceOf(e0)); } // (10.5: how this choice goes is an episode)
    if (!continuing && this.s.tally && this.s.tally.activity !== a.id) this.flushTally(sc.start, ev); // (the session that just ended)
    if (!continuing) { transition({ at: sc.start.toISOString(), subsystem: 'life', entity: 'person:felix', change: 'activity', from: { activity: this.s.activity, place: from.id }, to: { activity: a.id, place: to.id }, cause: thought ? 'his choice: ' + thought.slice(0, 120) : undefined, ref: 'event:scene-' + sc.key.replace(/[^0-9]/g, '') }); this.s.activity = a.id; this.s.since = sc.start.toISOString(); }
    this.s.recent = [...(this.s.recent || []), a.id].slice(-6);
    const cost = a.cost && !continuing ? this.world.activityPrice(a.id, a.cost) : 0; // (paid once, when he starts: since the 15-minute pace it was charged again at every check-in, fixed in 4.6.0 beta 7)
    if (cost) this.spend(cost, a.past, sc.start, ev, ['dep_run', 'poutine', 'bakery', 'coffee', 'late_shawarma'].includes(a.id));
    const short = to.name.split(' (')[0]; const named = a.past.toLowerCase().includes(short.split(' ').slice(-1)[0].toLowerCase()) || a.past.toLowerCase().includes(short.split(' ')[0].toLowerCase());
    const text = continuing ? 'Still ' + a.doing.replace(/^(?:in|at|on) /, (m) => m) : a.past + (to.id === 'home' || named ? '' : ' (' + short + ')');
    ev(continuing ? 'continue' : 'activity', text, { activity: a.id, thought, cost, money: this.s.money });
    said.push(text);
    this.deps.feelings.save(impulse(this.deps.feelings.state, a.feel, { why: a.past.toLowerCase(), now: sc.start, weight: 0.8 }));
    // (roadmap §19, §80.1) no more random lines from fixed lists: what happens comes from the world's events, the other
    // characters' own intentions, and the outcomes of what he actually does (grades, repairs, games: outcomes())
    this.breaks(sc, a);
    if (a.id === 'text_friends' || (!a.tags.includes('obligation') && !a.tags.includes('sleep') && a.id !== 'workout' && a.tags.some((t) => ['screen', 'rest', 'fun', 'food', 'chore'].includes(t)))) this.textFriend(sc, ev); // (roadmap §5: from most free moments, on his phone)
    // (Phase 4) how good it actually was, against how good he expected it to be (fun and social things)
    if (!continuing && (a.tags.includes('fun') || a.tags.includes('social'))) {
      const inc = this.seen.filter((c) => c.kind === 'event' || c.kind === 'social').reduce((x, c) => x + (c.valence || 0), 0);
      const reps = (this.s.recent || []).slice(-4, -1).filter((id) => id === a.id).length;
      const felt = Math.max(-1, Math.min(1, valenceOfFeel(a.feel) + inc * 0.5 - reps * 0.15 + (dice(sc.key + ':felt') - 0.5) * 0.2));
      const pe = this.predictor.resolve('enjoy:' + a.id, felt, sc.start, sc.key, enjoyPrior(a)); if (pe) { this.rpe = Math.max(-1, Math.min(1, Math.round((this.rpe + pe.error) * 1000) / 1000)); this.s.rpeFrom = a.id; } { const ru = this.s.runnerUp; if (pe && pe.error < -0.3 && ru && ru.chose === a.id && ru.gap < 0.15 && sc.start.getTime() - Date.parse(ru.at) < 6 * 3600e3) { const PP: Record<string, string> = { ate: 'eaten', took: 'taken', went: 'gone', did: 'done', got: 'gotten', saw: 'seen', made: 'made', had: 'had', grabbed: 'grabbed', slept: 'slept', spent: 'spent', bought: 'bought', read: 'read' }; const od = ru.overDoing.charAt(0).toLowerCase() + ru.overDoing.slice(1); const v0 = od.split(' ')[0]; const text = 'Should have ' + (PP[v0] ? PP[v0] + od.slice(v0.length) : od) + ' instead'; this.reflection.regret(sc.start, a.id, ru.over, text); ev('mind', text, { regret: ru.over }); this.deps.feelings.save(impulse(this.deps.feelings.state, this.welfare.limit('regret', { disappointment: 0.08, frustration: 0.04 }, this.deps.feelings.state.emotions, sc.start).delta, { why: text, now: sc.start })); this.s.runnerUp = undefined; } } // (beta 15, §50: regret, against the option he didn't take)
      { const intr = ({ rocket_league: 'games', code: 'code', project: 'code', youtube: 'pc', netflix: 'movies', movie: 'movies', noemie_show: 'music', poutine: 'food', eat_out: 'food', cook: 'food', park_walk: 'montreal', skate: 'montreal' } as Record<string, string>)[a.id]; if (intr) this.pursuits.engaged(intr, sc.start, felt); } // (beta 15: how it went feeds the interest behind it) // (§62: better or worse than expected: a broadcast signal)
      if (pe && pe.error < -0.25) (this.counterfactuals.queue || (this.counterfactuals.queue = [])).push({ id: 'cf:' + sc.key, about: a.past + ' wasn\'t as good as he thought', at: sc.start.toISOString(), felt }); // (10.3: something to wonder "what if" about later)
      if (pe && pe.surprise >= 1.5) this.seen.push(this.core.percept({ at: sc.start, kind: 'expectation', topic: topicOf(a.past), text: pe.error < 0 ? a.past + ': not as good as he thought it would be' : a.past + ': better than he expected', textFr: pe.error < 0 ? 'Moins le fun que prévu : ' + (a.doingFr || a.doing) : 'Mieux que prévu : ' + (a.doingFr || a.doing), provenance: 'observed', confidence: 1, strength: 0.25 + Math.min(0.4, pe.surprise * 0.1), valence: pe.error < 0 ? -0.25 : 0.3 }));
    }
    if (!continuing && a.with === 'family') { const home = (['mom', 'dad', 'chloe'] as CharacterId[]).filter((id) => { const w = this.npcs.chars.where(id, sc.start); return w.place === 'place:home' && !w.asleep; }); for (const id of home) { this.npcs.chars.together(id, sc.start, a.id); this.witness(id, 'together', sc.start, a.id); } this.tellAbout(home, sc.start); this.hearFrom(home, sc.start, ev); } // (5.2–5.3: whoever is actually home)
    if (!continuing || ['study', 'workout'].includes(a.id)) this.happen(sc, this.mind.did(a.id, sc.start, a.with && a.with !== 'family' ? [a.with] : a.with === 'family' ? ['mom', 'dad', 'chloe'] : []), ev);
    if (a.id === 'noemie_show' && !continuing) { const her = this.npcs.noemieAfterShow(sc.start); const h = this.mind.showOutcome(sc.start, this.deps.feelings.state.emotions.confidence, her.open); if (h) this.npcs.together('noemie', sc.start, 'her show'); if (h) { this.happen(sc, [h], ev, 0.8, ['noemie']); said.push(h.text); } }
    for (const g of this.s.goals) if (g.by && g.by.includes(a.id) && g.id !== 'gifts') g.progress = round(Math.min(1, g.progress + 0.03 * this.mind.skillFactor(a.id === 'code' ? 'project' : a.id))); // (8.3: skill speeds his work up; beta 12: not gifts, which are bought one trip at a time above: counting both made two gifts read as 98%)
    // a plan he made in a conversation, kept
    { const Lk = local(sc.start); const mk = Lk.h * 60 + Lk.min; for (const c of this.commitments.open()) if (!c.durationMin && c.activity === a.id && c.date === Lk.date && (c.minute === null || Math.abs(c.minute - mk) <= GRACE_MIN || (isMeetup(c) && mk - c.minute > 0 && mk - c.minute <= GRACE_MIN + LATE_MIN)) && this.together(c, a, sc.start)) { const lateBy = c.minute !== null && mk - c.minute > GRACE_MIN ? mk - c.minute : 0; this.commitments.resolve(c.id, 'kept', sc.start, (lateBy ? 'late (' + lateBy + ' min): ' : 'did it: ') + a.past.toLowerCase()); if (lateBy) { const w0 = c.to && c.to.startsWith('person:') ? c.to.slice(7) : null; if (w0 && (CHARACTER_IDS as string[]).includes(w0)) this.npcs.chars.event(w0 as CharacterId, sc.start, 'Félix showed up ' + lateBy + ' minutes late for: ' + c.text, { trust: -0.02, valence: -0.1, ref: c.id + ':late' }); ev('plan', 'Got there ' + lateBy + ' minutes late: ' + c.text.replace(/^./, (x) => x.toLowerCase()), { commitment: c.id, late: lateBy }); } if (c.kind === 'plan' || c.kind === 'promise') { this.s.lived['plan:' + c.date + ':' + c.text] = sc.start.toISOString(); ev('plan', 'Did what I said I would: ' + c.text.replace(/^./, (x) => x.toLowerCase()), { commitment: c.id }); } const who = c.to && c.to.startsWith('person:') ? c.to.slice(7) : null; if (who && (CHARACTER_IDS as string[]).includes(who)) { this.npcs.chars.event(who as CharacterId, sc.start, 'Félix did what he said: ' + c.text, { trust: 0.04, closeness: 0.02, valence: 0.4, ref: c.id }); this.witness(who, 'kept', sc.start, c.text); } if (c.to) this.egoEvent({ kind: 'outcome', domain: 'integrity', valence: 1, magnitude: 0.25, cause: 'effort', text: 'Did what he said he would: ' + c.text, source: who ? { who, closeness: 0.6, credibility: 1 } : undefined, ref: c.id }, sc.start); } } // (5.4; track G)
    for (const pl of this.plans(sc.start)) if (pl.activity === a.id && pl.date === local(sc.start).date && !this.s.lived['plan:' + pl.date + ':' + pl.text] && (pl.minute == null || Math.abs(pl.minute - (local(sc.start).h * 60 + local(sc.start).min)) <= GRACE_MIN)) { /* (around its time: playing at 3:35 doesn't do an 8 pm plan) */ this.s.lived['plan:' + pl.date + ':' + pl.text] = sc.start.toISOString(); ev('plan', 'Did what I said I would: ' + pl.text.replace(/^./, (c) => c.toLowerCase())); }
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
  /** (schedule facts, not narration) the breaks between his classes in this stretch */
  private breaks(sc: Scene, a: Activity): void {
    if (a.id !== 'classes') return; const L = local(sc.start); const min = L.h * 60 + L.min;
    const seg = this.clockMode() === 'events' && this.s.expectedEnd ? Math.max(15, (Date.parse(this.s.expectedEnd) - sc.start.getTime()) / 60000) : 45;
    const had = new Set(this.db.events(sc.start.toISOString(), new Date(sc.start.getTime() + seg * 60000 + 60000).toISOString(), 200).filter((e) => e.kind === 'schedule').map((e) => e.at)); // (once, however many moments overlap it)
    for (const [b0, b1, kind] of BREAKS) if (kind === 'break' && b0 > min && b0 < min + seg && !had.has(new Date(sc.start.getTime() + (b0 - min) * 60000).toISOString())) this.db.event({ at: new Date(sc.start.getTime() + (b0 - min) * 60000).toISOString(), scene: sc.key, kind: 'schedule', place: this.s.place, activity: 'classes', text: 'A break between classes (' + Math.round(b1 - b0) + ' min)' });
  }


  /** (4.5) at the start of a day scene: a new day (his assignments, what fades), what's coming (worries), what he
   *  suddenly remembers, a skipped workout */
  private mindScene(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const L = local(sc.start); const out: Happening[] = [];
    if (L.h >= 5 && this.mind.s.lastDay && this.mind.s.lastDay !== L.date) { // (a new day: yesterday without a phone impulse counts for him)
      const imp = this.mind.s.impulseAt ? local(new Date(this.mind.s.impulseAt)).date : ''; if (imp !== this.mind.s.lastDay) this.self.observe('phone', 1, sc.start);
    }
    if (L.h >= 5 && this.mind.s.lastDay !== L.date) this.bodyDay(sc, ev);
    if (L.h >= 5 && this.mind.s.lastDay !== L.date) this.mindsDay(sc, ev);
    this.deliverGrades(sc, ev); // (§78.1: the others' own intentions and plans)
    if (this.s.activity !== 'sleep') this.mindsAct(sc, ev);
    if (L.h >= 5 && this.mind.s.lastDay !== L.date && this.deps.ego !== false) { this.egoAnchors(); this.ego.day(L.date, sc.start); for (const id of CHARACTER_IDS) { const c = this.npcs.chars.s[id]; this.ego.accept(id, (c.closeness + c.trust) - 1, c.closeness, sc.start); } } // (track G: the trait moves a little, the anchors and the sociometer follow his life)
    if (L.h >= 5 && this.mind.s.lastDay !== L.date) this.npcs.day(L.date); if (L.h >= 5 && this.mind.s.lastDay !== L.date) this.questions.prune(sc.start); // (their days go on too; questions a week old fade out)
    if (L.h >= 5) out.push(...this.mind.newDay(L.date, sc.start, this.deps.store));
    out.push(...this.mind.upcoming(sc.start, this.deps.feelings.state.emotions.confidence));
    if (this.s.activity !== 'sleep') out.push(...this.mind.reminders(sc.start, this.s.place));
    out.push(...this.mind.checkSkipped(sc.start));
    this.happen(sc, out, ev);
    // (Phase 3) the biggest well-founded gap between what he believes about himself and his record can come to mind
    // (it still has to win his workspace)
    if (this.s.activity !== 'sleep') for (const i of this.intents.s.items.filter((x) => x.status === 'pending')) { if (!i.enteredAt) this.enterMind(i, sc.start); this.seen.push(this.intentContent(i, sc.start)); } // (intentions: what he means to do comes to mind, and competes like anything else)
    if (this.deps.ego !== false) { // (track G) reconsiderations that are due; what of his self-concept can come to mind (it still has to win)
      for (const r of this.ego.reconsider(sc.start, { mood: this.deps.feelings.state.mood.valence })) { this.egoApply(r, sc.start); ev('mind', r.episode.text); }
      if (this.s.activity !== 'sleep') for (const c of this.ego.contents(sc.start).slice(0, 2)) this.seen.push(this.core.percept({ at: sc.start, kind: 'self', topic: c.topic, text: c.text, textFr: c.textFr, provenance: 'inferred', confidence: 0.7, strength: c.strength, valence: c.valence, belief: c.belief }));
    }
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
      { // (track G) what the outcome says about him, in a domain of his self-concept
        const o: Array<[RegExp, SelfDomain, number, number]> = [[/^Workout done/, 'fitness', 1, 0.3], [/^Skipped his workout/, 'fitness', -1, 0.3], [/^Finished /, 'school', 1, 0.4], [/^Handing in .*rushed/, 'school', -1, 0.2], [/^Handing in .*(half done|barely started)/, 'school', -1, 0.45], [/^Talked to Noémie after the show/, 'romance', 1, 0.6], [/^Went up to Noémie after the show/, 'romance', 1, 0.4], [/^Saw Noémie after the show/, 'romance', -1, 0.4]];
        const m = o.find(([re]) => re.test(t)); if (m) this.egoEvent({ kind: 'outcome', domain: m[1], valence: m[2], magnitude: m[3], cause: 'effort', text: t, ref: 'life:' + sc.key }, sc.start);
        if (m && m[1] === 'school' && /^Finished |^Handing in/.test(t)) this.egoCompare('Kevin', 'school', KEVIN_SCHOOL, 0.6, sc.start);
      }
      this.seen.push(this.core.percept({ at: sc.start, kind: task ? 'task' : /worr/i.test(h.text) ? 'worry' : 'event', topic: topicOf(h.text, people), text: h.text, provenance: /^Suddenly remembered/.test(h.text) ? 'recalled' : 'observed', confidence: 1, strength: 0.35 + (importance || (task ? 0.3 : 0.1)), valence: valenceOfFeel(h.feel || {}), feel: h.feel, people }));
      if (h.feel) this.deps.feelings.save(impulse(this.deps.feelings.state, h.feel, { why: h.text.toLowerCase(), now: sc.start, weight: 0.8 }));
      if (h.data && h.data.task) this.scheduleGrade(String(h.data.task), String(h.data.title || ''), Number(h.data.progress || 0), sc.start); // (roadmap §44: a grade comes back, from the work he actually did)
      const imp = importance || (/^Suddenly remembered|^Finished/.test(h.text) ? 0.3 : 0);
      if (imp) this.remember(sc.start, 'daily', h.text, people, imp, h.feel || {}, ['life', 'mind']);
    }
  }

  /** (Phase 6) messages from the people in his life reach him when HE can see them: not in class, at work or asleep
   *  (what he knows depends on what he's doing). A reply that explains a silence settles his reading of it. */
  /** (roadmap §5) the words of characters' replies that have arrived: the World Persona writes them from the character's
   *  own state, at a live moment, taking its turn on the model (at most 3 per moment). Without the model they stay what
   *  the world recorded (what the character did), never a made-up quote */
  private async wordReplies(sc: Scene, useModel: boolean): Promise<void> {
    if (!useModel) return; let n = 0;
    for (const m of this.npcs.arrived(sc.start)) {
      if (m.worded || (!m.decision && !m.invite) || n >= 3) continue; n++; m.worded = true;
      if (m.invite) { const model0 = this.deps.chat(); const id0 = m.from as CharacterId; const run0 = (sig?: AbortSignal): Promise<string | null> => wordInvite(model0, id0, this.npcs.chars.s[id0], m.invite!.about, this.npcs.thread(m.from), sig); const w0 = this.deps.turns ? await this.deps.turns.asWorld(model0, run0, this.yieldSignal) : await run0(this.yieldSignal); if (w0) { const nm = NAMES[m.from]; m.text = nm + ': "' + w0 + '"'; m.textFr = nm + ' : « ' + w0 + ' »'; this.npcs.line(m.from, 'them', w0, sc.start); } continue; }
      const model = this.deps.chat(); const id = m.from as CharacterId; const his = (this.npcs.s.outbox || []).find((o) => o.reply === m.id); const run = (sig?: AbortSignal): Promise<string | null> => wordReply(model, id, this.npcs.chars.s[id], m.decision!, sig, { his: his ? his.text : null, thread: this.npcs.thread(m.from) });
      const words = this.deps.turns ? await this.deps.turns.asWorld(model, run, this.yieldSignal) : await run(this.yieldSignal); if (words) this.npcs.line(m.from, 'them', words, sc.start);
      if (words) { const name = id === 'noemie' ? 'Noémie' : id === 'jay' ? 'Jay' : 'Amira'; m.text = name + ': "' + words + '"'; m.textFr = name + ' : « ' + words + ' »'; this.npcs.chars.event(id, sc.start, 'texted Félix back: "' + words.slice(0, 120) + '"', { valence: m.valence, ref: 'npc:' + m.id }); }
    }
  }
  private inbox(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (['classes', 'shift', 'sleep'].includes(this.s.activity)) return;
    if (this.phone.dead || this.house.s.items.phone !== 'with-him-or-home') return; // (beta 10: a dead phone, or left at home: nothing reaches him until it's back)
    const got = this.npcs.arrived(sc.start); if (!got.length) return;
    { const em = this.deps.feelings.state.emotions; if (['study', 'project'].includes(this.s.activity) && this.phone.pull(sc.key, { activity: this.s.activity, control: this.mind.s.control, boredom: em.boredom })) { // (the notification pulls him off what he was doing)
      ev('impulse', 'A text came in: checked it, and twenty minutes went by', { meant: this.s.activity, notification: true }); this.mind.s.control = round(clamp(this.mind.s.control - 0.05)); this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: 0.03 }, { why: 'a notification pulled him off his work', now: sc.start, weight: 0.6 })); } }
    this.npcs.take(got.map((m) => m.id));
    for (const m of got) {
      ev('social', m.text, { npc: m.from, delayMin: Math.round((sc.start.getTime() - Date.parse(m.deliverAt)) / 60000) });
      this.db.experience({ id: newTypedId('experience', sc.start), at: sc.start.toISOString(), mode: 'told', channel: 'message', text: m.text, place: 'place:' + this.s.place, ref: 'npc:' + m.id, provenance: 'reported', clarity: 1, data: { from: 'person:' + m.from, sentAt: m.deliverAt } }); // (4.1: what he was told, as he got it)
      if (m.invite) this.answerInvite({ from: m.from, invite: m.invite }, sc.start, ev); // (§78.1: their invitation; his answer)
      let ref: string | undefined;
      if (m.explains && m.explains.startsWith('reading:')) this.reveal(m.explains, sc.start, ev);
      if (m.explains) { const open = Object.entries(this.core.s.readings).filter(([, r]) => r.topic === 'noemie' && /on read/.test(r.about)).sort((a, b) => b[1].at.localeCompare(a[1].at))[0]; if (open) { ref = open[0]; this.npcs.s.inferences = [...this.npcs.s.inferences, { at: sc.start.toISOString(), ref: open[0], before: open[1].valence, after: null, truth: m.valence, delayMin: Math.round((sc.start.getTime() - Date.parse(m.deliverAt)) / 60000) }].slice(-50); } }
      this.seen.push(this.core.percept({ at: sc.start, kind: 'social', topic: m.from === 'noemie' ? 'noemie' : 'friends', text: m.text, textFr: m.textFr, provenance: 'reported', confidence: 1, strength: 0.55, valence: m.valence, people: [m.from], ref }));
    }
  }
  /** (Phase 6) he texts Noémie (while texting people): she answers when she can */
  /** (roadmap §5) he texts one of his friends from wherever he is on his phone: who, from how close they are, how long it's
   *  been and his crush; not in the middle of the night. His words are written by his own model at a live moment
   *  (composeTexts); their answer is theirs (npcs.felixTexts → social/replies.ts) */
  private textFriend(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    if (this.phone.dead || this.house.s.items.phone !== 'with-him-or-home') return; // (beta 10: no phone, no texts)
    if (this.s.lived['texted-friend'] && sc.start.getTime() - Date.parse(this.s.lived['texted-friend']) < 2 * 3600e3) return;
    { const m = local(sc.start).h * 60 + local(sc.start).min; if (m < 8 * 60 || m >= 23 * 60 + 30) return; } // (not in the middle of the night)
    // (beta 11: who he texts first, and why, from his own urge to reach out, not a dice roll: life/urges.ts)
    const C = this.npcs.chars.s; const hours = (id: CharacterId): number => { const t = this.npcs.thread(id as NpcId).slice(-1)[0]; const mine = this.s.lived['texted:' + id]; const ts = Math.max(t ? Date.parse(t.at) : 0, mine ? Date.parse(mine) : 0); return ts ? Math.min(72, (sc.start.getTime() - ts) / 3600e3) : 72; }; // (since they last talked: the thread, or his own last text to them)
    const recentThoughts = this.db.events(new Date(sc.start.getTime() - 6 * 3600e3).toISOString(), sc.start.toISOString(), 400).filter((e) => e.kind === 'thought' || e.kind === 'stream');
    const share = this.db.events(new Date(sc.start.getTime() - 3 * 3600e3).toISOString(), sc.start.toISOString(), 300).filter((e) => (e.kind === 'hassle' && !/^line|sold-out/.test(String(e.data && e.data.hassle))) || (e.data && e.data.firstVisit) || e.kind === 'school' || (e.kind === 'game' && /won [3-9] of/.test(e.text))).map((e) => e.text.replace(/^./, (c) => c.toLowerCase())).slice(-1)[0] || null;
    const em = this.deps.feelings.state.emotions; const un = this.npcs.s.unanswered || {};
    const cands = (['jay', 'noemie', 'amira'] as CharacterId[]).map((id) => ({ id, name: NAMES[id as NpcId], closeness: C[id].closeness, crush: id === 'noemie', hoursSince: hours(id), unanswered: (un as Record<string, number>)[id] || 0, onMind: Math.min(1, recentThoughts.filter((e) => e.text.includes(NAMES[id as NpcId])).length * 0.35) }));
    const ranked = reachUrges(cands, { loneliness: em.loneliness, anxiety: em.anxiety, confidence: em.confidence, boredom: em.boredom }, share);
    if (!urgeTips(ranked[0], sc.key)) return;
    const to = ranked[0].id as CharacterId; const why = ranked[0].why;
    this.s.lived['texted-friend'] = sc.start.toISOString(); this.s.lived['texted:' + to] = sc.start.toISOString(); const name = NAMES[to as NpcId];
    const r = this.npcs.felixTexts(sc.start, to as NpcId, this.minds.belief(to, 'cares')); ev('social', 'Texted ' + name, { npc: to, quick: r.quick });
    const ob = this.npcs.s.outbox || (this.npcs.s.outbox = []); ob.push({ id: 'out:' + sc.start.getTime().toString(36) + to, to: to as NpcId, at: sc.start.toISOString(), text: null, reply: r.message ? r.message.id : undefined, why } as never); this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'mind', place: this.s.place, activity: this.s.activity, text: 'Felt like texting ' + name + ' (' + why + ')', data: { urge: ranked[0].urge, to } }); this.npcs.s.outbox = ob.slice(-10);
    if (!r.replies) this.seen.push(this.core.percept({ at: new Date(sc.start.getTime() + 40 * 60000), kind: 'social', topic: to === 'noemie' ? 'noemie' : 'friends', text: name + ' left his message on read', textFr: name + ' a laissé son message en vu', provenance: 'observed', confidence: 1, strength: 0.5, valence: -0.2, people: [to] }));
  }
  /** (roadmap §5) his own words for the texts he sent, at a live moment (his model, through the language checks) */
  private async composeTexts(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    if (!useModel) return;
    for (const o of (this.npcs.s.outbox || []).filter((x) => !x.text && sc.start.getTime() - Date.parse(x.at) < 2 * 3600e3).slice(0, 2)) {
      const name = NAMES[o.to]; const C = this.npcs.chars.s[o.to as CharacterId]; const prof = PEOPLE.find((p) => p.id === o.to);
      const thread = this.npcs.thread(o.to).slice(-6).map((l) => (l.from === 'felix' ? 'You: ' : name + ': ') + l.text).join('\n');
      const msgs: Array<{ role: 'system' | 'user'; content: string }> = [
        { role: 'system', content: 'You are ' + IDENTITY.name.full + ', ' + ageOn(local(sc.start).date) + ', from Verdun in Montréal. You\'re texting a friend from your phone. Answer only in JSON: {"message": "exactly what you text them, in your own words, the language you use with them"}.' },
        { role: 'user', content: 'It\'s ' + clock(sc.start) + '. You\'re ' + ((activity(this.s.activity) || { doing: 'around' }).doing) + '.\n' + name + (prof ? ': ' + prof.feeling : '') + '. You\'re ' + (C.closeness > 0.7 ? 'close' : C.closeness > 0.45 ? 'friendly' : 'not that close lately') + '.\nHow you feel: ' + (salient(this.deps.feelings.state, 3).map((x) => x.e).join(', ') || 'calm') + '. Your day so far: ' + this.dayLog(sc.start, 0).slice(-4).join('; ') + '.' + (thread ? '\nYour last texts with them:\n' + thread : '') + (o.context ? '\n' + o.context : '\nYou feel like texting ' + name + '. Write it the way you would (about whatever\'s on your mind, or them).') }];
      { const why0 = (o as unknown as { why?: string }).why; if (why0) msgs[1].content += '\nWhy you\'re texting them right now: ' + why0 + '.'; } // (beta 11: his reason, in his words)
      try {
        const r = await complete(this.deps.chat(), msgs, { temperature: 0.85, maxTokens: 90, json: true, slot: SLOT.other, timeoutMs: 45000, signal: this.yieldSignal });
        let t = tidy(oneDraft(String(((parseJson(r.text) as { message?: unknown } | null) || {}).message || '').trim().replace(/^(?:Félix|Felix|Fé|Me|Moi)\s*:\s*/i, ''))).slice(0, 300); /* (beta 18: a model wrote "Félix: hey noé…": his name label isn't part of a text) */
        if (t && textProblems(t, 'talk', name).length) t = ''; // (words that don't exist, AI lines: not sent as his)
        if (!t) continue; if (mainLanguage(t) === 'fr') t = quebecize(t);
        o.text = t; this.npcs.line(o.to, 'felix', t, new Date(o.at)); this.witness(o.to, 'texted', new Date(o.at), t); this.npcs.chars.event(o.to as CharacterId, new Date(o.at), 'Félix texted: "' + t.slice(0, 120) + '"', { valence: 0.05 });
        ev('social', 'Texted ' + name + ': "' + t + '"', { npc: o.to, outbox: o.id });
      } catch { /* the model's busy: the text stays without words */ }
    }
  }
  private incident(sc: Scene, x: { text: string; feel: EmotionDelta; importance: number; needs?: Partial<Needs>; people?: string[]; ambiguous?: boolean; valence?: number; textFr?: string; truth?: { valence: number; text: string }; ref?: string }, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    ev('incident', x.text, { importance: x.importance });
    const T = x.text.charAt(0).toUpperCase() + x.text.slice(1);
    this.seen.push(this.core.percept({ at: sc.start, kind: (x.people || []).length ? 'social' : 'event', topic: topicOf(x.text, x.people), text: T, textFr: x.textFr, provenance: 'observed', confidence: 1, strength: 0.3 + x.importance, valence: x.valence ?? valenceOfFeel(x.feel), feel: x.feel, people: x.people, ambiguous: x.ambiguous }));
    this.s.lived[x.text] = sc.start.toISOString();
    this.deps.feelings.save(impulse(this.deps.feelings.state, x.feel, { why: x.text, now: sc.start }));
    { const v = x.valence ?? valenceOfFeel(x.feel); const md = this.mods(sc.start); this.affect.moment(['place:' + this.s.place, ...(x.people || []).map((p) => 'person:' + p)], v, Math.min(1, x.importance * 1.5), md.emoLearn ?? 1); if (v < -0.2) this.allo.jolt(Math.min(0.35, -v * x.importance * 0.8), 'incident:' + topicOf(x.text, x.people), sc.start); } // (beta 12: one strong moment conditions the place and the people; a bad one jolts the stress hormone)
    let shallow = 1; // (track G) a moment that says something about him (pride, embarrassment, guilt in it), in the domain of what he's doing
    { const f = x.feel as Record<string, number>; const sv = (f.pride || 0) + (f.confidence || 0) - (f.embarrassment || 0) - (f.guilt || 0); const dom = ACTIVITY_DOMAIN[this.s.activity];
      if (dom && Math.abs(sv) >= 0.04) { const r = this.egoEvent({ kind: 'outcome', domain: dom, valence: Math.sign(sv), magnitude: Math.min(1, Math.abs(sv) * 3), cause: 'unknown', public: (f.embarrassment || 0) > 0, feltAlready: true, text: T, ref: 'life:' + sc.key }, sc.start); if (r && r.response === 'defended') shallow = this.ego.encodingFactor(sc.start); } }
    if (x.needs) for (const k of NEEDS) this.s.needs[k] = round(clamp(this.s.needs[k] + (x.needs[k] || 0)));
    if (x.importance >= 0.25) this.remember(sc.start, 'daily', x.text.charAt(0).toUpperCase() + x.text.slice(1), x.people || [], round(x.importance * shallow), x.feel, shallow < 1 ? ['life', 'self-protected'] : ['life']);
    // (5.6) something ambiguous from someone: his reading of what they feel (tilted by how HE feels), checked when he learns why
    const about = (x.people || []).find((p) => (CHARACTER_IDS as string[]).includes(p)) as CharacterId | undefined;
    if (x.ambiguous && about) {
      const em = this.deps.feelings.state.emotions; const name = about === 'jay' ? 'Jay' : about === 'amira' ? 'Amira' : about === 'noemie' ? 'Noémie' : about;
      const rd = this.readings.form('reading:' + sc.key + ':' + about, sc.start, about, name, x.text, x.valence ?? 0, { anxiety: em.anxiety, sadness: em.sadness, confidence: em.confidence }, x.truth);
      ev('reading', rd.text + ' (' + Math.round(rd.confidence * 100) + '% sure)', { reading: rd.id, valence: rd.valence });
      this.questions.ask({ id: 'q-' + rd.id, text: rd.valence < -0.15 ? 'Is ' + name + ' upset with me?' : 'What does ' + name + ' want?', topic: about === 'noemie' ? 'noemie' : 'friends', about: { kind: 'reading', ref: rd.id, person: about }, stakes: about === 'noemie' ? 0.8 : 0.6, uncertainty: Math.round((1 - rd.confidence) * 100) / 100, createdAt: sc.start.toISOString() });
      // (the truth comes out when he hears from them: hearFrom, or seeing them; never a scripted explanation)
    }
  }
  /** (5.6) he learns what it really was: his reading is checked (right or wrong), and he feels the difference */
  private reveal(readingId: string, at: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const rd = this.readings.s.items.find((x) => x.id === readingId); if (!rd || rd.checkedAt) return;
    const truth = truthOf(rd, this.npcs.chars); if (!truth) return;
    const c = this.readings.check(rd.id, at, truth); if (!c) return;
    for (const q of this.questions.open()) if (q.about.ref === rd.id) this.questions.resolve(q.id, at, truth.text, 'told');
    ev('reading', (c.outcome === 'right' ? 'Read it right: ' : 'Read it wrong: ') + truth.text, { reading: c.id, outcome: c.outcome, error: c.error });
    if (rd.valence < 0 && truth.valence > 0) this.deps.feelings.save(impulse(this.deps.feelings.state, { relief: 0.12, anxiety: -0.08 }, { why: truth.text, now: at }));
    if (rd.valence > 0 && truth.valence < 0) this.deps.feelings.save(impulse(this.deps.feelings.state, { sadness: 0.06, anxiety: 0.06 }, { why: truth.text, now: at }));
  }

  /** (4.3) a memory from his life is made from an experience: the experience first (what he lived, how, where), then the
   *  memory pointing to it. `exp`: an experience already recorded (something he noticed), or how this one came to him */
  private remember(at: Date, kind: 'daily' | 'dream', summary: string, people: string[], importance: number, feelings: EmotionDelta, tags: string[], detail?: string, exp?: string | Partial<Experience>): string | null {
    if (kind === 'daily' && importance >= 0.55 && this.periods) this.periods.note(summary); /* (beta 19: what stands out goes into the chapter he's in) */
    if (kind !== 'dream') this.dayEps = [...this.dayEps, { place: this.s.place, people, tags, importance }].slice(-40); // (beta 12: for tonight's replay)
    if ((kind as string) === 'life-event') this.lives.fact('felix:' + at.toISOString().slice(0, 16) + ':' + tags.slice(0, 1).join(''), 'Félix: ' + summary.replace(/^I /, 'he ').replace(/\bmy\b/g, 'his').replace(/\bme\b/g, 'him').slice(0, 100), true, people.filter((p0) => (CHARACTER_IDS as string[]).includes(p0)).map((p0) => ({ id: p0 as CharacterId, how: 'saw' as const })), at); // (beta 12: what happened to him is a fact that the people there know, and that can travel)
    const xid = typeof exp === 'string' ? exp : this.db.experience({ id: newTypedId('experience', at), at: at.toISOString(), mode: kind === 'dream' ? 'dreamt' : 'took-part', channel: kind === 'dream' ? 'thought' : 'sight', text: summary, place: 'place:' + this.s.place, ref: null, provenance: kind === 'dream' ? 'dream' : 'observed', clarity: 1, ...(exp || {}) });
    const mid = newId('l');
    const v = Object.entries(feelings).reduce((s, [k, n]) => s + (['happiness', 'pride', 'relief', 'amusement', 'excitement', 'affection', 'confidence', 'gratitude', 'hope'].includes(k) ? 1 : ['sadness', 'anger', 'irritation', 'frustration', 'anxiety', 'fear', 'loneliness', 'embarrassment', 'disappointment', 'guilt', 'shame'].includes(k) ? -1 : 0) * (n || 0), 0);
    this.deps.store.add({ id: mid, experience: xid, kind, summary, detail, lang: 'en', when: { start: at.toISOString(), precision: 'time' }, recordedAt: new Date().toISOString(), source: 'life', provenance: kind === 'dream' ? 'dream' : 'observed', people, places: [this.s.place], tags, importance, feelings, valence: Math.max(-1, Math.min(1, v * 4)), vividness: 0.7, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
    if (this.deps.store.get(mid)) { this.db.linkExperience(xid, mid); return mid; }
    return null;
  }
  private prune(): void { const cut = Date.parse(this.s.updatedAt) - 30 * 864e5; /* (his time, not the real clock) */ for (const [k, v] of Object.entries(this.s.lived)) if (Date.parse(v) < cut) delete this.s.lived[k]; }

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
      if (this.clockMode() === 'events') this.arrive(now, 'a message from ' + (o.name || 'someone')); // (E2: if he can look, it's a moment to decide: he may stay on his phone)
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
    const seeds: Array<Omit<Content, 'id' | 'at'> & { key: string }> = unresolved(this.core.s, this.mind, now, seen).filter((x) => !x.key.startsWith('r:') || !this.questions.open().some((q) => q.about.ref === x.ref));
    // (10.3) a "what if" about something that went worse than it could have
    { const q = this.counterfactuals.queue || []; const item = q.shift(); if (item) { const at = Date.parse(item.at); const dec = this.db.actions(200).filter((x) => Math.abs(Date.parse(x.at) - at) < 2 * 3600e3).sort((x, y) => Math.abs(Date.parse(x.at) - at) - Math.abs(Date.parse(y.at) - at))[0];
      const cf = dec ? imagine({ id: item.id, at: now, about: item.about, actual: dec.chosen, options: dec.options, felt: item.felt, expect: (id) => { const a = activity(id); return a ? this.predictor.expect('enjoy:' + id, enjoyPrior(a)) : 0; }, label: (id) => (activity(id)?.doing || id).replace(/^(?:in|at|on) /, '') }) : null;
      if (cf) { this.counterfactuals.items = [...this.counterfactuals.items, cf].slice(-40); seeds.push({ key: 'cf:' + cf.id, kind: 'thought', topic: 'day', text: cf.text, provenance: 'hypothetical', confidence: 0.5, strength: 0.4, valence: -0.3 }); } } }
    // (10.2) what he's wondering about; (dreams) a nightmare that keeps coming back while its feeling lasts
    const delayed = this.core.s.delayed || {}; // (10.4: topics he decided to leave for later)
    for (const q of this.questions.top(now, 4).filter((x) => !delayed[x.topic] || Date.parse(delayed[x.topic]!) < now.getTime()).slice(0, 2)) { seeds.push({ key: 'q:' + q.id, kind: 'thought', topic: q.topic, text: 'Wonders: ' + q.text, textFr: 'Se demande : ' + q.text, provenance: 'inferred', confidence: Math.round((1 - q.uncertainty) * 100) / 100, strength: Math.round(Math.min(0.8, 0.25 + this.questions.priority(q, now)) * 100) / 100 }); this.questions.thought(q.id, now); }
    { const pull = this.nightmarePull(now); if (pull > 0.3 && (!seen['nightmare'] || now.getTime() - Date.parse(seen['nightmare']) > 90 * 60000)) seeds.push({ key: 'nightmare', kind: 'thought', topic: 'day', text: 'The nightmare keeps coming back to him', textFr: 'Le cauchemar lui revient sans arrêt', provenance: 'dream', confidence: 1, strength: Math.round(Math.min(0.75, 0.3 + pull * 0.5) * 100) / 100, valence: -0.6 }); }
    for (let i = seeds.length - 1; i >= 0; i--) { const d = delayed[seeds[i].topic]; if (d && Date.parse(d) > now.getTime() && seeds[i].kind !== 'worry') seeds.splice(i, 1); } // (left for later: not now)
    if (!seeds.length) return null; // (nothing to think about: idle)
    for (const k of Object.keys(seen)) if (now.getTime() - Date.parse(seen[k]) > 2 * 864e5) delete seen[k];
    const cs = seeds.map(({ key, ...c }) => { seen[key] = now.toISOString(); return this.core.percept({ ...c, at: now }); });
    const t = this.core.cycle(now, cs, { scene: 'idle', activity: this.s.activity, mod: this.mods(new Date(this.s.updatedAt)) }); if (t) { this.lastCycle = t; this.logThoughts(t, now, sceneAt(now).key); }
    this.save(); return t;
  }
  /** (research) a message someone sent him, after he answered: a percept for his core (what they said, as they said it) */
  heard(text: string, now = new Date(), who = ''): CycleTrace | null {
    if (who) { const ts = this.core.s.typingStats || (this.core.s.typingStats = {}); const x = ts[who] || (ts[who] = { starts: 0, stops: 0, sent: 0 }); x.sent++; } // (10.6: their typing patterns)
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
    const t = this.core.cycle(now, cs, { scene: 'talk', activity: this.s.activity, mod: this.mods(new Date(this.s.updatedAt)) }); if (t) this.lastCycle = t;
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
    { const ts = this.core.s.typingStats || (this.core.s.typingStats = {}); const x = ts[who] || (ts[who] = { starts: 0, stops: 0, sent: 0 }); x.starts++; }
    const c = this.core.percept({ at: now, kind: 'expectation', topic, text, textFr, provenance: 'predicted', confidence: 0.5, strength: 0.3, valence });
    const t = this.core.cycle(now, [c], { scene: 'typing', activity: this.s.activity, mod: this.mods(new Date(this.s.updatedAt)) }); if (t) this.lastCycle = t;
    this.save(); return t;
  }
  /** (Félix plan 10.6) they were typing and stopped without sending: what were they going to say? (less of a question
   *  with someone who does that a lot: the pattern is part of how he reads it) */
  typingStopped(who: string, o: { name?: string } = {}, now = new Date()): CycleTrace | null {
    if (this.core.mode === 'off' || !who) return null;
    const ex = this.core.s.expecting || {}; const was = ex[who]; if (!was) return null; delete ex[who];
    const ts = this.core.s.typingStats || (this.core.s.typingStats = {}); const x = ts[who] || (ts[who] = { starts: 1, stops: 0, sent: 0 }); x.stops++;
    this.core.s.anticipations = [...(this.core.s.anticipations || []), { at: now.toISOString(), who, expected: was.topic, got: null, outcome: 'never came' as const }].slice(-20);
    const habit = x.starts >= 4 && x.stops / x.starts >= 0.5; const name = o.name || 'someone';
    const c = this.core.percept({ at: now, kind: 'social', topic: was.topic, text: habit ? name + ' started typing and stopped again (they do that)' : name + ' was typing and stopped without sending anything', textFr: habit ? name + ' a commencé à écrire pis a arrêté (ça fait souvent ça)' : name + ' écrivait pis a arrêté sans rien envoyer', provenance: 'observed', confidence: 1, strength: habit ? 0.15 : 0.35, valence: 0, ambiguous: !habit });
    const t = this.core.cycle(now, [c], { scene: 'typing-stopped', activity: this.s.activity, mod: this.mods(new Date(this.s.updatedAt)) }); if (t) this.lastCycle = t;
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
  plans(now = new Date(), sync = true): Array<{ text: string; date: string; minute: number | null; activity: string | null; id?: string }> {
    if (sync) this.syncCommitments(now); // (a view of his plans — LIFE, the research app — reads without syncing: watching never changes him)
    const today = local(now).date; const horizon = new Date(now.getTime() + 7 * 864e5).toISOString().slice(0, 10);
    return this.commitments.open().filter((c) => (c.kind === 'plan' || c.kind === 'promise') && c.date >= today && c.date <= horizon)
      .map((c) => ({ text: c.text, date: c.date, minute: c.minute, activity: c.activity, id: c.id })).sort((a, b) => (a.date + String(a.minute ?? 0).padStart(4, '0')).localeCompare(b.date + String(b.minute ?? 0).padStart(4, '0'))).slice(0, 8);
  }
  /** (5.4) his plans from conversations as they were remembered (plan memories), mapped to what the world can do */
  private planMemories(now = new Date()): Array<{ text: string; date: string; minute: number | null; activity: string | null; memory: string; people: string[]; conversation?: string }> {
    const out: Array<{ text: string; date: string; minute: number | null; activity: string | null; memory: string; people: string[]; conversation?: string }> = [];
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
      out.push({ text: m.summary, date, minute, activity: planActivity(m.summary), memory: m.id, people: m.people || [], conversation: m.conversation });
    }
    return out;
  }
  /** (5.4) commitments from his plan memories, his shifts and his assignments (idempotent: the same source, the same id) */
  private syncCommitments(now: Date): void {
    const L = local(now);
    for (const p of this.planMemories(now)) {
      if (this.commitments.s.items.some((c) => c.source === 'suggestion' && c.date === p.date && c.activity === p.activity && p.activity)) continue; // (the same plan, already made when he said yes)
      const who = p.people.find((x) => (CHARACTER_IDS as string[]).includes(x));
      this.commitments.add({ id: 'task:plan-' + p.memory.replace(/[^A-Za-z0-9_-]/g, '_'), kind: /\b(promis|i'll|i will|je vais|j'vais)\b/i.test(p.text) ? 'promise' : 'plan', text: p.text, to: who ? 'person:' + who : null, activity: p.activity, date: p.date, minute: p.minute, source: 'conversation', ref: 'memory:' + p.memory, createdAt: now.toISOString() }, now);
    }
    for (let d = 0; d < 7; d++) { const t = new Date(now.getTime() + d * 864e5); const T = local(t); const shift = T.wd === 3 ? 17 * 60 : T.wd === 6 ? 9 * 60 + 30 : null; if (shift !== null) this.commitments.add({ id: 'task:shift-' + T.date, kind: 'obligation', text: 'Work my shift at the shop', to: 'person:karim', activity: 'shift', date: T.date, minute: shift, source: 'life', createdAt: now.toISOString() }, now); }
    for (const t of this.mind.s.tasks) if (!t.done && t.due >= L.date) this.commitments.add({ id: 'task:school-' + t.id.replace(/[^A-Za-z0-9_-]/g, '_'), kind: 'task', text: t.text, to: null, activity: t.activity, date: t.due, minute: 23 * 60 + 59, source: 'mind', ref: t.id, createdAt: now.toISOString() }, now);
  }
  /** (5.4) the commitments whose time passed: kept or not, with what that means (for him, and for the person) */
  /** (beta 21) a promise to do something WITH someone is kept only together: the same place, or an activity done with
   *  them (online Rocket League with Jay). A promise to someone that isn't about being with them needs nothing more */
  private together(c: Commitment, a: Activity, at: Date): boolean {
    const who = c.to && c.to.startsWith('person:') ? c.to.slice(7) : null; if (!who || !(CHARACTER_IDS as string[]).includes(who) || !/\b(with|avec)\b/i.test(c.text)) return true;
    if (a.with === who) return true; const w = this.npcs.chars.where(who as CharacterId, at); return !!w.place && w.place === 'place:' + this.s.place;
  }
  /** (E2) minutes he spent doing an activity in a window: each stretch lasts until the next decision */
  private minutesDoing(id: string, from: Date, to: Date, now: Date): number {
    const evs = this.db.events(new Date(from.getTime() - 12 * 3600e3).toISOString(), to.toISOString(), 2000).filter((e) => e.kind === 'activity' || e.kind === 'continue' || e.kind === 'sleep' || e.kind === 'stay');
    let m = 0; for (let i = 0; i < evs.length; i++) { const e = evs[i]; const act = e.data && e.data.activity ? e.data.activity : e.activity; if (act !== id) continue; const a0 = Math.max(Date.parse(e.at), from.getTime()); const a1 = Math.min(evs[i + 1] ? Date.parse(evs[i + 1].at) : now.getTime(), to.getTime(), now.getTime()); if (a1 > a0) m += (a1 - a0) / 60000; }
    return m;
  }
  private reviewCommitments(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    this.syncCommitments(sc.start);
    for (const c of this.commitments.overdue(sc.start)) {
      if (c.kind === 'task') { const t = this.mind.s.tasks.find((x) => 'task:school-' + x.id.replace(/[^A-Za-z0-9_-]/g, '_') === c.id); if (t && t.done) this.commitments.resolve(c.id, 'kept', sc.start, 'handed in'); else this.broken(sc, c, ev, 'not done by the deadline'); continue; }
      if (!c.activity) { this.commitments.resolve(c.id, 'lapsed', sc.start, 'nothing in his life to check it against'); continue; }
      if (c.durationMin && c.minute !== null) { // (something that lasts, like a shift: kept if he spent most of the window doing it)
        const start = new Date(Date.parse(c.date + 'T12:00:00Z') + (c.minute - 12 * 60) * 60000 - (local(new Date(c.date + 'T12:00:00Z')).h - 12) * 3600e3);
        const mins = this.minutesDoing(c.activity, start, new Date(start.getTime() + c.durationMin * 60000), sc.start); // (E2: the time he really spent, whatever the clock)
        if (mins >= c.durationMin * 0.6) { this.commitments.resolve(c.id, 'kept', sc.start, 'was there for it (' + Math.round(mins) + ' min)'); continue; }
      }
      this.broken(sc, c, ev, 'the time came and went and he didn\'t do it');
    }
  }
  /** (Félix plan 6.5–6.7) the world moves on: events that are over end (and what they changed goes back); new ones are
   *  proposed by the World Persona (with the model, within its budget) or by the rules-only world, and only what the
   *  validator accepts happens. Social events land in the characters' own lives. */
  private async worldEvents(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    try {
      for (const id of endEvents(this.world, sc.start)) transition({ at: sc.start.toISOString(), subsystem: 'world', entity: id, change: 'ended', cause: 'its time was up' });
      const L = local(sc.start); if (sc.night || L.h < 7 || L.h >= 22) return;
      const mode = this.deps.worldMind || 'persona';
      if (mode === 'off') return;
      let props: Proposal[] = []; let source = 'world:rules';
      if (mode === 'persona' && useModel && mayRun(this.worldPersona, sc.start)) {
        const model = this.deps.chat(); const run = (sig?: AbortSignal): ReturnType<typeof propose> => propose(model, this.world, this.npcs.chars, sc.start, this.worldPersona, sig);
        const r = (this.deps.turns ? await this.deps.turns.asWorld(model, run, this.yieldSignal) : await run(this.yieldSignal)) || { proposals: [], refused: [], ms: 0 }; props = r.proposals; source = 'world:persona';
        for (const x of r.refused) this.world.store.reject('event:proposal', x.raw, x.reasons, 'world:persona', sc.start);
      } else if (!this.s.lived['world-rules:' + L.date + ':' + (L.h < 12 ? 'am' : L.h < 17 ? 'pm' : 'ev')] && (mode === 'rules' || !useModel || !mayRun(this.worldPersona, sc.start))) { /* (beta 18: the rules world looks in morning, afternoon and evening, not once a day) */
        const per = L.h < 12 ? 'am' : L.h < 17 ? 'pm' : 'ev'; this.s.lived['world-rules:' + L.date + ':' + per] = sc.start.toISOString(); props = rulesProposals(this.world, sc.start, per === 'am' ? '' : ':' + per);
      }
      if (!this.s.lived['world-cal:' + L.date]) { this.s.lived['world-cal:' + L.date] = sc.start.toISOString(); for (const p of calendarProposals(this.world, sc.start)) { const r = applyEvent(this.world, p, sc.start, 'world:calendar'); if (r.ok) transition({ at: sc.start.toISOString(), subsystem: 'world', entity: r.id!, change: 'event', cause: 'on the calendar: ' + p.what }); } } // (4.6.0 beta 7: the neighbourhood's calendar, whoever runs the world)
      { /* (beta 17) the World Persona's changes planned for later are kept and happen when their time comes, if they still fit */
        const nowMs = sc.start.getTime(); const later = props.filter((p) => source === 'world:persona' && !['social', 'opportunity'].includes(p.kind) && Date.parse(p.startsAt) > nowMs + 60000);
        if (later.length) { this.worldPersona.scheduled = [...(this.worldPersona.scheduled || []), ...later].slice(-10); props = props.filter((p) => !later.includes(p)); }
        const sched = this.worldPersona.scheduled || []; const due = sched.filter((p) => Date.parse(p.startsAt) <= nowMs); this.worldPersona.scheduled = sched.filter((p) => Date.parse(p.startsAt) > nowMs);
        for (const p of due) { if (p.endsAt && Date.parse(p.endsAt) <= nowMs) continue; const r = applyEvent(this.world, { ...p, startsAt: sc.start.toISOString() }, sc.start, 'world:persona'); if (r.ok) transition({ at: sc.start.toISOString(), subsystem: 'world', entity: r.id!, change: 'event', cause: p.what.slice(0, 160) + ' (planned earlier by the world)' }); }
      }
      let accepted = 0;
      for (const p of props) {
        const r = applyEvent(this.world, p, sc.start, source); if (!r.ok) continue; accepted++;
        transition({ at: sc.start.toISOString(), subsystem: 'world', entity: r.id!, change: 'event', cause: p.what.slice(0, 160) });
        if ((p.kind === 'social' || p.kind === 'opportunity') && p.people) for (const who of p.people) { if ((CHARACTER_IDS as string[]).includes(who)) this.npcs.chars.happen(who as CharacterId, sc.start, p.what, p.effect || {}, r.id!); else if (PEOPLE_DEFS.some((x) => x.id === who)) this.pop.happen(who, sc.start, p.what, p.effect?.mood || 0, p.effect?.stress || 0); } // (beta 10: the neighbourhood's people's lives too)
      }
      if (source === 'world:persona' && this.worldPersona.calls.length) this.worldPersona.calls[this.worldPersona.calls.length - 1].accepted = accepted;
    } catch (e) { log('world events: ' + (e as Error).message); }
  }
  /** (6.7) when he's with someone, they tell him their news (what happened in their lives, that he hadn't heard) */
  private hearFrom(ids: CharacterId[], at: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    // (10.2) he asks them what he's been wondering about, when they'd know
    for (const id of ids) for (const q of this.questions.open()) {
      if (q.about.kind === 'reading' && q.about.person === id) { this.reveal(q.about.ref, at, ev); continue; }
      if (q.about.kind === 'world' && q.about.entity) { const k = this.npcs.chars.s[id].knows[q.about.entity]; if (k && k.how !== 'grew-up') { const sign = k.state.sign ? '"' + String(k.state.sign) + '"' : k.state.status === 'closed' ? 'it\'s closed' : 'it\'s open again'; this.questions.resolve(q.id, at, id + ' said: ' + sign, 'asked', id); this.tom.heard(id, q.about.entity, k.state, at); ev('social', 'Asked ' + id + ' about it: ' + sign, { question: q.id }); } else this.questions.noAnswer(q.id, at, id); }
    }
    for (const id of ids) for (const rd of this.readings.open(id)) if (rd.truth) this.reveal(rd.id, at, ev); // (together: whatever was going on with them comes out)
    for (const id of ids) for (const n of this.npcs.chars.newsFor(id, at)) {
      const name = id === 'mom' ? 'Mom' : id === 'dad' ? 'Dad' : id === 'chloe' ? 'Chloé' : id === 'jay' ? 'Jay' : id === 'noemie' ? 'Noémie' : 'Amira';
      const text = name + ' told me: ' + n.what.replace(/^./, (c) => c.toLowerCase());
      const xid = this.db.experience({ id: newTypedId('experience', at), at: at.toISOString(), mode: 'told', channel: 'conversation', text, place: 'place:' + this.s.place, ref: n.ref, provenance: 'reported', clarity: 1, data: { from: 'person:' + id } });
      ev('social', text, { npc: id, event: n.ref });
      this.seen.push(this.core.percept({ at, kind: 'social', topic: 'friends', text, provenance: 'reported', confidence: 0.9, strength: 0.35, valence: n.valence * 0.5, people: [id] }));
      this.remember(at, 'daily', text, [id], 0.3, n.valence > 0 ? { happiness: 0.04 } : n.valence < 0 ? { sadness: 0.03 } : {}, ['told', 'their-life'], undefined, xid);
    }
  }
  /** (dreams) how much a nightmare from the last 12 hours still holds him (its feeling's strength now) */
  private nightmarePull(now: Date): number {
    let m = 0; for (const t of this.dreamer.s.traces) { if (now.getTime() < t.wokeAt || now.getTime() - t.wokeAt > 12 * 3600e3) continue; const d = this.db.dreams({ night: t.night }).find((x) => x.id === t.dream); if (d && (d.plan as { nightmare?: boolean }).nightmare) m = Math.max(m, emotionStrength(t, now.getTime())); }
    return m;
  }
  /** (batch 9) a page of the simulated web, made from public world facts: reading it is being told (provenance reported) */
  private browse(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const sites = ['reddit', 'stm', 'portal', 'parts', 'weather']; const site = sites[Math.floor(dice(sc.key + ':site') * sites.length)];
    const pub = this.world.store.all('event').filter((e) => e.props.status === 'active' && e.props.visibility === 'public').map((e) => ({ what: String(e.props.what), at: e.updatedAt, place: e.props.place as string | undefined, id: e.id }));
    const disruption = pub.find((e) => /green line|ligne verte/i.test(e.what));
    const c = this.world.conditions();
    const page = this.computer.page(site, { lineStatus: disruption ? disruption.what : null, assignments: this.mind.s.tasks.filter((t) => !t.done).map((t) => ({ text: t.text, due: t.due, progress: t.progress })), publicEvents: pub, ramPrice: this.world.price('price:ram_ddr5_32', 0) || null, weather: c.weather ? c.weather.now + ', ' + c.weather.tempC + '°C' : null });
    if (!page || !page.lines.length) return; this.computer.browse(sc.start, site, page.lines);
    const text = 'Read on ' + page.title + ': ' + page.lines.slice(0, 2).join('; ');
    this.db.experience({ id: newTypedId('experience', sc.start), at: sc.start.toISOString(), mode: 'told', channel: 'message', text, place: 'place:' + this.s.place, ref: site === 'reddit' && pub[0] ? pub[0].id : 'web:' + site, provenance: 'reported', clarity: 0.8, data: { site } });
    ev('computer', text, { site });
    if (site === 'reddit') for (const e of pub) for (const q of this.questions.open()) if (q.about.kind === 'world' && q.about.entity && q.about.entity === e.place) this.questions.resolve(q.id, sc.start, 'saw it on r/montreal: ' + e.what, 'told');
  }
  /** (8.2–8.4) a new day for his body: maybe coming down with something, the day before recorded, patterns noticed,
   *  calling in sick when it's bad, skills fading a little where he hasn't practised */
  private bodyDay(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const prev = local(new Date(sc.start.getTime() - 864e5)).date; const em = this.deps.feelings.state.emotions;
    this.body.record(prev, { sleep: this.lastSleep, workout: (this.s.recent || []).includes('workout'), mood: round(valenceOf(em)), sick: this.body.severity(new Date(sc.start.getTime() - 12 * 3600e3)) });
    const familySick = (this.npcs.chars.s.chloe.memories.slice(-3).some((m) => /sick|malade/i.test(m.what)));
    const got = this.body.maybeFallIll(sc.start, { sleepH: this.lastSleep, familySick });
    { // (beta 10, §14.1: he feels a first sign, not a diagnosis; how he reads it is his, and the next days check it)
      const L4 = local(sc.start); const em4 = this.deps.feelings.state.emotions;
      const rd = this.symptoms.day(L4.date, sc.start, { illnessStartedToday: got ? got.id : null, firstStage: got ? this.body.stage(sc.start) : null, anxiety: em4.anxiety, debtH: this.physio.s.debt || 0, winter: [11, 12, 1, 2, 3].includes(L4.m) });
      if (rd) { const text = 'Woke up with ' + rd.sign; ev('body', text, { sign: rd.sign }); const read = rd.thinksSick ? 'Thinks he\'s coming down with something' : 'Figures it\'s nothing: the dry air, a short night';
        this.remember(sc.start, 'daily', text + '. ' + read, [], 0.25, rd.thinksSick ? { anxiety: 0.05, fatigue: 0.04 } : {}, ['body'], undefined, { mode: 'felt', channel: 'body', provenance: 'interoceptive' } as never);
        ev('mind', read, { reading: rd.thinksSick ? 'sick' : 'nothing' }); this.seen.push(this.core.percept({ at: sc.start, kind: 'body', topic: 'body', text: read, provenance: 'inferred', confidence: 0.6, strength: 0.3, valence: rd.thinksSick ? -0.2 : 0 })); }
      for (const r of this.symptoms.check(sc.start, this.body.severity(sc.start) > 0)) { const ill0 = this.body.s.illness; const what = r.real || this.body.severity(sc.start) > 0 ? (ill0 ? (ILLNESSES.find((k) => k.id === ill0.kind) || { name: 'something' }).name : 'something') : 'nothing'; ev('mind', (r.right ? 'He read it right: ' : 'He read it wrong: ') + (what === 'nothing' ? 'it was nothing' : 'it was ' + what), { readingChecked: r.right }); } }
    const sev = this.body.severity(sc.start);
    if (sev > 0.55) for (const c of this.commitments.open()) if (c.kind === 'obligation' && c.date === local(sc.start).date) { this.commitments.resolve(c.id, 'cancelled', sc.start, 'called in sick (' + (ILLNESSES.find((k) => k.id === this.body.s.illness?.kind)?.name || 'sick') + ')'); ev('commitment', 'Called in sick: ' + c.text, { commitment: c.id }); }
    for (const p of this.body.patterns(sc.start)) { ev('insight', 'Noticed about himself: ' + p.text, { pattern: p.key, effect: p.effect, n: p.n }); this.deps.store.add({ id: newId('b'), kind: 'opinion', summary: p.text, detail: 'Something I noticed about myself from how my days go (' + p.n + ' times).', lang: 'en', when: { start: sc.start.toISOString(), precision: 'time' }, recordedAt: sc.start.toISOString(), source: 'life', provenance: 'inferred', people: [], places: [], tags: ['body', 'self'], importance: 0.4, feelings: {}, valence: 0, vividness: 0.8, links: [], status: 'active', scope: 'self', confidence: 0.7, recalls: 0 }); }
    this.skills.fade(sc.start);
  }
  /** (dreams) what's on his mind tonight: the plot material of his dreams */
  private dreamConcerns(now: Date): Array<{ text: string; valence: number; memory?: string }> {
    const out: Array<{ text: string; valence: number; memory?: string }> = [];
    for (const w of this.mind.s.worries) out.push({ text: w.text, valence: -Math.min(1, w.intensity), memory: 'concern:worry:' + w.key });
    for (const r of this.readings.open()) out.push({ text: r.what, valence: r.valence, memory: 'concern:' + r.id });
    for (const c of this.commitments.s.items) { if (c.status === 'broken' && c.resolvedAt && now.getTime() - Date.parse(c.resolvedAt) < 3 * 864e5) out.push({ text: c.text, valence: -0.5, memory: 'concern:' + c.id }); if (c.status === 'open' && (c.kind === 'plan' || c.kind === 'promise') && Date.parse(c.date + 'T12:00:00Z') - now.getTime() < 2 * 864e5) out.push({ text: c.text, valence: 0.3, memory: 'concern:' + c.id }); }
    for (const t of this.mind.pending(now)) if (Date.parse(t.due + 'T23:00:00Z') - now.getTime() < 3 * 864e5) out.push({ text: t.text + ' is due', valence: -0.4, memory: 'concern:task:' + t.id });
    return out.slice(0, 8);
  }
  /** (dreams) waking up: the night's dreams, what reached waking memory, what he believes, what the dream left in his mood */
  private wakeDreams(sc: Scene, onset: Date, mood: Record<string, number>, rush: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number, body?: { asleepAt: number; sOnset: number }): void {
    try {
      const mems = this.deps.store.view(null).filter((m) => m.scope === 'self' && m.kind !== 'dream' && m.provenance !== 'inferred');
      const { traces, awakenings } = this.dreamer.night({ onset, wake: sc.start, body, memories: mems, concerns: this.dreamConcerns(sc.start), mood: { anxiety: mood.anxiety || 0, sadness: mood.sadness || 0, happiness: mood.happiness || 0, excitement: mood.excitement || 0, loneliness: mood.loneliness || 0 }, rush });
      const at = sc.start.getTime(); let any = false;
      // woken by a nightmare in the night: on his timeline at that hour; lost sleep
      for (const aw of awakenings) {
        const t = new Date(aw.at); const L = local(t); const mins = Math.round((aw.backAt - aw.at) / 60000);
        this.db.event({ at: t.toISOString(), scene: sc.key, kind: 'awake', place: this.s.place, activity: 'sleep', text: 'Woke up at ' + (L.h % 12 || 12) + ':' + String(L.min).padStart(2, '0') + ' am from a nightmare, heart pounding; took ' + mins + ' minutes to fall back asleep', data: { dream: aw.dream, intensity: aw.intensity, minutesAwake: mins } });
        this.deps.feelings.save(impulse(this.deps.feelings.state, { fatigue: Math.min(0.12, mins / 400) }, { why: 'a broken night', now: sc.start, weight: 0.8 }));
      }
      // a slow morning: lying there, he goes over what's left of it (rehearsal); a rushed one wipes it
      const last = traces[traces.length - 1];
      if (last && !rush && dice(last.dream + ':bed') < 0.4) { const now3 = at + 3 * 60000; const keep = this.dreamer.access(last, now3).items.map((e) => e.id); if (keep.length) this.dreamer.rehearse(last.dream, now3, keep, 0.3, 'went over it in bed'); }
      for (const tr of traces) {
        const acc = this.dreamer.access(tr, at); const plan = this.db.dreams({ night: tr.night }).find((d) => d.id === tr.dream);
        if (plan) this.db.dream({ ...plan, recalled: acc.level !== 'none', clarity: acc.level === 'full' ? 1 : acc.level === 'partial' ? 0.7 : acc.level === 'fragmented' ? 0.45 : acc.level === 'emotional' ? 0.25 : acc.level === 'awareness' ? 0.1 : 0 });
        if (acc.level === 'none') continue; any = true;
        const p = (plan ? plan.plan : {}) as { emotion?: { valence: number; intensity: number }; nightmare?: boolean; stage?: string; fragments?: Array<{ memory: string }> };
        const v = p.emotion ? p.emotion.valence : 0, inten = p.emotion ? p.emotion.intensity : 0.3;
        // (the carryover is the dream's feeling, as strongly as it's still there: it outlasts the events, and fades like any feeling)
        const sEmo = emotionStrength(tr, at);
        const dom = (p as { emotion?: { dominant?: string } }).emotion?.dominant || '';
        const k = round(Math.abs(v) * sEmo * 0.35);
        const feel: EmotionDelta = v < -0.2 ? { anxiety: k, ...(dom === 'fear' ? { fear: round(k * 0.8) } : {}), ...(dom === 'sadness' ? { sadness: round(k * 0.8) } : {}), ...(dom === 'embarrassment' ? { embarrassment: round(k * 0.7) } : {}) } : v > 0.25 ? { happiness: k, amusement: round(k * 0.4) } : {};
        const mid = this.remember(sc.start, 'dream', acc.text, [...new Set(acc.items.flatMap((e) => e.people || []))], round(0.1 + inten * 0.3), feel, ['dream', 'dream-recall', 'recall-' + acc.level, 'dream:' + tr.dream], 'A dream, not something that really happened.', { mode: 'dreamt', channel: 'thought', provenance: 'dream', ref: 'dream:' + tr.dream });
        if (mid) this.dreamer.s.memories[tr.dream] = mid;
        ev('dream', acc.text, { dream: tr.dream, level: acc.level });
        if (['full', 'partial', 'fragmented'].includes(acc.level)) this.toTell = { dream: tr.dream, level: acc.level, items: acc.items.map((e) => e.text), feel: (p as { emotion?: { dominant?: string } }).emotion?.dominant || '', nightmare: !!p.nightmare, at: sc.start.toISOString() }; /* (beta 18: told in his own words, later) */
        if ((acc.level === 'full' || acc.level === 'partial' || acc.level === 'fragmented') && !this.toNarrate.includes(tr.dream)) this.toNarrate.push(tr.dream);
        // what the dream leaves: its mood (the feeling outlasts the events), seen by his mind as a dream
        if (Object.keys(feel).length && k > 0.005 && DREAM_PARAMS.use.carryover) this.deps.feelings.save(impulse(this.deps.feelings.state, feel, { why: (p.nightmare ? 'the nightmare' : 'the dream') + ' he woke up from', now: sc.start, weight: 0.8 }));
        this.seen.push(this.core.percept({ at: sc.start, kind: 'thought', topic: 'day', text: (p.nightmare ? 'Can\'t shake the nightmare: ' : 'Woke up from a dream: ') + acc.text, provenance: 'dream', confidence: 1, strength: round(0.2 + inten * 0.4 + (p.nightmare ? 0.2 : 0)), valence: v }));
        // (overnight emotional processing: what a REM dream replayed stings a little less after it; van der Helm & Walker 2009)
        if (p.stage === 'REM') for (const f of p.fragments || []) { const m = this.deps.store.get(f.memory); if (m && m.valence < -0.2 && m.feelings) { const soft: EmotionDelta = {}; for (const [k, x] of Object.entries(m.feelings)) soft[k as Emotion] = round((x || 0) * 0.93); this.deps.store.touch(m.id, { feelings: soft }); } }
      }
      for (const b of this.dreamer.active().filter((x) => x.kind === 'waking' && Date.parse(x.since) === at)) ev('dream-belief', (b.confidence >= 0.6 ? 'Woke up sure that ' : 'Woke up half believing that ') + b.text + ' (' + Math.round(b.confidence * 100) + '% sure)', { dream: b.dream, belief: b.id });
      if (!any) ev('dream', 'Woke up without remembering any dream', { dreams: traces.length });
    } catch (e) { log('dreams: ' + (e as Error).message); }
  }
  /** (dreams) during the day: beliefs corrected, fragments cued back, later confusions */
  private dreamTick(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    try {
      const a = activity(this.s.activity); const people = [...new Set([...(a && a.with && a.with !== 'family' ? [a.with] : []), ...(a && a.with === 'family' ? ['mom', 'dad', 'chloe'] : []), ...(this.s.activity === 'hang_jay' || this.s.activity === 'rocket_league' ? ['jay'] : [])])];
      const out = this.dreamer.tick(sc.start.getTime(), { people, places: [this.s.place], phone: !['classes', 'shift', 'sleep'].includes(this.s.activity), awake: this.s.activity !== 'sleep' });
      for (const o of out) {
        ev(o.kind === 'corrected' ? 'dream-belief' : 'dream', o.text, { dream: o.dream, element: o.element, kind: o.kind });
        if (o.kind === 'misattributed') this.questions.ask({ id: 'q-dream-' + o.dream + '-' + o.element, text: 'Did that really happen, or did I dream it? (' + o.text.replace(/^[^:]*: /, '') + ')', topic: 'day', about: { kind: 'dream', ref: 'dream:' + o.dream + ':' + o.element }, stakes: 0.4, uncertainty: 0.6, createdAt: sc.start.toISOString() });
        if (o.kind === 'corrected') for (const q of this.questions.open()) if (q.about.ref === 'dream:' + o.dream + ':' + o.element) this.questions.resolve(q.id, sc.start, 'it was a dream', 'evidence');
        this.seen.push(this.core.percept({ at: sc.start, kind: 'thought', topic: 'day', text: o.text, provenance: o.kind === 'misattributed' ? 'recalled' : 'dream', confidence: o.kind === 'misattributed' ? 0.4 : 1, strength: 0.3 }));
        const has = this.dreamer.s.memories[o.dream];
        if (o.kind === 'cued' && !has) { const tr = this.dreamer.s.traces.find((t) => t.dream === o.dream) as Trace; const acc = this.dreamer.access(tr, sc.start.getTime()); const mid = this.remember(sc.start, 'dream', acc.text || o.text, [], 0.12, {}, ['dream', 'dream-recall', 'recall-' + acc.level, 'dream:' + o.dream, 'cued'], 'A dream, not something that really happened (it came back later in the day).', { mode: 'dreamt', channel: 'thought', provenance: 'dream', ref: 'dream:' + o.dream }); if (mid) this.dreamer.s.memories[o.dream] = mid; }
      }
    } catch (e) { log('dreams: ' + (e as Error).message); }
  }
  /** (dreams, research) the original dream told in words by the model, from its plan only (his recollection is separate) */
  private async narrate(id: string): Promise<void> {
    const d = this.db.dreams({ limit: 60 }).find((x) => x.id === id); if (!d) return;
    const p = d.plan as unknown as { fragments: Array<{ text: string; role: string }>; plot: string; transformations: Array<{ text: string }>; emotion: { dominant: string } };
    try {
      const r = await complete(this.deps.chat(), [
        { role: 'system', content: 'You write a dream exactly as specified, the way the dreamer (Félix, ' + ageOn(d.night || local(new Date()).date) + ', Montréal) would tell it if he remembered all of it: first person, past tense, two or three sentences, dream logic. Use only the elements given; nothing explicit; no intro, no interpretation.' },
        { role: 'user', content: 'Elements (where they came from in his life): ' + p.fragments.map((f) => f.role + ': ' + f.text).join(' | ') + '\nWhat happens: ' + p.plot + '\nStrange parts: ' + (p.transformations.map((t) => t.text).join('; ') || 'none') + '\nFeeling: ' + p.emotion.dominant + '\nThe dream:' }
      ], { temperature: 0.8, maxTokens: 110, slot: SLOT.other, timeoutMs: 60000, signal: this.yieldSignal });
      const text = String(r.text || '').replace(/^["“]|["”]$/g, '').trim().slice(0, 500); if (text) this.db.dream({ ...d, text });
    } catch (e) { log('dreams: narration failed: ' + (e as Error).message); }
  }

  /** (5.8, experiments) settle a commitment from outside the scene loop, through the same consequences */
  settle(id: string, status: 'kept' | 'broken', at: Date, why: string): void {
    const sc = { key: lastScene(at).key, start: at } as unknown as Scene; const ev = (kind: string, text: string, data?: Record<string, unknown>): number => this.db.event({ at: at.toISOString(), scene: sc.key, kind, place: this.s.place, activity: this.s.activity, text, data });
    const c = this.commitments.get(id); if (!c) return;
    if (status === 'broken') this.broken(sc, c, ev, why);
    else if (this.commitments.resolve(id, 'kept', at, why)) { const who = c.to && c.to.startsWith('person:') ? c.to.slice(7) : null; if (who && (CHARACTER_IDS as string[]).includes(who)) this.npcs.chars.event(who as CharacterId, at, 'Félix did what he said: ' + c.text, { trust: 0.04, closeness: 0.02, valence: 0.4, ref: c.id }); if (c.to) this.egoEvent({ kind: 'outcome', domain: 'integrity', valence: 1, magnitude: 0.25, cause: 'effort', text: 'Did what he said he would: ' + c.text, ref: c.id }, at); }
    this.save();
  }
  /** (beta 16) he cancels ahead on someone: he tells them, it costs less than not showing up (notice softens it), and it stays with him a little */
  private cancelledOn(sc: Scene, c: Commitment, because: string): void {
    const who = c.to && c.to.startsWith('person:') ? c.to.slice(7) : null; if (!who) return; const isChar = (CHARACTER_IDS as string[]).includes(who);
    const nm = isChar ? display(who as CharacterId) : (PEOPLE_DEFS.find((p0) => p0.id === who)?.name.split(' ')[0] || who);
    if (isChar) this.npcs.chars.event(who as CharacterId, sc.start, 'Félix cancelled ahead: ' + c.text + ' (he had ' + because.toLowerCase() + ')', { trust: -0.04, mood: -0.04, closeness: -0.01, valence: -0.3, ref: c.id });
    if (!this.phone.dead) { if (NAMES[who as NpcId]) { const ob = this.npcs.s.outbox || (this.npcs.s.outbox = []); ob.push({ id: 'out:' + sc.start.getTime().toString(36) + who + 'c', to: who as NpcId, at: sc.start.toISOString(), text: null, why: 'you have to cancel (' + c.text.slice(0, 80) + ') because you have ' + because.toLowerCase().replace(/^task:|^shift:/, '').slice(0, 80) + '; say sorry and offer another time' } as unknown as (typeof ob)[number]); } /* (beta 18: his own words, written by the model with the rest of his texts; no template) */
      this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'social', place: this.s.place, activity: this.s.activity, text: 'Let ' + nm + ' know he can\'t make it anymore (he has ' + because.toLowerCase().replace(/^task:|^shift:/, '').slice(0, 60) + ')', data: { cancelled: c.id } }); }
    this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: 0.04 }, { why: 'cancelling on ' + nm, now: sc.start }));
    this.remember(sc.start, 'daily', 'Had to cancel on ' + nm + ' (' + c.text.slice(0, 80) + ') because of ' + because.toLowerCase().slice(0, 60) + '; ' + nm + ' was counting on me', [], 0.35, { guilt: 0.04 }, ['commitment', 'cancelled']);
  }
  private broken(sc: Scene, c: Commitment, ev: (k: string, t: string, d?: Record<string, unknown>) => number, why: string): void {
    if (!this.commitments.resolve(c.id, 'broken', sc.start, why)) return;
    const who = c.to && c.to.startsWith('person:') ? c.to.slice(7) : null;
    if (who && (CHARACTER_IDS as string[]).includes(who)) { this.npcs.chars.event(who as CharacterId, sc.start, 'Félix didn\'t do what he said: ' + c.text, { trust: -0.12, mood: -0.08, closeness: -0.03, valence: -0.6, ref: c.id }); this.witness(who, 'broke', sc.start, c.text); }
    const name = who ? (who === 'karim' ? 'Karim' : who === 'jay' ? 'Jay' : who === 'noemie' ? 'Noémie' : who === 'amira' ? 'Amira' : who) : '';
    if (who && !this.phone.dead) { const isChar = (CHARACTER_IDS as string[]).includes(who); const truth = 'was ' + (activity(this.s.activity)?.doing || 'doing something else').replace(/\byour\b/g, 'his').replace(/\byou\b/g, 'him'); void why; const exName = isChar ? display(who as CharacterId) : (PEOPLE_DEFS.find((p0) => p0.id === who)?.name.split(' ')[0] || who); const witnesses = this.peopleHere(sc.start).filter((p0) => p0 !== who); // (beta 15, §38: the truth, or an excuse)
      const ex = this.rep.excuse({ to: who, truth: /oversl|asleep|sleep/.test(this.s.activity) ? 'overslept' : this.s.activity === 'rocket_league' ? 'lost track of time gaming' : truth, closeness: isChar ? this.npcs.chars.s[who as CharacterId].closeness : 0.4, integrity: Math.max(0, Math.min(1, this.ego.s.domains.integrity?.level ?? 0.6)), wouldKnow: Math.min(1, witnesses.length * 0.4), key: c.id, at: sc.start });
      if (NAMES[who as NpcId]) { const ob = this.npcs.s.outbox || (this.npcs.s.outbox = []); ob.push({ id: 'out:' + sc.start.getTime().toString(36) + who + 'x', to: who as NpcId, at: sc.start.toISOString(), text: null, why: 'you didn\'t do what you said (' + c.text.slice(0, 80) + '); say sorry' + (ex.lie ? ', and your excuse (not quite true) is: ' + ex.told : ', and tell them what really happened: ' + ex.told) } as unknown as (typeof ob)[number]); } /* (beta 18: the decision (the truth or an excuse) is his rules'; the words are his own, written by the model) */
      ev('social', 'Texted ' + exName + ' to say sorry' + (ex.lie ? ', with an excuse that isn\'t quite true (' + ex.told.replace(/^./, (x0) => x0.toLowerCase()) + ')' : ' (' + ex.told.replace(/^./, (x0) => x0.toLowerCase()) + ')'), { excuse: c.id, lie: ex.lie }); if (ex.lie) { this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: 0.05 }, { why: 'the excuse he gave ' + name, now: sc.start })); if (witnesses.length) this.lives.fact('lie:' + c.id, 'Félix was really ' + truth + ' when he told ' + name + ' that ' + ex.told, true, witnesses.filter((p0) => (CHARACTER_IDS as string[]).includes(p0)).map((p0) => ({ id: p0 as CharacterId, how: 'saw' as const })), sc.start); } }
    const text = 'I didn\'t do what I said I would: ' + c.text.replace(/^./, (x) => x.toLowerCase()) + (name ? ' (' + name + ' was counting on me)' : '');
    ev('commitment', text, { commitment: c.id, status: 'broken' });
    (this.counterfactuals.queue || (this.counterfactuals.queue = [])).push({ id: 'cf:' + c.id, about: text, at: c.minute !== null ? new Date(Date.parse(c.date + 'T12:00:00Z') + (c.minute - 12 * 60) * 60000 - (local(new Date(c.date + 'T12:00:00Z')).h - 12) * 3600e3).toISOString() : sc.start.toISOString() });
    this.deps.feelings.save(impulse(this.deps.feelings.state, { guilt: c.to ? 0.18 : 0.1, anxiety: 0.04 }, { why: text, now: sc.start }));
    const er = this.egoEvent({ kind: 'outcome', domain: 'integrity', valence: -1, magnitude: c.to ? 0.45 : 0.25, cause: 'effort', public: !!who, feltAlready: true, text, source: who ? { who, closeness: 0.6, credibility: 1 } : undefined, ref: c.id }, sc.start); if (who) this.egoAccept(who, -0.4, sc.start); // (track G)
    const shallow = er && er.response === 'defended' ? this.ego.encodingFactor(sc.start) : 1;
    this.remember(sc.start, 'daily', text, who ? [who] : [], round((c.to ? 0.4 : 0.25) * shallow), { guilt: 0.15 }, shallow < 1 ? ['commitment', 'broken', 'self-protected'] : ['commitment', 'broken'], undefined, { mode: 'felt', channel: 'thought', provenance: 'observed', ref: c.id });
  }

  /** his situation right now, for his conversations: what he's doing, on his way somewhere, busy, worn out, what happened lately */
  /** (beta 25) a few minutes together: bids and how they're met, good news, a step deeper, closeness; each moves trust and satisfaction a little, for both */
  /** (beta 28) whether time with her (or something for her) is possible now, and how much he wants it; null: not possible */
  private togetherGate(id: string, now: Date): number | null {
    const p = this.romance.partner(); if (!p || p.id !== 'noemie' || !['dating', 'together', 'established', 'committed', 'engaged', 'married'].includes(p.stage)) return null;
    const e = this.deps.feelings.state.emotions; const months = p.since ? (now.getTime() - Date.parse(p.since)) / 864e5 / 30 : 0; const mind = this.love.onMind(months);
    if (id === 'hang_noemie') { const w = this.npcs.chars.where('noemie', now); if (w.busy || w.asleep) return null; const C = this.npcs.chars.s.noemie; const since = C.lastWithFelix ? (now.getTime() - Date.parse(C.lastWithFelix)) / 864e5 : 9; if (since < 1.5) return null; if (this.commitments.open().some((c) => c.id.startsWith('task:date-') && c.date === local(now).date)) return null;
      if (dice('noemie-yes:' + local(now).date + ':' + local(now).h) > 0.35 + C.mood * 0.4 + C.closeness * 0.2) return null; /* (he asks; she's free but not always up for it) */ return round(Math.min(1.2, (since - 1.5) * 0.25 + mind * 0.6 + e.loneliness * 0.4 + e.affection * 0.3) - 0.3); }
    const kind = id; const last = this.love.sinceMade(kind, now); if (last !== null && last < (id === 'note_her' ? 6 : id === 'playlist_her' ? 10 : 14)) return null; if (this.love.pending().length >= 2 || this.love.pending().some((g) => now.getTime() - Date.parse(g.at) < 20 * 3600e3)) return null; /* (one thing at a time, not a note and a playlist in the same minute) */ if (id === 'plan_surprise' && this.love.s.surprise) return null;
    return round(e.affection * 0.8 + mind * 0.4 - 0.55);
  }
  /** (beta 28) he made something for her (or planned one), alone */
  private forHer(id: string, p: { id: string; name: string }, at: Date): void {
    if (id === 'plan_surprise') { const opts = dateOptions(Number(local(at).date.slice(5, 7))).filter((x) => !this.couple.s.decisions.slice(-3).some((d0) => d0.chose === x.id)); const best = [...opts].sort((a0, b0) => (b0.her - b0.cost / 200) - (a0.her - a0.cost / 200))[0]; if (!best) return; this.love.s.surprise = best.id; this.love.made('plan_surprise', 'told her he has a surprise planned for their next date, and wouldn\'t say what', at); this.remember(at, 'daily', 'Planned a surprise for ' + p.name + ': ' + best.label + ' (she doesn\'t know yet)', [p.id], 0.5, { excitement: 0.05 }, ['romance']); return; }
    const songs = this.love.s.moments.filter((m) => /song|music|EP|band/i.test(m.text)).length; this.love.made(id, id === 'playlist_her' ? 'gave her the playlist he made for her' + (songs ? ', with the song she showed him' : '') : 'slipped her the little note he wrote her', at);
    this.remember(at, 'daily', (id === 'playlist_her' ? 'Made ' + p.name + ' a playlist' : 'Wrote ' + p.name + ' a little note'), [p.id], 0.4, { affection: 0.04 }, ['romance']);
  }
  /** (beta 28) an evening in with her: what they do, decided together (social/couple.ts) */
  private eveningIn(at: Date, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const p = this.romance.partner(); if (!p) return; const her = this.npcs.chars.s.noemie; const love = (id: string): number => this.pursuits.love(id); const recent = this.couple.s.decisions.filter((d0) => d0.topic === 'evening in').slice(-3).map((d0) => d0.chose);
    const raw: Array<[string, string, number, number]> = [['movie', 'a movie on his laptop, under a blanket', 0.55 + love('movies') * 0.2, 0.6], ['cook', 'cooking something together', 0.4 + love('food') * 0.3, 0.6], ['games', 'him teaching her Rocket League', 0.5 + love('games') * 0.35, 0.35], ['music', 'her playing bass while he listens (and fails to learn a chord)', 0.45 + love('music') * 0.3, 0.8], ['study', 'studying side by side, mostly', 0.3, 0.45 + (her.stress - 0.3) * 0.5], ['talk', 'just talking on his bed for hours', 0.5 + this.love.s.depth * 0.3, 0.55 + this.love.s.depth * 0.3], ['biscuit', 'walking Biscuit together, then tea', 0.45, 0.5]];
    const opts: Opt[] = raw.map(([id, label, f, p0]) => { const rep0 = recent.filter((x) => x === id).length * 0.15; return { id, label, f: round(clamp(f - rep0 + (dice('ein-f:' + id + at.toISOString().slice(0, 10)) - 0.5) * 0.1)), p: round(clamp(p0 - rep0 + (her.mood - 0.6) * 0.2 + (dice('ein-p:' + id + at.toISOString().slice(0, 10)) - 0.5) * 0.15)) }; });
    const d = this.couple.decide('evening in', opts, { at, proposer: dice('ein-who:' + at.toISOString().slice(0, 13)) < 0.5 ? 'felix' : 'partner', care: { felix: Math.min(0.9, 0.3 + p.sat.his * 0.5), partner: Math.min(0.9, 0.3 + p.sat.theirs * 0.5) }, tolerance: { felix: 0.15, partner: 0.12 }, key: 'ein:' + at.toISOString().slice(0, 13) }); if (!d) return;
    this.s.withHer = d.label; ev('social', 'Hanging out with ' + p.name + ' at ' + (this.s.place === 'home' ? 'his place' : 'her place') + ': ' + d.label + ' (' + (d.by === 'his pick' ? 'his idea' : d.by === 'her pick' ? 'her idea' : d.by === 'compromise' ? 'they met in the middle' : 'they both wanted that') + ')', { couple: 'evening in', by: d.by });
    this.npcs.chars.together('noemie', at, d.label); this.remember(at, 'daily', 'An evening in with ' + p.name + ': ' + d.label, [p.id], 0.5, { affection: 0.05, happiness: 0.05 }, ['romance']);
  }
  /** (beta 35) the part of the evening they're in, for what fits to say and do */
  private situationNow(at: Date): keyof typeof SITUATION {
    const st = this.s.special ? specialStepAt(this.s.special, at) : null; const set = this.settingNow(at); const L9 = local(at); const m9 = L9.h * 60 + L9.min; const guest = !!(this.s.special && specialGuest(this.s.special, at));
    if (this.s.activity === 'cuddle_noe') return 'cuddling'; if (st && st.activity === 'breakfast' || set === 'morning') return 'morning'; if (set === 'eating' || (st && st.activity === 'eat_out')) return 'eating'; if (set === 'metro') return 'metro'; if (set === 'skating' || set === 'screen' || set === 'shop') return set;
    if (set === 'walk') return 'walking'; if (this.s.place === 'home' && guest && (m9 >= 21 * 60 + 30 || m9 < 5 * 60)) return 'late'; return 'room';
  }
  /** (beta 28) where they are, for what can happen between them */
  private settingNow(at: Date): 'walk' | 'metro' | 'eating' | 'home' | 'morning' | 'skating' | 'screen' | 'shop' {
    const st = this.s.special ? specialStepAt(this.s.special, at) : null; if (st && /metro/i.test(st.text)) return 'metro'; const pl = this.s.place, ac = this.s.activity;
    if (ac === 'breakfast') return 'morning'; if (pl === 'rink' || ac === 'skate') return 'skating'; if (pl === 'forum' || ac === 'movie' || ac === 'netflix') return 'screen'; if (pl === 'friperie' || pl === 'games') return 'shop';
    if (ac === 'park_walk' || ['park', 'beach', 'old_port', 'canal', 'angrignon_park', 'atwater_market'].includes(pl)) return 'walk'; if (['eat_out', 'cafe_coffee', 'cook'].includes(ac) || ['pho', 'pizza', 'sushi', 'brunch', 'brasserie', 'cafe', 'cafe_bloc'].includes(pl)) return 'eating';
    if (this.s.travelUntil && Date.parse(this.s.travelUntil) > at.getTime()) return 'metro'; return 'home';
  }
  /** (beta 27) his romantic thoughts' content, from his record (social/romantic-mind.ts) */
  private romSeeds(at: Date, p: { id: string; name: string; stage: string; since?: string | null }, together: boolean, outside: boolean, dark: boolean, w: { tempC: number; code: number } | null): RomSeed[] {
    const isChar = (CHARACTER_IDS as string[]).includes(p.id); const t = at.getTime(); const sp = this.s.special;
    const shared = this.deps.store.view(null).filter((m) => (m.people || []).includes(p.id) && m.kind !== 'dream' && m.importance >= 0.4).slice(-40).map((m) => ({ summary: m.summary, at: m.when.start.length > 10 ? m.when.start : m.when.start + 'T12:00:00Z', importance: m.importance })).filter((m) => t - Date.parse(m.at) > 3 * 3600e3);
    const upcoming = [...(sp ? sp.steps.filter((x) => Date.parse(x.from) > t && Date.parse(x.from) - t < 14 * 3600e3).map((x) => x.text) : []), ...this.commitments.open().filter((c) => c.to === 'person:' + p.id && Date.parse(c.date + 'T12:00:00Z') - t < 4 * 864e5).map((c) => c.text)].filter((x, i, a) => a.indexOf(x) === i);
    const C = isChar ? this.npcs.chars.s[p.id as CharacterId] : null; const herLately = C ? C.memories.filter((m) => !/Félix|Felix/.test(m.what) && t - Date.parse(m.at) < 14 * 864e5).slice(-6).map((m) => m.what) : [];
    const herGoals = isChar ? [...(this.lives.s.lives[p.id as CharacterId]?.goals || []).filter((g) => g.status === 'active').map((g) => g.text), ...(CHARACTERS.find((c) => c.id === p.id)?.goals || [])].slice(0, 5) : [];
    const e = this.deps.feelings.state.emotions; const months = p.since ? (t - Date.parse(p.since)) / 864e5 / 30 : 0;
    const around = !together ? null : [outside ? (dark ? 'the dark, the city lights' : 'daylight, outside') : this.s.place === 'home' ? 'his room, just the two of them' : (place(this.s.place)?.name || null), w ? Math.round(w.tempC) + '°C' + (w.code >= 71 && w.code <= 77 ? ', snow falling' : w.code >= 51 && w.code <= 67 ? ', rain' : '') : null].filter(Boolean).join(', ') || null;
    const th = isChar ? this.npcs.thread(p.id as NpcId) : []; const lastHer = [...th].reverse().find((x) => x.from === 'them'); const lastMine = th[th.length - 1];
    const herText = lastHer && t - Date.parse(lastHer.at) < 8 * 3600e3 && t >= Date.parse(lastHer.at) ? lastHer.text.slice(0, 120) : null; const waiting = !together && lastMine && lastMine.from === 'felix' && t - Date.parse(lastMine.at) > 25 * 60000 && t - Date.parse(lastMine.at) < 10 * 3600e3 ? Math.round((t - Date.parse(lastMine.at)) / 60000) : null;
    const lastT = C && C.lastWithFelix ? { at: C.lastWithFelix, what: (C.memories.filter((m) => /^spent time with Félix: /.test(m.what)).slice(-1)[0]?.what || '').replace(/^spent time with Félix: /, '') } : null;
    const reminder = !together ? (() => { const here = this.s.place; const m = this.deps.store.view(null).filter((x) => (x.people || []).includes(p.id) && (x.places || []).some((pl) => pl.includes(here)) && x.kind !== 'dream' && x.summary.length >= 30 && !/\b(texted|answered|replied)\b|["“«]|^\w+day \d\d-\d\d/i.test(x.summary)).slice(-1)[0]; return m && here !== 'home' ? m.summary.slice(0, 120) : null; })() : null;
    return romanticSeeds({ herText, waiting, lastTogether: lastT, reminder, at, name: p.name, together, stage: p.stage, monthsTogether: months, moments: this.love.s.moments.slice(-12), shared, upcoming, herGoals, herLately, depth: this.love.s.depth, affection: this.love.s.affection, anxiety: e.anxiety, affectionFelt: e.affection, happiness: e.happiness, around }, together ? 5 : 2);
  }
  /** (beta 33) the facts of an evening together, from the record: the date and season, what they've done so far and what's
   *  next, how long they've known each other, and where the evening is (light at first, real talk, then closer). Public
   *  facts only: both sides get these */
  private dateFacts(at: Date, force?: string): string {
    const L9 = local(at); const p = this.romance.partner(); const sp = this.s.special; const t = at.getTime();
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']; const winter = [12, 1, 2, 3].includes(L9.m);
    const done = sp ? sp.steps.filter((x) => Date.parse(x.from) <= t).map((x) => x.text.replace(/^./, (c) => c.toLowerCase())) : []; const next = sp ? sp.steps.find((x) => Date.parse(x.from) > t) : null;
    const first = this.deps.store.view(null).filter((m) => (m.people || []).includes('noemie') && m.kind !== 'dream').map((m) => Date.parse(m.when.start.length > 10 ? m.when.start : m.when.start + 'T12:00:00Z')).filter((x) => !isNaN(x)).sort((a, b) => a - b)[0];
    const wk = (ms: number): string => { const d = Math.round(ms / 864e5); return d < 14 ? d + ' days' : Math.round(d / 7) + ' weeks'; };
    const run = this.love.s.run; const mins = run ? (t - Date.parse(run.from)) / 60000 : 0; const phase = mins < 45 ? 'the start: light, catching up on their days, a bit of nerves' : mins < 150 ? 'the middle: comfortable now, real talk, stories, plans, something true' : 'later: closer, quieter, tender';
    return ['It\'s ' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][L9.wd] + ' ' + months[L9.m - 1] + ' ' + L9.d + ', ' + clock(at) + (winter ? ' (winter in Montréal: cold, dark early, snow and ice; no leaves, no insects)' : ''),
      done.length ? 'Tonight so far: ' + done.join('; then ') : '', next ? 'Still ahead tonight: ' + next.text.replace(/^./, (c) => c.toLowerCase()) : '',
      first ? 'They met ' + wk(t - first) + ' ago' + (p && p.since ? ', and have been seeing each other for ' + wk(t - Date.parse(p.since)) : '') : '', 'Where the evening is: ' + phase, 'Right now: ' + SITUATION[force || this.situationNow(at)]].filter(Boolean).join('. ') + '.';
  }
  /** (beta 30) one moment between them, recorded with its consequences */
  private applyMoment(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number, p: NonNullable<ReturnType<Romance['partner']>>, m: Moment): void {
    const isChar = (CHARACTER_IDS as string[]).includes(p.id); p.trust = up(p.trust, m.delta * 0.6); p.sat.his = up(p.sat.his, m.delta); p.sat.theirs = up(p.sat.theirs, m.delta * (m.by === 'her' && m.response === 'away' ? 1.6 : 1));
    this.db.event({ at: m.at && m.at > sc.start.toISOString() ? m.at : sc.start.toISOString(), scene: sc.key, kind: 'romance', place: this.s.place, activity: this.s.activity, text: m.text + (m.says ? ' : « ' + m.says + ' »' : ''), data: { by: m.by, kind: m.kind, response: m.response, ...(m.says ? { says: m.says, voiced: true } : {}) } }); void ev; /* (beta 35: each line at its own moment) */
    if (m.delta > 0) this.deps.feelings.save(impulse(this.deps.feelings.state, { affection: 0.03, happiness: 0.02 }, { why: m.text.toLowerCase().slice(0, 100), now: sc.start }));
    if (m.kind === 'depth' || m.kind === 'affection' || (m.says && m.delta >= 0.012)) this.remember(sc.start, 'daily', m.text + (m.says ? ' (« ' + m.says + ' »)' : '') + ' (with ' + p.name + ')', isChar ? [p.id] : [], 0.45, { affection: 0.05 }, ['romance']);
  }
  /** (beta 30) a date's turns: Noémie's from the World Persona (her life, never his mind), his from his own model (his
   *  feelings); whether he's present for her bid is decided by his state first. Returns whether they're being voiced */
  private async dateTurns(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number, opt: { bed?: boolean } = {}): Promise<boolean> {
    const p = this.romance.partner(); if (!p || p.id !== 'noemie') return false; const L = this.love.s; const t = sc.start.getTime();
    if (!L.run) { L.run = { from: sc.start.toISOString(), with: p.id }; L.lines = []; L.awaiting = null; L.topics = []; }
    const lines = L.lines || (L.lines = []); const calls = this.s.dateCalls || (this.s.dateCalls = { at: null, ok: null, fails: 0 });
    const voiced = !!calls.ok && t - Date.parse(calls.ok) < 20 * 60000;
    const C = this.npcs.chars.s.noemie; const em = this.deps.feelings.state.emotions; const tired = this.physio.sleepiness(sc.start); const distracted = ['scroll', 'youtube'].includes(this.s.activity) ? 0.8 : em.anxiety * 0.4 + (this.phone.dead ? 0 : 0.1);
    const momentFor = (by: 'him' | 'her', at: string): Moment | undefined => [...L.moments].reverse().find((m) => m.kind === 'turn' && m.by === by && m.at === at);
    if (L.awaiting && t - Date.parse(L.awaiting.at) > 15 * 60000) { const m0 = momentFor(L.awaiting.by, L.awaiting.at); if (m0 && m0.response === null) { const ok0 = dice('late-answer:' + L.awaiting.at) < (L.awaiting.by === 'her' ? 0.72 + this.love.s.skill * 0.2 : 0.75); m0.response = ok0 ? 'toward' : 'away'; m0.delta = ok0 ? 0.01 : -0.004; p.trust = up(p.trust, m0.delta * 0.6); } L.awaiting = null; }
    if (!useModel || (!opt.bed && calls.at && t - Date.parse(calls.at) < 6 * 60000)) return voiced; if (calls.fails >= 6) { if (calls.at && t - Date.parse(calls.at) < 30 * 60000) return voiced; calls.fails = 0; } /* (after failures, a pause, then it tries again) */
    const w = this.weatherNow(); const st = this.s.special ? specialStepAt(this.s.special, sc.start) : null;
    const doing = st ? st.text : this.s.activity === 'hang_noemie' && this.s.withHer ? this.s.withHer + ' at ' + (this.s.place === 'home' ? 'his place' : 'her place') : this.s.activity === 'date' ? (this.commitments.s.items.filter((c) => c.id.startsWith('task:date-') && c.date === local(sc.start).date).slice(-1)[0]?.text || 'a date') : (activity(this.s.activity)?.doing || 'together');
    const setting = (opt.bed ? 'in bed together in his room, lights off, about to fall asleep; she\'s staying the night' : doing.replace(/^./, (c) => c.toLowerCase())) + '; ' + (place(this.s.place)?.name || this.s.place) + ', ' + clock(sc.start) + (w ? ', ' + Math.round(w.tempC) + '°C' + (w.code >= 71 && w.code <= 77 ? ', snowing' : w.code >= 51 && w.code <= 67 ? ', raining' : '') : '');
    /* what each of them could bring up: his own life (his record), hers (her own), and what they share (each from their own side) */
    const mems = this.deps.store.view(null).filter((m) => m.kind !== 'dream' && m.importance >= 0.4 && m.summary.length >= 25 && !/patrick|texted|^\w+day \d\d-\d\d/i.test(m.summary));
    const hisLife = mems.filter((m) => !(m.people || []).includes('noemie') && t - Date.parse(m.recordedAt || m.when.start) < 5 * 864e5).slice(-4).map((m) => m.summary.slice(0, 110));
    const hisPlans = this.commitments.open().filter((c) => c.date >= local(sc.start).date && !(c.to || '').includes('noemie')).slice(0, 2).map((c) => c.text);
    const ours = mems.filter((m) => (m.people || []).includes('noemie') && t - Date.parse(m.recordedAt || m.when.start) > 3 * 3600e3).slice(-3).map((m) => m.summary.slice(0, 110));
    const herOurs = C.memories.filter((m) => /Félix/.test(m.what) && t - Date.parse(m.at) > 3 * 3600e3).slice(-3).map((m) => m.what.replace(/^spent time with Félix: /, '').slice(0, 100));
    const facts = this.dateFacts(sc.start, opt.bed ? 'bed' : undefined); const model = this.deps.chat(); calls.at = sc.start.toISOString();
    /* (beta 33) something real to bring up, from each one's own life: the first speaker of this exchange may raise it (never twice in an evening) */
    const used = L.topics || (L.topics = []); const pickTopic = (xs: string[], k: string): string | null => { const fresh = xs.filter((x) => x && !used.includes(x)); if (!fresh.length) return null; const x = fresh[Math.floor(dice('topic:' + k + sc.key) * fresh.length)]; used.push(x); L.topics = used.slice(-40); return x; };
    const herTopics = [...(this.lives.s.lives.noemie?.goals || []).filter((g) => g.status === 'active').map((g) => g.text), ...C.memories.filter((m) => !/Félix/.test(m.what) && t - Date.parse(m.at) < 7 * 864e5).slice(-4).map((m) => m.what), ...herOurs.map((x) => 'a memory of you two: ' + x)];
    const hisTopics = [...hisLife, ...hisPlans, ...ours.map((x) => 'a memory of you two: ' + x)];
    const firstHer = L.awaiting ? L.awaiting.by === 'him' : (lines[lines.length - 1]?.by ?? 'him') === 'him'; const bringUp = !opt.bed && dice('bring:' + sc.key) < 0.7 ? (firstHer ? pickTopic(herTopics, 'her') : pickTopic(hisTopics, 'him')) : null;
    const push = (m: Moment): void => { L.moments = [...L.moments, m].slice(-80); lines.push({ at: m.at, by: m.by, does: m.text.replace(/^(Noémie|Félix) /, ''), ...(m.says ? { says: m.says } : {}) }); L.lines = lines.slice(-30); this.applyMoment(sc, ev, p, m); };
    const BED = ['soft words about tonight, what they loved about it', 'something true or sweet about each other, whispered', 'sleepy now: a last little laugh, a kiss', 'goodnight: « bonne nuit », eyes closing', 'almost asleep: a sleepy murmur, or nothing at all'];
    const bedStep = (k: number): string => opt.bed ? ' Where their talk in bed is now (line ' + (k + 1) + ' of ' + BED.length + '): ' + BED[Math.min(k, BED.length - 1)] + '.' : ''; /* (beta 35: winding down to sleep) */
    /* (beta 32) a conversation: up to four lines back and forth, each answering the last */
    let any = false;
    for (let step = 0; step < (opt.bed ? 5 : 4); step++) {
      const at = new Date(t + (opt.bed ? 60000 : 0) + step * (opt.bed ? 50000 : 35000)).toISOString(); const mk = (by: 'him' | 'her', does: string, says: string | undefined, delta: number): Moment => ({ at, by, kind: 'turn', text: (by === 'her' ? (/^No[ée]mie\b/.test(does) ? '' : 'Noémie ') : (/^F[ée]lix\b/.test(does) ? '' : 'Félix ')) + does, ...(says ? { says } : {}), response: null, delta });
      const herNext = L.awaiting ? L.awaiting.by === 'him' : (lines[lines.length - 1]?.by ?? 'him') === 'him';
      if (herNext) {
        const his = L.awaiting && L.awaiting.by === 'him' ? { at: L.awaiting.at, by: 'him' as const, does: L.awaiting.does, says: L.awaiting.says } : null;
        const run = (sig?: AbortSignal): ReturnType<typeof herTurn> => herTurn(model, { s: C, stage: p.stage, setting, lines, his, ours: herOurs, facts: facts + bedStep(step), bringUp: step === 0 ? bringUp : null, signal: sig });
        const r = (this.deps.turns ? await this.deps.turns.asWorld(model, run, this.yieldSignal) : await run(this.yieldSignal)) || { reaction: null, move: null, refused: ['skipped (someone needed the model)'] };
        const said = r.reaction || r.move; if (!said) { calls.fails++; log('life: Noémie\'s turn refused: ' + r.refused.join('; ').slice(0, 160)); break; }
        if (r.reaction && his) { const m0 = momentFor('him', his.at); const dl = r.reaction.warmth === 'toward' ? 0.02 : r.reaction.warmth === 'neutral' ? 0.004 : -0.004; if (m0) { m0.response = r.reaction.warmth === 'away' ? 'away' : 'toward'; m0.delta = dl; p.trust = up(p.trust, dl * 0.6); p.sat.his = up(p.sat.his, dl); } if (r.reaction.warmth === 'toward') this.npcs.chars.event('noemie', sc.start, 'a warm moment with Félix: ' + (r.reaction.says || r.reaction.does).slice(0, 80), { closeness: 0.012, trust: 0.01, valence: 0.6 }); }
        const m = mk('her', said.does, said.says, r.reaction?.warmth === 'toward' ? 0.01 : 0); if (r.move && (r.move.kind === 'deep' || r.move.kind === 'story')) this.love.s.depth = round(clamp(this.love.s.depth + 0.015 * (1 - this.love.s.depth))); if (r.move?.kind === 'affection' || /\b(hand|main|shoulder|épaule|hug|câlin|kiss|bec|embrass)/i.test(said.does)) this.love.s.affection = round(clamp(this.love.s.affection + 0.03)); push(m); L.awaiting = { by: 'her', at, does: said.does, ...(said.says ? { says: said.says } : {}) };
      } else {
        const her = L.awaiting && L.awaiting.by === 'her' ? { at: L.awaiting.at, by: 'her' as const, does: L.awaiting.does, says: L.awaiting.says } : null;
        const pToward = clamp(0.72 + this.love.s.skill * 0.25 - distracted * 0.35 - tired * 0.15); const present: 'toward' | 'away' | 'against' | null = her ? (dice('present:' + her.at) < pToward ? 'toward' : dice('present2:' + her.at) < 0.04 + em.irritation * 0.5 ? 'against' : 'away') : null;
        const r = await hisTurn(model, { feels: salient(this.deps.feelings.state, 4).map((x) => x.e).join(', ') || 'calm', nerves: em.anxiety, skill: this.love.s.skill, stage: p.stage, setting, lines, her, present, life: hisLife, plans: hisPlans, ours, facts: facts + bedStep(step), bringUp: step === 0 ? bringUp : null, signal: this.yieldSignal });
        const said = r.response || r.move; if (!said) { calls.fails++; log('life: Félix\'s turn refused: ' + r.refused.join('; ').slice(0, 160)); break; }
        if (her && present) { const m0 = momentFor('her', her.at); const dl = present === 'toward' ? 0.02 : present === 'away' ? -0.006 : -0.02; this.love.s.bids[present]++; if (m0) { m0.response = present; m0.delta = dl; p.trust = up(p.trust, dl * 0.6); p.sat.theirs = up(p.sat.theirs, dl * (present === 'away' ? 1.6 : 1)); } if (present === 'toward') this.npcs.chars.event('noemie', sc.start, 'Félix really listened: ' + (her.says || her.does).slice(0, 80), { closeness: 0.01, trust: 0.012, valence: 0.5 }); }
        const m = mk('him', said.does, said.says, present === 'toward' ? 0.01 : 0); if (r.move && (r.move.kind === 'deep' || r.move.kind === 'story')) this.love.s.depth = round(clamp(this.love.s.depth + 0.015 * (1 - this.love.s.depth))); if (r.move?.kind === 'affection' || /\b(hand|main|shoulder|épaule|hug|câlin|kiss|bec|embrass)/i.test(said.does)) this.love.s.affection = round(clamp(this.love.s.affection + 0.03)); push(m); L.awaiting = { by: 'him', at, does: said.does, ...(said.says ? { says: said.says } : {}) };
      }
      calls.fails = 0; calls.ok = sc.start.toISOString(); any = true;
    }
    return any || voiced;
  }
  /** (beta 30) when they've parted: the evening as he'll remember it (its best moment and its end: the peak-end rule,
   *  Kahneman et al. 1993; Fredrickson & Kahneman 1993), and her text once she's home (the World Persona's words) */
  private async dateClose(sc: Scene, useModel: boolean, ev: (k: string, t: string, d?: Record<string, unknown>) => number): Promise<void> {
    const L = this.love.s; if (!L.run || this.onDate(sc.start) || this.peopleHere(sc.start).includes(L.run.with)) return;
    const run = L.run; L.run = null; L.awaiting = null; const p = this.romance.partner(); if (!p || p.id !== run.with) return;
    const ms = L.moments.filter((m) => m.at >= run.from && ['turn', 'bid', 'affection', 'depth', 'gift', 'news'].includes(m.kind)); if (ms.length < 2) return;
    const peak = [...ms].sort((a, b) => (b.delta + (b.says ? 0.005 : 0)) - (a.delta + (a.says ? 0.005 : 0)))[0]; const end = ms[ms.length - 1]; const quality = clamp(0.55 + ms.reduce((a, m) => a + m.delta, 0) * 2.5);
    const say = (m: Moment): string => m.text.replace(/^./, (c) => c.toLowerCase()) + (m.says ? ' (« ' + m.says + ' »)' : '');
    this.remember(sc.start, 'life-event', 'The evening with ' + p.name + ': the best part, ' + say(peak) + (end !== peak ? '; at the end, ' + say(end) : ''), [p.id], 0.55 + quality * 0.25, { affection: 0.08, happiness: quality > 0.6 ? 0.08 : 0 }, ['romance', 'peak-end']);
    ev('romance', 'What stays from the evening: ' + say(peak), { peakEnd: true, quality: round(quality) });
    { const counted = !!p.lastDate && Date.parse(p.lastDate) >= Date.parse(run.from); const hrs = (sc.start.getTime() - Date.parse(run.from)) / 3600e3; if (!counted && hrs >= 1) { p.dates++; p.lastDate = sc.start.toISOString(); if (quality > 0.6) p.good++; } if (this.s.bedTalk && Date.parse(this.s.bedTalk.at) >= Date.parse(run.from)) p.good++; } /* (beta 36: every evening together is a date; a night together, one to remember) */
    if (quality > 0.5) { this.npcs.chars.event('noemie', sc.start, 'a good evening with Félix: ' + peak.text.slice(0, 80), { closeness: 0.03 * quality, trust: 0.03 * quality, valence: 0.7 }); p.trust = up(p.trust, 0.03 * quality); p.sat.his = up(p.sat.his, 0.03 * quality); p.sat.theirs = up(p.sat.theirs, 0.03 * quality); } /* (beta 31: a good evening leaves them closer and trusting each other more) */
    const id = 'npc:after:' + sc.start.getTime().toString(36); const at2 = new Date(sc.start.getTime() + (20 + Math.round(dice(id) * 25)) * 60000);
    let words: string | null = null; if (useModel) { const model = this.deps.chat(); const r0 = (sig?: AbortSignal): Promise<string | null> => herAfter(model, { s: this.npcs.chars.s.noemie, best: peak.text, quality, signal: sig }); words = (this.deps.turns ? await this.deps.turns.asWorld(model, r0, this.yieldSignal) : await r0(this.yieldSignal)) || null; }
    this.npcs.s.inbox.push({ id, from: 'noemie', deliverAt: at2.toISOString(), text: words ? 'Noémie: "' + words + '"' : 'Noémie texted that she got home', textFr: words ? 'Noémie : « ' + words + ' »' : 'Noémie a texté qu\'elle était rendue chez elle', valence: quality > 0.6 ? 0.6 : 0.3, worded: true } as never); if (words) this.npcs.line('noemie', 'them', words, at2);
  }
  private loveMoments(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number, voiced = false): void {
    const p = this.romance.partner(); if (!p) return; const em = this.deps.feelings.state.emotions; const isChar = (CHARACTER_IDS as string[]).includes(p.id);
    const goals = isChar ? (this.lives.s.lives[p.id as CharacterId]?.goals || []) : []; const news = goals.find((g) => g.status === 'done' && g.last && (Date.parse(local(sc.start).date) - Date.parse(g.last)) / 864e5 <= 3);
    const ms = this.love.together({ voiced, at: sc.start.toISOString(), name: p.name, key: sc.key, distracted: ['scroll', 'youtube'].includes(this.s.activity) ? 0.8 : em.anxiety * 0.4 + (this.phone.dead ? 0 : 0.1), tired: this.physio.sleepiness(sc.start), irritated: em.irritation, trust: p.trust, herWarmth: isChar ? (CHARACTERS.find((c) => c.id === p.id)?.personality.warmth ?? 0.6) : 0.6, stage: p.stage, herNews: news ? 'that ' + news.text + ' is done' : null, outside: this.s.place === 'park' || this.s.place === 'beach', setting: this.settingNow(sc.start) });
    for (const m of ms) this.applyMoment(sc, ev, p, m);
  }
  /** (beta 22) a special plan: the thought (as his own), his ask, her yes, then the steps at their times. Returns a summary when a step decides this scene */
  private specialScene(sc: Scene, ev: (k: string, t: string, d?: Record<string, unknown>) => number): string | null {
    const sp = this.s.special; if (!sp) return null; const t = sc.start.getTime(); const once = (k: string): boolean => { if (sp.done.includes(k)) return false; sp.done.push(k); return true; };
    const nm = sp.with === 'noemie' ? 'Noémie' : sp.with;
    if (t >= Date.parse(sp.thought.at) && !this.physio.s.asleep && once('thought')) { this.mind.think('special:' + sp.id, sp.thought.short, sp.thought.shortFr, 0.85, sc.start); this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'thought', place: this.s.place, activity: this.s.activity, text: sp.thought.text, data: { own: true } }); this.db.provenanceStep(sp.id, 'thought entered his mind (as his own)', sc.start.toISOString(), {}); }
    if (t >= Date.parse(sp.ask.at) && once('ask')) { const ob = this.npcs.s.outbox || (this.npcs.s.outbox = []); ob.push({ id: 'out:' + t.toString(36) + sp.with + 's', to: sp.with as NpcId, at: sc.start.toISOString(), text: null, why: sp.ask.why } as unknown as (typeof ob)[number]); this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'social', place: this.s.place, activity: this.s.activity, text: 'Asked ' + nm + ' if she wanted to spend the evening together after class, and stay over', data: { special: sp.id } }); this.db.provenanceStep(sp.id, 'he asked (forced: he goes through with it)', sc.start.toISOString(), {}); }
    if (t >= Date.parse(sp.answer.at) && once('answer')) { this.npcs.line(sp.with as NpcId, 'them', sp.answer.textFr, sc.start); this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'social', place: this.s.place, activity: this.s.activity, text: nm + ' answered: "' + sp.answer.textFr + '"', data: { special: sp.id } }); this.npcs.chars.event(sp.with as CharacterId, sc.start, 'said yes to spending the evening with Félix and staying over', { closeness: 0.03, valence: 0.6, ref: 'special:' + sp.id }); this.deps.feelings.save(impulse(this.deps.feelings.state, { happiness: 0.2, excitement: 0.2, affection: 0.12 }, { why: nm + ' said yes', now: sc.start })); this.db.provenanceStep(sp.id, 'she said yes (forced)', sc.start.toISOString(), {}); this.mind.s.wm = this.mind.s.wm.filter((w) => w.key !== 'special:' + sp.id); /* (asked and answered: no longer something to wonder about) */ }
    const st = specialStepAt(sp, sc.start); if (!st) { if (t >= Date.parse(sp.guest.to) && once('end')) { this.remember(sc.start, 'life-event', sp.memory, [sp.with], 0.85, { happiness: 0.2, affection: 0.2 }, ['romance', 'special']); this.db.provenanceStep(sp.id, 'done', sc.start.toISOString(), {}); } return null; }
    const key = 'step:' + st.from; const a = activity(st.activity);
    if (once(key) && a) { this.s.place = st.place; this.startDeed(sc, a, 'with ' + nm, false); this.s.activity = st.activity; this.s.since = sc.start.toISOString(); this.s.until = st.to; this.s.expectedEnd = st.to; this.s.travelUntil = null;
      this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'activity', place: st.place, activity: st.activity, text: st.text, data: { with: [sp.with], special: sp.id } }); this.npcs.chars.together(sp.with as CharacterId, sc.start, st.text);
      if (this.s.needs.hunger < 0.35 && !['eat_out', 'breakfast'].includes(st.activity) && once('snack:' + st.from)) { this.s.needs.hunger = round(clamp(this.s.needs.hunger + 0.3)); this.db.event({ at: sc.start.toISOString(), scene: sc.key, kind: 'activity', place: st.place, activity: st.activity, text: 'Grabbed a hot chocolate and a croissant with ' + nm + ' on the way (he was starving)', data: { with: [sp.with], special: sp.id } }); } /* (beta 23) */
      if (st.feel) this.deps.feelings.save(impulse(this.deps.feelings.state, st.feel, { why: st.text.toLowerCase(), now: sc.start })); this.remember(sc.start, 'daily', st.text, [sp.with], 0.6, st.feel || { happiness: 0.1 }, ['romance', 'special']);
      if (st.activity === 'park_walk' && this.romance.partner() && !sp.done.includes('dated')) { sp.done.push('dated'); this.love.practised(this.romance.dated(sp.with, sc.start, { mood: 0.85, anxiety: 0.05, sleepiness: 0.2, theirMood: 0.85, key: 'special:' + sp.id })); } }
    return 'with ' + nm + ': ' + st.text;
  }
  /** (beta 21) his health, once a day: yesterday's meals out, workouts and drinks add up; a walk-in checkup now and then */
  private healthDay(sc: Scene, date: string, ev: (k: string, t: string, d?: Record<string, unknown>) => number): void {
    const acts = this.db.events(new Date(sc.start.getTime() - 864e5).toISOString(), sc.start.toISOString(), 3000).filter((e) => e.kind === 'activity').map((e) => e.activity || '');
    const mealsOut = acts.filter((a) => ['eat_out', 'poutine', 'late_shawarma', 'pho', 'lunch_break'].includes(a)).length + (this.courseMode ? (this.moved() ? 0.6 : 0.3) : 0); const workouts = acts.filter((a) => ['workout', 'futsal', 'climbing'].includes(a)).length + (this.courseMode ? this.skills.level('fitness') * 0.4 : 0);
    this.health.day(date, { mealsOut, workouts, drinks: this.allo.s.drinks || 0, moved: this.moved(), age: ageOn(date) });
    const sl = this.physio.s.nights.slice(-7); const c = this.health.checkup(date, { fitness: this.skills.level('fitness'), sleepH: sl.length ? sl.reduce((a, n) => a + n.hours, 0) / sl.length : null, smokes: false });
    if (c) { const text = 'A checkup at the walk-in clinic: ' + c.notes.join('; '); ev('health', text, {}); this.remember(sc.start, 'daily', text, [], 0.45, c.goal ? { motivation: 0.04, guilt: 0.02 } : { relief: 0.03 }, ['health']); if (c.goal) { const G = this.mat.s.lifeGoals || (this.mat.s.lifeGoals = []); if (!G.some((g) => g.id === 'health:' + c.goal)) G.push({ id: 'health:' + c.goal, text: c.goal, since: date, why: 'the doctor said so at his checkup' }); } }
  }
  /** (beta 21) the story of who he is, from his record */
  storyNow(date: string, roles?: { homeName: string; workName: string; loveName: string }): import('./identity-story.ts').StoryShot {
    const open = this.periods.s.periods.filter((p) => !p.to); const r = roles || { homeName: open.find((p) => p.kind === 'home')?.name || 'living at home', workName: open.find((p) => p.kind === 'work')?.name || 'at Dawson', loveName: open.find((p) => p.kind === 'love')?.name || 'single' };
    const cs = this.career.s; const agencyEvents = (cs.graduated ? 1 : 0) + (cs.job ? 1 : 0) + (this.moved() ? 1 : 0) + (cs.job && cs.job.reviewed ? 1 : 0) + (cs.job && cs.job.course === null ? 1 : 0) + this.portfolio.s.items.length;
    const closeFriends = (['jay', 'amira', 'noemie'] as CharacterId[]).filter((id) => this.npcs.chars.s[id].closeness > 0.75).length + this.colleagues.s.people.filter((p) => p.stage === 'friend' || p.stage === 'close').length + Object.values(this.pop.s.rel).filter((x) => x.stage === 'friend').length;
    return this.story.compose({ age: ageOn(date), date, periods: this.periods.s.periods, roles: { home: r.homeName, work: r.workName, love: r.loveName }, values: (this.mat.s.values || {}) as unknown as Record<string, number>, traitsMoved: this.mat.change(), agencyEvents, closeFriends, partner: !!this.romance.partner(), goals: (this.mat.s.lifeGoals || []).map((g) => g.text) });
  }
  /** (beta 18, §56) what matters in his life right now, weighted by importance, not by what's on his mind this minute:
   *  stakes (finals, the internship search, money tight), people (where things stand with Noémie, a fight at home, Biscuit
   *  sick), what's coming up this week, and something big that just happened. Importance = stakes × closeness in time; what
   *  people share in conversation is mostly what's personally significant to them (Rimé 2009 on the social sharing of
   *  emotion: most emotional experiences are shared, within days). From his record only */
  matters(now: Date, lang: 'en' | 'fr' = 'en'): Array<{ text: string; weight: number }> {
    const out: Array<{ text: string; weight: number }> = []; const L = local(now); const md = L.date.slice(5); const days = (iso: string): number => (Date.parse(iso + 'T12:00:00Z') - now.getTime()) / 864e5;
    if (md >= '11-25' && md <= '12-20') { const d0 = days(L.date.slice(0, 4) + '-12-08'); out.push({ text: d0 > 0 ? 'finals start in ' + Math.ceil(d0) + ' days (databases scares you)' : 'you\'re in the middle of finals', weight: 0.8 }); }
    if (this.career.needsInternship(L.date) && L.date >= '2026-11-15') out.push({ text: 'you still don\'t have your internship for January' + (this.career.s.apps.length ? ' (' + this.career.s.apps.filter((a) => a.status === 'applied' || a.status === 'interview').length + ' applications out)' : ''), weight: 0.7 });
    if (this.s.money < 80) out.push({ text: 'money is tight ($' + Math.round(this.s.money) + ' left)', weight: 0.55 });
    { const p = this.romance.partner(); if (p) out.push({ text: p.stage === 'dating' ? 'you and ' + p.name + ' are seeing each other (not official yet)' + (p.conflict ? '; things are a bit off since ' + p.conflict.cause : '') : 'you and ' + p.name + ' are ' + p.stage + (p.conflict ? '; things are a bit off since ' + p.conflict.cause : ''), weight: p.conflict ? 0.75 : 0.6 }); }
    { const f = this.family.s.fights.filter((x) => !x.repaired).slice(-1)[0]; if (f) out.push({ text: 'still not made up with ' + f.who + ' after the fight about ' + f.about, weight: 0.65 }); }
    if (this.biscuit.alive() && (this.biscuit.s.condition || this.biscuit.s.health < 0.5)) out.push({ text: 'Biscuit isn\'t doing great' + (this.biscuit.s.condition ? ' (' + this.biscuit.s.condition.what + ')' : ''), weight: 0.6 });
    for (const c of this.commitments.open().filter((x) => days(x.date) >= 0 && days(x.date) <= 5 && (x.kind === 'obligation' || (x.to || '').startsWith('person:'))).slice(0, 2)) out.push({ text: 'coming up: ' + c.text + ' (' + (days(c.date) < 1 ? 'today' : days(c.date) < 2 ? 'tomorrow' : 'in ' + Math.round(days(c.date)) + ' days') + ')', weight: 0.4 + Math.max(0, 0.2 - days(c.date) * 0.04) });
    for (const e of this.db.events(new Date(now.getTime() - 3 * 864e5).toISOString(), now.toISOString(), 3000).filter((x) => x.kind === 'life' || (x.kind === 'work' && /offer|hired|accepted/i.test(x.text)) || (x.kind === 'romance')).slice(-2)) out.push({ text: 'recently: ' + e.text.slice(0, 120), weight: 0.65 });
    for (const g of (this.mat.s.lifeGoals || []).slice(-2)) out.push({ text: 'a goal of yours now: ' + g.text, weight: 0.45 });
    void lang; return out.sort((a, b) => b.weight - a.weight).slice(0, 4);
  }
  /** (beta 18) the life-course mode: a whole day at the level of his slow life (work and pay, his commitments kept or not
   *  by how reliable he is, the daily hooks: money, career, romance, family, growing up, the others' lives), without the
   *  minute-by-minute scenes. Years in minutes, for the multi-year check; approximations disclosed in docs/FELIX-LONGRUN.md */
  courseMode = false;
  courseDay(date: string): void {
    this.courseMode = true; const at = new Date(Date.parse(date + 'T17:00:00Z')); const sc = { key: date + ' 12:00', start: at, night: false } as unknown as Scene;
    const ev = (k: string, t: string, d?: Record<string, unknown>): number => this.db.event({ at: at.toISOString(), scene: sc.key, kind: k, place: this.s.place, activity: this.s.activity, text: t, data: d });
    const wd = new Date(date + 'T12:00:00Z').getUTCDay(); const job = this.career.working(date, wd); const shop = !job && (wd === 3 ? 4 : wd === 6 ? 7.5 : 0);
    if (job) this.fin.earn(job.wage * 7.5, date); else if (shop) this.fin.earn(this.world.activityPrice('shift', 16.1) * shop, date);
    { const net = job ? job.wage * 1950 * 0.75 : 0; const creep = 1 + Math.max(0, net - 20000) / 25000; /* (spending rises with income: going out, tech, trips, dates) */ this.s.money = round(Math.max(0, this.s.money - (this.moved() ? 30 : 18) * creep * (0.8 + dice('course-spend:' + date) * 0.4))); } /* (groceries or food out, transit, clothes, going out: about $850 a month on his own beyond rent and bills, less at his parents') */
    const rel = Math.min(0.97, 0.62 + this.mat.s.felix.conscientiousness * 0.5);
    const em = this.deps.feelings.state.emotions; const sk = this.skills.level('programming');
    /* what the scenes would have done, approximated: applying when he's looking, interviews, dates, time with friends */
    if (this.career.searching(date) && this.career.canApply(at) && (!this.s.lived['apps-sent'] || at.getTime() - Date.parse(this.s.lived['apps-sent']) > 6 * 864e5) && dice('course-apps:' + date) < 0.4) { this.s.lived['apps-sent'] = at.toISOString(); this.career.apply(at, 2 + Math.floor(dice('course-n:' + date) * 3), sk); }
    for (const app of this.career.s.apps.filter((x) => x.status === 'interview' && this.commitments.get('task:interview-' + x.id)?.date === date)) this.career.interviewed(app.id, at, { skill: sk, confidence: em.confidence, anxiety: em.anxiety, sleepiness: 0.3 });
    for (const c of this.commitments.open().filter((x) => x.date === date)) {
      const keep = c.kind === 'obligation' || dice('course:' + c.id) < rel; const p = this.romance.partner();
      if (keep && c.id.startsWith('task:date-') && p) { const isChar = (CHARACTER_IDS as string[]).includes(p.id); this.romance.dated(p.id, at, { mood: 0.6, anxiety: em.anxiety, sleepiness: 0.3, theirMood: isChar ? this.npcs.chars.s[p.id as CharacterId].mood : 0.6, key: 'course:' + date }); if (isChar) this.npcs.chars.together(p.id as CharacterId, at, 'a date'); }
      this.settle(c.id, keep ? 'kept' : 'broken', new Date(at.getTime() + 3 * 3600e3), 'life-course day'); }
    if (!this.moved()) for (const id of ['mom', 'dad', 'chloe'] as CharacterId[]) this.npcs.chars.s[id].lastWithFelix = at.toISOString(); else if (wd === 0 && dice('course-sunday:' + date) < 0.6) for (const id of ['mom', 'dad'] as CharacterId[]) this.npcs.chars.together(id, at, 'Sunday supper'); /* (living with them is contact; moved out: Sunday suppers) */
    for (const [id, p0] of [['jay', wd === 5 || wd === 6 ? 0.35 : 0.08], ['amira', 0.1], ['noemie', 0.05]] as Array<[CharacterId, number]>) if (dice('course-with:' + id + date) < p0) this.npcs.chars.together(id, at, id === 'jay' ? 'Rocket League' : 'hanging out');
    this.s.lastSceneAt = at.toISOString(); this.s.updatedAt = at.toISOString();
    try { this.bodyDay(sc, ev); } catch (e) { log('course body: ' + (e as Error).message); }
    try { this.mindsDay(sc, ev); } catch (e) { log('course day: ' + (e as Error).message); }
    this.mind.s.lastDay = date; this.save(); this.courseMode = false;
  }
  /** (beta 17, audit) what a given day holds for him, from his real life (classes, shifts, his internship or job, what he
   *  committed to, what he's only considering), instead of a written weekly script. Null when his life doesn't run. */
  dayPlan(date: string, lang: 'en' | 'fr' = 'en'): string | null {
    if (!this.s.lastSceneAt) return null; const fr = lang === 'fr'; const wd = new Date(date + 'T12:00:00Z').getUTCDay(); const out: string[] = [];
    const hm = (m: number): string => Math.floor(m / 60) + (fr ? ' h ' : ':') + String(m % 60).padStart(2, '0');
    const md = date.slice(5);
    if (wd >= 1 && wd <= 5 && !offSchool(date)) out.push(fr ? 'tes cours à Dawson (' + hm(PERIODS[0][0]) + ' à ' + hm(PERIODS[PERIODS.length - 1][1]) + ')' : 'classes at Dawson (' + hm(PERIODS[0][0]) + ' to ' + hm(PERIODS[PERIODS.length - 1][1]) + ')');
    else if (md >= '12-08' && md <= '12-20') out.push(fr ? 'la période d\'examens (tes finaux)' : 'exam period (your finals)');
    const job = this.career.working(date, wd); if (job) out.push((fr ? 'ton ' : 'your ') + (this.career.s.internship && job.employer === this.career.s.internship.employer ? (fr ? 'stage chez ' : 'internship at ') : (fr ? 'travail chez ' : 'job at ')) + job.employer);
    if (wd === 3 && !job) out.push(fr ? 'ton shift à la shop (17 h à 21 h)' : 'your shift at the shop (5 to 9 pm)'); if (wd === 6) out.push(fr ? 'ton shift à la shop (9 h 30 à 17 h)' : 'your shift at the shop (9:30 to 5)');
    for (const c of this.commitments.open().filter((x) => x.date === date).sort((x, y) => (x.minute ?? 9999) - (y.minute ?? 9999))) out.push(c.text.replace(/^task:/, '') + (c.minute != null ? ' (' + hm(c.minute) + ')' : ''));
    for (const c of this.planner.s.considering.filter((x) => x.date === date && !x.became)) out.push((fr ? 'peut-être : ' : 'maybe: ') + c.what);
    if (!out.length) return fr ? 'rien de prévu, une journée libre' : 'nothing planned, a free day';
    return out.join('; ');
  }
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
      world: { place: (place(this.s.place) || { name: this.s.place }).name, doing: a ? a.doing : this.s.activity, needs: this.s.needs, sleepAvg: this.s.sleepAvg ?? null, people: Object.fromEntries(CHARACTER_IDS.map((id) => [id, { ...this.npcs.chars.s[id], knows: Object.keys(this.npcs.chars.s[id].knows).length, now: this.npcs.chars.where(id, now).doing }])), inbox: this.npcs.s.inbox.length, inferences: this.npcs.s.inferences.slice(-10), social: this.db.recentEvents(80).filter((e) => e.kind === 'social').slice(0, 12) },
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
      scene: this.clockMode() === 'events' ? { live: false, current: null, last: this.s.lastScene, next: this.s.next ? sceneAt(new Date(this.s.next.at)).key : null, nextAt: this.s.next ? this.s.next.at : null, night: false, why: this.s.next ? this.s.next.cause : null, clock: 'events' } : { live: !!sn, current: sn ? sn.key : null, last: ls.key, next: nx.key, nextAt: nx.start.toISOString(), night: !!sn && sn.night },
      stream: this.db.events(new Date(now.getTime() - 40 * 60000).toISOString(), now.toISOString(), 120).filter((e) => e.kind === 'stream' && !!e.data && (e.data.worded !== false || !!e.data.caught)) /* (beta 29: only what his model put into words: a raw note ("Noémie") is never shown as a thought; it's worded late, then appears) */.map((e) => ({ at: e.at, text: e.text, onTask: !!(e.data && e.data.onTask), caught: !!(e.data && e.data.caught), source: e.data && e.data.source })),
      state: { place: this.s.place, placeName: (place(this.s.place) || { name: this.s.place }).name, activity: this.s.activity, doing: a ? a.doing : this.s.activity, since: this.s.since, until: this.s.until, needs: this.s.needs, money: this.s.money, laptop: this.laptopAt() },
      emotions: Object.fromEntries(Object.entries(named).map(([k, v]) => [k, round(v)])),
      allEmotions: Object.fromEntries(Object.entries(e).map(([k, v]) => [k, round(v as number)])) as Record<Emotion, number>,
      parts: { health: !!(this as unknown as { body?: unknown }).body, computer: !!(this as unknown as { computer?: unknown }).computer }, // (7.3: the app shows only what exists)
      goals: this.s.goals, objects: this.db.objects(), plans: this.plans(now, false),
      mind: { control: this.mind.s.control, motivation: this.mind.s.motivation, onMind: this.mind.s.wm.map((t) => t.text), worries: this.mind.s.worries.map((w) => ({ text: w.text, intensity: w.intensity })), tasks: this.mind.pending(now).map((t) => ({ text: t.text, due: t.due, progress: t.progress, remembered: t.remembered })), training: this.mind.s.training }
    };
    if (view === 'timeline') {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day! : L.date;
      const start = new Date(Date.parse(d + 'T00:00:00Z') - 2 * 3600e3).toISOString(), end = new Date(Date.parse(d + 'T00:00:00Z') + 30 * 3600e3).toISOString();
      const evs = this.db.events(start, end, 2000).filter((x) => x.scene.slice(0, 10) === d && (x.kind !== 'stream' || (!!x.data && (x.data.worded !== false || !!x.data.caught)))); /* (beta 31: only thoughts in his own words) */
      const slim = evs.slice(-1500).map((x) => ({ at: x.at, scene: x.scene, kind: x.kind, text: String(x.text || '').slice(0, 400), ...(x.data && (x.data as Record<string, unknown>).thought ? { data: { thought: String((x.data as Record<string, unknown>).thought).slice(0, 240) } } : {}) })); /* (beta 34: only what the timeline shows; a full day with a date went past what the relay carries, and the app timed out) */
      return { ...base, day: d, events: slim, actions: this.db.actions(40).filter((x) => x.scene.slice(0, 10) === d) };
    }
    if (view === 'memories') {
      const mems = this.deps.store.view(null).filter((m) => m.scope === 'self').slice(-60).reverse().map((m) => ({ id: m.id, kind: m.kind, summary: m.summary, when: m.when.start, source: m.source, importance: m.importance, chat: !!(m as { conversation?: unknown }).conversation })); /* (5.0.3: chat = it came from someone's conversation with him; only the PatOS account sees those, pat-relay.js forGuests) */
      return { ...base, memories: mems };
    }
    if (['map', 'world', 'people', 'timelines', 'mind', 'health', 'computer', 'creator', 'adult', 'others', 'plans', 'cognition'].includes(view)) return { ...base, ...lifeView(this, view, day) }; // (Félix plan 7: read-only views of the world and of him)
    return { ...base, recent: (this.db.recentEvents(60) as LifeEvent[]).filter((e) => e.kind !== 'stream' || (!!e.data && (e.data.worded !== false || !!e.data.caught))).slice(0, 12), /* (beta 31: a raw note is never shown as a thought, here either) */ decisions: this.db.actions(6), tonight: ((): { with: string; lines: Array<{ at: string; by: string; does: string; says?: string }> } | null => { const ls = (this.love.s.lines || []).filter((l) => now.getTime() - Date.parse(l.at) < 14 * 3600e3 && Date.parse(l.at) <= now.getTime()); return ls.length ? { with: 'Noémie', lines: ls.slice(-30) } : null; })() }; /* (beta 32: their conversation, as it happened) */
  }
  close(): void { this.db.close(); this.world.close(); this.computer.close(); }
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

/** (roadmap §58) what's wrong with a text he's about to send from his life: words that exist nowhere, AI-style lines, and,
 *  for asking someone out or making plans, no actual ask in it */
export function textProblems(t: string, kind: string, name: string): string[] {
  const out: string[] = []; if (!t.trim()) return ['it came out empty'];
  const bad = unknownWords(t, name); if (bad.length) out.push('a word that doesn\'t exist: "' + bad.slice(0, 3).join('", "') + '"');
  const tl = tellsOf(t, {}); if (tl.serious) out.push(...tl.tells.slice(0, 2));
  // (an invitation names something to do together, or meeting up; a bare "what's up?" isn't one)
  const invites = /\b(hang ?out|go out|date|coffee|caf[ée]|movie|film|dinner|supper|souper|lunch|dîner|diner|drink|verre|walk|marche|show|game|jouer|play|sortir|aller|voir|on se voit|se voir|meet|rejoindre|chill|come over|viens|venir|samedi|dimanche|vendredi|weekend|fin de semaine|tonight|ce soir|demain|tomorrow)\b/i;
  if ((kind === 'ask_out' || kind === 'plan') && !(/\?|\b(wanna|want to|down to|would you|you free|t'es libre|tu veux|ça te dirait|ca te dirait|on pourrait|let'?s|veux-tu|tu serais)\b/i.test(t) && invites.test(t))) out.push('it doesn\'t actually invite them to anything (say what, and when if you can)');
  if (t.split(/\s+/).length > 60) out.push('too long for a text');
  return out;
}
