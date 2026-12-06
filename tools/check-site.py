#!/usr/bin/env python3
"""Whole-site check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-site.py [port]

Opens every page, sheet and game in light and dark mode at phone, small-phone and
desktop widths, and reports script errors, sideways overflow, buttons or links with
no name, form fields with no label, repeated ids, pictures with no alt text and
broken pictures. Ends with "problems: 0" when all is well. Takes about eight minutes.
Needs Python Playwright with Chromium.
"""
import sys
from playwright.sync_api import sync_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8766"
URL = "http://localhost:%s/" % PORT

AUDIT = r"""() => {
  const out = [];
  const name = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim() || (el.querySelector('img[alt]:not([alt=""])')?.alt || '') || (el.title || '');
  document.querySelectorAll('button, a[href], [role=button]').forEach((el) => {
    if (!el.closest('[hidden]') && el.offsetParent !== null && !name(el)) out.push('unnamed ' + el.outerHTML.slice(0, 120));
  });
  document.querySelectorAll('input, select, textarea').forEach((el) => {
    if (el.type === 'hidden') return;
    const label = el.closest('label') || (el.id && document.querySelector('label[for="' + el.id + '"]')) || el.getAttribute('aria-label');
    if (!label) out.push('unlabelled ' + el.outerHTML.slice(0, 120));
  });
  const ids = {};
  document.querySelectorAll('[id]').forEach((el) => { ids[el.id] = (ids[el.id] || 0) + 1; });
  Object.entries(ids).forEach(([id, count]) => { if (count > 1) out.push('repeated id ' + id); });
  document.querySelectorAll('img:not([alt])').forEach((el) => out.push('no alt ' + el.outerHTML.slice(0, 100)));
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth + 1) out.push('overflow ' + page.scrollWidth + '>' + page.clientWidth);
  const sheet = document.querySelector('dialog[open]');
  if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) out.push('sheet overflow ' + sheet.scrollWidth + '>' + sheet.clientWidth);
  document.querySelectorAll('img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0 && img.offsetParent !== null) out.push('broken picture ' + img.src.slice(-50));
  });
  return out;
}"""

ROUTES = ["", "growth", "foods", "find-food", "play", "play/pink/timing", "play/pink/travel", "play/pink/games/flags",
          "play/neon", "tama", "compare", "characters", "codes", "codes/lab/all/mame", "search", "search/all/mametchi", "fun"]
# Sheets and games, opened by calling the site's own functions.
OPENERS = [
    "showQuiz()", "showStickers('all')", "openDetail({id:'mametchi'})", "showAnswers()", "showTamaSearch('land')",
    "openGame('mystery')", "openGame('match')", "openGame('trivia')", "openGame('flags')", "openGame('ufo')",
    "openGame('egg')", "openGame('you')", "openGame('you');youPick('ice');youPick('2');youPick('3')",
    "openGame('mycard')", "openGame('stickers')", "openGame('quiz')",
    "openGame('zoom')", "openGame('blast')", "openGame('scoop')", "openGame('feed')", "openGame('guard')",
    "showSheet('Levels', levelsBody('pink'))", "showSheet('Missions', missionsBody('pink'))",
    "evolutionReveal('mametchi','toddle-young',['First steps'])", "evolutionReveal('mametchi','no-such-id',[])",
    "openGame('sim')", "openGame('sim-pink')", "openGame('sim-neon')", "openGame('sim-lab')",
    "account.open('home')", "account.open('signup')", "account.open('login')", "account.open('forgot')", "account.open('privacy')",
]

problems = 0
with sync_playwright() as p:
    browser = p.chromium.launch()
    for theme in ("light", "dark"):
        for width, height in ((390, 844), (1280, 900), (320, 640)):
            context = browser.new_context(viewport={"width": width, "height": height})
            context.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % theme)
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append("script error " + str(e)[:200]))
            page.on("console", lambda m: errors.append("console " + m.text[:200]) if m.type == "error" else None)

            def check(label):
                global problems
                found = page.evaluate(AUDIT)
                if found or errors:
                    problems += 1
                    print(theme, width, label, found[:5], errors[:5])
                    errors.clear()

            for route in ROUTES:
                page.goto(URL + "#" + route)
                page.wait_for_timeout(450)
                check("#" + route)
            if width != 320:
                for opener in OPENERS:
                    page.goto(URL + "#growth")
                    page.wait_for_timeout(300)
                    page.evaluate("(()=>{" + opener + "})()")
                    # The simulators fetch their own files when first opened: give them time to arrive and draw.
                    page.wait_for_timeout(1500 if "sim-" in opener else 350)
                    check(opener)
            context.close()
    browser.close()
print("problems:", problems)
sys.exit(1 if problems else 0)
