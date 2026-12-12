# Working on Tama Atlas with ChatGPT or Codex

The owner reads on an iPhone. Use short, plain replies and report what a visitor can do. Work from the current `main` branch of `Eran-Barak/tama-atlas`. The production guide is [tamaatlas.com](https://tamaatlas.com).

## Read before starting

1. [AGENTS.md](AGENTS.md) contains the owner’s working rules and review requirements.
2. [HANDOFF.md](HANDOFF.md) gives the release baseline, open questions, setup, verification and publishing steps.
3. [HANDOFF-gameplay.md](HANDOFF-gameplay.md) records recent work on the games, simulator rules, illustrated guide and iPhone layouts. [CHANGES.md](CHANGES.md) has the longer history.

Then follow the owner’s current request. The old introductory task shipped in [pull request 4](https://github.com/Eran-Barak/tama-atlas/pull/4). Neon’s Galaxy view, the phone gameplay pass and the illustrated routes also shipped. Their evidence and limitations are recorded in the handoff.

Keep the **Choose your model** sheet and the **Shell simulators** picker as simple as they are: each shell’s photo, name and one line on a plain card. The owner found the look with each field’s landscape behind the shell cluttered and asked that no agent bring it back; Shell simulators offers it only as **Field pictures**, a layout visitors choose, with Simple the default ([why](HANDOFF.md#choose-your-model-stays-simple-december-11)).

## Getting a working copy

This repository uses Git’s SHA-256 object format. In an existing checkout, confirm the remote and fetched main revision. Use these commands for a new checkout with a compatible Git.

```sh
git clone https://github.com/Eran-Barak/tama-atlas
cd tama-atlas
git rev-parse --show-object-format
git rev-parse HEAD
```

The first `rev-parse` should print `sha256`. The history was rewritten on December 11, 2026 and every commit has a new ID. A checkout from before then must be replaced: `git pull` there stops with “refusing to merge unrelated histories”. Clone again, and never push a branch from the older copy ([why](HANDOFF.md#history-rewrite-december-11)). If an environment picker cannot provision the repository, try the public clone and the session’s available GitHub connection. In a read-only session, the raw files on `main` are accessible from the [repository](https://github.com/Eran-Barak/tama-atlas). Keep the canonical repository and its history intact. A repository migration requires a separate owner decision.

Check what the session can actually read and write for the task. For an implementation, use a clean branch based on current `main`. A signed-in Git client or a GitHub connection with branch and pull-request access can deliver the work. If a connection writes individual files, include generated files and new binary assets, then verify the remote branch’s tree matches the tested local tree. A public clone alone provides read access. If writing is blocked, report the exact failed step and which work was verified. Credentials belong in the service’s sign-in or secret settings.

## Delivery

Use [the handoff](HANDOFF.md) for the build, check groups and production verification. Preserve existing saved progress. For gameplay changes, follow a real visitor path through the affected guide, simulator or game, including touch and Back where relevant. Use the owner’s requested review or publishing scope.

For a rollback or a checkpoint before local editing, use [the recovery guide](RECOVERY.md). It explains which revisions GitHub saves and how to propose an exact website restore on a new branch.

For a published update, follow the pull request until **Safe to merge?** passes on the revision being merged. Follow the resulting merge commit through `deploy` and `live-check`, read the live notice and try the changed path on [the public guide](https://tamaatlas.com). For a docs-only change, verify the revised instructions on GitHub and expect the current site version to stay the same. State what was checked on a physical device and what used browser emulation when this distinction matters.

## First task (completed)

Earlier handoff messages may say “do the First task.” The shop-code guard and all three verified factual updates were merged in pull request 4. The Shop list stays empty and its tab stays hidden. Use the [first-task record](HANDOFF-first-task.md) for the release, sources and checks. For an old prompt containing only that task, report its completed status.

## 7. Research tasks

Earlier messages may refer to “task 1 in section 7.” This is the remaining research brief. The current list of gaps and discredited claims lives in [Work still open](HANDOFF.md#work-still-open).

1. **Research unresolved device behavior.** Check the current handoff for the precise gap and shell. Prior questions include missing drain rates, later-model level unlocks, travel beyond Sweet Planet on Neon and Lab code compatibility. For each result, record the shell or region, the source link, a short supporting passage or manual page, and whether the evidence is official, community-reported or inconclusive. Keep conflicting readings visible. A report may leave a question open.
2. **Reproduce a reported problem.** Use the owner’s specific shell, goal, screen size and saved state. Repeat the same journey on the live site after a fix. The WebKit results in the gameplay handoff are emulation. Real hardware still matters for touch feel, sound, installation and notifications.

For factual changes, open the evidence during the current task. Read illustrated manuals as images and use a browser for interactive sources. GitHub issue 2 and earlier assistant suggestions are research leads. The first-task record identifies which claims were accepted. Existing estimates in the simulators are labeled practice behavior.
