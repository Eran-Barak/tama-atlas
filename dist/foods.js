'use strict';

const FOOD_GOAL = 5;
const SERVING_PLANS_KEY = 'paradise-serving-plans-v1';
let servingPlans = {}, lastStoredPlans;
const foodImage = (key, cls = '') => '<img class="food-sprite ' + cls + '" src="art/foods/' + esc(key) + '.png" alt="" decoding="async">';
const familyAt = (fid, index) => FOOD_CELLS[fid][index];
const familyTitle = (family) => (family ? family.cell + ' cell' : 'No dominant cell');
const defaultMeal = (fid) => (fid === 'tama' ? 'the free cereal' : 'Pellets');
const portionPair = (family) => [4, 1].map((value) => family.items.find((item) => item.points === value));
const servingPoints = (item, alternate) => (alternate && item.otherPoints != null ? item.otherPoints : item.points);

function foodAliases(item, showChart = true) {
  const labels = [];
  if (showChart && item.chartName) labels.push('Growth chart · ' + item.chartName);
  if (item.overviewName) labels.push('Overview charts · ' + item.overviewName);
  if (item.menuSpelling) labels.push('Menu spelling · ' + item.menuSpelling);
  return labels.map((label) => '<small class="catalog-alias">' + esc(label) + '</small>').join('');
}
function pointComparison(item, family) {
  if (item.otherPoints == null) return '';
  return '<small class="point-comparison">Chart +' + item.points + ' · ' + esc(family.otherLabel) + ' +' + item.otherPoints + '</small>';
}
function pointNote(family) {
  if (!family.note) return '';
  const links =
    sourceLink(chartImageUrl('forest'), 'Illustrated Forest chart') + ' ' + sourceLink(SOURCES[family.otherSource][2], family.otherLabel);
  return (
    '<details class="food-note"><summary>Compare the point sources</summary><p>' +
    esc(family.note) +
    '</p><div class="source-links">' +
    links +
    '</div></details>'
  );
}

function modelForFood(fid, locked) {
  if (locked) return locked;
  const filtered = modelsById[routeScope()];
  if (filtered && filtered.fields.includes(fid)) return filtered.id;
  return modelsById[state.model].fields.includes(fid) ? state.model : available(fid)[0].id;
}
function foodLink(fid, index, label, target = '', locked = '') {
  const hash = ['foods', modelForFood(fid, locked), fid, index];
  if (target) hash.push(target);
  return '<a class="food-link" data-dismiss-sheet href="#' + hash.join('/') + '">' + esc(label) + '</a>';
}
function exampleFormula(family) {
  const [meal, ingredient] = portionPair(family);
  const portion = (item) =>
    '<span class="formula-item">' + foodImage(item.id) + '<span>' + esc(item.name) + ' <b>+' + item.points + '</b></span></span>';
  return (
    '<div class="food-formula">' +
    portion(meal) +
    '<span class="math-sign" aria-hidden="true">+</span>' +
    portion(ingredient) +
    '<span class="math-sign" aria-hidden="true">=</span><span class="formula-result">' +
    foodImage(family.icon) +
    '<b>1 cell</b></span></div>'
  );
}
function neutralInstruction(fid) {
  return (
    'Feed ' +
    defaultMeal(fid) +
    ' only as a Kid (0 points). A tie for the lead also gives this Young.'
  );
}
function kidFoodInstruction(fid, index) {
  const family = familyAt(fid, index);
  return family
    ? 'During Kid, make <b>' +
        esc(familyTitle(family)) +
        '</b> your most-filled cell. 5 points of that type = 1 cell.'
    : neutralInstruction(fid);
}
function chartFoodRow(fid, item, family) {
  const name = esc(item.chartName || item.name);
  const menuName = item.chartName ? '<small>Menu · ' + esc(item.name) + '</small>' : '';
  const content =
    foodImage(item.id) +
    '<span class="chart-food-name">' +
    name +
    menuName +
    foodAliases(item, false) +
    pointComparison(item, family) +
    '</span><b class="food-points">+' +
    item.points +
    '<span class="sr-only"> ' +
    (item.points === 1 ? 'point' : 'points') +
    ' per serving</span></b>';
  return (
    '<li>' +
    sourceButton(
      fid,
      item.id,
      content,
      'chart-food-row',
      'How to get ' +
        (item.chartName || item.name) +
        ', chart gives ' +
        item.points +
        (item.points === 1 ? ' point' : ' points') +
        (item.otherPoints != null ? ', ' + family.otherLabel + ' gives ' + item.otherPoints : ''),
    ) +
    '</li>'
  );
}
function chartFoodGroups(fid, family) {
  const ingredients = family.items.filter((item) => item.type === 'Ingredient');
  const meals = family.items.filter((item) => item.type === 'Prepared meal');
  const location = (ingredients[0].hunt.length > 1 ? 'Any site · ' : '') + huntSites(ingredients[0]);
  return (
    '<div class="chart-food-groups"><div><h5>Egg Hunt ingredients</h5><small class="hunt-place">' +
    esc(location) +
    '</small><ul>' +
    ingredients.map((item) => chartFoodRow(fid, item, family)).join('') +
    '</ul></div>' +
    '<div><h5>Prepared meals</h5><ul>' +
    meals.map((item) => chartFoodRow(fid, item, family)).join('') +
    '</ul></div></div>'
  );
}
function chartFoodFamily(fid, index, target = '') {
  const family = familyAt(fid, index),
    young = ATLAS.fields[fid].branches[index];
  const header = foodImage(family.icon) + '<div><h4>' + esc(familyTitle(family)) + '</h4><span>' + esc(nm(young.id)) + '</span></div>';
  const [meal, ingredient] = portionPair(family);
  const example =
    '<p class="small-example"><b>' +
    (family.otherSource ? 'Chart example' : 'One cell') +
    '</b> · ' +
    esc(meal.chartName || meal.name) +
    ' (+4) + ' +
    esc(ingredient.chartName || ingredient.name) +
    ' (+1) = 5 points.</p>';
  return (
    '<section class="chart-food-family family-' +
    index +
    '"><header>' +
    header +
    '</header>' +
    chartFoodGroups(fid, family) +
    example +
    (family.fivePointTip ? '<p class="point-tip">' + esc(family.fivePointTip) + '</p>' : '') +
    pointNote(family) +
    '<div class="chart-family-foot">' +
    foodLink(fid, index, 'Recipes & 5-point planner', target) +
    '</div></section>'
  );
}
function foodStrip(fid, index, target = '') {
  const family = familyAt(fid, index);
  if (!family)
    return (
      '<div class="food-strip neutral-strip"><div><b>Indeterminate · no dominant cell</b><p>' +
      neutralInstruction(fid) +
      '</p></div>' +
      foodLink(fid, index, 'See neutral route', target) +
      '</div>'
    );
  return '<div class="branch-foods">' + chartFoodFamily(fid, index, target) + '</div>';
}
function quickMeal(fid, index) {
  const family = familyAt(fid, index);
  if (!family)
    return (
      '<div class="quick-meal neutral-meal">' +
      sourceButton(
        fid,
        'free',
        defaultFoodImage(fid) + '<span>' + esc(defaultSource(fid)) + '</span><b>+0</b>',
        'meal-part',
        'Where to get ' + defaultSource(fid),
      ) +
      '<span>Each serving adds zero food points.</span></div>'
    );
  const servings = portionPair(family).map((item) => {
    const name = item.chartName || item.name;
    return sourceButton(
      fid,
      item.id,
      foodImage(item.id) + '<span>' + esc(name) + '</span><b>+' + item.points + '</b>',
      'meal-part',
      'Where to get ' + name + ', ' + item.points + (item.points === 1 ? ' point' : ' points'),
    );
  });
  return (
    '<div class="quick-meal"><div class="meal-goal"><strong>' +
    esc(familyTitle(family)) +
    '</strong><small>' +
    (family.otherSource ? 'Illustrated chart example' : 'One serving of each') +
    '</small></div><div class="meal-sum">' +
    servings.join('<span aria-hidden="true">+</span>') +
    '<strong class="meal-total">= 5 points · 1 cell</strong></div></div>' +
    (family.fivePointTip ? '<p class="point-tip">' + esc(family.fivePointTip) + '</p>' : '')
  );
}
function otherFoods(fid, index, target = '') {
  const family = familyAt(fid, index);
  if (!family) return '<div class="route-food-links">' + foodLink(fid, index, 'See the neutral feeding route', target) + '</div>';
  return (
    '<details class="fold branch-food-list"><summary>All ' +
    esc(family.cell) +
    ' foods and sources</summary>' +
    foodStrip(fid, index, target) +
    '</details>'
  );
}
function fieldFoodKey(fid) {
  const f = ATLAS.fields[fid];
  const cards = chartBranches(fid)
    .filter((i) => familyAt(fid, i))
    .map((i) => chartFoodFamily(fid, i))
    .join('');
  return (
    '<section class="field-food-key"><div class="step-head"><h3>Kid foods by Young branch</h3>' +
    sourceLinkToFinder(fid, 'Find food by source') +
    '</div>' +
    '<p>5 points of one type = 1 cell. Tap a food for where to get it.</p>' +
    '<div class="chart-food-grid">' +
    cards +
    '</div><p class="neutral-key"><b>' +
    esc(nm(f.branches[3].id)) +
    ' · Indeterminate.</b> ' +
    neutralInstruction(fid) +
    '</p></section>'
  );
}
function foodTargetControl(f) {
  const opts = chartBranches(state.field)
    .map((i) => {
      const b = f.branches[i];
      return (
        '<optgroup label="' +
        esc(nm(b.id) + ' · ' + familyTitle(familyAt(state.field, i))) +
        '">' +
        b.adults.map((id) => choice(id, nameWithAlias(id), id === state.foodTarget)).join('') +
        '</optgroup>'
      );
    })
    .join('');
  return (
    '<label class="control food-target"><span>Desired adult</span><select data-change="foodTarget">' +
    choice('', 'Browse by food cell', !state.foodTarget) +
    opts +
    '</select></label>'
  );
}
function targetRoute(f, b) {
  const fid = state.field,
    ix = state.branch,
    tier = b.adults.indexOf(state.foodTarget);
  if (tier === -1) return '';
  const id = b.adults[tier],
    family = familyAt(fid, ix);
  const how = family ? 'Lead with the <b>' + esc(familyTitle(family)) + '</b> during Kid.' : neutralInstruction(fid);
  return (
    '<div class="food-target-route" style="' + toneVars('tile', HABITATS[fid].tone) + '"><span class="portrait">' +
    nimg(id) +
    '</span><div><h3>' +
    esc(nm(id)) +
    '</h3><p>Raise ' +
    esc(nm(f.kid)) +
    ' into <b>' +
    esc(nm(b.id)) +
    '</b>. ' +
    how +
    '</p><p><b>Adult care</b> · ' +
    esc(TIERS[tier].detail) +
    '</p>' +
    careBadges(tier) +
    (disputed(b, tier)
      ? '<small class="food-caution">Community charts disagree on this adult’s care tier. See its character route for both readings.</small>'
      : '') +
    '</div>' +
    imgButton(id, fid, ix, tier, 'Character route', 'text-link') +
    '</div>'
  );
}
function catalogItem(item, family) {
  const fid = state.field,
    source = sourceSummary(fid, item);
  const content =
    '<span class="food-tile">' +
    foodImage(item.id) +
    '</span><span class="food-row-copy"><b>' +
    esc(item.name) +
    '</b>' +
    foodAliases(item) +
    pointComparison(item, family) +
    '<small>' +
    esc(source) +
    '</small></span><span class="food-points catalog-value">+' +
    item.points +
    ' ' + (item.points === 1 ? 'pt' : 'pts') +
    '<span class="catalog-pips" aria-hidden="true">' +
    Array.from({ length: FOOD_GOAL }, (_, i) => '<i' + (i < item.points ? ' class="counted"' : '') + '></i>').join('') +
    '</span></span>';
  return (
    '<li class="food-row">' +
    sourceButton(
      fid,
      item.id,
      content,
      'catalog-source-button',
      'How to get ' +
        item.name +
        ', chart gives ' +
        item.points +
        (item.points === 1 ? ' point' : ' points') +
        (item.otherPoints != null ? ', ' + family.otherLabel + ' gives ' + item.otherPoints : ''),
    ) +
    '</li>'
  );
}
function catalog(family) {
  const sections = [
    ['Ingredient', 'Ingredients'],
    ['Prepared meal', 'Prepared meals'],
  ]
    .map(
      ([type, label]) =>
        '<section class="food-group"><h4>' +
        label +
        '</h4><ul>' +
        family.items
          .filter((item) => item.type === type)
          .map((item) => catalogItem(item, family))
          .join('') +
        '</ul></section>',
    )
    .join('');
  return (
    '<section class="food-catalog"><div class="food-catalog-head">' +
    foodImage(family.icon) +
    '<div><h3>' +
    esc(familyTitle(family)) +
    '</h3><p>' +
    esc(family.description) +
    '</p></div></div>' +
    sections +
    pointNote(family) +
    '</section>'
  );
}
function readServingPlans() {
  // Pick up changes to other shells made in another tab. Keep the in-memory copy if storage is blocked.
  try {
    const raw = localStorage.getItem(SERVING_PLANS_KEY);
    if (raw !== lastStoredPlans) {
      const stored = JSON.parse(raw || '{}');
      servingPlans = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
      lastStoredPlans = raw;
    }
  } catch {}
  return servingPlans;
}
function planForSelection(family) {
  const key = [state.model, state.field, state.branch].join('/');
  const stored = readServingPlans()[key];
  const ids = Array.isArray(stored?.ids) ? stored.ids.slice(0, FOOD_GOAL) : [];
  // Store only ingredient IDs. Names and point values always come from the current guide.
  const items = ids.map((id) => family.items.find((item) => item.id === id)).filter(Boolean);
  return { key, items, alternate: Boolean(family.otherSource && stored?.alternate === true) };
}
function saveServingPlan(plan) {
  const plans = readServingPlans();
  if (plan.items.length || plan.alternate) {
    plans[plan.key] = { ids: plan.items.map((item) => item.id), alternate: plan.alternate };
  } else {
    delete plans[plan.key];
  }
  try {
    const raw = Object.keys(plans).length ? JSON.stringify(plans) : null;
    if (raw) localStorage.setItem(SERVING_PLANS_KEY, raw);
    else localStorage.removeItem(SERVING_PLANS_KEY);
    lastStoredPlans = raw;
  } catch {}
}
function planValues(items, alternate = false) {
  const total = items.reduce((value, item) => value + servingPoints(item, alternate), 0);
  return { total, display: Math.min(FOOD_GOAL, total), complete: total >= FOOD_GOAL };
}
function portionProgress(score, family) {
  const cell = familyTitle(family);
  if (!score.complete) return score.total + ' of ' + FOOD_GOAL + ' points toward one ' + cell + '.';
  const result = 'One ' + cell + ' complete.';
  return score.total > FOOD_GOAL ? result + ' ' + score.total + ' points in this plan.' : result;
}
function portionMeter(family, plan, alternate, score) {
  let remaining = FOOD_GOAL;
  const groups = [];
  for (const item of plan) {
    const used = Math.min(remaining, servingPoints(item, alternate));
    if (!used) break;
    groups.push(
      '<span class="serving-group" style="grid-column:span ' + used + '">' +
      foodImage(item.id) + '<span class="serving-pips">' + '<i></i>'.repeat(used) + '</span></span>',
    );
    remaining -= used;
  }
  const emptySlot = '<span class="serving-group empty"><span class="serving-pips"><i></i></span></span>';
  return (
    '<div class="serving-meter' + (score.complete ? ' complete' : '') + '" role="progressbar" aria-label="Progress toward one food cell" ' +
    'aria-valuemin="0" aria-valuemax="' + FOOD_GOAL + '" aria-valuenow="' + score.display + '" aria-valuetext="' +
    esc(portionProgress(score, family)) + '"><span class="serving-track" aria-hidden="true">' +
    groups.join('') + emptySlot.repeat(remaining) + '</span>' + ic('arrow', 'serving-arrow') +
    '<span class="serving-target" aria-hidden="true">' + foodImage(family.icon) +
    (score.complete ? ic('check', 'serving-check') : '') + '</span></div>'
  );
}
function portionPlanner(family) {
  const { items: plan, alternate } = planForSelection(family),
    score = planValues(plan, alternate);
  const readings = family.otherSource
    ? '<div class="planner-readings"><span>Points to use</span><div role="group" aria-label="Point source">' +
      packed('food-reading', 'id', 'chart', 'Illustrated chart', 'choice' + (!alternate ? ' active' : ''), selected(!alternate)) +
      packed('food-reading', 'id', 'other', esc(family.otherLabel), 'choice' + (alternate ? ' active' : ''), selected(alternate)) +
      '</div></div>'
    : '';
  const log = new Map();
  for (const item of plan) log.set(item, (log.get(item) || 0) + 1);
  const portions = [...log]
    .map(([item, count]) => '<span>' + esc(item.name) + ' × ' + count + '</span>')
    .join('<span aria-hidden="true"> · </span>');
  const buttons = family.items
    .map((item) => {
      const pts = servingPoints(item, alternate);
      return packed(
        'food-add',
        'id',
        item.id,
        foodImage(item.id) + '<span>' + esc(item.name) + '</span><b>+' + pts + '</b>',
        'portion-button',
        'aria-label="Add one serving of ' +
          esc(item.name) +
          ', ' +
          pts +
          (pts === 1 ? ' point' : ' points') +
          '"' +
          (score.complete ? ' disabled' : ''),
      );
    })
    .join('');
  const remaining = FOOD_GOAL - score.display;
  return (
    '<div class="planner-title"><h3>Plan one cell</h3><strong>' +
    score.display +
    ' / ' +
    FOOD_GOAL +
    ' pts</strong></div>' +
    readings +
    portionMeter(family, plan, alternate, score) +
    '<p class="planner-hint">' +
    (score.complete
      ? esc(portionProgress(score, family))
      : plan.length
        ? remaining + ' more ' + (remaining === 1 ? 'point' : 'points') + ' for one cell.'
        : 'Tap a food to add one serving.') +
    '</p><div class="portion-buttons">' +
    buttons +
    '</div>' +
    (plan.length ? '<p class="portion-log">' + portions + '</p>' : '') +
    '<div class="planner-actions">' +
    action('food-undo', 'Undo last', 'text-link', !plan.length ? 'disabled' : '') +
    action('food-reset', 'Start over', 'text-link', !plan.length ? 'disabled' : '') +
    '</div>'
  );
}
function changeServing(kind, id, button) {
  const family = familyAt(state.field, state.branch);
  if (!family || state.view !== 'foods') return;
  const plan = planForSelection(family);
  const wasComplete = planValues(plan.items, plan.alternate).complete;
  if (kind === 'food-reading') {
    if (!family.otherSource) return;
    plan.alternate = id === 'other';
  } else if (kind === 'food-add') {
    const item = family.items.find((row) => row.id === Number(id));
    if (!item || wasComplete) return;
    plan.items.push(item);
  } else if (kind === 'food-reset') plan.items.length = 0;
  else plan.items.pop();
  saveServingPlan(plan);
  const score = planValues(plan.items, plan.alternate);
  const panel = document.getElementById('food-planner');
  if (panel) {
    panel.innerHTML = portionPlanner(family);
    if (!wasComplete && score.complete) panel.querySelector('.serving-target').classList.add('cell-earned');
    const old = button && panel.querySelector('[data-action="' + kind + '"]' + (id ? '[data-id="' + id + '"]' : ''));
    const focus =
      old && !old.disabled
        ? old
        : panel.querySelector('[data-action="food-undo"]:not([disabled]),[data-action="food-add"]:not([disabled])');
    if (focus) focus.focus({ preventScroll: true });
  }
  broadcast(portionProgress(score, family));
}
function neutralDiet(fid, b) {
  const counts = FOOD_CELLS[fid].map((family, index) => {
    const number = index < 2 ? 1 : 0;
    return '<div><dt>' + foodImage(family.icon) + esc(family.cell) + '</dt><dd>' + number +
      (number === 1 ? ' cell' : ' cells') + '</dd></div>';
  }).join('');
  return (
    '<div class="neutral-diet"><div class="neutral-title">' +
    nimg(b.id) +
    '<div><h3>' +
    esc(nm(b.id)) +
    '</h3><p>No dominant food cell</p></div></div><div class="neutral-options"><section><h4>' +
    (fid === 'tama' ? '' : defaultFoodImage(fid)) +
    esc(defaultSource(fid)) +
    ' <span class="food-points">+0 pts</span></h4><p>Use the free default meal for the whole Kid stage. With zero completed food cells, this Young is the default.</p></section>' +
    '<section><h4>Tie for the lead</h4><p>Example at the end of Kid</p><dl class="neutral-counts">' +
    counts + '</dl></section></div></div>'
  );
}
function foodSources(fid) {
  return (
    '<details class="food-note food-references"><summary>Food sources &amp; icon credits</summary><div class="source-links">' +
    sourceLink(chartImageUrl(fid), 'Illustrated ' + HABITATS[fid].short + ' chart') +
    sourceLink(SOURCES.pointTable[2], 'Food points & locations') +
    sourceLink(SOURCES.cooking[2], 'Cooking recipes') +
    sourceLink(SOURCES.foodArt[2], 'English item sprites') +
    (isPlanet(fid) ? sourceLink(ATLAS.neonSources['neon-firmware'], 'Neon firmware chart') : '') +
    (fid === 'forest' ? sourceLink(SOURCES.forestReport[2], 'Forest feeding test') : '') +
    '</div></details>'
  );
}
function foods() {
  const m = modelsById[state.model],
    fid = state.field,
    f = ATLAS.fields[fid],
    b = f.branches[state.branch],
    family = familyAt(fid, state.branch);
  const example = family
    ? '<div class="food-example"><h4>' +
      (family.otherSource ? '5 points on the illustrated chart' : 'One way to reach 5 points') +
      '</h4>' +
      exampleFormula(family) +
      (family.fivePointTip ? '<p class="point-tip">' + esc(family.fivePointTip) + '</p>' : '') +
      '</div>'
    : '';
  const main = family
    ? '<div class="food-columns">' +
      catalog(family) +
      '<div class="food-plan-column">' +
      example +
      '<section id="food-planner" class="food-planner">' +
      portionPlanner(family) +
      '</section></div></div>'
    : neutralDiet(fid, b);
  const results =
    '<div class="step-head food-results-head"><h3>Adults from ' +
    esc(nm(b.id)) +
    '</h3>' +
    action('care', 'Care thresholds', 'text-link') +
    '</div>' +
    careLegend() +
    '<div class="adults">' +
    b.adults.map((id, i) => adultCard(id, i, b)).join('') +
    '</div>' +
    disputeNote(b);
  return (
    intro(
      'Feeding guide',
      'Food cells',
      'Pick an adult. See what to feed.',
      'food',
    ) +
    foodGuideTabs() +
    modelCards() +
    '<section class="chart-panel food-panel" id="food-guide"><div class="chart-head"><div><div class="overline">' +
    esc(m.name) +
    '</div><h2>' +
    esc(labelField(fid)) +
    ' food cells</h2></div>' +
    fieldTabs(m) +
    '</div><div class="food-toolbar">' +
    foodTargetControl(f) +
    facts(
      [
        ['food', '<b>5 points</b> of one type = 1 cell'],
        ['trophy', 'Most cells when Kid ends picks the Young'],
      ],
      'chips',
    ) +
    '</div><div class="chart-body">' +
    branchChoices(fid, true) +
    targetRoute(f, b) +
    main +
    results +
    foodSources(fid) +
    '</div></section>'
  );
}
