# Second pass: characters whose mouth is drawn over the eyes (beaks, big lips, a face on a screen).
import os
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
ZIP = os.environ.get('PARADISE_SPRITES', os.path.expanduser('~/Paradise-Sprite-Browser')).rstrip('/') + '/'  # the unzipped Paradise Sprite Browser
DIST = os.path.normpath(HERE + '../../dist') + '/'
import json, sys, numpy as np
sys.path.insert(0, HERE)
import chars2
from chars2 import *
want = ['kiwitchi', 'satelatchi', 'shigemi-san']

def solve_loose(target, layer_frames, pad=40, need=0.7):
    best = None; H, Wd = target.shape[:2]
    for fi, L in enumerate(layer_frames):
        bb = bbox(L)
        if bb is None: continue
        x0, y0, x1, y1 = bb; ink = L[y0:y1, x0:x1]; m = ink[..., 3] > 0; n = m.sum(); lh, lw = ink.shape[:2]
        for dy in range(-20, 70):
            for dx in range(-40, 44):
                tx, ty = pad + dx + x0, pad + dy + y0
                if tx < 0 or ty < 0 or tx + lw > Wd or ty + lh > H: continue
                T = target[ty:ty + lh, tx:tx + lw]
                ok = ((T == ink).all(axis=2) & m).sum()
                if ok < need * n: continue
                key = (ok, -abs(n - ok))
                if best is None or key > best[0]: best = (key, fi, dx, dy)
    return best

def compose2(body, eyes, mouth, eo, mo, pad=40):
    C = np.zeros((64 + 2 * pad, 64 + 2 * pad, 4), np.uint32)
    def put(L, dx, dy):
        h, w = L.shape[:2]; reg = C[pad + dy:pad + dy + h, pad + dx:pad + dx + w]; m = L[..., 3] > 0; reg[m] = L[m]
    put(body, 0, 0); put(eyes, eo[0], eo[1])
    if mouth is not None: put(mouth, mo[0], mo[1])
    return C

for src in ['water', 'jade', 'tropical', 'neon', 'mylab']:
    res = json.load(open(HERE + 'chars_%s.json' % src)); changed = False
    for r in res:
        if r['id'] and not r.get('left'): continue
        g = r['group']
        body = frames(src, g[0]); eyes = frames(src, g[1]); mouth = frames(src, g[2])
        for name in want:
            sc, ox, oy = locate(PORT[name], body[0])
            if sc < 0.6: continue
            T = canvas_from_port(PORT[name], ox, oy)
            m = solve_loose(T, mouth, need=0.999)
            e = solve_loose(T, eyes, need=0.5)
            if e is None: print(src, g[0], name, 'no eyes'); continue
            full = compose2(body[0], eyes[e[1]], mouth[m[1]] if m else None, (e[2], e[3]), (m[2], m[3]) if m else None)
            left = int((full != T).any(axis=2).sum())
            print(src, g[0], name, 'score', round(float(sc), 2), 'eye', e[1:], 'mouth', m[1:] if m else None, 'left', left)
            if left <= 6:
                r.update(id=name, score=round(float(sc), 3), eye=[e[1], e[2], e[3]], mouth=[m[1], m[2], m[3]] if m else None, left=0, mouthTop=True); changed = True
    if changed: json.dump(res, open(HERE + 'chars_%s.json' % src, 'w'))
