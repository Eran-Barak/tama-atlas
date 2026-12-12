'use strict';
// Zoom Arcade: four action games on one pixel screen, opened from the Fun zone.
// The arcade uses the original shell's four zoom levels, with a fan game about each level:
// Space (Biofuel Blast-off), Field (Poop Scoop), Tama (Feed and Grow) and Cell (Germ Guard).
// Everything is drawn in code as original pixel art. No Bandai artwork is used.
// Scores live in arcade.zoom (see arcade.js), so backups and device sync carry them.
// Every name in this file stays inside zoomArcade, apart from the <zoom-pic> tile picture element.

const zoomArcade = (() => {
  /* ---------- Basics: the screen is a 150 x 220 pixel grid, drawn in whole pixels and scaled up ---------- */
  const W = 150,
    H = 220,
    TAU = Math.PI * 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const rint = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  function seeded(seed) {
    let s = seed >>> 0;
    return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  }
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  function mix(a, b, t) {
    const A = hex(a),
      B = hex(b);
    return 'rgb(' + A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',') + ')';
  }
  // The same mix as a '#rrggbb' colour, and a mix of two [r, g, b] colours.
  function mixHex(a, b, t) {
    const B = hex(b);
    return '#' + hex(a).map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('');
  }
  const mixRGB = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  // Ordered dithering, as on old handhelds: a 4 x 4 pattern of thresholds between 0 and 1.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const dith = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  // v from 0 to 1 in n even steps, dithered where the steps meet.
  const steps = (v, n, x, y) => Math.min(n, Math.floor(clamp(v, 0, 1) * n + dith(x, y))) / n;

  /* ---------- Palette ---------- */
  const P = {
    k: '#1b2a33',
    w: '#ffffff',
    c: '#fff3d9',
    y: '#ffd23f',
    o: '#f58a3c',
    r: '#e5484d',
    p: '#f58fb0',
    m: '#b565d9',
    v: '#6b4bc8',
    b: '#3d7dd8',
    s: '#7cc8f2',
    t: '#2aa7a1',
    g: '#57b85a',
    d: '#2f7d4f',
    l: '#b8e36b',
    n: '#8a5a3c',
    e: '#5a3a28',
    a: '#9aa7b0',
    h: '#5f6b75',
    u: '#c9d3d9',
    q: '#26412f',
  };

  /* ---------- Pixel drawing ---------- */
  function mk(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    cv.w = w;
    cv.h = h;
    return { cv, c };
  }
  function R(c, x, y, w, h, col) {
    w = Math.round(w);
    h = Math.round(h);
    if (w <= 0 || h <= 0) return;
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function disc(c, cx, cy, rx, ry, col) {
    if (rx < 0 || ry < 0) return;
    cx = Math.round(cx);
    cy = Math.round(cy);
    const n = Math.round(ry);
    c.fillStyle = col;
    for (let j = -n; j <= n; j++) {
      const t = j / (ry + 0.5),
        hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
      c.fillRect(cx - hw, cy + j, hw * 2 + 1, 1);
    }
  }
  function blob(c, cx, cy, rx, ry, fill, edge = P.k) {
    disc(c, cx, cy, rx + 1, ry + 1, edge);
    disc(c, cx, cy, rx, ry, fill);
  }
  // clip: scan only the part on the screen (for long shapes drawn with no transform in place).
  function tri(c, x0, y0, x1, y1, x2, y2, col, clip) {
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (!area) return;
    let minX = Math.floor(Math.min(x0, x1, x2)),
      maxX = Math.ceil(Math.max(x0, x1, x2));
    let minY = Math.floor(Math.min(y0, y1, y2)),
      maxY = Math.ceil(Math.max(y0, y1, y2));
    if (clip) {
      minX = Math.max(minX, 0);
      minY = Math.max(minY, 0);
      maxX = Math.min(maxX, c.canvas.width - 1);
      maxY = Math.min(maxY, c.canvas.height - 1);
    }
    c.fillStyle = col;
    for (let y = minY; y <= maxY; y++) {
      let run = -1;
      for (let x = minX; x <= maxX + 1; x++) {
        let inside = false;
        if (x <= maxX) {
          const px = x + 0.5,
            py = y + 0.5;
          const a = ((x1 - px) * (y2 - py) - (x2 - px) * (y1 - py)) / area;
          const b = ((x2 - px) * (y0 - py) - (x0 - px) * (y2 - py)) / area;
          inside = a >= -0.02 && b >= -0.02 && 1 - a - b >= -0.02;
        }
        if (inside && run < 0) run = x;
        if (!inside && run >= 0) {
          c.fillRect(run, y, x - run, 1);
          run = -1;
        }
      }
    }
  }
  function triO(c, x0, y0, x1, y1, x2, y2, fill, edge = P.k) {
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      tri(c, x0 + dx, y0 + dy, x1 + dx, y1 + dy, x2 + dx, y2 + dy, edge);
    tri(c, x0, y0, x1, y1, x2, y2, fill);
  }
  function line(c, x0, y0, x1, y1, col) {
    x0 = Math.round(x0);
    y0 = Math.round(y0);
    x1 = Math.round(x1);
    y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0),
      sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    c.fillStyle = col;
    for (let i = 0; i < 400; i++) {
      c.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
  }
  function dots(c, cx, cy, r, col, n = 36, off = 0) {
    c.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const a = off + (i * TAU) / n;
      c.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1);
    }
  }

  /* ---------- Sprites from text ---------- */
  function sprite(rows, pal) {
    const h = rows.length,
      w = rows[0].length,
      m = mk(w, h);
    rows.forEach((row, y) => {
      if (row.length !== w) throw new Error('Sprite row is ' + row.length + ' wide, expected ' + w + ': "' + row + '"');
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.') continue;
        const col = (pal && pal[ch]) || P[ch];
        if (!col) throw new Error('Sprite uses unknown colour "' + ch + '"');
        m.c.fillStyle = col;
        m.c.fillRect(x, y, 1, 1);
      }
    });
    return m.cv;
  }
  // Draw a sprite centred on (x, y).
  function spr(c, s, x, y, o) {
    const sc = (o && o.scale) || 1,
      w = s.w * sc,
      h = s.h * sc;
    if (o && o.alpha !== undefined) c.globalAlpha = o.alpha;
    if (o && o.flip) {
      c.save();
      c.translate(Math.round(x + w / 2), Math.round(y - h / 2));
      c.scale(-1, 1);
      c.drawImage(s, 0, 0, w, h);
      c.restore();
    } else c.drawImage(s, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    if (o && o.alpha !== undefined) c.globalAlpha = 1;
  }

  // The arcade uses the original-shell collection for its Land ingredients and seven destinations.
  // Check for a previous import when the sheet opens, keeping a first visit free of simulator downloads.
  let localArt = null;
  async function useStoredArt(el) {
    try {
      if (!window.indexedDB) return;
      if (typeof simArt === 'undefined' && indexedDB.databases &&
          !(await indexedDB.databases()).some((db) => db.name === 'tama-atlas-sprites')) return;
      await simHub.loadArt();
      if (root !== el) return;
      const select = () => { localArt = simArt.has('water') ? simArt : null; };
      select();
      offs.push(simArt.onChange(select));
    } catch {
      // Storage may be unavailable in a private browsing session. The arcade draws all of its own cues.
    }
  }
  // Scale one frame to the size of its arcade cue. Missing and pending sheets keep their original cue.
  function packPicture(c, s, frame, x, y, size) {
    if (!s?.src || s.lite) return false;
    const f = frame % s.n, w = Math.round(size * s.w / Math.max(s.w, s.h)), h = Math.round(size * s.h / Math.max(s.w, s.h));
    c.drawImage(s.src, (f % s.cols) * s.w, Math.floor(f / s.cols) * s.h, s.w, s.h,
      Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    return true;
  }

  /* ---------- 5 x 7 pixel font ---------- */
  const GLYPHS = {
    A: '.###. #...# #...# ##### #...# #...# #...#',
    B: '####. #...# #...# ####. #...# #...# ####.',
    C: '.###. #...# #.... #.... #.... #...# .###.',
    D: '####. #...# #...# #...# #...# #...# ####.',
    E: '##### #.... #.... ####. #.... #.... #####',
    F: '##### #.... #.... ####. #.... #.... #....',
    G: '.###. #...# #.... #.### #...# #...# .####',
    H: '#...# #...# #...# ##### #...# #...# #...#',
    I: '### .#. .#. .#. .#. .#. ###',
    J: '..### ...#. ...#. ...#. ...#. #..#. .##..',
    K: '#...# #..#. #.#.. ##... #.#.. #..#. #...#',
    L: '#.... #.... #.... #.... #.... #.... #####',
    M: '#...# ##.## #.#.# #.#.# #...# #...# #...#',
    N: '#...# ##..# #.#.# #..## #...# #...# #...#',
    O: '.###. #...# #...# #...# #...# #...# .###.',
    P: '####. #...# #...# ####. #.... #.... #....',
    Q: '.###. #...# #...# #...# #.#.# #..#. .##.#',
    R: '####. #...# #...# ####. #.#.. #..#. #...#',
    S: '.#### #.... #.... .###. ....# ....# ####.',
    T: '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..',
    U: '#...# #...# #...# #...# #...# #...# .###.',
    V: '#...# #...# #...# #...# #...# .#.#. ..#..',
    W: '#...# #...# #...# #.#.# #.#.# ##.## #...#',
    X: '#...# #...# .#.#. ..#.. .#.#. #...# #...#',
    Y: '#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..',
    Z: '##### ....# ...#. ..#.. .#... #.... #####',
    0: '.###. #...# #..## #.#.# ##..# #...# .###.',
    1: '..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.',
    2: '.###. #...# ....# ...#. ..#.. .#... #####',
    3: '####. ....# ....# .###. ....# ....# ####.',
    4: '...#. ..##. .#.#. #..#. ##### ...#. ...#.',
    5: '##### #.... ####. ....# ....# #...# .###.',
    6: '..##. .#... #.... ####. #...# #...# .###.',
    7: '##### ....# ...#. ..#.. .#... .#... .#...',
    8: '.###. #...# #...# .###. #...# #...# .###.',
    9: '.###. #...# #...# .#### ....# ...#. .##..',
    ' ': '... ... ... ... ... ... ...',
    '!': '# # # # # . #',
    '?': '.###. #...# ....# ...#. ..#.. ..... ..#..',
    '.': '. . . . . . #',
    ',': '.. .. .. .. .. .# #.',
    ':': '. . # . # . .',
    '-': '... ... ... ### ... ... ...',
    '+': '... ... .#. ### .#. ... ...',
    '/': '....# ....# ...#. ..#.. .#... #.... #....',
    "'": '# # . . . . .',
  };
  const FONT = {};
  for (const ch in GLYPHS) {
    const rows = GLYPHS[ch].split(' ');
    if (rows.length !== 7 || rows.some((r) => r.length !== rows[0].length)) throw new Error('Bad glyph "' + ch + '"');
    rows.w = rows[0].length;
    FONT[ch] = rows;
  }
  function textW(str, sc = 1) {
    let w = 0;
    for (const ch of String(str).toUpperCase()) w += ((FONT[ch] || FONT['?']).w + 1) * sc;
    return Math.max(0, w - sc);
  }
  // o: { scale, align: 'center'|'right', outline: colour, shadow: colour }
  function text(c, str, x, y, col = '#fff', o = {}) {
    str = String(str).toUpperCase();
    const sc = o.scale || 1,
      w = textW(str, sc);
    if (o.align === 'center') x -= w / 2;
    else if (o.align === 'right') x -= w;
    x = Math.round(x);
    y = Math.round(y);
    const pass = (dx, dy, colour) => {
      c.fillStyle = colour;
      let cx = x + dx;
      for (const ch of str) {
        const gl = FONT[ch] || FONT['?'];
        for (let r = 0; r < 7; r++) for (let i = 0; i < gl.w; i++) if (gl[r][i] === '#') c.fillRect(cx + i * sc, y + dy + r * sc, sc, sc);
        cx += (gl.w + 1) * sc;
      }
    };
    if (o.shadow) pass(0, sc, o.shadow);
    if (o.outline)
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        pass(dx, dy, o.outline);
    pass(0, 0, col);
    return w;
  }

  /* ---------- Hand-drawn sprites (original art; one letter is one pixel, coloured from the palette P) ---------- */
  // prettier-ignore
  const POOP = [
    '.....kk.....',
    '....knnk....',
    '....knnnk...',
    '...knnnnnk..',
    '...keeeenk..',
    '..knnwnnnnk.',
    '..knnnnnnnk.',
    '.kneeeeeennk',
    'knnwnnnnnnnk',
    'knnnnnnnnnnk',
    '.kkkkkkkkkk.'];
  // prettier-ignore
  const STAR = [
    '...k...',
    '..kyk..',
    'kkyyykk',
    'kyyyyyk',
    '.kyyyk.',
    'kyykyyk',
    'kkk.kkk'];
  // prettier-ignore
  const HEART = [
    '.kk.kk.',
    'krrkrrk',
    'krrrrrk',
    '.krrrk.',
    '..krk..',
    '...k...'];

  // Sprites, asteroids and planet pictures are built the first time they are needed (see wake() below).
  const S = {},
    ROCKS = {},
    DEST = [];
  function buildSprites() {
    // prettier-ignore
    Object.assign(S, {
      // Golden-brown, as the device's poop is in Bandai's pictures of cleaning and the biofuel tank.
      poop: sprite(POOP, { n: '#e2a634', e: '#b0711a', w: '#ffe9a0' }),
      poopDark: sprite(POOP, { n: '#7a6232', e: '#4d3c1c', w: '#9a8048' }),
      star: sprite(STAR),
      starOff: sprite(STAR, { y: '#566b78' }),
      heart: sprite(HEART),
      heartOff: sprite(HEART, { r: '#566b78' }),
      meat: sprite([
        '...........kk.',
        '..........kwwk',
        '....kkkkkkwwk.',
        '..kkaaaaaakk..',
        '.kabbaaaaaak..',
        '.kabaaaaaaak..',
        'kaaaaaaaaaack.',
        'kaaaaaaaaack..',
        '.kaaaaaacck...',
        'kwkccccckk....',
        'kwwkkkkk......',
        '.kk...........'], { a: '#cf5a3f', b: '#f08a66', c: '#96392a' }),
      carrot: sprite([
        '..g...g....',
        '..gg.gg.g..',
        '...gdgdgg..',
        '....gdgd...',
        '...kkggkk..',
        '..kooooook.',
        '..koyooook.',
        '..kooooook.',
        '...koooyk..',
        '...kooook..',
        '....koook..',
        '....kook...',
        '.....kok...',
        '......k....']),
      bug: sprite([
        '.........k.k.',
        '.kk..kk..kkk.',
        'kllkkllkklllk',
        'klllllllllklk',
        'kdlldlldllllk',
        '.kkkkkkkkkkk.',
        '.k..k..k..k..']),
      worm: sprite([
        '...........kk.',
        '.........kkuuk',
        '.kk.....kuuuuk',
        'kuuukk.kuuukk.',
        '.kuuuukuuuk...',
        '..kkuuuuuk....',
        '....kkkkk.....'], { u: '#efaa7e' }),
      apple: sprite([
        '......k.ggg.',
        '......kggg..',
        '..kkkkkkkk..',
        '.krrrkkrrrk.',
        'krwwrrrrrrrk',
        'krwrrrrrrrrk',
        'krrrrrrrrrrk',
        '.krrrrrrrrk.',
        '..krrrkrrk..',
        '...kkk.kk...']),
      // The guide's own Tama rides in the porthole.
      rocket: sprite([
        '..kkk................',
        '.krrrkkkkkkkkkkkk....',
        '..krrkwwwwwwwwwwwrk..',
        '...kkwwwwkkkkkwwwrrk.',
        '.kakwwwwkccccckwrrrk.',
        'kaakwwwwkckckckwrrrrk',
        '.kakwwwwkpcccpkwrrrk.',
        '...kkwwwwkkkkkwwwrrk.',
        '..krrkwwwwwwwwwwwrk..',
        '.krrrkkkkkkkkkkkk....',
        '..kkk................']),
      drop: sprite([
        '....k....',
        '...klk...',
        '..kllgk..',
        '..klggk..',
        '.klggggk.',
        '.kwgggdk.',
        '.kwgggdk.',
        '.kggggdk.',
        '..kgddk..',
        '...kkk...']),
      rice: sprite([
        '....kkk....',
        '...kwwwk...',
        '..kwwwwwk..',
        '..kwwwwwk..',
        '.kwwwwwwwk.',
        '.kwwwwwwwk.',
        'kwwwqqqwwwk',
        'kwwwqqqwwwk',
        'kwwwqqqwwwk',
        '.kkkkkkkkk.']),
      egg: sprite([
        '...kkk...',
        '..kyyyk..',
        '.kywyyyk.',
        '.kyyyyyk.',
        'kyyyyyyyk',
        'kyyoyyyyk',
        'kyyyyyoyk',
        'kyyyyyyyk',
        '.kyyyyyk.',
        '..kyyyk..',
        '...kkk...']),
      swirl: sprite([
        '..hhhhh..',
        '.h.....h.',
        'h..hhh..h',
        'h.h...h.h',
        'h.h.h.h.h',
        'h.h.hh..h',
        'h.h....h.',
        '.h.hhhh..',
        '..h......']),
      hand: sprite([
        '...kk......',
        '..kwwk.....',
        '..kwwk.....',
        '..kwwk.....',
        '..kwwkkk...',
        '..kwwkwwkk.',
        'kkkwwkwwkwk',
        'kwkwwwwwwwk',
        'kwwwwwwwwwk',
        '.kwwwwwwwwk',
        '.kwwwwwwwk.',
        '..kwwwwwwk.',
        '..kkkkkkk..']),
      // level badges
      icon: [
        sprite([
          '..kkkkk..',
          '.kssgssk.',
          'ksgggsssk',
          'ksggssssk',
          'kssssggsk',
          'ksssgggsk',
          'kssssgssk',
          '.kssssgk.',
          '..kkkkk..'], { s: '#4a96e2' }),
        sprite([
          '......yy.',
          '......yy.',
          '.........',
          '...gg....',
          '..gggg...',
          '.gggggg.d',
          'gggggggdd',
          'ggggggddd',
          'ggggggddd']),
        sprite([
          '..kkkkk..',
          '.kccccck.',
          'kccccccck',
          'kckccckck',
          'kccccccck',
          'kpcckccpk',
          'kccccccck',
          '.kccccck.',
          '..kkkkk..']),
        // the cell level: a pink cell on the soft blue of the device's cell view
        sprite([
          '..kkkkk..',
          '.ksssssk.',
          'ksspppsvk',
          'kspppppsk',
          'kspppppsk',
          'kspppppsk',
          'ksspppssk',
          '.kvssssk.',
          '..kkkkk..'], { s: '#8fd0ec', p: '#ff9fb5', v: '#6d76d4' })
      ],
      // travel-planet symbols: donut, hot spring, burger, paint, throwing star, leaf, music note
      glyph: [
        sprite(['..wwwww..', '.wywwwsw.', 'www...www', 'wsw...wyw', '.wwwwwww.', '..wwwww..']),
        sprite(['.w..w..w.', 'w..w..w..', '.w..w..w.', 'w..w..w..', '.........', 'w.......w', '.wwwwwww.']),
        sprite(['.ooooo.', 'ooooooo', 'ggggggg', 'eeeeeee', 'ooooooo', '.ooooo.'], { o: '#f6c98a', e: '#8a4a2c' }),
        sprite(['rr...bb', 'rr...bb', '.......', '..yy...', '..yy...', '.....gg', '.....gg']),
        sprite(['...w...', '..www..', '.wwwww.', 'www.www', '.wwwww.', '..www..', '...w...']),
        sprite(['.....ww', '...wwww', '..wwww.', '.wwwww.', '.wwww..', 'ww.w...', 'w......']),
        sprite(['..wwwww', '..w...w', '..w...w', '..w...w', '.ww..ww', 'www.www', '.w...w.'])
      ],
      // bonus things: a golden poop and fuel drop, a magnet, a shield, a water drop (the flush) and a vitamin
      poopGold: sprite(POOP, { n: '#fff27a', e: '#f2b62e', w: '#ffffff' }),
      dropGold: sprite(['...k...', '..kyk..', '..kyk..', '.kyyyk.', 'kyywyyk', 'kyyyyyk', 'kyyyyyk', '.kkkkk.']),
      magnet: sprite(['kkk.kkk', 'kwk.kwk', 'kwk.kwk', 'krk.krk', 'krk.krk', 'krrkrrk', '.krrrk.', '..kkk..']),
      shield: sprite(['.kkkkkkk.', 'kssssssbk', 'kswsssbbk', 'kssssbbbk', 'ksssbbbbk', '.kssbbbk.', '..ksbbk..', '...kbk...', '....k....']),
      broom: sprite(['....kk....', '...kssk...', '..ksssk...', '..kswssk..', '.kswsssbk.', '.kssssbbk.', 'kssssbbbbk', 'ksssbbbbbk', '.ksbbbbbk.', '..kkkkkk..']),
      gift: sprite(['.ky.yk.', 'kkkykkk', 'kppyppk', 'kyyyyyk', 'kppyppk', 'kppyppk', 'kkkkkkk']),
      vitamin: sprite(['..kkkkkk..', '.krrrwwwk.', 'krwrrwwwwk', 'krrrrwwwwk', 'krrrrwwwwk', '.krrrwwwk.', '..kkkkkk..'])
    });
  }

  // The rocket keeps its shape whichever way it moves. From December 8 to 11 the hull was sheared one pixel column at
  // a time as it climbed or sank, which bent the porthole and fins into steps, and a see-through orange glow and ring
  // of dots smudged the navy round its tail; the owner asked for the ship not to change form (December 11). It is
  // drawn whole and level in solid pixels, the flame burns straight back from the nozzle (2 pixels longer once the
  // rocket is fast), and the exhaust puffs left behind show which way it is going.
  function flightRocket(c, x, y, thrust, t, fast) {
    const nozzle = x - 10;
    if (thrust) {
      const pulse = reduced ? 0 : Math.sin(t * 23),
        flame = 8 + Math.round(pulse * 2) + (fast ? 2 : 0);
      tri(c, nozzle, y - 3, nozzle, y + 3, nozzle - flame - 2, y, '#e95f42');
      tri(c, nozzle, y - 2, nozzle, y + 2, nozzle - flame, y, '#ffc654');
      line(c, nozzle - 1, y, nozzle - flame + 2, y, '#fff6d8');
      R(c, nozzle - 2, y, 2, 1, '#ffffff');
    }
    spr(c, S.rocket, x, y);
  }

  /* ---------- Creatures (original designs, drawn from parts so they can grow) ---------- */
  const KIND = {
    baby: { body: '#fff3d9', shade: '#f1d5a0' },
    cat: { body: '#ffc98a', shade: '#ee9c58' },
    rabbit: { body: '#ffe4f0', shade: '#f3b0cc' },
    lizard: { body: '#aee37f', shade: '#70bd57' },
  };
  // (x, y) is where the feet touch the ground.
  // o: { r, type, grow 0..1, t, face, squash, look, step, pop, ph }
  function drawTama(c, x, y, o = {}) {
    const type = o.type || 'baby',
      gw = type === 'baby' ? 0 : clamp(o.grow === undefined ? 1 : o.grow, 0, 1),
      t = o.t || 0;
    const face = o.face || 'happy',
      K = P.k,
      pink = '#f58fb0';
    const k = Math.min(1, gw * 1.5);
    let body = gw ? mix(KIND.baby.body, KIND[type].body, k) : KIND.baby.body;
    let shade = gw ? mix(KIND.baby.shade, KIND[type].shade, k) : KIND.baby.shade;
    if (face === 'sick') {
      body = '#cfe0a6';
      shade = '#a9c47e';
    }
    const r = (o.r || 8) * (o.pop ? 1 - o.pop * 0.6 : 1),
      sq = o.squash || 0;
    const rx = Math.max(2, Math.round(r * (1 + sq))),
      ry = Math.max(2, Math.round(r * 0.9 * (1 - sq)));
    x = Math.round(x);
    y = Math.round(y);
    const cy = y - ry - 1,
      mid = r >= 6,
      big = r >= 9;

    // traits that sit behind the body
    if (type === 'rabbit' && gw > 0) {
      const len = r * (0.4 + 1.05 * gw),
        ew = Math.max(1, r * 0.2),
        ex = Math.max(2, Math.round(rx * 0.45)),
        base = cy - ry * 0.55;
      for (const s of [-1, 1]) {
        const earY = base - len / 2 + (o.step && !reduced ? Math.round(Math.sin(t * 7 + s) * 0.9) : 0);
        blob(c, x + s * ex, earY, ew, len / 2, body);
        if (mid && len > 5) disc(c, x + s * ex, earY - 1, Math.max(0, ew - 1.3), Math.max(0, len / 2 - 3), pink);
      }
      if (gw > 0.34) blob(c, x + rx, cy + ry * 0.5, Math.max(1, r * 0.16), Math.max(1, r * 0.16), '#ffffff');
    }
    if (type === 'cat' && gw > 0) {
      const eh = r * (0.3 + 0.6 * gw),
        ew = r * 0.66,
        ex = rx * 0.56,
        by = cy - ry * 0.5;
      for (const s of [-1, 1]) {
        const x0 = x + s * (ex - ew / 2),
          x1 = x + s * (ex + ew / 2),
          xt = x + s * (ex + ew * 0.2),
          yt = by - eh;
        triO(c, x0, by, x1, by, xt, yt, body);
        if (mid && eh > 4) tri(c, lerp(x0, xt, 0.45), by - eh * 0.2, lerp(x1, xt, 0.45), by - eh * 0.2, xt, yt + eh * 0.35, pink);
      }
      if (gw > 0.34) {
        // tail: one smooth curve of overlapping dots, outline first so the dots read as a single shape
        const tr = Math.max(1, r * 0.14),
          x0 = x + rx - 1,
          y0 = cy + ry * 0.55,
          x1 = x + rx + tr * 3.2,
          y1 = cy + ry * 0.6,
          x2 = x + rx + tr * 3,
          y2 = cy - ry * (0.1 + 0.5 * gw) + (reduced ? 0 : Math.sin(t * 3.5) * r * 0.13);
        const pts = [];
        for (let i = 0; i <= 7; i++) {
          const u = i / 7,
            v = 1 - u;
          pts.push([v * v * x0 + 2 * v * u * x1 + u * u * x2, v * v * y0 + 2 * v * u * y1 + u * u * y2]);
        }
        for (const [px, py] of pts) disc(c, px, py, tr + 1, tr + 1, K);
        for (const [px, py] of pts) disc(c, px, py, tr, tr, body);
        disc(c, x2, y2, tr, tr, shade);
      }
    }
    if (type === 'lizard' && gw > 0) {
      const tl = r * (0.5 + 0.9 * gw);
      triO(c, x + rx * 0.45, cy + ry * 0.15, x + rx * 0.45, cy + ry * 0.95, x + rx + tl, cy + ry * 0.9, body);
      const sh = r * (0.22 + 0.45 * gw),
        sw = Math.max(1.5, r * 0.22);
      for (let i = -1; i <= 1; i++) {
        const px = x + i * rx * 0.5,
          py = cy - ry * Math.sqrt(1 - i * 0.5 * (i * 0.5));
        triO(c, px - sw, py + 2, px + sw, py + 2, px, py - sh, '#f58a3c');
      }
    }

    // body
    blob(c, x, cy, rx, ry, body);
    disc(c, x, cy + ry * 0.64, rx * 0.7, ry * 0.25, shade);
    if (big) {
      R(c, x - rx * 0.48, cy - ry * 0.65, Math.max(2, rx * 0.35), 1, '#fff5e6');
      R(c, x - rx * 0.68, cy - ry * 0.49, 2, 1, '#fff5e6');
    }

    // feet
    const fw = Math.max(3, Math.round(r * 0.3)),
      fh = Math.max(2, Math.round(r * 0.12)),
      fo = Math.max(2, Math.round(rx * 0.45));
    const st = o.step ? Math.floor(t * 8) % 2 : -1;
    R(c, x - fo - Math.floor(fw / 2), y - (st === 0 ? 1 : 0), fw, fh, K);
    R(c, x + fo - Math.floor(fw / 2), y - (st === 1 ? 1 : 0), fw, fh, K);

    // face
    const look = Math.round((o.look || 0) * Math.max(1, r * 0.12));
    const ex = Math.max(2, Math.round(rx * 0.42)),
      ew = big ? Math.round(r * 0.2) : 1,
      eh = big ? Math.round(r * 0.3) : mid ? 2 : 1;
    const ey = cy - Math.round(ry * 0.18);
    const blink = face === 'sleep' || face === 'eat' || (t + (o.ph || 0)) % 3.3 < 0.13;
    for (const s of [-1, 1]) {
      const ax = x + s * ex + look - (s < 0 ? ew - 1 : 0);
      if (face === 'cheer') {
        // Eyes squeezed shut in delight, > <, as the device's Tamas cheer.
        const h = Math.max(3, eh + (eh % 2 ? 0 : 1)),
          w = Math.max(2, Math.round(h * 0.6)),
          th = big ? 2 : 1,
          x0 = Math.round(ax + (ew - 1) / 2 - (w - 1) / 2);
        for (let j = 0; j < h; j++) {
          const d = Math.round((1 - Math.abs((2 * j) / (h - 1) - 1)) * (w - th));
          R(c, s < 0 ? x0 + d : x0 + w - th - d, ey - Math.floor((h - eh) / 2) + j, th, 1, K);
        }
      } else if (face === 'yawn') {
        // Shut, as in a big yawn: a short dip.
        const w = Math.max(3, ew + 2),
          x0 = Math.round(ax + (ew - 1) / 2 - (w - 1) / 2),
          yy = ey + Math.floor(eh / 2);
        R(c, x0, yy - 1, 1, 1, K);
        R(c, x0 + 1, yy, w - 2, 1, K);
        R(c, x0 + w - 1, yy - 1, 1, 1, K);
      } else if (face === 'sad' || face === 'sick') {
        R(c, ax - (s < 0 ? 1 : 0), ey + eh - 1, ew + 1, Math.max(1, Math.round(eh * 0.34)), K);
      } else if (blink) {
        R(c, ax - (s < 0 ? 1 : 0), ey + Math.floor(eh / 2), ew + 1, Math.max(1, Math.round(eh * 0.3)), K);
      } else {
        const g2 = face === 'wow' ? 1 : 0;
        R(c, ax - (s < 0 ? g2 : 0), ey - g2, ew + g2, eh + g2, K);
        if (big) R(c, ax, ey, Math.max(1, Math.round(ew * 0.45)), Math.max(1, Math.round(ew * 0.45)), '#ffffff');
      }
      if (mid) {
        // Cheeks puff out while it chews.
        const puff = face === 'chew' ? 1 : 0,
          cw = Math.max(1, Math.round(r * 0.2)) + puff;
        R(c, x + s * (ex + ew + 1) - (s < 0 ? cw - 1 : 0) + look, ey + eh - puff, cw, Math.max(1, Math.round(r * 0.1)) + puff, pink);
      }
    }
    if (face === 'sad' && big) R(c, x - ex + look, ey + eh + 1, 1, Math.max(1, Math.round(r * 0.12)), '#5aa9e6');
    const mx = x + look,
      my = ey + eh + Math.max(1, Math.round(r * 0.12)),
      hw = Math.max(1, Math.round(r * 0.1));
    if (face === 'bite' || face === 'yawn') {
      // A mouth opened wide: for a bite, as on the device's feeding screen, or bigger still for a yawn.
      const k = face === 'yawn' ? 1.45 : 1,
        mrx = Math.max(1, Math.round(r * 0.17 * k)),
        mry = Math.max(1, Math.round(r * 0.21 * k));
      disc(c, mx, my + mry - 1, mrx, mry, K);
      if (r >= 10) disc(c, mx, my + mry * 2 - 2, Math.max(1, mrx - 2), 1, '#e5484d');
    } else if (face === 'chew') {
      // Munching: a small wavy mouth that changes with each chew.
      const up = Math.floor(t * 9) % 2;
      for (let i = -hw; i <= hw; i++) R(c, mx + i, my + ((i + hw + up) % 2), 1, 1, K);
    } else if (face === 'cheer') {
      R(c, mx - hw, my, hw * 2 + 1, hw + 2, K);
      if (r >= 10) R(c, mx - hw + 1, my + hw, hw * 2 - 1, 1, '#e5484d');
    } else if (face === 'eat' || face === 'wow') {
      R(c, mx - hw, my, hw * 2 + 1, hw + 1, K);
      if (r >= 14) R(c, mx - hw + 1, my + 1, hw * 2 - 1, hw - 1, '#e5484d');
    } else if (face === 'sad' || face === 'sick') {
      if (mid) {
        R(c, mx - hw, my + 1, 1, 1, K);
        R(c, mx + hw, my + 1, 1, 1, K);
        R(c, mx - hw + 1, my, hw * 2 - 1, 1, K);
      } else R(c, mx, my, 1, 1, K);
    } else if (mid) {
      R(c, mx - hw, my, 1, 1, K);
      R(c, mx + hw, my, 1, 1, K);
      R(c, mx - hw + 1, my + 1, hw * 2 - 1, 1, K);
    } else R(c, mx, my, 1, 1, K);

    // traits that sit in front
    if (type === 'cat' && gw > 0.6 && mid) {
      const wl = Math.max(2, Math.round(r * 0.3));
      for (const s of [-1, 1]) for (const dy of [1, 3]) R(c, s < 0 ? x - rx - wl - 1 : x + rx + 2, ey + eh + dy - 1, wl, 1, K);
    }
    if (type === 'lizard' && gw > 0.5 && face === 'happy' && (t + (o.ph || 0)) % 2.6 < 0.3) R(c, mx, my + 2, 1, Math.max(2, Math.round(r * 0.3)), '#e5484d');
  }

  /* ---------- Small living things and props ---------- */
  // A germ: a dark navy spiky ball with angry yellow eyes, coloured like the germs in Bandai's capture of an illness
  // (gif_care08.gif, Paradise how-to page). The drawing is this site's own.
  // hit: knocked away, it squints, > <, as the germs do in Bandai's capture of an illness being treated.
  function drawGerm(c, x, y, t, r = 4, hit) {
    const dark = '#121a3d',
      body = '#2e4282';
    for (let i = 0; i < 8; i++) {
      const a = t * 2.2 + (i * TAU) / 8,
        ca = Math.cos(a),
        sa = Math.sin(a);
      tri(c, x + ca * (r - 1) - sa * 2, y + sa * (r - 1) + ca * 2, x + ca * (r - 1) + sa * 2, y + sa * (r - 1) - ca * 2, x + ca * (r + 4.2), y + sa * (r + 4.2), dark);
    }
    blob(c, x, y, r, r, body, dark);
    disc(c, x - r * 0.3, y - r * 0.4, r * 0.35, r * 0.2, '#4a62a8');
    x = Math.round(x);
    y = Math.round(y);
    if (hit) {
      for (const s of [-1, 1]) {
        R(c, x + s * 3, y - 2, 1, 1, '#ffe34d');
        R(c, x + s * 2, y - 1, 1, 1, '#ffe34d');
        R(c, x + s * 3, y, 1, 1, '#ffe34d');
      }
      R(c, x - 1, y + 2, 1, 1, '#ffe34d');
      R(c, x, y + 3, 1, 1, '#ffe34d');
      R(c, x + 1, y + 2, 1, 1, '#ffe34d');
      return;
    }
    R(c, x - 3, y - 2, 2, 1, dark);
    R(c, x + 2, y - 2, 2, 1, dark); // angry brows
    R(c, x - 2, y - 1, 1, 2, '#ffe34d');
    R(c, x + 2, y - 1, 1, 2, '#ffe34d');
    R(c, x - 1, y + 2, 3, 1, '#ffe34d');
  }
  function drawSun(c, x, y, t, sad) {
    const edge = '#d98a1c';
    for (let i = 0; i < 8; i++) {
      const a = t * 0.8 + (i * TAU) / 8,
        rr = 7 + (i % 2);
      R(c, x + Math.cos(a) * rr - 0.5, y + Math.sin(a) * rr - 0.5, 2, 2, '#ffd23f');
    }
    blob(c, x, y, 4, 4, '#ffe066', edge);
    x = Math.round(x);
    y = Math.round(y);
    R(c, x - 2, y - 1, 1, 2, P.k);
    R(c, x + 2, y - 1, 1, 2, P.k);
    if (sad) R(c, x - 1, y + 2, 3, 1, P.k);
    else {
      R(c, x - 1, y + 2, 1, 1, P.k);
      R(c, x + 1, y + 2, 1, 1, P.k);
      R(c, x, y + 3, 1, 1, P.k);
    }
  }
  function drawCore(c, x, y, r, mood, t) {
    const beat = Math.sin(t * 5) > 0.7 ? 1 : 0,
      rr = r + beat;
    // The device's cell has a paler pink ring round it.
    disc(c, x, y, rr + 3, rr + 3, mood === 'hurt' ? '#ffb3bf' : '#ffd0de');
    blob(c, x, y, rr, rr, mood === 'hurt' ? '#ff6f7d' : '#ff9fb5', '#a8385a');
    disc(c, x - rr * 0.3, y - rr * 0.35, rr * 0.35, rr * 0.25, mood === 'hurt' ? '#ff97a0' : '#ffc3d1');
    x = Math.round(x);
    y = Math.round(y);
    const K = '#6d1f3a';
    if (mood === 'hurt' || mood === 'sick') {
      line(c, x - 5, y - 3, x - 3, y - 1, K);
      line(c, x - 3, y - 3, x - 5, y - 1, K);
      line(c, x + 3, y - 3, x + 5, y - 1, K);
      line(c, x + 5, y - 3, x + 3, y - 1, K);
      R(c, x - 2, y + 3, 5, 1, K);
    } else {
      if (mood === 'glad') {
        // Laughing, eyes shut in arches, as the device's cell is once it is well (Bandai's capture, gif_care08.gif).
        for (const ex of [x - 4, x + 5]) {
          R(c, ex - 2, y - 1, 1, 2, K);
          R(c, ex - 1, y - 2, 2, 1, K);
          R(c, ex + 1, y - 1, 1, 2, K);
        }
        R(c, x - 2, y + 2, 5, 3, K);
        R(c, x - 1, y + 3, 3, 1, '#ffd1dc');
        return;
      }
      R(c, x - 5, y - 2, 2, 3, K);
      R(c, x + 4, y - 2, 2, 3, K);
      if (mood === 'ill') {
        // Sick, as the device's cell shows it: a downturned mouth, a tear and, over its upper right, three tall bars
        // of gloom, navy with a white rim (Bandai's capture, gif_care08.gif).
        R(c, x - 1, y + 2, 3, 1, K);
        R(c, x - 2, y + 3, 1, 1, K);
        R(c, x + 2, y + 3, 1, 1, K);
        R(c, x - 5, y + 1, 1, 2, '#5aa9e6');
        for (let i = 0; i < 3; i++) {
          const bx = x + 1 + i * 4,
            top = y - rr - 4 + [2, 0, 1][i],
            h = Math.round(rr * [0.85, 1.05, 0.95][i]);
          R(c, bx - 1, top - 1, 4, h + 2, '#ffffff');
          R(c, bx, top, 2, h, '#1d2a66');
        }
      } else {
        R(c, x - 2, y + 2, 1, 1, K);
        R(c, x + 2, y + 2, 1, 1, K);
        R(c, x - 1, y + 3, 3, 1, K);
      }
    }
  }
  function cellMembrane(c, x, y, t, hurt, hurtAngle, glad) {
    // This contour sits inside the guard's orbit. A hit dents the side the germ touched.
    const n = 30;
    let prevX, prevY;
    for (let i = 0; i <= n; i++) {
      const a = i * TAU / n, toward = Math.max(0, Math.cos(a - hurtAngle));
      const r = 19 + Math.sin(3 * a + t * 1.2) * 0.8 + Math.sin(5 * a - t) * 0.6
        - 4 * (hurt / 0.6) * toward ** 6 + 2 * glad;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i) {
        const col = hurt && toward > 0.65 ? '#ff7d94' : glad ? '#f2cf86' : '#3f8cc0';
        line(c, prevX, prevY, px, py, col);
        if (i % 5 === 2) R(c, px, py, 2, 2, glad ? '#f6ddb1' : '#d2ecf8');
      }
      prevX = px;
      prevY = py;
    }
  }

  function drawCellWall(c, x, y, t, hurt, hurtAngle) {
    const shift = reduced ? 0 : t * 0.035;
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12 + shift,
        toward = Math.max(0, Math.cos(a - hurtAngle)),
        outerX = Math.cos(a),
        outerY = Math.sin(a),
        sideX = -outerY * 1.8,
        sideY = outerX * 1.8,
        innerX = x + outerX * 21,
        innerY = y + outerY * 21,
        midX = x + outerX * 23,
        midY = y + outerY * 23,
        tipX = x + outerX * 25,
        tipY = y + outerY * 25,
        face = hurt && toward > 0.65 ? '#ff7d94' : '#4a95c6',
        shade = hurt && toward > 0.65 ? '#c8546c' : '#2e6c9c',
        shine = hurt && toward > 0.65 ? '#ffd0d8' : '#d6effa';
      tri(c, innerX, innerY, midX + sideX, midY + sideY, midX - sideX, midY - sideY, shade);
      tri(c, tipX, tipY, midX + sideX, midY + sideY, midX - sideX, midY - sideY, face);
      line(c, innerX, innerY, midX, midY, shine);
    }
  }

  function drawGuard(c, x, y, t, chomp, ang) {
    blob(c, x, y, 6, 6, '#ffffff', '#2a6b9c');
    disc(c, x + 1, y + 3, 4, 2, '#dcedf9');
    x = Math.round(x);
    y = Math.round(y);
    const lx = Math.round(Math.cos(ang) * 2),
      ly = Math.round(Math.sin(ang) * 2);
    R(c, x - 3 + lx, y - 2 + ly, 2, 2, P.k);
    R(c, x + 2 + lx, y - 2 + ly, 2, 2, P.k);
    if (chomp > 0) R(c, x - 1 + lx, y + 1 + ly, 3, 3, '#2a6b9c');
    else R(c, x - 1 + lx, y + 2 + ly, 3, 1, '#2a6b9c');
  }
  function tree(c, x, y) {
    R(c, x - 1, y - 9, 3, 9, '#8a5a3c');
    R(c, x - 2, y - 1, 5, 1, '#6d4630');
    blob(c, x, y - 16, 8, 7, '#3f9b63', '#2a6e48');
    disc(c, x - 2, y - 19, 4, 3, '#57b877');
  }
  function volcano(c, x, y, t) {
    tri(c, x - 19, y, x + 19, y, x, y - 25, '#7d6f6a');
    tri(c, x - 6, y - 17, x + 6, y - 17, x, y - 25, '#e5633f');
    R(c, x - 2, y - 26, 5, 2, '#ffb14a');
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.35 + i / 3) % 1;
      disc(c, x + Math.sin(k * 5 + i) * 3, y - 28 - k * 16, 2 + k * 2, 1.5 + k * 1.5, k > 0.7 ? '#eef6fb' : '#dfe9ef');
    }
  }
  function drawTank(c, x, y, frac, pulse) {
    // The biofuel tank, 12 wide and 16 tall. Bandai's how-to page pictures it as a glass tank with a face on
    // its lid and a pink bar, filling with poop: here a lid with eyes, cheeks and a beak, and golden poop rising.
    const K = P.k,
      lv = Math.round(clamp(frac, 0, 1) * 9);
    R(c, x + 1, y - 1, 10, 1, K);
    R(c, x, y, 12, 4, K);
    R(c, x + 1, y, 10, 3, '#8fd0f0');
    R(c, x + 3, y + 1, 1, 1, K);
    R(c, x + 8, y + 1, 1, 1, K);
    R(c, x + 5, y + 1, 2, 2, '#f5a02a');
    R(c, x + 2, y + 2, 1, 1, '#ff9cc0');
    R(c, x + 9, y + 2, 1, 1, '#ff9cc0');
    R(c, x + 1, y + 3, 10, 1, '#e7577a');
    R(c, x, y + 4, 12, 10, K);
    R(c, x + 1, y + 14, 10, 1, K);
    R(c, x + 1, y + 4, 10, 10, '#dff3fb');
    for (let j = 0; j < lv; j++) {
      const yy = y + 13 - j;
      R(c, x + 1, yy, 10, 1, pulse > 0 ? '#ffe27a' : '#eab43a');
      // little cones of poop: a darker ridge every few pixels, pale tips along the top row
      for (let i = 0; i < 10; i++) {
        if ((i + j * 2) % 4 === 0) R(c, x + 1 + i, yy, 1, 1, '#b9781a');
        else if (j === lv - 1 && i % 3 === 1) R(c, x + 1 + i, yy, 1, 1, '#fff0a8');
      }
    }
    // The stirrer under the lid turns, as the device's tank picture shows it (gif_travel_02.gif): slowly, and fast while
    // fresh poop arrives. Seen side on, a turning paddle is wide, narrower, edge on, narrower.
    const ph = reduced ? 0 : Math.floor(clock * (pulse > 0 ? 18 : 3)) % 4,
      pw = [7, 5, 1, 5][ph];
    R(c, x + 6, y + 4, 1, 2, '#c9921f');
    R(c, x + 6 - (pw >> 1), y + 6, pw, 2, '#ffd23f');
    R(c, x + 6 - (pw >> 1), y + 7, pw, 1, '#c9921f');
    R(c, x + 2, y + 5, 1, 5, 'rgba(255,255,255,.75)');
  }
  // Stink lines over fresh poop, two short wavy lines as the device draws them.
  function stink(c, x, y, t) {
    const ph = reduced ? 0 : Math.floor(t * 4);
    for (const dx of [-3, 3])
      for (let k = 0; k < 4; k++) R(c, x + dx + ((k + ph + (dx > 0 ? 1 : 0)) % 2), y - k, 1, 1, k === 3 ? 'rgba(176,122,58,.45)' : '#b07a3a');
  }
  function hearts(c, x, y, n, max = 3) {
    for (let i = 0; i < max; i++) spr(c, i < n ? S.heart : S.heartOff, x + i * 8 + 3.5, y + 3);
  }
  // A four-pointed sparkle, n pixels from the middle to each tip: yellow with a darker rim and a white heart, like the
  // sparkles round a Tama that has just grown up or a cell that is well again in Bandai's how-to captures.
  function starShape(c, x, y, n, grow, col) {
    const fat = Math.max(1, n / 3);
    for (let d = -n - grow; d <= n + grow; d++) {
      const hw = Math.floor(((n + 1 - Math.min(n + 1, Math.abs(d))) / (n + 1)) * fat) + grow;
      R(c, x - hw, y + d, hw * 2 + 1, 1, col);
      R(c, x + d, y - hw, 1, hw * 2 + 1, col);
    }
  }
  function sparkle(c, x, y, n, col = '#ffe066', edge = '#c98a1a') {
    x = Math.round(x);
    y = Math.round(y);
    if (edge) starShape(c, x, y, n, 1, edge);
    starShape(c, x, y, n, 0, col);
    if (n >= 3) {
      R(c, x, y - 1, 1, 3, '#ffffff');
      R(c, x - 1, y, 3, 1, '#ffffff');
    }
  }
  // The glass tray a Tama eats from in the device's Tama view (Bandai's how-to captures of feeding): a pane of pale
  // glass seen a little from above, with a navy rim, streaks of shine and a thick front edge. The drawing is this
  // site's own. The front edge runs from x0 to x1 at y; the back edge is `inset` narrower each side and `depth` higher.
  function tray(c, x0, x1, y, depth, inset, night) {
    const K = '#22345a',
      glass = night ? '#9db3cc' : '#bcd8e5',
      lite = night ? '#c6d6e6' : '#ecf8fc',
      front = night ? '#6c84a3' : '#87a8bb';
    x0 = Math.round(x0);
    x1 = Math.round(x1);
    const top = y - depth,
      at = (j) => [Math.round(x0 + inset * (1 - j / depth)), Math.round(x1 - inset * (1 - j / depth))];
    R(c, at(0)[0], top - 1, at(0)[1] - at(0)[0] + 1, 1, K);
    for (let j = 0; j <= depth; j++) {
      const [a, b] = at(j);
      R(c, a - 1, top + j, b - a + 3, 1, K);
      R(c, a, top + j, b - a + 1, 1, glass);
    }
    // shine: slanting streaks across the glass, and a bright line along the back
    const [a0, b0] = at(1);
    R(c, a0 + 1, top + 1, b0 - a0 - 1, 1, lite);
    for (const f of [0.22, 0.3, 0.68]) {
      const sx = Math.round(lerp(x0, x1, f));
      for (let j = 2; j < depth; j++) R(c, sx + (depth - j), top + j, f === 0.3 ? 1 : 2, 1, lite);
    }
    // the front edge, three pixels thick
    R(c, x0 - 1, y + 1, x1 - x0 + 3, 4, K);
    R(c, x0, y + 1, x1 - x0 + 1, 2, front);
    R(c, x0, y + 1, x1 - x0 + 1, 1, lite);
  }

  // Asteroids: three lumpy shapes per size.
  function buildRocks() {
    for (let r = 5; r <= 8; r++) {
      ROCKS[r] = [0, 1, 2].map((v) => {
        const rn = seeded(r * 31 + v * 7 + 3),
          n = r * 2 + 7,
          m = mk(n, n),
          c = m.c,
          o = r + 3;
        const lumps = [[0, 0, r * 0.8]];
        for (let i = 0; i < 3; i++) {
          const a = rn() * TAU;
          lumps.push([Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * (0.5 + rn() * 0.2)]);
        }
        for (const [x, y, rr] of lumps) disc(c, o + x, o + y, rr + 1, rr + 1, P.k);
        for (const [x, y, rr] of lumps) disc(c, o + x, o + y, rr, rr, '#8f9aa3');
        for (const [x, y, rr] of lumps) disc(c, o + x - 1, o + y - 1, rr * 0.55, rr * 0.5, '#a9b3ba');
        for (let i = 0; i < 2 + (r > 6 ? 1 : 0); i++) {
          const a = rn() * TAU,
            d = rn() * r * 0.5;
          disc(c, o + Math.cos(a) * d, o + Math.sin(a) * d, 1 + rn(), 0.8 + rn() * 0.6, '#66717b');
        }
        R(c, o - Math.round(r * 0.45), o - Math.round(r * 0.55), 2, 1, '#dce6ee');
        return m.cv;
      });
    }
  }

  // The seven planets a Tama can fly to on the original shells, in the order they unlock.
  // Colours are the guide's original artwork. Names and souvenirs come from the shared travel list.
  const TRIP_COLORS = {
    sweet: ['#f7a8b8', '#fbd0d9', '#f7a8b8'],
    relax: ['#6fd0c8', '#a9e8e2', '#6fd0c8'],
    foodie: ['#f5b84a', '#e58a3a', '#f5b84a'],
    art: ['#f3ead2', '#e2d5b2', '#f3ead2'],
    ninja: ['#5b4b8a', '#443870', '#8f7fd0'],
    eco: ['#6fc36a', '#4fa85a', '#6fc36a'],
    music: ['#4a8fe0', '#7cb6f2', '#4a8fe0'],
  };
  const TRIPS = ORIGINAL_TRIPS.map((id) => [TRAVEL_PAIRS[id][0].toUpperCase(), ...TRIP_COLORS[id]]);
  // Each planet wears a little of its name: icing on Sweet, steam on Relax, a plate on Foodie, paint on Art, a
  // headband on Ninja, a sprout on Eco and rings on Music. These are this guide's own pictures, not the device's.
  function planetDress(c, k, o, r, phase) {
    const inBall = (x, y) => (x - o) * (x - o) + (y - o) * (y - o) <= r * r;
    if (k === 0 && phase === 1) {
      // icing over the top, dripping, with sprinkles
      for (let x = o - r; x <= o + r; x++)
        for (let y = o - r; y <= o - 3 + (x % 3 === 0 ? 3 : x % 5 === 0 ? 5 : 0); y++) if (inBall(x, y)) R(c, x, y, 1, 1, '#fffafc');
      [[-6, -6, '#e5484d'], [2, -8, '#3d7dd8'], [7, -5, '#57b85a'], [-1, -10, '#ffd23f']].forEach(([dx, dy, col]) => R(c, o + dx, o + dy, 2, 1, col));
    } else if (phase === 1 && k === 1) {
      // a hot spring pool and steam
      disc(c, o + 2, o + 3, 6, 3, '#2f8fb0');
      disc(c, o + 2, o + 2, 5, 2, '#7fd8f0');
    } else if (k === 2 && phase === 2) {
      // a bite taken out of the top, with crumbs
      c.globalCompositeOperation = 'destination-out';
      disc(c, o + 9, o - 9, 5, 5, '#000000');
      c.globalCompositeOperation = 'source-over';
      R(c, o + 13, o - 2, 1, 1, '#f5b84a');
      R(c, o + 15, o - 4, 1, 1, '#e58a3a');
      R(c, o + 3, o - 15, 1, 1, '#f5b84a');
    } else if (k === 3 && phase === 1) {
      [[-6, -3, 4, '#e5484d'], [5, -5, 3, '#3d7dd8'], [3, 6, 4, '#ffd23f'], [-5, 7, 3, '#57b85a']].forEach(([dx, dy, rr, col]) => disc(c, o + dx, o + dy, rr, rr - 1, col));
    } else if (k === 4 && phase === 1) {
      for (let x = o - r; x <= o + r; x++) for (let y = o - 2; y <= o + 1; y++) if (inBall(x, y)) R(c, x, y, 1, 1, '#c43a54');
      R(c, o + r - 1, o - 1, 4, 1, '#c43a54');
      R(c, o + r, o + 1, 3, 1, '#c43a54');
    } else if (k === 5 && phase === 1) {
      [[-5, -4, 4, 3], [4, 3, 5, 3], [-3, 7, 3, 2]].forEach(([dx, dy, rx, ry]) => disc(c, o + dx, o + dy, rx, ry, '#3f8f4a'));
      R(c, o, o - r - 4, 1, 4, '#2f7d4f');
      disc(c, o - 2, o - r - 4, 2, 1, '#8ee06a');
      disc(c, o + 2, o - r - 5, 2, 1, '#8ee06a');
    } else if (k === 6 && phase === 0) {
      disc(c, o, o, r + 8, 4, '#bfe6ff');
      disc(c, o, o, r + 6, 3, '#4a8fe0');
    } else if (k === 6) {
      // the front half of the rings, over the world
      for (let x = o - r - 8; x <= o + r + 8; x++) {
        const dy = Math.round(4 * Math.sqrt(Math.max(0, 1 - ((x - o) / (r + 8)) ** 2)));
        R(c, x, o + dy, 1, 1, '#bfe6ff');
        if (Math.abs(x - o) > 2) R(c, x, o + dy - 1, 1, 1, '#7cb6f2');
      }
    }
  }
  function buildPlanets() {
    TRIPS.forEach(([, base, band], k) => {
      const m = mk(41, 41),
        c = m.c,
        o = 20,
        r = 13;
      planetDress(c, k, o, r, 0);
      blob(c, o, o, r, r, base);
      for (const [dy, hh] of [
        [-8, 2],
        [5, 3],
        [10, 1],
      ])
        for (let j = 0; j < hh; j++) {
          const yy = dy + j,
            hw = Math.round(r * Math.sqrt(Math.max(0, 1 - (yy / (r + 0.5)) * (yy / (r + 0.5)))));
          R(c, o - hw, o + yy, hw * 2 + 1, 1, band);
        }
      planetDress(c, k, o, r, 1);
      shadeBall(c, o, o, r);
      planetDress(c, k, o, r, 2);
      if (k === 1)
        for (let i = 0; i < 3; i++) {
          // steam rising from the spring
          const sx = o - 3 + i * 4;
          R(c, sx, o - r - 2 - (i % 2), 1, 2, '#ffffff');
          R(c, sx + 1, o - r - 5 - (i % 2), 1, 2, '#e8f8ff');
        }
      dots(c, o, o, r + 2, 'rgba(255,255,255,.32)', 32);
      R(c, o - 6, o - 7, 2, 1, 'rgba(255,255,255,.65)');
      if (k !== 3) spr(c, S.glyph[k], o, o);
      DEST[k] = m.cv;
    });
  }

  /* ---------- Engine: the screen, saved progress, sound, particles and shared pixel controls ---------- */
  const frameM = mk(W, H),
    frame = frameM.cv,
    g = frameM.c;
  const motionPreference = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = !!motionPreference?.matches;
  const touchy = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const CELL = { x: 75, y: 118, ring: 31 };
  const keys = new Set(); // keys held down right now
  // These four are set while the arcade is open in the sheet, and null otherwise.
  let root = null,
    stage = null,
    view = null,
    vg = null;

  // The art is drawn into small canvases the first time the arcade or one of its tile pictures is shown,
  // so pages that never show them pay nothing for it.
  let awake = false;
  function wake() {
    if (awake) return;
    awake = true;
    buildSprites();
    buildRocks();
    buildPlanets();
    renderWorld(0);
  }

  // Best scores, the rocket's biofuel and the "opening seen" flag sit in arcade.zoom (arcade.js),
  // so they are saved, backed up and synced with every other Fun zone score.
  const zs = () => arcade.zoom;
  const save = () => saveArcade();

  // Size the screen to the sheet: as large as fits the sheet's width and its tallest allowed height.
  function fit() {
    if (!stage) return;
    const top = sheetBody.querySelector('.sheet-top'),
      foot = root.querySelector('.arc-foot'),
      pad = getComputedStyle(root.parentElement);
    const limit = parseFloat(getComputedStyle(sheet).maxHeight) || window.innerHeight * 0.86;
    const look = getComputedStyle(root),
      pages = look.getPropertyValue('--za-pages').trim() === '2';
    // 12 is the frame around the screen, 10 the gap above the footer, 2 the sheet's border.
    // On a sideways, short screen fold.css opens the sheet as two pages (--za-pages: 2): the screen has
    // the left page to itself, from the top of the sheet to the bottom, and the footer moves to the right page.
    const wide = pages ? (root.clientWidth - (parseFloat(look.columnGap) || 0)) / 2 - 12 : root.clientWidth - 12;
    if (foot) roomForCaptions(foot.querySelector('.arc-status'), pages);
    const tall =
      limit - 2 - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom) - 12 - (pages ? 0 : (top ? top.offsetHeight : 0) + (foot ? foot.offsetHeight + 10 : 0));
    const s = Math.max(1, Math.min(wide / W, tall / H, 3.6));
    const cw = Math.floor(W * s);
    stage.style.width = cw + 'px';
    sharpen(cw);
  }
  // The line under the screen keeps room for the longest thing the arcade writes there, measured at its present width,
  // so the screen keeps one size through the dial's line, a game's hint, a pause and a round's result. On a phone some
  // of those run to a third line: the screen shrank when a round ended and grew again on Again (December 11).
  // On two pages the line sits beside the screen and fold.css gives it its room.
  function roomForCaptions(status, pages) {
    if (!status) return;
    status.style.minHeight = '';
    if (pages) return;
    const probe = status.cloneNode(false),
      big = '99999';
    probe.removeAttribute('role');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;width:' + status.getBoundingClientRect().width + 'px';
    status.after(probe);
    let most = 0;
    // A round's longest line: a score short of the top star (1,500 at most) under an old best of five figures.
    const lines = [MENU_LINE, PAUSE_LINES[0], PAUSE_LINES[1], 'Paused at ' + big + ' points.', resultLine('1499', null, false, big, '1500'), ...PLAYS.map((G) => HINTS[G.hint][touchy ? 0 : 1])];
    for (const line of lines) {
      const span = document.createElement('span');
      span.textContent = line + ' ';
      // The longest of the guides offered after a round, in the style of its link.
      if (line.startsWith('Score')) span.append(Object.assign(document.createElement('b'), { className: 'za-guide', textContent: 'Biofuel & travel guide' }));
      probe.replaceChildren(span);
      most = Math.max(most, probe.getBoundingClientRect().height);
    }
    probe.remove();
    status.style.minHeight = Math.ceil(most) + 'px';
  }
  // Every art pixel covers the same part of the screen, so a sprite keeps its shape as it moves. The 150 × 220 frame
  // used to be enlarged by CSS alone with hard edges, at 5.6 to 10.8 screen pixels per art pixel on phones: each row
  // came out one screen pixel taller or shorter depending on where it stood, and a climbing rocket's outline and
  // porthole flickered between the two (owner's report, December 11). Now present() enlarges the frame a whole number
  // of times, the nearest above the screen's size, with hard edges, and the browser shrinks that smoothly to fit.
  // Within a twentieth of a whole number the screen keeps hard edges. Resizing a canvas clears it, so the frame is
  // painted again at once and a fold never shows an empty screen.
  function sharpen(cw) {
    const k = (cw * Math.min(window.devicePixelRatio || 1, 3)) / W,
      exact = Math.abs(k - Math.round(k)) < 0.05,
      n = clamp(exact ? Math.round(k) : Math.ceil(k), 1, 12);
    view.classList.toggle('za-smooth', !exact && n > 1);
    if (view.width === W * n) return;
    view.width = W * n;
    view.height = H * n;
    present();
  }

  // Sound follows the Fun zone's own switch (arcade.sound) and shares its audio context.
  function tone(f, d = 0.08, o = {}) {
    if (!arcade.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t0 = audioCtx.currentTime + (o.at || 0),
        osc = audioCtx.createOscillator(),
        gn = audioCtx.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(f, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + d);
      gn.gain.setValueAtTime(o.vol === undefined ? 0.04 : o.vol, t0);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(gn);
      gn.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + d + 0.02);
    } catch {
      /* no audio available */
    }
  }
  // Browsers only start audio from a tap or key press, so wake it up on each one.
  function wakeAudio() {
    if (!arcade.sound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
    } catch {
      /* no audio available */
    }
  }
  const beeps = {
    tick: () => tone(1250, 0.03, { vol: 0.025 }),
    pick: (n = 0) => tone(620 * Math.pow(1.07, n), 0.07, { to: 930 * Math.pow(1.07, n) }),
    good: () => {
      tone(784, 0.07);
      tone(1175, 0.11, { at: 0.07 });
    },
    soft: () => tone(330, 0.12, { to: 220, type: 'triangle', vol: 0.06 }),
    bad: () => tone(170, 0.2, { type: 'sawtooth', to: 85, vol: 0.05 }),
    hit: () => tone(120, 0.17, { to: 50, vol: 0.06 }),
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.1, { at: i * 0.085 })),
    over: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.16, { at: i * 0.14, type: 'triangle', vol: 0.07 })),
    zoom: (up) => tone(up ? 480 : 820, 0.1, { to: up ? 900 : 430, vol: 0.03 }),
    // A zoom has settled: a soft chime as the gauge rises.
    land: () => {
      tone(1568, 0.05, { vol: 0.022 });
      tone(2093, 0.08, { at: 0.05, vol: 0.018 });
    },
    // Growing up: a rising run through the rainbow (the reveal then plays win).
    grow: () => [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568].forEach((f, i) => tone(f, 0.12, { at: i * 0.16, type: 'triangle', vol: 0.05 })),
    bang: () => {
      tone(95, 0.45, { type: 'sawtooth', to: 38, vol: 0.07 });
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.12, { at: 0.2 + i * 0.07 }));
    },
  };
  const buzz = (p) => {
    try {
      if (navigator.vibrate) navigator.vibrate(p);
    } catch {
      /* no haptics */
    }
  };

  // Particles and floating scores.
  const fx = { parts: [], pops: [], shake: 0 };
  function burst(x, y, cols, n = 8, sp = 40, life = 0.5, grav = 0) {
    if (reduced || fx.parts.length > 260) return;
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU),
        s = rnd(sp * 0.35, sp),
        l = life * rnd(0.6, 1);
      fx.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, col: Array.isArray(cols) ? pick(cols) : cols, g: grav });
    }
  }
  function pop(x, y, str, col = '#ffffff') {
    fx.pops.push({ x, y, str, col, life: 0.9 });
  }
  function fxUpdate(dt) {
    for (const p of fx.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.life -= dt;
    }
    fx.parts = fx.parts.filter((p) => p.life > 0);
    for (const p of fx.pops) {
      if (!reduced) p.y -= 16 * dt;
      p.life -= dt;
    }
    fx.pops = fx.pops.filter((p) => p.life > 0);
    fx.shake = Math.max(0, fx.shake - dt);
  }
  function fxDraw(c) {
    for (const p of fx.parts) {
      const s = p.life / p.max > 0.45 ? 2 : 1;
      R(c, p.x, p.y, s, s, p.col);
    }
    for (const p of fx.pops) text(c, p.str, clamp(p.x, 4 + textW(p.str) / 2, W - 4 - textW(p.str) / 2), p.y, p.col, { align: 'center', outline: P.k });
  }
  function fxReset() {
    fx.parts.length = 0;
    fx.pops.length = 0;
    fx.shake = 0;
  }

  // Copy the 150 x 220 frame to the visible canvas, enlarged a whole number of times with hard pixel edges (sharpen).
  function present() {
    let ox = 0,
      oy = 0;
    if (fx.shake > 0 && !reduced) {
      const m = (Math.min(3, Math.ceil(fx.shake * 8)) * view.width) / W;
      ox = Math.round(rnd(-m, m));
      oy = Math.round(rnd(-m, m));
    }
    vg.imageSmoothingEnabled = false;
    if (ox || oy) {
      vg.fillStyle = '#10202a';
      vg.fillRect(0, 0, view.width, view.height);
    }
    vg.drawImage(frame, ox, oy, view.width, view.height);
  }

  // Shared pixel UI.
  function button(c, x, y, w, h, label, fill, o = {}) {
    R(c, x + 1, y + 2, w, h + 1, 'rgba(16,32,42,.4)');
    R(c, x, y - 1, w, h + 2, P.k);
    R(c, x - 1, y, w + 2, h, P.k);
    R(c, x, y, w, h, fill);
    R(c, x + 1, y, w - 2, 1, 'rgba(255,255,255,.6)');
    R(c, x, y + h - 2, w, 2, 'rgba(16,32,42,.16)');
    const iw = o.icon ? 8 : 0,
      tw = textW(label) + iw,
      tx = Math.round(x + (w - tw) / 2),
      ty = y + Math.floor((h - 7) / 2);
    if (o.icon === 'play') tri(c, tx, ty, tx, ty + 7, tx + 5, ty + 3.5, P.k);
    text(c, label, tx + iw, ty, P.k);
  }
  // The corner button during a game is a little dial: it leads back to the zoom dial.
  function drawDialIcon(c) {
    blob(c, 141, 9, 6, 6, '#e7a91f');
    disc(c, 141, 9, 4, 4, P.k);
    disc(c, 141, 9, 3, 3, P.y);
    R(c, 140, 5, 2, 2, '#ffffff');
  }
  function iris(c, cx, cy, rad) {
    c.fillStyle = '#10202a';
    if (rad <= 0) {
      c.fillRect(0, 0, W, H);
      return;
    }
    for (let y = 0; y < H; y++) {
      const dy = y - cy;
      if (Math.abs(dy) >= rad) {
        c.fillRect(0, y, W, 1);
        continue;
      }
      const hw = Math.sqrt(rad * rad - dy * dy),
        x0 = Math.floor(cx - hw),
        x1 = Math.ceil(cx + hw);
      if (x0 > 0) c.fillRect(0, y, x0, 1);
      if (x1 < W) c.fillRect(x1, y, W - x1, 1);
    }
  }

  // A pointing hand acts out each game's one gesture before the first touch.
  function drawHand(c, x, y) {
    spr(c, S.hand, x + 2.5, y + 6.5);
  }
  function drawHint(c, kind, t) {
    const k = (t % 1.6) / 1.6;
    let hx = 75,
      hy = 150,
      press = true;
    if (kind === 'hold') {
      hx = 98;
      hy = 150;
      press = k < 0.62;
    } else if (kind === 'tap') {
      const second = k >= 0.5;
      hx = second ? 100 : 52;
      hy = second ? 159 : 123;
      press = k % 0.5 > 0.2;
    } else if (kind === 'drag') {
      hx = 75 + Math.sin(t * 2.6) * 36;
      hy = 192;
    } else if (kind === 'spin') {
      const a = t * 2 - Math.PI / 2;
      hx = CELL.x + Math.cos(a) * 50;
      hy = CELL.y + Math.sin(a) * 50;
    }
    if (press) {
      const rr = 5 + ((t * 12) % 6);
      dots(c, hx, hy, rr + 1, 'rgba(27,42,51,.55)', 20);
      dots(c, hx, hy, rr, '#ffffff', 20);
    }
    drawHand(c, hx, hy - (press ? 0 : 4));
  }

  /* ---------- The living planet (a rotating pixel globe: land, water and sky) ---------- */
  const WORLD_R = 33;
  const worldM = mk(WORLD_R * 2 + 3, WORLD_R * 2 + 3),
    worldCv = worldM.cv;
  function hash2(x, y) {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function vnoise(x, y) {
    const xi = Math.floor(x),
      yi = Math.floor(y),
      xf = x - xi,
      yf = y - yi,
      u = xf * xf * (3 - 2 * xf),
      v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), u), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
  }
  function renderWorld(rot) {
    const n = worldCv.width,
      r = WORLD_R,
      o = r + 1,
      img = worldM.c.createImageData(n, n),
      d = img.data;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const dx = x - o,
          dy = y - o,
          rr = dx * dx + dy * dy;
        if (rr > (r + 0.9) * (r + 0.9)) continue;
        let col;
        if (rr > (r - 0.4) * (r - 0.4)) col = [27, 42, 51];
        else {
          const hw = Math.sqrt(r * r - dy * dy) + 0.001,
            lon = Math.asin(clamp(dx / hw, -1, 1)) / Math.PI + rot,
            lat = dy / r;
          const land = vnoise(lon * 6.5, lat * 3 + 10) * 0.65 + vnoise(lon * 14, lat * 7 + 40) * 0.35;
          const sky = vnoise((lon + rot * 0.7) * 8, lat * 6 + 80);
          if (Math.abs(lat) > 0.88) col = [240, 248, 255];
          else if (land > 0.57) col = land > 0.67 ? [63, 155, 99] : [118, 201, 110];
          else if (land > 0.54) col = [246, 226, 152];
          else col = land < 0.38 ? [52, 116, 204] : [74, 150, 226];
          if (sky > 0.7) col = [255, 214, 232];
          // Night falls across the lower right in two dithered steps; the upper left catches the light.
          const sh = (dx * 0.6 + dy * 0.8) / r + (dith(x, y) - 0.5) * 0.22;
          if (sh > 0.8) col = [col[0] * 0.6, col[1] * 0.62, col[2] * 0.72];
          else if (sh > 0.5) col = [col[0] * 0.78, col[1] * 0.78, col[2] * 0.84];
          else if (sh < -0.78) col = [Math.min(255, col[0] + 24), Math.min(255, col[1] + 24), Math.min(255, col[2] + 24)];
        }
        const i = (y * n + x) * 4;
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 255;
      }
    worldM.c.putImageData(img, 0, 0);
  }

  /* ---------- Scenery shared by the menu and the games ---------- */
  // Backdrops are painted once, pixel by pixel, into canvases kept by name (see once()), with dithering
  // between shades; the menu and the games only copy them each frame.
  function paintPix(w, h, fn) {
    const m = mk(w, h),
      img = m.c.createImageData(w, h),
      d = img.data;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const col = fn(x, y);
        if (!col) continue;
        const i = (y * w + x) * 4;
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 255;
      }
    m.c.putImageData(img, 0, 0);
    return m.cv;
  }
  const kept = new Map();
  function once(key, make) {
    let v = kept.get(key);
    if (!v) kept.set(key, (v = make()));
    return v;
  }
  // A quick hash of two whole numbers, from 0 to 1.
  function ihash(x, y) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // Smooth noise from a grid of random values, p across (repeating, so a backdrop can scroll round without
  // a seam) and rows down.
  function gridNoise(p, rows, seed) {
    const g = new Float32Array(p * rows);
    for (let i = 0; i < g.length; i++) g[i] = ihash(i, seed);
    return (x, y) => {
      const xi = Math.floor(x),
        yi = clamp(Math.floor(y), 0, rows - 2),
        xf = x - xi,
        yf = clamp(y - yi, 0, 1),
        u = xf * xf * (3 - 2 * xf),
        v = yf * yf * (3 - 2 * yf),
        a = ((xi % p) + p) % p,
        b = (a + 1) % p,
        r0 = yi * p,
        r1 = r0 + p;
      return lerp(lerp(g[r0 + a], g[r0 + b], u), lerp(g[r1 + a], g[r1 + b], u), v);
    };
  }
  // How brightly a point on a ball of radius r is lit, from about -1 to 1. The light comes from the upper left.
  function litAt(x, y, r) {
    const nx = x / r,
      ny = y / r,
      nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    return nx * -0.52 + ny * -0.55 + nz * 0.65;
  }
  // Shade a ball already drawn: dithered shadow on the far side, a shine near the light.
  function shadeBall(c, cx, cy, r) {
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r) continue;
        const px = cx + x,
          py = cy + y,
          l = litAt(x, y, r) + (dith(px, py) - 0.5) * 0.3;
        if (l < -0.2) R(c, px, py, 1, 1, 'rgba(24,16,64,.42)');
        else if (l < 0.18) R(c, px, py, 1, 1, 'rgba(24,16,64,.22)');
        else if (l > 0.88) R(c, px, py, 1, 1, 'rgba(255,255,255,.42)');
      }
  }
  // A distant planet, shaded in three tones, with bands and an optional ring that passes in front of it.
  function ballArt(r, base, lite, dark, ring) {
    const span = ring ? Math.round(r * 2) : r + 1,
      o = span + 1,
      n = o * 2 + 1,
      B = hex(base),
      L = hex(lite),
      D = hex(dark),
      G = ring && hex(ring);
    return paintPix(n, n, (px, py) => {
      const x = px - o,
        y = py - o,
        rx = x * 0.95 + y * 0.31,
        ry = -x * 0.31 + y * 0.95,
        e = (rx / (r * 1.85)) ** 2 + (ry / (r * 0.42)) ** 2,
        onRing = G && e <= 1 && e >= 0.6,
        inBall = x * x + y * y <= r * r + r * 0.6;
      if (inBall) {
        if (onRing && ry > 0) return G;
        const l = litAt(x, y, r) + (dith(px, py) - 0.5) * 0.32,
          band = Math.sin((y / r) * 6.5 + 0.6) > 0.55;
        const col = l > 0.72 ? L : l < 0.12 ? D : B;
        return band ? mixRGB(col, D, 0.35) : col;
      }
      return onRing ? mixRGB(G, D, ry < 0 ? 0.3 : 0) : null;
    });
  }

  const rs = seeded(7);
  const STARS = Array.from({ length: 64 }, () => ({
    x: Math.floor(rs() * W),
    y: Math.floor(rs() * H),
    ph: rs() * TAU,
    sp: 0.6 + rs() * 2,
    big: rs() > 0.9,
    col: rs() > 0.8 ? '#ffe9a8' : '#ffffff',
  }));
  const STAR_TINT = ['#ffffff', '#c4e6ff', '#ffffff', '#ffd9ec', '#ffffff'];
  function drawStars(c, t, ox = 0) {
    STARS.forEach((s, i) => {
      const w = Math.sin(t * s.sp + s.ph),
        x = (((s.x - ox * (s.big ? 0.5 : 0.25)) % W) + W) % W,
        // Big stars are yellow, as in Bandai's pictures of Tama Space.
        col = s.big ? '#ffe066' : s.col === '#ffffff' ? STAR_TINT[i % STAR_TINT.length] : s.col;
      R(c, x, s.y, 1, 1, w > -0.4 ? col : '#5a649e');
      if (s.big && w > -0.4) {
        R(c, x - 1, s.y, 3, 1, col);
        R(c, x, s.y - 1, 1, 3, col);
        // At the top of its twinkle a big star glints.
        if (w > 0.93 && !reduced) {
          const glint = 'rgba(255,255,255,.5)';
          R(c, x - 3, s.y, 2, 1, glint);
          R(c, x + 2, s.y, 2, 1, glint);
          R(c, x, s.y - 3, 1, 2, glint);
          R(c, x, s.y + 2, 1, 2, glint);
        }
      }
    });
  }
  // Space: deep blue, a band of nebula winding across it, star dust and two far galaxies. It is twice the
  // screen's width, so the Space game can scroll it round, slowly, behind the stars.
  const SPACE_W = W * 2;
  // The colour of each pixel of space (x repeats every SPACE_W).
  function spaceField() {
    // Royal navy, nearer the deep blue of the device's Tama Space in Bandai's how-to pictures.
    const top = hex('#0b0f50'),
      mid = hex('#121864'),
      low = hex('#1c1a6c'),
      PURPLE = ['#262a6e', '#3a2c80', '#5b3590', '#8a4f9e'].map(hex),
      TEAL = ['#1b3a6c', '#1d5480', '#257093', '#4a98a8'].map(hex),
      n1 = gridNoise(6, 10, 1),
      n2 = gridNoise(16, 30, 2),
      n3 = gridNoise(3, 10, 3),
      mid0 = new Float32Array(SPACE_W),
      wide = new Float32Array(SPACE_W);
    // where the band of nebula runs, and how wide it is, column by column
    for (let x = 0; x < SPACE_W; x++) {
      const u = (x / SPACE_W) * TAU;
      mid0[x] = H * (0.47 + 0.2 * Math.sin(u + 0.4) + 0.07 * Math.sin(u * 2 + 1.3));
      wide[x] = 22 + 9 * Math.sin(u * 3 + 0.5);
    }
    return (x, y) => {
      x = ((x % SPACE_W) + SPACE_W) % SPACE_W;
      const v = y / (H - 1),
        d = (y - mid0[x]) / wide[x];
      let col = v < 0.5 ? mixRGB(top, mid, steps(v * 2, 5, x, y)) : mixRGB(mid, low, steps(v * 2 - 1, 5, x, y)),
        k = 0;
      if (d > -3 && d < 3) {
        k = Math.exp(-d * d) * ((n1((x * 6) / SPACE_W, y / 30) * 0.6 + n2((x * 16) / SPACE_W, y / 12 + 9) * 0.4) * 1.5 - 0.2);
        const lv = Math.min(4, Math.floor(clamp(k, 0, 1) * 4 + dith(x, y) - 0.25));
        if (lv > 0) col = mixRGB(col, (n3((x * 3) / SPACE_W, y / 40 + 3) > 0.55 ? TEAL : PURPLE)[lv - 1], 0.62);
      }
      // Dust: faint specks everywhere, a few more inside the cloud.
      if (ihash(x, y + 7) > 0.988 - k * 0.02) col = mixRGB(col, [196, 204, 255], 0.28 + clamp(k, 0, 1) * 0.35);
      return col;
    };
  }
  function spaceArt() {
    const cv = paintPix(SPACE_W, H, once('spaceField', spaceField)),
      c = cv.getContext('2d');
    for (const [gx, gy, tilt] of [
      [54, 28, 1],
      [214, 178, -1],
    ]) {
      disc(c, gx, gy, 6, 2, 'rgba(186,168,255,.2)');
      R(c, gx - 4, gy - tilt, 3, 1, 'rgba(214,196,255,.35)');
      R(c, gx + 2, gy + tilt, 3, 1, 'rgba(214,196,255,.35)');
      R(c, gx - 1, gy, 3, 1, 'rgba(255,240,255,.6)');
      R(c, gx, gy, 1, 1, '#ffffff');
    }
    return cv;
  }
  function spaceBack(c, ox = 0) {
    const bg = once('space', spaceArt),
      x = -(((Math.round(ox * 0.08) % SPACE_W) + SPACE_W) % SPACE_W);
    c.drawImage(bg, x, 0);
    if (x + SPACE_W < W) c.drawImage(bg, x + SPACE_W, 0);
  }

  // Skies fade from top to bottom in dithered steps; each pair of colours is painted once.
  function sky(c, y0, h, top, low) {
    const art = once('sky' + top + low + h, () => {
      const A = hex(top),
        B = hex(low);
      return paintPix(W, h, (x, y) => mixRGB(A, B, steps(y / Math.max(1, h - 1), 7, x, y)));
    });
    c.drawImage(art, 0, y0);
  }
  // A sky on its way from one pair of colours (a) to another (b) as k goes from 0 to 1: twelve painted
  // steps, each fading into the next.
  function skyFade(c, y0, h, a, b, k) {
    const s = clamp(k, 0, 1) * 12,
      i = Math.floor(s),
      f = s - i,
      at = (j) => sky(c, y0, h, mixHex(a[0], b[0], j / 12), mixHex(a[1], b[1], j / 12));
    at(i);
    if (f > 0.02 && i < 12) {
      c.globalAlpha = f;
      at(i + 1);
      c.globalAlpha = 1;
    }
  }
  // Far mountains: a jagged ridge, one height per column, the same every time.
  const RIDGE = (() => {
    const rn = seeded(41),
      peaks = Array.from({ length: 7 }, (_, i) => ({ x: i * 25 + rn() * 14 - 4, h: 10 + rn() * 15, s: 0.7 + rn() * 0.6 }));
    return Array.from({ length: W }, (_, x) => {
      let h = 0;
      for (const p of peaks) h = Math.max(h, p.h - Math.abs(x - p.x) * p.s);
      return Math.max(2, h + (hash2(x, 5) - 0.5) * 1.6);
    });
  })();
  // k scales the heights. Slopes that face the light (left) take the lit colour; snow caps the tall peaks.
  function mountains(c, base, k, lit, shade, snow, snowShade) {
    for (let x = 0; x < W; x++) {
      const r = RIDGE[x],
        h = Math.round(r * k),
        up = RIDGE[Math.min(W - 1, x + 1)] >= RIDGE[Math.max(0, x - 1)];
      R(c, x, base - h, 1, h, up ? lit : shade);
      if (snow && r > 17) R(c, x, base - h, 1, Math.round((r - 17) * k * 0.8) + 1, up ? snow : snowShade);
    }
  }
  // A rounded hill with a sunlit crest, and small trees along it at the given angles (radians from the right).
  function hill(c, cx, cy, rx, ry, col, crest, trees = [], leaf = '#2f7d4f', shine = '#57b877') {
    disc(c, cx, cy - 1, rx, ry, crest);
    disc(c, cx, cy + 1, rx, ry, col);
    for (const a of trees) {
      const x = Math.round(cx + Math.cos(a) * rx),
        y = Math.round(cy - Math.sin(a) * ry);
      R(c, x, y - 2, 1, 3, '#6d4630');
      disc(c, x, y - 4, 2, 2, leaf);
      R(c, x - 1, y - 5, 1, 1, shine);
    }
  }
  // Clouds have a shaded underside.
  function cloud(c, x, y, col = '#ffffff', shade = col === '#ffffff' ? '#d6eaf6' : col) {
    disc(c, x, y + 1, 7, 3, shade);
    disc(c, x + 5, y - 1, 5, 3, shade);
    disc(c, x - 6, y + 2, 4, 2, shade);
    disc(c, x, y - 1, 7, 3, col);
    disc(c, x + 5, y - 3, 5, 3, col);
    disc(c, x - 6, y, 4, 2, col);
    disc(c, x - 1, y - 4, 3, 2, col);
  }
  // A big, slow cloud for wide skies.
  function bigCloud(c, x, y, col = '#ffffff', shade = '#d6eaf6') {
    for (const [dx, dy, rx, ry] of [
      [0, 0, 13, 4],
      [-9, 1, 7, 3],
      [10, 1, 8, 3],
      [-3, -4, 7, 4],
      [6, -5, 6, 4],
    ])
      disc(c, x + dx, y + dy + 1, rx, ry, shade);
    for (const [dx, dy, rx, ry] of [
      [0, -1, 13, 4],
      [-9, 0, 7, 3],
      [10, 0, 8, 3],
      [-3, -5, 7, 4],
      [6, -6, 6, 4],
    ])
      disc(c, x + dx, y + dy, rx, ry, col);
  }
  // A few birds flapping across, now and then.
  function birds(c, t, y0, n = 2, speed = 11, col = P.k) {
    const bx0 = ((t * speed) % (W + 120)) - 20;
    for (let i = 0; i < n; i++) {
      const bx = bx0 - i * 9,
        by = y0 + i * 4 + Math.round(Math.sin(t * 2 + i)),
        up = Math.floor(t * 5 + i) % 2;
      R(c, bx - 2, by - up, 2, 1, col);
      R(c, bx, by, 1, 1, col);
      R(c, bx + 1, by - up, 2, 1, col);
    }
  }
  // A soft glow round the sun or the moon.
  function glow(c, x, y, r, col) {
    disc(c, x, y, r + 5, r + 5, col);
    disc(c, x, y, r + 3, r + 3, col);
  }
  const rf = seeded(11);
  const TUFTS = Array.from({ length: 44 }, () => ({ x: Math.floor(rf() * (W - 2)), y: Math.floor(rf() * 150) }));
  const PEBBLES = Array.from({ length: 12 }, () => ({ x: Math.floor(rf() * (W - 3)), y: Math.floor(rf() * 150) }));
  // Grass: lighter far away, richer close up, with tufts, clover and a few pebbles.
  function groundArt(h, w = W) {
    const A = hex('#9bd975'),
      B = hex('#7cc35c');
    const cv = paintPix(w, h, (x, y) => {
      const col = mixRGB(A, B, steps(y / 110, 4, x, y));
      return ihash(x + 11, y + 3) > 0.985 ? mixRGB(col, [210, 244, 170], 0.55) : col;
    });
    const c = cv.getContext('2d');
    R(c, 0, 0, w, 2, '#a8e284');
    R(c, 0, 2, w, 1, '#8fcf6b');
    for (const tf of TUFTS) {
      const y = 5 + tf.y;
      if (y >= h) continue;
      R(c, tf.x, y, 2, 1, '#62ad4d');
      R(c, tf.x + 1, y - 1, 1, 1, '#62ad4d');
      R(c, tf.x, y - 1, 1, 1, '#b4e690');
    }
    for (const p of PEBBLES) {
      const y = 9 + p.y;
      if (y >= h - 1) continue;
      R(c, p.x, y, 2, 1, '#e2ddc4');
      R(c, p.x, y + 1, 3, 1, '#a3a184');
    }
    return cv;
  }
  function ground(c, y0) {
    c.drawImage(
      once('ground' + y0, () => groundArt(H - y0)),
      0,
      y0,
    );
  }
  const rm = seeded(23);
  const MICRO = Array.from({ length: 15 }, (_, i) => ({ kind: i % 3, x: rm() * W, y: rm() * H, vx: (rm() - 0.5) * 6, vy: (rm() - 0.5) * 5 }));
  // Tiny shapes inside a Tama: leaves, bubbles and clouds.
  function drawMicro(c, t) {
    for (const m of MICRO) {
      const x = ((((m.x + m.vx * t) % (W + 20)) + W + 20) % (W + 20)) - 10,
        y = ((((m.y + m.vy * t) % (H + 20)) + H + 20) % (H + 20)) - 10;
      if (m.kind === 0) {
        disc(c, x, y, 5, 2, 'rgba(160,235,150,.4)');
        R(c, x - 3, y, 7, 1, 'rgba(90,200,120,.5)');
      } else if (m.kind === 1) {
        dots(c, x, y, 3, 'rgba(255,255,255,.5)', 12);
        R(c, x - 1, y - 1, 1, 1, 'rgba(255,255,255,.75)');
      } else {
        disc(c, x, y, 5, 2, 'rgba(255,255,255,.18)');
        disc(c, x + 3, y - 1, 3, 2, 'rgba(255,255,255,.18)');
      }
    }
  }
  // Inside a Tama, as the device's cell view shows it: one big cell, a wobbly round blob of deeper blue filling most of
  // the view with a paler ring round its middle, on soft blue that turns lilac towards the edges; neighbouring cells out
  // of focus, fine fibres, and small marks of colour (dot clusters and short streaks). Bandai's how-to captures of the
  // cell view (gif_care07.gif, gif_care08.gif) show the blob, the ring and the marks. (bx, by) is the middle of the blob.
  function cellField(bx = 75, by = 108) {
    const deep = hex('#90afdb'),
      mid = hex('#5eb2d6'),
      lite = hex('#93d3ec'),
      core = hex('#4c9dca'),
      rim = hex('#b9e3f3'),
      blobCol = hex('#58acd2'),
      ring = hex('#72bde0');
    const edgeAt = (a) => 62 + 3 * Math.sin(a * 5 + 0.7) + 2 * Math.sin(a * 9 + 2.1) + 1.5 * Math.sin(a * 3 + 1);
    const near = [
      [14, 34, 30],
      [142, 22, 22],
      [144, 188, 42],
      [4, 180, 25],
      [84, 216, 15],
      [154, 104, 15],
    ];
    // fine fibres: the height of each, column by column
    const fibres = [
      [44, 8, 0.05, 0.3],
      [150, 7, 0.045, 2.1],
      [196, 6, 0.06, 4],
    ].map(([y0, a, f, ph]) => Float32Array.from({ length: W }, (_, x) => y0 + a * Math.sin(x * f + ph) + 3 * Math.sin(x * f * 2.7 + ph * 2)));
    // Marks of colour: [x, y, colour, pixels]. Dot clusters are 2x2 dots; streaks are short diagonals.
    const marks = new Map();
    const put = (x, y, col) => marks.set(x + ',' + y, hex(col));
    const cluster = (x0, y0, col, pts) => pts.forEach(([dx, dy]) => { put(x0 + dx, y0 + dy, col); put(x0 + dx + 1, y0 + dy, col); put(x0 + dx, y0 + dy + 1, col); put(x0 + dx + 1, y0 + dy + 1, col); });
    const streaks = (x0, y0, col) => { for (let k = 0; k < 3; k++) for (let i = 0; i < 6; i++) put(x0 + i + k * 2, y0 + k * 3 - (i >> 1), col); };
    cluster(118, 26, '#6d76d4', [[0, 0], [4, -2], [7, 2], [2, 4], [6, 6], [10, 5]]);
    cluster(16, 92, '#6d76d4', [[0, 0], [3, 3], [-1, 5]]);
    cluster(20, 160, '#47c99a', [[0, 0], [4, 4]]);
    cluster(130, 140, '#47c99a', [[0, 0]]);
    streaks(18, 44, '#e386c0');
    streaks(116, 178, '#cbd67a');
    return (x, y) => {
      let col = mixRGB(mid, deep, steps(Math.hypot((x - W / 2) * 1.15, y - H / 2) / 120, 5, x, y));
      const dx = x - bx,
        dy = (y - by) * 0.94,
        d = Math.hypot(dx, dy),
        edge = edgeAt(Math.atan2(dy, dx));
      if (d < edge + (dith(x, y) - 0.5) * 2) {
        col = mixRGB(col, blobCol, 0.82);
        if (Math.abs(d - edge * 0.52) < edge * 0.13 + (dith(x, y) - 0.5) * 2) col = mixRGB(col, ring, 0.55);
      } else
        for (const [cx, cy, r] of near) {
          const dd = (x - cx) * (x - cx) + (y - cy) * (y - cy);
          if (dd >= r * r) continue;
          const e = Math.sqrt(dd) / r;
          col = mixRGB(col, lite, e > 0.86 ? 0.5 : e > 0.8 ? 0.28 : 0.12);
          const ne = Math.hypot(x - cx - r * 0.22, y - cy + r * 0.14) / (r * 0.32);
          if (ne < 1) col = mixRGB(col, core, ne > 0.72 ? 0.35 : 0.2);
          break;
        }
      const xi = clamp(x, 0, W - 1);
      for (const f of fibres) if (Math.abs(y - f[xi]) < 0.55) col = mixRGB(col, rim, 0.3);
      if (ihash(x + 31, y + 5) > 0.991) col = mixRGB(col, [236, 248, 255], 0.5);
      return marks.get(x + ',' + y) || col;
    };
  }
  // The cell view's backdrop with the big cell centred on y (the menu's cell sits higher than Germ Guard's).
  function cellBack(c, y = 96) {
    c.drawImage(
      once('cell' + y, () => paintPix(W, H, cellField(75, y))),
      0,
      0,
    );
  }
  // The Tama's room: dotted wallpaper, a rail, panels, floorboards, a window, a picture and a plant.
  const WIN = { x: 9, y: 70, w: 27, h: 24 }; // the window's glass
  function roomArt() {
    const m = mk(W, H),
      c = m.c;
    c.drawImage(
      paintPix(W, 128, (x, y) => mixRGB(hex('#ffe8ef'), hex('#ffd3e0'), steps(y / 127, 4, x, y))),
      0,
      0,
    );
    for (let y = 6, row = 0; y < 96; y += 12, row++) for (let x = (row % 2) * 6 + 3; x < W; x += 12) R(c, x, y, 2, 2, '#ffc4d5');
    // the lower wall, its rail and panels
    R(c, 0, 100, W, 28, '#ffcbd9');
    R(c, 0, 98, W, 2, '#ffffff');
    R(c, 0, 100, W, 1, '#f0a9bf');
    for (let x = 6; x < W; x += 24) {
      R(c, x, 105, 18, 18, '#f7bccd');
      R(c, x + 1, 106, 16, 16, '#ffd2de');
      R(c, x + 1, 121, 16, 1, '#ffe3ea');
    }
    // floorboards
    R(c, 0, 128, W, H - 128, '#f6b1c6');
    R(c, 0, 128, W, 2, '#ffd0dd');
    R(c, 0, 130, W, 1, '#e99ab3');
    for (let y = 137, row = 0; y < H; y += 7, row++) {
      R(c, 0, y, W, 1, '#eea2ba');
      for (let x = (row % 2) * 19 + 8; x < W; x += 38) R(c, x, y - 6, 1, 6, '#eea2ba');
    }
    // sunlight from the window lies across the floor
    for (let i = 0; i < 16; i++) R(c, 12 + i * 1.6, 131 + i, 30, 1, 'rgba(255,255,255,.22)');
    // the window: frame, sill and curtains (the sky in the glass is drawn live)
    R(c, WIN.x - 3, WIN.y - 3, WIN.w + 6, WIN.h + 6, '#e896b0');
    R(c, WIN.x - 2, WIN.y - 2, WIN.w + 4, WIN.h + 4, '#ffffff');
    R(c, WIN.x - 4, WIN.y + WIN.h + 2, WIN.w + 8, 3, '#ffffff');
    R(c, WIN.x - 4, WIN.y + WIN.h + 5, WIN.w + 8, 1, '#e896b0');
    for (const x of [WIN.x - 6, WIN.x + WIN.w + 1]) {
      R(c, x, WIN.y - 5, 5, WIN.h + 9, '#c96a95');
      R(c, x + 1, WIN.y - 5, 3, WIN.h + 8, '#f08fb8');
      R(c, x + 2, WIN.y - 5, 1, WIN.h + 7, '#ffb5d2');
    }
    R(c, WIN.x - 8, WIN.y - 7, WIN.w + 16, 2, '#b8577f');
    // a picture of hills on the right, and a plant in a pot on the floor
    R(c, 114, 66, 26, 20, '#c96a95');
    R(c, 115, 67, 24, 18, '#fff3d9');
    c.save();
    c.beginPath();
    c.rect(117, 69, 20, 14);
    c.clip();
    R(c, 117, 69, 20, 14, '#bfe9ff');
    blob(c, 132, 73, 2, 2, '#ffe066', '#f0b33a');
    disc(c, 121, 84, 9, 6, '#6fc36a');
    disc(c, 134, 85, 9, 7, '#57b85a');
    c.restore();
    // three leaves fan out of the pot
    for (const [x, y, w] of [
      [129, 103, 7],
      [137, 99, 0],
      [145, 103, -7],
    ])
      for (let i = 0; i < 13; i++) R(c, x + (w * i) / 12 - 1, y + i, 3 - (i > 9 ? 1 : 0), 1, i % 4 === 1 ? '#2f7d4f' : '#57b85a');
    R(c, 131, 116, 13, 12, '#c96a3c');
    R(c, 130, 114, 15, 3, '#e5814c');
    R(c, 132, 118, 2, 8, '#e5814c');
    return m.cv;
  }
  function room(c, t) {
    c.drawImage(once('room', roomArt), 0, 0);
    // the sky in the window, with a cloud drifting by
    c.save();
    c.beginPath();
    c.rect(WIN.x, WIN.y, WIN.w, WIN.h);
    c.clip();
    sky(c, WIN.y, WIN.h, '#9fd8fb', '#e0f5ff');
    cloud(c, WIN.x - 12 + ((t * 2.4) % (WIN.w + 26)), WIN.y + 9);
    c.restore();
    R(c, WIN.x + 13, WIN.y, 1, WIN.h, '#ffffff');
    R(c, WIN.x, WIN.y + 11, WIN.w, 1, '#ffffff');
  }

  /* ---------- The four zoom levels ---------- */
  function sceneSpace(c, t) {
    spaceBack(c);
    drawStars(c, t);
    const ma = t * 0.45,
      mx = 75 + Math.cos(ma) * 54,
      my = 90 + Math.sin(ma) * 11,
      front = Math.sin(ma) >= 0;
    if (!front) moon(c, mx, my);
    orbitRocket(c, t, false);
    // a thin blue haze of air round the world
    dots(c, 75, 90, WORLD_R + 3, 'rgba(150,200,255,.22)', 150);
    dots(c, 75, 90, WORLD_R + 2, 'rgba(170,215,255,.45)', 140);
    c.drawImage(worldCv, 75 - WORLD_R - 1, 90 - WORLD_R - 1);
    worldFace(c, 75, 90, t);
    if (front) moon(c, mx, my);
    orbitRocket(c, t, true);
  }
  // The New Tamagotchi Planet is alive: Bandai's pictures of Tama Space give it a face. The guide's own face:
  // two eyes that blink now and then, pink cheeks and a small smile.
  function worldFace(c, x, y, t) {
    const blink = !reduced && t % 4.2 > 4.05;
    for (const dx of [-10, 7]) {
      if (blink) R(c, x + dx, y + 1, 4, 1, P.k);
      else {
        R(c, x + dx, y - 2, 4, 5, P.k);
        R(c, x + dx + 1, y - 1, 2, 3, '#1f2a63');
        R(c, x + dx + 2, y - 1, 1, 1, '#ffffff');
      }
      R(c, x + dx - 1, y + 5, 5, 2, 'rgba(255,140,180,.75)');
    }
    R(c, x - 3, y + 6, 1, 1, P.k);
    R(c, x - 2, y + 7, 4, 1, P.k);
    R(c, x + 2, y + 6, 1, 1, P.k);
  }
  function moon(c, x, y) {
    blob(c, x, y, 3, 3, '#e9e3c9');
    x = Math.round(x);
    y = Math.round(y);
    R(c, x - 1, y - 2, 2, 1, '#fffbe8');
    R(c, x + 1, y, 1, 1, '#cfc6a2');
    R(c, x - 1, y + 1, 1, 1, '#d8d0ae');
    R(c, x + 1, y + 2, 2, 1, '#c3b994');
    R(c, x + 3, y, 1, 2, '#c3b994');
  }
  // The rocket circles the planet, passing behind it on the far side.
  function orbitRocket(c, t, front) {
    const ra = t * 0.7 + 2,
      near = Math.sin(ra) > 0;
    if (near !== front) return;
    const rx = Math.round(75 + Math.cos(ra) * 55),
      ry = Math.round(90 + Math.sin(ra) * 17),
      fl = 2 + (Math.floor(t * 20) % 3);
    R(c, near ? rx + 10 : rx - 9 - fl, ry - 1, fl, 3, '#f58a3c');
    R(c, near ? rx + 10 : rx - 9 - Math.ceil(fl / 2), ry, Math.ceil(fl / 2), 1, '#ffd23f');
    spr(c, S.rocket, rx, ry, { flip: near });
  }
  function sceneField(c, t) {
    sky(c, 0, 84, '#9fd8fb', '#e2f6ff');
    glow(c, 127, 58, 7, 'rgba(255,244,190,.35)');
    blob(c, 127, 58, 7, 7, '#ffe066', '#f0b33a');
    R(c, 124, 54, 3, 2, '#fff6c2');
    mountains(c, 84, 0.85, '#b4c9e6', '#98b0d6', '#f4f8ff', '#d2def0');
    cloud(c, ((t * 3) % (W + 50)) - 25, 52);
    cloud(c, ((t * 2 + 100) % (W + 50)) - 25, 66);
    birds(c, t * 0.8, 40);
    hill(c, 26, 92, 46, 20, '#5fb878', '#86cf8e', [0.5, 2.1]);
    hill(c, 122, 94, 52, 22, '#4fa86c', '#78c48a', [1.2, 1.9, 2.5]);
    volcano(c, 38, 82, t);
    ground(c, 84);
    blob(c, 119, 104, 16, 5, '#58b6ef', '#3f8fcf');
    R(c, 110 + Math.round(Math.sin(t) * 2), 102, 6, 1, '#c4e8ff');
    R(c, 121 - Math.round(Math.sin(t) * 2), 106, 5, 1, '#c4e8ff');
    tree(c, 13, 104);
    outsideToys(c, t);
    // The Tamas stand a little up the grass, so the zoom gauge does not cover them when it rises.
    drawTama(c, 52 + Math.sin(t * 0.5) * 8, 115, { r: 5, type: 'rabbit', t, step: true, ph: 1 });
    spr(c, S.poop, 99, 106);
    stink(c, 99, 99, t);
    drawTama(c, 110 + Math.sin(t * 0.4 + 2) * 13, 120, { r: 5, type: 'lizard', t, step: true, ph: 2 });
    drawTama(c, 75, 112, { r: 7, t, squash: Math.sin(t * 4) * 0.04 });
  }
  // Tama view, as the device draws it: the Tama up close on the bright grass of its field, behind a glass tray when it
  // eats. Bandai's how-to captures of feeding (gif_food_01.gif, gif_food_03.gif) show a Tama large on bright green grass
  // with small tufts, a flower and soft patches of shade, behind a glass tray; the manual (p. 16, FEED) shows the same.
  // The grass, tufts, flowers and tray here are this site's own drawings. (This level was a pink room, then a mat.)
  function tamaViewArt() {
    const A = hex('#7eee68'),
      B = hex('#60de50'),
      shade = hex('#52cf46');
    const cv = paintPix(W, H, (x, y) => {
        let col = mixRGB(A, B, steps(y / (H - 1), 4, x, y));
        if (((x - 34) / 36) ** 2 + ((y - 50) / 9) ** 2 < 1 || ((x - 116) / 42) ** 2 + ((y - 172) / 11) ** 2 < 1) col = mixRGB(col, shade, 0.75);
        return ihash(x + 5, y + 17) > 0.982 ? mixRGB(col, [214, 250, 190], 0.6) : col;
      }),
      c = cv.getContext('2d');
    // tufts of grass, three short blades each
    for (let i = 0; i < 28; i++) {
      const x = 3 + Math.floor(ihash(i, 3) * (W - 10)),
        y = 8 + Math.floor(ihash(i, 9) * (H - 12));
      R(c, x, y - 2, 1, 2, '#2aaa3c');
      R(c, x + 2, y - 3, 1, 3, '#2aaa3c');
      R(c, x + 4, y - 2, 1, 2, '#2aaa3c');
      R(c, x + 2, y - 4, 1, 1, '#b8f6a0');
    }
    const flower = (x, y, petal, mid = '#ffd23f') => {
      R(c, x - 1, y, 3, 1, petal);
      R(c, x, y - 1, 1, 3, petal);
      R(c, x, y, 1, 1, mid);
    };
    [[14, 30, '#ffffff'], [126, 36, '#f7a8c4'], [134, 84, '#ffffff'], [12, 150, '#f7a8c4'], [138, 196, '#ffffff'], [26, 204, '#f7a8c4']].forEach(([x, y, p]) => flower(x, y, p));
    return cv;
  }
  // Outside Toys stand on the field, as on the device (Bandai's manual, p. 15: "You can arrange the things you get in
  // the field!"): a parasol by the pond, a ball in the grass and a tyre swing, drawn in this site's own style.
  function outsideToys(c, t) {
    const px = 136,
      py = 116;
    R(c, px, py - 17, 1, 17, '#8a5a3c');
    for (let i = 0; i < 8; i++) {
      const w = 2 + i * 1.6;
      R(c, Math.round(px - w), py - 25 + i, Math.round(w * 2) + 1, 1, i % 2 ? '#ffffff' : '#e5484d');
    }
    for (let x = -12; x <= 12; x += 6) R(c, px + x - 1, py - 17, 3, 1, '#e5484d');
    disc(c, px, py + 1, 6, 1.5, 'rgba(27,42,51,.18)');
    // A tyre swing: a black tyre on two ropes from a wooden frame, as in Bandai's how-to capture of Tamas playing with
    // one (gif_care04.gif). It swings gently (still when motion is reduced).
    const fx0 = 23,
      fx1 = 41,
      top = 88,
      foot = 108,
      sw = reduced ? 0 : Math.sin(t * 1.6) * 2.2,
      tx = Math.round(32 + sw),
      ty = 101;
    disc(c, 32, foot + 1, 12, 1.5, 'rgba(27,42,51,.16)');
    for (const x of [fx0, fx1]) {
      R(c, x - 1, top, 3, foot - top + 1, '#6d4630');
      R(c, x, top, 1, foot - top, '#b88754');
      line(c, x, foot - 6, x + (x === fx0 ? -4 : 4), foot, '#6d4630');
    }
    R(c, fx0 - 3, top - 2, fx1 - fx0 + 7, 3, '#6d4630');
    R(c, fx0 - 2, top - 2, fx1 - fx0 + 5, 1, '#c99a62');
    line(c, 30, top + 1, tx - 2, ty - 4, '#4b3426');
    line(c, 34, top + 1, tx + 2, ty - 4, '#4b3426');
    disc(c, tx, ty + 7, 4, 1, 'rgba(27,42,51,.18)');
    disc(c, tx, ty, 5, 4, P.k);
    disc(c, tx, ty, 4, 3, '#3b4048');
    disc(c, tx - 1, ty - 1, 2, 1.5, '#5d6470');
    disc(c, tx, ty, 2, 1.5, '#86c96a');
    const bx = 62 + Math.round(Math.sin(t * 0.8) * 3),
      by = 104;
    disc(c, bx, by + 3, 4, 1, 'rgba(27,42,51,.2)');
    blob(c, bx, by, 3, 3, '#ffffff', P.k);
    R(c, bx - 2, by - 1, 2, 3, '#3d7dd8');
    R(c, bx + 1, by - 2, 2, 2, '#ffd23f');
    R(c, bx, by + 1, 2, 2, '#e5484d');
  }
  // A meal on the tray, with the bites already taken out of its top (three bites finish it).
  const mealM = mk(36, 36);
  function meal(c, L, bites, x, y) {
    if (bites >= 3) return;
    const b = mealM.c;
    b.clearRect(0, 0, 36, 36);
    if (!packPicture(b, localArt?.food('water', L.ingredients[0].id), 0, 18, 20, 26)) spr(b, S[L.art[0]], 18, 20, { scale: L.cell === 'Meat' ? 1.6 : 2 });
    if (bites) {
      const edge = 4 + bites * 9;
      b.globalCompositeOperation = 'destination-out';
      b.fillRect(0, 0, 36, edge - 3);
      for (let i = 0; i < 5; i++) disc(b, 2 + i * 8, edge - 3, 4, 3, '#000000');
      b.globalCompositeOperation = 'source-over';
    }
    c.drawImage(mealM.cv, Math.round(x) - 18, Math.round(y) - 20);
  }
  function sceneTama(c, t) {
    c.drawImage(once('tamaview', tamaViewArt), 0, 0);
    // a butterfly passing over the grass
    const bx = 22 + ((t * 9) % 120),
      by = 50 + Math.round(Math.sin(t * 2.3) * 5),
      open = Math.floor(t * 8) % 2;
    R(c, bx - (open ? 2 : 1), by - 1, open ? 2 : 1, 2, '#f58fb0');
    R(c, bx + 1, by - 1, open ? 2 : 1, 2, '#f58fb0');
    R(c, bx, by - 1, 1, 3, P.k);
    // It eats a meal from each of Tama Land's three food lines in turn, as the device's feeding screen shows: the mouth
    // opens wide, a bite is gone, it chews with its cheeks puffed out, three times, and the tray is left empty.
    const loop = 5.2,
      n = Math.floor(t / loop),
      u = reduced ? 0.4 : t - n * loop,
      L = LINES[((n % 3) + 3) % 3],
      BITE = [0.9, 1.9, 2.9];
    const bites = BITE.filter((b) => u >= b).length,
      next = BITE.find((b) => u < b),
      face = yawn > 0 ? 'yawn' : next !== undefined && next - u < 0.26 ? 'bite' : bites && u - BITE[bites - 1] < 0.62 ? 'chew' : 'happy';
    disc(c, 75, 121, 46, 3, 'rgba(27,42,51,.16)');
    drawTama(c, 75, 110, { r: 24, t, squash: face === 'chew' ? Math.sin(t * 18) * 0.03 : Math.sin(t * 3.2) * 0.03, face, look: face === 'happy' ? Math.sin(t * 0.7) * 0.6 : 0.5 });
    tray(c, 38, 112, 114, 12, 9);
    meal(c, L, bites, 87, 104);
  }
  function sceneCell(c, t) {
    cellBack(c);
    drawMicro(c, t);
    dots(c, 75, 92, 30, 'rgba(255,255,255,.35)', 44, t * 0.2);
    drawCore(c, 75, 92, 13, 'calm', t);
    const a = t * 1.3;
    drawSun(c, 118, 58, t);
    spr(c, S.rice, 32, 120 + Math.sin(t * 2) * 2);
    drawGerm(c, 28 + Math.sin(t) * 3, 60, t);
    drawGerm(c, 121, 118 + Math.cos(t * 1.3) * 3, t + 2);
    drawGuard(c, 75 + Math.cos(a) * 30, 92 + Math.sin(a) * 30, t, 0, a);
  }
  const SCENES = [sceneSpace, sceneField, sceneTama, sceneCell];
  // How the device zooms, from Bandai's capture of its screen (img_care_01.gif on the Paradise how-to page, looked at
  // frame by frame): the view swells toward what it is looking at until its pixels are big blocks, and washes out; then
  // the next view rushes in from further away behind white speed lines, which fade as it settles. Into the field it
  // washes to white. From the field to a Tama it only rings the Tama, comes a little closer and cuts to the Tama view.
  // Into the Tama's body it goes through the Tama's open mouth, washes to pink and arrives in a crowd of cells, which
  // turn from pink to blue as one comes close. The capture gives the steps and their order; the drawings and the exact
  // timing are this site's own. It is all a function of the dial's position, so a slow turn of the dial scrubs it.
  // Where each view dives in: the planet, the Tama in the field, the Tama's mouth.
  const DIVE = [
    { x: 75, y: 90 },
    { x: 75, y: 105 },
    { x: 75, y: 98 },
  ];
  // Where each view settles from: the Tama in the field, the Tama's face, the middle of the cell.
  const LAND = [null, { x: 75, y: 105 }, { x: 75, y: 87 }, { x: 75, y: 92 }];
  const WASH = ['#ffffff', null, '#f596d4']; // into the field, (into a Tama: a cut), into the body
  const bufA = mk(W, H);
  let yawn = 0; // 0 to 1 as the Tama view dives into the body: the Tama opens its mouth wide (sceneTama)

  // Draw a whole view s times its size about (fx, fy), in whole pixels. Smaller than the screen, the view is mirrored
  // outward at its edges, so its land and sky run on to the edges of the screen; with `tile`, it repeats instead.
  function zoomAbout(c, src, fx, fy, s, tile) {
    const w = Math.max(1, Math.round(W * s)),
      h = Math.max(1, Math.round(H * s)),
      x0 = Math.round(fx - fx * s),
      y0 = Math.round(fy - fy * s),
      x1 = x0 + w,
      y1 = y0 + h;
    c.drawImage(src, x0, y0, w, h);
    if (s >= 1) return;
    if (tile) {
      for (let ty = y0 - Math.ceil(y0 / h) * h; ty < H; ty += h)
        for (let tx = x0 - Math.ceil(x0 / w) * w; tx < W; tx += w) if (tx !== x0 || ty !== y0) c.drawImage(src, tx, ty, w, h);
      return;
    }
    for (const [mx, tx] of [[-1, x0], [0, x0], [1, x1 + w]])
      for (const [my, ty] of [[-1, y0], [0, y0], [1, y1 + h]]) {
        if ((!mx && !my) || (mx < 0 && x0 <= 0) || (mx > 0 && x1 >= W) || (my < 0 && y0 <= 0) || (my > 0 && y1 >= H)) continue;
        c.save();
        c.translate(tx, ty);
        c.scale(mx ? -1 : 1, my ? -1 : 1);
        c.drawImage(src, 0, 0, w, h);
        c.restore();
      }
  }
  // A wash of colour over the screen, a from 0 to 1, laid down in an ordered dither, the way an old handheld fades.
  const washes = new Map();
  function washOver(c, col, a) {
    const n = Math.round(clamp(a, 0, 1) * 16);
    if (!n) return;
    if (n >= 16) {
      R(c, 0, 0, W, H, col);
      return;
    }
    let pat = washes.get(col + n);
    if (!pat) {
      const m = mk(4, 4);
      m.c.fillStyle = col;
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (BAYER[y * 4 + x] < n) m.c.fillRect(x, y, 1, 1);
      washes.set(col + n, (pat = c.createPattern(m.cv, 'repeat')));
    }
    c.fillStyle = pat;
    c.fillRect(0, 0, W, H);
  }
  // White speed lines rushing in toward (cx, cy), stopping `clear` pixels short of it, at strength a.
  function speedLines(c, cx, cy, clear, a) {
    if (a <= 0.02) return;
    const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 2;
    c.globalAlpha = Math.min(1, a);
    for (let j = 0; j < 22; j++) {
      const ang = (j * TAU) / 22 + (j % 2 ? 0.07 : 0),
        half = j % 3 ? 0.032 : 0.058,
        r0 = clear + (j % 4) * 7;
      if (r0 >= far) continue;
      tri(c, cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang - half) * far, cy + Math.sin(ang - half) * far, cx + Math.cos(ang + half) * far, cy + Math.sin(ang + half) * far, '#ffffff', true);
    }
    c.globalAlpha = 1;
  }
  function drawZoom(c, zz, t) {
    zz = clamp(zz, 0, 3);
    const i = Math.min(2, Math.floor(zz)),
      f = zz - i;
    if (f < 0.005) {
      SCENES[i](c, t);
      return;
    }
    if (f > 0.995) {
      SCENES[i + 1](c, t);
      return;
    }
    if (f < 0.5) {
      // Diving in: up to fourteen times the size, then the wash.
      const k = f / 0.5,
        F = DIVE[i];
      yawn = i === 2 ? clamp(k * 4, 0, 1) : 0;
      SCENES[i](bufA.c, t);
      yawn = 0;
      if (i === 1) {
        // From the field to a Tama the capture has no wash: the device rings the Tama, comes a little closer, then
        // cuts to the Tama view.
        dots(bufA.c, F.x, F.y - 1, 11, P.k, 44);
        dots(bufA.c, F.x, F.y - 1, 10, '#ffffff', 44);
        zoomAbout(c, bufA.cv, F.x, F.y, 1 + k * 1.6);
        return;
      }
      zoomAbout(c, bufA.cv, F.x, F.y, Math.pow(14, clamp(k / 0.62, 0, 1)));
      washOver(c, WASH[i], (k - 0.34) / 0.56);
    } else {
      // Arriving: the next view rushes in from further away.
      const k = (f - 0.5) / 0.5,
        e = 1 - Math.pow(1 - k, 3),
        cell = i === 2,
        F = LAND[i + 1];
      SCENES[i + 1](bufA.c, t);
      if (i === 1) {
        // the Tama view, cut to from half its size and settling
        zoomAbout(c, bufA.cv, F.x, F.y, lerp(0.5, 1, e));
        return;
      }
      // The crowd of cells closes in at a steady rate from a fifth of the size, so many show at first.
      zoomAbout(c, bufA.cv, F.x, F.y, cell ? 0.2 * Math.pow(5, k) : lerp(0.6, 1, e), cell);
      if (cell) washOver(c, WASH[2], 0.6 * (1 - e));
      speedLines(c, F.x, F.y, 16 + e * 74, 0.6 * (1 - e));
      washOver(c, WASH[i], 1 - k / 0.3);
    }
  }

  /* ---------- Menu controls drawn on the screen ---------- */
  const LV_NAMES = ['SPACE', 'FIELD', 'TAMA', 'CELL'];
  // One colour per magnification for the level markers round the dial, in the order of the device's zoom gauge
  // (GAUGE, below): the Arcade's own lighter blue, green, orange and violet, bright enough on its dark screens.
  const LV_COLS = ['#5cb6ff', '#6ee068', '#ffa347', '#c57cff'];
  const DIAL = { x: 75, y: 196, r: 18 };
  const markerPos = (i) => {
    const a = ((-67.5 + 45 * i) * Math.PI) / 180;
    return { x: DIAL.x + Math.sin(a) * 31, y: DIAL.y - Math.cos(a) * 31 };
  };
  function drawDial(c, zz, t, pulse) {
    const { x, y, r } = DIAL,
      ang = ((-67.5 + 45 * zz) * Math.PI) / 180;
    disc(c, x + 1, y + 2, r + 1, r + 1, 'rgba(16,32,42,.4)');
    blob(c, x, y, r, r, '#e7a91f');
    for (let i = 0; i < 18; i++) {
      const a = ang + (i * TAU) / 18;
      R(c, x + Math.cos(a) * (r - 1.8) - 0.5, y + Math.sin(a) * (r - 1.8) - 0.5, 2, 2, '#b67c10');
    }
    // A clear window on the grip, as on the device's Zoom Dial: the screen shows through, with two curved arrows
    // pointing opposite ways (one for each way to turn) that turn with the grip.
    disc(c, x, y, r - 4, r - 4, P.k);
    disc(c, x, y, r - 5, r - 5, '#d9eef7');
    disc(c, x, y, r - 6, r - 6, '#eef8fc');
    const a = ang - Math.PI / 2;
    [
      [a + 0.55, 1, '#f58fb0'],
      [a - 0.55, -1, '#6ee068'],
    ].forEach(([from, dir, col]) => {
      const to = from + dir * 1.9,
        rr = r - 10;
      for (let k = 0; k <= 10; k++) {
        const b = from + ((to - from) * k) / 10;
        R(c, x + Math.cos(b) * rr - 1, y + Math.sin(b) * rr - 1, 2, 2, col);
      }
      const hx = x + Math.cos(to) * rr,
        hy = y + Math.sin(to) * rr,
        tx = -Math.sin(to) * dir,
        ty = Math.cos(to) * dir;
      triO(c, hx + tx * 4, hy + ty * 4, hx + Math.cos(to) * 3 - tx, hy + Math.sin(to) * 3 - ty, hx - Math.cos(to) * 3 - tx, hy - Math.sin(to) * 3 - ty, col);
    });
    disc(c, x - 4, y - 6, 4, 2, 'rgba(255,255,255,.75)');
    blob(c, x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9), 2, 2, '#ffffff');
    if (pulse) {
      const rr = r + 3 + ((t * 9) % 7);
      dots(c, x, y, rr, '#ffffff', 48);
      dots(c, x, y, rr + 1, 'rgba(255,255,255,.5)', 48);
    }
  }
  // The device's zoom gauge. After each zoom the device shows, for a moment, a white bar of four coloured parts along
  // the bottom of its screen with a yellow pointer over the view reached: blue Space, green Field, orange Tama,
  // purple Cell. Bar, colours and pointer are measured on Bandai's capture of the screen (tamagotchi-official.com,
  // Paradise how-to page, img_care_01.gif), as the shell simulators draw it (drawGauge in sim.js); here it is the
  // same bar, laid along the bottom of the picture just above the Play button. On the device it rises into place once
  // the view has settled; here it rises, waits and sinks again, in about 1.7 seconds.
  const GAUGE = { ink: '#000060', parts: ['#006ff7', '#4ffb50', '#f8ac00', '#d068f8'], tip: '#2004a4', show: 1.7 };
  let gaugeT = 0;
  function zoomGauge(c, lv, alpha, drop) {
    const x0 = 17,
      y0 = 121 + Math.round(drop),
      cx = x0 + 3 + lv * 28 + 13;
    c.globalAlpha = alpha;
    R(c, x0 + 2, y0, 112, 1, GAUGE.ink);
    R(c, x0 + 1, y0 + 1, 114, 1, GAUGE.ink);
    R(c, x0, y0 + 2, 116, 8, GAUGE.ink);
    R(c, x0 + 1, y0 + 10, 115, 1, GAUGE.ink);
    R(c, x0 + 2, y0 + 11, 114, 1, GAUGE.ink);
    R(c, x0 + 2, y0 + 1, 112, 1, '#ffffff');
    R(c, x0 + 1, y0 + 2, 114, 7, '#ffffff');
    R(c, x0 + 2, y0 + 9, 112, 1, '#ffffff');
    GAUGE.parts.forEach((col, i) => R(c, x0 + 3 + i * 28, y0 + 3, 26, 5, col));
    // The pointer narrows by a pixel on each side every second row, down to its tip inside the bar.
    for (let row = 0; row < 13; row++) {
      const k = Math.floor(row / 2),
        x = cx - 7 + k,
        w = 14 - 2 * k,
        y = y0 - 7 + row;
      R(c, x, y, w, 1, GAUGE.tip);
      if (row === 0 || w <= 2) continue;
      R(c, x + 1, y, w - 2, 1, row === 1 ? '#ffffff' : '#f7fb00');
      if (row > 1 && w > 4) R(c, x + 1, y, 1, 1, '#ffffff');
    }
    c.globalAlpha = 1;
  }
  function drawMenuUI(c, t, zz, G, st, best, teach) {
    const lv = Math.round(clamp(zz, 0, 3)),
      near = 1 - Math.min(1, Math.abs(zz - lv) * 3.2);
    if (near > 0.02) {
      c.globalAlpha = near;
      text(c, LV_NAMES[lv], 75, 8, '#ffffff', { scale: 2, align: 'center', outline: P.k });
      text(c, G.name, 75, 27, P.y, { align: 'center', outline: P.k });
      const bw = best ? textW(best) + 5 : 0,
        x0 = Math.round(75 - (25 + bw) / 2);
      for (let i = 0; i < 3; i++) spr(c, i < st ? S.star : S.starOff, x0 + 3.5 + i * 9, 42.5);
      if (best) text(c, best, x0 + 30, 39, '#ffffff', { outline: P.k });
      if (lv === 0 && gaugeT <= 0) {
        // the rocket's tank: poop scooped at the Field level fills it
        spr(c, S.poop, 134, 108);
        tri(c, 130, 116, 138, 116, 134, 121, '#ffffff');
        drawTank(c, 128, 125, zs().fuel / 100, 0);
      }
      c.globalAlpha = 1;
    }
    if (gaugeT > 0 && near > 0.98) {
      // It rises from behind the Play button, and sinks back.
      const out = Math.min(1, (GAUGE.show - gaugeT) * 7, gaugeT * 7);
      zoomGauge(c, lv, reduced ? 1 : Math.min(1, out * 1.4), reduced ? 0 : 10 * (1 - ease(out)));
    }
    const beat = reduced ? 0 : Math.sin(t * 5) > 0.55 ? 1 : 0;
    button(c, 43, 136 - beat, 64, 17, 'PLAY', P.y, { icon: 'play' });
    for (let d = -67.5; d <= 67.5; d += 7.5) {
      const a = (d * Math.PI) / 180;
      R(c, DIAL.x + Math.sin(a) * 23, DIAL.y - Math.cos(a) * 23, 1, 1, '#ffffff');
    }
    for (let i = 0; i < 4; i++) {
      const m = markerPos(i),
        on = i === lv,
        up = on ? 1 : 0;
      if (on) {
        const a = ((-67.5 + 45 * i) * Math.PI) / 180;
        line(c, DIAL.x + 19 * Math.sin(a), DIAL.y - 19 * Math.cos(a), m.x, m.y, LV_COLS[i]);
      }
      // Each marker wears its level's colour: a full disc when it is the level shown, a ring otherwise.
      blob(c, m.x, m.y - up, on ? 8 : 7, on ? 8 : 7, on ? LV_COLS[i] : P.c);
      if (!on) dots(c, m.x, m.y, 6, LV_COLS[i], 36);
      else dots(c, m.x, m.y - up, 10, '#ffffff', 48);
      spr(c, S.icon[i], m.x, m.y - up);
    }
    blob(c, 20, 199, 8, 8, lv > 0 ? P.c : '#a7b4b9');
    R(c, 17, 199, 7, 1, P.k);
    blob(c, 130, 199, 8, 8, lv < 3 ? P.c : '#a7b4b9');
    R(c, 127, 199, 7, 1, P.k);
    R(c, 130, 196, 1, 7, P.k);
    drawDial(c, zz, t, false);
    if (teach > 0) {
      const a = ((-67.5 + 135 * (0.5 - 0.5 * Math.cos(teach * 2.6))) * Math.PI) / 180;
      drawHand(c, DIAL.x + Math.sin(a) * 15, DIAL.y - Math.cos(a) * 15);
    }
  }

  /* ---------- The opening: press the dial, the egg bursts, a planet is born ---------- */
  // As the device begins. Bandai's manual (p. 9): "When you press the button on the Zoom dial, an Egg Bang will occur and
  // your New Tamagotchi Planet will be born", with a picture of an egg glowing in the dark, then the planet among the
  // stars; the how-to page's capture (img_01.gif) shows the whole of it: a pale blue egg in a dark halo, with motes
  // drifting round it, cracks, light bursting out, a galaxy swirling open round a blinding middle, a burst of points
  // that fades to dark, and the planet in the stars. The drawings and timing here are this site's own.
  const BANG = 2.1; // seconds from the press to the dial menu
  const MOTES = Array.from({ length: 14 }, (_, i) => ({ a: (i * TAU) / 14 + ihash(i, 2) * 0.6, r: 27 + ihash(i, 5) * 14, sp: 0.25 + ihash(i, 8) * 0.45, col: ['#7d8cab', '#9a86b8', '#8aa070', '#b8a678'][i % 4] }));
  function drawEgg(c, x, y, t, crack) {
    const wob = Math.round(Math.sin(t * (crack ? 40 : 2.4)) * (crack ? 2 : 1));
    // the halo, dark navy round dark teal, leaning a little
    for (const [rx, ry, col] of [[30, 34, '#0a1838'], [23, 27, '#0c3442'], [18, 22, '#0f4552']]) {
      c.save();
      c.translate(x, y);
      c.rotate(-0.42);
      disc(c, 0, 0, rx, ry, col);
      c.restore();
    }
    for (const m of MOTES) {
      const a = m.a + t * m.sp;
      R(c, x + Math.cos(a) * m.r - 1, y + Math.sin(a) * m.r * 0.9 - 1, 2, 2, m.col);
    }
    x += wob;
    disc(c, x, y, 12, 15, '#9fcbe2');
    disc(c, x, y, 11, 14, '#cbe9f8');
    disc(c, x + 3, y + 4, 7, 8, '#b4dbef');
    disc(c, x + 1, y + 1, 7, 9, '#cbe9f8');
    disc(c, x - 3, y - 5, 4, 4, '#eefaff');
    if (crack > 0) {
      // a crack zigzags across, and once it is through, light leaks out of it
      const n = Math.ceil(crack * 8);
      for (let i = 0; i < n; i++) {
        const x0 = x - 11 + i * 3,
          y0 = y - 1 + (i % 2 ? -2 : 1),
          y1 = y - 1 + (i % 2 ? 1 : -2);
        line(c, x0, y0, x0 + 3, y1, '#2b4f73');
        if (crack > 0.6) R(c, x0 + 1, Math.min(y0, y1) + 1, 2, 1, '#ffe066');
      }
    }
  }
  // A galaxy swirling open: two spiral arms of blue and violet round a white middle, size k from 0 to 1, painted at
  // half size in ordered steps.
  const galM = mk(75, 110);
  const GAL = ['#060b22', '#1b2f86', '#4b4fc8', '#9ab4ff', '#ffffff'].map(hex);
  let galImg = null;
  function galaxy(c, k, t) {
    const img = (galImg = galImg || galM.c.createImageData(75, 110)),
      d = img.data,
      spread = 6 + k * 64,
      core = 2 + k * 13;
    for (let y = 0; y < 110; y++)
      for (let x = 0; x < 75; x++) {
        const dx = x * 2 + 1 - 75,
          dy = y * 2 + 1 - 92,
          r = Math.hypot(dx, dy),
          arm = Math.max(0, Math.sin(2 * Math.atan2(dy, dx) + Math.log(r + 1) * 4.2 - t * 3)),
          v = arm * Math.exp(-r / spread) * 1.5 + Math.exp(-r / core) * 1.3,
          col = GAL[Math.min(4, Math.floor(clamp(v, 0, 1) * 4.6 + dith(x, y) * 0.6))],
          i = (y * 75 + x) * 4;
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 255;
      }
    galM.c.putImageData(img, 0, 0);
    c.drawImage(galM.cv, 0, 0, W, H);
  }
  function drawIntro(c, t, b) {
    R(c, 0, 0, W, H, '#03060f');
    if (b < 0.45) drawEgg(c, 75, 92, t, b > 0 ? b / 0.45 : 0);
    else if (b < 1.1) {
      // the burst: the galaxy opens, with rays of yellow light turning out of the middle
      const k = clamp((b - 0.45) / 0.65, 0, 1);
      galaxy(c, k, b);
      c.globalAlpha = 1 - k * 0.8;
      for (let j = 0; j < 10; j++) {
        const a = (j * TAU) / 10 + b * 1.5;
        tri(c, 75, 92, 75 + Math.cos(a - 0.08) * 170, 92 + Math.sin(a - 0.08) * 170, 75 + Math.cos(a + 0.08) * 170, 92 + Math.sin(a + 0.08) * 170, '#ffe066', true);
      }
      c.globalAlpha = 1;
      washOver(c, '#ffffff', 1 - (b - 0.45) / 0.2);
    } else if (b < 1.4) {
      // a burst of points, blue and pale, that flashes out and fades to dark
      const k = (b - 1.1) / 0.3;
      galaxy(c, 1, b);
      // two many-pointed stars, pale behind blue, turning opposite ways as they grow
      for (const [grow, turn, col] of [[1.25, 0.12, '#9cbcff'], [1, -0.12, '#2f5fd0']]) {
        const out = (24 + k * 150) * grow,
          inner = out * 0.58,
          step = TAU / 14;
        disc(c, 75, 92, inner, inner, col);
        for (let j = 0; j < 14; j++) {
          const a = j * step + turn * (1 + k * 3);
          tri(c, 75 + Math.cos(a - step / 2) * inner, 92 + Math.sin(a - step / 2) * inner, 75 + Math.cos(a + step / 2) * inner, 92 + Math.sin(a + step / 2) * inner, 75 + Math.cos(a) * out, 92 + Math.sin(a) * out, col, true);
        }
      }
      washOver(c, '#03060f', k * 1.15);
    } else {
      // the planet, born among the stars, as the dark lifts
      const k = clamp((b - 1.4) / 0.55, 0, 1),
        s = lerp(0.55, 1, ease(k));
      spaceBack(c);
      drawStars(c, t);
      c.save();
      c.translate(75, 90);
      c.scale(s, s);
      c.drawImage(worldCv, -WORLD_R - 1, -WORLD_R - 1);
      c.restore();
      if (k > 0.8) worldFace(c, 75, 90, t);
      washOver(c, '#03060f', 1 - (b - 1.4) / 0.3);
      text(c, 'EGG BANG!', 75, 24, P.y, { scale: 2, align: 'center', outline: P.k });
    }
    fxDraw(c);
    drawDial(c, 0, t, b === 0);
    if (b === 0) drawHand(c, DIAL.x + 1, DIAL.y + 1 - (Math.sin(t * 5) > 0 ? 0 : 3));
  }

  /* ---------- Space level: Biofuel Blast-off ---------- */
  // Hold to burn biofuel and fly. Poop scooped at the Field level is the fuel, as on the real device.
  const Space = {
    id: 'blast',
    name: 'BIOFUEL BLAST-OFF',
    hint: 'hold',
    stars: [300, 800, 1500],
    fact: ['POOP TURNS INTO', 'BIOFUEL FOR SPACE', 'TRAVEL.'],
    init() {
      Object.assign(this, {
        y: 112,
        vy: 0,
        t: 0,
        dist: 0,
        speed: 46,
        hold: false,
        thrust: false,
        rocks: [],
        drops: [],
        puffs: [],
        rockT: 1.8,
        dropT: 0.4,
        inv: 0,
        stamps: [],
        nextPlanet: 180,
        planet: null,
        bonus: 0,
        dead: 0,
        done: false,
        score: 0,
        combo: 0,
        comboT: 0,
        beep: 0,
        note: null,
        tanked: false,
        powers: [], // golden drops, magnets and shields drifting by
        powerT: 6,
        magnet: 0,
        shield: false,
        tours: 0,
        card: null, // the postcard from the last planet visited
      });
      // A fuller tank from Poop Scoop means a longer first leg.
      this.fuel = clamp(55 + zs().fuel * 0.45, 55, 100);
    },
    demo(t) {
      const k = (t % 1.6) / 1.6;
      this.thrust = k < 0.62;
      this.y = 112 - Math.sin(Math.min(1, k / 0.62) * Math.PI) * 16;
    },
    down() {
      this.hold = true;
    },
    move() {},
    up() {
      this.hold = false;
    },
    update(dt) {
      // The saved biofuel is spent at lift-off, not while the ready screen is showing.
      if (!this.tanked) {
        this.tanked = true;
        zs().fuel = 0;
        save();
      }
      this.t += dt;
      const X = 33;
      this.thrust = (this.hold || keys.has(' ') || keys.has('ArrowUp')) && !this.dead;
      if (this.dead) {
        this.dead += dt;
        this.vy += 170 * dt;
        this.y += this.vy * dt;
        this.speed = Math.max(0, this.speed - 50 * dt);
        if (this.dead > 1.5) this.done = true;
      } else {
        this.vy = clamp(this.vy + (this.thrust ? -230 : 150) * dt, -80, 84);
        this.y += this.vy * dt;
        if (this.y < 30) {
          this.y = 30;
          if (this.vy < 0) this.vy = 0;
        }
        if (this.y > H - 12) {
          this.y = H - 12;
          if (this.vy > 0) this.vy = 0;
        }
        this.speed = Math.min(98, 46 + this.t * 0.55);
        // The engine always burns a little, so drifting is not a way to win.
        this.fuel -= (4.6 + this.t * 0.02 + (this.thrust ? 1.4 : 0)) * dt;
        if (this.fuel <= 0) {
          this.fuel = 0;
          this.dead = 0.001;
          this.vy = -34;
          beeps.over();
          buzz(70);
        } else if (this.fuel < 20) {
          this.beep -= dt;
          if (this.beep <= 0) {
            beeps.tick();
            this.beep = 0.45;
          }
        }
      }
      const dx = this.speed * dt;
      this.dist += dx / 4;
      this.score = Math.floor(this.dist) + this.bonus;
      const alive = !this.dead;
      if (this.note) {
        this.note.t -= dt;
        if (this.note.t <= 0) this.note = null;
      }
      if (this.card && (this.card.t -= dt) <= 0) this.card = null;

      if (alive) {
        this.rockT -= dt;
        if (this.rockT <= 0) {
          this.rocks.push({ x: W + 12, y: rnd(36, H - 14), r: pick([5, 5, 6, 7, 8]), vy: rnd(-7, 7), v: rint(0, 2) });
          this.rockT = lerp(1.25, 0.5, clamp(this.t / 80, 0, 1)) * rnd(0.7, 1.3);
        }
        this.dropT -= dt;
        if (this.dropT <= 0) {
          const y0 = rnd(44, H - 30),
            kind = rint(0, 2),
            n = kind === 0 ? 1 : kind === 1 ? 3 : 4;
          for (let i = 0; i < n; i++) this.drops.push({ x: W + 8 + i * 13, y: y0 + (kind === 2 ? Math.sin(i * 1.1) * 14 : 0), ph: rnd(TAU) });
          this.dropT = lerp(1.3, 2.1, clamp(this.t / 90, 0, 1)) * rnd(0.8, 1.25) + (n - 1) * 0.26;
        }
        // Now and then something better drifts by: mostly a golden drop, sometimes a magnet or a shield.
        this.powerT -= dt;
        if (this.powerT <= 0) {
          const roll = Math.random();
          this.powers.push({ kind: roll < 0.5 ? 'gold' : roll < 0.78 || this.shield ? 'magnet' : 'shield', x: W + 10, y: rnd(48, H - 34), ph: rnd(TAU) });
          this.powerT = rnd(7, 11);
        }
        if (!this.planet && this.dist >= this.nextPlanet) this.planet = { k: this.stamps.length % TRIPS.length, x: W + 26, y: rnd(74, H - 56), got: false };
      }

      if (this.planet) {
        const p = this.planet;
        p.x -= dx * 0.75;
        if (alive && !p.got && dist(X, this.y, p.x, p.y) < 21) {
          p.got = true;
          const visits = this.stamps.filter((k) => k === p.k).length;
          this.stamps.push(p.k);
          this.bonus += 50;
          this.fuel = Math.min(100, this.fuel + 20);
          // The postcard lands on the half of the screen away from the rocket, to leave its path clear.
          this.card = { k: p.k, gift: souvenir(p.k, visits), t: 2.4, low: this.y < 112 };
          beeps.win();
          buzz(25);
          burst(p.x, p.y, [P.y, '#ffffff', P.p], 20, 70, 0.7);
          pop(p.x, p.y - 22, '+50', P.y);
          // All seven planets of the guide's travel list: a grand tour, and round again.
          if (this.stamps.length % TRIPS.length === 0) {
            this.tours++;
            this.bonus += 150;
            this.note = { str: 'GRAND TOUR! +150', t: 2.8 };
            if (this.card) this.card.t = Math.min(this.card.t, 1.2);
            fx.shake = 0.3;
            burst(X + 20, this.y, [P.y, P.p, P.s, P.l, '#ffffff'], 40, 110, 1, 40);
          }
        }
        if (p.x < -30) {
          this.planet = null;
          this.nextPlanet = this.dist + 210;
        }
      }
      for (const r of this.rocks) {
        r.x -= dx * 1.15;
        r.y += r.vy * dt;
        if (alive && this.inv <= 0 && dist(X, this.y, r.x, r.y) < r.r + 5) {
          r.hit = true;
          this.inv = 1;
          if (this.shield) {
            // The shield takes the knock and pops.
            this.shield = false;
            beeps.soft();
            buzz(20);
            burst(X, this.y, [P.s, '#ffffff', P.b], 16, 70, 0.5);
            pop(X + 12, this.y - 12, 'SAVED!', P.s);
          } else {
            this.fuel = Math.max(0.5, this.fuel - 14);
            fx.shake = 0.25;
            beeps.hit();
            buzz(40);
          }
          burst(r.x, r.y, ['#9aa7b0', '#5f6b75', '#ffffff'], 12, 60, 0.5);
        } else if (alive && this.inv <= 0 && !r.near && r.x < X && r.x > X - 9 && Math.abs(r.y - this.y) < r.r + 13) {
          // A rock that slips past with almost no room to spare is worth a little.
          r.near = true;
          this.bonus += 5;
          beeps.tick();
          pop(X + 12, this.y - 12, 'CLOSE! +5', '#ffffff');
        }
      }
      this.rocks = this.rocks.filter((r) => r.x > -16 && !r.hit);
      this.inv = Math.max(0, this.inv - dt);
      for (const d of this.drops) {
        d.x -= dx;
        const far = dist(X, this.y, d.x, d.y);
        if (alive && this.magnet > 0 && far < 62 && far > 1) {
          d.x += ((X - d.x) / far) * 95 * dt;
          d.y += ((this.y - d.y) / far) * 95 * dt;
        }
        if (alive && far < 10) {
          d.got = true;
          this.fuel = Math.min(100, this.fuel + 6);
          this.combo = this.comboT > 0 ? this.combo + 1 : 0;
          this.comboT = 0.9;
          beeps.pick(Math.min(this.combo, 8));
          burst(d.x, d.y, ['#b8e36b', '#57b85a', '#ffffff'], 5, 30, 0.35);
          // Every fifth drop of an unbroken chain pays a bonus.
          if (this.combo % 5 === 4) {
            this.bonus += 10;
            pop(X + 14, this.y - 12, 'X' + (this.combo + 1) + ' +10', P.l);
          }
        }
      }
      this.drops = this.drops.filter((d) => d.x > -8 && !d.got);
      for (const q of this.powers) {
        q.x -= dx;
        if (!alive || dist(X, this.y, q.x, q.y) >= 12) continue;
        q.got = true;
        beeps.good();
        buzz(15);
        if (q.kind === 'gold') {
          this.fuel = Math.min(100, this.fuel + 14);
          this.bonus += 20;
          pop(q.x, q.y - 10, '+20', P.y);
          burst(q.x, q.y, [P.y, '#ffffff', '#fff6bf'], 12, 60, 0.5);
        } else if (q.kind === 'magnet') {
          this.magnet = 7;
          this.note = { str: 'MAGNET!', t: 1.4 };
          burst(q.x, q.y, [P.r, '#ffffff'], 10, 50, 0.4);
        } else {
          this.shield = true;
          this.note = { str: 'SHIELD!', t: 1.4 };
          burst(q.x, q.y, [P.s, '#ffffff'], 10, 50, 0.4);
        }
      }
      this.powers = this.powers.filter((q) => q.x > -10 && !q.got);
      this.magnet = Math.max(0, this.magnet - dt);
      this.comboT -= dt;
      if (!reduced && this.thrust && Math.random() < dt * 45) this.puffs.push({ x: 22, y: this.y + rnd(-1.5, 1.5), life: 0.42, max: 0.42 });
      for (const p of this.puffs) {
        p.x -= (40 + this.speed * 0.6) * dt;
        p.life -= dt;
      }
      this.puffs = this.puffs.filter((p) => p.life > 0);
    },
    draw(c) {
      const t = reduced ? 1 : this.t, drift = reduced ? 0 : this.dist;
      spaceBack(c, drift * 2.2);
      drawStars(c, t, drift * 2.2);
      // Far-off worlds drift by slowly, a shooting star now and then, and streaks once the rocket is fast.
      const far1 = W + 24 - ((drift * 0.55) % (W + 110)),
        far2 = W + 40 - ((drift * 0.3 + 150) % (W + 170)),
        big = once('farBig', () => ballArt(8, '#3e4396', '#5d63bb', '#262a68', '#7a80cc')),
        small = once('farSmall', () => ballArt(5, '#2b5290', '#4a7fc0', '#1c3362'));
      c.drawImage(big, Math.round(far1) - (big.width >> 1), 176 - (big.height >> 1));
      c.drawImage(small, Math.round(far2) - (small.width >> 1), 54 - (small.height >> 1));
      const shoot = t % 9;
      if (shoot < 0.45 && !reduced) line(c, W - shoot * 240, 34 + shoot * 70, W - shoot * 240 + 9, 31 + shoot * 70, '#ffffff');
      if (this.speed > 60 && !this.dead && !reduced) {
        const n = Math.min(12, Math.floor((this.speed - 56) / 3)),
          stretch = Math.min(13, 3 + Math.floor((this.speed - 60) * 0.28));
        for (let i = 0; i < n; i++) {
          const x = W - ((t * (210 + this.speed * 1.4) + i * 47) % (W + 30)),
            y = 27 + ((i * 53 + Math.floor(t * 2) * 17) % (H - 42));
          R(c, x, y, stretch + (i % 3), 1, i % 4 ? 'rgba(255,255,255,.28)' : 'rgba(153,220,255,.4)');
        }
      }
      // Lift-off: the rocket leaves from its own New Tamagotchi Planet, which falls behind as it flies, as the device's
      // travel scene begins (Bandai's capture, gif_care02.gif, where the rocket takes off from the planet).
      const home = 4 - this.dist * 2.4;
      if (home > -WORLD_R - 6) {
        c.drawImage(worldCv, Math.round(home) - WORLD_R - 1, 118 - WORLD_R - 1);
        worldFace(c, Math.round(home), 118, t);
      }
      if (this.planet) {
        const p = this.planet;
        if (p.x > W + 10 && !p.got) {
          const ry = clamp(Math.round(p.y), 32, H - 18);
          blob(c, W - 7, ry, 3, 3, TRIPS[p.k][3], '#ffffff');
          R(c, W - 3, ry - 1, 2, 3, '#ffffff');
        } else {
          c.drawImage(DEST[p.k], Math.round(p.x) - 20, Math.round(p.y) - 20);
          if (!p.got) {
            const rr = 19 + Math.round(Math.sin(t * 6));
            dots(c, p.x, p.y, rr, '#ffffff', 26, t);
          }
        }
      }
      for (const d of this.drops) {
        const y = d.y + (reduced ? 0 : Math.sin(t * 5 + d.ph) * 1.5);
        if (this.magnet > 0 && dist(33, this.y, d.x, y) < 62) {
          // A short tail on the moving fuel shows the magnet pulling it toward the ship.
          const angle = Math.atan2(y - this.y, d.x - 33);
          line(c, d.x + Math.cos(angle) * 5, y + Math.sin(angle) * 5, d.x + Math.cos(angle) * 9, y + Math.sin(angle) * 9, '#d1a7bc');
        }
        spr(c, S.drop, d.x, y);
      }
      for (const q of this.powers) {
        const y = q.y + Math.sin(t * 4 + q.ph) * 2;
        dots(c, q.x, y, 8 + (Math.floor(t * 6) % 2), q.kind === 'gold' ? '#fff6bf' : q.kind === 'magnet' ? '#ff9aa2' : '#bfe6ff', 10, t * 2);
        spr(c, q.kind === 'gold' ? S.dropGold : q.kind === 'magnet' ? S.magnet : S.shield, q.x, y);
      }
      for (const r of this.rocks) spr(c, ROCKS[r.r][r.v], r.x, r.y);
      for (const p of this.puffs) {
        const k = p.life / p.max;
        R(c, p.x, p.y - (k > 0.5 ? 1 : 0), k > 0.5 ? 2 : 1, k > 0.5 ? 2 : 1, k > 0.6 ? '#ffd23f' : k > 0.3 ? '#f58a3c' : '#8792a0');
      }
      {
        const y = Math.round(this.y);
        flightRocket(c, 32, y, this.thrust, t, this.speed > 64);
        // Keep the ship visible throughout the brief post-hit grace period.
        if (this.inv > 0) dots(c, 32, y, 12, '#feb792', 12, reduced ? 0 : t);
        if (this.shield) dots(c, 32, y, 11, Math.floor(t * 6) % 2 ? '#bfe6ff' : P.s, 20, t * 2);
        if (this.magnet > 0 && (reduced || this.magnet > 1.5 || Math.floor(t * 4) % 2)) dots(c, 32, y, 13 + (Math.floor(t * 9) % 3), '#ff9aa2', 12, -t * 3);
        if (this.dead) {
          R(c, 30, y - 8 - (Math.floor(this.dead * 10) % 3), 2, 2, '#8792a0');
        }
      }
      // On-screen gauges: fuel bar, distance, one stamp per planet visited
      const f = this.fuel / 100;
      spr(c, S.drop, 8, 9);
      R(c, 13, 5, 54, 6, P.k);
      R(c, 14, 4, 52, 8, P.k);
      R(c, 14, 5, 1, 6, '#9fb1c4');
      R(c, 65, 5, 1, 6, '#9fb1c4');
      R(c, 15, 5, 50, 6, '#243043');
      R(c, 15, 5, Math.round(50 * f), 6, f > 0.5 ? '#8ee06a' : f > 0.2 ? '#ffd23f' : '#e5484d');
      R(c, 15, 5, Math.round(50 * f), 1, 'rgba(255,255,255,.45)');
      for (let i = 1; i < 5; i++) R(c, 14 + i * 10, 8, 1, 3, '#243043');
      if (f <= 0.2 && !this.dead) text(c, 'LOW', 69, 5, '#ffc78e', { outline: P.k });
      text(c, this.score, 129, 5, '#ffffff', { align: 'right', outline: P.k });
      const lit = this.stamps.length ? ((this.stamps.length - 1) % TRIPS.length) + 1 : 0;
      for (let i = 0; i < TRIPS.length; i++) {
        const got = lit > i;
        blob(c, 17 + i * 8, 18, 2, 2, got ? TRIPS[i][3] : '#2b3270', got ? '#ffffff' : '#4a5296');
      }
      if (this.tours) text(c, 'X' + (this.tours + 1), 75, 15, P.y, { outline: P.k });
      if (this.card) postcard(c, this.card, t);
      if (this.note) text(c, this.note.str, 75, this.card ? 64 : 28, P.y, { align: 'center', outline: P.k });
    },
  };
  // A planet visited sends a postcard: its name and the souvenir that a trip there brings home. The souvenirs are the
  // guide's travel list (TRAVEL_PAIRS in play-data.js, from Neo_Mametchi's travel chart). Each planet has two, and a
  // second visit in a round brings the second, as repeat trips complete the pair on the device.
  function souvenir(k, visits) {
    const gifts = TRAVEL_PAIRS[ORIGINAL_TRIPS[k]][1];
    return gifts[visits % gifts.length];
  }
  function postcard(c, card, t) {
    const [name, base] = TRIPS[card.k],
      life = 2.4 - card.t,
      k = reduced ? 1 : ease(clamp(Math.min(life / 0.25, card.t / 0.25), 0, 1)),
      gift = card.gift ? card.gift.toUpperCase() : '',
      w = Math.max(textW(name), textW(gift)) + 30,
      x = Math.round(75 - w / 2) + 6,
      y = card.low ? Math.round(H - 38 + (1 - k) * 46) : Math.round(25 - (1 - k) * 40);
    R(c, x + 2, y + 2, w, 30, 'rgba(16,32,42,.45)');
    R(c, x, y - 1, w, 32, P.k);
    R(c, x - 1, y, w + 2, 30, P.k);
    R(c, x, y, w, 30, P.c);
    // an airmail edge in the planet's colour
    for (let i = 0; i < w; i += 6) {
      R(c, x + i, y, 3, 2, base);
      R(c, x + i + 3, y, 3, 2, '#ffffff');
      R(c, x + i, y + 28, 3, 2, '#ffffff');
      R(c, x + i + 3, y + 28, 3, 2, base);
    }
    if (!packPicture(c, localArt?.role('water', 't' + card.k), 0, x + 1, y + 14, 40))
      c.drawImage(DEST[card.k], x - 19, y - 6);
    text(c, name, x + 20, y + 6, '#173f3d');
    if (gift) {
      spr(c, S.gift, x + 23, y + 20);
      text(c, gift, x + 29, y + 17, '#a64412');
    }
    if (!reduced && Math.floor(t * 8) % 2) R(c, x + w - 4, y + 4, 1, 1, P.y);
  }

  /* ---------- Field level: Poop Scoop ---------- */
  // Scoop poop before it goes dark. Fresh poop becomes biofuel for the rocket; dark poop does not count,
  // as in the guide's missions. Six dark poops at once ends the round: that number is this game's own rule.
  // The flush: a sheet of water with a foaming front, moving left, and a helper Tama behind it pushing a tall wiper.
  function flushWater(c, sx, t) {
    // As Bandai's how-to picture of cleaning poop draws it: a narrow bright column of water, outlined dark,
    // with white zigzag ripples running down it, pushed along by a helper Tama on a green pole.
    const top = 62,
      x = Math.round(sx),
      ph = reduced ? 0 : Math.floor(t * 18);
    // the wet grass just behind the front
    R(c, x + 9, top, 10, H - top, 'rgba(124,200,242,.24)');
    R(c, x + 19, top, 8, H - top, 'rgba(124,200,242,.1)');
    R(c, x - 1, top - 2, 1, H - top + 2, '#1f3c6e');
    R(c, x, top - 2, 8, H - top + 2, '#69c1f2');
    R(c, x + 8, top - 2, 1, H - top + 2, '#1f3c6e');
    R(c, x, top - 3, 8, 1, '#1f3c6e');
    for (let y = top; y < H; y++) {
      const k = (y - ph + 600) % 6,
        off = k < 3 ? k : 6 - k;
      R(c, x + off, y, 1, 1, '#ffffff');
      R(c, x + 4 + off, y, 1, 1, '#d8f1ff');
    }
    const hy = 150,
      hx = x + 26;
    line(c, x + 9, hy - 17, hx - 5, hy - 8, P.k);
    line(c, x + 9, hy - 16, hx - 5, hy - 7, '#5cc46a');
    drawTama(c, hx, hy, { r: 8, type: 'baby', t, step: true, look: -1, face: 'happy', ph: 1 });
    if (!reduced && Math.floor(t * 6) % 2) {
      R(c, x - 3, top + 18, 1, 2, '#ffffff');
      R(c, x - 5, top + 70, 1, 2, '#ffffff');
      R(c, x - 2, top + 120, 1, 2, '#ffffff');
    }
  }
  // The little wind pump sits beyond the playable grass. Its vanes turn against the skyline.
  function windPump(c, x, y, t) {
    tri(c, x - 4, y, x + 4, y, x, y - 15, '#617d79');
    line(c, x - 3, y, x, y - 14, '#e7dfc1');
    R(c, x - 2, y - 5, 4, 1, '#aec7ae');
    for (let i = 0; i < 4; i++) {
      const a = (reduced ? 0.35 : t * 0.85) + i * Math.PI / 2;
      const dx = Math.cos(a), dy = Math.sin(a), hub = y - 14;
      tri(c, x + dx * 2, hub + dy * 2, x + dx * 8, hub + dy * 8, x + dx * 7 - dy * 2, hub + dy * 7 + dx * 2, '#e9e6cd');
      line(c, x + dx * 3, hub + dy * 3, x + dx * 8, hub + dy * 8, '#658888');
    }
    R(c, x - 1, y - 15, 3, 3, '#b97750');
  }

  const Field = {
    id: 'scoop',
    name: 'POOP SCOOP',
    hint: 'tap',
    stars: [40, 110, 200],
    fact: ['LEFTOVER POOP CAN', 'MAKE A TAMA SICK.'],
    init() {
      Object.assign(this, {
        t: 0,
        score: 0,
        poops: [
          { x: 52, y: 128, age: 0 },
          { x: 100, y: 164, age: 0 },
        ],
        fly: [],
        splashes: [],
        spawnT: 0.3,
        egg: null,
        eggT: rnd(9, 13),
        bank: 0,
        combo: 0,
        comboT: 0,
        sick: 0,
        done: false,
        dark: 0,
        press: false,
        px: 0,
        py: 0,
        tankPulse: 0,
        cur: null,
        broom: null, // a water drop to tap: it flushes the whole field, as Clean Poop does on the device
        broomT: rnd(20, 28),
        sweep: null,
        quick: 0,
        taps: [], // rings where a tap found nothing
      });
      this.cr = ['cat', 'rabbit', 'lizard', 'baby'].map((type, i) => ({
        type,
        x: 28 + i * 32,
        y: 92 + (i % 2) * 70,
        tx: 0,
        ty: 0,
        pause: rnd(0.2, 1),
        spd: rnd(13, 19),
        dir: 1,
        squat: 0,
        ph: rnd(TAU),
      }));
      this.cr.forEach((k) => this.retarget(k));
    },
    retarget(k) {
      k.tx = rnd(14, W - 14);
      k.ty = rnd(74, H - 12);
    },
    // More Tamas wander in as the round goes on.
    join() {
      const left = Math.random() < 0.5,
        k = {
          type: pick(['cat', 'rabbit', 'lizard', 'baby']),
          x: left ? -8 : W + 8,
          y: rnd(80, H - 16),
          tx: 0,
          ty: 0,
          pause: 0,
          spd: rnd(15, 21),
          dir: left ? 1 : -1,
          squat: 0,
          ph: rnd(TAU),
        };
      this.retarget(k);
      this.cr.push(k);
    },
    drop(k) {
      if (this.poops.length >= 40) return;
      let x = clamp(k.x - k.dir * 7, 8, W - 8),
        y = k.y + 1;
      if (this.poops.some((q) => dist(x, y, q.x, q.y) < 9)) {
        const a = rnd(TAU);
        x = clamp(x + Math.cos(a) * 12, 8, W - 8);
        y = clamp(y + Math.sin(a) * 12, 72, H - 6);
      }
      // One in a dozen is golden: worth more points and more biofuel.
      this.poops.push({ x, y, age: 0, gold: this.t > 6 && Math.random() < 0.085 });
    },
    // One poop picked up, by the hand or by the flush.
    collect(p) {
      p.gone = true;
      this.score += p.gold && !p.dark ? 3 : 1;
      if (p.dark) burst(p.x, p.y - 4, ['#5a3a28', '#86573a', '#6f9a3d'], 7, 30, 0.4);
      else {
        this.bank += p.gold ? 3 : 1;
        this.tankPulse = 0.2;
        this.splashes.push({ x: p.x, y: p.y - 4, t: 0, gold: !!p.gold });
        if (this.splashes.length > 10) this.splashes.shift();
        if (!reduced) this.fly.push({ x: p.x, y: p.y - 4, t: 0, gold: p.gold });
        burst(p.x, p.y - 4, p.gold ? [P.y, '#ffffff', '#fff6bf'] : ['#ffffff', '#b8e36b'], p.gold ? 10 : 4, p.gold ? 44 : 26, 0.3);
        if (p.gold) pop(p.x, p.y - 16, '+3', P.y);
      }
    },
    down(p) {
      this.cur = null;
      this.press = true;
      this.px = p.x;
      this.py = p.y;
      const was = this.score,
        flush = this.sweep;
      this.scoop(p.x, p.y);
      // A tap that finds nothing leaves a small ring, so a finger can see where it landed.
      if (this.score === was && this.sweep === flush && !this.sick) {
        this.taps.push({ x: p.x, y: p.y, t: 0 });
        if (this.taps.length > 4) this.taps.shift();
      }
    },
    move(p, pressed, previous) {
      if (pressed) {
        // A fast swipe can arrive as just two pointer events. Scoop the space between them too.
        const start = previous || { x: this.px, y: this.py };
        const steps = Math.ceil(dist(start.x, start.y, p.x, p.y) / 8);
        for (let i = 1; i < steps; i++) this.scoop(lerp(start.x, p.x, i / steps), lerp(start.y, p.y, i / steps));
        this.px = p.x;
        this.py = p.y;
        this.scoop(p.x, p.y);
      }
    },
    up() {
      this.press = false;
    },
    scoop(x, y) {
      if (this.sick) return;
      for (const p of this.poops) {
        if (dist(x, y, p.x, p.y - 4) >= 12) continue;
        this.collect(p);
        this.combo = this.comboT > 0 ? this.combo + 1 : 0;
        this.comboT = 0.8;
        beeps.pick(Math.min(this.combo, 9));
        buzz(8);
        // A long unbroken run of scoops pays a little extra every tenth one.
        if (this.combo % 10 === 9) {
          this.score += 2;
          pop(p.x, p.y - 16, 'X' + (this.combo + 1) + ' +2', P.l);
        }
      }
      this.poops = this.poops.filter((p) => !p.gone);
      // Caught just in time: tap a Tama while it squats and it holds on, as when a Shirotama tidies up at once on the device.
      for (const k of this.cr) {
        if (k.squat <= 0 || dist(x, y, k.x, k.y - 6) >= 11) continue;
        k.squat = 0;
        k.pause = 0.5;
        k.hop = 0.35;
        this.retarget(k);
        this.score += 2;
        this.bank++;
        this.quick++;
        this.tankPulse = 0.2;
        beeps.good();
        buzz(12);
        burst(k.x, k.y - 8, ['#ffffff', P.y], 8, 40, 0.35);
        pop(k.x, k.y - 20, 'QUICK! +2', '#ffffff');
      }
      if (this.broom && dist(x, y, this.broom.x, this.broom.y - 5) < 13) {
        this.sweep = { x: W + 14, t: 0 };
        this.broom = null;
        beeps.win();
        buzz(25);
      }
      if (this.egg && dist(x, y, this.egg.x, this.egg.y - 5) < 12) {
        this.score += 5;
        this.bank += 5;
        beeps.win();
        buzz(20);
        burst(this.egg.x, this.egg.y - 5, [P.y, '#ffffff'], 16, 60, 0.6);
        pop(this.egg.x, this.egg.y - 18, '+5', P.y);
        this.egg = null;
      }
    },
    update(dt) {
      this.t += dt;
      this.tankPulse = Math.max(0, this.tankPulse - dt);
      for (const f of this.fly) f.t += dt / 0.45;
      for (const s of this.splashes) s.t += dt;
      this.splashes = this.splashes.filter((s) => s.t < 0.42);
      for (const q of this.taps) q.t += dt;
      this.taps = this.taps.filter((q) => q.t < 0.35);
      for (const k of this.cr) {
        k.hop = Math.max(0, (k.hop || 0) - dt);
        k.pushed = Math.max(0, (k.pushed || 0) - dt);
      }
      this.fly = this.fly.filter((f) => f.t < 1);
      if (this.sick) {
        this.sick += dt;
        if (this.sick > 1.7) this.done = true;
        return;
      }
      const T = this.t,
        fresh = Math.max(1.5, 5.6 - T * 0.035);
      if (this.cr.length < 4 + Math.min(3, Math.floor(T / 30))) this.join();
      for (const k of this.cr) {
        if (k.squat > 0) {
          k.squat -= dt;
          if (k.squat <= 0) {
            this.drop(k);
            k.pause = 0;
            this.retarget(k);
          }
          continue;
        }
        if (k.pause > 0) {
          k.pause -= dt;
          continue;
        }
        const dx = k.tx - k.x,
          dy = k.ty - k.y,
          d = Math.hypot(dx, dy);
        if (d < 2) {
          k.pause = rnd(0.3, 1.3);
          this.retarget(k);
        } else {
          k.x += (dx / d) * k.spd * dt;
          k.y += (dy / d) * k.spd * dt;
          k.dir = dx < 0 ? -1 : 1;
        }
      }
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        const free = this.cr.filter((k) => k.squat <= 0 && k.x > 10 && k.x < W - 10),
          walking = free.filter((k) => k.pause <= 0);
        if (free.length) pick(walking.length ? walking : free).squat = 0.45;
        this.spawnT = Math.max(0.1, 1.45 * Math.exp(-T / 62)) * rnd(0.75, 1.25);
      }
      for (const p of this.poops) {
        p.age += dt;
        p.dark = p.age >= fresh;
        p.warn = !p.dark && p.age > fresh * 0.7;
      }
      this.eggT -= dt;
      if (!this.egg && this.eggT <= 0) {
        this.egg = { x: rnd(16, W - 16), y: rnd(80, H - 16), life: 3.6 };
        this.eggT = rnd(11, 16);
      }
      if (this.egg) {
        this.egg.life -= dt;
        if (this.egg.life <= 0) this.egg = null;
      }
      // A water drop turns up when the field is getting busy. Tap it and the field is flushed, as Clean Poop does on
      // the device: a sheet of water crosses from the right, each poop goes as the water reaches it, and a helper follows
      // with a tall wiper. Bandai's manual, p. 15: "Clean the poop by flushing it with water!", its picture with the
      // wiper pushed in from the right. The water and the helper here are this site's own drawings.
      this.broomT -= dt;
      if (!this.broom && !this.sweep && this.broomT <= 0 && this.poops.length >= 5) {
        this.broom = { x: rnd(18, W - 18), y: rnd(86, H - 14), life: 4.5 };
        this.broomT = rnd(22, 32);
      }
      if (this.broom && (this.broom.life -= dt) <= 0) this.broom = null;
      if (this.sweep) {
        this.sweep.x -= 170 * dt;
        this.sweep.t += dt;
        let swept = 0;
        for (const p of this.poops)
          if (!p.gone && p.x > this.sweep.x - 4) {
            this.collect(p);
            swept++;
          }
        if (swept) {
          beeps.pick(4);
          this.poops = this.poops.filter((p) => !p.gone);
        }
        // Tamas in its way are shoved along in front of the water, surprised, and off the field; others wander back in.
        // Bandai's capture of Clean Poop (gif_travel_01.gif) shows the wall of water pushing a Tama off the left edge.
        for (const k of this.cr)
          if (k.x > this.sweep.x - 8 && k.x < this.sweep.x + 14) {
            k.x = this.sweep.x - 8;
            k.squat = 0;
            k.pause = 0.3;
            k.pushed = 0.4;
            k.dir = -1;
          }
        this.cr = this.cr.filter((k) => k.x > -12);
        if (Math.random() < dt * 34) burst(this.sweep.x - 2, rnd(70, H - 6), ['#ffffff', '#bfe6ff', '#7cc8f2'], 1, 22, 0.32);
        if (this.sweep.x < -60) this.sweep = null;
      }
      this.comboT -= dt;
      // Keyboard play: the arrow keys steer a scooping hand.
      const kx = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0),
        ky = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
      if ((kx || ky) && !this.cur) this.cur = { x: 75, y: 140 };
      if (this.cur) {
        this.cur.x = clamp(this.cur.x + kx * 125 * dt, 6, W - 6);
        this.cur.y = clamp(this.cur.y + ky * 125 * dt, 62, H - 4);
        this.scoop(this.cur.x, this.cur.y);
      }
      if (this.press) this.scoop(this.px, this.py);
      // Water and the scooping hand can clear a sixth decayed poop in the same frame.
      const dark = this.poops.filter((p) => p.dark).length;
      if (dark > this.dark) beeps.soft();
      this.dark = dark;
      if (dark >= 6) {
        this.sick = 0.001;
        this.press = false;
        beeps.over();
        buzz(90);
        fx.shake = 0.4;
      }
    },
    draw(c) {
      const t = reduced ? 1 : this.t,
        late = clamp((this.t - 30) / 90, 0, 1); // the afternoon wears on as the round does
      skyFade(c, 0, 54, ['#9fd8fb', '#e2f6ff'], ['#ffb98c', '#ffe9c6'], late);
      const sunX = 30 + late * 64,
        sunY = 22 + late * 16;
      glow(c, sunX, sunY, 8, 'rgba(255,238,180,.32)');
      disc(c, sunX, sunY, 8, 8, mix('#fff3b0', '#ffd08a', late));
      disc(c, sunX, sunY, 6, 6, mix('#ffe066', '#ff9a4a', late));
      R(c, sunX - 3, sunY - 4, 3, 2, mix('#fff8d0', '#ffd9a8', late));
      mountains(c, 54, 0.8, mixHex('#b4c9e6', '#d9b2b8', late), mixHex('#98b0d6', '#b998ad', late), mixHex('#f4f8ff', '#ffe9dc', late), mixHex('#d2def0', '#e3c6c6', late));
      cloud(c, ((t * 3) % (W + 50)) - 25, 30);
      cloud(c, ((t * 1.7 + 80) % (W + 60)) - 30, 16, '#f4fbff', '#dcebf5');
      birds(c, t, 12);
      hill(c, 24, 60, 44, 16, '#5fb878', '#86cf8e', [0.6, 2.4]);
      hill(c, 104, 62, 50, 18, '#4fa86c', '#78c48a', [2.2, 2.7]);
      volcano(c, 112, 52, t);
      windPump(c, 44, 52, t);
      ground(c, 54);
      // Far pasture wooden rail fence and sunlit brook bend (above the playable grass)
      R(c, 56, 51, 38, 1, '#f4efe2');
      R(c, 56, 53, 38, 1, '#d8ceb8');
      for (let fx = 58; fx <= 92; fx += 8) R(c, fx, 49, 2, 6, '#b89b78');
      disc(c, 123, 58, 11, 2.5, '#58b6ef');
      R(c, 118 + (reduced ? 0 : Math.round(Math.sin(t * 2) * 2)), 58, 5, 1, '#d9f2ff');
      tree(c, 13, 70);
      tree(c, 139, 66);
      // Flowers in the grass, and two butterflies.
      for (let i = 0; i < 9; i++) {
        const fx0 = 9 + ((i * 53) % (W - 18)),
          fy = 84 + ((i * 37) % (H - 96)),
          col = ['#ffffff', '#ffd23f', '#f58fb0'][i % 3],
          sway = Math.round(Math.sin(t * 1.5 + i));
        R(c, fx0, fy, 1, 3, '#57b85a');
        R(c, fx0 - 1 + sway, fy - 2, 3, 1, col);
        R(c, fx0 + sway, fy - 3, 1, 3, col);
        R(c, fx0 + sway, fy - 2, 1, 1, '#f58a3c');
      }
      for (let i = 0; i < 2; i++) {
        const a = t * (0.7 + i * 0.25) + i * 3,
          bx = 75 + Math.cos(a) * (48 - i * 14) + Math.sin(a * 2.3) * 6,
          by = 96 + i * 50 + Math.sin(a * 1.7) * 14,
          open = Math.floor(t * 9 + i) % 2;
        R(c, bx - (open ? 2 : 1), by - 1, open ? 2 : 1, 2, i ? '#f58fb0' : '#7cc8f2');
        R(c, bx + 1, by - 1, open ? 2 : 1, 2, i ? '#f58fb0' : '#7cc8f2');
        R(c, bx, by - 1, 1, 3, P.k);
      }
      const list = [];
      for (const p of this.poops)
        list.push({
          y: p.y,
          f: () => {
            const wob = p.warn && !reduced ? Math.round(Math.sin(t * 24)) : 0,
              drop = Math.max(0, 1 - p.age / 0.14) * 4;
            const py = p.y - 5 - drop;
            // Gold is an arcade bonus with its own artwork. The pack has fresh and decayed palettes.
            const pack = (p.dark || !p.gold) && localArt?.role('water', 'poop', p.dark ? 1 : 0);
            if (!packPicture(c, pack, reduced ? 0 : Math.floor(t * 2), p.x + wob, py, 13))
              spr(c, p.dark ? S.poopDark : p.gold ? S.poopGold : S.poop, p.x + wob, py);
            if (!p.dark && !p.warn && !p.gold) stink(c, p.x, p.y - 12 - drop, t + p.x * 0.37);
            if (p.warn) {
              // Two amber ticks remain readable when motion is reduced.
              R(c, p.x - 8, p.y - 7, 1, 3, '#a44c19');
              R(c, p.x + 7, p.y - 7, 1, 3, '#a44c19');
            }
            if (p.gold && !p.dark) {
              dots(c, p.x, p.y - 5, 9 + (Math.floor(t * 6) % 2), 'rgba(255,255,255,.7)', 12, t * 2);
              const a = t * 5 + p.x;
              R(c, p.x + Math.cos(a) * 8, p.y - 6 + Math.sin(a) * 6, 1, 1, '#ffffff');
              R(c, p.x - Math.cos(a) * 8, p.y - 6 - Math.sin(a) * 6, 1, 1, '#fff6bf');
            }
            if (p.dark) {
              for (let i = 0; i < 2; i++) {
                const a = t * 6 + i * Math.PI + p.x;
                R(c, p.x + Math.cos(a) * 8, p.y - 11 + Math.sin(a * 1.3) * 3, 1, 1, P.k);
              }
              const s = Math.floor(t * 4 + p.x) % 2;
              R(c, p.x - 3 + s, p.y - 15, 1, 2, '#6f9a3d');
              R(c, p.x + 2 - s, p.y - 16, 1, 2, '#6f9a3d');
            }
          },
        });
      for (const k of this.cr)
        list.push({
          y: k.y,
          f: () => {
            const hop = k.hop > 0 ? Math.abs(Math.sin(k.hop * 18)) * 5 : 0;
            disc(c, k.x, k.y + 1, 6 - hop * 0.45, 1, 'rgba(37,75,52,.28)');
            c.save();
            c.translate(Math.round(k.x), 0);
            // Our animals' tails point right. Turn the whole silhouette so it follows the walk.
            c.scale(-k.dir, 1);
            drawTama(c, 0, k.y - hop, {
              r: 6,
              type: k.type,
              t: t + k.ph,
              ph: k.ph,
              step: k.squat <= 0 && k.pause <= 0 && !this.sick,
              squash: k.squat > 0 ? 0.2 : 0,
              face: this.sick ? 'sick' : k.squat > 0 ? 'eat' : k.hop > 0 || k.pushed > 0 ? 'wow' : 'happy',
            });
            c.restore();
            // The tell: a Tama about to poop shows it. Quick fingers can stop it.
            if (k.squat > 0 && !this.sick) text(c, '!', k.x + 7, k.y - 22, '#e5484d', { outline: '#ffffff' });
          },
        });
      if (this.broom) {
        const b = this.broom;
        list.push({
          y: b.y,
          f: () => {
            if (!reduced && b.life < 1 && Math.floor(b.life * 4) % 2) return;
            dots(c, b.x, b.y - 6, 9 + (Math.floor(t * 6) % 2), '#ffffff', 12, t * 2);
            spr(c, S.broom, b.x, b.y - 6 - Math.abs(Math.sin(t * 5)) * 2);
          },
        });
      }
      if (this.egg) {
        const e = this.egg;
        list.push({
          y: e.y,
          f: () => {
            if (!reduced && e.life < 1 && Math.floor(e.life * 4) % 2) return;
            disc(c, e.x, e.y + 1, 7, 2, 'rgba(255,224,102,.42)');
            spr(c, S.egg, e.x, e.y - 5 - Math.abs(Math.sin(t * 6)) * 2);
            const a = t * 4;
            R(c, e.x + Math.cos(a) * 9, e.y - 6 + Math.sin(a) * 7, 1, 1, '#ffffff');
            R(c, e.x - Math.cos(a) * 9, e.y - 6 - Math.sin(a) * 7, 1, 1, '#ffffff');
          },
        });
      }
      list.sort((a, b) => a.y - b.y).forEach((o) => o.f());
      for (const s of this.splashes) {
        const k = reduced ? 0.35 : clamp(s.t / 0.42, 0, 1),
          r = reduced ? 4 : 2 + Math.round(k * 9),
          col = s.gold ? '#fff6bf' : '#b8e36b';
        dots(c, s.x, s.y, r, col, 10, Math.PI / 10);
        for (let i = 0; i < 3; i++) {
          const a = i * TAU / 3 + 0.2,
            dx = Math.cos(a),
            dy = Math.sin(a);
          R(c, s.x + dx * (r + 1), s.y + dy * (r + 1), 2, 1, col);
          if (!reduced) {
            const lift = k * (5 + i * 2);
            line(c, s.x + dx * 3, s.y - 1 - lift, s.x + dx * 5, s.y - 4 - lift, 'rgba(255,255,255,' + (0.55 * (1 - k)).toFixed(2) + ')');
          }
        }
      }
      for (const f of this.fly) {
        const k = f.t,
          x = lerp(f.x, 118, k),
          y = lerp(f.y, 8, k) - Math.sin(k * Math.PI) * 24;
        if (!reduced) {
          const behind = Math.max(0, k - 0.07);
          const tx = lerp(f.x, 118, behind), ty = lerp(f.y, 8, behind) - Math.sin(behind * Math.PI) * 24;
          line(c, tx, ty, x, y, f.gold ? '#ffe58b' : '#e2f8ae');
        }
        spr(c, f.gold ? S.poopGold : S.poop, x, y, { scale: k > 0.6 ? 0.5 : 1 });
      }
      for (const q of this.taps) {
        const k = q.t / 0.35;
        dots(c, q.x, q.y, reduced ? 4 : 2 + k * 6, 'rgba(255,255,255,' + (0.85 * (1 - k)).toFixed(2) + ')', 14);
      }
      if (this.sweep) flushWater(c, this.sweep.x, t);
      if (this.cur && !this.sick) drawHand(c, this.cur.x, this.cur.y);
      if (this.dark >= 4 && !this.sick) {
        const col = this.dark >= 5 ? '#ba3b4d' : '#b46b30';
        R(c, 0, 0, W, 2, col);
        R(c, 0, H - 2, W, 2, col);
        R(c, 0, 0, 2, H, col);
        R(c, W - 2, 0, 2, H, col);
      }
      if (this.sick) {
        c.globalAlpha = Math.min(0.45, this.sick * 0.6);
        R(c, 0, 0, W, H, '#5b2a86');
        c.globalAlpha = 1;
        for (let i = 0; i < 5; i++) drawGerm(c, 20 + i * 28, 150 - ((this.sick * 60 + i * 37) % 120), t + i, 3);
      }
      // On-screen gauges: six danger slots, the score, the rocket's biofuel tank
      for (let i = 0; i < 6; i++) {
        const x = 4 + i * 8,
          lit = i < this.dark,
          col = lit ? '#ab2537' : 'rgba(27,42,51,.28)';
        R(c, x + 2, 5, 2, 1, col);
        R(c, x + 1, 6, 4, 2, col);
        R(c, x, 8, 6, 3, col);
      }
      text(c, this.score, 75, 5, '#ffffff', { align: 'center', outline: P.k });
      drawTank(c, 112, 3, (zs().fuel + this.bank) / 100, this.tankPulse);
    },
  };

  /* ---------- Tama level: Feed and Grow ---------- */
  // What a Kid eats decides which Young it becomes. These are Tama Land's three food lines from the guide:
  // meat (Roar), carrot (Toddle) and worms or bugs (Lick). Catch only the food shown in the bubble.
  const LINES = [
    { type: 'cat', food: 'meat', cell: 'Meat', art: ['meat', 'meat'] },
    { type: 'rabbit', food: 'carrot', cell: 'Carrot', art: ['carrot', 'apple'] },
    { type: 'lizard', food: 'bug', cell: 'Worm', art: ['worm', 'bug'] },
  ].map((line) => {
    const branch = ATLAS.fields.land.branches.find((b) => b.food === line.cell);
    const family = FOOD_CELLS.land.find((f) => f.cell === line.cell);
    const ingredients = family.items.filter((i) => i.type === 'Ingredient').sort((a, b) => a.points - b.points);
    return { ...line, ingredients, young: ATLAS.names[branch.id].name };
  });
  function drawIngredient(c, L, portion, x, y) {
    if (!packPicture(c, localArt?.food('water', L.ingredients[portion].id), 0, x, y, 14))
      spr(c, S[L.art[portion]], x, y, { scale: L.cell === 'Meat' ? (portion ? 1.15 : 0.75) : 1 });
  }
  const PET_Y = 203;
  // Growing up takes 2.9 seconds: the cheer, the rainbow and the white shape, the new form among sparkles.
  const EVO = 2.9;
  // The rainbow that fills the screen while a Tama grows up: rings of colour rippling out from it, wavy at the edges,
  // under white swirling arms, painted at half size so its pixels match the art. (cx, cy) is the Tama's middle.
  const evoM = mk(75, 110);
  const EVO_COLS = ['#ffe45c', '#ffa2c8', '#c992f0', '#88a8f6', '#6ad6e6', '#8ae07c'].map(hex);
  let evoImg = null;
  function evoRainbow(c, cx, cy, t, alpha) {
    const img = (evoImg = evoImg || evoM.c.createImageData(75, 110)),
      d = img.data,
      n = EVO_COLS.length;
    for (let y = 0; y < 110; y++)
      for (let x = 0; x < 75; x++) {
        const dx = x * 2 + 1 - cx,
          dy = y * 2 + 1 - cy,
          rr = Math.hypot(dx, dy),
          a = Math.atan2(dy, dx);
        let col = EVO_COLS[(((Math.floor((rr + Math.sin(a * 7 + t * 3) * 2.5) / 9 - t * 2.2)) % n) + n) % n];
        if (rr > 8 && Math.sin(a * 3 + rr * 0.07 - t * 5) > 0.72) col = mixRGB(col, [255, 255, 255], 0.55);
        const i = (y * 75 + x) * 4;
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
        d[i + 3] = 255;
      }
    evoM.c.putImageData(img, 0, 0);
    c.globalAlpha = alpha;
    c.drawImage(evoM.cv, 0, 0, W, H);
    c.globalAlpha = 1;
  }
  const Feed = {
    id: 'feed',
    name: 'FEED AND GROW',
    hint: 'drag',
    stars: [150, 400, 800],
    fact: ['FIVE FOOD POINTS', 'OF ONE TYPE MAKE', 'ONE FOOD CELL.'],
    init() {
      Object.assign(this, {
        x: 75,
        tx: 75,
        score: 0,
        lives: 3,
        t: 0,
        raised: 0,
        items: [],
        spawnT: 0.7,
        done: false,
        end: 0,
        party: 0,
        oops: 0,
        chomp: 0,
        lastX: 75,
        line: -1,
        grow: 0,
        enter: 0,
        ready: true,
        streak: 0, // right foods in a row
        run: 0, // right foods in a row since the last fever
        movedAt: -9, // when the player last steered: runs and fevers are for players, not for a Tama left standing
        lastTx: 75,
        fever: 0, // seconds of fever left: only the right food falls
        reaction: 0,
        comboGlow: 0,
        said: null,
      });
      this.newPet();
    },
    newPet() {
      let i;
      do {
        i = rint(0, 2);
      } while (i === this.line);
      this.line = i;
      this.grow = 0;
      this.enter = 1;
    },
    demo(t) {
      this.tx = 75 + Math.sin(t * 2.6) * 36;
      this.x = this.tx;
      this.t = t;
      this.enter = Math.max(0, 1 - t * 3.5);
    },
    down(p) {
      this.tx = p.x;
    },
    move(p) {
      this.tx = p.x;
    },
    up() {},
    update(dt) {
      this.t += dt;
      this.ready = false;
      if (this.end) {
        this.end += dt;
        if (this.end > 1.6) this.done = true;
        return;
      }
      if (keys.has('ArrowLeft')) this.tx -= 170 * dt;
      if (keys.has('ArrowRight')) this.tx += 170 * dt;
      this.tx = clamp(this.tx, 12, W - 12);
      if (Math.abs(this.tx - this.lastTx) > 0.5) this.movedAt = this.t;
      this.lastTx = this.tx;
      this.x += clamp(this.tx - this.x, -300 * dt, 300 * dt);
      this.chomp = Math.max(0, this.chomp - dt);
      this.oops = Math.max(0, this.oops - dt);
      this.reaction = Math.max(0, this.reaction - dt);
      this.comboGlow = Math.max(0, this.comboGlow - dt);
      this.enter = Math.max(0, this.enter - dt * 3.5);
      if (this.party > 0) {
        const was = EVO - this.party;
        this.party -= dt;
        // The new form shows: a fanfare.
        if (was < 2.2 && EVO - this.party >= 2.2) {
          beeps.win();
          buzz([20, 40, 20]);
        }
        if (this.party <= 0) {
          this.raised++;
          this.newPet();
          burst(this.x, PET_Y - 10, ['#ffffff', P.c], 10, 40, 0.4);
        }
        return;
      }
      const lvl = this.raised,
        target = LINES[this.line].food;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        let x,
          n = 0;
        do {
          x = rnd(12, W - 12);
        } while (Math.abs(x - this.lastX) < 26 && ++n < 8);
        this.lastX = x;
        let food = this.fever > 0 || Math.random() < Math.max(0.4, 0.56 - lvl * 0.02) ? target : pick(LINES.filter((l) => l.food !== target)).food;
        // The gold outline is an arcade bonus. Cell points come from the ingredient itself.
        if (this.lives < 3 && this.fever <= 0 && this.streak >= 3 && Math.random() < 0.08) food = 'heart';
        this.items.push({ x, y: 42, food, portion: Math.random() < 0.28 ? 1 : 0, gold: food === target && Math.random() < 0.1,
          v: Math.min(170, 52 + lvl * 10) * rnd(0.9, 1.12), ph: rnd(TAU) });
        this.spawnT = Math.max(0.3, 0.78 - lvl * 0.05) * rnd(0.85, 1.2) * (this.fever > 0 ? 0.7 : 1);
      }
      this.fever = Math.max(0, this.fever - dt);
      if (this.said && (this.said.t -= dt) <= 0) this.said = null;
      const r = 11 + this.grow * 5,
        top = PET_Y - r * 2;
      let grown = false;
      for (const it of this.items) {
        if (this.fever > 0 && it.food !== target && it.food !== 'heart') continue;
        it.y += it.v * dt;
        if (it.y > top && it.y < PET_Y - 3 && Math.abs(it.x - this.x) < r + 5) {
          it.hit = true;
          if (it.food === 'heart') {
            this.lives = Math.min(3, this.lives + 1);
            beeps.good();
            buzz(15);
            burst(it.x, it.y, [P.p, P.r, '#ffffff'], 10, 46, 0.45);
            pop(this.x, top - 8, 'LIFE!', P.p);
          } else if (it.food === target) {
            // Arcade streaks and golden drops affect the score. Only food points fill the cell.
            const steering = this.t - this.movedAt < 3;
            this.streak = steering ? this.streak + 1 : 1;
            if (steering && this.fever <= 0) this.run++;
            this.reaction = 0.34;
            this.comboGlow = this.streak >= 2 ? 0.75 : 0;
            const add = 10 + Math.min(this.streak - 1, 5) + (it.gold ? 20 : 0) + (this.fever > 0 ? 5 : 0);
            const portion = LINES[this.line].ingredients[it.portion || 0];
            this.grow = Math.min(1, this.grow + portion.points / 5);
            this.score += add;
            this.chomp = 0.42;
            beeps.pick(Math.round(this.grow * 5));
            buzz(10);
            burst(it.x, it.y, it.gold ? [P.y, '#ffffff', '#fff6bf', P.o] : ['#ffffff', P.y], it.gold ? 14 : 6, it.gold ? 60 : 40, 0.35);
            pop(this.x, top - 8, portion.name.toUpperCase() + ' +' + portion.points, it.gold ? P.y : '#ffffff');
            if (this.run >= 6 && this.fever <= 0) {
              this.run = 0;
              this.fever = 5;
              this.said = { str: 'FEVER!', t: 1.6 };
              beeps.win();
              buzz([15, 30, 15]);
            }
            if (this.grow > 0.999) {
              grown = true;
              break;
            }
          } else {
            this.streak = 0;
            this.run = 0;
            this.fever = 0;
            this.lives--;
            this.oops = 1;
            beeps.bad();
            buzz(50);
            fx.shake = 0.25;
            burst(it.x, it.y, ['#9aa7b0', '#5f6b75'], 6, 40, 0.4);
            if (this.lives <= 0) {
              this.end = 0.001;
              beeps.over();
              break;
            }
          }
        } else if (it.y > PET_Y + 2) {
          it.hit = true;
          burst(it.x, PET_Y, ['#a8e284', '#74c05a'], 3, 22, 0.25);
        }
      }
      this.items = this.items.filter((i) => !i.hit && (!this.fever || i.food === target || i.food === 'heart'));
      if (grown && !this.end) {
        this.party = EVO;
        this.score += 50;
        this.items = [];
        beeps.grow();
        buzz([20, 40, 20]);
        burst(this.x, PET_Y - r, [P.y, P.p, '#ffffff', P.s], 26, 90, 0.9, 60);
        pop(this.x, top - 22, 'CELL FULL! +50', P.y);
      }
    },
    draw(c) {
      const t = reduced ? 1 : this.t,
        L = LINES[this.line],
        r = 11 + this.grow * 5,
        top = PET_Y - r * 2;
      // Each Tama raised moves the day on: morning, golden afternoon, dusk, then a starry night.
      // Each row: the top of the sky, the sky by the ground, the sun (or moon) and its rim, then the far
      // mountains lit and in shade, and their snow lit and in shade.
      const k = this.raised % 4,
        tone = [
          ['#a2d9fb', '#e6f7ff', '#ffe066', '#f0b33a', '#b4c9e6', '#98b0d6', '#f4f8ff', '#d2def0'],
          ['#ffc296', '#fff0d6', '#ffb84a', '#e58a2c', '#dbbab0', '#bf9ca4', '#fff1e2', '#e8d0cf'],
          ['#9f8ae0', '#ffd3c4', '#ff9a7a', '#d9603c', '#a68cc0', '#8a72ae', '#f3dcef', '#c9b0d6'],
          ['#11184a', '#2f3a80', '#f4f1d8', '#c9c6a8', '#2c3570', '#232b5e', '#9aa3d6', '#6f78b0'],
        ][k],
        night = k === 3,
        sx = 22 + k * 34,
        sy = 58 - (k % 2) * 6;
      sky(c, 0, PET_Y - 3, tone[0], tone[1]);
      if (night) drawStars(c, t);
      glow(c, sx, sy, 8, night ? 'rgba(220,228,255,.14)' : 'rgba(255,240,190,.3)');
      blob(c, sx, sy, 8, 8, tone[2], tone[3]);
      if (night) {
        R(c, sx + 2, sy - 2, 3, 2, '#dcd8bd');
        R(c, sx - 4, sy + 2, 2, 2, '#dcd8bd');
        R(c, sx - 1, sy - 5, 2, 1, '#dcd8bd');
        R(c, sx + 1, sy + 4, 2, 1, '#dcd8bd');
      } else R(c, sx - 4, sy - 5, 3, 2, '#fff8d8');
      mountains(c, PET_Y - 3, 1.1, tone[4], tone[5], tone[6], tone[7]);
      bigCloud(c, ((t * 1.6) % (W + 70)) - 35, 34, night ? '#4a55a0' : '#ffffff', night ? '#39437f' : '#d6eaf6');
      cloud(c, ((t * 3) % (W + 50)) - 25, 84, night ? '#4a55a0' : '#ffffff', night ? '#3a4486' : undefined);
      cloud(c, ((t * 2 + 90) % (W + 50)) - 25, 124, night ? '#3f4a94' : '#ffffff', night ? '#333d7c' : undefined);
      if (!night) birds(c, t * 0.9, 100, 3);
      // No trees on these hills: anything small up there could pass for falling food.
      hill(c, 20, PET_Y + 2, 44, 20, night ? '#3f8a62' : '#5fb878', night ? '#4f9b72' : '#86cf8e');
      hill(c, 128, PET_Y + 4, 50, 24, night ? '#347a58' : '#4fa86c', night ? '#438a68' : '#78c48a');
      ground(c, PET_Y - 3);
      if (night) R(c, 0, PET_Y - 3, W, H, 'rgba(20,26,80,.35)');
      // By day a butterfly crosses the sky; at night the fireflies come out.
      if (night) {
        for (let i = 0; i < 6; i++)
          if (Math.sin(t * 2.2 + i * 1.9) > 0.1)
            R(c, 14 + ((i * 47 + Math.sin(t * 0.6 + i) * 10) % (W - 28)), 150 + ((i * 29) % 44) + Math.round(Math.sin(t + i) * 3), 1, 1, '#f4f1a8');
      } else {
        const a = t * 0.8,
          bx = 75 + Math.cos(a) * 52,
          by = 110 + Math.sin(a * 2.1) * 22,
          open = Math.floor(t * 9) % 2;
        R(c, bx - (open ? 2 : 1), by - 1, open ? 2 : 1, 2, '#f58fb0');
        R(c, bx + 1, by - 1, open ? 2 : 1, 2, '#f58fb0');
        R(c, bx, by - 1, 1, 3, P.k);
      }
      // The glass tray of the device's Tama view (Bandai's how-to captures of feeding), here as long as the screen is
      // wide, so the Tama can walk along it.
      tray(c, 12, W - 13, PET_Y + 3, 7, 5, night);
      // A flower gains one petal for each food point.
      const petals = Math.round(this.grow * 5);
      for (const x of [8, W - 9]) {
        const stem = PET_Y + 7, head = stem - 4;
        R(c, x, head, 1, 5, '#347747');
        R(c, x - 2, stem - 2, 2, 1, '#63a559');
        for (let i = 0; i < petals; i++) {
          const a = i * TAU / 5;
          R(c, x + Math.cos(a) * 3 - 1, head + Math.sin(a) * 3 - 1, 2, 2, night ? '#f4deb2' : '#f78399');
        }
        R(c, x - 1, head - 1, 2, 2, '#ecb457');
      }
      if (this.fever > 0) {
        // A steady edge stays legible, and its height counts down the five-second fever.
        const h = Math.round((H - 38) * this.fever / 5);
        R(c, 0, H - h, 2, h, '#ffc85a');
        R(c, W - 2, H - h, 2, h, '#ffc85a');
      }
      for (const it of this.items) {
        const iy = it.y + (reduced ? 0 : Math.sin(t * 6 + it.ph));
        // Near the landing strip a shadow marks where this food can be caught.
        if (it.y > PET_Y - 68) {
          const approach = clamp((it.y - PET_Y + 68) / 68, 0, 1);
          disc(c, it.x, PET_Y + 1, 1 + 4 * approach, 1, night ? '#244256' : '#568b61');
        }
        if (it.food === 'heart') {
          spr(c, S.heart, it.x, iy, { scale: 2 });
          continue;
        }
        if (it.gold) dots(c, it.x, iy, 9 + (Math.floor(t * 8) % 2), P.y, 10, t * 3);
        drawIngredient(c, LINES.find((l) => l.food === it.food), it.portion || 0, it.x, iy);
        if (it.gold) {
          R(c, it.x - 7, iy - 6, 1, 1, '#ffffff');
          R(c, it.x + 6, iy + 4, 1, 1, '#ffffff');
        }
      }
      // A full food cell is the moment a Kid becomes its Young, and it grows up as the device shows it in Bandai's
      // how-to captures (gif_food_02.gif, gif_food_04.gif): the Kid cheers; rings of rainbow colour ripple out from it
      // under white swirls while it turns into a white shape, first its old body, then its new one; the field comes
      // back with the Young in its new form, cheering among big yellow sparkles. Then its name is announced. The
      // drawings and timing are this site's own. With reduced motion the new form and its name simply show.
      const evo = this.party > 0 ? EVO - this.party : -1,
        cx = this.x,
        cy = PET_Y - r,
        swirl = evo >= 0 && !reduced ? Math.min(clamp((evo - 0.35) / 0.2, 0, 1), clamp((2.2 - evo) / 0.25, 0, 1)) : 0,
        white = evo >= 0.35 && evo < 2.2 && !reduced,
        cheering = evo >= 0 && !reduced && (evo < 0.35 || (evo >= 2.05 && evo < 2.65));
      const hop = cheering ? Math.abs(Math.sin(evo * 9)) * 6 : 0;
      if (swirl > 0) {
        evoRainbow(c, cx, cy, evo, swirl);
        // rings of light spreading out, and white bubbles drifting up
        for (let i = 0; i < 2; i++) {
          const k = ((evo - 0.35) * 0.9 + i * 0.5) % 1;
          dots(c, cx, cy, 6 + k * 70, i ? '#fff6bf' : '#ffffff', 90);
          dots(c, cx, cy, 7 + k * 70, 'rgba(255,255,255,.45)', 90);
        }
        for (let i = 0; i < 7; i++) {
          const by = H - (((evo * (34 + i * 7)) * 1.6 + i * 37) % (H + 10)),
            bx = (i * 23 + 9) % W + Math.sin(evo * 3 + i) * 4;
          blob(c, bx, by, 1 + (i % 3), 1 + (i % 3), '#ffffff', 'rgba(255,255,255,.55)');
        }
      }
      if (this.reaction > 0) glow(c, this.x, PET_Y - r, r + 2, 'rgba(255,214,99,.2)');
      if (this.comboGlow > 0 && this.streak >= 2)
        glow(c, this.x, PET_Y - r, r + 6, this.fever > 0 ? 'rgba(255,214,99,.28)' : 'rgba(255,238,167,.18)');
      disc(c, this.x, PET_Y + 1, r + 2 - hop * 0.3, 2, 'rgba(27,42,51,.2)');
      const pose = {
        r,
        type: L.type,
        grow: this.grow,
        t,
        pop: reduced ? 0 : this.enter,
        look: clamp((this.tx - this.x) / 12, -1, 1),
        // A catch: the mouth opens wide for the bite, then it chews with its cheeks puffed out, as on the device.
        face: this.end || this.oops > 0.35 ? 'sad' : cheering ? 'cheer' : this.party > 0 ? 'happy' : this.chomp > 0.3 ? 'bite' : this.chomp > 0 ? 'chew' : 'happy',
        squash: reduced ? 0 : 0.14 * Math.sin(Math.PI * this.chomp / 0.42),
      };
      if (white) {
        // The white shape: the Kid's round body, then (with a flicker between the two) the Young it becomes.
        const young = evo > 1.3 || (evo > 1.0 && Math.floor(evo / 0.07) % 2);
        silhouette(c, cx, PET_Y, { ...pose, grow: young ? 1 : 0.15, face: 'happy', squash: 0 });
      } else drawTama(c, this.x, PET_Y - hop, evo >= 0.35 ? { ...pose, grow: 1 } : pose);
      if (evo >= 0) {
        if (!reduced && evo >= 2.2 && evo < 2.45) {
          // the white fades off the new form
          c.globalAlpha = 1 - (evo - 2.2) / 0.25;
          silhouette(c, cx, PET_Y - hop, { ...pose, grow: 1, face: 'happy', squash: 0 });
          c.globalAlpha = 1;
        }
        if (!reduced && evo >= 2.2) {
          const tw = Math.floor(evo * 7) % 2;
          [[-1.9, -1.2, 5], [1.8, -1.5, 6], [-2.2, 0.4, 4], [2.1, 0.5, 5], [-0.7, -2.2, 3], [0.9, -2.3, 4]].forEach(([dx, dy, n], i) =>
            sparkle(c, cx + dx * r, cy + dy * r * 0.8, n - ((i + tw) % 2)));
        }
        if (evo >= 1.95 || reduced) youngBanner(c, L.young, reduced ? 1 : clamp((evo - 1.95) / 0.2, 0, 1), t);
      }
      if (this.oops > 0) spr(c, S.swirl, this.x + r + 4, top - 2 - (1 - this.oops) * 8);
      // On-screen gauges: score, the food to catch and what it grows, hearts
      text(c, this.score, 4, 5, '#ffffff', { outline: P.k });
      if (this.streak >= 2) text(c, 'X' + this.streak, 4, 15, this.fever > 0 ? P.y : P.l, { outline: P.k });
      if (this.said) text(c, this.said.str, 75, 44, Math.floor(t * 8) % 2 ? P.y : P.p, { align: 'center', outline: P.k, scale: 2 });
      const bx = 47,
        by = 3;
      const rim = this.ready ? '#f08c00' : P.k; // mark the target before the first catch
      if (rim !== P.k) {
        R(c, bx - 1, by - 2, 58, 28, rim);
        R(c, bx - 2, by - 1, 60, 26, rim);
      }
      R(c, bx, by - 1, 56, 26, P.k);
      R(c, bx - 1, by, 58, 24, P.k);
      R(c, bx, by, 56, 24, '#ffffff');
      for (let i = 0; i < 2; i++) {
        const x = bx + 13 + i * 30;
        drawIngredient(c, L, i, x, by + 8);
        text(c, '+' + L.ingredients[i].points, x, by + 16, P.k, { align: 'center' });
      }
      for (let i = 0; i < 5; i++) {
        const on = i < Math.round(this.grow * 5);
        R(c, bx + 4 + i * 10, by + 27, 8, 4, P.k);
        R(c, bx + 5 + i * 10, by + 28, 6, 2, on ? P.y : '#5d7482');
      }
      text(c, L.young.toUpperCase(), 75, by + 34, '#ffffff', { align: 'center', outline: P.k });
      hearts(c, 107, 5, this.lives);
    },
  };

  // A Tama drawn as one white shape, for the blink of growing up.
  function silhouette(c, x, y, pose) {
    const m = once('silhouette', () => mk(64, 64)),
      b = m.c;
    b.globalCompositeOperation = 'source-over';
    b.clearRect(0, 0, 64, 64);
    drawTama(b, 32, 52, pose);
    b.globalCompositeOperation = 'source-in';
    b.fillStyle = '#ffffff';
    b.fillRect(0, 0, 64, 64);
    b.globalCompositeOperation = 'source-over';
    c.drawImage(m.cv, Math.round(x) - 32, Math.round(y) - 52);
  }
  // The name of the Young, on a ribbon across the sky.
  function youngBanner(c, name, k, t) {
    const str = name.toUpperCase() + '!',
      tw = textW(str) + 16,
      x = Math.round(75 - (tw * k) / 2),
      y = 74,
      w = Math.round(tw * k);
    if (w < 4) return;
    tri(c, x - 7, y + 1, x + 1, y + 1, x - 2, y + 7, '#c43a54');
    tri(c, x - 7, y + 13, x + 1, y + 13, x - 2, y + 7, '#c43a54');
    tri(c, x + w + 7, y + 1, x + w - 1, y + 1, x + w + 2, y + 7, '#c43a54');
    tri(c, x + w + 7, y + 13, x + w - 1, y + 13, x + w + 2, y + 7, '#c43a54');
    R(c, x - 1, y - 1, w + 2, 16, P.k);
    R(c, x, y, w, 14, '#e5484d');
    R(c, x, y, w, 2, '#f7838b');
    R(c, x, y + 12, w, 2, '#b8323f');
    if (k >= 1) {
      text(c, str, 75, y + 4, '#ffffff', { align: 'center', outline: '#8f2333' });
      const tw2 = Math.floor(t * 6) % 2;
      spr(c, S.star, x - 13, y + 7 - tw2);
      spr(c, S.star, x + w + 13, y + 7 - tw2);
    }
    text(c, 'GREW INTO', 75, y - 10, '#ffffff', { align: 'center', outline: P.k });
  }

  /* ---------- Cell level: Germ Guard ---------- */
  // Sickness is treated inside the Tama, in Cell View. Swing the guard cell around to stop the germs,
  // and let suns and rice balls through: on the device they mark full Happy and Hunger refills,
  // and five of each, with no care mistakes, is perfect care.
  const Guard = {
    id: 'guard',
    name: 'GERM GUARD',
    hint: 'spin',
    stars: [30, 90, 180],
    fact: ['ZOOM INTO THE CELLS', 'TO TREAT SICK TAMAS.'],
    init() {
      Object.assign(this, {
        a: -Math.PI / 2,
        ta: -Math.PI / 2,
        score: 0,
        hp: 3,
        t: 0,
        germs: [],
        friends: [],
        spawnT: 1.3,
        friendT: 3,
        suns: 0,
        rice: 0,
        hurt: 0,
        hurtAngle: 0,
        glad: 0,
        done: false,
        end: 0,
        perfect: 0,
        chomp: 0,
        next: 'sun',
        combo: 0,
        comboT: 0,
        friendN: 0,
        vitamin: false,
        trail: [],
        shocks: [],
        said: null,
        ringT: 20, // seconds to the next illness: five germs at once
        ringN: 0,
        rings: {},
        flung: [], // germs knocked away, tumbling off the screen
        cured: 0, // seconds of sparkles left round a cell that is well again
      });
      this.place();
    },
    shock(x, y, color) {
      this.shocks.push({ x, y, color, life: 0.42, max: 0.42 });
      if (this.shocks.length > 8) this.shocks.shift();
    },
    place() {
      this.gx = CELL.x + Math.cos(this.a) * CELL.ring;
      this.gy = CELL.y + Math.sin(this.a) * CELL.ring;
    },
    demo(t) {
      this.a = this.ta = t * 2 - Math.PI / 2;
      this.t = t;
      this.place();
    },
    aim(p) {
      if (dist(p.x, p.y, CELL.x, CELL.y) > 4) this.ta = Math.atan2(p.y - CELL.y, p.x - CELL.x);
    },
    down(p) {
      this.aim(p);
    },
    move(p) {
      this.aim(p);
    },
    up() {},
    spawn(kind, speed) {
      const a = rnd(TAU),
        dx = Math.cos(a),
        dy = Math.sin(a);
      const tx = dx > 0 ? (W + 8 - CELL.x) / dx : dx < 0 ? (-8 - CELL.x) / dx : 1e9;
      const ty = dy > 0 ? (H + 8 - CELL.y) / dy : dy < 0 ? (-8 - CELL.y) / dy : 1e9;
      const d = Math.min(tx, ty);
      return { kind, a, d, speed, ph: rnd(TAU), x: CELL.x + dx * d, y: CELL.y + dy * d, out: 0 };
    },
    update(dt) {
      this.t += dt;
      for (const f of this.flung) {
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.t += dt;
      }
      this.flung = this.flung.filter((f) => f.t < 1.4 && f.x > -14 && f.x < W + 14 && f.y > -14 && f.y < H + 14);
      if (this.end) {
        this.end += dt;
        if (this.end > 1.7) this.done = true;
        return;
      }
      if (keys.has('ArrowLeft')) this.ta -= 5.5 * dt;
      if (keys.has('ArrowRight')) this.ta += 5.5 * dt;
      let d = this.ta - this.a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.a += clamp(d, -12 * dt, 12 * dt);
      this.place();
      const T = this.t,
        gx = this.gx,
        gy = this.gy;
      this.hurt = Math.max(0, this.hurt - dt);
      this.glad = Math.max(0, this.glad - dt);
      this.chomp = Math.max(0, this.chomp - dt);
      this.perfect = Math.max(0, this.perfect - dt);
      this.comboT -= dt;
      for (const s of this.shocks) s.life -= dt;
      this.shocks = this.shocks.filter((s) => s.life > 0);
      this.cured = Math.max(0, this.cured - dt);

      this.trail.unshift({ x: gx, y: gy });
      if (this.trail.length > 5) this.trail.pop();
      if (this.said && (this.said.t -= dt) <= 0) this.said = null;
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        // Later in the round some germs are small and quick, and some are big and need two bumps.
        const roll = Math.random(),
          kind = T > 45 && roll < 0.14 ? 'big' : T > 18 && roll < 0.36 ? 'fast' : 'germ',
          m = this.spawn(kind, Math.min(62, 17 + T * 0.28) * rnd(0.85, 1.15) * (kind === 'fast' ? 1.5 : kind === 'big' ? 0.72 : 1));
        if (kind === 'big') m.hp = 2;
        this.germs.push(m);
        this.spawnT = Math.max(0.24, 1.5 * Math.exp(-T / 55)) * rnd(0.75, 1.25);
      }
      // Now and then the Tama falls ill. On the device an illness is five germs round the middle of the cell, and each
      // press knocks one away until the cell sparkles (Bandai's capture, gif_care08.gif on the Paradise how-to page).
      // Here the five arrive together in a ring; knock away all five before any reaches the middle to cure it.
      this.ringT -= dt;
      if (this.ringT <= 0) {
        const id = ++this.ringN,
          a0 = rnd(TAU);
        for (let i = 0; i < 5; i++) {
          const m = this.spawn('germ', 13),
            a = a0 + (i * TAU) / 5;
          Object.assign(m, { a, d: 82, x: CELL.x + Math.cos(a) * 82, y: CELL.y + Math.sin(a) * 82, ring: id });
          this.germs.push(m);
        }
        this.rings[id] = { left: 5, failed: false };
        this.said = { str: 'SICK! 5 GERMS', t: 1.8 };
        this.ringT = rnd(26, 32);
      }
      this.friendT -= dt;
      if (this.friendT <= 0) {
        // A vitamin stays in the cell until one incoming germ uses its protection.
        if (++this.friendN % 5 === 0 && !this.vitamin) this.friends.push(this.spawn('vit', 15));
        else {
          this.friends.push(this.spawn(this.next, 13));
          this.next = this.next === 'sun' ? 'rice' : 'sun';
        }
        this.friendT = rnd(3, 4.6);
      }
      for (const m of this.germs) {
        m.d -= m.speed * dt;
        const a = m.a + Math.sin(T * 3 + m.ph) * 0.14 * Math.min(1, m.d / 50);
        m.x = CELL.x + Math.cos(a) * m.d;
        m.y = CELL.y + Math.sin(a) * m.d;
        if (dist(m.x, m.y, gx, gy) < (m.kind === 'big' ? 13.5 : 11.5)) {
          this.chomp = 0.2;
          this.shock(m.x, m.y, '#c9a9ff');
          buzz(10);
          if (m.hp > 1) {
            // A big germ is knocked back by the first bump and beaten by the second.
            m.hp--;
            m.d += 26;
            beeps.soft();
            burst(m.x, m.y, ['#c9a9ff', '#ffffff'], 6, 40, 0.3);
            continue;
          }
          m.gone = true;
          // Knocked away, it squints and tumbles off the screen, as a germ does when the device treats an illness.
          if (!reduced) {
            const out = Math.atan2(m.y - CELL.y, m.x - CELL.x) + rnd(-0.35, 0.35),
              v = rnd(120, 160);
            this.flung.push({ x: m.x, y: m.y, vx: Math.cos(out) * v, vy: Math.sin(out) * v, r: m.kind === 'big' ? 5 : m.kind === 'fast' ? 3 : 4, ph: m.ph, t: 0 });
            if (this.flung.length > 12) this.flung.shift();
          }
          const ring = m.ring && this.rings[m.ring];
          if (ring && !ring.failed && --ring.left === 0) {
            this.score += 10;
            this.glad = 1.2;
            this.cured = 1.4;
            this.said = { str: 'CURED! +10', t: 1.6 };
            beeps.win();
            buzz([15, 30, 15]);
            for (let i = 0; i < 8; i++) this.shock(CELL.x + Math.cos(i * TAU / 8) * 20, CELL.y + Math.sin(i * TAU / 8) * 20, i % 2 ? P.y : '#ffffff');
            burst(CELL.x, CELL.y, [P.y, '#ffffff', P.p, P.s], 24, 80, 0.8);
          }
          const worth = m.kind === 'big' ? 3 : m.kind === 'fast' ? 2 : 1;
          this.score += worth;
          this.combo = this.comboT > 0 ? this.combo + 1 : 0;
          this.comboT = 1.2;
          beeps.pick(Math.min(this.combo, 9));
          burst(m.x, m.y, ['#2e4282', '#7f95d8', '#ffe34d', '#ffffff'], m.kind === 'big' ? 14 : 8, 46, 0.4);
          if (worth > 1) pop(m.x, m.y - 8, '+' + worth, '#c9a9ff');
          if (this.combo % 8 === 7) {
            this.score += 3;
            pop(gx, gy - 12, 'X' + (this.combo + 1) + ' +3', P.l);
          }
        } else if (m.d < 15) {
          m.gone = true;
          if (m.ring && this.rings[m.ring]) this.rings[m.ring].failed = true;
          if (this.vitamin) {
            this.vitamin = false;
            this.glad = 0.7;
            this.shock(CELL.x, CELL.y, P.y);
            this.said = { str: 'VITAMIN USED', t: 1.4 };
            burst(m.x, m.y, [P.y, '#ffffff'], 10, 45, 0.45);
            beeps.good();
            continue;
          }
          this.hp--;
          this.hurt = 0.6;
          this.hurtAngle = Math.atan2(m.y - CELL.y, m.x - CELL.x);
          fx.shake = 0.3;
          beeps.hit();
          buzz(60);
          burst(CELL.x, CELL.y, ['#ff6f7d', '#ffffff'], 10, 50, 0.5);
          if (this.hp <= 0) {
            this.end = 0.001;
            beeps.over();
            break;
          }
        }
      }
      this.germs = this.germs.filter((m) => !m.gone);
      if (this.end) return;
      for (const f of this.friends) {
        if (f.out > 0) {
          // bumped away by the guard
          f.out += dt;
          f.d += 70 * dt;
          f.x = CELL.x + Math.cos(f.a) * f.d;
          f.y = CELL.y + Math.sin(f.a) * f.d;
          if (f.out > 0.6) f.gone = true;
          continue;
        }
        f.d -= f.speed * dt;
        f.x = CELL.x + Math.cos(f.a) * f.d;
        f.y = CELL.y + Math.sin(f.a) * f.d;
        if (dist(f.x, f.y, gx, gy) < 11.5) {
          f.out = 0.001;
          beeps.soft();
        } else if (f.d < 15 && f.kind === 'vit') {
          f.gone = true;
          this.glad = 0.9;
          this.vitamin = true;
          this.said = { str: 'VITAMIN READY', t: 1.4 };
          this.score += 2;
          beeps.good();
          burst(CELL.x, CELL.y, ['#ffffff', P.y], 10, 45, 0.45);
          pop(CELL.x, CELL.y - 20, '+2', P.y);
        } else if (f.d < 15) {
          f.gone = true;
          this.score += 3;
          this.glad = 0.7;
          beeps.good();
          buzz(15);
          if (f.kind === 'sun') this.suns = Math.min(5, this.suns + 1);
          else this.rice = Math.min(5, this.rice + 1);
          burst(CELL.x, CELL.y, [P.y, '#ffffff'], 10, 50, 0.5);
          pop(CELL.x, CELL.y - 20, '+3', P.y);
          if (this.suns >= 5 && this.rice >= 5) {
            this.suns = 0;
            this.rice = 0;
            this.score += 25;
            this.hp = Math.min(3, this.hp + 1);
            this.perfect = 1.8;
            beeps.win();
            burst(CELL.x, CELL.y, [P.y, P.p, '#ffffff', P.s], 30, 90, 0.9);
          }
        }
      }
      this.friends = this.friends.filter((f) => !f.gone);
    },
    draw(c) {
      const t = reduced ? 1 : this.t;
      cellBack(c, CELL.y);
      drawMicro(c, t);
      dots(c, CELL.x, CELL.y, CELL.ring, 'rgba(255,255,255,.3)', 46, t * 0.15);
      // The cell's slow heartbeat.
      if (!this.end && !reduced) {
        const beat = (t % 1.4) / 1.4;
        dots(c, CELL.x, CELL.y, 13 + beat * 15, 'rgba(255,255,255,' + (0.3 * (1 - beat)).toFixed(2) + ')', 28, t * 0.2);
      }
      // Inner cytoplasmic organelles orbiting softly inside the membrane
      for (let i = 0; i < 4; i++) {
        const oa = i * (TAU / 4) + (reduced ? 0.4 : t * 0.25),
          ox = CELL.x + Math.cos(oa) * 15,
          oy = CELL.y + Math.sin(oa) * 15;
        disc(c, ox, oy, 2.2, 1.4, i % 2 ? 'rgba(168,240,225,.35)' : 'rgba(255,210,230,.32)');
      }
      cellMembrane(c, CELL.x, CELL.y, t, this.hurt, this.hurtAngle, this.glad);
      drawCellWall(c, CELL.x, CELL.y, t, this.hurt, this.hurtAngle);
      if (this.vitamin) dots(c, CELL.x, CELL.y, 16, P.y, 22, reduced ? 0 : -t * 1.3);
      const ill = this.germs.some((m) => m.ring);
      drawCore(c, CELL.x, CELL.y, 11, this.end ? 'sick' : this.hurt > 0 ? 'hurt' : this.glad > 0 ? 'glad' : ill ? 'ill' : 'calm', t);
      if (this.vitamin) spr(c, S.vitamin, CELL.x + 11, CELL.y - 10);
      // A short notch marks where the next nearby germ approaches the guard's orbit.
      let closest = null, soonest = 0.85;
      for (const m of this.germs) {
        const arrival = (m.d - CELL.ring) / m.speed;
        if (arrival >= 0 && arrival < soonest) { closest = m; soonest = arrival; }
      }
      if (closest) {
        const a = Math.atan2(closest.y - CELL.y, closest.x - CELL.x);
        for (const offset of [-0.13, 0.13]) {
          const dx = Math.cos(a + offset), dy = Math.sin(a + offset);
          line(c, CELL.x + dx * (CELL.ring - 2), CELL.y + dy * (CELL.ring - 2),
            CELL.x + dx * (CELL.ring + 3), CELL.y + dy * (CELL.ring + 3), '#fad7ff');
        }
      }
      for (const f of this.friends) {
        if (!reduced && f.out > 0 && Math.floor(f.out * 4) % 2) continue;
        if (f.kind === 'sun') {
          if (!packPicture(c, localArt?.role('water', 'ic_sun'), reduced ? 0 : Math.floor(t * 2), f.x, f.y, 12)) drawSun(c, f.x, f.y, t, f.out > 0);
        } else if (f.kind === 'vit') {
          dots(c, f.x, f.y, 8 + (Math.floor(t * 6) % 2), '#ffffff', 10, t * 2);
          const y = f.y + Math.round(Math.sin(t * 5 + f.ph));
          if (!packPicture(c, localArt?.role('water', 'vitamin'), 0, f.x, y, 14)) spr(c, S.vitamin, f.x, y);
        } else if (!packPicture(c, localArt?.role('water', 'ic_rice'), reduced ? 0 : Math.floor(t * 2), f.x, f.y, 12)) spr(c, S.rice, f.x, f.y);
      }
      for (const m of this.germs) {
        if (m.kind === 'fast') {
          // quick germs leave a streak behind them
          R(c, m.x + Math.cos(m.a) * 6, m.y + Math.sin(m.a) * 6, 1, 1, '#c9a9ff');
          R(c, m.x + Math.cos(m.a) * 9, m.y + Math.sin(m.a) * 9, 1, 1, '#9361e6');
        }
        drawGerm(c, m.x, m.y, t + m.ph, m.kind === 'big' ? (m.hp > 1 ? 6 : 5) : m.kind === 'fast' ? 3 : 4);
        if (m.kind === 'big') {
          // A pair of shell plates reads as two hits; one breaks away on the first bump.
          line(c, m.x - 5, m.y - 3, m.x - 2, m.y - 6, '#ead2ef');
          R(c, m.x - 2, m.y - 6, 3, 2, '#b894d6');
          if (m.hp > 1) {
            line(c, m.x + 1, m.y - 6, m.x + 5, m.y - 3, '#ead2ef');
            R(c, m.x + 4, m.y - 4, 2, 3, '#b894d6');
          }
        }
      }
      for (const f of this.flung) drawGerm(c, f.x, f.y, t * 3 + f.ph, f.r, true);
      // A cell that is well again laughs among sparkles, as on the device.
      if (this.cured > 0) {
        const tw = reduced ? 0 : Math.floor(this.cured * 8) % 2;
        [[-17, -15, 4], [16, -18, 5], [21, 6, 3], [-20, 9, 4], [3, -24, 3]].forEach(([dx, dy, n], i) => sparkle(c, CELL.x + dx, CELL.y + dy, n - ((i + tw) % 2)));
      }
      // A swinging guard leaves a faint trail.
      if (!reduced)
        this.trail.forEach((p, i) => {
          if (i > 1 && dist(p.x, p.y, this.gx, this.gy) > 4)
            disc(c, p.x, p.y, 3 - Math.floor(i / 2), 3 - Math.floor(i / 2), 'rgba(255,255,255,' + (0.22 - i * 0.035).toFixed(2) + ')');
        });
      drawGuard(c, this.gx, this.gy, t, this.chomp, this.a);
      for (const s of this.shocks) {
        const k = reduced ? 0.35 : 1 - s.life / s.max,
          r = reduced ? 5 : 3 + Math.round(k * 14);
        dots(c, s.x, s.y, r, s.color, 24, reduced ? 0 : t * 0.8);
        if (!reduced) dots(c, s.x, s.y, Math.max(1, r - 2), 'rgba(255,255,255,.55)', 14, -t);
      }
      if (this.end) {
        c.globalAlpha = Math.min(0.4, this.end * 0.5);
        R(c, 0, 0, W, H, '#5b2a86');
        c.globalAlpha = 1;
      }
      // On-screen gauges: score, hearts, and the five suns and five rice balls that make perfect care
      text(c, this.score, 4, 5, '#ffffff', { outline: P.k });
      hearts(c, 107, 5, this.hp);
      for (let i = 0; i < 5; i++) {
        const on = i < this.suns,
          x = 8 + i * 9;
        blob(c, x, H - 9, 2, 2, on ? '#ffd23f' : '#3d82b3', on ? '#d98a1c' : '#2a6b9c');
        const on2 = i < this.rice,
          x2 = W - 8 - i * 9;
        tri(c, x2 - 4, H - 6, x2 + 4, H - 6, x2, H - 14, on2 ? P.k : '#2a6b9c');
        tri(c, x2 - 2, H - 7, x2 + 2, H - 7, x2, H - 11, on2 ? '#ffffff' : '#3d82b3');
      }
      if (this.perfect > 0) text(c, '5 SUNS + 5 RICE!', 75, 62, P.y, { align: 'center', outline: P.k });
      else if (this.said) text(c, this.said.str, 75, 62, Math.floor(t * 8) % 2 ? '#ffffff' : P.y, { align: 'center', outline: P.k });
    },
  };

  /* ---------- Tile pictures ---------- */
  // Fun zone tiles show a small pixel scene. <zoom-pic data-id="blast"> paints itself to fit its box in
  // whole pixels, so the art stays sharp at any size. Each scene keeps its subject within 20 pixels of
  // the centre, because the box can be a wide tile or a small square.
  // Tiles paint only the pixels they show. A piece of a backdrop (space or cell), from (sx, sy) of it:
  function tileArt(c, name, field, sx, sy, x, y, w, h) {
    sx = Math.round(sx);
    sy = Math.round(sy);
    const art = once(name + w + 'x' + h + '@' + sx + ',' + sy, () => {
      const f = once(name, field);
      return paintPix(w, h, (px, py) => f(px + sx, py + sy));
    });
    c.drawImage(art, x, y);
  }
  // a sky (or wallpaper) fading from top to bottom,
  function tileSky(c, x, y, w, h, top, low) {
    const art = once('tsky' + w + 'x' + h + top + low, () => {
      const A = hex(top),
        B = hex(low);
      return paintPix(w, h, (px, py) => mixRGB(A, B, steps(py / Math.max(1, h - 1), 5, px, py)));
    });
    c.drawImage(art, x, y);
  }
  // and grass.
  function tileGround(c, y, w, h) {
    c.drawImage(
      once('tground' + w + 'x' + h, () => groundArt(h, w)),
      0,
      y,
    );
  }
  const PICS = {
    // The four levels around the dial: space, field, Tama and cell.
    zoom(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1,
        dx = Math.min(14, cx - 7),
        dy = Math.min(12, cy - 7);
      tileArt(c, 'spaceField', spaceField, 30, 70, 0, 0, cx, cy);
      tileSky(c, cx, 0, w - cx, cy, '#9fd8fb', '#e2f6ff');
      tileSky(c, 0, cy, cx, h - cy, '#a6df82', '#6fbf55');
      tileArt(c, 'cellField', cellField, 70, 90, cx, cy, w - cx, h - cy);
      for (const [px, py] of [
        [0.12, 0.18],
        [0.3, 0.4],
        [0.42, 0.1],
        [0.06, 0.42],
      ])
        R(c, Math.round(px * w), Math.round(py * h), 1, 1, '#ffffff');
      spr(c, S.icon[0], cx - dx, cy - dy);
      spr(c, S.icon[1], cx + dx, cy - dy);
      spr(c, S.icon[2], cx - dx, cy + dy);
      spr(c, S.icon[3], cx + dx, cy + dy);
      blob(c, cx, cy, 8, 8, '#e7a91f');
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10;
        R(c, cx + Math.cos(a) * 6.6 - 0.5, cy + Math.sin(a) * 6.6 - 0.5, 2, 2, '#b67c10');
      }
      disc(c, cx, cy, 5, 5, P.k);
      disc(c, cx, cy, 4, 4, P.y);
      disc(c, cx - 1, cy - 2, 2, 1, '#ffe27a');
      R(c, cx + 1, cy - 3, 2, 2, '#ffffff');
    },
    blast(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1;
      tileArt(c, 'spaceField', spaceField, 70, 92 - cy, 0, 0, w, h);
      for (const [px, py] of [
        [0.08, 0.2],
        [0.3, 0.82],
        [0.52, 0.1],
        [0.78, 0.26],
        [0.93, 0.7],
        [0.66, 0.6],
        [0.2, 0.5],
        [0.42, 0.93],
      ])
        R(c, Math.round(px * w), Math.round(py * h), 1, 1, '#ffffff');
      blob(c, cx + 20, cy + 22, 12, 12, '#f7a8b8');
      R(c, cx + 10, cy + 13, 21, 2, '#fbd0d9');
      shadeBall(c, cx + 20, cy + 22, 12);
      spr(c, ROCKS[5][1], cx - 13, cy - 13);
      spr(c, S.drop, cx + 16, cy - 10);
      flightRocket(c, cx - 1, cy, true, 0);
    },
    scoop(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1,
        gy = cy - 9;
      tileSky(c, 0, 0, w, gy, '#9fd8fb', '#e2f6ff');
      tileGround(c, gy, w, h - gy);
      cloud(c, cx + 11, gy - 6);
      for (const [px, py] of [
        [0.1, 0.7],
        [0.86, 0.55],
        [0.3, 0.92],
        [0.7, 0.9],
        [0.5, 0.5],
      ]) {
        const x = Math.round(px * w),
          y = Math.round(py * h);
        R(c, x, y, 2, 1, '#74c05a');
        R(c, x + 1, y - 1, 1, 1, '#74c05a');
      }
      drawTama(c, cx - 12, cy + 5, { r: 5, type: 'rabbit', t: 1 });
      spr(c, S.poop, cx + 3, cy + 6);
      R(c, cx - 5, cy - 2, 1, 2, '#ffffff');
      R(c, cx + 11, cy - 3, 1, 2, '#ffffff');
      R(c, cx + 3, cy - 5, 1, 2, '#ffffff');
      drawHand(c, cx + 8, cy + 8);
    },
    feed(c, w, h) {
      const cx = w >> 1,
        gy = h - 5,
        fy = Math.round(h * 0.2);
      tileSky(c, 0, 0, w, gy, '#a2d9fb', '#e6f7ff');
      tileGround(c, gy, w, h - gy);
      drawTama(c, cx, gy + 1, { r: 9, type: 'cat', grow: 1, t: 1, face: 'wow' });
      spr(c, S.meat, cx - 14, fy + 2);
      spr(c, S.carrot, cx + 14, fy + 1);
      spr(c, S.bug, cx, fy - 4);
    },
    guard(c, w, h) {
      const cx = w >> 1,
        cy = h >> 1;
      tileArt(c, 'cellField', cellField, 75 - cx, 110 - cy, 0, 0, w, h);
      dots(c, cx, cy, 15, 'rgba(255,255,255,.4)', 30);
      drawCore(c, cx, cy, 8, 'calm', 0);
      drawGerm(c, cx - 13, cy - 11, 0.4);
      drawGerm(c, cx + 13, cy + 12, 1.3);
      drawGuard(c, cx + 11, cy - 10, 0, 0, -0.74);
    },
  };
  function paintPic(el) {
    const draw = PICS[el.dataset.id],
      w = el.clientWidth,
      h = el.clientHeight;
    if (!draw || !w || !h) return;
    wake();
    // Pick a whole number of device pixels per art pixel, close to 46 art pixels of height.
    const dpr = Math.min(window.devicePixelRatio || 1, 3),
      s = Math.max(1, Math.round((h * dpr) / 46));
    const lw = Math.ceil((w * dpr) / s),
      lh = Math.ceil((h * dpr) / s);
    let cv = el.firstElementChild;
    if (cv && cv.width === lw && cv.height === lh) return;
    if (!cv) {
      cv = document.createElement('canvas');
      el.appendChild(cv);
    }
    cv.width = lw;
    cv.height = lh;
    const c = cv.getContext('2d');
    c.imageSmoothingEnabled = false;
    draw(c, lw, lh);
  }
  // Paint after layout has finished delivering every resize, including a fold or rotation.
  const picWatch = window.ResizeObserver ? new ResizeObserver((list) => {
    for (const { target } of list) {
      if (target.paintRequest) continue;
      target.paintRequest = requestAnimationFrame(() => {
        target.paintRequest = 0;
        if (target.isConnected) paintPic(target);
      });
    }
  }) : null;
  if (window.customElements && !customElements.get('zoom-pic')) {
    customElements.define(
      'zoom-pic',
      class extends HTMLElement {
        connectedCallback() {
          if (picWatch) picWatch.observe(this);
          else paintPic(this);
        }
        disconnectedCallback() {
          if (picWatch) picWatch.unobserve(this);
          if (this.paintRequest) cancelAnimationFrame(this.paintRequest);
          this.paintRequest = 0;
        }
      },
    );
  }

  /* ---------- The arcade: dial menu, rounds, results and input ---------- */
  const PLAYS = [Space, Field, Feed, Guard]; // one game per zoom level, outermost first
  const IDS = PLAYS.map((G) => G.id);
  // One line under the screen says how to play: [by touch, by mouse or keyboard]. The touch lines fit in two lines on a
  // phone's outer screen (382 pixels wide), so the screen stays as large as it can be (roomForCaptions).
  const HINTS = {
    hold: ['Hold to fly up. Let go to sink. Gold drops, magnets and shields help.', 'Hold the mouse button or Space to fly up. Gold drops, magnets and shields help.'],
    tap: [
      'Tap or swipe poops before they go dark. A tap stops a squatting Tama.',
      'Click or drag over the poops, or steer with the arrow keys. A squatting Tama can be stopped.',
    ],
    drag: ['Tap or drag to catch either food in the bubble. Fill the five-point cell.', 'Move the mouse or press ← → to catch either food in the bubble. Fill the five-point cell.'],
    spin: [
      'Tap or drag toward germs to block them. Let suns, rice and vitamins in.',
      'Move the mouse or press ← → to swing the guard into the germs. Let suns, rice and vitamins in.',
    ],
  };
  const TILE_HINTS = { hold: 'Hold to fly', tap: 'Tap to scoop', drag: 'Drag to feed', spin: 'Swing to guard' };
  // The other lines under the screen. roomForCaptions measures these too.
  const MENU_LINE = 'Swipe or pinch the picture to zoom. Tap Play to start.';
  const PAUSE_LINES = ['Resume this round, or return to the dial.', 'Pause this round to return to the dial.'];
  // After a round. The stars are drawn large on the score card, so the line leaves them to screen readers.
  const resultLine = (score, stars, newBest, best, nextStar) =>
    'Score ' + score + '.' + (stars === null ? '' : ' ' + stars + ' of 3 stars.') + (newBest ? ' New best!' : ' Best ' + best + '.') + (nextStar ? ' Next star at ' + nextStar + '.' : '');
  const titleCase = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

  // mode: intro -> menu <-> play -> result
  let mode = 'menu',
    z = 0,
    zAnim = null,
    game = null,
    started = false,
    paused = false,
    readyT = 0,
    result = null,
    trans = null;
  let bang = 0,
    banged = false,
    clock = 0,
    worldT = 0,
    last = 0,
    teach = 0,
    raf = 0;
  let hit = null,
    sizeWatch = null,
    dialDrag = null,
    pinch = null,
    tap = null,
    scrub = null, // a finger sliding sideways over the picture, scrubbing the zoom
    lastWheel = 0;
  const touches = new Map(),
    offs = [];

  const starsOf = (G, s) => G.stars.filter((v) => s >= v).length;
  const bestOf = (G) => zs()[G.id] || 0;
  const totalStars = () => PLAYS.reduce((sum, G) => sum + starsOf(G, bestOf(G)), 0);
  const titleOf = (G) => (GAMES.find((row) => row[0] === G.id) || [])[1] || titleCase(G.name);
  const level = () => Math.round(clamp(z, 0, 3));
  const curLevel = () => (zAnim ? zAnim.to : level());
  const focusOn = (el) => {
    if (el) el.focus({ preventScroll: true });
  };
  // The line under the screen. Screen readers hear `spoken`, or the line itself.
  function caption(line, spoken) {
    const el = root && root.querySelector('.arc-status');
    if (el) el.textContent = line;
    if (spoken || line) broadcast(spoken || line);
  }

  function describeLevel() {
    const lv = level(),
      G = PLAYS[lv];
    hit.dial.setAttribute('aria-valuenow', String(lv + 1));
    hit.dial.setAttribute('aria-valuetext', titleCase(LV_NAMES[lv]));
    hit.play.setAttribute('aria-label', 'Play ' + titleOf(G));
    hit.out.disabled = lv === 0;
    hit.in.disabled = lv === 3;
    hit.lv.forEach((b, i) => b.setAttribute('aria-pressed', i === lv ? 'true' : 'false'));
  }
  // The right-hand page on sideways screens (fold.css shows it; it is hidden everywhere else): the four
  // games with their best scores. Tapping one opens its ready screen.
  function paintSide() {
    if (!root) return;
    root.querySelectorAll('[data-za-game]').forEach((b, i) => {
      const G = PLAYS[i],
        best = bestOf(G),
        n = starsOf(G, best);
      b.querySelector('small').textContent = best ? '★'.repeat(n) + '☆'.repeat(3 - n) + ' Best ' + best : TILE_HINTS[G.hint];
      b.setAttribute('aria-pressed', (game ? game === G : mode === 'menu' && curLevel() === i) ? 'true' : 'false');
    });
  }
  function pickGame(i) {
    if (trans || !PLAYS[i]) return;
    // On the very first visit the planet has not hatched yet. Picking a game skips that opening scene.
    if (mode === 'intro') {
      if (bang) return;
      endIntro();
    }
    // A round in progress is not thrown away by a stray tap on the other page.
    if (mode === 'play' && started) return caption(PAUSE_LINES[paused ? 0 : 1]);
    if (mode === 'result' && resultBusy()) return;
    startGame(i);
  }
  // Only the controls for the current mode can be reached.
  function syncHits() {
    const m = mode === 'menu',
      i = mode === 'intro',
      p = mode === 'play',
      r = mode === 'result';
    hit.play.hidden = !m;
    hit.dial.hidden = !(m || i);
    hit.out.hidden = !m;
    hit.in.hidden = !m;
    hit.lv.forEach((b) => {
      b.hidden = !m;
    });
    hit.quit.hidden = !(p && !started);
    hit.pause.hidden = !(p && started && !paused);
    hit.resume.hidden = hit.leave.hidden = !(p && paused);
    hit.again.hidden = !r;
    hit.back.hidden = !r;
    hit.dial.setAttribute('aria-label', i ? 'Press to hatch the planet' : 'Zoom dial');
    if (m) describeLevel();
    paintSide();
  }
  function settled() {
    describeLevel();
    const lv = level(),
      G = PLAYS[lv],
      b = bestOf(G);
    // On a touch screen the line under the screen says how fingers find a game; elsewhere the dial says it all.
    caption(touchy ? MENU_LINE : '', titleCase(LV_NAMES[lv]) + ' level. ' + titleOf(G) + '.' + (b ? ' Best ' + b + '.' : ''));
    paintSide();
  }
  function goLevel(n) {
    if (mode !== 'menu' || trans) return;
    n = clamp(Math.round(n), 0, 3);
    if (Math.abs(z - n) < 0.001) {
      z = n;
      zAnim = null;
      settled();
      return;
    }
    // The device takes about three quarters of a second to go from one view to the next (Bandai's capture).
    zAnim = { from: z, to: n, t: 0, dur: reduced ? 0.01 : 0.42 + 0.28 * Math.abs(n - z) };
    beeps.zoom(n > z);
    buzz(8);
  }
  // A quick iris wipe covers every change of scene.
  function swap(cb) {
    trans = { t: 0, dur: reduced ? 0.01 : 0.2, phase: 0, cb };
  }
  // Show a game's ready screen: a hand acts out the one gesture until the first touch.
  function ready(lv) {
    z = lv;
    zAnim = null;
    game = PLAYS[lv];
    fxReset();
    game.init();
    started = false;
    paused = false;
    readyT = 0;
    keys.clear();
    result = null;
    mode = 'play';
    syncHits();
    const how = HINTS[game.hint][touchy ? 0 : 1];
    caption(how, titleOf(game) + '. ' + how);
    focusOn(stage);
  }
  function beginRound() {
    if (mode !== 'play' || started || trans || paused) return;
    // The demos can loop for minutes. The first input starts a new game clock.
    game.t = 0;
    started = true;
    syncHits();
  }
  function releaseInput() {
    keys.clear();
    touches.clear();
    dialDrag = pinch = tap = scrub = null;
    if (game && mode === 'play') game.up();
  }
  function setPaused(value) {
    if (!root || mode !== 'play' || !started || trans || paused === value) return;
    releaseInput();
    paused = value;
    syncHits();
    cancelAnimationFrame(raf);
    if (paused) {
      render();
      caption('Paused at ' + game.score + ' points.');
      focusOn(hit.resume);
    } else {
      last = performance.now();
      caption(HINTS[game.hint][touchy ? 0 : 1]);
      focusOn(stage);
      raf = requestAnimationFrame(tick);
    }
  }
  function startGame(lv) {
    if (trans || mode === 'intro') return;
    swap(() => ready(lv));
  }
  // Bank scooped poop as biofuel and keep a best score, even when a round is left early.
  function keep() {
    if (!game) return 0;
    const s = zs(),
      before = s.fuel;
    if (game.bank) {
      s.fuel = Math.min(100, Math.round(s.fuel + game.bank));
      game.bank = 0;
    }
    if (started && game.score > bestOf(game)) s[game.id] = Math.floor(game.score);
    save();
    return s.fuel - before;
  }
  function finish() {
    const G = game,
      s = G.score,
      prev = bestOf(G),
      fuel = keep();
    result = { score: s, best: Math.max(prev, s), nb: s > prev && s > 0, stars: starsOf(G, s), t: 0,
      fuel, chime: 0, unlockAt: performance.now() + 700 };
    mode = 'result';
    syncHits();
    const nextStar = G.stars[result.stars];
    caption(resultLine(s, null, result.nb, result.best, nextStar), resultLine(s, result.stars, result.nb, result.best, nextStar));
    const status = root.querySelector('.arc-status'), summary = document.createElement('span');
    summary.textContent = status.textContent + ' ';
    const guide = document.createElement(G === Guard ? 'button' : 'a');
    guide.className = 'za-guide';
    if (G === Guard) {
      guide.type = 'button';
      guide.dataset.action = 'care';
      guide.textContent = 'Guide to care cells';
    } else {
      guide.dataset.dismissSheet = '';
      if (G === Feed) {
        guide.href = '#foods/pink/land/' + G.line;
        guide.textContent = LINES[G.line].cell + ' food guide';
      } else {
        guide.href = '#play/pink/travel/' + ORIGINAL_TRIPS[(G.stamps || []).at(-1) || 0];
        guide.textContent = 'Biofuel & travel guide';
      }
    }
    summary.append(guide);
    status.replaceChildren(summary);
    if (result.stars === 3) celebrate();
    focusOn(hit.again);
  }
  // A tap meant for the game must not dismiss the score card the moment it appears.
  const resultBusy = () => mode === 'result' && performance.now() < result.unlockAt;
  function toMenu() {
    if (trans || !game || resultBusy()) return;
    if (paused) {
      paused = false;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
    releaseInput();
    keep();
    swap(() => {
      mode = 'menu';
      game = null;
      result = null;
      fxReset();
      syncHits();
      settled();
      focusOn(hit.play);
    });
  }
  function again() {
    if (game && mode === 'result' && !resultBusy()) startGame(PLAYS.indexOf(game));
  }
  function endIntro() {
    mode = 'menu';
    zs().intro = true;
    save();
    syncHits();
    settled();
    teach = reduced ? 0 : 4.8;
    focusOn(hit.play);
  }
  function startBang() {
    if (bang || mode !== 'intro') return;
    if (reduced) {
      endIntro();
      return;
    }
    bang = 0.001;
    banged = false;
    beeps.bang();
    buzz([30, 50, 80]);
  }

  /* ---------- Keyboard ---------- */
  function onKeyDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key,
      onButton = e.target instanceof HTMLButtonElement;
    if (mode === 'intro') {
      if ((k === 'Enter' || k === ' ') && !onButton) {
        e.preventDefault();
        startBang();
      }
      return;
    }
    if (mode === 'menu') {
      if (k === 'ArrowRight' || k === 'ArrowUp' || k === '+' || k === '=') {
        e.preventDefault();
        goLevel(curLevel() + 1);
      } else if (k === 'ArrowLeft' || k === 'ArrowDown' || k === '-') {
        e.preventDefault();
        goLevel(curLevel() - 1);
      } else if (k === 'Home') {
        e.preventDefault();
        goLevel(0);
      } else if (k === 'End') {
        e.preventDefault();
        goLevel(3);
      } else if ((k === 'Enter' || k === ' ') && !onButton) {
        e.preventDefault();
        startGame(curLevel());
      }
      return;
    }
    if (mode === 'play') {
      if (k.toLowerCase() === 'p' && started && !e.repeat) {
        e.preventDefault();
        setPaused(!paused);
        return;
      }
      if (paused || onButton || trans) return;
      if (k === ' ' || k.startsWith('Arrow')) {
        e.preventDefault();
        keys.add(k);
        beginRound();
      }
      return;
    }
    if (mode === 'result' && (k === 'Enter' || k === ' ') && !onButton) {
      e.preventDefault();
      again();
    }
  }
  function onKeyUp(e) {
    keys.delete(e.key);
    // Space is a game control during a round, so it must not press whichever button has focus.
    if (mode === 'play' && !paused && e.key === ' ' && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
  }

  /* ---------- The dial: drag round it to scrub the zoom, press it to play ---------- */
  function dialAng(e) {
    const r = hit.dial.getBoundingClientRect(),
      dx = e.clientX - (r.left + r.width / 2),
      dy = e.clientY - (r.top + r.height / 2);
    return Math.hypot(dx, dy) < r.width * 0.09 ? null : Math.atan2(dy, dx);
  }
  function dialDown(e) {
    e.preventDefault();
    if (mode === 'intro') {
      startBang();
      return;
    }
    if (mode !== 'menu' || trans) return;
    try {
      hit.dial.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety */
    }
    dialDrag = { a: dialAng(e), acc: 0, z0: z, step: level(), id: e.pointerId };
    zAnim = null;
  }
  function dialMove(e) {
    if (!dialDrag || e.pointerId !== dialDrag.id) return;
    const a = dialAng(e);
    if (a === null) return;
    if (dialDrag.a !== null) {
      const d = a - dialDrag.a;
      dialDrag.acc += Math.atan2(Math.sin(d), Math.cos(d));
    }
    dialDrag.a = a;
    z = clamp(dialDrag.z0 + dialDrag.acc / (Math.PI / 4), -0.12, 3.12);
    const s = level();
    if (s !== dialDrag.step) {
      dialDrag.step = s;
      beeps.tick();
      buzz(8);
    }
  }
  function dialEnd(e) {
    if (!dialDrag || e.pointerId !== dialDrag.id) return;
    const turned = Math.abs(dialDrag.acc) > 0.14;
    dialDrag = null;
    if (!turned && e.type === 'pointerup') {
      startGame(level());
      return;
    }
    goLevel(level());
  }
  function onWheel(e) {
    if (mode !== 'menu') return;
    e.preventDefault();
    const now = performance.now();
    if (now - lastWheel < 240) return;
    lastWheel = now;
    goLevel(curLevel() + (e.deltaY < 0 ? 1 : -1));
  }

  /* ---------- The screen itself: play input; in the menu, pinch or slide the picture to zoom, tap it to zoom in ---------- */
  // Sliding a finger sideways over the picture scrubs the zoom, one level for every 40 screen pixels, as the
  // shell simulators' screens do: a finger moving left zooms in. Let go and it settles on the nearest level;
  // a quick flick carries on to the next one.
  const local = (e) => {
    const r = view.getBoundingClientRect();
    return { x: clamp(((e.clientX - r.left) / r.width) * W, 0, W), y: clamp(((e.clientY - r.top) / r.height) * H, 0, H) };
  };
  const pinchDist = () => {
    const [a, b] = [...touches.values()];
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  function viewDown(e) {
    e.preventDefault();
    if (paused || trans || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try {
      view.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety */
    }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = local(e);
    if (mode === 'intro') {
      startBang();
      return;
    }
    if (mode === 'menu') {
      if (touches.size === 2) {
        pinch = { d0: pinchDist(), z0: z };
        zAnim = null;
        tap = scrub = null;
      } else if (touches.size === 1) {
        tap = { x: p.x, y: p.y, t: clock };
        scrub = p.y < 130 ? { id: e.pointerId, x0: e.clientX, y0: e.clientY, z0: z, on: false, step: level(), trail: [[e.clientX, performance.now()]] } : null; // prettier-ignore
      }
      return;
    }
    if (mode === 'play') {
      beginRound();
      game.down(p);
    }
  }
  function viewMove(e) {
    if (paused) return;
    const previous = touches.get(e.pointerId);
    const held = !!previous;
    if (held) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = local(e);
    if (mode === 'menu') {
      if (pinch && touches.size >= 2) z = clamp(pinch.z0 + Math.log2(pinchDist() / pinch.d0) * 1.4, 0, 3);
      else if (scrub && e.pointerId === scrub.id && held) {
        const dx = e.clientX - scrub.x0,
          now = performance.now();
        scrub.trail.push([e.clientX, now]);
        while (scrub.trail.length > 2 && now - scrub.trail[0][1] > 110) scrub.trail.shift();
        if (!scrub.on && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(e.clientY - scrub.y0)) {
          scrub.on = true;
          tap = null;
          zAnim = null;
          scrub.z0 = z;
          scrub.x0 = e.clientX;
        }
        if (scrub.on) {
          const r = view.getBoundingClientRect();
          z = clamp(scrub.z0 - ((e.clientX - scrub.x0) / r.width) * (W / 40), -0.12, 3.12);
          if (level() !== scrub.step) {
            scrub.step = level();
            beeps.tick();
            buzz(8);
          }
        }
      }
      if (tap && dist(p.x, p.y, tap.x, tap.y) > 7) tap = null;
      return;
    }
    if (mode === 'play' && started && !trans && (held || e.pointerType === 'mouse')) {
      game.move(p, held, game === Field && previous && local({ clientX: previous.x, clientY: previous.y }));
    }
  }
  function viewEnd(e) {
    if (!touches.delete(e.pointerId)) return;
    const p = local(e);
    if (mode === 'menu') {
      if (pinch) {
        if (touches.size < 2) {
          pinch = null;
          goLevel(level());
        }
      } else if (scrub && scrub.on) {
        const [x1, t1] = scrub.trail[0],
          v = (e.clientX - x1) / Math.max(1, performance.now() - t1);
        // A flick left goes on to the next level in, a flick right to the next level out.
        goLevel(e.type === 'pointerup' && Math.abs(v) > 0.3 ? (v < 0 ? Math.floor(z + 0.02) + 1 : Math.ceil(z - 0.02) - 1) : level());
      } else if (tap && e.type === 'pointerup' && clock - tap.t < 0.5 && p.y < 130 && curLevel() < 3) goLevel(curLevel() + 1);
      tap = scrub = null;
      return;
    }
    // With two fingers down, lifting one must not let go of the rocket.
    if (mode === 'play' && started && !touches.size) game.up(p);
  }

  /* ---------- Score card ---------- */
  function drawResult(c) {
    const r = result,
      t = r.t,
      G = game;
    c.globalAlpha = Math.min(0.62, t * 3);
    R(c, 0, 0, W, H, '#10202a');
    c.globalAlpha = 1;
    if ((r.nb || r.stars === 3) && !reduced)
      for (let i = 0; i < 28; i++) {
        const cx = (i * 37 + 11) % W,
          cy = ((t * (38 + (i % 5) * 13) + i * 29) % (H + 12)) - 6;
        R(c, cx + Math.round(Math.sin(t * 3 + i) * 3), cy, 2, i % 3 ? 2 : 1, [P.y, P.p, P.s, P.l, '#ffffff'][i % 5]);
      }
    const x = 12,
      w = 126,
      h = 140,
      y = 38 + (reduced ? 0 : Math.round((1 - ease(Math.min(1, t / 0.32))) * 70));
    R(c, x + 2, y + 3, w, h, 'rgba(16,32,42,.5)');
    R(c, x, y - 1, w, h + 2, P.k);
    R(c, x - 1, y, w + 2, h, P.k);
    R(c, x, y, w, h, P.c);
    // A Tama sits on the card and reacts, as the device's Tama does after a game: it cheers for a star or a new best.
    const cheer = r.nb || r.stars > 0,
      jump = cheer && !reduced && t > 0.75 ? Math.round(Math.abs(Math.sin(t * 7)) * 4) : 0;
    drawTama(c, x + w - 14, y - jump, { r: 9, type: 'baby', t, face: cheer ? (jump > 2 ? 'cheer' : 'happy') : 'sad', ph: 0.6 });
    if (cheer && !reduced && Math.floor(t * 4) % 2) spr(c, S.star, x + w - 2, y - 15 - jump);
    R(c, x, y, w, 15, '#173f3d');
    text(c, G.name, 75, y + 4, P.y, { align: 'center' });
    text(c, reduced ? r.score : Math.round(r.score * ease(Math.min(1, t / 0.7))), 75, y + 22, P.k, { scale: 3, align: 'center' });
    for (let i = 0; i < 3; i++) {
      const at = 0.75 + i * 0.22,
        on = i < r.stars && (reduced || t > at);
      spr(c, on ? S.star : S.starOff, 57 + i * 18, y + 57, { scale: on && !reduced && t < at + 0.1 ? 3 : 2 });
    }
    const nextStar = G.stars[r.stars], bestText = r.nb ? 'NEW BEST!' : 'BEST ' + r.best;
    text(c, bestText, 75, y + 68, r.nb ? '#a64412' : '#3f6963', { align: 'center' });
    if (nextStar) text(c, 'NEXT STAR ' + nextStar, 75, y + 77, '#3f6963', { align: 'center' });
    G.fact.forEach((ln, i) => text(c, ln, 75, y + 88 + i * 8, '#173f3d', { align: 'center' }));
    if (r.fuel > 0) {
      const label = '+' + r.fuel + ' BIOFUEL',
        lw = textW(label) + 11,
        lx = Math.round(75 - lw / 2);
      spr(c, S.drop, lx + 4, y + 109);
      text(c, label, lx + 11, y + 106, '#2f7d4f');
    }
    button(c, 19, y + 115, 52, 16, 'AGAIN', P.y);
    button(c, 79, y + 115, 52, 16, 'BACK', '#ffffff');
  }

  /* ---------- Loop ---------- */
  function update(dt) {
    if (paused) return;
    clock += dt;
    if (trans) {
      trans.t += dt;
      if (trans.phase === 0 && trans.t >= trans.dur) {
        trans.cb();
        trans.phase = 1;
        trans.t = 0;
      } else if (trans.phase === 1 && trans.t >= trans.dur) trans = null;
    }
    if (teach > 0) {
      teach -= dt;
      if (mode !== 'menu' || zAnim || Math.abs(z) > 0.01) teach = 0;
    }
    if (zAnim) {
      zAnim.t += dt;
      const k = Math.min(1, zAnim.t / zAnim.dur);
      z = lerp(zAnim.from, zAnim.to, ease(k));
      if (k >= 1) {
        z = zAnim.to;
        zAnim = null;
        gaugeT = GAUGE.show;
        beeps.land();
        settled();
      }
    }
    if (gaugeT > 0) {
      gaugeT -= dt;
      if (mode !== 'menu' || zAnim) gaugeT = 0;
    }
    if (mode === 'intro' && bang) {
      bang += dt;
      if (!banged && bang >= 0.45) {
        banged = true;
        fx.shake = 0.4;
        burst(75, 92, [P.y, P.p, P.s, '#ffffff', P.g], 46, 110, 1, 40);
      }
      if (bang > BANG) {
        bang = 0;
        endIntro();
      }
    }
    if (!reduced && (mode === 'intro' || (mode === 'menu' && z < 1.02))) {
      worldT += dt;
      if (worldT > 0.085) {
        worldT = 0;
        renderWorld(clock * 0.018);
      }
    }
    if (mode === 'play') {
      if (!started) {
        readyT += dt;
        if (game.demo) game.demo(reduced ? 0.4 : readyT);
      } else if (!trans) {
        game.update(dt);
        if (game.done) finish();
      }
    } else if (mode === 'result') {
      result.t += dt;
      const lit = result.t > 0.75 ? Math.min(result.stars, Math.floor((result.t - 0.75) / 0.22) + 1) : 0;
      if (lit > result.chime) {
        result.chime = lit;
        beeps.pick(lit * 3);
        buzz(12);
      }
    }
    fxUpdate(dt);
  }
  function render() {
    const sceneTime = reduced ? 1 : clock;
    if (mode === 'intro') drawIntro(g, sceneTime, bang);
    else if (mode === 'menu') {
      const G = PLAYS[level()];
      drawZoom(g, z, sceneTime);
      drawMenuUI(g, sceneTime, z, G, starsOf(G, bestOf(G)), bestOf(G), teach);
    } else {
      game.draw(g);
      fxDraw(g);
      if (mode === 'play') {
        if (!started) {
          drawHint(g, game.hint, reduced ? 0.4 : readyT);
          drawDialIcon(g);
        } else if (paused) {
          R(g, 0, 0, W, H, 'rgba(14,28,39,.68)');
          R(g, 19, 64, 112, 89, P.k);
          R(g, 21, 66, 108, 85, P.c);
          text(g, 'PAUSED', 75, 72, P.k, { align: 'center', scale: 2 });
          button(g, 31, 94, 88, 22, 'RESUME', P.y, { icon: 'play' });
          button(g, 31, 121, 88, 22, 'ZOOM DIAL', '#ffffff');
        } else {
          blob(g, 141, 9, 7, 7, '#e7a91f');
          R(g, 138, 6, 2, 7, P.k);
          R(g, 142, 6, 2, 7, P.k);
        }
      } else drawResult(g);
    }
    if (trans && !reduced) {
      const k = clamp(trans.t / trans.dur, 0, 1);
      iris(g, 75, 110, (trans.phase === 0 ? 1 - k : k) * 142);
    }
    present();
  }
  function tick(now) {
    if (!root) return;
    if (!root.isConnected) {
      unmount();
      return;
    }
    let elapsed = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    if (!document.hidden) {
      // On a busy phone, finish UI transitions on time. Short simulation steps keep fast
      // food and germs from jumping through their collision points if a frame runs late.
      while (elapsed > 0) {
        const dt = Math.min(elapsed, 1 / 30);
        update(dt);
        elapsed -= dt;
      }
      render();
    }
    raf = requestAnimationFrame(tick);
  }

  /* ---------- Opening and closing inside the site's sheet ---------- */
  const hitBox = (name, label, x, y, w, h, round) =>
    '<button type="button" class="za-hit' +
    (round ? ' round' : '') +
    '" data-za="' +
    name +
    '" style="--x:' +
    x +
    ';--y:' +
    y +
    ';--w:' +
    w +
    ';--h:' +
    h +
    '">' +
    label +
    '</button>';
  // The pixel screen, with an invisible, named control over each thing drawn on it, so that a keyboard
  // or a screen reader can reach them. Positions are in screen pixels.
  const arcadeBody = () =>
    '<div class="arc za" data-game="zoom"><div class="za-stage lit" tabindex="-1" role="group" aria-label="Zoom Arcade screen">' +
    '<canvas class="za-screen" width="150" height="220" aria-hidden="true"></canvas>' +
    hitBox('play', 'Play', 41, 133, 68, 23) +
    '<div class="za-hit round" data-za="dial" role="slider" tabindex="0" aria-label="Zoom dial" aria-valuemin="1" aria-valuemax="4" aria-valuenow="1" aria-valuetext="Space" style="--x:55;--y:176;--w:40;--h:40"></div>' +
    hitBox('out', 'Zoom out', 9, 188, 22, 22, true) +
    hitBox('in', 'Zoom in', 119, 188, 22, 22, true) +
    hitBox('l0', 'Space', 37, 175, 18, 18, true) +
    hitBox('l1', 'Field', 54, 158, 18, 18, true) +
    hitBox('l2', 'Tama', 78, 158, 18, 18, true) +
    hitBox('l3', 'Cell', 95, 175, 18, 18, true) +
    hitBox('quit', 'Back to the zoom dial', 130, 0, 20, 20, true) +
    hitBox('pause', 'Pause round', 126, 0, 24, 24) +
    hitBox('resume', 'Resume round', 29, 92, 92, 26) +
    hitBox('leave', 'Back to the zoom dial', 29, 119, 92, 26) +
    hitBox('again', 'Play again', 17, 151, 56, 20) +
    hitBox('back', 'Back to the zoom dial', 77, 151, 56, 20) +
    '</div>' +
    '<div class="za-side" role="group" aria-label="The four games">' +
    PLAYS.map(
      (G, i) =>
        '<button type="button" class="za-row" data-za-game="' +
        i +
        '" aria-pressed="false"><span class="arc-art" aria-hidden="true"><zoom-pic data-id="' +
        G.id +
        '"></zoom-pic></span><span class="za-row-text"><b>' +
        titleOf(G) +
        '</b><small></small></span></button>',
    ).join('') +
    '</div>' +
    gameFoot() +
    '</div>';
  // Every listener is remembered so that closing the sheet removes it again.
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    offs.push(() => target.removeEventListener(type, fn, opts));
  }
  function mount(el, id) {
    unmount();
    wake();
    root = el;
    useStoredArt(el);
    reduced = !!motionPreference?.matches;
    if (motionPreference?.addEventListener) on(motionPreference, 'change', (event) => { reduced = event.matches; });
    stage = el.querySelector('.za-stage');
    view = el.querySelector('.za-screen');
    vg = view.getContext('2d');
    const q = (name) => el.querySelector('[data-za="' + name + '"]');
    hit = { play: q('play'), dial: q('dial'), out: q('out'), in: q('in'), lv: [0, 1, 2, 3].map((i) => q('l' + i)),
      quit: q('quit'), pause: q('pause'), resume: q('resume'), leave: q('leave'), again: q('again'), back: q('back') };

    // Paint the other levels' backdrops a moment after opening, one at a time, so that turning the dial
    // later never waits for one.
    const later = [() => once('space', spaceArt), () => sceneField(bufA.c, 0), () => sceneTama(bufA.c, 0), () => cellBack(bufA.c), () => cellBack(bufA.c, CELL.y)];
    later.forEach((f, i) => {
      const id = setTimeout(() => root === el && f(), 400 + i * 150);
      offs.push(() => clearTimeout(id));
    });
    on(document, 'keydown', onKeyDown);
    on(document, 'keyup', onKeyUp);
    const interrupt = () => { releaseInput(); setPaused(true); };
    on(window, 'blur', interrupt);
    on(window, 'pagehide', interrupt);
    on(document, 'visibilitychange', () => {
      if (document.hidden) interrupt();
      last = performance.now();
    });
    on(window, 'pointerdown', wakeAudio, true);
    on(window, 'keydown', wakeAudio, true);
    on(window, 'resize', fit);
    on(hit.dial, 'pointerdown', dialDown);
    on(hit.dial, 'pointermove', dialMove);
    on(hit.dial, 'pointerup', dialEnd);
    on(hit.dial, 'pointercancel', dialEnd);
    on(stage, 'wheel', onWheel, { passive: false });
    on(stage, 'contextmenu', (e) => e.preventDefault());
    on(hit.play, 'click', () => {
      if (mode === 'menu') startGame(curLevel());
    });
    on(hit.out, 'click', () => goLevel(curLevel() - 1));
    on(hit.in, 'click', () => goLevel(curLevel() + 1));
    hit.lv.forEach((b, i) => on(b, 'click', () => goLevel(i)));
    on(hit.quit, 'click', toMenu);
    on(hit.pause, 'click', () => setPaused(true));
    on(hit.resume, 'click', () => setPaused(false));
    on(hit.leave, 'click', toMenu);
    on(root, 'click', (e) => {
      const row = e.target.closest('[data-za-game]');
      if (row) pickGame(Number(row.dataset.zaGame));
    });
    on(hit.again, 'click', again);
    on(hit.back, 'click', toMenu);
    on(view, 'pointerdown', viewDown);
    on(view, 'pointermove', viewMove);
    on(view, 'pointerup', viewEnd);
    on(view, 'pointercancel', viewEnd);
    on(view, 'lostpointercapture', viewEnd);
    // During a round, a stray tap beside the sheet must not close the game. The close button still does.
    on(
      sheet,
      'click',
      (e) => {
        if (e.target === sheet && mode === 'play' && started) e.stopImmediatePropagation();
      },
      true,
    );
    // The sheet's header is as wide as the sheet, so it tells us when the sheet changes width.
    if (window.ResizeObserver) {
      sizeWatch = new ResizeObserver(fit);
      sizeWatch.observe(sheetBody.querySelector('.sheet-top'));
      sizeWatch.observe(root.querySelector('.arc-foot'));
    }

    mode = 'menu';
    z = level();
    zAnim = null;
    game = null;
    result = null;
    trans = null;
    bang = 0;
    teach = 0;
    started = false;
    paused = false;
    dialDrag = pinch = tap = scrub = null;
    touches.clear();
    keys.clear();
    fxReset();
    fit();
    const i = IDS.indexOf(id);
    if (i >= 0) ready(i);
    else if (!zs().intro) {
      mode = 'intro';
      syncHits();
      focusOn(hit.dial);
      broadcast('Press the dial to hatch the planet.');
    } else {
      syncHits();
      settled();
      focusOn(hit.play);
    }
    last = performance.now();
    render();
    raf = requestAnimationFrame(tick);
  }
  function unmount() {
    if (!root) return;
    keep();
    cancelAnimationFrame(raf);
    raf = 0;
    offs.forEach((off) => off());
    offs.length = 0;
    if (sizeWatch) {
      sizeWatch.disconnect();
      sizeWatch = null;
    }
    // The enlarged screen can hold 16 MB; give it back now rather than whenever the browser collects it,
    // since Safari limits the memory all canvases on a page may use. The arcade is closed or replaced here.
    view.width = view.height = 0;
    root = stage = view = vg = hit = null;
    localArt = null;
    game = null;
    result = null;
    trans = null;
    zAnim = null;
    keys.clear();
    fxReset();
    refreshFunTiles();
  }
  // 'zoom' opens the dial; a game's id opens that game's ready screen.
  function open(id) {
    showSheet('Zoom Arcade · Fan games', arcadeBody());
    mount(sheetBody.querySelector('.za'), id);
  }
  // A sheet's close event arrives late, so check that the arcade is not already open again.
  document.getElementById('sheet').addEventListener('close', () => {
    if (root && (!sheet.open || !root.isConnected)) unmount();
  });

  // The line of text on a Fun zone tile.
  function stat(id) {
    if (id === 'zoom') {
      const n = totalStars();
      return n ? n + ' of 12 stars' : 'Four fan-made action games';
    }
    const G = PLAYS[IDS.indexOf(id)];
    if (!G) return '';
    const best = bestOf(G),
      n = starsOf(G, best);
    return best ? 'Best ' + best + ' ' + '★'.repeat(n) + '☆'.repeat(3 - n) : TILE_HINTS[G.hint];
  }

  return {
    open,
    stat,
    art: (id) => '<zoom-pic data-id="' + id + '"></zoom-pic>',
    stars: totalStars,
    // For tools/check-zoom.py, which plays each game with a simple robot.
    debug: {
      get open() {
        return !!root;
      },
      get mode() {
        return mode;
      },
      get game() {
        return game;
      },
      get started() {
        return started;
      },
      get z() {
        return z;
      },
      get result() {
        return result;
      },
      PLAYS,
      keys,
      TRIPS,
      LINES,
      begin: beginRound,
      step(dt, quiet) {
        update(dt);
        if (root && !quiet) render();
      },
      // Draw the dial menu as it looks with the dial at zz (a fraction is part way through a zoom) at scene time t.
      menuFrame(zz, t) {
        const G = PLAYS[Math.round(clamp(zz, 0, 3))];
        drawZoom(g, zz, t);
        drawMenuUI(g, t, zz, G, starsOf(G, bestOf(G)), bestOf(G), 0);
        if (root) present();
      },
    },
  };
})();
