#!/usr/bin/env python3
"""Touch check for the shell simulators, My Lab and the Zoom Arcade. Run the test copy first
(node tools/dev-server.mjs), then:

    python3 tools/check-touch.py [light|dark] [port]

Plays them with fingers, as a phone sends them (touch events, which the pages read as pointer events),
on the size of iPhone Duo's outer screen held upright. It checks that:

  - the card that says what touch does shows the first time on a touch screen, and goes when tapped;
  - a shell can be started by touch alone: tap to begin, slide the letters and tap them to name the
    planet, tap for the Egg Bang and the egg;
  - in a view, a tap opens the menu, a tap beside the menu closes it, a tap on an item chooses it;
    a swipe and a pinch zoom in and out; holding the screen opens Lab mode, where a swipe and the
    arrows move and a swipe down leaves; lists move with a drag, light a row with a tap and choose
    it with a second; a swipe right goes back;
  - the bigger dial: a press is B, a slide across it and a turn round it zoom, − and + zoom, and
    holding it opens Lab mode;
  - the games: the bath is rubbed clean; two fingers hold A and B at once, and a finger on the screen
    keeps holding while a button is let go; a finger steers the Walking trail and the Concert's violin;
    Lab games take taps on what they show (Feeding Baby Milk, Matching Meals), the screen's sides and
    thirds (Delivering Vitamin, Punching Meteorite) and a held finger (Cloudy Coin Collection);
  - My Lab: a tap opens the menu, a tap there opens the Garden, a swipe right goes back, two fingers
    answer the Egg Hunt's "A + B";
  - the Zoom Arcade: the line under the screen says how fingers zoom, a slow slide over the picture
    scrubs two levels, a flick moves one, a tap zooms in, a pinch zooms;
  - Memory match: a tap turns a card over, so its face shows and its label names the Tama, and a
    second tap turns over a second card.

Nothing may log a script error. Ends with "problems: 0" when all is well. Takes about a minute.
Needs Python Playwright with Chromium.
"""
import re
import math
import sys
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, sync_playwright

THEME = sys.argv[1] if len(sys.argv) > 1 else "light"
PORT = sys.argv[2] if len(sys.argv) > 2 else "8766"
URL = "http://localhost:%s/" % PORT

HELP = r"""
window.__t = {
  run(secs) { const D = tamaSim.debug; for (let i = 0; i < secs * 30; i++) D.step(1 / 30); },
  clear() { tamaSim.kit.clearScenes(); tamaSim.debug.queue.length = 0; tamaSim.debug.S.notes = []; },
  // Midday in the game, so the Tama is awake (see tools/check-sim.py).
  noonAt: 0,
  noon() {
    const S = tamaSim.debug.S;
    if (!this.noonAt) { const d = new Date(); if (d.getHours() >= 12) d.setDate(d.getDate() + 1); d.setHours(12, 0, 0, 0); this.noonAt = d.getTime(); }
    S.clock = this.noonAt;
    if (S.tama) { S.tama.asleep = false; S.tama.nap = 0; }
  },
  kind(D) { const t = (D || tamaSim.debug).top; return t ? t.kind || (t.busy ? 'busy' : 'scene') : ''; },
  said(D) { const t = (D || tamaSim.debug).top; return t && t.describe ? t.describe() : ''; },
  // Note every call of obj[name] in __t.calls[tag], and let it through.
  calls: {},
  spy(obj, name, tag) {
    const f = obj[name], seen = (this.calls[tag] = []);
    obj[name] = function (...a) { seen.push(a); return f.apply(this, a); };
  },
};
"""

problems = 0


def bad(*line):
    global problems
    problems += 1
    print("PROBLEM", *line)


def check_coach_fit(page):
    coach = page.locator('dialog[open] .ts-coach')
    coach.wait_for()
    page.evaluate("document.fonts.ready")
    if not coach.evaluate("""el => {
      const screen = el.getBoundingClientRect();
      const list = el.querySelector('ul');
      return list.scrollHeight <= list.clientHeight + 1 && [...el.querySelectorAll('li, button')].every(row => {
        const r = row.getBoundingClientRect();
        return r.left >= screen.left && r.top >= screen.top && r.right <= screen.right && r.bottom <= screen.bottom;
      });
    }"""): bad("first-run instructions or Got it button clipped at 320px", page.url)


class Fingers:
    """Touches sent through the DevTools protocol, placed in a canvas's own pixels."""

    def __init__(self, page, cdp):
        self.page, self.cdp, self.box = page, cdp, None

    def on(self, sel, w, h):
        r = self.page.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }", sel)
        self.box = (r[0], r[1], r[2], r[3], w, h)

    def at(self, x, y):
        left, top, width, height, w, h = self.box
        return (left + x * width / w, top + y * height / h)

    def send(self, kind, pts):
        self.cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in pts.items()]})

    def wait(self, ms):
        self.page.wait_for_timeout(ms)

    def tap_page(self, x, y, ms=50):
        self.send("touchStart", {1: (x, y)})
        self.wait(ms)
        self.send("touchEnd", {})
        self.wait(60)

    def tap(self, x, y, ms=50):
        self.tap_page(*self.at(x, y), ms=ms)

    def hold(self, x, y, ms=850):
        self.tap(x, y, ms=ms)

    def path(self, pts, ms, page=False, flick=False):
        """One finger down at the first point, through the others, and up (at once, for a flick)."""
        pts = [p if page else self.at(*p) for p in pts]
        self.send("touchStart", {1: pts[0]})
        for p in pts[1:]:
            self.wait(ms / max(1, len(pts) - 1))
            self.send("touchMove", {1: p})
        if not flick: self.wait(30)
        self.send("touchEnd", {})
        self.wait(60)

    def drag(self, x0, y0, x1, y1, ms=300, steps=10, flick=False):
        self.path([(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps) for i in range(steps + 1)], ms, flick=flick)

    def pinch(self, cx, cy, d0, d1, ms=300, steps=10):
        a = lambda d: (self.at(cx - d / 2, cy), self.at(cx + d / 2, cy))
        p, q = a(d0)
        self.send("touchStart", {1: p})
        self.wait(20)
        self.send("touchStart", {1: p, 2: q})
        for i in range(1, steps + 1):
            self.wait(ms / steps)
            p, q = a(d0 + (d1 - d0) * i / steps)
            self.send("touchMove", {1: p, 2: q})
        self.wait(30)
        self.send("touchEnd", {})
        self.wait(60)


def rect(page, sel):
    return page.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width / 2]; }", sel)


def check_button_holds(page, fingers, debug):
    a, b = [rect(page, "dialog[open] .ts-key[data-ts='%s']" % key)[:2] for key in "AB"]
    held = lambda: page.evaluate("[%s.held.A, %s.held.B]" % (debug, debug))
    fingers.send("touchStart", {1: a})
    fingers.send("touchStart", {1: a, 2: b})
    if held() != [True, True]: bad(debug, "A and B on the shell did not hold together", held())
    fingers.send("touchEnd", {2: b})
    if held() != [True, False]: bad(debug, "releasing B on the shell also let go of A", held())
    lit = page.locator("dialog[open] .ts-key.is-held").evaluate_all("(caps) => caps.map(cap => cap.dataset.ts)")
    if lit != ["A"]: bad(debug, "the shell should show just A held", lit)
    # The same button held by a keyboard and a finger lasts until the last source lifts.
    page.keyboard.down("a")
    fingers.send("touchEnd", {})
    if held() != [True, False]: bad(debug, "lifting the finger also released the keyboard", held())
    page.keyboard.up("a")
    if held() != [False, False]: bad(debug, "button stuck after both sources lifted", held())
    fingers.send("touchStart", {1: a})
    try:
        page.wait_for_function(f"{debug}.held.A && !{debug}.held.B", timeout=1000)
    except PlaywrightTimeoutError:
        bad(debug, "A did not hold before touch cancellation", held())
    fingers.send("touchCancel", {})
    # Chromium can acknowledge Input.dispatchTouchEvent before delivering pointercancel to the cap.
    try:
        page.wait_for_function(f"!{debug}.held.A && !{debug}.held.B", timeout=1000)
    except PlaywrightTimeoutError:
        bad(debug, "cancelled fingertip left a cap held", held())

    # A focused cap should work like the physical button, including in hold-based games.
    clear = "__t.clear()" if debug == "tamaSim.debug" else "tamaLab.debug.clear()"
    cap = page.locator('dialog[open] .ts-key[data-ts="A"]')
    for key in ("Enter", "Space"):
        page.evaluate(clear)
        cap.focus()
        page.keyboard.down(key)
        first = page.evaluate("__t.said(" + debug + ")")
        page.keyboard.down(key)  # hardware auto-repeat
        if not first or held() != [True, False] or page.evaluate("__t.said(" + debug + ")") != first:
            bad(debug, key, "did not hold the focused cap with a single press")
        page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}))")
        page.keyboard.up(key)
        if held() != [False, False] or page.evaluate("__t.said(" + debug + ")") != first:
            bad(debug, key, "activated again or remained held after pagehide")
    page.evaluate(clear)


with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 320, "height": 568}, is_mobile=True, has_touch=True)
    ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s');localStorage.setItem('paradise-start-dismissed','1')}catch(e){}" % THEME)
    ctx.add_init_script(HELP)
    page = ctx.new_page()
    cdp = ctx.new_cdp_session(page)
    F = Fingers(page, cdp)
    ev = page.evaluate
    errors = []
    page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
    page.on("console", lambda m: errors.append("console " + m.text[:200]) if m.type == "error" else None)

    # The wide Lab screen has less vertical room for the first-run touch card.
    page.goto(URL + "#fun/sim-lab")
    check_coach_fit(page)

    # ---------- A shell ----------
    page.goto(URL + "#growth")
    page.wait_for_timeout(300)
    page.goto(URL + "#fun/sim-pink")
    page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=15000)
    page.wait_for_timeout(300)
    if not ev("tamaSim.debug.touchy"): bad("the simulator did not see a touch screen")
    coach = "!!document.querySelector('dialog[open] .ts-coach:not([hidden])')"
    if not ev(coach): bad("the card about touch did not show the first time")
    check_coach_fit(page)
    F.tap_page(*rect(page, "dialog[open] .ts-coach-ok")[:2])
    if ev(coach) or ev("TSIM.store.set.tip") is not False: bad("the card about touch did not go when tapped")
    page.set_viewport_size({"width": 382, "height": 580})
    page.wait_for_timeout(250)
    F.on("dialog[open] .ts-screen", 128, 128)

    # First start by touch alone.
    shortcuts = page.locator("dialog[open] .ts-zoom button")
    if shortcuts.count() != page.locator("dialog[open] .ts-zoom button:disabled").count():
        bad("zoom or Lab looks available before the first egg")
    F.tap(64, 64)
    if "Name your planet" not in ev("__t.said()"): bad("a tap did not start the naming", ev("__t.said()"))
    F.tap(64, 82)  # the letter in the middle: A
    F.drag(64, 82, 64 + 23 * 2 + 6, 82, ms=450, steps=12)  # two back: OK, then Z
    if "Name: A. Z selected." not in page.locator(".ts-say").inner_text(): bad("the selected letter and name were not reported")
    F.tap(64, 82)
    F.drag(64, 82, 64 - 23 - 6, 82, ms=350, steps=8)  # one on: OK
    F.tap(64, 82)
    if ev("tamaSim.debug.S.planet.name") != "AZ": bad("naming the planet by touch gave", ev("tamaSim.debug.S.planet.name"))
    page.reload()
    page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open")
    F.on("dialog[open] .ts-screen", 128, 128)
    if "AZ" not in ev("__t.said()") or "Egg Bang" not in ev("__t.said()"): bad("reopening lost the named planet's Egg Bang", ev("__t.said()"))
    F.tap(64, 64)  # the Egg Bang
    ev("__t.run(4)")
    if "receive it" not in page.locator(".ts-say").inner_text(): bad("the egg arrival did not explain how to take it")
    F.tap(64, 64)  # the egg
    if ev("tamaSim.debug.S.boot") != 2: bad("the first start by touch did not reach the egg")
    ev("(__t.noon(), TSIM.advance(tamaSim.debug.S, 3, false), __t.run(5), __t.clear())")
    if ev("tamaSim.debug.S.tama.stage") != "baby": bad("the egg did not hatch")

    # A view: tap for the menu, beside it to close it, on an item to choose it.
    F.tap(30, 30)
    if ev("__t.kind()") != "menu": bad("a tap on the screen did not open the menu", ev("__t.kind()"))
    if page.locator("dialog[open] [data-ts-level]:enabled").count(): bad("zoom shortcuts look available inside the care menu")
    F.tap(10, 10)
    if ev("__t.kind()") != "": bad("a tap beside the menu did not close it")
    F.tap(30, 30)
    n = ev("tamaSim.debug.top ? tamaSim.debug.top.describe() : ''")
    F.tap(110, 128 - 3 - (4 * 14 + 9) + 4 + 7)  # the first of four items: Food
    if ev("__t.kind()") != "list" or "Food" not in ev("__t.said()"): bad("a tap on Food did not open the food list", ev("__t.said()"))
    F.drag(40, 70, 120, 70, ms=120, steps=5)  # a swipe right: back
    if ev("__t.kind()") != "": bad("a swipe right did not leave the food list", ev("__t.kind()"))

    # Zooming: a swipe left zooms in, a swipe right out; two fingers closing zoom out, spreading zoom in.
    ev("(__t.clear(), tamaSim.debug.goZoom(2), __t.run(1))")
    F.drag(100, 64, 40, 64, ms=120, steps=5)
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 3: bad("a swipe left did not zoom in", ev("tamaSim.debug.zoom"))
    F.drag(30, 64, 100, 64, ms=120, steps=5)
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 2: bad("a swipe right did not zoom out", ev("tamaSim.debug.zoom"))
    F.pinch(64, 64, 90, 62)
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 1: bad("a pinch did not zoom out one level", ev("tamaSim.debug.zoom"))
    F.pinch(64, 64, 40, 62)
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 2: bad("spreading two fingers did not zoom in one level", ev("tamaSim.debug.zoom"))
    if ev("__t.kind()") != "": bad("pinching opened something", ev("__t.kind()"))

    # Lab mode: hold the screen; swipe and tap the arrows to move; open the shop; a list.
    ev("(__t.clear(), tamaSim.debug.S.planet.level = 3, tamaSim.debug.S.gp = 5000)")
    F.hold(64, 64)
    if ev("__t.kind()") != "lab": bad("holding the screen did not open Lab mode", ev("__t.kind()"))
    if page.locator(".ts-lab").get_attribute("aria-pressed") != "true": bad("Lab shortcut did not show the open Lab")
    F.drag(90, 60, 50, 60, ms=200, steps=6)
    if "Mini Games" not in ev("__t.said()"): bad("a swipe left in Lab mode did not move on", ev("__t.said()"))
    F.tap(10, 64)
    if "Shop" not in ev("__t.said()"): bad("a tap on the left arrow in Lab mode did not move back", ev("__t.said()"))
    F.tap(64, 64)
    if ev("__t.kind()") != "menu": bad("a tap in Lab mode did not open the shop")
    F.tap(110, 128 - 3 - (4 * 14 + 9) + 4 + 7)  # Food
    if ev("__t.kind()") != "list": bad("a tap on the shop's Food did not open its list")
    rows = ev("tamaSim.debug.top.rows.map((r) => r.label)")
    if len(rows) < 3: bad("the shop's food list is too short to test", rows)
    else:
        F.drag(64, 28, 64, 28 + 16 * 2 + 5, ms=400, steps=10)
        if rows[2] not in ev("__t.said()"): bad("dragging down the list did not move two rows", ev("__t.said()"))
        F.tap(64, 28)
        if rows[0] not in ev("__t.said()") or ev("tamaSim.debug.S.gp") != 5000: bad("a tap on a row should light it up, not buy it")
        F.tap(64, 28)
        if ev("tamaSim.debug.S.gp") >= 5000: bad("a second tap on the lit row did not buy it")
    F.drag(30, 64, 110, 64, ms=120, steps=5)
    if ev("__t.kind()") != "menu": bad("a swipe right did not go back to the shop", ev("__t.kind()"))
    F.tap(10, 10)
    if ev("__t.kind()") != "lab": bad("a tap beside the shop did not go back to Lab mode", ev("__t.kind()"))
    F.drag(64, 30, 64, 100, ms=120, steps=5)
    if ev("__t.kind()") != "": bad("a swipe down did not leave Lab mode", ev("__t.kind()"))
    if not page.locator("[data-ts-level='2']").is_enabled() or page.locator(".ts-lab").get_attribute("aria-pressed") != "false":
        bad("leaving Lab did not restore the zoom shortcuts")

    # The dial: press, slide, turn, − and +, hold.
    ev("(__t.clear(), tamaSim.debug.goZoom(2), __t.run(1))")
    cx, cy, r = rect(page, "dialog[open] .ts-dial")
    if r * 2 < 50: bad("the dial is small on this screen:", round(r * 2), "px")
    F.tap_page(cx, cy)
    if ev("__t.kind()") != "panel": bad("pressing the dial did not work as B", ev("__t.kind()"))
    F.tap(64, 64)
    F.path([(cx, cy), (cx + 10, cy), (cx + 20, cy), (cx + 32, cy)], 200, page=True)
    ev("__t.run(1.5)")
    if ev("tamaSim.debug.zoom") != 3: bad("sliding right across the dial did not zoom in", ev("tamaSim.debug.zoom"))
    F.path([(cx, cy), (cx - 15, cy), (cx - 30, cy), (cx - 45, cy), (cx - 58, cy)], 250, page=True)
    ev("__t.run(2)")
    if ev("tamaSim.debug.zoom") != 1: bad("sliding left across the dial did not zoom out two levels", ev("tamaSim.debug.zoom"))
    arc = [(cx + r * 0.8 * math.sin(math.radians(a)), cy - r * 0.8 * math.cos(math.radians(a))) for a in range(-80, 30, 10)]
    F.path(arc, 400, page=True)  # 100 degrees round, clockwise: two marks
    ev("__t.run(2)")
    if ev("tamaSim.debug.zoom") != 3: bad("turning the dial round did not zoom in two levels", ev("tamaSim.debug.zoom"))
    F.tap_page(*rect(page, "dialog[open] [data-ts-step='-1']")[:2])
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 2: bad("the − button did not zoom out", ev("tamaSim.debug.zoom"))
    F.tap_page(*rect(page, "dialog[open] [data-ts-step='1']")[:2])
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 3: bad("the + button did not zoom in", ev("tamaSim.debug.zoom"))
    F.tap_page(cx, cy, ms=850)
    if ev("__t.kind()") != "lab": bad("holding the dial did not open Lab mode", ev("__t.kind()"))

    # An interrupted hold must not open the Lab 600ms later, or turn into a tap.
    ev("__t.clear()")
    F.send("touchStart", {1: (cx, cy)})
    ev("window.dispatchEvent(new Event('blur'))")
    F.wait(660)
    F.send("touchEnd", {})
    if ev("__t.kind()"): bad("the dial acted after the window lost focus", ev("__t.kind()"))
    F.send("touchStart", {1: F.at(64, 64)})
    ev("window.dispatchEvent(new Event('blur'))")
    F.wait(660)
    F.send("touchEnd", {})
    if ev("__t.kind()"): bad("the screen acted after the window lost focus", ev("__t.kind()"))
    # The dial can also be pressed from a hardware keyboard.
    page.locator("dialog[open] .ts-dial").focus()
    page.keyboard.press("Space")
    if ev("__t.kind()") != "panel": bad("Space on the dial did not act as B", ev("__t.kind()"))
    ev("__t.clear()")
    page.keyboard.down("Enter")
    page.wait_for_timeout(680)
    page.keyboard.up("Enter")
    if ev("__t.kind()") != "lab": bad("holding the focused dial did not open Lab exactly once")
    ev("__t.clear()")
    page.keyboard.down("Space")
    ev("window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}))")
    page.wait_for_timeout(680)
    page.keyboard.up("Space")
    if ev("__t.kind()"): bad("a dial press survived pagehide", ev("__t.kind()"))
    ev("(__t.clear(), tamaSim.debug.goZoom(2), __t.run(1))")
    page.locator(".ts-dial").hover()
    for delta, expected in ((-40, 1), (40, 2)):
        page.mouse.wheel(delta, 0)
        page.wait_for_function("lv => tamaSim.debug.zoom === lv", arg=expected, timeout=2500)

    # Clean Tama: rub the screen from side to side.
    ev("(__t.clear(), __t.noon(), tamaSim.debug.goZoom(2), __t.run(1))")
    ev("(tamaSim.debug.press('A'), tamaSim.debug.turn(1), tamaSim.debug.turn(1), tamaSim.debug.press('B'))")
    if "rub the screen" not in ev("__t.said()"): bad("Clean Tama did not start", ev("__t.said()"))
    F.path([(20 if i % 2 == 0 else 108, 64 + (i % 3)) for i in range(10)], 700)
    ev("__t.run(5)")
    if "All clean" not in ev("__t.said()"): bad("rubbing the screen did not finish the wash", ev("__t.said()"))

    # Two fingers hold A and B; a finger stays held while a button is let go.
    ev("(__t.clear(), __t.noon(), tamaSim.games.flags())")
    left, right = F.at(20, 64), F.at(108, 64)
    F.send("touchStart", {1: left})
    F.wait(30)
    F.send("touchStart", {1: left, 2: right})
    F.wait(30)
    if ev("[tamaSim.debug.held.A, tamaSim.debug.held.B]") != [True, True]: bad("two fingers did not hold A and B", ev("[tamaSim.debug.held.A, tamaSim.debug.held.B]"))
    F.send("touchEnd", {2: right})  # the right finger lifts
    F.wait(30)
    if ev("[tamaSim.debug.held.A, tamaSim.debug.held.B]") != [True, False]: bad("lifting one finger let go of the wrong button", ev("[tamaSim.debug.held.A, tamaSim.debug.held.B]"))
    page.locator("dialog[open] .ts-key[data-ts='C']").click()
    if not ev("tamaSim.debug.held.A"): bad("pressing a button let go of the finger on the screen")
    F.send("touchEnd", {})
    F.wait(30)
    if ev("tamaSim.debug.held.A || tamaSim.debug.held.B"): bad("a button stayed held after every finger lifted")
    check_button_holds(page, F, "tamaSim.debug")

    # Walking: the finger steers.
    ev("(__t.clear(), __t.noon(), tamaSim.games.walking(), __t.spy(tamaSim.debug.top, 'point', 'walk'))")
    F.path([(102, 100), (70, 100), (26, 100)], 200)
    xs = [round(c[0]) for c in ev("__t.calls.walk")]
    if not xs or abs(xs[0] - 102) > 3 or abs(xs[-1] - 26) > 3: bad("a finger did not steer the Walking trail", xs)

    # Lab games.
    def lab(gid, wait=3.2):
        ev("(__t.clear(), __t.noon(), tamaSim.debug.S.planet.level = 6, tamaSim.labStart('%s'))" % gid)
        F.tap(64, 64)  # the card: a tap starts it
        ev("__t.run(%s)" % wait)
        if ev("tamaSim.debug.top && tamaSim.debug.top.game ? 1 : 0") != 1: bad(gid, "did not start with a tap")

    lab("milk")
    for row in (0, 1):
        for col in (0, 1, 2):
            F.tap(22 + 42 * col, 50 + 50 * row)
    if ev("tamaSim.debug.top.game.score") < 1: bad("tapping each baby in Feeding Baby Milk fed none")
    lab("meals", 7.4)  # the countdown, then the four seconds when every dish shows
    ev("__t.spy(tamaSim.debug.top.game, 'press', 'meals')")
    F.tap(63, 39)
    F.tap(13, 66)
    if ev("__t.calls.meals.map((c) => c[0]).join('')") != "BB": bad("tapping two dishes in Matching Meals did not open them", ev("__t.calls.meals"))
    lab("vitamin")
    ev("__t.spy(tamaSim.debug.top.game, 'press', 'hop')")
    F.tap(20, 64)
    ev("__t.run(0.6)")
    F.tap(108, 64)
    if ev("__t.calls.hop.map((c) => c[0]).join('')") != "AB": bad("the sides of the screen did not hop left and right", ev("__t.calls.hop"))
    lab("meteor")
    ev("__t.spy(tamaSim.debug.top.game, 'press', 'punch')")
    for x in (20, 64, 108): F.tap(x, 64)
    if ev("__t.calls.punch.map((c) => c[0]).join('')") != "ABC": bad("the thirds of the screen did not punch A, B and C", ev("__t.calls.punch"))
    lab("cloud")
    F.send("touchStart", {1: F.at(64, 64)})
    F.wait(60)
    if not ev("tamaSim.debug.held.A"): bad("a finger on the screen did not hold A in Cloudy Coin Collection")
    F.send("touchEnd", {})
    F.wait(60)
    if ev("tamaSim.debug.held.A"): bad("lifting the finger did not let go of A")
    lab("concert")
    ev("__t.spy(tamaSim.debug.top.game, 'point', 'violin')")
    F.path([(26, 100), (98, 100)], 120)
    xs = [round(c[0]) for c in ev("__t.calls.violin")]
    if not xs or abs(xs[-1] - 98) > 3: bad("a finger did not move the violin in the Concert", xs)
    ev("__t.clear()")
    if errors: bad("shell:", errors[:4]); errors.clear()
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    print("shell ok")

    # Reopen an existing Neon save with two unlocked planets. Navigate the extra stop using fingers.
    ev("""() => {
      const S = TSIM.start('neon');
      S.boot = 2; S.planet.name = 'Orbit'; S.planet.level = 4; S.fields = ['cosmic', 'newtama'];
      const t = TSIM.newEgg(S); t.stage = 'kid'; t.id = ATLAS.fields.cosmic.kid;
      t.pts = [2, 0, 0]; S.gp = 937; TSIM.save();
    }""")
    page.goto(URL + "#fun/sim-neon")
    page.reload()
    page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open && tamaSim.kit.shell === 'neon'")
    F.on("dialog[open] .ts-screen", 128, 128)
    ev("(__t.clear(), __t.noon(), tamaSim.debug.goZoom(0), __t.run(1))")
    F.drag(30, 64, 100, 64, ms=120, steps=5)
    ev("__t.run(1)")
    dial = page.locator("dialog[open] .ts-dial")
    if ev("tamaSim.debug.zoom") != -1 or dial.get_attribute("aria-valuetext") != "Galaxy": bad("Neon: swipe past Space did not reach Galaxy")
    if ev("tamaSim.debug.S.planet.name") != "Orbit" or ev("tamaSim.debug.S.gp") != 937: bad("Neon: reopening lost saved progress")
    F.tap(35, 35)       # Galaxy menu
    F.tap(106, 99)      # Switch Planets
    F.tap(107, 100)     # New Tamagotchi, the second planet
    # The Kid comes along as it is, and the screen says what an hour there will do (Tamagotchi Wiki, Tama Field).
    told = ev("tamaSim.debug.top && tamaSim.debug.top.describe && tamaSim.debug.top.describe()") or ""
    if ev("tamaSim.debug.S.field") != "newtama" or ev("tamaSim.debug.S.tama.id") != ev("ATLAS.fields.cosmic.kid") or ev("tamaSim.debug.S.tama.field") != "cosmic":
        bad("Neon: touch switch should take the Kid along without changing it")
    if "came along" not in told: bad("Neon: the move was not explained", told)
    if ev("tamaSim.debug.S.tama.pts") != [2, 0, 0]: bad("Neon: the Kid's food points changed the moment it moved")
    ev("__t.clear()")
    if ev("TSIM.switchField(tamaSim.debug.S, 'tama')"): bad("Neon: moved to a locked planet")
    ev("(__t.noon(), TSIM.advance(tamaSim.debug.S, 61, true))")
    if ev("tamaSim.debug.S.tama.id") != ev("ATLAS.fields.newtama.kid") or ev("tamaSim.debug.S.tama.field") != "newtama": bad("Neon: an hour on the new planet did not change the Kid")
    if ev("tamaSim.debug.S.tama.pts") != [0, 0, 0] or ev("TSIM.foodIcons(tamaSim.debug.S.tama).length"): bad("Neon: old Kid food cells survived the change")
    ev("__t.clear()")
    # Only a Baby or a Kid moves between Neon's planets (Neon manual, p. 12: "Young and Adult Tamas cannot move to a
    # different planet").
    for stage in ("young", "adult", "bb", "dead", "egg"):
        if ev("stage => { tamaSim.debug.S.tama.stage = stage; return TSIM.switchField(tamaSim.debug.S, 'cosmic'); }", stage):
            bad("Neon: prohibited stage switched planets", stage)
    went = ev("(() => { const S = tamaSim.debug.S; S.tama.stage = 'baby'; return [TSIM.switchField(S, 'cosmic'), S.tama.field, TSIM.switchField(S, 'newtama'), S.tama.field]; })()")
    if went != [True, "cosmic", True, "newtama"]: bad("Neon: a Baby should come along to another planet", went)
    ev("(tamaSim.debug.S.tama.stage = 'kid', __t.clear())")
    F.pinch(64, 64, 40, 62)
    ev("__t.run(1)")
    if ev("tamaSim.debug.zoom") != 0: bad("Neon: pinching inward from Galaxy did not reach Space")
    if errors: bad("Neon:", errors[:4]); errors.clear()
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)

    # ---------- My Lab ----------
    page.goto(URL + "#growth")
    page.wait_for_timeout(200)
    page.goto(URL + "#fun/sim-lab")
    page.wait_for_function("typeof tamaLab !== 'undefined' && tamaLab.debug.open", timeout=15000)
    page.wait_for_timeout(300)
    F.on("dialog[open] .ts-screen", 160, 128)
    if ev(coach): bad("the card about touch came back after it was dismissed")
    D = "tamaLab.debug"
    for _ in range(3):
        F.tap(80, 64)
        F.wait(150)
    if ev(D + ".L.boot") != 1: bad("lab: the first start by touch did not finish")
    ev(D + ".clear()")
    F.tap(40, 40)
    if ev("__t.kind(%s)" % D) != "menu": bad("lab: a tap in the room did not open the menu")
    F.tap(150, 128 - 3 - (7 * 14 + 9) + 4 + 14 * 2 + 7)  # the third of seven: Garden
    if not ev("__t.said(%s)" % D).startswith("The Garden"): bad("lab: a tap on Garden did not open it", ev("__t.said(%s)" % D))
    F.drag(30, 64, 120, 64, ms=120, steps=5)
    if ev("__t.kind(%s)" % D) != "": bad("lab: a swipe right did not leave the Garden")
    ev(D + ".eggHunt('land')")
    F.send("touchStart", {1: F.at(30, 64)})
    F.wait(20)
    F.send("touchStart", {1: F.at(30, 64), 2: F.at(130, 64)})
    F.wait(30)
    if ev("[%s.held.A, %s.held.B]" % (D, D)) != [True, True]: bad("lab: two fingers did not hold A and B in the Egg Hunt")
    F.send("touchEnd", {})
    F.wait(60)
    check_button_holds(page, F, D)
    ev(D + ".clear()")
    if errors: bad("lab:", errors[:4]); errors.clear()
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)
    print("lab ok")

    # ---------- Zoom Arcade ----------
    page.goto(URL + "#growth")
    page.wait_for_timeout(200)
    page.goto(URL + "#fun/zoom")
    page.wait_for_function("typeof zoomArcade !== 'undefined' && zoomArcade.debug.open", timeout=15000)
    page.wait_for_timeout(300)
    F.on("dialog[open] .za-screen", 150, 220)
    if ev("zoomArcade.debug.mode") == "intro":
        F.tap(75, 100)
        page.wait_for_timeout(2600)
    if ev("zoomArcade.debug.mode") != "menu": bad("arcade: not at the zoom dial", ev("zoomArcade.debug.mode"))
    line = ev("document.querySelector('dialog[open] .za .arc-status').textContent")
    if "Swipe or pinch" not in line: bad("arcade: the line under the screen does not say how to zoom by touch:", line)
    z = lambda: round(ev("zoomArcade.debug.z"), 2)
    start = z()
    if start != 0: bad("arcade: should open at the outermost level", start)
    F.drag(120, 60, 120 - 80 - 4, 60, ms=900, steps=20)
    page.wait_for_timeout(900)
    if z() != 2: bad("arcade: a slow slide left over two levels' width did not zoom in two levels", z())
    F.drag(60, 60, 100, 60, ms=45, steps=3, flick=True)
    page.wait_for_timeout(900)
    if z() != 1: bad("arcade: a flick right did not zoom out one level", z())
    F.tap(75, 60)
    page.wait_for_timeout(900)
    if z() != 2: bad("arcade: a tap on the picture did not zoom in", z())
    F.pinch(75, 60, 30, 90)
    page.wait_for_timeout(1000)
    if z() != 3: bad("arcade: spreading two fingers did not zoom in", z())
    if ev("zoomArcade.debug.mode") != "menu": bad("arcade: zooming by touch left the zoom dial", ev("zoomArcade.debug.mode"))
    if errors: bad("arcade:", errors[:4]); errors.clear()
    print("arcade ok")

    # ---------- Memory match ----------
    # Its cards stopped turning over on December 11, 2026, when another script's paintCard replaced its own.
    page.goto(URL + "#growth")
    page.wait_for_timeout(200)
    page.goto(URL + "#fun/match")
    page.wait_for_selector("dialog[open] .mcard", timeout=15000)
    cards = page.locator("dialog[open] .mcard")
    for n in (0, 1):
        cards.nth(n).tap()
        page.wait_for_timeout(450)
        card = cards.nth(n)
        label = card.get_attribute("aria-label") or ""
        if "open" not in (card.get_attribute("class") or "").split(): bad("match: card", n + 1, "did not turn over when tapped")
        if label.endswith("face down"): bad("match: card", n + 1, "still says it is face down after a tap:", label)
        face = card.locator(".mcard-face").evaluate("el => getComputedStyle(el).transform")
        # A face turned towards the player is unrotated. When the two cards happen to be a pair, the match pop
        # (scale 1.04) can still be running: a matrix that only scales is a face turned towards the player too.
        m = re.fullmatch(r"matrix\(([\d.]+), 0, 0, ([\d.]+), 0, 0\)", face)
        if face != "none" and not (m and m.group(1) == m.group(2) and 0.99 <= float(m.group(1)) <= 1.05):
            bad("match: card", n + 1, "face is still turned away:", face)
    if errors: bad("match:", errors[:4]); errors.clear()
    print("match ok")
    ctx.close()
    browser.close()

print("problems:", problems)
sys.exit(1 if problems else 0)
