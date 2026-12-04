# Tama Atlas

An unofficial fan guide to Tamagotchi Paradise: growth charts, food cells, minigame solutions and a raising tracker for all seven models. Address: <https://tamaatlas.com>

Not affiliated with or endorsed by Bandai. Tamagotchi and its characters, names and artwork belong to Bandai. The growth charts and solution sheets belong to the players credited on them.

## What is here

| Path | What it is |
| --- | --- |
| `dist/` | The website. These files go online. |
| `tools/` | Helper scripts (Node 18 or newer). |
| `wrangler.toml` | Tells Cloudflare to serve `dist/` as a static site. |
| `package.json` | Makes Cloudflare's build install a current copy of its deploy tool. |
| `CHANGES.md` | What changed from the original guide. |

## Publishing

Cloudflare builds from this repository. A push to `main` publishes the site.

## Updating the guide

1. Edit files in `dist/`.
2. Run `node tools/build-offline.mjs`. It restamps the offline copy so returning visitors get the update.
3. Commit and push to `main`.

## Other tools

```
node tools/check-links.mjs --quick    # test the outside links
node tools/set-domain.mjs example.com # only if the address ever changes
```
