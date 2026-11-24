/* Skills and attributes (Félix plan 8.3, W08): what people can do, growing with practice and fading slowly without it.
   Learning follows a power law (fast at first, then slower: diminishing returns) with plateaus (stretches where practice
   consolidates before the next gain), and skills change outcomes: how fast his project moves, how often ranked games go
   his way, whether he fixes the PC nobody else could. Per person: Félix's from his profile; the characters' are fixed
   for now (they change when the characters' practice is simulated). No model, deterministic. */
import { dice } from '../cognition/core/dice.ts';

export type SkillId = 'programming' | 'pc_repair' | 'rocket_league' | 'fitness' | 'cooking' | 'studying';
export interface Skill { level: number; practice: number; lastPractised: string | null; plateauUntil: number }
export interface SkillsState { v: 1; skills: Record<SkillId, Skill>; log: Array<{ at: string; skill: SkillId; from: number; to: number }> }

/** his starting levels (identity/profile.ts: second-year CS, works at a repair shop, RL Champion 2 duo, skips workouts) */
const START: Record<SkillId, number> = { programming: 0.48, pc_repair: 0.62, rocket_league: 0.7, fitness: 0.3, cooking: 0.2, studying: 0.4 };
/** which activity practises which skill, and how much an hour counts */
export const PRACTICE: Record<string, Array<[SkillId, number]>> = { project: [['programming', 1]], code: [['programming', 0.8]], shift: [['pc_repair', 1]], rocket_league: [['rocket_league', 1]], workout: [['fitness', 1]], study: [['studying', 1], ['programming', 0.2]], eat_home: [['cooking', 0.15]] };
/** the characters' (fixed for now) */
export const OTHERS: Record<string, Partial<Record<string, number>>> = { jay: { mechanics: 0.55, rocket_league: 0.72 }, noemie: { bass: 0.75, music_theory: 0.6 }, amira: { film_photography: 0.7, writing: 0.75 }, dad: { electrical: 0.92 }, mom: { physiotherapy: 0.88 }, chloe: { volleyball: 0.65 } };

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
export class Skills {
  s: SkillsState;
  constructor(s: SkillsState | null) { this.s = s && s.v === 1 ? s : { v: 1, skills: Object.fromEntries(Object.entries(START).map(([k, v]) => [k, { level: v, practice: 0, lastPractised: null, plateauUntil: 0 }])) as Record<SkillId, Skill>, log: [] }; }
  level(id: SkillId): number { return this.s.skills[id].level; }
  /** an hour or so of practice: the gain shrinks as he gets better (power law), and sometimes he plateaus a while */
  practise(activity: string, hours: number, at: Date, focus = 1): Array<{ skill: SkillId; from: number; to: number }> {
    const out: Array<{ skill: SkillId; from: number; to: number }> = [];
    for (const [id, w] of PRACTICE[activity] || []) {
      const k = this.s.skills[id]; k.practice = r3(k.practice + hours * w); k.lastPractised = at.toISOString();
      if (k.practice < k.plateauUntil) continue; // (a plateau: the practice counts, the level doesn't move yet)
      const gain = 0.012 * hours * w * focus * Math.pow(1 - k.level, 1.6); const from = k.level; k.level = r3(Math.min(0.98, k.level + gain));
      if (dice('plateau:' + id + ':' + Math.floor(k.practice)) < 0.08) k.plateauUntil = r3(k.practice + 3 + dice('plat-len:' + id + Math.floor(k.practice)) * 6);
      if (Math.floor(from * 50) !== Math.floor(k.level * 50)) { this.s.log = [...this.s.log, { at: at.toISOString(), skill: id, from, to: k.level }].slice(-60); out.push({ skill: id, from, to: k.level }); }
    }
    return out;
  }
  /** a day without practice: skills fade a little (slowly; well-learned ones fade slower) */
  fade(at: Date): void { for (const k of Object.values(this.s.skills)) if (k.lastPractised && at.getTime() - Date.parse(k.lastPractised) > 7 * 864e5) k.level = r3(Math.max(0.05, k.level - 0.0008 * (1 - k.level))); }
  view(): Record<string, { level: number; practice: number }> { return Object.fromEntries(Object.entries(this.s.skills).map(([k, v]) => [k, { level: v.level, practice: v.practice }])); }
}
