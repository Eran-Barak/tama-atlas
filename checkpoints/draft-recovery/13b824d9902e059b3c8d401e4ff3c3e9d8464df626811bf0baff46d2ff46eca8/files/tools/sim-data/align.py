# Align sprite tables between firmware collections so a role found once can be carried across.
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, difflib, sys
cat = json.load(open(HERE + 'catalog.json'))
PH = json.load(open(HERE + 'pixhash.json'))
def ph(r): return PH['%s/%s/%d' % (r['source'], r['pack'], r['id'])]
R = cat['records']
def recs(src, pack='main'):
    return sorted([r for r in R if r['source'] == src and r['pack'] == pack], key=lambda r: r['id'])
def sig(r): return (r['width'], r['height'], r['frames'], r['palettes'], r['bpp'])
def align(a, b):
    """Map ids in firmware a to ids in firmware b: by identical bytes first, then by position within matching runs."""
    A, B = recs(a), recs(b)
    m = {}
    # 1) exact hash, order-preserving (longest common subsequence on hashes)
    sm = difflib.SequenceMatcher(None, [ph(r) for r in A], [ph(r) for r in B], autojunk=False)
    blocks = sm.get_matching_blocks()
    for blk in blocks:
        for k in range(blk.size): m[A[blk.a + k]['id']] = (B[blk.b + k]['id'], 'same')
    # 2) gaps between exact blocks: align by signature
    pa = pb = 0
    for blk in blocks:
        ga, gb = A[pa:blk.a], B[pb:blk.b]
        if ga and gb:
            sm2 = difflib.SequenceMatcher(None, [sig(r) for r in ga], [sig(r) for r in gb], autojunk=False)
            for b2 in sm2.get_matching_blocks():
                for k in range(b2.size): m[ga[b2.a + k]['id']] = (gb[b2.b + k]['id'], 'like')
        pa, pb = blk.a + blk.size, blk.b + blk.size
    return m
if __name__ == '__main__':
    out = {}
    for b in ['jade', 'tropical', 'neon', 'mylab']:
        m = align('water', b); out[b] = {str(k): v for k, v in m.items()}
        same = sum(1 for v in m.values() if v[1] == 'same'); like = len(m) - same
        print('water ->', b, 'same', same, 'like', like, 'unmapped', len(recs('water')) - len(m))
    json.dump(out, open(HERE + 'align_water.json', 'w'))
    sys.exit(0)
    probe = [0, 14, 16, 36, 38, 47, 93, 141, 146, 171, 174, 175, 176, 188, 207, 215, 669, 671, 674, 683, 689, 690, 697, 703, 704, 708, 709, 721, 722, 723, 1135, 1138, 1170, 1185, 1188, 1190, 1193, 1195, 1196, 1199, 1201, 1202, 1219, 1280, 1288]
    for p in probe:
        print(p, {b: out[b].get(str(p)) for b in out})
