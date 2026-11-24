/* E1: baselines of his life as it is (FELIX-EMBODIMENT-RESEARCH.md §12 E1; docs/research/E1-BASELINES.md).

   A short simulated stretch of his life on a temporary copy (rules only, no model, never the live Félix), then measures
   taken from the records alone:
     variety       distinct activities a day, entropy of what he does, how alike consecutive days and same weekdays are,
                   how much of his time the top three activities take, new-to-the-week activities
     causes        the share of his choices with a recorded reason (an obligation, a plan, an impulse, a named pull), the
                   share decided by score alone (needs, preferences: traceable in principle, but no reason recorded), and
                   the share with nothing
     off-task      in task activities (class, study, his project, a shift, a workout), the share of his core's cycles won
                   by something else (Killingsworth & Gilbert 2010: 46.9 % of samples, at least 30 % in every activity)
     latency       how long after a class or a shift could start he's actually there, and after a plan's time he does it
                   (the 45-minute clock's delay, which E2 removes)
     couplings     how last night's sleep goes with the next day (mood, self-control, off-task): the body → cognition
                   couplings as they are now
     cost          decision points and core cycles per simulated day, milliseconds per simulated day
   The same function measures the event-driven LIFE (E2) for the comparison. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { local } from '../memory/chronology.ts';
import { ACTIVITIES } from './world.ts';

export interface BaselineReport {
  clock: string; days: number; start: string;
  variety: { distinctPerDay: number; entropyBits: number; consecutiveSimilarity: number; weekdaySimilarity: number | null; top3Share: number; noveltyDays: number; top: Array<[string, number]> };
  causes: { decisions: number; withReason: number; scoreOnly: number; none: number; reasons: Array<[string, number]> };
  offTask: { cycles: number; share: number | null; byActivity: Record<string, { n: number; off: number }> };
  latency: { obligations: Array<{ activity: string; date: string; lateMin: number }>; meanObligationMin: number | null; plans: Array<{ text: string; lateMin: number | null }> };
  couplings: Array<{ date: string; sleep: number | null; valence: number; control: number; offTask: number | null }>;
  sleepCorrelations: { valence: number | null; control: number | null; offTask: number | null; n: number };
  cost: { decisionsPerDay: number; cyclesPerDay: number; msPerDay: number };
}

const TASK_TOPICS: Record<string, string[]> = { classes: ['school'], study: ['school'], project: ['school'], code: ['school', 'self'], shift: ['work'], workout: ['training', 'body'] };
const r2 = (n: number): number => Math.round(n * 100) / 100;
const corr = (a: number[], b: number[]): number | null => { const n = a.length; if (n < 4) return null; const ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let s = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { s += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sa && sb ? r2(s / Math.sqrt(sa * sb)) : null; };

/** run `days` simulated days from `start` (rules only) on a temporary copy, and measure */
export async function baseline(o: { days?: number; start?: string; clock?: 'scenes' | 'events' } = {}): Promise<BaselineReport> {
  const days = o.days ?? 14; const start = o.start ?? '2026-11-30T05:00:00Z';
  const { Life } = await import('./engine.ts'); const { FeelingsStore } = await import('../emotion/state.ts'); const { MemoryStore } = await import('../memory/store.ts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-baseline-')); const store = new MemoryStore(dir); const feelings = new FeelingsStore(dir);
  const life = new Life(dir, { feelings, store, chat: () => { throw new Error('no model in a baseline'); }, weather: () => null, worldMind: 'rules', clock: o.clock } as never);
  const samples: BaselineReport['couplings'] = [];
  const t0 = Date.now();
  try {
    life.state.lastSceneAt = start; life.state.updatedAt = start;
    const s0 = Date.parse(start);
    for (let t = s0 + 3 * 3600e3; t <= s0 + days * 864e5; t += 3 * 3600e3) {
      await life.run(new Date(t), false);
      if (local(new Date(t)).h === 12 || (local(new Date(t)).h > 11 && local(new Date(t)).h < 15 && !samples.some((x) => x.date === local(new Date(t)).date))) {
        const d = local(new Date(t)).date; if (!samples.some((x) => x.date === d)) samples.push({ date: d, sleep: life.lastSleep, valence: r2(feelings.state.mood.valence), control: r2(life.mind.s.control), offTask: null });
      }
    }
    const ms = Date.now() - t0;
    const actions = life.db.actions(100000).reverse(); const fromIso = new Date(s0).toISOString();
    const acts = actions.filter((a) => a.at >= fromIso);
    // variety, per local day (5 am to 5 am: his day)
    const dayOf = (iso: string): string => local(new Date(Date.parse(iso) - 5 * 3600e3)).date;
    const byDay = new Map<string, string[]>(); for (const a of acts) { const d = dayOf(a.at); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d)!.push(a.chosen); }
    const dayList = [...byDay.keys()].sort(); const counts = new Map<string, number>(); for (const a of acts) counts.set(a.chosen, (counts.get(a.chosen) || 0) + 1);
    const total = acts.length || 1; let H = 0; for (const c of counts.values()) { const p = c / total; H -= p * Math.log2(p); }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]); const top3 = top.slice(0, 3).reduce((s, x) => s + x[1], 0) / total;
    // similarity: the activity at each hour slot (what he was doing at 8, 9, … 23), consecutive days and same weekday
    const slots = (d: string): Array<string | null> => { const out: Array<string | null> = []; for (let h = 7; h <= 23; h++) { const at = acts.filter((a) => dayOf(a.at) === d && (local(new Date(a.at)).h + 19) % 24 <= h - 5).pop(); /* (hours counted from 5 am: after midnight is the end of his day, not its start) */ out.push(at ? at.chosen : null); } return out; };
    const sim = (a: string, b: string): number => { const x = slots(a), y = slots(b); let same = 0, n = 0; for (let i = 0; i < x.length; i++) if (x[i] && y[i]) { n++; if (x[i] === y[i]) same++; } return n ? same / n : 0; };
    const cons: number[] = []; for (let i = 1; i < dayList.length; i++) cons.push(sim(dayList[i - 1], dayList[i]));
    const wk: number[] = []; for (let i = 7; i < dayList.length; i++) wk.push(sim(dayList[i - 7], dayList[i]));
    let novel = 0; for (let i = 1; i < dayList.length; i++) { const before = new Set(dayList.slice(Math.max(0, i - 7), i).flatMap((d) => byDay.get(d)!)); if (byDay.get(dayList[i])!.some((x) => !before.has(x))) novel++; }
    // causes
    const reasons = new Map<string, number>(); let withReason = 0, scoreOnly = 0, none = 0;
    for (const a of acts) {
      const c = (a.options || []).find((x) => x.id === a.chosen); const why = c && c.why ? c.why : [];
      const noteReason = /^an obligation|^impulse|^Jay said no|^accepted/.test(a.note) ? a.note.split(/[ (:]/)[0] : '';
      if (why.length || noteReason) { withReason++; for (const w of (why.length ? why : [noteReason])) reasons.set(w.replace(/\d+/g, '#'), (reasons.get(w.replace(/\d+/g, '#')) || 0) + 1); }
      else if (c) scoreOnly++; else none++;
    }
    // off-task: his core's cycles during task activities (the activity in force at the cycle)
    type Cyc = { at: string; iterations: Array<{ winner: { topic: string; kind: string } | null }> };
    const cycles = life.db.cycles<Cyc>(100000, fromIso).reverse(); const by: Record<string, { n: number; off: number }> = {}; const offByDay = new Map<string, { n: number; off: number }>();
    for (const c of cycles) {
      const act = acts.filter((a) => a.at <= c.at).pop(); if (!act || !TASK_TOPICS[act.chosen]) continue;
      const w = c.iterations.find((i) => i.winner)?.winner; if (!w) continue;
      const off = !TASK_TOPICS[act.chosen].includes(w.topic) && !(w.kind === 'activity' && w.topic === 'day');
      const b = by[act.chosen] || (by[act.chosen] = { n: 0, off: 0 }); b.n++; if (off) b.off++;
      const d = dayOf(c.at); const x = offByDay.get(d) || { n: 0, off: 0 }; x.n++; if (off) x.off++; offByDay.set(d, x);
    }
    const nOff = Object.values(by).reduce((s, b) => s + b.n, 0), kOff = Object.values(by).reduce((s, b) => s + b.off, 0);
    for (const s of samples) { const x = offByDay.get(s.date); s.offTask = x && x.n ? r2(x.off / x.n) : null; }
    // latency: obligations (the first minute it could start vs when he got there), plans
    const obligations: BaselineReport['latency']['obligations'] = [];
    for (const d of dayList) for (const id of ['classes', 'shift']) {
      const A = ACTIVITIES.find((x) => x.id === id)!; if (!A.when) continue;
      const noon = new Date(d + 'T17:00:00Z'); const wd = local(noon).wd; let first: number | null = null;
      for (let m = 5 * 60; m < 24 * 60; m += 5) if (A.when(wd, m, d)) { first = m; break; }
      if (first === null) continue;
      const got = acts.find((a) => dayOf(a.at) === d && a.chosen === id); if (!got) continue;
      const L = local(new Date(got.at)); obligations.push({ activity: id, date: d, lateMin: L.h * 60 + L.min - first });
    }
    const plans = life.commitments.s.items.filter((c) => c.minute !== null && c.activity).slice(0, 20).map((c) => { const done = acts.find((a) => a.chosen === c.activity && dayOf(a.at) === c.date); if (!done) return { text: c.text, lateMin: null }; const L = local(new Date(done.at)); return { text: c.text, lateMin: L.h * 60 + L.min - (c.minute as number) }; });
    const withSleep = samples.filter((s) => s.sleep !== null);
    return {
      clock: o.clock || 'default', days, start,
      variety: { distinctPerDay: r2(dayList.reduce((s, d) => s + new Set(byDay.get(d)).size, 0) / Math.max(1, dayList.length)), entropyBits: r2(H), consecutiveSimilarity: r2(cons.reduce((a, b) => a + b, 0) / Math.max(1, cons.length)), weekdaySimilarity: wk.length ? r2(wk.reduce((a, b) => a + b, 0) / wk.length) : null, top3Share: r2(top3), noveltyDays: novel, top: top.slice(0, 8) },
      causes: { decisions: acts.length, withReason, scoreOnly, none, reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12) },
      offTask: { cycles: nOff, share: nOff ? r2(kOff / nOff) : null, byActivity: by },
      latency: { obligations, meanObligationMin: obligations.length ? r2(obligations.reduce((s, x) => s + x.lateMin, 0) / obligations.length) : null, plans },
      couplings: samples,
      sleepCorrelations: { valence: corr(withSleep.map((s) => s.sleep!), withSleep.map((s) => s.valence)), control: corr(withSleep.map((s) => s.sleep!), withSleep.map((s) => s.control)), offTask: corr(withSleep.filter((s) => s.offTask !== null).map((s) => s.sleep!), withSleep.filter((s) => s.offTask !== null).map((s) => s.offTask!)), n: withSleep.length },
      cost: { decisionsPerDay: r2(acts.length / days), cyclesPerDay: r2(cycles.length / days), msPerDay: r2(ms / days) }
    };
  } finally { life.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ } }
}
