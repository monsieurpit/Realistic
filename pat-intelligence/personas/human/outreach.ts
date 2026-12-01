/* Félix texts first (Pat Intelligence 4.5). After a scene of his life (life/engine.ts), he may decide to message someone he
   talks with — because of something that happened in his day, to follow up on news they told him, or because he misses
   talking to people. Never on a timer, and never spam:

   1. deterministic checks first (no model): a waking, free moment (not in class, at work or asleep); someone he really talks
      with (a few messages, the last one not too long ago); they didn't just text (no barging in mid-conversation), his own
      last message isn't still waiting for an answer (no double texting), and he hasn't texted them first in the last day
   2. a reason, scored: something notable from his day he hasn't told them; news of theirs (an interview, an exam…) that
      happened and that he hasn't asked about; or he's lonely or bored and it's been a couple of days. Their bond counts too.
      Only a good enough reason, and only sometimes (a person doesn't text every time they could)
   3. only then the model writes the text, in his voice, in the language they talk in; it's checked like his replies
   4. the message gets an id decided BEFORE it's written (the scene and the person): a retry, a crash or a restart can never
      send it twice. It goes into the shared thread (threads.ts), on his timeline, and into an outbox kept on disk that
      server.ts hands to the PatOS server, which pushes a notification to that person's devices (pat-relay.js). */
import path from 'node:path';
import type { Model } from '../../inference/model.ts';
import { complete } from '../../inference/llm.ts';
import { SLOT } from '../../inference/slots.ts';
import { log } from '../../config.ts';
import { readJson, writeJson } from './persistence.ts';
import { ageOn, local } from './memory/chronology.ts';
import type { MemoryStore } from './memory/store.ts';
import type { FeelingsStore, RelationshipStore } from './emotion/state.ts';
import type { Life } from './life/engine.ts';
import { lastScene } from './life/schedule.ts';
import type { Threads, Thread } from './threads.ts';
import { IDENTITY } from './identity/profile.ts';
import { tidy, tellsOf, leaks, oneDraft } from './style/tells.ts';
import { mainLanguage } from './language/detect.ts';
import { quebecize } from './language/quebec/index.ts';

export interface Outgoing { id: string; who: string; name: string; text: string; at: string }
interface Deps { threads: Threads; life: Life; store: MemoryStore; feelings: FeelingsStore; relationships: RelationshipStore; chat: () => Model; /** (beta 17) what they said was coming up (conversation/loops.ts), and saving it */ loops?: import('./conversation/loops.ts').Loops; saveLoops?: () => void }
interface Reason { kind: 'share' | 'follow' | 'miss' | 'apology' | 'confirm'; text: string; key: string; score: number }

function dice(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; }

export class Outreach {
  private file: string; private deps: Deps;
  constructor(dir: string, deps: Deps) { this.file = path.join(dir, 'outbox.json'); this.deps = deps; }
  /** messages he sent first that the PatOS server hasn't confirmed yet (it pushes the notification) */
  outbox(): Outgoing[] { return readJson<Outgoing[]>(this.file, []); }
  delivered(ids: string[]): void { const keep = this.outbox().filter((o) => !ids.includes(o.id)); writeJson(this.file, keep); }
  private queue(o: Outgoing): void { const l = this.outbox(); if (!l.some((x) => x.id === o.id)) { l.push(o); writeJson(this.file, l.slice(-50)); } }

  /** the reasons he'd have to text this person now (empty: none worth it) */
  reasons(t: Thread, now: Date): Reason[] {
    const out: Reason[] = []; const last = t.messages[t.messages.length - 1]; const lastAt = last ? Date.parse(last.at) : 0;
    const sit = this.deps.life.situation(now);
    for (const e of (sit ? sit.earlier : [])) if (!t.shared.includes('e' + e.id) && Date.parse(e.at) > lastAt) out.push({ kind: 'share', text: 'something that happened earlier: ' + e.text, key: 'e' + e.id, score: 0.62 });
    const today = local(now).date;
    // (Félix plan 5.7) his commitments with them: he let them down (an apology), or a plan with them is coming up (still on?)
    for (const c of this.deps.life.commitments.s.items) {
      if (c.to !== 'user:' + t.who) continue;
      if (c.status === 'broken' && !(c.consequences || []).includes('apology') && c.resolvedAt && now.getTime() - Date.parse(c.resolvedAt) < 2 * 864e5) out.push({ kind: 'apology', text: 'you said you would (' + c.text + ') and you didn\'t: say sorry, simply, and offer to make it up', key: c.id, score: 0.95 });
      if (c.status === 'open' && c.date === today && c.minute !== null) { const L = local(now); const ahead = c.minute - (L.h * 60 + L.min); if (ahead >= 60 && ahead <= 180 && !(c.consequences || []).includes('confirm')) out.push({ kind: 'confirm', text: 'you have a plan with them in a bit (' + c.text + '): check it\'s still on', key: c.id, score: 0.72 }); }
    }
    for (const m of this.deps.store.view(t.who)) {
      if (m.scope !== 'user:' + t.who || m.importance < 0.4 || t.followed.includes(m.id)) continue;
      const d = m.when.start.length > 10 ? local(new Date(m.when.start)).date : m.when.start.slice(0, 10);
      if (d.length !== 10 || d > today || (Date.parse(today) - Date.parse(d)) / 864e5 > 3 || Date.parse(m.recordedAt) > now.getTime() - 6 * 3600e3) continue;
      out.push({ kind: 'follow', text: 'they told you about this and it has happened now, ask how it went: ' + m.summary, key: m.id, score: 0.7 });
    }
    for (const l of this.deps.loops ? this.deps.loops.due(t.who, now) : []) if (!t.followed.includes(l.id)) out.push({ kind: 'follow', text: 'they told you about ' + l.text + ' and it has happened now: ask how it went', key: l.id, score: 0.7 }); /* (beta 17: deterministic, from what they said; not only from his diary) */
    const e = this.deps.feelings.state.emotions; const days = (now.getTime() - lastAt) / 864e5;
    if (days >= 2 && (e.loneliness > 0.35 || e.boredom > 0.45)) out.push({ kind: 'miss', text: 'you haven\'t talked in ' + Math.round(days) + ' days and you ' + (e.loneliness > 0.35 ? 'miss talking to people' : 'are bored'), key: 'miss-' + today, score: 0.35 + e.loneliness * 0.3 + e.boredom * 0.2 });
    return out.sort((a, b) => b.score - a.score);
  }

  /** after a scene: maybe text one person first. Returns what he sent, or null */
  async consider(now = new Date(), signal?: AbortSignal): Promise<Outgoing | null> {
    const L = local(now); const h = L.h + L.min / 60;
    if (h < 9 || h >= 22) return null;
    const sit = this.deps.life.situation(now); if (!sit || sit.busy) return null; // (in class, at work, asleep: not now)
    const scene = lastScene(now).key.replace(/\D/g, '');
    let best: { t: Thread; r: Reason; score: number } | null = null;
    for (const t of this.deps.threads.all()) {
      if (t.messages.filter((m) => m.from === 'them').length < 2) continue; // (someone he really talks with)
      const last = t.messages[t.messages.length - 1]; if (!last) continue;
      const mins = (now.getTime() - Date.parse(last.at)) / 60000;
      if (last.from === 'felix' || mins < 120 || mins > 21 * 1440) continue; // (no double texting, no barging in, not a stranger now)
      const firsts = Object.values(t.outreach).map((x) => Date.parse(x)).sort((a, b) => b - a);
      if (firsts.length && now.getTime() - firsts[0] < 24 * 3600e3) continue;
      const rel = this.deps.relationships.get(t.who, t.name, now);
      // (5.3 / 5.4) a broken plan with them costs some of their trust, once, whether or not he texts about it
      for (const c of this.deps.life.commitments.s.items) if (c.to === 'user:' + t.who && c.status === 'broken' && !(c.consequences || []).includes('relationship')) { rel.trust = Math.max(0, rel.trust - 0.05); rel.tension = Math.max(-1, rel.tension - 0.1); this.deps.relationships.put(rel); c.consequences = [...(c.consequences || []), 'relationship']; }
      const r = this.reasons(t, now)[0]; if (!r) continue;
      const score = r.score + rel.affection * 0.2 + rel.familiarity * 0.1;
      if (score < 0.6 || (r.kind !== 'apology' && dice(scene + ':' + t.who) > 0.55)) continue; // (a good reason, and only sometimes; an apology he owes, always)
      if (!best || score > best.score) best = { t, r, score };
    }
    if (!best) return null;
    const { t, r } = best; const id = 'o' + scene + '-' + t.who.slice(0, 10);
    if (t.outreach[id]) return null;
    t.outreach[id] = now.toISOString(); this.deps.threads.save(t); // (decided: whatever happens next, this one is never sent twice)
    const text = await this.write(t, r, now, signal);
    if (!text) { log('outreach: decided to text someone first, but the text didn\'t come out right (skipped)'); return null; }
    const at = new Date().toISOString();
    this.deps.threads.add(t.who, { id, from: 'felix', text, at, via: 'felix' }, t.name);
    if (r.kind === 'share') t.shared.push(r.key); else if (r.kind === 'follow') { t.followed.push(r.key); if (this.deps.loops && r.key.startsWith('ev:')) { this.deps.loops.done(t.who, r.key, now); this.deps.saveLoops?.(); } }
    else if (r.kind === 'apology' || r.kind === 'confirm') { const c = this.deps.life.commitments.get(r.key); if (c) c.consequences = [...(c.consequences || []), r.kind]; this.deps.life.saveSocial(); }
    t.shared = t.shared.slice(-100); t.followed = t.followed.slice(-100); this.deps.threads.save(t);
    const o: Outgoing = { id, who: t.who, name: t.name, text, at }; this.queue(o);
    this.deps.life.texted(t.name || 'someone', text, new Date(at));
    log('outreach: texted someone first (' + r.kind + ')');
    return o;
  }

  private async write(t: Thread, r: Reason, now: Date, signal?: AbortSignal): Promise<string> {
    const fr = t.lang === 'fr'; const sit = this.deps.life.situation(now);
    const recent = t.messages.slice(-6).map((m) => (m.from === 'them' ? (t.name || 'Them') : 'You') + ': ' + m.text.slice(0, 160)).join('\n');
    try {
      const res = await complete(this.deps.chat(), [
        { role: 'system', content: 'You are ' + IDENTITY.name.full + ', ' + ageOn(local(now).date) + ', from Verdun in Montréal (Dawson CS student, works at a computer shop). You are texting a friend first, on your own, like a real ' + ageOn(local(now).date) + '-year-old: one short text (3 to 20 words), casual, lowercase is fine, maybe one emoji. No "hey there", no "how are you doing today", no explaining why you\'re texting. ' + (fr ? 'Write in Québec French (joual, not France French).' : 'Write in English.') + ' Only the text.' },
        { role: 'user', content: 'Why you want to text ' + (t.name || 'them') + ' now: ' + r.text + '.\nYou\'re ' + (sit ? sit.doing : 'around') + '.\nYour last messages together:\n' + (recent || '(none)') + '\nYour text:' }
      ], { temperature: 0.8, maxTokens: 60, slot: SLOT.other, timeoutMs: 60000, signal });
      let text = tidy(oneDraft(String(res.text || ''))).replace(/^["“]|["”]$/g, '').trim();
      if (fr) text = quebecize(text);
      const lang = mainLanguage(text);
      if (!text || text.length > 280 || leaks(text) || tellsOf(text).serious || (lang && lang !== t.lang)) return '';
      return text;
    } catch (e) { if (!(signal && signal.aborted)) log('outreach: writing failed:', (e as Error).message); return ''; }
  }
}
