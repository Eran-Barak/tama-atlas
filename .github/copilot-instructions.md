# Copilot working on Tama Atlas

Read these files on the current `main` branch before editing.

1. [AGENTS.md](../AGENTS.md) gives the owner’s rules and code review requirements.
2. [HANDOFF.md](../HANDOFF.md) gives the live release, open questions, checks and publishing procedure.
3. [HANDOFF-gameplay.md](../HANDOFF-gameplay.md) records the shipped gameplay, artwork, guide routes and phone tests. Use the [first-task record](../HANDOFF-first-task.md) for the completed introductory task.

The history was rewritten on December 11, 2026 and every commit has a new ID. Work from a fresh copy of `main`, and never push a branch from an older copy ([why](../HANDOFF.md#history-rewrite-december-11)). Use a SHA-256-capable Git client. The repository workflows use a plain Git clone. For site changes, rebuild the offline files and run the applicable checks from the handoff. Factual additions need sources for the exact shell or region. Keep the Shop code list empty, keep Bandai picture credits visible and preserve saved progress. Keep the **Choose your model** sheet and the **Shell simulators** picker as simple as they are: each shell’s photo, name and one line on a plain card, with no field landscapes, background pictures, colours per shell or extra lines, by the owner’s decision. Shell simulators also offers **Field pictures**, the old look with each field’s landscape, as a layout visitors choose; Simple stays its default ([why](../HANDOFF.md#choose-your-model-stays-simple-december-11)). `check_model_picker_simple` and `check_sim_picker_simple` enforce both. Handle visitor account data as aggregate counts. Cloudflare, DNS or live database changes need the owner’s explicit agreement.

The pull request gate is **Safe to merge?**. For a release, follow the merge commit through both deployment jobs and verify the affected visitor experience on [tamaatlas.com](https://tamaatlas.com). For documentation updates, check the published repository instructions. Report the result in a few plain lines for an iPhone reader.
