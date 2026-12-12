'use strict';

const guide = document.getElementById('guide');
const sheet = document.getElementById('sheet');
const sheetBody = document.getElementById('sheet-content');
const notice = document.getElementById('notice');
const modelsById = Object.fromEntries(MODELS.map((model) => [model.id, model]));
const habitatIds = Object.keys(HABITATS);
const allIds = Object.keys(ATLAS.names);
const genesById = Object.fromEntries(ATLAS.genes.map((g) => [g.id, g]));
const secretsById = Object.fromEntries(ATLAS.specials.map((s) => [s.id, s]));
const groups = new Map(allIds.map((id) => [id, []]));
const PAGE_SIZE = 12;
const state = {
  view: 'growth',
  model: 'pink',
  field: 'land',
  branch: 0,
  foodTarget: '',
  layout: 'guided',
  left: 'pink',
  right: 'neon',
  differences: true,
  compareLayout: 'pair',
  sourceQuery: '',
  sourceMethod: 'all',
  sourceAll: false,
  sourcePlan: '',
  query: '',
  indexModel: 'all',
  indexStage: 'all',
  indexField: 'all',
  savedOnly: false,
  raisedFilter: 'all',
  page: 0,
  detail: null,
  detailRoute: 0,
  searchScope: 'pink',
  searchQuery: '',
};
let returnFocus = null;
let sheetHistory = [];
// True while a character sheet with its own same-address history entry is open (see openDetail).
let sheetDetailOpen = false;
const careCounts = { mistakes: 0, hunger: 0, happy: 0 };
let saved = new Set();
try {
  const preferred = localStorage.getItem('paradise-preferred-model');
  if (Object.hasOwn(modelsById, preferred)) {
    state.model = preferred;
    state.field = modelsById[preferred].start;
  }
  const stored = JSON.parse(localStorage.getItem('paradise-field-guide-favorites-v1') || '[]');
  if (Array.isArray(stored)) saved = new Set(stored.filter((id) => ATLAS.names[id]));
} catch {}
const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const needsNote = (id) => {
  const [h, p] = NEEDS[id];
  const lab = (v) => (v <= 40 ? 'fast' : v >= 80 ? 'slow' : 'medium');
  return (
    '<h3>Attention needs</h3><div class="needs"><div><b>' +
    h +
    ' min</b><span>per Hunger heart · ' +
    lab(h) +
    '</span></div><div><b>' +
    p +
    ' min</b><span>per Happy heart · ' +
    lab(p) +
    '</span></div></div><p class="muted">Community-reported, not from Bandai. Lower means more check-ins.' +
    (NEEDS_DIFF[id]
      ? ' These are TamaVault’s figures. The Paradise Complete Guide lists ' + NEEDS_DIFF[id][0] + ' and ' + NEEDS_DIFF[id][1] + ' minutes.'
      : '') +
    '</p>' +
    (NEEDS_JP[id] ? refs('jpNeeds') : NEEDS_DIFF[id] ? refs('vaultDb', 'jpNeeds') : refs('vaultDb'))
  );
};
const nm = (id) => ATLAS.names[id].name;
// Long names break before the "tchi" ending (Babymaru-tchi) instead of at an arbitrary letter.
const softName = (id) =>
  esc(nm(id))
    .split(' ')
    .map((w) => (w.length >= 10 ? w.replace(/(t?chi)$/, '&shy;$1') : w))
    .join(' ');
const chartAlias = (id) => (CHARACTER_ALIASES[id] ? '<small class="chart-alias">Chart · ' + esc(CHARACTER_ALIASES[id]) + '</small>' : '');
const nameWithAlias = (id) => nm(id) + (CHARACTER_ALIASES[id] ? ' / ' + CHARACTER_ALIASES[id] : '');
// A colour set from script also needs its dark-mode twin (same maths as tools/build-dark.mjs).
const darkTone = (hex) => {
  const lim = (v) => Math.min(1, Math.max(0, v)),
    [x, y, z] = [1, 3, 5].map((i) => 1 - parseInt(hex.slice(i, i + 2), 16) / 255);
  return (
    '#' +
    [-0.574 * x + 1.43 * y + 0.144 * z, 0.426 * x + 0.43 * y + 0.144 * z, 0.426 * x + 1.43 * y - 0.856 * z]
      .map((v) =>
        Math.round(lim((lim(lim(v) * 0.93) - 0.5) * 0.96 + 0.5) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
const toneVars = (name, hex) => '--' + name + ':' + hex + ';--' + name + '-dark:' + darkTone(hex);
// An icon from the sprite in index.html, for example ic('clock').
const ic = (name, cls = '') =>
  '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true" focusable="false"><use href="#i-' + name + '" xlink:href="#i-' + name + '"></use></svg>';
// Short icon-led facts in place of a paragraph: facts([['swap', 'Playdate with <b>2 other colors</b>'], …])
const facts = (items, cls = '') =>
  '<ul class="facts' + (cls ? ' ' + cls : '') + '">' + items.map(([icon, html]) => '<li>' + ic(icon) + '<span>' + html + '</span></li>').join('') + '</ul>';
// The longer explanation, one tap away.
const more = (label, html, cls = '') =>
  '<details class="more' + (cls ? ' ' + cls : '') + '"><summary>' + ic('info') + '<span>' + label + '</span></summary><div class="more-body">' + html + '</div></details>';
const nimg = (id, cls = '') => '<img class="' + cls + '" src="' + esc(ATLAS.names[id].img) + '" alt="" loading="lazy" decoding="async">';
const modelImage = (m) => '<img src="art/models/' + m.image + '.webp" alt="" loading="lazy" decoding="async">';
const titleField = (fid) => HABITATS[fid].name + (isPlanet(fid) ? '' : ' field');
const isPlanet = (fid) => ['cosmic', 'newtama', 'tama'].includes(fid);
const labelField = (fid) => HABITATS[fid].name;
const available = (fid) => MODELS.filter((m) => m.fields.includes(fid));
const packed = (a, k, v, label, classes = '', extra = '') =>
  '<button type="button" class="' +
  classes +
  '" data-action="' +
  a +
  '" data-' +
  k +
  '="' +
  esc(v) +
  '" ' +
  extra +
  '>' +
  label +
  '</button>';
// Buttons get an icon by what they do, so every "Quick answers" or "Share" looks the same everywhere.
const ACTION_ICONS = {
  care: 'info',
  snacks: 'cone',
  'show-route': 'growth',
  'copy-route': 'share',
  predict: 'target',
  'my-track': 'target',
  'my-pick-goal': 'target',
  'my-surprise': 'dice',
  'my-start': 'egg',
  'my-new': 'egg',
  'my-call-start': 'clock',
  'my-answers': 'help',
  'model-sources': 'book',
  'model-info': 'info',
  'coverage-note': 'info',
  'jr-missions': 'list',
  'jr-levels': 'chart',
  'gene-list': 'sparkle',
  'fun-stickers': 'cards',
  editions: 'gift',
  'compare-this': 'compare',
  'arc-you-share': 'share',
  'arc-share': 'share',
  'card-share': 'share',
  'arc-fact': 'bulb',
  'play-now': 'clock',
};
const action = (a, label, classes = '', extra = '') =>
  '<button type="button" class="' +
  classes +
  '" data-action="' +
  a +
  '" ' +
  extra +
  '>' +
  (ACTION_ICONS[a] && label[0] !== '<' ? ic(ACTION_ICONS[a]) + ' ' : '') +
  label +
  '</button>';
const selected = (on) => ' aria-pressed="' + Boolean(on) + '"';
const slugView = {
  fun: 'Fun Zone',
  tama: 'My Tama',
  card: 'My Tama Card',
  play: 'Play & Care',
  growth: 'Growth Charts',
  foods: 'Food Cells',
  'find-food': 'Find Food',
  compare: 'Compare Models',
  characters: 'Characters',
  codes: 'Codes',
  search: 'Search the Guide',
};
const sourceLink = (url, label) => '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
const refs = (...keys) =>
  '<div class="source-links">' +
  keys
    .map((key) => {
      if (SOURCES[key]) return sourceLink(SOURCES[key][2], SOURCES[key][0]);
      console.error('Unknown source: ' + key);
      return '';
    })
    .join('') +
  '</div>';
const choice = (value, label, active) =>
  '<option value="' + esc(value) + '"' + (active ? ' selected' : '') + '>' + esc(label) + '</option>';
function broadcast(message) {
  notice.textContent = '';
  requestAnimationFrame(() => {
    notice.textContent = message;
  });
}
function attrModelOptions(id) {
  return MODELS.map((m) => choice(m.id, m.name, m.id === id)).join('');
}
function addRoute(id, kind, field = null, branch = null, tier = null, lockedModel = null) {
  groups.get(id).push({ kind, field, branch, tier, lockedModel });
}
addRoute(ATLAS.baby, 'Baby');
addRoute(ATLAS.bb, 'Alternate');
Object.entries(ATLAS.fields).forEach(([fid, f]) => {
  addRoute(f.kid, 'Kid', fid);
  f.branches.forEach((b, i) => {
    addRoute(b.id, 'Young', fid, i);
    b.adults.forEach((id, t) => addRoute(id, 'Adult', fid, i, t));
  });
});
ATLAS.specials.forEach((s) => addRoute(s.id, 'Secret', s.field, null, null, MODELS.find((m) => m.name === s.model).id));
ATLAS.genes.forEach((g) =>
  addRoute(
    g.id,
    'Gene',
    g.field,
    ATLAS.fields[g.field].branches.findIndex((b) => b.id === g.branch),
    null,
    'neon',
  ),
);
function compatible(r, mid) {
  return !mid || mid === 'all' || (r.lockedModel ? r.lockedModel === mid : !r.field || modelsById[mid].fields.includes(r.field));
}
function routeModel(route, scope) {
  const preferred = Object.hasOwn(modelsById, scope) ? scope : history.state?.searchModel || state.model;
  return route.lockedModel || (compatible(route, preferred) ? preferred : available(route.field)[0].id);
}
function characterAddress(id, route, scope) {
  return '#characters/' + routeModel(route, scope) + '/' + id + (route.field ? '/' + route.field : '');
}
function routeMatches(r, mid, fid, kind) {
  return compatible(r, mid) && (fid === 'all' || r.field === fid || !r.field) && (kind === 'all' || r.kind === kind);
}
function routeScope() {
  const origin = sheet.open && sheetHistory.findLast((entry) => entry.modelScope);
  if (origin) return origin.modelScope;
  if (atCharacterSheet() && history.state?.fromGuideSearch) return history.state.fromGuideSearch;
  if (state.view === 'characters') return state.indexModel;
  if (state.view === 'search') return state.searchScope;
  if (state.view === 'codes') return codesState.model;
  if (state.view === 'compare') return 'all';
  if (state.view === 'tama' && run) return run.model;
  return state.model;
}
function routeButtons(routes, scope, showOthers) {
  const buttons = [];
  for (const [i, r] of routes.entries()) {
    const onModel = compatible(r, scope);
    if (showOthers === onModel) continue;
    const allowed = r.lockedModel ? [modelsById[r.lockedModel]] : r.field ? available(r.field) : MODELS;
    let label = r.field ? titleField(r.field) : r.kind;
    if (r.kind === 'Gene' || r.kind === 'Secret') label += ' · ' + r.kind;
    if (allowed.length === 1) label += ' · ' + allowed[0].name;
    buttons.push(
      packed(
        'detail-route',
        'index',
        i,
        esc(label),
        'choice' + (i === state.detailRoute ? ' active' : ''),
        selected(i === state.detailRoute),
      ),
    );
  }
  if (!buttons.length) return '';
  const tabs = '<div class="route-tabs">' + buttons.join('') + '</div>';
  if (showOthers)
    return (
      '<details class="fold route-reference"' +
      (compatible(routes[state.detailRoute], scope) ? '' : ' open') +
      '><summary>Routes on other models (' +
      buttons.length +
      ')</summary>' +
      tabs +
      '</details>'
    );
  if (buttons.length === 1 && compatible(routes[state.detailRoute], scope)) return '';
  return (
    '<div class="field-label">' +
    (scope === 'all' ? 'Choose a raising route' : 'Routes on ' + esc(modelsById[scope].name)) +
    '</div>' +
    tabs
  );
}
function cardAttr(id, field, branch, tier) {
  return (
    'data-action="detail" data-id="' +
    esc(id) +
    '"' +
    (field ? ' data-field="' + field + '"' : '') +
    (branch == null ? '' : ' data-br="' + branch + '"') +
    (tier == null ? '' : ' data-tier="' + tier + '"')
  );
}
function imgButton(id, field, branch, tier, html, cls = '') {
  return '<button type="button" class="' + cls + '" ' + cardAttr(id, field, branch, tier) + '>' + html + '</button>';
}
const FEATURED = {
  pink: ['meowtchi', 'mametchi', 'kuchipatchi'],
  blue: ['axolopatchi', 'irukatchi', 'kuraratchi'],
  purple: ['horhotchi', 'peacotchi', 'kuchipatchi'],
  jade: ['kanokotchi', 'lessapantchi', 'kuchipatchi'],
  orange: ['tropical-meowtchi', 'tropical-mametchi', 'lessapantchi'],
  white: ['lemmingtchi', 'okojotchi', 'icy-irukatchi'],
  neon: ['memetchi', 'cosmitchi', 'irukatchi'],
};
function renderHero() {
  const positions = ['hero-left', 'hero-center', 'hero-right'];
  const featured = FEATURED[state.model]
    .map((id, i) => {
      const r = groups.get(id).find((x) => compatible(x, state.model));
      return (
        '<button type="button" class="featured ' +
        positions[i] +
        '" ' +
        cardAttr(id, r.field, r.branch, r.tier) +
        ' aria-label="Open ' +
        esc(nm(id)) +
        ' raising route" title="' +
        esc(nm(id)) +
        '"><img alt="" src="art/hero/' +
        id +
        '.webp"></button>'
      );
    })
    .join('');
  const search =
    '<form class="hero-search" data-guide-search role="search"><label class="sr-only" for="hero-query">Character, food or game on ' +
    esc(modelsById[state.model].name) +
    '</label><span class="nav-symbol search-symbol" aria-hidden="true"></span><input type="search" id="hero-query" placeholder="Name, food or game" autocomplete="off"><button type="submit">Search</button></form>';
  return (
    '<section class="hero lit" aria-label="Tamagotchi Paradise field guide"><div class="hero-text"><div class="eyebrow">Tamagotchi Paradise</div><h1>Paradise field guide</h1><p>Feed it right. Raise the Tama you want.</p>' +
    search +
    '</div><div class="hero-art" aria-label="Featured characters for ' +
    modelsById[state.model].name +
    '"><i class="orbit"></i><i class="orbit o2"></i><i class="orbit o3"></i><i class="sun"></i><span aria-hidden="true" class="star st1">✦</span><span aria-hidden="true" class="star st2">✦</span><span aria-hidden="true" class="star st3">✧</span><span aria-hidden="true" class="star st4">✦</span>' +
    featured +
    '</div></section>'
  );
}
function modelCards() {
  const current = modelsById[state.model];
  const mobile = action(
    'models',
    modelImage(current) + '<span><small>Your model</small><strong>' + esc(current.name) + '</strong></span><b>' + ic('swap') + ' Change</b>',
    'compact-model',
    'aria-label="Change model, currently ' + esc(current.name) + '"',
  );
  return (
    '<div class="section model-section"><div class="heading-row"><h2>Your model</h2></div><div class="models" aria-label="Models">' +
    MODELS.map((m) =>
      packed(
        'model',
        'id',
        m.id,
        modelImage(m) + '<span>' + m.name + '</span>',
        'model-card' + (m.id === state.model ? ' selected' : ''),
        selected(m.id === state.model),
      ),
    ).join('') +
    '</div>' +
    mobile +
    '</div>'
  );
}
// One tiny sheet uses the same nine original landscapes as the simulators.
const habitatPreview = (fid) => '<span aria-hidden="true" class="habitat-preview lit hp-' + fid + '"></span>';

function fieldTabs(m) {
  return (
    '<div class="habitat-line"><span class="field-label">' +
    (m.id === 'neon' ? 'Planet' : 'Field') +
    '</span><div class="field-tabs" aria-label="Available environments">' +
    m.fields
      .map((fid) =>
        packed(
          'field',
          'id',
          fid,
          habitatPreview(fid) + '<span>' + esc(HABITATS[fid].short) + '</span>',
          'field-tab' + (fid === state.field ? ' active' : ''),
          selected(fid === state.field),
        ),
      )
      .join('') +
    '</div></div>'
  );
}
function fieldCellName(fid) {
  return (PLANET_CELL_NAMES[fid] || labelField(fid)) + ' Cell';
}
function fieldCellImage(fid) {
  return '<img class="field-cell" src="art/field-cells/' + fid + '.png" alt="" width="40" height="40">';
}
function fieldCellGroup(fid) {
  return '<span class="field-cell-group" aria-hidden="true">' + fieldCellImage(fid).repeat(4) + '</span>';
}
function fieldStart(fid) {
  const kid = ATLAS.fields[fid].kid;
  const shells = available(fid).map((m) =>
    m.id === state.model
      ? '<b>' + esc(m.name) + '</b>'
      : '<a href="#growth/' + m.id + '/' + fid + '/' + state.branch + '/' + state.layout + '">' + esc(m.name) + '</a>',
  );
  return (
    '<section class="field-start" aria-label="Baby to Kid">' +
    fieldCellGroup(fid) +
    '<div><h3>Babymarutchi to ' +
    esc(nm(kid)) +
    '</h3>' +
    '<p>Earn one <b>' +
    esc(fieldCellName(fid)) +
    '</b> every 15 minutes awake here. Four matching cells bring up the Kid evolution.</p>' +
    '<p class="field-models">Available on ' +
    shells.join(' · ') +
    '</p></div></section>'
  );
}
// The illustrated charts are Neo_Mametchi's work, published with credit by Fuzzy N Chic. The guide shows the same facts
// in its own pages and links to the charts there instead of keeping copies of them.
const chartLink = (key, label, cls = 'reference-button') =>
  '<a class="' + cls + '" href="' + esc(chartImageUrl(key)) + '" target="_blank" rel="noopener noreferrer">' + ic('image') + ' ' + esc(label) + '</a>';
function chartLinks(fid) {
  const overview = OVERVIEW_CHARTS[state.model];
  return (
    '<div class="chart-links">' +
    chartLink(fid, 'Neo_Mametchi’s ' + labelField(fid) + ' chart') +
    (overview ? chartLink(overview, (overview === 'jade' ? 'Jade Forest' : 'Model') + ' overview') : '') +
    '</div>'
  );
}
function stageLane(f, b) {
  return (
    '<div class="cycle" aria-label="Growth stages"><span class="cycle-label">Growth stages</span>' +
    action('egg', '<i class="egg lit" aria-hidden="true"></i>Egg', 'stage') +
    '<span class="separator"></span>' +
    imgButton(ATLAS.baby, null, null, null, nimg(ATLAS.baby) + 'Baby', 'stage') +
    '<span class="separator"></span>' +
    imgButton(f.kid, state.field, null, null, nimg(f.kid) + 'Kid', 'stage') +
    '<span class="separator"></span>' +
    imgButton(b.id, state.field, state.branch, null, nimg(b.id) + 'Young', 'stage') +
    '<span class="separator"></span>' +
    action('care', nimg(b.adults[0]) + 'Adult', 'stage') +
    '</div>'
  );
}
function switchView() {
  return (
    '<div class="view-switch" aria-label="Growth chart view">' +
    packed('layout', 'id', 'guided', 'One branch', state.layout === 'guided' ? 'active' : '', selected(state.layout === 'guided')) +
    packed('layout', 'id', 'full', 'Full chart', state.layout === 'full' ? 'active' : '', selected(state.layout === 'full')) +
    '</div>'
  );
}
function disputed(b, t) {
  return (b.disputed || []).includes(t);
}
function disputeNote(b) {
  return b.note
    ? '<div class="note"><strong>Sources disagree on two outcomes.</strong> ' +
        esc(b.note) +
        '<div class="source-links">' +
        sourceLink(chartImageUrl('tama'), 'Illustrated Tamagotchi Planet chart') +
        sourceLink(ATLAS.neonSources['neon-firmware-tama'], 'Firmware-derived chart') +
        sourceLink(ATLAS.neonSources['neon-tamapara-tama'], 'Tamapara Wiki · Tama Young') +
        sourceLink(ATLAS.neonSources['neon-gamerch'], 'Gamerch chart (Japanese)') +
        sourceLink(ATLAS.neonSources['neon-tamayuu'], 'Yuu · Tamagotchi Planet') +
        '</div></div>'
    : '';
}
// A care mark as a picture: CARE_ART's rows (meta.js) as a 16 × 16 SVG, one path per colour, kept sharp at any size.
// It goes in the page itself, so every visitor sees the current drawing, never a saved copy of an older one.
const careArtUrls = {};
function careArtUrl(key) {
  if (careArtUrls[key]) return careArtUrls[key];
  const art = CARE_ART[key],
    paths = {};
  art.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let end = x + 1;
      while (row[end] === row[x]) end++;
      if (row[x] !== '.') paths[row[x]] = (paths[row[x]] || '') + 'M' + x + ' ' + y + 'h' + (end - x) + 'v1h-' + (end - x) + 'z';
      x = end;
    }
  });
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
    Object.entries(paths)
      .map(([ch, d]) => '<path fill="' + art.ink[ch] + '" d="' + d + '"/>')
      .join('') +
    '</svg>';
  return (careArtUrls[key] = 'data:image/svg+xml,' + encodeURIComponent(svg));
}
function careImage(key) {
  return '<img class="care-mark care-mark-' + key + '" src="' + careArtUrl(key) + '" alt="" width="24" height="24" decoding="async">';
}
function careBadges(tier) {
  const spec = TIERS[tier];
  const values = spec.fullRefills
    ? { mistakes: spec.mistakes, hunger: spec.fullRefills, happy: spec.fullRefills }
    : { mistakes: spec.mistakes };
  const marks = Object.entries(values).map(([key, value]) => {
    const label = CARE_MARKS[key].label;
    return (
      '<span class="care-count" title="' +
      label +
      ' · ' +
      value +
      '">' +
      careImage(key) +
      '<span class="sr-only">' +
      label +
      ' </span><b>' +
      value +
      '</b></span>'
    );
  });
  return '<span class="care-counts">' + marks.join('') + '</span>';
}
function careLegend() {
  const items = Object.entries(CARE_MARKS).map(([key, mark]) => '<li>' + careImage(key) + '<span>' + mark.label + '</span></li>');
  return '<ul class="care-legend" aria-label="Care symbol key">' + items.join('') + '</ul>';
}
function adultCard(id, t, b) {
  const tier = TIERS[t];
  const hint = disputed(b, t) ? '<span class="card-hint">Sources differ</span>' : '';
  return imgButton(
    id,
    state.field,
    state.branch,
    t,
    '<span class="portrait">' +
      nimg(id) +
      '</span><span><strong>' +
      softName(id) +
      '</strong>' +
      chartAlias(id) +
      '<span class="tier">' +
      tier.title +
      '</span>' +
      careBadges(t) +
      hint +
      '</span>',
    'adult-card ' + tier.tone,
  );
}
function branchChoices(fid, byFood = false) {
  const f = ATLAS.fields[fid];
  const buttons = chartBranches(fid).map((i) => {
    const young = f.branches[i].id;
    const family = familyAt(fid, i);
    const cell = esc(familyTitle(family));
    const badge = family ? '<span class="branch-cell-badge">' + foodImage(family.icon) + '</span>' : '';
    const labels = byFood
      ? '<strong>' + cell + '</strong><small>' + softName(young) + '</small>'
      : '<strong>' + softName(young) + '</strong><small>' + cell + '</small>';
    return packed(
      'branch',
      'index',
      i,
      '<span class="branch-portrait lit family-' + i + '">' + nimg(young) + badge + '</span><span>' + labels + '</span>',
      'branch' + (i === state.branch ? ' active' : ''),
      selected(i === state.branch),
    );
  });
  return '<div class="branch-selector' + (byFood ? ' food-families' : '') + '" aria-label="' +
    (byFood ? 'Food-cell families' : 'Young branches') + '">' + buttons.join('') + '</div>';
}
function renderBranch(f, b) {
  const fid = state.field,
    ix = state.branch;
  const growthRule =
    ix < 3
      ? 'Lead with the <b>' + esc(familyTitle(familyAt(fid, ix))) + '</b> when Kid ends to get <b>' + esc(nm(b.id)) + '</b>.'
      : 'With zero food cells or a tie for the lead, Kid grows into <b>' + esc(nm(b.id)) + '</b>.';
  return (
    branchChoices(fid) +
    '<div class="branch-route-lead"><p class="route-instruction">' +
    growthRule +
    '</p>' +
    sourceLinkToFinder(fid, 'Find food by source') +
    '</div>' +
    quickMeal(fid, ix) +
    otherFoods(fid, ix) +
    '<div class="step-head"><h3>Adults from ' +
    esc(nm(b.id)) +
    '</h3><div class="small-links">' +
    action('predict', 'Predict my adult', 'text-link') +
    action('care', 'Care thresholds', 'text-link') +
    '</div></div>' +
    careLegend() +
    '<div class="adults">' +
    b.adults.map((id, i) => adultCard(id, i, b)).join('') +
    '</div>' +
    disputeNote(b)
  );
}
function fullChart(f) {
  const fid = state.field;
  const order = chartBranches(fid);
  const columns = order.map((i) => {
    const b = f.branches[i];
    const family = familyAt(fid, i);
    const cell = family ? foodImage(family.icon) : '';
    const content =
      nimg(b.id, 'chart-young') +
      '<strong>' +
      esc(nm(b.id)) +
      '</strong><small>' +
      cell +
      esc(family ? familyTitle(family) : 'Indeterminate') +
      '</small>';
    return (
      '<th scope="col" class="family-' +
      i +
      '">' +
      packed('jump-branch', 'index', i, content, 'chart-branch-button', 'aria-label="Open ' + esc(nm(b.id)) + ' feeding route"') +
      '</th>'
    );
  });
  const rows = TIERS.map((tier, t) => {
    const rowLabel = t === 0 ? '<span class="row-care-name">' + tier.title + '</span>' : '';
    const outcomes = order.map((i) => {
      const b = f.branches[i];
      const id = b.adults[t];
      const label = '<span>' + esc(nm(id)) + chartAlias(id) + (disputed(b, t) ? '<small>Sources differ</small>' : '') + '</span>';
      return '<td class="family-' + i + '">' + imgButton(id, fid, i, t, nimg(id) + label, 'gm-item') + '</td>';
    });
    return '<tr><th scope="row" class="chart-care-row">' + rowLabel + careBadges(t) + '</th>' + outcomes.join('') + '</tr>';
  });
  const table =
    '<div class="chart-table-scroll" role="region" aria-label="Adult outcomes by Young branch and care" tabindex="0"><table class="care-matrix" role="table"><caption class="sr-only">' +
    esc(titleField(fid)) +
    ' growth chart</caption><thead><tr><th scope="col" class="chart-axis">Care during growth</th>' +
    columns.join('') +
    '</tr></thead><tbody>' +
    rows.join('') +
    '</tbody></table></div>';
  return (
    '<p class="chart-reading">Find your Young across the top, then follow its column to the row matching your care.</p>' +
    careLegend() +
    '<p class="swipe-matrix">Swipe across the chart to see every Young branch.</p>' +
    table +
    '<p class="chart-count-note">Mistakes count from Kid. Full refills count as a Young. Zero mistakes but under 5 full refills of either meter is the 0–1 row.</p>' +
    f.branches
      .filter((b) => b.note)
      .map(disputeNote)
      .join('') +
    fieldFoodKey(fid)
  );
}
function specialForModel(m) {
  return ATLAS.specials.find((s) => s.model === m.name);
}
function shellSecretPanel(m, fid) {
  const secret = specialForModel(m);
  if (secret.field !== fid) {
    const exclusive = ATLAS.specials.find((s) => s.field === fid);
    const other = exclusive
      ? ' The ' + esc(nm(exclusive.id)) + ' route pictured for this field requires ' + esc(exclusive.model) + '.'
      : '';
    return (
      '<aside class="shared-secret"><p>' +
      esc(m.name) +
      ' has a Playdate route for <a href="#growth/' +
      m.id +
      '/' +
      secret.field +
      '/0/full">' +
      esc(nm(secret.id)) +
      ' in ' +
      esc(titleField(secret.field)) +
      '</a>.' +
      other +
      '</p></aside>'
    );
  }
  const branches = ATLAS.fields[fid].branches;
  const eligible = chartBranches(fid).filter((i) => secret.branches.includes(branches[i].id));
  const other = branches.find((b) => !secret.branches.includes(b.id));
  const diets = eligible.map((i) => {
    const id = branches[i].id;
    return '<a href="#foods/' + m.id + '/' + fid + '/' + i + '" aria-label="' + esc(nm(id) + ' feeding route') +
      '">' + nimg(id) + '<span>' + softName(id) + '</span></a>';
  }).join('');
  return (
    '<aside class="shell-secret"><div class="secret-heading">' + nimg(secret.id) +
    '<div><span class="field-label">Shell-exclusive adult</span><h3>' +
    imgButton(secret.id, fid, null, null, esc(nm(secret.id)), 'secret-name') +
    '</h3></div></div><div class="secret-family"><p>Raise one of these Young on <b>' + esc(m.name) +
    '</b></p><div class="secret-diets">' + diets + '</div>' +
    facts([
      ['swap', '<b>Playdate</b> with 2 other shell colors while it is a Young'],
      ['alert', 'Not from ' + esc(nm(other.id))],
    ]) +
    '</div></aside>'
  );
}
function growth() {
  const m = modelsById[state.model],
    fid = state.field,
    f = ATLAS.fields[fid],
    b = f.branches[state.branch];
  const head =
    '<div class="chart-head"><div><div class="overline">' +
    esc(m.name) +
    ' · ' +
    (fid === m.start ? 'Starting ' : 'Unlocked ') +
    (isPlanet(fid) ? 'planet' : 'field') +
    '</div><h2>' +
    esc(labelField(fid)) +
    ' growth chart</h2></div>' +
    fieldTabs(m) +
    '</div>';
  const selector =
    '<div class="step-head"><h3>' +
    (state.layout === 'guided' ? 'Choose a Young branch' : 'Young branches and adult outcomes') +
    '</h3>' +
    switchView() +
    '</div>';
  const help =
    fid === 'sky'
      ? '<div class="note">The original English screens swap Flap and Chirp. Follow the food cell and sprite. Chicken leads to the owl route, and corn leads to the peacock route.</div>'
      : '';
  const links =
    '<div class="related"><div class="small-links">' +
    imgButton(ATLAS.bb, null, null, null, 'Bbmarutchi route') +
    (m.id === 'neon' ? action('gene-list', 'Gene routes') + '<a href="#play/neon/planets">Three Neon planets</a>' : '') +
    '<a href="#play/' +
    m.id +
    '/games">Minigames &amp; care</a>' +
    '</div>' +
    action('model-info', 'Model details', 'text-link') +
    '</div>';
  const basics =
    '<div class="growth-start"><details class="fold"><summary>From egg to ' +
    esc(nm(f.kid)) +
    '</summary>' +
    stageLane(f, b) +
    fieldStart(fid) +
    '</details>' +
    chartLinks(fid) +
    '</div>';
  return (
    renderHero() +
    modelCards() +
    '<section class="chart-panel" id="chart">' +
    head +
    basics +
    '<div class="chart-body">' +
    selector +
    (state.layout === 'guided' ? renderBranch(f, b) : fullChart(f)) +
    help +
    shellSecretPanel(m, fid) +
    links +
    '</div></section>'
  );
}
// Page heading: small label, title with an icon, and one short line.
function intro(label, title, copy, icon) {
  return (
    '<div class="intro' +
    (icon ? ' has-icon' : '') +
    '">' +
    (icon ? '<span class="intro-icon" aria-hidden="true">' + ic(icon) + '</span>' : '') +
    '<div><div class="overline">' +
    label +
    '</div><h1>' +
    title +
    '</h1></div>' +
    (copy ? '<p>' + copy + '</p>' : '') +
    '</div>'
  );
}
function compareRows(m) {
  const s = specialForModel(m),
    late = ['orange', 'white', 'neon'].includes(m.id);
  return [
    ['Starting environment', labelField(m.start)],
    ['Next unlock', labelField(m.fields[1])],
    ['Final unlock', labelField(m.fields[2])],
    ['Shell-exclusive adult', imgButton(s.id, s.field, null, null, nimg(s.id, 'symbol-img') + esc(nm(s.id)), 'inline-character')],
    ['What sets it apart', esc(m.feature)],
    ['Zoom levels', m.id === 'neon' ? '5 · Tama Cell through Tama Galaxy' : '4 · Tama Cell through Tama Space'],
    ['Released Tamas', late ? '4 per environment, expandable to 8' : '4 per field'],
    [
      'Two-player minigames',
      late ? 'Cooperative and competitive play with compatible later models' : 'Standard connection playdates and item exchange',
    ],
    [
      'My Lab connection',
      m.id === 'neon' ? 'Items, playdates, Special Food, and adult release into the Lab garden' : 'Items and playdates',
    ],
    ['Japan release', m.date],
    ['Batteries', '2 × AAA'],
    ['Languages', '9, including English and Japanese'],
  ];
}
function compareFieldLink(m, fid, content) {
  const stage = ['Starting environment', 'Next unlock', 'Final unlock'][m.fields.indexOf(fid)];
  return '<a class="compare-field" href="#growth/' + m.id + '/' + fid + '/0/guided" aria-label="' +
    esc(m.name + ', ' + stage.toLowerCase() + ', ' + labelField(fid) + ' growth chart') + '">' + content + '</a>';
}
function picturedField(m, fid, name) {
  return compareFieldLink(m, fid, habitatPreview(fid) + '<span>' + esc(name) + '</span>');
}
function comparePair() {
  const a = modelsById[state.left],
    b = modelsById[state.right];
  const pairHead = (m) => '<th scope="col" class="model-top"><div>' + modelImage(m) + m.name + '</div></th>';
  const rows = compareRows(a),
    rowsB = compareRows(b);
  const shared = a.fields.filter((f) => b.fields.includes(f)).map(labelField);
  const facts = rows
    .map(([k, v], i) => {
      const other = rowsB[i][1];
      if (state.differences && v === other) return '';
      // Compare the values before adding links: two shells can unlock the same place.
      const cell = (m, value) => i < 3 ? picturedField(m, m.fields[i], value) : value;
      return '<tr><th scope="row">' + k + '</th><td>' + cell(a, v) + '</td><td>' + cell(b, other) + '</td></tr>';
    })
    .join('');
  return (
    '<div class="compare-controls"><label class="control"><span>First model</span><select data-change="left">' +
    attrModelOptions(a.id) +
    '</select></label><label class="control"><span>Second model</span><select data-change="right">' +
    attrModelOptions(b.id) +
    '</select></label>' +
    action('diff', 'Differences only', 'toggle', selected(state.differences)) +
    '</div><div class="panel"><table class="pair"><thead><tr><th class="pair-label" scope="col">Feature</th>' +
    pairHead(a) +
    pairHead(b) +
    '</tr></thead><tbody>' +
    facts +
    '</tbody></table><div class="compare-summary">' +
    (shared.length
      ? '<b>Shared environments</b> · ' + shared.join(' · ')
      : '<b>Distinct environments.</b> These models have different growing environments.' +
        (a.id === 'neon' || b.id === 'neon' ? ' Some character names recur on Neon’s curated planets.' : '')) +
    '</div></div>'
  );
}
function allModels() {
  const cols = habitatIds.map((id) => '<th scope="col">' + habitatPreview(id) + esc(HABITATS[id].short) + '</th>').join('');
  const rows = MODELS.map(
    (m) =>
      '<tr><th scope="row">' +
      packed('open-model', 'id', m.id, modelImage(m) + m.name, 'field-head') +
      '</th>' +
      habitatIds
        .map((fid) => {
          const step = m.fields.indexOf(fid) + 1;
          if (!step) return '<td><span aria-hidden="true">·</span><span class="sr-only">Unavailable</span></td>';
          const badge = '<span class="matrix-icon' + (step === 1 ? ' matrix-start' : '') + '">' + step + '</span>';
          return '<td>' + compareFieldLink(m, fid, badge) + '</td>';
        })
        .join('') +
      '</tr>',
  ).join('');
  const mobile = MODELS.map(
    (m) =>
      '<tr><th scope="row">' +
      packed('open-model', 'id', m.id, modelImage(m) + '<span>' + esc(m.name) + '</span>', 'coverage-model') +
      '</th>' + m.fields.map((fid) => '<td>' + picturedField(m, fid, HABITATS[fid].short) + '</td>').join('') + '</tr>',
  ).join('');
  return (
    '<div class="panel panel-pad environment-coverage"><div class="step-head"><h3>Environment coverage</h3><div class="legend coverage-legend"><span><i class="matrix-icon matrix-start">1</i> Start</span><span><i class="matrix-icon">2</i> Next</span><span><i class="matrix-icon">3</i> Last</span></div></div><div class="desktop-coverage"><table class="matrix"><thead><tr><th scope="col">Model</th>' +
    cols +
    '</tr></thead><tbody>' +
    rows +
    '</tbody></table></div><div class="mobile-coverage"><table class="coverage-paths" aria-label="Environment unlock order by model"><thead>' +
    '<tr><th scope="col">Model</th><th scope="col">Start</th><th scope="col">Next</th><th scope="col">Last</th></tr></thead><tbody>' +
    mobile +
    '</tbody></table></div></div>'
  );
}
function compare() {
  return (
    intro('Model comparison', 'Compare the models', 'What each shell adds.', 'compare') +
    '<div class="compare-actions"><div class="view-switch">' +
    packed(
      'compare-layout',
      'id',
      'pair',
      'Compare two',
      state.compareLayout === 'pair' ? 'active' : '',
      selected(state.compareLayout === 'pair'),
    ) +
    packed(
      'compare-layout',
      'id',
      'all',
      'All at a glance',
      state.compareLayout === 'all' ? 'active' : '',
      selected(state.compareLayout === 'all'),
    ) +
    '</div>' +
    action('editions', 'Special editions &amp; My Lab', 'text-link') +
    action('coverage-note', 'Unlocks &amp; linking', 'text-link') +
    '</div>' +
    (state.compareLayout === 'pair' ? comparePair() : allModels()) +
    '<div class="compare-actions"><div class="small-links">' +
    action('model-sources', 'Model sources', 'text-link') +
    '</div></div>'
  );
}
function searchKey(s) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (kana) => String.fromCharCode(kana.charCodeAt(0) - 0x60))
    .replace(/[\s\-’']/g, '');
}
const INDEX_STAGES = ['Baby', 'Kid', 'Young', 'Adult', 'Secret', 'Gene', 'Alternate'];
function indexAddress() {
  const params = new URLSearchParams();
  if (state.query) params.set('q', state.query);
  if (state.indexField !== 'all') params.set('field', state.indexField);
  if (state.indexStage !== 'all') params.set('stage', state.indexStage);
  if (state.savedOnly) params.set('saved', '1');
  if (state.raisedFilter !== 'all') params.set('raised', state.raisedFilter);
  if (state.page) params.set('page', String(state.page + 1));
  const model = state.indexModel === 'all' && !params.size ? '' : '/' + state.indexModel;
  return '#characters' + model + (params.size ? '?' + params : '');
}
function readIndexAddress(model, params) {
  state.indexModel = Object.hasOwn(modelsById, model) ? model : 'all';
  const fields = state.indexModel === 'all' ? habitatIds : modelsById[model].fields;
  const page = Number(params.get('page'));
  state.query = params.get('q') || '';
  state.indexField = fields.includes(params.get('field')) ? params.get('field') : 'all';
  state.indexStage = INDEX_STAGES.includes(params.get('stage')) ? params.get('stage') : 'all';
  state.savedOnly = params.get('saved') === '1';
  state.raisedFilter = ['done', 'todo'].includes(params.get('raised')) ? params.get('raised') : 'all';
  state.page = Number.isSafeInteger(page) && page > 0 ? page - 1 : 0;
}
function atCharacterSheet() {
  return /^#characters\/[^/?]+\/[^/?]+/.test(location.hash);
}
function characterResults() {
  const q = searchKey(state.query.trim());
  const pick = () =>
    allIds
      .map((id) => ({
        id,
        routes: groups.get(id).filter((r) => routeMatches(r, state.indexModel, state.indexField, state.indexStage)),
        rank: q ? matchRank(q, characterSearchNames(id)) : 0,
      }))
      .filter(({ id, routes, rank }) => {
        if (!routes.length || rank === 3 || (state.savedOnly && !saved.has(id))) return false;
        if (
          state.raisedFilter !== 'all' &&
          (!routes.some((r) => COLLECT_KINDS.includes(r.kind)) || raised.has(id) !== (state.raisedFilter === 'done'))
        )
          return false;
        return true;
      })
      .sort((a, b) => a.rank - b.rank || nm(a.id).localeCompare(nm(b.id), 'en') || a.id.localeCompare(b.id));
  // A name that finds nothing as typed is tried again with forgiving spelling (search.js), unless the name is
  // right and only the other filters hide it.
  let filtered = pick(),
    close = false;
  if (q && !filtered.length && !allIds.some((id) => matchRank(q, characterSearchNames(id)) < 3)) {
    filtered = loosely(pick);
    close = filtered.length > 0;
  }
  const pages = Math.ceil(filtered.length / PAGE_SIZE);
  state.page = Math.max(0, Math.min(state.page, pages - 1));
  const list = filtered
    .slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE)
    .map(({ id, routes }) => {
      const r = routes[0],
        tone = r.field ? HABITATS[r.field].tone : '#ededd7',
        extra = routes.length > 1 ? ' · +' + (routes.length - 1) + ' more' : '';
      const detail = r.field
        ? HABITATS[r.field].short + ' · ' + r.kind + extra
        : r.kind === 'Alternate'
          ? 'Alternate growth'
          : 'Baby · All models';
      return imgButton(
        id,
        r.field,
        r.branch,
        r.tier,
        '<span class="portrait" style="' + toneVars('tile', tone) + '">' +
          nimg(id) +
          '</span><strong>' +
          softName(id) +
          '</strong>' +
          chartAlias(id) +
          '<small>' +
          esc(detail) +
          '</small>' +
          (raised.has(id) ? '<span class="raised-badge" title="Raised"><span class="sr-only">Raised</span>✓</span>' : ''),
        'character-card' + (raised.has(id) ? ' is-raised' : ''),
      );
    })
    .join('');
  return (
    '<div class="grid-title"><h2>' +
    filtered.length +
    ' ' +
    (close ? 'close ' + (filtered.length === 1 ? 'match' : 'matches') : filtered.length === 1 ? 'entry' : 'entries') +
    '</h2>' +
    (state.savedOnly ||
    q ||
    state.raisedFilter !== 'all' ||
    state.indexModel !== 'all' ||
    state.indexStage !== 'all' ||
    state.indexField !== 'all'
      ? action('clear-index', 'Clear filters', 'text-link')
      : '') +
    '</div>' +
    (list
      ? '<div class="character-grid">' + list + '</div>'
      : '<div class="empty">' +
        (state.raisedFilter === 'done'
          ? 'Mark an adult as raised on its route card to see it here.'
          : state.savedOnly
            ? 'Save a character from its route card to find it here.'
            : otherCharacterModels(state.query.trim(), state.indexModel) || 'No matching characters. Try a shorter name or clear a filter.') +
        '</div>') +
    (pages > 1
      ? '<div class="page-bar">' +
        packed('page', 'n', state.page - 1, 'Previous', 'page-btn', state.page === 0 ? 'disabled' : '') +
        '<span>Page ' +
        (state.page + 1) +
        ' of ' +
        pages +
        '</span>' +
        packed('page', 'n', state.page + 1, 'Next', 'page-btn', state.page === pages - 1 ? 'disabled' : '') +
        '</div>'
      : '')
  );
}
function characters() {
  const fs = state.indexModel === 'all' ? habitatIds : modelsById[state.indexModel].fields;
  if (!fs.includes(state.indexField)) state.indexField = 'all';
  const fieldControl =
    '<label class="control"><span>Environment</span><select data-change="indexField">' +
    choice('all', 'All environments', state.indexField === 'all') +
    fs.map((f) => choice(f, labelField(f), state.indexField === f)).join('') +
    '</select></label>';
  const stageNames = { Adult: 'Standard adult', Secret: 'Shell secret', Gene: 'Gene adult', Alternate: 'Alternate growth' };
  const stageControl =
    '<label class="control"><span>Stage or route</span><select data-change="indexStage">' +
    choice('all', 'All stages', state.indexStage === 'all') +
    INDEX_STAGES.map((k) => choice(k, stageNames[k] || k, state.indexStage === k)).join('') +
    '</select></label>';
  const count = [state.indexStage, state.indexField].filter((x) => x !== 'all').length;
  const filters =
    '<details class="fold index-filters"' +
    (count ? ' open' : '') +
    '><summary>More filters' +
    (count ? ' (' + count + ')' : '') +
    '</summary><div>' +
    fieldControl +
    stageControl +
    '</div></details>';
  return (
    intro('Field guide', 'Characters', 'Tap a face for its food and care.', 'faces') +
    '<div class="index-controls"><label class="control search"><span>Character name</span><input data-input="query" type="search" placeholder="Try Mametchi or まめっち" value="' +
    esc(state.query) +
    '"></label><label class="control"><span>Model</span><select data-change="indexModel">' +
    choice('all', 'All models', state.indexModel === 'all') +
    attrModelOptions(state.indexModel) +
    '</select></label>' +
    action('only-saved', 'Saved (' + saved.size + ')', 'bookmark', selected(state.savedOnly)) +
    '</div>' +
    filters +
    collectionBar(state.indexModel) +
    '<div id="results" aria-live="polite">' +
    characterResults() +
    '</div>'
  );
}
const startDismissed = () => {
  try {
    return localStorage.getItem('paradise-start-dismissed') === '1';
  } catch {
    return false;
  }
};
// Where there is room (a computer window) the three steps are open from the start. On a phone or a folding screen
// the card starts as one line, so the shell picker and the chart stay near the top; a tap opens it. After that it
// stays as the visitor left it while they move around the guide (the page is redrawn on every choice).
const START_ROOMY = '(min-width: 1041px)';
let startOpen = null;
const startCard = () =>
  startDismissed()
    ? ''
    : '<details class="start-card" aria-labelledby="start-title"' +
      ((startOpen === null ? matchMedia(START_ROOMY).matches : startOpen) ? ' open' : '') +
      '><summary class="start-head"><h2 id="start-title">New here? 3 steps</h2><span class="start-toggle"><span class="start-show">Show steps</span><span class="start-hide">Close</span></span></summary><ol class="steps"><li>' +
      ic('egg') +
      '<b>Pick your shell</b><small>It sets your first field.</small></li><li>' +
      ic('food') +
      '<b>Feed one food type</b><small>As a Kid. It picks the Young.</small></li><li>' +
      ic('heart') +
      '<b>Follow the adult’s care tier</b><small>Mistakes count from Kid through Young.</small></li></ol>' +
      more(
        'The details',
        '<ul class="sheet-list"><li>Your shell’s color sets the first field or planet. Two more unlock as your planet levels up.</li><li>Count completed food cells at the end of Kid. The type with the most picks the Young. A tie for the lead or zero completed cells gives the default branch.</li><li>Perfect care also needs five full Hunger and five full Happy refills as a Young.</li></ul>',
      ) +
      '<div class="start-links"><a class="text-link" href="#tama">' +
      ic('pencil') +
      ' Track my Tama</a><button type="button" class="text-link" data-action="my-answers">' +
      ic('help') +
      ' Quick answers</button><button type="button" class="text-link start-dismiss" data-action="dismiss-start">Don’t show this again</button></div></details>';
// Fun zone and My Tama: side by side on a wide phone, a row to swipe on a narrow one (fold.css), with two dots
// under the row that show which card is in view.
const homeShortcuts = () =>
  '<div class="home-shortcuts">' +
  funStrip() +
  homeTamaCard() +
  '</div><div class="home-dots" aria-hidden="true"><i class="on"></i><i></i></div>' +
  cardStrip() +
  startCard();
// The dots follow the card that fills the row, however it got there: a swipe, a key, or the row settling on a
// card by itself. (Safari can move the row that last step without telling the page it scrolled, so the cards are
// watched, not the scrolling.) The page is redrawn often, so the cards are found again each time.
let homeWatch = null;
function watchHomeCards() {
  if (homeWatch) homeWatch.disconnect();
  homeWatch = null;
  const row = guide.querySelector('.home-shortcuts'),
    dots = row && row.nextElementSibling;
  if (!row || !dots || row.children.length !== 2 || dots.children.length !== 2 || !('IntersectionObserver' in window)) return;
  homeWatch = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const second = entry.target === row.children[1];
        dots.children[0].classList.toggle('on', !second);
        dots.children[1].classList.toggle('on', second);
      }
    },
    { root: row, threshold: 0.6 },
  );
  for (const card of row.children) homeWatch.observe(card);
}
function renderPage() {
  const pages = {
    fun: funPage,
    tama: myTamaPage,
    card: cardPage,
    play: playGuide,
    growth,
    foods,
    'find-food': foodFinder,
    compare,
    characters,
    codes: codesPage,
    search: guideSearchPage,
  };
  guide.innerHTML = pages[state.view]();
  if (state.view === 'growth') {
    const h = guide.querySelector('.hero');
    if (h) h.insertAdjacentHTML('afterend', homeShortcuts());
    decorateHero();
  } else if (state.view === 'fun') markFunSeen();
  else if (state.view === 'card') paintTamaCard();
  else if (state.view !== 'search') guide.insertAdjacentHTML('beforeend', funPromo());
  watchHomeCards();
  paintFunDot();
  document.querySelectorAll('[data-nav]').forEach((a) => {
    // Find food belongs to Food, the My Tama card to My Tama, and the pages in More to More.
    if (a.dataset.nav === ({ 'find-food': 'foods', card: 'tama', play: 'more', compare: 'more', codes: 'more' }[state.view] || state.view)) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = 'Tama Atlas · Tamagotchi Paradise ' + slugView[state.view];
}
function applyHash(firstLoad = false) {
  const fragment = location.hash.slice(1);
  const queryStart = /^(?:characters|play|codes)(?:\/|\?|$)/.test(fragment) ? fragment.indexOf('?') : -1;
  const path = queryStart < 0 ? fragment : fragment.slice(0, queryStart);
  const [view, model, field, branch, layout] = path.split('/');
  // The My Tama card was once a game in the Fun zone; it has its own page now.
  if (view === 'fun' && model === 'mycard') {
    history.replaceState(history.state, '', '#card');
    return applyHash();
  }
  if (Object.hasOwn(slugView, view)) state.view = view;
  else if (!view) state.view = 'growth';
  // An in-page anchor leaves the rendered page in place. On first load, it still needs a page to land on.
  else if (!firstLoad && document.getElementById(view)) return;
  // An anchor on first load, a typo or an outdated link opens the home page.
  else state.view = 'growth';
  if ((view === 'growth' || view === 'foods') && Object.hasOwn(modelsById, model)) {
    state.model = model;
    state.field = modelsById[model].fields.includes(field) ? field : modelsById[model].start;
    state.branch = /^[0-3]$/.test(branch || '') ? Number(branch) : 0;
    if (view === 'growth') state.layout = layout === 'full' ? 'full' : 'guided';
    state.foodTarget = view === 'foods' && ATLAS.fields[state.field].branches[state.branch].adults.includes(layout) ? layout : '';
  } else if (view === 'find-food') {
    if (Object.hasOwn(modelsById, model)) state.model = model;
    const [method, query = ''] = (branch || '').split('?');
    const params = new URLSearchParams(query);
    state.sourceAll = field === 'all';
    state.field = modelsById[state.model].fields.includes(field) ? field : modelsById[state.model].start;
    state.sourceMethod = Object.hasOwn(FIND_METHODS, method) ? method : 'all';
    state.sourcePlan = readFinderPlan(state.model, params.get('plan'));
    state.branch = 0;
    state.foodTarget = '';
    state.sourceQuery = params.get('q') || '';
  } else if (view === 'search') {
    state.searchScope = model === 'all' ? 'all' : Object.hasOwn(modelsById, model) ? model : state.model;
    if (Object.hasOwn(modelsById, model) && model !== state.model) selectModel(model);
    try {
      state.searchQuery = decodeURIComponent(field || '');
    } catch {
      state.searchQuery = field || '';
    }
  } else if (view === 'characters') {
    readIndexAddress(model, new URLSearchParams(queryStart < 0 ? '' : fragment.slice(queryStart + 1)));
  } else if (view === 'play') {
    if (Object.hasOwn(modelsById, model) && state.model !== model) selectModel(model);
    setPlayRoute(state.model, field, branch);
    readPlayPattern(new URLSearchParams(queryStart < 0 ? '' : fragment.slice(queryStart + 1)));
  } else if (view === 'codes') {
    setCodesRoute(model, field, branch, new URLSearchParams(queryStart < 0 ? '' : fragment.slice(queryStart + 1)));
  } else if (view === 'compare' && Object.hasOwn(modelsById, model) && Object.hasOwn(modelsById, field) && model !== field) {
    state.left = model;
    state.right = field;
  }
  renderPage();
  if (view === 'characters' && !field && queryStart >= 0 && indexAddress() !== location.hash) {
    // The recipient may have fewer locally saved or raised characters than the person who shared the link.
    history.replaceState(history.state, '', indexAddress());
  }
  if (view === 'characters' && Object.hasOwn(modelsById, model) && groups.has(field)) {
    const index = groups.get(field).findIndex((r) => compatible(r, model) && (!branch || r.field === branch));
    if (index >= 0) {
      routeDetail(field, index);
      returnFocus = guide.querySelector('[data-input="query"]');
    }
  }
  if (view === 'play') openPlayDestination(playSheetName());
  // #fun/<game> opens that game straight away.
  if (view === 'fun' && GAMES.some((g) => g[0] === model)) openGame(model);
}
function rememberHash() {
  let h = state.view;
  if (h === 'growth') h += '/' + [state.model, state.field, state.branch, state.layout].join('/');
  if (h === 'foods') h += '/' + [state.model, state.field, state.branch, ...(state.foodTarget ? [state.foodTarget] : [])].join('/');
  if (h === 'find-food') h = currentFinderAddress().slice(1);
  if (h === 'play') h += '/' + playPath();
  if (h === 'codes') h += '/' + codesPath();
  if (h === 'search') h = searchAddress(state.searchScope, state.searchQuery).slice(1);
  if (h === 'characters') h = indexAddress().slice(1);
  if (h === 'compare') h += '/' + [state.left, state.right].join('/');
  history.replaceState(null, '', '#' + h);
}
function rerender() {
  rememberHash();
  renderPage();
}
function selectModel(id) {
  if (id !== state.model) state.sourcePlan = '';
  state.model = id;
  state.field = modelsById[id].start;
  state.branch = 0;
  state.foodTarget = '';
  if (state.view !== 'find-food') state.sourceQuery = '';
  if (state.view === 'play') setPlayRoute(id, playState.section, playState.item);
}
function rememberModel(id) {
  try {
    localStorage.setItem('paradise-preferred-model', id);
    if (typeof zoomArcade !== 'undefined' && zoomArcade.refreshPics) requestAnimationFrame(() => zoomArcade.refreshPics());
  } catch {}
}
// Pictures from the game (characters, foods, scenes, shells and product photos) are Bandai's, and every sheet that
// shows one says so at its foot, as the footer does under every page. The site's own drawings (care marks, icons)
// do not count.
const BANDAI_PICTURE = /^art\/(characters|foods|hero|models|field-cells|play|shop)\//;
function syncSheetCredit() {
  const inner = sheetBody.querySelector('.sheet-inner');
  if (!inner) return;
  const needsCredit = Array.from(inner.querySelectorAll('img[src]')).some((img) =>
    BANDAI_PICTURE.test(img.getAttribute('src')));
  const existing = inner.querySelector('.sheet-credit');
  if (!needsCredit) existing?.remove();
  else if (!existing) {
    const credit = document.createElement('p');
    credit.className = 'sheet-credit';
    credit.textContent = 'Tamagotchi pictures © BANDAI';
    inner.append(credit);
  }
}
function showSheet(title, body) {
  if (!sheet.open) {
    returnFocus = document.activeElement;
    sheetHistory = [];
  }
  sheetBody.innerHTML =
    '<div class="sheet-top">' +
    (sheetHistory.length ? action('sheet-back', 'Back', 'sheet-back') : '') +
    '<h2 id="sheet-title">' +
    esc(title) +
    '</h2>' +
    action('close', '×', 'close', 'aria-label="Close dialog"') +
    '</div><div class="sheet-inner">' +
    body +
    '</div>';
  syncSheetCredit();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  sheetBody.querySelector('.close').focus({ preventScroll: true });
}
// The top bar keeps five sections and More (the owner's simpler guide, December 12); More lists the other three.
const MORE_PAGES = [
  ['play', 'play', 'Play & care', 'Games and care on each shell'],
  ['compare', 'compare', 'Compare the models', 'The shells side by side'],
  ['codes', 'key', 'Codes', 'Lab codes for each shell'],
];
function showMore() {
  showSheet(
    'More',
    '<ul class="more-links">' +
      MORE_PAGES.map(([view, icon, name, line]) =>
        '<li><a href="#' + view + '" data-dismiss-sheet' + (state.view === view ? ' aria-current="page"' : '') + '>' + ic(icon) +
        '<span><b>' + name + '</b><span>' + line + '</span></span></a></li>').join('') +
      '</ul>'
  );
}
function closeSheet() {
  if (sheet.open) sheet.close();
}
// A fold or rotation can move the original control outside the saved scroll position.
function restoreSheetFocus(control, scroll) {
  sheet.scrollTop = scroll;
  control.focus({ preventScroll: true });
  const rect = control.getBoundingClientRect();
  if (rect.top < sheetBody.querySelector('.sheet-top').getBoundingClientRect().bottom || rect.bottom > sheet.getBoundingClientRect().bottom)
    control.scrollIntoView({ block: 'center' });
}
function steps(lines) {
  return '<ol class="route-steps">' + lines.map((l) => '<li><div>' + l + '</div></li>').join('') + '</ol>';
}
function recipeSteps(cards) {
  return '<ol class="route-steps recipe-steps">' + cards.map((c) => '<li class="recipe-card"><div>' + c + '</div></li>').join('') + '</ol>';
}
const recipeAva = (id) => '<span class="recipe-ava">' + nimg(id) + '</span>';
const recipeHead = (stage, target, iconHtml = '') =>
  '<div class="recipe-head"><span class="recipe-stage">' +
  esc(stage) +
  '</span>' +
  (target
    ? '<span class="recipe-arrow" aria-hidden="true">' +
      ic('arrow') +
      '</span><strong class="recipe-target">' +
      iconHtml +
      '<span>' +
      target +
      '</span></strong>'
    : '') +
  '</div>';
const recipeChip = (iconHtml, html, cls = '') =>
  '<span class="recipe-chip' + (cls ? ' ' + cls : '') + '">' + iconHtml + '<span>' + html + '</span></span>';
const TIER_RECIPE_RULE = [
  '0 mistakes + 5× full Hunger & 5× full Happy',
  '1 mistake · or 0 with under 5 full refills',
  '2–5 care mistakes total',
  '6 care mistakes (device max)',
];
function habitatStep(fid) {
  const place = titleField(fid),
    kid = ATLAS.fields[fid].kid;
  return (
    recipeHead('Baby', esc(nm(kid)), recipeAva(kid)) +
    '<div class="recipe-strip">' +
    recipeChip(habitatPreview(fid), '<b>' + esc(place) + '</b>') +
    recipeChip(fieldCellImage(fid), '<b>1</b> ' + esc(fieldCellName(fid)) + ' / 15m awake') +
    '<span class="recipe-op" aria-hidden="true">→</span>' +
    '<span class="recipe-cells" title="4 matching cells evolve to ' +
    esc(nm(kid)) +
    '">' +
    fieldCellGroup(fid) +
    '<b>×4</b></span></div>'
  );
}
function kidFoodRecipe(fid, index, youngId) {
  const family = familyAt(fid, index);
  const head = recipeHead('Kid', esc(nm(youngId)), recipeAva(youngId));
  if (!family) {
    return (
      head +
      '<div class="recipe-strip">' +
      sourceButton(
        fid,
        'free',
        defaultFoodImage(fid) + '<span><b>' + esc(defaultSource(fid)) + '</b> only</span><b>+0</b>',
        'meal-part',
        'Where to get ' + defaultSource(fid),
      ) +
      '<span class="recipe-op">or</span>' +
      recipeChip(ic('compare'), '<b>Tie</b> for top cell') +
      '<span class="recipe-op" aria-hidden="true">→</span>' +
      recipeChip(ic('check'), '<b>No dominant cell</b>', 'is-accent') +
      '</div>'
    );
  }
  return (
    head +
    '<div class="recipe-strip">' +
    recipeChip(foodImage(family.icon), '<b>' + esc(familyTitle(family)) + '</b> · most-filled', 'is-accent') +
    recipeChip(ic('food'), '<b>5 pts</b> = 1 cell') +
    '</div>' +
    quickMeal(fid, index)
  );
}
function careRecipe(id, tier, branch) {
  const spec = TIERS[tier];
  const diff = disputed(branch, tier) ? '<span class="recipe-warn">' + ic('alert') + '<span>Sources differ</span></span>' : '';
  return (
    recipeHead('Young', esc(nm(id)), recipeAva(id)) +
    '<div class="recipe-care ' +
    spec.tone +
    '"><div class="recipe-care-top"><span class="recipe-tier ' +
    spec.tone +
    '">' +
    esc(spec.title) +
    '</span>' +
    careBadges(tier) +
    diff +
    '</div><small class="recipe-rule">' +
    esc(TIER_RECIPE_RULE[tier]) +
    '</small></div>'
  );
}
function growthSources(fid) {
  return isPlanet(fid)
    ? '<div class="source-links">' +
        sourceLink(ATLAS.neonSources['neon-firmware'], 'Community firmware chart') +
        sourceLink(SOURCES.gamer[2], 'Gamerch care table') +
        sourceLink(ATLAS.neonSources['official-neon'], 'Neon manual') +
        sourceLink(chartImageUrl(fid), 'Illustrated ' + labelField(fid) + ' chart') +
        '</div>'
    : refs('neo', 'gamer');
}
function myLabSteps(g) {
  return [
    recipeHead('Setup', 'My Lab + Neon', ic('target')) +
      '<div class="recipe-strip">' +
      recipeChip(ic('target'), '<b>My Lab:</b> Save Docking target') +
      recipeChip(habitatPreview(g.field), '<b>Neon:</b> Open ' + esc(labelField(g.field)) + ' + Adult', 'is-accent') +
      '</div><small class="recipe-sub">Raise Galaxy Level until ' + esc(labelField(g.field)) + ' opens (Bandai gives no level for it)</small>',
    recipeHead('Transfer', 'Special Food → New Egg', ic('egg')) +
      '<div class="recipe-strip">' +
      recipeChip(ic('share'), '<b>My Lab:</b> Connection › Send Food') +
      '<span class="recipe-op" aria-hidden="true">→</span>' +
      recipeChip(ic('egg'), '<b>Neon:</b> Connection › Special Food › Get Food', 'is-accent') +
      '</div><small class="recipe-sub">Starts a new egg · Send current adult to its field or My Lab garden</small>',
    recipeHead('Raise', esc(nm(g.id)), recipeAva(g.id)) +
      '<div class="recipe-strip">' +
      recipeChip(habitatPreview(g.field), '<b>Special Food › Raising</b> planet') +
      recipeChip(ic('food'), '<b>Meal › Food:</b> 1× Kid + 1× Young', 'is-accent') +
      '</div><small class="recipe-sub">Special Food disappears from Meal › Food once adult</small>',
  ];
}
// Keep the sprite manifest off ordinary guide pages. A decimal ID is an exact search in the offline catalog.
sheetBody.addEventListener('toggle', async (event) => {
  const fold = event.target;
  if (!fold.open || !fold.matches('details[data-sprite-character]')) return;
  const output = fold.querySelector('[data-sprite-rows]');
  if (output.querySelector('table')) return;
  try {
    await simHub.loadData();
    if (!fold.isConnected) return;
    const rows = [];
    for (const collection of Object.values(SIM_DATA.fw)) {
      const entry = collection.chars[fold.dataset.spriteCharacter];
      if (!entry) continue;
      const [body] = entry;
      rows.push('<tr><th scope="row">' + esc(collection.label) + '</th><td>' + body + '</td><td>' + (body + 3) + '</td></tr>');
    }
    output.innerHTML = rows.length
      ? '<table class="matrix sprite-ids" aria-label="Body sprite IDs by collection"><thead><tr><th scope="col">Collection</th><th scope="col">Tama view</th><th scope="col">Field view</th></tr></thead><tbody>' + rows.join('') + '</tbody></table>'
      : 'The guide has no verified body sprite ID for this character.';
  } catch {
    output.textContent = 'The sprite IDs couldn’t load. Close and reopen this section to try again.';
  }
}, true);
function routeDetail(id, routeIndex) {
  state.detail = id;
  const routes = groups.get(id);
  state.detailRoute = Math.min(Math.max(0, routeIndex || 0), routes.length - 1);
  const r = routes[state.detailRoute],
    ch = ATLAS.names[id],
    field = r.field ? ATLAS.fields[r.field] : null,
    b = r.branch != null ? field.branches[r.branch] : null;
  const metaLabel =
    { Adult: 'Standard adult', Secret: 'Shell-exclusive adult', Gene: 'Gene adult', Alternate: 'Alternate growth' }[r.kind] || r.kind;
  const scope = routeScope();
  const allowed = r.lockedModel ? [modelsById[r.lockedModel]] : r.field ? available(r.field) : MODELS;
  const routePlace =
    (r.field ? titleField(r.field) : 'All seven models') + (compatible(r, scope) ? '' : ' · ' + allowed.map((m) => m.name).join(', '));
  let body =
    '<div class="character-route"><div class="route-overview"><div class="route-cover"><div class="portrait pet-spot" role="button" tabindex="0" aria-label="Pet ' +
    esc(ch.name) +
    '" style="' + toneVars('tile', (r.field ? HABITATS[r.field].tone : '#e3eed7')) + '">' +
    nimg(id) +
    '</div><div><div class="overline">' +
    esc(metaLabel) +
    '</div><h3>' +
    esc(ch.name) +
    '</h3>' +
    chartAlias(id) +
    '<p class="muted">' +
    (ch.jp ? esc(ch.jp) + ' · ' : '') +
    esc(routePlace) +
    '</p></div></div>';
  if (routes.length > 1) body += routeButtons(routes, scope, false);
  let list = [],
    tail = '';
  if (r.kind === 'Adult' || r.kind === 'Young') {
    list = [
      habitatStep(r.field),
      kidFoodRecipe(r.field, r.branch, b.id),
    ];
    if (r.kind === 'Adult') {
      list.push(careRecipe(id, r.tier, b));
      if (disputed(b, r.tier)) tail = disputeNote(b);
    } else {
      tail =
        '<h3>Adults in this branch</h3><div class="special-list">' +
        b.adults
          .map((a, t) =>
            imgButton(
              a,
              r.field,
              r.branch,
              t,
              nimg(a) + '<span>' + esc(nm(a)) + '<small class="tier">' + TIERS[t].short + '</small></span>',
              'special-button',
            ),
          )
          .join('') +
        '</div>' +
        disputeNote(b);
    }
    tail = otherFoods(r.field, r.branch, r.kind === 'Adult' ? id : '') + tail;
  } else if (r.kind === 'Kid') {
    const cellIcons =
      '<span class="recipe-mini-icons" aria-hidden="true">' +
      chartBranches(r.field)
        .filter((i) => familyAt(r.field, i))
        .map((i) => foodImage(familyAt(r.field, i).icon))
        .join('') +
      '</span>';
    list = [
      habitatStep(r.field),
      recipeHead('Kid', '4 Young branches', ic('growth')) +
        '<div class="recipe-strip">' +
        recipeChip(cellIcons, '<b>5 pts = 1 cell</b> · most cells wins', 'is-accent') +
        recipeChip(ic('compare'), '<b>0 cells / tie</b> → ' + esc(nm(field.branches[3].id))) +
        '</div>',
    ];
    tail =
      '<div class="route-food-links">' +
      chartBranches(r.field)
        .filter((i) => familyAt(r.field, i))
        .map((i) => foodLink(r.field, i, familyTitle(familyAt(r.field, i))))
        .join('') +
      '</div>';
  } else if (r.kind === 'Secret') {
    const s = secretsById[id],
      shell = modelsById[r.lockedModel];
    const young = chartBranches(s.field).map((i) => field.branches[i].id);
    const eligible = young.filter((x) => s.branches.includes(x));
    const excluded = young.find((x) => !s.branches.includes(x));
    const youngPills =
      eligible
        .map(
          (x) =>
            '<span class="recipe-young is-ok">' +
            nimg(x) +
            '<span>' +
            esc(nm(x)) +
            '</span><b aria-hidden="true">✓</b></span>',
        )
        .join('') +
      '<span class="recipe-young is-no" title="' +
      esc(nm(excluded)) +
      ' is not eligible">' +
      nimg(excluded) +
      '<span><s>' +
      esc(nm(excluded)) +
      '</s></span><small>Skip</small></span>';
    list = [
      recipeHead('Shell & Young', esc(s.model), shell ? '<span class="recipe-shell">' + modelImage(shell) + '</span>' : '') +
        '<div class="recipe-strip">' +
        recipeChip(habitatPreview(s.field), '<b>' + esc(titleField(s.field)) + '</b> · 3 eligible Young') +
        '</div><div class="recipe-young-grid">' +
        youngPills +
        '</div>',
      recipeHead('Young', 'Playdate ×2', ic('swap')) +
        '<div class="recipe-strip">' +
        recipeChip(ic('compare'), '<b>2 different</b> partner versions') +
        recipeChip(ic('sparkle'), '<b>Different colour</b> from yours each time', 'is-accent') +
        recipeChip(ic('gift'), 'Gifts don’t count', 'is-muted') +
        '</div>',
      recipeHead('Adult', esc(nm(id)), recipeAva(id)) +
        '<div class="recipe-strip">' +
        recipeChip(ic('star'), '<b>Connection priority</b> overrides normal care tier', 'is-accent') +
        '</div>',
    ];
    tail =
      '<h3>Kid diets for the eligible Young</h3><div class="route-food-links">' +
      eligible
        .map((x) => {
          const i = field.branches.findIndex((br) => br.id === x);
          return foodLink(r.field, i, nm(x) + ' · ' + familyTitle(familyAt(r.field, i)), '', r.lockedModel);
        })
        .join('') +
      '</div>';
  } else if (r.kind === 'Gene') {
    const g = genesById[id];
    list = myLabSteps(g);
    tail =
      '<div class="note"><b>Reported gene branch</b> · ' +
      esc(nm(g.branch)) +
      '. According to the firmware chart, inherited genes can direct the egg to this Young branch regardless of diet. Two matching gene marks yield the gene adult. Bandai describes the Special Food result as a possible outcome.</div>' +
      refs('mylab');
  } else if (r.kind === 'Baby') {
    list = [
      recipeHead('Egg', esc(nm(id)), recipeAva(id)) +
        '<div class="recipe-strip">' +
        recipeChip(ic('egg'), '<b>Hatch egg</b> → shell’s home habitat', 'is-accent') +
        '</div>',
      recipeHead('Baby', 'Field or planet Kid', ic('growth')) +
        '<div class="recipe-strip">' +
        recipeChip(ic('clock'), '<b>1 cell / 15m</b> awake') +
        '<span class="recipe-op" aria-hidden="true">→</span>' +
        recipeChip(ic('check'), '<b>×4 matching cells</b> → Kid', 'is-accent') +
        '</div>',
    ];
    const model = modelsById[scope] || modelsById[state.model];
    tail =
      '<h3>Kids on ' +
      esc(model.name) +
      '</h3><div class="special-list">' +
      model.fields
        .map((fid) =>
          imgButton(
            ATLAS.fields[fid].kid,
            fid,
            null,
            null,
            fieldCellImage(fid) +
              '<span>' +
              esc(nm(ATLAS.fields[fid].kid)) +
              '<small class="tier">' +
              esc(fieldCellName(fid)) +
              '</small></span>',
            'special-button',
          ),
        )
        .join('') +
      '</div><div class="route-food-links">' +
      imgButton(ATLAS.bb, null, null, null, 'Alternate four-hour route to Bbmarutchi', 'text-link') +
      '</div>';
  } else {
    list = [
      recipeHead('Setup', '2+ habitats unlocked', ic('planet')) +
        '<div class="recipe-strip">' +
        recipeChip(ic('planet'), '<b>Unlock 2nd habitat</b>') +
        recipeChip(ic('egg'), '<b>Hatch fresh egg</b>', 'is-accent') +
        '</div>',
      recipeHead('0–4h Awake', 'Keep every habitat < 4 cells', ic('swap')) +
        '<div class="recipe-strip">' +
        recipeChip(ic('swap'), '<b>Switch fields</b> before 15m cell award') +
        recipeChip(ic('alert'), '<b>< 4 cells</b> per habitat for 4h', 'is-accent') +
        '</div>',
      recipeHead('4h Mark', esc(nm(id)), recipeAva(id)) +
        '<div class="recipe-strip">' +
        recipeChip(ic('clock'), '<b>4h evolution</b> → <b>Bbmarutchi</b>', 'is-accent') +
        recipeChip(ic('info'), 'Cannot breed · Release for new egg', 'is-muted') +
        '</div>',
    ];
    tail =
      '<div class="note"><strong>One-switch method on field-based models</strong><p>In Fuzzy N Chic’s test, the baby woke from its first nap about 35 minutes after hatching. Switch fields then, let both growth prompts expire and leave the baby until the four-hour mark.</p></div>' +
      refs('bbGuide', 'neo', 'bbNeeds');
  }
  if (r.field === 'sky' && b && ['flap-young', 'chirp-young'].includes(b.id))
    tail +=
      '<div class="note">On the original English screens and Bandai’s US profile pages the Flap and Chirp names are swapped. Follow the food cell and sprite shown here.</div>';
  if (NEEDS[id]) tail = needsNote(id) + tail;
  tail += labSearchNote(id) + labCodeNote(id, routeModel(r, scope));
  const actions =
    '<div class="route-actions">' +
    action('save', saved.has(id) ? '★ Saved character' : '☆ Save character', 'bookmark', selected(saved.has(id))) +
    (r.field ? action('show-route', 'Open growth chart', 'primary') : '') +
    (COLLECT_KINDS.includes(r.kind) ? raisedButton(id) : '') +
    (r.kind === 'Adult' ? action('my-track', 'Track this goal', 'bookmark') : '') +
    action('copy-route', 'Copy route link', 'bookmark', 'data-path="' + esc(characterAddress(id, r, scope)) + '"') +
    '</div>';
  body +=
    actions +
    growthStrip(id, r) +
    '</div><div class="route-directions">' +
    recipeSteps(list) +
    tail +
    (routes.length > 1 ? routeButtons(routes, scope, true) : '') +
    '<details class="fold route-reference"><summary>Model availability and sources</summary><p class="sheet-p">' +
    allowed.map((m) => esc(m.name)).join(' · ') +
    '</p><div class="source-links">' +
    sourceLink(ch.profile, 'Bandai character profile') +
    sourceLink(ch.spriteSource, 'Sprite reference') +
    '</div>' +
    (r.field ? growthSources(r.field) : '') +
    (r.kind === 'Secret' && id === 'chodracotchi'
      ? '<p class="sheet-p">Neo_Mametchi’s Land chart shows Roar, Toddle and Lick Young leading to Chodracotchi. TamaVault lists Lick Young only. Both sources agree on Lick.</p>' +
        '<div class="source-links">' + sourceLink(chartImageUrl('land'), 'Land chart · see the three connecting lines') +
        sourceLink('https://tamavault.com/paradise/pink-land/growth-chart/', 'TamaVault · Pink Land') + '</div>'
      : '') +
    '</details><details class="fold route-reference" data-sprite-character="' + esc(id) + '"><summary>Find this character in the Sprite Browser</summary>' +
    '<p class="sheet-p">In your offline Sprite Browser, choose a collection and select <b>Main sprite table</b>. Search the number for the body in Tama view (close up) or Field view (small). The eyes and mouth have separate sheets.</p>' +
    '<div data-sprite-rows aria-live="polite">Loading sprite IDs…</div><p class="sheet-p">A collection can include artwork for visiting Tamas. Check the growth route above for the shells that can raise this character.</p>' + refs('spriteBrowser') + '</details></div></div>';
  showSheet('Character route', body);
}
function openDetail(data, indexCard = false) {
  const routes = groups.get(data.id);
  if (!routes) return;
  const fid = data.field,
    br = data.br == null ? null : Number(data.br),
    t = data.tier == null ? null : Number(data.tier);
  const index = Math.max(0, routes.findIndex((r) => (!fid || r.field === fid) && (br == null || r.branch === br) && (t == null || r.tier === t)));
  if (indexCard) {
    history.replaceState({ indexCard: data.id }, '', indexAddress());
    history.pushState({ fromCharacterIndex: true }, '', characterAddress(data.id, routes[index], state.indexModel));
  } else if (!sheet.open && !atCharacterSheet() && !history.state?.fromGuideSearch && !history.state?.fromDiary) {
    // A character opened from Growth, Food or another page has no address of its own, so Back used to leave the page
    // instead of closing it. It gets a history entry at the same address: Back closes it, and Forward opens it again.
    const entry = { sheetDetail: { id: data.id, route: index } };
    if (history.state?.sheetDetail) history.replaceState({ ...history.state, ...entry }, '');
    else {
      // A later fragment visit can have this very same address. Mark the original entry and its detail so closing
      // can distinguish a return to the old chart from a fresh visit to it.
      history.replaceState({ ...history.state, sheetParent: true }, '');
      history.pushState({ ...entry, sheetParent: true }, '');
    }
  }
  routeDetail(data.id, index);
  if (history.state?.sheetDetail) sheetDetailOpen = true;
}
function listSources(keys) {
  return (
    '<ul class="source-list">' +
    keys
      .map((k) => {
        const e = SOURCES[k];
        // A name with no entry in meta.js must not stop the whole sheet from opening. The checks report it.
        if (!e) {
          console.error('Unknown source: ' + k);
          return '';
        }
        return '<li>' + sourceLink(e[2], e[0]) + '<small>' + esc(e[1]) + '</small></li>';
      })
      .join('') +
    '</ul>'
  );
}
function showSources(modelOnly = false) {
  if (modelOnly) {
    showSheet('Model sources', listSources(['faq', 'faqjp', 'original', 'jade', 'glacier', 'neon', 'neonmanual', 'neonen', 'shinako', 'labproduct', 'labjp', 'labna', 'mylab', 'labsearch']));
    return;
  }
  showSheet(
    'Sources & credits',
    '<p class="sheet-p"><b>An unofficial fan guide.</b> It is free, has no ads, and is not affiliated with or endorsed by Bandai. Tamagotchi, Tamagotchi Paradise and their characters, names, game graphics, screenshots and product photos are trademarks and copyrights of BANDAI. The guide shows them only to identify the characters, foods, screens and models it describes. Charts and solution sheets made by players belong to them: they are credited below, and the guide links to them where they are published instead of keeping copies. The words, tables, icons and arcade games are the guide’s own. There is no tracking. An account is optional; without one, your tracker, collection and settings stay in your browser.</p><h3>Contact</h3><p class="sheet-p">Spotted a mistake, or hold the rights to something here and want it credited differently or taken down? Write to <a href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>.</p><p class="sheet-p">Checked December 9, 2026. Bandai supplies model specifications, character names, artwork, and the My Lab instructions. The care thresholds and gene mappings come from player charts and published tables.</p><h3>What the guide counts</h3><p class="sheet-p">Seven handheld gameplay versions cover six fields and three planets. Each environment has 16 standard adult routes, giving 144 chart slots. Some characters occupy several slots. The index groups the same character across its routes and keeps field-specific Young forms separate.</p><h3>Care and character references</h3>' +
      listSources(['neo', 'gamer', 'bbNeeds', 'careMaximum', 'ratchiWiki']) +
      '<ul class="source-list"><li>' +
      sourceLink(ATLAS.neonSources['neon-firmware'], 'Neon Planets community firmware chart') +
      '<small>Three planet charts, gene branches, and the connection secret.</small></li><li>' +
      sourceLink(ATLAS.neonSources['neon-tamapara'], 'Japanese Complete Guide · Fluffy Young') +
      '<small>The December 7 correction puts Neliatchi at perfect care and Milktchi at zero or one mistake below perfect care. The illustrated and firmware-derived charts agree.</small></li><li>' +
      sourceLink('https://tamavault.com/paradise/neon-planets/evolution-chart/', 'TamaVault · Neon evolution chart') +
      '<small>This November 30 compilation still lists the older Fluffy Young order.</small></li><li>' +
      sourceLink(ATLAS.neonSources['neon-tamapara-tama'], 'Japanese Complete Guide · Tama Young') +
      '<small>Kuchipatchi at two to five mistakes and Pochitchi at six.</small></li><li>' +
      sourceLink(ATLAS.neonSources['neon-tamayuu'], 'Yuu · Tamagotchi Planet') +
      '<small>Corrected on December 10 to Kuchipatchi at two to five mistakes and Pochitchi at six, as above. Gamerch still has them the other way round.</small></li></ul>' +
      listSources(['collection', 'sprites', 'spriteBrowser', 'wiki', 'levels']) +
      '<h3>Codes</h3>' +
      listSources(SHOP_CODES.length ? ['labCodes', 'shopCodes', 'labSticker'] : ['labCodes', 'labSticker']) +
      '<p class="sheet-p">The codes are a community list, copied on December 5, 2026 and not tried on a device by this guide. What a code does, and that it can be used again, comes from Bandai’s news post and its FAQ below.</p>' +
      '<h3>Food cells and artwork</h3>' +
      listSources(['cosmicChart', 'huntManual', 'itemWiki', 'pointTable', 'cooking', 'foodArt', 'forestReport']) +
      '<p class="sheet-p">Food sprites are Bandai’s game graphics, as shown in the English item catalog and the Japanese food list. The field and planet icons are Bandai’s game graphics too, taken from Neo_Mametchi’s illustrated growth charts. Each growth route links to Neo_Mametchi’s chart for its field (and to the overview chart for the original shells and Jade Forest) on Fuzzy N Chic, which publishes them with credit. The care marks are the guide’s own. Game artwork © BANDAI.</p><h3>Minigames, daily timing and space travel</h3><p class="sheet-p">The Play &amp; care guide uses Bandai’s English handheld manuals. The Matching, Flags and 3 UFOs solutions were first shared by Cyanic. The Lab game ranks and the space travel destinations come from Neo_Mametchi’s charts, made with the Tamagotchi Collectors contributors. The guide shows this data in its own tables. The travel pictures are Bandai’s game graphics, and the minigame pictures are screenshots of the games.</p><h3>Fonts</h3><p class="sheet-p">DM Sans and Bricolage Grotesque, under the SIL Open Font License (<a href="fonts/OFL.txt" target="_blank" rel="noopener">licence text</a>).</p><h3>Model and care sources</h3>' +
      listSources(['faq', 'faqjp', 'how', 'original', 'jade', 'glacier', 'neon', 'neonmanual', 'neonen', 'mylab', 'labproduct', 'labjp', 'labna', 'labsearch', 'labreview', 'shinako', 'peach']) +
      '<div class="note">Product photos, character artwork and game graphics © BANDAI. Each character card links to its Bandai profile and an in-game sprite reference. This is an independent guide.</div>',
  );
}
// The device stops counting at six care mistakes, six full Hunger refills and six full Happy refills.
const CARE_MAX = { mistakes: 6, hunger: 6, happy: 6 };
function predictedTier(mistakes, hunger, happy) {
  if (mistakes === 0 && hunger >= 5 && happy >= 5) return 0;
  if (mistakes <= 1) return 1;
  if (mistakes <= 5) return 2;
  return 3;
}
function predictionResult() {
  const b = ATLAS.fields[state.field].branches[state.branch],
    t = predictedTier(careCounts.mistakes, careCounts.hunger, careCounts.happy),
    id = b.adults[t];
  return (
    imgButton(
      id,
      state.field,
      state.branch,
      t,
      '<span class="portrait">' +
        nimg(id) +
        '</span><span><small>Expected standard adult</small><strong>' +
        esc(nm(id)) +
        '</strong><span class="tier">' +
        TIERS[t].title +
        '</span>' +
        careBadges(t) +
        '</span>',
      'predicted-result ' + TIERS[t].tone,
    ) + (disputed(b, t) ? disputeNote(b) : '')
  );
}
function showPredictor() {
  const b = ATLAS.fields[state.field].branches[state.branch];
  const inputs = Object.entries(CARE_MARKS)
    .map(
      ([key, mark]) =>
        '<label class="control"><span class="care-input-label">' +
        careImage(key) +
        mark.label +
        '</span><input type="number" min="0"' +
        (CARE_MAX[key] ? ' max="' + CARE_MAX[key] + '"' : '') +
        ' step="1" inputmode="numeric" value="' +
        careCounts[key] +
        '" data-count="' +
        key +
        '"></label>',
    )
    .join('');
  showSheet(
    'Predict my adult',
    '<div class="overline">' +
      esc(modelsById[state.model].name) +
      ' · ' +
      esc(labelField(state.field)) +
      '</div><h3>' +
      esc(nm(b.id)) +
      '</h3><p class="sheet-p">Count care mistakes from Kid onward. Count full Hunger and Happy refills during Young. The prediction updates as you enter your totals.</p><div class="calc-controls">' +
      inputs +
      '</div><div id="predicted" aria-live="polite">' +
      predictionResult() +
      '</div><p class="note">A shell secret or a Neon gene route can override the ordinary care result.</p><p class="sheet-p"><a class="food-link" href="#tama" data-dismiss-sheet>Count as you play in My Tama</a></p>',
  );
}
function showCare() {
  let body =
    '<p class="sheet-p">During Kid, the leading food cell sets the Young branch. During Young, care decides the ordinary adult. Mistakes accumulate from Kid through Young.</p>' +
    careLegend() +
    steps(TIERS.map((t, i) => '<b>' + t.title + '</b> ' + careBadges(i) + '<p>' + esc(t.detail) + '</p>')) +
    '<h3>Reading Tama Cell</h3><p class="sheet-p">A squiggle records a care mistake. A call from an empty Hunger or Happy meter left unanswered for about 15 minutes produces one. TamaVault also counts a sickness left untreated; Bandai’s manuals don’t say, so treat that as fan-reported. The count stops at six. During Young, a rice ball marks a full Hunger refill and a sun marks a full Happy refill, up to six of each. Topping up a meter after it drops counts.</p><h3>Timing</h3><p class="sheet-p">On the field-based models, a baby in one field gains a cell about every 15 minutes. Check Tama Cell after four. Kid typically lasts 24–28 hours and Young about 24 hours. The evolution prompt and cell counts are better guides than a timer alone. <a data-dismiss-sheet href="#play/' +
    state.model +
    '/timing">Check wake and sleep times</a>.</p><h3>The golden fruit</h3><p class="sheet-p">On Orange Tropics and White Glacier, a successful Egg Hunt can occasionally award a Golden Peach. Most fan sources say it takes all nine eggs; Yuu has had one with fewer. Open <b>Feed › Snacks</b> and feed it to remove one care mistake. <b>Neon Planets, fan-reported:</b> the Paradise Complete Guide, TamaVault and Yuu also find it on Neon. Bandai’s research note came out before Neon and names only the first two, so Bandai hasn’t said. Do not count on it for Happy: Bandai describes only the care mistake, and Yuu’s report says that, unlike ordinary snacks, it is not an item for raising Happy. The Paradise Complete Guide and Paradise Tools both list +20 Happy, so the sources disagree; the simulators here leave Happy alone. These two versions can also exchange the fruit.</p><h3>Health and sleep</h3><ul class="sheet-list"><li>A care mistake can make your Tama sick. TamaVault’s character pages give a <b>35%</b> chance for Land, Water and Sky characters and <b>30%</b> for Forest characters, with Elizardotchi at 30% and Kuchipatchi at 35%. Its Orange and White charts give <b>30%</b> for Tropical and Ice characters. The Japanese Paradise Complete Guide lists <b>30%</b> for every character. Zoom into Cell View to find and treat the spiky, angry-faced cells straight away.</li><li>Uncleaned poop can also cause illness, so tidy the field when you pass by.</li><li>Once your Tama is asleep it stays asleep until morning. Lab Mode minigames can still be played, but Tama Play games need your Tama awake.</li><li>Paradise pets do not die of old age. Repeated sickness or long neglect can end a life.</li></ul><p class="muted">Community-reported details, not taken from Bandai’s manual.</p><h3>Tama Stars</h3><p class="sheet-p">A Tama that dies becomes a Tama Star, and you keep your Gotchi Points, items and field residents. Bandai says a Tama that grows to <b>30 or older</b> and then dies gets a special “peaceful death” scene and a shining star, and a later Tama on the verge of death is saved once. Bandai doesn’t say which star helps or what the rescue restores. Its US notice says “over 30” in one place and “30 or older” in another; the Japanese notice says 30 or older.</p><p class="sheet-p">The same notices report a fault: a Tama that dies at 256–285, 512–541 or 768–797 gets an ordinary star and no rescue, and from 256 its star shows the wrong age. Bandai has no plans to replace affected units. The US notice lists Pink Land, Blue Water, Purple Sky and Jade Forest, and the Japanese notice adds Orange Tropics and White Glacier. Neither mentions Neon Planets.</p>' +
    refs('neo', 'wiki', 'peach', 'peachReport', 'peachHappy', 'peachTools', 'peachNeon', 'vaultNeonHunt', 'vaultMistakes', 'vaultDb', 'tropicalSickness', 'iceSickness', 'jpNeeds', 'tamaStars', 'tamaStarsJp');
  showSheet('Care thresholds', body);
}
// Bandai’s manual and FAQ name the Neon planets as the guide does; its English product page calls them Stars.
function planetNames(m) {
  const names = m.fields.map((fid) => HABITATS[fid].aka).filter(Boolean);
  if (!names.length) return '';
  return (
    '<p class="note">Bandai’s manual and FAQ use these names. Its English product page calls the planets ' +
    esc(names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]) +
    '. The device’s own menus, as the manual pictures them on pages 25 and 27, shorten them to COSMIC★, NEW TAMA★ and TAMA★.</p>' +
    refs('neonmanual', 'faq', 'neonen')
  );
}
function showModelInfo() {
  const m = modelsById[state.model],
    s = specialForModel(m);
  showSheet(
    'Model details',
    '<div class="route-cover"><div class="edition-cover">' +
      modelImage(m) +
      '</div><div><div class="overline">Handheld model</div><h3>' +
      m.name +
      '</h3><p class="muted">Japan release · ' +
      m.date +
      '</p></div></div><p>' +
      m.focus +
      '</p><h3>Unlock order</h3>' +
      steps(
        m.fields.map(
          (fid, i) =>
            esc(labelField(fid)) +
            ' · ' +
            (i === 0 ? 'starting environment' : m.id === 'neon' ? 'later galaxy unlock' : 'planet level ' + (i === 1 ? '4' : '6')),
        ),
      ) +
      planetNames(m) +
      '<h3>Shell-exclusive adult</h3>' +
      imgButton(s.id, s.field, null, null, nimg(s.id) + nm(s.id), 'special-button') +
      '<div class="compare-actions">' +
      packed('arc-open', 'game', 'sim-' + m.id, ic('egg') + ' Play this shell', 'primary') +
      action('compare-this', 'Compare this model', 'bookmark') +
      action('editions', 'Editions &amp; My Lab', 'text-link') +
      '</div><div class="source-links">' +
      sourceLink(ATLAS.modelPages[m.image], 'Bandai product photos and details') +
      sourceLink(SOURCES.faqjp[2], 'Bandai unlock sequence') +
      '</div>',
  );
}
function showEditions() {
  showSheet(
    'Special editions & My Lab',
    '<div class="edition"><img src="art/models/purple-sky-takepara-shinako.webp" alt="Glitter Purple Sky collaboration shell"><div><h3>TAKEPARA &amp; SHINAKO</h3><p>Purple Sky in a glitter shell with a matching lanyard and a special raising guide. Every field, adult route, and the Yayacorntchi secret follow Purple Sky.</p>' +
      '<div class="compare-actions">' +
      packed('arc-open', 'game', 'sim-purple', ic('play') + ' Play Purple Sky', 'primary') +
      packed('open-model', 'id', 'purple', 'Open Purple Sky chart', 'text-link') + '</div>' +
      '</div></div><div class="edition"><img src="art/models/neon-planets.webp" alt="Neon Planets handheld"><div><h3>Premium Sets</h3><p>Orange Tropics, White Glacier, and Neon Planets have Japanese Premium Sets that bundle the corresponding handheld with a soft case. Select the matching model for its full chart.</p></div></div><div class="edition"><img src="art/models/my-lab-tamagotchi.webp" alt="My Lab Tamagotchi"><div><h3>My Lab Tamagotchi</h3><p>Released in Japan on November 7, 2026 for ¥9,900. Bandai US announced a December 2026 release for North America. A larger home unit with a horizontal screen and three AAA batteries. It has a research log and garden in place of a handheld’s egg-to-adult chart: you meet Tamas there, you do not raise them.</p></div></div><h3>How My Lab plays</h3><ul class="sheet-list"><li><b>Egg Hunt and Tama Search.</b> Collect food in the Egg Hunt, then take it to a field on a Tama Search. The field and the food decide which of the 150+ Tamas you meet.</li><li><b>Docking Simulator.</b> Pick three Tamas registered in the research log and preview what their offspring could look like. A saved result is what Neon Planets receives as Special Food.</li><li><b>Minigames and crafting.</b> 20+ minigames, some for research and some that earn Gotchi Points, which buy materials for toys and planet decorations. Sending an item makes it available to buy in the handheld’s Shop. You keep it in My Lab.</li><li><b>Garden.</b> Holds six Tamas. A Neon Planets adult released there cannot return.</li></ul><h3>What each handheld can do with My Lab</h3><p class="sheet-p">All seven handhelds can receive crafted items and play with Tamas in the garden; a match there can produce an egg on the handheld. Only Neon Planets can also receive Special Food and release adults into the garden. My Lab never sends a Tama to a handheld.</p><p class="sheet-p">Special Food arrives only while your Neon Tama is an adult. Accepting it starts a new egg, and the current adult goes to its field or to the garden. Raising the new baby as instructed can produce the simulated Tama, but it is not guaranteed.</p><div class="compare-actions">' +
      packed('lab-search', 'field', 'land', 'Tama Search table', 'primary') +
      action('gene-list', 'Neon gene routes', 'text-link') +
      '</div>' +
      refs('shinako', 'glacier', 'neon', 'labproduct', 'labjp', 'labna', 'mylab', 'labsearch', 'labreview'),
  );
}
function showGenes(fid = null) {
  const list = ATLAS.genes.filter((g) => !fid || g.field === fid);
  showSheet(
    'Neon gene routes',
    '<p class="sheet-p">The community chart identifies 22 additional adult routes tied to genes. Choose a planet, then open a portrait to see its Young branch and the My Lab Special Food instructions. My Lab also shows where each one turns up in its <button type="button" class="text-link" data-action="lab-search" data-field="land">Tama Search</button>.</p><div class="route-tabs">' +
      packed('gene-list', 'field', 'all', 'All 22', 'choice' + (!fid ? ' active' : ''), selected(!fid)) +
      ['cosmic', 'newtama', 'tama']
        .map((f) => packed('gene-list', 'field', f, HABITATS[f].short, 'choice' + (fid === f ? ' active' : ''), selected(fid === f)))
        .join('') +
      '</div><div class="special-list">' +
      list
        .map((g) =>
          imgButton(
            g.id,
            g.field,
            ATLAS.fields[g.field].branches.findIndex((b) => b.id === g.branch),
            null,
            nimg(g.id) + '<span>' + esc(nm(g.id)) + '<small class="tier">' + HABITATS[g.field].short + '</small></span>',
            'special-button',
          ),
        )
        .join('') +
      '</div>' +
      refs('mylab') +
      '<div class="source-links">' +
      sourceLink(ATLAS.neonSources['neon-firmware'], '22 reported gene outcomes') +
      '</div>',
  );
}
// Choose your model stays simple, by the owner's decision of December 11, 2026: each shell is its product photo, its
// name and "Starts on …" on a plain card, with the current model highlighted. The owner found the busier look, with each
// shell's field landscape behind it, cluttered. The Shell simulators picker (sim-hub.js) opens the same way and offers
// the landscapes only as a layout a visitor chooses; this sheet has no such choice. Add no field landscapes
// (habitatPreview), scenery, background pictures, colours per shell or extra lines, and ask the owner before changing how
// this sheet looks (HANDOFF.md, "Choose your model stays simple"). check_model_picker_simple in tools/check-site.py
// enforces it.
function showModelPicker() {
  showSheet(
    'Choose your model',
    '<div class="mode-grid">' +
      MODELS.map((m) =>
        packed(
          'model',
          'id',
          m.id,
          modelImage(m) + '<span><strong>' + m.name + '</strong><small>Starts on ' + labelField(m.start) + '</small></span>',
          '',
          selected(m.id === state.model),
        ),
      ).join('') +
      '</div><div class="compare-actions">' +
      action('editions', 'Special editions &amp; My Lab', 'text-link') +
      '</div>',
  );
}
function renderResults() {
  const div = document.getElementById('results');
  if (div) {
    div.innerHTML = characterResults();
    if (!atCharacterSheet()) rememberHash();
  }
}
function updateView(view, scroll = true) {
  state.view = view;
  rememberHash();
  renderPage();
  if (scroll) window.scrollTo(0, 0);
}
function focusAfterRender(el) {
  if (!el || el.tagName === 'INPUT') return;
  const name = el.dataset.action || el.dataset.change;
  if (!name) return;
  const k = el.dataset.action ? 'data-action' : 'data-change';
  const candidates = [...guide.querySelectorAll('[' + k + '="' + name + '"]')];
  const replacement =
    candidates.find((c) => ['id', 'index', 'n'].every((a) => !el.dataset[a] || c.dataset[a] === el.dataset[a])) || candidates[0];
  if (replacement) replacement.focus({ preventScroll: true });
}
document.querySelector('.skip-link').addEventListener('click', (e) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  const main = document.getElementById('content');
  main.focus({ preventScroll: true });
  main.scrollIntoView({ block: 'start' });
});
document.addEventListener('click', (e) => {
  if (sheet.open && e.target.closest('a[data-dismiss-sheet]')) closeSheet();
  const result = e.target.closest('#lookup-results a.lookup-result');
  if (result && !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
    history.replaceState({ ...history.state, searchResult: result.hash, searchCharacter: result.dataset.action === 'detail' ? result.dataset.id : null }, '');
  }
  const a = e.target.closest('[data-action]');
  if (!a) return;
  const d = a.dataset;
  if (d.action.startsWith('play-')) {
    playClick(a, e);
    return;
  }
  if (d.action.startsWith('my-')) {
    trackerClick(a);
    return;
  }
  if (d.action.startsWith('fun-')) {
    funClick(a);
    return;
  }
  if (d.action.startsWith('card-')) {
    cardClick(a);
    return;
  }
  if (d.action.startsWith('arc-')) {
    arcadeClick(a);
    return;
  }
  if (d.action.startsWith('code-')) {
    codesClick(a);
    return;
  }
  if (d.action.startsWith('sim-')) {
    simHub.click(a);
    return;
  }
  if (d.action.startsWith('acct-')) {
    account.click(a);
    return;
  }
  if (d.action.startsWith('jr-') && !(sheet.open && sheet.contains(a) && ['jr-levels', 'jr-missions'].includes(d.action))) {
    journeyClick(a);
    return;
  }
  if (
    sheet.open &&
    sheet.contains(a) &&
    ['detail', 'editions', 'care', 'snacks', 'gene-list', 'model-info', 'source-item', 'lab-search', 'jr-levels', 'jr-missions'].includes(d.action) &&
    !(d.action === 'gene-list' && d.field) &&
    !(d.action === 'lab-search' && sheetBody.querySelector('.lab-tabs'))
  ) {
    const trigger = [...sheetBody.querySelectorAll('[data-action]')].indexOf(a);
    sheetHistory.push({ html: sheetBody.innerHTML, id: state.detail, route: state.detailRoute, scroll: sheet.scrollTop, trigger });
  }
  switch (d.action) {
    case 'close':
      closeSheet();
      return;
    case 'nav-more':
      e.preventDefault();
      showMore();
      return;
    case 'sheet-back': {
      const previous = sheetHistory.pop();
      if (!previous) return;
      if (previous.restore) return previous.restore();
      sheetBody.innerHTML = previous.html;
      state.detail = previous.id;
      state.detailRoute = previous.route;
      const saveButton = sheetBody.querySelector('[data-action="save"]');
      if (saveButton) {
        saveButton.textContent = saved.has(state.detail) ? '★ Saved character' : '☆ Save character';
        saveButton.setAttribute('aria-pressed', String(saved.has(state.detail)));
      }
      const trigger = sheetBody.querySelectorAll('[data-action]')[previous.trigger] || sheetBody.querySelector('.close');
      trigger.focus({ preventScroll: true });
      sheet.scrollTop = previous.scroll;
      return;
    }
    case 'dismiss-start':
      try {
        localStorage.setItem('paradise-start-dismissed', '1');
      } catch {}
      document.querySelector('.start-card')?.remove();
      return;
    case 'sources':
      showSources();
      return;
    case 'model-sources':
      showSources(true);
      return;
    case 'models':
      showModelPicker();
      return;
    case 'model': {
      const fromSheet = sheet.open;
      closeSheet();
      selectModel(d.id);
      rememberModel(d.id);
      rerender();
      if (fromSheet) {
        guide.querySelector('.compact-model')?.focus({ preventScroll: true });
      } else focusAfterRender(a);
      broadcast(
        modelsById[d.id].name +
          (state.view === 'play'
            ? ' play and care guide'
            : state.view === 'find-food'
              ? ' food sources'
              : state.view === 'foods'
                ? ' food cells'
                : ' growth chart'),
      );
      return;
    }
    case 'open-model':
      closeSheet();
      selectModel(d.id);
      rememberModel(d.id);
      updateView('growth');
      return;
    case 'field':
      state.field = d.id;
      state.branch = 0;
      state.foodTarget = '';
      rerender();
      focusAfterRender(a);
      return;
    case 'branch':
      state.branch = Number(d.index);
      state.foodTarget = '';
      rerender();
      focusAfterRender(a);
      return;
    case 'jump-branch':
      state.branch = Number(d.index);
      state.layout = 'guided';
      rerender();
      guide.querySelector('.branch.active').focus({ preventScroll: true });
      return;
    case 'layout':
      state.layout = d.id;
      rerender();
      focusAfterRender(a);
      return;
    case 'source-item':
      showFoodSource(d.field, d.id);
      return;
    case 'source-method':
      state.sourceMethod = d.id;
      rerender();
      focusAfterRender(a);
      return;
    case 'source-area':
      state.sourceAll = d.id === 'all';
      if (!state.sourceAll) {
        state.field = d.id;
        state.branch = 0;
        state.foodTarget = '';
      }
      rerender();
      focusAfterRender(a);
      return;
    case 'reset-finder':
      state.sourceQuery = '';
      state.sourceMethod = 'all';
      state.sourceAll = true;
      rerender();
      guide.querySelector('[data-input="source-query"]').focus({ preventScroll: true });
      return;
    case 'food-add':
    case 'food-reset':
    case 'food-undo':
    case 'food-reading':
      changeServing(d.action, d.id, a);
      return;
    case 'detail':
      if (a.tagName === 'A') {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (a === result) {
          history.pushState({ fromGuideSearch: state.searchScope, searchModel: state.model }, '', a.href);
        } else if (a.classList.contains('diary-art')) {
          history.replaceState({ diaryRow: Number(d.row) }, '');
          history.pushState({ fromDiary: true }, '', a.href);
          applyHash();
          return;
        }
      }
      openDetail(d, a.classList.contains('character-card') && !sheet.open);
      return;
    case 'copy-route': {
      const url = new URL(d.path, document.querySelector('link[rel="canonical"]').href).href;
      const selectLink = () => {
        if (!a.isConnected) return;
        let input = a.parentElement.querySelector('.share-box');
        if (!input) {
          input = document.createElement('input');
          input.className = 'share-box';
          input.type = 'url';
          input.readOnly = true;
          input.setAttribute('aria-label', 'Character route link to copy');
          a.after(input);
        }
        input.value = url;
        input.focus();
        input.select();
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          a.textContent = 'Link copied';
          broadcast('Character route link copied');
        }, selectLink);
      } else selectLink();
      return;
    }
    case 'detail-route': {
      routeDetail(state.detail, Number(d.index));
      if (sheetDetailOpen && history.state?.sheetDetail) history.replaceState({ ...history.state, sheetDetail: { id: state.detail, route: state.detailRoute } }, '');
      if (!sheetHistory.length && atCharacterSheet()) {
        const path = sheetBody.querySelector('[data-action="copy-route"]').dataset.path;
        history.replaceState(history.state, '', path);
      }
      const choice = sheetBody.querySelector('[data-action="detail-route"][data-index="' + state.detailRoute + '"]');
      const fold = choice?.closest('details');
      if (fold) fold.open = true;
      choice?.focus();
      return;
    }
    case 'save': {
      const id = state.detail;
      if (saved.has(id)) saved.delete(id);
      else saved.add(id);
      let persist = true;
      try {
        localStorage.setItem('paradise-field-guide-favorites-v1', JSON.stringify([...saved]));
      } catch {
        persist = false;
      }
      a.textContent = saved.has(id) ? '★ Saved character' : '☆ Save character';
      a.setAttribute('aria-pressed', String(saved.has(id)));
      if (state.view === 'characters') {
        const t = guide.querySelector('[data-action="only-saved"]');
        if (t) t.textContent = 'Saved (' + saved.size + ')';
        renderResults();
      }
      broadcast((saved.has(id) ? 'Saved ' : 'Removed ') + nm(id) + (persist ? '' : ' for this visit'));
      return;
    }
    case 'show-route': {
      const r = groups.get(state.detail)[state.detailRoute];
      if (!r.field) return;
      const m = modelForFood(r.field, r.lockedModel);
      closeSheet();
      selectModel(m);
      state.field = r.field;
      state.branch = r.branch ?? 0;
      state.foodTarget = '';
      state.layout = 'guided';
      updateView('growth', false);
      document.getElementById('chart').scrollIntoView({ block: 'start' });
      return;
    }
    case 'model-info':
      showModelInfo();
      return;
    case 'editions':
      showEditions();
      return;
    case 'compare-this':
      closeSheet();
      state.left = state.model;
      state.right = MODELS.find((m) => m.id !== state.left && (m.id === 'neon' || state.left === 'neon')).id;
      state.compareLayout = 'pair';
      updateView('compare');
      return;
    case 'lab-search':
      showTamaSearch(d.field);
      return;
    case 'jr-levels':
    case 'jr-missions':
      journeyClick(a);
      return;
    case 'gene-list':
      showGenes(d.field && d.field !== 'all' ? d.field : null);
      return;
    case 'care':
      showCare();
      return;
    case 'snacks':
      showSnacks();
      return;
    case 'predict':
      showPredictor();
      return;
    case 'egg':
      showSheet(
        'Egg and Baby',
        '<p class="sheet-p">An Egg Bang starts a new planet and hatches Babymarutchi. After raising an adult, use <b>Lab Mode › Help › New Tama</b> to breed or start a new egg. Breeding can pass the parents’ appearance traits to the next generation.</p><h3>First character</h3>' +
          imgButton(ATLAS.baby, null, null, null, nimg(ATLAS.baby) + nm(ATLAS.baby), 'special-button') +
          refs('faq', 'how'),
      );
      return;
    case 'coverage-note':
      showSheet(
        'Unlocks, linking & compatibility',
        '<p class="sheet-p">On the six field-based shells, a new generation opens the second field at Planet Level 4. The third field opens at Level 6. On Pink, Blue, Purple and Jade, raise a second adult. On Orange and White, Paradise Tools lists a new generation after the first field switch. The Japanese Paradise Complete Guide lists another adult. Switch during Baby or Kid. Once Young starts, its field is fixed.</p><h3>Neon Planets</h3><p class="sheet-p">Start on Cosmic Planet, then unlock New Tamagotchi Planet and finally Tamagotchi Planet. Their curated rosters have separate Young and adult routes.</p><h3>Linking and compatibility</h3><ul class="sheet-list"><li>Every Paradise device can connect with every other one, but the games you can play depend on the shell. Item sending and the Playdate menu work on all of them.</li><li>Link minigames are not available on Pink Land, Blue Water, Purple Sky or Jade Forest.</li><li>An item added with a newer shell cannot be sent to a shell released before it. Characters added with Jade Forest cannot be scanned on Pink Land, Blue Water or Purple Sky.</li><li>Paradise cannot connect to Tamagotchi Uni, Original Tamagotchi or Tamagotchi Connection.</li><li>You only raise characters from your own shell’s fields, even when breeding by connection.</li></ul><h3>My Lab Tamagotchi</h3><ul class="sheet-list"><li>It connects to any Paradise shell, but not to in-store Lab Tamas or another My Lab.</li><li>Special Food and the Lab need a Neon Planets shell on the other side.</li><li>The Lab garden holds six adults. A seventh swaps with one inside, and released Tamas cannot come back.</li><li>Items travel only from My Lab to Paradise. Items and Gotchi Points cannot go the other way.</li><li>Remove the star-shaped dial part of a Paradise case before connecting.</li></ul><h3>Good to know</h3><ul class="sheet-list"><li>One Tama Field holds four released Tamas, or eight after the expansion on Orange Tropics, White Glacier and later shells. When it is full, the earliest one leaves. Released Tamas cannot be cared for.</li><li>You can breed with a single device: hold the zoom dial, then Help › New Tama › Breed.</li><li>A SHOP CODE can be reused, including on several devices.</li><li>A new battery lasts about 10 hours of play.</li></ul><div class="source-links">' +
          sourceLink('https://tamagotchi-official.com/us/series/paradise/faq/', 'Bandai · English Paradise FAQ') +
          '</div>' +
          refs('faqjp', 'levels', 'menuLevels', 'jpLevels', 'neon'),
      );
      return;
    case 'compare-layout':
      state.compareLayout = d.id;
      rerender();
      focusAfterRender(a);
      return;
    case 'diff':
      state.differences = !state.differences;
      rerender();
      focusAfterRender(a);
      return;
    case 'only-saved':
      state.savedOnly = !state.savedOnly;
      state.page = 0;
      rerender();
      focusAfterRender(a);
      return;
    case 'clear-index':
      readIndexAddress('all', new URLSearchParams());
      rerender();
      guide.querySelector('input').focus({ preventScroll: true });
      return;
    case 'page':
      state.page = Number(d.n);
      renderResults();
      guide.querySelector('.character-card')?.focus({ preventScroll: true });
      document.getElementById('results').scrollIntoView({ block: 'start' });
      return;
  }
});
document.addEventListener('input', (e) => {
  if (e.target.dataset.input === 'guide-query') {
    state.searchQuery = e.target.value;
    rememberHash();
    updateLookupResults();
    return;
  }
  if (e.target.dataset.playInput) {
    playInput(e.target);
    return;
  }
  if (e.target.dataset.count) {
    const key = e.target.dataset.count;
    careCounts[key] = Math.min(CARE_MAX[key] ?? Infinity, Math.max(0, Math.floor(Number(e.target.value) || 0)));
    const output = document.getElementById('predicted');
    if (output) output.innerHTML = predictionResult();
    return;
  }
  if (e.target.dataset.input === 'code-query') {
    codesInput(e.target.value);
    return;
  }
  if (e.target.dataset.input === 'source-query') {
    state.sourceQuery = e.target.value;
    rememberHash();
    guide.querySelector('.guide-tabs [aria-current="page"]').href = currentFinderAddress();
    const results = document.getElementById('finder-results');
    if (results) results.innerHTML = finderResults();
    return;
  }
  if (e.target.dataset.input === 'query') {
    state.query = e.target.value;
    state.page = 0;
    renderResults();
  }
});
document.addEventListener('change', (e) => {
  if (e.target.dataset.playControl) {
    playChange(e.target);
    return;
  }
  const k = e.target.dataset.change;
  if (!k) return;
  if (k === 'searchScope') {
    state.searchScope = e.target.value;
    if (Object.hasOwn(modelsById, state.searchScope)) {
      selectModel(state.searchScope);
      rememberModel(state.searchScope);
    }
    rememberHash();
    updateLookupResults();
    return;
  } else if (k === 'codeModel' && Object.hasOwn(modelsById, e.target.value)) {
    codesState.model = e.target.value;
  } else if (k === 'left' || k === 'right') {
    const other = k === 'left' ? 'right' : 'left',
      old = state[k];
    state[k] = e.target.value;
    if (state[other] === state[k]) state[other] = old;
  } else if (k === 'foodTarget') {
    const target = e.target.value;
    const i = ATLAS.fields[state.field].branches.findIndex((b) => b.adults.includes(target));
    state.foodTarget = i >= 0 ? target : '';
    if (i >= 0) state.branch = i;
  } else if (['indexModel', 'indexField', 'indexStage'].includes(k)) {
    state[k] = e.target.value;
    state.page = 0;
    if (k === 'indexModel' && state.indexModel !== 'all' && !modelsById[state.indexModel].fields.includes(state.indexField))
      state.indexField = 'all';
  }
  rerender();
  focusAfterRender(e.target);
});
document.addEventListener('submit', (e) => {
  if (!e.target.matches('[data-guide-search]')) return;
  e.preventDefault();
  location.hash = searchAddress(state.model, e.target.querySelector('input').value.trim());
});
// The New here? card is kept as the visitor left it. (This event does not travel up the page, so it is caught on
// the way down.)
document.addEventListener(
  'toggle',
  (e) => {
    if (e.target.matches?.('.start-card')) startOpen = e.target.open;
  },
  true,
);
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) closeSheet();
});
// A new address (Back, Forward or a link) closes the sheet, and the sheet's close event comes a moment later, when the
// address may have moved on again: Back then Forward onto a character opened from Guide Search was taken for the
// visitor closing that sheet, and the guide went back to the search page. Such a close only puts focus back.
let sheetClosedByAddress = false;
sheet.addEventListener('close', () => {
  const byAddress = sheetClosedByAddress;
  sheetClosedByAddress = false;
  // A close event that arrives after Forward has opened the sheet again belongs to the sheet Back closed: leave it.
  if (sheet.open) return;
  const ownEntry = sheetDetailOpen;
  sheetDetailOpen = false;
  if (!byAddress) {
    if (closePlayDestination()) return;
    // Closed by hand: take its history entry away again, so the next Back leaves the page as before.
    if (ownEntry && history.state?.sheetDetail) takeSheetEntryBack();
    if (atCharacterSheet() && (state.view === 'characters' || history.state?.fromGuideSearch)) {
      if (history.state?.fromCharacterIndex || history.state?.fromDiary || history.state?.fromGuideSearch) {
        returnFocus = null;
        history.back();
        return;
      }
      rememberHash();
    }
  }
  if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
});
// history.back() arrives later. If the visitor (or a link) changes the address first, that late Back used to undo the new
// address: closing a character on Growth and going straight to another chart stayed on the old chart (December 12).
// The detail shares the chart's address. Keep intervening fragment visits in order and put them back on top of
// the chart when its original entry is reached, so Back and Forward still visit every chart.
let sheetBack = null;
function takeSheetEntryBack() {
  clearTimeout(sheetBack?.timer);
  sheetBack = { from: location.href, marked: history.state?.sheetParent, visits: [], timer: setTimeout(() => { sheetBack = null; }, 2000) };
  history.back();
}
window.addEventListener('popstate', () => {
  if (sheetBack) {
    if (location.href !== sheetBack.from || (sheetBack.marked && !history.state?.sheetParent)) {
      sheetBack.visits.push(location.href);
      return;
    }
    const visits = sheetBack.visits;
    clearTimeout(sheetBack.timer);
    sheetBack = null;
    if (visits.length) {
      for (const url of visits) location.assign(url);
      return;
    }
  }
  const entry = history.state?.sheetDetail;
  if (sheetDetailOpen && !entry && sheet.open) {
    // Back from a character opened on a page: close it and stay on the page.
    sheetClosedByAddress = true;
    closeSheet();
  } else if (entry && !sheet.open) {
    // Forward (or Back from a page a link inside it opened): open it again, once the page for the address is drawn.
    const hash = location.hash;
    setTimeout(() => {
      if (sheet.open || location.hash !== hash || history.state?.sheetDetail?.id !== entry.id || !groups.get(entry.id)) return;
      routeDetail(entry.id, Math.min(entry.route || 0, groups.get(entry.id).length - 1));
      sheetDetailOpen = true;
    }, 0);
  }
});
window.addEventListener('hashchange', () => {
  const fromFeedingTab = document.activeElement?.closest('.guide-tabs');
  if (sheet.open) sheetClosedByAddress = true;
  closeSheet();
  applyHash();
  if (state.view === 'search' && history.state?.searchResult) {
    const links = [...guide.querySelectorAll('#lookup-results a.lookup-result')];
    const result = links.find(link => link.hash === history.state.searchResult) ||
      links.find(link => link.dataset.action === 'detail' && link.dataset.id === history.state.searchCharacter);
    if (result) {
      const fold = result.closest('details');
      if (fold) fold.open = true;
      result.focus();
      return;
    }
  }
  if (state.view === 'play' && focusPlayLaunch(history.state?.playLaunch)) return;
  if (state.view === 'card' && cardJump()) return;
  if (state.view === 'tama' && Number.isInteger(history.state?.diaryRow) && restoreDiaryRow(history.state.diaryRow)) return;
  if (state.view === 'characters' && !sheet.open && history.state?.indexCard) {
    const card = guide.querySelector('.character-card[data-id="' + CSS.escape(history.state.indexCard) + '"]');
    (card || guide.querySelector('.character-card') || guide.querySelector('[data-input="query"]'))?.focus();
    return;
  }
  if (fromFeedingTab) guide.querySelector('.guide-tabs [aria-current="page"]')?.focus({ preventScroll: true });
  if (location.hash !== '#content') window.scrollTo(0, 0);
});
applyHash(true);
if (state.view === 'card') cardJump();

(() => {
  const root = document.documentElement,
    btn = document.getElementById('theme-toggle');
  if (!btn) return;
  const paint = () => {
    const dark = root.dataset.theme === 'dark';
    btn.innerHTML = ic(dark ? 'sun' : 'moon') + ' ' + (dark ? 'Light mode' : 'Dark mode');
    btn.setAttribute('aria-pressed', String(dark));
  };
  btn.addEventListener('click', () => {
    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try {
      localStorage.setItem('paradise-theme', next);
    } catch {}
    paint();
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let s = null;
    try {
      s = localStorage.getItem('paradise-theme');
    } catch {}
    if (!s) {
      root.dataset.theme = e.matches ? 'dark' : 'light';
      paint();
    }
  });
  paint();
})();
// Printing always uses the light look.
(() => {
  const root = document.documentElement;
  let saved = null;
  const before = () => {
    if (saved === null && root.dataset.theme === 'dark') {
      saved = 'dark';
      root.dataset.theme = 'light';
    }
  };
  const after = () => {
    if (saved !== null) root.dataset.theme = saved;
    saved = null;
  };
  addEventListener('beforeprint', before);
  addEventListener('afterprint', after);
  matchMedia('print').addEventListener('change', (e) => (e.matches ? before() : after()));
})();
