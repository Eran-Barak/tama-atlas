# Handoff: Tama Atlas (tamaatlas.com)

State as of December 5, 2026, 10 PM US Eastern. Written for a new Claude chat that has no memory of the earlier ones. Read all of it before acting.

Labels: **[Verified]** checked by the agent itself. **[Cloudflare]** from a Cloudflare dashboard-assistant audit the owner relayed on Dec 5 UTC; not independently confirmed. **[Unknown]** nobody could read it.

## 1. What this is

Tama Atlas is an unofficial fan guide to Bandai's Tamagotchi Paradise: growth charts, food, minigame answers, a raising tracker, a Codes page (Lab codes), and a Fun zone of small games, including four action games (the Zoom Arcade). It is a static site (plain HTML, CSS and JavaScript, no framework, no build step beyond one script) with a tiny Cloudflare Worker for device sync.

- Live: <https://tamaatlas.com> and <https://www.tamaatlas.com>. [Verified Dec 5]
- Code: GitHub `Eran-Barak/tama-atlas` (public), branch `main`. Latest feature commit: `6d4fc10` (the Codes page).
- Every push to `main` publishes the site automatically in about a minute.

## 2. Start here

1. Get the repository with push access (in a Claude cloud session: add the repo `Eran-Barak/tama-atlas` with push access, then `git clone`).
2. Read this file, then skim `CHANGES.md` (the full list of what was built and fixed).
3. Start the test copy: `node tools/dev-server.mjs` (port 8766).
4. Make the change in `dist/`. Run `node tools/build-offline.mjs`. Run `python3 tools/check-site.py` and wait for `problems: 0` (about ten minutes).
5. Commit, push to `main`, then confirm the deploy (section 4).

## 3. Working with the owner

- The owner is not a developer and mostly uses a phone or tablet. Explain in plain words, keep replies short, and say what changed for visitors, not which files changed.
- The owner expects finished work to be **published**, not left as a draft. Test, push, verify, then report.
- What they have asked for, repeatedly: accuracy with sources ("deepest research"), fun and interactive features, the Fun zone easy to find, **less text and more icons**. Section 7 has the rules that came out of this.
- They test on real devices and report what they see (the UFO giveaway bug came from that). Take such reports literally and reproduce them.
- Anything that changes the live domain, DNS or Cloudflare settings needs their explicit yes first.
- Never ask them to paste a token into chat (section 9).

## 4. Publish and verify

1. Edit files in `dist/`.
2. Run `node tools/build-offline.mjs`. It rebuilds `dist/dark.css` (the dark theme) and restamps `dist/sw.js` so returning visitors get the update. The deploy workflow runs it again as a safety net.
3. Commit and push to `main` (`git -c push.negotiate=true push origin main` is what worked from the cloud session).
4. Each push gets two check runs, `deploy` and then `live-check`. Wait for both and **read their annotations**, not just the green ticks: `gh api repos/Eran-Barak/tama-atlas/commits/<sha>/check-runs`, then `gh api repos/Eran-Barak/tama-atlas/check-runs/<id>/annotations`.
   - `deploy`: a healthy run shows `Token check as a user token` with `"success":true,"status":"active"`. The line `Token check as an account token` says invalid; that is expected for this token. A real token problem shows up as a warning while the run still says success.
   - `live-check` (added Dec 6) runs `tools/check-live.mjs` against tamaatlas.com from GitHub's side: it waits until the site serves this commit's `sw.js` version, then walks one throwaway account through the real account server (sign up, save, sign in on a second device, change password, sign out, delete). A healthy run has one notice, `Live check`, that says how many checks passed and names the version. If it is red while `deploy` is green, the site **is** published and something on it does not work; the annotation lists the checks that failed. It is skipped when nothing was deployed.
5. `live-check` is the proof that the published site is this commit. To look at a page yourself, fetch a changed file (for example `https://tamaatlas.com/ui.css`). Web fetch tools cache a URL for about 15 minutes, so fetch a file you have not fetched recently.

The cloud session's shell has no general internet access (git and `gh` work; package installs may be refused, so use what is installed). The web fetch tool can read the live site but cannot send anything to it, and no browser in the cloud session reaches it. That is why `live-check` exists: `https://tamaatlas.com/api/account/me` answering only shows that the server is published and the database is attached, not that a single sign-up works.

## 5. Testing

Eleven tools are in the repository. The Python `check-` ones need Python Playwright with Chromium, which Claude's cloud sessions have.

- `node tools/dev-server.mjs [port]`: the site on localhost, with the Worker's `/api/*` running. Device sync is kept in memory; accounts run on the same SQL in Node's built-in SQLite (`tools/d1-local.mjs`). No email is sent: the last one can be read at `/__test/mail`, and `/__test/reset` empties the test accounts. Restart it after changing anything in `worker/`.
- `node tools/check-account.mjs`: the account server's rules, with no browser: sign up, sign in, saved progress from two devices, change password, reset by email, delete, the limits and the refusals. 67 checks. Must end with `problems: 0`.
- `python3 tools/check-account.py [port]`: accounts in a real browser, with several profiles standing in for several devices: progress follows from one to the next, the choice when both sides have progress, a forgotten password, being signed out from elsewhere, deleting the account. It also compares what the browser sends for a password with the same recipe worked out in Python, so a change to the stretching cannot slip through. 40 checks, half a minute. Must end with `problems: 0`.
- `node tools/check-live.mjs [address]`: asks a running copy of the site, from outside, whether it serves this commit and whether the account server works from sign-up to deletion (one throwaway account at example.com on two "devices", removed again at the end; no mail is sent). 32 checks on the live site, 31 on the test copy. The publishing workflow runs it against tamaatlas.com after each deploy. The cloud session cannot reach the live site, so there run it against the test copy: `node tools/check-live.mjs http://localhost:8766`. Each run uses two of the six sign-ups an hour that one place may make; on the test copy open `/__test/reset` if it says too many tries.
- `python3 tools/check-site.py [port]`: opens every page, sheet and game in light and dark at 320, 390 and 1280 px wide. Reports script errors, sideways overflow, unnamed buttons, unlabelled fields, repeated ids and broken pictures. About ten minutes. Must end with `problems: 0`.
- `python3 tools/check-ufo.py [touch|mouse|keys] [light|dark]`: plays 24 rounds of UFO shuffle and fails if one UFO is drawn differently before the pick.
- `python3 tools/check-zoom.py [light|dark]`: opens the Zoom Arcade by taps and by links on a phone-sized touch screen, then a robot plays each of the four games, once doing nothing and once with care. Fails if a round never ends, if doing nothing earns a star, if a score is not saved, if the screen does not fit the sheet, or if the planet names and food lines stop matching the guide's data. About a minute. Must end with `problems: 0`. Run it after any change to `zoom.js`.
- `python3 tools/check-sim.py [light|dark]`: opens all seven shell simulators and My Lab on a phone-sized screen with guide graphics. Goes through the first start with the three buttons, the four zoom levels, the menus and Lab mode; a robot plays every Tama Play game and Lab minigame on each shell's menus (they must all end); a careful life must reach an adult at planet level 3; a toy made in My Lab must arrive in Pink Land. About two minutes. Must end with `problems: 0`.
- `python3 tools/check-sim-random.py [episodes] [seed]`: the opposite of the careful walk above. For each shell and My Lab it throws the saved game into a random state (any stage, level, hour, sick, asleep, broke) and presses random buttons a few hundred times. Fails on a script error, on a screen the player cannot leave with C and B, or on a saved number out of range. About two minutes at the default six episodes. Must end with `problems: 0`. A problem line names its seed.
- `node tools/check-sim-rules.mjs`: the simulator rules alone, without a browser: 35 lives, one simulated minute at a time. A Kid fed one food cell must become that cell's Young family, careful care must give the family's best adult, and neglect must end as a Tama Star. Two seconds. Must end with `problems: 0`.
- `node tools/check-codes.mjs`: checks the two lists in `dist/codes-data.js` (code shapes, repeats, unknown characters, types, icons, pictures). One second, needs only Node. Must end with `problems: 0`. Run it after adding or changing a code. It cannot tell whether a code works on a device.

Other checks that were done by hand-written scripts and are worth repeating when you touch those areas:

- **Layout at many widths** (320 to 1920) for the top bar: one row of tabs, nothing clipped or overlapping. Measure it again whenever a tab is added or renamed (section 7, Navigation).
- **Codes page**: search by name, place and code; ticks saved, hidden and restored after a reload; focus after each tap; the address after each change; a character opening its route; the Shop tab with a filled `SHOP_CODES` (filters, the item with two types, prices, search).
- **Dark mode**: screenshots of old and new versions side by side. For a change to the dark-theme tool, compare every page with pictures hidden; differences should be text edges only.
- **Game logic**: all 144 outcomes of Which Tama are you? map to a real route; the daily puzzle never equals the Tama of the day; Flags and UFO practice replay the pattern sheets exactly.
- **Zoom Arcade by keyboard**: the whole arcade with no pointer (Enter on the card, arrows on the dial, Space to fly, arrows to scoop, catch and swing); Space during a round must not press the Close button; Escape closes; after closing, no key listener is left behind. Also with reduced motion, with storage blocked, with sound on, and after turning the phone sideways.
- **Device sync** round trip through the local Worker, including the newest storage keys.

Only Chromium is available in the cloud session. **Nothing has been tested in Safari on a real iPhone or iPad** by an agent; the owner was asked to look and has not reported back on the latest changes (section 10).

## 6. How the site is put together

**Files**

- `dist/index.html`: the shell. Holds the icon sprite, the top bar, the footer and the script order. `dist/404.html` is a separate plain page.
- Data: `meta.js` (models, fields, care tiers), `data.js` (`ATLAS`: fields, branches, names, special routes, notes), `food-data.js`, `play-data.js` (minigames, Flags and UFO patterns, travel, day windows), `codes-data.js` (Lab codes, shop codes, item types).
- Pages: `app.js` (routing, home and growth, characters, compare, sheets, shared helpers), `foods.js`, `food-sources.js`, `play.js`, `tracker.js` (My Tama, quick answers, backup and device sync), `search.js`, `lab.js` (My Lab Tama Search), `codes.js` (the Codes page; section 7).
- Fun and extras: `fun.js` (silhouette quiz, sticker book, badges, Tama of the day), `arcade.js` (Fun zone hub, daily puzzle, memory, trivia, egg, banner and promo), `practice.js` (Flags and UFO practice), `journey.js` (evolution celebration, diary, planet level, missions, Tama clock, petting), `extras.js` (Which Tama are you?, My Tama card picture, parade), `zoom.js` (Zoom Arcade: the four action games and their tile pictures; section 7).
- Styles: `style.css`, `play.css`, `tracker.css`, `fun.css`, `arcade.css`, `journey.css`, `extras.css`, `ui.css` (icons, top bar, Fun banner, short-text helpers), `zoom.css`, `codes.css`. `dark.css` is **generated**.
- `dist/sw.js`: offline copy; its lists are generated. `dist/art/`: sprites, charts, photos.
- `worker/index.js`, `wrangler.toml`, `.github/workflows/deploy.yml`, `tools/`.

**How it runs**

- Classic scripts loaded with `defer`; they share globals. Order in `index.html` matters: data files, then page scripts, `fun.js`, `arcade.js`, `practice.js`, `journey.js`, `extras.js`, `zoom.js`, `codes-data.js`, `codes.js`, and `app.js` last.
- Hash routing: `#growth` (home), `#foods`, `#find-food`, `#play/<model>/<tab>`, `#tama`, `#fun`, `#fun/<game>`, `#compare`, `#characters`, `#codes`, `#codes/lab`, `#codes/shop/<filter>`, `#codes/<tab>/<filter>/<search words>`, `#search`. `renderPage()` in `app.js` draws the page.
- One `<dialog id="sheet">` shows every sheet and game: `showSheet(title, html)`, `closeSheet()`, with Back support.
- Clicks are delegated by `data-action`. Prefixes route to handlers: `arc-` to `arcadeClick` (then `practiceClick`, `extrasClick`), `jr-` to `journeyClick`, `code-` to `codesClick`, `my-` and `fun-` in `tracker.js` and `fun.js`.
- Games read the guide's own data, so a data correction flows into the games automatically. The daily puzzle is picked from the date (puzzle #1 is December 5, 2026), so it is the same for everyone with no server.

**Saved data (browser storage)**. Never rename these keys; renaming wipes visitors' data. `BACKUP_KEYS` in `tracker.js` lists what backups and device sync carry.

`paradise-my-tama-v1`, `paradise-raised-v1`, `paradise-timer-alert`, `paradise-field-guide-favorites-v1`, `paradise-preferred-model`, `paradise-travel-v1`, `paradise-theme`, `paradise-start-dismissed`, `paradise-quiz-best-v1`, `paradise-arcade-v1` (game scores, sound, puzzle state, last Fun zone visit, and under `zoom` the Zoom Arcade's best scores and biofuel), `paradise-history-v1` (generations diary), `paradise-planet-v1` (planet level and missions), `paradise-codes-v1` (the codes a visitor has ticked as done, as a list of the codes themselves).

### Shell simulators (`#fun/sim`, `#fun/sim-pink` … `#fun/sim-neon`, `#fun/sim-lab`)

Seven Paradise shells and My Lab, each its own simulator with its own saved game. They were built from the owner's copy of the community "Paradise Sprite Browser" zip (credit: catalystwyrm). **The zip holds graphics only: there is no ROM program code in it.** So the simulators' rules are rebuilt from the guide's own data, and the zip supplies the look.

- **Files.** `sim-hub.js` is the only part every page loads (cards, the shell picker, the sprite-pack panel). The rest arrives the first time a simulator opens: `sim-data.js` (generated manifest), `sim-art.js` (pictures), `sim-core.js` (rules, no drawing), `sim.js` (screen, dial, buttons, menus, views), `sim-games.js` (22 minigames), `sim-lab.js` (My Lab), all styled by `sim.css`.
- **Two looks.** *Device graphics*: the visitor loads the zip from their own device in the Graphics fold; `sim-art.js` copies the few thousand sprites it needs into the browser (IndexedDB `tama-atlas-sprites`), and nothing is uploaded. *Guide graphics* (the default): the guide's own character and food pictures plus shapes painted in `sim-art.js` (`paintLite`). Every part falls back to the painted version on its own, so a partial pack still works.
- **The site carries no firmware graphics, and should not.** `dist/art/sim/index.json` is `{}`. It is a hook for a pack of the site's own art, should one ever be drawn: sprites at `dist/art/sim/<collection>/<pack>/sprite_NNNN_pPPP.png` and `{"water":true,…}` in `index.json` are used for every visitor, and the service worker leaves that folder alone. It is not for the extracted sprite set (section 10, item 0).
- **The manifest** (`sim-data.js`) says which sprite plays which part: 198 characters as six sprites each (body, eyes, mouth, large and small) with face offsets per frame, about 300 named parts per collection, fields, foods, the device font. It is built by `tools/sim-data/` (README there). Numbers only.
- **Rules** (`sim-core.js`). Read from the guide's data so a correction to the guide corrects the simulators: growth (`ATLAS`), food cells (`FOOD_CELLS`), care tiers (`predictedTier`), planet levels (`PLANET_STEPS`), missions, which games each shell has (`PLAY_MENUS`), Flags, UFO and Matching patterns, star thresholds and Gotchi Point rewards, sleep windows, sale days, adult drain rates (`NEEDS`). **Stand-ins**, kept together in `TUNE` and named in each simulator's About fold because nobody has published them: drain rates before adult, poop timing, snack and toy prices, how long an empty Hunger gauge is survived, and how the minigames move between the pictures the manuals show.
- **Time.** Real time by default (a Kid takes about 26 hours); ×10, ×60 and ×300 under the screen. While the page is closed a Tama Sitter holds the gauges (Lab › Settings turns it off). The two-device Link games are not simulated; a Playdate works between two shells' saved games in the same browser, and My Lab sends crafted toys to the shells one way.
- **Guide graphics are this site's own simple shapes.** `SCENES` and `paintScene` in `sim-art.js` paint one look per kind of field (near, far and the 512 px map; day, sunset, night) from hills, trees, waves, peaks and clouds; `ICONS` holds small letter-grid pictures (a heart, a bowl, a small robot). They stand in for a part; they are not copies of the device's pictures. Keep it that way: do not redraw the device's scenes or characters in code.
- **Minigame artwork in guide graphics** is `GAME_ART` in `sim-art.js`: one small painter per part name (`m_baby`, `k_cloche`, `cu_bg`, …), tried before the generic icons. A part with several frames must paint what the game expects of each frame: `cl_bg` frame 0 is the sky, frame 1 a see-through overlay, frames 2 to 5 see-through panels that scroll past; `ca_ball` frames 0 to 5 are one ball getting smaller; `do_donut` frame 2 is the gap where a donut was. `tools/` has no sheet for these; to look at them, open each minigame from `tamaSim.labStart(id)` or `tamaSim.games[id]()` and step the clock.
- **Helpers in guide graphics** are one robot of this site's own design: `helperBot` in `sim-art.js` draws it on a 32 x 32 grid, `OUTFITS` dresses it (cook, diver, photographer, stage player, baker, flier, fruit picker, sweeper, egg hunter, researcher, courier), and `HELPERS` says which outfit and which pose each frame of a part shows (`k_chef`, `f_diver`, `cleaner`, `hunter`, `l_shiro`, …). It is tried first in `paintLite`, before older rules that match the same names. It must stay a design of our own: the device has its own cast for these jobs, and guide graphics do not copy it.
- **Buttons.** A, B and C answer on `pointerdown`; the click that follows is ignored unless it came from the keyboard (`e.detail === 0`). Coming back to a hidden tab runs the same catch-up as reopening (`visibilitychange` in `sim.js`).
- **The device frame is this site's own design** (a rounded body in the shell's colours, a dial, three buttons). It does not copy the shell's shape or carry a logo.
- **For tests**: `tamaSim.debug` and `tamaLab.debug` (state, `press`, `turn`, `step(dt)` to run faster than real time), `tamaSim.labStart(id)`.
- Storage: `paradise-sim-v1` (all shells, My Lab, settings; included in backup and device sync).

**Accounts (optional for visitors)**. Added Dec 6 at the owner's request: email and password, so saved progress follows a visitor to their other devices. The guide works fully without one.

- **Files.** `dist/account.js` (the sheet, signing in, syncing), `dist/account-boot.js` (first script on the page), `dist/account.css`; `worker/account.js` (server), `worker/schema.sql` (tables). Entry points: the Account button in the footer, the line in My Tama, the address `#account`, and `#account/reset/<token>` from a reset email.
- **What travels.** The keys in `BACKUP_KEYS` except `paradise-theme` (the theme belongs to the device). Not the sprite pack. `paradise-account-v1` is this device's own note (who is signed in, what was last seen) and is never synced or backed up.
- **Passwords.** The browser stretches the password (PBKDF2-SHA-256, 600,000 rounds, salt `tama-atlas-account-v1:` + email) and sends only that 32-byte key. The server stores HMAC-SHA-256(per-account random salt, key). The stretching is in the browser because a free Worker has about 10 ms of processor time per request. Signed in means a random token in an `HttpOnly; Secure; SameSite=Lax` cookie (`ta_s`, path `/api/account`, 180 days); the database holds only its SHA-256.
- **Syncing.** Per key: a value and the time it last changed. A device sends what changed; the server keeps the later entry for each key (`mergeEntries`) and, when the device is behind, sends the whole map back. Merging gives the same answer in any order, so two devices saving at once cannot corrupt each other; the later change to a key wins. Clocks: the device corrects its own with the server's `now`, and the server pulls back times from the future.
- **Newer progress never goes into a running page.** The page holds older copies in memory and would write them straight back, stamped as new. So it waits in `pending`. Right after a page opens, if the visitor has not touched anything, it is loaded at once: written to `paradise-account-incoming` and the page reloads, where `account-boot.js` puts it in place before any other script reads storage. Otherwise a bar offers it ("Load it"). One automatic reload per 20 seconds at most.
- **Signing in on a device that already has progress** while the account has some too: the visitor is asked which to keep where they differ. Nothing changes until they choose. A device with nothing of its own just receives; an account with nothing just takes what the device has.
- **Age and privacy.** Sign-up needs the box "I am 13 or older, or a parent or guardian is creating this account for me" (the time it was ticked is stored). The sheet has a privacy page that says what is kept, why, where, and how to delete it. Delete account erases the rows at once. The page is a promise to visitors: if the server starts keeping anything else, the page has to say so in the same commit.
- **Limits** (table `limits`): sign-ups 6 an hour per address, sign-in tries 10 per 15 minutes per account and 30 per address, reset emails 3 an hour per account, saves 600 an hour per account. The rows are named after the visitor's internet address or the email address that was tried (`login:<IP>`, `login-for:<email>`), so they are personal data too. The privacy page says so, and says that counts that have run out are erased the next time someone signs in; `login()` in `worker/account.js` does that, and `check-account.mjs` checks it. A daily clean-up on a timer would be tidier, but a timer is a Cloudflare setting (a Cron Trigger) and needs the owner's yes.
- **Two addresses, two sign-ins.** `tamaatlas.com` and `www.tamaatlas.com` both serve the site and neither redirects to the other. A browser treats them as two sites: saved progress and the sign-in are separate on each. An account brings the same progress to both.
- **Not there yet:** confirming an email address at sign-up (a mistyped address cannot get a reset link), changing the email of an account, and reset by email until the owner switches it on (section 9).

## 7. Design rules that came from the owner

**Fun zone must be easy to find.** Entry points: the highlighted Fun tab, `funStrip()` (banner under the home hero, with today's puzzle and five buttons, the first of which is the Zoom Arcade), `funPromo()` (foot of every other page), and the footer link. A dot on the tab (`.nav-dot`) shows until the Fun zone is opened that day (`arcade.seen`).

**Less text, more icons.** A friend of the owner said there was too much to read.

- One short line under a page title: `intro(label, title, line, icon)`.
- Rules and tips: `facts([[icon, html], …])`; add `'chips'` for pill shapes.
- Steps: `<ol class="steps">`, three or four words plus one small line each.
- Anything longer: `more('Label', html)`, closed until tapped. Do not delete facts; fold them.
- Do not add paragraphs to pages. Measure with sentence words per page if in doubt (main pages went from 969 to 653 on Dec 5).

**Icons.** One sprite at the top of `dist/index.html` (`<symbol id="i-name">`, 24 × 24 line art, drawn for this site). In scripts use `ic('name')`. Buttons made with `action()` get an icon from `ACTION_ICONS` in `app.js`. Names: growth, food, play, egg, star, compare, faces, search, clock, moon, sun, sunrise, sunset, heart, alert, planet, gift, book, trophy, flame, help, cards, flag, ufo, image, share, info, arrow, check, list, swap, tag, pin, sparkle, dice, target, smile, drop, calendar, chart, bulb, pencil, sound, key, scope (a microscope), bag, cone, hat, glasses, ribbon, slide, ball. That is 52. `tools/check-codes.mjs` fails if a type on the Codes page names an icon that is missing.

**Navigation** is in `dist/ui.css`. Eight tabs: Growth, Food, Play, My Tama, Compare, Characters, Codes, Fun. Fun stays last and highlighted. The tabs' natural width decides three layouts, so measure again if a tab is added or a label changes:

- 1,161 px and wider: one row (logo, tabs, Search). Up to 1,269 px the tabs use tighter spacing.
- 821 to 1,160 px: logo and Search on a first row, the tabs on a second. The first row scrolls away and the tab row sticks: `.masthead { top: -56px }` equals the first row's height, so change them together.
- 820 px and narrower: icons above small labels, like an app's tab bar (`top: -52px`). Labels shrink again at 374 and 350 px so that eight still fit at 320.

**Dark mode.**

- `dist/dark.css` is made by `tools/build-dark.mjs` from the light stylesheets. Never edit it by hand. Write light colours; each gets a dark twin.
- A rule starting with `html[data-theme="dark"]` is a hand-written exception; its colours are used as written.
- Class `lit` means "same in both themes", with everything inside: the home banner, Flags and UFO scenes, drawn eggs, planet globe, Tama clock dot. If a script rewrites an element's `className`, it must keep `lit`.
- A colour set from a script must go through `toneVars('tile', hex)` so it gets its dark twin.
- Pictures are never filtered, so sprites keep true colours. Printing uses the light look.

**No giveaways in games.** Nothing may single out one answer before the player chooses: no hover or focus colours on secret choices, and never put keyboard focus on an answer when a question starts (focus the group instead). Hover styles on answer buttons are limited to real pointers. `tools/check-ufo.py` guards the UFO game.

**Zoom Arcade** (`dist/zoom.js`, `dist/zoom.css`). The owner asked for more visuals and action games with little reading, all tied to Tamagotchi.

- The device's zoom dial has four levels; each is one game. Ids: `zoom` (the dial menu), `blast` (Space), `scoop` (Field), `feed` (Tama), `guard` (Cell). Rows in `GAMES` in `arcade.js` give titles, search words and links; `zoom` is left out of the tile grid and the game count because it is the menu.
- Everything is one pixel screen (150 × 220, drawn on a canvas and scaled up). The art is original and drawn in code: letter-grid sprites and shapes. **No Bandai artwork and no named characters inside the arcade**; keep it that way. The creatures are plain cat-like, rabbit-like and lizard-like shapes.
- All of `zoom.js` sits inside `zoomArcade`, so its short names (`R`, `S`, `P`, `text`, `tone`) cannot clash with the site's. Outside it there is only `zoomArcade.open(id)`, `.stat(id)`, `.art(id)`, `.stars()` and `.debug` (for the test robot), plus the `<zoom-pic>` element that paints tile pictures.
- Each game is one object (`Space`, `Field`, `Feed`, `Guard`) with `init`, `update(dt)`, `draw`, pointer handlers, three star scores and a `fact` for the score card. Balance numbers are in each game's `update`.
- The games open in the site's sheet. `dialog:has(.za)` makes that sheet narrower and taller; `fit()` sizes the screen to it. The screen has class `lit`. Invisible named buttons (`.za-hit`) sit over the drawn controls for keyboards and screen readers.
- A fact on a score card must come from the guide. A game's own rules (six dark poops end a round, hearts, star scores) are not device facts and must not be worded as facts.
- The games are linked as on the device: poop scooped in Poop Scoop is biofuel for the next Blast-off (`arcade.zoom.fuel`); dark poop gives none.
- The art is built on first use (`wake()`), so pages without the arcade pay almost nothing at load. Keep new start-up work inside `wake()`.
- The file is laid out with `prettier --single-quote --print-width 180`. Sprite grids are marked `// prettier-ignore`.
- Removing one game is not a one-line change: the dial has four fixed positions (`PLAYS`, `LV_NAMES`, `SCENES`, `markerPos`, the `l0` to `l3` buttons) besides its rows in `GAMES` and the tile cases in `arcade.js`.

**Codes page** (`dist/codes.js`, `dist/codes-data.js`, `dist/codes.css`). The owner asked for the codes on two Tamagotchi Center pages as a new category.

- The lists are `LAB_CODES` (`[character id, code]`) and `SHOP_CODES` (`[code, name, price, type, options]`) in `codes-data.js`; the comments there explain each part. Run `node tools/check-codes.mjs` after any change.
- **`SHOP_CODES` is empty on purpose** (section 10, item 1). Everything for it is built and was tested with all 125 codes: the Shop tab, filters, cards, prices, search results and source credit all appear by themselves when the list has rows, and `#codes` then opens the Shop tab first.
- A code is drawn on eight tiles, four and four. Number tiles are tinted and the page says that no code uses the letter O or I, because a 0 and a 1 are the usual typing mistakes. The tiles use the body font: the title font's Q looks like an underlined O. If a future Lab code does contain I or O, the checker stops and the sentence on the page must change.
- Lab cards take their fields and planets from the growth charts (`groups` in `app.js`), not from the code list, so they always agree with the rest of the guide. The first home decides the group; other homes follow a plus sign.
- Shop items have no pictures in the guide. A card shows the icon of its type. To add real pictures, put PNG files in `dist/art/shop/` and name each in its row with `img`; the card then uses the picture. Do not link to another site's picture files.
- Ticks are saved under `paradise-codes-v1`. Typing in the search box redraws only the list (`paintCodes()`), so the box keeps its place; the address carries the search.
- Words on the page follow the less-text rule: one line under the title, three facts, and everything longer under "About Lab codes". The page says plainly that this is a community list and that the guide has not tried the codes on a device. Keep that.

**Accuracy.** Every fact should trace to a source already credited in the guide (Bandai pages, the Neo_Mametchi and Cyanic chart sheets in `dist/art/`, and named community sites). Where sources disagree, the guide says so in a note. Mark community-reported numbers as such.

## 8. Lessons from this round (avoid repeating)

- Scripts share one global scope. A new helper named `tone` clashed with a local variable and broke two pages; the site check caught it. Give helpers distinctive names and run `check-site.py` after every scripted edit.
- A game id becomes the CSS class `art-<id>`. The id `card` collided with an existing `.art-card`; it is `mycard` now.
- Old patched-over CSS is worth replacing, not patching again. The top bar was rebuilt in `ui.css` and the old rules deleted.
- A hover or focus highlight that seems harmless can read as a hint in a guessing game (the UFO report).
- After a deploy, the fetch cache can show the previous version for 15 minutes.
- A cloud session can push to a branch but cannot delete one (the push is refused with 403). If work has to wait for the owner's yes on a side branch, the owner deletes that branch afterwards on GitHub's Branches page.
- A `<dialog>` has a built-in `max-width` of about 100% minus 38 px. A sheet that should be wider on phones needs `max-width` set as well as `width`.
- The sheet's `close` event arrives late. A link such as `#fun/blast` closes the sheet and opens a game at once, and the old `close` event then fires on the new game. A close handler must check `sheet.open` first (see the end of `zoom.js`).
- A test robot with perfect aim never loses, which looks like a round that never ends. Give robots human speed.
- A tap that was meant for the game can land on a button that has just appeared (the score card), and a tap beside the sheet closes it. The arcade ignores both for a moment or during a round.
- A name on someone else's list is not always the guide's name for that character. Tamagotchi Center's Lab sticker list writes "Potsunentchi" for the Tropics one, which the guide (and Bandai's character list) calls Tropical Potsunentchi; the plain name would have put the code on the Land adult. Compare the picture and the place as well as the name.
- A new tab changes the top bar at every width. The eighth tab made the tabs run over the logo and the Search button between 941 and about 1,200 px, and made the page scroll sideways near 768 px, until the breakpoints moved. `check-site.py` only looks at 320, 390 and 1,280 px, so it did not see this; measure the widths in between.
- The web fetch tool returns words, not picture files, and the shell cannot reach outside sites, so pictures cannot be copied from another site in a cloud session. The owner would have to supply them.

## 9. Cloudflare setup

- Account ID `6bff2ec6837a9e951def86df4290a862`, Free plan. Workers subdomain `eran-barak`.
- **One Worker: `tama-atlas`.** Mostly static assets from `dist/`. `worker/index.js` answers only `/api/*` (`run_worker_first`): device sync itself, and accounts through `worker/account.js`.
- **Accounts:** D1 database `tama-atlas-accounts` (id `aad14a8e-04dc-4b7f-be08-87db8b1f95b7`, binding `DB`, created Dec 6 with the owner's yes). Tables are in `worker/schema.sql` (`users`, `sessions`, `saves`, `resets`, `limits`); a change to the tables has to be applied to the live database by hand. It holds visitors' email addresses: treat it as personal data, never copy rows into the repository, a log or a chat.
- **Free-plan ceilings to know about.** The accounts database may write 100,000 rows and read 5 million rows a day on the free plan [Cloudflare's D1 pricing page, read Dec 6]. A sign-in try writes a few rows and a save one or two. The Worker itself has a daily request allowance on the free plan as well (100,000 a day as far as the assistant remembers; not re-read, so check before relying on it); only `/api/*` runs the Worker, the pages are static files. Past a ceiling the account server answers with errors until the allowance starts again the next day; the guide itself keeps working and nothing saved on devices is lost. Normal traffic is nowhere near this; a flood of requests could reach it.
- **Password-reset email is prepared but OFF.** It uses Cloudflare Email Service (`env.EMAIL.send`). Sending to any address needs the Workers Paid plan and the domain onboarded for sending (dashboard: Compute > Email Service > Email Sending > Onboard Domain, which adds DNS records). Both are the owner's to do. Then remove the two `#` marks in front of `[[send_email]]` in `wrangler.toml` and publish. Until then `/api/account/me` reports `reset: false` and the Forgot password screen says it is not switched on.
- **Device sync:** KV namespace `tama-atlas-sync` (id `8fb8ddc7d5114427989a2eafc275ad40`, binding `SYNC`). `POST /api/sync` stores a backup under an 8-character code for 24 hours; `POST /api/sync/claim` returns it once and deletes it. Limits: 300 KB per request, 20 keys, 100 KB per value, keys must match `paradise-…`. Free-plan KV allows about 1,000 writes a day. There is no per-visitor rate limit yet.
- `wrangler.toml`: Worker `tama-atlas`, script `worker/index.js`, KV binding `SYNC`, assets from `./dist`, `404.html` for missing pages, `workers_dev = true`, and two **custom domains**: `tamaatlas.com` and `www.tamaatlas.com`. Do not add route patterns for these hostnames; they would conflict.
- Backup address <https://tama-atlas.eran-barak.workers.dev> loads for the owner, but a Cloudflare Access app covers that hostname, so ordinary visitors may get a login page. Treat it as owner-only. [Cloudflare]
- DNS for `tamaatlas.com`: two proxied `AAAA … 100::` records (apex and www), the normal Worker custom-domain placeholders. Do not change them. No MX, SPF, DMARC or CAA. [Cloudflare]
- Zone settings: SSL Full, Always Use HTTPS on, minimum TLS 1.2, HSTS 6 months with includeSubDomains (no preload), 0-RTT on, Early Hints on. [Cloudflare]
- Rulesets on the zone: a Dynamic Redirect ruleset and a rate-limit ruleset. **Their rule bodies are [Unknown]**; the audit token could not read them. An earlier redirect loop is fixed.
- The account has a second zone that is the owner's personal email domain. It is not part of this project; leave it alone.
- Cloudflare's own Git build was disconnected on Dec 5 UTC; only the GitHub workflow deploys. [Verified]
- The repository uses Git's SHA-256 object format. A plain `git clone` works; `actions/checkout@v4` does not, so the workflow clones by hand.

**Token rules**

- The GitHub repository secret `CLOUDFLARE_API_TOKEN` holds a working token. See section 4 for what a healthy deploy log looks like.
- Never ask the owner to paste a token into chat. Never put one in the repository, a file or a log. Tokens go only into GitHub's repository-secret box. If a token is ever shown in a screenshot or message, do not use or repeat it; ask the owner to replace it.
- The Cloudflare account's token list holds "Cloudflare Resource Tagging System", which belongs to Cloudflare. Do not delete it.
- The repository is public. Keep the owner's email address, user IDs and personal-domain details out of it.

## 10. Open items, in order

0. **Simulator graphics: the site does not carry the device graphics.** The simulators are live with guide graphics, and with device graphics for anyone who loads the sprite zip themselves. On Dec 6 the owner was asked whether the site should carry the device graphics for every visitor and said yes. It was not done: the assistant that built the simulators had been wrong to offer it. Putting the extracted sprite set (5,926 PNGs) on the site means publishing Bandai's device artwork for anyone to download, which is a different step from the screenshots and portraits the guide already credits, and the assistant does not do that. An assistant picking this up should not do it either. What can be done instead: keep making guide graphics richer with pictures of our own. Still not tried by anyone: loading the zip in Safari on an iPhone (a 108 MB file, now read in runs of up to 4 MB; it needs `DecompressionStream` only if the zip is compressed, and this one is not).
0a. **Accounts: three things are the owner's.** (1) *Reset by email is off.* To switch it on the owner needs the Workers Paid plan and to onboard tamaatlas.com for sending in the Cloudflare dashboard (section 9); then uncomment `[[send_email]]` in `wrangler.toml` and publish, and try a reset on the live site. (2) *The privacy page names no contact.* A privacy notice normally says who runs the site and how to reach them. The owner's address must not go in this public repository without their say-so; ask what contact to show (an address at the domain, or a form) and add it to the `privacy` view in `dist/account.js`. (3) *Whether to confirm email addresses at sign-up*, once email is on. Also still open: nobody has created an account on the live site in a real browser. The `live-check` job (section 4) proves the server side on the real database after every publish, and the screens are tested on the test copy in Chromium, but the two have not met on the live site, and Safari on an iPhone is untried; the owner was asked to try a sign-up there.
1. **Shop codes: waiting for the owner's decision.** The owner asked for all the codes on Tamagotchi Center's shop-code page (125) and Lab sticker page (39). The Lab codes are live. The shop codes are not, because Bandai's own news posts about shop codes (the Tamagotchi Party posts, for example `tamagotchi-official.com/gb/news/01_1085`) say "Do not share Shop Codes on social media or elsewhere." Tamagotchi Center and other fan sites list them anyway. The owner was told this and asked whether to add them; act on their answer.
   - If yes: fill `SHOP_CODES` in `dist/codes-data.js`, run `node tools/check-codes.mjs`, `node tools/build-offline.mjs` and `python3 tools/check-site.py`, and publish. Nothing else needs changing. Then add the shop routes to `ROUTES` in `tools/check-site.py` (`codes/shop`, `codes/shop/deco`).
   - The 125 codes were read three times and compared with a second list on December 5 in the chat that built the page. They were kept out of this public repository on purpose. If that chat's files are gone, read the page again one section at a time (the fetch tool will not copy the whole page at once), read it a second time, and compare the two readings before using them. Notes for that: seven sections have codes (Planet Accessory, Planet Glasses, Planet Hat, Large Outside Toy, Small Outside Toy, Food, Snack); most items on the page have no code; three codes appear twice with two looks (Book, Academic Cap, Gummies) and Book is a small toy under one and a planet accessory under the other; there are two different Soft Serves; the page's "Wave" labels are not explained there, so do not turn them into shell names.
   - If no: nothing to do. The Shop tab stays hidden while the list is empty.
2. **Wait for the owner's phone check.** They were asked to look at the latest version in Safari: the dark mode rebuild, the sticky tab bar, the UFO fix, "Share picture" on the My Tama card, the Zoom Arcade (touch play, the dial, sound), and now the Codes page and the eight-tab top bar (on a phone and on a tablet held both ways). No report yet. Fix whatever they find first.
3. **Design choices they may want reversed** (they were told): the Fun banner sits above the My Tama card on the home page; the Fun tab is the last tab; the new category is called "Codes" and sits just before Fun; "Arcade" took the Mystery egg's place among the five buttons in the home banner (the egg is still on the Fun page). The Zoom Arcade itself is not in doubt: the owner saw a picture of it on the site and a playable preview, and said yes to publishing all four games. They were told that leaving a game out later means reworking the dial (section 7).
4. **More text trimming, if they ask.** Left alone on purpose: the 34 Quick answers, the Sources and credits sheet, the Care thresholds sheet, model detail sheets. `404.html` is plain and light-only.
5. **Access app** on the workers.dev hostname: remove it only if the backup link should be public. Needs the owner's yes.
6. **Optional anti-spoofing DNS** for tamaatlas.com, since it sends no mail: `TXT @ "v=spf1 -all"` and `TXT _dmarc "v=DMARC1; p=reject;"`. Needs the owner's yes.
7. **Device sync has no rate limit.** Fine at current traffic; add one if sync codes get abused.
8. **Pictures for shop items**, if the shop codes go live and the owner wants them: see the Codes page notes in section 7.
9. `tools/check-links.mjs` has never run with full internet access. Notifications and add-to-home-screen are untested on a real phone.

## 11. Known gaps in the data

Checked December 5, 2026: all 198 names match Bandai's list; charts, food tables, Flags, UFO and Matching patterns, Lab ranks, souvenirs and sleep windows match the chart sheets; release dates and prices match Bandai; planet levels and unlocks match the Tamagotchi Wiki. Details and the two disputed Tamagotchi Planet notes are in `CHANGES.md`.

Still unpublished anywhere that could be found:

- Hunger and Happy drain rates for Tropical, Ice and Neon-only characters.
- Full level-by-level unlock lists for Orange, White and Neon (the level ladder shows only confirmed unlocks).
- An English release date for My Lab (the guide lists the Japanese one, November 7, 2026).
- Which shells each Lab code works on. Bandai only says that characters added with Jade Forest cannot be scanned on Pink Land, Blue Water or Purple Sky; the page repeats that and claims nothing more.
- Whether the codes work at all: they are a community list and no agent can try one on a device. A report from the owner or a visitor that a code fails is worth acting on.
- The Tamagotchi Wiki lists Jade Forest's third field as Sky; Bandai's FAQ says Land then Water. The guide follows Bandai.

## 12. Do not break

- `dist/dark.css` and the lists in `dist/sw.js` are generated. Run `node tools/build-offline.mjs`.
- Browser-storage keys starting with `paradise-`, and the IndexedDB database `tama-atlas-sprites` (a visitor's loaded sprite pack).
- Accounts: the browser stretching in `dist/account.js` (`ROUNDS`, the salt text, the NFKC step) and the hashing in `worker/account.js`. Changing either locks every existing account out. `check-account.py` works the recipe out separately in Python and fails if the browser sends anything else; if that check fails, fix the page, never the check. The cookie name `ta_s`. The rule that newer progress from another device is never written into a running page (see the top of `account.js`).
- No extracted firmware sprites in the repository (section 10, item 0). No hand-drawn copies of them either: guide graphics stay simple shapes of our own.
- The unofficial-fan-site notice and source credits. The guide uses Bandai's names and artwork and credited community charts.
- The DNS records and custom domains in section 9.

## 13. What happened, by commit

- `8367684`, `ab38a5d`, `2a69a2e` (Dec 4, late): the goal card shows the adult actually coming; care mistakes and full Hunger and Happy refills cap at six.
- `a6bbf34` (Dec 5, all times US Eastern): silhouette quiz, sticker book with badges, Tama of the day, growth strips.
- `f7038a9`: Fun zone (daily puzzle, memory, trivia, Flags and UFO practice, egg), evolution celebration, diary, planet tracker, Tama clock; second data check.
- `f8d1323`: dark mode rebuilt as a generated stylesheet with true sprite colours.
- `0be6851`: Which Tama are you?, My Tama card picture, hidden parade (tap the logo five times).
- `04ad4a9`: UFO shuffle giveaway fixed; no game starts with an answer focused.
- `79e8796`: Fun tab, home banner and page promos; 43 icons; icon navigation that sticks on phones; text cut by about a third.
- `0f92fd7`: Zoom Arcade: four action games on one pixel screen (Biofuel Blast-off, Poop Scoop, Feed and Grow, Germ Guard), opened by a zoom dial; tile pictures; the Arcade star trophy; `tools/check-zoom.py`.
- `6d4fc10`: Codes page with the 39 Lab codes (search, ticks, a character's code on its own sheet, guide search and a Quick answer); the Shop tab built but left empty for the owner's decision; the top bar reworked for eight tabs; nine icons; `tools/check-codes.mjs`.
- This round (Dec 6): shell simulators for the seven shells and My Lab (`sim-*.js`, `sim.css`), with all 22 minigames, the sprite-pack loader, `tools/check-sim.py`, `tools/check-sim-rules.mjs` and `tools/sim-data/`; a Simulator button took Growth trivia's place among the five buttons in the home banner; the Caretaker trophy. See `CHANGES.md`.
- Zoom Arcade second pass (Dec 6): bonuses, power-ups, new germ kinds, fever, a broom, livelier scenery in all four games (`CHANGES.md` has the list). The star thresholds were left alone on purpose: raising them would take stars away from players. `tools/check-zoom.py`: the Feed robot now steps out from under wrong food, and the check taps the arcade's own card now that the simulator card shares its style.
- Later the same day: simulator touches (strolling Tama, drifting cells, field moods, a first-time hint, Neon's Egg Hunt sprites), three new kinds of trivia question, stars on a finished Memory match board.
- After that: a Missions list that fits the screen (`MISSION_SHORT` in `sim.js`), a short buzz on the on-screen buttons, Lab mode pictures in guide graphics.
- Second round on the simulators (Dec 6, early morning): the double farewell after the Grim Gotchi fixed; buttons answer on touch; painted scenery for all nine fields; sweep and cooking scenes; the squat notice; shooting stars and two calendar touches in Space view; list labels that fit; My Lab's painted rooms (`paintRoom`); the pack loader reads the zip in runs (`importZip` in `sim-art.js`; if you change it, load the real zip into a fresh browser profile and compare every stored sprite with the file in the zip); `tools/check-sim-random.py`.
- Dec 6, later: optional accounts (email and password, an age box, saved progress on every device). See "Accounts" in section 6.
- Dec 6, after the accounts went live: the `live-check` job and `tools/check-live.mjs` (the cloud session had no way to try a sign-up on the live site, and the first answer from `/api/account/me` proved less than it seemed); the privacy page now says that tries are counted with the internet address; known-answer checks for the password stretching.
- Dec 6, morning, next: helpers of the site's own in guide graphics (`helperBot`, `OUTFITS`, `HELPERS`), a mouse for the donut game and fluff for the dust game.
- Dec 6, morning, at the owner's request after that: artwork of the site's own for every minigame in guide graphics (`GAME_ART`), and Growth trivia made to fit phones. The trivia overflow had been there a while: `check-site.py` opens trivia with one random question, so it only failed now and then (one run in three or four). If that check reports `sheet overflow` for a game with random content, run it several times and keep the output; do not take one passing run as the answer.
- Dec 6, morning: the owner said yes to the site carrying the device graphics; it was not done and will not be (section 10, item 0). The copying tool written for it was removed. A lesson from it: a rule in `sim-core.js` that posts a note (`death`, `evolve`) and a screen in `sim.js` that shows the same thing at once will show it twice unless the screen removes the note.

Earlier work (Dec 4): device sync, the www domain, My Lab Tama Search, the move to automatic publishing. See `CHANGES.md`.
