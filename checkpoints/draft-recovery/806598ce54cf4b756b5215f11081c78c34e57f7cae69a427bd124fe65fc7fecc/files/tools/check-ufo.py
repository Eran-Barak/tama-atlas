#!/usr/bin/env python3
"""UFO shuffle must not give the answer away. Run the test copy first, then:

    python3 tools/check-ufo.py [touch|mouse|keys] [light|dark] [port]

Plays 24 rounds. At each pick it compares how the three UFOs are drawn (colours,
outlines, opacity, shadows). If one UFO looks different from the other two before
the player chooses, that is a giveaway and the run reports it. The same idea
applies to every game: nothing may single out one answer before the player picks.
Expect "giveaways 0". Takes about four minutes per run.
"""
import sys
from playwright.sync_api import sync_playwright

MODE = sys.argv[1] if len(sys.argv) > 1 else "touch"
THEME = sys.argv[2] if len(sys.argv) > 2 else "light"
PORT = sys.argv[3] if len(sys.argv) > 3 else "8766"

STATE = r"""() => {
  const g = ufoGame, ships = [...document.querySelectorAll('.ufo-ship')];
  const look = (ship) => [ship, ...ship.querySelectorAll('*')].map((el) => {
    const c = getComputedStyle(el);
    return ['backgroundImage', 'backgroundColor', 'borderTopColor', 'outlineStyle', 'outlineColor', 'opacity', 'filter', 'boxShadow', 'cursor', 'color', 'visibility'].map((k) => c[k]).join('|');
  }).join('||');
  return { carrier: g.carrier, slots: g.slots.slice(), looks: ships.map(look) };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch()
    options = dict(viewport={"width": 390, "height": 844})
    if MODE == "touch":
        options.update(has_touch=True, is_mobile=True)
    context = browser.new_context(**options)
    context.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % THEME)
    page = context.new_page()
    page.goto("http://localhost:%s/#fun/ufo" % PORT)
    page.wait_for_timeout(700)
    press = page.tap if MODE == "touch" else page.click

    rounds = giveaways = 0
    for run in range(8):
        if MODE == "keys":
            page.focus("[data-action=arc-ufo-start]")
            page.keyboard.press("Enter")
        else:
            press("[data-action=arc-ufo-start]")
        for _ in range(3):
            page.wait_for_function("ufoGame.phase==='pick'", timeout=15000)
            page.wait_for_timeout(350)
            state = page.evaluate(STATE)
            rounds += 1
            odd = [u for u in range(3) if state["looks"].count(state["looks"][u]) == 1]
            if odd:
                giveaways += 1
                print("run", run, "one UFO looks different:", odd, "the right one was", state["carrier"])
            if MODE == "keys":
                page.keyboard.press(["ArrowLeft", "ArrowUp", "ArrowRight"][state["slots"][state["carrier"]]])
            else:
                press('.ufo-ship[data-u="%d"]' % state["carrier"])
            page.wait_for_timeout(300)
        page.wait_for_function("ufoGame.phase==='over'", timeout=15000)
        page.wait_for_timeout(300)
    browser.close()
print(MODE, THEME, "rounds", rounds, "giveaways", giveaways)
sys.exit(1 if giveaways else 0)
