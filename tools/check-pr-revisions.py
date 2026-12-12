"""Run the workflow's checkout and publication decisions against a local SHA-256 repository."""
import os
from pathlib import Path
import subprocess
import tempfile
from textwrap import dedent


WORKFLOWS = Path(__file__).resolve().parent.parent / '.github' / 'workflows'


def workflow_step(workflow, name):
    lines = (WORKFLOWS / workflow).read_text().splitlines()
    start = lines.index('      - name: ' + name)
    start = lines.index('        run: |', start) + 1
    end = start
    while end < len(lines) and (not lines[end] or lines[end].startswith('          ')):
        end += 1
    return dedent('\n'.join(lines[start:end]))


resolve = workflow_step('check-pr.yml', 'Resolve the revision for this run')
checkout = workflow_step('check-pr.yml', 'Get the verified revision')
preview = workflow_step('preview.yml', 'Get the site as it would be after merging')
post = workflow_step('preview.yml', 'Post the link on the pull request')


GIT_ENV = dict(os.environ, GIT_AUTHOR_NAME='Test', GIT_COMMITTER_NAME='Test',
               GIT_AUTHOR_EMAIL='test@example.invalid', GIT_COMMITTER_EMAIL='test@example.invalid',
               # Enforce Git's explicit bare-repository rule everywhere so workspaces and CI run the same check.
               GIT_CONFIG_COUNT='2',
               GIT_CONFIG_KEY_0='safe.bareRepository', GIT_CONFIG_VALUE_0='explicit',
               GIT_CONFIG_KEY_1='commit.gpgsign', GIT_CONFIG_VALUE_1='false')


def git(repo, *args, data=None):
    # The fixture remote is bare, so it is named with --git-dir: where safe.bareRepository is explicit, as in
    # some agent sandboxes, Git won't find a bare repository from -C.
    where = ['--git-dir', repo] if repo == remote else ['-C', repo]
    result = subprocess.run(['git', *where, *args], env=GIT_ENV, input=data, text=True,
                            capture_output=True, check=True)
    return result.stdout.strip()


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    remote = root / 'origin'
    git(root, 'init', '--bare', '--object-format=sha256', '--initial-branch=main', str(remote))
    git(remote, 'config', 'user.name', 'Test')
    git(remote, 'config', 'user.email', 'test@example.invalid')
    tree = git(remote, 'mktree', data='')

    def commit(name, *parents, files=tree):
        flags = [flag for parent in parents for flag in ('-p', parent)]
        return git(remote, 'commit-tree', files, *flags, '-m', name)

    base = commit('main')
    old = commit('first change', base)
    new = commit('second change', old)
    first = commit('first synthetic merge', base, old)
    later = commit('current synthetic merge', base, new)
    squash = commit('squashed pull request', base)
    blob = git(remote, 'hash-object', '-w', '--stdin', data='changed')
    changed_tree = git(remote, 'mktree', data=f'100644 blob {blob}\tguide.txt\n')
    changed_squash = commit('different contents', base, files=changed_tree)
    moved_base_squash = commit('different first parent', commit('main advanced', base))
    absent = '1' * 64
    for ref, sha in [('refs/heads/main', base), ('refs/pull/1/merge', later),
                     ('refs/fixture/earlier', first), ('refs/fixture/squash', squash),
                     ('refs/fixture/squash-other-tree', changed_squash),
                     ('refs/fixture/squash-other-base', moved_base_squash)]:
        git(remote, 'update-ref', ref, sha)
    if subprocess.run(['git', '-C', str(remote), 'rev-parse', 'HEAD'], env=GIT_ENV, capture_output=True).returncode == 0:
        raise AssertionError('implicit bare repository discovery was allowed under safe.bareRepository=explicit')

    bin_dir = root / 'bin'
    bin_dir.mkdir()
    # Unexpected API calls (in particular a stale comment write) must fail this fixture.
    gh = bin_dir / 'gh'
    gh.write_text(r"""#!/bin/sh
case "$*" in
  'api repos/fixture/guide/pulls/1 --jq '*) printf '%s\n' "$PR_INFO" ;;
  'api --paginate repos/fixture/guide/issues/1/comments --jq '*)
    test "$ALLOW_POST" = yes && echo 42 ;;
  'api -X PATCH repos/fixture/guide/issues/comments/42 -f body='*)
    test "$ALLOW_POST" = yes && printf '%s' "$*" > "$COMMENT" ;;
  *) exit 77 ;;
esac
""")
    gh.chmod(0o755)
    sleep = bin_dir / 'sleep'
    sleep.write_text('#!/bin/sh\nexit 0\n')
    sleep.chmod(0o755)

    def status(state='open', merged='false', mergeable='true', head=new, merge=later):
        return '\t'.join([state, merged, mergeable, base, head, merge])

    def run(name, script, *, info='', expected='', ok=True, tip=None, **values):
        with tempfile.TemporaryDirectory(dir=root) as work:
            out = root / 'outputs'
            out.write_text('')
            env = dict(os.environ, PATH=str(bin_dir) + os.pathsep + os.environ['PATH'],
                       GIT_CONFIG_COUNT='2',
                       GIT_CONFIG_KEY_0='url.' + remote.as_uri() + '.insteadOf',
                       GIT_CONFIG_VALUE_0='https://github.com/fixture/guide',
                       GIT_CONFIG_KEY_1='safe.bareRepository',
                       GIT_CONFIG_VALUE_1='explicit',
                       GIT_ALLOW_PROTOCOL='file',
                       GITHUB_OUTPUT=str(out), GITHUB_REPOSITORY='fixture/guide',
                       GITHUB_EVENT_NAME='pull_request', GITHUB_SHA=first, PR='1',
                       PR_HEAD_SHA=old, PR_BASE_SHA=base, PR_INFO=info)
            result = subprocess.run(['bash', '-e', '-o', 'pipefail', '-c', script],
                                    cwd=work, env={**env, **values}, text=True, capture_output=True)
            report = result.stdout + result.stderr + out.read_text()
            if (result.returncode == 0) != ok or expected not in report:
                raise AssertionError(f'{name}: exit {result.returncode}\n{report}')
            if tip and git(work, 'rev-parse', 'HEAD') != tip:
                raise AssertionError(name + ' checked out another revision')
            print('ok:', name)

    run('old run selects its immutable merge after the PR moves', resolve, tip=first,
        expected=f'test_sha={first}\ntest_base={base}\ntest_tree={tree}')
    run('matrix uses the same revision', checkout, TEST_SHA=first, tip=first)
    run('matrix passes a verified landed revision to the restore check', checkout, TEST_SHA=squash,
        LANDED_SHA=squash, tip=squash, expected='landed_sha=' + squash)
    run('matrix cannot substitute a different merge ref', checkout, TEST_SHA=absent, ok=False)
    recorded = dict(TEST_SHA=absent, TEST_BASE=base, TEST_TREE=tree)
    run('a matrix-only retry uses a squash with the original base, tree and PR head', checkout,
        **recorded, info='\t'.join(['true', old, squash]), tip=squash, expected='landed_sha=' + squash)
    for why, merged, final_head, recorded_sha in [
        ('open PR', 'false', old, squash),
        ('other PR head', 'true', new, squash),
        ('different first parent', 'true', old, moved_base_squash),
        ('different files', 'true', old, changed_squash),
    ]:
        run('a matrix-only retry refuses ' + why, checkout, **recorded,
            info='\t'.join([merged, final_head, recorded_sha]), ok=False, expected='Cannot recover the tested revision')
    run('missing old merge cannot select the current head', resolve, GITHUB_SHA=absent,
        info=status(), ok=False, expected='revision was superseded')
    run('merged PR can test the recorded squash', resolve, GITHUB_SHA=absent,
        info=status('closed', 'true', head=old, merge=squash), tip=squash, expected=f'landed_sha={squash}\ntest_sha={squash}')
    run('merged PR at another head cannot substitute its squash', resolve, GITHUB_SHA=absent,
        info=status('closed', 'true', head=new, merge=squash), ok=False, expected='No verified merge')
    run('unmerged closure is distinguished from a conflict', resolve, GITHUB_SHA=absent,
        info=status('closed'), ok=False, expected='closed without merging')
    run('a real merge conflict remains a failure', resolve, GITHUB_SHA=absent,
        info=status(mergeable='false', head=old), ok=False, expected='resolve its conflicts')
    run('stale event preview skips before uploading', preview, info=status(), expected='skip=yes')
    run('current event previews the exact commit', preview, info=status(head=old, merge=first),
        tip=first, expected='head=' + old)
    run('manual preview resolves both parents', preview, GITHUB_EVENT_NAME='workflow_dispatch',
        info=status(), tip=later, expected='head=' + new)
    run('manual preview refuses a returned SHA with the wrong head', preview,
        GITHUB_EVENT_NAME='workflow_dispatch', info=status(merge=first), ok=False, expected='No merged version yet')
    run('closed preview does no work', preview, info=status('closed'), expected='skip=yes')
    run('an older preview cannot overwrite the current comment', post,
        info='\t'.join(['open', base, new]), HEAD_SHA=old, BASE_SHA=base, expected='Preview superseded')

    comment = root / 'comment'
    run('the current preview updates the existing comment', post, HEAD_SHA=new, BASE_SHA=base,
        info='\t'.join(['open', base, new]), ALLOW_POST='yes', COMMENT=str(comment),
        URL='https://fixture.invalid', SITE_CHANGED='yes', GITHUB_STEP_SUMMARY=str(root / 'summary'),
        expected='Preview ready')
    saved = comment.read_text()
    if 'https://fixture.invalid' not in saved or new[:12] not in saved:
        raise AssertionError('published comment is missing the expected preview or commit')

print('problems: 0')
