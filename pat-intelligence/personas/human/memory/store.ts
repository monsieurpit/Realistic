/* Félix's autobiographical memory, on this Mac: <persona dir>/memories.jsonl (one memory per line) and journal.md (a diary
   anyone can read). The first time, his starting life (identity/seed-memories.ts) is written there; after that the file is
   his: every fact he establishes about himself in a conversation ("I went to the Habs game yesterday"), what people tell him
   about themselves, his new opinions, the plans he makes and how they turned out. Nothing is ever silently rewritten: a
   corrected fact supersedes the old one (which stays, marked), so his history stays consistent and traceable.

   Sessions: a privileged conversation (the PatOS system account) gets an overlay: its new memories live in
   sessions/<conversation>.json, are remembered like any other during that conversation, and disappear when it's deleted. */
import path from 'node:path';
import fs from 'node:fs';
import { readJsonl, writeJsonl, appendText, readJson, writeJson, removeFile, safeId, ensureDir } from '../persistence.ts';
import { seedMemories } from '../identity/seed-memories.ts';
import { describeWhen } from './chronology.ts';
import { provenanceOf } from '../storage/schema.ts';
import { memoryViolations, onlyConfidence, PROVENANCE } from '../storage/knowledge.ts';
import { transition } from '../storage/transitions.ts';
import { permanentReason, readLedger, writeLedger, type Ledger, type PermanentBy } from '../storage/permanence.ts';
import { log } from '../../../config.ts';
const safeKey = (id: string): string => id.replace(/[^A-Za-z0-9_-]/g, '_');
import type { Memory, EmotionalState, Relationship } from '../types.ts';

export interface SessionData {
  id: string;
  owner: string;
  privileged: boolean;
  startedAt: string;
  memories: Memory[];
  emotions: EmotionalState | null;
  relationships: Record<string, Relationship>;
  /** what the PatOS system account established as true in this conversation (they override his identity while it lasts) */
  truths: Array<{ at: string; text: string; revelation: boolean }>;
  notes: string[];
}

let counter = 0;
export const newId = (prefix = 'm'): string => prefix + '-' + Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 5);

export class MemoryStore {
  readonly dir: string;
  private file: string;
  private all: Memory[] = [];
  private byId = new Map<string, Memory>();
  private sessions = new Map<string, SessionData>();
  private dirty = false;

  constructor(dir: string) {
    this.dir = dir; this.file = path.join(dir, 'memories.jsonl'); ensureDir(dir);
    this.all = readJsonl<Memory>(this.file);
    if (!this.all.length) { this.all = seedMemories().map((m) => this.classify(m)); this.dirty = true; this.flush(); appendText(this.journalFile, '# Félix\'s journal\n\nWritten by Pat Intelligence: each line is something that became part of his life.\n\n'); }
    else this.mergeNewSeeds();
    for (const m of this.all) this.byId.set(m.id, m);
    this.syncLedger();
  }
  /** every permanent memory is in the ledger (only adds: a memory missing from the file stays in the ledger, so the integrity check can see it was lost) */
  private syncLedger(): void { const l = readLedger(this.dir); let n = 0; for (const m of this.all) if (m.permanent && m.status === 'active' && !l.permanent[m.id] && !l.removed[m.id]) { l.permanent[m.id] = { ...m.permanent, summary: m.summary.slice(0, 120) }; n++; } this.ledger = l; if (n) writeLedger(this.dir, l); }
  get journalFile(): string { return path.join(this.dir, 'journal.md'); }

  /** a seed added in a later version of his identity reaches an existing life too (never replacing what he lived) */
  private mergeNewSeeds(): void {
    const have = new Set(this.all.map((m) => m.id)); const add = seedMemories().filter((s) => !have.has(s.id)).map((m) => this.classify(m));
    if (add.length) { this.all.push(...add); this.dirty = true; this.flush(); }
  }

  /* ---------- sessions (privileged conversations) ---------- */
  sessionFile(id: string): string { return path.join(this.dir, 'sessions', safeId(id) + '.json'); }
  session(id: string | undefined): SessionData | null {
    if (!id) return null; const k = safeId(id); if (!k) return null;
    if (this.sessions.has(k)) return this.sessions.get(k)!;
    const s = readJson<SessionData | null>(this.sessionFile(k), null); if (s) this.sessions.set(k, s); return s;
  }
  openSession(id: string, owner: string, privileged: boolean, emotions: EmotionalState | null, now = new Date()): SessionData {
    const have = this.session(id); if (have) return have;
    const s: SessionData = { id: safeId(id), owner, privileged, startedAt: now.toISOString(), memories: [], emotions, relationships: {}, truths: [], notes: [] };
    this.sessions.set(s.id, s); this.saveSession(s); return s;
  }
  saveSession(s: SessionData): void { writeJson(this.sessionFile(s.id), s); }
  /** forget a conversation: its overlay goes, and so does everything it added. Returns what was forgotten. */
  forgetSession(id: string, who?: string): { forgotten: boolean; memories: number } {
    const s = this.session(id); if (!s) return { forgotten: false, memories: 0 };
    if (who && s.owner && s.owner !== who) return { forgotten: false, memories: 0 }; // (only the person whose conversation it was)
    this.sessions.delete(s.id); removeFile(this.sessionFile(s.id));
    return { forgotten: true, memories: s.memories.length };
  }
  /** global memories from a deleted, non-privileged conversation stay (that's his continuity); this lists them for tests/owner */
  fromConversation(id: string): Memory[] { return this.all.filter((m) => m.conversation === id); }

  /* ---------- reading ---------- */
  get(id: string, session?: SessionData | null): Memory | undefined { return (session && session.memories.find((m) => m.id === id)) || this.byId.get(id); }
  /** every memory he can remember right now: his own life, what this person told him, and the session's overlay */
  view(who: string | null, session?: SessionData | null): Memory[] {
    const scopes = new Set(['self', ...(who ? ['user:' + who] : [])]);
    const base = this.all.filter((m) => m.status === 'active' && scopes.has(m.scope));
    if (!session) return base;
    const over = session.memories.filter((m) => m.status === 'active' && scopes.has(m.scope));
    const replaced = new Set(over.map((m) => m.supersedes).filter(Boolean) as string[]);
    return base.filter((m) => !replaced.has(m.id)).concat(over);
  }
  count(): number { return this.all.length; }
  stats(): { total: number; seed: number; lived: number; aboutPeople: number } {
    const active = this.all.filter((m) => m.status === 'active');
    return { total: active.length, seed: active.filter((m) => m.source === 'seed').length, lived: active.filter((m) => m.source !== 'seed' && m.scope === 'self').length, aboutPeople: active.filter((m) => m.scope.startsWith('user:')).length };
  }

  /* ---------- writing ---------- */
  /** (Félix plan 1.8) a memory goes in only if the knowledge contract allows it: provenance filled in when the writer
   *  didn't give one, confidence capped to what its provenance allows, and refused when it's something that may never be
   *  a memory (a prediction, an imagined alternative, a world record). Returns null when refused. */
  admit(m: Memory): Memory | null {
    if (!m.provenance) m.provenance = provenanceOf(m);
    const v = memoryViolations(m); if (!v.length) return this.classify(m);
    if (onlyConfidence(v)) { m.confidence = PROVENANCE[m.provenance].maxConfidence; return this.classify(m); }
    log('memory refused (' + v.join('; ') + '): ' + m.summary.slice(0, 80)); transition({ subsystem: 'memory', entity: 'memory:' + safeKey(m.id), change: 'refused', cause: v.join('; ') });
    return null;
  }
  add(m: Memory, session?: SessionData | null): Memory {
    if (!this.admit(m)) return m; // (refused: not stored; the caller's object is returned unchanged)
    if (session && session.privileged) { delete m.permanent; session.memories.push(m); this.saveSession(session); return m; } // (a sandbox is thrown away by design: nothing in it is permanent)
    if (m.permanent) this.ledgerPut(m);
    this.all.push(m); this.byId.set(m.id, m); this.dirty = true; this.flush();
    this.journal(m);
    transition({ subsystem: 'memory', entity: 'memory:' + safeKey(m.id), change: m.supersedes ? 'superseded-by' : 'added', to: { kind: m.kind, provenance: m.provenance, confidence: m.confidence, scope: m.scope.startsWith('user:') ? 'user' : m.scope }, ref: m.supersedes ? 'memory:' + safeKey(m.supersedes) : undefined });
    return m;
  }
  /** a newer version of a fact: the old one stays in the file, marked superseded */
  supersede(oldId: string, m: Memory, session?: SessionData | null): Memory {
    m.supersedes = oldId; m.links = Array.from(new Set([...(m.links || []), oldId]));
    if (!this.admit(m)) return m; // (a refused correction never marks the old memory superseded)
    if (session && session.privileged) { session.memories.push(m); this.saveSession(session); return m; }
    const old = this.byId.get(oldId); if (old) { old.status = 'superseded'; if (old.permanent && !m.permanent) m.permanent = { since: new Date().toISOString(), reason: 'corrected version of a permanent memory (' + old.permanent.reason + ')', by: old.permanent.by }; } // (the old version stays on disk; the new one stays permanent)
    return this.add(m);
  }
  /** a small change to an existing memory (it was recalled, a detail added, a link) */
  touch(id: string, patch: Partial<Memory>, session?: SessionData | null): void {
    const sm = session && session.memories.find((m) => m.id === id);
    if (sm) { Object.assign(sm, patch); if (session) this.saveSession(session); return; }
    if (session && session.privileged) { // (recalling a real memory during a privileged conversation leaves no trace on it)
      if (patch.reinterpretation) session.notes.push(id + ': ' + patch.reinterpretation);
      return;
    }
    const m = this.byId.get(id); if (!m) return;
    if (m.permanent) { // (permanent: never faded, and permanence itself only changes through pin / unpin / retract)
      if (typeof patch.vividness === 'number' && patch.vividness < m.vividness) { const { vividness: _v, ...rest } = patch; patch = rest; }
      if ('permanent' in patch || 'status' in patch) { const { permanent: _p, status: _s, ...rest } = patch; patch = rest; }
    }
    Object.assign(m, patch); this.dirty = true;
  }
  /** a memory classified when it's added (storage/permanence.ts rules) */
  private classify(m: Memory): Memory { if (!m.permanent) { const r = permanentReason(m); if (r) m.permanent = { since: new Date().toISOString(), reason: r.reason, by: r.by }; } return m; }
  private ledger: Ledger | null = null;
  private ledgerPut(m: Memory): void { const l = this.ledger || (this.ledger = readLedger(this.dir)); if (!m.permanent) return; l.permanent[m.id] = { ...m.permanent, summary: m.summary.slice(0, 120) }; writeLedger(this.dir, l); transition({ subsystem: 'memory', entity: 'memory:' + safeKey(m.id), change: 'permanent', to: m.permanent }); }
  /* ---------- authorized actions (scripts/felix-home.ts, the service stopped): pin, unpin, retract ---------- */
  /** make a memory permanent (an authorized system action, or Félix himself) */
  pin(id: string, reason: string, by: PermanentBy = 'system'): boolean { const m = this.byId.get(id); if (!m || m.status !== 'active') return false; m.permanent = { since: new Date().toISOString(), reason, by }; this.dirty = true; this.flush(); this.ledgerPut(m); return true; }
  /** take permanence away (the memory stays, and fades like an ordinary one from now on) */
  unpin(id: string, reason: string): boolean { const m = this.byId.get(id); if (!m || !m.permanent) return false; const was = m.permanent; delete m.permanent; this.dirty = true; this.flush(); const l = this.ledger || (this.ledger = readLedger(this.dir)); delete l.permanent[id]; l.removed[id] = { at: new Date().toISOString(), reason, what: 'unpinned' }; writeLedger(this.dir, l); transition({ subsystem: 'memory', entity: 'memory:' + safeKey(id), change: 'unpinned', from: was, cause: reason }); return true; }
  /** remove a memory from what he remembers (retracted: hidden from recall, kept on disk for the record) */
  retract(id: string, reason: string): boolean { const m = this.byId.get(id); if (!m || m.status !== 'active') return false; m.status = 'retracted'; this.dirty = true; this.flush(); const l = this.ledger || (this.ledger = readLedger(this.dir)); if (l.permanent[id]) { delete l.permanent[id]; l.removed[id] = { at: new Date().toISOString(), reason, what: 'retracted' }; writeLedger(this.dir, l); } transition({ subsystem: 'memory', entity: 'memory:' + safeKey(id), change: 'retracted', cause: reason }); return true; }
  link(a: string, b: string, session?: SessionData | null): void {
    if (a === b) return; const A = this.get(a, session), B = this.get(b, session); if (!A || !B) return;
    if (!A.links.includes(b)) this.touch(a, { links: [...A.links, b] }, session);
    if (!B.links.includes(a)) this.touch(b, { links: [...B.links, a] }, session);
  }
  flush(): void { if (!this.dirty) return; writeJsonl(this.file, this.all); this.dirty = false; }

  private journal(m: Memory): void {
    if (m.source === 'seed') return;
    const who = m.scope.startsWith('user:') ? ' (about the person he talked with)' : '';
    appendText(this.journalFile, '- ' + m.recordedAt.slice(0, 16).replace('T', ' ') + ' · ' + m.kind + who + ' · ' + describeWhen(m.when, new Date(m.recordedAt)) + ': ' + m.summary + '\n');
  }

  /** reset his lived life to the starting identity (the owner, on this Mac): the old files are kept as a backup */
  static reset(dir: string): string {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-'); const backup = path.join(dir, 'backup-' + stamp); ensureDir(backup);
    for (const f of ['memories.jsonl', 'emotions.json', 'relationships.json', 'journal.md']) { const p = path.join(dir, f); if (fs.existsSync(p)) fs.renameSync(p, path.join(backup, f)); }
    return backup;
  }
}
