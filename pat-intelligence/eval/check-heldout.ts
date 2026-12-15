/* Checks the held-out PitCode test itself (pitcode-heldout.cjs) with PitCode: every reference solution passes the grade
   bench.ts will apply, every broken program of a fix task really fails the checker, every "what does it print" output is
   what PitCode prints and matches its regexes. Exits 1 if any item is wrong.
     node pat-intelligence/eval/check-heldout.ts */
import { createRequire } from 'node:module';
import { runPit } from './bench.ts';
import { pitCheck, pitRun } from '../Training/datasets/common.ts';
const items = createRequire(import.meta.url)('./pitcode-heldout.cjs');
let bad = 0; const ids = new Set();
for (const it of items) {
  const why = [];
  if (ids.has(it.id)) why.push('duplicate id'); ids.add(it.id);
  if (it.pitcode) { const r = runPit(it.ref, it.pitcode); if (!r.ok) why.push('reference: ' + r.why); }
  if (it.bad && pitCheck({ 'main.pit': it.bad }) === null) why.push('the broken program passes the checker');
  if (it.refOut != null) { const o = pitRun(it.ref); if (o !== it.refOut) why.push('prints ' + JSON.stringify(o) + ', not ' + JSON.stringify(it.refOut)); else (it.any || []).forEach((re) => { if (!re.test(o)) why.push('its regex misses the real output: ' + re); }); }
  if (why.length) { bad++; console.log('✗ ' + it.id + ': ' + why.join(' · ')); }
}
console.log(items.length + ' items, ' + bad + ' wrong');
process.exit(bad ? 1 : 0);
