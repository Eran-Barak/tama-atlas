# Copilot: instructions for Tama Atlas

The full handoff is `AGENTS.md` at the top of the repository, and `HANDOFF.md` has the detail behind it. Read both before changing anything. This is the short version.

## What this is

- **The site.** Tama Atlas (<https://tamaatlas.com>) is an unofficial fan guide to Bandai's Tamagotchi Paradise. It is a static site of plain HTML, CSS and JavaScript in `dist/`, with no framework and no npm packages. A small Cloudflare Worker in `worker/` answers `/api/*`.
- **Publishing.** Every push to `main` publishes the site through `.github/workflows/deploy.yml` (jobs `deploy`, then `live-check`). Pull requests publish nothing until they are merged. "Check a pull request" tests each one on GitHub; it is ready to merge only when the job "Safe to merge?" is green.
- **The repository** uses Git's SHA-256 format. Don't add `actions/checkout` to workflows. If the repository cannot be fetched, say so rather than working round it.

## The owner, in their own words

> I'm not a developer and I read on my iPhone. Keep replies short and plain: tell me what changed for visitors, not which files.

> Publish finished work: run the checks (each must end "problems: 0"), push, read the deploy and live-check results, then tell me.

> Never ask me to paste a token or password into chat. Never put one in the repository, a file or a log.

> The repository is public: keep my email address and personal details out of it.

> Ask me before changing the domain, DNS or Cloudflare settings.

> The accounts database holds visitors' email addresses: look at counts only, never copy rows anywhere.

> No Bandai firmware sprites and no hand-drawn copies of Bandai characters. No copies of other fans' charts; link to them instead. Bandai's own pictures stay, credited to Bandai (my decision).

## Working on it

- **Before you start:** Node 22.13 or newer, and Python Playwright with Chromium (`pip install playwright`, `python -m playwright install chromium`).
- **The test copy:** `node tools/dev-server.mjs` runs it on port 8766.
- **After any change in `dist/`:** run `node tools/build-offline.mjs`. It regenerates `dist/dark.css` (never edit that by hand), the version in `dist/sw.js` and the footer's "Updated" date.
- **Checks:** `node tools/check-all.mjs` runs every check in one command and starts the test copy itself (about 25 minutes; `quick`, `games`, `site` and the other group names run a part). Or run the ones for your change by hand, one at a time, from `AGENTS.md` section 5 (for example `python3 tools/check-site.py`, `python3 tools/check-zoom.py light`). Each must end `problems: 0`.
- **Facts:** no source, no fact. Add a fact to the guide only when you have opened a source that says it, and give the link in the pull request. `HANDOFF.md` section 11 lists claims that were checked and found untrue; leave them out. GitHub issue 2 is such a list, not a to-do list.
- **Shop codes:** the owner has decided to keep them off the site (GitHub issue 1). Never add one.
- **Never rename or drop:** browser-storage keys starting with `paradise-`, the password stretching in `dist/account.js` or the hashing in `worker/account.js`.
- **Pictures:** the simulators' and the arcade's pictures are the site's own simple drawings in code; keep it that way.
- **Contact:** the site's contact address is contact@tamaatlas.com.
- **After publishing:** both jobs of the "Deploy to Cloudflare" run must succeed, and the `live-check` notice should say "41 checks passed on https://tamaatlas.com" and name the new version. Then report to the owner in a few plain lines.
