import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, sys, numpy as np
from PIL import Image
ROOT = ZIP
SITE = DIST + 'art/characters/'
cat = json.load(open(HERE + 'catalog.json'))
R = cat['records']
def recs(src, pack='main'):
    return sorted([r for r in R if r['source'] == src and r['pack'] == pack], key=lambda r: r['id'])
def sig(r): return (r['width'], r['height'], r['frames'])
BIG = [(64, 64, 20), (64, 32, 20), (64, 32, 18), (32, 32, 24), (32, 16, 14), (32, 16, 14)]
def groups(src):
    rs = recs(src); out = []; i = 0
    while i + 5 < len(rs):
        if [sig(r) for r in rs[i:i + 6]] == BIG:
            out.append([r['id'] for r in rs[i:i + 6]]); i += 6
        else: i += 1
    return out
if __name__ == '__main__':
    for s in ['water', 'jade', 'tropical', 'neon', 'mylab']:
        g = groups(s)
        print(s, len(g), 'groups; first', g[0], 'last', g[-1])
        # look for near-miss patterns: 64x64 f20 not in groups
        used = set(x for gg in g for x in gg)
        odd = [(r['id'], sig(r)) for r in recs(s) if r['id'] not in used and (sig(r) in BIG or (r['width'], r['height']) in [(64, 64), (32, 32)] and r['frames'] >= 14)]
        print('   ungrouped char-like:', odd[:40], len(odd))
    im = Image.open(SITE + 'mametchi.png'); print('mametchi portrait', im.size, im.mode)
    b = Image.open(ROOT + 'extracted/water/main/sprite_0363_p000.png').convert('RGBA').crop((0, 0, 64, 64))
    print('body f0 bbox', b.getbbox())
