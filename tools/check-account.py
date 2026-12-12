#!/usr/bin/env python3
"""Accounts, in a real browser. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-account.py [port]

Several browser profiles stand in for several devices. The check creates an account on one, signs in on
the others, and follows saved progress from device to device; then walks the rest: which progress to keep
when both sides have some (and that nothing at all is exchanged before the choice is made), a page left
alone picking up newer progress by itself, a device that is picked up again not saving its old state over
what another device did, signing out, a forgotten password (the test copy keeps the email instead of
sending it), signing in again after being signed out from elsewhere, a browser that lost its storage but
kept its sign-in, changing the password, and deleting the account. It ends with the real simulator on a
"phone" and a "tablet" that share a second account.

Time matters in most of this (a timer that fires after 15 seconds, a page left alone for a minute), so some
devices get a clock the check can move forward. A change written straight to storage only counts as the
visitor's if the visitor is there: use(page) stands for that.

node tools/check-account.mjs checks the server's rules; this one checks the screens and the syncing.
Ends with "problems: 0" when all is well. About a minute and a half.
"""
import hashlib, json, sys, time, unicodedata, urllib.request
from playwright.sync_api import sync_playwright

PORT = sys.argv[1] if len(sys.argv) > 1 else "8766"
URL = "http://localhost:%s/" % PORT
EMAIL = "tester%d@example.com" % int(time.time())
PASS1, PASS2, PASS3 = "correct horse battery", "second staple pass", "third time lucky!"
WRONG = "ｗrong pässword ①"  # full-width and accented letters: typed differently on different keyboards, stretched the same

def stretched(password, email=EMAIL):
    """What the browser must send for a password: the recipe every existing account depends on."""
    text = unicodedata.normalize("NFKC", password).encode()
    return hashlib.pbkdf2_hmac("sha256", text, ("tama-atlas-account-v1:" + email).encode(), 600000).hex()

problems = 0
checks = 0
def check(name, ok, detail=""):
    global problems, checks
    checks += 1
    if not ok:
        problems += 1
        print("PROBLEM", name, detail)

urllib.request.urlopen(URL + "__test/reset").read()  # start from an empty test database (the test copy only)

with sync_playwright() as p:
    browser = p.chromium.launch()
    errors = []
    sent = []  # every account request the pages send: (path, body)
    asked = []  # every time a page asks the server who is signed in: the device's name

    def watch(page, name):
        page.on("pageerror", lambda e: errors.append(name + " script error " + str(e)[:300]))
        page.on("request", lambda q: sent.append((q.url.split("/api/account")[-1], q.post_data or "")) if "/api/account/" in q.url and q.method == "POST" else None)
        page.on("request", lambda q: asked.append(name) if q.url.endswith("/api/account/me") else None)

    def device(name, theme="light", clock=False, bare=False):
        """A new browser profile on the My Tama page. clock: its time can be moved forward. bare: nothing stored at all."""
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        if not bare:
            ctx.add_init_script("try{ if(!localStorage.getItem('paradise-theme')) localStorage.setItem('paradise-theme','%s') }catch(e){}" % theme)
        page = ctx.new_page()
        if clock:
            page.clock.install()
        watch(page, name)
        page.goto(URL + "#tama")
        page.wait_for_function("typeof account !== 'undefined'", timeout=15000)
        page.wait_for_timeout(300)
        return page

    # What the account holds right now, asked from a signed-in page without sending anything.
    held = lambda page: ev(page, "fetch('/api/account/sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({rev: 0, entries: {}})}).then((r) => r.json()).then((d) => Object.fromEntries(Object.entries(d.entries || {}).map(([k, e]) => [k, e.v])))")

    def waits(page, js, timeout=20000):
        """True once the page says so. False if it never does, so that the check reports it and carries on."""
        try:
            page.wait_for_function(js, timeout=timeout)
            return True
        except Exception:
            return False

    def ev(page, js):
        """Run a line in the page. If the page is just starting again, wait for it and try once more."""
        for attempt in range(4):
            try:
                return page.evaluate(js)
            except Exception as e:
                if "context was destroyed" not in str(e) or attempt == 3:
                    raise
                page.wait_for_function("typeof account !== 'undefined'", timeout=15000)

    LIVE = " && typeof account !== 'undefined' && account.signedIn()"
    get = lambda page, key: ev(page, "localStorage.getItem(%s)" % json.dumps(key))
    put = lambda page, key, value: ev(page, "localStorage.setItem(%s, %s)" % (json.dumps(key), json.dumps(value)))
    def settled(page, clean=False):
        """Wait until the page's exchange with the server is over (and, if asked, nothing is left to send)."""
        page.wait_for_timeout(150)
        ok = waits(page, "typeof account !== 'undefined' && !account.debug.busy" + (" && account.debug.dirty.size === 0" if clean else ""), 10000)
        page.wait_for_timeout(250)
        return ok

    def sync(page):
        ev(page, "void account.debug.sync()")  # not awaited: the page may start again
        settled(page)

    def says(page, words, timeout=20000):
        """Wait for the message under the form to contain these words. The password is stretched first, which takes a moment."""
        return waits(page, "(document.querySelector('#acct-msg') || {textContent: ''}).textContent.includes(%s)" % json.dumps(words), timeout)
    hide = lambda page: page.evaluate("Object.defineProperty(document, 'hidden', {get: () => true, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))")
    show = lambda page: page.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")

    def use(page):
        """The visitor does something on the page. The page catches up with the account first; from then on,
        and for a minute after each tap, what changes on it counts as new."""
        for _ in range(4):
            page.mouse.click(10, 400)
            if waits(page, "typeof account !== 'undefined' && account.debug.awake", 3000):
                page.wait_for_timeout(300)
                if waits(page, "typeof account !== 'undefined' && account.debug.awake", 1000):
                    return
        raise Exception("the page never counted as in use")

    def arrive(page, key, value):
        """Bring a device up to date, whichever way the page does it: by itself, or through the bar."""
        js = "localStorage.getItem(%s) === %s" % (json.dumps(key), json.dumps(value)) + LIVE
        page.evaluate("void account.debug.sync()")
        if waits(page, js, 2500):
            return True
        if page.locator("#acct-banner:not([hidden]) [data-action='acct-load']").count():
            page.locator("#acct-banner [data-action='acct-load']").click()
        return waits(page, js, 12000)
    msg = lambda page: page.locator("#acct-msg").inner_text() if page.locator("#acct-msg").count() else ""

    def open_account(page, view=None):
        page.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
        page.locator('footer [data-action="acct-open"]').click()
        if view:
            page.locator('[data-action="acct-view"][data-view="%s"]' % view).first.click()

    def sign_in(page, password, email=EMAIL):
        open_account(page, "login")
        page.fill("#acct-email", email)
        page.fill("#acct-pass", password)
        page.locator('form[data-acct="login"] button[type=submit]').click()

    # ---- device A has progress and creates the account
    A = device("A", clock=True)
    put(A, "paradise-arcade-v1", '{"best":{"blast":1234}}')
    put(A, "paradise-quiz-best-v1", "7")
    A.reload(); A.wait_for_timeout(400)
    check("My Tama invites an account", "free account" in A.locator("[data-acct-line]").first.inner_text())
    open_account(A, "signup")
    A.fill("#acct-email", "not an email"); A.fill("#acct-pass", PASS1)
    A.locator('form[data-acct="signup"] button[type=submit]').click(); A.wait_for_timeout(200)
    check("a bad email is caught", "email address" in msg(A), msg(A))
    A.fill("#acct-email", EMAIL); A.fill("#acct-pass", "short")
    A.locator('form[data-acct="signup"] button[type=submit]').click(); A.wait_for_timeout(200)
    check("a short password is caught", "8 characters" in msg(A), msg(A))
    A.fill("#acct-pass", PASS1)
    A.locator('form[data-acct="signup"] button[type=submit]').click(); A.wait_for_timeout(200)
    check("a new password has to be typed twice", "second time" in msg(A), msg(A))
    hint = lambda: A.locator("#acct-pass2-hint").inner_text()
    A.fill("#acct-pass2", PASS1[:-1])
    check("…and the line under the second box keeps quiet while it is still being typed", hint() == "", hint())
    A.fill("#acct-pass2", PASS1[:-1] + "x")
    check("…says at once when the two do not match", "do not match" in hint() and A.get_attribute("#acct-pass2", "aria-invalid") == "true", hint())
    A.locator('form[data-acct="signup"] button[type=submit]').click(); A.wait_for_timeout(200)
    check("…and a slip of the finger is caught before anything is sent", "not the same" in msg(A) and not any(path == "/signup" for path, _ in sent), msg(A))
    A.fill("#acct-pass2", PASS1)
    check("…and says when they match", "They match" in hint() and A.get_attribute("#acct-pass2", "aria-invalid") == "false", hint())
    A.locator('form[data-acct="signup"] button[type=submit]').click(); A.wait_for_timeout(200)
    check("the age box is required", "age" in msg(A), msg(A))
    A.locator('[data-action="acct-show"]').first.click()
    check("Show reveals the password, in both boxes at once", A.get_attribute("#acct-pass", "type") == "text" and A.get_attribute("#acct-pass2", "type") == "text" and A.locator('[data-action="acct-show"][aria-pressed="true"]').count() == 2)
    A.check("#acct-age")
    A.locator('form[data-acct="signup"] button[type=submit]').click()
    A.wait_for_selector(".acct-who", timeout=20000)
    check("signed in after creating the account", EMAIL in A.locator(".acct-who").inner_text())
    check("first save went up", A.evaluate("account.debug.meta.rev") == 1 and A.evaluate("account.debug.dirty.size") == 0)
    check("My Tama says where progress is saved", "in your account" in A.locator(".tama-privacy").first.inner_text() and EMAIL in A.locator("[data-acct-line]").first.inner_text())
    cookies = A.context.cookies()
    session = [c for c in cookies if c["name"] == "ta_s"]
    check("the sign-in cookie cannot be read by scripts", len(session) == 1 and session[0]["httpOnly"] and session[0]["secure"] and session[0]["sameSite"] == "Lax")
    check("no password is kept in the browser's storage", PASS1 not in A.evaluate("JSON.stringify(Object.entries(localStorage))"))
    signup = [json.loads(b) for path, b in sent if path == "/signup"]
    check("the password is stretched by the fixed recipe before it is sent (a change here locks every account out)", len(signup) == 1 and signup[0].get("key") == stretched(PASS1), json.dumps(signup)[:200])
    check("the password itself is never sent", not any(PASS1 in b for _, b in sent))

    # ---- device B is empty and signs in: the account's progress arrives
    B = device("B", theme="dark")
    sign_in(B, WRONG)
    check("a wrong password is refused", says(B, "do not match"), msg(B))
    login = [json.loads(b) for path, b in sent if path == "/login"]
    check("letters typed in another form (full-width, accents) are stretched the same way", len(login) == 1 and login[0].get("key") == stretched(WRONG), json.dumps(login)[:200])
    B.fill("#acct-pass", PASS1)
    B.locator('form[data-acct="login"] button[type=submit]').click()
    B.wait_for_function("localStorage.getItem('paradise-arcade-v1') !== null", timeout=20000)
    B.wait_for_function("typeof account !== 'undefined' && account.signedIn()", timeout=15000)
    check("progress arrives on the second device", get(B, "paradise-arcade-v1") == '{"best":{"blast":1234}}' and get(B, "paradise-quiz-best-v1") == "7")
    check("the theme stays the device's own", get(B, "paradise-theme") == "dark" and get(A, "paradise-theme") == "light")

    # ---- simultaneous edits to the same saved part are kept for the visitor to choose
    A.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    CONFLICT = "paradise-history-v1"
    use(A); use(B)
    put(A, CONFLICT, "shared starting version")
    sync(A)
    check("the second device receives the version both edits will start from", arrive(B, CONFLICT, "shared starting version"))
    use(A); use(B)
    put(B, CONFLICT, "tablet version")
    sync(B)
    put(A, CONFLICT, "phone version")
    sync(A)
    check("both same-part edits are offered for a choice", A.locator("#acct-banner").is_visible() and "Two devices changed" in A.locator("#acct-banner").inner_text())
    A.clock.fast_forward(61000)
    sync(A)
    check("an idle page asks the visitor instead of choosing a version automatically", A.locator("#acct-banner").is_visible() and A.locator('[data-action="acct-conflict-review"]').is_visible())
    A.evaluate("document.querySelector('#acct-banner [data-action=acct-conflict-review]').click()")
    versions = A.locator("[data-conflict-key='%s']" % CONFLICT)
    options = versions.locator("option").evaluate_all("(items) => items.map((item) => item.textContent)")
    shown = A.locator("[data-acct-root]").inner_text()
    debug = A.evaluate("({pending: Object.keys(account.debug.pending || {})})")
    check("the conflict sheet presents both saved versions", versions.count() == 1 and len(options) == 2, json.dumps({"options": options, "sheet": shown, "debug": debug})[:800])
    other_index = next((index for index, label in enumerate(options) if not label.startswith("This device")), 0)
    if versions.count() == 1 and len(options) == 2:
        versions.select_option(value=str(other_index))
    A.locator('[data-action="acct-conflict-resolve"]').click()
    selected_loaded = waits(A, "localStorage.getItem(%s) === 'tablet version'" % json.dumps(CONFLICT) + LIVE, 15000)
    check("choosing the account copy loads that version on this device", selected_loaded and held(B).get(CONFLICT) == "tablet version")

    # ---- B makes progress while A is in use too: A is offered it, not handed it
    A.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    use(A)
    use(B)
    put(B, "paradise-quiz-best-v1", "9")
    sync(B)
    sync(A)
    check("newer progress is offered, not forced, on a page that is in use", A.locator("#acct-banner").is_visible() and get(A, "paradise-quiz-best-v1") == "7")
    A.locator('[data-action="acct-load"]').click()
    A.wait_for_function("localStorage.getItem('paradise-quiz-best-v1') === '9'", timeout=15000)
    A.wait_for_function("typeof account !== 'undefined'", timeout=15000)
    settled(A)
    check("loaded, and nothing is sent back as if it were new", A.evaluate("account.debug.dirty.size") == 0 and get(A, "paradise-account-incoming") is None and get(A, "paradise-account-applied") is None)
    use(A)
    put(A, "paradise-arcade-v1", '{"best":{"blast":2000}}')
    sync(A)
    # A page may start again by itself to load progress, but not in a loop: after three times in quick
    # succession the next one is offered instead.
    B.evaluate("sessionStorage.setItem('ta-account-reload', '3:' + Date.now())")
    B.reload()
    B.wait_for_selector("#acct-banner:not([hidden])", timeout=15000)
    check("after three restarts in a row the next one is offered instead", get(B, "paradise-arcade-v1") == '{"best":{"blast":1234}}')
    # Otherwise a freshly opened page that nobody is using takes newer progress by itself.
    B.evaluate("sessionStorage.removeItem('ta-account-reload')")
    B.reload()
    arcade_loaded = waits(B, "localStorage.getItem('paradise-arcade-v1') === '{\"best\":{\"blast\":2000}}'", 15000)
    check("a freshly opened page picks up newer progress by itself", arcade_loaded)
    B.wait_for_function("typeof account !== 'undefined' && account.signedIn()", timeout=15000)

    # ---- a page that is in use is asked; a page left alone for a minute loads newer progress by itself
    use(A)
    use(B)
    put(B, "paradise-planet-v1", "B-planet")
    sync(B)
    sync(A)
    check("while the page is in use, newer progress waits behind a bar", A.locator("#acct-banner").is_visible() and get(A, "paradise-planet-v1") is None)
    A.clock.fast_forward(61000)  # nobody touches A for a minute
    A.evaluate("void account.debug.sync()")
    came = waits(A, "localStorage.getItem('paradise-planet-v1') === 'B-planet'" + LIVE, 12000)
    settled(A)
    check("a page left alone for a minute loads it by itself, so it cannot save over the other device later", came and A.evaluate("account.debug.dirty.size") == 0 and not A.locator("#acct-banner:not([hidden])").count())
    if not came:  # put A where the rest of the check expects it
        A.locator('[data-action="acct-load"]').click()
        A.wait_for_function("localStorage.getItem('paradise-planet-v1') === 'B-planet'" + LIVE, timeout=15000)

    # ---- only a page somebody is using saves. An open simulator writes its game every few seconds by itself,
    # and once more as the page is put aside; none of that may go over what another device did meanwhile.
    SIM = "paradise-sim-v1"
    use(A)
    put(A, SIM, "A plays")
    sync(A)
    hide(A)  # the phone goes into the pocket…
    put(A, SIM, "A plays (saved once more as the page was put aside)")
    arrive(B, SIM, "A plays")  # …and the tablet comes out
    use(B)
    put(B, SIM, "B plays on")
    sync(B)
    show(A)  # back to the phone, its simulator still open
    came = waits(A, "localStorage.getItem('%s') === 'B plays on'" % SIM + LIVE, 12000)
    account_now = held(B)
    check("a device that is picked up again takes what the other device did, and does not save its old game over it", came and account_now.get(SIM) == "B plays on", json.dumps([get(A, SIM), account_now.get(SIM)]))
    use(A)  # the visitor looks at A for a moment…
    A.clock.fast_forward(61000)  # …then it sits on the desk, untouched, its simulator ticking
    put(A, SIM, "A ticking by itself")
    sync(A)
    A.clock.fast_forward(16000)  # the 15-second look
    A.wait_for_timeout(400)
    account_now = held(B)
    check("a page nobody is touching does not save what it writes by itself", account_now.get(SIM) == "B plays on" and A.evaluate("account.debug.dirty.size") == 0, json.dumps(account_now.get(SIM)))
    use(B)
    put(B, SIM, "B plays further")
    sync(B)
    A.clock.fast_forward(5000)
    A.mouse.click(10, 400)  # the visitor comes back to A and taps, before A has heard of that
    came = waits(A, "localStorage.getItem('%s') === 'B plays further'" % SIM + LIVE, 12000)
    account_now = held(B)
    check("the first tap after a while catches up first: the other device's game is loaded, not saved over", came and account_now.get(SIM) == "B plays further", json.dumps([get(A, SIM), account_now.get(SIM)]))
    use(A)
    put(A, SIM, "A plays again")
    sync(A)
    check("…and from then on what the visitor does there is saved as before", held(B).get(SIM) == "A plays again")

    # ---- one device is never asked to choose between its own saves (the owner's report of December 11, 2026: after
    # nearly every tap). The phone is put aside with a change not sent yet, which goes as the page hides; the open
    # simulator saves once more by itself; the phone is picked up again.
    use(A)
    put(A, SIM, "A plays, not sent yet")
    ev(A, "account.debug.scan()")
    hide(A)
    A.wait_for_timeout(600)  # the change sent as the page was put aside arrives
    put(A, SIM, "A plays, saved once more as it was put aside")
    show(A)
    settled(A)
    A.wait_for_timeout(400)
    bar_up = A.locator("#acct-banner:not([hidden])").count() > 0
    check("a device picked up again is not asked about its own two saves", not bar_up and not ev(A, "Object.values(account.debug.pending || {}).some((e) => Array.isArray(e.versions))"),
          A.locator("#acct-banner").inner_text() if bar_up else "")
    check("…and the account holds what it sent as it was put aside", held(B).get(SIM) == "A plays, not sent yet", json.dumps(held(B).get(SIM)))
    use(A)
    put(A, SIM, "A plays on")
    sync(A)
    check("…and what it does next is saved as usual, with nothing to choose", held(B).get(SIM) == "A plays on" and not A.locator("#acct-banner:not([hidden])").count())
    # The same, with the tablet taking the game up in between: the phone sends again what it sent as it was put aside
    # (saved once more since), which the tablet's game already holds. Not news, and nothing to choose: the phone takes
    # up the tablet's game.
    use(A)
    put(A, SIM, "A plays, put aside")
    ev(A, "account.debug.scan()")
    hide(A)
    A.wait_for_timeout(600)
    put(A, SIM, "A plays, put aside, saved once more")
    arrive(B, SIM, "A plays, put aside")
    use(B)
    put(B, SIM, "B plays on from it")
    sync(B)
    show(A)
    came = waits(A, "localStorage.getItem('%s') === 'B plays on from it'" % SIM + LIVE, 12000)
    bar_up = A.locator("#acct-banner:not([hidden])").count() > 0 and "Two devices" in A.locator("#acct-banner").inner_text()
    check("a phone picked up after the tablet played on takes the tablet's game, with nothing to choose", came and not bar_up and held(B).get(SIM) == "B plays on from it",
          json.dumps([get(A, SIM), held(B).get(SIM), bar_up]))

    # ---- a real choice, put off with Later, is not asked again until another version arrives
    LATER = "paradise-planets-v2"
    use(A); use(B)
    put(A, LATER, "shared")
    sync(A)
    arrive(B, LATER, "shared")
    use(A); use(B)
    put(B, LATER, "tablet's")
    sync(B)
    put(A, LATER, "phone's")
    sync(A)
    check("two devices that each changed the same part are asked", A.locator("#acct-banner:not([hidden])").count() == 1 and "Two devices" in A.locator("#acct-banner").inner_text())
    A.locator('#acct-banner [data-action="acct-later"]').click()
    sync(A)
    use(A)
    sync(A)
    check("Later: the same choice is not asked again on every save", not A.locator("#acct-banner:not([hidden])").count())
    open_account(A)
    check("…and waits under Account meanwhile", A.locator('[data-acct-root] [data-action="acct-conflict-review"]').count() == 1)
    A.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    use(B)
    put(B, LATER, "tablet's, newer")
    sync(B)
    sync(A)
    check("…until another version arrives", A.locator("#acct-banner:not([hidden])").count() == 1 and "Two devices" in A.locator("#acct-banner").inner_text())
    A.evaluate("document.querySelector('#acct-banner [data-action=acct-conflict-review]').click()")
    options = A.locator("[data-conflict-key='%s'] option" % LATER).evaluate_all("(items) => items.map((item) => item.textContent)")
    check("the choice names this device's version and the other device's", len(options) == 2 and any(o.startswith("This device") for o in options) and any(o.startswith("Another device") for o in options), json.dumps(options))
    A.locator('[data-action="acct-conflict-resolve"]').click()
    check("keeping this device's version settles it everywhere", waits(A, "!account.debug.pending" + LIVE, 12000) and held(B).get(LATER) == "phone's" and arrive(B, LATER, "phone's"))

    # ---- device C has progress of its own: it is asked which to keep
    C = device("C", clock=True)
    put(C, "paradise-arcade-v1", '{"best":{"blast":5}}')
    put(C, "paradise-codes-v1", "only-on-C")
    C.reload(); C.wait_for_function("typeof account !== 'undefined'", timeout=15000)
    sign_in(C, PASS1)
    C.wait_for_selector(".acct-choice", timeout=20000)
    check("nothing changes before the choice", get(C, "paradise-arcade-v1") == '{"best":{"blast":5}}')
    # The visitor takes their time: more than a minute passes, and the page is put aside and picked up again.
    C.clock.fast_forward(95000)
    C.wait_for_timeout(500)
    C.evaluate("Object.defineProperty(document, 'hidden', {get: () => true, configurable: true}); document.dispatchEvent(new Event('visibilitychange'))")
    C.wait_for_timeout(300)
    C.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))")
    C.wait_for_timeout(700)
    account_now = held(B)
    check("…and nothing reaches the account either, however long the choice takes", account_now.get("paradise-arcade-v1") == '{"best":{"blast":2000}}' and "paradise-codes-v1" not in account_now and get(C, "paradise-arcade-v1") == '{"best":{"blast":5}}', json.dumps(account_now)[:300])
    check("My Tama says one step is left", "One step left" in C.locator("[data-acct-line]").first.inner_text() and "this device only" in C.locator(".tama-privacy").first.inner_text())
    # Leaving without choosing: the next page is signed out, and still nothing was exchanged.
    C.reload(); C.wait_for_function("typeof account !== 'undefined'", timeout=15000)
    C.wait_for_timeout(900)
    me = C.evaluate("fetch('/api/account/me').then((r) => r.json())")
    account_now = held(B)
    check("leaving the choice open signs the device out again, with nothing exchanged", not C.evaluate("account.signedIn()") and C.evaluate("account.debug.meta.email") == "" and me["email"] is None and get(C, "paradise-arcade-v1") == '{"best":{"blast":5}}' and get(C, "paradise-codes-v1") == "only-on-C" and account_now.get("paradise-arcade-v1") == '{"best":{"blast":2000}}' and "paradise-codes-v1" not in account_now, json.dumps([me, account_now])[:300])
    sign_in(C, PASS1)
    C.wait_for_selector(".acct-choice", timeout=20000)
    C.locator('[data-action="acct-settle"][data-winner="account"]').click()
    C.wait_for_function("localStorage.getItem('paradise-arcade-v1') === '{\"best\":{\"blast\":2000}}'", timeout=15000)
    C.wait_for_function("typeof account !== 'undefined' && account.signedIn()", timeout=15000)
    check("'use my account' takes the account's values and keeps what only this device had", get(C, "paradise-quiz-best-v1") == "9" and get(C, "paradise-codes-v1") == "only-on-C")
    settled(C); sync(C); settled(C, clean=True)
    check("what only that device had reaches the account", held(C).get("paradise-codes-v1") == "only-on-C")

    # ---- signing out keeps the device's progress; signing in again with 'keep this device'
    open_account(C)
    C.route("**/api/account/logout", lambda route: route.abort())
    C.locator('[data-action="acct-out"]').click()
    check("an interrupted sign-out explains how to retry and keeps the account controls",
          says(C, "Sign-out could not be confirmed") and C.evaluate("account.signedIn()") and C.locator('[data-action="acct-out"]').is_visible())
    C.unroute("**/api/account/logout")
    C.locator('[data-action="acct-out"]').click()
    C.wait_for_function("!account.signedIn()", timeout=10000)
    check("signed out, progress still on the device", get(C, "paradise-quiz-best-v1") == "9" and "Signed out" in msg(C))
    put(C, "paradise-quiz-best-v1", "3")
    sign_in(C, PASS1)
    C.wait_for_selector(".acct-choice", timeout=20000)
    C.locator('[data-action="acct-settle"][data-winner="device"]').click()
    C.wait_for_selector(".acct-who", timeout=15000)
    settled(C, clean=True)
    check("'keep this device' leaves the device as it was", get(C, "paradise-quiz-best-v1") == "3")
    check("…and sends it to the account", held(C).get("paradise-quiz-best-v1") == "3")
    check("…from where the other devices get it", arrive(B, "paradise-quiz-best-v1", "3"))

    # ---- a device whose progress does not clash with the account's is asked nothing
    E = device("E", clock=True)
    put(E, "paradise-travel-v1", "only-on-E")
    E.reload(); E.wait_for_function("typeof account !== 'undefined'", timeout=15000)
    sign_in(E, PASS1)
    came = waits(E, "localStorage.getItem('paradise-quiz-best-v1') === '3'" + LIVE, 12000)
    if not came:  # it was asked after all: answer, so that the rest of the check can go on
        E.locator('[data-action="acct-settle"][data-winner="account"]').click()
        E.wait_for_function("localStorage.getItem('paradise-quiz-best-v1') === '3'" + LIVE, timeout=15000)
    settled(E, clean=True)
    account_now = held(E)
    check("no clash, no question: each side receives what only the other had", came and get(E, "paradise-travel-v1") == "only-on-E" and account_now.get("paradise-travel-v1") == "only-on-E" and account_now.get("paradise-quiz-best-v1") == "3", json.dumps(account_now)[:300])
    open_account(E)
    E.locator('[data-action="acct-out"]').click()
    E.wait_for_function("!account.signedIn()", timeout=10000)
    sign_in(E, PASS1)
    came = waits(E, "document.querySelector('.acct-who')" + LIVE, 12000)
    check("signing out and in again on the same device asks nothing", came and E.locator(".acct-choice").count() == 0 and get(E, "paradise-travel-v1") == "only-on-E")

    # ---- a connection that never answers must not stop the page from counting as in use (and from saving later)
    E.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    E.clock.fast_forward(61000)  # E is left alone for a minute
    stuck = []
    E.route("**/api/account/sync", lambda route: stuck.append(route))
    E.mouse.click(10, 400)  # the visitor comes back; the catching-up question gets no answer
    E.wait_for_timeout(400)
    waited = E.evaluate("account.debug.awake")
    E.clock.fast_forward(9000)
    E.wait_for_timeout(400)
    check("with no answer from the server the page waits a few seconds, then counts as in use anyway", waited is False and E.evaluate("account.debug.awake") is True, str(waited))
    for route in stuck:
        route.abort()
    E.unroute("**/api/account/sync")

    # ---- forgotten password: the link from the email
    D = device("D")
    put(D, "paradise-quiz-best-v1", "1")  # this device has progress of its own, and it clashes with the account's
    open_account(D, "login")
    D.fill("#acct-email", EMAIL)
    D.locator('[data-action="acct-view"][data-view="forgot"]').click()
    check("the address typed for signing in is ready in the forgotten-password form", D.input_value("#acct-email") == EMAIL, D.input_value("#acct-email"))
    D.locator('form[data-acct="forgot"] button[type=submit]').click()
    D.wait_for_function("/on its way/.test((document.querySelector('.acct') || {}).textContent || '')", timeout=10000)
    told = D.locator(".acct").inner_text()
    check("after asking, the sheet names the sender and says to look in junk", "account@tamaatlas.com" in told and "Junk" in told and EMAIL in told, told[:200])
    first = [w for w in json.load(urllib.request.urlopen(URL + "__test/mail"))["text"].split() if "#account/reset/" in w][0]
    D.locator('[data-action="acct-again"]').click()
    check("Send it again sends a new link", says(D, "Sent again", 8000), msg(D))
    mail = json.load(urllib.request.urlopen(URL + "__test/mail"))
    link = [w for w in mail["text"].split() if "#account/reset/" in w][0]
    check("the reset email goes to the account's address, with a link", mail["to"] == EMAIL and link.startswith(URL) and link != first)
    check("…in a plain version and an HTML one that link to the same place", mail["html"].count('href="' + link + '"') == 2 and mail["html"].startswith("<!doctype html>"))
    D.goto(link); D.wait_for_selector('form[data-acct="reset"]', timeout=10000)
    check("the link's token is taken out of the address bar", "reset" not in D.url)
    check("the reset screen knows the account already: only the new password is typed", EMAIL in D.locator(".acct").inner_text() and D.locator("#acct-email").is_hidden())
    D.fill("#acct-pass", PASS2); D.fill("#acct-pass2", PASS2)
    D.locator('form[data-acct="reset"] button[type=submit]').click()
    came = waits(D, "document.querySelector('.acct-choice')", 12000)
    account_now = held(D)
    check("after a reset the same question is asked, and nothing is exchanged before the answer", came and get(D, "paradise-quiz-best-v1") == "1" and account_now.get("paradise-quiz-best-v1") == "3" and "new password is saved" in msg(D), json.dumps([account_now.get("paradise-quiz-best-v1"), msg(D)]))
    if came:
        D.evaluate("window.__settling = true")  # gone once the page has started again with the account's progress
        D.locator('[data-action="acct-settle"][data-winner="account"]').click()
    # Choosing the account's progress loads it by starting the page again. Wait for the new page, not only for the
    # saved value: a restart still on its way would land after the old link below and drop it (seen 2 runs in 5).
    check("after a reset this device is signed in and has the progress", waits(D, "!window.__settling && document.readyState === 'complete' && localStorage.getItem('paradise-quiz-best-v1') === '3'" + LIVE, 15000))
    settled(D)
    D.goto(link)
    check("a link that was used already says so at once, and offers a new one", waits(D, "/does not work any more/.test((document.querySelector('.acct') || {}).textContent || '') && !!document.querySelector('.acct [data-view=\"forgot\"]')", 8000), D.locator(".acct").inner_text()[:160])
    D.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    sync(A); sync(B)
    check("a reset signs the other devices out, and says so", not A.evaluate("account.signedIn()") and not B.evaluate("account.signedIn()"))
    check("…without touching their progress", get(B, "paradise-quiz-best-v1") == "3")
    check("My Tama on the signed-out device says so", "You were signed out of" in B.locator("[data-acct-line]").first.inner_text())
    open_account(A)
    check("the signed-out device explains what happened", "You were signed out of " + EMAIL in msg(A), msg(A))
    A.locator('[data-action="acct-view"][data-view="login"]').first.click()
    check("…and has the address ready for signing in again", A.input_value("#acct-email") == EMAIL)
    A.fill("#acct-pass", PASS1)
    A.locator('form[data-acct="login"] button[type=submit]').click()
    check("the old password no longer works", says(A, "do not match"), msg(A))

    # ---- signing in again after being signed out from elsewhere: nothing is asked and nothing is lost
    D.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    use(D)
    put(D, "paradise-arcade-v1", '{"best":{"blast":3000}}')
    D.wait_for_timeout(300); sync(D); settled(D, clean=True)
    put(B, "paradise-quiz-best-v1", "4")  # changed on B while it was signed out
    sign_in(B, PASS2)
    came = waits(B, "localStorage.getItem('paradise-arcade-v1') === '{\"best\":{\"blast\":3000}}'" + LIVE, 12000)
    if not came:  # it was asked after all: keep the device's, so that the rest of the check can go on
        B.locator('[data-action="acct-settle"][data-winner="device"]').click()
        B.wait_for_function("document.querySelector('.acct-who')" + LIVE, timeout=15000)
    settled(B, clean=True)
    account_now = held(B)
    check("signed in again after being signed out elsewhere: no question, this device's change is kept and the other device's arrives", came and get(B, "paradise-quiz-best-v1") == "4" and account_now.get("paradise-quiz-best-v1") == "4" and account_now.get("paradise-arcade-v1") == '{"best":{"blast":3000}}', json.dumps(account_now)[:300])

    # ---- a browser that lost its storage but kept its sign-in (Safari empties a site's storage after a week away)
    def wipe(page, name):
        """Empty the storage while no page of the guide is open, as the browser would. The cookies stay."""
        ctx = page.context
        page.close()
        plain = ctx.new_page()
        plain.goto(URL + "art/icons/icon-192.png")  # a picture: the same site, but none of the guide's scripts run
        plain.evaluate("localStorage.clear(); sessionStorage.clear()")
        left = plain.evaluate("localStorage.length")
        plain.close()
        check("(the test emptied the storage)", left == 0, str(left))
        fresh = ctx.new_page()
        watch(fresh, name)
        return fresh

    F = device("F", bare=True, clock=True)
    noted = waits(F, "localStorage.getItem('paradise-account-asked') !== null", 10000)
    check("a browser with nothing stored asks the server once who is signed in", noted and asked.count("F") == 1 and not F.evaluate("account.signedIn()"), str(asked.count("F")))
    F.reload(); F.wait_for_function("typeof account !== 'undefined'", timeout=15000); F.wait_for_timeout(600)
    check("…and does not ask again", asked.count("F") == 1, str(asked.count("F")))
    H = device("H")  # like the others: its theme is stored, so storage is not empty
    H.wait_for_timeout(600)
    check("a browser with anything stored does not ask at all", asked.count("H") == 0, str(asked.count("H")))
    H.context.close()
    sign_in(F, PASS2)
    F.wait_for_function("localStorage.getItem('paradise-quiz-best-v1') === '4' && typeof account !== 'undefined' && account.signedIn()", timeout=20000)
    F = wipe(F, "F")
    F.goto(URL + "#tama")
    came = waits(F, "localStorage.getItem('paradise-quiz-best-v1') === '4'" + LIVE, 12000)
    settled(F, clean=True)
    check("a browser that lost its storage but is still signed in gets its progress back by itself", came and get(F, "paradise-arcade-v1") == '{"best":{"blast":3000}}' and F.evaluate("account.debug.dirty.size") == 0)
    def slow_start(page):
        """Open the guide with the answer to "who is signed in" held back, and tap the page meanwhile."""
        waiting = []
        page.route("**/api/account/me", lambda route: waiting.append(route))
        page.goto(URL + "#tama")
        page.wait_for_function("typeof account !== 'undefined'", timeout=15000)
        page.mouse.click(10, 400)
        page.wait_for_timeout(200)
        return waiting

    def answer(page, waiting):
        for route in waiting:
            route.continue_()
        page.unroute("**/api/account/me")

    F = wipe(F, "F")
    waiting = slow_start(F)
    answer(F, waiting)
    check("a tap in the first moments does not leave the guide empty", waits(F, "localStorage.getItem('paradise-quiz-best-v1') === '4'" + LIVE, 12000))
    F = wipe(F, "F")
    waiting = slow_start(F)
    F.clock.fast_forward(9000)  # this time the answer takes many seconds, and the visitor is busy by now
    answer(F, waiting)
    F.wait_for_timeout(1500)
    check("…but after a slow answer nothing is changed under the visitor's fingers", not F.evaluate("account.signedIn()") and get(F, "paradise-quiz-best-v1") is None and get(F, "paradise-account-asked") is None)
    F.reload()
    check("…and it is put back the next time the page opens", waits(F, "localStorage.getItem('paradise-quiz-best-v1') === '4'" + LIVE, 12000))

    # ---- change the password, then delete the account
    D.wait_for_timeout(400)
    check("(the test brought this device up to date first)", arrive(D, "paradise-quiz-best-v1", "4"))
    open_account(D, "password")
    D.fill("#acct-old", PASS2); D.fill("#acct-pass", PASS3)
    sync(D)  # a save finishes in the background while the form is being filled in (or the visitor comes back from another app)
    check("a save finishing in the background does not empty the boxes being typed in", D.input_value("#acct-old") == PASS2 and D.input_value("#acct-pass") == PASS3)
    check("a forgotten current password has a way out from here", D.locator('form[data-acct="password"] [data-view="forgot"]').count() == 1)
    D.fill("#acct-pass2", PASS3)
    D.locator('form[data-acct="password"] button[type=submit]').click()
    D.wait_for_function("document.querySelector('#acct-msg') && /Password changed/.test(document.querySelector('#acct-msg').textContent)", timeout=15000)
    check("password changed", True)
    kept = get(D, "paradise-quiz-best-v1")
    open_account(D, "delete")
    D.fill("#acct-pass", "not my password"); D.locator('form[data-acct="delete"] button[type=submit]').click()
    check("deleting needs the right password", says(D, "Nothing was deleted"), msg(D))
    D.fill("#acct-pass", PASS3); D.locator('form[data-acct="delete"] button[type=submit]').click()
    D.wait_for_function("!account.signedIn()", timeout=15000)
    check("account deleted; the device keeps its progress", "deleted" in msg(D) and get(D, "paradise-quiz-best-v1") == kept == "4")
    sign_in(D, PASS3)
    check("a deleted account cannot sign in", says(D, "do not match"), msg(D))

    # ---- the privacy page opens from the sheet
    open_account(D)
    D.locator('[data-action="acct-view"][data-view="privacy"]').first.click()
    privacy = D.locator(".acct").inner_text()

    # ---- the mail binding is on, but the domain cannot send yet: the server only finds out by trying
    D.route("**/api/account/reset/request", lambda route: route.fulfill(status=503, content_type="application/json", body='{"error":"Resetting a password by email is not switched on yet."}'))
    open_account(D, "login")
    D.locator('[data-action="acct-view"][data-view="forgot"]').click()
    D.fill("#acct-email", EMAIL)
    D.locator('form[data-acct="forgot"] button[type=submit]').click()
    told = waits(D, "/cannot be recovered for now/.test((document.querySelector('.acct') || {}).textContent || '') && !document.querySelector('form[data-acct=\"forgot\"]')", 8000)
    check("when the mail service is not set up yet, the forgotten-password screen says so plainly", told, D.locator(".acct").inner_text()[:160])
    D.unroute("**/api/account/reset/request")
    check("the privacy page says what is kept and how to delete it", "scrambled form of your password" in privacy and "Delete account" in privacy)
    check("…and which emails are sent", "confirm your address" in privacy and "whether and when you confirmed it" in privacy)
    check("…and that tries are counted with the internet address for a while", "internet address" in privacy and "erased the next time someone signs in" in privacy)
    check("…and distinguishes the guide’s sign-in cookie from the security cookie Cloudflare can set",
          "one cookie from the guide itself" in privacy and "can set a cookie called cf_clearance" in privacy
          and "with or without a Tama Atlas account" in privacy and "without cookies or browser fingerprinting" in privacy)

    # ---- a welcome email confirms the address; a near miss of a well-known address is caught; the address can change
    KIKI = "kiki%d@tamaatlas.com" % int(time.time())
    NEWKIKI = KIKI.replace("kiki", "kiki-new")
    K = device("K")
    large_key = "paradise-history-v1"
    large_history = json.dumps([{"name": "x" * 100000}])
    put(K, large_key, large_history)
    open_account(K, "signup")
    K.fill("#acct-email", KIKI[:-1] + "n")  # …@tamaatlas.con
    K.locator("#acct-pass").click()  # leaving the box
    hint = K.locator("#acct-email-hint").inner_text()
    check("leaving the email box with a near miss of an address suggests the fix", "Did you mean" in hint and KIKI in hint, hint)
    K.fill("#acct-pass", PASS1); K.fill("#acct-pass2", PASS1); K.check("#acct-age")
    signups = sum(1 for path, _ in sent if path == "/signup")
    K.locator('form[data-acct="signup"] button[type=submit]').click(); K.wait_for_timeout(200)
    check("…and creating the account waits for a second look", "Is the address right" in msg(K) and sum(1 for path, _ in sent if path == "/signup") == signups, msg(K))
    K.locator('[data-action="acct-fix-email"]').click()
    check("…one tap puts the suggestion in", K.input_value("#acct-email") == KIKI and K.locator("#acct-email-hint").inner_text() == "")
    K.locator('form[data-acct="signup"] button[type=submit]').click()
    K.wait_for_selector(".acct-who", timeout=20000)
    check("an oversized first save explains how to back up the local copy", says(K, "Download backup", 5000) and "waiting to sync" in K.locator(".tama-privacy").first.inner_text(), msg(K))
    check("the oversized progress stays on the device and queued, and was never acknowledged online", get(K, large_key) == large_history and K.evaluate("account.debug.dirty.has('paradise-history-v1')") and large_key not in held(K))
    use(K)
    put(K, large_key, "[]")
    revision = K.evaluate("account.debug.meta.rev")
    for content_type, payload in [("text/html", "<html>Preview</html>"), ("application/json", "{}")]:
        K.route("**/api/account/sync", lambda route: route.fulfill(status=200, content_type=content_type, body=payload))
        sync(K)
        check("a 200 response without a sync receipt keeps the save queued (" + content_type + ")",
              K.evaluate("account.debug.dirty.has('paradise-history-v1')") and K.evaluate("account.debug.meta.rev") == revision
              and "waiting to sync" in K.locator(".tama-privacy").first.inner_text())
        K.unroute("**/api/account/sync")
    sync(K)
    open_account(K)
    check("a smaller retry completes the save and clears the waiting notice", held(K).get(large_key) == "[]" and K.evaluate("account.debug.dirty.size") == 0 and "in your account" in K.locator(".tama-privacy").first.inner_text())
    mail = json.load(urllib.request.urlopen(URL + "__test/mail"))
    check("a new account gets a welcome email that confirms the address", mail["to"] == KIKI and "Confirm your email" in mail["subject"] and "#account/confirm/" in mail["text"], mail.get("subject", ""))
    check("…and the sheet asks to confirm it, with a way to send it again or change the address", K.locator(".acct-confirm [data-action='acct-confirm-send']").count() == 1 and K.locator(".acct-confirm [data-view='email']").count() == 1)
    K.locator(".acct-confirm [data-action='acct-confirm-send']").click()
    check("Send it again sends a new one", says(K, "Sent", 8000) and json.load(urllib.request.urlopen(URL + "__test/mail"))["text"] != mail["text"], msg(K))
    link = [w for w in json.load(urllib.request.urlopen(URL + "__test/mail"))["text"].split() if "#account/confirm/" in w][0]
    other = device("K2")  # another browser, signed out: the mail app's own browser, say
    other.goto(link)
    check("the link confirms the address in any browser, signed out too", waits(other, "/is confirmed/.test((document.querySelector('.acct') || {}).textContent || '')", 10000), other.locator(".acct").inner_text()[:160] if other.locator(".acct").count() else "")
    check("…and takes its token out of the address bar", "confirm" not in other.url)
    open_account(K)
    check("the signed-in device then shows the address as confirmed", waits(K, "!!document.querySelector('.acct-ok') && !document.querySelector('.acct-confirm')", 8000))
    K.locator('.acct-more [data-view="email"]').click()
    K.fill("#acct-email", NEWKIKI); K.fill("#acct-pass", PASS1)
    K.locator('form[data-acct="email"] button[type=submit]').click()
    changed = says(K, "now uses", 20000)
    mail = json.load(urllib.request.urlopen(URL + "__test/mail"))
    check("the address can be changed; an email goes to the new one to confirm it", changed and K.evaluate("account.debug.meta.email") == NEWKIKI and mail["to"] == NEWKIKI and K.locator(".acct-confirm").count() == 1, msg(K))
    sign_in(other, PASS1, email=NEWKIKI)
    check("…and the same password signs in elsewhere with the new address", waits(other, "typeof account !== 'undefined' && account.signedIn() && account.debug.meta.email === %s" % json.dumps(NEWKIKI), 20000))
    K.context.close(); other.context.close()

    # ---- two devices, one account, and the real simulator. Its saved game is one value, which the simulator
    # rewrites by itself every four seconds and once more as the page is put aside.
    BOOT = "(() => { const S = tamaSim.debug.S; if (S.boot < 2) { S.planet.name = 'TEST'; S.boot = 2; S.made = Date.now(); TSIM.newEgg(S); tamaSim.kit.clearScenes(); } })()"
    OPEN = "typeof tamaSim !== 'undefined' && tamaSim.debug && tamaSim.debug.open"
    points = lambda text: json.loads(text)["shells"]["pink"]["gp"] if text else None
    in_account = lambda page: points(held(page).get(SIM))

    def press(page):
        """The visitor presses a key (a tap beside the simulator would close it)."""
        for _ in range(4):
            page.keyboard.press("Shift")
            if waits(page, "typeof account !== 'undefined' && account.debug.awake", 3000):
                page.wait_for_timeout(300)
                if waits(page, "typeof account !== 'undefined' && account.debug.awake", 1000):
                    return
        raise Exception("the page never counted as in use")

    def play(page, n):
        """A stretch of play: the game's points change, the visitor presses something, the simulator saves by itself."""
        ev(page, "tamaSim.debug.S.gp = %d" % n)
        press(page)
        saved = waits(page, "(() => { try { return JSON.parse(localStorage.getItem('paradise-sim-v1')).shells.pink.gp === %d } catch (e) { return false } })()" % n, 12000)
        sync(page)
        return saved

    def open_sim(page):
        page.goto(URL + "#fun/sim-pink")
        if not waits(page, OPEN, 20000):
            return False
        ev(page, BOOT)
        return True

    phone = device("phone", clock=True)
    open_account(phone, "signup")
    phone.fill("#acct-email", "sim-" + EMAIL); phone.fill("#acct-pass", PASS1); phone.fill("#acct-pass2", PASS1); phone.check("#acct-age")
    phone.locator('form[data-acct="signup"] button[type=submit]').click()
    phone.wait_for_selector(".acct-who", timeout=20000)
    check("simulator: playing on the phone is saved to the account", open_sim(phone) and play(phone, 1111) and in_account(phone) == 1111)
    hide(phone)  # into the pocket, the simulator still open
    phone.wait_for_timeout(300)
    tablet = device("tablet")
    sign_in(tablet, PASS1, "sim-" + EMAIL)
    got = waits(tablet, "localStorage.getItem('paradise-sim-v1') !== null" + LIVE, 20000)
    check("simulator: the tablet receives the game and its simulator starts from it", got and open_sim(tablet) and ev(tablet, "tamaSim.debug.S.gp") == 1111)
    check("simulator: playing on the tablet is saved to the account", play(tablet, 2222) and in_account(tablet) == 2222)
    show(phone)  # the phone is picked up again
    came = waits(phone, OPEN + " && tamaSim.debug.S.gp === 2222" + LIVE, 20000)
    check("simulator: the phone, picked up again, shows the tablet's game, and the account still holds it", came and in_account(tablet) == 2222, str(in_account(tablet)))
    press(phone)
    phone.clock.fast_forward(61000)  # the phone lies on the desk…
    phone.wait_for_timeout(5500)  # …while its simulator saves by itself
    sync(phone)
    check("simulator: left open and untouched, it does not save over the tablet's game", in_account(tablet) == 2222, str(in_account(tablet)))
    check("simulator: the tablet plays on", play(tablet, 3333) and in_account(tablet) == 3333)
    phone.clock.fast_forward(181000)  # the phone's look at the account every three minutes
    came = waits(phone, OPEN + " && tamaSim.debug.S.gp === 3333" + LIVE, 20000)
    check("simulator: the phone on the desk takes the newer game by itself, simulator and all", came and in_account(tablet) == 3333, str(in_account(tablet)))
    check("simulator: playing on the phone again is saved as before", play(phone, 4444) and in_account(tablet) == 4444, str(in_account(tablet)))

    check("no script errors", not errors, json.dumps(errors[:3]))
    browser.close()

print(checks, "checks")
print("problems:", problems)
sys.exit(1 if problems else 0)
