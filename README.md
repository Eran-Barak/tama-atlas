# Tama Atlas

Tama Atlas is an unofficial guide to Bandai’s Tamagotchi Paradise. Choose one of the seven shells, follow a character’s growth route, plan its food, or track the Tama you are raising. The Fun zone includes seven handheld simulators, My Lab and the four Zoom Arcade games. [Open Tama Atlas](https://tamaatlas.com)

## Picking up the project

1. Read [AGENTS.md](AGENTS.md) for the owner’s rules on research, artwork, saved progress and publishing.
2. Read [HANDOFF.md](HANDOFF.md) for the current release, outstanding questions, code map, checks and release procedure.
3. Read [HANDOFF-gameplay.md](HANDOFF-gameplay.md) for the shipped games and guide interactions, their sources and what was tested on phone-sized screens. [CHANGES.md](CHANGES.md) records earlier work. The [December maintenance notes](docs/december-2026-maintenance.md) cover multi-tab saves, transfer recovery and the source-link audit.

**Using GitHub Copilot?** The [Copilot quick start](COPILOT.md) walks you through starting a task from your iPhone. **Using Microsoft Copilot Cowork?** Give it the [Cowork handoff](COWORK.md) as a skill or an attachment. **Using Gemini?** The [Gemini handoff](GEMINI.md) covers Antigravity from an iPhone and Gemini CLI. For ChatGPT/Codex, Claude Code, Grok Build, Devin Local or OpenCode, use the [agent list and copyable starting prompt](HANDOFF.md#choose-your-ai-agent).

## Restore an earlier guide

GitHub saves named versions for main updates, working-branch pushes and same-repository pull requests. The recovery guide shows how to download a copy or restore the website from an iPhone. [Back up and restore Tama Atlas](RECOVERY.md)

## Running a local copy

The site uses plain HTML, CSS and JavaScript in [dist/](dist/). A [Cloudflare Worker](worker/index.js) handles device sync and optional accounts. With Node 22.13 or newer, start the test server from the repository root.

```sh
node tools/dev-server.mjs
```

Open <http://localhost:8766>. The local server uses temporary test data and captures test email locally. For browser checks, install Python Playwright and its Chromium browser as described in [the handoff](HANDOFF.md).

| Task | Command |
| --- | --- |
| See the available test groups | `node tools/check-all.mjs --list` |
| Run the rules checks | `node tools/check-all.mjs quick` |
| Rebuild the dark theme and offline files after editing the site | `node tools/build-offline.mjs` |
| Run the full suite against its own local test server | `node tools/check-all.mjs` |

## Publishing

GitHub tests pull requests against `main` and posts a private preview link from Vercel to try on a phone. GitHub refuses a merge into `main` until **Safe to merge?** is green. Merging triggers **Deploy to Cloudflare**. Check the merge commit’s `deploy` and `live-check` jobs, the version served by tamaatlas.com and the changed visitor path. Documentation-only commits also trigger the workflow and keep the existing website version. [Pull request checks](.github/workflows/check-pr.yml) · [Deployment workflow](.github/workflows/deploy.yml)

## Credits

Tama Atlas is independent of Bandai. Tamagotchi names, character images, screenshots and product photos belong to Bandai and are credited in the guide. Community charts and solution sheets are credited and linked at their original sources. The site’s own mark, icons and landscapes use original artwork. DM Sans and Bricolage Grotesque are distributed under the [SIL Open Font License](dist/fonts/OFL.txt).
