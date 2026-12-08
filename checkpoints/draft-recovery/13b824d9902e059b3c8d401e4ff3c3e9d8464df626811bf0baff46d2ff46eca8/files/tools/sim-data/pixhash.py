import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, hashlib, sys
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
ROOT = ZIP
cat = json.load(open(HERE + 'catalog.json'))
def h(r):
    try:
        im = Image.open(ROOT + r['sheets'][0]).convert('RGBA')
        m = hashlib.sha1(); m.update(('%dx%d|%d|' % (r['width'], r['height'], r['frames'])).encode()); m.update(im.tobytes())
        return m.hexdigest()
    except Exception as e:
        return 'ERR'
if __name__ == '__main__':
    R = cat['records']
    with ProcessPoolExecutor(2) as ex:
        hs = list(ex.map(h, R, chunksize=200))
    out = {'%s/%s/%d' % (r['source'], r['pack'], r['id']): x for r, x in zip(R, hs)}
    json.dump(out, open(HERE + 'pixhash.json', 'w'))
    print(len(out), 'hashes', sum(1 for x in hs if x == 'ERR'), 'errors', len(set(hs)), 'unique images')
