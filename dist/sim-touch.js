'use strict';
// Touch on a simulator's screen. Reads taps, holds, drags, swipes and two-finger pinches on the screen's canvas and
// reports them in the screen's own pixels. sim.js (the shells) and sim-lab.js (My Lab) turn each one into what the
// device's buttons and dial would do, so the screen, the buttons and the dial can be mixed freely.
// A mouse works like one finger. Loaded with the simulators, before sim.js.
const simTouch = (() => {
  const SLOP = 9, // CSS pixels a finger may wander and still tap
    HOLD = 600, // milliseconds before a finger that stays put is held
    FLICK = 0.45, // CSS pixels per millisecond: a short, quick drag still counts
    SWIPE = 26, // CSS pixels of drag for a swipe
    PINCH = 1.4; // how far two fingers spread (or close) for one step

  // h: the simulator's side.
  //   size()            the screen's size in its own pixels, [width, height]
  //   down(p, id)       a finger touches down; return true to steer it yourself, then move(p, id) and up(p, id)
  //                     follow it (p is null if the touch was cancelled)
  //   tap(p)            a short touch that hardly moved
  //   hold(p)           a finger held still; return true if that did something (then no tap follows)
  //   stepPx(axis)      screen pixels of drag per step along 'x' or 'y', or 0 if a drag that way does not step
  //   step(axis, n)     the drag passed one more step; n is +1 towards the right or down, -1 back
  //   swipe(axis, n)    a quick drag along an axis that does not step
  //   zoomable()        whether two fingers pinch right now; pinch(n): +1 as they spread, -1 as they close
  function attach(cv, h) {
    const fingers = new Map();
    let pinch = null,
      holdTimer = 0;
    const box = () => {
      const r = cv.getBoundingClientRect(),
        [W, H] = h.size();
      return { r, kx: W / Math.max(1, r.width), ky: H / Math.max(1, r.height) };
    };
    const at = (e) => {
      const { r, kx, ky } = box();
      return { x: (e.clientX - r.left) * kx, y: (e.clientY - r.top) * ky };
    };
    const free = () => [...fingers.values()].filter((f) => !f.own);
    // How many CSS pixels of drag make one step, or 0.
    const stepCss = (axis) => {
      const px = h.stepPx ? h.stepPx(axis) : 0;
      if (!px) return 0;
      const { kx, ky } = box();
      return px / (axis === 'x' ? kx : ky);
    };
    function stopHold() {
      clearTimeout(holdTimer);
      holdTimer = 0;
    }
    function onDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* capture is a nicety */
      }
      const p = at(e);
      if (h.down && h.down(p, e.pointerId)) {
        fingers.set(e.pointerId, { own: true });
        return;
      }
      const now = performance.now(),
        f = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, axis: '', steps: 0, done: false, trail: [[e.clientX, e.clientY, now]] };
      fingers.set(e.pointerId, f);
      const two = free();
      if (two.length > 1) {
        // Two fingers: a pinch where pinching zooms. No finger taps, holds or drags any more.
        stopHold();
        two.forEach((g) => (g.done = true));
        if (two.length === 2 && h.zoomable && h.zoomable()) {
          const [a, b] = two;
          pinch = { a, b, d0: Math.max(12, Math.hypot(a.x - b.x, a.y - b.y)), k: 0 };
        }
        return;
      }
      stopHold();
      holdTimer = setTimeout(() => {
        holdTimer = 0;
        if (!f.done && !f.axis && fingers.get(e.pointerId) === f && h.hold && h.hold(p)) f.done = true;
      }, HOLD);
    }
    function onMove(e) {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      if (f.own) {
        if (h.move) h.move(at(e), e.pointerId);
        return;
      }
      f.x = e.clientX;
      f.y = e.clientY;
      const now = performance.now();
      f.trail.push([f.x, f.y, now]);
      while (f.trail.length > 2 && now - f.trail[0][2] > 120) f.trail.shift();
      if (pinch && (f === pinch.a || f === pinch.b)) {
        const d = Math.max(1, Math.hypot(pinch.a.x - pinch.b.x, pinch.a.y - pinch.b.y)),
          want = Math.trunc(Math.log(d / pinch.d0) / Math.log(PINCH));
        while (pinch.k < want) (pinch.k++, h.pinch && h.pinch(1));
        while (pinch.k > want) (pinch.k--, h.pinch && h.pinch(-1));
        return;
      }
      if (f.done) return;
      const dx = f.x - f.x0,
        dy = f.y - f.y0;
      if (!f.axis) {
        if (Math.hypot(dx, dy) <= SLOP) return;
        f.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        stopHold();
      }
      const size = stepCss(f.axis);
      if (!size) return;
      // Steps follow the finger both ways, like a wheel: drag back and it steps back.
      const d = f.axis === 'x' ? dx : dy,
        want = Math.trunc(d / size);
      while (f.steps < want) (f.steps++, h.step(f.axis, 1));
      while (f.steps > want) (f.steps--, h.step(f.axis, -1));
      if (f.steps) f.stepped = true;
    }
    function onUp(e) {
      const f = fingers.get(e.pointerId);
      if (!f) return;
      fingers.delete(e.pointerId);
      const cancelled = e.type !== 'pointerup';
      if (f.own) {
        if (h.up) h.up(cancelled ? null : at(e), e.pointerId);
        return;
      }
      stopHold();
      if (pinch && (f === pinch.a || f === pinch.b)) {
        pinch = null;
        return;
      }
      if (f.done || cancelled) return;
      if (!f.axis) {
        if (h.tap) h.tap(at(e));
        return;
      }
      if (f.stepped) return;
      // A drag that ended before a full step: one step, or a swipe, if it was long enough or quick.
      const first = f.trail[0],
        dt = Math.max(1, performance.now() - first[2]),
        dx = e.clientX - f.x0,
        dy = e.clientY - f.y0,
        d = f.axis === 'x' ? dx : dy,
        v = Math.abs((f.axis === 'x' ? e.clientX - first[0] : e.clientY - first[1]) / dt),
        n = d > 0 ? 1 : -1,
        size = stepCss(f.axis);
      if (size) {
        if (Math.abs(d) >= Math.min(size * 0.4, SWIPE) || v > FLICK) h.step(f.axis, n);
      } else if ((Math.abs(d) >= SWIPE || v > FLICK) && h.swipe) h.swipe(f.axis, n);
    }
    const quiet = (e) => e.preventDefault();
    const pairs = [
      ['pointerdown', onDown],
      ['pointermove', onMove],
      ['pointerup', onUp],
      ['pointercancel', onUp],
      ['lostpointercapture', onUp],
      // Safari's own pinch would zoom the whole page.
      ['gesturestart', quiet],
      ['gesturechange', quiet],
      ['gestureend', quiet],
      ['contextmenu', quiet],
    ];
    pairs.forEach(([type, fn]) => cv.addEventListener(type, fn, { passive: false }));
    function cancel() {
      stopHold();
      // Let go of anything still held down.
      for (const [id, f] of fingers) if (f.own && h.up) h.up(null, id);
      fingers.clear();
      pinch = null;
    }
    const whenHidden = () => { if (document.hidden) cancel(); };
    window.addEventListener('blur', cancel);
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', whenHidden);
    return () => {
      cancel();
      window.removeEventListener('blur', cancel);
      window.removeEventListener('pagehide', cancel);
      document.removeEventListener('visibilitychange', whenHidden);
      pairs.forEach(([type, fn]) => cv.removeEventListener(type, fn, { passive: false }));
    };
  }

  // The handlers attach() needs, for a simulator built from scenes (sim.js and sim-lab.js). The scene on top
  // says how touch works on it (see the top of sim.js): tap(x, y), pad, point(x, y), axis and stepPx.
  // o: { W, H, top(), press(b), turn(d), held, buzz(), landed() (a finger touched down),
  //      world: what the screen does with no scene open: { pad(), tap(p), hold(p), swipe(axis, n), zoomable(), pinch(n) } }
  function scenes(o) {
    const fingers = new Map(), // pointer id -> { k: the button it holds, rub } or { point: true }
      world = o.world || {};
    const padOf = () => {
      const t = o.top();
      return t ? t.pad || '' : world.pad ? world.pad() : '';
    };
    const keyOf = (pad, x) =>
      pad === 'A' || pad === 'B' ? pad : pad === 'abc' ? 'ABC'[Math.min(2, Math.max(0, Math.floor((x * 3) / o.W)))] : x < o.W / 2 ? 'A' : 'B';
    // A key can be held by fingers on the screen, fingers on the shell and a keyboard at once.
    const caps = new Map();
    const syncKey = (k) => {
      o.held[k] = [...fingers.values()].some((f) => f.k === k);
      caps.get(k)?.classList.toggle('is-held', o.held[k]);
    };
    const hold = (id, k, rub = false) => {
      fingers.set(id, { k, rub });
      syncKey(k);
    };
    const release = (id) => {
      const f = fingers.get(id);
      fingers.delete(id);
      if (f && f.k) syncKey(f.k);
    };
    const releaseAll = () => {
      fingers.clear();
      for (const k of caps.keys()) syncKey(k);
    };
    const keyboardDown = (k, source = k) => {
      hold('keyboard-' + source, k);
      o.press(k);
    };
    return {
      keyboardDown,
      // Both a finger and a focused keyboard button stay down until released.
      bindButtons(root, on) {
        for (const cap of root.querySelectorAll('.ts-key')) {
          const k = cap.dataset.ts;
          caps.set(k, cap);
          let pointerPress = false;
          on(cap, 'pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            pointerPress = true;
            try { cap.setPointerCapture(e.pointerId); } catch { /* a synthetic event has no capture */ }
            hold(e.pointerId, k);
            if (o.buzz) o.buzz();
            o.press(k);
          });
          for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) on(cap, event, (e) => release(e.pointerId));
          on(cap, 'keydown', (e) => {
            if ((e.key !== 'Enter' && e.key !== ' ') || e.ctrlKey || e.altKey || e.metaKey) return;
            e.preventDefault();
            if (!e.repeat) keyboardDown(k, e.key.toUpperCase());
          });
          on(cap, 'blur', () => {
            release('keyboard-ENTER');
            release('keyboard- ');
          });
          on(cap, 'click', (e) => {
            const alreadyPressed = e.detail !== 0 && pointerPress;
            pointerPress = false;
            if (!alreadyPressed) o.press(k);
          });
        }
        on(document, 'keyup', (e) => release('keyboard-' + e.key.toUpperCase()));
        on(window, 'blur', releaseAll);
        on(window, 'pagehide', releaseAll);
        on(document, 'visibilitychange', () => { if (document.hidden) releaseAll(); });
        return () => { releaseAll(); caps.clear(); };
      },
      size: () => [o.W, o.H],
      down(p, id) {
        if (o.landed) o.landed();
        const pad = padOf();
        if (pad) {
          const k = keyOf(pad, p.x);
          hold(id, k, pad === 'rub');
          if (o.buzz) o.buzz();
          o.press(k);
          return true;
        }
        const t = o.top();
        if (t && t.point) {
          fingers.set(id, { point: true });
          t.point(p.x, p.y);
          return true;
        }
        return false;
      },
      move(p, id) {
        const f = fingers.get(id);
        if (!f) return;
        if (f.point) {
          const t = o.top();
          if (t && t.point) t.point(p.x, p.y);
        } else if (f.rub) {
          // Rubbing: crossing the middle lets go of one side and presses the other.
          const k = p.x < o.W / 2 - 4 ? 'A' : p.x > o.W / 2 + 4 ? 'B' : f.k;
          if (k !== f.k) {
            const was = f.k;
            f.k = k;
            syncKey(was);
            syncKey(k);
            o.press(k);
          }
        }
      },
      up(p, id) {
        release(id);
      },
      tap(p) {
        const t = o.top();
        if (!t) return world.tap && world.tap(p);
        if (!(t.tap && t.tap(p.x, p.y))) o.press('B');
      },
      hold: (p) => !o.top() && !!world.hold && !!world.hold(p),
      stepPx(axis) {
        const t = o.top();
        return t && t.axis === axis ? t.stepPx : 0;
      },
      // Things follow the finger: a list's bar moves down as the finger moves down; a row of pictures moves
      // left as the finger moves left, which brings in the next one.
      step: (axis, n) => o.turn(axis === 'y' ? n : -n),
      swipe(axis, n) {
        const t = o.top();
        if (!t) {
          if (world.swipe) world.swipe(axis, n);
        }
        // Back, as C: a swipe to the right, or downwards where sideways drags move through pictures.
        else if (n > 0 && axis === (t.axis === 'x' ? 'y' : 'x')) o.press('C');
      },
      zoomable: () => !o.top() && !!world.zoomable && world.zoomable(),
      pinch: (n) => world.pinch && world.pinch(n),
    };
  }
  return { attach, scenes };
})();
