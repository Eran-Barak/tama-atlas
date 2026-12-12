#!/usr/bin/env python3
"""Folding-phone and sideways-screen check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-fold.py [light|dark] [port]

Opens the guide at the sizes Safari gives a page on iPhone Duo (WebKit, "WebKit Features for Safari 27.1"):
the outer screen upright and sideways, the inner screen opened like a book and turned upright, and one of two
windows side by side. It also looks at a phone on its side, a short laptop window, and an ordinary phone and
computer, where nothing should have changed. dist/fold.css holds the layouts this checks. It checks that:

  - every page, sheet and game opens with no script error and nothing wider than the screen;
  - the eight navigation tabs, Close and Back are fingertip-sized; Back returns to the tapped character;
  - unfolding a character route puts its portrait opposite its growth steps and keeps its selected route;
  - on a sideways, short screen each game and simulator opens as two pages: the picture on the left half,
    the controls on the right half, and the line between them in the middle of the screen (where an opened
    folding phone folds), with the picture whole and inside the screen;
  - the controls a game needs straight away are in view without scrolling;
  - the simulators' and the arcade's screens are as large as each size has room for (so they cannot
    quietly shrink again), and are drawn in whole proportions;
  - the arcade's screen keeps one size from the dial through each game's hint, a pause and its result;
  - the Zoom Arcade's list of four games opens the game that is tapped, and does not end a round in play;
  - the evolution celebration's button can be reached on the shortest screen, and a tap beside the card closes it;
  - the Mystery Tama box for typing a name stays in the top half of a sideways screen, clear of a keyboard;
  - on an ordinary phone and an ordinary computer window the games still open in one column;
  - a game left open while the phone is unfolded, turned and folded again lays itself out afresh each time,
    with its screen as large as if it had just been opened;
  - the homepage's two cards, Fun zone and My Tama, are a pair of equal height: side by side on the open inner
    screen, a row to swipe on a narrow phone (the next card showing at the right edge, two dots under the row),
    stacked on a computer; the page is never wider than the screen; the Fun zone's games are in the first view
    of both folding screens, also on a day when the My Tama card's lines are long; the My Tama card's six
    numbers follow them, each a fingertip target; and the New here? card under them is one line that opens and
    closes, stays as it was left, and can be put away for good.

    python3 tools/check-fold.py light 8766 --home   looks at the homepage's cards only (a few seconds).

It runs in Chromium, which lays these pages out as Safari does; nothing here can stand in for a look
at a real phone. Ends with "problems: 0" when all is well. Takes about four minutes.
Needs Python Playwright with Chromium.
"""
import sys
from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
THEME = ARGS[0] if len(ARGS) > 0 else "light"
PORT = ARGS[1] if len(ARGS) > 1 else "8766"
URL = "http://localhost:%s/" % PORT
# python3 tools/check-fold.py --sizes   also prints how large each play screen came out, for setting the floors below.
SHOW = "--sizes" in sys.argv
HOME_ONLY = "--home" in sys.argv

# name: (width, height, layout). Layout: 'short' = short and upright, 'pages' = two pages, 'plain' = neither.
SIZES = {
    "outer screen, upright": (382, 580, "short"),
    "outer screen, sideways": (594, 368, "pages"),
    "inner screen, open": (951, 585, "pages"),
    "inner screen, upright": (669, 867, "plain"),
    "two windows side by side": (385, 571, "short"),
    "outer screen, toolbars away": (382, 618, "short"),
    "inner screen, open, toolbars away": (951, 620, "pages"),
    "phone on its side": (844, 390, "pages"),
    "short laptop window": (1280, 650, "pages"),
    "small sideways window": (640, 520, "pages"),
    "small phone": (320, 568, "short"),
    "ordinary phone": (390, 844, "plain"),
    "ordinary computer": (1280, 900, "plain"),
}
# The sizes at which every page and sheet is opened. The others get the games only.
FULL = ("outer screen, upright", "outer screen, sideways", "inner screen, open", "inner screen, upright", "two windows side by side")

ROUTES = ["", "foods", "find-food", "play", "play/pink/timing", "play/pink/travel", "play/pink/games/flags", "play/neon",
          "tama", "compare", "characters", "codes", "codes/lab/all/mame", "search", "search/all/mametchi", "fun", "card", "card/level"]
SHEETS = ["showStickers('all')", "openDetail({id:'mametchi'})", "showAnswers()", "showTamaSearch('land')",
          "showSheet('Levels', levelsBody('pink'))", "showSheet('Missions', missionsBody('pink'))", "openGame('sim')",
          "account.open('home')", "account.open('signup')", "account.open('login')", "account.open('forgot')", "account.open('privacy')"]
# opener: (what it is, the picture on the left page, controls that must be in view at once)
GAMES = {
    "showQuiz()": ("Who's that Tama?", ".quiz-stage", [".quiz-option"]),
    "openGame('mystery')": ("Mystery Tama", None, ["#arc-guess"]),
    "openGame('match')": ("Memory match", ".mgrid", [".mcard"]),
    "openGame('trivia')": ("Growth trivia", ".trivia-q", [".trivia-option"]),
    "openGame('flags')": ("Flags practice", ".flag-stage", [".flag-key", "[data-action='arc-flag-start']"]),
    "openGame('ufo')": ("UFO shuffle", ".ufo-sky", ["[data-action='arc-ufo-start']"]),
    "openGame('egg')": ("Mystery egg", ".egg-stage", [".egg-button"]),
    "openGame('you')": ("Which Tama are you?", ".you-question", [".you-option"]),
    "openGame('you');youPick('ice');youPick('2');youPick('3')": ("Which Tama are you? (result)", ".quiz-stage", []),
    "openGame('zoom')": ("Zoom Arcade", ".za-stage", []),
    "openGame('blast')": ("Biofuel Blast-off", ".za-stage", []),
    "openGame('sim-pink')": ("Pink Land simulator", ".ts-bezel", [".ts-key", ".ts-dial", "[data-ts-step]", "[data-ts-level]", ".ts-say"]),
    "openGame('sim-neon')": ("Neon Planets simulator", ".ts-bezel", [".ts-key", ".ts-dial", "[data-ts-step]", "[data-ts-level]", ".ts-say"]),
    "openGame('sim-lab')": ("My Lab simulator", ".ts-bezel", [".ts-key"]),
}
# The smallest side a simulator's screen (128 pixels square) and the arcade's screen (150 x 220) may have, by screen size.
# They sit a little under what each size gives today; before this layout the open inner screen showed a simulator at 231.
SIM_MIN = {"outer screen, upright": 296, "outer screen, sideways": 246, "inner screen, open": 418, "inner screen, upright": 426,
           "two windows side by side": 290, "phone on its side": 326, "short laptop window": 438, "ordinary phone": 300, "ordinary computer": 426}
ARCADE_MIN = {"outer screen, upright": 400, "outer screen, sideways": 316, "inner screen, open": 530, "inner screen, upright": 664,
              "two windows side by side": 394, "phone on its side": 336, "short laptop window": 594, "ordinary phone": 488, "ordinary computer": 704}

AUDIT = r"""() => {
  const out = [], page = document.documentElement, sheet = document.querySelector('dialog[open]');
  if (page.scrollWidth > page.clientWidth + 1) out.push('page wider than the screen ' + page.scrollWidth + '>' + page.clientWidth);
  if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) out.push('sheet wider than itself ' + sheet.scrollWidth + '>' + sheet.clientWidth);
  if (sheet) { const b = sheet.getBoundingClientRect(); if (b.left < -0.5 || b.right > innerWidth + 0.5 || b.top < -0.5 || b.bottom > innerHeight + 0.5) out.push('sheet outside the screen ' + [b.left, b.top, b.right, b.bottom].map(Math.round)); }
  document.querySelectorAll('img').forEach((img) => { if (img.complete && img.naturalWidth === 0 && img.offsetParent !== null) out.push('broken picture ' + img.src.slice(-50)); });
  return out;
}"""
# Where things are inside the open sheet, in screen pixels.
LAYOUT = r"""([pic, controls]) => {
  const d = document.querySelector('dialog[open]');
  if (!d) return null;
  const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const seen = (e) => { const b = e.getBoundingClientRect(), s = d.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.top >= s.top - 1 && b.bottom <= s.bottom + 1 && b.left >= s.left - 1 && b.right <= s.right + 1; };
  const root = d.querySelector('.sheet-inner > *');
  const out = { vw: innerWidth, vh: innerHeight, sheet: box(d), scroll: d.scrollHeight - d.clientHeight, cols: root ? getComputedStyle(root).gridTemplateColumns.split(' ').length : 0, title: box(d.querySelector('.sheet-top h2')), close: box(d.querySelector('.sheet-top .close')) };
  const p = pic && d.querySelector(pic);
  if (p) out.pic = box(p);
  out.missing = []; out.hidden = [];
  for (const sel of controls) {
    const all = [...d.querySelectorAll(sel)].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'sticky');
    if (!all.length) out.missing.push(sel);
    else if (!all.every(seen)) out.hidden.push(sel);
  }
  // Everything that is not the picture: its left edge shows which page the controls are on.
  // (The three dots that count the questions of Which Tama are you? belong above the question, on the left.)
  const rest = root ? [...root.children].filter((e) => p && e !== p && !e.contains(p) && !p.contains(e) && !e.matches('.you-steps') && e.getBoundingClientRect().width > 0) : [];
  out.restLeft = rest.length ? Math.min(...rest.map((e) => e.getBoundingClientRect().left)) : null;
  return out;
}"""

problems = 0
fresh = {}  # how large each play screen is when opened at each size
def bad(*line):
    global problems
    problems += 1
    print("PROBLEM", *line)

# Where the homepage's cards are, in screen pixels.
HOME = r"""() => {
  const page = document.documentElement, row = document.querySelector('.home-shortcuts');
  if (!row) return null;
  const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const start = document.querySelector('.start-card'), dots = document.querySelector('.home-dots');
  return { vw: innerWidth, vh: innerHeight, pageWide: page.scrollWidth - page.clientWidth,
    cards: [...row.children].map((c) => ({ kind: c.className.split(' ')[0], ...box(c) })),
    swipe: row.scrollWidth - row.clientWidth,
    dots: !dots || getComputedStyle(dots).display === 'none' ? null : [...dots.children].map((d) => d.classList.contains('on')),
    games: box(row.querySelector('.fun-minis')), gameCount: row.querySelectorAll('.fun-mini').length,
    strip: document.querySelector('.card-strip') && { ...box(document.querySelector('.card-strip')),
      tiles: [...document.querySelectorAll('.card-strip .card-stat')].map(box) },
    start: start && { open: start.open, ...box(start), head: box(start.querySelector('summary')),
      label: [...start.querySelectorAll('.start-toggle span')].filter((s) => getComputedStyle(s).display !== 'none').map((s) => s.textContent).join('|'),
      steps: [...start.querySelectorAll('.steps li')].filter((li) => li.checkVisibility()).length } };
}"""
# size: how the two cards are laid out there.
HOME_SHAPES = {"outer screen, upright": "swipe", "small phone": "swipe", "ordinary phone": "swipe", "outer screen, sideways": "swipe",
               "inner screen, upright": "pair", "inner screen, open": "pair", "ordinary computer": "stack"}

with sync_playwright() as p:
    browser = p.chromium.launch()
    # The homepage's two cards and the New here? card, as a first-time visitor finds them.
    for name, shape in HOME_SHAPES.items():
        width, height, _ = SIZES[name]
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=width < 1000)
        ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % THEME)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
        page.goto(URL)
        page.wait_for_timeout(400)
        label = "homepage, " + name
        at = page.evaluate(HOME)
        if not at or [c["kind"] for c in at["cards"]] != ["fun-banner", "tama-home-wrap"] or at["gameCount"] != 5:
            bad(label, "expected the Fun zone card with its five games, then the My Tama card", at and at["cards"])
            ctx.close()
            continue
        fun, tama = at["cards"]
        if at["pageWide"] > 1: bad(label, "the page is wider than the screen by", at["pageWide"])
        if shape != "stack" and (abs(fun["h"] - tama["h"]) > 1 or abs(fun["t"] - tama["t"]) > 1): bad(label, "the two cards should be a pair of equal height", fun, tama)
        if shape == "pair":
            if at["swipe"] > 1 or fun["l"] < 0 or tama["r"] > at["vw"] + 1 or tama["l"] < fun["r"]: bad(label, "the two cards should sit side by side inside the screen", fun, tama)
            if abs(fun["w"] - tama["w"]) > 1 or fun["w"] < 300: bad(label, "the two cards should share the width, each at least 300 wide", fun["w"], tama["w"])
            if at["dots"] is not None: bad(label, "no dots are needed when both cards are in view", at["dots"])
            if name == "inner screen, open" and at["games"]["b"] > at["vh"]: bad(label, "the Fun zone's five games should be in the first view of the open inner screen", round(at["games"]["b"]))
        if shape == "swipe":
            if at["swipe"] < 50: bad(label, "the row should swipe sideways", at["swipe"])
            if fun["l"] < 0 or fun["r"] > at["vw"] or not (fun["r"] < tama["l"] <= at["vw"] - 16): bad(label, "the first card should be whole, with the next one showing at the right edge", fun, tama)
            if at["dots"] != [True, False]: bad(label, "two dots belong under the row, the first one lit", at["dots"])
            if name == "outer screen, upright" and at["games"]["b"] > at["vh"]: bad(label, "the Fun zone's five games should be in the first view of the outer screen", round(at["games"]["b"]))
            page.evaluate("document.querySelector('.home-shortcuts').scrollLeft = 9999")
            page.wait_for_timeout(500)
            end = page.evaluate(HOME)
            if end["dots"] != [False, True] or end["cards"][1]["l"] < 0 or end["cards"][1]["r"] > end["vw"] + 1 or end["pageWide"] > 1:
                bad(label, "after a swipe the second card should be whole and the second dot lit", end["dots"], end["cards"][1])
            page.evaluate("document.querySelector('.home-shortcuts').scrollLeft = 0")
            page.wait_for_timeout(300)
        if shape == "stack" and (tama["t"] < fun["b"] or at["dots"] is not None): bad(label, "on a computer the cards are stacked, with no dots", fun, tama, at["dots"])
        # The New here? card: one line on a phone, open on a computer. Its title line opens and closes it.
        start, roomy = at["start"], shape == "stack"
        if not start:
            bad(label, "a first-time visitor should see the New here? card")
            ctx.close()
            continue
        if start["open"] != roomy or (start["steps"] == 3) != roomy or start["label"] != ("Close" if roomy else "Show steps"):
            bad(label, "the New here? card should start " + ("open" if roomy else "as one line"), start)
        if start["t"] < max(fun["b"], tama["b"]) - 1 or start["l"] < 0 or start["r"] > at["vw"] + 1: bad(label, "the New here? card belongs under the two cards, inside the screen", start)
        if not roomy and start["head"]["h"] < 43.9: bad(label, "the New here? title line should be fingertip-sized", start["head"]["h"])
        # The My Tama card's six numbers: under the two cards, above New here?, inside the screen, each a fingertip target,
        # in two columns on a narrow phone, three on the inner screen (like the card) and one row on a computer.
        strip = at["strip"]
        if not strip or len(strip["tiles"]) != 6:
            bad(label, "the My Tama card's six numbers should follow the two cards", strip)
        else:
            columns = len({round(t["l"]) for t in strip["tiles"]})
            want = 6 if shape == "stack" else 3 if width >= 560 else 2
            if strip["t"] < max(fun["b"], tama["b"]) - 1 or strip["b"] > start["t"] + 1: bad(label, "the card's numbers belong between the two cards and New here?", strip)
            if strip["l"] < 0 or strip["r"] > at["vw"] + 1: bad(label, "the card's numbers are wider than the screen", strip)
            if columns != want: bad(label, "the card's numbers should be in %d columns, are in" % want, columns)
            if min(t["h"] for t in strip["tiles"]) < 43.9: bad(label, "each of the card's numbers should be fingertip-sized", [round(t["h"]) for t in strip["tiles"]])
        page.locator(".start-card > summary").click()
        page.wait_for_timeout(250)
        now = page.evaluate(HOME)["start"]
        if now["open"] == roomy or (now["steps"] == 3) == roomy or now["label"] != ("Show steps" if roomy else "Close"):
            bad(label, "a tap on the title line should " + ("close" if roomy else "open") + " the three steps", now)
        # Choosing a shell or a field draws the whole page again. The card stays as the visitor left it.
        page.evaluate("renderPage()")
        page.wait_for_timeout(250)
        again = page.evaluate(HOME)["start"]
        if again["open"] != now["open"]: bad(label, "the New here? card should stay as it was left when the page is drawn again", again)
        page.locator(".start-card > summary").focus()
        page.keyboard.press("Enter")
        page.wait_for_timeout(250)
        if page.evaluate(HOME)["start"]["open"] != roomy: bad(label, "Enter on the title line should open or close the three steps")
        if not roomy:
            page.locator(".start-card > summary").click()
            page.wait_for_timeout(200)
        page.locator('.start-card [data-action="dismiss-start"]').click()
        page.wait_for_timeout(200)
        page.reload()
        page.wait_for_timeout(400)
        after = page.evaluate(HOME)
        if after["start"] is not None or len(after["cards"]) != 2: bad(label, "Don’t show this again should put the New here? card away for good", after["start"])
        if errors: bad(label, errors[:3])
        ctx.close()
    # The My Tama card is taller on some days and hours: its lines about the next sale, shooting stars and the
    # Tama's bedtime grow. On December 14 at 8 in the morning all of them are long. The pair must stay a pair, and
    # the Fun zone's games must stay in the first view of both folding screens. (A check that depends on the hour
    # it runs at has passed here only in the morning before; this one sets its own clock.)
    import datetime
    for name in ("outer screen, upright", "inner screen, open", "inner screen, upright"):
        width, height, _ = SIZES[name]
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=True, timezone_id="America/New_York")
        ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % THEME)
        page = ctx.new_page()
        page.clock.install(time=datetime.datetime(2026, 12, 14, 13, 0, tzinfo=datetime.timezone.utc))
        page.goto(URL)
        page.wait_for_timeout(400)
        label = "homepage on a day of long lines, " + name
        at = page.evaluate(HOME)
        lines = page.evaluate("[document.querySelector('.tama-today').textContent, document.querySelector('.tama-time-row').textContent].join(' | ')")
        if "Shooting stars" not in lines or "wake it now" not in lines: bad(label, "the clock was not set to the long lines this looks at", lines)
        if not at or len(at["cards"]) != 2:
            bad(label, "expected the Fun zone card and the My Tama card", at and at["cards"])
            ctx.close()
            continue
        fun, tama = at["cards"]
        if at["pageWide"] > 1: bad(label, "the page is wider than the screen by", at["pageWide"])
        if abs(fun["h"] - tama["h"]) > 1 or abs(fun["t"] - tama["t"]) > 1: bad(label, "the two cards should be a pair of equal height", fun, tama)
        if name != "inner screen, upright" and at["games"]["b"] > at["vh"]: bad(label, "the Fun zone's five games should be in the first view", round(at["games"]["b"]))
        ctx.close()
    if HOME_ONLY:
        browser.close()
        print("problems:", problems)
        sys.exit(1 if problems else 0)

    for name, (width, height, kind) in SIZES.items():
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=width < 1000)
        ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s');localStorage.setItem('paradise-start-dismissed','1')}catch(e){}" % THEME)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
        page.on("console", lambda m: errors.append("console " + m.text[:200]) if m.type == "error" else None)
        ev = page.evaluate

        def look(label):
            found = ev(AUDIT)
            if found or errors:
                bad(name, label, found[:4], errors[:4])
                errors.clear()

        def open_sheet(opener):
            page.goto(URL + "#growth")
            page.wait_for_timeout(250)
            ev("(()=>{" + opener + "})()")
            if "sim-" in opener:
                page.wait_for_function("document.querySelector('dialog[open] .ts-screen')", timeout=15000)
                page.wait_for_timeout(500)
            else:
                page.wait_for_timeout(450)

        page.goto(URL + "#growth")
        tabs = ev("""() => [...document.querySelectorAll('.navigation a')].map(a => {
          const b = a.getBoundingClientRect();
          return [a.textContent.trim(), b.width, b.height, b.left, b.right];
        })""")
        if len(tabs) != 8 or any(w < 43.9 or h < 43.9 or l < -1 or r > width + 1 for _, w, h, l, r in tabs):
            bad(name, "navigation targets should fit the screen and a fingertip", tabs)

        if name in FULL:
            for route in ROUTES:
                page.goto(URL + "#" + route)
                page.wait_for_timeout(400)
                look("#" + route)
            for opener in SHEETS:
                open_sheet(opener)
                look(opener)

        for opener, (title, pic, controls) in GAMES.items():
            open_sheet(opener)
            look(title)
            at = ev(LAYOUT, [pic, controls])
            if not at:
                bad(name, title, "did not open"); continue
            if at["missing"]: bad(name, title, "controls not found", at["missing"])
            mid = at["vw"] / 2
            if kind == "pages":
                # Two pages: as wide as the screen allows, the picture left of the middle, the rest right of it.
                if at["cols"] != 2: bad(name, title, "should open as two pages, has", at["cols"], "column(s)")
                if abs((at["sheet"]["l"] + at["sheet"]["r"]) / 2 - mid) > 1: bad(name, title, "sheet is not centred on the screen")
                if at["title"]["l"] < mid: bad(name, title, "the title should sit over the right page")
                if at.get("pic"):
                    if at["pic"]["r"] > mid + 1: bad(name, title, "the picture crosses the middle of the screen", round(at["pic"]["r"]), ">", mid)
                    if at["pic"]["t"] < -1 or at["pic"]["b"] > at["vh"] + 1: bad(name, title, "the picture is cut off", round(at["pic"]["t"]), round(at["pic"]["b"]))
                    if at["restLeft"] is not None and at["restLeft"] < mid - 1: bad(name, title, "something besides the picture is on the left page", round(at["restLeft"]))
                    # A question and a board of cards take the height they need; the UFO scene keeps its shape.
                    # (as does My Lab's screen, which is wider than it is tall).
                    least = 0 if pic in (".you-question", ".trivia-q", ".mgrid") else 0.44 if pic == ".ufo-sky" or "Lab" in title else 0.55
                    if at["pic"]["h"] < least * at["vh"]: bad(name, title, "the picture does not use the page's height", round(at["pic"]["h"]))
                if at["hidden"]: bad(name, title, "controls out of view", at["hidden"])
            else:
                if at["cols"] > 1: bad(name, title, "should open in one column here, has", at["cols"])
                if kind == "short" and at["hidden"] and "simulator" in title: bad(name, title, "controls out of view", at["hidden"])
            if at["close"]["r"] > at["vw"] + 1 or at["close"]["t"] < -1: bad(name, title, "the close button is off the screen")
            # The play screens: large, and in proportion.
            if pic == ".ts-bezel":
                side = ev("document.querySelector('dialog[open] .ts-screen').getBoundingClientRect().width")
                shape = ev("(()=>{const c=document.querySelector('dialog[open] .ts-screen'),b=c.getBoundingClientRect();return [b.width/b.height, c.width/c.height]})()")
                want = 160 / 128 if "Lab" in title else 1
                if abs(shape[0] - want) > 0.02 or abs(shape[1] - want) > 0.02: bad(name, title, "screen out of proportion", shape)
                least = SIM_MIN.get(name)
                fresh[(name, title)] = side
                if SHOW: print("size", name, "|", title, "| screen", round(side))
                if least and "Lab" not in title and side < least: bad(name, title, "screen is %d wide, expected at least %d" % (side, least))
            if pic == ".za-stage":
                tall = at["pic"]["h"]
                if abs(at["pic"]["w"] / tall - 150 / 220) > 0.02: bad(name, title, "screen out of proportion", at["pic"]["w"], tall)
                least = ARCADE_MIN.get(name)
                fresh[(name, title)] = at["pic"]["w"]
                if SHOW: print("size", name, "|", title, "| screen", round(at["pic"]["w"]), "x", round(tall))
                if least and tall < least: bad(name, title, "screen is %d tall, expected at least %d" % (tall, least))
                if kind != "pages" and ev("getComputedStyle(document.querySelector('dialog[open] .za-side')).display") != "none": bad(name, title, "the list of games should be hidden here")

        # The Zoom Arcade's list of games, beside the screen on two pages.
        if kind == "pages":
            open_sheet("try{arcade.zoom.intro=true;saveArcade()}catch(e){};openGame('zoom')")
            rows = page.locator("dialog[open] .za-row")
            if rows.count() != 4: bad(name, "arcade list should have four games", rows.count())
            else:
                rows.nth(2).click()
                page.wait_for_timeout(700)
                if ev("zoomArcade.debug.game && zoomArcade.debug.game.id") != "feed": bad(name, "tapping the third game should open Feed and Grow", ev("zoomArcade.debug.game && zoomArcade.debug.game.id"))
                if rows.nth(2).get_attribute("aria-pressed") != "true": bad(name, "the open game should be marked in the list")
                ev("(()=>{zoomArcade.debug.begin(); for (let i = 0; i < 30; i++) zoomArcade.debug.step(1 / 60, true);})()")
                rows.nth(0).click()
                page.wait_for_timeout(500)
                if ev("zoomArcade.debug.game && zoomArcade.debug.game.id") != "feed" or ev("zoomArcade.debug.mode") != "play": bad(name, "a tap on the list must not end a round in play")
            look("arcade list")
            # On a first visit the arcade opens on its hatching scene; the list must work from there too.
            ev("(()=>{closeSheet();arcade.zoom.intro=false;saveArcade()})()")
            open_sheet("openGame('zoom')")
            if ev("zoomArcade.debug.mode") != "intro": bad(name, "expected the arcade's opening scene on a first visit", ev("zoomArcade.debug.mode"))
            page.locator("dialog[open] .za-row").nth(1).click()
            page.wait_for_timeout(700)
            if ev("zoomArcade.debug.game && zoomArcade.debug.game.id") != "scoop": bad(name, "on a first visit, tapping the second game should open Poop Scoop", ev("zoomArcade.debug.mode"))
            look("arcade list on a first visit")

        # The evolution celebration: its button within reach, and a tap beside the card closes it.
        page.goto(URL + "#growth")
        ev("closeSheet()")  # the last game is still open, and a sheet would sit on top of the celebration
        page.wait_for_timeout(250)
        ev("evolutionReveal('mametchi','toddle-young',['First steps'])")
        page.wait_for_timeout(500)
        yay = ev("(()=>{const b=document.querySelector('.evo .primary').getBoundingClientRect(),c=document.querySelector('.evo-card').getBoundingClientRect(),e=document.querySelector('.evo');return {top:b.top,bottom:b.bottom,cardTop:c.top,cardBottom:c.bottom,scroll:e.scrollHeight-e.clientHeight,vh:innerHeight,vw:innerWidth,l:c.left,r:c.right}})()")
        if yay["cardTop"] < 0: bad(name, "the celebration card starts above the screen")
        if yay["bottom"] > yay["vh"] and yay["scroll"] < yay["bottom"] - yay["vh"]: bad(name, "the celebration's button cannot be reached", yay)
        if kind == "pages" and yay["bottom"] > yay["vh"]: bad(name, "the celebration's button should be in view on a sideways screen", round(yay["bottom"]))
        if yay["l"] < 0 or yay["r"] > yay["vw"]: bad(name, "the celebration card is wider than the screen")
        page.mouse.click(4, 4)
        page.wait_for_timeout(200)
        if ev("!!document.querySelector('.evo')"): bad(name, "a tap beside the celebration card should close it")
        look("celebration")

        # Mystery Tama with a board: the box for a name keeps clear of a keyboard on a sideways screen.
        open_sheet("openGame('mystery')")
        ev("(()=>{const pool=puzzlePool().filter((id)=>id!==puzzleAnswer());[3,40,80].forEach((i)=>guessPuzzle(pool[i]))})()")
        page.wait_for_timeout(400)
        page.locator("#arc-guess").fill("ma")
        page.locator("#arc-guess").dispatch_event("input")
        page.wait_for_timeout(300)
        box = ev("(()=>{const i=document.querySelector('#arc-guess').getBoundingClientRect(),s=[...document.querySelectorAll('#arc-suggest .suggest')].filter((e)=>e.offsetParent!==null),g=document.querySelector('.guesses').getBoundingClientRect();return {bottom:i.bottom,left:i.left,first:s.length?s[0].getBoundingClientRect().bottom:0,count:s.length,board:g.right,vh:innerHeight,vw:innerWidth}})()")
        if not box["count"]: bad(name, "Mystery Tama offered no names for 'ma'")
        if kind == "pages":
            if box["bottom"] > box["vh"] / 2: bad(name, "Mystery Tama: the box for a name should be in the top half of the screen", round(box["bottom"]))
            if box["first"] > box["vh"] * 0.62: bad(name, "Mystery Tama: the first suggestion should be clear of a keyboard", round(box["first"]))
            if box["left"] < box["vw"] / 2 or box["board"] > box["vw"] / 2 + 1: bad(name, "Mystery Tama: board on the left page, name box on the right")
        look("Mystery Tama with guesses")
        ev("try{localStorage.removeItem('paradise-arcade-v1')}catch(e){}")
        ctx.close()

    # Keep the same route when a phone unfolds, rotates or folds back. The open inner screen
    # puts the portrait and directions either side of its centre. Back restores the control
    # used to enter the next character so keyboard and switch users can continue at that spot.
    ctx = browser.new_context(viewport={"width": 382, "height": 580}, has_touch=True, is_mobile=True)
    ctx.add_init_script("localStorage.setItem('paradise-theme','%s')" % THEME)
    page = ctx.new_page()
    page.goto(URL + "#growth")
    page.evaluate("openDetail({id:ATLAS.baby})")
    for w, h, split in [(382, 580, False), (951, 585, True), (669, 867, False), (844, 390, True), (320, 568, False)]:
        page.set_viewport_size({"width": w, "height": h})
        # Model an asymmetric camera inset on the opened book. The two page widths
        # share the larger safe margin so the binding still sits on the physical fold.
        page.evaluate("""width => {
          const d = document.querySelector('dialog[open]');
          if (width === 951) d.style.setProperty('--book-edge', '46px');
          else d.style.removeProperty('--book-edge');
        }""", w)
        data = page.evaluate("""() => {
          const d = document.querySelector('dialog[open]');
          const overview = d.querySelector('.route-overview').getBoundingClientRect();
          const directions = d.querySelector('.route-directions').getBoundingClientRect();
          const close = d.querySelector('.close').getBoundingClientRect();
          const sheet = d.getBoundingClientRect();
          return {same: state.detail === ATLAS.baby, margin: Math.min(sheet.left, innerWidth - sheet.right), left: overview.right, right: directions.left,
            stacked: directions.top >= overview.bottom - 1, close: Math.min(close.width, close.height)};
        }""")
        if (not data["same"] or data["close"] < 44 or (w == 951 and data["margin"] < 46)
                or (split and not (data["left"] < w / 2 < data["right"])) or (not split and not data["stacked"])):
            bad("character route", w, h, data)
    button = page.locator('.route-directions [data-action="detail"]').first
    next_id = button.get_attribute("data-id")
    button.click()
    back = page.locator('.sheet-back')
    box = back.bounding_box()
    if min(box["width"], box["height"]) < 44:
        bad("Back is too small", box)
    back.click()
    if page.evaluate("document.activeElement.dataset.id") != next_id:
        bad("Back did not focus the character that opened the nested route")
    ctx.close()

    # The arcade's screen keeps one size from the dial to each game's hint, a pause and a round's result, at its largest:
    # the line under it keeps room for the longest line the arcade writes. On the outer screen the screen used to
    # shrink when a round ended (a third line) and grow again on Again. December 11.
    for step in ("outer screen, upright", "two windows side by side", "small phone", "inner screen, upright"):
        width, height, _ = SIZES[step]
        ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=True, is_mobile=True)
        ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s');localStorage.setItem('paradise-start-dismissed','1')}catch(e){}" % THEME)
        page = ctx.new_page()
        page.goto(URL + "#fun")
        page.wait_for_timeout(400)
        page.evaluate("try{arcade.zoom.intro=true;saveArcade()}catch(e){};openGame('zoom')")
        page.wait_for_timeout(450)
        stage = "Math.round(document.querySelector('dialog[open] .za-stage').getBoundingClientRect().width)"
        seen = {"the dial": page.evaluate(stage)}
        page.evaluate("document.querySelector('dialog[open] [data-za=passport]').click()")
        page.wait_for_timeout(300)
        seen["the passport"] = page.evaluate(stage)
        page.evaluate("document.querySelector('dialog[open] [data-za=passBack]').click()")
        for game in ("blast", "scoop", "feed", "guard"):
            page.evaluate("closeSheet();openGame('%s')" % game)
            page.wait_for_timeout(450)
            seen[game + "'s hint"] = page.evaluate(stage)
            page.evaluate("(()=>{const D=zoomArcade.debug;D.begin();D.step(1/60);document.querySelector('dialog[open] [data-za=pause]').click()})()")
            page.wait_for_timeout(300)
            seen[game + " paused"] = page.evaluate(stage)
            page.evaluate("(()=>{const D=zoomArcade.debug;document.querySelector('dialog[open] [data-za=resume]').click();let n=0;while(D.mode==='play'&&n<60*400){D.step(1/60,true);n++}D.step(1/60)})()")
            page.wait_for_timeout(450)
            seen[game + "'s result"] = page.evaluate(stage)
        if len(set(seen.values())) != 1 or not page.locator("dialog[open] .za-guide").is_visible():
            bad(step, "the arcade's screen should keep one size, with the guide link in view:", seen)
        ctx.close()

    # Unfolding, turning and folding with a game open. Between the two screens Safari passes through an odd size
    # for a moment (466 x 498 was measured); the sheet must come out right at the end of every step.
    JOURNEY = ["outer screen, upright", (466, 498), "inner screen, open", "inner screen, upright", "inner screen, open",
               (466, 498), "outer screen, sideways", "outer screen, upright"]
    ctx = browser.new_context(viewport={"width": 382, "height": 580}, has_touch=True, is_mobile=True)
    ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s');localStorage.setItem('paradise-start-dismissed','1')}catch(e){}" % THEME)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
    for opener, sel, title in (("openGame('sim-pink')", ".ts-screen", "Pink Land simulator"), ("openGame('sim-lab')", ".ts-screen", "My Lab simulator"), ("openGame('blast')", ".za-stage", "Biofuel Blast-off"), ("openGame('flags')", ".flag-stage", "Flags practice")):
        page.goto(URL + "#growth")
        page.evaluate("closeSheet()")
        page.wait_for_timeout(250)
        page.evaluate("(()=>{" + opener + "})()")
        if "sim-" in opener: page.wait_for_function("document.querySelector('dialog[open] .ts-screen')", timeout=15000)
        page.wait_for_timeout(500)
        for step in JOURNEY:
            width, height, kind = SIZES[step] if isinstance(step, str) else (step[0], step[1], "passing")
            page.set_viewport_size({"width": width, "height": height})
            page.wait_for_timeout(450)
            label = "unfolding with %s open, at %s" % (title, step if isinstance(step, str) else "%d x %d" % step)
            found = page.evaluate(AUDIT)
            if found or errors:
                bad(label, found[:4], errors[:4])
                errors.clear()
            got = page.evaluate("(()=>{const e=document.querySelector('dialog[open] %s');if(!e)return null;const b=e.getBoundingClientRect(),r=document.querySelector('dialog[open] .sheet-inner > *');return {w:b.width,r:b.right,b:b.bottom,cols:getComputedStyle(r).gridTemplateColumns.split(' ').length,vw:innerWidth,vh:innerHeight}})()" % sel)
            if not got:
                bad(label, "the game is gone"); break
            if SHOW: print("size", label, "| picture", round(got["w"]), "wide,", got["cols"], "column(s)")
            if kind == "pages" and got["cols"] != 2: bad(label, "should have become two pages")
            if kind in ("short", "plain") and got["cols"] != 1: bad(label, "should have gone back to one column")
            if got["r"] > got["vw"] + 1 or got["b"] > got["vh"] + 1: bad(label, "the picture is outside the screen", round(got["r"]), round(got["b"]))
            if step == "outer screen, upright" and sel == ".ts-screen":
                # During a WebKit fold, the old inner-screen width may survive a layout pass.
                # Read that exact frame synchronously before a resize callback can correct it.
                fits = page.evaluate("""() => {
                  const d = document.querySelector('dialog[open]'), bezel = d.querySelector('.ts-bezel'), cv = bezel.querySelector('canvas');
                  const old = bezel.style.width;
                  try {
                    bezel.style.width = '426px';
                    const r = cv.getBoundingClientRect(), ratio = d.querySelector('.ts-wide') ? 5 / 4 : 1;
                    return d.scrollWidth <= d.clientWidth + 1 && Math.abs(r.width / r.height - ratio) < 0.01;
                  } finally { bezel.style.width = old; }
                }""")
                if not fits: bad(label, "the previous screen width overflowed or distorted the folded view")
            if step == "outer screen, upright" and sel == ".za-stage":
                # WebKit can briefly keep the old arcade width after a replay and fold.
                # The frame and the named touch targets must follow the visible canvas during that pass.
                fits = page.evaluate("""() => {
                  const d = document.querySelector('dialog[open]'), stage = d.querySelector('.za-stage'), cv = stage.querySelector('canvas');
                  const previous = stage.style.width;
                  try {
                    stage.style.width = '368px';
                    const r = cv.getBoundingClientRect();
                    const hits = [...stage.querySelectorAll('.za-hit:not([hidden])')];
                    return hits.length > 0 && d.scrollWidth <= d.clientWidth + 1 && Math.abs(r.width / r.height - 150 / 220) < 0.01 &&
                      hits.every(hit => {
                        const b = hit.getBoundingClientRect(), get = k => Number(hit.style.getPropertyValue('--' + k));
                        return Math.abs(b.left - r.left - get('x') * r.width / 150) < 1 &&
                          Math.abs(b.top - r.top - get('y') * r.height / 220) < 1 &&
                          Math.abs(b.width - get('w') * r.width / 150) < 1 &&
                          Math.abs(b.height - get('h') * r.height / 220) < 1;
                      });
                  } finally { stage.style.width = previous; }
                }""")
                if not fits: bad(label, "the previous arcade width overflowed, distorted the screen, or moved a touch target")
            want = fresh.get((step, title)) if isinstance(step, str) else None
            if want and abs(got["w"] - want) > 2: bad(label, "screen is %d wide, a freshly opened one is %d" % (got["w"], want))
    ctx.close()
    browser.close()
print("problems:", problems)
sys.exit(1 if problems else 0)
