'use strict';

function searchAddress(model, query) {
  return '#search/' + model + (query ? '/' + encodeURIComponent(query) : '');
}
function characterSearchNames(id) {
  const item = ATLAS.names[id];
  return [item.name, item.jp, CHARACTER_ALIASES[id], id];
}
function otherCharacterModels(query, scope) {
  if (!query || scope === 'all') return '';
  const key = searchKey(query);
  const exact = allIds.filter((id) => matchRank(key, characterSearchNames(id)) === 0);
  if (!exact.length) return '';
  const models = MODELS.filter((m) => exact.some((id) => groups.get(id).some((r) => compatible(r, m.id))));
  if (!models.length || models.some((m) => m.id === scope)) return '';
  const links = models.map((m) => '<a href="' + esc(searchAddress(m.id, query)) + '">' + esc(m.name) + '</a>');
  return '<div class="lookup-start"><h2>Raise ' + esc(nm(exact[0])) + ' on another shell</h2>' +
    '<div class="browse-links">' + links.join('') + '</div></div>';
}
function foodSearchNames(item) {
  return [item.name, item.chartName, item.menuSpelling, item.overviewName, ...(item.searchAliases || [])];
}
// 0: the name itself, 1: the start of a name, 2: inside a name, 3: no match. While loosely() runs, a name
// that does not match as typed may still match by its forgiving spelling (looseRank).
function matchRank(query, names) {
  let best = 3;
  for (const name of names) {
    if (!name) continue;
    const key = searchKey(name);
    if (key === query) return 0;
    if (key.startsWith(query)) best = 1;
    else if (best > 2 && key.includes(query)) best = 2;
  }
  return best === 3 && searchLoose ? looseRank(query, names) : best;
}

/* ---------- Forgiving search ---------- */
// A second pass for a search that finds nothing as typed. Players often spell a name the way it sounds, so the
// forgiving key makes "tch" and "ch" alike, a last "y", "ie" or "ee" an "i", and doubled letters single, and then
// allows a slip or two: Kuchipachi finds Kuchipatchi, Meowchi finds Meowtchi, Carots finds Carrots.
let searchLoose = false;
function loosely(find) {
  searchLoose = true;
  try {
    return find();
  } finally {
    searchLoose = false;
  }
}
function soundKey(s) {
  return searchKey(s)
    .replace(/tch/g, 'ch')
    .replace(/(?:ie|ee|y)$/, 'i')
    .replace(/([a-z])\1+/g, '$1');
}
// The fewest one-letter edits (add, drop, change, or swap two neighbours) that turn a into b; max + 1 if more.
function spellDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [],
    prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, before[j - 2] + 1);
      row.push(v);
      low = Math.min(low, v);
    }
    if (low > max) return max + 1;
    before = prev;
    prev = row;
  }
  return prev[b.length];
}
// 0: the same name by its forgiving spelling, 1: the whole name within a slip or two (two for long names),
// 2: the start of a name, or a start within a slip, 3: no match. Under four letters only exact starts count.
function looseRank(query, names) {
  const q = soundKey(query),
    slips = q.length >= 9 ? 2 : q.length >= 4 ? 1 : 0;
  let best = 3;
  for (const name of names) {
    if (!name) continue;
    const key = soundKey(name);
    if (key === q) return 0;
    if (slips && spellDistance(q, key, slips) <= slips) best = Math.min(best, 1);
    else if (q.length >= 3 && key.startsWith(q)) best = Math.min(best, 2);
    else if (slips && key.length > q.length)
      for (let n = q.length - slips; n <= q.length + slips; n++)
        if (spellDistance(q, key.slice(0, n), slips) <= slips) {
          best = Math.min(best, 2);
          break;
        }
  }
  return best;
}
// Words a question needs and a name does not, so "how do I get Mametchi" looks for Mametchi.
const SEARCH_SKIP = new Set(
  'a an and are at can could do does find for from get how i in is it make my of on or raise should the to what when where which who why will with you'.split(
    ' ',
  ),
);
function searchWords(raw) {
  return raw
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !SEARCH_SKIP.has(w));
}
function searchSections(query, scope) {
  const globalSearch = scope === 'all';
  const model = globalSearch ? state.model : scope;
  const fields = globalSearch ? habitatIds : modelsById[model].fields;
  const sections = { Characters: [], Foods: [], Games: [] };
  for (const [id, routes] of groups) {
    const availableRoutes = globalSearch ? routes : routes.filter((r) => compatible(r, model));
    const rank = matchRank(query, characterSearchNames(id));
    if (!availableRoutes.length || rank === 3) continue;
    const r =
      availableRoutes.find((r) => r.field === state.field && compatible(r, model)) ||
      availableRoutes.find((r) => compatible(r, model)) ||
      availableRoutes[0];
    const where = r.field ? shortEnvironment(r.field) : 'All models';
    const alias = CHARACTER_ALIASES[id];
    const title = nm(id) + (alias ? ' / ' + alias : '');
    sections.Characters.push({
      rank,
      title,
      detail: where + ' · ' + r.kind + (availableRoutes.length > 1 ? ' · ' + availableRoutes.length + ' routes' : ''),
      image: nimg(id),
      href: characterAddress(id, r, scope),
      attr: cardAttr(id, r.field, r.branch, r.tier),
    });
  }
  for (const fid of fields) {
    for (const { item, family } of familyFoods(fid)) {
      const rank = matchRank(query, [...foodSearchNames(item), family.cell]);
      if (rank === 3) continue;
      const title = item.chartName && item.name !== item.chartName ? item.name + ' / ' + item.chartName : item.name;
      const context = item.hunt ? 'Egg Hunt · ' + huntSites(item) : 'Cook or buy';
      sections.Foods.push({
        rank,
        title,
        detail: shortEnvironment(fid) + ' · ' + context + ' · +' + item.points + (item.points === 1 ? ' pt' : ' pts') + (item.otherPoints != null ? ' on chart' : ''),
        image: foodImage(item.id),
        attr: 'data-action="source-item" data-field="' + fid + '" data-id="' + item.id + '"',
      });
    }
    const meal = defaultSource(fid);
    const rank = matchRank(query, [meal, 'default meal', fid === 'tama' ? 'cereal' : 'pellets']);
    if (rank < 3)
      sections.Foods.push({
        rank,
        title: meal,
        detail: shortEnvironment(fid) + ' · free · +0 pts',
        image: defaultFoodImage(fid),
        attr: 'data-action="source-item" data-field="' + fid + '" data-id="free"',
      });
  }
  // Special snacks: each by its own name, and the list as a whole for the general words. Both open the Food page's list.
  const snackRank = matchRank(query, ['Special snacks', 'snacks', 'snack', 'juice', 'Lab shop snacks']);
  if (snackRank < 3)
    sections.Foods.push({
      rank: snackRank,
      title: 'Special snacks',
      detail: '20 snacks · prices, effects and known shop levels',
      image: snackMark('cone'),
      attr: 'data-action="snacks"',
    });
  const snackColumn = SNACK_SHELLS.findIndex(([book]) => book === bookForModel(model));
  for (const row of SPECIAL_SNACKS) {
    const level = snackColumn < 0 ? undefined : row[5 + snackColumn];
    if (!globalSearch && level === null) continue;
    const rank = matchRank(query, [row[0]]);
    if (rank < 3)
      sections.Foods.push({
        rank,
        title: row[0],
        detail: !globalSearch && snackColumn < 0
          ? 'Special snack · see the Neon Planets notes for availability'
          : (globalSearch ? 'Special snack' : 'Lab shop Lv. ' + level) + ' · ' + row[1].toLocaleString('en-US') + ' G · +' + row[2] + ' Happy',
        image: snackMark(row[3]),
        attr: 'data-action="snacks"',
      });
  }
  const models = globalSearch ? [modelsById[model], ...MODELS.filter((m) => m.id !== model)] : [modelsById[model]];
  const listed = new Set();
  for (const m of models)
    for (const [group, ids] of Object.entries(playMenu(m.id)))
      for (const id of ids) {
        if (listed.has(id)) continue;
        const title = playGameName(id, m.id);
        const rank = matchRank(query, [
          title,
          PLAY_GAMES[id][0],
          PLAY_GROUPS[group][0],
          ...(COMPANION_DETAIL[id] || []).map((entry) => entry[0]),
        ]);
        if (rank === 3) continue;
        listed.add(id);
        sections.Games.push({
          rank,
          title,
          detail: group === 'companion' ? 'My Lab accessory' : m.name + ' · ' + PLAY_GROUPS[group][0],
          image: gamePicture(id, ''),
          href: '#play/' + m.id + '/games/' + id,
        });
      }
  for (const [id, title, text, keys] of GAMES) {
    const rank = matchRank(query, [title, 'fun zone', 'game', ...keys]);
    if (rank < 3)
      sections.Games.push({
        rank,
        title,
        detail: 'Fun zone · ' + text,
        image: '<span class="arc-art art-' + id + '" aria-hidden="true">' + tileArt(id) + '</span>',
        href: '#fun/' + id,
      });
  }
  // The My Tama card is not a game: it has a page of its own, under its own heading here.
  const cardRank = matchRank(query, ['My Tama card', 'player card', 'card', 'picture', 'share picture', 'streak', 'badges', 'progress']);
  sections['Your progress'] =
    cardRank < 3
      ? [{
          rank: cardRank,
          title: 'My Tama card',
          detail: 'Your six numbers, what raises each one, and the picture to share',
          image: '<span class="arc-art art-card" aria-hidden="true"><i class="mini-card lit"><b></b>' + nimg(cardStar().star) + '<u></u><u></u></i></span>',
          href: '#card',
        }]
      : [];
  sections.Codes = codeMatches(query, model);
  sections.Answers = answerMatches(query);
  for (const list of Object.values(sections)) list.sort((a, b) => a.rank - b.rank || a.title.localeCompare(b.title, 'en'));
  return sections;
}
function shortEnvironment(fid) {
  return isPlanet(fid) ? labelField(fid) : labelField(fid) + ' field';
}
function guideResult(entry) {
  const content =
    '<span class="lookup-art">' +
    entry.image +
    '</span><span><b>' +
    esc(entry.title) +
    '</b><small>' +
    esc(entry.detail) +
    '</small></span>';
  return entry.href
    ? '<a class="lookup-result" href="' + esc(entry.href) + '"' + (entry.attr ? ' ' + entry.attr : '') + '>' + content + '</a>'
    : '<button class="lookup-result" type="button" ' + entry.attr + '>' + content + '</button>';
}
function lookupResults() {
  const raw = state.searchQuery.trim(),
    scope = state.searchScope;
  const scopeName = scope === 'all' ? 'all models' : modelsById[scope].name;
  if (!raw) {
    const mid = scope === 'all' ? state.model : scope;
    return {
      className: 'lookup-start',
      summary: '<h2>Browse ' + esc(scopeName) + '</h2>',
      items:
        '<div class="browse-links">' +
        guideLink('characters/' + scope, 'Character index') +
        guideLink('find-food/' + mid + '/all/all', 'Ingredient locations · ' + modelsById[mid].name) +
        guideLink('play/' + mid + '/games', 'Minigames · ' + modelsById[mid].name) +
        guideLink('codes', 'Codes') +
        '</div>',
    };
  }
  // As typed first. If that finds nothing: without the question words, then with forgiving spelling, then the
  // longest word alone, as typed and forgiving. The first try that finds anything is shown.
  const q = searchKey(raw),
    words = searchWords(raw),
    longest = words.reduce((a, w) => (w.length > a.length ? w : a), ''),
    tries = [
      [q, false, raw],
      [searchKey(words.join(' ')), false, words.join(' ')],
      [searchKey(words.join(' ')), true, words.join(' ')],
    ];
  if (words.length > 1) tries.push([searchKey(longest), false, longest], [searchKey(longest), true, longest]);
  let groupsFound = [],
    used = tries[0];
  const tried = new Set();
  for (const t of tries) {
    const [key, forgiving] = t;
    if (!key || tried.has(key + forgiving)) continue;
    // On one model, a name that is on another model as typed is not guessed at: "Search all seven models" helps more.
    if (forgiving && scope !== 'all' && Object.values(searchSections(key, 'all')).some((list) => list.length)) continue;
    tried.add(key + forgiving);
    const find = () => Object.entries(searchSections(key, scope)).filter(([, list]) => list.length);
    groupsFound = forgiving ? loosely(find) : find();
    if (groupsFound.length) {
      used = t;
      break;
    }
  }
  const total = groupsFound.reduce((s, [, l]) => s + l.length, 0);
  const allLink = scope !== 'all' ? '<a class="food-link" href="' + esc(searchAddress('all', raw)) + '">Search all seven models</a>' : '';
  const otherModels = otherCharacterModels(raw, scope);
  if (!total)
    return {
      className: 'lookup-empty',
      summary: '<h2>No matches on ' + esc(scopeName) + '</h2>',
      items: (otherModels || '<p>Try a shorter name or another spelling.</p>') + allLink,
    };
  const sections = groupsFound
    .map(([title, list]) => {
      const rest = list.length - 5;
      return (
        '<section class="lookup-group"><h2>' +
        title +
        ' <span>' +
        list.length +
        '</span></h2><div class="lookup-grid">' +
        list.slice(0, 5).map(guideResult).join('') +
        '</div>' +
        (rest > 0
          ? '<details class="fold"><summary>Show ' +
            rest +
            ' more</summary><div class="lookup-grid">' +
            list.slice(5).map(guideResult).join('') +
            '</div></details>'
          : '') +
        '</section>'
      );
    })
    .join('');
  // A search that was not taken as typed says what it looked for: "3 close matches for “kuchipachi”".
  const asTyped = used === tries[0];
  return {
    className: '',
    summary:
      '<p class="lookup-count">' +
      total +
      ' ' +
      (used[1] ? 'close ' : '') +
      (total === 1 ? 'match' : 'matches') +
      (asTyped ? '' : ' for “' + esc(used[2]) + '”') +
      ' on ' +
      esc(scopeName) +
      '</p>',
    items: otherModels + sections + (allLink ? '<div class="lookup-wider">' + allLink + '</div>' : ''),
  };
}
// Keep the live region itself mounted while the visitor types or changes shells.
function updateLookupResults() {
  const results = lookupResults();
  const summary = document.getElementById('lookup-status');
  document.getElementById('lookup-results').className = results.className;
  if (summary.innerHTML !== results.summary) summary.innerHTML = results.summary;
  document.getElementById('lookup-items').innerHTML = results.items;
}
function guideSearchPage() {
  const results = lookupResults();
  const options = choice('all', 'All seven models', state.searchScope === 'all') + attrModelOptions(state.searchScope);
  return (
    '<div class="lookup-page">' +
    intro('Field guide', 'Search the guide', 'Characters, foods, games and codes.', 'search') +
    '<div class="lookup-controls"><label class="control"><span>Character, food, game, code or question</span><input type="search" data-input="guide-query" value="' +
    esc(state.searchQuery) +
    '" placeholder="Enter a name" autocomplete="off"></label>' +
    '<label class="control"><span>Search on</span><select data-change="searchScope">' +
    options +
    '</select></label></div>' +
    '<div id="lookup-results" class="' + results.className + '"><div id="lookup-status" role="status" aria-atomic="true">' +
    results.summary + '</div><div id="lookup-items">' + results.items +
    '</div></div></div>'
  );
}
