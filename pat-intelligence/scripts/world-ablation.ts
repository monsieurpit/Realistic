/* Félix plan 6.1 + 6.9: the World Persona against the real model, compared with the rules-only world, over the same
   simulated days (world and characters only, no LIFE: the world's own quality). Uses the model the running service has
   loaded (a warm request first). Writes FELIX_HOME/eval/world-ablation-<time>.json and prints the summary.
     node pat-intelligence/scripts/world-ablation.ts [--days 7] */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { World } from '../personas/human/world/index.ts';
import { applyEvent, endEvents, rulesProposals, type Proposal } from '../personas/human/world/events.ts';
import { propose, type PersonaState } from '../personas/human/world/persona.ts';
import { Characters, CHARACTER_IDS, type CharacterId } from '../personas/human/social/characters.ts';
import { local } from '../personas/human/memory/chronology.ts';
import type { Model } from '../inference/model.ts';

const days = +(process.argv[process.argv.indexOf('--days') + 1] || 7) || 7;
const PAT_HOME = process.env.PAT_HOME || path.join(os.homedir(), 'Documents', 'Projects', 'PatIntelligence.nosync');
const model = { name: 'pat-intelligence-v1', url: (p: string) => 'http://127.0.0.1:11436' + p } as unknown as Model;
await fetch('http://127.0.0.1:11435/v1/pat', { method: 'POST', body: JSON.stringify({ warm: true, ctx: { persona: 'human' } }), signal: AbortSignal.timeout(180000) }).then((r) => r.text()).catch(() => '');

async function run(mode: 'persona' | 'rules'): Promise<Record<string, unknown>> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-wab-')); const start = new Date('2026-11-25T12:00:00Z'); const w = new World(dir, start); const chars = new Characters(null); const st: PersonaState = { calls: [] };
  const accepted: Array<Proposal & { id: string }> = []; const refused: string[][] = []; const quiet: string[] = []; const ms: number[] = [];
  for (let d = 0; d < days; d++) {
    let any = false; chars.day(local(new Date(start.getTime() + d * 864e5)).date);
    for (const h of [0, 3, 6, 9]) { // (8 am, 11 am, 2 pm, 5 pm in Montréal: the persona's budget, 4 a day)
      const now = new Date(start.getTime() + d * 864e5 + h * 3600e3); endEvents(w, now); w.tick(now, null);
      let props: Proposal[] = [];
      if (mode === 'persona') { st.calls = []; st.backoffUntil = undefined; const r = await propose(model, w, chars, now, st); ms.push(r.ms); props = r.proposals; for (const x of r.refused) refused.push(x.reasons); }
      else if (h === 0) props = rulesProposals(w, now);
      for (const p of props) { const r = applyEvent(w, p, now, 'world:' + mode); if (r.ok) { accepted.push({ ...p, id: r.id! }); any = true; for (const who of p.people || []) if ((CHARACTER_IDS as string[]).includes(who)) chars.happen(who as CharacterId, now, p.what, p.effect || {}, r.id!); } else refused.push(r.reasons || []); }
    }
    if (!any) quiet.push(local(new Date(start.getTime() + d * 864e5)).date);
  }
  const kinds = new Set(accepted.map((a) => a.kind)), places = new Set(accepted.map((a) => a.place).filter(Boolean)), people = new Set(accepted.flatMap((a) => a.people || []));
  const linked = accepted.filter((a) => (a.because || []).length && (a.because || []).every((b) => w.get(b))).length;
  const sorted = [...ms].sort((a, b) => a - b);
  w.close();
  return { mode, days, events: accepted.length, perDay: Math.round((accepted.length / days) * 100) / 100, kinds: [...kinds], places: [...places].length, people: [...people], causallyLinked: linked, refused: refused.length, refusalReasons: refused.slice(0, 8), quietDays: quiet.length, latency: ms.length ? { median: sorted[Math.floor(sorted.length / 2)], max: sorted[sorted.length - 1] } : null, examples: accepted.slice(0, 12).map((a) => a.kind + ': ' + a.what + ' (because: ' + a.cause + ')') };
}
const rules = await run('rules'), persona = await run('persona');
const out = { at: new Date().toISOString(), rules, persona };
const f = path.join(process.env.FELIX_HOME || path.join(PAT_HOME, 'felix'), 'eval', 'world-ablation-' + out.at.replace(/[-:]/g, '').slice(0, 15) + '.json'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1)); console.log('report: ' + f);
