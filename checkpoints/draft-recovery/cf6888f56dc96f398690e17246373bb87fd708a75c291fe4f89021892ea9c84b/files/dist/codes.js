'use strict';
// The Codes page (#codes): Lab codes from Tama Lab Stickers and, when codes-data.js lists any, shop codes.
// Each code is a card with the code on eight tiles. Visitors can tick the codes they have typed in.
// The ticks are saved in this browser only, under CODES_KEY. Never rename that key.

const CODES_KEY = 'paradise-codes-v1';
// tab: 'lab' or 'shop'. type: a key of CODE_FILTERS, used on the Shop tab. query: the search box.
const codesState = { tab: 'lab', type: 'all', query: '', model: '', hideDone: false };
let codesDone = new Set();
try {
  const stored = JSON.parse(localStorage.getItem(CODES_KEY) || '[]');
  if (Array.isArray(stored)) codesDone = new Set(stored.filter((c) => typeof c === 'string' && /^[0-9A-Z]{8}$/.test(c)));
} catch {}

/* ---------- Address: #codes/<lab or shop>/<filter>/<search words> ---------- */
function setCodesRoute(tab, type, query, params) {
  codesState.model = Object.hasOwn(modelsById, params.get('shell')) ? params.get('shell') : state.model;
  codesState.hideDone = params.get('hide') === 'done';
  codesState.tab = SHOP_CODES.length && tab !== 'lab' ? 'shop' : 'lab';
  codesState.type = codesState.tab === 'shop' && Object.hasOwn(CODE_FILTERS, type) ? type : 'all';
  try {
    codesState.query = decodeURIComponent(query || '');
  } catch {
    codesState.query = query || '';
  }
}
function codesPath() {
  const q = codesState.query.trim(),
    parts = [codesState.tab];
  if (q || codesState.type !== 'all') parts.push(codesState.type);
  if (q) parts.push(encodeURIComponent(q));
  const params = new URLSearchParams();
  if (codesState.tab === 'lab') params.set('shell', codesState.model);
  if (codesState.hideDone) params.set('hide', 'done');
  return parts.join('/') + (params.size ? '?' + params : '');
}

/* ---------- The two lists ---------- */
let labCodeList = null,
  shopCodeList = null;
// Each Lab code with the fields and planets its character lives in, taken from the growth charts.
function labCodes() {
  if (!labCodeList)
    labCodeList = LAB_CODES.map(([id, code]) => ({
      id,
      code,
      name: nm(id),
      homes: habitatIds.filter((fid) => groups.get(id).some((r) => r.field === fid)),
    })).sort((a, b) => a.name.localeCompare(b.name, 'en'));
  return labCodeList;
}
function shopCodes() {
  if (!shopCodeList) shopCodeList = SHOP_CODES.map(([code, name, price, type, extra]) => ({ code, name, price, type, ...extra }));
  return shopCodeList;
}
const codeSpaced = (code) => code.slice(0, 4) + ' ' + code.slice(4);
// For a code shown as plain text, without the tinted tiles: say which look-alikes are numbers.
const codeHint = (code) => [code.includes('0') ? '0 is zero' : '', code.includes('1') ? '1 is one' : ''].filter(Boolean).join(', ');
const codePrice = (gp) => gp.toLocaleString('en-US') + ' GP';
function labCodeNames(r) {
  return [...characterSearchNames(r.id), r.code, ...r.homes.map(labelField)];
}
function shopCodeNames(r) {
  return [r.name, r.code, CODE_TYPES[r.type][0], CODE_TYPES[r.type][1], r.also ? CODE_TYPES[r.also][1] : '', r.neon ? 'Neon Planets' : ''];
}

/* ---------- Pieces of a card ---------- */
// The code on eight tiles, in two groups of four. Number tiles are tinted, so a 0 or a 1 is never read as a letter.
function codeStrip(code, label) {
  return (
    '<span class="code-strip" role="img" aria-label="' +
    esc(label + ' ' + code.split('').join(' ')) +
    '">' +
    code
      .split('')
      .map((ch) => '<span class="' + (ch >= '0' && ch <= '9' ? 'num' : 'let') + '">' + ch + '</span>')
      .join('') +
    '</span>'
  );
}
function codeTick(code, name) {
  return packed(
    'code-done',
    'code',
    code,
    ic('check'),
    'code-tick',
    selected(codesDone.has(code)) + ' aria-label="' + esc('Done: ' + name) + '" title="Tick when you have typed it in"',
  );
}
function codeHome(fid) {
  return (
    '<span class="code-home"><span aria-hidden="true">+</span><img src="art/field-cells/' +
    fid +
    '.png" alt="" width="16" height="16" loading="lazy" decoding="async">' +
    esc(labelField(fid)) +
    '</span>'
  );
}
// Prefer the selected shell’s starting habitat when a character has several raising routes.
function labRoute(r) {
  const routes = groups.get(r.id);
  const model = modelsById[codesState.model];
  return routes.find((route) => route.field === model.start && compatible(route, model.id))
    || routes.find((route) => compatible(route, model.id))
    || routes[0];
}
function labCard(r, route) {
  const home = route.field;
  const others = r.homes.filter((fid) => fid !== home);
  const fallback = compatible(route, codesState.model) ? '' : 'Raise on ' + modelsById[routeModel(route, codesState.model)].name;
  return (
    '<div class="code-card' +
    (codesDone.has(r.code) ? ' done' : '') +
    '"><div class="code-top"><button type="button" class="code-who" ' +
    cardAttr(r.id, home, route.branch, route.tier) +
    '><span class="code-art" style="' +
    (home ? toneVars('tile', HABITATS[home].tone) : '') +
    '">' +
    nimg(r.id) +
    '</span><span class="code-text"><strong>' +
    softName(r.id) +
    '</strong>' +
    (fallback ? '<small>' + esc(fallback) + '</small>' : '') +
    (others.length ? '<small><span class="sr-only">Also lives in </span>' + others.map(codeHome).join('') + '</small>' : '') +
    '</span></button>' +
    codeTick(r.code, r.name) +
    '</div>' +
    codeStrip(r.code, 'Lab code') +
    '</div>'
  );
}
// A shop code: the item's picture if art/shop/ has one, or else the icon of its type.
function shopCard(r) {
  return (
    '<div class="code-card' +
    (codesDone.has(r.code) ? ' done' : '') +
    '"><div class="code-top"><div class="code-who"><span class="code-art t-' +
    r.type +
    '">' +
    (r.img ? '<img src="art/shop/' + esc(r.img) + '.png" alt="" loading="lazy" decoding="async">' : ic(CODE_TYPES[r.type][2])) +
    '</span><span class="code-text"><strong>' +
    esc(r.name) +
    '</strong><small>' +
    codePrice(r.price) +
    (r.neon ? '<span class="code-tag">Neon Planets</span>' : '') +
    '</small></span></div>' +
    codeTick(r.code, r.name) +
    '</div>' +
    codeStrip(r.code, 'Shop code') +
    (r.note ? '<p class="code-note">' + esc(r.note) + '</p>' : '') +
    '</div>'
  );
}
function codeGroup(picture, title, cards) {
  return (
    '<section class="code-group"><h3>' +
    picture +
    esc(title) +
    ' <span>' +
    cards.length +
    '</span></h3><div class="code-grid">' +
    cards.join('') +
    '</div></section>'
  );
}

/* ---------- The list under the search box: progress, a count, and the cards ---------- */
function codeParts() {
  const lab = codesState.tab === 'lab',
    all = lab ? labCodes() : shopCodes(),
    raw = codesState.query.trim(),
    q = searchKey(raw),
    types = CODE_FILTERS[codesState.type][1];
  const fits = (r) => lab || types.includes(r.type) || types.includes(r.also);
  const inFilter = all.filter(fits);
  const matches = () => inFilter.filter((r) => !q || matchRank(q, lab ? labCodeNames(r) : shopCodeNames(r)) < 3);
  let found = matches();
  if (q && !found.length) found = loosely(matches);
  const shown = codesState.hideDone ? found.filter((r) => !codesDone.has(r.code)) : found;
  const done = all.filter((r) => codesDone.has(r.code)).length;
  const progress =
    '<p>' +
    ic('check') +
    '<span><b>' +
    done +
    '</b> of ' +
    all.length +
    ' done</span></p><span class="code-meter" aria-hidden="true"><i style="width:' +
    Math.round((done / all.length) * 100) +
    '%"></i></span>' +
    (done || codesState.hideDone
      ? action('code-hide', 'Hide done', 'choice' + (codesState.hideDone ? ' active' : ''), selected(codesState.hideDone))
      : '');
  const count = shown.length === all.length ? '' : shown.length + ' of ' + all.length + ' shown';
  let results;
  if (!shown.length)
    results =
      '<div class="finder-empty"><strong>' +
      (found.length ? (q ? 'Matching codes are marked done.' : 'Every code here is done.') : 'No code matches “' + esc(raw) + '”.') +
      '</strong><p>' +
      (found.length ? 'Completed codes are hidden.' : 'Try a shorter name, or part of the code.') +
      '</p>' +
      (found.length ? action('code-hide', 'Show completed codes', 'text-link') : action('code-clear', 'Clear search', 'text-link')) +
      '</div>';
  else if (lab) {
    const byField = new Map();
    for (const r of shown) {
      const route = labRoute(r);
      if (!byField.has(route.field)) byField.set(route.field, []);
      byField.get(route.field).push(labCard(r, route));
    }
    results = habitatIds
      .map((fid) => {
        const cards = byField.get(fid) || [];
        return cards.length
          ? codeGroup(
              '<img src="art/field-cells/' + fid + '.png" alt="" width="26" height="26" loading="lazy" decoding="async">',
              titleField(fid),
              cards,
            )
          : '';
      })
      .join('');
    // A character that belongs to no single field (the baby, for one) would go last.
    const anywhere = byField.get(null) || [];
    if (anywhere.length) results += codeGroup(ic('egg'), 'Every field', anywhere);
  } else
    results = Object.keys(CODE_TYPES)
      .map((type) => {
        // An item with a second type sits under that one when its first type is filtered out.
        const cards = shown.filter((r) => (types.includes(r.type) ? r.type === type : r.also === type)).map(shopCard);
        return cards.length ? codeGroup(ic(CODE_TYPES[type][2]), CODE_TYPES[type][0], cards) : '';
      })
      .join('');
  return { progress, count, results };
}
// Redraws the list without touching the search box, so typing keeps its place.
function paintCodes() {
  const parts = codeParts(),
    set = (id, html) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    };
  set('code-progress', parts.progress);
  set('code-results', parts.results);
  const count = document.getElementById('code-count');
  if (count && count.textContent !== parts.count) count.textContent = parts.count;
}

/* ---------- The page ---------- */
function codeTab(tab, icon, label) {
  return (
    '<a href="#codes/' +
    tab +
    '"' +
    (codesState.tab === tab ? ' aria-current="page"' : '') +
    '>' +
    ic(icon) +
    ' ' +
    label +
    ' <span>' +
    (tab === 'lab' ? LAB_CODES : SHOP_CODES).length +
    '</span></a>'
  );
}
// The menu steps on the device, as a row of chips.
function codeSteps(steps) {
  return (
    '<div><strong>' +
    ic('pencil') +
    '<span>Type it in</span></strong><ol class="code-steps">' +
    steps.map((s) => '<li>' + esc(s) + '</li>').join(' ') +
    '</ol></div>'
  );
}
function codesPage() {
  const lab = codesState.tab === 'lab',
    parts = codeParts();
  const filters = lab
    ? '<label class="control"><span>Shell for raising routes</span><select data-change="codeModel">' +
      attrModelOptions(codesState.model) + '</select></label>'
    : '<div><strong>Show</strong><div class="finder-choices">' +
      Object.entries(CODE_FILTERS)
        .map(([id, [label]]) =>
          packed('code-type', 'id', id, esc(label), 'choice' + (id === codesState.type ? ' active' : ''), selected(id === codesState.type)),
        )
        .join('') +
      '</div></div>';
  const about = lab
    ? more(
        'About Lab codes',
        '<p>A Lab code comes on a <b>Tama Lab Sticker</b>. Bandai gives the stickers out with some devices at certain events and shops, while supplies last.</p>' +
          '<p>Typing one in shows more about that character’s Tama Cells, with hints for raising it. To see it again, open <b>Lab Log › Microscope › Collection</b>.</p>' +
          '<p>Bandai says a Lab code can be used more than once, and on more than one device. It also says characters added with Jade Forest cannot be scanned on Pink Land, Blue Water or Purple Sky.</p>' +
          '<p>This is a community list. Tamagotchi Center collected the codes. This guide copied them on December 5, 2026 and has not tried them on a device. The shell selector follows the raising routes in this guide’s growth charts. The list includes codes for every shell.</p>',
      ) + refs('labCodes', 'labSticker', 'faq')
    : more(
        'About shop codes',
        '<p>A shop code unlocks one item in the Lab shop. After that you can buy it there whenever you like, on any Paradise shell.</p>' +
          '<p>Nothing arrived? Check the code for typos, make sure you have enough Gotchi Points, and free up item space if it is full.</p>' +
          '<p>This is a community list. Tamagotchi Center collected the codes, names and prices, and marks some items Neon Planets. This guide copied them on December 5, 2026 and has not tried them on a device.</p>',
      ) + refs('shopCodes', 'faq');
  return (
    intro('Tamagotchi Paradise', 'Codes', 'Type a code into your Tamagotchi. Tick it off here.', 'key') +
    (SHOP_CODES.length
      ? '<nav class="guide-tabs code-tabs" aria-label="Kinds of code">' +
        codeTab('shop', 'bag', 'Shop codes') +
        codeTab('lab', 'scope', 'Lab codes') +
        '</nav>'
      : '') +
    '<section class="chart-panel finder-panel code-panel"><div class="chart-head"><div><div class="overline">' +
    (lab ? 'Tama Lab Stickers' : 'Lab shop') +
    '</div><h2>' +
    (lab ? 'Lab codes' : 'Shop codes') +
    '</h2></div><label class="control finder-search"><span>' +
    (lab ? 'Character or code' : 'Item or code') +
    '</span><input type="search" data-input="code-query" value="' +
    esc(codesState.query) +
    '" placeholder="' +
    (lab ? 'Try Mametchi' : 'Try Ramen') +
    '" autocomplete="off" autocapitalize="off" spellcheck="false"></label></div><div class="finder-controls code-how">' +
    codeSteps(lab ? ['Hold the Zoom dial', 'Lab Log', 'Microscope', 'Lab Code'] : ['Hold the Zoom dial', 'Shop', 'Shop Code']) +
    filters +
    '</div><div class="chart-body">' +
    facts(
      lab
        ? [
            ['bulb', 'Shows that character’s <b>Tama Cells</b>'],
            ['swap', 'Works again and again'],
            ['info', 'Green tiles are numbers. No code uses the letter O or I.'],
          ]
        : [
            ['bag', 'Unlocks the item in the shop'],
            ['tag', 'You still pay <b>Gotchi Points</b>'],
            ['swap', 'Works again, on any shell'],
          ],
      'chips',
    ) +
    '<div class="code-progress" id="code-progress">' +
    parts.progress +
    '</div><p class="finder-total" id="code-count" role="status">' +
    parts.count +
    '</p><div id="code-results">' +
    parts.results +
    '</div>' +
    about +
    '</div></section>'
  );
}

/* ---------- Taps and typing ---------- */
function codesInput(value) {
  codesState.query = value;
  rememberHash();
  paintCodes();
}
function codesClick(a) {
  const d = a.dataset;
  switch (d.action) {
    case 'code-done': {
      const row = (codesState.tab === 'lab' ? labCodes() : shopCodes()).find((r) => r.code === d.code);
      if (!row) return;
      const on = !codesDone.has(row.code);
      if (on) codesDone.add(row.code);
      else codesDone.delete(row.code);
      try {
        localStorage.setItem(CODES_KEY, JSON.stringify([...codesDone]));
      } catch {}
      paintCodes();
      // The card is redrawn, or gone if done codes are hidden: put the focus back somewhere sensible.
      const again = guide.querySelector('[data-action="code-done"][data-code="' + row.code + '"]');
      (again || guide.querySelector('[data-action="code-hide"]') || guide.querySelector('[data-input="code-query"]'))?.focus({
        preventScroll: true,
      });
      broadcast(row.name + (on ? ' ticked as done.' : ' is no longer ticked.'));
      return;
    }
    case 'code-hide':
      codesState.hideDone = !codesState.hideDone;
      rememberHash();
      paintCodes();
      (guide.querySelector('[data-action="code-hide"]') || guide.querySelector('[data-action="code-clear"]'))?.focus({
        preventScroll: true,
      });
      return;
    case 'code-type':
      if (!Object.hasOwn(CODE_FILTERS, d.id)) return;
      codesState.type = d.id;
      rerender();
      guide.querySelector('[data-action="code-type"][data-id="' + d.id + '"]')?.focus({ preventScroll: true });
      return;
    case 'code-clear':
      codesState.query = '';
      codesState.hideDone = false;
      rerender();
      guide.querySelector('[data-input="code-query"]')?.focus({ preventScroll: true });
      return;
  }
}

/* ---------- On a character's own sheet ---------- */
// Its Lab code on tiles, when the list has one, with a way to the full list.
function labCodeNote(id, model) {
  const row = LAB_CODES.find((r) => r[0] === id);
  if (!row) return '';
  return (
    '<div class="code-mini"><b>' +
    ic('key') +
    ' Lab code</b>' +
    codeStrip(row[1], 'Lab code') +
    '<a class="food-link" href="#codes/lab?shell=' + model + '" data-dismiss-sheet>All Lab codes</a></div>'
  );
}

/* ---------- Guide-wide search ---------- */
// One code by its character, item or the code itself, and the page by its topic.
function codeMatches(query, model) {
  const out = [],
    mark = (icon) => '<span class="answer-mark" aria-hidden="true">' + ic(icon) + '</span>';
  // A code only counts when four or more of its characters are typed, so short words do not match by accident.
  const rankOf = (names, code) => {
    const key = code.toLowerCase(),
      byCode = query.length < 4 ? 3 : key === query ? 0 : key.startsWith(query) ? 1 : key.includes(query) ? 2 : 3;
    return Math.min(matchRank(query, names), byCode);
  };
  let rank = matchRank(query, ['Lab codes', 'codes', 'Tama Lab Sticker', 'sticker', 'microscope', 'password']);
  if (rank < 3)
    out.push({
      rank,
      title: 'Lab codes',
      detail: LAB_CODES.length + ' codes from Tama Lab Stickers',
      image: mark('scope'),
      href: '#codes/lab?shell=' + model,
    });
  for (const r of labCodes()) {
    rank = rankOf(characterSearchNames(r.id), r.code);
    if (rank < 3)
      out.push({
        rank,
        title: r.name + ' · Lab code',
        detail: codeSpaced(r.code) + (codeHint(r.code) ? ' · ' + codeHint(r.code) : ''),
        image: nimg(r.id),
        href: '#codes/lab/all/' + encodeURIComponent(r.name) + '?shell=' + model,
      });
  }
  if (!SHOP_CODES.length) return out;
  rank = matchRank(query, ['Shop codes', 'codes', 'unlock', 'password']);
  if (rank < 3)
    out.push({ rank, title: 'Shop codes', detail: SHOP_CODES.length + ' codes for shop items', image: mark('bag'), href: '#codes/shop' });
  for (const r of shopCodes()) {
    rank = rankOf([r.name], r.code);
    if (rank < 3)
      out.push({
        rank,
        title: r.name + ' · Shop code',
        detail: codeSpaced(r.code) + ' · ' + codePrice(r.price),
        image: mark(CODE_TYPES[r.type][2]),
        href: '#codes/shop/all/' + encodeURIComponent(r.name),
      });
  }
  return out;
}
