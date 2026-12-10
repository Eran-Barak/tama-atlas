#!/usr/bin/env python3
"""Outside Toy check. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-toys.py [light|dark] [port]

Opens the shell simulators the way a visitor would, on a phone-sized touch screen, with guide graphics
(no sprite pack). It checks that:

  - every Outside Toy in the Lab Shop lists has a picture, a way to play and a list icon;
  - on its shell's field, each toy takes Tamas who walk up to it, and they play with it until they leave;
  - left alone, the released Tamas and the shell's own Tama walk over to a toy and play with it;
  - Tamas kick a ball to each other, and it rolls;
  - Field view > Outside Toy > Place and Remove work with the three buttons, at the spot chosen;
  - a toy made in My Lab is played with on a shell's field and in the My Lab Garden;
  - with reduced motion the toys stay still, and nothing logs a script error.

Ends with "problems: 0" when all is well. Takes about two minutes.
Needs Python Playwright with Chromium. The toy rules have their own check: node tools/check-toys.mjs
"""
import sys
from playwright.sync_api import sync_playwright

THEME = sys.argv[1] if len(sys.argv) > 1 else "light"
PORT = sys.argv[2] if len(sys.argv) > 2 else "8766"
URL = "http://localhost:%s/" % PORT
# One shell for each toy line (sim-core.js TOYS): base, Jade, Orange/White and Neon.
SHELLS = ["pink", "jade", "orange", "neon"]

HELP = r"""
window.__toy = {
  // A repeatable stream of random numbers, so the same Tamas make the same choices on every run.
  seed(n) { let r = n >>> 0; Math.random = () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296; },
  run(secs) { const D = tamaSim.debug; for (let i = 0; i < secs * 30; i++) D.step(1 / 30); },
  clear() { tamaSim.kit.clearScenes(); tamaSim.debug.queue.length = 0; tamaSim.debug.S.notes = []; },
  // Midday, both gauges full, nothing to clean or cure, so nobody is called away from play.
  calm() {
    const S = tamaSim.debug.S, d = new Date(S.clock); d.setHours(12, 0, 0, 0); S.clock = d.getTime();
    S.poops = [];
    if (S.tama) Object.assign(S.tama, { hunger: 20, happy: 20, ill: 0, squat: 0, asleep: false, nap: 0, poopAt: S.clock + 864e5, call: { hunger: 0, happy: 0 } });
  },
  // A saved game on this shell: planet Level 4, a Kid on its first field, and two of its Tamas released there.
  save(shell) {
    const S = TSIM.start(shell);
    S.boot = 2; S.planet.name = 'TOYS'; S.planet.level = 4; S.gp = 99999;
    const t = TSIM.newEgg(S); t.stage = 'kid'; t.id = ATLAS.fields[S.field].kid;
    S.released[S.field] = [{ id: t.id, eyes: 0 }, { id: t.id, eyes: 0 }];
    TSIM.save();
  },
  // One toy at the third spot; the released Tamas are seated on it at once and play for a while.
  play(key, secs) {
    const D = tamaSim.debug, S = D.S;
    this.calm();
    if (!S.toys.includes(key)) S.toys.push(key);
    S.placed[S.field] = [null, null, key, null];
    const ctl = D.toys; ctl.clear();
    const it = ctl.sync().find((x) => x.key === key);
    if (!it) return { key, missing: true };
    D.pet.x = D.pet.tx = 60; D.pet.y = D.pet.ty = 300; D.pet.play = null;
    let seated = 0;
    for (const w of D.wanderers) {
      w.x = it.x; w.y = it.y + 6; w.tx = w.x; w.ty = w.y;
      const to = ctl.offer(w, 1);
      if (to) { [w.x, w.y] = to; w.tx = w.x; w.ty = w.y; ctl.arrive(w); seated++; }
    }
    D.focus = [it.x, it.y - 16];
    const first = D.wanderers.map((w) => w.play);
    let on = 0, looks = 0, steps = 0, ball0 = it.ball ? [it.ball.x, it.ball.y] : null, rolled = 0;
    for (let i = 0; i < secs * 30; i++) {
      this.calm();
      D.step(1 / 30); steps++;
      if (D.wanderers.some((w) => w.play && w.play.on && w.play.it === it)) on++;
      if ((it.looks || []).some(Boolean) || (it.ball && D.wanderers.some((w) => w.play && w.play.on))) looks++;
      if (it.ball && ball0) rolled = Math.max(rolled, Math.hypot(it.ball.x - ball0[0], it.ball.y - ball0[1]));
    }
    // Each turn ends on its own: the Tama steps off and walks on (it may come back for another turn).
    const still = () => D.wanderers.some((w, i) => first[i] && w.play === first[i]);
    for (let i = 0; i < 40 * 30 && still(); i++) { this.calm(); D.step(1 / 30); }
    D.focus = null;
    return { key, seated, on: on / steps, looks: looks / steps, rolled, left: !still() };
  },
};
"""


def main():
    problems = []
    def bad(*words):
        problems.append(" ".join(str(w) for w in words))
        print("PROBLEM", *words)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 382, "height": 580}, has_touch=True, is_mobile=True)
        ctx.add_init_script("try{localStorage.setItem('paradise-theme','%s')}catch(e){}" % THEME)
        ctx.add_init_script(HELP)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)[:300]))
        page.on("console", lambda m: errors.append("console: " + m.text[:300]) if m.type == "error" else None)
        ev = page.evaluate

        def open_shell(shell):
            page.goto(URL + "#fun/sim-" + shell)
            page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open && typeof tamaToys !== 'undefined'", timeout=20000)
            ev("__toy.save('%s')" % shell)
            page.reload()
            page.wait_for_function("typeof tamaSim !== 'undefined' && tamaSim.debug.open && tamaSim.kit.shell === '%s'" % shell, timeout=20000)
            ev("(__toy.seed(7), __toy.clear(), __toy.calm(), tamaSim.debug.goZoom(1), __toy.run(1.5), __toy.clear())")
            if ev("tamaSim.debug.wanderers.length") < 2: bad(shell, "the released Tamas are not on the field")

        # ---------- Every toy: a picture, a play, an icon ----------
        open_shell("pink")
        missing = ev("""() => TSIM.TOYS.map((r) => r[0]).filter((key) => !tamaToys.ART[key] || !tamaToys.PLAY[key] || !(tamaToys.icon('', key).w > 8))""")
        if missing: bad("toys with no picture, play or icon:", missing)
        painted = ev("""() => { const cv = tamaToys.gallery(), c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height).data, seen = new Set();
          for (let i = 0; i < d.length; i += 4 * 37) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]);
          return seen.size; }""")
        if painted < 40: bad("the toy pictures look blank:", painted, "colours")

        # ---------- Each toy is played with on its own shell's field ----------
        done = set()
        for shell in SHELLS:
            if shell != "pink": open_shell(shell)
            keys = [k for k in ev("TSIM.toysFor(tamaSim.debug.S).map((r) => r[0])") if k not in done]
            if shell == "pink":
                keys += ev("""() => SIM_DATA.fw.mylab.craft.filter((r) => r[3] === 'toy').map((r, i) => ['lab', r[1], r[2], 1 + (i % 9), r[0]].join(':'))""")
            for key in keys:
                r = ev("([key]) => __toy.play(key, 6)", [key])
                done.add(key)
                if r.get("missing"): bad(shell, key, "was not set out on the field"); continue
                if r["seated"] < 1: bad(shell, key, "took no Tama")
                elif r["on"] < 0.5 or r["looks"] < 0.5: bad(shell, key, "was hardly played with:", r)
                if not r["left"]: bad(shell, key, "kept its Tamas for good")
                if key == "toy_bigball" and r["rolled"] < 12: bad(shell, "the ball hardly rolled:", r)
            if errors: bad(shell, "script errors:", errors[:4]); errors.clear()
            print(shell, "ok:", len(keys), "toys played with")
        every = ev("TSIM.TOYS.filter((r) => r[5]).length + SIM_DATA.fw.mylab.craft.filter((r) => r[3] === 'toy').length")
        if len(done) != every: bad("tried", len(done), "toys of", every)

        # ---------- Left alone, Tamas go and play ----------
        open_shell("pink")
        r = ev("""() => {
          const D = tamaSim.debug, S = D.S; __toy.seed(11); __toy.calm();
          S.toys = ['toy_ball', 'toy_tramp']; S.placed[S.field] = ['toy_tramp', null, 'toy_ball', null]; D.toys.clear();
          const seen = new Set(); let pet = 0;
          for (let i = 0; i < 150 * 30; i++) {
            __toy.calm(); D.step(1 / 30);
            D.wanderers.forEach((w, n) => { if (w.play && w.play.on) seen.add(n); });
            if (D.pet.play && D.pet.play.on) pet++;
          }
          return { wanderers: seen.size, pet };
        }""")
        if r["wanderers"] < 2: bad("left alone, only", r["wanderers"], "released Tamas played with a toy")
        if r["pet"] < 30: bad("left alone, the shell's own Tama never played with a toy:", r)

        # ---------- Place and Remove with the three buttons ----------
        ev("""() => { const D = tamaSim.debug, S = D.S; __toy.calm(); S.toys = ['toy_tramp', 'toy_horse']; S.placed[S.field] = []; D.toys.clear(); D.goZoom(1); __toy.run(1); __toy.clear(); }""")
        key = lambda k: page.locator('dialog[open] .ts-key[data-ts="%s"]' % k).click()
        # What the top scene says now (a menu or list names the highlighted item).
        now = lambda: ev("(() => { const t = tamaSim.debug.top; return t && t.describe ? t.describe() : ''; })()")
        def menu_to(label, tries=14):
            for _ in range(tries):
                if label in now(): return True
                key("A")
            return label in now()
        def answer_yes():
            # The question, then Yes and No: B shows the choice, B again picks Yes (the first).
            for _ in range(3):
                if ev("tamaSim.debug.top && tamaSim.debug.top.kind") is None: return
                key("B")
        key("A")
        if not menu_to("Outside Toy"): bad("the Field menu has no Outside Toy:", now())
        key("B")
        if not menu_to("Place"): bad("Outside Toy has no Place:", now())
        key("B")  # the list of toys owned
        if not menu_to("Trampoline"): bad("the Place list has no Trampoline:", now())
        key("B")  # the spot picker, at the first spot a large toy fits: the left pair
        if "spot 1 of 2" not in now(): bad("a large toy should have two places on an empty field:", now())
        key("A")  # next: the right pair
        ev("__toy.run(0.4)")
        key("B")  # Place here?
        answer_yes()
        layout = ev("TSIM.toyLayout(tamaSim.debug.S, tamaSim.debug.S.field)")
        if layout != [None, None, "toy_tramp", None]: bad("Place by buttons:", layout)
        ev("__toy.run(0.5)")
        key("A")
        menu_to("Outside Toy"); key("B")
        menu_to("Remove"); key("B")  # the spot picker over the toys that are out
        key("B")  # Put the Trampoline away?
        answer_yes()
        layout = ev("TSIM.toyLayout(tamaSim.debug.S, tamaSim.debug.S.field)")
        if layout != [None, None, None, None] or "toy_tramp" not in ev("tamaSim.debug.S.toys"): bad("Remove by buttons:", layout)
        if errors: bad("Place and Remove: script errors:", errors[:4]); errors.clear()
        print("place and remove ok")

        # ---------- Reduced motion ----------
        page.emulate_media(reduced_motion="reduce")
        r = ev("([key]) => __toy.play(key, 3)", ["toy_ferris"])
        if r.get("missing") or r["seated"] < 1: bad("reduced motion: the Ferris Wheel took no Tama:", r)
        page.emulate_media(reduced_motion="no-preference")
        if errors: bad("reduced motion: script errors:", errors[:4]); errors.clear()

        # ---------- My Lab: the Garden's guests play with a toy made in the Craft Room ----------
        page.goto(URL + "#fun/sim-lab")
        page.wait_for_function("typeof tamaLab !== 'undefined' && tamaLab.debug && tamaLab.debug.L", timeout=20000)
        r = ev("""() => {
          __toy.seed(5);
          const D = tamaLab.debug, L = D.L; L.boot = 2;
          const row = SIM_DATA.fw.mylab.craft.find((x) => x[3] === 'toy' && x[0] === 'Swing set'),
            key = ['lab', row[1], row[2], 3, row[0]].join(':');
          L.items = [{ key, name: row[0], kind: 'toy' }];
          L.outsideToys = [null, key, null];
          L.garden = Object.keys(ATLAS.names).slice(20, 23).map((id) => ({ id }));
          D.clear(); D.garden();
          let on = 0;
          for (let i = 0; i < 120 * 30; i++) { D.step(1 / 30); if (D.walkers.some((w) => w.play && w.play.on)) on++; }
          return { on, walkers: D.walkers.length };
        }""")
        if r["walkers"] < 3 or r["on"] < 60: bad("My Lab Garden: the guests did not play with the crafted toy:", r)
        if errors: bad("My Lab: script errors:", errors[:4]); errors.clear()
        print("my lab garden ok")
        browser.close()
    print("problems: %d" % len(problems))
    sys.exit(1 if problems else 0)


main()
