# AGENTS.md: handoff for any AI assistant on Tama Atlas

This is the starting point for anyone who picks up this project: Gemini, GitHub Copilot, Claude, another AI assistant, or a person. It is complete enough to work from. `HANDOFF.md` has the detail behind each point (section numbers are given), and `CHANGES.md` lists everything built so far. Read this whole file before you act.

State as of December 7, 2026, night US Eastern (all times in these files are US Eastern). Everything described here is live on <https://tamaatlas.com> and passing its checks.

## 1. The project

- **What it is.** Tama Atlas is an unofficial fan guide to Bandai's Tamagotchi Paradise toy. It has:
  - growth charts, food tables, minigame answers and a raising tracker;
  - a Codes page;
  - a Fun zone of small games, seven shell simulators plus My Lab, and the Zoom Arcade (four action games on one pixel screen).
- **How it is built.** A static site: plain HTML, CSS and JavaScript in `dist/`. There is no framework, no npm packages and no build step beyond one script. A small Cloudflare Worker in `worker/` answers `/api/*`, which covers device sync and optional accounts.
- **Where the code is.** GitHub `Eran-Barak/tama-atlas` (public), branch `main`.
- **Publishing.** Every push to `main` publishes the site within about a minute. The GitHub Actions workflow "Deploy to Cloudflare" (`.github/workflows/deploy.yml`) runs two jobs: `deploy`, then `live-check`. Pull requests and other branches publish nothing. A pull request is tested on GitHub by "Check a pull request" (`.github/workflows/check-pr.yml`) and goes live when it is merged.
- **History.** Earlier rounds were done by Claude sessions. `HANDOFF.md` section 13 and the commit messages say what each round did.

## 2. The owner and how to work with them

These are the owner's own words (Dec 6, 2026). They stay in force:

> I'm not a developer and I read on my iPhone. Keep replies short and plain: tell me what changed for visitors, not which files.

> Publish finished work: run the checks (each must end "problems: 0"), push, read the deploy and live-check results, then tell me.

How that works in practice:

- **Publish, don't hand over drafts.** Finished work goes live. Test it, publish it, check the live result, then report in a few plain sentences. One picture of the result is welcome. Leave out file names, code and jargon.
- **Don't wait for approval of a plan.** When a request is clear, carry it out from start to finish. Ask first only about the things in section 3 that need the owner's yes, or when a request is genuinely ambiguous.
- **Know what they value:** accuracy with sources, fun and interactive features, a Fun zone that is easy to find, less text and more icons. `HANDOFF.md` section 7 has the design rules that came from this.
- **No source, no fact.** A fact goes into the guide only when you have opened a source, in this session, that says it. Keep the link and the sentence. A number that sounds right is not a source, and neither is another assistant. "Not published anywhere I could find" is a good answer. `HANDOFF.md` section 11 lists what nobody has found and what was checked and found untrue; don't add those.
- **Take bug reports literally.** The owner tests on real phones (an iPhone; an iPhone Duo folding phone) and reports what they see. Reproduce the report at that screen size before fixing it.

## 3. Rules that must hold

These are the owner's own words:

> Never ask me to paste a token or password into chat. Never put one in the repository, a file or a log.

> The repository is public: keep my email address and personal details out of it.

> Ask me before changing the domain, DNS or Cloudflare settings.

> The accounts database holds visitors' email addresses: look at counts only, never copy rows anywhere.

> No Bandai firmware sprites and no hand-drawn copies of Bandai characters. No copies of other fans' charts; link to them instead. Bandai's own pictures stay, credited to Bandai (my decision).

What that means day to day:

- **Tokens.** Publishing needs no token from anyone: the workflow uses the repository secret `CLOUDFLARE_API_TOKEN`, which is already set. If a token ever shows up in a message or a screenshot, don't use it or repeat it, and ask the owner to replace it.
- **Contact address.** The site's contact address is contact@tamaatlas.com, which forwards to the owner. Use it wherever a contact is needed, never the owner's own address.
- **Cloudflare.** You don't need access to it for normal work. The DNS records, the custom domains (`tamaatlas.com`, `www.tamaatlas.com`), `wrangler.toml`'s domains, the mail records and the spending limit all stay as they are unless the owner says yes.
  - A change to the accounts database's tables has to be applied to the live database by hand, before the code that uses it is published. That counts as a Cloudflare change, so it also needs the owner's yes (`HANDOFF.md` section 9).
- **Pictures in the simulators and the Zoom Arcade** ("guide graphics") are the site's own simple drawings in code.
  - Never put the device's extracted sprites in the repository or on the site, even if the owner seems to agree (`HANDOFF.md` section 10, item 0).
  - Never redraw Bandai's characters or the device's scenes.
  - The Zoom Arcade has no Bandai art and no named characters.
  - Visitors may load their own sprite pack in their own browser; that stays on their device.
- **Bandai's pictures** (character sprites, food, screenshots, product photos) stay on the site, credited.
  - The footer credits Bandai.
  - Every sheet that shows one of their pictures ends with a credit line. A new folder of Bandai pictures under `dist/art/` must be added to `BANDAI_PICTURE` in `dist/app.js`, or its sheets go uncredited.
- **Other fans' charts and sheets** are credited and linked, never copied. The guide shows facts in its own tables.

## 4. Set up

- **Git.** A recent Git (2.42 or newer is safe). **This repository uses Git's SHA-256 object format.** A plain `git clone https://github.com/Eran-Barak/tama-atlas` works; `actions/checkout` does not, which is why the workflows clone by hand (keep it that way). If your tool cannot fetch the repository, tell the owner. Don't convert, recreate or force-push the repository to get round it.
  - GitHub has supported this format only since December 3, 2026, and many tools have not caught up. Known not to open the repository: `actions/checkout` and Cloudflare's Git builds (Dec 4), and Codex Cloud's environment setup (Dec 6: "Environment provisioning failed during authorization"). A Git on your own machine is not affected. Section 8 says where the question of moving to SHA-1 stands.
- **Node.js 22.13 or newer.** The test server uses Node's built-in SQLite. The site and its tools need no `npm install`. The one exception is `tools/make-art.mjs`, which redraws the site's own mark and icons and needs the npm package `playwright`.
- **Python 3 with Playwright and Chromium**, for the browser checks: `pip install playwright`, then `python -m playwright install chromium` (add `--with-deps` on a bare Linux machine). The browser comes from `cdn.playwright.dev`, so a sandbox with restricted internet has to allow that host.
- **The test copy.** Run `node tools/dev-server.mjs` (port 8766) to get <http://localhost:8766> with `/api/*` running locally.
  - Device sync and accounts are kept in memory (Node's built-in SQLite), and no email is sent.
  - `/__test/mail` shows the last email that would have gone out.
  - `/__test/reset` empties the test accounts.
  - Restart the server after changing anything in `worker/`.
  - Some sandboxes stop a server left running in the background. If checks fail for no clear reason, start the server in the same command as the checks (`HANDOFF.md` section 5 has the pattern).
- **Test hooks.**
  - In the browser console: `tamaSim.debug` and `tamaLab.debug` (state, `press`, `turn`, `step(dt)`), `tamaSim.labStart(id)` and `zoomArcade.debug`.
  - In the address bar: `#fun/sim-pink` (or another shell) and `#fun/zoom` open a game directly.

## 5. Make a change and publish it

1. Edit files in `dist/` (the site) or `worker/` (the server).
2. Run `node tools/build-offline.mjs`. It regenerates `dist/dark.css` (never edit that by hand) and stamps a new version into `dist/sw.js`, so returning visitors get the update. It prints that version, for example `tama-atlas-c736cf529676`. When anything changed it also writes today's date into the footer ("Updated …") and `sitemap.xml`.
3. Run the checks. Each must end `problems: 0`; the UFO checks end `giveaways 0` instead.
   - **All in one command:** `node tools/check-all.mjs`. It starts and stops the test copy itself, runs every check in order and ends `ALL CHECKS PASSED` or names the ones that failed. About 25 minutes. `node tools/check-all.mjs quick games` runs only the named groups, and `--list` shows the groups.
   - **By hand:** with the test server running, the checks that cover your change (table below). Run them one at a time, not side by side.
   - Before a large publish, run all of them.
4. Commit and push to `main`. Or open a pull request against `main`: "Check a pull request" then runs every check on GitHub, on the site as it would be after merging (about ten minutes).
   - Merge only when its last job, "Safe to merge?", is green. Its notes name any check that failed and show the check's last lines.
   - Merging is what publishes. If `main` has moved since the check ran, update the branch and let the check run again first.
5. Find the "Deploy to Cloudflare" run for that commit (the Actions tab, or `gh run list --limit 3`). Without `gh`, the results are public at `https://api.github.com/repos/Eran-Barak/tama-atlas/commits/main/check-runs`.
   - Both jobs, `deploy` and `live-check`, must succeed.
   - Read the `live-check` notice (`gh run view <run id> --json jobs`, then `gh api repos/Eran-Barak/tama-atlas/check-runs/<job id>/annotations`). A healthy one starts "41 checks passed on https://tamaatlas.com. It serves tama-atlas-…" and names the version from step 2.
   - In the `deploy` job, a line saying the token is invalid "as an account token" is expected. The line that matters says `"success":true,"status":"active"`.
   - If `live-check` fails while `deploy` succeeds, the site **is** published and something on it does not work. The notice lists what failed.
6. Tell the owner, briefly, what changed for visitors.

To undo a publish, revert the commit and push, or use the Revert button on the merged pull request and merge that. The earlier version goes live again, under its earlier version name.

| Check | Takes | Run it after a change to |
| --- | --- | --- |
| `node tools/check-codes.mjs` | 1 s | the Codes page lists (`codes-data.js`) |
| `node tools/check-sim-rules.mjs` | 2 s | simulator rules (`sim-core.js`) |
| `node tools/check-account.mjs` | 1 s | the account server (`worker/`) |
| `python3 tools/check-account.py 8766` | 75 s | accounts in the browser (`account.js`, `account-boot.js`); call `/__test/reset` first |
| `node tools/check-live.mjs http://localhost:8766` | a few s | accounts end to end; call `/__test/reset` first |
| `python3 tools/check-zoom.py light`, then `dark` | 30 s each | the Zoom Arcade (`zoom.js`) |
| `python3 tools/check-sim.py light`, then `dark` | 25 s each | the simulators (`sim*.js`) |
| `python3 tools/check-sim-random.py` | 80 s | the simulators |
| `python3 tools/check-ufo.py touch light`, `mouse dark`, `keys light` | 150 s each | the UFO shuffle game |
| `python3 tools/check-site.py` | 3 to 10 min | any page, sheet or game; after every scripted edit |
| `python3 tools/check-fold.py light`, then `dark` | 5 min each | layouts, `fold.css`, the size of a game's screen |
| `python3 tools/check-touch.py light`, then `dark` | 40 s each | touch, the dial, screen handlers in `sim-touch.js`, `sim.js`, `sim-lab.js`, `zoom.js` |

Some checks take random paths (`check-site.py` picks random trivia questions, `check-sim-random.py` random states). If one fails once, run it again and read both outputs before deciding. A failure that only shows up sometimes is still a real fault. Every check runs in Chromium; nothing here replaces the owner's look in Safari on a real iPhone.

A new check script has to be added to the `CHECKS` list in `tools/check-all.mjs`, or pull requests will not run it.

## 6. How the site is put together

`HANDOFF.md` section 6 has the full map. In short:

- **The shell.** `dist/index.html` holds the icon sprite, the top bar, the footer and the order of the scripts. The scripts are classic scripts loaded with `defer` and share one global scope, so give new helpers distinctive names: a helper called `tone` once broke two pages. `zoom.js` keeps its names inside `zoomArcade`, and each simulator file inside its own module. `app.js` loads last and handles routing.
- **Addresses.** Pages are reached by hash routing: `#growth` (home), `#foods`, `#play/<model>/<tab>`, `#tama`, `#fun`, `#fun/<game>`, `#compare`, `#characters`, `#codes`, `#search`. One `<dialog id="sheet">` shows every sheet and game (`showSheet()`, `closeSheet()`).
- **Data.** `meta.js`, `data.js` (`ATLAS`), `food-data.js`, `play-data.js` and `codes-data.js`. The games read the guide's own data, so a correction there flows into the games.
- **Search.** `search.js`: exact matching first, then forgiving spelling and question words when nothing matches (`HANDOFF.md` section 7, "Search forgives spelling"). Every search box and Mystery Tama use it.
- **Fun zone.** `fun.js`, `arcade.js`, `practice.js`, `journey.js`, `extras.js`, plus `zoom.js` for the Zoom Arcade, which draws on a 150 × 220 pixel canvas.
- **Simulators.** `sim-hub.js` is loaded on every page. The rest arrives when a simulator opens:
  - `sim-data.js`: a generated manifest, numbers only;
  - `sim-art.js`: all the pictures, including the live guide graphics (`A.live`) and `GAME_ART`;
  - `sim-core.js`: the rules, with no drawing;
  - `sim-touch.js`: touch;
  - `sim.js`: the screens, the dial and the menus;
  - `sim-games.js`: 22 minigames;
  - `sim-lab.js`: My Lab.

  Every gesture on a simulator's screen ends up as a press of A, B or C or a turn of the dial, so buttons, dial and screen stay interchangeable.
- **Accounts.** `account-boot.js` (the first script on the page) and `account.js` in the browser; `worker/index.js`, `worker/account.js` and `worker/schema.sql` on the server.
- **Styles.** Hand-written stylesheets, with `fold.css` (folding phones and sideways screens) loaded last. It must stay last. `dark.css` is generated: write light colours and the tool makes their dark twins.

## 7. Do not break

`HANDOFF.md` section 12 is the full list. The ones that would hurt most:

- **Generated files.** `dist/dark.css` and the lists in `dist/sw.js` are generated. Run `node tools/build-offline.mjs` after every change in `dist/`. It also writes the footer's date, so keep the footer's "Updated <Month> <day>, <year>" in that form.
- **Saved data.** Browser-storage keys starting with `paradise-`, and the IndexedDB database `tama-atlas-sprites`. Renaming one wipes visitors' saved progress.
- **Sign-in.** The password stretching in `dist/account.js` (rounds, salt text, the NFKC step) and the hashing in `worker/account.js` must not change: changing either locks every existing account out. If `check-account.py` disagrees with the page, fix the page, never the check.
- **Progress between devices.**
  - Never write newer progress from another device into a running page.
  - Pages stamp changes only while the visitor is using them (`using()`, `live()`). If a new feature saves on a timer, it goes through those rules, never around them.
- **The look of sheets.** The picture credit at the foot of a sheet (`.sheet-credit`) shows in every layout.
- **Mobile layout.** Layouts follow the screen's size and shape, never which device it is (`fold.css`).
- **Deploying.** No `actions/checkout` in workflows (SHA-256, section 4). Don't add route patterns for the custom domains in `wrangler.toml`.

## 8. Where things stand

[Gameplay and guide update](HANDOFF-gameplay.md) covers the current Arcade art, the Neon Galaxy screen, My Lab downloads, guide navigation and their checks.

As of the night of December 7 (`HANDOFF.md` section 10, item 000):

- **No other assistant has changed anything.** The owner tried this handoff with Gemini and Copilot that afternoon. A review that night found the site, the code and the server exactly as the last Claude round left them. What is left of that try is two GitHub issues, neither acted on.
- **Shop codes: decided.** Issue 1 is the owner's decision, in their words: keep the community shop-code list off the site and keep the Shop tab hidden. It is settled (see the list at the end of this section). The first task added a check that rejects a populated shop-code list. See [the first-task handoff](HANDOFF-first-task.md) for the results and sources.
- **Issue 2 is not a to-do list.** Another assistant drafted it as "fact updates". Much of it has no source. `HANDOFF.md` section 11 has the check, line by line: the first task added its three verified facts. The remaining claims stay out pending sources.
- **The repository's format.** SHA-256 keeps some tools out (section 4). The owner has been offered a move to SHA-1, which only they can start, and has not answered yet.

Waiting on the owner (`HANDOFF.md` section 10):

- **A look on a real phone.** The owner was asked to try the latest version in Safari on their iPhone and iPhone Duo: two-page layouts when unfolded, touch on the simulators and the arcade, the bigger dial and the new pictures. No report yet. Fix whatever they find first (items 0c and 2).

Recent rounds, newest first:

- Dec 7, night: a review after Gemini and Copilot, a fact-check of issue 2, one command for every check, checks on every pull request, and `CHATGPT.md`. The site itself did not change.
- Dec 7: search that forgives spelling, bigger tap targets on phones, a self-updating "Updated" date.
- Dec 7: richer pictures in the simulators and the Zoom Arcade.
- Dec 7: touch controls for every simulator and the arcade, and a bigger zoom dial.
- Dec 6: layouts for folding phones and phones held sideways.
- Dec 6: optional accounts with email reset.
- Dec 6: a copyright review.
- Dec 6: the shell simulators.

Known limits:

- Account sync keeps the later change per part of the guide, so two devices changing the same part at the same moment lose one side.
- Device sync has no rate limit.
- No assistant has tested in Safari or on a real phone.

Settled, so don't do these:

- Carrying the device graphics on the site (item 0).
- Listing shop codes (item 1): the owner decided on Dec 7 to keep them off. Bandai asks players not to share them.
- Anti-spoofing DNS records (item 6): the domain now sends and receives mail.

## 9. Reporting back

- Write for a phone screen: a few short lines on what visitors will notice, then "Live: all checks passed, deploy and live check passed." If something did not pass, say so plainly.
- If the owner has to do something, such as a Cloudflare dashboard step, give numbered steps in plain words and say why.
- Keep `HANDOFF.md` and `CHANGES.md` up to date in the same commit as the work. Add a line to `HANDOFF.md` section 13 for each round, and note anything a future assistant must know.
- If you change a rule in this file, change the short copy in `.github/copilot-instructions.md` too.

## 10. Notes for particular tools

- **GitHub Copilot.**
  - Copilot Chat on github.com reads `.github/copilot-instructions.md`, a short version of this file. The cloud agent, VS Code and the Copilot CLI read this file as well.
  - `.github/workflows/copilot-setup-steps.yml` gives the cloud agent Node 22 and Python Playwright with Chromium, so it can run the checks.
  - When Copilot works through a pull request, the site is published when the pull request is merged into `main`. After merging, check the deploy run as in section 5, step 5.
  - An issue reaches Copilot only when Copilot itself is the assignee. An issue assigned to the owner starts nothing.
- **ChatGPT and Codex.** Codex reads this file by itself. `CHATGPT.md` is the rest of the handoff for ChatGPT in any form: getting the repository, how work reaches the site through pull requests, the bar for facts, a first task whose answers are known, and larger tasks after it. Read it after this file.
- **Gemini.** Gemini CLI reads `GEMINI.md`, which pulls in this file. For a Gemini tool that does not read the repository by itself, give it this file and `HANDOFF.md`.
- **Claude.** `CLAUDE.md` pulls in this file.
- **Style.** Match the code as it is: two-space indents, single quotes, semicolons, lines up to about 160 characters. Write comments and documents in plain English that says why, as the existing ones do.

## Code Review Rules

For an assistant that reviews a pull request here (Codex's `@codex review` reads a section with this name). These matter more than style. Flag:

- A fact added to the guide with no source given in the pull request, or one that `HANDOFF.md` section 11 lists as unfounded.
- A browser-storage key starting with `paradise-` renamed or dropped, or any change to the password stretching in `dist/account.js` or the hashing in `worker/account.js`.
- Anything that saves or syncs progress without going through `using()` and `live()` in `dist/account.js`.
- A new picture that is neither the site's own drawing nor one of Bandai's credited pictures, and any shop code.
- A token, a password, anyone's personal email address, or a row from the accounts database, anywhere.
- A change to `wrangler.toml` or `worker/schema.sql` that the owner has not said yes to.
- A workflow change that weakens the checks, prints a secret or brings in `actions/checkout`.
- `dist/` changed without `node tools/build-offline.mjs` having been run, or `dist/dark.css` edited by hand.
- A new check script that is missing from `tools/check-all.mjs`.
- Work that leaves `HANDOFF.md` and `CHANGES.md` as they were.
