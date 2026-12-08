#!/usr/bin/env python3
# Draws where Tamas walk in each device field picture (GROUND in dist/sim.js) over a local copy of the sprite pack,
# for review. The pictures it writes stay where you point it: keep them out of the repository and the site.
#   PARADISE_SPRITES=~/Paradise-Sprite-Browser python3 tools/sim-data/ground.py /tmp/ground-review
import json, os, re, sys
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
PACK = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser'))
OUT = sys.argv[1] if len(sys.argv) > 1 else sys.exit('Name a folder outside the repository for the pictures.')
if os.path.abspath(OUT).startswith(os.path.abspath(os.path.join(HERE, '../..'))):
    sys.exit('Write the pictures outside the repository.')
sim = open(os.path.join(HERE, '../../dist/sim.js')).read()
block = re.search(r'const GROUND = (\{.*?\n  \});', sim, re.S).group(1)
GROUND = json.loads(re.sub(r'(\w+):', r'"\1":', block).replace(',\n  }', '\n  }'))
sim_data = open(os.path.join(HERE, '../../dist/sim-data.js')).read()
fws = json.loads(sim_data[sim_data.index('{'):sim_data.rindex('}') + 1])['fw']
os.makedirs(OUT, exist_ok=True)
for fid, g in GROUND.items():
    fw = next(f for f in ('water', 'jade', 'tropical', 'neon') if fid in fws[f].get('fields', {}))
    sid = fws[fw]['fields'][fid]['map'][0]
    pic = Image.open(os.path.join(PACK, 'extracted', fw, 'main', 'sprite_%04d_p000.png' % sid)).convert('RGBA')
    layer = Image.new('RGBA', pic.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    corners = list(zip(g['area'][0::2], g['area'][1::2]))
    draw.polygon(corners, fill=(255, 0, 0, 70), outline=(255, 0, 0, 255))
    for box in g.get('not', []):
        draw.rectangle(box, fill=(0, 0, 255, 90), outline=(0, 0, 255, 255))
    Image.alpha_composite(pic, layer).convert('RGB').save(os.path.join(OUT, 'ground-%s.png' % fid))
    print(fid, fw, sid, len(corners), 'corners')
