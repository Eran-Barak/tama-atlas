// Release checks shared by the deploy and live-check jobs. The CLI prints a decision only.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function currentRelease(sha, refs) {
  const main = /^([0-9a-f]{64})\trefs\/heads\/main$/.exec(refs.trim());
  if (!main || !/^[0-9a-f]{64}$/.test(sha)) throw new Error('Could not establish the release commit and current main.');
  return main[1] === sha;
}

export function tokenState(http, text) {
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return 'unknown';
  }
  if (http === 200 && body?.success === true) {
    if (body.result?.status === 'active') return 'active';
    if (['disabled', 'expired'].includes(body.result?.status)) return 'rejected';
  }
  if ([400, 401, 403].includes(http) && body?.success === false && Array.isArray(body.errors) &&
      body.errors.some(error => /invalid (api |access )?token|authentication error/i.test(error?.message || ''))) return 'rejected';
  return 'unknown';
}

// The version in sw.js hashes the other assets. Its own behavior can change while that stamp
// stays the same. Wait for the full response body, after normal HTTP content decoding.
export async function waitForServiceWorker(expected, fetchWorker, pause) {
  let bytes = Buffer.alloc(0), problem = '';
  for (let tries = 0; tries < 12; tries++) {
    if (tries) await pause();
    try {
      const res = await fetchWorker();
      bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
      if (res.ok && bytes.equals(expected)) return { bytes, problem: '' };
      problem = res.ok ? 'service-worker bytes differ' : 'HTTP ' + res.status;
    } catch (err) {
      bytes = Buffer.alloc(0);
      problem = 'no answer: ' + (err.cause?.code || err.message);
    }
  }
  return { bytes, problem };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, status, file] = process.argv.slice(2);
  if (action === 'current') {
    const refs = execFileSync('git', ['ls-remote', '--exit-code', 'origin', 'refs/heads/main'], { encoding: 'utf8' });
    const current = currentRelease(process.env.GITHUB_SHA, refs);
    if (!current) console.error('::notice title=Release superseded::Main has advanced beyond ' + process.env.GITHUB_SHA + '.');
    console.log(current);
  } else if (action === 'token-state') {
    console.log(tokenState(Number(status), readFileSync(file, 'utf8')));
  } else {
    throw new Error('Expected current or token-state.');
  }
}
