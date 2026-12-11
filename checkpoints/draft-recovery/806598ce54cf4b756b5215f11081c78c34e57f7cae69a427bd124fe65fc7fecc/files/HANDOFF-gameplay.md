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
