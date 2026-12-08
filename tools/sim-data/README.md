# Simulator sprite manifest

The seven handheld simulators and My Lab work with the original guide graphics in [sim-art.js](../../dist/sim-art.js). Visitors can also load their own Paradise Sprite Browser ZIP from the simulator’s **Graphics** panel. In that mode, [sim-data.js](../../dist/sim-data.js) maps the names of screen parts to sprite IDs, frames and offsets in their pack. The manifest contains metadata. The pictures stay in the visitor’s browser and are excluded from backups and account sync. The [bundled pack index](../../dist/art/sim/index.json) is empty.

For a routine simulator change, use the committed manifest. The field and planet thumbnails on Growth, Foods and Compare come from the guide’s own landscape renderer. To refresh just that sheet, run `node tools/make-art.mjs --habitats` from the repository root with Node Playwright and Chromium available. The release steps and artwork rules are in [AGENTS.md](../../AGENTS.md). Recent simulator and guide changes are in [the gameplay handoff](../../HANDOFF-gameplay.md).

## Change a sprite mapping

Work from a local, unzipped **Paradise Sprite Browser** by catalystwyrm. Set `PARADISE_SPRITES` to the directory containing `catalog.js` and `extracted/`. The metadata tools use Node, Python, Pillow and NumPy. Run these commands from the repository root.

```sh
export PARADISE_SPRITES=/path/to/Paradise-Sprite-Browser
node tools/sim-data/catalog.mjs "$PARADISE_SPRITES"
```

1. The catalog command reads the pack’s data and writes `tools/sim-data/catalog.json` locally.
2. For a new role, edit `ROLES_W` for an original-collection part, or `ROLES_J`, `ROLES_T`, `ROLES_N` or `LAB` for a later collection. The builder matches original roles across collections using the saved fingerprints, sprite geometry and order.
3. Run `python3 -I tools/sim-data/build_simdata.py` after editing the roles. It rewrites the published manifest and a local intermediate in `tools/sim-data/out/`. Git ignores the intermediate and the catalog. Keep the original pack and extracted pictures outside the repository.
4. Run `node tools/check-all.mjs quick games`. With an existing personal pack, a missing new part uses a guide drawing and the Graphics panel offers to load the ZIP again.

## Reference data

The committed JSON files let the builder reuse earlier matching work. Revisit them when the source collection changes.

| Tool | Data it produces or uses |
| --- | --- |
| `pixhash.py` | Saves pixel fingerprints in `pixhash.json`. |
| `align.py` | Matches sprite numbers between collections. The builder calls it directly. A standalone run writes `align_water.json`. |
| `chars1.py`, `chars2.py`, `chars4.py` | Find the body, eyes and mouth sprites for each character in large and small form. Matches are stored in `chars_<collection>.json`. |
| `chars3.py` | Saves the eyes’ and mouth’s positions by frame in `charmap_<collection>.json`. Run `python3 -I tools/sim-data/chars3.py <collection>` after changing that collection’s `chars_` file. |
| `ground.py` | Draws `GROUND` in `dist/sim.js`, the open ground Tamas walk on in each device field picture, over a local pack: `python3 -I tools/sim-data/ground.py /some/folder/outside/the/repository`. |

A row with `"via": "jade"` in `chars_<collection>.json` was identified by its six parts having the same shapes, frame for frame, as the named Jade Forest character; its colours differ a little. The rules check (`tools/check-sim-rules.mjs`) requires sprites for every character a shell can raise and every adult My Lab can meet.
