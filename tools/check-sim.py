#!/usr/bin/env python3
"""Shell simulator check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-sim.py [light|dark] [port]

Opens every simulator the way a visitor would, on a phone-sized screen, with guide graphics
(no sprite pack). For each of the seven shells it checks that:

  - the simulator opens from its link, fits the sheet and paints its screen;
  - the first start works with the three buttons: name the planet, the Egg Bang, the egg;
  - the four zoom levels, the pop-up menus and Lab mode open, and feeding fills Hunger;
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
    return ended ? '' : id + ' did not end in ' + limit + ' s';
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

with sync_playwright() as p:
    browser = p.chromium.launch()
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
        for lv in (0, 1, 3, 2):
            ev("(tamaSim.debug.goZoom(%d), __sim.run(1.2))" % lv)
            if ev("tamaSim.debug.zoom") != lv: bad(shell, "zoom level", lv)
            ev("(tamaSim.debug.press('A'), __sim.run(0.2))")
            if ev("tamaSim.debug.stack.length") < 1: bad(shell, "no menu at zoom", lv)
            ev("__sim.clear()")
        before = ev("tamaSim.debug.S.tama.hunger")
        ev("(tamaSim.debug.S.tama.hunger = 3, tamaSim.debug.press('A'), tamaSim.debug.press('B'), tamaSim.debug.press('B'), __sim.run(6), __sim.clear())")
        if ev("tamaSim.debug.S.tama.hunger") <= 3: bad(shell, "feeding did not fill Hunger", before)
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
    ev("tamaLab.debug.meet('land', Object.keys(tamaLab.debug.L.basket).slice(0, 3), 9)")
    page.wait_for_timeout(3000)
    page.locator('.ts-key[data-ts="B"]').click()
    ev("tamaLab.debug.clear()")
    if ev("tamaLab.debug.L.garden.length") != 1 or ev("tamaLab.debug.L.log.length") != 1: bad("lab", "the Tama met on a search should move into the Garden and the Lab Log")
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
    for key in ["B", "B", "B"]:
        page.locator('.ts-key[data-ts="%s"]' % key).click()
        page.wait_for_timeout(120)
    if ev("(TSIM.store.gifts.pink || []).length") != 1: bad("lab", "the toy was not sent to Pink Land")
    if errors: bad("lab", errors[:4]); errors.clear()
    page.keyboard.press("Escape")
    page.wait_for_timeout(150)
    page.goto(URL + "#growth")
    page.wait_for_timeout(200)
    page.goto(URL + "#fun/sim-pink")
    page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=15000)
    if not page.evaluate("tamaSim.debug.S.toys.some((k) => k.startsWith('lab:'))"): bad("pink", "the My Lab toy did not arrive")
    page.wait_for_timeout(600)
    if errors: bad("pink after gift", errors[:4])
    print("lab ok")
    ctx.close()
    browser.close()
print("problems:", problems)
sys.exit(1 if problems else 0)
