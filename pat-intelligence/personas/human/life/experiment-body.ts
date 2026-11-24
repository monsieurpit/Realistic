/* Experiment W (Félix plan 8.5): his body and skills over four months (rules only, one copy at a time).
     illness   how often, which kinds, how long; what it changes (energy, class, his shifts: called in sick, not broken).
               Benchmark: adults average about 2–3 colds a year (CDC), so a third of a year should hold about one, and
               none is also plausible
     patterns  what he notices about his body from his own record
     skills    growth with practice (fast then slower, plateaus), and an effect: two copies whose only difference is his
               programming skill (0.3 vs 0.8) — how fast does his project move? */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FeelingsStore } from '../emotion/state.ts';
import { MemoryStore } from '../memory/store.ts';
import { Life } from './engine.ts';
import type { Result } from '../cognition/core/experiments.ts';

async function run(days: number, programming?: number): Promise<{ life: Life; dir: string }> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-exp-w-')); const l = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  if (programming !== undefined) l.skills.s.skills.programming.level = programming;
  l.state.lastSceneAt = '2026-11-02T05:00:00Z'; l.state.updatedAt = l.state.lastSceneAt;
  let t = Date.parse(l.state.lastSceneAt); const end = t + days * 864e5; while (t < end) { t += 12 * 3600e3; await l.run(new Date(t), false); }
  return { life: l, dir };
}

export async function experimentW(): Promise<Result> {
  const { life: l } = await run(120);
  let data: Record<string, unknown>; let supports = false; let reading = '';
  try {
    const evs = l.db.events('2026-11-01', '2027-04-01', 200000);
    const ill = [...l.body.s.history, ...(l.body.s.illness ? [{ kind: l.body.s.illness.kind, since: l.body.s.illness.since, until: l.body.s.illness.until }] : [])];
    const sickIn = (iso: string): boolean => ill.some((x) => iso >= x.since && iso < x.until);
    const classSick = evs.filter((e) => e.kind === 'activity' && e.activity === 'classes' && sickIn(e.at)).length, classAll = evs.filter((e) => e.kind === 'activity' && e.activity === 'classes').length;
    const calledIn = l.commitments.s.items.filter((c) => c.status === 'cancelled' && /sick/.test(c.why || '')).length; const brokenWhileSick = l.commitments.s.items.filter((c) => c.status === 'broken' && c.resolvedAt && sickIn(c.resolvedAt) && c.kind === 'obligation').length;
    const skills = l.skills.s.log; const insights = Object.values(l.body.s.noticed).map((n) => n.text);
    data = { illnesses: ill.map((x) => ({ kind: x.kind, days: Math.round((Date.parse(x.until) - Date.parse(x.since)) / 864e5) })), classesWhileSick: classSick, classes: classAll, calledInSick: calledIn, obligationsBrokenWhileSick: brokenWhileSick, skills: l.skills.view(), skillSteps: skills.length, insights };
    // the skill effect: the same months with his programming at 0.3 and at 0.8 (only that differs)
    const a = await run(25, 0.3), b = await run(25, 0.8);
    const progress = (x: Life): number => x.state.goals.filter((g) => (g.by || []).includes('project')).reduce((s2, g) => s2 + g.progress, 0) + x.mind.s.tasks.filter((t) => t.activity === 'project').reduce((s2, t) => s2 + t.progress, 0);
    const lowP = progress(a.life), highP = progress(b.life); a.life.close(); b.life.close();
    (data as Record<string, unknown>).projectProgress = { programming03: Math.round(lowP * 100) / 100, programming08: Math.round(highP * 100) / 100 };
    supports = ill.length <= 4 && brokenWhileSick === 0 && skills.length > 0 && highP > lowP;
    reading = ill.length + ' illness episode(s) in 120 days (' + ill.map((x) => x.kind).join(', ') + '; benchmark ≈ 1 cold per third of a year); classes attended while sick: ' + classSick + ' of ' + classAll + '; shifts called in sick: ' + calledIn + ', obligations broken while sick: ' + brokenWhileSick + '. Skill steps: ' + skills.length + ' (now ' + Object.entries(l.skills.view()).map(([k, v]) => k + ' ' + v.level).join(', ') + '). Noticed about himself: ' + (insights.join('; ') || 'nothing yet') + '. Project progress over 25 days, programming 0.3 vs 0.8: ' + Math.round(lowP * 100) / 100 + ' vs ' + Math.round(highP * 100) / 100 + '.';
  } finally { l.close(); }
  return { id: 'W', question: 'Does his body follow its own course (illness uncommon, varied, running its course, changing what he does), and do skills grow with practice and change outcomes?', setup: '120 simulated days by the rules; then two 25-day copies differing only in programming skill (0.3 vs 0.8).', data, supports, reading,
    limits: ['Illness rates and courses are set from general knowledge (colds 2–3 a year; flu seasonal), not fitted.', 'Skill gains follow one curve for every skill; real learning differs by skill and person.', 'The skill effect works through task progress per session; other effects (games, repairs) are not measured here.'] };
}
