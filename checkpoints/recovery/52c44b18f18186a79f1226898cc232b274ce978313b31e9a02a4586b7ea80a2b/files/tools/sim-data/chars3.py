# Per-frame face placement for every matched character (large and small sprites), plus a visual check.
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, sys, numpy as np
from PIL import Image
sys.path.insert(0, HERE)
import chars2
from chars2 import frames, bbox, idx, ROOT

def raw_frames(src, sid):
    r = idx[(src, 'main', sid)]
    im = np.array(Image.open(ROOT + r['sheets'][0]).convert('RGBA'))
    w, h, cols = r['width'], r['height'], r['columns']
    return [im[(f // cols) * h:(f // cols) * h + h, (f % cols) * w:(f % cols) * w + w] for f in range(r['frames'])]

def ink_box(L, off):
    bb = bbox(L)
    if bb is None: return None
    return (bb[0] + off[0], bb[1] + off[1], bb[2] + off[0], bb[3] + off[1])

def union(a, b):
    if a is None: return b
    if b is None: return a
    return (min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3]))

def frame_shifts(body, face_box, size):
    """For each body frame: [tx, ty] to add to the frame-0 face offsets, or None when the face should not be drawn."""
    W = H = size
    b0 = bbox(body[0]); out = [[0, 0]]
    fx0, fy0, fx1, fy1 = face_box
    cx, cy = (fx0 + fx1) / 2, (fy0 + fy1) / 2
    u = (cx - b0[0]) / max(1, b0[2] - b0[0]); v = (cy - b0[1]) / max(1, b0[3] - b0[1])
    m = 3 if size == 64 else 2
    wx0, wy0, wx1, wy1 = max(0, fx0 - m), max(0, fy0 - m), min(W, fx1 + m), min(H, fy1 + m)
    P0 = body[0][wy0:wy1, wx0:wx1]
    for k in range(1, len(body)):
        bk = bbox(body[k])
        if bk is None: out.append(None); continue
        w0, h0 = b0[2] - b0[0], b0[3] - b0[1]; wk, hk = bk[2] - bk[0], bk[3] - bk[1]
        # a lying / rolled-over body: aspect changes a lot
        if abs(np.log((wk / hk) / (w0 / h0))) > 0.42: out.append(None); continue
        px = bk[0] + u * wk - cx; py = bk[1] + v * hk - cy
        best = None
        R = 2 if size == 64 else 1
        for ty in range(int(round(py)) - R, int(round(py)) + R + 1):
            for tx in range(int(round(px)) - R, int(round(px)) + R + 1):
                x0, y0, x1, y1 = wx0 + tx, wy0 + ty, wx1 + tx, wy1 + ty
                if x0 < 0 or y0 < 0 or x1 > W or y1 > H: continue
                Pk = body[k][y0:y1, x0:x1]
                sc = (Pk == P0).all(axis=2).mean() - 0.004 * (abs(tx - px) + abs(ty - py))
                if best is None or sc > best[0]: best = (sc, tx, ty)
        if best is None or best[0] < 0.55: out.append(None)
        else: out.append([best[1], best[2]])
    return out

def small_offsets(big0, small0, bigE, bigM, eo, mo, smE, smM):
    """Place the small eye / mouth layers so the small composite best matches the large one at half size."""
    def comp(body, E, M, e, m, size):
        C = body.astype(np.int32).copy()
        for L, o in ((M, m), (E, e)):
            if L is None or o is None: continue
            h, w = L.shape[:2]
            for y in range(h):
                for x in range(w):
                    if L[y, x, 3] > 0:
                        X, Y = x + o[0], y + o[1]
                        if 0 <= X < size and 0 <= Y < size: C[Y, X] = L[y, x]
        return C
    target = comp(big0, bigE, bigM, eo, mo, 64)
    half = target.reshape(32, 2, 32, 2, 4).mean(axis=(1, 3))
    def best_for(L, guess, base):
        if L is None or bbox(L) is None: return [int(guess[0]), int(guess[1])]
        best = None
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                o = (int(round(guess[0])) + dx, int(round(guess[1])) + dy)
                C = comp(base, L, None, o, None, 32)
                bb = bbox(L); x0, y0, x1, y1 = max(0, bb[0] + o[0] - 1), max(0, bb[1] + o[1] - 1), min(32, bb[2] + o[0] + 1), min(32, bb[3] + o[1] + 1)
                if x1 <= x0 or y1 <= y0: continue
                err = np.abs(C[y0:y1, x0:x1, :3] - half[y0:y1, x0:x1, :3]).mean() + 0.6 * (abs(dx) + abs(dy))
                if best is None or err < best[0]: best = (err, o)
        return [best[1][0], best[1][1]] if best else [int(guess[0]), int(guess[1])]
    se = best_for(smE, (eo[0] / 2, eo[1] / 2), small0)
    sm = best_for(smM, (mo[0] / 2, mo[1] / 2), small0) if mo else None
    return se, sm

def solve(src):
    res = json.load(open(HERE + 'chars_%s.json' % src)); out = {}
    for r in res:
        if not r['id'] or r.get('left'): continue
        g = r['group']
        B = raw_frames(src, g[0]); E = raw_frames(src, g[1]); M = raw_frames(src, g[2])
        b = raw_frames(src, g[3]); e = raw_frames(src, g[4]); m = raw_frames(src, g[5])
        eo = r['eye'][1:]; mo = r['mouth'][1:] if r['mouth'] else None
        fb = union(ink_box(E[0], eo), ink_box(M[0], mo) if mo else None)
        if fb is None: fb = bbox(B[0])
        big = frame_shifts(B, fb, 64)
        se, sm = small_offsets(B[0], b[0], E[0], M[0] if mo else None, eo, mo, e[0], m[0] if mo else None)
        fbs = union(ink_box(e[0], se), ink_box(m[0], sm) if sm else None)
        if fbs is None: fbs = bbox(b[0])
        small = frame_shifts(b, fbs, 32)
        out[r['id']] = dict(g=g, eo=eo, mo=mo, bf=big, se=se, sm=sm, sf=small)
    return out

if __name__ == '__main__':
    src = sys.argv[1]
    out = solve(src)
    json.dump(out, open(HERE + 'charmap_%s.json' % src, 'w'))
    print(src, len(out), 'characters;', 'faceless big frames per char (avg):', np.mean([sum(1 for x in c['bf'] if x is None) for c in out.values()]))
