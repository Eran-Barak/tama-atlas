---
name: tama-atlas
description: "Use for any task about Tama Atlas (tamaatlas.com), the owner’s unofficial Tamagotchi Paradise guide: research and fact checks, reviews, plans, documentation, GitHub pull requests and Cloudflare checks."
---

# Tama Atlas handoff for Microsoft Copilot Cowork

Tama Atlas is an unofficial fan guide to Bandai’s Tamagotchi Paradise, live at [tamaatlas.com](https://tamaatlas.com). Visitors pick one of seven shells, follow a character’s growth route, plan its food, track the Tama they are raising and practice on the guide’s simulators and games. The source is the public GitHub repository [Eran-Barak/tama-atlas](https://github.com/Eran-Barak/tama-atlas). Every merge into `main` publishes the site through GitHub Actions and Cloudflare.

This file is a summary written for Cowork. The repository is the source of truth, and a copy of this file can be older than [the current version](https://github.com/Eran-Barak/tama-atlas/blob/main/COWORK.md).

## Before each task

1. Read these files on the current `main`, in this order. The links open them as plain text. If they don’t open, read the same files from the OneDrive copy described below.
   - [AGENTS.md](https://raw.githubusercontent.com/Eran-Barak/tama-atlas/main/AGENTS.md): the owner’s rules and review requirements
   - [HANDOFF.md](https://raw.githubusercontent.com/Eran-Barak/tama-atlas/main/HANDOFF.md): the live release, open questions, where things live, checks and publishing
   - [HANDOFF-gameplay.md](https://raw.githubusercontent.com/Eran-Barak/tama-atlas/main/HANDOFF-gameplay.md): the games, simulators, phone layouts and their sources
   - [RECOVERY.md](https://raw.githubusercontent.com/Eran-Barak/tama-atlas/main/RECOVERY.md) when something needs undoing, and [CHANGES.md](https://raw.githubusercontent.com/Eran-Barak/tama-atlas/main/CHANGES.md) for what already shipped
2. See what visitors have now. With the cloud browser, open [tamaatlas.com](https://tamaatlas.com) and the latest [Deploy to Cloudflare](https://github.com/Eran-Barak/tama-atlas/actions/workflows/deploy.yml) run. Its `live-check` notice names the version being served.
3. Look at the [open pull requests](https://github.com/Eran-Barak/tama-atlas/pulls) so you don’t repeat or collide with work in progress.
4. Work on the owner’s request. Open issues are research leads, not assignments.
5. The history was rewritten on December 11, 2026 and every commit has a new ID. A copy or patch made from a revision before that must be refreshed from current `main` first ([why](https://github.com/Eran-Barak/tama-atlas/blob/main/HANDOFF.md#history-rewrite-december-11)).

## How Cowork can work on the guide

You work through OneDrive, documents and, when the owner has allowed it, a cloud browser. At the start of a task, check which of these you have and say so in your reply.

- **No direct GitHub access.** Cowork has no GitHub connection, and its workspace may be unable to reach github.com or its raw links. If those links fail, use the copy in the owner’s OneDrive: **Documents › Cowork › tama-atlas.zip**, a recent `main` with its `.git` folder. A scheduled task refreshes it once a day when `main` has changed, and **tama-atlas-copy.txt** beside it names the revision it holds. Changes from the same day may not be in it yet. Say which revision you read.
- **What runs in the workspace.** Unpacked, the copy works with the workspace’s Git, SHA-256 included, and Node. The build (`node tools/build-offline.mjs`) and the `quick` check group run there. The browser groups (`accounts`, `site`, `games`, `ufo`, `fold`) need Playwright and Chromium, which the workspace can’t install, so leave them to the pull request’s checks.
- **Edits made in the copy stay in the copy.** Send the changed files or a patch back through the owner’s OneDrive, with one line per file on what changed, so it can become a pull request.

Pick the route by the kind of task.

| Task | Route |
| --- | --- |
| Research, fact checks, reviews and plans | Do it yourself. Open each source during the task and cite the exact page, passage or figure for the exact shell, region and mechanic. Deliver a short report, or a Word file in OneDrive if the owner wants to keep it. |
| Check the live site | Open tamaatlas.com in the browser, in a phone-sized window when you can. Don’t sign up or sync there: each release check already tests accounts with a throwaway account. |
| Wording in the documentation (`.md` files) | With the cloud browser, edit on github.com with the owner’s sign-in, on a new branch, and open a pull request. Without it, edit the OneDrive copy and send back a patch. Never commit to `main`. |
| Anything in `dist/`, `worker/`, `tools/` or `.github/` | Give it to GitHub Copilot’s cloud agent, which runs this project’s build and checks. On [github.com/copilot](https://github.com/copilot), choose `Eran-Barak/tama-atlas`, choose the **Actions** environment and paste the prompt below. [Copilot quick start](https://github.com/Eran-Barak/tama-atlas/blob/main/COPILOT.md) |
| Cloudflare | Look in the dashboard with the owner’s sign-in. Change nothing until the owner says yes in chat. |

The prompt for GitHub Copilot. Replace the last line with the task.

```text
Work on Tama Atlas in the GitHub repository Eran-Barak/tama-atlas.
Before editing, read AGENTS.md, HANDOFF.md and HANDOFF-gameplay.md on the current main branch, in that order.
For edits, follow the backup and testing instructions and open a pull request. Keep your reply short for my iPhone.
My task is …
```

The repository stores Git objects in the SHA-256 format, which many Git tools and integrations can’t clone. Read it on github.com or through the raw links above.

When a site asks for a sign-in, a password or a one-time code, hand control to the owner. Never type, request or save a password, token or code.

## Publishing a change

1. Make one pull request per change, from a new branch into `main`.
2. Wait until **Safe to merge?** is green on the pull request’s latest commit. If GitHub shows **Approve and run workflows**, ask the owner to tap it. A comment from **Preview on Vercel** links to a private copy of the proposed site. It opens for someone signed in to Vercel. Ask the owner to try the change there on their phone. Accounts don’t work in a preview.
3. Merge only when the owner says so. Otherwise send them the green pull request link with one line on what it changes.
4. After a merge, open the runs for the merge commit. **Back up versions** must succeed, and in **Deploy to Cloudflare** both `deploy` and `live-check` must pass. The `live-check` notice must name `https://tamaatlas.com` and the expected version. A documentation-only merge keeps the same site version.
5. Open the changed page on tamaatlas.com and try it as a visitor would.

To undo a release, run **Restore a guide version** with the recovery key from the backup run. It prepares the saved guide on a new branch. Open its pull request from the run summary, then review and merge it like any other change. [Recovery guide](https://github.com/Eran-Barak/tama-atlas/blob/main/RECOVERY.md)

## The owner’s rules

- **No source, no fact.** Each new claim about the toy needs a source opened during the task for that exact shell, region and mechanic. Use Bandai’s announcements and manuals for official claims, credited community charts and research, or the owner’s own observations of their device. Read image-only manuals and charts visually.
- **Keep disagreements visible.** Where sources conflict, show both readings at the point where players choose. Chodracotchi’s routes, some Forest food values and two Neon care outcomes already do this. Label simulator estimates as estimates.
- **Device, simulator and game stay separate.** A simulator approximates the device, and the Zoom Arcade games are the guide’s own. Never present either as how the toy behaves.
- **Artwork.** No firmware sprites, no drawings or copies of Bandai characters and no copies of other fans’ charts. Link and credit fan charts at their source. Credited Bandai pictures that identify characters, food and products stay, with their credits. The site’s mark and icons stay original.
- **Shop codes.** The community Shop list stays empty and the Shop tab stays hidden. Lab codes stay available.
- **The shell pickers stay simple.** In **Choose your model** and in the **Shell simulators** list, each shell shows only its photo, its name and one line (the field it starts on, or what its save is up to), on a plain card. Never add field landscapes or background pictures behind the shells, colours per shell or extra lines: the owner found that look cluttered and asked that no AI agent bring it back. The one exception is theirs: Shell simulators has a **Layout** choice, and **Field pictures** shows the old look for visitors who pick it, while **Simple** stays the default. Ask the owner before changing how either looks.
- **Credentials.** Never ask the owner to paste a password or token into chat. Never put one in the repository, a file, an email or a log. If a key needs replacing, send the owner to the provider’s own page.
- **Privacy.** The repository is public, so keep the owner’s email address and personal details out of it. The accounts database holds visitors’ email addresses: look at counts only, never rows. Keep visitor emails, saved progress and device-sync codes out of reports and files.
- **Ask first** before changing the domain, DNS, Cloudflare settings or the live database’s structure.
- **Visitors keep their progress.** Saved games, backups, sign-ins and device sync must keep working for existing visitors. Section 6 of AGENTS.md has the details.
- **Phones first.** The owner uses an iPhone Duo. Check the outer screen (about 382 × 580) and the unfolded inner screen (about 951 × 585), light and dark themes, touch and Back. Keep the Fun zone easy to find. Say when a check used a desktop browser or an emulated phone instead of a real one.

## Replying to the owner

The owner is not a developer and reads on an iPhone. Reply in a few plain lines: what a visitor can now see or do, a link to that page, what you tested live and anything left for them. Say plainly when something failed or couldn’t be checked. Leave out file names and jargon unless they ask.

## Where things stand

On December 8, 2026 visitors got `tama-atlas-fb50205dd697`. [PR #14](https://github.com/Eran-Barak/tama-atlas/pull/14) published it (“Tamas keep to the ground”), and the release check passed 41 live checks. Later merges changed only GitHub checks and documentation. Open questions, such as missing care timings, unlock ladders and disputed growth readings, are under **Work still open** in [HANDOFF.md](https://github.com/Eran-Barak/tama-atlas/blob/main/HANDOFF.md#work-still-open). The owner compares the simulators with their own toy. Record what they report as a device observation.

## Useful places

- **Site:** [Compare](https://tamaatlas.com/#compare), [My Tama](https://tamaatlas.com/#tama), [Play & care](https://tamaatlas.com/#play), [Fun zone](https://tamaatlas.com/#fun), [Neon simulator](https://tamaatlas.com/#fun/sim-neon), [Zoom Arcade](https://tamaatlas.com/#fun/zoom)
- **GitHub:** [Actions runs](https://github.com/Eran-Barak/tama-atlas/actions), [pull requests](https://github.com/Eran-Barak/tama-atlas/pulls), [issues](https://github.com/Eran-Barak/tama-atlas/issues)
- **Cloudflare:** the Worker `tama-atlas` serves tamaatlas.com and www.tamaatlas.com. The D1 database `tama-atlas-accounts` holds visitor accounts (counts only). Email Routing forwards contact@tamaatlas.com, and Email Sending delivers password-reset mail.
- **Public contact address:** contact@tamaatlas.com
