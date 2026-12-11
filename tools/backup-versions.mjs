// User-visible restore points are Git refs holding repository commits. No visitor saves or external services are read.
import { appendFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const shaPattern = /^[0-9a-f]{64}$/;
const zeroId = /^(?:0{40}|0{64})$/;
const recentDepth = 8;

// On December 11, 2026 the whole history was rewritten to take a personal email address out of old commits.
// Every commit got a new ID; its files stayed exactly the same. tools/rewritten-commits.txt lists each earlier ID
// with its new one. The earlier commits stay readable on GitHub through old pull requests, so the backups must
// never save one of them again: that would put the old history back in this repository's tags. The tags made before
// the rewrite still carry the earlier IDs, and the restore helper accepts either ID.
export const renamesFile = 'tools/rewritten-commits.txt';
export function parseRenames(text) {
  const renames = new Map();
  for (const line of String(text).split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [earlier, current, extra] = line.trim().split(/\s+/);
    if (extra !== undefined || !shaPattern.test(earlier) || !shaPattern.test(current) || renames.has(earlier)) {
      throw new Error('Unreadable line in ' + renamesFile + '.');
    }
    renames.set(earlier, current);
  }
  return renames;
}
export const rewriteNote = 'Versions from before the history rewrite of December 11, 2026 were left out. Each one that was saved ' +
  'keeps its recovery point, and restore accepts its earlier or its new commit ID (tools/rewritten-commits.txt).';

// Leave out every earlier ID. A planner that met one says so once in the summary.
function dropRenamed(plan, renames) {
  if (!plan?.points || !renames.size) return plan;
  let dropped = false;
  for (const sha of [...plan.points.keys()]) {
    if (renames.has(sha)) {
      plan.points.delete(sha);
      dropped = true;
    }
  }
  if (dropped && !plan.notes.includes(rewriteNote)) plan.notes.push(rewriteNote);
  return plan;
}

// The list as saved on main. Without it nothing is renamed.
export async function readRenames(api) {
  const file = await missingAsNull(api, 'contents/' + renamesFile);
  if (!file) return new Map();
  if (file.type !== 'file' || file.encoding !== 'base64' || typeof file.content !== 'string') {
    throw new Error('Unexpected contents for ' + renamesFile + '.');
  }
  return parseRenames(Buffer.from(file.content, 'base64').toString('utf8'));
}

function fullSha(value) {
  if (typeof value !== 'string' || !shaPattern.test(value) || zeroId.test(value)) {
    throw new Error('A full 64-character commit ID from this SHA-256 repository is required.');
  }
  return value;
}

function firstParent(commit) {
  return commit.parents[0] ? fullSha(commit.parents[0].sha) : null;
}

// The comparison lists commits reachable from the tip that are absent from the reference.
// Follow only first parents to exclude incidental edits brought in by a merged side branch.
async function firstParentRange(api, reference, tip) {
  if (reference === tip) return { base: tip, edits: [] };
  const parents = new Map();
  for (let page = 1; ; page++) {
    const diff = await api('GET', `compare/${reference}...${tip}?per_page=100&page=${page}`);
    if (diff.status === 'behind' || diff.status === 'identical') return { base: tip, edits: [] };
    if (!['ahead', 'diverged'].includes(diff.status)) throw new Error('Unrecognized commit comparison.');
    const prior = parents.size;
    for (const commit of diff.commits) parents.set(fullSha(commit.sha), firstParent(commit));
    if (parents.size === diff.total_commits) break;
    if (parents.size <= prior || diff.commits.length < 100) throw new Error('GitHub returned an incomplete commit comparison.');
  }
  const edits = [];
  let base = tip;
  while (parents.has(base)) {
    edits.push(base);
    base = parents.get(base);
  }
  return { base, edits: edits.reverse() };
}

export async function planBackup(api, eventName, event, workflowSha, renames = new Map()) {
  return dropRenamed(await planEvent(api, eventName, event, workflowSha, renames), renames);
}

async function planEvent(api, eventName, event, workflowSha, renames) {
  const points = new Map();
  const notes = [];
  const errors = [];
  const add = (id, label) => {
    const sha = fullSha(id);
    if (!points.has(sha)) points.set(sha, label);
  };
  // A replaced/orphaned history can lack a comparison. Still retain the endpoints. For
  // transient API errors, record those checkpoints in the summary and fail so a retry can fill the gaps.
  const inspect = async (read) => {
    try {
      return await read();
    } catch (err) {
      notes.push('Full ancestry was unavailable. The verified checkpoints below keep their Git history.');
      if (![404, 409, 422].includes(err.status)) errors.push(err.message);
      return null;
    }
  };
  let prefix = 'recovery';
  if (eventName === 'push') {
    if (event.repository?.full_name !== 'Eran-Barak/tama-atlas' || !event.ref?.startsWith('refs/heads/') || event.ref === 'refs/heads/recovery-store' || event.deleted) return null;
    const main = event.ref === 'refs/heads/main';
    if (!main) prefix = 'draft-recovery';
    const after = fullSha(event.after);
    const before = zeroId.test(event.before) ? null : fullSha(event.before);
    if (before) add(before, main ? 'Before main update' : 'Before the edit');
    add(after, main ? 'After main update' : 'Proposed version');
    // A push that replaces history from before the rewrite keeps only its new versions.
    if (main && before && !renames.has(before)) {
      let cursor = before;
      for (let depth = 1; depth < recentDepth; depth++) {
        cursor = await inspect(async () => firstParent(await api('GET', 'git/commits/' + cursor)));
        if (!cursor) break;
        add(cursor, 'Earlier main version');
      }
    }
    if (!before && !main) {
      const range = await inspect(async () => {
        const mainRef = await api('GET', 'git/ref/heads/main');
        return firstParentRange(api, fullSha(mainRef.object.sha), after);
      });
      if (range?.base && range.edits.length) {
        add(range.base, 'Working branch base');
        for (const sha of range.edits) if (sha !== after) add(sha, 'Intermediate working version');
      } else {
        const parent = await inspect(async () => firstParent(await api('GET', 'git/commits/' + after)));
        if (parent) add(parent, 'First parent of new branch');
      }
    } else if (before && !event.forced && !renames.has(before)) {
      const range = await inspect(() => firstParentRange(api, before, after));
      if (range?.base === before) {
        for (const sha of range.edits) if (sha !== after) add(sha, main ? 'Intermediate main version' : 'Intermediate working version');
      }
    }
  } else if (eventName === 'workflow_run') {
    const run = event.workflow_run;
    const repoId = event.repository?.id;
    if (!repoId || event.repository.full_name !== 'Eran-Barak/tama-atlas' || event.action !== 'in_progress' ||
        run?.name !== 'Check a pull request' || run.path !== '.github/workflows/check-pr.yml' ||
        run.event !== 'pull_request' || run.head_repository?.id !== repoId || !run.head_branch) return null;
    const candidate = fullSha(run.head_sha);
    const isCandidate = pr => pr?.head?.repo?.id === repoId && pr.base?.repo?.id === repoId &&
      pr.head.ref === run.head_branch && pr.head.sha === candidate && pr.base.ref === 'main' &&
      shaPattern.test(pr.base.sha) && !zeroId.test(pr.base.sha);
    // Prefer the immutable event, even if the branch moved while this workflow was queued.
    let pr = run.pull_requests?.find(isCandidate);
    let baseLabel = 'Main for PR checks';
    if (!run.pull_requests?.length) {
      baseLabel = 'Main at PR lookup';
      for (let page = 1; ; page++) {
        const associated = await missingAsNull(api, `commits/${candidate}/pulls?per_page=100&page=${page}`);
        pr = associated?.find(isCandidate);
        if (pr || !associated || associated.length < 100) break;
      }
    }
    if (!pr) return { skipped: 'GitHub could not confirm a same-repository pull request to main at the exact commit checked. No PR checkpoint was created. Branch pushes have their own backups.' };
    prefix = 'draft-recovery';
    add(pr.base.sha, baseLabel);
    add(candidate, 'Proposed version');
  } else if (eventName === 'workflow_dispatch') {
    if (event.ref !== 'refs/heads/main' && event.ref !== 'main') return null;
    const main = fullSha(workflowSha);
    const chosen = fullSha(event.inputs?.commit?.trim().toLowerCase() || main);
    if (chosen !== main && (await firstParentRange(api, chosen, main)).base !== chosen) {
      throw new Error('Choose a commit from the first-parent history of main.');
    }
    const parent = firstParent(await api('GET', 'git/commits/' + chosen));
    if (parent) add(parent, 'Previous main version');
    add(chosen, 'Selected main version');
  } else {
    throw new Error('Unrecognized backup event.');
  }
  return { prefix, points, notes, errors };
}

// Copilot's cloud agent pushes to copilot/ branches, and GitHub holds every workflow run such a push starts
// until the owner taps "Approve and run workflows". A run still waiting when its pull request closes ends as a
// red "Failure" with no jobs and saves nothing (PR #70, December 11, 2026). So Back up versions leaves copilot/
// branches alone, and Back up drafts runs this sweep from main every hour instead. It reads every working
// branch, and the heads of pull requests updated in the last two weeks (their commits stay readable after a
// branch is deleted), and plans a draft-recovery point for every version on a branch's own line since it left
// main, and for the main version it started from. Versions already saved under either prefix are left out.
// It reads commits and creates tags only: no branch code runs.
export const sweepDays = 14;
const plain = name => String(name).replace(/[^\w./#-]/g, '?');

async function* listRows(api, path) {
  for (let page = 1; ; page++) {
    const batch = await api('GET', path + (path.includes('?') ? '&' : '?') + 'per_page=100&page=' + page);
    if (!Array.isArray(batch)) throw new Error('Unexpected list from ' + path);
    yield* batch;
    if (batch.length < 100) return;
  }
}

// IDs a tag or the recovery-store archive already holds. Restore accepts either prefix.
async function savedIds(api, renames = new Map()) {
  const saved = new Set();
  for (const scope of ['recovery', 'draft-recovery']) {
    const prefix = 'refs/tags/' + scope + '/';
    for (const row of (await missingAsNull(api, 'git/matching-refs/tags/' + scope)) || []) {
      const id = row.ref?.startsWith(prefix) ? row.ref.slice(prefix.length) : '';
      if (shaPattern.test(id) && row.object?.type === 'commit' && row.object.sha === id) saved.add(id);
    }
  }
  const store = await missingAsNull(api, storeRef);
  if (store) {
    const head = commitId(store, 'recovery-store');
    for (const scope of ['recovery', 'draft-recovery']) {
      const entries = await missingAsNull(api, 'contents/checkpoints/' + scope + '?ref=' + head);
      for (const entry of Array.isArray(entries) ? entries : []) {
        if (entry.type === 'dir' && shaPattern.test(entry.name)) saved.add(entry.name);
      }
    }
  }
  // A version tagged or archived under its earlier ID is saved under its new one too.
  for (const id of [...saved]) if (renames.has(id)) saved.add(renames.get(id));
  return saved;
}

export async function planSweep(api, now = Date.now(), renames = new Map()) {
  return dropRenamed(await planWorkingVersions(api, now, renames), renames);
}

async function planWorkingVersions(api, now, renames) {
  const points = new Map();
  const notes = [];
  const errors = [];
  const add = (id, label) => {
    const sha = fullSha(id);
    if (!points.has(sha)) points.set(sha, label);
  };
  const main = commitId(await api('GET', 'git/ref/heads/main'), 'main');
  const ranges = new Map();
  let renamedHeads = 0;
  const includeRange = (base, head, name) => {
    // Closed pull requests still show their heads from before the rewrite. Those versions were saved then, under
    // their earlier IDs. Comparing them would only walk the earlier history.
    if (renames.has(head)) {
      renamedHeads++;
      return;
    }
    base = renames.get(base) || base;
    const key = base + '...' + head;
    if (!ranges.has(key)) ranges.set(key, { base, head, name });
  };
  for await (const branch of listRows(api, 'branches')) {
    if (branch.name === 'main' || branch.name === 'recovery-store') continue;
    includeRange(main, fullSha(branch.commit?.sha), branch.name);
  }
  const since = now - sweepDays * 24 * 3600 * 1000;
  for await (const pr of listRows(api, 'pulls?state=all&sort=updated&direction=desc')) {
    if (!(Date.parse(pr.updated_at) >= since)) break;
    // A fork's pull request is not this repository's work, and its branch is not ours to keep.
    if (!pr.head?.repo?.id || pr.head.repo.id !== pr.base?.repo?.id) continue;
    // After a regular merge, comparing the PR with current main returns no commits. The base
    // recorded for that merge still identifies the working versions that preceded it.
    const base = pr.merged_at && pr.base.ref === 'main' ? fullSha(pr.base.sha) : main;
    includeRange(base, fullSha(pr.head.sha), '#' + pr.number);
  }
  if (renamedHeads) notes.push(rewriteNote);
  const saved = await savedIds(api, renames);
  // A partial backup can save the head and miss an earlier version, even after its branch is deleted.
  for (const { base, head, name } of ranges.values()) {
    const where = ' (' + plain(name) + ')';
    let range;
    try {
      range = await firstParentRange(api, base, head);
    } catch (err) {
      // A head with no history in common with main still keeps its own. Anything else is tried again in full
      // by the next sweep.
      if (![404, 409, 422].includes(err.status)) {
        errors.push(plain(name) + ': ' + err.message);
        continue;
      }
      if (!saved.has(head)) {
        notes.push('Full ancestry was unavailable for a branch. Its latest version is saved with its Git history.');
        add(head, 'Proposed version' + where);
      }
      continue;
    }
    if (!range.edits.length) continue;
    if (range.base && range.base !== head) add(range.base, 'Working branch base' + where);
    for (const sha of range.edits) add(sha, (sha === head ? 'Proposed version' : 'Intermediate working version') + where);
  }
  for (const sha of [...points.keys()]) if (saved.has(sha)) points.delete(sha);
  const looked = ranges.size === 1 ? '1 working branch or pull request' : ranges.size + ' working branches and pull requests';
  return { prefix: 'draft-recovery', points, notes, errors, intro: 'Checked ' + looked + '.',
    nothing: 'Every version on them already has a recovery point. Nothing new was saved.' };
}

// Older commits can contain different workflow files. Archive their exact source tree as
// ordinary data under checkpoints/ on a separate branch. Its active workflow files never change.
const storeRef = 'git/ref/heads/recovery-store';
const storeUpdate = 'git/refs/heads/recovery-store';

// Right after a ref is created or moved, GitHub can still answer 404 or the old value for a few
// seconds (seen on December 9, 2026: a new recovery tag read back as missing, then appeared).
// Reads that confirm our own write wait and try again before failing. The checks shorten the waits.
export const settle = { waits: [1000, 2000, 4000, 8000] };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

async function readSoon(read) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read();
    } catch (err) {
      if (err.status !== 404 || attempt >= settle.waits.length) throw err;
      await pause(settle.waits[attempt]);
    }
  }
}

async function missingAsNull(api, path) {
  try {
    return await api('GET', path);
  } catch (err) {
    if (err.status !== 404) throw err;
    return null;
  }
}

function commitId(ref, name) {
  if (ref.ref !== 'refs/heads/' + name || ref.object?.type !== 'commit' || !shaPattern.test(ref.object.sha)) {
    throw new Error('Unexpected branch target for ' + name);
  }
  return ref.object.sha;
}

async function treeOf(api, sha) {
  const commit = await api('GET', 'git/commits/' + sha);
  if (commit.sha !== sha || !shaPattern.test(commit.tree?.sha)) throw new Error('Cannot verify the source tree for ' + sha);
  return commit.tree.sha;
}

async function openStore(api) {
  const existing = await missingAsNull(api, storeRef);
  if (existing) return commitId(existing, 'recovery-store');
  // Initializing at the current main tip is permitted with ordinary contents access. If main
  // advances while the POST runs, try once with the new tip. An existing store always wins.
  for (let attempt = 0; attempt < 2; attempt++) {
    const main = commitId(await api('GET', 'git/ref/heads/main'), 'main');
    try {
      await api('POST', 'git/refs', { ref: 'refs/heads/recovery-store', sha: main });
    } catch (err) {
      if (![403, 409, 422].includes(err.status)) throw err;
      const winner = await missingAsNull(api, storeRef);
      if (winner) return commitId(winner, 'recovery-store');
      if (attempt || main === commitId(await api('GET', 'git/ref/heads/main'), 'main')) throw err;
      continue;
    }
    return commitId(await readSoon(() => api('GET', storeRef)), 'recovery-store');
  }
  throw new Error('Could not initialize the recovery store.');
}

async function findAt(api, root, source, storeHead, expectedTree) {
  const entries = await missingAsNull(api, 'contents/' + root + '?ref=' + storeHead);
  if (entries === null) return null;
  const problem = () => new Error('Conflicting archive checkpoint: ' + root);
  if (!Array.isArray(entries) || entries.length !== 2) throw problem();
  const files = entries.find(e => e.name === 'files' && e.type === 'dir');
  const record = entries.find(e => e.name === 'record.json' && e.type === 'file');
  if (!shaPattern.test(files?.sha) || !shaPattern.test(record?.sha) || (expectedTree && files.sha !== expectedTree)) throw problem();
  const blob = await api('GET', 'git/blobs/' + record.sha);
  if (blob.sha !== record.sha || blob.encoding !== 'base64' || blob.size > 300) throw problem();
  // Our writer emits one canonical receipt. Comparing it byte-for-byte also rejects duplicate keys.
  const receipt = JSON.stringify({ version: 1, commit: source, tree: files.sha }) + '\n';
  if (Buffer.from(blob.content, 'base64').toString('utf8') !== receipt) throw problem();
  return { kind: 'archive', tree: files.sha, browse: 'tree/' + storeHead + '/' + root + '/files' };
}

export function archiveStore(api) {
  function rootFor(scope, sha) {
    if (!['recovery', 'draft-recovery'].includes(scope) || !shaPattern.test(sha)) throw new Error('Invalid recovery ID.');
    return 'checkpoints/' + scope + '/' + sha;
  }
  return {
    async find(scope, sha) {
      const root = rootFor(scope, sha);
      const ref = await missingAsNull(api, storeRef);
      if (!ref) return null;
      const archived = await findAt(api, root, sha, commitId(ref, 'recovery-store'));
      if (archived) {
        try {
          if (await treeOf(api, sha) !== archived.tree) throw new Error('Source mismatch in ' + root);
        } catch (err) {
          if (err.status !== 404) throw err;
        }
      }
      return archived;
    },
    async pin(scope, sha) {
      const root = rootFor(scope, sha);
      const tree = await treeOf(api, sha);
      let head = await openStore(api);
      for (let attempt = 0; attempt < 8; attempt++) {
        const existing = await findAt(api, root, sha, head, tree);
        if (existing) return existing;
        const nextTree = await api('POST', 'git/trees', {
          base_tree: await treeOf(api, head),
          tree: [
            { path: root + '/files', mode: '040000', type: 'tree', sha: tree },
            { path: root + '/record.json', mode: '100644', type: 'blob', content: JSON.stringify({ version: 1, commit: sha, tree }) + '\n' },
          ],
        });
        const next = await api('POST', 'git/commits', {
          message: 'Save ' + scope + '/' + sha, parents: [head], tree: nextTree.sha,
        });
        try {
          await api('PATCH', storeUpdate, { sha: next.sha, force: false });
        } catch (err) {
          if (![409, 422].includes(err.status)) throw err;
          const moved = commitId(await api('GET', storeRef), 'recovery-store');
          if (head === moved) throw err;
          head = moved;
          continue;
        }
        for (let wait = 0; ; wait++) {
          const actual = commitId(await readSoon(() => api('GET', storeRef)), 'recovery-store');
          const confirmed = await findAt(api, root, sha, actual, tree);
          if (confirmed) return confirmed;
          if (wait >= settle.waits.length) throw new Error('Checkpoint missing after store update: ' + root);
          await pause(settle.waits[wait]);
        }
      }
      throw new Error('The recovery store is busy. Rerun this backup to retain its remaining versions.');
    },
  };
}

// Concurrent pushes can request the same tag. Confirm the exact object on both paths. A conflicting
// tag is an error for a maintainer to inspect; this routine never updates or deletes an existing ref.
export async function saveTag(api, prefix, sha, archive) {
  fullSha(sha);
  if (prefix !== 'recovery' && prefix !== 'draft-recovery') throw new Error('Unknown recovery tag family.');
  const ref = 'tags/' + prefix + '/' + sha;
  const read = () => api('GET', 'git/ref/' + ref);
  let result;
  try {
    result = await read();
  } catch (err) {
    if (err.status !== 404) throw err;
    const previous = archive && await archive.find(prefix, sha);
    if (previous) return previous;
    try {
      await api('POST', 'git/refs', { ref: 'refs/' + ref, sha });
    } catch (collision) {
      if (collision.status === 403 && archive) {
        // The built-in token cannot create certain historical refs. A conflicting existing
        // tag must still fail closed. Only archive an ID once its tag is confirmed absent.
        try {
          result = await read();
        } catch (missing) {
          if (missing.status !== 404) throw missing;
          return archive.pin(prefix, sha);
        }
      } else if (![409, 422].includes(collision.status)) throw collision;
    }
    if (!result) result = await readSoon(read);
  }
  if (result.ref !== 'refs/' + ref || result.object?.type !== 'commit' || result.object.sha !== sha) {
    throw new Error('Existing recovery tag has a different target: ' + ref);
  }
  return { kind: 'tag', browse: 'tree/' + prefix + '/' + sha };
}

// Leave an auditable result for every requested checkpoint, even if an unrelated tag already conflicts.
export async function savePlan(api, plan, origin, archive) {
  if (plan.skipped) return { summary: '## Recovery points\n\n' + plan.skipped + '\n', failed: [] };
  const rows = ['## Recovery points', ''];
  if (plan.intro) rows.push(plan.intro, '');
  const failed = [...(plan.errors || [])];
  if (!plan.points.size) {
    rows.push(failed.length ? 'The check was incomplete. Nothing new was saved.' : (plan.nothing || 'Nothing new was saved.'));
    for (const note of new Set(plan.notes)) rows.push('', note);
    return { summary: rows.join('\n') + '\n', failed };
  }
  rows.push('| Version | Browse | Copy |', '| --- | --- | --- |');
  const verified = [];
  for (const [sha, label] of plan.points) {
    const tag = plan.prefix + '/' + sha;
    try {
      const result = await saveTag(api, plan.prefix, sha, archive);
      const browse = `[${sha.slice(0, 10)}](${origin}/${result.browse})`;
      verified.push([tag, label]);
      rows.push(`| ${label} | ${browse} | [ZIP](${origin}/archive/${result.tree || sha}.zip) |`);
    } catch (err) {
      failed.push(tag + ': ' + err.message);
      rows.push(`| ${label} | ${sha.slice(0, 10)} | **Verification failed** |`);
    }
  }
  for (const note of new Set(plan.notes)) rows.push('', note);
  rows.push('', '<details><summary>Full recovery IDs for restore</summary>', '');
  for (const [tag, label] of verified) rows.push(`- ${label} · \`${tag}\``);
  rows.push('', '</details>', '', '[How to restore a version](' + origin + '/blob/main/RECOVERY.md)', '');
  return { summary: rows.join('\n'), failed };
}

// A read that meets a dropped connection, a time-out or a GitHub server error is tried again, so a passing
// hiccup does not turn the hourly sweep red in the owner's inbox. Writes are never repeated here: saveTag and
// the store read back what actually happened.
export const retry = { waits: [2000, 5000, 10000] };
export function githubApi(root, token, fetchImpl = fetch) {
  return async (method, path, body) => {
    for (let attempt = 0; ; attempt++) {
      const again = method === 'GET' && attempt < retry.waits.length;
      let response;
      try {
        response = await fetchImpl(root + path, {
          method, redirect: 'error', signal: AbortSignal.timeout(30000),
          headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token,
            'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
          body: body ? JSON.stringify(body) : undefined,
        });
      } catch (err) {
        if (!again) throw err;
        await pause(retry.waits[attempt]);
        continue;
      }
      if (response.ok) return response.json();
      if (again && (response.status >= 500 || response.status === 429)) {
        await pause(retry.waits[attempt]);
        continue;
      }
      throw Object.assign(new Error(method + ' ' + path + ' returned HTTP ' + response.status), { status: response.status });
    }
  };
}

async function run() {
  const repo = process.env.GITHUB_REPOSITORY;
  const api = githubApi(process.env.GITHUB_API_URL + '/repos/' + repo + '/', process.env.GH_TOKEN);
  let plan;
  const renames = await readRenames(api);
  if (process.argv[2] === 'sweep') {
    if (repo !== 'Eran-Barak/tama-atlas') return;
    plan = await planSweep(api, Date.now(), renames);
  } else {
    const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
    plan = await planBackup(api, process.env.GITHUB_EVENT_NAME, event, process.env.GITHUB_SHA, renames);
  }
  if (!plan) return;
  const origin = process.env.GITHUB_SERVER_URL + '/' + repo;
  const result = await savePlan(api, plan, origin, archiveStore(api));
  await appendFile(process.env.GITHUB_STEP_SUMMARY, result.summary);
  if (result.failed.length) throw new Error(result.failed.join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => { console.error(error.message); process.exitCode = 1; });
}
