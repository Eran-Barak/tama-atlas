# Gameplay and guide update

Use this note to reproduce a visitor’s route or inspect the evidence behind a simulator rule. Read the [current handoff](HANDOFF.md) for release procedures and outstanding work. The [first-task record](HANDOFF-first-task.md) covers the earlier facts and the owner’s shop-code decision.

## Releases covered

| Visitor change | Release record |
| --- | --- |
| Illustrated habitat choices, growth routes, food planner, My Tama and search | [PR #9](https://github.com/Eran-Barak/tama-atlas/pull/9) merged as `13b824d`. All 18 checks passed, followed by 41 live checks for `tama-atlas-6ff187559619`. [PR checks](https://github.com/Eran-Barak/tama-atlas/actions/runs/48081639872) · [Deploy and live check](https://github.com/Eran-Barak/tama-atlas/actions/runs/48084972018) |
| Phone controls, My Lab activities, game practice and guide navigation | [PR #8](https://github.com/Eran-Barak/tama-atlas/pull/8) merged as `bd6e277`. The live check confirmed `tama-atlas-00b63fa5ab28`. [Deploy and live check](https://github.com/Eran-Barak/tama-atlas/actions/runs/48073722924) |
| Neon Galaxy, guide graphics and the two fold/replay fixes | [Gameplay, PR #5](https://github.com/Eran-Barak/tama-atlas/pull/5) · [WebKit folding, PR #6](https://github.com/Eran-Barak/tama-atlas/pull/6) · [Arcade replay, PR #7](https://github.com/Eran-Barak/tama-atlas/pull/7) |

## How to recheck the illustrated guide

| Start here | What to try |
| --- | --- |
| [Compare models](https://tamaatlas.com/#compare) | Choose **All at a glance**, then open Neon’s New Tamagotchi habitat. The chart should select Neon and the same planet. Try it folded and unfolded. |
| [Jade Forest food planner](https://tamaatlas.com/#foods/jade/forest/0) | Add Warm Buns (+4), fold or rotate, then add Peking Meat (+1). The picture should show both servings and a full cell. Undo should return the same plan to four points. |
| [Pink Land growth](https://tamaatlas.com/#growth/pink/land/0/guided) | Find Chodracotchi. Each of its three Young portraits on the chart should open that Young’s feeding route. Open the character’s source details to read why the published charts differ. |
| [My Tama](https://tamaatlas.com/#tama) | In a fresh browser profile, start a Blue Water run with Irukatchi as the goal. Its food link should open the Water planner with Irukatchi still selected. An unidentified Young should keep an unknown portrait until the player records its form. |

The committed [site check](tools/check-site.py) compares each shell secret’s displayed Young with the guide data, checks all 21 shell and habitat links in both comparison layouts, and follows the Blue Water goal into Foods. [Folding](tools/check-fold.py), [touch](tools/check-touch.py) and the other browser checks run in Chromium on GitHub. The 41 production checks primarily exercise deployment, accounts and sync. Gameplay verification also requires a walkthrough of the changed controls or route.

For PR #9, separate release walkthroughs covered 336 standard adult-to-food placements across 21 shell and habitat combinations, all 36 food branches, and the final guide in WebKit at 382 × 580 and 951 × 585. They used emulated screens and temporary visitor data. The broader counts describe that release review. Physical iPhone Safari, real hinges and play on a Tamagotchi device still require hands-on checks.

## Zoom Arcade and shell simulators

Each Arcade game uses its own feedback for game actions. Replay cards show the next star target. Reduced motion uses steady danger signals and score feedback. The guide’s artwork includes nine habitat landmarks, distinct food and field cell symbols and a cached cell membrane. Walking ends even if the treasure is missed. Flee Blackholetchi can now reach full charge.

On Neon only, Galaxy sits one dial step outside Space. The existing four zoom indices and saved shell records retain their meanings. The simulator lets a Baby or Kid move to an unlocked planet. Visitors can use the dial, buttons or touch. Bandai gives the order of the planets and the stage rule. The exact unlock levels used in the simulator are estimates. Space Travel shows Sweet Planet, the destination illustrated in the manual. [Neon manual, pp. 10–13](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf#page=10) · [Bandai FAQ](https://tamagotchi-official.com/us/series/paradise/faq/)

## My Lab and the guide

My Lab gives immediate feedback in the craft room, Egg Hunt, charge game and garden. A downloaded craft stays in My Lab and is offered in the receiving handheld’s shop. The simulator uses an estimated price. Previously owned toys stay owned. [My Lab manual, p. 26](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=26)

Golden Peaches in the simulator require a perfect Egg Hunt on Orange Tropics or White Glacier. Repeat trips to a documented destination can complete its souvenir pair. For Neon, the simulator labels the Sweet Planet reward generically because the specific souvenirs have not been verified. [Bandai research note 17](https://tamagotchi-official.com/jp/series/paradise/news/01_1552/) · [TamaVault snack guide](https://tamavault.com/paradise/food-guide/snacks/)

The guide carries the active shell and target into food and character routes. The tracker offers secret results only for the eligible Young. The route review covered 336 standard adult routes across 21 shell and habitat combinations, 63 food categories, 210 ingredient entries and 22 My Lab gene outcomes. Source disagreements and undocumented timings remain identified in the guide.

The existing simulator, touch, game, folding-screen and page checks cover the public entry points. The committed checks exercise an interrupted simulator load, Galaxy on an existing Neon save, stage restrictions and game completion. Real-device timing and graphics remain best checked in Safari on a phone.

## WebKit fold and replay check

WebKit 26.5 briefly left the wide-screen simulator canvas at 426 pixels when folding to a 382 × 580 viewport. The shell now fits its dialog at every intermediate width. My Lab preserves its 5:4 screen and the Arcade retains a painted frame during resizing. The fold test covers both shell shapes and forces the previous width synchronously. A phone-sized WebKit pass opened Galaxy and the My Lab menu and played and replayed Poop Scoop across 382 × 580 and 951 × 585 screens with reduced motion.

The production replay walkthrough also found a brief 26-pixel overflow when Poop Scoop folded after a second round. The Arcade now limits the frame to the available width and positions the controls as percentages of the 150 × 220 screen. The fold check compares their rectangles with the visible canvas while forcing the previous wide-screen size.

## Phone gameplay and device controls, December 8

Play & care opens the relevant illustrated page of each English manual. Flags and 3 UFOs open the selected set or run for practice. Closing the practice returns to the guide’s current selection. Shooting and Hockey are documented as games for two compatible physical devices.

The seven handheld simulators and My Lab draw on their native pixel grids. Individual touch and keyboard holds can be combined and released independently. Cancelling a gesture clears it. Neon Bouncy Space Jump uses original space scenery and star platforms. Curling accepts dial steering. Flags, 3 UFOs and Matching reuse the reward bands credited in the guide. Timings and star thresholds that the sources leave open are marked as practice estimates. [Neon manual, p. 23](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf#page=23) · [Orange and White manual, p. 21](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_tropics_glacier_IS_EN.pdf#page=21)

My Lab has four Egg Hunt games, three travel games tied to their documented fields, six part-time jobs and three games for an invited room guest. A second meeting can unlock a garden invitation. The visitor chooses a resident when replacing one in a full garden. Playdate practice teaches the light sequence and one-button or two-button answers. The simulator offers one-finger equivalents for the chords. Round lengths, encounter odds and unreported rewards are practice estimates. [Room games, p. 9](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=9) · [Fieldwork, pp. 11–13](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=11) · [Garden, p. 18](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=18) · [Jobs, pp. 20–21](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=20) · [Playdate, p. 29](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=29)

Zoom Arcade remains a set of four original fan games. Feed and Grow reads Land ingredient values and Young names from the food and growth guides. Players can pause a round, fold the screen and resume. Scoop banks earned biofuel when leaving early. Other Fun zone activities now handle interrupted practice, picture credits and disputed care tiers. Course-specific practice scores belong to the website. [Land growth chart](https://tamavault.com/paradise/pink-land/growth-chart/) · [Food cells](https://tamavault.com/paradise/food-guide/food-cells/)

The short-screen layout keeps the navigation tappable. The unfolded character sheet places the route pictures and field information beside the feeding and care steps. Back restores focus to the control used to open a nested sheet. The responsive checks cover folding, rotation, split windows and unequal safe areas. Phone tests use browser emulation.

## Illustrated guide routes, December 8

The nine field and planet previews are crops of the guide’s original simulator landscapes. Regenerate the single sheet with `node tools/make-art.mjs --habitats`. The guide displays it without loading the simulator. In Compare, every available habitat links to its model’s growth chart. The phone table reads in unlock order.

Growth diagrams use the existing character credits and field data. For a shell-exclusive adult, the Young column shows every eligible Young and the chart links each one to its feeding guide. Food servings are grouped in the five-point plan. If a serving goes over the goal, or a Forest source switch changes the total, the text gives the actual total. Neutral routes show an example of tied cell counts.

My Tama marks the current stage, planned Young and adult goal or prediction. An unrecorded Young or adult has an unknown portrait. The guide search uses each activity’s Fun zone artwork, simulator shell photos and Quick answers topic icons. For Chodracotchi the source fold explains that [Neo_Mametchi’s illustrated Land chart](https://www.fuzzy-n-chic.com/images/landparadise_growthchart.jpeg) connects Roar, Toddle and Lick Young, while [TamaVault](https://tamavault.com/paradise/pink-land/growth-chart/) lists Lick alone. The site checks cover all seven secret-route portrait groups and all 21 model and habitat links in both comparison layouts.

## Simulator fixes from the owner’s own device, December 8 (afternoon)

The owner compared the simulators with their Tamagotchi Paradise, on the iPhone Duo’s outer screen (382 × 580) in dark mode with their own sprite pack loaded, and reported what differed. What changed:

- **A Baby drinks milk only.** The Food menu of a Baby offers Baby Milk alone, and `TSIM.feed` refuses any other food for a Baby and Baby Milk for any later stage. The source is the owner’s device.
- **Four field cells from Kid on.** Cell view now shows four cells of the field the Tama grew up in, where it showed one: the four matching cells that made it evolve. Bbmarutchi, which never found four, keeps its Baby cells. Sources: the owner’s device; TamaVault, “Four matching cells evolve your Baby into that field’s Kid” ([food cells](https://tamavault.com/paradise/food-guide/food-cells/)); a player’s log, “After they change they have only the elements from the area that will determine what set of characters you will get” ([Mimitchi](https://mimitchi.com/html/tamaparadise_logs2.html)).
- **A steady cell picture with a sprite pack.** The device’s `cellbg` is 256 pixels square with two frames drawn at different sizes. The simulator showed the second frame every fourth beat, so the view jumped between a near and a far look. It now keeps the first frame and drifts slowly. Four organelles sway near the corners. The cells sit in an even grid between the name and the line at the bottom (four field cells make a 2 × 2 square) and each sways inside its own square, so none can leave the screen or slide under a word. The guide graphics keep their big living cell. The device’s `cellbig` (64 × 64, three frames, one per field) is loaded but not drawn: what it shows on the device is not known.
- **An Egg Hunt that says what it finds.** Volcano and Spring are a list. Each row shows a food from that site, and the box below names the food cells its eggs hold on the current field, from the `hunt` of each ingredient in the food data. Every field’s two sites together cover all three food cells, so a Kid can be steered to any Young. The Food menu’s “+N Meat” line now appears only for a Kid, the only stage whose food points count ([TamaVault](https://tamavault.com/paradise/food-guide/food-cells/): “Food cells accumulate as you feed during the Kid stage”).
- **New Tamagotchi food counts.** Neon’s New Tamagotchi planet shares ten ingredients with Land, Water and Sky. `TSIM.foodInfo` took the first field that listed an ingredient, so a New Tamagotchi Kid gained no food points from them, hunted or bought. It now looks in the Tama’s own field first.
- **Readable shell names in dark mode.** Dark mode darkened the ink of the name printed on every shell except White Glacier, which sets its own, so the name turned pale grey. Each shell now sets its ink.
- **The line under the zoom buttons fits.** On the outer screen its second line ended 5 pixels below the sheet, and Neon’s sixth zoom button (Lab) wrapped to a row of its own. On short upright screens the gaps round the buttons are now 2 pixels tighter and Neon’s zoom buttons slimmer, so all six share one row. The short-screen reserve is 266 pixels, so the simulator screen grew from 296 to 302 pixels on the outer screen (293 with two windows side by side). The fold check now requires that line in view on Pink Land and Neon Planets. Every hint, Galaxy view’s included, fits its two lines at 382 × 580.

The owner’s remark that the Tama “is capable of roaming around outside of original boundaries” turned out to concern the Field view, on every shell. See the next section.

## Tamas keep to the ground, December 8 (evening)

**What the owner’s device does** (their answers on December 8, 2026): in Field view the picture slides along with the Tama, the Tama walks anywhere on the screen (up, down and side to side), and it never walks over trees or water. In the simulator it did, on all shells: with a sprite pack, the one walking rectangle (`WALK`, x 40 to 472 and y 250 to 330 of the 512-pixel picture) ran into the jungle on Orange Tropics, the river on Land, the pond in the Forest, the cliff on New Tamagotchi and the hedges and houses of Tama Town.

**What changed.**
- `GROUND` in `sim.js` holds the open ground of each of the nine device field pictures, traced on the owner’s sprite pack (Paradise Sprite Browser by catalystwyrm; four of the thirteen pictures repeat between collections). Tamas walk only there, in straight lines that stay on the ground. When a field or graphics change brings new ground, every Tama drops where it was heading and steps onto the ground if it stands off it (the first check run caught a Tama finishing a walk planned on the previous field). Toys stand at four places spread across the ground, and poops and visiting Tamas land on it. Saved poop places keep their meaning (0 to 1 across the area).
- Water Tamas keep to the open water under the surface, and Sky Tamas to the sea of clouds. These two are estimates: the owner’s answer was about trees and water on land. A statue in Tropical and the fountain in Tama Town are kept clear.
- The Field view now slides only to keep the Tama’s feet inside the middle of the screen (x 36 to 92, y 60 to 104), so the Tama walks about the screen as on the device. It starts centred on entering the Field view or changing field. Guide graphics keep the old band and toy places.
- `tools/sim-data/ground.py` draws the traced ground over a local pack for review. The pictures it writes stay outside the repository.

**Forest characters.** The sprite builder had left three groups unnamed in the Tropical/Glacier collection: Roar Young of the Forest, Panbootchi and Rushraditchi. Orange Tropics and White Glacier raise them in the Forest field, so with a sprite pack they fell back to guide pictures. All six parts of each have the same shapes, frame for frame, as in Jade Forest; only the colours differ a little. They are now identified (`"via": "jade"` in `chars_tropical.json`), and Panbootchi and Rushraditchi also in the Neon and My Lab collections, where My Lab’s Tama Search meets them. Rebuilding `sim-data.js` changed no other character’s sprites or face placement.

**Checks.** The simulator check walks every device field for a minute with toys, poops and three visitors, against the traced outline itself, and requires the Tama to roam and move about the screen. With guide graphics it checks the old band. Run against the old walking code it reports the jungle, river and pond positions. The rules check requires sprites for every Kid, Young and adult a shell can raise and every adult My Lab can meet.

**Open.** Where the device puts toys in each field is unknown; the four places are spread evenly across the ground. The device’s `cellbig` picture (sprite 132) is not a cell: it is a 64-pixel egg hatching in three frames, and nothing in the simulators needs it.

`tools/check-sim-rules.mjs` covers the Baby’s food, all nine fields’ hunt sites and a Kid fed a hunted ingredient. `tools/check-sim.py` covers the Baby’s Food menu, an Egg Hunt from the Field menu to feeding, and the four field cells. It also has a new sprite-pack phase. The test serves generated stand-in pictures (plain blocks, no Bandai art) as if the site carried a pack, so the device-graphics code runs. It checks that the cell picture keeps one frame, that every cell stays inside the screen, and that the Tama stays inside the screen in the Field and Tama views. Until now every check ran with guide graphics only. A real pack still needs a look on the owner’s phone.
