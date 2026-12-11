#!/usr/bin/env node
/* Pat Intelligence (PatOS 4.2, TypeScript since 4.5): the service that runs Pat's model on this Mac, for the PatOS website.
   - The model (pat-intelligence-v1, made from Ministral 3 8B; see model/) runs in llama.cpp's llama-server, on the Mac's GPU
     (inference/). It is NOT loaded until someone talks to Pat, and it is unloaded after 60 seconds without a message
     (idleSeconds; 0 or "keepLoaded" keeps it loaded). Loaded and answering, it takes about 6 GB in all, always under 8 GB.
   - Two personas share that one model (personas/): the original Pat, PatOS's AI assistant (personas/assistant), and the human
     persona (personas/human, 4.5), a person with his own identity, memories and emotions, kept on this Mac (<HOME>/persona).
   - Knowledge questions also load bge-m3 (0.6 GB) for a moment, to find the right facts; unloaded the same way.
   - Kind to the chip: one answer at a time, a length limit per kind of answer, 4 threads, at most 60 answers per 10 minutes.
   - The website reaches it without opening anything on this Mac: this service connects OUT to the PatOS server on Railway and
     waits for messages there (long polling), with a secret key (PAT_AGENT_KEY on Railway = "key" in config.json).
   - For testing, it also answers on http://127.0.0.1:11435 (this Mac only): POST /v1/pat, GET /status, GET /research (Félix's cognitive core, read-only), POST /v1/typing.
   No picture model, by design: Pat neither makes nor reads images.
   Settings: ~/Documents/Projects/PatIntelligence.nosync/config.json (see install.sh). Logs never contain what people wrote.
   Run with Node 22.18 or newer (it runs TypeScript directly): node pat-intelligence/server.ts */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { HOME, config, log, wait, type Config } from './config.ts';
import { rotateIfLarge } from './logrotate.ts';
import { createRuntime } from './inference/runtime.ts';
import { stopLinuxModel } from './inference/linux-models.ts';
import { startOllamaCompat } from './inference/ollama-compat.ts';
import { createPersonas, personaOf, PERSONAS } from './personas/index.ts';
import { gate as raceGate } from './personas/racer/index.ts';
import { HumanPersona } from './personas/human/index.ts';
import { createMacDb, type Caller } from './db.ts';
import type { Emit, Job } from './personas/types.ts';
import { execFile, spawn } from 'node:child_process';

export const VERSION = '1.1.0'; // (1.1: two personas, TypeScript)
let CFG: Config = config();
const rt = createRuntime(() => CFG);
const personas = createPersonas(rt);

/* ---------- one job at a time, never too many ---------- */
interface Queued { job: Job; emit: Emit; resolve: () => void }
const queue: Queued[] = []; let running = false; const recent: number[] = [];
export function enqueue(job: Job, emit: Emit): Promise<void> {
  return new Promise((resolve) => {
    const now = Date.now(); while (recent.length && now - recent[0] > 600000) recent.shift();
    if (job.race && !job.race.think) { void personas.answer(job, emit).catch((e) => { log('race view failed:', (e as Error).message); emit({ type: 'error', error: 'failed' }); }).finally(() => resolve()); return; } // (Circuit, beta 73: Léo's state and the PatOS account's controls only read or flip a switch: answered at once)
    if (job.life && !job.life.run) { void personas.answer(job, emit).catch((e) => { log('life view failed:', (e as Error).message); emit({ type: 'error', error: 'failed' }); }).finally(() => resolve()); return; } // (PatOS 4.6.0 beta 33: LIFE's views only read his state: answered at once, even while a scene with the model is running, so the app never shows "can't load" while he thinks or talks)
    if (job.forget || job.felix) { queue.unshift({ job, emit, resolve }); pump(); return; } // (forgetting is quick, never refused)
    // (5.0) no cap here: every message waits its turn (the PatOS server allows 12 a minute per account) and is told its place
    // (already there; the human persona still reads its own instructions, so its first answer starts as fast as Pat's)
    if (job.warm && (rt.chat.starting || (rt.chat.loaded && personaOf(job.ctx) !== 'human'))) { emit({ type: 'done', warm: true }); return resolve(); }
    // a fine-tuning run is using this Mac's memory (train/TRAINING exists): the model isn't loaded, PatOS answers the classic way
    if (!process.env.PAT_NO_RELAY && fs.existsSync(path.join(HOME, 'train', 'TRAINING'))) { /* (the benchmark's own copy is what's being tested) */ emit(job.warm ? { type: 'done', warm: true } : { type: 'error', error: 'busy' }); return resolve(); }
    // people first (4.5): a message to Félix or Pat goes ahead of any waiting life scene; a life scene waits its turn at the end
    // (Circuit, beta 73) Léo comes after everyone: his thinking waits at the very end, and gives way to people and to Félix's life
    const isLife = !!(job.life && job.life.run); const isRace = !!job.race; if (!job.life && !job.felix && !job.warm && !job.forget && !isRace && lifeYield) lifeYield.abort();
    if (!isRace && !job.warm && !job.forget && raceYield) raceYield.abort();
    const firstLife = queue.findIndex((q) => !!(q.job.life && q.job.life.run)); const firstRace = queue.findIndex((q) => !!q.job.race);
    if (isRace) queue.push({ job, emit, resolve });
    else if (!isLife && firstLife >= 0) queue.splice(firstLife, 0, { job, emit, resolve });
    else if (firstRace >= 0) queue.splice(firstRace, 0, { job, emit, resolve }); else queue.push({ job, emit, resolve });
    pump(); places();
  });
}
let current: Job | null = null; // (what the model is doing now: the race's gate looks at it)
/* (5.0) each message waiting in line hears how many are ahead of it (only when that changes) */
const told = new WeakMap<Job, number>();
function places(): void {
  let ahead = running ? 1 : 0;
  for (const q of queue) { const j = q.job; if (j.messages && !j.local) { if (told.get(j) !== ahead) { told.set(j, ahead); q.emit({ type: 'queue', ahead }); } } ahead++; }
}
async function pump(): Promise<void> {
  if (running) return; const it = queue.shift(); if (!it) return; running = true; if (told.has(it.job)) it.emit({ type: 'start' }); places(); current = it.job; if (!it.job.warm && !it.job.local && !it.job.forget) recent.push(Date.now());
  try { await personas.answer(it.job, it.emit); } catch (e) { log('answer failed:', (e as Error).message); it.emit({ type: 'error', error: 'failed' }); }
  finally { running = false; current = null; it.resolve(); void pump(); }
}

/* ---------- the website: waiting for messages on the PatOS server (no open port on this Mac) ---------- */
async function agent(): Promise<void> {
  let backoff = 2000;
  for (;;) {
    CFG = config();
    if (!CFG.relay || !CFG.key) { await wait(30000); continue; }
    try {
      const r = await fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/next', { headers: { Authorization: 'Bearer ' + CFG.key, 'X-Pat-Agent': VERSION }, signal: AbortSignal.timeout(40000) });
      if (r.status === 204) { backoff = 2000; continue; }
      if (r.status === 401 || r.status === 403) { log('the PatOS server refused the key (check PAT_AGENT_KEY on Railway and "key" in config.json)'); await wait(60000); continue; }
      if (r.status === 503) { await wait(30000); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const job = await r.json() as Job; backoff = 2000;
      handleRelayJob(job); // (the next message is waited for while this one is answered; answers still go one at a time)
    } catch (e) { if ((e as Error).name !== 'TimeoutError') log('PatOS server not reachable:', (e as Error).message); await wait(backoff); backoff = Math.min(backoff * 2, 60000); }
  }
}
function handleRelayJob(job: Job): void {
  if (job.race) delete job.race.think; // (Circuit: only this Mac decides when Léo thinks)
  const out: unknown[] = []; let sending: Promise<unknown> = Promise.resolve(), flushT: NodeJS.Timeout | null = null, ended = false;
  const post = (): Promise<unknown> => { const events = out.splice(0); if (!events.length) return sending; sending = sending.then(() => fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/events', { method: 'POST', headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ job: job.id, events }), signal: AbortSignal.timeout(15000) }).catch(() => {})); return sending; };
  const emit: Emit = (ev) => { if (ended) return; out.push(ev); if (ev.type === 'done' || ev.type === 'error') { ended = true; if (flushT) clearTimeout(flushT); void post(); } else if (!flushT) flushT = setTimeout(() => { flushT = null; void post(); }, 80); };
  void enqueue(job, emit).then(() => { if (!ended) emit({ type: 'error', error: 'failed' }); });
}

/* ---------- Mac iCloud database relay loop (runs in parallel with AI inference so DB ops are instant) ---------- */
const macDb = createMacDb();
async function dbAgent(): Promise<void> {
  let backoff = 2000;
  for (;;) {
    CFG = config();
    if (!CFG.relay || !CFG.key) { await wait(30000); continue; }
    try {
      const r = await fetch(CFG.relay.replace(/\/+$/, '') + '/api/db/agent/next', { headers: { Authorization: 'Bearer ' + CFG.key, 'X-Pat-Agent': VERSION }, signal: AbortSignal.timeout(40000) });
      if (r.status === 204) { backoff = 2000; continue; }
      if (r.status === 401 || r.status === 403) { await wait(60000); continue; }
      if (r.status === 503) { await wait(30000); continue; }
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const job = await r.json() as { id: string; op: string; me: Caller; args: Record<string, unknown> };
      backoff = 2000;
      void macDb.execute(job.op, job.me, job.args).then((res) =>
        fetch(CFG.relay.replace(/\/+$/, '') + '/api/db/agent/result', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: job.id, ...res }),
          signal: AbortSignal.timeout(15000)
        }).catch(() => {})
      );
    } catch { await wait(backoff); backoff = Math.min(backoff * 2, 60000); }
  }
}

/* ---------- (4.5) Project LIFE: Félix's life goes on between conversations ----------
   At each decision point (E2, personas/human/life/clock.ts: when an activity ends, a class or shift can start, a plan comes
   due, a need crosses a line, a message reaches him… or, with clock 'scenes', every 45 minutes) his life engine runs once,
   in the same queue as the answers (one thing at a time). A scene that already ended (the Mac was asleep or off) is lived by
   the rules alone, without loading the model. PAT_NO_LIFE=1 turns it off. */
let lifeBusy = false; let lifeYield: AbortController | null = null;
function lifeTick(): void {
  if (process.env.PAT_NO_LIFE || lifeBusy) return;
  const now = new Date(); const due = personas.human.life.due(now); // (E2: a decision point is due — the event clock, or the old scene clock)
  if (!due.due) { // (no scene due: a moment between scenes — he thinks only if something is unresolved, and only when nobody's waiting)
    if (!queue.length && !running && !personas.racer.racing()) { try { personas.human.life.idle(now); } catch (e) { log('idle: ' + (e as Error).message); } try { personas.human.maintenance(now); } catch (e) { log('maintenance: ' + (e as Error).message); } }
    return;
  }
  lifeBusy = true;
  lifeYield = new AbortController();
  void enqueue({ life: { run: true, rules: !due.live }, local: true, yield: lifeYield.signal }, () => {}).finally(() => { lifeBusy = false; lifeYield = null; void lifeLive(); });
}
/* (E2) LIFE live: after a decision point, what changed goes to the relay, for the LIFE windows listening (pat-relay.js) */
let lifeSent = '';
async function lifeLive(): Promise<void> {
  if (!CFG.relay || !CFG.key) return;
  try {
    const L = personas.human.life; const st = L.state; const sit = L.situation(new Date());
    const x = { at: st.lastSceneAt, activity: st.activity, doing: sit ? sit.doing : st.activity, place: st.place, until: st.until, next: st.next ? { at: st.next.at, cause: st.next.cause } : null };
    const k = JSON.stringify(x); if (k === lifeSent) return;
    const r = await fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/life', { method: 'POST', headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: k, signal: AbortSignal.timeout(10000) });
    if (r.ok) lifeSent = k;
  } catch { /* the relay is restarting, or offline: the next point sends it */ }
}

/* ---------- (Circuit, beta 73) Léo races when the model is free ----------
   About 20 times a second: the gate looks at what's waiting and running (a message to Pat or Félix, or a moment of Félix's
   life, pauses the race exactly where it is; LIFE's views never count), Léo's simulator moves on by the time that passed,
   and when the model is free and he has something to say, his thinking is queued (last in line, and aborted by anyone
   else). Twice a second, while someone watches in the Circuit app, the frames go to the relay; otherwise only his status,
   when it changes or every 5 s, which is also how this Mac learns whether anyone is watching. */
let raceYield: AbortController | null = null; let raceLast = 0; let raceSent = ''; let raceStatusAt = 0; let racePosting = false;
function raceTick(): void {
  const R = personas.racer; const t = Date.now(); const ms = raceLast ? t - raceLast : 50; raceLast = t;
  const g = raceGate([...queue.map((q) => q.job), ...(current ? [current] : [])], lifeBusy);
  try { R.tick(g, ms); } catch (e) { log('racer: ' + (e as Error).message); }
  if (!g.busy && !raceYield && R.wantsThink()) {
    raceYield = new AbortController();
    void enqueue({ race: { think: true }, local: true, yield: raceYield.signal }, () => {}).finally(() => { raceYield = null; });
  }
}
async function racePost(): Promise<void> {
  if (racePosting || !CFG.relay || !CFG.key) return; const R = personas.racer;
  const frames = R.watched() ? R.takeFrames() : null; const st = R.status(); const k = JSON.stringify(st);
  if (!frames && k === raceSent && Date.now() - raceStatusAt < 5000) return;
  racePosting = true;
  try {
    const r = await fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/race', { method: 'POST', headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: st, frames }), signal: AbortSignal.timeout(8000) });
    if (r.ok) { raceSent = k; raceStatusAt = Date.now(); const j = await r.json() as { listeners?: number }; R.setWatched(j.listeners || 0); }
  } catch { /* the relay is restarting, or offline: next time */ } finally { racePosting = false; }
}

/* ---------- (4.5) messages Félix sent first: handed to the PatOS server, which notifies the person ----------
   The outbox is on disk (personas/human/outreach.ts): an entry leaves it only when the server confirms it (by id; the server
   never pushes the same id twice), so a restart or a lost connection delays a notification but never duplicates one. */
let flushing = false;
async function flushOutbox(): Promise<void> {
  if (flushing || !CFG.relay || !CFG.key) return; const items = personas.human.outreach.outbox(); if (!items.length) return;
  flushing = true;
  try {
    const r = await fetch(CFG.relay.replace(/\/+$/, '') + '/api/pat/agent/notify', { method: 'POST', headers: { Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ items }), signal: AbortSignal.timeout(20000) });
    if (r.ok) { const j = await r.json() as { ok?: string[] }; if (j.ok && j.ok.length) personas.human.outreach.delivered(j.ok); }
  } catch { /* the PatOS server isn't reachable: next time */ } finally { flushing = false; }
}

/* ---------- on this Mac only: a test API ---------- */
const server = http.createServer(async (req, res) => {
  const ip = req.socket.remoteAddress || ''; if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ip)) { res.writeHead(403); return res.end(); }
  if (req.method === 'GET' && req.url === '/status') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ version: VERSION, model: rt.chat.name, personas: PERSONAS, human: personas.human.status(), felixHome: { dir: personas.human.dir, integrity: personas.human.integrity }, lora: CFG.lora ? path.basename(CFG.lora) : null, chat: rt.chat.loaded, embed: rt.embed.loaded, queue: queue.length, running, relay: !!(CFG.relay && CFG.key) })); }
  if (req.method === 'GET' && req.url && req.url.startsWith('/felix')) { // (the shared conversation, as Messages sees it; ?who=)
    const u = new URL(req.url, 'http://x'); let data: unknown = null;
    await enqueue({ felix: { view: true, read: u.searchParams.get('read') === '1' ? new Date().toISOString() : undefined }, ctx: { persona: 'human', who: u.searchParams.get('who') || 'local' }, local: true }, (ev) => { if (ev.type === 'felix') data = ev.data; });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(data));
  }
  if (req.method === 'GET' && req.url && req.url.startsWith('/research')) { // (research: Félix's cognitive core, read-only — reading it changes nothing in him)
    const u = new URL(req.url, 'http://x'); const life = personas.human.life; const n = Math.min(200, Number(u.searchParams.get('n')) || 20);
    const data = { mode: life.core.mode, core: life.core.s, mind: { control: life.mind.s.control, motivation: life.mind.s.motivation, wm: life.mind.s.wm }, self: life.self.s, calibration: life.self.calibration(), transitions: life.db.transitions(n), predict: { models: life.predictor.s.models, open: life.predictor.s.open, recent: life.predictor.s.log.slice(-30) }, npcs: life.npcs.s, cycles: life.db.cycles(n) };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(data));
  }
  if (req.url && req.url.startsWith('/race')) { // (Circuit: Léo's state, GET; the controls, POST { action, track, auto })
    let control: NonNullable<Job['race']>['control'] = {};
    if (req.method === 'POST') { let b = ''; for await (const ch of req) b += ch; try { control = JSON.parse(b || '{}'); } catch { res.writeHead(400); return res.end(); } }
    let data: unknown = null; const u = new URL(req.url, 'http://x');
    await enqueue({ race: req.method === 'POST' ? { control } : { view: true, geo: u.searchParams.get('geo') === '1' }, local: true }, (ev) => { if (ev.type === 'race') data = ev.data; });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(data));
  }
  if (req.method === 'GET' && req.url && req.url.startsWith('/life')) { // (Project LIFE's state, as the LIFE app sees it)
    const u = new URL(req.url, 'http://x'); let data: unknown = null;
    await enqueue({ life: { view: u.searchParams.get('view') || 'summary', day: u.searchParams.get('day') || undefined, lang: u.searchParams.get('lang') || undefined }, local: true }, (ev) => { if (ev.type === 'life') data = ev.data; });
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(data));
  }
  if (process.env.PAT_EVAL && req.method === 'POST' && req.url === '/v1/eval/reset') { // (the language evaluation's copy only: Félix back to the pristine copy before each case)
    const src = process.env.PAT_EVAL_PRISTINE || ''; const dst = rt.cfg().personaDir || '';
    if (!src || !dst || dst === src) { res.writeHead(400); return res.end(); }
    personas.human.flush(); fs.rmSync(dst, { recursive: true, force: true }); fs.cpSync(src, dst, { recursive: true });
    personas.human = new HumanPersona(rt);
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end('{"ok":true}');
  }
  if (req.method === 'POST' && req.url === '/v1/typing') { // (research: someone's typing to Félix — what Messages sends through the server; ?who in the body)
    let body = ''; for await (const ch of req) body += ch; let who = 'local', state: 'start' | 'stop' = 'start'; try { const j = JSON.parse(body || '{}'); who = String(j.who || 'local'); if (j.state === 'stop') state = 'stop'; } catch { /* default */ }
    await enqueue({ felix: { typing: true, state }, ctx: { persona: 'human', who }, local: true }, () => {});
    res.writeHead(202, { 'Content-Type': 'application/json' }); return res.end('{"ok":true}');
  }
  if (req.method === 'POST' && (req.url === '/v1/pat' || req.url === '/v1/forget')) {
    let s = ''; req.on('data', (d: Buffer) => { s += d; if (s.length > 200000) req.destroy(); });
    req.on('end', async () => {
      let job: Job; try { job = JSON.parse(s); job.local = true; } catch { res.writeHead(400); return res.end(); }
      if (req.url === '/v1/forget') job = { forget: { conversation: String((job.forget && job.forget.conversation) || (job.ctx && job.ctx.conversation) || '') }, ctx: job.ctx, local: true };
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
      await enqueue(job, (ev) => res.write('data: ' + JSON.stringify(ev) + '\n\n')); res.end();
    });
    return;
  }
  res.writeHead(404); res.end();
});

if (import.meta.main) {
  for (const f of [CFG.llama, CFG.model, CFG.embedModel]) if (!fs.existsSync(f)) { console.error('Missing: ' + f + '\nRun pat-intelligence/install.sh first.'); process.exit(1); }
  /* (roadmap §8) a verified copy of the PatOS server's data on this Mac, every day: so moving the server (a new Railway
     service, another host) loses nothing, and the data never lives only on Railway (scripts/railway-data.js pull) */
  if (CFG.relay && process.env.PAT_NO_BACKUP !== '1') { const pull = (): void => { execFile('/usr/bin/nice', ['-n', '19', process.execPath, path.join(import.meta.dirname, '..', 'scripts', 'railway-data.js'), 'pull', '--keep', '14'], { env: { ...process.env, PAT_AGENT_KEY: CFG.key, PAT_HOME: HOME }, timeout: 30 * 60000 }, (err, out, errOut) => log('server data backup: ' + (err ? 'failed: ' + String(errOut || err.message).trim().slice(0, 200) : String(out).trim().slice(0, 200)))); };
    setTimeout(pull, 10 * 60000).unref(); setInterval(pull, 24 * 3600e3).unref(); }
  server.listen(CFG.port, '127.0.0.1', () => log('Pat Intelligence ' + VERSION + ' · personas: ' + PERSONAS.join(', ') + ' · test API on http://127.0.0.1:' + CFG.port + ' · PatOS server: ' + (CFG.relay || '(not set)') + ' · ' + (CFG.keepLoaded || CFG.idleSeconds <= 0 ? 'kept loaded' : 'unloads after ' + CFG.idleSeconds + 's idle')));
  startOllamaCompat(rt, CFG.port + 5); // (the human persona's Nexus engine talks to the model through this: inference/ollama-compat.ts)
  if (!process.env.PAT_NO_RELAY) { void agent(); void dbAgent(); }
  /* (5.0) PatCode's nightly loop: once a night (3 a.m. by default, config.json "patcodeNightlyHour"), Pat works on PitCode
     requests and the results become training data (eval/patcode-nightly.ts; it never trains). config "patcodeNightly":
     false turns it off. One copy at a time (its own lock), at low priority, its output in logs/patcode-nightly.log */
  const nightly = (): void => {
    const c = CFG as Config & { patcodeNightly?: boolean; patcodeNightlyHour?: number }; if (c.patcodeNightly === false || process.env.PAT_NO_NIGHTLY === '1') return;
    const now = new Date(); if (now.getHours() !== (c.patcodeNightlyHour ?? 3)) return;
    const today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    const mark = path.join(HOME, 'train', 'patcode', 'last-start'); try { if (fs.readFileSync(mark, 'utf8').trim() === today) return; } catch { /* first night */ }
    try { fs.mkdirSync(path.dirname(mark), { recursive: true }); fs.writeFileSync(mark, today); } catch (e) { log('nightly: ' + (e as Error).message); return; }
    const out = fs.openSync(path.join(HOME, 'logs', 'patcode-nightly.log'), 'a');
    const child = spawn('/usr/bin/nice', ['-n', '10', process.execPath, path.join(import.meta.dirname, 'eval', 'patcode-nightly.ts'), '--port', String(CFG.port)], { env: { ...process.env, PAT_HOME: HOME }, stdio: ['ignore', out, out], detached: true });
    child.unref(); try { fs.closeSync(out); } catch { /* the child has its own copy */ } log('PatCode nightly loop started (pid ' + child.pid + ')');
  };
  setInterval(nightly, 10 * 60000).unref();
  setTimeout(lifeTick, 15000); setInterval(lifeTick, 20000); // (Project LIFE)
  setInterval(() => { void flushOutbox(); }, 30000); // (messages he sent first)
  if (!process.env.PAT_NO_RACE) { setInterval(raceTick, 50); setInterval(() => { void racePost(); }, 500); } // (Circuit: Léo)
  const rotate = (): void => { try { if (rotateIfLarge(path.join(HOME, 'logs', 'pat-intelligence.log'))) log('log rotated (over 5 MB)'); } catch (e) { log('log rotation: ' + (e as Error).message); } };
  rotate(); setInterval(rotate, 3600e3); // (Phase 0: the log never grows past ~5 MB + 3 old copies)
  if (CFG.keepLoaded || CFG.idleSeconds <= 0) rt.chat.ensure().catch((e: Error) => log('could not preload the model:', e.message)); // (kept loaded: ready before the first message)
  const bye = (): void => { personas.human.flush(); personas.racer.flush(); rt.stop(); stopLinuxModel(); process.exit(0); }; process.on('SIGINT', bye); process.on('SIGTERM', bye);
}
