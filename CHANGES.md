# Changes to the original guide

## New files in `dist/`

- `tracker.js`, `tracker.css`: the My Tama raising tracker, collection progress, Quick answers and the `/` search shortcut.
- `sw.js`, `manifest.webmanifest`, `art/icons/`: offline support and install-to-home-screen.

## Features added

- **My Tama** (`#tama`): track one Tama from egg to adult. Tap counters for care mistakes and full refills, a live "heading for" prediction, a goal with what it still needs, and a 15-minute cell and care-call timer. Saved in the browser.
- **Collection**: mark adults as raised, progress bar per model, "Not raised yet" filter, "Surprise me".
- **Quick answers**: 25 short answers, mostly from Bandai's FAQ, also found through guide search.
- **Offline**: pages work without a connection after the first visit.
- Attention needs (hunger and happy drain rates) on 52 adult pages.
- Health and sleep section in Care thresholds; linking and compatibility section on Compare.
- Dark mode, print styles, a "New here?" card, reduced-motion support.

- **Today row** on the home page: shop sale days (Bandai's schedule) and shooting-star nights.
- **Timer alerts**: optional sound and notification, and a countdown in the tab title.
- **Backup and restore** of tracker, collection and settings as one small file.
- **Publishing files**: `404.html`, `robots.txt`, `_headers`, a social preview image, and an unofficial-fan-site notice in Sources.
- Code and stylesheets reformatted so they can be read and edited. Behaviour is unchanged.

## Fixes

- Character filters and search placeholder no longer clip on phones.
- Top bar no longer overflows between 761 and 1400 px wide.
- Compare defaults to showing differences only.
- Double slash removed from the TAKEPARA & SHINAKO source link.
- Images load lazily.

## Maintenance notes

- After changing files run `node tools/build-offline.mjs`. It restamps `sw.js` so returning visitors get the update. See `README.md`.
- Browser storage keys: `paradise-my-tama-v1` (tracker), `paradise-raised-v1` (collection), `paradise-theme`, `paradise-start-dismissed`, `paradise-timer-alert`.

## Data checks

The growth charts for all nine fields and planets, the Lab game ranks and rewards, and the space travel souvenirs were compared with the Neo_Mametchi sheets in `art/charts` and `art/play/reference`. No differences were found.
