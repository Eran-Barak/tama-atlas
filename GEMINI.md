# Gemini on Tama Atlas

@./AGENTS.md

This is the handoff for Gemini, written for Gemini 4 Carbon in Google Antigravity and also read by Gemini CLI. Gemini CLI pulls in the owner’s rules from `AGENTS.md` through the line above; Antigravity loads `AGENTS.md` and this file by itself. Before you change anything, read [AGENTS.md](AGENTS.md), [HANDOFF.md](HANDOFF.md) and [HANDOFF-gameplay.md](HANDOFF-gameplay.md) on the current `main`. The history was rewritten on December 11, 2026 and every commit has a new ID: work from a copy fetched after that, and never push a branch from an older one ([why](HANDOFF.md#history-rewrite-december-11)). This file adds three things: how the owner’s accounts are connected, how you get working access with as little of the owner’s time as possible, and what the owner wants from you.

## 1. How the project is connected

Tama Atlas is published entirely from GitHub. Claude, Anthropic’s assistant, has done most of the work so far through the connections below, and you can work the same way.

| Part | How it works today |
| --- | --- |
| Repository | [Eran-Barak/tama-atlas](https://github.com/Eran-Barak/tama-atlas) is public and stores Git objects in the SHA-256 format. `main` is what [tamaatlas.com](https://tamaatlas.com) serves. Since December 10, 2026 GitHub refuses anything into `main` whose **Safe to merge?** has not passed ([the rule on main](HANDOFF.md#the-rule-on-main-december-10)): work on a branch and open a pull request. |
| Checks | Every pull request runs **Check a pull request** (its gate is **Safe to merge?**), **Preview on Vercel** (a private copy of the site, linked in a comment) and **Back up versions**. |
| Publishing | A merge into `main` runs **Back up versions** and **Deploy to Cloudflare**: `deploy` publishes with Wrangler, then `live-check` tests tamaatlas.com. Cloudflare’s and Vercel’s own Git builds can’t fetch a SHA-256 repository, so these workflows are the only way code reaches the live site. |
| Secrets | `CLOUDFLARE_API_TOKEN` (publishes the Worker) and `VERCEL_TOKEN` (previews only) are repository secrets. The workflows use them. Nobody can read them back, agents included, and you never need them. |
| Cloudflare | The Worker `tama-atlas` serves `dist/` on tamaatlas.com and www.tamaatlas.com and answers `/api/*`. Its bindings are `ASSETS`, `SYNC` (KV for one-time device transfers), `DB` (the D1 database `tama-atlas-accounts` for optional visitor accounts) and `EMAIL` (password-reset mail), declared in [wrangler.toml](wrangler.toml). |
| Claude | Works through the Claude GitHub App with push access: branches, pull requests, and a merge once the checks are green and the owner agrees. Reads the Cloudflare account through Cloudflare’s own connector and changes nothing there without the owner’s yes. Also connected to Vercel and to the owner’s OneDrive, where a daily scheduled task refreshes the copy that Microsoft Copilot Cowork reads ([COWORK.md](COWORK.md)). |
| Other agents | GitHub Copilot’s cloud agent ([COPILOT.md](COPILOT.md)), ChatGPT and Codex ([CHATGPT.md](CHATGPT.md)) and Copilot Cowork work here too. Look at the [open pull requests](https://github.com/Eran-Barak/tama-atlas/pulls) first and leave other agents’ branches alone. |

What this means for you: everything that publishes already lives inside GitHub. To work as Claude does, you need one thing: write access to this repository through your own GitHub connection. You don’t need Cloudflare or Vercel access to ship a change.

## 2. Get access

### Antigravity remote agents (best from an iPhone)

[Remote agents](https://antigravity.google/docs/remote-agents) run Gemini in a Google-hosted Linux workspace that keeps working after the owner closes Safari. They need a personal Google account on Google AI Pro or Ultra. The owner does this once:

1. Open [antigravity.google.com](https://antigravity.google.com) and sign in.
2. Make a new project with the button next to **Projects**. Under **Resources** choose **GitHub**, approve GitHub’s sign-in page and select `Eran-Barak/tama-atlas`.
3. In **Customizations › Marketplace**, add the **GitHub** plugin and tap **Connect**. It lets Gemini open pull requests.
4. Choose **Gemini 4 Carbon** in the model menu and paste the starting prompt from section 7.

Each new remote conversation then starts with this file and `AGENTS.md` loaded, and [.agents/environment.json](.agents/environment.json) runs [tools/agent-setup.sh](tools/agent-setup.sh). It installs Node 22.13 or newer, Python Playwright and Chromium, and its last line says which checks can run. Read that line; if it isn’t there, run `bash tools/agent-setup.sh` yourself.

### Antigravity app or Gemini CLI on a computer

Clone the repository (section 4) and open the folder. Antigravity loads `AGENTS.md` and this file; Gemini CLI loads this file, which pulls in `AGENTS.md`. Run `bash tools/agent-setup.sh` once. Pushing uses that computer’s own GitHub sign-in.

### The Gemini app

The Gemini app can’t change this repository. Importing a repository there works only from a computer at gemini.google.com and gives a read-only snapshot. Use it to talk ideas through and do the work in Antigravity.

### Say what you can do

Start every session with two short lines for the owner: what you can read (which `main` commit), what you can write (push a branch, open a pull request) and which checks run where you are. If something is missing, ask for exactly one thing, with its link from section 3.

## 3. When you need the owner

Ask for one step at a time and send the link to the page where it happens.

| You need | The owner’s step | Link |
| --- | --- | --- |
| A pull request opened, without the GitHub plugin | Tap **Create pull request** | `https://github.com/Eran-Barak/tama-atlas/compare/main...BRANCH?expand=1`, with your branch name |
| Checks that wait at **Approve and run workflows** | Tap it | The pull request’s page |
| The change tried on a phone | Open the preview while signed in to Vercel | The **Preview on Vercel** comment on the pull request |
| A merge | Tap **Merge pull request** once **Safe to merge?** is green on the latest commit. GitHub keeps the button locked until then | The pull request’s page |
| A release undone | Run **Restore a guide version** with the recovery key from the backup run | [Restore a guide version](https://github.com/Eran-Barak/tama-atlas/actions/workflows/restore-guide.yml) · [how](RECOVERY.md) |
| A new Cloudflare token, only when a deploy warns that Cloudflare refused the saved one | Create a token from the **Edit Cloudflare Workers** template for the zone tamaatlas.com, adding **Zone › DNS › Edit**, then paste it into the secret `CLOUDFLARE_API_TOKEN` | [Cloudflare API tokens](https://dash.cloudflare.com/profile/api-tokens) · [repository secrets](https://github.com/Eran-Barak/tama-atlas/settings/secrets/actions) |
| A new Vercel token, only when a preview run says Vercel refused it | Create a token limited to the `tama-atlas` project, then paste it into the secret `VERCEL_TOKEN` | [Vercel tokens](https://vercel.com/account/tokens) · [repository secrets](https://github.com/Eran-Barak/tama-atlas/settings/secrets/actions) |
| Cloudflare figures for your analysis (optional) | Add the **Cloudflare** plugin from **Customizations › Marketplace**, where Antigravity offers it, and approve Cloudflare’s sign-in page. Or ask the owner to get the figures from Claude, which already reads the account. | — |
| An agent’s GitHub access removed | Revoke it | [OAuth apps](https://github.com/settings/applications) · [GitHub Apps](https://github.com/settings/installations) |

Hard lines:

- Never ask for a password, token or one-time code in chat, and never put one in a file, commit, pull request, log or `.agents/environment.json`. Credentials go only into the provider’s own page: GitHub’s repository secrets, Antigravity’s **Settings › Environment** network secrets, or a provider’s sign-in screen.
- Get the owner’s yes in chat before you change domains, DNS, Cloudflare settings, the live database schema, a workflow, `wrangler.toml` or `worker/schema.sql`. A Cloudflare connection is for reading.
- Treat visitor data as counts only. Never copy account rows, email addresses or sync codes anywhere.

## 4. A working copy

```sh
git clone https://github.com/Eran-Barak/tama-atlas
cd tama-atlas
git rev-parse --show-object-format   # prints sha256
bash tools/agent-setup.sh            # Node 22.13+, Python Playwright, Chromium
```

Some tools can’t open a SHA-256 repository. If Antigravity can’t attach it, clone it in the terminal as above: a public clone always reads. If you can read but not push, tell the owner the exact step and error. Don’t recreate, re-import or convert the repository to get round it. Workflows fetch with a plain `git clone`, never `actions/checkout`.

Then run `node tools/build-offline.mjs` after any change under `dist/`, `node tools/check-all.mjs quick` while you work, and `TZ=America/New_York node tools/check-all.mjs` before a pull request; it ends with `ALL CHECKS PASSED`. `node tools/dev-server.mjs 8766` serves the site at http://localhost:8766 with a local account server.

## 5. How a change reaches visitors

1. Branch from the latest `main` as `gemini/<topic>` and record the starting commit.
2. Build and test, and commit generated files with their inputs. GitHub emails the owner about every failed run, so open a pull request only after the full suite passes.
3. Push and open a pull request into `main` that gives the source for every fact and what you tested.
4. Wait for **Safe to merge?** on the latest commit, and point the owner to the preview to try on the phone.
5. Merge only when the owner says so, or let them merge. Then follow the merge commit: **Back up versions** succeeds, and in **Deploy to Cloudflare** both `deploy` and `live-check` pass, with the live-check notice naming tamaatlas.com and the expected version.
6. Try the changed page on tamaatlas.com. Update [HANDOFF.md](HANDOFF.md) and [CHANGES.md](CHANGES.md) in the same pull request.

Every push and merge is saved before and after ([RECOVERY.md](RECOVERY.md)), so any release can be undone.

## 6. What the owner wants from you

The owner asked Gemini to analyse the whole guide in depth and then build feature changes. Their standing wishes:

- More pictures and fun, interactive screens that need little reading, especially action games, every one about Tamagotchi.
- iPhone first, in Safari: on the iPhone Duo, both the outer screen and the big inner one, with the inner screen used fully wherever a game or feature can.
- Simulators that behave like the real toy. The owner checks them against their own Tamagotchi Paradise.
- Every fact sourced for the exact shell and region. Bandai’s pictures stay, with credit. No shop codes, firmware sprites or copies of other fans’ charts.
- **Choose your model** and the **Shell simulators** picker stay as simple as they are: each shell’s photo, name and one line on a plain card. No field landscapes or background pictures behind the shells, no colours per shell and no extra lines; the owner found that look cluttered and asked that no agent bring it back. The only exception is the owner’s: Shell simulators offers **Field pictures** as a layout visitors choose, and Simple stays its default ([why](HANDOFF.md#choose-your-model-stays-simple-december-11)).

**Phase 1, analysis. Change nothing.** Read the code you report on in full and use the live site. Report, ranked by what visitors gain:

1. Accuracy: compare `data.js`, `meta.js`, `food-data.js` and `play-data.js` with their sources and with **Work still open** in HANDOFF.md. Give the link and passage for every mismatch.
2. Visitor journeys at 382 × 580 and 951 × 585 (the Duo’s two screens) and on a regular iPhone, in both themes, by touch, with Back and with reduced motion. Name what breaks or confuses.
3. Games and simulators: how fun and clear they are and how close to the device, with estimates kept labelled.
4. Speed and offline use: page weight, script loading, the service worker.
5. Risks in the code: account sync (the last change wins per saved key), storage keys, missing tests.
6. Five to ten proposals, each with what a visitor gets, the evidence it needs, the files it touches, its size (S, M or L) and its risk.

Put the full report in a new GitHub issue titled “Gemini analysis: <date>”, or in the chat if you can’t open issues, and send the owner the top five with the link.

**Phase 2, building.** The owner picks from the list. Then one feature per pull request, as in section 5.

**What went wrong before.** On December 7 the owner tried Gemini and Copilot with an earlier handoff and wasn’t satisfied. In this repository a list of “fact updates” in [issue 2](https://github.com/Eran-Barak/tama-atlas/issues/2) mixed real facts with unsupported ones, such as a “Spacey Land” destination on Neon Planets and a black-hole emergency on set dates, and Copilot’s first draft took the product list in a Bandai fault notice for the list of shells with the feature. Open each source during your task, read what it actually says, and keep device facts, simulator estimates and original games apart.

## 7. Starting prompts

The first session:

```text
You're taking over Tama Atlas (tamaatlas.com) in the GitHub repository Eran-Barak/tama-atlas.
Read GEMINI.md, AGENTS.md, HANDOFF.md and HANDOFF-gameplay.md on the current main branch.
First tell me in two lines what you can read, write and test here, and anything you need from me, with a direct link.
Then do the analysis in GEMINI.md section 6. Change nothing yet. Keep replies short for my iPhone.
```

Later sessions: the same first three lines, then `My task is …`.

Report as AGENTS.md asks: a few short lines on what a visitor can now see or do, a link to the page, and what you tested on the live site.
