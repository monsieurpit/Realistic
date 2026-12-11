/* Startup recovery included only in the frozen 1.0.0 release. Does not open or migrate IndexedDB. */
(function () {
  'use strict';
  const key = 'patos-boot';
  let state = {};
  try { state = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { state = {}; }
  const failed = state.pending && state.alive && state.alive - state.t > 15000;
  state.fails = failed ? (state.fails || 0) + 1 : (state.pending ? state.fails || 0 : 0);
  state.pending = true;
  state.t = Date.now();
  state.alive = state.t;
  const save = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch (e) {} };
  save();
  const heartbeat = setInterval(() => {
    if (!state.pending) { clearInterval(heartbeat); return; }
    state.alive = Date.now();
    save();
  }, 2000);

  window.__patosBootOK = () => {
    state.pending = false;
    state.fails = 0;
    save();
    clearInterval(heartbeat);
    const rolledBack = state.rolledBack;
    if (rolledBack) { state.rolledBack = false; save(); }
    return rolledBack;
  };

  if (state.fails >= 2 && navigator.serviceWorker && navigator.serviceWorker.controller && window.MessageChannel) {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => {
      if (event.data && event.data.ok && event.data.useOld) {
        state.fails = 0;
        state.pending = false;
        state.rolledBack = true;
        save();
        location.reload();
      }
    };
    navigator.serviceWorker.controller.postMessage({ patosRollback: true }, [channel.port2]);
  }
})();
