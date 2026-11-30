/* His night's sleep as sleep cycles (the dreaming system's clock). A typical young adult's night: cycles of about
   90 minutes (80–110), each ending in REM; REM is short early in the night (~10 min) and long toward morning (25–40 min),
   deep sleep (N3) the other way around. Dreams happen mostly in REM (long, vivid, bizarre), less in N2 (short,
   thought-like, mundane). Deterministic per night (the world's dice). This is a model of sleep, not a measurement. */
import { dice } from '../cognition/core/dice.ts';

export interface Stage { kind: 'N1' | 'N2' | 'N3' | 'REM'; start: number; end: number; cycle: number }
/** the stages of a night from sleep onset (ms) to waking (ms) */
/** `sOnset` (Phase 2): his sleep pressure when he fell asleep (life/physiology.ts). Deep sleep then follows the pressure as it
 *  drains (slow-wave activity is what Process S indexes [Borbély 1982]): more of it after a long day awake (the rebound),
 *  less late in the night. Without it, the fixed profile below (35, 25, 15, 5 minutes) */
export function stages(onset: number, waking: number, key: string, sOnset?: number): Stage[] {
  const out: Stage[] = []; let t = onset; let cycle = 1;
  while (t < waking - 15 * 60000) {
    const len = (80 + dice(key + ':len:' + cycle) * 30) * 60000;
    const rem = Math.min(40, 8 + (cycle - 1) * 7 + dice(key + ':rem:' + cycle) * 6) * 60000; // (REM grows through the night)
    const deep = sOnset !== undefined ? Math.max(0, 75 * (sOnset * Math.exp(-(t - onset) / (4.2 * 3600e3)) - 0.15)) * 60000 : Math.max(0, (35 - (cycle - 1) * 10) * 60000); // (N3: mostly early; with the physiology, set by the pressure left)
    const n1 = cycle === 1 ? 7 * 60000 : 3 * 60000; const n2 = Math.max(10 * 60000, len - rem - deep - n1);
    // (Phase 2: deep sleep comes soon after N2 begins, then N2 returns before REM; it was all N2 first, which pushed N3 late)
    const n2a = deep > 0 ? Math.min(n2, 12 * 60000) : n2, n2b = n2 - n2a;
    for (const [kind, d] of [['N1', n1], ['N2', n2a], ['N3', deep], ['N2', n2b], ['REM', rem]] as Array<[Stage['kind'], number]>) {
      if (d <= 0) continue; const end = Math.min(waking, t + d); if (end > t) out.push({ kind, start: t, end, cycle }); t = end; if (t >= waking) break;
    }
    cycle++;
  }
  return out;
}
/** what stage he was in at a moment (waking out of REM is when dreams are remembered) */
export function stageAt(st: Stage[], at: number): Stage | null { return st.find((s) => at >= s.start && at < s.end) || (st.length && at >= st[st.length - 1].end ? st[st.length - 1] : null); }
