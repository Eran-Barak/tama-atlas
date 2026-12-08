# Tama Atlas

An unofficial fan guide to Tamagotchi Paradise: growth charts, food cells, minigame solutions, Lab codes and a raising tracker for all seven models. Address: <https://tamaatlas.com>

Not affiliated with or endorsed by Bandai. Tamagotchi and its characters, names, game graphics and product photos belong to Bandai; the guide uses them only to identify what it describes. Growth charts and solution sheets made by players belong to them: the guide credits them and links to where they are published, and does not keep copies. The site's own mark, icons and social card are drawn for it from plain shapes (`tools/make-art.mjs`). Fonts: DM Sans and Bricolage Grotesque, SIL Open Font License (`dist/fonts/OFL.txt`).

## What is here

| Path | What it is |
| --- | --- |
| `dist/` | The website. These files go online. |
| `tools/` | Helper scripts (Node 22.13 or newer; `AGENTS.md`, section 4). |
| `wrangler.toml` | Tells Cloudflare to serve `dist/` as a static site. |
| `CHANGES.md` | What changed from the original guide. |
| `HANDOFF.md` | Current publishing setup and open items, for whoever works on this next. |
| `AGENTS.md` | The starting point for any AI assistant (ChatGPT, Gemini, Copilot, Claude or another) or person who picks up the work. `GEMINI.md`, `CLAUDE.md` and `.github/copilot-instructions.md` point each tool to it; ChatGPT's Codex reads it by itself. |
| `CHATGPT.md` | The rest of the handoff for ChatGPT: getting the repository, working through pull requests, the bar for facts, a first task and larger ones. |

## Publishing

The live site is the Cloudflare Worker `tama-atlas`, with `tamaatlas.com` and `www.tamaatlas.com` attached as custom domains. `.github/workflows/deploy.yml` publishes `dist/` on every push to `main`, using the repository secret `CLOUDFLARE_API_TOKEN`. See `HANDOFF.md` for the full setup and open items.

Cloudflare's own Git builds cannot fetch this repository because it uses Git's SHA-256 format, so they are not used.

A pull request publishes nothing until it is merged. `.github/workflows/check-pr.yml` tests each one first, on the site as it would be after merging; merge when its last job, "Safe to merge?", is green.

## Updating the guide

1. Edit files in `dist/`.
2. Run `node tools/build-offline.mjs`. It rebuilds the dark theme (`dist/dark.css`, never edited by hand) and restamps the offline copy so returning visitors get the update.
3. Commit and push to `main`. The site updates in about a minute.

## Other tools

```
node tools/check-all.mjs              # every check in one command, test copy included; ends "ALL CHECKS PASSED"
node tools/check-all.mjs quick        # only the checks that need no browser (a few seconds); --list shows the groups
node tools/dev-server.mjs             # the site on http://localhost:8766 for testing
python3 tools/check-site.py           # open every page, sheet and game; must end with "problems: 0"
python3 tools/check-ufo.py            # the UFO game must not give its answer away
python3 tools/check-zoom.py           # a robot plays the four Zoom Arcade games; must end with "problems: 0"
python3 tools/check-fold.py           # a folding phone's two screens and phones held sideways; must end with "problems: 0"
node tools/check-codes.mjs            # the lists behind the Codes page; must end with "problems: 0"
node tools/check-links.mjs --quick    # test the outside links
node tools/set-domain.mjs example.com # only if the address ever changes
```

The Python `check-` scripts need Python Playwright with Chromium and the test copy running. `HANDOFF.md`, section 5, lists every check, including the ones for the simulators and for accounts.
