// Exercise the decisions and immutable-ref writes without credentials or network requests.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { githubApi, parseRenames, planBackup, planSweep, readRenames, retry, rewriteNote, savePlan, saveTag, settle,
  sweepDays } from './backup-versions.mjs';

settle.waits = [0, 0, 0, 0]; // the same retries as on GitHub, without the pauses
retry.waits = [0, 0, 0];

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

// The hourly sweep (Back up drafts) saves what Copilot's held push runs never could (PR #70, December 11).
const sweepGraph = new Map([...graph, [sha(29), commit(29, 9)], [sha(30), commit(30, 29)],
  [sha(39), commit(39, 9)], [sha(40), commit(40, 39)], [sha(41), commit(41, 7)], [sha(42), commit(42, 41, 8)],
  [sha(9), commit(9, 8, 42)]]);
const sweepCompare = new Map([
  [sha(9) + '...' + sha(12), { status: 'diverged', rows: [10, 11, 12] }],
  [sha(9) + '...' + sha(1), { status: 'behind', rows: [] }],
  [sha(9) + '...' + sha(30), { status: 'ahead', rows: [29, 30] }],
  [sha(9) + '...' + sha(40), { status: 'ahead', rows: [39, 40] }],
  // The branch started at 7, changed at 41, then merged main's 8 into its head 42. Main 9 contains that head.
  [sha(9) + '...' + sha(42), { status: 'behind', rows: [] }],
  [sha(8) + '...' + sha(42), { status: 'ahead', rows: [41, 42] }],
]);
const sweepNow = Date.parse('2026-12-11T15:30:00Z');
const daysAgo = days => new Date(sweepNow - days * 24 * 3600 * 1000).toISOString();
const ours = { id: 123 };
const pull = (number, head, updated, repo = ours) => ({ number, updated_at: updated, head: { sha: sha(head), repo }, base: { repo: ours } });
const pageOne = [
  { name: 'main', commit: { sha: sha(9) } },
  { name: 'copilot/visuals', commit: { sha: sha(12) } },
  { name: 'recovery-store', commit: { sha: sha(70) } },
  { name: 'copilot/odd`name|x', commit: { sha: sha(50) } },
  { name: 'copilot/flaky', commit: { sha: sha(60) } },
  ...Array.from({ length: 95 }, (_, i) => ({ name: 'feature/merged-' + i, commit: { sha: sha(1) } })),
];
const sweepCalls = [];
const sweepApi = async (method, path) => {
  assert.equal(method, 'GET', 'planning only reads');
  sweepCalls.push(path);
  if (path === 'git/ref/heads/main') return { ref: 'refs/heads/main', object: { type: 'commit', sha: sha(9) } };
  if (path === 'branches?per_page=100&page=1') return pageOne;
  if (path === 'branches?per_page=100&page=2') return [{ name: 'feature/last', commit: { sha: sha(1) } }];
  if (path === 'pulls?state=all&sort=updated&direction=desc&per_page=100&page=1') {
    return Array.from({ length: 100 }, (_, i) => pull(1000 + i, 12, daysAgo(0)));
  }
  if (path === 'pulls?state=all&sort=updated&direction=desc&per_page=100&page=2') {
    return [pull(31, 30, daysAgo(1)), pull(32, 40, daysAgo(2)), pull(33, 80, daysAgo(3), { id: 321 }),
      { ...pull(34, 42, daysAgo(4)), merged_at: daysAgo(4), base: { repo: ours, ref: 'main', sha: sha(8) } },
      ...Array.from({ length: 96 }, (_, i) => pull(2000 + i, 90, daysAgo(sweepDays + 1)))];
  }
  if (path === 'git/matching-refs/tags/recovery') {
    return [{ ref: 'refs/tags/recovery/' + sha(9), object: { type: 'commit', sha: sha(9) } }];
  }
  if (path === 'git/matching-refs/tags/draft-recovery') {
    return [{ ref: 'refs/tags/draft-recovery/' + sha(10), object: { type: 'commit', sha: sha(10) } },
      { ref: 'refs/tags/draft-recovery/' + sha(42), object: { type: 'commit', sha: sha(42) } },
      // A tag whose name and target disagree does not count as saving either commit.
      { ref: 'refs/tags/draft-recovery/' + sha(29), object: { type: 'commit', sha: sha(28) } }];
  }
  if (path === 'git/ref/heads/recovery-store') return { ref: 'refs/heads/recovery-store', object: { type: 'commit', sha: sha(70) } };
  if (path === 'contents/checkpoints/recovery?ref=' + sha(70)) throw Object.assign(new Error('none'), { status: 404 });
  if (path === 'contents/checkpoints/draft-recovery?ref=' + sha(70)) return [{ name: sha(40), type: 'dir' }];
  const ids = path.match(/^compare\/(.*?)\?per_page=100&page=1$/)?.[1];
  if (ids === sha(9) + '...' + sha(50)) throw Object.assign(new Error('No common history'), { status: 404 });
  if (ids === sha(9) + '...' + sha(60)) throw Object.assign(new Error('Bad gateway'), { status: 502 });
  const found = sweepCompare.get(ids);
  assert.ok(found, 'unexpected request ' + path);
  return { status: found.status, total_commits: found.rows.length, commits: found.rows.map(n => sweepGraph.get(sha(n))) };
};
const swept = await planSweep(sweepApi, sweepNow);
assert.equal(swept.prefix, 'draft-recovery');
assert.deepEqual([...swept.points], [
  [sha(12), 'Proposed version (copilot/visuals)'],
  [sha(50), 'Proposed version (copilot/odd?name?x)'],
  [sha(29), 'Intermediate working version (#31)'],
  [sha(30), 'Proposed version (#31)'],
  [sha(39), 'Intermediate working version (#32)'],
  [sha(7), 'Working branch base (#34)'],
  [sha(41), 'Intermediate working version (#34)'],
], 'saved versions, a side branch merged in, and main itself are left out; a branch name cannot add markup');
assert.equal(swept.intro, 'Checked 7 working branches and pull requests.');
assert.deepEqual(swept.errors, ['copilot/flaky: Bad gateway'], 'a server error is reported, and that branch waits for the next sweep');
assert.equal(swept.notes.length, 1);
for (const absent of [sha(80), sha(90), sha(70)]) {
  assert.ok(!sweepCalls.some(path => path.startsWith('compare/') && path.includes(absent)), 'not compared: ' + absent.slice(-2));
}
assert.equal(sweepCalls.filter(path => path.startsWith('compare/' + sha(9) + '...' + sha(1))).length, 1, 'one look per head');
assert.equal(sweepCalls.filter(path => path.startsWith('branches?')).length, 2, 'every page of branches is read');
assert.equal(sweepCalls.filter(path => path.startsWith('pulls?')).length, 2, 'recent PRs on page two are included, and paging stops at the cutoff');
assert.ok(!swept.points.has(sha(40)) && swept.points.has(sha(39)),
  'the archived head of a deleted branch does not hide an unsaved intermediate commit');
const quiet = await planSweep(async (method, path) => {
  if (path === 'branches?per_page=100&page=1') return [{ name: 'main', commit: { sha: sha(9) } }, { name: 'feature/old', commit: { sha: sha(1) } }];
  if (path.startsWith('pulls?')) return [];
  if (path === 'git/ref/heads/recovery-store') throw Object.assign(new Error('none'), { status: 404 });
  return sweepApi(method, path);
}, sweepNow);
assert.equal(quiet.points.size, 0);
const quietSummary = await savePlan(() => assert.fail('nothing to write'), quiet, 'https://example.com');
assert.deepEqual(quietSummary.failed, []);
assert.match(quietSummary.summary, /Checked 1 working branch or pull request\.\n\nEvery version on them already has a recovery point/);
assert.ok(!quietSummary.summary.includes('| Version |'));
const failedSweep = await savePlan(() => assert.fail('nothing to write'), { ...quiet, errors: ['copilot/flaky: Bad gateway'] }, 'https://example.com');
assert.deepEqual(failedSweep.failed, ['copilot/flaky: Bad gateway'], 'a sweep that could not look at a branch does not pass');
assert.doesNotMatch(failedSweep.summary, /Every version on them already has a recovery point/);
const sweptSummary = await savePlan(async () => ref(), { prefix: 'recovery', points: new Map([[sha(12), 'Proposed version (copilot/visuals)']]),
  notes: [], errors: [], intro: 'Checked 1 working branch or pull request.' }, 'https://example.com');
assert.match(sweptSummary.summary, /^## Recovery points\n\nChecked 1 working branch or pull request\.\n\n\| Version \| Browse \| Copy \|/);

// Reads are tried again after a dropped connection or a server error; writes and refusals are not.
const fakeFetch = answers => {
  const sent = [];
  const fetchImpl = async (url, init) => {
    sent.push(init.method);
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return { ok: next < 300, status: next, json: async () => ({ answered: next }) };
  };
  return { fetchImpl, sent };
};
const flaky = fakeFetch([502, new TypeError('socket hang up'), 429, 200]);
assert.deepEqual(await githubApi('https://api.example/', 'token', flaky.fetchImpl)('GET', 'branches'), { answered: 200 });
assert.equal(flaky.sent.length, 4);
const down = fakeFetch([503, 503, 503, 503, 200]);
await assert.rejects(githubApi('https://api.example/', 'token', down.fetchImpl)('GET', 'branches'), err => err.status === 503);
assert.equal(down.sent.length, 1 + retry.waits.length);
for (const [method, status] of [['GET', 404], ['GET', 403], ['POST', 502], ['PATCH', 500]]) {
  const once = fakeFetch([status, 200]);
  await assert.rejects(githubApi('https://api.example/', 'token', once.fetchImpl)(method, 'git/refs'), err => err.status === status);
  assert.equal(once.sent.length, 1, method + ' ' + status + ' is not repeated');
}
const lost = fakeFetch([new TypeError('socket hang up'), 201]);
await assert.rejects(githubApi('https://api.example/', 'token', lost.fetchImpl)('POST', 'git/refs'), /socket hang up/);
assert.equal(lost.sent.length, 1);

// Copilot's pushes must not start Back up versions (GitHub holds those runs for approval, and a held run turns red
// when its pull request closes). Back up drafts covers those branches from main, on a timer, without branch code.
const workflow = name => readFileSync(new URL('../.github/workflows/' + name, import.meta.url), 'utf8');
const versions = workflow('backup-versions.yml');
const onBlock = versions.slice(versions.indexOf('\non:'), versions.indexOf('\npermissions:'));
const triggerBranches = event => onBlock.match(new RegExp('\\n  ' + event + ':\\n(?:    .*\\n)*?    branches: \\[(.*)\\]'))?.[1] || '';
assert.match(triggerBranches('push'), /'!copilot\/\*\*'/, 'Back up versions still starts on Copilot pushes');
assert.match(triggerBranches('push'), /'!recovery-store'/);
assert.match(triggerBranches('workflow_run'), /'!copilot\/\*\*'/, 'Back up versions still starts when a Copilot pull request is checked');
const drafts = workflow('backup-drafts.yml');
assert.match(drafts, /\n  schedule:\n    - cron: '[0-9]{1,2} \* \* \* \*'/, 'Back up drafts runs every hour');
assert.match(drafts, /\n  workflow_dispatch:/);
assert.match(drafts, /\npermissions: \{\}\n/);
assert.match(drafts, /if: github\.repository == 'Eran-Barak\/tama-atlas' && github\.ref == 'refs\/heads\/main'/);
assert.match(drafts, /contents\/tools\/backup-versions\.mjs\?ref=\$GITHUB_SHA/, 'the sweep runs the helper saved on main');
assert.match(drafts, /node "\$RUNNER_TEMP\/backup-versions\.mjs" sweep/);
assert.deepEqual([...drafts.matchAll(/^      ([a-z-]+): (read|write)$/gm)].map(m => m[1] + ':' + m[2]), ['contents:write', 'pull-requests:read']);
assert.doesNotMatch(drafts, /actions\/checkout|git clone|git fetch|secrets\.|pull_request_target/, 'the sweep reads no branch code and no secrets');

// December 11, 2026: the history was rewritten and every commit got a new ID (tools/rewritten-commits.txt). The
// earlier commits stay readable on GitHub through old pull requests, so no backup may save one again.
const renames = new Map([[sha(9), sha(109)], [sha(8), sha(108)], [sha(42), sha(142)], [sha(40), sha(140)]]);
const noWalk = async (method, path) => {
  assert.ok(!path.startsWith('git/commits/') && !path.startsWith('compare/'), 'the earlier history is not walked: ' + path);
  return history(method, path);
};
const replaced = await planBackup(noWalk, 'push', { ...push, forced: true, after: sha(112) }, sha(112), renames);
assert.deepEqual([...replaced.points], [[sha(112), 'After main update']], 'the push that replaced main saves only its new version');
assert.deepEqual(replaced.notes, [rewriteNote]);
const replacedBranch = await planBackup(noWalk, 'push', { ...branchPush, after: sha(112) }, sha(112), renames);
assert.deepEqual([...replacedBranch.points.keys()], [sha(112)]);
const unforced = await planBackup(noWalk, 'push', { ...branchPush, forced: false, after: sha(112) }, sha(112), renames);
assert.deepEqual([...unforced.points.keys()], [sha(112)], 'even a push GitHub calls ordinary does not walk back into the earlier history');
const oldBase = await checkRun(noApi);
assert.ok(oldBase.points.has(sha(9)), 'without the list nothing changes');
const checkedAfter = await planBackup(noApi, 'workflow_run', { action: 'in_progress', repository: repo, workflow_run: run }, sha(12), renames);
assert.deepEqual([...checkedAfter.points], [[sha(11), 'Proposed version']], 'a check against an earlier main saves its proposal only');
const unchanged = await planBackup(history, 'push', push, sha(12), new Map());
assert.deepEqual([...unchanged.points.keys()], [...plan.points.keys()]);

const renamedCalls = [];
const renamedSweep = await planSweep(async (method, path) => {
  renamedCalls.push(path);
  if (path === 'git/ref/heads/main') return { ref: 'refs/heads/main', object: { type: 'commit', sha: sha(109) } };
  if (path === 'branches?per_page=100&page=1') return [{ name: 'copilot/rewritten', commit: { sha: sha(130) } }];
  if (path.startsWith('pulls?')) {
    return [
      // Merged before the rewrite: its head and base are earlier IDs.
      { ...pull(34, 42, daysAgo(4)), merged_at: daysAgo(4), base: { repo: ours, ref: 'main', sha: sha(8) } },
      // Opened before the rewrite and merged after it: its recorded base is an earlier ID, its head a new one.
      { ...pull(35, 131, daysAgo(1)), merged_at: daysAgo(1), base: { repo: ours, ref: 'main', sha: sha(9) } },
    ];
  }
  // Main's rewritten tip got its tag under the new ID.
  if (path === 'git/matching-refs/tags/recovery') return [{ ref: 'refs/tags/recovery/' + sha(109), object: { type: 'commit', sha: sha(109) } }];
  if (path === 'git/matching-refs/tags/draft-recovery') return [];
  if (path === 'git/ref/heads/recovery-store') return { ref: 'refs/heads/recovery-store', object: { type: 'commit', sha: sha(70) } };
  if (path === 'contents/checkpoints/recovery?ref=' + sha(70)) return [];
  // Archived under its earlier ID before the rewrite.
  if (path === 'contents/checkpoints/draft-recovery?ref=' + sha(70)) return [{ name: sha(40), type: 'dir' }];
  if (path === 'compare/' + sha(109) + '...' + sha(130) + '?per_page=100&page=1') {
    return { status: 'ahead', total_commits: 2, commits: [commit(140, 109), commit(130, 140)] };
  }
  if (path === 'compare/' + sha(109) + '...' + sha(131) + '?per_page=100&page=1') {
    return { status: 'ahead', total_commits: 1, commits: [commit(131, 109)] };
  }
  assert.fail('unexpected request ' + path);
}, sweepNow, renames);
assert.deepEqual([...renamedSweep.points], [[sha(130), 'Proposed version (copilot/rewritten)'], [sha(131), 'Proposed version (#35)']],
  'a head from before the rewrite is skipped, an earlier base is read under its new ID, and an archived earlier ID counts as saved');
assert.deepEqual(renamedSweep.notes, [rewriteNote]);
assert.ok(!renamedCalls.some(path => [8, 9, 42].some(n => path.includes(sha(n)))), 'no request names an earlier ID');
for (const sha_ of renamedSweep.points.keys()) assert.ok(!renames.has(sha_));

// The list itself: one earlier and one new full ID per line.
assert.deepEqual([...parseRenames('# comment\n' + sha(1) + ' ' + sha(2) + '\n\n' + sha(3) + '\t' + sha(4) + '\n')],
  [[sha(1), sha(2)], [sha(3), sha(4)]]);
for (const bad of [sha(1), sha(1) + ' ' + sha(2) + ' ' + sha(3), sha(1) + ' main', sha(1) + ' ' + sha(2) + '\n' + sha(1) + ' ' + sha(3),
  sha(1).slice(1) + ' ' + sha(2)]) assert.throws(() => parseRenames(bad), /Unreadable line/);
assert.equal((await readRenames(async () => { throw Object.assign(new Error('none'), { status: 404 }); })).size, 0);
const listed = await readRenames(async (method, path) => {
  assert.equal(path, 'contents/tools/rewritten-commits.txt');
  return { type: 'file', encoding: 'base64', content: Buffer.from(sha(9) + ' ' + sha(109) + '\n').toString('base64') };
});
assert.deepEqual([...listed], [[sha(9), sha(109)]]);
await assert.rejects(readRenames(async () => ({ type: 'dir' })), /Unexpected contents/);
await assert.rejects(readRenames(async () => { throw Object.assign(new Error('Bad gateway'), { status: 502 }); }), /Bad gateway/);
const realList = new URL('./rewritten-commits.txt', import.meta.url);
const real = parseRenames(readFileSync(realList, 'utf8'));
assert.ok(real.size >= 326, 'every commit from before the rewrite is listed');
assert.ok(![...real.values()].some(id => real.has(id)), 'no new ID is also an earlier one');

await import('./check-archive-store.mjs');
console.log('problems: 0');
