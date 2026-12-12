'use strict';
// My Tama extras: generations diary, each shell's planet level and missions, the evolution celebration,
// a rough stage timer, the Tama clock and seasonal sky touches on the home page.
// Planet levels and missions follow the Tamagotchi Wiki "Unlocks and Missions" page (community-documented).

/* ---------- Generations diary ---------- */
const LOG_KEY = 'paradise-history-v1';
let tamaLog = [];
try {
  const stored = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
  const count = (v) => (Number.isInteger(v) && v >= 0 && v <= 99 ? v : 0);
  if (Array.isArray(stored))
    tamaLog = stored
      .filter((e) => e && Object.hasOwn(ATLAS.names, e.id) && MODELS.some((m) => m.id === e.model) && Object.hasOwn(ATLAS.fields, e.field))
      .slice(0, 150)
      .map((e) => ({
        id: e.id,
        model: e.model,
        field: e.field,
        branch: [0, 1, 2, 3].includes(e.branch) ? e.branch : null,
        mistakes: count(e.mistakes),
        hunger: count(e.hunger),
        happy: count(e.happy),
        born: Number.isFinite(e.born) ? e.born : 0,
        done: Number.isFinite(e.done) ? e.done : 0,
      }));
} catch {}
function saveLog() {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(tamaLog));
  } catch {}
}
// Called when an adult is recorded in My Tama.
function logGeneration() {
  if (!run || !run.result) return;
  tamaLog.unshift({
    id: run.result,
    model: run.model,
    field: run.field,
    branch: run.branch,
    mistakes: run.mistakes,
    hunger: run.hunger,
    happy: run.happy,
    born: run.born || 0,
    done: Date.now(),
  });
  tamaLog = tamaLog.slice(0, 150);
  saveLog();
}
function spanText(ms) {
  const hours = Math.round(ms / 36e5);
  if (hours < 1) return 'under an hour';
  if (hours < 48) return hours + ' h';
  return Math.floor(hours / 24) + ' d ' + (hours % 24) + ' h';
}
function diaryPanel() {
  if (!tamaLog.length) return '';
  const line = tamaLog
    .slice(0, 8)
    .map((e, i) => '<li>' + nimg(e.id) + '<span class="sr-only">Generation ' + (tamaLog.length - i) + ', ' + esc(nm(e.id)) + '</span></li>')
    .reverse()
    .join('');
  const rows = tamaLog
    .map((e, i) => {
      const young = e.branch == null ? '' : nm(ATLAS.fields[e.field].branches[e.branch].id);
      const route = collectibleRoute(e.id, e.model);
      const generation = tamaLog.length - i;
      const link = route && (!route.field || route.field === e.field) && characterAddress(e.id, route, e.model);
      const when = e.done ? new Date(e.done).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';
      const took = e.born && e.done > e.born ? ' · raised in ' + spanText(e.done - e.born) : '';
      return (
        '<li>' +
        (link
          ? '<a class="diary-art" data-action="detail" data-row="' + i + '" href="' + esc(link) + '" aria-label="' +
            esc('Open ' + nm(e.id) + ' on ' + modelsById[e.model].name + ', generation ' + generation) + '">'
          : '<div class="diary-art">') +
        '<span class="portrait" style="' + toneVars('tile', HABITATS[e.field].tone) + '">' + nimg(e.id) + '</span>' +
        '<span class="diary-details"><small>Generation ' +
        generation +
        (when ? ' · ' + esc(when) : '') +
        '</small><strong>' +
        esc(nm(e.id)) +
        '</strong><span>' +
        esc(modelsById[e.model].name + ' · ' + titleField(e.field) + (young ? ' · ' + young : '')) +
        '</span><span>' +
        e.mistakes +
        ' care mistake' +
        (e.mistakes === 1 ? '' : 's') +
        ' · ' +
        e.hunger +
        ' Hunger and ' +
        e.happy +
        ' Happy refills' +
        took +
        '</span></span>' +
        (link ? '</a>' : '</div>') +
        packed('jr-log-remove', 'i', i, 'Remove', 'text-link', 'aria-label="Remove generation ' + generation + ', ' + esc(nm(e.id)) + '"') +
        '</li>'
      );
    })
    .join('');
  return (
    '<details class="fold tama-diary"><summary>My generations (' +
    tamaLog.length +
    ')</summary><p>Open an adult to revisit its route on the shell where you raised it.</p><ol class="family-line" aria-label="Your latest generations, oldest first">' +
    line +
    '</ol><ul class="diary">' +
    rows +
    '</ul></details>'
  );
}
function restoreDiaryRow(row) {
  const diary = guide.querySelector('.tama-diary');
  if (!diary) return false;
  diary.open = true;
  const entry = diary.querySelector('a[data-row="' + row + '"]');
  (entry || diary.querySelector('summary')).focus();
  return true;
}

/* ---------- Planet levels and missions ---------- */
// Every shell has its own planet (Neon Planets: its galaxy), with its own level and missions, as on the devices. They
// are kept apart in one map, paradise-planets-v2: { pink: { level, missions }, jade: { … } }. My planets shows the seven
// shells side by side and one of them below: the shell picked there or, until the visitor picks one, the shell of the
// Tama being tracked. The levels and missions sheets show the same shell, and picking a shell in either changes both.
const EARLIER_PLANET_KEY = 'paradise-planet-v1';
const SHELL_PLANETS_KEY = 'paradise-planets-v2';
// The shell picked in My planets. A display choice, not progress: it stays with this tab (session storage), so a reload,
// or account sync loading newer progress, keeps the visitor on the shell they were updating.
const PLANET_SHELL_KEY = 'ta-planet-shell';
let planetShell = '';
try {
  const picked = sessionStorage.getItem(PLANET_SHELL_KEY);
  if (MODELS.some((m) => m.id === picked)) planetShell = picked;
} catch {}
const planetRecords = new Map();
function readPlanetData(key) {
  const cached = planetRecords.get(key);
  let raw = cached?.raw ?? null;
  try { raw = localStorage.getItem(key); } catch {}
  if (cached && raw === cached.raw) return cached.data;
  let stored;
  try { stored = JSON.parse(raw); } catch {}
  const data = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  planetRecords.set(key, { raw, data });
  return data;
}
function planetRecord(stored) {
  const level = Number.isInteger(stored?.level) && stored.level >= 0 && stored.level <= 10 ? stored.level : 0;
  const missions = {};
  for (const [id, done] of Object.entries(stored?.missions || {})) {
    if (/^[a-z0-9-]{1,30}$/.test(id) && done === true) missions[id] = true;
  }
  const record = { level, missions };
  if (typeof stored?.assignmentId === 'string') record.assignmentId = stored.assignmentId;
  return record;
}
const planetProgress = (mid) => planetRecord(readPlanetData(SHELL_PLANETS_KEY)[mid]);
function savePlanet(mid, record, requireStorage = false) {
  // Fetch the current map before each edit so a second tab can update its own shell.
  const shells = readPlanetData(SHELL_PLANETS_KEY);
  try {
    const data = { ...shells, [mid]: record };
    const raw = JSON.stringify(data);
    localStorage.setItem(SHELL_PLANETS_KEY, raw);
    planetRecords.set(SHELL_PLANETS_KEY, { raw, data });
    return true;
  } catch {
    if (!requireStorage) shells[mid] = record;
    return false;
  }
}
function earlierPlanet() {
  const stored = readPlanetData(EARLIER_PLANET_KEY), old = planetRecord(stored);
  if (!old.level && !Object.keys(old.missions).length) return null;
  const assignment = stored.assignment;
  if (Object.hasOwn(modelsById, assignment?.model) && typeof assignment.id === 'string' && assignment.id) {
    if (planetProgress(assignment.model).assignmentId === assignment.id) return null;
    return { old, assignment };
  }
  return { old, assignment: null };
}
function earlierPlanetPanel() {
  const earlier = earlierPlanet();
  if (!earlier) return '';
  if (earlier.assignment)
    return '<div class="note"><strong>Earlier progress for ' + esc(modelsById[earlier.assignment.model].name) +
      '</strong><p>The save was interrupted. Your earlier level and missions are still here.</p>' +
      action('jr-assign', 'Finish saving', 'bookmark') + '</div>';
  const count = Object.keys(earlier.old.missions).length;
  return '<div class="note"><strong>Earlier progress needs a shell</strong><p>Your earlier tracker saved level ' +
    earlier.old.level + ' and ' + count + ' completed mission' + (count === 1 ? '' : 's') +
    ' without a shell name. Choose its shell to keep the higher level and all completed missions.</p>' +
    '<label class="control"><span>Shell for earlier progress</span><select data-jr-assign-model>' +
    '<option value="">Choose a shell</option>' + MODELS.map((m) => choice(m.id, m.name, false)).join('') +
    '</select></label><div class="tama-row">' + action('jr-assign', 'Add earlier progress', 'bookmark', 'disabled') + '</div></div>';
}
// [what raises the planet to this level, extra unlocks recorded for the first four shells]
const PLANET_STEPS = [
  null,
  ['Raise your first Kid', ['Food and snacks in the Lab shop', 'Egg Hunt with two Shirotamas', 'Easy difficulty in Lab minigames']],
  ['Raise your first Young', ['Outdoor toys in the Lab shop']],
  ['Raise your first adult', ['Breed and New Egg in the Help menu']],
  ['Start a new generation with Breed or New Egg', []],
  // Paradise Tools, TamaVault and the Japanese Paradise Complete Guide put cooking here; the Tamagotchi Wiki lists cooked meals at Level 6.
  ['Switch fields for the first time', ['Cooking meals']],
  ['Raise your second adult', ['A third Egg Hunt Shirotama', 'Normal difficulty in Lab minigames', 'Selling items', 'Cooked meals in the Food menu']],
  ['Raise your third adult', []],
  ['Raise your fourth adult', []],
  ['Raise your fifth adult', ['Hard difficulty in Lab minigames']],
  ['Raise your sixth adult', ['A fourth Egg Hunt Shirotama', 'The Lab Staff credits', 'A fully populated planet']],
];
// Orange Tropics and White Glacier keep their own schedule (Paradise Tools, “Shell progression”). Fields, space travel
// and Lab minigames come from the shared tables; these are the other unlocks. The Japanese Paradise Complete Guide gives the
// first shells’ goals for Levels 6 to 10 and confirms the Level 10 field expansion, which doubles a field’s Tamas and toys.
const LATE_STEPS = [
  null,
  ['Raise your first Kid', ['Food and snacks in the Lab shop', 'Egg Hunt with two Shirotamas', 'Easy difficulty in Lab minigames']],
  ['Raise your first Young', ['Outdoor toys in the Lab shop']],
  ['Raise your first adult', ['Breed and New Egg in the Help menu', 'Cooking meals', 'Selling items', 'Deco items and planet accessories', 'Special snacks: Be Vivid Juice, Be Pastel Juice, Love-Love Ice Cream and Random Boba']],
  ['Start a new generation with Breed or New Egg', ['Special snacks: Happy Pancakes and Cheerful Popcorn']],
  ['Switch fields for the first time', ['Special snacks: Be Red, Be Blue and Be Dark Green Juice, Large Soft Serve, Sleepy Herbal Tea, Sunsun Orange and White Slushy']],
  ['Start another new generation', ['A third Egg Hunt Shirotama', 'Normal difficulty in Lab minigames', 'Special snacks: Be Pink, Be Sky Blue and Be Purple Juice, Dancing Cotton Candy and Sparkling Drink']],
  ['Start another new generation', []],
  ['Start another new generation', []],
  ['Start another new generation', ['Hard difficulty in Lab minigames']],
  ['Start another new generation', ['Field expansion in the Lab shop: 10,000 G per field, for twice the Tamas and toys', 'A fourth Egg Hunt Shirotama', 'The Lab Staff credits']],
];
function planetLadder(mid) {
  const m = modelsById[mid],
    book = bookForModel(mid),
    travel = TRAVEL_LEVELS[book] || {},
    games = GAME_UNLOCKS[book] || {};
  if (book === 'neon') {
    // TamaVault documents the three opening goals and the Level 10 reward. Its
    // later generation and planet-switch goals have no published level-by-level mapping.
    return PLANET_STEPS.map((step, level) => step && {
      req: level <= 3 ? step[0] : null,
      unlocks: level === 10 ? ['Field expansion in the Lab shop. Each expanded field holds eight released Tamas and eight outside toys.'] : [],
    });
  }
  return (book === 'late' ? LATE_STEPS : PLANET_STEPS).map((step, level) => {
    if (!step) return null;
    const unlocks = [];
    if (level === 4) unlocks.push('Your second field: ' + titleField(m.fields[1]));
    if (level === 6) unlocks.push('Your third field: ' + titleField(m.fields[2]));
    const trips = Object.entries(travel)
      .filter(([, l]) => l === level)
      .map(([id]) => TRAVEL_PAIRS[id][0]);
    if (trips.length) unlocks.push('Space travel to ' + trips.join(' and '));
    const lab = (games[level] || []).map((id) => (PLAY_GAMES[id] ? PLAY_GAMES[id][0] : id));
    if (lab.length) unlocks.push('Lab minigames: ' + lab.join(', '));
    unlocks.push(...step[1]);
    if (book !== 'late' && level === (book === 'jade' ? 3 : 6)) unlocks.push('Deco items and planet accessories');
    if (book === 'jade' && level === 6) unlocks.push('Random Boba replaces Random Jelly in the Lab shop');
    // The special snacks that go on sale at this level, by name, from the Food page's Special snacks list (Paradise Tools).
    // Orange Tropics and White Glacier name theirs in LATE_STEPS.
    if (book !== 'late') {
      const sold = SPECIAL_SNACKS.filter((row) => row[book === 'jade' ? 6 : 5] === level).map((row) => row[0]);
      if (sold.length) unlocks.push('Special snacks: ' + sold.slice(0, -1).join(', ') + (sold.length > 1 ? ' and ' : '') + sold[sold.length - 1]);
    }
    return { req: step[0], unlocks };
  });
}
const planetModel = () => planetShell || run?.model || state.model;
function choosePlanetShell(mid) {
  if (!Object.hasOwn(modelsById, mid)) return false;
  planetShell = mid;
  try { sessionStorage.setItem(PLANET_SHELL_KEY, mid); } catch {}
  return true;
}
const levelName = (mid) => (mid === 'neon' ? 'Galaxy level' : 'Planet level');
const deviceLevel = (mid) => (mid === 'neon' ? 'Galaxy Lv.' : 'Planet Lv.');
const levelSaid = (mid) => modelsById[mid].name + ', ' + levelName(mid).toLowerCase() + ' ' + planetProgress(mid).level;
function planetNext(mid) {
  const planet = planetProgress(mid);
  if (planet.level >= 10) return mid === 'neon' ? '<b>Galaxy Level 10.</b> Field expansion is available in the Lab shop.' : '<b>Level 10.</b> Your planet is fully grown.';
  const next = planetLadder(mid)[planet.level + 1];
  if (!next.req) return '<b>Galaxy Level ' + (planet.level + 1) + '.</b> Check the next goal under Galaxy Lv. on your device.' + (next.unlocks.length ? ' This level opens field expansion.' : '');
  return '<b>To reach Level ' + (planet.level + 1) + ':</b> ' + esc(next.req) + '.' + (next.unlocks.length ? ' Opens ' + esc(next.unlocks[0].replace(/^Your /, 'your ').replace(/^[A-Z]/, (c) => c.toLowerCase())) + (next.unlocks.length > 1 ? ' and more.' : '.') : '');
}
const missionsDone = (planet) => MISSIONS.filter((m) => planet.missions[m[0]]).length;
// The seven shells side by side, each with its own level. Picking one shows it in My planets and in an open sheet.
function shellChips(current) {
  return (
    '<div class="shell-chips" role="group" aria-label="Shells">' +
    MODELS.map((m) => {
      const level = planetProgress(m.id).level;
      return packed(
        'jr-shell',
        'model',
        m.id,
        '<span class="shell-photo" style="' + toneVars('tile', m.tint) + '">' + modelImage(m) + '</span>' +
          '<span class="shell-word">' + esc(m.name.split(' ')[0]) + '</span><b class="shell-level">' + level + '</b>',
        'shell-chip' + (level ? '' : ' fresh'),
        selected(m.id === current) + ' aria-label="' + esc(m.name + ', ' + levelName(m.id).toLowerCase() + ' ' + level) + '"',
      );
    }).join('') +
    '</div>'
  );
}
// The picked shell's photo, name and one line about it, at the top of its levels and missions sheets.
const shellHead = (m, line) =>
  '<div class="level-head" style="' + toneVars('tile', m.tint) + '"><span class="shell-photo">' + modelImage(m) + '</span><p><strong>' +
  esc(m.name) + '</strong><span>' + line + '</span></p></div>';
function planetPanel() {
  const mid = planetModel(),
    m = modelsById[mid],
    planet = planetProgress(mid),
    label = levelName(mid),
    named = esc(m.name + ' ' + label.toLowerCase());
  return (
    '<section class="tama-panel planet-panel"><h3><span class="planet-globe lit" aria-hidden="true"></span>My planets</h3>' +
    '<p class="planet-intro">Each shell keeps its own level and missions. Tap a shell to update it.</p>' +
    shellChips(mid) +
    earlierPlanetPanel() +
    '<div class="planet-card" style="' + toneVars('tile', m.tint) + '"><p class="planet-shell"><strong>' + esc(m.name) + '</strong>' +
    (run?.model === mid ? '<span class="planet-tag">Your Tama’s shell</span>' : '') +
    '</p><div class="tama-counter"><span class="tama-counter-label"><span>' + label +
    '<small class="tama-max">Shown on your device under ' + deviceLevel(mid) + '</small></span></span><div class="tama-stepper">' +
    packed('jr-level', 'step', -1, '−', '', 'aria-label="' + named + ' down"' + (planet.level ? '' : ' disabled')) +
    '<output aria-label="' + named + '">' +
    planet.level +
    '</output>' +
    packed('jr-level', 'step', 1, '+', '', 'aria-label="' + named + ' up"' + (planet.level < 10 ? '' : ' disabled')) +
    '</div></div><p class="planet-next">' +
    planetNext(mid) +
    '</p><div class="tama-row">' +
    action('jr-levels', 'All levels', 'bookmark') +
    action('jr-missions', 'Missions ' + missionsDone(planet) + ' / ' + MISSIONS.length, 'bookmark') +
    '</div></div></section>'
  );
}
// Where sources disagree about a level, the note sits on that level.
const LEVEL_NOTES = {
  cooking: [5, 'Paradise Tools, TamaVault and the Japanese Paradise Complete Guide put cooking at Level 5. The Tamagotchi Wiki lists cooked meals at Level 6.'],
  late: [
    6,
    'Orange Tropics and White Glacier have their own schedule, from Paradise Tools: from Level 6, each level asks for a new generation rather than another adult. The Japanese Paradise Complete Guide’s level table, which adds the field expansion for these two shells, asks for another adult at each of those levels instead.',
  ],
};
// The ladder is also where the level is set: one radio button per level, as the device shows one level at a time.
function levelsBody(mid) {
  const m = modelsById[mid],
    ladder = planetLadder(mid),
    level = planetProgress(mid).level,
    book = bookForModel(mid),
    galaxy = book === 'neon';
  const tag = (n) =>
    n === level
      ? ' <span class="level-check">' + (n ? '✓ ' : '') + 'Your level</span>'
      : n && n < level
        ? ' <span class="level-check">✓ reached</span>'
        : n === level + 1
          ? ' <span class="level-check">next</span>'
          : '';
  const radio = (n) => '<input type="radio" name="planet-level" value="' + n + '" data-jr-level-pick' + (n === level ? ' checked' : '') + '>';
  const pick = (n, title) =>
    '<label class="level-line level-pick">' + radio(n) + '<span class="level-num" aria-hidden="true">' + n +
    '</span><span class="level-title"><strong><span class="sr-only">Level ' + n + ': </span>' + esc(title) + '</strong>' + tag(n) + '</span></label>';
  const note = book === 'late' ? LEVEL_NOTES.late : book === 'neon' ? null : LEVEL_NOTES.cooking;
  const rows = ['<li class="level-zero' + (level ? '' : ' current') + '">' + pick(0, 'Not at Level 1 yet') + '</li>'];
  ladder.forEach((step, n) => {
    if (!step || (galaxy && n > 4 && n <= 9)) return;
    if (galaxy && n === 4) {
      // TamaVault publishes no goal for each of Galaxy Levels 4 to 9: one row, with a button for each level.
      const at = level >= 4 && level <= 9;
      rows.push(
        '<li class="level-span' + (at ? ' current' : level > 9 ? ' done' : level === 3 ? ' next' : '') +
          '"><div class="level-line"><span class="level-num" aria-hidden="true">4–9</span><span class="level-title"><strong>Galaxy Levels 4–9</strong>' +
          (at ? ' <span class="level-check">✓ Your level: ' + level + '</span>' : level > 9 ? ' <span class="level-check">✓ reached</span>' : level === 3 ? ' <span class="level-check">next</span>' : '') +
          '</span></div><p>New generations and planet switches count toward later goals. Check Galaxy Lv. on your device for the exact next step.</p><div class="level-minis">' +
          [4, 5, 6, 7, 8, 9].map((k) => '<label class="level-mini">' + radio(k) + '<span><span class="sr-only">Galaxy Level </span>' + k + '</span></label>').join('') +
          '</div></li>',
      );
      return;
    }
    rows.push(
      '<li class="' + (n === level ? 'current' : n < level ? 'done' : n === level + 1 ? 'next' : '') + '">' +
        pick(n, step.req || 'Galaxy Level 10') +
        (step.unlocks.length ? '<ul>' + step.unlocks.map((u) => '<li>' + esc(u) + '</li>').join('') + '</ul>' : galaxy ? '' : '<p class="muted">No new unlock recorded.</p>') +
        (note && note[0] === n ? '<p class="level-note">' + note[1] + '</p>' : '') +
        '</li>',
    );
  });
  const about =
    book === 'jade'
      ? '<p class="note">Jade Forest follows the same steps as the first three shells, with Deco items and space travel arriving earlier. The fan tables don’t agree on when Jade Forest opens selling, so its Level 6 here is carried over from the first shells.</p>'
      : galaxy
        ? '<p class="note">Neon starts on Cosmic Planet, then opens New Tamagotchi Planet and Tamagotchi Planet. TamaVault records the first three goals and the Level 10 expansion. The exact goals for Levels 4–10 are still unconfirmed.</p>'
        : '';
  return (
    '<div class="levels" data-model="' + esc(mid) + '">' +
    shellChips(mid) +
    shellHead(m, levelName(mid) + ' <b>' + level + '</b> of 10') +
    '<p class="sheet-p level-hint">Tap the level your device shows under ' + deviceLevel(mid) + ' The levels before it count as reached.</p>' +
    '<ol class="level-ladder" aria-label="' + esc(m.name + (galaxy ? ' galaxy' : ' planet') + ' levels') + '">' +
    rows.join('') +
    '</ol>' +
    about +
    (book === 'late'
      ? refs('menuLevels', 'faqjp', 'jpLevels', 'jpLateChanges')
      : galaxy
        ? '<div class="source-links">' + sourceLink('https://tamavault.com/paradise/neon-planets/galaxy-level/', 'TamaVault · Neon Galaxy levels') +
          sourceLink('https://tamavault.com/paradise/neon-planets/shop-and-sale-days/', 'TamaVault · Neon shop') +
          sourceLink(PLAY_BOOKS.neon + '#page=25', 'Bandai · Neon field expansion, p. 25') + sourceLink(SOURCES.faq[2], SOURCES.faq[0]) + '</div>'
        : refs('levels', 'faq', 'menuLevels', 'vaultLevels', 'jpLevels')) +
    '</div>'
  );
}
const MISSIONS = [
  ['fed-food', 'Times you fed food', '500', 'Every food or meal counts.'],
  ['fed-snacks', 'Times you fed snacks', '500', 'Every snack counts.'],
  ['cleaned', 'Times you cleaned Tamas', '100', 'Each bath counts.'],
  ['play', 'Times you succeeded in Play', '100', 'Only perfect Tama Play games count.'],
  ['clean-poop', 'Times of clean poop', '100', 'Use Clean Poop while there is poop on the field.'],
  ['poop-collected', 'Number of poops collected', '1,000', 'Poop added to your travel biofuel. Dark poop does not count.'],
  ['poop-efficient', 'Times you efficiently collected poop', '10', 'Catch your Tama just before it poops, so a Shirotama cleans up at once.'],
  ['planets', 'Traveled planets', '7', 'Only planets you had not visited before.'],
  ['sleep', 'Times you put your Tama to sleep', '50', 'Between 7:00 PM and 9:59 PM.'],
  ['wake', 'Times you woke up your Tama', '50', 'Between 6:00 AM and 9:59 AM.'],
  ['connection', 'Times you used Connection', '100', 'Playdates with another device.'],
  ['gifts', 'Times you sent gifts', '50', 'Gifts sent to another device.'],
  ['minigame', 'Times you succeeded in Mini Game', '100', 'Only perfect Lab minigames count.'],
  ['points', 'Gotchi Points', '99,999', 'All the Gotchi Points you have earned.'],
  ['breed', 'Times you used Breed', '50', 'Only successful breeds count.'],
  ['egg-hunt', 'Times you succeeded in Egg Hunt', '50', 'A success needs all nine eggs.'],
  ['hunt-food', 'Field food obtained in Egg Hunt', '18', 'Each new food type counts once.'],
  ['chef', 'Number of meals Chef Shirotama made', '12', 'Each new recipe counts once.'],
  ['field-1', 'Kinds of Tamas in {field}', '16', 'New adults raised there.', 0],
  ['field-2', 'Kinds of Tamas in {field}', '16', 'New adults raised there.', 1],
  ['field-3', 'Kinds of Tamas in {field}', '16', 'New adults raised there.', 2],
  ['colors', 'Colors of Tamas you have raised', '16', 'Each new color counts once. Baby, Kid and Young count too.'],
];
function missionsBody(mid) {
  const m = modelsById[mid],
    planet = planetProgress(mid),
    done = missionsDone(planet);
  const rows = MISSIONS.map(([id, name, target, note, fieldIndex]) => {
    const fid = fieldIndex == null ? null : m.fields[fieldIndex];
    let hint = '';
    if (fid) {
      const adults = [...new Set(ATLAS.fields[fid].branches.flatMap((b) => b.adults))];
      hint = ' Your sticker book has ' + adults.filter((a) => raised.has(a)).length + ' of ' + adults.length + ' from here.';
    }
    const title = name.replace('{field}', fid ? HABITATS[fid].name : '');
    return (
      '<li><label><input type="checkbox" data-jr-mission="' +
      id +
      '"' +
      (planet.missions[id] ? ' checked' : '') +
      '><span><strong>' +
      esc(title) +
      ' <b>' +
      target +
      '</b></strong><small>' +
      esc(note + hint) +
      '</small></span></label></li>'
    );
  }).join('');
  return (
    '<div class="missions" data-model="' +
    esc(mid) +
    '">' +
    shellChips(mid) +
    shellHead(m, '<b id="mission-done">' + done + '</b> of ' + MISSIONS.length + ' missions done') +
    '<div class="sticker-track" aria-hidden="true"><i id="mission-bar" style="width:' +
    Math.round((done / MISSIONS.length) * 100) +
    '%"></i></div><p class="sheet-p">Each finished mission gives a trophy and 1,000 Gotchi Points. Find them on your device, then tick them off here.</p><ul class="mission-list">' +
    rows +
    '</ul><p class="note">This list is documented for Pink Land, Blue Water and Purple Sky. Later shells swap in their own fields and may differ.</p>' +
    refs('levels') +
    '</div>'
  );
}

/* ---------- Evolution celebration ---------- */
function closeEvolution() {
  const box = document.querySelector('.evo');
  if (!box) return;
  box.remove();
  guide.querySelector('[data-action="my-new"]')?.focus({ preventScroll: true });
}
function evolutionReveal(id, fromId, badges = []) {
  document.querySelector('.evo')?.remove();
  if (!ATLAS.names[id]) return;
  if (!ATLAS.names[fromId]) fromId = null;
  const r = funRoute(id, run ? run.model : state.model);
  const box = document.createElement('div');
  box.className = 'evo';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'evo-title');
  box.innerHTML =
    '<div class="evo-card" style="' + toneVars('tile', funTone(r)) + '"><div class="evo-stage"><span class="quiz-rays" aria-hidden="true"></span>' +
    (fromId ? nimg(fromId, 'evo-from') : '') +
    nimg(id, 'evo-to') +
    '</div><p class="overline">Congratulations!</p><h2 id="evo-title">' +
    esc(nm(id)) +
    '</h2><p>' +
    (fromId ? esc(nm(fromId)) + ' grew into ' + esc(nm(id)) + '. ' : '') +
    'It is in your sticker book and your generations diary.</p>' +
    (badges.length ? '<p class="evo-badge"><span class="badge-icon" aria-hidden="true">★︎</span>Badge earned: <b>' + esc(badges.join(' · ')) + '</b></p>' : '') +
    '<button type="button" class="primary" data-action="jr-evo-close">Yay!</button></div>';
  // A tap beside the card closes it too: on a short screen the button can be a scroll away.
  box.addEventListener('click', (e) => {
    if (e.target === box) closeEvolution();
  });
  document.body.appendChild(box);
  box.querySelector('button').focus({ preventScroll: true });
  sfx('win');
  celebrate();
}

/* ---------- Rough stage timer ---------- */
const STAGE_HOURS = { baby: 1, kid: 26, young: 24 };
function stageProgress() {
  const total = run && STAGE_HOURS[run.stage];
  if (!total) return '';
  const hours = Math.max(0, (Date.now() - run.stageStart) / 36e5),
    pct = Math.min(100, Math.round((hours / total) * 100)),
    left = total - hours;
  const text =
    left <= 0
      ? 'It could evolve any time now.'
      : run.stage === 'baby'
        ? 'About ' + Math.max(5, Math.round((left * 60) / 5) * 5) + ' awake minutes to go.'
        : left < 1.5
          ? 'About an hour to go.'
          : 'About ' + Math.round(left) + ' hours to go.';
  return (
    '<div class="stage-time"><div class="stage-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    pct +
    '" aria-label="Rough progress through the ' +
    STAGE_NAMES[run.stage] +
    ' stage"><i style="width:' +
    pct +
    '%"></i></div><small>' +
    text +
    ' A rough guide.</small></div>'
  );
}

/* ---------- Tama clock and special days ---------- */
function tamaClock(now = new Date()) {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (mins >= 360 && mins < 600) return ['morning', 'You can wake it now. It wakes by itself at 10 AM.'];
  if (mins >= 600 && mins < 1140) return ['day', 'Awake. Bedtime from 7 PM.'];
  if (mins >= 1140 && mins < 1320) return ['evening', 'Bedtime is open. Asleep by itself at 10 PM.'];
  return ['night', 'Asleep. Wake-up from 6 AM.'];
}
function clockRow() {
  const [phase, text] = tamaClock();
  return (
    '<a class="tama-time-row phase-' +
    phase +
    '" href="#play/' +
    esc(state.model) +
    '/timing" title="Assumes your Tamagotchi’s clock matches this device"><span class="sky-dot lit" aria-hidden="true"></span><span><b>Tama time</b> ' +
    text +
    '</span></a>'
  );
}
function specialDayNote(now = new Date()) {
  const m = now.getMonth(),
    d = now.getDate();
  if (m === 11 && (d === 24 || d === 25)) return ' Look for a Christmas event.';
  if (m === 0 && d === 1) return ' Look for a New Year event.';
  return '';
}
const starNight = (now = new Date()) => now.getDate() % 7 === 0 && (now.getHours() >= 19 || now.getHours() < 6);
// Seasonal and time-of-day touches on the home hero. Purely decorative.
function decorateHero(now = new Date()) {
  const hero = guide.querySelector('.hero');
  if (!hero || hero.querySelector('.hero-sky')) return;
  const night = tamaClock(now)[0] === 'night',
    snow = now.getMonth() === 11;
  let html = '';
  if (snow)
    for (let i = 0; i < 16; i++)
      html +=
        '<i class="flake" style="--x:' +
        Math.round((i * 61 + 7) % 100) +
        '%;--d:' +
        (7 + ((i * 37) % 7)) +
        's;--w:' +
        (3 + (i % 3) * 2) +
        'px;--o:-' +
        ((i * 13) % 9) +
        's"></i>';
  if (starNight(now)) html += '<i class="shoot"></i><i class="shoot late"></i>';
  if (night) html += '<i class="moon"></i><span class="zzz">z<b>z</b><b>z</b></span>';
  if (html) hero.insertAdjacentHTML('beforeend', '<div class="hero-sky" aria-hidden="true">' + html + '</div>');
}

/* ---------- Petting ---------- */
let petRun = 0;
function petTama(el) {
  if (!el) return;
  el.classList.remove('petted');
  void el.offsetWidth;
  el.classList.add('petted');
  const heart = document.createElement('i');
  heart.className = 'pet-heart';
  heart.textContent = '♥';
  heart.setAttribute('aria-hidden', 'true');
  el.appendChild(heart);
  setTimeout(() => heart.remove(), 900);
  arcade.pets++;
  petRun++;
  saveArcade();
  sfx('pop');
  if (petRun === 10) broadcast('Your Tama looks very happy.');
}
document.addEventListener('click', (e) => {
  const spot = e.target.closest && e.target.closest('.pet-spot');
  if (spot) petTama(spot);
  else if (e.target.classList && e.target.classList.contains('evo')) closeEvolution();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.querySelector('.evo')) closeEvolution();
  else if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('pet-spot')) {
    e.preventDefault();
    petTama(e.target);
  }
});

/* ---------- Keeping My planets and its sheets in step ---------- */
// A selector that finds the same control again after it is drawn afresh.
function planetControl(el) {
  if (!el?.matches) return '';
  if (el.matches('[data-jr-level-pick]')) return '[data-jr-level-pick][value="' + el.value + '"]';
  if (el.matches('[data-jr-mission]')) return '[data-jr-mission="' + el.dataset.jrMission + '"]';
  if (el.matches('[data-jr-assign-model]')) return '[data-jr-assign-model]';
  if (!el.dataset.action) return '';
  return '[data-action="' + el.dataset.action + '"]' + (el.dataset.model ? '[data-model="' + el.dataset.model + '"]' : '') +
    (el.dataset.step ? '[data-step="' + el.dataset.step + '"]' : '');
}
// Draws one box again. Focus, the control an open sheet returns to and the sheet's scroll stay where they were.
function redrawPlanetBox(root, cls, make) {
  const box = root.querySelector(cls);
  if (!box) return null;
  const html = make();
  const focus = box.contains(document.activeElement) ? planetControl(document.activeElement) : '',
    back = returnFocus && box.contains(returnFocus) ? planetControl(returnFocus) : '',
    assign = box.querySelector('[data-jr-assign-model]')?.value || '',
    scroll = sheet.scrollTop;
  box.outerHTML = html;
  const fresh = root.querySelector(cls),
    pick = assign && fresh.querySelector('[data-jr-assign-model]');
  if (pick) {
    pick.value = assign;
    const button = fresh.querySelector('[data-action="jr-assign"]');
    if (button) button.disabled = !Object.hasOwn(modelsById, assign);
  }
  if (back) returnFocus = fresh.querySelector(back) || returnFocus;
  if (sheet.open) sheet.scrollTop = scroll;
  if (focus) fresh.querySelector(focus)?.focus({ preventScroll: true });
  return fresh;
}
// After a change: My planets, and the levels or missions sheet if one is open. `shell` moves the sheet to that shell.
function refreshPlanetViews(shell, withSheet = true) {
  redrawPlanetBox(guide, '.planet-panel', planetPanel);
  if (!withSheet || !sheet.open) return;
  const levels = sheetBody.querySelector('.levels'),
    missions = sheetBody.querySelector('.missions');
  if (levels) redrawPlanetBox(sheetBody, '.levels', () => levelsBody(shell || levels.dataset.model));
  if (missions) redrawPlanetBox(sheetBody, '.missions', () => missionsBody(shell || missions.dataset.model));
}
// Another tab can update a shell's level or missions.
window.addEventListener('storage', (e) => {
  if (e.storageArea === localStorage && [SHELL_PLANETS_KEY, EARLIER_PLANET_KEY, null].includes(e.key) && typeof guide !== 'undefined')
    refreshPlanetViews();
});

/* ---------- Events ---------- */
function journeyClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'jr-assign': {
      const earlier = earlierPlanet();
      const mid = earlier?.assignment?.model || guide.querySelector('[data-jr-assign-model]')?.value;
      if (!Object.hasOwn(modelsById, mid) || !earlier) return;
      const assignment = earlier.assignment || { model: mid, id: Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-') };
      // Remember this particular choice before writing the destination. Separately imported files can have identical totals.
      if (!earlier.assignment) {
        try { localStorage.setItem(EARLIER_PLANET_KEY, JSON.stringify({ ...earlier.old, assignment })); }
        catch { broadcast('This browser could not save your earlier progress. Try again.'); return; }
      }
      const current = planetProgress(mid);
      const merged = {
        level: Math.max(current.level, earlier.old.level),
        missions: { ...current.missions, ...earlier.old.missions },
        assignmentId: assignment.id,
      };
      if (!savePlanet(mid, merged, true)) {
        renderPage();
        guide.querySelector('[data-action="jr-assign"]')?.focus({ preventScroll: true });
        broadcast('This browser could not save your earlier progress. Try again.');
        return;
      }
      try { localStorage.removeItem(EARLIER_PLANET_KEY); } catch {}
      choosePlanetShell(mid);
      renderPage();
      guide.querySelector('[data-action="jr-levels"]')?.focus({ preventScroll: true });
      broadcast('Earlier progress added to ' + modelsById[mid].name);
      return;
    }
    case 'jr-shell': {
      const inSheet = sheet.open && sheet.contains(a);
      if (!choosePlanetShell(d.model)) return;
      refreshPlanetViews(d.model);
      (inSheet ? sheetBody : guide).querySelector('.shell-chip[data-model="' + d.model + '"]')?.focus({ preventScroll: true });
      broadcast(levelSaid(d.model));
      return;
    }
    case 'jr-level': {
      const mid = planetModel(), planet = planetProgress(mid);
      planet.level = Math.min(10, Math.max(0, planet.level + Number(d.step)));
      savePlanet(mid, planet);
      refreshPlanetViews();
      const next = guide.querySelector('.planet-panel [data-action="jr-level"][data-step="' + d.step + '"]:not(:disabled)') ||
        guide.querySelector('.planet-panel [data-action="jr-level"]:not(:disabled)');
      next?.focus({ preventScroll: true });
      broadcast(levelSaid(mid));
      if (d.step === '1') sfx('good');
      return;
    }
    case 'jr-levels':
      showSheet('Planet levels', levelsBody(planetModel()));
      return;
    case 'jr-missions':
      showSheet('Missions', missionsBody(planetModel()));
      return;
    case 'jr-log-remove': {
      const i = Number(d.i);
      if (!tamaLog[i]) return;
      const name = nm(tamaLog[i].id);
      tamaLog.splice(i, 1);
      saveLog();
      if (state.view === 'tama') {
        renderPage();
        const box = guide.querySelector('.tama-diary');
        if (box) {
          box.open = true;
          (box.querySelector('[data-action="jr-log-remove"]') || box.querySelector('summary')).focus({ preventScroll: true });
        }
      }
      broadcast(name + ' removed from your diary');
      return;
    }
    case 'jr-evo-close':
      closeEvolution();
      return;
  }
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t.matches) return;
  if (t.matches('[data-jr-assign-model]')) {
    const button = guide.querySelector('[data-action="jr-assign"]');
    if (button) button.disabled = !Object.hasOwn(modelsById, t.value);
  } else if (t.matches('[data-jr-mission]')) {
    const mid = t.closest('.missions')?.dataset.model;
    if (!Object.hasOwn(modelsById, mid)) return;
    const planet = planetProgress(mid);
    if (t.checked) planet.missions[t.dataset.jrMission] = true;
    else delete planet.missions[t.dataset.jrMission];
    savePlanet(mid, planet);
    const done = missionsDone(planet),
      count = document.getElementById('mission-done'),
      bar = document.getElementById('mission-bar');
    if (count) count.textContent = done;
    if (bar) bar.style.width = Math.round((done / MISSIONS.length) * 100) + '%';
    if (t.checked) sfx('good');
    refreshPlanetViews(null, false);
    broadcast(modelsById[mid].name + ', ' + done + ' of ' + MISSIONS.length + ' missions done');
  } else if (t.matches('[data-jr-level-pick]')) {
    const mid = t.closest('.levels')?.dataset.model,
      level = Number(t.value);
    if (!Object.hasOwn(modelsById, mid) || !Number.isInteger(level) || level < 0 || level > 10) return;
    const planet = planetProgress(mid),
      before = planet.level;
    planet.level = level;
    savePlanet(mid, planet);
    refreshPlanetViews(mid);
    if (level > before) sfx('good');
    broadcast(levelSaid(mid));
  }
});
