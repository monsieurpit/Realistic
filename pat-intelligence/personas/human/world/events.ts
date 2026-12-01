/* Things that happen in the world on their own (Félix plan 6.3, 6.5, 6.7). An event is a world record (type "event",
   world.db) with what happened, who and where, when it starts and ends, why (its cause, and the earlier events or states
   it follows from), and how it shows (a sign on a door, something people would see or only hear about). Applying an event
   goes through the validator like every world change; its consequences (a place closed, a sign, a character's mood) are
   world changes too, and an event that ends reverts what it changed, on time, with its own record.

   Two sources propose events, through the SAME contract and checks:
     rules         a deterministic catalogue (this file): ordinary life in Verdun — inventory days, a broken fryer,
                   construction on Wellington, a green-line slowdown, a snow-removal night, a band booking, Jay and
                   Maude fighting… (the "rules-only world", and the fallback when the model isn't available)
     World Persona world/persona.ts: the model proposes, as JSON in this contract; the validator decides
   Quiet days are normal: most days nothing happens beyond the economy and the weather. */
import { dice } from '../cognition/core/dice.ts';
import { local } from '../memory/chronology.ts';
import type { World } from './index.ts';
import { PEOPLE_DEFS } from '../social/population.ts';
import type { Applied } from './store.ts';

export type EventKind = 'closure' | 'sign' | 'construction' | 'disruption' | 'social' | 'opportunity' | 'community';
/** the contract (what any proposer must send) */
export interface Proposal {
  kind: EventKind;
  what: string;                      // one plain sentence, canonical English
  place?: string;                    // a place id where it happens (closure, sign, construction, disruption)
  people?: string[];                 // characters involved (social, opportunity): jay, noemie, amira, mom, dad, chloe, karim
  startsAt: string; endsAt?: string; // ISO; a closure or construction ends (and is reverted)
  cause: string;                     // why, in the world's terms
  because?: string[];                // earlier events or entities it follows from ("event:…", "place:…")
  sign?: string;                     // what a passer-by sees (a closure, construction, a notice)
  effect?: { mood?: number; stress?: number }; // on the characters involved (social), −0.3…0.3
  visibility: 'public' | 'private';  // public: seen at the place; private: only those involved know (and whom they tell)
}
const KINDS: EventKind[] = ['closure', 'sign', 'construction', 'disruption', 'social', 'opportunity'];
const PEOPLE = [...new Set(['jay', 'noemie', 'amira', 'mom', 'dad', 'chloe', 'karim', 'kevin', 'maude', ...PEOPLE_DEFS.map((p) => p.id)])]; // (beta 10: the neighbourhood's people too)
const KEYS = ['kind', 'what', 'place', 'people', 'startsAt', 'endsAt', 'cause', 'because', 'sign', 'effect', 'visibility'];

/** strict parsing: an object in the contract, or the reasons it isn't (nothing is guessed or repaired) */
export function parseProposal(x: unknown, now: Date): { ok: true; p: Proposal } | { ok: false; reasons: string[] } {
  const R: string[] = []; if (!x || typeof x !== 'object' || Array.isArray(x)) return { ok: false, reasons: ['not an object'] };
  const o = x as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!KEYS.includes(k)) R.push('unknown field: ' + k);
  if (!KINDS.includes(o.kind as EventKind)) R.push('kind must be one of ' + KINDS.join(', '));
  if (typeof o.what !== 'string' || o.what.length < 8 || o.what.length > 200) R.push('what: one sentence, 8–200 characters');
  if (typeof o.cause !== 'string' || o.cause.length < 4 || o.cause.length > 200) R.push('cause: required, up to 200 characters');
  if (o.place !== undefined && (typeof o.place !== 'string' || !/^place:[a-z0-9_-]+$/.test(o.place))) R.push('place must be a place id');
  if (o.people !== undefined && (!Array.isArray(o.people) || o.people.some((p) => !PEOPLE.includes(String(p))))) R.push('people must be among ' + PEOPLE.join(', '));
  const t = Date.parse(String(o.startsAt)); if (!Number.isFinite(t)) R.push('startsAt must be an ISO time'); else if (t < now.getTime() - 6 * 3600e3 || t > now.getTime() + 3 * 864e5) R.push('startsAt must be within 6 hours before and 3 days after now');
  if (o.endsAt !== undefined) { const e = Date.parse(String(o.endsAt)); if (!Number.isFinite(e) || e <= t || e - t > 30 * 864e5) R.push('endsAt must be after startsAt, within 30 days'); }
  if (o.because !== undefined && (!Array.isArray(o.because) || o.because.some((b) => typeof b !== 'string'))) R.push('because must be a list of ids');
  if (o.sign !== undefined && (typeof o.sign !== 'string' || o.sign.length > 80)) R.push('sign: up to 80 characters');
  if (o.effect !== undefined) { const e = o.effect as Record<string, unknown>; if (typeof e !== 'object' || Object.keys(e).some((k) => !['mood', 'stress'].includes(k)) || Object.values(e).some((v) => typeof v !== 'number' || Math.abs(v) > 0.3)) R.push('effect: {mood, stress} each within ±0.3'); }
  if (o.visibility !== 'public' && o.visibility !== 'private') R.push('visibility must be public or private');
  if (['closure', 'sign', 'construction', 'disruption'].includes(String(o.kind)) && !o.place) R.push(o.kind + ' needs a place');
  if (['social', 'opportunity'].includes(String(o.kind)) && !(Array.isArray(o.people) && o.people.length)) R.push(o.kind + ' needs people');
  if (o.kind === 'closure' && !o.endsAt) R.push('a closure needs an end (endsAt)');
  return R.length ? { ok: false, reasons: R } : { ok: true, p: o as unknown as Proposal };
}

/** world sense: does it fit what's true now? (the place exists and isn't gone; not closing what's closed; causes exist) */
export function plausible(p: Proposal, world: World, now: Date): string[] {
  const R: string[] = [];
  if (p.place) { const e = world.get(p.place); if (!e) R.push('no such place: ' + p.place); else { if (e.props.status === 'gone') R.push(p.place + ' is gone'); if (p.kind === 'closure' && e.props.status === 'closed') R.push(p.place + ' is already closed'); if (p.kind === 'closure' && (e.props.kind === 'home' || e.props.kind === 'residence')) R.push('homes don\'t "close"'); if (p.kind === 'construction' && !['street', 'place'].includes(e.type)) R.push('construction happens at a place or street'); } }
  for (const b of p.because || []) if (!world.get(b)) R.push('cause not in the world: ' + b);
  const open = world.store.all('event').filter((e) => e.props.status === 'active' && e.props.place === p.place && p.place && e.props.kind === p.kind);
  if (open.length) R.push('the same thing is already going on at ' + p.place);
  if (Date.parse(p.startsAt) > now.getTime() + 60000 && p.kind !== 'opportunity' && p.kind !== 'social' && p.kind !== 'community') R.push('world changes start now (future events are only social plans or opportunities)');
  return R;
}

let seq = 0;
/** make it happen: the event record, then its consequences, each through the validator (all or nothing) */
export function applyEvent(world: World, p: Proposal, now: Date, source: string): { ok: boolean; id?: string; reasons?: string[] } {
  const why = plausible(p, world, now); if (why.length) { world.store.reject(p.place || 'event:proposal', p, why, source, now); return { ok: false, reasons: why }; }
  const id = 'event:' + local(now).date.replace(/-/g, '') + '-' + (p.kind) + '-' + (++seq).toString(36) + Math.floor(dice(p.what + now.toISOString()) * 1e6).toString(36);
  const at = now.toISOString();
  const r = world.store.apply({ kind: 'create', entity: id, type: 'event', name: p.what.slice(0, 120), props: { kind: p.kind, what: p.what, place: p.place, people: p.people, startsAt: p.startsAt, endsAt: p.endsAt, because: p.because, sign: p.sign, effect: p.effect, visibility: p.visibility, by: source }, at, cause: p.cause, source, key: 'evt:' + p.kind + ':' + (p.place || (p.people || []).join(',')) + ':' + p.startsAt.slice(0, 13) }, now);
  if (!r.ok) return { ok: false, reasons: r.reasons }; if (r.duplicate) return { ok: true, id: r.entity?.id };
  const consequences: Applied[] = [];
  if (p.place && (p.kind === 'closure')) consequences.push(world.store.apply({ kind: 'update', entity: p.place, props: { status: 'closed', sign: p.sign || 'Closed today' }, at, cause: p.what + ' (' + id + ')', source, key: 'evt-apply:' + id }, now));
  else if (p.place && (p.kind === 'sign' || p.kind === 'construction' || p.kind === 'disruption') && p.sign) consequences.push(world.store.apply({ kind: 'update', entity: p.place, props: { sign: p.sign }, at, cause: p.what + ' (' + id + ')', source, key: 'evt-apply:' + id }, now));
  if (consequences.some((c) => !c.ok)) { world.store.apply({ kind: 'remove', entity: id, at, cause: 'its consequences were refused: ' + consequences.flatMap((c) => c.reasons || []).join('; '), source, key: 'evt-undo:' + id }, now); return { ok: false, reasons: consequences.flatMap((c) => c.reasons || []) }; }
  return { ok: true, id };
}

/** events whose time is up end: what they changed goes back, recorded (a closure reopens; a sign comes down) */
export function endEvents(world: World, now: Date): string[] {
  const ended: string[] = [];
  for (const e of world.store.all('event')) {
    if (e.props.status !== 'active' || !e.props.endsAt || Date.parse(String(e.props.endsAt)) > now.getTime()) continue;
    const at = new Date(Math.max(Date.parse(String(e.props.endsAt)), Date.parse(world.store.lastAt(e.id) || '0'))); if (at.getTime() > now.getTime()) continue;
    const pl = typeof e.props.place === 'string' ? world.get(e.props.place) : null;
    if (pl && e.props.kind === 'closure' && pl.props.status === 'closed') world.store.apply({ kind: 'update', entity: pl.id, props: { status: 'active', sign: null }, at: at.toISOString(), cause: 'reopened: ' + e.name + ' is over (' + e.id + ')', source: 'world:events', key: 'evt-end:' + e.id }, now);
    else if (pl && pl.props.sign && pl.props.sign === e.props.sign) world.store.apply({ kind: 'update', entity: pl.id, props: { sign: null }, at: at.toISOString(), cause: 'the sign came down: ' + e.name + ' is over (' + e.id + ')', source: 'world:events', key: 'evt-end:' + e.id }, now);
    world.store.apply({ kind: 'update', entity: e.id, props: { status: 'over' }, at: at.toISOString(), cause: 'it ended', source: 'world:events', key: 'evt-over:' + e.id }, now);
    ended.push(e.id);
  }
  return ended;
}

/** the rules-only world: ordinary things that happen in Verdun, seeded by the day (the same day, the same events) */
export function rulesProposals(world: World, now: Date, period = ''): Proposal[] {
  const L = local(now); const d = (k: string): number => dice('world:' + L.date + period + ':' + k); const out: Proposal[] = []; const iso = now.toISOString();
  const end = (h: number): string => new Date(now.getTime() + h * 3600e3).toISOString();
  const winter = L.m === 12 || L.m <= 3;
  const C: Array<[number, () => Proposal]> = [
    [0.06, () => ({ kind: 'closure', what: 'The dépanneur closed early for inventory', place: 'place:dep', startsAt: iso, endsAt: end(5), cause: 'the owner does inventory once a season', sign: 'Fermé pour inventaire', visibility: 'public' })],
    [0.05, () => ({ kind: 'closure', what: 'Chez Gaby\'s fryer broke; closed until it\'s fixed', place: 'place:gaby', startsAt: iso, endsAt: end(20 + d('fry') * 30), cause: 'the old fryer finally gave out', sign: 'Friteuse brisée, désolé!', visibility: 'public' })],
    [0.04, () => ({ kind: 'construction', what: 'Sidewalk work on Wellington by the Tim Hortons', place: 'place:tims', startsAt: iso, endsAt: end(24 * (3 + Math.floor(d('cw') * 5))), cause: 'the borough\'s sidewalk repairs', sign: 'Travaux: trottoir fermé', visibility: 'public' })],
    [winter ? 0.12 : 0, () => ({ kind: 'sign', what: 'Snow-removal parking ban tonight on his street', place: 'place:home', startsAt: iso, endsAt: end(14), cause: 'snow removal after the last storm', sign: 'Remorquage: déneigement ce soir', visibility: 'public' })],
    [0.05, () => ({ kind: 'disruption', what: 'The green line is slowed down between Lionel-Groulx and Atwater', place: 'place:dawson', startsAt: iso, endsAt: end(3), cause: 'a train broke down at Atwater', sign: 'Ligne verte: service ralenti', visibility: 'public' })],
    [0.05, () => ({ kind: 'social', what: 'Jay and Maude had a big fight', people: ['jay', 'maude'], startsAt: iso, cause: 'Jay forgot their anniversary plans', effect: { mood: -0.2, stress: 0.15 }, visibility: 'private' })],
    [0.04, () => ({ kind: 'opportunity', what: 'Noémie\'s band got booked for a show at the bar in the Mile End', people: ['noemie'], startsAt: new Date(now.getTime() + 2 * 864e5).toISOString(), cause: 'the bar had a cancellation', effect: { mood: 0.2 }, visibility: 'private' })],
    [0.04, () => ({ kind: 'social', what: 'Chloé made the volleyball team\'s starting line-up', people: ['chloe'], startsAt: iso, cause: 'her coach noticed her serves', effect: { mood: 0.2 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'social', what: 'His dad got a big contract for Électrique Bergeron', people: ['dad'], startsAt: iso, cause: 'a contractor he knows recommended him', effect: { mood: 0.15, stress: 0.1 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'social', what: 'Amira\'s film photos were picked for a student exhibit', people: ['amira'], startsAt: iso, cause: 'her teacher submitted them', effect: { mood: 0.2 }, visibility: 'private' })],
    /* (beta 18) more of ordinary life: small things that happen in a neighbourhood every day, each with its cause */
    [winter ? 0.05 : 0.02, () => ({ kind: 'disruption', what: 'A power outage on part of his street', place: 'place:home', startsAt: iso, endsAt: end(1 + d('po') * 2), cause: winter ? 'ice on the lines after the freezing rain' : 'Hydro-Québec repairing a transformer', sign: 'Panne de courant', visibility: 'public' })],
    [0.04, () => ({ kind: 'disruption', what: 'The 58 bus is on a detour', place: 'place:tims', startsAt: iso, endsAt: end(4), cause: 'a water main repair on Wellington', sign: 'Détour: ligne 58', visibility: 'public' })],
    [0.03, () => ({ kind: 'disruption', what: 'A fire alarm emptied Dawson for half an hour', place: 'place:dawson', startsAt: iso, endsAt: end(0.6), cause: 'someone burned popcorn in the cafeteria microwave', visibility: 'public' })],
    [0.04, () => ({ kind: 'sign', what: 'Café Rapido has a new seasonal drink on the board', place: 'place:cafe', startsAt: iso, endsAt: end(24 * 14), cause: winter ? 'the winter menu' : 'the owner trying something new', sign: winter ? 'Nouveau: latte érable-cannelle' : 'Nouveau: limonade lavande', visibility: 'public' })],
    [0.05, () => ({ kind: 'sign', what: 'Chez Gaby\'s special of the day is on the chalkboard', place: 'place:gaby', startsAt: iso, endsAt: end(10), cause: 'Gaby had extra smoked meat', sign: 'Spécial: poutine smoked meat', visibility: 'public' })],
    [0.03, () => ({ kind: 'closure', what: 'The library closed early for staff training', place: 'place:library', startsAt: iso, endsAt: end(6), cause: 'the borough\'s training day', sign: 'Fermeture hâtive: formation', visibility: 'public' })],
    [0.03, () => ({ kind: 'construction', what: 'A water main break dug up the corner by the pharmacy', place: 'place:pharmacy', startsAt: iso, endsAt: end(24 * (1 + Math.floor(d('wm') * 3))), cause: winter ? 'an old pipe cracked in the cold' : 'an old pipe gave out', sign: 'Bris d\'aqueduc', visibility: 'public' })],
    [0.03, () => ({ kind: 'closure', what: 'The barber is closed today', place: 'place:barber', startsAt: iso, endsAt: end(12), cause: 'the barber is at his daughter\'s graduation', sign: 'Fermé aujourd\'hui', visibility: 'public' })],
    [0.04, () => ({ kind: 'social', what: 'His mom had a really hard shift at the clinic', people: ['mom'], startsAt: iso, cause: 'two nurses called in sick', effect: { mood: -0.15, stress: 0.2 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'social', what: 'His dad\'s work truck broke down', people: ['dad'], startsAt: iso, cause: 'the transmission, again', effect: { mood: -0.15, stress: 0.15 }, visibility: 'private' })],
    [0.04, () => ({ kind: 'social', what: 'Jay aced a practical test at his DEP', people: ['jay'], startsAt: iso, cause: 'he rebuilt a brake system faster than anyone', effect: { mood: 0.2 }, visibility: 'private' })],
    [0.04, () => ({ kind: 'social', what: 'Drama in Chloé\'s friend group', people: ['chloe'], startsAt: iso, cause: 'a group chat screenshot got around', effect: { mood: -0.2, stress: 0.1 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'social', what: 'Noémie\'s band rehearsal got cancelled', people: ['noemie'], startsAt: iso, cause: 'their drummer has the flu', effect: { mood: -0.05 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'social', what: 'Amira found a great second-hand film camera', people: ['amira'], startsAt: iso, cause: 'a garage sale in Pointe-Saint-Charles', effect: { mood: 0.2 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'opportunity', what: 'Karim could use extra hands at the shop this week', people: ['karim'], startsAt: new Date(now.getTime() + 864e5).toISOString(), cause: 'a school board dropped off twenty laptops', effect: { stress: 0.1 }, visibility: 'private' })],
    [0.03, () => ({ kind: 'sign', what: 'Haddad Informatique put up a "help wanted" sign', place: 'place:shop', startsAt: iso, endsAt: end(24 * 10), cause: 'Karim is busier than he can handle', sign: 'On embauche / Help wanted', visibility: 'public' })]
  ];
  C.forEach(([p, make], i) => { if (p && d('c' + i) < p) { const x = make(); if (!plausible(x, world, now).length) out.push(x); } }); // (the rules know the world: nothing that doesn't fit)
  return out.slice(0, period ? 1 : 2); // (most of the day: nothing, or one thing)
}
/** what's on the neighbourhood calendar two days from now (announced: posters, the borough's page), not yet in the world */
export function calendarProposals(world: World, now: Date): Proposal[] {
  return communityCalendar(world, new Date(now.getTime() + 2 * 864e5)).filter((x) => !plausible(x, world, now).length && !world.store.all('event').some((e) => e.props.what === x.what && e.props.startsAt === x.startsAt));
}

/** (4.6.0 beta 7) the neighbourhood's own calendar: what's on, like any borough (the Christmas market, a choir concert,
 *  a free show, pickup hockey when it's cold, a tournament at the game store). Fixed dates and rules, not dice */
export function communityCalendar(world: World, at: Date): Proposal[] {
  const L = local(at); const day = (h: number, m = 0): string => { const base = Date.parse(L.date + 'T12:00:00Z'); const off = local(new Date(base)).h - 12; return new Date(base + ((h - 12 - off) * 60 + m) * 60000).toISOString(); };
  const wd = new Date(L.date + 'T12:00:00Z').getUTCDay(); const out: Proposal[] = [];
  const ev = (what: string, place: string, from: number, to: number, cause: string): void => { if (world.get(place)) out.push({ kind: 'community', what, place, startsAt: day(from), endsAt: day(to), cause, visibility: 'public' }); };
  if (L.m === 12 && L.d <= 21 && (wd === 6 || wd === 0)) ev('The Christmas market at the community centre', 'place:community', 10, 17, 'the community centre\'s December weekends');
  if (L.m === 12 && L.d >= 10 && L.d <= 16 && wd === 0) ev('A Christmas choir concert at the church (free)', 'place:church', 15, 17, 'the parish choir\'s December concert');
  if (wd === 5 && L.d > new Date(Date.UTC(L.y, L.m, 0)).getUTCDate() - 7) ev('The monthly Smash tournament at Pixel Échange', 'place:games', 18, 22, 'the last Friday of the month');
  if ((wd === 4 || wd === 6) && (L.m === 1 || L.m === 2 || (L.m === 12 && L.d >= 15))) ev('Pickup hockey at the outdoor rink', 'place:rink', 19, 22, 'the regulars, when the rink is frozen');
  if (wd === 4 && L.m !== 7 && L.m !== 8 && dice('culture-show:' + L.date) < 0.5) ev('A free show at the cultural centre', 'place:culture', 19, 21, 'the borough\'s free series');
  /* (beta 19) Montréal's year, at its real places and approximate real dates (what he'd plan around or talk about); beta 21: Igloofest, the Fête des neiges, Osheaga and the Grand Prix too */
  const md = L.date.slice(5);
  if ((L.m >= 10 || L.m <= 4) && !(L.m === 4 && L.d > 18) && [2, 4, 6].includes(wd) && dice('habs-home:' + L.date) < 0.55) ev('A Canadiens home game at the Bell Centre', 'place:bell_centre', 19, 22, 'the NHL season (about 41 home games, October to April)');
  if (md >= '06-12' && md <= '06-21') ev('Les Francos: free outdoor shows in the Quartier des spectacles', 'place:uqam', 17, 23, 'the Francos de Montréal, every June');
  if ((md >= '06-26' || md <= '07-05') && L.m >= 6 && L.m <= 7 && !(L.m === 6 && L.d < 26) && !(L.m === 7 && L.d > 5)) ev('The Jazz Fest: free outdoor stages in the Quartier des spectacles', 'place:uqam', 12, 23, 'the Festival International de Jazz, late June to early July');
  if (md >= '07-15' && md <= '07-28') ev('Just for Laughs: street shows in the Quartier des spectacles', 'place:uqam', 18, 23, 'Juste pour rire, every July');
  if (L.m === 3 && wd === 6 && L.d <= 7) ev('Nuit blanche: the whole downtown open all night (Montréal en lumière)', 'place:uqam', 20, 27, 'Montréal en lumière\'s all-nighter, early March');
  { const nthDow = (m: number, dow: number, n: number): number => { const first = new Date(Date.UTC(L.y, m - 1, 1)).getUTCDay(); return 1 + ((dow - first + 7) % 7) + (n - 1) * 7; };
    if ((L.m === 1 && L.d >= 15) || (L.m === 2 && L.d <= 7)) { if ([4, 5, 6].includes(wd)) ev('Igloofest: an outdoor electronic music party in the snow', 'place:old_port', 20, 25, 'Igloofest, Thursday to Saturday nights in late January'); }
    if (L.m === 1 && (wd === 6 || wd === 0) && L.d >= 15) ev('The Fête des neiges on Île Sainte-Hélène', 'place:parc_jean_drapeau', 10, 17, 'the Fête des neiges, January weekends');
    { const sun = nthDow(5, 0, 4); if (L.m === 5 && L.d >= sun - 2 && L.d <= sun) ev('The Canadian Grand Prix on the Gilles-Villeneuve circuit', 'place:parc_jean_drapeau', 10, 18, 'Formula 1 in Montréal, late May since 2026'); }
    { const fri = nthDow(8, 5, 1); if (L.m === 8 && L.d >= fri && L.d <= fri + 2) ev('Osheaga: three days of music at Parc Jean-Drapeau', 'place:parc_jean_drapeau', 12, 23, 'Osheaga, the first weekend of August'); } }
  if (md === '06-24') ev('Fête nationale: a free show and fireworks in the park', 'place:park', 19, 23, 'the Saint-Jean, June 24');
  if (md === '07-01') ev('Moving day: trucks, couches on the sidewalks, everybody moving', 'place:home', 7, 21, 'July 1, Québec\'s moving day');
  if (md === '10-31') ev('Halloween: kids trick-or-treating up and down the street', 'place:home', 17, 20, 'October 31');
  if (L.m === 11 && wd === 5 && L.d >= 23 && L.d <= 29) ev('Black Friday sales at Alexis Nihon', 'place:alexis_nihon', 9, 21, 'the day after American Thanksgiving');
  return out;
}
