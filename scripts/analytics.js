#!/usr/bin/env node
/* Prints the Share Analytics summary (docs/ANALYTICS.md).
   ANALYTICS_KEY=... node scripts/analytics.js [days] [--json] [--url https://realistic-production.up.railway.app]
   The key is the same as ANALYTICS_KEY on the server. Without ANALYTICS_KEY, a proxy that adds the Authorization header works too. */
'use strict';
const args = process.argv.slice(2);
const days = +args.find((a) => /^\d+$/.test(a)) || 7;
const ui = args.indexOf('--url'); const base = (ui >= 0 ? args[ui + 1] : process.env.PATOS_URL || 'https://realistic-production.up.railway.app').replace(/\/$/, '');
const headers = {}; if (process.env.ANALYTICS_KEY) headers.Authorization = 'Bearer ' + process.env.ANALYTICS_KEY;
(async () => {
  const res = await fetch(base + '/api/analytics/summary?days=' + days, { headers });
  if (!res.ok) { console.error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 200)); process.exit(1); }
  const s = await res.json();
  if (args.includes('--json')) return console.log(JSON.stringify(s, null, 2));
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n || 8).map(([k, v]) => k + ' ' + v).join(', ') || '-';
  console.log(`PatOS analytics, last ${s.days} days: ${s.reports} reports${s.from ? ' (' + s.from + ' to ' + s.to + ')' : ''}`);
  console.log('Versions:  ' + top(s.versions)); console.log('Browsers:  ' + top(s.browsers)); console.log('Systems:   ' + top(s.systems));
  console.log('Forms:     ' + top(s.forms) + '   Languages: ' + top(s.langs) + '   Memory: ' + top(s.memory));
  console.log('Load:      median ' + (s.loadMs == null ? '-' : s.loadMs + ' ms') + '   freezes per report: ' + s.longTasksPerReport + '   3D works: ' + s.webgl + '/' + s.reports);
  console.log('\nErrors (most reports first):');
  if (!s.errors.length) console.log('  none');
  s.errors.forEach((e, i) => console.log(`  ${i + 1}. [${e.sev}] ${e.msg}\n     where: ${e.where || '-'}  app: ${e.app || '-'}  count: ${e.count} in ${e.reports} reports\n     versions: ${top(e.versions, 4)}  browsers: ${top(e.browsers, 4)}`));
  console.log('\nForce quits: ' + top(s.forceQuits));
  console.log('\nApps (opens, median open time):');
  s.apps.slice(0, 25).forEach((a) => console.log(`  ${a.app.padEnd(16)} ${String(a.opens).padStart(6)}   ${a.medianOpenMs == null ? '-' : a.medianOpenMs + ' ms'}`));
  const p = s.pat || { reports: 0 };
  console.log(`\nPat: ${p.exchanges || 0} exchanges in ${p.reports} reports, ${p.notUnderstood || 0} not understood`);
  Object.entries(p.actions || {}).sort((a, b) => b[1].n - a[1].n).slice(0, 20).forEach(([id, a]) => console.log(`  ${id.padEnd(22)} ${String(a.n).padStart(5)}   failed ${a.failed}`));
  (p.recent || []).slice(-30).forEach((x) => console.log(`  [${x.day} ${x.action || '?'} ${x.status}] "${x.said}" -> "${x.answer}"${x.facts ? '  facts ' + JSON.stringify(x.facts) : ''}`));
})().catch((e) => { console.error(e.message); process.exit(1); });
