# Tama Atlas handoff

Start here with [the owner’s standing instructions](AGENTS.md). Tama Atlas is an unofficial Tamagotchi Paradise fan guide. Visitors use it to identify their shell, raise a particular character and practice controls. The public repository is [Eran-Barak/tama-atlas](https://github.com/Eran-Barak/tama-atlas). The production site is [tamaatlas.com](https://tamaatlas.com).

## Choose your AI agent

**GitHub Copilot on an iPhone.** Open [Copilot on GitHub](https://github.com/copilot) in Safari, select `Eran-Barak/tama-atlas` and start a cloud-agent task with the message below. The repository already includes [Copilot’s project instructions](.github/copilot-instructions.md) and [test environment setup](.github/workflows/copilot-setup-steps.yml). [Copilot quick start](COPILOT.md)

**Copy this message into any agent** and replace the last line with what you want done.

```text
Work on Tama Atlas in the GitHub repository Eran-Barak/tama-atlas.
Before editing, read AGENTS.md, HANDOFF.md and HANDOFF-gameplay.md on the current main branch, in that order.
For edits, follow the backup and testing instructions and open a pull request. Keep your reply short for my iPhone.
My task is …
```

| Agent | Where to start |
| --- | --- |
| GitHub Copilot | Choose the repository in a cloud-agent session. Its agent opened this SHA-256 repository in its first session on December 9, 2026 ([PR #21](https://github.com/Eran-Barak/tama-atlas/pull/21)). Its pull requests need the owner to tap **Approve and run workflows** before the checks and the preview run. Runs left waiting for that approval end as **Failure**, with no jobs, when the pull request closes. Check its claims against the sources: that first draft read the product list in a Bandai fault notice as the list of shells with the feature. Its first commit in a session, “Initial plan”, puts its signature in the SHA-1 header (`gpgsig`) rather than `gpgsig-sha256`, so GitHub reports it unsigned and the mobile app shows **Invalid Signature**. Squash-merge its pull requests to keep such commits off `main`. [Quick start](COPILOT.md) |
| ChatGPT or Codex | Connect the repository or open a checkout. [Access notes](CHATGPT.md) |
| Claude Code | Open the repository folder. [Claude instructions](CLAUDE.md) |
| Gemini CLI | Start in the repository folder. [Gemini instructions](GEMINI.md) |
| Grok Build (formerly Cursor) | Open the repository as the project. It reads the root `AGENTS.md`. [Project rules](https://docs.grok.com/build/agents-window/rules#agentsmd) |
| Devin Local in Devin Desktop (formerly Windsurf) | Open the repository and choose Devin Local. It reads the root `AGENTS.md`. [Project instructions](https://docs.devin.ai/desktop/devin-local/customizations#agentsmd) |
| OpenCode | Start a session in the repository root. It reads `AGENTS.md`. [Project instructions](https://opencode.ai/docs/instructions/) |
| Microsoft Copilot Cowork | Uses the [Cowork handoff](COWORK.md) as a skill. The owner’s OneDrive keeps it in Documents › Cowork › skills › tama-atlas, next to a zipped copy of the guide in Documents › Cowork. Cowork has no GitHub connection. It reads that copy, or GitHub through its cloud browser when allowed, and returns changed files or a patch for a pull request. Code changes go to GitHub Copilot. A daily scheduled task in the owner’s Claude account refreshes both copies when `main` has changed, and writes the revision to Documents › Cowork › tama-atlas-copy.txt. |

For another tool, give it the repository and the same message. If it cannot open the project files, attach the three files named above for a read-only review. Publishing a change requires branch and pull-request access.

## Current release

**Visitor baseline verified December 8, 2026 (evening).** [PR #14](https://github.com/Eran-Barak/tama-atlas/pull/14) keeps every Tama on the ground of the device field pictures at [`c854cf5`](https://github.com/Eran-Barak/tama-atlas/commit/c854cf51a5169fb3ad71ded5970f300bb80941627ab33a4c8b71efc7c6c478dc). The [production run](https://github.com/Eran-Barak/tama-atlas/actions/runs/48170373166) passed 41 live checks with site version `tama-atlas-fb50205dd697`. The main revision before it is saved as `recovery/722c326beb98365cd1e0f55519791547fe67e128f874bd6165cf43d1ce63dbc8`. That revision serves `tama-atlas-b9ef27dd243d`, the simulator update of [PR #12](https://github.com/Eran-Barak/tama-atlas/pull/12) ([production run](https://github.com/Eran-Barak/tama-atlas/actions/runs/48124644688)). [PR #15](https://github.com/Eran-Barak/tama-atlas/pull/15) and [PR #16](https://github.com/Eran-Barak/tama-atlas/pull/16) changed only GitHub checks and documentation. The [latest production run](https://github.com/Eran-Barak/tama-atlas/actions/runs/48208101338) again passed 41 live checks with the same version. What changed and its sources: [gameplay notes](HANDOFF-gameplay.md).

**Version recovery.** GitHub records before-and-after checkpoints for the guide. To undo a change, select a saved version and prepare a new pull request. Copy the recovery ID from the backup run. GitHub can retain the exact source in a tag or in the dedicated `recovery-store` archive branch. The same restore screen handles both. A restored main-branch version is tested with the checks saved with it, since today’s checks expect features it never had. A newer release stays available even after a restore. [Find a backup or restore from an iPhone](RECOVERY.md)

| What a visitor can do today | Where to try it |
| --- | --- |
| Pick a shell and habitat, open an adult’s growth route and follow it to the correct feeding plan. Compare shows all seven shells and their three environments in unlock order. | [Compare](https://tamaatlas.com/#compare) → **All at a glance** |
| See which servings fill a five-point food cell, change the source on disputed Forest foods, or see an example of a tied diet. My Tama distinguishes the recorded character, a chosen goal and a predicted adult. | [Forest foods](https://tamaatlas.com/#foods/jade/forest/0) · [My Tama](https://tamaatlas.com/#tama) |
| Practice on seven handheld simulators or My Lab. Neon includes Galaxy outside Space. A Baby drinks milk only, Cell view shows the four field cells a Kid grew from, and the Egg Hunt names the food cells each site finds. With a visitor’s sprite pack, Field view keeps Tamas on the open ground of each device field picture. My Lab includes room games, jobs, field searches and a Playdate button trainer. Play & care opens the matching manual page and available practice. | [Neon simulator](https://tamaatlas.com/#fun/sim-neon) · [My Lab](https://tamaatlas.com/#fun/sim-lab) · [Play & care](https://tamaatlas.com/#play) |
| Play four original Zoom Arcade games. Rounds support pause and resume. Search uses shell photographs and game illustrations. | [Zoom Arcade](https://tamaatlas.com/#fun/zoom) · [Search for a simulator](https://tamaatlas.com/#search/all/simulator) |

[PR #4](https://github.com/Eran-Barak/tama-atlas/pull/4) completed the old “First task.” [PR #5](https://github.com/Eran-Barak/tama-atlas/pull/5) introduced the Arcade and simulator improvements, including Neon Galaxy. [PR #6](https://github.com/Eran-Barak/tama-atlas/pull/6) and [PR #7](https://github.com/Eran-Barak/tama-atlas/pull/7) fixed folding and replay. [PR #8](https://github.com/Eran-Barak/tama-atlas/pull/8) added device controls, My Lab activities and phone layout improvements. Use the [gameplay handoff](HANDOFF-gameplay.md) for supporting sources and repeatable visitor journeys.

## Start a new session

1. Start from the latest `main`. Use a different branch for the work. The repository uses SHA-256 Git objects. A public clone can be paired with an authenticated GitHub connection when the local Git client has read access only. [Access notes](CHATGPT.md)
2. Read [AGENTS.md](AGENTS.md), this handoff and [HANDOFF-gameplay.md](HANDOFF-gameplay.md). Use the owner’s actual request to choose the work. The [first-task record](HANDOFF-first-task.md) is historical. [CHANGES.md](CHANGES.md) records the feature history.
3. Capture the starting commit and service-worker version. Check the current main branch, open pull requests and the latest successful deployment before relying on any dated statement here. Record the starting point before editing. GitHub keeps separate checkpoints for main-branch commits and proposed working-branch revisions. A local commit protects work before its first push. For saved revisions, downloads and restoration, follow [Version recovery](RECOVERY.md).
4. Reproduce the visitor’s task, including their shell, stage, target or saved state. Prioritize iPhone, especially narrow and unfolded screens. Use a fresh browser profile for tests that create progress. Report a physical-device observation separately from a simulated viewport.

## Where to make a change

| Area | Source of truth and constraints |
| --- | --- |
| Growth, food and guide routes | [data.js](dist/data.js) holds character routes and model exclusives. [meta.js](dist/meta.js) holds model metadata and sources. [food-data.js](dist/food-data.js) holds ingredients and points. Use [app.js](dist/app.js), [foods.js](dist/foods.js) and [fun.js](dist/fun.js) for the route, planner and illustrated stages. Carry shell, field, branch and target through links. |
| Care, search and the raising tracker | [play-data.js](dist/play-data.js) supplies care and game data. [tracker.js](dist/tracker.js) owns saved runs, backup keys and Quick answers. [search.js](dist/search.js) builds search results. Check legacy saves with an unknown Young or adult. |
| Simulators and Arcade | [sim-hub.js](dist/sim-hub.js) loads simulator modules on demand. [sim-core.js](dist/sim-core.js) separates shared device rules from estimated timings. [sim-touch.js](dist/sim-touch.js) maps gestures to buttons and dial movements. [sim-games.js](dist/sim-games.js), [sim-lab.js](dist/sim-lab.js) and [zoom.js](dist/zoom.js) implement handheld minigames, My Lab and original Arcade games respectively. |
| Visuals, phone layouts and assets | [sim-art.js](dist/sim-art.js) paints the guide’s original simulator art. Rebuild the nine habitat thumbnails with `node tools/make-art.mjs --habitats`. [fold.css](dist/fold.css) is the final light stylesheet. Keep pinch zoom, alternate thumb controls, reduced motion, focus and picture credits usable. [Sprite manifest notes](tools/sim-data/README.md) |
| Offline support | [index.html](dist/index.html) defines the classic script load order. [build-offline.mjs](tools/build-offline.mjs) generates the dark stylesheet, asset lists and content version. Run it after a change under `dist/`. |
| Backups, accounts and device sync | The visitor’s own backup, the one-time device transfer and optional account sync are separate from repository version recovery. [tracker.js](dist/tracker.js) defines what can travel. [account-boot.js](dist/account-boot.js) applies incoming progress before page scripts read storage. [account.js](dist/account.js), [worker/index.js](worker/index.js) and [worker/account.js](worker/account.js) handle sync. |

The default simulator art is original to the guide. [The shipped simulator pack index](dist/art/sim/index.json) is empty. A visitor can import their own pack into that browser’s IndexedDB. It stays on the device. Keep credited Bandai reference images separate from that optional pack. Link to other fans’ charts at their source. Public copies of firmware sprites, traced characters and copied fan charts are outside the owner’s artwork policy.

## Work still open

**Evidence gaps.** Start with the exact shell and region, open the original evidence and keep the page or supporting passage with the change. Bandai manuals can require reading diagrams. An interactive database can require a browser. A blank text extraction leaves the question open.

| Topic | Current boundary |
| --- | --- |
| Gauge drain and care timing | Missing Hunger and Happy intervals include Tropical, Ice and Neon-only characters and some earlier adults. Ordinary Baby, Kid and Young drain and other unsourced timings use simulator estimates. Bbmarutchi’s community-reported values already shipped in PR #4. |
| Unlock levels, travel and codes | A full level-by-level ladder for Orange, White and Neon is still missing. Sweet Planet is the documented Neon travel example. Additional destinations and exact souvenir details need evidence. The guide does not have a complete tested Lab-code compatibility matrix. |
| Disputed growth and food readings | The guide identifies disputed Tamagotchi Planet care tiers and alternate Forest food values. For Chodracotchi, the illustrated Land chart connects three Young and TamaVault lists Lick alone. Preserve both readings and their sources. [Release evidence](HANDOFF-gameplay.md) |
| Hardware experience | Published WebKit and Chromium walkthroughs cover emulated phone layouts, including 382 × 580 and 951 × 585. Real iPhone touch feel, audio, Share, installation and notifications need physical-device observations. Two-device Shooting and Hockey require compatible toys. |
| Simulators against the device | The owner compares the simulators with their own toy and a sprite pack. Their December 8 reports are recorded, with what changed, in the [gameplay notes](HANDOFF-gameplay.md). On the device’s field pictures Tamas now keep to traced ground; the Water and Sky areas and the four toy places are estimates. On GitHub the test browser’s install has twice stalled for 10 and 22 minutes on a package mirror; it is usually about 20 seconds. |
| Possible maintenance work | Account sync is last-change-wins per storage key. Concurrent changes inside one key can lose one device’s work. One-time transfer abuse limits and feedback for oversized saves are separate follow-ups if requested. |

**Decisions already made.** [Issue #1](https://github.com/Eran-Barak/tama-atlas/issues/1) was open on December 8, but its request is implemented. Keep the community Shop-code list empty and the Shop tab hidden. The 39 Lab codes remain available. [Issue #2](https://github.com/Eran-Barak/tama-atlas/issues/2) was also open. Its text is a set of leads, some of which conflict with the evidence. Neither issue’s open status assigns work.

The [original claim-by-claim audit](https://github.com/Eran-Barak/tama-atlas/blob/13b824d9902e059b3c8d401e4ff3c3e9d8464df626811bf0baff46d2ff46eca8/HANDOFF.md#11-known-gaps-in-the-data) preserves rejected examples and their sources. These include “Spacey Land” for Neon, a scheduled black-hole event, a Golden Peach Happy bonus and unsupported unlock prices. Its Tama Star finding is superseded. [Bandai’s US notice of May 20, 2026](https://tamagotchi-official.com/us/series/paradise/news/01_1496/) says that a Tama that dies at 30 or older gets a shining star and that a later Tama near death is then saved once. It is a fault notice: on Pink Land, Blue Water, Purple Sky and Jade Forest, deaths at 256–285, 512–541 and 768–797 get neither. [The Japanese notice](https://tamagotchi-official.com/jp/news/01_1496/) adds Orange Tropics and White Glacier to that list. The lists name shells with the fault, and neither mentions Neon Planets. The US text says “over 30 YEARS” once and “30 YEARS or older” once; the Japanese says 30 or older. The six listed simulators rescue once per qualifying star; the star chosen and the restored gauges are estimates. Check the [completed corrections](HANDOFF-first-task.md) alongside that older audit. A publication date for one region cannot establish a worldwide release date.

## Publish and verify

Use Node 22.13 or later and Python Playwright with Chromium for the full suite. Start `node tools/dev-server.mjs 8766` for manual testing. It serves both the site and a local account API. The test data and mail stay local. The test runner can start and stop its own server.

```sh
node tools/check-all.mjs --list
node tools/check-all.mjs
```

The runner covers guide rules, version backups and restores, accounts, games, touch, UFO, site pages and folding. Use its list for the current count and groups. It prints `ALL CHECKS PASSED` after a successful run. Choose the relevant group for a focused iteration. A change to a release or recovery workflow also needs checks specific to that workflow. [Contributor test table](AGENTS.md) · [Recovery procedure](RECOVERY.md)

Open a PR against `main` and follow **Safe to merge?** on its latest revision. Check the proposed merge against current `main` again if either side moves. Follow the owner’s merge instructions. Once merged, watch **Deploy to Cloudflare** for the merge commit. Inspect both `deploy` and `live-check` and read the job annotations. A skipped deployment can return a green job. The **Live check** notice should name the expected `dist/sw.js` version and report successful production checks. Then exercise the changed route on the public site. A homepage response alone cannot verify a chart link, a game or a saved run. [PR workflow](.github/workflows/check-pr.yml) · [Deployment workflow](.github/workflows/deploy.yml)

**Preview links.** Each pull request from a branch of this repository also gets a private copy of the site on Vercel, made from the same merge with `main` that the checks test. The link is posted as one comment on the pull request, updated after each push, and in the **Preview on Vercel** run. Open it while signed in to Vercel. Only `dist/` is uploaded, with the headers from `dist/_headers` ([preparation script](tools/vercel-preview.mjs)). Accounts and code transfers have no server in a preview and say that the server did not answer. A preview never reaches the live accounts or changes tamaatlas.com. The workflow needs the repository secret `VERCEL_TOKEN`, a Vercel token limited to the `tama-atlas` project. The owner added it on December 9, 2026. Without it, the run notes that previews are off. To preview again without a new push, run **Preview on Vercel** from the Actions tab with the pull request’s number. [Preview workflow](.github/workflows/preview.yml)

For repository-only changes, verify the changed files on GitHub at the merged revision. For backup changes, open the backup run and confirm you can read and restore its saved versions. An unchanged visitor version is expected when the files that determine it stay the same. Record GitHub proof separately from the visitor check.

## Operations and recovery

- The [Worker configuration](wrangler.toml) declares the static site, custom domains and bindings. `ASSETS` serves the guide, `SYNC` stores short-lived one-time transfers, `DB` stores optional accounts and `EMAIL` handles visitor mail. The apex and www hosts have separate browser storage. Normal publishing uses the existing GitHub workflow.
- Vercel hosts previews only. The Vercel project `tama-atlas` keeps its deployment protection, so a preview needs a Vercel sign-in. Vercel’s own builds from GitHub are switched off in [vercel.json](vercel.json): Vercel cannot fetch this repository’s SHA-256 Git format, and every one of those builds failed. If `VERCEL_TOKEN` expires or is deleted, the preview run fails with Vercel’s message. The owner then makes a new token on Vercel’s Account Tokens page, limited to the `tama-atlas` project, and replaces the secret.
- Ask the owner before changing domains, DNS, Cloudflare settings, spending or production database schema. The [schema](worker/schema.sql) describes the tables. Deploying Worker code does not apply a planned schema migration. Use aggregate counts only for live visitor data. Keep credentials, personal addresses and database rows out of public files, chat and logs.
- Preserve storage keys, account sign-in derivation, local progress during sign-in conflicts and the pending-reload sequence. Automatic saves from an idle or stale tab must not overwrite newer work. If server data collection changes, update the privacy explanation in the same release.
- To recover a previous guide, start at [Version recovery](RECOVERY.md). A restore is a fresh change with a reviewable diff and its own checks: a restored main-branch version runs the `tools/` saved with it, and a restored draft runs today’s. Undoing PR #12 with today’s rules check gave 37 problems; with its own saved checks, none. Repository recovery does not contain a visitor’s personal progress, an account database backup or Cloudflare settings.
- GitHub emails the owner when a pull request's checks fail, so open a pull request only after `node tools/check-all.mjs` passes locally. A failed part's note gives that check's PROBLEM lines, or the error it stopped on, short enough to read on a phone. The checks set up Node and Python with `actions/setup-node@v6` and `actions/setup-python@v6`, which run on Node 24; the v4 and v5 releases they replaced ran on Node 20, which GitHub deprecated, and every job carried a warning about it. The December 8 failures in the owner's inbox were caught problems, fixed before merging: PR #12's first run (05925dd), two runs of a backup trigger GitHub refuses in public repositories (removed in PR #11), and one main backup before historical tags were stored (PR #11).
- The [archived operating handoff](https://github.com/Eran-Barak/tama-atlas/blob/13b824d9902e059b3c8d401e4ff3c3e9d8464df626811bf0baff46d2ff46eca8/HANDOFF.md) preserves the detailed December 4–7 decisions, design history, sync behavior, Cloudflare history and troubleshooting. Treat dated dashboard observations as historical. With that commit available locally, `git show 13b824d:HANDOFF.md` reads the same archive.

## Keep the handoff current

When a visitor release ships, update the baseline with the date, PR or merge commit, site version, production run and one repeatable visitor journey. Record the feature in [CHANGES.md](CHANGES.md) and update the [gameplay notes](HANDOFF-gameplay.md) when device rules or interactions change. Identify release walkthroughs separately from tests checked into the repository. Put operating rules in [AGENTS.md](AGENTS.md), and changes to restore steps in [RECOVERY.md](RECOVERY.md). Keep assistant-specific entry files pointing here. If the recorded release predates current `main`, verify the newer commit and workflow before describing it as live.
