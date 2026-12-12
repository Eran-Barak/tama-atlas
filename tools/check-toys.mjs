// Outside Toy rules check for the shell simulators. No browser needed:
//
//     node tools/check-toys.mjs
//
// Loads the guide's data and dist/sim-core.js. It checks that:
//
//   - each shell's Lab Shop toy list keeps the sourced names, prices, sizes and lines
//     (GMMan's tama-paradise-items-list; the Tamagotchi Wiki item list), with the Level 3 toys gated;
//   - a field has four spots (eight on an expanded Orange, White or Neon field), a small toy takes one
//     and a large toy two side by side, and Place and Remove keep to those spots;
//   - an older save, written before spots, keeps its toys where they fit and puts the rest away;
//   - toys made in My Lab arrive as small toys and keep their spot.
//
// Ends with "problems: 0" when all is well. The browser check (tools/check-toys.py) covers the pictures and play.
import fs from 'node:fs';
const dist = new URL('../dist/', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, dist), 'utf8');
let src = ['meta.js', 'data.js', 'food-data.js', 'play-data.js', 'sim-data.js'].map(read).join('\n;');
src += ';const modelsById=Object.fromEntries(MODELS.map(m=>[m.id,m]));';
src += read('app.js').match(/function predictedTier[\s\S]*?\n}/)[0] + ';';
src += read('journey.js').match(/const MISSIONS = \[[\s\S]*?\n\];/)[0] + ';' + read('journey.js').match(/const PLANET_STEPS = \[[\s\S]*?\n\];/)[0];
const savedItems = new Map();
globalThis.localStorage = { getItem: (key) => savedItems.get(key) ?? null, setItem: (key, value) => savedItems.set(key, value) };
src += ';' + read('sim-core.js') + ';globalThis.T=TSIM;globalThis.pack=SIM_DATA;';
(0, eval)(src);

let problems = 0;
const bad = (...words) => {
  problems++;
  console.log('PROBLEM', ...words);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------- The catalog ----------
const keys = T.TOYS.map((r) => r[0]);
if (new Set(keys).size !== keys.length) bad('a toy is listed twice');
for (const [key, name, price, size, day, lines, level] of T.TOYS) {
  if (!key.startsWith('toy_') || !name) bad(key, 'needs a key and a name');
  if (!(price > 0)) bad(key, 'needs a price');
  if (size !== 1 && size !== 2) bad(key, 'takes one spot or two:', size);
  if (!(day >= 0 && day <= 5)) bad(key, 'day group', day);
  if (!/^[bjln]*$/.test(lines)) bad(key, 'lines', lines);
  if (level !== 2 && level !== 3) bad(key, 'unlock level', level);
}
// How many toys each shell's Lab Shop sells, and which wait for planet Level 3 (the Paradise manual, p. 11).
const FAMILY = { pink: [35, 12], blue: [35, 12], purple: [35, 12], jade: [40, 14], orange: [41, 17], white: [41, 17], neon: [41, 17] };
const LEVEL3 = { base: 'toy_ballpit toy_ferris toy_carousel', jade: 'toy_ballpit toy_ferris toy_carousel', late: 'toy_ballpit toy_iceferris toy_tcarousel', neon: 'toy_ballpit toy_iceferris toy_tcarousel' };
for (const shell of Object.keys(T.SHELLS)) {
  const s = T.start(shell),
    list = T.toysFor(s),
    [count, large] = FAMILY[shell] || [];
  if (list.length !== count || list.filter((r) => r[3] === 2).length !== large) bad(shell, 'toy list:', list.length, 'toys,', list.filter((r) => r[3] === 2).length, 'large; expected', count, large);
  const fw = T.SHELLS[shell].fw, roles = pack.fw[fw].roles;
  for (const key of [...list.map((r) => r[0]), 'toy_piano']) {
    if (!Number.isInteger(roles[key])) bad(shell, 'missing pack picture for', key);
  }
  const corrected = { water: [747, 773, 751, 765], jade: [904, 930, 908, 922],
    tropical: [1215, 1241, 1219, 1233], neon: [1427, 1453, 1431, 1445] };
  const actual = ['toy_pool', 'toy_stump', 'toy_hotspring', 'toy_ring'].map((key) => roles[key]);
  if (!same(actual, corrected[fw])) bad(shell, 'wrong pack pictures for Pool, Tree Stump, Hot Spring or Swim Ring', actual);
  const three = list.filter((r) => r[6] === 3).map((r) => r[0]).join(' ');
  if (three !== LEVEL3[T.SHELLS[shell].family]) bad(shell, 'Level 3 toys:', three);
  if (list.some((r) => r[0] === 'toy_piano')) bad(shell, 'the old Toy Piano is kept for saves only, not sold');
  // Planet Level 2 opens the toys; Level 3 the rides.
  s.planet.level = 1;
  if (T.shopRows(s, 'toys').length) bad(shell, 'toys on sale at planet Level 1');
  s.planet.level = 2;
  const two = T.shopRows(s, 'toys');
  if (two.some((r) => (T.toyRow(r.key) || [])[6] === 3) || two.length !== count - 3) bad(shell, 'Level 2 shop:', two.length);
  s.planet.level = 3;
  const all = T.shopRows(s, 'toys');
  if (all.length !== count) bad(shell, 'Level 3 shop:', all.length);
  if (all.some((r) => r.spots !== T.toySize(r.key))) bad(shell, 'a shop row shows the wrong size');
  // A toy bought leaves the shelf.
  s.toys.push(all[0].key);
  if (T.shopRows(s, 'toys').some((r) => r.key === all[0].key)) bad(shell, 'an owned toy is still for sale');
}
// Spot checks against GMMan's list (price, spots, lines).
const SOURCED = [
  ['toy_ball', 'Balance Ball', 200, 1, 'bj'],
  ['toy_tramp', 'Trampoline', 1500, 2, 'bjln'],
  ['toy_ferris', 'Ferris Wheel', 2000, 2, 'bj'],
  ['toy_bigball', 'Ball', 1800, 2, 'ln'],
  ['toy_icecastle', 'Ice Castle', 4600, 2, 'ln'],
  ['toy_ramen', 'Ramen Bowl', 300, 1, 'jln'],
  ['toy_hotspring', 'Hot Spring', 1126, 2, 'bjln'],
];
for (const [key, name, price, size, lines] of SOURCED) {
  const r = T.toyRow(key);
  if (!r || r[1] !== name || r[2] !== price || r[3] !== size || r[5] !== lines) bad(key, 'differs from the source:', JSON.stringify(r));
}

// ---------- Spots ----------
function field(shell, placed, owned = placed.filter(Boolean)) {
  const s = T.start(shell);
  s.planet.level = 10;
  s.toys = [...new Set(owned)];
  s.placed[s.field] = placed.slice();
  return s;
}
{
  const s = field('pink', []);
  if (T.toyLayout(s, s.field).length !== 4) bad('a field has four spots:', T.toyLayout(s, s.field).length);
  s.toys = ['toy_tramp', 'toy_ball', 'toy_horse', 'toy_pool', 'toy_bear'];
  if (!same(T.toyFree(s, s.field, 2), [0, 2]) || !same(T.toyFree(s, s.field, 1), [0, 1, 2, 3])) bad('free spots on an empty field');
  if (T.placeToy(s, s.field, 'toy_tramp', 1)) bad('a large toy was placed across two pairs');
  if (!T.placeToy(s, s.field, 'toy_tramp', 2)) bad('a large toy could not take the right pair');
  if (T.placeToy(s, s.field, 'toy_tramp', 0)) bad('one toy was placed twice');
  if (T.placeToy(s, s.field, 'toy_ball', 3)) bad('a small toy was placed on a large toy');
  if (!T.placeToy(s, s.field, 'toy_ball', 1)) bad('a small toy could not take a free spot');
  if (!same(T.toyFree(s, s.field, 2), [])) bad('a large toy still fits with three spots taken');
  if (T.placeToy(s, s.field, 'toy_pool', 0)) bad('a large toy was placed on a taken pair');
  if (!T.placeToy(s, s.field, 'toy_horse', 0)) bad('the last free spot was refused');
  if (T.placeToy(s, s.field, 'toy_bear', 0) || T.placeToy(s, s.field, 'toy_icecastle', 0)) bad('a full field took another toy, or a toy that was not bought');
  if (!same(T.toyLayout(s, s.field), ['toy_horse', 'toy_ball', 'toy_tramp', null])) bad('layout:', JSON.stringify(T.toyLayout(s, s.field)));
  if (!T.removeToy(s, s.field, 'toy_tramp') || !same(T.toyFree(s, s.field, 2), [2])) bad('Remove did not free the pair');
  if (T.removeToy(s, s.field, 'toy_tramp')) bad('a toy was removed twice');
  if (!s.toys.includes('toy_tramp')) bad('a toy put away is no longer owned');
}
// Orange, White and Neon fields can be expanded to eight spots (the Orange/White manual; Bandai's FAQ, "or later";
// the Neon manual, p. 25); the others keep four.
for (const [shell, slots] of [['orange', 8], ['white', 8], ['neon', 8], ['pink', 4], ['jade', 4]]) {
  const s = field(shell, []);
  s.expanded = [s.field];
  if (T.toyLayout(s, s.field).length !== slots) bad(shell, 'an expanded field has', T.toyLayout(s, s.field).length, 'spots');
}
// Saves from before spots: toys listed one after another, any size. They keep their place where it fits.
{
  const s = field('pink', ['toy_tramp', 'toy_ball', 'toy_pool', 'toy_horse']);
  if (!same(T.toyLayout(s, s.field), ['toy_tramp', null, 'toy_pool', null])) bad('an older save with large toys:', JSON.stringify(T.toyLayout(s, s.field)));
  const t = field('pink', ['toy_ball', 'toy_horse', 'toy_tramp']);
  if (!same(T.toyLayout(t, t.field), ['toy_ball', 'toy_horse', 'toy_tramp', null])) bad('an older save of small toys first:', JSON.stringify(T.toyLayout(t, t.field)));
  const u = field('pink', ['toy_ball', 'toy_horse', 'toy_bear', 'toy_balloon', 'toy_parasol', 'toy_piano']);
  if (!same(T.toyLayout(u, u.field), ['toy_ball', 'toy_horse', 'toy_bear', 'toy_balloon'])) bad('an older save with six small toys:', JSON.stringify(T.toyLayout(u, u.field)));
  T.removeToy(u, u.field, 'toy_bear');
  if (!same(u.placed[u.field], ['toy_ball', 'toy_horse', null, 'toy_balloon'])) bad('removing a toy brought back one that had been put away:', JSON.stringify(u.placed[u.field]));
  if (!u.toys.includes('toy_parasol') || !u.toys.includes('toy_piano')) bad('a toy put away from an older save is no longer owned');
}
// A toy made in My Lab is small and keeps its spot.
{
  const lab = 'lab:embedded_00a15540:2:4:Slide';
  const s = field('pink', [null, null, null, null], ['toy_tramp', lab]);
  if (T.toySize(lab) !== 1) bad('a crafted toy takes', T.toySize(lab), 'spots');
  if (!T.placeToy(s, s.field, lab, 3) || !T.placeToy(s, s.field, 'toy_tramp', 0)) bad('a crafted toy and a large toy could not share a field');
  if (!same(T.toyLayout(s, s.field), ['toy_tramp', null, null, lab])) bad('crafted toy layout:', JSON.stringify(T.toyLayout(s, s.field)));
}

console.log('toys: ' + T.TOYS.length + ' in the catalog');
console.log('problems: ' + problems);
process.exit(problems ? 1 : 0);
