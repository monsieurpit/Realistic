/* LIFE as the window into the world (Félix plan 7.1, 7.3, 7.4): read-only views for the LIFE app (PatOS system account).
   Each view shows only what exists (a part of his life that isn't built shows nothing), and two kinds of truth are kept
   apart on screen as they are in the records: the WORLD (what happened, whether he knew or not) and HIM (what he
   experienced, remembers, believes, wonders). Nothing here writes anything: watching never changes him (a test checks).

     map        places (with coordinates, open now, closed, signs), the metro lines, where he and the others are
     world      the world's latest changes (each marked noticed by him or not), events going on, the weather, prices
     people     the characters: where they are in their week, mood, what's between them and him, what they know
     timelines  one day, two columns: the world's history and his experiences
     mind       his questions, readings of people, strategies, "what if"s, his life story, his dreams (as he recalls them)
     health     his body and skills (from batch 8 on)
     computer   his computer (from batch 9 on)
     creator    the machinery: refused proposals and why, the World Persona's calls, model turns */
import { SHAPES } from '../world/geometry.ts';
import { local } from '../memory/chronology.ts';
import { CHARACTERS, CHARACTER_IDS } from '../social/characters.ts';
import type { Life } from './engine.ts';

type Any = Record<string, unknown>;
const r2 = (n: number): number => Math.round(n * 100) / 100;

export function lifeView(life: Life, view: string, day?: string): Any {
  const now = new Date(); const W = life.world;
  if (view === 'map') {
    const knownStaff = (pid: string): string[] => life.pop.view(now).filter((v) => ['met', 'acquaintance', 'friend'].includes(String(v.stage)) && v.name).filter((v) => { const w = life.pop.where(String(v.id), now); return w.place === pid && w.busy; }).map((v) => String(v.name));
    const evAt = (pid: string): string[] => W.store.all('event').filter((e) => e.props.status === 'active' && e.props.place === pid).map((e) => e.name);
    const places = W.store.all('place').map((p) => ({ id: p.id, name: p.name, coord: p.props.coord, kind: p.props.kind, basis: p.props.basis, area: p.props.area, status: p.props.status, sign: p.props.sign || null, open: W.isOpen(p.id, now), services: p.props.services || [], about: p.props.about || null, staffNow: knownStaff(p.id), events: evAt(p.id), visited: (life.state.visited || []).includes(p.id.replace(/^place:/, '')) })); // (beta 10: what the place panel shows)
    const stations = W.store.all('station').map((s) => ({ id: s.id, name: s.name, coord: s.props.coord, lines: s.props.lines, bus: s.props.kind === 'bus stop' }));
    const lines = W.store.all('line').map((l) => ({ id: l.id, name: l.name, stations: l.props.stations, mode: l.props.mode || 'metro' }));
    const people = CHARACTERS.map((c) => { const w = c.where(now); return { id: c.id, name: c.name, doing: w.doing, place: w.place }; });
    const known = life.pop.view(now).filter((p) => ['acquaintance', 'friend'].includes(String(p.stage))); for (const p of known) { const w = life.pop.where(String(p.id), now); if (!w.asleep && !w.place.endsWith('home')) people.push({ id: String(p.id), name: String(p.name || p.knownAs), doing: w.doing, place: w.place }); } // (§4: the people he knows well enough, where they are)
    return { map: { shapes: SHAPES, places, stations, lines, felix: { place: 'place:' + life.state.place, travelling: life.state.travelUntil && Date.parse(life.state.travelUntil) > now.getTime() ? life.state.travelTo : null, coord: ((): [number, number] | null => { const st = life.state; if (!st.travelUntil || !st.travelStart || !st.travelFrom || Date.parse(st.travelUntil) <= now.getTime()) return null; const a = W.get('place:' + st.travelFrom)?.props.coord as [number, number] | undefined, b = W.get('place:' + st.place)?.props.coord as [number, number] | undefined; if (!a || !b) return null; const f = Math.max(0, Math.min(1, (now.getTime() - Date.parse(st.travelStart)) / (Date.parse(st.travelUntil) - Date.parse(st.travelStart)))); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; })() /* (beta 10: where he is on the way, roughly: along the straight line) */ }, people } };
  }
  if (view === 'world') {
    const seen = life.db.noticedWorld();
    const history = W.store.history({ limit: 60 }).filter((h) => h.source !== 'authored').map((h) => ({ seq: h.seq, at: h.at, entity: h.entity, change: h.change, cause: h.cause, source: h.source, noticedByHim: seen.has(h.seq) }));
    const events = W.store.all('event').filter((e) => e.props.status === 'active' || Date.parse(e.updatedAt) > now.getTime() - 3 * 864e5).map((e) => ({ id: e.id, what: e.props.what, kind: e.props.kind, place: e.props.place, people: e.props.people, status: e.props.status, endsAt: e.props.endsAt, by: e.props.by, visibility: e.props.visibility }));
    const prices = W.store.all('price').map((p) => ({ id: p.id, name: p.name, amount: p.props.amount, unit: p.props.unit, basis: p.props.basis }));
    return { world: { conditions: W.conditions(), events, history, prices, counts: W.summary(0).entities } };
  }
  if (view === 'people') {
    const C = life.npcs.chars.s;
    return { people: CHARACTER_IDS.map((id) => { const c = C[id]; const def = CHARACTERS.find((x) => x.id === id)!; return { id, name: def.name, now: life.npcs.chars.where(id, now).doing, /* (beta 37: their week as it really is, with the changes in their lives: Noémie skipping practice for Félix) */ goals: def.goals, mood: c.mood, stress: c.stress, closeness: c.closeness, trust: c.trust, lastWithFelix: c.lastWithFelix, knows: Object.entries(c.knows).map(([k, v]) => ({ entity: k, how: v.how, since: v.since })).slice(-12), memoriesOfHim: c.memories.slice(-8).reverse(), mind: (life.minds.view() as Record<string, unknown>)[id] /* (§78.1: what they believe about him, what they mean to do) */, hisModel: (life.tom.view() as Record<string, unknown>)[id] || [] /* (§46.1: what HE thinks they know) */ }; }), others: life.pop.view(now) /* (§4: the people he's met, as far as he knows them) */, commitments: life.commitments.s.items.slice(-20).reverse().map((c) => ({ id: c.id, kind: c.kind, text: c.text, to: c.to && c.to.startsWith('user:') ? 'someone he talks with' : c.to, date: c.date, minute: c.minute, status: c.status, why: c.why })) };
  }
  if (view === 'timelines') {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(day || '') ? day! : local(now).date;
    const from = new Date(Date.parse(d + 'T00:00:00Z') + 4 * 3600e3).toISOString(), to = new Date(Date.parse(d + 'T00:00:00Z') + 28 * 3600e3).toISOString();
    const seen = life.db.noticedWorld();
    const world = W.store.history({ limit: 2000 }).filter((h) => h.at >= from && h.at < to && h.source !== 'authored' && !h.entity.startsWith('person:felix')).reverse().map((h) => ({ at: h.at, entity: h.entity, cause: h.cause, noticedByHim: seen.has(h.seq) }));
    const his = life.db.experiences({ fromIso: from, toIso: to, limit: 400 }).reverse().map((x) => ({ at: x.at, mode: x.mode, channel: x.channel, text: x.text, provenance: x.provenance, ref: x.ref }));
    return { day: d, timelines: { world, his } };
  }
  if (view === 'mind') {
    const nowMs = now.getTime();
    return { mindView: { opinions: life.opinions.view(), reflection: life.reflection.view(), openThoughts: (life.state.openThoughts || []).map((x) => ({ text: x.seed.text, since: x.at, returned: x.returned || 0 })),
      questions: life.questions.s.items.slice(-15).reverse().map((q) => ({ text: q.text, status: q.status, thoughts: q.thoughts, answer: q.answer || null })),
      readings: life.readings.s.items.slice(-10).reverse(), readingAccuracy: life.readings.accuracy(),
      deeds: life.deeds.recent(15).map((d) => ({ what: d.what, kind: d.kind, status: d.status, at: d.endedAt || d.attemptedAt || d.decidedAt, why: d.why.slice(-2) })), deedCounts: life.deeds.counts(), /* (§6: what he did lately, and how it went) */
      strategies: life.strategies.s.strategies.map((s) => ({ id: s.id, situation: s.situation, activity: s.activity, effect: s.effect, n: s.n, version: s.version, retired: s.retired || null })),
      counterfactuals: life.counterfactuals.items.slice(-8).reverse().map((c) => ({ at: c.at, text: c.text, lesson: c.lesson || null })),
      story: life.narrative.chapters.slice(-6).reverse().map((c) => ({ week: c.week, text: c.text })),
      dreams: life.dreamer.recent(nowMs).map((x) => ({ dream: x.trace.dream, level: x.level, recollection: (life.state.dreamTold || {})[x.trace.dream] || x.text, kind: life.dreamer.kindOf(x.trace.dream) })),
      /* (beta 18) the dreams themselves, the record: he remembers few of them (that's normal: 1–4 mornings a week with content, FELIX-DREAMS B4), so the record and his recall are shown apart */
      dreamRecord: life.db.dreams({ limit: 40 }).slice(0, 40).map((d) => { const p = d.plan as { stage: string; at: string; plot: string; emotion: { dominant: string; valence: number }; bizarreness: number; nightmare: boolean }; const w = life.db.dreamRecalls(d.id).find((r) => r.offset === 'waking'); return { night: d.night, at: p.at, stage: p.stage, plot: p.plot, feeling: p.emotion.dominant, valence: p.emotion.valence, bizarre: p.bizarreness, kind: life.dreamer.kindOf(d.id), recalled: w ? w.level : 'none' }; }),
      beliefs: life.dreamer.active().map((b) => ({ text: b.text, kind: b.kind, confidence: b.confidence })),
      core: { delayed: life.core.s.delayed || {}, typing: life.core.s.typingStats ? Object.keys(life.core.s.typingStats).length : 0 },
      ego: life.egoOn() ? life.ego.view(now) : null, // (track G: his self-concept, as records)
      intends: life.intents.s.items.filter((i) => i.status !== 'impossible').slice(-8).reverse().map((i) => ({ goal: i.goal.replace(/\byour\b/gi, 'his'), status: i.status, thoughts: i.thoughts.map((t) => t.text), did: i.act ? { at: i.act.at, channel: i.act.channel, message: i.act.message } : null, answer: i.answer && i.answer.delivered ? i.answer.decision : null })) // (what he means to do, as his own: nothing about where it came from)
    } };
  }
  if (view === 'health') {
    const BODY = /too tired for it|wiped out|needs a coffee|exhausted|feels sick|class or work in the morning/; // (Phase 2: what his body changed in what he chose)
    const changed = life.db.actions(200).filter((x) => x.options.some((o) => o.id === x.chosen && o.why.some((w) => BODY.test(w))) || x.options.some((o) => o.why.some((w) => /too tired for it/.test(w)))).slice(0, 10).map((x) => ({ at: x.at, chosen: x.chosen, why: [...new Set(x.options.flatMap((o) => o.why.filter((w) => BODY.test(w)).map((w) => (o.id === x.chosen ? '' : o.id + ': ') + w)))].slice(0, 3) }));
    return { health: { longTerm: life.health.view(), ...life.body.view(now), skills: life.skills.view(), sleep: life.physio.view(now), home: life.house.view(), outside: { ...(life.world.conditions() as unknown as Record<string, unknown>), wx: undefined, forecast: life.world.forecast(now) }, felt: life.intero.s.felt, truth: life.bodyNow(now), mind: life.mods(now), changed, inner: { body: life.allo.view(now, new Date(now.getTime() - 5 * 3600e3).getUTCHours(), life.physio.s.wokeAt), affect: life.affect.view(), plasticity: life.plast.view(), networks: life.net.view(), regulation: life.reg.view(), rpe: life.rpe, attentionLearned: life.intero.s.att || {}, uncertainty: (life.intero.view() as { uncertainty: unknown }).uncertainty } } };
  }
  if (view === 'computer') return { computer: life.computer.view() };
  if (view === 'others') return { others: { ...life.lives.view(), minds: life.minds.view(), agenda: life.agenda.view(), continuity: life.cont.view() } }; // (beta 12, Part VII)
  if (view === 'adult') { const L = new Date(now.getTime() - 5 * 3600e3).toISOString().slice(0, 10); const th = life.lastThermal; // (beta 11, Part II: money, work, love, trips, warm or cold)
    return { adult: { love: life.love.view(), moneyLife: life.moneyLife.view(), civic: life.civic.view(), healthLong: life.health.view(), colleagues: life.colleagues.view(), money: life.fin.view(life.state.money, L), career: life.career.view(), romance: life.romance.view(), couple: life.couple.view(), travel: { ...life.travel.view(), thisYear: life.travel.count(Number(L.slice(0, 4))), cap: 2 }, thermal: th ? { sensation: th.sensation, comfort: th.comfort, air: th.air, clo: th.clo, where: th.where, response: th.response, heatWave: life.heatWave(), fan: !!life.house.s.fan } : null, driving: life.driving.view(), pursuits: life.pursuits.view(), family: life.family.view(), biscuit: life.biscuit.view(now), reputation: life.repView(), school: life.school.view(), media: life.media.view(), opportunities: life.opps.view(), home: { moved: life.moved(), lives: life.house.s.lives || 'with his family' } } }; }
  if (view === 'plans') { /* (beta 17, §80: future plans) the next two weeks as his life holds them, his plans with steps, what he's considering, double bookings */
    const days = Array.from({ length: 14 }, (_, i) => new Date(now.getTime() - 5 * 3600e3 + i * 864e5).toISOString().slice(0, 10));
    return { plans: { days: days.map((d) => ({ date: d, plan: life.dayPlan(d) })), ...life.planner.view(), commitments: life.commitments.open().slice(0, 30).map((c) => ({ date: c.date, minute: c.minute, text: c.text, kind: c.kind, to: c.to })) } };
  }
  if (view === 'cognition') { /* (beta 17, §81: Part VI's processes, and every recent cycle with provenance) */
    const cycles = life.db.cycles<{ at: string; mode: string; stop: string; flags?: string[]; percepts: number; missed?: Array<{ text: string; why: string }>; iterations: Array<{ winner: { text: string; kind: string; provenance: string; score: number } | null; reactions: Array<{ by: string }> }> }>(40).map((c) => ({ at: c.at, mode: c.mode, stop: c.stop, flags: c.flags, percepts: c.percepts, missed: (c.missed || []).map((m) => ({ text: m.text, why: m.why })), winners: c.iterations.filter((i) => i.winner).map((i) => ({ text: i.winner!.text, kind: i.winner!.kind, provenance: i.winner!.provenance, score: i.winner!.score, by: i.reactions.map((r) => r.by) })) }));
    const P = life.predictor.s; return { cognition: { semantic: life.semantic.view(), procedures: life.procs.view(), values: life.values.view(), attention: life.attn.view(), forward: life.fwd.view(), development: { ...life.mat.view(), story: life.story.view(), portfolio: life.portfolio.view() }, perception: ((P) => P && P.n ? { n: P.n, degraded: P.degraded, unsure: P.unsure, degradedWhenUnsure: P.unsure ? Math.round(P.both / P.unsure * 1000) / 1000 : null, degradedWhenSure: P.n - P.unsure ? Math.round((P.degraded - P.both) / (P.n - P.unsure) * 1000) / 1000 : null } : null)(life.state.perc), prediction: { parents: P.parents || {}, noise: P.noise || {} }, cycles } };
  }
  if (view === 'creator') {
    /* (beta 17, §82) what running him costs: this process's memory and CPU, how long his workspace cycles take, the World Persona's calls */
    const ms = life.db.cycles<{ durationMs: number }>(300).map((c) => c.durationMs).filter((x) => typeof x === 'number').sort((a, b) => a - b); const q = (p: number): number | null => ms.length ? ms[Math.min(ms.length - 1, Math.floor(p * ms.length))] : null;
    const mem = process.memoryUsage(); const cpu = process.cpuUsage(); const up = process.uptime(); const wp = life.worldPersona.calls.slice(-30);
    const perf = { rssMB: Math.round(mem.rss / 1048576), heapMB: Math.round(mem.heapUsed / 1048576), cpuPct: up > 0 ? Math.round((cpu.user + cpu.system) / 1e6 / up * 1000) / 10 : null, uptimeH: Math.round(up / 360) / 10, cycleMs: { p50: q(0.5), p95: q(0.95), n: ms.length }, persona: { calls: wp.length, okRate: wp.length ? Math.round(wp.filter((c) => c.ok).length / wp.length * 100) / 100 : null, msMedian: wp.length ? wp.map((c) => c.ms).sort((a, b) => a - b)[Math.floor(wp.length / 2)] : null, accepted: wp.reduce((n, c) => n + (c.accepted || 0), 0), proposed: wp.reduce((n, c) => n + (c.proposed || 0), 0), repaired: wp.reduce((n, c) => n + (c.repaired || 0), 0), scheduled: (life.worldPersona.scheduled || []).length } };
    const nudges = (life.state.nudges || []).slice(-12).reverse(); const tips = CHARACTER_IDS.flatMap((id) => ((life.minds.s.minds[id]?.intents || []) as Array<{ id: string; kind: string; about: string; status: string; created: string; doneAt?: string; creator?: boolean }>).filter((x) => x.creator).map((x) => ({ who: id, kind: x.kind, about: x.about, status: x.status, at: x.created, doneAt: x.doneAt || null }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12); /* (beta 21: actions and tips given from here) */
    return { creator: { nudges, tips, perf, rejections: W.store.rejections(30), persona: life.worldPersona.calls.slice(-15).reverse(), worldCounts: W.summary(0).entities, experiences: life.db.experiences({ limit: 5 }).length, dreams: life.db.dreams({ limit: 1 }).length, chars: Object.fromEntries(CHARACTER_IDS.map((id) => [id, r2(life.npcs.chars.s[id].trust)])), welfare: life.welfare.view(), intentions: life.intents.s.items.slice().reverse().map((i) => { const pv = life.db.provenances(100).find((x) => x.id === i.id); return { id: i.id, request: pv ? pv.request : null, source: pv ? pv.source : null, introducedAt: pv ? pv.introduced_at : null, kind: i.kind, target: i.target, goal: i.goal, status: i.status, problem: i.problem || null, attempts: i.attempts, thoughts: i.thoughts, act: i.act || null, answer: i.answer ? { decision: i.answer.decision, reasons: i.answer.reasons, replyAt: i.answer.replyAt, delivered: i.answer.delivered, text: i.answer.text } : null, log: pv ? pv.log : [] }; }) } }; // (intentions: introduced from outside, with their private provenance: the Creator view only)
  }
  return {};
}
