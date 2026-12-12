/* Tama Atlas accounts (optional). An account keeps a copy of the saved guide progress on the server so it
   follows the visitor to their other devices. The server side is worker/account.js.

   What travels: the storage keys in BACKUP_KEYS (tracker.js), the same ones a backup file carries.
   What does not: a loaded simulator sprite pack, and this file's own notes below.

   How syncing works. For each key this device remembers a fingerprint of the value it last saw and when that
   value last changed ("seen"). A look every few seconds stamps keys whose value changed and the server time it
   was based on. If another device has changed that key since, the server keeps both versions for the visitor
   to choose from. When this device is behind, the server sends the whole map back.
   Newer values from another device are NOT written into the running page (the page holds older copies in
   memory and would write them straight back). They wait in "pending" until a safe moment, then are handed to
   account-boot.js through storage and the page reloads, starting from them.

   Only a page somebody is using saves. Pages write to storage by themselves: an open simulator saves every few
   seconds, and once more as the page is put aside. If that counted as new, a phone picked up again would save
   its old game over what the tablet did in between. So a change is stamped as new only while the page is in
   use: the visitor has touched it within the last minute, and the page is "awake", meaning that since they
   came back to it (the page opened, became visible again, or was left alone for a minute) it has first asked
   the account what is newer. If something is, it is loaded before anything on this page counts.

   Nothing is exchanged before it is known which side wins. Signing in on a device that has progress of its own,
   where the account's differs, sets "hold" until the visitor has chosen; while it is set nothing is sent and
   nothing is taken. A page that opens with "hold" still set (the choice was left open) signs out again.

   The password never leaves the device: it is stretched here first (PBKDF2-SHA-256, 600,000 rounds, salted with
   the email) and only that result is sent. */
const account = (() => {
  const META = 'paradise-account-v1', // this device's notes: who is signed in, what was last seen. Never synced.
    INCOMING = 'paradise-account-incoming',
    APPLIED = 'paradise-account-applied',
    ASKED = 'paradise-account-asked', // "this browser asked the server and was not signed in" (see recover)
    ROUNDS = 600000,
    IDLE = 60000, // a page nobody has touched for this long is at rest: it stops saving, and can start again unasked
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
  // Two more notes appear only when needed: "hold" (signed in, but which side wins is not settled yet) and
  // "was" (signed out by the server; the notes still describe that account, see lapsed).
  const blank = () => ({ email: '', rev: 0, seen: {}, dirty: [], offset: 0, last: 0 });
  let meta = blank();
  try {
    meta = Object.assign(blank(), JSON.parse(store.get(META) || '{}'));
  } catch {
    meta = blank();
  }
  const dirty = new Set(meta.dirty),
    born = Date.now(); // when this page started
  let pending = null, // newer entries from the server, waiting to be loaded
    running = null, // the exchange with the server that is on its way, if any
    lastTouch = 0, // when the visitor last did anything on this page (0: not yet)
    awake = false, // the visitor is here, and the page has caught up with the account since they came (see the top)
    waking = false,
    leaving = false, // the page is starting again to load newer progress: nothing more is stamped or sent from it
    note = '', // the last thing worth telling the visitor in the sheet
    resetOn = false,
    view = 'home',
    typed = '', // the email address typed in one form, ready in the next (sign in, create, forgot)
    sentTo = '', // where a reset email was just asked for, and who sends it
    sentFrom = '',
    resetToken = '',
    resetEmail = '', // the account a reset link belongs to, once the server has said so
    resetState = '', // '' (the form), 'checking' (asking the server about the link) or 'gone' (the link no longer works)
    choice = null, // { entries } while asking which side wins after signing in
    conflictChoices = {},
    conflictSnapshot = {};

  // What an account carries: everything a backup file does, except the light or dark theme, which belongs to the device.
  const keys = () => (typeof BACKUP_KEYS !== 'undefined' ? BACKUP_KEYS.filter((k) => k !== 'paradise-theme') : []);
  const now = () => Date.now() + (meta.offset || 0);
  const live = () => Boolean(meta.email) && !meta.hold; // signed in, and saving to the account
  const resting = () => !lastTouch || Date.now() - lastTouch > IDLE; // nobody has touched this page for a minute
  const using = () => awake && !resting() && !leaving;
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
  // Stamp every key whose value changed since the last look. Only while the page is in use: what a page writes by
  // itself while nobody is there is not news (see the top). stampAll gives every key the same time, whatever the page is doing.
  function scan(stampAll) {
    if (stampAll === undefined && !using()) return false;
    let changed = false;
    for (const k of keys()) {
      const m = mark(store.get(k)),
        s = meta.seen[k];
      if (!s && m === 'none') continue;
      if (!s || s.h !== m || stampAll !== undefined) {
        // A later change always gets a later time, even if the server's clock was read differently in between: the
        // server tells this browser's changes apart by their times.
        const t = stampAll !== undefined ? stampAll : Math.max(now(), s ? s.t + 1 : 0);
        meta.seen[k] = { h: m, t, b: dirty.has(k) ? (s.b ?? s.t) : s ? s.t : null };
        dirty.add(k);
        changed = true;
      }
    }
    if (changed) save();
    return changed;
  }

  const UNREACHED = 'The server could not be reached just now. Try again in a moment.';
  async function api(path, body) {
    // A request that hangs is given up after 20 seconds, so that one bad connection cannot stop all later saving.
    const stop = typeof AbortController === 'undefined' ? null : new AbortController(),
      timer = stop && setTimeout(() => stop.abort(), 20000),
      how = body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    let res, data;
    try {
      res = await fetch('/api/account' + path, stop ? Object.assign(how, { signal: stop.signal }) : how);
      data = await res.json().catch(() => null);
    } catch {
      throw new Error(UNREACHED);
    } finally {
      clearTimeout(timer);
    }
    const invalid = 'The server did not answer properly. Try again in a minute.';
    if (!res.ok) throw Object.assign(new Error(data?.error || invalid), { status: res.status });
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(invalid);
    if (path === '/logout' && data.ok !== true) throw new Error(invalid);
    // A preview or sign-in portal can return its own page with HTTP 200. Only a sync reply can acknowledge edits.
    if (path === '/sync' && (!Number.isSafeInteger(data.rev) || data.rev < 0 || !Number.isSafeInteger(data.now) ||
        (data.entries !== undefined && (!data.entries || typeof data.entries !== 'object' || Array.isArray(data.entries))))) throw new Error(invalid);
    return data;
  }
  async function stretch(email, password) {
    const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('tama-atlas-account-v1:' + email), iterations: ROUNDS }, base, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const tidyEmail = (v) => String(v || '').trim().toLowerCase(); // prettier-ignore
  /* Slips in the part after the @ are common and costly: a mistyped address can never receive a reset link. So an
     address whose domain is a near miss of a well-known one gets a suggestion (gmial.com, hotmail.con, outlok.com,
     icloud.co, gmail with no ending). Only suggested, never changed by itself. Each provider with a single address
     (gmail.com, icloud.com …) is also suggested for a wrong ending; providers with addresses in many countries
     (hotmail, yahoo, live …) are not, since hotmail.fr and the like are real. */
  const MAIL_ONE = 'gmail.com googlemail.com icloud.com me.com mac.com ymail.com comcast.net verizon.net att.net sbcglobal.net bellsouth.net cox.net charter.net earthlink.net optonline.net msn.com aim.com'.split(' '); // prettier-ignore
  const MAIL_MANY = ('yahoo.com hotmail.com outlook.com live.com aol.com mail.com email.com gmx.com gmx.net gmx.de web.de zoho.com yandex.com yandex.ru mail.ru protonmail.com protonmail.ch proton.me pm.me ' +
    'hotmail.co.uk hotmail.fr hotmail.de hotmail.it hotmail.es hotmail.ca live.co.uk live.fr live.de live.nl live.ca live.com.au outlook.fr outlook.de outlook.es ' +
    'outlook.it outlook.co.uk yahoo.co.uk yahoo.fr yahoo.de yahoo.es yahoo.it yahoo.ca yahoo.com.au yahoo.co.jp yahoo.co.in yahoo.com.br aol.co.uk aol.de ' +
    'orange.fr free.fr laposte.net libero.it btinternet.com sky.com virginmedia.com shaw.ca rogers.com bigpond.com qq.com 163.com naver.com').split(' '); // prettier-ignore
  const MAIL_KNOWN = new Set([...MAIL_ONE, ...MAIL_MANY]);
  // How many single-letter changes (a letter added, dropped, changed, or two swapped) turn one word into the other.
  function slips(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    return d[a.length][b.length];
  }
  function suggestEmail(value) {
    const text = String(value || '').trim(),
      at = text.lastIndexOf('@');
    if (at < 1) return '';
    const domain = text.slice(at + 1).toLowerCase();
    if (!domain || MAIL_KNOWN.has(domain) || /[^a-z0-9.-]/.test(domain)) return '';
    const dot = domain.indexOf('.'),
      name = dot < 0 ? domain : domain.slice(0, dot),
      end = dot < 0 ? '' : domain.slice(dot + 1);
    const comSlip = /^(con|cmo|ocm|vom|xom|cpm|clm|cim|comm|coom|cm|om|co)$/.test(end), // a slip for .com next to a well-known name
      badEnd = /^(con|cmo|ocm|vom|xom|cpm|clm|cim|comm|coom)$/.test(end); // and endings that are never real (.co, .cm and .om are)
    let best = '',
      score = 9;
    for (const known of MAIL_KNOWN) {
      const kdot = known.indexOf('.'),
        kname = known.slice(0, kdot),
        kend = known.slice(kdot + 1);
      let d;
      if (end === kend || (kend === 'com' && (comSlip || !end)))
        d = slips(name, kname); // a slip in the name, or none at all
      else if (name === kname && MAIL_ONE.includes(known))
        d = 1; // gmail.net, icloud.org …: that provider has one address only
      else continue;
      const allowed = kname.length >= 6 ? 2 : kname.length >= 4 ? 1 : 0;
      if ((d <= allowed || (d === 0 && end !== kend)) && d < score) {
        best = known;
        score = d;
      }
    }
    if (!best && badEnd && name.length > 1) best = name + '.com'; // shop.con, and the like
    return best && best !== domain ? text.slice(0, at + 1) + best : '';
  }

  /* ---- syncing ---- */
  const isChoice = (entry) => Boolean(entry) && Array.isArray(entry.versions) && entry.versions.length > 1;
  // Take in the server's map. Values newer than this device's wait in "pending". True when some are waiting.
  function receive(map) {
    const newer = {};
    for (const [k, e] of Object.entries(map)) {
      if (!keys().includes(k) || !e || typeof e.t !== 'number') continue;
      if (isChoice(e)) {
        newer[k] = e;
        continue;
      }
      // No longer two versions: chosen on another device, or settled by the server. Nothing left to ask.
      if (pending && isChoice(pending[k])) delete pending[k];
      const s = meta.seen[k];
      // The account holds exactly what this device last counted as its own (sent as the page was put aside, say).
      // Nothing to load: what the page has written by itself since carries on from it.
      if (s && mark(e.v) === s.h) {
        s.t = e.t;
        s.b = e.t;
        continue;
      }
      if (s && e.t <= s.t) continue;
      newer[k] = e;
    }
    if (pending && !Object.keys(pending).length) pending = null;
    if (!Object.keys(newer).length) return false;
    pending = Object.assign(pending || {}, newer);
    return true;
  }
  const hasConflicts = (entries) => Object.values(entries || {}).some(isChoice);
  // The choices waiting, as one line: which saved parts, and which versions of each. "Later" puts off exactly these.
  const choiceMark = () =>
    Object.entries(pending || {})
      .filter(([, e]) => isChoice(e))
      .map(([k, e]) => k + ':' + e.versions.map((version) => version.t).join(','))
      .sort()
      .join('|');
  let later = '';
  try {
    later = sessionStorage.getItem('ta-account-later') || '';
  } catch {
    /* fine */
  }
  // Send what changed and take in what is newer. One exchange at a time: a second call gets the one on its way.
  function sync() {
    if (!live()) return Promise.resolve();
    if (!running)
      running = exchange().finally(() => {
        running = null;
        paint();
      });
    return running;
  }
  async function exchange() {
    try {
      scan();
      const sent = {};
      for (const k of dirty) sent[k] = { v: store.get(k), t: meta.seen[k].t, base: meta.seen[k].b ?? null };
      const res = await api('/sync', { rev: meta.rev, entries: sent });
      for (const k of Object.keys(sent)) {
        const s = meta.seen[k],
          back = res.entries && res.entries[k],
          taken = !res.entries || Boolean(back && !isChoice(back) && back.v === sent[k].v && back.t === sent[k].t);
        if (!s) continue;
        if (s.t === sent[k].t) {
          dirty.delete(k);
          if (!res.entries) s.b = sent[k].t;
        } else if (taken) s.b = sent[k].t; // changed again on the way: that change carries on from the one just taken
      }
      meta.offset = res.now - Date.now();
      meta.last = Date.now();
      // The server returns a complete map whenever this device is behind or a conflict is waiting.
      const waiting = res.entries ? receive(res.entries) : Boolean(pending);
      if (!waiting || hasConflicts(pending)) meta.rev = res.rev;
      save();
      note = '';
      if (waiting) offer();
      else if (!pending) hideBanner();
    } catch (err) {
      if (err.status === 401) lapsed();
      else if (!err.status && navigator.onLine === false) note = 'Offline. Your progress is safe on this device and will be sent when you are back online.';
      else note = err.message === UNREACHED ? 'The server could not be reached just now. Your progress is safe on this device and will be sent again.' : err.message;
    }
  }
  // Hand the waiting values to account-boot.js and start the page again from them.
  function load() {
    if (!pending) return;
    scan(); // a change made in the last few seconds still counts
    const incoming = {},
      conflicts = {};
    for (const [k, e] of Object.entries(pending)) {
      if (Array.isArray(e.versions) && e.versions.length > 1) conflicts[k] = e;
      else if (!meta.seen[k] || e.t > meta.seen[k].t) incoming[k] = e;
    }
    pending = Object.keys(conflicts).length ? conflicts : null;
    if (!Object.keys(incoming).length) {
      if (pending) offer();
      else hideBanner();
      return;
    }
    if (!store.set(INCOMING, JSON.stringify(incoming))) return;
    const [count, last] = restarts();
    try {
      sessionStorage.setItem('ta-account-reload', (Date.now() - last < 20000 ? count + 1 : 1) + ':' + Date.now());
    } catch {
      /* fine */
    }
    leaving = true; // a page that is going away reports itself hidden, and must not save on the way out
    location.reload();
  }
  // How many times in a row this tab has started again to load progress, and when it last did.
  function restarts() {
    try {
      const [count, last] = (sessionStorage.getItem('ta-account-reload') || '').split(':').map(Number);
      return count > 0 && last > 0 ? [count, last] : [0, 0];
    } catch {
      return [0, 0];
    }
  }
  // Newer progress is waiting. If the page is not in use (it has just opened, the visitor has just come back to
  // it, or it has been left alone for a minute), load it at once: an open simulator comes back by its address.
  // If somebody is in the middle of something, ask instead; every later exchange asks again, so it loads once
  // the page is left alone. A guard against starting again in a loop: after three in quick succession, ask too.
  // Two different devices that both changed the same saved part, each without the other's change, are the one case
  // that is asked about: the server keeps a device's own saves in line, however they cross on the way. A choice put
  // off with Later is not asked about again until another version arrives; it stays under Account meanwhile.
  function offer() {
    const [count, last] = restarts();
    const entries = Object.values(pending || {}),
      conflict = entries.some(isChoice),
      newer = entries.some((entry) => !isChoice(entry)),
      quiet = !using() && !(count >= 3 && Date.now() - last < 20000);
    if (quiet && newer) return load(); // a waiting choice stays waiting: load keeps it
    const ask = conflict && choiceMark() !== later;
    if (!ask && !newer) return hideBanner();
    let bar = document.getElementById('acct-banner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'acct-banner';
      bar.className = 'acct-banner';
      bar.setAttribute('role', 'status');
      document.body.appendChild(bar);
    }
    const html = ask
      ? '<span>Two devices changed the same saved progress. Choose which version to keep.</span>' + action('acct-conflict-review', 'Review choices', 'primary') + action('acct-later', 'Later', 'bookmark')
      : '<span>Newer progress from your account is ready.</span>' + action('acct-load', 'Load it', 'primary') + action('acct-later', 'Later', 'bookmark');
    // Only when it changes: a tap on the bar first asks the account what is new (see wake), and buttons drawn afresh
    // under the finger would lose the tap.
    if (bar.dataset.kind !== (ask ? 'choice' : 'newer') || !bar.firstChild) bar.innerHTML = html;
    bar.dataset.kind = ask ? 'choice' : 'newer';
    bar.hidden = false;
  }
  // Later: the bar goes. For a choice, the visitor is not asked again about these same versions.
  function putOff(choice) {
    const bar = document.getElementById('acct-banner');
    if (choice || (bar && !bar.hidden && bar.dataset.kind === 'choice')) {
      later = choiceMark();
      try {
        sessionStorage.setItem('ta-account-later', later);
      } catch {
        /* fine */
      }
    }
    hideBanner();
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
        meta.seen[k] = { h: mark(store.get(k)), t, b: t };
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
  // Whether the account's address is confirmed, as the server last said (undefined: not known here).
  const learn = (res) => {
    if (typeof res.confirmed === 'boolean') meta.confirmed = res.confirmed;
  };
  async function signUp(email, password, ageOk) {
    const res = await api('/signup', { email, key: await stretch(email, password), ageOk });
    start(res.email);
    learn(res);
    meta.offset = res.now - Date.now();
    scan(now()); // everything on this device goes up
    await sync();
    view = 'home';
    if (dirty.size) {
      note = 'Your account is ready. ' + (note || 'Changes on this device are waiting to be saved to your account.');
      return;
    }
    // With mail on, the box under the address asks to confirm it; without, at least ask for a look at it.
    note = res.mailed
      ? 'Your account is ready, and your progress on this device is saved to it.'
      : 'Your account is ready, and your progress on this device is saved to it. Check that the address above is right: a link for a forgotten password goes there.';
  }
  async function signIn(email, password) {
    const res = await api('/login', { email, key: await stretch(email, password) });
    if (!meta.email && meta.was === res.email) {
      // Back in the account this device was signed out of (see lapsed). Its notes are still right, so it simply
      // carries on: what changed here meanwhile goes up, what changed elsewhere comes down.
      delete meta.was;
      meta.email = res.email;
      learn(res);
      meta.offset = res.now - Date.now();
      save();
      view = 'home';
      note = 'Signed in.';
      await sync();
      if (pending) load();
      return;
    }
    begin(res);
    await decideOrLeave();
  }
  // Signed in on the server, but nothing is exchanged yet (see "hold" at the top).
  function begin(res) {
    start(res.email);
    learn(res);
    meta.hold = true;
    meta.offset = res.now - Date.now();
    save();
  }
  // Does this device hold progress that the account holds differently? Settings do not count.
  const differs = (entries) =>
    keys().some((k) => {
      const mine = store.get(k),
        theirs = entries[k];
      return !LIGHT_KEYS.includes(k) && mine !== null && Boolean(theirs) && theirs.v !== mine;
    });
  // Look at what the account holds. If this device's progress differs from it, the visitor decides which to keep.
  // If not, nothing can be lost: each side simply receives what only the other one has.
  async function decide() {
    const first = await api('/sync', { rev: 0, entries: {} });
    const entries = first.entries || {};
    if (differs(entries)) {
      choice = { entries };
      view = 'choose';
      note = '';
      return;
    }
    await settle(Object.values(entries).some((e) => e && e.v !== null) ? 'account' : 'device', entries);
  }
  // If the account cannot be looked at just now, sign out again rather than stay half signed in.
  async function decideOrLeave() {
    try {
      await decide();
    } catch (err) {
      const shown = view;
      api('/logout', {}).catch(() => {});
      signedOut('');
      view = shown;
      throw err;
    }
  }
  // After signing in: 'account' means the account's values win over this device's; 'device' the other way round.
  async function settle(winner, entries) {
    choice = null;
    if (winner === 'device') {
      for (const k of keys()) {
        const entry = entries[k];
        if (entry && typeof entry.t === 'number') meta.seen[k] = { h: mark(store.get(k)), t: entry.t, b: entry.t };
      }
    }
    scan(winner === 'account' ? 1 : now());
    receive(entries);
    delete meta.hold;
    save();
    view = 'home';
    note = 'Signed in.';
    if (pending && winner === 'account') return load();
    await sync();
  }
  // The server no longer knows this sign-in: the password was changed or reset on another device, or the sign-in
  // ran out. This device's notes about what it last saw are kept under "was", so that signing in to the same
  // account again carries on from them instead of asking which side to keep.
  function lapsed() {
    const email = meta.email;
    if (!live()) return signedOut('You were signed out. Sign in again when you are ready. Nothing was changed.');
    meta.was = email;
    meta.email = '';
    pending = null;
    save();
    hideBanner();
    note = 'You were signed out of ' + email + '. Sign in again to keep saving to your account. Nothing on this device was lost.';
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

  async function resolveConflicts() {
    if (running) await running;
    const resolve = {};
    for (const [key, entry] of Object.entries(pending || {})) {
      if (!Array.isArray(entry.versions) || entry.versions.length < 2) continue;
      if (JSON.stringify(entry.versions) !== conflictSnapshot[key]) {
        note = 'Another device saved a version while you were choosing. Review the updated choices.';
        return open('conflict');
      }
      const version = entry.versions.find((candidate) => candidate.v === conflictChoices[key]) || entry.versions[0];
      resolve[key] = version.v;
    }
    if (!Object.keys(resolve).length) return open('home');
    const task = (async () => {
      const previous = Object.assign({}, pending || {});
      for (const key of Object.keys(resolve)) delete pending[key];
      if (!Object.keys(pending).length) pending = null;
      say('Saving your choices…');
      try {
        const res = await api('/sync', { rev: meta.rev, entries: {}, resolve });
        meta.offset = res.now - Date.now();
        meta.last = Date.now();
        if (res.entries) receive(res.entries);
        if (!pending || hasConflicts(pending)) meta.rev = res.rev;
        save();
        const stillConflicted = hasConflicts(pending);
        note = stillConflicted ? 'Another device saved a version while you were choosing. Review the updated choices.' : 'Your choices are saved.';
        view = stillConflicted ? 'conflict' : 'home';
        if (stillConflicted) open('conflict');
        else if (pending) load();
        else {
          hideBanner();
          open();
        }
      } catch (err) {
        pending = Object.assign(pending || {}, previous);
        say(err.message);
      }
    })();
    running = task.finally(() => {
      running = null;
      paint();
    });
    return running;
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
  function conflictBody() {
    const entries = Object.entries(pending || {}).filter(([, entry]) => Array.isArray(entry.versions) && entry.versions.length > 1);
    if (!entries.length) return '<p class="sheet-p">There are no saved-progress conflicts to review.</p>';
    conflictChoices = {};
    conflictSnapshot = {};
    return (
      '<p class="sheet-p">Both versions are safe. Choose which one to keep for each saved part. Your choice is saved to your account and this device.</p>' +
      entries
        .map(([key, entry]) => {
          const current = store.get(key),
            versions = entry.versions,
            // The server marks the version this browser saved. Without that mark (an older reply), the one that matches
            // what is on this device stands for it.
            marked = versions.some((version) => version.mine),
            own = (version) => (marked ? version.mine : version.v === current),
            selected = Math.max(0, Object.hasOwn(conflictChoices, key) ? versions.findIndex((version) => version.v === conflictChoices[key]) : versions.findIndex(own));
          conflictChoices[key] = versions[selected].v;
          conflictSnapshot[key] = JSON.stringify(versions);
          const label = key.replace(/^paradise-/, '').replace(/-v\d+$/, '').replace(/-/g, ' ');
          return (
            '<label class="acct-field acct-conflict" for="acct-conflict-' +
            esc(key) +
            '"><span>' +
            esc(label) +
            '</span><select id="acct-conflict-' +
            esc(key) +
            '" data-conflict-key="' +
            esc(key) +
            '">' +
            versions
              .map((version, index) => {
                const source = own(version) ? 'This device' : marked ? 'Another device' : index === 0 ? 'Account copy' : 'Other saved version';
                return '<option value="' + index + '"' + (index === selected ? ' selected' : '') + '>' + esc(source + ' · ' + new Date(version.t).toLocaleString()) + '</option>';
              })
              .join('') +
            '</select></label>'
          );
        })
        .join('') +
      '<div class="tama-row"><button type="button" class="primary" data-action="acct-conflict-resolve">Keep selected versions</button>' +
      action('acct-later', 'Later', 'bookmark') +
      '</div><div id="acct-msg" class="acct-msg" role="status">' +
      (note ? '<p class="note">' + esc(note) + '</p>' : '') +
      '</div>'
    );
  }
  // "username" on the sign-in form lets a password manager offer the saved account; "email" elsewhere offers the
  // visitor's own address.
  const emailField = (value = '', auto = 'email', label = 'Email') =>
    field('acct-email', label, 'email', auto, 'inputmode="email" autocapitalize="none" spellcheck="false" maxlength="254" value="' + esc(value) + '"') +
    '<p class="acct-hint" id="acct-email-hint" aria-live="polite"></p>';
  // A password box with a Show button. "both" lists the boxes that button shows and hides together.
  const passField = (id, label, auto, both = id) =>
    '<div class="acct-pass">' +
    field(id, label, 'password', auto, 'minlength="8" maxlength="200"' + (auto === 'new-password' ? ' passwordrules="minlength: 8;"' : '')) +
    '<button type="button" class="bookmark acct-show" data-action="acct-show" data-for="' +
    both +
    '" aria-pressed="false">Show</button></div>';
  // A new password is typed twice, so that a slip of the finger is caught before it can lock anyone out. The line
  // under the second box says whether the two match (see compare).
  const newPass = (label, again) =>
    passField('acct-pass', label, 'new-password', 'acct-pass acct-pass2') +
    passField('acct-pass2', again, 'new-password', 'acct-pass acct-pass2') +
    '<p class="acct-hint" id="acct-pass2-hint" aria-live="polite"></p>';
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
  const back = () => (meta.email ? 'home' : 'login'); // where Back leads from the forgotten-password screens
  function body() {
    if (view === 'conflict') return conflictBody();
    if (view === 'privacy')
      return (
        '<p class="sheet-p">Tama Atlas works fully without an account. An account is only for keeping your progress on more than one device.</p>' +
        '<h3 class="acct-h">If you create an account, the site keeps</h3><ul class="acct-list"><li>your email address, and whether and when you confirmed it;</li><li>a scrambled form of your password. Your password itself never leaves your device, and nobody, including the site, can read it back;</li><li>the date you ticked the age box;</li><li>a copy of your saved guide progress: your tracker and history, collection and favourites, travel and planet notes, game scores, redeemed codes, simulator saves and a few settings. With each part it notes when it changed and a short code for the signed-in browser that saved it, made from the sign-in of that browser, so that the saves of one device are never mistaken for those of another.</li></ul>' +
        '<h3 class="acct-h">What it is used for</h3><p class="sheet-p">Signing you in and bringing your progress to your other devices. Nothing else. No advertising, no tracking, nothing sold or shared. The only emails sent are one to confirm your address (when you create the account or change its address, or ask for it again) and a password-reset email when you ask for one.</p>' +
        '<h3 class="acct-h">Stopping password guessing</h3><p class="sheet-p">Tries at signing in, creating an account or resetting a password are counted for up to an hour, together with the internet address (IP address) they came from and the email address that was tried. That stops anyone guessing a password by trying again and again. Counts that have run out are erased the next time someone signs in.</p>' +
        '<h3 class="acct-h">Where it is kept</h3><p class="sheet-p">In a database at Cloudflare, the company that hosts this site. A signed-in browser also keeps one cookie from the guide itself, used only to keep you signed in.</p>' +
        '<h3 class="acct-h">Cloudflare security and analytics</h3><p class="sheet-p">Cloudflare adds a short security script to the pages of the site. When the script runs, Cloudflare can set a cookie called cf_clearance in your browser, with or without a Tama Atlas account. The guide never reads it. Cloudflare also counts page views and measures how fast pages load, without cookies or browser fingerprinting.</p>' +
        '<h3 class="acct-h">Deleting it</h3><p class="sheet-p">Open Account and choose Delete account. Your email, password record and saved copy are erased from the server at once. What is saved on your own device stays there until you clear it.</p>' +
        '<h3 class="acct-h">Who runs it</h3><p class="sheet-p">Tama Atlas is made by a fan, not by Bandai. For anything about your account or your data, or any other question, write to <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>.</p>' +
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
        '</div><p class="note">Not sure? Close this, download a backup from My Tama first, then come back. Nothing is saved to your account or taken from it until you choose.</p>' +
        '<div class="tama-row">' +
        action('acct-out', 'Sign out instead', 'bookmark') +
        '</div>' +
        message()
      );
    if (view === 'signup')
      return (
        '<form data-acct="signup" class="acct-form" novalidate><p class="sheet-p">An account keeps your progress safe and brings it to your other phones and computers.' + (resetOn ? ' One email, to confirm your address, is all it sends.' : '') + '</p>' +
        emailField(typed) +
        newPass('Password (8 characters or more)', 'Type the password again') +
        '<label class="acct-check"><input type="checkbox" id="acct-age" required><span>I am 13 or older, or a parent or guardian is creating this account for me.</span></label>' +
        '<div class="tama-row"><button type="submit" class="primary">Create account</button>' + action('acct-view', 'I have an account', 'bookmark', 'data-view="login"') + '</div>' +
        message() + '<p class="acct-small">' + privacyLink + '</p></form>'
      ); // prettier-ignore
    if (view === 'login')
      return (
        '<form data-acct="login" class="acct-form" novalidate>' +
        emailField(typed || meta.was || '', 'username') +
        passField('acct-pass', 'Password', 'current-password') +
        '<div class="tama-row"><button type="submit" class="primary">Sign in</button>' + action('acct-view', 'Create an account', 'bookmark', 'data-view="signup"') + '</div>' +
        message() + '<p class="acct-small"><button type="button" class="text-link" data-action="acct-view" data-view="forgot">Forgot your password?</button></p></form>'
      ); // prettier-ignore
    if (view === 'forgot')
      return resetOn
        ? '<form data-acct="forgot" class="acct-form" novalidate><p class="sheet-p">Enter the email address of your account. If it has one, a link to choose a new password is sent there. The link works for an hour.</p>' +
            emailField(typed || meta.email || meta.was || '') +
            '<div class="tama-row"><button type="submit" class="primary">Send the link</button>' + action('acct-view', 'Back', 'bookmark', 'data-view="' + back() + '"') + '</div>' + message() + '</form>' // prettier-ignore
        : '<p class="sheet-p">Resetting a password by email is not switched on yet, so a forgotten password cannot be recovered for now.</p><p class="sheet-p">Your progress on this device is not affected: it stays saved here, and you can still download a backup from My Tama.</p><div class="tama-row">' +
            action('acct-view', 'Back', 'bookmark', 'data-view="' + back() + '"') +
            '</div>';
    if (view === 'sent')
      return (
        '<p class="sheet-p">If <b>' + esc(sentTo) + '</b> has an account here, an email with a link to choose a new password is on its way to it. The link works for an hour.</p>' +
        '<p class="sheet-p">It comes from <b>Tama Atlas</b>' + (sentFrom ? ' (' + esc(sentFrom) + ')' : '') + ' and can take a minute or two.</p>' +
        '<p class="sheet-p">Not in your inbox? Look in Junk or Spam. If it is there, move it to your inbox before you tap the link. That also helps the next one arrive in your inbox.</p>' +
        '<div class="tama-row">' + action('acct-view', meta.email ? 'Back' : 'Back to sign in', 'primary', 'data-view="' + back() + '"') + action('acct-again', 'Send it again', 'bookmark') + '</div>' +
        message() + '<p class="acct-small">Sending it again makes the earlier link stop working, so use the newest email.</p>'
      ); // prettier-ignore
    if (view === 'reset') {
      if (resetState === 'checking') return '<p class="sheet-p">Checking the link…</p>';
      if (resetState === 'gone')
        return (
          '<p class="sheet-p">That link does not work any more. A link works for an hour and only once, and asking for another email replaces it.</p>' +
          '<div class="tama-row">' + action('acct-view', 'Send a new link', 'primary', 'data-view="forgot"') + action('acct-view', 'Close', 'bookmark', 'data-view="home"') + '</div>'
        ); // prettier-ignore
      return (
        '<form data-acct="reset" class="acct-form" novalidate>' +
        (resetEmail
          ? '<p class="sheet-p">Choose a new password for <b>' + esc(resetEmail) + '</b>. Every device is signed out, and this one is signed in again.</p><input id="acct-email" type="email" autocomplete="username" value="' + esc(resetEmail) + '" hidden>'
          : '<p class="sheet-p">Choose a new password for your account. Every device is signed out, and this one is signed in again.</p>' + emailField(typed, 'username')) +
        newPass('New password (8 characters or more)', 'Type the new password again') +
        '<div class="tama-row"><button type="submit" class="primary">Save the new password</button></div>' + message() + '</form>'
      ); // prettier-ignore
    }
    if (view === 'password')
      return (
        '<form data-acct="password" class="acct-form" novalidate><input type="email" autocomplete="username" value="' + esc(meta.email) + '" hidden>' +
        passField('acct-old', 'Current password', 'current-password') +
        newPass('New password (8 characters or more)', 'Type the new password again') +
        '<p class="note">Your other devices are signed out and need the new password.</p>' +
        '<div class="tama-row"><button type="submit" class="primary">Change password</button>' + action('acct-view', 'Back', 'bookmark', 'data-view="home"') + '</div>' + message() +
        '<p class="acct-small"><button type="button" class="text-link" data-action="acct-view" data-view="forgot">Forgot your current password?</button></p></form>'
      ); // prettier-ignore
    if (view === 'email')
      return (
        '<form data-acct="email" class="acct-form" novalidate><p class="sheet-p">Your account uses <b>' + esc(meta.email) + '</b>. Type the new address and your password.' + (resetOn ? ' An email goes to the new address to confirm it.' : '') + '</p>' +
        '<input type="email" autocomplete="username" value="' + esc(meta.email) + '" hidden>' +
        emailField(typed && typed !== meta.email ? typed : '', 'email', 'New email address') +
        passField('acct-pass', 'Your password', 'current-password') +
        '<p class="note">Your other devices are signed out: sign in there with the new address.</p>' +
        '<div class="tama-row"><button type="submit" class="primary">Change email</button>' + action('acct-view', 'Back', 'bookmark', 'data-view="home"') + '</div>' + message() + '</form>'
      ); // prettier-ignore
    if (view === 'delete')
      return (
        '<form data-acct="delete" class="acct-form" novalidate><p class="sheet-p"><b>Delete the account ' + esc(meta.email) + '?</b> Your email, password record and the saved copy of your progress are erased from the server at once. This cannot be undone.</p><p class="sheet-p">What is saved on this device stays here.</p><input type="email" autocomplete="username" value="' + esc(meta.email) + '" hidden>' +
        passField('acct-pass', 'Your password, to confirm', 'current-password') +
        '<div class="tama-row"><button type="submit" class="primary acct-danger">Delete my account</button>' + action('acct-view', 'Keep it', 'bookmark', 'data-view="home"') + '</div>' + message() +
        '<p class="acct-small"><button type="button" class="text-link" data-action="acct-view" data-view="forgot">Forgot your password?</button></p></form>'
      ); // prettier-ignore
    if (live())
      return (
        '<p class="acct-who">Signed in as <b>' + esc(meta.email) + '</b>' + (meta.confirmed === true ? ' <span class="acct-ok">✓ Confirmed</span>' : '') + '</p>' +
        (meta.confirmed === false && resetOn
          ? '<div class="acct-confirm"><p class="sheet-p"><b>Please confirm your email address.</b> Tap the link in the email we sent to it. Not there? Look in Junk or Spam, send it again, or change the address if it is wrong.</p>' +
            '<div class="tama-row">' + action('acct-confirm-send', 'Send it again', 'bookmark') + action('acct-view', 'Change email', 'bookmark', 'data-view="email"') + '</div></div>'
          : '') +
        '<p class="sheet-p" id="acct-ago">' + esc(ago()) + '</p>' +
        (hasConflicts(pending)
          ? '<div class="acct-confirm"><p class="sheet-p">Two of your devices each changed the same saved progress. Both versions are kept until you choose.</p><div class="tama-row">' + action('acct-conflict-review', 'Review choices', 'primary') + '</div></div>'
          : '') +
        '<p class="sheet-p">Your tracker, collection, scores, simulator saves and settings are saved to your account as you go. Sign in on another device to find them there.</p>' +
        '<div class="tama-row">' + action('acct-sync', 'Save now', 'primary') + action('acct-out', 'Sign out', 'bookmark') + '</div>' +
        message() +
        '<div class="tama-row acct-more">' + action('acct-view', 'Change email', 'bookmark', 'data-view="email"') + action('acct-view', 'Change password', 'bookmark', 'data-view="password"') + action('acct-view', 'Delete account', 'bookmark', 'data-view="delete"') + '</div><p class="acct-small">' + privacyLink + '</p>'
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
    conflict: 'Resolve saved progress',
    signup: 'Create an account',
    login: 'Sign in',
    forgot: 'Forgot your password',
    sent: 'Check your email',
    reset: 'Choose a new password',
    password: 'Change password',
    email: 'Change email',
    delete: 'Delete account',
  };
  let shown = false;
  function open(next) {
    if (next) view = next;
    if (!meta.email && ['password', 'delete', 'choose', 'email'].includes(view)) view = 'home';
    if (meta.hold && choice && view !== 'privacy') view = 'choose'; // one step is still open
    shown = true;
    lines();
    showSheet(TITLES[view] || 'Account', '<div class="acct" data-acct-root>' + body() + '</div>');
    const first = [...sheetBody.querySelectorAll('.acct input:not([hidden]):not([type=checkbox])')].find((input) => !input.value);
    if (first) first.focus({ preventScroll: true });
  }
  // What My Tama says about where progress is saved.
  function storageLine() {
    if (!live()) return 'Saved on this device only.';
    return dirty.size ? 'Saved on this device. Changes are waiting to sync to your account.' : 'Saved on this device and in your account.';
  }
  function lines() {
    document.querySelectorAll('[data-acct-line]').forEach((el) => (el.innerHTML = line()));
    document.querySelectorAll('.tama-privacy').forEach((el) => (el.textContent = storageLine()));
  }
  // Redraw those lines, and the account sheet if it is the one on screen. Not while something is typed in one of its
  // forms: a save finishing in the background (or coming back from another app) must not empty the boxes.
  function paint() {
    lines();
    if (view === 'conflict' || !(shown && typeof sheet !== 'undefined' && sheet.open && sheetBody.querySelector('[data-acct-root]'))) return;
    if ([...sheetBody.querySelectorAll('form[data-acct] input:not([hidden]):not([type=checkbox])')].some((input) => input.value)) return;
    open();
  }
  // Whether the new password and its second typing match. The line under the second box says so once the second
  // is as long as the first (not while it is still being typed).
  function compare(form) {
    const a = form.querySelector('#acct-pass'),
      b = form.querySelector('#acct-pass2'),
      hint = form.querySelector('#acct-pass2-hint');
    if (!a || !b) return true;
    const same = a.value === b.value,
      wrong = !same && b.value.length >= a.value.length && b.value.length > 0;
    if (hint) {
      hint.textContent = b.value && same ? '✓ They match.' : wrong ? 'They do not match.' : '';
      hint.classList.toggle('bad', wrong);
    }
    b.setAttribute('aria-invalid', String(wrong));
    return same;
  }
  function say(text) {
    note = text;
    const box = document.getElementById('acct-msg');
    if (box) box.innerHTML = text ? '<p class="note">' + esc(text) + '</p>' : '';
  }
  // The short line shown in My Tama.
  const line = () =>
    live()
      ? 'Signed in as <b>' + esc(meta.email) + '</b>. ' + storageLine()
      : meta.hold
        ? 'Signed in as <b>' + esc(meta.email) + '</b>. One step left: choose which progress to keep.'
        : meta.was
          ? 'You were signed out of <b>' + esc(meta.was) + '</b>. Sign in again to keep saving to your account.'
          : 'Keep your progress on every device with a free account.';

  async function submit(form) {
    const kind = form.dataset.acct,
      val = (id) => (form.querySelector('#' + id) || {}).value || '',
      email = tidyEmail(val('acct-email')) || meta.email,
      pass = val('acct-pass');
    if (form.dataset.busy) return;
    if (kind === 'email' && !val('acct-email').trim()) return say('Type the new email address.');
    if (['signup', 'login', 'forgot', 'reset', 'email'].includes(kind) && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email)) return say('That does not look like an email address.');
    if ((kind === 'signup' || kind === 'email') && suggestEmail(email) && form.dataset.asked !== email) {
      // A near miss of a well-known address: ask once. The same address sent again goes through as typed.
      form.dataset.asked = email;
      hintEmail(form);
      return say('Is the address right? Tap the suggestion to use it, or tap ' + (kind === 'signup' ? 'Create account' : 'Change email') + ' again to keep it as typed.');
    }
    if (['signup', 'reset', 'password'].includes(kind) && pass.length < 8) return say('A password needs 8 characters or more.');
    if (!pass && ['login', 'email', 'delete'].includes(kind)) return say('Type your password.');
    const again = form.querySelector('#acct-pass2');
    if (again && !compare(form)) {
      again.focus();
      return say(
        again.value ? 'The two passwords are not the same. Tap Show to see them, then fix the one with the slip.' : 'Type the password a second time, in the box under it.',
      );
    }
    if (kind === 'signup' && !form.querySelector('#acct-age').checked) return say('Please tick the box about your age first.');
    // navigator.onLine can read false while the network works (some in-app browsers and VPNs), so try anyway.
    if (!(window.crypto && crypto.subtle)) return say('This browser cannot do the secure sign-in. Try an up-to-date browser.');
    form.dataset.busy = '1';
    say(kind === 'forgot' ? 'Sending…' : 'One moment…');
    try {
      if (kind === 'signup') await signUp(email, pass, true);
      else if (kind === 'login') await signIn(email, pass);
      else if (kind === 'forgot') {
        const res = await api('/reset/request', { email });
        sentTo = typed = email;
        sentFrom = res.from || '';
        note = '';
        view = 'sent';
      } else if (kind === 'reset') {
        const res = await api('/reset/confirm', { token: resetToken, email, key: await stretch(email, pass) });
        resetToken = resetEmail = '';
        begin(res);
        try {
          await decideOrLeave();
          note = choice ? 'Your new password is saved.' : 'Your new password is saved, and you are signed in here. On your other devices, sign in again with it.';
        } catch {
          view = 'login';
          note = 'Your new password is saved. Sign in with it to finish.';
        }
      } else if (kind === 'password') {
        await api('/password', { key: await stretch(meta.email, val('acct-old')), newKey: await stretch(meta.email, pass) });
        view = 'home';
        note = 'Password changed.';
      } else if (kind === 'email') {
        // The password is stretched with the address: once with the old one, to prove it, and once with the new one, to keep.
        const res = await api('/email', { email, key: await stretch(meta.email, pass), newKey: await stretch(email, pass) });
        meta.email = typed = res.email;
        learn(res);
        save();
        view = 'home';
        note = 'Your account now uses ' + res.email + '.' + (res.mailed ? ' We sent an email there: tap the link in it to confirm the address.' : '');
      } else if (kind === 'delete') {
        await api('/delete', { key: await stretch(meta.email, pass) });
        signedOut('Your account was deleted. What is saved on this device is still here.');
      }
      open();
    } catch (err) {
      delete form.dataset.busy;
      if (kind === 'reset' && resetEmail && err.status === 400 && /link does not work/.test(err.message)) {
        // The link ran out (or was replaced) while the new password was being typed: offer a new one.
        resetState = 'gone';
        note = '';
        return open('reset');
      }
      if (kind === 'forgot' && err.status === 503 && /not switched on/.test(err.message)) {
        // The mail service is not set up for this site yet (the server only finds out by trying). Say it properly.
        resetOn = false;
        note = '';
        return open('forgot');
      }
      // A reply from the server (it has a status) is never an offline problem.
      say(!err.status && navigator.onLine === false ? 'You seem to be offline. This needs an internet connection.' : err.message);
    }
  }
  function click(a) {
    const d = a.dataset;
    if (d.action === 'acct-open') {
      view = 'home';
      note = meta.was && !meta.email ? 'You were signed out of ' + meta.was + '. Sign in again to keep saving to your account. Nothing on this device was lost.' : '';
      open();
      api('/me')
        .then((me) => {
          const shown = [resetOn, meta.confirmed].join();
          resetOn = Boolean(me.reset);
          if (meta.email && me.email !== meta.email) {
            if (me.email) signedOut('');
            else lapsed();
            return paint();
          }
          if (meta.email) {
            learn(me);
            save();
          }
          if ([resetOn, meta.confirmed].join() !== shown) paint();
        })
        .catch(() => {});
    } else if (d.action === 'acct-view') {
      const box = document.getElementById('acct-email');
      if (box && !box.hidden && box.value.trim()) typed = box.value.trim(); // carried to the next form
      note = '';
      open(d.view);
    } else if (d.action === 'acct-show') {
      const boxes = d.for
          .split(' ')
          .map((id) => document.getElementById(id))
          .filter(Boolean),
        on = boxes.length > 0 && boxes[0].type === 'password';
      boxes.forEach((input) => (input.type = on ? 'text' : 'password'));
      document.querySelectorAll('[data-action="acct-show"]').forEach((button) => {
        if (button.dataset.for !== d.for) return;
        button.textContent = on ? 'Hide' : 'Show';
        button.setAttribute('aria-pressed', String(on));
      });
    } else if (d.action === 'acct-fix-email') {
      const box = document.getElementById('acct-email');
      if (box) box.value = typed = d.to;
      const hint = document.getElementById('acct-email-hint');
      if (hint) hint.textContent = '';
      say('');
      const next = box && box.form && [...box.form.querySelectorAll('input:not([hidden]):not([type=checkbox])')].find((input) => !input.value);
      if (next) next.focus();
    } else if (d.action === 'acct-confirm-send') {
      say('Sending…');
      api('/confirm/send', {}).then(
        (res) => {
          if (res.confirmed) {
            meta.confirmed = true;
            save();
            note = 'Your email address is confirmed already.';
            return open();
          }
          say(res.mailed === false ? 'That address cannot receive email.' : 'Sent. Tap the link in the newest email (look in Junk too).');
        },
        (err) => say(err.message),
      );
    } else if (d.action === 'acct-again' && sentTo) {
      say('Sending…');
      api('/reset/request', { email: sentTo }).then(
        () => say('Sent again. Use the link in the newest email.'),
        (err) => say(err.message),
      );
    } else if (d.action === 'acct-sync') {
      say('Saving…');
      sync() // the first exchange may be the catching-up one, which sends nothing new (see wake)
        .then(() => sync())
        .then(() => {
          if (!note) say('Saved.');
        });
    } else if (d.action === 'acct-out') {
      if (live()) scan();
      (live() && dirty.size ? sync() : Promise.resolve())
        .then(() => api('/logout', {}))
        .then(() => {
          signedOut('Signed out. Your progress stays on this device.');
          open();
        })
        .catch(() => {
          if (meta.email) say('Sign-out could not be confirmed. Check your connection and try Sign out again.');
        });
    } else if (d.action === 'acct-settle' && choice) {
      say('One moment…');
      settle(d.winner, choice.entries).then(() => open());
    } else if (d.action === 'acct-load') load();
    else if (d.action === 'acct-later') {
      // From the choice sheet: the choice is put off just as from the bar, and the sheet closes.
      const fromSheet = view === 'conflict' && Boolean(a.closest && a.closest('[data-acct-root]'));
      putOff(fromSheet);
      if (fromSheet) {
        view = 'home';
        if (typeof closeSheet === 'function') closeSheet();
      }
    } else if (d.action === 'acct-conflict-review') open('conflict');
    else if (d.action === 'acct-conflict-resolve') resolveConflicts();
  }

  /* ---- start ---- */
  function hintEmail(form) {
    const box = form.querySelector('#acct-email'),
      hint = form.querySelector('#acct-email-hint');
    if (!box || !hint) return;
    const better = suggestEmail(box.value);
    hint.innerHTML = better ? 'Did you mean <button type="button" class="text-link" data-action="acct-fix-email" data-to="' + esc(better) + '">' + esc(better) + '</button>?' : '';
  }
  document.addEventListener('input', (e) => {
    const form = e.target.closest && e.target.closest('form[data-acct]');
    if (form && (e.target.id === 'acct-pass' || e.target.id === 'acct-pass2')) compare(form);
    if (form && e.target.id === 'acct-email') {
      const hint = form.querySelector('#acct-email-hint');
      if (hint && hint.textContent) hint.textContent = '';
    }
  });
  document.addEventListener('change', (e) => {
    const form = e.target.closest && e.target.closest('form[data-acct]');
    if (form && e.target.id === 'acct-email') hintEmail(form);
    if (e.target.matches && e.target.matches('[data-conflict-key]')) {
      const entry = pending && pending[e.target.dataset.conflictKey],
        version = entry && entry.versions && entry.versions[Number(e.target.value)];
      if (version) conflictChoices[e.target.dataset.conflictKey] = version.v;
    }
  });
  document.addEventListener('submit', (e) => {
    if (e.target.matches && e.target.matches('form[data-acct]')) {
      e.preventDefault();
      submit(e.target);
    }
  });
  // Taps, keys, the wheel and swipes count as the visitor doing something. Scroll events do not: a page scrolls
  // by itself when it opens.
  function touch() {
    const away = resting();
    lastTouch = Date.now();
    if (away) awake = false; // been away: catch up before anything here counts as new
    if (!awake) wake();
  }
  // The visitor has just arrived. Catch up with the account, then count the page as in use. If newer progress
  // turns up it is loaded now, whatever was tapped in the meantime: that was done on older progress.
  async function wake() {
    if (!live()) return void (awake = true); // not saving to an account: nothing to catch up with
    if (waking) return;
    waking = true;
    try {
      // Ask the account, unless it was asked this very moment. If no answer comes within 8 seconds (a bad
      // connection), carry on: better to save with what is known than not to save at all.
      const asked = running || (Date.now() - meta.last > 3000 ? sync() : null);
      if (asked) await Promise.race([asked, new Promise((done) => setTimeout(done, 8000))]);
    } finally {
      waking = false;
    }
    if (pending) offer();
    awake = !leaving;
  }
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) document.addEventListener(type, touch, { passive: true, capture: true });
  // #account opens the sheet; #account/reset/<token> is the link from a reset email.
  function route() {
    const m = /^#account(?:\/(reset|confirm)\/([A-Za-z0-9_-]{20,100}))?$/.exec(location.hash);
    if (!m) return;
    if (m[1] === 'confirm') {
      history.replaceState(null, '', location.pathname + location.search + '#account'); // keep the token out of the address bar
      view = 'home';
      note = 'Confirming your email address…';
      open();
      api('/confirm', { token: m[2] })
        .then(
          (res) => {
            if (meta.email === res.email) {
              meta.confirmed = true;
              save();
            }
            note = 'Thank you: ' + res.email + ' is confirmed.' + (meta.email ? '' : ' Sign in with it on any of your devices.');
          },
          (err) => {
            note = err.message;
          },
        )
        .then(() => {
          if (typeof sheet !== 'undefined' && sheet.open && sheetBody.querySelector('[data-acct-root]')) open('home');
        });
    } else if (m[1] === 'reset') {
      resetToken = m[2];
      history.replaceState(null, '', location.pathname + location.search + '#account'); // keep the token out of the address bar
      note = '';
      resetEmail = '';
      resetState = 'checking';
      open('reset');
      // Which account is it for, and does it still work? If the server cannot say (offline, say), the form asks
      // for the email address instead, as it always used to.
      api('/reset/check', { token: m[2] })
        .then(
          (res) => {
            resetEmail = res.email || '';
            resetState = '';
          },
          (err) => {
            resetState = err.status === 400 ? 'gone' : '';
          },
        )
        .then(() => {
          if (view === 'reset' && resetToken === m[2] && typeof sheet !== 'undefined' && sheet.open && sheetBody.querySelector('[data-acct-root]')) open('reset');
        });
    } else click({ dataset: { action: 'acct-open' } });
  }
  /* A browser can lose what it saved and still remember the sign-in: Safari empties a site's storage after a week
     without a visit, but keeps its cookies. So when storage was empty as this page opened (account-boot.js saw
     that), the server is asked whether this browser is still signed in. If it is, the account's progress is put
     back and the page starts again from it; this takes a moment at most, and the guide is empty anyway. If it
     is not, a note is kept so the question is not asked again, and nothing else happens. */
  async function recover() {
    if (meta.email || !window.taEmptyStart) return;
    let me, first;
    try {
      me = await api('/me');
      resetOn = Boolean(me.reset);
      if (!me.email) return void store.set(ASKED, new Date().toISOString().slice(0, 10));
      first = await api('/sync', { rev: 0, entries: {} });
    } catch {
      return; // offline, or the sign-in just ran out: the next page that opens tries again
    }
    if (meta.email || (lastTouch && Date.now() - born > 8000)) return; // the answer was slow and the visitor is busy by now; signing in by hand still works
    start(me.email);
    learn(me);
    meta.offset = me.now - Date.now();
    meta.rev = 0;
    scan(1); // whatever the page wrote while opening counts as older than anything in the account
    save();
    if (receive(first.entries || {})) return load();
    paint();
    sync();
  }
  window.addEventListener('hashchange', route);
  adopt();
  if (meta.hold) {
    // On an earlier page the visitor was asked which progress to keep and did not choose. Nothing was exchanged,
    // and it stays that way: this device is signed out again, and signing in asks afresh.
    api('/logout', {}).catch(() => {});
    signedOut('');
  } else if (meta.email) sync();
  else recover();
  lines(); // My Tama may have been drawn before this file knew who is signed in
  let lastLook = Date.now();
  setInterval(() => {
    if (!live() || document.hidden) return;
    scan();
    const since = Date.now() - Math.max(meta.last, lastLook);
    if ((dirty.size && since > 60000) || since > 180000) {
      lastLook = Date.now();
      sync();
    }
  }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) awake = false; // back from elsewhere: catch up before anything here counts as new
    if (!live()) return;
    if (document.hidden) {
      // Put aside or closed: send what changed. keepalive lets a small request finish even if the page closes.
      scan();
      if (!dirty.size || running || leaving) return;
      const sent = {};
      for (const k of dirty) sent[k] = { v: store.get(k), t: meta.seen[k].t, base: meta.seen[k].b ?? null };
      const text = JSON.stringify({ rev: meta.rev, entries: sent });
      fetch('/api/account/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: text, keepalive: text.length < 60000 }).catch(() => {});
    } else sync(); // back again: fetch what other devices saved meanwhile (and confirm what was sent on leaving)
  });
  setTimeout(route, 0);

  return { click, open, line, storageLine, signedIn: live, debug: { get meta() { return meta; }, get pending() { return pending; }, get choice() { return choice; }, get awake() { return awake; }, get busy() { return Boolean(running); }, dirty, sync, scan, load } }; // prettier-ignore
})();
