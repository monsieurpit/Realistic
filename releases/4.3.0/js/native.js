/* PatOS inside the PatOS app (4.1): the macOS 14+ and iOS 17+ app is a native window around this website (WKWebView). The app has
   no address bar and no Back button, so the website must never leave PatOS: a link or window.open() that would replace the
   page goes somewhere that keeps PatOS open.
   - With the app's bridge (window.webkit.messageHandlers.patos), links to other sites open in Safari (or the app the link
     belongs to), the way a native app does. The app gets { type: 'open', url }. See docs/NATIVE-APP.md for the Swift side.
   - Without the bridge, they open inside PatOS, in Patoogle.
   Detected by PatOS.hw.nativeApp (js/core.js). On a normal browser this file does nothing. */
(function () {
  'use strict';
  const native = !!(PatOS.hw && PatOS.hw.nativeApp);
  const bridge = () => (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.patos) || null;
  const UA = navigator.userAgent || '';
  const send = (msg) => { const b = bridge(); if (!b) return false; try { b.postMessage(msg); return true; } catch (e) { return false; } };
  const outside = (url) => { try { const u = new URL(url, location.href); return /^(https?|mailto|tel|sms|facetime|maps):$/.test(u.protocol) && u.origin !== location.origin ? u.href : ''; } catch (e) { return ''; } };
  /* somewhere else: Safari through the app, or Patoogle inside PatOS */
  function open(url) {
    const u = outside(url); if (!u) return false;
    if (send({ type: 'open', url: u })) return true;
    if (!/^https?:/.test(u)) return false; // (mail and phone links need the app's bridge)
    if (PatOS.launch) { PatOS.launch('browser', { url: u }); return true; }
    return false;
  }
  PatOS.native = {
    app: native,
    platform: !native ? '' : (PatOS.hw.ios ? 'ios' : 'mac'),
    version: (/\bPatOSApp\/([\d.]+)/.exec(UA) || [])[1] || '',
    bridge: () => !!bridge(),
    open,
    send
  };
  if (!native) return;

  // window.open: never a new page in the app's only window. With the bridge it goes to Safari and the caller gets a small
  // stand-in; without it, it is "blocked" (null), and the caller does what it does when pop-ups are blocked (Patoogle shows the
  // page another way). (Opening Patoogle here would loop: Patoogle itself calls window.open for pages it can't show.)
  const stub = () => ({ closed: false, focus() {}, blur() {}, close() { this.closed = true; }, postMessage() {}, location: {} });
  const nativeOpen = window.open;
  window.open = function (url, name, features) {
    if (url && bridge() && outside(url) && open(url)) return stub();
    if (!url || /^(about:blank|blob:|data:)/.test(String(url))) return nativeOpen.call(window, url, name, features);
    return null;
  };
  // PatOS's own "open this outside" (Google apps, directions, links in Messages and Pat): the same way
  const wrap = () => { const was = PatOS.openExternal; PatOS.openExternal = (url) => { if (!open(url) && was) was(url); }; };
  wrap(); PatOS.on && PatOS.on('wm:ready', wrap); // (Patoogle sets its own when it loads; this keeps the app's version)
  // a link with target="_blank" (or to another site) clicked anywhere in PatOS itself (inside Patoogle's frames it's the frame's business)
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const a = e.target && e.target.closest && e.target.closest('a[href]'); if (!a || a.hasAttribute('download')) return;
    const href = a.getAttribute('href'); if (!href || href[0] === '#' || /^(javascript|blob|data):/i.test(href)) return;
    if (a.target === '_blank' || outside(a.href)) { if (open(a.href)) e.preventDefault(); }
  }, true);
  send({ type: 'ready', version: PatOS.version || '' });
})();
