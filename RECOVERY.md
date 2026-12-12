# Back up and restore Tama Atlas

If the guide breaks, **find the last working version in GitHub**, open a restore pull request for it, and merge when **Safe to merge?** is green. GitHub keeps the merge locked until then. The live site changes only after the merge. You can do this in Safari on an iPhone while signed in to GitHub with repository write access.

[Find a backup](https://github.com/Eran-Barak/tama-atlas/actions/workflows/backup-versions.yml) · [Find a Copilot draft](https://github.com/Eran-Barak/tama-atlas/actions/workflows/backup-drafts.yml) · [Start a restore](https://github.com/Eran-Barak/tama-atlas/actions/workflows/restore-guide.yml) · [Check the live release](https://github.com/Eran-Barak/tama-atlas/actions/workflows/deploy.yml)

## Find the last working version

1. Open **Back up versions** using the link above. In the GitHub repository, the same screen is under **Actions → Back up versions**. Open the run for the change you want to undo, then its **Summary**.
2. In **Recovery points**, use **Before main update** for the version just before a change. To return to a particular release, use **After main update** from its own run. The **Browse** link opens that snapshot. For an earlier draft, look for **Before the edit** in the branch-push backup, or **Proposed version** in its earlier check’s backup. For a version Copilot pushed, open **Back up drafts** instead: each version appears once, in the run that first saved it, with its branch or pull request in brackets.
3. Expand **Full recovery IDs for restore** and copy the whole version ID for that row. It includes `recovery/` or `draft-recovery/` and a 64-character commit ID. A row marked **Verification failed** needs investigation and is excluded from this list.
4. Open **Deploy to Cloudflare** for the main commit you chose. Look for successful `deploy` and `live-check` jobs and a **Live check** notice with a passing count and website version. A draft may have passed tests without ever being published. [Release history](CHANGES.md) · [Current handoff](HANDOFF.md)

The latest verified release is named at the top of **Current release** in the [handoff](HANDOFF.md#current-release), with its recovery ID, website version and production run. To undo it, open the **Back up versions** run of its merge and use **Before main update**.

Six main versions saved on December 10, 2026, from [PR 31](https://github.com/Eran-Barak/tama-atlas/pull/31) to [PR 44](https://github.com/Eran-Barak/tama-atlas/pull/44), hold a file for offline use (`dist/sw.js`) that no browser can read: a merge collision was left in it. They can be restored like any other. The restore pull request notes **The saved service worker is repaired when published**, and the site that goes out works offline again. The version just before [PR 45](https://github.com/Eran-Barak/tama-atlas/pull/45) is one of the six.

One known working point is the illustrated guide from December 8, 2026, merged in [PR 9](https://github.com/Eran-Barak/tama-atlas/pull/9). The production run recorded **41 passing checks** for `tama-atlas-6ff187559619`. The backup and handoff work in [PR 10](https://github.com/Eran-Barak/tama-atlas/pull/10) and [PR 11](https://github.com/Eran-Barak/tama-atlas/pull/11) kept the same website files. Copy this main-branch recovery ID.

```text
recovery/336403589c39180633baf4a89c13a976de465f71c3efb12b572a451d6127a712
```

[Verified production run](https://github.com/Eran-Barak/tama-atlas/actions/runs/48084972018) · [Browse that commit](https://github.com/Eran-Barak/tama-atlas/tree/336403589c39180633baf4a89c13a976de465f71c3efb12b572a451d6127a712) · [Download its source ZIP](https://github.com/Eran-Barak/tama-atlas/archive/336403589c39180633baf4a89c13a976de465f71c3efb12b572a451d6127a712.zip)

## Restore from an iPhone

1. Open [Restore a guide version](https://github.com/Eran-Barak/tama-atlas/actions/workflows/restore-guide.yml). Tap **Run workflow**, keep **Branch** on **main**, paste the complete recovery ID in the version field (`version`), and tap **Run workflow** again. For a main-branch backup, the full commit ID alone also works.
2. Open the new run and its **Summary**. Tap **Open the restore pull request**, then **Create pull request**. The comparison is already set to restore into `main`. If the summary says the guide already matches, you are finished. If the same restore already has an open pull request, use that one.
3. Review **Files changed** and confirm the version you selected. Wait for **Safe to merge?** to turn green: **Merge pull request** stays locked until it is ([the rule on main](HANDOFF.md#the-rule-on-main-december-10)). A red result gives the next agent a failing check to investigate. If `main` advanced since the restore branch was prepared, start a fresh restore for the same ID against the new `main` and close the superseded pull request.
4. Tap **Merge pull request** and confirm. Open the new merge commit’s [deployment](https://github.com/Eran-Barak/tama-atlas/actions/workflows/deploy.yml). Confirm both jobs passed, read the website version in the **Live check** notice and try the affected feature at [tamaatlas.com](https://tamaatlas.com).

For the next agent, the generated branch is `restore-guide/<recovery ID>/<full main commit ID>`, where the recovery ID includes the `recovery/` or `draft-recovery/` prefix. The **Check recovery branches and the saved guide** step in **Checks (rules, accounts and games)** compares the proposed merge tree with the selected guide and its base on `main`. It also checks that today’s build reproduces the saved guide. If a historical version needs a different builder or includes a symbolic link or submodule under `dist/`, choose another checkpoint or prepare a separate compatibility pull request.

Every part of the check then holds a restored main-branch version to the checks main ran when it was saved. The step **Use the checks saved with a restored guide** puts that version’s `tools/` folder in the test copy, because today’s checks expect features an older guide never had. On December 8, 2026, undoing PR #12 gave 37 problems in today’s rules check and none in the checks saved with the earlier version, and today’s rules check stopped at a missing Gift feature on the guide saved after PR 3. The run notes name the saved version whose checks ran. A restored draft keeps today’s checks, because its own were never reviewed on `main` and could have been weakened along with its guide. The restore branch itself still changes only `dist/`, and the deploy that follows a merge runs today’s live check.

The restore commit makes `dist/` exactly match the chosen revision, including removing site files that were added later. This restores the pages, scripts, images, offline cache and browser-side sign-in and sync code. It keeps the current Worker, database schema, deployment settings, tools, workflows and documentation. For an older restore that affects sign-in or progress, check compatibility with the current Worker and existing saves before merging. A change confined to the Worker or infrastructure needs its own reviewed fix.

To undo a restore, use **Before main update** from the main-branch backup of the restore merge and repeat these steps. Both restore operations are new commits with their own review history.

## What is saved

| GitHub event | Automatic recovery points |
| --- | --- |
| Push or merge to `main` | Both endpoints get `recovery/<full commit ID>` identifiers. Normal multi-commit pushes also save intermediate first-parent revisions when the comparison is available. The workflow backfills up to eight recent main revisions, including the previous tip. This backfill window puts no time limit on saved points. |
| Push to a working branch in this repository that includes the backup workflow, except Copilot’s `copilot/` branches | The old and new heads get `draft-recovery/<full commit ID>` identifiers, including on a force-push. Ordinary pushes also save intermediate first-parent changes where Git can establish the history. For a new branch, look for its base or the first parent of its tip. |
| GitHub starts **Check a pull request** for a same-repository pull request into `main`, except from a `copilot/` branch | Once GitHub confirms the matching pull request and its base, the backup saves **Proposed version** (the revision tested) and **Main for PR checks** (or **Main at PR lookup** if GitHub supplied the base later) (its base). This also applies to reruns. Earlier candidates remain in their preceding backup runs. |
| Every hour, when a change to the sweep workflow or its helper reaches `main`, and whenever **Back up drafts** is run from the Actions tab | Each working branch, and each pull request changed in the last 14 days, is read from `main`. Every version on its own line since it left `main` that has no recovery point yet gets `draft-recovery/<full commit ID>`, as does the `main` version it started from when that has none. This is how Copilot’s versions are saved: GitHub holds the runs its pushes start until you tap **Approve and run workflows**, and a run still waiting when the pull request closes ends as **Failure** without saving anything. A version replaced by a force-push before the next sweep is not saved. |
| Run **Back up versions** manually on `main` | Leave the optional `commit` field blank for current `main`, or enter a full commit ID from its first-parent history. The run saves that commit and its first parent where available. |

A checkpoint contains the whole tracked repository at that revision. Restore uses its website directory. Fork pull requests and edits on a computer are outside the automatic backups. A working branch needs the backup workflow in its revision to trigger it on push. The pull-request backup starts when the normal GitHub checks start. An unresolved merge conflict can prevent those checks from starting. If no check starts, or GitHub cannot match the tested revision to a qualifying pull request, use the branch-push backup or a previous saved version. For branches created by automation that triggers no push workflow, **Back up drafts** saves the versions within the hour. The **Back up versions** and **Back up drafts** summaries list the points actually saved.

## Where a version lives

GitHub ordinarily saves the version as a tag. If GitHub refuses to tag an older revision, **Back up versions** can save its full source on the repository’s dedicated `recovery-store` branch. Use the same recovery ID in **Restore a guide version**. It locates and verifies the source automatically.

For a maintainer inspecting the store, the exact source files are under `checkpoints/<scope>/<full commit ID>/files/`. Here `<scope>` is `recovery` or `draft-recovery`. The adjacent `record.json` contains the format version, original commit ID and original source-tree ID. Restore verifies the saved files against that tree ID and cross-checks the original commit when it is available. A conflicting existing tag fails verification and needs a maintainer’s review. The workflow excludes pushes to the store itself. Leave the store branch and existing tags intact.

Right after GitHub creates a tag or moves the store branch, it can briefly report the old value or “not found”. The backup waits and reads again, for about 15 seconds in all, before it marks a version **Verification failed**. If a run still fails that way and the tag now exists, rerun the failed job. The rerun verifies the existing tag without changing it.

## Recovery IDs from before December 11

On December 11, 2026 the repository’s history was rewritten to take a personal email address out of old commits, and every commit got a new ID ([what changed](HANDOFF.md#history-rewrite-december-11)). The files of every version stayed exactly the same. [`tools/rewritten-commits.txt`](tools/rewritten-commits.txt) lists each earlier ID with its new one.

- **Restore with either ID.** Paste an earlier recovery ID from a run summary dated before December 11, or its new one from these notes. The run’s summary says when it read one ID under the other.
- **Where they are saved.** The tags made before the rewrite still carry their earlier IDs (Claude’s cloud sessions cannot push tags, so they were not moved), and `recovery-store` holds 21 versions under their earlier IDs. Restore finds a version under either ID.
- **Moving the tags.** The owner can move them once with `bash tools/move-recovery-tags.sh`, from a codespace on `main` or any copy that can push tags. It adds each tag under its new ID after checking that the files match, then deletes the tag under the earlier ID. Restore keeps accepting both IDs, but the **Browse** and **ZIP** links in run summaries from before December 11 stop opening.
- **Old run summaries.** Their **Browse** and **ZIP** links still open the earlier commits through those tags. The same files are under the new commit in [`tools/rewritten-commits.txt`](tools/rewritten-commits.txt).
- **New backups** get tags under new IDs and never save an earlier ID, even when a closed pull request still shows one as its head.

## Keep an independent copy

Recovery tags and the backup branch remain in the repository after Actions logs expire. Anyone with the relevant permission can delete the underlying tag, backup branch or repository. Keep an independent copy of important releases. In the run summary, tap **ZIP** for the version you want. For a stored historical version, **Browse** opens its saved source folder and **ZIP** downloads just that version’s files. For a directly tagged version, you can also open [Tags](https://github.com/Eran-Barak/tama-atlas/tags), find the exact tag and tap **zip**. In Safari, open **Downloads**, then use **Share → Save to Files** to keep the archive somewhere you control. Retain the full commit ID alongside it.

The ZIP contains the tracked files for that version. Extract the ZIP to read its files offline. To run the guide on a computer, start the [local test server](README.md#running-a-local-copy) from the extracted project. A full Git backup including history and tags requires a separate Git clone or mirror. These are source-code backups. Customer accounts, email addresses, device-sync records, visitors’ browser saves and repository secrets live outside them.

## Recover tools or server files

To restore a file outside `dist/`, give the next agent the recovery ID and exact path. A request could read “Restore `tools/build-offline.mjs` from this version. Check it against today’s guide and open a pull request.”

Start a new branch from current `main`. Copy the named file from the selected ZIP, tagged commit or archived `files/` directory. Review the diff, test it with the current site and Worker, and follow the normal pull-request checks. For a server recovery, preserve visitor data and check compatibility first. Changes to the live database schema, domain, DNS or Cloudflare settings need the owner’s explicit agreement. [Owner’s instructions](AGENTS.md)

## Before editing locally

Work on a branch from current `main`. To mark an exact local starting point before an edit, choose a unique tag name for your current commit.

```sh
git status --short
git tag local-checkpoint/before-food-planner HEAD
```

A tag preserves a commit. If useful work is still uncommitted, review and commit only the intended project files on your working branch first, then tag that commit. A local tag stays on that computer. Push the working branch with the backup workflow to this repository to start automatic draft backups. When GitHub starts checks for a same-repository pull request into `main`, look for the corresponding draft backup. Use an ID beginning with `recovery/` or `draft-recovery/` for the restore workflow.
