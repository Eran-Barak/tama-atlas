#!/usr/bin/env python3
"""Prepare a review branch or verify a proposed restore against its saved guide."""
import os
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlencode

SHA = r"[0-9a-f]{64}"
TAG = rf"(recovery|draft-recovery)/({SHA})"


def git(*args, data=None):
    return subprocess.check_output(["git", *args], input=data)


def value(*args):
    return git(*args).decode("ascii").strip()


def remote(name):
    lines = value("ls-remote", "--refs", "origin", name).splitlines()
    return lines[0].split("\t")[0] if lines else None


def saved_commit(tag):
    match = re.fullmatch(TAG, tag)
    if not match:
        raise ValueError("Choose a full recovery tag or its 64-character commit ID.")
    sha = match[2]
    git("fetch", "--quiet", "--no-tags", "--depth=1", "origin", "refs/tags/" + tag)
    if value("rev-parse", "FETCH_HEAD") != sha or value("cat-file", "-t", sha) != "commit":
        raise ValueError("The selected tag does not point directly to its named commit.")
    return sha


def root_with_saved_guide(base, saved):
    # Operate on Git tree records. No files from the chosen version are executed or unpacked.
    entries = git("ls-tree", "-z", base).split(b"\0")
    guide = git("ls-tree", "-z", saved, "--", "dist").rstrip(b"\0")
    if not guide.startswith(b"040000 tree ") or not guide.endswith(b"\tdist"):
        raise ValueError("The saved version does not contain a dist directory.")
    files = git("ls-tree", "-r", "-z", f"{saved}:dist").split(b"\0")
    if any(row and not row.startswith((b"100644 blob ", b"100755 blob ")) for row in files):
        raise ValueError("The saved guide contains a symbolic link or submodule. It needs a separate review.")
    for path in ("dist/index.html", "dist/sw.js"):
        if value("cat-file", "-t", f"{saved}:{path}") != "blob":
            raise ValueError(f"The saved version has no guide file at {path}.")
    entries = [line for line in entries if line and line.split(b"\t", 1)[1] != b"dist"]
    return git("mktree", "-z", data=b"\0".join([*entries, guide]) + b"\0").decode("ascii").strip()


def parents(commit):
    lines = git("cat-file", "-p", commit).split(b"\n\n", 1)[0].splitlines()
    return [line[7:].decode("ascii") for line in lines if line.startswith(b"parent ")]


def verify(branch):
    match = re.fullmatch(rf"restore-guide/({TAG})/({SHA})", branch)
    if not match:
        raise ValueError("The restore branch name does not identify a saved version and a base.")
    tag, base = match[1], match[4]
    merge_parents = parents("HEAD")
    if len(merge_parents) != 2 or merge_parents[0] != base:
        raise ValueError("Main changed. Run Restore a guide version again from current main.")
    saved = saved_commit(tag)
    if value("rev-parse", "HEAD^{tree}") != root_with_saved_guide(base, saved):
        raise ValueError("The proposed merge differs from the saved guide or changes files outside dist/.")
    # Deploy runs the current builder. It must reproduce the saved files, including the offline stamp.
    subprocess.run(["node", "tools/build-offline.mjs"], check=True)
    git("add", "--all", "--force", "--", "dist/")
    if value("write-tree") != value("rev-parse", "HEAD^{tree}"):
        raise ValueError("Today’s build changes the saved guide. Choose another version or review a compatibility update.")
    print("The merge restores the complete saved guide, reproduces its build and preserves the rest of its base.")


def prepare(version):
    tag = version.strip()
    if re.fullmatch(SHA, tag):
        tag = "recovery/" + tag
    saved = saved_commit(tag)
    base = value("rev-parse", "HEAD")
    tree = root_with_saved_guide(base, saved)
    kind = "Published version" if tag.startswith("recovery/") else "Pull-request candidate"
    summary = [f"## {kind}", "", f"Selected tag: `{tag}`", "", f"Current main: `{base}`", ""]
    if remote("refs/heads/main") != base:
        raise ValueError("Main changed during preparation. Run the workflow again from main.")
    if tree == value("rev-parse", "HEAD^{tree}"):
        summary.append("The guide files on main already match this saved version. No restore is needed.")
    else:
        branch = f"restore-guide/{tag}/{base}"
        ref = "refs/heads/" + branch
        if not remote(ref):
            commit = value("-c", "user.name=Tama Atlas recovery", "-c",
                           "user.email=41898282+github-actions[bot]@users.noreply.github.com",
                           "commit-tree", tree, "-p", base, "-m", f"Restore guide from {tag}")
            # Empty lease means create only. If another run wins, verify its result below.
            pushed = subprocess.run(["git", "push", "--porcelain", "--force-with-lease=" + ref + ":",
                                     "origin", f"{commit}:{ref}"], check=False)
            if pushed.returncode and not remote(ref):
                raise ValueError("Could not create the restore branch. Check this run’s Git permission.")
        git("fetch", "--quiet", "--no-tags", "--depth=1", "origin", ref)
        if value("rev-parse", "FETCH_HEAD^{tree}") != tree or parents("FETCH_HEAD") != [base]:
            raise ValueError("That restore branch has changed. Inspect it before preparing another restore.")
        if remote("refs/heads/main") != base:
            raise ValueError("Main advanced while creating the branch. Prepare a new restore from main.")
        title = f"Restore the guide to {saved[:12]}"
        body = (f"Restore the tracked dist/ files from {tag}. The comparison base is {base}. "
                "Review the account client and offline behavior against the current Worker. "
                "Wait for Safe to merge? before publishing.")
        query = urlencode({"quick_pull": "1", "title": title, "body": body})
        url = f"{os.environ['GITHUB_SERVER_URL']}/{os.environ['GITHUB_REPOSITORY']}/compare/main...{branch}?{query}"
        summary += [f"[Open the restore pull request]({url})", "",
                    "Tap **Create pull request**. Review the changes and wait for **Safe to merge?** before merging.",
                    "If main advances first, prepare a fresh restore from main.",
                    "", "The proposed change restores tracked files under `dist/`. It preserves the current Worker, "
                    "database schema, workflows, project tools and documentation."]
    report = "\n".join(summary) + "\n"
    with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as output:
        output.write(report)
    print(report)


if __name__ == "__main__":
    try:
        task, arg = sys.argv[1:]
        {"prepare": prepare, "verify": verify}[task](arg)
    except (ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
