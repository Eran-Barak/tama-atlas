'use strict';

function searchAddress(model, query) {
  return '#search/' + model + (query ? '/' + encodeURIComponent(query) : '');
}
function characterSearchNames(id) {
  const item = ATLAS.names[id];
  return [item.name, item.jp, CHARACTER_ALIASES[id], id];
}
function foodSearchNames(item) {
  return [item.name, item.chartName, item.menuSpelling, item.overviewName, ...(item.searchAliases || [])];
}
function matchRank(query, names) {
  let best = 3;
  for (const name of names) {
    if (!name) continue;
    const key = searchKey(name);
    if (key === query) return 0;
    if (key.startsWith(query)) best = 1;
    else if (best > 2 && key.includes(query)) best = 2;
  }
  return best;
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
        detail: shortEnvironment(fid) + ' · ' + context + ' · +' + item.points + ' pts' + (item.otherPoints != null ? ' on chart' : ''),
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
        image: '<span class="answer-mark" aria-hidden="true">★</span>',
        href: '#fun/' + id,
      });
  }
  sections.Codes = codeMatches(query);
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
    ? '<a class="lookup-result" href="' + entry.href + '">' + content + '</a>'
    : '<button class="lookup-result" type="button" ' + entry.attr + '>' + content + '</button>';
}
function renderLookupResults() {
  const raw = state.searchQuery.trim(),
    scope = state.searchScope;
  const scopeName = scope === 'all' ? 'all models' : modelsById[scope].name;
  if (!raw) {
    const mid = scope === 'all' ? state.model : scope;
    return (
      '<div class="lookup-start"><h2>Browse ' +
      esc(scopeName) +
      '</h2><div class="browse-links">' +
      guideLink(scope === 'all' ? 'characters' : 'characters/' + mid, 'Character index') +
      guideLink('find-food/' + mid + '/all/all', 'Ingredient locations · ' + modelsById[mid].name) +
      guideLink('play/' + mid + '/games', 'Minigames · ' + modelsById[mid].name) +
      guideLink('codes', 'Codes') +
      '</div></div>'
    );
  }
  const q = searchKey(raw);
  const groupsFound = q ? Object.entries(searchSections(q, scope)).filter(([, list]) => list.length) : [];
  const total = groupsFound.reduce((s, [, l]) => s + l.length, 0);
  const allLink = scope !== 'all' ? '<a class="food-link" href="' + esc(searchAddress('all', raw)) + '">Search all seven models</a>' : '';
  if (!total)
    return (
      '<div class="lookup-empty"><h2>No matches on ' +
      esc(scopeName) +
      '</h2><p>Try a shorter name or another spelling.</p>' +
      allLink +
      '</div>'
    );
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
  return (
    '<p class="lookup-count" role="status">' +
    total +
    ' ' +
    (total === 1 ? 'match' : 'matches') +
    ' on ' +
    esc(scopeName) +
    '</p>' +
    sections +
    (allLink ? '<div class="lookup-wider">' + allLink + '</div>' : '')
  );
}
function guideSearchPage() {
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
    '<div id="lookup-results">' +
    renderLookupResults() +
    '</div></div>'
  );
}
