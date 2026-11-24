/* Félix's ego and self-concept (FELIX-EMBODIMENT-RESEARCH.md §4.7, track G; docs/FELIX-EGO.md).

   Not one number: layers that move at different speeds, so he can fluctuate without his identity changing arbitrarily.
     identity core   his values and roles (identity/profile.ts). Never rewritten. Only weeks of contradiction lower an
                     aspect's certainty and raise a question in his workspace
     trait           global self-esteem, slow: a small step a day toward the average of the state (rank-order stable,
                     not immutable: Trzesniewski et al. 2003; Orth & Robins 2014)
     domains         10 self-views (programming, school, work, gaming, fitness, romance, friendship, family, integrity,
                     knowledge), each with a level (how good / worthy he thinks he is there), a certainty (clarity:
                     Campbell et al. 1996), an importance (contingency of self-worth: Crocker & Wolfe 2001) and the
                     evidence of what actually happened. Domain self-views drive domain behaviour; global self-esteem
                     doesn't (Marsh & Craven 2006)
     sociometer      how valued he feels by the people around him (Leary & Baumeister 2000)
     state           global self-esteem now: trait + importance-weighted domains + sociometer + recent episodes
     threat          an active ego threat (defended criticism), with a reconsideration queued for later

   One self-relevant event (an outcome, feedback, a comparison) goes through: relevance (importance) → attribution
   (internal/external, stable/unstable, global/specific; biased toward himself, less so in a low mood: Mezulis et al.
   2004) → a self-conscious emotion (pride, guilt, shame, embarrassment: Tracy & Robins 2004; Tangney et al. 2007) → a
   threat check (fragility × discrepancy × importance, lowered by affirmation elsewhere: Sherman & Cohen 2006): above his
   humility-dependent threshold he defends (blames outside, barely updates, encodes it shallowly: mnemic neglect,
   Sedikides & Green 2009) and reconsiders hours later ("admits it a bit later"), below it he accepts → a
   precision-weighted update of the self-view (discounted when far from a firm self-view: self-verification, Kwang &
   Swann 2010), capped per day by certainty.

   Deterministic, no model, no dice: the same history always gives the same self. Its negative feelings go through the
   welfare policy (welfare.ts) at the caller. A model of self-evaluation, not a claim about a felt self (E0.4). */
import type { EmotionDelta } from '../types.ts';
import type { Topic } from './core/types.ts';
import { local } from '../memory/chronology.ts';
import { transition } from '../storage/transitions.ts';

export type SelfDomain = 'programming' | 'school' | 'work' | 'gaming' | 'fitness' | 'romance' | 'friendship' | 'family' | 'integrity' | 'knowledge';
export const DOMAINS: SelfDomain[] = ['programming', 'school', 'work', 'gaming', 'fitness', 'romance', 'friendship', 'family', 'integrity', 'knowledge'];

/** each domain: its words, where it lives in his workspace, what practising it is, and where he starts (identity/profile.ts:
 *  programming is the future he chose and his fear is "not being good enough at what he chose"; PC repair is his thing;
 *  he compares himself to Kevin at school; he's insecure about Noémie; loyal to his friends; wants his dad to be proud) */
export const DOMAIN_INFO: Record<SelfDomain, { label: string; labelFr: string; topic: Topic; practise?: string; level: number; certainty: number; importance: number }> = {
  programming: { label: 'programming', labelFr: 'la programmation', topic: 'school', practise: 'project', level: 0.55, certainty: 0.45, importance: 0.85 },
  school: { label: 'school', labelFr: 'l\'école', topic: 'school', practise: 'study', level: 0.45, certainty: 0.55, importance: 0.55 },
  work: { label: 'fixing computers', labelFr: 'réparer des ordis', topic: 'work', practise: 'shift', level: 0.72, certainty: 0.7, importance: 0.5 },
  gaming: { label: 'Rocket League', labelFr: 'Rocket League', topic: 'friends', practise: 'rocket_league', level: 0.75, certainty: 0.75, importance: 0.45 },
  fitness: { label: 'working out', labelFr: 'l\'entraînement', topic: 'training', practise: 'workout', level: 0.4, certainty: 0.5, importance: 0.35 },
  romance: { label: 'Noémie, and girls in general', labelFr: 'Noémie, pis les filles en général', topic: 'noemie', level: 0.3, certainty: 0.4, importance: 0.6 },
  friendship: { label: 'being a good friend', labelFr: 'être un bon chum', topic: 'friends', practise: 'hang_jay', level: 0.72, certainty: 0.75, importance: 0.75 },
  family: { label: 'being a good son and brother', labelFr: 'être un bon fils pis un bon grand frère', topic: 'family', practise: 'family_supper', level: 0.55, certainty: 0.55, importance: 0.7 },
  integrity: { label: 'keeping his word', labelFr: 'tenir parole', topic: 'self', level: 0.7, certainty: 0.65, importance: 0.7 },
  knowledge: { label: 'knowing his stuff', labelFr: 'connaître ses affaires', topic: 'self', level: 0.65, certainty: 0.5, importance: 0.5 }
};
/** which of his activities belong to which domain (for approach, avoidance and persistence) */
export const ACTIVITY_DOMAIN: Record<string, SelfDomain> = { project: 'programming', code: 'programming', study: 'school', classes: 'school', shift: 'work', rocket_league: 'gaming', workout: 'fitness', noemie_show: 'romance', hang_jay: 'friendship', text_friends: 'friendship', family_supper: 'family' };

/** the parameters, in one place */
export const EGO_PARAMS = {
  /** self-serving bias: how much success is pulled inside and failure pushed outside */
  bias: 0.18,
  /** a domain's level can move at most BASE + SPAN × (1 − certainty) in a day */
  dailyBase: 0.02, dailySpan: 0.08,
  /** defence threshold = BASE + SPAN × humility */
  defendBase: 0.12, defendSpan: 0.18,
  /** a defended update keeps this share; the rest waits for reconsideration */
  defendedShare: 0.25,
  /** hours before he reconsiders: MIN + SPAN × (1 − humility) */
  reconsiderMin: 2, reconsiderSpan: 10,
  /** defended episodes are encoded with this weight (mnemic neglect: recall impaired, recognition intact) */
  shallow: 0.65,
  /** the trait moves this share of the gap to the day's state, at most MAX a day */
  traitRate: 0.02, traitMax: 0.004, // (G6b: was 0.05 / 0.01; the trait drifted ~0.12 a year and lost its rank order)
  /** (G6b) trait-congruent processing: how much the trait tilts attribution and updating its own way */
  congruence: 0.6,
  /** identity pressure: half-life (days), the level that raises a question */
  pressureHalfLife: 21, pressureQuestion: 1
};

export interface DomainSelf { level: number; certainty: number; importance: number; evidence: { mean: number; n: number }; today: { date: string; moved: number }; lastAt: string | null }
export interface IdentityAspect { id: string; kind: 'value' | 'role'; text: string; textFr: string; question: string; questionFr: string; domains: SelfDomain[]; centrality: number; certainty: number; pressure: number; pressureAt: string | null; questionedAt?: string }
export type Response = 'accepted' | 'defended' | 'contrast' | 'lifted' | 'reflected' | 'inspired' | 'reconsidered-accepted' | 'reconsidered-rejected' | 'realized' | 'noted';
export interface SelfEpisode {
  id: string; at: string; kind: 'outcome' | 'feedback' | 'comparison' | 'reconsideration' | 'realization'; domain: SelfDomain; valence: number; magnitude: number;
  text: string; source?: string; attribution?: { internal: number; stable: number; global: number }; emotion: string | null; response: Response;
  threat: number; change: { from: number; to: number }; encoding: 'deep' | 'shallow'; ref?: string
}
export interface Pending { id: string; due: string; domain: SelfDomain; target: number; k: number; source?: string; credibility: number; text: string; textFr: string; episode: string }
export interface EgoState {
  v: 1; domains: Record<SelfDomain, DomainSelf>; trait: number; humility: number; sensitivity: number;
  sociometer: { people: Record<string, { value: number; weight: number; at: string }> };
  identity: IdentityAspect[];
  threat: { domain: SelfDomain; level: number; since: string; until: string; source?: string; text: string; textFr: string; episode: string } | null;
  pending: Pending[]; episodes: SelfEpisode[];
  comparisons: Array<{ at: string; who: string; domain: SelfDomain; other: number; self: number; response: Response }>;
  /** objective anchors per domain (his skills, his record), set by LIFE */
  anchors: Partial<Record<SelfDomain, { level: number; n: number }>>;
  /** calibration gaps he's noticed (domain → when) */
  noticed: Partial<Record<SelfDomain, string>>;
  samples: Array<{ at: string; state: number }>;
  days: Array<{ date: string; trait: number; state: number; levels: Record<SelfDomain, number> }>;
  lastDay: string | null; seq: number;
}

/** a self-relevant event */
export interface SelfEvent {
  kind: 'outcome' | 'feedback'; domain: SelfDomain;
  /** −1 … 1: how it went for him, or what the feedback said */
  valence: number;
  /** 0 … 1: how much it says */
  magnitude: number;
  /** (feedback) the level the feedback implies */
  implied?: number;
  /** what caused it, as far as anyone can tell */
  cause?: 'effort' | 'ability' | 'luck' | 'others' | 'unknown';
  /** someone saw it / said it in front of others */
  public?: boolean;
  /** who it came from: how close and how credible (0–1) */
  source?: { who: string; closeness: number; credibility: number };
  /** its feelings already landed (an incident in his day): the ego adds less on top */
  feltAlready?: boolean;
  text: string; textFr?: string; ref?: string;
}
export interface EgoResult { emotions: EmotionDelta; episode: SelfEpisode; response: Response; plan?: Record<string, number>; /** toward the person it involved: guilt → make it up (+), shame → avoid them (−) (Tangney et al. 2007) */ repair?: { who: string; v: number } }

const clamp = (n: number, lo = 0, hi = 1): number => (n < lo ? lo : n > hi ? hi : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** his local date (cached by the hour: building a date formatter on every call was most of the cost in long simulations) */
const DATES = new Map<string, string>();
const dateOf = (d: Date): string => { const k = d.toISOString().slice(0, 13); let v = DATES.get(k); if (!v) { v = local(d).date; if (DATES.size > 5000) DATES.clear(); DATES.set(k, v); } return v; };
const add = (d: EmotionDelta, k: keyof EmotionDelta, v: number): void => { if (Math.abs(v) < 0.002) return; d[k] = r3((d[k] || 0) + v); };

/** who he is at the core (identity/profile.ts › IDENTITY.values and his roles): the layer that doesn't move day to day */
function identityCore(): IdentityAspect[] {
  const A = (id: string, kind: 'value' | 'role', text: string, textFr: string, question: string, questionFr: string, domains: SelfDomain[], centrality: number): IdentityAspect => ({ id, kind, text, textFr, question, questionFr, domains, centrality, certainty: 0.9, pressure: 0, pressureAt: null });
  return [
    A('loyalty', 'value', 'loyal: you show up for your people', 'loyal : tu te présentes pour ton monde', 'someone who really shows up for his people', 'quelqu\'un qui se présente vraiment pour son monde', ['friendship', 'integrity'], 0.9),
    A('honesty', 'value', 'honest, even when it stings', 'honnête, même quand ça pique', 'as honest as he thinks', 'aussi honnête qu\'il pense', ['integrity'], 0.8),
    A('humour', 'value', 'funny: if you can laugh about it, it\'s fine', 'drôle : si on peut en rire, c\'est correct', 'still the funny one', 'encore le drôle de la gang', ['friendship'], 0.7),
    A('effort', 'value', 'someone who respects effort', 'quelqu\'un qui respecte l\'effort', 'someone who actually tries', 'quelqu\'un qui essaie vraiment', ['school', 'fitness', 'programming'], 0.6),
    A('freedom', 'value', 'choosing his own future', 'choisir son propre avenir', 'right to choose his own path', 'dans le vrai en choisissant son chemin', ['family', 'programming'], 0.75),
    A('developer', 'role', 'a CS student who wants to build software people use', 'un étudiant en informatique qui veut bâtir des logiciels que le monde utilise', 'cut out for programming', 'fait pour la programmation', ['programming', 'school'], 0.85),
    A('jay', 'role', 'Jay\'s best friend since first grade', 'le meilleur chum de Jay depuis la première année', 'as good a friend to Jay as Jay is to him', 'un aussi bon chum pour Jay que Jay l\'est pour lui', ['friendship'], 0.85),
    A('son', 'role', 'his parents\' son', 'le fils de ses parents', 'the son his parents hoped for', 'le fils que ses parents espéraient', ['family'], 0.8),
    A('brother', 'role', 'Chloé\'s big brother', 'le grand frère de Chloé', 'a good big brother', 'un bon grand frère', ['family'], 0.7),
    A('verdun', 'role', 'a Verdun kid, a Barça fan', 'un gars de Verdun, un fan du Barça', '', '', [], 0.6)
  ];
}

export function newEgo(): EgoState {
  const domains = Object.fromEntries(DOMAINS.map((d) => { const i = DOMAIN_INFO[d]; return [d, { level: i.level, certainty: i.certainty, importance: i.importance, evidence: { mean: i.level, n: 0 }, today: { date: '', moved: 0 }, lastAt: null }]; })) as Record<SelfDomain, DomainSelf>;
  return { v: 1, domains, trait: 0.58, humility: 0.45, sensitivity: 0.55, sociometer: { people: {} }, identity: identityCore(), threat: null, pending: [], episodes: [], comparisons: [], anchors: {}, noticed: {}, samples: [], days: [], lastDay: null, seq: 0 };
}

export class Ego {
  s: EgoState;
  constructor(s: EgoState | null) {
    this.s = s && s.v === 1 ? s : newEgo();
    for (const d of DOMAINS) if (!this.s.domains[d]) this.s.domains[d] = newEgo().domains[d]; // (a domain added later)
  }
  private id(p: string, now: Date): string { this.s.seq++; return p + ':' + now.getTime().toString(36) + '-' + this.s.seq.toString(36); }

  /* ---------- global self-esteem ---------- */
  /** how valued he feels (0–1): his people, weighted by how much they matter, around a prior of being generally liked */
  sociometer(): number {
    let s = 0.6, w = 1; for (const p of Object.values(this.s.sociometer.people)) { s += p.value * p.weight; w += p.weight; } return r3(s / w);
  }
  /** the importance-weighted average of his domain self-views */
  domainEsteem(): number { let s = 0, w = 0; for (const d of DOMAINS) { const x = this.s.domains[d]; s += x.importance * x.level; w += x.importance; } return r3(s / w); }
  /** global self-esteem right now (state): trait, domains, sociometer, and what happened in the last day */
  esteem(now: Date): number {
    let transient = 0;
    for (const e of this.s.episodes) { const h = (now.getTime() - Date.parse(e.at)) / 3600e3; if (h < 0 || h > 24) continue; const imp = 0.25 + 0.75 * this.s.domains[e.domain].importance; transient += e.valence * e.magnitude * imp * 0.12 * Math.pow(0.5, h / 6) * (e.response === 'defended' ? 0.5 : 1); }
    return r3(clamp(0.5 * this.s.trait + 0.3 * this.domainEsteem() + 0.2 * this.sociometer() + clamp(transient, -0.15, 0.15)));
  }
  /** how unstable his self-esteem has been lately (Kernis: unstable self-esteem is the defensive kind) */
  instability(): number {
    const xs = this.s.samples.slice(-10).map((x) => x.state); if (xs.length < 3) return 0;
    const m = xs.reduce((a, b) => a + b, 0) / xs.length; return r3(clamp(Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / xs.length) * 5));
  }
  private sample(now: Date): void {
    const last = this.s.samples[this.s.samples.length - 1]; const v = this.esteem(now);
    if (last && now.getTime() - Date.parse(last.at) < 3600e3) last.state = v; else this.s.samples = [...this.s.samples, { at: now.toISOString(), state: v }].slice(-48);
  }

  /* ---------- one self-relevant event ---------- */
  /** what happened (or was said) about him in a domain, appraised, maybe defended, and learned from. `mood` is his
   *  mood's valence (−1…1). The emotions returned still have to go through the welfare policy and the emotion engine. */
  event(ev: SelfEvent, now: Date, ctx: { mood: number }): EgoResult {
    const P = EGO_PARAMS; const D = this.s.domains[ev.domain]; const mag = clamp(ev.magnitude); const good = ev.valence > 0;
    const rel = 0.25 + 0.75 * D.importance; const se = this.esteem(now); const hum = this.s.humility;
    const cred = ev.source ? clamp(ev.source.credibility) : 1;
    // where it points him: success never lowers a self-view, failure never raises it; feedback says a level
    const target = ev.kind === 'feedback' && ev.implied !== undefined ? clamp(ev.implied) : good ? D.level + (1 - D.level) * mag : D.level - D.level * mag;
    // 1. attribution
    const base = ev.cause === 'effort' || ev.cause === 'ability' ? 0.85 : ev.cause === 'luck' ? 0.2 : ev.cause === 'others' ? 0.3 : ev.kind === 'feedback' ? 0.6 : 0.65;
    const ssb = P.bias * clamp(0.5 + ctx.mood, 0.15, 1) * (0.6 + 0.8 * this.s.trait); // (weaker in a low mood: Mezulis et al. 2004)
    // (G6b) trait-congruent: high self-esteem takes credit and deflects blame a bit more, low self-esteem the reverse
    let internal = clamp(base + (good ? ssb : -ssb * (1 - 0.5 * hum)) + (this.s.trait - 0.5) * 0.2 * (good ? 1 : -1));
    const consistent = good ? D.level >= 0.5 : D.level < 0.5;
    const stable = clamp((ev.cause === 'ability' ? 0.7 : ev.cause === 'effort' ? 0.2 : 0.4) + (consistent ? 0.25 : -0.2) * D.certainty);
    const global = clamp(0.15 + 0.5 * (1 - se) + 0.2 * D.importance - 0.3 * hum + (stable - 0.4) * 0.3);
    // 2. threat (negative events only)
    let threat = 0; let response: Response = 'accepted';
    if (!good) {
      const disc = Math.max(0, D.level - target);
      const fragility = (1 - 0.5 * D.certainty) * (0.5 + D.importance) * (1 + this.instability());
      const affirmation = clamp(this.affirmation(now, ev.domain) + Math.max(0, this.sociometer() - 0.6) * 0.8, 0, 0.6);
      threat = r3(rel * mag * (0.25 + disc) * fragility * (1 - affirmation) * (0.5 + 0.5 * cred));
      if (threat > P.defendBase + P.defendSpan * hum) { response = 'defended'; internal = r3(internal * 0.5); }
    }
    // 3. emotions (self-conscious ones from the attribution)
    const e: EmotionDelta = {}; const g = rel * mag * internal; let emotion: string | null = null;
    if (good) {
      add(e, 'pride', g * 0.3); add(e, 'confidence', g * (0.05 + 0.12 * stable)); add(e, 'motivation', g * 0.08 * (1 - stable)); add(e, 'happiness', rel * mag * 0.1);
      if (ev.source && ev.kind === 'outcome') add(e, 'gratitude', (1 - internal) * mag * 0.1); else add(e, 'relief', (1 - internal) * mag * 0.05);
      if (g > 0.05) emotion = stable > 0.5 ? 'hubristic pride' : 'authentic pride';
    } else if (response === 'accepted') {
      add(e, 'guilt', g * (1 - global) * 0.32); add(e, 'shame', g * global * 0.32); add(e, 'disappointment', rel * mag * 0.1); add(e, 'confidence', -g * 0.12); add(e, 'frustration', rel * mag * (1 - internal) * 0.12);
      if (g > 0.05) emotion = global > 0.5 ? 'shame' : 'guilt';
    } else {
      add(e, 'guilt', g * (1 - global) * 0.1); add(e, 'shame', g * global * 0.1); add(e, 'irritation', threat * 0.45); add(e, 'frustration', threat * 0.1); add(e, 'anxiety', threat * 0.08); add(e, 'confidence', -g * 0.05);
      emotion = 'defensiveness';
    }
    if (ev.public) { add(e, 'embarrassment', mag * (0.4 + 0.6 * this.s.sensitivity) * 0.22 * (good ? 0.3 : 1)); if (!good && !emotion) emotion = 'embarrassment'; }
    if (ev.feltAlready) for (const k of Object.keys(e) as Array<keyof EmotionDelta>) e[k] = r3((e[k] || 0) * 0.4);
    // 4. the self-view update: precision-weighted, discounted far from a firm view, scaled by how internal the cause was
    const wEv = cred * mag * (ev.kind === 'outcome' ? 0.8 : 0.6);
    const sigma = 0.2 + 0.4 * (1 - D.certainty); const gap = Math.abs(target - D.level);
    const kFull = (wEv / (wEv + 1.5 * D.certainty + 0.3)) * (0.4 + 0.6 * Math.exp(-(gap * gap) / (2 * sigma * sigma))) * (0.3 + 0.7 * (response === 'defended' ? base : internal));
    // (G6b) self-verification of the trait: news that fits how he sees himself overall is taken in more
    const congruent = good ? 1 - P.congruence / 2 + P.congruence * this.s.trait : 1 + P.congruence / 2 - P.congruence * this.s.trait;
    const k = (response === 'defended' ? kFull * P.defendedShare : kFull) * congruent;
    const from = D.level; this.move(ev.domain, k * (target - D.level), now);
    if (response !== 'defended') D.certainty = r3(clamp(gap < 0.2 ? D.certainty + 0.015 * mag : D.certainty - 0.03 * gap * mag, 0.15, 0.92)); // (defending keeps the view as firm as it was: defensive rigidity)
    if (ev.kind === 'outcome') { D.evidence.n++; D.evidence.mean = r3(D.evidence.mean + ((good ? 0.5 + 0.5 * mag : 0.5 - 0.5 * mag) - D.evidence.mean) * Math.max(0.1, 1 / (D.evidence.n + 1))); }
    D.lastAt = now.toISOString();
    const episode: SelfEpisode = { id: this.id('ego', now), at: now.toISOString(), kind: ev.kind, domain: ev.domain, valence: r3(Math.sign(ev.valence) * Math.min(1, Math.abs(ev.valence))), magnitude: r3(mag), text: ev.text.slice(0, 200), source: ev.source ? ev.source.who : undefined, attribution: { internal: r3(internal), stable: r3(stable), global: r3(global) }, emotion, response, threat, change: { from, to: D.level }, encoding: response === 'defended' ? 'shallow' : 'deep', ref: ev.ref };
    this.record(episode);
    if (response === 'defended') {
      const due = new Date(now.getTime() + (P.reconsiderMin + P.reconsiderSpan * (1 - hum)) * 3600e3).toISOString();
      this.s.pending = [...this.s.pending.filter((p) => p.domain !== ev.domain), { id: this.id('pend', now), due, domain: ev.domain, target, k: r3(Math.max(0, kFull * congruent - k)), source: ev.source ? ev.source.who : undefined, credibility: cred, text: ev.text.slice(0, 160), textFr: (ev.textFr || ev.text).slice(0, 160), episode: episode.id }].slice(-6);
      if (!this.s.threat || threat >= this.s.threat.level || Date.parse(this.s.threat.until) < now.getTime()) {
        const who = ev.source ? ev.source.who : null; const I = DOMAIN_INFO[ev.domain];
        this.s.threat = { domain: ev.domain, level: threat, since: now.toISOString(), until: new Date(now.getTime() + 12 * 3600e3).toISOString(), source: who || undefined, text: 'Keeps thinking about ' + (who ? 'what ' + who + ' said about his ' + I.label : 'how he messed up at ' + I.label), textFr: 'Repense à ' + (who ? 'ce que ' + who + ' a dit sur ' + I.labelFr : 'comment il a raté son coup en ' + I.labelFr), episode: episode.id };
      }
    }
    this.press(ev.domain, good, response, mag, internal, now);
    this.sample(now);
    if (Math.abs(D.level - from) >= 0.01 || response === 'defended') transition({ at: now.toISOString(), subsystem: 'self', entity: 'ego:' + ev.domain, change: response, from: { level: from }, to: { level: D.level, threat }, cause: ev.text.slice(0, 140) });
    const social = ev.source && ['integrity', 'friendship', 'family', 'romance'].includes(ev.domain) && ev.kind === 'outcome';
    const repair = !good && response === 'accepted' && social && (emotion === 'guilt' || emotion === 'shame') ? { who: ev.source!.who, v: r3(emotion === 'guilt' ? 0.2 + g * 0.4 : -(0.1 + g * 0.3)) } : undefined;
    return { emotions: e, episode, response, plan: !good && response === 'accepted' && emotion === 'guilt' && DOMAIN_INFO[ev.domain].practise ? { [DOMAIN_INFO[ev.domain].practise!]: r3(0.15 + g * 0.3) } : undefined, repair };
  }
  /** recent success in OTHER domains that matter to him: affirmation (Sherman & Cohen 2006) */
  private affirmation(now: Date, domain: SelfDomain): number {
    let a = 0; for (const e of this.s.episodes) { if (e.domain === domain || e.valence <= 0 || e.response === 'defended') continue; const h = (now.getTime() - Date.parse(e.at)) / 3600e3; if (h < 0 || h > 48) continue; a += this.s.domains[e.domain].importance * e.magnitude * 0.8; } return clamp(a, 0, 0.6);
  }
  /** a domain's level moves, within what a day allows (a firm self-view moves less) */
  private move(domain: SelfDomain, step: number, now: Date, cap = true): number {
    const D = this.s.domains[domain]; const date = dateOf(now); if (D.today.date !== date) D.today = { date, moved: 0 };
    const max = EGO_PARAMS.dailyBase + EGO_PARAMS.dailySpan * (1 - D.certainty);
    let s = step; if (cap) { const room = Math.max(0, max - D.today.moved); s = Math.max(-room, Math.min(room, s)); }
    D.level = r3(clamp(D.level + s, 0.05, 0.95)); D.today.moved = r3(D.today.moved + Math.abs(s)); return s;
  }
  private record(e: SelfEpisode): void { this.s.episodes = [...this.s.episodes, e].slice(-80); }
  /** identity pressure: accepted failures in linked domains press on an aspect; successes ease it (never a rewrite) */
  private press(domain: SelfDomain, good: boolean, response: Response, mag: number, internal: number, now: Date): void {
    for (const a of this.s.identity) {
      if (!a.domains.includes(domain)) continue; this.decay(a, now);
      if (!good && response === 'accepted') a.pressure = r3(a.pressure + mag * internal * 0.25);
      else if (good) { a.pressure = r3(Math.max(0, a.pressure - mag * 0.15)); a.certainty = r3(Math.min(0.97, a.certainty + 0.002)); }
      a.pressureAt = now.toISOString();
    }
  }
  private decay(a: IdentityAspect, now: Date): void { if (!a.pressureAt) return; const d = (now.getTime() - Date.parse(a.pressureAt)) / 864e5; if (d > 0) { a.pressure = r3(a.pressure * Math.pow(0.5, d / EGO_PARAMS.pressureHalfLife)); a.pressureAt = now.toISOString(); } }

  /* ---------- comparisons ---------- */
  /** he sees how he stands next to someone in a domain (their level known from the world). Contrast dominates
   *  (Gerber et al. 2018); a close other doing better in a domain that matters threatens, in one that doesn't, he's glad
   *  for them (self-evaluation maintenance); a similar other slightly ahead can inspire. */
  compare(who: string, domain: SelfDomain, other: number, closeness: number, now: Date): EgoResult | null {
    const D = this.s.domains[domain]; const d = other - D.level; if (Math.abs(d) < 0.05) return null;
    if (this.s.comparisons.some((x) => x.who === who && x.domain === domain && now.getTime() - Date.parse(x.at) < 20 * 3600e3)) return null; // (once a day is how often it comes up)
    const e: EmotionDelta = {}; let response: Response; const from = D.level; const c = clamp(closeness);
    if (D.importance >= 0.4) {
      if (d > 0) {
        const similar = d < 0.12 ? 0.5 : 0; const mag = Math.min(1, d * 2.5) * (0.5 + 0.5 * c) * 0.6;
        this.move(domain, -0.15 * d * (1 - D.certainty) * (1 - similar), now);
        add(e, 'jealousy', mag * c * 0.25); add(e, 'confidence', -mag * 0.1); add(e, 'motivation', mag * 0.12 * similar);
        response = similar ? 'inspired' : 'contrast';
      } else { this.move(domain, 0.1 * -d * (1 - D.certainty), now); add(e, 'confidence', Math.min(1, -d * 2.5) * 0.06); response = 'lifted'; }
    } else if (d > 0 && c > 0.4) { add(e, 'happiness', 0.04 * c); add(e, 'affection', 0.03 * c); response = 'reflected'; }
    else return null;
    this.s.comparisons = [...this.s.comparisons, { at: now.toISOString(), who, domain, other: r3(other), self: from, response }].slice(-30);
    const episode: SelfEpisode = { id: this.id('ego', now), at: now.toISOString(), kind: 'comparison', domain, valence: d > 0 ? -1 : 1, magnitude: r3(Math.min(1, Math.abs(d) * 2.5)), text: (d > 0 ? who + ' is better than him at ' : 'he\'s better than ' + who + ' at ') + DOMAIN_INFO[domain].label, source: who, emotion: response === 'contrast' ? 'envy' : response === 'reflected' ? 'basking' : null, response, threat: 0, change: { from, to: D.level }, encoding: 'deep' };
    this.record(episode); this.sample(now); return { emotions: e, episode, response };
  }

  /* ---------- the sociometer ---------- */
  /** someone showed how much they value him (−1 rejection … 1 warmth); weight: how much that person matters (0–1) */
  accept(who: string, value: number, weight: number, now: Date): void {
    const p = this.s.sociometer.people[who] || (this.s.sociometer.people[who] = { value: 0.6, weight: 0, at: now.toISOString() });
    const w = clamp(weight); p.value = r3(p.value + (0.5 + 0.5 * clamp(value, -1, 1) - p.value) * 0.3 * Math.max(0.2, w)); p.weight = r3(Math.max(p.weight * 0.9, w)); p.at = now.toISOString();
    const keep = Object.entries(this.s.sociometer.people).sort((a, b) => b[1].weight - a[1].weight).slice(0, 30); this.s.sociometer.people = Object.fromEntries(keep);
    this.sample(now);
  }

  /* ---------- later: reconsidering, rumination, calibration ---------- */
  /** the reconsiderations that are due ("admits it a bit later"): if his record supports the criticism, he comes around
   *  (the withheld update, guilt that leads to repair, a little more humility); if it doesn't, he stands by himself */
  reconsider(now: Date, ctx: { mood: number }): EgoResult[] {
    const out: EgoResult[] = []; void ctx;
    for (const p of this.s.pending.filter((x) => Date.parse(x.due) <= now.getTime())) {
      const D = this.s.domains[p.domain]; const an = this.s.anchors[p.domain]; const from = D.level;
      const accept = an && an.n >= 1 ? an.level <= D.level - 0.03 : p.credibility * (0.5 + this.s.humility) >= 0.45;
      const e: EmotionDelta = {}; let plan: Record<string, number> | undefined;
      if (accept) {
        this.move(p.domain, p.k * (p.target - D.level), now); D.certainty = r3(clamp(D.certainty - 0.02, 0.15, 0.92));
        add(e, 'guilt', 0.05); add(e, 'motivation', 0.08); add(e, 'irritation', -0.08); this.s.humility = r3(Math.min(0.85, this.s.humility + 0.01));
        const pr = DOMAIN_INFO[p.domain].practise; if (pr) plan = { [pr]: 0.3 };
      } else { D.certainty = r3(clamp(D.certainty + 0.01, 0.15, 0.92)); add(e, 'relief', 0.04); add(e, 'irritation', -0.05); }
      const response: Response = accept ? 'reconsidered-accepted' : 'reconsidered-rejected';
      const episode: SelfEpisode = { id: this.id('ego', now), at: now.toISOString(), kind: 'reconsideration', domain: p.domain, valence: 0, magnitude: 0.3, text: (accept ? 'Thought it over: they had a point about ' : 'Thought it over: still doesn\'t buy what was said about ') + DOMAIN_INFO[p.domain].label + ' (' + p.text.slice(0, 80) + ')', source: p.source, emotion: accept ? 'guilt' : null, response, threat: 0, change: { from, to: D.level }, encoding: 'deep', ref: p.episode };
      this.record(episode); out.push({ emotions: e, episode, response, plan });
      this.s.pending = this.s.pending.filter((x) => x.id !== p.id); if (this.s.threat && this.s.threat.domain === p.domain) this.s.threat = null;
      transition({ at: now.toISOString(), subsystem: 'self', entity: 'ego:' + p.domain, change: response, from: { level: from }, to: { level: D.level }, cause: p.text.slice(0, 140) });
    }
    if (this.s.threat && Date.parse(this.s.threat.until) < now.getTime()) this.s.threat = null;
    if (out.length) this.sample(now);
    return out;
  }
  /** set the objective anchors (his skills and his record, from LIFE) */
  setAnchors(a: Partial<Record<SelfDomain, { level: number; n: number }>>): void { this.s.anchors = { ...this.s.anchors, ...a }; }
  /** how far each self-view is from its anchor (positive: he rates himself higher than his record) */
  calibration(): Partial<Record<SelfDomain, { level: number; anchor: number; gap: number; n: number }>> {
    const out: Partial<Record<SelfDomain, { level: number; anchor: number; gap: number; n: number }>> = {};
    for (const d of DOMAINS) { const a = this.s.anchors[d]; if (a) out[d] = { level: this.s.domains[d].level, anchor: r3(a.level), gap: r3(this.s.domains[d].level - a.level), n: a.n }; }
    return out;
  }
  /** what of his self-concept can come to mind now (it still has to win his workspace): the threat he keeps turning
   *  over, a well-founded calibration gap, an identity question */
  contents(now: Date): Array<{ text: string; textFr: string; topic: Topic; strength: number; valence: number; belief: string }> {
    const out: Array<{ text: string; textFr: string; topic: Topic; strength: number; valence: number; belief: string }> = [];
    const t = this.s.threat; if (t && Date.parse(t.until) > now.getTime()) { const h = (now.getTime() - Date.parse(t.since)) / 3600e3; out.push({ text: t.text, textFr: t.textFr, topic: DOMAIN_INFO[t.domain].topic, strength: r3(0.25 + t.level * Math.pow(0.5, h / 6)), valence: -0.4, belief: 'ego:threat:' + t.domain }); }
    for (const [d, c] of Object.entries(this.calibration()) as Array<[SelfDomain, { level: number; anchor: number; gap: number; n: number }]>) {
      if (c.n < 5 || Math.abs(c.gap) < 0.2) continue; const seen = this.s.noticed[d]; if (seen && now.getTime() - Date.parse(seen) < 10 * 864e5) continue;
      const over = c.gap > 0; const I = DOMAIN_INFO[d];
      out.push({ text: over ? 'Starts to suspect he\'s not as good at ' + I.label + ' as he tells himself' : 'Realizes he\'s better at ' + I.label + ' than he gives himself credit for', textFr: over ? 'Commence à se douter qu\'il est pas aussi bon qu\'il pense en ' + I.labelFr : 'Réalise qu\'il est meilleur qu\'il pensait en ' + I.labelFr, topic: I.topic, strength: r3(0.25 + Math.abs(c.gap) * 0.6), valence: over ? -0.3 : 0.4, belief: 'ego:cal:' + d });
    }
    for (const a of this.s.identity) { this.decay(a, now); if (a.question && a.pressure >= EGO_PARAMS.pressureQuestion) out.push({ text: 'Wonders whether he\'s really ' + a.question, textFr: 'Se demande s\'il est vraiment ' + a.questionFr, topic: 'self', strength: r3(0.3 + Math.min(0.4, a.pressure * 0.2)), valence: -0.3, belief: 'ego:id:' + a.id }); }
    return out;
  }
  /** one of those won his workspace (the self processor): he works it through */
  insight(id: string, now: Date): { before: number; after: number } | null {
    const [, kind, key] = id.split(':');
    if (kind === 'threat') { const d = key as SelfDomain; const p = this.s.pending.find((x) => x.domain === d); if (!p) return null; p.due = now.toISOString(); const r = this.reconsider(now, { mood: 0 }); return r.length ? { before: r[0].episode.change.from, after: r[0].episode.change.to } : null; }
    if (kind === 'cal') {
      const d = key as SelfDomain; const D = this.s.domains[d]; const a = this.s.anchors[d]; if (!a) return null; const before = D.level;
      const step = Math.max(-0.15, Math.min(0.15, (a.level - D.level) * 0.5)); D.level = r3(clamp(D.level + step, 0.05, 0.95)); D.certainty = r3(clamp(D.certainty + 0.05, 0.15, 0.92)); this.s.noticed[d] = now.toISOString();
      if (step < 0) this.s.humility = r3(Math.min(0.85, this.s.humility + 0.01));
      this.record({ id: this.id('ego', now), at: now.toISOString(), kind: 'realization', domain: d, valence: step < 0 ? -1 : 1, magnitude: r3(Math.abs(step) * 2), text: (step < 0 ? 'Realized he\'d been overrating himself at ' : 'Realized he\'d been underrating himself at ') + DOMAIN_INFO[d].label, emotion: step < 0 ? 'humility' : 'pride', response: 'realized', threat: 0, change: { from: before, to: D.level }, encoding: 'deep' });
      transition({ at: now.toISOString(), subsystem: 'self', entity: 'ego:' + d, change: 'realized', from: { level: before }, to: { level: D.level }, cause: 'his record says ' + a.level + ' (' + a.n + ')' });
      this.sample(now); return { before, after: D.level };
    }
    if (kind === 'id') { const a = this.s.identity.find((x) => x.id === key); if (!a) return null; const before = a.certainty; a.certainty = r3(Math.max(0.5, a.certainty - 0.08)); a.pressure = r3(a.pressure * 0.5); a.questionedAt = now.toISOString(); transition({ at: now.toISOString(), subsystem: 'self', entity: 'identity:' + a.id, change: 'questioned', from: { certainty: before }, to: { certainty: a.certainty }, cause: 'weeks of evidence against it' }); return { before, after: a.certainty }; }
    return null;
  }
  /** the reaction when one of his ego contents wins (for the self processor) */
  static reaction(belief: string, valence: number): { emotion: EmotionDelta; plan?: Record<string, number>; note: string } {
    const [, kind, key] = belief.split(':'); const pr = DOMAIN_INFO[key as SelfDomain] ? DOMAIN_INFO[key as SelfDomain].practise : undefined;
    if (kind === 'threat') return { emotion: { irritation: 0.03, anxiety: 0.02 }, note: 'turning it over: ' + key };
    if (kind === 'cal') return valence < 0 ? { emotion: { disappointment: 0.04, motivation: 0.04 }, plan: pr ? { [pr]: 0.25 } : undefined, note: 'facing it: overrating himself at ' + key } : { emotion: { pride: 0.05, confidence: 0.04 }, note: 'giving himself credit at ' + key };
    return { emotion: { uncertainty: 0.05, anxiety: 0.02 }, note: 'questioning himself: ' + key };
  }

  /* ---------- what it changes in his choices ---------- */
  /** approach what he feels good at and cares about; avoid a threatened domain when his self-esteem is low
   *  (self-protection); persist after a failure when it's high (Baumeister et al. 2003) */
  approach(activity: string, now: Date): { score: number; why?: string } {
    const d = ACTIVITY_DOMAIN[activity]; if (!d) return { score: 0 }; const D = this.s.domains[d];
    let score = 0.35 * (D.level - 0.5) * D.importance; let why: string | undefined;
    const t = this.s.threat; if (t && t.domain === d && Date.parse(t.until) > now.getTime()) { const avoid = t.level * 0.6 * (1 - this.s.trait); score -= avoid; if (avoid > 0.08) why = 'still stung about ' + DOMAIN_INFO[d].label; }
    const failed = this.s.episodes.some((e) => e.domain === d && e.valence < 0 && e.response === 'accepted' && now.getTime() - Date.parse(e.at) < 24 * 3600e3);
    if (failed && this.s.trait > 0.5) { const p = 0.5 * (this.s.trait - 0.5); score += p; if (p > 0.04) why = 'wants to get it right this time'; }
    if (!why && D.level > 0.7 && D.importance > 0.5 && score > 0.06) why = 'he\'s good at it';
    return { score: r3(score), why };
  }
  /** defended feedback in the last 45 minutes: what he remembers of now is encoded shallowly (mnemic neglect) */
  encodingFactor(now: Date): number { return this.s.episodes.some((e) => e.response === 'defended' && now.getTime() - Date.parse(e.at) < 45 * 60000 && now.getTime() >= Date.parse(e.at)) ? EGO_PARAMS.shallow : 1; }

  /* ---------- a new day ---------- */
  /** the trait moves a little toward the day's state; the sociometer settles back toward his usual; a snapshot */
  day(date: string, now: Date): void {
    if (this.s.lastDay === date) return;
    const prev = this.s.lastDay; this.s.lastDay = date; if (!prev) { this.snapshot(date, now); return; }
    const xs = this.s.samples.filter((x) => dateOf(new Date(x.at)) === prev).map((x) => x.state); const mean = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : this.esteem(now);
    const before = this.s.trait; this.s.trait = r3(clamp(this.s.trait + Math.max(-EGO_PARAMS.traitMax, Math.min(EGO_PARAMS.traitMax, EGO_PARAMS.traitRate * (mean - this.s.trait))), 0.1, 0.9));
    for (const p of Object.values(this.s.sociometer.people)) p.value = r3(p.value + (0.6 - p.value) * 0.1);
    for (const a of this.s.identity) this.decay(a, now);
    if (Math.abs(this.s.trait - before) >= 0.005) transition({ at: now.toISOString(), subsystem: 'self', entity: 'ego:trait', change: 'trait', from: { trait: before }, to: { trait: this.s.trait }, cause: 'his days lately (state ' + r3(mean) + ')' });
    this.snapshot(date, now);
  }
  private snapshot(date: string, now: Date): void { this.s.days = [...this.s.days, { date, trait: this.s.trait, state: this.esteem(now), levels: Object.fromEntries(DOMAINS.map((d) => [d, this.s.domains[d].level])) as Record<SelfDomain, number> }].slice(-120); }

  /* ---------- for his conversations ---------- */
  /** one short note, derived from his state, when it's relevant to what they're talking about (never a scripted reply) */
  note(domain: SelfDomain | null, lang: 'en' | 'fr', now: Date): string {
    const fr = lang === 'fr'; const t = this.s.threat;
    if (t && Date.parse(t.until) > now.getTime() && (!domain || domain === t.domain)) { const I = DOMAIN_INFO[t.domain]; return fr ? 'T\'es encore un peu piqué par ' + (t.source ? 'ce qu\'on a dit' : 'ce qui s\'est passé') + ' à propos de ' + I.labelFr + ' : t\'es sur la défensive là-dessus, même si une partie de toi se demande si c\'est vrai.' : 'You\'re still a bit stung by ' + (t.source ? 'what was said' : 'what happened') + ' about ' + I.label + ': you get defensive about it, even if part of you wonders if it\'s true.'; }
    if (!domain) return '';
    const back = this.s.episodes.slice().reverse().find((e) => e.domain === domain && e.response === 'reconsidered-accepted' && now.getTime() - Date.parse(e.at) < 24 * 3600e3);
    const I = DOMAIN_INFO[domain]; const D = this.s.domains[domain];
    if (back) return fr ? 'Sur ' + I.labelFr + ' : t\'as repensé à ce qu\'on t\'a dit, pis t\'admets qu\'il y avait du vrai.' : 'About ' + I.label + ': you thought over what was said, and you admit they had a point.';
    if (D.level > 0.7) return fr ? 'Sur ' + I.labelFr + ' : tu te sens pas mal sûr de toi ces temps-ci.' : 'About ' + I.label + ': you feel pretty sure of yourself lately.';
    if (D.level < 0.4) return fr ? 'Sur ' + I.labelFr + ' : tu te sens pas mal insécure ces temps-ci.' : 'About ' + I.label + ': you feel kind of insecure about it lately.';
    if (D.certainty < 0.35) return fr ? 'Sur ' + I.labelFr + ' : tu sais pus trop où t\'en es.' : 'About ' + I.label + ': you\'re not sure where you stand anymore.';
    return '';
  }
  /** his perceived competence in a knowledge domain of the appraisal (identity/profile.ts › DOMAINS), when the ego has one */
  perceived(appraisalDomain: string): number | null { const m: Record<string, SelfDomain> = { code: 'programming', pc: 'work', games: 'gaming' }; const d = m[appraisalDomain]; return d ? this.s.domains[d].level : null; }

  /* ---------- for LIFE's Mind view (records, not reports) ---------- */
  view(now = new Date()): Record<string, unknown> {
    return {
      esteem: { state: this.esteem(now), trait: this.s.trait, domains: this.domainEsteem(), sociometer: this.sociometer(), instability: this.instability() },
      humility: this.s.humility,
      domains: DOMAINS.map((d) => ({ domain: d, label: DOMAIN_INFO[d].label, level: this.s.domains[d].level, certainty: this.s.domains[d].certainty, importance: this.s.domains[d].importance, evidence: this.s.domains[d].evidence, anchor: this.s.anchors[d] || null })),
      threat: this.s.threat && Date.parse(this.s.threat.until) > now.getTime() ? this.s.threat : null,
      pending: this.s.pending.map((p) => ({ domain: p.domain, due: p.due, about: p.text })),
      episodes: this.s.episodes.slice(-15).reverse(),
      comparisons: this.s.comparisons.slice(-8).reverse(),
      identity: this.s.identity.map((a) => ({ id: a.id, kind: a.kind, text: a.text, certainty: a.certainty, pressure: a.pressure, questionedAt: a.questionedAt || null })),
      people: Object.entries(this.s.sociometer.people).filter(([k]) => !k.startsWith('user:')).map(([who, p]) => ({ who, value: p.value, weight: p.weight }))
    };
  }
}
