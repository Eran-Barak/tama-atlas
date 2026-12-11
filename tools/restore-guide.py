#!/usr/bin/env python3
"""Prepare a review branch, verify a proposed restore against its saved guide, or set out the checks it is held to."""
import json
import os
import re
import shutil
import subprocess
import sys
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlencode

SHA = r"[0-9a-f]{64}"
TAG = rf"(recovery|draft-recovery)/({SHA})"
# On December 11, 2026 the history was rewritten to take a personal email address out of old commits. Every commit
# got a new ID with exactly the same files. This list pairs each earlier ID with its new one. A saved version can have
# its tag, or its store record, under either ID: the tags made before the rewrite still carry the earlier IDs.
# Either ID restores the version.
RENAMES = Path(__file__).with_name("rewritten-commits.txt")


def git(*args, data=None):
    return subprocess.check_output(["git", *args], input=data)


def value(*args):
    return git(*args).decode("ascii").strip()


def remote(name):
    lines = value("ls-remote", "--refs", "origin", name).splitlines()
    return lines[0].split("\t")[0] if lines else None


def unique_fields(pairs):
    record = dict(pairs)
    if len(record) != len(pairs):
        raise ValueError("The recovery record has duplicate fields.")
    return record


@lru_cache(maxsize=None)
def renames():
    mapping = {}
    if RENAMES.exists():
        for line in RENAMES.read_text(encoding="ascii").splitlines():
            if not line.strip() or line.startswith("#"):
                continue
            pair = line.split()
            if len(pair) != 2 or not all(re.fullmatch(SHA, sha) for sha in pair) or pair[0] in mapping:
                raise ValueError("The list of rewritten commit IDs is unreadable.")
            mapping[pair[0]] = pair[1]
    return mapping


def current_key(key):
    """The recovery key under its new commit ID, if it names a commit from before the rewrite."""
    match = re.fullmatch(TAG, key)
    if match and match[2] in renames():
        return f"{match[1]}/{renames()[match[2]]}"
    return key


def check_original(sha, tree):
    if subprocess.run(["git", "cat-file", "-e", sha], stderr=subprocess.DEVNULL).returncode:
        # A draft can disappear after a force push. Network/auth errors must still fail the check.
        read = subprocess.run(["git", "fetch", "--quiet", "--no-tags", "--depth=1", "origin", sha],
                              capture_output=True, env=dict(os.environ, LC_ALL="C"))
        if read.returncode:
            missing = f"not our ref {sha}".encode(), f"couldn't find remote ref {sha}".encode()
            if any(message in read.stderr for message in missing):
                return False
            raise ValueError("Could not verify the original commit with GitHub. Try the restore again.")
    if value("cat-file", "-t", sha) != "commit" or value("rev-parse", f"{sha}^{{tree}}") != tree:
        raise ValueError("The original commit has a different tree from the recovery record.")
    return True


def saved_version(key):
    key = current_key(key)
    match = re.fullmatch(TAG, key)
    if not match:
        raise ValueError("Choose a full recovery key or its 64-character published commit ID.")
    sha = match[2]
    earlier = next((old for old, new in renames().items() if new == sha), None)
    ref = "refs/tags/" + key
    direct = remote(ref)
    if not direct and earlier and remote(f"refs/tags/{match[1]}/{earlier}") == earlier:
        # Tagged before the rewrite, under the earlier ID. Its files are the new commit's files.
        git("fetch", "--quiet", "--no-tags", "--depth=1", "origin", f"refs/tags/{match[1]}/{earlier}")
        if value("rev-parse", "FETCH_HEAD") != earlier or value("cat-file", "-t", earlier) != "commit":
            raise ValueError("The recovery tag changed or does not identify its named commit.")
        tree = value("rev-parse", f"{earlier}^{{tree}}")
        if check_original(sha, tree):
            return sha, tree, f"Git tag under its earlier ID {earlier[:12]}, checked against the new commit"
        return sha, tree, f"Git tag under its earlier ID {earlier[:12]}"
    if direct:
        if direct != sha:
            raise ValueError("The recovery tag points to a different object. Inspect it before restoring.")
        git("fetch", "--quiet", "--no-tags", "--depth=1", "origin", ref)
        if value("rev-parse", "FETCH_HEAD") != sha or value("cat-file", "-t", sha) != "commit":
            raise ValueError("The recovery tag changed or does not identify its named commit.")
        return sha, value("rev-parse", f"{sha}^{{tree}}"), "Git tag"

    # The store records the captured source tree without copying commit authors' personal details.
    store_ref = "refs/heads/recovery-store"
    if not remote(store_ref):
        raise ValueError("No saved version was found for that recovery key.")
    git("fetch", "--quiet", "--no-tags", "--depth=1", "origin", store_ref)
    archived = sha
    if earlier and subprocess.run(["git", "cat-file", "-e", f"FETCH_HEAD:checkpoints/{key}"],
                                  stderr=subprocess.DEVNULL).returncode:
        # Archived before the rewrite under the earlier ID. Its files are the new commit's files.
        archived = earlier
    path = f"FETCH_HEAD:checkpoints/{match[1]}/{archived}"
    try:
        layout = git("ls-tree", "-z", "--format=%(objectmode) %(objecttype) %(path)", path)
        if layout != b"040000 tree files\x00100644 blob record.json\x00":
            raise ValueError("Unexpected files or file modes in checkpoint.")
        record = json.loads(git("cat-file", "blob", path + "/record.json"), object_pairs_hook=unique_fields)
        tree = value("rev-parse", "--verify", path + "/files")
    except (ValueError, subprocess.CalledProcessError) as error:
        raise ValueError("The recovery store has no complete, readable record for that key.") from error
    expected = {"version": 1, "commit": archived, "tree": tree}
    if record != expected or type(record["version"]) is not int or value("cat-file", "-t", tree) != "tree":
        raise ValueError("The archived source tree or record does not match the recovery key.")
    if archived != sha:
        if check_original(sha, tree):
            return sha, tree, f"recovery store, saved under its earlier ID {archived[:12]} and checked against the new commit"
        return sha, tree, f"recovery store, saved under its earlier ID {archived[:12]}"
    if check_original(sha, tree):
        return sha, tree, "recovery store, checked against the original commit"
    return sha, tree, "recovery store, original commit no longer available"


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


def restore_branch(branch):
    match = re.fullmatch(rf"restore-guide/({TAG})/({SHA})", branch)
    if not match:
        raise ValueError("The restore branch name does not identify a saved version and a base.")
    return match[1], match[4]


def verify(branch):
    tag, base = restore_branch(branch)
    merge_parents = parents("HEAD")
    # A normal proposal must be a two-parent merge. GitHub can discard that commit after a squash.
    # Only the checkout step that verified GitHub's recorded merge can identify that one-parent revision.
    landed = os.environ.get("VERIFIED_LANDED_SHA")
    verified_squash = len(merge_parents) == 1 and landed == value("rev-parse", "HEAD")
    if (len(merge_parents) != 2 and not verified_squash) or merge_parents[0] != base:
        raise ValueError("Main changed. Run Restore a guide version again from current main.")
    _, saved_tree, _ = saved_version(tag)
    if value("rev-parse", "HEAD^{tree}") != root_with_saved_guide(base, saved_tree):
        raise ValueError("The proposed merge differs from the saved guide or changes files outside dist/.")
    # Deploy runs the current builder. It must reproduce the saved files, including the offline stamp.
    subprocess.run(["node", "tools/build-offline.mjs"], check=True)
    git("add", "--all", "--force", "--", "dist/")
    if value("write-tree") != value("rev-parse", "HEAD^{tree}"):
        # One difference is expected. The six main versions saved on December 10, 2026 from pull request 31 to
        # pull request 44 hold a service worker with a merge collision on its generated lines, which no browser
        # can read. Today's build settles exactly that (tools/build-guard.mjs). So such a guide is restored as it
        # was saved and published with a service worker that works. Any other difference still stops the restore.
        differing = [path for path in git("diff", "--cached", "--name-only", "-z", "HEAD").decode("utf-8").split("\0") if path]
        collided = re.search(rb"^<{7} ", git("cat-file", "blob", "HEAD:dist/sw.js"), re.M)
        if differing != ["dist/sw.js"] or not collided:
            raise ValueError("Today’s build changes the saved guide. Choose another version or review a compatibility update.")
        print("::notice title=The saved service worker is repaired when published::This version was saved with a merge "
              "collision in dist/sw.js, which no browser can read. The restore keeps the saved files, and the "
              "publishing build rewrites that file's generated lines, so offline use works again.")
    print("The merge restores the complete saved guide, reproduces its build and preserves the rest of its base.")


def tests(branch):
    # Today's checks describe today's guide, so a guide saved before a feature fails the checks added with it
    # (December 8, 2026: today's rules check stopped at a missing sendGift on the guide saved after PR 3). A saved
    # main-branch version is held to the checks main ran when it was saved: its whole tools/ folder replaces
    # today's in this test copy. A draft keeps today's checks, because its own were never reviewed on main and
    # could have been weakened along with its guide. Only the backup workflow writes recovery/ keys, for main
    # revisions; a hand-made recovery/ tag would bring its own checks too. Nothing here changes the branch or main.
    tag, _ = restore_branch(branch)
    if not tag.startswith("recovery/"):
        print("This restore brings back a draft, so today's checks run on it.")
        return
    _, saved_tree, _ = saved_version(tag)
    listing = subprocess.run(["git", "ls-tree", "-r", "-z", f"{saved_tree}:tools"], capture_output=True)
    files = [row.split(b"\t", 1) for row in listing.stdout.split(b"\0") if row] if not listing.returncode else []
    if not any(name == b"check-all.mjs" for _, name in files):
        print("The saved version has no tools/check-all.mjs, so today's checks run on it.")
        return
    if any(not meta.startswith((b"100644 blob ", b"100755 blob ")) for meta, _ in files):
        raise ValueError("The saved checks contain a symbolic link or submodule. They need a separate review.")
    git("rm", "-r", "-q", "--cached", "--ignore-unmatch", "--", "tools")
    shutil.rmtree("tools", ignore_errors=True)
    git("checkout", saved_tree, "--", "tools")
    print(f"::notice title=Checks saved with the restored guide::These checks are the ones main ran when {tag} "
          f"was saved ({len(files)} files in tools/). Today's checks expect features that guide never had.")


def prepare(version):
    tag = version.strip()
    if re.fullmatch(SHA, tag):
        tag = "recovery/" + tag
    asked, tag = tag, current_key(tag)
    saved, saved_tree, storage = saved_version(tag)
    base = value("rev-parse", "HEAD")
    tree = root_with_saved_guide(base, saved_tree)
    kind = "Main-branch version" if tag.startswith("recovery/") else "Proposed version"
    summary = [f"## {kind}", "", f"Selected recovery key: `{tag}`", "",
               f"Verified source: {storage}", "", f"Current main: `{base}`", ""]
    if asked != tag:
        summary[4:4] = [f"This key was renamed when the history was rewritten on December 11, 2026: `{asked}` is now "
                        f"`{tag}`. The files are the same.", ""]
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
        held = ("The checks are the ones main ran when this version was saved."
                if tag.startswith("recovery/") else "A draft is held to today's checks.")
        body = (f"Restore the tracked dist/ files from {tag}. The comparison base is {base}. {held} "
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
        {"prepare": prepare, "verify": verify, "tests": tests}[task](arg)
    except (ValueError, KeyError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
