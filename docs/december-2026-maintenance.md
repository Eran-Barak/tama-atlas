# December 2026 maintenance notes

## Saved progress and navigation, December 11

Playing a shell in one tab used to overwrite another tab’s shell or My Lab progress. Each shell, My Lab, gift deliveries and simulator settings now keep their own changes. When two tabs open the same shell, the older view prompts the player to reopen the latest save. File backups and device transfers wait for queued simulator saves.

A failed sign-out leaves a retry available. An invalid server reply keeps edits queued, and a failed transfer from the old www address leaves the visitor on the original page. The keyboard skip link preserves the selected page and filters. A missing nested address returns to the homepage. The simulator camera follows the Tama as it dismounts the Balance Ball.

These changes shipped in PR #100. The deployment passed 56 production checks for `tama-atlas-733f4184dd3b`. [Release](https://github.com/Eran-Barak/tama-atlas/pull/100) · [Production checks](https://github.com/Eran-Barak/tama-atlas/actions/runs/48926445362)

## Zoom Arcade, December 11

The steady-rocket change in Blast-off shipped in PR #102. The deployment ran 56 production checks against `tama-atlas-63786370d280`. That version identifies the December 11 release. [Rocket change](https://github.com/Eran-Barak/tama-atlas/pull/102) · [Production checks](https://github.com/Eran-Barak/tama-atlas/actions/runs/48931133760)

## December 12 repairs

- Device transfer codes cover every recognized, valid progress section submitted together. If a section exceeds the transfer limit or contains an invalid value, the visitor receives an error and can retry. Earlier versions could issue a code for an incomplete backup.
- The simulator camera follows the rider across wide Outside Toys. The bridge and Balance Ball regression checks start at the right edge and follow the Tama throughout the ride. The My Tama card highlight now uses the active theme color with either motion setting.
- **Simulator care.** A Kid or Young can accumulate one care mistake for an untreated illness. The simulator checks on an awake minute outside sitter care once 15 minutes have elapsed since illness began. The timer is a simulator estimate. See [the simulator rule](../dist/sim-core.js).
- **Shell selection.** Choose your model uses the plain cards. Shell simulators opens in Simple for a new visitor. Field pictures is an optional layout for that list.
- The main navigation provides a More button for Play & care, Compare and Codes. Existing deep links work. The Fun page opens the trophies list on demand.

PR #117 shipped these repairs. All 27 repository checks and 56 production checks passed. The live site served `tama-atlas-19ec9b0644c2`. In an isolated Orange Tropics session, the Bridge and Ball riders stayed inside the 128 × 128 field throughout 674 and 701 observed frames, respectively. [Release](https://github.com/Eran-Barak/tama-atlas/pull/117) · [Production checks](https://github.com/Eran-Barak/tama-atlas/actions/runs/48978712599/job/150646233167)

## Simulator startup and Growth navigation

PR #118 starts the eight simulator downloads together when a visitor opens a shell. Scripts still execute in order and a failed download can be retried. On the public site, Chromium and WebKit each fetched all eight scripts once and restored focus to Purple Sky on Back. [Simulator startup](https://github.com/Eran-Barak/tama-atlas/pull/118)

PR #119 handles a new chart address arriving while a character sheet is closing. The guide identifies the original chart entry and restores intervening chart visits in order. After closing a character on Jade and immediately opening Orange, Back returns to Jade and Forward returns to Orange. The regression also covers two rapid chart changes, including a return to the original chart address. [Growth navigation](https://github.com/Eran-Barak/tama-atlas/pull/119)

## Source links checked December 12

The previous automated check recorded 208 refusals. After removing punctuation attached to URLs in code comments, two spellings of the Fandom Character list point to the same destination. The 207 distinct destinations were checked as follows.

| Destinations | Verification |
| --- | --- |
| 198 sprite-sheet entries and their game index | Each asset ID and title matched the intended character or habitat variant in The Spriters Resource’s indexed pages. The guide follows Bandai’s spelling of Kokokonchi. Direct automated requests returned HTTP 403. |
| Seven Tamagotchi Wiki pages | Each opened in a browser with its expected title and content. |
| BEEP’s breeding guide | The article at the cited address covers inherited eye shape and body color. A search-index retrieval returned the text. Direct checks returned HTTP 403 or 503. |

The final crawl covered 495 destinations. It received 295 successful responses, 199 access challenges from The Spriters Resource and one HTTP 503 from BEEP. It recorded zero missing pages. The link checker also follows the eleven illustrated growth-chart URLs generated from the field and shell data. The illustrations remain at their credited source.
