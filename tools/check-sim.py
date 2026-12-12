#!/usr/bin/env python3
"""Shell simulator check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-sim.py [light|dark] [port]

Opens every simulator the way a visitor would, on a phone-sized screen, with guide graphics
(no sprite pack). For each of the seven shells it checks that:

  - the simulator opens from its link, fits the sheet and paints its screen;
  - the first start works with the three buttons: name the planet, the Egg Bang, the egg;
  - the four zoom levels, the pop-up menus and Lab mode open, and feeding fills Hunger;
  - the care screens that follow the device work with the buttons and the dial: the zoom gauge, the two status
    pages, an illness of five germs, Clean Poop, Clean Tama and the Golden Peach among the snacks;
  - the device rules work through the menus: a Kid's food makes a named food cell, a sleeping Tama can be fed and
    its field cleaned, a Kid keeps its character when it changes field while a grown Tama cannot move, and a
    playdate keeps hearts and ends in a family for both shells;
  - every Tama Play game and every Lab minigame on that shell's menus starts and always ends,
    with a simple robot pressing buttons;
  - a Tama raised with care grows into an adult, and the planet level rises.

Then it opens My Lab: an Egg Hunt, a Tama Search that brings a Tama to the Garden, a toy made in
the Craft Room and sent to Pink Land, where it must arrive. Nothing may log a script error.

Ends with "problems: 0" when all is well. Takes about two minutes.
Needs Python Playwright with Chromium. The rules themselves have their own check: node tools/check-sim-rules.mjs
"""
import sys
from playwright.sync_api import sync_playwright

THEME = sys.argv[1] if len(sys.argv) > 1 else "light"
PORT = sys.argv[2] if len(sys.argv) > 2 else "8766"
URL = "http://localhost:%s/" % PORT
SHELLS = ["pink", "blue", "purple", "jade", "orange", "white", "neon"]

HELP = r"""
window.__sim = {
  // Run the simulator forward faster than real time.
  run(secs) { const D = tamaSim.debug; for (let i = 0; i < secs * 30; i++) D.step(1 / 30); },
  clear() { tamaSim.kit.clearScenes(); tamaSim.debug.queue.length = 0; tamaSim.debug.S.notes = []; },
  painted(sel) {
    const cv = document.querySelector(sel), c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height).data, seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 97) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
    return seen.size;
  },
  // Midday in the game, so the Tama is awake. Always the same moment: the first noon at or after the time this
  // page opened. Never an earlier one: the game's clock would then stand before the egg was laid, and nothing would
  // hatch (this check used to pick today's noon, and so only passed when run in the morning).
  noonAt: 0,
  noon() {
    const S = tamaSim.debug.S;
    if (!this.noonAt) { const d = new Date(); if (d.getHours() >= 12) d.setDate(d.getDate() + 1); d.setHours(12, 0, 0, 0); this.noonAt = d.getTime(); }
    S.clock = this.noonAt;
    if (S.tama) { S.tama.asleep = false; S.tama.nap = 0; }
  },
  // A robot plays one game to the end: random buttons, about four a second.
  play(kind, id, limit) {
    const D = tamaSim.debug; this.clear(); this.noon();
    if (kind === 'tama') tamaSim.games[id](); else { tamaSim.labStart(id); D.press('B'); }
    let t = 0, n = 0;
    while (D.stack.length && t < limit) {
      if (n % 8 === 0) D.press('ABC'[Math.floor(Math.random() * (kind === 'tama' ? 2 : 3))]);
      if (n % 13 === 0) D.turn(Math.random() < 0.5 ? 1 : -1);
      D.step(1 / 30); t += 1 / 30; n++;
    }
    const ended = !D.stack.length; this.clear();
    // The robot's last dial turn can start a zoom as the game closes, and the device ignores buttons while it
    // zooms. Let it finish, so the next game's first press counts (a GitHub run once failed on this).
    this.run(0.7); this.clear();
    return ended ? '' : id + ' did not end in ' + limit + ' s';
  },
  // The keys a Baby is offered in the Food menu, opened with the buttons from Tama view.
  babyMenu() {
    const D = tamaSim.debug; this.clear(); this.noon();
    D.goZoom(2); this.run(1.2); this.clear();
    D.press('A'); D.press('B');
    const rows = D.top && D.top.kind === 'list' ? D.top.rows.map((r) => r.key) : ['no Food list'];
    this.clear(); return rows;
  },
  // Raise a Kid where the planet is, send the Shirotamas to each site from the Field menu, check that the list said
  // which food cells the site finds, then feed the Kid one find from the Food menu: its food cell must fill.
  huntChain() {
    const D = tamaSim.debug, S = D.S, T = TSIM, out = [];
    this.clear(); this.noon();
    const t = T.newEgg(S); t.stage = 'baby'; t.cells = { [S.field]: 4 }; t.ready = S.field; T.hatchKid(S);
    if (S.tama.stage !== 'kid') return ['no Kid'];
    S.planet.level = Math.max(1, S.planet.level);
    T.HUNT_SITES.forEach((site, row) => {
      S.huntFree = 1; S.food = {}; S.tama.hunger = 5; S.tama.pts = [0, 0, 0]; S.tama.icons = []; S.tama.fpt = {};
      D.goZoom(1); this.run(1.2); this.clear();
      D.press('A'); D.press('A'); D.press('B');
      const list = D.top;
      if (!list || list.kind !== 'list' || list.rows.length !== 2) return out.push(site + ': no Egg Hunt list');
      for (let k = 0; k < row; k++) D.press('A');
      const note = list.rows[row].note;
      D.press('B'); this.run(0.5); D.press('B'); this.run(3); D.press('B'); this.run(0.2); this.clear();
      // A perfect hunt on Orange Tropics or White Glacier can add a Golden Peach. It belongs to no food cell.
      if (S.food.peach && T.SHELLS[S.shell].family !== 'late') out.push(site + ': a Golden Peach turned up on ' + S.shell);
      const finds = Object.keys(S.food).filter((k) => k !== 'peach');
      if (!finds.length) return out.push(site + ': the hunt found no food');
      for (const k of finds) {
        const info = T.foodInfo(S, k), cell = FOOD_CELLS[info.field][info.cell].cell.replace(/^(Tropical|Frozen) /, '').split(' / ')[0];
        if (info.field !== S.tama.field || !note.includes(cell.slice(0, 4))) out.push(site + ': found ' + info.name + ', not on the list "' + note + '"');
      }
      D.goZoom(2); this.run(1.2); this.clear();
      D.press('A'); D.press('B');
      const food = D.top, at = food && food.rows ? food.rows.findIndex((r) => r.key === finds[0]) : -1;
      if (at < 0) return out.push(site + ': a find was missing from the Food menu');
      for (let k = 0; k < at; k++) D.press('A');
      D.press('B'); this.run(3); this.clear();
      const info = T.foodInfo(S, finds[0]);
      if (S.tama.pts[info.cell] !== info.points) out.push(site + ': feeding ' + info.name + ' gave ' + S.tama.pts + ', expected ' + info.points + ' in cell ' + info.cell);
    });
    return out;
  },
  // Clean Tama with a sprite pack in use: through the menu, eight scrubs with the buttons and the dial. In every frame
  // the Tama is drawn, and nothing bigger than the 32 x 32 sponge is drawn over it (the pack's "tub" and "bubbles"
  // pictures were, before December 11). A picture still on its way counts: it would cover the Tama a moment later.
  // Returns what went wrong, one line each.
  bathWithPack() {
    const D = tamaSim.debug, S = D.S, T = TSIM, A = simArt, out = [];
    this.clear(); this.noon();
    Object.assign(S.tama, { ill: 0, squat: 0, asleep: false, poopAt: S.clock + 864e5, call: { hunger: 0, happy: 0 } });
    S.tama.washAt = S.clock - T.TUNE.dirt * T.MIN - 60000;
    D.goZoom(2); this.run(1.2); this.clear();
    // One frame: what is drawn, in order. 'tama' marks the Tama itself.
    const frame = () => {
      const real = A.draw, realChar = A.drawChar, seen = [];
      A.draw = function (c, s) { seen.push(s); return real.apply(this, arguments); };
      A.drawChar = function (c, f, id) { if (id === S.tama.id) seen.push('tama'); return realChar.apply(this, arguments); };
      try { D.step(1 / 30); } finally { A.draw = real; A.drawChar = realChar; }
      return seen;
    };
    const look = (when) => {
      const seen = frame(), at = seen.indexOf('tama');
      if (at < 0) return out.push('clean tama ' + when + ': the Tama was not drawn');
      const over = seen.slice(at + 1).filter((s) => s !== 'tama' && s.w * s.h > 32 * 32);
      if (over.length) out.push('clean tama ' + when + ': ' + over.map((s) => s.w + ' x ' + s.h).join(', ') + ' drawn over the Tama');
    };
    D.press('A');
    for (let k = 0; k < 12 && D.top && D.top.kind === 'menu' && !D.top.describe().startsWith('Menu: Clean Tama.'); k++) D.press('A');
    if (!D.top || D.top.kind !== 'menu') return ['clean tama: no menu in Tama view'];
    D.press('B');
    this.run(0.3);
    if (!D.top || !/scrub/.test(D.top.describe ? D.top.describe() : '')) return ['clean tama: did not start: ' + (D.top && D.top.describe ? D.top.describe() : 'nothing on screen')];
    look('before the first scrub');
    ['A', 'B', 'dial', 'A', 'B', 'dial', 'A'].forEach((k, i) => {
      if (k === 'dial') D.turn(1); else D.press(k);
      this.run(0.2);
      look('after scrub ' + (i + 1));
    });
    D.press('B');
    this.run(0.5);
    look('as it shines');
    let secs = 0;
    while (T.dirty(S) && secs < 6) { this.run(0.25); secs += 0.25; }
    if (T.dirty(S) || !/All clean/.test(D.top && D.top.describe ? D.top.describe() : '')) out.push('clean tama: eight scrubs did not end in a clean Tama');
    this.clear();
    return out;
  },
  // Every picture drawn in one frame, as [sprite, frame, x, y]. Text is drawn apart and is not listed.
  drawn() {
    const A = simArt, real = A.draw, out = [];
    A.draw = function (c, s, f, x, y) { out.push([s, f, x, y]); return real.apply(this, arguments); };
    try { tamaSim.debug.step(1 / 30); } finally { A.draw = real; }
    return out;
  },
  // Cell view over three seconds: the frames of the device's cell picture, how many of the Tama's field cells show,
  // and the box that all the small cells stay in.
  cellView(fw) {
    const S = tamaSim.debug.S, A = simArt, bg = A.role(fw, 'cellbg'), field = A.field.cell(fw, S.tama.field);
    const frames = new Set(), xs = [], ys = []; let fieldCells = -1, small = 0;
    for (let k = 0; k < 90; k++) {
      const calls = this.drawn();
      for (const [s, f, x, y] of calls) {
        if (s === bg) frames.add(f);
        else if (s.w === 16 && s.h === 16) { xs.push(x); ys.push(y); if (!k) small++; }
      }
      if (!k) fieldCells = calls.filter(([s]) => s === field).length;
    }
    return { frames: [...frames], fieldCells, small, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] };
  },
  // The box the Tama's picture covers while it walks for `secs` seconds at the zoom level petPrep chose:
  // [left, top, right, bottom]. A happy Tama with nowhere else to be strolls the whole time, and no other Tama is
  // released into the field. Call petPrep first and give a sprite pack's pictures a moment to arrive.
  petPrep(lv) {
    const D = tamaSim.debug, S = D.S;
    this.clear(); this.noon(); S.released = {}; S.placed = {}; S.poops = []; D.toys.clear();
    Object.assign(S.tama, { hunger: 20, happy: 20, ill: 0, squat: 0, poopAt: S.clock + 864e5, call: { hunger: 0, happy: 0 } });
    // Arriving at Field view is what sends the released Tamas home, so arrive afresh. A Kid keeps its character from
    // field to field now, so a visitor left over from groundPrep would be counted as the Tama itself.
    if (D.zoom === lv) { D.goZoom(lv === 2 ? 1 : 2); this.run(1.2); this.clear(); }
    D.goZoom(lv); this.run(1.2); this.clear();
  },
  // Wide Outside Toys (crossing toy_bridge from -34 to +34 px, or chasing toy_bigball across the field) must keep the
  // active Tama inside the 128-px Field screen even when approached from the camera's right margin.
  wideToysStayOnScreen() {
    const D = tamaSim.debug, S = D.S, p = D.pet, ctl = D.toys, old = S.placed[S.field];
    ctl.clear();
    try {
      S.placed[S.field] = ['toy_bridge', null, null, null];
      const bridge = ctl.sync()[0];
      D.focus = [0, 0];
      for (let i = 0; i < 40; i++) D.camera();
      D.focus = null;
      p.x = bridge.x; p.y = bridge.y;
      [p.x, p.y] = ctl.offer(p, 1); p.tx = p.x; p.ty = p.y; ctl.arrive(p);
      p.play.dur = 10; p.play.t = 4.95;
      const crossBox = this.petBox(0.1);
      ctl.clear();
      S.placed[S.field] = [null, 'toy_bigball', null, null];
      const ball = ctl.sync()[0];
      D.focus = [0, 0];
      for (let i = 0; i < 40; i++) D.camera();
      D.focus = null;
      p.x = ball.x; p.y = ball.y;
      [p.x, p.y] = ctl.offer(p, 1); p.tx = p.x; p.ty = p.y; ctl.arrive(p);
      p.x = Math.min(480, ball.x + 48); p.y = ball.y; ball.ball.x = p.x; ball.ball.y = p.y;
      const kickBox = this.petBox(0.1);
      return [crossBox, kickBox];
    } finally {
      D.focus = null;
      ctl.clear();
      S.placed[S.field] = old;
    }
  },
  petBox(secs) {
    const S = tamaSim.debug.S, A = simArt, real = A.drawChar, box = [999, 999, -999, -999];
    A.drawChar = function (c, fw, id, p, x, y, o) {
      if (id === S.tama.id) {
        const size = o && o.small ? 32 : 64;
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x + size); box[3] = Math.max(box[3], y + size);
      }
      return real.apply(this, arguments);
    };
    try { this.run(secs); } finally { A.drawChar = real; }
    return box;
  },
  // A rightward approach leaves the Balance Ball's seat at the camera's right margin. When the Kid
  // falls off, its feet land 23 pixels to the right and 33 below the seat. Measure its actual portrait.
  balanceBallDismount() {
    const D = tamaSim.debug, S = D.S, p = D.pet, ctl = D.toys, old = S.placed[S.field];
    if (D.wanderers.length) throw new Error('A released Tama would be counted in the dismount check');
    ctl.clear();
    try {
      S.placed[S.field] = [null, null, 'toy_ball', null];
      const ball = ctl.sync()[0];
      D.focus = [0, 0];
      for (let i = 0; i < 40; i++) D.camera();
      D.focus = null;
      p.x = ball.x; p.y = ball.y;
      [p.x, p.y] = ctl.offer(p, 1);
      p.tx = p.x; p.ty = p.y;
      ctl.arrive(p);
      p.play.dur = 14;
      // With reduced motion the rider stays on top until the final dismount. Sample its last frame.
      p.play.t = matchMedia('(prefers-reduced-motion: reduce)').matches ? 13.96 : 5;
      return this.petBox(1 / 30);
    } finally {
      D.focus = null;
      ctl.clear();
      S.placed[S.field] = old;
    }
  },
  // The Field view of field `fid` with four toys, six poops and three visiting Tamas. Call groundCheck after the
  // pictures have had a moment to arrive: it walks everyone for `secs` seconds and reports where they went.
  groundPrep(fid) {
    const D = tamaSim.debug, S = D.S, t = S.tama;
    this.clear(); this.noon();
    if (!S.fields.includes(fid)) S.fields.push(fid);
    if (S.field !== fid) TSIM.switchField(S, fid);
    Object.assign(t, { hunger: 20, happy: 20, ill: 0, squat: 0, asleep: false, poopAt: S.clock + 864e5, call: { hunger: 0, happy: 0 } });
    S.placed[fid] = ['toy_ball', 'toy_horse', 'toy_balloon', 'toy_parasol'];
    S.poops = [0.12, 0.5, 0.88].flatMap((x) => [0.2, 0.8].map((y) => ({ field: fid, x, y, at: S.clock, dark: false })));
    S.released[fid] = [0, 1, 2].map(() => ({ id: t.id, eyes: 0 }));
    D.goZoom(1); this.run(1.2); this.clear();
  },
  groundCheck(secs) {
    const D = tamaSim.debug, S = D.S, g = D.ground(), out = { device: g.device, field: S.field, off: [], x: [999, -999], y: [999, -999], sx: [999, -999], sy: [999, -999] };
    // On a device picture, also measured against the traced outline itself.
    const a = g.device ? D.GROUND[S.field].area : null;
    const traced = (x, y) => {
      if (!a) return true;
      let hit = false;
      for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2)
        if ((a[i + 1] > y) !== (a[j + 1] > y) && x < ((a[j] - a[i]) * (y - a[i + 1])) / (a[j + 1] - a[i + 1]) + a[i]) hit = !hit;
      return hit;
    };
    for (let i = 0; i < secs * 10; i++) {
      Object.assign(S.tama, { hunger: 20, happy: 20, asleep: false, squat: 0 });
      // This walk is about roaming: the shell's own Tama keeps walking rather than stopping to play on a toy
      // (the released Tamas still play; the toy checks below cover play).
      if (D.pet.play) D.toys.stop(D.pet);
      D.step(0.1);
      const p = D.pet, c = D.camera();
      for (const o of [p, ...D.wanderers]) if (!g.inside(o.x, o.y) || !traced(o.x, o.y)) out.off.push([Math.round(o.x), Math.round(o.y)]);
      out.x = [Math.min(out.x[0], p.x), Math.max(out.x[1], p.x)]; out.y = [Math.min(out.y[0], p.y), Math.max(out.y[1], p.y)];
      out.sx = [Math.min(out.sx[0], p.x - c.x), Math.max(out.sx[1], p.x - c.x)]; out.sy = [Math.min(out.sy[0], p.y - c.y), Math.max(out.sy[1], p.y - c.y)];
    }
    out.toys = g.toys.filter(([x, y]) => !g.on(x, y) || !g.on(x, y + 8) || !traced(x, y + 8)).length;
    out.poops = S.poops.filter((q) => !g.on(...g.at(q.x, q.y)) || !traced(...g.at(q.x, q.y))).length;
    out.off = out.off.slice(0, 4);
    return out;
  },
  // The care screens that follow the device (Bandai's manuals and its captures of the screen): the zoom gauge, the
  // two status pages, an illness of five germs, Clean Poop, Clean Tama and the Golden Peach among the snacks.
  // Driven with the buttons and the dial, from a Kid. Returns what went wrong, one line each.
  careScreens() {
    const D = tamaSim.debug, S = D.S, T = TSIM, t = S.tama, out = [];
    const say = () => (D.top && D.top.describe ? D.top.describe() : '');
    const ready = () => {
      this.clear(); this.noon();
      Object.assign(t, { ill: 0, squat: 0, asleep: false, poopAt: S.clock + 864e5, call: { hunger: 0, happy: 0 } });
    };
    // Open the menu of the view on screen and choose an entry by its name.
    const pick = (label) => {
      D.press('A');
      for (let k = 0; k < 12 && D.top && D.top.kind === 'menu' && !say().startsWith('Menu: ' + label + '.'); k++) D.press('A');
      if (!D.top || D.top.kind !== 'menu' || !say().startsWith('Menu: ' + label + '.')) { out.push('no "' + label + '" in the menu'); this.clear(); return false; }
      D.press('B');
      return true;
    };
    const until = (test, limit) => { let secs = 0; while (!test() && secs < limit) { this.run(0.25); secs += 0.25; } return test(); };
    // How often one frame calls a drawing of the guide's own (simArt.live).
    const calls = (name) => {
      const real = simArt.live[name]; let n = 0;
      simArt.live[name] = function () { n++; return real.apply(this, arguments); };
      try { D.step(1 / 30); } finally { simArt.live[name] = real; }
      return n;
    };
    ready();
    Object.assign(t, { hunger: 10, happy: 12, washAt: S.clock });
    // After every zoom the gauge shows the view reached, then goes.
    for (const lv of S.shell === 'neon' ? [2, 1, 0, -1, 0, 1, 2, 3] : [2, 1, 0, 1, 2, 3]) {
      D.goZoom(lv); this.run(0.8);
      const g = D.zoomGauge;
      if (D.zooming || D.zoom !== lv || !g || g.lv !== lv) out.push('zoom gauge: after zooming to ' + lv + ' it showed ' + (g ? g.lv : 'nothing'));
      this.run(2);
      if (D.zoomGauge) out.push('zoom gauge: still up two seconds after reaching ' + lv);
      this.clear();
    }
    // Status from Cell view: Hunger in rice balls, then the species and name, then back.
    D.press('B'); this.run(0.2);
    if (!/Hunger 3 of 6 rice balls\. Happy 12 of 20/.test(say())) out.push('status: the first page said "' + say() + '"');
    D.press('B'); this.run(0.2);
    if (!D.top || D.top.kind !== 'panel' || !/-GENUS\. /.test(say())) out.push('status: the second page said "' + say() + '"');
    D.press('B'); this.run(0.2);
    if (D.stack.length) out.push('status: a third press did not close it');
    this.clear();
    // An illness: five germs wait in Cell view, each press knocks one away, and the fifth ends in a cheer.
    t.ill = S.clock; this.run(0.3);
    const germ = simArt.role(T.SHELLS[S.shell].fw, 'germ'),
      waiting = () => this.drawn().filter(([s, f]) => s === germ && f === 0).length;
    if (waiting() !== 5) out.push('illness: ' + waiting() + ' germs waiting, expected five');
    for (let k = 1; k <= 4; k++) {
      D.press('ABC'[k % 3]); this.run(0.8);
      if (!t.ill || waiting() !== 5 - k) out.push('illness: after ' + k + ' presses ' + waiting() + ' germs were left');
    }
    D.press('B');
    if (t.ill) out.push('illness: the fifth press did not cure it');
    if (!until(() => /germs are gone\. Your Tama feels better/.test(say()), 6)) out.push('illness: no good news after the cure: "' + say() + '"');
    this.clear();
    // Clean Poop: water crosses the field, the scene ends by itself and fresh poop becomes fuel.
    ready(); D.goZoom(1); this.run(1.2); this.clear();
    S.poops = [[0.3, 0.4, false], [0.6, 0.6, true], [0.5, 0.5, false]].map(([x, y, dark]) => ({ field: S.field, x, y, at: S.clock, dark }));
    const fuel = S.fuel;
    if (pick('Clean Poop')) {
      this.run(0.5);
      if (!/washed clean with water/.test(say())) out.push('clean poop: the scene said "' + say() + '"');
      if (!simArt.role(T.SHELLS[S.shell].fw, 'cleaner').lite || calls('wash') !== 1) out.push('clean poop: no water was drawn');
      if (!until(() => !D.stack.length, 12)) out.push('clean poop: did not end by itself');
      if (S.poops.some((p) => p.field === S.field) || S.fuel !== Math.min(100, fuel + 12)) out.push('clean poop: left ' + S.poops.length + ' poops and fuel ' + S.fuel + ' (was ' + fuel + ')');
    }
    // Clean Tama: a Tama unwashed for a day looks dirty; any button or the dial scrubs; C leaves; it ends clean.
    ready(); D.goZoom(2); this.run(1.2); this.clear();
    t.washAt = S.clock - T.TUNE.dirt * T.MIN;
    D.press('C');
    const spoken = document.querySelector('.ts-say').textContent;
    if (!T.dirty(S) || !/looks dirty/.test(spoken)) out.push('clean tama: a Tama unwashed for a day was not called dirty: "' + spoken + '"');
    if (calls('dust') !== 3) out.push('clean tama: no dust on a dirty Tama');
    const washes = S.miss.cleaned || 0;
    if (pick('Clean Tama')) {
      this.run(0.3); D.press('C'); this.run(0.2);
      if (D.stack.length || !T.dirty(S)) out.push('clean tama: C did not leave, or leaving counted as a wash');
    }
    if (pick('Clean Tama')) {
      this.run(0.3);
      ['A', 'B', 'A', 'dial', 'B', 'dial', 'A', 'B'].forEach((k, i) => {
        if (k === 'dial') D.turn(1); else D.press(k);
        this.run(0.2);
        if (i < 7 && (!D.stack.length || calls('foam') < i + 1)) out.push('clean tama: scrub ' + (i + 1) + ' left no foam, or ended the wash');
      });
      if (!until(() => /All clean/.test(say()), 8) || T.dirty(S) || (S.miss.cleaned || 0) !== washes + 1) out.push('clean tama: eight scrubs did not end in a clean Tama: "' + say() + '"');
    }
    this.clear();
    if (D.zoom !== 2 || calls('dust') !== 0) out.push('clean tama: dust left on a clean Tama');
    // A Golden Peach is offered with the snacks, not the food. It forgives a care mistake and leaves Happy alone:
    // no Happy gauge follows it, and a spare one says there was nothing to forgive.
    // How often one frame draws the Happy gauge.
    const gauges = () => {
      const real = simArt.draw, meter = tamaSim.kit.spr('meter'); let n = 0;
      simArt.draw = function (c, sp) { if (sp === meter) n++; return real.apply(this, arguments); };
      try { D.step(1 / 30); } finally { simArt.draw = real; }
      return n;
    };
    // Choose a snack from the Snack list. Returns what was announced, whether the gauge came up and the message after.
    const eatSnack = (key) => {
      if (!pick('Snack')) return null;
      const at = D.top && D.top.kind === 'list' ? D.top.rows.findIndex((r) => r.key === key) : -1;
      if (at < 0) { this.clear(); return null; }
      for (let k = 0; k < at; k++) D.press('A');
      D.press('B');
      const spoken = document.querySelector('.ts-say').textContent;
      this.run(3.2);
      const shown = gauges();
      this.run(2.8);
      return { spoken, shown, after: say() };
    };
    ready(); S.food.peach = 2; Object.assign(t, { happy: 5, mistakes: 1 });
    D.press('A'); D.press('B');
    const foods = D.top && D.top.kind === 'list' ? D.top.rows.map((r) => r.key) : ['no Food list'];
    this.clear();
    const peach = eatSnack('peach');
    if (foods.includes('peach') || !peach) out.push('peach: it should be offered with the snacks alone (food: ' + foods + ')');
    else {
      if (t.happy !== 5 || t.mistakes !== 0 || S.food.peach !== 1) out.push('peach: eating it left Happy ' + t.happy + ' (it was 5), ' + t.mistakes + ' mistakes and ' + S.food.peach + ' peaches');
      if (!/eats Golden Peach\.$/.test(peach.spoken) || peach.shown || !/One care mistake is forgiven\./.test(peach.after)) out.push('peach: it should say the mistake is forgiven and show no Happy gauge: "' + peach.spoken + '" / "' + peach.after + '" / gauge drawn ' + peach.shown);
      this.clear();
      const spare = eatSnack('peach');
      if (!spare || spare.shown || t.happy !== 5 || t.mistakes !== 0 || S.food.peach || !/No care mistake to forgive\./.test(spare.after)) out.push('peach: a spare one should be eaten, change nothing and say so in full: "' + (spare && spare.after) + '", Happy ' + t.happy);
      // An ordinary snack still raises Happy and shows its gauge, which also proves the probe above sees one.
      this.clear();
      const jelly = eatSnack('jelly');
      if (!jelly || !jelly.shown || !/Happy \d+ of 20\.$/.test(jelly.spoken) || t.happy <= 5) out.push('snack: a Jelly Stick should raise Happy and show its gauge: "' + (jelly && jelly.spoken) + '", Happy ' + t.happy);
    }
    this.clear();
    delete S.food.peach;
    return out;
  },
  // The device rules of December 10, 2026, driven through the menus with the buttons, as a visitor would: a Kid's
  // food makes a named food cell; a sleeping Tama can be fed and its field cleaned; a Kid keeps its character when
  // it changes field, while a grown Tama cannot move; a playdate keeps hearts and ends in a family for both shells.
  // Returns what went wrong, one line each, and leaves this shell's game and the other shell's as they were.
  async deviceRules() {
    const D = tamaSim.debug, S = D.S, T = TSIM, out = [], shell = S.shell, fields = modelsById[shell].fields, [home, away] = fields;
    const say = () => (D.top && D.top.describe ? D.top.describe() : '');
    const line = () => document.querySelector('.ts-say').textContent;
    const partner = shell === 'blue' ? 'pink' : 'blue';
    const mine = JSON.stringify(S), theirs = T.store.shells[partner] ? JSON.stringify(T.store.shells[partner]) : '';
    const pick = (label) => {
      D.press('A');
      for (let k = 0; k < 12 && D.top && D.top.kind === 'menu' && !say().startsWith('Menu: ' + label + '.'); k++) D.press('A');
      if (!D.top || D.top.kind !== 'menu' || !say().startsWith('Menu: ' + label + '.')) { out.push('no "' + label + '" in the menu'); this.clear(); return false; }
      D.press('B');
      return true;
    };
    const until = (test, limit) => { let secs = 0; while (!test() && secs < limit) { this.run(0.25); secs += 0.25; } return test(); };
    const view = (lv) => { this.clear(); D.goZoom(lv); this.run(1.2); this.clear(); };
    // Everything a message says, paged through with B until it has gone.
    const read = () => { let all = ''; for (let k = 0; k < 9 && D.top && D.top.kind === 'message'; k++) { all += ' ' + say().replace(/ Press B\.$/, ''); D.press('B'); } return all.trim(); };
    // A question: its words, then Yes.
    const yes = () => { const asked = read(); if (!D.top || D.top.kind !== 'menu' || !say().startsWith('Menu: Yes.')) return asked + ' (no Yes or No)'; D.press('B'); return asked; };
    // A fresh Tama of a given stage, raised in its first field, at noon, with nothing else going on.
    const tama = (stage) => {
      this.clear(); this.noon(); S.field = home; S.poops = []; S.released = {};
      const f = ATLAS.fields[home], t = T.newEgg(S);
      Object.assign(t, { stage, field: home, branch: stage === 'kid' ? -1 : 0, id: stage === 'kid' ? f.kid : stage === 'young' ? f.branches[0].id : f.branches[0].adults[0],
        since: S.clock, hunger: 20, happy: 20, poopAt: S.clock + 864e5 });
      return t;
    };
    try {
      S.fields = [...fields]; S.planet.level = Math.max(6, S.planet.level);
      // 1. Food cells. Two points, then a cooked meal of four: the second makes the cell, and the screen says which.
      let t = tama('kid');
      const cell = FOOD_CELLS[home][1], two = cell.items.find((x) => x.points === 2), four = cell.items.find((x) => x.points === 4);
      S.food = { [two.id]: 1, [four.id]: 1 };
      view(2);
      const eat = (id) => {
        t.hunger = 0;
        if (!pick('Food')) return null;
        const at = D.top && D.top.kind === 'list' ? D.top.rows.findIndex((r) => r.key === String(id)) : -1;
        if (at < 0) { this.clear(); return null; }
        for (let k = 0; k < at; k++) D.press('A');
        D.press('B');
        const spoken = line(); this.run(5);
        const after = read(); this.clear();
        return { spoken, after };
      };
      const first = eat(two.id), second = eat(four.id);
      if (!first || !first.spoken.includes(cell.cell + ' food cell: 2 of 5 points.') || first.after) out.push('food cell: two points should be counted under the screen and nothing more: ' + JSON.stringify(first));
      if (!second || !second.spoken.includes('New ' + cell.cell + ' food cell!') || !second.after.includes('New food cell: ' + cell.cell + '!')) out.push('food cell: the fifth point should announce the new cell: ' + JSON.stringify(second));
      if (T.foodIcons(t).join() !== home + ':1' || T.heading(S) !== ATLAS.fields[home].branches[1].id) out.push('food cell: fed through the menu, the Kid has cells ' + T.foodIcons(t) + ' and heads for ' + T.heading(S));
      view(3);
      const icon = simArt.field.foodCell(T.SHELLS[shell].fw, home, 1);
      if (this.drawn().filter(([sp]) => sp === icon).length !== 1) out.push('food cell: the new cell is not in Cell view');
      // 2. Asleep. The Tama is fed and has a snack without waking; a bath waits; the field is cleaned.
      const night = new Date(S.clock); night.setHours(23, 30, 0, 0); S.clock = night.getTime(); T.advance(S, 1, true);
      if (!t.asleep) out.push('asleep: the Kid is not asleep at 11:30 PM');
      view(2);
      t.hunger = 0; t.happy = 0;
      if (pick('Food')) {
        D.press('B');
        const spoken = line(); this.run(5.5);
        if (!/ in its sleep\. Hunger 1 of 6 rice balls\./.test(spoken) || T.riceBalls(t) !== 1 || !t.asleep || D.stack.length) out.push('asleep: feeding a sleeping Tama: "' + spoken + '", Hunger ' + T.riceBalls(t) + ', asleep ' + t.asleep);
      }
      this.clear();
      S.snack[T.snacksFor(S)[0][0]] = 1;
      if (pick('Snack')) {
        D.press('B'); this.run(5.5);
        if (t.happy <= 0 || !t.asleep) out.push('asleep: a snack for a sleeping Tama left Happy ' + t.happy + ', asleep ' + t.asleep);
      }
      this.clear();
      if (pick('Clean Tama') && !/Your Tama is asleep/.test(say())) out.push('asleep: a sleeping Tama should not be bathed: "' + say() + '"');
      view(1);
      S.poops = [{ field: S.field, x: 0.4, y: 0.5, at: S.clock, dark: false }];
      if (pick('Clean Poop') && (!until(() => !D.stack.length, 12) || S.poops.length || !t.asleep)) out.push('asleep: Clean Poop while the Tama sleeps left ' + S.poops.length + ' poop, asleep ' + t.asleep);
      // 3. Fields. Open the list of fields (on Neon, of planets) and choose the second.
      const second2 = () => {
        view(shell === 'neon' ? -1 : 1);
        if (!pick(shell === 'neon' ? 'Switch Planets' : 'Fields')) return false;
        D.press('A'); D.press('B');
        return true;
      };
      // How often one frame draws this shell's own Tama.
      const petDrawn = () => {
        const real = simArt.drawChar; let n = 0;
        simArt.drawChar = function (c, fw, id) { if (id === S.tama.id) n++; return real.apply(this, arguments); };
        try { D.step(1 / 30); } finally { simArt.drawChar = real; }
        return n;
      };
      t = tama('kid'); t.pts = [5, 0, 0]; t.icons = [home + ':0'];
      if (second2()) {
        const told = read();
        if (S.field !== away || t.id !== ATLAS.fields[home].kid || t.field !== home || !/came along\. After one hour in /.test(told)) out.push('fields: a Kid should come along as it is and be told about the hour: ' + t.id + ' in ' + S.field + ', "' + told + '"');
        view(1);
        if (petDrawn() < 1) out.push('fields: the Kid that came along is not in the picture');
        // 58 minutes and then two more: the simulator's own clock may add a minute of its own in between.
        T.advance(S, 58, true); this.run(0.4);
        if (t.id !== ATLAS.fields[home].kid || D.stack.length) out.push('fields: the Kid changed before its hour was up');
        T.advance(S, 2, true); this.run(0.6);
        const news = read();
        if (t.id !== ATLAS.fields[away].kid || t.field !== away || T.foodIcons(t).length || !/ and is now /.test(news) || !/food cells are cleared/.test(news)) out.push('fields: after an hour the Kid should be the new field\'s, with no food cells: ' + t.id + ', "' + news + '"');
      }
      // A grown Tama cannot move. Fields says so and nothing changes. On Neon, Switch Planets is not offered.
      t = tama('adult');
      view(shell === 'neon' ? -1 : 1);
      D.press('A');
      if (shell === 'neon') {
        D.press('B');
        if (!/^Menu: Switch Planets\./.test(say()) || !/Switch planets during Baby or Kid/.test(line()) || S.field !== home) out.push('fields: Switch Planets should be closed to an adult: "' + line() + '"');
      } else {
        this.clear();
        if (second2()) {
          const told = read();
          if (S.field !== home || t.field !== home || !/ lives in /.test(told) || !/cannot move to another field/.test(told)) out.push('fields: an adult should not change field: looking at ' + S.field + ', "' + told + '"');
        }
      }
      this.clear();
      view(1);
      if (petDrawn() < 1) out.push('fields: the adult is not in its own field');
      // 4. Playdates, with another shell's game. Two Young win a heart; two adults at four hearts start a family
      // when both say yes, and both shells then hold an egg.
      const o = T.start(partner), of = modelsById[partner].start;
      Object.assign(o, { boot: 2, clock: S.clock }); o.planet.name = 'PAL';
      Object.assign(T.newEgg(o), { stage: 'young', id: ATLAS.fields[of].branches[0].id, field: of, branch: 0, hunger: 20, happy: 20 });
      t = tama('young');
      const date = () => {
        view(0);
        if (!pick('Connection')) return null;
        const at = D.top && D.top.kind === 'list' ? D.top.rows.findIndex((r) => r.key === partner) : -1;
        if (at < 0) { this.clear(); return null; }
        for (let k = 0; k < at; k++) D.press('A');
        D.press('B');
        const spoken = line(); this.run(8.5);
        return spoken;
      };
      const young = date(), news = read();
      if (!young || !/Not friends yet\. 2 of 4 hearts\./.test(young) || !/met while Young: 1 of 2\./.test(young) || !/^2 of 4 hearts with /.test(news)) out.push('playdate: two Young: "' + young + '" then "' + news + '"');
      if (T.hearts(S, o) !== 2 || T.hearts(o, S) !== 2 || !o.tama.linked.includes(shell)) out.push('playdate: the hearts were not kept on both shells');
      this.clear();
      t.stage = 'adult'; t.id = ATLAS.fields[home].branches[0].adults[0];
      o.tama.stage = 'adult'; o.tama.id = ATLAS.fields[of].branches[0].adults[0];
      const gens = [S.planet.gens, o.planet.gens], grown = date();
      const asked = grown ? yes() : '', again = grown ? yes() : '';
      this.run(0.3);
      const egg = read();
      if (!grown || !/They dance! 4 of 4 hearts\./.test(grown) || !/Start a family\?/.test(asked) || !/ moves out too /.test(again) || !/^A new egg! /.test(egg)) out.push('playdate: two adults at four hearts: "' + grown + '", "' + asked + '", "' + again + '", "' + egg + '"');
      // Wait for the write requested by the family confirmation itself before checking both saved eggs.
      await T.pendingSave;
      const kept = JSON.parse(localStorage.getItem('paradise-sim-v1')).shells;
      if (S.tama.stage !== 'egg' || o.tama.stage !== 'egg' || S.planet.gens !== gens[0] + 1 || o.planet.gens !== gens[1] + 1 || kept[partner].tama.stage !== 'egg' || kept[shell].tama.stage !== 'egg')
        out.push('playdate: a family should leave an egg on both shells, and keep it: ' + S.tama.stage + ' and ' + o.tama.stage);
      if (D.zoom !== 2) out.push('playdate: the new egg should be shown in Tama view');
    } catch (err) {
      out.push('device rules: ' + (err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err));
    } finally {
      this.clear();
      Object.assign(S, JSON.parse(mine));
      if (theirs) T.store.shells[partner] = JSON.parse(theirs); else delete T.store.shells[partner];
      D.goZoom(2); this.run(1.2); this.clear();
      await T.save();
    }
    return out;
  },
  // Raise the Tama with care, a minute at a time, as tools/check-sim-rules.mjs does.
  raise() {
    const S = tamaSim.debug.S; this.noon(); let guard = 0;
    while (S.tama && !['adult', 'bb', 'dead'].includes(S.tama.stage) && guard++ < 9000) {
      TSIM.advance(S, 1, false);
      const t = S.tama;
      if (!TSIM.awake(S)) continue;
      if (t.stage === 'baby' && t.ready) TSIM.hatchKid(S);
      while (t.hunger < 20) TSIM.feed(S, t.stage === 'baby' ? 'milk' : 'pellets');
      if (t.happy < 20) TSIM.played(S, 10, false);
      if (t.ill) TSIM.cure(S);
      TSIM.cleanPoop(S);
    }
    this.clear();
    return S.tama.stage + ' level ' + S.planet.level;
  },
};
"""

problems = 0
def bad(*line):
    global problems
    problems += 1
    print("PROBLEM", *line)

# A Kid with two food cells' worth of points, two rice balls, a sun and a spiral, in Cell view for three seconds.
# Pictures from a pack arrive a moment after they are asked for, so the check waits before it looks.
def check_kid_cells(page, shell, label, still_frame=False):
    page.evaluate("""() => {
      const S = tamaSim.debug.S; __sim.noon();
      Object.assign(TSIM.newEgg(S), { stage: 'baby', cells: { [S.field]: 4 }, ready: S.field }); TSIM.hatchKid(S);
      Object.assign(S.tama, { pts: [10, 5, 0], icons: [S.field + ':0', S.field + ':1', S.field + ':0'], rice: 2, sun: 1, mistakes: 1, ill: 0, vitamin: false });
      tamaSim.debug.goZoom(3); __sim.run(1.2); __sim.clear();
    }""")
    page.wait_for_timeout(500)
    cells = page.evaluate("__sim.cellView(TSIM.SHELLS[tamaSim.debug.S.shell].fw)")
    if cells["fieldCells"] != 4 or cells["small"] != 4 + 3 + 2 + 1 + 1: bad(label, "a Kid's Cell view should show its four field cells and the rest:", cells)
    if cells["x"][0] < 0 or cells["x"][1] > 112 or cells["y"][0] < 14 or cells["y"][1] > 96: bad(label, "cells left the Cell view:", cells)
    if still_frame and cells["frames"] != [0]: bad(label, "the device's cell picture changed frames:", cells["frames"])
    page.evaluate("__sim.clear()")

# Stand-in pictures for the device-graphics check: every sprite a simulator asks the site for is a plain block,
# one colour on its left half and another on its right, so the two frames of a wide sprite differ. No Bandai art.
STAND_INS = {}
def stand_in_png(key):
    import hashlib, struct, zlib
    if key not in STAND_INS:
        h = hashlib.sha256(key.encode()).digest()
        row = b"\x00" + (bytes(h[0:3]) + b"\xff") * 256 + (bytes(h[3:6]) + b"\xff") * 256
        chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        STAND_INS[key] = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 512, 256, 8, 6, 0, 0, 0))
                          + chunk(b"IDAT", zlib.compress(row * 256, 1)) + chunk(b"IEND", b""))
    return STAND_INS[key]
def stand_in(route):
    route.fulfill(status=200, content_type="image/png", body=stand_in_png(route.request.url.split("/art/sim/", 1)[1]))
# The same stand-ins as a zip a visitor would load, laid out like Paradise-Sprite-Browser.zip's "extracted" folder.
def stand_in_zip(paths):
    import io, zipfile
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        for path in paths: z.writestr("Paradise-Sprite-Browser/" + path, stand_in_png(path))
    return out.getvalue()

def check_rescue_on_return(browser):
    # Start on an old save with a star that has never been used. The rules, rather than
    # a manually injected message, must spend it and tell the returning player once.
    for opening in (True, False):
        context = browser.new_context(service_workers="block")
        page = context.new_page()
        page.goto(URL + "#fun/sim-pink")
        page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open")
        if opening:
            page.goto(URL + "#growth")
            page.wait_for_function("!tamaSim.debug.open")
        page.evaluate("""opening => {
          const s = TSIM.game('pink');
          s.boot = 2;
          s.clock = new Date().setHours(10, 0, 0, 0);
          Object.assign(TSIM.newEgg(s), { stage: 'adult', id: 'mametchi', dying: 'Hunger' });
          s.stars = [{ id: 'kuchipatchi', age: 30, smile: true }];
          TSIM.store.set.sitter = false;
          // A long absence produces more than twelve ordinary care notes after this rescue.
          s.seen = Date.now() - (opening ? 3 * 1440 : 3) * 60000;
          TSIM.save();
          if (!opening) {
            tamaSim.kit.clearScenes();
            document.dispatchEvent(new Event('visibilitychange'));
          }
        }""", opening)
        if opening:
            page.reload()
            page.goto(URL + "#fun/sim-pink")
            page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open")
        result = page.evaluate("""() => {
          const d = tamaSim.debug;
          d.step(0.1);
          const first = d.top;
          const text = first && first.describe();
          // Advance through every page of this message. The next event may describe time away.
          for (let i = 0; first && d.top === first && i < 20; i++) d.press('B');
          d.step(0.1);
          return [text, d.top && d.top.describe(), !!d.S.stars[0].rescueUsed];
        }""")
        if 'rescued your Tama' not in (result[0] or '') or 'rescued your Tama' in (result[1] or '') or not result[2]:
            bad('star rescue on ' + ('reopen' if opening else 'tab return'), result)
        page.goto(URL + "#growth")
        page.wait_for_function("!tamaSim.debug.open")
        page.goto(URL + "#fun/sim-pink")
        page.wait_for_function("tamaSim.debug.open")
        repeat = page.evaluate("""() => {
          const d = tamaSim.debug;
          d.step(0.1);
          return [JSON.parse(localStorage.getItem('paradise-sim-v1')).shells.pink.stars[0].rescueUsed,
            d.top && d.top.describe()];
        }""")
        if not repeat[0] or 'rescued your Tama' in (repeat[1] or ''):
            bad('spent rescue was lost or announced again on reopen', repeat)
        context.close()


def check_simulator_tabs(browser):
    context = browser.new_context(service_workers="block")
    pink, blue, lab = (context.new_page() for _ in range(3))
    try:
        pink.goto(URL)
        pink.evaluate("localStorage.setItem('paradise-sim-v1', '{bad json')")
        for page in (pink, blue, lab):
            page.goto(URL + "#fun/sim")
            page.evaluate("simHub.load()")
        for page, shell in ((pink, "pink"), (blue, "blue"), (lab, "lab")):
            page.locator('.sim-tile[data-game="sim-' + shell + '"]').click()
            page.wait_for_function("tamaLab.debug.open" if shell == "lab" else "tamaSim.debug.open")
        # Hold the key while both renderers queue a save. Both writes must reach the old shared backup key.
        lab.evaluate("""() => { navigator.locks.request('paradise-sim-v1', () =>
          new Promise(done => { window.releaseSimTestLock = done; })); }""")
        lab.wait_for_function("typeof window.releaseSimTestLock === 'function'")
        pink.evaluate("() => { tamaSim.debug.S.gp = 701; window.simWrite = TSIM.save(); }")
        blue.evaluate("() => { tamaSim.debug.S.gp = 802; window.simWrite = TSIM.save(); }")
        pink.evaluate("() => { window.queuedBackup = currentBackup(); }")
        lab.evaluate("window.releaseSimTestLock()")
        pink.evaluate("window.simWrite"); blue.evaluate("window.simWrite")
        backup = pink.evaluate("queuedBackup.then(b => JSON.parse(b.data['paradise-sim-v1']))")
        if backup.get("shells", {}).get("pink", {}).get("gp") != 701:
            bad("a backup requested during a queued simulator write missed the edit")
        lab.evaluate("""() => {
          tamaLab.debug.L.gp = 903;
          TSIM.sendGift('pink', {key: 'lab:1:2:0:Practice toy', name: 'Practice toy'});
        }""")
        blue.get_by_role("button", name="Back", exact=True).click()
        pink.get_by_role("button", name="Back", exact=True).click()
        stored = blue.evaluate("JSON.parse(localStorage.getItem('paradise-sim-v1'))")
        if ([stored["shells"].get(k, {}).get("gp") for k in ("pink", "blue")] != [701, 802]
                or (stored.get("lab") or {}).get("gp") != 903 or len(stored.get("gifts", {}).get("pink", [])) != 1):
            bad("switching tabs erased a different shell, My Lab or its delivery")
        # Reopen Pink in the other tab. Its delivery is collected once, into the latest game.
        blue.locator('.sim-tile[data-game="sim-pink"]').click()
        blue.wait_for_function("tamaSim.debug.open")
        if not blue.evaluate("tamaSim.debug.S.gp === 701 && !!tamaSim.debug.S.labShop['lab:1:2']"):
            bad("the second tab resumed an old shell or missed its delivery")
        # A restored or replaced active game yields the controls to the latest save.
        blue.evaluate("TSIM.save()")
        pink.evaluate("""() => {
          const key = 'paradise-sim-v1', restored = JSON.parse(localStorage.getItem(key));
          restored.shells.pink.gp = 1701;
          localStorage.setItem(key, JSON.stringify(restored));
        }""")
        blue.wait_for_function("!tamaSim.debug.open")
        if "Pink Land changed in another tab" not in blue.locator("dialog").inner_text():
            bad("a replaced shell did not identify why it paused")
        blue.locator('.sim-tile[data-game="sim-pink"]').click()
        blue.wait_for_function("tamaSim.debug.open")
        if not blue.evaluate("tamaSim.debug.S.gp === 1701"):
            bad("reopening a replaced shell did not recover its latest game")
    finally:
        context.close()


def check_simulator_loading(browser):
    with browser.new_context(service_workers='block') as context:
        page = context.new_page()
        requests, errors = [], []
        files = ['sim-data.js', 'sim-art.js', 'sim-core.js', 'sim-toys.js', 'sim-touch.js', 'sim.js', 'sim-games.js', 'sim-lab.js']
        page.on('request', lambda request: requests.append(request.url.rsplit('/', 1)[-1].split('?')[0]))
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(URL + '#fun')
        assert not set(files).intersection(requests), 'Opening the guide downloaded the simulator'
        page.evaluate('simHub.loadData()')
        assert [f for f in requests if f in files] == files[:1], 'The sprite reference downloaded game code'
        page.evaluate('simHub.loadArt()')
        assert [f for f in requests if f in files] == files[:2], 'Zoom graphics downloaded game code'

        # Hold the core response until a later dependency is requested. A serial loader cannot reach it.
        held = []
        page.route('**/sim-core.js', lambda route: held.append(route), times=1)
        page.route('**/sim-touch.js*', lambda route: route.abort())
        with page.expect_request('**/sim-core.js'), page.expect_request('**/sim-touch.js'):
            page.evaluate("location.hash = '#fun/sim-pink'")
        held[0].continue_()
        retry = page.get_by_role('button', name='Try again')
        retry.wait_for()
        assert page.evaluate("typeof tamaSim === 'undefined'"), 'The game executed past a failed dependency'
        page.unroute('**/sim-touch.js*')
        retry.click()
        page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open")
        scripts = page.locator('script[src]').evaluate_all(
            "scripts => scripts.map(s => new URL(s.src).pathname.split('/').pop())")
        assert [f for f in scripts if f in files] == files, 'The simulator did not load once in dependency order'
        assert requests.count('sim-data.js') == requests.count('sim-art.js') == 1, 'Retry fetched shared graphics again'
        assert not errors, errors


with sync_playwright() as p:
    browser = p.chromium.launch()
    if THEME == 'light':
        check_simulator_loading(browser)
        check_rescue_on_return(browser)
        check_simulator_tabs(browser)
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True)
    ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % THEME)
    ctx.add_init_script(HELP)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
    page.on("console", lambda m: errors.append("console " + m.text[:200]) if m.type == "error" else None)

    def fits(label):
        over = page.evaluate("(()=>{const d=document.querySelector('dialog[open]');return d?d.scrollWidth-d.clientWidth:-1})()")
        if over > 1 or over < 0: bad(label, "sheet missing or too wide", over)

    # The picker, from the Fun page card.
    page.goto(URL + "#fun")
    page.wait_for_timeout(500)
    if page.locator(".sim-card").count() != 1: bad("no simulator card on the Fun page")
    page.locator(".sim-card").click()
    page.wait_for_timeout(400)
    if page.locator(".sim-tile").count() != 8: bad("picker should offer 7 shells and My Lab", page.locator(".sim-tile").count())
    fits("picker")

    for shell in SHELLS:
        page.goto(URL + "#growth")
        page.wait_for_timeout(200)
        page.goto(URL + "#fun/sim-" + shell)
        try:
            page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=15000)
        except Exception:
            bad(shell, "did not open"); continue
        fits(shell)
        ev = page.evaluate
        if ev("tamaSim.debug.S.boot") != 0: bad(shell, "should start with a new planet")
        # First start, with the device's own buttons: B, three letters, OK, the Egg Bang, the egg.
        for sel in ["B", "B", "B", "B"]: page.locator('.ts-key[data-ts="%s"]' % sel).click()
        ev("tamaSim.debug.turn(-1)")
        page.locator('.ts-key[data-ts="B"]').click()
        if ev("tamaSim.debug.S.planet.name") != "AAA": bad(shell, "planet name", ev("tamaSim.debug.S.planet.name"))
        page.locator('.ts-key[data-ts="B"]').click()
        ev("__sim.run(4)")
        page.locator('.ts-key[data-ts="B"]').click()
        if ev("tamaSim.debug.S.boot") != 2 or ev("tamaSim.debug.S.tama.stage") != "egg": bad(shell, "first start did not reach the egg")
        if ev("__sim.painted('.ts-screen')") < 4: bad(shell, "screen not painted")
        # Hatch, then look at the four views and the menus.
        ev("(__sim.noon(), TSIM.advance(tamaSim.debug.S, 3, false), __sim.run(5), __sim.clear())")
        if ev("tamaSim.debug.S.tama.stage") != "baby": bad(shell, "egg did not hatch")
        if shell == "pink":
            # Guide-only morning lighting must differ from day, dusk and night without changing the saved clock.
            lighting = ev("""() => {
              const A = simArt, fw = TSIM.SHELLS.pink.fw, fid = 'land';
              const pixel = s => [...s.src.getContext('2d').getImageData(5, 5, 1, 1).data];
              return {
                tama: [pixel(A.field.bg(fw, fid, 1, true)), pixel(A.field.bg(fw, fid, 1)),
                  pixel(A.field.bg(fw, fid, 3)), pixel(A.field.bg(fw, fid, 5))],
                field: [pixel(A.field.map(fw, fid, 0, true)), pixel(A.field.map(fw, fid, 0)),
                  pixel(A.field.map(fw, fid, 4)), pixel(A.field.map(fw, fid, 5))],
                brightMorning: pixel(A.field.map(fw, fid, 2, true))
              };
            }""")
            for view in ("tama", "field"):
                if len({tuple(p) for p in lighting[view]}) != 4: bad(shell, view, "lighting stages are not distinct", lighting[view])
            if lighting["brightMorning"] != lighting["field"][0]: bad(shell, "bright field lost morning lighting", lighting)
            clock_lighting = ev("""() => {
              const D = tamaSim.debug, S = D.S, A = simArt, oldBg = A.field.bg, oldMap = A.field.map, clock = S.clock, seen = [];
              A.field.bg = (...args) => { seen.push(['tama', args[3]]); return oldBg(...args); };
              A.field.map = (...args) => { if (args.length > 3) seen.push(['field', args[3]]); return oldMap(...args); };
              try {
                for (const [lv, hour] of [[2, 8], [2, 12], [1, 8], [1, 12]]) {
                  const d = new Date(clock); d.setHours(hour, 0, 0, 0); S.clock = d.getTime();
                  D.goZoom(lv); __sim.run(1.2); __sim.clear();
                }
                return ['tama', 'field'].map(view => [true, false].every(morning => seen.some(x => x[0] === view && x[1] === morning)));
              } finally { A.field.bg = oldBg; A.field.map = oldMap; S.clock = clock; __sim.clear(); }
            }""")
            if clock_lighting != [True, True]: bad(shell, "clock did not select morning/day in both views", clock_lighting)
            page.emulate_media(reduced_motion="reduce")
            steady = ev("""() => {
              const a = simArt.mk(128, 128), b = simArt.mk(128, 128);
              simArt.live.cell(a.c, 0); simArt.live.cell(b.c, 4);
              const x = a.c.getImageData(0, 0, 128, 128).data, y = b.c.getImageData(0, 0, 128, 128).data;
              return x.every((v, i) => v === y[i]);
            }""")
            page.emulate_media(reduced_motion="no-preference")
            if not steady: bad(shell, "reduced-motion cell view moved")
            rescue_message = ev("""() => {
              const D = tamaSim.debug, S = D.S;
              __sim.clear(); S.notes.push({ kind: 'star-rescue', id: S.tama.id });
              __sim.run(1); const text = D.top && D.top.describe();
              __sim.clear(); return text;
            }""")
            if not rescue_message or "rescued your Tama" not in rescue_message: bad(shell, "Tama Star rescue was not announced", rescue_message)
        levels = page.locator(".ts-zoom [data-ts-level]")
        if levels.count() != (5 if shell == "neon" else 4): bad(shell, "wrong number of zoom stops", levels.count())
        for lv in ((-1, 0, 1, 3, 2) if shell == "neon" else (0, 1, 3, 2)):
            ev("(tamaSim.debug.goZoom(%d), __sim.run(1.2))" % lv)
            if ev("tamaSim.debug.zoom") != lv: bad(shell, "zoom level", lv)
            ev("(tamaSim.debug.press('A'), __sim.run(0.2))")
            if ev("tamaSim.debug.stack.length") < 1: bad(shell, "no menu at zoom", lv)
            ev("__sim.clear()")
        before = ev("tamaSim.debug.S.tama.hunger")
        ev("(tamaSim.debug.S.tama.hunger = 3, tamaSim.debug.press('A'), tamaSim.debug.press('B'), tamaSim.debug.press('B'), __sim.run(6), __sim.clear())")
        if ev("tamaSim.debug.S.tama.hunger") <= 3: bad(shell, "feeding did not fill Hunger", before)
        # A Baby is offered its milk and nothing else, even with food in the bag.
        menu = ev("(tamaSim.debug.S.food = Object.assign({ f_sandwich: 2 }, tamaSim.debug.S.food), __sim.babyMenu())")
        if menu != ["milk"]: bad(shell, "a Baby's Food menu should hold milk alone:", menu)
        # From Kid on, the Cell view shows four field cells of the field the Tama grew up in, all inside the screen.
        check_kid_cells(page, shell, shell)
        # The screens drawn after the device: zoom gauge, status, germs, Clean Poop, Clean Tama, the Golden Peach.
        for line in ev("__sim.careScreens()"): bad(shell, line)
        # Food cells, a sleeping Tama, fields and playdates, through the menus.
        for line in ev("__sim.deviceRules()"): bad(shell, line)
        # Guide graphics fetch the whole family of the field's portraits ahead of need, so a Tama is never a blank
        # shape at a hatch or an evolution. Give the pictures a few seconds to arrive.
        wanted = """(() => { const f = ATLAS.fields[tamaSim.debug.S.field];
          return [ATLAS.baby, f.kid, ...f.branches.flatMap((b) => [b.id, ...b.adults])].filter((id) => ATLAS.names[id] && !simArt.hasPortrait(id)); })()"""
        try: page.wait_for_function("(" + wanted + ").length === 0", timeout=8000)
        except Exception: bad(shell, "portraits not fetched ahead of need", ev(wanted)[:3])
        # An Egg Hunt from the Field menu fills the bag with food the list promised, and a Kid fed a find gains its points.
        for line in ev("__sim.huntChain()"): bad(shell, line)
        # With guide graphics, Tamas, toys and poops keep to the band of the guide's painting.
        # A minute of walking, as with device pictures: in 20 seconds a Tama that rested between short strolls
        # occasionally covered under 40 pixels (31 on Purple once, December 9, 2026). In 84 one-minute walks
        # measured that day it covered at least 125.
        ev("__sim.groundPrep(tamaSim.debug.S.field)")
        r = ev("__sim.groundCheck(60)")
        if r["device"] or r["off"] or r["toys"] or r["poops"] or r["x"][1] - r["x"][0] < 60: bad(shell, "the guide painting's ground:", r)
        ev("(tamaSim.debug.labMode(), __sim.run(0.3))")
        if ev("tamaSim.debug.top && tamaSim.debug.top.kind") != "lab": bad(shell, "Lab mode did not open")
        ev("__sim.clear()")
        # Every game on this shell's menus.
        ev("(tamaSim.debug.S.planet.level = 6, tamaSim.debug.S.planet.kid = true)")
        games = ev("TSIM.playList(tamaSim.debug.S)")
        for gid in games["tama"]:
            if not ev("!!tamaSim.games['%s']" % gid): bad(shell, "Tama Play game missing", gid); continue
            out = ev("__sim.play('tama', '%s', 150)" % gid)
            if out: bad(shell, out)
        for gid in games["lab"]:
            out = ev("__sim.play('lab', '%s', 150)" % gid)
            if out: bad(shell, out)
        # An empty outside lane misses the treasure. The walk must still end.
        if shell == "pink":
            walk = ev("""() => {
              const D = tamaSim.debug, random = Math.random;
              try {
                Math.random = () => 0.99;
                tamaSim.games.walking(); D.turn(-2);
                const trail = D.top;
                for (let n = 0; n < 1200 && D.top === trail; n++) D.step(1 / 30);
                return D.top && D.top.describe();
              } finally { Math.random = random; __sim.clear(); }
            }""")
            if not walk or "Turned back" not in walk: bad(shell, "missing the treasure did not finish Walking", walk)
        if shell == "pink":
            flags = ev("""() => {
              const D = tamaSim.debug, S = D.S;
              S.flag = 0; S.tama.happy = 0; tamaSim.games.flags(); const round = D.top;
              __sim.run(1.2); D.press('A'); __sim.run(3.8); D.press('B');
              for (let n = 0; n < 360 && D.top === round; n++) D.step(1 / 30);
              const answer = [D.top.describe(), S.tama.happy]; __sim.clear(); return answer;
            }""")
            if "2 of 10" not in flags[0] or flags[1] != 1: bad(shell, "second flag and first miss", flags)
        if shell == "jade":
            for gid in ["ufos", "matching"]:
                gained = ev("""id => {
                  const D = tamaSim.debug, S = D.S;
                  S.ufo = S.card = 0; S.tama.happy = 0;
                  tamaSim.games[id](); const scene = D.top;
                  for (let r = 0; r < 3; r++) {
                    __sim.run(id === 'ufos' ? 6 : 3.1);
                    const target = id === 'ufos' ? UFO_PATTERNS[0][r] : CARD_PATTERNS[r][1];
                    const other = [...'LMR'].find(k => k !== target && (id === 'ufos' || k !== CARD_PATTERNS[r][0]));
                    scene.tap([25, 64, 102]['LMR'.indexOf(r === 0 ? other : target)]);
                    __sim.run(id === 'ufos' ? 2.3 : 1.6);
                  }
                  const answer = [D.top.describe(), S.tama.happy]; __sim.clear(); return answer;
                }""", gid)
                if "2 of 3" not in gained[0] or gained[1] != 5: bad(shell, gid, "partial win should earn five Happy", gained)
        if shell == "orange":
            # The yellow stone must respond even when a dial step or an A/B tap ends between frames.
            steering = ev("""() => {
              const D = tamaSim.debug; tamaSim.labStart('curling'); D.press('B'); __sim.run(3.5);
              const game = D.top.game, { c } = tamaSim.kit.A.mk(128, 128);
              function stoneX() {
                game.draw(c);
                const pixels = c.getImageData(14, 94, 100, 32).data; let sum = 0, count = 0;
                for (let i = 0; i < pixels.length; i += 4) {
                  if (pixels[i] > 194 && pixels[i + 1] > 145 && pixels[i + 2] < 75) { sum += (i / 4) % 100; count++; }
                }
                return count ? sum / count : -1;
              }
              const start = stoneX(); D.turn(-1); const left = stoneX(); D.press('B'); const right = stoneX();
              game.score = 8; game.over = true; D.step(1 / 30);
              const result = D.top.describe(); __sim.clear(); return [start, left, right, result];
            }""")
            if steering[0] < 0 or abs(steering[0] - steering[1] - 8) > 1 or abs(steering[2] - steering[0]) > 1:
                bad(shell, "curling dial and button moved different distances", steering)
            if "3 of 3 practice stars" not in steering[3]: bad(shell, "clearing the rink must earn full practice rank", steering)
        if shell == "neon":
            result = ev("""() => {
              const D = tamaSim.debug;
              tamaSim.labStart('escape'); D.press('B'); __sim.run(3.1);
              const round = D.top;
              for (let n = 0; n < 45 && D.top === round; n++) { D.press('A'); D.step(1 / 30); }
              const result = D.top.describe(); __sim.clear(); return result;
            }""")
            if "100 %" not in result: bad(shell, "a full escape gauge did not finish the game", result)
        # A whole life.
        ev("(tamaSim.debug.S.planet.level = 0, tamaSim.debug.S.planet.kid = false, TSIM.newEgg(tamaSim.debug.S))")
        grown = ev("__sim.raise()")
        if not grown.startswith("adult") or not grown.endswith("level 3"): bad(shell, "a careful life should end as an adult at planet level 3:", grown)
        ev("__sim.run(8)")
        if errors: bad(shell, errors[:4]); errors.clear()
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        if ev("tamaSim.debug.open"): bad(shell, "simulator still running after the sheet closed")
        print(shell, "ok:", len(games["tama"]), "Tama Play games,", len(games["lab"]), "Lab games,", grown)

    # Device graphics: the same simulators drawing from a sprite pack, as they do for a visitor who loaded one,
    # with stand-in pictures served by the test. On the outer screen of an iPhone Duo.
    if THEME == "light":
        dev = browser.new_context(viewport={"width": 382, "height": 580}, has_touch=True, service_workers="block")
        dev.add_init_script(HELP)
        dev.route("**/art/sim/index.json", lambda route: route.fulfill(status=200, content_type="application/json",
                                                                        body='{"water":true,"jade":true,"tropical":true,"neon":true,"mylab":true}'))
        dev.route("**/art/sim/**/*.png", stand_in)
        dpage = dev.new_page()
        derrors = []
        dpage.on("pageerror", lambda e: derrors.append("script error " + str(e)[:200]))
        for shell in ("pink", "white", "jade", "neon"):
            label = shell + " with a sprite pack"
            dpage.goto(URL + "#growth")
            dpage.wait_for_timeout(200)
            dpage.goto(URL + "#fun/sim-" + shell)
            dpage.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=15000)
            dv = dpage.evaluate
            if not dv("simArt.has(TSIM.SHELLS['%s'].fw)" % shell): bad(label, "the stand-in pack was not used"); continue
            pack_checks = dv("""(sh) => {
              const fw = TSIM.SHELLS[sh].fw, out = [];
              // These two shop toys use the field pictures mapped for the visitor's collection.
              for (const k of ['toy_stump', 'toy_hotspring']) {
                const ic = tamaToys.icon(fw, k);
                if (!ic || ic.lite) out.push(k + ' fell back to guide art instead of pack sprite');
              }
              // RGB565 body-only Be Juice dye turns a green body red under Be Red Juice (350) while preserving dark outlines.
              const m = simArt.mk(4, 1);
              m.c.fillStyle = '#202840'; m.c.fillRect(0, 0, 1, 1);
              m.c.fillStyle = '#48c858'; m.c.fillRect(1, 0, 1, 1);
              m.c.fillStyle = '#fcfcfc'; m.c.fillRect(2, 0, 1, 1);
              const dyed = simArt.dyeSprite({ src: m.cv, w: 4, h: 1, n: 1, cols: 1 }, 350, false);
              const px = dyed.src.getContext('2d').getImageData(0, 0, 3, 1).data;
              if (px[0] !== 0x20 || px[1] !== 0x28 || px[2] !== 0x40) out.push('dye altered dark outline');
              if (!(px[4] > px[5] + 60) || (px[4] & 7) || (px[5] & 3) || (px[6] & 7)) out.push('Be Red Juice RGB565 dye failed: ' + [px[4], px[5], px[6]]);
              if (px[8] < 248 || px[9] < 248 || px[10] < 248) out.push('dye altered white highlight');
              // Distinct pair-game cards in Guide graphics: 8 dishes, 7 sea creatures, 8 studio photos.
              for (const [pre, n, sz] of [['k_d', 8, 24], ['f_', 7, 24], ['ph_', 8, 32]]) {
                const urls = new Set(Array.from({ length: n }, (_, i) => simArt.lite(pre + i, sz, sz, 1).src.toDataURL()));
                if (urls.size !== n) out.push(pre + ' pair cards repeated (' + urls.size + ' of ' + n + ')');
              }
              return out;
            }""", shell)
            for err in pack_checks: bad(label, err)
            for sel in ["B", "B", "B", "B"]: dpage.locator('.ts-key[data-ts="%s"]' % sel).click()
            dv("tamaSim.debug.turn(-1)")
            dpage.locator('.ts-key[data-ts="B"]').click()
            dpage.locator('.ts-key[data-ts="B"]').click()
            dv("__sim.run(4)")
            dpage.locator('.ts-key[data-ts="B"]').click()
            dpage.wait_for_function("() => { const S = tamaSim.debug.S; return !!simArt.field.hatch(TSIM.SHELLS[S.shell].fw, S.field)?.src; }")
            hatch_frames = dv("""() => {
              const S = tamaSim.debug.S, hatch = simArt.field.hatch(TSIM.SHELLS[S.shell].fw, S.field);
              const draw = simArt.draw, frames = new Set();
              simArt.draw = function (c, s, frame, ...args) {
                if (s === hatch) frames.add(frame);
                return draw(c, s, frame, ...args);
              };
              try { __sim.noon(); TSIM.advance(S, 3, false); __sim.run(5); }
              finally { simArt.draw = draw; __sim.clear(); }
              return [...frames];
            }""")
            if hatch_frames != [0, 1, 2]: bad(label, "wrong opening egg frames:", hatch_frames)
            if dv("tamaSim.debug.S.tama.stage") != "baby": bad(label, "egg did not hatch"); continue
            menu = dv("(tamaSim.debug.S.food = { f_sandwich: 2 }, __sim.babyMenu())")
            if menu != ["milk"]: bad(label, "a Baby's Food menu should hold milk alone:", menu)
            # A Baby with two field cells and a rice ball: the picture behind them keeps one frame.
            dv("(Object.assign(tamaSim.debug.S.tama, { cells: { [tamaSim.debug.S.field]: 2 }, rice: 1 }), tamaSim.debug.goZoom(3), __sim.run(1.2), __sim.clear())")
            dpage.wait_for_timeout(500)
            dpage.wait_for_function("""() => {
              const A = simArt, S = tamaSim.debug.S, fw = TSIM.SHELLS[S.shell].fw;
              return A.field.bg(fw, S.field, 0).src && A.field.map(fw, S.field, 0).src;
            }""")
            same_sprites = dv("""() => {
              const A = simArt, S = tamaSim.debug.S, fw = TSIM.SHELLS[S.shell].fw;
              return A.field.bg(fw, S.field, 0, true) === A.field.bg(fw, S.field, 0, false)
                && A.field.map(fw, S.field, 0, true) === A.field.map(fw, S.field, 0, false);
            }""")
            if not same_sprites: bad(label, "morning changed the device sprite selection")
            baby = dv("__sim.cellView(TSIM.SHELLS[tamaSim.debug.S.shell].fw)")
            if baby["frames"] != [0]: bad(label, "the device's cell picture changed frames:", baby["frames"])
            if baby["small"] != 3 or baby["x"][0] < 0 or baby["x"][1] > 112 or baby["y"][0] < 14 or baby["y"][1] > 96: bad(label, "a Baby's cells:", baby)
            check_kid_cells(dpage, shell, label, still_frame=True)
            for line in dv("__sim.huntChain()"): bad(label, line)
            # In every field picture, Tamas, toys and poops keep to the traced ground, never trees or water (the owner's
            # device). The Tama roams it, and the picture slides along while the Tama walks about the screen.
            for fid in dv("Object.keys(SIM_DATA.fw[TSIM.SHELLS['%s'].fw].fields)" % shell):
                dv("__sim.groundPrep('%s')" % fid)
                dpage.wait_for_timeout(500)
                r = dv("__sim.groundCheck(60)")
                if not r["device"] or r["field"] != fid: bad(label, fid, "the traced ground was not used:", r)
                if r["off"] or r["toys"] or r["poops"]: bad(label, fid, "something left the ground:", r)
                if r["x"][1] - r["x"][0] < 60: bad(label, fid, "the Tama hardly moved:", r)
                if r["sx"][0] < 16 or r["sx"][1] > 112 or r["sy"][0] < 30 or r["sy"][1] > 126 or r["sx"][1] - r["sx"][0] < 16:
                    bad(label, fid, "the Tama's place on the screen:", r)
            # A Kid strolling in the Field view and the Tama view stays on the screen.
            for lv in (1, 2):
                dv("__sim.petPrep(%d)" % lv)
                dpage.wait_for_timeout(600)
                box = dv("__sim.petBox(40)")
                if box[0] < 0 or box[1] < 0 or box[2] > 128 or box[3] > 128 or box[2] < 0: bad(label, "the Tama left the screen at zoom", lv, box)
                if lv == 1:
                    for motion in ("no-preference", "reduce"):
                        dpage.emulate_media(reduced_motion=motion)
                        box = dv("__sim.balanceBallDismount()")
                        if not (0 <= box[0] < box[2] <= 128 and 0 <= box[1] < box[3] <= 128):
                            bad(label, motion, "the Balance Ball dismount cut off the active Tama", box)
                    dpage.emulate_media(reduced_motion="no-preference")
                    for kind, wbox in zip(("bridge", "ball"), dv("__sim.wideToysStayOnScreen()")):
                        if not (0 <= wbox[0] < wbox[2] <= 128 and 0 <= wbox[1] < wbox[3] <= 128):
                            bad(label, kind, "wide Outside Toy let the active Tama leave the screen", wbox)
            # Clean Tama keeps the Tama in sight on its own Tama view, as Bandai's manual pictures it (p. 17): dust,
            # foam, a sponge and sparkles, and no tub. On December 10 a pack picture taken for a tub was laid over the
            # Tama, and on December 11 the owner, with their own pack, saw only that.
            for line in dv("__sim.bathWithPack()"): bad(label, line)
            if shell in ("white", "neon"):
                expanded = dv("""
                () => {
                  const D = tamaSim.debug, S = D.S, fw = TSIM.SHELLS[S.shell].fw, problems = [];
                  const saved = { field: S.field, expanded: S.expanded };
                  // On each 512 × 256 pack picture, one clear patch and one obstacle or stretch of water.
                  const landmarks = {
                    forest: [[248, 162], [455, 207]], tropical: [[264, 146], [255, 238]],
                    ice: [[160, 139], [239, 180]], cosmic: [[259, 149], [495, 115]],
                    newtama: [[150, 115], [244, 154]], tama: [[245, 169], [450, 167]],
                  };
                  for (const [fid, f] of Object.entries(SIM_DATA.fw[fw].fields)) {
                    if (!f.wide) continue;
                    S.field = fid; S.expanded = [fid];
                    const g = D.ground(), [clear, obstacle] = landmarks[fid];
                    if (g.height !== 256 || !g.device || !g.on(...clear) || g.on(...obstacle)) problems.push(fid + ': expanded terrain');
                    if (g.toys.length !== 8 || new Set(g.toys.map(p => p.join(','))).size !== 8 || g.toys.some(p => !g.on(...p))) problems.push(fid + ': eight toy spots');
                    for (let i = 0; i < 8; i += 2) {
                      const [a, b] = g.toys.slice(i, i + 2);
                      if (!g.line(...a, ...b)) problems.push(fid + ': large toy straddles water');
                    }
                    D.focus = [510, 470];
                    const edge = D.camera();
                    if (edge.y < 0 || edge.y + 128 > 256) problems.push(fid + ': camera outside image');
                    for (let variant = 0; variant < 7; variant++) {
                      const m = simArt.field.map(fw, fid, variant, false, true);
                      if (m.w !== 512 || m.h !== 256) problems.push(fid + ': wrong map size for ' + variant);
                    }
                    S.expanded = [];
                    if (D.ground().height !== 512) problems.push(fid + ': regular map');
                  }
                  S.field = saved.field; S.expanded = saved.expanded; D.focus = null;
                  return problems;
                }
                """)
                for problem in expanded: bad(label, problem)
            # The four views draw for a few seconds each.
            for lv in ((-1, 0, 1, 2, 3) if shell == "neon" else (0, 1, 2, 3)):
                dv("(tamaSim.debug.goZoom(%d), __sim.run(3))" % lv)
            dpage.wait_for_timeout(300)
            if dv("__sim.painted('.ts-screen')") < 4: bad(label, "screen not painted")
            if derrors: bad(label, derrors[:4]); derrors.clear()
            dpage.keyboard.press("Escape")
            print(label, "ok")
        # A slow personal pack can finish loading a field after the visitor has already started a round.
        dpage.goto(URL + "#fun/sim-lab")
        dpage.wait_for_function("typeof tamaLab !== 'undefined' && tamaLab.debug.open")
        lab_pack = dpage.evaluate("""async () => {
          const A = simArt, D = tamaLab.debug, fields = SIM_DATA.fw.mylab.labfields, errors = [];
          D.clear();
          for (const [i, fid] of ['land', 'water', 'forest', 'cosmic', 'ice'].entries()) {
            if (i === 4) D.flight(fid, []);
            else { D.huntPicker(fid); D.turn(i); D.press('B'); }
            const scene = D.top, picture = () => A.byId('mylab', fields[fid], 160, 192, 1, () => null);
            for (let k = 0; k < 100 && !picture()?.src; k++) await new Promise(resolve => setTimeout(resolve, 20));
            const ready = picture(), draw = A.draw;
            let painted = false;
            A.draw = function (c, s, ...args) {
              if (s?.src && s === ready) painted = true;
              return draw(c, s, ...args);
            };
            try { scene.draw(A.mk(160, 128).c); } finally { A.draw = draw; D.clear(); }
            if (!painted) errors.push(fid + ' field stayed blank after the sheet arrived');
          }
          const doll = SIM_DATA.fw.mylab.craft.find(r => r[0] === 'Astronaut doll');
          for (const [get, w, h] of [[() => A.lab.mat(0), 16, 16], [() => A.lab.potion(0), 32, 64],
              [() => tamaLab.craftSprite('lab:' + doll[1] + ':' + doll[2] + ':2:Pink Astronaut doll:t'), 32, 64]]) {
            for (let k = 0; k < 100 && !get().src; k++) await new Promise(resolve => setTimeout(resolve, 20));
            const s = get();
            if (!s.src || s.lite || s.w !== w || s.h !== h) errors.push('My Lab expected a whole ' + w + ' x ' + h + ' sprite');
          }
          return errors;
        }""")
        for problem in lab_pack + derrors: bad("My Lab with a sprite pack", problem)
        # A missing field-view eye sheet must leave the close-up intact and the field-view face visible.
        cid, eye = dpage.evaluate("""() => {
          const F = SIM_DATA.fw.mylab;
          const id = Object.keys(LAB_SEARCH_INDEX).find(k => F.chars[k] && ATLAS.names[k]);
          return [id, F.chars[id][0] + 4];
        }""")
        dpage.route("**/art/sim/mylab/main/sprite_%04d_p000.png" % eye, lambda route: route.abort())
        dpage.evaluate("""id => { simArt.preload([id]); simArt.character('mylab', id, true); }""", cid)
        dpage.wait_for_function("""id => simArt.hasPortrait(id) && simArt.character('mylab', id, false)?.big?.[0]?.src""", arg=cid)
        face_fallback = dpage.evaluate("""id => {
          const c = simArt.mk(64, 64).c, sources = [];
          const draw = c.drawImage.bind(c);
          c.drawImage = (src, ...args) => { sources.push(src.src || ''); draw(src, ...args); };
          simArt.drawChar(c, 'mylab', id, { b: 0, e: 0, m: 0 }, 0, 0, { small: true });
          return sources.some(src => src.endsWith(ATLAS.names[id].img));
        }""", cid)
        if not face_fallback: bad("My Lab with a sprite pack", "missing field eyes left a partial character")
        dev.close()

    # My Lab.
    page.goto(URL + "#growth")
    page.wait_for_timeout(200)
    page.goto(URL + "#fun/sim-lab")
    page.wait_for_function("typeof tamaLab !== 'undefined' && tamaLab.debug.open", timeout=15000)
    fits("lab")
    ev = page.evaluate
    for _ in range(3): page.locator('.ts-key[data-ts="B"]').click()
    page.wait_for_timeout(300)
    ev("tamaLab.debug.clear()")
    if ev("tamaLab.debug.L.boot") != 1: bad("lab", "first start")
    if ev("__sim.painted('.ts-screen')") < 4: bad("lab", "screen not painted")
    room_motion = ev("""() => {
      const D = tamaLab.debug, screen = document.querySelector('.ts-screen');
      D.clear(); D.step(0.1);
      const first = screen.toDataURL();
      D.step(1);
      return first !== screen.toDataURL();
    }""")
    if not room_motion: bad("lab", "room monitor, clock or window light did not animate")
    page.emulate_media(reduced_motion="reduce")
    room_still = ev("""() => {
      const D = tamaLab.debug, screen = document.querySelector('.ts-screen');
      D.clear(); D.step(0);
      const first = screen.toDataURL();
      D.step(1);
      return first === screen.toDataURL();
    }""")
    if not room_still: bad("lab", "room animation ignored reduced motion")
    previews = ev("""() => {
      const D = tamaLab.debug, L = D.L, screen = document.querySelector('.ts-screen');
      const saved = { gp: L.gp, room: L.room, rooms: L.rooms, log: L.log };
      try {
        Object.assign(L, { gp: 500, room: 0, rooms: [0] });
        D.press('A'); D.turn(5); D.press('B'); D.press('B'); D.step(0);
        const roomPicture = () => screen.getContext('2d').getImageData(0, 25, 160, 75).data.join(',');
        const original = roomPicture();
        D.press('C'); D.turn(5); D.press('B'); D.step(0);
        if (original === roomPicture() || !D.top.describe().includes('Need 300G')) return 'Space room preview or missing-point amount';
        D.press('B'); D.press('C');
        if (L.gp !== 500 || L.room !== 0 || L.rooms.length !== 1) return 'unaffordable preview changed the room or wallet';
        L.gp = 1000; D.press('B'); D.press('C');
        if (L.gp !== 1000 || L.room !== 0) return 'backing out of a preview made a purchase';
        D.press('B'); D.press('B');
        if (L.room !== 5 || L.gp !== 200 || !L.rooms.includes(5)) return 'buying the previewed room';
        D.press('B'); D.press('B');
        if (L.gp !== 200 || L.rooms.length !== 2) return 'owned room charged again';
        const last = Object.keys(LAB_SEARCH_INDEX).at(-1);
        L.log = [last]; D.clear(); D.press('A'); D.turn(4); D.press('B'); D.turn(2); D.press('B');
        if (!D.top.describe().includes(ATLAS.names[last].name)) return 'recorded character missing from the first page of the Lab Log';
        D.press('B'); D.step(0);
        if (!D.top.describe().includes(HABITATS[LAB_SEARCH_INDEX[last][0].field].short)) return 'field missing from discovery detail';
        return '';
      } finally { D.clear(); Object.assign(L, saved); TSIM.save(); }
    }""")
    if previews: bad("lab", previews)
    page.emulate_media(reduced_motion="no-preference")
    # Egg Hunt with real presses: nine calls, any answer, must end with food in the basket.
    ev("tamaLab.debug.eggHunt('land')")
    for _ in range(40):
        page.locator('.ts-key[data-ts="A"]').click()
        page.wait_for_timeout(60)
        if ev("Object.keys(tamaLab.debug.L.basket).length"): break
    else:
        page.wait_for_timeout(16000)
    if not ev("Object.keys(tamaLab.debug.L.basket).length"): bad("lab", "Egg Hunt gave no food")
    ev("tamaLab.debug.clear()")
    # The first meeting records a Tama. Only a repeat unlocks an optional Garden invitation (Bandai, p. 18).
    # A full Garden keeps all six until the visitor picks a resident and confirms the swap.
    garden = ev("""() => {
      const D = tamaLab.debug, L = D.L, random = Math.random, meet = () => {
        D.clear(); D.meet('land', [], 9); D.step(3); D.press('B');
      };
      try {
        Math.random = () => 0.95;
        meet();
        if (L.log.length !== 1 || L.garden.length) return 'first meeting skipped the invitation rule';
        meet(); D.press('C');
        if (L.garden.length) return 'declined invitation moved the Tama';
        meet(); D.press('B');
        if (L.garden.length !== 1 || L.garden[0].id !== L.log[0]) return 'accepted invitation lost';
        const residents = ATLAS.fields.land.branches.flatMap(b => b.adults).slice(0, 6);
        L.garden = residents.map(id => ({ id }));
        meet(); D.press('B'); D.press('C');
        if (L.garden.map(t => t.id).join() !== residents.join()) return 'cancel replaced a resident';
        meet(); D.press('B'); D.turn(3); D.press('B'); D.turn(1); D.press('B');
        if (L.garden.length !== 6 || L.garden[0].id !== L.log[0] || L.garden.some(t => t.id === residents[3])) return 'chosen replacement failed';
        return '';
      } finally { Math.random = random; D.clear(); }
    }""")
    if garden: bad("lab", garden)

    # Play each field route, hunt and shift from its picker with deterministic buttons and held controls.
    # Advance only the test clock. A finished round must resolve once and preserve its earned food or pay.
    lab_games = ev("""() => {
      const D = tamaLab.debug, L = D.L, errors = [], random = Math.random;
      const totalFood = () => Object.values(L.basket).reduce((a, b) => a + b, 0);
      const run = (scene, ticks, action) => {
        for (let i = 0; i < ticks && D.top === scene; i++) {
          action(i); D.step(1 / 20, i % 10 === 0);
        }
        D.held.A = D.held.B = false;
      };
      try {
        Math.random = () => 0.5;
        const foods = Object.keys(L.basket).slice(0, 3);
        for (const [fid, mode] of Object.entries({land:'Jump rocks',tropical:'Jump rocks',tama:'Jump rocks',water:'Dodge clouds',
          forest:'Dodge clouds',ice:'Dodge clouds',sky:'Catch donuts',cosmic:'Catch donuts'})) {
          D.clear(); D.flight(fid, foods);
          const scene = D.top, searches = L.searches;
          if (!scene.describe().includes(mode)) errors.push(fid + ' wrong travel mode');
          D.press('B'); D.press('C');
          if (D.top !== scene) errors.push(fid + ' ended with C');
          run(scene, 550, i => { if (i % 27 === 0) D.press(i % 2 ? 'A' : 'B'); });
          if (D.top === scene || L.searches !== searches + 1) errors.push(fid + ' journey failed to meet a Tama');
        }
        for (const [row, name] of ['Fluffy Catch', 'Egg Tree', 'Egg Well', 'Build a Bridge'].entries()) {
          D.clear(); D.huntPicker('land'); D.turn(row); D.press('B');
          const scene = D.top, before = totalFood();
          if (row !== 2 && !scene.describe().includes(name)) errors.push(name + ' missing');
          if (row !== 2) D.press('B');
          run(scene, 700, i => {
            if (row === 0) D.held.A = i % 20 < 9;
            if (row === 1) { D.held.A = i % 20 < 4; D.held.B = i % 20 >= 16; }
            if (row === 2 && i % 8 === 0) D.press('B');
            if (row === 3 && i % 10 === 0) D.press('A');
          });
          if (D.top === scene || totalFood() <= before) errors.push(name + ' did not add food');
        }
        for (const [row, name] of ['Dig for Fossils', 'Food Factory', 'Charge UFO', 'Organize Documents', 'Clean Items', 'Watch Hanatchi'].entries()) {
          D.clear(); D.jobPicker(); D.turn(row); D.press('B');
          const scene = D.top, jobs = L.jobs, points = L.gp;
          if (!scene.describe().includes(name)) errors.push(name + ' missing');
          D.press('B');
          if (row === 3) {
            // [2,0,3,1] -> [0,2,3,1] -> [0,2,1,3] -> [0,1,2,3].
            for (const b of 'BAAB AAB'.replace(/ /g, '')) { D.press(b); D.step(0.02); }
          } else {
            run(scene, 700, i => { if (i % 3 === 0) D.press(i % 2 ? 'A' : 'B'); });
          }
          if (L.jobs !== jobs + 1 || L.gp <= points || (row === 3 && L.gp !== points + 300)) errors.push(name + ' payout or finish');
          D.step(1);
          if (L.jobs !== jobs + 1) errors.push(name + ' duplicate payout');
        }
      } finally { Math.random = random; D.held.A = D.held.B = false; D.clear(); }
      return errors;
    }""")
    for problem in lab_games: bad("lab", problem)
    # From Garden, invite exactly one guest, then start all three activities from the visitor in the Room.
    room_games = ev("""() => {
      const D = tamaLab.debug, L = D.L, oldRandom = Math.random, errors = [];
      try {
        Math.random = () => 0.2;
        D.clear(); D.garden(); D.press('B'); D.turn(1); D.press('B'); D.press('B'); D.press('B');
        const guest = L.garden.find(t => t.visiting);
        if (!guest || D.stack.length || L.garden.filter(t => t.visiting).length !== 1) return ['invite over failed'];
        const points = L.gp;
        for (const [row, title] of ['Hide & Seek', 'Pet', "What's Up?"].entries()) {
          D.clear(); D.press('B'); D.press('B'); D.turn(row); D.press('B');
          const scene = D.top, previous = guest.treasures || 0;
          if (!scene.describe().includes(title)) errors.push(title + ' absent');
          D.press('B');
          if (row === 1) {
            // Reversing in the middle must slow the stroke. Finish each full pass, alternating from B.
            D.press('B'); D.step(0.2); D.press('A'); D.step(0.2); D.step(1);
            for (let i = 0; i < 7; i++) { D.press(i % 2 ? 'B' : 'A'); D.step(0.75); }
          } else {
            for (let i = 0; i < 3; i++) { D.step(1.2); D.press('B'); D.step(0.02); }
          }
          if (D.top === scene || guest.treasures !== previous + 1 || L.gp !== points) errors.push(title + ' did not award the guest treasure');
        }
      } finally { Math.random = oldRandom; D.clear(); }
      return errors;
    }""")
    for problem in room_games: bad("lab", problem)
    playdate = ev("""() => {
      const D = tamaLab.debug, L = D.L, random = Math.random, before = JSON.stringify(L);
      try {
        Math.random = () => 0;
        D.clear(); D.press('A'); D.turn(-1); D.press('B'); D.turn(1); D.press('B');
        const scene = D.top;
        if (!scene.describe().includes('Playdate practice')) return 'connection picker';
        const watch = count => { for (let i = 0; i < count; i++) D.step(0.91); D.step(2.02); };
        // This fixed draw yields AA, A/AB/A, and A/A/AC/A. The shortcut tiles are single-touch chords.
        D.press('B'); D.press('C'); watch(2);
        scene.tap(78, 51);
        if (!document.querySelector('.ts-say').textContent.includes('again')) return 'wrong answer should replay the sequence';
        D.press('B'); watch(2);
        for (let i = 0; i < 2; i++) { D.press('A'); D.step(0.25); }
        D.press('B'); watch(3);
        D.press('A'); D.step(0.25); scene.tap(26, 81); D.press('A'); D.step(0.25);
        D.press('B'); watch(4);
        for (let i = 0; i < 2; i++) { D.press('A'); D.step(0.25); }
        D.press('A'); D.press('C'); D.step(0.25); scene.tap(26, 51);
        if (!document.querySelector('.ts-say').textContent.includes('All three')) return 'full sequence';
        D.press('B');
        return D.stack.length || JSON.stringify(L) !== before ? 'practice changed the lab or failed to exit' : '';
      } finally { Math.random = random; D.clear(); }
    }""")
    if playdate: bad("lab", "playdate", playdate)

    # Completing the meter ends the shift immediately. A completed shift pays exactly once.
    charge = ev("""() => {
      const D = tamaLab.debug, before = D.L.gp, jobs = D.L.jobs;
      D.clear(); D.job(); D.press('B');
      for (let i = 0; i < 21; i++) { D.press(i % 2 ? 'A' : 'B'); D.step(0.02); }
      D.step(0.1);
      return [D.L.gp - before, D.L.jobs - jobs];
    }""")
    if charge != [300, 1]: bad("lab", "full Charge UFO meter should finish the shift and pay once", charge)
    ev("tamaLab.debug.clear()")
    # Make a toy (menu: Craft Room is the 4th entry), then send it to Pink Land.
    ev("(tamaLab.debug.L.gp = 1000, tamaLab.debug.craftRoom())")
    for key in ["B", "B", "B", "B"]:
        page.locator('.ts-key[data-ts="%s"]' % key).click()
        page.wait_for_timeout(120)
    made = ev("tamaLab.debug.L.items.length")
    if made != 1: bad("lab", "Craft Room made", made, "items")
    ev("tamaLab.debug.clear()")
    page.locator('.ts-key[data-ts="A"]').click()
    ev("tamaLab.debug.turn(-1)")
    for key in ["B", "B", "B", "B"]:
        page.locator('.ts-key[data-ts="%s"]' % key).click()
        page.wait_for_timeout(120)
    if ev("(TSIM.store.gifts.pink || []).length") != 1: bad("lab", "the toy was not sent to Pink Land")
    if ev("tamaLab.debug.L.items.length") != made: bad("lab", "sending a toy removed it from My Lab")
    docking = ev("""() => {
      const D = tamaLab.debug, screen = document.querySelector('.ts-screen');
      if (!D.top || !D.top.describe().startsWith('Docking Simulation')) return ['missing docking scene'];
      const first = screen.toDataURL();
      D.step(0.5);
      const moving = first !== screen.toDataURL();
      D.step(2);
      return [moving, D.top && D.top.kind, document.querySelector('.ts-say').textContent];
    }""")
    if not docking[0]: bad("lab", "three-tube docking mix did not animate")
    if docking[1] != "message" or "Sent the" not in docking[2]: bad("lab", "docking did not return to the sent-item message", docking[1:])
    crafts = ev("""() => {
      const D = tamaLab.debug, L = D.L;
      D.clear(); D.craftRoom(); D.press('B'); D.press('B'); D.press('B'); D.step(0);
      const screen = document.querySelector('.ts-screen'), first = screen.toDataURL();
      D.turn(1); D.step(0);
      const colorPreview = first !== screen.toDataURL();
      D.clear();
      if (!colorPreview) return ['Craft Room colour preview did not change'];
      function make(kind, design) {
        D.clear(); D.craftRoom(); D.press('B'); D.turn(kind); D.press('B'); D.turn(design); D.press('B'); D.press('B'); D.clear();
      }
      // Garden > Outside Toy > Place > the toy > the spot > Place here? Yes (My Lab manual, p. 19).
      function place(which, spot) {
        D.clear(); D.garden(); D.press('B'); D.press('B'); D.press('B'); D.turn(which); D.press('B'); D.turn(spot); D.press('B'); D.press('B');
      }
      make(0, 1); place(0, 0); place(1, 1); place(0, 1);
      if (L.outsideToys[1] !== L.items[0].key || L.outsideToys[0] !== L.items[1].key) return 'placing a toy over another should swap their spots';
      make(1, 0); D.clear(); D.press('A'); D.turn(4); D.press('B'); D.turn(1); D.press('B'); D.turn(1); D.press('B');
      if (L.deco !== L.items[2].key || !D.top.describe().includes('Researcher level')) return 'Deco Item should be on the researcher card';
      D.clear();
      return '';
    }""")
    if crafts: bad("lab", crafts)
    if errors: bad("lab", errors[:4]); errors.clear()
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    page.goto(URL + "#growth")
    page.wait_for_timeout(200)
    page.goto(URL + "#fun/sim-pink")
    page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=15000)
    purchase = ev("""() => {
      const D = tamaSim.debug, S = D.S;
      const row = TSIM.shopRows(S, 'toys').find((r) => r.key.startsWith('lab:'));
      if (!row || S.toys.includes(row.key)) return 'download should first appear in the shop';
      __sim.clear();
      S.gp = 500;
      S.planet.level = 2;
      D.labMode(); D.press('B'); D.turn(2); D.press('B'); D.turn(-1); D.press('B');
      if (!S.toys.includes(row.key) || S.gp !== 500 - TSIM.priceOf(S, row.price, 'toys')) return 'could not buy the downloaded toy';
      S.placed[S.field] = [row.key];
      const recoloured = row.key.split(':');
      recoloured[3] = '2'; recoloured[4] = row.name.replace('Red ', 'Pink ');
      const key = recoloured.join(':');
      TSIM.store.gifts.pink = [{ key, name: recoloured[4] }];
      TSIM.collectGifts(S);
      if (S.toys.includes(row.key) || !S.toys.includes(key) || S.placed[S.field][0] !== key) return 'new colour should update owned and placed toys';
      if (TSIM.shopRows(S, 'toys').some((r) => r.key === key || r.key === row.key)) return 'already-owned design appeared for sale again';
      if (tamaLab.craftSprite(key).src.toDataURL() === tamaLab.craftSprite(row.key).src.toDataURL()) return 'red and pink downloads look the same';
      return '';
    }""")
    if purchase: bad("pink", purchase)
    page.reload()
    page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=15000)
    if not ev("""() => {
      const s = tamaSim.debug.S, key = Object.values(s.labShop)[0];
      return key && key.split(':')[4] === 'Pink Fountain' && s.toys.includes(key) && s.placed[s.field].includes(key);
    }"""): bad("pink", "downloaded name, colour or placement did not survive a reload")
    page.wait_for_timeout(600)
    if errors: bad("pink after gift", errors[:4])
    print("lab ok")
    # A direct link has only Close. Picker launches return to the exact tile with fresh progress.
    if page.locator(".sheet-top .sheet-back").count(): bad("direct shell link acquired a picker Back button")
    page.goto(URL + "#fun/sim")
    for selector in ('.sim-tile[data-game="sim-pink"]', '.sim-tile[data-game="sim-lab"]', '.sim-edition'):
        tile = page.locator(selector)
        tile.click()
        page.locator("dialog[open] .ts-screen").wait_for()
        if "sim-pink" in selector:
            ev("tamaSim.debug.S.planet.level = 9")
        if selector == ".sim-edition":
            # TAKEPARA & SHINAKO: Purple Sky's save and rules in its own glitter case (Bandai Toys item 01_5996).
            shinako = ev("""() => {
              const root = document.querySelector('dialog[open] .ts'), out = [];
              if (!root || root.dataset.edition !== 'shinako') return ['the TAKEPARA & SHINAKO case is missing: ' + (root && root.dataset.edition)];
              if (root.dataset.game !== 'sim-purple') out.push('the edition should run Purple Sky, not ' + root.dataset.game);
              if (!root.querySelector('.ts-name').textContent.includes('TAKEPARA')) out.push('the shell is not named TAKEPARA & SHINAKO');
              const pills = root.querySelectorAll('.ts-pills .ts-pill').length;
              if (pills !== 5) out.push('the sprite pack panel should list 5 collections, not ' + pills);
              return out;
            }""")
            for line in shinako: bad("shinako", line)
            # A sprite pack loaded from the shell's own panel, then the Guide/Device switch: the look changes both ways
            # and the sprites stay in this browser.
            page.locator("dialog[open] .ts-pack summary").click()
            paths = ev("[...simArt.neededFiles(TSIM.SHELLS.purple.fw).values()]")
            page.locator("dialog[open] .ts-file-input").set_input_files(
                {"name": "stand-in-pack.zip", "mimeType": "application/zip", "buffer": stand_in_zip(paths)})
            page.wait_for_function("""() => {
              const fw = TSIM.SHELLS.purple.fw, map = simArt.field.map(fw, tamaSim.debug.S.field, 0);
              return simArt.has(fw) && !map.lite && !!map.src;
            }""", timeout=20000)
            panel = page.locator("dialog[open] .ts-pack")
            if not panel.locator('.ts-pill[data-fw="water"].is-ready').count(): bad("shinako", "loaded collection was not marked ready")
            kept = ev("simArt.storedCount()")
            if kept < 1: bad("shinako", "no sprites were saved")
            for device, name in [(False, "Switch to Guide graphics"), (True, "Switch to Device graphics")]:
                panel.get_by_role("button", name=name).click()
                page.wait_for_function("""device => {
                  const s = simArt.field.map(TSIM.SHELLS.purple.fw, tamaSim.debug.S.field, 0);
                  return simArt.usingPack() === device && TSIM.store.set.usePack === device && !!s.src && !s.lite === device;
                }""", arg=device)
                if ev("simArt.storedCount()") != kept: bad("shinako", name, "changed the number of stored sprites")
            ev("simArt.clearPacks()")
            if errors: bad("shinako", errors[:4]); errors.clear()
        page.get_by_role("button", name="Back", exact=True).click()
        if not tile.evaluate("e => e === document.activeElement") or ev("tamaSim.debug.open || tamaLab.debug.open"):
            bad("picker Back did not stop the device and restore focus", selector)
        if "sim-pink" in selector and "Lv. 9" not in tile.inner_text(): bad("picker Back showed stale handheld progress")
    ctx.close()
    browser.close()
print("problems:", problems)
sys.exit(1 if problems else 0)
