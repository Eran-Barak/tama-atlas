'use strict';
// Practice versions of two device minigames, driven by the same pattern data as the Play page:
// Flags (three ten-round sets with feints) and 3 UFOs (fifteen fixed runs). Patterns credited to Cyanic.

/* ---------- Flags practice ---------- */
const FLAG_STEP = 520, // one feint movement
  FLAG_WINDOW = 2300; // time to answer once the flags settle
const FLAG_POSE = { Left: 'L', Right: 'R', Both: 'T' };
const FLAG_WORD = { L: 'Left', R: 'Right', T: 'Both', N: 'Neither' };
const flagGame = { choice: 'any', set: 0, round: 0, phase: 'idle', score: 0, final: 'N', said: '' };
let preferredFlagSet = 'any';
const flagHappy = (n) => (n >= 10 ? 10 : n >= 8 ? 5 : n >= 1 ? 1 : 0);
const flagSprite = () => (run ? runPortrait() : ATLAS.fields[modelsById[state.model].start].kid);
// Link to the Play page's solution sheet when the current shell has that game.
const solutionLink = (game) => {
  if (playSheetName() === 'practice' && playState.item === game)
    return '<a class="text-link" data-action="play-return" href="#play/' + esc(playPath()) + '">Solution sheet</a> ' +
      playLaunch('simulator', 'Open shell simulator', 'text-link');
  return Object.values(playMenu(state.model)).flat().includes(game)
    ? '<a class="text-link" href="#play/' +
      esc(state.model) +
      '/games/' +
      game +
      '" data-dismiss-sheet>Solution sheet</a> ' +
      // The same game, played on the shell itself.
      packed('arc-open', 'game', 'sim-' + state.model, 'Open shell simulator', 'text-link')
    : '';
};
function flagsBody() {
  const g = flagGame,
    over = g.phase === 'over',
    idle = g.phase === 'idle';
  const sets = ['any', 0, 1, 2]
    .map((s) =>
      packed(
        'arc-flag-set',
        'set',
        s,
        s === 'any' ? 'Surprise' : 'Set ' + (s + 1),
        'choice' + (String(g.choice) === String(s) ? ' active' : ''),
        selected(String(g.choice) === String(s)) + (idle || over ? '' : ' disabled'),
      ),
    )
    .join('');
  const result = over
    ? '<div class="note flag-result"><strong>' +
      (g.score === 10 ? 'All ten rounds!' : 'Completed ' + g.score + ' of 10 rounds.') +
      '</strong> On the device that earns <b>+' +
      flagHappy(g.score) +
      ' Happy</b>. ' +
      esc(g.said) +
      ' This was Set ' +
      (g.set + 1) +
      '. Your best is ' +
      arcade.flags +
      '.</div>'
    : '';
  const shell = modelsById[state.model] || MODELS[0];
  return (
    '<div class="arc flags" data-game="flags" style="--shell:' +
    shell.color +
    '"><div class="route-tabs" role="group" aria-label="Pattern set">' +
    sets +
    '</div><div class="match-bar"><span>Round <b id="flag-round">' +
    (idle ? '–' : Math.min(g.round + 1, 10)) +
    '</b>/10</span><span>Done <b id="flag-score">' +
    g.score +
    '</b></span><span>Best <b>' +
    arcade.flags +
    '</b></span><span class="happy-pill" id="flag-happy" title="Device Happy reward">♥ +' +
    flagHappy(g.score) +
    '</span></div><div class="flag-stage lit pose-' +
    (over ? g.final : 'N') +
    '"><span class="flag-podium" aria-hidden="true"></span><span class="flag-beats" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><i class="flag white" aria-hidden="true"></i>' +
    nimg(flagSprite(), 'flag-tama') +
    '<i class="flag red" aria-hidden="true"></i></div><p class="flag-status" id="flag-status" role="status">' +
    (idle ? 'Watch the quick feints, then copy the flags once they settle.' : over ? 'Game over.' : '') +
    '</p><div class="flag-timer" aria-hidden="true"><i></i></div>' +
    result +
    '<div class="flag-pad" tabindex="-1" role="group" aria-label="Flag buttons">' +
    packed('arc-flag-press', 'key', 'L', '<span class="key-top"><i class="kf kf-l lit" aria-hidden="true"></i><b>A</b></span><span>Left</span>', 'flag-key key-a', idle || over ? 'disabled' : '') +
    packed('arc-flag-press', 'key', 'T', '<span class="key-top"><i class="kf kf-l lit" aria-hidden="true"></i><b>A+B</b><i class="kf kf-r lit" aria-hidden="true"></i></span><span>Both</span>', 'flag-key key-both', idle || over ? 'disabled' : '') +
    packed('arc-flag-press', 'key', 'R', '<span class="key-top"><b>B</b><i class="kf kf-r lit" aria-hidden="true"></i></span><span>Right</span>', 'flag-key key-b', idle || over ? 'disabled' : '') +
    '</div><p class="muted flag-tip">When both flags stay down, press nothing. Keyboard: A, B, or Space for both.</p><div class="tama-row">' +
    (idle || over ? action('arc-flag-start', over ? 'Play again' : 'Start', 'primary') : action('arc-flag-stop', 'Stop', 'bookmark')) +
    solutionLink('flags') +
    '</div><details class="fold"><summary>How Flags works</summary><ul class="sheet-list"><li>The white flag is on the left (A). The red flag is on the right (B).</li><li>Each round begins with one to five quick feints, with a beep for each. Do not press during a feint.</li><li>This practice lights up one dot per beep. Follow the settled flags, or look up the set and round in the solution sheet.</li><li>The game ends at your first mistake. Ten rounds give +10 Happy, eight or nine give +5, and one to seven give +1.</li></ul></details>' +
    gameFoot() +
    '</div>'
  );
}
function showFlags(set) {
  flagGame.choice = Number.isInteger(set) && set >= 0 && set < FLAG_SETS.length ? set : preferredFlagSet;
  Object.assign(flagGame, { round: 0, phase: 'idle', score: 0, final: 'N', said: '' });
  showSheet('Flags practice', flagsBody());
}
function flagPose(p, mood = '') {
  const el = sheetBody.querySelector('.flag-stage');
  if (el) el.className = 'flag-stage lit pose-' + p + (mood ? ' mood-' + mood : '');
}
function flagSay(text) {
  const el = sheetBody.querySelector('#flag-status');
  if (el) el.textContent = text;
}
function flagRound() {
  const g = flagGame,
    code = FLAG_SETS[g.set][g.round],
    feints = FLAG_FEINTS[code[0]];
  g.phase = 'feint';
  g.final = code[1];
  const roundEl = sheetBody.querySelector('#flag-round');
  if (roundEl) roundEl.textContent = g.round + 1;
  flagPose('N');
  const beats = sheetBody.querySelectorAll('.flag-beats i');
  beats.forEach((dot) => dot.classList.remove('heard'));
  flagSay('Round ' + (g.round + 1) + '. Watch…');
  const bar = sheetBody.querySelector('.flag-timer');
  if (bar) bar.classList.remove('run');
  feints.forEach((move, k) => {
    later(
      () => {
        flagPose(FLAG_POSE[move]);
        beats[k]?.classList.add('heard');
        sfx('beep');
      },
      500 + k * FLAG_STEP,
    );
    later(() => flagPose('N'), 500 + k * FLAG_STEP + FLAG_STEP * 0.6);
  });
  later(
    () => {
      g.phase = 'answer';
      flagPose(g.final);
      sfx('ding');
      flagSay(g.final === 'N' ? 'Now! (Both flags are down.)' : 'Now! Copy the flags.');
      if (bar) {
        void bar.offsetWidth;
        bar.classList.add('run');
      }
      later(() => flagAnswer('N'), FLAG_WINDOW);
    },
    500 + feints.length * FLAG_STEP + 350,
  );
}
function flagAnswer(key) {
  const g = flagGame;
  if (g.phase !== 'feint' && g.phase !== 'answer') return;
  const early = g.phase === 'feint';
  stopTimers();
  const bar = sheetBody.querySelector('.flag-timer');
  if (bar) bar.classList.remove('run');
  if (!early && key === g.final) {
    g.score++;
    sfx('good');
    flagPose(g.final, 'good');
    const scoreEl = sheetBody.querySelector('#flag-score');
    if (scoreEl) scoreEl.textContent = g.score;
    const happyEl = sheetBody.querySelector('#flag-happy');
    if (happyEl) happyEl.textContent = '♥ +' + flagHappy(g.score);
    if (g.round === 9) return flagOver('');
    flagSay('Correct: ' + FLAG_WORD[g.final] + '.');
    g.round++;
    g.phase = 'wait';
    later(flagRound, 800);
    return;
  }
  sfx('bad');
  flagOver(
    early
      ? 'You pressed during a feint in round ' + (g.round + 1) + '. The answer was ' + FLAG_WORD[g.final] + '.'
      : 'Round ' + (g.round + 1) + ' was ' + FLAG_WORD[g.final] + (key === 'N' ? ', and time ran out.' : ', not ' + FLAG_WORD[key] + '.'),
  );
}
function flagOver(said) {
  const g = flagGame;
  g.phase = 'over';
  g.said = said;
  if (g.score > arcade.flags) {
    arcade.flags = g.score;
    saveArcade();
  }
  if (g.score === 10) {
    sfx('win');
    celebrate();
  }
  redrawGame(flagsBody(), '[data-action="arc-flag-start"]');
  broadcast('Flags practice over. ' + g.score + ' of 10 rounds. ' + said);
}

/* ---------- UFO shuffle (3 UFOs) ---------- */
const UFO_SLOT = { L: 0, M: 1, R: 2 };
const UFO_NAME = ['left', 'middle', 'right'];
const ufoGame = { run: -1, next: null, round: 0, slots: [0, 1, 2], carrier: 0, phase: 'idle', score: 0, picked: -1 };
let ufoHubCycle = null;
// Runs follow the device's cycle: after a finished run, the next game uses the next one.
function ufoAdvance() {
  if (ufoGame.run < 0) ufoGame.run = Math.floor(Math.random() * UFO_PATTERNS.length);
  else if (ufoGame.next != null) ufoGame.run = ufoGame.next;
  ufoGame.next = null;
}
const ufoHappy = (n) => [0, 1, 5, 10][n];
function ufoBody() {
  const g = ufoGame,
    over = g.phase === 'over',
    idle = g.phase === 'idle',
    pattern = UFO_PATTERNS[g.run];
  const ships = [0, 1, 2]
    .map(
      (u) =>
        '<button type="button" class="ufo-ship" data-action="arc-ufo-pick" data-u="' +
        u +
        '" style="--slot:' +
        g.slots[u] +
        '" aria-label="UFO on the ' +
        UFO_NAME[g.slots[u]] +
        '" disabled><span class="ufo-flight" aria-hidden="true"><i class="ufo-dome"></i><i class="ufo-rim"></i><i class="ufo-glow"></i><i class="ufo-beam"></i></span></button>',
    )
    .join('');
  const result = over
    ? '<div class="note"><strong>' +
      g.score +
      ' of 3 found.</strong> On the device that earns <b>+' +
      ufoHappy(g.score) +
      ' Happy</b>. This was run ' +
      (g.run + 1) +
      ' of 15 in the device’s cycle: ' +
      [...pattern].map((c) => PLAY_POSITIONS[c]).join(', ') +
      '.</div>'
    : '';
  const shell = modelsById[state.model] || MODELS[0];
  return (
    '<div class="arc ufos" data-game="ufo" style="--shell:' +
    shell.color +
    '"><div class="match-bar"><span>Round <b id="ufo-round">' +
    (idle ? '–' : Math.min(g.round + 1, 3)) +
    '</b>/3</span><span>Found <b id="ufo-score">' +
    g.score +
    '</b></span><span>Perfect <b>' +
    arcade.ufo +
    '</b></span><span class="happy-pill" id="ufo-happy" title="Device Happy reward">♥ +' +
    ufoHappy(g.score) +
    '</span></div><div class="ufo-sky lit" tabindex="-1" role="group" aria-label="Three UFOs"><span class="ufo-pads" aria-hidden="true"><i>1</i><i>2</i><i>3</i></span>' +
    ships +
    nimg(flagSprite(), 'ufo-tama') +
    '</div><p class="flag-status" id="ufo-status" role="status">' +
    (idle ? 'A UFO picks up your Tama, then the three shuffle. Keep your eye on it!' : over ? 'Run finished.' : '') +
    '</p>' +
    result +
    '<div class="tama-row">' +
    (idle || over ? action('arc-ufo-start', over ? 'Next run' : 'Start', 'primary') : '') +
    solutionLink('ufos') +
    '</div><details class="fold"><summary>How 3 UFOs works</summary><ul class="sheet-list"><li>On the device the answers are not random. The game cycles through 15 fixed runs of three rounds.</li><li>This practice uses the same 15 runs in order, so the final positions match the solution sheet.</li><li>Three right gives +10 Happy, two gives +5 and one gives +1.</li><li>3 UFOs is in Tama Play on Pink Land, Blue Water, Purple Sky, Jade Forest and Neon Planets.</li></ul></details>' +
    gameFoot() +
    '</div>'
  );
}
function showUfo(runIndex) {
  if (Number.isInteger(runIndex) && runIndex >= 0 && runIndex < UFO_PATTERNS.length) {
    // A run chosen from the guide is a separate practice session. Resume the hub's cycle when it reopens.
    if (!ufoHubCycle) ufoHubCycle = { run: ufoGame.run, next: ufoGame.next };
    Object.assign(ufoGame, { run: runIndex, next: null });
  } else {
    if (ufoHubCycle) Object.assign(ufoGame, ufoHubCycle);
    ufoHubCycle = null;
    ufoAdvance();
  }
  Object.assign(ufoGame, { round: 0, slots: [0, 1, 2], phase: 'idle', score: 0, picked: -1 });
  showSheet('UFO shuffle', ufoBody());
}
function ufoSay(text) {
  const el = sheetBody.querySelector('#ufo-status');
  if (el) el.textContent = text;
}
function ufoPaint() {
  const g = ufoGame;
  sheetBody.querySelectorAll('.ufo-ship').forEach((el) => {
    const u = Number(el.dataset.u);
    el.style.setProperty('--slot', g.slots[u]);
    el.setAttribute('aria-label', 'UFO on the ' + UFO_NAME[g.slots[u]]);
    el.disabled = g.phase !== 'pick';
    el.classList.toggle('beam', (g.phase === 'intro' || g.phase === 'reveal') && u === g.carrier);
    el.classList.toggle('found', g.phase === 'reveal' && u === g.carrier && g.picked === g.carrier);
    el.classList.toggle('wrong', g.phase === 'reveal' && u === g.picked && u !== g.carrier);
  });
  const tama = sheetBody.querySelector('.ufo-tama');
  if (tama) {
    // While the Tama is on board it is fully hidden and stays parked: it only moves under its UFO at the reveal.
    const onBoard = g.phase === 'shuffle' || g.phase === 'pick';
    if (!onBoard) tama.style.setProperty('--slot', g.slots[g.carrier]);
    tama.classList.toggle('up', onBoard);
    tama.classList.toggle('rising', g.phase === 'intro');
  }
  const sky = sheetBody.querySelector('.ufo-sky');
  if (sky) sky.dataset.phase = g.phase;
}
function ufoRound() {
  if (document.hidden) {
    ufoGame.phase = 'paused';
    return;
  }
  const g = ufoGame,
    target = UFO_SLOT[UFO_PATTERNS[g.run][g.round]],
    swaps = [];
  for (let k = 0; k < 5 + g.round * 2; k++) {
    const a = Math.floor(Math.random() * 3);
    let b = Math.floor(Math.random() * 2);
    if (b >= a) b++;
    swaps.push([a, b]);
  }
  // Work out where each ship ends, then load the Tama into the one that ends on the target slot.
  const end = [0, 1, 2];
  for (const [a, b] of swaps) {
    const ua = end.indexOf(a),
      ub = end.indexOf(b);
    end[ua] = b;
    end[ub] = a;
  }
  g.slots = [0, 1, 2];
  g.carrier = end.indexOf(target);
  g.picked = -1;
  g.phase = 'intro';
  const roundEl = sheetBody.querySelector('#ufo-round');
  if (roundEl) roundEl.textContent = g.round + 1;
  ufoPaint();
  ufoSay('Round ' + (g.round + 1) + '. A UFO picks up your Tama…');
  sfx('ding');
  const speed = [460, 390, 320][g.round];
  later(() => {
    g.phase = 'shuffle';
    ufoPaint();
    ufoSay('Shuffling…');
    swaps.forEach(([a, b], k) =>
      later(() => {
        const ua = g.slots.indexOf(a),
          ub = g.slots.indexOf(b);
        g.slots[ua] = b;
        g.slots[ub] = a;
        ufoPaint();
        // Ships use opposite arcs while they cross so neither silhouette disappears behind the other.
        for (const [ship, rise] of [[ua, a < b], [ub, b < a]]) {
          const flight = sheetBody.querySelector('.ufo-ship[data-u="' + ship + '"] .ufo-flight');
          if (flight && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            flight.animate([{ transform: 'none' }, { transform: 'translateY(' + (rise ? -17 : 17) + 'px)' }, { transform: 'none' }],
              { duration: 300, easing: 'ease-in-out' });
          }
        }
        sfx('tap');
      }, k * speed),
    );
    later(
      () => {
        g.phase = 'pick';
        ufoPaint();
        ufoSay('Which UFO has your Tama?');
        // Focus the scene, never one ship: a focused ship would look like a hint.
        sheetBody.querySelector('.ufo-sky')?.focus({ preventScroll: true });
      },
      swaps.length * speed + 250,
    );
  }, 1300);
}
function ufoPick(u) {
  const g = ufoGame;
  if (g.phase !== 'pick' || ![0, 1, 2].includes(u)) return;
  g.picked = u;
  g.phase = 'reveal';
  const right = u === g.carrier;
  if (right) g.score++;
  sfx(right ? 'good' : 'bad');
  ufoPaint();
  const scoreEl = sheetBody.querySelector('#ufo-score');
  if (scoreEl) scoreEl.textContent = g.score;
  const happyEl = sheetBody.querySelector('#ufo-happy');
  if (happyEl) happyEl.textContent = '♥ +' + ufoHappy(g.score);
  ufoSay(right ? 'Found it!' : 'It was the ' + UFO_NAME[g.slots[g.carrier]] + ' UFO.');
  broadcast(right ? 'Found it' : 'Not that one. It was the ' + UFO_NAME[g.slots[g.carrier]] + ' UFO');
  later(() => {
    if (g.round < 2) {
      g.round++;
      ufoRound();
      return;
    }
    g.phase = 'over';
    if (g.score === 3) {
      arcade.ufo++;
      saveArcade();
      sfx('win');
      celebrate();
    }
    g.next = (g.run + 1) % UFO_PATTERNS.length;
    redrawGame(ufoBody(), '[data-action="arc-ufo-start"]');
  }, 1500);
}

/* ---------- Events ---------- */
function practiceClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'arc-flag-set':
      flagGame.choice = d.set === 'any' ? 'any' : Number(d.set);
      preferredFlagSet = flagGame.choice;
      redrawGame(flagsBody(), '.flags .route-tabs .active');
      return;
    case 'arc-flag-start':
      stopTimers();
      Object.assign(flagGame, {
        set: flagGame.choice === 'any' ? Math.floor(Math.random() * FLAG_SETS.length) : flagGame.choice,
        round: 0,
        phase: 'wait',
        score: 0,
        said: '',
      });
      redrawGame(flagsBody(), '.flag-pad');
      flagRound();
      return;
    case 'arc-flag-stop':
      stopTimers();
      Object.assign(flagGame, { round: 0, phase: 'idle', score: 0, final: 'N', said: '' });
      redrawGame(flagsBody(), '[data-action="arc-flag-start"]');
      return;
    case 'arc-flag-press':
      flagAnswer(d.key);
      return;
    case 'arc-ufo-start':
      stopTimers();
      ufoAdvance();
      Object.assign(ufoGame, { round: 0, slots: [0, 1, 2], phase: 'intro', score: 0, picked: -1 });
      redrawGame(ufoBody());
      ufoRound();
      return;
    case 'arc-ufo-pick':
      ufoPick(Number(d.u));
      return;
  }
}
// Locking a phone suspends the animation. Show the entire interrupted round again on return.
document.addEventListener('visibilitychange', () => {
  if (!sheet.open) return;
  if (sheetBody.querySelector('.flags')) {
    if (document.hidden && ['feint', 'answer', 'wait'].includes(flagGame.phase)) {
      stopTimers();
      flagGame.phase = 'paused';
      sheetBody.querySelector('.flag-timer')?.classList.remove('run');
    } else if (!document.hidden && flagGame.phase === 'paused') flagRound();
  } else if (sheetBody.querySelector('.ufos')) {
    if (document.hidden && ['intro', 'shuffle'].includes(ufoGame.phase)) {
      stopTimers();
      ufoGame.phase = 'paused';
    } else if (!document.hidden && ufoGame.phase === 'paused') ufoRound();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (typeof sheet === 'undefined' || !sheet.open) return;
  const k = e.key.toLowerCase();
  if (sheetBody.querySelector('.arc.flags')) {
    if (flagGame.phase !== 'feint' && flagGame.phase !== 'answer') return;
    const key = k === 'a' || k === 'arrowleft' ? 'L' : k === 'b' || k === 'arrowright' ? 'R' : k === ' ' || k === 'arrowup' ? 'T' : '';
    if (!key) return;
    e.preventDefault();
    flagAnswer(key);
  } else if (sheetBody.querySelector('.arc.ufos') && ufoGame.phase === 'pick') {
    const slot = k === 'arrowleft' || k === '1' ? 0 : k === 'arrowup' || k === '2' ? 1 : k === 'arrowright' || k === '3' ? 2 : -1;
    if (slot < 0) return;
    e.preventDefault();
    ufoPick(ufoGame.slots.indexOf(slot));
  } else if (sheetBody.querySelector('.quiz') && /^[1-4]$/.test(k)) {
    const options = sheetBody.querySelectorAll('.quiz .quiz-option:not(:disabled)');
    if (options.length === 4) options[Number(k) - 1].click();
  }
});
