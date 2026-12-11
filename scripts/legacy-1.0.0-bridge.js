/* Compatibility UI included only in the frozen 1.0.0 release. */
(function () {
  'use strict';
  const h = PatOS.h;

  function showUpdate(win, main) {
    const render = () => {
      if (win._legacyPane !== 'update' || !main.isConnected) return;
      main.innerHTML = '';
      const update = PatOS.update;
      main.appendChild(h('h1', {}, 'Software Update'));
      if (!update) {
        main.appendChild(h('p', {}, 'The update service is starting. Reopen this pane in a moment.'));
        return;
      }

      const current = update.current;
      main.appendChild(h('p', {}, update.pinned
        ? 'You chose this historical release. Automatic upgrades are paused; updates must be started here.'
        : 'PatOS ' + current.version + (update.state === 'offline' ? ' · You are offline.' : ' · ' + update.state + '.')));
      if (update.newer && update.target) {
        const install = h('button', { class: 'btn primary' }, 'Update to PatOS ' + update.target.version);
        install.onclick = () => update.restart({ userChoice: true });
        main.appendChild(install);
      }
      const check = h('button', { class: 'btn', onclick: () => update.check(true) }, 'Check for Updates');
      main.appendChild(check, h('h2', {}, 'Update History'));

      (update.releases || []).filter((release) => release.version !== current.version).forEach((release) => {
        const title = typeof release.title === 'string' ? release.title : release.title && release.title.en;
        const notes = release.notes && (release.notes.en || release.notes);
        const details = h('details', { class: 'st-group' },
          h('summary', {}, 'PatOS ' + release.version + (title ? ' — ' + title : '')),
          Array.isArray(notes) ? h('ul', {}, ...notes.map((note) => h('li', {}, note))) : null);
        if (update.canGoBackTo(release)) {
          const label = release.version === '1.0.0' ? 'Restore Original PatOS 1.0.0' : 'Go Back to This Version';
          const button = h('button', { class: 'btn', 'data-release-version': release.version }, label);
          button.onclick = async () => {
            const original = release.version === '1.0.0';
            const text = original
              ? 'This restores the original PatOS 1.0.0 interface and system. Firebase accounts, Firestore data, and existing local data will remain untouched. PatOS 1.0.0 uses its original local storage format, so some newer-format local content may not appear until you update again.'
              : 'PatOS will restart on this version and stay there until you choose to update.';
            if (!(await PatOS.confirmBox(original ? 'Restore original PatOS 1.0.0?' : 'Go back to PatOS ' + release.version + '?', text, { ok: original ? 'Restore 1.0.0' : 'Go Back', icon: 'about' }))) return;
            await update.goBackTo(release);
          };
          details.appendChild(button);
        }
        main.appendChild(details);
      });
    };

    render();
    PatOS.on('update', render);
    if (PatOS.update) PatOS.update.fetchReleases().then(render);
  }

  function showAccount(win, main) {
    let error = '';
    let busy = false;
    const render = (loading) => {
      if (win._legacyPane !== 'account' || !main.isConnected) return;
      main.innerHTML = '';
      main.appendChild(h('h1', {}, 'PatOS Account'));
      const note = h('p', {}, 'Firebase Authentication remains available. Cloud sync is paused in the historical release; account and Firestore data are not changed here.');
      main.appendChild(note);
      if (loading) {
        main.appendChild(h('p', {}, 'Checking your account…'));
        return;
      }
      const account = PatOS.accountContinuity;
      const current = account.current;
      if (current) {
        main.append(h('p', {}, 'Signed in as @' + current.username),
          h('button', { class: 'btn', disabled: busy, onclick: async (event) => {
            busy = true; event.currentTarget.disabled = true; error = '';
            try { await account.signOut(); } catch (e) { error = String(e.message || e); }
            busy = false; render(false);
          } }, 'Sign Out'));
      } else {
        const username = h('input', { class: 'field', autocomplete: 'username', placeholder: 'Username', 'aria-label': 'Username' });
        const password = h('input', { class: 'field', type: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password' });
        const submit = h('button', { class: 'btn primary' }, 'Sign In');
        const message = h('p', { role: 'status' }, error);
        const signIn = async () => {
          if (busy) return;
          busy = true; submit.disabled = true; username.disabled = true; password.disabled = true; message.textContent = 'Signing in…';
          try { await account.signIn(username.value, password.value); error = ''; }
          catch (e) { error = String(e.message || e); message.textContent = error; }
          finally { busy = false; submit.disabled = false; username.disabled = false; password.disabled = false; }
          if (!error) render(false);
        };
        submit.onclick = signIn;
        password.addEventListener('keydown', (event) => { if (event.key === 'Enter') signIn(); });
        main.append(username, password, message, submit);
      }
      if (error && !main.querySelector('[role="status"]')) main.appendChild(h('p', { role: 'alert' }, error));
    };

    render(true);
    PatOS.accountContinuity.refresh().then(() => render(false)).catch((e) => {
      error = String(e.message || e);
      render(false);
      main.appendChild(h('p', { role: 'alert' }, error));
    });
  }

  function installSettingsBridge() {
    const app = PatOS.apps && PatOS.apps.settings;
    if (!app || app._legacyBridge) return;
    app._legacyBridge = true;
    const launch = app.launch;
    const onArgs = app.onArgs;
    const paneFor = (args) => args && (args.pane === 'update' || args.pane === 'account') ? args.pane : '';

    function show(win, pane) {
      const side = win.body.querySelector('.st-side');
      const main = win.body.querySelector('.st-main');
      if (!side || !main) return;
      win._legacyPane = pane;
      if (!side.querySelector('[data-legacy-pane="update"]')) {
        [['update', 'Software Update', '⬇️'], ['account', 'Account', '👤']].forEach(([id, label, icon]) => {
          const button = h('button', { class: 'st-si', 'data-legacy-pane': id }, h('span', { class: 'st-ic' }, icon), label);
          button.onclick = () => show(win, id);
          side.appendChild(button);
        });
      }
      side.querySelectorAll('.st-si').forEach((button) => button.classList.toggle('on', button.dataset.legacyPane === pane));
      if (pane === 'update') showUpdate(win, main);
      else if (pane === 'account') showAccount(win, main);
    }

    app.launch = function (win, args) {
      const pane = paneFor(args);
      launch.call(this, win, pane ? {} : args);
      if (pane) show(win, pane);
      else {
        const side = win.body.querySelector('.st-side');
        if (side && !side.querySelector('[data-legacy-pane="update"]')) {
          [['update', 'Software Update', '⬇️'], ['account', 'Account', '👤']].forEach(([id, label, icon]) => {
            const button = h('button', { class: 'st-si', 'data-legacy-pane': id }, h('span', { class: 'st-ic' }, icon), label);
            button.onclick = () => show(win, id);
            side.appendChild(button);
          });
        }
      }
    };
    app.onArgs = function (win, args) {
      const pane = paneFor(args);
      if (pane) { show(win, pane); return; }
      if (onArgs) onArgs.call(this, win, args);
    };
  }

  PatOS.t = PatOS.t || ((text) => text);
  PatOS.accountContinuity = {
    current: null,
    available: () => /^https?:$/.test(location.protocol) && !PatOS.singleFile,
    async loadFirebase() {
      if (window.PatFirebase) return window.PatFirebase;
      const marker = document.querySelector('script[type="patos/firebase"]');
      const response = await fetch((marker && marker.getAttribute('src')) || 'vendor/firebase.js');
      if (!response.ok) throw new Error('The account service could not be loaded.');
      const script = document.createElement('script');
      script.text = await response.text();
      document.head.appendChild(script);
      if (!window.PatFirebase) throw new Error('The account service could not be loaded.');
      return window.PatFirebase;
    },
    async refresh() {
      if (!this.available()) throw new Error('Firebase accounts need PatOS to be open from its website.');
      const firebase = await this.loadFirebase();
      this.current = await firebase.restore();
      return this.current;
    },
    async signIn(username, password) {
      if (!this.available()) throw new Error('Firebase accounts need PatOS to be open from its website.');
      const firebase = await this.loadFirebase();
      this.current = await firebase.signIn(username, password);
      return this.current;
    },
    async signOut() {
      if (window.PatFirebase) await window.PatFirebase.signOut();
      this.current = null;
    }
  };

  const start = () => {
    installSettingsBridge();
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !PatOS.singleFile && PatOS.updateManager) PatOS.updateManager.setup();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
