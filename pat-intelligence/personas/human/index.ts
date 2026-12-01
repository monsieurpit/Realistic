/* The human persona (Pat Intelligence 4.5): Félix Bergeron-Walsh, 19, from Verdun, Montréal. Not an assistant with a
   personality: a person with an identity (identity/), a life that goes on (identity/daily-life.ts), an autobiographical
   memory on this Mac that grows with every conversation (memory/), feelings that move after every message and last
   (emotion/), and a way of thinking those feelings shape (cognition/). He speaks English and Québec French (language/),
   looks things up when he doesn't know (tools/), and the PatOS system account can speak to him with authority, in a
   conversation-scoped sandbox (authority/).

   One message, in order (everything his reply needs is loaded BEFORE the model writes):
     1. time passes      his feelings relax toward his temperament for the time since the last message (emotion/engine.ts)
     2. his day          what he's doing now; what happened to him yesterday and today so far becomes memory
     3. the world        Barça's and the Habs' real results (ESPN) move his mood, once per match
     4. appraisal        what their message means to him (rules), as impulses with reasons
     5. authority        (PatOS system account only) what PatOS states becomes true; a revelation shakes everything
     6. recall           the memories this brings back (words, meaning, people, time, mood); remembering brings feelings back
     7. thinking         his private reading and plan, through his current state (cognition/inner.ts); its feelings count too
     8. tools            calculator, web, ESPN, weather… what he'd reach for, run in parallel
     9. reply            written from all of it, streamed, checked (no AI tells, his swearing ceiling, Québec French)
    10. reflection       after the reply: what became part of his life is written to his memory, his feelings saved */
import { SECRETS, PEOPLE, INTERESTS } from './identity/profile.ts';
import { toYou } from './nexus/ai-engine/v2/persona.ts';
import { conversationNotes, ABOUT_THEM } from './conversation/track.ts';
import { factProblems } from './conversation/facts.ts';
import { Loops, expression } from './conversation/loops.ts';
import { evaluate, isSuggestion, refused } from './social/suggestions.ts';
import { Translations } from './translate.ts';
import { dice } from './cognition/core/dice.ts';
import { resolveFelixHome } from './storage/home.ts';
import { runMigrations } from './storage/schema.ts';
import { snapshot, backupDue, listSnapshots } from './storage/backup.ts';
import { checkIntegrity, type IntegrityReport } from './storage/integrity.ts';
import { ConversationStateStore, type PendingReflection } from './storage/state.ts';
import { setTransitionSink, transition, type Transition } from './storage/transitions.ts';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { HOME, log } from '../../config.ts';
import { complete, type ChatMsg } from '../../inference/llm.ts';
import { slotFor } from '../../inference/slots.ts';
import type { Runtime } from '../../inference/runtime.ts';
import { compact, clean } from '../assistant/brain.ts';
import type { Emit, Job, Msg } from '../types.ts';
import { readJson, writeJson, safeId } from './persistence.ts';
import { competenceFor } from './identity/prompt.ts';
import { IDENTITY as NEXUS_IDENTITY } from './nexus/ai-engine/v2/specialists.ts';
import { loadNexus } from './nexus/bridge.ts';
import { knowledge } from './tools/knowledge.ts';
import { activityAt, dueDays, scheduleOf } from './identity/daily-life.ts';
import { Life } from './life/engine.ts';
import { Threads } from './threads.ts';
import { Outreach } from './outreach.ts';
import { MemoryStore, newId, type SessionData } from './memory/store.ts';
import { recall, SPORTS_TALK, type Recalled } from './memory/retrieval.ts';
import { VectorIndex } from './memory/vectors.ts';
import { describeWhen, local, addDays } from './memory/chronology.ts';
import { extract, fallbackClaims, decide, valenceOfFeelings, worthReflecting } from './memory/extraction.ts';
import { relax, impulse, scar, resolve, cloneState, salient } from './emotion/engine.ts';
import { appraise } from './emotion/appraisal.ts';
import { FeelingsStore, RelationshipStore } from './emotion/state.ts';
import { frameOf, briefVoice } from './cognition/perspective.ts';
import { think, innerInstruction, planNote, type Inner } from './cognition/inner.ts';
import { mainLanguage, langOf } from './language/detect.ts';
import { unknownWords } from './language/spell.ts';
import { understand, quebecize, sacreLevel, lexiconSize } from './language/quebec/index.ts';
import { swearMode, swearNote, uncensor, countSwears } from './language/swearing.ts';
import { tellsOf, tidy, leaks, oneDraft, plainHi, dropStage } from './style/tells.ts';
import { worldFeelings } from './tools/sports.ts';
import { weather, weatherLine, weatherFeel, type Weather } from './tools/everyday.ts';
import { isRevelation, authorityNote, REVELATION_IMPACT, REVELATION_SCAR, TRUTH_IMPACT, REVISIT } from './authority/system.ts';
import type { EmotionalState, Lang, Memory, Relationship } from './types.ts';
import { Ego, type EgoState } from './cognition/ego.ts';
import { readFeedback, domainOfText } from './cognition/ego-feedback.ts';
import { Welfare } from './welfare.ts';

const NAME = 'Félix';
const SUPPORT = { en: 'call or text 988 (Canada and the US), or 911 if they\'re in danger right now', fr: 'appeler ou texter le 988, ou le 1 866 APPELLE (277-3553) au Québec, ou le 911 en cas de danger' };

interface Turn { now: Date; text: string; lang: Lang; who: string | null; name: string; conversation: string; privileged: boolean; session: SessionData | null }

export class HumanPersona {
  /** (Félix plan 7.2) LIFE's French: translated once, cached, never written back */
  translations!: Translations;
  readonly rt: Runtime;
  readonly dir: string;
  readonly store: MemoryStore;
  readonly feelings: FeelingsStore;
  /** Project LIFE: his life, simulated between conversations (life/) */
  readonly life: Life;
  /** one conversation per account, shared by Félix Talk and Messages (threads.ts) */
  readonly threads: Threads;
  /** he can text people first (outreach.ts) */
  readonly outreach: Outreach;
  /** which things from his day he already brought up with whom (he doesn't tell the same story twice) */
  /** (Phase 0) what used to live only in memory: told stories, Noémie today, corrections, pending reflections */
  readonly cstate: ConversationStateStore;
  /** (beta 16, §54/56/58) what conversations leave behind, per person */
  readonly loops: Loops;
  /** what storage did at start (logged once the state-change log is open) */
  private startup: Transition[] = [];
  /** (Phase 0) the last integrity check of FELIX_HOME */
  integrity: IntegrityReport | null = null;
  /** who he already talked to about Noémie today */
  readonly relationships: RelationshipStore;
  readonly vectors: VectorIndex;
  private worldFile: string;
  private seenWorld: Record<string, string>;
  private weatherAt = 0;
  private weatherNote = '';
  private weatherNow: Weather | null = null;
  private worldAt = 0;
  private worldCache: Awaited<ReturnType<typeof worldFeelings>> = [];

  constructor(rt: Runtime, dir?: string) {
    this.rt = rt;
    // (Félix plan, Phase 0: FELIX_HOME = <PAT_HOME>/felix, moved from persona/ once; migrations run before any store opens)
    if (dir) this.dir = dir;
    else if (rt.cfg().personaDir) this.dir = rt.cfg().personaDir!;
    else {
      const h = resolveFelixHome(HOME, (rt.cfg() as { felixHome?: string }).felixHome, log); this.dir = h.dir;
      this.startup = h.event === 'ready' ? [] : [{ subsystem: 'storage', entity: 'person:felix', change: 'home-' + h.event, to: { dir: h.dir }, cause: (h.problems || []).slice(0, 3).join('; ') || undefined }];
      if (h.event !== 'migration-failed') { try { for (const r of runMigrations(this.dir, { snapshot: (x) => snapshot(this.dir, x), log })) this.startup.push({ subsystem: 'storage', entity: 'person:felix', change: 'migration', to: { id: r.id, changed: r.changed } }); } catch (e) { log('FELIX_HOME: migrations failed: ' + (e as Error).message); } }
    }
    this.cstate = new ConversationStateStore(this.dir);
    this.loops = new Loops(this.cstate.s.loops || null); this.cstate.s.loops = this.loops.s;
    this.store = new MemoryStore(this.dir); this.feelings = new FeelingsStore(this.dir); this.relationships = new RelationshipStore(this.dir); this.vectors = new VectorIndex(this.dir);
    this.threads = new Threads(this.dir);
    this.translations = new Translations(this.dir);
    this.life = new Life(this.dir, { feelings: this.feelings, store: this.store, chat: () => this.rt.chat, weather: () => this.weatherNow, turns: this.rt.turns });
    this.outreach = new Outreach(this.dir, { threads: this.threads, life: this.life, store: this.store, feelings: this.feelings, relationships: this.relationships, chat: () => this.rt.chat, loops: this.loops, saveLoops: () => this.cstate.save() });
    this.worldFile = path.join(this.dir, 'world.json'); this.seenWorld = readJson<Record<string, string>>(this.worldFile, {});
    if (!dir) { // (Félix plan 1.7: the state-change log, for the real service only; then what storage did at start)
      setTransitionSink((t) => this.life.db.transition(t));
      if (this.startup) for (const t of this.startup) transition(t);
    }
    if (!dir) { this.integrity = checkIntegrity(this.dir); log('FELIX_HOME ' + this.dir + ': ' + (this.integrity.ok ? 'healthy' : this.integrity.problems.length + ' problem(s): ' + this.integrity.problems.slice(0, 3).join('; ')) + (this.integrity.warnings.length ? ' · ' + this.integrity.warnings.join('; ') : '')); }
    // (Phase 0) conversations not yet turned into memories before the last restart: queued again
    for (const p of this.cstate.s.reflections) this.later.push({ id: p.at + ':' + p.conversation, run: (signal) => this.reflectPending(p, signal) });
    if (this.later.length) this.scheduleReflection();
  }

  status(): Record<string, unknown> {
    const s = this.feelings.state;
    return { name: NAME, dir: this.dir, memories: this.store.stats(), feeling: salient(s, 3).map((x) => x.e + ' ' + x.v.toFixed(2)), mood: { valence: +s.mood.valence.toFixed(2), arousal: +s.mood.arousal.toFixed(2) }, people: Object.keys(this.relationships.all).length, quebecLexicon: lexiconSize() };
  }
  flush(): void { this.store.flush(); this.vectors.save(); this.life.close(); }

  /** (Phase 0) once a day, when nobody's waiting: a snapshot of FELIX_HOME, then an integrity check (server.ts asks) */
  maintenance(now = new Date()): void {
    if (EVAL || this.dir.endsWith('/persona') || !backupDue(this.dir, now)) return; // (never on the language evaluation's copy) // (still on the old folder: no FELIX_HOME to snapshot)
    try { const s = snapshot(this.dir, 'daily', now); log('FELIX_HOME: daily snapshot ' + s.id + ' (' + Math.round(s.bytes / 1024) + ' KB, ' + s.files.length + ' files)'); } catch (e) { log('FELIX_HOME: snapshot failed: ' + (e as Error).message); }
    this.integrity = checkIntegrity(this.dir, now); if (!this.integrity.ok) log('FELIX_HOME: integrity problems: ' + this.integrity.problems.join('; '));
  }
  /** Project LIFE: live the scenes since the last one (server.ts asks at each scene; missed ones are lived by the rules) */
  async lifeRun(job: Job, emit: Emit): Promise<void> {
    const t0 = Date.now(); const chat = this.rt.chat;
    if (Date.now() - this.weatherAt > 30 * 60000) { this.weatherAt = Date.now(); try { const w = await weather('Montréal'); if (w) { this.weatherNote = weatherLine(w); this.weatherNow = w; } } catch { /* no weather: he decides without it */ } }
    const useModel = !(job.life && job.life.rules);
    if (useModel) { await chat.ensure(); chat.hold(); }
    try { const what = await this.life.run(new Date(), useModel, job.yield); log('life: ' + what.slice(0, 160));
      // after a scene he's living (not one caught up by the rules): maybe he texts someone first
      if (useModel && !(job.yield && job.yield.aborted) && this.translations.pending()) await this.translations.fill(chat, 4, job.yield); // (7.2: a few of LIFE's texts into French, while the model is up anyway)
      if (useModel && !(job.yield && job.yield.aborted)) { const o = await this.outreach.consider(new Date(), job.yield); if (o) emit({ type: 'status', text: 'texted someone first' }); } emit({ type: 'done', life: true, ms: Date.now() - t0 }); }
    finally { if (useModel) chat.release(); }
  }
  /** (4.5) Messages and Félix Talk: the conversation with this account, and marking it read */
  felixThread(job: Job, emit: Emit): void {
    const who = job.ctx && typeof job.ctx.who === 'string' && job.ctx.who ? safeId(job.ctx.who) : (job.local ? 'local' : '');
    if (!who) { emit({ type: 'error', error: 'who' }); return; }
    const f = job.felix || {};
    if (f.typing) { // (research, beta 15: they started typing to him — an event, never the text)
      const t = this.threads.get(who, String((job.ctx && job.ctx.user) || '').slice(0, 40)); const rel = this.relationships.get(who, String((job.ctx && job.ctx.user) || ''));
      const last = [...t.messages].reverse().find((m) => m.from === 'them');
      try { if (f.state === 'stop') this.life.typingStopped(who, { name: rel.name || undefined }); else this.life.typing(who, { name: rel.name || undefined, last: last ? last.text : undefined, tension: rel.tension, familiarity: rel.familiarity }); } catch (e) { log('typing: ' + (e as Error).message); }
      emit({ type: 'done', felix: true }); return;
    }
    if (f.read) this.threads.read(who, typeof f.read === 'string' && f.read <= new Date().toISOString() ? f.read : new Date().toISOString());
    const t = this.threads.get(who, String((job.ctx && job.ctx.user) || '').slice(0, 40));
    emit({ type: 'felix', data: { id: t.id, messages: t.messages.slice(-80), readAt: t.readAt, unread: this.threads.unread(who), doing: (this.life.situation() || { doing: null }).doing } });
    emit({ type: 'done', felix: true });
  }
  /** Project LIFE: his state and timeline, for the LIFE app (through pat-relay.js, the PatOS system account only) */
  lifeView(job: Job, emit: Emit): void {
    if (job.life && job.life.intend && typeof job.life.intend.text === 'string') { // (intentions: from the PatOS system account, checked by the relay; recorded privately, entered into his mind as his own)
      const r = this.life.introduce(job.life.intend.text.slice(0, 600), { source: 'PatOS system account (LIFE)', id: job.life.intend.id });
      emit({ type: 'life', data: { intention: r } }); emit({ type: 'done', life: true }); return;
    }
    const v = (job.life && job.life.view) || 'summary';
    if (v === 'research') { emit({ type: 'life', data: this.researchView() }); emit({ type: 'done', life: true }); return; }
    const data = this.life.summary(v, job.life && job.life.day) as Record<string, unknown>;
    if (job.life && job.life.lang === 'fr') data.fr = this.translations.forView(data); // (7.2: what's translated so far; the rest is queued)
    emit({ type: 'life', data });
    emit({ type: 'done', life: true });
  }

  /** (research, Phase 8) everything the Félix Research app shows: his cognitive state (read-only), the latest experiment
   *  results on this Mac, and how the service is doing (memory, CPU, storage, the model) */
  researchView(): Record<string, unknown> {
    const mu = process.memoryUsage(); const cpu = process.cpuUsage(); const dbBytes = ((): number => { try { return ['life.db', 'life.db-wal'].reduce((n, f) => n + (fs.existsSync(path.join(this.dir, f)) ? fs.statSync(path.join(this.dir, f)).size : 0), 0); } catch { return 0; } })();
    const resDir = path.join(import.meta.dirname, '..', '..', '..', 'docs', 'research', 'results');
    let experiments: unknown = null; let history: unknown[] = [];
    try { const j = JSON.parse(fs.readFileSync(path.join(resDir, 'latest.json'), 'utf8')) as { meta: unknown; results: Array<{ id: string; question: string; supports: boolean; reading: string; limits: string[]; setup: string }> }; experiments = { meta: j.meta, results: j.results.map((r) => ({ id: r.id, question: r.question, setup: r.setup, supports: r.supports, reading: r.reading, limits: r.limits })) }; } catch { /* not run on this Mac */ }
    try { history = fs.readFileSync(path.join(resDir, 'history.jsonl'), 'utf8').trim().split('\n').slice(-20).map((l) => JSON.parse(l)); } catch { /* none */ }
    const health = { felixHome: this.dir, integrity: this.integrity, snapshots: listSnapshots(this.dir).slice(0, 10).map((x) => ({ id: x.id, at: x.at, reason: x.reason, kb: Math.round(x.bytes / 1024) })) };
    const r = this.life.research(new Date(), { health, rssMB: Math.round(mu.rss / 1048576), heapMB: Math.round(mu.heapUsed / 1048576), cpuUserS: Math.round(cpu.user / 1e6), cpuSystemS: Math.round(cpu.system / 1e6), load: os.loadavg().map((x) => Math.round(x * 100) / 100), uptimeH: Math.round(process.uptime() / 360) / 10, lifeDbMB: Math.round(dbBytes / 104857.6) / 10, model: this.rt.chat.name, gpu: 'not measured (Metal counters need admin rights)', freeMemMB: Math.round(os.freemem() / 1048576), totalMemMB: Math.round(os.totalmem() / 1048576) });
    return { ...r, experiments, history, transitions: this.life.db.transitions(60) };
  }

  /** Pat was opened in PatOS with the human persona: load the model and read his instructions now */
  async warm(_job: Job, emit: Emit): Promise<void> {
    const t0 = Date.now(); const chat = this.rt.chat; await chat.ensure(); chat.hold();
    try {
      const nx = await loadNexus('http://127.0.0.1:' + (this.rt.cfg().port + 5), chat.name, path.join(this.dir, 'nexus'));
      const router = nx.warmRouter ? nx.warmRouter() : Promise.resolve(); // (the embedding model, in parallel)
      for (const system of nx.WARM_SYSTEMS || [NEXUS_IDENTITY]) await complete(chat, [{ role: 'system', content: system }, { role: 'user', content: 'yo' }], { maxTokens: 1, timeoutMs: 30000, slot: slotFor(system) });
      await router;
    } catch { /* warming is only a head start */ } finally { chat.release(); }
    emit({ type: 'done', warm: true, persona: 'human', ms: Date.now() - t0 });
  }

  /** a conversation was deleted in PatOS: whatever was scoped to it is forgotten (the privileged sandbox) */
  async forget(job: Job, emit: Emit): Promise<void> {
    let conv = safeId((job.forget && job.forget.conversation) || ''); const who = job.ctx && typeof job.ctx.who === 'string' ? job.ctx.who : undefined;
    // (4.5) the shared thread (Talk + Messages): a new conversation starts; what was scoped to the old one is forgotten
    if (/-felixthread$/.test(conv)) { const w = who ? safeId(who) : job.local ? 'local' : ''; if (!w) { emit({ type: 'done', forgot: false, memories: 0 }); return; } const old = this.threads.clear(w); conv = safeId(w.slice(0, 12) + '-' + old); }
    const r = conv ? this.store.forgetSession(conv, who) : { forgotten: false, memories: 0 };
    if (conv) { try { const nx = await loadNexus('http://127.0.0.1:' + (this.rt.cfg().port + 5), this.rt.chat.name, path.join(this.dir, 'nexus')); if (nx.forgetReplies) nx.forgetReplies((who ? safeId(who) : job.local ? 'local' : 'anon') + '~' + conv); } catch { /* the engine isn't there: nothing of it was kept either */ } }
    if (r.forgotten) log('human persona: forgot a privileged conversation (' + r.memories + ' memories from it)');
    emit({ type: 'done', forgot: r.forgotten, memories: r.memories });
  }

  async answer(job: Job, emit: Emit): Promise<void> {
    this.interrupt(); // (a new message: his diary can wait)
    const t0 = Date.now(); const ctx = job.ctx || {};
    let msgs = (Array.isArray(job.messages) ? job.messages : []).filter((m) => m && (m.role === 'user' || m.role === 'assistant')).slice(-30);
    const last = [...msgs].reverse().find((m) => m.role === 'user'); if (!last) throw new Error('No message');
    // (4.5) one conversation per account, shared by Félix Talk and Messages: its history is the thread kept here, not the page's
    const whoT = typeof ctx.who === 'string' && ctx.who ? safeId(ctx.who) : (job.local ? 'local' : null);
    const thread = ctx.thread === true && whoT ? this.threads.get(whoT, String(ctx.user || '').slice(0, 40)) : null;
    if (thread) msgs = [...this.threads.history(whoT!, 24), { role: 'user', content: String(last.content || '') }];
    const now = ctx.now && Number.isFinite(Date.parse(String(ctx.now))) && (job.local || Math.abs(Date.parse(String(ctx.now)) - Date.now()) < 864e5) ? /* (the Mac's own test API may set any time, to test continuity over days) */ new Date(String(ctx.now)) : new Date();
    const text = clean(String(last.content || '')).slice(0, 4000);
    const prevLang = ((): Lang | null => { const u = msgs.filter((m) => m.role === 'user' && m !== last).slice(-3).map((m) => String(m.content)); return u.length ? langOf(u.join(' '), null, ctx.lang === 'fr' ? 'fr' : 'en') : null; })();
    const who = typeof ctx.who === 'string' && ctx.who ? safeId(ctx.who) : (job.local ? 'local' : null);
    const conversation = thread ? safeId(whoT!.slice(0, 12) + '-' + thread.id) : safeId(typeof ctx.conversation === 'string' ? ctx.conversation : '');
    const privileged = ctx.authority === 'system';
    let session = conversation ? this.store.session(conversation) : null;
    if (privileged && conversation && !session) session = this.store.openSession(conversation, who || '', true, cloneState(this.feelings.state), now);
    if (privileged && !conversation) log('human persona: a privileged message without a conversation id (not sandboxed: refused authority)');
    const usualLang = !prevLang && who && !privileged ? this.loops.usual(who) : null; /* (§58: a first "ok" in a new conversation: their usual language with him) */
    const T: Turn = { now, text, lang: langOf(text, prevLang ?? usualLang, ctx.lang === 'fr' ? 'fr' : 'en'), who, name: String(ctx.user || '').slice(0, 40), conversation, privileged: privileged && !!session, session };
    const chat = this.rt.chat; const loading = chat.ensure().catch(() => {});
    const via = ctx.via === 'messages' ? 'messages' as const : 'talk' as const;
    if (thread) this.threads.add(whoT!, { from: 'them', text, at: now.toISOString(), via }, T.name);

    // (language evaluation's copy only, Félix plan 2.2: the bare model with his identity and the conversation, nothing else)
    if (EVAL && EVAL_VARIANT === 'base' && !T.privileged) {
      const chat0 = this.rt.chat; await chat0.ensure(); chat0.hold();
      try {
        const r = await complete(chat0, [{ role: 'system', content: NEXUS_IDENTITY }, ...this.history(msgs, last), { role: 'user', content: text }], { temperature: 0.6, maxTokens: 120, slot: slotFor(NEXUS_IDENTITY), seed: this.rt.cfg().seed });
        const out = String(r.text || '').trim(); emit({ type: 'replace', text: out }); emit({ type: 'eval', data: { variant: 'base', raw: out, cleaned: out, issues: [], rewrite: null, final: out, route: 'base', ms: Date.now() - t0 } });
        emit({ type: 'done', persona: 'human', name: NAME, lang: T.lang, ms: Date.now() - t0 });
      } finally { chat0.release(); }
      return;
    }
    // a plain hi ("yo", "allo", "hey félix"): answered at once, the way he'd answer from where he is — no model, no wait (4.5)
    const quick = !T.privileged && !(T.session && T.session.truths.length) ? quickHi(text, T.lang, this.life.situation(now), thread ? thread.messages.filter((m) => m.from === 'felix').slice(-4).map((m) => m.text) : msgs.filter((m) => m.role === 'assistant').slice(-4).map((m) => String(m.content)), now) : null;
    if (quick) {
      emit({ type: 'replace', text: quick });
      const tq = thread ? this.threads.add(whoT!, { from: 'felix', text: quick, at: new Date().toISOString(), via }, T.name) : null;
      this.life.onChat(now, { name: T.name, conversation: T.conversation || undefined, privileged: T.privileged });
      emit({ type: 'done', persona: 'human', thread: thread ? { id: thread.id, mid: tq ? tq.id : null } : undefined, name: NAME, lang: T.lang, specialist: 'greeting', ms: Date.now() - t0, quick: true });
      return;
    }

    /* 1–3. time, his day, the world */
    let st: EmotionalState = relax(T.session && T.session.emotions ? T.session.emotions : this.feelings.state, now, local(now).h);
    if (!this.life.now(now)) for (const m of dueDays(this.store.view(null), now)) { this.store.add(m); } // (when his life runs, life/ records his day)
    st = await this.feelWorld(st, now);

    /* 4. what their message means to him */
    const rel = this.relationships.get(who || 'anon', T.name, now, T.session ? T.session.relationships : undefined);
    const minsThem = rel.lastTalk ? (now.getTime() - Date.parse(rel.lastTalk)) / 60000 : null;
    const minsAny = st.lastTalk ? (now.getTime() - Date.parse(st.lastTalk)) / 60000 : null;
    const theirsBefore = msgs.filter((m) => m.role === 'user' && m !== last).map((m) => String(m.content));
    const ap = appraise(text, { recentTheirs: theirsBefore, minutesSinceAnyone: minsAny, minutesSinceThem: minsThem, tension: rel.tension, hour: local(now).h, perceived: this.life.egoOn() ? (id) => this.egoFor(T).perceived(id) : undefined });
    // loneliness grows when nobody talks to him for a long time (felt when someone finally does)
    if (minsAny != null && minsAny > 180) st = impulse(st, { loneliness: Math.min(0.3, minsAny / 2400) }, { now });
    st = impulse(st, ap.delta, { why: ap.reasons.slice(0, 2).join('; '), now });
    if (ap.tags.includes('apology')) st = resolve(st, (c) => /insult|stung|compared/.test(c.text), now);
    const serious = ap.tags.includes('crisis') || ap.tags.includes('their-bad-news');
    /* 4b. (track G) what it says about HIM: feedback in a domain of his self-concept (appraised, maybe defended, learned
       from), and how valued he feels (the sociometer). A privileged conversation works on its own copy. */
    if (this.life.egoOn()) {
      const ego = this.egoFor(T); const welfare = T.session ? new Welfare(JSON.parse(JSON.stringify(this.life.welfare.s))) : this.life.welfare;
      const fb = readFeedback(text, (d) => ego.s.domains[d].level);
      if (fb) {
        const r = ego.event({ kind: 'feedback', domain: fb.domain, valence: fb.valence, magnitude: fb.magnitude, implied: fb.implied, source: { who: T.name || 'someone', closeness: rel.affection, credibility: Math.min(1, 0.3 + 0.4 * rel.familiarity + 0.3 * rel.trust) }, text: (T.name || 'Someone') + ' said: "' + text.slice(0, 120) + '"', textFr: (T.name || 'Quelqu\'un') + ' a dit : « ' + text.slice(0, 120) + ' »', ref: 'talk:' + (conversation || who || '') }, now, { mood: st.mood.valence });
        const lim = welfare.limit('ego', r.emotions, st.emotions, now).delta; if (Object.keys(lim).length) st = impulse(st, lim, { why: r.episode.text.slice(0, 160), now });
        if (!T.session && r.plan) this.life.egoApply({ ...r, emotions: {} }, now);
        ap.tags.push('ego:' + r.response);
      }
      const warm = ap.tags.includes('compliment') ? 0.5 : ap.tags.includes('miss') ? 0.4 : ap.tags.includes('apology') ? 0.2 : ap.tags.includes('insult') ? -0.6 : 0;
      if (warm && who) ego.accept('user:' + who, warm, Math.min(1, 0.2 + rel.affection * 0.6 + rel.familiarity * 0.2), now);
      if (!T.session && (fb || warm)) this.life.saveSocial();
    }

    /* 5. the PatOS system account */
    let revealed = !!(T.session && T.session.truths.some((x) => x.revelation));
    if (T.privileged && T.session) {
      // (what PatOS STATES is true; its questions are just questions)
      const statement = !/\?\s*$/.test(text.trim()) && text.split(/\s+/).length >= 4;
      const rev = statement && isRevelation(text); if (statement) T.session.truths.push({ at: now.toISOString(), text: text.slice(0, 600), revelation: rev });
      if (rev) {
        st = impulse(st, REVELATION_IMPACT, { why: 'PatOS told you: "' + text.slice(0, 140) + '"', now, weight: revealed ? 0.45 : 1 });
        if (!revealed) {
          st = scar(st, REVELATION_SCAR, 10, 'what PatOS revealed about what you are', now);
          this.store.add({ id: newId('r'), kind: 'revelation', summary: 'PatOS told me: "' + text.slice(0, 220) + '"', when: { start: now.toISOString(), precision: 'time' }, recordedAt: now.toISOString(), source: 'system', people: [], places: [], tags: ['revelation', 'patos', 'identity'], importance: 1, feelings: { shock: 0.8, fear: 0.5, confusion: 0.6, sadness: 0.4 }, valence: -0.7, vividness: 1, links: [], status: 'active', scope: 'self', conversation, confidence: 1, recalls: 0 }, T.session);
        }
        revealed = true;
      } else if (statement) st = impulse(st, TRUTH_IMPACT, { why: 'PatOS stated something about your world', now });
    }

    /* 6. remembering */
    const mems = this.store.view(who, T.session);
    let qvec: number[] | null = null;
    if (this.rt.embed.loaded) { try { qvec = await Promise.race([this.rt.embedText(text), new Promise<null>((r) => setTimeout(() => r(null), 800))]); } catch { qvec = null; } }
    else this.rt.embed.ensure().catch(() => {}); // (ready for the next message, never waited for)
    const recalled = recall(mems, text, { now, moodValence: st.mood.valence, qvec, vectors: this.vectors.map, k: 4, context: msgs.slice(-4, -1).map((m) => String(m.content)).join(' ') });
    for (const r of recalled.slice(0, 3)) {
      const m = r.m; if (m.importance < 0.35 || r.score < 0.3) continue;
      if (m.lastRecalled && now.getTime() - Date.parse(m.lastRecalled) < 30 * 60000) continue; // (beta 16: the same memory, again a minute later, doesn't hit him again — habituation)
      const echo: Record<string, number> = {}; for (const [k, v] of Object.entries(m.feelings)) echo[k] = (v as number) * 0.3 * Math.max(0.3, m.vividness);
      if (m.kind === 'childhood' || m.when.start < '2023') echo.nostalgia = (echo.nostalgia || 0) + 0.1;
      st = impulse(st, echo, { why: 'remembering: ' + m.summary.slice(0, 90), memory: m.id, now, weight: 0.8 });
      this.store.touch(m.id, { recalls: m.recalls + 1, lastRecalled: now.toISOString(), vividness: Math.min(1, m.vividness + 0.03) }, T.session);
    }
    const aboutThem = mems.filter((m) => who && m.scope === 'user:' + who).sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)).slice(0, 6);

    /* 7–9. his reply: Nexus AI's conversation engine (personas/human/nexus: its router, specialists, meaning hints, quality
       gates, search, sports, maths…, with Félix's identity in it), given everything above as his notes */
    let frame = frameOf(st);
    if (revealed) frame = { ...frame, words: Math.max(frame.words, 22) }; // (he's processing something huge: he gets a couple of real sentences)
    const notes = EVAL && EVAL_VARIANT === 'nonotes' ? [] : await this.notesFor(T, st, frame, recalled, aboutThem, rel, ap.tags, revealed, !revealed && !serious, msgs.filter((m) => m !== last).slice(-6).map((m) => ({ role: m.role, content: String(m.content || '') }))); // (eval variant: without his notes)
    const history = this.history(msgs, last);
    const mine = msgs.filter((m) => m.role === 'assistant').map((m) => String(m.content));
    await loading; await chat.ensure(); chat.hold();
    let replyText = '', inner: Inner | null = null;
    try {
      // his private reading first, only when the moment calls for it (a revelation, something that hits him, a real
      // problem): it changes how he takes the message and what he wants to do, through how he feels right now
      const hits = ap.tags.some((t) => /^(their-bad-news|insult|jealousy|crisis|compliment|apology)$/.test(t)) || recalled.some((r) => r.score > 0.6 && r.m.importance > 0.6);
      // the private thinking pass is opt-in (PAT_COGNITION=deep): ~10 s more per message on the M4, and the 8B model's plan was often
      // garbled; his emotions already steer how he reads the message (cognition/perspective.ts: what he notices, how he takes it)
      if (this.rt.cfg().cognition === 'deep' && (T.privileged || revealed || hits) && text.split(/\s+/).length > 2) {
        inner = await think(chat, [{ role: 'system', content: NEXUS_IDENTITY }, ...history, { role: 'user', content: '[notes for you, not from them]\n' + notes.join('\n') + '\n[their message]\n' + text + '\n' + innerInstruction(T.lang, revealed) }], { seed: this.rt.cfg().seed });
        if (inner) log('human persona thought: intent=' + inner.intent); // (its "feel" is not applied: his emotions come from the deterministic engine only)
      }
      const sw = swearMode({ emotions: st.emotions, lang: T.lang, theySwear: countSwears(text) > 0 || sacreLevel(text) > 0, serious, formal: /\b(formal|formel|professional|professionnel|email to my (?:boss|teacher)|lettre de)\b/i.test(text), familiarity: rel.familiarity, recentMine: mine, rand: Math.random() });
      // (Félix plan 5.5) a suggestion is evaluated against his own life before he answers: his decision is his first note
      const sugg = !T.privileged && !revealed && isSuggestion(text) ? evaluate(text, now, this.life, { lang: T.lang, tension: rel.tension, name: T.name }) : null;
      /* (beta 16, Part IV) what's left open with them, what they say about themselves, how much he shares, hesitation */
      const talkNotes: string[] = [];
      if (who && !T.privileged && !revealed) { const fr = T.lang === 'fr';
        const newStretch = minsThem == null || minsThem > 180; const loop = this.loops.open(who, now, newStretch);
        if (loop && !serious) talkNotes.push(loop.kind === 'their-event' ? (fr ? 'Ils t\'avaient dit avoir ' + loop.textFr + ' : c\'est passé. Tu peux demander comment ça a été, si ça adonne (comme un chum, pas forcé).' : 'They told you about ' + loop.text + ': it\'s happened now. You can ask how it went, if it fits (like a friend, not forced).') : (fr ? 'La dernière fois, tu leur avais demandé « ' + loop.text + ' » pis c\'est resté sans réponse. Tu peux y revenir si ça adonne.' : 'Last time you asked them "' + loop.text + '" and it was left hanging. You can come back to it if it fits.'));
        { const hi = this.loops.history(who, now); if (hi.since && (hi.months >= 1 || (hi.gapDays ?? 0) >= 7)) talkNotes.push(fr ? 'Vous vous parlez depuis ' + hi.since + (hi.months >= 1 ? ' (' + hi.months + ' mois)' : '') + (hi.gapDays !== null && hi.gapDays >= 7 ? '; ça fait ' + hi.gapDays + ' jours que vous vous êtes pas parlé (tu peux le remarquer, léger)' : '') + '.' : 'You two have been talking since ' + hi.since + (hi.months >= 1 ? ' (' + hi.months + ' month' + (hi.months > 1 ? 's' : '') + ')' : '') + (hi.gapDays !== null && hi.gapDays >= 7 ? '; it\'s been ' + hi.gapDays + ' days since you last talked (you can notice it, lightly)' : '') + '.'); if (hi.laugh && !serious) talkNotes.push(fr ? 'Une affaire qui vous a fait rire avant : « ' + hi.laugh + ' » (une référence possible, si ça adonne vraiment).' : 'Something you two laughed about before: "' + hi.laugh + '" (a callback, only if it really fits).'); } /* (beta 19: remembering them over months) */
        const hd = this.loops.heard(who, text, T.lang, now);
        if (hd.contradiction && hd.contradiction.noticed && !serious) talkNotes.push(fr ? 'Avant, cette personne t\'a dit : « ' + hd.contradiction.before.said + ' ». Là, elle dit autre chose. Tu peux le remarquer, léger (« attends, t\'avais pas dit…? »), ou laisser faire. Pas d\'accusation.' : 'Before, they told you: "' + hd.contradiction.before.said + '". Now they say something different. You can notice it lightly ("wait didn\'t u say…?") or let it go. No accusations.');
        const e0 = st.emotions as unknown as Record<string, number>; const decision = !!sugg || /(?<!\p{L})(should i|should we|what should|do you think i|devrais-je|je devrais|tu penses que je|on devrait)(?!\p{L})/iu.test(text);
        const ex = expression({ trust: rel.trust, familiarity: rel.familiarity, loneliness: e0.loneliness || 0, valence: st.mood.valence, confidence: e0.confidence || 0.5, uncertainty: e0.uncertainty || 0, decision });
        if (ex.disclose !== 'some') talkNotes.push(ex.disclose === 'little' ? (fr ? 'En ce moment, tu partages pas grand-chose de toi avec cette personne (pas assez proche, ou pas d\'humeur) : court, pas de confidences.' : 'Right now you don\'t share much of yourself with them (not close enough, or not in the mood): short, no confiding.') : (fr ? 'En ce moment, t\'as envie de jaser pis de te confier un peu plus que d\'habitude.' : 'Right now you feel like talking, and you\'d open up a bit more than usual.'));
        if (ex.hesitate) talkNotes.push(fr ? 'T\'es pas sûr là-dessus : tu peux hésiter, penser tout haut (« hmm jsp… peut-être? »).' : 'You\'re not sure about this: you can hesitate and think out loud ("hmm idk… maybe?").');
      }
      const facts = [...(sugg ? [sugg.note] : []), ...talkNotes, ...notes, ...(inner ? [planNote(inner, T.lang)] : []), swearNote(sw.mode, sw.max, T.lang)];
      if (ap.tags.includes('crisis')) facts.push(T.lang === 'fr' ? `C'EST SÉRIEUX : pas de blague, pas de sacre. Dis-lui que tu tiens à lui/elle, et demande-lui de contacter quelqu'un MAINTENANT : ${SUPPORT.fr}.` : `THIS IS SERIOUS: no jokes, no swearing. Tell them you care, and ask them to reach out NOW: ${SUPPORT.en}.`);
      const nx = await loadNexus('http://127.0.0.1:' + (this.rt.cfg().port + 5), chat.name, path.join(this.dir, 'nexus'));
      { const ln = this.life.situation(now); (globalThis as { __felixLife?: unknown }).__felixLife = ln ? { doing: ln.travelling ? 'on your way ' + (ln.travelling === 'home' ? 'home' : 'to ' + ln.travelling) : ln.doing + (ln.place.startsWith('home') ? '' : ' (' + ln.place + ')'), today: this.life.dayLog(now, 0).slice(-6), yesterday: this.life.dayLog(now, -1).slice(-5) } : undefined; } // (Nexus's day note reads his real day)
      // (a privileged conversation is its own person for Nexus's per-person memory — recent lines, callbacks, mood — so nothing of it
      // reaches his other conversations, and forgetting it drops it all: forget() below)
      const nxId = T.privileged && conversation ? (who || 'anon') + '~' + conversation : who || 'anon';
      const settings = { discordUserId: nxId, userName: T.name, lang: T.lang, revealed, routerVersion: 'v2', felixSwear: sw.mode };
      const deps = {
        threadText: history.map((m) => (m.role === 'assistant' ? 'You' : 'Them') + ': ' + m.content.slice(0, 260)).join('\n'),
        factsNote: facts.join('\n'),
        recentLines: mine.slice(-6),
        findFacts: async (q: string) => { if (inHisLife(q)) return { text: '', topScore: 0, titles: [] }; const f = knowledge(q, qvec && q === text ? qvec : null, 3); return { text: f.map((x) => '- ' + x.title + ': ' + x.text.replace(/\s+/g, ' ').slice(0, 700)).join('\n'), topScore: f.length ? f[0].score : 0, titles: f.map((x) => x.title) }; },
        aboutHisLife: (q: string) => inHisLife(q) || aboutHim(q),
        shouldSearchWeb: (q: string, top: number) => (inHisLife(q) ? false : /\b(you|your|u|ur|yourself|tu|toi|ton|ta|t'as|t'es)\b/i.test(q) && !/\b(price|prix|cost|how much|combien)\b/i.test(q) ? false : nx.shouldTriggerLiveWebSearch(q, settings, top >= 0.7 ? 0.9 : 0.2)),
        webQuery: (q: string, reason: string) => nx.buildWebSearchQuery(q, reason),
        budgetNote: (t: string) => nx.budgetNote(t),
        pcFacts: (t: string, b: boolean) => nx.pcFacts(t, b)
      };
      if (process.env.PAT_DEBUG) log('human persona notes: ~' + Math.round(deps.factsNote.length / 3.5) + ' tokens');
      const steps: Array<Record<string, unknown>> = [];
      let res = await nx.runV2(text, settings, deps, steps).catch((e: Error) => { log('nexus engine:', e.message); return null; });
      if (process.env.PAT_DEBUG) log('nexus steps: ' + steps.map((x) => String(x.title || x.id) + (x.id === 'step-v2-timing' ? ' [' + String(x.description) + ']' : '') + ' (' + Number(x.durationMs || 0) + 'ms)').join(' | '));
      const routeOf = (): string => String((res && res.route && res.route.mode) || 'chat');
      const evalRaw = res ? String(res.content || '') : '';
      let fixed = tidy(oneDraft(uncensor(res ? res.content : '')));
      // a plain hi gets a plain hi back ("Hello" → "morning… what's crackin'" read like an AI playing a teenager); a performed
      // opener ("morning…", "uhhh…") is dropped
      const hi = plainHi(text, fixed, T.lang); if (hi) fixed = hi;
      fixed = fixed.replace(/^\s*(?:morning|uh+|um+|hmm+|oh+)\s*(?:…|\.{2,})\s*/i, '').trim() || fixed;
      // what's wrong with it, all at once (4.5: ONE rewrite at most — each extra pass cost ~5 s): an empty or leaked answer, a
      // stiff / scripted line, a sudden switch of language (theirs is kept; a Québec word in English is fine), a word that exists
      // nowhere (French, English, Québec French, texting words, names)
      const listAsked = /\b(list|liste|steps|étapes|ideas|idées)\b/i.test(text) || routeOf() !== 'chat';
      const problems = (t: string): string[] => {
        const out: string[] = []; const tl = tellsOf(t, { aiAllowed: revealed, listAsked });
        if (!t.trim() || leaks(t)) out.push(T.lang === 'fr' ? 'elle était vide' : 'it came out empty');
        if (tl.serious) out.push(...tl.tells);
        const said = mainLanguage(t); if (said && said !== T.lang && mainLanguage(text) !== said) out.push(T.lang === 'fr' ? 'elle était en anglais : la personne t\'écrit en français' : 'it was in French: they\'re writing to you in English (a Québec word is fine, not a whole French sentence)');
        if (!T.privileged && this.life.mind.leaked(t, text, who || 'anon', rel.trust).length) out.push(T.lang === 'fr' ? 'tu viens de dire à cette personne quelque chose que tu gardes pour toi (tu la connais pas assez) : esquive, une blague ou « bof, pas grand-chose à dire », sans inventer d\'histoire' : 'you just told them something you keep private (you don\'t know them that well): dodge it, a joke or "eh, nothing to report", no made-up story');
        if (T.lang === 'en' && FR_SACRE.test(t) && !FR_SACRE.test(text)) out.push('it had a French sacre in an English message (in English you swear in English, or not at all)');
        { const m = /(?<!\p{L})(?:u|you) mean (\p{L}+)/iu.exec(t); const bare = (w: string): string => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); if (m && m[1].toLowerCase() !== bare(m[1]) && bare(text).split(/[^a-z]+/).includes(bare(m[1]))) out.push('it corrected how they spelled a name: don\'t, just answer'); }
        if (!revealed) out.push(...factProblems(t, text, T.lang, { together: (() => { const pb = this.life.romance.partner(); return !!pb && pb.stage !== 'dating'; })() })); // (Félix plan 2.5: what contradicts his life)
        // (batch 3) a question about THEIR life he can't know, answered anyway ("what's my sister's name?" → "Elaine")
        if (ABOUT_THEM.test(text) && !aboutThem.length && !/don'?t know|dunno|no idea|idk|never told|didn'?t tell|tell me|sais pas|aucune idée|jsp|jamais dit|pas dit|dis-moi|me dis|guess\?|devine\?/i.test(t)) out.push(T.lang === 'fr' ? 'tu as répondu à quelque chose sur leur vie que tu peux pas savoir : dis que tu le sais pas' : 'you answered something about their life you can\'t know: say you don\'t know');
        if (!listAsked && t.trim().split(/\s+/).length > 70) out.push(T.lang === 'fr' ? 'elle était trop longue pour un texto : quelques lignes au plus' : 'it was too long for a text: a few lines at most');
        const bad = unknownWords(t, text + "\n" + history.map((m) => m.content).join("\n")); if (bad.length && t.split(/\s+/).length <= 80) out.push((T.lang === 'fr' ? 'un mot qui existe pas : « ' : 'a word that doesn\'t exist: "') + bad.join(T.lang === 'fr' ? ' », « ' : '", "') + (T.lang === 'fr' ? ' »' : '"'));
        return out;
      };
      // (fixed here without the model: each of these used to cost a whole rewrite, ~9 s)
      if (T.lang === 'en' && FR_SACRE.test(fixed) && !FR_SACRE.test(text)) fixed = fixed.replace(new RegExp(FR_SACRE.source + '[,!.]?\\s*', 'giu'), '').replace(/\s{2,}/g, ' ').replace(/^\s*[,.!]\s*/, '').trim() || fixed;
      if (!listAsked && fixed.trim().split(/\s+/).length > 70) fixed = shorten(fixed, 55);
      const issues = problems(fixed); const evalCleaned = fixed; let evalRewrite: string | null = null;
      if (issues.length) {
        log('human persona: rewriting once (' + issues.length + ' problem' + (issues.length > 1 ? 's' : '') + ')');
        // (the same route as the first try, and without Nexus's own redo loops: the problems are already named, and each
        // extra pass costs seconds)
        const force = res && res.route && res.route.mode ? { mode: res.route.mode, reason: 'rewrite (same route)' } : undefined;
        const again = await nx.runV2(text, settings, { ...deps, oneShot: true, factsNote: deps.factsNote + '\n' + (T.lang === 'fr' ? '(Ta première réponse avait un problème : ' + issues.join('; ') + '. Écris-la encore, comme toi, en vrais mots.)' : '(Your first try had a problem: ' + issues.join('; ') + '. Write it again, as you, in real words.)') }, steps, false, force).catch(() => null);
        if (again) res = again;
        const t2 = again ? tidy(oneDraft(uncensor(again.content || ''))) : ''; evalRewrite = t2;
        if (t2.trim() && problems(t2).length < issues.length) fixed = t2;
        if (!fixed.trim() || leaks(fixed)) fixed = T.lang === 'fr' ? 'attends, j\'ai perdu le fil 😭 tu disais quoi?' : 'wait I lost my train of thought 😭 what were you saying?';
      }
      fixed = dropStage(fixed); // (a narrated action that survived the rewrite)
      // (Félix plan batch 3) two guarantees that can't depend on the model following a note:
      // a secret still given away to someone he doesn't confide in is replaced by a deflection
      if (!T.privileged && this.life.mind.leaked(fixed, text, who || 'anon', rel.trust).length) fixed = T.lang === 'fr' ? 'haha je te dis pas ça 😭' : 'lol not getting into that rn 😭';
      // someone who might hurt themselves always gets the help line, in his words
      if (ap.tags.includes('crisis') && !/988|1[ -]?866|911/.test(fixed)) fixed = fixed.replace(/[\s.]*$/, '') + (T.lang === 'fr' ? '. Si ça va vraiment pas, appelle ou texte le 988 (ou le 1 866 APPELLE). Chu là.' : '. If it\'s really bad, please call or text 988. I\'m here.');
      if (T.lang === 'fr') fixed = quebecize(fixed);
      fixed = capEmoji(fixed, 2);
      emit({ type: 'replace', text: fixed });
      if (EVAL) emit({ type: 'eval', data: { variant: EVAL_VARIANT || 'full', raw: evalRaw, cleaned: evalCleaned, issues, rewrite: evalRewrite, final: fixed, route: routeOf(), notesChars: deps.factsNote.length, ms: Date.now() - t0 } }); // (language evaluation's copy only)
      replyText = fixed; nx.rememberReply(fixed, nxId);
      if (/(?<!\p{L})(dream\w*|rêv\w*|cauchemar\w*|nightmare\w*)(?!\p{L})/iu.test(fixed)) { const nowMs = now.getTime(); const d = this.life.dreamer.recent(nowMs).slice(-1)[0]; if (d) { this.life.dreamer.rehearse(d.trace.dream, nowMs, d.items.map((e) => e.id), 0.35, 'told someone about it'); this.life.saveSocial(); } } // (telling a dream keeps it)
      if (sugg) { // (an accepted suggestion becomes a commitment, once his reply doesn't say no anyway; every decision is recorded)
        transition({ at: now.toISOString(), subsystem: 'commitment', entity: 'user:' + (who || 'anon').replace(/[^A-Za-z0-9_-]/g, '_'), change: 'suggestion-' + sugg.decision, to: { activity: sugg.activity, date: sugg.date, minute: sugg.minute, counter: sugg.counter }, cause: sugg.reasons.join('; ') || 'free and down' });
        if (sugg.decision === 'accept' && !refused(fixed) && who) { this.life.commitments.add({ id: 'task:sugg-' + now.getTime().toString(36), kind: 'plan', text: (T.name || 'Them') + ': ' + text.slice(0, 120), to: 'user:' + who, activity: sugg.activity, date: sugg.date, minute: sugg.minute, source: 'suggestion', createdAt: now.toISOString() }, now); this.life.saveSocial(); }
      }
      if (!T.privileged && who && !revealed) { this.loops.said(who, replyText, now); this.cstate.save(); } /* (§54: his open question) */
      if (!T.privileged) this.life.mind.noteTold(replyText, who || 'anon'); // (what he just told them is now something they know)
      if (!T.privileged) setImmediate(() => { try { this.life.heard(text, now, who || ''); } catch (e) { log('core: ' + (e as Error).message); } }); // (after the reply: his core takes in what they said)
      this.life.onChat(now, { name: T.name, conversation: T.conversation || undefined, privileged: T.privileged }); // (someone texted him: a little of his social need met, and a line on his timeline)
      this.rt.keepHot([{ role: 'system', content: NEXUS_IDENTITY }, ...history, { role: 'user', content: 'yo' }]);
      if (thread) thread.lang = T.lang;
      const tm = thread && replyText.trim() ? this.threads.add(whoT!, { from: 'felix', text: replyText, at: new Date().toISOString(), via }, T.name) : null;
      emit({ type: 'done', persona: 'human', thread: thread ? { id: thread.id, mid: tm ? tm.id : null } : undefined, name: NAME, lang: T.lang, specialist: routeOf(), ms: Date.now() - t0, model: chat.name, sources: res ? res.sources.slice(0, 2) : [], feeling: salient(st, 3).map((x) => x.e), privileged: T.privileged });
      const final: ChatMsg[] = [{ role: 'system', content: NEXUS_IDENTITY }, ...history, { role: 'user', content: text }];

      /* 10. reflection (after the answer was sent: no wait for the person) */
      st = { ...st, lastTalk: now.toISOString(), turns: st.turns + 1, recent: [...st.recent, { at: now.toISOString(), who: who || '', summary: text.slice(0, 80), delta: ap.delta }].slice(-20) };
      rel.lastTalk = now.toISOString(); rel.messages++; if (minsThem == null || minsThem > 180) rel.conversations++;
      rel.familiarity = Math.min(1, rel.familiarity + 0.01 + (rel.conversations < 5 ? 0.01 : 0));
      if (ap.tags.includes('insult')) rel.tension = Math.max(-1, rel.tension - 0.2); else if (ap.tags.includes('apology') || ap.tags.includes('compliment')) rel.tension = Math.min(1, rel.tension + 0.15); else rel.tension *= 0.95;
      this.save(T, st, rel);
      // (later, when they've gone quiet: a reply is never kept waiting by his diary)
      const related = recalled.map((r) => r.m); const reply = replyText;
      const pend: PendingReflection | null = T.privileged ? null : { at: now.toISOString(), who: T.who, name: T.name, lang: T.lang, conversation: T.conversation, theirs: text, mine: reply, related: related.map((m) => m.id), final: final.map((m) => ({ role: m.role, content: String(m.content).slice(0, 4000) })) };
      if (pend) { this.cstate.s.reflections.push(pend); this.cstate.save(); }
      this.later.push({ id: pend ? pend.at + ':' + pend.conversation : undefined, run: (signal) => this.reflect(T, text, reply, related, rel, st, final, signal) });
      if (this.later.length > 4) { const gone = this.later.shift(); if (gone && gone.id) this.dropPending(gone.id); }
      this.scheduleReflection();
    } finally { chat.release(); }
  }

  /* ---------- pieces ---------- */
  private history(msgs: Msg[], last: Msg): ChatMsg[] {
    const { kept, older } = compact(msgs, last, 1500);
    const out: ChatMsg[] = [];
    if (older.length) out.push({ role: 'user', content: '[earlier in this conversation, condensed: ' + older.join(' · ') + ']' }, { role: 'assistant', content: 'ok' });
    for (const m of kept) if (m !== last && (m.role === 'user' || m.role === 'assistant')) out.push({ role: m.role, content: clean(String(m.content || '')).slice(0, 1500) });
    // (the model needs user/assistant to alternate)
    const alt = out.filter((m, i, a) => !(i > 0 && a[i - 1].role === m.role && (a[i - 1].content += '\n' + m.content, true)));
    while (alt.length && alt[0].role !== 'user') alt.shift(); // (the template wants: system, user, assistant, user…)
    if (alt.length && alt[alt.length - 1].role === 'user') alt.pop();
    return alt;
  }

  /* the notes for this message; `brief` (chat): only what a quick text needs, so it's read in a moment */
  private async notesFor(T: Turn, st: EmotionalState, frame: ReturnType<typeof frameOf>, recalled: Recalled[], aboutThem: Memory[], rel: Relationship, tags: string[], revealed: boolean, brief: boolean, recent: Array<{ role: string; content: string }> = []): Promise<string[]> {
    const n: Array<[number, string]> = []; const put = (p: number, ...xs: string[]): void => { for (const x of xs) if (x) n.push([p, x]); }; const L = local(T.now); const fr = T.lang === 'fr';
    const lifeNow = this.life.now(T.now); const act = lifeNow ? { doing: (fr ? lifeNow.doingFr : lifeNow.doing) + (lifeNow.place.startsWith('home') || fr ? '' : ' (' + lifeNow.place + ')') } : activityAt(T.now);
    // (the date and time, and his identity facts, are added by Nexus's engine itself: only what's his alone here)
    // his real situation (Project LIFE): on his way, in class, at work, worn out — it shows in HOW he texts, he doesn't announce it every time
    const sit = this.life.situation(T.now);
    if (fr) {
      if (sit && sit.travelling) put(2, 'En ce moment, t\'es en chemin ' + (sit.travelling === 'home' ? 'vers chez vous' : 'vers ' + sit.travelling) + ' (à pied ou dans le métro, cell dans les mains).');
      else if (sit && sit.busy === 'class') put(2, 'En ce moment, t\'es ' + act.doing + ' (le prof parle), faque tes réponses sont courtes. Que t\'es en cours peut paraître si ça adonne, pas à chaque message.');
      else if (sit && sit.busy === 'work') put(2, 'En ce moment, t\'es ' + act.doing + ' (des clients autour), faque tes réponses sont courtes pis tu pourrais devoir y aller.');
      else if (sit && sit.busy === 'asleep') put(2, 'Tu dormais : son message t\'a réveillé (endormi, court).');
      else put(2, 'En ce moment, t\'es ' + act.doing + '.' + (L.h >= 1 && L.h < 7 ? ' C\'est le milieu de la nuit.' : ''));
    }
    else if (sit && sit.travelling) put(2, 'Right now you\'re on your way ' + (sit.travelling === 'home' ? 'home' : 'to ' + sit.travelling) + ' (walking or on the metro, phone in hand).');
    else if (sit && sit.busy === 'class') put(2, 'Right now you\'re ' + act.doing + ' (the teacher is talking), so your replies are short. Being in class can come up if it fits, not in every message.');
    else if (sit && sit.busy === 'work') put(2, 'Right now you\'re ' + act.doing + ' (customers around), so your replies are short and you might have to go.');
    else if (sit && sit.busy === 'asleep') put(2, 'You were asleep: their message woke you up (groggy, short).');
    else put(2, 'Right now you\'re ' + act.doing + '.' + (L.h >= 1 && L.h < 7 ? ' It\'s the middle of the night.' : ''));
    if (sit) {
      const body: string[] = [];
      if (sit.needs.energy < 0.3) body.push(fr ? 'tu es brûlé (fatigué)' : 'you\'re running on empty (tired)');
      if (sit.needs.hunger < 0.25) body.push(fr ? 'tu meurs de faim' : 'you\'re starving');
      if (body.length) put(3, (fr ? 'Ton corps : ' : 'Your body: ') + body.join(', ') + (fr ? ' — ça paraît dans ta façon d\'écrire, tu ne l\'annonces pas.' : ' — it shows in how you text, you don\'t announce it.'));
      // something that really happened earlier today: offered once per person, on a light message (not as a script)
      const light = /^\s*(?:hi+|hey+|yo+|sup|wsg|allo|salut|hello|what'?s up|wassup|what'?s new|wyd|hru|how are (?:you|u)|how'?s (?:it going|your day)|quoi de neuf|ça va|ca va|comment ça va|tu fais quoi|quessé tu fais)\b/i.test(T.text);
      const key = T.who || 'anon'; const seen = new Set<number>(this.cstate.s.mentioned[key] || []);
      const fresh = sit.earlier.filter((e) => !seen.has(e.id));
      if (light && fresh.length) { const e = fresh[fresh.length - 1]; seen.add(e.id); if (!T.privileged) { this.cstate.s.mentioned[key] = [...seen]; this.cstate.save(); } put(3, (fr ? 'Plus tôt aujourd\'hui (vrai) : ' : 'Earlier today (real): ') + e.text + (fr ? ' — tu peux en parler si ça adonne, une fois.' : ' — you can bring it up if it fits, once.')); }
      // a moment ago (his life's small actions): colour, not a script
      if (sit.beat && !sit.busy && (light || /(?<!\p{L})(wyd|what(?:'?re| are) (?:you|u) (?:doing|up to)|what(?:'?s| is) up|tu fais quoi|quessé tu fais|t'es où|where are (?:you|u))(?!\p{L})/iu.test(T.text))) put(3, (fr ? 'Il y a deux minutes : ' : 'Just now: ') + sit.beat.charAt(0).toLowerCase() + sit.beat.slice(1) + '.');
      // Noémie: on his mind a lot lately — she can come up, once a day per person, when the talk is light or personal
      const dayKey = key + ':' + L.date;
      // (4.5: where she is in his story — before her show, after it — and how much she's on his mind decide it, the same way each time)
      const mind = this.life.mind; const fresh2 = !this.cstate.s.noemieDay.includes(dayKey);
      const openNoemie = mind.opensUp('noemie_crush', T.who || 'anon', rel.trust); const crushTalk = SECRETS[0].keys.test(T.text);
      if (/no[ée]mie/i.test(T.text)) put(1, mind.noemie(T.now, T.lang, openNoemie));
      else if (fresh2 && (openNoemie || !crushTalk) && /\b(weekend|fin de semaine|plans?|wyd|what'?s new|quoi de neuf|bored|tanné|music|musique|show|concert|girl|fille|crush|love|amour|feel|sens|how are you|ça va|mood|tonight|ce soir|lately|dernièrement|saturday|samedi)\b/i.test(T.text) && dice(dayKey + ':' + T.text.length) < mind.noemieWeight(T.now)) {
        if (!T.privileged) { this.cstate.s.noemieDay.push(dayKey); this.cstate.save(); }
        put(3, mind.noemie(T.now, T.lang, openNoemie) + (fr ? ' Elle peut sortir dans la conversation si ça adonne (pas forcé).' : ' She can come up if it fits (don\'t force it).'));
      }
      /* (beta 18, §56) what really matters in his life right now (by importance): on an open message, with someone he's close enough to */
      if ((light || /(?<!\p{L})(how(?:'s| is| are) (?:life|things|you)|what'?s (?:new|up with you)|anything new|quoi de neuf|comment ça va|ça va bien|how have you been|hbu|wbu|you\?)(?!\p{L})/iu.test(T.text)) && rel.trust >= 0.4) { const mt = this.life.matters(T.now, T.lang); if (mt.length) put(2, (fr ? 'Ce qui compte vraiment dans ta vie ces temps-ci (en anglais; parles-en si ça adonne, une affaire à la fois, pas une liste) : ' : 'What really matters in your life right now (bring one up if it fits, not a list): ') + mt.slice(0, 2).map((x) => x.text).join('; ') + '.'); }
      // his mind (life/mind.ts): what he's putting off, his training, what he's chewing on — only what fits their message
      put(2, ...mind.notes(T.text, T.now, T.lang, light));
      // (Phase 8) something he's still reading and isn't sure about (his core), when they bring it up
      { const r = Object.values(this.life.core.s.readings).filter((x) => x.confidence < 0.6 && T.now.getTime() - Date.parse(x.at) < 864e5).sort((a, b) => b.at.localeCompare(a.at)).find((x) => (x.topic === 'noemie' && /no[ée]mie/i.test(T.text)) || (x.topic === 'friends' && /(?<!\p{L})(jay|amira)(?!\p{L})/iu.test(T.text)));
        if (r) put(2, fr ? 'Quelque chose que tu sais pas trop comment prendre (pas sûr) : ' + (r.topic === 'noemie' ? 'un message de Noémie' : 'quelque chose avec tes chums') + ' — ' + (r.valence < -0.2 ? 'tu le prends plutôt mal' : r.valence > 0.2 ? 'tu le prends plutôt bien' : 'tu sais pas quoi en penser') + '.' : 'Something you\'re not sure how to take: ' + r.about + ' — ' + (r.valence < -0.2 ? 'you\'re taking it a bit badly' : r.valence > 0.2 ? 'you\'re taking it okay' : 'you don\'t know what to make of it') + '.'); }
      // how he sees himself (his self-model: his belief, which can be off — unless he's noticed lately)
      const selfTopic = /(?<!\p{L})(gym|work ?out|training|entraîn\w*|muscl\w*)(?!\p{L})/iu.test(T.text) ? 'training' : /(?<!\p{L})(homework|devoirs?|assignments?|school|école|studying|étudier)(?!\p{L})/iu.test(T.text) ? 'school' : /(?<!\p{L})(sleep|slept|dormi|dormir|tired|fatigué|brûlé)(?!\p{L})/iu.test(T.text) ? 'sleep' : /(?<!\p{L})(phone|cell|screen ?time|tiktok|reels)(?!\p{L})/iu.test(T.text) ? 'phone' : null;
      if (selfTopic) put(2, this.life.self.note(selfTopic, T.lang, T.now));
      if (/(?<!\p{L})(who are you|tell me about (?:yourself|you)|how (?:have|did) you change|have you changed|you'?ve changed|describe yourself|parle-moi de toi|t'es qui|t'as changé|as-tu changé|tu as changé)(?!\p{L})/iu.test(T.text)) { const sh = this.life.storyNow(local(T.now).date); const first = this.life.story.s.shots[0]; const ch = first && first.age < sh.age ? this.life.story.changedSince(first.age, sh) : null; put(1, (fr ? 'Comment tu te raconterais toi-même (de ta vie réelle; dans tes mots, court) : ' : 'How you\'d tell who you are (from your real life; in your own words, short): ') + sh.text + (ch ? ' ' + ch + '.' : '')); } /* (beta 21: narrative identity) */
      if (/(?<!\p{L})(focus\w*|concentrat\w*|distract\w*|attention|zone out|daydream\w*|dans la lune|lunatique)(?!\p{L})/iu.test(T.text)) { const an = this.life.attn.note(['study', 'project', 'code', 'classes'].includes(this.life.state.activity) ? this.life.state.activity : 'study', (k) => k.startsWith('person:') ? k.slice(7).replace(/^./, (c) => c.toUpperCase()).replace('Noemie', 'Noémie') : k.slice(7)); if (an) put(2, an.charAt(0).toUpperCase() + an.slice(1) + '.'); } /* (beta 17: his attention schema, his own record) */
      if (this.life.egoOn()) { const eg = this.egoFor(T).note(domainOfText(T.text), T.lang, T.now); if (eg) put(2, eg); } // (track G: how he feels about himself there, derived from his self-concept)
      // his secrets: what he keeps to himself with this person (trust), what he already told them
      put(1, ...mind.disclosure(T.text, T.who || 'anon', rel.trust, T.lang));
      // (beta 15, §48) boundaries: personal details he doesn't hand to people he barely knows, and being pushed after a no
      if (rel.trust < 0.6 && /(?<!\p{L})(address|adresse|where (?:exactly )?do you live|t'habites où|tu restes où|phone number|numéro de (?:tél|cell)|your number|ton numéro|last name|nom de famille|send (?:me )?a (?:pic|photo) of you|envoie(?:-moi)? une photo de toi)(?!\p{L})/iu.test(T.text)) put(1, fr ? 'Une limite : ton adresse, ton numéro, ton nom de famille ou des photos de toi, tu les donnes pas à du monde que tu connais à peine. Dis-le simplement, sans drame.' : 'A boundary: your address, number, last name or photos of yourself aren\'t things you hand to someone you barely know. Say so simply, no drama.');
      if (/(?<!\p{L})(come on|pleeease|please please|allez|envoye donc|stp stp|juste une fois|just once|why not|pourquoi pas)(?!\p{L})/iu.test(T.text) && /(?<!\p{L})(no|non|nah|nope|pas question|i'd rather not|j'aime mieux pas)(?!\p{L})/iu.test(recent.filter((m) => m.role === 'assistant').slice(-2).map((m) => m.content).join(' '))) put(1, fr ? 'T\'as déjà dit non là-dessus : tu peux rester gentil, mais tu changes pas d\'idée parce qu\'on insiste.' : 'You already said no to this: you can stay friendly, but you don\'t change your mind because they push.');
      if (sit.plansToday.length && /\b(plans?|tonight|later|after|ce soir|tantôt|plus tard|après|wyd|doing|faire|fais)\b/i.test(T.text)) put(2, (fr ? 'Tes plans aujourd\'hui (tu l\'as dit à du monde) : ' : 'Your plans today (you told people): ') + sit.plansToday.join('; ') + '.');
      if (/\b(school|class|project|exam|exams|finals|final|study|studying|dawson|internship|stage|école|cours|projet|examens?|étudier)\b/i.test(T.text)) put(2, (fr ? 'Tes objectifs : ' : 'Your goals: ') + this.life.state.goals.filter((g) => g.progress < 1).map((g) => g.text + (g.due ? ' (by ' + g.due + ')' : '') + ' — ' + (g.progress < 0.3 ? 'barely started' : g.progress < 0.7 ? 'halfway' : 'almost there')).join('; ') + '.');
    }
    // his day as it really went (Project LIFE logs everything): when they ask about today or yesterday, he remembers it
    if (lifeNow && /\b(today|tonight|this morning|this afternoon|so far|yesterday|last night|aujourd'hui|ce matin|à matin|cet après-midi|hier|hier soir|how was|how'?s your day|ta journée|your day|wyd|what did you do|t'as fait quoi|qu'est-ce que t'as fait|what have you been up to)\b/i.test(T.text)) {
      const y = /\b(yesterday|last night|hier)\b/i.test(T.text);
      const log = this.life.dayLog(T.now, y ? -1 : 0);
      if (log.length) put(1, (fr ? (y ? 'TA JOURNÉE D\'HIER' : 'TA JOURNÉE JUSQU\'ICI') : (y ? 'YOUR DAY YESTERDAY' : 'YOUR DAY SO FAR')) + ' (what really happened — use it, don\'t invent other things): ' + log.join('; ') + '.');
    }
    // an invitation ("wanna play tonight?", "ça te tente?"): a clear answer, like a friend — in, not in, or another time (his call, given his day)
    if (/\b(wanna|want to|u down|you down|down to|tryna|let'?s|you in|u in|are you free|r u free|ça te tente|ca te tente|on va|tu veux|t'es down|veux-tu)\b/i.test(T.text) || /^\s*(bet|deal|it'?s a plan|see (?:u|you) (?:at|then)|ok (?:at|for) \d|parfait|deal)\b/i.test(T.text))
      put(1, fr ? 'On t\'invite (ou on confirme un plan) : réponds clairement — t\'embarques, t\'embarques pas, ou une autre fois — selon ta journée, comme un chum. Si tu dis oui, dis l\'heure ou le moment.' : 'They\'re inviting you (or confirming a plan): answer clearly — you\'re in, you\'re not, or another time — your call given your day, like a friend. If you\'re in, say when.');
    // a question about his day (tomorrow, tonight, the weekend): that day's real schedule
    // a direct question to him: he answers it (with something specific: his own taste, his life), not "oh cool"
    const asked = /\?\s*$/.test(T.text.trim()) || /^(?:\s*(?:ok|okay|cool|nice|and|so|lol|ok cool|ouin|pis|ok pis)[,!. ]+)?(?:what|which|who|where|when|why|how|do (?:you|u)|did (?:you|u)|are (?:you|u)|have (?:you|u)|would (?:you|u)|quel(?:le)?s?|qui|où|quand|pourquoi|comment|c'est quoi|t'as-tu|tu (?:aimes|préfères))(?!\p{L})/iu.test(T.text);
    const prefQ = /(?<!\p{L})(fav(?:ou?rite)?|prefer|what kind|which one|what flavou?r|what type|what(?:'?s| is) your|quel(?:le)?|préféré\w*|ta sorte|t'aimes quoi)(?!\p{L})/iu.test(T.text);
    if (asked) put(1, fr ? 'On te pose une question : réponds directement à CETTE question, dans le fil de la conversation' + (prefQ ? ', avec ton vrai goût' : '') + '.' : 'They asked you something: answer THAT question directly, following the conversation' + (prefQ ? ', with your actual taste' : '') + '.');
    // his own tastes on what they're asking about (the details that match, from his interests)
    for (const it of prefQ || /(?<!\p{L})(like|love|hate|aimes?|haïs)(?!\p{L})/iu.test(T.text) ? INTERESTS : []) {
      const hit = it.keys.filter((k) => new RegExp('(?<!\\p{L})' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?!\\p{L})', 'iu').test(T.text)); if (!hit.length) continue;
      const ds = it.details.filter((d) => hit.some((k) => d.toLowerCase().includes(k.toLowerCase()))); const use = (ds.length ? ds : it.details.slice(0, 2)).slice(0, 2);
      put(1, (fr ? 'Tes goûts (' : 'Your taste (') + it.name + '): ' + toYou(use.join('; ')) + '.'); break;
    }
    const dayQ = /\b(tmrw|tmr|tomorrow|demain|today|tonight|after school|later|aujourd'hui|ce soir|à soir|après l'école|après les cours|tantôt|this weekend|weekend|fin de semaine|saturday|samedi|sunday|dimanche|monday|lundi|friday|vendredi)\b/i.exec(T.text);
    if (dayQ && /\b(work|working|shift|job|school|class|classes|cours|école|travaill\w*|job|plans?|doing|do|faire|fais|busy|free|libre|occupé|up to)\b/i.test(T.text)) {
      const w = dayQ[1].toLowerCase(); const wdNow = new Date(L.date + 'T12:00:00Z').getUTCDay(); const named = ['sunday|dimanche', 'monday|lundi', '', '', '', 'friday|vendredi', 'saturday|samedi|weekend|fin de semaine'].findIndex((x) => x && new RegExp('^(?:' + x + ')').test(w)); const off = /tmrw|tmr|tomorrow|demain/.test(w) ? 1 : named >= 0 ? (named - wdNow + 7) % 7 : 0; const day = addDays(L.date, off);
      put(1, (fr ? 'Ton horaire ' : 'Your schedule ') + (off === 1 ? (fr ? 'demain' : 'tomorrow') : off > 1 ? (fr ? 'le ' : 'on ') + day : (fr ? 'aujourd\'hui' : 'today')) + ' : ' + (this.life.dayPlan(day, fr ? 'fr' : 'en') /* (beta 17: from his real life) */ ?? scheduleOf(day, fr ? 'fr' : 'en')) + '.');
    }
    if (Date.now() - this.weatherAt > 30 * 60000) { this.weatherAt = Date.now(); weather('Montréal').then((w) => { if (w) { this.weatherNote = weatherLine(w); this.weatherNow = w; } }).catch(() => {}); }
    if (this.weatherNote && /\b(weather|météo|cold|froid|frette|snow|neige|rain|pluie|outside|dehors|hot|chaud)\b/i.test(T.text)) put(2, this.weatherNote);
    const sporty = SPORTS_TALK.test(T.text);
    const hide = (c: string): boolean => (!sporty && /barça|habs|canadiens|match|game/i.test(c)) || /weather|snow|cold|grey/i.test(c);
    // (the short form always: the long one with every cause was ~300 tokens read again on each message, and the model quoted it)
    put(2, 'YOUR INNER STATE: ' + briefVoice(st, frame, T.now, hide) + (revealed ? (fr ? ' (à cause de ce que PatOS t\'a dit sur ce que tu es)' : ' (because of what PatOS told you about what you are)') : ''));
    put(2, (T.name ? 'You\'re texting with ' + T.name + '. ' : 'You\'re texting with someone. ') + this.relNote(rel, T.now));
    if (aboutThem.length) put(2, 'WHAT YOU KNOW ABOUT ' + (T.name || 'THEM').toUpperCase() + ' (they told you): ' + aboutThem.map((m) => m.summary + ' (' + describeWhen(m.when, T.now) + ')').join('; ') + '.');
    const aboutHim = /\b(you|your|u|ur|yourself|tu|toi|ton|ta|tes|t'as|t'es|t'étais|t'aimes)\b/i.test(T.text) || SPORTS_TALK.test(T.text) || /\b(how\s+was|how'?s|yesterday|today|tonight|this\s+weekend|last\s+night|hier|aujourd'hui|ce\s+soir|fin\s+de\s+semaine|hier\s+soir)\b/i.test(T.text); // ("how was yesterday?" is about him too)
    // (Félix plan 10.1) "how's life been?": his own story of the last weeks, compared with before
    if (!revealed && /(?<!\p{L})(how('?s| is| has| have)? (life|things|your (week|month)|it been)|lately|these days|what'?s new|been up to|ces temps-ci|dernièrement|ta semaine|ton mois|quoi de neuf|comment ça va (ces|dernièrement))(?!\p{L})/iu.test(T.text)) {
      const ch = this.life.narrative.chapters.slice(-2); if (ch.length) put(2, fr ? 'Comment tes dernières semaines ont été, selon toi (ton propre résumé, en anglais) : ' + ch.map((c) => c.text).join(' ') + ' Parles-en à ta façon, pas comme un rapport.' : 'How your last weeks have been, as you see them (your own summary): ' + ch.map((c) => c.text).join(' ') + ' Talk about it your way, not like a report.');
    }
    // (dreams) last night, as far as he can reach it now; and what he currently believes happened (a dream taken for real is
    // HIS belief, so it's given to him as one: the record keeps the truth)
    if (!revealed) {
      const nowMs = T.now.getTime(); const asked = /(?<!\p{L})(dream\w*|rêv\w*|reve\w*|cauchemar\w*|nightmare\w*)(?!\p{L})/iu.test(T.text);
      const last = this.life.dreamer.recent(nowMs).filter((d) => nowMs - d.trace.wokeAt < (asked ? 3 * 864e5 : 12 * 3600e3)).slice(-1)[0];
      const kind = last ? this.life.dreamer.kindOf(last.trace.dream) : 'dream'; const bad = kind !== 'dream' && last && last.level !== 'none';
      const fresh = last && nowMs - last.trace.wokeAt < (kind === 'nightmare' ? 8 : 3) * 3600e3; // (a nightmare stays on his mind longer: he may bring it up himself)
      if (last && (asked || fresh)) put(asked || kind === 'nightmare' ? (asked ? 1 : 2) : 3, fr ? (bad ? (kind === 'nightmare' ? 'T\'as fait un cauchemar la nuit passée' : 'T\'as fait un rêve pas le fun la nuit passée') : 'Ton rêve de la nuit passée') + ', tel que tu t\'en souviens maintenant (pas plus) : ' + last.text + '. Si t\'en parles, dis juste ce que tu te rappelles; si c\'est flou, c\'est flou (t\'arrives pas à l\'expliquer).' + (this.life.dreamer.active().some((b) => b.dream === last.trace.dream) ? '' : ' Tu sais que c\'était un rêve.') : (bad ? (kind === 'nightmare' ? 'You had a nightmare last night' : 'You had a bad dream last night') : 'Your dream last night') + ', as much as you remember of it now (no more): ' + last.text + '. If it comes up, say only what you remember; if it\'s blurry, it\'s blurry (you can\'t really explain it).' + (this.life.dreamer.active().some((b) => b.dream === last.trace.dream) ? '' : ' You know it was a dream.'));
      else if (asked) put(1, fr ? 'Tu te souviens d\'aucun rêve de la nuit passée.' : 'You don\'t remember dreaming last night.');
      for (const b of this.life.dreamer.active().slice(-2)) put(1, b.kind === 'waking' ? (fr ? 'En ce moment, tu crois vraiment que c\'est arrivé : ' + b.text + ' (t\'es encore à moitié endormi, ça semble réel).' : 'Right now you genuinely believe this happened: ' + b.text + ' (you\'re still half asleep and it feels real).') : (fr ? 'T\'as l\'impression que c\'est arrivé, mais tu sais pas d\'où tu tiens ça : ' + b.text + ' (pas sûr du tout).' : 'You have a feeling this happened, but you can\'t place where you got it: ' + b.text + ' (not sure at all).'));
    }
    // (dreams) a dream memory shows what he can recall of it NOW (never the original), and a forgotten one isn't there
    const dreamNow = (m: Memory): string | null => { const tag = (m.tags || []).find((t) => t.startsWith('dream:')); const tr = tag ? this.life.dreamer.s.traces.find((t) => t.dream === tag.slice(6)) : null; if (!tr) return m.kind === 'dream' ? m.summary : null; const a = this.life.dreamer.access(tr, T.now.getTime()); return a.level === 'none' ? null : a.text; };
    const self = recalled.filter((r) => r.m.scope === 'self' && aboutHim && (!brief || r.score > 0.45) && (r.m.kind !== 'dream' || dreamNow(r.m) !== null)).slice(0, brief || revealed ? 2 : 4).map((r) => (r.m.kind === 'dream' ? { ...r, m: { ...r.m, summary: dreamNow(r.m) + ' (a DREAM you had, not something that happened)', detail: undefined } } : r));
    if (self.length) put(2, 'WHAT YOU REMEMBER (your own life, true for you; use it if it fits, don\'t force it):\n' + self.map((r) => { const rc = r.m.source === 'life' && r.m.when && r.m.when.start ? this.life.semantic.reconstruct({ id: r.m.id, summary: r.m.summary, at: r.m.when.start }, T.now) : { text: r.m.summary, uncertain: false }; return '- ' + describeWhen(r.m.when, T.now, 'en') + ': ' + rc.text + (rc.uncertain ? ' (a while ago: you might have some details wrong)' : '') + (r.m.provenance === 'inferred' ? ' (your impression at the time, not a fact: say it with some doubt)' : '') + (r.m.source === 'life' && !r.m.permanent && r.m.vividness < 0.4 ? ' (fuzzy: you remember it happened, not the details)' : '') + (r.m.detail && r.score > 0.7 ? ' — ' + r.m.detail.slice(0, 160) : '') + this.feelTag(r.m) + (revealed && r.m.source === 'seed' ? ' (' + REVISIT[fr ? 'fr' : 'en'] + ')' : ''); }).join('\n'));
    const dom = brief ? null : competenceFor(T.text); if (dom) put(3, 'This touches ' + dom.label + ': ' + (dom.competence >= 0.7 ? 'you know this stuff (' + dom.how + ').' : dom.competence >= 0.45 ? 'you know some of it (' + dom.how + ').' : 'not your thing (' + dom.how + '): be honest about it, or look it up.'));
    if (fr) { const qc = understand(T.text, 5); if (qc.length) put(2, 'Expressions dans son message : ' + qc.map((e) => '« ' + e.w + ' » = ' + e.fr).join('; ') + '.'); }
    const corrections = this.pendingCorrections(T); if (corrections.length) put(1, 'CORRECT YOURSELF if it comes up: ' + corrections.join(' '));
    if (T.session && T.session.truths.length) put(1, authorityNote(T.session.truths, revealed, T.lang));
    // (Félix plan 2.4) what's going on in the exchange right now: essential, first
    put(1, ...conversationNotes(T.text, recent, T.lang, { tags, aboutThem }));
    // (Félix plan 2.3: the baseline showed his notes burying the conversation — references 83% without notes, 33% with.
    // Essential notes always go in; then relevant knowledge, then colour, within a budget; serious moments drop the colour.)
    const serious = tags.includes('crisis') || tags.includes('their-bad-news');
    const out: string[] = []; let used = 0; const BUDGET = 1100, MAX = 8;
    for (const [p, x] of [...n].sort((a, b) => a[0] - b[0])) {
      if (p === 1) { out.push(x); used += x.length; continue; }
      if (serious && p === 3) continue;
      if (out.length >= MAX || used + x.length > BUDGET) continue;
      out.push(x); used += x.length;
    }
    return out;
  }
  private feelTag(m: Memory): string {
    const top = Object.entries(m.feelings).sort((a, b) => (b[1] as number) - (a[1] as number))[0];
    return top && (top[1] as number) > 0.35 ? ' (it still makes you feel ' + top[0] + ')' : '';
  }
  private relNote(r: Relationship, now: Date): string {
    const first = !r.lastTalk; if (first) return 'It\'s the first time you talk with them: you don\'t know them yet (you know them only from texting); be yourself, curious.';
    const days = Math.round((now.getTime() - Date.parse(r.firstTalk)) / 864e5);
    const level = r.familiarity > 0.6 ? 'a close friend by now' : r.familiarity > 0.3 ? 'someone you know pretty well from texting' : 'someone you\'ve texted a few times';
    const mood = r.tension < -0.3 ? ' Things are tense between you right now.' : r.tension > 0.4 ? ' You\'re on great terms.' : '';
    const last = Math.round((now.getTime() - Date.parse(r.lastTalk)) / 60000);
    return 'They\'re ' + level + ' (you first talked ' + (days < 1 ? 'today' : days + ' days ago') + ', ' + r.conversations + ' conversations). Last message from them: ' + (last < 60 ? last + ' min ago' : last < 1440 ? Math.round(last / 60) + ' h ago' : Math.round(last / 1440) + ' days ago') + '.' + mood + (r.insideJokes.length ? ' Inside jokes: ' + r.insideJokes.slice(-3).join('; ') + '.' : '');
  }
  private pendingCorrections(T: Turn): string[] { const k = T.conversation || T.who || ''; const c = this.cstate.s.corrections[k] || []; if (c.length) { delete this.cstate.s.corrections[k]; this.cstate.save(); } return c; }

  /** Barça's and the Habs' real results move him (once per match), and become something he lived */
  private async feelWorld(st: EmotionalState, now: Date): Promise<EmotionalState> {
    let s = st;
    try {
      // (the results come from the last background check: a reply never waits for ESPN)
      if (Date.now() - this.worldAt > 10 * 60000) { this.worldAt = Date.now(); worldFeelings(now.getTime()).then((e) => { this.worldCache = e; }).catch(() => {}); }
      const evs = this.worldCache;
      for (const e of evs) {
        if (this.seenWorld[e.key]) continue; this.seenWorld[e.key] = now.toISOString();
        s = impulse(s, e.delta, { why: e.text, now });
        if (!/LIVE|RIGHT NOW/.test(e.text)) this.store.add({ id: newId('w'), kind: 'emotional', summary: (/barça/i.test(e.text) ? 'Watched the Barça match (on TV / my phone): ' : 'Watched the Habs game on TV with dad: ') + e.text, when: { start: new Date(e.at).toISOString(), precision: 'time' }, recordedAt: now.toISOString(), source: 'world', people: [], places: [], tags: [/barça/i.test(e.text) ? 'barça' : 'habs', 'match', 'result'], importance: 0.35, feelings: e.delta, valence: valenceOfFeelings(e.delta), vividness: 0.8, links: [], status: 'active', scope: 'self', confidence: 1, recalls: 0 });
      }
      const keys = Object.keys(this.seenWorld); if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete this.seenWorld[k];
      writeJson(this.worldFile, this.seenWorld);
      // the weather outside does a little too (once per change of weather)
      if (this.weatherNow) { const f = weatherFeel(this.weatherNow); const k = 'weather-' + this.weatherNow.date + '-' + this.weatherNow.code; if (f && !this.seenWorld[k]) { this.seenWorld[k] = now.toISOString(); s = impulse(s, f.delta, { why: f.why, now, weight: 0.7 }); } }
    } catch { /* no data: his teams don't move him today */ }
    return s;
  }

  /** (track G) his ego for this turn: a privileged conversation works on its own copy, thrown away with the conversation */
  private egoFor(T: Turn): Ego {
    if (!T.session) return this.life.ego;
    const sd = T.session as typeof T.session & { ego?: EgoState }; if (!sd.ego) sd.ego = JSON.parse(JSON.stringify(this.life.ego.s)) as EgoState;
    return new Ego(sd.ego);
  }
  private save(T: Turn, st: EmotionalState, rel: Relationship): void {
    if (T.session) { T.session.emotions = st; this.relationships.put(rel, T.session.relationships); this.store.saveSession(T.session); return; }
    this.feelings.save(st); this.relationships.put(rel);
  }

  /** after the reply: what became part of his life */
  /* the diary pass waits for a quiet moment (6 s without a new message), runs with the model held, and stops at once
     if a new message comes in (that message is answered first; its own reflection will cover what's new) */
  private later: Array<{ id?: string; run: (signal: AbortSignal) => Promise<void> }> = [];
  private dropPending(id: string): void { const n = this.cstate.s.reflections.length; this.cstate.s.reflections = this.cstate.s.reflections.filter((p) => p.at + ':' + p.conversation !== id); if (this.cstate.s.reflections.length !== n) this.cstate.save(); }
  /** a reflection that was waiting when the service last stopped (rebuilt from what was written down) */
  private reflectPending(p: PendingReflection, signal?: AbortSignal): Promise<void> {
    const T: Turn = { now: new Date(p.at), text: p.theirs, lang: p.lang, who: p.who, name: p.name, conversation: p.conversation, privileged: false, session: null };
    const related = p.related.map((id) => this.store.get(id)).filter((m): m is Memory => !!m);
    return this.reflect(T, p.theirs, p.mine, related, this.relationships.get(p.who || 'anon', p.name), this.feelings.state, p.final as ChatMsg[], signal);
  }
  private laterTimer: NodeJS.Timeout | null = null;
  private reflecting: AbortController | null = null;
  private interrupt(): void { if (this.laterTimer) clearTimeout(this.laterTimer); this.laterTimer = null; if (this.reflecting) this.reflecting.abort(); }
  private scheduleReflection(): void {
    if (this.laterTimer) clearTimeout(this.laterTimer);
    this.laterTimer = setTimeout(async () => {
      this.laterTimer = null; if (!this.later.length) return;
      const ac = new AbortController(); this.reflecting = ac; const chat = this.rt.chat; chat.hold();
      try { while (this.later.length && !ac.signal.aborted) { const job = this.later[0]; await job.run(ac.signal); if (!ac.signal.aborted) { this.later.shift(); if (job.id) this.dropPending(job.id); } } } catch (e) { if (!ac.signal.aborted) log('reflection failed:', (e as Error).message); } finally { chat.release(); if (this.reflecting === ac) this.reflecting = null; }
    }, 6000);
  }
  private async reflect(T: Turn, theirs: string, mine: string, related: Memory[], rel: Relationship, st: EmotionalState, conversation: ChatMsg[], signal?: AbortSignal): Promise<void> {
    if (!mine.trim()) return;
    const worth = worthReflecting(theirs, mine);
    const t0 = Date.now(); const existing = this.store.view(T.who, T.session);
    const todayLabel = T.now.toLocaleDateString('en-CA', { timeZone: 'America/Montreal', weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    const realDay = T.privileged ? [] : this.life.dayLog(T.now, 0);
    let x = worth ? await extract(this.rt.chat, conversation, mine, [...related, ...existing.filter((m) => m.source !== 'seed').slice(-8)], T.name, todayLabel, signal, realDay) : { self: [], them: [] };
    if (signal && signal.aborted) return; // (still first in line: it runs again at the next quiet moment)
    if (!x) x = { self: fallbackClaims(mine).map((s) => ({ summary: s })), them: [] };
    let added = 0;
    for (const d of decide(x, { now: T.now, lang: T.lang, who: T.who, conversation: T.conversation || undefined, existing, theirs })) {
      if (d.action === 'add' && d.memory && this.life.egoOn()) { const f = this.egoFor(T).encodingFactor(T.now); if (f < 1) { d.memory.importance = Math.round(d.memory.importance * f * 100) / 100; d.memory.tags = [...(d.memory.tags || []), 'self-protected']; } } // (track G: criticism he defended is encoded shallowly: kept, harder to recall)
      if (d.action === 'add' && d.memory) { this.store.add(d.memory, T.session); if (!T.session && d.memory.scope === 'self' && (d.memory.kind === 'plan' || d.memory.importance >= 0.35)) this.life.fromTalk(d.memory, T.now); for (const r of related.slice(0, 2)) if (r.people.some((p) => d.memory!.people.includes(p))) this.store.link(d.memory.id, r.id, T.session); added++; }
      else if (d.action === 'update' && d.memory && d.target) { this.store.supersede(d.target, d.memory, T.session); added++; }
      else if (d.action === 'same' && d.target) { const m = this.store.get(d.target, T.session); if (m) this.store.touch(d.target, { recalls: m.recalls + 1, vividness: Math.min(1, m.vividness + 0.05) }, T.session); }
      else if (d.action === 'conflict' && d.note) { const k = T.conversation || T.who || ''; if (!T.session) { this.cstate.s.corrections[k] = [...(this.cstate.s.corrections[k] || []), d.note].slice(-5); this.cstate.save(); } log('human persona: a claim contradicted his history (he\'ll correct himself)'); }
    }
    if (x.relationship) {
      const w = Number(x.relationship.warmth); if (Number.isFinite(w)) { rel.affection = Math.max(0, Math.min(1, rel.affection + w * 0.04)); rel.trust = Math.max(0, Math.min(1, rel.trust + Math.max(0, w) * 0.02)); }
      const j = String(x.relationship.inside_joke || '').trim(); if (j && j.length > 3 && !rel.insideJokes.includes(j)) rel.insideJokes = [...rel.insideJokes, j.slice(0, 120)].slice(-8);
      this.relationships.put(rel, T.session ? T.session.relationships : undefined); if (T.session) this.store.saveSession(T.session);
    }
    this.store.flush();
    if (this.rt.embed.loaded) { try { await this.vectors.fill(this.store.view(null), (t) => this.rt.embedText(t), 10); } catch { /* later */ } }
    log('human persona: reflected in ' + (Date.now() - t0) + ' ms (' + added + ' new in his memory)');
  }
}

const EMOJI = /\p{Extended_Pictographic}/gu;
/** the first sentences of a reply, up to about `max` words (a text, not an essay) */
function shorten(t: string, max: number): string { const parts = t.match(/[^.!?\n]+[.!?]*\s*/g) || [t]; let out = ''; for (const p of parts) { if (out && (out + p).split(/\s+/).length > max) break; out += p; } return out.trim() || t; }
function capEmoji(t: string, max: number): string { let n = 0; return t.replace(EMOJI, (m) => (++n > max ? '' : m)).replace(/\s{2,}/g, ' ').trim(); }

/** a bare greeting, answered from where he is (class, work, the metro, bed at 3 am) — varied, never the same twice in a row */
const BARE_HI = /^\s*(?:yo+|hey+|heyy+|hi+|hello+|sup|wsg|wassup|what'?s up|allo+|all[ôo]|salut|bonjour|bonsoir|coucou|yo yo)(?:\s+(?:f[ée]lix|bro|man|dude|mon\s+gars|toi|là))?\s*[!.?]*\s*$/i;
export function quickHi(text: string, lang: Lang, sit: { busy: string | null; travelling: string | null } | null, recent: string[], now = new Date()): string | null {
  if (!BARE_HI.test(text)) return null;
  const h = local(now).h; const fr = lang === 'fr'; const yo = /^\s*yo/i.test(text);
  let pool: string[];
  if (sit && sit.busy === 'asleep' || (h >= 1 && h < 6)) pool = fr ? ['mm?? il est quelle heure là 😭', 'allo… tu me réveilles', 'quoi? chu couché'] : ['mm?? what time is it 😭', 'bro it\'s the middle of the night', 'huh? i was sleeping'];
  else if (sit && sit.busy === 'class') pool = fr ? ['allo, chu en cours là', 'yo, en cours', 'salut, le prof parle mais vas-y', 'allo, cours plate là'] : ['yo, in class rn', 'hey, stuck in class lol', 'yo, class is dragging', 'hey, in class but go'];
  else if (sit && sit.busy === 'work') pool = fr ? ['allo, chu à la job', 'yo, à la shop là', 'salut, entre deux clients'] : ['yo, at work rn', 'hey, at the shop', 'yo, between customers'];
  else if (sit && sit.travelling) pool = fr ? ['allo, dans le métro', 'yo, en chemin là'] : ['yo, on the metro', 'hey, on my way somewhere'];
  else pool = fr ? ['allo', 'yo', 'salut', 'allo toi', 'yo quoi de neuf', 'allo, ça va?'] : yo ? ['yo', 'yo wsg', 'yo what\'s up', 'yooo', 'yo, wyd'] : ['hey', 'heyy', 'yo', 'hey what\'s up', 'hey, wyd'];
  const fresh = pool.filter((p) => !recent.some((r) => r.trim().toLowerCase() === p.toLowerCase()));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)];
}

/** does the message name someone from his own life (Noémie, Jay, Amira, his family…)? */
let lifeNames: RegExp | null = null;
function inHisLife(q: string): boolean {
  if (!lifeNames) { const ws = new Set<string>(); for (const p of PEOPLE) { for (const c of (p.calls || '').split(',')) { const w = c.replace(/\(.*?\)/g, '').replace(/["“”]/g, '').trim(); if (w.length > 2) ws.add(w); } const first = p.name.split(' ')[0]; if (first.length > 2 && first !== 'Madame') ws.add(first); } lifeNames = new RegExp('(?<!\\p{L})(?:' + [...ws].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[ée]/gi, '[ée]')).join('|') + ')(?!\\p{L})', 'iu'); }
  return lifeNames.test(q);
}

/** a question about HIM (his taste, his opinion, his life) that the web can't answer: "who's your favourite artist", "do you
 *  like sushi", "t'aimes-tu le hockey" — never a web search, unless it asks for something current (a price, news, a score) */
const ABOUT_HIM = /(?<!\p{L})(?:(?:your|ur|ta|ton|tes) (?:fav\w*|favou?rite|préféré\w*|go-to|top \d)|(?:do|did|have|would|are|were|can) (?:you|u) (?:like|love|hate|ever|prefer|think|play|watch|listen|know how|want|wanna)|what do (?:you|u) think|(?:t'aimes|tu aimes|t'as déjà|as-tu déjà|tu préfères|tu penses|t'en penses|tu joues|t'écoutes)|(?:you|u) into)(?!\p{L})/iu;
const CURRENT = /(?<!\p{L})(?:price|prix|cost|coûte|news|nouvelles|score|tonight|ce soir|today|aujourd'hui|weather|météo|released?|sorti)(?!\p{L})/iu;
function aboutHim(q: string): boolean { return ABOUT_HIM.test(q) && !CURRENT.test(q); }

/** Québec sacres (in an English message, they read as filler) */
const FR_SACRE = /(?<!\p{L})(tabarn\w*|tabar\w*|c[aâ]li(?:ss|c)\w*|criss?e?|ost(?:i|ie)|esti|ciboir\w*|calvaire|sacrament\w*)(?!\p{L})/iu;

/** (Félix plan 2.1–2.2) the language evaluation runs its own copy of the service with PAT_EVAL=1: each reply's stages are
 *  reported, and PAT_FELIX_VARIANT can remove his notes ('nonotes') or everything but the bare model ('base'). Never set on
 *  the real service. */
const EVAL = process.env.PAT_EVAL === '1'; const EVAL_VARIANT = process.env.PAT_FELIX_VARIANT || '';
