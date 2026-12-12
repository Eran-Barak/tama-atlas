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
  return routeModel({ field: fid, lockedModel: locked }, routeScope());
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
    '<strong class="meal-total"><span aria-hidden="true">=</span>' +
    foodImage(family.icon, 'meal-cell-icon') +
    '<span>5 pts · 1 cell</span></strong></div></div>' +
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
// Special snacks in the Lab shop, for the sheet the Food page opens. Prices are the device's (GMMan's item list).
// Happy and effects: the Paradise Complete Guide's snack list (Japanese). The level each shell's Lab shop starts
// selling it: Paradise Tools' Special Snacks and Planet Level Unlocks, as base (Pink, Blue, Purple), Jade and late
// (Orange, White); null where that shell does not sell it. Where the two fan sources describe an effect differently,
// the line says so. The swatch colours are the guide's own, close to each juice's colour.
// [name, price, Happy, icon or 'swatch:' CSS colour, effect, base, jade, late]
const SPECIAL_SNACKS = [
  ['Be Vivid Juice', 3000, 1, 'swatch:linear-gradient(135deg,#ff4f6d,#ffb321,#3fbf5f,#3d7bff,#b45cff)', 'Turns the Tama a random vivid colour.', 6, 6, 3],
  ['Be Pastel Juice', 3000, 1, 'swatch:linear-gradient(135deg,#ffc1d9,#fff1a8,#c4f2cf,#bfe0ff,#e3cbff)', 'Turns the Tama a random pastel colour.', 6, 6, 3],
  ['Love-Love Ice Cream', 3000, 5, 'heart', 'Breeding succeeds more easily. Paradise Tools says it always succeeds, except for a predator and its prey.', 6, 6, 3],
  ['Random Jelly', 3000, 5, 'dice', 'A random effect. Paradise Tools names the same three as Random Boba.', 6, null, null],
  ['Random Boba', 3000, 5, 'dice', 'The effect of Happy Pancakes, Love-Love Ice Cream or Cheerful Popcorn.', null, 6, 3],
  ['Cheerful Popcorn', 3000, 5, 'check', 'A vitamin that keeps away the next illness after a care mistake.', 7, 7, 4],
  ['Happy Pancakes', 3000, 20, 'sun', 'Fills Happy, a Happy state. Paradise Tools adds that Happy drops more slowly for a while.', 7, 7, 4],
  ['Be Red Juice', 5000, 1, 'swatch:#f0564a', 'Turns the Tama red.', 8, 8, 5],
  ['Be Blue Juice', 5000, 1, 'swatch:#3a6fe0', 'Turns the Tama blue.', 8, 8, 5],
  ['Be Green Juice', 5000, 1, 'swatch:#3dbe5b', 'Turns the Tama green.', 8, null, null],
  ['Be Dark Green Juice', 5000, 1, 'swatch:#1f8a44', 'Turns the Tama green.', null, 8, 5],
  ['Large Soft Serve', 3000, 5, 'cone', 'Lots of poop. Paradise Tools: one large poop, worth extra biofuel.', 8, 8, 5],
  ['Sleepy Herbal Tea', 3000, 20, 'moon', 'The Tama takes a nap.', 8, 8, 5],
  ['Sunsun Orange', 3000, 1, 'swatch:#ff9a3c', 'Turns the Tama orange.', null, null, 5],
  ['White Slushy', 3000, 1, 'swatch:#f4f8ff', 'Turns the Tama white.', null, null, 5],
  ['Be Pink Juice', 5000, 1, 'swatch:#ffb1dc', 'Turns the Tama pastel pink.', 9, 9, 6],
  ['Be Sky Blue Juice', 5000, 1, 'swatch:#a9e4ff', 'Turns the Tama pastel blue.', 9, 9, 6],
  ['Be Purple Juice', 5000, 1, 'swatch:#c8a9ff', 'Turns the Tama pastel purple.', 9, 9, 6],
  ['Dancing Cotton Candy', 3000, 5, 'sound', 'The Tama may dance.', 9, 9, 6],
  ['Sparkling Drink', 3000, 5, 'sparkle', 'The Tama may sparkle for a while.', 9, 9, 6],
];
const SNACK_SHELLS = [
  ['base', 'Pink, Blue, Purple'],
  ['jade', 'Jade'],
  ['late', 'Orange, White'],
];
// A snack's mark: a colour swatch for a colour drink, otherwise an icon from the site's set.
const snackMark = (look) =>
  look.startsWith('swatch:')
    ? '<span class="snack-mark snack-swatch" style="background:' + esc(look.slice(7)) + '"></span>'
    : '<span class="snack-mark">' + ic(look) + '</span>';
function showSnacks() {
  const m = modelsById[state.model],
    book = m ? bookForModel(m.id) : 'base';
  const mark = snackMark;
  const levels = (row) =>
    '<span class="snack-levels">' +
    SNACK_SHELLS.map(([key, label], i) => {
      const lv = row[5 + i];
      const cls = [key === book ? 'current' : '', lv == null ? 'none' : ''].filter(Boolean).join(' ');
      return '<span' + (cls ? ' class="' + cls + '"' : '') + '>' + label + ' <b>' + (lv == null ? 'not sold' : 'Lv. ' + lv) + '</b></span>';
    }).join('') +
    '</span>';
  const rows = SPECIAL_SNACKS.map(
    (row) =>
      '<li>' + mark(row[3]) + '<div><b>' + esc(row[0]) + '</b><span class="snack-meta">' + row[1].toLocaleString('en-US') + ' G · +' + row[2] +
      ' Happy</span><p>' + esc(row[4]) + '</p>' + levels(row) + '</div></li>',
  ).join('');
  const neon =
    book === 'neon'
      ? '<p class="sheet-p"><b>On Neon Planets</b> no source gives the level of each snack yet. The Japanese guide lists Random Boba, Sunsun Orange, White Slushy and the Golden Peach on Neon too, with Be Green Juice and Random Jelly by item exchange, and adds アンドロメダわたあめ (Andromeda cotton candy, 3,000 G, +5 Happy), which turns the Tama blue-violet.</p>'
      : '<p class="sheet-p">On Neon Planets no source gives the level of each snack yet.</p>';
  showSheet(
    'Special snacks',
    (book === 'neon'
      ? neon + '<p class="sheet-p">The shop levels below cover the other six shells. Prices for exchange items are their shop prices on earlier shells.</p>'
      : '<p class="sheet-p">Sold in the Lab shop once your planet reaches the level shown. The Jelly Stick is free and always there (+1 Happy). Snacks from shop codes are not listed.' +
        (m ? ' Your shell, ' + esc(m.name) + ', is highlighted.' : '') + '</p>') +
      '<ul class="snack-list">' + rows + '</ul>' +
      '<p class="sheet-p"><b>Golden Peach</b> is not sold: a great Egg Hunt can give one on Orange Tropics and White Glacier. It takes away one care mistake, and the sources disagree about its Happy. ' +
      action('care', 'Care thresholds', 'text-link') + '</p>' +
      (book === 'neon' ? '' : neon) +
      refs('gmItems', 'snackList', 'snackTools'),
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
    action('snacks', 'Special snacks', 'text-link') +
    '</div><div class="chart-body">' +
    branchChoices(fid, true) +
    targetRoute(f, b) +
    main +
    results +
    foodSources(fid) +
    '</div></section>'
  );
}
