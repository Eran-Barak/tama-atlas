'use strict';
// The My Lab Tamagotchi simulator: a researcher's room, fieldwork, a garden of found Tamas and a craft room.
// Its screen is the device's own 160 x 128 pixels. Loaded after sim.js, whose sounds and saved-game store it shares.
//
// What comes from the guide: which Tamas a Tama Search can meet on each field and for which food (lab.js, from
// Neo_Mametchi's Tama Search sheets), the rare visitor of each field, and the one-way gift of crafted items to the
// Paradise shells. What is this simulator's own stand-in, because nobody has published it: how the trip score picks
// among a row's Tamas, researcher levels and which fields they open, prices, and the shape of the small games.
const tamaLab = (() => {
  const T = TSIM,
    A = simArt,
    FW = 'mylab',
    W = 160,
    H = 128;
  const NAVY = '#12127a',
    WHITE = '#ffffff',
    GOLD = '#ffe45c',
    PINK = '#b0306a';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const irnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[irnd(a.length)];
  const K = tamaSim.kit,
    snd = K.snd;
  const buf = A.mk(W, H),
    g = buf.c;
  const held = { A: false, B: false, C: false };
  let root = null,
    view = null,
    vg = null,
    stageEl = null,
    sayEl = null,
    offs = [],
    raf = 0,
    last = 0,
    time = 0,
    saveIn = 0,
    stack = [],
    L = null; // the saved lab

  const FIELD_LV = { land: 1, water: 1, sky: 1, forest: 2, tropical: 3, ice: 3, cosmic: 4, tama: 5 };
  const LEVEL_AT = [0, 5, 12, 24, 40]; // Tamas found for researcher level 1 to 5
  const ROOMS = ['Lab', 'Sweet', 'Science', 'Greenhouse', 'Diner', 'Space', 'Cyber', 'Palace', 'Pop'];
  const SPRAYS = ['Silver', 'Red', 'Pink', 'Purple', 'Blue', 'Aqua', 'Green', 'Yellow', 'Orange', 'White'];
  const PAINT = ['#a6b9c8', '#ed5466', '#ef85b1', '#b98ce1', '#5d9ddb', '#55cec4', '#83be68', '#f2cf60', '#f29952', '#eef3f7'];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fresh = () => ({ v: 1, boot: 0, gp: 500, log: [], garden: [], basket: {}, items: [], room: 0, rooms: [0], level: 1, jobs: 0, searches: 0 });
  const levelOf = (n) => LEVEL_AT.filter((v) => n >= v).length;
  const charName = (id) => (ATLAS.names[id] ? ATLAS.names[id].name : id);

  /* ---------- Drawing helpers (the same parts as the shells, from the My Lab collection) ---------- */
  const spr = (name, pal) => A.role(FW, name, pal);
  const put = (c, name, f, x, y, flip) => A.draw(c, spr(name), f, x, y, flip);
  const txt = (c, str, x, y, color = NAVY, o) => A.text(c, FW, str, x, y, color, o);
  const txtW = (str) => A.textW(FW, str);
  const box = (c, x, y, w, h, kind = 'box72') => A.panel(c, spr(kind), x, y, w, h, 7);
  function bar(c, x, y, w, h, col = GOLD) {
    if (w <= 0) return;
    c.fillStyle = col;
    if (w > 2) c.fillRect(x + 1, y, w - 2, h);
    c.fillRect(x, y + 1, w, h - 2);
  }
  const label = (c, str, x, y, o = {}) => {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) txt(c, str, x + dx, y + dy, o.edge || NAVY, o); // prettier-ignore
    txt(c, str, x, y, o.color || WHITE, o);
  };
  const tick2 = () => motion.matches ? 0 : Math.floor(time * 2);
  const say = (line) => {
    if (sayEl && sayEl.textContent !== line) sayEl.textContent = line;
  };
  const tell = (line) => {
    say(line);
    broadcast(line);
  };
  // The desk screen is part of our room drawing. Give each theme its own little station.
  const stationIcons = ['bolt', 'cake', 'bubble', 'leaf', 'cup', 'rocket', 'bot', 'star', 'note'];
  const windows = [];
  function windowView(theme) {
    if (windows[theme]) return windows[theme];
    const m = A.mk(38, 23), c = m.c;
    const night = theme === 5 || theme === 6;
    const sky = ['#bce6f7', '#f9c7db', '#b4d8ec', '#c1e5cd', '#ffe1af', '#454778', '#39376c', '#c9d9ef', '#ffcab5'];
    const far = ['#8bb8ca', '#e69fae', '#7fa6bd', '#85b99a', '#deab83', '#645b9e', '#6456a0', '#8ca3bc', '#c796ac'];
    c.fillStyle = sky[theme];
    c.fillRect(0, 0, 38, 23);
    c.fillStyle = night ? '#e8e3bf' : '#fff0c1';
    c.fillRect(27, 3, 4, 6);
    c.fillRect(26, 4, 6, 4);
    if (night) {
      for (let i = 0; i < 12; i++) c.fillRect((5 + i * 17) % 38, (2 + i * 7) % 16, 1, 1);
    }
    c.fillStyle = far[theme];
    for (let x = 0; x < 38; x++) {
      const top = Math.round(16 + 3 * Math.sin((x + theme * 4) / 9));
      c.fillRect(x, top, 1, 23 - top);
    }
    if (theme === 2 || theme === 6 || theme === 7) {
      // A research campus, a night skyline or pointed palace towers.
      c.fillStyle = night ? '#41335e' : '#667e97';
      for (let i = 0; i < 4; i++) {
        const x = 2 + 9 * i, y = 12 - i % 3 * 2;
        c.fillRect(x, y, 6, 20 - y);
        if (theme === 7) c.fillRect(x + 2, y - 3, 2, 3);
        c.fillStyle = night ? '#8cd3c8' : '#dae4db';
        c.fillRect(x + 1, y + 2, 2, 2);
        c.fillStyle = night ? '#41335e' : '#667e97';
      }
    } else if (theme === 3) {
      c.fillStyle = '#548766';
      for (let i = 0; i < 5; i++) {
        const x = i * 8, y = 5 + i % 2 * 4;
        c.fillRect(x, y, 2, 23 - y);
        c.fillRect(x + 2, y + 2, 3, 2);
        c.fillRect(x - 3, y + 6, 3, 2);
      }
    } else if (theme === 1 || theme === 4) {
      // A striped awning shades the Sweet room and the Diner.
      for (let x = 0; x < 38; x += 5) {
        c.fillStyle = x % 10 === 0 ? '#fff4db' : theme === 1 ? '#db7998' : '#cb7357';
        c.fillRect(x, 0, 5, 4);
        c.fillRect(x + 1, 4, 3, 2);
      }
    }
    windows[theme] = m.cv;
    return m.cv;
  }
  function room(c) {
    const bg = A.byId(FW, SIM_DATA.fw.mylab.rooms[L.room], W, H, 1, () => A.lite('l_room', W, H, 1, L.room));
    A.draw(c, bg, 0, 0, 0);
    if (!bg.lite) return;
    c.drawImage(windowView(L.room), 13, 30);
    c.fillStyle = '#fffdfa';
    c.fillRect(31, 30, 2, 23);
    c.fillRect(13, 41, 38, 2);
    c.fillStyle = '#294258';
    c.fillRect(63, 44, 22, 13);
    const icon = A.liteIcon(stationIcons[L.room] || 'bolt', 12, 12, 1);
    A.draw(c, icon, 0, 63, 44);
    for (let i = 0; i < 3; i++) {
      const height = 2 + (Math.floor((motion.matches ? 0 : time) * 1.4) + 2 * i) % 5;
      c.fillStyle = ['#92ebe1', '#84bdd7', '#f4d496'][i];
      c.fillRect(76 + 3 * i, 55 - height, 2, height);
    }
  }
  const fieldPic = (fid) => A.byId(FW, SIM_DATA.fw.mylab.labfields[fid], 160, 192, 1, () => A.scene(fid, 'far', 0, 160, 192));
  const tama = (c, id, pose, x, y, o) => A.drawChar(c, FW, id, pose, x, y, o);

  /* ---------- Scenes: the same pattern as the shells ---------- */
  const top = () => stack[stack.length - 1] || null;
  function push(scene) {
    stack.push(scene);
    return scene;
  }
  function pop(scene) {
    const i = scene ? stack.indexOf(scene) : stack.length - 1;
    if (i >= 0) stack.splice(i, 1);
    describe();
  }
  function menu(items, o = {}) {
    let at = 0;
    // Where the box sits on the screen.
    const place = () => {
      const w = Math.min(W - 6, Math.max(...items.map((it) => txtW(it[0]))) + 22),
        h = items.length * 14 + 9;
      return { x: W - w - 3, y: H - h - 3, w, h };
    };
    const scene = {
      kind: 'menu',
      axis: 'y', // dragging up and down moves through the items
      stepPx: 14,
      // Touch: tap an item to choose it. A tap beside the menu closes it, as C does.
      tap(px, py) {
        const { x, y, w, h } = place();
        if (px < x - 3 || px > x + w + 3 || py < y - 3 || py > y + h + 3) return (scene.press('C'), true);
        at = clamp(Math.floor((py - y - 4) / 14), 0, items.length - 1);
        scene.press('B');
        return true;
      },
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
        if (b === 'A') scene.turn(1);
        else if (b === 'B') {
          const it = items[at];
          if (it[2] && it[2].off) return (snd.no(), tell(it[2].off));
          snd.ok();
          if (!o.keep) pop(scene);
          it[1]();
        } else {
          snd.back();
          pop(scene);
        }
      },
      turn(d) {
        at = (at + d + items.length) % items.length;
        snd.key();
        tell(items[at][0]);
      },
      describe: () => 'Menu: ' + items[at][0] + '. A next, B choose, C back.',
    };
    push(scene);
    tell(scene.describe());
    return scene;
  }
  // rows: { label, right, icon(), frame, off }  o: { title, right(), onPick(row, i, scene), foot(row), empty }
  // Shorten a label that would run into the number beside it.
  function fitLabel(str, width) {
    if (txtW(str) <= width) return str;
    let cut = String(str);
    while (cut.length > 1 && txtW(cut + '..') > width) cut = cut.slice(0, -1);
    return cut.trimEnd() + '..';
  }
  function list(rows, o) {
    let at = 0,
      first = 0;
    const SHOW = 5;
    const scene = {
      kind: 'full',
      axis: 'y',
      stepPx: 16,
      // Touch: tap a row to light it up, and tap it again (or the line under the list) to choose it.
      // A tap on the title goes back.
      tap(x, y) {
        if (y < 16) return (scene.press('C'), true);
        const i = first + Math.floor((y - 20) / 16);
        if (y >= 20 && y < 20 + SHOW * 16 && i < rows.length) {
          if (i === at) scene.press('B');
          else scene.turn(i - at);
        } else if (y >= 104 && rows[at] && o.foot && o.foot(rows[at])) scene.press('B');
        return true;
      },
      draw(c) {
        put(c, 'menubg', 0, 0, 0);
        put(c, 'menubg', 0, 128, 0);
        c.fillStyle = NAVY;
        c.fillRect(0, 0, W, 16);
        txt(c, o.title, 5, 0, WHITE);
        if (o.right) txt(c, o.right(), W - 4, 0, GOLD, { align: 'right' });
        box(c, 2, 17, W - 4, SHOW * 16 + 6);
        if (!rows.length) txt(c, o.empty || 'Nothing here yet', W / 2, 50, '#6a6f9a', { align: 'center' });
        for (let i = first; i < Math.min(rows.length, first + SHOW); i++) {
          const r = rows[i],
            y = 20 + (i - first) * 16;
          if (i === at) bar(c, 5, y, W - 10, 16);
          let x = 8;
          const s = r.icon ? r.icon() : null;
          if (s && s.src) {
            const k = Math.max(s.w, s.h) > 16 ? 16 / Math.max(s.w, s.h) : 1,
              f = clamp(r.frame || 0, 0, s.n - 1);
            c.drawImage(
              s.src,
              (f % s.cols) * s.w,
              Math.floor(f / s.cols) * s.h,
              s.w,
              s.h,
              x + Math.round((16 - s.w * k) / 2),
              y + Math.round((16 - s.h * k) / 2),
              Math.round(s.w * k),
              Math.round(s.h * k),
            );
            x += 18;
          }
          const rw = r.right !== undefined && r.right !== '' ? txtW(String(r.right)) + 5 : 0;
          txt(c, fitLabel(r.label, W - 8 - x - rw), x, y, r.off ? '#8a8fb8' : NAVY);
          if (rw) txt(c, String(r.right), W - 8, y, r.off ? '#8a8fb8' : PINK, { align: 'right' });
        }
        if (first > 0) put(c, 'arrows', 0, W / 2 - 8, 10);
        if (first + SHOW < rows.length) put(c, 'arrows', 1, W / 2 - 8, 15 + SHOW * 16);
        const foot = rows[at] && o.foot ? o.foot(rows[at]) : '';
        if (foot) {
          box(c, 2, 104, W - 4, 22, 'box24');
          txt(c, foot, W / 2, 107, NAVY, { align: 'center' });
        }
      },
      press(b) {
        if (b === 'A') scene.turn(1);
        else if (b === 'B') {
          const r = rows[at];
          if (!r) return;
          if (r.off) return (snd.no(), tell(r.off));
          snd.ok();
          o.onPick(r, at, scene);
        } else {
          snd.back();
          pop(scene);
        }
      },
      turn(d) {
        if (!rows.length) return;
        at = (at + d + rows.length) % rows.length;
        first = clamp(first, Math.max(0, at - SHOW + 1), at);
        snd.key();
        tell(rows[at].label + (rows[at].right ? ', ' + rows[at].right : ''));
      },
      set(next) {
        rows = next;
        at = clamp(at, 0, Math.max(0, rows.length - 1));
        first = clamp(first, 0, Math.max(0, rows.length - SHOW));
      },
      describe: () => o.title + '. ' + (rows[at] ? rows[at].label : o.empty || 'Empty') + '. A next, B choose, C back.',
    };
    push(scene);
    tell(scene.describe());
    return scene;
  }
  function message(str, then) {
    const lines = A.wrapText(FW, str, W - 26);
    let page = 0;
    const pages = Math.ceil(lines.length / 3);
    const scene = {
      kind: 'message',
      draw(c) {
        box(c, 1, 74, W - 2, 53, 'box48');
        lines.slice(page * 3, page * 3 + 3).forEach((ln, i) => txt(c, ln, 10, 79 + i * 14));
        if (page < pages - 1 && (motion.matches || tick2() % 2)) put(c, 'tri', 0, W - 20, 112);
      },
      press() {
        snd.key();
        if (++page >= pages) {
          pop(scene);
          if (then) then();
        } else tell(lines.slice(page * 3, page * 3 + 3).join(' '));
      },
      describe: () => lines.slice(page * 3, page * 3 + 3).join(' ') + ' Press B.',
    };
    push(scene);
    tell(lines.slice(0, 3).join(' '));
  }
  // A full-screen picture that any button closes.
  function panel(draw, describeText, next) {
    const scene = {
      kind: 'full',
      draw,
      press(b) {
        snd.back();
        pop(scene);
        if (next && b !== 'C') next();
      },
      describe: () => describeText() + ' Press B.',
    };
    push(scene);
    tell(scene.describe());
  }
  const earn = (n) => {
    L.gp += n;
    T.save();
  };

  /* ---------- The room ---------- */
  const doc = { x: 80, tx: 80, dir: 1, wait: 1 };
  function drawRoom(c) {
    room(c);
    const s = spr('l_coat'),
      moving = !motion.matches && Math.abs(doc.tx - doc.x) > 1;
    A.draw(c, s, moving ? 1 + (Math.floor(time * 6) % 2) : tick2() % 6 === 0 ? 3 : 0, Math.round(doc.x) - 16, 86, doc.dir > 0);
    // A Garden Tama invited in keeps the researcher company.
    const guest = L.garden[0];
    if (guest) tama(c, guest.id, { b: tick2() % 2, e: 0, m: 1 }, 118, 80, { small: true });
    box(c, 2, 2, txtW('Lv.' + L.level) + 14, 20, 'box24');
    txt(c, 'Lv.' + L.level, 8, 4, NAVY);
    const gw = txtW(L.gp + 'G') + 14;
    box(c, W - gw - 2, 2, gw, 20, 'box24');
    txt(c, L.gp + 'G', W - 9, 4, PINK, { align: 'right' });
  }
  function roomUpdate(dt) {
    if (motion.matches) return;
    if (Math.abs(doc.tx - doc.x) < 1) {
      if ((doc.wait -= dt) <= 0) {
        doc.tx = rnd(24, 104);
        doc.wait = rnd(1.5, 5);
      }
    } else {
      doc.dir = doc.tx > doc.x ? 1 : -1;
      doc.x += doc.dir * 16 * dt;
    }
  }
  const mainMenu = () =>
    menu([
      ['Fieldwork', fieldwork],
      ['Part-Time Job', job],
      ['Garden', garden],
      ['Craft Room', craftRoom],
      ['Laboratory', laboratory],
      ['Computer', computer],
      ['Connection', connection],
    ]);

  /* ---------- Fieldwork: Egg Hunt, then a Tama Search with three foods ---------- */
  const fieldFoods = (fid) =>
    FOOD_CELLS[fid].flatMap((cell, i) => cell.items.filter((it) => it.hunt).map((it) => ({ key: String(it.id), name: it.name, cell: i, points: it.points || 1 })));
  const haveFor = (fid) => fieldFoods(fid).reduce((n, f) => n + (L.basket[f.key] || 0), 0);
  function fieldwork() {
    panel(
      (c) => {
        put(c, 'l_path', 0, 0, 0);
        if (spr('l_path').lite) {
          // The fieldwork trail: hunt for eggs, pack food, then look for a Tama.
          const icons = ['egg', 'bag', 'star'];
          for (let k = 0; k < 3; k++) {
            const x = 17 + k * 51;
            box(c, x, 70, 24, 25, 'box24');
            A.draw(c, A.liteIcon(icons[k], 16, 16, 1), 0, x + 4, 74);
            if (k < 2) {
              c.fillStyle = '#2c5361';
              c.fillRect(x + 28, 81, 18, 2);
              c.fillRect(x + 40, 79, 3, 6);
            }
          }
        }
        box(c, 2, 2, W - 4, 20, 'box24');
        txt(c, 'Fieldwork', W / 2, 4, NAVY, { align: 'center' });
      },
      () => 'Fieldwork: an Egg Hunt for ingredients, then a Tama Search.',
      () =>
        menu([
          ['Egg Hunt', () => fieldPick('Egg Hunt', eggHunt)],
          ['Tama Search', () => fieldPick('Tama Search', chooseFoods)],
        ]),
    );
  }
  function fieldPick(title, then) {
    LAB_SEARCH_FIELDS.forEach(fieldPic); // start fetching the field pictures now, so the hunt opens on one
    const rows = LAB_SEARCH_FIELDS.map((fid, i) => {
      const open = L.level >= FIELD_LV[fid];
      return {
        fid,
        label: HABITATS[fid].short,
        right: open ? '' : 'Lv' + FIELD_LV[fid],
        off: open ? '' : 'Opens at researcher level ' + FIELD_LV[fid] + '.',
        icon: () => spr('l_fball'),
        frame: i < 7 ? i : 8,
      };
    });
    list(rows, { title, foot: (r) => haveFor(r.fid) + ' foods in the basket', onPick: (r) => then(r.fid) });
  }
  // Egg Hunt at the well: copy each call (A, B, or both together) to keep the Shirotamas dancing. Each good step is an egg.
  function eggHunt(fid) {
    const N = 9,
      pic = fieldPic(fid);
    let i = 0,
      got = 0,
      need = pick(['A', 'B', 'AB']),
      t0 = time,
      a = false,
      b = false,
      firstAt = 0,
      flash = '',
      flashAt = -9;
    const judge = () => {
      const ok = a === need.includes('A') && b === need.includes('B');
      if (ok) (got++, snd.good());
      else snd.no();
      flash = ok ? 'ok' : 'no';
      flashAt = time;
      a = b = false;
      firstAt = 0;
      t0 = time;
      need = pick(['A', 'B', 'AB']);
      if (++i >= N) finish();
    };
    const finish = () => {
      pop(scene);
      const pool = fieldFoods(fid),
        found = [];
      for (let k = 0; k < Math.max(1, got); k++) {
        const f = pick(pool);
        found.push(f);
        L.basket[f.key] = (L.basket[f.key] || 0) + 1;
      }
      T.save();
      panel(
        (c) => {
          put(c, 'menubg', 0, 0, 0);
          put(c, 'menubg', 0, 128, 0);
          box(c, 4, 4, W - 8, 120, 'box104');
          txt(c, found.length + (found.length === 1 ? ' egg' : ' eggs') + (got === N ? ' · Perfect!' : ''), W / 2, 8, NAVY, { align: 'center' });
          found.forEach((f, k) => {
            const s = A.food(FW, f.key),
              x = 16 + (k % 5) * 27,
              y = 30 + Math.floor(k / 5) * 34;
            if (s.src) c.drawImage(s.src, 0, 0, s.w, s.h, x, y, 24, 24);
          });
          txt(c, 'Into the basket', W / 2, 102, PINK, { align: 'center' });
        },
        () => 'Egg Hunt in ' + HABITATS[fid].name + ': ' + found.map((f) => f.name).join(', ') + '.',
      );
    };
    const scene = {
      kind: 'full',
      busy: true,
      pad: 'lr', // the left of the screen is A, the right is B; two fingers for both
      update() {
        const limit = Math.max(0.9, 1.6 - i * 0.07);
        if ((firstAt && time - firstAt > 0.22) || time - t0 > limit) judge();
      },
      draw(c) {
        A.draw(c, pic, 0, 0, -40);
        if (pic.lite) A.live.ambient(c, fid, motion.matches ? 0 : time, { view: 'tama', layer: 'back', hz: 44, tod: 0, w: W });
        const beat = motion.matches ? 0 : Math.floor(time * 4),
          hop = beat % 2;
        for (let k = 0; k < 3; k++)
          A.draw(c, spr('hunter'), (beat + k) % 3, 14 + k * 46, 58 - (!motion.matches && flash === 'ok' && time - flashAt < 0.3 ? 4 : hop && k === i % 3 ? 2 : 0));
        if (pic.lite && flash && time - flashAt < 0.42) {
          // Beside the sign, so the result of the last tap never covers the new call.
          const feedback = A.liteIcon(flash === 'ok' ? 'egg' : 'cross', 14, 14, 1);
          A.draw(c, feedback, 0, 121, 13 - (motion.matches ? 0 : Math.floor((time - flashAt) * 8)));
        }
        box(c, 46, 4, 68, 30, 'box40');
        txt(c, need === 'AB' ? 'A + B' : need, W / 2, 11, flash === 'no' && time - flashAt < 0.3 ? '#e8456b' : NAVY, { align: 'center' });
        const limit = Math.max(0.9, 1.6 - i * 0.07);
        bar(c, 52, 28, 56, 3, '#d9e0f2');
        bar(c, 52, 28, Math.round(56 * clamp(1 - (time - t0) / limit, 0, 1)), 3, '#39c6c0');
        const egg = spr('l_egg');
        box(c, 2, 104, W - 4, 22, 'box24');
        for (let k = 0; k < N; k++) {
          c.globalAlpha = k < got ? 1 : 0.25;
          if (egg.src) c.drawImage(egg.src, 0, 0, egg.w, egg.h, 9 + k * 16, 107, 16, 16);
          c.globalAlpha = 1;
        }
      },
      press(k) {
        if (k === 'A') a = true;
        else if (k === 'B') b = true;
        else return;
        if (!firstAt) firstAt = time;
        snd.key();
        if (a && b) judge();
      },
      describe: () =>
        'Egg Hunt. Press what the sign says: A, B, or A and B together' + (K.touchy ? '; or tap the left of the screen for A, the right for B.' : '.'),
    };
    push(scene);
    tell(scene.describe());
  }
  function chooseFoods(fid) {
    if (haveFor(fid) < 3) return message('A Tama Search needs three foods from ' + HABITATS[fid].name + '. Find some with an Egg Hunt there first.');
    const chosen = [];
    const rows = () =>
      fieldFoods(fid)
        .filter((f) => (L.basket[f.key] || 0) - chosen.filter((k) => k === f.key).length > 0)
        .map((f) => Object.assign({}, f, { label: f.name, right: 'x' + ((L.basket[f.key] || 0) - chosen.filter((k) => k === f.key).length), icon: () => A.food(FW, f.key) }));
    list(rows(), {
      title: 'Pick 3 foods',
      right: () => chosen.length + '/3',
      foot: (r) => FOOD_CELLS[fid][r.cell].cell + ' food',
      onPick(r, i, scene) {
        chosen.push(r.key);
        if (chosen.length < 3) return scene.set(rows());
        pop(scene);
        chosen.forEach((k) => L.basket[k]--);
        T.save();
        flight(fid, chosen);
      },
    });
  }
  // The trip: Dododo carries the researcher across the field. Hold A to rise, let go to sink, and gather the sparkles.
  function flight(fid, foods) {
    const pic = fieldPic(fid),
      TOTAL = 10;
    let y = 60,
      vy = 0,
      t0 = time,
      things = [],
      sent = 0,
      nextAt = 0.6,
      got = 0,
      caughtAt = -1,
      caughtY = 0;
    const scene = {
      kind: 'full',
      busy: true,
      pad: 'A', // a finger anywhere on the screen holds A
      update(dt) {
        const el = time - t0;
        vy = clamp(vy + (held.A ? -170 : 120) * dt, -76, 76);
        y = clamp(y + vy * dt, 26, 100);
        if (el > nextAt && sent < TOTAL) {
          things.push({ x: W + 10, y: rnd(26, 100) });
          sent++;
          nextAt = el + 0.95;
        }
        for (const o of things) {
          o.x -= 70 * dt;
          if (!o.gone && Math.abs(o.x - 44) < 16 && Math.abs(o.y - y) < 17) {
            o.gone = true;
            got++;
            caughtAt = time;
            caughtY = o.y;
            snd.coin();
          }
        }
        things = things.filter((o) => !o.gone && o.x > -20);
        if (sent >= TOTAL && !things.length) {
          pop(scene);
          meet(fid, foods, got);
        }
      },
      draw(c) {
        const el = time - t0;
        A.draw(c, pic, 0, 0, -Math.round(32 + (motion.matches ? 0 : Math.sin(el / 3) * 24)));
        if (!motion.matches) for (let k = 0; k < 3; k++) put(c, 'cloud', 0, ((k * 90 - el * 30) % 260) + 180 - 64 * (k % 2), 8 + k * 34);
        for (const o of things) put(c, 'e_sparkle', motion.matches ? 0 : Math.floor(time * 8) % 4, o.x - 8, o.y - 8);
        const d = spr('l_dodo');
        if (d.src) c.drawImage(d.src, (motion.matches ? 0 : Math.floor(time * 6) % 2) * d.w, 0, d.w, d.h, 12, Math.round(y) - 32, 64, 64);
        const age = time - caughtAt;
        if (pic.lite && age < 0.38)
          label(c, '+1', 77, Math.round(caughtY - 10 - (motion.matches ? 0 : age * 16)), { color: GOLD });
        box(c, 2, 2, 44, 20, 'box24');
        txt(c, got + '/' + TOTAL, 24, 4, NAVY, { align: 'center' });
        if (el < 2.5) label(c, K.touchy ? 'Hold the screen to rise' : 'Hold A to rise', W / 2, 108, { align: 'center', color: GOLD });
      },
      press() {},
      describe: () => 'Tama Search. Hold A' + (K.touchy ? ', or the screen,' : '') + ' to rise and let go to sink. Gather the sparkles.',
    };
    push(scene);
    tell(scene.describe());
  }
  // Who turns up: the foods decide the row of the guide's Tama Search table; the trip score picks within it.
  function meet(fid, foods, score) {
    const cells = [0, 0, 0];
    for (const k of foods) {
      const f = fieldFoods(fid).find((x) => x.key === k);
      if (f) cells[f.cell] += f.points;
    }
    const best = Math.max(...cells),
      lead = cells.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0),
      b = ATLAS.fields[fid].branches[best > 0 && lead.length === 1 ? lead[0] : 3],
      extras = LAB_SEARCH_EXTRAS[b.id] || [];
    let id;
    if (LAB_SEARCH_RARE[fid] && Math.random() < 0.03 + score * 0.006) id = LAB_SEARCH_RARE[fid];
    else if (extras.length && score >= 7 && Math.random() < 0.5) id = pick(extras);
    else id = b.adults[score >= 8 ? 0 : score >= 5 ? 1 : score >= 3 ? 2 : 3];
    const isNew = !L.log.includes(id);
    if (isNew) L.log.push(id);
    L.searches++;
    L.garden.unshift({ id });
    const left = L.garden.length > 6 ? L.garden.pop() : null;
    const before = L.level;
    L.level = levelOf(L.log.length);
    T.save();
    const t0 = time;
    let rang = false;
    const scene = {
      kind: 'full',
      busy: true,
      draw(c) {
        const el = time - t0;
        A.draw(c, fieldPic(fid), 0, 0, -56);
        if (el < 2.2) A.draw(c, spr('l_eggcrack'), Math.min(2, Math.floor(el / 0.75)), 48, 36 + (motion.matches ? 0 : Math.floor(el * 10) % 2));
        else {
          if (!rang) ((rang = true), snd.evolve());
          tama(c, id, { b: tick2() % 2 ? 3 : 10, e: 2, m: 1 }, 48, 26);
          box(c, 4, 94, W - 8, 30, 'box40');
          txt(c, fitLabel(charName(id), W - 16), W / 2, 96, NAVY, { align: 'center' });
          txt(c, isNew ? 'New in the Lab Log!' : 'Welcome back', W / 2, 109, PINK, { align: 'center' });
          if (isNew && !spr('new').lite) put(c, 'new', 0, 100, 22);
        }
      },
      press() {
        if (time - t0 < 2.6) return;
        pop(scene);
        const more = [];
        if (L.level > before)
          more.push('Researcher level ' + L.level + '!' + (LAB_SEARCH_FIELDS.some((f) => FIELD_LV[f] === L.level) ? ' A new field is open for fieldwork.' : ''));
        if (left) more.push(charName(left.id) + ' has gone home to make room in the Garden.');
        if (more.length) message(more.join(' '));
      },
      describe: () => 'You met ' + charName(id) + (isNew ? ', new in the Lab Log' : '') + '. It moves into the Garden. Press B.',
    };
    push(scene);
    tell('An egg! ' + scene.describe());
  }

  /* ---------- Garden ---------- */
  const walkers = [];
  function settle() {
    walkers.length = 0;
    L.garden.forEach((t, i) => walkers.push({ t, x: 20 + i * 24, y: 84 + (i % 3) * 12, tx: 20 + i * 24, ty: 84 + (i % 3) * 12, dir: 1, wait: i * 0.7 }));
  }
  function garden() {
    settle();
    const scene = {
      kind: 'full',
      update(dt) {
        if (motion.matches) return;
        for (const w of walkers) {
          const dx = w.tx - w.x,
            dy = w.ty - w.y,
            d = Math.hypot(dx, dy);
          if (d < 2) {
            if ((w.wait -= dt) <= 0) ((w.tx = rnd(14, 146)), (w.ty = rnd(82, 118)), (w.wait = rnd(1, 5)));
          } else {
            w.x += (dx / d) * 11 * dt;
            w.y += (dy / d) * 11 * dt;
            if (Math.abs(dx) > 1) w.dir = dx > 0 ? 1 : -1;
          }
        }
      },
      draw(c) {
        put(c, 'l_garden', 0, 0, 0);
        // guide graphics: clouds drift and butterflies flit over the Garden (sim-art.js, live.ambient)
        const own = spr('l_garden').lite,
          life = (layer) => A.live.ambient(c, 'land', motion.matches ? 0 : time, { view: 'tama', layer, hz: 47, tod: 0, w: W });
        if (own) life('back');
        walkers
          .slice()
          .sort((p, q) => p.y - q.y)
          .forEach((w) => {
            if (own) {
              c.fillStyle = 'rgba(28,52,59,.24)';
              c.fillRect(Math.round(w.x) - 7, Math.round(w.y), 14, 2);
              c.fillRect(Math.round(w.x) - 4, Math.round(w.y) + 2, 8, 1);
            }
            tama(c, w.t.id, { b: Math.abs(w.tx - w.x) > 2 ? tick2() % 2 : 0, e: 0, m: 1 }, w.x - 16, w.y - 30, { small: true, flip: w.dir > 0 });
            if (w.t.wear) drawWear(c, w.t.wear, w.x - 16, w.y - 44);
          });
        if (own) life('front');
        const head = 'Garden ' + L.garden.length + '/6';
        box(c, 2, 2, txtW(head) + 12, 20, 'box24');
        txt(c, head, 7, 4, NAVY);
        if (!L.garden.length) {
          label(c, 'Go on a Tama Search', W / 2, 60, { align: 'center' });
          label(c, 'to fill the Garden', W / 2, 75, { align: 'center' });
        }
      },
      press(b) {
        if (b === 'C') return (snd.back(), pop(scene));
        if (!L.garden.length) return snd.no();
        snd.key();
        list(
          L.garden.map((t) => ({ t, label: charName(t.id) })),
          {
            title: 'Garden',
            foot: () => 'B: choose',
            onPick(r, i, sc) {
              menu([
                ['Pet', () => (pop(sc), petGame(r.t))],
                ['Dress up', () => (pop(sc), dressUp(r.t))],
                ['Send home', () => (pop(sc), (L.garden = L.garden.filter((x) => x !== r.t)), T.save(), settle(), tell(charName(r.t.id) + ' went home.'))],
              ]);
            },
          },
        );
      },
      describe: () =>
        'The Garden. ' +
        (L.garden.length ? L.garden.map((t) => charName(t.id)).join(', ') + '. Press A to choose one.' : 'Empty: a Tama Search brings a Tama here.') +
        ' C goes back.',
    };
    push(scene);
    tell(scene.describe());
  }
  // Workshop silhouettes drawn for the guide. k is the edge, p the spray colour, w a glint and n the hardware.
  // The same item appears on the workbench, in the Garden and after it is sent to a shell.
  const craftPatterns = {
    Fountain: ['...w.w...', '..w.p.w..', '.w.wp.ww.', '....p....', '.kpppppk.', '..kpppk..', '....n....', '..kpppk..'],
    'Swing pole': ['.kkkkkkk.', '.n..n..n.', '.n..n..n.', '.n.ppp.n.', '.n.kpk.n.', '.n.....n.', 'knk...knk'],
    'Balloon ride': ['..kpppk..', '.kpwpppk.', '.kpppppk.', '..kpppk..', '...knk...', '...n.n...', '...ppp...', '...kpk...'],
    Slide: ['..kpp....', '..nnpk...', '..n.npk..', '..nn.npk.', '..n...npk', '..nn...pk', '.knk...kk'],
    'Teacup ride': ['..ww...w.', 'kppppp.kk', 'kpppppknk', '.kppppkk.', '..kppk...', '...nn....', '.kpppppk.'],
    'Ferris wheel': ['...ppp...', '.pn.n.np.', '.n.n.n.n.', 'pnnnknnnp', '.n.n.n.n.', '.pn.n.np.', '...npn...', '..kn.nk..', '.kkkkkkk.'],
    'Astronaut doll': ['..kpppk..', '.kpwwwpk.', '.kwnnnwk.', '..kwwwk..', 'kpppwpppk', 'k..ppp..k', '..kpkpk..', '..kk.kk..'],
    Panda: ['.kk...kk.', 'kwwpppwwk', 'kwkpwpkwk', 'kwwwkwwwk', '.kwwwwwk.', '..kpppk..', '.kkwpwkk.', '..kk.kk..'],
    Waterfall: ['.knnnnnk.', '.npwppwn.', '.npwppwn.', '.npwppwn.', '.npwppwn.', '.nppwpwn.', 'kppwwwppk', '.kpppppk.'],
    'Swing set': ['.kkkkkkk.', '.n.p.p.n.', '.n.p.p.n.', '.n.p.p.n.', '.n.kpk.n.', 'nn.....nn', 'kk.....kk'],
    Bonnet: ['..kpppk..', '.kpwpppk.', 'kpwpppppk', 'kpppppppk', '.kwpppwk.', '..n...n..', '...n.n...'],
    'Knit hat': ['...kkk...', '...ppp...', '..kpppk..', '.kpwpwpk.', '.kpppppk.', 'kwwpwpwwk', 'kpppppppk'],
    'Hair bow': ['kk.....kk', 'kpkk.kkpk', 'kpppkpppk', '.kpppppk.', 'kpppkpppk', 'kpkk.kkpk', 'kk.....kk'],
    Wig: ['..kpppk..', '.kpwpppk.', 'kpwpppwpk', 'kpppkpppk', 'kpkk.kkpk', 'kpk...kpk', '.k.....k.'],
    Glasses: ['.........', 'kppp.pppk', 'kpwpkpwpk', 'kp.p.p.pk', '.ppp.ppp.', '.........'],
    Beard: ['.kp...pk.', 'kppk.kppk', 'kpppppppk', '.kpwpppk.', '..kpppk..', '...kpk...', '....k....'],
    'Flower pin': ['...kpk...', '.pkpppkp.', 'kpppppppk', '.kpwwwpk.', 'kppwpwppk', '.pkpppkp.', '...kpk...', '....nn...'],
    Ribbon: ['.kk...kk.', 'kppk.kppk', 'kpppkpppk', '.kpppppk.', '..kp.pk..', '..pk.kp..', '.pk...kp.'],
    Charm: ['...nnn...', '..n...n..', '...nnn...', '....k....', '..kpppk..', '.kpwpppk.', '..kpppk..', '...kpk...', '....k....'],
    'Swirl hat': ['....kk...', '...kppk..', '..kppwk..', '..kwwwpk.', '.kpppppk.', '.kpwwwppk', 'kpppppppk'],
  };
  const craftArt = new Map();
  function craftPicture(pack, id, pal) {
    return A.byId(FW, id, 64, 64, 1, () => {
      const key = pack + ':' + id + ':' + pal;
      if (craftArt.has(key)) return craftArt.get(key);
      const catalog = SIM_DATA.fw.mylab.craft.find((item) => item[1] === pack && item[2] === id);
      const rows = catalog && craftPatterns[catalog[0]];
      if (!rows) return A.liteIcon('gift', 64, 64, 1);
      const m = A.mk(64, 64), inks = { k: '#33445b', p: PAINT[pal] || PAINT[0], w: '#fff4ce', n: '#94a3ab' };
      const dx = (64 - rows[0].length * 6) / 2, dy = (64 - rows.length * 6) / 2;
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (!inks[row[x]]) continue;
          m.c.fillStyle = inks[row[x]];
          m.c.fillRect(dx + x * 6, dy + y * 6, 6, 6);
        }
      });
      const art = { src: m.cv, w: 64, h: 64, n: 1, cols: 1, lite: true };
      craftArt.set(key, art);
      return art;
    }, pal, pack);
  }
  function craftSprite(key) {
    const [, pack, id, pal] = key.split(':');
    return craftPicture(pack, Number(id), Number(pal));
  }
  const drawWear = (c, key, x, y) => {
    const s = craftSprite(key);
    if (s.src) c.drawImage(s.src, 0, 0, 64, 64, x, y, 32, 32);
  };
  // Pet: stroke one way with B, back with A, and keep going.
  function petGame(t) {
    let strokes = 0,
      lastKey = '',
      t0 = time,
      done = 0,
      prize = 0;
    const NEED = 8;
    const scene = {
      kind: 'full',
      busy: true,
      pad: 'rub', // stroke the screen from side to side
      draw(c) {
        room(c);
        tama(c, t.id, done ? { b: 3, e: 11, m: 1 } : { b: strokes % 2 ? 16 : 0, e: strokes ? 1 : 0, m: 1 }, 48, 30);
        if (!done) {
          put(c, 'e_heart', 0, 60 + (strokes % 2 ? 24 : 0), 22);
          label(c, K.touchy ? 'Stroke it! or B A B A' : 'B  A  B  A…', W / 2, 106, { align: 'center', color: GOLD });
          bar(c, 40, 120, 80, 3, WHITE);
          bar(c, 40, 120, Math.round((80 * strokes) / NEED), 3, '#ff7d9a');
        } else {
          put(c, 'e_heartbig', tick2() % 2, 104, 18);
          box(c, 4, 98, W - 8, 26, 'box40');
          txt(c, prize >= 200 ? 'A Treasure! +' + prize + 'G' : 'So happy! +' + prize + 'G', W / 2, 103, NAVY, { align: 'center' });
        }
      },
      press(b) {
        if (done) return time - done > 0.8 ? pop(scene) : 0;
        if (b === 'C') return pop(scene);
        if (b === lastKey) return;
        lastKey = b;
        strokes++;
        snd.step(strokes);
        if (strokes >= NEED) {
          done = time;
          // Playing with a Garden Tama can earn a Treasure (guide). How often is this simulator's guess.
          prize = Math.random() < 0.3 ? 200 + irnd(4) * 100 : 20;
          earn(prize);
          snd.good();
          tell(charName(t.id) + ' is happy. Plus ' + prize + ' Gotchi Points.');
        }
      },
      describe: () => 'Petting ' + charName(t.id) + '. Press B, then A, and keep taking turns' + (K.touchy ? ', or stroke the screen from side to side.' : '.'),
    };
    push(scene);
    tell(scene.describe());
    return t0;
  }
  function dressUp(t) {
    const wear = L.items.filter((it) => it.kind === 'wear');
    if (!wear.length) return message('No accessories yet. Make one in the Craft Room.');
    list([{ label: 'Nothing', key: '' }, ...wear.map((it) => ({ label: it.name, key: it.key, icon: () => craftSprite(it.key) }))], {
      title: 'Dress up',
      onPick(r, i, sc) {
        t.wear = r.key;
        T.save();
        pop(sc);
        tell(charName(t.id) + (r.key ? ' is wearing the ' + r.label + '.' : ' took it off.'));
      },
    });
  }

  /* ---------- Craft Room ---------- */
  function craftRoom() {
    panel(
      (c) => {
        put(c, 'l_craft', 0, 0, 0);
        box(c, 2, 2, W - 4, 20, 'box24');
        txt(c, 'Craft Room', W / 2, 4, NAVY, { align: 'center' });
      },
      () => 'The Craft Room: make a toy or an accessory, and spray it any of ten colours.',
      () =>
        menu([
          ['Make a toy', () => craftList('toy')],
          ['Make an accessory', () => craftList('wear')],
          ['My items', myItems],
        ]),
    );
  }
  function craftList(kind) {
    const price = kind === 'toy' ? 300 : 150;
    const rows = SIM_DATA.fw.mylab.craft
      .filter((r) => r[3] === kind)
      .map(([name, pack, id]) => ({
        label: name,
        right: price + 'G',
        pack,
        id,
        off: L.gp < price ? 'Not enough Gotchi Points. A part-time job pays well.' : '',
        icon: () => craftPicture(pack, id, 0),
      }));
    list(rows, { title: kind === 'toy' ? 'Toys' : 'Accessories', right: () => L.gp + 'G', foot: () => 'B: choose a colour', onPick: (r) => sprayPick(r, kind, price) });
  }
  function sprayPick(r, kind, price) {
    let pal = 1;
    const scene = {
      kind: 'full',
      axis: 'x', // slide the colours sideways
      stepPx: 30,
      // Touch: the arrows and the spray can change the colour; the thing itself, or the price, makes it.
      tap(x, y) {
        if (y < 24) return true;
        if (y >= 86 && y < 98) {
          const choice = Math.floor((x - 25) / 11);
          if (choice >= 0 && choice < PAINT.length) scene.turn(choice - pal);
        } else if (y >= 98) scene.press('B');
        else if (x >= 56 && x < 80) scene.turn(-1);
        else if (x >= 136 || x < 56) scene.turn(1);
        else scene.press('B');
        return true;
      },
      draw(c) {
        put(c, 'l_craft', 0, 0, 0);
        c.fillStyle = 'rgba(255,255,255,.72)';
        c.fillRect(0, 0, W, H);
        const cans = SIM_DATA.fw.mylab.spray;
        A.draw(
          c,
          A.byId(FW, cans[pal], 64, 64, 1, () => A.liteIcon('bottle', 64, 64, 1, { p: PAINT[pal], c: PAINT[pal] })),
          0,
          6,
          26 + (tick2() % 2),
        );
        A.draw(
          c,
          craftPicture(r.pack, r.id, pal),
          0,
          80,
          22,
        );
        put(c, 'arrows', 2, 66, 50);
        put(c, 'arrows', 3, 144, 50);
        for (let i = 0; i < PAINT.length; i++) {
          const x = 26 + i * 11;
          c.fillStyle = i === pal ? NAVY : '#788896';
          c.fillRect(x, 88, 9, 7);
          c.fillStyle = PAINT[i];
          c.fillRect(x + 1, 89, 7, 5);
          if (i === pal) {
            c.fillStyle = NAVY;
            c.fillRect(x + 2, 96, 5, 1);
          }
        }
        box(c, 2, 2, W - 4, 20, 'box24');
        txt(c, r.label, W / 2, 4, NAVY, { align: 'center' });
        box(c, 2, 98, W - 4, 28, 'box40');
        txt(c, SPRAYS[pal] + ' · ' + price + 'G', W / 2, 104, NAVY, { align: 'center' });
      },
      press(b) {
        if (b === 'A') return scene.turn(1);
        if (b === 'C') return (snd.back(), pop(scene));
        if (L.gp < price) return snd.no();
        L.gp -= price;
        const name = SPRAYS[pal] + ' ' + r.label;
        // key: lab : pack : sprite : colour : name : t (toy) or w (accessory)
        L.items.push({ key: ['lab', r.pack, r.id, pal, name, kind === 'toy' ? 't' : 'w'].join(':'), name, kind });
        T.save();
        snd.good();
        pop(scene);
        message('Made a ' + name + '! ' + (kind === 'toy' ? 'Send it to a Paradise shell from Connection.' : 'A Garden Tama can wear it: Garden, Dress up.'));
      },
      turn(d) {
        pal = (pal + d + 10) % 10;
        snd.key();
        tell(SPRAYS[pal]);
      },
      describe: () => r.label + ' in ' + SPRAYS[pal] + ', ' + price + ' Gotchi Points. A changes the colour, B makes it, C goes back.',
    };
    push(scene);
    tell(scene.describe());
  }
  function myItems() {
    list(
      L.items.map((it) => ({ label: it.name, right: it.kind === 'toy' ? 'toy' : 'wear', icon: () => craftSprite(it.key) })),
      { title: 'My items', empty: 'Nothing made yet', onPick: () => {} },
    );
  }

  /* ---------- Laboratory: the researcher card and the Lab Log ---------- */
  const allTamas = () => {
    const ids = [];
    for (const fid of LAB_SEARCH_FIELDS) {
      for (const row of labSearchRows(fid)) for (const id of row.ids) if (!ids.includes(id)) ids.push(id);
      if (LAB_SEARCH_RARE[fid]) ids.push(LAB_SEARCH_RARE[fid]);
    }
    return ids;
  };
  function laboratory() {
    menu([
      ['Researcher card', card],
      ['Lab Log', labLog],
    ]);
  }
  function card() {
    const next = LEVEL_AT[L.level],
      found = L.log.length + (L.log.length === 1 ? ' Tama found' : ' Tamas found');
    panel(
      (c) => {
        put(c, 'l_bg0', 0, 0, 0);
        const cardArt = spr('l_card');
        A.draw(c, cardArt, L.level - 1, 0, 0);
        txt(c, found, 84, 42, NAVY, { align: 'center' });
        if (cardArt.lite) {
          txt(c, 'Researcher Lv.' + L.level, W / 2, 17, NAVY, { align: 'center' });
          const previous = LEVEL_AT[L.level - 1];
          const progress = next ? (L.log.length - previous) / (next - previous) : 1;
          bar(c, 29, 69, 102, 8, '#59647c');
          bar(c, 31, 71, 98, 4, '#e0e6eb');
          bar(c, 31, 71, Math.round(98 * progress), 4, '#37b39f');
          txt(c, next ? (next - L.log.length) + ' to Lv.' + (L.level + 1) : 'Top level', W / 2, 79, NAVY, { align: 'center' });
        }
      },
      () =>
        'Researcher level ' +
        L.level +
        '. ' +
        found +
        (next ? ', ' + (next - L.log.length) + ' more for the next level' : '') +
        '. ' +
        L.gp +
        ' Gotchi Points.',
    );
  }
  function labLog() {
    const ids = allTamas();
    list(
      ids.map((id) => ({ id, label: L.log.includes(id) ? charName(id) : '? ? ?', right: L.log.includes(id) ? '●' : '', off: L.log.includes(id) ? '' : 'Not found yet.' })),
      {
        title: 'Lab Log',
        right: () => L.log.length + '/' + ids.length,
        foot: (r) => (L.log.includes(r.id) ? (LAB_EXCLUSIVES.has(r.id) ? 'My Lab exclusive' : 'B: look closer') : 'Not found yet'),
        onPick(r) {
          panel(
            (c) => {
              put(c, 'l_note', 0, 0, 0);
              tama(c, r.id, { b: tick2() % 2, e: 0, m: 1 }, 48, 22);
              txt(c, charName(r.id), W / 2, 92, NAVY, { align: 'center' });
              const where = (LAB_SEARCH_INDEX[r.id] || [])[0];
              if (where) txt(c, HABITATS[where.field].short + (where.rare ? ' · rare' : ''), W / 2, 106, PINK, { align: 'center' });
            },
            () => charName(r.id) + '.',
          );
        },
      },
    );
  }

  /* ---------- Part-time job: Charge UFO ---------- */
  function job() {
    let charge = 0,
      lastKey = '',
      t0 = 0,
      done = 0,
      pay = 0;
    const LIMIT = 8;
    const scene = {
      kind: 'full',
      busy: true,
      // Touch: tap to start, then rub the screen from side to side.
      get pad() {
        return t0 && !done ? 'rub' : '';
      },
      update(dt) {
        if (!t0 || done) return;
        if (charge >= 100 || time - t0 > LIMIT) {
          done = time;
          pay = Math.round(40 + charge * 2.6);
          L.jobs++;
          earn(pay);
          snd.good();
          tell('Shift over. You earned ' + pay + ' Gotchi Points.');
        } else charge = Math.max(0, charge - 9 * dt);
      },
      draw(c) {
        put(c, 'l_bg1', 0, 0, 0);
        const run = spr('l_shiro'),
          step = motion.matches ? 0 : Math.floor(time * 8) % 2,
          shipY = 30 - Math.round(charge / 8) + (tick2() % 2);
        A.draw(c, run, t0 && !done ? 1 + step : 0, 24 + (t0 && !done ? step : 0), 78);
        if (spr('l_bg1').lite && charge > 0) {
          // The power cable climbs toward the ship as the player charges it.
          const dots = Math.ceil(charge / 10);
          for (let i = 0; i < dots; i++) {
            const t = (i + 1) / 11;
            c.fillStyle = i === dots - 1 ? '#fff2ac' : '#54c8d9';
            c.fillRect(59 + Math.round(44 * t), 96 - Math.round((64 - shipY / 2) * t), 3, 2);
          }
        }
        put(c, 'ufo', 0, 84, shipY);
        box(c, 6, 4, W - 12, 20, 'box24');
        bar(c, 14, 11, W - 28, 6, '#d9e0f2');
        bar(c, 14, 11, Math.round(((W - 28) * charge) / 100), 6, charge > 70 ? '#6ad24a' : '#f08a38');
        if (!t0) label(c, K.touchy ? 'Tap or B: Start' : 'B: Start', W / 2, 106, { align: 'center', color: GOLD });
        else if (!done) label(c, K.touchy ? 'Rub! or A B A B' : 'A  B  A  B…', W / 2, 106, { align: 'center', color: GOLD });
        else {
          box(c, 4, 98, W - 8, 26, 'box40');
          txt(c, 'Pay: +' + pay + 'G', W / 2, 103, NAVY, { align: 'center' });
        }
      },
      press(b) {
        if (done) return time - done > 0.8 ? pop(scene) : 0;
        if (!t0) {
          if (b === 'C') return pop(scene);
          t0 = time;
          return snd.ok();
        }
        if (b === lastKey || b === 'C') return;
        lastKey = b;
        charge = Math.min(100, charge + 5.5);
        snd.step(Math.floor(charge / 9));
      },
      describe: () =>
        'Part-time job: Charge UFO. Press B to start, then A and B in turn, as fast as you can, to fill the gauge' +
        (K.touchy ? '; or tap the screen, then rub it from side to side.' : '.'),
    };
    push(scene);
    tell(scene.describe());
  }

  /* ---------- Computer: room themes ---------- */
  function computer() {
    const rows = () =>
      ROOMS.map((name, i) => ({
        i,
        label: name,
        right: L.room === i ? 'in use' : L.rooms.includes(i) ? 'yours' : '800G',
        off: !L.rooms.includes(i) && L.gp < 800 ? 'Not enough Gotchi Points.' : '',
      }));
    list(rows(), {
      title: 'Room shop',
      right: () => L.gp + 'G',
      foot: (r) => (L.rooms.includes(r.i) ? 'B: use this room' : 'B: buy'),
      onPick(r, i, scene) {
        if (!L.rooms.includes(r.i)) {
          L.gp -= 800;
          L.rooms.push(r.i);
          snd.coin();
        }
        L.room = r.i;
        T.save();
        scene.set(rows());
        tell(r.label + ' room.');
      },
    });
  }

  /* ---------- Connection: crafted toys go to the Paradise shells, one way ---------- */
  function connection() {
    const toys = L.items.filter((it) => it.kind === 'toy');
    if (!toys.length) return message('Nothing to send yet. Make a toy in the Craft Room, then send it to a Paradise shell from here.');
    list(
      MODELS.map((m) => ({ m, label: m.name })),
      {
        title: 'Send to…',
        foot: () => 'Gifts go one way',
        onPick(r, i, sc) {
          list(
            toys.map((it) => ({ it, label: it.name, icon: () => craftSprite(it.key) })),
            {
              title: r.m.name,
              onPick(row, k, sc2) {
                T.sendGift(r.m.id, row.it);
                snd.good();
                pop(sc2);
                pop(sc);
                message('Sent the ' + row.it.name + ' to ' + r.m.name + '. Find new toys in its Lab shop. Toys you already own show the new design.');
              },
            },
          );
        },
      },
    );
  }

  /* ---------- First start ---------- */
  function boot() {
    let phase = 0;
    const scene = {
      kind: 'full',
      busy: true,
      draw(c) {
        put(c, phase ? 'l_logo' : 'l_title', 0, 0, 0);
        if (motion.matches || tick2() % 2) label(c, K.touchy ? 'Tap or press B' : 'Press B', W / 2, 108, { align: 'center', color: GOLD });
      },
      press() {
        snd.ok();
        if (phase++ === 0) return tell('Welcome to the Tamagotchi Lab. Press B.');
        L.boot = 1;
        T.save();
        pop(scene);
        message('Welcome, researcher! Press A in your room for Fieldwork, the Garden, the Craft Room and more.');
      },
      describe: () => 'My Lab Tamagotchi simulator. Press B to begin.',
    };
    push(scene);
    tell(scene.describe());
  }

  /* ---------- Loop and input ---------- */
  function describe() {
    const t = top();
    if (t && t.describe) say(t.describe());
    else if (!t && L) say('Your room. Researcher level ' + L.level + ', ' + L.gp + ' Gotchi Points.' + (K.touchy ? ' Tap the screen, or press A,' : ' Press A') + ' for the menu.');
  }
  function update(dt) {
    time += dt;
    const t = top();
    if (t && t.update) t.update(dt);
    roomUpdate(dt);
    if ((saveIn -= dt) <= 0) ((saveIn = 5), T.save());
  }
  function render() {
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#10202a';
    g.fillRect(0, 0, W, H);
    let from = -1;
    for (let i = stack.length - 1; i >= 0; i--)
      if (stack[i].kind === 'full') {
        from = i;
        break;
      }
    if (from < 0) drawRoom(g);
    for (let i = Math.max(0, from); i < stack.length; i++) stack[i].draw(g);
    present();
  }
  function present() {
    vg.imageSmoothingEnabled = false;
    vg.drawImage(buf.cv, 0, 0, view.width, view.height);
  }
  function tick(now) {
    if (!root) return;
    if (!root.isConnected) return unmount();
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    raf = requestAnimationFrame(tick);
    if (!document.hidden) {
      update(dt);
      render();
    }
  }
  function press(b) {
    if (!L) return;
    unCoach();
    const t = top();
    if (t) return t.press && t.press(b);
    if (b === 'A') return (snd.key(), mainMenu());
    if (b === 'B') return card();
    describe();
  }
  function turn(d) {
    const t = top();
    if (t && t.turn) t.turn(d);
  }
  function onKey(e) {
    if (!root || e.altKey || e.ctrlKey || e.metaKey) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.target.closest('summary, .ts-pack')) return;
    const k = e.key.toLowerCase();
    let used = true;
    if (k === 'a' || k === 'b' || k === 'c') {
      if (!e.repeat) press(k.toUpperCase());
      held[k.toUpperCase()] = true;
    } else if (k === 'enter' && !e.target.closest('button, a')) press('B');
    else if (k === 'backspace') press('C');
    else if (k === 'arrowup' || k === 'arrowleft') turn(-1);
    else if (k === 'arrowdown' || k === 'arrowright') turn(1);
    else used = false;
    if (used) e.preventDefault();
  }

  /* ---------- Touch on the screen ---------- */
  // As on the shells (sim.js): tap your room for the menu; in menus and lists tap an item, drag through it,
  // swipe right to go back; elsewhere a tap is B. The games say how fingers play them.
  const touch = simTouch.scenes({
    W,
    H,
    top,
    press,
    turn,
    held,
    buzz: () => K.buzz(),
    landed: () => unCoach(),
    world: {
      tap: () => press('A'),
    },
  });
  function unCoach() {
    const tip = root && root.querySelector('.ts-coach');
    if (!tip || tip.hidden) return;
    tip.hidden = true;
    T.store.set.tip = false;
    T.save();
  }

  /* ---------- The device inside the site's sheet ---------- */
  const keyBtn = (b, name) =>
    '<button type="button" class="ts-key" data-ts="' + b + '" aria-label="' + b + ' button: ' + name + '"><span aria-hidden="true">' + b + '</span></button>';
  function body() {
    return (
      '<div class="arc ts ts-wide" data-game="sim-lab" style="--ts-a:#fdfdfd;--ts-b:#dfe9f4;--ts-key:#ffd45c;--ts-dial:#7fd0f0;--ts-ink:#3a6fb0">' +
      '<div class="ts-device lit"><div class="ts-head"><span class="ts-name">My Lab</span></div>' +
      '<div class="ts-bezel"><canvas class="ts-screen" width="160" height="128" aria-hidden="true"></canvas>' +
      K.coachCard([
        ['Tap', 'for the menu, then tap an item'],
        ['Drag', 'up and down a list'],
        ['Swipe right', 'to go back'],
        ['In games', 'tap, hold or rub the screen'],
      ]) +
      '</div>' +
      '<div class="ts-keys">' + keyBtn('A', 'menu, or next') + keyBtn('B', 'choose') + keyBtn('C', 'back') + '</div></div>' +
      '<p class="ts-say arc-status" role="status"></p>' +
      '<div class="ts-tools">' + soundButton() + '</div>' +
      simHub.packPanel(FW) +
      more(
        'About this simulator',
        facts([
          ['search', '<b>Tama Search</b> follows the guide’s table: the field and the three foods decide who you can meet.'],
          ['gift', 'Sent toys stay in My Lab. Buy a new design in the receiving shell’s <b>Lab shop</b>. Sending another colour of an owned toy updates it.'],
          ['target', 'The screen works by touch too: <b>tap</b> it for the menu and to choose, <b>drag</b> through a list, <b>swipe right</b> to go back. In games, tap, hold or rub the screen.'],
          ['info', 'Unofficial. Researcher levels, prices, the trip score and the small games are stand-ins: nobody has published them.'],
        ]) + '<p class="muted">Keys: A, B, C · arrow keys move through lists. Saved in this browser.</p>',
      ) +
      '</div>'
    ); // prettier-ignore
  }
  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    offs.push(() => target.removeEventListener(type, fn, opts));
  }
  function fit() {
    if (!stageEl) return;
    const [wide, tall] = simHub.room(root, 300), // as in sim.js
      s = clamp(Math.min(wide / W, tall / H), 1.4, 3),
      pw = Math.floor(W * s),
      ph = Math.floor(H * s),
      dpr = Math.min(window.devicePixelRatio || 1, 3);
    stageEl.style.width = pw + 'px';
    if (view.width !== Math.round(pw * dpr)) {
      view.width = Math.round(pw * dpr);
      view.height = Math.round(ph * dpr);
      present();
    }
  }
  function mount(el) {
    unmount();
    root = el;
    view = el.querySelector('.ts-screen');
    stageEl = el.querySelector('.ts-bezel');
    sayEl = el.querySelector('.ts-say');
    vg = view.getContext('2d');
    if (!T.store.lab || T.store.lab.v !== 1) T.store.lab = fresh();
    L = T.store.lab;
    L.level = levelOf(L.log.length);
    time = 0;
    stack = [];
    // A button answers the moment it goes down; see sim.js.
    let touched = -1e9;
    const buzz = K.buzz;
    const letGo = () => {
      if (held.A || held.B || held.C) touched = performance.now();
      held.A = held.B = held.C = false;
      touch.rehold();
    };
    on(document, 'keydown', onKey);
    on(document, 'keyup', (e) => {
      const k = (e.key || '').toUpperCase();
      if (k in held) held[k] = false;
    });
    on(window, 'blur', () => {
      touch.fingers.clear();
      letGo();
    });
    on(window, 'resize', fit);
    if (window.ResizeObserver) {
      const sizeWatch = new ResizeObserver(fit);
      sizeWatch.observe(sheetBody.querySelector('.sheet-top'));
      offs.push(() => sizeWatch.disconnect());
    }
    on(el, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') K.touchy = true;
      const b = e.target.closest('.ts-key');
      if (!b || (e.pointerType === 'mouse' && e.button !== 0)) return;
      held[b.dataset.ts] = true;
      touched = performance.now();
      buzz();
      press(b.dataset.ts);
    });
    on(window, 'pagehide', () => T.save());
    on(el, 'pointerup', letGo);
    on(el, 'pointercancel', letGo);
    on(el, 'pointerleave', letGo);
    // The screen answers touch (and a mouse), as well as the buttons.
    offs.push(simTouch.attach(view, touch));
    on(el, 'click', (e) => {
      if (e.target.closest('.ts-coach')) return unCoach();
      const b = e.target.closest('[data-ts]');
      if (b && 'ABC'.includes(b.dataset.ts)) {
        if (e.detail !== 0 && performance.now() - touched < 600) return; // already answered when it went down
        buzz();
        press(b.dataset.ts);
      }
    });
    offs.push(A.onChange(() => tell(A.has(FW) ? 'Device graphics loaded.' : 'Guide graphics.')));
    fit();
    if (!L.boot) boot();
    else describe();
    // The first time on a touch screen: the card that says what touch does (shared with the shells).
    const tip = el.querySelector('.ts-coach');
    if (tip && K.touchy && T.store.set.tip !== false) tip.hidden = false;
    last = performance.now();
    render();
    raf = requestAnimationFrame(tick);
  }
  function unmount() {
    if (!root) return;
    cancelAnimationFrame(raf);
    offs.forEach((off) => off());
    offs = [];
    T.save();
    root = view = vg = stageEl = sayEl = null;
    stack = [];
    touch.fingers.clear();
    held.A = held.B = held.C = false;
    if (typeof refreshFunTiles === 'function') refreshFunTiles();
  }
  function open() {
    showSheet('My Lab simulator', body());
    mount(sheetBody.querySelector('.ts'));
  }
  document.getElementById('sheet').addEventListener('close', () => {
    if (root && (!sheet.open || !root.isConnected)) unmount();
  });

  return {
    open,
    craftSprite,
    // For tools/check-sim.py.
    debug: {
      get open() { return !!root; }, get L() { return L; }, get top() { return top(); }, get stack() { return stack; }, press, turn, held,
      meet, eggHunt, flight, garden, craftRoom, job, clear() { stack = []; },
      step(dt) { update(dt); if (root) render(); },
    }, // prettier-ignore
  };
})();
