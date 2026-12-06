#!/usr/bin/env python3
# Copies the sprites the simulators use out of the unzipped Paradise Sprite Browser into dist/art/sim/,
# so that the site itself carries the device graphics and every visitor sees them.
#
#   DO NOT RUN THIS WITHOUT THE OWNER'S EXPLICIT YES. It puts Bandai's firmware graphics into the public
#   repository and onto the site (HANDOFF.md, section 10, item 0). Until then the simulators use guide
#   graphics, or a sprite zip that a visitor loads on their own device.
#
#     export PARADISE_SPRITES=/path/to/Paradise-Sprite-Browser
#     python3 -I tools/sim-data/bundle.py            # report only: how many files, how many bytes
#     python3 -I tools/sim-data/bundle.py --write    # copy the files and switch the packs on
#
# After --write: node tools/build-offline.mjs, run the checks, publish. To switch back, delete
# dist/art/sim/<collection> folders and put {} back in dist/art/sim/index.json.
import json, os, re, shutil, sys
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'
DIST = os.path.normpath(HERE + '../../dist') + '/'
src = open(DIST + 'sim-data.js').read()
D = json.loads(src[src.index('{'):src.rindex('}') + 1])
need = set()
def add(fw, sid, pal=0, pack='main'):
    if sid is not None: need.add((fw, pack, int(sid), int(pal)))
for fw, F in D['fw'].items():
    for g0, _ in F['chars'].values():
        for i in range(6): add(fw, g0 + i)
    for role, sid in F['roles'].items():
        for pal in D['pals'].get(role, [0]): add(fw, sid, pal)
    for f in F.get('fields', {}).values():
        for k in ('bg', 'map', 'wide', 'hunt', 'fc', 'planet', 'walk'):
            for sid in f.get(k) or []: add(fw, sid)
        for k in ('face', 'egg', 'cell', 'cellbig'): add(fw, f.get(k))
    for sid in F.get('foods', {}).values(): add(fw, sid)
    for k in ('spray', 'mats', 'potions', 'rooms'):
        for sid in F.get(k, []): add(fw, sid)
    for sid in F.get('labfields', {}).values(): add(fw, sid)
    for _, pack, sid, _ in F.get('craft', []):
        for pal in range(10): add(fw, sid, pal, pack)
total, missing, done = 0, 0, {}
for fw, pack, sid, pal in sorted(need):
    rel = '%s/%s/sprite_%04d_p%03d.png' % (fw, pack, sid, pal)
    path = ZIP + 'extracted/' + rel
    if not os.path.exists(path): missing += 1; continue
    total += os.path.getsize(path); done[fw] = done.get(fw, 0) + 1
    if '--write' in sys.argv:
        os.makedirs(os.path.dirname(DIST + 'art/sim/' + rel), exist_ok=True)
        shutil.copyfile(path, DIST + 'art/sim/' + rel)
print('sprites needed:', len(need), '· found:', sum(done.values()), '· not in the zip:', missing, '· size: %.1f MB' % (total / 1e6))
print('per collection:', done)
if '--write' in sys.argv:
    json.dump({fw: True for fw in done}, open(DIST + 'art/sim/index.json', 'w'))
    print('written to dist/art/sim/ and switched on in index.json')
else:
    print('report only. Nothing was copied. See the note at the top of this file before using --write.')
