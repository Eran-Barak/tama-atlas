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

A push to `main` runs the GitHub Actions workflow in `.github/workflows/deploy.yml`, which publishes `dist/` to Cloudflare with Wrangler. It needs one repository secret, `CLOUDFLARE_API_TOKEN`. Without it the workflow skips the deploy.

## Updating the guide

1. Edit files in `dist/`.
2. Run `node tools/build-offline.mjs`. It restamps the offline copy so returning visitors get the update.
3. Commit and push to `main`.

## Other tools

```
node tools/check-links.mjs --quick    # test the outside links
node tools/set-domain.mjs example.com # only if the address ever changes
```
