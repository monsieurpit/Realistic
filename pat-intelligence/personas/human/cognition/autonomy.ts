/* Félix's mind between scenes and in his sleep (research Phase 5: docs/research/PHASE-5-AUTONOMY.md).

   Awake, between scenes, his core runs only when something is unresolved — never on a timer for its own sake:
     - a reading he hasn't settled (an ambiguous thing he took in quickly, confidence < 0.55, in the last day): he keeps
       thinking about it (rumination / reappraisal: it re-enters his workspace, brings memories back, and his reading can
       change and firm up)
     - homework due within a day and a half that isn't half done (prospective memory: the deadline comes to mind)
     - Noémie's show within two days (anticipation)
   Each thing at most once every 3 hours; at most two per idle moment; at most one idle moment every 10 minutes. With
   nothing unresolved there's no cycle at all (no CPU, no log).

   Asleep, once a night, memory consolidation (no model):
     - the day's episodes become a gist ("Monday: classes, Rocket League with Jay, skipped his workout"), linked to them,
       marked as his summary (provenance "inferred"); the small episodes then fade faster (the gist stays)
     - what repeated experience taught him becomes general knowledge about himself: when his learned enjoyment of an
       activity (Phase 4) differs clearly from what he expected at first, a preference memory ("turns out I don't enjoy
       X as much as I think"), replacing the older one (superseded, never deleted) */
import { newId } from '../memory/store.ts';
import { local } from '../memory/chronology.ts';
import type { MemoryStore } from '../memory/store.ts';
import type { Memory } from '../types.ts';
import type { Mind } from '../life/mind.ts';
import type { Predictor } from './predict.ts';
import type { Content, CoreState, Topic } from './core/types.ts';

const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const IDLE_EVERY_MIN = 10, REVISIT_H = 3;

/** what's unresolved right now (seeds for an idle cycle), given when each was last revisited */
export function unresolved(core: CoreState, mind: Mind, now: Date, seen: Record<string, string>): Array<Omit<Content, 'id' | 'at'> & { key: string }> {
  const out: Array<Omit<Content, 'id' | 'at'> & { key: string }> = [];
  const fresh = (k: string): boolean => !seen[k] || now.getTime() - Date.parse(seen[k]) > REVISIT_H * 3600e3;
  for (const [ref, r] of Object.entries(core.readings)) {
    if (r.encoded || r.confidence >= 0.55 || now.getTime() - Date.parse(r.at) > 864e5 || !fresh('r:' + ref)) continue;
    out.push({ key: 'r:' + ref, kind: 'thought', topic: r.topic, ref, text: 'Keeps thinking about it: ' + r.about, textFr: 'Repense à ça : ' + r.about, provenance: 'recalled', confidence: r.confidence, strength: 0.3 + (0.55 - r.confidence), valence: r.valence, people: r.topic === 'noemie' ? ['noemie'] : undefined });
  }
  for (const t of mind.pending(now)) {
    const days = (Date.parse(t.due + 'T23:59:00') - now.getTime()) / 864e5;
    if (!t.remembered || days > 1.5 || t.progress >= 0.5 || !fresh('t:' + t.id)) continue;
    out.push({ key: 't:' + t.id, kind: 'worry', topic: 'school', text: t.text + ' is due ' + (days < 1 ? 'tomorrow' : WD[new Date(t.due + 'T12:00:00Z').getUTCDay()]) + ' and he\'s not even halfway', textFr: t.textFr + ' est pour ' + (days < 1 ? 'demain' : 'bientôt') + ' pis il est même pas à moitié', provenance: 'recalled', confidence: 1, strength: 0.45 + (1.5 - days) * 0.2, valence: -0.3, bears: { study: 0.5 } });
  }
  const show = (Date.parse('2026-12-05T20:00:00-05:00') - now.getTime()) / 864e5;
  if (show > 0 && show < 2 && fresh('show')) out.push({ key: 'show', kind: 'worry', topic: 'noemie' as Topic, text: 'Noémie\'s show is ' + (show < 1 ? 'tomorrow' : 'in two days') + ': is he actually going to talk to her?', textFr: 'Le show de Noémie est ' + (show < 1 ? 'demain' : 'dans deux jours') + ' : va-tu vraiment lui parler?', provenance: 'recalled', confidence: 1, strength: 0.5, valence: -0.1, people: ['noemie'] });
  return out.sort((a, b) => b.strength - a.strength).slice(0, 2);
}

/** consolidation for one day (his night): a gist of the day, faster fading of its small episodes, and what repeated
 *  experience taught him about what he enjoys. Returns what was made. */
export function consolidate(store: MemoryStore, predictor: Predictor, day: string, now: Date, names: Record<string, string>): { gist: Memory | null; preferences: Memory[]; faded: number } {
  const all = store.view(null);
  const eps = all.filter((m) => m.source === 'life' && m.kind === 'daily' && m.status === 'active' && m.provenance !== 'inferred' && !m.tags.includes('gist') && m.when.start.length > 10 && localDate(m.when.start) === day);
  let gist: Memory | null = null; let faded = 0;
  if (eps.length >= 3 && !all.some((m) => m.tags.includes('gist') && m.tags.includes(day))) {
    const bits = eps.sort((a, b) => a.when.start.localeCompare(b.when.start)).map((m) => m.summary.replace(/\s*\(.*?\)\s*$/, '').replace(/^./, (c) => c.toLowerCase())).slice(0, 6);
    gist = { id: newId('g'), kind: 'daily', summary: WD[new Date(day + 'T12:00:00Z').getUTCDay()] + ' ' + day.slice(5) + ': ' + bits.join('; '), detail: 'How I remember that day as a whole (put together while I slept, from what happened).', lang: 'en', when: { start: day, precision: 'day' }, recordedAt: now.toISOString(), source: 'life', provenance: 'inferred', people: [...new Set(eps.flatMap((m) => m.people))], places: [...new Set(eps.flatMap((m) => m.places))], tags: ['gist', day], importance: 0.35, feelings: {}, valence: Math.max(-1, Math.min(1, eps.reduce((s, m) => s + m.valence, 0) / eps.length)), vividness: 0.7, links: eps.map((m) => m.id), status: 'active', scope: 'self', confidence: 0.9, recalls: 0 };
    store.add(gist);
    for (const m of eps) if (m.importance < 0.3 && !m.permanent) { store.touch(m.id, { vividness: Math.round(m.vividness * 0.8 * 100) / 100, links: [...m.links, gist.id] }); faded++; }
  }
  const preferences: Memory[] = [];
  for (const [key, m] of Object.entries(predictor.s.models)) {
    // (everything turns out a bit less fun than he expects — the impact bias, which his priors carry: that's not a
    // preference. A preference is when an activity differs from what he expects beyond that general optimism.)
    if (!key.startsWith('enjoy:') || m.n < 4) continue;
    const general = generalBias(predictor); const own = m.mean - m.prior - general;
    if (Math.abs(own) < 0.12) continue;
    const id = key.slice(6); const name = (names[id] || id.replace(/_/g, ' ')).replace(/\byour\b/g, 'my').replace(/\byou\b/g, 'me'); const less = own < 0;
    const summary = less ? 'I don\'t enjoy ' + name + ' as much as I think I will' : 'I enjoy ' + name + ' more than I expect to';
    const old = all.find((x) => x.status === 'active' && x.tags.includes('pref:' + id));
    if (old && old.summary === summary) continue;
    if (old) store.touch(old.id, { status: 'superseded' });
    const pm: Memory = { id: newId('p'), kind: 'preference', summary, detail: 'Learned from doing it ' + m.n + ' times (expected about ' + m.prior + ', it\'s more like ' + m.mean + ').', lang: 'en', when: { start: day, precision: 'day' }, recordedAt: now.toISOString(), source: 'life', provenance: 'inferred', people: [], places: [], tags: ['pref:' + id, 'learned'], importance: 0.35, feelings: {}, valence: less ? -0.2 : 0.3, vividness: 0.6, links: [], status: 'active', scope: 'self', confidence: Math.min(0.9, 0.4 + m.n * 0.05), recalls: 0, supersedes: old ? old.id : undefined };
    store.add(pm); preferences.push(pm);
  }
  return { gist, preferences, faded };
}

/** how much less fun things turn out than he expects, on average over everything (his general optimism) */
function generalBias(p: Predictor): number { const ms = Object.entries(p.s.models).filter(([k, m]) => k.startsWith('enjoy:') && m.n >= 2).map(([, m]) => m.mean - m.prior); return ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0; }
function localDate(iso: string): string { return local(new Date(iso)).date; }
