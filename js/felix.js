/* Félix as a contact (PatOS 4.5). Félix is Pat Intelligence's human persona; each account has ONE conversation with him,
   kept on PatOS's Mac and shared by Pat (Félix Talk) and the Messages app, so both show the same messages and he answers
   from the same history (pat-relay.js: /api/pat/felix, and chat messages with ctx.thread). He can also text first: his
   message is pushed to your devices by the PatOS server (a notification that opens Messages › Félix), and while PatOS is
   open and in front this module notices it (a light check of the unread count, once a minute, only with Pat Intelligence
   on and signed in; it never wakes the Mac) and shows it as a PatOS notification. */
(function () {
  'use strict';
  const FR = () => PatOS.lang === 'fr';
  let status = { unread: 0, last: '', at: null }, timer = 0;
  const usable = () => PatOS.settings.patAIApproved === true && PatOS.settings.patIntelligence === true && !PatOS.singleFile
    && /^https?:$/.test(location.protocol) && !!(PatOS.account && PatOS.account.signedIn && PatOS.account.signedIn());
  async function token() { const F = await PatOS.account.cloud(); return F.currentToken(); }
  const opened = () => !!(PatOS.wm && PatOS.wm.windowsOf && PatOS.wm.windowsOf('messages').some((w) => w.el && w.el._felixOpen)); // (his chat is on screen: no banner)

  /* the unread count (the PatOS server keeps it: no request reaches the Mac) */
  async function check() {
    if (!usable() || navigator.onLine === false) return status;
    try {
      const r = await fetch('/api/pat/felix/status', { headers: { Authorization: 'Bearer ' + (await token()) }, cache: 'no-store' }); if (!r.ok) return status;
      const s = await r.json(); const before = status;
      status = { unread: s.unread || 0, last: s.last || '', at: s.at || null };
      // a new message from him while PatOS is in front (in the background, the push from the server shows it instead)
      if (status.unread > (before.unread || 0) && status.at !== before.at && !document.hidden && !opened())
        PatOS.notify({ title: 'Félix', body: String(status.last).slice(0, 120), icon: 'messages', tag: 'msg-felix', chat: 'felix', onClick: () => PatOS.launch('messages', { chat: 'felix' }) });
      PatOS.emit('felix', status);
    } catch (e) { /* offline: next time */ }
    return status;
  }
  function start() { clearInterval(timer); if (!usable()) return; check(); timer = setInterval(() => { if (!document.hidden) check(); }, 60000); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && usable()) check(); });

  /* the conversation (read = it was seen: the unread count goes back to 0) */
  async function thread(read) {
    const r = await fetch('/api/pat/felix?' + (read ? 'read=1&' : '') + 'name=' + encodeURIComponent(PatOS.settings.userName || ''), { headers: { Authorization: 'Bearer ' + (await token()) }, cache: 'no-store' });
    if (!r.ok) { let e = 'failed'; try { e = (await r.json()).error || e; } catch (x) {} throw Object.assign(new Error(e), { code: e }); }
    const d = await r.json(); if (read) { status = { unread: 0, last: status.last, at: status.at }; PatOS.emit('felix', status); }
    return d;
  }
  /* a message to him, from Messages or Pat: on(ev) gets { type: 'delta' | 'replace' | 'done' | 'wait' } like Pat's answers */
  async function send(text, on, via, signal) { sentTyping();
    const ai = await PatOS.loadPatAI(); if (!ai) throw Object.assign(new Error('offline'), { code: 'offline' });
    const ctx = { lang: PatOS.lang, user: PatOS.settings.userName || '', now: new Date().toISOString(), tz: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone || '', device: PatOS.isMobile ? 'phone' : 'computer',
      persona: 'human', thread: true, via: via === 'messages' ? 'messages' : 'talk', conversation: 'felixthread' };
    if (ai.speaksAsPatOS && ai.speaksAsPatOS()) ctx.privileged = true;
    return ai.stream({ messages: [{ role: 'user', content: String(text).slice(0, 4000) }], ctx }, on, signal);
  }
  /* a new conversation: the old one is gone, on every device and in both apps */
  async function clear() {
    const r = await fetch('/api/pat/forget', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await token()) }, body: JSON.stringify({ conversation: 'felixthread' }) });
    if (!r.ok && r.status !== 202) throw new Error('failed');
  }
  /* (research, PatOS 4.5 beta 15) someone's typing to him: the event only (never what's typed), at most every 20 s, so
     his Mac can form an expectation before the message arrives (pat-intelligence: Life.typing). Fire and forget. */
  // (Félix plan 10.6) also when they stop: the text cleared without sending ("stop"), so he knows they changed their mind
  let typedAt = 0, typingNow = false;
  async function typing(state) {
    state = state === 'stop' ? 'stop' : 'start';
    if (!usable()) return;
    if (state === 'start') { typingNow = true; if (Date.now() - typedAt < 20000) return; typedAt = Date.now(); }
    else { if (!typingNow) return; typingNow = false; typedAt = 0; }
    try { await fetch('/api/pat/felix/typing', { method: 'POST', headers: { Authorization: 'Bearer ' + (await token()), 'Content-Type': 'application/json' }, body: JSON.stringify({ state }), keepalive: true }); } catch (e) { /* offline: nothing */ }
  }
  /** (10.6) a message went out: the typing that led to it isn't a "stop" */
  function sentTyping() { typingNow = false; typedAt = 0; }
  PatOS.felix = { usable, check, start, thread, send, clear, typing, sentTyping, unread: () => status.unread, status: () => status, name: 'Félix', subtitle: () => (FR() ? 'Pat Intelligence' : 'Pat Intelligence') };
  PatOS.on && PatOS.on('setting', (e) => { if (e && /^patI|^patAI/.test(e.key)) start(); });
  PatOS.on && PatOS.on('account', start);
  setTimeout(start, 4000);
})();
