# Simulator manifest tools

These scripts build `dist/sim-data.js`, the list that tells the shell simulators which sprite of a
visitor's sprite pack plays which part (a character's body, eyes and mouth, a menu panel, a game's
background). The manifest holds numbers only: sprite ids, sizes and offsets. No artwork is stored here
or written anywhere by these scripts.

They need the unzipped **Paradise Sprite Browser** (credit: catalystwyrm), which is not part of this
repository. Point `PARADISE_SPRITES` at its folder (the one that holds `catalog.js` and `extracted/`).
Python needs Pillow and NumPy.

    export PARADISE_SPRITES=/path/to/Paradise-Sprite-Browser
    node tools/sim-data/catalog.mjs "$PARADISE_SPRITES"   # catalog.json (not kept in the repository)
    python3 -I tools/sim-data/build_simdata.py              # writes dist/sim-data.js

That is all a normal change needs: naming one more sprite means adding it to `ROLES_W` (ids in the
Water / Original collection; they carry over to the later collections by matching pixels), or to
`ROLES_J`, `ROLES_T`, `ROLES_N` and `LAB` for parts that only exist in a later collection, then running
the last line again. After changing the manifest, a visitor's stored pack lacks the new parts until they
load the zip again; the simulators say so and use painted stand-ins meanwhile.

The other files were run once and their results are kept beside them, because they take a long time:

| File | What it worked out | Result |
| --- | --- | --- |
| `pixhash.py` | a fingerprint of every sprite's pixels | `pixhash.json` |
| `align.py` | which sprite in one collection is the same picture in another | used live by `build_simdata.py` |
| `chars1.py`, `chars2.py`, `chars4.py` | which six sprites make up each character in the guide, by matching the guide's portraits | `chars_<collection>.json` |
| `chars3.py` | where the eyes and mouth sit on every body frame | `charmap_<collection>.json` |

Run them again only if a new firmware collection is added to the sprite browser.
