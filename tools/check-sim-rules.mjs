// Rules check for the shell simulators. No browser needed:
//
//     node tools/check-sim-rules.mjs
//
// Loads the guide's data and dist/sim-core.js, then raises a Tama on every shell several ways,
// one simulated minute at a time. It checks that:
//
//   - a Kid fed mostly one food cell becomes that cell's Young family, and mixed food the fourth one;
//   - a Young with no care mistakes and five full refills of each gauge becomes the family's best adult,
//     and the same Tama neglected ends as a Tama Star;
//   - the planet level rises as the guide's Planet Level table says (Kid 1, Young 2, first adult 3);
//   - a full life takes about 51 hours of game time (Baby 3.5 h awake, Kid 26 h, Young 24 h).
//
// Ends with "problems: 0" when all is well.
import fs from 'node:fs';
const dist = new URL('../dist/', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, dist), 'utf8');
let src = ['meta.js', 'data.js', 'food-data.js', 'play-data.js', 'sim-data.js'].map(read).join('\n;');
src += ';const modelsById=Object.fromEntries(MODELS.map(m=>[m.id,m]));';
src += read('app.js').match(/function predictedTier[\s\S]*?\n}/)[0] + ';';
src += read('journey.js').match(/const MISSIONS = \[[\s\S]*?\n\];/)[0] + ';' + read('journey.js').match(/const PLANET_STEPS = \[[\s\S]*?\n\];/)[0];
globalThis.localStorage = { getItem: () => null, setItem() {} };
src += ';' + read('sim-core.js') + ';globalThis.T=TSIM;globalThis.FC=FOOD_CELLS;globalThis.AT=ATLAS;globalThis.M=MODELS;globalThis.SD=SIM_DATA;globalThis.MB=modelsById;';
(0, eval)(src);

const ten = new Date();
ten.setHours(10, 0, 0, 0);
function raise(shell, care, cell) {
  const s = T.start(shell);
  s.boot = 2;
  s.clock = ten.getTime();
  T.newEgg(s);
  let guard = 0;
  while (!['adult', 'bb', 'dead'].includes(s.tama.stage) && guard++ < 12000) {
    T.advance(s, 1, false);
    const t = s.tama;
    if (care === 'none' || !T.awake(s)) continue;
    if (t.stage === 'baby' && t.ready) T.hatchKid(s);
    // A careful owner tops both gauges up whenever they are not full.
    if (t.hunger < 20) {
      if (t.stage === 'kid' && cell < 3) {
        const it = FC[t.field][cell].items[0];
        s.food[it.id] = 9;
        while (t.hunger < 20) T.feed(s, String(it.id));
      } else while (t.hunger < 20) T.feed(s, t.stage === 'baby' ? 'milk' : 'pellets');
    }
    if (t.happy < 20) T.played(s, 10, true);
    if (t.ill) T.cure(s);
    T.cleanPoop(s);
  }
  return s;
}
let problems = 0;
const fail = (line) => {
  problems++;
  console.log('PROBLEM', line);
};
// A star from a Tama that died at 30 or older saves a later Tama once. Bandai's notices of a fault in this
// feature list Pink/Blue/Purple/Jade (US) and also Orange/White (Japan); neither covers Neon.
// https://tamagotchi-official.com/us/series/paradise/news/01_1496/
// https://tamagotchi-official.com/jp/news/01_1496/
for (const shell of M.map((m) => m.id)) {
  const eligible = ['pink', 'blue', 'purple', 'jade', 'orange', 'white'].includes(shell);
  const makeDying = (s) => {
    const t = s.tama;
    t.dying = 'Hunger';
    t.dyingAt = 0;
  };
  for (const age of [29, 30]) {
    const original = T.start(shell);
    original.clock = ten.getTime();
    T.newEgg(original).stage = 'adult';
    original.stars = [{ id: AT.baby, age, smile: age >= 30 }];
    const s = JSON.parse(JSON.stringify(original)); // an old save has no rescueUsed field
    makeDying(s);
    T.advance(s, 1, false);
    const saved = eligible && age === 30;
    if (!!s.tama.dying === saved || !!s.stars[0].rescueUsed !== saved)
      fail(shell + ': unexpected rescue for star aged ' + age);
    if (saved) {
      const restored = JSON.parse(JSON.stringify(s));
      makeDying(restored);
      T.advance(restored, 1, false);
      if (!restored.tama.dying || !restored.stars[0].rescueUsed)
        fail(shell + ': consumed star rescued again after reload');
    }
  }
}
{
  const s = T.start('pink');
  s.clock = ten.getTime();
  const t = T.newEgg(s);
  t.stage = 'adult';
  t.born = s.clock - 30 * 1440 * 60000;
  T.die(s);
  T.newEgg(s).stage = 'adult';
  s.tama.dying = 'Hunger';
  T.advance(s, 1, false);
  if (s.tama.dying || s.stars[0].age !== 30 || !s.stars[0].rescueUsed)
    fail('Pink: a newly recorded 30-year star did not rescue the next Tama');
}
// Three sends before the recipient opens its shell: the last colour wins, even when it was also the first.
{
  const red = { key: 'lab:main:101:1:Red Fountain:t', name: 'Red Fountain' };
  const pink = { key: 'lab:main:101:2:Pink Fountain:t', name: 'Pink Fountain' };
  const slide = { key: 'lab:main:102:1:Red Slide:t', name: 'Red Slide' };
  const s = T.start('pink');
  for (const gift of [red, slide, pink, red]) T.sendGift(s.shell, gift);
  const deliveries = T.collectGifts(s);
  if (deliveries.length !== 2 || s.labShop['lab:main:101'] !== red.key || s.labShop['lab:main:102'] !== slide.key)
    fail('queued My Lab downloads should keep the last colour of each pattern');
}
// A pending Kid offer keeps the habitat whose four cells earned it, even across a move and a reload.
for (const shell of ['neon', 'pink']) {
  const s = T.start(shell);
  s.clock = ten.getTime();
  const [earned, visited] = M.find((m) => m.id === shell).fields;
  s.fields.push(visited);
  T.newEgg(s).stage = 'baby';
  T.advance(s, 4 * T.TUNE.cell, true);
  const offered = T.heading(s);
  if (offered !== AT.fields[earned].kid || !T.switchField(s, visited)) fail(shell + ': could not move after earning a Kid offer');
  const saved = JSON.stringify(s);
  for (const auto of [false, true]) {
    const restored = JSON.parse(saved), t = restored.tama;
    if (auto) { t.up = T.TUNE.babyAuto; T.advance(restored, 1, true); }
    else T.hatchKid(restored);
    if (t.stage !== 'kid' || t.id !== offered || t.field !== earned || restored.field !== earned || t.cells[earned] !== 4 || t.cells[visited])
      fail(shell + ': ' + (auto ? 'automatic' : 'accepted') + ' Kid differed from the earned habitat after a switch');
    if (!T.switchField(restored, visited) || t.id !== AT.fields[visited].kid) fail(shell + ': evolved Kid could not make its own later move');
  }
}
// Bandai's manual, p. 15: "Young and Adult Tamagotchi characters can't move." An egg, a Baby and a Kid can.
for (const shell of ['pink', 'orange', 'neon']) {
  const fields = M.find((m) => m.id === shell).fields;
  for (const stage of ['young', 'adult']) {
    const s = T.start(shell);
    s.fields.push(fields[1]);
    T.newEgg(s).stage = stage;
    if (T.switchField(s, fields[1]) || s.field !== fields[0]) fail(shell + ': a ' + stage + ' changed field');
  }
}
// Follow the alternate evolution and measure each gauge while Bbmarutchi is awake.
{
  const s = T.start('pink');
  s.clock = ten.getTime();
  const t = T.newEgg(s);
  t.stage = 'baby';
  t.up = T.TUNE.bb;
  // Hunger falls one rice ball at a time and Happy one step of twenty (the guide's minutes for each).
  const balls = T.riceBalls(t), happy = t.happy;
  for (let minute = 1; minute <= 10; minute++) {
    T.advance(s, 1, false);
    if (t.id !== AT.bb || T.riceBalls(t) !== balls - Math.floor(minute / 5) || t.happy !== happy - Math.floor(minute / 10)) {
      fail('Bbmarutchi: unexpected gauges at minute ' + minute + ' (' + T.riceBalls(t) + ' rice balls, ' + t.happy + ' Happy)');
      break;
    }
  }
}
// Hunger is six rice balls (Bandai's manual, the status screen). A saved game keeps it out of 20, in sixths. Milk,
// pellets and an ingredient fill one rice ball and a cooked meal all six (the Paradise Complete Guide's food list).
{
  const s = T.start('pink');
  s.clock = ten.getTime() + 2 * 3600000;
  const t = T.newEgg(s);
  if (T.BALLS !== 6 || T.riceBalls(t) !== 2) fail('rice balls: a new egg should start with two of six');
  t.stage = 'baby';
  t.hunger = 0;
  const seen = [];
  for (let k = 0; k < 6; k++) {
    if (!T.feed(s, 'milk').ok) fail('rice balls: a hungry Baby refused milk');
    seen.push(t.hunger);
  }
  if (seen.join() !== '3,7,10,13,17,20') fail('rice balls: six milks left Hunger at ' + seen.join() + ', expected 3,7,10,13,17,20');
  if (T.feed(s, 'milk').why !== 'full' || t.rice !== 1) fail('rice balls: a full Baby drank more, or the full gauge was not counted');
  t.stage = 'kid';
  t.hunger = 0;
  T.feed(s, 'pellets');
  const cell = FC[t.field][0],
    plain = cell.items.find((it) => it.type !== 'Prepared meal'),
    meal = Object.values(FC).flatMap((cells) => cells.flatMap((c) => c.items)).find((it) => it.type === 'Prepared meal');
  s.food[plain.id] = 1;
  T.feed(s, String(plain.id));
  if (T.riceBalls(t) !== 2) fail('rice balls: pellets and one ingredient should fill one each, got ' + T.riceBalls(t));
  if (meal) {
    s.food[meal.id] = 1;
    if (T.foodInfo(s, String(meal.id)).hunger !== 6) fail('rice balls: a cooked meal should fill all six');
  }
  // an older save, with Hunger anywhere from 0 to 20 and nothing about washing
  for (const [old, now] of [[0, 0], [1, 0], [2, 3], [5, 7], [8, 7], [9, 10], [12, 13], [16, 17], [19, 20], [20, 20]]) {
    t.hunger = old;
    delete t.washAt;
    Object.assign(t, { hue: 320, pastel: false });
    s.sets.colors = ['original', 'h320', 'h350'];
    const g = T.game('pink');
    if (g.tama.hunger !== now) fail('rice balls: an older save with Hunger ' + old + ' became ' + g.tama.hunger + ', expected ' + now);
    if (g.tama.washAt !== g.clock || T.dirty(g)) fail('dirt: an older save did not start out clean');
    if (!g.tama.pastel || g.sets.colors.join() !== 'original,p320,h350') fail('colours: an older pink dye was not counted as the pastel it is');
  }
  Object.assign(t, { hue: 0, pastel: false });
}
// Snacks: the device's prices (GMMan's item list) and the Paradise Complete Guide's Happy and effects.
{
  const want = { s_donut: [200, 10], s_pudding: [200, 10], s_cake: [300, 10], j_vivid: [3000, 1], j_pastel: [3000, 1], s_love: [3000, 5], s_randomjelly: [3000, 5], s_popcorn: [3000, 5],
    j_red: [5000, 1], j_blue: [5000, 1], j_green: [5000, 1], s_softserve: [3000, 5], s_tea: [3000, 20], j_pink: [5000, 1], j_sky: [5000, 1], j_purple: [5000, 1], s_cotton: [3000, 5], s_soda: [3000, 5] }; // prettier-ignore
  for (const [key, [price, happy]] of Object.entries(want)) {
    const row = T.SNACKS.find((r) => r[0] === key);
    if (!row || row[2] !== price || row[3] !== happy) fail('snacks: ' + key + ' should cost ' + price + ' and give ' + happy + ' Happy');
  }
  const fx = (key) => (T.SNACKS.find((r) => r[0] === key) || [])[5];
  if (fx('s_softserve') !== 'poop' || fx('s_soda') !== 'sparkle' || fx('s_tea') !== 'nap' || !['j_pink', 'j_sky', 'j_purple'].every((k) => /:pastel$/.test(fx(k)))) fail('snacks: an effect differs from the guide');
  const s = T.start('pink');
  s.clock = ten.getTime() + 2 * 3600000;
  const t = T.newEgg(s);
  t.stage = 'kid';
  // Large Soft Serve: "lots of poop". The next one comes at once, as a heap.
  s.snack.s_softserve = 1;
  T.snack(s, 's_softserve');
  T.advance(s, 3, false);
  if (s.poops.length !== 3 || t.heap) fail('snacks: Large Soft Serve left ' + s.poops.length + ' poops, expected a heap of three');
  // Sparkling Drink: the Tama sparkles for a while, then stops.
  s.snack.s_soda = 1;
  T.snack(s, 's_soda');
  if (!(t.sparkle > s.clock)) fail('snacks: Sparkling Drink left no sparkle');
  // The Golden Peach is a snack that takes one care mistake away and leaves both gauges alone (Bandai's research note
  // 17; Yuu's report: not an item for raising Happy). It earns no sun, and it is kept with the food, as before.
  Object.assign(t, { happy: 3, mistakes: 2, hunger: 7, sun: 0 });
  s.food.peach = 3;
  const ate = T.snack(s, 'peach');
  if (!ate.ok || !ate.forgave || t.happy !== 3 || t.mistakes !== 1 || s.food.peach !== 2 || t.hunger !== 7 || t.sun !== 0) fail('peach: it should take one care mistake away and leave Happy and Hunger alone');
  if (!T.feed(s, 'peach').ok || t.happy !== 3 || t.mistakes !== 0 || s.food.peach !== 1) fail('peach: an older menu entry that feeds it should still work');
  const spare = T.snack(s, 'peach');
  if (!spare.ok || spare.forgave || t.mistakes !== 0 || t.happy !== 3 || s.food.peach !== 0) fail('peach: with no care mistake it should be eaten and change nothing');
  t.happy = 20;
  if (T.snack(s, 'peach').ok) fail('peach: ate one that was not there');
}
// A Tama left unwashed looks dirty after a while, and a wash puts it right (Bandai's manual, Clean Tama; the time
// is the simulator's stand-in). An illness is five germs (Bandai's capture of the Cell screen).
{
  const s = T.start('pink');
  s.clock = ten.getTime() + 2 * 3600000;
  const t = T.newEgg(s);
  if (T.dirty(s)) fail('dirt: an egg is dirty');
  t.stage = 'kid';
  if (T.dirty(s)) fail('dirt: dirty straight away');
  s.clock += (T.TUNE.dirt - 1) * T.MIN;
  if (T.dirty(s)) fail('dirt: dirty a minute early');
  s.clock += T.MIN;
  if (!T.dirty(s)) fail('dirt: not dirty after ' + T.TUNE.dirt + ' minutes');
  t.asleep = false;
  if (!T.bath(s) || T.dirty(s)) fail('dirt: a wash did not clean it');
  if (T.TUNE.germs !== 5) fail('germs: an illness should be five germs');
}
for (const shell of M.map((m) => m.id)) {
  const shop = T.start(shell);
  const late = shell === 'orange' || shell === 'white';
  const firstSpecial = late ? 3 : 6;
  const shopSnack = () => T.shopRows(shop, 'snack').find((r) => r.key === 's_randomjelly');
  shop.planet.level = firstSpecial - 1;
  if (shopSnack()) fail(shell + ': random snack available a level early');
  shop.planet.level = firstSpecial;
  const name = shell === 'jade' || late ? 'Random Boba' : 'Random Jelly';
  if (shopSnack()?.name !== name) fail(shell + ': expected ' + name + ' at level ' + firstSpecial);
  if (shell === 'jade' || late) {
    // Feed one snack saved under the old name, then one bought from the updated shop.
    T.newEgg(shop).stage = 'kid';
    shop.snack.s_randomjelly = 1;
    shop.gp = 10000;
    const row = shopSnack();
    if (!row || !T.buy(shop, row) || shop.snack.s_randomjelly !== 2) fail(shell + ': Random Boba purchase did not join saved inventory');
    for (const left of [1, 0]) {
      const fed = T.snack(shop, 's_randomjelly');
      if (!fed.ok || fed.row[1] !== name || shop.snack.s_randomjelly !== left) fail(shell + ': Random Boba feeding failed');
    }
  }
  const laterStock = [['s_popcorn', late ? 4 : 7], ['j_green', late ? 5 : 8], ['s_cotton', late ? 6 : 9]];
  for (const [key, level] of laterStock) {
    shop.planet.level = level - 1;
    if (T.shopRows(shop, 'snack').some((r) => r.key === key)) fail(shell + ': early special snack ' + key);
    shop.planet.level = level;
    if (!T.shopRows(shop, 'snack').some((r) => r.key === key)) fail(shell + ': missing special snack ' + key);
  }
  const dish = T.recipes(shop)[0];
  shop.food[dish.from] = dish.need;
  shop.planet.level = (late ? 3 : 5) - 1;
  if (T.cook(shop, dish)) fail(shell + ': cooked a meal too early');
  shop.planet.level++;
  if (!T.cook(shop, dish) || shop.food[dish.key] !== 1) fail(shell + ': cooking did not open on time');
  const soldDish = FC[shop.field].flatMap((cell) => cell.items).find((item) => item.price);
  shop.planet.level = (late ? 3 : 6) - 1;
  if (T.shopRows(shop, 'food').some((row) => row.key === String(soldDish.id))) fail(shell + ': cooked meals on sale too early');
  shop.planet.level++;
  if (!T.shopRows(shop, 'food').some((row) => row.key === String(soldDish.id))) fail(shell + ': cooked meals missing from Food');
}
// From level 5, Orange and White advance once for each new generation. Other shells retain their adult goals.
for (const shell of M.map((m) => m.id)) {
  const s = T.start(shell), late = shell === 'orange' || shell === 'white';
  Object.assign(s.planet, { level: 4, kid: true, young: true, adults: 1, gens: 2 });
  T.newEgg(s);
  T.levelUp(s);
  T.nextEgg(s);
  if (s.planet.level !== 4) fail(shell + ': skipped the first field switch');
  T.switchField(s, MB[shell].fields[1]);
  if (shell === 'neon') { // an egg cannot move between Neon's planets
    s.tama.stage = 'baby';
    T.switchField(s, MB[shell].fields[1]);
  }
  if (s.planet.level !== 5) fail(shell + ': first field switch should earn level 5');
  for (let next = 6; next <= 10; next++) {
    s.planet.adults++;
    T.levelUp(s);
    if (s.planet.level !== (late ? next - 1 : next)) fail(shell + ': wrong adult goal before level ' + next);
    T.nextEgg(s);
    T.levelUp(s); // repeated time/goal checks must not earn an extra level
    if (s.planet.level !== next) fail(shell + ': wrong new-generation goal for level ' + next);
  }
  if (s.fields.join() !== MB[shell].fields.join()) fail(shell + ': fields unlocked out of order');
  delete s.expanded; // save made before per-field expansions existed
  s.gp = 9999;
  const [first, second] = s.fields;
  if (T.expandField(s, first) || s.gp !== 9999) fail(shell + ': expansion without sufficient funds');
  s.gp = 30000;
  s.planet.level = 9;
  if (T.expandField(s, first)) fail(shell + ': early expansion');
  s.planet.level = 10;
  if (T.expandField(s, first) !== late || s.gp !== (late ? 20000 : 30000)) fail(shell + ': expansion availability or price');
  if (T.expandField(s, first) || T.expandField(s, 'unknown') || s.gp !== (late ? 20000 : 30000)) fail(shell + ': repeat or foreign expansion purchase');
  const restored = JSON.parse(JSON.stringify(s));
  const cap = late ? 8 : 4;
  if (T.capacity(restored, first) !== cap || T.capacity(restored, second) !== 4) fail(shell + ': expansion migrated to another field or was lost');
  // Observe the second field while releasing an adult who grew up in the first.
  restored.field = second;
  for (let i = 0; i <= cap; i++) {
    Object.assign(restored.tama, { stage: 'adult', field: first, eyes: 'resident' + i });
    T.nextEgg(restored);
  }
  const residents = restored.released[first];
  if (residents.length !== cap || residents[0].eyes !== 'resident1' || residents.at(-1).eyes !== 'resident' + cap)
    fail(shell + ': oldest resident did not make room in the correct field');
}
// Return to the same planet twice, including with travel history saved before this change.
for (const shell of ['pink', 'neon']) {
  const s = T.start(shell);
  s.planet.level = 10;
  s.trips = shell === 'neon' ? ['monster'] : [];
  s.souvenirs = ['Fruit Balloon'];
  const choices = T.tripList(s).filter((row) => row.open).map((row) => row.id);
  if (shell === 'neon' && (choices.length !== 1 || choices[0] !== 'sweet')) fail('Neon offered an undocumented travel destination');
  s.fuel = 100;
  const gift = T.travel(s, 'sweet');
  s.fuel = 100;
  T.travel(s, 'sweet');
  if (s.trips.filter((id) => id === 'sweet').length !== 1 || !s.souvenirs.includes('Fruit Balloon')) fail(shell + ': repeat trip lost saved history');
  if (shell === 'pink' && gift !== 'Crepe Hat') fail('Pink: repeat Sweet Planet trip did not complete the souvenir pair');
  if (shell === 'neon' && (!s.trips.includes('monster') || gift !== 'Travel souvenir')) fail('Neon: visit lost a past trip or gave an unverified named reward');
}

// A Baby drinks Baby Milk and nothing else; the bottle is for Babies only.
for (const m of M) {
  const s = T.start(m.id);
  s.clock = ten.getTime() + 2 * 3600000; // noon: awake
  const t = T.newEgg(s);
  t.stage = 'baby';
  t.hunger = 5;
  const meal = FC[t.field][0].items[0];
  s.food[meal.id] = 3;
  for (const key of ['pellets', String(meal.id), 'f_sandwich']) {
    const res = T.feed(s, key);
    if (res.ok || res.why !== 'baby') fail(m.id + ': a Baby ate ' + key);
  }
  if (!T.feed(s, 'milk').ok || t.hunger <= 5 || s.food[meal.id] !== 3) fail(m.id + ': a Baby could not drink its milk, or lost food it could not eat');
  t.stage = 'kid';
  if (T.feed(s, 'milk').why !== 'grown') fail(m.id + ': a Kid drank Baby Milk');
}
// Every field's two Egg Hunt sites find food, and together they find food for all three of its food cells,
// so a Kid can be steered to any of its Young by hunting. What a hunt finds lands in the bag, and a Kid fed it
// gains the points for the matching cell.
for (const m of M)
  for (const fid of m.fields) {
    const cellOf = (it) => FC[fid].findIndex((cell) => cell.items.includes(it));
    const covered = new Set();
    for (const site of T.HUNT_SITES) {
      const s = T.start(m.id);
      s.field = fid;
      const pool = T.huntPool(s, site);
      if (!pool.length) fail(m.id + ' ' + fid + ': nothing to find at the ' + site);
      pool.forEach((it) => covered.add(cellOf(it)));
      s.planet.level = 1;
      s.huntFree = 1;
      const res = T.hunt(s, site, 1);
      const bag = Object.values(s.food).reduce((a, b) => a + b, 0);
      if (!res || res.got.length !== res.n || bag < res.n || res.got.some((k) => !pool.some((it) => String(it.id) === k))) fail(m.id + ' ' + fid + ': ' + site + ' hunt did not fill the bag with its own finds');
      s.clock = ten.getTime() + 2 * 3600000;
      const t = T.newEgg(s);
      Object.assign(t, { stage: 'kid', field: fid, hunger: 0 });
      const key = res.got[0],
        info = T.foodInfo(s, key);
      if (!T.feed(s, key).ok || t.pts[info.cell] !== info.points) fail(m.id + ' ' + fid + ': a Kid fed a hunted ' + info.name + ' did not gain its points');
    }
    if (covered.size !== 3 || covered.has(-1)) fail(m.id + ' ' + fid + ': the two hunt sites cover food cells ' + [...covered].join(','));
  }
// A perfect hunt with a guaranteed winning draw awards a peach only on the two supported shells.
const normalRandom = Math.random;
try {
  Math.random = () => 0;
  for (const m of M) {
    const s = T.start(m.id);
    s.planet.level = 10;
    const result = T.hunt(s, 'volcano', 1);
    if (result?.n !== 9 || result.peach !== ['orange', 'white'].includes(m.id)) fail(m.id + ': unexpected perfect hunt reward');
  }
} finally {
  Math.random = normalRandom;
}
for (const m of M) {
  for (let cell = 0; cell < 4; cell++) {
    const s = raise(m.id, 'careful', cell),
      t = s.tama,
      b = AT.fields[m.start].branches[cell],
      mins = Math.round((s.clock - ten) / 60000);
    if (t.id !== b.adults[0]) fail(m.id + ' cell ' + cell + ': got ' + t.id + ', expected ' + b.adults[0] + ' (mistakes ' + t.mistakes + ', full ' + t.fullH + '/' + t.fullP + ')');
    if (s.planet.level !== 3) fail(m.id + ' cell ' + cell + ': planet level ' + s.planet.level + ' after the first adult, expected 3');
    if (mins < 2900 || mins > 3300) fail(m.id + ' cell ' + cell + ': a full life took ' + mins + ' minutes');
  }
  const s = raise(m.id, 'none', 3);
  if (s.tama.stage !== 'dead' || !s.stars.length) fail(m.id + ': a neglected Tama did not become a Tama Star (' + s.tama.stage + ')');
}
// Every Kid, Young and adult a shell can raise in its fields, and every adult My Lab's Tama Search can meet, has its
// sprites in that firmware's collection of a sprite pack, so device graphics never fall back to a guide picture
// for one of them (tools/sim-data/README.md). The Forest field's Roar Young, Panbootchi and Rushraditchi went
// missing on Orange Tropics, White Glacier and My Lab until December 8, 2026.
const raisable = (fields, adultsOnly) =>
  fields.flatMap((fid) => [...(adultsOnly ? [] : [AT.fields[fid].kid]), ...AT.fields[fid].branches.flatMap((b) => [...(adultsOnly ? [] : [b.id]), ...b.adults])]);
for (const [shell, info] of Object.entries(T.SHELLS)) {
  const missing = raisable(MB[shell].fields, false).filter((id) => !SD.fw[info.fw].chars[id]);
  if (missing.length) fail(shell + ': no sprites in the ' + info.fw + ' collection for ' + [...new Set(missing)].join(', '));
}
const labMissing = raisable(Object.keys(SD.fw.mylab.labfields), true).filter((id) => !SD.fw.mylab.chars[id]);
if (labMissing.length) fail('My Lab: no sprites for ' + [...new Set(labMissing)].join(', '));
console.log('shells:', M.length, '· lives raised:', M.length * 5);
console.log('problems:', problems);
process.exit(problems ? 1 : 0);
