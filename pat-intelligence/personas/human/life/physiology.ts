/* His sleep and alertness as the two-process model (roadmap §14, §59; docs/research/FELIX-EMBODIMENT-RESEARCH.md §5.2.3;
   docs/FELIX-BODY.md). A computational analogue, not physiology: the point is that how sleepy he is comes from how long
   he's been awake and the time of his body clock, never from a fatigue emotion or a dice roll, and that it then decides
   things (when he goes to bed, whether he can fall asleep, when he wakes on a free day, naps, coffee, how well he
   focuses: life/engine.ts, life/modulators.ts).

     Process S   sleep pressure. Awake it rises toward 1 (time constant 18.2 h), asleep it falls toward 0 (4.2 h).
                 [Borbély 1982; Daan, Beersma & Borbély 1984; Borbély et al. 2016]
     Process C   the circadian rhythm: a 24 h cosine with its alertness peak (acrophase) in the early evening. At 19 he's
                 near the latest chronotype of a lifetime [Roenneberg et al. 2004], so it starts at 18:30 and drifts
                 (entrains) toward where his own sleep actually falls: late weekends delay it (social jet lag).
     pressure    S − A·C − caffeine. He falls asleep when it reaches the upper threshold and wakes on his own when, asleep,
                 it reaches the lower one. Sleepiness (0–1) is pressure mapped to a scale, plus sleep inertia.
     inertia     grogginess after waking, fading over ~25 min, worse when the pressure was still high (an alarm after a
                 short night). [Tassi & Muzet 2000]
     caffeine    mg in his body, half-life 5 h (3–7 h in adults [Institute of Medicine 2001]). It masks pressure (adenosine
                 antagonism), so a late coffee pushes sleep onset later. The amount per drink is approximate.

     debt        (4.6.0 beta 8) sleep lost across nights, beyond what S carries: each night adds what he slept under his
                 need (8 h) and pays back what he slept over it (naps too). It adds to sleepiness and lets him sleep longer
                 when he can: impairment accumulates with repeated short nights even when S looks recovered [Van Dongen
                 et al. 2003; Banks & Dinges 2007]. Magnitudes are this model's.
     light       (beta 8) light in the evening (screens after 9 pm) delays the clock a little each night, against the pull
                 of where his sleep falls [Chang et al. 2015: an e-reader before bed delayed the clock]; it's what makes
                 weekends drift later.

   What it does NOT model: sleep stages (dreams/sleep.ts does), individual differences beyond chronotype, morning light
   advancing the clock, the post-lunch dip. Deterministic, no model calls. */
import { local } from '../memory/chronology.ts';

export const TAU_RISE = 18.2, TAU_FALL = 4.2, C_AMP = 0.12, UPPER = 0.62, LOWER = 0.19, PHASE0 = 20, CAF_HALF = 5, INERTIA_MIN = 25, NAP = 0.32, SLEEPY0 = 0.25, SLEEPY_SPAN = 0.4, NEED_H = 8, DEBT_MAX = 20;
export const CAFFEINE: Record<string, number> = { coffee: 90, cafe_coffee: 75, bakery: 80 }; // (an Iced Capp, a latte, a coffee with a chocolatine: roughly; mg)
const clamp = (n: number, a = 0, b = 1): number => (n < a ? a : n > b ? b : n);
const r4 = (n: number): number => Math.round(n * 10000) / 10000;

export interface Night { date: string; bed: string; onset: string; wake: string; hours: number; latencyMin: number; sOnset: number; sWake: number; alarm: boolean; midpoint: number }
export interface PhysioState { v: 1; S: number; phase: number; caffeine: number; lastAt: string | null; asleep: boolean; bedAt: string | null; onsetAt: string | null; wokeAt: string | null; inertia0: number; nights: Night[]; naps?: Array<{ onset: string; wake: string; hours: number }>; debt?: number; eveningLight?: number; /** (beta 12) how hot his bed is (0–1): harder to fall asleep, earlier waking [Okamoto-Mizuno & Mizuno 2012; Minor et al. 2022] */ heat?: number; /** (beta 12, §59) stress arousal at night (the acute stress hormone and allostatic load): hyperarousal keeps him up [Riemann et al. 2010] */ stressArousal?: number }

/** local clock hour as a fraction (0–24) */
export function hourOf(at: Date): number { const L = local(at); return L.h + L.min / 60 + (at.getUTCSeconds() / 3600); }
/** Process C at a moment, −1 (nadir, early morning) to 1 (peak, early evening) */
export function circ(at: Date, phase: number): number { return Math.cos((2 * Math.PI * (hourOf(at) - phase)) / 24); }
const mask = (mg: number): number => (0.15 * mg) / (mg + 80);

export class Physiology {
  s: PhysioState;
  constructor(s: PhysioState | null, now?: Date) {
    this.s = s && s.v === 1 ? s : { v: 1, S: 0.3, phase: PHASE0, caffeine: 0, lastAt: now ? now.toISOString() : null, asleep: false, bedAt: null, onsetAt: null, wokeAt: null, inertia0: 0, nights: [] };
  }
  /** S after h hours awake or asleep, from s (the exact solution of each regime) */
  static evolve(S: number, h: number, asleep: boolean): number { return asleep ? S * Math.exp(-h / TAU_FALL) : 1 - (1 - S) * Math.exp(-h / TAU_RISE); }

  /** time passes. While he's in bed but not yet asleep, he falls asleep at the moment the pressure reaches the threshold */
  pass(to: Date, inBed: boolean, nap = false): void {
    const from = this.s.lastAt ? Date.parse(this.s.lastAt) : to.getTime(); this.s.lastAt = to.toISOString(); let t = from; const end = to.getTime(); if (end <= t) return;
    while (t < end) {
      const step = Math.min(end - t, 15 * 60000); const h = step / 3600e3;
      if (inBed && !this.s.asleep && this.pressure(new Date(t)) + this.debtLoad() * SLEEPY_SPAN >= (nap ? NAP : UPPER - 0.06) + (this.s.heat || 0) * 0.1 + (this.s.stressArousal || 0) * 0.08) this.fallAsleep(new Date(t)); /* (owed sleep: he falls asleep sooner) */ // (in the dark, in bed: a little before the threshold he'd reach up and about; a nap needs only some pressure)
      if (!inBed && this.s.asleep) this.wake(new Date(t), false);
      this.s.S = r4(clamp(Physiology.evolve(this.s.S, h, this.s.asleep)));
      this.s.caffeine = r4(this.s.caffeine * Math.pow(0.5, h / CAF_HALF));
      t += step;
    }
  }
  /** S − A·C − caffeine: what decides sleep onset and natural waking */
  /** (beta 19) his age, for the chronotype's slow advance after 20 */
  age = 0;
  pressure(at: Date, S = this.s.S, caffeine = this.s.caffeine): number { return S - C_AMP * circ(at, this.s.phase) - mask(caffeine); }
  /** how sleepy he is right now (0–1): the pressure on a scale, plus grogginess after waking */
  sleepiness(at: Date): number { const inert = this.s.asleep ? this.inertiaIfWoken() : this.inertia(at); return r4(clamp((this.pressure(at) - SLEEPY0) / SLEEPY_SPAN + inert + this.debtLoad())); }
  /** what accumulated sleep debt adds to how sleepy he is (0–0.25) */
  debtLoad(): number { return Math.min(0.25, (this.s.debt || 0) * 0.025); } // (asleep: how he'd feel if he woke now)
  private inertiaIfWoken(): number { return clamp(0.1 + this.s.S * 0.6, 0, 0.6); }
  inertia(at: Date): number { if (!this.s.wokeAt || this.s.asleep) return 0; const m = (at.getTime() - Date.parse(this.s.wokeAt)) / 60000; return m < 0 ? 0 : this.s.inertia0 * Math.exp(-m / INERTIA_MIN); }
  alertness(at: Date): number { return r4(1 - this.sleepiness(at)); }

  goToBed(at: Date): void { if (!this.s.asleep && !this.s.bedAt) this.s.bedAt = at.toISOString(); }
  fallAsleep(at: Date): void { this.s.asleep = true; this.s.onsetAt = at.toISOString(); if (!this.s.bedAt) this.s.bedAt = at.toISOString(); }
  /** he wakes (on his own, or an alarm / an obligation got him up): the night is recorded, his clock entrains a little */
  wake(at: Date, alarm: boolean): Night | null {
    const was = this.s.asleep; this.s.asleep = false; const bed = this.s.bedAt; const onset = this.s.onsetAt; this.s.bedAt = null; this.s.onsetAt = null; this.s.wokeAt = at.toISOString();
    this.s.inertia0 = r4(clamp(this.inertiaIfWoken() + (alarm ? 0.08 : 0), 0, 0.6));
    if (!was || !onset) return null;
    const slept = (at.getTime() - Date.parse(onset)) / 3600e3; const oh = hourOf(new Date(onset)); const isNap = (oh >= 8 && oh < 19) || slept < 2.5;
    this.s.debt = r4(Math.max(0, Math.min(DEBT_MAX, (this.s.debt || 0) + (isNap ? -slept : NEED_H - slept)))); // (owed sleep: the night's shortfall, or what extra sleep paid back)
    if (oh >= 8 && oh < 19) { this.s.naps = [...(this.s.naps || []), { onset, wake: at.toISOString(), hours: Math.round(((at.getTime() - Date.parse(onset)) / 3600e3) * 100) / 100 }].slice(-30); return null; } // (daytime sleep is a nap: not a night, no entrainment)
    const hours = (at.getTime() - Date.parse(onset)) / 3600e3; if (hours < 2.5) { this.s.naps = [...(this.s.naps || []), { onset, wake: at.toISOString(), hours: Math.round(hours * 100) / 100 }].slice(-30); return null; } // (a nap: no night, no entrainment)
    const midMs = (Date.parse(onset) + at.getTime()) / 2; const mid = hourOf(new Date(midMs));
    // (entrainment: the alertness peak sits about 15 h after the middle of his sleep; it moves 15% of the way each night)
    let d = ((mid + 15) % 24) - this.s.phase; if (d > 12) d -= 24; if (d < -12) d += 24; const lightDelay = 0.25 * Math.min(1, (this.s.eveningLight || 0) / 180); this.s.eveningLight = 0; const agePull = this.age ? 0.03 * ((18.5 - Math.max(0, this.age - 20.5) * 0.1) - this.s.phase) : 0; /* (beta 19: the chronotype is latest around 20, then advances ~6 min a year: Roenneberg et al. 2004; a weak pull toward his age's set point, which his actual sleep can override) */ this.s.phase = r4(clamp(this.s.phase + 0.15 * d + lightDelay + agePull, 17.5, 22)); // (and the evening's light pushes it later)
    const n: Night = { date: local(new Date(Date.parse(onset) - 6 * 3600e3)).date, bed: bed || onset, onset, wake: at.toISOString(), hours: Math.round(hours * 100) / 100, latencyMin: bed ? Math.round((Date.parse(onset) - Date.parse(bed)) / 60000) : 0, sOnset: 0, sWake: this.s.S, alarm, midpoint: Math.round(mid * 100) / 100 };
    n.sOnset = r4(this.s.S / Math.exp(-hours / TAU_FALL));
    this.s.nights = [...this.s.nights, n].slice(-150); return n;
  }
  drink(mg: number): void { this.s.caffeine = r4(this.s.caffeine + mg); }
  /** minutes of screen light in the evening (after 9 pm), counted toward tonight's delay */
  light(minutes: number): void { this.s.eveningLight = Math.round((this.s.eveningLight || 0) + minutes); }

  /** if he went to bed now: when he'd fall asleep (searched ahead, his pressure rising), within 6 h */
  onsetIfBed(at: Date): Date | null {
    let S = this.s.S, caf = this.s.caffeine; for (let m = 0; m <= 360; m += 5) { const t = new Date(at.getTime() + m * 60000); if (S - C_AMP * circ(t, this.s.phase) - mask(caf) + this.debtLoad() * SLEEPY_SPAN >= UPPER - 0.06 + (this.s.heat || 0) * 0.1 + (this.s.stressArousal || 0) * 0.08) return t; S = Physiology.evolve(S, 5 / 60, false); caf *= Math.pow(0.5, 5 / 60 / CAF_HALF); }
    return null;
  }
  /** asleep: when he'd wake up on his own (the pressure down to the lower threshold), within 16 h */
  naturalWake(from: Date, minMin = 60): Date {
    let S = this.s.S; for (let m = 0; m <= 960; m += 5) { const t = new Date(from.getTime() + m * 60000); if (m >= minMin && S - C_AMP * circ(t, this.s.phase) <= LOWER - Math.min(0.06, (this.s.debt || 0) * 0.006) + (this.s.heat || 0) * 0.07) return t; /* (owed sleep: he sleeps longer when nothing wakes him) */ S = Physiology.evolve(S, 5 / 60, true); }
    return new Date(from.getTime() + 16 * 3600e3);
  }
  /** awake: when the sleepiness will reach `level` (searched ahead, up to 20 h) */
  sleepyAt(from: Date, level: number): Date | null {
    let S = this.s.S, caf = this.s.caffeine; for (let m = 15; m <= 1200; m += 15) { S = Physiology.evolve(S, 0.25, false); caf *= Math.pow(0.5, 0.25 / CAF_HALF); const t = new Date(from.getTime() + m * 60000); if ((S - C_AMP * circ(t, this.s.phase) - mask(caf) - SLEEPY0) / SLEEPY_SPAN >= level) return t; }
    return null;
  }
  view(at: Date): Record<string, unknown> {
    const last = this.s.nights.slice(-7); const avg = last.length ? Math.round((last.reduce((a, n) => a + n.hours, 0) / last.length) * 10) / 10 : null;
    return { debtH: r4(this.s.debt || 0), pressure: r4(this.s.S), circadian: r4(circ(at, this.s.phase)), peakAt: this.s.phase, sleepiness: this.sleepiness(at), caffeineMg: Math.round(this.s.caffeine), asleep: this.s.asleep, inBedSince: this.s.bedAt, avgSleep7: avg, nights: this.s.nights.slice(-7).reverse() };
  }
}
