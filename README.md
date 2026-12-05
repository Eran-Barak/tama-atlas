# Tama Atlas

An unofficial fan guide to Tamagotchi Paradise: growth charts, food cells, minigame solutions and a raising tracker for all seven models. Address: <https://tamaatlas.com>

Not affiliated with or endorsed by Bandai. Tamagotchi and its characters, names and artwork belong to Bandai. The growth charts and solution sheets belong to the players credited on them.

## What is here

| Path | What it is |
| --- | --- |
| `dist/` | The website. These files go online. |
| `tools/` | Helper scripts (Node 18 or newer). |
| `wrangler.toml` | Tells Cloudflare to serve `dist/` as a static site. |
| `CHANGES.md` | What changed from the original guide. |

## Publishing

The live site is the Cloudflare Worker `tama-atlas`, with `tamaatlas.com` attached as its custom domain. (The earlier dashboard-upload Worker `weathered-queen-958c` was deleted on December 4, 2026.)

- **By hand (works today):** zip the contents of `dist/` and upload the zip to that Worker in the Cloudflare dashboard as a new deployment.
- **Automatically (needs one secret):** `.github/workflows/deploy.yml` publishes `dist/` on every push to `main`. It needs a repository secret named `CLOUDFLARE_API_TOKEN` holding a Cloudflare API token made from the **Edit Cloudflare Workers** template. Without a valid token the workflow skips the deploy.

Cloudflare's own Git builds cannot fetch this repository because it uses Git's SHA-256 format, so they are not used.

## Updating the guide

1. Edit files in `dist/`.
2. Run `node tools/build-offline.mjs`. It restamps the offline copy so returning visitors get the update.
3. Commit and push to `main`, then publish by one of the two ways above.

## Other tools

```
node tools/check-links.mjs --quick    # test the outside links
node tools/set-domain.mjs example.com # only if the address ever changes
```
