'use strict';
// Shell simulators: the minigames. Loaded after sim.js.
// Tama Play games refill Happy; Lab games pay Gotchi Points by star rank. Which games a shell has, the
// Flags, 3 UFOs and Matching patterns, the rank thresholds and the point rewards all come from the
// guide's Play data (PLAY_MENUS, FLAG_SETS, UFO_PATTERNS, CARD_PATTERNS, SCORE_GAMES, SCORE_REWARDS).
// Screen layouts follow the device screenshots in the guide's Play page. How a game moves between those
// pictures (speeds, how many pieces, how long a round lasts) is this simulator's own reading of the manuals.
// The two-device Link games (Shooting, Hockey) need a second shell and are not simulated.
// Each game also says how touch on the screen plays it (pad, tap or point; see the top of sim.js): the
// screen's sides or thirds work as the buttons, or a finger points at what to pick or where to go.
(() => {
  const K = tamaSim.kit,
    { W, H, NAVY, GOLD, T, A, spr, put, txt, box, bar, label, push, pop, snd, tell, clamp, rnd, tick2, held } = K;
  const S = () => K.S;
  const now = () => K.time;
  const irnd = (n) => Math.floor(Math.random() * n);
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = irnd(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const speedUp = () => ({ Easy: 1, Normal: 1.2, Hard: 1.4 })[T.difficulty(S())];
  const fieldNow = () => S().field; // where the Tama is: a Kid that has just changed field is still its old field's Kid
  const anim = (s, rate = 4) => Math.floor(now() * rate) % s.n;
  const PINK = '#b0306a';
  // Which of the places along a line (their middles) is nearest to where the finger is.
  const nearest = (mids, v) => mids.reduce((best, m, i) => (Math.abs(m - v) < Math.abs(mids[best] - v) ? i : best), 0);

  /* ---------- Shared pieces ---------- */
  // The white score box in a corner, as on the device.
  function scoreBox(c, n, x = 2, y = 2) {
    put(c, 'g_box', 0, x, y);
    A.digits(c, K.fw, String(n), x + 16, y + 4, { align: 'center' });
  }
  function hearts(c, n, max = 3, x = W - 2 - max * 15, y = H - 18) {
    for (let i = 0; i < max; i++) A.draw(c, spr('gheart', i < n ? 0 : 1), 0, x + i * 15, y);
  }
  // After a Tama Play game: the Tama's reaction and the Happy gauge, as after a snack.
  function tamaResult(name, line, happy, perfect, good) {
    const full = T.played(S(), happy, perfect),
      t0 = now();
    K.act(good ? 'joy' : 'sad', 2);
    const scene = {
      busy: true,
      draw(c) {
        K.viewTama(c, { noPet: true });
        K.drawPet(c, 32, 14, { pose: K.pose(good ? 'joy' : 'sad') });
        box(c, 2, 80, W - 4, 46, 'box48');
        txt(c, line, W / 2, 83, NAVY, { align: 'center' });
        A.draw(c, spr('meter'), S().tama.happy, 0, 99);
        if (now() - t0 > 4.5) pop(scene);
      },
      press() {
        if (now() - t0 > 0.8) pop(scene);
      },
      describe: () => name + ': ' + line + '. Happy is ' + S().tama.happy + ' of 20' + (full ? ', full!' : '.'),
    };
    push(scene);
    good ? snd.good() : snd.bad();
    tell(scene.describe());
  }

  /* ---------- Lab games: card, countdown, game, stars ---------- */
  const HOW = {
    milk: 'A: move  B: feed',
    vitamin: 'A: left  B: right',
    meals: 'A: move  B: open',
    poo: 'A: up  B: down',
    dust: 'A: left  B: right',
    meteor: 'A B C: punch',
    cloud: 'Hold A to rise',
    fish: 'A: move  B: open',
    fruit: 'A: up  B: down',
    curling: 'A: left  B: right',
    escape: 'Tap A fast!',
    donuts: 'A: left  B: right',
    jump: 'A: left  B: right',
    concert: 'A: left  B: right',
    photo: 'A: move  B: turn',
  };
  // The same, for fingers on the screen.
  const HOW_TOUCH = {
    milk: 'Tap the crying baby',
    vitamin: 'Tap left or right',
    meals: 'Tap two that match',
    poo: 'Slide up and down',
    dust: 'Slide left and right',
    meteor: 'Tap where it lands',
    cloud: 'Hold to rise',
    fish: 'Tap two that match',
    fruit: 'Slide up and down',
    curling: 'Hold left or right',
    escape: 'Tap fast!',
    donuts: 'Slide left and right',
    jump: 'Tap left or right',
    concert: 'Slide left and right',
    photo: 'Tap two that match',
  };
  // Which published star thresholds a game without its own row borrows (same kind of score).
  const CUTS = { fish: 'meals', photo: 'meals', fruit: 'poo', donuts: 'poo', concert: 'poo', cloud: 'poo', jump: 'vitamin', escape: 'vitamin' };
  // Curling has eight breakable blocks on this simulator's rink.
  const rankOf = (id, score) => (id === 'curling' ? [1, 7, 8] : SCORE_GAMES[CUTS[id] || id].cuts).filter((v) => score >= v).length;
  function labResult(id, name, score, unit) {
    const s = S(),
      rank = rankOf(id, score),
      pay = SCORE_REWARDS[T.difficulty(s)][rank],
      t0 = now();
    T.earn(s, pay);
    if (rank === 3) T.bump(s, 'minigame');
    let rung = 0;
    const scene = {
      busy: true,
      draw(c) {
        const el = now() - t0,
          shown = Math.min(rank, Math.floor(el / 0.45));
        put(c, 'resultbg0', 0, 0, 0);
        const stars = spr('rank');
        A.draw(c, stars, shown, 32, 8);
        if (stars.lite && shown) K.glints(c, 44 + (shown - 1) * 20, 16, el - shown * 0.45);
        if (shown > rung) ((rung = shown), snd.step(shown * 3));
        if (id === 'cloud' && rank >= 2) put(c, 'cl_pile', 0, 16, 26);
        if (rank === 3 && el > 1.6) {
          put(c, 'cheerstars', 0, 0, 30 + (tick2() % 2));
          const s3 = spr('star3');
          A.draw(c, s3, K.reducedMotion ? 0 : anim(s3, 6), 48, 40);
        } else if (rank > 0) K.drawPet(c, 48, 42, { small: true, pose: K.pose('joy'), noShadow: true });
        else put(c, 'g_face1', 0, 52, 46);
        box(c, 6, 82, W - 12, 42, 'box48');
        put(c, rank > 0 ? 'g_face0' : 'g_face1', 0, 11, 91);
        txt(c, score + ' ' + unit, W / 2 + 6, 85, NAVY, { align: 'center' });
        const payStr = '+' + pay + ' G';
        put(c, 'gcoin', 0, Math.round(W / 2 + 6 - K.txtW(payStr) / 2) - 14, 100);
        txt(c, payStr, W / 2 + 10, 100, PINK, { align: 'center' });
        if (!SCORE_GAMES[id]) label(c, 'Practice rank', W / 2, 66, { align: 'center' });
      },
      press() {
        if (now() - t0 > 1.2) pop(scene);
      },
      describe: () => name + ': ' + score + ' ' + unit + ', ' + rank + ' of 3 ' + (SCORE_GAMES[id] ? 'stars' : 'practice stars') + '. Plus ' + pay + ' Gotchi Points. Press B.',
    };
    push(scene);
    rank ? snd.good() : snd.bad();
    tell(scene.describe());
  }
  // A Lab game's picture, on its card and in the Mini Games list. Device graphics have one of the device's own;
  // guide graphics show the game itself: a still set out by the game's pose(), drawn small and kept moving by its
  // own animations. Only its draw() is called, which makes no sound and says nothing. TOP: which 72 of its 128
  // rows show.
  const stills = new Map();
  const TOP = { milk: 22, vitamin: 40, jump: 40, meals: 4, fish: 4, photo: 4, poo: 26, fruit: 26, dust: 28, meteor: 40, cloud: 26, curling: 22, escape: 20, donuts: 28, concert: 30 };
  function picture(c, id, y) {
    if (!spr('th_' + id).lite || !LAB_GAMES[id]) return put(c, 'th_' + id, 0, 0, y);
    let p = stills.get(id);
    if (!p || p.fw !== K.fw) {
      const g = LAB_GAMES[id]();
      if (g.pose) g.pose();
      p = { g, fw: K.fw, m: A.mk(128, 128) };
      stills.set(id, p);
    }
    p.m.c.clearRect(0, 0, 128, 128);
    p.g.draw(p.m.c, 2);
    c.drawImage(p.m.cv, 0, TOP[id] || 28, 128, 72, 0, y, 128, 72);
    // a rim, as round a picture
    c.fillStyle = 'rgba(255,255,255,.9)';
    c.fillRect(0, y, 128, 1);
    c.fillRect(0, y + 71, 128, 1);
    c.fillStyle = 'rgba(18,18,122,.35)';
    c.fillRect(0, y + 1, 128, 1);
  }
  function labGame(id, make) {
    const name = PLAY_GAMES[id][0],
      nameLines = A.wrapText(K.fw, name, W - 18).slice(0, 2);
    let phase = 'card',
      t0 = now(),
      g = null;
    const scene = {
      busy: true,
      // Touch goes to the game once the card is gone (a finger can be ready during the countdown);
      // on the card, a tap starts it.
      get pad() {
        return phase !== 'card' && g.pad ? g.pad : '';
      },
      get point() {
        return phase !== 'card' && g.point ? g.point : null;
      },
      get game() {
        return g; // for tools/check-touch.py
      },
      tap(x, y) {
        if (phase === 'card') return false;
        if (phase === 'play' && g.tap) g.tap(x, y);
        return true;
      },
      update(dt) {
        if (phase === 'count' && now() - t0 >= 3) {
          phase = 'play';
          g.t0 = now();
          tell(name + '. ' + HOW[id] + (K.touchy ? '. ' + HOW_TOUCH[id] + '.' : '.'));
        } else if (phase === 'play') {
          g.update(dt, now() - g.t0);
          if (g.over) {
            pop(scene);
            labResult(id, name, g.score, g.unit);
          }
        }
      },
      draw(c) {
        if (phase === 'card') {
          put(c, 'resultbg0', 0, 0, 0);
          picture(c, id, 2);
          box(c, 1, 76, W - 2, 51, 'box48');
          nameLines.forEach((ln, i) => txt(c, ln, W / 2, 79 + i * 13, NAVY, { align: 'center' }));
          txt(c, (K.touchy && HOW_TOUCH[id]) || HOW[id], W / 2, 108, PINK, { align: 'center' });
          return;
        }
        g.draw(c, phase === 'play' ? now() - g.t0 : 0);
        if (phase === 'count') A.draw(c, spr('count'), 2 - Math.floor(now() - t0), 48, 40);
      },
      press(b) {
        if (phase === 'card') {
          if (b === 'C') return (snd.back(), pop(scene));
          phase = 'count';
          t0 = now();
          g = make();
          snd.ok();
          tell('3, 2, 1…');
        } else if (phase === 'play' && g.press) g.press(b);
      },
      turn(d) {
        if (phase === 'play' && g.turn) g.turn(d);
      },
      describe: () => name + '. ' + PLAY_GAMES[id][1] + ' ' + PLAY_GAMES[id][2] + ' Press B to start, C to go back.',
    };
    push(scene);
    tell(scene.describe());
  }

  /* ================= Tama Play ================= */

  // Flags: copy the flags once they settle. A raises white (left), B raises red (right), both for both, none for none.
  // The feints and answers are the device's own ten-round sets from the guide.
  tamaSim.games.flags = () => {
    const s = S(),
      set = FLAG_SETS[s.flag % FLAG_SETS.length];
    s.flag++;
    let round = 0,
      wins = 0,
      t0 = now(),
      phase = 'ready',
      a = false,
      b = false,
      beat = -1,
      ok = false;
    const STEP = 0.36;
    const plan = () => ({ feints: FLAG_FEINTS[set[round][0]] || [], answer: set[round][1] });
    const has = (name, side) => name === 'Both' || name === side;
    const scene = {
      busy: true,
      pad: 'lr', // the left of the screen raises the white flag, the right the red one; two fingers, both
      draw(c) {
        K.viewTama(c, { noPet: true });
        scoreBox(c, wins);
        const p = plan(),
          el = now() - t0;
        let left = false,
          right = false;
        if (phase === 'ready') {
          if (el > 0.7) ((phase = 'feint'), (t0 = now()), (beat = -1));
        } else if (phase === 'feint') {
          const i = Math.floor(el / STEP);
          if (i < p.feints.length) {
            const on = el % STEP < STEP * 0.62;
            left = on && has(p.feints[i], 'Left');
            right = on && has(p.feints[i], 'Right');
            if (i !== beat) ((beat = i), snd.step(i));
          } else {
            phase = 'answer';
            t0 = now();
            a = b = false;
            snd.ok();
          }
        } else {
          left = 'LT'.includes(p.answer);
          right = 'RT'.includes(p.answer);
          if (phase === 'answer' && el > Math.max(0.85, 1.4 - round * 0.05)) {
            ok = a === left && b === right;
            if (ok) wins++;
            ok ? snd.good() : snd.no();
            phase = 'mark';
            t0 = now();
            tell((ok ? 'Right. ' : 'Wrong. ') + 'It was ' + FLAG_ACTIONS[p.answer].split(' · ')[0].toLowerCase() + '.');
          } else if (phase === 'mark' && el > 0.9) {
            if (!ok || ++round >= set.length) {
              pop(scene);
              return tamaResult('Flags', wins + ' of ' + set.length, flagHappy(wins), wins === set.length, wins >= 5);
            }
            phase = 'ready';
            t0 = now();
          }
        }
        const mark = phase === 'mark';
        K.drawPet(c, 32, 44, { pose: { b: left && right ? 3 : left || right ? 10 : mark && !ok ? 9 : 0, e: mark ? (ok ? 2 : 3) : 0, m: mark ? (ok ? 1 : 2) : 3 }, noMark: true });
        A.draw(c, spr('g_flag', 1), left ? 2 : 1, 0, left ? 34 : 70, true);
        A.draw(c, spr('g_flag', 0), right ? 2 : 1, 80, right ? 34 : 70);
        if (phase === 'answer' || mark) {
          if (a) label(c, 'A', 14, 110, { color: GOLD });
          if (b) label(c, 'B', 108, 110, { color: GOLD });
        }
        if (mark) put(c, ok ? 'e_note' : 'e_sweat', tick2() % 2, 92, 26);
      },
      press(k) {
        if (k !== 'A' && k !== 'B') return;
        if (phase === 'feint') {
          ok = false;
          phase = 'mark';
          t0 = now();
          snd.no();
          tell('Too soon. Wait until the flags settle.');
          return;
        }
        if (phase !== 'answer') return;
        // An overlapping second press completes the chord. A later tap cannot change the first answer.
        if (a || b) {
          if (!((a && k === 'B' && held.A) || (b && k === 'A' && held.B))) return;
        }
        a = k === 'A' || held.A;
        b = k === 'B' || held.B;
        snd.key();
      },
      describe: () =>
        'Flags, round ' + Math.min(10, round + 1) + ' of 10. When the flags settle: A for the white flag on the left, B for the red flag on the right, both, or neither.',
    };
    push(scene);
    tell(scene.describe());
  };

  // 3 UFOs: one UFO picks up the Tama. Follow it through the shuffle, then choose: A moves, B confirms.
  // Where it ends up each time follows the device's fifteen fixed runs from the guide.
  tamaSim.games.ufos = () => {
    const s = S(),
      run = UFO_PATTERNS[s.ufo % UFO_PATTERNS.length];
    s.ufo++;
    const SLOT = [-2, 40, 82],
      UY = 22;
    let round = 0,
      wins = 0,
      phase = 'beam',
      t0 = now(),
      order = [0, 1, 2], // order[slot] = which UFO sits there
      holder = 1,
      swaps = [],
      done = 0,
      cursor = 1,
      picked = -1;
    const answer = () => 'LMR'.indexOf(run[round]);
    const dur = () => Math.max(0.26, 0.5 - round * 0.09);
    function planRound() {
      order = [0, 1, 2];
      holder = irnd(3);
      swaps = [];
      let pos = holder;
      for (let i = 0; i < 4 + round * 2; i++) {
        const x = irnd(3),
          y = (x + 1 + irnd(2)) % 3;
        swaps.push([x, y]);
        pos = pos === x ? y : pos === y ? x : pos;
      }
      if (pos !== answer()) swaps.push([pos, answer()]);
      phase = 'beam';
      t0 = now();
      done = 0;
      cursor = 1;
      picked = -1;
    }
    planRound();
    const commit = (upTo) => {
      for (; done < upTo; done++) {
        const [x, y] = swaps[done];
        [order[x], order[y]] = [order[y], order[x]];
      }
    };
    const scene = {
      busy: true,
      draw(c) {
        K.viewTama(c, { noPet: true, wide: true });
        const el = now() - t0,
          ufo = spr('g_ufosm'),
          xs = [0, 0, 0],
          ys = [UY, UY, UY];
        if (phase === 'beam') {
          put(c, 'g_beam', 0, SLOT[holder], 44);
          const lift = clamp((el - 0.5) / 1.1, 0, 1);
          c.globalAlpha = 1 - lift * 0.8;
          K.drawPet(c, SLOT[holder] + 8, 92 - lift * 56, { small: true, pose: { b: 3, e: 3, m: 3 }, noMark: true, noShadow: true });
          c.globalAlpha = 1;
          if (el > 1.9) ((phase = 'shuffle'), (t0 = now()), snd.zoom(true));
        }
        if (phase === 'shuffle') {
          const i = Math.floor((now() - t0) / dur());
          if (i >= swaps.length) {
            commit(swaps.length);
            phase = 'pick';
            tell('Which UFO has your Tama? A moves, B chooses.');
          } else {
            if (i > done) snd.step(i);
            commit(i);
          }
        }
        order.forEach((u, slot) => (xs[u] = SLOT[slot]));
        if (phase === 'shuffle' && done < swaps.length) {
          const [x, y] = swaps[done],
            p = ((now() - t0) % dur()) / dur(),
            arc = Math.sin(p * Math.PI) * 10;
          xs[order[x]] = SLOT[x] + (SLOT[y] - SLOT[x]) * p;
          xs[order[y]] = SLOT[y] + (SLOT[x] - SLOT[y]) * p;
          ys[order[x]] = UY - arc;
          ys[order[y]] = UY + arc;
        }
        if (phase === 'show') {
          const at = answer(),
            down = clamp((el - 0.3) / 0.9, 0, 1);
          put(c, 'g_beam', 0, SLOT[at], 44);
          c.globalAlpha = 0.2 + down * 0.8;
          K.drawPet(c, SLOT[at] + 8, 36 + down * 56, { small: true, pose: picked === at ? { b: 3, e: 2, m: 1 } : { b: 9, e: 3, m: 2 }, noMark: true, noShadow: true });
          c.globalAlpha = 1;
          if (el > 2.2) {
            if (++round >= 3) {
              pop(scene);
              return tamaResult('3 UFOs', wins + ' of 3', ufoHappy(wins), wins === 3, wins >= 2);
            }
            planRound();
          }
        }
        for (let u = 0; u < 3; u++) A.draw(c, ufo, 0, xs[u], ys[u] + (phase === 'pick' && tick2() % 2 ? 1 : 0));
        if (phase === 'pick' && (K.reducedMotion || Math.floor(now() * 4) % 4)) put(c, 'g_up', 0, SLOT[cursor] + 12, 50);
      },
      press(b) {
        if (phase !== 'pick') return;
        if (b === 'A') scene.turn(1);
        else if (b === 'B') {
          picked = cursor;
          phase = 'show';
          t0 = now();
          if (picked === answer()) (wins++, snd.good());
          else snd.no();
          tell(picked === answer() ? 'Found it!' : 'Not that one. It was the ' + ['left', 'middle', 'right'][answer()] + ' one.');
        }
      },
      turn(d) {
        if (phase !== 'pick') return;
        cursor = (cursor + d + 3) % 3;
        snd.key();
        tell(['Left', 'Middle', 'Right'][cursor]);
      },
      // Touch: tap the UFO.
      tap(x) {
        if (phase !== 'pick') return true;
        cursor = nearest(SLOT.map((v) => v + 24), x);
        scene.press('B');
        return true;
      },
      describe: () => '3 UFOs, round ' + Math.min(3, round + 1) + ' of 3. A UFO picks up your Tama and the three swap places. Follow it, then choose with A and B.',
    };
    push(scene);
    tell(scene.describe());
  };

  // Arrows: guess which way the Tama will turn. A is left, B is right.
  tamaSim.games.arrows = () => {
    let round = 0,
      wins = 0,
      phase = 'ask',
      t0 = now(),
      dir = 0,
      guess = 0,
      told = false;
    const ROUNDS = 5;
    const scene = {
      busy: true,
      pad: 'lr', // tap the left or the right of the screen
      draw(c) {
        K.viewTama(c, { noPet: true });
        scoreBox(c, wins);
        const el = now() - t0,
          arrow = spr('g_arrow');
        if (phase === 'ask') {
          K.drawPet(c, 32, 30, { pose: { b: tick2() % 2, e: 0, m: 0 }, noMark: true });
          const bob = tick2() % 2;
          A.draw(c, arrow, 0, 2 - bob, 78);
          A.draw(c, arrow, 0, 78 + bob, 78, true);
          return;
        }
        const ok = dir === guess,
          shown = el > 0.6;
        if (shown && !told) {
          told = true;
          ok ? snd.good() : snd.no();
          tell('It turned ' + (dir < 0 ? 'left' : 'right') + '. ' + (ok ? 'Right!' : 'Wrong.'));
        }
        K.drawPet(c, 32 + (shown ? Math.min(12, (el - 0.6) * 40) * dir : 0), 30, {
          pose: shown ? { b: 12, e: ok ? 2 : 0, m: ok ? 1 : 0 } : { b: 4, e: 7, m: 0 },
          flip: shown && dir > 0,
          noMark: true,
        });
        A.draw(c, arrow, 0, guess < 0 ? 2 : 78, 78, guess > 0);
        if (shown) put(c, ok ? 'e_note' : 'e_sweat', tick2() % 2, guess < 0 ? 96 : 16, 80);
        if (el > 1.8) {
          if (++round >= ROUNDS) {
            pop(scene);
            return tamaResult('Arrows', wins + ' of ' + ROUNDS, wins * 2, wins === ROUNDS, wins >= 3);
          }
          phase = 'ask';
          tell('Round ' + (round + 1) + '. A for left, B for right.');
        }
      },
      press(b) {
        if (phase !== 'ask' || (b !== 'A' && b !== 'B')) return;
        guess = b === 'A' ? -1 : 1;
        dir = Math.random() < 0.5 ? -1 : 1;
        if (dir === guess) wins++;
        phase = 'show';
        told = false;
        t0 = now();
        snd.key();
      },
      describe: () => 'Arrows. Guess which way your Tama will turn: A for left, B for right.',
    };
    push(scene);
    tell(scene.describe());
  };

  // Catch: press B when the moving marker reaches the target at the right end of the gauge.
  tamaSim.games.catch = () => {
    let round = 0,
      wins = 0,
      t0 = now(),
      phase = 'aim',
      hit = false,
      at = 0;
    const ROUNDS = 5;
    const mark = () => {
      const p = ((now() - t0) * (0.85 + round * 0.22)) % 2;
      return p < 1 ? p : 2 - p;
    };
    const scene = {
      busy: true,
      pad: 'B', // the whole screen is B, the moment a finger lands
      draw(c) {
        K.viewTama(c, { noPet: true });
        scoreBox(c, wins);
        const el = now() - t0,
          m = phase === 'aim' ? mark() : at,
          ball = spr('ca_ball');
        K.drawPet(c, 32, 26, { pose: phase === 'done' && el > 0.5 ? (hit ? { b: 3, e: 2, m: 1 } : { b: 9, e: 3, m: 2 }) : { b: tick2() % 2 ? 10 : 0, e: 0, m: 1 }, noMark: true });
        if (phase === 'done') {
          // The ball flies from the front of the screen towards the Tama, shrinking as it goes.
          const p = clamp(el / 0.5, 0, 1),
            away = hit || p < 1 ? 0 : el - 0.5;
          if (p < 1 || !hit) A.draw(c, ball, Math.min(5, Math.floor(p * 6)), 32 + away * 60, 70 - p * 44 + away * 50);
          if (el > 1.5) {
            if (++round >= ROUNDS) {
              pop(scene);
              return tamaResult('Catch', wins + ' of ' + ROUNDS, wins * 2, wins === ROUNDS, wins >= 3);
            }
            phase = 'aim';
            t0 = now();
          }
        }
        put(c, 'ca_gauge', 0, 0, 96);
        A.draw(c, spr('ca_mark', phase === 'done' && !hit ? 1 : 0), 0, 2 + Math.round(m * 108), 92);
      },
      press(b) {
        if (phase !== 'aim' || b !== 'B') return;
        at = mark();
        hit = at >= 0.86;
        if (hit) (wins++, snd.good());
        else snd.no();
        phase = 'done';
        t0 = now();
        tell(hit ? 'Caught!' : 'Missed.');
      },
      describe: () => 'Catch, throw ' + Math.min(ROUNDS, round + 1) + ' of ' + ROUNDS + '. Press B when the marker reaches the red end of the gauge.',
    };
    push(scene);
    tell(scene.describe());
  };

  // Matching: the Tama turns one card over. All three flash open; pick the other card with the same picture.
  // The positions follow the device's card cycle from the guide.
  tamaSim.games.matching = () => {
    const POS = { L: 0, M: 1, R: 2 },
      XS = [16, 48, 80],
      CY = 74,
      s = S();
    let round = 0,
      wins = 0,
      t0 = now(),
      phase = 'show',
      faces = [1, 1, 2],
      first = 1,
      match = 0,
      cursor = 0,
      picked = -1;
    function deal() {
      const p = CARD_PATTERNS[s.card % CARD_PATTERNS.length];
      s.card++;
      first = POS[p[0]];
      match = POS[p[1]];
      const pic = 1 + irnd(6),
        other = 1 + ((pic + irnd(5)) % 6);
      faces = [0, 1, 2].map((i) => (i === first || i === match ? pic : other));
      cursor = [0, 1, 2].find((i) => i !== first);
      picked = -1;
      phase = 'show';
      t0 = now();
    }
    deal();
    const scene = {
      busy: true,
      draw(c) {
        K.viewTama(c, { noPet: true, wide: true });
        scoreBox(c, wins);
        const el = now() - t0,
          cards = spr('g_cards'),
          won = picked === match;
        K.drawPet(c, 32, 12, { pose: phase === 'done' ? (won ? { b: 3, e: 2, m: 1 } : { b: 9, e: 3, m: 2 }) : { b: tick2() % 2, e: 0, m: 1 }, noMark: true, noShadow: true });
        put(c, 'g_table', 0, 0, 64);
        for (let i = 0; i < 3; i++) {
          const open = i === first ? el > 0.5 : phase === 'show' ? el > 1.3 && el < 2.6 : phase === 'done';
          A.draw(c, cards, open ? faces[i] : 0, XS[i], CY);
        }
        A.draw(c, spr('g_frame', 1), 0, XS[first], CY - 8);
        if (phase === 'show' && el > 2.9) ((phase = 'pick'), tell('Which card matches? A moves, B chooses.'));
        if (phase === 'pick' || phase === 'done') {
          const at = phase === 'pick' ? cursor : picked;
          A.draw(c, spr('g_frame', 0), 0, XS[at], CY - 8);
          if (phase === 'pick' && (K.reducedMotion || Math.floor(now() * 4) % 4)) put(c, 'g_up', 0, XS[at] + 4, CY + 28);
        }
        if (phase === 'done' && el > 1.5) {
          if (++round >= 3) {
            pop(scene);
            return tamaResult('Matching', wins + ' of 3', ufoHappy(wins), wins === 3, wins >= 2);
          }
          deal();
        }
      },
      press(b) {
        if (phase !== 'pick') return;
        if (b === 'A') scene.turn(1);
        else if (b === 'B') {
          picked = cursor;
          phase = 'done';
          t0 = now();
          if (picked === match) (wins++, snd.good());
          else snd.no();
          tell(picked === match ? 'A match!' : 'No match.');
        }
      },
      turn() {
        if (phase !== 'pick') return;
        cursor = [0, 1, 2].filter((i) => i !== first).find((i) => i !== cursor);
        snd.key();
        tell(['Left', 'Middle', 'Right'][cursor] + ' card.');
      },
      // Touch: tap the card that matches (not the framed one).
      tap(x) {
        const i = nearest(XS.map((v) => v + 16), x);
        if (phase === 'pick' && i !== first) {
          cursor = i;
          scene.press('B');
        }
        return true;
      },
      describe: () => 'Matching, round ' + Math.min(3, round + 1) + ' of 3. Watch the cards turn over, then pick the one that matches the framed card.',
    };
    push(scene);
    tell(scene.describe());
  };

  // Walking and Shirotamas: the trail scrolls towards you; turn the dial (or press A and B) to change lane.
  // Walking ends at the treasure. In Shirotamas, the ones you find line up behind your Tama; a ghost scares one away.
  function trail(kind) {
    const fid = fieldNow(),
      LANES = [26, 45, 64, 83, 102],
      walking = kind === 'walking',
      LEN = walking ? 1500 : 1900,
      PY = 62;
    let lane = 2,
      x = 64,
      dist = 0,
      things = [],
      nextAt = 60,
      lives = 3,
      found = 0,
      hurt = -9,
      goalOut = false,
      treasure = false,
      collectedAt = -1,
      over = 0;
    const past = [];
    const scene = {
      busy: true,
      update(dt) {
        if (over) {
          if (now() - over > 1.4) {
            pop(scene);
            if (walking) tamaResult('Walking', treasure ? 'Treasure!' : 'Turned back', treasure ? 4 + lives * 2 : 1, treasure && lives === 3, treasure);
            else tamaResult('Shirotamas', found + ' found', Math.min(10, found), found >= 10, found >= 4);
          }
          return;
        }
        const v = (44 + dist / 55) * dt;
        dist += v;
        x += (LANES[lane] - x) * Math.min(1, dt * 14);
        past.unshift(x);
        if (past.length > 90) past.pop();
        if (dist > nextAt && dist < LEN - 130) {
          nextAt = dist + rnd(30, 56);
          const r = Math.random(),
            k = !walking && r < 0.42 ? 'shiro' : r < 0.78 ? 'ghost' : 'block';
          things.push({ k, lane: irnd(5), y: -30, sway: rnd(6.3) });
        }
        if (!goalOut && dist >= LEN - 120) {
          goalOut = true;
          if (walking) things.push({ k: 'goal', lane: 2, y: -30, sway: 0 });
        }
        for (const o of things) {
          o.y += v;
          o.x = LANES[o.lane] + (o.k === 'ghost' ? Math.sin(now() * 2.2 + o.sway) * 16 : 0);
          if (o.gone || Math.abs(o.y - PY) > 13 || Math.abs(o.x - x) > 14) continue;
          if (o.k === 'shiro') {
            o.gone = true;
            found++;
            collectedAt = now();
            snd.coin();
            tell(found + ' found.');
          } else if (o.k === 'goal') {
            treasure = true;
            over = now();
            snd.evolve();
          } else if (now() - hurt > 1.2) {
            hurt = now();
            snd.no();
            if (walking) {
              if (--lives <= 0) over = now();
            } else if (found > 0) found--;
            if (o.k === 'ghost') o.gone = true;
          }
        }
        things = things.filter((o) => !o.gone && o.y < 160);
        if (!over && dist >= LEN) over = now();
      },
      draw(c) {
        const off = Math.floor(dist) % 128,
          floor = A.field.walk(K.fw, fid, 0),
          block = A.field.walk(K.fw, fid, 1);
        A.draw(c, floor, 0, 0, off - 128);
        A.draw(c, floor, 0, 0, off);
        // The edge of the trail: a row of trees (or rocks, or ice) down both sides.
        for (let i = 0; i < 5; i++) {
          const y = ((i * 46 + Math.floor(dist)) % 230) - 70;
          A.draw(c, block, 0, -38, y);
          A.draw(c, block, 0, 102, y + 20, true);
        }
        const shiro = spr('s_shiro'),
          ghost = A.field.walk(K.fw, fid, 2);
        const drawn = things.slice().sort((p, q) => p.y - q.y);
        const tama = () => {
          const blink = !K.reducedMotion && now() - hurt < 1.2 && Math.floor(now() * 10) % 2;
          for (let i = Math.min(found, 4); i >= 1; i--) A.draw(c, shiro, anim(shiro, 6), (past[i * 9] || x) - 16, PY - 16 + i * 13);
          const won = over && (!walking || treasure);
          if (!blink)
            K.drawPet(c, x - 16, PY - 26, {
              small: true,
              pose: won ? { b: 3, e: 2, m: 1 } : now() - hurt < 0.6 ? { b: 9, e: 6, m: 2 } : { b: Math.floor(now() * 6) % 2 ? 12 : 0, e: 0, m: 1 },
              noMark: true,
            });
        };
        let done = false;
        for (const o of drawn) {
          if (!done && o.y > PY) ((done = true), tama());
          if (o.k === 'block') A.draw(c, block, 0, o.x - 32, o.y - 46);
          else if (o.k === 'ghost') A.draw(c, ghost, 0, o.x - 16, o.y - 18 + Math.round(Math.sin(now() * 5 + o.sway)));
          else if (o.k === 'shiro') A.draw(c, shiro, anim(shiro, 4), o.x - 16, o.y - 18);
          else A.draw(c, A.field.walk(K.fw, fid, 3), 0, o.x - 16, o.y - 18);
        }
        if (!done) tama();
        if (shiro.lite) K.glints(c, x, PY - 23, now() - collectedAt);
        if (walking) hearts(c, lives, 3, 2, 2);
        else scoreBox(c, found);
        const gone = clamp(dist / LEN, 0, 1);
        bar(c, W - 6, 4, 4, 60, 'rgba(255,255,255,.7)');
        bar(c, W - 6, 4 + Math.round(60 * (1 - gone)), 4, Math.max(2, Math.round(60 * gone)), '#f08a38');
      },
      press(b) {
        if (b === 'A') scene.turn(-1);
        else if (b === 'B') scene.turn(1);
      },
      turn(d) {
        lane = clamp(lane + d, 0, 4);
        snd.key();
      },
      // Touch: the Tama walks in the lane under the finger.
      point(px) {
        const k = nearest(LANES, px);
        if (k !== lane) ((lane = k), snd.key());
      },
      describe: () =>
        walking
          ? 'Walking. Turn the dial, or press A and B, to steer around ghosts and trees. Reach the treasure.'
          : 'Shirotamas. Turn the dial, or press A and B, to pick up Shirotamas and steer clear of ghosts.',
    };
    push(scene);
    tell(scene.describe());
  }
  tamaSim.games.walking = () => trail('walking');
  tamaSim.games.shirotamas = () => trail('shirotamas');

  /* ================= Lab minigames ================= */

  // Feeding Baby Milk: one baby cries. Move the bottle to it with A and feed with B, ten times, before time runs out.
  const milk = () => {
    const XS = [-2, 40, 82],
      YS = [26, 76],
      LIMIT = 30 / speedUp();
    let at = 0,
      cry = irnd(6),
      cheer = -1,
      cheerAt = -9,
      lost = 0;
    const g = {
      score: 0,
      unit: 'feeds',
      over: false,
      left: LIMIT,
      update(dt, el) {
        g.left = LIMIT - el - lost;
        if (g.left <= 0 || g.score >= 10) g.over = true;
      },
      draw(c) {
        put(c, 'm_floor', 0, 0, 32);
        put(c, 'm_room', 0, 0, 0);
        put(c, 'm_shelf', 0, 0, 58);
        put(c, 'm_shelf2', 0, 0, 96);
        for (let i = 0; i < 6; i++) {
          const f = i === cheer && now() - cheerAt < 1 ? 3 : i === cry ? (Math.floor(now() * 5) % 2 ? 2 : 4) : (tick2() + i) % 5 === 0 ? 1 : 0;
          A.draw(c, spr('m_baby', i), f, XS[i % 3], YS[Math.floor(i / 3)]);
        }
        if (cheer >= 0 && spr('m_bottle').lite) K.glints(c, XS[cheer % 3] + 19, YS[Math.floor(cheer / 3)] + 7, now() - cheerAt, '#fc99ad');
        A.draw(c, spr('m_bottle'), now() - cheerAt < 0.5 ? 1 : 0, XS[at % 3] + 28, YS[Math.floor(at / 3)] + 26 + (tick2() % 2));
        scoreBox(c, g.score);
        scoreBox(c, Math.max(0, Math.ceil(g.left)), W - 34);
      },
      press(b) {
        if (b === 'A') g.turn(1);
        else if (b === 'B') {
          if (at === cry) {
            g.score++;
            cheer = at;
            cheerAt = now();
            snd.good();
            let next = cry;
            while (next === cry) next = irnd(6);
            cry = next;
            tell(g.score + ' fed.');
          } else {
            lost += 1.5; // the wrong baby costs time
            snd.no();
          }
        }
      },
      turn(d) {
        at = (at + d + 6) % 6;
        snd.key();
      },
      // Touch: tap a baby to feed it.
      tap(x, y) {
        at = (y < 74 ? 0 : 3) + nearest(XS.map((v) => v + 24), x);
        g.press('B');
      },
    };
    return g;
  };

  // Delivering Vitamin and Bouncy Space Jump: climb from one drifting landing to the next. A hops up and to the
  // left, B up and to the right. Miss the landing, or ride one off the edge, and you float back down.
  const hop = (space = false) => {
    // Neon uses this jumping motion in space. Use its visitor-loaded parts when available.
    const spaceArt = {
      v_bg: 'jumpSky', v_hero: 'jumpPilot', v_imp: 'jumpRock', v_pill: 'jumpBeacon',
      v_bubble: 'jumpMoon', v_cell: 'jumpRing', v_fluff: 'jumpStar',
    };
    const role = (name) => {
      const part = spr(name);
      return space && part.lite ? A.lite(spaceArt[name], part.w, part.h, part.n) : part;
    };
    const ROWS = 20,
      GAP = 34,
      sp = speedUp(),
      SPAN = 204,
      LIMIT = 50 / sp;
    const rows = [];
    for (let i = 0; i <= ROWS; i++) {
      const n = i < 12 ? 3 : 2;
      rows.push({
        v: i === 0 || i === ROWS ? 0 : (13 + i * 0.8 + rnd(5)) * sp * (i % 2 ? 1 : -1),
        xs: i === 0 || i === ROWS ? [64] : Array.from({ length: n }, (_, k) => (k * SPAN) / n + rnd(-8, 8)),
        look: i === ROWS ? 'v_pill' : i % 5 === 2 ? 'v_bubble' : i % 7 === 5 ? 'v_cell' : 'v_fluff',
        imp: i > 5 && i < ROWS && i % 3 === 0 ? rnd(SPAN) : -1,
      });
    }
    const px = (r, k, t) => (r.v ? ((((r.xs[k] + r.v * t) % SPAN) + SPAN) % SPAN) - 38 : r.xs[k]);
    const impX = (r, t) => ((((r.imp - r.v * 1.4 * t) % SPAN) + SPAN) % SPAN) - 38;
    let row = 0,
      plat = 0,
      x = 64,
      cam = 0,
      jump = null, // { from, to, t }
      fall = 0,
      lives = 3,
      t = 0;
    const g = {
      score: 0,
      unit: '%',
      over: false,
      pad: 'lr', // the left of the screen hops left, the right hops right
      update(dt, el) {
        t = el;
        cam += (row - cam) * Math.min(1, dt * 6);
        if (fall) {
          if (now() - fall > 1.1) {
            fall = 0;
            if (lives <= 0) return (g.over = true);
            // Back on the landing of the same row that is nearest the middle.
            const r = rows[row];
            plat = r.xs.map((_, k) => k).sort((p, q) => Math.abs(px(r, p, t) - 64) - Math.abs(px(r, q, t) - 64))[0];
          }
          return;
        }
        if (jump) {
          jump.t += dt / 0.32;
          if (jump.t >= 1) {
            const r = rows[row + 1],
              k = r.xs.findIndex((_, i) => Math.abs(px(r, i, t) - jump.to) <= 17),
              hitImp = r.imp >= 0 && Math.abs(impX(r, t) - jump.to) < 13;
            x = jump.to;
            jump = null;
            if (k < 0 || hitImp) return miss();
            row++;
            plat = k;
            snd.step(row);
            g.score = Math.round((row / ROWS) * 100);
            if (row >= ROWS) ((g.over = true), snd.evolve());
          }
          return;
        }
        const r = rows[row];
        x = px(r, plat, t);
        if (x < 4 || x > 124 || (r.imp >= 0 && Math.abs(impX(r, t) - x) < 12)) return miss();
        if (el > LIMIT) g.over = true;
      },
      draw(c, el) {
        const scroll = Math.floor(cam * GAP) % 128,
          bg = role('v_bg');
        A.draw(c, bg, 0, 0, scroll - 128);
        A.draw(c, bg, 0, 0, scroll);
        const sy = (i) => Math.round(98 - (i - cam) * GAP);
        if (!space && sy(ROWS) > -24 && sy(ROWS) < H + 32) put(c, 'v_chute', 0, 32, sy(ROWS) - 44);
        for (let i = Math.max(0, Math.floor(cam) - 1); i <= Math.min(ROWS, Math.ceil(cam) + 4); i++) {
          const r = rows[i],
            s = role(r.look);
          r.xs.forEach((_, k) => A.draw(c, s, anim(s, 3), px(r, k, t) - s.w / 2, sy(i) - s.h / 2 + 4));
          if (r.imp >= 0) {
            const hazard = role('v_imp');
            A.draw(c, hazard, anim(hazard, 5), impX(r, t) - 12, sy(i) - 22);
          }
        }
        let hx = x,
          hy = sy(row),
          f = Math.floor(now() * 3) % 5 === 0 ? 4 : 0;
        if (jump) {
          hx = jump.from + (jump.to - jump.from) * jump.t;
          hy = sy(row) - GAP * jump.t - Math.sin(jump.t * Math.PI) * 10;
          f = 1;
        }
        if (fall) {
          hy = sy(row) - GAP + (now() - fall) * 60;
          f = 2;
        }
        A.draw(c, role('v_hero'), f, hx - 32, hy - 52);
        put(c, 'v_bar', 0, 2, 0);
        put(c, 'v_mark', 0, 2, 116 - Math.round((row / ROWS) * 112));
        hearts(c, lives, 3, W - 47, 2);
        const left = clamp(1 - el / LIMIT, 0, 1);
        bar(c, 14, H - 6, 66, 4, 'rgba(255,255,255,.8)');
        bar(c, 14, H - 6, Math.round(66 * left), 4, '#39c6c0');
      },
      press(b) {
        if (jump || fall || (b !== 'A' && b !== 'B')) return;
        jump = { from: x, to: x + (b === 'A' ? -22 : 22), t: 0 };
        snd.key();
      },
      turn(d) {
        g.press(d < 0 ? 'A' : 'B');
      },
    };
    function miss() {
      lives--;
      fall = now();
      snd.no();
      tell(lives > 0 ? 'Missed! ' + lives + ' left.' : 'Out of tries.');
    }
    return g;
  };

  // Matching Meals, Fish Matching and Photo Match: 15 places hold seven pairs and one odd one out.
  // Meals shows everything first; the other two start covered. A (or the dial) moves, B opens.
  const pairs = (cfg) => () => {
    const kinds = shuffle(Array.from({ length: cfg.kinds }, (_, i) => i)),
      deck = [];
    for (let k = 0; k < 7; k++) deck.push(kinds[k], kinds[k]);
    deck.push(cfg.kinds > 7 ? kinds[7] : -1);
    shuffle(deck);
    const PEEK = cfg.peek || 0,
      LIMIT = (cfg.peek ? 34 : 55) / speedUp();
    let at = 7,
      open = [],
      lock = 0;
    const found = new Set();
    const g = {
      score: 0,
      unit: 'pairs',
      over: false,
      update(dt, el) {
        if (lock && now() > lock) ((open = []), (lock = 0));
        if (g.score >= 7 || el - PEEK > LIMIT) g.over = true;
      },
      draw(c, el) {
        put(c, cfg.bg, 0, 0, 0);
        const peek = PEEK && (!g.t0 || el < PEEK), guide = spr(cfg.bg).lite;
        for (let i = 0; i < 15; i++) {
          const x = cfg.x0 + (i % 5) * 25,
            y = cfg.y0 + Math.floor(i / 5) * cfg.dy;
          cfg.cell(c, x, y, peek || found.has(i) || open.includes(i) ? deck[i] : null);
          if (guide && found.has(i)) {
            // Only a completed pair gets the small check.
            c.fillStyle = '#126358';
            c.fillRect(x + 19, y + 4, 2, 2);
            c.fillRect(x + 21, y + 5, 1, 2);
            c.fillRect(x + 22, y + 3, 2, 2);
          }
        }
        cfg.helper(c, lock ? 2 : open.length ? 1 : 0);
        if (!peek) cfg.cursor(c, cfg.x0 + (at % 5) * 25, cfg.y0 + Math.floor(at / 5) * cfg.dy);
        put(c, 'g_boxsm', 0, 2, H - 26);
        A.digits(c, K.fw, String(g.score), 10, H - 22, { align: 'center' });
        const left = clamp(1 - (el - PEEK) / LIMIT, 0, 1);
        bar(c, 22, H - 8, 40, 4, 'rgba(255,255,255,.85)');
        bar(c, 22, H - 8, Math.round(40 * left), 4, '#39c6c0');
      },
      press(b) {
        if (PEEK && now() - g.t0 < PEEK) return;
        if (b === 'A') return g.turn(1);
        if (b !== 'B' || lock || found.has(at) || open.includes(at)) return;
        open.push(at);
        snd.key();
        if (open.length < 2) return;
        if (deck[open[0]] === deck[open[1]] && deck[open[0]] >= 0) {
          open.forEach((i) => found.add(i));
          open = [];
          g.score++;
          snd.good();
          tell(g.score + (g.score === 1 ? ' pair.' : ' pairs.'));
        } else {
          snd.no();
          lock = now() + 0.8;
        }
      },
      turn(d) {
        at = (at + d + 15) % 15;
        snd.key();
      },
      pose() {
        if (!PEEK) [1, 7, 12].forEach((i) => found.add(i));
        if (!PEEK) open = [4];
      },
      // Touch: tap a place to open it.
      tap(x, y) {
        const col = Math.floor((x - cfg.x0) / 25),
          row = Math.floor((y - cfg.y0) / cfg.dy);
        if (col < 0 || col > 4 || row < 0 || row > 2) return;
        at = row * 5 + col;
        g.press('B');
      },
    };
    return g;
  };
  const meals = pairs({
    kinds: 8,
    peek: 4,
    bg: 'k_bg',
    x0: 1,
    y0: 0,
    dy: 27,
    cell(c, x, y, face) {
      if (face === null) return put(c, 'k_cloche', 0, x - 3, y - 2);
      put(c, 'k_d' + face, 0, x + 1, y + 4);
    },
    cursor: (c, x, y) => put(c, 'k_fork', 0, x + 12, y + 14 + (tick2() % 2)),
    helper(c, mood) {
      put(c, 'k_table', 0, 0, 80);
      A.draw(c, spr('k_chef'), mood === 2 ? 3 : mood ? 1 : tick2() % 2 ? 4 : 0, 64, 66);
    },
  });
  const fish = pairs({
    kinds: 7,
    bg: 'f_bg',
    x0: 2,
    y0: 2,
    dy: 26,
    cell(c, x, y, face) {
      put(c, face === null ? 'f_shell' : face < 0 ? 'f_open' : 'f_' + face, 0, x, y);
    },
    cursor: (c, x, y) => put(c, 'g_hand', 0, x + 10, y + 12 + (tick2() % 2)),
    helper: (c, mood) => A.draw(c, spr('f_diver'), mood === 2 ? 3 : mood ? 2 : tick2() % 2, 64, 66),
  });
  const photo = pairs({
    kinds: 8,
    bg: 'ph_bg',
    x0: -2,
    y0: 0,
    dy: 26,
    cell(c, x, y, face) {
      put(c, face === null ? 'ph_back' : 'ph_' + face, 0, x, y);
    },
    cursor: (c, x, y) => put(c, 'g_hand', 0, x + 16, y + 16 + (tick2() % 2)),
    helper: (c, mood) => A.draw(c, spr('ph_cam'), mood === 2 ? 3 : mood ? 1 : tick2() % 2 ? 2 : 0, 64, 64),
  });

  // Catching Poo and Fruit Gathering: pieces fly in from the left. Move the Shirotama up (A) and down (B) to meet each one.
  const lanes = (cfg) => () => {
    const ROWS = [22, 42, 62, 82, 102],
      sp = speedUp(),
      TOTAL = 30,
      bgRole = cfg.bg();
    let row = 2,
      y = ROWS[2],
      things = [],
      nextAt = 0.4,
      sent = 0,
      got = -9;
    const g = {
      score: 0,
      unit: cfg.unit,
      over: false,
      update(dt, el) {
        y += (ROWS[row] - y) * Math.min(1, dt * 16);
        if (el > nextAt && sent < TOTAL) {
          things.push({ row: irnd(5), x: -20, v: (50 + sent * 1.5) * sp, kind: irnd(cfg.kinds) });
          sent++;
          nextAt = el + Math.max(0.5, 1.2 - sent * 0.022) / sp;
        }
        for (const o of things) {
          o.x += o.v * dt;
          if (!o.gone && o.x > 84 && o.x < 110 && o.row === row) {
            o.gone = true;
            g.score++;
            got = now();
            snd.step(g.score % 12);
          }
        }
        things = things.filter((o) => !o.gone && o.x < 150);
        if (sent >= TOTAL && !things.length) g.over = true;
      },
      draw(c) {
        put(c, bgRole, 0, 0, 0);
        for (const o of things) cfg.piece(c, o.kind, o.x - 16, ROWS[o.row] - 16 + Math.round(Math.sin(o.x / 9) * 3));
        const s = spr(cfg.catcher);
        A.draw(c, s, now() - got < 0.3 ? s.n - 1 : anim(s, 5) % Math.max(1, s.n - 1), 86, y - 18);
        if (s.lite) K.glints(c, 91, y - 10, now() - got);
        scoreBox(c, g.score);
      },
      press(b) {
        if (b === 'A') g.turn(1);
        else if (b === 'B') g.turn(-1);
      },
      turn(d) {
        row = clamp(row - d, 0, 4);
        snd.key();
      },
      // Touch: the catcher goes to the row under the finger.
      point(px, py) {
        const k = nearest(ROWS, py);
        if (k !== row) ((row = k), snd.key());
      },
      // A still for the game's picture (see picture()).
      pose() {
        [[0, 22], [2, 48], [3, 70], [1, 6]].forEach(([r, x], i) => things.push({ row: r, x, v: 0, kind: i % cfg.kinds }));
      },
    };
    return g;
  };
  const poo = lanes({ unit: 'pieces', kinds: 1, catcher: 'cleanersm', bg: () => 'c_bg' + irnd(5), piece: (c, k, x, y) => put(c, 'c_poo', 0, x, y) });
  const fruit = lanes({ unit: 'fruit', kinds: 4, catcher: 'fr_shiro', bg: () => (Math.random() < 0.5 ? 'fr_bg' : 'fr_bg1'), piece: (c, k, x, y) => put(c, 'fr_fruit', k, x, y) });

  // Cleaning Dust: the vacuum at the bottom clears the dust above it, one cloud at a time. Characters trapped in
  // the dust float down to be rescued. A moves left, B moves right.
  const dust = () => {
    const sp = speedUp(),
      COLS = 4,
      LIMIT = 40 / sp;
    // grid[col] = clouds from the bottom up; a cloud may hide a character.
    const grid = Array.from({ length: COLS }, () => []);
    let hidden = 10,
      col = 1,
      vx = 48,
      suck = 0,
      freed = [],
      addAt = 0;
    const addRow = () => {
      for (let k = 0; k < COLS; k++) if (grid[k].length < 4) grid[k].push({ who: hidden > 0 && Math.random() < 0.32 ? (hidden--, 1) : 0, wob: rnd(6) });
    };
    addRow();
    addRow();
    addRow();
    const g = {
      score: 0,
      unit: 'rescues',
      over: false,
      update(dt, el) {
        vx += (col * 32 + 16 - vx) * Math.min(1, dt * 14);
        if (el > addAt) ((addAt = el + 4.2 / sp), addRow());
        const stack = grid[col];
        if (stack.length && Math.abs(vx - (col * 32 + 16)) < 4) {
          suck += dt * 2.6 * sp;
          if (suck >= 1) {
            suck = 0;
            const cl = stack.shift();
            snd.sweep();
            if (cl.who) freed.push({ x: col * 32 + 16, y: 70 });
          }
        } else suck = 0;
        for (const f of freed) {
          f.y += 46 * dt;
          if (!f.done && f.y > 104) {
            f.done = true;
            g.score++;
            snd.good();
            tell(g.score + ' rescued.');
          }
        }
        freed = freed.filter((f) => f.y < 118);
        if (g.score >= 10 || el > LIMIT) g.over = true;
      },
      draw(c, el) {
        put(c, 'd_bg', 0, 0, 0);
        const cat = spr('d_cat'),
          puff = spr('d_dust');
        for (let k = 0; k < COLS; k++)
          grid[k].forEach((cl, i) => {
            // The pile hangs from the top of the screen; its lowest cloud is the one the vacuum pulls at.
            const y = (grid[k].length - 1 - i) * 26 - 6,
              pull = k === col && i === 0 ? suck : 0;
            A.draw(c, puff, 0, k * 32 + Math.round(Math.sin(now() * 30) * pull * 2), y + pull * 10);
            // Someone trapped inside peeks out from under the cloud.
            if (cl.who) A.draw(c, cat, anim(cat, 3), k * 32 + 4 + Math.round(Math.sin(now() * 3 + cl.wob) * 2), y + 16);
          });
        for (const f of freed) A.draw(c, cat, anim(cat, 6), f.x - 12, f.y - 12);
        const shx = vx > 72 ? 4 : 82,
          shy = 78 + (suck > 0 && !K.reducedMotion ? Math.floor(now() * 8) % 2 : 0);
        c.strokeStyle = '#6b7896';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(shx + 24, shy + 36);
        c.quadraticCurveTo((shx + 24 + vx) / 2, H - 2, Math.round(vx), H - 5);
        c.stroke();
        A.draw(c, spr('d_shiro'), 0, shx, shy, vx < 72);
        put(c, 'd_vac', 0, Math.round(vx) - 16, H - 10);
        scoreBox(c, g.score, W - 34);
        const left = clamp(1 - el / LIMIT, 0, 1);
        bar(c, 4, H - 6, 40, 4, 'rgba(255,255,255,.85)');
        bar(c, 4, H - 6, Math.round(40 * left), 4, '#39c6c0');
      },
      // A still for the game's card: someone peeks out of every other cloud.
      pose() {
        grid.forEach((stack, k) => stack.forEach((cl, i) => (cl.who = (k + i) % 2)));
      },
      press(b) {
        if (b === 'A') g.turn(-1);
        else if (b === 'B') g.turn(1);
      },
      turn(d) {
        col = clamp(col + d, 0, COLS - 1);
        suck = 0;
        snd.key();
      },
      // Touch: the vacuum goes under the finger.
      point(px) {
        const k = clamp(Math.floor(px / 32), 0, COLS - 1);
        if (k !== col) ((col = k), (suck = 0), snd.key());
      },
    };
    return g;
  };

  // Punching Meteorite: meteorites fall towards the planet along three paths. Punch as one arrives: A left, B middle, C right.
  const meteor = () => {
    const FROM = [[-10, 6], [64, -26], [138, 6]], // prettier-ignore
      TO = [[38, 82], [64, 72], [90, 82]], // prettier-ignore
      sp = speedUp();
    let rocks = [],
      nextAt = 0.3,
      sent = 0,
      lives = 3,
      punch = { lane: 1, t: -9 },
      booms = [],
      warn = -9;
    const g = {
      score: 0,
      unit: 'punches',
      over: false,
      pad: 'abc', // the left, middle and right of the screen punch those paths
      update(dt, el) {
        if (el > nextAt) {
          const fast = sent > 6 && Math.random() < 0.18;
          rocks.push({ lane: irnd(3), p: 0, v: (0.42 + sent * 0.012) * sp * (fast ? 1.6 : 1), fast });
          sent++;
          nextAt = el + Math.max(0.45, 1.3 - sent * 0.03) / sp;
          if (sent === 12) ((warn = now()), snd.call());
        }
        for (const r of rocks) {
          r.p += r.v * dt;
          if (r.p >= 1 && !r.gone) {
            r.gone = true;
            lives--;
            snd.no();
            booms.push({ x: TO[r.lane][0], y: TO[r.lane][1] + 8, t: now() });
          }
        }
        rocks = rocks.filter((r) => !r.gone);
        booms = booms.filter((b) => now() - b.t < 0.3);
        if (lives <= 0 || g.score >= 60) g.over = true;
      },
      draw(c) {
        put(c, 'spacebg', 0, 0, 0);
        if (now() - warn < 1.6 && (K.reducedMotion || Math.floor(now() * 4) % 2)) put(c, 'warning', 0, 0, 0);
        A.draw(c, spr('c_planet'), lives < 2 ? 3 : now() - punch.t < 0.3 ? 1 : 0, 32, 88);
        if (spr('glove').lite) {
          for (let lane = 0; lane < TO.length; lane++) {
            const [x, y] = TO[lane];
            c.fillStyle = '#aac1e6';
            c.fillRect(x - 7, y + 1, 15, 1);
            c.fillRect(x - 7, y - 2, 1, 3);
            c.fillRect(x + 7, y - 2, 1, 3);
          }
        }
        for (const r of rocks) {
          const s = spr(r.fast ? 'bigmeteor' : 'meteor'),
            x = FROM[r.lane][0] + (TO[r.lane][0] - FROM[r.lane][0]) * r.p,
            y = FROM[r.lane][1] + (TO[r.lane][1] - FROM[r.lane][1]) * r.p;
          A.draw(c, s, anim(s, 6), x - s.w / 2, y - s.h / 2, r.fast && r.lane === 2);
          if (s.lite && r.p > 0.66 && !r.gone) label(c, 'ABC'[r.lane], TO[r.lane][0], TO[r.lane][1] + 2, { align: 'center', color: GOLD });
        }
        const hit = now() - punch.t < 0.2,
          gx = hit ? TO[punch.lane][0] : 64,
          gy = hit ? TO[punch.lane][1] - 6 : 78;
        put(c, 'glove', 0, gx - 16, gy - 16);
        booms.forEach((b) => {
          if (b.bits) put(c, 'c_bits', Math.min(2, Math.floor((now() - b.t) * 10)), b.x - 32, b.y - 32);
          put(c, 'boom', now() - b.t > 0.15 ? 1 : 0, b.x - 16, b.y - 16);
        });
        hearts(c, lives);
        scoreBox(c, g.score);
      },
      pose() {
        rocks.push({ lane: 0, p: 0.55, v: 0, fast: false }, { lane: 2, p: 0.3, v: 0, fast: true }, { lane: 1, p: 0.1, v: 0, fast: false });
      },
      press(b) {
        const lane = 'ABC'.indexOf(b);
        if (lane < 0) return;
        punch = { lane, t: now() };
        const r = rocks.filter((q) => !q.gone && q.lane === lane && q.p > 0.66).sort((p, q) => q.p - p.p)[0];
        if (r) {
          r.gone = true;
          g.score++;
          snd.step(g.score % 12);
          booms.push({ x: TO[lane][0], y: TO[lane][1] - 8, t: now(), bits: true });
        } else snd.key();
      },
    };
    return g;
  };

  // Cloudy Coin Collection: ride the cloud. Hold A to rise, let go to sink, and meet the coins. A kite knocks a coin away.
  const cloud = () => {
    const sp = speedUp(),
      TOTAL = 30;
    let y = 60,
      vy = 0,
      things = [],
      nextAt = 0.3,
      sent = 0,
      bump = -9;
    const g = {
      score: 0,
      unit: 'coins',
      over: false,
      pad: 'A', // a finger anywhere on the screen holds A
      update(dt, el) {
        vy = clamp(vy + (held.A ? -170 : 120) * dt, -76, 76);
        y = clamp(y + vy * dt, 22, 100);
        if (y === 22 || y === 100) vy = 0;
        if (el > nextAt && sent < TOTAL) {
          const kite = sent > 3 && Math.random() < 0.2;
          things.push({ x: -18, y: rnd(24, 100), v: (52 + sent) * sp, kite });
          if (!kite) sent++;
          nextAt = el + Math.max(0.55, 1.1 - sent * 0.015) / sp;
        }
        for (const o of things) {
          o.x += o.v * dt;
          if (o.gone || Math.abs(o.x - 92) > 15 || Math.abs(o.y - y) > 16) continue;
          o.gone = true;
          if (o.kite) {
            bump = now();
            g.score = Math.max(0, g.score - 1);
            snd.no();
          } else {
            g.score++;
            snd.coin();
          }
        }
        things = things.filter((o) => !o.gone && o.x < 150);
        if (sent >= TOTAL && !things.some((o) => !o.kite)) g.over = true;
      },
      pose() {
        things.push({ x: 22, y: 44, v: 0, kite: false }, { x: 40, y: 74, v: 0, kite: false }, { x: 14, y: 90, v: 0, kite: true }, { x: 112, y: 36, v: 0, kite: false });
      },
      draw(c, el) {
        const bg = spr('cl_bg'),
          off = K.reducedMotion ? 0 : Math.floor(el * 22) % 512;
        A.draw(c, bg, 0, 0, 0);
        A.draw(c, bg, 1, 0, 0);
        // The near mountains are four pictures side by side, drifting past.
        for (let i = 0; i < 4; i++) {
          let x = off + i * 128;
          if (x >= 384) x -= 512;
          if (x > -128 && x < 128) A.draw(c, bg, 2 + ((4 - i) % 4), x, 0);
        }
        if (sent >= TOTAL - 2) put(c, 'cl_goal', 0, 62, 52);
        for (const o of things) put(c, o.kite ? 'cl_kite' : 'coin', 0, o.x - 16, o.y - 16);
        const shake = !K.reducedMotion && now() - bump < 0.4 ? Math.round(Math.sin(now() * 40) * 2) : 0,
          cl = spr('ridecloud'),
          monk = spr('cl_monk');
        A.draw(c, cl, anim(cl, 4), 60 + shake, y - 20);
        A.draw(c, monk, now() - bump < 0.5 ? 4 : held.A ? 1 : anim(monk, 2) % 2 ? 2 : 0, 60 + shake, y - 44);
        scoreBox(c, g.score);
      },
    };
    return g;
  };

  // Curling: the yellow stone slides up the ice; steer it with A and B. Knock a red stone and it shoots into the ice blocks.
  const curling = () => {
    const sp = speedUp(),
      THROWS = 10;
    const blocks = [];
    for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) blocks.push({ x: k * 32, y: r * 20 - 6, on: true });
    let reds = [],
      stone = null,
      thrown = 0,
      wait = 0.2,
      flying = [],
      sparks = [];
    const setUp = () => {
      reds = [0, 1, 2].map((i) => ({ x: 26 + i * 38 + rnd(-8, 8), y: 62 + rnd(-8, 8) }));
      stone = { x: 64, y: 122, v: 44 * sp, live: true };
    };
    const g = {
      score: 0,
      unit: 'blocks',
      over: false,
      pad: 'rub', // hold the left or the right of the screen to steer; slide across to change
      update(dt, el) {
        if (!stone && el > wait) {
          if (thrown >= THROWS || !blocks.some((b) => b.on)) return (g.over = true);
          thrown++;
          setUp();
          tell('Stone ' + thrown + ' of ' + THROWS + '.');
        }
        if (stone && stone.live) {
          stone.y -= stone.v * dt;
          stone.x = clamp(stone.x + ((held.B ? 1 : 0) - (held.A ? 1 : 0)) * 46 * dt, 12, 116);
          const hit = reds.find((r) => Math.abs(r.x - stone.x) < 15 && Math.abs(r.y - stone.y) < 13);
          if (hit) {
            reds = reds.filter((r) => r !== hit);
            flying.push({ x: hit.x, y: hit.y });
            stone.live = false;
            wait = el + 0.9;
            snd.step(4);
          } else if (stone.y < 44) {
            stone.live = false;
            wait = el + 0.6;
            snd.no();
          }
        } else if (stone && el > wait) stone = null;
        for (const f of flying) {
          f.y -= 150 * dt;
          const b = blocks.find((q) => q.on && f.x > q.x - 4 && f.x < q.x + 36 && f.y < q.y + 28);
          if (b) {
            b.on = false;
            f.gone = true;
            g.score++;
            sparks.push({ x: b.x, y: b.y + 8, t: now() });
            snd.good();
          } else if (f.y < -20) f.gone = true;
        }
        flying = flying.filter((f) => !f.gone);
        sparks = sparks.filter((p) => now() - p.t < 0.4);
      },
      press(b) {
        if (b === 'A') g.turn(-1);
        else if (b === 'B') g.turn(1);
      },
      turn(d) {
        if (!stone || !stone.live) return;
        stone.x = clamp(stone.x + 8 * d, 12, 116);
        snd.key();
      },
      pose() {
        setUp();
        stone.y = 98;
      },
      draw(c) {
        put(c, 'cu_bg', 0, 0, 0);
        put(c, 'cu_goal', 0, 0, 0);
        for (const b of blocks) if (b.on) put(c, 'cu_ice', 0, b.x, b.y);
        for (const p of sparks) put(c, 'cu_spark', 0, p.x - 16, p.y);
        for (const r of reds) put(c, 'cu_red', 0, r.x - 12, r.y - 12);
        for (const f of flying) put(c, 'cu_red', 0, f.x - 12, f.y - 12);
        if (stone) {
          if (stone.live && spr('cu_yel').lite) {
            c.fillStyle = '#92c6da';
            c.fillRect(Math.round(stone.x) - 4, Math.round(stone.y) + 9, 1, 6);
            c.fillRect(Math.round(stone.x) + 3, Math.round(stone.y) + 9, 1, 4);
          }
          put(c, 'cu_yel', 0, stone.x - 12, stone.y - 12);
        }
        scoreBox(c, g.score, W - 34);
        label(c, Math.max(0, THROWS - thrown) + ' left', 4, H - 16);
      },
    };
    return g;
  };

  // Flee Blackholetchi: tap A as fast as you can. The marker must reach the green end of the gauge before time is up.
  const escape = () => {
    const sp = speedUp(),
      LIMIT = 12;
    let power = 0,
      best = 0;
    const g = {
      score: 0,
      unit: '%',
      over: false,
      pad: 'A', // every finger that lands counts
      update(dt, el) {
        power = Math.max(0, power - 10 * sp * dt);
        if (el > LIMIT) g.over = true;
      },
      draw(c) {
        put(c, 'es_bg', 0, 0, 0);
        const pull = 1 - power / 100,
          hole = spr('es_hole'),
          sw = spr('es_swirl');
        A.draw(c, hole, clamp(Math.floor(power / 22), 0, 4), 0, 6);
        A.draw(c, sw, anim(sw, 8), 12 + Math.round(pull * 6), 20);
        const pl = A.field.planet(K.fw, S().field, S().planet.level);
        A.draw(c, pl, power > 60 ? 3 : 2, 36 + Math.round(pull * 10) + (Math.floor(now() * 12) % 2), 50 - Math.round(power / 6));
        put(c, 'es_gauge', 0, 0, 6);
        put(c, 'es_mark', 0, 22 + Math.round(power * 0.78), 0);
        if (K.reducedMotion || Math.floor(now() * 4) % 2) label(c, K.touchy ? 'Tap fast!' : 'Tap A!', W / 2, 110, { align: 'center', color: GOLD });
      },
      pose() {
        power = 45;
      },
      press(b) {
        if (b !== 'A') return;
        if (g.over) return;
        power = Math.min(100, power + 4.4);
        best = Math.max(best, power);
        g.score = Math.round(best);
        if (power === 100) {
          g.over = true;
          snd.evolve();
        } else snd.step(Math.floor(power / 9));
      },
    };
    return g;
  };

  // Donut-Munching Kuchipatchi: Kuchipatchi nibbles a donut loose and it falls. Catch it in the cup: A left, B right.
  const donuts = () => {
    const sp = speedUp(),
      TOTAL = 30,
      CX = (k) => 1 + k * 25;
    const rack = Array.from({ length: 15 }, () => ({ f: 0, back: 0 }));
    let col = 2,
      x = CX(2),
      kuchi = { at: irnd(15), t: 0 },
      falling = [],
      sent = 0,
      got = -9;
    const g = {
      score: 0,
      unit: 'donuts',
      over: false,
      update(dt, el) {
        x += (CX(col) - x) * Math.min(1, dt * 16);
        kuchi.t += dt;
        const pace = Math.max(0.5, 1.05 - sent * 0.018) / sp;
        if (kuchi.t > pace && sent < TOTAL) {
          const cell = rack[kuchi.at];
          if (cell.f === 0) {
            cell.f = 2;
            cell.back = el + 2.5;
            falling.push({ col: kuchi.at % 5, y: 14 + Math.floor(kuchi.at / 5) * 24, v: (48 + sent * 1.3) * sp });
            sent++;
            snd.eat();
          }
          let next = irnd(15);
          while (rack[next].f) next = (next + 1) % 15;
          kuchi = { at: next, t: 0 };
        }
        rack.forEach((cell) => {
          if (cell.f && el > cell.back) cell.f = 0;
        });
        for (const d of falling) {
          d.y += d.v * dt;
          if (!d.gone && d.y > 92 && d.y < 112 && d.col === col) {
            d.gone = true;
            g.score++;
            got = now();
            snd.step(g.score % 12);
          }
        }
        falling = falling.filter((d) => !d.gone && d.y < 140);
        if (sent >= TOTAL && !falling.length) g.over = true;
      },
      pose() {
        falling.push({ col: 1, y: 66, v: 0 });
        rack[6].f = 2;
      },
      draw(c) {
        put(c, 'do_bg', 0, 0, 0);
        const donut = spr('do_donut');
        rack.forEach((cell, i) => A.draw(c, donut, cell.f, CX(i % 5) - 3, -2 + Math.floor(i / 5) * 24));
        put(c, 'do_kuchi', 0, CX(kuchi.at % 5) + 12, 16 + Math.floor(kuchi.at / 5) * 24 + (Math.floor(now() * 8) % 2));
        const baker = spr('do_chef');
        A.draw(c, baker, now() - got < 0.35 ? Math.min(1, baker.n - 1) : 0, 74, 62);
        for (const d of falling) A.draw(c, donut, 1, CX(d.col) - 3, d.y - 16);
        const cup = spr('do_cup');
        A.draw(c, cup, now() - got < 0.3 ? 1 : 0, Math.round(x) - 3, 96);
        if (cup.lite) K.glints(c, x + 12, 97, now() - got, '#fea978');
        scoreBox(c, g.score, 2, H - 26);
      },
      press(b) {
        if (b === 'A') g.turn(-1);
        else if (b === 'B') g.turn(1);
      },
      turn(d) {
        col = clamp(col + d, 0, 4);
        snd.key();
      },
      // Touch: the cup goes under the finger.
      point(px) {
        const k = nearest([0, 1, 2, 3, 4].map((i) => CX(i) + 13), px);
        if (k !== col) ((col = k), snd.key());
      },
    };
    return g;
  };

  // Harmonious Concert: notes fall down three beams of light. Move the violin under each one: A left, B right.
  const concert = () => {
    const sp = speedUp(),
      TOTAL = 30,
      LX = [26, 62, 98];
    let lane = 1,
      notes = [],
      nextAt = 0.3,
      sent = 0,
      got = -9;
    const g = {
      score: 0,
      unit: 'notes',
      over: false,
      update(dt, el) {
        if (el > nextAt && sent < TOTAL) {
          notes.push({ lane: irnd(3), y: -10, v: (44 + sent * 1.4) * sp });
          sent++;
          nextAt = el + Math.max(0.42, 1.0 - sent * 0.018) / sp;
        }
        for (const n of notes) {
          n.y += n.v * dt;
          if (!n.gone && n.y > 92 && n.y < 112 && n.lane === lane) {
            n.gone = true;
            g.score++;
            got = now();
            snd.step([0, 2, 4, 5, 7, 9, 11, 12][g.score % 8]);
          }
        }
        notes = notes.filter((n) => !n.gone && n.y < 136);
        if (sent >= TOTAL && !notes.length) g.over = true;
      },
      pose() {
        notes.push({ lane: 0, y: 46, v: 0 }, { lane: 1, y: 74, v: 0 }, { lane: 2, y: 30, v: 0 });
      },
      draw(c) {
        put(c, 'co_bg', 0, 0, 0);
        const crowd = spr('co_crowd');
        A.draw(c, crowd, K.reducedMotion ? 0 : Math.floor(now() * (now() - got < 0.4 ? 9 : 4)) % crowd.n, 0, 64);
        for (let i = 0; i < 3; i++) {
          A.draw(c, spr('co_beam', 2 - i), 0, LX[i] - 16, 0);
          A.draw(c, spr('co_spot', 2 - i), 0, LX[i] - 16, 98);
        }
        const sh = spr('co_shiro');
        A.draw(c, sh, now() - got < 0.4 ? 1 + (Math.floor(now() * 10) % 3) : anim(sh, 2) % 2 ? 6 : 0, 72, 36);
        for (const n of notes) A.draw(c, spr('co_note', 2 - n.lane), Math.floor(now() * 4) % 2, LX[n.lane] - 8, n.y - 8);
        const violin = spr('co_violin');
        A.draw(c, violin, 0, LX[lane] - 16, 94 - (!K.reducedMotion && now() - got < 0.15 ? 2 : 0));
        if (violin.lite) K.glints(c, LX[lane], 97, now() - got, '#dca6fa');
        scoreBox(c, g.score, W - 34);
      },
      press(b) {
        if (b === 'A') g.turn(-1);
        else if (b === 'B') g.turn(1);
      },
      turn(d) {
        lane = clamp(lane + d, 0, 2);
        snd.key();
      },
      // Touch: the violin goes under the finger.
      point(px) {
        const k = nearest(LX, px);
        if (k !== lane) ((lane = k), snd.key());
      },
    };
    return g;
  };

  const LAB_GAMES = { milk, vitamin: hop, jump: () => hop(true), meals, fish, photo, poo, fruit, dust, meteor, cloud, curling, escape, donuts, concert };
  const unlockLevel = (id) => {
    const table = GAME_UNLOCKS[T.SHELLS[K.shell].family];
    if (table) for (const [lv, ids] of Object.entries(table)) if (ids.includes(id)) return Number(lv);
    return 1;
  };
  // Lab mode › Mini Games: one game at a time, with its picture. A next, B play, C back.
  tamaSim.labGamesHook = () => {
    const s = S();
    if (s.planet.level < 1) return K.message('Mini Games open at planet level 1. Raise your first Kid.');
    const ids = T.playList(s).lab;
    let at = 0;
    const locked = (id) => s.planet.level < unlockLevel(id);
    const scene = {
      kind: 'panel',
      axis: 'x', // slide the games sideways
      stepPx: 36,
      // Touch: the arrows step, anywhere else plays.
      tap(x, y) {
        if (y > 86 && x < 24) scene.turn(-1);
        else if (y > 86 && x > W - 24) scene.turn(1);
        else scene.press('B');
        return true;
      },
      draw(c) {
        const id = ids[at];
        put(c, 'resultbg0', 0, 0, 0);
        picture(c, id, 14);
        c.fillStyle = NAVY;
        c.fillRect(0, 0, W, 15);
        txt(c, 'Mini Games', 4, 0, '#ffffff');
        txt(c, T.difficulty(s), W - 4, 0, GOLD, { align: 'right' });
        if (locked(id)) {
          c.fillStyle = 'rgba(18,18,90,.55)';
          c.fillRect(6, 19, 116, 62);
          put(c, 'lock', 0, 56, 40);
        }
        box(c, 1, 88, W - 2, 39, 'box48');
        const lines = A.wrapText(K.fw, PLAY_GAMES[id][0], W - 40).slice(0, 2);
        lines.forEach((ln, i) => txt(c, ln, W / 2, (lines.length > 1 ? 91 : 98) + i * 13, NAVY, { align: 'center' }));
        put(c, 'arrows', 2, 2, 99);
        put(c, 'arrows', 3, W - 18, 99);
        for (let i = 0; i < ids.length; i++) bar(c, W / 2 - ids.length * 4 + i * 8, 84, 5, 3, i === at ? GOLD : '#c9c4ff');
      },
      press(b) {
        const id = ids[at];
        if (b === 'A') return scene.turn(1);
        if (b === 'C') return (snd.back(), pop(scene));
        if (locked(id)) return (snd.no(), tell('Opens at planet level ' + unlockLevel(id) + '.'));
        if (!LAB_GAMES[id]) return (snd.no(), tell(PLAY_GAMES[id][0] + ' is not in this simulator.'));
        snd.ok();
        labGame(id, LAB_GAMES[id]);
      },
      turn(d) {
        at = (at + d + ids.length) % ids.length;
        snd.key();
        tell(scene.describe());
      },
      describe: () => 'Mini Games: ' + PLAY_GAMES[ids[at]][0] + (locked(ids[at]) ? ', opens at planet level ' + unlockLevel(ids[at]) : '') + '. A next, B play, C back.',
    };
    push(scene);
    tell(scene.describe());
  };
  // For tools/check-sim.py: start any Lab game by name.
  tamaSim.labStart = (id) => LAB_GAMES[id] && labGame(id, LAB_GAMES[id]);
})();
