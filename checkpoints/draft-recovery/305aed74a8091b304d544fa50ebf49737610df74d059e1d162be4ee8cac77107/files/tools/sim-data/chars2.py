# Match firmware character groups to the guide's character ids (by its existing portraits) and solve
# the eye / mouth layer offsets, which the sprite dump does not carry.
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, sys, os, numpy as np
from PIL import Image
sys.path.insert(0, HERE)
from chars1 import groups, ROOT, SITE, R
idx = {(r['source'], r['pack'], r['id']): r for r in R}

def frames(src, sid, pal=0):
    r = idx[(src, 'main', sid)]
    im = np.array(Image.open(ROOT + r['sheets'][min(pal, len(r['sheets']) - 1)]).convert('RGBA'))
    w, h, cols = r['width'], r['height'], r['columns']
    im = q565(im)
    return [im[(f // cols) * h:(f // cols) * h + h, (f % cols) * w:(f % cols) * w + w] for f in range(r['frames'])]

def q565(a):
    a = a.astype(np.uint32)
    v = ((a[..., 0] >> 3) << 11) | ((a[..., 1] >> 2) << 5) | (a[..., 2] >> 3)
    v = np.where(a[..., 3] > 0, v + 1, 0)
    return np.stack([v, v, v, np.where(a[..., 3] > 0, 255, 0)], axis=-1).astype(np.uint32)

def bbox(a):
    m = a[..., 3] > 0
    if not m.any(): return None
    ys, xs = np.where(m)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

PORT = {}
for f in sorted(os.listdir(SITE)):
    if f.endswith('.png'):
        PORT[f[:-4]] = q565(np.array(Image.open(SITE + f).convert('RGBA')))

def locate(port, body):
    """Find where the body frame (64x64) sits in the portrait. Returns (score, ox, oy): portrait(x,y) = body(x+ox, y+oy)."""
    bb = bbox(body)
    if bb is None: return (0, 0, 0)
    x0, y0, x1, y1 = bb
    B = body[y0:y1, x0:x1]; bh, bw = B.shape[:2]; ph, pw = port.shape[:2]
    if abs(pw - bw) > 8 or abs(ph - bh) > 8: return (0, 0, 0)
    best = (0, 0, 0)
    mask = B[..., 3] > 0; n = mask.sum()
    for sy in range(min(0, ph - bh), max(0, ph - bh) + 1):
        for sx in range(min(0, pw - bw), max(0, pw - bw) + 1):
            # overlap region
            px0, py0 = max(sx, 0), max(sy, 0); px1, py1 = min(sx + bw, pw), min(sy + bh, ph)
            if px1 <= px0 or py1 <= py0: continue
            Pb = port[py0:py1, px0:px1]; Bb = B[py0 - sy:py1 - sy, px0 - sx:px1 - sx]
            eq = (Pb == Bb).all(axis=2) & (Bb[..., 3] > 0)
            sc = eq.sum() / n
            if sc > best[0]: best = (sc, x0 - sx, y0 - sy)
    return best

def canvas_from_port(port, ox, oy, pad=40):
    """Portrait placed in body-frame coordinates on a padded canvas (origin at pad,pad)."""
    C = np.zeros((64 + 2 * pad, 64 + 2 * pad, 4), np.uint32)
    ph, pw = port.shape[:2]
    C[pad + oy:pad + oy + ph, pad + ox:pad + ox + pw] = port
    return C

def solve_layer(target, base, layer_frames, pad=40, fixed=None):
    """Find (frame, dx, dy) for a face layer so that its ink explains the most differing pixels."""
    diff = (target != base).any(axis=2)
    best = None
    H, Wd = target.shape[:2]
    for fi, L in enumerate(layer_frames):
        bb = bbox(L)
        if bb is None: continue
        x0, y0, x1, y1 = bb
        ink = L[y0:y1, x0:x1]; m = ink[..., 3] > 0; n = m.sum()
        lh, lw = ink.shape[:2]
        rng = [(fixed[0], fixed[1])] if fixed else [(dx, dy) for dy in range(-20, 70) for dx in range(-40, 44)]
        for dx, dy in rng:
            tx, ty = pad + dx + x0, pad + dy + y0
            if tx < 0 or ty < 0 or tx + lw > Wd or ty + lh > H: continue
            T = target[ty:ty + lh, tx:tx + lw]
            if not ((T == ink).all(axis=2) | ~m).all(): continue
            expl = (diff[ty:ty + lh, tx:tx + lw] & m).sum()
            key = (expl, n)
            if best is None or key > best[0]: best = (key, fi, dx, dy)
    return best

def compose(body, eyes, mouth, eo, mo, pad=40):
    C = np.zeros((64 + 2 * pad, 64 + 2 * pad, 4), np.uint32)
    def put(L, dx, dy):
        h, w = L.shape[:2]
        reg = C[pad + dy:pad + dy + h, pad + dx:pad + dx + w]
        m = L[..., 3] > 0
        reg[m] = L[m]
    put(body, 0, 0)
    if mouth is not None: put(mouth, mo[0], mo[1])
    if eyes is not None: put(eyes, eo[0], eo[1])
    return C

def solve_source(src, verbose=False):
    out = []; G = groups(src)
    for g in G:
        body = frames(src, g[0]); eyes = frames(src, g[1]); mouth = frames(src, g[2])
        cands = []
        for name, port in PORT.items():
            sc, ox, oy = locate(port, body[0])
            if sc > 0.75: cands.append((sc, name, ox, oy))
        cands.sort(reverse=True)
        res = dict(group=g, id=None)
        for sc, name, ox, oy in cands[:4]:
            T = canvas_from_port(PORT[name], ox, oy)
            base = compose(body[0], None, None, None, None)
            e = solve_layer(T, base, eyes)
            if e is None: continue
            withE = compose(body[0], eyes[e[1]], None, (e[2], e[3]), None)
            m = solve_layer(T, withE, mouth)
            full = compose(body[0], eyes[e[1]], mouth[m[1]] if m else None, (e[2], e[3]), (m[2], m[3]) if m else None)
            left = int((full != T).any(axis=2).sum())
            res.update(id=name, score=round(float(sc), 3), eye=[e[1], e[2], e[3]], mouth=[m[1], m[2], m[3]] if m else None, left=left)
            if left == 0: break
        out.append(res)
        if verbose: print(res)
    return out

if __name__ == '__main__':
    src = sys.argv[1]
    res = solve_source(src)
    json.dump(res, open(HERE + 'chars_%s.json' % src, 'w'))
    ok = [r for r in res if r['id'] and r.get('left') == 0]
    print(src, 'groups', len(res), 'exact', len(ok), 'partial', len([r for r in res if r['id'] and r.get('left')]), 'none', len([r for r in res if not r['id']]))
    for r in res:
        if not r['id'] or r.get('left'): print('  ', r)
