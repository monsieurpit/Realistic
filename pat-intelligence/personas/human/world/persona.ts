/* The World Persona (Félix plan 6.2–6.6, W01). The world's own intelligence: not Félix, not a narrator, not a storyteller
   aiming for drama. It looks at the state of Verdun and the people in it and proposes the ordinary things that would
   plausibly happen next, in the event contract (world/events.ts), as JSON. It never decides: the strict parser and the
   validator do, and what they refuse is logged with the reasons. English only (plan W09).

   Its context (6.4) is built from world state and the characters' PUBLIC lives (where they are in their week, their
   goals, how their days have been going), and never from Félix's private state: his memories, mind, dreams, readings or
   emotions are not in it (a test checks). It knows what the world knows, not what he thinks.

   Scheduling (6.6): it shares the loaded model (decision D4; the measurement in docs/FELIX-WORLD.md §10 found no reason
   for a seventh slot), on the "other" slot, at most once every 3 hours and 4 times a day, only when LIFE runs with the
   model (people always go first: a message aborts it), and it backs off after a failure or a slow call. Without the
   model, the rules-only world (events.ts › rulesProposals) takes its place. */
import type { Model } from '../../../inference/model.ts';
import { complete, parseJson } from '../../../inference/llm.ts';
import { SLOT } from '../../../inference/slots.ts';
import { log } from '../../../config.ts';
import { local } from '../memory/chronology.ts';
import type { World } from './index.ts';
import type { Characters } from '../social/characters.ts';
import { CHARACTERS } from '../social/characters.ts';
import { parseProposal, type Proposal } from './events.ts';
import { PEOPLE_DEFS, Population } from '../social/population.ts';

export const WORLD_SYSTEM = `You are the World of a long-running simulation of Verdun, a neighbourhood of Montréal, in late 2026. You are not a character and not a storyteller: you keep the world going, the way ordinary life does.
Your job right now: propose what plausibly happens in the next few hours, given the state of the world below. Usually that's nothing, or one small thing.
Rules:
- Ordinary, local, believable: a shop closes early, a sign goes up, roadwork, a slow metro, something happens in someone's own life. No drama for its own sake, no crimes, no disasters, nothing involving Félix (he lives his own life; you never decide anything for him).
- Every proposal has a cause in the world, and builds on what is already going on when it fits (use "because" with the ids shown).
- Places and people must be ones listed below (the neighbourhood people too: something in their own lives, or a business they run: "social" or "opportunity" with their id). Times are ISO, within the next 3 days.
- Answer with JSON only: {"proposals": [ ... ]} with 0 to 2 items, each:
{"kind": "closure|sign|construction|disruption|social|opportunity", "what": "one plain sentence", "place": "place:… (for closure, sign, construction, disruption)", "people": ["jay"…] (for social, opportunity), "startsAt": "ISO", "endsAt": "ISO (a closure must end)", "cause": "why", "because": ["event:…" or "place:…"], "sign": "what a passer-by reads (optional)", "effect": {"mood": -0.3…0.3, "stress": -0.3…0.3} (social only), "visibility": "public|private"}
An empty list is a perfectly good answer.`;

/** what the World Persona sees: the world's state and people's public lives, never Félix's private state */
export function worldContext(world: World, chars: Characters, now: Date): string {
  const L = local(now); const c = world.conditions();
  const places = world.store.all('place').filter((p) => p.id !== 'place:home').map((p) => p.id + ' — ' + p.name + (p.props.status === 'closed' ? ' [CLOSED' + (p.props.sign ? ': ' + p.props.sign : '') + ']' : p.props.sign ? ' [sign: ' + p.props.sign + ']' : ''));
  const events = world.store.all('event').filter((e) => e.props.status === 'active' || Date.parse(e.updatedAt) > now.getTime() - 3 * 864e5).slice(-10).map((e) => e.id + ' — ' + e.name + ' (' + e.props.status + (e.props.endsAt ? ', until ' + String(e.props.endsAt).slice(0, 16) : '') + ')');
  const recent = world.store.history({ limit: 12 }).filter((h) => h.source !== 'authored' && !h.entity.startsWith('person:felix')).map((h) => h.at.slice(0, 16) + ' ' + h.entity + ': ' + h.cause);
  const people = CHARACTERS.map((ch) => { const w = ch.where(now); const st = chars.s[ch.id]; return ch.id + ' (' + ch.name + '): ' + w.doing + '; goals: ' + ch.goals.join(', ') + '; their days lately: ' + (st.mood > 0.65 ? 'good' : st.mood < 0.4 ? 'rough' : 'ordinary') + (st.stress > 0.5 ? ', stressed' : ''); }).concat(['karim (Karim Haddad, owns the shop)', 'maude (Jay\'s girlfriend)', 'kevin (Kevin Nguyen, a friend at Polytechnique)']);
  return ['Now: ' + now.toISOString() + ' (' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][L.wd] + ' ' + L.date + ', ' + L.h + ':' + String(L.min).padStart(2, '0') + ' in Montréal). Season: ' + (c.season || '?') + (c.weather ? '; weather: ' + c.weather.now + ', ' + c.weather.tempC + '°C' : '') + (c.groundSnow ? '; snow on the ground' : ''),
    'Places:\n' + places.join('\n'), 'Going on:\n' + (events.join('\n') || '(nothing)'), 'Recent world changes:\n' + (recent.join('\n') || '(none)'), 'People:\n' + people.join('\n'), 'Neighbourhood people (their public lives):\n' + neighbours(now).join('\n')].join('\n\n');
}

/** (beta 10) the neighbourhood's people as the world knows them: their role, where they are now, what they want; a dozen at most (the ones out and about) */
function neighbours(now: Date): string[] {
  const pop = new Population(null); return PEOPLE_DEFS.filter((p) => pop.isHere(p.id, now) || !p.arrives).map((p) => { const w = pop.where(p.id, now); return w.asleep ? null : p.id + ' (' + p.name + ', ' + p.age + '): ' + p.role + '; now ' + w.doing + '; wants to ' + p.goal; }).filter((x): x is string => !!x).slice(0, 14);
}
export interface PersonaState { calls: Array<{ at: string; ms: number; ok: boolean; proposed: number; accepted: number }>; backoffUntil?: string }
/** may it run now? (budget, back-off) */
export function mayRun(s: PersonaState, now: Date): boolean {
  if (s.backoffUntil && Date.parse(s.backoffUntil) > now.getTime()) return false;
  const day = s.calls.filter((c) => now.getTime() - Date.parse(c.at) < 864e5); const last = s.calls[s.calls.length - 1];
  return day.length < 4 && (!last || now.getTime() - Date.parse(last.at) >= 3 * 3600e3);
}

/** ask the World Persona; returns the proposals that passed strict parsing (and the refusals) */
export async function propose(model: Model, world: World, chars: Characters, now: Date, s: PersonaState, signal?: AbortSignal): Promise<{ proposals: Proposal[]; refused: Array<{ raw: unknown; reasons: string[] }>; ms: number }> {
  const t0 = Date.now(); let ok = false; const refused: Array<{ raw: unknown; reasons: string[] }> = []; const out: Proposal[] = [];
  try {
    const r = await complete(model, [{ role: 'system', content: WORLD_SYSTEM }, { role: 'user', content: worldContext(world, chars, now) + '\n\nWhat happens next? JSON only.' }], { temperature: 0.7, maxTokens: 400, slot: SLOT.other, timeoutMs: 90000, signal });
    const j = parseJson<{ proposals?: unknown[] }>(String(r.text || ''));
    if (!j || !Array.isArray(j.proposals)) refused.push({ raw: String(r.text || '').slice(0, 300), reasons: ['not {"proposals": [...]}'] });
    else for (const x of j.proposals.slice(0, 3)) { const p = parseProposal(x, now); if (p.ok) out.push(p.p); else refused.push({ raw: x, reasons: p.reasons }); }
    ok = true;
  } catch (e) { if (!(signal && signal.aborted)) log('world persona: ' + (e as Error).message); }
  const ms = Date.now() - t0;
  s.calls = [...s.calls, { at: now.toISOString(), ms, ok, proposed: out.length + refused.length, accepted: 0 }].slice(-60);
  if (!ok || ms > 60000) s.backoffUntil = new Date(now.getTime() + 6 * 3600e3).toISOString(); // (failed or slow: leave the Mac alone for a while)
  return { proposals: out, refused, ms };
}
