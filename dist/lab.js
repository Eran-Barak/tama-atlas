'use strict';
// My Lab Tamagotchi: Tama Search table and its sheet.
// Source: Neo_Mametchi's "My Lab Tamagotchi: Tama Search" sheets (parts 1 to 4) and
// "Obtaining My Lab Exclusive Characters" sheet. Each search row matches one Young
// family's food on that field; the extra names are the My Lab exclusives the sheets
// place on that row. Rows are search groups, not growth branches.

const LAB_SEARCH_FIELDS = ['land', 'water', 'sky', 'forest', 'tropical', 'ice', 'cosmic', 'tama'];
// Chart row order differs from the growth chart on Sky and Ice.
const LAB_SEARCH_ORDER = {
  sky: ['flap-young', 'bumble-young', 'chirp-young', 'rocky-young'],
  ice: ['roar-young-ice', 'glide-young-ice', 'toddle-young-ice', 'float-young-ice'],
};
const LAB_SEARCH_EXTRAS = {
  'roar-young': ['shyontchi', 't-retchi'],
  'toddle-young': ['carbuclutchi'],
  'glide-young': ['plesiotchi'],
  'paddle-young': ['ammonotchi', 'platyputchi'],
  'flap-young': ['griffintchi', 'ptetchi'],
  'rocky-young': ['phoenitchi'],
  'roar-young-forest': ['kokokontchi'],
  'toddle-young-forest': ['luvkappatchi'],
  'sprout-young-forest': ['qilintchi'],
  'toddle-young-tropical': ['koalabutchi', 'gorimatchi'],
  'lick-young-tropical': ['meertchi'],
  'roar-young-ice': ['yukitytchi'],
  'toddle-young-ice': ['mothmothtchi'],
  'mech-young': ['zatchi', 'flatoohtchi'],
  'fluffy-young': ['shykutchi'],
  'tama-young': ['pooptchi', 'omarutchi'],
};
// Rare event when starting a Tama Search on that field. Tama Planet has none.
const LAB_SEARCH_RARE = {
  land: 'chodracotchi',
  water: 'mermarintchi',
  sky: 'yayacorntchi',
  forest: 'tatsutchi',
  tropical: 'manapatchi',
  ice: 'hobohorntchi',
  cosmic: 'mimimimitchi',
};
const LAB_SEARCH_URL = 'https://neomametchi-logs.freeforums.net/';

function labSearchRows(fid) {
  const branches = ATLAS.fields[fid].branches;
  const order = LAB_SEARCH_ORDER[fid] || branches.map((b) => b.id);
  return order.map((bid) => {
    const b = branches.find((x) => x.id === bid);
    const mixed = /no dominant/i.test(b.food);
    return {
      branch: bid,
      food: mixed ? 'Mixed food bowl' : b.food,
      sample: mixed ? '' : (b.foods || []).slice(0, 3).join(', '),
      ids: [...b.adults, ...(LAB_SEARCH_EXTRAS[bid] || [])],
    };
  });
}
// Every place a character turns up in Tama Search, as [{field, food, rare}].
const LAB_SEARCH_INDEX = (() => {
  const out = {};
  const add = (id, entry) => (out[id] = out[id] || []).push(entry);
  for (const fid of LAB_SEARCH_FIELDS) {
    for (const row of labSearchRows(fid)) for (const id of row.ids) add(id, { field: fid, food: row.food });
    if (LAB_SEARCH_RARE[fid]) add(LAB_SEARCH_RARE[fid], { field: fid, rare: true });
  }
  return out;
})();
const LAB_EXCLUSIVES = new Set(Object.values(LAB_SEARCH_EXTRAS).flat());

function labSearchNote(id) {
  const where = LAB_SEARCH_INDEX[id];
  if (!where) return '';
  const text = where
    .map((w) => esc(HABITATS[w.field].short) + (w.rare ? ' · rare event' : ' · ' + esc(w.food)))
    .join('; ');
  return (
    '<div class="note lab-note"><b>My Lab Tama Search</b> · ' +
    text +
    '.' +
    (LAB_EXCLUSIVES.has(id) ? ' A My Lab exclusive: on a handheld it is raised only on Neon Planets with Special Food.' : '') +
    ' ' +
    packed('lab-search', 'field', where[0].field, 'Open the Tama Search table', 'text-link') +
    '</div>'
  );
}

function showTamaSearch(fid = 'land') {
  if (!LAB_SEARCH_FIELDS.includes(fid)) fid = 'land';
  const tabs = LAB_SEARCH_FIELDS.map((f) =>
    packed('lab-search', 'field', f, esc(HABITATS[f].short), 'choice' + (f === fid ? ' active' : ''), selected(f === fid)),
  ).join('');
  const rows = labSearchRows(fid)
    .map(
      (row) =>
        '<div class="lab-row"><h3>' +
        esc(row.food) +
        (row.sample ? ' <small>' + esc(row.sample) + '</small>' : '') +
        '</h3><div class="lab-grid">' +
        row.ids
          .map((id) =>
            imgButton(
              id,
              LAB_EXCLUSIVES.has(id) ? genesById[id].field : fid,
              null,
              null,
              nimg(id) + '<span>' + esc(nm(id)) + (LAB_EXCLUSIVES.has(id) ? '<small class="tier">My Lab exclusive</small>' : '') + '</span>',
              'special-button lab-tama' + (LAB_EXCLUSIVES.has(id) ? ' lab-exclusive' : ''),
            ),
          )
          .join('') +
        '</div></div>',
    )
    .join('');
  const rare = LAB_SEARCH_RARE[fid];
  showSheet(
    'My Lab Tama Search',
    '<p class="sheet-p">On My Lab Tamagotchi, collect food in the Egg Hunt, then take it on a Tama Search. The field you search and the food you bring decide which Tamas you can meet. Each row lists the Tamas reported for one food on this field.</p><div class="route-tabs lab-tabs">' +
      tabs +
      '</div>' +
      rows +
      (rare
        ? '<h3>Rare event</h3><div class="special-list">' +
          imgButton(rare, null, null, null, nimg(rare) + '<span>' + esc(nm(rare)) + '<small class="tier">Sometimes appears when a Tama Search starts</small></span>', 'special-button') +
          '</div>'
        : '<p class="note">No rare event is shown for the Tamagotchi Planet search.</p>') +
      '<p class="note">These rows are search groups. They are not growth routes: a Tama found here can grow from a different Young on a handheld. The 22 My Lab exclusives are raised only on Neon Planets.</p>' +
      '<div class="compare-actions">' +
      action('gene-list', 'How to raise the exclusives on Neon', 'primary') +
      action('editions', 'About My Lab', 'text-link') +
      '</div><div class="source-links">' +
      sourceLink(LAB_SEARCH_URL, 'Neo_Mametchi · My Lab Tama Search sheets') +
      sourceLink(SOURCES.labproduct[2], SOURCES.labproduct[0]) +
      '</div>',
  );
}
