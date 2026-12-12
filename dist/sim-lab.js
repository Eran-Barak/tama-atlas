'use strict';
// The My Lab Tamagotchi simulator: a researcher's room, fieldwork, a garden of found Tamas and a craft room.
// Its screen is the device's own 160 x 128 pixels. Loaded after sim.js, whose sounds and saved-game store it shares.
//
// What comes from the guide: which Tamas a Tama Search can meet on each field and for which food (lab.js, from
// Neo_Mametchi's Tama Search sheets), the rare visitor of each field, and the one-way gift of crafted items to the
// Paradise shells. Game controls and garden invitations follow Bandai's My Lab manual. The guide chooses its own
// round lengths, payments, unlock thresholds and how each search score picks a Tama from the eligible group.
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
  const PAINT = tamaToys.SPRAY; // the Craft Room's spray colours, shared with the toy pictures (sim-toys.js)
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
  function room(c, theme = L.room) {
    const bg = A.byId(FW, SIM_DATA.fw.mylab.rooms[theme], W, H, 1, () => A.lite('l_room', W, H, 1, theme));
    A.draw(c, bg, 0, 0, 0);
    if (!bg.lite) return;
    c.drawImage(windowView(theme), 13, 30);
    const cycle = motion.matches ? 0 : time,
      windowGlow = 0.12 + (Math.sin(cycle * 0.35) + 1) * 0.09;
    c.fillStyle = 'rgba(255,231,173,' + windowGlow + ')';
    c.fillRect(15, 53, 34, 8);
    c.fillStyle = '#fffdfa';
    c.fillRect(31, 30, 2, 23);
    c.fillRect(13, 41, 38, 2);
    c.fillStyle = '#627c83';
    c.fillRect(59, 40, 30, 21);
    c.fillStyle = '#d7f0e5';
    c.fillRect(61, 42, 26, 16);
    c.fillStyle = '#243f51';
    c.fillRect(63, 44, 22, 12);
    const icon = A.liteIcon(stationIcons[theme] || 'bolt', 10, 10, 1);
    A.draw(c, icon, 0, 64, 45);
    for (let i = 0; i < 4; i++) {
      const height = 2 + (Math.floor(cycle * 1.4) + 2 * i) % 6;
      c.fillStyle = ['#92ebe1', '#84bdd7', '#f4d496', '#b9a7e8'][i];
      c.fillRect(75 + 2 * i, 55 - height, 1, height);
    }
    c.fillStyle = '#a8c8c0';
    c.fillRect(68, 61, 12, 2);
    c.fillRect(72, 58, 4, 3);

    c.fillStyle = '#e8d9ae';
    c.fillRect(99, 34, 16, 16);
    c.fillStyle = '#718f91';
    c.fillRect(101, 36, 12, 12);
    c.fillStyle = '#faffea';
    c.fillRect(103, 38, 8, 8);
    c.strokeStyle = '#365967';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(107, 42);
    c.lineTo(107 + Math.sin(cycle * 0.16) * 3, 39);
    c.lineTo(108, 42);
    c.lineTo(111, 42);
    c.stroke();
    c.fillStyle = '#365967';
    c.fillRect(106, 41, 2, 2);

    c.fillStyle = '#78988c';
    c.fillRect(119, 38, 37, 3);
    c.fillStyle = '#557b72';
    c.fillRect(121, 41, 33, 22);
    c.fillStyle = '#b8d5c7';
    c.fillRect(123, 43, 29, 17);
    c.fillStyle = '#54766f';
    c.fillRect(121, 61, 34, 3);
    const visitor = guest(),
      treasures = Math.min(6, (visitor && visitor.treasures) || 0);
    for (let i = 0; i < treasures; i++) {
      const x = 125 + (i % 3) * 9,
        y = 53 - Math.floor(i / 3) * 7;
      c.fillStyle = ['#f5cb70', '#e9939f', '#7ccfc0'][i % 3];
      c.fillRect(x, y, 5, 5);
      c.fillStyle = '#fff4d2';
      c.fillRect(x + 1, y, 2, 1);
    }
    if (!motion.matches && Math.floor(time * 2) % 4 === 0) {
      c.fillStyle = '#fff6c4';
      c.fillRect(151, 44, 2, 2);
      c.fillRect(121, 35, 1, 2);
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
  // o.ask: a question shown above the choices (the device's "PLACE HERE?" with YES and NO).
  function menu(items, o = {}) {
    let at = 0;
    // Where the box sits on the screen.
    const place = () => {
      const w = Math.min(W - 6, Math.max(...items.map((it) => txtW(it[0])), o.ask ? txtW(o.ask) - 8 : 0) + 22),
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
        if (o.ask) {
          box(c, x, y - 21, w, 20, 'box24');
          txt(c, o.ask, x + 7, y - 19, NAVY);
        }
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
      describe: () => (o.ask ? o.ask + ' ' : 'Menu: ') + items[at][0] + '. A next, B choose, C back.',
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
        if (o.bg) put(c, o.bg, 0, 0, 0);
        else {
          put(c, 'menubg', 0, 0, 0);
          put(c, 'menubg', 0, 128, 0);
        }
        c.fillStyle = NAVY;
        c.fillRect(0, 0, W, 16);
        let tx = 5;
        if (o.headIcon) {
          put(c, o.headIcon, 0, 4, 0);
          tx = 22;
        }
        txt(c, o.title, tx, 0, WHITE);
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
          if (o.thumb && rows[at]) {
            const th = A.lab.thumb(),
              tf = A.lab.thumbFrame(rows[at].fid);
            if (th && th.src) {
              c.fillStyle = NAVY;
              c.fillRect(7, 106, 38, 18);
              c.drawImage(th.src, (tf % th.cols) * th.w, Math.floor(tf / th.cols) * th.h, th.w, th.h, 8, 107, 36, 16);
            }
            txt(c, fitLabel(foot, W - 56), W / 2 + 18, 107, NAVY, { align: 'center' });
          } else txt(c, foot, W / 2, 107, NAVY, { align: 'center' });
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
  function message(str, then, o = {}) {
    const lines = A.wrapText(FW, str, W - 26);
    let page = 0;
    const pages = Math.ceil(lines.length / 3);
    const scene = {
      kind: 'message',
      draw(c) {
        if (o.back) o.back(c);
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
    const visitor = guest();
    if (visitor) tama(c, visitor.id, { b: tick2() % 2, e: 0, m: 1 }, 118, 80, { small: true });
    box(c, 2, 2, txtW('Lv.' + L.level) + 14, 20, 'box24');
    txt(c, 'Lv.' + L.level, 8, 4, NAVY);
    const gw = txtW(L.gp + 'G') + 28;
    box(c, W - gw - 2, 2, gw, 20, 'box24');
    put(c, 'gcoin', 0, W - gw + 3, 4);
    txt(c, L.gp + 'G', W - 8, 4, PINK, { align: 'right' });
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
      ['Part-Time Job', jobPicker],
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
          ['Egg Hunt', () => fieldPick('Egg Hunt', huntPicker)],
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
    list(rows, { title, thumb: true, foot: (r) => haveFor(r.fid) + ' in basket', onPick: (r) => then(r.fid) });
  }
  // Bandai's My Lab manual, pp. 11–13 and 20–21, gives the inputs and goals.
  // Round lengths, speeds, scores and payouts are tuned for practice on the guide screen.
  const icon = (c, name, size, x, y, colors) => A.draw(c, A.liteIcon(name, size, size, 1, colors), 0, Math.round(x), Math.round(y));
  function trainingRound(title, controls, pad, game, finish, canExit = true) {
    let running = false;
    const scene = {
      kind: 'full', busy: true,
      get pad() { return running ? pad : ''; },
      update(dt) {
        if (running && game.update) game.update(dt);
        if (!running || !game.done()) return;
        running = false;
        pop(scene);
        finish(game.score());
      },
      draw(c) {
        game.draw(c);
        box(c, 2, 2, W - 4, 20, 'box24');
        const score = String(game.status());
        txt(c, fitLabel(title, W - 20 - txtW(score)), 7, 4, NAVY);
        txt(c, score, W - 7, 4, PINK, { align: 'right' });
        if (!running) {
          box(c, 20, 91, W - 40, 29, 'box40');
          txt(c, K.touchy ? 'Tap or B: Start' : 'B: Start', W / 2, 99, NAVY, { align: 'center' });
        } else if (game.hint) label(c, game.hint(), W / 2, 108, { align: 'center', color: GOLD });
      },
      press(b) {
        if (b === 'C') {
          if (canExit) { snd.back(); pop(scene); }
          return;
        }
        if (!running) {
          if (b === 'B') { running = true; snd.ok(); tell(controls); }
          return;
        }
        if (game.press) game.press(b);
      },
      describe: () => title + '. ' + controls + (running ? '' : ' Press B to start.'),
    };
    push(scene);
    tell(scene.describe());
  }
  function huntPicker(fid) {
    menu([
      ['Fluffy Catch', () => fluffyCatch(fid)],
      ['Egg Tree', () => eggTree(fid)],
      ['Egg Well', () => eggHunt(fid)],
      ['Build a Bridge', () => bridge(fid)],
    ]);
  }
  function huntResult(fid, got, total) {
    const pool = fieldFoods(fid), found = [];
    for (let k = 0; k < Math.max(1, got); k++) {
      const f = pick(pool);
      found.push(f);
      L.basket[f.key] = (L.basket[f.key] || 0) + 1;
    }
    T.save();
    panel((c) => {
      put(c, 'menubg', 0, 0, 0);
      put(c, 'menubg', 0, 128, 0);
      box(c, 4, 4, W - 8, 120, 'box104');
      txt(c, found.length + (found.length === 1 ? ' egg' : ' eggs') + (got === total ? ' · Perfect!' : ''), W / 2, 8, NAVY, { align: 'center' });
      found.forEach((f, k) => {
        const s = A.food(FW, f.key);
        if (s.src) c.drawImage(s.src, 0, 0, s.w, s.h, 16 + (k % 5) * 27, 30 + Math.floor(k / 5) * 34, 24, 24);
      });
      put(c, 'l_basket', 0, 12, 96);
      txt(c, 'Into the basket', W / 2 + 12, 102, PINK, { align: 'center' });
    }, () => 'Egg Hunt in ' + HABITATS[fid].name + ': ' + found.map((f) => f.name).join(', ') + '.');
  }
  function fluffyCatch(fid) {
    const total = 7;
    let y = 68, x = W + 12, target = 64, rounds = 0, got = 0, collected = false;
    trainingRound('Fluffy Catch', 'Hold A or the screen to rise. Release to fall and collect eggs.', 'A', {
      update(dt) {
        y = clamp(y + (held.A ? -62 : 52) * dt, 32, 95);
        x -= 75 * dt;
        if (!collected && Math.abs(x - 39) < 13 && Math.abs(target - y) < 15) { collected = true; got++; snd.coin(); }
        if (x < 12) { rounds++; collected = false; target = rnd(34, 91); x = W + 10; }
      },
      draw(c) {
        A.draw(c, fieldPic(fid), 0, 0, -31);
        c.fillStyle = 'rgba(255,255,255,.45)';
        for (let i = 0; i < 3; i++) {
          const wx = ((W - Math.round((motion.matches ? 0 : time * 38) + i * 58)) % (W + 24) + W + 24) % (W + 24) - 12;
          c.fillRect(wx, 38 + i * 24, 14, 2);
        }
        if (!collected) {
          c.fillStyle = 'rgba(255,244,180,.45)';
          c.fillRect(Math.round(x) - 10, Math.round(target) - 10, 20, 20);
          icon(c, 'egg', 18, x - 9, target - 9);
        }
        icon(c, 'fluff', 25, 27, y - 12);
        if (!motion.matches && held.A) icon(c, 'wing', 10, 22, y + 6);
      },
      hint: () => 'Hold A ↑   Release ↓', status: () => got + '/' + total,
      done: () => rounds >= total, score: () => got,
    }, (n) => huntResult(fid, n, total));
  }
  function eggTree(fid) {
    const total = 7;
    let x = W / 2, landing = W / 2, step = 0, round = 0, got = 0, start = W / 2, bounce = false;
    trainingRound('Egg Tree', 'Hold A or the left side to slide the pad left. Hold B or the right side to slide right. Catch each jumper.', 'lr', {
      update(dt) {
        x = clamp(x + ((held.B ? 1 : 0) - (held.A ? 1 : 0)) * 75 * dt, 18, W - 18);
        step += dt / 1.5;
        if (step < 1) return;
        bounce = Math.abs(x - landing) <= 20;
        if (bounce) { got++; snd.coin(); } else snd.no();
        start = landing; landing = rnd(22, W - 22); step = 0; round++;
      },
      draw(c) {
        A.draw(c, fieldPic(fid), 0, 0, -42);
        for (let bx = 12; bx < W; bx += 26) {
          c.fillStyle = '#2d6e4e';
          c.fillRect(bx - 12, 22, 24, 7);
          c.fillStyle = '#56b874';
          c.fillRect(bx - 10, 22, 20, 4);
        }
        icon(c, 'egg', 15, landing - 7, 27);
        const sx = start + (landing - start) * step, sy = 84 - 39 * Math.sin(step * Math.PI);
        icon(c, 'fluff', 20, sx - 10, sy - 10);
        const px = Math.round(x);
        bar(c, px - 18, 94, 36, 10, '#344165');
        bar(c, px - 16, 95, 32, 5, '#9df2c6');
        c.fillStyle = '#ffffff';
        c.fillRect(px - 12, 96, 10, 1);
        if (bounce && step < 0.25) icon(c, 'sparkle', 13, start, 78);
      },
      hint: () => 'A ←  Pad  → B', status: () => got + '/' + total, done: () => round >= total, score: () => got,
    }, (n) => huntResult(fid, n, total));
  }
  function bridge(fid) {
    const links = 5, target = 70;
    let column = 0, at = 0, tries = 0, missed = 0;
    const bubbleY = () => target + Math.sin(at * 3.2 - 1.4) * 22;
    trainingRound('Build a Bridge', 'Wait until the moving bubble lines up with its neighbor. Press A, B or tap to stop it.', 'B', {
      update(dt) { at += dt; missed = Math.max(0, missed - dt); },
      press() {
        if (missed > 0) return;
        if (Math.abs(bubbleY() - target) <= 7) { column++; snd.coin(); }
        else { missed = 0.35; snd.no(); }
        at = 0; tries++;
      },
      draw(c) {
        A.draw(c, fieldPic(fid), 0, 0, -34);
        c.fillStyle = 'rgba(58,150,210,.55)';
        c.fillRect(14, 92, 122, 14);
        c.fillStyle = 'rgba(255,255,255,.6)';
        for (let i = 0; i < 5; i++) c.fillRect(20 + ((i * 25 + (motion.matches ? 0 : Math.floor(time * 24))) % 108), 96 + (i % 2) * 4, 9, 1);
        bar(c, 0, target + 5, 22, 32, '#5c6b7a');
        bar(c, 134, target + 5, 26, 32, '#5c6b7a');
        c.fillStyle = '#8fa0b0';
        c.fillRect(2, target + 6, 18, 3);
        c.fillRect(136, target + 6, 22, 3);
        c.fillStyle = '#315669';
        for (let i = 0; i < 10; i++) c.fillRect(21 + i * 12, target, 6, 1);
        for (let i = 0; i <= column; i++) icon(c, 'bubble', 22, 6 + i * 22, target - 11);
        if (column < links) icon(c, missed ? 'cross' : 'bubble', 22, 28 + column * 22, bubbleY() - 11);
        icon(c, 'egg', 18, 138, target - 17);
      },
      hint: () => 'A or B: Stop', status: () => column + '/' + links, done: () => column >= links || tries >= 10, score: () => column,
    }, (n) => huntResult(fid, n, links));
  }
  // Egg Hunt at the well: copy each call (A, B, or both together) to keep the Shirotamas dancing. Each good step is an egg.
  function eggHunt(fid) {
    const N = 9;
    let i = 0,
      got = 0,
      need = pick(['A', 'B', 'AB']),
      t0 = time,
      a = false,
      b = false,
      firstAt = null,
      flash = '',
      flashAt = -9;
    const judge = () => {
      const ok = a === need.includes('A') && b === need.includes('B');
      if (ok) (got++, snd.good());
      else snd.no();
      flash = ok ? 'ok' : 'no';
      flashAt = time;
      a = b = false;
      firstAt = null;
      t0 = time + (ok ? 0 : 0.36);
      need = pick(['A', 'B', 'AB']);
      if (++i >= N) finish();
    };
    const finish = () => { pop(scene); huntResult(fid, got, N); };
    const scene = {
      kind: 'full',
      busy: true,
      pad: 'lr', // the left of the screen is A, the right is B; two fingers for both
      update() {
        const limit = Math.max(0.9, 1.6 - i * 0.07);
        if ((firstAt !== null && time - firstAt > 0.22) || time - t0 > limit) judge();
      },
      draw(c) {
        const pic = fieldPic(fid);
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
        txt(c, time < t0 ? 'Wait' : need === 'AB' ? 'A + B' : need, W / 2, 11, flash === 'no' && time - flashAt < 0.3 ? '#e8456b' : NAVY, { align: 'center' });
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
        if (time < t0) return;
        if (k === 'C') return pop(scene);
        if (k === 'A') a = true;
        else if (k === 'B') b = true;
        else return;
        if (firstAt === null) firstAt = time;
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
  // Bandai's My Lab manual, p. 13. Destination selects the trip and its actual A/B mapping.
  function flight(fid, foods) {
    const running = ['land', 'tropical', 'tama'].includes(fid);
    const sky = ['sky', 'cosmic'].includes(fid);
    const title = running ? 'Jump rocks' : sky ? 'Catch donuts' : 'Dodge clouds';
    const controls = running ? 'Press A, B or tap to jump over the rocks.' :
      'A or the left side moves left. B or the right side moves right. ' + (sky ? 'Catch donuts to refill energy.' : 'Dodge the thunderclouds.');
    const laneX = (n) => 30 + n * 50, total = 10;
    let lane = 1, target = irnd(3), pos = 0, jump = 0, rounds = 0, got = 0, energy = 1, resolved = false, feedback = '';
    trainingRound(title, controls, running ? 'B' : 'lr', {
      update(dt) {
        pos += dt / (running ? 1.8 : 1.5);
        jump = Math.max(0, jump - dt);
        if (sky) energy = Math.max(0, energy - dt * 0.12);
        if (!resolved && pos >= 0.78) {
          const ok = running ? jump > 0.08 : sky ? lane === target : lane !== target;
          resolved = true;
          feedback = ok ? 'sparkle' : 'cross';
          if (ok) {
            got++; snd.coin();
            if (sky) energy = Math.min(1, energy + 0.15);
          } else snd.no();
        }
        if (pos >= 1) { pos = 0; rounds++; target = irnd(3); resolved = false; feedback = ''; }
      },
      press(b) {
        if (running) { if (jump <= 0) { jump = 0.83; snd.step(); } }
        else { lane = clamp(lane + (b === 'A' ? -1 : 1), 0, 2); snd.step(lane); }
      },
      draw(c) {
        A.draw(c, fieldPic(fid), 0, 0, -39);
        const px = running ? 39 : laneX(lane);
        const py = running ? 89 - 32 * Math.sin(Math.PI * jump / 0.83) : 92;
        const d = spr('l_dodo'), frame = motion.matches ? 0 : Math.floor(time * 5) % Math.min(d.n, 2);
        if (d.src) c.drawImage(d.src, frame * d.w, 0, d.w, d.h, Math.round(px - 17), Math.round(py - 18), 34, 34);
        const x = running ? W - pos * (W - 6) : laneX(target), y = running ? 91 : 24 + pos * 84;
        if (!resolved || (!running && !sky)) {
          if (running) icon(c, 'rock', 19, x - 9, y - 9);
          else if (sky) {
            icon(c, 'bubble', 20, x - 10, y - 10, { b: '#995222', w: '#f9c38e' });
            c.fillStyle = '#f88fa7'; c.fillRect(x - 6, Math.round(y - 7), 11, 3);
          } else { icon(c, 'cloud', 27, x - 13, y - 13, { w: '#5e668e' }); icon(c, 'bolt', 12, x - 6, y); }
        }
        if (feedback) icon(c, feedback, 13, px + 11, py - 17);
        if (sky) { bar(c, 53, 23, 54, 4, '#34415c'); bar(c, 54, 24, Math.round(52 * energy), 3, '#fee36a'); }
      },
      hint: () => running ? 'A or B: Jump' : 'A ←        → B',
      status: () => got + '/' + total, done: () => rounds >= total || (sky && energy <= 0), score: () => got,
    }, (score) => meet(fid, foods, score), false);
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
          if (isNew) {
            put(c, 'new', 0, 114, 24);
            put(c, 'l_popper', motion.matches ? 0 : tick2() % 2, 2, 26);
          }
        }
      },
      press() {
        if (time - t0 < 2.6) return;
        pop(scene);
        const more = [];
        if (L.level > before)
          more.push('Researcher level ' + L.level + '!' + (LAB_SEARCH_FIELDS.some((f) => FIELD_LV[f] === L.level) ? ' A new field is open for fieldwork.' : ''));
        const invite = () => {
          if (!isNew) menu([['Invite to Garden', () => inviteToGarden(id)], ['Leave in field', () => describe()]]);
          else message('Recorded in your Lab Log. Meet this Tama again to invite it to the Garden.');
        };
        if (more.length) message(more.join(' '), invite);
        else invite();
      },
      describe: () => 'You met ' + charName(id) + (isNew ? ', new in the Lab Log.' : ' again. You can invite this Tama to the Garden.') + ' Press B.',
    };
    push(scene);
    tell('An egg! ' + scene.describe());
  }

  // Meeting the same Tama twice unlocks an invitation. A full Garden needs a deliberate replacement.
  function inviteToGarden(id) {
    const accept = (index) => {
      if (index !== undefined) L.garden.splice(index, 1);
      L.garden.unshift({ id });
      T.save();
      message(charName(id) + ' joined your Garden.');
    };
    if (L.garden.length < 6) return accept();
    list(L.garden.map((t) => ({ label: charName(t.id) })), {
      title: 'Switch out?',
      foot: () => 'B: switch  C: keep all',
      onPick(r, i, sc) {
        menu([['Keep Garden', () => pop(sc)], ['Switch out', () => { pop(sc); accept(i); }]]);
      },
    });
  }

  /* ---------- Garden ---------- */
  const walkers = [];
  // The Garden's three Outside Toy spots, where the toy stands, and the lawn the guests walk on. The guests walk over
  // and play with the toys, as Tamas do in a shell's field (sim-toys.js).
  const toySpots = [16, 64, 112];
  const LAWN = { x0: 12, x1: 148, y0: 80, y1: 120 },
    lawn = {
      on: (x, y) => x >= LAWN.x0 && x <= LAWN.x1 && y >= LAWN.y0 && y <= LAWN.y1,
      near: (x, y) => [clamp(x, LAWN.x0, LAWN.x1), clamp(y, LAWN.y0, LAWN.y1)],
      line: () => true,
      toys: toySpots.map((x) => [x + 16, 86]),
    };
  let gardenToys = null,
    gardenScene = null; // the Garden as it is drawn, under the spot picker
  const gardenField = () => gardenToys || (gardenToys = tamaToys.field({ ground: () => lawn, layout: () => toySpots.map((_, i) => (L.outsideToys || [])[i] || null) }));
  function settle() {
    if (gardenToys) gardenToys.clear();
    walkers.length = 0;
    L.garden.forEach((t, i) => walkers.push({ t, x: 20 + i * 24, y: 84 + (i % 3) * 12, tx: 20 + i * 24, ty: 84 + (i % 3) * 12, dir: 1, wait: i * 0.7 }));
  }
  // A guest with its feet at (x, y), in the pose a toy gives it.
  function drawGuest(c, w, x, y, look) {
    tama(c, w.t.id, look.pose, x - 16, y - 30, { small: true, flip: look.flip });
    if (w.t.wear) drawWear(c, w.t.wear, x - 16, y - 44);
    const mk = look.pose && look.pose.mark;
    if (mk) {
      const s = spr(mk[0]);
      A.draw(c, s, mk[1], x + 8, y - 34 + (s.h > 16 ? -8 : 0));
    }
  }
  function garden() {
    settle();
    const scene = (gardenScene = {
      kind: 'full',
      update(dt) {
        if (motion.matches) return;
        const toys = gardenField();
        tamaToys.fw = FW;
        for (const w of walkers) {
          if (toys.busy(w)) continue;
          const dx = w.tx - w.x,
            dy = w.ty - w.y,
            d = Math.hypot(dx, dy);
          if (d < 2) {
            if (!toys.arrive(w) && (w.wait -= dt) <= 0) {
              const go = !w.play && toys.offer(w, 0.5);
              [w.tx, w.ty] = go || [rnd(14, 146), rnd(82, 118)];
              w.wait = rnd(1, 5);
            }
          } else {
            w.x += (dx / d) * 11 * dt;
            w.y += (dy / d) * 11 * dt;
            if (Math.abs(dx) > 1) w.dir = dx > 0 ? 1 : -1;
          }
        }
        toys.update(dt, walkers);
      },
      draw(c) {
        put(c, 'l_garden', 0, 0, 0);
        // guide graphics: clouds drift and butterflies flit over the Garden (sim-art.js, live.ambient)
        const own = spr('l_garden').lite,
          life = (layer) => A.live.ambient(c, 'land', motion.matches ? 0 : time, { view: 'tama', layer, hz: 47, tod: 0, w: W });
        if (own) {
          life('back');
          c.fillStyle = '#b99b78';
          for (let i = 0; i < 8; i++) {
            const x = i * 22 - 4,
              y = 111 - Math.round(Math.sin(i * 0.55) * 5);
            c.fillRect(x, y, 13, 3);
            c.fillStyle = '#e6d2a7';
            c.fillRect(x + 2, y, 8, 1);
            c.fillStyle = '#b99b78';
          }
          c.fillStyle = '#7b9f8b';
          c.fillRect(124, 96, 27, 4);
          c.fillStyle = '#557d76';
          c.fillRect(127, 88, 21, 9);
          c.fillStyle = '#94c8b7';
          c.fillRect(129, 89, 17, 5);
          c.fillStyle = '#d8efe0';
          c.fillRect(136, 81, 3, 8);
          c.fillRect(132, 84, 11, 2);
          c.fillStyle = '#a9e3dc';
          const spray = motion.matches ? 0 : Math.floor(time * 6) % 4;
          c.fillRect(134 - spray % 2, 78 - Math.floor(spray / 2), 2, 2);
          c.fillRect(139 + spray % 2, 77 - Math.floor(spray / 2), 2, 2);
        }
        // The toys, with the guests playing on them, and the other guests, nearest last.
        const toys = gardenField();
        tamaToys.fw = FW;
        const things = toys.drawables({ x: 0, y: 0 }, drawGuest);
        for (const w of walkers) {
          if (toys.busy(w)) continue;
          things.push({
            y: w.y,
            draw: () => {
              if (own) {
                c.fillStyle = 'rgba(28,52,59,.24)';
                c.fillRect(Math.round(w.x) - 7, Math.round(w.y), 14, 2);
                c.fillRect(Math.round(w.x) - 4, Math.round(w.y) + 2, 8, 1);
              }
              drawGuest(c, w, Math.round(w.x), Math.round(w.y), { pose: { b: Math.abs(w.tx - w.x) > 2 ? tick2() % 2 : 0, e: 0, m: 1 }, flip: w.dir > 0 });
            },
          });
        }
        things.sort((p, q) => p.y - q.y).forEach((t) => t.draw(c));
        if (own) life('front');
        const head = 'Garden ' + L.garden.length + '/6';
        box(c, 2, 2, txtW(head) + 12, 20, 'box24');
        txt(c, head, 7, 4, NAVY);
        if (!L.garden.length) {
          label(c, 'Go on a Tama Search', W / 2, 60, { align: 'center' });
          label(c, 'to fill the Garden', W / 2, 75, { align: 'center' });
        }
      },
      tap(x, y) {
        if (y < 22) return false;
        const who = walkers.slice().sort((a, b) => b.y - a.y).find(w => Math.abs(w.x - x) < 18 && y >= w.y - 31 && y < w.y + 3);
        if (who) { inviteRoom(who.t, scene); return true; }
        return false;
      },
      press(b) {
        if (b === 'C') return (snd.back(), pop(scene));
        const residents = () => list(L.garden.map(t => ({ t, label: charName(t.id) })), {
          title: 'Garden', empty: 'No residents yet', foot: () => 'B: invite over', onPick: (r) => inviteRoom(r.t, scene),
        });
        if (b === 'A') return residents();
        menu([['Outside Toy', gardenToy], ['Lab Invite', residents]]);
      },
      describe: () =>
        'The Garden. ' +
        (L.garden.length ? L.garden.map((t) => charName(t.id)).join(', ') + '. Press B for outside toys or to invite a guest.' : 'Empty: a Tama Search brings a Tama here.') +
        ' C goes back.',
    });
    push(scene);
    tell(scene.describe());
  }
  function inviteRoom(t, gardenScene) {
    menu([
      ['Yes', () => {
        L.garden.forEach(resident => { resident.visiting = resident === t; });
        T.save(); stack.splice(stack.indexOf(gardenScene)); snd.good(); describe();
      }],
      ['No', describe],
    ], { ask: 'Invite to your Room?' });
  }
  // My Lab manual, p. 19: OUTSIDE TOY, then PLACE, then a toy, then a spot, then YES. A toy placed on a spot that
  // has one swaps with it.
  function gardenToy() {
    const toys = L.items.filter(it => it.kind === 'toy');
    if (!toys.length) return message('Make an Outside Toy in the Craft Room to place it here.');
    menu([['Place', () => list(toys.map(it => ({ label: it.name, key: it.key, icon: () => craftSprite(it.key), right: (L.outsideToys || []).includes(it.key) ? 'out' : '' })), {
      title: 'Outside Toy', foot: () => 'B: choose a spot',
      onPick: (r, i, sc) => gardenSpot(r, sc),
    })]]);
  }
  const SPOT_NAMES = ['left', 'middle', 'right'];
  function gardenSpot(r, listScene) {
    let at = 0;
    const out = () => L.outsideToys || [],
      nameAt = (i) => (L.items.find((it) => it.key === out()[i]) || {}).name;
    const scene = {
      kind: 'full',
      axis: 'x', // slide the marker sideways
      stepPx: 40,
      draw(c) {
        if (gardenScene) gardenScene.draw(c);
        const x = toySpots[at] + 16,
          y = lawn.toys[at][1];
        if (out()[at] !== r.key) tamaToys.drawGhost(c, r.key, x, y, 0.55);
        // The marker over the spot, and the arrows to move it.
        const bob = motion.matches ? 0 : Math.floor(time * 3) % 2,
          my = Math.max(26, y - 52) + bob;
        c.fillStyle = NAVY;
        for (let i = 0; i < 6; i++) c.fillRect(x - 6 + i, my + i, 13 - i * 2, 1);
        c.fillStyle = '#f06ea9';
        for (let i = 0; i < 4; i++) c.fillRect(x - 4 + i, my + 1 + i, 9 - i * 2, 1);
        put(c, 'arrows', 2, 1, 56);
        put(c, 'arrows', 3, W - 17, 56);
        const head = fitLabel(r.label, W - 30);
        box(c, 2, 2, txtW(head) + 12, 20, 'box24');
        txt(c, head, 7, 4, NAVY);
      },
      press(b) {
        if (b === 'A') return scene.turn(1);
        if (b === 'C') return (snd.back(), pop(scene));
        if (b !== 'B') return;
        snd.ok();
        menu([['Yes', () => {
          if (!L.outsideToys) L.outsideToys = [];
          const previous = L.outsideToys.indexOf(r.key);
          if (previous >= 0 && previous !== at) L.outsideToys[previous] = L.outsideToys[at] || null;
          L.outsideToys[at] = r.key;
          T.save(); snd.good(); pop(scene); pop(listScene); tell(r.label + ' placed in the Garden.');
        }], ['No', () => tell(scene.describe())]], { ask: 'Place here?' });
      },
      turn(d) {
        at = (at + d + toySpots.length) % toySpots.length;
        snd.key();
        tell(scene.describe());
      },
      // Touch: tap a spot to move the marker there; tap it again to choose it.
      tap(x, y) {
        if (y < 22) return false;
        const i = clamp(Math.floor((x - 8) / 48), 0, toySpots.length - 1);
        if (i === at) scene.press('B');
        else ((at = i), snd.key(), tell(scene.describe()));
        return true;
      },
      describe: () =>
        'Choose a spot for the ' + r.label + ': the ' + SPOT_NAMES[at] + ' spot' + (out()[at] && out()[at] !== r.key ? ', where the ' + nameAt(at) + ' stands (they swap)' : out()[at] === r.key ? ', where it stands now' : '') +
        '. A or the dial: next spot. B: choose. C: back.',
    };
    push(scene);
    tell(scene.describe());
  }
  // Deco Item silhouettes drawn for the guide. k is the edge, p the spray colour, w a glint and n the hardware.
  // (Outside Toys are drawn in sim-toys.js.) The same item appears on the workbench and on the researcher card.
  const craftPatterns = {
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
    const catalog = SIM_DATA.fw.mylab.craft.find((item) => item[1] === pack && item[2] === id);
    const [w, h] = catalog?.[4] || [64, 64];
    return A.byId(FW, id, w, h, 1, () => {
      const key = pack + ':' + id + ':' + pal;
      if (craftArt.has(key)) return craftArt.get(key);
      // Outside Toys: the guide's finer pictures, also used in the Garden and on the shells (sim-toys.js).
      if (catalog && catalog[3] === 'toy' && tamaToys.CRAFT[catalog[0]]) return tamaToys.craftCard(catalog[0], pal);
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
  // The shelf, recipe and card use different rectangles for the same single-frame item.
  function fitItem(c, s, x, y, w, h) {
    if (!s.src) return;
    const scale = Math.min(w / s.w, h / s.h), dw = Math.round(s.w * scale), dh = Math.round(s.h * scale);
    c.drawImage(s.src, 0, 0, s.w, s.h, x + Math.round((w - dw) / 2), y + Math.round((h - dh) / 2), dw, dh);
  }
  const drawWear = (c, key, x, y) => fitItem(c, craftSprite(key), x, y, 32, 32);
  // My Lab manual, pp. 9–10 and 18–19. The invited resident keeps their own treasures.
  const guest = () => L.garden.find((t) => t.visiting);
  function playWith(t) {
    menu([
      ['Play', () => menu([['Hide & Seek', () => hideSeek(t)], ['Pet', () => petGame(t)], ["What's Up?", () => whatsUp(t)]])],
      ['Treasures', () => message(charName(t.id) + ' has given you ' + (t.treasures || 0) + ((t.treasures || 0) === 1 ? ' treasure.' : ' treasures.'))],
    ]);
  }
  function roomResult(t, score) {
    if (score > 0 && Math.random() < 0.3) {
      t.treasures = (t.treasures || 0) + 1;
      T.save();
      return message(charName(t.id) + ' gave you a Treasure!');
    }
    message('Playtime with ' + charName(t.id) + ' is over.');
  }
  function hideSeek(t) {
    let spot = irnd(3), cursor = 0, round = 0, got = 0, peek = 1.1;
    trainingRound('Hide & Seek', 'Watch which hiding place the Tama visits. A moves the cursor. B checks that spot.', 'lr', {
      update(dt) { peek = Math.max(0, peek - dt); },
      press(b) {
        if (b === 'A') { cursor = (cursor + 1) % 3; snd.key(); return; }
        if (peek > 0) return;
        if (cursor === spot) { got++; snd.good(); } else snd.no();
        spot = irnd(3); cursor = 0; round++; peek = 1.1;
      },
      draw(c) {
        room(c);
        for (let i = 0; i < 3; i++) {
          const x = 13 + i * 48;
          if (peek > 0 && i === spot) tama(c, t.id, { b: 0, e: 0, m: 1 }, x + 2, 35, { small: true });
          icon(c, ['box', 'pine', 'bag'][i], 33, x, 60);
          if (i === cursor) bar(c, x + 2, 97, 29, 4, GOLD);
        }
      },
      hint: () => peek > 0 ? 'Watch where it hides' : 'A: Next   B: Look',
      status: () => got + '/3', done: () => round >= 3, score: () => got,
    }, (n) => roomResult(t, n));
  }
  function whatsUp(t) {
    // Three original cues, with an equivalent description for silent play.
    const moods = ['Happy', 'Sad', 'Excited'], clues = ['Notes rise', 'Notes fall', 'Quick chirps'], sounds = [snd.good, snd.bad, snd.call];
    let mood = irnd(3), cursor = 0, round = 0, got = 0, cue = true;
    trainingRound("What's Up?", 'Listen for rising, falling or quick notes. A chooses a feeling. B answers. The same clue appears on the curtain.', 'lr', {
      update() { if (cue && round < 3) { cue = false; sounds[mood](); tell(clues[mood] + '. A selects, B confirms.'); } },
      press(b) {
        if (b === 'A') { cursor = (cursor + 1) % 3; snd.key(); tell(moods[cursor]); return; }
        if (cursor === mood) { got++; snd.coin(); } else snd.no();
        round++; mood = irnd(3); cursor = 0; cue = true;
      },
      draw(c) {
        room(c);
        bar(c, 24, 28, 112, 66, '#394362');
        for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#b9708e' : '#db91a7'; c.fillRect(28 + 9 * i, 31, 9, 57 - (i % 3) * 3); }
        box(c, 36, 42, 88, 26, 'box40'); txt(c, clues[mood], 80, 48, NAVY, { align: 'center' });
        box(c, 35, 83, 90, 22, 'box24'); txt(c, moods[cursor], 80, 86, PINK, { align: 'center' });
      },
      hint: () => 'A: Next   B: Choose', status: () => got + '/3', done: () => round >= 3, score: () => got,
    }, (n) => roomResult(t, n));
  }
  function petGame(t) {
    let strokes = 0, x = 50, direction = 0, ready = 'B', wait = 0;
    const need = 8;
    trainingRound('Pet', 'B strokes right. Wait for the hand to reach the edge, then press A to stroke left. Keep alternating at the edges.', 'rub', {
      update(dt) {
        wait = Math.max(0, wait - dt);
        if (!direction || wait > 0) return;
        x = clamp(x + direction * 90 * dt, 50, 110);
        if ((direction < 0 && x === 50) || (direction > 0 && x === 110)) {
          strokes++; ready = direction > 0 ? 'A' : 'B'; direction = 0; snd.step(strokes);
        }
      },
      press(b) {
        if (wait > 0) return;
        if (direction) {
          if (b !== (direction > 0 ? 'B' : 'A')) { wait = 0.45; snd.no(); }
          return;
        }
        if (b === ready) direction = b === 'B' ? 1 : -1;
      },
      draw(c) {
        room(c); tama(c, t.id, { b: 0, e: wait ? 0 : 1, m: 1 }, 48, 37);
        icon(c, 'glove', 17, x - 8, 45);
        if (wait) icon(c, 'excl', 13, 110, 31);
        else if (!direction && strokes) icon(c, 'heart', 14, x - 6, 30);
      },
      hint: () => wait ? 'Wait a moment' : direction ? 'Wait for the edge' : (ready === 'B' ? 'B: Stroke right' : 'A: Stroke left'),
      status: () => strokes + '/' + need, done: () => strokes >= need, score: () => strokes,
    }, (n) => roomResult(t, n));
  }
  function decorateCard() {
    const wear = L.items.filter((it) => it.kind === 'wear');
    if (!wear.length) return message('Make a Deco Item in the Craft Room first.');
    list([{ label: 'No decoration', key: '' }, ...wear.map((it) => ({ label: it.name, key: it.key, icon: () => craftSprite(it.key) }))], {
      title: 'Deco Items', onPick(r, i, sc) { L.deco = r.key; T.save(); pop(sc); card(); },
    });
  }

  /* ---------- Craft Room ---------- */
  function craftRoom() {
    panel(
      (c) => {
        put(c, 'l_craft', 0, 0, 0);
        for (let i = 0; i < 5; i++) fitItem(c, A.lab.potion(i), 8 + i * 16, 91, 16, 32);
        for (let i = 0; i < 3; i++) fitItem(c, A.lab.mat(i), 92 + i * 21, 99, 16, 16);
        box(c, 2, 2, W - 4, 20, 'box24');
        txt(c, 'Craft Room', W / 2, 4, NAVY, { align: 'center' });
      },
      () => 'The Craft Room. Make an Outside Toy or a Deco Item and choose a spray colour.',
      () =>
        menu([
          ['Make a toy', () => craftList('toy')],
          ['Make a Deco Item', () => craftList('wear')],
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
    list(rows, { title: kind === 'toy' ? 'Outside Toys' : 'Deco Items', coin: true, right: () => L.gp + 'G', foot: () => 'B: choose a colour', onPick: (r) => sprayPick(r, kind, price) });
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
        c.fillStyle = '#e8f3e7';
        c.fillRect(0, 22, W, 76);
        c.fillStyle = '#d0e7dc';
        c.fillRect(0, 22, W, 30);
        c.fillStyle = '#f8fbf2';
        c.fillRect(9, 29, 53, 30);
        c.fillStyle = '#abc9ba';
        c.fillRect(9, 58, 53, 2);
        c.fillStyle = '#7e9f8f';
        c.fillRect(8, 75, 144, 5);
        c.fillStyle = '#d9ba84';
        c.fillRect(10, 80, 140, 16);
        c.fillStyle = '#b99161';
        c.fillRect(10, 94, 140, 3);
        const color = PAINT[pal] || PAINT[0];
        c.fillStyle = color + '40';
        c.fillRect(79, 24, 66, 54);
        c.fillStyle = '#edf5e6';
        c.fillRect(82, 27, 60, 48);
        c.fillStyle = '#d1e4d8';
        c.fillRect(84, 70, 56, 4);
        c.fillStyle = color;
        c.fillRect(85, 72, 54, 2);
        fitItem(c, A.lab.potion(pal % 5), 50, 46, 16, 32);
        fitItem(c, A.lab.mat((r.id || 0) % 30), 50, 28, 16, 16);
        const cans = SIM_DATA.fw.mylab.spray;
        A.draw(
          c,
          A.byId(FW, cans[pal], 64, 64, 1, () => A.liteIcon('bottle', 64, 64, 1, { p: PAINT[pal], c: PAINT[pal] })),
          0,
          2,
          26 + (tick2() % 2),
        );
        fitItem(c, craftPicture(r.pack, r.id, pal), 80, 22, 64, 64);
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
        message('Made a ' + name + '! ' + (kind === 'toy' ? 'Place it in Garden or send it from Connection.' : 'Put it on your card under Laboratory, Deco Items.'));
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
  function laboratory() {
    menu([
      ['Researcher card', card],
      ['Deco Items', decorateCard],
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
        if (L.deco) drawWear(c, L.deco, 124, 89);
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
    const recorded = new Set(L.log);
    const rows = Object.keys(LAB_SEARCH_INDEX).map((id, i) => {
      const found = recorded.has(id);
      const where = LAB_SEARCH_INDEX[id][0];
      return {
        id, where, found,
        label: found ? charName(id) : '? ? ?',
        right: '#' + String(i + 1).padStart(3, '0'),
        icon: found ? () => A.field.cell(FW, where.field) : null,
        off: found ? '' : 'Not found yet.',
      };
    });
    // Put the player's finds within reach while keeping each catalogue number stable.
    rows.sort((a, b) => Number(b.found) - Number(a.found));
    list(
      rows,
      {
        bg: 'l_notes',
        title: 'Lab Log',
        right: () => L.log.length + '/' + rows.length,
        foot: (r) => (r.found ? (LAB_EXCLUSIVES.has(r.id) ? 'My Lab exclusive' : 'B: look closer') : 'Not found yet'),
        onPick(r) {
          const habitat = HABITATS[r.where.field].short + (r.where.rare ? ' · rare' : '');
          panel(
            (c) => {
              const note = spr('l_note');
              A.draw(c, note, 0, 0, 0);
              if (note.lite) {
                c.fillStyle = '#376260';
                c.fillRect(0, 0, 4, H);
                txt(c, 'Lab Log', 12, 2, NAVY);
                txt(c, r.right, W - 10, 2, PINK, { align: 'right' });
                c.fillStyle = '#57817e';
                c.fillRect(10, 21, 140, 69);
                c.save();
                c.beginPath();
                c.rect(12, 23, 136, 65);
                c.clip();
                A.draw(c, fieldPic(r.where.field), 0, 0, -48);
                tama(c, r.id, { b: tick2() % 2, e: 0, m: 1 }, 48, 23);
                c.restore();
              } else tama(c, r.id, { b: tick2() % 2, e: 0, m: 1 }, 48, 22);
              txt(c, fitLabel(charName(r.id), W - 16), W / 2, 92, NAVY, { align: 'center' });
              txt(c, habitat, W / 2, 107, PINK, { align: 'center' });
            },
            () => r.label + ', ' + habitat + ', Lab Log ' + r.right + '.',
          );
        },
      },
    );
  }

  function jobPicker() {
    menu([
      ['Dig for Fossils', digFossils], ['Food Factory', foodFactory], ['Charge UFO', job],
      ['Organize Documents', organizeBooks], ['Clean Items', cleanItems], ['Watch Hanatchi', watchHanatchi],
    ]);
  }
  function jobResult(n, total) {
    const pay = Math.round(40 + 260 * n / total);
    L.jobs++;
    earn(pay);
    snd.good();
    message('Shift over. ' + n + ' of ' + total + ' correct. You earned ' + pay + ' Gotchi Points.', null, {
      back(c) {
        put(c, 'l_bg0', 0, 0, 0);
        A.draw(c, spr('l_shirobig'), n > 0 ? 3 : 5, 22, 8);
        put(c, 'gbag', 0, 96, 18);
      },
    });
  }
  function digFossils() {
    let lane = 1, target = irnd(3), pos = 0, rows = 0, got = 0, judged = false;
    const total = 8, laneX = (n) => 30 + 50 * n;
    trainingRound('Dig for Fossils', 'A or the left side moves left. B or the right side moves right. Line up with the fossils as you dig.', 'lr', {
      update(dt) {
        pos += dt / 1.4;
        if (!judged && pos >= 0.8) {
          judged = true;
          if (lane === target) { got++; snd.coin(); } else snd.no();
        }
        if (pos >= 1) { pos = 0; judged = false; rows++; target = irnd(3); }
      },
      press(b) { lane = clamp(lane + (b === 'A' ? -1 : 1), 0, 2); snd.step(lane); },
      draw(c) {
        put(c, 'l_bg2', 0, 0, 0);
        c.fillStyle = 'rgba(130,90,58,.78)'; c.fillRect(0, 22, W, H - 22);
        for (let i = 0; i < 8; i++) {
          const y = Math.round(22 + i * 16 - (motion.matches ? 0 : pos * 16));
          c.fillStyle = i % 2 ? '#b88967' : '#9c6e4e'; c.fillRect(0, y, W, 3);
          c.fillStyle = '#e6c594'; c.fillRect((29 * i + 11) % (W - 8), y + 5, 5, 2);
        }
        for (let k = 0; k < 3; k++) {
          c.fillStyle = k === lane ? 'rgba(255,235,175,.16)' : 'rgba(40,24,14,.14)';
          c.fillRect(laneX(k) - 18, 22, 36, H - 22);
        }
        const y = Math.round(118 - 89 * pos);
        if (!judged || lane !== target) { icon(c, 'rock', 22, laneX(target) - 11, y - 11); icon(c, 'spiral', 14, laneX(target) - 7, y - 7, { n: '#fff0c4' }); }
        A.draw(c, spr('l_shiro'), motion.matches ? 0 : Math.floor(time * 6) % 3, laneX(lane) - 16, 25);
        if (judged && lane === target) icon(c, 'sparkle', 14, laneX(lane) + 11, 44);
      },
      hint: () => 'A ←        → B', status: () => got + '/' + total, done: () => rows >= total, score: () => got,
    }, (n) => jobResult(n, total));
  }
  function foodFactory() {
    const total = 8, batches = Array.from({ length: total }, (_, i) => (i + irnd(2)) % 3 !== 0);
    batches[0] = true; batches[1] = false;
    let x = W + 8, round = 0, removed = false, got = 0, arm = 0;
    trainingRound('Food Factory', 'Press A, B or tap when a burnt item is above the arm. Let fresh food pass.', 'B', {
      update(dt) {
        arm = Math.max(0, arm - dt);
        x -= dt * 76;
        if (x >= -12) return;
        if (batches[round] === removed) { got++; snd.coin(); }
        x = W + 8; removed = false; round++;
      },
      press() {
        arm = 0.24;
        if (!removed && Math.abs(x - 80) < 14) { removed = true; batches[round] ? snd.good() : snd.no(); }
      },
      draw(c) {
        put(c, 'l_bg3', 0, 0, 0);
        bar(c, 58, 22, 44, 10, '#546e82');
        bar(c, 62, 30, 36, 4, '#88a8bc');
        bar(c, 4, 76, 152, 13, '#314760');
        const roll = motion.matches ? 0 : Math.floor(time * 18) % 14;
        for (let i = 0; i < 12; i++) bar(c, 6 + ((i * 14 - roll + 168) % 154), 79, 6, 6, '#a1c7ce');
        bar(c, 75, arm ? 57 : 85, 10, arm ? 41 : 13, '#efc885');
        bar(c, 67, arm ? 56 : 83, 26, 6, '#916949');
        if (!removed) {
          const burnt = batches[round];
          icon(c, 'bun', 24, x - 12, 53, burnt ? { o: '#4c393c', O: '#302d38', n: '#292a32', g: '#6c5652' } : undefined);
          if (burnt) { c.fillStyle = '#454457'; c.fillRect(Math.round(x - 3), 46, 2, 4); c.fillRect(Math.round(x + 2), 42, 2, 4); }
        }
      },
      hint: () => 'A or B: Lift', status: () => got + '/' + total, done: () => round >= total, score: () => got,
    }, (n) => jobResult(n, total));
  }
  // Four adjacent slices of one guide-drawn horizon. The reference strip stays visible while sorting.
  function organizeBooks() {
    const books = [2, 0, 3, 1], sky = ['#8386c7', '#e6a6be', '#ffd992', '#b6e1dc'];
    let pair = 0, moves = 0;
    function spine(c, id, x, y, w, h) {
      c.fillStyle = sky[id]; c.fillRect(x, y, w, h);
      for (let i = 0; i < w; i++) {
        const offset = (id + i / w) / 4;
        const depth = Math.round(h * (0.48 - 0.23 * Math.sin(offset * 8.5)));
        c.fillStyle = '#405c70'; c.fillRect(x + i, y + h - depth, 1, depth);
      }
    }
    const correct = () => books.filter((id, i) => id === i).length;
    trainingRound('Organize Documents', 'Rebuild the picture on the shelf. A selects the next pair. B swaps those neighbors. Correct books glow.', 'lr', {
      press(b) {
        if (b === 'A') { pair = (pair + 1) % 3; snd.key(); return; }
        [books[pair], books[pair + 1]] = [books[pair + 1], books[pair]];
        moves++; snd.step(correct());
      },
      draw(c) {
        put(c, 'l_bg2', 0, 0, 0);
        for (let i = 0; i < 4; i++) {
          spine(c, i, 52 + 14 * i, 28, 14, 14);
          const x = 17 + 32 * i;
          c.fillStyle = books[i] === i ? '#f7e293' : '#344158';
          c.fillRect(x - 2, 47, 30, 45);
          spine(c, books[i], x, 50, 26, 37);
        }
        bar(c, 11, 92, 138, 5, '#536277');
        const x = 15 + pair * 32;
        c.fillStyle = NAVY; c.fillRect(x, 98, 62, 3); c.fillRect(x, 95, 3, 5); c.fillRect(x + 59, 95, 3, 5);
      },
      hint: () => 'A: Pair   B: Swap', status: () => correct() + '/4', done: () => correct() === 4 || moves >= 16, score: correct,
    }, (n) => jobResult(n, 4));
  }
  function cleanItems() {
    const tools = ['bottle', 'cup', 'bowl', 'glove', 'shield', 'bottle'];
    let x = 80, y = 22, dirt = 3, last = '', round = 0, got = 0;
    trainingRound('Clean Items', 'A moves the sponge left and B moves it right. When a tool reaches the center, alternate A and B to scrub.', 'rub', {
      update(dt) {
        y += dt * 30;
        if (y < 106) return;
        if (!dirt) { got++; snd.coin(); }
        round++; y = 22; dirt = 3; last = '';
      },
      press(b) {
        x = clamp(x + (b === 'A' ? -7 : 7), 32, 128);
        if (dirt && Math.abs(x - 80) <= 19 && Math.abs(y - 70) <= 15 && b !== last) { dirt--; last = b; snd.step(3 - dirt); }
      },
      draw(c) {
        put(c, 'l_bg3', 0, 0, 0);
        bar(c, 41, 24, 78, 82, '#6d9fad');
        bar(c, 45, 26, 70, 77, '#d4f2ec');
        c.fillStyle = '#ffffff';
        c.fillRect(48, 28, 64, 2);
        icon(c, tools[round] || 'bottle', 25, 68, y - 12);
        c.fillStyle = '#75534b';
        for (let i = 0; i < dirt; i++) c.fillRect(73 + 5 * i, Math.round(y) - 3 + (i % 2) * 4, 4, 3);
        if (!dirt) icon(c, 'sparkle', 14, 91, y - 12);
        bar(c, x - 13, 72, 26, 10, '#795448'); bar(c, x - 12, 70, 24, 8, '#f0d86c');
        c.fillStyle = '#bd9547'; c.fillRect(x - 8, 73, 3, 2); c.fillRect(x + 4, 74, 3, 2);
      },
      hint: () => 'A ←   Scrub   → B', status: () => got + '/' + tools.length, done: () => round >= tools.length, score: () => got,
    }, (n) => jobResult(n, tools.length));
  }
  function watchHanatchi() {
    const total = 5;
    let cursor = 0, odd = irnd(6), round = 0, got = 0;
    trainingRound('Watch Hanatchi', 'Find the different specimen. A moves the cursor. B confirms. Guide graphics use specimen symbols.', 'lr', {
      press(b) {
        if (b === 'A') { cursor = (cursor + 1) % 6; snd.key(); return; }
        if (cursor === odd) { got++; snd.coin(); } else snd.no();
        round++; odd = irnd(6); cursor = 0;
      },
      draw(c) {
        put(c, 'l_bg4', 0, 0, 0);
        for (let i = 0; i < 6; i++) {
          const x = 17 + (i % 3) * 47, y = 27 + Math.floor(i / 3) * 38;
          bar(c, x, y, 32, 34, i === cursor ? GOLD : '#a5c1c9');
          bar(c, x + 2, y + 2, 28, 30, '#f3f5ed');
          icon(c, 'critter', 22, x + 5, y + 6);
          // A mark on every specimen: position and shape identify the odd one, even without colour.
          icon(c, i === odd ? 'star' : 'bubble', 12, x + 11, y + 10);
        }
      },
      hint: () => 'A: Next   B: Choose', status: () => got + '/' + total, done: () => round >= total, score: () => got,
    }, (n) => jobResult(n, total));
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
    const price = 800;
    const rows = () =>
      ROOMS.map((name, i) => ({
        i,
        label: name,
        right: L.room === i ? 'in use' : L.rooms.includes(i) ? 'yours' : price + 'G',
        icon: () => A.liteIcon(stationIcons[i], 16, 16, 1),
      }));
    list(rows(), {
      headIcon: 'l_pc',
      coin: true,
      title: 'Room shop',
      right: () => L.gp + 'G',
      foot: () => 'B: preview room',
      onPick(r, i, scene) {
        const owned = L.rooms.includes(i);
        const apply = i !== L.room && (owned || L.gp >= price);
        const action = i === L.room ? 'In use' : owned ? 'B: use room' : apply ? 'B: buy ' + price + 'G' : 'Need ' + (price - L.gp) + 'G';
        const preview = {
          kind: 'full',
          draw(c) {
            room(c, i);
            box(c, 2, 2, W - 4, 20, 'box24');
            put(c, 'l_pc', 0, 6, 4);
            txt(c, r.label, 24, 4, NAVY);
            put(c, 'gcoin', 0, W - 11 - txtW(L.gp + 'G') - 16, 4);
            txt(c, L.gp + 'G', W - 8, 4, PINK, { align: 'right' });
            box(c, 2, H - 24, W - 4, 22, 'box24');
            txt(c, 'C: back', 8, H - 21);
            txt(c, action, W - 8, H - 21, apply ? NAVY : PINK, { align: 'right' });
          },
          tap(x, y) {
            if (y >= H - 24) preview.press(x < 62 ? 'C' : 'B');
            return true;
          },
          press(b) {
            if (b === 'A') return;
            if (b === 'B' && !owned && !apply) return (snd.no(), tell(action + ' more for this room. C goes back.'));
            if (b === 'B' && apply) {
              if (!owned) { L.gp -= price; L.rooms.push(i); snd.coin(); }
              L.room = i;
              T.save();
              scene.set(rows());
            } else snd.back();
            pop(preview);
            if (b === 'B' && apply) tell(r.label + ' room in use. ' + L.gp + ' Gotchi Points.');
          },
          describe: () => r.label + ' room. ' + action + '. C goes back.',
        };
        push(preview);
        tell(preview.describe());
      },
    });
  }

  // My Lab manual, p. 29: watch the lights, wait for the countdown, then repeat the sequence.
  // The shortcut tiles let a player enter the same chord with one finger. No shell or Garden record is changed.
  function playdatePractice() {
    const keys = ['A', 'B', 'C'], masks = [1, 2, 4, 3, 5, 6];
    const maskName = (mask) => keys.filter((k, i) => mask & (1 << i)).join('+');
    const position = (i) => [6 + (i % 3) * 50, 42 + Math.floor(i / 3) * 36, 47, 31];
    let phase = 'ready', round = 0, sequence = [], at = 0, timer = 0, pending = 0, chordTime = 0, hit = 0;
    function showRound() {
      sequence = Array.from({ length: round + 2 }, () => masks[irnd(3)]);
      if (round === 1) sequence[1] = masks[3 + irnd(3)];
      if (round === 2) sequence[2] = masks[4 + irnd(2)];
      at = 0; timer = 0; pending = 0; phase = 'lights';
      tell('Watch. ' + maskName(sequence[at]) + '.'); snd.step(at);
    }
    function answer(mask) {
      pending = 0;
      if (phase !== 'answer') return;
      if (mask !== sequence[at]) {
        phase = 'retry'; snd.no(); tell('That step was ' + maskName(sequence[at]) + '. Tap or press B to watch the same sequence again.'); return;
      }
      snd.step(at); at++;
      if (at < sequence.length) { tell('Step ' + (at + 1) + ' of ' + sequence.length + '.'); return; }
      hit++; round++;
      if (round < 3) { phase = 'next'; tell('Sequence matched. Tap or press B for the next one.'); }
      else { phase = 'result'; snd.good(); tell('All three practice sequences matched. Tap or press B to finish.'); }
    }
    const scene = {
      kind: 'full', busy: true,
      update(dt) {
        if (phase === 'answer' && pending) { chordTime += dt; if (chordTime >= 0.22) answer(pending); }
        if (phase !== 'lights' && phase !== 'countdown') return;
        timer += dt;
        if (phase === 'lights' && timer >= 0.9) {
          at++; timer = 0;
          if (at < sequence.length) { tell('Watch. ' + maskName(sequence[at]) + '.'); snd.step(at); }
          else { phase = 'countdown'; tell('Get ready. Wait for the countdown.'); }
        } else if (phase === 'countdown' && timer >= 2) {
          phase = 'answer'; at = 0; pending = 0;
          tell('Your turn. Repeat the lights with A, B and C. Tap a combination to enter it in one touch.');
        }
      },
      press(k) {
        if (phase === 'answer') {
          const mask = 1 << keys.indexOf(k);
          if (pending & mask) answer(pending);
          if (phase !== 'answer') return;
          pending |= mask; chordTime = 0;
          if (pending === 7) answer(pending);
          return;
        }
        if (phase === 'lights' || phase === 'countdown') return;
        if (k === 'C' || (phase === 'result' && k === 'B')) { snd.back(); pop(scene); return; }
        if (k !== 'B') return;
        if (phase === 'retry') { at = 0; timer = 0; phase = 'lights'; tell('Watch. ' + maskName(sequence[0]) + '.'); snd.step(0); }
        else showRound();
      },
      tap(x, y) {
        if (phase !== 'answer') { scene.press('B'); return true; }
        const i = masks.findIndex((_, j) => {
          const [left, top, w, h] = position(j);
          return x >= left && x < left + w && y >= top && y < top + h;
        });
        if (i !== -1) answer(masks[i]);
        return true;
      },
      draw(c) {
        put(c, 'l_bg4', 0, 0, 0);
        box(c, 2, 2, W - 4, 20, 'box24'); txt(c, 'Playdate practice', 8, 4, NAVY);
        txt(c, hit + '/3', W - 8, 4, PINK, { align: 'right' });
        if (phase === 'answer') {
          label(c, 'Step ' + (at + 1) + ' of ' + sequence.length, 80, 24, { align: 'center' });
          masks.forEach((mask, i) => {
            const [x, y, w, h] = position(i);
            bar(c, x, y, w, h, '#364665'); bar(c, x + 2, y + 2, w - 4, h - 4, mask === pending ? GOLD : '#edf2ec');
            txt(c, maskName(mask), x + w / 2, y + 5, NAVY, { align: 'center' });
          });
        } else {
          const lights = phase === 'lights' && timer < 0.69 ? sequence[at] : 0;
          keys.forEach((k, i) => {
            const x = 20 + i * 46, on = lights & (1 << i);
            bar(c, x, 45, 29, 29, on ? GOLD : '#425169'); bar(c, x + 3, 48, 23, 23, on ? '#fff4ae' : '#c3d3dd');
            txt(c, k, x + 15, 51, NAVY, { align: 'center' });
            if (on) bar(c, x + 7, 37, 15, 3, '#ffef92');
          });
          const cue = phase === 'lights' ? 'Watch the lights' : phase === 'countdown' ? 'Ready... ' + Math.ceil(2 - timer) :
            phase === 'retry' ? 'B: Try again' : phase === 'next' ? 'B: Next round' : phase === 'result' ? 'Matched!  B: Finish' : 'Tap or B: Start';
          label(c, cue, 80, 95, { align: 'center', color: GOLD });
        }
      },
      describe: () => 'Playdate practice. Watch the lights and wait for the countdown. Repeat the sequence with A, B and C. Lit buttons go together. Press B to start.',
    };
    push(scene); tell(scene.describe());
  }
  /* ---------- Connection: crafted toys go to the Paradise shells, one way ---------- */
  function connection() {
    menu([['Send item', sendItem], ['Playdate practice', playdatePractice]]);
  }
  function sendItem() {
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
                docking(r.m.name, row.it);
              },
            },
          );
        },
      },
    );
  }
  function docking(model, item) {
    let elapsed = 0,
      resolved = false;
    const duration = 1.8,
      colors = ['#ef8eb0', '#8ccfe1', PAINT[Number(item.key.split(':')[3])] || '#78cfc0'];
    const finish = () => {
      if (resolved) return;
      resolved = true;
      pop(scene);
      message('Sent the ' + item.name + ' to ' + model + '. Find new toys in its Lab shop. Toys you already own show the new design.');
    };
    const scene = {
      kind: 'full',
      update(dt) {
        elapsed += dt;
        if (elapsed >= duration) finish();
      },
      draw(c) {
        c.fillStyle = '#dff1e7';
        c.fillRect(0, 0, W, H);
        c.fillStyle = '#c1e1dc';
        c.fillRect(0, 0, W, 24);
        txt(c, 'Docking Simulation', W / 2, 5, NAVY, { align: 'center' });
        const progress = motion.matches ? 1 : clamp(elapsed / 1.35, 0, 1),
          flow = motion.matches ? 0 : Math.floor(elapsed * 10) % 6;
        [24, 69, 114].forEach((x, i) => {
          c.fillStyle = '#87aaa9';
          c.fillRect(x - 2, 34, 25, 50);
          c.fillStyle = '#f7fff0';
          c.fillRect(x, 36, 21, 46);
          const height = Math.round(34 * clamp(progress * 1.25 - i * 0.08, 0, 1));
          c.fillStyle = colors[i];
          c.fillRect(x + 2, 77 - height, 17, height);
          c.fillStyle = '#d3efdf';
          c.fillRect(x + 1, 34, 19, 3);
          c.fillStyle = '#61868b';
          c.fillRect(x + 7, 31, 7, 3);
        });
        c.fillStyle = '#6f9c9b';
        c.fillRect(34, 87, 92, 3);
        c.fillRect(78, 84, 4, 8);
        c.fillStyle = '#6ebfbd';
        c.fillRect(68, 91, 24, 15);
        c.fillStyle = '#e6fff0';
        c.fillRect(71, 93, 18, 11);
        c.fillStyle = '#85d4c2';
        c.fillRect(73, 99 - Math.round(4 * progress), 14, Math.round(4 * progress));
        if (!motion.matches) {
          for (let i = 0; i < 3; i++) {
            const x = 39 + ((flow + i * 2) % 6) * 15;
            c.fillStyle = colors[i];
            c.fillRect(x, 87, 3, 2);
          }
          c.fillStyle = '#fff3bd';
          c.fillRect(66 + flow % 4, 95 - flow % 3, 2, 2);
          c.fillRect(89 - flow % 4, 99 - flow % 3, 2, 2);
        }
        label(c, motion.matches ? 'Mix ready' : 'Mixing…', W / 2, 112, { align: 'center', color: NAVY });
      },
      press() {
        snd.key();
        finish();
      },
      describe: () => 'Docking Simulation. Three tubes are mixing. Press any button to continue.',
    };
    push(scene);
    tell(scene.describe());
  }

  /* ---------- First start ---------- */
  // Our cover is a field notebook with a specimen under a hand lens.
  // The two original guide screens are still readable with motion turned off.
  function notebookCover(c) {
    c.fillStyle = '#203c4a';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#294855';
    for (let x = 8; x < W; x += 12) {
      for (let y = 6; y < H; y += 12) c.fillRect(x, y, 1, 1);
    }
    c.fillStyle = '#142d3a';
    c.fillRect(32, 15, 101, 86);
    c.fillStyle = '#8ba39e';
    c.fillRect(29, 10, 98, 87);
    c.fillStyle = '#f7e8bd';
    c.fillRect(32, 88, 94, 7);
    c.fillStyle = '#d8c698';
    c.fillRect(36, 91, 88, 1);
    c.fillStyle = '#39716d';
    c.fillRect(27, 10, 99, 80);
    c.fillStyle = '#8ac2a9';
    c.fillRect(37, 10, 2, 80);
    c.fillStyle = '#f9cd78';
    c.fillRect(107, 10, 7, 15);
    c.fillRect(107, 25, 2, 2);
    c.fillRect(112, 25, 2, 2);
    txt(c, 'My Lab', 75, 17, WHITE, { align: 'center' });
    c.fillStyle = '#294955';
    c.fillRect(51, 36, 53, 43);
    c.fillStyle = '#fff3ce';
    c.fillRect(53, 38, 49, 39);
    const lens = A.liteIcon('bubble', 34, 34, 1, { b: '#356775', w: '#acd9d3' });
    A.draw(c, lens, 0, 58, 39);
    A.draw(c, A.liteIcon('leaf', 15, 15, 1), 0, 68, 47);
    c.fillStyle = '#356775';
    for (let k = 0; k < 6; k++) c.fillRect(84 + k, 62 + k, 4, 4);
  }
  function boot() {
    let phase = 0;
    const scene = {
      kind: 'full',
      busy: true,
      draw(c) {
        const art = spr(phase ? 'l_logo' : 'l_title');
        if (!art.lite) A.draw(c, art, 0, 0, 0);
        else if (phase) {
          drawRoom(c);
          A.draw(c, spr('l_coatbig'), 0, 14, 34);
          A.draw(c, spr('l_shirobig'), 3, 84, 36);
          box(c, 2, 2, W - 4, 20, 'box24');
          txt(c, 'Researcher’s room', W / 2, 4, NAVY, { align: 'center' });
        } else notebookCover(c);
        label(c, K.touchy ? 'Tap or press B' : 'Press B', W / 2, phase && art.lite ? 69 : 108, { align: 'center', color: GOLD });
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
    else if (!t && L && guest()) say(charName(guest().id) + ' is visiting. Tap your guest or press B to play. A opens the menu.');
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
    if (L !== T.store.lab) return simHub.changedElsewhere('sim-lab');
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
    if (b === 'B') return guest() ? playWith(guest()) : card();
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
      if (!e.repeat) touch.keyboardDown(k.toUpperCase());
    } else if (k === 'enter' && !e.target.closest('button, a')) { if (!e.repeat) press('B'); }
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
      tap: (p) => press(guest() && p.x > 106 && p.y > 65 ? 'B' : 'A'),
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
        ['Tap', 'to open menus or choose'],
        ['Drag', 'to scroll a list'],
        ['Swipe right', 'to go back'],
        ['In games', 'tap, hold or rub'],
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
          ['bag', 'Crafts use a single practice price. On My Lab, buy materials at the Computer and decorate your researcher card under User Info.'],
          ['target', 'The screen works by touch too: <b>tap</b> it for the menu and to choose, <b>drag</b> through a list, <b>swipe right</b> to go back. In games, tap, hold or rub the screen.'],
          ['heart', 'Connection includes Playdate practice. Watch the A/B/C lights, then repeat them after the countdown.'],
          ['leaf', 'Meet a Tama twice to invite it to the Garden. Invite one resident to your Room to play and collect its treasures.'],
          ['info', 'Controls and field routes follow Bandai’s My Lab manual. The guide lets you choose games for practice. Round lengths, rewards, researcher levels and exact encounter odds are estimates.'],
        ]) + sourceLink(PLAY_BOOKS.companion + '#page=11', 'Bandai · My Lab manual') +
        '<p class="muted">Keys: A, B, C · arrow keys move through lists. Saved in this browser.</p>',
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
      s = clamp(Math.min(wide / W, tall / H), 1.4, 3);
    stageEl.style.width = Math.floor(W * s) + 'px';
  }
  function mount(el) {
    unmount();
    root = el;
    view = el.querySelector('.ts-screen');
    stageEl = el.querySelector('.ts-bezel');
    sayEl = el.querySelector('.ts-say');
    vg = view.getContext('2d');
    T.refreshSaved();
    if (!T.store.lab || T.store.lab.v !== 1) T.store.lab = fresh();
    L = T.store.lab;
    L.level = levelOf(L.log.length);
    time = 0;
    stack = [];
    offs.push(touch.bindButtons(el, on));
    on(document, 'keydown', onKey);
    on(window, 'resize', fit);
    if (window.ResizeObserver) {
      const sizeWatch = new ResizeObserver(fit);
      sizeWatch.observe(sheetBody.querySelector('.sheet-top'));
      offs.push(() => sizeWatch.disconnect());
    }
    on(el, 'pointerdown', (e) => {
      if (e.pointerType === 'touch') K.touchy = true;
    });
    on(window, 'pagehide', T.saveNow);
    // The screen answers touch (and a mouse), as well as the buttons.
    offs.push(simTouch.attach(view, touch));
    on(el.querySelector('.ts-coach'), 'click', unCoach);
    offs.push(A.onChange(() => (A.warm(FW), tell(A.has(FW) ? 'Device graphics loaded.' : 'Guide graphics.'))));
    A.warm(FW);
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
    unmount,
    craftSprite,
    // For tools/check-sim.py.
    debug: {
      get open() { return !!root; }, get L() { return L; }, get top() { return top(); }, get stack() { return stack; }, press, turn, held,
      meet, eggHunt, huntPicker, flight, garden, craftRoom, job, jobPicker, clear() { stack = []; }, get walkers() { return walkers; },
      step(dt, paint = true) { update(dt); if (root && paint) render(); },
    }, // prettier-ignore
  };
})();
