#!/usr/bin/env python3
"""Accounts, in a real browser. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-account.py [port]

Three browser profiles stand in for three devices. The check creates an account on one, signs in on the
others, and follows saved progress from device to device; then walks the rest: which progress to keep
when both sides have some, signing out, a forgotten password (the test copy keeps the email instead of
sending it), changing the password, being signed out from elsewhere, and deleting the account.

node tools/check-account.mjs checks the server's rules; this one checks the screens and the syncing.
Ends with "problems: 0" when all is well. About half a minute.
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
    sent = []  # every account request the pages make: (path, body)

    def device(name, theme="light"):
        ctx = browser.new_context(viewport={"width": 390, "height": 844})
        ctx.add_init_script("try{ if(!localStorage.getItem('paradise-theme')) localStorage.setItem('paradise-theme','%s') }catch(e){}" % theme)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(name + " script error " + str(e)[:300]))
        page.on("request", lambda q: sent.append((q.url.split("/api/account")[-1], q.post_data or "")) if "/api/account/" in q.url and q.method == "POST" else None)
        page.goto(URL + "#tama")
        page.wait_for_function("typeof account !== 'undefined'", timeout=15000)
        page.wait_for_timeout(300)
        return page

    get = lambda page, key: page.evaluate("localStorage.getItem(%s)" % json.dumps(key))
    put = lambda page, key, value: page.evaluate("localStorage.setItem(%s, %s)" % (json.dumps(key), json.dumps(value)))
    sync = lambda page: (page.evaluate("account.debug.sync()"), page.wait_for_timeout(700))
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
    A = device("A")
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
    check("the age box is required", "age" in msg(A), msg(A))
    A.locator('[data-action="acct-show"]').click()
    check("Show reveals the password", A.get_attribute("#acct-pass", "type") == "text")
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
    B.wait_for_timeout(1500)
    check("a wrong password is refused", "do not match" in msg(B), msg(B))
    login = [json.loads(b) for path, b in sent if path == "/login"]
    check("letters typed in another form (full-width, accents) are stretched the same way", len(login) == 1 and login[0].get("key") == stretched(WRONG), json.dumps(login)[:200])
    B.fill("#acct-pass", PASS1)
    B.locator('form[data-acct="login"] button[type=submit]').click()
    B.wait_for_function("localStorage.getItem('paradise-arcade-v1') !== null", timeout=20000)
    B.wait_for_function("typeof account !== 'undefined' && account.signedIn()", timeout=15000)
    check("progress arrives on the second device", get(B, "paradise-arcade-v1") == '{"best":{"blast":1234}}' and get(B, "paradise-quiz-best-v1") == "7")
    check("the theme stays the device's own", get(B, "paradise-theme") == "dark" and get(A, "paradise-theme") == "light")

    # ---- B makes progress; A is offered it, and loads it
    B.wait_for_timeout(600)
    put(B, "paradise-quiz-best-v1", "9")
    sync(B)
    A.evaluate("document.querySelectorAll('dialog[open]').forEach((d) => d.close())")
    A.mouse.click(10, 400)  # the visitor has touched the page: newer progress is offered, not loaded straight away
    sync(A)
    check("newer progress is offered, not forced", A.locator("#acct-banner").is_visible() and get(A, "paradise-quiz-best-v1") == "7")
    A.locator('[data-action="acct-load"]').click()
    A.wait_for_function("localStorage.getItem('paradise-quiz-best-v1') === '9'", timeout=15000)
    A.wait_for_function("typeof account !== 'undefined'", timeout=15000)
    A.wait_for_timeout(900)
    check("loaded, and nothing is sent back as if it were new", A.evaluate("account.debug.dirty.size") == 0 and get(A, "paradise-account-incoming") is None and get(A, "paradise-account-applied") is None)
    put(A, "paradise-arcade-v1", '{"best":{"blast":2000}}')
    sync(A)
    # B loaded progress by itself a few seconds ago (when it signed in). A second automatic reload so soon is not
    # allowed (a guard against reloading in a loop), so this time it is offered instead.
    B.reload()
    B.wait_for_selector("#acct-banner:not([hidden])", timeout=15000)
    check("a second automatic reload within 20 seconds is offered instead", get(B, "paradise-arcade-v1") == '{"best":{"blast":1234}}')
    # Later (the guard has run out), a freshly opened page that nobody has touched takes newer progress by itself.
    B.evaluate("sessionStorage.removeItem('ta-account-reload')")
    B.reload()
    B.wait_for_function("localStorage.getItem('paradise-arcade-v1') === '{\"best\":{\"blast\":2000}}'", timeout=15000)
    B.wait_for_function("typeof account !== 'undefined' && account.signedIn()", timeout=15000)
    check("a freshly opened page picks up newer progress by itself", True)

    # ---- device C has progress of its own: it is asked which to keep
    C = device("C")
    put(C, "paradise-arcade-v1", '{"best":{"blast":5}}')
    put(C, "paradise-codes-v1", "only-on-C")
    C.reload(); C.wait_for_function("typeof account !== 'undefined'", timeout=15000)
    sign_in(C, PASS1)
    C.wait_for_selector(".acct-choice", timeout=20000)
    check("nothing changes before the choice", get(C, "paradise-arcade-v1") == '{"best":{"blast":5}}')
    C.locator('[data-action="acct-settle"][data-winner="account"]').click()
    C.wait_for_function("localStorage.getItem('paradise-arcade-v1') === '{\"best\":{\"blast\":2000}}'", timeout=15000)
    C.wait_for_function("typeof account !== 'undefined' && account.signedIn()", timeout=15000)
    check("'use my account' takes the account's values and keeps what only this device had", get(C, "paradise-quiz-best-v1") == "9" and get(C, "paradise-codes-v1") == "only-on-C")
    C.wait_for_timeout(600); sync(C)
    A.mouse.click(10, 400); sync(A)
    check("what only that device had reaches the others", A.evaluate("JSON.stringify(account.debug.pending)").count("only-on-C") == 1)

    # ---- signing out keeps the device's progress; signing in again with 'keep this device'
    open_account(C)
    C.locator('[data-action="acct-out"]').click()
    C.wait_for_function("!account.signedIn()", timeout=10000)
    check("signed out, progress still on the device", get(C, "paradise-quiz-best-v1") == "9" and "Signed out" in msg(C))
    put(C, "paradise-quiz-best-v1", "3")
    sign_in(C, PASS1)
    C.wait_for_selector(".acct-choice", timeout=20000)
    C.locator('[data-action="acct-settle"][data-winner="device"]').click()
    C.wait_for_selector(".acct-who", timeout=15000)
    C.wait_for_timeout(600)
    check("'keep this device' leaves the device as it was", get(C, "paradise-quiz-best-v1") == "3")
    B.mouse.click(10, 400); sync(B)
    check("…and sends it to the account", '"3"' in B.evaluate("JSON.stringify(account.debug.pending)"))
    B.locator('[data-action="acct-load"]').click()
    B.wait_for_function("localStorage.getItem('paradise-quiz-best-v1') === '3'", timeout=15000)
    B.wait_for_function("typeof account !== 'undefined'", timeout=15000)

    # ---- forgotten password: the link from the email
    D = device("D")
    open_account(D, "login")
    D.locator('[data-action="acct-view"][data-view="forgot"]').click()
    D.fill("#acct-email", EMAIL)
    D.locator('form[data-acct="forgot"] button[type=submit]').click()
    D.wait_for_function("document.querySelector('#acct-msg') && /on its way/.test(document.querySelector('#acct-msg').textContent)", timeout=10000)
    mail = json.load(urllib.request.urlopen(URL + "__test/mail"))
    link = [w for w in mail["text"].split() if "#account/reset/" in w][0]
    check("the reset email goes to the account's address, with a link", mail["to"] == EMAIL and link.startswith(URL))
    D.goto(link); D.wait_for_selector('form[data-acct="reset"]', timeout=10000)
    check("the link's token is taken out of the address bar", "reset" not in D.url)
    D.fill("#acct-email", EMAIL); D.fill("#acct-pass", PASS2)
    D.locator('form[data-acct="reset"] button[type=submit]').click()
    D.wait_for_function("localStorage.getItem('paradise-quiz-best-v1') === '3' && typeof account !== 'undefined' && account.signedIn()", timeout=20000)
    check("after a reset this device is signed in and has the progress", True)
    sync(A); sync(B)
    check("a reset signs the other devices out, and says so", not A.evaluate("account.signedIn()") and not B.evaluate("account.signedIn()"))
    check("…without touching their progress", get(B, "paradise-quiz-best-v1") == "3")
    open_account(A)
    check("the signed-out device explains what happened", "signed out" in msg(A).lower() or A.locator('[data-view="signup"]').count() > 0)
    sign_in(A, PASS1); A.wait_for_timeout(1500)
    check("the old password no longer works", "do not match" in msg(A), msg(A))

    # ---- change the password, then delete the account
    D.wait_for_timeout(400)
    open_account(D, "password")
    D.fill("#acct-old", PASS2); D.fill("#acct-pass", PASS3)
    D.locator('form[data-acct="password"] button[type=submit]').click()
    D.wait_for_function("document.querySelector('#acct-msg') && /Password changed/.test(document.querySelector('#acct-msg').textContent)", timeout=15000)
    check("password changed", True)
    open_account(D, "delete")
    D.fill("#acct-pass", "not my password"); D.locator('form[data-acct="delete"] button[type=submit]').click(); D.wait_for_timeout(1500)
    check("deleting needs the right password", "Nothing was deleted" in msg(D), msg(D))
    D.fill("#acct-pass", PASS3); D.locator('form[data-acct="delete"] button[type=submit]').click()
    D.wait_for_function("!account.signedIn()", timeout=15000)
    check("account deleted; the device keeps its progress", "deleted" in msg(D) and get(D, "paradise-quiz-best-v1") == "3")
    sign_in(D, PASS3); D.wait_for_timeout(1500)
    check("a deleted account cannot sign in", "do not match" in msg(D), msg(D))

    # ---- the privacy page opens from the sheet
    open_account(D)
    D.locator('[data-action="acct-view"][data-view="privacy"]').first.click()
    privacy = D.locator(".acct").inner_text()
    check("the privacy page says what is kept and how to delete it", "scrambled form of your password" in privacy and "Delete account" in privacy)
    check("…and that tries are counted with the internet address for a while", "internet address" in privacy and "erased the next time someone signs in" in privacy)

    check("no script errors", not errors, json.dumps(errors[:3]))
    browser.close()

print(checks, "checks")
print("problems:", problems)
sys.exit(1 if problems else 0)
