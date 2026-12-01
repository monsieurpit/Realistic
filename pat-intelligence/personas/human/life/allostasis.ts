/* The rest of his body's regulation (roadmap §59, Part V; PatOS 4.6.0 beta 12; docs/FELIX-BODY.md §11;
   FELIX-EMBODIMENT-RESEARCH §5.2 items 2, 4, 5, 6). The L1 "allostatic body": a few coupled variables with their own
   dynamics, which talk to his mind only through interoceptive signals (life/interoception.ts), global modulators
   (life/modulators.ts) and his drives (life/engine.ts › options). A computational analogue, not physiology.

     stress hormone  a cortisol-like level = a daily rhythm + an acute part + a slow load.
                     · rhythm: high in the morning, with an extra rise in the first ~45 min after waking (the cortisol
                       awakening response: Clow et al. 2010), falling through the day to a low around midnight
                     · acute: driven by threat (anxiety, fear, pain, being sick); it clears with a half-life of about an
                       hour (plasma cortisol: ~60–90 min)
                     · load: builds slowly while the acute part stays up day after day, and clears with sleep: allostatic
                       load (McEwen 1998; Sterling 2012). It raises his body's strain (illness risk: life/body.ts) and
                       makes it harder to fall asleep
     heart, breath   heart rate and breathing rate from what he's doing (metabolic rate), arousal (anxiety, the acute
                     hormone), heat, fever, alcohol, asleep or awake; resting rate lower when he's fitter. Heart-rate
                     variability (RMSSD) as the parasympathetic side: lower with stress, short sleep, alcohol, illness
                     (Thayer et al. 2012; typical young-adult values ~40–60 ms)
     water           a deficit in litres: about 2.5 L a day lost awake at rest, less asleep, more sweating (effort, heat);
                     food and drinks put it back. Thirst starts around 1% of body mass (~0.7 L for him); past ~1.4% he
                     gets a headache, more tired and more irritable (mild dehydration in young adults: Ganio et al.
                     2011; Armstrong et al. 2012), effects that are real but small
     stomach         (digestive) a meal fills it, and it empties with a half-life of about 1.5 h (gastric emptying of
                     a mixed meal: roughly 1–2 h, e.g. Camilleri 2006). Full, more food doesn't appeal and neither does a
                     workout; it's a separate signal from the hunger need (satiation vs hunger)
     habituation     the same kind of stressor, repeated, jolts the stress hormone less each time (HPA habituation to
                     repeated homotypic stressors: Grissom & Bhatnagar 2009): the 5th interview isn't the 1st
     sickness        an inflammation-like signal while he's sick (not for a sprain): sickness behaviour, i.e. less
                     pleasure from things, less wanting company, more sleep (Dantzer et al. 2008)
   Magnitudes are this model's, shaped to the direction and rough size of the findings. Deterministic. */
export interface AlloState { v: 1; /** (§59 digestive) stomach content 0–1, emptying with a ~1.5 h half-life */ gut?: number; /** (§61 changes over time) recent stressors by kind, for habituation */ seen?: Record<string, string[]>; acute: number; load: number; deficit: number; hr: number; rr: number; hrv: number; lastAt: string | null; lastDrink: string | null; drinks: number; samples: Array<{ at: string; cortisol: number; hr: number; deficit: number; hrv: number }> }
export interface AlloInput { awake: boolean; wokeAt: string | null; met: number; anxiety: number; fear: number; pain: number; illness: number; inflammatory: boolean; heat: number; fitness: number; alcohol: boolean; debtH: number }
const clamp = (n: number, a = 0, b = 1): number => (n < a ? a : n > b ? b : n);
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export const ACUTE_HALF_H = 1.1, THIRST_L = 0.7, HEADACHE_L = 1.0;

/** the daily rhythm of the stress hormone (0–1): the waking rise, then a fall to a midnight low */
export function rhythm(hour: number, sinceWakeH: number | null): number {
  const hh = ((hour % 24) + 24) % 24; const diurnal = 0.25 * (hh >= 8 ? 1 - (hh - 8) / 16 : hh >= 2 ? (hh - 2) / 6 : 0); /* (rising from the small hours to a morning peak, then a long decline to midnight) */ const car = sinceWakeH !== null && sinceWakeH >= 0 && sinceWakeH < 3 ? 0.3 * Math.exp(-((sinceWakeH - 0.6) ** 2) / (2 * 0.35 ** 2)) : 0;
  return r3(0.12 + diurnal + car);
}

export class Allostasis {
  s: AlloState;
  constructor(s: AlloState | null) { this.s = s && s.v === 1 ? s : { v: 1, acute: 0.05, load: 0.15, deficit: 0.2, hr: 68, rr: 14, hrv: 50, lastAt: null, lastDrink: null, drinks: 0, samples: [] }; }
  /** the stress hormone now (0–1+): rhythm + acute */
  cortisol(at: Date, hour: number, wokeAt: string | null): number { const since = wokeAt ? (at.getTime() - Date.parse(wokeAt)) / 3600e3 : null; return r3(rhythm(hour, since) + this.s.acute); }
  /** how thirsty his body is (0–1): starts around 1% of body mass */
  thirst(): number { return r3(clamp((this.s.deficit - THIRST_L * 0.6) / 1.1)); }
  /** a dehydration headache (0–1), and how much it drags him (fatigue, irritability) */
  dehydration(): number { return r3(clamp((this.s.deficit - HEADACHE_L) / 1.2)); }
  /** sickness behaviour (0–1): an inflammation-like signal while he's ill */
  sickness(o: { illness: number; inflammatory: boolean }): number { return o.inflammatory ? r3(clamp(o.illness * 1.2)) : 0; }

  /** time passes */
  pass(at: Date, hour: number, o: AlloInput): void {
    const h = this.s.lastAt ? Math.min(12, Math.max(0, (at.getTime() - Date.parse(this.s.lastAt)) / 3600e3)) : 0; this.s.lastAt = at.toISOString(); if (!h) return;
    // acute: first order, toward what the threat drives, clearing with its half-life
    const drive = clamp(Math.max(0, o.anxiety - 0.3) * 0.9 + o.fear * 0.8 + o.pain * 0.4 + o.illness * 0.3 + (o.awake ? 0 : -0.05));
    const tau = ACUTE_HALF_H / Math.LN2; const k = 1 - Math.exp(-h / tau); this.s.acute = r3(clamp(this.s.acute + (drive * 0.6 - this.s.acute) * k));
    // load: builds while the acute part stays up, clears with sleep
    this.s.load = r3(clamp(this.s.load + (this.s.acute > 0.15 ? (this.s.acute - 0.15) * 0.03 * h : 0) - (o.awake ? 0.0015 : 0.008) * h));
    // water: losses (insensible, sweat), not intake (drink(), ate())
    this.s.gut = r3(Math.max(0, (this.s.gut || 0) * Math.pow(0.5, h / 1.5)));
    const sweat = Math.max(0, o.met - 1.6) * 0.22 + Math.max(0, o.heat - 0.4) * 0.18; this.s.deficit = r3(clamp(this.s.deficit + ((o.awake ? 0.1 : 0.04) + sweat) * h, 0, 4));
    // heart and breath: what they'd be now (they settle within minutes: at this resolution, now)
    const rest = 74 - o.fitness * 18; const arousal = Math.max(0, o.anxiety - 0.2) * 14 + this.s.acute * 12 + o.fear * 15;
    this.s.hr = Math.round(clamp(rest + (o.awake ? 0 : -9) + Math.max(0, o.met - 1) * 24 + arousal + Math.max(0, o.heat - 0.5) * 10 + o.illness * 14 + (o.alcohol ? 8 : 0) + Math.min(10, this.dehydration() * 12), 42, 190));
    this.s.rr = Math.round(clamp(14 + (o.awake ? 0 : -2) + Math.max(0, o.met - 1) * 4 + Math.max(0, o.anxiety - 0.3) * 6 + o.illness * 4, 8, 40));
    this.s.hrv = Math.round(clamp(48 + o.fitness * 15 + (o.awake ? 0 : 14) - o.anxiety * 14 - this.s.acute * 12 - this.s.load * 10 - Math.min(12, o.debtH * 1.5) - (o.alcohol ? 15 : 0) - o.illness * 18, 8, 110));
    this.s.samples = [...this.s.samples, { at: at.toISOString(), cortisol: this.cortisol(at, hour, o.wokeAt), hr: this.s.hr, deficit: this.s.deficit, hrv: this.s.hrv }].slice(-96);
  }
  /** he drinks (water, a coffee, a beer: litres of water it puts back) */
  drink(at: Date, litres: number): void { this.s.deficit = r3(Math.max(0, this.s.deficit - litres)); this.s.lastDrink = at.toISOString(); this.s.drinks++; }
  /** a meal carries water too (food and what he drinks with it) */
  ate(at: Date, size = 0.6): void { this.drink(at, 0.35); this.s.gut = r3(Math.min(1, (this.s.gut || 0) + size)); }
  /** how full his stomach is (0–1) */
  full(): number { return this.s.gut || 0; }
  /** a scare, a fright, a fight: the acute part jumps (and then clears on its own) */
  jolt(size: number, kind = 'other', at = new Date()): number {
    const seen = this.s.seen || (this.s.seen = {}); const recent = (seen[kind] || []).filter((x) => at.getTime() - Date.parse(x) < 60 * 864e5); const eff = r3(size / (1 + 0.3 * recent.length)); // (habituation: the same kind of stressor within two months counts less each time)
    seen[kind] = [...recent, at.toISOString()].slice(-10); this.s.acute = r3(clamp(this.s.acute + eff)); return eff;
  }
  view(at: Date, hour: number, wokeAt: string | null): Record<string, unknown> {
    return { cortisol: this.cortisol(at, hour, wokeAt), acute: this.s.acute, load: this.s.load, heartRate: this.s.hr, breathing: this.s.rr, hrv: this.s.hrv, waterDeficitL: this.s.deficit, thirst: this.thirst(), stomach: this.full(), headache: this.dehydration(), drinksToday: this.s.drinks, samples: this.s.samples.slice(-24) };
  }
}
