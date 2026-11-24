/* Stable ids for everything in Félix's world (Félix plan, step 1.9).

   A typed id is `<kind>:<key>`: person:jay, place:jay (Jay's house), activity:noemie_show, goal:noemie_show,
   object:laptop, user:<who>, memory:m-…, event:…. The kind is part of the id because bare keys already collide (jay
   is a person and a place; noemie_show an activity and a goal; code an activity and an interest).

   Rules (`isTypedId`):
     - kind: one of KINDS
     - key: lowercase letters, digits, "_" and "-" (1–80), except user keys (the relay's keyed id) and memory keys, which
       keep the characters they were made with (letters, digits, "-", "_")
     - an id never changes and is never reused for something else; a renamed thing keeps its id

   Existing records keep their bare keys where the field already says the kind (Memory.people holds person keys,
   LifeState.place a place key, LifeEvent.activity an activity key): `typed('person', 'jay')` turns one into a typed id
   when it has to stand alone (a world record, a state-change log, a cross-reference). Everything new from Phase 3 on
   (world entities, events, experiences) uses typed ids directly. `registry()` lists every id that exists today, and
   the tests check they're all valid and unique. */
import crypto from 'node:crypto';
import { PEOPLE, INTERESTS } from '../identity/profile.ts';
import { PLACES, ACTIVITIES, START_OBJECTS, START_GOALS } from '../life/world.ts';

export const KINDS = ['person', 'user', 'place', 'activity', 'object', 'goal', 'interest', 'memory', 'event', 'experience', 'belief', 'prediction', 'task', 'thread', 'snapshot', 'area', 'street', 'station', 'line', 'feature', 'price', 'condition'] as const;
export type Kind = (typeof KINDS)[number];
export type TypedId = `${Kind}:${string}`;

const KEY = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const LOOSE_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/; // (user keys from the relay, memory ids)
const LOOSE: Kind[] = ['user', 'memory', 'event', 'experience', 'prediction', 'task', 'thread', 'snapshot'];

export function typed(kind: Kind, key: string): TypedId {
  const id = kind + ':' + key;
  if (!isTypedId(id)) throw new Error('not a valid ' + kind + ' id: ' + JSON.stringify(key));
  return id as TypedId;
}
export function isTypedId(id: string): id is TypedId {
  const i = id.indexOf(':'); if (i < 1) return false;
  const kind = id.slice(0, i) as Kind, key = id.slice(i + 1);
  if (!(KINDS as readonly string[]).includes(kind)) return false;
  return (LOOSE.includes(kind) ? LOOSE_KEY : KEY).test(key);
}
export function parseId(id: string): { kind: Kind; key: string } | null { if (!isTypedId(id)) return null; const i = id.indexOf(':'); return { kind: id.slice(0, i) as Kind, key: id.slice(i + 1) }; }

/** a new id for something that happens (an event, an experience…): time-ordered, then random, never reused */
export function newTypedId(kind: Kind, now = new Date()): TypedId {
  return typed(kind, now.getTime().toString(36).padStart(9, '0') + '-' + crypto.randomBytes(4).toString('hex'));
}

/** every id that exists today in his identity and world (the tests check validity and uniqueness) */
export function registry(): TypedId[] {
  return [
    typed('person', 'felix'), ...PEOPLE.map((p) => typed('person', p.id)), ...PLACES.map((p) => typed('place', p.id)), ...ACTIVITIES.map((a) => typed('activity', a.id)),
    ...START_OBJECTS.map((o) => typed('object', o.id)), ...START_GOALS.map((g) => typed('goal', g.id)), ...INTERESTS.map((i) => typed('interest', i.id)),
    ...(['training', 'school', 'phone', 'sleep', 'noemie'] as const).map((b) => typed('belief', b))
  ];
}
