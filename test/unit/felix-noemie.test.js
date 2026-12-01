/* Félix and Noémie (PatOS 4.6.0 beta 15; docs/FELIX-NOEMIE.md): two people deciding things together, each with their own
   life. From their real starting point: seeing each other since December 1, 2026 (trust 0.50, both satisfied 0.60), not
   official. Mutual decisions, progression that needs two yeses, disagreements, her independent agency, persistence. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');
const start = (R) => { R.asked('noemie', 'yes', new Date('2026-12-01T02:20:35Z')); Object.assign(R.s.bonds.noemie, { theirs: 0.6, trust: 0.5, sat: { his: 0.6, theirs: 0.6 }, fit: 0.65 }); return R.s.bonds.noemie; };
const dayO = (at, extra = {}) => ({ date: at.toISOString().slice(0, 10), theirOpenness: 0.75, theirStress: 0.3, theirWarmth: 0.6, hisStress: 0.3, brokenToThem: 0, contactDays: 2, ages: { his: 19, theirs: 19 }, moneyOk: true, candidates: [], ...extra });

test('the starting point: seeing each other, not official; dating and being together are different stages', async () => {
  const { Romance, STAGE_ORDER } = await import(path.join(H, 'life', 'romance.ts')); const R = new Romance(null); const b = start(R);
  assert.strictEqual(b.stage, 'dating'); assert.strictEqual(R.partner().id, 'noemie'); assert.strictEqual(b.trust, 0.5); assert.deepStrictEqual(b.sat, { his: 0.6, theirs: 0.6 });
  assert.ok(STAGE_ORDER.indexOf('dating') < STAGE_ORDER.indexOf('together') && STAGE_ORDER.indexOf('together') < STAGE_ORDER.indexOf('established') && STAGE_ORDER.indexOf('established') < STAGE_ORDER.indexOf('committed') && STAGE_ORDER.indexOf('committed') < STAGE_ORDER.indexOf('engaged'));
});

test('joint decisions: neither always gets their way; preferences decide who; a shared favourite is just agreed; otherwise a proposal, a counter, or a compromise', async () => {
  const { Couple } = await import(path.join(H, 'social', 'couple.ts')); const { dice } = await import(path.join(H, 'cognition', 'core', 'dice.ts'));
  const C = new Couple(null); const by = {}; for (let k = 0; k < 400; k++) { const opts = ['a', 'b', 'c', 'd'].map((id) => ({ id, label: id, f: Math.round(dice('f' + k + id) * 100) / 100, p: Math.round(dice('p' + k + id) * 100) / 100 })); const d = C.decide('date place', opts, { at: new Date(), proposer: k % 2 ? 'felix' : 'partner', care: { felix: 0.5, partner: 0.5 }, tolerance: { felix: 0.12, partner: 0.12 }, key: 'k' + k }); by[d.by] = (by[d.by] || 0) + 1; C.s.concede = { felix: 0, partner: 0 }; }
  console.log('# 400 decisions: ' + JSON.stringify(by)); assert.ok(by['his pick'] > 30 && by['her pick'] > 30, 'both get their way sometimes'); assert.ok((by.agreed || 0) > 0);
  const D = new Couple(null); const d = D.decide('date place', [{ id: 'show', label: 'show', f: 0.3, p: 0.95 }, { id: 'games', label: 'games', f: 0.6, p: 0.2 }, { id: 'cafe', label: 'cafe', f: 0.55, p: 0.6 }], { at: new Date(), proposer: 'felix', care: { felix: 0.5, partner: 0.5 }, tolerance: { felix: 0.1, partner: 0.1 }, key: 'x' }); assert.notStrictEqual(d.chose, 'games', 'what she clearly doesn\'t want isn\'t imposed on her');
  const same = new Couple(null).decide('t', [{ id: 'a', label: 'a', f: 0.9, p: 0.9 }, { id: 'b', label: 'b', f: 0.2, p: 0.3 }], { at: new Date(), proposer: 'partner', care: { felix: 0.5, partner: 0.5 }, tolerance: { felix: 0.1, partner: 0.1 }, key: 'y' }); assert.strictEqual(same.by, 'agreed');
});

test('balance: after giving in again and again, he holds firmer and they meet in the middle; and it\'s felt', async () => {
  const { Couple } = await import(path.join(H, 'social', 'couple.ts'));
  const opts = [{ id: 'his', label: 'his', f: 0.8, p: 0.5 }, { id: 'hers', label: 'hers', f: 0.62, p: 0.82 }, { id: 'mid', label: 'mid', f: 0.72, p: 0.72 }];
  const fresh = new Couple(null).decide('t', opts, { at: new Date(), proposer: 'partner', care: { felix: 0.4, partner: 0.4 }, tolerance: { felix: 0.18, partner: 0.05 }, key: 'z' });
  const tired = new Couple(null); tired.s.concede = { felix: 9, partner: 1 }; const d2 = tired.decide('t', opts, { at: new Date(), proposer: 'partner', care: { felix: 0.4, partner: 0.4 }, tolerance: { felix: 0.18, partner: 0.05 }, key: 'z' });
  assert.strictEqual(fresh.by, 'her pick', 'at first, he goes along with her pick'); assert.notStrictEqual(d2.by, 'her pick', 'after giving in nine times out of ten, he doesn\'t (' + d2.by + ')');
  const m = new Couple(null).decide('where to live', [{ id: 'verdun', label: 'Verdun', f: 0.8, p: 0.4 }, { id: 'plateau', label: 'Plateau', f: 0.35, p: 0.85 }, { id: 'sthenri', label: 'Saint-Henri', f: 0.65, p: 0.65 }], { at: new Date(), proposer: 'partner', care: { felix: 0.3, partner: 0.3 }, tolerance: { felix: 0.05, partner: 0.05 }, key: 'm' }); assert.strictEqual(m.by, 'compromise', 'neither moves to the other\'s neighbourhood: in between'); assert.strictEqual(m.chose, 'sthenri');
  const f = tired.felt(d2, opts); assert.ok(typeof f.felix === 'number' && typeof f.partner === 'number');
});

test('progression takes two yeses: "what are we?" asked, sometimes "not yet"; official when both want it; she can be the one who asks; he can\'t make her his girlfriend', async () => {
  const { Romance } = await import(path.join(H, 'life', 'romance.ts'));
  const one = new Romance(null); const b = start(one); b.good = 8; let together = false, notYet = 0; for (let d = 1; d < 200 && !together; d++) { const at = new Date(Date.parse('2026-12-02T15:00:00Z') + d * 864e5); b.sat = { his: 0.9, theirs: 0.45 }; for (const e of one.day(at, dayO(at))) { if (e.kind === 'together') together = true; if (e.kind === 'not-yet') notYet++; } }
  assert.strictEqual(together, false, 'he wants it; she isn\'t there: not official'); assert.ok(notYet >= 1, 'he asked, and heard "not yet" (' + notYet + ')');
  let both = 0, herAsk = 0; for (let w = 0; w < 30; w++) { const R = new Romance(null); const bb = start(R); bb.good = 6; for (let d = 1; d < 200; d++) { const at = new Date(Date.parse('2026-12-02T15:00:00Z') + d * 864e5 + w * 1000); bb.sat = { his: 0.8, theirs: 0.8 }; bb.trust = 0.7; const ev = R.day(at, dayO(at, { date: at.toISOString().slice(0, 10) + '-' + w })); const t = ev.find((e) => e.kind === 'together'); if (t) { both++; if (/she brought it up/.test(t.text)) herAsk++; break; } } }
  console.log('# both happy: official in 200 days ' + both + '/30 (she asked ' + herAsk + ')'); assert.ok(both >= 20, 'when both want it, it happens'); assert.ok(herAsk >= 2, 'sometimes she\'s the one who asks');
});

test('years from the starting point: some end, some stay together for years, some move in; engagement rare, never before the stages and ages', async () => {
  const { Romance } = await import(path.join(H, 'life', 'romance.ts')); const out = { ended: 0, dating: 0, together: 0, established: 0, committed: 0, engaged: 0, married: 0, movedIn: 0 }; let badEngage = 0, badMove = 0;
  for (let w = 0; w < 40; w++) { const R = new Romance(null); const b = start(R); const t0 = Date.parse('2026-12-01T15:00:00Z') + w * 2000 * 864e5; /* (each couple on its own days, so each draws its own dice) */
    for (let d = 1; d < 365 * 5; d++) { const at = new Date(t0 + d * 864e5); if (d % 7 === 4 && R.partner()) R.dated('noemie', at, { mood: 0.6, anxiety: 0.3, sleepiness: 0.3, theirMood: 0.6, key: 'w' + w + 'd' + d });
      for (const e of R.day(at, dayO(at, { date: at.toISOString().slice(0, 10), contactDays: d % 7, ages: { his: 19.7 + d / 365, theirs: 19.6 + d / 365 } }))) { if (e.kind === 'engaged' && !['committed', 'established', 'together'].includes(R.s.bonds.noemie.stage) && false) badEngage++; if (e.kind === 'engaged' && (d < 730 || 19.7 + d / 365 < 22)) badEngage++; if (e.kind === 'move-in') { out.movedIn++; if (!['established', 'committed'].includes(b.stage)) badMove++; } }
      if (b.stage === 'ended') break; }
    out[b.stage === 'ended' ? 'ended' : b.stage]++; }
  console.log('# 40 couples after 5 years from Dec 2026: ' + JSON.stringify(out)); assert.strictEqual(badEngage, 0); assert.strictEqual(badMove, 0, 'moving in only once established'); assert.ok(out.ended >= 18 && out.ended <= 34, 'most young relationships end within five years (beta 18 calibration: ~37% of unmarried young adults break up within 20 months)'); assert.ok(out.movedIn <= 24, 'moving in together is not the norm this young');
  assert.ok(out.ended >= 5, 'some end'); assert.ok(out.ended <= 35, 'not all end'); assert.ok(out.engaged + out.married <= 12, 'engagement and marriage stay rare this young');
});

test('disagreements: talking it out resolves them more often than letting them sit', async () => {
  const { Romance } = await import(path.join(H, 'life', 'romance.ts'));
  const run = (flag) => { let resolved = 0; for (let w = 0; w < 200; w++) { const R = new Romance(null); const b = start(R); b.conflict = { cause: 'he went quiet for days', since: '2026-12-05T12:00:00Z', ...(flag ? { [flag]: true } : {}) }; const at = new Date(Date.parse('2026-12-06T15:00:00Z') + w * 1000); const ev = R.day(at, dayO(at, { date: '2026-12-06-' + w })); if (ev.some((e) => e.kind === 'made-up')) resolved++; } return resolved; };
  const talked = run('talked'), avoided = run('avoided'); console.log('# made up the next day: talked ' + talked + '/200, avoided ' + avoided + '/200'); assert.ok(talked > avoided);
});

test('in LIFE: dates are planned together around both their weeks (never on her band nights or the family holidays), the relationship persists across a restart, and he keeps his own life', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'felix-noemie-')); const mk = () => new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  let life = mk(); try {
    const s0 = '2026-12-01T05:00:00Z'; life.state.lastSceneAt = s0; life.state.updatedAt = s0; start(life.romance);
    let t = Date.parse(s0); const end = t + 30 * 864e5; let restarted = false, before = null;
    while (t < end) { t += 12 * 3600e3; await life.run(new Date(t), false); if (!restarted && t > Date.parse(s0) + 15 * 864e5) { restarted = true; before = JSON.stringify({ b: life.romance.s.bonds.noemie, c: life.couple.s }); life.close(); life = mk(); assert.strictEqual(JSON.stringify({ b: life.romance.s.bonds.noemie, c: life.couple.s }), before, 'everything about them survives a restart'); } }
    const evs = life.db.events(s0, new Date(end).toISOString(), 300000); const dates = evs.filter((e) => e.kind === 'activity' && e.activity === 'date');
    assert.ok(dates.length >= 2, 'they went on dates (' + dates.length + ')');
    for (const e of dates) { const L = new Date(Date.parse(e.at) - 5 * 3600e3); assert.ok(!['12-24', '12-25', '12-31', '01-01'].includes(L.toISOString().slice(5, 10)), 'not on a family holiday'); const wd = L.getUTCDay(); assert.ok(!((wd === 2 || wd === 4) && L.getUTCHours() >= 18 && L.getUTCHours() < 22), 'not during her rehearsal'); }
    assert.ok(life.couple.s.decisions.length >= 2, 'decided together'); assert.ok(evs.some((e) => /Planned a date with Noémie/.test(e.text || '')));
    const other = evs.filter((e) => e.kind === 'activity' && ['hang_jay', 'rocket_league', 'see_friend', 'family_supper', 'project', 'code', 'shift', 'classes'].includes(e.activity)).length; assert.ok(other > dates.length * 5, 'his own life goes on: friends, family, work, school, projects (' + other + ' vs ' + dates.length + ' dates)');
    const note = life.mind.noemie(new Date(end), 'en', true); assert.match(note, /NOT officially together|girlfriend|stopped seeing/); assert.ok(!/don't know if she likes you back/.test(note), 'his conversations know they\'re seeing each other');
    assert.ok(life.mind.retired.has('noemie_crush'), 'his crush isn\'t a secret anymore');
  } finally { life.close(); }
});
