'use strict';
// Fun zone: hub page, Mystery Tama daily puzzle, memory match, growth trivia, mystery egg,
// trophies, facts and optional sound effects. Flags and UFO practice live in practice.js.
// The four action games (Zoom Arcade) live in zoom.js. The shell simulators live in sim-hub.js and the sim files.
// All scores sit in one browser-storage key so backups and device sync carry them.

const ARCADE_KEY = 'paradise-arcade-v1';
const MATCH_SIZES = { easy: [6, 'Easy · 12 cards'], normal: [8, 'Normal · 16 cards'], hard: [12, 'Hard · 24 cards'] };
const arcade = {
  sound: false,
  puzzle: null, // { day, guesses, done, won }
  stats: { played: 0, wins: 0, streak: 0, best: 0, last: '' },
  match: {}, // fewest moves per size
  trivia: 0, // best score out of 10
  flags: 0, // most rounds completed in Flags practice
  ufo: 0, // perfect UFO shuffles
  eggs: 0,
  pets: 0,
  // Zoom Arcade: best score per game, the rocket's biofuel (0 to 100) and whether the opening has played
  zoom: { blast: 0, scoop: 0, feed: 0, guard: 0, fuel: 0, intro: false, gifts: 0 },
  seen: '', // the day the Fun zone was last opened, for the dot on its tab
};
(() => {
  try {
    const s = JSON.parse(localStorage.getItem(ARCADE_KEY) || 'null');
    if (!s || typeof s !== 'object') return;
    const n = (v, max = 1e6) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);
    arcade.sound = s.sound === true;
    if (typeof s.seen === 'string') arcade.seen = s.seen.slice(0, 10);
    if (s.puzzle && typeof s.puzzle.day === 'string' && Array.isArray(s.puzzle.guesses))
      arcade.puzzle = {
        day: s.puzzle.day,
        guesses: s.puzzle.guesses.filter((id) => typeof id === 'string' && Object.hasOwn(ATLAS.names, id)).slice(0, 6),
        done: s.puzzle.done === true,
        won: s.puzzle.won === true,
      };
    if (s.stats && typeof s.stats === 'object')
      arcade.stats = {
        played: n(s.stats.played),
        wins: n(s.stats.wins),
        streak: n(s.stats.streak),
        best: n(s.stats.best),
        last: typeof s.stats.last === 'string' ? s.stats.last : '',
      };
    if (s.match && typeof s.match === 'object') for (const k of Object.keys(MATCH_SIZES)) if (n(s.match[k])) arcade.match[k] = n(s.match[k]);
    arcade.trivia = n(s.trivia, 10);
    arcade.flags = n(s.flags, 10);
    arcade.ufo = n(s.ufo);
    arcade.eggs = n(s.eggs);
    arcade.pets = n(s.pets);
    if (s.zoom && typeof s.zoom === 'object') {
      for (const k of ['blast', 'scoop', 'feed', 'guard']) arcade.zoom[k] = n(s.zoom[k]);
      arcade.zoom.fuel = n(s.zoom.fuel, 100);
      arcade.zoom.intro = s.zoom.intro === true;
      arcade.zoom.gifts = n(s.zoom.gifts, 1048575);
    }
  } catch {}
})();
function saveArcade() {
  try {
    localStorage.setItem(ARCADE_KEY, JSON.stringify(arcade));
  } catch {}
}

/* ---------- Sound (off until switched on) ---------- */
let audioCtx = null;
const SFX = {
  tap: [[520, 0, 0.04]],
  flip: [[440, 0, 0.05]],
  good: [
    [660, 0, 0.08],
    [990, 0.08, 0.12],
  ],
  bad: [[196, 0, 0.2, 'square']],
  win: [
    [523, 0, 0.1],
    [659, 0.1, 0.1],
    [784, 0.2, 0.1],
    [1047, 0.3, 0.22],
  ],
  beep: [[880, 0, 0.06, 'square']],
  ding: [[1319, 0, 0.16]],
  crack: [
    [150, 0, 0.05, 'square'],
    [110, 0.06, 0.08, 'square'],
  ],
  pop: [
    [392, 0, 0.06],
    [784, 0.06, 0.1],
  ],
};
function sfx(name) {
  if (!arcade.sound || !SFX[name]) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t0 = audioCtx.currentTime + 0.01;
    for (const [freq, at, len, type] of SFX[name]) {
      const osc = audioCtx.createOscillator(),
        gain = audioCtx.createGain();
      osc.type = type || 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(type === 'square' ? 0.04 : 0.08, t0 + at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + len + 0.02);
    }
  } catch {}
}
const soundButton = () => action('arc-sound', '♪︎ Sound ' + (arcade.sound ? 'on' : 'off'), 'bookmark arc-sound', selected(arcade.sound));

/* ---------- Shared helpers ---------- */
const arcTimers = new Set();
function later(fn, ms) {
  const t = setTimeout(() => {
    arcTimers.delete(t);
    fn();
  }, ms);
  arcTimers.add(t);
  return t;
}
function stopTimers() {
  arcTimers.forEach(clearTimeout);
  arcTimers.clear();
}
document.getElementById('sheet').addEventListener('close', stopTimers);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const pad2 = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
function textHash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}
// Replace the open game's markup and move focus to a sensible control.
function redrawGame(html, focus) {
  const box = sheetBody.querySelector('.arc');
  if (!box) return;
  box.outerHTML = html;
  syncSheetCredit();
  if (focus) sheetBody.querySelector(focus)?.focus({ preventScroll: true });
}
function arcStatus(text) {
  const el = sheetBody.querySelector('.arc-status');
  if (el) el.textContent = text;
  broadcast(text);
}
function shareText(text) {
  const copied = () => arcStatus('Copied. Paste it anywhere to share.');
  if (navigator.share) {
    navigator.share({ text }).catch(() => {});
    return;
  }
  // Last resort: show the text so it can be copied by hand.
  const byHand = () => {
    const foot = sheetBody.querySelector('.arc-foot');
    if (!foot) return;
    sheetBody.querySelector('.share-box')?.remove();
    const box = document.createElement('textarea');
    box.className = 'share-box';
    box.readOnly = true;
    box.rows = Math.min(9, text.split('\n').length);
    box.setAttribute('aria-label', 'Your result, ready to copy');
    box.value = text;
    foot.before(box);
    box.focus();
    box.select();
    arcStatus('Copy the text above to share it.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(copied, byHand);
  else byHand();
}
const gameFoot = (extra = '') => '<div class="arc-foot"><p class="arc-status" role="status"></p>' + extra + soundButton() + '</div>';

/* ---------- Hub page ---------- */
const GAMES = [
  ['mystery', 'Mystery Tama', 'Daily puzzle. Six guesses, with clues after each one.', ['puzzle', 'daily', 'guess']],
  ['zoom', 'Zoom Arcade', 'Turn the dial to pick from four action games.', ['arcade', 'action', 'dial']],
  ['blast', 'Biofuel Blast-off', 'Fly the rocket from planet to planet on poop power.', ['arcade', 'action', 'rocket', 'space', 'travel']],
  ['scoop', 'Poop Scoop', 'Scoop every poop before it goes dark.', ['arcade', 'action', 'clean', 'field']],
  ['feed', 'Feed and Grow', 'Catch the right food and watch your Tama grow.', ['arcade', 'action', 'food', 'catch']],
  ['guard', 'Germ Guard', 'Swing the guard cell to stop the germs.', ['arcade', 'action', 'germs', 'cell', 'sick']],
  ['quiz', 'Who’s that Tama?', 'Name the silhouette and build a streak.', ['silhouette', 'quiz', 'whos that']],
  ['match', 'Memory match', 'Flip the cards and find the pairs.', ['memory', 'pairs', 'cards']],
  ['trivia', 'Growth trivia', 'Ten questions on foods, care and routes.', ['quiz', 'questions']],
  ['flags', 'Flags practice', 'Train with the device’s real Flags patterns.', ['practice', 'trainer']],
  ['ufo', 'UFO shuffle', 'Follow your Tama through the shuffle, as in 3 UFOs.', ['ufos', 'shuffle', 'practice']],
  ['egg', 'Mystery egg', 'Hatch an idea for the next Tama to raise.', ['hatch', 'surprise', 'random']],
  ['you', 'Which Tama are you?', 'Three questions, one adult, by the real growth rules.', ['personality', 'which', 'match me']],
  ['stickers', 'Sticker book', 'Your collection, field by field, with badges.', ['collection', 'badges', 'album']],
];
// The Zoom Arcade entry is the dial that leads to its four games, so it is not counted as a game.
// The shell simulators (rows added by sim-hub.js) count as one.
const isSim = (id) => id === 'sim' || id.startsWith('sim-');
const gameCount = () => GAMES.filter(([id]) => id !== 'zoom' && !id.startsWith('sim-')).length;
function openGame(id, pattern) {
  markFunSeen();
  stopTimers();
  if (isSim(id)) return simHub.open(id, pattern);
  switch (id) {
    case 'mystery':
      practice = null;
      showPuzzle();
      return;
    case 'zoom':
    case 'blast':
    case 'scoop':
    case 'feed':
    case 'guard':
      zoomArcade.open(id);
      return;
    case 'quiz':
      showQuiz();
      return;
    case 'match':
      showMatch();
      return;
    case 'trivia':
      showTrivia();
      return;
    case 'flags':
      showFlags(pattern);
      return;
    case 'ufo':
      showUfo(pattern);
      return;
    case 'egg':
      showEgg();
      return;
    case 'you':
      showYou();
      return;
    case 'stickers':
      showStickers(state.model);
      return;
  }
}
function tileStat(id) {
  if (isSim(id)) return simHub.stat(id);
  switch (id) {
    case 'mystery': {
      const p = arcade.puzzle && arcade.puzzle.day === dayKey() ? arcade.puzzle : null;
      if (p && p.done) return p.won ? 'Solved today in ' + p.guesses.length : 'Missed today';
      return arcade.stats.streak > 1 ? arcade.stats.streak + '-day streak' : 'New every day';
    }
    case 'zoom':
    case 'blast':
    case 'scoop':
    case 'feed':
    case 'guard':
      return zoomArcade.stat(id);
    case 'quiz':
      return quiz.best ? 'Best streak ' + quiz.best : 'No streak yet';
    case 'match': {
      const best = Object.keys(MATCH_SIZES).filter((k) => arcade.match[k]);
      return best.length ? 'Best ' + best.map((k) => arcade.match[k] + ' (' + k + ')').join(', ') + ' moves' : 'Three sizes';
    }
    case 'trivia':
      return arcade.trivia ? 'Best ' + arcade.trivia + ' / 10' : '10 questions';
    case 'flags':
      return arcade.flags ? 'Best ' + arcade.flags + ' / 10 rounds' : '3 pattern sets';
    case 'ufo':
      return arcade.ufo ? arcade.ufo + ' perfect run' + (arcade.ufo === 1 ? '' : 's') : '15 runs in the cycle';
    case 'egg':
      return arcade.eggs ? arcade.eggs + ' hatched' : 'Tap to hatch';
    case 'you':
      return '3 questions';
    case 'stickers': {
      const { done, total } = collectionProgress('all');
      return done + ' of ' + total + ' stickers';
    }
  }
  return '';
}
function tileArt(id) {
  const sprite = (cid, cls = '') => '<img class="' + cls + '" src="' + esc(ATLAS.names[cid].img) + '" alt="" loading="lazy" decoding="async">';
  const mine = FEATURED[state.model] || FEATURED.pink;
  if (isSim(id)) return simHub.art(id);
  switch (id) {
    case 'mystery':
      return '<i class="art-q">?</i><i class="art-chip c1"></i><i class="art-chip c2"></i><i class="art-chip c3"></i>';
    case 'zoom':
    case 'blast':
    case 'scoop':
    case 'feed':
    case 'guard':
      return zoomArcade.art(id);
    case 'quiz':
      return sprite(mine[0], 'art-shadow');
    case 'match':
      return '<i class="art-card"></i><i class="art-card face">' + sprite(mine[1]) + '</i><i class="art-card"></i>';
    case 'trivia':
      return '<i class="art-bubble">A</i><i class="art-bubble b">B</i><i class="art-bubble c">C</i>';
    case 'flags':
      return '<i class="mini-flag white lit"></i>' + sprite(ATLAS.baby) + '<i class="mini-flag red lit"></i>';
    case 'ufo':
      return '<i class="mini-ufo lit"></i>';
    case 'egg':
      return '<i class="mini-egg lit"></i>';
    case 'you':
      return sprite(mine[2]) + '<i class="art-q small">?</i>';
    case 'stickers':
      return sprite(mine[0]) + sprite(mine[1]) + sprite(mine[2]);
  }
  return '';
}
const gameTile = ([id, title, text]) =>
  packed(
    'arc-open',
    'game',
    id,
    '<span class="arc-art art-' +
      id +
      '" aria-hidden="true">' +
      tileArt(id) +
      '</span><span class="arc-tile-text"><strong>' +
      title +
      '</strong><small class="sr-only">' +
      text +
      '</small><em>' +
      esc(tileStat(id)) +
      '</em></span>',
    'arc-tile',
  );
const TROPHIES = [
  ['Detective', 'Solve 5 daily puzzles', () => [arcade.stats.wins, 5]],
  ['On a roll', 'Solve the daily puzzle 3 days running', () => [arcade.stats.best, 3]],
  ['Sharp eye', 'Reach a streak of 10 in Who’s that Tama?', () => [quiz.best, 10]],
  ['Memory master', 'Finish Hard memory match in 24 moves or fewer', () => [arcade.match.hard && arcade.match.hard <= 24 ? 1 : 0, 1]],
  ['Scholar', 'Score 10 out of 10 in Growth trivia', () => [arcade.trivia, 10]],
  ['Flag ace', 'Complete all 10 rounds of Flags practice', () => [arcade.flags, 10]],
  ['Sky watcher', 'Win 3 perfect UFO shuffles', () => [arcade.ufo, 3]],
  ['Arcade star', 'Earn 6 stars in the Zoom Arcade', () => [zoomArcade.stars(), 6]],
  ['Space traveller', 'Collect 14 planet souvenirs in the Zoom Arcade', () => [zoomArcade.gifts(), 14]],
  ['Caretaker', 'Raise an adult in a shell simulator', () => [simHub.adults(), 1]],
  ['Egg hatcher', 'Hatch 5 mystery eggs', () => [arcade.eggs, 5]],
  ['Best friend', 'Pet a Tama 25 times (tap its portrait)', () => [arcade.pets, 25]],
];
// How many trophies are earned, for the Trophies line on the Fun page.
const trophyCount = () => TROPHIES.filter(([, , f]) => { const [v, goal] = f(); return v >= goal; }).length + ' of ' + TROPHIES.length + ' earned';
function trophyShelf() {
  return (
    '<ul class="badges trophies">' +
    TROPHIES.map(([title, help, f]) => {
      const [v, goal] = f(),
        got = v >= goal;
      return (
        '<li class="badge' +
        (got ? ' earned' : '') +
        '"><span class="badge-icon" aria-hidden="true">★︎</span><span><b>' +
        esc(title) +
        '</b><small>' +
        (got ? 'Earned' : esc(help) + (goal > 1 ? ' · ' + Math.min(v, goal) + '/' + goal : '')) +
        '</small></span></li>'
      );
    }).join('') +
    '</ul>'
  );
}
const FACTS = [
  'Babymarutchi gains one field cell about every 15 minutes awake. Four matching cells make a Kid.',
  'Five points of one food type make one cell. A +4 dish plus a +1 ingredient is one cell exactly.',
  'Perfect care means zero care mistakes, plus five full Hunger and five full Happy refills during Young.',
  'The device stops counting care mistakes at six.',
  'Food and Snacks are half price on the 5th, 15th and 25th. Toys and Deco items are half price on the 10th, 20th and 30th.',
  'Shooting stars may appear at night on the 7th, 14th, 21st and 28th.',
  'You can wake your Tama from 6:00 AM. It wakes on its own at 10:00 AM.',
  'Bedtime can start at 7:00 PM. Your Tama falls asleep on its own at 10:00 PM.',
  'Each shell has one secret adult. It needs Playdates with two other shell colours during Young.',
  'The fourth Young of every field comes from mixed food or pellets. It cannot become the shell secret.',
  'A Tama Field holds four released Tamas, or eight after the expansion on the newer shells.',
  'Bbmarutchi is a Babymarutchi that went four hours without becoming a Kid. It cannot breed.',
  'A Golden Peach removes one care mistake. It comes from Egg Hunt on Orange Tropics and White Glacier, and fans find it on Neon Planets too.',
  'In Flags, counting the feint beeps tells you the answer before the flags settle.',
  '3 UFOs cycles through 15 fixed runs, so the same answers come round again.',
  'My Lab’s garden holds six adults. Only Neon Planets can release Tamas there.',
  'Paradise has nine languages, but changing the language needs a reset.',
  'A fresh pair of AAA batteries gives about 10 hours of play.',
  'Kuchipatchi can be raised in three places: Sky, Forest and Tamagotchi Planet.',
  'Planet Level 4 opens your second field. Level 6 opens the third.',
  'The original shells have 22 missions. Each one pays 1,000 Gotchi Points.',
];
let factIndex = -1;
function factCard() {
  if (factIndex < 0) factIndex = textHash(dayKey()) % FACTS.length;
  return (
    '<section class="arc-fact"><h2>' +
    ic('bulb') +
    ' Did you know?</h2><p id="arc-fact-text">' +
    esc(FACTS[factIndex]) +
    '</p>' +
    action('arc-fact', 'Another fact', 'text-link') +
    '</section>'
  );
}
function funPage() {
  return (
    '<div class="arc-page">' +
    intro('Fun zone', 'Games &amp; extras', 'Quick games with your Tamas. They work offline.', 'star') +
    '<div class="arc-daily">' +
    funDaily() +
    zoomCard() +
    simHub.card() +
    '</div><div class="arc-grid">' +
    GAMES.filter(([id]) => id !== 'mystery' && id !== 'zoom' && !isSim(id))
      .map(gameTile)
      .join('') +
    '</div>' +
    // Trophies fold into one line (the owner's simpler guide, December 12); the fact follows them.
    '<details class="arc-shelf"><summary><h2>' +
    ic('trophy') +
    ' Trophies</h2><span class="arc-shelf-count">' +
    trophyCount() +
    '</span></summary>' +
    trophyShelf() +
    '</details>' +
    factCard() +
    '<div class="arc-page-foot">' +
    soundButton() +
    '<a class="text-link" href="#card">My Tama card</a><a class="text-link" href="#tama">My Tama</a><a class="text-link" href="#characters">Characters</a></div></div>'
  );
}
// The Zoom Arcade card under today's puzzle on the Fun page. It must not carry the fun-daily class,
// because refreshFunDaily() swaps every fun-daily card for the puzzle card.
function zoomCard() {
  return packed(
    'arc-open',
    'game',
    'zoom',
    '<span class="arc-art art-zoom" aria-hidden="true">' +
      tileArt('zoom') +
      '</span><span class="fun-daily-text"><b>Zoom Arcade</b><small>' +
      esc(tileStat('zoom')) +
      '</small></span><span class="fun-cta">Play</span>',
    'zoom-card',
  );
}
// Compact strip for the home page.
// The Fun zone banner near the top of the home page: today's puzzle first, then five quick games.
function todayPuzzle() {
  return arcade.puzzle && arcade.puzzle.day === dayKey() ? arcade.puzzle : null;
}
function funDaily(tag) {
  const st = todayPuzzle(),
    done = !!(st && st.done),
    streak = arcade.stats.streak;
  const inner =
    '<span class="arc-art art-mystery" aria-hidden="true">' +
    tileArt('mystery') +
    '</span><span class="fun-daily-text"><b>' +
    (done ? (st.won ? 'Solved in ' + st.guesses.length + ' of ' + PUZZLE_TRIES : 'Missed today') : 'Mystery Tama #' + puzzleNumber()) +
    '</b><small>' +
    (done
      ? 'New puzzle tomorrow'
      : 'Today’s puzzle · ' +
        (st && st.guesses.length
          ? PUZZLE_TRIES - st.guesses.length + (PUZZLE_TRIES - st.guesses.length === 1 ? ' guess left' : ' guesses left')
          : PUZZLE_TRIES + ' guesses')) +
    '</small></span>' +
    (streak > 1 ? '<span class="fun-streak" title="Puzzle streak">' + ic('flame') + streak + '<span class="sr-only"> day streak</span></span>' : '') +
    '<span class="fun-cta">' +
    (done ? 'View' : 'Play') +
    '</span>';
  return tag === 'a' ? '<a class="fun-daily" href="#fun/mystery">' + inner + '</a>' : packed('arc-open', 'game', 'mystery', inner, 'fun-daily');
}
function funStrip() {
  const mini = (id, label) =>
    packed('arc-open', 'game', id, '<span class="arc-art art-' + id + '" aria-hidden="true">' + tileArt(id) + '</span><span>' + label + '</span>', 'fun-mini');
  return (
    '<section class="fun-banner" aria-labelledby="fun-banner-title"><div class="fun-banner-head"><h2 id="fun-banner-title">' +
    ic('star') +
    ' Fun zone</h2><a class="fun-all" href="#fun">All ' +
    gameCount() +
    ' games ' +
    ic('arrow') +
    '</a></div>' +
    funDaily() +
    '<div class="fun-minis">' +
    mini('zoom', 'Arcade') +
    mini('quiz', 'Who’s that?') +
    mini('sim', 'Simulator') +
    mini('match', 'Memory') +
    mini('you', 'Which Tama?') +
    '</div></section>'
  );
}
// A slim invitation at the foot of the other pages.
function funPromo() {
  const st = todayPuzzle();
  // Once today's puzzle is done, point to the other games instead.
  const card =
    st && st.done
      ? '<a class="fun-daily" href="#fun"><span class="arc-art art-match" aria-hidden="true">' +
        tileArt('match') +
        '</span><span class="fun-daily-text"><b>Take a break</b><small>Arcade, memory, trivia and more</small></span><span class="fun-cta">Play</span></a>'
      : funDaily('a');
  return (
    '<aside class="fun-promo" aria-label="Fun zone"><p>' +
    ic('star') +
    ' Fun zone</p>' +
    card +
    '<a class="fun-all" href="#fun">All ' +
    gameCount() +
    ' games ' +
    ic('arrow') +
    '</a></aside>'
  );
}
// After a game closes, show the fresh puzzle result wherever today's card is on the page.
function refreshFunDaily() {
  document.querySelectorAll('main .fun-promo').forEach((el) => {
    el.outerHTML = funPromo();
  });
  document.querySelectorAll('main .fun-banner .fun-daily, main .arc-daily .fun-daily').forEach((el) => {
    el.outerHTML = funDaily();
  });
  refreshFunTiles();
}
// Fresh scores on the Fun page's tiles, and fresh trophies, without redrawing the page.
function refreshFunTiles() {
  document.querySelectorAll('main .arc-tile[data-game]').forEach((tile) => {
    const stat = tile.querySelector('em');
    if (stat) stat.textContent = tileStat(tile.dataset.game);
  });
  const card = document.querySelector('main .zoom-card:not(.sim-card) small');
  if (card) card.textContent = tileStat('zoom');
  const sim = document.querySelector('main .sim-card small');
  if (sim) sim.textContent = tileStat('sim');
  const shelf = document.querySelector('main .trophies');
  if (shelf) shelf.outerHTML = trophyShelf();
  const count = document.querySelector('main .arc-shelf-count');
  if (count) count.textContent = trophyCount();
  if (typeof zoomArcade !== 'undefined' && zoomArcade.refreshPics) zoomArcade.refreshPics();
}
document.getElementById('sheet').addEventListener('close', refreshFunDaily);
// The dot on the Fun tab shows until the Fun zone has been opened today.
function markFunSeen() {
  if (arcade.seen === dayKey()) return;
  arcade.seen = dayKey();
  saveArcade();
  paintFunDot();
}
function paintFunDot() {
  const dot = document.querySelector('.nav-dot');
  if (dot) dot.hidden = arcade.seen === dayKey();
}

/* ---------- Mystery Tama (daily puzzle) ---------- */
const TIER_CHIP = ['Perfect', '0–1', '2–5', '6'];
const PUZZLE_TRIES = 6;
let practice = null; // { answer, guesses, done, won } during a practice round
let freshPuzzleGuess = '';
const adultRoute = (id) => groups.get(id).find((r) => r.kind === 'Adult');
const puzzlePool = () => allIds.filter((id) => adultRoute(id));
const puzzleNumber = (d = new Date()) => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 11, 5)) / 864e5) + 1;
function dailyMystery(d = new Date()) {
  const pool = puzzlePool();
  let i = textHash('mystery ' + dayKey(d)) % pool.length;
  if (pool[i] === dailyPick(d)) i = (i + 1) % pool.length;
  return pool[i];
}
function puzzleState() {
  if (practice) return practice;
  const day = dayKey();
  if (!arcade.puzzle || arcade.puzzle.day !== day) arcade.puzzle = { day, guesses: [], done: false, won: false };
  return arcade.puzzle;
}
const puzzleAnswer = () => (practice ? practice.answer : dailyMystery());
const youngFamily = (r) => ATLAS.fields[r.field].branches[r.branch].id.split('-')[0];
const sameShell = (a, b) => MODELS.some((m) => m.fields.includes(a) && m.fields.includes(b));
function compareGuess(guess, answer) {
  const g = adultRoute(guess),
    a = adultRoute(answer);
  return {
    field: g.field === a.field ? 'hit' : sameShell(g.field, a.field) ? 'near' : 'miss',
    young: g.field === a.field && g.branch === a.branch ? 'hit' : youngFamily(g) === youngFamily(a) ? 'near' : 'miss',
    care: disputed(ATLAS.fields[g.field].branches[g.branch], g.tier) || disputed(ATLAS.fields[a.field].branches[a.branch], a.tier)
      ? 'uncertain' : g.tier === a.tier ? 'hit' : a.tier > g.tier ? 'up' : 'down',
    name: guess === answer ? 'hit' : nm(answer).localeCompare(nm(guess)) > 0 ? 'later' : 'earlier',
  };
}
function clueChips(guess, answer) {
  const g = adultRoute(guess),
    c = compareGuess(guess, answer),
    hab = HABITATS[g.field];
  const chip = (cls, label, sr, idx) => {
    const marker = cls === 'hit' ? '✓' : cls === 'near' ? '≈' : '';
    return (
      '<span class="clue clue-' +
      cls +
      '" style="--flip:' +
      idx +
      '"><span class="clue-face">' +
      (marker ? '<b class="clue-mark" aria-hidden="true">' + marker + '</b> ' : '') +
      label +
      '</span><span class="sr-only"> ' +
      sr +
      '.</span></span>'
    );
  };
  const arrow = (s) => '<b class="clue-dir" aria-hidden="true">' + s + '</b>';
  return (
    chip(
      c.field,
      '<i class="clue-sym" aria-hidden="true">' + hab.symbol + '︎</i>' + esc(hab.short),
      c.field === 'hit' ? 'Right field' : c.field === 'near' ? 'Wrong field, but one shell has both' : 'Wrong field',
      0,
    ) +
    chip(
      c.young,
      esc(nm(ATLAS.fields[g.field].branches[g.branch].id).replace(/ Young$/, '')),
      c.young === 'hit' ? 'Right Young' : c.young === 'near' ? 'Same kind of Young, in another field' : 'Wrong Young',
      1,
    ) +
    (c.care === 'uncertain'
      ? chip('miss', 'Varies', 'Sources disagree on a care tier in this comparison', 2)
      : chip(
          c.care === 'hit' ? 'hit' : 'miss',
          TIER_CHIP[g.tier] + (c.care === 'up' ? ' ' + arrow('▲') : c.care === 'down' ? ' ' + arrow('▼') : ''),
          c.care === 'hit' ? 'Right care level' : c.care === 'up' ? 'The mystery Tama allows more care mistakes' : 'The mystery Tama allows fewer care mistakes',
          2,
        )) +
    chip(
      c.name === 'hit' ? 'hit' : 'miss',
      c.name === 'later' ? 'A–Z ' + arrow('▶') : c.name === 'earlier' ? arrow('◀') + ' A–Z' : 'A–Z',
      c.name === 'hit' ? 'Right name' : c.name === 'later' ? 'Its name comes later in the alphabet' : 'Its name comes earlier in the alphabet',
      3,
    )
  );
}
function puzzlePips(st, answer) {
  let out = '';
  for (let i = 0; i < PUZZLE_TRIES; i++) {
    const gId = st.guesses[i];
    const cls = !gId ? 'is-left' : gId === answer ? 'is-win' : 'is-used';
    out += '<i class="guess-pip ' + cls + '"></i>';
  }
  return '<span class="guess-pips lit" aria-hidden="true">' + out + '</span>';
}
function puzzleBody() {
  const st = puzzleState(),
    answer = puzzleAnswer(),
    r = adultRoute(answer),
    left = PUZZLE_TRIES - st.guesses.length;
  const title = practice ? 'Practice round' : 'Puzzle #' + puzzleNumber() + ' · ' + new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
  const rows = st.guesses
    .map((id, idx) => {
      const gr = adultRoute(id);
      const fresh = id === freshPuzzleGuess && idx === st.guesses.length - 1;
      return (
        '<li class="guess' +
        (id === answer ? ' is-answer' : '') +
        (fresh ? ' is-fresh' : '') +
        '">' +
        imgButton(
          id,
          gr.field,
          gr.branch,
          gr.tier,
          '<span class="guess-ava" style="' +
            toneVars('tile', HABITATS[gr.field].tone) +
            '">' +
            nimg(id) +
            '</span><span class="guess-name">' +
            esc(nm(id)) +
            '</span><small class="guess-hab">' +
            esc(HABITATS[gr.field].short) +
            '</small>',
          'guess-who',
        ) +
        '<span class="clues">' +
        clueChips(id, answer) +
        '</span></li>'
      );
    })
    .join('');
  const table = st.guesses.length
    ? '<div class="clue-head" aria-hidden="true"><span>' +
      ic('planet') +
      'Field</span><span>' +
      ic('growth') +
      'Young</span><span>' +
      ic('heart') +
      'Care</span><span>' +
      ic('tag') +
      'Name</span></div><ol class="guesses">' +
      rows +
      '</ol>'
    : '';
  let main;
  if (st.done) {
    const s = arcade.stats;
    main =
      '<div class="puzzle-reveal" style="' +
      toneVars('tile', HABITATS[r.field].tone) +
      '"><span class="quiz-rays" aria-hidden="true"></span>' +
      nimg(answer, 'puzzle-art') +
      '</div><p class="quiz-prompt">' +
      (st.won ? 'Solved in ' + st.guesses.length + (st.guesses.length === 1 ? ' guess!' : ' guesses!') : 'It was ' + esc(nm(answer)) + '.') +
      '</p>' +
      growthStrip(answer, r) +
      '<p class="quiz-route">' +
      esc(routeLine(r)) +
      ' · ' +
      imgButton(answer, r.field, r.branch, r.tier, 'How to raise it', 'text-link') +
      '</p>' +
      (practice
        ? ''
        : '<dl class="puzzle-stats"><div><dt>Played</dt><dd>' +
          s.played +
          '</dd></div><div><dt>Solved</dt><dd>' +
          s.wins +
          '</dd></div><div><dt>Streak</dt><dd>' +
          s.streak +
          '</dd></div><div><dt>Best</dt><dd>' +
          s.best +
          '</dd></div></dl><p class="muted puzzle-next">A new mystery Tama arrives at midnight.</p>') +
      '<div class="tama-row">' +
      (practice ? '' : action('arc-share', 'Share result', 'primary')) +
      action('arc-practice', practice ? 'Another practice round' : 'Practice round', practice ? 'primary' : 'bookmark') +
      (practice ? action('arc-daily', 'Back to today’s puzzle', 'bookmark') : '') +
      '</div>';
  } else {
    main =
      '<div class="puzzle-egg" aria-hidden="true"><span class="egg-halo lit"></span><span class="egg-sp s1">✦</span><span class="egg-sp s2">✧</span><span class="egg-sp s3">✦</span><i class="mini-egg big lit"></i><b>?</b></div><p class="quiz-prompt">Which adult is it?</p><p class="puzzle-left">' +
      puzzlePips(st, answer) +
      '<span><b>' +
      left +
      '</b>' +
      (left === 1 ? ' guess' : ' guesses') +
      ' left</span></p><form class="guess-form" data-arc-guess-form><label for="arc-guess">Guess a Tama</label><input id="arc-guess" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="Type a name, like Mametchi" data-arc-guess><div class="guess-suggest" id="arc-suggest"></div></form>';
  }
  return (
    '<div class="arc puzzle" data-game="mystery"><p class="overline">' +
    esc(title) +
    '</p>' +
    main +
    table +
    '<details class="fold"><summary>How the clues work</summary><ul class="sheet-list clue-help"><li><span class="clue clue-hit">Green</span> matches the mystery Tama.</li><li><span class="clue clue-near">Yellow</span> is close: a different field found on the same shell, or the same kind of Young in another field.</li><li><b>▲</b> the mystery Tama allows more care mistakes. <b>▼</b> it allows fewer.</li><li><b>◀ ▶</b> its name comes earlier or later in the alphabet.</li><li>Only standard adults are answers. A Tama raised in several places uses its first field.</li></ul></details>' +
    gameFoot() +
    '</div>'
  );
}
function showPuzzle() {
  showSheet('Mystery Tama', puzzleBody());
  if (!puzzleState().done && !matchMedia('(pointer: coarse)').matches) sheetBody.querySelector('#arc-guess')?.focus({ preventScroll: true });
}
function puzzleSuggestions(text) {
  const st = puzzleState(),
    q = text.trim().toLowerCase();
  if (q.length < 1) return [];
  const names = puzzlePool().filter((id) => !st.guesses.includes(id));
  const starts = names.filter((id) => nm(id).toLowerCase().startsWith(q)),
    inside = names.filter((id) => !nm(id).toLowerCase().startsWith(q) && nm(id).toLowerCase().includes(q));
  // Nothing as typed: names that sound alike or are a slip away (search.js), closest first.
  if (!starts.length && !inside.length) {
    const key = searchKey(q);
    return names
      .map((id) => [id, looseRank(key, [nm(id)])])
      .filter(([, rank]) => rank < 3)
      .sort((a, b) => a[1] - b[1] || nm(a[0]).localeCompare(nm(b[0])))
      .slice(0, 6)
      .map(([id]) => id);
  }
  return [...starts, ...inside].sort((a, b) => (starts.includes(a) === starts.includes(b) ? nm(a).localeCompare(nm(b)) : starts.includes(a) ? -1 : 1)).slice(0, 6);
}
function paintSuggestions(input) {
  const box = sheetBody.querySelector('#arc-suggest');
  if (!box) return;
  const list = puzzleSuggestions(input.value);
  box.innerHTML = list.length
    ? list.map((id) => packed('arc-guess', 'id', id, nimg(id) + '<span>' + esc(nm(id)) + '</span>', 'suggest')).join('')
    : input.value.trim()
      ? '<p class="muted">No adult matches that. Check the spelling, or try fewer letters.</p>'
      : '';
  syncSheetCredit();
}
function guessPuzzle(id) {
  const st = puzzleState(),
    answer = puzzleAnswer();
  if (st.done || st.guesses.includes(id) || !Object.hasOwn(ATLAS.names, id) || !adultRoute(id)) return;
  st.guesses.push(id);
  const won = id === answer;
  if (won || st.guesses.length >= PUZZLE_TRIES) {
    st.done = true;
    st.won = won;
    if (!practice) {
      const s = arcade.stats,
        y = new Date();
      y.setDate(y.getDate() - 1);
      s.played++;
      if (won) {
        s.wins++;
        s.streak = s.last === dayKey(y) ? s.streak + 1 : 1;
        s.best = Math.max(s.best, s.streak);
        s.last = dayKey();
      } else s.streak = 0;
    }
    sfx(won ? 'win' : 'bad');
    if (won) celebrate();
  } else sfx('tap');
  if (!practice) saveArcade();
  freshPuzzleGuess = id;
  redrawGame(puzzleBody(), st.done ? '.puzzle .tama-row button' : matchMedia('(pointer: coarse)').matches ? '.guess:last-child .guess-who' : '#arc-guess');
  freshPuzzleGuess = '';
  broadcast(
    won ? 'Solved. It was ' + nm(answer) : st.done ? 'Out of guesses. It was ' + nm(answer) : nm(id) + ' is not it. ' + (PUZZLE_TRIES - st.guesses.length) + ' guesses left',
  );
}
function sharePuzzle() {
  const st = puzzleState(),
    answer = puzzleAnswer();
  const icon = { hit: '🟩', near: '🟨', miss: '⬜', up: '🔼', down: '🔽', later: '▶️', earlier: '◀️', uncertain: '❔' };
  const lines = st.guesses.map((id) => {
    const c = compareGuess(id, answer);
    return icon[c.field] + icon[c.young] + icon[c.care] + icon[c.name];
  });
  shareText(
    'Tama Atlas · Mystery Tama #' +
      puzzleNumber() +
      ' · ' +
      (st.won ? st.guesses.length : 'X') +
      '/' +
      PUZZLE_TRIES +
      '\n' +
      lines.join('\n') +
      '\nhttps://tamaatlas.com/#fun/mystery',
  );
}

/* ---------- Memory match ---------- */
const match = { size: 'easy', cards: [], open: [], moves: 0, left: 0, start: 0, lock: false, seconds: 0 };
function newMatch(size) {
  stopTimers();
  const pairs = MATCH_SIZES[size][0],
    ids = [];
  for (const id of shuffled(quizPool(state.model))) {
    if (ids.length === pairs) break;
    if (!ids.some((x) => twinBase(x) === twinBase(id))) ids.push(id);
  }
  Object.assign(match, {
    size,
    cards: shuffled([...ids, ...ids]).map((id) => ({ id, open: false, done: false })),
    open: [],
    moves: 0,
    left: ids.length,
    start: 0,
    lock: false,
    seconds: 0,
  });
}
// Stars for a finished board: three for close to a perfect memory, two for under two looks a pair, one for finishing.
const matchStars = () => {
  const pairs = match.cards.length / 2;
  return match.moves <= pairs + Math.ceil(pairs / 3) ? 3 : match.moves <= pairs * 2 ? 2 : 1;
};
const cardLabel = (c, i) => 'Card ' + (i + 1) + ', ' + (c.done ? nm(c.id) + ', matched' : c.open ? nm(c.id) : 'face down');
function matchBody() {
  const best = arcade.match[match.size];
  const sizes = Object.entries(MATCH_SIZES)
    .map(([k, [, label]]) => packed('arc-match-size', 'size', k, label, 'choice' + (k === match.size ? ' active' : ''), selected(k === match.size)))
    .join('');
  const cards = match.cards
    .map((c, i) => {
      const r = funRoute(c.id, state.model);
      return (
        '<button type="button" class="mcard' +
        (c.open || c.done ? ' open' : '') +
        (c.done ? ' done' : '') +
        '" data-action="arc-card" data-i="' +
        i +
        '" aria-label="' +
        esc(cardLabel(c, i)) +
        '"' +
        (c.done ? ' disabled' : '') +
        '><span class="mcard-back" aria-hidden="true"></span><span class="mcard-face" aria-hidden="true" style="' +
        toneVars('tile', funTone(r)) +
        '">' +
        nimg(c.id) +
        '</span></button>'
      );
    })
    .join('');
  const won = !match.left;
  return (
    '<div class="arc match" data-game="match"><div class="route-tabs match-sizes" role="group" aria-label="Board size">' +
    sizes +
    '</div><div class="match-bar"><span>Moves <b id="match-moves">' +
    match.moves +
    '</b></span><span>Pairs left <b id="match-left">' +
    match.left +
    '</b></span><span>Best <b>' +
    (best || '–') +
    '</b></span></div>' +
    (won
      ? '<p class="quiz-verdict match-win"><span class="match-stars" aria-label="' +
        matchStars() +
        ' of 3 stars">' +
        '★'.repeat(matchStars()) +
        '☆'.repeat(3 - matchStars()) +
        '</span> All pairs found in ' +
        match.moves +
        ' moves and ' +
        match.seconds +
        ' seconds' +
        (best === match.moves ? '. That is your best!' : '.') +
        '</p>'
      : '') +
    (won ? '' : '<p class="match-readout" id="match-readout">Turn over two cards.</p>') +
    '<div class="mgrid size-' +
    match.size +
    '" tabindex="-1" role="group" aria-label="Cards">' +
    cards +
    '</div><div class="tama-row">' +
    action('arc-match-new', won ? 'Play again' : 'Shuffle and restart', won ? 'primary' : 'bookmark') +
    '</div>' +
    gameFoot() +
    '</div>'
  );
}
function showMatch() {
  newMatch(match.size);
  showSheet('Memory match', matchBody());
}
function paintCard(i) {
  const c = match.cards[i],
    el = sheetBody.querySelector('.mcard[data-i="' + i + '"]');
  if (!el) return;
  el.classList.toggle('open', c.open || c.done);
  el.classList.toggle('done', c.done);
  el.disabled = c.done;
  el.setAttribute('aria-label', cardLabel(c, i));
}
function flipCard(i) {
  const c = match.cards[i];
  if (!c || match.lock || c.open || c.done) return;
  if (!match.start) match.start = Date.now();
  c.open = true;
  paintCard(i);
  const readout = sheetBody.querySelector('#match-readout');
  if (readout) readout.textContent = nm(c.id);
  match.open.push(i);
  if (match.open.length < 2) {
    sfx('flip');
    broadcast(nm(c.id));
    return;
  }
  match.moves++;
  const [a, b] = match.open;
  const movesEl = sheetBody.querySelector('#match-moves');
  if (movesEl) movesEl.textContent = match.moves;
  if (match.cards[a].id === match.cards[b].id) {
    match.cards[a].done = match.cards[b].done = true;
    match.open = [];
    match.left--;
    paintCard(a);
    paintCard(b);
    const leftEl = sheetBody.querySelector('#match-left');
    if (leftEl) leftEl.textContent = match.left;
    if (match.left) {
      if (readout) readout.textContent = 'Pair found · ' + nm(c.id);
      sfx('good');
      broadcast('A pair: ' + nm(c.id) + '. ' + match.left + ' pairs left');
      return;
    }
    match.seconds = Math.max(1, Math.round((Date.now() - match.start) / 1000));
    if (!arcade.match[match.size] || match.moves < arcade.match[match.size]) arcade.match[match.size] = match.moves;
    saveArcade();
    sfx('win');
    celebrate();
    later(() => redrawGame(matchBody(), '[data-action="arc-match-new"]'), 500);
    broadcast('All pairs found in ' + match.moves + ' moves');
    return;
  }
  match.lock = true;
  sfx('flip');
  if (readout) readout.textContent = nm(match.cards[a].id) + ' and ' + nm(c.id);
  broadcast(nm(c.id) + '. Not a pair');
  later(() => {
    match.cards[a].open = match.cards[b].open = false;
    match.open = [];
    match.lock = false;
    paintCard(a);
    paintCard(b);
  }, 900);
}

/* ---------- Growth trivia ---------- */
const TRIVIA_FACTS = [
  [
    'When are Food and Snacks half price in the Lab shop?',
    ['On the 5th, 15th and 25th', 'On the 10th, 20th and 30th', 'Every Sunday', 'On the 1st of each month'],
    'Toys and Deco items take the 10th, 20th and 30th.',
  ],
  ['From what time can you wake your Tama in the morning?', ['6:00 AM', '5:00 AM', '8:00 AM', '10:00 AM'], 'Left alone, it wakes on its own at 10:00 AM.'],
  ['When does your Tama fall asleep on its own?', ['10:00 PM', '7:00 PM', '9:00 PM', 'Midnight'], 'You can put it to bed yourself from 7:00 PM.'],
  ['How many released Tamas fit in one Tama Field before any expansion?', ['Four', 'Two', 'Six', 'Eight'], 'The expansion on newer shells raises it to eight.'],
  [
    'How long can a call go unanswered before it becomes a care mistake?',
    ['About 15 minutes', 'About 5 minutes', 'About 30 minutes', 'About an hour'],
    'The call comes from an empty Hunger or Happy meter.',
  ],
  ['How many matching field cells turn Babymarutchi into a Kid?', ['Four', 'Two', 'Three', 'Five'], 'One cell arrives about every 15 minutes awake.'],
  ['How many points of one food type make a food cell?', ['Five', 'Three', 'Four', 'Ten'], 'A +4 dish plus a +1 ingredient does it in two servings.'],
  ['Perfect care needs zero mistakes and how many full refills of each meter during Young?', ['Five', 'Three', 'Four', 'Ten'], 'Five full Hunger and five full Happy refills.'],
  ['What is the highest number of care mistakes the device counts?', ['Six', 'Five', 'Ten', 'Nine'], 'Six always gives the last adult of that Young.'],
  ['How many adults fit in My Lab’s garden?', ['Six', 'Four', 'Eight', 'Ten'], 'A seventh swaps with one already inside.'],
  [
    'Which shells can play the two-player Link minigames?',
    ['Orange Tropics, White Glacier and Neon Planets', 'Every shell', 'Only Neon Planets', 'Pink Land, Blue Water and Purple Sky'],
    'The first four shells do not have them.',
  ],
  [
    'How do you open Lab Mode?',
    ['Press and hold the zoom dial', 'Press A and C together', 'Turn the dial all the way in', 'Press B three times'],
    'Minigames, the shop and settings live there.',
  ],
  [
    'On which days may shooting stars appear at night?',
    ['Days that are multiples of seven', 'The 1st of the month', 'Every Friday', 'Days ending in 5'],
    'That is the 7th, 14th, 21st and 28th.',
  ],
  [
    'What does a Golden Peach do?',
    ['Removes one care mistake', 'Fills both meters', 'Hatches a new egg', 'Doubles Gotchi Points'],
    'It comes from Egg Hunt on Orange Tropics and White Glacier, and fans find it on Neon Planets too.',
  ],
  ['Which of these cannot breed?', ['Bbmarutchi', 'Mametchi', 'Kuchipatchi', 'Meowtchi'], 'Release it to start the next generation.'],
  ['At which Planet Level does your second field open?', ['Level 4', 'Level 2', 'Level 6', 'Level 10'], 'The third field opens at Level 6.'],
  ['In Flags, how many rounds must you complete for the full +10 Happy?', ['All ten', 'Five', 'Eight', 'Seven'], 'Eight or nine rounds give +5.'],
];
const TRIVIA_CARE = ['perfect care', 'zero or one care mistake, short of perfect care', 'two to five care mistakes', 'six care mistakes'];
const trivia = { list: [], at: 0, picked: null, score: 0, done: false };
function triviaQuestion() {
  const kind = pick(['food', 'adult', 'adult', 'care', 'young', 'secret', 'field', 'fact', 'fact', 'souvenir', 'stars', 'menu']);
  const fid = pick(Object.keys(ATLAS.fields)),
    f = ATLAS.fields[fid],
    bi = Math.floor(Math.random() * 4),
    b = f.branches[bi],
    t = pick(b.adults.map((id, index) => index).filter((index) => !disputed(b, index))),
    place = titleField(fid);
  const withArt = (id) => ({ label: nm(id), img: id });
  if (kind === 'food') {
    const options = f.branches.map((x, i) => ({ label: i < 3 ? familyTitle(familyAt(fid, i)) : 'No leading cell', food: familyAt(fid, i)?.icon }));
    return {
      q: 'In ' + place + ', which food cell leads to ' + nm(b.id) + '?',
      art: b.id,
      options,
      answer: bi,
      why: bi < 3 ? nm(b.id) + ' comes from ' + options[bi].label.toLowerCase() + '.' : 'Zero completed cells or a tie for the lead gives ' + nm(b.id) + '.',
    };
  }
  if (kind === 'adult')
    return {
      q: 'In ' + place + ', which adult does ' + nm(b.id) + ' become with ' + TRIVIA_CARE[t] + '?',
      art: b.id,
      options: b.adults.map(withArt),
      answer: t,
      why: nm(b.adults[t]) + ' is the ' + TIERS[t].title.toLowerCase() + ' adult of ' + nm(b.id) + '.',
      detail: [b.adults[t], fid, bi, t],
    };
  if (kind === 'care')
    return {
      q: 'What care does ' + nm(b.adults[t]) + ' need from ' + nm(b.id) + ' in ' + place + '?',
      art: b.adults[t],
      options: TIERS.map((x) => ({ label: x.title })),
      answer: t,
      why: TIERS[t].detail,
      detail: [b.adults[t], fid, bi, t],
    };
  if (kind === 'young')
    return {
      q: 'In ' + place + ', which Young grows into ' + nm(b.adults[t]) + '?',
      art: b.adults[t],
      options: f.branches.map((x) => withArt(x.id)),
      answer: bi,
      why: nm(b.adults[t]) + ' grows from ' + nm(b.id) + ' with ' + TRIVIA_CARE[t] + '.',
      detail: [b.adults[t], fid, bi, t],
    };
  if (kind === 'secret') {
    const s = pick(ATLAS.specials),
      right = MODELS.find((m) => m.name === s.model),
      others = shuffled(MODELS.filter((m) => m !== right)).slice(0, 3),
      options = shuffled([right, ...others]);
    return {
      q: 'Which shell’s secret adult is ' + nm(s.id) + '?',
      art: s.id,
      options: options.map((m) => ({ label: m.name })),
      answer: options.indexOf(right),
      why: nm(s.id) + ' needs ' + right.name + ' and Playdates with two other shell colours during Young.',
      detail: [s.id, s.field, null, null],
    };
  }
  if (kind === 'field') {
    const id = b.adults[t],
      homes = groups
        .get(id)
        .filter((r) => r.field)
        .map((r) => r.field),
      others = shuffled(Object.keys(ATLAS.fields).filter((x) => !homes.includes(x))).slice(0, 3),
      options = shuffled([fid, ...others]);
    return {
      q: 'Where can you raise ' + nm(id) + '?',
      art: id,
      options: options.map((x) => ({ label: titleField(x) })),
      answer: options.indexOf(fid),
      why: nm(id) + ' grows from ' + nm(b.id) + ' in ' + place + '.',
      detail: [id, fid, bi, t],
    };
  }
  if (kind === 'souvenir') {
    // Travel souvenirs, from the guide's travel table.
    const ids = Object.keys(TRAVEL_PAIRS),
      right = pick(ids),
      gift = pick(TRAVEL_PAIRS[right][1]),
      options = shuffled([right, ...shuffled(ids.filter((x) => x !== right)).slice(0, 3)]);
    return {
      q: 'Which planet do you travel to for the ' + gift + '?',
      options: options.map((x) => ({ label: TRAVEL_PAIRS[x][0] })),
      answer: options.indexOf(right),
      why: TRAVEL_PAIRS[right][0] + ' gives the ' + TRAVEL_PAIRS[right][1].join(' or the ') + '.',
    };
  }
  if (kind === 'stars') {
    // Three-star scores in the Lab minigames, from the guide's rank table.
    const g = pick(['milk', 'meals', 'poo', 'dust', 'meteor']),
      [, two, three] = SCORE_GAMES[g].cuts,
      big = three >= 20,
      options = shuffled([three, two, three + (big ? 5 : 2), Math.max(1, two - (big ? 6 : 2))]);
    return {
      q: 'In ' + PLAY_GAMES[g][0] + ', how many ' + SCORE_GAMES[g].unit.toLowerCase() + ' earn all three stars?',
      options: options.map((n) => ({ label: String(n) })),
      answer: options.indexOf(three),
      why: 'Two stars start at ' + two + '. Three stars pay the most Gotchi Points.',
    };
  }
  if (kind === 'menu') {
    // Which shells have which Tama Play games, from the guide's Play menus.
    const game = pick(['flags', 'ufos']),
      without = Object.keys(PLAY_MENUS).find((fam) => !PLAY_MENUS[fam].tama.includes(game)),
      shellOf = { base: 'Pink Land', jade: 'Jade Forest', late: 'Orange Tropics', neon: 'Neon Planets' },
      options = shuffled(Object.keys(shellOf));
    return {
      q: 'Which of these shells does not have ' + PLAY_GAMES[game][0] + ' in its Play menu?',
      options: options.map((fam) => ({ label: shellOf[fam] })),
      answer: options.indexOf(without),
      why: shellOf[without] + ' has ' + PLAY_MENUS[without].tama.map((id) => PLAY_GAMES[id][0]).join(', ') + ' instead.',
    };
  }
  const [q, answers, why] = pick(TRIVIA_FACTS),
    options = shuffled(answers);
  return { q, options: options.map((label) => ({ label })), answer: options.indexOf(answers[0]), why };
}
function newTrivia() {
  const list = [];
  let guard = 0;
  while (list.length < 10 && guard++ < 200) {
    const q = triviaQuestion();
    if (!list.some((x) => x.q === q.q)) list.push(q);
  }
  Object.assign(trivia, { list, at: 0, picked: null, score: 0, done: false });
}
function triviaBody() {
  if (trivia.done) {
    const s = trivia.score,
      verdict = s === 10 ? 'Perfect score!' : s >= 8 ? 'Field expert.' : s >= 5 ? 'Good going.' : 'Every Tama keeper starts somewhere.';
    return (
      '<div class="arc trivia" data-game="trivia"><div class="trivia-score"><b>' +
      s +
      '</b><span>out of 10</span></div><p class="quiz-verdict">' +
      verdict +
      '</p><p class="muted trivia-best">Your best is ' +
      arcade.trivia +
      ' out of 10.</p><div class="tama-row">' +
      action('arc-trivia-new', 'Play again', 'primary') +
      '<a class="bookmark" href="#growth" data-dismiss-sheet>Study the growth charts</a></div>' +
      gameFoot() +
      '</div>'
    );
  }
  const q = trivia.list[trivia.at],
    done = trivia.picked != null,
    hasArt = q.options.some((o) => o.img || o.food);
  const options = q.options
    .map((o, i) => {
      const cls = done ? (i === q.answer ? ' is-right' : i === trivia.picked ? ' is-wrong' : '') : '';
      const picture = o.img ? nimg(o.img) : o.food ? foodImage(o.food) : '';
      return packed('arc-trivia-pick', 'i', i, picture + '<span>' + esc(o.label) + '</span>', 'quiz-option trivia-option' + cls, done ? 'disabled' : '');
    })
    .join('');
  return (
    '<div class="arc trivia" data-game="trivia"><div class="trivia-top"><span class="overline">Question ' +
    (trivia.at + 1) +
    ' of 10</span><span class="quiz-score">Score <b>' +
    trivia.score +
    '</b></span></div><div class="trivia-track" aria-hidden="true"><i style="width:' +
    (trivia.at + (done ? 1 : 0)) * 10 +
    '%"></i></div><div class="trivia-q">' +
    (q.art ? '<span class="trivia-art">' + nimg(q.art) + '</span>' : '') +
    '<h3>' +
    esc(q.q) +
    '</h3></div><div class="quiz-options' +
    (hasArt ? ' with-art' : ' one-col') +
    '" tabindex="-1" role="group" aria-label="Answers">' +
    options +
    '</div><div class="quiz-feedback" role="status" aria-live="polite">' +
    (done
      ? '<p class="quiz-verdict">' +
        (trivia.picked === q.answer ? 'Correct!' : 'Not quite.') +
        '</p><p class="trivia-why">' +
        esc(q.why) +
        (q.detail ? ' ' + imgButton(q.detail[0], q.detail[1], q.detail[2], q.detail[3], 'See the route', 'text-link') : '') +
        '</p>'
      : '') +
    '</div>' +
    (done ? '<div class="tama-row">' + action('arc-trivia-next', trivia.at === 9 ? 'See my score' : 'Next question →', 'primary trivia-next') + '</div>' : '') +
    gameFoot() +
    '</div>'
  );
}
function showTrivia() {
  newTrivia();
  showSheet('Growth trivia', triviaBody());
}
function pickTrivia(i) {
  const q = trivia.list[trivia.at];
  if (trivia.done || trivia.picked != null || !q.options[i]) return;
  trivia.picked = i;
  const right = i === q.answer;
  if (right) trivia.score++;
  sfx(right ? 'good' : 'bad');
  redrawGame(triviaBody(), '.trivia-next');
  broadcast((right ? 'Correct. ' : 'Not quite. The answer is ' + q.options[q.answer].label + '. ') + q.why);
}
function nextTrivia() {
  if (trivia.picked == null) return;
  if (trivia.at === 9) {
    trivia.done = true;
    if (trivia.score > arcade.trivia) {
      arcade.trivia = trivia.score;
      saveArcade();
    }
    if (trivia.score >= 8) {
      sfx('win');
      celebrate();
    }
    redrawGame(triviaBody(), '[data-action="arc-trivia-new"]');
    broadcast('You scored ' + trivia.score + ' out of 10');
    return;
  }
  trivia.at++;
  trivia.picked = null;
  redrawGame(triviaBody(), '.quiz-options');
}

/* ---------- Mystery egg ---------- */
const egg = { taps: 0, id: null };
function eggBody() {
  const m = modelsById[state.model],
    hatched = egg.taps >= 3,
    r = egg.id ? funRoute(egg.id, state.model) : null;
  return (
    '<div class="arc eggs" data-game="egg" style="--shell:' +
    m.accent +
    ';' +
    toneVars('shell-tint', m.tint) +
    '"><p class="sheet-p">' +
    (hatched ? 'Here is an idea for your next Tama on ' + esc(m.name) + '.' : 'Tap the egg three times to hatch a Tama you have not raised yet on ' + esc(m.name) + '.') +
    '</p><div class="egg-stage' +
    (hatched ? ' hatched' : '') +
    '">' +
    (hatched
      ? '<span class="quiz-rays" aria-hidden="true"></span><span class="egg-half top lit" aria-hidden="true"></span><span class="egg-half bottom lit" aria-hidden="true"></span>' +
        nimg(egg.id, 'egg-baby')
      : '<button type="button" class="egg-button crack-' +
        egg.taps +
        '" data-action="arc-egg-tap" aria-label="Mystery egg. Tap to crack it. ' +
        (3 - egg.taps) +
        ' taps to go"><span class="egg-shell lit"><i class="egg-crack"></i></span></button>') +
    '</div>' +
    (hatched
      ? '<p class="quiz-prompt">' +
        esc(nm(egg.id)) +
        '</p>' +
        growthStrip(egg.id, r) +
        '<p class="quiz-route">' +
        esc(routeLine(r)) +
        '</p><div class="tama-row">' +
        imgButton(egg.id, r.field, r.branch, r.tier, 'How to raise it', 'primary') +
        action('arc-egg-new', 'Hatch another', 'bookmark') +
        '</div>'
      : '<p class="egg-count" aria-hidden="true">' + ['Tap! Tap! Tap!', 'It’s cracking…', 'One more!'][egg.taps] + '</p>') +
    gameFoot() +
    '</div>'
  );
}
function showEgg() {
  egg.taps = 0;
  egg.id = null;
  showSheet('Mystery egg', eggBody());
}
function tapEgg() {
  if (egg.taps >= 3) return;
  egg.taps++;
  if (egg.taps < 3) {
    sfx('crack');
    redrawGame(eggBody(), '.egg-button');
    return;
  }
  const scope = state.model,
    all = collectibleIds(scope).filter((id) => funRoute(id, scope).kind !== 'Alternate'),
    fresh = all.filter((id) => !raised.has(id));
  egg.id = pick(fresh.length ? fresh : all);
  arcade.eggs++;
  saveArcade();
  sfx('pop');
  celebrate();
  redrawGame(eggBody(), '.eggs .tama-row button');
  broadcast('The egg hatched. Try raising ' + nm(egg.id));
}

/* ---------- Events ---------- */
function arcadeClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'arc-open':
      openGame(d.game);
      return;
    case 'arc-sound':
      arcade.sound = !arcade.sound;
      saveArcade();
      document.querySelectorAll('.arc-sound').forEach((b) => {
        b.textContent = '♪︎ Sound ' + (arcade.sound ? 'on' : 'off');
        b.setAttribute('aria-pressed', String(arcade.sound));
      });
      sfx('good');
      broadcast('Sound ' + (arcade.sound ? 'on' : 'off'));
      return;
    case 'arc-fact': {
      factIndex = (factIndex + 1) % FACTS.length;
      const el = document.getElementById('arc-fact-text');
      if (el) el.textContent = FACTS[factIndex];
      broadcast(FACTS[factIndex]);
      return;
    }
    case 'arc-guess':
      guessPuzzle(d.id);
      return;
    case 'arc-share':
      sharePuzzle();
      return;
    case 'arc-practice': {
      const pool = puzzlePool().filter((id) => id !== dailyMystery());
      practice = { answer: pick(pool), guesses: [], done: false, won: false };
      redrawGame(puzzleBody(), '#arc-guess');
      return;
    }
    case 'arc-daily':
      practice = null;
      redrawGame(puzzleBody(), puzzleState().done ? '.puzzle .tama-row button' : '#arc-guess');
      return;
    case 'arc-match-size':
      if (!MATCH_SIZES[d.size]) return;
      newMatch(d.size);
      redrawGame(matchBody(), '.match-sizes .active');
      return;
    case 'arc-match-new':
      newMatch(match.size);
      redrawGame(matchBody(), '.mgrid');
      return;
    case 'arc-card':
      flipCard(Number(d.i));
      return;
    case 'arc-trivia-pick':
      pickTrivia(Number(d.i));
      return;
    case 'arc-trivia-next':
      nextTrivia();
      return;
    case 'arc-trivia-new':
      newTrivia();
      redrawGame(triviaBody(), '.quiz-options');
      return;
    case 'arc-egg-tap':
      tapEgg();
      return;
    case 'arc-egg-new':
      egg.taps = 0;
      egg.id = null;
      redrawGame(eggBody(), '.egg-button');
      return;
    default:
      if (typeof practiceClick === 'function') practiceClick(a);
      if (typeof extrasClick === 'function') extrasClick(a);
  }
}
document.addEventListener('input', (e) => {
  if (e.target.matches && e.target.matches('[data-arc-guess]')) paintSuggestions(e.target);
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches || !e.target.matches('[data-arc-guess-form]')) return;
  e.preventDefault();
  const input = e.target.querySelector('[data-arc-guess]'),
    list = puzzleSuggestions(input.value);
  if (list.length) guessPuzzle(list[0]);
});
