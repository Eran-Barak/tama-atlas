/* Tama Atlas accounts (optional). An account keeps a copy of the saved guide progress on the server so it
   follows the visitor to their other devices. The server side is worker/account.js.

   What travels: the storage keys in BACKUP_KEYS (tracker.js), the same ones a backup file carries.
   What does not: a loaded simulator sprite pack, and this file's own notes below.

   How syncing works. For each key this device remembers a fingerprint of the value it last saw and when that
   value last changed ("seen"). A look every few seconds stamps keys whose value changed. Changed keys are sent;
   the server keeps the later entry for each key and, when this device is behind, sends the whole map back.
   Newer values from another device are NOT written into the running page (the page holds older copies in
   memory and would write them straight back). They wait in "pending" until a safe moment, then are handed to
   account-boot.js through storage and the page reloads, starting from them.

   The password never leaves the device: it is stretched here first (PBKDF2-SHA-256, 600,000 rounds, salted with
   the email) and only that result is sent. */
const account = (() => {
  const META = 'paradise-account-v1', // this device's notes: who is signed in, what was last seen. Never synced.
    INCOMING = 'paradise-account-incoming',
    APPLIED = 'paradise-account-applied',
    ROUNDS = 600000,
    LIGHT_KEYS = ['paradise-theme', 'paradise-start-dismissed', 'paradise-preferred-model']; // settings, not progress
  const enc = new TextEncoder();
  const store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        localStorage.setItem(k, v);
        return true;
      } catch {
        return false;
      }
    },
    del: (k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        /* nothing to remove */
      }
    },
  };
  const blank = () => ({ email: '', rev: 0, seen: {}, dirty: [], offset: 0, last: 0 });
  let meta = blank();
  try {
    meta = Object.assign(blank(), JSON.parse(store.get(META) || '{}'));
  } catch {
    meta = blank();
  }
  const dirty = new Set(meta.dirty);
  let pending = null, // newer entries from the server, waiting to be loaded
    busy = false,
    touched = false, // has the visitor done anything on this page yet
    note = '', // the last thing worth telling the visitor in the sheet
    resetOn = false,
    view = 'home',
    resetToken = '',
    choice = null; // { entries } while asking which side wins after signing in

  // What an account carries: everything a backup file does, except the light or dark theme, which belongs to the device.
  const keys = () => (typeof BACKUP_KEYS !== 'undefined' ? BACKUP_KEYS.filter((k) => k !== 'paradise-theme') : []);
  const now = () => Date.now() + (meta.offset || 0);
  const save = () => {
    meta.dirty = [...dirty];
    store.set(META, JSON.stringify(meta));
  };
  // A short fingerprint of a stored value (FNV-1a plus the length). Only used to notice a change.
  function mark(v) {
    if (v === null) return 'none';
    let h = 2166136261;
    for (let i = 0; i < v.length; i++) h = Math.imul(h ^ v.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36) + ':' + v.length;
  }
  // Stamp every key whose value changed since the last look.
  function scan(stampAll) {
    let changed = false;
    for (const k of keys()) {
      const m = mark(store.get(k)),
        s = meta.seen[k];
      if (!s && m === 'none') continue;
      if (!s || s.h !== m || stampAll !== undefined) {
        meta.seen[k] = { h: m, t: stampAll !== undefined ? stampAll : now() };
        dirty.add(k);
        changed = true;
      }
    }
    if (changed) save();
    return changed;
  }

  async function api(path, body) {
    const res = await fetch(
      '/api/account' + path,
      body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'The server did not answer properly. Try again in a minute.'), { status: res.status });
    return data;
  }
  async function stretch(email, password) {
    const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('tama-atlas-account-v1:' + email), iterations: ROUNDS }, base, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const tidyEmail = (v) => String(v || '').trim().toLowerCase(); // prettier-ignore

  /* ---- syncing ---- */
  // Take in the server's map. Values newer than this device's wait in "pending". True when some are waiting.
  function receive(map) {
    const newer = {};
    for (const [k, e] of Object.entries(map)) {
      if (!keys().includes(k) || !e || typeof e.t !== 'number') continue;
      const s = meta.seen[k];
      if (s && e.t <= s.t) continue;
      if (s && mark(e.v) === s.h && mark(store.get(k)) === s.h)
        s.t = e.t; // the same value: only the time moves on
      else newer[k] = e;
    }
    if (!Object.keys(newer).length) return false;
    pending = Object.assign(pending || {}, newer);
    return true;
  }
  async function sync() {
    if (!meta.email || busy) return;
    busy = true;
    try {
      scan();
      const sent = {};
      for (const k of dirty) sent[k] = { v: store.get(k), t: meta.seen[k].t };
      const res = await api('/sync', { rev: meta.rev, entries: sent });
      for (const k of Object.keys(sent)) if (meta.seen[k] && meta.seen[k].t === sent[k].t) dirty.delete(k);
      meta.offset = res.now - Date.now();
      meta.last = Date.now();
      // While newer values are still waiting to be loaded, the old rev is kept so the server sends them again after a restart.
      const waiting = res.entries ? receive(res.entries) : Boolean(pending);
      if (!waiting) meta.rev = res.rev;
      save();
      note = '';
      if (waiting) offer();
    } catch (err) {
      if (err.status === 401) {
        // Signed out from somewhere else (a password change or reset), or the sign-in ran out.
        const email = meta.email;
        meta.email = '';
        save();
        note = 'You were signed out of ' + email + '. Sign in again to keep saving to your account. Nothing on this device was lost.';
      } else note = navigator.onLine === false ? 'Offline. Your progress is safe on this device and will be sent when you are back online.' : err.message;
    } finally {
      busy = false;
      paint();
    }
  }
  // Hand the waiting values to account-boot.js and start the page again from them.
  function load() {
    if (!pending) return;
    scan(); // a change made in the last few seconds still counts
    const incoming = {};
    for (const [k, e] of Object.entries(pending)) if (!meta.seen[k] || e.t > meta.seen[k].t) incoming[k] = e;
    pending = null;
    if (!Object.keys(incoming).length) return hideBanner();
    if (!store.set(INCOMING, JSON.stringify(incoming))) return;
    try {
      sessionStorage.setItem('ta-account-reload', String(Date.now()));
    } catch {
      /* fine */
    }
    location.reload();
  }
  // Newer progress is waiting. Right after the page opened, and before the visitor has touched anything, just load
  // it. Otherwise ask, so a game in progress is not interrupted.
  function offer() {
    let recent = 0;
    try {
      recent = Number(sessionStorage.getItem('ta-account-reload')) || 0;
    } catch {
      /* fine */
    }
    const quiet = !touched && performance.now() < 8000 && !(typeof sheet !== 'undefined' && sheet.open) && Date.now() - recent > 20000;
    if (quiet) return load();
    let bar = document.getElementById('acct-banner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'acct-banner';
      bar.className = 'acct-banner';
      bar.setAttribute('role', 'status');
      document.body.appendChild(bar);
    }
    bar.innerHTML = '<span>Newer progress from your account is ready.</span>' + action('acct-load', 'Load it', 'primary') + action('acct-later', 'Later', 'bookmark');
    bar.hidden = false;
  }
  function hideBanner() {
    const bar = document.getElementById('acct-banner');
    if (bar) bar.hidden = true;
  }
  // The values account-boot.js put in place at the start of this page are now what this device has seen.
  function adopt() {
    const raw = store.get(APPLIED);
    if (!raw) return;
    store.del(APPLIED);
    try {
      for (const [k, t] of Object.entries(JSON.parse(raw))) {
        meta.seen[k] = { h: mark(store.get(k)), t };
        dirty.delete(k);
      }
      save();
    } catch {
      /* ignore a damaged note */
    }
  }

  /* ---- signing in and out ---- */
  const hasProgress = () => keys().some((k) => !LIGHT_KEYS.includes(k) && store.get(k) !== null);
  function start(email) {
    meta = Object.assign(blank(), { email });
    dirty.clear();
    pending = null;
  }
  async function signUp(email, password, ageOk) {
    const res = await api('/signup', { email, key: await stretch(email, password), ageOk });
    start(res.email);
    meta.offset = res.now - Date.now();
    scan(now()); // everything on this device goes up
    await sync();
    view = 'home';
    note = 'Your account is ready. Your progress on this device is saved to it.';
  }
  async function signIn(email, password) {
    const res = await api('/login', { email, key: await stretch(email, password) });
    start(res.email);
    meta.offset = res.now - Date.now();
    save();
    const first = await api('/sync', { rev: 0, entries: {} });
    const entries = first.entries || {},
      serverHas = Object.values(entries).some((e) => e && e.v !== null);
    if (serverHas && hasProgress()) {
      // Both sides hold progress. The visitor decides which wins where they differ.
      choice = { entries };
      view = 'choose';
      return;
    }
    await settle(serverHas ? 'account' : 'device', entries);
  }
  // After signing in: 'account' means the account's values win over this device's; 'device' the other way round.
  async function settle(winner, entries) {
    choice = null;
    scan(winner === 'account' ? 1 : now());
    receive(entries);
    view = 'home';
    note = 'Signed in.';
    if (pending && winner === 'account') return load();
    await sync();
  }
  function signedOut(message) {
    meta = blank();
    dirty.clear();
    pending = null;
    choice = null;
    save();
    hideBanner();
    view = 'home';
    note = message;
  }

  /* ---- the sheet ---- */
  const field = (id, label, type, auto, extra = '') =>
    '<label class="acct-field" for="' +
    id +
    '"><span>' +
    label +
    '</span><input id="' +
    id +
    '" name="' +
    id +
    '" type="' +
    type +
    '" autocomplete="' +
    auto +
    '" required ' +
    extra +
    '></label>';
  const emailField = (value = '') =>
    field('acct-email', 'Email', 'email', 'email', 'inputmode="email" autocapitalize="none" spellcheck="false" maxlength="254" value="' + esc(value) + '"');
  const passField = (id, label, auto) =>
    '<div class="acct-pass">' +
    field(id, label, 'password', auto, 'minlength="8" maxlength="200"') +
    '<button type="button" class="bookmark acct-show" data-action="acct-show" data-for="' +
    id +
    '" aria-pressed="false">Show</button></div>';
  const message = () => '<div id="acct-msg" class="acct-msg" role="status">' + (note ? '<p class="note">' + esc(note) + '</p>' : '') + '</div>';
  const privacyLink = '<button type="button" class="text-link" data-action="acct-view" data-view="privacy">What is stored, and how to delete it</button>';
  function ago() {
    if (!meta.last) return 'Not saved to your account yet.';
    const mins = Math.round((Date.now() - meta.last) / 60000);
    return (
      (dirty.size ? 'Changes waiting to be saved. Last saved ' : 'Saved to your account ') +
      (mins < 1 ? 'just now' : mins === 1 ? 'a minute ago' : mins < 60 ? mins + ' minutes ago' : 'more than an hour ago') +
      '.'
    );
  }
  function body() {
    if (view === 'privacy')
      return (
        '<p class="sheet-p">Tama Atlas works fully without an account. An account is only for keeping your progress on more than one device.</p>' +
        '<h3 class="acct-h">If you create an account, the site keeps</h3><ul class="acct-list"><li>your email address;</li><li>a scrambled form of your password. Your password itself never leaves your device, and nobody, including the site, can read it back;</li><li>the date you ticked the age box;</li><li>a copy of your saved guide progress: your tracker and history, collection and favourites, travel and planet notes, game scores, redeemed codes, simulator saves and a few settings.</li></ul>' +
        '<h3 class="acct-h">What it is used for</h3><p class="sheet-p">Signing you in and bringing your progress to your other devices. Nothing else. No advertising, no tracking, nothing sold or shared. Password-reset emails, if you ask for one, are the only emails sent.</p>' +
        '<h3 class="acct-h">Stopping password guessing</h3><p class="sheet-p">Tries at signing in, creating an account or resetting a password are counted for up to an hour, together with the internet address (IP address) they came from and the email address that was tried. That stops anyone guessing a password by trying again and again. Counts that have run out are erased the next time someone signs in.</p>' +
        '<h3 class="acct-h">Where it is kept</h3><p class="sheet-p">In a database at Cloudflare, the company that hosts this site. A signed-in browser also keeps one cookie, used only to keep you signed in.</p>' +
        '<h3 class="acct-h">Deleting it</h3><p class="sheet-p">Open Account and choose Delete account. Your email, password record and saved copy are erased from the server at once. What is saved on your own device stays there until you clear it.</p>' +
        '<h3 class="acct-h">Age</h3><p class="sheet-p">Accounts are for people aged 13 or older. If you are younger, a parent or guardian needs to create the account for you. The guide itself needs no account at any age.</p>' +
        '<div class="tama-row">' + action('acct-view', 'Back', 'bookmark', 'data-view="home"') + '</div>'
      ); // prettier-ignore
    if (view === 'choose')
      return (
        '<p class="sheet-p">You are signed in. This device already has saved progress, and so does your account. Where they differ, which should be kept?</p>' +
        '<div class="acct-choice">' +
        action(
          'acct-settle',
          "<b>Use my account's progress</b><span>This device takes what is in your account. Right for a device you have not used much.</span>",
          'choice-card',
          'data-winner="account"',
        ) +
        action(
          'acct-settle',
          "<b>Keep this device's progress</b><span>Your account takes what is on this device. Right if this is where you have been playing.</span>",
          'choice-card',
          'data-winner="device"',
        ) +
        '</div><p class="note">Not sure? Close this, download a backup from My Tama first, then sign in again. Nothing is changed until you choose.</p>' +
        message()
      );
    if (view === 'signup')
      return (
        '<form data-acct="signup" class="acct-form" novalidate><p class="sheet-p">An account keeps your progress safe and brings it to your other phones and computers.</p>' +
        emailField() +
        passField('acct-pass', 'Password (8 characters or more)', 'new-password') +
        '<label class="acct-check"><input type="checkbox" id="acct-age" required><span>I am 13 or older, or a parent or guardian is creating this account for me.</span></label>' +
        '<div class="tama-row"><button type="submit" class="primary">Create account</button>' + action('acct-view', 'I have an account', 'bookmark', 'data-view="login"') + '</div>' +
        message() + '<p class="acct-small">' + privacyLink + '</p></form>'
      ); // prettier-ignore
    if (view === 'login')
      return (
        '<form data-acct="login" class="acct-form" novalidate>' +
        emailField() +
        passField('acct-pass', 'Password', 'current-password') +
        '<div class="tama-row"><button type="submit" class="primary">Sign in</button>' + action('acct-view', 'Create an account', 'bookmark', 'data-view="signup"') + '</div>' +
        message() + '<p class="acct-small"><button type="button" class="text-link" data-action="acct-view" data-view="forgot">Forgot your password?</button></p></form>'
      ); // prettier-ignore
    if (view === 'forgot')
      return resetOn
        ? '<form data-acct="forgot" class="acct-form" novalidate><p class="sheet-p">Enter the email address of your account. If it has one, a link to choose a new password is sent there. The link works for an hour.</p>' +
            emailField() +
            '<div class="tama-row"><button type="submit" class="primary">Send the link</button>' + action('acct-view', 'Back', 'bookmark', 'data-view="login"') + '</div>' + message() + '</form>' // prettier-ignore
        : '<p class="sheet-p">Resetting a password by email is not switched on yet, so a forgotten password cannot be recovered for now.</p><p class="sheet-p">Your progress on this device is not affected: it stays saved here, and you can still download a backup from My Tama.</p><div class="tama-row">' +
            action('acct-view', 'Back', 'bookmark', 'data-view="login"') +
            '</div>';
    if (view === 'reset')
      return (
        '<form data-acct="reset" class="acct-form" novalidate><p class="sheet-p">Choose a new password for your account. Every device is signed out, and this one is signed in again.</p>' +
        emailField() +
        passField('acct-pass', 'New password (8 characters or more)', 'new-password') +
        '<div class="tama-row"><button type="submit" class="primary">Save the new password</button></div>' + message() + '</form>'
      ); // prettier-ignore
    if (view === 'password')
      return (
        '<form data-acct="password" class="acct-form" novalidate><input type="email" autocomplete="username" value="' + esc(meta.email) + '" hidden>' +
        passField('acct-old', 'Current password', 'current-password') +
        passField('acct-pass', 'New password (8 characters or more)', 'new-password') +
        '<p class="note">Your other devices are signed out and need the new password.</p>' +
        '<div class="tama-row"><button type="submit" class="primary">Change password</button>' + action('acct-view', 'Back', 'bookmark', 'data-view="home"') + '</div>' + message() + '</form>'
      ); // prettier-ignore
    if (view === 'delete')
      return (
        '<form data-acct="delete" class="acct-form" novalidate><p class="sheet-p"><b>Delete the account ' + esc(meta.email) + '?</b> Your email, password record and the saved copy of your progress are erased from the server at once. This cannot be undone.</p><p class="sheet-p">What is saved on this device stays here.</p><input type="email" autocomplete="username" value="' + esc(meta.email) + '" hidden>' +
        passField('acct-pass', 'Your password, to confirm', 'current-password') +
        '<div class="tama-row"><button type="submit" class="primary acct-danger">Delete my account</button>' + action('acct-view', 'Keep it', 'bookmark', 'data-view="home"') + '</div>' + message() + '</form>'
      ); // prettier-ignore
    if (meta.email)
      return (
        '<p class="acct-who">Signed in as <b>' + esc(meta.email) + '</b></p><p class="sheet-p" id="acct-ago">' + esc(ago()) + '</p>' +
        '<p class="sheet-p">Your tracker, collection, scores, simulator saves and settings are saved to your account as you go. Sign in on another device to find them there.</p>' +
        '<div class="tama-row">' + action('acct-sync', 'Save now', 'primary') + action('acct-out', 'Sign out', 'bookmark') + '</div>' +
        message() +
        '<div class="tama-row acct-more">' + action('acct-view', 'Change password', 'bookmark', 'data-view="password"') + action('acct-view', 'Delete account', 'bookmark', 'data-view="delete"') + '</div><p class="acct-small">' + privacyLink + '</p>'
      ); // prettier-ignore
    return (
      '<p class="sheet-p">Everything you save in the guide lives on this device. With a free account it is also kept safe on the server and follows you to your other phones and computers: your tracker and history, collection, game scores, simulator saves and settings.</p>' +
      '<div class="tama-row">' + action('acct-view', 'Create an account', 'primary', 'data-view="signup"') + action('acct-view', 'Sign in', 'bookmark', 'data-view="login"') + '</div>' +
      message() + '<p class="acct-small">The guide works without an account too. ' + privacyLink + '</p>'
    ); // prettier-ignore
  }
  const TITLES = {
    privacy: 'Accounts and privacy',
    choose: 'Which progress to keep',
    signup: 'Create an account',
    login: 'Sign in',
    forgot: 'Forgot your password',
    reset: 'Choose a new password',
    password: 'Change password',
    delete: 'Delete account',
  };
  let shown = false;
  function open(next) {
    if (next) view = next;
    if (!meta.email && ['password', 'delete', 'choose'].includes(view)) view = 'home';
    shown = true;
    showSheet(TITLES[view] || 'Account', '<div class="acct" data-acct-root>' + body() + '</div>');
    const first = sheetBody.querySelector('.acct input:not([hidden]):not([type=checkbox])');
    if (first && !first.value) first.focus({ preventScroll: true });
  }
  // Redraw if the account sheet is the one on screen.
  function paint() {
    document.querySelectorAll('[data-acct-line]').forEach((el) => (el.innerHTML = line()));
    document.querySelectorAll('.tama-privacy').forEach((el) => (el.textContent = meta.email ? 'Saved on this device and in your account.' : 'Saved on this device only.'));
    if (shown && typeof sheet !== 'undefined' && sheet.open && sheetBody.querySelector('[data-acct-root]')) open();
  }
  function say(text) {
    note = text;
    const box = document.getElementById('acct-msg');
    if (box) box.innerHTML = text ? '<p class="note">' + esc(text) + '</p>' : '';
  }
  // The short line shown in My Tama.
  const line = () =>
    meta.email ? 'Signed in as <b>' + esc(meta.email) + '</b>. Your progress is saved to your account.' : 'Keep your progress on every device with a free account.';

  async function submit(form) {
    const kind = form.dataset.acct,
      val = (id) => (form.querySelector('#' + id) || {}).value || '',
      email = tidyEmail(val('acct-email')) || meta.email,
      pass = val('acct-pass');
    if (form.dataset.busy) return;
    if (['signup', 'login', 'forgot', 'reset'].includes(kind) && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return say('That does not look like an email address.');
    if (kind !== 'forgot' && kind !== 'login' && pass.length < 8) return say('A password needs 8 characters or more.');
    if (kind === 'signup' && !form.querySelector('#acct-age').checked) return say('Please tick the box about your age first.');
    if (navigator.onLine === false) return say('You seem to be offline. This needs an internet connection.');
    if (!(window.crypto && crypto.subtle)) return say('This browser cannot do the secure sign-in. Try an up-to-date browser.');
    form.dataset.busy = '1';
    say(kind === 'forgot' ? 'Sending…' : 'One moment…');
    try {
      if (kind === 'signup') await signUp(email, pass, true);
      else if (kind === 'login') await signIn(email, pass);
      else if (kind === 'forgot') {
        await api('/reset/request', { email });
        note = 'If ' + email + ' has an account, a link is on its way. It works for an hour. Check your junk folder too.';
        view = 'login';
      } else if (kind === 'reset') {
        const res = await api('/reset/confirm', { token: resetToken, email, key: await stretch(email, pass) });
        resetToken = '';
        start(res.email);
        meta.offset = res.now - Date.now();
        save();
        const first = await api('/sync', { rev: 0, entries: {} });
        await settle(Object.values(first.entries || {}).some((e) => e && e.v !== null) && !hasProgress() ? 'account' : 'device', first.entries || {});
        note = 'Your new password is saved, and you are signed in.';
      } else if (kind === 'password') {
        await api('/password', { key: await stretch(meta.email, val('acct-old')), newKey: await stretch(meta.email, pass) });
        view = 'home';
        note = 'Password changed.';
      } else if (kind === 'delete') {
        await api('/delete', { key: await stretch(meta.email, pass) });
        signedOut('Your account was deleted. What is saved on this device is still here.');
      }
      open();
    } catch (err) {
      delete form.dataset.busy;
      say(navigator.onLine === false ? 'You seem to be offline. This needs an internet connection.' : err.message);
    }
  }
  function click(a) {
    const d = a.dataset;
    if (d.action === 'acct-open') {
      view = 'home';
      note = '';
      open();
      api('/me')
        .then((me) => {
          resetOn = Boolean(me.reset);
          if (meta.email && me.email !== meta.email) {
            signedOut(me.email ? '' : 'You were signed out. Sign in again to keep saving to your account. Nothing on this device was lost.');
            paint();
          }
        })
        .catch(() => {});
    } else if (d.action === 'acct-view') {
      note = '';
      open(d.view);
    } else if (d.action === 'acct-show') {
      const input = document.getElementById(d.for),
        on = input.type === 'password';
      input.type = on ? 'text' : 'password';
      a.textContent = on ? 'Hide' : 'Show';
      a.setAttribute('aria-pressed', String(on));
    } else if (d.action === 'acct-sync') {
      say('Saving…');
      sync().then(() => {
        if (!note) say('Saved.');
      });
    } else if (d.action === 'acct-out') {
      scan();
      (dirty.size ? sync() : Promise.resolve())
        .then(() => api('/logout', {}))
        .catch(() => {})
        .then(() => {
          signedOut('Signed out. Your progress stays on this device.');
          open();
        });
    } else if (d.action === 'acct-settle' && choice) {
      say('One moment…');
      settle(d.winner, choice.entries).then(() => open());
    } else if (d.action === 'acct-load') load();
    else if (d.action === 'acct-later') hideBanner();
  }

  /* ---- start ---- */
  document.addEventListener('submit', (e) => {
    if (e.target.matches && e.target.matches('form[data-acct]')) {
      e.preventDefault();
      submit(e.target);
    }
  });
  const touch = () => (touched = true);
  document.addEventListener('pointerdown', touch, { once: true, passive: true });
  document.addEventListener('keydown', touch, { once: true });
  // #account opens the sheet; #account/reset/<token> is the link from a reset email.
  function route() {
    const m = /^#account(?:\/reset\/([A-Za-z0-9_-]{20,100}))?$/.exec(location.hash);
    if (!m) return;
    if (m[1]) {
      resetToken = m[1];
      history.replaceState(null, '', location.pathname + location.search + '#account'); // keep the token out of the address bar
      note = '';
      open('reset');
    } else click({ dataset: { action: 'acct-open' } });
  }
  window.addEventListener('hashchange', route);
  adopt();
  if (meta.email) sync();
  let lastLook = Date.now();
  setInterval(() => {
    if (!meta.email || document.hidden) return;
    scan();
    const since = Date.now() - Math.max(meta.last, lastLook);
    if ((dirty.size && since > 60000) || since > 180000) {
      lastLook = Date.now();
      sync();
    }
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!meta.email) return;
    if (document.hidden) {
      // Leaving: send what changed. keepalive lets a small request finish even if the page closes.
      scan();
      if (!dirty.size || busy) return;
      const sent = {};
      for (const k of dirty) sent[k] = { v: store.get(k), t: meta.seen[k].t };
      const text = JSON.stringify({ rev: meta.rev, entries: sent });
      fetch('/api/account/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: text.length < 60000 }).catch(() => {});
    } else sync(); // back again: fetch what other devices saved meanwhile (and confirm what was sent on leaving)
  });
  setTimeout(route, 0);

  return { click, open, line, signedIn: () => Boolean(meta.email), debug: { get meta() { return meta; }, get pending() { return pending; }, dirty, sync, scan, load } }; // prettier-ignore
})();
