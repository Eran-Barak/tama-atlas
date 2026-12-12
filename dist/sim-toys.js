'use strict';
// Outside toys in the shell simulators: the guide's own picture of every Lab Shop toy, and how Tamas play with them
// in Field view. Loaded with the simulators, after sim-core.js and before sim.js. Every toy is drawn here in code;
// no Bandai artwork is used. With a visitor's own sprite pack, a toy the pack names uses the pack's picture.
//
// What the device does. "You can arrange the things you get in the field! … They might even play with what you put
// there!" (Bandai's Paradise manual, p. 15, with a Tama standing on a tree stump under a music note). Field view's
// Outside Toy menu has Place and Remove (p. 11). A toy goes on a chosen spot, with a pink cursor over yellow marks
// (p. 15), then "Place here?" (My Lab manual, p. 19). Each field has four spots, eight once expanded; a large toy takes
// two, the two left-most or the two right-most (Tamagotchi Wiki, Tama Field, read through search results). Tamas in
// the field use the toys by themselves, and a second Tama can join one on a large toy (Mimitchi's logs, November 15,
// 2025: Mametchi joined Mimitchi in the boxing ring). The motions below are the guide's own: how each toy moves on the
// device is a simulator estimate.
const tamaToys = (() => {
  const A = simArt;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const TAU = Math.PI * 2;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => motion.matches;

  /* ---------- Colours ---------- */
  const K = '#38405a', // outline
    W = '#ffffff',
    CREAM = '#fff4dc',
    GREY = '#cfd5e2',
    GREY2 = '#97a0b4',
    SLATE = '#5f6884',
    RED = '#f2555f',
    RED2 = '#b9384b',
    RED3 = '#ffa3a3',
    ORANGE = '#ff9d42',
    ORANGE2 = '#d06a24',
    YEL = '#ffd84a',
    YEL2 = '#e0a32a',
    YEL3 = '#fff3a8',
    GREEN = '#5cc45e',
    GREEN2 = '#2f8a4f',
    GREEN3 = '#b2ea8c',
    BLUE = '#4f90e6',
    BLUE2 = '#2c5aac',
    BLUE3 = '#a9d4ff',
    SKY = '#6ed2f6',
    SKY2 = '#2b9ed6',
    SKY3 = '#cdf3ff',
    PINK = '#ff90c2',
    PINK2 = '#d35a95',
    PINK3 = '#ffd3e8',
    PURP = '#a77ce8',
    PURP2 = '#6c4ab6',
    PURP3 = '#dccbff',
    WOOD = '#b57c4a',
    WOOD2 = '#7d5032',
    WOOD3 = '#e0b27c',
    SAND = '#f4d99f',
    SAND2 = '#d6b06a',
    ICE = '#dcf4ff',
    ICE2 = '#a2d6f2',
    ICE3 = '#f8fdff',
    STONE = '#a9adbd',
    STONE2 = '#717789',
    DARK = '#2b3150',
    SHADOW = 'rgba(30,40,90,.22)';

  /* ---------- A small pixel painter ---------- */
  // Every shape lands on whole pixels, so toys keep the crisp look of the field around them.
  function painter(c) {
    const p = {
      c,
      r(x, y, w, h, col) {
        if (w > 0 && h > 0) {
          c.fillStyle = col;
          c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
        }
        return p;
      },
      d(x, y, col) {
        c.fillStyle = col;
        c.fillRect(Math.round(x), Math.round(y), 1, 1);
        return p;
      },
      // A filled oval inside the box x, y, w, h, one pixel row at a time.
      ov(x, y, w, h, col) {
        c.fillStyle = col;
        for (let j = 0; j < h; j++) {
          const v = (j + 0.5 - h / 2) / (h / 2),
            half = (w / 2) * Math.sqrt(Math.max(0, 1 - v * v)),
            l = Math.round(x + w / 2 - half),
            r = Math.round(x + w / 2 + half);
          if (r > l) c.fillRect(l, Math.round(y) + j, r - l, 1);
        }
        return p;
      },
      // An oval with a one-pixel edge.
      oo(x, y, w, h, edge, fill) {
        p.ov(x, y, w, h, edge);
        return p.ov(x + 1, y + 1, w - 2, h - 2, fill);
      },
      ln(x0, y0, x1, y1, col) {
        c.fillStyle = col;
        x0 = Math.round(x0);
        y0 = Math.round(y0);
        x1 = Math.round(x1);
        y1 = Math.round(y1);
        const dx = Math.abs(x1 - x0),
          dy = -Math.abs(y1 - y0),
          sx = x0 < x1 ? 1 : -1,
          sy = y0 < y1 ? 1 : -1;
        let err = dx + dy;
        for (let k = 0; k < 400; k++) {
          c.fillRect(x0, y0, 1, 1);
          if (x0 === x1 && y0 === y1) break;
          const e2 = 2 * err;
          if (e2 >= dy) ((err += dy), (x0 += sx));
          if (e2 <= dx) ((err += dx), (y0 += sy));
        }
        return p;
      },
      // A filled polygon, even-odd, sampled at pixel centres. pts: [x0, y0, x1, y1, …]
      pg(pts, col) {
        c.fillStyle = col;
        const ys = pts.filter((_, i) => i % 2),
          top = Math.floor(Math.min(...ys)),
          bot = Math.ceil(Math.max(...ys));
        for (let y = top; y < bot; y++) {
          const cy = y + 0.5,
            xs = [];
          for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
            const yi = pts[i + 1],
              yj = pts[j + 1];
            if (yi > cy !== yj > cy) xs.push(pts[i] + ((cy - yi) * (pts[j] - pts[i])) / (yj - yi));
          }
          xs.sort((a, b) => a - b);
          for (let k = 0; k + 1 < xs.length; k += 2) {
            const l = Math.round(xs[k]),
              r = Math.round(xs[k + 1]);
            if (r > l) c.fillRect(l, y, r - l, 1);
          }
        }
        return p;
      },
      // A circle's edge, one pixel wide.
      ring(cx, cy, rad, col) {
        c.fillStyle = col;
        let x = rad,
          y = 0,
          err = 1 - rad;
        while (x >= y) {
          for (const [a, b] of [[x, y], [y, x], [-y, x], [-x, y], [-x, -y], [-y, -x], [y, -x], [x, -y]]) c.fillRect(Math.round(cx + a), Math.round(cy + b), 1, 1); // prettier-ignore
          y++;
          if (err < 0) err += 2 * y + 1;
          else (x--, (err += 2 * (y - x) + 1));
        }
        return p;
      },
      // Paint with the next calls rubbing out instead of adding.
      erase(fn) {
        c.save();
        c.globalCompositeOperation = 'destination-out';
        fn();
        c.restore();
        return p;
      },
    };
    return p;
  }
  const shadow = (p, cx, cy, w, h) => p.ov(cx - w / 2, cy - h / 2, w, h, SHADOW);
  // A post with a light side: two pixels of colour inside a dark edge.
  function post(p, x, y, h, col = WOOD, lit = WOOD3) {
    p.r(x - 1, y - 1, 4, h + 1, K);
    p.r(x, y, 2, h, col);
    p.r(x, y, 1, h, lit);
  }
  // A shiny ball: an outlined disc, a darker lower right and a highlight.
  function ball(p, x, y, d, col, dark, lite) {
    p.oo(x, y, d, d, K, dark);
    p.ov(x + 1, y + 1, d - 3, d - 3, col);
    if (d >= 6) p.ov(x + Math.round(d * 0.22), y + Math.round(d * 0.2), Math.max(2, Math.round(d * 0.3)), Math.max(1, Math.round(d * 0.22)), lite);
    else p.d(x + 1, y + 1, lite);
  }
  // Four little stars a toy sheds now and then.
  function twinkle(p, x, y, col = W) {
    p.d(x, y - 1, col).d(x - 1, y, col).d(x, y, col).d(x + 1, y, col).d(x, y + 1, col);
  }

  /* ---------- The pictures ---------- */
  // w, h: the picture. The toy stands on its anchor, the middle of its foot, three pixels above the bottom edge.
  // back(p, f) paints frame f; front(p, f), when present, paints what stands in front of a Tama using the toy.
  // render(p, inst, riders), when present, paints the toy itself each frame, with its riders in place.
  const ART = {};
  // Trampoline: a padded ring on short legs, the mat dipping under a jump.
  ART.toy_tramp = {
    w: 68, h: 28, n: 3,
    back(p, f) {
      shadow(p, 34, 23, 64, 8);
      for (const x of [8, 58]) post(p, x, 13, 11, GREY2, GREY);
      for (const x of [21, 45]) post(p, x, 15, 10, GREY2, GREY);
      p.oo(1, 4, 66, 18, K, BLUE2); // the pad's side
      p.oo(1, 2, 66, 17, K, BLUE);
      p.ov(4, 3, 60, 4, BLUE3);
      p.oo(8, 6, 52, 11, K, DARK); // the mat
      p.ov(12, 7 + f, 44, 7 - f, '#3c4470');
      if (f) p.ov(20, 9 + f, 28, 4, '#232843');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        p.d(34 + Math.cos(a) * 28, 11 + Math.sin(a) * 6.6, GREY);
      }
    },
    front(p) {
      p.oo(1, 4, 66, 18, K, BLUE2);
      p.oo(1, 2, 66, 17, K, BLUE);
      p.erase(() => (p.ov(8, 6, 52, 11, '#000'), p.r(0, 0, 68, 12, '#000')));
    },
  };
  // Ball Pit: a soft-sided pit brimming with coloured balls.
  const pitBalls = (p, f, y0, y1, seed) => {
    const cols = [RED, YEL, BLUE, GREEN, PINK, SKY],
      lite = [RED3, YEL3, BLUE3, GREEN3, PINK3, SKY3];
    for (let i = 0; i < 34; i++) {
      const k = (i * 37 + seed) % 97,
        x = 8 + ((k * 7 + i * 11) % 52),
        y = y0 + ((k * 3 + i * 5) % Math.max(1, y1 - y0)) + ((f + i) % 3 === 0 ? -1 : 0),
        c = i % 6;
      p.ov(x, y, 5, 5, K).ov(x + 1, y + 1, 3, 3, cols[c]).d(x + 1, y + 1, lite[c]);
    }
  };
  ART.toy_ballpit = {
    w: 68, h: 30, n: 3,
    back(p, f) {
      shadow(p, 34, 25, 66, 8);
      p.oo(1, 4, 66, 22, K, SKY2);
      p.oo(3, 4, 62, 16, K, SKY);
      p.ov(7, 6, 54, 11, '#3d6fb0');
      pitBalls(p, f, 6, 13, 3);
    },
    front(p, f) {
      p.oo(1, 4, 66, 22, K, SKY2);
      p.ov(4, 12, 60, 8, SKY);
      for (let x = 6; x < 64; x += 6) p.r(x, 15, 3, 6, W);
      p.erase(() => (p.ov(6, 5, 56, 13, '#000'), p.r(0, 0, 68, 10, '#000')));
      pitBalls(p, f + 1, 11, 14, 11);
      p.erase(() => p.r(0, 0, 68, 11, '#000'));
    },
  };
  // Boxing Ring: a square canvas on a platform, a post at each corner and three ropes.
  const ringPosts = [[6, 24], [62, 24], [14, 6], [54, 6]];
  const ropes = (p, y0, front) => {
    const cols = [RED, W, BLUE];
    for (let k = 0; k < 3; k++) {
      const y = y0 + k * 4;
      if (front) p.ln(7, y + 18, 63, y + 18, cols[k]);
      else {
        p.ln(15, y, 55, y, cols[k]);
        p.ln(7, y + 18, 15, y, cols[k]);
        p.ln(63, y + 18, 55, y, cols[k]);
      }
    }
  };
  ART.toy_boxing = {
    w: 70, h: 42, n: 1,
    back(p) {
      shadow(p, 35, 37, 70, 8);
      p.pg([2, 29, 68, 29, 68, 36, 2, 36], K);
      p.pg([3, 30, 67, 30, 67, 35, 3, 35], '#d9475a');
      p.r(3, 30, 64, 1, '#f37f87');
      p.pg([2, 30, 14, 12, 56, 12, 68, 30], K);
      p.pg([4, 29, 15, 13, 55, 13, 66, 29], '#5ba3e8');
      p.pg([9, 27, 17, 15, 53, 15, 61, 27], '#78b8f0');
      for (const [x, y] of ringPosts.slice(2)) post(p, x, y, 10, y < 10 ? RED : BLUE, W);
      ropes(p, 8, false);
      for (const [x, y] of ringPosts.slice(0, 2)) post(p, x, y - 4, 10, x < 30 ? BLUE : RED, W);
    },
    front(p) {
      ropes(p, 8, true);
      for (const [x, y] of ringPosts.slice(0, 2)) post(p, x, y - 4, 10, x < 30 ? BLUE : RED, W);
    },
  };
  // Exercise Wheel: a wheel on a stand that turns while a Tama runs inside.
  ART.toy_wheel = {
    w: 36, h: 40, n: 8,
    back(p, f) {
      shadow(p, 18, 35, 30, 6);
      p.pg([6, 36, 10, 36, 19, 18, 17, 17], K).pg([7, 35, 9, 35, 18, 18], GREY2);
      p.pg([30, 36, 26, 36, 17, 18, 19, 17], K).pg([29, 35, 27, 35, 18, 18], GREY2);
      p.ring(18, 18, 15, K).ring(18, 18, 14, YEL2).ring(18, 18, 13, K);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + (f / 8) * (TAU / 12);
        p.ln(18 + Math.cos(a) * 13, 18 + Math.sin(a) * 13, 18 + Math.cos(a) * 14, 18 + Math.sin(a) * 14, YEL);
        if (i % 3 === 0) p.ln(18, 18, 18 + Math.cos(a) * 12, 18 + Math.sin(a) * 12, i % 2 ? '#c99a44' : '#b7893a');
      }
      p.oo(15, 15, 7, 7, K, YEL2).d(17, 17, YEL3);
    },
    front(p, f) {
      p.ring(18, 18, 15, K).ring(18, 18, 14, YEL).ring(18, 18, 13, K);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + (f / 8) * (TAU / 12);
        p.d(18 + Math.cos(a) * 14, 18 + Math.sin(a) * 14, YEL3);
      }
      p.erase(() => p.r(0, 0, 36, 24, '#000'));
    },
  };
  // Hurdle: a striped bar on two feet.
  ART.toy_hurdle = {
    w: 34, h: 22, n: 1,
    back(p) {
      shadow(p, 17, 18, 32, 5);
      for (const x of [3, 29]) post(p, x, 7, 12, W, GREY);
      p.r(1, 18, 8, 2, K).r(25, 18, 8, 2, K);
      p.r(2, 5, 30, 5, K);
      for (let x = 3; x < 31; x += 4) p.r(x, 6, 2, 3, RED).r(x + 2, 6, 2, 3, W);
    },
  };
  // Punching Bag: a bag on a spring, on a round base. Bandai's Sky capture (how-to page, gif_care03.gif) shows a Tama
  // beside a punching toy like this, side-on, hitting it: it bends away from the Tama, springs upright and swings back.
  ART.toy_punchbag = {
    w: 24, h: 42, n: 1,
    back(p) {
      shadow(p, 12, 38, 22, 5);
      p.oo(4, 34, 16, 6, K, SLATE);
      p.ov(5, 35, 14, 3, '#8f98b8');
    },
    render(p, inst) {
      const a = -(inst.swing || 0), // a punch from the right pushes it left
        bx = 12,
        by = 35,
        len = 9,
        ex = bx + Math.sin(a) * len,
        ey = by - Math.cos(a) * len;
      // The spring, bending with the bag.
      for (let i = 0; i < 6; i++) {
        const k = i / 6,
          k2 = (i + 1) / 6,
          off = i % 2 ? 2 : -2;
        p.ln(bx + (ex - bx) * k + off * Math.cos(a), by + (ey - by) * k + off * Math.sin(a), bx + (ex - bx) * k2 - off * Math.cos(a), by + (ey - by) * k2 - off * Math.sin(a), GREY2);
      }
      p.c.save();
      p.c.translate(Math.round(ex), Math.round(ey));
      p.c.rotate(a);
      const q = painter(p.c);
      q.oo(-6, -24, 13, 25, K, RED2);
      q.ov(-5, -23, 10, 22, RED);
      q.r(-3, -20, 2, 14, RED3);
      q.r(-6, -16, 13, 2, K).r(-6, -6, 13, 2, K);
      q.r(-3, 0, 7, 2, K);
      p.c.restore();
    },
  };
  // Punching Machine: an arcade cabinet with a score screen and a pad that tips back when hit.
  ART.toy_punchmachine = {
    w: 30, h: 46, n: 1,
    back(p) {
      shadow(p, 15, 41, 28, 6);
      p.r(5, 6, 20, 36, K).r(6, 7, 18, 34, '#7b5cd6');
      p.r(6, 7, 3, 34, PURP3);
      p.r(8, 9, 14, 9, K).r(9, 10, 12, 7, '#132036');
      p.r(4, 36, 22, 6, K).r(5, 37, 20, 4, PURP2);
      p.r(11, 2, 8, 5, K).r(12, 3, 6, 3, YEL);
    },
    render(p, inst) {
      const hit = inst.hit || 0,
        score = inst.score || 0;
      // The score, in three tiny lit digits.
      const DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
      String(score).padStart(3, '0').slice(-3).split('').forEach((ch, k) => {
        const bits = DIG[+ch];
        for (let i = 0; i < 15; i++) if (bits[i] === '1') p.d(10 + k * 4 + (i % 3), 11 + Math.floor(i / 3), hit > 0 ? YEL : '#ff7a5c');
      });
      // The pad on its arm.
      const tip = Math.round(hit * 3);
      p.r(13, 20, 4, 6, K).r(14, 21, 2, 4, GREY);
      p.oo(10 - tip, 22 - tip, 10, 10, K, RED);
      p.ov(12 - tip, 24 - tip, 5, 4, RED3);
    },
  };
  // Pool: an inflatable ring pool with rippling water.
  const poolWater = (p, f, x, y, w, h, deep, mid, lite) => {
    p.ov(x, y, w, h, mid);
    p.ov(x + 3, y + 2, w - 6, h - 4, deep);
    for (let i = 0; i < 5; i++) {
      const rx = x + 6 + ((i * 13 + f * 3) % (w - 14)),
        ry = y + 2 + ((i * 5 + f) % Math.max(1, h - 4));
      p.r(rx, ry, 4, 1, lite);
    }
  };
  function tube(p, x, y, w, h, a, b, stripes = 10) {
    p.oo(x, y + 2, w, h, K, a);
    p.oo(x, y, w, h, K, a);
    for (let i = 0; i < stripes; i++) {
      const t0 = (i / stripes) * TAU;
      if (i % 2) continue;
      for (let k = 0; k < 6; k++) {
        const t = t0 + (k / 6) * (TAU / stripes);
        p.r(x + w / 2 + Math.cos(t) * (w / 2 - 2) - 1, y + h / 2 + Math.sin(t) * (h / 2 - 2) - 1, 2, 2, b);
      }
    }
  }
  ART.toy_pool = {
    w: 72, h: 28, n: 4,
    back(p, f) {
      shadow(p, 36, 23, 72, 8);
      tube(p, 1, 3, 70, 20, BLUE, W, 12);
      p.ov(7, 6, 58, 13, K);
      poolWater(p, f, 8, 7, 56, 11, '#4fc6ef', '#7fdcfa', W);
    },
    front(p) {
      tube(p, 1, 3, 70, 20, BLUE, W, 12);
      p.erase(() => (p.ov(7, 6, 58, 13, '#000'), p.r(0, 0, 72, 13, '#000')));
    },
  };
  ART.toy_tpool = {
    w: 74, h: 30, n: 4,
    back(p, f) {
      shadow(p, 37, 25, 74, 8);
      tube(p, 1, 5, 72, 20, ORANGE, YEL3, 12);
      p.ov(7, 8, 60, 13, K);
      poolWater(p, f, 8, 9, 58, 11, '#2fc5c0', '#6fe3d8', W);
      // A little inflatable palm on the rim.
      p.r(62, 0, 2, 8, K).r(63, 1, 1, 7, WOOD3);
      p.pg([63, 1, 56, 4, 58, 1], GREEN).pg([63, 1, 70, 4, 68, 1], GREEN).pg([63, 1, 61, -2, 66, -2], GREEN2);
    },
    front(p) {
      tube(p, 1, 5, 72, 20, ORANGE, YEL3, 12);
      p.erase(() => (p.ov(7, 8, 60, 13, '#000'), p.r(0, 0, 74, 15, '#000')));
    },
  };
  // Mat: a striped mat for lying out on.
  ART.toy_mat = {
    w: 66, h: 18, n: 1,
    back(p) {
      shadow(p, 33, 14, 64, 6);
      p.pg([8, 3, 64, 3, 58, 14, 2, 14], K);
      const cols = [PINK, W, YEL, W, SKY, W];
      for (let i = 0; i < 9; i++) {
        const x0 = 9 + i * 6.1,
          x1 = x0 + 6.1;
        p.pg([x0, 4, x1, 4, x1 - 6, 13, x0 - 6, 13], cols[i % 6]);
      }
      p.r(3, 13, 55, 1, '#cf6f9b');
    },
  };
  // Balance Ball: a big yellow exercise ball (Bandai's shop picture shows it yellow with a white shine).
  // render paints it rolled by inst.roll and lifted by inst.squash.
  // Balance Ball: a big striped ball. Bandai's Water capture (how-to page, gif_other05.gif) shows a Tama standing on
  // top while the stripes roll under its feet: it wobbles, falls off, sits beside the ball for a while and hops back
  // on. The ball stays where it is.
  const ballCache = new Map();
  function ballFrame(step) {
    let cv = ballCache.get(step);
    if (cv) return cv;
    const m = A.mk(34, 34),
      c = m.c,
      r = 16,
      roll = (step / 12) * Math.PI;
    for (let y = 0; y < 34; y++)
      for (let x = 0; x < 34; x++) {
        const dx = x - 16.5,
          dy = y - 16.5,
          d = Math.hypot(dx, dy);
        if (d > r + 0.5) continue;
        if (d > r - 0.7) {
          c.fillStyle = K;
        } else {
          // Stripes run from pole to pole; their longitude turns as the ball rolls under the Tama.
          const lon = Math.asin(clamp(dx / Math.sqrt(Math.max(1, r * r - dy * dy)), -1, 1)) + roll,
            band = Math.floor((lon / Math.PI) * 6 + 60) % 2,
            dark = dx + dy > r * 0.9;
          c.fillStyle = band ? (dark ? ORANGE2 : ORANGE) : dark ? YEL2 : YEL;
        }
        c.fillRect(x, y, 1, 1);
      }
    c.fillStyle = W;
    c.fillRect(8, 6, 5, 3);
    c.fillRect(7, 8, 3, 3);
    c.fillStyle = YEL3;
    c.fillRect(10, 10, 2, 2);
    ballCache.set(step, (cv = m.cv));
    return cv;
  }
  ART.toy_ball = {
    w: 36, h: 38, n: 1,
    back(p) {
      shadow(p, 18, 34, 30, 6);
    },
    render(p, inst) {
      const step = ((Math.round((inst.roll || 0) * 4) % 12) + 12) % 12;
      p.c.drawImage(ballFrame(step), 1, 1);
    },
  };
  // Ball: a bigger, panelled ball for kicking about (Orange, White and Neon).
  ART.toy_bigball = {
    w: 24, h: 24, n: 8,
    back(p, f) {
      p.oo(2, 2, 20, 20, K, W);
      p.ov(3, 3, 17, 17, '#f2f2f2');
      const a = (f / 8) * TAU;
      for (let k = 0; k < 3; k++) {
        const t = a + (k / 3) * TAU,
          x = 12 + Math.cos(t) * 5.5,
          y = 12 + Math.sin(t) * 5.5;
        p.ov(x - 3, y - 3, 6, 6, k === 0 ? RED : k === 1 ? BLUE : YEL);
      }
      p.ov(9, 9, 6, 6, K).ov(10, 10, 4, 4, GREEN);
      p.ov(6, 5, 5, 3, W);
    },
  };
  // Parasol: a striped canopy on a pole, with a base.
  function parasol(p, a, b, trim, leaf) {
    shadow(p, 18, 39, 34, 6);
    p.r(13, 38, 10, 3, K).r(14, 38, 8, 2, SLATE);
    post(p, 17, 8, 30, W, GREY);
    p.pg([2, 14, 18, 2, 34, 14, 30, 16, 26, 14, 22, 16, 18, 14, 14, 16, 10, 14, 6, 16], K);
    p.pg([4, 13, 18, 3, 32, 13], a);
    for (let i = 0; i < 4; i++) p.pg([18, 3, 6 + i * 7.5, 13, 9.75 + i * 7.5, 13], i % 2 ? a : b);
    p.pg([4, 13, 32, 13, 29, 15, 26, 13, 22, 15, 18, 13, 14, 15, 10, 13, 7, 15], trim);
    p.ln(10, 6, 16, 3, W);
    if (leaf) for (let x = 5; x < 32; x += 4) p.pg([x, 13, x + 2, 13, x + 1, 17], GREEN);
    p.r(17, 0, 2, 3, K).d(17, 1, YEL);
  }
  ART.toy_parasol = { w: 36, h: 44, n: 1, back: (p) => parasol(p, RED, W, RED2) };
  ART.toy_tparasol = { w: 36, h: 44, n: 1, back: (p) => parasol(p, '#ffb13b', '#43c59e', ORANGE2, true) };
  // Swim Ring: a striped ring lying on the ground. A Tama stands in the hole.
  ART.toy_ring = {
    w: 30, h: 16, n: 1,
    back(p) {
      shadow(p, 15, 12, 30, 5);
      tube(p, 1, 2, 28, 11, PINK, W, 8);
      p.ov(9, 5, 12, 5, K).ov(10, 6, 10, 3, '#6f8a5b');
    },
    front(p) {
      tube(p, 1, 2, 28, 11, PINK, W, 8);
      p.erase(() => (p.ov(9, 5, 12, 5, '#000'), p.r(0, 0, 30, 8, '#000')));
    },
  };
  // Flamingo Swim Ring: a pink float with a long neck. A Tama sits on its back.
  ART.toy_flamingo = {
    w: 32, h: 34, n: 1,
    back(p) {
      shadow(p, 15, 30, 30, 5);
      tube(p, 1, 19, 28, 11, PINK, PINK3, 8);
      p.ov(9, 22, 12, 5, K).ov(10, 23, 10, 3, '#6f8a5b');
      p.pg([24, 22, 26, 8, 27, 3, 31, 3, 31, 7, 28, 7, 28, 22], K);
      p.pg([25, 21, 27, 8, 28, 4, 30, 4, 30, 6, 27, 6, 27, 21], PINK);
      p.r(30, 5, 2, 2, YEL2).d(28, 5, K);
    },
    front(p) {
      tube(p, 1, 19, 28, 11, PINK, PINK3, 8);
      p.erase(() => (p.ov(9, 22, 12, 5, '#000'), p.r(0, 0, 32, 25, '#000')));
    },
  };
  // Blanket: a gingham picnic blanket.
  ART.toy_blanket = {
    w: 34, h: 14, n: 1,
    back(p) {
      shadow(p, 17, 10, 34, 5);
      p.pg([6, 2, 33, 2, 28, 11, 1, 11], K);
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 8; i++) {
          const x = 7 + i * 3.2 - j * 1.4,
            y = 3 + j * 2;
          p.pg([x, y, x + 3.2, y, x + 2, y + 2, x - 1.2, y + 2], (i + j) % 2 ? W : RED);
        }
      p.r(2, 11, 26, 1, RED2);
    },
  };
  // Cat Toy: a wand on a stand with a feathered pompom swinging from its tip.
  ART.toy_cattoy = {
    w: 28, h: 40, n: 1,
    back(p) {
      shadow(p, 8, 36, 14, 4);
      p.r(3, 35, 10, 3, K).r(4, 35, 8, 2, WOOD);
      p.ln(8, 35, 8, 10, K).ln(9, 35, 9, 11, WOOD3);
      for (let k = 0; k < 10; k++) p.d(9 + k * 1.3, 10 - Math.sin(k / 3) * 5, k % 2 ? K : SLATE);
    },
    render(p, inst) {
      const a = inst.swing || 0,
        ax = 21,
        ay = 7,
        bx = ax + Math.sin(a) * 12,
        by = ay + Math.cos(a) * 12;
      p.ln(ax, ay, bx, by, GREY2);
      p.oo(bx - 3, by - 2, 7, 7, K, PINK);
      p.d(bx - 1, by, PINK3);
      p.pg([bx + 1, by + 3, bx + 4, by + 9, bx + 2, by + 4], YEL).pg([bx - 1, by + 3, bx - 3, by + 9, bx, by + 4], SKY);
    },
  };
  // Big House: a cottage with a red roof, a round window and a door. Tamas go in and look out.
  ART.toy_house = {
    w: 66, h: 60, n: 2,
    back(p, f) {
      shadow(p, 33, 55, 64, 8);
      p.r(8, 24, 50, 33, K).r(9, 25, 48, 31, CREAM);
      p.r(9, 25, 48, 4, '#f3dfb8');
      for (let y = 32; y < 56; y += 6) p.r(9, y, 48, 1, '#f0dcb4');
      p.pg([2, 27, 33, 4, 64, 27], K).pg([5, 26, 33, 6, 61, 26], RED);
      p.pg([9, 23, 33, 7, 24, 20], RED3);
      for (let x = 7; x < 60; x += 6) p.r(x, 26, 3, 2, RED2);
      p.r(46, 6, 7, 12, K).r(47, 7, 5, 10, WOOD).r(45, 5, 9, 3, K);
      // Window.
      p.oo(14, 31, 14, 12, K, f ? YEL3 : '#9dd6f5');
      p.r(20, 32, 2, 10, K).r(15, 36, 12, 2, K);
      p.r(13, 43, 16, 2, K).r(14, 43, 14, 1, WOOD3);
      // Door.
      p.r(37, 33, 16, 24, K);
      p.r(38, 34, 14, 22, f ? '#3a2b2a' : WOOD);
      if (!f) p.r(38, 34, 2, 22, WOOD3).r(49, 45, 2, 2, YEL);
      else p.r(50, 34, 2, 22, WOOD2);
      p.r(34, 56, 22, 2, K).r(35, 56, 20, 1, STONE);
      // Flowers by the wall.
      for (const [x, c] of [[11, PINK], [27, YEL], [58, PINK]]) p.r(x, 52, 1, 4, GREEN2).d(x, 51, c).d(x - 1, 52, c).d(x + 1, 52, c);
    },
  };
  // Straw House: a small hut with a thatched roof and an open doorway.
  ART.toy_strawhouse = {
    w: 38, h: 40, n: 1,
    back(p) {
      shadow(p, 19, 36, 36, 6);
      p.r(6, 18, 26, 19, K).r(7, 19, 24, 17, '#d9b277');
      for (let y = 21; y < 36; y += 3) p.r(7, y, 24, 1, '#c49b5e');
      p.pg([1, 21, 19, 2, 37, 21, 33, 23, 5, 23], K).pg([3, 21, 19, 4, 35, 21], '#e8c66a');
      for (let x = 5; x < 34; x += 3) p.ln(19, 4, x, 21, '#caa14a');
      p.r(13, 24, 12, 13, K).r(14, 25, 10, 12, '#3b2a24');
    },
  };
  // Igloo: a dome of snow blocks with a tunnel door.
  ART.toy_igloo = {
    w: 62, h: 38, n: 1,
    back(p) {
      shadow(p, 31, 34, 62, 7);
      p.oo(3, 4, 56, 62, K, ICE);
      p.erase(() => p.r(0, 35, 62, 40, '#000'));
      p.r(3, 34, 56, 1, K);
      p.ov(9, 7, 24, 12, ICE3);
      for (let y = 12; y < 34; y += 6) {
        const half = Math.sqrt(Math.max(0, 1 - ((y - 35) / 31) ** 2)) * 27;
        p.r(31 - half, y, half * 2, 1, ICE2);
        for (let x = 31 - half + ((y / 6) % 2) * 5; x < 31 + half; x += 10) p.r(x, y - 5, 1, 5, ICE2);
      }
      p.oo(37, 18, 22, 22, K, ICE);
      p.erase(() => p.r(36, 35, 26, 10, '#000'));
      p.r(37, 34, 22, 1, K);
      p.oo(42, 23, 12, 16, K, '#2e3d5c');
      p.erase(() => p.r(40, 35, 16, 6, '#000'));
    },
  };
  // Ice Castle: towers of ice with pointed roofs, a gate and a balcony.
  ART.toy_icecastle = {
    w: 68, h: 64, n: 1,
    back(p) {
      shadow(p, 34, 60, 68, 8);
      const tower = (x, y, w, h) => {
        p.r(x, y, w, h, K).r(x + 1, y + 1, w - 2, h - 1, ICE);
        p.r(x + 1, y + 1, 2, h - 1, ICE3);
        for (let yy = y + 5; yy < y + h; yy += 6) p.r(x + 1, yy, w - 2, 1, ICE2);
        p.pg([x - 2, y + 1, x + w / 2, y - 12, x + w + 2, y + 1], K).pg([x, y, x + w / 2, y - 10, x + w, y], '#7fb8ec');
        p.ln(x + w / 2 - 1, y - 9, x + 1, y - 1, ICE3);
      };
      p.r(10, 30, 48, 28, K).r(11, 31, 46, 27, ICE);
      for (let y = 36; y < 58; y += 6) p.r(11, y, 46, 1, ICE2);
      for (let x = 11; x < 57; x += 6) p.r(x, 27, 4, 4, K).r(x + 1, 28, 2, 3, ICE);
      tower(2, 22, 14, 36);
      tower(52, 22, 14, 36);
      tower(26, 12, 16, 22);
      p.oo(28, 40, 12, 22, K, '#2d4068');
      p.erase(() => p.r(26, 58, 16, 6, '#000'));
      p.r(26, 57, 16, 1, K);
      p.oo(30, 18, 8, 9, K, '#2d4068'); // the balcony window
      p.r(28, 26, 12, 2, K).r(29, 26, 10, 1, ICE3);
      for (const [x, y] of [[6, 30], [56, 30]]) p.r(x, y, 6, 5, K).r(x + 1, y + 1, 4, 3, '#5d86c4');
      p.r(33, -1, 1, 4, K).r(34, -1, 4, 2, PINK);
    },
  };
  // Ferris Wheel and Icy Ferris Wheel: render turns the wheel and keeps the cabins upright. A cabin is wide enough for
  // a Tama, whose lower half sits behind the cabin's front.
  // Ferris Wheel: four big gondolas that stay upright as the wheel turns, a Tama sitting in each one taken, as in
  // Bandai's Sky capture (how-to page, gif_other03.gif). An empty gondola shows its closed lid.
  function ferris(look) {
    const cx = 46,
      cy = 42,
      R = 30;
    return {
      w: 92, h: 100, n: 1, ferris: true, cx, cy, R, seatY: 16,
      back(p) {
        shadow(p, cx, 96, 76, 8);
        p.pg([18, 97, cx - 2, cy, cx + 2, cy, 26, 97], K).pg([20, 96, cx - 1, cy + 1, cx, cy + 1, 24, 96], look.leg);
        p.pg([74, 97, cx + 2, cy, cx - 2, cy, 66, 97], K).pg([72, 96, cx + 1, cy + 1, cx, cy + 1, 68, 96], look.leg);
        p.r(10, 96, 72, 3, K).r(11, 96, 70, 2, look.base);
      },
      render(p, inst, riders) {
        const a = inst.angle || 0;
        p.ring(cx, cy, R + 1, K).ring(cx, cy, R, look.rim).ring(cx, cy, R - 1, K);
        p.ring(cx, cy, R - 10, look.spoke);
        for (let i = 0; i < 8; i++) {
          const t = a + (i / 8) * TAU;
          p.ln(cx, cy, cx + Math.cos(t) * (R - 1), cy + Math.sin(t) * (R - 1), look.spoke);
          p.d(cx + Math.cos(t + TAU / 16) * R, cy + Math.sin(t + TAU / 16) * R, look.bulb[(i + Math.floor((inst.t || 0) * 3)) % look.bulb.length]);
        }
        p.oo(cx - 5, cy - 5, 11, 11, K, look.hub).d(cx - 2, cy - 2, W);
        for (let i = 0; i < 4; i++) {
          const t = a + (i / 4) * TAU,
            gx = Math.round(cx + Math.cos(t) * R),
            gy = Math.round(cy + Math.sin(t) * R),
            col = look.cab[i % look.cab.length],
            who = riders.find((r) => r.gondola === i);
          p.r(gx - 1, gy, 2, 3, K);
          // A rider sits high enough for its face to show over the basket, as in the capture.
          if (who) who.draw(gx, gy + 16);
          else {
            // The closed lid.
            p.oo(gx - 12, gy + 2, 25, 15, K, look.lid[i % look.lid.length]);
            p.ov(gx - 9, gy + 4, 7, 3, 'rgba(255,255,255,.55)');
          }
          // The basket, with its stripes and rim.
          p.oo(gx - 13, gy + 10, 27, 15, K, col);
          for (let x = gx - 9; x < gx + 11; x += 4) p.r(x, gy + 14, 1, 8, look.cabTrim);
          p.r(gx - 12, gy + 10, 25, 3, K).r(gx - 11, gy + 11, 23, 1, W);
        }
      },
    };
  }
  ART.toy_ferris = ferris({ leg: W, base: '#7fa6d8', rim: PINK, spoke: '#f6d2e6', hub: YEL, bulb: [YEL, W, PINK3], cab: [RED, '#3fc7a8', PURP, YEL2], lid: [YEL, BLUE3, PINK3, '#b99cf0'], cabTrim: 'rgba(255,255,255,.45)' });
  ART.toy_iceferris = ferris({ leg: ICE3, base: ICE2, rim: '#7fc7ef', spoke: ICE, hub: W, bulb: [W, SKY3, '#bfe6ff'], cab: [SKY, '#9db6f2', '#8fd8e8', '#c7d3ff'], lid: [W, ICE2, '#dff3ff', '#e8ecff'], cabTrim: 'rgba(120,170,230,.5)' });
  // Big Cushion: a squashy beanbag that sinks under a Tama.
  ART.toy_bigcushion = {
    w: 60, h: 30, n: 3,
    back(p, f) {
      shadow(p, 30, 26, 58, 7);
      p.oo(2, 4 + f * 2, 56, 23 - f * 2, K, ORANGE2);
      p.ov(4, 5 + f * 2, 51, 17 - f * 2, ORANGE);
      p.ov(10, 7 + f * 2, 18, 5, '#ffc98a');
      p.ln(30, 8 + f * 2, 34, 22, ORANGE2);
    },
  };
  // Big Bed: a wooden bed with a polka-dot blanket and two pillows.
  ART.toy_bigbed = {
    w: 64, h: 36, n: 1,
    back(p) {
      shadow(p, 32, 32, 64, 7);
      p.r(1, 6, 6, 27, K).r(2, 7, 4, 25, WOOD).r(2, 7, 1, 25, WOOD3);
      p.r(57, 14, 6, 19, K).r(58, 15, 4, 17, WOOD).r(58, 15, 1, 17, WOOD3);
      p.r(6, 18, 52, 13, K).r(7, 19, 50, 11, WOOD2);
      p.r(6, 13, 52, 10, K).r(7, 14, 50, 8, W);
      p.oo(8, 10, 14, 7, K, W).oo(22, 10, 14, 7, K, W);
      p.r(30, 13, 28, 14, K).r(31, 14, 26, 12, '#78a8f0');
      for (let y = 16; y < 26; y += 4) for (let x = 33 + (y % 8 ? 2 : 0); x < 56; x += 5) p.d(x, y, W);
      p.r(31, 14, 26, 1, BLUE3);
    },
  };
  // Rocking Horse: render rocks it about the middle of its rockers.
  ART.toy_horse = {
    w: 36, h: 34, n: 1,
    back(p) {},
    render(p, inst) {
      const a = inst.rock || 0;
      p.c.save();
      p.c.translate(18, 30);
      p.c.rotate(a);
      p.c.translate(-18, -30);
      const q = painter(p.c);
      shadow(q, 18, 30, 30, 5);
      q.pg([3, 26, 33, 26, 30, 30, 6, 30], K).pg([5, 27, 31, 27, 29, 29, 7, 29], WOOD2);
      q.ln(9, 18, 7, 27, K).ln(10, 18, 8, 27, K).ln(25, 18, 27, 27, K).ln(26, 18, 28, 27, K);
      q.oo(7, 12, 22, 10, K, '#f4f1ea');
      q.ov(9, 13, 16, 4, W);
      q.pg([24, 15, 27, 3, 33, 4, 34, 9, 30, 10, 28, 16], K).pg([25, 15, 28, 4, 32, 5, 33, 8, 29, 9, 27, 15], '#f4f1ea');
      q.pg([26, 3, 22, 9, 24, 14, 27, 5], RED2);
      q.d(30, 6, K);
      q.r(13, 11, 8, 3, K).r(14, 11, 6, 2, RED);
      q.pg([7, 14, 2, 19, 4, 21, 8, 17], '#e6c48a');
      p.c.restore();
    },
  };
  // Balloons: three balloons tied to a little weight. render sways them in the breeze.
  ART.toy_balloon = {
    w: 30, h: 50, n: 1,
    back(p) {
      shadow(p, 15, 46, 12, 4);
      p.r(11, 42, 8, 5, K).r(12, 43, 6, 3, PURP);
    },
    render(p, inst) {
      const s = inst.sway || 0,
        lift = Math.round(inst.lift || 0),
        balloons = [[6, 10, RED, RED3], [15, 5, YEL, YEL3], [24, 11, BLUE, BLUE3]];
      for (const [x, y, col, lite] of balloons) {
        const bx = Math.round(x + s * (x - 15) * 0.15 + s * 2),
          by = y - lift;
        p.ln(15, 42 - lift, bx, by + 8, GREY2);
        p.oo(bx - 5, by - 6, 11, 13, K, col);
        p.ov(bx - 3, by - 4, 3, 4, lite);
        p.d(bx, by + 7, K);
      }
    },
  };
  // Mirror: a standing oval mirror. A Tama in front of it sees itself.
  ART.toy_mirror = {
    w: 28, h: 46, n: 1, mirror: [6, 4, 16, 26],
    back(p) {
      shadow(p, 14, 42, 24, 5);
      p.ln(7, 42, 11, 30, K).ln(21, 42, 17, 30, K).ln(8, 42, 12, 30, WOOD).ln(20, 42, 16, 30, WOOD);
      p.oo(4, 2, 20, 30, K, WOOD);
      p.oo(6, 4, 16, 26, K, '#bde6f7');
      p.ln(9, 9, 12, 6, W).ln(9, 13, 15, 7, W);
    },
  };
  // Plush: a sitting bear with a bow (the guide's own design).
  ART.toy_bear = {
    w: 26, h: 30, n: 1,
    back(p) {
      shadow(p, 13, 26, 22, 5);
      p.oo(3, 1, 8, 8, K, WOOD).oo(15, 1, 8, 8, K, WOOD);
      p.d(6, 4, WOOD3).d(18, 4, WOOD3);
      p.oo(4, 12, 18, 15, K, WOOD);
      p.oo(3, 23, 8, 5, K, WOOD).oo(15, 23, 8, 5, K, WOOD);
      p.oo(3, 3, 20, 14, K, WOOD);
      p.ov(9, 10, 8, 5, WOOD3);
      p.d(9, 8, K).d(16, 8, K).r(12, 10, 2, 1, K);
      p.ov(7, 17, 12, 8, WOOD3);
      p.pg([9, 15, 13, 17, 9, 19], PINK).pg([17, 15, 13, 17, 17, 19], PINK).r(12, 16, 2, 2, PINK2);
    },
  };
  // Sandbox: a wooden frame of sand with a pail and spade. Tamas build a sand castle that grows as they play.
  ART.toy_sandbox = {
    w: 68, h: 32, n: 1,
    back(p) {
      shadow(p, 34, 28, 68, 7);
      p.pg([8, 6, 60, 6, 67, 26, 1, 26], K);
      p.pg([9, 7, 59, 7, 65, 24, 3, 24], SAND);
      for (let i = 0; i < 24; i++) p.d(10 + ((i * 23) % 52), 9 + ((i * 7) % 14), SAND2);
      p.pg([1, 26, 67, 26, 67, 29, 1, 29], K).r(2, 26, 64, 2, WOOD);
      p.r(2, 26, 64, 1, WOOD3);
      p.r(53, 15, 8, 7, K).r(54, 16, 6, 5, RED).r(54, 16, 6, 1, RED3);
      p.ln(9, 21, 14, 15, K).r(13, 13, 3, 3, BLUE);
    },
  };
  // Snowman Kit: a pile of snow with a bucket and a carrot; render shows the snowman as far as it has been built.
  ART.toy_snowman = {
    w: 30, h: 40, n: 1,
    back(p) {
      shadow(p, 15, 36, 28, 5);
    },
    render(p, inst) {
      const st = inst.stage || 0;
      p.oo(2, 30, 24, 8, K, ICE3);
      if (st < 1) p.oo(6, 26, 10, 8, K, ICE3).r(20, 31, 5, 4, K).r(21, 32, 3, 2, RED);
      if (st >= 1) p.oo(5, 18, 18, 17, K, ICE3).ov(8, 21, 6, 4, W);
      if (st >= 2) p.oo(7, 8, 14, 13, K, ICE3).ov(9, 10, 5, 3, W);
      if (st >= 3) p.d(11, 13, K).d(16, 13, K).pg([13, 15, 19, 16, 13, 17], ORANGE);
      if (st >= 4) p.r(9, 4, 10, 5, K).r(10, 5, 8, 3, RED).r(7, 8, 14, 2, K);
      if (st >= 1) p.d(13, 24, K).d(13, 28, K);
    },
  };
  // Jungle Gym: a frame of bars to climb.
  ART.toy_junglegym = {
    w: 64, h: 50, n: 1,
    back(p) {
      shadow(p, 32, 46, 64, 7);
      const cols = [RED, YEL, BLUE];
      const xs = [6, 22, 38, 54],
        ys = [10, 25, 40];
      for (let k = 0; k < xs.length; k++) p.r(xs[k] - 1, 9, 4, 38, K).r(xs[k], 10, 2, 37, cols[k % 3]).r(xs[k], 10, 1, 37, W);
      for (let j = 0; j < ys.length; j++) p.r(5, ys[j] - 1, 54, 4, K).r(6, ys[j], 52, 2, cols[(j + 1) % 3]).r(6, ys[j], 52, 1, W);
      for (const x of xs) p.oo(x - 2, 6, 6, 6, K, YEL);
    },
  };
  // Pot: a big glazed jar a Tama can hop into.
  ART.toy_pot = {
    w: 30, h: 34, n: 1,
    back(p) {
      shadow(p, 15, 30, 28, 5);
      p.oo(2, 6, 26, 26, K, BLUE2);
      p.ov(4, 8, 21, 21, BLUE);
      p.ov(6, 10, 6, 8, BLUE3);
      p.oo(5, 2, 20, 8, K, BLUE2);
      p.ov(7, 3, 16, 5, '#1c2a4e');
    },
    front(p) {
      p.oo(2, 6, 26, 26, K, BLUE2);
      p.ov(4, 8, 21, 21, BLUE);
      for (let x = 6; x < 26; x += 5) p.r(x, 18, 3, 2, W);
      p.r(4, 22, 22, 1, BLUE3);
      p.ov(6, 10, 6, 8, BLUE3);
      p.oo(5, 4, 20, 6, K, BLUE2);
      p.erase(() => p.ov(7, 5, 16, 4, '#000'));
    },
  };
  // Hanging Tire: a tire on a rope from a wooden post and beam. Bandai's Land capture (how-to page, gif_care04.gif)
  // shows it swinging by itself beside a smiling Tama, and now and then bumping it: a surprised face, a little knock
  // back, a squint.
  let tireSprite = null;
  function tire() {
    if (tireSprite) return tireSprite;
    const m = A.mk(21, 21),
      c = m.c;
    for (let y = 0; y < 21; y++)
      for (let x = 0; x < 21; x++) {
        const d = Math.hypot(x - 10, y - 10);
        if (d > 10.4 || d < 3.6) continue;
        c.fillStyle = d > 9.5 || d < 4.5 ? K : x + y < 15 && d > 7 ? '#6a6a7c' : d < 6 ? '#22222c' : '#3d3d4a';
        c.fillRect(x, y, 1, 1);
      }
    return (tireSprite = m.cv);
  }
  ART.toy_tire = {
    w: 40, h: 52, n: 1,
    back(p) {
      shadow(p, 18, 48, 36, 6);
      p.r(4, 2, 5, 46, K).r(5, 3, 3, 44, WOOD).r(5, 3, 1, 44, WOOD3);
      p.r(2, 46, 12, 3, K).r(3, 46, 10, 2, WOOD2);
      p.r(4, 2, 30, 5, K).r(5, 3, 28, 3, WOOD).r(5, 3, 28, 1, WOOD3);
      p.ln(8, 15, 16, 7, K).ln(8, 14, 15, 7, WOOD);
    },
    render(p, inst) {
      const a = inst.swing || 0,
        px = 27,
        py = 6,
        len = 25,
        tx = Math.round(px + Math.sin(a) * len),
        ty = Math.round(py + Math.cos(a) * len);
      p.ln(px, py, tx, ty - 10, '#b08a5a');
      p.c.drawImage(tire(), tx - 10, ty - 10);
    },
  };
  // Swinging Vines: vines hanging from a leafy bar between two poles. render swings the one a Tama holds.
  ART.toy_vines = {
    w: 40, h: 52, n: 1,
    back(p) {
      shadow(p, 20, 48, 38, 6);
      for (const x of [4, 34]) post(p, x, 6, 42, '#a3b55a', '#d6e48c');
      p.r(2, 3, 36, 5, K).r(3, 4, 34, 3, '#8aa14a');
      for (let x = 2; x < 38; x += 5) p.ov(x - 2, 1, 7, 5, GREEN).d(x, 2, GREEN3);
    },
    render(p, inst, riders) {
      const a = inst.swing || 0;
      for (const vx of [12, 28]) {
        const hold = vx === 12;
        const aa = hold ? a : Math.sin((inst.t || 0) * 1.3 + vx) * 0.06;
        const len = 26,
          ex = vx + Math.sin(aa) * len,
          ey = 6 + Math.cos(aa) * len;
        p.ln(vx, 6, ex, ey, GREEN2);
        for (let k = 1; k < 5; k++) p.d(vx + Math.sin(aa) * len * (k / 5) + 1, 6 + Math.cos(aa) * len * (k / 5), GREEN);
        if (hold) for (const r of riders) r.draw(ex, ey + 18);
      }
    },
  };
  // Tree Stump: a cut stump with rings and a sprout. Bandai's manual shows a Tama standing on one.
  ART.toy_stump = {
    w: 30, h: 22, n: 1,
    back(p) {
      shadow(p, 15, 18, 30, 5);
      p.pg([3, 19, 7, 16, 23, 16, 27, 19, 22, 18, 8, 18], K);
      p.r(5, 6, 20, 13, K).r(6, 7, 18, 11, WOOD);
      for (let x = 8; x < 24; x += 4) p.r(x, 9, 1, 8, WOOD2);
      p.r(6, 7, 2, 11, WOOD3);
      p.oo(4, 2, 22, 8, K, WOOD3);
      p.ov(8, 3, 14, 5, '#f2cf9c');
      p.ov(11, 4, 8, 3, WOOD3);
      p.d(15, 5, WOOD2);
      p.r(24, 0, 1, 3, GREEN2).d(23, 0, GREEN).d(25, 0, GREEN);
    },
  };
  // Flower Pot: a clay pot of flowers. render sways them; a Tama sniffing makes them bloom brighter.
  ART.toy_flowerpot = {
    w: 26, h: 34, n: 1,
    back(p) {
      shadow(p, 13, 30, 22, 5);
      p.pg([5, 18, 21, 18, 19, 31, 7, 31], K).pg([6, 19, 20, 19, 18, 30, 8, 30], '#d67a4a');
      p.r(4, 16, 18, 4, K).r(5, 17, 16, 2, '#e8935f');
      p.r(7, 21, 2, 8, '#ec9c6c');
    },
    render(p, inst) {
      const s = inst.sway || 0,
        b = inst.bloom || 0;
      for (const [x, h, col] of [[8, 9, PINK], [13, 13, YEL], [18, 8, RED3]]) {
        const tx = Math.round(x + s * (h / 6)),
          ty = 17 - h;
        p.ln(x, 17, tx, ty, GREEN2);
        p.d(x + 1, 17 - Math.round(h / 2), GREEN);
        const r = 2 + (b > 0.5 ? 1 : 0);
        p.ov(tx - r, ty - r, r * 2 + 1, r * 2 + 1, col).d(tx, ty, YEL2);
      }
    },
  };
  // Safety Cones: three cones for weaving between.
  ART.toy_cones = {
    w: 40, h: 22, n: 1,
    back(p) {
      shadow(p, 20, 18, 40, 5);
      for (const x of [3, 17, 31]) {
        p.r(x - 1, 16, 10, 3, K).r(x, 16, 8, 2, ORANGE2);
        p.pg([x + 4, 2, x + 8, 17, x, 17], K).pg([x + 4, 4, x + 7, 16, x + 1, 16], ORANGE);
        p.r(x + 2, 9, 5, 2, W);
        p.d(x + 3, 5, '#ffc38a');
      }
    },
  };
  // Hot Spring: a ring of stones round steaming water.
  ART.toy_hotspring = {
    w: 72, h: 32, n: 4,
    back(p, f) {
      shadow(p, 36, 27, 72, 8);
      p.ov(1, 6, 70, 22, K);
      p.ov(6, 9, 60, 14, '#47b9b0');
      p.ov(10, 10, 52, 10, '#7fdcd0');
      for (let i = 0; i < 4; i++) p.r(14 + ((i * 17 + f * 4) % 44), 12 + (i % 2) * 4, 4, 1, W);
      for (let i = 0; i < 16; i++) {
        const t = (i / 16) * TAU - Math.PI / 2,
          x = 36 + Math.cos(t) * 32,
          y = 16 + Math.sin(t) * 9;
        if (Math.sin(t) < 0.2) p.oo(x - 4, y - 3, 9, 7, K, i % 3 ? STONE : STONE2);
      }
    },
    front(p) {
      for (let i = 0; i < 16; i++) {
        const t = (i / 16) * TAU - Math.PI / 2,
          x = 36 + Math.cos(t) * 32,
          y = 16 + Math.sin(t) * 9;
        if (Math.sin(t) >= 0.2) p.oo(x - 4, y - 3, 9, 7, K, i % 3 ? STONE : STONE2).d(x - 2, y - 2, '#d4d8e4');
      }
    },
    // Steam rises from the water.
    over(p, inst) {
      if (still()) return;
      const t = inst.t || 0;
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.6 + i / 3) % 1,
          x = 22 + i * 14 + Math.sin(t * 2 + i) * 2,
          y = 10 - k * 14;
        p.c.globalAlpha = 0.65 * (1 - k);
        p.ov(x, y, 5, 3, W);
        p.c.globalAlpha = 1;
      }
    },
  };
  // Icy Hole: a slab of ice with a fishing hole, a rod resting on a stand and a bucket for the catch.
  ART.toy_icyhole = {
    w: 40, h: 22, n: 4,
    back(p, f) {
      shadow(p, 20, 18, 40, 6);
      p.pg([3, 8, 9, 3, 33, 3, 39, 9, 37, 18, 5, 18], K);
      p.pg([4, 9, 10, 4, 32, 4, 38, 9, 36, 17, 6, 17], ICE);
      p.pg([5, 9, 10, 5, 31, 5, 35, 8], ICE3);
      p.r(6, 15, 30, 2, ICE2);
      p.oo(11, 7, 16, 8, K, '#16324f');
      p.ov(13, 8, 12, 5, '#244a72');
      p.r(14 + (f % 2) * 2, 10, 4, 1, '#5d8fc4');
      p.r(30, 9, 7, 7, K).r(31, 10, 5, 5, '#7d8aa0').r(31, 10, 5, 1, '#b6c0d2');
      p.ln(33, 9, 31, 6, GREY2);
    },
  };
  // Merry-Go-Round and Tropical Merry-Go-Round: render turns the platform with its seats going up and down.
  function carousel(look) {
    return {
      w: 72, h: 62, n: 1,
      back(p) {
        shadow(p, 36, 58, 70, 9);
      },
      render(p, inst, riders) {
        const a = inst.angle || 0,
          cx = 36,
          t = inst.t || 0;
        // Platform.
        p.oo(2, 46, 68, 12, K, look.deck);
        p.ov(5, 47, 62, 7, look.deck2);
        p.r(2, 51, 68, 4, K);
        p.r(3, 51, 66, 3, look.skirt);
        for (let x = 6; x < 68; x += 6) p.r(x, 52, 2, 1, YEL3);
        // Seats: back half first, then the pole, then the front half.
        const seats = [];
        for (let i = 0; i < 4; i++) {
          const q = a + (i / 4) * TAU,
            x = cx + Math.cos(q) * 24,
            y = 50 + Math.sin(q) * 4,
            bob = Math.round(Math.sin(t * 3 + i * 1.7) * 2);
          seats.push({ i, x, y, bob, back: Math.sin(q) < 0 });
        }
        const seat = (s) => {
          p.ln(s.x, 14, s.x, s.y - 12 + s.bob, GREY2);
          const r = riders.find((rr) => rr.seat === s.i);
          look.mount(p, Math.round(s.x), Math.round(s.y - 6 + s.bob), s.i, Math.cos(a + (s.i / 4) * TAU) > 0);
          if (r) r.draw(Math.round(s.x), Math.round(s.y - 7 + s.bob));
        };
        seats.filter((s) => s.back).forEach(seat);
        p.r(cx - 3, 12, 6, 38, K).r(cx - 2, 13, 4, 37, look.pole).r(cx - 2, 13, 1, 37, W);
        seats.filter((s) => !s.back).forEach(seat);
        // Canopy.
        p.pg([2, 16, cx, 0, 70, 16], K);
        for (let k = 0; k < 6; k++) p.pg([cx, 2, 4 + k * 11, 15, 4 + (k + 1) * 11, 15], k % 2 ? look.roof : look.roof2);
        p.r(2, 15, 68, 4, K);
        for (let x = 3; x < 69; x += 6) p.ov(x, 15, 6, 6, look.trim).d(x + 2, 16, W);
        p.r(cx - 1, -2, 2, 3, K).d(cx, -3, look.flag);
      },
    };
  }
  const horse = (p, x, y, i, right) => {
    const d = right ? 1 : -1,
      cols = [W, '#ffd0e6', '#d6f0ff', '#fff0b8'];
    p.oo(x - 6, y - 3, 12, 6, K, cols[i % 4]);
    p.pg([x + 4 * d, y - 2, x + 7 * d, y - 8, x + 9 * d, y - 7, x + 7 * d, y - 1], K);
    p.pg([x + 5 * d, y - 2, x + 7 * d, y - 7, x + 8 * d, y - 6, x + 6 * d, y - 1], cols[i % 4]);
    p.ln(x - 4, y + 2, x - 5, y + 6, K).ln(x + 4, y + 2, x + 5, y + 6, K);
  };
  const turtle = (p, x, y, i, right) => {
    const d = right ? 1 : -1;
    p.oo(x - 7, y - 4, 14, 8, K, ['#3fb68a', '#ff9d42', '#ff90c2', '#6ed2f6'][i % 4]);
    p.ov(x - 5, y - 3, 10, 3, W);
    p.oo(x + 5 * d - (d < 0 ? 4 : 0), y - 3, 5, 5, K, '#9ee28a');
  };
  ART.toy_carousel = carousel({ deck: '#ffe9c2', deck2: '#fff6e2', skirt: RED, pole: YEL, roof: RED, roof2: W, trim: YEL, flag: RED, mount: horse });
  ART.toy_tcarousel = carousel({ deck: '#ffd9a8', deck2: '#ffeccc', skirt: '#2fb3a3', pole: ORANGE, roof: '#43c59e', roof2: '#ffd84a', trim: ORANGE, flag: GREEN, mount: turtle });
  // Drum and Chilly Drum: a drum on a stand that shakes when struck.
  function drum(face, body, band) {
    return {
      w: 28, h: 30, n: 2,
      back(p, f) {
        const s = f ? 1 : 0;
        shadow(p, 14, 26, 24, 5);
        p.ln(6, 27, 9, 18, K).ln(22, 27, 19, 18, K);
        p.oo(3, 8 + s, 22, 18, K, body);
        p.r(4, 12 + s, 20, 2, band).r(4, 20 + s, 20, 2, band);
        for (let x = 6; x < 23; x += 4) p.d(x, 13 + s, YEL3).d(x, 21 + s, YEL3);
        p.oo(3, 4 + s, 22, 9, K, face);
        p.ov(7, 5 + s, 10, 3, W);
      },
    };
  }
  ART.toy_drum = drum('#fff1d6', '#c84a3a', '#7d2a22');
  ART.toy_chillydrum = drum(ICE3, '#5ba8e0', '#2c5aac');
  // Gong: a golden gong hung in a frame.
  ART.toy_gong = {
    w: 34, h: 40, n: 2,
    back(p, f) {
      shadow(p, 17, 36, 32, 5);
      for (const x of [3, 29]) post(p, x, 6, 30, RED2, RED);
      p.r(1, 4, 32, 4, K).r(2, 5, 30, 2, RED);
      p.ln(12, 7, 13, 11, K).ln(22, 7, 21, 11, K);
      const s = f ? 1 : 0;
      p.oo(7 + s, 10, 20, 20, K, YEL2);
      p.ov(9 + s, 12, 16, 16, YEL);
      p.ring(17 + s, 20, 4, YEL2);
      p.ov(11 + s, 13, 4, 3, YEL3);
    },
  };
  // Cushion and Lotus Cushion.
  ART.toy_cushion = {
    w: 30, h: 14, n: 1,
    back(p) {
      shadow(p, 15, 10, 30, 5);
      p.pg([4, 3, 27, 3, 29, 11, 1, 11], K).pg([5, 4, 26, 4, 28, 10, 2, 10], PURP);
      p.pg([6, 5, 25, 5, 26, 7, 5, 7], PURP3);
      p.d(15, 7, YEL);
      for (const [x, y] of [[1, 10], [28, 10], [4, 3], [26, 3]]) p.d(x, y, YEL);
    },
  };
  ART.toy_lotus = {
    w: 36, h: 18, n: 1,
    back(p) {
      shadow(p, 18, 14, 36, 6);
      p.oo(2, 9, 32, 8, K, '#4fae7a');
      p.ov(5, 10, 26, 4, '#7fd09a');
      for (let k = 0; k < 7; k++) {
        const x = 3 + k * 4.4,
          top = 2 + Math.abs(3 - k);
        p.pg([x, 13, x + 3.2, top, x + 6.4, 13], K).pg([x + 1, 12, x + 3.2, top + 2, x + 5.4, 12], k % 2 ? PINK : PINK3);
        p.ln(x + 3, top + 3, x + 3, 11, k % 2 ? PINK2 : PINK);
      }
      p.ov(13, 9, 10, 3, YEL);
    },
  };
  // Aquarium: a fish tank on a stand, fish swimming.
  ART.toy_aquarium = {
    w: 32, h: 34, n: 8,
    back(p, f) {
      shadow(p, 16, 30, 30, 5);
      p.r(5, 22, 22, 9, K).r(6, 23, 20, 7, WOOD).r(6, 23, 20, 1, WOOD3);
      p.r(2, 2, 28, 22, K).r(3, 3, 26, 20, '#7fd6f2');
      p.r(3, 3, 26, 3, '#a9e6f8');
      p.r(3, 19, 26, 4, SAND).d(8, 20, SAND2).d(20, 21, SAND2);
      p.ln(7, 19, 6, 11, GREEN).ln(9, 19, 10, 13, GREEN2).ln(24, 19, 25, 12, GREEN);
      const fish = (x, y, col, dir) => {
        p.ov(x - 3, y - 2, 6, 4, col);
        p.pg([x - 3 * dir, y, x - 6 * dir, y - 2, x - 6 * dir, y + 2], col);
        p.d(x + 1 * dir, y - 1, K);
      };
      const a = (f / 8) * TAU;
      fish(16 + Math.cos(a) * 7, 10 + Math.sin(a * 2) * 2, ORANGE, -Math.sign(Math.sin(a)) || 1);
      fish(16 - Math.cos(a + 1) * 6, 15 + Math.sin(a) * 2, YEL, Math.sign(Math.sin(a + 1)) || 1);
      p.d(22, 13 - (f % 4) * 2, W).d(11, 16 - ((f + 2) % 4) * 3, W);
      p.r(3, 3, 1, 20, W);
    },
  };
  // Hammock: a striped hammock slung between two posts. render rocks it.
  ART.toy_hammock = {
    w: 46, h: 32, n: 1,
    back(p) {
      shadow(p, 23, 28, 44, 6);
      for (const x of [3, 41]) post(p, x, 3, 26, WOOD, WOOD3);
    },
    render(p, inst, riders) {
      const s = inst.sway || 0,
        mid = 23 + Math.round(s * 3);
      p.ln(4, 6, 10, 13, K).ln(42, 6, 36, 13, K);
      const sag = 9;
      const yAt = (x) => 13 + Math.round(sag * Math.sin(((x - 10) / 26) * Math.PI));
      for (let x = 10; x <= 36; x++) {
        const y = yAt(x) + Math.round(s * Math.sin(((x - 10) / 26) * Math.PI));
        p.r(x, y - 2, 1, 4, K);
        p.r(x, y - 1, 1, 2, x % 4 < 2 ? SKY : W);
      }
      for (const r of riders) r.draw(mid, 20 + Math.round(s));
      for (let x = 12; x <= 34; x += 2) p.d(x, yAt(x) + 2 + Math.round(s * Math.sin(((x - 10) / 26) * Math.PI)), K);
    },
  };
  // Ramen Bowl: a huge bowl of ramen a Tama can sit in.
  ART.toy_ramen = {
    w: 34, h: 24, n: 2,
    back(p, f) {
      shadow(p, 17, 20, 32, 5);
      p.ov(3, 3, 28, 8, K).ov(4, 4, 26, 6, '#f6c57a');
      for (let x = 7; x < 28; x += 3) p.ln(x, 5, x + 2, 8, '#ffe1a6');
      p.ov(19, 4, 6, 4, W).d(21, 5, PINK);
      p.ov(9, 4, 6, 3, GREEN);
      if (!still()) p.ln(13, 1 - f, 12, -3 - f, W);
    },
    front(p) {
      p.pg([2, 7, 32, 7, 27, 19, 7, 19], K).pg([3, 8, 31, 8, 26, 18, 8, 18], W);
      for (let x = 6; x < 29; x += 4) p.r(x, 10, 2, 2, RED);
      p.r(3, 8, 28, 1, RED2);
      p.r(10, 18, 14, 2, K).r(11, 18, 12, 1, W);
    },
  };
  // Bridge: an arched wooden bridge with railings. Tamas walk over it.
  const bridgeY = (x) => 22 - Math.round(12 * Math.sin(clamp((x - 4) / 70, 0, 1) * Math.PI));
  ART.toy_bridge = {
    w: 78, h: 36, n: 1, arch: bridgeY,
    back(p) {
      shadow(p, 39, 31, 76, 7);
      p.pg([2, 30, 4, 22, 20, 13, 39, 10, 58, 13, 74, 22, 76, 30, 70, 30, 56, 20, 39, 17, 22, 20, 8, 30], K);
      p.pg([4, 29, 6, 22, 21, 14, 39, 11, 57, 14, 72, 22, 74, 29, 70, 29, 56, 19, 39, 16, 22, 19, 8, 29], '#c65a3c');
      for (let x = 6; x < 73; x += 4) p.r(x, bridgeY(x) - 1, 3, 2, '#e08a5c');
      for (let x = 8; x <= 70; x += 12) post(p, x, bridgeY(x) - 9, 9, RED, RED3);
      for (let x = 8; x < 70; x++) p.d(x, bridgeY(x) - 9, K).d(x, bridgeY(x) - 8, RED);
    },
    front(p) {
      for (let x = 8; x <= 70; x += 12) post(p, x, bridgeY(x) - 3, 6, RED, RED3);
      for (let x = 8; x < 70; x++) p.d(x, bridgeY(x) - 3, K).d(x, bridgeY(x) - 2, RED);
    },
  };
  // Bamboo Steamer: stacked steamer baskets with a lid. A Tama pops out of the top like a bun.
  ART.toy_steamer = {
    w: 54, h: 40, n: 1,
    back(p) {
      shadow(p, 27, 36, 54, 7);
      for (const [y, h] of [[24, 12], [12, 12]]) {
        p.oo(3, y + 4, 48, 10, K, '#c89b55');
        p.r(3, y, 48, h - 2, K).r(4, y + 1, 46, h - 4, '#e0b56a');
        for (let x = 6; x < 50; x += 3) p.r(x, y + 1, 1, h - 4, '#cfa05a');
        p.r(4, y + 1, 46, 1, '#f3d08c');
      }
      p.oo(3, 8, 48, 9, K, '#e0b56a');
      p.ov(8, 9, 38, 6, '#5b4630');
    },
    front(p) {
      for (const [y, h] of [[24, 12], [12, 12]]) {
        p.oo(3, y + 4, 48, 10, K, '#c89b55');
        p.r(3, y, 48, h - 2, K).r(4, y + 1, 46, h - 4, '#e0b56a');
        for (let x = 6; x < 50; x += 3) p.r(x, y + 1, 1, h - 4, '#cfa05a');
        p.r(4, y + 1, 46, 1, '#f3d08c');
      }
      p.oo(3, 8, 48, 9, K, '#e0b56a');
      p.erase(() => p.ov(8, 9, 38, 6, '#000'));
    },
    // The lid, beside the basket while a Tama is inside, and the steam.
    over(p, inst) {
      if (inst.open) {
        p.oo(36, 2, 18, 8, K, '#e0b56a').ov(38, 3, 14, 3, '#f3d08c').r(43, 0, 4, 3, K);
      } else p.oo(3, 2, 48, 12, K, '#e0b56a').ov(8, 3, 38, 5, '#f3d08c').r(24, 0, 6, 3, K).r(25, 1, 4, 1, WOOD3);
      if (still()) return;
      const t = inst.t || 0;
      for (let i = 0; i < 2; i++) {
        const k = (t * 0.7 + i / 2) % 1;
        p.c.globalAlpha = 0.6 * (1 - k);
        p.ov(18 + i * 14 + Math.sin(t * 2 + i) * 2, -2 - k * 10, 5, 3, W);
        p.c.globalAlpha = 1;
      }
    },
  };
  // Lotus is above. Skateboard: a board on four wheels.
  ART.toy_skate = {
    w: 30, h: 12, n: 1,
    back(p) {},
    render(p, inst) {
      const x = Math.round(inst.dx || 0);
      shadow(p, 15 + x, 9, 24, 3);
      p.r(4 + x, 3, 22, 3, K).r(5 + x, 3, 20, 2, '#ff6f91').r(5 + x, 3, 20, 1, '#ffb3c6');
      p.r(2 + x, 2, 3, 2, K).r(25 + x, 2, 3, 2, K);
      for (const wx of [7, 21]) p.oo(wx - 2 + x, 5, 5, 5, K, YEL);
    },
  };
  // Stage: a little stage with curtains and lights.
  ART.toy_stage = {
    w: 76, h: 52, n: 2,
    back(p, f) {
      shadow(p, 38, 48, 76, 8);
      p.r(2, 30, 72, 18, K).r(3, 31, 70, 16, '#7a4ad0');
      for (let x = 6; x < 72; x += 8) p.pg([x, 31, x + 4, 31, x + 2, 37], YEL);
      p.r(3, 25, 70, 7, K).r(4, 26, 68, 5, '#d99a5c').r(4, 26, 68, 1, WOOD3);
      p.r(2, 0, 72, 26, K).r(3, 1, 70, 24, '#3b2f6a');
      p.pg([3, 1, 18, 1, 13, 25, 3, 25], RED).pg([73, 1, 58, 1, 63, 25, 73, 25], RED);
      for (let x = 5; x < 16; x += 3) p.r(x, 2, 1, 22, RED2);
      for (let x = 60; x < 72; x += 3) p.r(x, 2, 1, 22, RED2);
      p.r(3, 1, 70, 4, K);
      for (let x = 4; x < 72; x += 6) p.ov(x, 1, 5, 5, [YEL, PINK, SKY][(x / 6 + f) % 3 | 0]);
    },
  };
  // Banana Tree: a short tree with big leaves and a bunch of bananas.
  ART.toy_banana = {
    w: 36, h: 50, n: 2,
    back(p, f) {
      shadow(p, 18, 46, 24, 5);
      p.pg([15, 46, 16, 16, 20, 16, 22, 46], K).pg([16, 45, 17, 17, 19, 17, 21, 45], '#8a7a4a');
      for (let y = 20; y < 45; y += 4) p.r(16, y, 5, 1, '#6e5f38');
      const s = f ? 1 : 0;
      for (const [x1, y1, x2] of [[1, 18, 18], [35, 17, 18], [3, 6, 18], [33, 5, 18], [18, 0, 18]]) {
        p.pg([x2, 16, x1, y1 + s, x1 + (x1 < 18 ? 7 : x1 > 18 ? -7 : 4), y1 - 3 + s], GREEN2);
        p.pg([x2, 15, x1 + (x1 < 18 ? 2 : -2), y1 - 1 + s, x1 + (x1 < 18 ? 7 : x1 > 18 ? -7 : 3), y1 - 2 + s], GREEN);
      }
    },
    render(p, inst) {
      if (inst.picked) return;
      for (let k = 0; k < 3; k++) p.pg([20 + k * 2, 19, 23 + k * 2, 19, 22 + k * 2, 27], YEL).ln(22 + k * 2, 27, 23 + k * 2, 26, YEL2);
      p.r(20, 18, 8, 2, GREEN2);
    },
  };
  // Campfire: logs and flickering flames inside a ring of stones.
  ART.toy_campfire = {
    w: 28, h: 30, n: 4,
    back(p, f) {
      shadow(p, 14, 26, 26, 5);
      p.pg([3, 25, 25, 19, 26, 22, 4, 28], K).pg([4, 25, 24, 20, 25, 21, 5, 26], WOOD);
      p.pg([3, 19, 25, 25, 24, 28, 2, 22], K).pg([4, 20, 24, 25, 23, 26, 3, 21], WOOD2);
      for (const [x, y] of [[1, 24], [8, 26], [16, 26], [22, 24]]) p.oo(x, y, 6, 4, K, STONE);
      if (!still() || f === 0) {
        const fl = [[14, 4, 10, 18], [13, 7, 8, 14], [15, 9, 5, 10]];
        const cols = [RED, ORANGE, YEL];
        fl.forEach(([x, y, w, h], k) => {
          const wob = [0, 1, 0, -1][(f + k) % 4];
          p.pg([x + wob, y, x + w / 2, y + h, x - w / 2, y + h], cols[k]);
        });
        p.d(10 + f, 6 - (f % 2) * 2, YEL3).d(18 - f, 3 + (f % 3), ORANGE);
      }
    },
  };
  // Ice Skating Rink: an oval of ice with a snow edge.
  ART.toy_rink = {
    w: 84, h: 30, n: 1, rink: [42, 14, 33, 8],
    back(p) {
      shadow(p, 42, 25, 84, 8);
      p.oo(1, 3, 82, 24, K, W);
      p.ov(3, 4, 78, 19, '#c2e8fa');
      p.ov(9, 6, 66, 15, ICE);
      for (const [x, y, w] of [[18, 9, 14], [44, 14, 18], [30, 17, 10], [58, 8, 12]]) p.r(x, y, w, 1, W);
      p.r(1, 18, 82, 4, K);
      p.r(2, 18, 80, 3, W);
      for (let x = 4; x < 80; x += 7) p.r(x, 19, 3, 1, ICE2);
    },
  };
  // Shaved Ice Object: a giant cup of shaved ice with syrup and a spoon.
  ART.toy_shavedice = {
    w: 30, h: 36, n: 1,
    back(p) {
      shadow(p, 15, 32, 24, 5);
      p.pg([5, 18, 25, 18, 21, 32, 9, 32], K).pg([6, 19, 24, 19, 20, 31, 10, 31], '#bfe6ff');
      p.r(6, 19, 18, 2, W);
      p.r(8, 22, 14, 1, '#8fcdf0');
      p.oo(3, 4, 24, 18, K, W);
      p.ov(5, 5, 9, 14, '#ff6f8a');
      p.ov(14, 6, 10, 12, '#6fd0a0');
      p.ov(9, 4, 12, 8, '#6fb5ff');
      for (const [x, y] of [[8, 9], [18, 12], [12, 15], [20, 7]]) p.d(x, y, W);
      p.ln(21, 1, 17, 8, K).r(20, 0, 4, 2, PINK);
    },
  };
  // Toy Piano (kept for saves that own the old simulator's piano). A Tama plays it from behind.
  const piano = (p, f) => {
    p.r(2, 4, 24, 18, K).r(3, 5, 22, 16, '#d94a6a');
    p.r(3, 5, 22, 2, '#ff8aa6');
    p.r(3, 12, 22, 6, K).r(4, 13, 20, 4, W);
    for (let x = 6; x < 24; x += 3) p.r(x, 13, 1, 4, K);
    for (let x = 5; x < 23; x += 6) p.r(x, 13, 2, 2, K);
    if (f) p.r(10, 13, 2, 4, GREY);
    p.r(4, 21, 3, 3, K).r(21, 21, 3, 3, K);
  };
  ART.toy_piano = {
    w: 28, h: 26, n: 2,
    back(p, f) {
      shadow(p, 14, 22, 26, 5);
      piano(p, f);
    },
    front: (p, f) => piano(p, f),
  };
  /* ---------- My Lab's crafted Outside Toys ---------- */
  // The ten designs of the My Lab simulator's Craft Room, drawn in the spray colour chosen (My Lab manual, p. 17:
  // choose the plans, the Move Powder and the colour). A crafted toy is small: it takes one spot.
  // The spray colours, in the Craft Room's order (sim-lab.js uses this list).
  const SPRAY = ['#a6b9c8', '#ed5466', '#ef85b1', '#b98ce1', '#5d9ddb', '#55cec4', '#83be68', '#f2cf60', '#f29952', '#eef3f7'];
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16),
      f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('');
  };
  const swingSeat = (p, inst, riders, len, px, py, col) => {
    const a = inst.swing || 0,
      sx = px + Math.sin(a) * len,
      sy = py + Math.cos(a) * len;
    p.ln(px - 3, py, sx - 5, sy, K).ln(px + 3, py, sx + 5, sy, K);
    for (const r of riders) r.draw(sx, sy + 1);
    p.r(sx - 7, sy, 14, 3, K).r(sx - 6, sy, 12, 2, col).r(sx - 6, sy, 12, 1, shade(col, 0.45));
  };
  const CRAFT = {
    Fountain: {
      w: 36, h: 36, play: 'splash',
      back(p, c) {
        shadow(p, 18, 32, 34, 6);
        p.oo(2, 21, 32, 12, K, shade(c, -0.25));
        p.ov(4, 22, 28, 7, c);
        p.ov(7, 23, 22, 4, '#8fd8f4');
        p.r(15, 11, 6, 13, K).r(16, 12, 4, 12, W).r(16, 12, 1, 12, GREY);
        p.oo(9, 8, 18, 7, K, c);
        p.ov(11, 9, 14, 3, '#8fd8f4');
        p.r(17, 3, 2, 6, K).d(17, 2, W).d(18, 2, W);
      },
      over(p, inst) {
        if (still()) return;
        const t = inst.t || 0;
        for (let i = 0; i < 6; i++) {
          const k = (t * 1.6 + i / 6) % 1,
            side = i % 2 ? 1 : -1,
            x = 18 + side * k * 9,
            y = 4 - Math.sin(k * Math.PI) * 3 + k * 6;
          p.d(x, y, k < 0.5 ? W : '#bfeaff');
        }
      },
    },
    // The manual's Homemade Pole (My Lab manual, p. 17): a pole on a round foot, with arms from its top. Here the
    // arms carry swing seats that fly out as the pole turns.
    'Swing pole': {
      w: 48, h: 48, play: 'polespin',
      back(p, c) {
        shadow(p, 24, 44, 44, 6);
        p.oo(13, 39, 22, 7, K, shade(c, -0.3));
        p.ov(15, 40, 18, 3, shade(c, 0.25));
      },
      render(p, inst, riders, c) {
        const a = inst.spin || 0,
          fly = Math.min(1, inst.fly || 0),
          cx = 24,
          top = 7,
          R = 9 + Math.round(fly * 9),
          drop = 26 - Math.round(fly * 6),
          seats = [0, 1, 2, 3].map((i) => {
            const t = a + (i * TAU) / 4;
            return { i, x: Math.round(cx + Math.cos(t) * R), y: top + drop + Math.round(Math.sin(t) * 2), z: Math.sin(t) };
          }),
          // Riders take every other seat, so two Tamas sit across from each other.
          rider = (i) => riders.find((r) => (r.seat || 0) * 2 === i);
        const seat = (s) => {
          p.ln(cx + Math.sign(s.x - cx) * 2, top + 2, s.x, s.y - 1, GREY2);
          const r = rider(s.i);
          if (r) r.draw(s.x, s.y + 3);
          p.r(s.x - 4, s.y, 8, 3, K).r(s.x - 3, s.y, 6, 2, c).r(s.x - 3, s.y, 6, 1, shade(c, 0.5));
        };
        seats.filter((s) => s.z < 0).sort((u, v) => u.z - v.z).forEach(seat);
        // The pole: striped in the spray colour, with a cap and four short arms.
        p.r(cx - 2, top, 5, 34, K);
        for (let y = top + 1; y < top + 33; y++) p.r(cx - 1, y, 3, 1, Math.floor((y + Math.round(a * 4)) / 3) % 2 ? W : c);
        p.ln(cx - 8, top + 4, cx + 8, top + 4, K).ln(cx - 7, top + 3, cx + 7, top + 3, shade(c, -0.2));
        p.oo(cx - 4, top - 5, 9, 7, K, c);
        p.d(cx - 1, top - 3, W);
        seats.filter((s) => s.z >= 0).sort((u, v) => u.z - v.z).forEach(seat);
      },
    },
    'Balloon ride': {
      w: 34, h: 60, play: 'balloonride',
      back(p) {
        shadow(p, 17, 56, 24, 5);
        p.r(14, 53, 6, 4, K).r(15, 53, 4, 3, WOOD2);
      },
      render(p, inst, riders, c) {
        const y = -Math.round(inst.lift || 0);
        p.ln(17, 54, 17, 47 + y, GREY2);
        // The envelope, striped, above a basket on four ropes.
        p.oo(4, 0 + y, 26, 25, K, c);
        for (const x of [10, 16, 22]) p.r(x, 2 + y, 2, 20, shade(c, 0.45));
        p.ov(8, 3 + y, 6, 6, shade(c, 0.65));
        p.pg([8, 22 + y, 26, 22 + y, 21, 28 + y, 13, 28 + y], K).pg([9, 22 + y, 25, 22 + y, 20, 27 + y, 14, 27 + y], shade(c, -0.25));
        p.ln(13, 28 + y, 11, 41 + y, K).ln(21, 28 + y, 23, 41 + y, K);
        for (const r of riders) r.draw(17, 47 + y);
        p.r(9, 40 + y, 16, 8, K).r(10, 41 + y, 14, 6, WOOD).r(10, 41 + y, 14, 1, WOOD3);
        for (let x = 12; x < 24; x += 3) p.r(x, 43 + y, 1, 4, WOOD2);
      },
    },
    Slide: {
      w: 44, h: 38, play: 'slide', ladder: [-14, -22], foot: [16, 0],
      back(p, c) {
        shadow(p, 22, 34, 42, 6);
        for (const x of [4, 12]) p.r(x, 9, 2, 26, K).r(x, 10, 1, 24, GREY);
        for (let y = 13; y < 34; y += 5) p.r(5, y, 8, 1, GREY2);
        p.r(3, 8, 12, 3, K).r(4, 8, 10, 2, shade(c, -0.2));
        p.pg([13, 8, 17, 8, 42, 30, 42, 35, 37, 35, 13, 13], K);
        p.pg([14, 9, 17, 9, 41, 31, 41, 33, 38, 33, 14, 12], c);
        p.ln(16, 9, 40, 31, shade(c, 0.5));
      },
    },
    'Teacup ride': {
      w: 36, h: 32, play: 'teacup',
      back(p, c) {
        shadow(p, 18, 28, 34, 6);
        p.oo(2, 23, 32, 7, K, W);
        p.ov(4, 23, 28, 4, '#e8eef6');
        p.oo(5, 6, 26, 8, K, shade(c, -0.35));
        p.ov(7, 7, 22, 5, '#5b4a3a');
      },
      front(p, c) {
        p.pg([5, 10, 31, 10, 27, 23, 9, 23], K).pg([6, 10, 30, 10, 26, 22, 10, 22], c);
        p.r(7, 13, 22, 2, W);
        p.d(10, 17, W).d(15, 18, W).d(21, 17, W).d(25, 18, W);
        p.ring(33, 15, 3, K).ring(33, 15, 2, c);
        p.oo(5, 6, 26, 8, K, shade(c, -0.35));
        p.erase(() => p.ov(7, 7, 22, 5, '#000'));
      },
    },
    'Ferris wheel': {
      w: 36, h: 40, play: 'watch',
      back(p) {
        shadow(p, 18, 36, 30, 6);
        p.ln(8, 36, 18, 17, K).ln(28, 36, 18, 17, K).ln(9, 36, 18, 18, W).ln(27, 36, 18, 18, W);
        p.r(5, 35, 26, 3, K);
      },
      render(p, inst, riders, c) {
        const a = (inst.t || 0) * (still() ? 0 : 0.5);
        p.ring(18, 17, 13, K).ring(18, 17, 12, c);
        for (let i = 0; i < 8; i++) {
          const t = a + (i / 8) * TAU;
          p.ln(18, 17, 18 + Math.cos(t) * 12, 17 + Math.sin(t) * 12, shade(c, 0.5));
        }
        for (let i = 0; i < 4; i++) {
          const t = a + (i / 4) * TAU,
            x = Math.round(18 + Math.cos(t) * 13),
            y = Math.round(17 + Math.sin(t) * 13);
          p.r(x - 3, y + 1, 6, 5, K).r(x - 2, y + 2, 4, 3, [YEL, W, PINK3, SKY3][i]);
        }
        p.oo(15, 14, 7, 7, K, YEL);
      },
    },
    'Astronaut doll': {
      w: 28, h: 34, play: 'hug',
      back(p, c) {
        shadow(p, 14, 30, 22, 5);
        p.oo(5, 15, 18, 15, K, W);
        p.oo(3, 26, 9, 5, K, W).oo(16, 26, 9, 5, K, W);
        p.r(10, 18, 8, 6, K).r(11, 19, 6, 4, c).d(12, 20, W);
        p.oo(4, 1, 20, 18, K, W);
        p.oo(7, 5, 14, 10, K, shade(c, -0.35));
        p.ov(9, 6, 5, 4, shade(c, 0.5));
        p.r(13, 0, 2, 2, K).d(13, -1, RED);
      },
    },
    Panda: {
      w: 28, h: 32, play: 'hug',
      back(p, c) {
        shadow(p, 14, 28, 24, 5);
        p.oo(4, 14, 20, 15, K, W);
        p.oo(2, 15, 8, 10, K, DARK).oo(18, 15, 8, 10, K, DARK);
        p.oo(4, 24, 8, 6, K, DARK).oo(16, 24, 8, 6, K, DARK);
        p.oo(3, 1, 8, 7, K, DARK).oo(17, 1, 8, 7, K, DARK);
        p.oo(3, 3, 22, 15, K, W);
        p.ov(7, 8, 5, 5, DARK).ov(16, 8, 5, 5, DARK).d(9, 9, W).d(17, 9, W);
        p.r(13, 12, 2, 2, K);
        p.pg([9, 16, 14, 18, 9, 20], c).pg([19, 16, 14, 18, 19, 20], c).r(13, 17, 2, 2, shade(c, -0.3));
      },
    },
    Waterfall: {
      w: 38, h: 40, n: 4, play: 'splash',
      back(p, c, f) {
        shadow(p, 19, 36, 36, 6);
        p.oo(2, 26, 34, 11, K, '#5ec2e8');
        p.ov(6, 28, 26, 5, '#9ee2f8');
        p.pg([4, 30, 6, 6, 14, 2, 24, 2, 32, 6, 34, 30], K);
        p.pg([5, 29, 7, 7, 14, 3, 24, 3, 31, 7, 33, 29], STONE);
        p.pg([5, 29, 7, 7, 10, 5, 10, 29], '#c9ccd8');
        p.r(14, 3, 10, 26, '#7fd4f4');
        for (let i = 0; i < 4; i++) p.r(15 + ((i * 3 + (f || 0)) % 8), 5 + ((i * 7 + (f || 0) * 3) % 20), 1, 4, W);
        p.r(13, 27, 12, 2, W);
        for (const [x, y] of [[6, 31], [31, 31]]) p.ov(x - 2, y - 2, 5, 5, c).d(x, y, YEL);
      },
    },
    'Swing set': {
      w: 40, h: 44, play: 'craftswing',
      back(p, c) {
        shadow(p, 20, 40, 38, 6);
        p.ln(2, 40, 8, 3, K).ln(3, 40, 9, 3, c).ln(14, 40, 8, 3, K).ln(13, 40, 9, 3, c);
        p.ln(38, 40, 32, 3, K).ln(37, 40, 31, 3, c).ln(26, 40, 32, 3, K).ln(27, 40, 31, 3, c);
        p.r(6, 1, 28, 4, K).r(7, 2, 26, 2, shade(c, -0.2)).r(7, 2, 26, 1, shade(c, 0.4));
      },
      render(p, inst, riders, c) {
        swingSeat(p, inst, riders, 24, 20, 4, c);
      },
    },
  };
  // 'lab:<pack>:<id>:<colour>:<name>' — which design it is and its colour.
  function craftOf(key) {
    const [, pack, id, pal] = String(key).split(':'),
      row = SIM_DATA.fw.mylab.craft.find((r) => r[1] === pack && r[2] === Number(id));
    return { name: row ? row[0] : '', col: SPRAY[Number(pal)] || SPRAY[0] };
  }
  const craftArt = new Map();
  function labArt(key) {
    const { name, col } = craftOf(key),
      id = name + '|' + col;
    let a = craftArt.get(id);
    if (a) return a;
    const d = CRAFT[name] || CRAFT.Panda;
    a = {
      w: d.w,
      h: d.h,
      n: d.n || 1,
      back: (p, f) => d.back(p, col, f),
      front: d.front ? (p, f) => d.front(p, col, f) : null,
      render: d.render ? (p, inst, riders) => d.render(p, inst, riders, col) : null,
      over: d.over || null,
      craft: name,
    };
    craftArt.set(id, a);
    return a;
  }
  // A crafted design as a My Lab picture: drawn twice as large on a 64 x 64 card, so the Garden's half-size view of the
  // card shows the toy's own pixels.
  const cards = new Map();
  function craftCard(name, pal) {
    const id = name + '|' + pal;
    let s = cards.get(id);
    if (s) return s;
    const row = SIM_DATA.fw.mylab.craft.find((r) => r[0] === name) || [],
      pic = icon('', ['lab', row[1], row[2], pal].join(':')),
      m = A.mk(64, 64);
    m.c.imageSmoothingEnabled = false;
    const k = Math.min(2, Math.floor(60 / Math.max(pic.w, pic.h)) || 1);
    m.c.drawImage(pic.src, Math.round((64 - pic.w * k) / 2 / k) * k, 64 - pic.h * k - 2, pic.w * k, pic.h * k);
    s = { src: m.cv, w: 64, h: 64, n: 1, cols: 1, lite: true };
    cards.set(id, s);
    return s;
  }

  // Toy keys that have no picture here use the nearest one, so a save never shows a blank.
  const artOf = (key) => ART[key] || (String(key).startsWith('lab:') ? labArt(key) : ART.toy_bear);
  const anchorOf = (a) => [Math.floor(a.w / 2), a.h - 3];

  /* ---------- Cached frames ---------- */
  const cache = new Map();
  function frame(key, f, layer) {
    const a = artOf(key),
      id = key + '|' + f + '|' + layer;
    let cv = cache.get(id);
    if (cv) return cv;
    const m = A.mk(a.w, a.h);
    const p = painter(m.c);
    if (layer === 'front') a.front && a.front(p, f);
    else a.back(p, f);
    cache.set(id, (cv = m.cv));
    return cv;
  }

  /* ---------- The device's own toy pictures, from a visitor's sprite pack ---------- */
  // The shop shows the complete device toy. These toys also use the pack's picture in the field;
  // the other field drawings animate moving parts and seats that carry a Tama.
  const fieldPackToys = new Set([
    'toy_ball', 'toy_horse', 'toy_balloon', 'toy_parasol', 'toy_bear', 'toy_piano',
    'toy_stump', 'toy_hotspring', 'toy_ring', 'toy_tramp', 'toy_pool', 'toy_house',
  ]);
  const packSprite = (fw, key) => {
    if (!fw || !A.has(fw) || SIM_DATA.fw[fw]?.roles[key] === undefined) return null;
    const s = A.role(fw, key);
    return s && s.src && !s.lite ? s : s && s.pending ? s : null;
  };

  // A toy crafted on a visitor's My Lab, with its pack's own picture (sim-lab.js), if they have one.
  const labPack = (key) => {
    if (!String(key).startsWith('lab:') || typeof tamaLab === 'undefined') return null;
    const s = tamaLab.craftSprite(key);
    return s && s.src && !s.lite ? s : null;
  };
  // A list icon: the whole toy, cropped to what is painted.
  const icons = new Map();
  function icon(fw, key) {
    const own = packSprite(fw, key);
    if (own) return own;
    let s = icons.get(key);
    if (s) return s;
    const a = artOf(key),
      m = A.mk(a.w, a.h),
      p = painter(m.c);
    if (a.render) {
      a.back(p, 0);
      a.render(p, { t: 0 }, []);
    } else m.c.drawImage(frame(key, 0, 'back'), 0, 0);
    if (a.front) m.c.drawImage(frame(key, 0, 'front'), 0, 0);
    if (a.over) a.over(p, { t: 0, open: false });
    s = { src: m.cv, w: a.w, h: a.h, n: 1, cols: 1, lite: true };
    icons.set(key, s);
    return s;
  }

  /* ---------- How Tamas play ---------- */
  // Each toy names a kind of play and where its Tamas go. seats: [x, y] from the toy's anchor: where a playing Tama's
  // feet are. ground: where it walks up to first (default: just in front of the toy under its seat). n: how many
  // Tamas can share it. secs: how long a turn lasts. Poses use the simulator's frames: b body, e eyes, m mouth.
  const PLAY = {
    toy_tramp: { kind: 'bounce', seats: [[-13, -9], [13, -9]], secs: [8, 14] },
    toy_ballpit: { kind: 'dive', seats: [[-12, -10], [12, -10]], secs: [8, 14] },
    toy_boxing: { kind: 'spar', seats: [[-15, -10], [15, -10]], secs: [8, 14] },
    toy_wheel: { kind: 'run', seats: [[0, -7]], secs: [6, 10] },
    toy_hurdle: { kind: 'hurdle', seats: [[-16, 0]], secs: [7, 11] },
    toy_punchbag: { kind: 'punch', seats: [[17, 0]], secs: [7, 11], hits: 'bag' },
    toy_punchmachine: { kind: 'punch', seats: [[-20, 1]], secs: [6, 10], hits: 'machine' },
    toy_ramen: { kind: 'soak', seats: [[0, -6]], secs: [8, 12], water: 6, mood: 'eat' },
    toy_bigball: { kind: 'kick', seats: [[-20, 0], [20, 0]], secs: [10, 16] },
    toy_vines: { kind: 'vine', seats: [[-8, 0]], secs: [7, 11] },
    toy_skate: { kind: 'skate', seats: [[0, -2]], secs: [7, 11] },
    toy_pool: { kind: 'swim', seats: [[-12, -8], [12, -8]], secs: [9, 15], water: 7 },
    toy_tpool: { kind: 'swim', seats: [[-12, -8], [12, -8]], secs: [9, 15], water: 7 },
    toy_mat: { kind: 'lounge', seats: [[-12, -6], [12, -6]], secs: [9, 15], lie: true },
    toy_ball: { kind: 'balance', seats: [[0, -33]], secs: [10, 16] },
    toy_parasol: { kind: 'shade', seats: [[-6, 0]], secs: [9, 15] },
    toy_tparasol: { kind: 'shade', seats: [[-6, 0]], secs: [9, 15] },
    toy_ring: { kind: 'float', seats: [[0, -5]], secs: [7, 11] },
    toy_flamingo: { kind: 'float', seats: [[-1, -9]], secs: [7, 11], rock: true },
    toy_blanket: { kind: 'lounge', seats: [[0, -4]], secs: [9, 15], lie: true },
    toy_cattoy: { kind: 'bat', seats: [[19, 2]], secs: [6, 10] },
    toy_house: { kind: 'hide', seats: [[12, 0], [12, 0]], secs: [9, 15], door: [12, 0], peek: [-18, -25, 12, 10] },
    toy_strawhouse: { kind: 'hide', seats: [[0, 0]], secs: [8, 12], door: [0, 0], peek: [-5, -11, 10, 12], doorway: true },
    toy_igloo: { kind: 'hide', seats: [[17, 0], [17, 0]], secs: [9, 13], door: [17, 0], peek: [12, -12, 10, 13], doorway: true },
    toy_icecastle: { kind: 'hide', seats: [[0, 0], [0, 0]], secs: [9, 14], door: [0, 0], peek: [-4, -40, 8, 8], balcony: [0, -31] },
    toy_ferris: { kind: 'ferris', seats: [[0, 0], [0, 0]], secs: [12, 18] },
    toy_iceferris: { kind: 'ferris', seats: [[0, 0], [0, 0]], secs: [12, 18] },
    toy_bigcushion: { kind: 'flop', seats: [[-10, -12], [10, -12]], secs: [9, 15] },
    toy_bigbed: { kind: 'lounge', seats: [[-10, -14], [10, -14]], secs: [10, 16], lie: true, bounce: true },
    toy_horse: { kind: 'rock', seats: [[-1, -11]], secs: [7, 12] },
    toy_balloon: { kind: 'hold', seats: [[0, 1]], secs: [7, 11] },
    toy_mirror: { kind: 'mirror', seats: [[-15, 2]], secs: [6, 10] },
    toy_bear: { kind: 'hug', seats: [[-13, 1]], secs: [6, 10] },
    toy_gong: { kind: 'strike', seats: [[-21, 1]], secs: [6, 10] },
    toy_rink: { kind: 'glide', seats: [[0, -4], [0, -4]], secs: [10, 16] },
    toy_sandbox: { kind: 'build', seats: [[-10, -9], [10, -9]], secs: [10, 16], what: 'castle' },
    toy_junglegym: { kind: 'climb', seats: [[-16, 0], [16, 0]], secs: [9, 14] },
    toy_pot: { kind: 'potpeek', seats: [[0, -5]], secs: [7, 11] },
    toy_tire: { kind: 'tire', seats: [[34, 0]], secs: [9, 14] },
    toy_stump: { kind: 'perch', seats: [[0, -13]], secs: [7, 12] },
    toy_flowerpot: { kind: 'sniff', seats: [[-15, 1]], secs: [6, 10] },
    toy_cones: { kind: 'slalom', seats: [[-22, 0]], secs: [8, 12] },
    toy_steamer: { kind: 'steamer', seats: [[0, -24]], secs: [8, 12] },
    toy_snowman: { kind: 'build', seats: [[-16, 1]], secs: [10, 15], what: 'snowman' },
    toy_shavedice: { kind: 'eat', seats: [[-16, 1]], secs: [6, 10], shiver: true },
    toy_hotspring: { kind: 'swim', seats: [[-12, -8], [12, -8]], secs: [10, 16], water: 8, soak: true },
    toy_carousel: { kind: 'carousel', seats: [[0, 0], [0, 0]], secs: [12, 18] },
    toy_tcarousel: { kind: 'carousel', seats: [[0, 0], [0, 0]], secs: [12, 18] },
    toy_drum: { kind: 'strike', seats: [[-17, 1]], secs: [6, 10] },
    toy_chillydrum: { kind: 'strike', seats: [[-17, 1]], secs: [6, 10] },
    toy_piano: { kind: 'strike', seats: [[0, -8]], secs: [6, 10], piano: true },
    toy_cushion: { kind: 'lounge', seats: [[0, -4]], secs: [8, 14] },
    toy_lotus: { kind: 'meditate', seats: [[0, -5]], secs: [8, 14] },
    toy_aquarium: { kind: 'watch', seats: [[-18, 2]], secs: [6, 10] },
    toy_hammock: { kind: 'hammock', seats: [[0, 0]], secs: [10, 16] },
    toy_bridge: { kind: 'cross', seats: [[-34, 0]], secs: [9, 13] },
    toy_stage: { kind: 'perform', seats: [[-12, -21], [12, -21]], secs: [9, 14] },
    toy_banana: { kind: 'banana', seats: [[-13, 1]], secs: [7, 11] },
    toy_campfire: { kind: 'warm', seats: [[-17, 1], [17, 1]], secs: [9, 14] },
    toy_icyhole: { kind: 'fish', seats: [[-17, 0]], secs: [9, 14] },
  };
  const playOf = (key) => PLAY[key] || (key.startsWith('lab:') ? labPlay(key) : PLAY.toy_bear);
  // A toy made in the My Lab simulator: its design decides the play.
  const LAB_PLAY = {
    splash: { kind: 'splash', seats: [[-17, 1]], secs: [6, 10] },
    craftswing: { kind: 'craftswing', seats: [[0, 0]], secs: [8, 12] },
    polespin: { kind: 'polespin', seats: [[-14, 2], [14, 2]], secs: [9, 13] },
    balloonride: { kind: 'balloonride', seats: [[0, 0]], secs: [8, 12] },
    slide: { kind: 'slide', seats: [[-15, 0]], secs: [9, 13] },
    teacup: { kind: 'teacup', seats: [[0, -9]], secs: [8, 12] },
    watch: { kind: 'watch', seats: [[-17, 2]], secs: [6, 10] },
    hug: { kind: 'hug', seats: [[-14, 1]], secs: [6, 10] },
  };
  function labPlay(key) {
    const d = CRAFT[craftOf(key).name];
    return LAB_PLAY[(d && d.play) || 'hug'];
  }

  /* ---------- Poses ---------- */
  const JOY = (k) => ({ b: k % 2 ? 3 : 10, e: 2, m: 1, mark: ['e_note', k % 2] });
  const HAPPY = (k) => ({ b: k % 2, e: 2, m: 1 });
  const CALM = (k) => ({ b: k % 2, e: 0, m: 0 });
  const SLEEP = (k) => ({ b: 14, e: -1, m: -1, mark: ['e_zzz', k % 4] });
  const LOVE = (k) => ({ b: 3, e: 11, m: 1, mark: ['e_heart', k % 2] });
  const EAT = (k) => ({ b: 5, e: k % 2, m: k % 2 ? 7 : 0 });
  const WAVE = (k) => ({ b: 8, e: 1, m: 1, mark: k % 4 < 2 ? ['e_sun', k % 2] : null });

  // A hop of height h from (x0, y0) to (x1, y1) over 0..1.
  const hop = (k, x0, y0, x1, y1, h = 8) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * h];
  // Whole pixels, updated ten times a second like a handheld's screen.
  const step10 = (t) => Math.floor(t * 10) / 10;

  // Each kind returns, for a Tama in its turn at time t (seconds since it took its place):
  //   x, y   feet, from the toy's anchor        pose   body, eyes, mouth and mark
  //   flip   facing right                        rot, piv  a tilt about a point (from the feet)
  //   cut    the y (from the anchor) below which the Tama is hidden (in water or a basket)
  //   hide   inside: not drawn                   peek   drawn only inside this box [x, y, w, h] (from the anchor)
  // and may change the toy's own state (inst).
  const KINDS = {
    bounce(o) {
      const T = 0.8,
        ph = ((o.t + o.seat * 0.4) % T) / T,
        h = still() ? 0 : Math.round(Math.sin(ph * Math.PI) * 16 / 2) * 2;
      if (ph > 0.85 || ph < 0.08) o.inst.dip = Math.max(o.inst.dip || 0, 2);
      return { x: o.s[0], y: o.s[1] - h, pose: h > 8 ? JOY(o.k) : { b: 2, e: 2, m: 1 }, flip: o.seat === 0 };
    },
    dive(o) {
      const T = 2.4,
        ph = ((o.t + o.seat * 1.1) % T) / T,
        up = ph > 0.75 ? Math.sin(((ph - 0.75) / 0.25) * Math.PI) * 10 : 0;
      if (up > 6) o.inst.splash = o.inst.t;
      return { x: o.s[0] + Math.round(Math.sin(o.t * 1.3 + o.seat) * 3), y: o.s[1] + 4 - Math.round(up), pose: up > 2 ? JOY(o.k) : HAPPY(o.k), cut: up > 4 ? null : -6 };
    },
    spar(o) {
      const solo = o.n < 2,
        beat = Math.floor(o.t * 2.5),
        mine = solo || beat % 2 === o.seat,
        lunge = mine && (o.t * 2.5) % 1 < 0.45 ? 3 : 0,
        dir = o.seat === 0 ? 1 : -1;
      if (lunge && !solo) o.inst.pow = { t: o.inst.t, x: 0, y: o.s[1] - 12 };
      return { x: o.s[0] + lunge * dir, y: o.s[1] - (beat % 2 ? 1 : 0), pose: lunge ? { b: 8, e: 2, m: 1 } : { b: beat % 2 ? 3 : 0, e: 0, m: 1 }, flip: dir > 0 };
    },
    run(o) {
      o.inst.spin = (o.inst.spin || 0) + (still() ? 0 : o.dt * 14);
      const k = Math.floor(o.t * 6);
      return { x: o.s[0], y: o.s[1], pose: { b: k % 2, e: 2, m: k % 4 < 2 ? 1 : 3, mark: k % 12 < 3 ? ['e_sweat', 0] : null }, flip: true };
    },
    hurdle(o) {
      // Run from one side to the other, jumping the bar, then back.
      const T = 2.6,
        ph = (o.t % (T * 2)) / T,
        back = ph >= 1,
        k = back ? ph - 1 : ph,
        x = back ? 16 - 32 * k : -16 + 32 * k,
        jump = Math.abs(x) < 9 ? Math.sin(((x + 9) / 18) * Math.PI) * 13 : 0;
      return { x: Math.round(x), y: -Math.round(jump), pose: jump > 4 ? JOY(o.k) : { b: Math.floor(o.t * 6) % 2, e: 2, m: 1 }, flip: !back };
    },
    punch(o) {
      const T = 1.3,
        ph = (o.t % T) / T,
        strike = ph > 0.55 && ph < 0.75,
        hit = o.play.hits;
      if (strike && !o.struck) {
        o.struck = true;
        if (hit === 'bag') o.inst.kick = (o.inst.kick || 0) + 0.9;
        else ((o.inst.hit = 1), (o.inst.score = 60 + Math.floor(Math.random() * 900)));
      }
      if (!strike) o.struck = false;
      const toward = hit === 'bag' ? -1 : 1;
      return { x: o.s[0] + (strike ? 2 * toward : ph < 0.5 ? -toward : 0), y: o.s[1], pose: strike ? { b: 8, e: 2, m: 1 } : { b: 2, e: 0, m: 0 }, flip: toward > 0 };
    },
    soak(o) {
      return { x: o.s[0], y: o.s[1] + (o.k % 4 === 0 ? 1 : 0), pose: o.play.mood === 'eat' && o.k % 6 < 2 ? EAT(o.k) : { b: o.k % 2, e: 2, m: 1, mark: o.k % 8 === 0 ? ['e_note', 0] : null }, cut: o.s[1] - o.play.water };
    },
    swim(o) {
      const T = 6,
        ph = ((o.t + o.seat * 2) % T) / T,
        sx = o.play.soak ? 0 : Math.round(Math.sin(ph * TAU) * 6),
        bob = still() ? 0 : Math.round(Math.sin(o.t * 2.2 + o.seat) * 1);
      if (!o.play.soak && Math.abs(Math.cos(ph * TAU)) > 0.97) o.inst.splash = o.inst.t;
      const pose = o.play.soak ? { b: 0, e: o.k % 8 < 6 ? 2 : 0, m: 1, mark: o.k % 10 === 0 ? ['e_note', 0] : null } : JOY(o.k);
      return { x: o.s[0] + sx, y: o.s[1] + bob, pose, flip: Math.cos(ph * TAU) > 0, cut: o.s[1] - o.play.water, ripple: true };
    },
    lounge(o) {
      if (o.play.lie) {
        const up = o.play.bounce && o.t < 3 ? Math.round(Math.abs(Math.sin(o.t * 4)) * 6) : 0;
        return { x: o.s[0], y: o.s[1] - up, pose: up ? JOY(o.k) : o.t > 4 ? SLEEP(o.k) : CALM(o.k), flip: o.seat === 1 };
      }
      return { x: o.s[0], y: o.s[1], pose: o.k % 8 < 5 ? { b: 0, e: 2, m: 1 } : { b: 1, e: 0, m: 0, mark: o.k % 8 === 6 ? ['e_note', 0] : null }, flip: o.seat === 1 };
    },
    shade(o) {
      // Sitting under the parasol with eyes closed (Bandai's Water capture, gif_other05.gif).
      return { x: o.s[0], y: o.s[1], pose: { b: 4, e: 7, m: 0 }, flip: o.seat === 1 };
    },
    meditate(o) {
      const lift = still() ? 0 : Math.round((Math.sin(o.t * 1.6) + 1) * 1.5);
      return { x: o.s[0], y: o.s[1] - lift, pose: { b: 0, e: 2, m: 0, mark: o.k % 6 < 2 ? ['e_sparkle', o.k % 4] : null } };
    },
    balance(o) {
      // On top while the stripes roll, wobbling; then a fall with a surprised face, about two seconds sitting beside
      // the ball, squinting, and a hop back on (Bandai's Water capture, gif_other05.gif).
      const T = 7,
        top = o.s,
        side = [o.s[0] + 23, 0],
        left = o.dur - o.t,
        ph = Math.max(0, o.t - 0.45) % T,
        riding = ph < 3.6 || still();
      const jump = (k, from, to) => {
        const [x, y] = hop(clamp(k, 0, 1), from[0], from[1], to[0], to[1], 9);
        return { x: Math.round(x), y: Math.round(y), pose: JOY(o.k) };
      };
      if (o.t < 0.45) return jump(o.t / 0.45, side, top);
      if (left < 0.45 && riding) return jump(1 - left / 0.45, top, side);
      if (riding) {
        // The Tama leans one way and the other, and the ball rolls with it.
        const w = still() ? 0 : Math.sin(o.t * 3.1);
        o.inst.roll = (o.inst.roll || 0) + o.dt * w * 1.6;
        return { x: top[0] + Math.round(w * 2), y: top[1], pose: Math.abs(w) > 0.85 ? { b: 2, e: 6, m: 2, mark: ['e_sweat', 0] } : HAPPY(o.k), rot: w * 0.12, piv: [0, 0] };
      }
      if (ph < 4) {
        // It falls off the side, surprised.
        const [x, y] = hop((ph - 3.6) / 0.4, top[0] + 4, top[1], side[0], side[1], 4);
        return { x: Math.round(x), y: Math.round(y), pose: { b: 2, e: 3, m: 3, mark: ['e_excl', 0] }, rot: 0.3, piv: [0, -8] };
      }
      if (ph < T - 0.45) return { x: side[0], y: side[1], pose: { b: 4, e: 6, m: 2 } };
      return jump((ph - (T - 0.45)) / 0.45, side, top);
    },
    float(o) {
      const s = still() ? 0 : Math.sin(o.t * 2);
      if (o.play.rock) o.inst.rockF = s * 0.08;
      return { x: o.s[0] + Math.round(s * 1.5), y: o.s[1], pose: o.k % 6 < 4 ? JOY(o.k) : HAPPY(o.k), rot: s * 0.08, piv: [0, 0], flip: s > 0 };
    },
    bat(o) {
      const T = 1.1,
        ph = (o.t % T) / T,
        h = ph < 0.5 ? Math.sin(ph * 2 * Math.PI) * 11 : 0;
      if (ph > 0.18 && ph < 0.3) o.inst.kick = (o.inst.kick || 0) + o.dt * 6;
      return { x: o.s[0], y: o.s[1] - Math.round(h), pose: h > 5 ? { b: 3, e: 2, m: 1 } : { b: 2, e: 0, m: 1 }, flip: false };
    },
    hide(o) {
      const P = o.play,
        d = o.dur,
        t = o.t;
      // Walk in, stay hidden, look out of the window (or the door), go back inside, come out.
      if (t < 0.6) return { x: P.door[0], y: P.door[1] - Math.round(t * 4), pose: HAPPY(o.k), alpha: 1 - t / 0.6 };
      if (P.balcony && t > d * 0.35 && t < d * 0.75) return { x: P.balcony[0], y: P.balcony[1], pose: WAVE(o.k), front: true };
      if (!P.balcony && t > d * 0.3 && t < d * 0.7 && o.seat === 0) {
        const p = P.peek;
        return { x: p[0] + p[2] / 2 + Math.round(Math.sin(t * 1.5) * 2), y: p[1] + p[3] + 12, pose: HAPPY(o.k), peek: p, flip: Math.sin(t * 0.8) > 0 };
      }
      if (t > d - 0.6) return { x: P.door[0], y: P.door[1], pose: JOY(o.k), alpha: (t - (d - 0.6)) / 0.6 };
      o.inst.open = true;
      return { hide: true };
    },
    ferris(o) {
      o.inst.gondolas = o.inst.gondolas || [0, 2];
      return { gondola: o.inst.gondolas[o.seat], pose: o.k % 6 < 4 ? JOY(o.k) : WAVE(o.k) };
    },
    carousel(o) {
      return { seat: o.seat * 2, pose: JOY(o.k) };
    },
    flop(o) {
      if (o.t < 0.9) {
        const [x, y] = hop(o.t / 0.9, o.s[0] + (o.seat ? 8 : -8), 0, o.s[0], o.s[1] + 2, 14);
        return { x, y, pose: JOY(o.k) };
      }
      o.inst.dent = 2;
      return { x: o.s[0], y: o.s[1] + 2, pose: o.t > 4 ? SLEEP(o.k) : { b: 0, e: 2, m: 1 }, flip: o.seat === 1 };
    },
    rock(o) {
      const a = still() ? 0 : Math.sin(o.t * 3.4) * 0.22;
      o.inst.rock = a;
      return { x: o.s[0], y: o.s[1], pose: JOY(o.k), rot: a, piv: [1, 11], flip: true };
    },
    hold(o) {
      // Hanging from the strings, floating up and down with a happy face (Bandai's Sky capture, gif_care03.gif).
      const rise = Math.min(1, o.t / 1.2) * Math.min(1, Math.max(0, o.dur - o.t) / 1.2),
        lift = still() ? 4 : Math.round(rise * (11 + Math.sin(o.t * 2.3) * 3));
      o.inst.lift = lift;
      o.inst.sway = Math.sin(o.t * 1.7);
      return { x: o.s[0] + Math.round(o.inst.sway), y: o.s[1] - lift, pose: o.k % 4 < 3 ? JOY(o.k) : HAPPY(o.k) };
    },
    mirror(o) {
      const poses = [WAVE(o.k), JOY(o.k), { b: 3, e: 11, m: 1 }, { b: 0, e: 2, m: 1 }];
      return { x: o.s[0], y: o.s[1], pose: poses[Math.floor(o.t / 1.5) % 4], reflect: true };
    },
    hug(o) {
      o.inst.squish = o.k % 2;
      return { x: o.s[0] + (o.k % 4 < 2 ? 2 : 1), y: o.s[1], pose: LOVE(o.k), flip: true };
    },
    strike(o) {
      const T = o.play.piano ? 0.5 : 0.8,
        ph = (o.t % T) / T,
        down = ph < 0.3;
      if (down && !o.struck) ((o.struck = true), (o.inst.ring = o.inst.t));
      if (!down) o.struck = false;
      if (o.play.piano) return { x: o.s[0] + (Math.floor(o.t * 2) % 2 ? 1 : -1), y: o.s[1], pose: { b: down ? 2 : 3, e: 2, m: 1, mark: ['e_note', o.k % 2] } };
      return { x: o.s[0] + (down ? 2 : 0), y: o.s[1], pose: down ? { b: 8, e: 2, m: 1 } : { b: 3, e: 2, m: 1, mark: o.k % 2 ? ['e_note', 0] : null }, flip: true };
    },
    glide(o) {
      const T = 5,
        a = ((o.t / T) * TAU + o.seat * Math.PI) * (o.seat ? 1 : 1),
        [cx, cy, rx, ry] = o.art.rink;
      const x = Math.cos(a) * rx * 0.78,
        y = -10 + Math.sin(a) * ry * 0.6;
      const spin = o.t % 7 > 6;
      return { x: Math.round(x), y: Math.round(y), pose: spin ? { b: 8, e: 2, m: 1 } : JOY(o.k), flip: spin ? o.k % 2 === 0 : -Math.sin(a) > 0 };
    },
    build(o) {
      const done = Math.min(4, Math.floor(o.t / (o.dur / 5)));
      o.inst.stage = Math.max(o.inst.stage || 0, done);
      const digging = o.k % 2 === 0;
      if (digging) o.inst.dust = o.inst.t;
      return { x: o.s[0], y: o.s[1], pose: done >= 4 ? JOY(o.k) : { b: digging ? 5 : 2, e: 2, m: 1 }, flip: o.seat === 0 };
    },
    climb(o) {
      // Up the side, along the top, wave, and down.
      const path = o.seat === 0 ? [[-26, 0], [-26, -15], [-18, -30], [-6, -45], [6, -45], [6, -45]] : [[26, 0], [26, -15], [18, -30], [10, -30], [10, -30], [10, -30]];
      const seg = Math.min(path.length - 1, Math.floor(o.t / 1.2)),
        k = o.t / 1.2 - seg;
      if (o.t > o.dur - 1.6) {
        const kk = clamp((o.t - (o.dur - 1.6)) / 1.6, 0, 1),
          [x, y] = hop(kk, path[path.length - 1][0], path[path.length - 1][1], path[0][0], 0, 4);
        return { x, y, pose: JOY(o.k) };
      }
      const a = path[seg],
        b = path[Math.min(path.length - 1, seg + 1)],
        [x, y] = hop(k, a[0], a[1], b[0], b[1], 3);
      return { x, y, pose: seg >= 4 ? WAVE(o.k) : { b: Math.floor(o.t * 4) % 2 ? 3 : 2, e: 2, m: 1 }, flip: o.seat === 0 };
    },
    potpeek(o) {
      if (o.t < 0.8) {
        const [x, y] = hop(o.t / 0.8, -14, 4, o.s[0], o.s[1], 18);
        return { x, y, pose: JOY(o.k), cut: o.t > 0.6 ? o.s[1] - 2 : null };
      }
      const out = Math.sin(o.t * 1.4) > 0.2;
      return { x: o.s[0], y: o.s[1] + (out ? 0 : 7), pose: out ? HAPPY(o.k) : CALM(o.k), cut: o.s[1] - 2, flip: Math.sin(o.t * 0.7) > 0 };
    },
    steamer(o) {
      o.inst.open = true;
      const out = Math.sin(o.t * 1.2) > -0.2;
      return { x: o.s[0], y: o.s[1] + (out ? 0 : 10), pose: out ? JOY(o.k) : CALM(o.k), cut: o.s[1] + 1 };
    },
    tire(o) {
      // The tire swings by itself beside the Tama; every third swing reaches it and bumps it (gif_care04.gif).
      const w = 2.3,
        cyc = TAU / w,
        n = Math.floor(o.t / cyc),
        ph = o.t - n * cyc,
        big = n % 3 === 2,
        amp = still() ? 0 : Math.min(1, o.t / 1.2) * (big ? 0.62 : 0.3);
      o.inst.swing = amp * Math.sin(w * o.t);
      const k = ph - cyc / 4 + 0.05; // from just before the swing's peak toward the Tama
      if (big && !still() && k > 0 && k < 1.5) {
        if (k < 0.5) return { x: o.s[0] + Math.round(Math.min(1, k / 0.12) * 4), y: o.s[1], pose: { b: 2, e: 3, m: 3, mark: ['e_excl', 0] } };
        return { x: o.s[0] + 4 - Math.round(clamp((k - 1) / 0.5, 0, 1) * 4), y: o.s[1], pose: { b: 0, e: 6, m: 2 } };
      }
      return { x: o.s[0], y: o.s[1], pose: HAPPY(o.k) };
    },
    vine(o) {
      const a = still() ? 0 : Math.sin(o.t * 2.4) * 0.6;
      o.inst.swing = a;
      return { onToy: true, pose: JOY(o.k), flip: Math.cos(o.t * 2.4) > 0 };
    },
    hammock(o) {
      o.inst.sway = still() ? 0 : Math.sin(o.t * 1.2);
      return { onToy: true, pose: o.t > 3 ? SLEEP(o.k) : CALM(o.k), lie: true };
    },
    perch(o) {
      // As in Bandai's manual: up on the stump with a music note.
      const hopT = o.t % 3.5 > 3.1;
      return { x: o.s[0], y: o.s[1] - (hopT ? 4 : 0), pose: { b: o.k % 2 ? 3 : 0, e: 2, m: 1, mark: ['e_note', o.k % 2] }, flip: Math.floor(o.t / 3.5) % 2 === 0 };
    },
    sniff(o) {
      o.inst.bloom = Math.min(1, (o.inst.bloom || 0) + o.dt * 0.4);
      const close = o.k % 4 < 2;
      return { x: o.s[0] + (close ? 2 : 0), y: o.s[1], pose: close ? { b: 2, e: 2, m: 1, mark: ['e_heart', o.k % 2] } : HAPPY(o.k), flip: true };
    },
    slalom(o) {
      const T = 4,
        ph = (o.t % (T * 2)) / T,
        back = ph >= 1,
        k = back ? ph - 1 : ph,
        x = back ? 22 - 44 * k : -22 + 44 * k,
        y = Math.round(Math.sin(k * Math.PI * 3) * 5) + 3;
      return { x: Math.round(x), y, pose: { b: Math.floor(o.t * 6) % 2, e: 2, m: 1 }, flip: !back };
    },
    eat(o) {
      const shiver = o.play.shiver && o.k % 6 === 5;
      return { x: o.s[0] + (shiver ? (Math.floor(o.t * 12) % 2 ? 1 : -1) : 0), y: o.s[1], pose: shiver ? { b: 9, e: 6, m: 2, mark: ['e_sweat', 0] } : EAT(o.k), flip: true };
    },
    watch(o) {
      return { x: o.s[0], y: o.s[1], pose: o.k % 6 < 4 ? { b: 2, e: 0, m: 1 } : JOY(o.k), flip: true };
    },
    warm(o) {
      return { x: o.s[0], y: o.s[1], pose: o.k % 8 < 5 ? { b: 0, e: 2, m: 1 } : { b: 1, e: 2, m: 1, mark: ['e_sparkle', o.k % 4] }, flip: o.seat === 0 };
    },
    fish(o) {
      const T = 5,
        ph = o.t % T,
        bite = ph > 3.6 && ph < 4.4;
      if (bite) o.inst.catch = ph - 3.6;
      else o.inst.catch = -1;
      return { x: o.s[0], y: o.s[1], pose: bite ? JOY(o.k) : { b: 0, e: o.k % 6 === 0 ? 7 : 0, m: 0 }, flip: true, rod: true };
    },
    cross(o) {
      // Over the arch and back, stopping at the top to look about.
      const T = o.dur,
        k = o.t / T,
        x = k < 0.5 ? -34 + 68 * (k / 0.5) : 34 - 68 * ((k - 0.5) / 0.5);
      const top = Math.abs(x) < 5;
      const y = o.art.arch(x + 39) - 22;
      return { x: Math.round(x), y: y + 1, pose: top ? WAVE(o.k) : { b: Math.floor(o.t * 4) % 2, e: 2, m: 1 }, flip: k < 0.5 };
    },
    perform(o) {
      o.inst.lights = true;
      const poses = [{ b: [3, 10, 12, 1][o.k % 4], e: 2, m: 6, mark: ['e_note', o.k % 2] }, WAVE(o.k)];
      return { x: o.s[0] + (o.k % 2 ? 1 : -1), y: o.s[1], pose: poses[Math.floor(o.t / 3) % 2], flip: o.k % 4 < 2 };
    },
    banana(o) {
      if (o.t < 2) {
        const up = Math.round(Math.abs(Math.sin(o.t * 5)) * 7);
        return { x: o.s[0], y: o.s[1] - up, pose: JOY(o.k), flip: true };
      }
      o.inst.picked = true;
      return { x: o.s[0], y: o.s[1], pose: EAT(o.k), flip: true, holding: 'banana' };
    },
    skate(o) {
      // Push off, roll across, turn, roll back: the board goes with the Tama.
      const T = 3,
        ph = (o.t % (T * 2)) / T,
        back = ph >= 1,
        k = back ? ph - 1 : ph,
        e = k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k),
        x = Math.round((back ? 1 - e : e) * 36 - 18);
      o.inst.dx = x;
      const pushing = k < 0.15;
      return { x, y: o.s[1] - 1, pose: pushing ? { b: Math.floor(o.t * 6) % 2, e: 2, m: 1 } : JOY(o.k), flip: !back };
    },
    splash(o) {
      // Hands in the water: a splash now and then, and a happy hop.
      if (o.k % 3 === 0) o.inst.splash = o.inst.t;
      return { x: o.s[0] + (o.k % 2), y: o.s[1], pose: o.k % 4 < 2 ? JOY(o.k) : { b: 2, e: 2, m: 1 }, flip: true };
    },
    craftswing(o) {
      const a = still() ? 0 : Math.sin(o.t * 2.3) * 0.5;
      o.inst.swing = a;
      return { onToy: true, pose: Math.abs(a) > 0.3 ? JOY(o.k) : HAPPY(o.k), rot: a * 0.8, piv: [0, -2] };
    },
    polespin(o) {
      // Round and round on a swing seat; the seats fly out as the pole speeds up, and settle at the end.
      const it = o.inst;
      if (it.spinAt !== it.t) {
        const left = o.dur - o.t,
          go = still() ? 0 : Math.min(1, o.t / 2.5) * Math.min(1, Math.max(0, left) / 1.5);
        it.spinAt = it.t;
        it.fly = go;
        it.spin = (it.spin || 0) + o.dt * 2.6 * go;
      }
      // Facing the way the seat is going.
      return { onToy: true, pose: it.fly > 0.6 ? JOY(o.k) : HAPPY(o.k), flip: Math.sin((it.spin || 0) + o.seat * Math.PI) < 0 };
    },
    balloonride(o) {
      // Up a little way on the tether and down again.
      o.inst.lift = still() ? 2 : Math.round((1 - Math.cos(Math.min(1, o.t / 4) * Math.PI)) * 5 + Math.sin(o.t * 1.8) * 1.5);
      return { onToy: true, pose: o.k % 6 < 4 ? JOY(o.k) : WAVE(o.k), cut: null };
    },
    slide(o) {
      // Up the ladder, a whoosh down the slide, and round to the ladder again.
      const lad = o.art.ladder || [-14, -22],
        foot = o.art.foot || [16, 0],
        T = 3.2,
        ph = (o.t % T) / T;
      if (ph < 0.35) {
        const k = ph / 0.35;
        return { x: lad[0], y: Math.round(lad[1] * k), pose: { b: Math.floor(o.t * 4) % 2 ? 3 : 2, e: 2, m: 1 }, flip: true };
      }
      if (ph < 0.6) {
        const k = (ph - 0.35) / 0.25,
          e = k * k;
        return { x: Math.round(lad[0] + 4 + (foot[0] - lad[0] - 4) * e), y: Math.round(lad[1] + (foot[1] - lad[1]) * e) - 4, pose: JOY(o.k), flip: true };
      }
      const k = (ph - 0.6) / 0.4;
      return { x: Math.round(foot[0] + (lad[0] - foot[0]) * k), y: 2 + Math.round(Math.sin(k * Math.PI) * 3), pose: { b: Math.floor(o.t * 6) % 2, e: 2, m: 1 }, flip: false };
    },
    teacup(o) {
      // Round and round: the Tama turns this way and that and bobs.
      const k = Math.floor(o.t * (still() ? 0 : 4));
      return { x: o.s[0], y: o.s[1] + (k % 2), pose: k % 8 < 6 ? JOY(o.k) : { b: 2, e: 6, m: 1, mark: ['e_sweat', 0] }, flip: k % 2 === 0 };
    },
    kick() {
      return null; // the ball game moves its players itself (see Ball below)
    },
  };

  /* ---------- One field's toys ---------- */
  // env: { fw, ground: () => g (sim.js ground()), layout: () => keys by spot, spots: () => [x, y] by spot }
  function field(env) {
    let sig = '',
      list = [];
    // The toys standing in the field now, each with where it stands and who is using it.
    function sync() {
      const g = env.ground(),
        at = env.layout(),
        spots = g.toys,
        s = at.join(',') + '|' + spots.map((p) => p.join(':')).join(',');
      if (s === sig) return list;
      const old = new Map(list.map((it) => [it.key + '@' + it.spot, it]));
      sig = s;
      list = [];
      at.forEach((key, i) => {
        if (!key) return;
        const two = TSIM.toySize(key) === 2 && spots[i + 1];
        const [x, y] = two ? [Math.round((spots[i][0] + spots[i + 1][0]) / 2), Math.round((spots[i][1] + spots[i + 1][1]) / 2)] : spots[i];
        const keep = old.get(key + '@' + i);
        const it = keep || { key, spot: i, x, y, seats: [], t: 0 };
        Object.assign(it, { x, y, art: artOf(key), play: playOf(key) });
        while (it.seats.length < it.play.seats.length) it.seats.push(null);
        it.seats.length = it.play.seats.length;
        if (it.play.kind === 'kick' && !it.ball) it.ball = { x, y: y - 2, vx: 0, vy: 0, roll: 0 };
        list.push(it);
      });
      // Anyone playing on a toy that has gone stops.
      for (const it of old.values()) if (!list.includes(it)) it.seats.forEach((a) => a && (a.play = null));
      return list;
    }
    const busy = (a) => !!(a.play && a.play.on);
    function stop(a) {
      if (!a.play) return;
      const it = a.play.it,
        i = it.seats.indexOf(a);
      if (i >= 0) it.seats[i] = null;
      const p = a.play;
      a.play = null;
      if (p.on) {
        // Step down just in front of the toy.
        const g = env.ground(),
          gx = it.x + (it.play.seats[p.seat][0] || 0),
          gy = it.y + 4;
        [a.x, a.y] = g.near(gx, gy);
        a.tx = a.x;
        a.ty = a.y;
      }
    }
    // Maybe send a Tama at rest to a toy with room. Returns where it should walk, or null.
    function offer(a, chance = 0.55) {
      const toys = sync().filter((it) => it.seats.some((s) => !s));
      if (!toys.length || Math.random() > chance) return null;
      const weights = toys.map((it) => (TSIM.toySize(it.key) === 2 ? 2 : 1)),
        sum = weights.reduce((n, w) => n + w, 0);
      let r = Math.random() * sum,
        it = toys[0];
      for (let i = 0; i < toys.length; i++) if ((r -= weights[i]) <= 0) ((it = toys[i]), (i = toys.length));
      const seat = it.seats.findIndex((s) => !s),
        g = env.ground(),
        [sx] = it.play.seats[seat],
        door = it.play.door,
        [gx, gy] = g.near(it.x + (door ? door[0] : sx), it.y + 4);
      if (!g.line(a.x, a.y, gx, gy)) return null;
      it.seats[seat] = a;
      const [d0, d1] = it.play.secs;
      a.play = { it, seat, on: false, t: 0, dur: d0 + Math.random() * (d1 - d0), at: [gx, gy] };
      return [gx, gy];
    }
    // A Tama that has walked up to its toy starts playing.
    function arrive(a) {
      if (!a.play || a.play.on) return false;
      if (Math.hypot(a.x - a.play.at[0], a.y - a.play.at[1]) > 3) return false;
      a.play.on = true;
      a.play.t = 0;
      return true;
    }
    // Time passes on every toy and for every Tama on one.
    function update(dt, actors) {
      sync();
      for (const it of list) {
        it.t += dt;
        it.dip = Math.max(0, (it.dip || 0) - dt * 12);
        it.hit = Math.max(0, (it.hit || 0) - dt * 3);
        it.open = false;
        it.lights = false;
        const users = it.seats.filter((a) => a && busy(a)).length;
        const kind = it.play.kind;
        // Toys that move whether or not anyone is on them.
        if (kind === 'ferris') it.angle = (it.angle || 0) + dt * (users ? 0.42 : 0.12) * (still() ? 0 : 1);
        if (kind === 'carousel') it.angle = (it.angle || 0) + dt * (users ? 0.9 : 0) * (still() ? 0 : 1);
        if (kind === 'punch' && it.play.hits === 'bag') {
          // A swinging bag: pushed by punches, pulled back by its chain.
          it.sv = ((it.sv || 0) + (it.kick || 0) * 2 - (it.swing || 0) * dt * 30) * Math.pow(0.3, dt);
          it.kick = 0;
          it.swing = clamp((it.swing || 0) + it.sv * dt, -0.7, 0.7);
        }
        if (kind === 'bat') {
          it.sv = ((it.sv || 0) + (it.kick || 0) * 2 - (it.swing || 0) * dt * 26) * Math.pow(0.4, dt);
          it.kick = 0;
          it.swing = clamp((it.swing || 0) + it.sv * dt + (still() ? 0 : Math.sin(it.t * 1.7) * dt * 0.2), -0.8, 0.8);
        }
        if (!users) {
          // Settle back to rest.
          it.rock = (it.rock || 0) * Math.pow(0.05, dt);
          it.lift = Math.max(0, (it.lift || 0) - dt * 10);
          it.dx = (it.dx || 0) * Math.pow(0.1, dt);
          it.sway = kind === 'hold' || kind === 'sniff' ? Math.sin(it.t * 0.9) * 0.5 * (still() ? 0 : 1) : (it.sway || 0) * Math.pow(0.1, dt);
          it.bloom = Math.max(0, (it.bloom || 0) - dt * 0.05);
          if (kind === 'tire' || kind === 'vine') it.swing = (it.swing || 0) * Math.pow(0.2, dt);
          if (kind === 'build' && it.t > (it.doneAt || 0) + 30) it.stage = 0;
          if (kind === 'banana') it.picked = false;
          if (kind === 'fish') it.catch = -1;
        } else if (kind === 'build' && it.stage >= 4) it.doneAt = it.t;
        if (it.ball) ballStep(it, dt, actors);
      }
      for (const a of actors) {
        if (!a.play || !a.play.on) continue;
        const p = a.play;
        p.t += dt;
        if (p.it.play.kind === 'kick') continue;
        if (p.t >= p.dur) stop(a);
      }
      // How each Tama on a toy looks this moment.
      for (const it of list) it.looks = it.play.kind === 'kick' ? [] : it.seats.map((who, seat) => (who && busy(who) ? lookOf(it, who, seat, dt) : null));
    }
    // The Ball: players run to it and kick it to each other; it rolls, slows and bounces off the field's edge.
    function ballStep(it, dt, actors) {
      const b = it.ball,
        g = env.ground(),
        players = it.seats.filter((a) => a && busy(a));
      const sp = Math.hypot(b.vx, b.vy);
      b.vx *= Math.pow(0.35, dt);
      b.vy *= Math.pow(0.35, dt);
      let nx = b.x + b.vx * dt,
        ny = b.y + b.vy * dt;
      // Stay on the ground and near home.
      if (!g.on(nx, ny) || Math.hypot(nx - it.x, ny - it.y) > 60) {
        b.vx = -b.vx * 0.7;
        b.vy = -b.vy * 0.7;
        nx = b.x;
        ny = b.y;
        if (Math.hypot(nx - it.x, ny - it.y) > 60) ((b.vx += (it.x - nx) * 0.8), (b.vy += (it.y - ny) * 0.8));
      }
      b.x = nx;
      b.y = ny;
      b.roll = (b.roll || 0) + (still() ? 0 : sp * dt * 0.25) * (b.vx >= 0 ? 1 : -1);
      if (!players.length) {
        // Roll home slowly.
        const d = Math.hypot(it.x - b.x, it.y - 2 - b.y);
        if (d > 2 && sp < 4) ((b.x += ((it.x - b.x) / d) * dt * 6), (b.y += ((it.y - 2 - b.y) / d) * dt * 6));
        return;
      }
      for (const a of players) {
        const p = a.play;
        p.t2 = (p.t2 || 0) + dt;
        if (p.kickT > 0) {
          p.kickT -= dt;
          continue;
        }
        if (p.t >= p.dur) continue;
        // Run to the side of the ball away from the other player, then kick it toward them.
        const other = players.find((o) => o !== a);
        const aim = other ? [other.x, other.y] : [it.x + (Math.random() - 0.5) * 80, it.y + (Math.random() - 0.5) * 20];
        const ax = aim[0] - b.x,
          ay = aim[1] - b.y,
          ad = Math.hypot(ax, ay) || 1,
          spot = [b.x - (ax / ad) * 7, b.y - (ay / ad) * 2];
        const dx = spot[0] - a.x,
          dy = spot[1] - a.y,
          d = Math.hypot(dx, dy);
        const ballFast = Math.hypot(b.vx, b.vy) > 14;
        if (d < 3 && !ballFast && !(other && other.play && other.play.kickT > 0)) {
          const power = 40 + Math.random() * 25;
          b.vx = (ax / ad) * power;
          b.vy = (ay / ad) * power * 0.6;
          p.kickT = 0.35;
          p.kicks = (p.kicks || 0) + 1;
          a.dir = ax > 0 ? 1 : -1;
          it.kicked = it.t;
        } else if (d >= 3) {
          const run = Math.min(d, dt * 24);
          const nx2 = a.x + (dx / d) * run,
            ny2 = a.y + (dy / d) * run;
          if (g.on(nx2, ny2)) ((a.x = nx2), (a.y = ny2));
          if (Math.abs(dx) > 0.5) a.dir = dx > 0 ? 1 : -1;
        }
      }
      for (const a of players) if (a.play.t >= a.play.dur && !(a.play.kickT > 0)) stop(a);
    }
    // What to draw: one entry per toy (with its riders), and for the Ball one per player and the ball.
    // drawTama(c, actor, x, y, look): look = { pose, flip, rot, piv, clip, alpha, peek, small: true }
    function drawables(cam, drawTama) {
      const out = [];
      for (const it of sync()) {
        const a = it.art,
          [ax, ay] = anchorOf(a),
          ox = it.x - ax - cam.x,
          oy = it.y - ay - cam.y;
        if (ox > 128 || oy > 128 || ox + a.w < 0 || oy + a.h < -40) continue;
        if (it.play.kind === 'kick') {
          const b = it.ball;
          out.push({
            y: b.y,
            draw: (c) => {
              const bx = Math.round(b.x - 12 - cam.x),
                by = Math.round(b.y - 20 - cam.y);
              const p = painter(c);
              shadow(p, bx + 12, by + 21, 18, 4);
              c.drawImage(frame(it.key, ((Math.round((b.roll || 0) * 1.3) % 8) + 8) % 8, 'back'), bx, by);
            },
          });
          for (const pl of it.seats) {
            if (!pl || !busy(pl)) continue;
            out.push({
              y: pl.y,
              draw: (c) => {
                const k = pl.play.kickT > 0;
                drawTama(c, pl, Math.round(pl.x - cam.x), Math.round(pl.y - cam.y), {
                  pose: k ? { b: 8, e: 2, m: 1 } : { b: Math.floor(it.t * 6) % 2, e: 2, m: 1, mark: (pl.play.kicks || 0) > 1 && Math.floor(it.t * 2) % 4 === 0 ? ['e_note', 0] : null },
                  flip: pl.dir > 0,
                });
              },
            });
          }
          continue;
        }
        out.push({ y: it.y, draw: (c) => drawToy(c, it, ox, oy, drawTama) });
      }
      return out;
    }
    // Everyone stops playing (new ground, or the field's Tamas were set out afresh).
    function clear() {
      for (const it of list) {
        it.seats.forEach((a) => a && (a.play = null));
        it.seats.fill(null);
        it.looks = [];
      }
    }
    // Where Field view should keep a playing Tama in sight. On a Ferris Wheel gondola it follows the Tama round, as
    // the device does (gif_other03.gif); on the Ball it follows the runner; and on toys whose rider moves away from
    // the starting seat (Balance Ball dismount, Log Bridge, Slalom Cones, Jungle Gym, Skateboard) it follows look.x
    // and look.y so the Tama cannot walk past the 128-px screen.
    function where(a) {
      if (!busy(a)) return null;
      const it = a.play.it,
        seat = a.play.seat,
        look = (it.looks || [])[seat],
        art = it.art;
      if (it.play.kind === 'kick') return [Math.round(a.x), Math.round(a.y)];
      if (look && look.gondola !== undefined && art.ferris) {
        const t = (it.angle || 0) + (look.gondola / 4) * TAU,
          [ax, ay] = anchorOf(art);
        return [Math.round(it.x - ax + art.cx + Math.cos(t) * art.R), Math.round(it.y - ay + art.cy + Math.sin(t) * art.R + art.seatY)];
      }
      const [sx, sy] = it.play.seats[seat] || [0, 0],
        lx = look && look.x !== undefined ? look.x : sx,
        ly = look && look.y !== undefined ? look.y : Math.min(0, sy);
      return [it.x + lx, it.y + ly];
    }
    return { sync, offer, arrive, update, stop, busy, clear, drawables, where, get toys() { return sync(); } };
  }

  // How a Tama on a toy looks at this moment: its kind of play, with a hop up onto a raised seat at the start of
  // its turn and a hop down at the end.
  const NO_HOP_ON = ['hide', 'flop', 'potpeek', 'hurdle', 'slalom', 'cross', 'balance', 'ferris', 'carousel', 'slide', 'polespin'];
  function lookOf(it, who, seat, dt) {
    const p = who.play,
      s = it.play.seats[seat],
      o = { inst: it, art: it.art, play: it.play, seat, s, t: p.t, dt, dur: p.dur, n: it.seats.filter((x) => x && x.play && x.play.on).length, k: Math.floor(p.t * 2) + seat, self: who, struck: p.struck };
    let look = KINDS[it.play.kind](o) || { x: 0, y: 0, pose: HAPPY(o.k) };
    p.struck = o.struck;
    const raised = s[1] < -3;
    if (look.x !== undefined && !NO_HOP_ON.includes(it.play.kind)) {
      if (p.t < 0.45 && (raised || Math.abs(look.x - s[0]) > 4)) {
        const [hx, hy] = hop(p.t / 0.45, s[0], 2, look.x, look.y, 10);
        look = Object.assign({}, look, { x: hx, y: hy, cut: null, pose: JOY(o.k) });
      } else if (p.dur - p.t < 0.4 && raised) {
        const [hx, hy] = hop(1 - (p.dur - p.t) / 0.4, look.x, look.y, s[0], 3, 9);
        look = Object.assign({}, look, { x: hx, y: hy, cut: null });
      }
    }
    return look;
  }
  // Draw one toy with whoever is on it.
  function drawToy(c, it, ox, oy, drawTama) {
    const a = it.art,
      [ax, ay] = anchorOf(a),
      key = it.key,
      p0 = painter(c);
    const pack = fieldPackToys.has(key) ? packSprite(drawToy.fw, key) : labPack(key);
    const k = Math.floor((it.t || 0) * 2);
    const riders = [];
    (it.looks || []).forEach((look, seat) => {
      const who = it.seats[seat];
      if (look && who) riders.push({ who, seat, look, gondola: look.gondola, draw: null });
    });
    const tama = (r, fx, fy) => {
      const L = r.look;
      if (L.hide) return;
      c.save();
      if (L.alpha !== undefined) c.globalAlpha = clamp(L.alpha, 0, 1);
      if (L.cut !== undefined && L.cut !== null) {
        // Hidden below the water line or the rim: only what is above it shows.
        const line = Math.round(oy + ay + L.cut);
        c.beginPath();
        c.rect(fx - 24, fy - 48, 48, Math.max(0, line - (fy - 48)));
        c.clip();
      }
      if (L.peek) {
        const [px, py, pw, ph] = L.peek;
        c.beginPath();
        c.rect(ox + ax + px, oy + ay + py, pw, ph);
        c.clip();
      }
      if (L.rot) {
        const [vx, vy] = L.piv || [0, 0];
        c.translate(fx + vx, fy + vy);
        c.rotate(L.rot);
        c.translate(-fx - vx, -fy - vy);
      }
      drawTama(c, r.who, Math.round(fx), Math.round(fy), { pose: L.pose, flip: !!L.flip, lie: L.lie });
      c.restore();
    };
    // The riders that sit at a point the toy chooses (wheel cabins, seats, swings).
    for (const r of riders) {
      r.draw = (fx, fy) => tama(r, ox + fx, oy + fy);
      if (r.look.seat !== undefined) r.seat = r.look.seat;
    }
    // Toy behind.
    if (pack) {
      c.save();
      if (it.rock) {
        c.translate(ox + ax, oy + ay);
        c.rotate(it.rock);
        c.translate(-ox - ax, -oy - ay);
      }
      A.draw(c, pack, 0, Math.round(ox + ax - pack.w / 2), Math.round(oy + ay - pack.h + 8));
      c.restore();
      // A rider that this guide's own picture would carry (a seat, a basket) stands at its place by the toy instead.
      for (const r of riders) {
        if (r.look.x !== undefined) continue;
        const [sx, sy] = it.play.seats[r.seat] || [0, 0];
        tama(r, ox + ax + sx, oy + ay + Math.max(sy, 0) + 2);
      }
    } else {
      const f = frameOf(it);
      c.drawImage(frame(key, f, 'back'), Math.round(ox), Math.round(oy));
      if (a.render) {
        c.save();
        c.translate(Math.round(ox), Math.round(oy));
        // render works in the toy's own picture; a rider is drawn back on the screen's grid.
        const onScreen = (r) => (fx, fy) => {
          c.save();
          c.translate(-Math.round(ox), -Math.round(oy));
          tama(r, Math.round(ox) + fx, Math.round(oy) + fy);
          c.restore();
        };
        a.render(painter(c), it, riders.filter((r) => r.look.onToy || r.look.gondola !== undefined || r.look.seat !== undefined).map((r) => ({ seat: r.seat, gondola: r.gondola, draw: onScreen(r) })));
        c.restore();
      }
    }
    // Riders standing on or by the toy.
    const free = riders.filter((r) => r.look.x !== undefined && !r.look.front).sort((x, y) => x.look.y - y.look.y);
    for (const r of free) tama(r, ox + ax + r.look.x, oy + ay + r.look.y);
    // A reflection in the mirror.
    for (const r of riders) {
      if (!r.look.reflect || !a.mirror) continue;
      const [mx, my, mw, mh] = a.mirror;
      c.save();
      c.beginPath();
      c.ellipse(ox + mx + mw / 2, oy + my + mh / 2, mw / 2 - 1, mh / 2 - 1, 0, 0, TAU);
      c.clip();
      c.globalAlpha = 0.55;
      drawTama(c, r.who, Math.round(ox + mx + mw / 2), Math.round(oy + my + mh + 4), { pose: r.look.pose, flip: !r.look.flip });
      c.restore();
    }
    // Toy in front.
    if (!pack && a.front) c.drawImage(frame(key, frameOf(it), 'front'), Math.round(ox), Math.round(oy));
    if (a.over) {
      c.save();
      c.translate(Math.round(ox), Math.round(oy));
      a.over(painter(c), it);
      c.restore();
    }
    // Riders in front of everything (a wave from the castle balcony).
    for (const r of riders.filter((x) => x.look.front)) tama(r, ox + ax + r.look.x, oy + ay + r.look.y);
    // Small effects: water rings, splashes, hits, notes, a fish on the line.
    for (const r of riders) {
      const L = r.look;
      if (L.x === undefined) continue;
      const fx = ox + ax + L.x,
        fy = oy + ay + L.y;
      if (L.ripple && !L.hide && L.cut !== null && L.cut !== undefined) {
        const wy = Math.round(oy + ay + L.cut);
        p0.r(fx - 9, wy, 18, 1, 'rgba(255,255,255,.85)');
        if (!still() && k % 2) p0.r(fx - 12, wy + 1, 4, 1, 'rgba(255,255,255,.6)').r(fx + 8, wy + 1, 4, 1, 'rgba(255,255,255,.6)');
      }
      if (L.rod) {
        p0.ln(fx + 3, fy - 10, fx + 15, fy - 18, WOOD2);
        p0.ln(fx + 15, fy - 18, fx + 15 + (it.catch >= 0 ? 2 : 0), fy - 2, 'rgba(255,255,255,.8)');
        if (it.catch >= 0) {
          const kk = it.catch / 0.8,
            [qx, qy] = hop(kk, fx + 15, fy - 2, fx + 6, fy - 14, 10);
          p0.ov(qx - 3, qy - 2, 6, 4, SKY2).d(qx + 1, qy - 1, K);
        }
      }
      if (L.holding === 'banana') p0.pg([fx + 6, fy - 12, fx + 9, fy - 12, fx + 8, fy - 6], YEL);
    }
    if (it.splash !== undefined && (it.t - it.splash) < 0.5 && !still()) {
      const e = (it.t - it.splash) / 0.5;
      for (let i = 0; i < 5; i++) p0.d(ox + ax - 14 + i * 7, oy + ay - 12 - Math.sin(e * Math.PI) * (6 + (i % 2) * 4), i % 2 ? W : SKY3);
    }
    if (it.pow && it.t - it.pow.t < 0.18) twinkle(p0, ox + ax, oy + ay + it.pow.y, YEL3);
    if (it.ring !== undefined && it.t - it.ring < 0.5) {
      const e = (it.t - it.ring) / 0.5;
      if (it.play.kind === 'strike') {
        A.draw(c, A.role(drawToy.fw, 'e_note'), Math.floor(e * 4) % 2, Math.round(ox + ax + 2 + e * 6), Math.round(oy - 6 - e * 10));
        if (!still()) p0.ring(ox + ax + 3, oy + ay - 18, Math.round(6 + e * 6), 'rgba(255,255,255,.5)');
      }
    }
    if (it.dust !== undefined && it.t - it.dust < 0.4 && !still()) {
      const e = (it.t - it.dust) / 0.4;
      for (let i = 0; i < 4; i++) p0.d(ox + ax - 6 + i * 4, oy + ay - 10 - e * 6 - (i % 2) * 2, it.key === 'toy_snowman' ? W : SAND2);
    }
    if (it.play.kind === 'build' && it.play.what === 'castle' && (it.stage || 0) > 0) castle(p0, ox + ax, oy + ay - 7, it.stage);
    if (it.lights && !still()) {
      for (let i = 0; i < 2; i++) {
        c.globalAlpha = 0.25;
        p0.pg([ox + 10 + i * 56, oy + 2, ox + 4 + i * 56 + ((k + i) % 2) * 6, oy + 28, ox + 18 + i * 56 + ((k + i) % 2) * 6, oy + 28], YEL3);
        c.globalAlpha = 1;
      }
    }
  }
  // The castle Tamas build in the Sandbox, as far as they have got.
  function castle(p, x, y, st) {
    if (st >= 1) p.oo(x - 9, y - 2, 18, 6, K, SAND2);
    if (st >= 2) p.r(x - 7, y - 8, 14, 7, K).r(x - 6, y - 7, 12, 6, SAND);
    if (st >= 3) p.r(x - 3, y - 14, 6, 7, K).r(x - 2, y - 13, 4, 6, SAND);
    if (st >= 4) p.r(x, y - 19, 1, 6, K).r(x + 1, y - 19, 4, 3, RED);
  }
  // Which cached frame a toy shows now.
  function frameOf(it) {
    const a = it.art,
      t = it.t || 0,
      n = a.n || 1;
    if (n === 1) return 0;
    switch (it.play.kind) {
      case 'bounce':
        return Math.round(clamp(it.dip || 0, 0, 2));
      case 'run':
        return Math.floor(it.spin || 0) % n;
      case 'flop':
        return it.seats.some((s) => s && s.play && s.play.on && s.play.t > 0.8) ? 2 : 0;
      case 'hide':
        return it.open || it.seats.some((s) => s && s.play && s.play.on) ? 1 : 0;
      case 'strike':
        return it.ring !== undefined && t - it.ring < 0.25 ? 1 : 0;
      case 'perform':
        return Math.floor(t * (it.lights ? 4 : 1)) % 2;
      default:
        return still() ? 0 : Math.floor(t * 4) % n;
    }
  }

  /* ---------- For the spot picker and the tests ---------- */
  // A ghost of a toy at a spot (while choosing where to put it).
  function drawGhost(c, key, x, y, alpha = 0.6) {
    const a = artOf(key),
      [ax, ay] = anchorOf(a),
      s = icon(drawToy.fw, key);
    c.save();
    c.globalAlpha = alpha;
    if (s.lite) c.drawImage(s.src, Math.round(x - ax), Math.round(y - ay));
    else if (s.src) A.draw(c, s, 0, Math.round(x - s.w / 2), Math.round(y - s.h + 8));
    c.restore();
  }
  // A sheet of every toy, for checking the pictures by eye: tamaToys.gallery() returns a canvas.
  function gallery(cols = 6) {
    const keys = TSIM.TOYS.map((r) => r[0]),
      cw = 92,
      ch = 84,
      m = A.mk(cols * cw, Math.ceil(keys.length / cols) * ch);
    m.c.fillStyle = '#8fd17a';
    m.c.fillRect(0, 0, m.cv.width, m.cv.height);
    keys.forEach((key, i) => {
      const s = icon('', key);
      m.c.drawImage(s.src, (i % cols) * cw + Math.round((cw - s.w) / 2), Math.floor(i / cols) * ch + ch - s.h - 2);
    });
    return m.cv;
  }

  return {
    ART,
    PLAY,
    KINDS,
    CRAFT,
    SPRAY,
    craftCard,
    icon,
    field,
    drawGhost,
    gallery,
    artOf,
    playOf,
    anchorOf,
    // sim.js tells the toys which sprite pack to use and the frame step.
    set fw(v) {
      drawToy.fw = v;
    },
    set dt(v) {
      drawToy.dt = v;
    },
  };
})();
