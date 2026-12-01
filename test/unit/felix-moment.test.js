/* Realism in the moment (PatOS 4.6.0 beta 18): a scene as a whole, knowing when his perception is unreliable, what matters
   in his life. No model. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const H = path.join(__dirname, '..', '..', 'pat-intelligence', 'personas', 'human');

test('RPT-2: a scene is one gist (place, people, senses, weather, time); its sensory parts are dampened as separate contents', async () => {
  const { gist, bind } = await import(path.join(H, 'perception', 'scene.ts'));
  const g = gist({ placeName: 'Café Rapido', people: ['Amira'], senses: ['coffee and steamed milk', 'rain on the window'], weather: 'a grey sky', daypart: 'afternoon' });
  assert.match(g, /^\(scene\) Café Rapido: Amira there, coffee and steamed milk, rain on the window, a grey sky, afternoon$/);
  assert.strictEqual(gist({ placeName: 'X', people: [], senses: [], weather: null, daypart: 'morning' }), null, 'nothing to bind');
  const ps = [{ kind: 'event', text: '(smell) Coffee and steamed milk', strength: 0.2, confidence: 1 }, { kind: 'social', text: 'Amira waved', strength: 0.4, confidence: 1 }];
  assert.strictEqual(bind(ps, () => true), 1); assert.ok(ps[0].strength < 0.2 && ps[1].strength === 0.4, 'senses go into the gist; what people do stays separate');
});

test('HOT-2: tired and busy, more of what he senses is degraded; his own doubt (from what he can feel) tracks those errors, imperfectly', async () => {
  const { reliability, perceive } = await import(path.join(H, 'perception', 'scene.ts')); const { dice } = await import(path.join(H, 'cognition', 'core', 'dice.ts'));
  let deg = 0, uns = 0, both = 0, n = 0; const rates = {};
  for (let i = 0; i < 3000; i++) { const alert = dice('a' + i); const felt = Math.max(0, Math.min(1, 1 - alert + (dice('f' + i) - 0.5) * 0.6)); const r = reliability({ alertness: alert, load: dice('l' + i) * 0.8, feltSleepy: felt, absorbed: 0.2 });
    const ps = [{ kind: 'event', text: '(sound) A siren going by', strength: 0.3, confidence: 1, provenance: 'observed' }]; perceive(ps, r, 'k' + i); n++; const b = alert < 0.4 ? 'tired' : 'alert'; rates[b] = rates[b] || { n: 0, d: 0 }; rates[b].n++; if (ps[0].degraded) { deg++; rates[b].d++; } if (ps[0].unsure) uns++; if (ps[0].degraded && ps[0].unsure) both++; }
  const pU = both / uns, pS = (deg - both) / (n - uns); console.log('# degraded tired ' + (rates.tired.d / rates.tired.n).toFixed(3) + ' vs alert ' + (rates.alert.d / rates.alert.n).toFixed(3) + '; degraded when unsure ' + pU.toFixed(3) + ' vs sure ' + pS.toFixed(3));
  assert.ok(rates.tired.d / rates.tired.n > rates.alert.d / rates.alert.n * 1.5, 'tired: more errors'); assert.ok(pU > pS * 1.5, 'his doubt tracks his errors'); assert.ok(pU < 0.95, 'imperfectly');
  const own = [{ kind: 'event', text: 'Got to the metro and his OPUS card was still at home', strength: 0.4, confidence: 1, provenance: 'observed' }]; perceive(own, { actual: 0.3, felt: 0.3 }, 'own'); assert.ok(!own[0].degraded, 'his own actions\' outcomes aren\'t misperceived');
});

test('§56 what matters in his life now, by importance: finals, the internship, Noémie, a fight at home, what\'s coming up', async () => {
  const { Life } = await import(path.join(H, 'life', 'engine.ts')); const { FeelingsStore } = await import(path.join(H, 'emotion', 'state.ts')); const { MemoryStore } = await import(path.join(H, 'memory', 'store.ts'));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mom-')); const life = new Life(dir, { feelings: new FeelingsStore(dir), store: new MemoryStore(dir), chat: () => { throw new Error('no model'); }, weather: () => null, worldMind: 'rules' });
  try {
    const b = life.romance.s.bonds.noemie || (life.romance.s.bonds.noemie = life.romance.bond('noemie', 'Noémie', 0.7, 0.6)); b.stage = 'dating'; life.romance.s.current = 'noemie';
    const m = life.matters(new Date('2026-12-02T20:00:00Z')); const txt = m.map((x) => x.text).join(' | '); console.log('# ' + txt);
    assert.match(txt, /finals start in/); assert.match(txt, /internship/); assert.match(txt, /Noémie/); assert.ok(m.every((x, i) => i === 0 || m[i - 1].weight >= x.weight), 'ordered by importance'); assert.ok(m.length <= 4);
    const july = life.matters(new Date('2027-07-15T20:00:00Z')).map((x) => x.text).join(' | '); assert.doesNotMatch(july, /finals/, 'only what\'s true now');
  } finally { life.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
