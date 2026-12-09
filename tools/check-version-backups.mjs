// Exercise the decisions and immutable-ref writes without credentials or network requests.
import assert from 'node:assert/strict';
import { planBackup, savePlan, saveTag, settle } from './backup-versions.mjs';

settle.waits = [0, 0, 0, 0]; // the same retries as on GitHub, without the pauses

const sha = n => n.toString(16).padStart(64, '0');
const commit = (n, ...parents) => ({ sha: sha(n), parents: parents.map(p => ({ sha: sha(p) })) });
const graph = new Map(Array.from({ length: 11 }, (_, i) => [sha(i + 1), commit(i + 1, ...(i ? [i] : []))]));
graph.set(sha(12), commit(12, 10, 11));
const compare = new Map([
  [[sha(9), sha(12)].join('...'), [10, 11, 12]],
  [[sha(11), sha(12)].join('...'), [12]],
]);
const history = async (method, path) => {
  assert.equal(method, 'GET');
  if (path === 'git/ref/heads/main') return { object: { sha: sha(9) } };
  if (path.includes(sha(9) + '...' + sha(1))) return { status: 'behind', commits: [], total_commits: 0 };
  if (path.startsWith('git/commits/')) {
    const row = graph.get(path.split('/').pop());
    assert.ok(row);
    return row;
  }
  const ids = path.match(/^compare\/(.*?)\?per_page=100&page=1$/)?.[1];
  const rows = compare.get(ids);
  assert.ok(rows, 'unexpected comparison ' + path);
  return { status: 'ahead', total_commits: rows.length, commits: rows.map(n => graph.get(sha(n))) };
};

const push = { repository: { full_name: 'Eran-Barak/tama-atlas' }, ref: 'refs/heads/main', before: sha(9), after: sha(12) };
const plan = await planBackup(history, 'push', push, sha(12));
assert.equal(plan.prefix, 'recovery');
assert.deepEqual([...plan.points.keys()], [9, 12, 8, 7, 6, 5, 4, 3, 2, 10].map(sha));
assert.equal(plan.points.has(sha(11)), false, 'a side-branch commit is not an intermediate main tip');
const force = await planBackup(history, 'push', { ...push, forced: true }, sha(12));
assert.deepEqual([...force.points.keys()], [9, 12, 8, 7, 6, 5, 4, 3, 2].map(sha));
for (const n of [40, 64]) {
  const first = await planBackup(history, 'push', { ...push, before: '0'.repeat(n) }, sha(12));
  assert.deepEqual([...first.points.keys()], [sha(12)]);
}
assert.equal(await planBackup(history, 'push', { ...push, deleted: true }, sha(12)), null);
assert.equal(await planBackup(history, 'push', { ...push, ref: 'refs/tags/example' }, sha(12)), null);
assert.equal(await planBackup(history, 'push', { ...push, repository: { full_name: 'external/fork' } }, sha(12)), null);
const branchPush = { ...push, ref: 'refs/heads/feature/feeding-plan', forced: true };
const savedBranch = await planBackup(history, 'push', branchPush, sha(12));
assert.equal(savedBranch.prefix, 'draft-recovery');
assert.deepEqual([...savedBranch.points.keys()], [sha(9), sha(12)]);
const firstBranch = await planBackup(history, 'push', { ...branchPush, before: '0'.repeat(64) }, sha(12));
assert.deepEqual([...firstBranch.points.keys()], [sha(12), sha(9), sha(10)]);
assert.equal(firstBranch.points.get(sha(9)), 'Working branch base');
assert.equal(firstBranch.points.get(sha(10)), 'Intermediate working version');
const worked = await planBackup(history, 'push', { ...branchPush, forced: false }, sha(12));
assert.deepEqual([...worked.points.keys()], [sha(9), sha(12), sha(10)]);
assert.equal(worked.points.has(sha(11)), false);
const unavailable = await planBackup(async (method, path) => {
  if (path.startsWith('compare/')) throw Object.assign(new Error('Missing ancestry'), { status: 404 });
  return history(method, path);
}, 'push', { ...branchPush, before: '0'.repeat(64) }, sha(12));
assert.deepEqual([...unavailable.points.keys()], [sha(12), sha(10)]);
assert.equal(unavailable.points.get(sha(10)), 'First parent of new branch');
assert.ok(unavailable.notes.length);
assert.deepEqual(unavailable.errors, []);
const rootBranch = await planBackup(history, 'push', { ...branchPush, before: '0'.repeat(64), after: sha(1) }, sha(1));
assert.deepEqual([...rootBranch.points.keys()], [sha(1)]);

const repo = { ...push.repository, id: 123 };
const candidate = { head: { ref: 'feature/example', sha: sha(11), repo }, base: { ref: 'main', sha: sha(9), repo } };
const run = { name: 'Check a pull request', path: '.github/workflows/check-pr.yml', event: 'pull_request',
  head_repository: repo, head_branch: candidate.head.ref, head_sha: candidate.head.sha, pull_requests: [candidate] };
const checkRun = (api, overrides, fields) => planBackup(api, 'workflow_run',
  { action: 'in_progress', repository: repo, workflow_run: { ...run, ...overrides }, ...fields }, sha(12));
const noApi = () => assert.fail('The frozen check event needs no mutable PR lookup.');
// A queued run captures this head and base even after a later force push or main update.
const checked = await checkRun(noApi);
assert.equal(checked.prefix, 'draft-recovery');
assert.deepEqual([...checked.points], [[sha(9), 'Main for PR checks'], [sha(11), 'Proposed version']]);
for (const overrides of [{ head_repository: { id: 321 } }, { event: 'push' }, { name: 'Different' },
  { path: '.github/workflows/different.yml' }]) assert.equal(await checkRun(noApi, overrides), null);
assert.equal(await checkRun(noApi, {}, { action: 'completed' }), null);
for (const invalid of [
  { ...candidate, head: { ...candidate.head, repo: { id: 321 } } },
  { ...candidate, base: { ...candidate.base, repo: { id: 321 } } },
  { ...candidate, base: { ...candidate.base, ref: 'staging' } },
  { ...candidate, base: { ...candidate.base, sha: undefined } },
  { ...candidate, head: { ...candidate.head, sha: sha(99) } },
  { ...candidate, head: { ...candidate.head, ref: 'other-branch' } },
]) assert.ok((await checkRun(noApi, { pull_requests: [invalid] })).skipped);
const moved = { ...candidate, head: { ...candidate.head, sha: sha(99) } };
const associatedApi = (method, path) => {
  assert.equal(method, 'GET');
  if (path === `commits/${sha(11)}/pulls?per_page=100&page=1`) return Array(100).fill(moved);
  assert.equal(path, `commits/${sha(11)}/pulls?per_page=100&page=2`);
  return [{ ...candidate, base: { ...candidate.base, sha: sha(12) } }];
};
const associated = await checkRun(associatedApi, { pull_requests: [] });
assert.deepEqual([...associated.points], [[sha(12), 'Main at PR lookup'], [sha(11), 'Proposed version']]);
const skipped = await checkRun(() => [moved], { pull_requests: [] });
assert.match((await savePlan(noApi, skipped, 'https://example.com')).summary, /No PR checkpoint was created/);
await assert.rejects(checkRun(async () => { throw new Error('Network failure'); }, { pull_requests: [] }), /Network failure/);

// The push already stored both of these IDs. A check starting (or restarting) just verifies them.
const duplicate = await savePlan(async (method, path) => {
  assert.equal(method, 'GET');
  if (path.endsWith(sha(9))) throw Object.assign(new Error('No tag'), { status: 404 });
  assert.equal(path, 'git/ref/tags/draft-recovery/' + sha(11));
  return { object: { type: 'commit', sha: sha(11) }, ref: 'refs/tags/draft-recovery/' + sha(11) };
}, checked, 'https://example.com', { find: async (scope, id) => {
  assert.equal(scope, 'draft-recovery');
  assert.equal(id, sha(9));
  return { kind: 'archive', tree: sha(29), browse: 'tree/saved' };
} });
assert.deepEqual(duplicate.failed, []);
assert.match(duplicate.summary, /Full recovery IDs for restore/);
await assert.rejects(planBackup(history, 'push', { ...push, after: 'main' }, sha(9)), /64-character/);

const manualEvent = { ref: 'main', inputs: { commit: sha(9) } };
const manual = await planBackup(history, 'workflow_dispatch', manualEvent, sha(12));
assert.deepEqual([...manual.points.keys()], [sha(8), sha(9)]);
const now = await planBackup(history, 'workflow_dispatch', { ref: 'refs/heads/main', inputs: {} }, sha(12));
assert.deepEqual([...now.points.keys()], [sha(10), sha(12)]);
await assert.rejects(planBackup(history, 'workflow_dispatch', { ...manualEvent, inputs: { commit: sha(11) } }, sha(12)), /first-parent/);
assert.equal(await planBackup(history, 'workflow_dispatch', { ...manualEvent, ref: 'refs/heads/draft' }, sha(12)), null);

const key = 'refs/tags/recovery/' + sha(12);
const ref = (id = sha(12)) => ({ ref: key, object: { type: 'commit', sha: id } });
const issue = status => Object.assign(new Error('API error ' + status), { status });
const tags = new Map();
const calls = [];
const api = async (method, path, body) => {
  calls.push(method);
  if (method === 'GET') {
    assert.equal(path, 'git/ref/tags/recovery/' + sha(12));
    if (!tags.has(key)) throw issue(404);
    return tags.get(key);
  }
  assert.equal(method, 'POST');
  assert.equal(path, 'git/refs');
  assert.deepEqual(body, { ref: key, sha: sha(12) });
  if (tags.has(key)) throw issue(422);
  tags.set(key, ref());
  return tags.get(key);
};
await Promise.all([saveTag(api, 'recovery', sha(12)), saveTag(api, 'recovery', sha(12))]);
assert.deepEqual(calls, ['GET', 'GET', 'POST', 'POST', 'GET', 'GET']);
calls.length = 0;
await saveTag(api, 'recovery', sha(12));
assert.deepEqual(calls, ['GET']);
tags.set(key, ref(sha(10)));
await assert.rejects(saveTag(api, 'recovery', sha(12)), /different target/);
assert.equal(tags.get(key).object.sha, sha(10));
await assert.rejects(saveTag(async () => { throw issue(403); }, 'recovery', sha(12)), /403/);

// GitHub can report a tag it has just created as missing for a moment (December 9, 2026).
const lagging = (laterMisses) => {
  const seen = [];
  let created = false;
  let misses = laterMisses;
  const api = async (method) => {
    seen.push(method);
    if (method === 'POST') {
      created = true;
      return ref();
    }
    if (!created || misses-- > 0) throw issue(404);
    return ref();
  };
  return { api, seen };
};
const slow = lagging(2);
assert.equal((await saveTag(slow.api, 'recovery', sha(12))).kind, 'tag');
assert.deepEqual(slow.seen, ['GET', 'POST', 'GET', 'GET', 'GET']);
const never = lagging(Infinity);
await assert.rejects(saveTag(never.api, 'recovery', sha(12)), /404/);
assert.equal(never.seen.filter(method => method === 'GET').length, 2 + settle.waits.length);

const partial = await savePlan(async (method, path) => {
  const id = path.split('/').pop();
  if (id === sha(9)) throw issue(403);
  return ref();
}, { prefix: 'recovery', points: new Map([[sha(9), 'Before main update'], [sha(12), 'After main update']]) }, 'https://example.com');
assert.equal(partial.failed.length, 1);
assert.ok(partial.summary.includes('Verification failed'));
assert.ok(partial.summary.includes('https://example.com/tree/recovery/' + sha(12)));
assert.ok(partial.summary.includes('`recovery/' + sha(12) + '`'));
assert.ok(!partial.summary.includes('`recovery/' + sha(9) + '`'));

await import('./check-archive-store.mjs');
console.log('problems: 0');
