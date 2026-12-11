#!/usr/bin/env python3
"""Random-press check for the shell simulators. Run the test copy first (node tools/dev-server.mjs), then:

    python3 tools/check-sim-random.py [episodes] [seed] [port]

check-sim.py walks the paths a careful visitor takes. This one does the opposite: for each of the seven
shells and My Lab it throws the saved game into a random state (any stage from egg to Tama Star, any
planet level, any hour, sick, hungry, asleep, rich or broke, poop on the field), then presses random
buttons and turns the dial a few hundred times while the clock runs. After each episode it checks that:

  - nothing threw a script error (the last presses are printed if something did);
  - the simulator can always get back to its plain view with C and B: no screen that traps the player;
  - the saved numbers are still sane (gauges 0 to 20, fuel 0 to 100, no negative points or food).

Guide graphics only (no sprite pack). Six episodes per simulator by default: about two minutes.
Ends with "problems: 0" when all is well. A problem line names the seed, so it can be run again.
"""
import json, sys
from playwright.sync_api import sync_playwright

EPISODES = int(sys.argv[1]) if len(sys.argv) > 1 else 6
SEED = int(sys.argv[2]) if len(sys.argv) > 2 else 1
PORT = sys.argv[3] if len(sys.argv) > 3 else "8766"
URL = "http://localhost:%s/" % PORT
SHELLS = ["pink", "blue", "purple", "jade", "orange", "white", "neon"]
ACTIONS = 350

HELP = r"""
window.__rnd = {
  rng(seed) { let r = seed >>> 0; return () => (r = (r * 1664525 + 1013904223) >>> 0) / 4294967296; },
  clear() { tamaSim.kit.clearScenes(); tamaSim.debug.queue.length = 0; tamaSim.debug.S.notes = []; },
  // Skip the first start.
  boot() { const S = tamaSim.debug.S; if (S.boot >= 2) return; S.planet.name = 'TEST'; S.boot = 2; S.made = Date.now(); TSIM.newEgg(S); tamaSim.kit.clearScenes(); },
  at(h) { const S = tamaSim.debug.S, d = new Date(S.clock); d.setHours(h, 0, 0, 0); S.clock = d.getTime(); if (S.tama) { S.tama.asleep = false; S.tama.nap = 0; } },
  level(n) { const S = tamaSim.debug.S, p = S.planet; p.level = n; p.kid = n >= 1; p.young = n >= 2; p.adults = Math.max(p.adults, [0, 0, 0, 1, 1, 1, 2, 3, 4, 5, 6][n]); if (n >= 4) p.gens = Math.max(2, p.gens); p.switched = n >= 5; TSIM.levelUp(S); },
  grow(stage, branch, tier) {
    const S = tamaSim.debug.S; this.at(12); TSIM.newEgg(S); const t = S.tama;
    if (stage === 'egg') return;
    TSIM.advance(S, 3, true);
    if (stage === 'baby') return;
    t.cells[S.field] = 4; t.ready = S.field;
    if (stage === 'ready') return;
    TSIM.hatchKid(S);
    if (stage === 'kid') return;
    if (branch < 3) { t.pts[branch] = 10; t.icons = [t.field + ':' + branch, t.field + ':' + branch]; }
    t.since = S.clock - TSIM.TUNE.kid * 60000; TSIM.advance(S, 1, true);
    if (stage === 'young') return;
    t.mistakes = [0, 1, 3, 6][tier]; t.fullH = t.fullP = tier ? 0 : 6;
    t.since = S.clock - TSIM.TUNE.young * 60000; TSIM.advance(S, 1, true);
  },
  scramble(seed) {
    const rnd = this.rng(seed), pick = (a) => a[Math.floor(rnd() * a.length)];
    this.boot();
    const S = tamaSim.debug.S;
    this.level(Math.floor(rnd() * 11));
    S.field = pick(S.fields);
    const stage = pick(['egg', 'baby', 'ready', 'kid', 'kid', 'young', 'young', 'adult', 'adult', 'dead', 'none', 'bb']);
    if (stage === 'dead') { this.grow('adult', Math.floor(rnd() * 4), Math.floor(rnd() * 4)); S.tama.dying = 'Hunger'; TSIM.die(S); }
    else if (stage === 'none') S.tama = null;
    else if (stage === 'bb') { this.grow('baby'); S.tama.up = TSIM.TUNE.bb; TSIM.advance(S, 1, true); }
    else this.grow(stage, Math.floor(rnd() * 4), Math.floor(rnd() * 4));
    const hour = pick([3, 7, 9, 12, 15, 18, 20, 21, 23]);
    this.at(hour);
    const t = S.tama;
    if (t && !['egg', 'dead'].includes(t.stage)) {
      if (rnd() < 0.25) t.ill = S.clock;
      if (rnd() < 0.12) t.dying = 'Tama Sick';
      if (rnd() < 0.3) t.hunger = t.happy = 0;
      else if (rnd() < 0.3) t.hunger = t.happy = 20;
      if (rnd() < 0.2) t.squat = S.clock;
      if (rnd() < 0.2) t.hue = 120;
      if (rnd() < 0.3) t.vitamin = true;
    }
    S.gp = pick([0, 50, 300, 5000, 99999]);
    S.fuel = pick([0, 40, 100]);
    S.poops = [];
    for (let i = Math.floor(rnd() * 10); i > 0; i--) S.poops.push({ field: S.field, x: rnd(), y: rnd(), at: S.clock, dark: rnd() < 0.5 });
    S.food = {}; S.snack = {};
    for (const cell of FOOD_CELLS[S.field]) for (const it of cell.items) if (rnd() < 0.4) S.food[it.id] = 1 + Math.floor(rnd() * 4);
    for (const row of TSIM.SNACKS) if (rnd() < 0.4 && row[0] !== 'jelly') S.snack[row[0]] = 2;
    for (const row of TSIM.SHOP_FOOD) if (rnd() < 0.4) S.food[row[0]] = 2;
    if (rnd() < 0.5) S.food.peach = 1;
    S.toys = TSIM.TOYS.filter(() => rnd() < 0.4).map((r) => r[0]);
    S.placed = {}; S.released = {};
    if (rnd() < 0.6) S.released[S.field] = ATLAS.fields[S.field].branches.slice(0, 1 + Math.floor(rnd() * 3)).map((b) => ({ id: b.adults[0], eyes: '', hue: 0, pastel: false }));
    S.huntFree = rnd() < 0.6 ? 1 : 0;
    TSIM.store.set.speed = pick([1, 10, 60, 300]);
    this.clear(); TSIM.advance(S, 2, true); this.clear();
    return [stage, 'level ' + S.planet.level, hour + ':00', S.field, 'speed ' + TSIM.store.set.speed].join(', ');
  },
  run(D, seed, actions, lab) {
    const rnd = this.rng(seed), log = [];
    for (let i = 0; i < actions; i++) {
      const x = rnd(), a = x < 0.3 ? 'A' : x < 0.62 ? 'B' : x < 0.76 ? 'C' : x < 0.86 ? '+' : x < 0.95 ? '-' : 'L', t = D.top;
      log.push(a + ':' + (t ? t.kind || 'busy' : 'plain'));
      try {
        if (lab) D.held.A = rnd() < 0.3;
        if (a === '+') D.turn(1); else if (a === '-') D.turn(-1); else if (a === 'L') { if (!lab) D.labMode(); } else D.press(a);
        for (let k = 1 + Math.floor(rnd() * 12); k > 0; k--) D.step(1 / 30);
      } catch (e) {
        return 'script error: ' + String((e && e.stack) || e).slice(0, 500) + ' | last presses: ' + log.slice(-24).join(' ') + (t && t.describe ? ' | on: ' + t.describe() : '');
      }
    }
    if (lab) D.held.A = false;
    return '';
  },
  // Back to the plain view with C first, then B and C in turn (some screens want an answer).
  leave(D, lab) {
    const step = (n) => { for (let k = 0; k < n; k++) D.step(1 / 30); }, waiting = () => !lab && D.queue.length;
    try {
      for (let round = 0; round < 60; round++) {
        for (let i = 0; i < 60 && D.stack.length; i++) { D.press('C'); step(6); }
        for (let n = 0; D.stack.length && n < 500; n++) { D.press('B'); step(12); if (D.stack.length) { D.press('C'); step(12); } }
        if (!D.stack.length && !waiting()) return '';
        step(30);
        if (!D.stack.length && !waiting()) return '';
      }
    } catch (e) { return 'script error while leaving: ' + String((e && e.stack) || e).slice(0, 500); }
    if (!lab && D.S.boot < 2) { this.boot(); return ''; } // Settings > Reset shell leads to the naming screen, which needs OK
    return 'cannot get back to the plain view: ' + D.stack.map((s) => s.kind || 'busy').join(' > ') + (D.top && D.top.describe ? ' | ' + D.top.describe() : '');
  },
  sane() {
    const S = tamaSim.debug.S, t = S.tama, bad = [];
    const num = (v, name, lo, hi) => { if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) bad.push(name + ' = ' + v); };
    num(S.gp, 'points', 0, 1e9); num(S.fuel, 'fuel', 0, 100); num(S.planet.level, 'level', 0, 10);
    if (t && t.stage !== 'dead') { num(t.hunger, 'hunger', 0, 20); num(t.happy, 'happy', 0, 20); num(t.mistakes, 'mistakes', 0, 6); num(t.rice, 'rice', 0, 6); num(t.sun, 'sun', 0, 6); if (!ATLAS.names[t.id]) bad.push('unknown character ' + t.id); }
    for (const [k, v] of Object.entries(S.food)) num(v, 'food ' + k, 0, 9999);
    for (const [k, v] of Object.entries(S.snack)) num(v, 'snack ' + k, 0, 9999);
    if (!S.fields.includes(S.field)) bad.push('field ' + S.field + ' is not open');
    return bad.join(', ');
  },
  labScramble(seed) {
    const rnd = this.rng(seed), D = tamaLab.debug, L = D.L, adults = [];
    D.clear(); L.boot = 1;
    L.gp = [0, 120, 500, 3000, 99999][Math.floor(rnd() * 5)];
    L.basket = {};
    for (const fid of Object.keys(FOOD_CELLS)) for (const cell of FOOD_CELLS[fid]) for (const it of cell.items) if (rnd() < 0.35) L.basket[it.id] = 1 + Math.floor(rnd() * 3);
    for (const f of Object.values(ATLAS.fields)) for (const b of f.branches) adults.push(...b.adults);
    L.garden = []; L.log = [];
    for (let i = Math.floor(rnd() * 7); i > 0; i--) { const id = adults[Math.floor(rnd() * adults.length)]; L.garden.push({ id }); if (!L.log.includes(id)) L.log.push(id); }
    L.level = 1 + Math.floor(rnd() * 5);
    return L.gp + ' points, ' + L.garden.length + ' in the Garden, level ' + L.level;
  },
  labSane() {
    const L = tamaLab.debug.L, bad = [];
    if (typeof L.gp !== 'number' || !isFinite(L.gp) || L.gp < 0) bad.push('points = ' + L.gp);
    if (L.garden.length > 6) bad.push('Garden holds ' + L.garden.length);
    for (const [k, v] of Object.entries(L.basket)) if (typeof v !== 'number' || !isFinite(v) || v < 0) bad.push('basket ' + k + ' = ' + v);
    for (const t of L.garden) if (!ATLAS.names[t.id]) bad.push('unknown character ' + t.id);
    return bad.join(', ');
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
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    ctx.add_init_script(HELP)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("script error " + str(e)[:300]))
    page.on("console", lambda m: errors.append("console " + m.text[:300]) if m.type == "error" else None)
    ev = page.evaluate

    for shell in SHELLS + ["lab"]:
        lab = shell == "lab"
        page.goto(URL + "#growth")
        page.wait_for_timeout(150)
        page.goto(URL + "#fun/sim-" + shell)
        try:
            page.wait_for_function("typeof tamaLab !== 'undefined' && tamaLab.debug.open" if lab else "typeof tamaSim !== 'undefined' && tamaSim.debug.open", timeout=20000)
        except Exception:
            bad(shell, "did not open"); continue
        D = "tamaLab.debug" if lab else "tamaSim.debug"
        before = problems
        for ep in range(EPISODES):
            seed = SEED * 1000 + ep * 37 + sum(map(ord, shell))
            state = ev("__rnd.labScramble(%d)" % seed if lab else "__rnd.scramble(%d)" % seed)
            where = "%s, seed %d (%s):" % (shell, seed, state)
            out = ev("__rnd.run(%s, %d, %d, %s)" % (D, seed + 5, ACTIONS, "true" if lab else "false"))
            if out:
                bad(where, out)
                ev("%s.clear()" % D if lab else "__rnd.clear()")
                continue
            out = ev("__rnd.leave(%s, %s)" % (D, "true" if lab else "false"))
            if out:
                bad(where, out)
                ev("%s.clear()" % D if lab else "__rnd.clear()")
            out = ev("__rnd.labSane()" if lab else "__rnd.sane()")
            if out: bad(where, "saved game:", out)
            if errors: bad(where, json.dumps(errors[:3])); errors.clear()
        print(shell, "ok:" if problems == before else "done:", EPISODES, "episodes")
    ctx.close()
    browser.close()
print("problems:", problems)
sys.exit(1 if problems else 0)
