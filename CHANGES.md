# Changes to the original guide

## Closing a character no longer undoes the next page · December 12, 2026

On [Growth](https://tamaatlas.com/#growth), closing a character and going straight to another chart or page could land back on the old chart: closing took the character’s Back entry away a moment later, after the new address. The guide now keeps the address you chose. Found when the site check failed on a Claude Code cloud machine. [Details](HANDOFF.md#second-health-check-december-11)

## Fewer tabs and a shorter Fun page · December 12, 2026

The rest of the owner’s simpler-guide request (“Execute all”):

- **Top bar:** five sections and **More** instead of eight tabs: Growth, Food, My Tama, Characters, Fun and More. **More** opens a short list with Play & care, Compare the models and Codes, and is marked while one of those pages is open. Their addresses (`#play`, `#compare`, `#codes`) are unchanged.
- **Fun page:** **Trophies** is one line with the count (“0 of 12 earned”) that opens the list, and **Did you know?** follows it. The page is about 380 pixels shorter on the outer iPhone screen.
- **Wording:** the Codes and growth-chart pages were read for wording to cut. Their length comes from content (39 codes, the routes), and their lines are already short, so no wording changed.

## Choose how the Shell simulators list looks · December 11, 2026

The [Shell simulators](https://tamaatlas.com/#fun/sim) list now has **Layout** buttons over the cards. **Simple**, the default, is the plain list of photos, names and one line. **Field pictures** brings back the earlier look, each shell in front of its field’s picture, for visitors who prefer it. The guide remembers the choice in that browser. The site check still requires Simple first and plain, and now also tries Field pictures. Released with [PR #117](https://github.com/Eran-Barak/tama-atlas/pull/117). [The owner’s rule and the checks](HANDOFF.md#choose-your-model-stays-simple-december-11)

## Care marks drawn like the device’s · December 12, 2026

- **The three care marks look like the toy’s own**, wherever they appear: a blue tornado for a care mistake, a white rice ball with a pale blue band for a full Hunger refill, and a yellow sun with eight round rays for a full Happiness refill (it was a heart). They were a warning sign, a bowl and a heart. See them on the [Growth](https://tamaatlas.com/#growth/neon/cosmic/0/guided) and [Food](https://tamaatlas.com/#foods/pink/land/0) pages, the Care thresholds sheet and My Tama.
- **The same marks in the games.** The shell simulators’ Cell view, status page and Care history, and Germ Guard’s suns and rice balls, use the same drawings. A visitor’s sprite pack still shows its own.
- **Every visitor sees the same marks.** They are drawn into the page, so a phone can no longer keep an old copy of one of them (the owner’s phone showed a tornado and a rice ball beside the new heart).
- Live since December 11, 11:41 PM Eastern ([PR #108](https://github.com/Eran-Barak/tama-atlas/pull/108), `tama-atlas-b99a16168ff8`, 56 live checks).
- Drawn by hand for the guide on the device’s 16 × 16 grid; no Bandai sprites are used. [Details](HANDOFF.md#care-marks-drawn-like-the-devices-december-12)

## Zoom Arcade: the rocket keeps its shape · December 11, 2026

The owner sent an iPhone screenshot of Biofuel Blast-off and wrote that the spaceship smears as it moves up and down, that it was not like this before, and asked for it to keep its shape, then for any other useful improvements to the arcade. [Open Blast-off](https://tamaatlas.com/#fun/blast) · [Details and checks](HANDOFF.md#zoom-arcade-the-rocket-keeps-its-shape-december-11)

- **The rocket.** It is drawn whole and level whether it climbs, sinks or flies straight. Since December 8 its hull had been sheared a column at a time as it moved (“the rocket tips into turns”), which bent the porthole and fins into steps. The see-through glow and ring of dots behind its tail are gone too; the flame is solid pixels, a little longer once the rocket is fast or has a rainbow boost (which still colours it), and the exhaust puffs show where it has been. The pilot in the porthole stays in the porthole, and the Fun zone tile’s rocket matches.
- **Even pixels in all four games.** The game screen is drawn a whole number of times larger than its 150 × 220 pixels and shrunk smoothly to fit, so every pixel of the art is the same size. Enlarged straight to the phone’s 5.6 to 10.8 screen pixels per art pixel, rows came out one screen pixel taller or shorter depending on where a sprite stood, so moving rockets, food, germs and Tamas flickered in their outlines.
- **A screen that keeps its size.** The line under the screen keeps room for the longest thing the arcade writes there. On the outer screen the game screen used to shrink when a round ended and grow back on Again; now it stays at its largest from the dial to every game, pause and score card. The four games’ hints, the score line and the passport’s line were shortened to fit two lines on a phone with room to spare (the score and stars stay on the score card and the souvenir counts on the passport; screen readers still hear them).
- **Also:** closing the arcade gives back the memory its screen used, which Safari limits per page.

## Back closes a character opened on Growth · December 11, 2026

On [Growth](https://tamaatlas.com/#growth) and other pages, Back with a character open used to leave the page. Now Back closes the character and you stay where you were; Forward opens it again. [Details](HANDOFF.md#second-health-check-december-11)

## The privacy page names what Cloudflare adds for every visitor · December 11, 2026

While the day’s merges were checked on tamaatlas.com, every fresh browser received a cookie that the privacy page did not mention. Cloudflare, which hosts the site, adds a security script to its pages; the script can leave a cookie of Cloudflare’s own, `cf_clearance`, for every visitor, with or without an account. Cloudflare also counts page views and load times, without cookies. Since [PR #100](https://github.com/Eran-Barak/tama-atlas/pull/100) the privacy page calls the sign-in cookie the guide’s one cookie and has a short part, **Cloudflare security and analytics**. [Sources and settings](HANDOFF.md#operations-and-recovery)

## The Guide Search release is live · December 11, 2026

[PR #94](https://github.com/Eran-Barak/tama-atlas/pull/94) is live as `tama-atlas-6d6449c02a86`, and its deployment passed 56 live checks. On tamaatlas.com, Back then Forward on a character opened from Guide Search landed on the search 2 times in 10 before the release and 0 times in 15 after it. [The release in the handoff](HANDOFF.md#merges-checked-and-a-steadier-site-check-december-11)

## A shorter home page · December 12, 2026

The owner asked for a simpler guide and chose a shorter home page first. The My Tama card's six-number box on the [home page](https://tamaatlas.com/) is now one line: the card's name, a short line (“Six numbers to raise and share”, then the adults raised and badges once one is started) and an arrow to the [card's page](https://tamaatlas.com/#card), which still lists all six numbers with a button to raise each. On the outer iPhone screen the home page is about 320 pixels shorter, so the growth chart starts sooner.

## More Tamas shut their eyes to sleep · December 12, 2026

- **[Shell simulators](https://tamaatlas.com/#fun/sim)** (guide graphics): sleeping Tamas now shut their eyes, and idle ones blink, on 130 of the 198 character pictures, up from 108. Big eyes with a white or a shine (such as Mametchi’s, Lovelitchi’s and the owls’) now close too, with a gentle curve, and the shine no longer stays behind. Pictures whose eyes touch a beak or other lines, or are already shut, stay as they were.

## Zoom Arcade’s Space like the device’s Tama Space · December 12, 2026

- **[Zoom Arcade](https://tamaatlas.com/#fun/zoom)**: the Space menu, Biofuel Blast-off and the passport now share the shell simulators’ sky from [Bandai’s how-to page](https://tamagotchi-official.com/us/series/paradise/howto/) (TAMA SPACE and space-travel pictures, looked at again on December 12): deep navy crossed by a band of the Milky Way thick with fine star dust, rising from the lower left to the upper right, in place of the purple and teal nebula. The big stars are yellow and five-pointed; they dim to a small cross and flash pale at their brightest, and stay still with reduced motion. The band still scrolls round seamlessly in Blast-off. The same stars light the Cosmic field and the night sky. Scores, rules and controls are unchanged; the drawing is the guide’s own code.

## Simulators closer to the device’s screens · December 12, 2026

The owner asked for the simulators and Zoom Arcade to be reviewed and made as close as possible to the real Tamagotchi Paradise. Each change below was compared with the pictures of the device on [Bandai’s how-to page](https://tamagotchi-official.com/us/series/paradise/howto/). All drawings are the guide’s own code; no Bandai picture or firmware sprite was added. [Sources and checks](HANDOFF-gameplay.md#simulators-closer-to-the-devices-screens-december-12)

- **Tama Space** in every [shell simulator](https://tamaatlas.com/#fun/sim) (guide graphics): a deep navy sky crossed by a dotted Milky Way band, yellow five-pointed stars that twinkle, and a New Tamagotchi Planet with a face. It blinks, smiles while the dial turns or news shows, and frowns when a Tama has died. The title screen’s planet blinks too.
- **Sleep and blinks.** A sleeping Tama shuts its eyes, and an idle Tama blinks now and then, on 108 of the 198 character pictures. Pictures with large or shining eyes stay as they were.
- **Clean Poop.** The wall of water pushes any Tama in its way along in front of it, surprised, as in Bandai’s picture. Not with reduced motion.
- **Tama Cell.** The Tama’s own little cell in the middle is pink, as on the device, and paler while it is sick.
- **Naming screen.** The planet or galaxy naming screen shows five letters instead of seven, with more room between them, and the gold key widens to fit OK, so OK no longer runs into its neighbours. The hints sit higher, clear of the screen’s lower edge. The health check reported the crowding on Neon; every shell shares this screen. The touch check slides by the new spacing.

The Zoom Arcade was left alone in this round: another pull request was changing it at the time, and its space, planet face and stars already follow the same pictures.

## Memory match turns its cards over again, and Reset tracker asks first · December 11, 2026

- **[Memory match](https://tamaatlas.com/#fun/match)** works again. Since the My Tama card got its own page, a tapped card showed its name above the board but kept its back, so no pair could be found. A new quick check stops two scripts from using the same name.
- **[My Tama](https://tamaatlas.com/#tama)**: **Reset tracker** now asks before it forgets the tracked Tama.

[Details and what is still open](HANDOFF.md#second-health-check-december-11)

## The Shell simulators list is simple too · December 11, 2026

In the [Shell simulators](https://tamaatlas.com/#fun/sim) list, each shell and My Lab is now its photo, its name and one line on a plain card, the same as **Choose your model**, at the owner’s request. The field pictures behind the shells, the colour behind each photo and My Lab’s grid are gone. The line still says where a new shell starts or, for a started one, its level, its Tama and its saved field. Two cards across on phones and the inner screen held upright, four on the open inner screen. The site check now guards both lists. [The owner’s rule and the checks](HANDOFF.md#choose-your-model-stays-simple-december-11)

## Snacks named on each planet level, found by search · December 12, 2026

- **Planet levels** (My planets › All levels) now name the special snacks each level puts on sale on Pink, Blue, Purple and Jade, in place of “More special snacks”: for example Level 7 lists Cheerful Popcorn and Happy Pancakes. The names come from the Food page’s Special snacks list (Paradise Tools’ levels); Orange Tropics and White Glacier already named theirs.
- **Guide search** finds special snacks by name (try “pancake” or “juice”). Results for the six field shells show the selected shell’s shop stock and level. All-model search includes the full list. Neon results open its separate availability notes, including the two snacks obtained by item exchange.
- **Special snacks list:** a shell that doesn’t sell a snack now shows an outlined “not sold” tag, so it no longer looks like a level on sale when it is the visitor’s own shell.

The site check covers all three.

## Back and Forward on a character from Guide Search · December 11, 2026

The owner asked on December 11 for everything merged that day to be checked and any failure fixed. Every merge since the history rewrite was backed up and published, and passed its live checks; tamaatlas.com serves the files `main` holds. The full test suite failed now and then in one part, the site check, for two reasons. [Details and checks](HANDOFF.md#merges-checked-and-a-steadier-site-check-december-11)

- **On the site.** Back from a character opened from [Guide Search](https://tamaatlas.com/#search/all/tchi), then straight Forward, could land back on the search instead of the character when the phone was slow: the sheet that Back closed reported closing a moment later, after Forward, and the guide took that for the visitor closing the character. A sheet closed by Back, Forward or a link now only puts focus back. Closing a character by hand still returns to its search result.
- **In the check.** Two addresses set one straight after the other could both arrive before the guide read the first, so the guide never changed shell and Mametchi opened on the previous step’s Neon route. The check now waits for each chart to show (`open_chart`).

## The ten-planet Zoom Arcade release is live (notes only) · December 11, 2026

Nothing changes on the site. The handoff now records that [PR #93](https://github.com/Eran-Barak/tama-atlas/pull/93) is live: its squash merge `eb5da92`, the deployment and its 56 live checks, the site version `tama-atlas-efe43bcdfc2e`, the two recovery IDs, and what was tried on tamaatlas.com in Chromium after the release. [The release in the handoff](HANDOFF.md#current-release)

## Zoom Arcade across all ten travel planets and nine habitats, plus visual raising recipes · December 11, 2026

Building on the device-screen arcade release ([PR #84](https://github.com/Eran-Barak/tama-atlas/pull/84)), [Zoom Arcade](https://tamaatlas.com/#fun/zoom) now follows the active shell across all ten travel planets and all nine habitats, and character growth sheets replace prose instructions with visual icon recipe strips. [Details and checks](HANDOFF-gameplay.md#zoom-arcade-ten-travel-planets-nine-habitats-and-souvenir-passport-december-11)

- **All ten travel planets and a 20-souvenir Travel Passport.** **Biofuel Blast-off** now flies each shell’s seven-planet route from `TRAVEL_LEVELS` — Classic (`Sweet` through `Music`), Jade (`Ice Planet` at slot 5), and Tropics / Glacier (`Monster`, `Ice` and `Angel` at slots 4–6) — with custom procedural planet art, twenty bespoke pixel-art souvenir icons on postcards and in the persistent **Travel Passport** (`arcade.zoom.gifts`, 20-bit bitmask), a shell-route switcher pill inside the passport, up to twelve shining **Tama Stars** across Tama Space, a next-planet approach radar, **Shooting Star Wish Rings** (`+25` score, `+8` fuel, rainbow exhaust), an animated porthole pilot, and a **Max-Fuel Launch Shield** when lifting off with a full tank (`≥ 95` biofuel).
- **Interactive Habitat Switcher, Outside Toys and nine-habitat food lines.** On the **Field** and **Tama** dial levels, a tappable habitat badge switches between the active shell’s environments in place. Every habitat brings its own sky, horizon landmarks, ambient weather, and **Outside Toys** (wooden A-frame tyre swing and trampoline on Land, swim ring and aquarium pot on Water, turning Ferris wheel and balloons on Sky, arched crimson bridge, golden gong and bamboo steamer on Jade Forest, flamingo float and shaved ice on Tropical, snowman and curling stone on Ice, hovering mini UFO and neon star stage on Cosmic). **Feed and Grow** and **Tama** view serve each habitat’s three verified food-cell families and announce the matching Young evolution, plus a **Chef’s Cooked Meal** cloche bonus (`+2` cell points, `+25` score) during active streaks.
- **Shirotama helper, illness-ring tethers, harmonies and score-card stats.** **Poop Scoop** brings a **Shirotama** helper pushing the Clean Poop wiper and cheering on streaks, a four-pip decay warning halo, and live combo callouts. **Germ Guard** adds dotted tether arcs and a live remaining-germ counter on five-germ **Illness Rings**, an antibody combo aura, and glowing **5 Suns + 5 Rice** progress. Score cards highlight each round’s feat and show the raised Young form cheering, backed by two-voice chiptune harmonies.
- **Visual character recipes and arcade practice polish.** Character route sheets show compact icon recipe cards (`Baby → Kid → Young`) instead of multi-sentence paragraphs, each five-point meal sum ends in its food cell’s picture, and **Mystery Tama**, **Flags** and **3 UFOs** gain richer stage animations and clue visuals.

## Choose your model stays simple · December 11, 2026

Nothing changes for visitors. The owner chose the simple **Choose your model** sheet, each shell’s photo, name and starting field on a plain card, over a look with each field’s landscape behind the shell, which they found cluttered, and asked that no AI agent bring that look back. The rule is now written in the handoff, in the Copilot, ChatGPT, Gemini and Cowork instructions and beside the sheet’s code, and the site check fails if field landscapes, background pictures, colours per shell or extra lines are added to the sheet. [The owner’s rule and the check](HANDOFF.md#choose-your-model-stays-simple-december-11)

## The My Tama card release is live; its level box opens in full · December 11, 2026

The [My Tama card](https://tamaatlas.com/#card) page and the home page band are live through [PR #88](https://github.com/Eran-Barak/tama-atlas/pull/88), and the handoff records the release. One fix from the check on tamaatlas.com: **Planet level › Update** on the home page now jumps straight to the level box with its **−** and **+** in view. In Safari’s engine on the outer screen, the smooth scroll had stopped short with the buttons below the screen. [Release and checks](HANDOFF.md#current-release)

## Special snacks list on the Food page · December 11, 2026

The [Food page](https://tamaatlas.com/#foods) has a **Special snacks** button. It opens a list of the 20 special snacks sold in the Lab shop, each with its price, Happy, effect and the planet level it goes on sale on Pink, Blue and Purple, on Jade, and on Orange and White, with the visitor's shell highlighted. Where the Japanese Paradise Complete Guide and Paradise Tools describe an effect differently (Love-Love Ice Cream, Random Jelly, Happy Pancakes, Large Soft Serve), the line gives both. The Golden Peach and Neon Planets each get a note, and shop-code snacks are left out. Sources: [GMMan’s item list](https://github.com/GMMan/tama-paradise-items-list) for prices, the [Paradise Complete Guide’s snack list](https://tamapara-wiki.com/おやつリスト/) for Happy and effects, and [Paradise Tools](https://tools.bbamorachi.us/guide) for levels, all read December 11. The site check opens the list for Orange Tropics and follows it to Care thresholds and back.

## The My Tama card has its own page, and its numbers are on the home page · December 11, 2026

The owner asked on December 11 for the card to leave the Fun zone’s games (it is neither the arcade nor the simulators), for every number on it to be easy to follow and raise before sharing, and for the games and steps that raise them to be reachable from the home page, so that new visitors work on those numbers early. [Details and checks](HANDOFF.md#the-my-tama-card-has-its-own-page-december-11)

- **Its own page.** [My Tama card](https://tamaatlas.com/#card) shows the picture with **Share picture** and **Save picture**, and under **Raise your numbers** one box for each of its six numbers: what counts, where it stands now (the next badge, today’s puzzle and the current streak, the Tama being tracked, the next planet goal) and a button that goes straight to what raises it. The planet level can be copied from the device there. It says why the big portrait and the row along the bottom show those Tamas. The Fun zone lists games only and links to the card; `#fun/mycard` still opens it.
- **On the home page.** Under the Fun zone and My Tama cards, a **My Tama card** band shows the six numbers. Each opens what raises it: the sticker book, its badges, My Tama, today’s Mystery Tama, Who’s that Tama? and the card’s planet level box. The numbers are fresh when a game or the sticker book closes.
- **Also:** links from My Tama, the Fun zone and the footer; search finds the card under **Your progress**; a Quick answer explains the six numbers. Nothing new is stored: the numbers come from the saves the guide already keeps and syncs.

## The My planets release is live (notes only) · December 11, 2026

Nothing changes on the site. The handoff now says that [PR #77](https://github.com/Eran-Barak/tama-atlas/pull/77) is live: its merge commit under its new ID, the deployment and its 56 live checks, the site version `tama-atlas-d989143d110c`, the two recovery IDs, and what was tried on tamaatlas.com in Chromium and WebKit after the release. [The release in the handoff](HANDOFF.md#my-planets-one-shell-at-a-time-december-11)

## Zoom Arcade like the device’s own screens · December 11, 2026

A review of every arcade screen against the captures of the device on [Bandai’s how-to page](https://tamagotchi-official.com/us/series/paradise/howto/) and the manual. Every drawing is still code in `dist/zoom.js`; no picture file was added. [Open the arcade](https://tamaatlas.com/#fun/zoom) · [Sources and checks](HANDOFF-gameplay.md#zoom-arcade-like-the-devices-own-screens-december-11)

- **The zoom.** Turning the dial dives as the device does: the view swells into big pixels and washes out, then the next view rushes in behind white speed lines. From the field to a Tama it rings the Tama and cuts to it; into the body it goes through the Tama’s yawning mouth, washes pink and arrives in a crowd of cells. The zoom gauge rises from behind Play, and no longer covers the Tamas.
- **Tama view.** The Tama eats a meal from each Land food line from a glass tray, in three bites with puffed cheeks, over brighter grass. It was a mat with three foods circling above.
- **Feed and Grow.** A catch opens the Tama’s mouth wide, then it chews. Growing up is the device’s: a cheer, rainbow rings and white swirls while it turns into a white shape, then the Young among big yellow sparkles, with a tune.
- **Germ Guard.** The big blue cell sits behind the game; knocked germs squint and tumble away; an illness shows three gloom bars; a cure makes the cell laugh among sparkles.
- **Poop Scoop.** The flush shoves Tamas off the field, the tank’s stirrer turns, and a tap that finds nothing leaves a small ring.
- **The rest.** Blast-off lifts off from the New Tamagotchi Planet; the Field level’s tyre swing hangs from a wooden frame; a first visit opens with the Egg Bang (an egg in the dark, cracks, light, a galaxy, the planet among the stars); the score card’s Tama cheers.

## Copilot browser setup · December 11, 2026

An unrelated Microsoft APT feed returned HTTP 403 and [stopped Copilot setup](https://github.com/Eran-Barak/tama-atlas/actions/runs/48886832726/job/150342745522) before Chromium downloaded. Setup now downloads Chromium without refreshing APT and checks that the browser starts. The site is unchanged.

## The simulators sell Happy Pancakes, Sunsun Orange and White Slushy · December 11, 2026

The [shell simulators](https://tamaatlas.com/#fun/sim)’ snack shop was missing three items the device sells.

- **Happy Pancakes** on every shell: 3,000 G, fills Happy (+20), from level 7, or level 4 on Orange Tropics and White Glacier. It has its own pancake picture. The About fold says Paradise Tools also reports a slower Happy drop for a while, which the simulator leaves out because no source gives how long.
- **Sunsun Orange** and **White Slushy** on Orange Tropics and White Glacier: 3,000 G, +1 Happy, from level 5. They turn the Tama orange or white, and each new colour counts toward the colours mission.

Sources, read December 11: the device’s prices in [GMMan’s item list](https://github.com/GMMan/tama-paradise-items-list) (Happy Pancakes, Sunsun Orange and White Slushy at 3,000); levels and effects in [Paradise Tools’ Special Snacks and Planet Level Unlocks](https://tools.bbamorachi.us/guide) (Happy Pancakes at Lv. 7 on the first shells and Jade, Lv. 4 on Tropics and Glacier, “+20 HAPPY · Slows happiness loss temporarily”; Sunsun Orange and White Slushy “Tropics & Glacier · Lab Shop Lv.5”, “+1 HAPPY · changes body color to orange / white”); and the Japanese [Paradise Complete Guide’s snack list](https://tamapara-wiki.com/おやつリスト/) (updated November 26: ごきげんパンケーキ 3000, ごきげんup 20, ハッピー状態になる; サンサンオレンジ and ホワイトフローズン 3000, 1, ショップ（わくせいレベル5）, on Orange Tropics and White Glacier, and on Neon Planets too). Neon’s simulator keeps its current shop, whose snack ladder is still unconfirmed.

## The zoom dial’s word stays readable · December 11, 2026

In every [shell simulator](https://tamaatlas.com/#fun/sim), the word in the middle of the zoom dial (Galaxy, Space, Field, Tama, Cell or Lab) has a soft halo in the dial’s own colour, so the two turning arrows no longer run through its letters. Seen on tamaatlas.com at 951 × 600 and 669 × 867 before the change.

## Fan-only facts are marked where players read them · December 11, 2026

The December 11 fact-check left eight points that only fan sources support. Bandai’s [Neon manual](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf) (pages 1 to 3 and 9 to 29, read as pictures) and its [US](https://tamagotchi-official.com/us/series/paradise/faq/) and [Japanese](https://tamagotchi-official.com/jp/series/paradise/faq/) FAQs settle none of them, so each now says who reports it. [Sources and what each establishes](HANDOFF.md#fan-only-facts-marked-december-11)

- **Golden Peach on Neon Planets.** Care thresholds, the care-mistake Quick answer, the Fun zone facts, the My Tama tip and Neon’s simulator About fold say that the Paradise Complete Guide, TamaVault and Yuu find it on Neon, and that Bandai’s research note came out before Neon. The simulators still give it on Orange Tropics and White Glacier only.
- **Untreated sickness.** TamaVault counts it as a care mistake; Bandai’s manuals don’t say. Shown as fan-reported in Care thresholds and the Quick answer.
- **Gene routes.** The Special Food steps no longer say “Galaxy Level 4”: Bandai says only that planets open as the Galaxy Level rises.
- **Neon travel.** TamaVault’s seven destinations are listed as fan-reported; Bandai pictures only Sweet.
- **Souvenirs.** Where the English device names a souvenir differently (GMMan’s item list), the travel card shows it under the chart’s name. Saved checklists keep working.
- **Mini game payouts.** The reward table notes that the Paradise Complete Guide gives 150 G for two stars on Easy, against 100 here, and that Bandai’s manual pictures 250 G for three.
- **Simulator rules.** The About fold says the once-a-day Egg Hunt and the Level 1 meal prices are practice rules, and gives the fan readings (each team once a day, none after 7 PM; shop-code meals at 180 to 900 G).
- **Jade Forest selling.** The level list says its Level 6 is carried over from the first shells.
- **Tamagotchi Planet tiers.** Yuu Channel corrected its page on December 10 and now agrees with the guide; only Gamerch differs.
- **Neon’s planet names.** Model details adds that the device’s own menus, pictured in the manual on pages 25 and 27, read COSMIC★, NEW TAMA★ and TAMA★.

## Guide Search remembers the result you opened · December 11, 2026

Opening a character from Guide Search gives the sheet its own shareable address. Switching routes updates that address, and reopening it from browser history preserves the search’s shell selection. Browser Back or closing the sheet returns to the selected result, including characters under **Show more**. Search keeps focus in the field or shell selector while the results update. A single status region reports exact matches, close matches, no matches and a cleared search.

## History rewritten to take out a personal address · December 11, 2026

Nothing changes on the site. The owner’s personal email address was recorded on 34 commits from December 3 to 9. Every branch, tag and saved version was rewritten so that those commits carry the owner’s private GitHub address instead. Every commit got a new ID; files, messages, dates and names are the same. Each saved version keeps its recovery point, restore accepts its earlier or its new ID, and the backups never save an earlier ID again. Claude’s cloud sessions cannot push tags, so the owner moved the recovery tags made before onto their new IDs that evening with `tools/move-recovery-tags.sh`; no branch or tag reaches an earlier commit now, and only old pull requests still show them until GitHub Support removes them. Every agent needs a fresh copy. [What changed](HANDOFF.md#history-rewrite-december-11)

## My planets: each shell keeps its own level · December 11, 2026

The owner reported on December 11, with three iPhone screenshots, that recording planet upgrades while changing between shells was confusing, and that upgrades seemed to unlock all at once, as if one shell's record carried over to another. It did, in effect: the **+** and **−** on [My Tama](https://tamaatlas.com/#tama) always changed the shell of the Tama being tracked, while **All levels** let a visitor look at another shell's ladder without changing it, and missions could be ticked for the tracked shell only. [Details and checks](HANDOFF.md#my-planets-one-shell-at-a-time-december-11)

- **My planets** shows the seven shells side by side, each photo with its own level. The shell tapped is the one the level buttons, **All levels** and **Missions** change, named on a card in its colour; the tracked Tama's shell is marked **Your Tama’s shell** and is shown first. The choice stays through a reload.
- **Planet levels** has the same row of shells, and its ladder is where a level is set: tap the level the device shows, and the levels before it count as reached. **Not at Level 1 yet** sets it back to 0. On Neon Planets, Galaxy Levels 4 to 9 share one row with a button for each.
- **Missions** has the same row, so any shell's checklist can be ticked.
- Where sources disagree about a level, the note now sits on that level: cooking on Level 5 of the first four shells, and the Orange Tropics and White Glacier schedule on Level 6.

Nothing is stored differently: the same `paradise-planets-v2` map, so backups, transfer codes and accounts carry the levels as before.

## Pull request and deployment retries, draft recovery and account saves · December 11, 2026

Pull requests check a single verified commit across all five jobs. An old preview cannot replace a newer phone link. Cloudflare deploys and verifies the chosen release, and an older run can no longer interrupt a newer release or upload the wrong revision. The backup sweep now recovers missed intermediate versions from deleted and merged branches. Copilot uses the same browser test environment as PR checks, and the touch-cancel test waits for Chromium to deliver the event.

Returning to a shell now shows a Tama Star rescue that happened while the simulator was closed or in the background. The notice survives a long absence and appears once.

When a signed-in device exceeds the account's per-part save limit, the guide keeps the local change and explains how to download a backup. My Tama shows when changes are still waiting to sync. [Review and evidence](HANDOFF.md#december-11-review-of-pull-requests-and-release-retries)

## The Clean Tama and saves release is live (notes only) · December 11, 2026

Nothing changes on the site. The handoff now says that [PR #73](https://github.com/Eran-Barak/tama-atlas/pull/73) is live: its merge commit, the deployment and its 55 live checks, the site version `tama-atlas-af363da729c1`, the two recovery IDs, and what was tried on tamaatlas.com in Chromium and WebKit after the release. [The release in the handoff](HANDOFF.md#clean-tama-and-saves-that-cross-december-11)

## Clean Tama shows the Tama, and one device never has to choose between its own saves · December 11, 2026

The owner reported two things on December 11, with screenshots from their iPhone: in Clean Tama the Tama was hidden behind a blue box, and the “Two devices changed the same saved progress” bar came back after nearly every tap. [Details, sources and checks](HANDOFF.md#clean-tama-and-saves-that-cross-december-11)

- **Clean Tama.** In every [shell simulator](https://tamaatlas.com/#fun/sim) the Tama now stays in front of its own Tama view, as [Bandai’s manual, p. 17](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=17) pictures it: dust on it, a yellow sponge at its side, white foam round its edge with its face in sight, then a happy Tama among sparkles. Since December 10 a sprite pack’s picture taken for a tub had been drawn over the Tama, along with a screen of bubbles; the manual shows neither, so neither is drawn. The words and bar laid over the screen are gone too: the line under the screen still says what to do.
- **Saves that cross.** The account server now notes which signed-in browser saved each value, so a device carrying on from its own save, or sending again what it sent as the page was put aside, is never taken for a second device. Only two different devices that each changed the same saved part are asked to choose; a device’s newer save takes the place of its own version in that choice; **Later** puts the question away until another version arrives (it waits under Account meanwhile); and the choice names **This device** and **Another device**. Choices left from before this change keep their newest version, as the guide did before December 10. The privacy page says what the new note is. The live check after each release now has one device carry on from its own saves on tamaatlas.com, with no choice (55 checks, up from 49).

## Copilot’s versions are saved without the tap · December 11, 2026

Nothing changes on the site. GitHub holds every run that Copilot’s pushes start until the owner taps **Approve and run workflows**, and closing Copilot’s [PR #70](https://github.com/Eran-Barak/tama-atlas/pull/70) turned three such **Back up versions** runs red without saving its commits. **Back up versions** now leaves `copilot/` branches alone, and the new **Back up drafts** saves them from `main` every hour, or at once from the Actions tab: each version on a working branch, or on a pull request changed in the last 14 days, that has no recovery point yet. It reads commits and creates tags only. Backups also try a failed GitHub read three more times before turning red. [What happened and what still waits for the tap](HANDOFF.md#copilots-versions-december-11) · [What is saved](RECOVERY.md#what-is-saved)

## www.tamaatlas.com moves visitors to tamaatlas.com · December 11, 2026

On the owner’s yes, `www.tamaatlas.com` now sends visitors to `tamaatlas.com`. A browser with nothing saved at www goes straight to the same page there. One with saved progress gets a sheet offering **Move my progress**, which carries the tracker, collection, games and settings over with a one-time code and opens My Tama on `tamaatlas.com` ready to restore them, or **Go without it**. Nothing changed in Cloudflare or DNS. [Details](HANDOFF.md#www-moves-to-tamaatlascom-december-11)

## The handoff names the shell cases release · December 11, 2026

Nothing changes on the site. The handoff now says that [PR #66](https://github.com/Eran-Barak/tama-atlas/pull/66) is live: its merge commit, the deployment and its 49 live checks, the site version `tama-atlas-43fdb697cda6`, the two recovery IDs, and what was tried on tamaatlas.com in Chromium and WebKit after the release. Copilot’s PR #50 was closed in its favour. [The release in the handoff](HANDOFF.md#shell-cases-the-dial-and-sprite-packs-december-11)

## Sprite Browser v2 in the simulators, arcade and character guide · December 11, 2026

- Each shell’s hatch scene uses its field’s egg sequence. With device graphics loaded, Field view can show a complete face while the close-up sheets are still loading. Outside Toy menus show the verified shop pictures, including the corrected Pool, Tree Stump, Hot Spring and Swim Ring.
- My Lab’s Craft Room shows the full potion bottle, material and crafted item. During field research, scenery that finishes loading appears during the activity.
- On Orange, White and Neon, the camera and toy spots fit the expanded field picture. Tamas walk on the banks and ice floes visible in the pack.
- Zoom Arcade uses a visitor’s original-shell collection for postcards, cleanup objects, Land ingredients and care pickups. Flushes, growth celebrations and game-over collisions resolve in order.
- A character’s growth sheet can look up its close-up and field body IDs across the five Sprite Browser collections. The graphics importer names the simulators a pack covers and keeps a previous import usable if a replacement fails.

[Archive evidence and reproduction steps](HANDOFF-gameplay.md#sprite-browser-v2-archive-review-december-11)

## Shell cases, the sprite-pack switch and Neon’s field expansion · December 11, 2026

Copilot’s [PR #50](https://github.com/Eran-Barak/tama-atlas/pull/50), finished on a fresh branch from `main` with the fixes its review asked for. Every picture is code or CSS; no picture file was added. [Sources, estimates and how to recheck](HANDOFF-gameplay.md#shell-cases-the-dial-and-sprite-packs-december-11)

- **The case and the dial.** Each [shell simulator](https://tamaatlas.com/#fun/sim) has the device’s cracked-egg top, and its Zoom Dial a clear window with two curved arrows that turn with it, one clockwise and one counter-clockwise ([Paradise manual, pp. 7 and 9](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=7)).
- **TAKEPARA & SHINAKO.** The picker’s special edition opens in its own glittering lavender case and plays on Purple Sky’s save, since Bandai describes it as a sparkling Purple Sky that plays the same ([Bandai Toys item 01_5996](https://toy.bandai.co.jp/en/item/01_5996/)).
- **Sprite packs.** A visitor who keeps a pack can switch between the guide’s pictures and the device’s at once, sees which of its five collections are ready, and watches a bar while the zip is read. The pack still never leaves the browser.
- **Neon’s field expansion.** From the simulator’s Galaxy Level 10, an estimate, Neon’s Lab shop sells a 10,000 G expansion for each planet: eight Tamas and eight toy spots instead of four ([Neon manual, p. 25](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf#page=25); [Bandai’s FAQ](https://tamagotchi-official.com/us/series/paradise/faq/)).
- **Zoom Arcade.** The level markers round the dial wear their level’s colour, the dial has the same clear window and arrows, and a glass sheen lies over the screen. The device’s zoom gauge added in PR #60 stays; PR #50’s second gauge across the top was left out.
- **Timing and My Tama.** [Timing](https://tamaatlas.com/#play/pink/timing) shows a 24-hour ribbon with a pin at the current time, and My Tama may widen to 960 pixels on a short, wide screen such as the Duo’s inner screen held sideways.
- **Moving progress with a code.** My Tama’s one-time codes now try even when the browser wrongly says it is offline, as some in-app browsers and VPNs do, and show the server’s own message when it answers. Sign-in has worked this way since PR #54.

## The handoff names the simulator rules release · December 11, 2026

Nothing changes on the site. The handoff now says that [PR #62](https://github.com/Eran-Barak/tama-atlas/pull/62) is live: its merge commit, the deployment and its 49 live checks, the site version `tama-atlas-2fd745f523c7`, the two recovery IDs, and what was tried on tamaatlas.com in Chromium and WebKit after the release. [The release in the handoff](HANDOFF.md#simulators-closer-to-the-device-december-11)

## Zoom Arcade: colours of the toy · December 11, 2026

A second pass over every arcade screen against the pictures on [Bandai's how-to page](https://tamagotchi-official.com/us/series/paradise/howto/), opened in a browser on December 11. Every drawing is still code in `dist/zoom.js`; no picture file was added. [Open the arcade](https://tamaatlas.com/#fun/zoom)

- **Cell level and Germ Guard.** The inside of the Tama is soft blue, paler and lilac at the edges, with small dot clusters and streaks of colour, and the pink cell has a paler pink ring, as in the how-to page's Tama Cell pictures and its illness capture. It was dark teal. The cell wall, the guard, the empty sun and rice slots and the cell picture on the dial follow the blue.
- **Poop.** Poop is golden-brown with two wavy stink lines, as in the page's pictures of cleaning poop and of the biofuel tank. It was dark brown. Old poop is olive; the bonus poop is a paler shining gold.
- **Clean Poop.** The flush is a narrow bright column of water with white zigzag ripples, outlined dark and pushed by a helper Tama on a green pole, as in the page's cleaning picture. It was a wide pale sheet with a grey wiper.
- **Biofuel tank.** The tank in Poop Scoop and on the Space level is a glass tank with a face on its lid and a pink bar, filling with golden poop, as the page's recycling picture shows. It filled with green liquid.
- **Tama Space.** Space is a deeper royal blue, big stars are yellow, and the New Tamagotchi Planet has a face that blinks, as in the page's Tama Space pictures. The face is the guide's own drawing.
- **Tama Field.** A tyre swing hangs from the field's tree, next to the parasol and ball, like the installation in the page's Land field picture ("Set up installations, and Tamagotchi will come play!"). The guide's own drawing.
- **Feed and Grow.** The Tama eats on the grey-blue mat of the Tama view ([manual, p. 16](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=16)) instead of a picnic runner. The sky stays, so green food remains easy to see as it falls.

## Simulators: food cells, sleep, fields and playdates follow the device · December 11, 2026

The owner’s request for all seven [shell simulators](https://tamaatlas.com/#fun/sim), with a review of how the device works. [Rules, sources and estimates](HANDOFF-gameplay.md#fields-food-cells-sleep-and-playdates-december-11)

- **A specific food makes its own food cell.** A Kid gains points from any food of its shell’s fields. Five points make a cell, and the screen says which: “New food cell: Meat!”. The line under the screen counts the points on the way. A Tama carries four food cells, and a fifth replaces the oldest.
- **A sleeping Tama can be fed** and given a snack without waking, and poop can be cleaned while it sleeps. A bath and a game still wait.
- **Changing field no longer changes the character at once.** A Kid comes along as it is. After one hour in the new field it becomes that field’s Kid and its food cells are cleared; going back sooner keeps everything. A Young or an adult lives in the field it was raised in and cannot move, on Neon’s planets too.
- **Dates lead somewhere.** Space › Connection shows the hearts between two shells’ Tamas. They gain a heart each time they play. Two adults who arrive at four hearts can start a family: both move out, and both shells get an egg with one parent’s eyes and one’s colour. Two hungry or unhappy Tamas fight, and a hungry predator eats its prey, which comes home unhurt.

Older saved games keep their food cells, and an adult that had walked into another field is back in its own. The About fold of each simulator names the sources that disagree and what is an estimate.

## Zoom Arcade closer to the toy · December 11, 2026

The owner asked for Zoom Arcade's pictures to be improved and checked against the real Tamagotchi Paradise, with their Paradise Sprite Browser zip as the reference. The zip was not in the shared folder, Google Drive, Dropbox, OneDrive or the chats, so the device moments were checked against Bandai's own manual and how-to captures instead. No picture file was added and no firmware art is used: every drawing is code in `dist/zoom.js`. [Open the arcade](https://tamaatlas.com/#fun/zoom)

- **The zoom gauge.** After each turn of the dial a white bar of four coloured parts shows for about two seconds over the scene, with a yellow pointer over the level reached, and the scene flashes white as the zoom arrives, as on the device. Bar, colours and pointer are the simulators' measured copy of [Bandai's capture](https://tamagotchi-official.com/us/series/paradise/images/howto/img_care_01.gif) from the [how-to page](https://tamagotchi-official.com/us/series/paradise/howto/).
- **Poop Scoop: Clean Poop.** The bonus is a water drop. Tap it and a sheet of water crosses the field from the right, each poop goes as the water reaches it, and a guide Tama follows with a tall wiper. [Bandai's manual, p. 15](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=15): “Clean the poop by flushing it with water!”, with the wiper and its helper coming from the right. It used to be a broom from the left.
- **Feed and Grow: growing up.** A full food cell flashes the screen; the Tama blinks between a white outline and itself, then a ribbon announces the Young it grew into.
- **Biofuel Blast-off.** The guide's Tama rides in the rocket's porthole. Each planet sends a postcard with its name and a souvenir from the guide's travel list (`TRAVEL_PAIRS`, from Neo_Mametchi's travel chart); a second visit in a round brings the planet's second souvenir. The postcard lands on the half of the screen away from the rocket. The seven planets are dressed for their names: icing, steam, a bite, paint, a headband, a sprout and rings.
- **Germ Guard: illness.** From 20 seconds in, now and then five germs arrive together, as an illness is five germs round the cell in [Bandai's capture](https://tamagotchi-official.com/us/series/paradise/images/howto/gif_care08.gif). While they come the cell looks sick, with a tear and three gloomy lines as in the capture. Knock all five away before one reaches the middle: CURED! and 10 points. Germs are now navy and spiky with yellow eyes, coloured like the capture's.
- **Tama view.** The Tama level on the dial was a pink room. It is now the Tama up close on the grass of its field, on a little mat, as [Bandai's manual, p. 16](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=16) pictures feeding.
- **Score card.** A Tama sits on the card and cheers for a star or a new best, and looks sad otherwise.
- **Checks.** `tools/check-zoom.py` now plays the flush and an illness as rules: the water takes the poop on the right first, and an illness brings five germs that can be cured.

## Health check: addresses and facts Bandai’s own pages correct · December 11, 2026

A walk of tamaatlas.com in the cloud browser (desktop 1440 wide and 500 × 900, light and dark; no iPhone) found every section, game, simulator, the 39 Lab codes and the footer sheets working. It found one fault for visitors, and a fact-check of the guide that night found points that Bandai’s own pages contradict. Each fix below was rechecked at its source on December 11.

- **Unknown addresses.** A mistyped or outdated link such as `tamaatlas.com/#nonsense-route` stayed on “Opening your field guide…” for good. It now opens the home page. The skip link’s `#content`, and any address naming a place on the page, still leaves the page as it is (`applyHash` in `app.js`). `check-site.py` opens three such addresses and the skip link.
- **Sending items.** Quick answers and the **Unlocks and linking** sheet said only Jade Forest items cannot go to older shells. [Bandai’s Japanese FAQ](https://tamagotchi-official.com/jp/series/paradise/faq/): 「新しいデバイスで追加されたアイテムは、それ以前に発売されたデバイスへ持ち込むことはできません。」 (an item added with a newer device cannot be taken to one released before it). The English FAQ still names Jade Forest only. Scanning stays Jade-only, as both FAQs say.
- **Special Food.** The gene route steps said it leaves **Raising** once the Tama is an adult. [Bandai’s My Lab guide, p. 28](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=28): “this Special Food will no longer be displayed under FOOD.”
- **Golden Peach menu.** Care thresholds said **Meal › Snacks**. [Bandai’s Orange Tropics and White Glacier manual, p. 16](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_tropics_glacier_IS_EN.pdf#page=16) prints Tama › Feed, “Give them SNACKS.” It now says **Feed › Snacks**. The Neon Special Food step keeps **Meal › Food**, the My Lab guide’s own words on p. 28.
- **Flap Young and Chirp Young.** Each sheet’s Bandai profile link opened the page showing the other creature. Bandai Japan’s page [512](https://tamagotchi-official.com/jp/series/paradise/character/512/) is ぱたぱたヤング (the guide’s purple Flap Young) and its US page 512, headed “Chirp young”, shows the same picture. Flap Young now links 512 and Chirp Young 513, and the sheets’ note says Bandai’s US pages carry the same name swap as the English screens.
- **Japanese names.** Chodracotchi ちょどらこっち, Ankotchi アンコっち and Crocotchi クロコっち, as Bandai Japan’s pages [565](https://tamagotchi-official.com/jp/series/paradise/character/565/), [543](https://tamagotchi-official.com/jp/series/paradise/character/543/) and [597](https://tamagotchi-official.com/jp/series/paradise/character/597/) write them. The guide had ちょこどらっち (the name of Bandai’s picture file), あんこっち and くろこっち.
- **My Lab minigames.** “20+ minigames earn Gotchi Points” became “20+ minigames, some for research and some that earn Gotchi Points” ([Bandai’s My Lab page](https://tamagotchi-official.com/jp/series/paradise/item/01_1800/); Bandai’s My Lab guide, p. 20, pays points for the six part-time jobs).
- **Kanokotchi’s minutes.** Its sheet said the Japanese Paradise Complete Guide lists 70 and 60 minutes. That guide’s character list links Kanokotchi to Batatchi’s page; [Kanokotchi’s own page](https://tamapara-wiki.com/%e3%81%8b%e3%81%ae%e3%81%93%e3%81%a3%e3%81%a1/) gives 50 and 70, the same as TamaVault, so the sheet no longer shows a disagreement (`NEEDS_DIFF` is empty).
- **Quick answers.** Its first line said every unmarked answer comes from Bandai. It now says the planet level, mission and six-mistake answers come from community guides.
- **Simulators.** Neon’s first screens say **NAME YOUR GALAXY** and “Galaxy … is born”, as [Bandai’s Neon manual, p. 7](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf#page=7) shows. On the other shells an adult can no longer change field: “Young and Adult Tamagotchi characters can’t move” ([Bandai’s manual, p. 15](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_IS_EN.pdf#page=15)). `check-sim-rules.mjs` tries a Young and an adult on three shells.
- **Small fixes.** Find food and search say “+1 pt”, not “+1 pts”. The Mystery Tama card counts the guesses left once a guess is made.

Left as it was, with the reasons in the [handoff](HANDOFF.md#health-check-december-11): `www.tamaatlas.com` is a separate copy with its own saved progress (a redirect is a domain setting, which the owner decides), and the fact-check’s points that rest on community sources or on sources that disagree.

## Neon’s planets under both of Bandai’s names · December 11, 2026

Bandai names the three Neon Planets planets two ways. Its [English manual, p. 3](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf#page=3) and [FAQ](https://tamagotchi-official.com/us/series/paradise/faq/) say Cosmic Planet, New Tamagotchi Planet and Tamagotchi Planet, as the guide does. Its [English product page](https://toy.bandai.co.jp/en/item/01_21322/) says Cosmic Star, New Tamagotchi Star and Tamagotchi Star, and [Bandai’s US news of November 20](https://tamagotchi-official.com/us/series/paradise/news/01_1870/) announces Cosmic as a new planet, “Cosmic Star”. The guide keeps its names and now shows the others too.

- **Model details** on Neon Planets names the Star forms under the unlock order, with the manual, the FAQ and the product page.
- **Search** for Cosmic Star, New Tamagotchi Star or Tamagotchi Star finds a new Quick answer that links to the [Cosmic Planet chart](https://tamaatlas.com/#growth/neon/cosmic/0/guided). [Try it](https://tamaatlas.com/#search/neon/cosmic%20star)
- **Sources & credits** lists the manual page and the product page. `check-site.py` searches for Cosmic Star and reads Neon’s Model details.

## The handoff names the simulator pictures release · December 10, 2026

Nothing changes on the site. The handoff now says that [PR #54](https://github.com/Eran-Barak/tama-atlas/pull/54) is live: its merge commit, the deployment and its 49 live checks, the site version `tama-atlas-46c1a30fdc2e`, the two recovery IDs, and what was seen on tamaatlas.com in Chromium after the release. [The release in the handoff](HANDOFF.md#simulator-pictures-and-be-juice-colours-december-10)

## Simulator pictures raised again, and Be Juice colours in every browser · December 10, 2026

A Tama that has drunk a Be Juice now shows its colour in every browser. The [shell simulators](https://tamaatlas.com/#fun/sim) used a canvas filter for the dye, which older iPhone Safari lacks, so the colour never showed there; elsewhere the filter turned every colour by one angle, so Be Red Juice left a yellow Tama yellow. Each named juice now takes the body to its own colour (red, blue, green, pink, sky blue, purple), Be Vivid Juice shifts and deepens it and Be Pastel Juice softens it. The colour stays during an evolution and on a playdate. The exact colours are the simulator’s estimate.

With guide graphics, nearly fifty small pictures that were plain stand-ins are drawn pixel by pixel: the Gotchi Point coin and bag, SALE and NEW! badges, the minigame lock, the milk bottle, the angels and Tama Star of a farewell, and the pieces of the Lab minigames. Every card of the three pairs games has its own picture: eight dishes in Matching Meals, seven sea creatures in Fish Matching and eight space photos in Photo Match, where the same eight symbols served all three. A coin stands beside Gotchi Points, a SALE badge marks the shop on sale days, a minigame’s result shows a face and a coin, cooking steams, and several minigames gained a piece of their stage: an audience, a baker, the helper with the vacuum’s hose, a finish gate, a table.

In [My Lab](https://tamaatlas.com/#fun/sim-lab) Fieldwork’s list shows a picture of the chosen field, the Lab Log is a notebook, each part-time job has its own room, a shift ends with the helper and a bag of Gotchi Points, and the Craft Room shows its potions and materials. In the [Zoom Arcade](https://tamaatlas.com/#fun/zoom) planets have a halo and the next one is marked at the screen’s edge, the meadow has a fence and a brook, CELL FULL! throws confetti and the vitamin shield is a gold ring. Rules, scores and controls are unchanged.

With a visitor’s own sprite pack, Tree Stump and Hot Spring show the device’s pictures, Space view has a far layer of stars, Clean Tama has the tub, brush and bubbles, and My Lab shows the pack’s materials, potions and field thumbnails. No picture file was added to the guide, and none of this was compared with a real pack. Signing in no longer refuses to try when a browser wrongly reports that it is offline. Gemini wrote the change as a patch; it was applied to the current guide, reviewed and tested before the pull request. [What changed, checks and what was left](HANDOFF-gameplay.md#simulator-pictures-and-be-juice-colours-december-10)

## A lucky robot no longer turns a pull request red · December 10, 2026

Nothing changes on the site. One part of the checks failed on [PR #55](https://github.com/Eran-Barak/tama-atlas/pull/55) for a reason that had nothing to do with its change: the Zoom Arcade test’s careful robot outlasted the test’s fifteen-minute limit at Feed and Grow, where hearts give lives back. The rule on `main` kept that pull request locked until the part was run again. [The rule on main](HANDOFF.md#the-rule-on-main-december-10)

- **The careful robot lets go after five minutes.** The round then ends the way doing nothing ends it. Of 40 careful Feed rounds measured before the change, one ran 1,036 seconds. Of 200 measured after it, the longest ran 322.
- **One lucky idle round is allowed.** Food keeps landing on a Tama left standing: of 150 idle Feed rounds, one earned two stars, which the test counted as a fault. It now tries once more, as it already did for the careful robot, and reports two in a row. Doing nothing may also take up to five minutes to end a round, not two: the longest idle Feed round measured ran 79 seconds.
- **Running a failed part again** works from an agent’s session: `gh api --method POST repos/Eran-Barak/tama-atlas/actions/runs/<run id>/rerun-failed-jobs`. Read the part’s note first.

## GitHub waits for Safe to merge? before a merge · December 10, 2026

Nothing changes on the site. Since 10:16 PM Eastern on December 10, a pull request cannot be merged into `main` until **Safe to merge?** is green on its latest version. The owner switched the rule on in the repository’s Rulesets, with nobody allowed to skip it. Read back from GitHub, it is active on `main` and waits for **Safe to merge?** from GitHub Actions. [PR #55](https://github.com/Eran-Barak/tama-atlas/pull/55) was sent to merge while its checks were still running, and GitHub answered with HTTP 405, “Required status check "Safe to merge?" is expected.” [The rule on main](HANDOFF.md#the-rule-on-main-december-10)

## A guard for Safe to merge?, and the rule for main kept as a file · December 10, 2026

Nothing changes on the site. The owner has said yes to a GitHub rule on `main` that refuses a merge until **Safe to merge?** is green. It is not on yet: an agent cannot switch it on, so the owner imports the rule under Settings, Rules, Rulesets. [The rule on main](HANDOFF.md#the-rule-on-main-december-10)

- **The rule is kept as a file**, [`.github/main-branch-rule.json`](.github/main-branch-rule.json), in the form GitHub imports.
- **`files` guards the job behind the answer.** GitHub counts a skipped job as passed, even a required one. The check now fails if **Safe to merge?** is renamed or doubled, can be skipped, could pass while a part of the checks failed, or stops answering for some pull requests into `main`. Fifteen ways of weakening the real workflow and rule file were tried, and each was reported.
- **Three merges ran ahead of the checks on December 10.** PR #45 and PR #51 went in before any check had run, and PR #49 eighteen seconds after its checks were started again. Only PR #45 broke something: PR #52’s checks covered PR #51 afterwards.

## A closed pull request’s checks say it is closed · December 10, 2026

Running the checks of [PR #27](https://github.com/Eran-Barak/tama-atlas/pull/27) again after it was closed turned all five parts and **Safe to merge?** red with “This change conflicts with the site’s current files.” The real reason: GitHub keeps no merged version of a closed pull request, so there was nothing to check. **Check a pull request** now reads the pull request when that merged version is missing and names the cause: closed (reopen it to check it), in conflict with `main` (update the branch), or not prepared yet (it retries for a minute). A closed or conflicting pull request still fails, so nothing unchecked can look safe. **Preview on Vercel** makes no preview of a closed pull request. Nothing changes for visitors. [Pull request #51](https://github.com/Eran-Barak/tama-atlas/pull/51)

## A collector’s sticker book, diary and Tama card · December 10, 2026

The [sticker book](https://tamaatlas.com/#fun/stickers) now displays every habitat, including New Tamagotchi Planet. It shows shared characters in each eligible habitat and counts each character once in the overall collection. Returning from a sticker updates its portrait, counts and badges and puts keyboard focus back on that sticker. The character route uses the shell selected in the book.

The [character index](https://tamaatlas.com/#characters) keeps the shell, habitat, stage, search, collection filters and page in its address. Going Back from a character returns to the same place. Saved and Raised filters apply to the visitor’s own collection.

The generations diary opens the adult on its recorded shell and habitat. The [downloadable Tama card](https://tamaatlas.com/#fun/mycard) includes the recorded shell’s photo and the habitat alongside the latest adult. The exported PNG and its preview credit Bandai’s identification artwork.

[My Tama](https://tamaatlas.com/#tama) keeps each shell’s planet or galaxy level and mission checks separate. Earlier progress had no shell name. Visitors can choose the shell it belongs to, keeping the higher level and all completed missions. [Release checks](HANDOFF-gameplay.md#collectors-with-more-than-one-shell)

## The handoff names the homepage release · December 10, 2026

The handoff’s verified baseline is now [PR #47](https://github.com/Eran-Barak/tama-atlas/pull/47), with what was seen on tamaatlas.com in Chromium and WebKit and the recovery IDs of the three versions before it. Copilot’s pull requests #40 and #27 were closed: the live two-device check of #40 shipped in #47, and the rest of both was out of date.

## Homepage cards side by side, and guards against unchecked merges · December 10, 2026

On the [homepage](https://tamaatlas.com/), Fun zone and My Tama are now a pair of equal height. On an opened folding phone or a tablet they sit side by side. The Fun zone’s puzzle and five games are in the first view of both screens of a folding phone. On a narrower phone they are a row to swipe: the next card shows at the right edge and two dots under the row mark the one in view. On a computer they are stacked, as before. **New here? 3 steps** follows them as one line that opens (it starts open on a computer); **Don’t show this again** puts it away. The care-call countdown leads the browser tab’s title again. [Sizes, what was wrong before and how to recheck](HANDOFF-gameplay.md#homepage-cards-december-10) · [Pull request #47](https://github.com/Eran-Barak/tama-atlas/pull/47)

Behind the scenes, four guards answer the day’s two unnoticed faults (below, and in the handoff under Operations and recovery):

- **The build refuses what must not be published**: a file in `dist/` with a merge collision left in it, or a script no browser can read. The publishing workflow runs the build first, so the version already live stays. A collision on the generated lines of `dist/sw.js`, or in `dist/dark.css`, is settled by the build, which writes them afresh (`tools/build-guard.mjs`).
- **`files`, a new quick check** (`tools/check-build.mjs`): no collision left in any file of the repository, every script of the site, the server and the tools can be read, the offline list matches the files, and every source a page asks for by name exists.
- **The site check opens the guide offline**: the service worker must install and save every file it lists, and the homepage, the Fun zone and the simulators must open with the network off. It also opens **Sources & credits** from the footer and checks its notices.
- **The live check reads the published service worker** as a browser would, and has two devices change the same saved value from the same start: both versions are kept, one is chosen, the other device receives it. That walk comes from Copilot’s [PR #40](https://github.com/Eran-Barak/tama-atlas/pull/40). It makes 49 checks, up from 41.

A version of the guide saved while `dist/sw.js` held the collision (six main versions of December 10) can still be restored: the restore check allows that one difference, and publishing repairs the file. [Recovery guide](RECOVERY.md)

## Credits sheet and sideways scrolling repaired · December 10, 2026

Two faults went out with Copilot’s [PR #45](https://github.com/Eran-Barak/tama-atlas/pull/45), which was merged before its checks had run. Both were repaired the same evening in [PR #46](https://github.com/Eran-Barak/tama-atlas/pull/46).

- **Sources & credits** in the footer opened nothing. The sheet asked for a source named `babyWiki`, which was never added to the list of sources, and stopped with a script error. The name is gone, the paragraph **What the guide counts** that the same change had dropped is back, and a missing source name is now skipped and reported instead of stopping the sheet.
- **The homepage scrolled sideways** on screens 601 to 1040 pixels wide, by 423 pixels on the open inner screen of an iPhone Duo (951 × 585). A label for screen readers inside the new row of cards was anchored to the page instead of the row.

PR #45 itself put **Tama Atlas** first in every page title, named six care mistakes as the maximum with two sources ([TamaVault’s FAQ](https://tamavault.com/paradise/faq/): “What’s the maximum number of care mistakes? Six.”; the [Tamagotchi Wiki’s Ratchi page](https://tamagotchi.fandom.com/wiki/Ratchi): from a Roar Young with 6+ care mistakes), and shortened the phone homepage. TamaVault’s page was opened again on December 10. The wiki refuses this workspace, so its page was read in a search engine’s copy. Both say what the guide credits them with. It also repaired `dist/sw.js`, which had been unreadable since that morning’s merge of PR #31.

## The Golden Peach leaves Happy alone · December 10, 2026

In the Orange Tropics and White Glacier [simulators](https://tamaatlas.com/#fun/sim), a Golden Peach now takes one care mistake away and leaves Happy where it was. Its line in the Snack list reads “-1 care mistake”, no Happy gauge follows the last bite, and a peach eaten with no care mistake says there was none to forgive. The owner asked for this after Copilot found a report against the Happy bonus.

The sources disagree, and the guide now says so where players read about the peach: under **The golden fruit** in [Growth charts](https://tamaatlas.com/#growth) › **Care thresholds**, and in each of the two simulators’ **About this simulator**. Bandai’s [research note 17](https://tamagotchi-official.com/jp/series/paradise/news/01_1552/) describes only the care mistake. [Yuu’s report](https://yuu-channel.com/%e3%80%90%e3%81%9f%e3%81%be%e3%83%91%e3%83%a9%e3%80%91%e3%80%80%e5%88%9d%e3%82%a2%e3%82%a4%e3%83%86%e3%83%a0%e3%80%8e%e3%82%bb%e3%83%a9%e3%83%94%e3%83%bc%e3%83%81%e3%80%8f%f0%9f%8d%91%e3%81%a7/) says that, unlike ordinary snacks, it is not an item for raising Happy. The [Paradise Complete Guide’s snack list](https://tamapara-wiki.com/おやつリスト/) and [Paradise Tools](https://tools.bbamorachi.us/guide) both list +20 Happy. [Gameplay notes](HANDOFF-gameplay.md#the-golden-peach-and-happy-december-10).

## Guide graphics raised again · December 10, 2026

More of what every visitor sees in the [shell simulators](https://tamaatlas.com/#fun/sim) without a sprite pack was redrawn.

- **The Egg Bang** has a shaded, star-marked egg that cracks with light, then a burst with flying shell. **Hatching** ends in the same burst.
- **No more blank yellow Tama** while a character’s picture loads: the simulator fetches the field’s whole family ahead of time.
- **Mood marks** (note, Z z, heart, sweat, anger, ? and !), the status screen’s **rice balls and suns**, the **poop**, evolution **fireworks** and the six **shop meals** are drawn pixel by pixel.

[Gameplay notes](HANDOFF-gameplay.md#guide-graphics-raised-again-december-10).

## Outside toys that Tamas play with · December 10, 2026

Each shell simulator's Lab Shop now sells that shell's own Outside Toys, with their prices and sizes, and the Ball Pit and the rides open at planet Level 3. In Field view, **Outside Toy** → **Place** shows the free spots and puts a toy where you choose; a large toy takes two spots side by side. **Remove** puts it away. Tamas at rest walk over and play: they ride the Balance Ball until they tumble off, get bumped by the swinging Hanging Tire, ride the Ferris Wheel, kick the Ball to each other while it rolls, fish at the Icy Hole and more. Six toys move as in Bandai's own screen captures; the rest are the guide's estimates. A Tama riding the Ferris Wheel shows its face over the gondola, as in Bandai's capture. [Pink Land simulator](https://tamaatlas.com/#fun/sim-pink)

In [My Lab](https://tamaatlas.com/#fun/sim-lab), the Garden places a crafted toy at a marked spot after “Place here?”, as the manual shows, and the Garden's guests play with it. The ten crafted designs have new pictures in their spray colour. Shell menus and lists now tell a screen reader when they open. [Sources and open questions](HANDOFF-gameplay.md#outside-toys-and-the-garden-december-10)

## The device’s own screens in the simulators · December 9, 2026

Seven screens of the [shell simulators](https://tamaatlas.com/#fun/sim) now follow Bandai’s pictures of the device, and two of the guide’s own drawings were redone.

- **Zooming** dives through a white flash, and the device’s gauge shows which view you reached: Space, Field, Tama or Cell.
- **Hunger is six rice balls**, as on the status screen, which now has the device’s two pages. Milk, pellets and an ingredient fill one rice ball and a cooked meal fills all six. Saved games keep their Hunger.
- **Snacks** cost what they cost on the device and do what the Japanese guide lists: a Large Soft Serve brings a heap of poop, a Sparkling Drink makes the Tama sparkle, three juices are pastel. Every snack has its own picture and is eaten in three bites. The **Golden Peach** moved to the snacks and also fills Happy (changed on December 10: it now leaves Happy alone, see the top entry).
- **An illness is five germs** round the middle of the cell. Each press knocks one away, and the cell sparkles when the last has gone.
- **Clean Poop** washes the field with water from the right, then shows the fuel tank with its heap.
- **Clean Tama** scrubs with any button, the dial or a rub: foam, then sparkles. A Tama left unwashed for a day shows dust until it is cleaned.

- **Guide graphics:** every field has its own patterned egg in place of a white block, and night is moonlit blue in place of a grey wash.

Sources and what stays an estimate: [gameplay notes](HANDOFF-gameplay.md#the-devices-own-screens-december-9). [PR #33](https://github.com/Eran-Barak/tama-atlas/pull/33).
## Checks that start after a merge · December 10, 2026

GitHub removes a pull request’s test merge as soon as it is merged. A check that was still waiting for a machine then found no code to test and turned **Safe to merge?** red, as on [PR #34](https://github.com/Eran-Barak/tama-atlas/pull/34), where no check had failed. **Check a pull request** now tests the merge commit GitHub recorded, only when the pull request is merged and its head is the one that started the run ([PR #37](https://github.com/Eran-Barak/tama-atlas/pull/37)). **Preview on Vercel** says the pull request is already merged and makes no preview. A pull request that is still open and can’t be merged fails as before. The restore check (`guide-restore`) now makes unsigned commits in its scratch repositories, so it also passes in a workspace that signs every commit, such as Copilot’s. The site itself didn’t change.

## Keeping both devices’ progress · December 9, 2026

When two signed-in devices edit the same saved part before either sees the other’s change, the account keeps both versions and asks which one to keep. The choice is checked against the current server revision, so a newer edit arriving while the visitor is choosing stays available too. Ordinary incoming progress still waits safely for the existing reload path, including when a page opens again. The local account rules and browser walkthrough pass. It shipped on December 10 in [PR #34](https://github.com/Eran-Barak/tama-atlas/pull/34) as `tama-atlas-7611e7bd8695`, with 41 passing live checks; the live check doesn’t make a conflict.

## A handoff for Gemini 4 Carbon · December 9, 2026

`GEMINI.md` is now a full handoff for Gemini. It explains how GitHub, Cloudflare, Vercel and Claude are connected, and that Gemini needs only its own write access to the repository to work as Claude does: publishing already runs inside GitHub with the secrets saved there, so no agent handles a Cloudflare credential. It lists each step Gemini may ask of the owner, with a link to the page where it happens, and the in-depth analysis the owner asked Gemini for. Google Antigravity’s remote agents, which run from Safari on an iPhone, load it with `AGENTS.md` by themselves, and the new `.agents/environment.json` runs `tools/agent-setup.sh`. That script installs Node 22.13 or newer, Python Playwright and Chromium where they are missing, never stops a session, and reports which checks can run. It was tried here as root, as a user without Node and as a user with sudo. The site itself didn’t change. [Gemini handoff](GEMINI.md)

## Return to a shell, feeding plan or character · December 9, 2026

The [simulator picker](https://tamaatlas.com/#fun/sim) now has a way back from all seven handhelds, My Lab and the Shinako edition. It saves the session, updates the card and restores focus to the shell you were playing.

[Find food](https://tamaatlas.com/#foods/blue/water/0/irukatchi) carries your target adult into an ingredient search. Its portrait takes you back to the feeding plan. Searches, source filters and field filters survive reloads. Servings and the chosen Forest point source now survive closing the browser, with separate plans for each shell and branch.

A [character route](https://tamaatlas.com/#characters/neon/furawatchi/tama) can be copied and reopened on the same shell and habitat. Searching for a character on another shell shows where to raise it, even when an item code also matches the name. The index also recognizes hiragana, katakana and half-width kana.

[My Tama](https://tamaatlas.com/#tama) now uses the corrected Fluffy Young care table for Neliatchi and Milktchi. For Tama Young, the current sources still reverse Kuchipatchi and Pochitchi. The tracker shows both portraits at the disputed counts and lets you record the adult you raised. [Chart readings and sources](HANDOFF-gameplay.md#returning-to-a-shell-meal-plan-or-character)

## Illustrated shell picker, field toys and My Lab rooms · December 9, 2026

The shell picker pairs each device photo with its starting habitat or its saved field. The TAKEPARA & SHINAKO edition opens the same Purple Sky save. All seven handhelds have revised finishes and dial controls. Closing the simulator after naming a planet now resumes the Egg Bang. The screen and its spoken status say when to accept the egg, including with reduced motion enabled. [Shell simulators](https://tamaatlas.com/#fun/sim)

The guide’s nine original habitats have distinct terrain. The toy shop shows individual silhouettes for the piano, rocking horse, balloons and other toys that can be placed outside. Growth and Foods pair the Young portrait with its food-cell picture. Compare numbers the three habitats in each shell’s unlock order. [Growth](https://tamaatlas.com/#growth) · [Compare](https://tamaatlas.com/#compare)

My Lab previews all nine rooms before a purchase and shows how many more Gotchi Points a visitor needs. The Lab Log places discoveries first and opens an illustrated entry. [My Lab](https://tamaatlas.com/#fun/sim-lab)

Orange Tropics and White Glacier use their own cooking, snack and generation goals. At Level 10, buying an expansion for one field adds room for four more residents and four more toys there. The guide retains the community disagreement about later level goals. Neon’s tracker shows its three known opening goals and its Level 10 field expansion. Intermediate Galaxy requirements remain unconfirmed. [Gameplay notes and sources](HANDOFF-gameplay.md#shell-art-and-simulator-checks-december-9)

## Care timings for every adult, and Orange and White’s own levels · December 9, 2026

Every adult and special character now shows how often its Hunger and Happy hearts drop, including all Tropical, Ice and Neon Planets characters. The 76 new figures come from the Japanese [Paradise Complete Guide](https://tamapara-wiki.com/たまごっち一覧/), which matches TamaVault for 51 of the 52 characters both list. Kanokotchi’s sheet shows both readings. The simulators use the new figures.

The planet level list now gives Orange Tropics and White Glacier their own schedule from [Paradise Tools](https://tools.bbamorachi.us/guide). Cooking, selling and Deco items arrive at Level 3, each of Levels 6 to 10 asks for a new generation, and Level 10 opens a 10,000 G expansion for each field. The Japanese guide’s table asks for another adult at Levels 6 to 10, and the list says so. On the first shells, the list now shows cooking at Level 5, from Paradise Tools, TamaVault and the Japanese guide, beside the Tamagotchi Wiki’s Level 6.

The care sheet’s sickness line now gives TamaVault’s figures by character group and the Japanese guide’s 30% for every character. Neon Planets’ level list is still unconfirmed. [Handoff](HANDOFF.md#work-still-open)

## Squash-merge Copilot’s pull requests · December 9, 2026

Merging Copilot’s pull request brought its empty first commit, “Initial plan”, into `main`. In this SHA-256 repository GitHub can’t check that commit’s signature, so its app shows **Invalid Signature**. Five runs from Copilot’s pushes had waited for approval and never started; when the pull request merged, GitHub marked them **Failure**. The site and the checks on the final version weren’t affected. The Copilot guide now says to choose **Squash and merge**, which keeps such commits out of `main`. [Copilot quick start](COPILOT.md)

## Tama Star rescue and richer original artwork · December 9, 2026

The care sheet now describes Tama Stars from Bandai’s [US](https://tamagotchi-official.com/us/series/paradise/news/01_1496/) and [Japanese](https://tamagotchi-official.com/jp/news/01_1496/) notices. A Tama that dies at 30 or older gets a shining star, and a later Tama near death is saved once. The notices report a fault in this for deaths from age 256 on the shells they list: Pink Land, Blue Water, Purple Sky and Jade Forest, with Orange Tropics and White Glacier added in Japan. Those lists name shells with the fault, not every shell with the feature, and neither mentions Neon Planets. The six listed simulators now show the shining star and the rescue; the Neon simulator has none. Which star helps, what it restores and one rescue per star are estimates, and stars in older saves count. The care sheet’s sickness chances come from TamaVault’s [Orange Tropics](https://tamavault.com/paradise/orange-tropics/growth-chart/) and [White Glacier](https://tamavault.com/paradise/white-glacier/growth-chart/) charts: 35% on the 2025 shells and 30% for Tropical and Ice characters.

The guide’s own drawings add morning light, field residents playing near placed toys, cell-view details and care effects. My Lab has new room, garden, craft and docking pictures, and the Zoom Arcade adds transitions and feedback to its four games. Neon’s Tama Galaxy view and My Lab’s North American release month were already in the guide. GitHub Copilot’s agent drafted these changes from issue 2; the wording and sources were then corrected.

[Issue 2](https://github.com/Eran-Barak/tama-atlas/issues/2) stays open for its claims without shell-specific sources, among them Neon travel destinations and later-shell unlocks, timings and rewards. [The earlier audit](https://github.com/Eran-Barak/tama-atlas/blob/336403589c39180633baf4a89c13a976de465f71c3efb12b572a451d6127a712/HANDOFF.md#11-known-gaps-in-the-data) records what was checked.

## Steadier simulator check · December 9, 2026

The simulator check that watches a Tama walk on the guide's own field painting now walks it for a minute, as with device pictures, and expects 60 pixels of travel. In 20 seconds a Tama that rested between short strolls sometimes covered under 40 pixels, and the check failed although nothing was wrong (31 pixels on Purple once). In 84 one-minute walks across the seven shells, the shortest was 125 pixels.

## Backups wait out a GitHub delay · December 9, 2026

After the merge of PR #22, **Back up versions** created the new recovery tag but read it back as missing a moment later, so the run failed. A rerun found the tag and passed. The backup now waits and reads again, for about 15 seconds in all, before it reports a version as missing. This applies to a new recovery tag and to the archive branch it uses for older revisions. A tag that never appears still fails the run, and a conflicting tag still fails at once. The version-backups check now covers a tag that appears late and one that never appears. [Recovery guide](RECOVERY.md#where-a-version-lives)

## Copilot Cowork works from a OneDrive copy · December 9, 2026

Copilot Cowork reported that it has no GitHub connection and that its workspace could not read the guide’s GitHub links. It also reported that a zipped copy of the guide in the owner’s OneDrive worked: its Git read the SHA-256 format, and the build and the `quick` checks ran. Its suggested changes to [COWORK.md](COWORK.md) are adopted here, lightly edited: read the OneDrive copy when GitHub doesn’t open, name the revision read, and send changed files or a patch back for a pull request. The handoff skill and the zipped copy are in Documents › Cowork in the OneDrive that Copilot uses. A daily scheduled task refreshes them when `main` has changed and names the revision in `tama-atlas-copy.txt`.

## Preview links for pull requests · December 8, 2026

The owner wanted to try changes on their iPhone before they go live. Each pull request from a branch of this repository now gets a private copy of the site on Vercel, made from the same merge with `main` that the checks test. One comment on the pull request links to it and is updated after each push. Only the website files are uploaded, with the same headers as on Cloudflare. Accounts and code transfers have no server there and say so calmly. The live accounts and tamaatlas.com are never touched. Previews need the repository secret `VERCEL_TOKEN`, a Vercel token limited to the `tama-atlas` project, and a Vercel sign-in to open. The owner added the token on December 9. Vercel’s own GitHub builds are off in `vercel.json`: they could not fetch this repository’s SHA-256 Git format, so each one failed and marked every update red. [Preview workflow](.github/workflows/preview.yml) · [How previews work](HANDOFF.md#publish-and-verify)

## Starting with another AI agent

The [handoff](HANDOFF.md#choose-your-ai-agent) now includes a GitHub Copilot quick start for iPhone, one prompt for all agents and links to the project instructions used by each tool.

Microsoft Copilot Cowork has its own handoff, [COWORK.md](COWORK.md), written as a Cowork skill. Cowork works through websites, OneDrive and documents and can’t run the guide’s build or checks, so the handoff keeps research, reviews and documentation with Cowork and sends code changes to GitHub Copilot’s cloud agent. The handoff’s current release now names the live version from PR #14, `tama-atlas-fb50205dd697`.

## Project handoff and recovery · December 8, 2026

[PR #10](https://github.com/Eran-Barak/tama-atlas/pull/10) shipped the new handoff and version recovery tools. Its deployment passed all 41 live checks for the existing visitor version, `tama-atlas-6ff187559619`. The first backup saved the current main revision (`d457eaf`), then stopped when GitHub denied native tags for older revisions. [Deployment and live check](https://github.com/Eran-Barak/tama-atlas/actions/runs/48113839817) · [First backup run](https://github.com/Eran-Barak/tama-atlas/actions/runs/48113839180)

Backups first try to tag the original commit. When GitHub refuses a historical tag, the repair saves the exact file tree on the `recovery-store` branch under the same version ID. The accompanying record contains only the format version, source commit SHA and original root tree SHA. Confirm the selected version in a successful backup run before using it. Restoring prepares the visitor files in `dist/` on a review branch. Publishing requires a green pull request and a merge. [Backup and restore instructions](RECOVERY.md)

GitHub blocked the original PR backup trigger in this public repository. The replacement runs when the normal **Check a pull request** workflow starts. For a same-repository PR into `main`, it saves the proposed commit and the recorded main base. Working-branch pushes separately preserve their previous and new commits.

A review the same evening found that a restore pull request ran today’s checks on the restored guide, so any older version failed checks for features added after it: undoing PR #12 gave 37 problems in the rules check, and the guide saved after PR 3 stopped it at a missing Gift feature. **Safe to merge?** would have stayed red for nearly every real restore. A restored main-branch version now runs the checks saved with it, the ones `main` passed when it was published. A restored draft keeps today’s checks, because its own were never reviewed. In local drills of both restores, the saved rules, account and simulator checks pass, the account checks against today’s Worker. [Recovery procedure](RECOVERY.md)

The [current handoff](HANDOFF.md) records the live visitor release and open work. The [working rules](AGENTS.md) cover testing and publication, and the [gameplay record](HANDOFF-gameplay.md) gives visitor routes to repeat.

The latest change to the visitor experience in this record is “Tamas keep to the ground” below. Before the simulator releases, [PR #9](https://github.com/Eran-Barak/tama-atlas/pull/9) added illustrated routes across Growth, Foods, Compare, My Tama and Search. The live check recorded 41 passes for `tama-atlas-6ff187559619`. [Deployment record](https://github.com/Eran-Barak/tama-atlas/actions/runs/48084972018)

## GitHub checks on Node 24 · December 8, 2026 (evening)

Every job on GitHub carried a warning that its setup actions ran on the deprecated Node 20. The checks and the Copilot setup now use `actions/setup-node@v6` and `actions/setup-python@v6`, which run on Node 24 (`runs.using: node24` in their `action.yml`; their breaking changes concern npm caching and `always-auth`, which this repository does not use). A failed check's note on the run page now shows its PROBLEM lines or the error it stopped on, instead of 25 lines of traceback. Nothing changes for visitors.

## Tamas keep to the ground · December 8, 2026 (evening)

On the owner’s device a Tama in Field view walks anywhere on the ground, never over trees or water, and the picture slides along with it. With a sprite pack, the simulators’ single walking rectangle crossed jungle, rivers, ponds, cliffs and hedges on every shell. Now Tamas, visitors, toys and poops keep to the open ground traced on each of the nine device field pictures, and the Field view slides only as the Tama nears the edge of the middle of the screen. Water and Sky Tamas keep to open water and the sea of clouds (estimates). Three Forest characters, Roar Young, Panbootchi and Rushraditchi, now show their device sprites on Orange Tropics and White Glacier, and the last two in My Lab. Details, sources and checks: [gameplay notes](HANDOFF-gameplay.md).

## Simulators closer to the device · December 8, 2026 (afternoon)

The owner compared the simulators with their own Tamagotchi Paradise and reported what differed. A Baby now drinks milk only. From Kid on, Cell view shows four cells of the field the Tama grew up in. With a sprite pack loaded, the cell picture no longer jumps between two sizes, and the cells stay inside the screen. The Egg Hunt names the food cells each site finds, so a player can hunt for the food that steers a Kid. On Neon’s New Tamagotchi planet, food shared with Land, Water and Sky now counts for a Kid. In dark mode the name on each shell is readable again, and on the iPhone Duo’s outer screen the line under the zoom buttons fits, Neon’s six zoom buttons share one row and the simulator screen is 6 pixels larger. The simulator check now also runs the device-graphics code, with generated stand-in pictures. Details and sources: [gameplay notes](HANDOFF-gameplay.md). [PR #12](https://github.com/Eran-Barak/tama-atlas/pull/12) published it; the live check passed 41 checks for `tama-atlas-b9ef27dd243d`. [Deployment and live check](https://github.com/Eran-Barak/tama-atlas/actions/runs/48124644688)

## New files in `dist/`

- `fun.js`, `fun.css`: Tama of the day, the Who’s that Tama? quiz, the sticker book with badges, and the growth strip.
- `arcade.js`, `practice.js`, `arcade.css`: the Fun zone (`#fun`) with the Mystery Tama daily puzzle, memory match, growth trivia, Flags practice, UFO shuffle, the mystery egg, trophies, facts and optional sounds.
- `dark.css`: the dark theme. Generated by `tools/build-dark.mjs`; do not edit by hand.
- `extras.js`, `extras.css`: Which Tama are you?, the My Tama card picture, and the hidden parade.
- `zoom.js`, `zoom.css`: the Zoom Arcade, four action games on one pixel screen, and the pictures on its tiles.
- `codes.js`, `codes-data.js`, `codes.css`: the Codes page (`#codes`). The lists of codes are in `codes-data.js`.
- `sim-hub.js`, `sim-data.js`, `sim-art.js`, `sim-core.js`, `sim-touch.js`, `sim.js`, `sim-games.js`, `sim-lab.js`, `sim.css`, `art/sim/index.json`: the shell simulators. Only `sim-hub.js` loads with the page; the rest arrives when a simulator is opened. `sim-touch.js` reads fingers on the simulators' screens.
- `ui.css`: icons, the top bar and navigation, the Fun zone banner, and the short-text helpers (icon facts, picture steps, detail folds).
- `fold.css`: layouts for short screens and sideways screens, built for a folding phone's two screens. It is loaded after every other stylesheet.
- `journey.js`, `journey.css`: the evolution celebration, generations diary, planet-level tracker, mission checklist, rough stage timer, Tama clock, home-page sky and petting.
- `tracker.js`, `tracker.css`: the My Tama raising tracker, collection progress, Quick answers and the `/` search shortcut.
- `sw.js`, `manifest.webmanifest`, `art/icons/`: offline support and install-to-home-screen.

## Features added

- **Illustrated guide routes (Dec 8).** Growth, Foods and Compare share nine pixel landscapes from the simulators. Both comparison layouts link directly to the selected shell’s chart. Each shell-secret diagram pictures its three eligible Young. The food planner shows how many of the five points each serving fills, including alternate Forest readings. My Tama distinguishes recorded stages, predictions and goals. Search uses the existing game art and shell photos to identify activities.

- **Phone play and practice (Dec 8).** All four Zoom Arcade games can pause and resume. Feed and Grow uses the guide’s Land ingredients and food points. The shell simulators distinguish individual held buttons and keep their pixel art crisp during folding. My Lab adds the documented Egg Hunts, field-specific searches, six jobs, three room games and a Playdate button trainer.
- **Guide on iPhone.** Wider touch targets, character routes that use both pages of an unfolded screen, and return focus after Back. Play & care opens the chosen Flags set or UFO run, the appropriate simulator and the relevant page in Bandai’s English manual. Trivia and Mystery Tama acknowledge disputed Neon care tiers.

- **Zoom Arcade.** The rocket tips into turns, scooped fuel travels to the tank, falling food casts a landing shadow and armored germs visibly lose a plate. The replay card gives the next star target.
- **Shell simulators.** Nine habitat views have original landmarks and lighting. Field and food cells have distinct icons. Care actions and minigames give clearer feedback. Neon adds the outer Galaxy view and touch planet selection.
- **My Lab.** Room displays, the garden and craft previews show what a visitor can do or has made. The charging minigame can reach full charge. Crafted downloads stay in My Lab and can be bought in the receiving shell’s shop.
- **Guide.** Growth routes and food points are easier to read. Following a food link from a character or tracker retains its shell and target. Keyboard focus and reduced-motion feedback extend through the guide, Flags, Memory and UFO Shuffle.

- **Easier to find and to tap (Dec 7, afternoon).** From a review of the whole guide on a phone.
  - *Search forgives spelling.* "Kuchipachi" finds Kuchipatchi, "Meowchi" Meowtchi, "Mametchy" Mametchi and "carots" Carrot, and a question such as "how do I get Mametchi" finds Mametchi. It works in the guide's search, the Characters, Codes and Find food boxes, and Mystery Tama's name suggestions. When it had to guess, it says so: "2 close matches for “kuchipachi”".
  - *Bigger targets for fingers.* On phones and tablets the footer links, the growth-stage chips and the small links under charts and lists are at least 40 pixels tall (they were 18 to 30). The text is the same size.
  - *Up-to-date "Updated" date.* The date at the foot of every page now changes by itself whenever the guide changes.
  - *Safer sign-in pages.* Other sites can no longer show the guide inside a frame.
  - *Clearer trophies.* The stars of trophies not yet earned are darker and easier to see.
- **Richer pictures in the simulators and the Zoom Arcade (Dec 7).** Every picture is the site's own drawing; none is copied from the device.
  - *Simulators:* the planet in Space view turns, with seas, forests, clouds and ice to suit the field, and gains a ring, a moon and a satellite as its level rises. Space has a nebula and twinkling stars. The Cell view is a living cell with a wobbly wall that glows gold when the Tama is ready to evolve, and the cells gathered sit in bubbles. The Field and Tama views move: clouds, birds, butterflies, fireflies at night, fish under the sea, falling leaves or snow, and rain when the field is gloomy. Every piece of every minigame that was still a plain block now has a picture, the game cards show the game itself, and the device has a pearly body, a strap loop and glass over the screen.
  - *Zoom Arcade:* a nebula and shaded planets in space, a sky that fades to the horizon with snowy mountains, sunlit hills with small trees and grass with tufts and pebbles, a glowing sun or moon, a room with a window, a picture and a plant at the Tama level, and neighbouring cells inside the Tama. The pictures on the Fun page's arcade tiles match.
- **Touch controls and a bigger zoom dial (Dec 7).** The simulators and the Zoom Arcade can now be played by touching the screen, as well as with the A, B and C buttons and the dial.
  - *In a simulator:* tap the screen for the menu, then tap what you want. Swipe the screen sideways, or pinch it, to zoom between Space, Field, Tama and Cell. Hold the screen for Lab mode. Drag up and down a list; tap a row to light it up and tap it again to choose it, so a shop never buys on the first tap. Swipe right to go back, or tap beside a menu to close it. In Lab mode and Mini Games, slide sideways or tap the arrows.
  - *In the games:* each plays the natural way. Tap the UFO or the card you mean, tap the crying baby, tap two dishes to match them. Tap the left or right of the screen for left or right (two fingers for both in Flags), the left, middle or right to punch a meteorite. Put a finger where the Tama should walk or the cup should go. Hold the screen to rise. Rub the screen from side to side to scrub in the bath, to pet a Garden Tama and for the part-time job.
  - *The dial* is larger, with four marks round it, the level's name in the middle, and − and + buttons on either side that keep turning while held. Turn it round with a finger, as on the device, or slide a finger straight across it. A press is still B and holding it still opens Lab mode. The screen stays as large as before.
  - The hints on the screen speak of tapping on a touch screen ("Tap or B: Evolve", "Rub! or A B A B"), and the first time a simulator opens on a touch screen a short card over the screen says what touch does.
  - *Zoom Arcade:* slide a finger sideways over the picture to zoom through the four levels, flick to move one, tap to zoom in, or pinch. The line under the screen says so.
  - My Lab's arrow keys: left and up go back, right and down go on (right used to go back).
  - New files: `dist/sim-touch.js`, `tools/check-touch.py`.
- **Folding phones and phones held sideways (Dec 6, night).** Built for iPhone Duo's two screens in Safari. It also helps any phone turned on its side.
  - *Open, on the big inner screen:* every game and simulator opens as two pages, like a book. The picture fills the left page from top to bottom, the buttons are on the right page, and the fold runs between the two. A shell simulator's screen is 426 pixels across there (it was 231), with the dial and the A, B and C buttons large on the right. The Zoom Arcade's screen is 541 pixels tall (it was 416), with the four games and your best scores listed beside it; tap one to play it. Flags practice, UFO shuffle, Who’s that Tama?, Memory match, Growth trivia, the Mystery egg, Which Tama are you? and the My Tama card follow the same plan. In Mystery Tama the guesses build up on the left and the box for a name stays at the top right, clear of the keyboard.
  - *Closed, on the small outer screen:* sheets use the whole height. A simulator's screen is 304 pixels across (it was 226), and the dial, the three buttons, the zoom buttons and the line that describes the screen are in view with it. The Flags and UFO scenes are drawn a little smaller so that their buttons fit under them. When a Flags game ends, Play again comes straight after the result.
  - *Closed and sideways:* the same two pages, smaller. A simulator's screen is 254 pixels across (it was 192) and the arcade's is 324 tall (it was 220).
  - Unfolding, turning or folding the phone with a game open rearranges it on the spot.
  - The evolution celebration fits a sideways screen, with the picture beside the words. Before, its “Yay!” button could not be reached on a phone held sideways. A tap beside the card closes it too.
  - On wide screens (the open inner screen, tablets, computers) the Fun page puts the Zoom Arcade and the simulators side by side under today's puzzle, and the home banner puts today's puzzle beside its five quick games. On the open inner screen the shell picker shows all eight in one row, Missions and Levels use two columns, and the sticker book and My Lab Tama Search use the width.
  - Short computer windows (up to 700 pixels tall) open games as two pages as well.
  - The page keeps clear of a camera cut-out and of rounded corners when it is opened from the home screen. Quick taps on game buttons can no longer zoom the page in Safari.
  - The sizes are the ones Apple's WebKit team published for Safari on iPhone Duo. It was built and checked in a test browser at those sizes; it has not been seen on a real iPhone Duo yet.
  - New files: `dist/fold.css`, `tools/check-fold.py`.
- **Copyright review (Dec 6).** The site's own mark, browser-tab icon, home-screen icons and social card are now drawn for it (they were Bandai's Mametchi and character art). The growth charts and solution sheets other players made are no longer copied onto the site: growth routes and planets link to Neo_Mametchi's charts where they are published, and the game guides credit Cyanic and Neo_Mametchi. The care marks are the guide's own. The footer says the guide is unofficial and that Tamagotchi and its characters are © BANDAI; Sources & credits says what belongs to whom. The fonts' licence is included.
- **Zoom Arcade, second pass.** *Biofuel Blast-off*: golden drops, a magnet that pulls fuel in, a shield that takes one knock, a bonus for a rock that only just misses, a bonus every fifth drop of a chain, and a Grand Tour bonus for all seven planets; far-off worlds, shooting stars and speed streaks in the sky. *Poop Scoop*: tap a Tama while it squats (it shows a red "!") to stop it in time, golden poop worth three, a broom that sweeps the whole field, and a field with flowers, butterflies, birds and a sun that sinks towards evening. *Feed and Grow*: each right food in a row is worth one more, six in a row start a five-second fever when only the right food falls, golden food, a heart to win back for a player on a run, and the day moves on to dusk and a starry night as Tamas are raised. *Germ Guard*: small quick germs worth two, big germs that need two bumps and are worth three, a vitamin that clears every germ when it is let through, a heartbeat ring and a trail behind the guard. The score card rains confetti for a new best or three stars and shows the next star's target. Star thresholds are unchanged, so no earned star is lost.

- **Shell simulators** (Fun → Shell simulators, or "Play this shell" on a model's sheet): one simulator for each of the seven Paradise shells, each with its own planet and Tama, plus My Lab. A 128 × 128 pixel screen, the zoom dial (Space, Field, Tama, Cell), buttons A, B and C, and Lab mode. Growth follows the guide's charts: field cells as a Baby, food cells as a Kid, care mistakes and full refills as a Young. Feeding, snacks with their effects, baths, poop and biofuel, Egg Hunt, cooking, the shop with sale days, planet levels and unlocks, 22 missions, travel and souvenirs, sickness, the Grim Gotchi and Tama Stars, breeding with inherited eyes and colour, playdates between two shells, sleep at 10 PM. Runs in real time, or 10, 60 or 300 times faster.
- **Every minigame on each shell's menus**, laid out after the device: Flags, 3 UFOs, Arrows, Walking, Matching, Catch and Shirotamas for Tama Play; Feeding Baby Milk, Delivering Vitamin, Matching Meals, Catching Poo, Cleaning Dust, Punching Meteorite, Cloudy Coin Collection, Fish Matching, Fruit Gathering, Curling, Flee Blackholetchi, Donut-Munching Kuchipatchi, Bouncy Space Jump, Harmonious Concert and Photo Match in the Lab, with the guide's star thresholds and Gotchi Point rewards. Flags, 3 UFOs and Matching replay the device's own pattern sheets.
- **My Lab simulator**: a researcher's room, Egg Hunts, a Tama Search that follows the guide's table (the field and three foods decide who you can meet, with the My Lab exclusives and each field's rare visitor), a Garden for six Tamas, a Craft Room that sprays toys and accessories ten colours, room themes, a part-time job, and one-way gifts of crafted toys to the seven shells.
- **Two looks**: guide graphics for everyone, and the device's own graphics for a visitor who loads their copy of the Paradise Sprite Browser zip. The zip is read on their device and never uploaded; the site itself carries no firmware graphics.
- **Simulator touches after the first release**: the Tama strolls from side to side at Tama level and its cells drift in Cell view; the field picture turns misty with dark poop and grey when the Tama is sick; a first-time hint explains the buttons; Neon Planets' Egg Hunt flock uses its own sprites; Flags practice and UFO shuffle link to the same game on the simulator. The Missions list shows short names with the count beside each, and B opens a mission in full; the on-screen buttons give a short buzz on phones that support it; Lab mode has its own small pictures in guide graphics.
- **A second round on the simulators.** Fixed: after the Grim Gotchi took a Tama, the farewell and the offer of a new egg could come round a second time. The three buttons now answer the moment they are touched, not when the finger lifts, which matters in the fast minigames. Guide graphics got scenery of their own for all nine kinds of field (hills and trees, an underwater reef, a cloud floor with a rainbow, pines, a beach, icy peaks, a crater plain, two little towns), each by day, at sunset and at night, with a path winding through the field. Also: the sweeper is seen clearing the poop; Chef Shirotama is seen cooking; a word and a sound when the Tama is about to poop, so the quick clean can be caught; shooting stars in Space view on the nights the guide names; long names in lists no longer run into the number beside them; Settings keeps its place after a change; coming back to a tab left in the background catches up like reopening; more of the small marks above the Tama's head. With device graphics only: a sleigh in the sky on December 24 and 25. New Year's night has fireworks. My Lab in guide graphics has a painted room in nine colour themes, a workshop for the Craft Room, a fenced Garden, and each field's own scenery on a Tama Search. Loading a sprite pack is quicker: the zip is read in runs of up to 4 MB instead of one sprite at a time (a few hundred reads instead of about 6,000), which should matter most on phones; a fresh load was checked byte for byte against the zip.
- **Minigames in guide graphics have artwork of their own.** Every lab minigame used to sit on a flat colour with stand-in icons. Now each has a painted place and pieces, all simple shapes drawn for this site: a nursery with bunting, shelves and six round baby faces that cry and cheer; a warm sky of clouds and bubbles to hop through; a tiled kitchen with domed dishes; an attic; a sky above the clouds with banks drifting past; a reef with scallop shells; an orchard with four kinds of fruit; an ice sheet with rings, stones and blocks of ice; a photo wall; a stage with curtains and lamps; a bakery with shelves of donuts; a dark hole to escape from. In the Tama's own games the cards have proper backs, the table is a table, the ball is a ball, and the frame around a chosen card no longer hides it. Device graphics are unchanged.
- **Accounts (optional).** A visitor can create an account with an email address and a password of their choice, and their saved progress then follows them to their other phones and computers: tracker and history, collection and favourites, travel and planet notes, game scores, redeemed codes, simulator saves and settings (the light or dark theme stays per device). The guide still works fully without one. Open it from the Account button at the foot of every page or from My Tama.
  - Sign-up asks for a tick: "I am 13 or older, or a parent or guardian is creating this account for me." A privacy page in the same sheet says what is kept, why, where, and how to delete it.
  - The password never leaves the device: the browser scrambles it first, and the server keeps a further scrambled form. Sign-in tries are limited.
  - Progress saves itself about once a minute while you use the guide and when you leave the page. Newer progress from another device loads by itself whenever the page is not in use: just opened, picked up again, or left alone for a minute. If you are in the middle of something, a small bar offers it instead.
  - A device you come back to catches up before anything on it is saved, and a page nobody is touching saves nothing. Without that, a phone picked up again with a simulator still open would save its old game over what you had done on a tablet in between (in the first release it did).
  - Signing in on a device that already has progress asks which to keep, but only if the two really differ. Nothing is saved to the account or taken from it until you choose; leave the question open and the device is signed out again on the next page. (For its first few hours the account could be overwritten while the question was still open. Fixed before anyone had an account.)
  - If another device changes the password, this one is signed out; signing in again carries on where it left off, with nothing asked.
  - A browser that has lost its saved data but still remembers the sign-in gets the progress back by itself. Safari on iPhones and iPads clears a site's saved data after a week without a visit, so this is what an account protects against there.
  - Sign out, change password and delete account are in the same sheet. Deleting erases everything kept on the server at once; the device keeps its own copy.
  - "Forgot your password" sends a link by email to choose a new password. It is switched on in the site's settings, and tamaatlas.com was set up for sending in the owner's Cloudflare account on Dec 6. If sending is ever not set up, the screen says that reset by email is not switched on yet.
  - After asking, a "Check your email" screen says who the email comes from, to look in Junk or Spam (and move it to the inbox before tapping the link), and offers Send it again. The page opened from the link already knows the account, so only the new password is typed; a link that has run out or was replaced says so straight away and offers a new one. The email itself is a plain, clearly signed message whose links all go to tamaatlas.com.
  - A new password is typed twice (creating an account, changing the password, choosing a new one after a reset); a line under the second box says whether the two match, and Show shows both.
  - A new account gets a welcome email with a link that confirms the address; the account sheet shows "✓ Confirmed", or asks to confirm, with Send it again and Change email. A finished password reset counts as confirming too.
  - Change email: a new address for the account, with the same password; other devices are signed out and the new address gets its own confirmation email.
  - "Did you mean …?" under the email box for a near miss of a well-known address (gmial.com, hotmail.con, icloud.co …); creating the account waits for a second tap before keeping a near miss as typed.
  - Smoother: the address typed in one form is ready in the next; the change-password and delete forms have "Forgot your password?"; a save finishing in the background no longer empties a form being filled in; after creating an account, a note asks to check the address shown, since a reset link goes there.
  - The privacy page also says that tries at signing in, signing up or resetting are counted for up to an hour with the internet address they came from, to stop password guessing, and when those counts are erased.
  - After every publish an automatic check (`live-check`) tries the real thing on the live site: it makes a throwaway account, saves from one "device", signs in on a second and finds the save there, changes the password, signs out and deletes the account. It also confirms that the site is serving the version just published.
  - New files: `dist/account.js`, `dist/account-boot.js`, `dist/account.css`, `worker/account.js`, `worker/schema.sql`, `tools/check-account.mjs`, `tools/check-account.py`, `tools/check-live.mjs`, `tools/d1-local.mjs`. A new Cloudflare database, `tama-atlas-accounts`.
- **Helpers of the site's own in guide graphics.** The helper in every lab minigame, the sweeper, the egg hunters, the cook and the My Lab researcher were all one plain stand-in. They are now one small robot designed for this site (a round head with a dark visor and two lit eyes, an aerial, stubby arms) dressed for each job: a cook in a tall hat, a diver in a bubble helmet with a snorkel, a photographer with a beret and camera, a player on stage with a bow tie and baton, a baker, a flier with goggles and a scarf, a fruit picker with a straw hat and basket, a sweeper with a headband and broom, an egg hunter with a net, a researcher with a clipboard, a courier with a cap and capsule. Each has poses: idle, blinking, an arm up, cheering with a hop, and an "oops" face. The donut game's nibbler is a small grey mouse and the dust game's trapped creatures are balls of fluff. None of them copies a character from the device. Device graphics are unchanged.
- **Growth trivia fits phones.** A question with long names in its picture answers could push the sheet wider than the screen: about 1 question in 50 on a 390-pixel phone, about 1 in 6 on a 320-pixel one. Answers now shrink and wrap, and go one per row on phones up to 384 pixels wide. Tested with all 186 character names at thirteen widths: none is broken in the middle of a word and nothing overflows.
- **Growth trivia** has three more kinds of question, all drawn from the guide's tables: travel souvenirs, three-star scores in the Lab minigames, and which shell lacks Flags or 3 UFOs. **Memory match** rates a finished board with one to three stars.
- A **Caretaker** trophy for raising an adult in a simulator. The Fun banner on the home page now has a Simulator button where Growth trivia was (trivia is still on the Fun page). Simulator saves are part of backup and device sync.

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
- **Fun zone** (`#fun`, star button in the top bar, strip on the home page). Each game also opens by link, for example `#fun/mystery`.
  - **Mystery Tama**: one adult a day, the same for everyone, six guesses. Each guess shows whether the field, the Young and the care level match, and whether the name is earlier or later in the alphabet. Streaks are saved, the result can be shared as a spoiler-free grid, and there is unlimited practice.
  - **Memory match**: pairs of adult sprites in three sizes, with best scores.
  - **Growth trivia**: ten questions a round, generated from the guide's own charts and food tables plus 17 checked facts. Every answer links back to its route.
  - **Flags practice** and **UFO shuffle**: practice versions of the two Lab minigames that follow the pattern sheets (the three flag sets with their feints, and the 15-run UFO cycle). They work with keys as well as taps.
  - **Mystery egg**: tap to hatch a suggestion for what to raise next, chosen from adults not yet marked as raised.
  - Trophies for the games, a "Did you know?" card, and sounds that are off until switched on.
  - **Which Tama are you?**: three questions (home, food, care style) that lead to the adult those choices produce in the growth charts. All 144 outcomes link to their real route.
  - **My Tama card**: a 1080 × 1350 picture of the collection, badges and best scores, drawn on the device, to save or share. Nothing is uploaded.
  - Hidden: tap the logo five times for a Tama parade.
- **Evolution celebration**: marking the adult in My Tama plays a short Young-to-adult reveal with confetti and names any badge just earned.
- **Generations diary** (My Tama): every finished run is logged with its adult, model, dates and care counts, shown as a family line. Entries can be removed.
- **Planet level** (My Tama): a level stepper with what the next level needs, a level ladder per model built from the guide's own unlock data, and a 22-mission checklist. Only unlocks the guide can source are listed.
- **Rough stage timer** in My Tama (Baby about 1 hour, Kid about 26, Young about 24), marked as approximate.
- **Tama clock** on the home card: whether Tamas are awake, with wake and sleep times, plus notes on special days. The home banner shows snow in December, shooting stars on shooting-star nights and a moon at night.
- **Petting**: tap a character portrait for a hop and a heart.
- Search finds the games; Quick answers gained a "Fun zone and progress" group.
- Backups and device sync now carry the game scores, the diary and the planet level too.
- **Dark mode shows true sprite colours.** The old dark mode inverted the whole page and then inverted pictures back, which turned yellow and red sprites beige (Mametchi, for example). Dark colours now come from a generated stylesheet and pictures are left alone. Everything else looks the same as before. The Flags and UFO scenes, the eggs and the home banner keep their real colours, so the white flag is white in dark mode.
- **Fun zone is now easy to find.** It is a highlighted tab in the main navigation (with a dot when there is something new today), a colourful banner near the top of the home page with today's puzzle and five quick games, and a small invitation at the foot of every other page.
- **Navigation with icons.** Every tab has an icon. On phones the tabs look like an app's tab bar and stay on screen while scrolling.
- **Less to read, more to look at.** Page introductions are one short line. Explanations became icon facts and picture steps, with the full wording one tap away under an "i" fold. Across the main pages the words inside sentences dropped by about a third (969 to 653), long text blocks went from 18 to 4, and icons and pictures rose from 167 to 265.
- A set of 43 hand-drawn icons, used in navigation, page titles, tabs, section headings, buttons and facts.
- **Zoom Arcade** (card at the top of the Fun page, "Arcade" in the home banner, `#fun/zoom`): four action games with almost nothing to read. The device's zoom dial has four levels, and each level is a game about that level. Turn the dial, pinch, or use the keys to move between them. Each game also has its own tile and link.
  - **Biofuel Blast-off** (Space, `#fun/blast`): hold to fly the rocket, collect fuel drops, dodge asteroids and visit the seven travel planets in the order they unlock.
  - **Poop Scoop** (Field, `#fun/scoop`): tap or swipe poop before it goes dark. Fresh poop fills the rocket's biofuel tank for the next Blast-off; dark poop does not, as in the missions list.
  - **Feed and Grow** (Tama, `#fun/feed`): catch only the food shown and the Tama grows into that food's line. The three lines are Tama Land's: meat, carrot, and worms or bugs.
  - **Germ Guard** (Cell, `#fun/guard`): swing the guard cell into the germs, and let suns and rice balls through. Five of each is "Perfect care".
  - A hand acts out each game's one gesture before the first touch. Every game works by touch, mouse and keyboard. Up to three stars per game, best scores saved with the other Fun zone scores, a new trophy (Arcade star), and a short fact from the guide on each score card.
  - All the art is original pixel art drawn in code. No Bandai artwork is used in the arcade.
- Scores on the Fun page's tiles and the trophy shelf now update as soon as a game closes.
- **Codes** (`#codes`, a new tab between Characters and Fun): the 39 Lab codes from Tama Lab Stickers.
  - Each code sits on eight tiles in two groups of four. Number tiles are tinted, so a 0 or a 1 is never read as a letter, and the page says that no code uses the letter O or I.
  - Cards are grouped by field and planet and use the guide's own character pictures. Tapping a character opens its raising route. A plus sign marks a second home (Mametchi: Land, plus Tamagotchi Planet).
  - The menu steps for typing a code in are shown as a row of chips. What a code does is three short facts, with the longer wording and the sources under "About Lab codes".
  - Search by character, by field or planet, or by the code itself. A search has its own link, for example `#codes/lab/all/Mametchi`.
  - Tick a code off once it is typed in. Ticks are saved in the browser, count towards "12 of 39 done", can be hidden, and travel with backups and device sync.
  - A character's own sheet now shows its Lab code. Guide search has a Codes group (by character, by code, or the word "codes"). Quick answers gained "Where do I type a code?".
  - The Shop tab is built and tested but switched off: shop codes with prices, filtered by Food, Snacks, Deco and Toys. `SHOP_CODES` in `codes-data.js` stays empty by the owner’s decision ([owner decision and release record](HANDOFF-first-task.md)).
  - Nine new icons (key, microscope, bag, cone, hat, glasses, bow, slide, ball), 52 in all.
- **Top bar for eight tabs.** One row with the logo and Search from 1,161 px wide. From 821 to 1,160 px the tabs sit under the logo. Up to 820 px (was 640) the tabs are icons above small labels. Measured at 44 widths from 320 to 1,920 px: nothing overlaps and nothing scrolls sideways.

## Fixes

- **Folding back to a phone screen.** Shell simulators and My Lab keep their canvas inside the dialog while the layout changes. The Arcade keeps the current game frame visible during its resize, including after replay, and touch targets follow the visible controls.

- In dark mode, Flags practice showed the white flag as black. Fixed with the dark-mode rebuild.
- UFO shuffle lit up one UFO before the pick: a UFO's blue rim turned lighter when it was under the pointer, when it had been tapped last, or when the game put the keyboard focus on it. It looked like a giveaway. The ships now have no hover or focus colours, and the game focuses the scene instead of a ship.
- For the same reason, the silhouette quiz, trivia, Flags practice and memory match no longer start with one answer button focused, and hover feedback on answer buttons is limited to devices with a real pointer.
- In dark mode, short pages had a light band under the footer. Fixed.
- Printing from dark mode now always prints the light version.
- Who’s that Tama? showed the full-colour sprite instead of a silhouette in dark mode. Fixed.
- On phones narrower than 375 px the last tab ("Characters") dropped to a second row. Fixed.

- Character filters and search placeholder no longer clip on phones.
- Top bar no longer overflows between 761 and 1400 px wide.
- Compare defaults to showing differences only.
- Double slash removed from the TAKEPARA & SHINAKO source link.
- Images load lazily.

## Maintenance notes

- Every check in one command (Dec 7, night): `node tools/check-all.mjs`. It rebuilds the generated files, starts a test copy of its own, runs the checks one at a time and ends `ALL CHECKS PASSED` or names the ones that failed. `quick`, `accounts`, `games`, `ufo`, `site` and `fold` run a part; `--list` shows them. A new check script has to be added to its `CHECKS` list.
- Pull requests are tested on GitHub before anyone merges them (Dec 7, night): `.github/workflows/check-pr.yml` runs `tools/check-all.mjs` on the site as it would be after merging, and its last job, "Safe to merge?", gives the answer. It also leaves a note when a pull request touches publishing or server settings or adds pictures. Nothing is published until the merge.
- `CHATGPT.md` (Dec 7, night) is the handoff for ChatGPT: how it gets the repository, how its work reaches the site, the bar for facts, a first task and larger ones. `AGENTS.md` gained the "no source, no fact" rule and a "Code Review Rules" section for assistants that review pull requests.
- To test: `node tools/dev-server.mjs`, then `python3 tools/check-site.py` (must end with `problems: 0`). See `HANDOFF.md`.
- After changing `zoom.js` also run `python3 tools/check-zoom.py` (a robot plays every arcade game; must end with `problems: 0`). Zoom Arcade scores are saved inside `paradise-arcade-v1`, under `zoom`.
- After changing a game's or a sheet's layout, `fold.css`, or the way the arcade or a simulator sizes its screen, run `python3 tools/check-fold.py` (the guide at a folding phone's two screens, a phone on its side and a short laptop window; must end with `problems: 0`). See the [gameplay and fold record](HANDOFF-gameplay.md).
- After changing how the simulators or the Zoom Arcade answer touch, or the simulators' dial, run `python3 tools/check-touch.py` (plays them with fingers; must end with `problems: 0`).
- After adding or changing a code in `codes-data.js` run `node tools/check-codes.mjs` (must end with `problems: 0`). It checks the shape of the lists, not whether a code works on a device.
- After changing files in `dist/`, run `node tools/build-offline.mjs`. It rebuilds `dark.css` from the light stylesheets and restamps `sw.js` so returning visitors get the update. See the [working rules](AGENTS.md).
- Browser storage keys: `paradise-my-tama-v1` (tracker), `paradise-raised-v1` (collection), `paradise-theme`, `paradise-start-dismissed`, `paradise-timer-alert`, `paradise-quiz-best-v1`, `paradise-arcade-v1` (game scores, sound setting, puzzle state), `paradise-history-v1` (generations diary), `paradise-planet-v1` (planet level and missions), `paradise-codes-v1` (codes ticked as done). `BACKUP_KEYS` in `tracker.js` lists what backups and device sync carry.

## Data checks

December 7, 2026 (first ChatGPT task): My Lab’s edition card adds the North American release month announced by Tamagotchi US. Bbmarutchi’s sheet and the simulators use TamaVault’s community-reported intervals of 5 minutes for Hunger and 10 for Happy. Jade Forest’s guide and simulator shop offer Random Boba from planet level 6. The Codes check rejects a populated shop-code list. The 39 Lab codes remain available.

December 7, 2026 (review before the first task). Another assistant’s proposed fact list was reviewed item by item. The three supported additions shipped subsequently in [PR #4](https://github.com/Eran-Barak/tama-atlas/pull/4). Unsupported or misplaced claims included “Spacey Land” as a Neon destination, a scheduled black-hole event, a Happy bonus from a Golden Peach and a Tama Star rescue. Drain rates for Tropical, Ice and Neon characters remained unverified. The [first-task record](HANDOFF-first-task.md) gives the sources for the three additions. The [current handoff](HANDOFF.md) records the evidence gaps.

December 5, 2026 (Codes): the 39 Lab codes were read three times from Tamagotchi Center's Lab sticker list and the readings compared character by character. They agree. Eleven of them (the original Land, Water and Sky characters) are also on a second published list, allthings.how's, dated November 22, 2025, with the same codes. None was tried on a device, and the page says so. The fields and planets on the cards come from the guide's own growth charts; they match the sticker list for every character except that the list leaves the Forest off Kuchipatchi. One name needed care: the list writes "Potsunentchi" beside its Tropics picture and the place Tropics. That is the guide's Tropical Potsunentchi, not the Land adult, so the card carries that name. What a Lab code shows, where the stickers come from and that a code can be reused are from Bandai's Tama Lab Sticker news post and its English FAQ. The menu steps are Tamagotchi Center's. The 125 shop codes on Tamagotchi Center's shop list were read and compared the same way (107 are also on the second list) but are not in the repository; see `HANDOFF.md`.

December 5, 2026 (Zoom Arcade): every fact the arcade shows comes from the guide's own pages. Poop becomes travel biofuel and dark poop does not count (Play & care, missions). Uncleaned poop can cause illness, and sickness is treated in Cell View (Care thresholds). A rice ball marks a full Hunger refill and a sun a full Happy refill, and five of each with no care mistakes is perfect care. Food eaten as a Kid decides the Young; meat, carrot and worm are Tama Land's three food cells. The seven planet names and their order match the travel table. `tools/check-zoom.py` rechecks the planet names and food cells against the data. The games' own rules (six dark poops end a round, three hearts, star scores, fuel amounts) are game design, not device facts, and are not shown as facts.

December 5, 2026 (second pass): all 198 names match Bandai's official character list. The nine growth charts, food tables, Flags, UFO and Matching patterns, Lab game ranks, souvenirs and sleep windows match the Neo_Mametchi and Cyanic sheets in `art/`. Release dates and prices match Bandai's announcements. Planet levels, space travel and game unlocks match the Tamagotchi Wiki's "Unlocks and Missions" page; that page lists Jade Forest's third field as Sky, while Bandai's FAQ says Land then Water, and the guide follows Bandai. Stage lengths agree with TamaVault and a mimitchi.com growth log. The two Tamagotchi Planet notes (Fluffy and Tama Young) were rewritten to say which sources agree with the chart and which reverse it. Still unpublished anywhere: Hunger and Happy drain rates for Tropical, Ice and Neon characters, and the full level-by-level unlock lists for Orange, White and Neon.

December 5, 2026: rechecked against Bandai's English FAQ (battery, languages, field capacity, codes, My Lab), Bandai's Japanese Lab research notes 12 and 17 (sale days, shooting stars, the golden peach), TamaVault (care-mistake cap of six, sleep windows, Ice growth chart) and Neo_Mametchi's Ice and Tropics charts. No errors found.

December 4, 2026: the 22 My Lab exclusives on Neo_Mametchi's "Obtaining My Lab Exclusive Characters" sheet match the guide's gene list (8 Land, 3 Water, 3 Sky and 3 Forest on New Tamagotchi Planet; 2 on Cosmic; 3 on Tamagotchi Planet). The Tama Search sheets list every adult of each field's four Young families, which matches the growth charts.


The growth charts for all nine fields and planets, the Lab game ranks and rewards, and the space travel souvenirs were compared with the Neo_Mametchi sheets (then kept in `art/charts` and `art/play/reference`; since Dec 6 linked instead). No differences were found.
