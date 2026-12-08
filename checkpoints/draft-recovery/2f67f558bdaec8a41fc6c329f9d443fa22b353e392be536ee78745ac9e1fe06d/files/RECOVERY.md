# Back up and restore Tama Atlas

If the guide breaks, **find the last working version in GitHub**, open a restore pull request for it, and merge when **Safe to merge?** is green. The live site changes only after the merge. You can do this in Safari on an iPhone while signed in to GitHub with repository write access.

[Find a backup](https://github.com/Eran-Barak/tama-atlas/actions/workflows/backup-versions.yml) · [Start a restore](https://github.com/Eran-Barak/tama-atlas/actions/workflows/restore-guide.yml) · [Check the live release](https://github.com/Eran-Barak/tama-atlas/actions/workflows/deploy.yml)

## Find the last working version

1. Open **Back up versions** using the link above. In the GitHub repository, the same screen is under **Actions → Back up versions**. Open the run for the change you want to undo, then its **Summary**.
2. In **Recovery points**, use **Before main update** for the version just before a change. To return to a particular release, use **After main update** from its own run. The **Browse** link opens that snapshot. For a branch or pull-request edit, look for **Before the edit** and **Proposed version**. A new branch has **First parent of new branch** if it has a parent. A newly opened pull request has **Main at PR opening**.
3. Expand **Full recovery tags for restore** and copy the whole tag for that row. It includes `recovery/` or `draft-recovery/` and a 64-character commit ID. A row marked **Verification failed** needs investigation and is excluded from this list.
4. Open **Deploy to Cloudflare** for the main commit you chose. Look for successful `deploy` and `live-check` jobs and a **Live check** notice with a passing count and website version. A draft may have passed tests without ever being published. [Release history](CHANGES.md) · [Current handoff](HANDOFF.md)

One known working point is the illustrated guide from December 8, 2026, merged in [PR 9](https://github.com/Eran-Barak/tama-atlas/pull/9). The production run recorded **41 passing checks** for `tama-atlas-6ff187559619`. Copy this full main-branch tag.

```text
recovery/13b824d9902e059b3c8d401e4ff3c3e9d8464df626811bf0baff46d2ff46eca8
```

[Verified production run](https://github.com/Eran-Barak/tama-atlas/actions/runs/48084972018) · [Browse that commit](https://github.com/Eran-Barak/tama-atlas/tree/13b824d9902e059b3c8d401e4ff3c3e9d8464df626811bf0baff46d2ff46eca8) · [Download its source ZIP](https://github.com/Eran-Barak/tama-atlas/archive/13b824d9902e059b3c8d401e4ff3c3e9d8464df626811bf0baff46d2ff46eca8.zip)

## Restore from an iPhone

1. Open [Restore a guide version](https://github.com/Eran-Barak/tama-atlas/actions/workflows/restore-guide.yml). Tap **Run workflow**, keep **Branch** on **main**, paste the complete tag in the version field (`version`), and tap **Run workflow** again. For a main-branch backup, the full commit ID alone also works.
2. Open the new run and its **Summary**. Tap **Open the restore pull request**, then **Create pull request**. The comparison is already set to restore into `main`. If the summary says the guide already matches, you are finished. If the same restore already has an open pull request, use that one.
3. Review **Files changed** and confirm the version you selected. Wait for **Safe to merge?** to turn green. A red result gives the next agent a failing check to investigate. If `main` advanced since the restore branch was prepared, start a fresh restore for the same tag against the new `main` and close the superseded pull request.
4. Tap **Merge pull request** and confirm. Open the new merge commit’s [deployment](https://github.com/Eran-Barak/tama-atlas/actions/workflows/deploy.yml). Confirm both jobs passed, read the website version in the **Live check** notice and try the affected feature at [tamaatlas.com](https://tamaatlas.com).

For the next agent, the generated branch is `restore-guide/<tag>/<full main commit ID>`, where `<tag>` includes the `recovery/` or `draft-recovery/` prefix. The **Check recovery branches and the saved guide** step in **Checks (rules, accounts and games)** compares the proposed merge tree with the selected guide and its base on `main`. It also checks that today’s build reproduces the saved guide. If a historical version needs a different builder or includes a symbolic link or submodule under `dist/`, choose another checkpoint or prepare a separate compatibility pull request.

The restore commit makes `dist/` exactly match the chosen revision, including removing site files that were added later. This restores the pages, scripts, images, offline cache and browser-side sign-in and sync code. It keeps the current Worker, database schema, deployment settings, tools, workflows and documentation. For an older restore that affects sign-in or progress, check compatibility with the current Worker and existing saves before merging. A change confined to the Worker or infrastructure needs its own reviewed fix.

To undo a restore, use **Before main update** from the main-branch backup of the restore merge and repeat these steps. Both restore operations are new commits with their own review history.

## What is saved

| GitHub event | Automatic recovery points |
| --- | --- |
| Push or merge to `main` | The commits before and after the push get `recovery/<full commit ID>` tags. A normal multi-commit push also saves the first-parent revisions in between. The workflow backfills up to six recent main revisions when available. |
| Push to a working branch in this repository that includes the backup workflow | The previous and new tips get draft tags. A normal push also saves the first-parent edits between them. On a new branch, the workflow saves its shared base and intervening first-parent edits when available. A force-push preserves both tips. |
| Open or reopen a pull request from a branch in this repository into `main` | The base and proposed head get `draft-recovery/<full commit ID>` tags. |
| Push another change to that pull request | The previous and new heads get draft tags. The old head keeps its tag if the branch is replaced by a force-push. |
| Run **Back up versions** manually on `main` | Leave the optional `commit` field blank for current `main`, or enter a full commit ID from its first-parent history. The run saves that commit and its first parent where available. |

The same commit can serve as **After** for one change and **Before** for the next. Tags point to the whole tracked repository at that commit. The automated restore reads only its website directory. GitHub can only capture an edit after a commit reaches it. The pull-request workflow covers branches belonging to this repository. A working branch needs the backup workflow in its revision for its own pushes to trigger it. Deleting a branch keeps its existing recovery tags. Check the run summary to confirm each saved point.

## Keep an independent copy

Tags remain in the repository after Actions logs expire. A person with permission can delete a tag or the repository. To keep an independent snapshot, tap **ZIP** for the commit in the run summary. You can also open [Tags](https://github.com/Eran-Barak/tama-atlas/tags), find the exact tag and tap **zip**. In Safari, open **Downloads**, then use **Share → Save to Files** to keep the archive somewhere you control. Retain the full commit ID alongside it.

The ZIP contains the tracked files for that version. Extract the ZIP to read its files offline. To run the guide on a computer, start the [local test server](README.md#running-a-local-copy) from the extracted project. A full Git backup including history and tags requires a separate Git clone or mirror. These are source-code backups. Customer accounts, email addresses, device-sync records, visitors’ browser saves and repository secrets live outside them.

## Before editing locally

Work on a branch from current `main`. To mark an exact local starting point before an edit, choose a unique tag name for your current commit.

```sh
git status --short
git tag local-checkpoint/before-food-planner HEAD
```

A tag preserves a commit. If useful work is still uncommitted, review and commit only the intended project files on your working branch first, then tag that commit. A local tag stays on that computer. Push the working branch with the backup workflow to this repository to start automatic draft backups. Opening its pull request into `main` also saves the base and proposed head. The restore workflow accepts the repository’s `recovery/` and `draft-recovery/` tags.
