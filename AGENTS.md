# Working on Tama Atlas

These instructions apply to anyone working on the unofficial Tamagotchi Paradise guide. The maintained site is [tamaatlas.com](https://tamaatlas.com), published from `main` in [Eran-Barak/tama-atlas](https://github.com/Eran-Barak/tama-atlas).

## 1. Pick up the project

1. Before editing, fetch the current `main`, check open pull requests and inspect `git status --short`. Start a branch or a separate clean worktree from the intended revision. Record the full baseline commit with `git rev-parse HEAD`. The history was rewritten on December 11, 2026 and every commit has a new ID, so use a copy fetched after that, and never push a branch or tag that contains an earlier ID from `tools/rewritten-commits.txt` ([why](HANDOFF.md#history-rewrite-december-11)). To mark it with a local tag, follow the recovery guide below. Keep unrelated work in its original worktree. GitHub can recover only work that reached the repository.
2. Read [the current handoff](HANDOFF.md) for the verified release, open questions and where to work. Read [the gameplay and guide notes](HANDOFF-gameplay.md) for the simulators, Zoom Arcade, phone layouts and illustrated routes. [The changelog](CHANGES.md) records earlier changes.
3. Identify the visitor’s starting page, shell, stage or saved state. Try the reported path on the current version. Work on the request the owner gave you. [The original first task](HANDOFF-first-task.md) is completed history.
4. Read [Version backups and recovery](RECOVERY.md) for checkpoint verification and restore instructions. Commit each version you want to keep and push it to a branch in this repository. For branches other than `copilot/` with the backup workflow, each push saves its previous and new tip as `draft-recovery/<full SHA>` before a PR is open. Normal pushes also preserve intervening first-parent edits. On a new branch, the workflow looks for its shared base with main. **Back up drafts** runs hourly from `main` to cover Copilot branches and recently updated pull requests, including closed ones. When the normal PR checks start for a same-repository, non-Copilot branch targeting `main`, a backup workflow on the default branch saves the proposed commit and the recorded base on `main`. This also covers PR candidates from older branches without their own backup workflow. Uncommitted files stay local.
5. The [agent list and starting prompt](HANDOFF.md#choose-your-ai-agent) link the setup for GitHub Copilot and other coding agents. A person or agent with access to the repository can follow this guide without the original conversation.

## 2. Work with the owner and the evidence

The owner reads on an iPhone. Keep the reply short and plain. Say what someone can now see or do, link the affected page and identify what was tested live. Carry a clear request through verification. Respect a request for research, review or a pull request awaiting the owner’s merge.

- **No source, no fact.** Open a source during the current task that supports the claim for the exact shell, region and mechanic. In the pull request keep the source link, the relevant statement or exact page/figure, and what it establishes. Use Bandai’s announcements and manuals for official claims. Name credited community charts, research or owner-reported device observations when those supply the detail. Read image-only manuals and chart arrows visually. Check JavaScript-rendered sources in a browser.
- Keep meaningful conflicts visible where players make the choice. Chodracotchi’s character sheet links the illustrated Land chart and the narrower TamaVault reading. Forest food sources and two Neon care outcomes also disagree. Keep simulator estimates identified in the guide. Unverified items from issue 2 and current research gaps are documented in the handoff.
- Protect the distinction between device behavior, a simulator approximation and an original Fun zone game. Reuse the guide’s shell, route, food and care data where the simulators teach the same mechanic. Keep unlocked fields, branch choices, prices and rewards specific to their source and model.
- Favor clear pictures with labels, concise text and reachable controls. Keep the Fun zone easy to find. Prioritize the outer and inner iPhone Duo screens, then other iPhones, with layouts that also adapt to Android. Preserve touch, keyboard, reduced motion and both themes. Reproduce real-device reports at the reported size and say when a check used emulation.

## 3. Owner decisions and privacy

| Area | Standing instruction |
| --- | --- |
| Credentials and contact | Use the configured GitHub access and the workflow’s repository secret. Keep passwords, tokens, recovery codes and personal details out of chat, files and logs. Direct the owner to the provider’s secure interface if a credential needs replacement. Use the site’s public contact address, contact@tamaatlas.com. |
| Visitors | Inspect aggregate counts only in the live accounts database. Keep visitor emails, account rows, saved progress and device-sync codes out of reports, logs and exports. Use isolated test profiles and the local server for debugging. |
| Infrastructure | Get the owner’s specific approval before changing domains, DNS, Cloudflare settings or the live database schema. An approved schema change must be applied to the live database before deploying code that depends on it. Ordinary site releases use the existing workflow and bindings. |
| Shop codes | Keep the community Shop list empty and the Shop tab hidden. Lab codes remain available. The code check enforces this decision. |
| Shell pickers | Keep the **Choose your model** sheet and the **Shell simulators** picker simple: each shell’s product photo, name and one line on a plain card, with no field landscapes, background pictures, colours per shell or extra lines ([why](HANDOFF.md#choose-your-model-stays-simple-december-11)). Ask the owner before changing how either looks. |
| Artwork | Use original guide drawings for simulator scenery, device frames, My Lab and Zoom Arcade. Keep extracted firmware art, copies/redrawings of Bandai characters or device scenes, and copies of other fans’ charts out of the repository and published assets. A visitor’s own optional sprite pack stays in their browser. Link and credit fan charts at their source. |
| Identification pictures | The owner chose to keep credited Bandai character, food and product images where the guide identifies them. Preserve the unofficial-site notice, footer credits and per-sheet picture credit. Add a new Bandai image directory to `BANDAI_PICTURE` in `dist/app.js`. Keep the site mark and app icons original. |

## 4. Set up and find the code

Use a recent Git with SHA-256 repository support. For a new checkout, `git clone https://github.com/Eran-Barak/tama-atlas` and run `git rev-parse --show-object-format` inside it. The expected result is `sha256`. An existing shell checkout or a GitHub integration that supports this format can work when another environment cannot provision it. Keep the repository’s identity and history. The existing Actions workflows fetch with Git directly: `actions/checkout` cannot fetch a SHA-256 repository, so a new workflow clones with `git clone` the same way.

The site is plain HTML, CSS and classic JavaScript in `dist/`. Its local server uses Node 22.13+ and built-in SQLite. Install Python Playwright and Chromium for the browser suite with `python3 -m pip install playwright` followed by `python3 -m playwright install chromium`. Bare Linux machines may need `--with-deps`. Normal site work requires no npm install. Regenerating original image assets with `tools/make-art.mjs` also requires the Node Playwright package.

For interactive testing run `node tools/dev-server.mjs 8766` and open `http://localhost:8766`. The local Worker serves `/api/*` with temporary accounts and device sync. Mail stays local. `/__test/mail` and `/__test/reset` belong to this test server. Restart it after Worker edits. The test runner can manage its own server.

| Where to look | What it owns |
| --- | --- |
| [index.html](dist/index.html), [app.js](dist/app.js) | Script order, hash routes, the shared dialog, growth and comparisons. Deferred scripts share globals. `account-boot.js` runs early and `account.js` loads after `app.js`. |
| [data.js](dist/data.js), [meta.js](dist/meta.js), [food-data.js](dist/food-data.js), [play-data.js](dist/play-data.js), [codes-data.js](dist/codes-data.js) | Characters, shells, references, foods, play tables and codes. Their views include `foods.js`, `food-sources.js`, `play.js` and `codes.js`. |
| [tracker.js](dist/tracker.js), [search.js](dist/search.js), [fun.js](dist/fun.js) | My Tama, backup keys, guide search and character-route graphics used by games and sheets. |
| [sim-hub.js](dist/sim-hub.js), [sim-core.js](dist/sim-core.js), [sim-art.js](dist/sim-art.js), [zoom.js](dist/zoom.js) | Simulator entry points, device rules, original artwork and Zoom Arcade. The hub loads the simulator bundle on demand. `sim-touch.js`, `sim.js`, `sim-games.js` and `sim-lab.js` handle touch, shell screens, games and My Lab. |
| [fold.css](dist/fold.css), [build-offline.mjs](tools/build-offline.mjs) | Screen-size and shape adaptations, generated dark theme, offline lists and version. `fold.css` is the final light stylesheet, immediately before generated `dark.css`. |
| [account.js](dist/account.js), [worker](worker) | Browser sync, sign-in, device codes, account API and schema. The privacy page records the promises these features must keep. |

Match the surrounding code, including two-space indentation, single quotes and semicolons in JavaScript. Follow existing registration, credit and data paths when adding a feature.

## 5. Test, publish and verify

1. Test the actual visitor journey locally. For site changes run `node tools/build-offline.mjs`, record the printed `tama-atlas-…` version and commit any generated changes with their inputs. The build regenerates `dark.css`, refreshes `sw.js` and updates the footer and sitemap dates when site contents change. Preserve their existing date formats. Documentation outside `dist/` uses the existing site version.
2. Run `node tools/check-all.mjs --list` for the current check names. `node tools/check-all.mjs` builds, starts its own test server, resets local test accounts when needed and runs the full suite sequentially. For a focused run, pass group or check names. Use `TZ=America/New_York` to match CI. A passing run ends with `ALL CHECKS PASSED`. Each underlying check reports `problems: 0`, or `giveaways 0` for UFO. Review failed and intermittent paths. Register new automated checks in the runner. Run all checks for a large release.
3. Check phone-specific interactions in WebKit when available, including rotation or folding mid-task, keyboard focus and Back. The automated browser suite runs in Chromium. Representative Duo viewports used in the last release were 382 × 580 and 951 × 585 CSS pixels. For documentation-only work, check changed references, commands, dates, paths and release identifiers against their actual targets. Keep the diff confined to the intended docs.
4. Push the tested result to the working branch and open or update its PR against `main`. In **Back up versions** (or the hourly **Back up drafts** for Copilot), confirm the summary verifies the draft key for the exact PR head (`draft-recovery/<full SHA>`). When a draft is ready, mark the PR ready for review. [Check a pull request](.github/workflows/check-pr.yml) runs the full suite on the proposed merge in five groups. Review “What this change touches,” especially new artwork, workflow and schema/config changes. Confirm “Safe to merge?” is green on the final PR head and the tested base is current. **Preview on Vercel** posts a private link to the proposed site for trying it on a phone. A preview has no account server. If the head or base changes, update and wait for fresh checks. When authorized to merge, merge that head. If the owner wants to merge personally, send the green PR link and describe what it changes.
5. Merging starts **Back up versions** and [Deploy to Cloudflare](.github/workflows/deploy.yml). Confirm the backup run recorded the previous and new main revisions under `recovery/<full SHA>`. Follow the deploy workflow for the **merged commit SHA** and read the job annotations. A green `deploy` can include a skipped upload. Confirm `live-check` actually passed and its notice names `https://tamaatlas.com` and the expected version. A docs-only release can have a new merge SHA and the same site version. If the upload succeeded and the live check failed, the update has shipped and verification needs attention.
6. Repeat the changed visitor journey on the public site. For a data or static-asset change, verify the deployed value or asset. For documentation-only work, open the revised handoff on GitHub’s `main` and check what a new agent reads. A successful request for the site’s HTML alone cannot test a hash route. If a specific check is unavailable, say exactly what was verified and what remains open.
7. Report the result in a few phone-friendly lines. To restore the guide, use **Restore a guide version** on `main` with its full recovery key from the backup summary. A main-branch recovery point also accepts the full commit SHA. It prepares the saved `dist/` on a new branch when the guide differs. Open the restore PR from the run summary and review its diff. Its checks are the ones saved with a main-branch version, or today’s for a draft. Follow the same live verification. For selected files, code outside `dist/` or a rollback that should preserve later changes, follow [the recovery guide](RECOVERY.md) on a new branch. In routine work, update [the handoff](HANDOFF.md) and [the changelog](CHANGES.md) with decisions, evidence and open questions the next person needs.

Each recovery key identifies a pushed revision. The backup workflow first tries to tag the original commit. If GitHub refuses to tag a historical revision, the workflow can save the same tracked source on the `recovery-store` branch under that key. Check the backup summary for the verified location and use the same key in **Restore a guide version**. The deploy and live-check results establish which revision reached visitors.

For GitHub’s public verification API, use `repos/Eran-Barak/tama-atlas/actions/runs/<run-id>/jobs` and `repos/Eran-Barak/tama-atlas/check-runs/<job-id>/annotations` under `https://api.github.com/`. Pick the event and SHA for the change you are verifying. The job names, test groups and version calculation come from the linked repository files.

| Test group | Run it for |
| --- | --- |
| `quick` | Codes, simulator logic and account server rules |
| `accounts` | Browser sign-in, device progress and a local end-to-end account check |
| `site` | Page, dialog, game and navigation edits, including scripted edits to the site |
| `games` | Simulators, Zoom Arcade, random play, touch controls and saved games |
| `ufo` | UFO shuffle by touch, mouse and keys |
| `fold` | Short, narrow, landscape and unfolded layouts in both themes |

## 6. Preserve existing visitors’ progress

- Keep the `paradise-` storage keys, the IndexedDB name `tama-atlas-sprites`, existing simulator-save meanings, the `ta_s` cookie and existing visitors’ backups readable. Review `BACKUP_KEYS` in `dist/tracker.js` for a new progress feature.
- Preserve the browser’s password normalization, salt and stretching and the Worker’s password hashing. The independent account test is a compatibility check for existing logins.
- The account code gates syncing on `live()` and recording user changes on `using()`. Respect a pending choice between local and remote progress, and apply incoming progress through the existing reload path. A background simulator tick must not win over another device’s active play. Current account progress resolves per saved key, so simultaneous edits to the same part can conflict. Device-code sync has no rate limit.
- Support older saves when fields are missing. Distinguish an unrecorded Young or adult, a planned goal and a care-based prediction. Keep actual meal totals even when the planner picture has filled its five points.
- Keep the three shell buttons, dial, touch and keyboard controls equivalent where applicable. Releasing one finger must preserve other held inputs. Preserve focus, picture credits and legible controls across sheet sizes.
- Keep custom domains, mail settings, the privacy page and framing protections in `dist/_headers` consistent with the owner’s decisions.

## Code Review Rules

Flag a change that adds an unsupported game claim, silently settles a source disagreement, exposes Shop codes, clutters the simple shell pickers with field landscapes, background pictures, per-shell colours or extra lines, imports firmware or fan artwork, or loses a required credit. Flag a private credential, personal email or live visitor record in code, logs, documentation or commit metadata, and a push that brings back a commit from before the December 11 history rewrite (an earlier ID in `tools/rewritten-commits.txt`). Flag unauthorized infrastructure or schema changes.

Check older saves, backups, login compatibility and the sync guards when their code changes. Flag stale generated files, tests missing from `tools/check-all.mjs`, a workflow that weakens the existing merge or release checks, or a release claim that lacks matching evidence. Use the current handoff for outstanding work and record newly established limits for the next agent.
