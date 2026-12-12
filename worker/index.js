// Tama Atlas Worker. The site itself is static files served from dist/ by Cloudflare.
// This script only answers /api/* (see run_worker_first in wrangler.toml).
//
// Device sync: one device sends its saved data and gets a short code; another device enters the
// code within 24 hours and receives the data once. The copy is deleted as soon as it is claimed,
// or after 24 hours if nobody claims it. It needs no account.
//
// Accounts (optional): /api/account/* is answered by account.js. No tracking either way.

import { handleAccount } from './account.js';

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // no 0/O, 1/I/L or U, easy to read aloud
const CODE_LENGTH = 8;
const TTL_SECONDS = 24 * 60 * 60;
const MAX_BODY = 300_000;
const MAX_VALUE = 100_000;
const KEY_PATTERN = /^paradise-[a-z0-9-]{1,60}$/;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  let code = '';
  for (const b of bytes) code += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return code;
}

export function normalizeCode(raw) {
  const code = String(raw || '')
    .toUpperCase()
    .replace(/[\s-]/g, '');
  return code.length === CODE_LENGTH && [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null;
}

// Ignore unrelated storage. Every guide section must fit before a transfer code can be issued.
export function cleanBackup(parsed) {
  if (!parsed || parsed.app !== 'tama-atlas' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) return null;
  const data = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (!KEY_PATTERN.test(key)) continue;
    if (typeof value !== 'string') return { error: 'A saved section is not text. No transfer code was created.', status: 400 };
    if (value.length > MAX_VALUE) return { error: 'A saved section exceeds the transfer code limit. Use Download backup in My Tama to move the complete file.', status: 413 };
    data[key] = value;
  }
  if (!Object.keys(data).length) return null;
  return { app: 'tama-atlas', version: 1, exported: new Date().toISOString(), data };
}

async function readJson(request) {
  const type = request.headers.get('content-type') || '';
  if (!type.includes('application/json')) return { error: 'Send JSON.', status: 415 };
  const text = await request.text();
  if (text.length > MAX_BODY) return { error: 'That is too much data for a Tama Atlas backup.', status: 413 };
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { error: 'That is not valid JSON.', status: 400 };
  }
}

async function send(request, env) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, body.status);
  const backup = cleanBackup(body.value);
  if (!backup) return json({ error: 'There is nothing saved to send yet.' }, 400);
  if (backup.error) return json({ error: backup.error }, backup.status);
  let code = '';
  for (let tries = 0; tries < 4 && !code; tries++) {
    const candidate = newCode();
    if ((await env.SYNC.get(candidate)) === null) code = candidate;
  }
  if (!code) return json({ error: 'Could not make a code. Try again.' }, 503);
  await env.SYNC.put(code, JSON.stringify(backup), { expirationTtl: TTL_SECONDS });
  return json({ code, expires: new Date(Date.now() + TTL_SECONDS * 1000).toISOString() }, 201);
}

async function claim(request, env) {
  const body = await readJson(request);
  if (body.error) return json({ error: body.error }, body.status);
  const code = normalizeCode(body.value && body.value.code);
  if (!code) return json({ error: 'A code is 8 letters and numbers, like 4KQ7-M2XP.' }, 400);
  const stored = await env.SYNC.get(code);
  if (stored === null) return json({ error: 'That code was not found. It may be mistyped, already used, or older than 24 hours.' }, 404);
  await env.SYNC.delete(code);
  return json(JSON.parse(stored));
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/sync' || pathname === '/api/sync/claim') {
      if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405);
      if (!env.SYNC) return json({ error: 'Sync is not set up on this server.' }, 503);
      try {
        return pathname === '/api/sync' ? await send(request, env) : await claim(request, env);
      } catch {
        return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500);
      }
    }
    if (pathname.startsWith('/api/account/')) {
      try {
        return await handleAccount(request, env, ctx);
      } catch {
        return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500);
      }
    }
    if (pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    return env.ASSETS.fetch(request);
  },
};
