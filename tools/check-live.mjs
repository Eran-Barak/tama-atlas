#!/usr/bin/env node
// Live check:   node tools/check-live.mjs [https://tamaatlas.com]
//
// Asks a running copy of the site two things from outside, the way browsers would:
//   1. Is it serving this release’s exact sw.js? (run node tools/build-offline.mjs first)
//      And can a browser read that service worker? One with a syntax error is never installed, so new
//      visitors get no offline copy and returning ones keep an old one, while every page still opens.
//   2. Does the account server work from start to finish? One throwaway account is walked through it
//      on two "devices": sign up, save, sign in elsewhere and find the save there, two devices saving
//      at once, two devices changing the same thing from the same starting point (both versions are kept
//      until one is chosen), one device carrying on from its own saves (never a choice), change the password,
//      change the address, sign out, delete.
// The throwaway account uses a made-up address at example.com (a domain kept for tests) and random
// passwords. It is deleted again before the check ends, whatever happens on the way. No mail is sent: the server
// never mails an example.com address (it would bounce), and the check makes sure of that too.
//
// The publishing workflow runs this against the live site after every deploy (job "live-check"). It has
// to reach the site over the internet, which an assistant's cloud workspace cannot do; there, point it
// at the test copy instead:   node tools/check-live.mjs http://localhost:8766
// Each run uses two of the six sign-ups an hour that one place may make.
// Ends with "problems: 0" when all is well.
import { readFileSync } from 'node:fs';
import { promises as dns } from 'node:dns';
import { randomBytes, webcrypto } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { waitForServiceWorker } from './deploy-checks.mjs';
import { generatedCounts, scriptFault } from './build-guard.mjs';

const base = (process.argv[2] || 'https://tamaatlas.com').replace(/\/+$/, '');
const origin = new URL(base).origin;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const subtle = (globalThis.crypto || webcrypto).subtle;
const AGENT = 'tama-atlas-live-check (+https://github.com/Eran-Barak/tama-atlas/blob/main/tools/check-live.mjs)';
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

let problems = 0,
  checks = 0;
const failed = [];
const check = (name, ok, detail = '') => {
  checks++;
  if (ok) return console.log('ok       ' + name);
  problems++;
  failed.push(name);
  console.log('PROBLEM  ' + name + (detail ? '  ->  ' + detail : ''));
};

// The same recipe as stretch() in dist/account.js: the password itself is never sent.
async function stretch(email, password) {
  const enc = new TextEncoder();
  const key = await subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('tama-atlas-account-v1:' + email), iterations: 600000 }, key, 256);
  return Buffer.from(bits).toString('hex');
}

// One "device": it remembers its sign-in cookie between calls, like a browser.
function device() {
  let cookie = '';
  const call = async (path, body, { from = origin, type = 'application/json' } = {}) => {
    const post = body !== undefined;
    const headers = { accept: 'application/json', 'user-agent': AGENT };
    if (cookie) headers.cookie = cookie;
    if (post) {
      headers['content-type'] = type;
      headers.origin = from;
    }
    try {
      const res = await fetch(base + '/api/account' + path, {
        method: post ? 'POST' : 'GET',
        headers,
        body: post ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(30000),
      });
      const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
      const set = cookies.find((c) => c.startsWith('ta_s=')) || '';
      if (set) cookie = /Max-Age=0/i.test(set) ? '' : set.split(';')[0];
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch {
        /* not JSON: kept as text below */
      }
      return { status: res.status, body: data || {}, set, text };
    } catch (err) {
      return { status: 0, body: {}, set: '', text: 'no answer: ' + (err.cause?.code || err.message) };
    }
  };
  call.cookie = () => cookie;
  call.use = (kept) => (cookie = kept); // put back a cookie the server told this device to forget
  return call;
}
// Is the site's domain set up at Cloudflare for sending mail? Setting it up adds a bounce address under
// "cf-bounce", so looking for that in DNS tells: 'yes', 'no', or 'unknown' (a test copy, or the lookup failed).
async function mailRecords(host) {
  if (!host.includes('.') || /^[\d.:]+$/.test(host)) return 'unknown';
  const apex = host.replace(/^www\./, ''),
    name = 'cf-bounce.' + apex;
  const look = (ask) =>
    ask.then(
      (found) => (found.length ? 'yes' : 'no'),
      (err) => (['ENOTFOUND', 'ENODATA'].includes(err.code) ? 'no' : 'unknown'),
    );
  const [mx, txt, works] = await Promise.all([look(dns.resolveMx(name)), look(dns.resolveTxt(name)), look(dns.resolve(apex, 'AAAA'))]);
  if (mx === 'yes' || txt === 'yes') return 'yes';
  // "No" only counts if looking names up works at all here (the site's own name must be found).
  return works === 'yes' && mx === 'no' && txt === 'no' ? 'no' : 'unknown';
}
// What a mail provider checks before it trusts the reset email: the sending records Cloudflare added when the domain
// was onboarded (SPF and DKIM under cf-bounce) and the domain's DMARC policy. Only their state is reported, never
// their contents.
async function mailAuth(host) {
  if (!host.includes('.') || /^[\d.:]+$/.test(host)) return '';
  const apex = host.replace(/^www\./, '');
  const txt = (name) =>
    dns.resolveTxt(name).then(
      (rows) => rows.map((parts) => parts.join('')),
      (err) => (['ENOTFOUND', 'ENODATA'].includes(err.code) ? [] : null),
    );
  const [spf, dkim, dmarc] = await Promise.all([txt('cf-bounce.' + apex), txt('cf-bounce._domainkey.' + apex), txt('_dmarc.' + apex)]);
  const state = (rows, test, good) => (rows === null ? 'not looked up' : rows.some(test) ? good(rows.find(test)) : 'missing');
  return [
    'SPF ' +
      state(
        spf,
        (r) => /^v=spf1\b/i.test(r),
        (r) => (/include:_spf\.mx\.cloudflare\.net/i.test(r) ? 'ok' : 'present, without Cloudflare'),
      ),
    'DKIM ' +
      state(
        dkim,
        (r) => /\bv=DKIM1\b/i.test(r) && /\bp=[A-Za-z0-9+/]{100,}/.test(r),
        () => 'ok',
      ),
    'DMARC ' +
      state(
        dmarc,
        (r) => /^v=DMARC1\b/i.test(r),
        (r) => 'p=' + ((/\bp=(none|quarantine|reject)\b/i.exec(r) || [])[1] || '?'),
      ),
  ].join(', ');
}
// Whether mail to the site's contact address (contact@<domain>) can arrive: Cloudflare Email Routing puts its MX
// records on the domain itself once the owner turns it on. The address is printed on the site either way.
async function contactMail(host) {
  if (!host.includes('.') || /^[\d.:]+$/.test(host)) return '';
  const apex = host.replace(/^www\./, '');
  try {
    const mx = await dns.resolveMx(apex);
    return mx.some((r) => /\.mx\.cloudflare\.net$/i.test(r.exchange)) ? 'can receive mail' : 'has mail servers other than Cloudflare';
  } catch (err) {
    return ['ENOTFOUND', 'ENODATA'].includes(err.code) ? 'cannot receive mail yet (Email Routing not set up)' : 'not looked up';
  }
}
// What a reply looked like, for a problem line. The sign-in cookie is never printed.
const show = (r) => r.status + ' ' + r.text.replace(/\s+/g, ' ').slice(0, 220);

/* ---- 1. is the site serving this commit? ---- */
const versionOf = (text) => (/VERSION\s*=\s*"(tama-atlas-[0-9a-f]+)"/.exec(text) || [])[1] || '';
const expectedWorker = readFileSync(join(root, 'dist', 'sw.js'));
const mine = versionOf(expectedWorker.toString('utf8'));
const { bytes, problem } = await waitForServiceWorker(
  expectedWorker,
  () => fetch(base + '/sw.js?check=' + Date.now(), { headers: { 'user-agent': AGENT, 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30000) }),
  () => sleep(5000),
);
const served = bytes.toString('utf8');
check('the site serves the exact service worker for this release', Boolean(mine) && !problem,
  'expected ' + (mine || 'unknown') + ', received ' + (versionOf(served) || 'no version') + (problem ? ' (' + problem + ')' : ''));
// The version line alone was found in a file no browser could read (December 10, 2026: a merge collision left in sw.js).
const workerFault = served ? scriptFault(served, 'sw.js') : 'no file was received',
  workerLines = generatedCounts(served);
check(
  'a browser can read the service worker it is given (offline use, Add to Home Screen)',
  !workerFault && Object.values(workerLines).every((count) => count === 1),
  workerFault || Object.entries(workerLines).map(([name, count]) => name + ' × ' + count).join(', '),
);

/* ---- 2. one throwaway account, from sign-up to deletion ---- */
const email = 'live-check-' + randomBytes(8).toString('hex') + '@example.com',
  email2 = email.replace('@', '-moved@'); // the address it is changed to on the way
const pass2 = randomBytes(12).toString('hex');
const [key1, key2, key2b] = await Promise.all([stretch(email, randomBytes(12).toString('hex')), stretch(email, pass2), stretch(email2, pass2)]);
const A = device(),
  B = device();
let made = false,
  gone = false,
  resetOn = null,
  records = 'unknown',
  auth = '',
  contact = '';
// Every sign-up sent from here is noted, so that an account a faulty server should have refused is removed too.
const signUp = async (dev, body, how) => {
  const r = await dev('/signup', body, how);
  if (r.status === 201) made = true;
  return r;
};
try {
  let r = await A('/me');
  const up = r.status === 200 && r.body.email === null && typeof r.body.now === 'number';
  check('the account server answers', up, show(r));
  if (!up) throw new Error('the account server did not answer, so the rest was not tried');
  resetOn = r.body.reset === true;
  check("the server's clock agrees with this one", Math.abs(r.body.now - Date.now()) < 5 * 60000, 'it is ' + Math.round((r.body.now - Date.now()) / 1000) + ' seconds apart');

  r = await signUp(A, { email, key: key1, ageOk: true }, { from: 'https://elsewhere.example' });
  check('a request from another site is refused', r.status === 403, show(r));
  r = await signUp(A, 'email=' + encodeURIComponent(email), { type: 'application/x-www-form-urlencoded' });
  check('a form post is refused (JSON only)', r.status === 415, show(r));
  r = await signUp(A, { email, key: key1, ageOk: false });
  check('sign-up needs the age box', r.status === 400, show(r));
  r = await signUp(A, { email, key: key1, ageOk: true });
  check(
    'sign-up works',
    r.status === 201 && r.body.email === email,
    show(r) + (r.status === 429 ? ' (6 sign-ups an hour are allowed from one place; on the test copy, open /__test/reset and run this again)' : ''),
  );
  if (r.status !== 201) throw new Error('no account could be created, so the rest was not tried');
  check('no welcome email goes to a made-up address (it would bounce), and the account is not confirmed', r.body.mailed === false && r.body.confirmed === false, show(r));
  const c = r.set;
  check(
    'the sign-in cookie is HttpOnly, Secure, SameSite=Lax, for the account paths only, for 180 days',
    /^ta_s=[A-Za-z0-9_-]{20,}/.test(c) &&
      /;\s*HttpOnly/i.test(c) &&
      /;\s*Secure/i.test(c) &&
      /;\s*SameSite=Lax/i.test(c) &&
      /;\s*Path=\/api\/account(;|$)/i.test(c) &&
      /;\s*Max-Age=15552000/i.test(c),
    c.replace(/^ta_s=[^;]*/, 'ta_s=(hidden)'),
  );
  r = await signUp(B, { email, key: key2, ageOk: true });
  check('the same email cannot sign up twice', r.status === 409, show(r));
  r = await A('/me');
  check('signed in after sign-up', r.body.email === email && r.body.confirmed === false, show(r));
  r = await A('/confirm/send', {});
  check('asking for the confirmation email again sends nothing to a made-up address', r.status === 200 && r.body.mailed === false, show(r));
  r = await B('/confirm', { token: 'x'.repeat(43) });
  check('a made-up confirmation link is refused', r.status === 400 && /does not work any more/.test(r.body?.error || ''), show(r));

  const t0 = Date.now() - 60000;
  r = await A('/sync', { rev: 0, entries: { 'paradise-live-check': { v: 'one', t: t0 }, 'paradise-live-check-2': { v: '{"n":1}', t: t0 } } });
  check('the first save is accepted', r.status === 200 && r.body.rev === 1 && r.body.entries === undefined, show(r));

  // A refused update must leave the account's existing value and revision intact.
  r = await A('/sync', { rev: 1, entries: { 'paradise-live-check': { v: 'x'.repeat(100_001), t: t0 + 1 } } });
  check('an oversized progress update is reported to its sender', r.status === 413, 'status ' + r.status);

  r = await B('/sync', { rev: 0, entries: {} });
  check('saving needs a sign-in', r.status === 401, show(r));
  r = await B('/login', { email, key: key2 });
  check('a wrong password is refused', r.status === 401, show(r));
  r = await B('/login', { email: email.toUpperCase(), key: key1 });
  check('sign-in works on a second device', r.status === 200 && r.body.email === email, show(r));
  r = await B('/sync', { rev: 0, entries: {} });
  check(
    'the second device receives what the first one saved',
    r.status === 200 && r.body.rev === 1 && r.body.entries?.['paradise-live-check']?.v === 'one' && r.body.entries?.['paradise-live-check-2']?.v === '{"n":1}',
    show(r),
  );
  r = await B('/sync', { rev: 1, entries: { 'paradise-live-check': { v: 'two', t: t0 + 5000 } } });
  check('the second device saves a newer value', r.status === 200 && r.body.rev === 2 && r.body.entries === undefined, show(r));
  r = await A('/sync', { rev: 1, entries: { 'paradise-live-check': { v: 'older', t: t0 + 1000 }, 'paradise-live-check-3': { v: 'only-on-A', t: t0 + 2000 } } });
  const e = r.body.entries || {};
  check(
    'two devices saving at once: the later value wins and nothing is lost',
    r.status === 200 && r.body.rev === 3 && e['paradise-live-check']?.v === 'two' && e['paradise-live-check-2']?.v === '{"n":1}' && e['paradise-live-check-3']?.v === 'only-on-A',
    show(r),
  );

  // Two devices change the same saved thing, each starting from the same older value. Neither change may be
  // dropped: the server keeps both until a device says which one to keep. (A new browser sends, with each change,
  // the time of the value it was made from; that is "base". First written for pull request #40.)
  const both = 'paradise-live-conflict',
    t1 = Date.now() - 30000;
  const versionsOf = (reply) => reply.body.entries?.[both]?.versions || [];
  const holds = (reply, value) => versionsOf(reply).some((version) => version.v === value);
  r = await A('/sync', { rev: 3, entries: { [both]: { v: 'shared', t: t1, base: null } } });
  check('the first device saves a value both will start from', r.status === 200 && r.body.rev === 4, show(r));
  r = await B('/sync', { rev: 2, entries: {} });
  check('the second device receives that value', r.status === 200 && r.body.rev === 4 && r.body.entries?.[both]?.v === 'shared', show(r));
  r = await A('/sync', { rev: 4, entries: { [both]: { v: 'device A', t: t1 + 1000, base: t1 } } });
  check('the first device changes it', r.status === 200 && r.body.rev === 5, show(r));
  r = await B('/sync', { rev: 4, entries: { [both]: { v: 'device B', t: t1 + 2000, base: t1 } } });
  check('the second device changes it too, from the same start: both versions are kept', r.status === 200 && r.body.rev === 6 && holds(r, 'device A') && holds(r, 'device B'), show(r));
  r = await A('/sync', { rev: 5, entries: {} });
  check('the first device is shown both versions', r.status === 200 && r.body.rev === 6 && holds(r, 'device A') && holds(r, 'device B'), show(r));
  r = await A('/sync', { rev: 6, entries: {}, resolve: { [both]: 'device B' } });
  check('a device chooses one, and only that one stays', r.status === 200 && r.body.rev === 7 && r.body.entries?.[both]?.v === 'device B' && !versionsOf(r).length, show(r));
  r = await B('/sync', { rev: 6, entries: {} });
  check('the other device receives the chosen version', r.status === 200 && r.body.rev === 7 && r.body.entries?.[both]?.v === 'device B' && !versionsOf(r).length, show(r));

  // One device is never asked to choose between its own saves. A page put aside sends what changed as it goes and
  // never reads the answer; picked up again, it sends its next change with the starting time it had last seen, and
  // may send the first one again. The server tells the devices apart by their sign-ins. (The owner's report of
  // December 11: the choice came back after nearly every tap.)
  const own = 'paradise-live-own',
    t2 = Date.now() - 20000;
  const ownVersions = (reply) => reply.body.entries?.[own]?.versions || [];
  r = await A('/sync', { rev: 7, entries: { [own]: { v: 'phone 1', t: t2, base: null } } });
  check('a device saves a value of its own', r.status === 200 && r.body.rev === 8 && r.body.entries === undefined, show(r));
  r = await A('/sync', { rev: 8, entries: { [own]: { v: 'phone 2', t: t2 + 1000, base: t2 } } });
  check('…changes it', r.status === 200 && r.body.rev === 9 && r.body.entries === undefined, show(r));
  r = await A('/sync', { rev: 9, entries: { [own]: { v: 'phone 3', t: t2 + 2000, base: t2 } } });
  check('…and changes it again from an older starting time: saved, with nothing to choose', r.status === 200 && r.body.rev === 10 && r.body.entries === undefined, show(r));
  r = await B('/sync', { rev: 7, entries: {} });
  check('the other device receives that last change alone', r.status === 200 && r.body.rev === 10 && r.body.entries?.[own]?.v === 'phone 3' && !ownVersions(r).length, show(r));
  r = await B('/sync', { rev: 10, entries: { [own]: { v: 'tablet 4', t: t2 + 3000, base: t2 + 2000 } } });
  check('the other device carries on from it', r.status === 200 && r.body.rev === 11 && r.body.entries === undefined, show(r));
  r = await A('/sync', { rev: 10, entries: { [own]: { v: 'phone 3', t: t2 + 2000, base: t2 } } });
  check('the first device sends its last change again: nothing to choose, and it receives the newer one', r.status === 200 && r.body.rev === 11 && r.body.entries?.[own]?.v === 'tablet 4' && !ownVersions(r).length, show(r));

  r = await A('/password', { key: key2, newKey: key2 });
  check('changing the password needs the current one', r.status === 401, show(r));
  r = await A('/password', { key: key1, newKey: key2 });
  check('the password is changed', r.status === 200, show(r));
  r = await B('/me');
  check('a password change signs the other device out', r.status === 200 && r.body.email === null, show(r));
  r = await A('/me');
  check('…and keeps this one signed in', r.body.email === email, show(r));
  r = await B('/login', { email, key: key1 });
  check('the old password no longer works', r.status === 401, show(r));
  r = await B('/login', { email, key: key2 });
  check('the new password works', r.status === 200, show(r));
  r = await B('/sync', { rev: 0, entries: {} });
  check('saved progress is still there after the password change', r.status === 200 && r.body.entries?.['paradise-live-check']?.v === 'two', show(r));

  r = await A('/email', { email: email2, key: key1, newKey: key2b });
  check('changing the address needs the password', r.status === 401, show(r));
  r = await A('/email', { email: email2, key: key2, newKey: key2b });
  check(
    'the address is changed (and no email goes to a made-up one)',
    r.status === 200 && r.body.email === email2 && r.body.mailed === false && r.body.confirmed === false,
    show(r),
  );
  r = await B('/me');
  check('…which signs the other device out', r.status === 200 && r.body.email === null, show(r));
  r = await B('/login', { email, key: key2 });
  check('the old address no longer signs in', r.status === 401, show(r));
  r = await B('/login', { email: email2, key: key2b });
  check('the new one does, with the same password', r.status === 200 && r.body.email === email2, show(r));
  r = await B('/sync', { rev: 0, entries: {} });
  check('saved progress stays with the account', r.status === 200 && r.body.entries?.['paradise-live-check']?.v === 'two', show(r));

  r = await B('/reset/confirm', { token: 'x'.repeat(43), email, key: key1 });
  check('a made-up reset link is refused', r.status === 400, show(r));
  r = await B('/reset/check', { token: 'x'.repeat(43) });
  check('…and the page opened from it is told so before anything is typed', r.status === 400 && /does not work any more/.test(r.body?.error || ''), show(r));
  records = await mailRecords(new URL(base).hostname);
  auth = resetOn ? await mailAuth(new URL(base).hostname).catch(() => '') : '';
  contact = await contactMail(new URL(base).hostname).catch(() => '');
  if (!resetOn) {
    r = await B('/reset/request', { email });
    check('reset by email says it is not switched on', r.status === 503, show(r));
  } else if (process.env.LIVE_CHECK_RESET === 'refusal' && records === 'no') {
    // Asked for by hand, once, while the domain was known not to be set up for sending: the mail service refuses, so
    // nothing goes out, and the visitor must be told that reset is not switched on.
    r = await B('/reset/request', { email });
    check('reset by email: the domain cannot send yet, and the visitor is told it is not switched on', r.status === 503 && /not switched on/.test(r.body.error || ''), show(r));
  } // Otherwise no reset is asked for here, ever: it would send a real email to an address nobody reads.

  let kept = B.cookie();
  r = await B('/logout', {});
  check('signing out works', r.status === 200 && B.cookie() === '', show(r));
  B.use(kept);
  r = await B('/me');
  check('…and a copy of the old cookie is worth nothing afterwards', r.status === 200 && r.body.email === null, show(r));

  r = await A('/delete', { key: key2 });
  check('deleting needs the right password', r.status === 401, show(r));
  kept = A.cookie();
  r = await A('/delete', { key: key2b });
  gone = r.status === 200;
  check('the account is deleted', gone && A.cookie() === '', show(r));
  A.use(kept);
  r = await A('/me');
  check('…and its sign-in is gone with it', r.status === 200 && r.body.email === null, show(r));
  r = await B('/login', { email: email2, key: key2b });
  check('a deleted account cannot sign in', r.status === 401, show(r));
  if (r.status === 200) gone = false; // still there after all: try once more below
} catch (err) {
  check('the walk reached its end', false, err.message);
} finally {
  if (made && !gone) {
    // Something went wrong on the way. Remove the throwaway account all the same.
    for (const [address, key] of [
      [email2, key2b],
      [email, key2],
      [email, key1],
    ]) {
      const C = device();
      if ((await C('/login', { email: address, key })).status === 200 && (await C('/delete', { key })).status === 200) gone = true;
      if (gone) break;
    }
    check('the throwaway account was removed afterwards', gone, email + ' (or ' + email2 + ') is still in the database; it holds nothing personal and can be deleted there');
  }
}

console.log(checks + ' checks on ' + base);
console.log('problems:', problems);
if (process.env.GITHUB_ACTIONS) {
  // One line that shows up on the commit, so the result can be read without opening the log.
  const clean = (s) => s.replace(/%/g, '%25').replace(/\r?\n/g, ' ');
  if (problems) console.log('::error title=Live check::' + clean(problems + ' of ' + checks + ' checks failed on ' + base + ': ' + failed.join('; ')));
  else
    console.log(
      '::notice title=Live check::' +
        clean(
          checks +
            ' checks passed on ' +
            base +
            '. It serves ' +
            mine +
            '. Its service worker can be read. A throwaway account was created, used on two devices (two competing saves were both kept, then one chosen) and deleted. Reset by email is ' +
            (resetOn ? 'on' : 'off') +
            '; mail records for sending from this domain: ' +
            (records === 'yes' ? 'in place' : records === 'no' ? 'not there yet' : 'not looked up') +
            (auth ? ' (' + auth + ')' : '') +
            '.' +
            (contact ? ' The contact address ' + contact + '.' : ''),
        ),
    );
}
process.exit(problems ? 1 : 0);
