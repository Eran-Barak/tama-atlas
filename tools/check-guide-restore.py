#!/usr/bin/env python3
"""Exercise recovery on a temporary SHA-256 remote, including the pull-request merge gate."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).with_name("restore-guide.py").resolve()
run_env = dict(os.environ, GIT_AUTHOR_NAME="Local test", GIT_COMMITTER_NAME="Local test",
               GIT_AUTHOR_EMAIL="test@example.invalid", GIT_COMMITTER_EMAIL="test@example.invalid",
               GITHUB_SERVER_URL="https://github.com", GITHUB_REPOSITORY="test/guide",
               # The scratch repositories take plain commits. A workspace that signs every commit refuses this author.
               GIT_CONFIG_COUNT="1", GIT_CONFIG_KEY_0="commit.gpgsign", GIT_CONFIG_VALUE_0="false")


def command(cwd, *args, ok=True, stdin=None):
    result = subprocess.run(args, cwd=cwd, env=run_env, input=stdin, capture_output=True, text=True)
    if (result.returncode == 0) != ok:
        raise AssertionError(f"{args}: unexpected return code {result.returncode}\n{result.stdout}\n{result.stderr}")
    return result.stdout.strip()


def git(cwd, *args):
    return command(cwd, "git", *args)


def restore(cwd, *args, ok=True):
    return command(cwd, sys.executable, str(SCRIPT), *args, ok=ok)


def renamed_copy(root, name, pairs):
    # The helper reads the list of rewritten IDs beside itself, so a copy can carry a list made for this test.
    folder = root / name
    folder.mkdir()
    shutil.copy(SCRIPT, folder / "restore-guide.py")
    (folder / "rewritten-commits.txt").write_text("# Test list\n" + "".join(f"{old} {new}\n" for old, new in pairs))
    return folder / "restore-guide.py"


def restore_with(script, cwd, *args, ok=True):
    return command(cwd, sys.executable, str(script), *args, ok=ok)


def commit(cwd, msg):
    git(cwd, "add", "-A")
    git(cwd, "commit", "--quiet", "-m", msg)
    return git(cwd, "rev-parse", "HEAD")


def merged(cwd, base, branch):
    git(cwd, "checkout", "--quiet", "--detach", base)
    git(cwd, "merge", "--quiet", "--no-ff", "-m", "Preview pull request", branch)


def held_checks(cwd):
    # The check scripts in the test copy, apart from the builder, which every version here shares.
    return {path.name: path.read_text() for path in sorted((cwd / "tools").iterdir()) if path.name != "build-offline.mjs"}


def trees(cwd, entries):
    return command(cwd, "git", "mktree",
                   stdin="".join(f"040000 tree {oid}\t{name}\n" for name, oid in entries.items()))


def test_store(root, origin, source, saved, candidate, base, early):
    # Assemble a real Git archive without linking the source commits as parents.
    old_tree = git(source, "rev-parse", saved + "^{tree}")
    current_tree = git(source, "rev-parse", base + "^{tree}")
    draft = git(source, "commit-tree", old_tree, "-m", "Disconnected candidate")
    hash_conflict = git(source, "commit-tree", old_tree, "-m", "Direct tag conflict")
    bad_tree = git(source, "commit-tree", old_tree, "-m", "Mismatched tree")
    bad_receipt = git(source, "commit-tree", old_tree, "-m", "Mismatched record ID")
    extra_file = git(source, "commit-tree", old_tree, "-m", "Unexpected sibling")
    linked_record = git(source, "commit-tree", old_tree, "-m", "Linked recovery record")
    records = {"draft-recovery": {}, "recovery": {}}

    def checkpoint(scope, sha, data_tree, commit_id=None, receipt_tree=None, mode="100644", extra=False):
        receipt = json.dumps({"version": 1, "commit": commit_id or sha, "tree": receipt_tree or data_tree})
        blob = command(source, "git", "hash-object", "-w", "--stdin", stdin=receipt)
        entries = f"040000 tree {data_tree}\tfiles\n{mode} blob {blob}\trecord.json\n"
        if extra:
            entries += f"100644 blob {blob}\tunexpected\n"
        records[scope][sha] = command(source, "git", "mktree", stdin=entries)

    checkpoint("draft-recovery", draft, old_tree)
    checkpoint("recovery", candidate, git(source, "rev-parse", candidate + "^{tree}"))
    checkpoint("recovery", hash_conflict, old_tree)
    checkpoint("recovery", bad_tree, current_tree, receipt_tree=old_tree)
    checkpoint("recovery", bad_receipt, old_tree, commit_id=draft)
    checkpoint("recovery", extra_file, old_tree, extra=True)
    checkpoint("recovery", linked_record, old_tree, mode="120000")
    # A matching receipt and files tree for the wrong source must also fail when that source is available.
    checkpoint("draft-recovery", saved, current_tree)
    scopes = trees(source, {scope: trees(source, entries) for scope, entries in records.items()})
    store = git(source, "commit-tree", trees(source, {"checkpoints": scopes}), "-m", "Saved checkpoints")
    git(source, "push", "--quiet", "origin", store + ":refs/heads/recovery-store")
    git(source, "tag", "recovery/" + hash_conflict, base)
    git(source, "push", "--quiet", "origin", "refs/tags/recovery/" + hash_conflict)

    fresh = root / "store-runner"
    git(root, "clone", "--quiet", "--depth=1", "--no-tags", "--branch", "main", origin.as_uri(), str(fresh))
    for arg in (hash_conflict, bad_tree, bad_receipt, extra_file, linked_record, "draft-recovery/" + saved, draft):
        restore(fresh, "prepare", arg, ok=False)
    assert "Verified source: Git tag" in restore(fresh, "prepare", saved)
    assert "checked against the original commit" in restore(fresh, "prepare", candidate)
    command(origin, "git", "cat-file", "-e", draft, ok=False)
    report = restore(fresh, "prepare", "draft-recovery/" + draft)
    assert "original commit no longer available" in report
    command(fresh, "git", "cat-file", "-e", draft, ok=False)
    restored = f"restore-guide/draft-recovery/{draft}/{base}"
    assert git(origin, "rev-parse", restored + ":dist") == git(source, "rev-parse", saved + ":dist")
    preview = root / "store-preview"
    git(root, "clone", "--quiet", "--no-tags", "--branch", "main", origin.as_uri(), str(preview))
    merged(preview, base, "origin/" + restored)
    restore(preview, "verify", restored)
    # A main-branch version kept only in the store brings its own checks too.
    restore(preview, "tests", f"restore-guide/recovery/{candidate}/{base}")
    assert held_checks(preview) == early, held_checks(preview)

    # December 11, 2026: the history was rewritten and every commit got a new ID with exactly the same files. A key
    # from before is read under its new ID: as a tag there, or in the store under the earlier ID.
    git(preview, "reset", "--quiet", "--hard")
    rewritten = git(source, "commit-tree", old_tree, "-m", "Rewritten candidate")
    git(source, "push", "--quiet", "origin", rewritten + ":refs/heads/rewritten")
    earlier_saved = git(source, "commit-tree", old_tree, "-m", "The early guide before the rewrite")
    renamed = renamed_copy(root, "renamed-tools", [(earlier_saved, saved), (draft, rewritten)])
    for asked in ("recovery/" + earlier_saved, earlier_saved):
        report = restore_with(renamed, fresh, "prepare", asked)
        assert f"`recovery/{earlier_saved}` is now `recovery/{saved}`" in report, report
        assert "Verified source: Git tag" in report and f"compare/main...restore-guide/recovery/{saved}/{base}" in report
    report = restore_with(renamed, fresh, "prepare", "draft-recovery/" + rewritten)
    assert f"saved under its earlier ID {draft[:12]} and checked against the new commit" in report, report
    assert "is now" not in report
    renamed_branch = f"restore-guide/draft-recovery/{rewritten}/{base}"
    assert git(origin, "rev-parse", renamed_branch + ":dist") == git(source, "rev-parse", saved + ":dist")
    report = restore_with(renamed, fresh, "prepare", "draft-recovery/" + draft)
    assert f"`draft-recovery/{draft}` is now `draft-recovery/{rewritten}`" in report, report
    assert f"compare/main...{renamed_branch}" in report
    renamed_preview = root / "renamed-preview"
    git(root, "clone", "--quiet", "--no-tags", "--branch", "main", origin.as_uri(), str(renamed_preview))
    merged(renamed_preview, base, "origin/" + renamed_branch)
    restore_with(renamed, renamed_preview, "verify", renamed_branch)
    # Tags made before the rewrite keep their earlier IDs. The new ID finds such a tag, and so does the earlier one.
    renamed_candidate = git(source, "commit-tree", git(source, "rev-parse", candidate + "^{tree}"), "-m", "Rewritten proposal")
    git(source, "push", "--quiet", "origin", renamed_candidate + ":refs/heads/rewritten-proposal")
    tagged_early = renamed_copy(root, "tagged-early-tools", [(candidate, renamed_candidate)])
    for asked in ("draft-recovery/" + renamed_candidate, "draft-recovery/" + candidate):
        report = restore_with(tagged_early, fresh, "prepare", asked)
        assert f"Git tag under its earlier ID {candidate[:12]}, checked against the new commit" in report, report
        assert f"compare/main...restore-guide/draft-recovery/{renamed_candidate}/{base}" in report, report
    early_branch = f"restore-guide/draft-recovery/{renamed_candidate}/{base}"
    assert git(origin, "rev-parse", early_branch + ":dist") == git(source, "rev-parse", candidate + ":dist")
    early_preview = root / "tagged-early-preview"
    git(root, "clone", "--quiet", "--no-tags", "--branch", "main", origin.as_uri(), str(early_preview))
    merged(early_preview, base, "origin/" + early_branch)
    restore_with(tagged_early, early_preview, "verify", early_branch)
    wrong_files = git(source, "commit-tree", current_tree, "-m", "Not the proposal's files")
    git(source, "push", "--quiet", "origin", wrong_files + ":refs/heads/wrong-proposal")
    restore_with(renamed_copy(root, "tagged-wrong-tools", [(candidate, wrong_files)]), fresh, "prepare",
                 "draft-recovery/" + wrong_files, ok=False)
    # A new ID whose files differ from the version archived under its earlier ID is refused, and so is a bad list.
    wrong = git(source, "commit-tree", current_tree, "-m", "Not the same files")
    git(source, "push", "--quiet", "origin", wrong + ":refs/heads/wrong-rewrite")
    restore_with(renamed_copy(root, "mismatched-tools", [(draft, wrong)]), fresh, "prepare", "draft-recovery/" + wrong, ok=False)
    restore_with(renamed_copy(root, "unreadable-tools", [(draft, "main")]), fresh, "prepare", "draft-recovery/" + draft, ok=False)


with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    run_env["GITHUB_STEP_SUMMARY"] = str(root / "summary.md")
    origin, source, runner = root / "origin.git", root / "work", root / "runner"
    git(root, "init", "--quiet", "--object-format=sha256", "--bare", "--initial-branch=main", str(origin))
    git(root, "init", "--quiet", "--object-format=sha256", "--initial-branch=main", str(source))
    git(source, "remote", "add", "origin", origin.as_uri())
    dist = source / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("old guide")
    (dist / "sw.js").write_text("old offline cache")
    (dist / "old picture.bin").write_bytes(bytes(range(256)))
    (source / "worker.js").write_text("old Worker")
    (source / "tools").mkdir()
    # A stand-in for the builder. Like the real one, it settles a merge collision in the offline cache's file by
    # writing it afresh. Two markers let a version ask it for another file or another cache.
    (source / "tools" / "build-offline.mjs").write_text(
        "import { existsSync, readFileSync, writeFileSync } from 'node:fs';"
        "if (existsSync('dist/needs-new-cache')) writeFileSync('dist/generated.js', 'different');"
        "if (/^<{7} /m.test(readFileSync('dist/sw.js', 'utf8'))) writeFileSync('dist/sw.js', 'settled offline cache');"
        "if (existsSync('dist/rewrites-cache')) writeFileSync('dist/sw.js', 'another offline cache');")
    (source / "tools" / "check-all.mjs").write_text("saved checks")
    (source / "tools" / "early-check.py").write_text("a check removed later")
    saved = commit(source, "Early guide")
    git(source, "tag", "recovery/" + saved)
    (dist / "index.html").write_text("candidate")
    candidate = commit(source, "Proposal")
    git(source, "tag", "draft-recovery/" + candidate)
    (dist / "old picture.bin").rename(dist / "renamed.bin")
    (dist / "new picture.bin").write_bytes(b"\0new")
    (dist / "index.html").write_text("current guide")
    (source / "worker.js").write_text("current Worker")
    (source / "AGENTS.md").write_text("current rules")
    (source / "tools" / "check-all.mjs").write_text("today's checks")
    (source / "tools" / "early-check.py").unlink()
    (source / "tools" / "later-check.py").write_text("a check for a later feature")
    base = commit(source, "Current release")
    early = {"check-all.mjs": "saved checks", "early-check.py": "a check removed later"}
    today = held_checks(source)
    git(source, "tag", "recovery/" + base)
    git(source, "push", "--quiet", "--tags", "origin", "main")
    # Match the workflow's no-tags, shallow clone. Recovery must fetch an older tag itself.
    git(root, "clone", "--quiet", "--no-tags", "--depth=1", "--branch", "main", origin.as_uri(), str(runner))
    assert "already match" in restore(runner, "prepare", base)
    assert not git(origin, "for-each-ref", "--format=%(refname)", "refs/heads/restore-guide/")
    for arg in ("main", saved[:12], "recovery/" + saved + "^{tree}", candidate):
        restore(runner, "prepare", arg, ok=False)
    # A tag whose object differs from the name must not trigger a restore.
    false_id = "0" * 64
    git(source, "tag", "recovery/" + false_id, base)
    git(source, "push", "--quiet", "origin", "refs/tags/recovery/" + false_id)
    restore(runner, "prepare", false_id, ok=False)
    for kind, target in (("recovery", saved), ("draft-recovery", candidate)):
        tag = f"{kind}/{target}"
        branch = f"restore-guide/{tag}/{base}"
        report = restore(runner, "prepare", tag)
        assert f"compare/main...{branch}?quick_pull=1" in report
        assert ("Proposed version" in report) == (kind == "draft-recovery")
        assert ("main+ran+when+this+version+was+saved" in report) == (kind == "recovery")
        head = git(origin, "rev-parse", branch)
        assert git(origin, "rev-parse", branch + ":dist") == git(origin, "rev-parse", target + ":dist")
        assert git(origin, "rev-parse", branch + "^") == base
        assert set(git(origin, "diff", "--name-only", base, head).splitlines()) <= {
            "dist/index.html", "dist/renamed.bin", "dist/new picture.bin", "dist/old picture.bin"}
        assert git(origin, "rev-parse", "main") == base
        restore(runner, "prepare", tag)
        assert git(origin, "rev-parse", branch) == head
        git(source, "fetch", "--quiet", "origin", f"refs/heads/{branch}:refs/heads/{branch}")
        merged(source, base, branch)
        restore(source, "verify", branch)
        if kind == "recovery":
            # A post-merge checkout can prove a landed squash. A local or still-open proposal stays strict.
            merge = git(source, "rev-parse", "HEAD")
            tree = git(source, "rev-parse", "HEAD^{tree}")
            squash = git(source, "commit-tree", tree, "-p", base, "-m", "Landed restore")
            other_base = git(source, "commit-tree", tree, "-p", head, "-m", "Wrong base")
            other_tree = git(source, "commit-tree", git(source, "rev-parse", base + "^{tree}"),
                             "-p", base, "-m", "Wrong guide files")
            git(source, "checkout", "--quiet", "--detach", squash)
            restore(source, "verify", branch, ok=False)
            command(source, "env", "VERIFIED_LANDED_SHA=" + merge, sys.executable, str(SCRIPT),
                    "verify", branch, ok=False)
            for landed in (squash, other_base, other_tree):
                git(source, "checkout", "--quiet", "--detach", landed)
                command(source, "env", "VERIFIED_LANDED_SHA=" + landed, sys.executable, str(SCRIPT),
                        "verify", branch, ok=(landed == squash))
            git(source, "checkout", "--quiet", "--detach", merge)
        # A main-branch guide is tested with the checks saved with it, a draft with today's.
        restore(source, "tests", branch)
        assert held_checks(source) == (early if kind == "recovery" else today), held_checks(source)
        assert all(line[3:].startswith("tools/") for line in git(source, "status", "--porcelain").splitlines())
        git(source, "reset", "--quiet", "--hard")
        if kind == "recovery":
            # An amendment outside dist, an inexact target and a moved merge base must each fail the gate.
            for path in ("worker.js", "dist/index.html"):
                git(source, "checkout", "--quiet", "--detach", branch)
                (source / path).write_text("unexpected edits")
                edited = commit(source, "Unexpected edit")
                merged(source, base, edited)
                restore(source, "verify", branch, ok=False)
            git(source, "checkout", "--quiet", "--detach", base)
            (source / "later.md").write_text("later main")
            later = commit(source, "Later main")
            merged(source, later, branch)
            restore(source, "verify", branch, ok=False)
    # A saved symlink is a Git blob too, but it must never be placed in a restore branch.
    git(source, "checkout", "--quiet", "--detach", base)
    (dist / "sibling-link").symlink_to("sw.js")
    linked = commit(source, "Candidate with a symlink")
    git(source, "tag", "draft-recovery/" + linked)
    git(source, "push", "--quiet", "origin", "refs/tags/draft-recovery/" + linked)
    restore(runner, "prepare", "draft-recovery/" + linked, ok=False)
    assert not git(origin, "for-each-ref", "--format=%(refname)", f"refs/heads/restore-guide/draft-recovery/{linked}/")
    # Even a correctly prepared Git tree must survive the deploy builder byte for byte.
    git(source, "checkout", "--quiet", "--detach", base)
    (dist / "needs-new-cache").write_text("old build")
    obsolete = commit(source, "Snapshot from an incompatible build")
    tag = "recovery/" + obsolete
    git(source, "tag", tag)
    git(source, "push", "--quiet", "origin", "refs/tags/" + tag)
    restore(runner, "prepare", tag)
    branch = f"restore-guide/{tag}/{base}"
    git(source, "fetch", "--quiet", "origin", f"refs/heads/{branch}:refs/heads/{branch}")
    merged(source, base, branch)
    restore(source, "verify", branch, ok=False)
    # One difference is allowed: a version saved with a merge collision in its offline cache's file (six main
    # versions of December 10, 2026) is restored as saved, and the builder repairs that file when it is published.
    # A cache the builder changes for any other reason, or a collision together with another changed file, is refused.
    collision = "<<<<<<< HEAD\nold offline cache\n=======\nolder offline cache\n>>>>>>> origin/main\n"
    for label, files, passes in (("a collision in the offline cache", {"sw.js": collision}, True),
                                 ("a cache the builder rewrites", {"rewrites-cache": "x"}, False),
                                 ("a collision and another changed file", {"sw.js": collision, "needs-new-cache": "x"}, False)):
        git(source, "reset", "--quiet", "--hard")
        git(source, "checkout", "--quiet", "--detach", base)
        for name, text in files.items():
            (dist / name).write_text(text)
        snapshot = commit(source, "Snapshot with " + label)
        tag = "recovery/" + snapshot
        git(source, "tag", tag)
        git(source, "push", "--quiet", "origin", "refs/tags/" + tag)
        restore(runner, "prepare", tag)
        branch = f"restore-guide/{tag}/{base}"
        git(source, "fetch", "--quiet", "origin", f"refs/heads/{branch}:refs/heads/{branch}")
        merged(source, base, branch)
        report = restore(source, "verify", branch, ok=passes)
        assert ("repaired when published" in report) == passes, report
        # The restore itself still holds the saved file, collision and all: only publishing repairs it.
        assert git(origin, "rev-parse", branch + ":dist") == git(source, "rev-parse", snapshot + ":dist")
    git(source, "reset", "--quiet", "--hard")
    # A main-branch version saved before tools/check-all.mjs existed keeps today's checks. Saved checks with a
    # symbolic link are refused.
    git(source, "checkout", "--quiet", "--detach", base)
    (source / "tools" / "check-all.mjs").unlink()
    unchecked = commit(source, "A version without the check runner")
    git(source, "checkout", "--quiet", "--detach", base)
    (source / "tools" / "linked-check.py").symlink_to("check-all.mjs")
    linked_checks = commit(source, "Checks with a symbolic link")
    for target in (unchecked, linked_checks):
        git(source, "tag", "recovery/" + target, target)
        git(source, "push", "--quiet", "origin", "refs/tags/recovery/" + target)
    git(source, "checkout", "--quiet", "--detach", base)
    assert "today's checks run" in restore(source, "tests", f"restore-guide/recovery/{unchecked}/{base}")
    refused = subprocess.run([sys.executable, str(SCRIPT), "tests", f"restore-guide/recovery/{linked_checks}/{base}"],
                             cwd=source, env=run_env, capture_output=True, text=True)
    assert refused.returncode and "symbolic link" in refused.stderr, refused.stderr
    restore(source, "tests", "restore-guide/recovery/" + saved, ok=False)
    assert held_checks(source) == today
    test_store(root, origin, source, saved, candidate, base, early)
    git(source, "push", "--quiet", "origin", f"{later}:refs/heads/main")
    restore(runner, "prepare", saved, ok=False)
print("Direct tags, archived and disconnected versions, renamed IDs, exact trees, preserved history, retries, stale restores "
      "and the checks saved with each version passed.")
print("problems: 0")
