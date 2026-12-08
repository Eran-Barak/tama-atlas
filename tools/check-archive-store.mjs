// Exercise the GitHub API boundary with real SHA-256 commits, trees, refs and garbage collection.
// Called by check-version-backups.mjs. No network, credentials or production state are involved.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { archiveStore, saveTag } from './backup-versions.mjs';

const dir = mkdtempSync(join(tmpdir(), 'tama-archive-check-'));
try {
  const git = (args, input) => execFileSync('git', args, {
    cwd: dir, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
      GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'fixture@example.invalid' },
  });
  const oid = (args, input) => git(args, input).trim();
  git(['init', '--object-format=sha256', '--quiet']);
  const blob = text => oid(['hash-object', '-w', '--stdin'], text);
  const makeTree = text => oid(['mktree'], text);
  const makeCommit = (tree, parents, msg) => oid(['commit-tree', tree, ...parents.flatMap(p => ['-p', p]), '-m', msg]);
  function source(version) {
    const workflows = makeTree('100644 blob ' + blob('Historical ' + version) + '\tprocedure.yml\n');
    const github = makeTree('040000 tree ' + workflows + '\tworkflows\n');
    const dist = makeTree('100644 blob ' + blob('Example ' + version) + '\tindex.html\n');
    const tree = makeTree('040000 tree ' + github + '\t.github\n040000 tree ' + dist + '\tdist\n');
    return { tree, commit: makeCommit(tree, [], version) };
  }
  const main = source('current'), first = source('previous'), second = source('orphan-draft');
  git(['update-ref', 'refs/heads/main', main.commit]);
  const issue = code => Object.assign(new Error('HTTP ' + code), { status: code });
  const checkCommit = (sha) => {
    try { return oid(['rev-parse', '--verify', sha + '^{tree}']); } catch { throw issue(404); }
  };
  const refObject = (ref, sha) => ({ ref, object: { type: 'commit', sha } });
  let staleWriters = 0, originalWrongTree = false, invalidReceipt = false;
  const api = async (method, path, body) => {
    if (method === 'GET' && path.startsWith('git/ref/')) {
      const ref = path.replace(/^git\/ref\//, 'refs/');
      try { return refObject(ref, oid(['show-ref', '--verify', '--hash', ref])); } catch { throw issue(404); }
    }
    if (method === 'POST' && path === 'git/refs') {
      if (body.ref.startsWith('refs/tags/')) throw issue(403);
      assert.equal(body.ref, 'refs/heads/recovery-store');
      assert.equal(body.sha, main.commit);
      try { git(['update-ref', body.ref, body.sha, '0'.repeat(64)]); } catch { throw issue(422); }
      return refObject(body.ref, body.sha);
    }
    if (method === 'GET' && path.startsWith('git/commits/')) {
      const sha = path.split('/').pop();
      return { sha, tree: { sha: originalWrongTree && sha === first.commit ? second.tree : checkCommit(sha) } };
    }
    if (method === 'GET' && path.startsWith('contents/')) {
      const [location, head] = path.slice('contents/'.length).split('?ref=');
      let list;
      try { list = git(['ls-tree', head + ':' + location]); } catch { throw issue(404); }
      return list.trim().split('\n').map(line => {
        const [, kind, sha, name] = line.match(/^\d+ (\w+) ([a-f0-9]+)\t(.+)$/);
        return { type: kind === 'tree' ? 'dir' : 'file', sha, name };
      });
    }
    if (method === 'GET' && path.startsWith('git/blobs/')) {
      const sha = path.split('/').pop();
      const value = Buffer.from(invalidReceipt ? '{"version":1,"version":1}' : git(['cat-file', 'blob', sha]));
      return { sha, encoding: 'base64', size: value.length, content: value.toString('base64') };
    }
    if (method === 'POST' && path === 'git/trees') {
      git(['read-tree', body.base_tree]);
      for (const e of body.tree) {
        if (e.type === 'tree') git(['read-tree', '--prefix=' + e.path + '/', e.sha]);
        else git(['update-index', '--add', '--cacheinfo', '100644,' + blob(e.content) + ',' + e.path]);
      }
      return { sha: oid(['write-tree']) };
    }
    if (method === 'POST' && path === 'git/commits') return { sha: makeCommit(body.tree, body.parents, body.message) };
    if (method === 'PATCH' && path === 'git/refs/heads/recovery-store') {
      assert.equal(body.force, false);
      const ref = 'refs/heads/recovery-store';
      try { git(['merge-base', '--is-ancestor', ref, body.sha]); } catch { staleWriters++; throw issue(422); }
      git(['update-ref', ref, body.sha]);
      return refObject(ref, body.sha);
    }
    throw new Error('Unexpected request: ' + method + ' ' + path);
  };
  const archive = archiveStore(api);
  const saved = await Promise.all([saveTag(api, 'recovery', first.commit, archive),
    saveTag(api, 'draft-recovery', second.commit, archive)]);
  assert.ok(staleWriters > 0);
  for (const [i, [scope, orig]] of [['recovery', first], ['draft-recovery', second]].entries()) {
    const dirPath = 'checkpoints/' + scope + '/' + orig.commit;
    assert.equal(saved[i].tree, orig.tree);
    assert.equal(oid(['rev-parse', 'refs/heads/recovery-store:' + dirPath + '/files']), orig.tree);
    const data = git(['show', 'refs/heads/recovery-store:' + dirPath + '/record.json']);
    assert.deepEqual(JSON.parse(data), { version: 1, commit: orig.commit, tree: orig.tree });
    assert.ok(!data.includes('@'));
  }
  assert.equal(oid(['rev-parse', 'refs/heads/recovery-store:.github/workflows']), oid(['rev-parse', 'refs/heads/main:.github/workflows']));
  originalWrongTree = true;
  await assert.rejects(archive.find('recovery', first.commit), /mismatch/);
  originalWrongTree = false;
  invalidReceipt = true;
  await assert.rejects(archive.find('recovery', first.commit), /Conflicting/);
  invalidReceipt = false;
  git(['prune', '--expire=now']);
  assert.throws(() => checkCommit(second.commit), /404/);
  assert.equal((await saveTag(api, 'draft-recovery', second.commit, archive)).tree, second.tree);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
