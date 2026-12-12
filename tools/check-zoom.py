#!/usr/bin/env python3
"""Zoom Arcade check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-zoom.py [light|dark] [port]

Opens the arcade the way a visitor would, on a phone-sized touch screen, then lets a simple
robot play each of the four games to the end. It checks that:

  - the tile pictures on the Fun page and the home banner are painted;
  - every game can be opened from its tile and from its link, and fits the sheet;
  - a round always ends, a careful player can earn a star (within two tries), and doing nothing cannot
    (Feed's first star aside, and one lucky round aside);
  - scores, stars and biofuel are saved, and the tiles and trophy update when the sheet closes;
  - pausing, a phone interruption and an early exit preserve the right score and fuel;
  - swipes scoop between pointer samples, and each Land family fills its cell at five food points;
  - the planet names and food lines still match the guide's own data;
  - nothing logs a script error.

Ends with "problems: 0" when all is well. Takes about a minute.
Needs Python Playwright with Chromium.
"""
import os
import sys
from playwright.sync_api import sync_playwright

THEME = sys.argv[1] if len(sys.argv) > 1 else "light"
PORT = sys.argv[2] if len(sys.argv) > 2 else "8766"
URL = "http://localhost:%s/" % PORT
GAMES = ["blast", "scoop", "feed", "guard"]
ONE_STAR = {"blast": 300, "scoop": 40, "feed": 150, "guard": 30}

# Plays the open game at 60 steps a second of game time, far faster than real time.
# careful=True steers; careful=False leaves the controls alone.
ROBOT = r"""([id, careful, limit]) => {
  const D = zoomArcade.debug, g = D.game, dt = 1 / 60;
  const steer = {
    blast() {
      let aim = 110;
      const drop = g.drops.filter((d) => d.x > 36).sort((a, b) => a.x - b.x)[0];
      if (g.planet && !g.planet.got && g.planet.x > 30) aim = g.planet.y;
      else if (drop) aim = drop.y;
      for (const r of g.rocks) if (r.x > 22 && r.x < 85 && Math.abs(r.y - aim) < r.r + 12) aim = r.y > aim ? r.y - r.r - 18 : r.y + r.r + 18;
      g.hold = g.y + g.vy * 0.22 > Math.max(36, Math.min(200, aim));
    },
    // Three taps a second, each at one of the three oldest poops: quick, but human.
    scoop(n) {
      if (n % 20) return;
      const old = g.poops.slice().sort((a, b) => b.age - a.age).slice(0, 3), p = old[Math.floor(Math.random() * old.length)];
      if (g.egg) g.down({ x: g.egg.x, y: g.egg.y - 5 });
      else if (p) g.down({ x: p.x, y: p.y - 4 });
      g.up();
    },
    // Goes for the lowest right food (or a heart), and steps out from under a wrong one that is about to land.
    feed() {
      const want = D.LINES[g.line].food, r = 16 + g.grow * 5, ok = (i) => i.food === want || i.food === 'heart';
      const food = g.items.filter((i) => ok(i) && i.y < 190).sort((a, b) => b.y - a.y)[0];
      let aim = food ? food.x : g.tx;
      const danger = g.items.filter((i) => !ok(i) && i.y > 120 && Math.abs(i.x - aim) < r + 8).sort((a, b) => b.y - a.y)[0];
      if (danger) aim = danger.x + (aim >= danger.x ? 1 : -1) * (r + 12);
      g.tx = Math.max(12, Math.min(138, aim));
    },
    // Looks for the nearest germ about seven times a second.
    guard(n) {
      if (n % 9) return;
      const germ = g.germs.slice().sort((a, b) => a.d - b.d)[0];
      if (germ) g.ta = Math.atan2(germ.y - 118, germ.x - 75);
    },
  }[id];
  // Care can outlast any limit. At Feed, hearts give lives back: of 40 careful rounds on December 10, 2026, one ran
  // 1,036 seconds, past the 900 this test allows, and that turned a pull request red. So the robot plays with care
  // for five minutes at most, then lets go, and the round ends the way doing nothing ends it.
  const care = Math.min(limit, 300) * 60;
  D.begin();
  let n = 0;
  while (D.mode === 'play' && n < limit * 60) {
    if (careful && n < care) steer(n);
    if (careful && n === care && g.hold) g.hold = false; // the rocket's thrust is the one input a robot can leave held
    D.step(dt, true);
    n++;
  }
  const r = D.result;
  return { mode: D.mode, seconds: Math.round(n / 60), score: g ? g.score : -1, stars: r ? r.stars : -1, best: arcade.zoom[id], fuel: arcade.zoom.fuel,
    liveStars: g ? g._starsEarned || 0 : 0, gifts: zoomArcade.gifts(), stamps: g && g.stamps ? g.stamps.length : 0, saved: JSON.parse(localStorage.getItem('paradise-arcade-v1') || '{}').zoom || null };
}"""

PAINTED = r"""() => [...document.querySelectorAll('main zoom-pic')].map((el) => {
  const cv = el.querySelector('canvas');
  if (!cv || !cv.width) return el.dataset.id + ' has no picture';
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, seen = new Set();
  for (let i = 0; i < d.length; i += 4 * 97) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
  return seen.size > 3 ? '' : el.dataset.id + ' picture is blank';
}).filter(Boolean)"""

FITS = r"""() => {
  const d = document.querySelector('dialog[open]'), s = document.querySelector('.za-stage');
  if (!d || !s) return 'the arcade is not open';
  const r = s.getBoundingClientRect();
  if (d.scrollWidth > d.clientWidth + 1 || d.scrollHeight > d.clientHeight + 1) return 'the sheet scrolls: ' + d.scrollWidth + 'x' + d.scrollHeight + ' in ' + d.clientWidth + 'x' + d.clientHeight;
  if (r.width < 150 || Math.abs(r.width / r.height - 150 / 220) > 0.01) return 'the screen is the wrong shape: ' + r.width + 'x' + r.height;
  return '';
}"""

problems = 0


def expect(ok, label):
    global problems
    if not ok:
        problems += 1
        print("PROBLEM:", label)


# On a fresh Arcade URL, check which decoded images are actually drawn by each game.
# The fixture stores generated blocks. An optional owner-supplied ZIP exercises the same path.
def check_pack(browser):
    ctx = browser.new_context(viewport={"width": 382, "height": 580}, has_touch=True, service_workers="block")
    pg = ctx.new_page()
    pg.goto(URL + "#fun")
    if os.environ.get("PARADISE_SPRITE_ZIP"):
        pg.evaluate("openGame('sim')")
        pg.locator(".ts-file-input").set_input_files(os.environ["PARADISE_SPRITE_ZIP"])
        pg.wait_for_function("typeof simArt !== 'undefined' && simArt.has('water')", timeout=120000)
    else:
        pg.evaluate("""async () => {
          await simHub.loadArt();
          const tile = document.createElement('canvas');
          tile.width = 96; tile.height = 80;
          tile.getContext('2d').fillRect(0, 0, 96, 80);
          const bytes = await (await new Promise(ok => tile.toBlob(ok))).arrayBuffer();
          await new Promise((ok, fail) => {
            const req = indexedDB.open('tama-atlas-sprites');
            req.onerror = fail;
            req.onsuccess = () => {
              const db = req.result, tx = db.transaction('png', 'readwrite');
              for (const key of simArt.neededFiles('water').keys()) tx.objectStore('png').put(bytes, key);
              tx.oncomplete = () => { db.close(); ok(); };
              tx.onerror = fail;
            };
          });
        }""")
    pg.goto(URL + "?arcade-pack-check#fun/scoop")
    pg.wait_for_function("typeof simArt !== 'undefined' && simArt.has('water')")
    expect(pg.evaluate("typeof tamaSim === 'undefined'"), "the arcade loaded shell gameplay for a sprite pack")
    # Capture drawImage only on the isolated test canvas. Gameplay and site drawing keep their normal entry points.
    cue_check = """enabled => {
      const [blast, scoop, feed, guard] = zoomArcade.debug.PLAYS;
      const cv = document.createElement('canvas'); cv.width = 150; cv.height = 220;
      const c = cv.getContext('2d'), drawn = new Set(), draw = c.drawImage.bind(c);
      c.drawImage = (img, ...args) => { drawn.add(img); draw(img, ...args); };
      const role = (name, pal = 0) => simArt.role('water', name, pal);
      const saw = sprite => !!sprite.src && !sprite.lite && drawn.has(sprite.src);
      blast.init();
      for (let k = 0; k < ORIGINAL_TRIPS.length; k++) {
        blast.card = { k, gift: TRAVEL_PAIRS[ORIGINAL_TRIPS[k]][1][0], t: 1, low: false };
        blast.draw(c);
      }
      if (enabled && !ORIGINAL_TRIPS.every((_, k) => saw(role('t' + k)))) return false;
      scoop.init(); scoop.poops[1].dark = true; scoop.draw(c);
      if (enabled && ![0, 1].every(pal => saw(role('poop', pal)))) return false;
      feed.init();
      const lines = zoomArcade.debug.LINES;
      lines.forEach((_, i) => { feed.line = i; feed.draw(c); });
      if (enabled && !lines.every(line => line.ingredients.every(it => saw(simArt.food('water', it.id))))) return false;
      guard.init();
      guard.friends = ['vit', 'sun', 'rice'].map(kind => ({kind, x: 50, y: 80, ph: 0, out: 0}));
      guard.draw(c);
      if (enabled) return ['vitamin', 'ic_sun', 'ic_rice'].every(name => saw(role(name)));
      return ![...drawn].some(img => img instanceof HTMLImageElement && img.src.startsWith('blob:'));
    }"""
    pg.wait_for_function(cue_check, arg=True, timeout=20000)
    settings = ctx.new_page()
    settings.goto(URL + "#fun/sim")
    settings.wait_for_function("typeof simArt !== 'undefined' && simArt.packReady('water')")
    settings.locator("details.ts-pack").evaluate("(el) => el.open = true")
    settings.get_by_role("button", name="Switch to Guide graphics").click()
    pg.bring_to_front()
    pg.wait_for_function("!simArt.usingPack()")
    pg.wait_for_function(cue_check, arg=False)
    pg.reload()
    pg.wait_for_function("typeof simArt !== 'undefined' && simArt.packReady('water') && !simArt.usingPack()")
    pg.wait_for_function(cue_check, arg=False)
    settings.bring_to_front()
    settings.get_by_role("button", name="Switch to Device graphics").click()
    pg.bring_to_front()
    pg.wait_for_function("simArt.usingPack()")
    pg.wait_for_function(cue_check, arg=True, timeout=20000)
    expect(pg.evaluate("typeof tamaSim === 'undefined'"), "changing arcade graphics loaded a shell")

    ctx.close()


with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True)
    context.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % THEME)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
    page.on("console", lambda m: errors.append("console " + m.text[:200]) if m.type == "error" else None)
    mode = lambda: page.evaluate("zoomArcade.debug.mode")

    def tap_screen(x, y):
        """Tap a point given in the game's own 150 x 220 pixels."""
        box = page.locator(".za-screen").bounding_box()
        page.touchscreen.tap(box["x"] + x / 150 * box["width"], box["y"] + y / 220 * box["height"])

    # --- Tiles and pictures ---
    page.goto(URL + "#")
    page.wait_for_timeout(700)
    expect(page.locator(".fun-banner .fun-mini[data-game=zoom]").count() == 1, "the home banner has no Arcade button")
    expect(page.evaluate(PAINTED) == [], "home banner picture: %s" % page.evaluate(PAINTED))
    page.goto(URL + "#fun")
    page.wait_for_timeout(700)
    expect(page.locator("main zoom-pic").count() == 5, "the Fun page should show five arcade pictures")
    expect(page.evaluate(PAINTED) == [], "Fun page pictures: %s" % page.evaluate(PAINTED))

    # --- The guide's own data still matches what the games show ---
    expect(page.evaluate("JSON.stringify(zoomArcade.debug.TRIPS.map((t) => t[0])) === JSON.stringify(ORIGINAL_TRIPS.map((id) => TRAVEL_PAIRS[id][0].toUpperCase()))"),
           "the planet names no longer match TRAVEL_PAIRS in play-data.js")
    expect(page.evaluate("FOOD_CELLS.land.slice(0, 3).map((c) => c.cell).join() === 'Meat,Carrot,Worm' && ATLAS.fields.land.branches.slice(0, 3).map((b) => ATLAS.names[b.id].name).join() === 'Roar Young,Toddle Young,Lick Young'"),
           "Tama Land's food lines changed; check Feed and Grow against them")

    # --- Device moments in the games, as rules (nothing drawn) ---
    # Clean Poop on the device flushes the field with water from the right (Bandai's manual, p. 15).
    flush = page.evaluate("""(() => {
      const F = zoomArcade.debug.PLAYS[1];
      F.init();
      F.poops = [{ x: 30, y: 120, age: 0 }, { x: 120, y: 120, age: 0 }];
      F.broom = { x: 75, y: 150, life: 3 };
      F.scoop(75, 145);
      if (!F.sweep || F.sweep.x < 150) return 'no flush from the right';
      for (let i = 0; i < 30; i++) F.update(1 / 60);
      const xs = F.poops.map((q) => q.x);
      return xs.includes(30) && !xs.includes(120) ? '' : 'poops left after half a second: ' + xs;
    })()""")
    expect(flush == "", "Poop Scoop: the water drop should flush the field from the right (" + flush + ")")
    # An illness on the device is five germs round the cell (Bandai's capture gif_care08.gif); knocking all five cures it.
    ill = page.evaluate("""(() => {
      const G = zoomArcade.debug.PLAYS[3];
      G.init();
      G.ringT = 0.001;
      G.spawnT = G.friendT = 99;
      G.update(1 / 60);
      const ring = G.germs.filter((m) => m.ring).length;
      if (ring !== 5) return 'an illness brought ' + ring + ' germs';
      for (let i = 0; i < 600 && G.germs.length; i++) {
        const m = G.germs[0];
        G.ta = G.a = Math.atan2(m.y - 118, m.x - 75);
        G.update(1 / 60);
      }
      return G.score >= 15 && G.hp === 3 ? '' : 'after the illness: score ' + G.score + ', hearts ' + G.hp;
    })()""")
    expect(ill == "", "Germ Guard: five germs at once, and a cure for knocking all five (" + ill + ")")

    # When two objects arrive together, the field, evolution and game-over pictures must match the outcome.
    overlaps = page.evaluate("""() => {
      const [, scoop, feed, guard] = zoomArcade.debug.PLAYS;
      scoop.init();
      scoop.poops = [25, 36, 47, 58, 69, 140].map(x => ({ x, y: 100, age: 6 }));
      scoop.sweep = { x: 144, t: 0 };
      scoop.update(1 / 60);

      feed.init();
      feed.grow = 0.8; feed.lives = 1; feed.spawnT = 10;
      const foods = zoomArcade.debug.LINES.map(line => line.food);
      const item = food => ({food, portion: 0, x: feed.x, y: 187, v: 0, ph: 0});
      feed.items = [item(foods[feed.line]), item(foods[(feed.line + 1) % 3])];
      feed.update(1 / 60);

      guard.init();
      guard.hp = 1; guard.rice = 5; guard.suns = 4;
      guard.germs = [{...guard.spawn('germ', 12), a: 0, d: 14}];
      guard.friends = [{...guard.spawn('sun', 12), a: 0, d: 14}];
      guard.update(1 / 60);
      return [!scoop.sick && scoop.dark === 5, !feed.end && feed.party > 0 && feed.lives === 1,
              !!guard.end && guard.hp === 0 && guard.score === 0];
    }""")
    for passed, label in zip(overlaps, ["a flush removed the sixth decayed poop", "a full cell started evolution",
                                        "a lethal germ reached the cell before a sun"]):
        expect(passed, "incorrect outcome when " + label)

    # --- The dial: first visit shows the egg, then the four levels ---
    page.tap(".zoom-card:not(.sim-card)")
    page.wait_for_timeout(500)
    expect(mode() == "intro", "the first visit should start with the egg")
    expect(page.locator(".za-stage").get_attribute("data-shell") == "pink", "the arcade bezel should match the active shell")
    expect(page.evaluate(FITS) == "", "dial: " + page.evaluate(FITS))
    page.tap("[data-za=dial]")
    page.wait_for_timeout(2600)
    expect(mode() == "menu" and page.evaluate("arcade.zoom.intro === true"), "pressing the dial should hatch the planet and open the menu")
    page.tap("[data-za=in]")
    page.wait_for_function("zoomArcade.debug.z > 0 && zoomArcade.debug.z < 1")
    page.wait_for_function("zoomArcade.debug.z === 1")
    expect(page.evaluate("zoomArcade.debug.z") == 1, "the zoom-in button should move to the Field level")
    page.tap("[data-za=l3]")
    page.wait_for_timeout(1200)
    expect(page.evaluate("zoomArcade.debug.z") == 3, "the Cell badge should move to the Cell level")
    page.tap("[data-za=play]")
    page.wait_for_timeout(700)
    expect(mode() == "play" and page.evaluate("zoomArcade.debug.game.id") == "guard", "Play at the Cell level should open Germ Guard")
    page.tap("[data-za=quit]")
    page.wait_for_timeout(700)
    expect(mode() == "menu", "the corner dial should lead back to the menu")
    page.tap("[data-action=close]")
    page.wait_for_timeout(300)
    expect(not page.evaluate("zoomArcade.debug.open") and page.locator("dialog[open]").count() == 0, "closing the sheet should stop the arcade")

    # --- Real taps: open Poop Scoop from its tile and scoop the first poop ---
    page.tap(".arc-tile[data-game=scoop]")
    page.wait_for_timeout(600)
    expect(mode() == "play" and not page.evaluate("zoomArcade.debug.started"), "a tile should open its game's ready screen")
    tap_screen(52, 124)
    page.wait_for_timeout(200)
    expect(page.evaluate("zoomArcade.debug.started && zoomArcade.debug.game.score") == 1, "tapping a poop should scoop it")
    expect(page.evaluate("zoomArcade.debug.game.splashes.length > 0"), "scooping fresh poop should draw a splash and wisps")
    page.tap("[data-za=pause]")
    time_paused = page.evaluate("zoomArcade.debug.game.t")
    page.wait_for_timeout(150)
    expect(page.evaluate("zoomArcade.debug.game.t") == time_paused, "a paused round kept running")
    page.tap("[data-za=resume]")
    page.wait_for_function("zoomArcade.debug.game.t > %s" % time_paused)
    # A tap beside the sheet must not end a round in progress.
    page.touchscreen.tap(195, 12)
    page.wait_for_timeout(300)
    expect(page.evaluate("zoomArcade.debug.open"), "a tap beside the sheet closed a round in progress")
    # Leaving early keeps the score.
    page.tap("[data-action=close]")
    page.wait_for_timeout(300)
    expect(page.evaluate("arcade.zoom.scoop") >= 1, "leaving a round early should keep its score")
    expect("Best" in page.locator(".arc-tile[data-game=scoop] em").inner_text(), "the tile should show the new best score")

    # A phone can send a very quick swipe as one move. Its midpoint still lands on the poop,
    # and the reward belongs to the player even if they leave before the flight to the tank ends.
    page.evaluate("openGame('scoop')")
    box = page.locator(".za-screen").bounding_box()
    y = box["y"] + 124 / 220 * box["height"]
    page.mouse.move(box["x"] + 32 / 150 * box["width"], y)
    page.mouse.down()
    page.mouse.move(box["x"] + 72 / 150 * box["width"], y, steps=1)
    expect(page.evaluate("zoomArcade.debug.game.score === 1 && zoomArcade.debug.game.bank === 1"), "quick swipe missed a fresh scoop or delayed its fuel")
    page.mouse.up()
    page.tap("[data-action=close]")
    page.wait_for_function("!zoomArcade.debug.open")

    # Waiting on instructions must not raise the difficulty of Germ Guard. Returning from a
    # phone interruption releases the controls and leaves the round paused until the next tap.
    page.evaluate("openGame('guard'); zoomArcade.debug.step(60, true)")
    tap_screen(110, 118)
    expect(page.evaluate("zoomArcade.debug.game.t < 2"), "Germ Guard counted the tutorial as a minute of play")
    vitamin = page.evaluate("""() => {
      const d = zoomArcade.debug, g = d.game;
      const at = (kind, distance) => ({...g.spawn(kind, 12), a: 0, d: distance});
      g.a = g.ta = -Math.PI / 2; g.germs = [at('germ', 60)]; g.friends = [at('vit', 14)];
      d.step(0.016, true);
      const waiting = g.vitamin && g.germs.length === 1;
      g.germs.push(at('germ', 14));
      d.step(0.016, true);
      const first = !g.vitamin && g.hp === 3 && g.germs.length === 1;
      g.germs.push(at('germ', 14));
      d.step(0.016, true);
      return waiting && first && g.hp === 2 && g.shocks.length > 0;
    }""")
    expect(vitamin, "one vitamin should remain until a germ reaches the cell, with a matching shockwave")
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    expect(page.locator("[data-za=resume]").is_visible(), "an interrupted round should offer Resume")
    page.tap("[data-za=leave]")
    page.wait_for_function("zoomArcade.debug.mode === 'menu'")
    page.tap("[data-action=close]")
    page.wait_for_function("!zoomArcade.debug.open")

    # Play three exact food routes. Gold grants an arcade score bonus but keeps the
    # ingredient's actual food points (2 + 2 + 1, even when the final food is gold).
    food_routes = page.evaluate("""() => {
      openGame('feed');
      const D = zoomArcade.debug, g = D.game;
      D.begin();
      return D.LINES.map((line, i) => {
        g.line = i; g.grow = g.party = 0; g.streak = g.run = 0; g.spawnT = 10;
        const fills = [1, 1, 0].map((portion) => {
          g.movedAt = g.t;
          g.items = [{ food: line.food, portion, gold: !portion, x: g.x, y: 187, v: 0, ph: 0 }];
          D.step(0.016, true);
          return Math.round(g.grow * 5);
        });
        return [line.young, fills, g.party > 0, g.reaction > 0 && g.comboGlow > 0];
      });
    }""")
    for (name, fills, full, glow), expected in zip(food_routes, ["Roar Young", "Toddle Young", "Lick Young"]):
        expect(name == expected and fills == [2, 4, 5] and full, "wrong food points or Young for %s: %s" % (name, fills))
        expect(glow, "catching a combo food should glow around the Tama")
    page.tap("[data-action=close]")
    page.wait_for_function("!zoomArcade.debug.open")

    # --- Active shell habitats, foods and persistent Travel Souvenir Passport ---
    hab_check = page.evaluate("""(() => {
      const fields = Object.keys(ATLAS.fields);
      for (const fid of fields) {
        const lines = zoomArcade.debug.linesFor(fid);
        if (lines.length !== 3) return fid + ": wrong line count";
        for (let i = 0; i < 3; i++) {
          const pts = lines[i].ingredients.map((x) => x.points).join(",");
          const wantYoung = ATLAS.names[ATLAS.fields[fid].branches[i].id].name;
          if (pts !== "1,2" || lines[i].young !== wantYoung) return fid + ":" + i + ":" + pts + ":" + lines[i].young;
        }
      }
      const prevModel = state.model, prevField = state.field;
      state.model = "neon"; state.field = "cosmic";
      openGame("feed");
      const D = zoomArcade.debug, g = D.game;
      const shellAttr = document.querySelector(".za-stage")?.dataset.shell;
      const fField = g.field, youngs = D.LINES.map((l) => l.young).join(",");
      D.begin(); g.lives = 1; g.line = 0;
      g.items = [{ food: D.LINES[1].food, portion: 0, x: g.x, y: 187, v: 0, ph: 0 }];
      for (let i = 0; i < 120 && D.mode === "play"; i++) D.step(1 / 60, false);
      const href = document.querySelector(".za-guide")?.getAttribute("href") || "";
      closeSheet();
      state.model = prevModel; state.field = prevField;
      return shellAttr === "neon" && fField === "cosmic" && youngs === "Piko Young,Slithr Young,Orbit Young" && href === "#foods/neon/cosmic/0"
        ? ""
        : [shellAttr, fField, youngs, href].join(" | ");
    })()""")
    expect(hab_check == "", "shell habitat & food lines failed: " + str(hab_check))
    page.wait_for_function("!zoomArcade.debug.open")

    passport_check = page.evaluate("""(() => {
      arcade.zoom.gifts = 0; arcade.zoom.intro = true; saveArcade();
      openGame("blast");
      const D = zoomArcade.debug, S0 = D.game;
      D.begin();
      S0.planet = { k: 2, x: 33, y: S0.y, got: false };
      D.step(1 / 60, false);
      const firstGift = S0.card && S0.card.gift, firstFresh = S0.card && S0.card.fresh, c1 = zoomArcade.gifts();
      closeSheet();
      openGame("blast");
      D.begin();
      D.game.planet = { k: 2, x: 33, y: D.game.y, got: false };
      D.step(1 / 60, false);
      const secondGift = D.game.card && D.game.card.gift, secondFresh = D.game.card && D.game.card.fresh, c2 = zoomArcade.gifts();
      const savedGifts = (JSON.parse(localStorage.getItem("paradise-arcade-v1") || "{}").zoom || {}).gifts || 0;
      closeSheet();
      return firstGift === "Bento Beret" && firstFresh && c1 === 1 && secondGift === "Big Rice Scoop" && secondFresh && c2 === 2 && savedGifts === (1 << 4 | 1 << 5)
        ? ""
        : [firstGift, firstFresh, c1, secondGift, secondFresh, c2, savedGifts].join(" | ");
    })()""")
    expect(passport_check == "", "persistent travel souvenirs failed: " + str(passport_check))
    page.wait_for_function("!zoomArcade.debug.open")
    page.evaluate("openGame('zoom')")
    page.wait_for_timeout(300)
    expect(not page.locator("[data-za=passport]").is_hidden(), "Space menu should show the Travel Souvenir Passport button")
    page.tap("[data-za=passport]")
    page.wait_for_timeout(200)
    expect(mode() == "passport" and page.evaluate("zoomArcade.debug.passIdx") == 2, "Passport should open on the first collected planet")
    expect(page.evaluate(FITS) == "", "passport: " + page.evaluate(FITS))
    page.tap("[data-za=p5]")
    page.wait_for_timeout(150)
    expect(page.evaluate("zoomArcade.debug.passIdx") == 5, "Tapping a planet tab in Passport should select that planet")
    page.tap("[data-za=passRoute]")
    page.wait_for_timeout(120)
    expect(page.evaluate("zoomArcade.debug.passRoute") == "jade", "Passport route pill should cycle to Jade route")
    page.tap("[data-za=passRoute]")
    page.wait_for_timeout(120)
    expect(page.evaluate("zoomArcade.debug.passRoute") == "late", "Passport route pill should cycle to Tropical/Island route")
    page.tap("[data-za=passBack]")
    page.wait_for_timeout(200)
    expect(mode() == "menu", "Back in Passport should return to the Space menu")
    # Zoom into Field level and test on-screen Habitat Switcher button
    page.tap("[data-za=l1]")
    page.wait_for_timeout(900)
    expect(not page.locator("[data-za=hab]").is_hidden(), "Field menu should show the on-screen Habitat Switcher button")
    expect(page.evaluate(FITS) == "", "field hab button: " + page.evaluate(FITS))
    f_before = page.evaluate("zoomArcade.debug.field")
    page.tap("[data-za=hab]")
    page.wait_for_timeout(150)
    f_after = page.evaluate("zoomArcade.debug.field")
    expect(f_before != f_after, "Tapping Habitat Switcher should cycle the active shell's habitat")
    page.evaluate("state.field = modelsById[state.model].start")
    page.tap("[data-action=close]")
    page.wait_for_function("!zoomArcade.debug.open")

    # --- Shell-specific 10-planet routes, Full-Tank Launch Shield, Wish Rings, Shirotama & Chef Dish ---
    next_level_check = page.evaluate("""(() => {
      const prevM = state.model, prevF = state.field;
      state.model = 'orange'; state.field = 'tropical';
      arcade.zoom.gifts = 0; arcade.zoom.fuel = 100; saveArcade();
      openGame('blast');
      const D = zoomArcade.debug, S0 = D.game;
      const routeStr = S0.route.join(',');
      const startShield = S0.shield;
      D.begin();
      D.step(1 / 60, false);
      const maxToast = S0.note && S0.note.str;
      // Land on Monster Planet (k=8) and Angel Planet (k=9), plus fly through a Shooting Star Wish Ring
      S0.planet = { k: 8, slot: 3, x: 33, y: S0.y, got: false };
      S0.wishes = [{ x: 33, y: S0.y, ph: 0 }];
      D.step(1 / 60, false);
      const monsterGift = S0.card && S0.card.gift;
      const wishCount = S0.wished, rainbowOn = S0.rainbowT > 0;
      S0.planet = { k: 9, slot: 5, x: 33, y: S0.y, got: false };
      D.step(1 / 60, false);
      const angelGift = S0.card && S0.card.gift;
      const saved20 = (JSON.parse(localStorage.getItem('paradise-arcade-v1') || '{}').zoom || {}).gifts || 0;
      closeSheet();

      // Chef's Cooked Meal cloche bonus (+2 cell points, +25 score bonus)
      openGame('feed');
      const F0 = D.game, L0 = F0.lines[F0.line];
      D.begin();
      F0.items = [{ food: L0.food, portion: 1, gold: false, cooked: true, x: F0.x, y: 187, v: 0, ph: 0 }];
      D.step(1 / 60, false);
      const cookedMeals = F0.meals, cookedGrow = Math.round(F0.grow * 5);
      closeSheet();

      // Shirotama helper cameo on 4+ scoop streak
      openGame('scoop');
      const P0 = D.game;
      D.begin();
      P0.poops = [0, 1, 2, 3].map((i) => ({ x: 50, y: 130, age: 0 }));
      P0.scoop(50, 126);
      const shiroOn = P0.shiroT > 0;
      closeSheet();

      state.model = prevM; state.field = prevF;
      const ok = routeStr === '0,1,2,8,7,9,6' && startShield && maxToast === 'MAX FUEL! SHIELD!' &&
        monsterGift === 'Devil Horn Headband' && angelGift === 'Angel’s welcome hat' &&
        wishCount === 1 && rainbowOn && saved20 === ((1 << 16) | (1 << 18)) &&
        cookedMeals === 1 && cookedGrow === 2 && shiroOn;
      return ok ? '' : JSON.stringify({ routeStr, startShield, maxToast, monsterGift, angelGift, wishCount, rainbowOn, saved20, cookedMeals, cookedGrow, shiroOn });
    })()""")
    expect(next_level_check == "", "next-level Zoom Arcade checks failed: " + str(next_level_check))
    page.wait_for_function("!zoomArcade.debug.open")

    # The rocket keeps its shape (the owner's request, December 11): climbing, level and sinking draw the same pixels.
    # The screen is drawn a whole number of times larger than 150 x 220 (the nearest above its size on the page) and
    # shrunk smoothly to fit, so every art pixel is the same size wherever a sprite stands; within a twentieth of a
    # whole number it keeps hard edges. The rocket was sheared as it moved from December 8, and rows of every sprite
    # came out a screen pixel taller or shorter depending on where they stood.
    steady = page.evaluate("""() => {
      openGame('blast');
      const D = zoomArcade.debug, g = D.game, cv = document.querySelector('dialog[open] .za-screen');
      D.begin();
      const n = cv.width / 150, k = cv.getBoundingClientRect().width * Math.min(devicePixelRatio, 3) / 150,
        exact = Math.abs(k - Math.round(k)) < 0.05, edges = getComputedStyle(cv).imageRendering;
      if (n !== Math.round(n) || cv.height !== 220 * n) return 'the screen is ' + cv.width + ' x ' + cv.height + ', not a whole multiple of 150 x 220';
      if (n !== (exact ? Math.round(k) : Math.ceil(k))) return 'the screen is shown ' + k.toFixed(2) + ' times larger and drawn ' + n + ' times';
      if (edges !== (exact ? 'pixelated' : 'auto')) return 'shown ' + k.toFixed(2) + ' times larger with image-rendering ' + edges;
      // Every line under the screen fits two lines on the outer screen (232 to 234 pixels for the line) with a tenth to
      // spare, measured here at 212, since browsers set the same words a little wider or narrower. The screen keeps
      // room for the longest, so one line a hair too long makes the screen smaller everywhere (pull request #102).
      const st = document.querySelector('dialog[open] .za .arc-status'), probe = st.cloneNode(false), long = [];
      probe.removeAttribute('role');
      probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;min-height:0;width:212px';
      st.after(probe);
      probe.textContent = 'Tap';
      const one = probe.getBoundingClientRect().height;
      for (const [line, guide] of D.captionLines(true)) {
        const span = document.createElement('span');
        span.textContent = line + ' ';
        if (guide) span.append(Object.assign(document.createElement('b'), { className: 'za-guide', textContent: guide }));
        probe.replaceChildren(span);
        if (probe.getBoundingClientRect().height > one * 2 + 2) long.push(line);
      }
      probe.remove();
      if (long.length) return 'longer than two lines on the outer screen, with a tenth to spare: ' + long.join(' | ');
      const pictures = [-80, -40, 0, 40, 84].map((vy) => {
        Object.assign(g, { y: 110, vy, hold: false, rocks: [], drops: [], powers: [], puffs: [], inv: 0, magnet: 0, shield: false });
        D.step(0);
        return Array.from(cv.getContext('2d').getImageData(18 * n, 102 * n, 30 * n, 17 * n).data).join();
      });
      return pictures.every((p) => p === pictures[0]) ? '' : 'the rocket changes shape as it climbs or sinks';
    }""")
    expect(steady == "", "Blast-off: " + steady)
    page.tap("[data-action=close]")
    page.wait_for_function("!zoomArcade.debug.open")
    # Safari limits the memory all canvases on a page may use: the enlarged screen is let go when the sheet closes.
    expect(page.evaluate("[...document.querySelectorAll('.za-screen')].every((cv) => cv.width === 0)"), "the arcade's enlarged screen should be let go when the sheet closes")

    # --- A robot plays every game: once doing nothing, once with care ---
    for game in GAMES:
        page.evaluate("localStorage.removeItem('paradise-arcade-v1'); Object.assign(arcade.zoom, { blast: 0, scoop: 0, feed: 0, guard: 0, fuel: 0, gifts: 0 })")
        page.evaluate("openGame('%s')" % game)
        page.wait_for_timeout(400)
        expect(page.evaluate(FITS) == "", game + ": " + page.evaluate(FITS))
        # Measured on December 10, 2026 over 150 rounds a game: doing nothing ends a Feed round in 10 to 79 seconds
        # and the other games in 7 to 16. Food keeps landing on a Tama left standing, so one idle Feed round in 150
        # earned two stars. One lucky round is allowed, as for the careful robot below; two in a row is a problem.
        lazy_stars = 1 if game == "feed" else 0
        idle = page.evaluate(ROBOT, [game, False, 300])
        if idle["mode"] == "result" and idle["stars"] > lazy_stars:
            page.wait_for_timeout(900)
            page.tap("[data-za=again]")
            page.wait_for_timeout(700)
            idle = page.evaluate(ROBOT, [game, False, 300])
        expect(idle["mode"] == "result", "%s: doing nothing should end the round, but it ran %s seconds" % (game, idle["seconds"]))
        expect(idle["stars"] <= lazy_stars, "%s: doing nothing earned %s stars with %s points, twice in a row" % (game, idle["stars"], idle["score"]))
        page.wait_for_timeout(900)
        page.tap("[data-za=again]")
        page.wait_for_timeout(700)
        expect(mode() == "play", game + ": Again should start a new round")
        played = page.evaluate(ROBOT, [game, True, 900])
        if played["mode"] == "result" and played["score"] < ONE_STAR[game]:
            # The games are random and the robot is simple: one unlucky round is allowed, two in a row is a problem.
            page.wait_for_timeout(900)
            page.tap("[data-za=again]")
            page.wait_for_timeout(700)
            played = page.evaluate(ROBOT, [game, True, 900])
        expect(played["mode"] == "result", "%s: a round should end, but it ran %s seconds" % (game, played["seconds"]))
        expect(played["score"] >= ONE_STAR[game], "%s: a careful player scored only %s" % (game, played["score"]))
        expect(played["liveStars"] >= 1, "%s: mid-round live star HUD did not count earned stars" % game)
        expect(played["saved"] and played["saved"][game] == played["best"] and played["best"] >= played["score"], "%s: the best score was not saved" % game)
        guide = page.locator(".za-guide")
        expect(guide.is_visible(), game + ": the score card should lead to the related device guide")
        if game == "scoop":
            expect(played["fuel"] > 0, "scoop: scooped poop should fill the rocket's tank")
        if game == "blast":
            expect(played["stamps"] >= 1 and played["gifts"] >= 1, "blast: reaching a planet should save a souvenir in the passport")
        print("%-6s idle %4s points in %3ss · careful %5s points, %s stars, in %3ss" % (game, idle["score"], idle["seconds"], played["score"], played["stars"], played["seconds"]))
        page.wait_for_timeout(900)
        page.tap("[data-za=back]")
        page.wait_for_timeout(700)
        expect(mode() == "menu", game + ": Back should return to the dial")
        page.tap("[data-action=close]")
        page.wait_for_timeout(300)

    # --- Stars reach the Fun page, and each game opens from its link ---
    stars = page.evaluate("zoomArcade.stars()")
    expect(str(stars) + " of 12 stars" == page.locator(".zoom-card:not(.sim-card) small").inner_text(), "the Zoom Arcade card should show the stars earned")
    expect("Arcade star" in page.locator("main .trophies").text_content(), "the trophy shelf should list the Arcade star trophy")
    for game in ["zoom"] + GAMES:
        page.goto(URL + "#fun/" + game)
        page.wait_for_timeout(600)
        expect(page.evaluate("zoomArcade.debug.open"), "#fun/%s should open the arcade" % game)
    page.goto(URL + "#fun")
    page.wait_for_timeout(500)
    expect(not page.evaluate("zoomArcade.debug.open"), "leaving the link should close the arcade")

    # Reduced motion keeps a held rocket thrust visible without generating moving exhaust particles.
    reduced_page = context.new_page()
    reduced_page.emulate_media(reduced_motion="reduce")
    reduced_page.goto(URL + "#")
    reduced = reduced_page.evaluate("""() => {
      openGame('blast');
      const d = zoomArcade.debug;
      d.begin();
      d.game.hold = true;
      for (let i = 0; i < 30; i++) d.step(1 / 60, true);
      return { requested: matchMedia('(prefers-reduced-motion: reduce)').matches, puffs: d.game.puffs.length };
    }""")
    expect(reduced["requested"] and reduced["puffs"] == 0, "reduced motion should keep rocket exhaust static")
    reduced_page.close()

    if THEME == "light":
        check_pack(browser)

    for e in errors:
        expect(False, e)
    browser.close()
print(THEME, "problems:", problems)
sys.exit(1 if problems else 0)
