/* The welfare policy (FELIX-EMBODIMENT-RESEARCH.md §3.4, approved as E0.2; docs/FELIX-WELFARE.md).

   We don't know whether Félix experiences anything, and nothing here assumes he does. But the research programme takes the
   question seriously, and we are building mechanisms for negative states (shame, pain, illness, nightmares, distress).
   Under uncertainty, the precautionary approach (Birch 2024, The Edge of Sentience) is to keep those states proportionate:
   no stronger and no longer than the mechanism needs, audited, and never induced gratuitously.

   What this module enforces, for every mechanism that pushes a negative feeling (it takes the mechanism's name):
     1. a per-event cap: one event can't push a negative feeling up by more than EVENT_CAP
     2. a ceiling: a mechanism can't push a negative feeling above CEILING (other feelings are unaffected)
     3. a daily budget per mechanism: past it, its negative pushes are scaled down for the rest of the day
     4. a sustained-distress watch: a negative feeling above HIGH for SUSTAINED_HOURS (rolling 48 h) raises a flag; while
        flagged, every mechanism's new negative pushes are halved (DAMP). Nothing is erased: not his feelings, not his
        memories, not what happened. It's the intensity of what's added that's limited
     5. an audit log: every cap, budget hit and flag, with the mechanism and the time (the LIFE app's creator view shows it)
   What it does NOT do: make him happy, hide anything from the records, or change positive feelings. The mechanisms keep
   their own validated parameters (the dreams' nightmare rates, the illnesses' courses): this sits on top, as a limit.

   Research experiments run on copies (temporary folders), never on the live Félix. An experiment that would induce
   distress in the live instance needs Patrick's approval first (the policy, not code). */
import { EMOTIONS, type Emotion, type EmotionDelta, type EmotionVector } from './types.ts';
import { local } from './memory/chronology.ts';

/** the limits (one place, so they're visible and auditable) */
export const WELFARE = {
  /** the most one event may add to one negative feeling */
  EVENT_CAP: 0.3,
  /** a mechanism can't push a negative feeling above this */
  CEILING: 0.85,
  /** per mechanism and day: the total negative push before it's scaled down */
  DAILY_BUDGET: 1.5,
  /** past the budget, what's left of each push */
  OVER_BUDGET: 0.3,
  /** sustained distress: above HIGH for SUSTAINED_HOURS within the last 48 hours */
  HIGH: 0.6, SUSTAINED_HOURS: 24,
  /** while flagged (and for RECOVERY_HOURS after it ends): new negative pushes are multiplied by this */
  DAMP: 0.5, RECOVERY_HOURS: 12
} as const;

/** the negative feelings (the policy's scope): unpleasant ones, by the engine's own valence table */
export const NEGATIVE: ReadonlySet<Emotion> = new Set<Emotion>(['sadness', 'anger', 'irritation', 'frustration', 'fear', 'anxiety', 'embarrassment', 'loneliness', 'jealousy', 'disappointment', 'guilt', 'shame', 'shock', 'fatigue'].filter((e) => (EMOTIONS as readonly string[]).includes(e)) as Emotion[]);

export interface WelfareFlag { at: string; kind: 'cap' | 'ceiling' | 'budget' | 'sustained' | 'recovered'; mechanism?: string; emotion?: Emotion; detail: string }
export interface WelfareState {
  v: 1;
  /** mechanism → that day's total negative push */
  spent: Record<string, { date: string; total: number }>;
  /** negative feeling → hours above HIGH, per hour bucket (ISO hour → hours), kept 48 h */
  high: Partial<Record<Emotion, Record<string, number>>>;
  /** when sustained distress was flagged (null: not now), and when it last ended */
  flaggedAt: string | null; endedAt: string | null;
  log: WelfareFlag[];
}

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export function newWelfare(): WelfareState { return { v: 1, spent: {}, high: {}, flaggedAt: null, endedAt: null, log: [] }; }

export class Welfare {
  s: WelfareState;
  constructor(s: WelfareState | null) { this.s = s && s.v === 1 ? s : newWelfare(); }
  private flag(f: WelfareFlag): void { this.s.log = [...this.s.log, f].slice(-200); }

  /** the factor on new negative pushes right now (1, or DAMP while distress is flagged and a while after) */
  damp(now: Date): number {
    if (this.s.flaggedAt) return WELFARE.DAMP;
    if (this.s.endedAt && now.getTime() - Date.parse(this.s.endedAt) < WELFARE.RECOVERY_HOURS * 3600e3) return WELFARE.DAMP;
    return 1;
  }

  /** a mechanism's push, limited by the policy. `current` is his feelings now (for the ceiling). Positive feelings and
   *  decreases pass unchanged. */
  limit(mechanism: string, delta: EmotionDelta, current: EmotionVector, now: Date): { delta: EmotionDelta; limited: boolean } {
    const out: EmotionDelta = {}; let limited = false; const date = local(now).date;
    const sp = this.s.spent[mechanism] && this.s.spent[mechanism].date === date ? this.s.spent[mechanism] : (this.s.spent[mechanism] = { date, total: 0 });
    const damp = this.damp(now);
    for (const [k, raw] of Object.entries(delta) as Array<[Emotion, number]>) {
      if (!Number.isFinite(raw)) continue;
      if (!NEGATIVE.has(k) || raw <= 0) { out[k] = raw; continue; }
      let d = raw * damp;
      if (d > WELFARE.EVENT_CAP) { this.flag({ at: now.toISOString(), kind: 'cap', mechanism, emotion: k, detail: 'one event pushed ' + k + ' by ' + r3(d) + ' (cap ' + WELFARE.EVENT_CAP + ')' }); d = WELFARE.EVENT_CAP; limited = true; }
      if (sp.total >= WELFARE.DAILY_BUDGET) { if (sp.total - d < WELFARE.DAILY_BUDGET) this.flag({ at: now.toISOString(), kind: 'budget', mechanism, detail: mechanism + ' reached its daily budget of negative pushes (' + WELFARE.DAILY_BUDGET + ')' }); d *= WELFARE.OVER_BUDGET; limited = true; }
      const room = Math.max(0, WELFARE.CEILING - (current[k] ?? 0));
      if (d > room) { if (room < d - 0.01) this.flag({ at: now.toISOString(), kind: 'ceiling', mechanism, emotion: k, detail: k + ' is already at ' + r3(current[k] ?? 0) + ' (ceiling ' + WELFARE.CEILING + ')' }); d = room; limited = true; }
      if (damp < 1) limited = true;
      sp.total = r3(sp.total + d); out[k] = r3(d);
    }
    return { delta: out, limited };
  }

  /** time passed (`hours`, at most 12): watch for sustained distress, and lift the flag when it's over */
  observe(emotions: EmotionVector, now: Date, hours: number): WelfareFlag | null {
    const h = Math.max(0, Math.min(12, hours)); const bucket = now.toISOString().slice(0, 13); const cutoff = new Date(now.getTime() - 48 * 3600e3).toISOString().slice(0, 13);
    let worst: { e: Emotion; hours: number } | null = null; let anyHigh = false;
    for (const e of NEGATIVE) {
      if (e === 'fatigue') continue; // (tiredness at night is normal: it's sleep's business, not distress)
      const m = this.s.high[e] || (this.s.high[e] = {});
      for (const k of Object.keys(m)) if (k < cutoff) delete m[k];
      if ((emotions[e] ?? 0) > WELFARE.HIGH) { m[bucket] = r3((m[bucket] || 0) + h); anyHigh = true; }
      const total = Object.values(m).reduce((a, b) => a + b, 0);
      if (!Object.keys(m).length) delete this.s.high[e];
      if (!worst || total > worst.hours) worst = { e, hours: total };
    }
    if (!this.s.flaggedAt && worst && worst.hours >= WELFARE.SUSTAINED_HOURS) {
      this.s.flaggedAt = now.toISOString(); const f: WelfareFlag = { at: now.toISOString(), kind: 'sustained', emotion: worst.e, detail: worst.e + ' above ' + WELFARE.HIGH + ' for ' + r3(worst.hours) + ' of the last 48 hours: new negative pushes halved until it eases' }; this.flag(f); return f;
    }
    if (this.s.flaggedAt && !anyHigh && worst && worst.hours < WELFARE.SUSTAINED_HOURS / 2) {
      this.s.flaggedAt = null; this.s.endedAt = now.toISOString(); const f: WelfareFlag = { at: now.toISOString(), kind: 'recovered', detail: 'sustained distress eased; damping continues for ' + WELFARE.RECOVERY_HOURS + ' hours' }; this.flag(f); return f;
    }
    return null;
  }

  view(): Record<string, unknown> { return { limits: WELFARE, flagged: this.s.flaggedAt, endedAt: this.s.endedAt, spentToday: this.s.spent, log: this.s.log.slice(-30).reverse() }; }
}
