#!/usr/bin/env node
// Account server check:   node tools/check-account.mjs
// Runs worker/index.js directly (no browser, no network) against the local SQL stand-in and walks
// every account path: sign up, sign in, saved progress from two devices, change password, reset by
// email, delete, the limits, and the refusals. Ends with "problems: 0" when all is well.
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localD1 } from './d1-local.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { default: worker } = await import(join(root, 'worker', 'index.js'));
const { mergeEntries, cleanEntries, cleanEmail } = await import(join(root, 'worker', 'account.js'));

let problems = 0,
  checks = 0;
const check = (name, ok, detail = '') => {
  checks++;
  if (!ok) {
    problems++;
    console.log('PROBLEM', name, detail);
  }
};
const key = (password) => createHash('sha256').update(password).digest('hex'); // stands in for the browser's stretching
const mail = [];
const makeEnv = (extra = {}) => ({ DB: localD1(), EMAIL: { send: async (m) => (mail.push(m), { messageId: 'x' }) }, SYNC: null, ASSETS: null, ...extra });

// One "device": remembers its cookie between calls.
function device(env, ip = '198.51.100.1') {
  let cookie = '';
  return async (path, body, { method = body === undefined ? 'GET' : 'POST', origin = 'http://localhost', type = 'application/json' } = {}) => {
    const headers = { 'cf-connecting-ip': ip };
    if (cookie) headers.cookie = cookie;
    if (origin) headers.origin = origin;
    if (method !== 'GET') headers['content-type'] = type;
    const res = await worker.fetch(new Request('http://localhost/api/account' + path, { method, headers, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, body: await res.json().catch(() => null), set };
  };
}

/* ---- small pieces ---- */
check('email is trimmed and lower-cased', cleanEmail('  Mimi@Example.COM ') === 'mimi@example.com');
check('bad emails are refused', [null, '', 'a', 'a@b', 'a b@c.de', '@c.de', 'a@.de'].every((e) => cleanEmail(e) === null));
{
  const a = { 'paradise-x': { v: 'old', t: 10 }, 'paradise-y': { v: 'keep', t: 50 } };
  const b = { 'paradise-x': { v: 'new', t: 20 }, 'paradise-y': { v: 'stale', t: 5 }, 'paradise-z': { v: null, t: 7 } };
  const ab = mergeEntries(a, b).out,
    ba = mergeEntries(b, a).out;
  check('merge keeps the later entry for each key', ab['paradise-x'].v === 'new' && ab['paradise-y'].v === 'keep' && ab['paradise-z'].v === null);
  check('merge gives the same answer in either order', JSON.stringify(Object.entries(ab).sort()) === JSON.stringify(Object.entries(ba).sort()));
  check('merging the same thing again changes nothing', mergeEntries(ab, b).changed === false);
  const tie = mergeEntries({ k: { v: 'a', t: 1 } }, { k: { v: 'b', t: 1 } }).out.k.v;
  check('equal times are settled the same way on both sides', tie === mergeEntries({ k: { v: 'b', t: 1 } }, { k: { v: 'a', t: 1 } }).out.k.v);
  const cleaned = cleanEntries({ 'paradise-ok': { v: 'x', t: 9e15 }, evil: { v: 'x', t: 1 }, 'paradise-bad': { v: 5, t: 1 }, 'paradise-none': { v: 'x' } }, 1000);
  check('only well-formed guide keys are kept, and a clock that runs ahead is pulled back', Object.keys(cleaned).join() === 'paradise-ok' && cleaned['paradise-ok'].t === 1000 + 300000);
  const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => ['paradise-k' + i, { v: 'x', t: 1 }]));
  check('too many keys are refused', cleanEntries(many, 1000) === null);
}

/* ---- sign up ---- */
const env = makeEnv();
const A = device(env),
  B = device(env, '198.51.100.2');
let r = await A('/me');
check('signed out at first', r.status === 200 && r.body.email === null && r.body.reset === true);
r = await A('/signup', { email: 'not-an-email', key: key('pw'), ageOk: true });
check('sign up refuses a bad email', r.status === 400);
r = await A('/signup', { email: 'mimi@example.com', key: key('pw'), ageOk: false });
check('sign up needs the age box', r.status === 400 && /age/.test(r.body.error));
r = await A('/signup', { email: 'mimi@example.com', key: 'short', ageOk: true });
check('sign up refuses a malformed key', r.status === 400);
r = await A('/signup', { email: ' Mimi@Example.com ', key: key('first password'), ageOk: true });
check('sign up works', r.status === 201 && r.body.email === 'mimi@example.com', JSON.stringify(r));
check('the cookie is HttpOnly, Secure, SameSite and scoped to the account paths', /HttpOnly/.test(r.set) && /Secure/.test(r.set) && /SameSite=Lax/.test(r.set) && /Path=\/api\/account/.test(r.set));
r = await B('/signup', { email: 'mimi@example.com', key: key('other'), ageOk: true });
check('the same email cannot sign up twice', r.status === 409);
r = await A('/me');
check('signed in after sign up', r.body.email === 'mimi@example.com');
const stored = env.DB.raw.prepare('SELECT * FROM users').get();
check('the database holds no password and no key', !JSON.stringify(stored).includes(key('first password')) && stored.hash.length === 64 && stored.salt.length === 64 && stored.age_ok > 0);
check('the database holds only a hash of the session token', !JSON.stringify(env.DB.raw.prepare('SELECT * FROM sessions').all()).includes(r.set || 'ta_s=never'));

/* ---- sign in ---- */
r = await B('/login', { email: 'mimi@example.com', key: key('wrong') });
check('wrong password is refused', r.status === 401);
const wrongText = r.body.error;
r = await B('/login', { email: 'nobody@example.com', key: key('wrong') });
check('an unknown email gets the same answer as a wrong password', r.status === 401 && r.body.error === wrongText);
r = await B('/login', { email: 'MIMI@example.com', key: key('first password') });
check('sign in works on a second device', r.status === 200 && r.body.email === 'mimi@example.com');

/* ---- saved progress from two devices ---- */
const t0 = Date.now() - 100000;
r = await A('/sync', { rev: 0, entries: { 'paradise-run': { v: 'A1', t: t0 }, 'paradise-theme': { v: 'dark', t: t0 } } });
check('first save: accepted, nothing to send back', r.status === 200 && r.body.rev === 1 && r.body.entries === undefined, JSON.stringify(r.body));
r = await B('/sync', { rev: 0, entries: {} });
check('second device receives everything', r.body.rev === 1 && r.body.entries['paradise-run'].v === 'A1' && r.body.entries['paradise-theme'].v === 'dark');
r = await B('/sync', { rev: 1, entries: { 'paradise-run': { v: 'B2', t: t0 + 5000 } } });
check('second device saves a newer value', r.body.rev === 2 && r.body.entries === undefined);
r = await A('/sync', { rev: 1, entries: { 'paradise-run': { v: 'A-older', t: t0 + 1000 }, 'paradise-sim-v1': { v: '{"big":true}', t: t0 + 2000 } } });
check('first device: its older value loses, its new key is kept, and it is sent the whole map', r.body.rev === 3 && r.body.entries['paradise-run'].v === 'B2' && r.body.entries['paradise-sim-v1'].v === '{"big":true}', JSON.stringify(r.body));
r = await A('/sync', { rev: 3, entries: {} });
check('nothing new: same rev, nothing sent', r.body.rev === 3 && r.body.entries === undefined);
r = await B('/sync', { rev: 2, entries: { 'paradise-theme': { v: null, t: t0 + 9000 } } });
check('a removed key travels as an empty entry', r.body.rev === 4 && r.body.entries['paradise-theme'].v === null && r.body.entries['paradise-sim-v1'].v === '{"big":true}');
r = await A('/sync', { rev: 3, entries: { 'paradise-run': { v: 'future', t: Date.now() + 9e9 } } });
const saved = JSON.parse(env.DB.raw.prepare('SELECT data FROM saves').get().data);
check('a time far in the future is pulled back to about now', saved['paradise-run'].v === 'future' && saved['paradise-run'].t < Date.now() + 6 * 60000);
r = await A('/sync', { rev: 5, entries: { 'not-ours': { v: 'x', t: 1 } } });
check('keys that are not the guide\'s are ignored', r.status === 200 && !JSON.stringify(JSON.parse(env.DB.raw.prepare('SELECT data FROM saves').get().data)).includes('not-ours'));
r = await A('/sync', { rev: 5, entries: 'nonsense' });
check('malformed saved data is refused', r.status === 400);
r = await A('/sync', { rev: 5, entries: { 'paradise-big': { v: 'x'.repeat(100001), t: 5 } } });
check('an oversized value is ignored', r.status === 200 && !('paradise-big' in JSON.parse(env.DB.raw.prepare('SELECT data FROM saves').get().data)));
{
  const C = device(env);
  r = await C('/sync', { rev: 0, entries: {} });
  check('saving needs a sign-in', r.status === 401);
}

/* ---- refusals ---- */
r = await A('/sync', { rev: 0, entries: {} }, { origin: 'https://evil.example' });
check('a request from another site is refused', r.status === 403);
r = await A('/login', undefined, { method: 'GET' });
check('GET is refused where POST is needed', r.status === 405);
r = await A('/login', 'email=a', { type: 'application/x-www-form-urlencoded' });
check('a form post is refused (JSON only)', r.status === 415);
r = await A('/login', '{broken');
check('broken JSON is refused', r.status === 400);
r = await A('/nothing', {});
check('unknown path', r.status === 404);

/* ---- change password ---- */
r = await A('/password', { key: key('nope'), newKey: key('second password') });
check('changing needs the current password', r.status === 401);
r = await A('/password', { key: key('first password'), newKey: key('second password') });
check('password changed', r.status === 200);
r = await B('/me');
check('other devices are signed out by a password change', r.body.email === null);
r = await A('/me');
check('this device stays signed in', r.body.email === 'mimi@example.com');
r = await B('/login', { email: 'mimi@example.com', key: key('first password') });
check('the old password no longer works', r.status === 401);
r = await B('/login', { email: 'mimi@example.com', key: key('second password') });
check('the new password works', r.status === 200);

/* ---- reset by email ---- */
mail.length = 0;
r = await B('/reset/request', { email: 'nobody@example.com' });
check('reset for an unknown address: same answer, no mail', r.status === 200 && mail.length === 0);
r = await B('/reset/request', { email: 'mimi@example.com' });
check('reset mail is sent', r.status === 200 && mail.length === 1 && mail[0].to === 'mimi@example.com' && /reset/i.test(mail[0].subject));
check('…and the page is told who sends it, so the visitor can look for it', r.body.from === 'account@tamaatlas.com' && mail[0].from.email === r.body.from && mail[0].from.name === 'Tama Atlas');
const token = (/#account\/reset\/([A-Za-z0-9_-]+)/.exec(mail[0]?.text || '') || [])[1] || '';
check('the mail carries a link and no password', token.length > 20 && mail[0].html.includes(token) && !mail[0].text.includes(key('second password')));
{
  // What mail providers look at: a whole HTML page next to a plain version that says the same, and links that only
  // go to the site, with the address shown as text being exactly the address linked to.
  const m = mail[0],
    link = (/https?:\/\/\S+#account\/reset\/\S+/.exec(m.text) || [])[0] || '';
  const hrefs = [...m.html.matchAll(/href="([^"]+)"/g)].map((x) => x[1]);
  check('the reset email is a whole HTML page with a plain version beside it', /^<!doctype html><html lang="en">/.test(m.html) && /<title>[^<]+<\/title>/.test(m.html) && m.text.length > 100);
  check('…whose links all go to the site, and whose visible address is the address linked to', hrefs.length === 3 && hrefs.every((h) => h.startsWith('http://localhost/') || h === 'https://tamaatlas.com/') && m.html.includes('>' + link + '</a>'), hrefs.join(' '));
  const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&middot;/g, ' ').replace(/\s+/g, ' ');
  const sentences = m.text.split(/\n+/).filter((line) => line.length > 30 && !line.startsWith('http'));
  check('…and the two versions say the same', sentences.length >= 3 && sentences.every((line) => words(m.html).includes(line)), sentences.join(' | '));
  check('…with no pictures, scripts or forms in it', !/<(img|script|form|iframe)\b/i.test(m.html));
  // On the real site the link always points at tamaatlas.com, even when the request came in on another address.
  const elsewhere = makeEnv();
  const at = (host, path, body) =>
    worker.fetch(new Request('https://' + host + '/api/account' + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://' + host, 'cf-connecting-ip': '198.51.100.9' }, body: JSON.stringify(body) }), elsewhere); // prettier-ignore
  const before = mail.length;
  await at('tama-atlas.example.workers.dev', '/signup', { email: 'far@example.com', key: key('pw'), ageOk: true });
  await at('tama-atlas.example.workers.dev', '/reset/request', { email: 'far@example.com' });
  await at('www.tamaatlas.com', '/reset/request', { email: 'far@example.com' });
  const links = mail.slice(before).map((x) => (/\S+#account\/reset\//.exec(x.text) || [''])[0]);
  check('the link in the email always goes to https://tamaatlas.com, whichever address the request came in on', links.length === 2 && links.every((l) => l === 'https://tamaatlas.com/#account/reset/'), links.join(' '));
}
check('the database holds only a hash of the reset token', !JSON.stringify(env.DB.raw.prepare('SELECT * FROM resets').all()).includes(token));
const C = device(env, '198.51.100.3');
r = await C('/reset/check', { token });
check('the page can ask which account a link is for', r.status === 200 && r.body.email === 'mimi@example.com', JSON.stringify(r.body));
r = await C('/reset/check', { token: 'x'.repeat(43) });
check('…a made-up link gets "does not work any more"', r.status === 400 && /does not work any more/.test(r.body.error));
r = await C('/reset/check', { token: '../etc' });
check('…and so does anything that is not a link at all', r.status === 400);
r = await C('/reset/confirm', { token, email: 'someone-else@example.com', key: key('third password') });
check('the link only works with its own email address', r.status === 400);
r = await C('/reset/confirm', { token: 'x'.repeat(43), email: 'mimi@example.com', key: key('third password') });
check('a made-up link is refused', r.status === 400);
r = await C('/reset/confirm', { token, email: 'mimi@example.com', key: key('third password') });
check('reset works and signs this device in (asking about the link first did not use it up)', r.status === 200 && (await C('/me')).body.email === 'mimi@example.com');
r = await C('/reset/check', { token });
check('a used link: asking about it says it does not work any more', r.status === 400 && /does not work any more/.test(r.body.error));
check('a reset signs the other devices out', (await A('/me')).body.email === null && (await B('/me')).body.email === null);
r = await B('/reset/confirm', { token, email: 'mimi@example.com', key: key('fourth') });
check('a link works once', r.status === 400);
r = await B('/login', { email: 'mimi@example.com', key: key('third password') });
check('the reset password works', r.status === 200);
r = await C('/sync', { rev: 0, entries: {} });
check('saved progress survives a reset', r.body.entries['paradise-sim-v1'].v === '{"big":true}');
{
  await B('/reset/request', { email: 'mimi@example.com' });
  const t2 = (/#account\/reset\/([A-Za-z0-9_-]+)/.exec(mail[mail.length - 1].text) || [])[1];
  r = await C('/reset/check', { token: t2 });
  check('a fresh link works until it is an hour old…', r.status === 200);
  env.DB.raw.prepare('UPDATE resets SET expires = ?').run(Date.now() - 1);
  r = await C('/reset/check', { token: t2 });
  check('…then asking about it says it does not work any more', r.status === 400);
  r = await C('/reset/confirm', { token: t2, email: 'mimi@example.com', key: key('fifth') });
  check('an old link is refused', r.status === 400);
  // The mail service says no. While the domain is not set up for sending, that reads as "not switched on";
  // any other refusal as "could not be sent just now". Either way the link is withdrawn.
  const refusal = (code) =>
    makeEnv({
      EMAIL: {
        send: async () => {
          throw Object.assign(new Error('refused'), { code });
        },
      },
    });
  for (const [code, says] of [
    ['E_SENDER_DOMAIN_NOT_CONFIGURED', /not switched on/],
    ['E_SENDER_DOMAIN_NOT_AVAILABLE', /not switched on/],
    ['E_RECIPIENT_NOT_ALLOWED', /not switched on/],
    ['E_DELIVERY_FAILED', /could not be sent/],
  ]) {
    const refusing = refusal(code);
    const R = device(refusing, '198.51.100.7');
    await R('/signup', { email: 'mail@example.com', key: key('pw'), ageOk: true });
    r = await R('/reset/request', { email: 'mail@example.com' });
    check('a reset mail the service refuses (' + code + '): the visitor is told the right thing, and the link is withdrawn', r.status === 503 && says.test(r.body.error) && refusing.DB.raw.prepare('SELECT count(*) n FROM resets').get().n === 0, JSON.stringify(r.body));
    r = await R('/reset/request', { email: 'nobody@example.com' });
    check('…while an address without an account still gets the usual answer', r.status === 200);
  }
  {
    // Some refusals carry their code only in the message.
    const env3 = makeEnv({ EMAIL: { send: async () => { throw new Error('E_EMAIL_SENDING_NOT_READY: Email Sending setup in progress'); } } }); // prettier-ignore
    const R = device(env3, '198.51.100.8');
    await R('/signup', { email: 'mail@example.com', key: key('pw'), ageOk: true });
    r = await R('/reset/request', { email: 'mail@example.com' });
    check('a refusal whose code is only in its message is understood too', r.status === 503 && /not switched on/.test(r.body.error), JSON.stringify(r.body));
  }
  const noMail = makeEnv({ EMAIL: undefined });
  r = await device(noMail)('/reset/request', { email: 'mimi@example.com' });
  check('with no email service the reset says it is not switched on', r.status === 503 && (await device(noMail)('/me')).body.reset === false);
}

/* ---- limits ---- */
{
  const env2 = makeEnv(),
    D = device(env2, '203.0.113.9');
  await D('/signup', { email: 'limit@example.com', key: key('pw'), ageOk: true });
  let last = 0;
  for (let i = 0; i < 12; i++) last = (await D('/login', { email: 'limit@example.com', key: key('guess' + i) })).status;
  check('repeated wrong passwords are slowed down', last === 429);
  r = await device(env2, '203.0.113.10')('/login', { email: 'limit@example.com', key: key('pw') });
  check('…for that account from anywhere, for a while', r.status === 429);
  env2.DB.raw.prepare('UPDATE limits SET until = ?').run(Date.now() - 1);
  r = await device(env2, '203.0.113.10')('/login', { email: 'limit@example.com', key: key('pw') });
  check('…and allowed again later', r.status === 200);
  const stale = env2.DB.raw.prepare('SELECT count(*) n FROM limits WHERE until < ?').get(Date.now()).n;
  check('counts that have run out are erased by the next sign-in (the privacy page says so)', stale === 0 && env2.DB.raw.prepare('SELECT count(*) n FROM limits').get().n > 0, 'left: ' + stale);
  let made = 0;
  for (let i = 0; i < 9; i++) if ((await device(env2, '203.0.113.11')('/signup', { email: 'many' + i + '@example.com', key: key('pw'), ageOk: true })).status === 201) made++;
  check('sign-ups from one place are limited', made === 6, 'made ' + made);
}

/* ---- delete ---- */
r = await C('/delete', { key: key('wrong') });
check('deleting needs the password', r.status === 401 && env.DB.raw.prepare('SELECT count(*) n FROM users').get().n === 1);
r = await C('/delete', { key: key('third password') });
const left = ['users', 'sessions', 'saves', 'resets'].map((t) => env.DB.raw.prepare('SELECT count(*) n FROM ' + t).get().n);
check('deleting removes the account and everything kept for it', r.status === 200 && left.every((n) => n === 0), left.join());
check('signed out after deleting', (await C('/me')).body.email === null);
r = await B('/login', { email: 'mimi@example.com', key: key('third password') });
check('a deleted account cannot sign in', r.status === 401);
r = await B('/signup', { email: 'mimi@example.com', key: key('again'), ageOk: true });
check('the address can sign up afresh afterwards', r.status === 201);

/* ---- not set up ---- */
r = await device({ DB: undefined, SYNC: null, ASSETS: null })('/me');
check('without a database the server says accounts are not set up', r.status === 503);

console.log(checks + ' checks');
console.log('problems:', problems);
process.exit(problems ? 1 : 0);
