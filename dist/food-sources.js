'use strict';

const FIND_METHODS = { all: 'All sources', volcano: 'Volcano', spring: 'Spring', cook: 'Cooking', shop: 'Lab Shop', free: 'Default meal' };

function familyFoods(fid) {
  return FOOD_CELLS[fid].flatMap((family, index) => family.items.map((item) => ({ item, family, index })));
}
function lookupFood(fid, id) {
  return familyFoods(fid).find((row) => String(row.item.id) === String(id));
}
function huntSites(item) {
  return item.hunt.map((site) => FIND_METHODS[site]).join(' or ');
}
function feedingPlan() {
  return [state.field, state.branch, ...(state.foodTarget ? [state.foodTarget] : [])].join('/');
}
function readFinderPlan(model, value) {
  if (!value) return '';
  const [field, branch, adult, ...extra] = value.split('/');
  if (!modelsById[model].fields.includes(field) || !/^[0-3]$/.test(branch) || extra.length) return '';
  if (adult && !ATLAS.fields[field].branches[Number(branch)].adults.includes(adult)) return '';
  return [field, branch, ...(adult ? [adult] : [])].join('/');
}
function finderAddress(model, area, method, query, plan) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (plan) params.set('plan', plan);
  return '#find-food/' + [model, area, method].join('/') + (params.size ? '?' + params : '');
}
function currentFinderAddress() {
  return finderAddress(state.model, state.sourceAll ? 'all' : state.field, state.sourceMethod, state.sourceQuery, state.sourcePlan);
}
function sourceLinkToFinder(fid, label, method = 'all') {
  const model = modelForFood(fid);
  let plan = '';
  if (model === state.model && state.view === 'foods') plan = feedingPlan();
  if (model === state.model && state.view === 'find-food') plan = state.sourcePlan;
  const href = finderAddress(model, fid, method, '', plan);
  return '<a class="food-link" data-dismiss-sheet href="' + esc(href) + '">' + ic('pin') + ' ' + esc(label) + '</a>';
}
function foodGuideTabs() {
  const inFinder = state.view === 'find-food';
  const plan = (inFinder && state.sourcePlan) || feedingPlan();
  const cells = '#foods/' + state.model + '/' + plan;
  const target = inFinder && plan.split('/')[2];
  const label = target ? nimg(target) + '<span>Food cells<small>' + softName(target) + '</small></span>' : 'Food cells';
  const find = inFinder ? currentFinderAddress() : finderAddress(state.model, state.field, 'all', '', plan);
  return (
    '<nav class="guide-tabs" aria-label="Feeding tools"><a' + (target ? ' class="finder-plan"' : '') + ' href="' + esc(cells) + '"' +
    (inFinder ? '' : ' aria-current="page"') + '>' + label + '</a><a href="' + esc(find) + '"' +
    (inFinder ? ' aria-current="page"' : '') + '>Find food</a></nav>'
  );
}
function sourceButton(fid, id, html, css, label) {
  return (
    '<button type="button" class="' +
    css +
    '" data-action="source-item" data-field="' +
    fid +
    '" data-id="' +
    esc(id) +
    '" aria-label="' +
    esc(label) +
    '">' +
    html +
    '</button>'
  );
}
function sourceSummary(fid, item) {
  if (item.hunt) return 'Egg Hunt · ' + huntSites(item);
  const ingredient = lookupFood(fid, item.recipe.ingredient).item;
  return 'Cook ' + item.recipe.quantity + ' × ' + ingredient.name + ' or buy for ' + item.price.toLocaleString('en-US') + ' Gotchi Points.';
}
function defaultSource(fid) {
  return fid === 'tama' ? 'Free cereal' : 'Pellets';
}
function defaultFoodImage(fid) {
  return fid === 'tama' ? '<span class="neutral-food-zero" aria-hidden="true">0</span>' : foodImage('pellets');
}
function sourceUnlocks(model, item) {
  if (model === 'neon')
    return '<p class="source-unlocks"><b>Galaxy progress</b> · If the option is locked, check Tama Galaxy › Galaxy Level for your next goal. The exact level for this menu has not been verified.</p>';
  const laterShell = model === 'orange' || model === 'white';
  const text = item.hunt
    ? 'Egg Hunt opens at Planet Level 1, when the first Kid appears.'
    : laterShell
      ? 'Cooking and prepared food purchases unlock at Planet Level 3.'
      : 'Cooking opens at Planet Level 5. Buying prepared food opens at Planet Level 6.';
  return (
    '<p class="source-unlocks"><b>' +
    esc(modelsById[model].name) +
    '</b> · ' +
    text +
    ' Unlock the matching field to collect its Egg Hunt ingredients.</p>'
  );
}
function rowMatchesMethod(item, method) {
  if (method === 'all') return true;
  if (item.hunt) return item.hunt.includes(method);
  return method === 'cook' || method === 'shop';
}
function finderCard(fid, entry) {
  const { item, family } = entry;
  const icon = '<span class="finder-tile">' + foodImage(item.id) + '</span>';
  const note = foodAliases(item);
  let how;
  if (item.hunt) how = 'Egg Hunt · ' + huntSites(item);
  else if (state.sourceMethod === 'cook') how = 'Cook ' + item.recipe.quantity + ' × ' + lookupFood(fid, item.recipe.ingredient).item.name;
  else if (state.sourceMethod === 'shop') how = 'Lab Shop · ' + item.price.toLocaleString('en-US') + ' GP';
  else how = 'Cook or buy · ' + item.price.toLocaleString('en-US') + ' GP';
  return sourceButton(
    fid,
    item.id,
    icon +
      '<span class="finder-card-text"><strong>' +
      esc(item.name) +
      '</strong>' +
      note +
      '<small>' +
      esc(how) +
      '</small><small>' +
      esc(familyTitle(family)) +
      (item.otherPoints == null ? ' · +' + item.points + (item.points === 1 ? ' pt' : ' pts') : '') +
      '</small>' +
      pointComparison(item, family) +
      '</span>',
    'finder-card',
    'How to get ' + item.name + ' in ' + labelField(fid),
  );
}
function finderResults() {
  const m = modelsById[state.model],
    fields = state.sourceAll ? m.fields : [state.field],
    term = searchKey(state.sourceQuery.trim());
  // A name that finds nothing as typed is tried again with forgiving spelling (search.js).
  const finds = (names) => !term || names.some((name) => searchKey(name).includes(term)) || (searchLoose && looseRank(term, names) < 3);
  let matches = 0;
  const build = () => fields
    .map((fid) => {
      const entries = familyFoods(fid).filter(
        ({ item, family }) =>
          rowMatchesMethod(item, state.sourceMethod) && finds([...foodSearchNames(item), family.cell, labelField(fid)].filter(Boolean)),
      );
      const freeName = defaultSource(fid);
      const showFree =
        (state.sourceMethod === 'all' || state.sourceMethod === 'free') && finds([freeName, 'default meal', 'neutral', labelField(fid)]);
      if (!entries.length && !showFree) return '';
      matches += entries.length + Number(showFree);
      const free = showFree
        ? sourceButton(
            fid,
            'free',
            '<span class="finder-tile">' +
              defaultFoodImage(fid) +
              '</span><span class="finder-card-text"><strong>' +
              freeName +
              '</strong><small>Free default meal</small><small>No dominant cell · +0 pts</small></span>',
            'finder-card',
            'How to get ' + freeName + ' in ' + labelField(fid),
          )
        : '';
      return (
        '<section class="finder-list"><h3>' +
        esc(titleField(fid)) +
        '</h3><div class="finder-grid">' +
        entries.map((row) => finderCard(fid, row)).join('') +
        free +
        '</div></section>'
      );
    })
    .join('');
  let sections = build();
  if (term && !matches) sections = loosely(build);
  if (!matches)
    return (
      '<div class="finder-empty"><strong>No matching food in this selection.</strong><p>Try another source or search all environments on this model.</p>' +
      action('reset-finder', 'Clear filters', 'text-link') +
      '</div>'
    );
  return '<p class="finder-total">' + matches + ' ' + (matches === 1 ? 'match' : 'matches') + '</p>' + sections;
}
function foodFinder() {
  const m = modelsById[state.model],
    isNeon = m.id === 'neon';
  const regionButtons = [['all', isNeon ? 'All planets' : 'All fields'], ...m.fields.map((fid) => [fid, HABITATS[fid].short])].map(
    ([id, label]) => {
      const active = state.sourceAll ? id === 'all' : id === state.field;
      return packed('source-area', 'id', id, esc(label), 'choice' + (active ? ' active' : ''), selected(active));
    },
  );
  const methods = Object.entries(FIND_METHODS).map(([id, label]) => {
    const active = id === state.sourceMethod;
    return packed('source-method', 'id', id, esc(label), 'choice' + (active ? ' active' : ''), selected(active));
  });
  return (
    intro(
      'Feeding guide',
      'Find food',
      'Search a food, or browse by place. Tap one for its recipe or price.',
      'pin',
    ) +
    foodGuideTabs() +
    modelCards() +
    '<section class="chart-panel finder-panel"><div class="chart-head"><div><div class="overline">' +
    esc(m.name) +
    '</div><h2>Food sources</h2></div><label class="control finder-search"><span>Food or cell name</span><input type="search" data-input="source-query" value="' +
    esc(state.sourceQuery) +
    '" placeholder="' +
    (isNeon ? 'Try Moonwalk Donut' : 'Try Carrot') +
    '"></label></div>' +
    '<div class="finder-controls"><div><strong>' +
    (isNeon ? 'Planet' : 'Field') +
    '</strong><div class="finder-choices">' +
    regionButtons.join('') +
    '</div></div><div><strong>Source</strong><div class="finder-choices">' +
    methods.join('') +
    '</div></div></div>' +
    '<div class="chart-body"><div id="finder-results" aria-live="polite">' +
    finderResults() +
    '</div>' +
    (isNeon ? '<div class="related">' + action('gene-list', 'My Lab Special Food and gene routes', 'text-link') + '</div>' : '') +
    '</div></section>'
  );
}
function sourceStep(title, menu, body) {
  return (
    '<section class="source-step"><h3>' + esc(title) + '</h3><p class="device-path">' + esc(menu) + '</p><p>' + body + '</p></section>'
  );
}
function sourceDirections(fid, entry) {
  const { item, family, index } = entry,
    model = modelForFood(fid);
  const title = esc(titleField(fid)),
    name = esc(item.name);
  let directions = '';
  if (item.hunt) {
    const place = huntSites(item);
    directions = sourceStep(
      'Egg Hunt',
      'Zoom to Tama Field › press A › Egg Hunt',
      'With <b>' +
        title +
        '</b> active, choose <b>' +
        esc(place) +
        '</b>. Select the hunting team and look for <b>' +
        name +
        '</b> among the items they bring back.',
    );
    const dishes = familyFoods(fid).filter((row) => row.item.recipe?.ingredient === item.id);
    if (dishes.length)
      directions +=
        '<h3 class="source-related-title">Cook with this ingredient</h3><div class="ingredient-links">' +
        dishes
          .map(({ item: meal }) =>
            sourceButton(
              fid,
              meal.id,
              foodImage(meal.id) + '<span>' + esc(meal.name) + '<small>' + meal.recipe.quantity + ' × ' + name + '</small></span>',
              'ingredient-link',
              'How to make ' + meal.name,
            ),
          )
          .join('') +
        '</div>';
  } else {
    const ingredient = lookupFood(fid, item.recipe.ingredient).item;
    const link = sourceButton(
      fid,
      ingredient.id,
      foodImage(ingredient.id) +
        '<span>' +
        item.recipe.quantity +
        ' × ' +
        esc(ingredient.name) +
        '<small>Egg Hunt · ' +
        esc(huntSites(ingredient)) +
        '</small></span>',
      'ingredient-link',
      'How to find ' + ingredient.name,
    );
    directions =
      sourceStep(
        'Cook it',
        'Hold the Zoom dial › Shop › Meal',
        'Collect <b>' +
          item.recipe.quantity +
          ' × ' +
          esc(ingredient.name) +
          '</b> in ' +
          title +
          '. Select <b>' +
          name +
          '</b> and choose <b>Cook</b> to make one serving.',
      ) +
      '<div class="ingredient-links">' +
      link +
      '</div>' +
      sourceStep(
        'Buy it',
        'Hold the Zoom dial › Shop › Item › Food',
        'Select <b>' +
          name +
          '</b> and confirm. The standard price is <b>' +
          item.price.toLocaleString('en-US') +
          ' Gotchi Points</b> for one serving.',
      );
  }
  const value = item.otherPoints == null ? ' · <b>+' + item.points + ' points per serving</b>' : pointComparison(item, family);
  const cover =
    '<div class="source-cover"><span class="finder-tile">' +
    foodImage(item.id) +
    '</span><div><div class="overline">' +
    esc(modelsById[model].name) +
    ' · ' +
    title +
    '</div><h3>' +
    name +
    '</h3>' +
    foodAliases(item) +
    '<p>' +
    esc(familyTitle(family)) +
    value +
    '</p></div></div>';
  return (
    cover +
    (item.otherPoints != null ? '<p class="point-tip">' + esc(family.fivePointTip) + '</p>' + pointNote(family) : '') +
    directions +
    sourceUnlocks(model, item) +
    '<p class="source-feed"><b>Feed one serving</b> · Zoom to Tama › press A › Feed › Food.</p>' +
    '<div class="source-route-links">' +
    foodLink(fid, index, 'Feeding route for ' + nm(ATLAS.fields[fid].branches[index].id)) +
    ' ' +
    sourceLinkToFinder(fid, 'Browse food sources') +
    '</div>' +
    sourceReferences(fid)
  );
}
function sourceReferences(fid) {
  const manual = isPlanet(fid) ? ATLAS.neonSources['official-neon'] : SOURCES.huntManual[2];
  return (
    '<div class="source-links">' +
    sourceLink(manual, 'Bandai device manual') +
    sourceLink(SOURCES.pointTable[2], 'Food locations and prices') +
    sourceLink(SOURCES.cooking[2], 'Cooking recipes') +
    (isPlanet(fid) ? '' : sourceLink(SOURCES.menuLevels[2], 'Shell unlock tables')) +
    '</div>'
  );
}
function showFoodSource(fid, id) {
  if (!FOOD_CELLS[fid]) return;
  if (id === 'free') {
    const name = defaultSource(fid),
      b = ATLAS.fields[fid].branches[3];
    return showSheet(
      'How to get ' + name,
      '<div class="source-cover"><span class="finder-tile">' +
        defaultFoodImage(fid) +
        '</span><div><div class="overline">' +
        esc(titleField(fid)) +
        '</div><h3>' +
        name +
        '</h3><p>Default meal · +0 food-cell points</p></div></div>' +
        sourceStep(
          'Available from Kid',
          'Zoom to Tama › press A › Feed › Food',
          'Choose the free default meal on this planet or field. It is already on the menu. Using it throughout Kid gives <b>' +
            esc(nm(b.id)) +
            '</b> on the ordinary route.',
        ) +
        '<div class="source-route-links">' +
        foodLink(fid, 3, 'See the no-dominant-cell route') +
        '</div>' +
        sourceReferences(fid),
    );
  }
  const entry = lookupFood(fid, id);
  if (entry) showSheet('How to get ' + entry.item.name, sourceDirections(fid, entry));
}
