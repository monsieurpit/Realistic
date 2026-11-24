/* His night's sleep as sleep cycles (the dreaming system's clock). A typical young adult's night: cycles of about
   90 minutes (80–110), each ending in REM; REM is short early in the night (~10 min) and long toward morning (25–40 min),
   deep sleep (N3) the other way around. Dreams happen mostly in REM (long, vivid, bizarre), less in N2 (short,
   thought-like, mundane). Deterministic per night (the world's dice). This is a model of sleep, not a measurement. */
import { dice } from '../cognition/core/dice.ts';

export interface Stage { kind: 'N1' | 'N2' | 'N3' | 'REM'; start: number; end: number; cycle: number }
/** the stages of a night from sleep onset (ms) to waking (ms) */
export function stages(onset: number, waking: number, key: string): Stage[] {
  const out: Stage[] = []; let t = onset; let cycle = 1;
  while (t < waking - 15 * 60000) {
    const len = (80 + dice(key + ':len:' + cycle) * 30) * 60000;
    const rem = Math.min(40, 8 + (cycle - 1) * 7 + dice(key + ':rem:' + cycle) * 6) * 60000; // (REM grows through the night)
    const deep = Math.max(0, (35 - (cycle - 1) * 10) * 60000); // (N3: mostly early)
    const n1 = cycle === 1 ? 7 * 60000 : 3 * 60000; const n2 = Math.max(10 * 60000, len - rem - deep - n1);
    for (const [kind, d] of [['N1', n1], ['N2', n2], ['N3', deep], ['REM', rem]] as Array<[Stage['kind'], number]>) {
      if (d <= 0) continue; const end = Math.min(waking, t + d); if (end > t) out.push({ kind, start: t, end, cycle }); t = end; if (t >= waking) break;
    }
    cycle++;
  }
  return out;
}
/** what stage he was in at a moment (waking out of REM is when dreams are remembered) */
export function stageAt(st: Stage[], at: number): Stage | null { return st.find((s) => at >= s.start && at < s.end) || (st.length && at >= st[st.length - 1].end ? st[st.length - 1] : null); }
