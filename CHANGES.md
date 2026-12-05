# Changes to the original guide

## New files in `dist/`

- `fun.js`, `fun.css`: Tama of the day, the Who’s that Tama? quiz, the sticker book with badges, and the growth strip.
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

- **Who’s that Tama?** A silhouette quiz (home page and Characters): guess the adult from four names, with hints, streaks, a saved best streak, a reveal animation and the character's growth path. Choose all models or one model. Recolored twins (Mametchi and Tropical Mametchi, for example) never appear as answers together.
- **Sticker book and badges** (Characters → Sticker book): every collectible adult as a sticker, grouped by field, silhouetted until marked as raised, with per-field progress. Eight badges (First adult, Tama family, Field master, Globetrotter, Secret keeper, Gene scientist, Halfway there, Completionist), and a pop-up when one is earned.
- **Tama of the day** on the home page, the same for everyone on a given date, with its route.
- **Growth strip** (Babymarutchi → Kid → Young → adult sprites) on every character page and in quiz answers.
- Long names on character cards break before "tchi" (Babymaru-tchi) instead of mid-word.
- Three new Quick answers from Bandai's FAQ and the six-mistake cap: how many care mistakes count, breeding with My Lab Tamas, and Deco items. Care thresholds now say the counts stop at six.
- **Counts stop at six:** care mistakes, full Hunger refills and full Happy refills top out at six in My Tama and the adult predictor, as on the device. The last care row now reads "6 mistakes".
- **Goal card shows the current adult during Young** whenever the counts point to a different adult than the goal (not enough refills yet, too many, or too few mistakes), with what is still needed.
- **My Tama goal card follows your care:** once care mistakes (or a different Young) put the goal out of reach, the card switches to the adult the Tama will actually become, with its portrait, and says why. Lowering the count brings the goal back. Checked for every adult on every model at 0–7 care mistakes.
- **Move data with a code** (My Tama → Back up or move my data): one device gets an 8-character code, another device enters it within 24 hours and receives the tracker, collection, favourites and settings. The copy is stored on Tama Atlas's own Cloudflare storage and deleted when claimed or after 24 hours. No accounts. Server code in `worker/index.js`.
- **My Lab Tama Search** (from the Special editions sheet, Quick answers, the gene-route sheet and character pages): for each of the eight My Lab fields, the Tamas each food can turn up, the rare-event Tama, and the 22 My Lab exclusives marked. Every character page that appears in Tama Search says where. Data from Neo_Mametchi's My Lab sheets (December 2026).
- **My Lab facts** in the Special editions sheet: Japanese release on November 7, 2026 at ¥9,900; Egg Hunt and Tama Search; Docking Simulator; what each handheld can exchange; when Special Food can arrive. Two new Quick answers.
- Gene-route steps now say that Special Food stops showing under Raising once the Tama is an adult.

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

December 5, 2026: rechecked against Bandai's English FAQ (battery, languages, field capacity, codes, My Lab), Bandai's Japanese Lab research notes 12 and 17 (sale days, shooting stars, the golden peach), TamaVault (care-mistake cap of six, sleep windows, Ice growth chart) and Neo_Mametchi's Ice and Tropics charts. No errors found.

December 4, 2026: the 22 My Lab exclusives on Neo_Mametchi's "Obtaining My Lab Exclusive Characters" sheet match the guide's gene list (8 Land, 3 Water, 3 Sky and 3 Forest on New Tamagotchi Planet; 2 on Cosmic; 3 on Tamagotchi Planet). The Tama Search sheets list every adult of each field's four Young families, which matches the growth charts.


The growth charts for all nine fields and planets, the Lab game ranks and rewards, and the space travel souvenirs were compared with the Neo_Mametchi sheets in `art/charts` and `art/play/reference`. No differences were found.
