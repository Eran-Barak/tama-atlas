#!/usr/bin/env python3
"""Whole-site check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-site.py [port]

Opens every page, sheet and game in light and dark mode at phone, small-phone and
desktop widths, and reports script errors, sideways overflow, buttons or links with
no name, form fields with no label, repeated ids, pictures with no alt text and
broken pictures. Then tries the forgiving search with misspelt names and a question.
Ends with "problems: 0" when all is well. Takes about eight minutes.
Needs Python Playwright with Chromium.
"""
import json
import re
import sys
from playwright.sync_api import expect, sync_playwright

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
          "play/neon", "tama", "compare", "characters", "codes", "codes/lab/all/mame", "search", "search/all/mametchi", "fun",
          "card", "card/level"]
# Sheets and games, opened by calling the site's own functions.
OPENERS = [
    "showQuiz()", "showStickers('all')", "openDetail({id:'mametchi'})", "showAnswers()", "showTamaSearch('land')",
    "showCare()", "showSnacks()", "showSources()", "showSources(true)",
    "openGame('mystery')", "openGame('match')", "openGame('trivia')", "openGame('flags')", "openGame('ufo')",
    "openGame('egg')", "openGame('you')", "openGame('you');youPick('ice');youPick('2');youPick('3')",
    "openGame('stickers')", "openGame('quiz')",
    "openGame('zoom')", "openGame('blast')", "openGame('scoop')", "openGame('feed')", "openGame('guard')",
    "showSheet('Levels', levelsBody('pink'))", "showSheet('Missions', missionsBody('pink'))",
    "evolutionReveal('mametchi','toddle-young',['First steps'])", "evolutionReveal('mametchi','no-such-id',[])",
    "openGame('sim')", "openGame('sim-pink')", "openGame('sim-neon')", "openGame('sim-lab')",
    "account.open('home')", "account.open('signup')", "account.open('login')", "account.open('forgot')", "account.open('privacy')",
]

problems = 0


def open_chart(page, model, rest):
    """Open a growth chart and wait until the guide has read it. Two addresses set one straight after the other can
    both arrive before the guide reads the first: it then reads only the second and never changes shell. That made the
    Guide Search check fail now and then on December 11 (Mametchi opened on the previous step's Neon route)."""
    page.goto(URL + "#growth/" + model + "/" + rest)
    page.wait_for_function("([model, field]) => state.view === 'growth' && state.model === model && state.field === field",
                           arg=[model, rest.split("/")[0]])


def check_sheet_close_after_address(browser):
    """Back closes an open sheet, and the sheet's close event comes a moment later. If Forward has already landed on a
    character opened from Guide Search by then, that close is not the visitor closing the sheet: the guide used to go
    back to the search page (app.js, sheetClosedByAddress). It made the site check fail now and then on December 11."""
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    try:
        open_chart(page, "pink", "land/0/guided")
        page.goto(URL + "#search/all/mametchi")
        page.locator('#lookup-results a[data-id="mametchi"]').click()
        expect(page.locator("dialog[open]")).to_be_visible()
        backs = page.evaluate("""() => new Promise((resolve) => {
          let backs = 0;
          const realBack = history.back.bind(history);
          history.back = () => { backs++; };
          const characterState = history.state, characterHash = location.hash;
          history.replaceState({ searchResult: characterHash, searchCharacter: 'mametchi' }, '', '#search/all/mametchi');
          window.dispatchEvent(new HashChangeEvent('hashchange'));
          history.pushState(characterState, '', characterHash);
          setTimeout(() => { history.back = realBack; resolve(backs); }, 300);
        })""")
        if backs:
            raise AssertionError("a sheet closed by Back was taken for the visitor closing it: the guide went back again")
        # Closing it by hand still returns to the search, with the result focused.
        page.goto(URL + "#search/all/mametchi")
        result = page.locator('#lookup-results a[data-id="mametchi"]')
        result.click()
        page.get_by_role("button", name="Close dialog").click()
        expect(page).to_have_url(URL + "#search/all/mametchi")
        expect(result).to_be_focused()
    finally:
        page.close()


def check_growth_back(browser):
    """A character opened on the Growth page has no address of its own. Back used to leave the page instead of closing
    it (found December 11, 2026). Now Back closes it and stays, Forward opens it again, and once it is closed by hand
    the next Back leaves the page as before."""
    page = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
    try:
        page.goto(URL + "#compare")
        page.wait_for_function("state.view === 'compare'")
        open_chart(page, "pink", "land/0/guided")
        chart = URL + "#growth/pink/land/0/guided"
        card = page.locator('main [data-action="detail"] >> visible=true').first
        card.click()
        expect(page.locator("dialog[open]")).to_be_visible()
        page.go_back()
        expect(page.locator("dialog[open]")).to_have_count(0)
        expect(page).to_have_url(chart)
        if page.evaluate("state.view") != "growth":
            raise AssertionError("Back from a character on Growth left the Growth page")
        page.go_forward()
        expect(page.locator("dialog[open]")).to_be_visible()
        page.get_by_role("button", name="Close dialog").click()
        expect(page.locator("dialog[open]")).to_have_count(0)
        page.wait_for_function("!history.state || !history.state.sheetDetail")
        expect(page).to_have_url(chart)
        page.go_back()
        expect(page).to_have_url(URL + "#compare")
    finally:
        page.close()


def check_growth_close_then_address(browser):
    """Changing charts while a hand-closed detail's Back is pending preserves the full visit history."""
    jade = "#growth/jade/forest/0/guided"
    orange = "#growth/orange/tropical/0/guided"
    white = "#growth/white/ice/0/guided"
    for targets in ([orange], [orange, white], [orange, jade]):
        page = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
        try:
            page.goto(URL + "#compare")
            open_chart(page, "jade", "forest/0/guided")
            page.click(".shell-secret .secret-name")
            expect(page.locator("dialog[open]")).to_be_visible()
            # Each fragment is an ordinary new visit. Make them during close, before history.back() lands.
            page.evaluate("""targets => sheet.addEventListener('close', () => {
              for (const hash of targets) location.hash = hash;
              addEventListener('popstate', () => { window.closedDetailTraversed = true; }, { once: true });
            }, { once: true })""", targets)
            page.click("dialog .close")
            page.wait_for_function("window.closedDetailTraversed && !sheet.open && !history.state?.sheetDetail")

            def at(address):
                expect(page).to_have_url(URL + address)
                expect(page.locator("dialog[open]")).to_have_count(0)
                if address == "#compare":
                    page.wait_for_function("state.view === 'compare'")
                else:
                    page.wait_for_function("([model, field]) => state.view === 'growth' && state.model === model && state.field === field",
                                           arg=address.split("/")[1:3])

            visits = ["#compare", jade, *targets]
            at(visits[-1])
            for address in reversed(visits[:-1]):
                page.go_back()
                at(address)
            for address in visits[1:]:
                page.go_forward()
                at(address)
        finally:
            page.close()


def check_play_return(browser):
    page = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
    try:
        page.goto(URL + "#growth/blue/water/0/guided")
        page.goto(URL + "#play/neon/games/ufos")
        row = page.locator('[data-play-control="row"]')
        row.select_option("10")
        guide = URL + "#play/neon/games/ufos?run=11"
        expect(page).to_have_url(guide)
        practice = page.locator('.game-panel [data-id="practice"]')
        practice.focus()
        page.keyboard.press("Enter")
        expect(page.locator("#sheet-title")).to_have_text("UFO shuffle")
        assert page.evaluate("ufoGame.run") == 10, "Practice opened a different UFO run"
        simulator = page.get_by_role("link", name="Open shell simulator")
        simulator.click()
        page.locator('.ts[data-game="sim-neon"] canvas').wait_for()
        page.go_back()
        expect(simulator).to_be_focused()
        page.get_by_role("link", name="Solution sheet").click()
        expect(page).to_have_url(guide)
        expect(practice).to_be_focused()
        expect(row).to_have_value("10")
        page.go_forward()
        expect(page.locator("#sheet-title")).to_have_text("UFO shuffle")
        page.go_back()
        expect(practice).to_be_focused()
        page.go_back()
        expect(page).to_have_url(URL + "#growth/blue/water/0/guided")

        # A shared link can open the trainer in a fresh visit, with no guide history entry to go back to.
        page.goto(URL + "#play/purple/games/flags/practice?set=3&round=9")
        expect(page.locator("dialog .choice.active")).to_have_text("Set 3")
        page.keyboard.press("Escape")
        expect(page).to_have_url(URL + "#play/purple/games/flags?set=3&round=9")
        expect(practice).to_be_focused()
        page.reload()
        expect(page.locator('[data-play-control="set"]')).to_have_value("2")
        expect(row).to_have_value("8")

        page.goto(URL + "#play/white/games/jobs")
        launch = page.get_by_role("link", name="Open My Lab simulator")
        launch.click()
        page.locator('.ts[data-game="sim-lab"] canvas').wait_for()
        page.get_by_role("button", name="Close dialog").click()
        expect(launch).to_be_focused()
        expect(page).to_have_url(URL + "#play/white/games/jobs")
    finally:
        page.close()


def check_tama_card(browser):
    """The My Tama card: the homepage keeps it to one line that opens its page (the owner's simpler homepage,
    December 12), and the page shows the six numbers, each with a way to raise it, out of the Fun zone's games."""
    page = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce", has_touch=True)
    try:
        page.goto(URL)
        strip = page.locator(".card-strip")
        expect(strip).to_have_count(1)
        expect(strip).to_have_attribute("href", "#card")
        expect(strip).to_have_text(re.compile(r"^My Tama card\s*Six numbers to raise and share$"))
        if page.locator(".card-strip :is(button, a), .card-stat").count():
            raise AssertionError("the homepage line should be one link, with no numbers to tap of its own")
        if page.locator(".home-shortcuts > *").count() != 2:
            raise AssertionError("the card line should follow the homepage's two cards, not join them")
        if strip.bounding_box()["height"] > 80:
            raise AssertionError("the card line on the homepage should stay one short row: " + str(strip.bounding_box()))
        # Adults raised opens the sticker book from the page. Ticking an adult off raises the number when the book
        # closes, the box's button has focus again, and the homepage line counts it too.
        strip.click()
        expect(page).to_have_url(URL + "#card")
        raised = page.locator('#card-raised [data-action="card-go"]').first
        expect(page.locator("#card-raised .card-num b")).to_contain_text("0 /")
        raised.click()
        expect(page.locator("#sheet-title")).to_have_text("Sticker book")
        page.locator('dialog .sticker[data-id="mametchi"]').first.click()
        page.locator('dialog [data-action="my-raised"]').click()
        page.keyboard.press("Escape")
        expect(page.locator("#card-raised .card-num b")).to_contain_text("1 /")
        expect(page.locator('#card-raised [data-action="card-go"]').first).to_be_focused()
        expect(page.locator("#card-badges .card-num b")).to_contain_text("1 / 8")
        # The streaks open their games.
        page.locator('#card-quiz [data-action="card-go"]').first.click()
        expect(page.locator("#sheet-title")).to_have_text("Who’s that Tama?")
        for _ in range(2):
            page.locator('dialog [data-action="fun-answer"][data-id="%s"]' % page.evaluate("quiz.target")).click()
            page.locator('dialog [data-action="fun-next"]').click()
        page.keyboard.press("Escape")
        expect(page.locator("#card-quiz .card-num b")).to_have_text("2")
        page.goto(URL)
        expect(page.locator(".card-strip")).to_contain_text("1/")
        expect(page.locator(".card-strip")).to_contain_text("adults raised · 1/8 badges")
        # #card/level opens the card's page at its box, whose buttons save the level.
        page.goto(URL + "#card/level")
        expect(page).to_have_url(URL + "#card")
        expect(page.locator("#card-level")).to_be_focused()
        box = page.locator("#card-level").bounding_box()
        if box["y"] < 0 or box["y"] + box["height"] > 580:
            raise AssertionError("the level box is not in view when the card page opens at it: " + str(box))
        page.locator('#card-level [data-action="card-level"][data-step="1"]').click()
        expect(page.locator("#card-level .card-num b")).to_have_text("1")
        # With motion allowed too (the page scrolls smoothly elsewhere), the jump leaves the whole box in view.
        moving = browser.new_page(viewport={"width": 382, "height": 580}, has_touch=True)
        moving.goto(URL + "#card/level")
        expect(moving.locator("#card-level")).to_be_focused()
        moving.wait_for_timeout(600)
        box = moving.locator("#card-level").bounding_box()
        moving.close()
        if box["y"] < 0 or box["y"] + box["height"] > 580:
            raise AssertionError("with motion allowed, the level box is not in view when the card page opens at it: " + str(box))
        # In the dark theme the box glows in the theme's ring colour, the one it keeps with reduced motion.
        rings = {}
        for motion in ("no-preference", "reduce"):
            context = browser.new_context(viewport={"width": 382, "height": 580}, reduced_motion=motion,
                                          service_workers="block")
            context.add_init_script("try{localStorage.setItem('paradise-theme','dark')}catch(e){}")
            dark = context.new_page()
            dark.goto(URL + "#card/level")
            rings[motion] = dark.locator(".card-row.jumped").evaluate("""el => {
              for (const a of el.getAnimations()) { a.pause(); a.currentTime = 0; }
              return getComputedStyle(el).boxShadow; }""")
            context.close()
        if rings["no-preference"] != rings["reduce"]:
            raise AssertionError("in the dark theme the card's glow is not the theme's ring colour: " + str(rings))
        if page.evaluate("planetProgress(cardLevelModel()).level") != 1:
            raise AssertionError("the card's level box did not save the level")
        # Every box on the page matches the picture (drawn again a moment after a change), and each one has a way to raise it.
        expect(page.locator(".card-page .card-img")).to_have_attribute("alt", re.compile(r"Planet level 1\."))
        alt = page.locator(".card-page .card-img").get_attribute("alt")
        rows = page.locator(".card-row")
        expect(rows).to_have_count(6)
        for row in rows.all():
            value = row.locator(".card-num b").inner_text()
            label = row.locator(".card-num span").inner_text()
            if label + " " + value not in alt:
                raise AssertionError("the card page shows " + label + " " + value + " but the picture says " + alt)
            if not row.locator(".card-row-acts :is(button, a)").count():
                raise AssertionError(label + " has no way to raise it")
        expect(page.locator('.navigation [data-nav="tama"]')).to_have_attribute("aria-current", "page")
        # The Fun zone lists games only, and points to the card.
        page.goto(URL + "#fun")
        expect(page.locator(".arc-tile").first).to_be_visible()
        if page.locator('.arc-tile[data-game="mycard"]').count() or not page.locator('.arc-page-foot a[href="#card"]').count():
            raise AssertionError("the Fun zone should link to the card, not list it as a game")
        # Search finds the card under its own heading.
        page.goto(URL + "#search/all/my%20tama%20card")
        expect(page.locator('.lookup-group:has(a[href="#card"]) h2')).to_contain_text("Your progress")
    finally:
        page.close()


def check_tracker_timing(browser):
    context = browser.new_context(viewport={"width": 382, "height": 580}, reduced_motion="reduce", service_workers="block")
    try:
        # Use the same clock in both tabs and count only delivery by the page, without sending a real notification.
        context.clock.install()
        context.add_init_script("""window.Notification = class {
          static permission = 'granted';
          constructor(title) { window.timerNotices.push(title); }
        }; window.timerNotices = [];""")
        tracker = context.new_page()
        tracker.goto(URL + "#tama")
        tracker.select_option('[data-my-change="stage"]', 'kid')
        tracker.click('[data-action="my-start"]')
        tracker.click('[data-action="my-call-start"]')
        other = context.new_page()
        other.goto(URL + "#tama")
        tracker.click('[data-action="my-call-clear"]')
        tracker.click('[data-action="my-inc"][data-key="mistakes"]')
        context.clock.fast_forward(61 * 60000)
        expect(other.locator('[data-action="my-call-start"]')).to_be_visible()
        expect(tracker.locator('.tama-now p')).to_contain_text('1 h')
        expect(tracker.locator('.stage-time small')).to_contain_text('25 hours')
        tracker.reload()
        saved = tracker.evaluate("JSON.parse(localStorage.getItem(RUN_KEY))")
        assert [saved['mistakes'], saved['callEnds'], saved['callDone']] == [1, 0, False], 'An old tab restored a canceled call or lost a care mistake'

        tracker.click('[data-action="my-alert"]')
        tracker.click('[data-action="my-call-start"]')
        tracker.locator('.tama-data > summary').click()
        other.goto(URL + '#growth/pink/land/0/guided')
        context.clock.fast_forward(16 * 60000)
        expect(tracker.locator('.tama-timer-done')).to_contain_text('go unanswered')
        expect(tracker.locator('.tama-data')).to_have_attribute('open', '')
        expect(other.locator('.tama-home strong')).to_contain_text('timer finished')
        notices = sum(page.evaluate("timerNotices.length") for page in (tracker, other))
        assert notices == 1, 'An expired care call should notify once across both tabs'
        tracker.reload()
        expect(tracker.locator('[data-action="my-call-missed"]')).to_be_visible()
        assert tracker.evaluate('run.mistakes') == 1, 'An unanswered timer should wait for the player'
        tracker.click('[data-action="my-call-missed"]')
        other.goto(URL + '#tama')
        expect(other.locator('[data-action="my-call-start"]')).to_be_visible()
        assert other.evaluate('run.mistakes') == 2, 'Acknowledging a missed call should add exactly one mistake'
    finally:
        context.close()


def check_lab_code_routes(browser):
    page = browser.new_page(viewport={"width": 382, "height": 580})
    try:
        page.goto(URL + "#search/neon/Violetchi")
        hit = page.locator('a[href^="#codes/lab/all/"]').first
        expect(hit).to_have_attribute("href", "#codes/lab/all/Furawatchi?shell=neon")
        hit.click()
        card = page.locator("button.code-who")
        expect(card).to_have_attribute("data-field", "tama")
        card.click()
        expect(page.locator('[data-action="copy-route"]')).to_have_attribute("data-path", "#characters/neon/furawatchi/tama")
        page.keyboard.press("Escape")
        shell = page.get_by_label("Shell for raising routes")
        shell.select_option("pink")
        expect(card).to_have_attribute("data-field", "land")
        page.get_by_role("searchbox", name="Character or code").fill("Violetchi")
        page.locator('[data-action="code-done"]').click()
        page.get_by_role("button", name="Hide done").click()
        page.reload()
        expect(shell).to_have_value("pink")
        expect(page.locator(".finder-empty")).to_contain_text("Matching codes are marked done.")
        page.get_by_role("button", name="Show completed codes").click()
        expect(card).to_have_count(1)
        expect(page.locator('[data-input="code-query"]')).to_have_value("Violetchi")
        page.goto(URL + "#codes/lab?shell=neon")
        expect(card).to_have_count(39)
        for mid in shell.locator("option").evaluate_all("opts => opts.map(o => o.value)"):
            shell.select_option(mid)
            expect(card).to_have_count(39)
            mismatches = page.evaluate("""() => [...document.querySelectorAll('button.code-who')].filter(b => {
              const routes = groups.get(b.dataset.id);
              const eligible = routes.some(r => compatible(r, codesState.model));
              return eligible && !routes.some(r => r.field === (b.dataset.field || null) && compatible(r, codesState.model));
            }).length""")
            if mismatches:
                raise AssertionError("incorrect Lab code route on " + mid)
    finally:
        page.close()


def check_special_snacks(browser):
    """The Food page opens Special snacks for the shell on screen, and the sheet leads on to Care thresholds."""
    page = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
    try:
        page.goto(URL + "#foods/orange/tropical/0")
        page.locator('.food-toolbar [data-action="snacks"]').click()
        expect(page.locator("#sheet-title")).to_have_text("Special snacks")
        expect(page.locator("dialog .snack-list > li")).to_have_count(20)
        expect(page.locator("dialog .snack-levels .current")).to_have_count(20)
        expect(page.locator("dialog .snack-levels .current").first).to_contain_text("Orange, White")
        orange = page.locator("dialog .snack-list > li", has_text="Sunsun Orange")
        expect(orange).to_contain_text("3,000 G · +1 Happy")
        expect(orange.locator(".current")).to_have_text("Orange, White Lv. 5")
        expect(page.locator("dialog .snack-list > li", has_text="Random Jelly").locator(".current")).to_contain_text("not sold")
        page.locator('dialog [data-action="care"]').click()
        expect(page.locator("#sheet-title")).to_have_text("Care thresholds")
        page.locator(".sheet-back").click()
        expect(page.locator("#sheet-title")).to_have_text("Special snacks")
        # A shell that does not sell a snack shows an outline, not the highlight of a level on sale.
        expect(page.locator("dialog .snack-list > li", has_text="Random Jelly").locator(".current.none")).to_have_count(1)
        page.locator("dialog .close").click()
        # Search finds a snack by its name and opens the same list.
        page.goto(URL + "#search/all/pancake")
        page.locator("button.lookup-result", has_text="Happy Pancakes").click()
        expect(page.locator("#sheet-title")).to_have_text("Special snacks")
        page.locator("dialog .close").click()
        # Search by shell follows the three documented shop lists. Neon has separate availability notes.
        for shell, listed in (("pink", True), ("jade", False), ("white", False), ("all", True), ("neon", True)):
            page.goto(URL + "#search/" + shell + "/Random%20Jelly")
            result = page.locator('button[data-action="snacks"]', has_text="Random Jelly")
            expect(page.locator('[data-change="searchScope"]')).to_have_value(shell)
            expect(result).to_have_count(int(listed))
            if shell == "pink":
                expect(result).to_contain_text("Lab shop Lv. 6")
            if shell == "neon":
                expect(result).to_contain_text("see the Neon Planets notes")
                result.click()
                expect(page.locator("dialog .snack-list")).to_be_visible()
                expect(page.locator("dialog .sheet-p").first).to_contain_text("by item exchange")
                expect(page.locator("dialog")).to_contain_text("other six shells")
                expect(page.locator("dialog")).not_to_contain_text("is highlighted")
                page.locator("dialog .close").click()
        # Planet levels name the snacks each level puts on sale.
        page.evaluate("showSheet('Levels', levelsBody('pink'))")
        expect(page.locator("dialog")).to_contain_text("Special snacks: Cheerful Popcorn and Happy Pancakes")
        page.evaluate("showSheet('Levels', levelsBody('jade'))")
        expect(page.locator("dialog")).to_contain_text("Special snacks: Be Vivid Juice, Be Pastel Juice, Love-Love Ice Cream and Random Boba")
    finally:
        page.close()


def check_sticker_album(browser):
    page = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
    try:
        page.goto(URL + "#fun/stickers")
        scope = page.locator("[data-fun-sticker-scope]")
        scope.select_option("all")
        counts = page.locator(".sticker-group:has(.habitat-preview)").evaluate_all(
            "sections => sections.map(s => s.querySelectorAll('.sticker').length)")
        if counts != [16] * 9:
            raise AssertionError("missing shared adult routes in the sticker book: " + str(counts))
        scope.select_option("white")
        sticker = page.locator('.sticker[data-id="lessapantchi"]')
        sticker.focus()
        page.keyboard.press("Enter")
        expect(page.locator('[data-action="copy-route"]')).to_have_attribute("data-path", "#characters/white/lessapantchi/forest")
        expect(page.locator(".food-link").first).to_have_attribute("href", "#foods/white/forest/1/lessapantchi")
        page.locator('[data-action="my-raised"]').click()
        page.set_viewport_size({"width": 951, "height": 585})
        page.locator(".sheet-back").click()
        expect(sticker).to_be_focused()
        expect(sticker.locator(".sticker-check")).to_have_count(1)
        expect(scope).to_have_value("white")
        expect(page.locator(".sticker-total b")).to_have_text("1")
        expect(page.locator(".badge.earned").first).to_contain_text("First adult")
        scope.select_option("all")
        # The eleven exclusive routes on Tamagotchi Planet used to award Field master by themselves.
        progress = page.evaluate("""() => {
          raised.clear();
          for (const [id, routes] of groups) {
            const adults = routes.filter(r => r.kind === 'Adult');
            if (adults.length && adults.every(r => r.field === 'tama')) raised.add(id);
          }
          const s = collectionStats();
          return [s.bestField, s.bestFieldTotal, earnedBadges(s).includes('Field master')];
        }""")
        if progress != [11, 16, False]:
            raise AssertionError("incomplete habitat earned Field master: " + str(progress))
    finally:
        page.close()


def check_planets_per_shell(browser):
    """My planets (journey.js): every shell keeps its own planet level and missions, and the shell being updated is the
    one picked, not the shell of the Tama being tracked. The owner reported on December 11 that recording another
    shell's upgrades seemed to unlock everything at once: the + button always changed the tracked Tama's shell."""
    context = browser.new_context(viewport={"width": 382, "height": 580}, reduced_motion="reduce", service_workers="block")
    page = context.new_page()
    try:
        page.goto(URL)
        page.evaluate("""() => {
          localStorage.setItem('paradise-my-tama-v1', JSON.stringify({ model: 'purple', field: 'sky', stage: 'young', mistakes: 1,
            hunger: 2, happy: 2, branch: 0, target: '', result: '', born: 0, stageStart: 0 }));
          localStorage.setItem('paradise-planets-v2', JSON.stringify({ purple: { level: 10, missions: { sleep: true } } }));
        }""")
        page.goto(URL + "?planets=1#tama")
        page.reload()
        planets = lambda: page.evaluate("JSON.parse(localStorage.getItem('paradise-planets-v2'))")
        panel = page.locator(".planet-panel")
        expect(panel.locator(".planet-shell")).to_contain_text("Purple Sky")
        expect(panel.locator(".planet-tag")).to_have_text("Your Tama’s shell")
        expect(panel.locator(".shell-chip")).to_have_count(7)
        expect(panel.locator('.shell-chip[data-model="purple"]')).to_have_attribute("aria-pressed", "true")
        # Picking Jade Forest moves the stepper to Jade Forest, and only Jade Forest changes.
        panel.locator('.shell-chip[data-model="jade"]').click()
        expect(panel.locator(".planet-shell")).to_contain_text("Jade Forest")
        expect(panel.locator(".planet-tag")).to_have_count(0)
        up = page.get_by_role("button", name="Jade Forest planet level up")
        up.click()
        up.click()
        expect(up).to_be_focused()
        if planets() != {"purple": {"level": 10, "missions": {"sleep": True}}, "jade": {"level": 2, "missions": {}}}:
            raise AssertionError("raising Jade Forest changed another shell: " + json.dumps(planets()))
        expect(panel.locator('.shell-chip[data-model="jade"] .shell-level')).to_have_text("2")
        expect(panel.locator('.shell-chip[data-model="purple"] .shell-level')).to_have_text("10")
        # A reload, as account sync makes when newer progress arrives, keeps the picked shell.
        page.reload()
        expect(page.locator(".planet-panel .planet-shell")).to_contain_text("Jade Forest")
        # The levels sheet sets the level: the levels below the one tapped count as reached.
        page.locator('.planet-panel [data-action="jr-levels"]').click()
        sheet = page.locator("dialog .levels")
        expect(sheet).to_have_attribute("data-model", "jade")
        expect(sheet.locator('[data-jr-level-pick][value="2"]')).to_be_checked()
        sheet.locator('.level-pick:has([value="4"])').click()
        expect(page.locator("dialog .level-head")).to_contain_text("4 of 10")
        expect(page.locator("dialog .level-ladder > li.done")).to_have_count(3)
        expect(page.locator("dialog .level-ladder > li.current")).to_have_count(1)
        expect(page.locator("dialog .level-ladder > li.next")).to_have_count(1)
        expect(page.locator(".planet-panel output")).to_have_text("4")
        page.locator('dialog [data-jr-level-pick][value="4"]').focus()
        page.keyboard.press("ArrowDown")
        expect(page.locator('dialog [data-jr-level-pick][value="5"]')).to_be_focused()
        if planets()["jade"]["level"] != 5 or planets()["purple"]["level"] != 10:
            raise AssertionError("the level sheet's keys changed the wrong shell: " + json.dumps(planets()))
        # Another shell from inside the sheet: the sheet and My planets move together.
        page.locator('dialog .shell-chip[data-model="purple"]').click()
        expect(page.locator("dialog .levels")).to_have_attribute("data-model", "purple")
        expect(page.locator("dialog .level-ladder > li.done")).to_have_count(9)
        expect(page.locator(".planet-panel .planet-shell")).to_contain_text("Purple Sky")
        page.locator("dialog .close").click()
        expect(page.locator('.planet-panel [data-action="jr-levels"]')).to_be_focused()
        # Missions: each shell's own checklist, from the same sheet.
        page.locator('.planet-panel [data-action="jr-missions"]').click()
        expect(page.locator("dialog .level-head")).to_contain_text("1 of 22 missions done")
        page.locator('dialog .shell-chip[data-model="jade"]').click()
        expect(page.locator("dialog .level-head")).to_contain_text("0 of 22 missions done")
        expect(page.locator('dialog [data-jr-mission="sleep"]')).not_to_be_checked()
        page.locator('dialog [data-jr-mission="breed"]').check()
        page.locator("dialog .close").click()
        expect(page.locator('.planet-panel [data-action="jr-missions"]')).to_contain_text("1 / 22")
        missions = {k: v["missions"] for k, v in planets().items()}
        if missions != {"purple": {"sleep": True}, "jade": {"breed": True}}:
            raise AssertionError("missions crossed between shells: " + json.dumps(missions))
        # Neon Planets' Galaxy Levels 4 to 9 share one row with a button for each.
        page.locator('.planet-panel .shell-chip[data-model="neon"]').click()
        page.locator('.planet-panel [data-action="jr-levels"]').click()
        page.locator('dialog .level-mini:has([value="7"])').click()
        expect(page.locator("dialog .level-span")).to_contain_text("Your level: 7")
        page.locator('dialog .level-pick:has([value="0"])').click()
        if planets()["neon"]["level"] != 0:
            raise AssertionError("Level 0 did not reset Neon Planets: " + json.dumps(planets()))
        page.locator("dialog .close").click()
        # A second tab picks its own shell and sees what the first one saves.
        other = context.new_page()
        other.goto(URL + "#tama")
        expect(other.locator(".planet-panel .planet-shell")).to_contain_text("Purple Sky")
        other.locator('.planet-panel .shell-chip[data-model="jade"]').click()
        other.get_by_role("button", name="Jade Forest planet level up").click()
        expect(page.locator('.planet-panel .shell-chip[data-model="jade"] .shell-level')).to_have_text("6")
        other.close()
        # Without a Tama, the start form's shell does not move My planets.
        # Reset asks first: Keep tracking leaves the Tama, and only the sheet's own button resets.
        page.locator('[data-action="my-reset"]').click()
        expect(page.locator("dialog[open]")).to_contain_text("Reset the tracker?")
        page.locator('dialog[open] [data-action="my-reset-no"]').click()
        expect(page.locator('[data-action="my-reset"]')).to_be_visible()
        page.locator('[data-action="my-reset"]').click()
        page.locator('dialog[open] [data-action="my-reset-yes"]').click()
        expect(page.locator('[data-action="my-start"]')).to_be_visible()
        shown = page.locator(".planet-panel .planet-shell").inner_text()
        page.select_option('[data-my-change="model"]', "white")
        expect(page.locator(".planet-panel .planet-shell")).to_have_text(shown)
    finally:
        context.close()


# The owner's two simple pickers (December 11, 2026; HANDOFF.md, "Choose your model stays simple"): one plain card per
# shell with its photo, its name and one line, and no scenery, background pictures or colours of its own. Reads the open
# sheet. Takes the grid's selector, the attribute that names each card, the cards wanted ({id, src, text}) and the card
# that should be highlighted ('' for none). Returns what is wrong, empty when all is well.
SIMPLE_CARDS = r"""([grid, key, want, current]) => {
  const out = [];
  const box = document.querySelector('dialog[open] ' + grid);
  if (!box) return ['the sheet has no ' + grid];
  const cards = [...box.children];
  if (cards.length !== want.length) out.push(cards.length + ' cards instead of ' + want.length);
  cards.forEach((card, i) => {
    const w = want[i] || {};
    const name = card.getAttribute(key) || card.tagName.toLowerCase();
    if (card.tagName !== 'BUTTON' || card.getAttribute(key) !== w.id) out.push('card ' + (i + 1) + ' is ' + name + ' instead of ' + w.id);
    const pictures = [...card.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    if (pictures.length !== 1 || pictures[0] !== w.src) out.push(name + ' shows ' + (pictures.join(', ') || 'no picture') + ' instead of only ' + w.src);
    const text = card.innerText.replace(/\s+/g, ' ').trim();
    if (text !== w.text) out.push(name + ' reads "' + text + '" instead of only "' + w.text + '"');
  });
  const scenery = [...box.querySelectorAll('.habitat-preview, [class^="hp-"], [class*=" hp-"], .sim-shot, .sim-research, canvas, video, iframe, object, embed, picture, svg image')];
  if (scenery.length) out.push('scenery in the cards: ' + scenery.map((el) => el.tagName.toLowerCase() + '.' + [...el.classList].join('.')).join(', '));
  for (const el of [box, ...box.querySelectorAll('*')]) {
    for (const part of [null, '::before', '::after']) {
      const picture = getComputedStyle(el, part).backgroundImage;
      if (picture && picture !== 'none') out.push('a background picture on ' + (el.getAttribute(key) || el.tagName.toLowerCase()) + (part || '') + ': ' + picture.slice(0, 90));
    }
  }
  const lit = cards.filter((card) => card.getAttribute('aria-pressed') === 'true').map((card) => card.getAttribute(key));
  if (lit.join() !== current) out.push('highlighted: ' + (lit.join(', ') || 'none') + ' instead of ' + (current || 'none'));
  const looks = new Set(cards.filter((card) => card.getAttribute('aria-pressed') !== 'true' && card !== document.activeElement)
    .map((card) => { const s = getComputedStyle(card); return s.backgroundColor + ' ' + s.borderTopColor; }));
  if (looks.size > 1) out.push('the cards have colours of their own: ' + [...looks].join(' | '));
  return out;
}"""

# The cards Choose your model must show, from the guide's own data, and the current model, highlighted.
MODEL_CARDS = r"""() => [MODELS.map((m) => ({ id: m.id, src: 'art/models/' + m.image + '.webp',
  text: m.name + ' Starts on ' + labelField(m.start) })), state.model]"""

# The cards the Shell simulators picker must show: the seven shells and My Lab, each with what its save is up to and,
# once a shell is started, its saved field. None is highlighted.
SIM_CARDS = r"""() => {
  let save = null;
  try { save = JSON.parse(localStorage.getItem('paradise-sim-v1') || 'null'); } catch {}
  if (!save || save.v !== 1) save = null;
  return [simHub.shells().map((m) => {
    const game = save?.shells?.[m.id], field = m.fields?.includes(game?.field) ? game.field : m.start;
    return { id: 'sim-' + m.id, src: 'art/models/' + m.image + '.webp',
      text: m.name + ' ' + simHub.stat('sim-' + m.id) + (game?.boot >= 2 && field ? ' · ' + HABITATS[field].name : '') };
  }), ''];
}"""


def inspect_simple_picker(page, title, grid, key, cards, where):
    """Reports the open sheet's departures from the owner's simple look (SIMPLE_CARDS)."""
    global problems
    expect(page.locator("#sheet-title")).to_have_text(title)
    page.mouse.move(1, 1)
    want, current = page.evaluate(cards)
    found = page.evaluate(SIMPLE_CARDS, [grid, key, want, current])
    if found:  # Look again once anything still opening has settled.
        page.wait_for_timeout(600)
        found = page.evaluate(SIMPLE_CARDS, [grid, key, want, current])
    if found:
        problems += 1
        print(where, title, "must stay simple (the owner's decision; HANDOFF.md, Choose your model stays simple):",
              found[:6])


def picker_contexts(browser):
    """A fresh profile for each of the folding phone's screens, in both themes."""
    for theme in ("light", "dark"):
        for width, height in ((382, 580), (669, 867), (951, 585)):
            context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce",
                                          service_workers="block")
            context.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % theme)
            yield theme, width, height, context


def check_simpler_guide(browser):
    """The owner's simpler guide (December 12): five sections and More in the top bar, More lists Play & care,
    Compare and Codes and is marked on their pages, and the Fun page's Trophies are one line that opens."""
    for width, height in ((382, 580), (951, 585), (1280, 900)):
        page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce", has_touch=width < 1000)
        try:
            page.goto(URL)
            names = [n.strip() for n in page.locator(".navigation [data-nav]").evaluate_all("(a) => a.map((e) => e.dataset.nav)")]
            if names != ["growth", "foods", "tama", "characters", "fun", "more"]:
                raise AssertionError("the top bar should be five sections and More at %d wide: %s" % (width, names))
            page.locator(".navigation .nav-more").click()
            expect(page.locator("#sheet-title")).to_have_text("More")
            links = page.locator("dialog .more-links a")
            expect(links).to_have_count(3)
            if links.evaluate_all("(a) => a.map((e) => e.getAttribute('href'))") != ["#play", "#compare", "#codes"]:
                raise AssertionError("More should list Play & care, Compare and Codes")
            links.nth(2).click()
            expect(page.locator("dialog[open]")).to_have_count(0)
            expect(page).to_have_url(URL + "#codes")
            expect(page.locator('.navigation [data-nav="more"]')).to_have_attribute("aria-current", "page")
            more = page.get_by_role("button", name="More", exact=True)
            for key in ("Enter", "Space"):
                more.focus()
                page.keyboard.press(key)
                expect(page.locator('dialog .more-links a[href="#codes"]')).to_have_attribute("aria-current", "page")
                page.keyboard.press("Escape")
                expect(more).to_be_focused()
            more.press("Space")
            page.locator('dialog .more-links a[href="#compare"]').press("Enter")
            expect(page).to_have_url(URL + "#compare")
            page.go_back()
            expect(page).to_have_url(URL + "#codes")
            expect(more).to_have_attribute("aria-current", "page")
            # The Fun page: Trophies are one closed line with the count; a tap opens the shelf.
            page.goto(URL + "#fun")
            shelf = page.locator("details.arc-shelf")
            expect(shelf).to_have_count(1)
            expect(shelf).not_to_have_attribute("open", "")
            expect(shelf.locator("summary")).to_have_text(re.compile(r"Trophies\s*0 of \d+ earned"))
            if shelf.locator("summary").bounding_box()["height"] > 80:
                raise AssertionError("the Trophies line should stay one short row")
            shelf.locator("summary").click()
            expect(shelf.locator(".trophies .badge").first).to_be_visible()
            if page.locator(".arc-shelf ~ .arc-fact").count() != 1:
                raise AssertionError("Did you know? belongs under the Trophies line")
        finally:
            page.close()


def check_model_picker_simple(browser):
    """Choose your model stays simple, by the owner's decision of December 11, 2026 (HANDOFF.md, "Choose your model stays
    simple"). Each of the seven shells is its product photo, its name and "Starts on ..." on a plain card, and the
    current model is highlighted. The owner found the busier look, each shell with its field's landscape behind it,
    cluttered. This fails if scenery, background pictures, more pictures or more lines come back, or if the cards take
    colours of their own. Ask the owner before changing how the sheet looks; do not loosen this check to let such a
    change through."""
    for theme, width, height, context in picker_contexts(browser):
        page = context.new_page()
        change = page.locator('[data-action="models"]')
        where = "%s %dx%d" % (theme, width, height)

        def open_picker():
            if change.is_visible():
                change.click()  # Phone screens: "Your model ... Change", as the visitor opens it.
            else:
                page.evaluate("showModelPicker()")  # Wider screens show the row of models instead.

        try:
            page.goto(URL)
            change.wait_for(state="attached")
            open_picker()
            inspect_simple_picker(page, "Choose your model", ".mode-grid", "data-id", MODEL_CARDS, where + " first visit")
            if (theme, width) == ("light", 382):
                # Picking White Glacier closes the sheet and makes it the model, highlighted when the sheet reopens.
                page.locator('dialog .mode-grid [data-id="white"]').click()
                expect(page.locator("dialog[open]")).to_have_count(0)
                expect(change).to_have_attribute("aria-label", "Change model, currently White Glacier")
                open_picker()
                inspect_simple_picker(page, "Choose your model", ".mode-grid", "data-id", MODEL_CARDS,
                                      where + " after picking White Glacier")
        finally:
            context.close()


def check_sim_picker_simple(browser):
    """The Shell simulators picker opens simple, like Choose your model, as the owner asked on December 11, 2026: each
    shell and My Lab is its photo, its name and one line (what its save is up to, and a started shell's saved field) on a
    plain card. The owner then asked for the old look, each shell in front of its field's landscape, as a layout a visitor
    can choose: Layout offers Simple (the default) and Field pictures, remembered in this browser (ta-sim-layout). This
    fails if Simple stops being the default, if scenery, background pictures, more pictures or more lines come back to
    Simple, or if the cards there take colours of their own; and if Field pictures stops showing the landscapes, forgets
    the choice or does not give Simple back. Ask the owner before changing how either layout looks; do not loosen this
    check to let such a change through."""
    global problems
    for theme, width, height, context in picker_contexts(browser):
        page = context.new_page()
        where = "%s %dx%d" % (theme, width, height)
        grid = page.locator("dialog[open] .sim-grid")
        simple = page.get_by_role("button", name="Simple", exact=True)
        fields = page.get_by_role("button", name="Field pictures", exact=True)

        def fields_shown(label):
            # Each shell in front of its field's landscape, My Lab in front of its research grid.
            global problems
            expect(fields).to_have_attribute("aria-pressed", "true")
            expect(simple).to_have_attribute("aria-pressed", "false")
            expect(grid).to_have_class("sim-grid is-fields")
            seen = page.evaluate("""() => [...document.querySelectorAll('dialog[open] .sim-grid > .sim-tile')].map((t) =>
              [t.dataset.game, t.querySelectorAll('.sim-shot .habitat-preview').length, t.querySelectorAll('.sim-shot .sim-research').length])""")
            wrong = [s for s in seen if (s[1], s[2]) != ((0, 1) if s[0] == "sim-lab" else (1, 0))]
            if len(seen) != 8 or wrong:
                problems += 1
                print(where, label, "Field pictures lost a shell's landscape or My Lab's grid:", seen)

        try:
            page.goto(URL + "#fun")
            page.locator(".sim-card").click()  # The Fun page's Shell simulators card, as the visitor opens it.
            expect(simple).to_have_attribute("aria-pressed", "true")
            expect(fields).to_have_attribute("aria-pressed", "false")
            inspect_simple_picker(page, "Shell simulators", ".sim-grid", "data-game", SIM_CARDS, where + " first visit")
            # Field pictures redraws the cards in place, keeping focus on the button; Simple gives the plain cards back.
            fields.click()
            expect(fields).to_be_focused()
            fields_shown("after choosing Field pictures")
            if page.evaluate("localStorage.getItem('ta-sim-layout')") != "fields":
                problems += 1
                print(where, "Field pictures was not remembered")
            page.goto(URL + "#growth")
            page.goto(URL + "#fun/sim")
            fields_shown("reopened after choosing Field pictures")
            simple.click()
            expect(simple).to_be_focused()
            inspect_simple_picker(page, "Shell simulators", ".sim-grid", "data-game", SIM_CARDS, where + " back to Simple")
            if page.evaluate("localStorage.getItem('ta-sim-layout')") is not None:
                problems += 1
                print(where, "Simple left a layout setting behind")
            if (theme, width) == ("light", 382):
                # A started Purple Sky at Level 4 with an egg in Water: its one line says so, with no picture of Water in
                # Simple, and Water's landscape behind it in Field pictures.
                page.evaluate("""async () => {
                  await simHub.load();
                  const purple = TSIM.start('purple');
                  purple.boot = 2;
                  purple.fields.push('water');
                  purple.field = 'water';
                  purple.planet.level = 4;
                  TSIM.newEgg(purple);
                  TSIM.save();
                }""")
                page.goto(URL + "#growth")
                page.goto(URL + "#fun/sim")
                inspect_simple_picker(page, "Shell simulators", ".sim-grid", "data-game", SIM_CARDS,
                                      where + " with a started Purple Sky")
                purple = page.locator('.sim-tile[data-game="sim-purple"]')
                expect(purple).to_contain_text("Lv. 4 · Egg · Water")
                fields.click()
                expect(purple.locator(".sim-shot .hp-water")).to_have_count(1)
                expect(purple).to_contain_text("Lv. 4 · Egg · Water")
                # Storage-denied visitors can still choose either layout for the page and go Back to it.
                page.evaluate("""() => {
                  for (const method of ['getItem', 'setItem', 'removeItem']) {
                    const original = Storage.prototype[method];
                    Storage.prototype[method] = function(key, ...rest) {
                      if (key === 'ta-sim-layout') throw new DOMException('Storage blocked', 'SecurityError');
                      return original.call(this, key, ...rest);
                    };
                  }
                }""")
                simple.click()
                expect(grid).to_have_class("sim-grid")
                fields.click()
                fields_shown("with storage blocked")
                purple.click()
                expect(page.locator("dialog .ts-screen")).to_be_visible()
                page.get_by_role("button", name="Back", exact=True).click()
                fields_shown("Back with storage blocked")
                expect(purple).to_be_focused()
        finally:
            context.close()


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
                if label == "showCare()":
                    # Sourced figures stay with the characters, ages and shells they apply to, and each source stays linked.
                    text, links = page.evaluate("""() => { const d = document.querySelector('dialog[open]');
                      return d ? [d.textContent, [...d.querySelectorAll('a[href]')].map(a => a.href)] : ['', []]; }""")
                    want = ["35% chance for Land, Water and Sky characters", "30% for Forest characters", "Elizardotchi at 30%",
                            "30% for Tropical and Ice characters", "lists 30% for every character", "30 or older",
                            "256–285, 512–541 or 768–797", "adds Orange Tropics and White Glacier", "Neither mentions Neon Planets",
                            "Do not count on it for Happy", "both list +20 Happy, so the sources disagree"]
                    missing = [w for w in want if w not in text]
                    missing += [u for u in ["tamavault.com/paradise/character-database/", "tamavault.com/paradise/orange-tropics/",
                                            "tamavault.com/paradise/white-glacier/", "tamapara-wiki.com/",
                                            "tamagotchi-official.com/us/series/paradise/news/01_1496/",
                                            "tamagotchi-official.com/jp/news/01_1496/", "tamagotchi-official.com/jp/series/paradise/news/01_1552/",
                                            "yuu-channel.com/", "tamapara-wiki.com/%E3%81%8A%E3%82%84%E3%81%A4%E3%83%AA%E3%82%B9%E3%83%88/",
                                            "tools.bbamorachi.us/guide"] if not any(u in h for h in links)]
                    if missing:
                        problems += 1
                        print(theme, width, label, "the care sheet lost sourced details:", missing)
                if label == "showSources()":
                    # The credits sheet carries the notices the guide must keep: that it is unofficial, whose the
                    # pictures are, how to write to the site, and every source with its link.
                    title, text, links, mail = page.evaluate("""() => { const d = document.querySelector('dialog[open]');
                      return d ? [d.querySelector('.sheet-top h2')?.textContent || '', d.textContent,
                                  d.querySelectorAll('.source-list a[href^="http"]').length,
                                  [...d.querySelectorAll('a[href^="mailto:"]')].map(a => a.getAttribute('href'))] : ['', '', 0, []]; }""")
                    want = ["An unofficial fan guide", "not affiliated with or endorsed by Bandai", "trademarks and copyrights of BANDAI",
                            "What the guide counts", "144 chart slots", "Care and character references", "Codes",
                            "Food cells and artwork", "Fonts", "Model and care sources", "© BANDAI"]
                    missing = [w for w in want if w not in text]
                    if title != "Sources & credits" or missing or links < 30 or mail != ["mailto:contact@tamaatlas.com"] or "undefined" in text:
                        problems += 1
                        print(theme, width, label, "the credits sheet is not whole:", repr(title), missing, links, mail)
                if label == "showSources(true)":
                    title, links = page.evaluate("""() => { const d = document.querySelector('dialog[open]');
                      return d ? [d.querySelector('.sheet-top h2')?.textContent || '', d.querySelectorAll('.source-list a[href^="http"]').length] : ['', 0]; }""")
                    if title != "Model sources" or links < 10:
                        problems += 1
                        print(theme, width, label, "the model sources sheet is not whole:", repr(title), links)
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

    # Keep one live summary in place while typing and switching shells. Results must stay
    # outside it so assistive technology announces the count rather than reading every card.
    with browser.new_context(viewport={"width": 390, "height": 844}) as context:
        page = context.new_page()
        page.goto(URL + "#search/all")
        query = page.locator('[data-input="guide-query"]')
        scope = page.locator('[data-change="searchScope"]')
        summary = page.locator('#lookup-results [role="status"]')
        summary.wait_for()
        original = summary.element_handle()
        for value, expected in (("mametchi", "match"), ("kuchipachi", "close match"),
                                ("xyzzy", "No matches on all models"), ("", "Browse all models")):
            query.fill(value)
            if (expected not in summary.inner_text()
                    or not original.evaluate("(node) => node.isConnected")
                    or not query.evaluate("(node) => document.activeElement === node")
                    or summary.locator("a, button, .lookup-grid").count()):
                problems += 1
                print("Search status or keyboard focus failed for", repr(value))
        query.fill("xyzzy")
        scope.focus()
        scope.select_option("blue")
        if (summary.inner_text() != "No matches on Blue Water"
                or not original.evaluate("(node) => node.isConnected")
                or not scope.evaluate("(node) => document.activeElement === node")
                or not page.url.endswith("#search/blue/xyzzy")):
            problems += 1
            print("Switching shells lost the live search status, focus or query")

    # Search that forgives spelling (search.js): a typo, a sound-alike spelling or a question still finds the right
    # name, in the guide's search, the Characters, Codes and Find food boxes, and Mystery Tama's suggestions.
    # Nonsense still finds nothing.
    def expect_text(label, text, want):
        global problems
        if want not in text.replace("\u00ad", ""):
            problems += 1
            print("search", label, "should show", repr(want), "but shows", repr(text[:120]))

    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = context.new_page()
    for route, want in (("search/all/kuchipachi", "Kuchipatchi"), ("search/all/how%20to%20get%20mametchi", "Mametchi"),
                        ("search/all/carots", "Carrot"), ("search/all/xyzzy", "No matches"),
                        ("search/neon/ﾌﾗﾜｯﾁ", "Violetchi"),
                        ("search/neon/cosmic%20star", "Are Cosmic Star and Cosmic Planet the same?")):
        page.goto(URL + "#" + route)
        page.wait_for_timeout(350)
        expect_text("#" + route, page.inner_text("#lookup-results"), want)
    for route, box, typed, want in (("characters", '[data-input="query"]', "meowchi", "Meowtchi"),
                                    ("codes", '[data-input="code-query"]', "lovelychi", "Lovelitchi"),
                                    ("find-food/pink/land/all", '[data-input="source-query"]', "carots", "Carrot")):
        page.goto(URL + "#" + route)
        page.wait_for_timeout(350)
        page.fill(box, typed)
        page.wait_for_timeout(400)
        expect_text("#" + route + " " + typed, page.inner_text("main"), want)
    # A mistyped or outdated address opens the home page rather than staying on "Opening your field guide…" (it did,
    # December 11, 2026). A fresh visit to the skip link's original #content address also opens the guide.
    for odd in ("#nonsense-route", "#growthh/pink", "#Fun", "#content"):
        page.goto(URL + odd)
        page.reload()
        page.wait_for_timeout(600)
        if page.locator("#guide .loading").count() or not page.locator("#guide .hero").count():
            problems += 1
            print("a fresh visit to", odd, "did not open the home page")
    # Moving from www.tamaatlas.com (December 11, 2026): www sends its saved data with a one-time code, and
    # tamaatlas.com/?move=<code> opens My Tama with it ready to restore, asking first.
    page.evaluate("localStorage.removeItem('paradise-start-dismissed')")
    code = page.evaluate("""() => fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ app: 'tama-atlas', version: 1, data: { 'paradise-start-dismissed': '1' } }) }).then((r) => r.json()).then((r) => r.code)""")
    page.goto(URL + "?move=" + str(code) + "#tama")
    page.wait_for_timeout(1500)
    offer = page.inner_text("#backup-message") if page.locator("#backup-message").count() else ""
    if "www.tamaatlas.com" not in offer or not page.locator('[data-action="my-restore-yes"]').is_visible() or "move=" in page.url:
        problems += 1
        print("moving from www: no restore offer in My Tama", repr(offer[:120]), page.url)
    else:
        with page.expect_navigation():
            page.click('[data-action="my-restore-yes"]')
        page.wait_for_timeout(600)
        if page.evaluate("localStorage.getItem('paradise-start-dismissed')") != "1":
            problems += 1
            print("moving from www: the restore did not save what www sent")
    page.evaluate("localStorage.removeItem('paradise-start-dismissed')")
    # The offer www shows has its two choices. The test copy is not www, so it is opened by hand and closed unused.
    # Its Move button sends this browser's progress and opens tamaatlas.com/?move=<code>. The trip to the public site is
    # stopped here and only its address is read. (On December 11 the buttons first went live doing nothing: no check
    # had pressed them.)
    gone = []
    page.route("https://tamaatlas.com/**", lambda route: (gone.append(route.request.url), route.abort()))
    page.evaluate("localStorage.setItem('paradise-start-dismissed', '1')")
    page.evaluate("wwwOffer()")
    page.wait_for_timeout(200)
    if page.locator('dialog[open] [data-action="my-www-go"]').count() != 1:
        problems += 1
        print("moving from www: the offer lacks Go without it")
    # A read failure must leave the visitor in the dialog with their originals. Retry the same button.
    page.evaluate("""() => {
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        if (key === 'paradise-raised-v1') {
          Storage.prototype.getItem = get;
          throw new DOMException('Storage unavailable', 'SecurityError');
        }
        return get.call(this, key);
      };
    }""")
    page.click('dialog[open] [data-action="my-www-move"]')
    expect(page.locator('dialog[open] #www-move-message')).to_contain_text("could not read all of your saved data")
    if gone or page.evaluate("localStorage.getItem('paradise-start-dismissed')") != '1':
        problems += 1
        print("moving from www: a failed read left the original page or changed its progress")
    # A save above the transfer limit can still be downloaded from this dialog.
    page.evaluate("localStorage.setItem('paradise-sim-v1', 'x'.repeat(100001))")
    page.click('dialog[open] [data-action="my-www-move"]')
    with page.expect_download() as download:
        page.get_by_role('button', name='Download backup').click()
    with open(download.value.path(), encoding='utf-8') as saved_file:
        saved_data = json.load(saved_file)['data']
    assert saved_data['paradise-sim-v1'] == 'x' * 100001
    expect(page.locator('dialog[open] #www-move-message')).to_contain_text("Backup downloaded")
    page.evaluate("localStorage.removeItem('paradise-sim-v1')")
    page.route("**/api/sync", lambda route: route.fulfill(status=200, content_type="text/html", body="<html>Preview</html>"))
    page.click('dialog[open] [data-action="my-www-move"]')
    expect(page.locator('dialog[open] #www-move-message')).to_contain_text("did not return a usable transfer code")
    assert not gone and page.evaluate("localStorage.getItem('paradise-start-dismissed')") == '1'
    page.unroute("**/api/sync")
    page.click('dialog[open] [data-action="my-www-move"]')
    page.wait_for_timeout(1500)
    # A request carries no #fragment, so #tama is not part of what is read here.
    if not gone or not re.fullmatch(r"https://tamaatlas\.com/\?move=[2-9A-Z]{8}", gone[0]):
        problems += 1
        print("moving from www: Move my progress did not open tamaatlas.com with a code", gone[:1])
    page.unroute("https://tamaatlas.com/**")
    page.goto(URL + "#characters")
    page.evaluate("localStorage.removeItem('paradise-start-dismissed')")
    page.goto(URL + "#characters")
    page.wait_for_timeout(300)
    # The keyboard shortcut focuses the guide without discarding the current section or filter.
    page.fill('[data-input="query"]', "Meowtchi")
    # Wait for the filter in this route before checking that the skip link preserves it.
    expect(page).to_have_url(re.compile(r"#characters/[^?]*\?q=Meowtchi$"))
    index_url = page.url
    page.locator(".skip-link").focus()
    page.keyboard.press("Enter")
    expect(page.locator("main")).to_be_focused()
    expect(page).to_have_url(index_url)
    page.reload()
    expect(page.locator('[data-input="query"]')).to_have_value("Meowtchi")
    page.fill('[data-input="query"]', "Mametchi")
    if page.locator(".character-card").first.get_attribute("data-id") != "mametchi":
        problems += 1
        print("A partial name appeared ahead of an exact character name")
    page.goto(URL + "#search/white/Chodracotchi")
    page.locator(".lookup-count").wait_for()
    if page.locator('.lookup-start a').evaluate_all("links => links.map(link => link.hash)") != ["#search/pink/Chodracotchi"]:
        problems += 1
        print("A character unavailable on White Glacier did not point to its Pink Land raising route")
    # Bandai's two names for the Neon planets (HABITATS aka in meta.js): Neon's Model details shows both.
    open_chart(page, "neon", "cosmic/0/guided")
    page.wait_for_timeout(350)
    page.evaluate("showModelInfo()")
    page.locator("dialog[open]").wait_for()
    details = page.inner_text("dialog[open]")
    for want in ("Cosmic Planet", "Cosmic Star", "New Tamagotchi Star", "Tamagotchi Star", "Neon Planets manual"):
        if want not in details:
            problems += 1
            print("Neon's Model details should name", repr(want))
    page.keyboard.press("Escape")
    # Results below "Show more" must be reachable again after a character visit.
    page.goto(URL + "#search/all/tchi")
    character_group = page.locator('.lookup-group').filter(has=page.locator('h2', has_text='Characters'))
    more = character_group.locator('details')
    more.locator('summary').click()
    linked_result = more.locator('a.lookup-result').first
    destination = linked_result.get_attribute('href')
    linked_result.press('Enter')
    expect(page).to_have_url(URL + destination)
    page.go_back()
    expect(linked_result).to_be_focused()
    expect(linked_result).to_be_in_viewport()
    page.go_forward()
    page.locator('dialog[open]').wait_for()
    page.reload()
    page.get_by_role('button', name='Close dialog').click()
    expect(linked_result).to_be_focused()
    expect(page).to_have_url(URL + "#search/all/tchi")

    # An all-model search keeps both of Mametchi's routes available on return visits.
    open_chart(page, "pink", "land/0/guided")
    page.goto(URL + "#search/all/mametchi")
    mametchi = page.locator('#lookup-results a[data-id="mametchi"]')
    mametchi.click()
    expect(page).to_have_url(URL + "#characters/pink/mametchi/land")
    dialog = page.locator('dialog[open]')
    land_route = dialog.get_by_role('button', name='Land field', exact=True)
    neon_route = dialog.get_by_role('button', name='Tamagotchi Planet · Neon Planets', exact=True)
    neon_path = '#characters/neon/mametchi/tama'
    neon_route.press('Enter')
    expect(neon_route).to_be_focused()
    expect(page).to_have_url(URL + neon_path)
    page.go_back()
    expect(mametchi).to_be_focused()
    page.go_forward()
    for reload_first in (False, True):
        if reload_first:
            page.reload()
        expect(land_route).to_be_visible()
        expect(neon_route).to_have_attribute('aria-pressed', 'true')
        expect(dialog.locator('[data-action="copy-route"]')).to_have_attribute('data-path', neon_path)
    dialog.get_by_role('button', name='Open growth chart').click()
    expect(page).to_have_url(URL + '#growth/neon/tama/3/guided')
    page.go_back()
    expect(page).to_have_url(URL + '#search/all/mametchi')
    expect(mametchi).to_be_focused()

    # A refresh keeps a compatible shell chosen before the all-model search.
    open_chart(page, "blue", "land/0/guided")
    page.goto(URL + "#search/all/mametchi")
    mametchi.click()
    page.reload()
    blue_path = '#characters/blue/mametchi/land'
    expect(dialog.locator('[data-action="copy-route"]')).to_have_attribute('data-path', blue_path)
    dialog.get_by_role('button', name='Open growth chart').click()
    expect(page).to_have_url(re.compile(r'#growth/blue/land/'))

    # A chart alias opens different routes on different shells. A copied character link must keep the habitat.
    page.goto(URL + "#search/neon/Violetchi")
    result = page.locator('.lookup-result[data-id="furawatchi"]')
    path = result.get_attribute("href")
    result.click()
    if path != "#characters/neon/furawatchi/tama" or page.locator('[data-action="copy-route"]').get_attribute("data-path") != path:
        problems += 1
        print("Searching Violetchi did not produce the Neon character route link")
    page.goto(URL + "#characters/neon/furawatchi/tama")
    page.reload()
    expect_text("direct character link", page.inner_text(".route-cover"), "Tamagotchi Planet")
    if page.locator(".route-cover h3").text_content() != "Furawatchi" or page.locator("dialog .sheet-credit").count() != 1:
        problems += 1
        print("A direct character route lost the character or its picture credit")
    page.click('dialog [data-action="show-route"]')
    if not page.url.endswith("#growth/neon/tama/0/guided"):
        problems += 1
        print("Opening the growth chart from the linked character lost the shell or branch:", page.url)
    # Verified against the Water/Original and Neon v10 main tables in Sprite Browser v2.
    # Merely opening a character, then looking up its numbers, must not start a simulator.
    page.goto(URL + '#characters/pink/mametchi/land')
    page.reload()
    sprite_fold = page.locator('details[data-sprite-character="mametchi"]')
    sprite_fold.wait_for()
    assert page.evaluate("typeof SIM_DATA === 'undefined'"), 'Closed sprite reference loaded the manifest'
    sprite_fold.locator('summary').press('Enter')
    expect(sprite_fold.get_by_role('row', name='Water / Original 363 366')).to_be_visible()
    expect(sprite_fold.get_by_role('row', name='Neon Fields v10 387 390')).to_be_visible()
    expect(sprite_fold.get_by_role('link', name='catalystwyrm · Paradise Sprite Browser v2')).to_be_visible()
    assert page.evaluate("typeof simArt === 'undefined'"), 'A guide lookup started the sprite renderer'
    page.goto(URL + "#search/all")
    page.get_by_role("link", name="Character index", exact=True).click()
    if page.locator('[data-change="indexModel"]').input_value() != "all":
        problems += 1
        print("Browsing all characters kept a shell filter from an earlier search")
    # Keep the list, route and return focus separate. Saved is a bookmark; Raised tracks completed adults.
    index_context = browser.new_context(viewport={"width": 382, "height": 580})
    index_page = index_context.new_page()
    index_page.goto(URL + "#characters/pink")
    index_page.fill('[data-input="query"]', "tchi")
    index_page.click(".index-filters summary")
    index_page.select_option('[data-change="indexField"]', "land")
    index_page.select_option('[data-change="indexStage"]', "Adult")
    index_page.select_option('[data-my-change="raisedFilter"]', "todo")
    index_page.get_by_role("button", name="Next", exact=True).press("Enter")
    list_url = URL + "#characters/pink?q=tchi&field=land&stage=Adult&raised=todo&page=2"
    if index_page.url != list_url:
        problems += 1
        print("Filtered index address lost a filter or page:", index_page.url)
    first = index_page.locator(".character-card").first
    first_id = first.get_attribute("data-id")
    index_page.reload()
    if first.get_attribute("data-id") != first_id or index_page.input_value('[data-input="query"]') != "tchi":
        problems += 1
        print("Reload did not restore the filtered character page")
    first.press("Enter")
    index_page.click('dialog [data-action="save"]')
    index_page.click('dialog [data-action="show-route"]')
    index_page.go_back()
    index_page.wait_for_url(list_url)
    if not first.evaluate("card => card === document.activeElement") or first.get_attribute("data-id") != first_id:
        problems += 1
        print("Back from the growth chart did not restore focus to the chosen index card")
    index_page.click('[data-action="only-saved"]')
    if index_page.locator(".character-card").count() != 1 or "saved=1&raised=todo" not in index_page.url:
        problems += 1
        print("Saved and not-raised index filters did not remain independent")
    first.press("Enter")
    index_page.click('dialog [data-action="my-raised"]')
    index_page.locator("dialog .close").press("Enter")
    index_page.wait_for_function("!document.querySelector('dialog[open]') && location.hash.includes('saved=1')")
    if index_page.locator(".character-card").count() or not index_page.locator('[data-input="query"]').evaluate("input => input === document.activeElement"):
        problems += 1
        print("Closing a removed card did not return focus to the empty filtered index")
    index_page.select_option('[data-my-change="raisedFilter"]', "done")
    index_page.reload()
    if first.get_attribute("data-id") != first_id or index_page.locator('[data-action="only-saved"]').get_attribute("aria-pressed") != "true":
        problems += 1
        print("Saved and raised filters or collection membership changed on reload")
    index_context.close()
    # The footer's own link opens the credits sheet. (The sheets above are opened by calling the site's functions.)
    page.goto(URL + "#growth")
    page.locator('[data-action="sources"]').first.click()
    page.wait_for_timeout(350)
    if page.evaluate("document.querySelector('dialog[open] .sheet-top h2')?.textContent || ''") != "Sources & credits":
        problems += 1
        print("The footer's Sources & credits link did not open the credits sheet")
    page.evaluate("closeSheet()")
    page.goto(URL + "#growth")
    page.wait_for_timeout(300)
    page.evaluate("openGame('mystery')")
    page.wait_for_timeout(400)
    page.fill("#arc-guess", "meowchi")
    page.wait_for_timeout(300)
    expect_text("Mystery Tama meowchi", page.inner_text("#arc-suggest"), "Meowtchi")
    # Games can reveal their first Bandai picture after the sheet was opened.
    page.evaluate("openGame('egg')")
    for _ in range(3):
        page.click(".egg-button")
    if page.locator(".sheet-credit").count() != 1:
        problems += 1
        print("The hatched egg should have one picture credit")
    page.click('[data-action="arc-egg-new"]')
    if page.locator(".sheet-credit").count():
        problems += 1
        print("The unopened egg should have no character picture credit")
    page.evaluate("openGame('you');youPick('tama');youPick('2');youPick('0')")
    expect_text("Fluffy Young perfect care", page.inner_text(".quiz-route"), "Perfect care")
    page.evaluate("openGame('you');youPick('tama');youPick('3');youPick('2')")
    expect_text("Tamagotchi Planet disputed care tier", page.inner_text(".quiz-route"), "disagree")
    expect_text("Silhouette quiz disputed route", page.evaluate("routeLine({kind:'Adult',field:'tama',branch:3,tier:2})"), "disputed")
    page.evaluate("openGame('flags', 2)")
    if page.locator('.flags .route-tabs .active').get_attribute('data-set') != '2':
        problems += 1
        print("Flags did not open on the study set")
    page.evaluate("openGame('ufo', 13)")
    page.click('[data-action="arc-ufo-start"]')
    if page.evaluate('ufoGame.run') != 13:
        problems += 1
        print("3 UFOs did not keep the study run")
    page.evaluate("stopTimers();closeSheet()")
    # Every eligible Young belongs in the same stage of the shell-secret route.
    secrets = page.evaluate("""ATLAS.specials.map(s => ({
        model: MODELS.find(m => m.name === s.model).id, field: s.field,
        portraits: s.branches.map(id => ATLAS.names[id].img)
    }))""")
    for secret in secrets:
        open_chart(page, secret["model"], secret["field"] + "/0/guided")
        page.click(".shell-secret .secret-name")
        portraits = page.locator("dialog .growth-strip > li:nth-child(3) img").evaluate_all(
            "imgs => imgs.map(img => img.getAttribute('src'))")
        if sorted(portraits) != sorted(secret["portraits"]):
            problems += 1
            print("Shell-secret route has the wrong Young portraits:", secret["model"], portraits)
        page.click("dialog .close")
        # Closing a character opened on Growth takes its history entry away with history.back() (PR #109), which lands
        # a moment later. Opening the next chart before it lands sent the guide back to this chart, and the wait for the
        # next shell timed out (every local run on December 12, 2026). Wait for it first.
        page.wait_for_function("!history.state || !history.state.sheetDetail")
    # Neon's device tracker must not borrow the practice simulator's later adult goals.
    open_chart(page, "neon", "cosmic/0/guided")
    page.goto(URL + "#tama")
    for _ in range(5):
        page.get_by_role("button", name="Galaxy level up").click()
    expect_text("Neon tracker", page.inner_text(".planet-next"), "Check the next goal under Galaxy Lv.")
    page.click('[data-action="jr-levels"]')
    ladder = page.inner_text(".levels")
    for phrase in ("Raise your first Kid", "Raise your first Young", "Raise your first adult",
                   "Galaxy Levels 4–9", "eight released Tamas and eight outside toys"):
        expect_text("Neon level sheet", ladder, phrase)
    if "Raise your second adult" in ladder or not page.locator('.levels a[href*="/neon-planets/galaxy-level/"]').count():
        problems += 1
        print("Neon level sheet has an original-shell goal or is missing its source")
    page.click('dialog .shell-chip[data-model="orange"]')
    expect_text("Orange level sheet", page.inner_text(".levels"), "Start another new generation")
    expect(page.locator('.level-ladder > li.done')).to_have_count(0)
    page.click('dialog .shell-chip[data-model="pink"]')
    expect_text("Pink level sheet", page.inner_text(".levels"), "Raise your second adult")
    page.click("dialog .close")
    # Shell records stay separate. A backup made before shell tracking asks where its progress belongs.
    worlds = browser.new_context(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
    pink, blue = worlds.new_page(), worlds.new_page()
    for tab, shell in [(pink, 'pink'), (blue, 'blue')]:
        tab.goto(URL + '#tama')
        tab.click('.planet-panel .shell-chip[data-model="%s"]' % shell)
    up = blue.get_by_role('button', name="Planet level up")
    up.click()
    expect(up).to_be_focused()
    pink.get_by_role('button', name="Planet level up").click()
    up.click()
    blue.click('[data-action="jr-missions"]')
    blue.check('[data-jr-mission="sleep"]')
    blue.click('dialog .close')
    expect(blue.locator('[data-action="jr-missions"]')).to_be_focused()

    def restore_worlds(data):
        blue.locator('.tama-data summary').click()
        payload = json.dumps({'app': 'tama-atlas', 'version': 1, 'data': data}).encode()
        blue.locator('[data-my-file]').set_input_files({'name': 'progress.json', 'mimeType': 'application/json', 'buffer': payload})
        blue.click('[data-action="my-restore-yes"]')
        blue.wait_for_load_state()

    older = {'paradise-planet-v1': json.dumps({'level': 4, 'missions': {'field-1': True}})}
    restore_worlds(older)
    earlier_shell = blue.locator('[data-jr-assign-model]')
    expect(earlier_shell).to_have_value('')
    expect(blue.locator('[data-action="jr-assign"]')).to_be_disabled()
    expect(blue.locator('.planet-panel .planet-shell')).to_contain_text('Blue Water')
    expect(blue.locator('.planet-panel output')).to_have_text('2')
    earlier_shell.select_option('blue')
    blue.click('[data-action="jr-assign"]')
    expect(blue.locator('[data-action="jr-levels"]')).to_be_focused()
    expect(blue.locator('.planet-panel output')).to_have_text('4')
    expect(blue.locator('[data-action="jr-missions"]')).to_contain_text('2 / 22')
    blue.click('[data-action="jr-missions"]')
    expect(blue.locator('[data-jr-mission="field-1"]')).to_be_checked()
    expect(blue.locator('[data-jr-mission="sleep"]')).to_be_checked()
    blue.click('dialog .close')
    restore_worlds(older)
    # Two older devices can have identical totals. A second explicitly restored file can belong to another shell.
    expect(earlier_shell).to_have_value('')
    earlier_shell.select_option('white')
    # Interrupted destination writes leave a recoverable source with the chosen shell.
    blue.evaluate("""() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'paradise-planets-v2') throw new Error('Test storage failure');
        return write.call(this, key, value);
      };
    }""")
    blue.click('[data-action="jr-assign"]')
    expect(blue.get_by_role('button', name='Finish saving')).to_be_focused()
    blue.reload()
    expect(blue.locator('.planet-panel .note')).to_contain_text('White Glacier')
    blue.get_by_role('button', name='Finish saving').click()
    # The shell that received the earlier progress is the one shown.
    expect(blue.locator('.planet-panel .planet-shell')).to_contain_text('White Glacier')
    expect(blue.locator('.planet-panel output')).to_have_text('4')
    expect(blue.locator('[data-action="jr-missions"]')).to_contain_text('1 / 22')
    pink.reload()
    expect(pink.locator('.planet-panel .planet-shell')).to_contain_text('Pink Land')
    expect(pink.locator('.planet-panel output')).to_have_text('1')
    expect(pink.locator('[data-action="jr-missions"]')).to_contain_text('0 / 22')
    # A modern backup replaces its whole shell map. Backup keys not present keep their previous values.
    restore_worlds(older)
    restore_worlds({'paradise-planets-v2': json.dumps({'neon': {'level': 3, 'missions': {}}})})
    expect(earlier_shell).to_have_value('')
    blue.click('.planet-panel .shell-chip[data-model="blue"]')
    expect(blue.locator('.planet-panel output')).to_have_text('0')
    blue.click('.planet-panel .shell-chip[data-model="neon"]')
    expect(blue.locator('.planet-panel output')).to_have_text('3')
    expect(blue.locator('.planet-panel .planet-shell')).to_contain_text('Neon Planets')
    worlds.close()
    # A one-time claim can be retried locally after a storage failure. No section should be left half-restored.
    sender = browser.new_page(viewport={"width": 382, "height": 580}, service_workers="block")
    receiver = browser.new_page(viewport={"width": 382, "height": 580}, service_workers="block")
    for tab in [sender, receiver]:
        tab.goto(URL + '#tama')
        tab.locator('.tama-data summary').click()
    pad_sim = """size => localStorage.setItem('paradise-sim-v1', '{"shells":{}}'.padEnd(size, ' '))"""
    sender.evaluate(pad_sim, 100000)
    sender.evaluate("""() => {
      localStorage.setItem('paradise-raised-v1', '["pochitchi"]');
      localStorage.setItem('paradise-travel-v1', '[]');
    }""")
    for receipt in [{}, {'code': 'INVALID1', 'expires': '2099-01-01T00:00:00Z'},
                    {'code': '4KQ7M2XP', 'expires': 'invalid'}, {'code': '4KQ7M2XP', 'expires': '2001-01-01T00:00:00Z'}]:
        sender.route("**/api/sync", lambda route: route.fulfill(status=200, content_type="application/json", body=json.dumps(receipt)))
        sender.click('[data-action="my-sync-send"]')
        expect(sender.locator('#backup-message')).to_contain_text("did not return a usable transfer code")
        expect(sender.locator('.sync-code')).to_have_count(0)
        sender.unroute("**/api/sync")
    sender.click('[data-action="my-sync-send"]')
    code = sender.inner_text('.sync-code')
    receiver.evaluate("""() => {
      localStorage.setItem('paradise-raised-v1', '["milktchi","mametchi"]');
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'paradise-sim-v1') {
          Storage.prototype.setItem = write;
          throw Error('Simulated storage failure');
        }
        return write.call(this, key, value);
      };
    }""")
    receiver.fill('#sync-code', code)
    receiver.get_by_role('button', name='Receive', exact=True).click()
    receiver.get_by_role('button', name='Restore now').click()
    retry = receiver.get_by_role('button', name='Try restore again')
    expect(retry).to_be_focused()
    if not receiver.evaluate("""localStorage.getItem('paradise-raised-v1') === '["milktchi","mametchi"]' &&
                                localStorage.getItem('paradise-travel-v1') === null"""):
        problems += 1
        print('Failure midway through a restore changed existing progress')
    retry.click()
    receiver.wait_for_load_state()
    if not receiver.evaluate("""localStorage.getItem('paradise-raised-v1') === '["pochitchi"]' &&
                                localStorage.getItem('paradise-sim-v1')?.length === 100000"""):
        problems += 1
        print('Retry lost the claimed code or a maximum-size transfer section')
    # Local files can round-trip a profile larger than the transfer service will accept.
    sender.evaluate(pad_sim, 350000)
    sender.click('[data-action="my-sync-send"]')
    expect(sender.locator('#backup-message')).to_contain_text('Download backup')
    with sender.expect_download() as downloaded:
        sender.click('[data-action="my-backup"]')
    receiver.locator('.tama-data summary').click()
    receiver.locator('[data-my-file]').set_input_files(downloaded.value.path())
    receiver.get_by_role('button', name='Restore now').click()
    receiver.wait_for_load_state()
    if receiver.evaluate("localStorage.getItem('paradise-sim-v1')?.length") != 350000:
        problems += 1
        print('Large saved section disappeared during the downloaded-file round trip')
    # A slower first file must not replace or resurrect the later selection.
    receiver.locator('.tama-data summary').click()
    receiver.evaluate("""() => {
      const read = Blob.prototype.text;
      Blob.prototype.text = async function() {
        const contents = await read.call(this);
        if (this.name === 'first.json') await new Promise(resolve => window.finishFirstRead = resolve);
        return contents;
      };
    }""")
    def choose_backup(name, data):
        receiver.locator('[data-my-file]').set_input_files({
          'name': name, 'mimeType': 'application/json', 'buffer': json.dumps({'app':'tama-atlas','data':data}).encode()})
    choose_backup('first.json', {'paradise-raised-v1': '[]'})
    receiver.wait_for_function("typeof window.finishFirstRead === 'function'")
    choose_backup('second.json', {'paradise-raised-v1': '["mametchi","milktchi"]'})
    expect(receiver.locator('#backup-message')).to_contain_text('2 raised adults')
    receiver.evaluate('finishFirstRead()')
    receiver.get_by_role('button', name='Restore now').click()
    receiver.wait_for_load_state()
    if receiver.evaluate("JSON.parse(localStorage.getItem('paradise-raised-v1'))") != ['mametchi', 'milktchi']:
        problems += 1
        print('A stale file read replaced the selected backup')
    sender.close()
    receiver.close()
    # Forest planners keep separate ingredients and point sources across shells and reloads.
    planner = browser.new_page(viewport={"width": 382, "height": 580}, reduced_motion="reduce")
    planner.goto(URL + '#foods/orange/forest/1')
    planner.click('[data-action="food-add"][data-id="5059"]')
    planner.goto(URL + '#foods/jade/forest/1')
    planner.click('[data-action="food-reading"][data-id="other"]')
    planner.click('[data-action="food-add"][data-id="5059"]')
    planner.click('[data-action="food-add"][data-id="5063"]')
    planner.reload()
    expect_text("Jade saved plan", planner.inner_text('.planner-hint'), "6 points")
    planner.click('[data-action="food-undo"]')
    for model, reading, points in [('orange', 'chart', '1'), ('jade', 'other', '2')]:
        planner.goto(URL + '#foods/' + model + '/forest/1')
        planner.reload()
        expect_text(model + " serving", planner.inner_text('.portion-log'), 'Sesame Leaves × 1')
        if (planner.locator('[data-action="food-reading"][aria-pressed="true"]').get_attribute('data-id') != reading or
                planner.get_by_role('progressbar').get_attribute('aria-valuenow') != points):
            problems += 1
            print(model, "lost its food point source or serving count")
    # Keep the tracked goal when the two Tama Young care charts allow different results.
    planner.goto(URL + '#tama')
    for key, value in [('model', 'neon'), ('field', 'tama'), ('target', 'kuchipatchi'), ('stage', 'young')]:
        planner.select_option('[data-my-change="' + key + '"]', value)
    planner.click('[data-action="my-start"]')
    planner.click('[data-action="my-branch"][data-index="3"]')
    for _ in range(6):
        planner.click('[data-action="my-inc"][data-key="mistakes"]')
    planner.reload()
    results = planner.locator('.predicted-result').all_inner_texts()
    if (planner.locator('.tama-goal.lost').count() or len(results) != 2 or
            'Pochitchi' not in results[0] or 'Kuchipatchi' not in results[1]):
        problems += 1
        print("The reloaded Tama Young tracker lost its possible outcomes:", results)
    planner.get_by_text('Compare care charts', exact=True).click()
    expect_text("care sources", planner.inner_text('.tama-panel details[open]'), "Gamerch")
    planner.click('[data-action="my-advance"]')
    planner.click('[data-action="my-result"][data-id="kuchipatchi"]')
    planner.reload()
    expect_text("recorded evolution", planner.inner_text('.tama-now'), "Kuchipatchi")
    # The exported picture must identify the shell where this adult was recorded. The card has its own page; the
    # Fun zone address it had as a game still leads there.
    planner.goto(URL + '#fun/mycard')
    expect(planner).to_have_url(URL + '#card')
    card = planner.locator('.card-page .card-img')
    expect(card).to_be_visible()
    alt = card.get_attribute('alt')
    for phrase in ('Kuchipatchi', 'Neon Planets', 'Tamagotchi Planet'):
        expect_text('collector card', alt, phrase)
    expect(planner.locator('.card-page .card-credit')).to_have_text('Tamagotchi pictures © BANDAI')
    # Its level box is for the same shell as the picture's level, and changes that shell's saved level.
    expect_text('collector card level', planner.inner_text('#card-level'), 'Galaxy level')
    expect_text('collector card level', planner.inner_text('#card-level'), 'Neon Planets')
    planner.click('#card-level [data-action="card-level"][data-step="1"]')
    expect(planner.locator('#card-level .card-num b')).to_have_text('1')
    if planner.evaluate("planetProgress('neon').level") != 1:
        problems += 1
        print("The card's level box did not raise Neon's saved Galaxy level")
    expect(planner.locator('#card-level [data-action="card-level"][data-step="1"]')).to_be_focused()
    expect(planner.locator('.card-page .card-img')).to_have_attribute('alt', re.compile('Galaxy level 1'))
    with planner.expect_download() as downloaded:
        planner.locator('.card-save').click()
    with open(downloaded.value.path(), 'rb') as png:
        header = png.read(24)
    if (header[:8] != bytes.fromhex('89504e470d0a1a0a') or
            (int.from_bytes(header[16:20], 'big'), int.from_bytes(header[20:24], 'big')) != (1080, 1350)):
        problems += 1
        print("Collector card did not download a full-size PNG")
    planner.close()
    # Track a Blue Water goal from a browser that last viewed Pink Land.
    open_chart(page, "pink", "land/0/guided")
    page.goto(URL + "#tama")
    page.select_option('[data-my-change="model"]', 'blue')
    page.select_option('[data-my-change="target"]', 'irukatchi')
    page.select_option('[data-my-change="stage"]', 'kid')
    page.click('[data-action="my-start"]')
    page.click('.tama-links a')
    if not page.url.endswith('#foods/blue/water/0/irukatchi'):
        problems += 1
        print('Tracker food link lost its shell, branch or adult:', page.url)
    expect_text("tracked food target", page.inner_text(".food-target-route"), "Irukatchi")
    mismatched = page.locator(".food-families .branch").evaluate_all("""buttons => buttons.flatMap(button => {
      const index = Number(button.dataset.index);
      const young = ATLAS.fields.water.branches[index].id;
      const family = familyAt('water', index);
      const portrait = button.querySelector('.branch-portrait > img')?.getAttribute('src');
      const cell = button.querySelector('.branch-cell-badge img')?.getAttribute('src');
      return portrait === ATLAS.names[young].img && (family ? cell === 'art/foods/' + family.icon + '.png' : !cell) ? [] : [young];
    })""")
    if page.locator(".food-families .branch").count() != 4 or mismatched:
        problems += 1
        print("Food choices have missing or incorrect Young and cell pictures:", mismatched)
    # Browsing ingredients in another habitat must retain the original feeding goal.
    tabs = page.get_by_role('navigation', name='Feeding tools')
    tabs.get_by_role('link', name='Find food').click()
    page.click('[data-action="source-area"][data-id="all"]')
    page.click('[data-action="source-method"][data-id="shop"]')
    food_search = page.locator('[data-input="source-query"]')
    query = 'Shrimp & rice / 海?'
    food_search.fill(query)
    page.reload()
    if (food_search.input_value() != query or
            page.locator('[data-action="source-method"].active').get_attribute('data-id') != 'shop' or
            page.locator('[data-action="source-area"].active').get_attribute('data-id') != 'all'):
        problems += 1
        print("Reloading the finder lost the search, area or source")
    tabs.get_by_role('link', name='Food cells').press('Enter')
    # Wait for the destination tab. The labelled portrait link belongs to the outgoing view.
    expect(tabs.get_by_role('link', name='Food cells', exact=True)).to_be_focused()
    if page.locator('[data-change="foodTarget"]').input_value() != 'irukatchi':
        problems += 1
        print("Returning from the finder lost the selected adult")
    page.go_back()
    if food_search.input_value() != query:
        problems += 1
        print("Browser Back lost the food search")
    page.goto(URL + '#find-food/blue/water/shop?plan=forest%2F0%2Firukatchi')
    if food_search.input_value() or tabs.get_by_role('link', name='Food cells').get_attribute('href') != '#foods/blue/water/0':
        problems += 1
        print("An incompatible plan or previous query leaked into a fresh finder link")
    # An environment picture should open that exact shell's chart from either layout.
    page.goto(URL + "#compare")
    page.click('[data-action="compare-layout"][data-id="all"]')
    expected = page.evaluate("""MODELS.flatMap(m => m.fields.map(f => '#growth/' + m.id + '/' + f + '/0/guided')).sort()""")
    for width in (320, 951):
        page.set_viewport_size({"width": width, "height": 585})
        chart_links = page.locator(".mobile-coverage:visible a, .desktop-coverage:visible a")
        actual = chart_links.evaluate_all("links => links.map(a => a.hash).sort()")
        if actual != expected:
            problems += 1
            print("Comparison has incorrect chart links at", width)
        if width == 951:
            wrong_order = chart_links.evaluate_all("""links => links.filter(link => {
              const [, model, field] = link.hash.split('/');
              return link.textContent.trim() !== String(modelsById[model].fields.indexOf(field) + 1);
            }).map(link => link.hash)""")
            if wrong_order:
                problems += 1
                print("Comparison pictures have the wrong unlock number:", wrong_order)
    page.click('.desktop-coverage a[href="#growth/neon/newtama/0/guided"]')
    if page.locator(".field-tab.active").get_attribute("data-id") != "newtama":
        problems += 1
        print("Comparison did not open the selected planet")

    check_tracker_timing(browser)
    check_lab_code_routes(browser)
    check_sticker_album(browser)
    check_special_snacks(browser)
    check_planets_per_shell(browser)
    check_sheet_close_after_address(browser)
    check_growth_back(browser)
    check_growth_close_then_address(browser)
    check_model_picker_simple(browser)
    check_simpler_guide(browser)
    check_sim_picker_simple(browser)
    check_play_return(browser)
    check_tama_card(browser)

    # The picker names the saved field for each started shell. Just visiting a title screen doesn't start a save.
    page.evaluate("""async () => {
      await simHub.load();
      const purple = TSIM.start('purple');
      purple.boot = 2;
      purple.fields.push('water');
      purple.field = 'water';
      purple.planet.level = 4;
      TSIM.newEgg(purple);
      TSIM.start('blue');
      TSIM.start('white').boot = 1;
      TSIM.save();
    }""")
    page.goto(URL + "#fun/sim")
    picker = page.locator(".sim-grid")
    purple = picker.locator('[data-game="sim-purple"]')
    if (picker.locator(".sim-tile").count() != 8 or "Lv. 4 · Egg · Water" not in purple.inner_text()
            or "Continue Egg Bang" not in picker.locator('[data-game="sim-white"]').inner_text()
            or page.evaluate("simHub.stat('sim')") != "2 of 8 started"):
        problems += 1
        print("Picker lost a saved habitat, an unfinished Egg Bang or the started-shell count")
    page.locator(".sim-edition").click()
    page.locator('.ts[data-game="sim-purple"] canvas').wait_for()
    if page.evaluate("tamaSim.debug.S.field") != "water":
        problems += 1
        print("The glitter edition did not open the existing Purple Sky save")

    context.close()

    # Offline use. The service worker must install, save every file it lists and take over the page; then, with the
    # network off, the guide, the Fun zone and the simulators (fetched only when one is opened) must still open,
    # with their pictures. On December 10, 2026 a merge left sw.js unreadable for hours and no check noticed.
    offline = browser.new_context(viewport={"width": 390, "height": 844})
    page = offline.new_page()
    script_errors = []
    page.on("pageerror", lambda e: script_errors.append(str(e)[:200]))
    page.route("**/cache-seed", lambda route: route.fulfill(content_type="text/html", body="test"))
    page.goto(URL + "cache-seed")
    page.evaluate("Promise.all([caches.open('other-application'), caches.open('tama-atlas-000000000000')])")
    page.goto(URL)
    saved = page.evaluate("""async () => {
      if (!('serviceWorker' in navigator)) return 'this browser has no service workers';
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((done) => setTimeout(() => done(null), 20000))]);
      if (!reg) return 'the service worker was not installed within 20 seconds (can sw.js be read?)';
      const text = await fetch('sw.js', { cache: 'no-store' }).then((r) => r.text());
      const list = (name) => JSON.parse(new RegExp('^const ' + name + '=(.*);$', 'm').exec(text)[1]);
      const version = list('VERSION'), want = list('SHELL').length + list('ART').length;
      for (let tries = 0; tries < 300; tries++) {
        const names = await caches.keys();
        const count = names.includes(version) ? (await (await caches.open(version)).keys()).length : 0;
        if (count >= want && navigator.serviceWorker.controller) return { names, count, want };
        await new Promise((done) => setTimeout(done, 100));
      }
      return 'the offline copy was not complete after 30 seconds';
    }""")
    if not isinstance(saved, dict) or len(saved["names"]) != 2 or "other-application" not in saved["names"] or "tama-atlas-000000000000" in saved["names"]:
        problems += 1
        print("offline: the service worker did not save the guide:", saved)
    else:
        offline.set_offline(True)
        missing_failed = page.evaluate("""() => fetch('unavailable-script.js').then(() => false, () => true)""")
        if not missing_failed:
            problems += 1
            print("offline: missing script received a substitute response")
        page.reload()
        page.wait_for_timeout(700)
        seen = page.evaluate("""() => ({ hero: document.querySelectorAll('.hero').length, cards: document.querySelectorAll('.home-shortcuts > *').length,
          fields: document.querySelectorAll('.field-tab').length, pictures: document.querySelectorAll('img').length,
          broken: [...document.querySelectorAll('img')].filter((img) => img.complete && img.naturalWidth === 0 && img.offsetParent !== null).map((img) => img.getAttribute('src')) })""")
        if not seen["hero"] or seen["cards"] != 2 or seen["fields"] < 3 or seen["pictures"] < 20 or seen["broken"]:
            problems += 1
            print("offline: the homepage did not open whole from the saved copy:", seen)
        page.goto(URL + "#fun")
        page.wait_for_timeout(500)
        games = page.locator(".arc-tile").count()
        simulators = page.evaluate("simHub.load().then(() => typeof TSIM !== 'undefined' ? 'ok' : 'no simulator', (err) => 'failed: ' + err)")
        if games < 10 or simulators != "ok":
            problems += 1
            print("offline: the Fun zone or the simulators did not open from the saved copy:", games, simulators)
        if script_errors:
            problems += 1
            print("offline: script errors", script_errors[:3])
        offline.set_offline(False)
    offline.close()
    browser.close()
print("problems:", problems)
sys.exit(1 if problems else 0)
