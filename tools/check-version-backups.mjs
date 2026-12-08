// Exercise the decisions and immutable-ref writes without credentials or network requests.
import assert from 'node:assert/strict';
import { planBackup, savePlan, saveTag } from './backup-versions.mjs';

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

const repo = { id: 123 };
const pr = { action: 'opened', repository: repo, pull_request: {
  base: { ref: 'main', sha: sha(9), repo }, head: { sha: sha(11), repo },
} };
for (const action of ['opened', 'reopened']) {
  const draft = await planBackup(history, 'pull_request_target', { ...pr, action }, sha(9));
  assert.equal(draft.prefix, 'draft-recovery');
  assert.deepEqual([...draft.points.keys()], [sha(9), sha(11)]);
}
const sync = { ...pr, action: 'synchronize', before: sha(42), after: sha(11) };
assert.deepEqual([...(await planBackup(history, 'pull_request_target', sync, sha(9))).points.keys()], [sha(42), sha(11)]);
await assert.rejects(planBackup(history, 'pull_request_target', { ...sync, after: sha(99) }, sha(9)), /inconsistent/);
assert.equal(await planBackup(history, 'pull_request_target', { ...pr, pull_request: {
  ...pr.pull_request, head: { repo: { id: 321 }, sha: sha(11) },
} }, sha(9)), null);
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
