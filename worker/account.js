// Tama Atlas accounts: /api/account/*. Optional for visitors; the guide works without one.
//
// An account keeps a copy of the visitor's saved guide progress (the "paradise-…" browser storage
// keys) so it follows them from one device to the next. Stored in the D1 database bound as DB
// (tables in schema.sql).
//
// Passwords. The browser never sends the password. It stretches it first (PBKDF2-SHA-256, 600,000
// rounds, salted with the email; see dist/account.js) and sends the 32-byte result, called the "key"
// here. The server stores HMAC-SHA-256(per-account random salt, key). So a copy of the database does
// not let anyone sign in, and guessing a password from it costs the full 600,000 rounds per guess.
// The stretching happens in the browser because a free Cloudflare Worker has only a few
// milliseconds of processor time per request.
//
// Signed in means a random token in an HttpOnly cookie; the database holds only its SHA-256.
//
// Saved progress is a map: storage key -> { v: text or null, t: when it last changed }. Devices send
// the time of the value they last saw as well. If that value changed on another device first, both
// versions are kept until the visitor chooses one. Each value also notes which signed-in browser wrote
// it (s) and the newest change of each browser it already holds (k), so that a browser carrying on from
// its own save, or sending again what another device has already built on, is never taken for a second
// device (see mergeEntries).

const COOKIE = 'ta_s';
const SESSION_DAYS = 180;
const RESET_MINUTES = 60;
const CONFIRM_DAYS = 7;
// Addresses that can never receive mail (example.com and the like, RFC 2606 and 6761). The live check signs up with
// one after every publish. No confirmation email goes there: it would bounce, and bounces count against the site's
// standing with mail providers.
const NO_MAIL = /@(?:.+\.)?(?:example\.(?:com|net|org)|test|example|invalid|localhost)$/;
const MAIL_FROM = { email: 'account@tamaatlas.com', name: 'Tama Atlas' };
// Replies go to the site's contact address (forwarded to the owner by Cloudflare Email Routing), not to the sender.
const REPLY_TO = { email: 'contact@tamaatlas.com', name: 'Tama Atlas' };
// Links in emails always point at the site's own address, whichever address the request came in on (www, or the
// workers.dev backup address): mail providers trust a message less when its links go somewhere other than its
// sender. Only the local test copy keeps its own address.
const SITE = 'https://tamaatlas.com';
const linkBase = (url) => (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) ? url.origin : SITE);

const KEY_HEX = /^[0-9a-f]{64}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
const STORE_KEY = /^paradise-[a-z0-9-]{1,60}$/;
const MAX_VALUE = 100_000;
const MAX_KEYS = 24;
const MAX_BODY = 500_000;
const MAX_SAVE = 900_000;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => new Uint8Array(s.match(/../g).map((h) => parseInt(h, 16)));
const sha256 = async (text) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
const randomHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const randomToken = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function passHash(saltHex, keyHex) {
  const k = await crypto.subtle.importKey('raw', unhex(saltHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, unhex(keyHex)));
}
// Compare without stopping at the first difference.
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body, status = 200, cookie) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (cookie) headers['set-cookie'] = cookie;
  return new Response(JSON.stringify(body), { status, headers });
}
const fail = (error, status = 400) => json({ error }, status);
const setCookie = (token, seconds) => COOKIE + '=' + token + '; Path=/api/account; HttpOnly; Secure; SameSite=Lax; Max-Age=' + seconds;

async function readBody(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return { error: fail('Send JSON.', 415) };
  const text = await request.text();
  if (text.length > MAX_BODY) return { error: fail('That is too much data.', 413) };
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? { value } : { error: fail('That is not valid JSON.') };
  } catch {
    return { error: fail('That is not valid JSON.') };
  }
}

export const cleanEmail = (raw) => {
  const email = String(raw || '')
    .trim()
    .toLowerCase();
  return email.length <= 254 && EMAIL.test(email) ? email : null;
};

// Count one try against a limit. True while the count is within it.
async function allow(db, id, max, seconds, now) {
  const row = await db
    .prepare(
      'INSERT INTO limits (id, count, until) VALUES (?1, 1, ?2) ON CONFLICT(id) DO UPDATE SET count = CASE WHEN until < ?3 THEN 1 ELSE count + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING count',
    )
    .bind(id, now + seconds * 1000, now)
    .first();
  return row.count <= max;
}
const TOO_MANY = 'Too many tries. Wait a few minutes and try again.';

async function newSession(db, userId, now) {
  const token = randomToken();
  await db
    .prepare('INSERT INTO sessions (id, user_id, created, expires) VALUES (?1, ?2, ?3, ?4)')
    .bind(await sha256(token), userId, now, now + SESSION_DAYS * 86400000)
    .run();
  return setCookie(token, SESSION_DAYS * 86400);
}
function cookieToken(request) {
  const m = /(?:^|;\s*)ta_s=([A-Za-z0-9_-]{20,100})/.exec(request.headers.get('cookie') || '');
  return m ? m[1] : null;
}
async function signedIn(request, db, now) {
  const token = cookieToken(request);
  if (!token) return null;
  return await db
    .prepare('SELECT u.id, u.email, u.salt, u.hash, s.id AS sid FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?1 AND s.expires > ?2')
    .bind(await sha256(token), now)
    .first();
}

// Keep only well-formed entries for the guide's own storage keys. Times from a clock that runs ahead are pulled back to now.
export function cleanEntries(raw, now) {
  if (raw === undefined) return { entries: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: fail('That saved data is not in the right shape.') };
  const out = {};
  let count = 0;
  for (const [key, e] of Object.entries(raw)) {
    if (!STORE_KEY.test(key) || !e || typeof e !== 'object') continue;
    const v = e.v;
    if (typeof v === 'string' && v.length > MAX_VALUE)
      return { error: fail('One part of your progress exceeds the account limit of 100,000 characters. Your changes are still on this device. To keep a copy, choose Download backup in My Tama.', 413) };
    const t = Math.floor(Number(e.t));
    if ((v !== null && typeof v !== 'string') || !Number.isFinite(t) || t <= 0) continue;
    if (++count > MAX_KEYS) return { error: fail('That saved data has too many parts.') };
    const entry = { v, t: Math.min(t, now + 5 * 60000) };
    if (Object.hasOwn(e, 'base')) {
      const base = e.base === null ? null : Math.floor(Number(e.base));
      if (base !== null && (!Number.isFinite(base) || base <= 0)) continue;
      entry.base = base;
    }
    out[key] = entry;
  }
  return { entries: out };
}
// One saved value or version: { v, t }, plus s (the browser that wrote it) and k (for each browser, the time of its
// newest change this value already holds), written by every browser since December 11, 2026.
const versionsOf = (entry) => (Array.isArray(entry.versions) && entry.versions.length > 1 ? entry.versions : [entry]);
const KNOWN = 8; // browsers remembered in k: enough for every device a visitor has, without letting a save grow for ever
function knownOf(...lists) {
  const k = {};
  for (const list of lists) for (const [who, t] of Object.entries(list || {})) if (!(k[who] >= t)) k[who] = t;
  const kept = Object.entries(k).sort((a, b) => b[1] - a[1]).slice(0, KNOWN);
  return kept.length ? Object.fromEntries(kept) : undefined;
}
// A value from `writer`, made on top of `from` (the stored value it replaces), or of nothing known.
function written(e, writer, from) {
  const out = { v: e.v, t: e.t };
  if (writer) out.s = writer;
  const k = knownOf(from && from.k, writer ? { [writer]: e.t } : null);
  if (k) out.k = k;
  return out;
}
// Already in: this browser's change at time t, or a later one of its own, is part of this value.
const holds = (entry, writer, t) => Boolean(writer && entry.k && entry.k[writer] >= t);
function keepVersions(versions) {
  const byValue = new Map();
  for (const version of versions) {
    const previous = byValue.get(version.v);
    if (!previous) byValue.set(version.v, version);
    else {
      const later = version.t > previous.t ? version : previous,
        k = knownOf(previous.k, version.k);
      byValue.set(version.v, Object.assign({}, later, k ? { k } : {}));
    }
  }
  const all = [...byValue.values()].sort((a, b) => a.t - b.t || (String(a.v) < String(b.v) ? -1 : String(a.v) > String(b.v) ? 1 : 0));
  return all.length > 1 ? { v: all[0].v, t: all[0].t, versions: all } : all[0];
}
// Old clients still use the timestamp rule. New clients send the time they based an edit on, so edits made from the
// same older value on two devices become a choice for the visitor instead of silently discarding either one.
// `writer` names the signed-in browser that sent `incoming` (sync passes it; without one only the rules above apply).
// A browser is never asked to choose between two of its own saves: an open simulator saves every few seconds, and a
// page sends what it has as it is put aside, so the time a change was based on can lag behind its own last save.
//   - What this browser sends that a stored value already holds is not news, even if another device has built on it
//     since (a page picked up again sends what it sent as it was put aside).
//   - A browser carrying on from its own stored value, or from its own version in a pending choice, simply moves on.
//   - A value saved before browsers were noted (December 11, 2026) gives way to a newer one, as before December 10:
//     whether it came from this device is unknown, and asking would be the very question this rule exists to spare.
export function mergeEntries(base, incoming, writer) {
  const out = { ...base };
  let changed = false;
  for (const [key, e] of Object.entries(incoming)) {
    const cur = out[key],
      based = Object.hasOwn(e, 'base');
    if (!cur) out[key] = written(e, writer, null);
    else if (versionsOf(cur).some((version) => holds(version, writer, e.t))) continue;
    else if (cur.versions) {
      const own = writer ? cur.versions.findIndex((version) => version.s === writer) : -1;
      if (own >= 0) {
        const versions = cur.versions.slice();
        versions[own] = written(e, writer, versions[own]);
        out[key] = keepVersions(versions);
      } else if (writer && cur.versions.every((version) => !version.s)) {
        const newest = cur.versions.reduce((a, b) => (b.t >= a.t ? b : a));
        out[key] = e.t >= newest.t ? written(e, writer, null) : newest;
      } else out[key] = keepVersions([...cur.versions, written(e, writer, null)]);
    } else if (e.v === cur.v) {
      // The same value again: the later time is kept, and the value now holds this browser's change too.
      const next = { v: cur.v, t: Math.max(cur.t, e.t) },
        by = e.t > cur.t ? writer : cur.s,
        k = knownOf(cur.k, writer ? { [writer]: e.t } : null);
      if (by) next.s = by;
      if (k) next.k = k;
      out[key] = next;
    } else if ((writer && cur.s === writer) || (based && e.base === cur.t)) {
      out[key] = written(e, writer, cur);
    } else if (writer && !cur.s) {
      if (e.t >= cur.t) out[key] = written(e, writer, cur);
    } else if (based) {
      out[key] = keepVersions([cur, written(e, writer, null)]);
    } else if (e.t > cur.t || (e.t === cur.t && String(e.v) > String(cur.v))) {
      out[key] = written(e, writer, cur);
    }
    if (JSON.stringify(out[key]) !== JSON.stringify(cur)) changed = true;
  }
  return { out, changed };
}
// Choices left from before browsers were noted: two or more versions, none of them marked with the browser that wrote
// it. Nearly all were one device's own saves crossing on the way (a page put aside while a save was still being sent).
// The newest is kept, as the guide always did before December 10. Returns whether anything changed.
export function settleUnmarked(map) {
  let changed = false;
  for (const [key, entry] of Object.entries(map)) {
    if (!Array.isArray(entry.versions) || entry.versions.length < 2 || entry.versions.some((version) => version.s)) continue;
    const newest = entry.versions.reduce((a, b) => (b.t >= a.t ? b : a));
    map[key] = { v: newest.v, t: newest.t };
    changed = true;
  }
  return changed;
}
// What a device is sent: values and times only. In a pending choice, the device's own version is marked as such.
function forDevice(map, writer) {
  const out = {};
  for (const [key, entry] of Object.entries(map)) {
    out[key] = { v: entry.v, t: entry.t };
    if (Array.isArray(entry.versions))
      out[key].versions = entry.versions.map((version) => Object.assign({ v: version.v, t: version.t }, writer && version.s === writer ? { mine: true } : {}));
  }
  return out;
}

async function signup(request, env, body, now, ip, ctx) {
  const email = cleanEmail(body.email);
  if (!email) return fail('That does not look like an email address.');
  if (!KEY_HEX.test(String(body.key || ''))) return fail('The password did not arrive properly. Reload the page and try again.');
  if (body.ageOk !== true) return fail('Please tick the box about your age first.');
  if (!(await allow(env.DB, 'signup:' + ip, 6, 3600, now))) return fail(TOO_MANY, 429);
  const id = randomHex(16),
    salt = randomHex(32);
  const res = await env.DB.prepare('INSERT INTO users (id, email, salt, hash, kdf, age_ok, created) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5) ON CONFLICT(email) DO NOTHING')
    .bind(id, email, salt, await passHash(salt, body.key), now)
    .run();
  if (!res.meta.changes) return fail('That email already has an account. Sign in instead.', 409);
  const cookie = await newSession(env.DB, id, now);
  // The welcome email confirms the address. It is sent after the answer, so a slow or refusing mail service cannot
  // hold up or spoil a sign-up.
  const mailed = mailable(env, email);
  if (mailed) await later(ctx, sendConfirm(request, env, id, email, now, 'new'));
  return json({ email, now, confirmed: false, mailed }, 201, cookie);
}

async function login(request, env, body, now, ip) {
  const email = cleanEmail(body.email),
    key = String(body.key || '');
  const wrong = () => fail('That email and password do not match.', 401);
  if (!email || !KEY_HEX.test(key)) return wrong();
  if (!(await allow(env.DB, 'login:' + ip, 30, 900, now)) || !(await allow(env.DB, 'login-for:' + email, 10, 900, now))) return fail(TOO_MANY, 429);
  const user = await env.DB.prepare('SELECT id, salt, hash FROM users WHERE email = ?1').bind(email).first();
  // Do the same work whether or not the account exists, so the answer takes as long either way.
  const hash = await passHash(user ? user.salt : '00'.repeat(32), key);
  if (!user || !same(hash, user.hash)) return wrong();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM limits WHERE id = ?1').bind('login-for:' + email),
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?1').bind(now),
    env.DB.prepare('DELETE FROM limits WHERE until < ?1').bind(now),
  ]);
  return json({ email, now, confirmed: await isConfirmed(env.DB, user.id, email) }, 200, await newSession(env.DB, user.id, now));
}

async function sync(env, user, body, now) {
  const { entries: incoming, error } = cleanEntries(body.entries, now);
  if (error) return error;
  const resolve = body.resolve === undefined ? {} : body.resolve;
  if (!resolve || typeof resolve !== 'object' || Array.isArray(resolve) || Object.entries(resolve).some(([key, value]) => !STORE_KEY.test(key) || (value !== null && typeof value !== 'string'))) {
    return fail('That conflict choice is not in the right shape.');
  }
  if (!(await allow(env.DB, 'sync:' + user.id, 600, 3600, now))) return fail(TOO_MANY, 429);
  const have = Number(body.rev) || 0;
  // Which signed-in browser this is, as noted with what it saves: a short code made from its sign-in (which the
  // database keeps only as a hash already), so the same browser is recognised from one save to the next.
  const writer = (await sha256('tama-atlas-writer:' + user.sid)).slice(0, 12);
  for (let tries = 0; tries < 4; tries++) {
    const row = await env.DB.prepare('SELECT data, rev FROM saves WHERE user_id = ?1').bind(user.id).first();
    const base = row ? JSON.parse(row.data) : {};
    const out = { ...base };
    const resolved = new Set();
    let changed = false;
    if (have === (row ? row.rev : 0)) {
      for (const [key, value] of Object.entries(resolve)) {
        const current = out[key];
        const chosen = current && current.versions && current.versions.find((version) => version.v === value);
        if (!chosen) continue;
        // The chosen value stays its writer's, so that browser carries on from it, and it now holds every version's
        // changes, so none of them comes back as new.
        const k = knownOf(...current.versions.map((version) => version.k));
        out[key] = Object.assign({ v: value, t: now }, chosen.s ? { s: chosen.s } : {}, k ? { k } : {});
        resolved.add(key);
        changed = true;
      }
    }
    const settled = settleUnmarked(out);
    const remaining = Object.fromEntries(Object.entries(incoming).filter(([key]) => !resolved.has(key)));
    const merged = mergeEntries(out, remaining, writer);
    const final = merged.out;
    changed = changed || settled || merged.changed;
    let rev = row ? row.rev : 0;
    if (changed) {
      const text = JSON.stringify(final);
      if (Object.keys(final).length > MAX_KEYS || text.length > MAX_SAVE) return fail('That is more than an account can hold.', 413);
      const res = row
        ? await env.DB.prepare('UPDATE saves SET data = ?1, rev = rev + 1, updated = ?2 WHERE user_id = ?3 AND rev = ?4').bind(text, now, user.id, row.rev).run()
        : await env.DB.prepare('INSERT INTO saves (user_id, data, rev, updated) VALUES (?1, ?2, 1, ?3) ON CONFLICT(user_id) DO NOTHING').bind(user.id, text, now).run();
      if (!res.meta.changes) continue; // another device saved in between: read again and merge again
      rev += 1;
    }
    // Omit the map only when this device was current and every submitted value was accepted unchanged.
    const upToDate = (row ? row.rev : 0) === have;
    const hasConflicts = Object.values(final).some((entry) => entry.versions && entry.versions.length > 1);
    const sentAccepted = Object.entries(incoming).every(([key, entry]) => final[key] && final[key].v === entry.v && final[key].t === entry.t && !final[key].versions);
    return json({ rev, now, entries: upToDate && sentAccepted && !hasConflicts && !settled && !Object.keys(resolve).length ? undefined : forDevice(final, writer) });
  }
  return fail('The server is busy. Your progress is safe on this device and will be sent again.', 503);
}

async function changePassword(request, env, user, body, now) {
  const key = String(body.key || ''),
    next = String(body.newKey || '');
  if (!KEY_HEX.test(key) || !same(await passHash(user.salt, key), user.hash)) return fail('That is not your current password.', 401);
  if (!KEY_HEX.test(next)) return fail('The new password did not arrive properly. Reload the page and try again.');
  const salt = randomHex(32);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET salt = ?1, hash = ?2 WHERE id = ?3').bind(salt, await passHash(salt, next), user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND id <> ?2').bind(user.id, user.sid), // other devices are signed out
    env.DB.prepare('DELETE FROM resets WHERE user_id = ?1').bind(user.id),
  ]);
  return json({ ok: true });
}

async function removeAccount(env, user, body) {
  const key = String(body.key || '');
  if (!KEY_HEX.test(key) || !same(await passHash(user.salt, key), user.hash)) return fail('That is not your password. Nothing was deleted.', 401);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM saves WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM resets WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM confirms WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM confirmed WHERE user_id = ?1').bind(user.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?1').bind(user.id),
  ]);
  return json({ ok: true }, 200, setCookie('gone', 0));
}

const RESET_OFF = 'Resetting a password by email is not switched on yet.';
// What the mail service answers while tamaatlas.com is not (or not yet) set up for sending, or the plan does not
// allow it. To a visitor that is the same as "not switched on". The day the domain is set up, sending just works.
const MAIL_NOT_SET_UP = [
  'E_SENDER_DOMAIN_NOT_CONFIGURED',
  'E_SENDER_DOMAIN_NOT_AVAILABLE',
  'E_EMAIL_SENDING_NOT_READY',
  'E_SENDER_NOT_VERIFIED',
  'E_RECIPIENT_NOT_ALLOWED',
  'E_RECIPIENT_PLAN_RESTRICTED',
];
// The reset email. Plain words, the sender named, no pictures, and only links to the site itself: what mail
// providers look for in a message they can trust. The plain-text and HTML versions say the same thing.
function letter(subject, intro, button, link, lasts, after) {
  const text = 'Hello,\n\n' + intro + '\n\n' + link + '\n\n' + lasts + '\n\n' + after.join('\n\n') + '\n\nTama Atlas, an unofficial fan guide\n' + SITE + '\n';
  const p = (style, inner) => '<p style="margin:0 0 16px;' + style + '">' + inner + '</p>';
  const body = 'font-size:16px;line-height:1.5;';
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="color-scheme" content="light"><title>' + subject + '</title></head>' +
    '<body style="margin:0;padding:24px 12px;background:#f2f6f5;color:#17322e;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;">' +
    '<div style="max-width:520px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #cdd9d6;border-radius:14px;">' +
    p('font-size:19px;font-weight:700;', 'Tama Atlas') +
    p(body, 'Hello,') +
    p(body, intro) +
    p('', '<a href="' + link + '" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#21705d;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">' + button + '</a>') +
    p(body, lasts + ' If the button does not work, open this address:<br><a href="' + link + '" style="color:#1d5f50;word-break:break-all;">' + link + '</a>') +
    after.map((line) => p(body, line)).join('') +
    '<p style="margin:24px 0 0;font-size:13px;line-height:1.5;color:#4b625e;">Tama Atlas, an unofficial fan guide &middot; <a href="' + SITE + '/" style="color:#1d5f50;">tamaatlas.com</a></p>' +
    '</div></body></html>'; // prettier-ignore
  return { subject, text, html };
}
export const resetMail = (link) =>
  letter(
    'Reset your Tama Atlas password',
    'Someone asked to reset the password of the Tama Atlas account that uses this email address. If that was you, choose a new password with this link:',
    'Choose a new password',
    link,
    'The link works for ' + RESET_MINUTES + ' minutes, and only once.',
    ['If you did not ask for this, you can ignore this email. Your password stays the same, and your saved progress is not touched.'],
  );
// The email that confirms an address: on sign-up ("new"), after the address was changed ("changed"), or when asked for
// again ("again"). Confirming shows the visitor that the address works, which matters most for a forgotten password.
export const confirmMail = (link, why) =>
  letter(
    'Confirm your email for Tama Atlas',
    why === 'new'
      ? 'Welcome to Tama Atlas! Your new account uses this email address. Please confirm it with this link:'
      : why === 'changed'
        ? 'Your Tama Atlas account now uses this email address. Please confirm it with this link:'
        : 'Please confirm the email address of your Tama Atlas account with this link:',
    'Confirm my email',
    link,
    'The link works for ' + CONFIRM_DAYS + ' days.',
    [
      'Confirming shows that the address works. It is where a link goes if you ever forget your password.',
      ...(why === 'new' ? ['Your saved progress now follows you: sign in with this address on your other phones and computers.'] : []),
      why === 'changed' ? 'If you did not make this change, you can ignore this email.' : 'If you did not create this account, you can ignore this email.',
    ],
  );
// The mail service's own word for a refusal (E_…), for logs and for the "why" in an answer. Never the address.
const mailCode = (err) => (/E_[A-Z_]+/.exec(String(err && err.code) + ' ' + String(err && err.message)) || [])[0] || (err && err.name) || 'unknown reason';
// Work that may finish after the answer has gone (Cloudflare keeps the Worker running for it). Locally: done first.
const later = async (ctx, work) => (ctx && ctx.waitUntil ? ctx.waitUntil(work) : await work);

// Whether the account's current address has been confirmed. null if that cannot be told just now.
async function isConfirmed(db, userId, email) {
  try {
    return Boolean(await db.prepare('SELECT 1 AS yes FROM confirmed WHERE user_id = ?1 AND email = ?2').bind(userId, email).first());
  } catch {
    return null;
  }
}
const markConfirmed = (db, userId, email, now) =>
  db.prepare('INSERT INTO confirmed (user_id, email, at) VALUES (?1, ?2, ?3) ON CONFLICT(user_id) DO UPDATE SET email = ?2, at = ?3').bind(userId, email, now);
// Send the confirmation email. Returns null, or the mail service's reason it was not sent. Never throws: a sign-up
// or a change of address must not fail because of it.
async function sendConfirm(request, env, userId, email, now, why) {
  try {
    const token = randomToken();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM confirms WHERE user_id = ?1 OR expires < ?2').bind(userId, now),
      env.DB.prepare('INSERT INTO confirms (id, user_id, email, expires) VALUES (?1, ?2, ?3, ?4)').bind(await sha256(token), userId, email, now + CONFIRM_DAYS * 86400000),
    ]);
    const { subject, text, html } = confirmMail(linkBase(new URL(request.url)) + '/#account/confirm/' + token, why);
    await env.EMAIL.send({ from: MAIL_FROM, replyTo: REPLY_TO, to: email, subject, text, html });
    return null;
  } catch (err) {
    await env.DB.prepare('DELETE FROM confirms WHERE user_id = ?1').bind(userId).run().catch(() => {});
    const code = mailCode(err);
    console.log('confirmation mail not sent: ' + code);
    return code;
  }
}
const mailable = (env, email) => Boolean(env.EMAIL) && !NO_MAIL.test(email);
async function resetRequest(request, env, body, now, ip) {
  if (!env.EMAIL) return fail(RESET_OFF, 503);
  const email = cleanEmail(body.email);
  if (!email) return fail('That does not look like an email address.');
  if (!(await allow(env.DB, 'reset:' + ip, 6, 3600, now)) || !(await allow(env.DB, 'reset-for:' + email, 3, 3600, now))) return fail(TOO_MANY, 429);
  const user = await env.DB.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first();
  if (user) {
    const token = randomToken();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM resets WHERE user_id = ?1 OR expires < ?2').bind(user.id, now),
      env.DB.prepare('INSERT INTO resets (id, user_id, expires) VALUES (?1, ?2, ?3)').bind(await sha256(token), user.id, now + RESET_MINUTES * 60000),
    ]);
    const { subject, text, html } = resetMail(linkBase(new URL(request.url)) + '/#account/reset/' + token);
    try {
      await env.EMAIL.send({ from: MAIL_FROM, replyTo: REPLY_TO, to: email, subject, text, html });
    } catch (err) {
      // The mail was not accepted: the sending domain is not set up, the day's allowance is used up, or Cloudflare
      // will not send to that address. The link is withdrawn, since nobody would ever see it, and the visitor is told.
      await env.DB.prepare('DELETE FROM resets WHERE user_id = ?1').bind(user.id).run();
      const code = mailCode(err);
      console.log('reset mail not sent: ' + code); // the reason only, never the address
      // "why" is the mail service's own word for it; the page does not show it, the live check and whoever looks into a report do.
      return json({ error: MAIL_NOT_SET_UP.includes(code) ? RESET_OFF : 'The reset email could not be sent just now. Try again later.', why: String(code).slice(0, 60) }, 503);
    }
  }
  // The same answer whether or not the address has an account, as long as the mail could be sent. The page names
  // the sender, so that the email is easy to find (in the junk folder too).
  return json({ ok: true, from: MAIL_FROM.email });
}

// The page opened from a reset link asks first whether the link still works, and for which account: then the
// visitor does not type an email address at all, and a link that has run out says so before anything is typed.
// Whoever holds the link got it in that account's mailbox, so telling them the address gives nothing away.
const LINK_GONE = 'That link does not work any more. A link works for an hour and only once, and asking for another email replaces it.';
async function resetCheck(env, body, now, ip) {
  const token = String(body.token || '');
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return fail(LINK_GONE);
  if (!(await allow(env.DB, 'reset-use:' + ip, 20, 3600, now))) return fail(TOO_MANY, 429);
  const row = await env.DB.prepare('SELECT u.email FROM resets r JOIN users u ON u.id = r.user_id WHERE r.id = ?1 AND r.expires > ?2')
    .bind(await sha256(token), now)
    .first();
  return row ? json({ email: row.email }) : fail(LINK_GONE);
}

async function resetConfirm(env, body, now, ip) {
  const email = cleanEmail(body.email),
    token = String(body.token || ''),
    key = String(body.key || '');
  const bad = () => fail('That link does not work. It may be older than an hour, already used, replaced by a newer email, or for a different email address.');
  if (!email || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return bad();
  if (!KEY_HEX.test(key)) return fail('The new password did not arrive properly. Reload the page and try again.');
  if (!(await allow(env.DB, 'reset-use:' + ip, 20, 3600, now))) return fail(TOO_MANY, 429);
  const row = await env.DB.prepare('SELECT r.id, r.user_id, u.email FROM resets r JOIN users u ON u.id = r.user_id WHERE r.id = ?1 AND r.expires > ?2')
    .bind(await sha256(token), now)
    .first();
  if (!row || row.email !== email) return bad();
  const salt = randomHex(32);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET salt = ?1, hash = ?2 WHERE id = ?3').bind(salt, await passHash(salt, key), row.user_id),
    env.DB.prepare('DELETE FROM resets WHERE user_id = ?1').bind(row.user_id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1').bind(row.user_id), // every device is signed out
  ]);
  // The link came to this address, so the address works: it counts as confirmed.
  const confirmed = await markConfirmed(env.DB, row.user_id, email, now)
    .run()
    .then(() => true)
    .catch(() => null);
  return json({ email, now, confirmed }, 200, await newSession(env.DB, row.user_id, now));
}

/* ---- confirming an address ---- */
const CONFIRM_GONE = 'That confirmation link does not work any more. It may be more than a week old, or a newer email replaced it. Signed in, you can send a new one from Account.';
async function confirmAddress(env, body, now, ip) {
  const token = String(body.token || '');
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return fail(CONFIRM_GONE);
  if (!(await allow(env.DB, 'confirm-use:' + ip, 20, 3600, now))) return fail(TOO_MANY, 429);
  // A link confirms the address it was sent to, and only while the account still uses that address.
  const row = await env.DB.prepare('SELECT c.user_id, u.email FROM confirms c JOIN users u ON u.id = c.user_id AND u.email = c.email WHERE c.id = ?1 AND c.expires > ?2')
    .bind(await sha256(token), now)
    .first();
  if (!row) return fail(CONFIRM_GONE);
  await env.DB.batch([markConfirmed(env.DB, row.user_id, row.email, now), env.DB.prepare('DELETE FROM confirms WHERE user_id = ?1').bind(row.user_id)]);
  return json({ email: row.email });
}
async function confirmAgain(request, env, user, now) {
  if (await isConfirmed(env.DB, user.id, user.email)) return json({ ok: true, confirmed: true });
  if (!env.EMAIL) return fail('Sending email is not switched on yet.', 503);
  if (!(await allow(env.DB, 'confirm-for:' + user.email, 3, 3600, now))) return fail(TOO_MANY, 429);
  if (NO_MAIL.test(user.email)) return json({ ok: true, mailed: false, from: MAIL_FROM.email }); // an address that cannot receive mail
  const code = await sendConfirm(request, env, user.id, user.email, now, 'again');
  if (code) return json({ error: MAIL_NOT_SET_UP.includes(code) ? 'Sending email is not switched on yet.' : 'The email could not be sent just now. Try again later.', why: String(code).slice(0, 60) }, 503); // prettier-ignore
  return json({ ok: true, mailed: true, from: MAIL_FROM.email });
}

/* ---- changing the address ---- */
// The password is stretched with the email address, so the browser sends the key made with the old address (to
// prove the password) and the key made with the new one (to keep). Other devices are signed out, as after a
// password change: they sign in again with the new address.
async function changeEmail(request, env, user, body, now, ctx) {
  const key = String(body.key || ''),
    next = String(body.newKey || ''),
    email = cleanEmail(body.email);
  if (!KEY_HEX.test(key) || !same(await passHash(user.salt, key), user.hash)) return fail('That is not your password. Nothing was changed.', 401);
  if (!email) return fail('That does not look like an email address.');
  if (email === user.email) return fail('That is the address the account uses already.');
  if (!KEY_HEX.test(next)) return fail('The password did not arrive properly. Reload the page and try again.');
  if (!(await allow(env.DB, 'email-for:' + user.id, 5, 3600, now))) return fail(TOO_MANY, 429);
  if (await env.DB.prepare('SELECT 1 AS taken FROM users WHERE email = ?1').bind(email).first()) return fail('That email already has an account.', 409);
  const salt = randomHex(32);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET email = ?1, salt = ?2, hash = ?3 WHERE id = ?4').bind(email, salt, await passHash(salt, next), user.id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?1 AND id <> ?2').bind(user.id, user.sid),
    env.DB.prepare('DELETE FROM resets WHERE user_id = ?1').bind(user.id),
  ]);
  await env.DB.batch([env.DB.prepare('DELETE FROM confirms WHERE user_id = ?1').bind(user.id), env.DB.prepare('DELETE FROM confirmed WHERE user_id = ?1').bind(user.id)]).catch(() => {});
  const mailed = mailable(env, email);
  if (mailed) await later(ctx, sendConfirm(request, env, user.id, email, now, 'changed'));
  return json({ email, now, confirmed: false, mailed });
}

export async function handleAccount(request, env, ctx) {
  const url = new URL(request.url),
    path = url.pathname.slice('/api/account'.length),
    now = Date.now(),
    ip = request.headers.get('cf-connecting-ip') || 'local';
  if (!env.DB) return fail('Accounts are not set up on this server.', 503);

  if (path === '/me' && request.method === 'GET') {
    const user = await signedIn(request, env.DB, now);
    return user
      ? json({ email: user.email, now, reset: Boolean(env.EMAIL), confirmed: await isConfirmed(env.DB, user.id, user.email) })
      : json({ email: null, now, reset: Boolean(env.EMAIL) });
  }
  if (request.method !== 'POST') return fail('Use POST.', 405);
  // A page on another site must not be able to act for a signed-in visitor.
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return fail('Not allowed from another site.', 403);
  const read = await readBody(request);
  if (read.error) return read.error;
  const body = read.value;

  if (path === '/signup') return signup(request, env, body, now, ip, ctx);
  if (path === '/login') return login(request, env, body, now, ip);
  if (path === '/reset/request') return resetRequest(request, env, body, now, ip);
  if (path === '/reset/check') return resetCheck(env, body, now, ip);
  if (path === '/reset/confirm') return resetConfirm(env, body, now, ip);
  if (path === '/confirm') return confirmAddress(env, body, now, ip);
  if (path === '/logout') {
    const token = cookieToken(request);
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE id = ?1').bind(await sha256(token)).run();
    return json({ ok: true }, 200, setCookie('gone', 0));
  }

  const user = await signedIn(request, env.DB, now);
  if (!user) return fail('You are signed out. Sign in again to keep saving.', 401);
  if (path === '/sync') return sync(env, user, body, now);
  if (path === '/password') return changePassword(request, env, user, body, now);
  if (path === '/delete') return removeAccount(env, user, body);
  if (path === '/confirm/send') return confirmAgain(request, env, user, now);
  if (path === '/email') return changeEmail(request, env, user, body, now, ctx);
  return fail('Not found.', 404);
}
