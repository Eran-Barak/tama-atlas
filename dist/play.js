'use strict';

const playState = {
  section: 'games',
  item: 'flags',
  set: 0,
  row: { flags: 0, matching: 0, ufos: 0 },
  difficulty: 'Easy',
  scores: {},
  deviceTime: '',
  tripMarks: new Set(),
};
try {
  const marks = JSON.parse(localStorage.getItem('paradise-travel-v1') || '[]');
  if (Array.isArray(marks)) playState.tripMarks = new Set(marks.filter((key) => typeof key === 'string'));
} catch {}

function bookForModel(mid) {
  if (mid === 'orange' || mid === 'white') return 'late';
  if (mid === 'jade' || mid === 'neon') return mid;
  return 'base';
}
function playMenu(mid) {
  return { ...PLAY_MENUS[bookForModel(mid)], companion: COMPANION_GAMES };
}
function tripChoices(mid) {
  const levels = TRAVEL_LEVELS[bookForModel(mid)];
  return levels ? Object.keys(levels) : ['sweet'];
}
function setPlayRoute(mid, section, item) {
  const previous = playState.item;
  const allowed = mid === 'neon' ? ['games', 'timing', 'travel', 'planets'] : ['games', 'timing', 'travel'];
  playState.section = allowed.includes(section) ? section : 'games';
  if (playState.section === 'games') {
    const menu = playMenu(mid),
      ids = Object.values(menu).flat();
    playState.item = ids.includes(item) ? item : !item && ids.includes(previous) ? previous : menu.tama[0];
  } else if (playState.section === 'travel') {
    const choices = tripChoices(mid);
    playState.item = choices.includes(item) ? item : choices[0];
  } else playState.item = '';
}
// The guide numbers patterns from one. An omitted or unsupported selection starts at the first row.
function readPlayPattern(params) {
  const index = (name, count) => {
    const value = Number(params.get(name));
    return Number.isInteger(value) && value > 0 && value <= count ? value - 1 : 0;
  };
  if (playState.item === 'flags') {
    playState.set = index('set', FLAG_SETS.length);
    playState.row.flags = index('round', FLAG_SETS[playState.set].length);
  } else if (playState.item === 'ufos') playState.row.ufos = index('run', UFO_PATTERNS.length);
  else if (playState.item === 'matching') playState.row.matching = index('row', CARD_PATTERNS.length);
}
function playPath(destination = '') {
  const path = [state.model, playState.section, playState.item, destination].filter(Boolean).join('/');
  const params = new URLSearchParams();
  if (playState.item === 'flags') {
    if (playState.set) params.set('set', playState.set + 1);
    if (playState.row.flags) params.set('round', playState.row.flags + 1);
  } else if (playState.item === 'ufos' && playState.row.ufos) params.set('run', playState.row.ufos + 1);
  else if (playState.item === 'matching' && playState.row.matching) params.set('row', playState.row.matching + 1);
  return path + (params.size ? '?' + params : '');
}
function playLaunch(destination, label, cls = 'bookmark play-launch') {
  return '<a class="' + cls + '" data-action="play-launch" data-id="' + destination +
    '" href="#play/' + esc(playPath(destination)) + '">' + label + '</a>';
}
function openPlayDestination(destination) {
  const id = playState.item;
  if (destination === 'practice') {
    if (id === 'flags') openGame('flags', playState.set);
    else openGame('ufo', playState.row.ufos);
  } else if (destination === 'simulator') {
    const group = playGroup(id, playMenu(state.model));
    openGame('sim-' + (group === 'companion' ? 'lab' : state.model));
  }
}
function playSheetName() {
  const [view, model, section, game, destination] = location.hash.split('?')[0].split('/');
  if (view !== '#play' || model !== state.model || section !== 'games' || game !== playState.item) return '';
  if (destination === 'practice' && (game === 'flags' || game === 'ufos')) return destination;
  if (destination === 'simulator' && playGroup(game, playMenu(model)) !== 'link') return destination;
  return '';
}
function focusPlayLaunch(destination) {
  if (destination !== 'practice' && destination !== 'simulator') return false;
  const link = (sheet.open ? sheetBody : guide).querySelector('[data-action="play-launch"][data-id="' + destination + '"]');
  if (link) link.focus();
  return !!link;
}
function closePlayDestination() {
  const destination = playSheetName();
  if (!destination) return false;
  returnFocus = null;
  if (history.state?.fromPlayGuide) history.back();
  else {
    history.replaceState(null, '', '#play/' + playPath());
    focusPlayLaunch(destination);
  }
  return true;
}
function guideLink(hash, title, cls = 'food-link') {
  return '<a class="' + cls + '" href="#' + hash + '">' + esc(title) + '</a>';
}
function activePlayButton(name, id, label, isActive, cls = 'play-chip') {
  return packed('play-' + name, 'id', id, esc(label), cls + (isActive ? ' active' : ''), selected(isActive));
}
function playArt(kind, id, cls = '', alt = '') {
  return '<img class="' + cls + '" src="art/play/' + kind + '/' + id + '.webp" alt="' + esc(alt) + '" loading="lazy" decoding="async">';
}
function playManual(mid, other, page) {
  const key = other || bookForModel(mid);
  const label = 'Bandai · ' + (key === 'companion' ? 'My Lab' : modelsById[mid].name) + ' manual';
  return sourceLink(PLAY_BOOKS[key] + (page ? '#page=' + page : ''), label + (page ? ' · p. ' + page : ''));
}
// A credit line under a game's guide, with a link to where the maker publishes (Neo_Mametchi's forum) when known.
function playCredit(key) {
  const text = PLAY_CREDITS[key];
  if (!text) return '';
  return '<p class="tool-credit">' + esc(text) + (/Neo_Mametchi/.test(text) ? ' ' + sourceLink(SOURCES.labsearch[2], 'Neo_Mametchi’s charts') : '') + '</p>';
}
function playGuide() {
  const mid = state.model;
  const tabs = { games: 'Minigames', timing: 'Timing', travel: 'Travel' };
  if (mid === 'neon') tabs.planets = 'Neon growth';
  const tabBar = Object.entries(tabs)
    .map(([k, v]) =>
      packed('play-section', 'id', k, ic({ games: 'play', timing: 'clock', travel: 'planet', planets: 'sparkle' }[k]) + '<span>' + esc(v) + '</span>', 'activity-tab' + (playState.section === k ? ' active' : ''), selected(playState.section === k)),
    )
    .join('');
  const panels = { games: gamesPanel, timing: timingPanel, travel: travelPanel, planets: neonPanel };
  return (
    '<div class="play-page">' +
    intro('Tamagotchi Paradise', 'Play & care', 'Game answers, sleep times and travel.', 'play') +
    modelCards() +
    '<nav class="activity-tabs" aria-label="Play and care topics">' +
    tabBar +
    '</nav>' +
    panels[playState.section]() +
    '</div>'
  );
}
function playGroup(id, menu) {
  return Object.keys(menu).find((key) => menu[key].includes(id)) || 'tama';
}
function playGameName(id, mid) {
  return id === 'poo' && mid === 'neon' ? 'Cleaning Poo' : PLAY_GAMES[id][0];
}
function gamePicture(id, cls) {
  return id === 'playdate'
    ? '<img class="' + cls + ' companion-photo" alt="" src="art/models/my-lab-tamagotchi.webp">'
    : playArt('games', id, cls, cls ? PLAY_GAMES[id][0] + ' game screen' : '');
}
function gamesPanel() {
  const mid = state.model,
    menu = playMenu(mid),
    id = playState.item,
    group = playGroup(id, menu);
  const g = PLAY_GAMES[id],
    m = modelsById[mid],
    info = PLAY_GROUPS[group];
  const options = Object.entries(menu)
    .map(
      ([key, ids]) =>
        '<optgroup label="' +
        esc(key === 'companion' ? 'My Lab accessory' : PLAY_GROUPS[key][0]) +
        '">' +
        ids.map((k) => choice(k, playGameName(k, mid), id === k)).join('') +
        '</optgroup>',
    )
    .join('');
  const selectGame =
    '<label class="control game-select"><span>Game or activity</span><select data-play-control="game">' + options + '</select></label>';
  const pickup = gamePicture(id, 'game-shot'),
    title = playGameName(id, mid);
  const unlock = Object.entries(GAME_UNLOCKS[bookForModel(mid)] || {}).find(([, ids]) => ids.includes(id));
  const context = group === 'companion' ? 'My Lab accessory' : m.name + ' · ' + info[0];
  const header =
    '<div class="game-top">' +
    pickup +
    '<div><span class="overline">' +
    esc(context) +
    '</span><h2>' +
    esc(title) +
    '</h2><p>' +
    esc(g[1]) +
    '</p></div></div>';
  const controls =
    '<details class="fold game-controls"' +
    (Object.hasOwn(playState.row, id) || SCORE_GAMES[id] ? '' : ' open') +
    '><summary>Device menu and controls</summary>' +
    (group === 'companion' ? '' : '<p>' + esc(info[1]) + '</p>') +
    '<p>' +
    esc(g[2]) +
    '</p></details>';
  const simulatorButton = group === 'link' ? '' :
    playLaunch('simulator', ic('play') + ' Open ' + (group === 'companion' ? 'My Lab' : esc(m.name)) + ' simulator');
  let body = '';
  if (Object.hasOwn(playState.row, id)) body = solutionPanel(id);
  if (group === 'lab' && SCORE_GAMES[id]) body = scorePanel(id);
  if (group === 'lab' && !SCORE_GAMES[id])
    body =
      '<div class="guide-note">This game awards Gotchi Points on Easy, Normal or Hard. Its individual star thresholds are outside the six-game scoring chart.</div>';
  if (group === 'companion' && COMPANION_DETAIL[id])
    body =
      '<dl class="activity-list">' +
      COMPANION_DETAIL[id].map(([name, desc]) => '<div><dt>' + esc(name) + '</dt><dd>' + esc(desc) + '</dd></div>').join('') +
      '</dl>';
  if (group === 'link')
    body =
      '<div class="guide-note"><b>Compatible partners</b> · Orange Tropics, White Glacier or Neon Planets. Each player needs one compatible shell.</div>';
  if (group === 'tama' && !body)
    body =
      '<div class="guide-note">' +
      careImage('happy') +
      ' Games in Tama Play refill the Happy meter. During Young, each refill that brings it back to full adds a Happy care cell.</div>';
  const levelNote = unlock ? 'Available from Planet Level ' + unlock[0] + '. Normal opens at Level 6 and Hard at Level 9.' : '';
  const book = group === 'companion' ? group : bookForModel(mid);
  const pages = GAME_MANUAL_PAGES[book];
  return (
    '<article class="activity-panel game-panel">' +
    selectGame +
    header +
    controls +
    body +
    simulatorButton +
    '<div class="play-sources">' +
    (levelNote ? '<span>' + esc(levelNote) + '</span>' : '') +
    playManual(mid, book, pages[id] || pages[group]) +
    (unlock ? sourceLink(SOURCES.menuLevels[2], 'Game unlock levels') : '') +
    '</div></article>'
  );
}
function tableMarkup(caption, headers, rows, cls = '') {
  return (
    '<div class="play-table-wrap"><table class="play-table ' +
    cls +
    '"><caption class="sr-only">' +
    esc(caption) +
    '</caption><thead><tr>' +
    headers.map((t) => '<th scope="col">' + esc(t) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (cells) => '<tr>' + cells.map((x, i) => (i ? '<td>' + esc(x) + '</td>' : '<th scope="row">' + esc(x) + '</th>')).join('') + '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  );
}
function playSelect(key, label, items, active) {
  return (
    '<label class="control"><span>' +
    esc(label) +
    '</span><select data-play-control="' +
    key +
    '">' +
    items.map(([v, t]) => choice(v, t, String(active) === String(v))).join('') +
    '</select></label>'
  );
}
function rowChooser(length, current, label) {
  const values = Array.from({ length }, (_, i) => [i, label + ' ' + (i + 1) + ' of ' + length]);
  return (
    '<div class="row-selector">' +
    playSelect('row', label, values, current) +
    '<div class="stepper">' +
    packed('play-step', 'id', '-1', 'Previous', 'step', 'aria-label="Previous ' + label.toLowerCase() + '"') +
    packed('play-step', 'id', '1', 'Next', 'step', 'aria-label="Next ' + label.toLowerCase() + '"') +
    '</div></div>'
  );
}
function solutionPanel(id) {
  const isFlags = id === 'flags',
    cards = id === 'matching',
    i = playState.row[id],
    set = playState.set;
  const rows = isFlags ? FLAG_SETS[set] : cards ? CARD_PATTERNS : UFO_PATTERNS;
  const label = isFlags ? 'Round' : cards ? 'Cycle row' : 'Run';
  const picks = isFlags
    ? playSelect(
        'set',
        'Pattern set',
        [0, 1, 2].map((x) => [x, 'Set ' + (x + 1)]),
        set,
      )
    : '';
  let answer, headers, data, caption;
  if (isFlags) {
    const [f, p] = rows[i],
      feints = FLAG_FEINTS[f];
    answer =
      '<div class="answer-box"><div><small>Wait through feint ' +
      f +
      ' · ' +
      feints.length +
      ' ' +
      (feints.length === 1 ? 'beep' : 'beeps') +
      '</small><strong class="feint">' +
      feints.join(' → ') +
      '</strong></div><div><small>Then play</small><strong>' +
      FLAG_ACTIONS[p] +
      '</strong></div></div>';
    caption = 'Rounds in set ' + (set + 1);
    headers = ['Round', 'Feint', 'Beeps', 'Play'];
    data = rows.map(([f, p], k) => [k + 1, f, FLAG_FEINTS[f].length, FLAG_ACTIONS[p]]);
  } else if (cards) {
    answer =
      '<div class="card-answer" aria-label="Matching card positions">' +
      ['L', 'M', 'R']
        .map((k) => {
          const role = rows[i][0] === k ? 'Tama’s card' : rows[i][1] === k ? 'Your match' : 'Other card';
          return (
            '<div class="card-position ' +
            (rows[i][0] === k ? 'tama-card' : rows[i][1] === k ? 'match-card' : '') +
            '"><span aria-hidden="true">✧</span><b>' +
            PLAY_POSITIONS[k] +
            '</b><small>' +
            role +
            '</small></div>'
          );
        })
        .join('') +
      '</div>';
    caption = 'Jade Matching cycle';
    headers = ['Cycle row', 'Tama’s card · yellow', 'Your match · cyan'];
    data = rows.map(([a, b], k) => [k + 1, PLAY_POSITIONS[a], PLAY_POSITIONS[b]]);
  } else {
    answer =
      '<div class="ufo-answer">' +
      [...rows[i]].map((p, k) => '<div><small>Round ' + (k + 1) + '</small><strong>' + PLAY_POSITIONS[p] + '</strong></div>').join('') +
      '</div>';
    caption = '3 UFOs · fifteen recorded runs';
    headers = ['Run', 'Round 1', 'Round 2', 'Round 3'];
    data = rows.map((r, k) => [k + 1, ...[...r].map((p) => PLAY_POSITIONS[p])]);
  }
  const short = isFlags ? 'Count the feint beeps, then answer.' : cards ? 'Yellow is the first card. Cyan is its partner.' : 'Find the row that matches your run.';
  const note = isFlags
    ? 'The three sets cycle. A left answer in round 1 identifies Set 1. After a right answer, round 2 separates Set 2 (both) from Set 3 (left).'
    : cards
      ? 'The Jade chart repeats after ten card rounds. Match the row to what you see on your device.'
      : 'Each row is one recorded three-round run. Read it from left to right. Several runs share the same opening.';
  const scope =
    cards && state.model !== 'jade'
      ? ' The provided solution was recorded on Jade Forest.'
      : id === 'ufos' && state.model === 'neon'
        ? ' The sequence sheet comes from the earlier shells.'
        : isFlags && ['white', 'orange'].includes(state.model)
          ? ' The supplied sets were recorded on earlier shells.'
          : '';
  const rewards = isFlags
    ? [
        ['0', '0'],
        ['1–7', '+1'],
        ['8–9', '+5'],
        ['10', '+10'],
      ]
    : [
        ['0', '0'],
        ['1', '+1'],
        ['2', '+5'],
        ['3', '+10'],
      ];
  return (
    '<section class="play-tool"><div class="tool-head"><h3>Round guide</h3>' +
    '</div>' +
    '<p class="round-short">' +
    esc(short) +
    '</p>' +
    more('How to read this', '<p>' + esc(note + scope) + '</p>') +
    '<div class="round-tools">' +
    picks +
    rowChooser(rows.length, i, label) +
    '</div>' +
    answer +
    (cards ? '' : playLaunch('practice', ic(isFlags ? 'flag' : 'ufo') +
      (isFlags ? ' Practice set ' + (set + 1) : ' Practice run ' + (i + 1)))) +
    '<details class="play-details"><summary>All ' +
    rows.length +
    ' ' +
    (isFlags ? 'rounds in this set' : cards ? 'cycle rows' : 'runs') +
    '</summary>' +
    tableMarkup(caption, headers, data) +
    '</details>' +
    '<div class="reward-caption"><b>Happiness earned</b>' +
    rewards.map(([a, b]) => '<span>' + a + ' correct <strong>' + b + '</strong></span>').join('') +
    '</div>' +
    playCredit(id) +
    '</section>'
  );
}
function scoreRank(id, value) {
  return SCORE_GAMES[id].cuts.filter((c) => value >= c).length;
}
function starWord(rank) {
  return rank + ' ' + (rank === 1 ? 'star' : 'stars');
}
function scoreResult(id, value) {
  const g = SCORE_GAMES[id],
    n = Number(value);
  if (String(value).trim() === '' || !Number.isInteger(n) || n < 0 || (g.max !== null && n > g.max)) {
    return 'Enter a whole number ' + (g.max !== null ? 'from 0 to ' + g.max : 'of 0 or more') + '.';
  }
  const rank = scoreRank(id, n),
    gp = SCORE_REWARDS[playState.difficulty][rank];
  return (
    '<span class="rank-stars" aria-hidden="true">' +
    '★'.repeat(rank) +
    '☆'.repeat(3 - rank) +
    '</span><strong>' +
    starWord(rank) +
    ' · ' +
    gp +
    ' Gotchi Points</strong>'
  );
}
function scorePanel(id) {
  const score = SCORE_GAMES[id],
    value = playState.scores[id] ?? 0,
    d = playState.difficulty;
  return (
    '<section class="play-tool"><div class="tool-head"><h3>Score &amp; payout</h3>' +
    '</div>' +
    '<p>Enter your result to see its rank and reward. The Lab chart these come from calls Normal difficulty “Medium”.' +
    (bookForModel(state.model) !== 'base' ? ' These are the published original-shell thresholds for this returning game.' : '') +
    '</p>' +
    playCredit('minigame-ranks') +
    '<div class="score-controls">' +
    playSelect(
      'difficulty',
      'Difficulty',
      Object.keys(SCORE_REWARDS).map((n) => [n, n]),
      d,
    ) +
    '<label class="control"><span>' +
    esc(score.unit) +
    '</span><input type="number" step="1" min="0" ' +
    (score.max === null ? '' : 'max="' + score.max + '" ') +
    'inputmode="numeric" data-play-input="score" value="' +
    esc(value) +
    '"></label>' +
    '<output class="score-result" id="play-score" aria-live="polite">' +
    scoreResult(id, value) +
    '</output></div>' +
    '<details class="play-details"><summary>All four ranks and payouts</summary>' +
    tableMarkup(
      PLAY_GAMES[id][0] + ' rank requirements',
      ['Rank', score.unit, 'Easy', 'Normal', 'Hard'],
      [3, 2, 1, 0].map((i) => [starWord(i), score.tiers[i], SCORE_REWARDS.Easy[i], SCORE_REWARDS.Normal[i], SCORE_REWARDS.Hard[i]]),
    ) +
    '<p class="muted">Fan sources differ on two stars on Easy: this table gives 100 G, and the Japanese Paradise Complete Guide gives 150 G. Bandai’s Neon manual (p. 22) pictures 250 G for three stars after an Easy round, as both say.</p>' +
    '<div class="play-sources">' + sourceLink('https://tamapara-wiki.com/ミニゲーム/', 'Paradise Complete Guide · Mini games (Japanese)') + sourceLink(PLAY_BOOKS.neon + '#page=22', 'Bandai · Neon manual, p. 22') + '</div>' +
    '</details></section>'
  );
}

function deviceMinutes(value) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
}
function dayWindow(minutes) {
  return DAY_WINDOWS.find((w) => w.end > w.start && minutes >= w.start && minutes < w.end) || DAY_WINDOWS[3];
}
function localClock() {
  const now = new Date();
  return [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
}
function timeDescription(value) {
  const t = deviceMinutes(value);
  if (t == null) return '<p>Enter the time shown on your Tamagotchi.</p>';
  const w = dayWindow(t);
  return '<span class="overline">' + esc(w.title) + ' · device time</span><h3>' + esc(w.action) + '</h3><p>' + esc(w.detail) + '</p>';
}
// A 24-hour ribbon of the same care windows, midnight to midnight, with a pin at the device time.
function nowPct(value) {
  const t = deviceMinutes(value);
  return t == null ? '' : ((t / 1440) * 100).toFixed(2) + '%';
}
function dayBar(time) {
  const icons = { morning: 'sunrise', day: 'sun', evening: 'sunset', night: 'moon' };
  const parts = [];
  DAY_WINDOWS.forEach((w) => {
    if (w.start < w.end) parts.push([w.start, w.end, w]);
    else parts.push([w.start, 1440, w], [0, w.end, w]);
  });
  const segs = parts
    .sort((a, b) => a[0] - b[0])
    .map(
      ([a, b, w]) =>
        '<span class="day-seg period-' + w.id + '" style="--from:' + ((a / 1440) * 100).toFixed(3) + '%;--to:' + ((b / 1440) * 100).toFixed(3) + '%">' + ic(icons[w.id] || 'clock') + '</span>',
    )
    .join('');
  const ticks = [
    [0, '12 AM'],
    [360, '6 AM'],
    [600, '10 AM'],
    [1140, '7 PM'],
    [1320, '10 PM'],
  ]
    .map(([m, label]) => '<span style="--at:' + ((m / 1440) * 100).toFixed(3) + '%">' + label + '</span>')
    .join('');
  return (
    '<div class="day-bar lit" aria-hidden="true" style="--now-pct:' + (nowPct(time) || '0%') + '"><div class="day-track">' + segs + '<i class="day-pin"></i></div>' +
    '<div class="day-ticks">' + ticks + '</div></div>'
  );
}
function timingPanel() {
  const time = playState.deviceTime || localClock(),
    w = dayWindow(deviceMinutes(time));
  const periods = DAY_WINDOWS.map(
    (p) =>
      '<div data-period="' +
      p.id +
      '" class="period period-' +
      p.id +
      (p === w ? ' current' : '') +
      '"><i aria-hidden="true"></i><b>' +
      ic({ morning: 'sunrise', day: 'sun', evening: 'sunset', night: 'moon' }[p.id] || 'clock') +
      p.title +
      '</b><strong>' +
      p.hours +
      '</strong><span>' +
      p.action +
      '</span></div>',
  ).join('');
  return (
    '<section class="activity-panel timing-panel"><div class="tool-head"><div><span class="overline">Daily care</span><h2>When your Tama wakes and sleeps</h2></div>' +
    '</div>' +
    '<div class="time-tool"><div><label class="control"><span>Time on your Tamagotchi</span><input type="time" data-play-input="time" value="' +
    esc(time) +
    '" required></label>' +
    action('play-now', 'Use my local time', 'text-link') +
    '</div>' +
    '<div id="clock-result" class="clock-result" aria-live="polite">' +
    timeDescription(time) +
    '</div></div>' +
    dayBar(time) +
    '<div class="day-grid" aria-label="Daily care windows">' +
    periods +
    '</div>' +
    '<div class="extra-notes"><div><h3>' +
    ic('growth') +
    ' Growth timing</h3>' +
    facts([
      ['clock', 'Baby: 1 cell every <b>15 awake minutes</b> in one place'],
      ['check', '<b>4 matching cells</b> offer the Kid. Check Tama Cell'],
      state.model === 'neon' ? ['planet', 'Switch planets only as Baby or Kid'] : ['calendar', 'Kid about <b>24–28 hours</b>, Young about <b>24</b>'],
    ]) +
    more(
      'More on timing',
      '<p>The baby’s short nap can put the first growth prompt past the one-hour mark.' +
        (state.model === 'neon' ? ' The Young and Adult stages stay on their current planet.' : ' Check the device for the evolution prompt.') +
        '</p>',
    ) +
    '</div><div><h3>' +
    ic('moon') +
    ' While you’re away</h3>' +
    facts([
      ['smile', 'Hold the dial: <b>Lab Mode › Help › Tama Sitter</b>'],
      ['tag', 'Original shells: 300 Gotchi Points, leaves at 7 PM'],
      ['play', 'Lab games still earn points while it sleeps'],
      ['clock', 'Set the clock: <b>Lab Mode › Settings › Time</b>'],
    ]) +
    '</div></div>' +
    '<div class="play-sources">' +
    playManual(state.model) +
    sourceLink(SOURCES.faq[2], 'Bandai · clock settings') +
    sourceLink('https://tamavault.com/paradise/faq/', 'Daily care FAQ') +
    '</div></section>'
  );
}
function updateClock(value) {
  const output = document.getElementById('clock-result');
  if (!output) return;
  output.innerHTML = timeDescription(value);
  const t = deviceMinutes(value),
    current = t == null ? '' : dayWindow(t).id;
  guide.querySelectorAll('[data-period]').forEach((el) => el.classList.toggle('current', el.dataset.period === current));
  const bar = guide.querySelector('.day-bar'),
    pct = nowPct(value);
  if (bar) {
    bar.classList.toggle('no-time', !pct);
    if (pct) bar.style.setProperty('--now-pct', pct);
  }
}
function markedTripKey(id, i) {
  return [state.model, id, i].join('/');
}
function travelPanel() {
  const mid = state.model,
    id = playState.item,
    book = bookForModel(mid),
    choices = tripChoices(mid);
  if (mid === 'neon') {
    return (
      '<section class="activity-panel"><div class="tool-head"><div><span class="overline">Tama Space › Travel</span><h2>Sweet Planet</h2></div></div>' +
      '<ol class="steps"><li>' + ic('drop') + '<b>Fill the tank</b><small>Clean up your Tama’s poop for biofuel.</small></li><li>' +
      ic('planet') + '<b>Open Travel</b><small>Bandai’s Neon manual shows Sugar Land on Sweet Planet.</small></li><li>' +
      ic('gift') + '<b>Collect a souvenir</b><small>Equip it in Tama Space › Deco Planet for a chance to see an alien Tama.</small></li></ol>' +
      '<p class="sheet-p"><b>More destinations, fan-reported.</b> Bandai’s manual pictures only Sweet. TamaVault lists seven that open as the Galaxy Level rises: Sweets, Space, Gourmet, Monster, Ice, Angel and Music, each with two souvenirs.</p>' +
      '<p class="muted">The level each one opens at, and the visitors they bring, are unconfirmed.</p>' +
      '<div class="play-sources">' + playManual(mid) + sourceLink('https://tamavault.com/paradise/neon-planets/egg-hunt-poop-travel/', 'TamaVault · Neon travel (fan-reported)') + guideLink('play/pink/travel/sweet', 'See the original shells’ travel chart') + '</div></section>'
    );
  }
  const [name, items, visitors] = TRAVEL_PAIRS[id];
  const illustrated = ORIGINAL_TRIPS.includes(id),
    level = (TRAVEL_LEVELS[book] || {})[id];
  const pick = playSelect(
    'trip',
    'Destination',
    choices.map((k) => [k, TRAVEL_PAIRS[k][0]]),
    id,
  );
  const pictures = illustrated
    ? playArt('travel', id + '-scene', 'planet-scene', name + ' landscape') +
      playArt('travel', id + '-planet', 'deco-planet', 'Planet wearing its two souvenirs')
    : '';
  const rewards = items
    .map(
      (item, i) =>
        '<label class="souvenir">' +
        (illustrated ? playArt('travel', id + '-' + i, 'item-art') : '') +
        '<span>' +
        esc(item) +
        (DEVICE_SOUVENIRS[item] ? '<small class="device-name">On the device: ' + esc(DEVICE_SOUVENIRS[item]) + '</small>' : '') +
        '</span><input type="checkbox" data-trip-mark="' +
        i +
        '" aria-label="' +
        esc(item) +
        ' collected"' +
        (playState.tripMarks.has(markedTripKey(id, i)) ? ' checked' : '') +
        '></label>',
    )
    .join('');
  const guests = visitors
    .map(
      (v, i) =>
        '<div class="visitor">' +
        (illustrated ? playArt('travel', id + '-' + (i + 2), 'item-art') : '') +
        '<span>' +
        esc(v) +
        '</span></div>',
    )
    .join('');
  const progress = tripProgress(id);
  const note = 'Unlock levels follow your selected shell. Equip both souvenirs from one destination under Tama Space › Deco Planet for a chance to see one of its residents in your field.';
  const originalDirectory =
    book === 'base'
      ? ''
      : '<details class="play-details"><summary>Seven destinations in the illustrated chart</summary>' +
        tableMarkup(
          'Original travel chart',
          ['Planet', 'Souvenir pair', 'Possible visitors'],
          ORIGINAL_TRIPS.map((k) => [TRAVEL_PAIRS[k][0], TRAVEL_PAIRS[k][1].map((x) => (DEVICE_SOUVENIRS[x] ? x + ' (device: ' + DEVICE_SOUVENIRS[x] + ')' : x)).join(' + '), TRAVEL_PAIRS[k][2].join(' or ')]),
        ) +
        guideLink('play/pink/travel/sweet', 'Explore the seven illustrated destinations') +
        '</details>';
  return (
    '<section class="activity-panel"><div class="tool-head"><div><span class="overline">Tama Space › Travel</span><h2>Space travel &amp; visiting Tamas</h2></div>' +
    '</div>' +
    playCredit('space-travel') +
    '<ol class="steps wide"><li>' +
    ic('drop') +
    '<b>Flush poop</b><small>It fills the biofuel tank.</small></li><li>' +
    ic('planet') +
    '<b>Go Travel</b><small>Pick a destination.</small></li><li>' +
    ic('gift') +
    '<b>1 souvenir a trip</b><small>Go again for its partner.</small></li><li>' +
    ic('faces') +
    '<b>Wear both</b><small>In Deco Planet, for a visitor.</small></li></ol>' +
    more('How visitors work', '<p>' + esc(note) + '</p>') +
    '<div class="destination-bar">' +
    pick +
    '<strong>Unlocks at Planet Level ' + level + '</strong>' +
    '</div>' +
    '<div class="travel-card">' +
    (illustrated ? '<div class="planet-scene-wrap">' + pictures + '</div>' : '') +
    '<div class="travel-details"><h3>' +
    esc(name) +
    '</h3><div class="travel-inventory"><div><h4>Souvenirs to equip</h4>' +
    rewards +
    '</div><div><h4>Possible visitors</h4>' +
    guests +
    '</div></div>' +
    '<p class="collection-note"><b id="trip-progress" aria-live="polite">' +
    progress +
    '</b> · Checklist saved in this browser for ' +
    esc(modelsById[mid].name) +
    '.</p></div></div>' +
    originalDirectory +
    '<div class="play-sources">' +
    playManual(mid) +
    sourceLink(SOURCES.menuLevels[2], 'Travel unlock levels') +
    sourceLink('https://redfreshet.com/tamagotchi-paradise-guest-characters/', 'Visitor and souvenir pairs') +
    sourceLink(DEVICE_ITEMS_URL, 'English item names, read from the device by GMMan') +
    '</div></section>'
  );
}
function tripProgress(id) {
  return [0, 1].filter((i) => playState.tripMarks.has(markedTripKey(id, i))).length + ' of 2 collected';
}
function neonPanel() {
  const cards = modelsById.neon.fields
    .map((id, i) => {
      const field = ATLAS.fields[id];
      const families = field.branches
        .map((b, j) => {
          const fam = familyAt(id, j),
            name = fam ? familyTitle(fam) : 'Indeterminate';
          return (
            '<a class="planet-branch" href="#foods/neon/' +
            id +
            '/' +
            j +
            '">' +
            (fam ? foodImage(fam.icon) : nimg(b.id)) +
            '<span><b>' +
            esc(name) +
            '</b><small>' +
            esc(nm(b.id)) +
            '</small></span></a>'
          );
        })
        .join('');
      const chartNames = { cosmic: 'Cosmic', newtama: 'New Tama', tama: 'Tama★' };
      return (
        '<article class="planet-card" style="' + toneVars('planet-tone', HABITATS[id].tone) + '"><div class="planet-cover">' +
        fieldCellImage(id) +
        nimg(field.kid) +
        '</div><small class="overline">' +
        ['Starting planet', 'Second planet', 'Third planet'][i] +
        ' · ' +
        chartNames[id] +
        '</small><h3>' +
        esc(labelField(id)) +
        '</h3><p>Babymarutchi → <b>' +
        esc(nm(field.kid)) +
        '</b></p><div class="planet-families">' +
        families +
        '</div>' +
        guideLink('growth/neon/' + id + '/0/full', 'Open full growth chart', 'primary planet-open') +
        chartLink(id, 'Neo_Mametchi’s chart', 'text-link') +
        '</article>'
      );
    })
    .join('');
  return (
    '<section class="activity-panel"><div class="tool-head"><div><span class="overline">Neon Planets</span><h2>Choose your raising planet</h2></div></div>' +
    '<p class="section-copy">Open <b>Tama Galaxy › Switch Planets</b> during Baby or Kid. New planets open as Galaxy Level rises. Babymarutchi earns a planet cell every 15 awake minutes. Four matching cells determine the Kid. During Kid, five food points make one food cell. The leading family selects the Young branch.</p>' +
    '<div class="planet-routes">' +
    cards +
    '</div>' +
    '<div class="extra-notes"><div><h3>Read the adult care rows</h3><p>With zero mistakes, reach full Hunger and full Happiness at least five times each during Young for the top row. The other rows use 0–1, 2–5 or 6+ care mistakes. Each portrait opens the foods and care for that adult.</p></div>' +
    '<div><h3>Mimimimitchi &amp; gene routes</h3><p>On Cosmic Planet, use Playdate with two different partner shell colors during Piko, Slithr or Orbit Young to aim for Mimimimitchi. Mech Young follows the ordinary care chart.</p>' +
    action('gene-list', 'Explore My Lab gene routes', 'text-link') +
    '</div></div>' +
    '<div class="play-sources">' +
    playManual('neon') +
    sourceLink(SOURCES.neo[2], 'Illustrated growth charts') +
    '</div></section>'
  );
}
function focusPlayControl(key) {
  const el = guide.querySelector('[data-play-control="' + key + '"]');
  if (el) el.focus({ preventScroll: true });
}
function playClick(button, event) {
  const { action: act, id } = button.dataset;
  switch (act) {
    case 'play-launch':
    case 'play-return':
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (act === 'play-return') closeSheet();
      else {
        history.replaceState({ ...history.state, playLaunch: id }, '', '#play/' + playPath(playSheetName()));
        history.pushState({ fromPlayGuide: true }, '', button.href);
        openPlayDestination(id);
      }
      return;
    case 'play-section':
      setPlayRoute(state.model, id);
      break;
    case 'play-step': {
      const game = playState.item,
        size = game === 'ufos' ? UFO_PATTERNS.length : game === 'matching' ? CARD_PATTERNS.length : FLAG_SETS[playState.set].length;
      playState.row[game] = (playState.row[game] + Number(id) + size) % size;
      break;
    }
    case 'play-now': {
      const time = localClock(),
        input = guide.querySelector('[data-play-input="time"]');
      playState.deviceTime = time;
      if (input) input.value = time;
      updateClock(time);
      return;
    }
    default:
      return;
  }
  rerender();
  focusAfterRender(button);
}
function playChange(el) {
  const key = el.dataset.playControl,
    val = el.value;
  if (key === 'game') setPlayRoute(state.model, 'games', val);
  else if (key === 'trip') setPlayRoute(state.model, 'travel', val);
  else if (key === 'set') {
    playState.set = Number(val);
    playState.row.flags = 0;
  } else if (key === 'row') playState.row[playState.item] = Number(val);
  else if (key === 'difficulty') playState.difficulty = val;
  else return;
  rerender();
  focusPlayControl(key);
}
function playInput(el) {
  if (el.dataset.playInput === 'time') {
    playState.deviceTime = el.value;
    updateClock(el.value);
  }
  if (el.dataset.playInput === 'score') {
    playState.scores[playState.item] = el.value;
    const output = document.getElementById('play-score');
    if (output) output.innerHTML = scoreResult(playState.item, el.value);
  }
}
document.addEventListener('change', (event) => {
  const el = event.target;
  if (el.dataset.tripMark === undefined) return;
  const key = markedTripKey(playState.item, el.dataset.tripMark);
  if (el.checked) playState.tripMarks.add(key);
  else playState.tripMarks.delete(key);
  try {
    localStorage.setItem('paradise-travel-v1', JSON.stringify([...playState.tripMarks]));
  } catch {}
  const output = document.getElementById('trip-progress');
  if (output) output.textContent = tripProgress(playState.item);
});
