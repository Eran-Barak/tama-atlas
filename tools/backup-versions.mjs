// User-visible restore points are Git refs holding repository commits. No visitor saves or external services are read.
import { appendFile, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const shaPattern = /^[0-9a-f]{64}$/;
const zeroId = /^(?:0{40}|0{64})$/;
const recentDepth = 6;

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

export async function planBackup(api, eventName, event, workflowSha) {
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
    if (event.repository?.full_name !== 'Eran-Barak/tama-atlas' || !event.ref?.startsWith('refs/heads/') || event.deleted) return null;
    const main = event.ref === 'refs/heads/main';
    if (!main) prefix = 'draft-recovery';
    const after = fullSha(event.after);
    const before = zeroId.test(event.before) ? null : fullSha(event.before);
    if (before) add(before, main ? 'Before main update' : 'Before the edit');
    add(after, main ? 'After main update' : 'Proposed version');
    if (main && before) {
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
    } else if (before && !event.forced) {
      const range = await inspect(() => firstParentRange(api, before, after));
      if (range?.base === before) {
        for (const sha of range.edits) if (sha !== after) add(sha, main ? 'Intermediate main version' : 'Intermediate working version');
      }
    }
  } else if (eventName === 'pull_request_target') {
    const pr = event.pull_request;
    if (!pr || !event.repository?.id || pr.head.repo?.id !== event.repository.id ||
        pr.base.repo?.id !== event.repository.id || pr.base.ref !== 'main' ||
        !['opened', 'reopened', 'synchronize'].includes(event.action)) return null;
    prefix = 'draft-recovery';
    if (event.action === 'synchronize') {
      add(event.before, 'Before the edit');
      if (event.after !== pr.head.sha) throw new Error('The pull request event has inconsistent head IDs.');
    } else {
      add(pr.base.sha, 'Main at PR opening');
    }
    add(pr.head.sha, 'Proposed version');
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

// Concurrent pushes can request the same tag. Confirm the exact object on both paths. A conflicting
// tag is an error for a maintainer to inspect; this routine never updates or deletes an existing ref.
export async function saveTag(api, prefix, sha) {
  fullSha(sha);
  if (prefix !== 'recovery' && prefix !== 'draft-recovery') throw new Error('Unknown recovery tag family.');
  const ref = 'tags/' + prefix + '/' + sha;
  const read = () => api('GET', 'git/ref/' + ref);
  let result;
  try {
    result = await read();
  } catch (err) {
    if (err.status !== 404) throw err;
    try {
      await api('POST', 'git/refs', { ref: 'refs/' + ref, sha });
    } catch (collision) {
      if (![409, 422].includes(collision.status)) throw collision;
    }
    result = await read();
  }
  if (result.ref !== 'refs/' + ref || result.object?.type !== 'commit' || result.object.sha !== sha) {
    throw new Error('Existing recovery tag has a different target: ' + ref);
  }
}

// Leave an auditable result for every requested checkpoint, even if an unrelated tag already conflicts.
export async function savePlan(api, plan, origin) {
  const rows = ['## Recovery points', '', '| Version | Browse | Copy |', '| --- | --- | --- |'];
  const failed = [...(plan.errors || [])];
  const verified = [];
  for (const [sha, label] of plan.points) {
    const tag = plan.prefix + '/' + sha;
    const browse = `[${sha.slice(0, 10)}](${origin}/tree/${tag})`;
    try {
      await saveTag(api, plan.prefix, sha);
      verified.push([tag, label]);
      rows.push(`| ${label} | ${browse} | [ZIP](${origin}/archive/${sha}.zip) |`);
    } catch (err) {
      failed.push(tag + ': ' + err.message);
      rows.push(`| ${label} | ${sha.slice(0, 10)} | **Verification failed** |`);
    }
  }
  for (const note of new Set(plan.notes)) rows.push('', note);
  rows.push('', '<details><summary>Full recovery tags for restore</summary>', '');
  for (const [tag, label] of verified) rows.push(`- ${label} · \`${tag}\``);
  rows.push('', '</details>', '', '[How to restore a version](' + origin + '/blob/main/RECOVERY.md)', '');
  return { summary: rows.join('\n'), failed };
}

async function run() {
  const repo = process.env.GITHUB_REPOSITORY;
  const root = process.env.GITHUB_API_URL + '/repos/' + repo + '/';
  const api = async (method, path, body) => {
    const response = await fetch(root + path, {
      method, redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + process.env.GH_TOKEN,
        'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw Object.assign(new Error(method + ' ' + path + ' returned HTTP ' + response.status), { status: response.status });
    return response.json();
  };
  const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const plan = await planBackup(api, process.env.GITHUB_EVENT_NAME, event, process.env.GITHUB_SHA);
  if (!plan) return;
  const origin = process.env.GITHUB_SERVER_URL + '/' + repo;
  const result = await savePlan(api, plan, origin);
  await appendFile(process.env.GITHUB_STEP_SUMMARY, result.summary);
  if (result.failed.length) throw new Error(result.failed.join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => { console.error(error.message); process.exitCode = 1; });
}
