# Gameplay and guide update

This note updates the simulator, Zoom Arcade and research sections of the original handoff. The first task is recorded separately in `HANDOFF-first-task.md`.

## Zoom Arcade and shell simulators

Each Arcade game uses its own feedback for game actions. Replay cards show the next star target. Reduced motion uses steady danger signals and score feedback. The guide’s artwork includes nine habitat landmarks, distinct food and field cell symbols and a cached cell membrane. Walking ends even if the treasure is missed. Flee Blackholetchi can now reach full charge.

On Neon only, Galaxy sits one dial step outside Space. The existing four zoom indices and saved shell records retain their meanings. The simulator lets a Baby or Kid move to an unlocked planet. Visitors can use the dial, buttons or touch. Bandai gives the order of the planets and the stage rule. The exact unlock levels used in the simulator are estimates. Space Travel shows Sweet Planet, the destination illustrated in the manual. [Neon manual, pp. 10–13](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_neonplanets_IS_EN.pdf#page=10) · [Bandai FAQ](https://tamagotchi-official.com/us/series/paradise/faq/)

## My Lab and the guide

My Lab gives immediate feedback in the craft room, Egg Hunt, charge game and garden. A downloaded craft stays in My Lab and is offered in the receiving handheld’s shop. The simulator uses an estimated price. Previously owned toys stay owned. [My Lab manual, p. 26](https://tamagotchi-official.com/manual/toy/paradise/paradise_web_manual_mylab_IS_EN.pdf#page=26)

Golden Peaches in the simulator require a perfect Egg Hunt on Orange Tropics or White Glacier. Repeat trips to a documented destination can complete its souvenir pair. For Neon, the simulator labels the Sweet Planet reward generically because the specific souvenirs have not been verified. [Bandai research note 17](https://tamagotchi-official.com/jp/series/paradise/news/01_1552/) · [TamaVault snack guide](https://tamavault.com/paradise/food-guide/snacks/)

The guide carries the active shell and target into food and character routes. The tracker offers secret results only for the eligible Young. The route review covered 336 standard adult routes across 21 shell and habitat combinations, 63 food categories, 210 ingredient entries and 22 My Lab gene outcomes. Source disagreements and undocumented timings remain identified in the guide.

The existing simulator, touch, game, folding-screen and page checks cover the public entry points. The new checks exercise an interrupted simulator load, Galaxy on an existing Neon save, stage restrictions and game completion. Real-device timing and graphics remain best checked in Safari on a phone.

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
