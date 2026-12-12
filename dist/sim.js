'use strict';
// Shell simulators: the screen, the dial and the three buttons. One simulator per shell, each with its
// own saved Tama. The rules are in sim-core.js, the pictures in sim-art.js, the minigames in sim-games.js.
// Everything sits inside tamaSim so its short names cannot clash with the rest of the site.
//
// The screen is the device's own 128 x 128 pixels, drawn in whole pixels and enlarged.
// Turn the dial through Space, Field, Tama and Cell, with Galaxy outside Space on Neon. A opens the
// menu for that view, B confirms, C goes back; holding the dial opens Lab mode.
// The screen also answers touch (sim-touch.js reads the gestures; "Touch on the screen" below says what each
// does). Every gesture ends up as a press of A, B or C or a turn of the dial, so the games never need to know
// which was used. A scene may say how touch works on it:
//   tap(x, y)    a tap at that point of the screen; return true if it was used (otherwise a tap is B)
//   pad          the screen is a set of buttons held down by fingers: 'A' or 'B' (all of it), 'lr' (left A,
//                right B), 'abc' (thirds), 'rub' (left A, right B, and sliding across presses the other)
//   point(x, y)  steer by pointing: called as a finger touches and moves
//   axis, stepPx dragging along 'x' or 'y' turns the dial one step per stepPx screen pixels
const tamaSim = (() => {
  const T = TSIM,
    A = simArt,
    W = 128,
    H = 128;
  const NAVY = '#12127a',
    WHITE = '#ffffff',
    GOLD = '#ffe45c';
  const LEVELS = ['Space', 'Field', 'Tama', 'Cell'];
  // The original four views keep their ids. Neon's Galaxy is one step outside Space.
  const minZoom = (id) => id === 'neon' ? -1 : 0;
  const levelName = (lv) => lv === -1 ? 'Galaxy' : LEVELS[lv];
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const buf = A.mk(W, H),
    g = buf.c,
    bufB = A.mk(W, H),
    bufC = A.mk(W, H);

  let root = null,
    view = null,
    vg = null,
    stageEl = null,
    sayEl = null,
    offs = [],
    raf = 0,
    last = 0,
    sizeWatch = null;
  let S = null, // the saved game of the open shell
    shell = '',
    fw = '',
    model = null;
  let time = 0, // seconds since the simulator opened; drives every animation
    simAcc = 0,
    saveIn = 0;
  const held = { A: false, B: false, C: false }; // buttons being held down right now (a few minigames use this)
  // A touch screen: the hints on the screen speak of tapping. Turns true the first time a finger is used.
  let touchy = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  let zoom = 2,
    zt = null, // zoom transition { from, to, t }
    zwant = null, // a level asked for while the screen was still zooming: the next zoom goes there
    stack = [], // scenes above the world; the top one gets the buttons
    queue = [], // things waiting to be shown (evolution, level up, a message)
    banner = null; // a short label after a zoom or a field change

  /* ---------- Sound (follows the Fun zone's switch) ---------- */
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
      gn.gain.setValueAtTime(o.vol === undefined ? 0.035 : o.vol, t0);
      gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      osc.connect(gn);
      gn.connect(audioCtx.destination);
      osc.start(t0);
      osc.stop(t0 + d + 0.02);
    } catch {
      /* no audio */
    }
  }
  const snd = {
    key: () => tone(1480, 0.03, { vol: 0.02 }),
    ok: () => tone(1175, 0.06),
    back: () => tone(660, 0.05, { vol: 0.025 }),
    no: () => tone(180, 0.16, { type: 'sawtooth', to: 110, vol: 0.04 }),
    zoom: (inward) => tone(inward ? 520 : 880, 0.11, { to: inward ? 940 : 470, vol: 0.03 }),
    call: () => [0, 0.18, 0.36].forEach((at) => tone(1568, 0.09, { at })),
    eat: () => tone(330, 0.05, { to: 260, vol: 0.03 }),
    good: () => [784, 988, 1319].forEach((f, i) => tone(f, 0.08, { at: i * 0.08 })),
    bad: () => [392, 330, 262].forEach((f, i) => tone(f, 0.12, { at: i * 0.12, type: 'triangle', vol: 0.06 })),
    evolve: () => [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.11, { at: i * 0.1 })),
    bang: () => {
      tone(95, 0.5, { type: 'sawtooth', to: 38, vol: 0.07 });
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.12, { at: 0.25 + i * 0.07 }));
    },
    step: (n = 0) => tone(620 * Math.pow(1.06, n), 0.05, { vol: 0.03 }),
    coin: () => [1319, 1760].forEach((f, i) => tone(f, 0.06, { at: i * 0.06 })),
    sweep: () => tone(900, 0.18, { to: 300, type: 'triangle', vol: 0.04 }),
    star: () => [1568, 1976, 2349].forEach((f, i) => tone(f, 0.14, { at: i * 0.12, type: 'triangle', vol: 0.05 })),
  };

  /* ---------- Drawing helpers ---------- */
  const spr = (name, pal) => A.role(fw, name, pal);
  const put = (c, name, f, x, y, flip) => A.draw(c, spr(name), f, x, y, flip);
  const txt = (c, str, x, y, color = NAVY, o) => A.text(c, fw, str, x, y, color, o);
  const txtW = (str) => A.textW(fw, str);
  const box = (c, x, y, w, h, kind = 'box72') => A.panel(c, spr(kind), x, y, w, h, 7);
  function bar(c, x, y, w, h, col = GOLD) {
    c.fillStyle = col;
    c.fillRect(x + 1, y, w - 2, h);
    c.fillRect(x, y + 1, w, h - 2);
  }
  // White text with a navy edge, for words laid over scenery.
  const label = (c, str, x, y, o = {}) => {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) txt(c, str, x + dx, y + dy, o.edge || NAVY, o); // prettier-ignore
    txt(c, str, x, y, o.color || WHITE, o);
  };
  // Three short glints fan out after a completed action. The timer belongs to the scene.
  function glints(c, x, y, age, color = GOLD) {
    if (motionPreference.matches || age < 0 || age >= 0.45) return;
    const p = age / 0.45, reach = 4 + 9 * p, size = p > 0.68 ? 1 : 2;
    for (let i = -1; i <= 1; i++) {
      const px = Math.round(x + i * reach), py = Math.round(y - reach * (i === 0 ? 1 : 0.55) + 4 * p * p);
      c.fillStyle = color;
      c.fillRect(px - size, py, 2 * size + 1, 1);
      c.fillRect(px, py - size, 1, 2 * size + 1);
      c.fillStyle = WHITE;
      c.fillRect(px, py, 1, 1);
    }
  }
  const charName = (id) => (ATLAS.names[id] ? ATLAS.names[id].name : id);
  const tick2 = () => Math.floor(time * 2); // the device animates at about two frames a second
  const say = (line) => {
    if (sayEl && sayEl.textContent !== line) sayEl.textContent = line;
  };
  const tell = (line) => {
    say(line);
    broadcast(line);
  };

  /* ---------- Scenes ---------- */
  // A scene is { draw(c), update(dt), press(btn), turn(dir), busy }. "busy" scenes stop the Tama's clock
  // (a minigame, an animation); menus and messages let it run, as on the device.
  const top = () => stack[stack.length - 1] || null;
  function push(scene) {
    stack.push(scene);
    syncShortcuts();
    if (scene.enter) scene.enter();
    return scene;
  }
  function pop(scene) {
    const i = scene ? stack.indexOf(scene) : stack.length - 1;
    if (i < 0) return;
    const [gone] = stack.splice(i, 1);
    if (gone.leave) gone.leave();
    syncShortcuts();
    describe();
  }
  const clearScenes = () => {
    stack = [];
    syncShortcuts();
  };

  // A pop-up list, like the device's A menu. items: [label, run, { off: 'why not' }]
  function menu(items, o = {}) {
    let at = clamp(o.at || 0, 0, items.length - 1);
    // Where the box sits on the screen.
    const place = () => {
      const w = Math.min(W - 6, Math.max(...items.map((it) => txtW(it[0]))) + 22),
        h = items.length * 14 + 9;
      return { x: o.left ? 3 : W - w - 3, y: o.top ? 3 : H - h - 3, w, h };
    };
    const scene = {
      kind: 'menu',
      axis: 'y', // dragging up and down moves through the items
      stepPx: 14,
      draw(c) {
        const { x, y, w, h } = place();
        box(c, x, y, w, h);
        items.forEach((it, i) => {
          const yy = y + 4 + i * 14;
          if (i === at) {
            bar(c, x + 4, yy + 1, w - 8, 13);
            put(c, 'arrows', 3, x + 1, yy - 1);
          }
          txt(c, it[0], x + 15, yy, it[2] && it[2].off ? '#8a8fb8' : NAVY);
        });
      },
      press(b) {
        if (b === 'A') {
          at = (at + 1) % items.length;
          snd.key();
          tell(items[at][0]);
        } else if (b === 'B') {
          const it = items[at];
          if (it[2] && it[2].off) {
            snd.no();
            tell(it[2].off);
            return;
          }
          snd.ok();
          if (!o.keep) pop(scene);
          it[1]();
        } else if (b === 'C') {
          snd.back();
          pop(scene);
          if (o.back) o.back();
        }
      },
      turn(d) {
        at = (at + d + items.length) % items.length;
        snd.key();
        tell(items[at][0]);
      },
      // Touch: tap an item to choose it. A tap beside the menu closes it, as C does.
      tap(px, py) {
        const { x, y, w, h } = place();
        if (px < x - 3 || px > x + w + 3 || py < y - 3 || py > y + h + 3) return (scene.press('C'), true);
        at = clamp(Math.floor((py - y - 4) / 14), 0, items.length - 1);
        scene.press('B');
        return true;
      },
      describe: () => 'Menu: ' + items[at][0] + '. A next, B choose, C back.',
    };
    push(scene);
    tell(scene.describe()); // a screen reader hears that the menu opened, and where it starts
    return scene;
  }

  // Shorten a label that would run into the number beside it.
  function fitLabel(str, width) {
    if (txtW(str) <= width) return str;
    let cut = String(str);
    while (cut.length > 1 && txtW(cut + '..') > width) cut = cut.slice(0, -1);
    return cut.trimEnd() + '..';
  }
  // A full-screen list with a title: shop shelves, the pantry, the collection.
  // rows: { label, right, icon: sprite, frame, off, note }  o: { title, onPick(row, i), onBack, empty, foot(row), footLines }
  // footLines: 2 gives the line under the list two lines (split the foot's text with \n); the list then shows three rows.
  function list(rows, o) {
    let at = 0,
      first = 0;
    const two = o.footLines === 2,
      SHOW = two ? 3 : 5,
      FOOT = two ? 84 : 104; // where the foot's box starts
    const footOf = () => rows[at] && (o.foot ? o.foot(rows[at]) : rows[at].note);
    const scene = {
      kind: 'list',
      rows,
      axis: 'y',
      stepPx: 16,
      draw(c) {
        put(c, 'menubg', 0, 0, 0);
        c.fillStyle = NAVY;
        c.fillRect(0, 0, W, 16);
        txt(c, o.title, 5, 0, WHITE);
        if (o.right) {
          const rStr = o.right();
          txt(c, rStr, W - 4, 0, GOLD, { align: 'right' });
          if (o.coin) put(c, 'gcoin', 0, W - 7 - txtW(rStr) - 16, 0);
        }
        box(c, 2, 17, W - 4, SHOW * 16 + 6);
        if (!rows.length) txt(c, o.empty || 'Nothing here yet', W / 2, 50, '#6a6f9a', { align: 'center' });
        for (let i = first; i < Math.min(rows.length, first + SHOW); i++) {
          const r = rows[i],
            y = 20 + (i - first) * 16;
          if (i === at) bar(c, 5, y, W - 10, 16);
          let x = 8;
          const s = typeof r.icon === 'function' ? r.icon() : r.icon;
          if (s && s.src) {
            // Field toys have padding for ground placement. Use their painted bounds on a 16px shelf.
            const crop = s.lite && String(r.key).startsWith('toy_') ? A.inkBox(s) : { x: 0, y: 0, w: s.w, h: s.h };
            const scale = Math.min(1, 16 / Math.max(crop.w, crop.h));
            const width = Math.round(crop.w * scale), height = Math.round(crop.h * scale);
            const f = clamp(r.frame || 0, 0, s.n - 1);
            c.drawImage(
              s.src, (f % s.cols) * s.w + crop.x, Math.floor(f / s.cols) * s.h + crop.y, crop.w, crop.h,
              x + Math.round((16 - width) / 2), y + Math.round((16 - height) / 2), width, height,
            );
            x += 18;
          }
          const rw = r.right !== undefined && r.right !== '' ? txtW(String(r.right)) + 5 : 0;
          txt(c, fitLabel(r.label, W - 8 - x - rw), x, y, r.off ? '#8a8fb8' : NAVY);
          if (rw) txt(c, String(r.right), W - 8, y, r.off ? '#8a8fb8' : '#b0306a', { align: 'right' });
        }
        if (first > 0) put(c, 'arrows', 0, W / 2 - 8, 10);
        if (first + SHOW < rows.length) put(c, 'arrows', 1, W / 2 - 8, 15 + SHOW * 16);
        const foot = footOf();
        if (foot && two) {
          box(c, 2, FOOT, W - 4, 42, 'box40');
          foot.split('\n').slice(0, 2).forEach((line, k) => txt(c, fitLabel(line, W - 14), W / 2, FOOT + 4 + k * 17, NAVY, { align: 'center' }));
        } else if (foot) {
          box(c, 2, 104, W - 4, 22, 'box24');
          if (o.sale && o.sale()) {
            put(c, 'sale', 0, 6, 107);
            txt(c, foot, W / 2 + 18, 107, '#b0306a', { align: 'center' });
          } else txt(c, foot, W / 2, 107, NAVY, { align: 'center' });
        }
      },
      move(d) {
        if (!rows.length) return;
        at = (at + d + rows.length) % rows.length;
        first = clamp(first, Math.max(0, at - SHOW + 1), at);
        snd.key();
        tell(rows[at].label + (rows[at].right !== undefined ? ', ' + rows[at].right : '') + (rows[at].say ? '. ' + rows[at].say : ''));
      },
      press(b) {
        if (b === 'A') scene.move(1);
        else if (b === 'B') {
          const r = rows[at];
          if (!r) return;
          if (r.off) {
            snd.no();
            tell(typeof r.off === 'string' ? r.off : 'Not available yet.');
            return;
          }
          snd.ok();
          o.onPick(r, at, scene);
        } else if (b === 'C') {
          snd.back();
          pop(scene);
          if (o.onBack) o.onBack();
        }
      },
      turn: (d) => scene.move(d),
      // Touch: tap a row to light it up, and tap it again (or the line under the list) to choose it.
      // A tap on the title goes back.
      tap(x, y) {
        if (y < 16) return (scene.press('C'), true);
        const i = first + Math.floor((y - 20) / 16);
        if (y >= 20 && y < 20 + SHOW * 16 && i < rows.length) {
          if (i === at) scene.press('B');
          else scene.move(i - at);
        } else if (y >= FOOT && footOf()) scene.press('B');
        return true;
      },
      set(newRows) {
        rows = scene.rows = newRows;
        at = clamp(at, 0, Math.max(0, rows.length - 1));
        first = clamp(first, 0, Math.max(0, rows.length - SHOW));
      },
      describe: () => o.title + '. ' + (rows[at] ? rows[at].label : o.empty || 'Empty') + '. A next, B choose, C back.',
    };
    push(scene);
    tell(scene.describe());
    return scene;
  }

  // A text box across the bottom of the screen. Press A or B to go on.
  function message(str, then, o = {}) {
    const lines = A.wrapText(fw, str, W - 18);
    let page = 0;
    const pages = Math.ceil(lines.length / 3);
    const scene = {
      kind: 'message',
      busy: !!o.busy,
      draw(c) {
        if (o.back) o.back(c);
        box(c, 1, 72, W - 2, 55, 'box48');
        lines.slice(page * 3, page * 3 + 3).forEach((ln, i) => txt(c, ln, 9, 77 + i * 14));
        if (page < pages - 1 && tick2() % 2) put(c, 'tri', 0, W - 22, 110);
      },
      press(b) {
        if (b === 'C' && o.optional) {
          pop(scene);
          return;
        }
        snd.key();
        if (++page >= pages) {
          pop(scene);
          if (then) then();
        } else tell(lines.slice(page * 3, page * 3 + 3).join(' '));
      },
      describe: () => lines.slice(page * 3, page * 3 + 3).join(' ') + ' Press B.',
    };
    tell(lines.slice(0, 3).join(' '));
    return push(scene);
  }
  const ask = (str, yes, no, o = {}) =>
    message(str, () => menu([[o.yes || 'Yes', yes], [o.no || 'No', no || (() => {})]], { back: no }), o); // prettier-ignore

  /* ---------- The Tama on screen ---------- */
  const pet = { x: 256, y: 290, tx: 256, ty: 290, dir: 1, wait: 0, act: '', until: 0, blinkAt: 2, hx: 32, htx: 32, hdir: 1, hwait: 2 };
  const WALK = { x0: 40, x1: 472, y0: 250, y1: 330 }; // where Tamas walk on the guide's own 512 x 512 field painting
  // Where Tamas walk on each device field picture: its open ground, traced on the sprite pack's pictures (December 8,
  // 2026) as x, y corners on the 512 x 512 picture. On the owner's device a Tama walks anywhere on the ground, never over
  // trees or water. Water Tamas keep to the open water under the surface and Sky Tamas to the sea of clouds (estimates).
  // `not` keeps a statue clear (x0, y0, x1, y1). tools/sim-data/ground.py draws these over a local sprite pack.
  // prettier-ignore
  const GROUND = {
    land: { area: [22, 214, 120, 208, 240, 212, 266, 234, 300, 250, 350, 256, 390, 266, 404, 282, 400, 300, 380, 312, 340, 316, 300, 322, 250, 314, 210, 306, 140, 300, 98, 298, 96, 268, 70, 256, 22, 254] },
    water: { area: [22, 188, 490, 188, 490, 202, 440, 206, 392, 214, 376, 234, 374, 296, 330, 304, 240, 302, 204, 294, 198, 234, 160, 208, 60, 204, 22, 202] },
    sky: { area: [22, 250, 150, 242, 270, 252, 440, 254, 490, 250, 490, 470, 22, 470] },
    forest: { area: [96, 232, 160, 222, 240, 226, 300, 234, 330, 244, 372, 250, 388, 272, 380, 300, 350, 316, 300, 318, 220, 318, 160, 322, 110, 316, 84, 290, 80, 256] },
    tropical: { area: [140, 222, 200, 222, 244, 220, 304, 214, 350, 216, 384, 224, 388, 250, 384, 284, 368, 304, 330, 314, 260, 318, 190, 328, 150, 318, 118, 296, 102, 262, 108, 230], not: [[252, 184, 302, 242]] },
    ice: { area: [78, 228, 180, 216, 186, 240, 240, 248, 262, 252, 330, 242, 376, 232, 388, 248, 390, 300, 386, 316, 300, 322, 200, 322, 100, 320, 78, 306] },
    cosmic: { area: [306, 210, 380, 204, 410, 216, 414, 250, 408, 286, 392, 298, 330, 302, 270, 308, 214, 326, 194, 350, 190, 366, 140, 370, 100, 366, 92, 330, 96, 306, 110, 292, 180, 294, 240, 286, 292, 274, 306, 242] },
    newtama: { area: [152, 238, 230, 228, 296, 232, 312, 250, 312, 288, 296, 312, 270, 334, 240, 350, 160, 356, 110, 350, 60, 344, 22, 340, 22, 306, 70, 302, 140, 298, 150, 262] },
    tama: { area: [80, 212, 190, 206, 196, 222, 300, 222, 312, 200, 400, 196, 436, 212, 440, 240, 420, 268, 400, 282, 300, 286, 298, 330, 296, 388, 200, 388, 196, 330, 194, 286, 96, 282, 78, 256], not: [[226, 332, 282, 398]] },
  };
  // The expanded pack maps are separate 512 × 256 landscapes. Keep feet on the clearings,
  // floes or banks visible in their seven lighting variants. Toy positions are simulator estimates.
  // prettier-ignore
  const WIDE_GROUND = {
    forest: { area: [110, 118, 152, 105, 205, 112, 255, 111, 281, 103, 333, 108, 362, 119, 380, 137, 407, 150, 396, 167, 369, 188, 322, 203, 249, 213, 193, 220, 143, 209, 110, 190, 119, 169, 121, 144] },
    tropical: { area: [120, 144, 153, 124, 197, 119, 253, 120, 307, 117, 357, 119, 396, 127, 418, 143, 441, 151, 418, 164, 370, 177, 303, 185, 239, 188, 175, 193, 132, 190, 118, 173] },
    ice: { area: [121, 132, 135, 123, 165, 122, 189, 123, 230, 121, 258, 127, 263, 143, 239, 149, 211, 155, 173, 151, 124, 150], islands: [[321, 145, 339, 134, 394, 131, 429, 133, 446, 140, 436, 152, 402, 155, 372, 154, 349, 157], [76, 194, 94, 184, 126, 176, 158, 176, 185, 180, 207, 188, 197, 201, 171, 202, 143, 208, 99, 207], [264, 200, 290, 189, 315, 183, 344, 176, 365, 179, 391, 188, 419, 198, 412, 211, 385, 215, 355, 225, 318, 225, 281, 219]], toys: [[156, 137], [224, 138], [349, 144], [405, 143], [113, 191], [163, 191], [303, 201], [371, 201]] },
    cosmic: { area: [96, 110, 124, 96, 167, 92, 223, 89, 281, 89, 340, 90, 405, 98, 399, 124, 412, 145, 427, 166, 415, 191, 386, 208, 326, 217, 266, 221, 205, 221, 143, 209, 120, 186, 106, 167, 83, 158, 83, 128] },
    newtama: { area: [58, 93, 80, 83, 141, 86, 170, 93, 184, 110, 189, 123, 171, 133, 140, 138, 103, 139, 64, 139, 49, 125, 48, 107], islands: [[69, 186, 87, 175, 115, 170, 161, 169, 192, 175, 202, 188, 188, 201, 154, 207, 110, 206, 78, 201], [311, 112, 327, 99, 358, 94, 397, 96, 422, 97, 437, 105, 453, 116, 475, 124, 478, 148, 479, 171, 466, 170, 451, 154, 425, 147, 382, 139, 341, 132, 320, 127]], toys: [[85, 119], [150, 115], [102, 186], [158, 186], [338, 111], [373, 121], [408, 117], [445, 129]] },
    tama: { area: [103, 125, 161, 120, 236, 120, 250, 127, 269, 126, 270, 119, 378, 120, 413, 120, 444, 125, 438, 149, 428, 166, 425, 185, 378, 204, 335, 211, 272, 211, 195, 210, 140, 211, 99, 201, 79, 185, 90, 165, 87, 143] },
  };
  function mood() {
    const t = S.tama;
    if (!t) return 'none';
    if (t.stage === 'egg' || t.stage === 'dead') return t.stage;
    if (t.asleep) return 'sleep';
    if (t.dying || t.ill) return 'sick';
    if (t.squat) return 'squat';
    if (t.call.hunger > 0 || t.call.happy > 0) return 'call';
    if (pet.act && time < pet.until) return pet.act;
    if (T.riceBalls(t) <= 1 || t.happy <= 4) return 'sad';
    return 'idle';
  }
  // Which body, eyes and mouth frame to show, and a mark above the head.
  function pose(m) {
    const k = tick2(),
      blink = time > pet.blinkAt && time < pet.blinkAt + 0.16;
    if (time > pet.blinkAt + 0.2) pet.blinkAt = time + rnd(2, 5);
    switch (m) {
      case 'sleep':
        return { b: 14, e: -1, m: -1, mark: ['e_zzz', k % 4], dy: k % 4 === 0 ? 1 : 0 };
      case 'sick':
        return { b: 18 + (k % 2), e: 6, m: 2, mark: ['e_skull', k % 2] };
      case 'squat':
        return { b: 4, e: 4, m: 0, dx: k % 2 ? 1 : -1, mark: ['e_sweat', 0] };
      case 'call':
        return { b: k % 2 ? 0 : 4, e: 3, m: k % 2 ? 3 : 2, mark: k % 2 ? ['e_exclbig', 0] : null };
      case 'sad':
        return { b: 9, e: blink ? 7 : 4, m: 2, mark: k % 6 === 0 ? ['e_sweat', 0] : k % 6 === 3 ? ['e_scribble', k % 2] : null };
      case 'joy':
        return { b: k % 2 ? 3 : 10, e: 2, m: 1, mark: ['e_note', k % 2], dy: k % 2 ? -3 : 0 };
      case 'eat':
        return { b: 5, e: k % 2 ? 1 : 0, m: Math.floor(time * 6) % 2 ? 7 : 0 };
      case 'no':
        return { b: 9, e: 6, m: 2, dx: Math.floor(time * 8) % 2 ? 1 : -1, mark: ['e_anger', 0] };
      case 'look':
        return { b: 2, e: 0, m: 0, mark: k % 2 ? ['e_q', 0] : null };
      case 'wave':
        return { b: 8, e: 1, m: 1, mark: ['e_sun', k % 2] };
      case 'dance':
        return { b: [3, 10, 12, 1][k % 4], e: 2, m: 6, mark: ['e_note', k % 2], dx: k % 2 ? 2 : -2 };
      case 'love':
        return { b: 3, e: 11, m: 1, mark: ['e_heartbig', k % 2] };
      default:
        return { b: k % 2, e: blink ? 7 : 0, m: 0 };
    }
  }
  // Now and then an idle Tama does something small.
  function idleWhim(dt) {
    if (mood() !== 'idle' || (pet.wait -= dt) > 0) return;
    pet.wait = rnd(3, 8);
    const t = S.tama;
    pet.act = t.happy >= 15 && Math.random() < 0.5 ? 'joy' : pick(['look', 'wave', 'look', '']);
    pet.until = time + (pet.act === 'joy' ? 2 : 1);
  }
  function act(name, secs) {
    pet.act = name;
    pet.until = time + secs;
  }
  function drawPet(c, x, y, o = {}) {
    const t = S.tama;
    if (!t || t.stage === 'dead') return;
    if (t.stage === 'egg') {
      const s = A.field.egg(fw, S.field),
        wob = Math.floor(time * 4) % 6 === 0 ? 1 : 0;
      if (o.small) A.draw(c, s, wob, x, y);
      else if (s.src) c.drawImage(s.src, (wob % s.cols) * s.w, 0, s.w, s.h, x, y + (wob ? -1 : 0), 64, 64);
      return;
    }
    const p = o.pose || pose(mood());
    const size = o.small ? 32 : 64;
    if (!o.noShadow) {
      c.fillStyle = 'rgba(20,30,90,.18)';
      c.fillRect(x + size * 0.22, y + size - 3, size * 0.56, 2);
      c.fillRect(x + size * 0.3, y + size - 4, size * 0.4, 4);
    }
    // A Tama dyed by a Be Juice keeps its colour across every browser, leaving its eyes and mouth untouched.
    A.drawChar(c, fw, t.id, p, x + (p.dx || 0), y + (p.dy || 0), { small: o.small, flip: o.flip, eyesFrom: t.eyes, hue: t.hue, pastel: t.pastel });
    if (p.mark && !o.noMark) {
      const s = spr(p.mark[0]);
      A.draw(c, s, p.mark[1], x + size - (o.small ? 8 : 16), y - (o.small ? 4 : 2) + (s.h > 16 ? -8 : 0));
    }
    if (!o.pose && t.squat && !motionPreference.matches) {
      const shift = tick2() % 2, mid = y + Math.round(size * 0.65);
      c.fillStyle = '#fff6a8';
      for (const side of [-1, 1]) {
        const edge = side < 0 ? x - 3 : x + size + 2;
        c.fillRect(edge, mid - 3 + shift, 2, 1);
        c.fillRect(edge + side, mid + shift, 2, 1);
        c.fillRect(edge, mid + 3 + shift, 2, 1);
      }
    }
  }

  /* ---------- The four views ---------- */
  const lightNow = () => T.light(S.clock);
  const morningNow = () => T.dayMin(S.clock) >= 360 && T.dayMin(S.clock) < 540;
  const planetStage = () => [0, 0, 1, 1, 2, 3, 4, 5, 6, 7, 8][clamp(S.planet.level, 0, 10)];
  const gloomy = () => S.poops.filter((p) => p.dark && p.field === S.field).length >= 4 || (S.tama && (S.tama.ill || S.tama.dying));
  // Guide graphics draw space live: drifting, twinkling stars and the planet turning (sim-art.js, live).
  const ownSpace = () => spr('stars').lite;
  function sky(c) {
    if (ownSpace()) return A.live.space(c, S.field, time);
    const s = spr('stars'),
      dx = Math.floor(time * 3) % 128;
    A.draw(c, s, 0, -dx, 0);
    A.draw(c, s, 0, 128 - dx, 0);
    const far = spr('stars3');
    if (!far.lite) {
      const dx2 = Math.floor(time * 1.4) % 128;
      A.draw(c, far, 0, -dx2, 0);
      A.draw(c, far, 0, 128 - dx2, 0);
    }
    const tw = spr('stars2');
    if (tick2() % 3) A.draw(c, tw, 0, 0, 0);
  }
  function viewSpace(c) {
    sky(c);
    if (T.starNightAt(S.clock)) {
      // One streak every eleven seconds or so, across the top of the sky from right to left.
      const ph = (time % 11) / 1.3;
      if (ph < 1) {
        const sx = 134 - ph * 160,
          sy = -2 + ph * 30 + (Math.floor(time / 11) % 3) * 5,
          own = spr('shootstar');
        if (!own.lite) A.draw(c, own, 0, Math.round(sx) - 8, Math.round(sy) - 20);
        else c.fillStyle = 'rgba(255,255,255,.55)';
        if (own.lite) {
          for (let i = 1; i < 8; i++) c.fillRect(Math.round(sx + i * 4), Math.round(sy - i * 0.75), 3, 1);
          c.fillStyle = '#fff6a8';
          c.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 3, 3);
          c.fillStyle = '#ffffff';
          c.fillRect(Math.round(sx), Math.round(sy), 1, 1);
        }
      }
    }
    const day = new Date(S.clock),
      md = day.getMonth() * 100 + day.getDate();
    if ((md === 1124 || md === 1125) && !spr('sleigh').lite) {
      // Christmas Eve and Christmas Day: a sleigh crosses the sky now and then (the guide's calendar note). Device graphics only.
      const ph = (time % 17) / 5;
      if (ph < 1) {
        const x = Math.round(140 - ph * 330),
          y = 6 + Math.round(Math.sin(ph * 9) * 3);
        A.draw(c, spr('reindeer'), tick2() % 2, x, y);
        A.draw(c, spr('reindeer'), (tick2() + 1) % 2, x + 30, y + 1);
        A.draw(c, spr('sleigh'), 0, x + 58, y);
        A.draw(c, spr('santa'), 0, x + 92, y - 6);
      }
    } else if (md === 1 && lightNow() === 2) {
      // New Year's night: fireworks.
      const n = Math.floor(time / 1.6);
      A.draw(c, spr('fireworks'), Math.floor((time % 1.6) * 2.6) % 4, (n * 53) % 70, 2 + ((n * 29) % 24));
    }
    const p = A.field.planet(fw, S.field, S.planet.level);
    const sad = S.tama && S.tama.stage === 'dead';
    const k = tick2();
    const face = sad ? 4 : k % 9 === 0 ? 1 : zt || banner || zoomGauge ? 3 : 0;
    if (p.lite) A.live.planet(c, S.field, planetStage(), 64, 56 + Math.round(Math.sin(time * 1.4)), time, { sad, face });
    else A.draw(c, sad && !spr('psad').lite ? spr('psad') : p, sad ? 0 : face, 32, 26 + (k % 2));
    // Tama Stars, upper left: Tamas remembered.
    S.stars.slice(-6).forEach((st, i) => {
      const x = 3 + i * 11, y = 3 + ((k + i) % 4 === 0 && !motionPreference.matches ? 1 : 0);
      put(c, 'e_star', 0, x, y);
      const shiningStar = T.STAR_RESCUE.includes(shell) && st.age >= 30;
      if (ownSpace() && shiningStar && (motionPreference.matches || (k + i * 2) % 6 < 4)) {
        c.fillStyle = '#fff6c1';
        c.fillRect(x + 7, y, 3, 1);
        c.fillRect(x + 8, y - 1, 1, 3);
      }
    });
    if (S.fuel >= 100) A.draw(c, spr('rocketsm'), k % 4, 92, 54);
    if (zoomQuiet()) return;
    label(c, S.planet.name || 'New planet', W / 2, 94, { align: 'center' });
    label(c, 'Lv. ' + S.planet.level, W / 2, 108, { align: 'center', color: GOLD });
  }
  // The Field view slides along with the Tama, as on the owner's device, and the Tama can walk about the screen:
  // the picture moves only to keep the Tama's feet inside the middle of the screen.
  const cam = { x: -1, y: -1 };
  // While a toy's spot is being chosen the picture slides to that spot instead (camFocus: a point on the field).
  let camFocus = null;
  // While Clean Poop's water crosses the field: the screen x of its front. Tamas it reaches are pushed along in
  // front of it, surprised, as in Bandai's capture of Clean Poop (how-to page, gif_travel_01.gif).
  let washFront = null;
  function camera() {
    const maxY = ground().height - H;
    if (cam.x < 0) ((cam.x = pet.x - 64), (cam.y = pet.y - 84));
    if (camFocus) {
      const tx = clamp(camFocus[0] - 64, 0, 512 - 128),
        ty = clamp(camFocus[1] - 84, 0, maxY),
        k = motionPreference.matches ? 1 : 0.3;
      cam.x = Math.round(cam.x + (tx - cam.x) * k);
      cam.y = clamp(Math.round(cam.y + (ty - cam.y) * k), 0, maxY);
      return { x: cam.x, y: cam.y };
    }
    // Follow the rider around the Ferris Wheel or off the Balance Ball. Other toys keep their seat in view.
    const [px, py] = (toyCtl && pet.play && pet.play.on && toyCtl.where(pet)) || [pet.x, pet.y];
    cam.x = clamp(Math.round(clamp(cam.x, px - 92, px - 36)), 0, 512 - 128);
    cam.y = clamp(Math.round(clamp(cam.y, py - 104, py - 60)), 0, maxY);
    return { x: cam.x, y: cam.y };
  }
  // Toy spots on the guide's painting, left to right: pairs 0-1 and 2-3 can each hold one large toy. An expanded field
  // spreads eight spots evenly across the ground in four pairs. Where the device puts its spots is an estimate.
  const TOY_SPOTS = [[96, 262], [208, 300], [330, 258], [436, 304]]; // prettier-ignore
  const EXTRA_TOY_SPOTS = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [Math.round(WALK.x0 + ((WALK.x1 - WALK.x0) * (k + 0.5)) / 8), k % 2 ? 302 : 264]);
  // The ground of a field as drawn now: traced on a device picture, or the band of the guide's own painting.
  const grounds = {};
  function fieldMap(fid = S.field) {
    return A.field.map(fw, fid, fieldMapVariant(), morningNow(), T.capacity(S, fid) === 8);
  }
  function ground(fid = S.field) {
    const map = fieldMap(fid), device = !!GROUND[fid] && !map.lite,
      slots = T.capacity(S, fid),
      key = fw + ':' + fid + ':' + device + ':' + slots + ':' + map.h;
    if (grounds[key]) return grounds[key];
    const g = device ? (map.h === 256 ? WIDE_GROUND[fid] : GROUND[fid]) : { area: [WALK.x0, WALK.y0, WALK.x1, WALK.y0, WALK.x1, WALK.y1, WALK.x0, WALK.y1] },
      areas = [g.area, ...(g.islands || [])], points = areas.flat(),
      xs = points.filter((_, i) => i % 2 === 0), ys = points.filter((_, i) => i % 2 === 1),
      inArea = (area, x, y) => {
        let hit = false;
        for (let i = 0, j = area.length - 2; i < area.length; j = i, i += 2)
          if ((area[i + 1] > y) !== (area[j + 1] > y) && x < ((area[j] - area[i]) * (y - area[i + 1])) / (area[j + 1] - area[i + 1]) + area[i]) hit = !hit;
        return hit;
      },
      inside = (x, y) => areas.some((area) => inArea(area, x, y)) && !(g.not || []).some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1),
      // A Tama's feet need a little room on every side.
      on = (x, y) => inside(x, y) && inside(x - 6, y) && inside(x + 6, y) && inside(x, y - 3) && inside(x, y + 3),
      spots = [],
      placed = new Map();
    for (let y = 4; y < map.h; y += 8) for (let x = 4; x < map.w; x += 8) if (on(x, y)) spots.push([x, y]);
    if (!spots.length) spots.push([256, 290]);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) },
      near = (x, y) => (on(x, y) ? [x, y] : spots.reduce((b, s) => (Math.hypot(s[0] - x, s[1] - y) < Math.hypot(b[0] - x, b[1] - y) ? s : b))),
      // Every other pixel of a straight walk stays on the ground.
      line = (x0, y0, x1, y1) => {
        const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 2);
        for (let k = 1; k <= n; k++) if (!on(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n)) return false;
        return true;
      },
      // A saved place (0 to 1 across the ground's box), such as a poop's, moved onto the ground.
      at = (nx, ny) => {
        const k = nx + ',' + ny;
        if (!placed.has(k)) placed.set(k, near(box.x0 + nx * (box.x1 - box.x0), box.y0 + ny * (box.y1 - box.y0)));
        return placed.get(k);
      };
    // Toy locations are estimates: spread evenly across the ground, back and front in turn.
    let toys = g.toys || (slots === 8 ? EXTRA_TOY_SPOTS : TOY_SPOTS);
    if (device && !g.toys) {
      const room = spots.filter(([x, y]) => on(x - 20, y + 8) && on(x, y + 8) && on(x + 20, y + 8)),
        pool = room.length >= 4 ? room : spots,
        midY = pool.map((s) => s[1]).sort((a, b) => a - b)[pool.length >> 1],
        lo = Math.min(...pool.map((s) => s[0])),
        hi = Math.max(...pool.map((s) => s[0]));
      toys = Array.from({ length: slots }, (_, k) => {
        const tx = lo + ((hi - lo) * (k + 0.5)) / slots,
          ty = midY + (k % 2 ? 14 : -14);
        return pool.reduce((b, s) => (Math.hypot(s[0] - tx, s[1] - ty) < Math.hypot(b[0] - tx, b[1] - ty) ? s : b));
      });
    }
    return (grounds[key] = { device, height: map.h, inside, on, near, line, at, toys });
  }
  // Somewhere new on the ground, within reach of a straight walk.
  function stroll(g, x, y, reach) {
    for (let k = 0; k < 12; k++) {
      const tx = x + rnd(-reach, reach),
        ty = y + rnd(-reach / 2, reach / 2);
      if (g.on(tx, ty) && g.line(x, y, tx, ty)) return [tx, ty];
    }
    return [x, y];
  }
  const wanderers = [];
  let walkGround = null;
  function fieldMapVariant() {
    const l = lightNow();
    // The device keeps seven pictures of each field: clear, misty, bright, grey, sunset, night and dark night.
    const t = S.tama,
      dark = S.poops.filter((p) => p.dark && p.field === S.field).length,
      grim = dark >= 6 || !!(t && (t.ill || t.dying));
    if (l === 2) return gloomy() ? 6 : 5;
    if (l === 1) return 4;
    return grim ? 3 : gloomy() ? 1 : S.planet.level >= 6 ? 2 : 0;
  }
  // Guide graphics: small moving things over the painted scenes (sim-art.js, live.ambient).
  function life(c, fid, view, layer, hz) {
    A.live.ambient(c, fid, time, { view, layer, hz, tod: lightNow(), gloom: gloomy() });
  }
  function viewField(c, zoomOut = 0) {
    const map = fieldMap(),
      cam = camera();
    if (!map.src) return; // the field picture is still arriving
    if (zoomOut) {
      const h = W * map.h / map.w;
      c.drawImage(map.src, 0, 0, map.w, map.h, 0, (H - h) / 2, W, h);
    }
    else c.drawImage(map.src, cam.x, cam.y, 128, 128, 0, 0, 128, 128);
    if (zoomOut) return;
    if (map.lite) life(c, S.field, 'field', 'back');
    const things = [],
      g = ground(),
      toys = toyField();
    tamaToys.fw = fw;
    // Toys, with the Tamas playing on them (sim-toys.js).
    things.push(...toys.drawables(cam, drawTamaAt));
    S.poops
      .filter((p) => p.field === S.field)
      .forEach((p) => {
        const [x, y] = g.at(p.x, p.y);
        things.push({ y, draw: () => A.draw(c, spr('poop', p.dark ? 1 : 0), tick2() % 4, x - 8 - cam.x, y - 14 - cam.y) });
      });
    // A Tama the water has reached stands just in front of it, its feet at the water's edge.
    const front = washFront && time - washFront.at < 0.25 ? washFront.x : null, // a wash left over from a closed scene is ignored
      shoved = (sx) => front !== null && sx > front - 15;
    const SHOVED = { b: 4, e: 3, m: 3, mark: ['e_exclbig', 0] };
    wanderers.forEach((wd) => {
      if (toys.busy(wd)) return;
      const sx = Math.round(wd.x - cam.x),
        push = shoved(sx);
      things.push({ y: wd.y, draw: () => drawTamaAt(c, wd, push ? front - 15 : sx, Math.round(wd.y - cam.y), { pose: push ? SHOVED : { b: wd.rest ? 0 : tick2() % 2, e: 0, m: 0 }, flip: push ? false : wd.dir > 0, shadow: true }) });
    });
    if (S.tama && S.tama.stage !== 'dead' && !toys.busy(pet)) {
      const sx = Math.round(pet.x - cam.x),
        push = shoved(sx) && !['egg'].includes(S.tama.stage);
      things.push({ y: pet.y, draw: () => drawPet(c, (push ? front - 15 : sx) - 16, pet.y - 30 - cam.y, push ? { small: true, pose: SHOVED } : { small: true, flip: pet.dir > 0 }) });
    }
    things.sort((a, b) => a.y - b.y).forEach((t) => t.draw(c));
    if (map.lite) life(c, S.field, 'field', 'front');
  }
  // A Tama in the field with its feet at (x, y) on the screen: this shell's own Tama or one released into the field.
  // look: { pose, flip, shadow } — the toys choose the pose while a Tama plays.
  function drawTamaAt(c, who, x, y, look) {
    if (who === pet) return drawPet(c, x - 16, y - 30, { small: true, flip: look.flip, pose: look.pose, noShadow: !look.shadow });
    if (look.shadow) {
      c.fillStyle = 'rgba(20,30,90,.18)';
      c.fillRect(x - 9, y - 1, 18, 2);
      c.fillRect(x - 6, y - 2, 12, 4);
    }
    // A released Tama keeps the colour a Be Juice gave it.
    A.drawChar(c, fw, who.id, look.pose, x - 16, y - 30, { small: true, flip: look.flip, eyesFrom: who.eyes, hue: who.hue, pastel: who.pastel });
    const mk = look.pose && look.pose.mark;
    if (mk) {
      const s = spr(mk[0]);
      A.draw(c, s, mk[1], x + 8, y - 34 + (s.h > 16 ? -8 : 0));
    }
  }
  // The toys out in the field now, and the Tamas playing with them (sim-toys.js).
  let toyCtl = null;
  const toyField = () => toyCtl || (toyCtl = tamaToys.field({ ground: () => ground(), layout: () => T.toyLayout(S, S.field) }));
  const toySprite = (key) => (key.startsWith('lab:') ? tamaLab.craftSprite(key) : tamaToys.icon(fw, key));
  function walk(dt) {
    const t = S.tama;
    const moving = t && !['egg', 'dead'].includes(t.stage) && !t.asleep && !t.ill && !t.squat;
    // The stroll at Tama level: a few steps, a pause, a few steps back. It stops for anything that needs attention.
    if (moving && mood() === 'idle') {
      const gap = pet.htx - pet.hx;
      if (Math.abs(gap) < 1) {
        if ((pet.hwait -= dt) <= 0) {
          pet.htx = rnd(6, 58);
          pet.hwait = rnd(1.5, 5);
        }
      } else {
        pet.hdir = gap > 0 ? 1 : -1;
        pet.hx += pet.hdir * Math.min(Math.abs(gap), 9 * dt);
      }
    } else if (!moving || mood() === 'call' || mood() === 'sick') pet.htx = pet.hx;
    // A new field or a change of graphics brings new ground: every Tama gives up where it was heading and, if it
    // stands off the ground, steps onto the nearest piece of it.
    const g = ground();
    if (g !== walkGround) {
      walkGround = g;
      if (toyCtl) toyCtl.clear();
      for (const o of [pet, ...wanderers]) {
        if (!g.on(o.x, o.y)) [o.x, o.y] = g.near(o.x, o.y);
        [o.tx, o.ty] = [o.x, o.y];
      }
    }
    // Outside toys: Tamas at a loose end walk over and play (sim-toys.js). The shell's own Tama only does so while it
    // needs nothing; it stops the moment it calls, falls ill, needs the toilet or goes to sleep.
    const toys = toyField(),
      free = moving && ['idle', 'joy', 'look', 'wave'].includes(mood());
    if (pet.play && !free) toys.stop(pet);
    if (moving && !toys.busy(pet)) {
      const dx = pet.tx - pet.x,
        dy = pet.ty - pet.y,
        d = Math.hypot(dx, dy);
      if (d < 2) {
        if (!toys.arrive(pet) && (pet.rest = (pet.rest || 0) - dt) <= 0) {
          const go = free && !pet.play && toys.offer(pet, 0.4);
          [pet.tx, pet.ty] = go || stroll(g, pet.x, pet.y, 140);
          pet.rest = rnd(1, 4);
        }
      } else {
        const sp = 14 * dt;
        pet.x += (dx / d) * Math.min(sp, d);
        pet.y += (dy / d) * Math.min(sp, d);
        if (Math.abs(dx) > 1) pet.dir = dx > 0 ? 1 : -1;
      }
    }
    for (const wd of wanderers) {
      if (toys.busy(wd)) {
        wd.rest = true;
        continue;
      }
      const dx = wd.tx - wd.x,
        dy = wd.ty - wd.y,
        d = Math.hypot(dx, dy);
      wd.rest = d < 2;
      if (d < 2) {
        if (!toys.arrive(wd) && (wd.wait -= dt) <= 0) {
          const go = !wd.play && toys.offer(wd, 0.6);
          [wd.tx, wd.ty] = go || stroll(g, wd.x, wd.y, 110);
          wd.wait = rnd(2, 7);
        }
      } else {
        const step = Math.min(10 * dt, d);
        wd.x += (dx / d) * step;
        wd.y += (dy / d) * step;
        if (Math.abs(dx) > 1) wd.dir = dx > 0 ? 1 : -1;
      }
    }
    tamaToys.fw = fw;
    toys.update(dt, S.tama && S.tama.stage !== 'dead' ? [pet, ...wanderers] : wanderers);
  }
  function settleWanderers() {
    if (toyCtl) toyCtl.clear();
    wanderers.length = 0;
    const g = ground();
    (S.released[S.field] || []).forEach((r, i) => {
      const [x, y] = g.at(((i * 131 + 60) % 432) / 432, ((i * 47 + 20) % 80) / 80);
      wanderers.push({ id: r.id, eyes: r.eyes, hue: r.hue, pastel: r.pastel, x, y, tx: x, ty: y, dir: 1, wait: i, rest: true });
    });
  }
  function viewTama(c, o = {}) {
    const fid = S.field, // where the Tama is: a Kid that has just changed field is still its old field's Kid
      bg = A.field.bg(fw, fid, lightNow() * 2 + (o.wide ? 0 : 1), morningNow()),
      hz = Math.floor(128 * (o.wide ? 0.37 : 0.47)); // where the painted scene's horizon is (paintScene in sim-art.js)
    A.draw(c, bg, 0, 0, 0);
    if (bg.lite) life(c, fid, 'tama', 'back', hz);
    // At Tama level the Tama strolls from side to side, as on the device.
    if (!o.noPet) drawPet(c, Math.round(pet.hx), 42, { flip: pet.hdir > 0 && Math.abs(pet.htx - pet.hx) > 1 && mood() === 'idle' });
    // Too long without a wash and dust clings to it (Bandai's manual, Clean Tama: "I'm dirty...").
    if (!o.noPet && T.dirty(S)) drawDirt(c, Math.round(pet.hx), 42);
    // A Sparkling Drink leaves the Tama twinkling for a while.
    if (!o.noPet && S.tama && S.tama.sparkle > S.clock && !['egg', 'dead'].includes(S.tama.stage)) {
      const k = motionPreference.matches ? 0 : Math.floor(time * 5);
      [[4, 8], [46, 2], [52, 34], [-2, 40]].forEach(([dx, dy], i) => {
        if (motionPreference.matches ? i % 2 === 0 : (k + i * 3) % 8 < 4) put(c, 'e_sparkle', (k + i) % 4, Math.round(pet.hx) + dx, 42 + dy);
      });
    }
    // In front of the Tama only in its own view: a minigame keeps its playing field clear.
    if (bg.lite && !o.noPet) life(c, fid, 'tama', 'front', hz);
  }
  // Device graphics: four organelles that float slowly over the cell picture, each near its own corner of the screen.
  const drift = [[8, 22, 0], [86, 20, 3], [6, 66, 5], [88, 68, 1]].map(([x, y, f], i) => ({ x, y, f, ph: i * 1.9 }));
  // The cells a Tama carries: field cells, food cells, rice balls, suns and care-mistake spirals.
  // A Baby shows the field cells gathered so far. From Kid on, the Tama shows four cells of the field it grew up in:
  // the four matching cells that made it evolve (the owner's device; TamaVault: "Four matching cells evolve your
  // Baby into that field's Kid"). Bbmarutchi never found four, so it keeps the cells it had as a Baby.
  // Rice balls and suns count to six on the device; spirals are shown up to six as well, so every cell fits.
  function cellIcons() {
    const t = S.tama,
      out = [];
    if (!t || ['egg', 'dead'].includes(t.stage)) return out;
    if (t.stage === 'baby' || t.stage === 'bb') for (const [fid, n] of Object.entries(t.cells)) for (let i = 0; i < Math.min(n, 4); i++) out.push(A.field.cell(fw, fid));
    // A Kid in another field shows one of that field's cells for every 15 minutes there (T.fieldCells).
    else if (ATLAS.fields[t.field]) for (const fid of T.fieldCells(t)) out.push(A.field.cell(fw, fid));
    // Food cells: four at most, the oldest first (T.foodIcons). Each is the cell of the food that made it.
    for (const key of T.foodIcons(t)) {
      const [fid, i] = key.split(':');
      if (FOOD_CELLS[fid] && FOOD_CELLS[fid][i]) out.push(A.field.foodCell(fw, fid, Number(i)));
    }
    for (let i = 0; i < Math.min(6, t.rice); i++) out.push(spr('ic_rice'));
    for (let i = 0; i < Math.min(6, t.sun); i++) out.push(spr('ic_sun'));
    for (let i = 0; i < Math.min(6, t.mistakes); i++) out.push(spr('ic_spiral'));
    return out;
  }
  // Device graphics: where the i-th of n cells floats. The cells share the screen between the name at the top and the
  // line at the bottom in an even grid, as large as n allows (four field cells make a 2 x 2 square), and each sways
  // gently inside its own square, so none can drift off the screen or under a word. Returns the centre.
  const CELL_AREA = { x: 4, y: 17, w: 120, h: 86 };
  function cellSlot(i, n, t) {
    let cols = 1,
      size = 0;
    for (let k = 1; k <= Math.min(n, 8); k++) {
      const s = Math.min(CELL_AREA.w / k, CELL_AREA.h / Math.ceil(n / k));
      if (s > size) ((size = s), (cols = k));
    }
    const rows = Math.ceil(n / cols),
      row = Math.floor(i / cols),
      inRow = row < rows - 1 ? cols : n - cols * (rows - 1),
      x = CELL_AREA.x + (CELL_AREA.w - inRow * size) / 2 + ((i % cols) + 0.5) * size,
      y = CELL_AREA.y + (CELL_AREA.h - rows * size) / 2 + (row + 0.5) * size,
      room = clamp((size - 16) / 2, 0, 6);
    // A fixed nudge for each cell so the grid does not look ruled, then a slow sway: never more than the room around it.
    const nx = Math.sin(i * 12.9898) * room * 0.45,
      ny = Math.cos(i * 78.233) * room * 0.45;
    return [Math.round(x + nx + Math.sin(t * 0.8 + i * 1.7) * room * 0.55), Math.round(y + ny + Math.cos(t * 0.6 + i * 2.3) * room * 0.55)];
  }
  function viewCell(c, o = {}) {
    const bg = spr('cellbg'),
      t = S.tama,
      own = bg.lite, // guide graphics: one big living cell, drawn live (sim-art.js)
      still = motionPreference.matches ? 0 : time,
      alive = t && !['egg', 'dead'].includes(t.stage),
      // The middle of the guide's cell wears the Tama's mood, as the middle of the device's cell does.
      face = !alive ? '' : o.cheer !== undefined ? 'glad' : t.ill || t.dying ? 'sad' : t.asleep ? 'asleep' : t.happy >= 14 && T.riceBalls(t) >= 3 ? 'glad' : 'calm';
    if (own) A.live.cell(c, time, { ill: t && t.ill, ready: t && t.ready, face });
    else {
      // The device's cell picture is 256 pixels square with two frames drawn at different sizes. Showing them in turn
      // made the view jump between a near and a far look, so the first frame stays, and drifts slowly.
      const ox = Math.floor(still * 2) % 256,
        oy = Math.floor(still) % 256;
      for (const [dx, dy] of [[0, 0], [256, 0], [0, 256], [256, 256]]) A.draw(c, bg, 0, dx - ox, dy - oy); // prettier-ignore
      const org = spr('organelles');
      drift.forEach((d) =>
        A.draw(c, org, d.f, Math.round(d.x + Math.sin(still * 0.25 + d.ph) * 6), Math.round(d.y + Math.cos(still * 0.2 + d.ph) * 5)),
      );
    }
    if (!t || ['egg', 'dead'].includes(t.stage)) return label(c, t && t.stage === 'egg' ? 'Not hatched yet' : 'No Tama', W / 2, 56, { align: 'center' });
    const icons = cellIcons();
    icons.forEach((s, i) => {
      if (own) {
        // Inside the big cell: a slow sunflower spiral, each in a soft bubble.
        const [x, y] = A.live.cellSpot(i, icons.length, time);
        A.live.cellBubble(c, x, y);
        return A.draw(c, s, tick2() % 2, x - 8, y - 8);
      }
      const [x, y] = cellSlot(i, icons.length, still);
      A.draw(c, s, tick2() % 2, x - 8, y - 8);
    });
    if (t.vitamin) put(c, 'vitamin', 0, 92, 4);
    drawGerms(c, t, o.cheer);
    if (zt) return; // a zoom shows the cell without its words
    if (t.ready && !zoomQuiet()) {
      put(c, 'e_sparkle', Math.floor(time * 6) % 4, 56, 4);
      label(c, touchy ? 'Tap or B: Evolve' : 'B: Evolve', W / 2, 108, { align: 'center', color: GOLD });
    } else if (t.ill && !zoomQuiet()) label(c, touchy ? 'Tap, tap, tap!' : 'Press any button!', W / 2, 108, { align: 'center', color: GOLD });
    label(c, charName(t.id), W / 2, 2, { align: 'center' });
  }
  // An illness as the device shows it (Bandai's capture of the screen, tamagotchi-official.com, gif_care08.gif): five
  // spiky germs close in round the middle of the cell. Each is knocked away in turn, squinting as it flies off the
  // screen, and when the last has gone the cell sparkles. Where each germ waits: an angle and a distance from the middle.
  const GERM_RING = [[-140, 1], [-40, 1], [180, 1.04], [6, 1.04], [96, 0.94]];
  const germFliers = []; // germs on their way off the screen: { i, t0 }
  function germSpot(i, still) {
    const [deg, far] = GERM_RING[i % GERM_RING.length],
      a = (deg * Math.PI) / 180,
      // Every few seconds each germ in turn lunges at the middle.
      lunge = Math.max(0, Math.sin(still * 2.2 - i * 1.3)) ** 6 * 4;
    return [
      64 + Math.cos(a) * (44 * far - lunge) + Math.sin(still * 5.1 + i * 1.7) * 1.2,
      62 + Math.sin(a) * (34 * far - lunge) + Math.cos(still * 4.3 + i * 2.1) * 1.2,
      Math.cos(a),
      Math.sin(a),
    ];
  }
  function drawGerms(c, t, cheer) {
    const g = spr('germ'),
      still = motionPreference.matches ? 0 : time;
    if (t.ill) for (let i = Math.min(mashes, T.TUNE.germs); i < T.TUNE.germs; i++) {
      const [x, y] = germSpot(i, still);
      A.draw(c, g, 0, Math.round(x) - 16, Math.round(y) - 16, x > 64);
    }
    for (let k = germFliers.length - 1; k >= 0; k--) {
      const fl = germFliers[k],
        age = time - fl.t0;
      if (age > 0.6) {
        germFliers.splice(k, 1);
        continue;
      }
      const [x, y, dx, dy] = germSpot(fl.i, 0),
        go = motionPreference.matches ? 0 : age * age * 420 + age * 40;
      A.draw(c, g, 1, Math.round(x + dx * go) - 16, Math.round(y + dy * go - Math.sin(Math.min(1, age / 0.6) * Math.PI) * 6) - 16, x > 64);
    }
    if (cheer === undefined) return;
    // All clear: sparkles pop round the middle of the cell.
    const k = motionPreference.matches ? 1 : Math.floor(cheer * 7);
    [[38, 30], [86, 34], [30, 74], [94, 78], [62, 22], [70, 96]].forEach(([x, y], i) => {
      if (motionPreference.matches ? i % 2 === 0 : (k + i * 2) % 6 < 3) put(c, 'e_sparkle', (k + i) % 4, x - 8, y - 8);
    });
  }
  function viewGalaxy(c) {
    A.live.galaxy(c, S.field, S.fields, motionPreference.matches ? 0 : time);
    if (!zoomQuiet()) label(c, HABITATS[S.field].short, W / 2, 105, { align: 'center' });
  }
  const drawLevel = (c, lv, o) => lv === -1 ? viewGalaxy(c) : [viewSpace, viewField, viewTama, viewCell][lv](c, o);

  /* ---------- Zooming ---------- */
  const maxZoom = () => 3;
  // While the screen zooms, and while the zoom gauge shows along the bottom, a view keeps its words to itself.
  const zoomQuiet = () => !!(zt || zoomGauge);
  function chooseZoom(to) {
    if (!zt) return goZoom(to);
    // A visitor can pick the next view while the last zoom is still finishing.
    zwant = to;
    paintDial(to);
  }
  function goZoom(to) {
    to = clamp(to, minZoom(shell), maxZoom());
    if (to === zoom || zt || top()) return;
    zt = { from: zoom, to, t: 0 };
    snd.zoom(to > zoom);
    if (to === 1) ((cam.x = -1), settleWanderers());
    banner = null;
    zoomGauge = null;
    paintDial(to);
    tell(levelName(to) + ' view. ' + levelHint(to));
  }
  // The dial turned on while the dive had only just begun: the same dive carries on to the further view, as in
  // Bandai's capture, where one dive goes from Field straight into Cell. A turn the other way waits its turn.
  function extendZoom(d) {
    if (!zt || zt.t > 0.3 || Math.sign(d) !== Math.sign(zt.to - zt.from)) return false;
    const to = clamp(zt.to + d, minZoom(shell), maxZoom());
    if (to === zt.to) return true;
    zt.to = to;
    if (to === 1) ((cam.x = -1), settleWanderers());
    paintDial(to);
    tell(levelName(to) + ' view. ' + levelHint(to));
    return true;
  }
  function levelHint(lv) {
    const t = S.tama,
      a = touchy ? ' Tap the screen, or press A,' : ' Press A';
    if (lv === -1) return HABITATS[S.field].name + ' · ' + S.fields.length + ' of 3 planets open.' + a + ' for Switch Planets and Galaxy Level.';
    if (lv === 0) return (shell === 'neon' ? HABITATS[S.field].name + ', Galaxy level ' : 'Your planet, level ') + S.planet.level + '.' + (T.starNightAt(S.clock) ? ' Shooting stars tonight.' : '') + a + ' for the menu.';
    if (lv === 1) {
      const n = S.poops.filter((p) => p.field === S.field).length;
      return HABITATS[S.field].name + (n ? '. ' + n + ' poop to clean.' : '.') + a + ' for the menu.';
    }
    if (lv === 2) return t ? status() + a + ' to feed, clean or play.' : 'No Tama here.';
    return t && t.ready
      ? 'Ready to evolve. Press B' + (touchy ? ' or tap the screen.' : '.')
      : t && t.ill
        ? 'Germs! Press any button' + (touchy ? ', or tap the screen,' : '') + ' to knock them away one by one.'
        : 'The cells your Tama has gathered.' + cellWords(t) + ' Press B for status.';
  }
  // The Cell view in words: the food cells by name, and a Kid's field cells while it is changing field.
  function cellWords(t) {
    if (!t || ['egg', 'dead'].includes(t.stage)) return '';
    const count = {};
    for (const key of T.foodIcons(t)) {
      const [fid, i] = key.split(':'),
        cell = FOOD_CELLS[fid] && FOOD_CELLS[fid][i];
      if (cell) count[cell.cell] = (count[cell.cell] || 0) + 1;
    }
    const food = Object.entries(count).map(([name, n]) => n + ' ' + name),
      moved = t.stage === 'kid' && t.move ? T.fieldCells(t).filter((fid) => fid !== t.field).length : -1;
    return (
      (food.length ? ' Food cells: ' + food.join(', ') + '.' : '') +
      (moved >= 0 ? ' ' + moved + ' of its 4 field cells are ' + HABITATS[t.move.field].short + ' cells now. At 4 it becomes the ' + HABITATS[t.move.field].short + ' Kid.' : '')
    );
  }
  function status() {
    const t = S.tama;
    if (!t) return '';
    if (t.stage === 'egg') return 'The egg is about to hatch.';
    if (t.stage === 'dead') return 'Your Tama has become a star.';
    const bits = [charName(t.id)];
    if (t.asleep) bits.push('is asleep');
    else if (t.ill) bits.push('is sick');
    else if (t.call.hunger > 0) bits.push('is calling: Hunger is empty');
    else if (t.call.happy > 0) bits.push('is calling: Happy is empty');
    else bits.push('Hunger ' + T.riceBalls(t) + ' of 6 rice balls, Happy ' + t.happy + ' of 20');
    return bits.join(' ') + '.' + (T.dirty(S) ? ' It looks dirty: Clean Tama would help.' : '');
  }
  // The device's zoom gauge. After a zoom a white bar of coloured parts shows for a moment along the bottom of the
  // screen, with a yellow pointer over the view you are in: blue Space, green Field, orange Tama, purple Cell.
  // Measured on Bandai's own capture of the screen (tamagotchi-official.com, Paradise how-to page, img_care_01.gif):
  // the bar spans x 6 to 121 and y 114 to 125, each part is 26 x 5, and the pointer is 14 wide and 13 tall.
  // Neon has a fifth view, Galaxy. No capture shows Neon's gauge, so its fifth part and colour are a guess.
  const GAUGE_INK = '#000060',
    GAUGE_PARTS = ['#006ff7', '#4ffb50', '#f8ac00', '#d068f8'],
    GAUGE_GALAXY = '#f8589c';
  let zoomGauge = null; // { lv, t, of }: the gauge after a zoom, t seconds left of `of`
  function drawGauge(c, lv, alpha) {
    const parts = minZoom(shell) < 0 ? [GAUGE_GALAXY, ...GAUGE_PARTS] : GAUGE_PARTS,
      at = lv - minZoom(shell),
      wide = parts.length === 4 ? 26 : 20,
      x0 = parts.length === 4 ? 9 : 10,
      cx = x0 + at * (wide + 2) + wide / 2;
    c.globalAlpha = alpha;
    c.fillStyle = GAUGE_INK;
    c.fillRect(8, 114, 112, 1);
    c.fillRect(7, 115, 114, 1);
    c.fillRect(6, 116, 116, 8);
    c.fillRect(7, 124, 115, 1);
    c.fillRect(8, 125, 114, 1);
    c.fillStyle = WHITE;
    c.fillRect(8, 115, 112, 1);
    c.fillRect(7, 116, 114, 7);
    c.fillRect(8, 123, 112, 1);
    parts.forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(x0 + i * (wide + 2), 117, wide, 5);
    });
    // The pointer narrows by a pixel on each side every second row, down to its tip inside the bar.
    for (let row = 0; row < 13; row++) {
      const k = Math.floor(row / 2),
        x = cx - 7 + k,
        w = 14 - 2 * k,
        y = 107 + row;
      c.fillStyle = '#2004a4';
      c.fillRect(x, y, w, 1);
      if (row === 0 || w <= 2) continue;
      c.fillStyle = row === 1 ? WHITE : '#f7fb00';
      c.fillRect(x + 1, y, w - 2, 1);
      if (row > 1 && w > 4) {
        c.fillStyle = WHITE;
        c.fillRect(x + 1, y, 1, 1);
        c.fillStyle = '#f8d918';
        c.fillRect(x + w - 2, y, 1, 1);
      }
    }
    c.globalAlpha = 1;
  }
  // Where a dive is aimed on the outer view, and where that point ends up on the inner one. From Field the dive
  // goes into the Tama itself; from Space, into the planet.
  function zoomFocus(outer, inner) {
    if (outer === 1 && inner >= 2) {
      const cm = camera();
      return [clamp(Math.round(pet.x - cm.x), 20, W - 20), clamp(Math.round(pet.y - cm.y) - 14, 20, H - 20), W / 2, 74];
    }
    if (outer === 0) return [W / 2, 56, W / 2, 70];
    if (outer === 2) return [Math.round(pet.hx) + 32, 76, W / 2, 66];
    return [W / 2, H / 2, W / 2, H / 2];
  }
  // Light streaks that fly out from the middle. Guide graphics draw their own; a sprite pack has the device's.
  function zoomStreaks(c, q, strength) {
    if (strength <= 0) return;
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.2832 + Math.sin(i * 12.9898) * 0.16,
        from = 16 + ((q * 190 + i * 41) % 62),
        len = 12 + ((i * 29) % 26),
        dx = Math.cos(a),
        dy = Math.sin(a);
      c.fillStyle = 'rgba(' + (i % 3 ? '255,255,255,' : '214,240,255,') + (strength * (i % 2 ? 0.7 : 0.5)).toFixed(2) + ')';
      for (let k = 0; k < len; k += 2) {
        const far = k > len * 0.55 ? 2 : 1;
        c.fillRect(Math.round(W / 2 + dx * (from + k)), Math.round(H / 2 + dy * (from + k)), far, far);
      }
    }
  }
  // Bandai's capture shows what a zoom looks like on the device: the view dives into its middle until the screen is a
  // few huge pixels and washes out to white, then the next view grows from small with light streaks flying past.
  // Zooming out runs the same film backwards. q is how deep the dive is: 0 the outer view, 1 the inner one.
  function drawZoom(c) {
    const inward = zt.to > zt.from,
      q = inward ? zt.t : 1 - zt.t,
      outer = inward ? zt.from : zt.to,
      inner = inward ? zt.to : zt.from;
    const paint = (lv, cv) => {
      cv.c.clearRect(0, 0, W, H);
      drawLevel(cv.c, lv);
    };
    paint(outer, bufB);
    paint(inner, bufC);
    const [fx, fy, gx, gy] = zoomFocus(outer, inner),
      a = clamp(q / 0.36, 0, 1), // the outer view flying apart
      b = clamp((q - 0.24) / 0.76, 0, 1), // the inner view arriving
      grow = 1 - Math.pow(1 - b, 3),
      so = 1 + Math.pow(a, 2.4) * 17,
      si = 0.3 + 0.7 * grow;
    c.imageSmoothingEnabled = false;
    c.drawImage(bufB.cv, Math.round(fx - fx * so), Math.round(fy - fy * so), Math.round(W * so), Math.round(H * so));
    c.fillStyle = 'rgba(255,255,255,' + (a * 0.9).toFixed(3) + ')';
    c.fillRect(0, 0, W, H);
    if (b > 0) {
      const px = fx + (gx - fx) * grow,
        py = fy + (gy - fy) * grow,
        w = Math.round(W * si),
        h = Math.round(H * si),
        x = Math.round(px - gx * si),
        y = Math.round(py - gy * si);
      c.globalAlpha = clamp(b * 5, 0, 1);
      // What lies round the arriving view while it is still small. A field is a piece of a wider picture, so the rest
      // of that picture shows. Seen from further out a cell is one of many: the device shows a whole tissue of them
      // before it settles on one. Anything else trails its own edges outwards, like the blur of speed.
      const map = inner === 1 ? fieldMap() : null;
      if (map && map.src) {
        const cm = camera();
        c.drawImage(map.src, cm.x - x / si, cm.y - y / si, W / si, H / si, 0, 0, W, H);
      } else if (inner === 3) {
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i || j) c.drawImage(bufC.cv, x + i * w, y + j * h, w, h);
      } else {
        const v = bufC.cv,
          r = x + w,
          t = y + h;
        c.drawImage(v, 0, 0, 1, 1, 0, 0, x, y);
        c.drawImage(v, W - 1, 0, 1, 1, r, 0, W - r, y);
        c.drawImage(v, 0, H - 1, 1, 1, 0, t, x, H - t);
        c.drawImage(v, W - 1, H - 1, 1, 1, r, t, W - r, H - t);
        c.drawImage(v, 0, 0, W, 1, x, 0, w, y);
        c.drawImage(v, 0, H - 1, W, 1, x, t, w, H - t);
        c.drawImage(v, 0, 0, 1, H, 0, y, x, h);
        c.drawImage(v, W - 1, 0, 1, H, r, y, W - r, h);
      }
      c.drawImage(bufC.cv, x, y, w, h);
      c.globalAlpha = 1;
      c.fillStyle = 'rgba(255,255,255,' + Math.max(0, 0.7 - b * 2.1).toFixed(3) + ')';
      c.fillRect(0, 0, W, H);
    }
    if (motionPreference.matches) return;
    const strength = Math.sin(Math.PI * clamp((q - 0.12) / 0.8, 0, 1));
    if (spr('burst').lite) zoomStreaks(c, q, strength);
    else if (q > 0.15 && q < 0.85) put(c, 'burst', Math.floor(q * 12) % 4, 0, 0);
  }

  /* ---------- What the buttons do in each view ---------- */
  function worldPress(b) {
    const t = S.tama;
    if (t && t.dying && T.awake(S)) return grim();
    if (zoom === 3 && t && t.ill) return mash();
    if (b === 'A') {
      snd.key();
      return zoom === -1 ? galaxyMenu() : [spaceMenu, fieldMenu, tamaMenu, cellMenu][zoom]();
    }
    if (b === 'B') {
      if (zoom === 3 && t && t.ready) return doEvolveKid();
      if (zoom === 3) return showStatus();
      if (zoom === 2 && t && t.stage === 'dead') return afterDeath();
      snd.key();
      return showClock();
    }
    if (b === 'C') {
      snd.back();
      tell(levelName(zoom) + ' view. ' + levelHint(zoom));
    }
  }
  const needTama = (run) => () => {
    const t = S.tama;
    if (!t || t.stage === 'dead') return message('There is no Tama to care for. Hold the dial for Lab mode and choose Help for a new egg.');
    if (t.stage === 'egg') return message('The egg has not hatched yet.');
    run(t);
  };
  function tamaMenu() {
    const t = S.tama;
    if (t && t.stage === 'dead') return afterDeath();
    const items = [
      ['Food', needTama(foodList)],
      ['Snack', needTama(snackList)],
      ['Clean Tama', needTama(startBath)],
      ['Play', needTama(playMenu)],
    ];
    const win = T.windowOf(S.clock).id;
    if (t && t.asleep && !t.nap)
      items.push(['Wake up', () => doWake(), win === 'morning' ? null : { off: 'Tamas can be woken from 6:00 AM. This one wakes by itself at 10:00 AM.' }]);
    else if (t && !t.asleep && win === 'evening') items.push(['Sleep', () => doSleep()]);
    menu(items);
  }
  function fieldMenu() {
    const n = S.poops.filter((p) => p.field === S.field).length,
      t = S.tama;
    menu([
      ['Clean Poop', startClean, n || (t && t.squat) ? null : { off: 'There is no poop on the field.' }],
      [
        'Egg Hunt',
        huntMenu,
        S.planet.level < 1
          ? { off: 'Egg Hunt opens at planet level 1: raise your first Kid.' }
          : T.canHunt(S)
            ? null
            : { off: 'The Shirotamas are resting. Egg Hunt is once a day, and again after each evolution.' },
      ],
      ['Outside Toy', toyMenu, S.planet.level < 2 ? { off: 'Outside toys open at planet level 2.' } : null],
      ...(shell === 'neon' ? [] : [['Fields', fieldsMenu, S.fields.length < 2 ? { off: 'Another field opens at planet level 4.' } : null]]),
    ]);
  }
  function spaceMenu() {
    menu([
      ...(shell === 'neon' ? [] : [['Planet Lv.', showLevel]]),
      ['Travel', travelMenu, T.tripList(S).some((r) => r.open) ? null : { off: 'Space travel opens at a higher planet level.' }],
      ['Connection', connectMenu],
    ]);
  }
  function galaxyMenu() {
    const stage = S.tama && S.tama.stage;
    menu([
      ['Switch Planets', fieldsMenu, stage === 'baby' || stage === 'kid' ? null : { off: 'Switch planets during Baby or Kid.' }],
      ['Galaxy Level', showLevel],
    ]);
  }
  function cellMenu() {
    const t = S.tama,
      items = [['Status', showStatus]];
    if (t && t.ready) items.push(['Evolve', doEvolveKid]);
    items.push(['Care history', showHistory]);
    menu(items);
  }

  /* ---------- Clock, status and progress screens ---------- */
  function clockText(ms) {
    const d = new Date(ms),
      h = d.getHours();
    return [String(h % 12 || 12).padStart(2, ' ') + ':' + String(d.getMinutes()).padStart(2, '0'), h < 12 ? 0 : 1];
  }
  function panelScene(draw, o = {}) {
    const scene = {
      kind: 'panel',
      draw,
      press(b) {
        snd.back();
        if (o.next && b !== 'C') {
          pop(scene);
          return o.next();
        }
        pop(scene);
      },
      describe: o.describe || (() => 'Press any button to go back.'),
    };
    return push(scene);
  }
  function showClock() {
    panelScene(
      (c) => {
        box(c, 14, 30, 100, 62, 'box64');
        const [str, pm] = clockText(S.clock);
        A.digits(c, fw, str, 50, 40, { align: 'center', adv: 11 });
        put(c, 'ampm', pm, 82, 40);
        const d = new Date(S.clock);
        txt(c, d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), W / 2, 58, NAVY, { align: 'center' });
        txt(c, T.windowOf(S.clock).title, W / 2, 72, '#b0306a', { align: 'center' });
      },
      { describe: () => 'The device clock: ' + new Date(S.clock).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ', ' + T.windowOf(S.clock).title + '.' },
    );
    tell(top().describe());
  }
  // The status screen as the device lays it out (Bandai's manual, p. 18): Hunger as six rice balls, Happy as a bar of
  // twenty, the age in years, then a second page with the species and the name. The pictures there show a purple
  // hatched screen with teal bars; this is drawn here in the same arrangement, for both kinds of graphics.
  let statusPaper = null;
  function statusBack(c) {
    if (!statusPaper) {
      statusPaper = A.mk(W, H);
      const p = statusPaper.c;
      p.fillStyle = '#6a6cb8';
      p.fillRect(0, 0, W, H);
      p.fillStyle = '#7678c4';
      for (let i = -H; i < W; i += 6) for (let k = 0; k < H; k++) p.fillRect(i + k, H - 1 - k, 2, 1);
    }
    c.drawImage(statusPaper.cv, 0, 0);
  }
  function pill(c, x, y, w, h, fill, edge = '#1c2a6a') {
    c.fillStyle = edge;
    c.fillRect(x + 2, y, w - 4, h);
    c.fillRect(x + 1, y + 1, w - 2, h - 2);
    c.fillRect(x, y + 2, w, h - 4);
    c.fillStyle = fill;
    c.fillRect(x + 2, y + 1, w - 4, h - 2);
    c.fillRect(x + 1, y + 2, w - 2, h - 4);
  }
  // A sprite's first frame as a flat shape in one colour: an empty place in the row of rice balls.
  const shapes = new Map();
  function shapeOf(sprite, color) {
    let m = shapes.get(sprite);
    if (!m && sprite.src) {
      m = A.mk(sprite.w, sprite.h);
      m.c.drawImage(sprite.src, 0, 0, sprite.w, sprite.h, 0, 0, sprite.w, sprite.h);
      m.c.globalCompositeOperation = 'source-in';
      m.c.fillStyle = color;
      m.c.fillRect(0, 0, sprite.w, sprite.h);
      shapes.set(sprite, m);
    }
    return m;
  }
  // One gauge, 24 pixels tall, as the status screen shows it: six rice balls for Hunger, the bar of twenty for Happy.
  function drawNeed(c, key, y) {
    const t = S.tama;
    if (key !== 'hunger') return A.draw(c, spr('meter'), t.happy, 0, y);
    pill(c, 2, y + 1, W - 4, 22, '#62c5d0');
    const rice = spr('ic_rice'),
      empty = shapeOf(rice, '#8f8d96'),
      n = T.riceBalls(t);
    for (let i = 0; i < T.BALLS; i++) {
      const x = 9 + i * 19;
      if (i < n) A.draw(c, rice, 0, x, y + 4);
      else if (empty) c.drawImage(empty.cv, x, y + 4);
    }
  }
  // The species line of the second page. A Kid's is in the manuals ("LAND-GENUS", "TROPICAL-GENUS"). For a Young and an
  // adult this follows the Tamagotchi Wiki's names for the families ("Roar Species"); no manual shows that page.
  function speciesOf(t) {
    const f = ATLAS.fields[t.field];
    if (!f) return '';
    if (t.stage === 'kid') return HABITATS[t.field].short.toUpperCase() + '-GENUS';
    const b = f.branches.find((br) => br.id === t.id || br.adults.includes(t.id));
    return b && (t.stage === 'young' || t.stage === 'adult') ? charName(b.id).replace(/ Young$/, '').toUpperCase() + ' SPECIES' : '';
  }
  function showStatus() {
    const t = S.tama;
    if (!t || ['egg', 'dead'].includes(t.stage)) return message(t && t.stage === 'egg' ? 'The egg has not hatched yet.' : 'There is no Tama to look at.');
    const age = () => Math.floor((S.clock - t.born) / (1440 * T.MIN));
    const stageName = { baby: 'Baby', kid: 'Kid', young: 'Young', adult: 'Adult', bb: 'Adult' }[t.stage];
    const second = () => {
      const species = speciesOf(t),
        head = species ? A.wrapText(fw, species, W - 8).slice(0, 2) : [],
        band = head.length > 1 ? 34 : 26,
        name = A.wrapText(fw, charName(t.id).toUpperCase(), W - 16).slice(0, 2),
        to = T.heading(S);
      panelScene(
        (c) => {
          statusBack(c);
          c.fillStyle = '#28207c';
          c.fillRect(0, 0, W, band);
          head.forEach((line, i) => txt(c, line, W / 2, (head.length > 1 ? 2 : 5) + i * 15, WHITE, { align: 'center' }));
          if (!head.length) txt(c, stageName.toUpperCase(), W / 2, 5, WHITE, { align: 'center' });
          pill(c, 3, band + 12, W - 6, name.length > 1 ? 36 : 22, '#8fd9ea');
          name.forEach((line, i) => txt(c, line, W / 2, band + 15 + i * 15, NAVY, { align: 'center' }));
          // What the device does not show and a visitor to the guide wants: the stage, the generation and where it is heading.
          const y = band + (name.length > 1 ? 54 : 40);
          label(c, stageName + ' · Gen ' + t.gen, W / 2, y, { align: 'center' });
          if (to) label(c, '→ ' + fitLabel(charName(to), W - 30), W / 2, y + 15, { align: 'center', color: GOLD });
        },
        { describe: () => (species ? species + '. ' : '') + charName(t.id) + ', ' + stageName + ', generation ' + t.gen + '.' + (to ? ' Heading for ' + charName(to) + '.' : '') },
      );
      tell(top().describe());
    };
    panelScene(
      (c) => {
        statusBack(c);
        txt(c, 'HUNGER', 5, 1, WHITE);
        drawNeed(c, 'hunger', 17);
        txt(c, 'HAPPY', 5, 43, WHITE);
        drawNeed(c, 'happy', 59);
        pill(c, 3, 94, W - 6, 22, '#f7f7be');
        txt(c, age() + ' YEARS', W - 10, 97, NAVY, { align: 'right' });
      },
      {
        next: second,
        describe: () => 'Status. Hunger ' + T.riceBalls(t) + ' of 6 rice balls. Happy ' + t.happy + ' of 20. ' + age() + ' years. Press B for species and name.',
      },
    );
    tell(top().describe());
  }
  function showHistory() {
    const t = S.tama;
    if (!t || ['egg', 'dead'].includes(t.stage)) return message('Nothing to show yet.');
    const rows = [
      ['ic_spiral', 'Mistakes', t.mistakes + ' / 6', 'Care mistakes'],
      ['ic_rice', 'Rice balls', t.rice + ' / 6', 'Rice balls, one for each time Hunger was filled,'],
      ['ic_sun', 'Suns', t.sun + ' / 6', 'Suns, one for each time Happy was filled,'],
      ['germ', 'Illnesses', t.sick + ' / ' + T.TUNE.sickDeath, 'Illnesses'],
    ];
    panelScene(
      (c) => {
        put(c, 'menubg', 0, 0, 0);
        box(c, 2, 8, W - 4, 112, 'box104');
        txt(c, 'Care history', W / 2, 12, NAVY, { align: 'center' });
        rows.forEach(([ic, name, v], i) => {
          const s = spr(ic),
            y = 32 + i * 20;
          if (s.src) c.drawImage(s.src, 0, 0, s.w, s.h, 8, y, 16, 16);
          txt(c, name, 28, y);
          txt(c, v, W - 8, y, '#b0306a', { align: 'right' });
        });
      },
      { describe: () => rows.map((r) => r[3] + ' ' + r[2].replace('/', 'of')).join('. ') + '.' },
    );
    tell(top().describe());
  }
  function showLevel() {
    const lv = S.planet.level,
      next = shell === 'neon' ? PLANET_STEPS[lv + 1]?.[0] : planetLadder(shell)[lv + 1]?.req,
      title = shell === 'neon' ? 'Galaxy Lv.' : 'Planet Lv.',
      goal = shell === 'neon' ? 'Sim goal: ' : 'Next: ';
    panelScene(
      (c) => {
        put(c, 'menubg2', 0, 0, 0);
        txt(c, S.planet.name || 'Planet', W / 2, 4, WHITE, { align: 'center' });
        txt(c, title + ' ' + lv, W / 2, 20, GOLD, { align: 'center' });
        box(c, 2, 42, W - 4, 84, 'box72');
        const lines = A.wrapText(fw, next ? goal + next : 'Paradise! Your planet is fully grown.', W - 18);
        lines.slice(0, 4).forEach((ln, i) => txt(c, ln, 9, 47 + i * 13));
        txt(c, 'Fuel ' + S.fuel + '%  ' + S.planet.adults + ' adults', W / 2, 106, '#b0306a', { align: 'center' });
      },
      { describe: () => (shell === 'neon' ? 'Galaxy level ' : 'Planet level ') + lv + '. ' + (next ? goal + next + '.' : 'Fully grown.') + ' Biofuel ' + S.fuel + ' percent.' },
    );
    tell(top().describe());
  }

  /* ---------- Feeding ---------- */
  function pantry() {
    const t = S.tama,
      rows = [];
    // A Baby has its bottle and nothing else; the bag waits until it is a Kid (T.feed holds the same rule).
    if (t.stage === 'baby') return [{ key: 'milk', label: 'Baby Milk', right: '∞', icon: () => spr('milk') }];
    rows.push({ key: 'pellets', label: T.fieldPellets(t.field), right: '∞', icon: () => A.food(fw, 'pellets') });
    for (const [key, n] of Object.entries(S.food)) {
      if (n <= 0) continue;
      const info = T.foodInfo(S, key);
      if (!info || info.peach) continue; // the Golden Peach is a snack
      const shop = T.SHOP_FOOD.some((r) => r[0] === key);
      rows.push({ key, label: info.name, right: 'x' + n, icon: () => (shop ? spr(key) : A.food(fw, key)), info });
    }
    return rows;
  }
  function foodList() {
    list(pantry(), {
      title: 'Food',
      foot: (r) => {
        const info = r.info || T.foodInfo(S, r.key);
        if (!info) return '';
        // Food points count only while the Tama is a Kid: they fill the food cells that choose its Young (T.feed).
        if (info.cell >= 0 && S.tama.stage === 'kid' && modelsById[shell].fields.includes(info.field)) return '+' + info.points + ' ' + FOOD_CELLS[info.field][info.cell].cell;
        return '+' + info.hunger + (info.hunger === 1 ? ' rice ball' : ' rice balls');
      },
      onPick(r, i, scene) {
        const dozing = !!S.tama.asleep,
          res = T.feed(S, r.key);
        if (!res.ok) {
          snd.no();
          const why = {
            full: 'Hunger is already full.',
            gone: 'There is no Tama to feed.',
            baby: 'A Baby drinks only milk.',
            grown: 'Baby Milk is for Babies.',
          };
          return tell(why[res.why] || 'You have none left.');
        }
        clearScenes();
        zoom = 2;
        paintDial(2);
        // What the food did for the Kid's food cells: every five points of one kind make a cell of that kind.
        const cell = res.cell,
          step = T.TUNE.foodPoint,
          other = cell && !cell.own ? ' It is a ' + HABITATS[res.info.field].short + ' food, so it cannot choose a ' + HABITATS[S.tama.field].short + ' Young.' : '',
          news = cell && cell.gained ? 'New food cell: ' + cell.name + '!' + other : '',
          progress = !cell ? '' : cell.gained ? ' New ' + cell.name + ' food cell!' + other : ' ' + cell.name + ' food cell: ' + (cell.points % step) + ' of ' + step + ' points.' + other;
        eatScene(r.icon, res.info.name, [news, res.full ? 'Hunger is full!' : ''].filter(Boolean).join(' '), 'hunger', 'joy', false, progress, dozing);
      },
    });
  }
  function snackList() {
    const rows = [];
    const snacks = T.snacksFor(S);
    for (const [key, name] of snacks) {
      const n = key === 'jelly' ? -1 : S.snack[key] || 0;
      if (n === 0) continue;
      rows.push({ key, label: name, right: n < 0 ? '∞' : 'x' + n, icon: () => spr(key) });
    }
    // Golden Peaches are kept with the food in a saved game and eaten as a snack, as on the device.
    if (S.food.peach > 0) rows.push({ key: 'peach', label: 'Golden Peach', right: 'x' + S.food.peach, icon: () => spr('peach') });
    list(rows, {
      title: 'Snack',
      foot: (r) => {
        if (r.key === 'peach') return '-1 care mistake';
        const row = snacks.find((x) => x[0] === r.key);
        return '+' + row[3] + ' Happy';
      },
      onPick(r) {
        const dozing = !!S.tama.asleep,
          res = T.snack(S, r.key);
        if (!res.ok) {
          snd.no();
          return tell(res.why === 'gone' ? 'There is no Tama to feed.' : 'You have none left.');
        }
        clearScenes();
        zoom = 2;
        paintDial(2);
        const said = {
          vitamin: 'A vitamin cell! It blocks one illness.',
          love: 'Love is in the air.',
          nap: 'Sleepy… a short nap.',
          poop: 'So much ice cream… a big poop is on its way.',
          sparkle: 'Sparkling!',
          // It forgives one care mistake and does nothing for Happy (Bandai's research note 17; Yuu's report).
          peach: res.forgave ? 'A Golden Peach! One care mistake is forgiven.' : 'A Golden Peach! No care mistake to forgive.',
        };
        const after = said[res.fx] || (res.fx.startsWith('hue') ? 'A new colour!' : res.full ? 'Happy is full!' : '');
        eatScene(r.icon, res.row[1], after, res.fx === 'peach' ? '' : 'happy', res.fx === 'dance' ? 'dance' : res.fx === 'love' ? 'love' : 'joy', res.fx.startsWith('hue'), '', dozing);
      },
    });
  }
  // The Tama eats: the food shrinks in three bites, then the gauge shows. A Tama that was asleep (dozing) eats
  // without waking (the owner's instruction, December 10, 2026): it stays lying down, and the food goes all the same.
  // extra: more for the line under the screen, such as what the food did for a Kid's food cells.
  function eatScene(icon, name, after, gaugeKey, cheer = 'joy', juice = false, extra = '', dozing = false) {
    let t0 = time,
      bite = -1;
    const scene = {
      busy: true,
      draw(c) {
        viewTama(c, { noPet: true });
        const el = time - t0;
        const stage = Math.min(3, Math.floor(el / 0.7));
        drawPet(c, 38, 42, dozing ? { pose: pose('sleep') } : { pose: stage < 3 ? pose('eat') : pose(cheer), noMark: stage < 3 });
        const food = icon ? icon() : null;
        if (stage < 3 && food && food.src) {
          const lift = food.lite && !motionPreference.matches ? Math.sin(Math.PI * (el % 0.7) / 0.7) : 0;
          A.draw(c, food, Math.min(food.n - 1, stage), Math.round(6 + (32 - food.w) / 2 + lift * 12), Math.round(62 + (32 - food.h) / 2 - lift * 5));
          if (food.lite) glints(c, 46, 72, (el % 0.7) - 0.33, '#f3b56b');
        }
        if (!motionPreference.matches && food && food.lite && stage < 3) {
          const phase = (el % 0.7) / 0.7;
          c.fillStyle = juice ? '#8de8eb' : '#f6c887';
          for (let i = 0; i < 3; i++) {
            const x = Math.round(34 + phase * 12 + i * 3), y = Math.round(72 - phase * 7 + (i - 1) * 3);
            c.fillRect(x, y, juice ? 2 : 1, juice ? 3 : 2);
          }
        }
        if (stage !== bite) {
          bite = stage;
          stage < 3 ? snd.eat() : snd.good();
        }
        if (el > 2.6 && gaugeKey) drawNeed(c, gaugeKey, 100); // a Golden Peach moves neither gauge, so it shows none
        if (el > 4.2) {
          pop(scene);
          if (!dozing) act(cheer, 2);
          if (after) message(after);
        }
      },
      press() {
        if (time - t0 > 1) t0 = Math.min(t0, time - 4.2);
      },
      describe: () => charName(S.tama.id) + ' is eating ' + name + (dozing ? ' in its sleep.' : '.'),
    };
    push(scene);
    tell(
      charName(S.tama.id) + ' eats ' + name + (dozing ? ' in its sleep.' : '.') +
        (gaugeKey === 'hunger' ? ' Hunger ' + T.riceBalls(S.tama) + ' of 6 rice balls.' : gaugeKey ? ' Happy ' + S.tama.happy + ' of 20.' : '') + extra,
    );
  }

  /* ---------- Clean Tama ---------- */
  // As Bandai's manual shows it (Clean Tama, p. 17), in three pictures on the Tama's own ground in Tama view, with no
  // tub or bathroom: "I'm dirty..." (dust on the Tama), "Clean by pushing a button or the dial!" (a yellow sponge at
  // its side, white foam on it, its eyes shut tight) and "I'm all clean!" (a happy face among yellow sparkles). So the
  // Tama stays in front of its own view throughout, and nothing covers it but the dust, the foam, the sponge and the
  // sparkles. How many scrubs it takes is a stand-in.
  // Where each scrub leaves its foam: round the edge of the Tama, so that its face stays in sight, as across and down
  // the picture of it (0 to 1), with how big. The first is at its upper right, where the manual's sponge works.
  const FOAM = [[0.92, 0.18, 1], [0.04, 0.58, 1], [0.9, 0.86, 1], [0.14, 0.12, 0.85], [1, 0.52, 0.85], [0.12, 0.92, 0.85], [0.52, 0, 0.85], [0.5, 1, 1]];
  // The i-th foam spot on the screen, for the Tama drawn at 32, 42 and painted in `box` of its cell (simArt.charBox).
  function foamSpot(i, box) {
    const b = box || { x: 14, y: 22, w: 36, h: 40 }, // its picture is still on its way: about a Kid's size
      [u, v, k] = FOAM[i];
    return [Math.round(32 + b.x + u * b.w), Math.round(42 + b.y + v * b.h), clamp(Math.round((Math.min(b.w, b.h) / 7) * k), 3, 7)];
  }
  // Where the sparkles twinkle once it is clean: spread over the whole screen, as in the manual's last picture.
  const SHINE = [[24, 16], [40, 26], [14, 58], [30, 68], [64, 74], [92, 68], [106, 40], [60, 98], [26, 108]];
  // Dust on a Tama that has gone too long without a wash; `k` runs from 1 (all of it) down to 0.
  function drawDirt(c, x, y, k = 1) {
    if (k <= 0) return;
    [[10, 46, 7], [54, 43, 7], [47, 20, 6]].forEach(([dx, dy, r], i) => {
      const puff = motionPreference.matches ? 0 : Math.sin(time * 2 + i * 2.1);
      if (k > i / 3) A.live.dust(c, x + dx, y + dy + Math.round(puff), Math.max(2, Math.round((r + puff) * Math.min(1, k * 1.4))));
    });
  }
  function startBath() {
    if (!T.awake(S)) return message('Your Tama is asleep.');
    let scrubs = 0,
      scrubAt = -9,
      shine = 0;
    const NEED = FOAM.length,
      dirty = T.dirty(S),
      still = motionPreference.matches;
    const scrub = () => {
      if (shine) return;
      scrubs++;
      scrubAt = time;
      snd.step(scrubs);
      buzz();
      if (scrubs >= NEED) {
        shine = time;
        snd.good();
        tell('Squeaky clean!');
      }
    };
    const scene = {
      busy: true,
      pad: 'rub', // rub the screen from side to side: each side is a button, and every press is a scrub
      draw(c) {
        viewTama(c, { noPet: true });
        const box = A.charBox(fw, S.tama.id);
        if (!shine) {
          // Waiting for the first scrub it looks as it does in Tama view; once the sponge is at work, its eyes are shut.
          // (From December 10 a sprite pack's picture taken for a tub was laid over the Tama here; on December 11 the
          // owner, with their own pack, saw only that. The manual shows no tub, so none is drawn.)
          drawPet(c, 32, 42, { pose: scrubs ? { b: 17, e: -1, m: -1 } : pose(mood()), noMark: true });
          if (dirty) drawDirt(c, 32, 42, 1 - scrubs / NEED);
          for (let i = 0; i < scrubs; i++) {
            const [x, y, r] = foamSpot(i, box),
              grow = still ? 1 : Math.min(1, (time - (i === scrubs - 1 ? scrubAt : -9)) / 0.18);
            A.live.foam(c, x, y + (still ? 0 : Math.round(Math.sin(time * 2.4 + i) * 1)), Math.max(2, Math.round(r * grow)));
          }
          // The sponge slides to wherever it scrubs next, and rocks while it waits. (A pack's brush stands in only if
          // the pack has no sponge.) No words or bar on the screen, as on the device: the line under it says what to do.
          const [tx, ty] = foamSpot(scrubs % NEED, box),
            [fx, fy] = foamSpot((scrubs + NEED - 1) % NEED, box),
            k = scrubs && !still ? Math.min(1, (time - scrubAt) / 0.14) : 1,
            rock = still ? 0 : Math.round(Math.sin(time * 9) * (time - scrubAt < 0.4 ? 2 : 1)),
            sx = Math.round(fx + (tx - fx) * k) - 16 + rock,
            sy = Math.round(fy + (ty - fy) * k) - 18;
          if (!spr('brush').lite && spr('sponge').lite) put(c, 'brush', still ? 0 : tick2() % 2, sx, sy + 6);
          else put(c, 'sponge', 0, sx, sy);
          if (spr('sponge').lite && spr('brush').lite) A.live.foam(c, sx + 7, sy + 19, 4);
          glints(c, tx, ty - 8, time - scrubAt, '#bfeeff');
        } else {
          const el = time - shine;
          drawPet(c, 32, 42, { pose: { b: !still && tick2() % 2 ? 3 : 10, e: 2, m: 1 }, noMark: true });
          // The foam lifts away, and the Tama shines.
          if (!still && el < 0.8)
            FOAM.forEach((_, i) => {
              const [x, y, r] = foamSpot(i, box);
              A.live.foam(c, x + Math.round(Math.sin(el * 6 + i) * 3), Math.round(y - el * (26 + i * 4)), Math.max(1, Math.round(r * (1 - el / 0.8))));
            });
          const k = still ? 1 : Math.floor(el * 7);
          SHINE.forEach(([x, y], i) => {
            if (!(still ? i % 2 === 0 : el > 0.25 && (k + i * 2) % 7 < 4)) return;
            // Some twinkle faintly, as in the manual's picture.
            c.save();
            if (i % 3 === 2) c.globalAlpha = 0.55;
            put(c, 'e_sparkle', (k + i) % 4, x - 8, y - 8);
            c.restore();
          });
          if (el > (still ? 1.2 : 2.6)) {
            pop(scene);
            T.bath(S);
            act('joy', 2);
            message('All clean!');
          }
        }
      },
      press(b) {
        if (shine) return;
        if (b === 'C') return pop(scene);
        scrub();
      },
      turn() {
        scrub();
      },
      describe: () =>
        (dirty ? 'Your Tama is dirty. ' : '') + 'Clean it: press any button or turn the dial to scrub' + (touchy ? ', or rub the screen from side to side.' : '.'),
    };
    push(scene);
    tell(scene.describe());
  }

  /* ---------- Sleep ---------- */
  function doSleep() {
    if (T.sleepNow(S)) {
      snd.good();
      message('Good night! Your Tama sleeps until morning.');
    }
  }
  function doWake() {
    if (T.wakeNow(S)) {
      snd.good();
      act('joy', 2);
      message('Good morning!');
    } else snd.no();
  }

  /* ---------- Field: clean poop, toys, fields ---------- */
  // Clean Poop, as Bandai's manual shows it ("Clean the poop by flushing it with water!"): a helper comes in from the
  // right, washing the field before it, and what was on the field goes as the water reaches it. Then the tank.
  function startClean() {
    const g = ground(),
      mess = S.poops.filter((p) => p.field === S.field).map((p) => ({ x: g.at(p.x, p.y)[0], y: g.at(p.x, p.y)[1], dark: p.dark, gone: 0 }));
    const res = T.cleanPoop(S);
    let t0 = time,
      phase = 0;
    const scene = {
      busy: true,
      draw(c) {
        const el = time - t0;
        if (phase === 0) {
          const cam = camera(),
            helper = spr('cleaner'),
            own = helper.lite, // guide graphics: this site's own sheet of water, and its helper behind it
            x = Math.round(134 - el * 84); // how far the water, or a pack's helper, has come
          // Tamas are pushed along only with motion allowed; otherwise the water passes them by.
          washFront = motionPreference.matches ? null : { x: x + (own ? 0 : 10), at: time };
          viewField(c);
          for (const p of mess) {
            const px = p.x - cam.x,
              py = p.y - cam.y;
            if (px < x + (own ? 3 : 10)) A.draw(c, spr('poop', p.dark ? 1 : 0), tick2() % 4, px - 8, py - 14);
            else if (!p.gone) p.gone = time;
            // washed away in a splash
            const age = time - p.gone;
            if (own && p.gone && age < 0.32 && !motionPreference.matches) {
              c.fillStyle = '#eafaff';
              for (const [dx, dy] of [[-6, -5], [0, -9], [6, -5], [-3, -2], [4, -1]]) c.fillRect(Math.round(px + dx * (0.4 + age * 3)), Math.round(py - 6 + dy * (0.4 + age * 3) + age * age * 60), 2, 2);
            }
          }
          if (own) {
            A.live.wash(c, x, time);
            A.draw(c, spr('cleanersm'), Math.floor(time * 6) % 2, x + 32, 56);
          } else A.draw(c, helper, Math.floor(time * 6) % 4, x, 52);
          if (Math.floor(el * 5) !== scene.sw) {
            scene.sw = Math.floor(el * 5);
            snd.sweep();
          }
          if (x < -72) ((phase = 1), (t0 = time), (washFront = null), snd.coin());
        } else {
          put(c, 'menubg', 0, 0, 0);
          A.draw(c, spr('tank'), clamp(Math.floor(S.fuel / 26), 0, 3), 16, 6);
          box(c, 2, 96, W - 4, 30, 'box40');
          txt(c, res.quick ? 'Just in time!' : res.fresh ? '+' + res.fresh * 6 + '% biofuel' : 'Too dark for fuel', W / 2, 98, NAVY, { align: 'center' });
          txt(c, 'Fuel ' + S.fuel + '%', W / 2, 111, '#b0306a', { align: 'center' });
          if (el > 2.6) pop(scene);
        }
      },
      press() {
        if (phase === 1) pop(scene);
      },
      describe: () => 'The field is washed clean with water.',
    };
    push(scene);
    tell(
      (res.quick ? 'Caught just in time! ' : '') +
        'Cleaned ' +
        res.n +
        ' poop. ' +
        (res.fresh ? 'Biofuel is now ' + S.fuel + ' percent.' : res.n ? 'Dark poop gives no fuel.' : ''),
    );
  }
  const TOY_NAMES = () => Object.fromEntries(T.TOYS.map((r) => [r[0], r[1]]));
  const toyName = (key) => (key.startsWith('lab:') ? key.split(':')[4] || 'My Lab toy' : TOY_NAMES()[key] || key);
  const sizeWords = (key) => (T.toySize(key) === 2 ? 'Large: takes 2 spots' : 'Small: takes 1 spot');
  // Outside Toy, as on the device: Place (choose a toy, then its spot, then "Place here?") or Remove
  // (Bandai's Paradise manual, p. 11; My Lab manual, p. 19).
  function toyMenu() {
    menu([
      ['Place', toyPlaceList, S.toys.length ? null : { off: 'Buy outside toys in the Lab shop first.' }],
      ['Remove', toyRemove, T.toyLayout(S, S.field).some(Boolean) ? null : { off: 'No toys are out on this field.' }],
    ]);
  }
  function toyPlaceList() {
    const out = T.toyLayout(S, S.field);
    const rows = S.toys.filter((key) => !out.includes(key)).map((key) => ({ key, label: toyName(key), right: T.toySize(key) === 2 ? 'L' : 'S', icon: () => toySprite(key) }));
    if (!rows.length) return message('Every toy you have is out on this field. Buy more in the Lab shop.');
    list(rows, {
      title: 'Outside Toy',
      foot: (r) => sizeWords(r.key),
      onPick(r) {
        const n = T.toySize(r.key),
          free = T.toyFree(S, S.field, n);
        if (!free.length)
          return message(n === 2 ? 'A large toy needs two free spots side by side: the two on the left or the two on the right. Remove a toy first.' : 'Every spot is taken. Remove a toy first.');
        spotPicker({
          mode: 'place',
          key: r.key,
          n,
          spots: free,
          pick(i) {
            ask('Place here?', () => {
              if (!T.placeToy(S, S.field, r.key, i)) return snd.no();
              snd.good();
              toysDone(toyName(r.key) + ' is out on the field.');
            });
          },
        });
      },
    });
  }
  function toyRemove() {
    const out = T.toyLayout(S, S.field),
      spots = out.map((key, i) => (key ? i : -1)).filter((i) => i >= 0);
    spotPicker({
      mode: 'remove',
      spots,
      size: (i) => T.toySize(out[i]),
      pick(i) {
        ask('Put the ' + toyName(out[i]) + ' away?', () => {
          T.removeToy(S, S.field, out[i]);
          snd.ok();
          toysDone(toyName(out[i]) + ' put away.');
        });
      },
    });
  }
  // Back to the Field view once a toy is placed or put away.
  function toysDone(line) {
    camFocus = null;
    clearScenes();
    T.save();
    tell(line);
  }
  // Choose a spot on the field: the picture slides to each one in turn. Yellow marks show the free spots (a large
  // toy's mark covers its pair), the pink arrow the one chosen, as in the manuals' pictures. A or the dial moves on,
  // B chooses, C goes back; a tap on a mark chooses it.
  function spotPicker(o) {
    let at = 0;
    const sizeAt = (i) => (o.size ? o.size(i) : o.n),
      where = (i) => {
        const s = ground().toys;
        return sizeAt(i) === 2 && s[i + 1] ? [(s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2] : s[i];
      };
    camFocus = where(o.spots[0]);
    const scene = {
      kind: 'panel', // it fills the screen: nothing under it is drawn
      axis: 'x',
      stepPx: 30,
      draw(c) {
        camFocus = where(o.spots[at]);
        viewField(c);
        const cv = camera(),
          blink = motionPreference.matches || tick2() % 2;
        o.spots.forEach((i, k) => {
          const [x, y] = where(i),
            w = sizeAt(i) === 2 ? 40 : 18;
          c.fillStyle = k === at ? 'rgba(255,214,64,.95)' : 'rgba(255,226,120,.75)';
          c.beginPath();
          c.ellipse(Math.round(x - cv.x), Math.round(y - cv.y), w / 2, 3.5, 0, 0, Math.PI * 2);
          c.fill();
        });
        const [fx, fy] = where(o.spots[at]),
          sx = Math.round(fx - cv.x),
          sy = Math.round(fy - cv.y);
        if (o.mode === 'place') tamaToys.drawGhost(c, o.key, sx, sy, blink ? 0.75 : 0.5);
        // The pink arrow over the chosen spot, bobbing.
        const top = sy - (o.mode === 'place' ? tamaToys.artOf(o.key).h : 30) - 6 - (blink ? 0 : 2);
        c.fillStyle = NAVY;
        c.beginPath();
        c.moveTo(sx - 6, top - 1);
        c.lineTo(sx + 6, top - 1);
        c.lineTo(sx, top + 7);
        c.fill();
        c.fillStyle = '#ff7ab6';
        c.beginPath();
        c.moveTo(sx - 4, top);
        c.lineTo(sx + 4, top);
        c.lineTo(sx, top + 5);
        c.fill();
        // Arrows at the edges when there are more spots that way.
        const xs = o.spots.map((i) => where(i)[0]);
        if (blink && xs.some((x) => x < fx - 1)) put(c, 'arrows', 2, 1, 56);
        if (blink && xs.some((x) => x > fx + 1)) put(c, 'arrows', 3, W - 17, 56);
        const count = (at + 1) + '/' + o.spots.length,
          head = o.mode === 'place' ? toyName(o.key) : 'Remove';
        box(c, 2, 2, W - 4, 20, 'box24');
        txt(c, fitLabel(head, W - 22 - txtW(count)), 8, 4, NAVY);
        txt(c, count, W - 8, 4, '#b0306a', { align: 'right' });
      },
      press(b) {
        if (b === 'A') return scene.turn(1);
        if (b === 'C') {
          snd.back();
          camFocus = null;
          pop(scene);
          return;
        }
        if (b === 'B') {
          snd.ok();
          o.pick(o.spots[at]);
        }
      },
      turn(d) {
        at = (at + d + o.spots.length) % o.spots.length;
        snd.key();
        tell(scene.describe());
      },
      tap(x, y) {
        const cv = camera();
        let best = -1,
          bd = 22;
        o.spots.forEach((i, k) => {
          const [sx, sy] = where(i),
            dd = Math.hypot(sx - cv.x - x, (sy - cv.y - y) * 1.5);
          if (dd < bd) ((bd = dd), (best = k));
        });
        if (best < 0) return true;
        if (best === at) scene.press('B');
        else scene.turn(best - at);
        return true;
      },
      leave() {
        camFocus = null;
      },
      describe: () =>
        (o.mode === 'place' ? 'Choose a spot for the ' + toyName(o.key) + ': ' : 'Choose a toy to put away: ' + toyName(T.toyLayout(S, S.field)[o.spots[at]]) + '. ') +
        'spot ' + (at + 1) + ' of ' + o.spots.length + '. A or the dial: next spot. B: choose. C: back.',
    };
    push(scene);
    tell(scene.describe());
  }
  // Fields, and Neon's Switch Planets. An egg, a Baby or a Kid goes along. A Young, an adult or Bbmarutchi lives in
  // the field it was raised in and cannot move (T.switchField has the sources).
  function fieldsMenu() {
    const order = modelsById[shell].fields,
      place = shell === 'neon' ? 'planet' : 'field';
    menu(
      order.map((fid, i) => [
        HABITATS[fid].short + (fid === S.field ? ' ●' : ''),
        () => {
          if (fid === S.field) return;
          const t = S.tama,
            kidHome = t && t.stage === 'kid' ? t.field : '',
            name = t && !['egg', 'dead'].includes(t.stage) ? charName(t.id) : '';
          if (!T.switchField(S, fid))
            return message(
              name && ['young', 'adult', 'bb'].includes(t.stage)
                ? name + ' lives in ' + HABITATS[S.field].name + '. A Young or an adult cannot move to another ' + place + '.'
                : shell === 'neon'
                  ? 'Switch planets during Baby or Kid.'
                  : 'Switch fields during Baby or Kid.',
            );
          settleWanderers();
          pet.x = pet.tx = 256;
          cam.x = -1;
          banner = { text: HABITATS[fid].name, t: 2 };
          snd.zoom(true);
          const here = HABITATS[fid].name;
          // A Kid keeps its character for now (T.kidMove): say what an hour here will do.
          if (kidHome && fid !== kidHome)
            return message(name + ' came along. After one hour in ' + here + ' it becomes the Kid of this ' + place + ', and its food cells are cleared. Go back before then to keep them.');
          if (kidHome) return tell('Back in ' + here + '. ' + name + ' stays as it is, with its food cells.');
          if (t && t.stage === 'baby') return tell('Now in ' + here + '. The Baby gathers a ' + HABITATS[fid].short + ' cell every 15 minutes here; the count to its next cell starts again.');
          tell('Now in ' + here + '.');
        },
        S.fields.includes(fid) ? null : { off: (shell === 'neon' ? 'In this simulator, opens at Galaxy Level ' : 'Opens at planet level ') + (i === 1 ? 4 : 6) + '.' },
      ]),
    );
  }

  /* ---------- Egg Hunt ---------- */
  // The two sites find eggs for different food cells of the field (the guide's food data: the `hunt` of each
  // ingredient), so the list says which. A Kid's food cells choose its Young, so a player can hunt for the food
  // that leads where they want to go, then feed it from the Food menu.
  const shortCell = (name) => name.replace(/^(Tropical|Frozen) /, '').split(' / ')[0];
  // Under the list, one line for each food cell the site finds, so two long names ("Bamboo Grass", "Pomegranate")
  // both show whole.
  const huntNote = (finds) => (finds.length ? finds.map(shortCell).join('\n') : 'Eggs');
  function huntFinds(site) {
    const cells = FOOD_CELLS[S.field] || [],
      found = new Set(T.huntPool(S, site).map((it) => cells.findIndex((cell) => cell.items.includes(it))));
    return [...found].filter((k) => k >= 0).sort().map((k) => cells[k].cell);
  }
  function huntMenu() {
    const rows = T.HUNT_SITES.map((site, i) => {
      const pool = T.huntPool(S, site),
        finds = huntFinds(site);
      return {
        key: site,
        label: site[0].toUpperCase() + site.slice(1),
        icon: () => (pool.length ? A.food(fw, String(pool[0].id)) : A.field.egg(fw, S.field)),
        note: huntNote(finds),
        say: finds.length ? 'Its eggs hold ' + finds.join(' and ') + ' food.' : '',
        scene: i,
      };
    });
    list(rows, {
      title: 'Egg Hunt',
      foot: (r) => r.note,
      footLines: 2,
      onPick(r, i, scene) {
        pop(scene);
        startHunt(r.key, r.scene);
      },
    });
    tell('Egg Hunt. ' + rows.map((r) => r.label + ': ' + r.say).join(' ') + ' A next, B choose, C back.');
  }
  // Send the hunters off when the marker is in the middle: a better send-off brings back more eggs.
  function startHunt(site, sceneIndex) {
    let phase = 0,
      t0 = time,
      res = null,
      skill = 0;
    const scene = {
      busy: true,
      pad: 'B', // the whole screen is B, and it answers the moment a finger lands, for the timing
      draw(c) {
        const el = time - t0;
        if (phase === 0) {
          A.draw(c, A.field.hunt(fw, S.field, sceneIndex), 0, 0, 0);
          const n = T.hunters(S);
          for (let i = 0; i < n; i++) A.draw(c, spr('hunter'), (Math.floor(time * 4) + i) % 3, 8 + i * 28, 62 + (i % 2) * 6);
          box(c, 8, 4, 112, 22, 'box24');
          const m = (Math.sin(time * 3.2) + 1) / 2;
          bar(c, 14, 12, 100, 6, '#d9e0f2');
          bar(c, 54, 12, 20, 6, '#6ad24a');
          bar(c, 13 + Math.round(m * 98), 10, 4, 10, '#e8456b');
          label(c, touchy ? 'Tap or B: Go!' : 'B: Go!', W / 2, 110, { align: 'center', color: GOLD });
        } else if (phase === 1) {
          put(c, 'flockbg', 0, 0, 0);
          A.draw(c, spr('flock'), Math.floor(time * 5) % 3, Math.round(128 - el * 110), 14);
          put(c, 'dust', 0, Math.round(128 - el * 150), 30);
          if (el > 2.1) {
            phase = 2;
            t0 = time;
            res = T.hunt(S, site, skill);
            snd.good();
            tell(res ? res.n + ' eggs! ' + res.got.map((k) => T.foodInfo(S, k).name).join(', ') + (res.peach ? ', and a Golden Peach!' : '') + '.' : 'Nothing found.');
          }
        } else {
          put(c, 'menubg', 0, 0, 0);
          const egg = A.field.egg(fw, S.field);
          (res ? res.got : []).forEach((key, i) => {
            const x = 16 + (i % 3) * 34,
              y = 4 + Math.floor(i / 3) * 30,
              open = el > 0.5 + i * 0.22;
            if (open) {
              const f = A.food(fw, key);
              A.draw(c, f, 0, x + (32 - f.w) / 2, y + (32 - f.h) / 2);
              if (f.lite) glints(c, x + 16, y + 10, el - (0.5 + i * 0.22));
            } else A.draw(c, egg, Math.floor(time * 6 + i) % 2, x, y);
          });
          box(c, 2, 98, W - 4, 28, 'box40');
          txt(c, res ? res.n + ' eggs' + (res.n === 9 ? ' · Perfect!' : '') : 'No eggs', W / 2, 100, NAVY, { align: 'center' });
          if (res && res.peach) txt(c, '+ Golden Peach', W / 2, 112, '#b0306a', { align: 'center' });
        }
      },
      press(b) {
        if (phase === 0 && b === 'B') {
          skill = 1 - Math.min(1, Math.abs(Math.sin(time * 3.2)) * 1.6);
          phase = 1;
          t0 = time;
          snd.zoom(false);
        } else if (phase === 0 && b === 'C') pop(scene);
        else if (phase === 2 && time - t0 > 1) pop(scene);
      },
      describe: () => 'Egg Hunt at the ' + site + '. Press B' + (touchy ? ', or tap the screen,' : '') + ' when the marker is in the green.',
    };
    push(scene);
    tell(scene.describe());
  }

  /* ---------- Growing up ---------- */
  function doEvolveKid() {
    const from = S.tama.id;
    if (!T.hatchKid(S)) return;
    S.notes = S.notes.filter((n) => n.kind !== 'evolve');
    zoom = 2;
    paintDial(2);
    evolveScene(from, S.tama.id);
  }
  function evolveScene(from, to) {
    let t0 = time,
      rang = false;
    const scene = {
      busy: true,
      draw(c) {
        const el = time - t0;
        put(c, 'evobg', 0, 0, 0);
        put(c, 'glow', 0, 0, 0);
        const reveal = clamp((el - 1.55) / 0.85, 0, 1);
        const calm = motionPreference.matches;
        const guide = spr('evobg').lite;
        const face = { b: el > 2.6 && !calm ? (tick2() % 2 ? 3 : 10) : 0, e: el > 2.6 ? 2 : 0, m: el > 2.6 ? 1 : 0 };
        const paint = (id) => A.drawChar(c, fw, id, face, 32, 34, { eyesFrom: S.tama.eyes, hue: S.tama.hue, pastel: S.tama.pastel });
        if (guide && !calm && reveal > 0 && reveal < 1) {
          // A rising seam uncovers the new portrait. Only the revealed pixels of each form are painted.
          const seam = Math.round(98 - 64 * reveal);
          c.save();
          c.beginPath(); c.rect(0, 0, W, seam); c.clip();
          paint(from);
          c.restore();
          c.save();
          c.beginPath(); c.rect(0, seam, W, H - seam); c.clip();
          paint(to);
          c.restore();
          c.fillStyle = '#fff1a1';
          c.fillRect(28, seam, 8, 1); c.fillRect(92, seam, 8, 1);
          glints(c, 32, seam, el - 1.6); glints(c, 96, seam, el - 1.96);
        } else if (guide || calm) paint(reveal >= 0.5 ? to : from);
        else {
          const flick = el < 2.4 ? Math.floor(el * (3 + el * 5)) % 2 : 1;
          if (el > 1.9 && el < 2.6) put(c, 'flash', 0, 0, 0);
          paint(flick && el > 0.8 ? to : from);
        }
        if (el > 2.6) {
          if (!rang) ((rang = true), snd.evolve());
          A.draw(c, spr('fireworks'), calm ? 2 : Math.floor(el * 5) % 4, 4, 2);
          A.draw(c, spr('fireworks'), calm ? 2 : Math.floor(el * 5 + 2) % 4, 62, 8);
          box(c, 2, 100, W - 4, 26, 'box24');
          txt(c, charName(to), W / 2, 104, NAVY, { align: 'center' });
        }
        if (el > 6) pop(scene);
      },
      press() {
        if (time - t0 > 3.2) pop(scene);
      },
      describe: () => charName(from) + ' evolved into ' + charName(to) + '!',
    };
    push(scene);
    tell(scene.describe());
  }
  function hatchScene() {
    let t0 = time;
    const scene = {
      busy: true,
      draw(c) {
        const el = time - t0;
        viewTama(c, { noPet: true });
        if (el < 1.6) {
          const hatch = A.field.hatch(fw, S.field),
            frame = motionPreference.matches ? 0 : Math.min(2, Math.floor(el / 0.55));
          if (hatch && hatch.src) {
            // The pack has a separate sheet for this field: the egg, the crack, then the scattered shell.
            A.draw(c, hatch, frame, 32, 42);
          } else {
            // Split the field's existing egg along a stepped crack. This works with the guide's drawing
            // and older personal packs that contain only the standing egg.
            const egg = A.field.egg(fw, S.field);
            if (egg.src) {
              const gap = [0, 1, 7][frame];
              for (let x = 0; x < 32; x += 2) {
                const seam = 16 + [0, -1, 0, 1][(x / 2) % 4];
                c.drawImage(egg.src, x, 0, 2, seam, 32 + x * 2 - gap, 42 - gap, 4, seam * 2);
                c.drawImage(egg.src, x, seam, 2, 32 - seam, 32 + x * 2 + gap, 42 + seam * 2 + gap, 4, (32 - seam) * 2);
              }
            }
          }
        } else {
          const flash = spr('flash'),
            calm = motionPreference.matches;
          // Guide graphics: a burst of light that fades at once, and the shell flying off in pieces.
          if (flash.lite && !calm && el < 2.05) {
            c.globalAlpha = clamp(1 - (el - 1.6) / 0.45, 0, 1);
            A.draw(c, flash, 0, 0, 10);
            c.globalAlpha = 1;
          } else if (!flash.lite && !calm && el < 2.1) A.draw(c, flash, 0, 0, 0);
          drawPet(c, 32, 42, { pose: pose('joy') });
          if (flash.lite) {
            if (!calm && el < 2.3) A.draw(c, spr('shards'), Math.min(3, Math.floor((el - 1.6) * 6)), 0, 10);
            glints(c, 40, 60, el - 1.6); glints(c, 89, 57, el - 1.7);
          }
        }
        if (el > 1.6 && !scene.rang) ((scene.rang = true), snd.evolve());
        if (el > 4) pop(scene);
      },
      press() {
        if (time - t0 > 2) pop(scene);
      },
      describe: () => 'The egg hatched! Hello, ' + charName(S.tama.id) + '.',
    };
    push(scene);
    tell(scene.describe());
  }

  /* ---------- Sickness and the Grim Gotchi ---------- */
  let mashes = 0, // germs knocked away in this illness
    mashedFor = 0; // the illness they belong to
  function mash() {
    const t = S.tama;
    if (mashedFor !== t.ill) ((mashedFor = t.ill), (mashes = 0), (germFliers.length = 0));
    germFliers.push({ i: mashes, t0: time });
    mashes++;
    snd.step(mashes);
    buzz();
    if (mashes >= T.TUNE.germs) {
      mashes = 0;
      T.cure(S);
      snd.good();
      cureScene();
    } else {
      const left = T.TUNE.germs - mashes;
      say('Got one! ' + left + (left === 1 ? ' germ' : ' germs') + ' to go.');
    }
  }
  // The last germ flies off and the cell sparkles for a moment before the good news.
  function cureScene() {
    const t0 = time,
      done = () => {
        pop(scene);
        message('The germs are gone. Your Tama feels better!');
      };
    const scene = {
      busy: true,
      draw(c) {
        viewCell(c, { cheer: time - t0 });
        if (time - t0 > (motionPreference.matches ? 0.9 : 1.8)) done();
      },
      press() {
        if (time - t0 > 0.6) done();
      },
      describe: () => 'All the germs are gone!',
    };
    push(scene);
    tell(scene.describe());
  }
  // The Grim Gotchi comes for a Tama at death's door. Press any button again and again to chase it away.
  function grim() {
    if (top()) return;
    let t0 = time,
      hits = 0;
    const scene = {
      busy: true,
      pad: 'B', // every finger that lands on the screen counts
      draw(c) {
        const el = time - t0;
        viewTama(c);
        c.fillStyle = 'rgba(10,10,50,.45)';
        c.fillRect(0, 0, W, H);
        const x = 96 - Math.min(40, el * 8) + hits * 3;
        put(c, 'e_shock', tick2() % 2, 18, 22);
        A.draw(c, spr('grim'), tick2() % 2, x, 30 + Math.round(Math.sin(time * 4) * 2));
        label(c, touchy ? 'Tap, tap, tap!' : 'Press any button!', W / 2, 108, { align: 'center', color: GOLD });
        if (el > 6) {
          pop(scene);
          T.die(S);
          S.notes = S.notes.filter((n) => n.kind !== 'death'); // the farewell starts right here, not a second time from the news
          deathScene();
        }
      },
      press() {
        hits++;
        snd.step(hits);
        if (hits >= T.TUNE.mash) {
          pop(scene);
          T.rescue(S);
          snd.good();
          message('The Grim Gotchi fled. Take good care of your Tama now.');
        }
      },
      describe: () => 'The Grim Gotchi is here! Press any button' + (touchy ? ', or tap the screen,' : '') + ' again and again.',
    };
    push(scene);
    snd.bad();
    tell(scene.describe());
  }
  function deathScene() {
    let t0 = time;
    const star = S.stars[S.stars.length - 1];
    const scene = {
      busy: true,
      draw(c) {
        const el = time - t0;
        put(c, 'nightsky', 0, 0, 0);
        const y = 70 - Math.min(60, el * 12);
        if (el < 5) {
          A.drawChar(c, fw, star.id, { b: 0, e: 1, m: 1 }, 32, y, { alpha: clamp(1 - (el - 3) / 2, 0, 1) });
          A.draw(c, spr('angel'), tick2() % 2, 12, y + 8);
          A.draw(c, spr('angel'), tick2() % 2, 84, y + 8, true);
          if (el > 2.4) {
            c.save();
            c.globalAlpha = clamp((el - 2.4) / 1.4, 0, 0.85);
            put(c, 'angelbig', 0, 40, Math.max(4, Math.round(y - 26)));
            c.restore();
          }
        } else {
          A.draw(c, spr('tamastar'), star.smile ? 2 : tick2() % 2, 48, 20);
          box(c, 2, 70, W - 4, 56, 'box64');
          txt(c, charName(star.id), W / 2, 74, NAVY, { align: 'center' });
          txt(c, star.age + (star.age === 1 ? ' year' : ' years'), W / 2, 88, '#b0306a', { align: 'center' });
          txt(c, star.cause, W / 2, 102, '#6a6f9a', { align: 'center' });
        }
      },
      press() {
        if (time - t0 > 5.5) {
          pop(scene);
          afterDeath();
        }
      },
      describe: () => charName(star.id) + ' became a Tama Star, aged ' + star.age + '. Press B.',
    };
    clearScenes();
    push(scene);
    snd.star();
    tell(scene.describe());
  }
  function afterDeath() {
    if (S.tama && S.tama.stage !== 'dead') return; // an egg is already here
    ask('Would you like a new egg? Your items and Gotchi Points are kept.', () => {
      if (S.tama && S.tama.stage !== 'dead') return;
      T.nextEgg(S);
      zoom = 2;
      paintDial(2);
      message('A new egg has arrived from the Tamagotchi Lab.');
    });
  }

  /* ---------- Space: travel and connection ---------- */
  function travelMenu() {
    const rows = T.tripList(S).map((r) => ({
      id: r.id,
      label: r.name.replace(' Planet', ''),
      right: S.trips.includes(r.id) ? '✓' : r.open ? '' : 'Lv' + r.level,
      off: r.open ? '' : 'Opens at planet level ' + r.level + '.',
    }));
    list(rows, {
      title: 'Travel',
      right: () => 'Fuel ' + S.fuel + '%',
      foot: () => (S.fuel >= 100 ? 'B: Blast off!' : 'Clean poop for fuel'),
      onPick(r) {
        if (S.fuel < 100) {
          snd.no();
          return tell('The rocket needs a full tank. Fresh poop cleaned at Field level becomes biofuel.');
        }
        clearScenes();
        tripScene(r.id);
      },
    });
  }
  function tripScene(id) {
    const index = ORIGINAL_TRIPS.indexOf(id);
    const gift = T.travel(S, id);
    let t0 = time;
    const scene = {
      busy: true,
      draw(c) {
        const el = time - t0;
        if (el < 3) {
          put(c, 'spacebg', 0, 0, 0);
          A.draw(c, spr('speed'), Math.floor(time * 10) % 2, 0, 20);
          A.draw(c, spr('rocketsm'), Math.floor(time * 8) % 4, 40, 40 - Math.round(Math.sin(el * 3) * 4));
          if (index >= 0) A.draw(c, spr('t' + index), 0, 130 - el * 34, 6);
        } else {
          if (index >= 0) put(c, 'ts' + index, 0, 0, 0);
          else put(c, 'nightsky', 0, 0, 0);
          drawPet(c, 32, 50, { pose: pose('joy') });
          box(c, 2, 98, W - 4, 28, 'box40');
          txt(c, TRAVEL_PAIRS[id][0], W / 2, 100, NAVY, { align: 'center' });
          txt(c, gift, W / 2, 112, '#b0306a', { align: 'center' });
        }
      },
      press() {
        if (time - t0 > 4) pop(scene);
      },
      describe: () => 'Travelled to ' + TRAVEL_PAIRS[id][0] + '. Souvenir: ' + gift + '.',
    };
    push(scene);
    snd.bang();
    tell(scene.describe());
  }
  // Connection > Playdate with another shell's simulator in this browser. What a playdate does (hearts, a fight, a
  // meal, a family) is in T.playdate, with its sources.
  const heartsLine = (n) => n + ' of 4 hearts';
  function connectMenu() {
    const others = MODELS.map((m) => T.game(m.id)).filter((o) => o && o.shell !== shell && o.tama && !['egg', 'dead'].includes(o.tama.stage));
    if (!others.length) return message('No other shell is nearby. Raise a Tama in another shell’s simulator, then come back here to connect the two.');
    const known = (o) => (T.met(S, o) ? heartsLine(T.hearts(S, o)) : 'Not met yet');
    list(
      others.map((o) => ({ key: o.shell, label: modelsById[o.shell].name, o, say: charName(o.tama.id) + ', ' + known(o) })),
      {
        title: 'Playdate',
        footLines: 2,
        foot: (r) => charName(r.o.tama.id) + '\n' + known(r.o),
        onPick(r) {
          const o = T.game(r.key);
          if (S !== T.store.shells[shell]) return simHub.changedElsewhere('sim-' + shell, root.dataset.edition);
          if (!T.awake(S)) {
            snd.no();
            return tell(S.tama && S.tama.asleep ? 'Your Tama is asleep.' : 'There is no Tama here to go on a playdate yet.');
          }
          const res = T.playdate(S, o);
          if (!res) {
            snd.no();
            return tell('There is no Tama there to go on a playdate with.');
          }
          T.save(); // both shells changed
          clearScenes();
          playdateScene(o, res);
        },
      },
    );
  }
  // How the two behave on a playdate: one look for each number of hearts they arrived with, from the two not caring
  // for each other up to a dance (GMMan's notes describe four animations so). The poses are this simulator's own.
  const DATE_LOOKS = [
    ['Not friends yet.', (k) => ({ b: 9, e: 4, m: 2, mark: k % 4 === 0 ? ['e_sweat', 0] : null })],
    ['They say hello.', (k) => ({ b: k % 2 ? 8 : 0, e: 1, m: 1, mark: k % 2 ? ['e_q', 0] : null })],
    ['They play!', (k) => ({ b: k % 2 ? 3 : 10, e: 2, m: 1, mark: ['e_note', k % 2], dy: k % 2 ? -3 : 0 })],
    ['They dance!', (k) => ({ b: [3, 10, 12, 1][k % 4], e: 2, m: 6, mark: ['e_note', k % 2], dx: k % 2 ? 2 : -2 })],
  ];
  function playdateScene(o, res) {
    let t0 = time;
    const ofw = T.SHELLS[o.shell].fw,
      me = charName(S.tama.id),
      you = charName(o.tama.id),
      their = modelsById[o.shell].name,
      guest = { id: o.tama.id, eyes: o.tama.eyes, hue: o.tama.hue, pastel: o.tama.pastel },
      iAte = res.kind === 'eat' && res.eater === shell,
      eater = iAte ? me : you,
      eaten = iAte ? you : me,
      look = DATE_LOOKS[clamp(res.before, 1, 4) - 1],
      line = res.kind === 'fight' ? 'They fight!' : res.kind === 'eat' ? 'Gulp!' : look[0], // short enough for the screen
      told = res.kind === 'eat' ? eater + ' eats ' + eaten + '!' : line,
      linked = S.tama.stage === 'young' ? ' Different shells met while Young: ' + new Set(S.tama.linked).size + ' of 2.' : '';
    // The visitor is drawn with its own shell's graphics and Be Juice colour.
    const drawGuest = (c, p) => {
      A.drawChar(c, ofw, guest.id, p, 60 + (p.dx || 0), 22 + (p.dy || 0), { flip: true, eyesFrom: guest.eyes, hue: guest.hue, pastel: guest.pastel });
      if (p.mark) A.draw(c, spr(p.mark[0]), p.mark[1], 106, 16);
    };
    // What comes after the scene: the news in words, and the question when the two may start a family.
    const after = () => {
      if (res.kind === 'fight')
        return message(me + ' and ' + you + ' fought. No hearts this time: ' + heartsLine(res.after) + '. Both were hungry or unhappy. Feed and cheer them up before the next playdate.');
      if (res.kind === 'eat')
        return message(
          eater + ' ate ' + eaten + '! ' + eaten + ' is not hurt: it ' + (iAte ? 'goes' : 'came') + ' home washed clean, with biofuel for its planet. No hearts this time: ' + heartsLine(res.after) + '.',
        );
      const grown = S.tama.stage === 'adult' && o.tama.stage === 'adult';
      if (!res.breed)
        return message(
          heartsLine(res.after) + ' with ' + you + '.' +
            (res.after >= 4 ? (grown ? ' On their next playdate they can start a family.' : ' Two adults at 4 hearts can start a family.') : ' At 4 hearts, two adults can start a family.'),
        );
      const stay = () => message('Not this time. ' + me + ' and ' + you + ' stay at ' + heartsLine(res.after) + '.');
      ask(
        me + ' and ' + you + ' are at 4 hearts. Start a family? ' + me + ' moves out to live in ' + HABITATS[S.tama.field].name + ' and a new egg comes.',
        () =>
          // Both sides must say yes, as on two devices.
          ask(
            'On ' + their + ', ' + you + ' moves out too and that shell also gets an egg. Go ahead?',
            () => {
              const partner = T.game(o.shell);
              if (S !== T.store.shells[shell]) return simHub.changedElsewhere('sim-' + shell, root.dataset.edition);
              if (partner?.tama?.uid !== o.tama.uid) return message(their + ' has a different Tama now. Open Playdate again.');
              const genes = T.breedTogether(S, partner);
              if (!genes) return stay();
              T.save();
              clearScenes();
              settleWanderers();
              zoom = 2;
              paintDial(2);
              snd.evolve();
              message('A new egg! It carries the eyes of ' + charName(genes[shell].eyes) + '. ' + their + ' has an egg of the two as well.');
            },
            stay,
          ),
        stay,
      );
    };
    const scene = {
      busy: true,
      draw(c) {
        put(c, 'hearts', 0, 0, 0);
        const k = tick2(),
          el = time - t0,
          shake = Math.floor(time * 8) % 2 ? 1 : -1;
        let mine = look[1](k),
          theirs = look[1](k + 1),
          showMe = true,
          showYou = true;
        if (res.kind === 'fight') {
          mine = { b: 9, e: 6, m: 2, dx: shake, mark: ['e_anger', 0] };
          theirs = { b: 9, e: 6, m: 2, dx: -shake, mark: ['e_anger', 0] };
        } else if (res.kind === 'eat') {
          // The hungry one opens wide, and the other is gone in a gulp. It comes home safe (the message says so).
          const gulp = el > 1.6,
            chew = { b: 5, e: k % 2 ? 1 : 0, m: Math.floor(time * 6) % 2 ? 7 : 0 },
            fear = { b: k % 2 ? 0 : 4, e: 3, m: 2, mark: ['e_sweat', 0] };
          mine = iAte ? chew : fear;
          theirs = iAte ? fear : chew;
          if (gulp) iAte ? (showYou = false) : (showMe = false);
        }
        if (showMe) drawPet(c, 4, 22, { pose: mine });
        if (showYou) drawGuest(c, theirs);
        if (res.kind === 'play' && res.before >= 4) put(c, 'e_heartbig', k % 2, 48, 2);
        box(c, 2, 84, W - 4, 42, 'box40');
        txt(c, fitLabel(el < 2.4 && res.kind === 'play' ? 'Playdate!' : line, W - 14), W / 2, 88, NAVY, { align: 'center' });
        // The hearts between the two. A heart won today blinks in.
        const heart = spr('e_heart');
        for (let i = 0; i < 4; i++) {
          const won = i >= res.before && i < res.after,
            on = i < res.before || (won && el > 2.4 && (motionPreference.matches || k % 2 === 0 || el > 4.4));
          c.globalAlpha = on ? 1 : 0.22;
          A.draw(c, heart, 0, W / 2 - 38 + i * 20, 106);
        }
        c.globalAlpha = 1;
        if (el > 7) scene.press();
      },
      press() {
        if (time - t0 < 2) return;
        pop(scene);
        after();
      },
      describe: () => 'A playdate with ' + you + ' from ' + their + '. ' + told + ' ' + heartsLine(res.after) + '. Press B.',
    };
    push(scene);
    res.kind === 'play' ? snd.good() : snd.bad();
    tell(scene.describe() + linked);
  }

  /* ---------- Play (Tama level) and the Lab's minigames are in sim-games.js ---------- */
  const games = {};
  function playMenu() {
    if (!T.awake(S)) return message('Your Tama is asleep.');
    const ids = T.playList(S).tama;
    menu(ids.map((id) => [PLAY_GAMES[id][0], () => games[id](), games[id] ? null : { off: PLAY_GAMES[id][0] + ' is not in this simulator yet.' }]));
  }

  /* ---------- Lab mode (hold the dial) ---------- */
  const LAB = [
    ['lab2', 'Shop', () => shopMenu()],
    ['lab3', 'Mini Games', () => labGames()],
    ['lab1', 'Help', () => helpMenu()],
    ['lab0', 'Information', () => infoMenu()],
    ['lab4', 'Lab Log', () => labLog()],
    ['lab5', 'Settings', () => settingsMenu()],
  ];
  function labMode() {
    if (!S || S.boot < 2 || zt) return;
    if (top() && top().kind === 'lab') return;
    if (top() && top().busy) return snd.no();
    clearScenes();
    let at = 0;
    const scene = {
      kind: 'lab',
      axis: 'x', // slide the row of rooms sideways
      stepPx: 34,
      // Touch: the arrows step, the picture opens.
      tap(x) {
        if (x < 36) scene.turn(-1);
        else if (x > W - 36) scene.turn(1);
        else scene.press('B');
        return true;
      },
      draw(c) {
        put(c, 'menubg2', 0, 0, 0);
        txt(c, 'Tamagotchi Lab', W / 2, 3, WHITE, { align: 'center' });
        const gpStr = S.gp + ' G';
        put(c, 'gcoin', 0, Math.round(W / 2 - txtW(gpStr) / 2) - 10, 18);
        txt(c, gpStr, W / 2 + 7, 19, GOLD, { align: 'center' });
        A.draw(c, spr(LAB[at][0]), tick2() % 2 ? 1 : 0, 40, 46);
        if (at === 0 && T.saleToday(S.clock)) put(c, 'sale', 0, 78, 38);
        put(c, 'arrows', 2, 14, 62);
        put(c, 'arrows', 3, 98, 62);
        box(c, 14, 100, 100, 22, 'box24');
        txt(c, LAB[at][1], W / 2, 103, NAVY, { align: 'center' });
        for (let i = 0; i < LAB.length; i++) bar(c, 43 + i * 7, 96, 4, 3, i === at ? GOLD : '#7fd2f2');
      },
      press(b) {
        if (b === 'A') scene.turn(1);
        else if (b === 'B') {
          snd.ok();
          LAB[at][2]();
        } else {
          snd.back();
          pop(scene);
        }
      },
      turn(d) {
        at = (at + d + LAB.length) % LAB.length;
        snd.key();
        tell(LAB[at][1]);
      },
      describe: () => 'Lab mode: ' + LAB[at][1] + '. A next, B open, C leave.',
    };
    push(scene);
    snd.zoom(true);
    tell('Lab mode. ' + S.gp + ' Gotchi Points. ' + scene.describe());
  }
  function shopMenu() {
    const lv = S.planet.level,
      sale = T.saleToday(S.clock);
    if (lv < 1) return message('The Lab shop opens at planet level 1. Raise your first Kid.');
    menu(
      [
        ['Food' + (sale === 'food' ? ' -50%' : ''), () => shopList('food', 'Food')],
        ['Snacks' + (sale === 'food' ? ' -50%' : ''), () => shopList('snack', 'Snacks')],
        ['Toys' + (sale === 'toys' ? ' -50%' : ''), () => shopList('toys', 'Toys'), lv < 2 ? { off: 'Outside toys open at planet level 2.' } : null],
        ['Cooking', cookList, lv < T.cookingLevel(S) ? { off: 'Chef Shirotama cooks from planet level ' + T.cookingLevel(S) + '.' } : null],
        ...(T.canExpand(S) && lv >= 10 ? [['Expansion', expansionList]] : []),
      ],
      { keep: true },
    );
  }
  function expansionList() {
    const rows = () => S.fields.map((fid) => {
      const owned = T.capacity(S, fid) === 8;
      return {
        key: fid, label: HABITATS[fid].name, right: owned ? 'Owned' : T.EXPANSION_PRICE + 'G',
        icon: () => A.field.egg(fw, fid),
        off: owned ? 'This field is already expanded.' : S.gp < T.EXPANSION_PRICE ? 'Not enough Gotchi Points.' : '',
      };
    });
    list(rows(), {
      title: 'Expansion', coin: true, right: () => S.gp + 'G', foot: () => '8 Tamas + 8 toys',
      onPick(row, i, scene) {
        if (!T.expandField(S, row.key)) return snd.no();
        snd.coin();
        scene.set(rows());
        tell(row.label + ' expanded. Room for eight released Tamas and eight toys.');
      },
    });
  }
  function shopList(tab, title) {
    const kind = tab === 'toys' ? 'toys' : 'food';
    const rows = () =>
      T.shopRows(S, tab).map((r) =>
        Object.assign(r, {
          label: r.name,
          right: T.priceOf(S, r.price, kind) + 'G',
          icon: () => tab === 'toys' ? toySprite(r.key) : tab === 'snack' || T.SHOP_FOOD.some((x) => x[0] === r.key) ? spr(r.key) : A.food(fw, r.key),
          off: S.gp < T.priceOf(S, r.price, kind) ? 'Not enough Gotchi Points.' : '',
        }),
      );
    list(rows(), {
      title,
      coin: true,
      sale: () => T.saleToday(S.clock) === kind,
      right: () => S.gp + 'G',
      empty: 'Sold out',
      foot: (r) =>
        T.saleToday(S.clock) === kind ? '50% off!' : tab === 'food' ? 'You have ' + (S.food[r.key] || 0) : tab === 'snack' ? 'You have ' + (S.snack[r.key] || 0) : sizeWords(r.key),
      onPick(r, i, scene) {
        if (!T.buy(S, r)) return snd.no();
        snd.coin();
        scene.set(rows());
        tell('Bought ' + r.name + '. ' + S.gp + ' Gotchi Points left.');
      },
    });
  }
  function cookList() {
    const rows = () =>
      T.recipes(S).map((r) =>
        Object.assign(r, {
          label: r.name,
          right: r.have + '/' + r.need,
          icon: () => A.food(fw, r.key),
          off: r.have < r.need ? 'Needs ' + r.need + ' ' + T.foodInfo(S, r.from).name + '.' : '',
        }),
      );
    list(rows(), {
      title: 'Chef Shirotama',
      foot: (r) => r.need + ' x ' + T.foodInfo(S, r.from).name,
      onPick(r, i, scene) {
        if (!T.cook(S, r)) return snd.no();
        scene.set(rows());
        cookScene(r);
      },
    });
  }
  function cookScene(r) {
    const t0 = time,
      lines = A.wrapText(fw, r.name + ' is ready!', W - 18).slice(0, 2);
    let rang = false;
    const scene = {
      busy: true,
      draw(c) {
        const el = time - t0;
        put(c, 'menubg', 0, 0, 0);
        A.draw(c, spr('chef'), Math.floor(el * 5) % 3, 32, 12 + (Math.floor(el * 5) % 2));
        if (el > 1.5) {
          if (!rang) ((rang = true), snd.good());
          const f = A.food(fw, r.key);
          if (f.src) A.draw(c, f, 0, 88 + (32 - f.w) / 2, 52 + (32 - f.h) / 2);
          put(c, 'e_sparkle', Math.floor(time * 6) % 4, 110, 46);
          box(c, 2, 126 - 6 - lines.length * 13, W - 4, lines.length * 13 + 6, 'box40');
          lines.forEach((ln, i) => txt(c, ln, W / 2, 126 - 4 - (lines.length - i) * 13, NAVY, { align: 'center' }));
        } else {
          const rise = motionPreference.matches ? 0 : Math.round((el * 14) % 10);
          put(c, 'e_steam', 0, 88, 36 - rise);
          put(c, 'e_steam', 0, 102, 42 - ((rise + 5) % 10));
          label(c, 'Cooking...', W / 2, 106, { align: 'center', color: GOLD });
        }
        if (el > 3.8) pop(scene);
      },
      press() {
        if (time - t0 > 1.8) pop(scene);
      },
      describe: () => 'Chef Shirotama cooked ' + r.name + '.',
    };
    push(scene);
    snd.sweep();
    tell(scene.describe());
  }
  function helpMenu() {
    const t = S.tama,
      lv = S.planet.level,
      adult = t && ['adult', 'bb'].includes(t.stage);
    menu(
      [
        [
          'New Egg',
          newEggFlow,
          !t || t.stage === 'dead'
            ? null
            : lv < 3
              ? { off: 'New Egg opens at planet level 3: raise your first adult.' }
              : adult
                ? null
                : { off: 'Only an adult can move out to the field.' },
        ],
        ['Breed', breedFlow, lv < 3 ? { off: 'Breed opens at planet level 3.' } : t && t.stage === 'adult' ? null : { off: 'Only an adult can breed. Bbmarutchi cannot.' }],
        [
          'How to play',
          () =>
            message(
              (shell === 'neon' ? 'Turn the dial to zoom: Galaxy, Space, Field, Tama, Cell. ' : 'Turn the dial to zoom: Space, Field, Tama, Cell. ') + 'A opens the menu, B chooses, C goes back. ' +
                'The screen works by touch too: tap it for the menu and tap to choose, swipe or pinch it to zoom, hold it for Lab mode. ' +
                'Feed and play at Tama view. Clean poop and hunt eggs at Field view. Check cells and treat illness at Cell view.',
            ),
        ],
      ],
      { keep: true },
    );
  }
  function newEggFlow() {
    const t = S.tama;
    if (!t || t.stage === 'dead') return afterDeath();
    ask(charName(t.id) + ' will move out to live in ' + HABITATS[t.field].name + ', and a new egg will come. Go ahead?', () => {
      T.nextEgg(S);
      clearScenes();
      settleWanderers();
      zoom = 2;
      paintDial(2);
      message('A new egg has arrived from the Tamagotchi Lab.');
    });
  }
  function breedFlow() {
    const here = S.released[S.tama.field] || [];
    if (!here.length) return message('No other adult lives in this field yet. Release an adult first with New Egg, then raise another.');
    menu(
      here.map((r) => [
        charName(r.id),
        () => {
          const res = T.breed(S, r);
          clearScenes();
          if (!res.ok) {
            snd.bad();
            return message('They did not get along this time. Full Hunger and Happy gauges help, and Love-Love Ice Cream always works.');
          }
          settleWanderers();
          zoom = 2;
          paintDial(2);
          snd.evolve();
          message('A new egg! It carries the eyes of ' + charName(res.genes.eyes) + '.');
        },
      ]),
    );
  }
  function infoMenu() {
    menu(
      [
        ['User info', showUser],
        ['Missions', missionList],
      ],
      { keep: true },
    );
  }
  function showUser() {
    const days = Math.max(1, Math.ceil((Date.now() - (S.made || S.seen)) / 864e5));
    panelScene(
      (c) => {
        put(c, 'menubg', 0, 0, 0);
        box(c, 2, 4, W - 4, 120, 'box104');
        txt(c, S.planet.name || 'Planet', W / 2, 8, NAVY, { align: 'center' });
        [
          [shell === 'neon' ? 'Galaxy Lv.' : 'Planet Lv.', S.planet.level],
          ['Points', S.gp + 'G'],
          ['Generation', S.planet.gens],
          ['Adults', S.planet.adults],
          ['Kinds seen', S.log.length],
          ['Missions', Object.keys(S.done).length + '/22'],
        ].forEach(([k, v], i) => {
          txt(c, k, 9, 26 + i * 15);
          if (i === 1) put(c, 'gcoin', 0, W - 12 - txtW(String(v)) - 16, 25 + i * 15);
          txt(c, String(v), W - 9, 26 + i * 15, '#b0306a', { align: 'right' });
        });
      },
      {
        describe: () =>
          'Planet level ' + S.planet.level + ', ' + S.gp + ' Gotchi Points, generation ' + S.planet.gens + ', ' + S.planet.adults + ' adults raised, day ' + days + '.',
      },
    );
    tell(top().describe());
  }
  // Short names, so a mission and its count fit on one line of the screen. B shows the mission in full.
  const MISSION_SHORT = {
    'fed-food': 'Food fed',
    'fed-snacks': 'Snacks fed',
    cleaned: 'Clean Tama',
    play: 'Perfect Play',
    'clean-poop': 'Clean Poop',
    'poop-collected': 'Poop to fuel',
    'poop-efficient': 'Quick clean',
    planets: 'Planets',
    sleep: 'Put to bed',
    wake: 'Woken up',
    connection: 'Connections',
    gifts: 'Gifts sent',
    minigame: 'Perfect games',
    points: 'Points',
    breed: 'Breeds',
    'egg-hunt': 'Perfect hunts',
    'hunt-food': 'Hunt foods',
    chef: 'Chef meals',
    colors: 'Colours',
  };
  function missionList() {
    const rows = MISSIONS.map((m) => {
      const goal = Number(m[2].replace(/,/g, '')),
        place = HABITATS[modelsById[shell].fields[m[4] || 0]].short,
        done = !!S.done[m[0]];
      return {
        label: (done ? '★' : '') + (m[0].startsWith('field-') ? place + ' kinds' : MISSION_SHORT[m[0]] || m[1]),
        right: Math.min(T.missionValue(S, m), goal) + '/' + goal,
        full: m[1].replace('{field}', place) + ': ' + m[2] + '. ' + m[3],
        done,
      };
    });
    list(rows, {
      title: 'Missions',
      right: () => Object.keys(S.done).length + '/' + MISSIONS.length,
      foot: (r) => (r.done ? 'Done! +1,000G' : 'Reward 1,000G'),
      onPick: (r) => message(r.full + (r.done ? ' Done!' : ' Reward: 1,000 Gotchi Points.'), null, { optional: true }),
    });
  }
  function labLog() {
    const all = [];
    modelsById[shell].fields.forEach((fid) => {
      const f = ATLAS.fields[fid];
      all.push(f.kid);
      f.branches.forEach((b) => all.push(b.id, ...b.adults));
    });
    const ids = [ATLAS.baby, ...new Set(all)];
    const rows = ids.map((id) => ({
      id,
      label: S.log.includes(id) ? charName(id) : '? ? ?',
      right: S.log.includes(id) ? '●' : '',
      off: S.log.includes(id) ? '' : 'Not found yet.',
    }));
    list(rows, {
      title: 'Lab Log',
      right: () => S.log.length + '/' + ids.length,
      foot: (r) => (S.log.includes(r.id) ? 'B: look closer' : 'Not found yet'),
      onPick(r) {
        panelScene((c) => {
          put(c, 'cellbg', 0, 0, 0);
          A.drawChar(c, fw, r.id, { b: tick2() % 2, e: 0, m: 0 }, 32, 34);
          label(c, charName(r.id), W / 2, 6, { align: 'center' });
        });
        tell(charName(r.id) + '.');
      },
    });
  }
  const SPEEDS = [[1, 'Real time'], [10, '×10'], [60, '×60'], [300, '×300']]; // prettier-ignore
  function settingsMenu(at = 0) {
    const set = T.store.set;
    const speedName = () => (SPEEDS.find((r) => r[0] === set.speed) || SPEEDS[0])[1];
    menu(
      [
        ['Time: ' + speedName(), () => {
          const i = SPEEDS.findIndex((r) => r[0] === set.speed);
          setSpeed(SPEEDS[(i + 1) % SPEEDS.length][0]);
          pop();
          settingsMenu(0);
        }],
        ['Sitter: ' + (set.sitter ? 'On' : 'Off'), () => {
          set.sitter = !set.sitter;
          T.save();
          pop();
          settingsMenu(1);
          tell(set.sitter ? 'The Tama Sitter cares for your Tama while this page is closed.' : 'Your Tama keeps living, hungry and all, while this page is closed.');
        }],
        ['Sound: ' + (arcade.sound ? 'On' : 'Off'), () => {
          arcadeClick({ dataset: { action: 'arc-sound' } });
          pop();
          settingsMenu(2);
        }],
        ['Reset shell', () => ask('Erase this shell’s planet and Tama and start again?', () => {
          T.wipe(shell);
          restart();
        })],
      ],
      { keep: true, at },
    ); // prettier-ignore
  }
  function setSpeed(v) {
    T.store.set.speed = v;
    T.save();
    if (root) root.querySelectorAll('[data-ts-speed]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.tsSpeed) === v)));
    tell('Time: ' + (SPEEDS.find((r) => r[0] === v) || SPEEDS[0])[1] + '.');
  }

  /* ---------- First start: name the planet, the Egg Bang, the first egg ---------- */
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const SLOT = 23; // naming screen: pixels between letters
  function boot() {
    clearScenes();
    let phase = S.boot === 1 && S.planet.name ? 2 : 0,
      t0 = time,
      name = '',
      at = 0;
    const namingStatus = () => (name ? 'Name: ' + name + '. ' : 'Name empty. ') + (LETTERS[at] || 'OK') + ' selected.';
    const eggReady = () => 'The Lab sent an egg to ' + S.planet.name + '. ' + (touchy ? 'Tap or press B' : 'Press B') + ' to receive it.';
    const scene = {
      busy: true,
      // Touch, while naming the planet: slide the row of letters, tap one to write it.
      get axis() {
        return phase === 1 ? 'x' : '';
      },
      stepPx: SLOT,
      tap(x, y) {
        if (phase !== 1) return false;
        if (y >= 68 && y < 94) {
          const n = LETTERS.length + 1;
          at = (at + clamp(Math.round((x - 64) / SLOT), -2, 2) + n) % n;
          scene.press('B');
        }
        return true;
      },
      update() {
        if (phase === 3 && time - t0 > 3.4) {
          phase = 4;
          tell(eggReady());
        }
      },
      draw(c) {
        const el = time - t0;
        if (phase === 0) {
          if (spr('title').lite) {
            // Guide graphics: the shell's own planet turning in its sky, and the shell's name.
            A.live.space(c, S.field, time);
            A.live.planet(c, S.field, 3, 64, 54 + Math.round(Math.sin(time * 1.4)), time, { face: tick2() % 9 === 0 ? 1 : 0 });
            label(c, modelsById[shell].name, W / 2, 6, { align: 'center' });
          } else put(c, 'title', 0, 0, 0);
          if (motionPreference.matches || tick2() % 2) label(c, touchy ? 'Tap or press B' : 'Press B', W / 2, 108, { align: 'center', color: GOLD });
        } else if (phase === 1) {
          put(c, 'menubg2', 0, 0, 0);
          txt(c, 'NAME YOUR', W / 2, 3, WHITE, { align: 'center' });
          txt(c, shell === 'neon' ? 'GALAXY' : 'PLANET', W / 2, 17, WHITE, { align: 'center' });
          box(c, 8, 40, 112, 24, 'box24');
          txt(c, name + (tick2() % 2 && name.length < 8 ? '_' : ''), W / 2, 44, NAVY, { align: 'center' });
          // Five letters with room between them, the chosen one on a gold key sized to fit (OK is wider).
          const n = LETTERS.length + 1,
            glyph = (k) => (k === LETTERS.length ? 'OK' : LETTERS[k]),
            kw = Math.max(18, txtW(glyph(at)) + 8);
          bar(c, 64 - Math.ceil(kw / 2), 73, kw, 16);
          for (let i = -2; i <= 2; i++) {
            const k = (at + i + n * 2) % n;
            txt(c, glyph(k), 64 + i * SLOT, 74, i === 0 ? NAVY : '#5a62a8', { align: 'center' });
          }
          txt(c, touchy ? 'Slide, tap a letter' : 'A:next  B:pick', W / 2, 95, '#3a3f8a', { align: 'center' });
          txt(c, 'C:undo', W / 2, 108, '#3a3f8a', { align: 'center' });
        } else if (phase === 2) {
          sky(c);
          A.draw(c, spr('eggbang'), 0, 32, 28 + (tick2() % 2));
          if (motionPreference.matches || tick2() % 2) label(c, touchy ? 'TAP or PUSH ZOOM' : 'PUSH ZOOM', W / 2, 104, { align: 'center', color: GOLD });
        } else if (phase === 3) {
          if (ownSpace()) sky(c);
          else put(c, 'spacebg', 0, 0, 0);
          const f = Math.min(6, Math.floor(el * 4));
          if (f < 6) A.draw(c, spr('eggbang'), f, 32 + (f % 2 ? 1 : -1), 28);
          else {
            put(c, 'flash', 0, 0, 0);
            A.draw(c, spr('shards'), Math.min(3, Math.floor((el - 1.5) * 6)), 0, 0);
            A.draw(c, A.field.planet(fw, S.field, 0), 3, 32, 30);
          }
        } else {
          viewSpace(c);
          label(c, touchy ? 'Tap or B: take egg' : 'B: take egg', W / 2, 55, { align: 'center', color: GOLD });
          box(c, 1, 72, W - 2, 55, 'box48');
          A.wrapText(fw, (shell === 'neon' ? 'Galaxy ' : 'Planet ') + S.planet.name + ' is born! The Lab sent an egg.', W - 18).forEach((ln, i) => txt(c, ln, 9, 77 + i * 14));
        }
      },
      press(b) {
        if (phase === 0 && b !== 'C') {
          phase = 1;
          snd.ok();
          tell('A selected. Turn or press A to browse. B picks, C undoes. Choose OK to finish.');
        } else if (phase === 1) {
          const n = LETTERS.length + 1;
          if (b === 'A') scene.turn(1);
          else if (b === 'C') {
            name = name.slice(0, -1);
            snd.back();
            tell(namingStatus());
          } else if (at === LETTERS.length || name.length >= 8) {
            if (!name) name = modelsById[shell].name.split(' ')[1].toUpperCase();
            S.planet.name = name;
            S.boot = 1;
            S.made = Date.now();
            T.save();
            phase = 2;
            snd.ok();
            tell('Planet ' + name + '. Push the zoom dial, or B, for the Egg Bang.');
            at = at % n;
          } else {
            name += LETTERS[at];
            snd.key();
            if (name.length >= 8) at = LETTERS.length;
            tell(namingStatus());
          }
        } else if (phase === 2 && b === 'B') {
          phase = 3;
          t0 = time;
          snd.bang();
          tell(shell === 'neon' ? 'Egg Bang! A galaxy is born.' : 'Egg Bang! A planet is born.');
        } else if (phase === 4) {
          T.newEgg(S);
          S.boot = 2;
          T.save();
          pop(scene);
          zoom = 2;
          paintDial(2);
          tell('Tama view. The egg will hatch in a moment.');
        }
      },
      turn(d) {
        if (phase !== 1) return;
        const n = LETTERS.length + 1;
        at = (at + d + n) % n;
        snd.key();
        tell(namingStatus());
      },
      describe: () => ['Press B to begin.', (shell === 'neon' ? 'Name your galaxy. ' : 'Name your planet. ') + namingStatus(), (shell === 'neon' ? 'Galaxy ' : 'Planet ') + S.planet.name + '. Push the zoom dial, or B, for the Egg Bang.', 'Egg Bang!', eggReady()][phase],
    };
    push(scene);
    tell(phase === 2 ? scene.describe() : 'Tamagotchi Paradise simulator, ' + modelsById[shell].name + '. Press B to begin.');
  }
  function restart() {
    clearScenes();
    queue = [];
    S = T.start(shell);
    zoom = 2;
    zwant = null;
    paintDial(2);
    boot();
  }

  /* ---------- News from the rules (sim-core notes) ---------- */
  function readNotes() {
    if (!S.notes.length) return;
    const notes = S.notes;
    S.notes = [];
    for (const n of notes) {
      if (n.kind === 'hatch') {
        queue.push(() => hatchScene());
        // The first Tama ever hatched in this browser comes with a word on the controls.
        if (T.store.set.hint) {
          T.store.set.hint = false;
          queue.push(() =>
            message(
              'This is Tama view. ' + (touchy ? 'Tap the screen or press A' : 'Press A') + ' to feed, clean or play. ' +
                (touchy ? 'Swipe or turn the dial' : 'Turn the dial') + ' to zoom out to ' +
                (shell === 'neon' ? 'Field, Space and Galaxy' : 'Field and Space') + ', or in to Cell.',
              null,
              { optional: true },
            ),
          );
        }
      } else if (n.kind === 'evolve') queue.push(() => evolveScene(n.from, n.to));
      else if (n.kind === 'moved')
        queue.push(() => {
          snd.good();
          A.preload([n.to]);
          message(charName(n.from) + ' has spent an hour in ' + HABITATS[S.tama.field].name + ' and is now ' + charName(n.to) + '. Its four field cells changed, and its food cells are cleared.');
        });
      else if (n.kind === 'call') {
        snd.call();
        tell(charName(S.tama.id) + ' is calling! ' + (n.what === 'hunger' ? 'Hunger' : 'Happy') + ' is empty.');
      } else if (n.kind === 'sick') {
        snd.bad();
        tell(charName(S.tama.id) + ' is sick. Zoom in to Cell view and press any button to knock the germs away.');
      } else if (n.kind === 'ready') {
        snd.good();
        tell('Four matching field cells! Zoom in to Cell view and press B to evolve.');
      } else if (n.kind === 'poop') snd.back();
      else if (n.kind === 'squat') {
        snd.step(3);
        say(charName(S.tama.id) + ' is about to poop. Clean Poop at Field view right now catches it in time.');
      } else if (n.kind === 'mistake') say('A care mistake was marked in the cells.');
      else if (n.kind === 'vitamin') tell('The vitamin cell blocked an illness.');
      else if (n.kind === 'star-rescue')
        queue.push(() => {
          snd.star();
          message('A Tama Star rescued your Tama! ' + charName(n.id) + ' came back to help.');
        });
      else if (n.kind === 'level')
        queue.push(() => {
          snd.evolve();
          if (T.lateShell(S)) {
            const news = {
              3: 'Cooking, cooked meals and special snacks are open.',
              4: 'Visit ' + HABITATS[modelsById[shell].fields[1]].name + '.',
              5: 'New special snacks in the shop.',
              6: 'Forest, new snacks and Normal games are open.',
              10: 'Field expansions are in the Lab shop.',
            };
            const next = planetLadder(shell)[n.level + 1];
            message('Planet level ' + n.level + '! ' + (news[n.level] || (next ? 'Next: ' + next.req + '.' : '')));
          } else {
            const unlocks = (PLANET_STEPS[n.level] || [null, []])[1];
            message((shell === 'neon' ? 'Simulated Galaxy level ' : 'Planet level ') + n.level + '!' + (shell === 'neon' && n.level === 10 ? ' Field expansions are in the Lab shop.' : shell !== 'neon' && unlocks.length ? ' New: ' + unlocks.join('. ') + '.' : ''));
          }
        });
      else if (n.kind === 'mission')
        queue.push(() => {
          snd.coin();
          message('Mission complete: ' + n.title + '. +1,000 Gotchi Points!');
        });
      else if (n.kind === 'death') queue.push(() => deathScene());
      else if (n.kind === 'away') {
        const h = Math.round(n.mins / 60);
        queue.push(() =>
          message(
            'You were away for ' +
              (h >= 48 ? Math.round(h / 24) + ' days' : h >= 1 ? h + (h === 1 ? ' hour' : ' hours') : n.mins + ' minutes') +
              '. ' +
              (n.sitter ? 'The Tama Sitter kept your Tama fed and happy.' : 'Your Tama kept living while you were gone.'),
            null,
            { optional: true },
          ),
        );
      }
    }
  }

  /* ---------- Loop ---------- */
  function update(dt) {
    time += dt;
    const t = top();
    if (zt) {
      zt.t += dt / (motionPreference.matches ? 0.01 : 0.65);
      if (zt.t >= 1) {
        zoom = zt.to;
        zt = null;
        zoomGauge = { lv: zoom, t: 1.7, of: 1.7 };
        syncShortcuts();
        // The dial was turned on while the screen zoomed: carry on to where it points now.
        if (zwant !== null) {
          const to = zwant;
          zwant = null;
          goZoom(to);
        }
      }
    }
    if (banner && (banner.t -= dt) <= 0) banner = null;
    if (zoomGauge && (zoomGauge.t -= dt) <= 0) zoomGauge = null;
    // The Tama's clock runs unless an animation or a minigame is on screen.
    if (S.boot >= 2 && !(t && t.busy)) {
      simAcc += (dt * T.store.set.speed) / 60;
      let n = 0;
      while (simAcc >= 1 && n++ < 400) {
        T.minute(S, false);
        simAcc -= 1;
      }
      if (simAcc > 400) simAcc = 0;
      S.seen = Date.now();
      readNotes();
    }
    if (t && t.update) t.update(dt);
    if (!t && !zt) {
      if (queue.length) queue.shift()();
      else if (S.tama && S.tama.dying && T.awake(S)) grim();
    }
    if (S.boot >= 2) {
      walk(dt);
      idleWhim(dt);
    }
    if ((saveIn -= dt) <= 0) {
      saveIn = 4;
      T.save();
    }
  }
  // Guide graphics show the guide's portraits. Fetch this field's whole family once, so a Tama is never a blank
  // shape while its picture arrives at a hatch or an evolution.
  let warmed = '';
  function warmPortraits() {
    if (!S || warmed === shell + '|' + S.field || !spr('cellbg').lite) return;
    warmed = shell + '|' + S.field;
    const f = ATLAS.fields[S.field];
    A.preload([ATLAS.baby, ATLAS.bb, S.tama && S.tama.id, ...(f ? [f.kid, ...f.branches.flatMap((b) => [b.id, ...b.adults])] : [])].filter(Boolean));
  }
  function render() {
    warmPortraits();
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#10202a'; // the dark of an unlit screen, while a picture is still arriving
    g.fillRect(0, 0, W, H);
    const cover = stack.some((s) => s.kind === 'list' || s.kind === 'lab' || s.kind === 'panel' || s.busy);
    if (!cover) {
      if (zt) drawZoom(g);
      else drawLevel(g, zoom);
      if (banner && !zt) {
        const w = txtW(banner.text) + 14;
        box(g, (W - w) / 2, 4, w, 20, 'box24');
        txt(g, banner.text, W / 2, 6, NAVY, { align: 'center' });
      }
      // The zoom gauge fades in and out, and gives way to anything opened over the view.
      if (zoomGauge && !zt && !stack.length) {
        const age = zoomGauge.of - zoomGauge.t,
          fade = motionPreference.matches ? 1 : clamp(Math.min(age / 0.14, zoomGauge.t / 0.3), 0, 1);
        drawGauge(g, zoomGauge.lv, fade);
      }
      // The attention mark: shown in every view while the Tama is calling.
      const t = S.tama;
      // In Cell view an illness or a Baby ready to evolve already shows for itself.
      const calling = t && (t.call.hunger > 0 || t.call.happy > 0 || (zoom !== 3 && (t.ill || t.ready)));
      if (calling && S.boot >= 2 && zoom !== 2 && !zt && tick2() % 2) put(g, 'e_exclbig', 0, W - 30, 2);
    }
    // Scenes draw from the lowest that fills the screen upwards.
    let from = 0;
    for (let i = stack.length - 1; i >= 0; i--)
      if (stack[i].kind === 'list' || stack[i].kind === 'lab' || stack[i].kind === 'panel' || stack[i].busy) {
        from = i;
        break;
      }
    for (let i = from; i < stack.length; i++) stack[i].draw(g);
    present();
  }
  function present() {
    vg.imageSmoothingEnabled = false;
    vg.drawImage(buf.cv, 0, 0, view.width, view.height);
  }
  function tick(now) {
    if (!root) return;
    if (!root.isConnected) return unmount();
    if (S !== T.store.shells[shell]) return simHub.changedElsewhere('sim-' + shell, root.dataset.edition);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(tick);
    // One bad frame must not freeze the device: the next frame is already booked, and the error still reaches the console.
    if (!document.hidden) {
      update(dt);
      render();
    }
  }

  /* ---------- Buttons, dial and keys ---------- */
  function press(b) {
    if (!S || zt) return;
    unCoach();
    const t = top();
    if (t) {
      if (t.press) t.press(b);
    } else worldPress(b);
  }
  function turn(d) {
    if (!S) return;
    const t = top();
    if (zt) {
      // Turned again while the screen is still zooming: the next zoom carries on from where this one is going.
      if (!t && S.boot >= 2 && !(zwant === null && extendZoom(d))) {
        zwant = clamp((zwant ?? zt.to) + d, minZoom(shell), maxZoom());
        paintDial(zwant);
      }
      return;
    }
    if (t) {
      if (t.turn) t.turn(d);
      return;
    }
    if (S.boot < 2) return;
    goZoom(zoom + d);
  }
  function describe() {
    const t = top();
    if (t && t.describe) say(t.describe());
    else if (!t && S && S.boot >= 2) say(levelName(zoom) + ' view. ' + levelHint(zoom));
  }
  // A little buzz under the finger, where the phone can (not on iPhone).
  function buzz() {
    try {
      if (navigator.vibrate) navigator.vibrate(8);
    } catch {
      /* no haptics */
    }
  }

  /* ---------- The zoom dial ---------- */
  // Turn it round with a finger, as on the device, or slide a finger straight across it (to the right or up
  // turns it on). − and + beside it turn it one step, and keep turning while held. A short press of the dial is
  // B, as on the device; holding it opens Lab mode. Its pointer stands at the current zoom mark, from Galaxy or Space round
  // to Cell, and the level's name is written in the middle.
  const SPIN = Math.PI / 4; // the gap between two marks
  function syncShortcuts() {
    if (!root || !S) return;
    const t = top(), inLab = stack.some((s) => s.kind === 'lab');
    const current = zwant ?? zt?.to ?? zoom;
    for (const b of root.querySelectorAll('[data-ts-level]')) {
      b.disabled = S.boot < 2 || !!t;
      b.setAttribute('aria-pressed', String(!b.disabled && Number(b.dataset.tsLevel) === current));
    }
    const lab = root.querySelector('.ts-lab');
    lab.disabled = S.boot < 2 || !!t?.busy || !!zt;
    lab.setAttribute('aria-pressed', String(inLab));
  }
  function paintDial(lv) {
    if (!root) return;
    const dial = root.querySelector('.ts-dial');
    if (!dial) return;
    dial.style.setProperty('--turn', (shell === 'neon' ? -45 : -67.5) + 45 * lv + 'deg');
    dial.setAttribute('aria-valuenow', String(lv - minZoom(shell) + 1));
    dial.setAttribute('aria-valuetext', levelName(lv));
    const where = dial.querySelector('.ts-where');
    if (where) where.textContent = levelName(lv);
    syncShortcuts();
  }
  let dialDrag = null,
    holdTimer = 0,
    stepTimer = 0;
  function dialDown(e) {
    if (dialDrag || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.pointerType === 'touch') touchy = true;
    const el = e.currentTarget,
      r = el.getBoundingClientRect(),
      cx = r.left + r.width / 2,
      cy = r.top + r.height / 2;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* capture is a nicety */
    }
    startDialPress({ el, id: e.pointerId, cx, cy, r: r.width / 2, x0: e.clientX, y0: e.clientY, a: Math.atan2(e.clientY - cy, e.clientX - cx), sum: 0, lin: 0 }); // prettier-ignore
    e.preventDefault();
  }
  function startDialPress(input) {
    dialDrag = input;
    input.el.classList.add('is-pressed');
    clearTimeout(holdTimer);
    // During setup and games the dial can confirm, but holding it cannot open Lab.
    if (S.boot < 2 || zt || top()?.busy) return;
    holdTimer = setTimeout(() => {
      if (dialDrag && !dialDrag.mode) {
        dialDrag.held = true;
        buzz();
        labMode();
      }
    }, 600);
  }
  function dialMove(e) {
    const d = dialDrag;
    if (!d || e.pointerId !== d.id || d.held) return;
    const dx = e.clientX - d.x0,
      dy = e.clientY - d.y0;
    if (!d.mode) {
      if (Math.hypot(dx, dy) < 8) return;
      clearTimeout(holdTimer);
      // Round the dial, or straight across it? A finger that starts away from the middle and sets off
      // along the rim is turning it; any other drag slides.
      const rx = d.x0 - d.cx,
        ry = d.y0 - d.cy,
        rr = Math.hypot(rx, ry),
        out = rr > 1 ? Math.abs(dx * rx + dy * ry) / (rr * Math.hypot(dx, dy)) : 1;
      d.mode = rr > d.r * 0.3 && out < 0.7 ? 'spin' : 'slide';
      d.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      d.el.classList.add('is-turning');
    }
    if (d.mode === 'spin') {
      const a = Math.atan2(e.clientY - d.cy, e.clientX - d.cx);
      let da = a - d.a;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      d.a = a;
      d.sum += da;
      while (d.sum >= SPIN) ((d.sum -= SPIN), turn(1));
      while (d.sum <= -SPIN) ((d.sum += SPIN), turn(-1));
      // The knob leans after the finger between two marks.
      d.el.style.setProperty('--spin', clamp((d.sum * 180) / Math.PI, -20, 20).toFixed(1) + 'deg');
    } else {
      const along = d.axis === 'x' ? dx : -dy,
        want = Math.trunc(along / 26);
      while (d.lin < want) (d.lin++, turn(1));
      while (d.lin > want) (d.lin--, turn(-1));
    }
  }
  function endDialPress(id, activate) {
    const d = dialDrag;
    if (!d || id !== d.id) return;
    clearTimeout(holdTimer);
    dialDrag = null;
    d.el.classList.remove('is-turning', 'is-pressed');
    d.el.style.removeProperty('--spin');
    // A short press of the dial is the same as B, as on the device.
    if (activate && !d.mode && !d.held) press('B');
  }
  // − and + : one step, then more while the button is held.
  function stepStart(d) {
    clearTimeout(stepTimer);
    turn(d);
    const again = (wait) =>
      (stepTimer = setTimeout(() => {
        turn(d);
        again(200);
      }, wait));
    again(480);
  }
  const stepStop = () => clearTimeout(stepTimer);

  /* ---------- Touch on the screen ---------- */
  // What a finger on the screen does (sim-touch.js reads the gestures and asks the scene on top):
  //   in a view          tap: A, that view's menu (at Cell view, with a Tama ready to evolve: B) · hold: Lab mode
  //                      swipe sideways or pinch: zoom (a finger moving left, or two fingers spreading, zooms in)
  //   in a menu or list  tap an item · drag up and down to move through it · tap beside a menu, or swipe right: C
  //   anywhere else      tap: B · swipe right: C, or swipe down where sideways drags move through pictures
  const touch = simTouch.scenes({
    W,
    H,
    top,
    press,
    turn,
    held,
    buzz,
    landed: () => unCoach(),
    world: {
      // A germ at Cell view: every finger counts, from the moment it lands.
      pad() {
        const tm = S && S.tama;
        return !zt && S && S.boot >= 2 && zoom === 3 && tm && tm.ill ? 'B' : '';
      },
      tap() {
        const tm = S && S.tama;
        if (S) press(zoom === 3 && tm && tm.ready ? 'B' : 'A');
      },
      hold() {
        if (!S || zt || S.boot < 2) return false;
        buzz();
        labMode();
        return true;
      },
      swipe(axis, n) {
        if (axis === 'x' && S && S.boot >= 2) turn(-n);
      },
      zoomable: () => !!S && S.boot >= 2,
      pinch: (n) => turn(n),
    },
  });
  // The first time a simulator opens on a touch screen, a card over the screen says what touch does. Once per browser.
  function coach() {
    const el = root && root.querySelector('.ts-coach');
    if (el && touchy && T.store.set.tip !== false) el.hidden = false;
  }
  function unCoach() {
    const el = root && root.querySelector('.ts-coach');
    if (!el || el.hidden) return;
    el.hidden = true;
    T.store.set.tip = false;
    T.save();
  }
  function onKey(e) {
    if (!root || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.target.closest('summary, .ts-pack')) return;
    const k = e.key.toLowerCase();
    let used = true;
    if (k === 'a' || k === 'b' || k === 'c') {
      // A held key repeats; a held button does not. Count the first press only.
      if (!e.repeat) touch.keyboardDown(k.toUpperCase());
    } else if ((k === 'enter' || k === ' ') && e.target.closest('.ts-dial')) {
      if (!e.repeat && !dialDrag) startDialPress({ el: e.target.closest('.ts-dial'), id: k });
    } else if (k === 'enter' && !e.target.closest('button, a')) { if (!e.repeat) press('B'); }
    else if (k === 'backspace') press('C');
    else if (k === 'arrowup' || k === 'arrowdown') {
      const forward = top()?.axis === 'y' ? k === 'arrowdown' : k === 'arrowup';
      turn(forward ? 1 : -1);
    } else if (k === 'arrowright' || k === '+' || k === '=') turn(1);
    else if (k === 'arrowleft' || k === '-') turn(-1);
    else if ((k === 'home' || k === 'end') && e.target.closest('.ts-dial') && !top() && S.boot >= 2) chooseZoom(k === 'home' ? minZoom(shell) : maxZoom());
    else if (k === 'l') labMode();
    else used = false;
    if (used) e.preventDefault();
  }

  /* ---------- The simulator inside the site's sheet ---------- */
  // The case and controls take their colours from the seven credited product photos in Compare.
  const LOOKS = {
    pink: ['#ffc5df', '#e783b3', '#47d7a0'],
    blue: ['#a7dfff', '#67afe9', '#2046ac', '#ffffff'],
    purple: ['#dfc3fb', '#a383d8', '#ff8fc9'],
    jade: ['#9ceee1', '#4acfc2', '#ffa2b6'],
    orange: ['#ffa9bc', '#dd6596', '#ffab47'],
    white: ['#f4f4fc', '#cfd5ec', '#4e619d', '#ffffff'],
    neon: ['#404578', '#222542', '#dbef57'],
  };
  const keyBtn = (b, name) =>
    '<button type="button" class="ts-key" data-ts="' + b + '" aria-label="' + b + ' button: ' + name + '"><span aria-hidden="true">' + b + '</span></button>';
  // The card over the screen that says what touch does (see coach()). rows: [[gesture, what it does], …]
  const coachCard = (rows) =>
    '<div class="ts-coach" hidden><div class="ts-coach-card"><b>Touch controls</b><ul>' +
    rows.map(([k, v]) => '<li><b>' + k + '</b> ' + v + '</li>').join('') +
    '</ul><button type="button" class="ts-coach-ok">Got it</button></div></div>';
  // Special editions share their shell's save and rules and differ only in the case: TAKEPARA & SHINAKO is a Purple Sky
  // in a sparkling limited-edition shell (Bandai Toys item 01_5996: "The activities are the same as in Purple Sky").
  const EDITIONS = { shinako: { shell: 'purple', name: 'TAKEPARA\u00A0& SHINAKO' } };
  function body(id, edition = '') {
    const m = modelsById[id],
      look = LOOKS[id],
      ed = EDITIONS[edition];
    return (
      '<div class="arc ts" data-game="sim-' +
      id +
      (ed ? '" data-edition="' + edition : '') +
      '" style="--ts-a:' +
      look[0] +
      ';--ts-b:' +
      look[1] +
      ';--ts-key:' +
      look[2] +
      ';--ts-dial:' +
      look[2] +
      ';--ts-control-ink:' +
      (look[3] || '#172c35') +
      // The name's ink is set here for every shell: the device keeps its colours in dark mode, but an ink left to the
      // stylesheet was darkened with the page and turned pale grey on the light shells.
      ';--ts-ink:' +
      (id === 'neon' ? '#ffffff' : '#223648') +
      '">' +
      '<div class="ts-device lit">' +
      '<div class="ts-head"><span class="ts-name"><span class="ts-field-mark" aria-hidden="true">' +
      esc(HABITATS[m.start].symbol) + '\uFE0E</span>' +
      esc(ed ? ed.name : m.name) +
      '</span>' +
      '<div class="ts-wheel">' +
      '<button type="button" class="ts-step" data-ts-step="-1" aria-label="Dial back: zoom out, or up a list"><span aria-hidden="true">−</span></button>' +
      '<div class="ts-dial" role="slider" tabindex="0" aria-label="Zoom dial. Turn it or slide across it to zoom, press it for B, hold it for Lab mode." aria-valuemin="1" aria-valuemax="' + (4 - minZoom(id)) + '" aria-valuenow="' + (3 - minZoom(id)) + '" aria-valuetext="Tama">' +
      '<i></i><span class="ts-where" aria-hidden="true">Tama</span></div>' +
      '<button type="button" class="ts-step" data-ts-step="1" aria-label="Dial forward: zoom in, or down a list"><span aria-hidden="true">+</span></button>' +
      '</div></div>' +
      '<div class="ts-bezel"><canvas class="ts-screen" width="128" height="128" aria-hidden="true"></canvas>' +
      coachCard([
        ['Tap', 'to open menus or choose'],
        ['Swipe or pinch', 'to zoom'],
        ['Hold', 'for Lab mode'],
        ['In games', 'tap, hold or slide'],
      ]) +
      '</div>' +
      '<div class="ts-keys">' +
      keyBtn('A', 'menu, or next') +
      keyBtn('B', 'choose') +
      keyBtn('C', 'back') +
      '</div>' +
      '</div>' +
      '<p class="ts-say arc-status" role="status"></p>' +
      '<div class="ts-zoom" role="group" aria-label="Zoom level">' +
      (id === 'neon' ? '<button type="button" data-ts-level="-1" aria-pressed="false">Galaxy</button>' : '') +
      LEVELS.map((n, i) => '<button type="button" data-ts-level="' + i + '" aria-pressed="false">' + n + '</button>').join('') +
      '<button type="button" class="ts-lab" data-ts="lab">Lab</button></div>' +
      '<div class="ts-tools"><span class="ts-speed" role="group" aria-label="Time speed">' +
      SPEEDS.map(([v, n]) => '<button type="button" data-ts-speed="' + v + '" aria-pressed="' + (T.store.set.speed === v) + '">' + n + '</button>').join('') +
      '</span>' +
      soundButton() +
      '</div>' +
      simHub.packPanel(T.SHELLS[id].fw) +
      more(
        'About this simulator',
        facts([
          ['growth', 'Growth follows the guide’s charts: <b>field → food → care</b>.'],
          ['clock', '<b>15 minutes</b> per Baby cell, about <b>26 hours</b> as a Kid and <b>24</b> as a Young, at real-time speed.'],
          ['moon', 'Sleeps at <b>10 PM</b>, wakes at <b>10 AM</b>. While this page is closed, a Tama Sitter looks after it (Lab › Settings).'],
          ['food', 'A sleeping Tama can still be <b>fed</b>, and poop can be <b>cleaned</b> while it sleeps. That is the owner’s instruction for these simulators; players’ reports do not settle whether the device feeds a sleeping Tama.'],
          ['pin', 'A <b>Young or an adult lives in the ' + (id === 'neon' ? 'planet' : 'field') + ' it was raised in</b> and cannot move, as Bandai’s manual says. An egg, a Baby or a Kid goes along when you change ' + (id === 'neon' ? 'planet' : 'field') + '. A Kid keeps its character at first: after <b>one hour</b> there it becomes that ' + (id === 'neon' ? 'planet' : 'field') + '’s Kid and its food cells are cleared (Tamagotchi Wiki). How its cells look on the way, a Kid waiting to grow up until it has settled, and going back cancelling the change at once are estimates. Owners report that the device lets you visit another field while a grown Tama waits at home; that visit is not simulated.'],
          ['scope', 'Every <b>5 food points</b> of one kind make a food cell. A Tama carries <b>4 food cells</b> at most, and a fifth replaces the oldest (Tamagotchi Wiki, TamaVault); Paradise Tools reads it as 4 of each kind. The kind with the most cells chooses the Young. No cells, a tie, or a leading food from another ' + (id === 'neon' ? 'planet' : 'field') + ' gives the fourth Young; that last case is an estimate. The line under the screen counts the points, which the device keeps hidden.'],
          ['swap', 'A <b>playdate</b> (Space › Connection) follows GMMan’s notes from the firmware. Two Tamas have 1 to 4 hearts and gain one each time they play. Two adults who arrive at <b>4 hearts</b> can start a family, and each shell gets an egg with one parent’s eyes and one’s colour. A hungry predator eats its prey, and two hungry or unhappy Tamas fight: neither adds a heart. The Tamagotchi Wiki differs on three points: a fight when either one is low, a meal only when the predator’s Hunger is 0 to 2, and no family at a first meeting. The poses, the +50% biofuel after a meal, both shells getting an egg and Bbmarutchi’s rank are estimates. Injuries after a fight are not simulated.'],
          ['target', 'The screen works by touch too: <b>tap</b> it for the menu and to choose, <b>swipe or pinch</b> it to zoom, <b>hold</b> it for Lab mode. In games, tap, hold or slide where you play.'],
          ...(id === 'neon' ? [['planet', 'Zoom out past Space to <b>Tama Galaxy</b>. Switch planets during Baby or Kid. Galaxy progression and travel unlock levels here are simulator estimates.']] : []),
          ...(T.SHELLS[id].family === 'late' ? [['planet', 'From level 5, starting each new generation raises your level, following Paradise Tools. The Japanese Paradise Complete Guide instead counts adults. At level 10, expand a field in the Lab shop for 10,000 G.']] : []),
          ...(T.STAR_RESCUE.includes(id) ? [['star', 'A Tama that dies at <b>30 or older</b> leaves a shining star in this simulator. It can save a later Tama near death. The simulator uses the intended behavior at every qualifying age, including the ages affected by <a href="https://tamagotchi-official.com/jp/news/01_1496/" target="_blank" rel="noopener">Bandai’s device fault</a>. Which star helps, what it restores and one rescue per star are estimates.']] : []),
          ['food', 'Hunger is <b>six rice balls</b>, as on the device’s status screen. Milk, pellets and an ingredient fill one; a cooked meal fills all six. Shop meals filling three is an estimate.'],
          ['egg', '<b>Egg Hunt</b> here goes once a day, plus once after each evolution: a practice rule. Fan sources differ: the Paradise Complete Guide lets each Tama or Shirotama team go once a day and nobody after <b>7 PM</b>.'],
          ['bag', 'The Lab shop’s six ready meals (Sandwich to Hamburger) are on sale from level 1 at practice prices of 100 to 200 G. In the device’s item list, read by GMMan, they are shop-code items at 180 to 900 G.'],
          ['drop', 'An illness is <b>five germs</b> to knock away in Cell view, and <b>Clean Tama</b> scrubs with any button or the dial, as Bandai shows them. How many presses each takes, and a Tama looking dirty after a day unwashed, are estimates.'],
          ['heart', '<b>Happy Pancakes</b> fill Happy here. Paradise Tools adds that they slow how fast Happy drops for a while; no source says for how long, so this simulator leaves that out.'],
          ['info', 'Hunger and Happy use community-reported rates where available. Snack and toy prices are the device’s. Other drain speeds and poop timing are estimates, as are the heap after a Large Soft Serve and the hour a Sparkling Drink sparkles.'],
          ...(T.SHELLS[id].family === 'late' ? [['heart', 'A <b>Golden Peach</b> forgives one care mistake and leaves Happy alone here. Bandai describes only the care mistake, and Yuu’s report says it is not for raising Happy; the Paradise Complete Guide and Paradise Tools list +20 Happy.']] : []),
          ...(id === 'neon' ? [['heart', 'Fan sources (the Paradise Complete Guide, TamaVault, Yuu) also find a <b>Golden Peach</b> in Neon’s Egg Hunt. Bandai has not said, so this simulator keeps the peach to Orange Tropics and White Glacier.']] : []),
          ['ball', 'Outside toys follow each shell’s Lab Shop list, with its prices and sizes; here every toy is in stock every day. Neon’s own toys are not in its shop here yet. The Balance Ball, Parasol, Hanging Tire, Punching Bag, Balloons and Ferris Wheel move as in Bandai’s own screen captures; the other toys’ play and where the spots are, are the guide’s estimates.'],
        ]) + '<p class="muted">Keys: A, B, C · arrow keys turn the dial · L opens Lab mode. Saved in this browser.</p>',
      ) +
      '</div>'
    );
  }
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    offs.push(() => target.removeEventListener(type, fn, opts));
  }
  function fit() {
    if (!stageEl) return;
    // The room the screen may take. Usually the sheet's width, and its tallest height less 330px for the
    // dial, the three buttons and the lines below the device; fold.css lays short and sideways screens
    // out differently, and simHub.room() follows it.
    const [wide, tall] = simHub.room(root, 330);
    const s = clamp(Math.min(wide / W, tall / H), 1.5, 3.5);
    // Keep the 128 × 128 art in its native grid. CSS scales it once for the phone's display.
    stageEl.style.width = Math.floor(W * s) + 'px';
  }
  function mount(el, id) {
    unmount();
    root = el;
    shell = id;
    fw = T.SHELLS[id].fw;
    model = modelsById[id];
    view = el.querySelector('.ts-screen');
    stageEl = el.querySelector('.ts-bezel');
    sayEl = el.querySelector('.ts-say');
    vg = view.getContext('2d');
    S = T.game(id) || T.start(id);
    time = 0;
    simAcc = 0;
    zt = null;
    zwant = null;
    queue = [];
    clearScenes();
    banner = null;
    zoomGauge = null;
    T.wakeUp(S);
    zoom = 2;
    pet.x = pet.tx = 256;
    pet.y = pet.ty = 290;
    pet.play = null;
    cam.x = -1;
    camFocus = null;
    toyCtl = null;
    settleWanderers();
    const gifts = T.collectGifts(S);
    on(document, 'keydown', onKey);
    offs.push(touch.bindButtons(el, on));
    let stepPointer = null;
    const stopDial = () => {
      if (dialDrag) endDialPress(dialDrag.id, false);
      stepPointer = null;
      stepStop();
    };
    on(window, 'blur', stopDial);
    on(window, 'pagehide', stopDial);
    on(el, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') touchy = true;
    });
    for (const b of el.querySelectorAll('[data-ts-step]')) {
      let pointerPress = false;
      on(b, 'pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pointerPress = true;
        if (stepPointer !== null) return;
        stepPointer = e.pointerId;
        try { b.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
        buzz();
        stepStart(Number(b.dataset.tsStep));
      });
      for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, event, (e) => {
        if (stepPointer !== e.pointerId) return;
        stepPointer = null;
        stepStop();
      });
      on(b, 'click', (e) => {
        if (!pointerPress || e.detail === 0) turn(Number(b.dataset.tsStep));
        pointerPress = false;
      });
    }
    on(window, 'resize', fit);
    // Coming back to a tab that was in the background: catch up as if the simulator had been reopened.
    on(document, 'visibilitychange', () => {
      if (document.hidden) { stopDial(); return keep(); }
      if (S && S.boot >= 2 && Date.now() - S.seen > 90000) T.wakeUp(S);
      last = performance.now();
    });
    on(window, 'pagehide', keep);
    const dial = el.querySelector('.ts-dial');
    on(dial, 'pointerdown', dialDown);
    on(dial, 'pointermove', dialMove);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
      on(dial, type, (e) => endDialPress(e.pointerId, type === 'pointerup'));
    on(dial, 'keyup', (e) => endDialPress(e.key.toLowerCase(), true));
    on(dial, 'blur', () => { if (typeof dialDrag?.id === 'string') endDialPress(dialDrag.id, false); });
    // Assistive controls may activate the dial with a click and no pointer events.
    on(dial, 'click', (e) => { if (e.detail === 0) press('B'); });
    on(dial, 'contextmenu', (e) => e.preventDefault());
    on(dial, 'wheel', (e) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
      if (e.ctrlKey || !delta) return;
      e.preventDefault();
      turn(Math.sign(delta));
    }, { passive: false }); // prettier-ignore
    // The screen answers touch (and a mouse), as well as the buttons.
    offs.push(simTouch.attach(view, touch));
    on(el, 'click', (e) => {
      if (e.target.closest('.ts-coach')) return unCoach();
      const b = e.target.closest('[data-ts-level], [data-ts-speed], [data-ts="lab"]');
      if (!b) return;
      if (b.dataset.tsLevel !== undefined) {
        if (top() || S.boot < 2) return snd.no();
        return chooseZoom(Number(b.dataset.tsLevel));
      }
      if (b.dataset.tsSpeed !== undefined) return setSpeed(Number(b.dataset.tsSpeed));
      if (b.dataset.ts === 'lab') return S.boot >= 2 ? labMode() : snd.no();
    });
    if (window.ResizeObserver) {
      sizeWatch = new ResizeObserver(fit);
      sizeWatch.observe(sheetBody.querySelector('.sheet-top'));
    }
    const warm = () => A.warm(fw, S.field, S.tama && S.tama.id);
    offs.push(A.onChange(() => (warm(), tell(A.has(fw) ? 'Device graphics loaded.' : 'Guide graphics.'))));
    warm();
    fit();
    paintDial(2);
    if (S.boot < 2) boot();
    else {
      readNotes();
      if (gifts.length) queue.push(() => message('My Lab download: ' + gifts.map((x) => x.name).join(', ') + '. New toys are in the Lab shop. Owned toys use the new design.'));
      describe();
    }
    coach();
    last = performance.now();
    render();
    raf = requestAnimationFrame(tick);
  }
  // Keep the game as it stands (the page is being hidden or closed).
  function keep(event) {
    if (!S) return;
    S.seen = Date.now();
    if (event?.type === 'pagehide') T.saveNow();
    else T.save();
  }
  function unmount() {
    if (!root) return;
    cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(holdTimer);
    stepStop();
    offs.forEach((off) => off());
    offs = [];
    dialDrag = null;
    if (sizeWatch) sizeWatch.disconnect();
    sizeWatch = null;
    if (S) {
      S.seen = Date.now();
      T.save();
    }
    root = view = vg = stageEl = sayEl = null;
    held.A = held.B = held.C = false;
    clearScenes();
    if (typeof refreshFunTiles === 'function') refreshFunTiles();
  }
  function open(id, edition = '') {
    if (!T.SHELLS[id]) return;
    if (!EDITIONS[edition] || EDITIONS[edition].shell !== id) edition = '';
    showSheet((edition ? EDITIONS[edition].name : modelsById[id].name) + ' simulator', body(id, edition));
    mount(sheetBody.querySelector('.ts'), id);
  }
  document.getElementById('sheet').addEventListener('close', () => {
    if (root && (!sheet.open || !root.isConnected)) unmount();
  });

  return {
    open,
    unmount,
    games,
    // What sim-games.js needs to add a minigame.
    kit: {
      get S() { return S; }, get fw() { return fw; }, get time() { return time; }, get shell() { return shell; },
      W, H, NAVY, WHITE, GOLD, T, A, spr, put, txt, txtW, box, bar, label, push, pop, message, menu, list, snd, tell, say, clamp, rnd, pick, tick2,
      get reducedMotion() { return motionPreference.matches; }, glints, drawPet, pose, viewTama, charName, act, clearScenes, labMode, held, lightNow, panelScene, ask, coachCard, buzz,
      get touchy() { return touchy; }, set touchy(v) { touchy = !!v; },
    }, // prettier-ignore
    labGamesHook: null,
    // For tools/check-sim.py.
    debug: {
      get open() { return !!root; }, get S() { return S; }, get zoom() { return zoom; }, get top() { return top(); }, get stack() { return stack; }, get queue() { return queue; },
      get time() { return time; }, get held() { return held; }, get touchy() { return touchy; }, press, turn, labMode, goZoom,
      get pet() { return pet; }, get wanderers() { return wanderers; }, ground, camera, GROUND, get toys() { return toyField(); }, set focus(v) { camFocus = v; },
      step(dt) { update(dt); if (root) render(); },
      get zooming() { return zt; }, get zoomGauge() { return zoomGauge; },
    }, // prettier-ignore
  };
  function labGames() {
    if (tamaSim.labGamesHook) tamaSim.labGamesHook();
    else message('The minigames are still loading.');
  }
})();
