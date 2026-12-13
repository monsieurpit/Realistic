/* Pat Intelligence's relay on the PatOS server (PatOS 4.2). Pat's model runs on the owner's Mac (pat-intelligence/server.ts),
   which has no open port: it connects OUT to here and waits for messages (long polling). This file passes each message
   from a PatOS user to that Mac, and streams the answer back.

   Who may ask Pat: anyone signed in to a PatOS account (the Firebase sign-in is checked here, against Google's keys, never
   trusted from the page). The only limit (5.0): 12 messages a minute per account; a message over it gets { error: 'rate', retry }
   and PatOS sends it again by itself when a slot frees (a tool round or a PatCode step carries the one-time "cont" token of the
   answer before it, so it isn't counted again). Every message waits in line, however many there are. A message is at
   most 24 KB with its recent history. Nothing is stored or logged: a message lives in memory until the Mac has answered it, and its answer at most 10 minutes more (4.4: so it still reaches a page that went offline meanwhile).
   The Mac proves itself with PAT_AGENT_KEY (a secret of 24 characters or more, the same as "key" in its config.json).
   Without PAT_AGENT_KEY, or when the Mac hasn't checked in for 45 seconds, Pat Intelligence is "offline" and PatOS uses
   the classic Pat (its written commands) instead.

   Routes:
     GET  /api/pat/status            { online }                                   (anyone)
     POST /api/pat/chat              Authorization: Bearer <Firebase ID token>     body { messages, ctx } -> text/event-stream
     POST /api/pat/warm              Authorization: Bearer <Firebase ID token>     body { lang } -> 202 (Pat was opened: the Mac loads the model now)
     GET  /api/pat/agent/next        Authorization: Bearer <PAT_AGENT_KEY>         -> a job, or 204 after ~25 s
     POST /api/pat/agent/events      Authorization: Bearer <PAT_AGENT_KEY>         body { job, events }
     GET  /api/pat/resume?job=&from= Authorization: Bearer <Firebase ID token>     -> text/event-stream (4.4, below)
     POST /api/pat/forget            Authorization: Bearer <Firebase ID token>     body { conversation } -> 202 (4.5, below)
     GET  /api/pat/life?view=&day=   Authorization: Bearer <Firebase ID token>     -> JSON (4.5: the LIFE app; the PatOS system account only)
     GET  /api/pat/felix[?read=1]     Authorization: Bearer <Firebase ID token>     -> JSON: your conversation with Félix (4.5, below)
     GET  /api/pat/felix/status       Authorization: Bearer <Firebase ID token>     -> { unread, last, at } (no Mac needed)
     POST /api/pat/felix/typing       Authorization: Bearer <Firebase ID token>     -> 202 (research: someone's typing to Félix; the event only)
     POST /api/pat/agent/notify       Authorization: Bearer <PAT_AGENT_KEY>         body { items: [{ id, who, name, text, at }] }
     POST /api/pat/agent/life         Authorization: Bearer <PAT_AGENT_KEY>         body { at, activity, doing, place, until, next } (E2)
     GET  /api/pat/life/stream        Authorization: Bearer <Firebase ID token>     -> text/event-stream (E2: the PatOS system account only)
     POST /api/pat/life/intend        Authorization: Bearer <Firebase ID token>     body { text, id } -> { intention } (the PatOS system account only:
                                      an intention for Félix; recorded privately on the Mac, never shown to his model as coming from anyone)
     GET  /api/pat/race?lang=&geo=1   Authorization: Bearer <Firebase ID token>     -> JSON: Léo's state, for the Circuit app (any signed-in account)
     POST /api/pat/race/control       Authorization: Bearer <Firebase ID token>     body { action: start|stop|track|auto|weekend, track, auto, lang } (the PatOS system account only)
     GET  /api/pat/race/stream        Authorization: Bearer <Firebase ID token>     -> text/event-stream of { status, frames } (any signed-in account; 8 at most)
     POST /api/pat/agent/race         Authorization: Bearer <PAT_AGENT_KEY>         body { status, frames } -> { listeners }

   (Circuit, beta 73) Léo, the racer persona, races on the Mac when Pat Intelligence has nothing else to do. Anyone signed in
   may watch; only the PatOS system account (checked here, like LIFE) may start or stop him or pick a circuit. While a
   Circuit window is open it listens on /api/pat/race/stream; the Mac sends what changed (his status) and, only while someone
   listens, the cars' positions every 0.1 s of race time, twice a second. The relay keeps only the latest status, in memory,
   and tells the Mac how many are listening (so the race runs in real time while watched, and fast-forwards otherwise).

   (E2) LIFE live: at each decision point of his life, the Mac sends what changed (what he's doing, where, until when,
   and the next moment he'll decide, with why). Only the latest is kept, in memory. The LIFE app, while its window is
   open, listens on /api/pat/life/stream (at most 4 listeners, each closed after 10 minutes; the app reconnects) and
   reloads its view when something changes; if the stream can't be opened, it keeps asking every minute.

   (4.5) Félix as a contact. Each account has ONE conversation with Félix, kept on the Mac and shared by Pat (Félix Talk) and the
   Messages app: a chat message with ctx.thread = true is added to it, and GET /api/pat/felix reads it (the account's own
   only: the Mac knows the account by ctx.who, made here from the sign-in). When Félix texts someone first, the Mac sends it
   to /api/pat/agent/notify with an id decided before the message was written: the relay keeps which ids it already pushed
   (so a retry never notifies twice), counts it as unread for that account, and pushes it through push-server.js (the
   notification opens Messages › Félix). To know which account a "who" is, the relay remembers it whenever that account uses
   Pat Intelligence (PATOS_DATA/pat/felix.json, with the unread counts).

   (4.5) Two personas: ctx.persona 'human' asks for the human persona (Settings › Pat Intelligence › Persona); anything else
   is the original Pat. For the human persona the page also sends a conversation id (random, made by the page; a new one
   when the chat is cleared). Here, the Mac is given instead of the account's uid an id of its own (ctx.who, an HMAC of the
   uid with PAT_AGENT_KEY: the same person always, never the uid), and the conversation id is prefixed with it, so nobody
   can reach another account's conversation. "Speak as PatOS" (ctx.privileged, the system account's switch in Settings) is
   checked HERE: only when the signed-in account IS the PatOS system account (admin-server.js systemUid) does the Mac get
   ctx.authority = 'system'; the page can never set it. When the chat is cleared, the page asks /api/pat/forget, and the
   Mac forgets what was scoped to that conversation (its privileged sandbox).

   (4.4) An answer survives the asker going offline: the stream starts with { type: 'job', id }, and every event of the answer
   is also kept with the job. If the page's connection drops, the job is NOT cancelled: the Mac finishes it, and the answer
   waits in memory (10 minutes after it's done, only for the account that asked). When the page is back online it asks
   /api/pat/resume with the job and how many events it already has, and gets the rest (then the live stream, if still going).
   Nothing is written to disk; at most 300 KB per answer and 300 answers are kept. */
'use strict';
const crypto = require('crypto');
const admin = require('./admin-server.js');

const AGENT_KEY = () => (process.env.PAT_AGENT_KEY || '').trim();
const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const sameKey = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const bearer = (req) => (/^Bearer\s+(.+)$/i.exec(req.headers.authorization || '') || [])[1] || '';
const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
// (too big: the rest is read and dropped, then 413 is answered; cutting the connection would leave the page with no answer)
const body = (req, max) => new Promise((ok, bad) => { let s = '', over = false; req.on('data', (d) => { if (over) return; s += d; if (s.length > max) { over = true; s = ''; } }); req.on('end', () => (over ? bad(Object.assign(new Error('Too big'), { status: 413 })) : ok(s))); req.on('error', bad); });

/* ---------- state (memory only) ---------- */
let lifeLast = null; let lifeSeq = 0; const lifeListeners = new Set(); // (E2: the latest change of his life, and the LIFE windows listening)
function lifeSend(res, x) { try { res.write('data: ' + JSON.stringify(x) + '\n\n'); } catch (e) {} }
let raceLast = null; const raceListeners = new Set(); // (Circuit: Léo's latest status, and the Circuit windows listening)
let agentSeen = 0;                 // when the Mac last asked for work
const waiting = [];                // the Mac's open "next" requests: [{ res, timer }]
const queue = [];                  // jobs no Mac has taken yet
const jobs = new Map();            // id -> { id, res, done, timer, taken, uid, log }
const kept = new Map();            // (4.4) finished answers, kept 10 minutes so a page that went offline can still get them
const KEEP_MS = 10 * 60000, LOG_MAX = 300000, KEPT_MAX = 300;
// an event of an answer: kept with the job (for a page that comes back), and sent now if the page is still connected
function emit(job, ev) {
  const line = JSON.stringify(ev);
  if (job.logBytes + line.length <= LOG_MAX) { job.log.push(line); job.logBytes += line.length; } else job.cut = true;
  if (job.res) { try { job.res.write('data: ' + line + '\n\n'); } catch (e) { job.res = null; } }
}
const online = () => !!AGENT_KEY() && Date.now() - agentSeen < 45000;

/* ---------- (4.5) Félix as a contact: which account a "who" is, unread counts, what was already pushed ---------- */
const fs = require('fs'); const path = require('path');
const felixFile = () => path.resolve(process.env.PATOS_DATA || path.join(__dirname, 'data'), 'pat', 'felix.json');
let felix = null; let felixT = null;
function fx() { if (!felix) { try { felix = JSON.parse(fs.readFileSync(felixFile(), 'utf8')); } catch (e) { felix = null; } felix = Object.assign({ who: {}, unread: {}, pushed: [] }, felix || {}); } return felix; }
function fxSave() { clearTimeout(felixT); felixT = setTimeout(() => { try { fs.mkdirSync(path.dirname(felixFile()), { recursive: true }); fs.writeFileSync(felixFile(), JSON.stringify(fx())); } catch (e) {} }, 200); felixT.unref?.(); }
function remember(uid) { const w = whoOf(uid); if (fx().who[w] !== uid) { fx().who[w] = uid; fxSave(); } return w; }

/* ---------- (4.5) the human persona: who is asking, without the uid; conversations per account ---------- */
const convId = (v) => (/^[A-Za-z0-9_-]{8,64}$/.test(String(v || '')) ? String(v) : '');
const whoOf = (uid) => crypto.createHmac('sha256', AGENT_KEY() || 'pat').update('pat-who:' + uid).digest('hex').slice(0, 24);
// the human persona's ctx, after the sign-in check: ctx.who, the conversation scoped to the account, and the system authority
// only for the PatOS system account (checked with its own token, like the release)
async function vouch(ctx, uid, token, sysUid) {
  if (ctx.persona !== 'human') return ctx;
  const who = remember(uid); ctx.who = who; ctx.conversation = ctx.conversation ? who.slice(0, 12) + '-' + ctx.conversation : '';
  const wants = ctx.wantsSystem; delete ctx.wantsSystem;
  if (wants && ctx.conversation) { let sys = ''; try { sys = await (sysUid || admin.systemUid)(token); } catch (e) {} if (sys && sys === uid) ctx.authority = 'system'; }
  return ctx;
}

/* ---------- limits ---------- */
const hits = new Map(); // key -> [times]
function over(key, n, ms) { const now = Date.now(); const l = (hits.get(key) || []).filter((t) => now - t < ms); l.push(now); hits.set(key, l); if (hits.size > 20000) hits.clear(); return l.length > n; }
/* (5.0) a message to Pat: n a window, counted only when it goes through. Returns 0, or the ms until a slot frees. */
function slot(key, n, ms) { const now = Date.now(); const l = (hits.get(key) || []).filter((t) => now - t < ms); if (l.length >= n) { hits.set(key, l); return Math.max(250, ms - (now - l[0])); } l.push(now); hits.set(key, l); if (hits.size > 20000) hits.clear(); return 0; }
/* (5.0) the next round of an answer (after its tools ran) isn't a new message: the "tools" event carries a one-time token */
const conts = new Map(); // token -> { uid, exp }
function contFor(uid) { const t = crypto.randomBytes(12).toString('hex'); if (conts.size > 5000) { const now = Date.now(); for (const [k, v] of conts) if (v.exp < now) conts.delete(k); if (conts.size > 5000) conts.clear(); } conts.set(t, { uid, exp: Date.now() + 10 * 60000 }); return t; }
function useCont(t, uid) { const c = typeof t === 'string' && conts.get(t); if (!c) return false; conts.delete(t); return c.uid === uid && c.exp > Date.now(); }
const PER_MINUTE = 12;

/* ---------- what a message may contain ---------- */
function clean(j) {
  if (!j || !Array.isArray(j.messages) || !j.messages.length || j.messages.length > 40) return null;
  const studio = !!(j.ctx && j.ctx.mode === 'studio'); const MAX = studio ? 12000 : 6000; // (PatCode sends whole files)
  const messages = [];
  for (const m of j.messages) {
    if (!m || !['user', 'assistant', 'tool'].includes(m.role)) return null;
    const o = { role: m.role, content: String(m.content == null ? '' : m.content).slice(0, MAX) };
    if (m.role === 'tool') o.tool_call_id = String(m.tool_call_id || '').slice(0, 80);
    if (m.role === 'assistant' && Array.isArray(m.tool_calls)) o.tool_calls = m.tool_calls.slice(0, 4).map((c) => ({ id: String(c.id || '').slice(0, 80), type: 'function', function: { name: String(c.function && c.function.name || '').slice(0, 40), arguments: String(c.function && c.function.arguments || '{}').slice(0, studio ? 13000 : 2000) } }));
    messages.push(o);
  }
  const c = j.ctx || {};
  const ctx = { lang: c.lang === 'fr' ? 'fr' : 'en', user: String(c.user || '').slice(0, 40), now: String(c.now || '').slice(0, 40), tz: String(c.tz || '').slice(0, 60), device: String(c.device || '').slice(0, 40), length: c.length === 'detailed' ? 'detailed' : 'short' };
  // (4.5) the human persona: a conversation id from the page; who is asking and with what authority are added after the sign-in check
  if (c.persona === 'human' && c.mode !== 'studio' && c.mode !== 'llm') {
    if (messages.some((m) => m.role === 'tool' || m.tool_calls)) return null; // (he has no PatOS tools)
    ctx.persona = 'human'; ctx.conversation = convId(c.conversation); if (c.privileged === true) ctx.wantsSystem = true;
    if (c.thread === true) { ctx.thread = true; ctx.via = c.via === 'messages' ? 'messages' : 'talk'; } // (4.5: the conversation shared by Talk and Messages)
  }
  if (studio) {
    // PatCode: the project's outline only (names, sizes, permissions); files themselves come through its tools
    const p = c.project || {};
    ctx.mode = 'studio';
    ctx.project = { name: String(p.name || '').slice(0, 40), language: p.language === 'web' ? 'web' : 'pitcode', entry: String(p.entry || '').slice(0, 60),
      files: (Array.isArray(p.files) ? p.files : []).slice(0, 40).map((f) => ({ name: String(f && f.name || '').slice(0, 60), size: Math.max(0, Math.min(1e7, +(f && f.size) || 0)) })),
      permissions: (Array.isArray(p.permissions) ? p.permissions : []).slice(0, 12).map((x) => String(x).slice(0, 20)) };
  }
  // (4.4) the Linux in Terminal's AI (ollama, llama-cli) running on the owner's Mac: a model from its catalog, by name only
  // (the Mac maps names to files it downloads itself), an optional system prompt, and two options. No tools.
  if (c.mode === 'llm') {
    if (messages.some((m) => m.role === 'tool' || m.tool_calls)) return null;
    const model = String(c.model || ''); if (!/^[a-z0-9.-]{1,24}:[a-z0-9.]{1,12}$/.test(model)) return null;
    const o = c.options || {};
    ctx.mode = 'llm'; ctx.model = model; ctx.system = String(c.system || '').slice(0, 4000);
    ctx.options = { temperature: Math.max(0, Math.min(2, +o.temperature >= 0 ? +o.temperature : 0.7)), max_tokens: Math.max(1, Math.min(2048, Math.round(+o.max_tokens) || 1024)) };
  }
  return { messages, ctx };
}

/* ---------- handing jobs to the Mac ---------- */
function give() {
  while (waiting.length && queue.length) {
    const w = waiting.shift(); clearTimeout(w.timer); if (w.res.writableEnded) continue;
    const job = queue.shift(); if (!jobs.has(job.id)) continue; jobs.get(job.id).taken = true;
    if (job.uid) { clearTimeout(job.timer); job.timer = setTimeout(() => end(job, { type: 'error', error: 'timeout' }), 120000); job.timer.unref?.(); } // (5.0: the Mac says soon where it is in line)
    if (job.warm) { jobs.delete(job.id); clearTimeout(job.timer); send(w.res, 200, { id: job.id, warm: true, ctx: job.ctx }); continue; }
    if (job.forget) { jobs.delete(job.id); clearTimeout(job.timer); send(w.res, 200, { id: job.id, forget: job.forget, ctx: job.ctx }); continue; } // (4.5)
    if (job.life) { send(w.res, 200, { id: job.id, life: job.life, ctx: job.ctx }); continue; } // (4.5: Project LIFE: the answer comes back as events)
    if (job.felix) { send(w.res, 200, { id: job.id, felix: job.felix, ctx: job.ctx }); continue; } // (4.5: the shared conversation)
    if (job.race) { send(w.res, 200, { id: job.id, race: job.race, ctx: job.ctx }); continue; } // (Circuit: Léo)
    send(w.res, 200, { id: job.id, messages: job.messages, ctx: job.ctx });
  }
}
function end(job, ev) {
  if (!job || job.done) return; job.done = true; clearTimeout(job.timer); jobs.delete(job.id);
  if (job.finish) { const i = queue.findIndex((q) => q.id === job.id); if (i >= 0) queue.splice(i, 1); return job.finish(ev); } // (4.5: a LIFE request)
  const i = queue.findIndex((q) => q.id === job.id); if (i >= 0) queue.splice(i, 1);
  if (job.log) { // (an answer someone asked for: kept a while, in case their page is offline right now)
    if (ev) emit(job, ev);
    if (kept.size >= KEPT_MAX) kept.delete(kept.keys().next().value);
    kept.set(job.id, job); setTimeout(() => { if (kept.get(job.id) === job) kept.delete(job.id); }, KEEP_MS).unref?.();
  } else if (job.res && ev) { try { job.res.write('data: ' + JSON.stringify(ev) + '\n\n'); } catch (e) {} }
  if (job.res) { try { job.res.end(); } catch (e) {} job.res = null; }
}

/* ---------- (Circuit) what the Mac may send about Léo: checked and cut to size, never passed on as it came ---------- */
const num = (v, a, b) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : null);
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
function raceStatusOf(s) {
  const r = s.radio && typeof s.radio === 'object' ? { at: str(s.radio.at, 40), text: str(s.radio.text, 300), track: str(s.radio.track, 20), gen: num(s.radio.gen, 0, 1e7), kind: s.radio.kind === 'radio' ? 'radio' : 'event' } : null;
  return { phase: ['stopped', 'racing', 'paused'].includes(s.phase) ? s.phase : 'stopped', pausedFor: ['pat', 'felix', 'life', 'busy'].includes(s.pausedFor) ? s.pausedFor : null, mode: s.mode === 'race' ? 'race' : 'practice', track: str(s.track, 20), gen: num(s.gen, 0, 1e7), bestLap: num(s.bestLap, 0, 1e8), radio: r };
}
function raceFramesOf(f) {
  const cars = num(f.cars, 1, 64); if (!cars || !Array.isArray(f.frames)) return null;
  // per car: x, y, heading, state, flags (PER_CAR in pat-intelligence/personas/racer/sim.ts)
  const frames = f.frames.slice(0, 60).filter((x) => Array.isArray(x) && x.length === cars * 5 && x.every((v) => typeof v === 'number' && Number.isFinite(v))).map((x) => x.map((v) => Math.round(v)));
  if (!frames.length) return null;
  const l = f.leo && typeof f.leo === 'object' ? f.leo : {}; const nums = (a, n, hi) => (Array.isArray(a) ? a.slice(0, n).map((v) => num(v, 0, hi)) : []);
  const leo = { v: num(l.v, 0, 500), lap: num(l.lap, 0, 99), laps: num(l.laps, 0, 99), lapT: num(l.lapT, 0, 1e7), lapsDone: nums(l.lapsDone, 30, 1e7), valid: Array.isArray(l.valid) ? l.valid.slice(0, 30).map((v) => v === true) : [],
    sectors: nums(l.sectors, 3, 1e7), lastSectors: nums(l.lastSectors, 3, 1e7), alive: l.alive === true, end: str(l.end, 10), tyre: ['soft', 'medium', 'hard', 'inter', 'wet'].includes(l.tyre) ? l.tyre : null,
    wear: num(l.wear, 0, 100), temp: num(l.temp, 0, 200), fuel: num(l.fuel, 0, 200), damage: num(l.damage, 0, 100), drs: l.drs === true, off: l.off === true, offs: num(l.offs, 0, 1e4), pit: l.pit === true, stops: num(l.stops, 0, 20), corner: num(l.corner, 0, 99) };
  let race = null; const R = f.race && typeof f.race === 'object' ? f.race : null;
  if (R) race = { lap: num(R.lap, 0, 99), laps: num(R.laps, 0, 99), lights: num(R.lights, 0, 9), order: nums(R.order, cars, 63), gaps: Array.isArray(R.gaps) ? R.gaps.slice(0, cars).map((v) => num(v, -1, 1e5)) : [],
    fastest: R.fastest && typeof R.fastest === 'object' ? { i: num(R.fastest.i, 0, 63), ms: num(R.fastest.ms, 0, 1e7) } : null };
  const E = f.env && typeof f.env === 'object' ? f.env : {};
  return { mode: f.mode === 'race' ? 'race' : 'practice', track: str(f.track, 20), gen: num(f.gen, 0, 1e7), t0: num(f.t0, 0, 1e6), dt: num(f.dt, 0.01, 1), cars, traffic: num(f.traffic, 0, 16) || 0, frames, alive: num(f.alive, 0, 64), leo, race,
    env: { rain: num(E.rain, 0, 100), wet: num(E.wet, 0, 100), track: num(E.track, -30, 80), air: num(E.air, -30, 60) } };
}
/* a question for the Mac about Léo (his state, or a control): answered at once there, the answer passed back as JSON */
function askRace(res, race) {
  let data = null;
  const job = { id: crypto.randomBytes(12).toString('hex'), res: null, race, ctx: {}, done: false, taken: false,
    collect: (ev) => { if (ev.type === 'race') data = ev.data; },
    finish: (ev) => { if (res.writableEnded) return; if (data) send(res, 200, data); else send(res, 502, { error: (ev && ev.error) || (job.taken ? 'failed' : 'offline') }); } };
  job.timer = setTimeout(() => end(job, { type: 'error', error: job.taken ? 'timeout' : 'offline' }), 20000); job.timer.unref?.();
  jobs.set(job.id, job); queue.push(job); give();
}

/* (5.0.3) LIFE for everyone but the PatOS account: what came from real people's chats with Félix (on the Mac, the
   conversations of PatOS accounts) is left out, and so is the intentions record and the creator's notes. Whatever can't
   be told apart stays out (memories the Mac didn't mark). */
const CHAT_LINE = /^(From a conversation: |Texted .{1,80} first: ")/;
function forGuests(d) {
  const out = JSON.parse(JSON.stringify(d || {}));
  const hidden = new Set();
  const scrub = (x) => (typeof x === 'string' && CHAT_LINE.test(x) ? (hidden.add(x), null) : x);
  for (const k of ['events', 'recent']) if (Array.isArray(out[k])) out[k] = out[k].filter((e) => !(e && (scrub(e.text) === null || (e.kind === 'talk' && /^Texted /.test(String(e.text || '')) && /"/.test(String(e.text || ''))))));
  if (Array.isArray(out.memories)) out.memories = out.memories.filter((m) => m && m.chat === false).map((m) => { const o = Object.assign({}, m); delete o.chat; return o; });
  if (out.mindView && Array.isArray(out.mindView.intends)) out.mindView.intends = [];
  if (out.creator) { delete out.creator.intentions; delete out.creator.nudges; delete out.creator.tips; delete out.creator.persona; delete out.creator.rejections; }
  if (out.fr && typeof out.fr === 'object') for (const k of Object.keys(out.fr)) if (CHAT_LINE.test(k) || hidden.has(k)) delete out.fr[k];
  return out;
}

async function handle(req, res, url) {
  const p = url.pathname;
  try {
    if (p === '/api/pat/status' && req.method === 'GET') return send(res, 200, { online: online() });

    /* ---------- the Mac ---------- */
    if (p === '/api/pat/agent/next' || p === '/api/pat/agent/events' || p === '/api/pat/agent/notify' || p === '/api/pat/agent/life' || p === '/api/pat/agent/race') {
      if (!AGENT_KEY() || AGENT_KEY().length < 24) return send(res, 503, { error: 'PAT_AGENT_KEY is not set on this server (24 characters or more).' });
      if (!sameKey(bearer(req), AGENT_KEY())) return send(res, 401, { error: 'Wrong key' });
      agentSeen = Date.now();
      if (p === '/api/pat/agent/next' && req.method === 'GET') {
        if (queue.length) { const w = { res, timer: null }; waiting.unshift(w); return give(); }
        const w = { res, timer: setTimeout(() => { const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); if (!res.writableEnded) { res.writeHead(204); res.end(); } }, 25000) };
        waiting.push(w); req.on('close', () => { const i = waiting.indexOf(w); if (i >= 0) { waiting.splice(i, 1); clearTimeout(w.timer); } });
        return;
      }
      if (p === '/api/pat/agent/life' && req.method === 'POST') { // (E2) a decision point of his life: what changed
        let j; try { j = JSON.parse(await body(req, 4000)); } catch (e) { return send(res, 400, { error: 'Bad request' }); }
        const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
        lifeLast = { seq: ++lifeSeq, at: str(j.at, 40), activity: str(j.activity, 40), doing: str(j.doing, 200), place: str(j.place, 80), until: str(j.until, 40), next: j.next && typeof j.next === 'object' ? { at: str(j.next.at, 40), cause: str(j.next.cause, 20) } : null };
        for (const l of lifeListeners) lifeSend(l, lifeLast);
        return send(res, 200, { ok: true, listeners: lifeListeners.size });
      }
      if (p === '/api/pat/agent/race' && req.method === 'POST') { // (Circuit) Léo's status, and the cars while someone watches
        let j; try { j = JSON.parse(await body(req, 120000)); } catch (e) { return send(res, 400, { error: 'Bad request' }); }
        const st = j && j.status && typeof j.status === 'object' ? raceStatusOf(j.status) : null;
        if (st && JSON.stringify(st) !== JSON.stringify(raceLast)) { raceLast = st; for (const l of raceListeners) lifeSend(l, { status: st }); }
        const fr = j && j.frames && typeof j.frames === 'object' ? raceFramesOf(j.frames) : null;
        if (fr) for (const l of raceListeners) lifeSend(l, { frames: fr });
        return send(res, 200, { ok: true, listeners: raceListeners.size });
      }
      if (p === '/api/pat/agent/notify' && req.method === 'POST') { // (4.5) Félix texted someone first
        let j; try { j = JSON.parse(await body(req, 60000)); } catch (e) { return send(res, 400, { error: 'Bad request' }); }
        const ok = [];
        for (const it of (Array.isArray(j.items) ? j.items : []).slice(0, 50)) {
          const id = String(it && it.id || ''); const who = String(it && it.who || ''); const text = String(it && it.text || '').slice(0, 400);
          if (!/^[\w-]{4,80}$/.test(id) || !text) { ok.push(id); continue; }
          if (fx().pushed.includes(id)) { ok.push(id); continue; } // (already pushed: a retry)
          const uid = fx().who[who]; if (!uid) continue; // (not known yet: the Mac asks again later)
          fx().pushed.push(id); fx().pushed = fx().pushed.slice(-2000);
          const u = fx().unread[uid] || { n: 0 }; fx().unread[uid] = { n: (u.n || 0) + 1, last: text.slice(0, 200), at: String(it.at || new Date().toISOString()) }; fxSave();
          ok.push(id);
          try { await require('./push-server.js').pushUser(uid, { title: 'Félix', body: text.slice(0, 140), tag: 'msg-felix', cid: 'felix', at: Date.parse(it.at) || Date.now() }, require('./push-server.js').subjectOf(req)); } catch (e) {}
        }
        return send(res, 200, { ok });
      }
      if (p === '/api/pat/agent/events' && req.method === 'POST') {
        let j; try { j = JSON.parse(await body(req, 2000000)); } catch (e) { return send(res, 400, { error: 'Bad request' }); } /* (PatOS 4.6.0 beta 34: a LIFE view can be a few hundred KB) */
        const job = jobs.get(String(j.job || '')); send(res, 200, { ok: true });
        if (!job) return;
        for (let ev of (Array.isArray(j.events) ? j.events : []).slice(0, 500)) {
          if (!ev || typeof ev.type !== 'string') continue;
          if (ev.type === 'done' || ev.type === 'error') return end(job, ev);
          if (job.collect) { job.collect(ev); continue; } // (4.5: a LIFE request)
          if (job.uid) { // (5.0) a message: in line on the Mac it may wait a long time; once it's being answered, 2 minutes without news ends it
            clearTimeout(job.timer); job.timer = setTimeout(() => end(job, { type: 'error', error: 'timeout' }), ev.type === 'queue' ? 30 * 60000 : 120000); job.timer.unref?.();
            if (ev.type === 'tools') ev = Object.assign({}, ev, { cont: contFor(job.uid) });
          }
          emit(job, ev); // (written to the page if it's connected; kept either way)
        }
        return;
      }
      return send(res, 405, { error: 'Method' });
    }

    /* ---------- Pat was opened (4.2): the Mac loads the model while the person types, so the answer starts sooner ---------- */
    if (p === '/api/pat/warm' && req.method === 'POST') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      if (!online()) return send(res, 503, { error: 'offline' });
      let claims; try { claims = await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      let lang = 'en', persona; try { const w = JSON.parse(await body(req, 200)); lang = w.lang === 'fr' ? 'fr' : 'en'; if (w.persona === 'human') persona = 'human'; } catch (e) {}
      if (over('w:' + claims.sub, 2, 60000) || queue.some((q) => q.warm)) return send(res, 202, { ok: true }); // (one is enough)
      const job = { id: crypto.randomBytes(12).toString('hex'), res: null, warm: true, done: false, taken: false, ctx: persona ? { lang, persona } : { lang } };
      job.timer = setTimeout(() => { jobs.delete(job.id); const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); }, 20000);
      jobs.set(job.id, job); queue.push(job); give();
      return send(res, 202, { ok: true });
    }

    /* ---------- PatOS asking Pat ---------- */
    if (p === '/api/pat/chat' && req.method === 'POST') {
      if (!online()) return send(res, 503, { error: 'offline' });
      const token = bearer(req); if (!token) return send(res, 401, { error: 'signin' });
      let claims; try { claims = await admin.verifyIdToken(token); } catch (e) { return send(res, 401, { error: 'signin' }); }
      const uid = claims.sub;
      let j, cont = null; try { const raw = await body(req, 64000); const parsed = JSON.parse(raw); if (raw.length > 24000 && !(parsed && parsed.ctx && parsed.ctx.mode === 'studio')) throw Object.assign(new Error('big'), { status: 413 }); cont = parsed && parsed.cont; j = clean(parsed); } /* (64 KB for PatCode's files, 24 KB otherwise) */ catch (e) { return send(res, e.status === 413 ? 413 : 400, { error: 'Bad request' }); }
      if (!j) return send(res, 400, { error: 'Bad request' });
      if (!useCont(cont, uid)) { const wait = slot('m:' + uid, PER_MINUTE, 60000); if (wait) return send(res, 429, { error: 'rate', retry: Math.ceil(wait / 1000) }); }
      await vouch(j.ctx, uid, token, module.exports._sysUid);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      res.write(': pat\n\n');
      const job = { id: crypto.randomBytes(12).toString('hex'), res, done: false, taken: false, messages: j.messages, ctx: j.ctx, uid, log: [], logBytes: 0 };
      res.write('data: ' + JSON.stringify({ type: 'job', id: job.id }) + '\n\n'); // (the page keeps this, to come back for the answer)
      // (5.0) it waits in line as long as the Mac is there; the Mac says where it is in line ({ type: 'queue' }), and once
      // it's being answered, 2 minutes without news ends it (see /api/pat/agent/events)
      job.timer = setTimeout(() => end(job, { type: 'error', error: 'timeout' }), 30 * 60000); job.timer.unref?.();
      const watch = setInterval(() => { if (job.done || job.taken) return clearInterval(watch); if (!online()) { clearInterval(watch); end(job, { type: 'error', error: 'offline' }); } }, 5000); watch.unref?.();
      jobs.set(job.id, job); queue.push(job);
      // the page went away (offline, closed): the job goes on, and its answer is kept for /api/pat/resume
      req.on('close', () => { if (job.res === res) job.res = null; });
      give();
      return;
    }

    /* ---------- (4.5) a human-persona chat was cleared: the Mac forgets what was scoped to that conversation ---------- */
    if (p === '/api/pat/forget' && req.method === 'POST') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      if (!online()) return send(res, 503, { error: 'offline' }); // (the page keeps it and asks again later)
      const token = bearer(req); let claims; try { claims = await admin.verifyIdToken(token); } catch (e) { return send(res, 401, { error: 'signin' }); }
      let conv = ''; try { conv = convId(JSON.parse(await body(req, 400)).conversation); } catch (e) {}
      if (!conv) return send(res, 400, { error: 'Bad request' });
      if (over('f:' + claims.sub, 20, 60000)) return send(res, 429, { error: 'busy' });
      const ctx = await vouch({ persona: 'human', conversation: conv }, claims.sub, token, () => Promise.resolve(''));
      const job = { id: crypto.randomBytes(12).toString('hex'), res: null, forget: { conversation: ctx.conversation }, done: false, taken: false, ctx };
      job.timer = setTimeout(() => { jobs.delete(job.id); const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); }, 60000);
      jobs.set(job.id, job); queue.push(job); give();
      return send(res, 202, { ok: true });
    }

    /* ---------- (4.5) Félix as a contact: the account's conversation with him, and its unread count ---------- */
    if (p === '/api/pat/felix/status' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 60, 60000)) return send(res, 429, { error: 'busy' });
      let claims; try { claims = await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      remember(claims.sub); const u = fx().unread[claims.sub] || { n: 0 };
      return send(res, 200, { unread: u.n || 0, last: u.last || '', at: u.at || null, online: online() });
    }
    /* (research, beta 15) someone started typing to Félix: only the event (never the text) goes to the Mac, at most every
       15 s per account; fire and forget (no answer waits for the Mac) */
    if (p === '/api/pat/felix/typing' && req.method === 'POST') {
      let claims; try { claims = await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      let state = 'start'; try { const b = JSON.parse(await body(req, 200) || '{}'); if (b && b.state === 'stop') state = 'stop'; } catch (e) { /* no body: a start */ }
      if (over('typing:' + state + ':' + claims.sub, 1, state === 'stop' ? 5000 : 15000)) return send(res, 202, { ok: true, skipped: true });
      const who = remember(claims.sub);
      if (online()) { const job = { id: crypto.randomBytes(12).toString('hex'), res: null, felix: { typing: true, state }, ctx: { persona: 'human', who }, done: false, taken: false, collect: () => {}, finish: () => {} };
        job.timer = setTimeout(() => end(job, { type: 'error', error: 'timeout' }), 20000); job.timer.unref?.(); jobs.set(job.id, job); queue.push(job); give(); }
      return send(res, 202, { ok: true });
    }
    if (p === '/api/pat/felix' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      let claims; try { claims = await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      const who = remember(claims.sub); const read = url.searchParams.get('read') === '1';
      if (read && fx().unread[claims.sub]) { delete fx().unread[claims.sub]; fxSave(); }
      if (!online()) return send(res, 503, { error: 'offline' });
      let data = null;
      const job = { id: crypto.randomBytes(12).toString('hex'), res: null, felix: { view: true, read: read ? new Date().toISOString() : undefined }, ctx: { persona: 'human', who, user: String(url.searchParams.get('name') || '').slice(0, 40) }, done: false, taken: false,
        collect: (ev) => { if (ev.type === 'felix') data = ev.data; },
        finish: (ev) => { if (res.writableEnded) return; if (data) send(res, 200, data); else send(res, 502, { error: (ev && ev.error) || (job.taken ? 'failed' : 'offline') }); } };
      job.timer = setTimeout(() => end(job, { type: 'error', error: job.taken ? 'timeout' : 'offline' }), 20000); job.timer.unref?.();
      jobs.set(job.id, job); queue.push(job); give();
      return;
    }

    /* ---------- (4.5) Project LIFE: Félix's life, for the LIFE app (5.0.3: anyone signed in; only the PatOS system account
       sees what is private: what people told Félix in their chats, and the intentions record. See forGuests) ---------- */
    if (p === '/api/pat/life' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      const token = bearer(req); let claims; try { claims = await admin.verifyIdToken(token); } catch (e) { return send(res, 401, { error: 'signin' }); }
      let sys = ''; try { sys = await (module.exports._sysUid || admin.systemUid)(token); } catch (e) {}
      const guest = !sys || sys !== claims.sub;
      if (guest && over('life:' + claims.sub, 40, 60000)) return send(res, 429, { error: 'busy' });
      if (!online()) return send(res, 503, { error: 'offline' });
      const view = ['summary', 'timeline', 'memories', 'research', 'map', 'world', 'people', 'timelines', 'mind', 'health', 'computer', 'creator', 'adult', 'others', 'plans', 'cognition'].includes(url.searchParams.get('view')) ? url.searchParams.get('view') : 'summary'; const lang = url.searchParams.get('lang') === 'fr' ? 'fr' : 'en'; // (Félix plan 7: the LIFE app's views, read-only) // (research: the Félix Research app, read-only)
      const day = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('day') || '') ? url.searchParams.get('day') : undefined;
      let data = null;
      const job = { id: crypto.randomBytes(12).toString('hex'), res: null, life: { view, day, lang }, ctx: { persona: 'human' }, done: false, taken: false,
        collect: (ev) => { if (ev.type === 'life') data = ev.data; },
        finish: (ev) => { if (res.writableEnded) return; if (data) send(res, 200, guest ? forGuests(data) : data); else send(res, 502, { error: (ev && ev.error) || (job.taken ? 'failed' : 'offline') }); } };
      job.timer = setTimeout(() => end(job, { type: 'error', error: job.taken ? 'timeout' : 'offline' }), 20000); job.timer.unref?.();
      jobs.set(job.id, job); queue.push(job); give();
      return;
    }

    /* ---------- (intentions) the PatOS system account gives Félix an intention (docs/FELIX-INTENTIONS.md) ---------- */
    if (p === '/api/pat/life/intend' && req.method === 'POST') {
      if (over('ip:' + ipOf(req), 10, 60000)) return send(res, 429, { error: 'busy' });
      const token = bearer(req); let claims; try { claims = await admin.verifyIdToken(token); } catch (e) { return send(res, 401, { error: 'signin' }); }
      let sys = ''; try { sys = await (module.exports._sysUid || admin.systemUid)(token); } catch (e) {}
      if (!sys || sys !== claims.sub) return send(res, 403, { error: 'system' });
      let j; try { j = JSON.parse(await body(req, 4000)); } catch (e) { return send(res, 400, { error: 'Bad request' }); }
      const text = typeof j.text === 'string' ? j.text.trim().slice(0, 600) : ''; const id = typeof j.id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(j.id) ? j.id : undefined;
      if (!text) return send(res, 400, { error: 'text' });
      if (!online()) return send(res, 503, { error: 'offline' });
      let data = null;
      const job = { id: crypto.randomBytes(12).toString('hex'), res: null, life: { intend: { text, id } }, ctx: { persona: 'human' }, done: false, taken: false,
        collect: (ev) => { if (ev.type === 'life') data = ev.data; },
        finish: (ev) => { if (res.writableEnded) return; if (data) send(res, 200, data); else send(res, 502, { error: (ev && ev.error) || (job.taken ? 'failed' : 'offline') }); } };
      job.timer = setTimeout(() => end(job, { type: 'error', error: job.taken ? 'timeout' : 'offline' }), 20000); job.timer.unref?.();
      jobs.set(job.id, job); queue.push(job); give();
      return;
    }

    /* ---------- (E2) LIFE live: the changes of his life as they happen (5.0.3: anyone signed in; what it says is only
       where he is and what he's doing) ---------- */
    if (p === '/api/pat/life/stream' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      const token = bearer(req); try { await admin.verifyIdToken(token); } catch (e) { return send(res, 401, { error: 'signin' }); }
      if (lifeListeners.size >= 40) return send(res, 429, { error: 'busy' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      res.write(': life\n\n'); if (lifeLast) lifeSend(res, lifeLast);
      lifeListeners.add(res);
      const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 20000); ping.unref?.();
      const stop = setTimeout(() => { try { res.end(); } catch (e) {} }, 10 * 60000); stop.unref?.();
      req.on('close', () => { lifeListeners.delete(res); clearInterval(ping); clearTimeout(stop); });
      return;
    }

    /* ---------- (Circuit, beta 73) Léo: watching (anyone signed in), and the controls (the PatOS system account only) ---------- */
    if (p === '/api/pat/race' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      let claims; try { claims = await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      if (over('race:' + claims.sub, 20, 60000)) return send(res, 429, { error: 'busy' });
      if (!online()) return send(res, 503, { error: 'offline' });
      const race = { view: true, geo: url.searchParams.get('geo') === '1', lang: url.searchParams.get('lang') === 'fr' ? 'fr' : 'en' };
      return askRace(res, race);
    }
    if (p === '/api/pat/race/control' && req.method === 'POST') {
      if (over('ip:' + ipOf(req), 10, 60000)) return send(res, 429, { error: 'busy' });
      const token = bearer(req); let claims; try { claims = await admin.verifyIdToken(token); } catch (e) { return send(res, 401, { error: 'signin' }); }
      let sys = ''; try { sys = await (module.exports._sysUid || admin.systemUid)(token); } catch (e) {}
      if (!sys || sys !== claims.sub) return send(res, 403, { error: 'system' });
      let j; try { j = JSON.parse(await body(req, 400)); } catch (e) { return send(res, 400, { error: 'Bad request' }); }
      const action = ['start', 'stop', 'track', 'auto', 'weekend'].includes(j && j.action) ? j.action : '';
      if (!action) return send(res, 400, { error: 'action' });
      const control = { action, lang: j.lang === 'fr' ? 'fr' : 'en' };
      if (action === 'track') { if (typeof j.track !== 'string' || !/^[a-z]{2,20}$/.test(j.track)) return send(res, 400, { error: 'track' }); control.track = j.track; }
      if (action === 'auto') control.auto = j.auto === true;
      if (!online()) return send(res, 503, { error: 'offline' });
      return askRace(res, { control, lang: control.lang });
    }
    if (p === '/api/pat/race/stream' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      try { await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      if (raceListeners.size >= 8) return send(res, 429, { error: 'busy' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      res.write(': race\n\n'); if (raceLast) lifeSend(res, { status: raceLast });
      raceListeners.add(res);
      const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 20000); ping.unref?.();
      const stop = setTimeout(() => { try { res.end(); } catch (e) {} }, 10 * 60000); stop.unref?.();
      req.on('close', () => { raceListeners.delete(res); clearInterval(ping); clearTimeout(stop); });
      return;
    }

    /* ---------- (4.4) a page back online, for the rest of its answer ---------- */
    if (p === '/api/pat/resume' && req.method === 'GET') {
      if (over('ip:' + ipOf(req), 30, 60000)) return send(res, 429, { error: 'busy' });
      let claims; try { claims = await admin.verifyIdToken(bearer(req)); } catch (e) { return send(res, 401, { error: 'signin' }); }
      const id = String(url.searchParams.get('job') || ''), from = Math.max(0, parseInt(url.searchParams.get('from'), 10) || 0);
      const job = jobs.get(id) || kept.get(id);
      if (!job || !job.log || job.uid !== claims.sub) return send(res, 404, { error: 'gone' });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
      res.write(': pat\n\n');
      for (const line of job.log.slice(from)) res.write('data: ' + line + '\n\n');
      if (job.done) { res.end(); return; }
      if (job.res && job.res !== res) { try { job.res.end(); } catch (e) {} } // (an older connection of the same page)
      job.res = res; req.on('close', () => { if (job.res === res) job.res = null; });
      return;
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) { if (!res.headersSent) send(res, e.status || 500, { error: 'Server error' }); }
}

module.exports = { handle, whoOf, forGuests, _fx: () => fx(), _sysUid: null, _state: () => ({ queue: queue.length, waiting: waiting.length, jobs: jobs.size, online: online() }), _reset: () => { raceLast = null; for (const l of raceListeners) { try { l.end(); } catch (e) {} } raceListeners.clear(); lifeLast = null; for (const l of lifeListeners) { try { l.end(); } catch (e) {} } lifeListeners.clear(); felix = { who: {}, unread: {}, pushed: [] }; agentSeen = 0; queue.length = 0; waiting.length = 0; jobs.clear(); kept.clear(); hits.clear(); conts.clear(); } };
