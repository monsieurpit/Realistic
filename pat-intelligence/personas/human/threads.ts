/* Félix's conversations, one thread per PatOS account (Pat Intelligence 4.5): the ONE history of what he and that person said,
   whether it was through Pat (Félix Talk) or the Messages app, and the messages he sent first. Kept on this Mac next to his
   memories (<persona dir>/threads/<who>.json, "who" being the relay's HMAC of the account, never the account itself), so both
   interfaces show the same conversation and he answers from the same history.

   A thread also remembers what he already brought up with that person (so he doesn't tell the same story twice), what he
   followed up on, and every message he decided to send first (by a stable id, so a retry or a restart can never send one
   twice). "New conversation" / deleting the chat starts a new thread (a new id: the privileged sandbox of the old one is
   forgotten, authority/). */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readJson, writeJson, ensureDir, safeId } from './persistence.ts';

export type Via = 'talk' | 'messages' | 'felix';
export interface ThreadMessage { id: string; from: 'them' | 'felix'; text: string; at: string; via: Via }
export interface Thread {
  id: string; who: string; name: string; lang: 'en' | 'fr';
  messages: ThreadMessage[];
  /** when the person last read the thread (messages from him after this are unread) */
  readAt: string;
  /** ids of things from his life he already told this person about, and of their news he already followed up on */
  shared: string[]; followed: string[];
  /** messages he decided to send first: id → when (the id is decided before the message is written) */
  outreach: Record<string, string>;
  createdAt: string;
}
const MAX = 400;
const newThreadId = (): string => 't' + crypto.randomBytes(6).toString('hex');
export const msgId = (): string => 'f' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

export class Threads {
  private dir: string; private cache = new Map<string, Thread>();
  constructor(personaDir: string) { this.dir = path.join(personaDir, 'threads'); ensureDir(this.dir); }
  private file(who: string): string { return path.join(this.dir, safeId(who) + '.json'); }
  get(who: string, name = ''): Thread {
    const k = safeId(who); let t = this.cache.get(k);
    if (!t) {
      t = readJson<Thread | null>(this.file(k), null) || { id: newThreadId(), who: k, name, lang: 'en', messages: [], readAt: new Date(0).toISOString(), shared: [], followed: [], outreach: {}, createdAt: new Date().toISOString() };
      this.cache.set(k, t);
    }
    if (name && t.name !== name) t.name = name;
    return t;
  }
  has(who: string): boolean { return this.cache.has(safeId(who)) || fs.existsSync(this.file(who)); }
  save(t: Thread): void { if (t.messages.length > MAX) t.messages = t.messages.slice(-MAX); writeJson(this.file(t.who), t); }
  add(who: string, m: Omit<ThreadMessage, 'id'> & { id?: string }, name = ''): ThreadMessage {
    const t = this.get(who, name); const msg = { id: m.id || msgId(), from: m.from, text: m.text, at: m.at, via: m.via };
    if (!t.messages.some((x) => x.id === msg.id)) t.messages.push(msg);
    if (m.from === 'them') t.readAt = m.at; // (writing to him means they've read what came before)
    this.save(t); return msg;
  }
  /** what the model reads as the conversation (oldest first) */
  history(who: string, n = 24): Array<{ role: 'user' | 'assistant'; content: string }> {
    return this.get(who).messages.slice(-n).map((m) => ({ role: m.from === 'them' ? 'user' as const : 'assistant' as const, content: m.text }));
  }
  unread(who: string): number { const t = this.get(who); return t.messages.filter((m) => m.from === 'felix' && m.at > t.readAt).length; }
  read(who: string, at = new Date().toISOString()): void { const t = this.get(who); if (at > t.readAt) { t.readAt = at; this.save(t); } }
  /** a new conversation: the old thread is gone (its id is returned, to forget its sandbox) */
  clear(who: string): string {
    const t = this.get(who); const old = t.id;
    const fresh: Thread = { ...t, id: newThreadId(), messages: [], readAt: new Date().toISOString(), outreach: t.outreach, createdAt: new Date().toISOString() };
    this.cache.set(t.who, fresh); this.save(fresh); return old;
  }
  /** every person he has a thread with */
  all(): Thread[] {
    for (const f of fs.readdirSync(this.dir)) if (f.endsWith('.json')) this.get(f.slice(0, -5));
    return [...this.cache.values()];
  }
}
