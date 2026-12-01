/* Roadmap Part VII (PatOS 4.6.0 beta 12): continuous life and cognitive interaction.
     §75   continuity measured (restart, sleep, day to day)
     §76   bodily and social triggers; §76.1 finer steps on long trips and with people
     §77   the world's own agenda (objectives and constraints he can't control)
     §78   the main characters' own lives over months; §78.1 bounded minds at different levels, compared */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const NEEDS = { energy: 0.7, hunger: 0.7, social: 0.6, fun: 0.6 };

test('§76.1 the clock: a long trip gets checkpoints every 10 minutes, a short one doesn\'t; with people, every 10 minutes; a strong body signal calls for a moment right away', async () => {
  const { nextPoint } = await import(path.join(H, 'life', 'clock.ts'));
  const t0 = new Date('2027-02-03T16:00:00Z'); const base = { activity: 'study', since: t0.toISOString(), expectedEnd: new Date(t0.getTime() + 90 * 60000).toISOString(), needs: NEEDS, asleep: false, pending: [], plans: [], energy: 0.7, nightDone: null };
  const long = nextPoint(t0, { ...base, travelStart: t0.toISOString(), travelUntil: new Date(t0.getTime() + 35 * 60000).toISOString() }); assert.strictEqual(long.cause, 'travel'); assert.strictEqual(long.at.getTime() - t0.getTime(), 10 * 60000);
  const short = nextPoint(t0, { ...base, travelStart: t0.toISOString(), travelUntil: new Date(t0.getTime() + 12 * 60000).toISOString() }); assert.strictEqual(short.cause, 'end', 'a short walk: just the arrival');
  const soc = nextPoint(t0, { ...base, activity: 'hang_jay', social: true }); assert.strictEqual(soc.cause, 'social'); assert.strictEqual(soc.at.getTime() - t0.getTime(), 10 * 60000);
  const body = nextPoint(t0, { ...base, pending: [{ at: t0.toISOString(), cause: 'body', detail: 'It really hurts' }] }); assert.strictEqual(body.cause, 'body'); assert.ok(body.at.getTime() - t0.getTime() <= 60000, 'right away, not at the next heartbeat');
});

test('§78 their lives: goals move with their own effort; a change in a life has a cause and moves their week; two of them make plans when both are free; what one knows the other may hear, sometimes distorted', async () => {
  const { Lives } = await import(path.join(H, 'life', '..', 'social', 'lives.ts')); const { Characters } = await import(path.join(H, 'social', 'characters.ts'));
  const chars = new Characters(null); const L = new Lives(null); chars.lives = L; const g0 = L.s.lives.jay.goals[0].progress; let changes = 0, plans = 0, heard = 0, distorted = 0;
  chars.s.jay.stress = 0.7; chars.s.noemie.stress = 0.6;
  for (let d = 0; d < 365; d++) { const at = new Date(Date.parse('2027-01-01T17:00:00Z') + d * 864e5); for (const x of L.day(at.toISOString().slice(0, 10), at, chars.s, (id, t) => chars.where(id, t))) { if (x.kind === 'change') changes++; if (x.kind === 'plan') plans++; if (x.kind === 'heard') { heard++; if (x.distorted) distorted++; } } }
  console.log('# a year: changes ' + changes + ', plans together ' + plans + ', things heard ' + heard + ' (' + distorted + ' distorted)');
  assert.ok(L.s.lives.jay.goals[0].progress > g0 || L.s.lives.jay.goals[0].status !== 'active', 'his DEP moved'); assert.ok(changes >= 1, 'something changed in someone\'s life'); assert.ok(plans >= 10, 'they made plans with each other'); assert.ok(heard >= 1, 'things passed between them');
  assert.ok(L.s.lives.chloe.goals.length === 0 && L.s.lives.chloe.tier === 'simple', 'Chloé runs on schedule and mood only');
  const M = new Lives(null); M.s.lives.jay.changes.push({ id: 'more-nights', at: '2027-03-01T12:00:00Z', what: 'Jay picked up Tuesday nights', cause: 'money', until: '2027-06-01', override: { wd: [2], from: 16 * 60, to: 23 * 60, doing: 'working at the Couche-Tard (his new Tuesday shift)', busy: true, place: 'place:couche_tard', since: '2027-03-01', until: '2027-06-01' } });
  const c2 = new Characters(null); const before = c2.where('jay', new Date('2027-03-09T23:00:00Z')); c2.lives = M; const after = c2.where('jay', new Date('2027-03-09T23:00:00Z'));
  assert.ok(!before.busy && after.busy && /Tuesday shift/.test(after.doing), 'his week changed: Tuesday evening he\'s at work now'); assert.ok(!c2.where('jay', new Date('2027-06-15T23:00:00Z')).doing.includes('Tuesday shift'), 'and it ended');
});

test('§78.1 what\'s true, what each knows, what Félix believes are kept apart; they learn what to expect from him and ask less when he keeps saying no', async () => {
  const { Lives } = await import(path.join(H, 'social', 'lives.ts')); const L = new Lives(null);
  L.fact('change:jay:x', 'Jay picked up Tuesday nights', true, [{ id: 'jay', how: 'own' }], new Date('2027-03-01T12:00:00Z'));
  assert.ok(L.knows('jay', 'change:jay:x')); assert.strictEqual(L.knows('amira', 'change:jay:x'), null, 'Amira doesn\'t know until someone tells her'); assert.strictEqual(L.knows('noemie', 'change:jay:x'), null);
  assert.ok(!Object.keys(L.s.know['change:jay:x']).includes('felix'), 'Félix isn\'t a knower here: what he learns is his own memory, told or seen (social/tom.ts)');
  for (let k = 0; k < 8; k++) L.answered('jay', false); assert.ok(L.s.lives.jay.expectYes < 0.2, 'eight noes: Jay expects a no (' + L.s.lives.jay.expectYes + ')'); L.answered('mom', false); assert.strictEqual(L.s.lives.mom.expectYes, 0.6, 'his mom (simpler mind) doesn\'t keep that score');
  const { Minds } = await import(path.join(H, 'social', 'minds.ts')); const { Characters } = await import(path.join(H, 'social', 'characters.ts'));
  const count = (expect) => { const m = new Minds(null); const c = new Characters(null); c.s.jay.lastWithFelix = null; let n = 0; for (let d = 0; d < 120; d++) { const at = new Date(Date.parse('2027-01-01T14:00:00Z') + d * 864e5); n += m.day(at.toISOString().slice(0, 10), at, { chars: c.s, felixShortNights: 0, showDate: null, expect: { jay: expect } }).filter((x) => x.id === 'jay' && x.change === 'formed' && x.intent.kind === 'invite').length; for (const it of m.s.minds.jay.intents) if (it.status === 'pending') it.status = 'done'; } return n; };
  const hopeful = count(0.95), resigned = count(0.1); console.log('# Jay\'s invitations in 120 days: expecting yes ' + hopeful + ', expecting no ' + resigned); assert.ok(resigned < hopeful * 0.7);
});

test('§77 the world\'s agenda: roadwork only in season, one stretch at a time, about as many as planned; Wellington pedestrian in summer only; his visits help the struggling shop but don\'t decide its fate', async () => {
  const { Agenda } = await import(path.join(H, 'world', 'agenda.ts')); const { World } = await import(path.join(H, 'world', 'index.ts'));
  const mkWorld = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-agenda-')); return new World(dir, new Date('2027-01-01T12:00:00Z')); };
  const run = (visitsPerWeek) => { const w = mkWorld(); const a = new Agenda(null); const starts = []; let concurrent = 0, maxC = 0, promoMonths = new Set();
    for (let d = 0; d < 730; d++) { const at = new Date(Date.parse('2027-01-01T14:00:00Z') + d * 864e5); if (visitsPerWeek && d % Math.round(7 / visitsPerWeek) === 0) a.visit('games');
      for (const x of a.day(at, w)) { if (/^Roadwork started/.test(x)) { starts.push(at.toISOString().slice(5, 10)); concurrent++; maxC = Math.max(maxC, concurrent); } if (/roadwork .* done/i.test(x)) concurrent--; if (/pedestrian/.test(x)) promoMonths.add(at.toISOString().slice(5, 7)); } }
    try { w.close?.(); } catch { /* */ } return { a, starts, maxC, promoMonths }; };
  const none = run(0), loyal = run(3);
  console.log('# roadwork starts ' + none.starts.join(' ') + '; shop health without him ' + none.a.s.shop.health + (none.a.s.shop.closed ? ' (closed ' + none.a.s.shop.closed + ')' : '') + ', with 3 visits a week ' + loyal.a.s.shop.health + (loyal.a.s.shop.closed ? ' (closed ' + loyal.a.s.shop.closed + ')' : ''));
  for (const s of none.starts) assert.ok(s >= '04-15' && s <= '11-15', 'in season only (' + s + ')'); assert.ok(none.maxC <= 1, 'one stretch at a time'); assert.ok(none.starts.length >= 2, 'the city got its stretches done');
  for (const m of none.promoMonths) assert.ok(['06', '07', '08', '09'].includes(m));
  assert.ok(loyal.a.s.shop.health > none.a.s.shop.health || (!loyal.a.s.shop.closed && none.a.s.shop.closed) || (loyal.a.s.shop.closed && none.a.s.shop.closed && loyal.a.s.shop.closed >= none.a.s.shop.closed), 'his visits help a little');
});

test('§75 continuity in LIFE: nothing lost across a restart; a night keeps most of him; the slow parts change gradually day to day. §78.1 levels compared: full minds make their own lives happen, and Félix\'s days differ with them', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const mk = (dir) => new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  const s0 = '2027-05-03T05:00:00Z'; const res = {};
  for (const level of ['full', 'simple']) { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-p7-')); let life = mk(dir);
    try { life.state.lastSceneAt = s0; life.state.updatedAt = s0; if (level === 'simple') for (const id of ['jay', 'noemie', 'amira', 'mom', 'dad', 'chloe']) life.lives.setTier(id, 'simple');
      let t = Date.parse(s0); const end = t + 16 * 864e5; let restarted = false;
      while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); if (!restarted && level === 'full' && t > Date.parse(s0) + 8 * 864e5) { restarted = true; life.close(); life = mk(dir); } }
      const tr = life.db.events(s0, new Date(end).toISOString(), 200000); const acts = tr.filter((e) => e.kind === 'activity').map((e) => e.activity);
      res[level] = { own: life.lives.s.plans.length + life.lives.s.lives.jay.goals.reduce((s, g) => s + g.progress, 0), acts, cont: life.cont.view() };
    } finally { life.close(); } }
  const c = res.full.cont; console.log('# continuity: restart drift ' + (c.restarts[0] && c.restarts[0].drift) + ', across sleep ' + c.acrossSleep + ', day to day ' + JSON.stringify(c.dayToDay));
  assert.ok(c.restarts.length && c.restarts[0].drift === 0 && c.restarts[0].missing === 0, 'nothing lost across the restart'); assert.ok(c.acrossSleep > 0.85 && c.acrossSleep < 1, 'a night changes some things, keeps most'); assert.ok(c.dayToDay.mean > 0.9, 'gradual');
  const n = Math.min(res.full.acts.length, res.simple.acts.length); let same = 0; for (let i = 0; i < n; i++) if (res.full.acts[i] === res.simple.acts[i]) same++;
  console.log('# levels: their own plans and progress, full ' + res.full.own.toFixed(2) + ' vs simple ' + res.simple.own.toFixed(2) + '; Félix\'s activity sequence identical for ' + (same / n * 100).toFixed(0) + '% before diverging');
  assert.ok(res.full.own > res.simple.own, 'full minds make their own lives happen'); assert.ok(same < n, 'and his days come out differently');
});
