# GitHub Copilot for Tama Atlas

1. In Safari, open [Copilot on GitHub](https://github.com/copilot) and sign in with the account you use for Tama Atlas.
2. In **New agent task**, choose `Eran-Barak/tama-atlas` as the repository. Under **Environment**, choose **Actions** to use this project’s test setup. Paste the [handoff prompt](HANDOFF.md#choose-your-ai-agent). Replace “My task is …” with the change you want.
3. For an edit, ask Copilot to open a pull request. Review **Files changed**. If GitHub shows **Approve and run workflows**, tap it to start the checks. Wait for **Safe to merge?** to turn green. To try the change on your phone first, open the preview link in the pull request’s comments while signed in to Vercel.
4. Choose **Squash and merge** when you merge. Copilot’s first commit, “Initial plan”, shows **Invalid Signature** in this repository, and squashing keeps it out of `main`. Runs that were never approved show **Failure** after the merge. They never started; the green checks on the final version are what count. After the merge, check **Back up versions** and the deployment’s **live-check**. [Recovery guide](RECOVERY.md)

Copilot’s repository-wide instructions point to the same rules as the other agents. Its Actions setup installs Node, Python, Playwright and Chromium for testing. [Project instructions](.github/copilot-instructions.md) · [Setup workflow](.github/workflows/copilot-setup-steps.yml) · [GitHub’s cloud-agent guide](https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/use-cloud-agent-on-github)

If the session stops during checkout, share the error with the next agent. The [checkout notes](CHATGPT.md#getting-a-working-copy) cover this repository’s SHA-256 format and how to use a compatible Git client.
