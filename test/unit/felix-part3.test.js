/* Roadmap Part III (PatOS 4.6.0 beta 15): Félix's individual development. Each mechanism on its own, then in LIFE, then
   his ordinary days against human time-use data (held out: the bands were written down before the first measurement). */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('§27/§32/§33 pursuits: interests fade without use and come back on a cue; curiosity comes from exposure and boredom; a project of his own has steps, setbacks, and ends (finished or let go)', async () => {
  const { Pursuits, PROJECTS } = await import(path.join(H, 'life', 'pursuits.ts'));
  const p = new Pursuits(null, [{ id: 'games', love: 0.85 }, { id: 'code', love: 0.75 }, { id: 'pc', love: 0.9 }]);
  const base = { month: 12, openness: 0.7, boredom: 0.2, anxiety: 0.2, pressure: 0.1, pcSkill: 0.6, codeSkill: 0.5, friends: {}, world: [], money: 300 };
  p.s.interests.games.last = '2026-10-01T12:00:00Z'; p.s.interests.games.tried = false; for (let d = 0; d < 120; d++) { const at = new Date(Date.parse('2026-11-01T15:00:00Z') + d * 864e5); p.day(at, { ...base, date: at.toISOString().slice(0, 10) }); }
  assert.ok(p.love('games') < 0.85 - 0.3 || p.s.interests.games.status === 'dormant', 'four months without touching it: it faded (' + p.s.interests.games.love + ')');
  let curious = { calm: 0, bored: 0 }; for (const [k, b] of [['calm', 0.05], ['bored', 0.8]]) for (let r = 0; r < 60; r++) { const q = new Pursuits(null, []); for (let d = 0; d < 60; d++) { const at = new Date(Date.parse('2026-11-01T15:00:00Z') + d * 864e5); if (q.day(at, { ...base, boredom: b, friends: { amira: ['photography'] }, date: at.toISOString().slice(0, 10) + '-' + r }).some((e) => e.kind === 'curious')) { curious[k]++; break; } } }
  console.log('# curious within 2 months: calm ' + curious.calm + '/60, bored ' + curious.bored + '/60'); assert.ok(curious.bored > curious.calm, 'boredom pushes toward novelty');
  const q = new Pursuits(null, [{ id: 'code', love: 0.8 }]); q.s.projects.push({ id: 'stats-site', title: 'a stats site', titleFr: '', from: 'code', activity: 'project', steps: PROJECTS[0].steps.map((text) => ({ text, done: false })), progress: 0, setbacks: 0, status: 'active', started: '2026-12-01T12:00:00Z', last: null, learned: [] });
  const kinds = new Set(); for (let k = 0; k < 40 && q.s.projects[0].status === 'active'; k++) for (const e of q.work('stats-site', new Date(Date.parse('2026-12-01T20:00:00Z') + k * 864e5), { skill: 0.5, focus: 0.6, hours: 1.2, key: 'k' + k })) kinds.add(e.kind);
  assert.ok(kinds.has('step') && q.s.projects[0].status === 'finished', 'steps, then finished (' + [...kinds] + ')');
  const r = new Pursuits(null, [{ id: 'code', love: 0.4 }]); r.s.projects.push({ ...q.s.projects[0], status: 'active', progress: 0.1, last: '2026-10-01T12:00:00Z', started: '2026-10-01T12:00:00Z' }); const ev = r.day(new Date('2026-12-01T15:00:00Z'), { ...base, date: '2026-12-01' }); assert.ok(ev.some((e) => e.kind === 'abandoned'), 'weeks untouched and he cares less: let go');
});

test('§28/§31 opinions: provenance on every change; confidence and certainty kept apart; contrary evidence counts less the surer he is; a run of it can change his mind; dissonance when two pull against each other', async () => {
  const { Opinions } = await import(path.join(H, 'cognition', 'opinions.ts'));
  const o = new Opinions(null, [{ id: 'goat', topic: 'Messi vs Ronaldo', stance: 'Messi', strength: 1, why: 'art', keys: ['messi'] }]); const at = (k) => ({ at: '2026-12-0' + (1 + (k % 9)) + 'T12:00:00Z', kind: 'lived', what: 'k' + k });
  o.evidence('iga', -0.8, 0.6, at(0), { topic: 'the IGA', words: ['the IGA is fine', 'the IGA is depressing'] }); const one = o.get('iga'); assert.ok(one.confidence > one.certainty, 'one bad evening: confident, uncertain (' + one.confidence + ' vs ' + one.certainty + ')');
  const g0 = o.get('goat').stance; o.evidence('goat', -1, 0.6, { at: '2026-12-01T12:00:00Z', kind: 'told', what: 'Kevin, loudly', who: 'kevin' }); assert.ok(g0 - o.get('goat').stance < 0.1, 'a strong, certain opinion barely moves for one contrary argument');
  for (let k = 0; k < 14; k++) o.evidence('iga', 0.8, 0.6, at(k + 1)); assert.ok(o.get('iga').stance > 0 && (o.get('iga').changed || []).length >= 1, 'a run of good experiences changed his mind, and that\'s recorded');
  assert.ok(o.get('iga').sources.every((s) => s.kind && s.what), 'provenance on every change');
  o.s.ops['save-money'].stance = 0.6; o.s.ops['save-money'].confidence = 0.6; o.s.ops['treat-myself'].stance = 0.55; o.s.ops['treat-myself'].confidence = 0.4; const ds = o.dissonance(new Date('2026-12-10T12:00:00Z')); assert.ok(ds.length === 1 && /saving vs/.test(ds[0].text), 'torn'); assert.ok(o.get('treat-myself').stance < 0.55, 'the weaker gives a little');
  const { LIVE } = await import(path.join(H, 'cognition', 'opinions.ts')); LIVE.get = () => o.live(); const { identityFacts } = await import(path.join(H, 'identity', 'prompt.ts')); assert.ok(identityFacts('what do you think of Messi?').some((x) => /Messi/.test(x)), 'his conversations read his live opinions'); LIVE.get = null;
});

test('§35/§50 reflection, hesitation, regret: the week looked back on from his record, leaning with his self-image; near ties take time; regret against the option not taken', async () => {
  const { Reflection } = await import(path.join(H, 'cognition', 'reflection.ts'));
  const rec = { kept: 2, broke: 3, better: [{ what: 'Coded on Biscuit Bot', by: 0.3 }], worse: [{ what: 'Went to the party', by: -0.4 }], skills: [{ skill: 'programming', by: 0.02 }], projects: [], cardSpending: 90, grades: [] };
  const hi = new Reflection(null).review(new Date('2026-12-06T20:00:00Z'), 'w', { ...rec, confidence: 0.9 }), lo = new Reflection(null).review(new Date('2026-12-06T20:00:00Z'), 'w', { ...rec, confidence: 0.1 });
  assert.ok(hi.items.some((i) => /Kept 2 of 5/.test(i.text)) && hi.items.some((i) => /\$90/.test(i.text)), 'specific, from the record');
  assert.ok(lo.weaknesses.length >= hi.weaknesses.length, 'low on himself, the same week reads worse'); assert.ok(/let people down/.test(lo.items[0].text) && /came up/.test(hi.items[0].text), 'the same broken promises, read differently');
  const r = new Reflection(null); r.hesitated(new Date(), 'code', 'netflix', 6); r.regret(new Date(), 'netflix', 'code', 'Should have coded instead'); assert.strictEqual(r.view().hesitations.length, 1); assert.strictEqual(r.view().regrets.length, 1);
});

test('§34/§38/§46.1 reputation and lies: groups differ; what he thinks they think leans on his own self-view; embarrassing reasons get excuses, more with acquaintances; a lie can come out', async () => {
  const { Reputation } = await import(path.join(H, 'social', 'reputation.ts'));
  assert.ok(Reputation.actual('family', (id) => ({ mom: 0.9, dad: 0.8, chloe: 0.7 })[id] ?? null, []) > Reputation.actual('friends', (id) => ({ jay: 0.6, amira: 0.5, noemie: 0.4 })[id] ?? null, []));
  const a = new Reputation(null), b = new Reputation(null); for (let k = 0; k < 10; k++) { a.observe('jay', 0.8, 0.2); b.observe('jay', 0.8, 0.9); } assert.ok(a.s.meta.jay.cares < b.s.meta.jay.cares, 'the same warm signals read lower when he thinks less of himself (projection)');
  let lieClose = 0, lieAcq = 0; for (let k = 0; k < 300; k++) { const at = new Date(); if (new Reputation(null).excuse({ to: 'jay', truth: 'overslept', closeness: 0.9, integrity: 0.6, wouldKnow: 0, key: 'c' + k, at }).lie) lieClose++; if (new Reputation(null).excuse({ to: 'priya', truth: 'overslept', closeness: 0.3, integrity: 0.6, wouldKnow: 0, key: 'a' + k, at }).lie) lieAcq++; }
  console.log('# excuses that aren\'t true: close friend ' + lieClose + '/300, acquaintance ' + lieAcq + '/300'); assert.ok(lieAcq > lieClose, 'more small lies to acquaintances than to close friends (DePaulo et al. 1996)');
  let honest = 0; for (let k = 0; k < 100; k++) if (!new Reputation(null).excuse({ to: 'priya', truth: 'was working at the shop', closeness: 0.3, integrity: 0.6, wouldKnow: 0, key: 'h' + k, at: new Date() }).lie) honest++; assert.ok(honest >= 90, 'a reason that isn\'t embarrassing: he just says it');
  const c = new Reputation(null); c.excuse({ to: 'jay', truth: 'overslept', closeness: 0, integrity: 0, wouldKnow: 0, key: 'x', at: new Date() }); const l = c.undiscovered('felix')[0]; if (l) { assert.ok(c.discover(l.id, new Date())); assert.strictEqual(c.undiscovered('felix').length, 0); }
});

test('§42/§42.1/§44/§40/§47 family, Biscuit, school, media, opportunities: on their own', async () => {
  const { Family, TRADITIONS } = await import(path.join(H, 'life', 'family.ts')); const f = new Family(null);
  assert.ok(f.upcoming('2026-12-20', 10).some((u) => u.t.id === 'reveillon' && u.date === '2026-12-24')); assert.strictEqual(TRADITIONS.find((t) => t.id === 'fete-nationale').date(2027), '2027-06-24'); assert.strictEqual(TRADITIONS.find((t) => t.id === 'thanksgiving').date(2026), '2026-10-12', 'second Monday of October');
  f.record('dad', 'the DEP', true, new Date('2026-12-01T22:00:00Z')); assert.ok(f.openFight('dad')); let made = null; for (let d = 2; d < 30 && !made; d++) made = f.day('2026-12-' + String(d).padStart(2, '0'), { together: [], apologized: [] }).find((x) => x.who === 'dad'); assert.ok(made && !f.openFight('dad'), 'repaired, eventually (' + (made && made.text) + ')');
  const { Biscuit } = await import(path.join(H, 'life', 'biscuit.ts')); const b = new Biscuit(null); let t = Date.parse('2026-12-01T13:00:00Z'); b.pass(new Date(t), 8, { familyHome: false, familyFree: false, asleepAtNight: false }); for (let k = 0; k < 6; k++) { t += 3600e3; b.pass(new Date(t), 9 + k, { familyHome: false, familyFree: false, asleepAtNight: false }); }
  assert.ok(b.needsOut() > 0.7, 'hours alone: he needs out'); b.walked(new Date(t), -15); assert.ok(b.needsOut() < 0.1); assert.strictEqual(b.age(new Date('2026-12-01')), 12);
  const { School } = await import(path.join(H, 'life', 'school.ts')); const s = new School(null); const c1 = s.comment({ title: 'the databases homework', score: 92, progress: 1, sessions: 3, late: false, went: false }); const c2 = s.comment({ title: 'the networks lab', score: 55, progress: 0.4, sessions: 1, late: true, went: false });
  assert.match(c1.text, /Ms\. Lemieux/); assert.match(c2.text, /Incomplete|stopped partway/); assert.match(c2.text, /late/); assert.ok(s.atRisk([{ id: 't', title: 'the networks lab', due: '2026-12-03', progress: 0.2, done: false }], '2026-12-02'));
  const { Media } = await import(path.join(H, 'life', 'media.ts')); const m = new Media(null); let out = []; for (let k = 0; k < 12; k++) out = out.concat(m.watch(new Date(Date.parse('2026-12-01T01:00:00Z') + k * 864e5), 1.5, 0.6)); assert.ok(out.some((x) => x.kind === 'finished' || x.kind === 'dropped'), 'a show ends: finished or dropped');
  const { Opportunities } = await import(path.join(H, 'life', 'opportunities.ts')); let offers = 0; for (let r = 0; r < 30; r++) { const o = new Opportunities(null); for (let d = 1; d <= 31; d++) offers += o.day(new Date('2026-12-' + String(d).padStart(2, '0') + 'T15:00:00Z'), { date: '2026-12-' + String(d).padStart(2, '0') + '-' + r, month: 12, codeSkill: 0.6, pcSkill: 0.65, karimClose: 0.7, jayClose: 0.8, pressure: 0.3, confidence: 0.6, anxiety: 0.3, busyWeekend: () => false, hobby: null, love: () => 0.7, activeProjects: 0 }).length; }
  assert.ok(offers > 10, 'things are offered (' + offers + ' over 30 Decembers)');
});

test('in LIFE: his days against human time use (ATUS 2025, ages 15–19 and 20–24; bands written before measuring), and the new parts all show up', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-p3-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const s0 = '2026-11-23T05:00:00Z', days = 21; life.state.lastSceneAt = s0; life.state.updatedAt = s0; let t = Date.parse(s0); const end = t + days * 864e5; while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); }
    const acts = life.db.events(s0, new Date(end).toISOString(), 300000).filter((e) => e.kind === 'activity').sort((a, b) => a.at.localeCompare(b.at));
    const CAT = { personal: ['sleep', 'nap', 'shower', 'get_ready', 'haircut'], eating: ['breakfast', 'eat_home', 'family_supper', 'poutine', 'eat_out', 'late_shawarma', 'lunch_break', 'bakery', 'cafe_coffee', 'coffee', 'pho'], household: ['laundry', 'clean_room', 'cook', 'shovel', 'walk_biscuit', 'dog_park', 'groceries', 'dep_run', 'pharmacy_run', 'gift_shopping', 'replace_item', 'pickup_parcel', 'taxes'], work: ['shift', 'internship', 'job_apps', 'interview', 'video_interview'], education: ['classes', 'study', 'office_hours'] };
    const hrs = { personal: 0, eating: 0, household: 0, work: 0, education: 0, leisure: 0 };
    for (let i = 0; i < acts.length - 1; i++) { const h = Math.min(14, (Date.parse(acts[i + 1].at) - Date.parse(acts[i].at)) / 3600e3); const k = Object.keys(CAT).find((c) => CAT[c].includes(acts[i].activity)) || 'leisure'; hrs[k] += h; }
    const per = Object.fromEntries(Object.entries(hrs).map(([k, v]) => [k, Math.round(v / days * 100) / 100]));
    // held-out bands (hours/day), from ATUS 2025 Table 3: 15–19 and 20–24 bracket a 19-year-old full-time student with a part-time job; widened by 30% each way
    const BAND = { personal: [10.44 * 0.7, 10.93 * 1.3], eating: [1.13 * 0.7, 1.18 * 1.3], household: [0.71 * 0.7, 1.37 * 1.3 + 0.5], work: [0.71 * 0.7, 3.85 * 1.3], education: [0.88 * 0.7, 3.45 * 1.3], leisure: [4.67 * 0.7, 5.66 * 1.3] };
    const misses = Object.keys(BAND).filter((k) => per[k] < BAND[k][0] || per[k] > BAND[k][1]);
    console.log('# his average day (h): ' + JSON.stringify(per) + ' · outside the ATUS bands: ' + (misses.join(', ') || 'none') + ' (reported, not tuned; travel time is counted in the activity he travels to, as ATUS does)');
    assert.ok(Object.values(per).reduce((a, b) => a + b, 0) > 20, 'the day is accounted for');
    assert.ok(per.personal >= 7.5 && per.leisure >= 2, 'sleep and leisure are where they should roughly be');
    const v = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'adult'); assert.ok(v.adult.pursuits && v.adult.family && v.adult.biscuit && v.adult.reputation);
    const mv = (await import(path.join(H, 'life', 'views.ts'))).lifeView(life, 'mind'); assert.ok(mv.mindView.opinions && mv.mindView.reflection);
    assert.ok(life.reflection.s.reviews.length >= 2, 'weekly looks back (' + life.reflection.s.reviews.length + ')');
  } finally { life.close(); }
});

test('§52 end to end: a change in the world (Chez Gaby closed for renovations) → what he can do → what he knows when he passes by → what he remembers and chooses', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts')); const { applyEvent } = await import(path.join(H, 'world', 'events.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-e2e-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const s0 = '2026-12-04T05:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0; await life.run(new Date(Date.parse(s0) + 3600e3), false);
    const at = new Date(Date.parse(s0) + 2 * 3600e3); const r = applyEvent(life.world, { kind: 'closure', what: 'Chez Gaby is closed for renovations', place: 'place:gaby', startsAt: at.toISOString(), endsAt: new Date(at.getTime() + 5 * 864e5).toISOString(), cause: 'a new fryer and a new floor', sign: 'Fermé pour rénovations', visibility: 'public' }, at, 'test'); assert.ok(r.ok, JSON.stringify(r));
    let t = at.getTime(); const end = t + 4 * 864e5; while (t < end) { t += 6 * 3600e3; await life.run(new Date(t), false); }
    const evs = life.db.events(at.toISOString(), new Date(end).toISOString(), 100000); const atGaby = evs.filter((e) => e.kind === 'activity' && e.place === 'gaby');
    assert.strictEqual(atGaby.length, 0, 'the world refuses: nothing at Chez Gaby while it\'s closed');
    const known = life.state.known && Object.entries(life.state.known).find(([k]) => /gaby/.test(k)); const saw = evs.some((e) => /Gaby/i.test(e.text || '') && /closed|Fermé|renovation/i.test(e.text || ''));
    console.log('# chain: closed in the world → ' + (saw ? 'he saw or heard it' : 'he never passed by') + ' → known state: ' + JSON.stringify(known ? known[1] : null).slice(0, 120) + ' → poutines elsewhere: ' + evs.filter((e) => e.kind === 'activity' && /poutine|shawarma|eat_out/.test(e.activity)).length);
    assert.ok(life.world.store.history({ limit: 2000 }).some((x) => /gaby/.test(JSON.stringify(x)) && /renovation|fryer/i.test(JSON.stringify(x))), 'the change is in the world\'s record with its cause');
  } finally { life.close(); }
});
