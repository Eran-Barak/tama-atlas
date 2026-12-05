# Handoff: Tama Atlas (tamaatlas.com)

State as of December 5, 2026 (US Eastern). Read this before acting.

Labels: **[Verified]** checked by the agent itself. **[Cloudflare]** from a Cloudflare dashboard-assistant audit the owner relayed on Dec 5 UTC; not independently confirmed. **[Unknown]** nobody could read it.

## 1. Status

- **The site is live** at <https://tamaatlas.com> and <https://www.tamaatlas.com>. [Verified: both load the guide, no redirect.]
- Backup address: <https://tama-atlas.eran-barak.workers.dev>. It loads for the owner, but a Cloudflare Access app covers the workers.dev hostname, so ordinary visitors may get a login page there. Treat it as owner-only. [Cloudflare]
- **Automatic publishing works.** Every push to `main` runs `.github/workflows/deploy.yml`, which deploys `dist/` with Wrangler. [Verified: deploys on Dec 5 UTC at 02:55, 02:56 and 03:31.]

## 2. How to publish

1. Edit files in `dist/`.
2. Run `node tools/build-offline.mjs`. It rebuilds `dist/dark.css` (the dark theme) and restamps `sw.js` so returning visitors get the update. The deploy workflow runs it again as a safety net.
3. Commit and push to `main`. The deploy finishes in about a minute.
4. Check the result: the `deploy` check run's annotations. A token problem shows as a warning and the run still reports success, so read the annotations, not just the green tick. A healthy run shows "Token check as an account token" with `success: true`.

No zip uploads are needed any more.

## 3. Cloudflare setup

- Account ID `6bff2ec6837a9e951def86df4290a862`, Free plan. Workers subdomain `eran-barak`.
- **One Worker: `tama-atlas`**, recreated by the owner on Dec 5 UTC. Mostly static assets from `dist/`. Since Dec 5 it also runs `worker/index.js`, which answers only `/api/*` (`run_worker_first`), for device sync.
- **Device sync:** KV namespace `tama-atlas-sync` (id `8fb8ddc7d5114427989a2eafc275ad40`, binding `SYNC`). `POST /api/sync` stores a backup under an 8-character code for 24 hours; `POST /api/sync/claim` returns it once and deletes it. Only keys starting with `paradise-` are kept, at most 300 KB. Free-plan KV allows about 1,000 writes a day, which caps codes at roughly that many a day. There is no per-visitor rate limit yet. The older Workers `weathered-queen-958c`, `rough-mouse-8467` and the first `tama-atlas` were deleted.
- `wrangler.toml`: Worker `tama-atlas`, script `worker/index.js`, KV binding `SYNC`, assets from `./dist`, `404.html` for missing pages, `workers_dev = true`, and two **custom domains**: `tamaatlas.com` and `www.tamaatlas.com`. Do not add route patterns for these hostnames; they would conflict.
- DNS for `tamaatlas.com`: two proxied `AAAA … 100::` records (apex and www). These are the normal Worker custom-domain placeholders. Do not change them. No MX, SPF, DMARC or CAA. [Cloudflare]
- Zone settings: SSL Full, Always Use HTTPS on, minimum TLS 1.2, HSTS 6 months with includeSubDomains (enabled Dec 5 UTC, no preload), 0-RTT on, Early Hints on. [Cloudflare]
- Rulesets on the zone: a Dynamic Redirect ruleset (version 4, last edited Dec 5 03:05 UTC, when the redirect loop was fixed) and a rate-limit ruleset. **Their rule bodies are [Unknown]**; the audit token could not read them. The loop is gone, so whatever is there now works.
- The account has a second zone that is the owner's personal email domain. It is not part of this project; leave it alone.

### Token

- GitHub repository secret `CLOUDFLARE_API_TOKEN` holds a working token (prefix `cfut_`, 53 characters), made from the "Edit Cloudflare Workers" template with DNS edit for tamaatlas.com. It verifies on the account endpoint, not the user endpoint; that is expected.
- The token exposed in an earlier screenshot no longer exists in Cloudflare. The account token list now holds only "Cloudflare Resource Tagging System", which belongs to Cloudflare. Do not delete it.
- Cloudflare's own Git build (Workers Builds) was disconnected on Dec 5 UTC; only the GitHub workflow deploys. [Verified: no Workers Builds check on later pushes.]
- Rules: never ask the owner to paste a token into chat; never put one in the repository, a file or a log. Tokens go only into GitHub's repository-secret box.

## 4. Open items, in order

1. **Decide on the Access app** `tama-atlas - Cloudflare Workers`. It only guards the workers.dev hostname; the real domains are public, which is intended. Remove it if the backup link should be public too.
2. **Optional anti-spoofing DNS** for tamaatlas.com, since it sends no mail: `TXT @ "v=spf1 -all"` and `TXT _dmarc "v=DMARC1; p=reject;"`. Needs the owner's yes.
3. **Content follow-ups** (unchanged): attention-needs rates are missing for Tropical, Ice and Neon-only characters; `tools/check-links.mjs` has never run with full internet access; notifications and add-to-home-screen are untested on a real phone.
4. **Rights:** the guide uses Bandai's names and artwork and credited community charts, and is labelled unofficial. Keep the notice and credits.

## 5. Recent content changes (Dec 4)

- My Lab Tama Search table (`dist/lab.js`): eight fields × four foods, rare-event Tamas, the 22 My Lab exclusives. From Neo_Mametchi's My Lab sheets. Character pages link to it.
- My Lab facts in the Special editions sheet (release Nov 7, 2026, ¥9,900; Egg Hunt, Docking Simulator, garden, Special Food timing), two Quick answers, three new sources.
- Details in `CHANGES.md`.

## 6. Fun features (Dec 5)

`dist/fun.js` and `dist/fun.css`: Tama of the day (home card), Who’s that Tama? quiz (`fun-quiz`), sticker book with badges (`fun-stickers`), and `growthStrip()`, used on character pages. The quiz best streak is saved as `paradise-quiz-best-v1` and is included in backups and device sync.

### Fun zone and My Tama extras (Dec 5, later)

- `dist/arcade.js` (hub at `#fun`, daily puzzle, memory match, trivia, mystery egg, sounds), `dist/practice.js` (Flags and UFO practice), `dist/arcade.css`. Games open with `openGame(id)` or by link: `#fun/mystery`, `#fun/match`, `#fun/trivia`, `#fun/flags`, `#fun/ufo`, `#fun/egg`, `#fun/quiz`, `#fun/stickers`. Buttons use `data-action="arc-…"`, handled by `arcadeClick`.
- `dist/journey.js`, `dist/journey.css`: evolution celebration, generations diary, planet level and missions, stage timer, Tama clock, home-banner sky, petting. Buttons use `data-action="jr-…"`, handled by `journeyClick`.
- `dist/extras.js`, `dist/extras.css`: Which Tama are you? (`#fun/you`), the My Tama card picture (`#fun/mycard`, drawn on a canvas, never uploaded) and the logo-tap parade. Handled by `extrasClick`.
- The daily puzzle is picked from the date, so it is the same for everyone and needs no server. Puzzle #1 is December 5, 2026.
- Everything in the games is generated from the guide's own data (`ATLAS`, `FLAG_SETS`, `UFO_PATTERNS` and so on), so a data correction flows into the games automatically.
- New storage keys: `paradise-arcade-v1`, `paradise-history-v1`, `paradise-planet-v1`. All three are in `BACKUP_KEYS`, so backups and device sync carry them.
- Script order in `index.html` matters: `fun.js`, `arcade.js`, `practice.js`, `journey.js`, `extras.js`, then `app.js`.

### Dark mode (rebuilt Dec 5)

Dark mode used to be one filter that inverted the whole page and then inverted pictures back, which washed out yellow and red sprites. It is now a generated stylesheet, so pictures are untouched.

- `dist/dark.css` is made by `tools/build-dark.mjs` from the light stylesheets. **Never edit `dark.css` by hand.** Write light colours as before; each one gets a dark twin with the same maths the old filter used, so the look is unchanged.
- A rule that starts with `html[data-theme="dark"]` is a hand-written exception. Its colours are used as written (they are no longer inverted). The tool copies these rules to the end of `dark.css`.
- Class `lit` on an element means "same in both themes", with everything inside it. The home banner, the Flags and UFO scenes, the drawn eggs, the planet globe and the Tama clock dot use it.
- A script that puts a colour on an element must use `toneVars('tile', hex)` (in `app.js`), which adds the dark twin. `style.css` has the matching `[style*="--tile-dark"]` rule.
- Printing switches to the light look (`beforeprint` in `app.js`; `dark.css` is screen-only).
- To convert one colour by hand: `node tools/build-dark.mjs --color '#f0cf58'`.
- Checked by comparing screenshots of the old and new dark mode with pictures hidden on every page and sheet: under 0.6% of pixels differ (text edges), apart from the parts deliberately changed. Light mode is pixel-identical.

### Look and wording (Dec 5, afternoon)

The owner asked for two things: make the Fun zone easy to find, and cut the reading. Keep both in mind for anything new.

- **Icons** live in one sprite at the top of `dist/index.html` (`<symbol id="i-name">`, 24 × 24 line art). In scripts use `ic('name')`. Names: growth, food, play, egg, star, compare, faces, search, clock, moon, sun, sunrise, sunset, heart, alert, planet, gift, book, trophy, flame, help, cards, flag, ufo, image, share, info, arrow, check, list, swap, tag, pin, sparkle, dice, target, smile, drop, calendar, chart, bulb, pencil, sound.
- **Buttons get icons by action**: `ACTION_ICONS` in `app.js` maps a `data-action` to an icon, so every button made with `action()` picks it up.
- **Writing style**: one short line under a page title (`intro(label, title, line, icon)`). Rules and tips go in `facts([[icon, html], …])`; add `'chips'` for pill-shaped facts. Step-by-step goes in `<ol class="steps">` (three or four words plus one small line each). Anything longer goes inside `more('Label', html)`, which is closed until tapped. Do not add paragraphs to pages.
- **Navigation** is in `dist/ui.css` (the old rules were removed from `style.css` and `arcade.css`). Seven tabs with Fun highlighted. Below 941 px the logo row scrolls away and the tab row sticks (`.masthead { top: -56px }` uses the logo row's height, so change them together).
- **Fun zone entry points**: the Fun tab, `funStrip()` (the banner under the home hero), `funPromo()` (foot of every other page) and the footer link. `.nav-dot` on the tab shows until the Fun zone is opened that day (`arcade.seen`).

## 7. Do not break

- `dist/dark.css` is generated. Change colours in the other stylesheets and run `node tools/build-offline.mjs`.
- Browser-storage keys starting with `paradise-` (for example `paradise-my-tama-v1`). Renaming them wipes visitors' saved data.
- The unofficial-fan-site notice and source credits.
- The repository uses Git's SHA-256 object format. A plain `git clone` works; `actions/checkout@v4` does not.
