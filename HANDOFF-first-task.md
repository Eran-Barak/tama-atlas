# First ChatGPT task · completed December 7, 2026

The first assignment shipped in PR #4. Both publishing jobs passed and the live check recorded 41 passes for `tama-atlas-881c6a0d264c`. This is a historical release record. The [current handoff](HANDOFF.md) gives the latest visitor release and open work. [Merged PR #4](https://github.com/Eran-Barak/tama-atlas/pull/4) · [Deployment and live check](https://github.com/Eran-Barak/tama-atlas/actions/runs/47989801003)

| Change that shipped | Evidence or continuing check |
| --- | --- |
| Codes keeps the Shop tab hidden and the community shop-code list empty. The 39 Lab codes stay available. The original review found no shop codes in the 87 commits then reachable. | The owner settled the Shop decision in [issue #1](https://github.com/Eran-Barak/tama-atlas/issues/1). [The Codes check](tools/check-codes.mjs) rejects a populated shop-code list. The Lab list still needs physical-device evidence for per-shell compatibility. |
| The My Lab edition card gives December 2026 as the announced North American release month. The exact day was unspecified. | [Tama-Palace’s report of the Tamagotchi US announcement](https://tamapalace.tumblr.com/post/831905199430008832/bandai-namco-us-announces-release-date-for-my-lab) |
| Bbmarutchi’s character sheet and simulator use the community-reported intervals of five minutes per Hunger heart and ten per Happy heart. | [TamaVault’s character stats](https://tamavault.com/character/bbmarutchi/) · [Simulator rule check through ten awake minutes](tools/check-sim-rules.mjs) |
| At planet level 6 the Jade Forest guide and simulator shop offer Random Boba in place of Random Jelly. Previously saved snacks remain usable. | [Tamagotchi Wiki unlock table](https://tamagotchi.fandom.com/wiki/Tamagotchi_Paradise/Unlocks_and_Missions) · [Paradise Tools level guide](https://tools.bbamorachi.us/guide) · [Purchase and feeding checks](tools/check-sim-rules.mjs) |

Issues #1 and #2 were both open on GitHub when checked on December 8. The shop-code work is complete regardless of the issue label. PR #4 shipped the three sourced guide facts above. Treat the remaining claims in [issue #2](https://github.com/Eran-Barak/tama-atlas/issues/2) as research leads. The [handoff](HANDOFF.md) records the disputed and unsupported claims.
