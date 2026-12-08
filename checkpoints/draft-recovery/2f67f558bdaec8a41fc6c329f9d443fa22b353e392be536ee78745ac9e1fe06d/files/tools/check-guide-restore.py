#!/usr/bin/env python3
"""Exercise recovery on a temporary SHA-256 remote, including the pull-request merge gate."""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).with_name("restore-guide.py").resolve()
run_env = dict(os.environ, GIT_AUTHOR_NAME="Local test", GIT_COMMITTER_NAME="Local test",
               GIT_AUTHOR_EMAIL="test@example.invalid", GIT_COMMITTER_EMAIL="test@example.invalid",
               GITHUB_SERVER_URL="https://github.com", GITHUB_REPOSITORY="test/guide")


def command(cwd, *args, ok=True):
    result = subprocess.run(args, cwd=cwd, env=run_env, capture_output=True, text=True)
    if (result.returncode == 0) != ok:
        raise AssertionError(f"{args}: unexpected return code {result.returncode}\n{result.stdout}\n{result.stderr}")
    return result.stdout.strip()


def git(cwd, *args):
    return command(cwd, "git", *args)


def restore(cwd, *args, ok=True):
    return command(cwd, sys.executable, str(SCRIPT), *args, ok=ok)


def commit(cwd, msg):
    git(cwd, "add", "-A")
    git(cwd, "commit", "--quiet", "-m", msg)
    return git(cwd, "rev-parse", "HEAD")


def merged(cwd, base, branch):
    git(cwd, "checkout", "--quiet", "--detach", base)
    git(cwd, "merge", "--quiet", "--no-ff", "-m", "Preview pull request", branch)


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
    (source / "tools" / "build-offline.mjs").write_text(
        "import { existsSync, writeFileSync } from 'node:fs';"
        "if (existsSync('dist/needs-new-cache')) writeFileSync('dist/generated.js', 'different');")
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
    base = commit(source, "Current release")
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
        assert ("Pull-request candidate" in report) == (kind == "draft-recovery")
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
    git(source, "push", "--quiet", "origin", f"{later}:refs/heads/main")
    restore(runner, "prepare", saved, ok=False)
print("Published and draft saves, exact trees and preserved history, idempotent retry and stale restore checks passed.")
print("problems: 0")
